// Toasts, modal dialogs and context menus. Everything is created on demand and removed again (nothing idles in the DOM).
import { h, icon } from './dom.js';

let toastHost = null;
let toastTimer = 0;

export function toast(text, action) {
  toastHost ??= document.getElementById('toasts');
  clearTimeout(toastTimer);
  const el = h('div.toast.glass', { role: 'status' }, h('span', { text }),
    action && h('button.toast-act', { text: action.label, onclick: () => { action.fn(); dismiss(); } }),
    h('button.toast-x', { 'aria-label': 'Dismiss', onclick: () => dismiss() }, icon('x', 12)));
  const dismiss = () => { clearTimeout(toastTimer); el.remove(); };
  toastHost.replaceChildren(el);
  toastTimer = setTimeout(dismiss, action ? 7000 : 3200);
}

/** Generic modal. Returns a promise of the chosen button value (null on Esc / backdrop). */
export function modal({ title, body, buttons, wide = false, onMount }) {
  return new Promise((resolve) => {
    const host = document.getElementById('overlay');
    const prevFocus = document.activeElement;
    const done = (v) => { document.removeEventListener('keydown', onKey, true); wrap.remove(); prevFocus?.focus?.(); resolve(v); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(null); }
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'TEXTAREA') {
        const primary = buttons.find((b) => b.primary);
        if (primary) { e.preventDefault(); done(primary.value); }
      }
    };
    const btns = buttons.map((b) => h('button', { className: `btn${b.primary ? ' primary' : ''}`, text: b.label, onclick: () => done(b.value) }));
    const card = h(`div.modal.glass${wide ? '.wide' : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('h2', { text: title }), h('div.modal-body', body), h('div.modal-actions', btns));
    const wrap = h('div.modal-wrap', { onmousedown: (e) => { if (e.target === wrap) done(null); } }, card);
    host.append(wrap);
    document.addEventListener('keydown', onKey, true);
    onMount?.(card);
    (card.querySelector('[data-autofocus]') ?? btns.find((_, i) => buttons[i].primary) ?? btns[0])?.focus();
  });
}

export function askPassword(name, wrong) {
  const input = h('input.field', { type: 'password', placeholder: 'Password', 'data-autofocus': '', autocomplete: 'off', spellcheck: false });
  return modal({
    title: `“${name}” is password protected`,
    body: [h('p', { text: wrong ? 'That password did not work. Try again.' : 'Enter the password to read it.' }), input],
    buttons: [{ label: 'Cancel', value: null }, { label: 'Unlock', value: 'ok', primary: true }],
  }).then((v) => (v === 'ok' ? input.value : null));
}

let openMenu = null;
export function closeMenu() { openMenu?.remove(); openMenu = null; }

/** items: [{ label, icon?, checked?, onSelect }] */
export function contextMenu(x, y, items) {
  closeMenu();
  const el = h('div.menu.glass', { role: 'menu' }, items.map((it) =>
    h('button.menu-item', { role: 'menuitem', onclick: () => { closeMenu(); it.onSelect(); } },
      h('span.menu-check', it.checked ? icon('check', 14) : null), it.icon ? icon(it.icon, 16) : null, h('span', { text: it.label }))));
  document.getElementById('overlay').append(el);
  const r = el.getBoundingClientRect();
  el.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  el.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  openMenu = el;
  const away = (e) => { if (!el.contains(e.target)) { closeMenu(); document.removeEventListener('pointerdown', away, true); } };
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
}
