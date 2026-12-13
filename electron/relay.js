// MUJDOOM relay – přeposílá zprávy mezi hostitelem a klienty (WebSocket) a ohlašuje hru v LAN (UDP).
// Hostitel je běžná instance hry připojená s role:"host"; herní logiku počítá ona, relay jen přeposílá.
// Samostatně: node electron/relay.js [port]  → dedikovaný relay (hostitelem se pak stane první hra, která založí hru)
const { WebSocketServer } = require('ws');
const dgram = require('dgram');
const os = require('os');

const WS_PORT = 27777, UDP_PORT = 27778, MAX = 8;

function bcast(ip, mask) {
  const a = ip.split('.').map(Number), m = mask.split('.').map(Number);
  return a.map((v, i) => (v & m[i]) | (~m[i] & 255)).join('.');
}
function localIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push({ ip: a.address, bc: bcast(a.address, a.netmask) });
  }
  return out;
}

function createRelay(port = WS_PORT, log = () => {}) {
  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({ port, host: '0.0.0.0', maxPayload: 1 << 20, perMessageDeflate: false });
    let host = null, info = { name: 'MUJDOOM', map: '', mode: '', max: MAX };
    const clients = new Map();
    const send = (ws, obj) => { if (ws && ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
    wss.on('connection', (ws) => {
      ws.ready = false; ws.isHost = false; ws.id = 0;
      ws.on('message', (data) => {
        const txt = data.toString();
        if (!ws.ready) {
          let m; try { m = JSON.parse(txt); } catch (e) { return; }
          if (m.t !== 'hello') return;
          ws.ready = true;
          if (m.role === 'host') {
            if (host) { send(ws, { t: 'err', e: 'host' }); ws.close(); return; }
            host = ws; ws.isHost = true; send(ws, { t: 'relay', id: 0 }); log('hostitel připojen'); return;
          }
          if (!host) { send(ws, { t: 'err', e: 'nohost' }); ws.close(); return; }
          if (clients.size >= MAX - 1) { send(ws, { t: 'err', e: 'full' }); ws.close(); return; }
          let id = 1; while (clients.has(id)) id++;
          ws.id = id; clients.set(id, ws);
          send(ws, { t: 'relay', id });
          send(host, { t: 'join', id, name: String(m.name || 'Hráč').slice(0, 16), ver: m.ver, plat: m.plat });
          log('hráč ' + id + ' připojen');
          return;
        }
        if (ws.isHost) {
          let m; try { m = JSON.parse(txt); } catch (e) { return; }
          if (m.t === 'to') send(clients.get(m.id), m.m);
          else if (m.t === 'all') { const s = JSON.stringify(m.m); for (const [id, c] of clients) if (id !== m.ex) send(c, s); }
          else if (m.t === 'info') info = { ...info, ...m.info };
          else if (m.t === 'kick') { const c = clients.get(m.id); if (c) c.close(); }
        } else if (host) send(host, '{"t":"c","from":' + ws.id + ',"m":' + txt + '}');
      });
      ws.on('close', () => {
        if (ws.isHost) {
          host = null;
          for (const c of clients.values()) { send(c, { t: 'err', e: 'hostleft' }); try { c.close(); } catch (e) { /* nic */ } }
          clients.clear(); log('hostitel odpojen');
        } else if (ws.id && clients.get(ws.id) === ws) { clients.delete(ws.id); send(host, { t: 'leave', id: ws.id }); }
      });
      ws.on('error', () => {});
    });
    const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('error', () => {});
    udp.bind(() => { try { udp.setBroadcast(true); } catch (e) { /* nic */ } });
    const timer = setInterval(() => {
      if (!host) return;
      const msg = Buffer.from('MUJDOOM|' + JSON.stringify({ ...info, port, players: clients.size + 1, max: MAX }));
      const targets = new Set(['255.255.255.255', ...localIps().map((a) => a.bc)]);
      for (const t of targets) udp.send(msg, UDP_PORT, t, () => {});
    }, 1000);
    const api = {
      port,
      ips: () => localIps().map((a) => a.ip),
      close() { clearInterval(timer); try { udp.close(); } catch (e) { /* nic */ } for (const c of wss.clients) c.terminate(); wss.close(); },
    };
    wss.on('listening', () => resolve(api));
    wss.on('error', (e) => { clearInterval(timer); try { udp.close(); } catch (er) { /* nic */ } reject(e); });
  });
}

function createDiscovery(onHosts) {
  const hosts = new Map();
  const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  s.on('message', (msg, rinfo) => {
    const t = msg.toString();
    if (!t.startsWith('MUJDOOM|')) return;
    try { const info = JSON.parse(t.slice(8)); hosts.set(rinfo.address + ':' + info.port, { ...info, ip: rinfo.address, seen: Date.now() }); } catch (e) { /* nic */ }
  });
  s.on('error', () => {});
  try { s.bind(UDP_PORT); } catch (e) { /* nic */ }
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, h] of hosts) if (now - h.seen > 3500) hosts.delete(k);
    onHosts([...hosts.values()]);
  }, 1000);
  return { close() { clearInterval(timer); try { s.close(); } catch (e) { /* nic */ } } };
}

module.exports = { createRelay, createDiscovery, localIps, WS_PORT, UDP_PORT };

if (require.main === module) {
  createRelay(+process.argv[2] || WS_PORT, (m) => console.log('[relay]', m)).then((r) => {
    console.log(`MUJDOOM relay běží na portu ${r.port}. IP v síti: ${r.ips().join(', ') || '?'}`);
    console.log('Ve hře zvol Multiplayer → Založit hru na serveru, nebo se připoj.');
  }).catch((e) => { console.error('Relay nelze spustit:', e.message); process.exit(1); });
}
