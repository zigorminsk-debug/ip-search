const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { lookup } = require('../lib/lookup.cjs');
const { allowedExternal } = require('../public/atlas-links.js');
let window;
const entry = pathToFileURL(path.join(__dirname, '../public/index.html')).href;
function createWindow() {
  window = new BrowserWindow({ width: 1380, height: 940, minWidth: 880, minHeight: 680, backgroundColor: '#f5f7fb', title: 'IP Atlas', icon: path.join(__dirname, '../public/icon.png'), autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => { if (url !== entry) event.preventDefault(); });
  window.loadURL(entry);
}
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  let busy = false;
  ipcMain.handle('lookup', async (event, ip) => {
    if (event.sender !== window?.webContents || event.senderFrame !== window.webContents.mainFrame) return { error: 'Доступ запрещён.' };
    if (busy) return { error: 'Дождитесь завершения текущего запроса.' };
    busy = true;
    try { return { data: await lookup(ip) }; } catch (error) { return { error: error.message, status: error.status || 500 }; } finally { busy = false; }
  });
  ipcMain.handle('open-external', async (event,url) => {
    if(event.sender !== window?.webContents || event.senderFrame !== window.webContents.mainFrame || !allowedExternal(url))return {error:'Эта внешняя ссылка не разрешена.'};
    try{await shell.openExternal(url);return {ok:true};}catch{return {error:'Не удалось открыть ссылку в системе. Проверьте настройки браузера / почты / телефона.'};}
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
