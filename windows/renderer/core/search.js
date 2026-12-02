// Search helpers (pure). Matching is case- and diacritic-insensitive but KEEPS string length, so offsets map back 1:1.

/** Fold a string to a same-length key: lowercase, accents removed. */
export function fold(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c < '\u0080') { out += c.toLowerCase(); continue; }
    const f = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    out += f.length >= 1 ? f[0] : c;
  }
  return out;
}

/** All occurrences of an already-folded needle in an already-folded haystack: [[start,end],…] (max `limit`). */
export function findAll(hay, needle, limit = Infinity) {
  const out = [];
  if (!needle) return out;
  let from = 0;
  while (out.length < limit) {
    const i = hay.indexOf(needle, from);
    if (i < 0) break;
    out.push([i, i + needle.length]);
    from = i + Math.max(1, needle.length);
  }
  return out;
}

/**
 * Search the text items of ONE page. Items are concatenated (a space is added after items that end a line),
 * then every hit is mapped back to the items it touches: { page, segs: [{ item, a, b }] } where a/b index into item.str.
 */
export function searchItems(items, foldedNeedle, page, limit) {
  const strs = [];
  const starts = [];
  let text = '';
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    starts.push(text.length);
    strs.push(it.str);
    text += it.str;
    if (it.hasEOL) text += ' ';
  }
  const hits = [];
  for (const [s, e] of findAll(fold(text), foldedNeedle, limit)) {
    const segs = [];
    for (let k = 0; k < strs.length; k++) {
      const a = starts[k];
      const b = a + strs[k].length;
      if (b <= s) continue;
      if (a >= e) break;
      segs.push({ item: k, a: Math.max(s, a) - a, b: Math.min(e, b) - a });
    }
    if (segs.length) hits.push({ page, segs });
  }
  return hits;
}

/** Search reflowed reader text of one page: { page, start, end }. */
export function searchText(text, foldedNeedle, page, limit) {
  return findAll(fold(text), foldedNeedle, limit).map(([start, end]) => ({ page, start, end }));
}
