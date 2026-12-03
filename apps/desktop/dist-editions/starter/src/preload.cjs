const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  invoke: (channel, payload) => ipcRenderer.invoke(channel, payload),
});
