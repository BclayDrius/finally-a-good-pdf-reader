// Progressive text extraction for Reader mode: first 4 pages first, then the rest in chunks with yields.
// A page can also be requested on demand (jumps, resume), so Reader never waits for the whole book.
import { itemsToRaw, reflow } from './reflow.js';

const yieldMain = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

export class ReaderStore {
  constructor(pdf) {
    this.pdf = pdf;
    this.n = pdf.numPages;
    this.pages = new Array(this.n).fill(undefined);
    this.count = 0;
    this.done = false;
    this.cancelled = false;
    this.listeners = new Set();
    this.inflight = new Map();
    this.whenDone = new Promise((r) => { this.finish = r; });
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(from, to) { for (const fn of [...this.listeners]) fn(from, to); }

  /** Text of one page (reflowed). Resolves immediately when cached. */
  page(i) {
    if (this.pages[i] !== undefined) return Promise.resolve(this.pages[i]);
    let p = this.inflight.get(i);
    if (!p) {
      p = (async () => {
        let text = '';
        try {
          const pg = await this.pdf.getPage(i + 1);
          const tc = await pg.getTextContent();
          pg.cleanup();
          text = reflow(itemsToRaw(tc.items));
        } catch { text = ''; }
        if (this.pages[i] === undefined) { this.pages[i] = text; this.count++; }
        this.inflight.delete(i);
        return this.pages[i];
      })();
      this.inflight.set(i, p);
    }
    return p;
  }

  /** Same as page(), and notifies listeners (used for on-demand requests from the view). */
  async request(i) {
    const had = this.pages[i] !== undefined;
    const t = await this.page(i);
    if (!had && !this.cancelled) this.emit(i, i + 1);
    return t;
  }

  async start() {
    const first = Math.min(4, this.n);
    let last = performance.now();
    let sentTo = 0;
    for (let i = 0; i < this.n && !this.cancelled; i++) {
      if (this.pages[i] === undefined) await this.page(i);
      const cnt = i + 1;
      if (cnt === first || (cnt > first && (cnt - first) % 30 === 0)) { this.emit(sentTo, cnt); sentTo = cnt; }
      if (performance.now() - last > 12) { await yieldMain(); last = performance.now(); }
    }
    if (this.cancelled) return;
    if (sentTo < this.n) this.emit(sentTo, this.n);
    this.done = true;
    this.finish();
    this.emit(0, 0);
  }

  cancel() { this.cancelled = true; this.listeners.clear(); this.finish(); }
}
