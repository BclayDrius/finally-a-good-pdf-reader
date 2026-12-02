// 1:1 port of Sources/ReaderCore/Reflow.swift: turns hard-wrapped extracted text into flowing paragraphs.

const WS = /^[ \t   -   　]+|[ \t   -   　]+$/g;
const len = (s) => { let n = 0; for (const _ of s) n++; return n; }; // Swift's String.count (code points are close enough)
const SENTENCE_END = '.!?:;”"';

export function reflow(raw) {
  const lines = String(raw).replace(/\r/g, '\n').split('\n').map((l) => l.replace(WS, ''));
  let maxLen = 0;
  for (const l of lines) maxLen = Math.max(maxLen, len(l));
  if (maxLen === 0) return '';
  let out = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === '') {
      if (out !== '' && !out.endsWith('\n')) out += '\n';
      continue;
    }
    out += line;
    const next = i + 1 < lines.length ? lines[i + 1] : '';
    const nextFirst = next === '' ? '' : String.fromCodePoint(next.codePointAt(0));
    const last = line.slice(-1);
    if (next === '') {
      out += '\n';
    } else if (line.endsWith('-') && /\p{Ll}/u.test(nextFirst)) {
      out = out.slice(0, -1); // de-hyphenate a wrapped word
    } else if (len(line) < maxLen * 0.62 && SENTENCE_END.includes(last)) {
      out += '\n'; // short line ending a sentence = paragraph end
    } else if (len(line) < maxLen * 0.5 && (/\p{Lu}/u.test(nextFirst) || /\p{N}/u.test(nextFirst))) {
      out += '\n'; // short line, no full stop, next starts a new sentence = heading
    } else {
      out += ' ';
    }
  }
  return out.trim();
}

/**
 * Build the raw (hard-wrapped) text of a pdf.js text content: items on one baseline form a line, and a vertical gap clearly
 * larger than the page's usual line pitch (or a change of type size, or jumping back up a column) becomes a blank line.
 */
export function itemsToRaw(items) {
  const lines = [];
  let cur = null;
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    const y = it.transform ? it.transform[5] : 0;
    const hgt = Math.abs(it.height || (it.transform ? it.transform[3] : 0) || 0);
    if (cur && Math.abs(y - cur.y) <= Math.max(cur.h, hgt, 1) * 0.5) {
      cur.text += it.str;
      cur.h = Math.max(cur.h, hgt);
    } else {
      cur = { y, h: hgt, text: it.str };
      lines.push(cur);
    }
    if (it.hasEOL) cur = null;
  }
  const L = lines.filter((l) => l.text.trim() !== '');
  const gaps = [];
  for (let i = 1; i < L.length; i++) {
    const g = L[i - 1].y - L[i].y;
    if (g > 0 && Math.abs(L[i].h - L[i - 1].h) < 0.25 * Math.max(L[i].h, 1)) gaps.push(g);
  }
  gaps.sort((a, b) => a - b);
  const pitch = gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : 0;
  let out = '';
  L.forEach((l, i) => {
    if (i) {
      const p = L[i - 1];
      const g = p.y - l.y;
      const sizeChange = Math.abs(l.h - p.h) > 0.25 * Math.max(l.h, p.h, 1);
      const blank = g <= 0 || sizeChange || (pitch ? g > pitch * 1.45 : g > Math.max(l.h, 1) * 1.9);
      out += blank ? '\n\n' : '\n';
    }
    out += l.text;
  });
  return out;
}
