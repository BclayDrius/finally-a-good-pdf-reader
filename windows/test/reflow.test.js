import test from 'node:test';
import assert from 'node:assert/strict';
import { reflow, itemsToRaw } from '../renderer/core/reflow.js';

test('reflow joins wrapped lines and de-hyphenates', () => {
  const raw = 'This is a long line of text that wraps around the\nedge of the page and keeps going with a hyphen-\nated word inside it.\n\nNext paragraph.';
  const out = reflow(raw);
  assert.ok(out.includes('hyphenated'));
  assert.ok(!out.includes('around the\nedge'));
  assert.ok(out.includes('\nNext paragraph.'));
});

test('reflow: short sentence-ending line ends a paragraph; empty input is empty', () => {
  const raw = 'A very long first line that fills most of the width of the column here.\nThe end.\nNew paragraph starts here and goes on for a long while until it wraps over\nto a second line.';
  const out = reflow(raw);
  assert.ok(out.includes('The end.\nNew paragraph'));
  assert.equal(reflow(''), '');
  assert.equal(reflow('\n \n'), '');
});

test('reflow keeps headings apart from body text (mirrors testReflowKeepsHeadingsApartFromBody)', () => {
  const raw = 'C H A P T E R 1\nLight and colour\nThe simplest change is the theme. A dark theme swaps bright paper for a soft charcoal\nand the black ink for off-white, which is much easier on the eyes in a dark room at night.';
  const lines = reflow(raw).split('\n');
  assert.equal(lines[0], 'C H A P T E R 1');
  assert.equal(lines[1], 'Light and colour');
  assert.ok(lines[lines.length - 1].startsWith('The simplest change'));
});

test('reflow keeps a hyphen before a capital letter', () => {
  const out = reflow('Long enough line to be the longest line of this tiny sample text-\nBerlin is next');
  assert.ok(out.includes('text- Berlin'));
});

test('itemsToRaw: baselines become lines, big gaps become blank lines', () => {
  const it = (str, y, h = 10) => ({ str, transform: [h, 0, 0, h, 0, y], height: h });
  const raw = itemsToRaw([it('Hello ', 700), it('world', 700), it('second line', 688), it('new paragraph', 650), { type: 'beginMarkedContent' }]);
  assert.equal(raw, 'Hello world\nsecond line\n\nnew paragraph');
});

test('itemsToRaw + reflow: Chrome-style items (every line ends with hasEOL) become real paragraphs', () => {
  const L = (str, y, h = 11.5) => ({ str, transform: [h, 0, 0, h, 0, y], height: h, hasEOL: true });
  const raw = itemsToRaw([
    L('Chapter One', 700, 24),
    L('The first paragraph wraps over', 650), L('three lines of ordinary body text', 632), L('and then it stops.', 614),
    L('The second paragraph starts after a visible gap', 587), L('and also wraps once.', 569),
  ]);
  const out = reflow(raw);
  assert.equal(out, 'Chapter One\nThe first paragraph wraps over three lines of ordinary body text and then it stops.\nThe second paragraph starts after a visible gap and also wraps once.');
});
