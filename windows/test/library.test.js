import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLibrary, serializeLibrary, LibraryStore, normalizeEntry, progress, pathKey, toIso, EPOCH_ISO } from '../renderer/core/library.js';
import { normalizeSettings, DEFAULTS } from '../renderer/core/settings.js';
import { fold, searchItems, searchText } from '../renderer/core/search.js';

test('v2 round trip', () => {
  const store = new LibraryStore();
  store.set({ ...normalizeEntry({ path: '/a/b.pdf', title: 'B', pageCount: 11, page: 5, x: 12.5, y: 700, scale: 1.25, fit: false, frac: 0.25, reader: true, opened: '2026-12-01T10:00:00.000Z', pinned: true,
    marks: [{ id: 'm1', page: 3, title: 'Intro', note: 'n', color: 'green', date: '2026-12-01T09:00:00.000Z' }] }) });
  const json = JSON.parse(JSON.stringify(store.toJson()));
  assert.equal(json.version, 2);
  const back = parseLibrary(json);
  assert.deepEqual(back[0], store.get('/a/b.pdf'));
  assert.equal(progress(back[0]), 0.5);
});

test('tolerant reading: missing fields, wrong types, garbage, legacy array, bad JSON', () => {
  const e = parseLibrary({ version: 2, entries: [{ path: '/x.pdf' }, { path: 42 }, null, 'x', { title: 'no path' }, { path: '/y.pdf', page: 'abc', fit: 'yes', marks: [{ page: 2 }, 7, { page: -4, color: 'pink' }], frac: 9 }] });
  assert.deepEqual(e.map((x) => x.path), ['/x.pdf', '/y.pdf']);
  const x = e[0];
  assert.equal(x.title, 'x'); assert.equal(x.page, 0); assert.equal(x.fit, true); assert.equal(x.reader, false); assert.equal(x.x, null);
  assert.equal(x.pinned, false); assert.deepEqual(x.marks, []);
  const y = e[1];
  assert.equal(y.page, 0); assert.equal(y.fit, true); assert.equal(y.frac, 1);
  assert.equal(y.marks.length, 2);
  assert.equal(y.marks[1].page, 0); assert.equal(y.marks[1].color, '');
  assert.ok(y.marks[0].id.length > 4);
  assert.deepEqual(parseLibrary('not json'), []);
  assert.deepEqual(parseLibrary(null), []);
  assert.deepEqual(parseLibrary({ entries: 'x' }), []);
  assert.equal(parseLibrary([{ path: '/legacy.pdf', pageCount: 3, opened: 786000000.5 }]).length, 1); // old macOS bare array
});

test('Swift reference-date numbers and ISO strings both become ISO', () => {
  assert.equal(toIso(0), '2001-01-01T00:00:00.000Z');
  assert.equal(toIso('2026-12-01T10:00:00Z'), '2026-12-01T10:00:00.000Z');
  assert.equal(toIso('nonsense'), EPOCH_ISO);
  assert.equal(toIso(undefined, 'x'), 'x');
});

test('Windows paths compare case-insensitively, POSIX paths exactly', () => {
  assert.equal(pathKey('C:/Users/A/x.pdf'), pathKey('c:\\users\\a\\X.pdf'));
  assert.notEqual(pathKey('/a/X.pdf'), pathKey('/a/x.pdf'));
  const s = new LibraryStore();
  s.set(normalizeEntry({ path: 'C:\\Docs\\Book.pdf', pageCount: 2 }));
  assert.ok(s.get('c:/docs/book.pdf'));
});

test('recent excludes never-opened (pinned-only) entries and sorts by opened; pinned sorts by title', () => {
  const s = new LibraryStore();
  s.set(normalizeEntry({ path: '/1.pdf', pageCount: 4, opened: '2026-01-01T00:00:00Z' }));
  s.set(normalizeEntry({ path: '/2.pdf', pageCount: 4, opened: '2026-03-01T00:00:00Z', pinned: true, title: 'Zed' }));
  s.set(normalizeEntry({ path: '/3.pdf', title: 'Alpha', pinned: true }));
  assert.deepEqual(s.recent().map((e) => e.path), ['/2.pdf', '/1.pdf']);
  assert.deepEqual(s.pinned().map((e) => e.title), ['Alpha', 'Zed']);
});

test('serializing keeps unknown-free exact schema keys', () => {
  const e = normalizeEntry({ path: '/p.pdf', pageCount: 1 });
  assert.deepEqual(Object.keys(serializeLibrary([e]).entries[0]), ['path', 'title', 'pageCount', 'page', 'x', 'y', 'scale', 'fit', 'frac', 'reader', 'opened', 'pinned', 'marks']);
});

test('settings are clamped and defaulted', () => {
  assert.deepEqual(normalizeSettings(null), DEFAULTS);
  const s = normalizeSettings({ theme: 'neon', warmth: 5, fontSize: 3, textWidth: 'wide', navPos: 'left', layout: 'two', scanFolders: ['C:\\x', 5] });
  assert.equal(s.theme, 'original'); assert.equal(s.warmth, 1); assert.equal(s.fontSize, 12); assert.equal(s.textWidth, 680);
  assert.equal(s.navPos, 'left'); assert.equal(s.layout, 'two'); assert.deepEqual(s.scanFolders, ['C:\\x']);
});

test('search: fold keeps length; items map back to segments', () => {
  assert.equal(fold('Café Ñandú').length, 'Café Ñandú'.length);
  assert.equal(fold('Café Ñandú'), 'cafe nandu');
  const items = [{ str: 'The quiet ma' }, { str: 'rgin of', hasEOL: true }, { str: 'a page' }];
  const hits = searchItems(items, fold('margin'), 4, 100);
  assert.equal(hits.length, 1);
  assert.deepEqual(hits[0].segs, [{ item: 0, a: 10, b: 12 }, { item: 1, a: 0, b: 4 }]);
  assert.equal(hits[0].page, 4);
  assert.equal(searchItems(items, fold('PAGE'), 0, 100).length, 1);
  assert.equal(searchItems(items, fold('of a'), 0, 100).length, 1); // hasEOL adds a space between items
  assert.deepEqual(searchText('Aa aA aa', 'aa', 2, 2), [{ page: 2, start: 0, end: 2 }, { page: 2, start: 3, end: 5 }]);
});
