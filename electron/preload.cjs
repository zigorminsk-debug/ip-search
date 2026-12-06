const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('atlas', { lookup: ip => ipcRenderer.invoke('lookup', ip), openExternal: url => ipcRenderer.invoke('open-external', url), desktop: true });
