// Reader mode: the PDF's text, reflowed, as one flowing column. Pages are lightweight placeholders that are
// realised lazily (IntersectionObserver) and released again when far away, so a 1000-page book is a few dozen DOM nodes.
import { h, clamp, iconSvg } from './dom.js';
import { fontCss } from '../core/fonts.js';
import { keyScroll } from './keys.js';

const PROBE = 40;

export class ReaderView {
  constructor(model, root) {
    this.m = model;
    model.view = this;
    this.root = root;
    this.n = model.pageCount;
    this.store = model.ensureReaderStore();
    this.els = [];
    this.real = new Set();
    this.heights = new Float32Array(this.n);
    this.est = 900; this.estSum = 0; this.estCnt = 0; this.estShown = 0;
    this.dead = false;
    this.hold = null;
    this.sig = '';

    this.scroller = h('div.rd-scroll', { tabIndex: -1 });
    this.col = h('div.rd-col');
    this.scroller.append(this.col);
    root.replaceChildren(this.scroller);
    this.applyStyle(true);

    const frag = document.createDocumentFragment();
    for (let i = 0; i < this.n; i++) { const el = h('section.rpage', { dataset: { p: i } }); this.els.push(el); frag.append(el); }
    this.col.append(frag);
    this.col.style.setProperty('--est', `${this.est}px`);

    this.io = new IntersectionObserver((es) => this.onIntersect(es), { root: this.scroller, rootMargin: '150% 0px' });
    this.els.forEach((el) => this.io.observe(el));

    this.scroller.addEventListener('scroll', () => { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.m.viewMoved(this.currentPage()); }); }, { passive: true });
    const cancelHold = () => { this.hold = null; };
    for (const ev of ['wheel', 'pointerdown', 'keydown', 'touchstart']) this.scroller.addEventListener(ev, cancelHold, { passive: true });
    this.scroller.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.ro = new ResizeObserver(() => this.onResize());
    this.ro.observe(this.scroller);

    this.unsub = [
      model.bus.on('look', () => this.applyStyle(false)),
      model.bus.on('marks', () => this.real.forEach((p) => this.renderPage(p))),
    ];
    this.unStore = this.store.onChange((from, to) => this.onStore(from, to));

    const p = model.pending ?? { page: 0 };
    this.scrollToPage(clamp(p.page ?? 0, 0, this.n - 1), p.frac ?? 0);
    model.restored();
    model.viewMoved(this.currentPage());
  }

  // ------------------------------------------------------------ style

  applyStyle(first) {
    const s = this.m.settings;
    const sig = [s.fontID, s.fontSize, s.lineSpacing, s.textWidth, s.justify].join('|');
    if (sig === this.sig) return;
    const anchor = first ? null : this.here();
    this.sig = sig;
    const st = this.scroller.style;
    st.setProperty('--rd-font', fontCss(s.fontID));
    st.setProperty('--rd-size', `${s.fontSize}px`);
    st.setProperty('--rd-lh', String(s.lineSpacing));
    st.setProperty('--rd-width', `${s.textWidth}px`);
    st.setProperty('--rd-align', s.justify ? 'justify' : 'left');
    st.setProperty('--rd-hyph', s.justify ? 'auto' : 'manual');
    if (anchor) {
      this.heights.fill(0); this.estSum = 0; this.estCnt = 0;
      for (const el of this.els) if (!this.real.has(+el.dataset.p)) el.style.height = '';
      cancelAnimationFrame(this.restyleRaf);
      this.restyleRaf = requestAnimationFrame(() => { this.real.forEach((p) => this.measure(p)); this.scrollToPage(anchor.page, anchor.frac); });
    }
  }

  onResize() {
    const w = this.scroller.clientWidth;
    if (this.lastW && Math.abs(w - this.lastW) < 2) return;
    const first = !this.lastW;
    this.lastW = w;
    if (first) return;
    const anchor = this.here();
    this.heights.fill(0);
    for (const el of this.els) if (!this.real.has(+el.dataset.p)) el.style.height = '';
    cancelAnimationFrame(this.restyleRaf);
    this.restyleRaf = requestAnimationFrame(() => { this.real.forEach((p) => this.measure(p)); this.scrollToPage(anchor.page, anchor.frac); });
  }

  onWheel(e) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    if (this.wheelLock) return;
    this.wheelLock = true;
    setTimeout(() => { this.wheelLock = false; }, 60);
    if (e.deltaY < 0) this.m.bigger(); else this.m.smaller();
  }

  // ------------------------------------------------------------ virtualisation

  onIntersect(entries) {
    for (const e of entries) {
      const p = +e.target.dataset.p;
      if (e.isIntersecting) this.realise(p); else this.release(p);
    }
  }

  realise(p) {
    if (this.real.has(p) || this.dead) return;
    this.real.add(p);
    this.els[p].style.height = '';
    this.renderPage(p);
    this.measure(p);
  }

  release(p) {
    if (!this.real.has(p)) return;
    const el = this.els[p];
    if (this.heights[p]) el.style.height = `${this.heights[p]}px`;
    this.real.delete(p);
    el.replaceChildren();
  }

  measure(p) {
    const el = this.els[p];
    if (!this.real.has(p)) return;
    const hh = el.offsetHeight;
    if (!hh) return;
    if (!this.heights[p]) { this.estSum += hh; this.estCnt++; }
    else this.estSum += hh - this.heights[p];
    this.heights[p] = hh;
    if (this.estCnt) {
      const est = this.estSum / this.estCnt;
      if (!this.estShown || Math.abs(est - this.estShown) / this.estShown > 0.06) { this.estShown = est; this.est = est; this.col.style.setProperty('--est', `${Math.round(est)}px`); }
    }
  }

  onStore(from, to) {
    if (this.dead) return;
    for (let p = from; p < to; p++) if (this.real.has(p)) { this.renderPage(p); this.measure(p); }
    if (this.hold) this.reapply();
  }

  renderPage(p) {
    const el = this.els[p];
    const text = this.store.pages[p];
    const marks = this.m.marks.filter((x) => x.page === p);
    const pm = h('div.pm', { text: String(p + 1) });
    if (marks.length) {
      const c = marks[0].color ? `var(--mark-${marks[0].color})` : 'var(--tint)';
      pm.append(h('span.pm-mark', { html: iconSvg('bookmarkFill', 12), title: marks.map((x) => x.title || 'Bookmark').join('\n'), style: { color: c } }));
    }
    const body = h('div.rbody');
    if (text === undefined) {
      body.classList.add('wait');
      this.store.request(p);
    } else if (text === '') {
      body.append(h('p.empty', { text: 'No text on this page.' }));
    } else {
      this.fillBody(body, p, text);
    }
    el.replaceChildren(pm, body);
    el.style.height = '';
    if (this.hold) this.reapply();
  }

  fillBody(body, p, text) {
    const hits = this.m.search.byPage.get(p) ?? [];
    const cur = this.m.search.hits[this.m.search.index];
    let off = 0, hi = 0;
    for (const line of text.split('\n')) {
      const ls = off, le = off + line.length;
      off = le + 1;
      if (!line) continue;
      const para = h('p');
      let pos = ls;
      while (hi < hits.length && hits[hi].end <= ls) hi++;
      for (let k = hi; k < hits.length && hits[k].start < le; k++) {
        const hit = hits[k];
        const a = Math.max(hit.start, ls), b = Math.min(hit.end, le);
        if (a > pos) para.append(text.slice(pos, a));
        para.append(h('mark', { className: hit === cur ? 'hit cur' : 'hit', text: text.slice(a, b) }));
        pos = b;
      }
      if (pos < le) para.append(text.slice(pos, le));
      body.append(para);
    }
  }

  // ------------------------------------------------------------ position

  pageAtOffset(y) {
    let lo = 0, hi = this.n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.els[mid].offsetTop <= y) lo = mid; else hi = mid - 1; }
    return lo;
  }
  currentPage() { return this.pageAtOffset(this.scroller.scrollTop + this.scroller.clientHeight * 0.35); }

  /** Exact position: the page under a probe line PROBE px below the top edge, and how far into it that line is. */
  here() {
    const st = this.scroller.scrollTop + PROBE;
    const p = this.pageAtOffset(st);
    const el = this.els[p];
    const hh = el.offsetHeight || 1;
    return { page: p, frac: clamp((st - el.offsetTop) / hh, 0, 1) };
  }

  scrollToPage(p, frac = 0) {
    this.realise(p);
    this.hold = { page: p, frac, until: performance.now() + 1600 };
    this.reapply();
  }
  reapply() {
    const hd = this.hold;
    if (!hd || performance.now() > hd.until) { this.hold = null; return; }
    const el = this.els[hd.page];
    this.scroller.scrollTop = Math.max(0, el.offsetTop + hd.frac * el.offsetHeight - PROBE);
  }

  goToPage(p) { this.scrollToPage(clamp(p, 0, this.n - 1), 0); }
  scrollToPosition(t) { this.scrollToPage(clamp(t.page ?? 0, 0, this.n - 1), t.frac ?? 0); }
  keyScroll(kind) { keyScroll(this.scroller, kind, null); }

  // ------------------------------------------------------------ search

  refreshHighlights() { this.real.forEach((p) => this.renderPage(p)); }

  revealHit(hit) {
    this.scrollToPage(hit.page, 0);
    const settle = () => {
      const mk = this.els[hit.page].querySelector('mark.cur');
      if (!mk) return;
      this.hold = null;
      const r = mk.getBoundingClientRect(), sr = this.scroller.getBoundingClientRect();
      this.scroller.scrollTop += r.top - sr.top - sr.height * 0.35;
    };
    requestAnimationFrame(() => requestAnimationFrame(settle));
  }

  destroy() {
    this.dead = true;
    this.io.disconnect();
    this.ro.disconnect();
    this.unsub.forEach((u) => u());
    this.unStore?.();
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.restyleRaf);
    this.root.replaceChildren();
  }
}
