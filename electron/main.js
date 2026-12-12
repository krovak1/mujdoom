// MUJDOOM: INVAZE – desktopová aplikace (Electron)
const { app, BrowserWindow, protocol, net, Menu, shell } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_DIR = path.join(__dirname, '..', 'game');

// vlastní protokol app:// – ES moduly a pointer lock fungují jako na webu
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');

function createWindow() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 540,
    backgroundColor: '#000000',
    title: 'MUJDOOM: INVAZE',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('app://game/index.html');
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12') win.webContents.toggleDevTools();
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(GAME_DIR, rel));
    if (!file.startsWith(GAME_DIR)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// automatický test spuštění (MUJDOOM_PROBE=1)
if (process.env.MUJDOOM_PROBE) {
  app.on('browser-window-created', (e, win) => {
    win.webContents.on('console-message', (ev, level, msg) => { if (level >= 2) console.log('[console]', msg.slice(0, 200)); });
    win.webContents.on('did-finish-load', () => setTimeout(async () => {
      const r = await win.webContents.executeJavaScript("JSON.stringify({title: document.title, game: !!window.__mujdoom, canvas: !!document.querySelector('canvas.game')})");
      console.log('PROBE', r);
      const img = await win.webContents.capturePage(); require('fs').writeFileSync(process.env.MUJDOOM_PROBE, img.toPNG());
      app.quit();
    }, 10000));
  });
}
