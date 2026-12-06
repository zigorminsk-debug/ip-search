const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('atlas', { lookup: ip => ipcRenderer.invoke('lookup', ip), desktop: true });
