// settings.json: look + chrome state. Clamped on read so a hand-edited file can never break the UI.
import { THEMES } from './color.js';

export const NAV_POS = ['bottom', 'top', 'left', 'right', 'hidden'];
export const LAYOUTS = ['scroll', 'two', 'single'];

export const DEFAULTS = {
  theme: 'original', warmth: 0, dim: 0, contrast: 1,
  fontID: 'georgia', fontSize: 20, lineSpacing: 1.4, textWidth: 680, justify: false,
  navPos: 'bottom', layout: 'scroll', panelOpen: true,
  scanConsent: false, scanFolders: [], lastPath: '',
};

const clamp = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);

export function normalizeSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULTS;
  return {
    theme: pick(r.theme, THEMES, d.theme),
    warmth: clamp(r.warmth, 0, 1, d.warmth),
    dim: clamp(r.dim, 0, 0.7, d.dim),
    contrast: clamp(r.contrast, 0.7, 1.4, d.contrast),
    fontID: typeof r.fontID === 'string' && r.fontID ? r.fontID : d.fontID,
    fontSize: Math.round(clamp(r.fontSize, 12, 44, d.fontSize)),
    lineSpacing: clamp(r.lineSpacing, 1.0, 2.1, d.lineSpacing),
    textWidth: Math.round(clamp(r.textWidth, 420, 1100, d.textWidth)),
    justify: typeof r.justify === 'boolean' ? r.justify : d.justify,
    navPos: pick(r.navPos, NAV_POS, d.navPos),
    layout: pick(r.layout, LAYOUTS, d.layout),
    panelOpen: typeof r.panelOpen === 'boolean' ? r.panelOpen : d.panelOpen,
    scanConsent: r.scanConsent === true,
    scanFolders: Array.isArray(r.scanFolders) ? r.scanFolders.filter((s) => typeof s === 'string' && s) : [],
    lastPath: typeof r.lastPath === 'string' ? r.lastPath : '',
  };
}
