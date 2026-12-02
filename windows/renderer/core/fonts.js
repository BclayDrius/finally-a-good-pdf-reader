// Reader fonts: only the ones that exist on this machine are offered.
export const FONTS = [
  { id: 'ui', label: 'System UI', css: '"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif', probe: null },
  { id: 'georgia', label: 'Georgia', css: 'Georgia,"Times New Roman",serif', probe: 'Georgia' },
  { id: 'cambria', label: 'Cambria', css: 'Cambria,Georgia,serif', probe: 'Cambria' },
  { id: 'constantia', label: 'Constantia', css: 'Constantia,Georgia,serif', probe: 'Constantia' },
  { id: 'palatino', label: 'Palatino', css: '"Palatino Linotype",Palatino,"Book Antiqua",serif', probe: 'Palatino Linotype|Palatino' },
  { id: 'calibri', label: 'Calibri', css: 'Calibri,"Segoe UI",sans-serif', probe: 'Calibri' },
  { id: 'candara', label: 'Candara', css: 'Candara,"Segoe UI",sans-serif', probe: 'Candara' },
  { id: 'consolas', label: 'Consolas', css: 'Consolas,"Cascadia Mono","SF Mono",Menlo,monospace', probe: 'Consolas' },
  { id: 'serif', label: 'Serif', css: 'Charter,"Iowan Old Style","Times New Roman",serif', probe: null },
  { id: 'sans', label: 'Sans', css: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', probe: null },
  { id: 'mono', label: 'Mono', css: 'ui-monospace,"Cascadia Mono",Consolas,Menlo,monospace', probe: null },
];

export const fontCss = (id) => (FONTS.find((f) => f.id === id) ?? FONTS[1]).css;

let cached = null;
/**
 * document.fonts.check() answers "true" for families that are not installed (nothing to load), so we measure instead:
 * a family is installed when text set in it is wider/narrower than the same text in the generic fallbacks.
 */
export function installedFonts() {
  if (cached) return cached;
  const ctx = document.createElement('canvas').getContext('2d');
  const sample = 'mmmmmmmmmmlliWWwwiiOO0123456789';
  const width = (font) => { ctx.font = `72px ${font}`; return ctx.measureText(sample).width; };
  const base = ['monospace', 'serif', 'sans-serif'].map((g) => [g, width(g)]);
  const has = (name) => base.some(([g, w]) => Math.abs(width(`"${name}",${g}`) - w) > 0.01);
  cached = FONTS.filter((f) => !f.probe || f.probe.split('|').some(has));
  return cached;
}
