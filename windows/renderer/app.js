// Entry point: boots the model, wires the UI modules and the keyboard.
import { Model } from './core/model.js';
import { initLook } from './ui/look.js';
import { initStage, initWelcome } from './ui/stage.js';
import { initPanel } from './ui/panel.js';
import { initNavbar, initBackPill, initTitlebar, initReveal } from './ui/chrome.js';
import { toast, askPassword } from './ui/overlay.js';

const host = window.host;
const boot = await host.loadState();
const m = new Model(host, boot);
window.__app = boot.test ? m : undefined; // test hook (only when FPDF_TEST is set)

const root = document.documentElement;
root.classList.add(boot.platform === 'win32' ? 'plat-win' : boot.platform === 'darwin' ? 'plat-mac' : 'plat-other');
if (boot.material) root.classList.add('material');

const $ = (id) => document.getElementById(id);
const app = $('app'), viewport = $('viewport');

initLook(m);
initTitlebar(m, $('titlebar'));
initStage(m, { app, viewport });
initWelcome(m, $('welcome'));
initPanel(m, $('panel'));
initNavbar(m, $('navbar'));
initBackPill(m, $('backpill'));
initReveal(m, $('stage'), $('navbar'), $('panel'));

m.hooks.askPassword = askPassword;
m.bus.on('toast', ({ text, action }) => toast(text, action));
m.bus.on('doc', () => { if (m.pdf) requestAnimationFrame(() => m.view?.scroller?.focus({ preventScroll: true })); });

host.onFullScreen((v) => m.fullScreenChanged(v));
host.onOpenFile((p) => m.openPath(p));
host.onWillClose(async () => { await m.flushAsync(); host.ackClose(); });
addEventListener('blur', () => { m.captureLocation(); m.flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { m.captureLocation(); m.flush(); } });

// ---------------------------------------------------------------- drag & drop
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); dragDepth++; root.classList.add('dropping'); } });
addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; root.classList.remove('dropping'); } });
addEventListener('drop', (e) => {
  e.preventDefault(); dragDepth = 0; root.classList.remove('dropping');
  const f = [...(e.dataTransfer?.files ?? [])].find((x) => /\.pdf$/i.test(x.name));
  const p = f && host.pathForFile(f);
  if (p) m.openPath(p); else if (e.dataTransfer?.files?.length) m.toast('Drop a PDF file to open it.');
});

// ---------------------------------------------------------------- keyboard
const editable = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range' && t.type !== 'button');

document.addEventListener('click', (e) => { // mouse clicks should not leave focus on a button (Space must keep scrolling)
  const b = e.target.closest?.('button');
  if (b && e.detail > 0 && !b.closest('.modal')) b.blur();
}, true);

addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const code = e.code, key = e.key;
  const ed = editable(e.target);
  const eat = () => { e.preventDefault(); e.stopPropagation(); };

  if (key === 'Escape') { if (m.fullScreen) { eat(); m.setFullScreen(false); } return; }
  if (key === 'F11' || (ctrl && e.shiftKey && code === 'KeyF')) { eat(); if (m.pdf) m.toggleFullScreen(); return; }
  if (ctrl && !e.shiftKey && !e.altKey && code === 'KeyO') { eat(); m.openDialog(); return; }
  if (!m.pdf) return;

  if (ctrl && !e.shiftKey && !e.altKey && code === 'KeyF') { eat(); m.focusSearch(); return; }
  if (ctrl && !e.shiftKey && !e.altKey && code === 'KeyD') { eat(); m.addMark(); return; }
  if (ctrl && e.altKey && code === 'BracketLeft') { eat(); m.nextMark(-1); return; }
  if (ctrl && e.altKey && code === 'BracketRight') { eat(); m.nextMark(1); return; }
  if (ctrl && e.altKey && code === 'KeyS') { eat(); m.togglePanel(); return; }
  if (ctrl && !e.altKey && !e.shiftKey && code === 'BracketLeft') { eat(); m.goBack(); return; }
  if (ctrl && !e.altKey && !e.shiftKey && code === 'BracketRight') { eat(); m.goForward(); return; }
  if (e.altKey && !ctrl && key === 'ArrowLeft') { eat(); m.goBack(); return; }
  if (e.altKey && !ctrl && key === 'ArrowRight') { eat(); m.goForward(); return; }
  if (ctrl && !e.altKey && !e.shiftKey && code === 'KeyR') { eat(); m.toggleMode(); return; }
  if (ctrl && e.shiftKey && code === 'KeyD') { eat(); m.setLook({ theme: m.isDark ? 'original' : 'dark' }); return; }
  if (ctrl && e.shiftKey && code === 'KeyW') { eat(); m.closeDoc(); return; }
  if (ctrl && (key === '+' || key === '=' || code === 'NumpadAdd')) { eat(); m.bigger(); return; }
  if (ctrl && (key === '-' || code === 'NumpadSubtract')) { eat(); m.smaller(); return; }
  if (ctrl && (key === '0' || code === 'Numpad0')) { eat(); if (m.mode === 'page') m.fitWidth(); else m.setLook({ fontSize: 20 }); return; }
  if (code === 'F3' || (ctrl && code === 'KeyG')) { eat(); m.stepHit(e.shiftKey ? -1 : 1); return; }

  if (ed || ctrl || e.altKey) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' && t.type === 'range')) return; // arrows belong to the slider
  if (t && t.closest?.('.modal, .menu, .panel-body') && /^(BUTTON|A)$/.test(t.tagName) && (key === ' ' || key === 'Enter')) return;
  const single = m.mode === 'page' && m.settings.layout === 'single';
  let kind = null;
  if (key === ' ') kind = e.shiftKey ? 'pageup' : 'pagedown';
  else if (key === 'PageDown') kind = 'pagedown';
  else if (key === 'PageUp') kind = 'pageup';
  else if (key === 'ArrowDown') kind = 'down';
  else if (key === 'ArrowUp') kind = 'up';
  else if (key === 'ArrowLeft') kind = single ? 'prev' : 'left';
  else if (key === 'ArrowRight') kind = single ? 'next' : 'right';
  else if (key === 'Home') kind = 'home';
  else if (key === 'End') kind = 'end';
  if (!kind) return;
  eat();
  if (kind === 'prev') m.prev(); else if (kind === 'next') m.next(); else m.view?.keyScroll(kind);
}, true);

// ---------------------------------------------------------------- start: resume the last document at the exact position
if (boot.initialFile) await m.openPath(boot.initialFile);
else if (m.settings.lastPath && m.lib.get(m.settings.lastPath)) await m.openPath(m.settings.lastPath, { silent: true });
document.body.classList.add('ready');
