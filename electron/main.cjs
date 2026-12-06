const { app, BrowserWindow, ipcMain, session, shell, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const {PRODUCT_NAME,resolveProfilePath}=require('../lib/product.cjs');
app.setName(PRODUCT_NAME);
const profilePath=resolveProfilePath(app.getPath('appData'));
fs.mkdirSync(profilePath,{recursive:true});
app.setPath('userData',profilePath);
app.setPath('sessionData',profilePath);
const { pathToFileURL } = require('node:url');
const { lookup } = require('../lib/lookup.cjs');
const { allowedExternal } = require('../public/atlas-links.js');
let window;
const entry = pathToFileURL(path.join(__dirname, '../public/index.html')).href;
function createWindow() {
  window = new BrowserWindow({ width: 1440, height: 980, minWidth: 920, minHeight: 720, backgroundColor: '#f5f7fb', title: PRODUCT_NAME, icon: path.join(__dirname, '../public/icon.png'), autoHideMenuBar: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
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
  const navigate=view=>{if(window&&!window.isDestroyed())window.webContents.send('navigate',view);};
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:PRODUCT_NAME,submenu:[{label:'Поиск IP',click:()=>navigate('search')},{label:'Анализ заблокированных IP',click:()=>navigate('traffic')},{type:'separator'},{label:'Выход',role:'quit'}]},
    {label:'Вид',submenu:[{label:'Увеличить масштаб',role:'zoomIn'},{label:'Уменьшить масштаб',role:'zoomOut'},{label:'Исходный масштаб',role:'resetZoom'}]},
    {label:'Справка',submenu:[{label:'О программе',accelerator:'F1',click:()=>navigate('about')}]}
  ]));
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
