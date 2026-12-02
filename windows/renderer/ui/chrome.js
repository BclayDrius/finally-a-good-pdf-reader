// Docked page bar, "back to page N" pill, title bar, fullscreen edge reveal.
import { h, icon } from './dom.js';
import { contextMenu } from './overlay.js';
import { NAV_POS } from '../core/settings.js';

const NAV_ICON = { bottom: 'barBottom', top: 'barTop', left: 'barLeft', right: 'barRight', hidden: 'eyeOff' };
const NAV_TITLE = { bottom: 'Bottom', top: 'Top', left: 'Left', right: 'Right', hidden: 'Hidden' };

// ---------------------------------------------------------------- page bar

export function initNavbar(m, el) {
  let input, slider, of, pct, vertical = false;

  const percent = () => (m.pageCount > 1 ? Math.round((m.pageIndex / (m.pageCount - 1)) * 100) : 0);
  const step = (name, label, fn) => h('button.nb-step', { title: label, 'aria-label': label, onclick: fn }, icon(name, 15));

  function build() {
    const pos = m.settings.navPos;
    vertical = pos === 'left' || pos === 'right';
    el.className = `navbar pos-${pos}${vertical ? ' vertical' : ''}`;
    el.hidden = pos === 'hidden' || !m.pdf;
    input = h('input.nb-input', { type: 'text', inputMode: 'numeric', 'aria-label': 'Page number', value: String(m.pageIndex + 1) });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const n = parseInt(input.value, 10); if (Number.isFinite(n)) m.goTo(n - 1); input.value = String(m.pageIndex + 1); input.blur(); }
      else if (e.key === 'Escape') { input.value = String(m.pageIndex + 1); input.blur(); }
      e.stopPropagation();
    });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('blur', () => { input.value = String(m.pageIndex + 1); });
    slider = h('input.range.nb-slider', { type: 'range', min: 0, max: Math.max(1, m.pageCount - 1), step: 1, value: m.pageIndex, 'aria-label': 'Page slider', 'aria-orientation': vertical ? 'vertical' : 'horizontal' });
    slider.addEventListener('pointerdown', () => m.recordJump());
    slider.addEventListener('input', () => { m.goTo(+slider.value, { record: false }); paint(); });
    of = h('span.nb-of', { text: vertical ? `of ${m.pageCount}` : `of ${m.pageCount}` });
    pct = h('span.nb-pct', { text: `${percent()}%` });
    const prev = step(vertical ? 'chevU' : 'chevL', 'Previous page', () => m.prev());
    const next = step(vertical ? 'chevD' : 'chevR', 'Next page', () => m.next());
    el.replaceChildren(...(vertical
      ? [prev, input, of, slider, pct, next]
      : [prev, h('div.nb-page', input, of), slider, pct, next]));
    paint();
  }
  const paint = () => { if (slider) slider.style.setProperty('--p', `${m.pageCount > 1 ? (slider.value / (m.pageCount - 1)) * 100 : 0}%`); };

  function sync() {
    if (!input) return;
    if (document.activeElement !== input) input.value = String(m.pageIndex + 1);
    slider.value = m.pageIndex; paint();
    pct.textContent = `${percent()}%`;
  }

  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    contextMenu(e.clientX, e.clientY, NAV_POS.map((p) => ({ label: `Page bar: ${NAV_TITLE[p]}`, icon: NAV_ICON[p], checked: m.settings.navPos === p, onSelect: () => m.setNavPos(p) })));
  });
  m.bus.on('doc', build);
  m.bus.on('navpos', build);
  m.bus.on('page', sync);
  build();
}

// ---------------------------------------------------------------- back pill

export function initBackPill(m, el) {
  const render = () => {
    const b = m.history.lastBack, f = m.history.lastForward;
    el.replaceChildren();
    el.hidden = !(b || f);
    if (!b && !f) return;
    const pill = h('div.pill.glass', { role: 'group', 'aria-label': 'Navigation history' });
    if (b) pill.append(h('button.pill-main', { title: 'Return to where you were (Alt+Left)', onclick: () => m.goBack() }, icon('undo', 16), `Back to page ${b.page + 1}`));
    else pill.append(h('button.pill-main', { title: 'Go forward again (Alt+Right)', onclick: () => m.goForward() }, icon('redo', 16), 'Forward'));
    if (b && f) pill.append(h('button.pill-btn', { title: 'Go forward again (Alt+Right)', 'aria-label': 'Forward', onclick: () => m.goForward() }, icon('redo', 15)));
    pill.append(h('button.pill-btn.dim', { title: 'Dismiss', 'aria-label': 'Dismiss', onclick: () => m.dismissBack() }, icon('x', 12)));
    el.append(pill);
  };
  m.bus.on('history', render);
  m.bus.on('doc', render);
  render();
}

// ---------------------------------------------------------------- title bar

export function initTitlebar(m, el) {
  const title = h('span.tb-title', { text: 'Finally a good PDF reader' });
  const btn = (name, label, fn) => h('button.tb-btn', { title: label, 'aria-label': label, onclick: fn }, icon(name, 17));
  const mark = btn('bookmark', 'Add a bookmark (Ctrl+D)', () => m.addMark());
  const panel = btn('panel', 'Show or hide controls (Ctrl+Alt+S)', () => m.togglePanel());
  const full = btn('fullscreen', 'Immersive full screen (Ctrl+Shift+F)', () => m.toggleFullScreen());
  const open = btn('folder', 'Open a PDF (Ctrl+O)', () => m.openDialog());
  const docBtns = [mark, panel, full];
  const right = h('div.tb-right', ...docBtns, open);
  el.replaceChildren(h('div.tb-left', h('img.tb-ico', { src: 'assets/icon-96.png', alt: '' }), title), right);
  const sync = () => {
    title.textContent = m.pdf ? m.title : 'Finally a good PDF reader';
    docBtns.forEach((b) => { b.hidden = !m.pdf; });
    panel.classList.toggle('on', m.settings.panelOpen);
  };
  m.bus.on('doc', sync); m.bus.on('panel', sync);
  sync();
}

// ---------------------------------------------------------------- immersive: the bar fades in only when the pointer touches its edge

export function initReveal(m, stage, navbar, panel) {
  const EDGE = 64;
  let on = false;
  const set = (v) => { if (v !== on) { on = v; navbar.classList.toggle('reveal', v); } };
  const move = (e) => {
    const pos = m.settings.navPos;
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    set(pos === 'bottom' ? y > r.height - EDGE : pos === 'top' ? y < EDGE : pos === 'left' ? x < EDGE : pos === 'right' ? x > r.width - EDGE : false);
  };
  m.bus.on('fullscreen', (fs) => {
    if (fs) stage.addEventListener('mousemove', move, { passive: true });
    else { stage.removeEventListener('mousemove', move); set(false); }
  });
  stage.addEventListener('mouseleave', () => set(false));
}
