import test from 'node:test';
import assert from 'node:assert/strict';
import { NavHistory, MAX } from '../renderer/core/history.js';

const P = (page, extra = {}) => ({ page, ...extra });

test('recordJump remembers where you were, dedupes by page and clears forward', () => {
  const h = new NavHistory();
  h.recordJump(P(3));
  h.recordJump(P(3, { y: 9 }));
  assert.equal(h.back.length, 1);
  h.forward.push(P(9));
  h.recordJump(P(5));
  assert.deepEqual(h.back.map((p) => p.page), [3, 5]);
  assert.equal(h.forward.length, 0);
  assert.equal(h.settled, null);
});

test('noteSettled: only a 2+ page move from the last rest creates a way back', () => {
  const h = new NavHistory();
  h.noteSettled(P(10));            // first rest, nothing to go back to
  assert.equal(h.back.length, 0);
  h.noteSettled(P(11));            // 1 page: ignored
  assert.equal(h.back.length, 0);
  h.noteSettled(P(14));            // 3 pages from 11 -> the page you rested at (11) becomes the way back
  assert.deepEqual(h.back.map((p) => p.page), [11]);
  assert.equal(h.settled.page, 14);
  h.noteSettled(P(30));
  assert.deepEqual(h.back.map((p) => p.page), [11, 14]);
});

test('goBack / goForward keep exact positions and are inverses', () => {
  const h = new NavHistory();
  h.recordJump(P(2, { x: 10, y: 20 }));
  const t = h.goBack(P(40, { x: 1, y: 2 }));
  assert.deepEqual(t, P(2, { x: 10, y: 20 }));
  assert.deepEqual(h.forward, [P(40, { x: 1, y: 2 })]);
  assert.equal(h.back.length, 0);
  const f = h.goForward(P(2, { x: 10, y: 20 }));
  assert.deepEqual(f, P(40, { x: 1, y: 2 }));
  assert.deepEqual(h.back, [P(2, { x: 10, y: 20 })]);
  assert.equal(h.goBack(null) && h.goBack(null), null);
});

test('history is capped at 40 entries', () => {
  const h = new NavHistory();
  for (let i = 0; i < 100; i++) h.recordJump(P(i));
  assert.equal(h.back.length, MAX);
  assert.equal(h.back[0].page, 60);
  assert.equal(h.lastBack.page, 99);
});

test('dismiss clears both stacks but keeps resting place', () => {
  const h = new NavHistory();
  h.noteSettled(P(1)); h.noteSettled(P(9));
  h.dismiss();
  assert.equal(h.back.length + h.forward.length, 0);
  assert.equal(h.settled.page, 9);
});
