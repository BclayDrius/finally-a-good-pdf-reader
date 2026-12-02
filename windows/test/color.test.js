// Mirrors Tests/ReaderCoreTests/CoreTests.swift (same numbers, same 0.01 tolerance).
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDENTITY, INVERT, lookMatrix, themeBase, apply, then, scale, isIdentity, svgValues, swatchPaper, themeGap } from '../renderer/core/color.js';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} !~ ${b}`);

test('identity look is neutral', () => {
  const m = lookMatrix('original', 0, 0, 1);
  assert.ok(isIdentity(m));
  assert.deepEqual(m.m.map((v) => v + 0), IDENTITY.m);
  assert.deepEqual(m.b.map((v) => v + 0), IDENTITY.b);
});

test('dark makes paper charcoal and ink light', () => {
  const t = themeBase('dark');
  near(apply(t, [1, 1, 1])[0], 0.10);
  assert.ok(apply(t, [0, 0, 0])[0] > 0.9);
});

test('black theme is true black', () => {
  const p = apply(themeBase('black'), [1, 1, 1]);
  near(p[0], 0); near(p[1], 0); near(p[2], 0);
});

test('night shift only reduces blue and green', () => {
  const w = apply(lookMatrix('original', 1, 0, 1), [1, 1, 1]);
  near(w[0], 1);
  assert.ok(w[1] < 1);
  assert.ok(w[2] < w[1]);
});

test('then applies left to right', () => {
  const m = then(INVERT, scale(0.5));
  near(apply(m, [1, 1, 1])[0], 0);
  near(apply(m, [0, 0, 0])[0], 0.5);
});

test('composition order: theme, then contrast, then night shift, then dim (checked per channel by hand)', () => {
  const [theme, warmth, dim, contrast] = ['sepia', 0.5, 0.2, 1.2];
  const c = [0.6, 0.5, 0.4];
  const base = themeBase(theme);
  const v = [0, 1, 2].map((i) => base.m[i * 3] * c[0] + base.m[i * 3 + 1] * c[1] + base.m[i * 3 + 2] * c[2] + base.b[i]);
  const hand = v
    .map((x) => x * contrast + 0.5 * (1 - contrast))
    .map((x, i) => x * [1, 1 - 0.2 * warmth, 1 - 0.52 * warmth][i])
    .map((x) => Math.min(1, Math.max(0, x * (1 - dim))));
  const got = apply(lookMatrix(theme, warmth, dim, contrast), c);
  hand.forEach((x, i) => near(got[i], x, 1e-9));
});

test('svg values: 20 numbers, alpha row, bias column, same result as apply()', () => {
  const m = lookMatrix('dark', 0.3, 0.1, 1.1);
  const v = svgValues(m).split(' ').map(Number);
  assert.equal(v.length, 20);
  assert.deepEqual(v.slice(15), [0, 0, 0, 1, 0]);
  assert.equal(v[3], 0); assert.equal(v[8], 0); assert.equal(v[13], 0);
  const c = [0.9, 0.2, 0.4];
  for (let i = 0; i < 3; i++) {
    const out = Math.min(1, Math.max(0, v[i * 5] * c[0] + v[i * 5 + 1] * c[1] + v[i * 5 + 2] * c[2] + v[i * 5 + 4]));
    near(out, apply(m, c)[i], 1e-5);
  }
});

test('swatches and gap', () => {
  near(swatchPaper('original')[0], 1);
  assert.deepEqual(themeGap('sepia'), [0.88, 0.84, 0.74]);
  // the gap passes through the filter to become the backdrop: dark -> dark grey
  const bd = apply(lookMatrix('dark', 0, 0, 1), themeGap('dark'));
  assert.ok(bd[0] < 0.25);
});
