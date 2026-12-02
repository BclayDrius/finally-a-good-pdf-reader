// 1:1 port of Sources/ReaderCore/Color.swift. Every theme is folded into ONE 3x3 matrix + bias
// (a 5x4 colour matrix minus alpha) defined in sRGB (gamma) space, which is exactly what
// an SVG <feColorMatrix color-interpolation-filters="sRGB"> evaluates.

/** A colour matrix: `m` is 3x3 row-major, `b` the bias. */
export const mat = (m, b) => ({ m, b });

export const IDENTITY = mat([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]);
export const INVERT = mat([-1, 0, 0, 0, -1, 0, 0, 0, -1], [1, 1, 1]);
/** CSS hue-rotate(180deg): after inverting, keeps photos from turning into negatives. */
export const HUE180 = mat([-0.574, 1.430, 0.144, 0.426, 0.430, 0.144, 0.426, 1.430, -0.856], [0, 0, 0]);

export const scale = (s, bias = 0) => mat([s, 0, 0, 0, s, 0, 0, 0, s], [bias, bias, bias]);
export const diag = (r, g, b) => mat([r, 0, 0, 0, g, 0, 0, 0, b], [0, 0, 0]);
export const contrastMat = (c) => scale(c, 0.5 * (1 - c));
export const warmMat = (w) => diag(1, 1 - 0.20 * w, 1 - 0.52 * w);

/** Apply `a` first, then `n`. */
export function then(a, n) {
  const r = new Array(9).fill(0);
  const rb = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += n.m[i * 3 + k] * a.m[k * 3 + j];
      r[i * 3 + j] = s;
    }
    let s = 0;
    for (let k = 0; k < 3; k++) s += n.m[i * 3 + k] * a.b[k];
    rb[i] = s + n.b[i];
  }
  return mat(r, rb);
}

/** Apply the matrix to an (r,g,b) triple in 0...1, clamping the result. */
export function apply(a, c) {
  const o = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    let s = a.b[i];
    for (let k = 0; k < 3; k++) s += a.m[i * 3 + k] * c[k];
    o[i] = Math.min(1, Math.max(0, s));
  }
  return o;
}

export function isIdentity(a, eps = 1e-9) {
  return a.m.every((v, i) => Math.abs(v - IDENTITY.m[i]) < eps) && a.b.every((v) => Math.abs(v) < eps);
}

export const THEMES = ['original', 'dark', 'black', 'sepia'];

const TITLES = { original: 'Original', dark: 'Dark', black: 'Black', sepia: 'Sepia' };
const GAPS = {
  original: [0.88, 0.88, 0.90],
  dark: [0.93, 0.93, 0.93],
  black: [0.93, 0.93, 0.93],
  sepia: [0.88, 0.84, 0.74],
};

export const themeTitle = (t) => TITLES[t];
export const themeIsDark = (t) => t === 'dark' || t === 'black';

export function themeBase(t) {
  switch (t) {
    case 'dark': return then(then(INVERT, HUE180), scale(0.86, 0.10)); // soft charcoal, easy on the eyes
    case 'black': return then(then(INVERT, HUE180), scale(0.90));      // true black, for OLED
    case 'sepia': {
      const tt = [0.96, 0.915, 0.80];
      const l = [0.2126, 0.7152, 0.0722];
      const m = new Array(9).fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i * 3 + j] = tt[i] * ((i === j ? 0.35 : 0) + 0.65 * l[j]);
      return mat(m, [0, 0, 0]);
    }
    default: return IDENTITY;
  }
}

/** Colour of the area around the pages BEFORE the theme filter (the filter turns it into the right shade). */
export const themeGap = (t) => GAPS[t] ?? GAPS.original;
export const swatchPaper = (t) => apply(themeBase(t), [1, 1, 1]);
export const swatchInk = (t) => apply(themeBase(t), [0.08, 0.08, 0.08]);

/** Final colour matrix for a look: theme, then contrast, night shift (warmth) and dim. */
export function lookMatrix(theme, warmth, dim, contrast) {
  return then(themeBase(theme), then(then(contrastMat(contrast), warmMat(warmth)), scale(1 - dim)));
}

/** The 20 numbers of an SVG feColorMatrix (alpha row 0 0 0 1 0, bias in the 5th column). */
export function svgValues(a) {
  const { m, b } = a;
  const f = (n) => (Math.abs(n) < 1e-12 ? 0 : +n.toFixed(6));
  return [
    m[0], m[1], m[2], 0, b[0],
    m[3], m[4], m[5], 0, b[1],
    m[6], m[7], m[8], 0, b[2],
    0, 0, 0, 1, 0,
  ].map(f).join(' ');
}

/** [r,g,b] in 0...1 -> "rgb(r g b)" CSS colour. */
export const css = (c) => `rgb(${Math.round(c[0] * 255)} ${Math.round(c[1] * 255)} ${Math.round(c[2] * 255)})`;
export const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
