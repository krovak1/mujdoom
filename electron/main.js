// MUJDOOM: INVAZE – desktopová aplikace (Electron)
const { app, BrowserWindow, protocol, net, Menu, shell, ipcMain } = require('electron');
const { createRelay, createDiscovery } = require('./relay');
const path = require('path');
const { execFile } = require('child_process');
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
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, preload: path.join(__dirname, 'preload.js'), allowRunningInsecureContent: true },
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

// multiplayer: relay server + hledání her v LAN
let relay = null, discovery = null;
ipcMain.handle('mp:host', async (e, port) => {
  if (relay) { relay.close(); relay = null; }
  relay = await createRelay(port || 27777);
  return { ips: relay.ips(), port: relay.port };
});
// firewall (Linux / firewalld): zjistí, zda jsou porty hry otevřené v aktivních zónách
const FW_PORTS = ['27777/tcp', '27778/udp'];
function sh(cmd, args) { return new Promise((res) => execFile(cmd, args, { timeout: 8000 }, (e, out) => res({ ok: !e, out: String(out || '') }))); }
function portIn(list, pp) {
  const [port, proto] = pp.split('/'); const n = +port;
  return list.split(/\s+/).some((x) => { const m = x.match(/^(\d+)(?:-(\d+))?\/(\w+)$/); return m && m[3] === proto && n >= +m[1] && n <= +(m[2] || m[1]); });
}
async function fwZones() {
  const z = await sh('firewall-cmd', ['--get-active-zones']);
  const zones = z.out.split('\n').filter((l) => l.trim() && !/^\s/.test(l)).map((l) => l.trim().split(/\s+/)[0]);
  if (!zones.length) { const d = await sh('firewall-cmd', ['--get-default-zone']); if (d.out.trim()) zones.push(d.out.trim()); }
  return zones;
}
ipcMain.handle('mp:fwcheck', async () => {
  if (process.platform !== 'linux') return { need: false };
  const st = await sh('firewall-cmd', ['--state']);
  if (!st.ok || !/running/.test(st.out)) return { need: false };
  const zones = await fwZones();
  for (const zn of zones) {
    const l = await sh('firewall-cmd', ['--zone=' + zn, '--list-ports']);
    if (!l.ok) continue;
    if (!FW_PORTS.every((pp) => portIn(l.out, pp))) return { need: true, zones };
  }
  return { need: false, zones };
});
ipcMain.handle('mp:fwfix', async () => {
  const zones = await fwZones();
  const script = 'for z in "$@"; do for p in ' + FW_PORTS.join(' ') + '; do firewall-cmd --zone="$z" --add-port="$p"; firewall-cmd --permanent --zone="$z" --add-port="$p"; done; done';
  const r = await sh('pkexec', ['/bin/sh', '-c', script, 'sh', ...zones]);
  return { ok: r.ok };
});
ipcMain.handle('mp:stop', () => { if (relay) { relay.close(); relay = null; } return true; });
ipcMain.handle('mp:discover', (e) => {
  if (!discovery) discovery = createDiscovery((hosts) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('mp:hosts', hosts); });
  return true;
});
app.on('before-quit', () => { if (relay) relay.close(); if (discovery) discovery.close(); });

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
      const r = await win.webContents.executeJavaScript("(async()=>{let h=null;try{h=window.mujdoomNative&&await window.mujdoomNative.startHost(27777);}catch(e){h='ERR '+e}return JSON.stringify({title: document.title, game: !!window.__mujdoom, canvas: !!document.querySelector('canvas.game'), native: window.mujdoomNative&&window.mujdoomNative.platform, host: h, fw: await window.mujdoomNative.fwCheck(), btn: !!document.getElementById('mpFwFix')})})()");
      console.log('PROBE', r);
      const img = await win.webContents.capturePage(); require('fs').writeFileSync(process.env.MUJDOOM_PROBE, img.toPNG());
      app.quit();
    }, 10000));
  });
}
