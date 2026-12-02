// First-page thumbnails for the library: rendered lazily, one at a time, cached on disk (userData/thumbs) and in memory.
import { pdfjs, DOC_OPTS } from './model.js';

const mem = new Map();
let chain = Promise.resolve();
let worker = null;

const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = (Math.imul(x, 33) + s.charCodeAt(i)) >>> 0; return x.toString(16); };

async function render(host, path) {
  const data = await host.readFile(path);
  worker ??= new pdfjs.PDFWorker({ name: 'thumbs' });
  const task = pdfjs.getDocument({ data, ...DOC_OPTS, worker });
  task.onPassword = () => { task.destroy().catch(() => {}); };
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const k = 260 / base.width;
    const vp = page.getViewport({ scale: k });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
    await page.render({ canvas, viewport: vp }).promise;
    const url = canvas.toDataURL('image/png');
    canvas.width = canvas.height = 0;
    return url;
  } catch { return null; } finally { task.destroy().catch(() => {}); }
}

/** Resolves to a data URL (or null). Safe to call many times; work is serialised. */
export function thumbnail(host, path) {
  if (mem.has(path)) return mem.get(path);
  const p = new Promise((resolve) => {
    chain = chain.then(async () => {
      try {
        const st = await host.statFile(path);
        if (!st) return resolve(null);
        const key = `${hash(path)}-${st.size}-${Math.floor(st.mtime)}`;
        let url = await host.getThumb(key);
        if (!url) {
          url = await render(host, path);
          if (url) host.putThumb(key, url).catch(() => {});
        }
        resolve(url);
      } catch { resolve(null); }
    });
  });
  mem.set(path, p);
  p.then((u) => { if (!u) mem.delete(path); });
  return p;
}
