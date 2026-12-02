// library.json (schema v2, shared with the macOS app). Pure functions only: reading is tolerant, writing is exact.
//
// { "version": 2, "entries": [ { path, title, pageCount, page, x, y, scale, fit, frac, reader,
//                                opened (ISO-8601), pinned, marks: [ { id, page, title, note, color, date } ] } ] }
//
// `page` is 0-based. `x`/`y` are the PDF-space (points, y up) coordinates of the top-left corner of the visible area.

export const VERSION = 2;
export const MARK_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
export const EPOCH_ISO = '1970-01-01T00:00:00.000Z';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const optNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v, d = '') => (typeof v === 'string' ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** Swift's default JSONEncoder writes dates as seconds since 2001-01-01; ISO strings come from v2. Accept both. */
export function toIso(v, fallback = EPOCH_ISO) {
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isNaN(t) ? fallback : new Date(t).toISOString();
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    const ms = v < 1e10 ? (v + 978307200) * 1000 : v; // reference-date seconds, else already epoch millis
    return new Date(ms).toISOString();
  }
  return fallback;
}

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

export function normalizeMark(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const page = Math.max(0, Math.floor(num(raw.page, 0)));
  const color = MARK_COLORS.includes(raw.color) ? raw.color : '';
  return {
    id: str(raw.id) || uid(),
    page,
    title: str(raw.title),
    note: str(raw.note),
    color,
    date: toIso(raw.date, new Date().toISOString()),
  };
}

export function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.path !== 'string' || raw.path === '') return null;
  const pageCount = Math.max(0, Math.floor(num(raw.pageCount, 0)));
  const title = str(raw.title) || raw.path.replace(/^.*[\\/]/, '').replace(/\.pdf$/i, '');
  const marks = Array.isArray(raw.marks) ? raw.marks.map(normalizeMark).filter(Boolean) : [];
  return {
    path: raw.path,
    title,
    pageCount,
    page: Math.max(0, Math.floor(num(raw.page, 0))),
    x: optNum(raw.x),
    y: optNum(raw.y),
    scale: optNum(raw.scale),
    fit: bool(raw.fit, true),
    frac: Math.min(1, Math.max(0, num(raw.frac, 0))),
    reader: bool(raw.reader, false),
    opened: toIso(raw.opened),
    pinned: bool(raw.pinned, false),
    marks,
  };
}

/** Accepts the v2 object, the legacy bare array, null or garbage. Never throws. */
export function parseLibrary(json) {
  let data = json;
  if (typeof json === 'string') { try { data = JSON.parse(json); } catch { return []; } }
  const list = Array.isArray(data) ? data : Array.isArray(data?.entries) ? data.entries : [];
  const seen = new Map();
  for (const r of list) {
    const e = normalizeEntry(r);
    if (e) seen.set(pathKey(e.path), e);
  }
  return [...seen.values()];
}

export function serializeLibrary(entries) {
  return { version: VERSION, entries: entries.map((e) => ({ ...e, marks: e.marks.map((m) => ({ ...m })) })) };
}

/** Windows paths are case-insensitive and may mix separators. */
export function pathKey(p) {
  return /^[a-z]:[\\/]/i.test(p) || p.startsWith('\\\\') ? p.replace(/\//g, '\\').toLowerCase() : p;
}

export const progress = (e) => (e.pageCount > 1 ? Math.min(1, e.page / (e.pageCount - 1)) : 0);
export const hasBeenOpened = (e) => e.pageCount > 0 && e.opened !== EPOCH_ISO;

export function fileTitle(path) { return path.replace(/^.*[\\/]/, '').replace(/\.pdf$/i, ''); }

/** In-memory library with change notification. */
export class LibraryStore {
  constructor(entries = [], onChange = () => {}) {
    this.map = new Map(entries.map((e) => [pathKey(e.path), e]));
    this.onChange = onChange;
  }
  static fromJson(json, onChange) { return new LibraryStore(parseLibrary(json), onChange); }

  get(path) { return this.map.get(pathKey(path)) ?? null; }
  all() { return [...this.map.values()]; }
  set(e) { this.map.set(pathKey(e.path), e); this.onChange(); return e; }
  remove(path) { this.map.delete(pathKey(path)); this.onChange(); }

  /** Existing entry, or a fresh one (not stored until `set`). */
  ensure(path, title = fileTitle(path), pageCount = 0) {
    return this.get(path) ?? normalizeEntry({ path, title, pageCount, opened: EPOCH_ISO });
  }

  recent(n = 12) {
    return this.all().filter(hasBeenOpened).sort((a, b) => Date.parse(b.opened) - Date.parse(a.opened)).slice(0, n);
  }
  pinned() {
    return this.all().filter((e) => e.pinned).sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  }
  toJson() { return serializeLibrary(this.all()); }
}
