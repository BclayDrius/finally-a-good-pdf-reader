// The floating glass control panel: Page/Reader switch, tab row, and the Look / Text / Find / Marks / Library tabs.
import { h, icon, slider, clear } from './dom.js';
import { THEMES, themeTitle, swatchPaper, swatchInk, css } from '../core/color.js';
import { installedFonts } from '../core/fonts.js';
import { NAV_POS, LAYOUTS } from '../core/settings.js';
import { MARK_COLORS } from '../core/library.js';
import { createLibrary } from './library.js';

const TABS = [
  { id: 'look', icon: 'half', title: 'Look' },
  { id: 'text', icon: 'textsize', title: 'Text' },
  { id: 'find', icon: 'search', title: 'Find' },
  { id: 'marks', icon: 'bookmark', title: 'Marks' },
  { id: 'library', icon: 'library', title: 'Library' },
];
const NAV_ICON = { bottom: 'barBottom', top: 'barTop', left: 'barLeft', right: 'barRight', hidden: 'eyeOff' };
const NAV_TITLE = { bottom: 'Bottom', top: 'Top', left: 'Left', right: 'Right', hidden: 'Hidden' };
const LAYOUT_ICON = { scroll: 'layScroll', two: 'layTwo', single: 'laySingle' };
const LAYOUT_TITLE = { scroll: 'Scroll', two: 'Two pages', single: 'Single page' };

function section(label, trailing) {
  const t = h('span.sec-trail', { text: trailing ?? '' });
  return { el: h('div.sec-label', h('span', { text: label }), t), set: (v) => { t.textContent = v ?? ''; } };
}

function chip(content, { selected, title, onclick }) {
  const b = h('button.chip', { title, 'aria-label': title, 'aria-pressed': String(!!selected), onclick }, content);
  b.classList.toggle('on', !!selected);
  b.setSel = (v) => { b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); };
  return b;
}

// ------------------------------------------------------------------ Look

function lookTab(m) {
  const s = m.settings;
  const swatches = THEMES.map((t) => {
    const btn = h('button.swatch', { title: themeTitle(t), 'aria-label': `${themeTitle(t)} theme`, onclick: () => m.setLook({ theme: t }) },
      h('span.swatch-dot', { style: { background: css(swatchPaper(t)), color: css(swatchInk(t)) }, text: 'Aa' }),
      h('span.swatch-name', { text: themeTitle(t) }));
    btn.dataset.theme = t;
    return btn;
  });
  const warm = slider({ min: 0, max: 1, step: 0.01, value: s.warmth, className: 'warm', title: 'Night shift', onInput: (v) => m.setLook({ warmth: v }) });
  const dim = slider({ min: 0.3, max: 1, step: 0.01, value: 1 - s.dim, title: 'Brightness', onInput: (v) => m.setLook({ dim: +(1 - v).toFixed(3) }) });
  const con = slider({ min: 0.7, max: 1.4, step: 0.01, value: s.contrast, title: 'Contrast', onInput: (v) => m.setLook({ contrast: v }) });
  const secWarm = section('Night shift'), secDim = section('Brightness'), secCon = section('Contrast');
  const bars = NAV_POS.map((p) => chip(icon(NAV_ICON[p], 16), { title: NAV_TITLE[p], selected: s.navPos === p, onclick: () => m.setNavPos(p) }));
  const row = (a, b, c) => h('div.slider-row', icon(a, 16), b, icon(c, 16));

  const el = h('div.tab-look',
    h('div.sec', section('Theme').el, h('div.swatches', swatches)),
    h('div.sec', secWarm.el, row('sun', warm, 'moon')),
    h('div.sec', secDim.el, row('sunDim', dim, 'sunFill')),
    h('div.sec', secCon.el, row('half', con, 'halfInv')),
    h('div.sec', section('Page bar').el, h('div.chip-row', bars)),
    h('button.link.reset', { text: 'Reset look', onclick: () => m.setLook({ theme: 'original', warmth: 0, dim: 0, contrast: 1 }) }));
  const sync = () => {
    const c = m.settings;
    swatches.forEach((b) => b.classList.toggle('on', b.dataset.theme === c.theme));
    secWarm.set(c.warmth === 0 ? 'Off' : `${Math.round(c.warmth * 100)}%`);
    secDim.set(`${Math.round((1 - c.dim) * 100)}%`);
    secCon.set(`${Math.round(c.contrast * 100)}%`);
    for (const [sl, v] of [[warm, c.warmth], [dim, 1 - c.dim], [con, c.contrast]]) if (+sl.value !== v) { sl.value = v; sl.paint(); }
    bars.forEach((b, i) => b.setSel(c.navPos === NAV_POS[i]));
  };
  sync();
  return { el, sync, events: ['look', 'navpos'] };
}

// ------------------------------------------------------------------ Text

function textTab(m) {
  const s = m.settings;
  const fonts = installedFonts();
  const toReader = (fn) => (v) => { fn(v); m.toReader(); };
  const fontChips = fonts.map((f) => {
    const c = chip(h('span', { text: f.label, style: { fontFamily: f.css, fontSize: '14px' } }), { title: f.label, selected: false, onclick: () => { m.setLook({ fontID: f.id }); m.toReader(); } });
    c.dataset.id = f.id;
    return c;
  });
  const secSize = section('Size'), secLh = section('Line spacing'), secW = section('Column width'), secView = section('Page view');
  const size = slider({ min: 12, max: 44, step: 1, value: s.fontSize, onInput: toReader((v) => m.setLook({ fontSize: Math.round(v) })) });
  const lh = slider({ min: 1, max: 2.1, step: 0.05, value: s.lineSpacing, onInput: toReader((v) => m.setLook({ lineSpacing: +v.toFixed(2) })) });
  const width = slider({ min: 420, max: 1100, step: 10, value: s.textWidth, onInput: toReader((v) => m.setLook({ textWidth: Math.round(v) })) });
  const left = chip([icon('alignL', 15), ' Left'], { title: 'Left aligned', selected: false, onclick: () => { m.setLook({ justify: false }); m.toReader(); } });
  const just = chip([icon('justify', 15), ' Justified'], { title: 'Justified', selected: false, onclick: () => { m.setLook({ justify: true }); m.toReader(); } });
  const lays = LAYOUTS.map((l) => chip(icon(LAYOUT_ICON[l], 16), { title: LAYOUT_TITLE[l], selected: false, onclick: () => { m.setLayout(l); } }));
  const small = (content, title, fn) => h('button.btn.sm', { title, 'aria-label': title, onclick: () => { m.toPage(); fn(); } }, content);

  const el = h('div.tab-text',
    h('div.sec', section('Font').el, h('div.chip-flow', fontChips)),
    h('div.sec', secSize.el, h('div.slider-row', h('span.a.small', { text: 'A' }), size, h('span.a.big', { text: 'A' }))),
    h('div.sec', secLh.el, h('div.slider-row', lh)),
    h('div.sec', secW.el, h('div.slider-row', width)),
    h('div.chip-row', left, just),
    h('hr'),
    h('div.sec', secView.el, h('div.chip-row.view',
      lays, h('span.grow'),
      small(icon('minus', 14), 'Zoom out', () => m.smaller()), small('Fit', 'Fit width', () => m.fitWidth()), small(icon('plus', 14), 'Zoom in', () => m.bigger()))));
  const sync = () => {
    const c = m.settings, reader = m.mode === 'reader';
    fontChips.forEach((b) => b.setSel(c.fontID === b.dataset.id && reader));
    secSize.set(String(c.fontSize));
    secLh.set(c.lineSpacing.toFixed(2));
    secW.set(String(c.textWidth));
    left.setSel(!c.justify && reader); just.setSel(c.justify && reader);
    lays.forEach((b, i) => b.setSel(c.layout === LAYOUTS[i] && !reader));
    secView.set(!reader ? (m.fit ? 'Fit' : `${Math.round(m.zoom * 100)}%`) : '');
    for (const [sl, v] of [[size, c.fontSize], [lh, c.lineSpacing], [width, c.textWidth]]) if (+sl.value !== v) { sl.value = v; sl.paint(); }
  };
  sync();
  return { el, sync, events: ['look', 'mode', 'zoom', 'layout'] };
}

// ------------------------------------------------------------------ Find

function findTab(m) {
  const input = h('input.find-input', { type: 'text', placeholder: 'Search in this PDF', spellcheck: false, 'aria-label': 'Search in this PDF' });
  const clearBtn = h('button.plain-x', { title: 'Clear', 'aria-label': 'Clear search', onclick: () => { input.value = ''; m.setQuery(''); m.clearSearch(); sync(); input.focus(); } }, icon('x', 14));
  const status = h('div.find-status');
  const field = h('div.field-wrap', icon('search', 16), input, clearBtn);
  input.addEventListener('input', () => { m.setQuery(input.value); clearBtn.hidden = !input.value; });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const s = m.search;
    const same = s.searched && s.ranQuery === input.value.trim();
    if (same && s.hits.length && !s.running) m.stepHit(e.shiftKey ? -1 : 1);
    else if (!same) m.runSearch();
  });
  const sync = () => {
    const s = m.search;
    if (document.activeElement !== input && input.value !== s.query) input.value = s.query;
    clearBtn.hidden = !input.value;
    if (s.running) status.replaceChildren(h('span.muted', { text: `Searching… ${s.found || ''}`.trim() }));
    else if (s.searched) {
      status.replaceChildren(s.hits.length
        ? h('div.find-nav', h('span.count-pill', { text: `${s.index + 1} of ${s.hits.length}${s.hits.length >= 1000 ? '+' : ''}` }), h('span.grow'),
          h('button.btn.sm', { title: 'Previous match (Shift+Enter)', 'aria-label': 'Previous match', onclick: () => m.stepHit(-1) }, icon('chevU', 14)),
          h('button.btn.sm', { title: 'Next match (Enter)', 'aria-label': 'Next match', onclick: () => m.stepHit(1) }, icon('chevD', 14)))
        : h('span.muted', { text: 'No results' }));
    } else status.replaceChildren(h('span.muted', { text: 'Press Enter to search. Press Enter again for the next match.' }));
  };
  sync();
  m.bus.on('find:focus', () => { input.focus(); input.select(); });
  return { el: h('div.tab-find', field, status), sync, events: ['search', 'search:progress', 'doc'], onShow: () => { if (m.search.query === '' ) input.focus(); } };
}

// ------------------------------------------------------------------ Marks

function marksTab(m) {
  const list = h('div.marks');
  let editing = null;
  let own = false;

  const dot = (color, onclick, title = 'Colour') => h('button.mdot', { title, 'aria-label': title, onclick, style: { background: color ? `var(--mark-${color})` : 'var(--tint)' } });

  function rowFor(mk) {
    const jump = () => m.goTo(mk.page);
    if (editing === mk.id) {
      const title = h('input.field', { value: mk.title, placeholder: 'Title', 'aria-label': 'Bookmark title', 'data-autofocus': '' });
      const note = h('textarea.field', { value: mk.note, rows: 3, placeholder: 'Note (optional)', 'aria-label': 'Bookmark note' });
      note.value = mk.note;
      const commit = () => { own = true; m.updateMark(mk.id, { title: title.value.trim(), note: note.value.trim() }); };
      title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); editing = null; render(); } if (e.key === 'Escape') { editing = null; render(); } });
      const colours = h('div.mcolors', ['', ...MARK_COLORS].map((c) => {
        const b = dot(c, () => { own = true; m.updateMark(mk.id, { color: c }); colours.querySelectorAll('.mdot').forEach((x) => x.classList.toggle('on', x.dataset.c === c)); }, c || 'Default');
        b.dataset.c = c; b.classList.toggle('on', mk.color === c);
        return b;
      }));
      queueMicrotask(() => title.focus());
      return h('div.mark.editing', h('div.mark-top', h('span.mark-pg', { text: `Page ${mk.page + 1}` }), h('span.grow'),
        h('button.mini', { title: 'Delete bookmark', 'aria-label': 'Delete bookmark', onclick: () => { editing = null; m.removeMark(mk.id); } }, icon('trash', 14))),
      title, note, colours,
      h('div.mark-done', h('button.btn.sm.primary', { text: 'Done', onclick: () => { commit(); editing = null; render(); } })));
    }
    return h('div.mark', { className: mk.page === m.pageIndex ? 'mark here' : 'mark', role: 'button', tabIndex: 0, onclick: jump, onkeydown: (e) => { if (e.key === 'Enter') jump(); } },
      dot(mk.color, (e) => { e.stopPropagation(); editing = mk.id; render(); }, 'Change colour'),
      h('div.mark-main', { ondblclick: (e) => { e.stopPropagation(); editing = mk.id; render(); } },
        h('div.mark-title', { text: mk.title || `Page ${mk.page + 1}` }),
        h('div.mark-sub', { text: `Page ${mk.page + 1}${mk.note ? ' · ' : ''}` }, mk.note ? h('span', { text: mk.note }) : null)),
      h('button.mini', { title: 'Rename or add a note', 'aria-label': 'Edit bookmark', onclick: (e) => { e.stopPropagation(); editing = mk.id; render(); } }, icon('pencil', 14)),
      h('button.mini', { title: 'Delete bookmark', 'aria-label': 'Delete bookmark', onclick: (e) => { e.stopPropagation(); m.removeMark(mk.id); } }, icon('x', 13)));
  }

  function render() {
    clear(list);
    if (!m.marks.length) {
      list.append(h('p.muted', { text: 'Bookmarks you add show up here. You can have several on one page. The app also remembers where you stopped, so you can just close it.' }));
      return;
    }
    list.append(h('div.sec-label', h('span', { text: 'Bookmarks' }), h('span.sec-trail', { text: String(m.marks.length) })));
    for (const mk of m.marks) list.append(rowFor(mk));
  }

  const addBtn = h('button.btn.primary.block', { onclick: () => m.addMark() });
  const sync = (evt) => {
    addBtn.replaceChildren(icon('bookmarkFill', 16), ` Bookmark page ${m.pageIndex + 1}`);
    if (own && evt === 'marks') { own = false; return; }
    if (editing && evt === 'page') return;
    render();
  };
  sync();
  return { el: h('div.tab-marks', addBtn, list), sync, events: ['marks', 'page', 'doc'] };
}

// ------------------------------------------------------------------ panel

export function initPanel(model, el) {
  const m = model;
  const seg = ['page', 'reader'].map((id) => h('button.seg-btn', { 'data-mode': id, onclick: () => m.setMode(id) }, icon(id === 'page' ? 'page' : 'reader', 16), id === 'page' ? 'Page' : 'Reader'));
  const tabs = TABS.map((t) => h('button.tab', { title: t.title, 'aria-label': t.title, 'data-tab': t.id, onclick: () => m.setTab(t.id) }, icon(t.icon, 18)));
  const body = h('div.panel-body');
  el.replaceChildren(h('div.seg', seg), h('div.tabs', tabs), body);

  const cache = new Map();
  let current = null;
  const make = (id) => {
    switch (id) {
      case 'look': return lookTab(m);
      case 'text': return textTab(m);
      case 'find': return findTab(m);
      case 'marks': return marksTab(m);
      default: { const lib = createLibrary(m, { compact: true }); return { el: lib.el, sync() {}, events: [] }; }
    }
  };
  const show = () => {
    for (const b of tabs) b.classList.toggle('on', b.dataset.tab === m.tab);
    let t = cache.get(m.tab);
    if (!t) { t = make(m.tab); cache.set(m.tab, t); for (const ev of t.events) m.bus.on(ev, () => t.sync(ev)); }
    if (current !== t) { body.replaceChildren(t.el); current = t; }
    t.sync?.('tab'); t.onShow?.();
    body.scrollTop = 0;
  };
  const syncMode = () => seg.forEach((b) => b.classList.toggle('on', b.dataset.mode === m.mode));
  m.bus.on('tab', show);
  m.bus.on('mode', () => { syncMode(); if (m.tab === 'text') cache.get('text')?.sync(); });
  syncMode(); show();
  return { show };
}
