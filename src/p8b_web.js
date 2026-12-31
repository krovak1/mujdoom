/* =====================================================================
   HRA PO SÍTI V PROHLÍŽEČI (bez serveru)
   Prohlížeč neumí naslouchat na portu, proto se hráči spojí přes WebRTC:
   hostitel pošle pozvánku (kód nebo QR), host vrátí odpověď. Relay, který
   jinak běží v electron/relay.js, tu běží přímo ve stránce hostitele.
   Jen místní síť: nepoužívají se žádné STUN/TURN servery.
   ===================================================================== */
const WEBNET = { relay: null, peers: new Set(), guest: null };
const RTC_PREFIX = 'MUJDOOM:';

/* stejná pravidla jako electron/relay.js */
function webRelay() {
  let host = null;
  const clients = new Map();
  const send = (peer, obj) => peer && peer.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
  return {
    message(peer, txt) {
      if (!peer.ready) {
        let m; try { m = JSON.parse(txt); } catch (e) { return; }
        if (m.t !== 'hello') return;
        peer.ready = true;
        if (m.role === 'host') { host = peer; peer.isHost = true; send(peer, { t: 'relay', id: 0 }); return; }
        if (!host || clients.size >= 7) { send(peer, { t: 'err', e: host ? 'full' : 'nohost' }); peer.close(); return; }
        let id = 1; while (clients.has(id)) id++;
        peer.id = id; clients.set(id, peer);
        send(peer, { t: 'relay', id });
        send(host, { t: 'join', id, name: String(m.name || 'Hráč').slice(0, 16), ver: m.ver, plat: m.plat });
        return;
      }
      let m; try { m = JSON.parse(txt); } catch (e) { return; }
      if (peer.isHost) {
        if (m.t === 'to') send(clients.get(m.id), m.m);
        else if (m.t === 'all') { const s = JSON.stringify(m.m); for (const [id, c] of clients) if (id !== m.ex) send(c, s); }
        else if (m.t === 'kick') { const c = clients.get(m.id); if (c) c.close(); }
      } else if (host) send(host, { t: 'c', from: peer.id, m });
    },
    closed(peer) {
      if (peer.isHost) {
        host = null;
        for (const c of clients.values()) { send(c, { t: 'err', e: 'hostleft' }); c.close(); }
        clients.clear();
      } else if (peer.id && clients.get(peer.id) === peer) { clients.delete(peer.id); send(host, { t: 'leave', id: peer.id }); }
    },
  };
}

/* náhrada WebSocketu pro hostitele: mluví přímo s relayem ve stránce */
function hostSocket() {
  const relay = (WEBNET.relay = webRelay());
  const ws = { readyState: 0 };
  const peer = { send: (s) => queueMicrotask(() => ws.onmessage && ws.onmessage({ data: s })), close: () => ws.close() };
  ws.send = (s) => relay.message(peer, s);
  ws.close = () => {
    if (ws.readyState === 3) return;
    ws.readyState = 3; relay.closed(peer); WEBNET.relay = null;
    for (const pc of [...WEBNET.peers]) setTimeout(() => dropPeer(pc), 200); // ať stihne odejít zpráva o konci
  };
  queueMicrotask(() => { ws.readyState = 1; ws.onopen && ws.onopen(); });
  return ws;
}
/* náhrada WebSocketu pro připojujícího se hráče: otevřený datový kanál */
function guestSocket() {
  const { pc, ch } = WEBNET.guest;
  const ws = { readyState: 1, send: (s) => ch.readyState === 'open' && ch.send(s) };
  ws.close = () => { ws.readyState = 3; dropPeer(pc); };
  ch.onmessage = (e) => ws.onmessage && ws.onmessage({ data: e.data });
  ch.onclose = () => { if (ws.readyState === 3) return; ws.readyState = 3; dropPeer(pc); ws.onclose && ws.onclose(); };
  queueMicrotask(() => ws.onopen && ws.onopen());
  return ws;
}
function makeSocket(url) {
  if (url === 'rtc:host') return hostSocket();
  if (url === 'rtc:guest') return guestSocket();
  return new WebSocket(url);
}
function dropPeer(pc) {
  if (!WEBNET.peers.delete(pc)) return;
  pc.close();
  if (WEBNET.guest && WEBNET.guest.pc === pc) WEBNET.guest = null;
}

/* ---------- kódy a QR ---------- */
async function packCode(sdp) {
  if (!window.CompressionStream) return RTC_PREFIX + 'T' + btoa(sdp);
  const bytes = new Uint8Array(await new Response(new Blob([sdp]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return RTC_PREFIX + 'Z' + btoa(String.fromCharCode(...bytes));
}
async function unpackCode(text, type) {
  try {
    const code = text.trim().replace(/\s/g, '');
    if (!code.startsWith(RTC_PREFIX) || code.length > 32000) throw Error();
    const body = code.slice(RTC_PREFIX.length + 1);
    let sdp;
    if (code[RTC_PREFIX.length] === 'T') sdp = atob(body);
    else {
      const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      sdp = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).text();
    }
    if (sdp.length > 24000 || !sdp.includes('m=application ') || /^m=(audio|video)/m.test(sdp)) throw Error();
    return { type, sdp };
  } catch (e) { throw new Error('Zkopíruj celý kód z druhého zařízení.'); }
}
async function showQR(holder, text) {
  try {
    const { default: qrcode } = await import('./lib/qrcode.js');
    const qr = qrcode(0, 'M'); qr.addData(text, 'Byte'); qr.make();
    const n = qr.getModuleCount(), size = Math.max(3, Math.floor(600 / (n + 8))), c = document.createElement('canvas');
    c.width = c.height = (n + 8) * size;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * size, (y + 4) * size, size, size);
    holder.replaceChildren(c);
  } catch (e) { holder.textContent = 'QR nejde vytvořit, pošli textový kód.'; }
}
async function readQR(file) {
  await import('./lib/jsQR.js');
  const bmp = await createImageBitmap(file), k = Math.min(1, 1750 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
  const found = window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  if (!found) throw new Error('QR nejde přečíst. Vyfoť celý kód zpříma, nebo vlož text.');
  return found.data;
}
/* počká na síťové adresy a vrátí popis spojení */
async function gatherSdp(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete') await new Promise((ok) => {
    const t = setTimeout(ok, 4500);
    pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } };
  });
  const sdp = pc.localDescription.sdp;
  if (!sdp.includes('a=candidate:')) throw new Error('Prohlížeč nenabídl síťové spojení. Zkus jiný prohlížeč nebo aplikaci ke stažení.');
  return sdp;
}

/* ---------- okno s pozvánkou ---------- */
function inviteDialog(host) {
  const dlg = document.createElement('dialog');
  dlg.id = 'rtcDlg';
  const give = `<div class="rtcShare hidden"><b>${host ? '1. Pošli spoluhráči pozvánku' : '2. Pošli odpověď hostiteli'}</b><textarea class="txt rtcOut" readonly></textarea>
    <button type="button" class="btn small rtcCopy">KOPÍROVAT</button><details><summary>Ukázat QR kód</summary><div class="rtcQR"></div></details></div>`;
  const take = `<div><b>${host ? '2. Vlož jeho odpověď' : '1. Vlož pozvánku od hostitele'}</b><textarea class="txt rtcIn" spellcheck="false" placeholder="${RTC_PREFIX}…"></textarea>
    <button type="button" class="btn small rtcScan">NAČÍST QR Z FOTKY</button><input type="file" accept="image/*" class="rtcFile hidden">
    <button type="button" class="btn small rtcOk">${host ? 'SPOJIT' : 'VYTVOŘIT ODPOVĚĎ'}</button></div>`;
  dlg.innerHTML = `<h3>${host ? 'POZVAT HRÁČE' : 'PŘIJMOUT POZVÁNKU'}</h3><p class="note">Jen ve stejné Wi-Fi nebo síti. Okno nech otevřené, dokud se nespojíte.</p>
    ${host ? give + take : take + give}<div class="note rtcStatus" role="status"></div><button type="button" class="btn small rtcClose">ZAVŘÍT</button>`;
  document.body.append(dlg); dlg.showModal();
  const q = (s) => dlg.querySelector(s), status = (t) => (q('.rtcStatus').textContent = t);
  q('.rtcClose').onclick = () => dlg.close();
  if (!window.RTCPeerConnection) { dlg.onclose = () => dlg.remove(); status('Tento prohlížeč neumí WebRTC.'); return; }
  const pc = new RTCPeerConnection({ iceServers: [] });
  WEBNET.peers.add(pc);
  let connected = false;
  dlg.onclose = () => { if (!connected) dropPeer(pc); dlg.remove(); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { if (dlg.open) status('Spojení selhalo. Zkontroluj síť a vytvoř novou pozvánku.'); dropPeer(pc); } };
  const share = async (sdp) => {
    const code = await packCode(sdp);
    q('.rtcOut').value = code; q('.rtcShare').classList.remove('hidden'); showQR(q('.rtcQR'), code);
    status(host ? '' : 'Čekám, až hostitel odpověď potvrdí…');
  };
  q('.rtcCopy').onclick = async () => {
    q('.rtcOut').select();
    try { await navigator.clipboard.writeText(q('.rtcOut').value); status('Zkopírováno.'); } catch (e) { status('Zkopíruj označený text ručně.'); }
  };
  q('.rtcScan').onclick = () => q('.rtcFile').click();
  q('.rtcFile').onchange = async () => {
    const f = q('.rtcFile').files[0]; if (!f) return;
    try { q('.rtcIn').value = await readQR(f); status('QR načten.'); } catch (e) { status(e.message); }
    q('.rtcFile').value = '';
  };
  if (host) {
    const ch = pc.createDataChannel('mujdoom');
    const peer = { send: (s) => ch.readyState === 'open' && ch.send(s), close: () => dropPeer(pc) };
    const relay = WEBNET.relay;
    ch.onopen = () => { connected = true; dlg.close(); };
    ch.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length < 262144) relay.message(peer, e.data); };
    ch.onclose = () => { relay.closed(peer); dropPeer(pc); };
    status('Připravuji pozvánku…');
    pc.createOffer().then((o) => gatherSdp(pc, o)).then(share).catch((e) => status(e.message));
  } else {
    pc.ondatachannel = (e) => {
      const ch = e.channel;
      const ready = () => { connected = true; WEBNET.guest = { pc, ch }; dlg.close(); joinRtc(); };
      if (ch.readyState === 'open') ready(); else ch.onopen = ready;
    };
  }
  q('.rtcOk').onclick = async () => {
    q('.rtcOk').disabled = true;
    try {
      await pc.setRemoteDescription(await unpackCode(q('.rtcIn').value, host ? 'answer' : 'offer'));
      if (host) status('Spojuji…');
      else await share(await gatherSdp(pc, await pc.createAnswer()));
    } catch (e) { q('.rtcOk').disabled = false; status(e.message); }
  };
}
async function joinRtc() {
  NET.mode = 'client';
  try { await connectWs('rtc:guest', 'client'); } catch (e) { NET.mode = 'sp'; mpError(e.message); return; }
  wsSend({ t: 'avatar', id: settings.avatar });
  $('lobWait').textContent = 'Připojeno, čekám na hostitele…';
  showLobby();
}
/* zavření karty hned oznámí konec, ať druhá strana nečeká na vypršení */
window.addEventListener('pagehide', () => { for (const pc of [...WEBNET.peers]) dropPeer(pc); });
/* přijmout pozvánku jde všude; zvát umí jen hostitel v prohlížeči (appky hostují po svém) */
{
  const join = document.createElement('button');
  join.className = 'btn small'; join.id = 'mpRtcJoin'; join.textContent = 'PŘIJMOUT POZVÁNKU';
  join.onclick = () => { NET.name = $('mpName').value.trim() || NET.name; inviteDialog(false); };
  $('mpList').before(join);
  const invite = document.createElement('button');
  invite.className = 'btn small hidden'; invite.id = 'lobInvite'; invite.textContent = 'POZVAT HRÁČE';
  invite.onclick = () => inviteDialog(true);
  $('lobPlayers').after(invite);
  new MutationObserver(() => invite.classList.toggle('hidden', !(isHost() && WEBNET.relay)))
    .observe($('mpLobby'), { attributes: true, childList: true, subtree: true, attributeFilter: ['class'] });
}
