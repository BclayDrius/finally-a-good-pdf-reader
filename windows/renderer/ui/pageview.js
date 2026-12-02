// Page mode: pdf.js canvas rendering, continuous scroll, virtualised (only visible pages ±1 are rendered, DOM ±2 rows).
import { pdfjs } from '../core/model.js';
import { h, clamp, iconSvg } from './dom.js';
import { keyScroll } from './keys.js';

const PAD_Y = 16, GAP_Y = 12, SIDE = 20, GAP_X = 10;
const MAX_PIXELS = 24e6;
const PROBE = 3;

export class PageView {
  constructor(model, root) {
    this.m = model;
    model.view = this;
    this.pdf = model.pdf;
    this.root = root;
    this.n = this.pdf.numPages;
    this.layout = model.settings.layout;
    this.per = this.layout === 'two' ? 2 : 1;
    this.nRows = Math.ceil(this.n / this.per);
    this.sizes = new Array(this.n).fill(null);
    this.def = [612, 792];
    this.fit = true;
    this.zoom = 1;
    this.scale = 1;
    this.cur = 0;
    this.live = new Map();
    this.pgs = new Map();
    this.dead = false;
    this.busy = false;
    this.holdUntil = 0;
    this.dirtyLayout = false;
    this.pendingReveal = null;
    this.sizeCursor = 0;

    this.scroller = h('div.pv-scroll', { tabIndex: -1 });
    this.sizer = h('div.pv-sizer');
    this.scroller.append(this.sizer);
    root.replaceChildren(this.scroller);

    this.onScroll = () => { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.update(); this.m.viewMoved(this.currentPage()); }); };
    this.scroller.addEventListener('scroll', this.onScroll, { passive: true });
    this.scroller.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.ro = new ResizeObserver(() => { if (this.ready) this.relayout(); });
    this.ro.observe(this.scroller);
    this.unsub = [
      model.bus.on('marks', () => this.live.forEach((row) => row.pages.forEach((pg) => this.updateRibbon(pg)))),
    ];
    this.init();
  }

  // ------------------------------------------------------------ geometry

  sizeOf(p) { return this.sizes[p] || this.def; }
  rowPages(r) { const a = r * this.per; return this.per === 2 && a + 1 < this.n ? [a, a + 1] : [a]; }
  rowOf(p) { return Math.floor(p / this.per); }

  async init() {
    try {
      const pg1 = await this.pdf.getPage(1);
      const vp = pg1.getViewport({ scale: 1 });
      this.def = [vp.width, vp.height];
      this.sizes[0] = this.def;
      pg1.cleanup();
    } catch { /* default size */ }
    if (this.dead) return;
    const p = this.m.pending ?? { page: 0 };
    this.fit = p.fit ?? this.m.fit ?? true;
    this.zoom = p.scale ?? this.m.zoom ?? 1;
    if (this.layout === 'single') this.cur = clamp(p.page ?? 0, 0, this.n - 1);
    this.computeLayout();
    this.sizer.style.height = `${this.total}px`;
    this.sizer.style.width = `${this.contentW}px`;
    this.ready = true;
    this.scrollToPosition(p);
    this.update();
    this.m.restored();
    this.m.zoomChanged(this.fit, this.fit ? this.scale : this.zoom);
    this.m.viewMoved(this.currentPage());
    this.loadSizes();
  }

  computeLayout() {
    const W = this.scroller.clientWidth;
    this.rowW1 = new Float64Array(this.nRows);
    this.rowH1 = new Float64Array(this.nRows);
    let maxW = 1;
    for (let r = 0; r < this.nRows; r++) {
      let w = 0, hh = 0;
      for (const p of this.rowPages(r)) { const [pw, ph] = this.sizeOf(p); w += pw; hh = Math.max(hh, ph); }
      this.rowW1[r] = w; this.rowH1[r] = hh;
      if (w > maxW) maxW = w;
    }
    const gaps = GAP_X * (this.per - 1);
    this.scale = this.fit ? clamp((W - 2 * SIDE - gaps) / maxW, 0.1, 8) : this.zoom;
    const s = this.scale;
    this.tops = new Float64Array(this.nRows);
    let y = PAD_Y;
    if (this.layout === 'single') {
      this.tops.fill(PAD_Y);
      this.total = this.rowH1[this.cur] * s + 2 * PAD_Y;
    } else {
      for (let r = 0; r < this.nRows; r++) { this.tops[r] = y; y += this.rowH1[r] * s + GAP_Y; }
      this.total = y - GAP_Y + PAD_Y;
    }
    this.contentW = Math.max(W, maxW * s + gaps + 2 * SIDE);
  }

  rowAt(y) {
    if (this.layout === 'single') return this.cur;
    let lo = 0, hi = this.nRows - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.tops[mid] <= y) lo = mid; else hi = mid - 1; }
    return lo;
  }

  /** Rect of a page in scroll-content coordinates. */
  pageRect(p) {
    const r = this.rowOf(p);
    const s = this.scale;
    const rowW = this.rowW1[r] * s + GAP_X * (this.rowPages(r).length - 1);
    let x = (this.contentW - rowW) / 2;
    for (const q of this.rowPages(r)) {
      const [w, hh] = this.sizeOf(q);
      if (q === p) return { left: x, top: this.tops[r], w: w * s, h: hh * s };
      x += w * s + GAP_X;
    }
    return { left: 0, top: this.tops[r], w: 0, h: 0 };
  }

  /** The point at (cx, cy) in scroller-viewport coordinates, as page + offset in PDF points from the page's top-left. */
  anchorAt(cx, cy) {
    const sc = this.scroller;
    const y = sc.scrollTop + cy, x = sc.scrollLeft + cx;
    const r = this.rowAt(y);
    let best = null, bestD = Infinity;
    for (const p of this.rowPages(r)) {
      const rc = this.pageRect(p);
      const d = x < rc.left ? rc.left - x : x > rc.left + rc.w ? x - rc.left - rc.w : 0;
      if (d < bestD) { bestD = d; best = { p, rc }; }
    }
    const s = this.scale;
    return { page: best.p, px: (x - best.rc.left) / s, py: (y - best.rc.top) / s };
  }

  scrollToAnchor(a, cx, cy) {
    const rc = this.pageRect(a.page);
    const s = this.scale;
    const top = rc.top + a.py * s - cy;
    const sc = this.scroller;
    sc.scrollTop = clamp(top, 0, Math.max(0, this.total - sc.clientHeight));
    if (a.px == null || this.fit) sc.scrollLeft = this.fit ? 0 : sc.scrollLeft;
    else sc.scrollLeft = clamp(rc.left + a.px * s - cx, 0, Math.max(0, this.contentW - sc.clientWidth));
  }

  // ------------------------------------------------------------ public view API

  here() {
    if (!this.ready) return null;
    const a = this.anchorAt(0, PROBE); // a probe line just below the edge: immune to sub-pixel rounding of scrollTop
    const [, ph] = this.sizeOf(a.page);
    return { page: a.page, x: this.fit ? 0 : a.px, y: ph - a.py, frac: clamp(a.py / ph, 0, 1) };
  }

  currentPage() {
    const sc = this.scroller;
    if (this.layout === 'single') return this.cur;
    if (sc.scrollTop <= 1) return 0;
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) return this.rowPages(this.nRows - 1)[0];
    return this.rowPages(this.rowAt(sc.scrollTop + sc.clientHeight * 0.4))[0];
  }

  goToPage(p) {
    p = clamp(p, 0, this.n - 1);
    if (this.layout === 'single' && this.cur !== p) { this.setSingle(p); this.scroller.scrollTop = 0; return; }
    this.scrollToAnchor({ page: p, px: null, py: -10 / this.scale }, 0, 0);
  }

  scrollToPosition(t) {
    const p = clamp(t.page ?? 0, 0, this.n - 1);
    if (this.layout === 'single' && this.cur !== p) this.setSingle(p);
    const [, ph] = this.sizeOf(p);
    let py = typeof t.y === 'number' ? ph - t.y : (t.frac ?? 0) * ph;
    py = clamp(py, -PAD_Y / this.scale, ph);
    this.scrollToAnchor({ page: p, px: typeof t.x === 'number' && !this.fit ? t.x : null, py }, 0, PROBE);
    this.update();
  }

  setSingle(p) {
    this.cur = p;
    this.computeLayout();
    this.sizer.style.height = `${this.total}px`;
    this.dropAll();
    this.update();
  }

  keyScroll(kind) {
    keyScroll(this.scroller, kind, this.layout === 'single' ? (dir) => this.turn(dir) : null);
  }
  turn(dir) {
    const p = this.cur + dir;
    if (p < 0 || p >= this.n) return false;
    this.setSingle(p);
    this.scroller.scrollTop = dir < 0 ? this.scroller.scrollHeight : 0;
    this.m.viewMoved(this.cur);
    return true;
  }

  onWheel(e) {
    if (e.ctrlKey) {
      e.preventDefault();
      const rc = this.scroller.getBoundingClientRect();
      this.setZoom(this.scale * Math.exp(-e.deltaY * 0.002), e.clientX - rc.left, e.clientY - rc.top);
      return;
    }
    if (this.layout === 'single' && !this.turnLock) {
      const sc = this.scroller;
      const edge = e.deltaY > 0 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2 ? 1 : e.deltaY < 0 && sc.scrollTop <= 1 ? -1 : 0;
      if (edge && this.turn(edge)) { this.turnLock = true; setTimeout(() => { this.turnLock = false; }, 350); }
    }
  }

  // ------------------------------------------------------------ zoom

  setZoom(scale, ax, ay) {
    scale = clamp(scale, 0.2, 6);
    if (ax == null) { ax = this.scroller.clientWidth / 2; ay = this.scroller.clientHeight / 2; }
    const a = this.anchorAt(ax, ay);
    this.fit = false;
    this.zoom = scale;
    this.afterLayoutChange(a, ax, ay);
    this.m.zoomChanged(false, scale);
  }
  zoomBy(f) { this.setZoom(this.scale * f); }
  fitWidth() {
    const a = this.anchorAt(0, 0);
    this.fit = true;
    this.afterLayoutChange(a, 0, 0);
    this.m.zoomChanged(true, this.scale);
  }

  afterLayoutChange(anchor, cx, cy) {
    this.computeLayout();
    this.sizer.style.height = `${this.total}px`;
    this.sizer.style.width = `${this.contentW}px`;
    this.live.forEach((row, r) => this.placeRow(r, row));
    this.scrollToAnchor(anchor, cx, cy);
    this.holdUntil = performance.now() + 140;
    this.live.forEach((row) => row.pages.forEach((pg) => pg.task?.cancel()));
    this.update();
  }

  relayout() {
    if (!this.ready || this.dead) return;
    const a = this.anchorAt(0, 0);
    this.afterLayoutChange(a, 0, 0);
    if (this.fit) this.m.zoomChanged(true, this.scale);
  }

  // ------------------------------------------------------------ DOM virtualisation

  visibleRange() {
    const sc = this.scroller;
    if (this.layout === 'single') return [this.cur, this.cur];
    return [this.rowAt(sc.scrollTop), this.rowAt(sc.scrollTop + sc.clientHeight)];
  }

  update() {
    if (this.dead || !this.ready) return;
    const [r0, r1] = this.visibleRange();
    this.rv0 = r0; this.rv1 = r1;
    const span = this.layout === 'single' ? 0 : 2; // Single shows exactly one row (all rows share one position)
    const d0 = Math.max(0, r0 - span), d1 = Math.min(this.nRows - 1, r1 + span);
    for (const [r, row] of this.live) if (r < d0 || r > d1) this.dropRow(r, row);
    for (let r = d0; r <= d1; r++) if (!this.live.has(r)) this.addRow(r);
    this.kick();
  }

  addRow(r) {
    const el = h('div.pv-row');
    const row = { el, pages: new Map() };
    for (const p of this.rowPages(r)) {
      const paper = h('div.paper');
      const textEl = h('div.textLayer');
      const ribbon = h('div.ribbon', { html: iconSvg('ribbon', 18).replace('viewBox="0 0 24 24"', 'viewBox="0 0 18 26"').replace(/width="18" height="18"/, 'width="18" height="26"') });
      const pgEl = h('div.page', { dataset: { p } }, paper, textEl, ribbon);
      ribbon.addEventListener('click', () => { this.m.setPanel(true); this.m.setTab('marks'); });
      const pg = { p, el: pgEl, paper, textEl, ribbon, key: '', task: null, tl: null, tlBusy: false, dead: false, hl: new Set(), page: null };
      row.pages.set(p, pg);
      this.pgs.set(p, pg);
      el.append(pgEl);
      this.updateRibbon(pg);
    }
    this.live.set(r, row);
    this.sizer.append(el);
    this.placeRow(r, row);
  }

  placeRow(r, row) {
    const s = this.scale;
    row.el.style.top = `${this.tops[r]}px`;
    row.el.style.width = `${this.contentW}px`;
    row.el.style.height = `${this.rowH1[r] * s}px`;
    for (const [p, pg] of row.pages) {
      const rc = this.pageRect(p);
      Object.assign(pg.el.style, { left: `${rc.left}px`, top: '0px', width: `${rc.w}px`, height: `${rc.h}px` });
      pg.el.style.setProperty('--total-scale-factor', s);
    }
  }

  dropRow(r, row) {
    for (const [p, pg] of row.pages) {
      pg.dead = true;
      pg.task?.cancel();
      pg.tl?.cancel?.();
      const c = pg.paper.firstChild;
      if (c) { c.width = 0; c.height = 0; }
      pg.page?.cleanup?.();
      this.pgs.delete(p);
    }
    row.el.remove();
    this.live.delete(r);
  }
  dropAll() { for (const [r, row] of [...this.live]) this.dropRow(r, row); }

  // ------------------------------------------------------------ rendering

  kick() {
    if (this.busy || this.dead) return;
    const wait = this.holdUntil - performance.now();
    if (wait > 0) { clearTimeout(this.holdT); this.holdT = setTimeout(() => this.kick(), wait + 5); return; }
    this.busy = true;
    (async () => {
      try {
        for (;;) {
          const pg = this.nextPending();
          if (!pg) break;
          await this.renderPage(pg);
        }
      } finally {
        this.busy = false;
        if (this.dirtyLayout && !this.dead) { this.dirtyLayout = false; this.relayout(); }
      }
    })();
  }

  keyFor() { return `${this.scale.toFixed(4)}|${window.devicePixelRatio || 1}`; }

  nextPending() {
    const key = this.keyFor();
    const mid = (this.rv0 + this.rv1) / 2;
    let best = null, bd = Infinity;
    for (const [r, row] of this.live) {
      if (r < this.rv0 - 1 || r > this.rv1 + 1) continue;
      for (const pg of row.pages.values()) {
        if (pg.key === key || pg.failed === key) continue;
        const d = Math.abs(r - mid);
        if (d < bd) { bd = d; best = pg; }
      }
    }
    return best;
  }

  async renderPage(pg) {
    const key = this.keyFor();
    const dpr = window.devicePixelRatio || 1;
    try {
      const page = pg.page ?? (pg.page = await this.pdf.getPage(pg.p + 1));
      if (pg.dead) return;
      const base = page.getViewport({ scale: 1 });
      this.noteSize(pg.p, base.width, base.height);
      let k = this.scale * dpr;
      let vp = page.getViewport({ scale: k });
      if (vp.width * vp.height > MAX_PIXELS) { k *= Math.sqrt(MAX_PIXELS / (vp.width * vp.height)); vp = page.getViewport({ scale: k }); }
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
      const task = page.render({ canvas, viewport: vp });
      pg.task = task;
      await task.promise;
      pg.task = null;
      if (pg.dead) return;
      pg.paper.replaceChildren(canvas);
      pg.key = key;
      if (!pg.tl && !pg.tlBusy) await this.renderText(pg, page);
    } catch (e) {
      if (e?.name === 'RenderingCancelledException') return;
      pg.failed = key;
      console.error('render failed', pg.p, e);
    }
  }

  async renderText(pg, page) {
    pg.tlBusy = true;
    pg.textEl.replaceChildren();
    const tl = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: pg.textEl, viewport: page.getViewport({ scale: this.scale }) });
    pg.tl = tl;
    try { await tl.render(); } catch { pg.tl = null; pg.tlBusy = false; return; }
    pg.tlBusy = false;
    if (pg.dead) return;
    this.applyHighlights(pg);
    this.ensureHitVisible();
  }

  noteSize(p, w, hh) {
    const cur = this.sizes[p] || this.def;
    const same = Math.abs(cur[0] - w) < 0.5 && Math.abs(cur[1] - hh) < 0.5;
    if (!this.sizes[p] || !same) this.sizes[p] = same ? cur : [w, hh];
    if (!same) this.dirtyLayout = true;
  }

  /** Learns every page's size in the background (a few pages per tick) so scroll positions of mixed-size documents are exact. */
  async loadSizes() {
    let changed = false;
    let last = performance.now();
    while (this.sizeCursor < this.n && !this.dead) {
      const i = this.sizeCursor++;
      if (!this.sizes[i]) {
        try {
          const pg = await this.pdf.getPage(i + 1);
          const vp = pg.getViewport({ scale: 1 });
          pg.cleanup();
          if (Math.abs(vp.width - this.def[0]) > 0.5 || Math.abs(vp.height - this.def[1]) > 0.5) { this.sizes[i] = [vp.width, vp.height]; changed = true; }
          else this.sizes[i] = this.def;
        } catch { this.sizes[i] = this.def; }
      }
      if (performance.now() - last > 10) { await new Promise((r) => setTimeout(r, 0)); last = performance.now(); }
    }
    if (changed && !this.dead) this.relayout();
  }

  // ------------------------------------------------------------ bookmarks ribbon & search highlights

  updateRibbon(pg) {
    const ms = this.m.marks.filter((x) => x.page === pg.p);
    pg.el.classList.toggle('marked', ms.length > 0);
    if (ms.length) {
      pg.el.style.setProperty('--rc', ms[0].color ? `var(--mark-${ms[0].color})` : 'var(--tint)');
      pg.ribbon.title = ms.map((x) => x.title || 'Bookmark').join('\n');
    }
  }

  refreshHighlights() { this.live.forEach((row) => row.pages.forEach((pg) => this.applyHighlights(pg))); }

  applyHighlights(pg) {
    const tl = pg.tl;
    if (!tl) return;
    for (const k of pg.hl) { const d = tl.textDivs[k]; if (d) d.textContent = tl.textContentItemsStr[k]; }
    pg.hl.clear();
    const s = this.m.search;
    const hits = s.byPage.get(pg.p);
    if (!hits?.length) return;
    const cur = s.hits[s.index];
    const byItem = new Map();
    for (const hit of hits) for (const seg of hit.segs) {
      const a = byItem.get(seg.item) ?? byItem.set(seg.item, []).get(seg.item);
      a.push({ a: seg.a, b: seg.b, cur: hit === cur });
    }
    for (const [k, segs] of byItem) {
      const d = tl.textDivs[k];
      const text = tl.textContentItemsStr[k];
      if (!d || text == null) continue;
      segs.sort((x, y) => x.a - y.a);
      const nodes = [];
      let pos = 0;
      for (const sg of segs) {
        if (sg.a > pos) nodes.push(text.slice(pos, sg.a));
        nodes.push(h('mark', { className: sg.cur ? 'hit cur' : 'hit', text: text.slice(sg.a, sg.b) }));
        pos = sg.b;
      }
      if (pos < text.length) nodes.push(text.slice(pos));
      d.replaceChildren(...nodes);
      pg.hl.add(k);
    }
  }

  revealHit(hit) {
    this.pendingReveal = hit;
    if (this.layout === 'single' && this.cur !== hit.page) this.setSingle(hit.page);
    const pg = this.pgs.get(hit.page);
    if (!pg || !pg.tl) {
      if (!this.isNear(hit.page)) this.scrollToAnchor({ page: hit.page, px: null, py: 0 }, 0, this.scroller.clientHeight * 0.3);
      this.update();
      return;
    }
    this.ensureHitVisible();
  }
  isNear(p) {
    const rc = this.pageRect(p);
    const sc = this.scroller;
    return rc.top + rc.h > sc.scrollTop && rc.top < sc.scrollTop + sc.clientHeight;
  }
  ensureHitVisible() {
    const hit = this.pendingReveal;
    if (!hit) return;
    const pg = this.pgs.get(hit.page);
    if (!pg?.tl) return;
    this.pendingReveal = null;
    const el = pg.el.querySelector('mark.cur');
    if (!el) return;
    const r = el.getBoundingClientRect(), sr = this.scroller.getBoundingClientRect();
    if (r.top < sr.top + 70 || r.bottom > sr.bottom - 70) this.scroller.scrollTop += r.top - sr.top - sr.height * 0.35;
    if (r.left < sr.left + 20 || r.right > sr.right - 20) this.scroller.scrollLeft += r.left - sr.left - sr.width * 0.3;
  }

  destroy() {
    this.dead = true;
    this.unsub.forEach((u) => u());
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
    clearTimeout(this.holdT);
    this.dropAll();
    this.root.replaceChildren();
  }
}
