// Applies the colour look: ONE SVG feColorMatrix for the page canvases, plus computed colours for everything else.
import { apply, css, isIdentity, svgValues, themeGap, luminance } from '../core/color.js';

const hex = (c) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;

export function initLook(model) {
  const root = document.documentElement;
  const fm = document.getElementById('lookMatrix');
  let key = '';
  const run = () => {
    const s = model.settings;
    const k = `${s.theme}|${s.warmth}|${s.dim}|${s.contrast}`;
    if (k === key) return;
    key = k;
    const m = model.matrix;
    fm.setAttribute('values', svgValues(m));
    root.classList.toggle('neutral', isIdentity(m));
    root.classList.toggle('dark', model.isDark);
    const backdrop = apply(m, themeGap(s.theme));
    const set = (n, v) => root.style.setProperty(n, v);
    set('--backdrop', css(backdrop));
    set('--paper', css(apply(m, [1, 1, 1])));
    set('--ink', css(apply(m, [0.09, 0.09, 0.09])));
    set('--ink-faint', css(apply(m, [0.55, 0.55, 0.55])));
    model.host.setTitleBar({ color: hex(backdrop), symbolColor: luminance(backdrop) > 0.5 ? '#1c1c1e' : '#f2f2f7' });
  };
  run();
  model.bus.on('look', run);
}
