'use strict';
// Main process: window, single instance, file association, persistence, folder scan. No polling, no timers while idle.
const { app, BrowserWindow, ipcMain, dialog, protocol, Menu, shell, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = fs.promises;

if (process.env.FPDF_USER_DATA) app.setPath('userData', path.resolve(process.env.FPDF_USER_DATA));

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const APP_ID = 'com.barclay.finally-a-good-pdf-reader';
const RENDERER = path.join(__dirname, 'renderer');
const ORIGIN = 'app://local';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

let win = null;
let rendererReady = false;
let pendingFile = null;
let closing = false;
let scan = null;
let material = false;

// ---------------------------------------------------------------- helpers

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.icc': 'application/octet-stream', '.txt': 'text/plain',
};

function pickPdf(argv) {
  for (const a of argv) {
    if (typeof a !== 'string' || a.startsWith('-') || !/\.pdf$/i.test(a)) continue;
    try { const p = path.resolve(a); if (fs.statSync(p).isFile()) return p; } catch { /* not a file */ }
  }
  return null;
}

const dataFile = (name) => path.join(app.getPath('userData'), name);

async function readJson(name) {
  try { return JSON.parse(await fsp.readFile(dataFile(name), 'utf8')); } catch { return null; }
}

const writeChains = new Map();
/** Atomic (tmp + rename) and serialised per file, so a crash never leaves half a JSON file. */
function writeJson(name, obj) {
  const file = dataFile(name);
  const prev = writeChains.get(name) || Promise.resolve();
  const next = prev.catch(() => {}).then(async () => {
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(obj, null, 1), 'utf8');
    await fsp.rename(tmp, file);
  });
  writeChains.set(name, next);
  return next;
}

function trusted(event) {
  try { return event.senderFrame.url.startsWith(`${ORIGIN}/`); } catch { return false; }
}
function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!trusted(event)) throw new Error('untrusted sender');
    return fn(event, ...args);
  });
}
function on(channel, fn) {
  ipcMain.on(channel, (event, ...args) => { if (trusted(event)) fn(event, ...args); });
}
const send = (channel, ...args) => { if (win && !win.isDestroyed() && rendererReady) win.webContents.send(channel, ...args); };

function isPdfPath(p) { return typeof p === 'string' && path.isAbsolute(p) && /\.pdf$/i.test(p); }

// ---------------------------------------------------------------- window

function win11() {
  if (!IS_WIN) return false;
  const [maj, , build] = (process.getSystemVersion?.() || '0.0.0').split('.').map(Number);
  return maj >= 10 && build >= 22621; // Windows 11 22H2: backgroundMaterial (mica / acrylic) is available
}

async function createWindow() {
  const saved = (await readJson('window.json')) || {};
  const bounds = { width: 1400, height: 900 };
  if (Number.isFinite(saved.width) && Number.isFinite(saved.height)) { bounds.width = Math.max(720, saved.width); bounds.height = Math.max(520, saved.height); }
  if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) { bounds.x = saved.x; bounds.y = saved.y; }
  material = win11() && !process.env.FPDF_NO_MATERIAL;

  win = new BrowserWindow({
    ...bounds,
    minWidth: 720,
    minHeight: 520,
    show: false,
    ...(process.env.FPDF_LARGE ? { enableLargerThanScreen: true } : {}),
    title: 'Finally a good PDF reader',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: material ? '#00000000' : '#e0e0e6',
    titleBarStyle: 'hidden',
    ...(IS_WIN ? { titleBarOverlay: { color: '#e0e0e6', symbolColor: '#1c1c1e', height: 36 } } : {}),
    ...(IS_MAC ? { trafficLightPosition: { x: 14, y: 11 } } : {}),
    ...(material ? { backgroundMaterial: 'mica' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
      devTools: !app.isPackaged || !!process.env.FPDF_DEVTOOLS,
    },
  });
  if (saved.maximized) win.maximize();
  win.setMenuBarVisibility(false);

  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) e.preventDefault(); });
  wc.on('did-finish-load', () => { /* the renderer announces itself with state:load */ });
  win.once('ready-to-show', () => win.show());
  win.on('enter-full-screen', () => send('fullscreen', true));
  win.on('leave-full-screen', () => send('fullscreen', false));
  win.on('close', (e) => {
    if (closing || !rendererReady) { saveBounds(); return; }
    e.preventDefault();
    closing = true;
    saveBounds();
    send('will-close');
    setTimeout(() => { if (win && !win.isDestroyed()) win.destroy(); }, 1500); // renderer never answered: don't hang
  });
  win.on('closed', () => { win = null; rendererReady = false; });

  await win.loadURL(`${ORIGIN}/index.html`);
}

function saveBounds() {
  if (!win || win.isDestroyed()) return;
  const b = win.isMaximized() || win.isFullScreen() ? win.getNormalBounds() : win.getBounds();
  fs.writeFileSync(dataFile('window.json'), JSON.stringify({ ...b, maximized: win.isMaximized() }));
}

// ---------------------------------------------------------------- scan (opt-in, async, cancellable, streamed)

const SKIP = new Set([
  'node_modules', '.git', '.svn', '.hg', 'appdata', '$recycle.bin', 'windows', 'program files', 'program files (x86)', 'programdata',
  'system volume information', 'recovery', '$windows.~bt', 'library', 'applications', 'system', 'site-packages', '.venv', 'venv', '__pycache__',
  '.cache', '.npm', '.cargo', '.gradle', '.m2', 'pods', 'deriveddata', '.trash', '.trashes', 'cache', 'caches',
]);

function defaultScanRoots() {
  if (process.env.FPDF_SCAN_ROOTS) return process.env.FPDF_SCAN_ROOTS.split(path.delimiter).filter(Boolean);
  const roots = [];
  for (const k of ['documents', 'downloads', 'desktop']) { try { roots.push(app.getPath(k)); } catch { /* missing */ } }
  if (IS_WIN) for (const k of ['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial']) if (process.env[k]) roots.push(process.env[k]);
  return roots;
}

async function runScan(job, roots) {
  const MAX_DEPTH = 9;
  const MAX_RESULTS = 20000;
  const seen = new Set();
  let batch = [];
  let total = 0;
  let flushedAt = Date.now();
  let progressAt = 0;
  const flush = (force) => {
    if (!batch.length || (!force && batch.length < 60 && Date.now() - flushedAt < 120)) return;
    send('scan:batch', { id: job.id, items: batch });
    batch = [];
    flushedAt = Date.now();
  };
  const stack = [];
  for (const r of roots) stack.push({ dir: r, depth: 0 });
  let ticks = 0;
  while (stack.length && !job.cancelled && total < MAX_RESULTS) {
    const { dir, depth } = stack.pop();
    let real = dir;
    try { real = await fsp.realpath(dir); } catch { continue; }
    const key = IS_WIN || IS_MAC ? real.toLowerCase() : real;
    if (seen.has(key)) continue;
    seen.add(key);
    if (Date.now() - progressAt > 200) { progressAt = Date.now(); send('scan:progress', { id: job.id, dir }); }
    let handle;
    try { handle = await fsp.opendir(dir); } catch { continue; }
    try {
      for await (const d of handle) {
        if (job.cancelled) break;
        if (d.isSymbolicLink()) continue;
        const full = path.join(dir, d.name);
        if (d.isDirectory()) {
          const low = d.name.toLowerCase();
          if (depth + 1 > MAX_DEPTH || SKIP.has(low) || low.startsWith('.') || low.endsWith('.app') || low.endsWith('.photoslibrary')) continue;
          stack.push({ dir: full, depth: depth + 1 });
        } else if (d.isFile() && /\.pdf$/i.test(d.name)) {
          try {
            const st = await fsp.stat(full);
            batch.push({ path: full, name: d.name, dir, size: st.size, mtime: st.mtimeMs });
            total++;
            flush(false);
          } catch { /* vanished */ }
        }
        if (++ticks % 400 === 0) await new Promise((r) => setImmediate(r)); // never hog the event loop
      }
    } catch { /* unreadable directory */ }
  }
  flush(true);
  send('scan:done', { id: job.id, count: total, cancelled: job.cancelled, truncated: total >= MAX_RESULTS });
  if (scan === job) scan = null;
}

// ---------------------------------------------------------------- IPC

function registerIpc() {
  handle('state:load', async () => {
    const [library, settings] = await Promise.all([readJson('library.json'), readJson('settings.json')]);
    rendererReady = true;
    const initial = pendingFile; pendingFile = null;
    return {
      library, settings, initialFile: initial,
      platform: process.platform, material, userData: app.getPath('userData'),
      scanRoots: defaultScanRoots(), version: app.getVersion(), test: !!process.env.FPDF_TEST,
    };
  });
  on('save:library', (_e, obj) => { writeJson('library.json', obj).catch(() => {}); });
  on('save:settings', (_e, obj) => { writeJson('settings.json', obj).catch(() => {}); });
  handle('save:library-now', (_e, obj) => writeJson('library.json', obj));
  handle('save:settings-now', (_e, obj) => writeJson('settings.json', obj));
  on('closed-ack', () => { if (win && !win.isDestroyed()) win.destroy(); });

  handle('file:read', async (_e, p) => {
    if (!isPdfPath(p)) throw new Error('not a pdf path');
    return new Uint8Array(await fsp.readFile(p));
  });
  handle('file:stat', async (_e, p) => {
    if (!isPdfPath(p)) return null;
    try { const s = await fsp.stat(p); return { size: s.size, mtime: s.mtimeMs }; } catch { return null; }
  });
  handle('dialog:open', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Open a PDF', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    return r.canceled ? [] : r.filePaths;
  });
  handle('dialog:folder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose a folder to search for PDFs', properties: ['openDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  on('recent:add', (_e, p) => { if (isPdfPath(p)) app.addRecentDocument(p); });
  on('reveal', (_e, p) => { if (isPdfPath(p)) shell.showItemInFolder(p); });

  handle('thumb:get', async (_e, key) => {
    if (!/^[\w.-]{1,90}$/.test(key)) return null;
    try { return `data:image/png;base64,${(await fsp.readFile(dataFile(path.join('thumbs', `${key}.png`)))).toString('base64')}`; } catch { return null; }
  });
  handle('thumb:put', async (_e, key, dataUrl) => {
    if (!/^[\w.-]{1,90}$/.test(key) || typeof dataUrl !== 'string') return;
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) return;
    await fsp.mkdir(dataFile('thumbs'), { recursive: true });
    await fsp.writeFile(dataFile(path.join('thumbs', `${key}.png`)), Buffer.from(m[1], 'base64'));
  });

  handle('scan:start', async (_e, extra) => {
    if (scan) scan.cancelled = true;
    const folders = [...defaultScanRoots(), ...(Array.isArray(extra) ? extra.filter((s) => typeof s === 'string') : [])];
    const roots = [];
    for (const f of folders) { try { if ((await fsp.stat(f)).isDirectory()) roots.push(f); } catch { /* skip */ } }
    const job = (scan = { id: Date.now(), cancelled: false });
    runScan(job, roots).catch(() => send('scan:done', { id: job.id, count: 0, cancelled: true }));
    return { id: job.id, roots };
  });
  on('scan:cancel', () => { if (scan) scan.cancelled = true; });

  on('titlebar', (_e, o) => {
    if (!win || win.isDestroyed() || !o) return;
    try { if (typeof win.setTitleBarOverlay === 'function' && IS_WIN) win.setTitleBarOverlay({ color: o.color, symbolColor: o.symbolColor, height: 36 }); } catch { /* not supported */ }
    try { if (!material) win.setBackgroundColor(o.color); } catch { /* ignore */ }
  });
  on('fullscreen:set', (_e, v) => { if (win && !win.isDestroyed()) win.setFullScreen(!!v); });
  handle('fullscreen:get', () => !!win?.isFullScreen());
  on('title', (_e, t) => { if (win && !win.isDestroyed() && typeof t === 'string') win.setTitle(t); });
}

// ---------------------------------------------------------------- app lifecycle

function openInWindow(file) {
  if (!file) return;
  if (win && rendererReady) {
    if (win.isMinimized()) win.restore();
    win.focus();
    send('open-file', file);
  } else pendingFile = file;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => openInWindow(pickPdf(argv.slice(1))));
  app.on('open-file', (e, p) => { e.preventDefault(); openInWindow(p); }); // macOS "Open with"
  app.setAppUserModelId(APP_ID);

  app.whenReady().then(async () => {
    protocol.handle('app', async (req) => {
      const u = new URL(req.url);
      let rel = decodeURIComponent(u.pathname);
      if (rel === '/' || rel === '') rel = '/index.html';
      const full = path.normalize(path.join(RENDERER, rel));
      if (full !== RENDERER && !full.startsWith(RENDERER + path.sep)) return new Response('Forbidden', { status: 403 });
      try {
        const buf = await fsp.readFile(full);
        return new Response(buf, { headers: { 'content-type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' } });
      } catch { return new Response('Not found', { status: 404 }); }
    });

    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    session.defaultSession.setPermissionCheckHandler(() => false);

    if (IS_MAC) {
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' },
      ]));
    } else {
      Menu.setApplicationMenu(null);
    }

    registerIpc();
    pendingFile = pickPdf(process.argv.slice(1)) || (process.env.FPDF_OPEN && pickPdf([process.env.FPDF_OPEN])) || pendingFile;
    await createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
