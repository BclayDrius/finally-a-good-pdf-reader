'use strict';
// The only bridge between the sandboxed page and the OS. Small, explicit, no generic IPC passthrough.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const sub = (channel, cb) => {
  const h = (_e, ...args) => cb(...args);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};

contextBridge.exposeInMainWorld('host', {
  loadState: () => ipcRenderer.invoke('state:load'),
  saveLibrary: (obj) => ipcRenderer.send('save:library', obj),
  saveSettings: (obj) => ipcRenderer.send('save:settings', obj),
  saveLibraryNow: (obj) => ipcRenderer.invoke('save:library-now', obj),
  saveSettingsNow: (obj) => ipcRenderer.invoke('save:settings-now', obj),
  ackClose: () => ipcRenderer.send('closed-ack'),

  readFile: (p) => ipcRenderer.invoke('file:read', p),
  statFile: (p) => ipcRenderer.invoke('file:stat', p),
  pathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
  openDialog: () => ipcRenderer.invoke('dialog:open'),
  chooseFolder: () => ipcRenderer.invoke('dialog:folder'),
  addRecent: (p) => ipcRenderer.send('recent:add', p),
  reveal: (p) => ipcRenderer.send('reveal', p),

  getThumb: (key) => ipcRenderer.invoke('thumb:get', key),
  putThumb: (key, dataUrl) => ipcRenderer.invoke('thumb:put', key, dataUrl),

  scanStart: (extra) => ipcRenderer.invoke('scan:start', extra),
  scanCancel: () => ipcRenderer.send('scan:cancel'),
  onScanBatch: (cb) => sub('scan:batch', cb),
  onScanProgress: (cb) => sub('scan:progress', cb),
  onScanDone: (cb) => sub('scan:done', cb),

  setTitleBar: (o) => ipcRenderer.send('titlebar', o),
  setTitle: (t) => ipcRenderer.send('title', t),
  setFullScreen: (v) => ipcRenderer.send('fullscreen:set', !!v),
  onFullScreen: (cb) => sub('fullscreen', cb),
  onOpenFile: (cb) => sub('open-file', cb),
  onWillClose: (cb) => sub('will-close', cb),
});
