// The app's state and behaviour (the equivalent of AppModel.swift). UI modules read it and listen to `bus`.
import * as pdfjs from '../vendor/pdfjs/pdf.min.mjs';
import { Bus } from './bus.js';
import { NavHistory } from './history.js';
import { LibraryStore, fileTitle, normalizeEntry, EPOCH_ISO } from './library.js';
import { normalizeSettings, DEFAULTS } from './settings.js';
import { lookMatrix, themeIsDark } from './color.js';
import { ReaderStore } from './readerstore.js';
import { fold, searchItems, searchText } from './search.js';
import { debounce } from '../ui/dom.js';

const VENDOR = new URL('../vendor/pdfjs/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = `${VENDOR}pdf.worker.min.mjs`;

export const DOC_OPTS = {
  cMapUrl: `${VENDOR}cmaps/`, cMapPacked: true, standardFontDataUrl: `${VENDOR}standard_fonts/`,
  wasmUrl: `${VENDOR}wasm/`, iccUrl: `${VENDOR}iccs/`, isEvalSupported: false, enableXfa: false, useSystemFonts: false,
};
export { pdfjs };

export const MAX_HITS = 1000;
const yieldMain = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

export class Model {
  constructor(host, boot) {
    this.host = host;
    this.boot = boot;
    this.bus = new Bus();
    this.hooks = { askPassword: async () => null };

    this.settings = normalizeSettings(boot.settings);
    this.lib = LibraryStore.fromJson(boot.library, () => this.saveLibrary());
    this.history = new NavHistory();

    // document
    this.pdf = null;
    this.path = '';
    this.title = '';
    this.pageCount = 0;
    this.pageIndex = 0;
    this.mode = 'page';
    this.marks = [];
    this.fit = true;
    this.zoom = 1;
    this.pending = null;
    this.view = null;
    this.readerStore = null;
    this.fullScreen = false;
    this.tab = 'look';
    this.panelBeforeFS = true;
    this.docToken = 0;
    this.openingPath = '';

    this.search = { query: '', hits: [], index: 0, running: false, searched: false, found: 0, byPage: new Map() };
    this.searchToken = 0;

    this.scan = { running: false, done: false, items: [], dirs: [], current: '', id: 0, truncated: false };

    this.saveLibrary = debounce(() => host.saveLibrary(this.lib.toJson()), 900);
    this.saveSettings = debounce(() => host.saveSettings(this.settings), 500);
    this.settleTimer = 0;

    host.onScanBatch(({ id, items }) => { if (id === this.scan.id) { this.scan.items.push(...items); this.bus.emit('scan'); } });
    host.onScanProgress(({ id, dir }) => { if (id === this.scan.id) { this.scan.current = dir; this.bus.emit('scan:progress'); } });
    host.onScanDone(({ id, truncated }) => {
      if (id !== this.scan.id) return;
      this.scan.running = false; this.scan.done = true; this.scan.truncated = !!truncated; this.scan.current = '';
      this.bus.emit('scan');
    });
  }

  // ---------------------------------------------------------------- look & chrome settings

  get look() { return this.settings; }
  get matrix() { return lookMatrix(this.settings.theme, this.settings.warmth, this.settings.dim, this.settings.contrast); }
  get isDark() { return themeIsDark(this.settings.theme); }

  set(patch, evt = 'look') {
    Object.assign(this.settings, patch);
    this.saveSettings();
    this.bus.emit(evt, patch);
  }
  setLook(patch) { this.set(patch, 'look'); }

  get panelOpen() { return this.settings.panelOpen; }
  setPanel(open) { if (this.fullScreen) return; this.set({ panelOpen: open }, 'panel'); }
  togglePanel() { this.setPanel(!this.settings.panelOpen); }
  setTab(t) { this.tab = t; this.bus.emit('tab'); }
  setNavPos(p) { this.set({ navPos: p }, 'navpos'); }

  setLayout(l) {
    if (this.mode !== 'page') { this.settings.layout = l; this.saveSettings(); this.setMode('page'); this.bus.emit('layout'); return; }
    const here = this.view?.here?.();
    this.settings.layout = l; this.saveSettings();
    this.pending = here ? { page: here.page, frac: here.frac, fit: this.fit, scale: this.zoom } : this.pending;
    this.bus.emit('layout');
    this.bus.emit('view:rebuild');
  }

  focusSearch() {
    if (!this.pdf) return;
    if (!this.fullScreen) this.setPanel(true);
    this.setTab('find');
    this.bus.emit('find:focus');
  }

  setFullScreen(on) { this.host.setFullScreen(on); }
  toggleFullScreen() { this.setFullScreen(!this.fullScreen); }
  fullScreenChanged(on) {
    if (on === this.fullScreen) return;
    this.fullScreen = on;
    if (on) { this.panelBeforeFS = this.settings.panelOpen; } else { this.settings.panelOpen = this.panelBeforeFS; }
    this.bus.emit('fullscreen', on);
    this.bus.emit('panel');
  }

  toast(text, action) { this.bus.emit('toast', { text, action }); }

  // ---------------------------------------------------------------- opening / closing

  async openDialog() {
    const files = await this.host.openDialog();
    if (files?.[0]) await this.openPath(files[0], { fromDialog: true });
  }

  async openPath(path, { silent = false, fromDialog = false, atPage = null } = {}) {
    if (!path || this.openingPath === path) return false;
    if (atPage != null && path === this.path) { this.goTo(atPage); return true; }
    this.openingPath = path;
    let loading = null;
    try {
      let bytes;
      try { bytes = await this.host.readFile(path); } catch {
        if (!silent) this.toast('Couldn’t open this file. It may have been moved or deleted.');
        return false;
      }
      loading = pdfjs.getDocument({ data: bytes, ...DOC_OPTS });
      let password = null;
      loading.onPassword = async (update, reason) => {
        const pw = await this.hooks.askPassword(fileTitle(path), reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD);
        if (pw == null) { loading.destroy().catch(() => {}); return; }
        password = pw; update(pw);
      };
      let pdf;
      try { pdf = await loading.promise; } catch (e) {
        if (e?.name === 'PasswordException') { if (!silent) this.toast('The PDF stayed locked.'); }
        else if (!silent) this.toast('Couldn’t open this file. It doesn’t look like a valid PDF.');
        return false;
      }
      this.captureLocation(); this.flush();
      this.teardown();

      const existing = this.lib.get(path);
      const e = existing ?? normalizeEntry({ path, title: fileTitle(path), pageCount: pdf.numPages, opened: EPOCH_ISO });
      const next = { ...e, pageCount: pdf.numPages, opened: new Date().toISOString() };
      next.page = Math.min(Math.max(0, next.page), Math.max(0, pdf.numPages - 1));
      this.lib.set(next);

      this.pdf = pdf; this.password = password; this.path = path; this.title = next.title; this.pageCount = pdf.numPages;
      this.pageIndex = next.page; this.marks = next.marks; this.fit = next.fit; this.zoom = next.scale ?? 1;
      this.history.clear();
      this.search = { query: '', hits: [], index: 0, running: false, searched: false, found: 0, byPage: new Map() };
      this.bus.emit('search');
      this.pending = { page: next.page, x: next.x, y: next.y, frac: next.frac, fit: next.fit, scale: next.scale };
      if (atPage != null) { const pg = Math.min(Math.max(0, atPage), pdf.numPages - 1); this.pending = { ...this.pending, page: pg, x: null, y: null, frac: 0 }; this.pageIndex = pg; }
      this.mode = next.reader ? 'reader' : 'page';
      this.docToken++;
      this.settings.lastPath = path; this.saveSettings();
      this.host.addRecent(path);
      this.host.setTitle(`${this.title} — Finally a good PDF reader`);
      if (this.mode === 'reader') this.ensureReaderStore();
      this.bus.emit('doc');
      this.bus.emit('history'); this.bus.emit('marks'); this.bus.emit('page'); this.bus.emit('mode');
      if (fromDialog && !next.pinned && !existing) this.toast('Added to your library.', { label: 'Pin', fn: () => this.pin(path, true) });
      return true;
    } finally {
      this.openingPath = '';
    }
  }

  teardown() {
    clearTimeout(this.settleTimer);
    this.readerStore?.cancel(); this.readerStore = null;
    this.searchToken++;
    const old = this.pdf;
    this.pdf = null;
    this.view = null;
    old?.loadingTask?.destroy?.()?.catch?.(() => {});
  }

  closeDoc() {
    this.captureLocation(); this.flush();
    this.teardown();
    this.path = ''; this.title = ''; this.pageCount = 0; this.marks = []; this.pending = null;
    this.history.clear();
    this.settings.lastPath = ''; this.saveSettings();
    this.host.setTitle('Finally a good PDF reader');
    this.bus.emit('doc'); this.bus.emit('history'); this.bus.emit('mode');
  }

  /** Called by a view when it finished its initial restore. */
  restored() {
    this.pending = null;
    this.history.settled = this.view?.here?.() ?? null;
  }

  // ---------------------------------------------------------------- position (saved automatically, debounced)

  here() { return this.pdf ? (this.view?.here?.() ?? { page: this.pageIndex }) : null; }

  captureLocation() {
    if (!this.path || !this.pdf) return;
    const e = this.lib.get(this.path);
    if (!e) return;
    const next = { ...e, page: this.pageIndex, reader: this.mode === 'reader', marks: this.marks, pageCount: this.pageCount };
    if (!this.pending) {
      const here = this.view?.here?.();
      if (here) {
        next.page = here.page;
        if (this.mode === 'page') { next.x = here.x ?? null; next.y = here.y ?? null; next.fit = this.fit; next.scale = this.zoom; next.frac = here.frac ?? e.frac; }
        else next.frac = here.frac ?? 0;
      }
    }
    this.lib.set(next);
  }

  /** Persist everything right now (quit, blur, closing a document). */
  flush() {
    this.saveLibrary.cancel(); this.saveSettings.cancel();
    this.host.saveLibrary(this.lib.toJson());
    this.host.saveSettings(this.settings);
  }
  async flushAsync() {
    this.captureLocation();
    this.saveLibrary.cancel(); this.saveSettings.cancel();
    await Promise.all([this.host.saveLibraryNow(this.lib.toJson()), this.host.saveSettingsNow(this.settings)]);
  }

  /** The view reports scrolling; saving and the "way back" logic wait until the scrolling stops. */
  viewMoved(page) {
    if (page !== this.pageIndex) { this.pageIndex = page; this.bus.emit('page'); }
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.settle(), 700);
  }
  settle() {
    if (!this.pdf || this.pending) return;
    const before = this.history.back.length;
    this.history.noteSettled(this.here());
    if (this.history.back.length !== before) this.bus.emit('history');
    this.captureLocation();
  }

  // ---------------------------------------------------------------- modes & navigation

  setMode(m) {
    if (!this.pdf || m === this.mode) return;
    const here = this.view?.here?.() ?? { page: this.pageIndex };
    this.captureLocation();
    this.pending = { page: here.page, frac: m === 'reader' ? (here.frac ?? 0) : (here.frac ?? 0), fit: this.fit, scale: this.zoom };
    this.mode = m;
    if (m === 'reader') this.ensureReaderStore();
    this.bus.emit('mode');
    this.bus.emit('view:rebuild');
    if (this.search.searched || this.search.running) this.runSearch();
  }
  toggleMode() { this.setMode(this.mode === 'page' ? 'reader' : 'page'); }
  /** Touching any text control switches to Reader, so every click does something visible. */
  toReader() { if (this.mode !== 'reader') this.setMode('reader'); }
  toPage() { if (this.mode !== 'page') this.setMode('page'); }

  goTo(p, { record = true } = {}) {
    if (!this.pdf) return;
    p = Math.min(Math.max(0, Math.round(p)), this.pageCount - 1);
    if (record && p !== this.pageIndex) this.recordJump();
    this.view?.goToPage(p);
    this.pageIndex = p;
    this.bus.emit('page');
  }
  get step() { return this.mode === 'page' && this.settings.layout === 'two' ? 2 : 1; }
  next() { this.goTo(this.pageIndex + this.step, { record: false }); }
  prev() { this.goTo(this.pageIndex - this.step, { record: false }); }

  recordJump() { this.history.recordJump(this.here()); this.bus.emit('history'); }

  goBack() {
    const t = this.history.goBack(this.here());
    if (t) { this.moveTo(t); this.bus.emit('history'); }
  }
  goForward() {
    const t = this.history.goForward(this.here());
    if (t) { this.moveTo(t); this.bus.emit('history'); }
  }
  dismissBack() { this.history.dismiss(); this.bus.emit('history'); }
  moveTo(t) { this.view?.scrollToPosition(t); this.pageIndex = t.page; this.bus.emit('page'); }

  // zoom / font size: one set of shortcuts, context-aware
  bigger() { if (this.mode === 'reader') this.setLook({ fontSize: Math.min(44, this.settings.fontSize + 1) }); else this.view?.zoomBy?.(1.15); }
  smaller() { if (this.mode === 'reader') this.setLook({ fontSize: Math.max(12, this.settings.fontSize - 1) }); else this.view?.zoomBy?.(1 / 1.15); }
  fitWidth() { if (this.mode === 'page') this.view?.fitWidth?.(); }
  zoomChanged(fit, zoom) { this.fit = fit; this.zoom = zoom; this.bus.emit('zoom'); }

  // ---------------------------------------------------------------- bookmarks

  get isMarked() { return this.marks.some((m) => m.page === this.pageIndex); }

  async firstLine(page) {
    try {
      const pg = await this.pdf.getPage(page + 1);
      const tc = await pg.getTextContent();
      pg.cleanup();
      let t = '';
      for (const it of tc.items) { if (typeof it.str === 'string') { t += it.str; if (it.hasEOL && t.trim()) break; } }
      t = t.replace(/\s+/g, ' ').trim();
      return t.length > 70 ? `${t.slice(0, 70)}…` : t;
    } catch { return ''; }
  }

  async addMark(page = this.pageIndex) {
    if (!this.pdf) return null;
    const doc = this.docToken;
    const title = await this.firstLine(page);
    if (doc !== this.docToken) return null;
    const m = { id: crypto.randomUUID(), page, title, note: '', color: '', date: new Date().toISOString() };
    this.marks.push(m);
    this.marks.sort((a, b) => a.page - b.page || Date.parse(a.date) - Date.parse(b.date));
    this.marksChanged();
    this.toast(`Bookmarked page ${page + 1}.`);
    return m;
  }
  updateMark(id, patch) {
    const m = this.marks.find((x) => x.id === id);
    if (!m) return;
    Object.assign(m, patch);
    this.marksChanged();
  }
  removeMark(id) { this.marks = this.marks.filter((m) => m.id !== id); this.marksChanged(); }
  marksChanged() {
    this.captureLocation();
    this.bus.emit('marks');
  }
  nextMark(dir) {
    const cur = this.pageIndex;
    const target = dir > 0 ? this.marks.find((m) => m.page > cur) : [...this.marks].reverse().find((m) => m.page < cur);
    if (target) this.goTo(target.page); else this.toast(dir > 0 ? 'No later bookmark.' : 'No earlier bookmark.');
  }

  // ---------------------------------------------------------------- library

  pin(path, on = true) {
    const e = this.lib.get(path) ?? normalizeEntry({ path, title: fileTitle(path), opened: EPOCH_ISO });
    this.lib.set({ ...e, pinned: on });
    if (path === this.path) { /* marks live in `this.marks`, already shared by reference */ }
    this.saveLibrary();
    this.bus.emit('library');
  }
  removeFromLibrary(path) {
    if (path === this.path) return;
    this.lib.remove(path);
    this.bus.emit('library');
  }

  async scanStart() {
    this.host.scanCancel();
    this.scan = { running: true, done: false, items: [], dirs: [], current: '', id: 0, truncated: false };
    const { id } = await this.host.scanStart(this.settings.scanFolders);
    this.scan.id = id;
    this.bus.emit('scan');
  }
  scanCancel() { this.host.scanCancel(); }

  // ---------------------------------------------------------------- reader text

  ensureReaderStore() {
    if (this.readerStore || !this.pdf) return this.readerStore;
    this.readerStore = new ReaderStore(this.pdf);
    this.readerStore.start();
    return this.readerStore;
  }

  // ---------------------------------------------------------------- search

  setQuery(q) { this.search.query = q; }

  async runSearch() {
    const q = this.search.query.trim();
    if (q.length < 2 || !this.pdf) return this.clearSearch(true);
    const token = ++this.searchToken;
    const s = (this.search = { query: this.search.query, ranQuery: q, hits: [], index: 0, running: true, searched: false, found: 0, byPage: new Map() });
    this.bus.emit('search');
    const needle = fold(q);
    const hits = [];
    let last = performance.now();
    let lastUi = last;
    try {
      if (this.mode === 'reader') {
        const store = this.ensureReaderStore();
        await store.whenDone;
        for (let i = 0; i < this.pageCount && hits.length < MAX_HITS; i++) {
          hits.push(...searchText(store.pages[i] ?? '', needle, i, MAX_HITS - hits.length));
        }
      } else {
        for (let i = 0; i < this.pageCount && hits.length < MAX_HITS; i++) {
          if (token !== this.searchToken) return;
          const pg = await this.pdf.getPage(i + 1);
          const tc = await pg.getTextContent();
          pg.cleanup();
          hits.push(...searchItems(tc.items, needle, i, MAX_HITS - hits.length));
          s.found = hits.length;
          const now = performance.now();
          if (now - last > 12) { await yieldMain(); last = performance.now(); }
          if (now - lastUi > 150) { lastUi = now; this.bus.emit('search:progress'); }
        }
      }
    } catch (e) { console.error('search failed', e); }
    if (token !== this.searchToken) return;
    s.hits = hits; s.index = 0; s.running = false; s.searched = true; s.found = hits.length;
    for (const h of hits) { const a = s.byPage.get(h.page); if (a) a.push(h); else s.byPage.set(h.page, [h]); }
    if (hits.length) this.recordJump();
    this.bus.emit('search');
    this.showHit();
  }

  clearSearch(keepQuery = false) {
    this.searchToken++;
    this.search = { query: keepQuery ? this.search.query : '', hits: [], index: 0, running: false, searched: false, found: 0, byPage: new Map() };
    this.bus.emit('search');
    this.view?.refreshHighlights?.();
  }

  stepHit(dir) {
    const s = this.search;
    if (!s.hits.length) return;
    s.index = (s.index + dir + s.hits.length) % s.hits.length;
    this.bus.emit('search');
    this.showHit();
  }

  showHit() {
    const s = this.search;
    const h = s.hits[s.index];
    this.view?.refreshHighlights?.();
    if (h) { this.view?.revealHit?.(h); this.pageIndex = h.page; this.bus.emit('page'); }
  }
}

export { DEFAULTS };
