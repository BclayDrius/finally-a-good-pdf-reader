// The library: Continue reading, Pinned (each with its own bookmarks), and the opt-in "All PDFs on this PC".
// One component, two densities: full (welcome screen) and compact (side-panel tab).
import { h, icon, fill, fmtBytes, fmtDate, debounce } from './dom.js';
import { modal } from './overlay.js';
import { thumbnail } from '../core/thumbs.js';
import { progress } from '../core/library.js';

const PAGE = 150;

export function createLibrary(model, { compact = false } = {}) {
  const host = model.host;
  const root = h(`div.lib${compact ? '.compact' : ''}`);
  const st = { filter: '', sort: 'name', dir: 1, shown: PAGE, open: new Set() };
  const recentEl = h('section.lib-sec');
  const pinnedEl = h('section.lib-sec');
  const scanEl = h('section.lib-sec');
  root.append(recentEl, pinnedEl, scanEl);

  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const t = e.target;
      thumbnail(host, t.dataset.path).then((url) => { if (url && t.isConnected) { t.style.backgroundImage = `url(${url})`; t.classList.add('has'); } });
    }
  }, { rootMargin: '200px' });

  const sectionHead = (title, right) => h('div.lib-head', h('h3', { text: title }), right);

  // ---------------------------------------------------------------- cards

  const openEntry = (e, page = null) => model.openPath(e.path, { atPage: page });

  function card(e, { pinnedView = false } = {}) {
    const thumb = h('div.thumb', { dataset: { path: e.path } }, h('span.thumb-ph', icon('doc', 28)));
    io.observe(thumb);
    const pct = Math.round(progress(e) * 100);
    const pinBtn = h('button.mini', { title: e.pinned ? 'Unpin' : 'Pin to the library', 'aria-label': e.pinned ? 'Unpin' : 'Pin',
      onclick: (ev) => { ev.stopPropagation(); model.pin(e.path, !e.pinned); } }, icon(e.pinned ? 'pinFill' : 'pin', 14));
    const removeBtn = !pinnedView && e.path !== model.path && h('button.mini', { title: 'Remove from this list', 'aria-label': 'Remove',
      onclick: (ev) => { ev.stopPropagation(); model.removeFromLibrary(e.path); } }, icon('x', 13));
    const marks = e.marks ?? [];
    const open = st.open.has(e.path);
    const el = h('div.card', { role: 'button', tabIndex: 0, title: e.path,
      onclick: () => openEntry(e), onkeydown: (ev) => { if (ev.key === 'Enter') openEntry(e); } },
      h('div.thumb-wrap', thumb, h('div.card-acts', pinBtn, removeBtn)),
      h('div.card-body',
        h('div.card-title', { text: e.title }),
        e.pageCount ? h('div.card-sub', { text: `Page ${e.page + 1} of ${e.pageCount}` }) : h('div.card-sub', { text: 'Not opened yet' }),
        e.pageCount ? h('div.bar', h('div.bar-fill', { style: { width: `${pct}%` } })) : null,
        pinnedView ? h('button.marks-toggle', {
          onclick: (ev) => { ev.stopPropagation(); if (open) st.open.delete(e.path); else st.open.add(e.path); renderPinned(); },
        }, icon(open ? 'chevD' : 'chevR', 12), ` ${marks.length} bookmark${marks.length === 1 ? '' : 's'}`) : null,
      ),
    );
    if (pinnedView && open) {
      el.classList.add('open');
      el.append(h('div.marks-list', marks.length ? marks.map((m) => h('button.mark-row', {
        onclick: (ev) => { ev.stopPropagation(); openEntry(e, m.page); },
      }, h('span.dot', { style: { background: m.color ? `var(--mark-${m.color})` : 'var(--tint)' } }), h('span.mark-t', { text: m.title || 'Bookmark' }), h('span.mark-p', { text: `p. ${m.page + 1}` })))
        : h('div.muted', { text: 'No bookmarks yet. Press Ctrl+D while reading.' })));
    }
    return el;
  }

  function renderRecent() {
    const list = model.lib.recent(compact ? 8 : 12);
    fill(recentEl, list.length ? h('div', sectionHead('Continue reading'), h('div.cards', list.map((e) => card(e)))) : '');
  }
  function renderPinned() {
    const list = model.lib.pinned();
    fill(pinnedEl, sectionHead('Pinned', h('span.count', { text: String(list.length) })),
      list.length ? h('div.cards.pinned', list.map((e) => card(e, { pinnedView: true })))
        : h('p.muted', { text: 'Pin a PDF to keep it here with its own bookmarks. Use the pin on any card, or after opening a file.' }));
  }

  // ---------------------------------------------------------------- all PDFs (opt-in)

  async function consent() {
    const chips = h('div.chips');
    const roots = () => [...new Set([...model.boot.scanRoots, ...model.settings.scanFolders])];
    const paint = () => chips.replaceChildren(...roots().map((r) => {
      const extra = model.settings.scanFolders.includes(r);
      return h('span.chip-static', { title: r }, h('span', { text: r.replace(/^.*[\\/]/, '') || r }), extra && h('button', { 'aria-label': `Remove ${r}`,
        onclick: () => { model.set({ scanFolders: model.settings.scanFolders.filter((f) => f !== r) }, 'settings'); paint(); } }, icon('x', 11)));
    }));
    paint();
    const add = h('button.btn', { text: 'Add a folder…', onclick: async () => {
      const f = await host.chooseFolder();
      if (f && !model.settings.scanFolders.includes(f)) { model.set({ scanFolders: [...model.settings.scanFolders, f] }, 'settings'); paint(); }
    } });
    return modal({
      title: 'Find all PDFs on this computer?',
      wide: true,
      body: [
        h('p', { text: 'The app will look through these folders and list every PDF it finds, so you can open or pin them from here.' }),
        chips, add,
        h('ul.plain', h('li', { text: 'Everything stays on this PC. Nothing is uploaded, and file contents are never read: only names, locations, sizes and dates.' }),
          h('li', { text: 'System and program folders (Windows, Program Files, AppData, node_modules, .git…) are skipped.' }),
          h('li', { text: 'You can stop the scan at any time, and nothing is scanned until you say so.' })),
      ],
      buttons: [{ label: 'Not now', value: null }, { label: 'Scan these folders', value: 'go', primary: true }],
    });
  }

  async function startScan() {
    if (!model.settings.scanConsent) {
      if ((await consent()) !== 'go') return;
      model.set({ scanConsent: true }, 'settings');
    }
    model.scanStart();
  }

  const sorters = {
    name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
    date: (a, b) => a.mtime - b.mtime,
    size: (a, b) => a.size - b.size,
  };

  function scanRow(it) {
    const pinned = model.lib.get(it.path)?.pinned;
    return h('div.row', { role: 'button', tabIndex: 0, title: it.path,
      onclick: () => model.openPath(it.path), onkeydown: (ev) => { if (ev.key === 'Enter') model.openPath(it.path); } },
      icon('doc', 18, 'row-ico'),
      h('div.row-main', h('div.row-name', { text: it.name.replace(/\.pdf$/i, '') }), h('div.row-dir', { text: it.dir })),
      !compact && h('div.row-meta', h('span', { text: fmtBytes(it.size) }), h('span', { text: fmtDate(it.mtime) })),
      h('button.mini', { title: pinned ? 'Unpin' : 'Pin to the library', 'aria-label': pinned ? 'Unpin' : 'Pin',
        onclick: (ev) => { ev.stopPropagation(); model.pin(it.path, !pinned); } }, icon(pinned ? 'pinFill' : 'pin', 14)));
  }

  const scanHead = h('div.scan-head');
  const scanList = h('div.rows');
  const filterInput = h('input.field', { type: 'search', placeholder: 'Filter by name or folder', 'aria-label': 'Filter PDFs',
    oninput: debounce(() => { st.filter = filterInput.value; st.shown = PAGE; renderScanList(); }, 120) });

  const statusEl = h('span.muted');
  const curEl = h('span.muted.cur');
  let headSig = '';
  function updateStatus() {
    const s = model.scan;
    statusEl.textContent = s.running ? `Scanning… ${s.items.length} found` : s.done ? `${s.items.length} PDF${s.items.length === 1 ? '' : 's'} found${s.truncated ? ' (first 20,000)' : ''}` : '';
    curEl.textContent = s.running ? s.current : '';
    curEl.title = s.current;
  }
  function renderScanHead() {
    const s = model.scan;
    headSig = `${s.running}|${s.items.length > 0}|${s.done}|${st.sort}|${st.dir}`;
    updateStatus();
    const sortChip = (key, label) => h(`button.chip${st.sort === key ? '.on' : ''}`, { onclick: () => {
      if (st.sort === key) st.dir *= -1; else { st.sort = key; st.dir = key === 'name' ? 1 : -1; }
      renderScanHead(); renderScanList();
    } }, label, st.sort === key ? h('span.dir', { text: st.dir > 0 ? ' ↑' : ' ↓' }) : null);
    fill(scanHead, 
      h('div.scan-bar',
        s.running ? h('button.btn', { text: 'Stop', onclick: () => model.scanCancel() }) : h('button.btn', { text: s.done ? 'Scan again' : 'Scan', onclick: () => model.scanStart() }),
        statusEl, curEl),
      s.items.length ? h('div.scan-tools', filterInput, h('div.chips', sortChip('name', 'Name'), sortChip('date', 'Date'), sortChip('size', 'Size'))) : null,
      h('div.scan-folders', h('span.muted', { text: 'Folders: ' }), ...[...model.boot.scanRoots, ...model.settings.scanFolders].map((r) => h('span.chip-static.small', { title: r, text: r.replace(/^.*[\\/]/, '') || r })),
        h('button.link', { text: 'Add folder…', onclick: async () => { const f = await host.chooseFolder(); if (f && !model.settings.scanFolders.includes(f)) { model.set({ scanFolders: [...model.settings.scanFolders, f] }, 'settings'); renderScanHead(); } } })),
    );
  }

  function renderScanList() {
    const s = model.scan;
    const q = st.filter.trim().toLowerCase();
    let items = s.items;
    if (q) items = items.filter((it) => it.name.toLowerCase().includes(q) || it.dir.toLowerCase().includes(q));
    items = [...items].sort((a, b) => sorters[st.sort](a, b) * st.dir);
    const rows = items.slice(0, st.shown).map(scanRow);
    fill(scanList, rows,
      items.length > st.shown ? h('button.btn.more', { text: `Show more (${items.length - st.shown})`, onclick: () => { st.shown += PAGE; renderScanList(); } }) : null,
      q && !items.length ? h('p.muted', { text: 'No PDFs match this filter.' }) : null);
  }

  function renderScan() {
    const s = model.scan;
    if (!model.settings.scanConsent && !s.running && !s.done) {
      fill(scanEl, sectionHead('All PDFs on this PC'),
        h('div.optin',
          h('p', { text: 'Want to find every PDF you have? The app can look through Documents, Downloads, Desktop and OneDrive (and any folder you add). It is off until you choose it.' }),
          h('button.btn.primary', { text: 'Find all PDFs on this computer', onclick: startScan })));
      return;
    }
    renderScanHead();
    renderScanList();
    fill(scanEl, sectionHead('All PDFs on this PC', h('span.count', { text: s.items.length ? String(s.items.length) : '' })), scanHead, scanList);
  }

  // ---------------------------------------------------------------- wiring

  renderRecent(); renderPinned(); renderScan();
  const un = [
    model.bus.on('library', () => { renderRecent(); renderPinned(); if (model.scan.items.length) renderScanList(); }),
    model.bus.on('doc', () => { renderRecent(); renderPinned(); }),
    model.bus.on('scan', () => {
      if (!scanEl.contains(scanHead)) { renderScan(); return; }
      const s = model.scan;
      if (headSig !== `${s.running}|${s.items.length > 0}|${s.done}|${st.sort}|${st.dir}`) renderScanHead(); else updateStatus();
      renderScanList();
    }),
    model.bus.on('scan:progress', () => { if (scanEl.contains(scanHead)) updateStatus(); }),
  ];
  return { el: root, destroy() { un.forEach((u) => u()); io.disconnect(); }, refresh() { renderRecent(); renderPinned(); } };
}
