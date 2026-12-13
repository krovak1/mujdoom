// most mezi hrou a Node částí Electronu (relay + hledání her v LAN)
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mujdoomNative', {
  platform: 'desktop',
  canHost: true,
  startHost: (port) => ipcRenderer.invoke('mp:host', port),
  stopHost: () => ipcRenderer.invoke('mp:stop'),
  fwCheck: () => ipcRenderer.invoke('mp:fwcheck'),
  fwFix: () => ipcRenderer.invoke('mp:fwfix'),
  onHosts: (cb) => { ipcRenderer.on('mp:hosts', (e, h) => cb(h)); ipcRenderer.invoke('mp:discover'); },
});
