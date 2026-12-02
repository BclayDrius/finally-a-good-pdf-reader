// Mounts the right view (Page / Reader) for the open document and keeps the layout classes on #app in sync.
import { PageView } from './pageview.js';
import { ReaderView } from './readerview.js';
import { h } from './dom.js';
import { createLibrary } from './library.js';

export function initStage(m, { app, viewport }) {
  let view = null;
  const classes = () => {
    app.classList.toggle('has-doc', !!m.pdf);
    app.classList.toggle('panel-open', !!m.pdf && m.settings.panelOpen && !m.fullScreen);
    app.classList.toggle('fs', m.fullScreen);
    app.dataset.navpos = m.settings.navPos;
    app.dataset.mode = m.mode;
  };
  const build = () => {
    view?.destroy();
    view = null;
    classes();
    if (!m.pdf) { m.view = null; return; }
    view = m.mode === 'page' ? new PageView(m, viewport) : new ReaderView(m, viewport);
    m.view = view;
  };
  m.bus.on('doc', build);
  m.bus.on('view:rebuild', build);
  for (const ev of ['panel', 'fullscreen', 'navpos', 'mode']) m.bus.on(ev, classes);
  classes();
}

export function initWelcome(m, el) {
  const lib = createLibrary(m, { compact: false });
  el.replaceChildren(h('div.welcome-inner',
    h('div.hero',
      h('img.hero-ico', { src: 'assets/icon-192.png', alt: '', width: 96, height: 96 }),
      h('h1', { text: 'Finally a good PDF reader' }),
      h('p.muted', { text: 'Drop a PDF here, or open one. It remembers exactly where you stopped.' }),
      h('button.btn.primary.big', { onclick: () => m.openDialog() }, 'Open a PDF…')),
    lib.el));
}
