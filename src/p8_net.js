
/* =====================================================================
   MULTIPLAYER (LAN) — hostitel počítá svět, klienti posílají vstupy
   Režimy: dm (deathmatch), tdm (týmový), coop (spolu proti invazi)
   ===================================================================== */
const MODES = { dm: 'DEATHMATCH', tdm: 'TÝMOVÝ DEATHMATCH', coop: 'KOOPERACE – INVAZE' };
const TEAMC = [0xd8402e, 0x2f78e0], TEAMN = ['ČERVENÍ', 'MODŘÍ'];
const PCOL = [0x5dffb0, 0xffb347, 0xff5ac8, 0x5ab0ff, 0xffe14a, 0xb07aff, 0xff7a4a, 0x9aff4a];
const ETYPES = ['grey', 'hunter', 'drone', 'brute', 'boss'];

/* ---------- nativní část (Electron / Android) ---------- */
function Native() {
  if (window.mujdoomNative) return window.mujdoomNative;
  const cap = window.Capacitor;
  if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
    const plug = (cap.Plugins && cap.Plugins.MujdoomNet) || (cap.registerPlugin && cap.registerPlugin('MujdoomNet'));
    if (plug) return {
      platform: 'android', canHost: true,
      startHost: (port) => plug.startHost({ port }), stopHost: () => plug.stopHost(),
      onHosts: (cb) => { plug.addListener('hosts', (d) => cb(d.hosts || [])); plug.startDiscovery().catch(() => {}); },
    };
  }
  return null;
}

/* ---------- model vojáka ---------- */
const SOLD = { skin: new THREE.MeshStandardMaterial({ color: 0xc99a74, roughness: 0.7 }), gun: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.4, metalness: 0.7 }), boot: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.9 }), goggle: new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.1, metalness: 0.8 }) };
/* ---------- animované postavy (Quaternius Toon Shooter, CC0) ---------- */
const AVATARS = {Soldier:'Voják', Enemy:'Žoldák', Hazmat:'Chemik', Alien:'Ufoun'};
const avatarId = id => typeof id==='string' && Object.hasOwn(AVATARS,id) ? id : 'Soldier';
settings.avatar = avatarId(settings.avatar);
const suitColors = {Soldier:0x7094a1,Enemy:0xe75f46,Hazmat:0xffba39,Alien:0x8252db};
const originalHands = [VM.glove,VM.sleeve].map(m=>({color:m.color.clone(),map:m.map}));
function equipHands(id) {
  const palette = {Alien:[0x91ed5e,0x6844af],Hazmat:[0x242c33,0xe29d23],Enemy:[0x343b45,0x963c30]}[id];
  [VM.glove,VM.sleeve].forEach((mat,i)=>{
    mat.color.copy(originalHands[i].color);
    if(palette) mat.color.setHex(palette[i]);
    mat.map=palette?null:originalHands[i].map;
    mat.needsUpdate=true;
  });
}
// Zásahové zóny jsou shodné s vojákem. Vzhled sleduje jeho animovanou kostru.
function alienSuit(meshes, mats, color) {
  const skin=toonMat(0x87dd5a), shell=toonMat(0xe4f0ee,{m:0.23}), trim=toonMat(color);
  mats.push(skin,shell,trim);
  const [head,chest,hips,...limbs]=meshes;
  tp(head,tSph(),skin,0,0,0,0.51,0.5,0.48);
  tp(head,tSph(),skin,0,-0.26,0.11,0.32,0.25,0.32);
  for(const sign of [-1,1]){
    bigEye(head,sign*0.205,-0.03,0.405,0.167,0.136,0.35,sign);
    tp(head,tCyl(0.018,0.024,0.32),trim,sign*0.21,0.56,0,1,1,1,0,0,-sign*0.37);
    tp(head,tSph(),glowGreen,sign*0.27,0.71,0,0.066,0.066,0.066);
    tp(chest,tSph(),trim,sign*0.49,0.28,0,0.2,0.21,0.41);
  }
  tp(chest,tRBox(1,1,1,0.26),shell,0,0,0);
  tp(chest,tRBox(0.72,0.74,0.42,0.13),trim,0,0,-0.53);
  tp(chest,tSph(),glowGreen,0,0.15,0.49,0.12,0.12,0.05);
  tp(hips,tRBox(1,1,1,0.24),trim,0,0,0);
  limbs.forEach((limb,i)=>{
    const arm=i%4>=2, lower=i%2;
    tp(limb,tRBox(1,1,1,0.29),arm&&lower?skin:shell,0,0,0);
    if(lower) tp(limb,tRBox(1.09,0.34,1.15,0.12),arm?skin:trim,0,0.38,0);
  });
}
const CHAR = { ready: false, src: {}, scale: 1 };
const CHAR_WEAP = ['AK', 'GrenadeLauncher', 'Knife_1', 'Knife_2', 'Pistol', 'Revolver', 'Revolver_Small', 'RocketLauncher', 'ShortCannon', 'Shotgun', 'Shovel', 'SMG', 'Sniper', 'Sniper_2'];
const WI_GUN = ['Pistol', 'AK', 'Shotgun', 'ShortCannon', 'RocketLauncher'];
const CHAR_MAIN = /Character_Main|Enemy_Red|Hazmat_Main/;
const HIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const HIT_MAT = new THREE.MeshBasicMaterial({ visible: false });
/* hlava (helma) podle skutečných rozměrů modelů v klidové póze: střed, velikost */
const HEAD_BOX = { Soldier: [[0, 2.1, 0.22], [0.9, 0.82, 0.9]], Enemy: [[0, 1.95, 0.18], [0.9, 0.96, 0.88]], Hazmat: [[0, 1.87, 0.16], [0.92, 0.8, 0.82]] };
(function loadChars() {
  const L = new GLTFLoader(); let n = 0;
  for (const k of ['Soldier', 'Enemy', 'Hazmat']) L.load('models/' + k + '.glb', (g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } });
    // Držení zbraně z prvního snímku. Nohy a pohyb těla dál řídí původní klip.
    const aim = THREE.AnimationClip.findByName(g.animations, 'Idle_Shoot');
    const armTrack = t => /(?:UpperArm|LowerArm|Hand|Shoulder)[LR]\./.test(t.name);
    const grip = aim.tracks.filter(armTrack).map(t => {
      const pose = t.clone();
      pose.times = t.times.slice(0,1);
      pose.values = t.values.slice(0,t.getValueSize());
      return pose;
    });
    for (const clip of g.animations) {
      if (['Idle_Shoot','Walk_Shoot','Run_Shoot','Jump_Idle'].includes(clip.name))
        clip.tracks = clip.tracks.filter(t => !armTrack(t)).concat(grip);
    }
    CHAR.src[k] = g;
    if (++n < 3) return;
    // měřítko podle výšky hlavy v klidové póze (hlava ≈ 1,62 m)
    const o = cloneSkinned(CHAR.src.Soldier.scene), mx = new THREE.AnimationMixer(o);
    mx.clipAction(THREE.AnimationClip.findByName(CHAR.src.Soldier.animations, 'Idle')).play(); mx.update(0); o.updateMatrixWorld(true);
    let hy = 0; o.traverse((b) => { if (b.isBone && b.name === 'Head') hy = b.getWorldPosition(new V3()).y; });
    CHAR.scale = hy > 0 ? 1.62 / hy : 1;
    CHAR.ready = true;
    if (!$('mp').classList.contains('hidden')) drawRoster();
    for (const pl of NET.players.values()) if (pl.model && !pl.model.glb) { pl.modelKey = null; ensureModel(pl); }
  }, undefined, () => {});
})();
function buildChar(id, color, teamColor, avatar) {
  const kind=avatar==='Alien'?'Soldier':avatar;
  const src = CHAR.src[kind], root = cloneSkinned(src.scene);
  root.scale.setScalar(CHAR.scale);
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(root);
  const weap = {}, mats = [];
  root.traverse((o) => {
    if (CHAR_WEAP.includes(o.name)) { weap[o.name] = o; o.visible = false; }
    if (o.isMesh && CHAR_MAIN.test(o.material.name)) { o.material = o.material.clone(); o.material.color.set(teamColor || color); mats.push(o.material); }
  });
  // zásahové zóny navázané na kosti animace: hlava, trup, pánev, ruce a nohy (končetiny)
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const c of src.animations) acts[c.name] = mixer.clipAction(c);
  acts.Idle_Shoot.play(); mixer.update(0); g.updateMatrixWorld(true);
  const bone = {}; root.traverse((o) => { if (o.isBone) bone[o.name] = o; });
  const wp = (b) => b.getWorldPosition(new V3());
  const meshes = [];
  const hit = (b, c, sz, q, flag) => {
    const m = new THREE.Mesh(HIT_BOX, HIT_MAT); m.position.copy(c); if (q) m.quaternion.copy(q); m.scale.copy(sz);
    g.add(m); m.updateMatrixWorld(true); (b || g).attach(m);
    m.userData.player = id; if (flag) m.userData[flag] = true; meshes.push(m); return m;
  };
  const seg = (b, a, e, r, flag) => { const d = e.clone().sub(a), len = d.length(); if (len < 1e-3) return; hit(b, a.clone().add(e).multiplyScalar(0.5), new V3(r * 2, len + r * 0.5, r * 2), new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), flag); };
  const hb = HEAD_BOX[kind];
  hit(bone.Head, new V3(...hb[0]), new V3(...hb[1]), null, 'head');
  hit(bone.Torso, new V3(0, 1.3, 0.06), new V3(0.8, 0.78, 0.6));
  hit(bone.Hips, new V3(0, 0.8, 0.02), new V3(0.74, 0.42, 0.48));
  for (const sd of ['L', 'R']) {
    const ul = bone['UpperLeg' + sd], ll = bone['LowerLeg' + sd], ua = bone['UpperArm' + sd], la = bone['LowerArm' + sd];
    if (ul && ll) { seg(ul, wp(ul), wp(ll), 0.16, 'limb'); const k = wp(ll); seg(ll, k, new V3(k.x, 0.05, k.z), 0.15, 'limb'); }
    if (ua && la) { seg(ua, wp(ua), wp(la), 0.12, 'limb'); const hd = la.children.find((c) => c.isBone); seg(la, wp(la), hd ? wp(hd) : wp(la).add(new V3(0, -0.3, 0)), 0.12, 'limb'); }
  }
  if (avatar==='Alien') {
    root.traverse(o=>{
      if(!o.isMesh || meshes.includes(o)) return;
      for(let node=o;node;node=node.parent) if(CHAR_WEAP.includes(node.name)) return;
      o.visible=false;
    });
    alienSuit(meshes,mats,teamColor || color);
  }
  acts.Idle_Shoot.stop();
  const flash = new THREE.Sprite(flashSpriteMat); flash.scale.setScalar(0.55); flash.visible = false; g.add(flash);
  acts.Death.setLoop(THREE.LoopOnce, 1); acts.Death.clampWhenFinished = true;
  const m = { g, glb: true, flash, meshes, mats, mixer, acts, weap, cur: null, gun: null };
  m.play = (name, fade = 0.2) => { if (m.cur === name) return; const a = acts[name]; if (!a) return; a.reset().play(); if (m.cur) acts[m.cur].crossFadeTo(a, fade, false); m.cur = name; };
  const knife=new THREE.Group();
  B(knife,.05,.035,.28,VM.metal,0,0,.13);
  B(knife,.12,.04,.025,VM.grip,0,0,0);
  knife.visible=false;
  const hand=bone.LowerArmR?.children.find(o=>o.isBone);
  if(hand)hand.add(knife);
  else {g.add(knife);knife.position.set(.32,1.22,.42);}
  weap.Knife=knife;
  m.setGun = (wi) => { const n = wi===5?'Knife':WI_GUN[wi] || 'AK'; if (m.gun === n) return; if (m.gun) weap[m.gun].visible = false; weap[n].visible = true; m.gun = n; };
  m.muzzle = (out) => { const w = weap[m.gun]; if (w) w.getWorldPosition(out); else g.getWorldPosition(out).y += 1.3; return out.add(tmpA.set(Math.sin(g.rotation.y - Math.PI), 0, Math.cos(g.rotation.y - Math.PI)).multiplyScalar(0.45)); };
  m.setGun(1); m.play('Idle_Shoot', 0);
  return m;
}
function buildSoldier(id, color, teamColor, avatar='Soldier') {
  if (CHAR.ready) return buildChar(id, color, teamColor, avatarId(avatar));
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const uni = new THREE.MeshStandardMaterial({ color: teamColor ? new THREE.Color(teamColor).lerp(new THREE.Color(0x4a4a40), 0.55) : 0x5a6040, roughness: 0.9 });
  const vest = new THREE.MeshStandardMaterial({ color: teamColor ? new THREE.Color(teamColor).lerp(new THREE.Color(0x202020), 0.65) : new THREE.Color(color).lerp(new THREE.Color(0x30352a), 0.72), roughness: 0.8 });
  const helm = new THREE.MeshStandardMaterial({ color: teamColor ? new THREE.Color(teamColor).lerp(new THREE.Color(0x303030), 0.25) : 0x4a5236, roughness: 0.6 });
  const band = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.5 });
  const add = (geo, mat, x, y, z, sx, sy, sz, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m; };
  const legs = [], knees = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.12 * s, 0.95, 0); g.add(hip);
    add(EG.box, uni, 0, -0.23, 0, 0.17, 0.46, 0.19, hip);
    const knee = new THREE.Group(); knee.position.set(0, -0.46, 0); hip.add(knee);
    add(EG.box, uni, 0, -0.23, 0, 0.15, 0.46, 0.17, knee); add(EG.box, SOLD.boot, 0, -0.46, 0.05, 0.16, 0.1, 0.28, knee);
    legs.push(hip); knees.push(knee);
  }
  const torso = new THREE.Group(); torso.position.y = 0.98; g.add(torso);
  add(EG.box, uni, 0, 0, 0, 0.42, 0.2, 0.25, torso);
  add(EG.box, uni, 0, 0.35, 0, 0.46, 0.56, 0.27, torso);
  add(EG.box, vest, 0, 0.38, 0, 0.5, 0.42, 0.33, torso);
  add(EG.box, vest, 0, 0.38, -0.22, 0.34, 0.4, 0.14, torso);
  add(EG.box, band, 0.26, 0.5, 0, 0.06, 0.12, 0.24, torso); add(EG.box, band, -0.26, 0.5, 0, 0.06, 0.12, 0.24, torso);
  const head = add(EG.sph, SOLD.skin, 0, 0.75, 0.01, 0.12, 0.13, 0.12, torso);
  const helmet = add(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), helm, 0, 0.77, 0, 0.145, 0.15, 0.15, torso);
  const gog = add(EG.box, SOLD.goggle, 0, 0.76, 0.11, 0.18, 0.05, 0.04, torso);
  const hb = add(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), band, 0, 0.8, 0, 0.152, 0.045, 0.152, torso); hb.material = band;
  add(EG.box, band, 0, 0.5, 0.17, 0.3, 0.06, 0.01, torso); add(EG.box, band, 0, 0.5, -0.29, 0.3, 0.06, 0.01, torso);
  [head, helmet, gog, hb].forEach((m) => (m.userData.head = true));
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.rotation.order = 'YXZ'; sh.position.set(0.3 * s, 0.58, 0); sh.rotation.set(-1.05, -s * 0.35, 0); torso.add(sh);
    add(EG.box, uni, 0, -0.17, 0, 0.13, 0.34, 0.14, sh);
    const el = new THREE.Group(); el.position.set(0, -0.34, 0); el.rotation.x = -0.5; sh.add(el);
    add(EG.box, uni, 0, -0.16, 0, 0.11, 0.32, 0.12, el); add(EG.box, SOLD.boot, 0, -0.34, 0, 0.09, 0.1, 0.1, el);
  }
  add(EG.box, SOLD.gun, 0.06, 0.42, 0.45, 0.06, 0.09, 0.75, torso); add(EG.box, SOLD.gun, 0.06, 0.32, 0.4, 0.04, 0.16, 0.07, torso);
  const flash = new THREE.Sprite(flashSpriteMat); flash.scale.setScalar(0.5); flash.position.set(0.06, 0.44, 0.9); flash.visible = false; torso.add(flash);
  const meshes = []; g.traverse((o) => { if (o.isMesh) { o.userData.player = id; meshes.push(o); } });
  return { g, legs, knees, torso, flash, meshes, mats: [uni, vest, helm, band] };
}
function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = 'bold 34px Segoe UI, Arial'; g.textAlign = 'center';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(text, 128, 44); g.fillStyle = '#' + new THREE.Color(color).getHexString(); g.fillText(text, 128, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(1.6, 0.4, 1); s.position.y = 2.2;
  return s;
}
function mkPlayer(id, name) {
  return { id, name, avatar: ['Soldier','Enemy','Hazmat'][id%3], team: 0, kills: 0, deaths: 0, score: 0, hp: 100, maxHp: 100, armor: 0, dead: false, respT: 0, lastHurt: -99, regenBonus: 0, regenMul: 1, vamp: 0,
    pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, wi: 1, flags: 0, buf: [], model: null, tag: null, flashT: 0, lastSt: 0, phase: 0 };
}
function playerColor(pl) { return NET.gm === 'tdm' ? TEAMC[pl.team] : PCOL[pl.id % PCOL.length]; }
function ensureModel(pl) {
  if (pl.id === NET.id) return;
  const key = NET.gm + ':' + pl.team + ':' + pl.avatar;
  if (pl.model && pl.modelKey === key) return;
  if (pl.model) scene.remove(pl.model.g);
  pl.model = buildSoldier(pl.id, playerColor(pl), NET.gm === 'tdm' ? TEAMC[pl.team] : null, pl.avatar); pl.modelKey = key;
  pl.tag = nameTag(pl.name, playerColor(pl)); pl.model.g.add(pl.tag);
  pl.model.g.visible = false; scene.add(pl.model.g);
  rebuildShootables();
}
function dropModel(pl) { if (pl.model) { scene.remove(pl.model.g); pl.model = null; rebuildShootables(); } }
function remoteMeshes() { const out = []; for (const pl of NET.players.values()) if (pl.model && pl.id !== NET.id) out.push(...pl.model.meshes); return out; }

/* ---------- cíle pro ufouny (všichni živí hráči) ---------- */
function netTargets() {
  const out = [];
  if (!P.dead && (G.state !== 'menu')) out.push({ id: NET.id, pos: P.pos, vel: P.vel, eye: P.eye, crouch: P.crouch, local: true });
  if (isHost()) for (const pl of NET.players.values()) {
    if (pl.id === NET.id || pl.dead || !pl.lastSt) continue;
    out.push({ id: pl.id, pos: pl.pos, vel: pl.vel, eye: (pl.flags & 1) ? 1.05 : 1.65, crouch: !!(pl.flags & 1), local: false });
  }
  return out;
}

/* ---------- spojení ---------- */
function wsSend(o) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)); }
function bcast(m, ex) { if (isHost()) wsSend({ t: 'all', m, ex }); }
function toClient(id, m) { if (isHost() && id !== NET.id && !isBot(id)) wsSend({ t: 'to', id, m }); }
function connectWs(url, role) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = new WebSocket(url); } catch (e) { reject(new Error('Neplatná adresa')); return; }
    NET.ws = ws; let done = false;
    const to = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch (e) { /* nic */ } reject(new Error('Hostitel neodpovídá – zkontroluj, že jste ve stejné síti a že má hostitel ve firewallu povolený port 27777/tcp')); } }, 5000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', role, name: NET.name, ver: VERSION, plat: TOUCH.on ? 'mobil' : 'PC' }));
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!done) {
        if (m.t === 'relay') { done = true; clearTimeout(to); NET.id = m.id; resolve(m); return; }
        if (m.t === 'err') { done = true; clearTimeout(to); reject(new Error({ host: 'Na serveru už hra běží', nohost: 'Na této adrese neběží žádná hra', full: 'Hra je plná (8 hráčů)' }[m.e] || m.e)); return; }
      }
      try { isHost() ? onHostMsg(m) : onClientMsg(m); } catch (e) { console.error(e); }
    };
    ws.onerror = () => { if (!done) { done = true; clearTimeout(to); reject(new Error('Nelze se připojit k ' + url.replace('ws://', '') + ' – hostitel má nejspíš firewall blokující port 27777/tcp (na Linuxu: Multiplayer → POVOLIT VE FIREWALLU)')); } };
    ws.onclose = () => { if (done && NET.ws === ws) onDisconnect(); };
  });
}
async function hostGame() {
  const nat = Native();
  let url;
  NET.ips = [];
  if (nat && nat.canHost) {
    try { const r = await nat.startHost(NET.port); NET.ips = r.ips || []; } catch (e) { mpError('Server nelze spustit: ' + (e.message || e)); return; }
    url = 'ws://127.0.0.1:' + NET.port;
  } else {
    const ip = $('mpIp').value.trim();
    if (!ip) { mpError('V prohlížeči nejde server spustit. Spusť dedikovaný server (node electron/relay.js), zadej jeho IP a stiskni ZALOŽIT.'); return; }
    url = 'ws://' + (ip.includes(':') ? ip : ip + ':' + NET.port); NET.ips = [ip];
  }
  try {
    NET.mode = 'host';
    await connectWs(url, 'host');
  } catch (e) { NET.mode = 'sp'; if (nat && nat.canHost) nat.stopHost(); mpError(e.message); return; }
  NET.players.clear();
  const me = mkPlayer(NET.id, NET.name); me.avatar=settings.avatar; NET.players.set(NET.id, me);
  NET.inMatch = false; NET.ended = false;
  sendInfo();
  showLobby();
}
async function joinGame(ip, port) {
  NET.mode = 'client';
  try { await connectWs('ws://' + ip + ':' + (port || NET.port), 'client'); }
  catch (e) { NET.mode = 'sp'; mpError(e.message); return; }
  wsSend({t:'avatar',id:settings.avatar});
  $('lobWait').textContent = 'Připojeno, čekám na hostitele…';
  showLobby();
}
function leaveMP(msg) {
  const wasHost = isHost();
  const ws = NET.ws; NET.ws = null;
  if (ws) try { ws.close(); } catch (e) { /* nic */ }
  if (wasHost) { const nat = Native(); if (nat && nat.canHost) nat.stopHost(); }
  for (const pl of NET.players.values()) dropModel(pl);
  equipHands('Soldier');
  NET.players.clear(); NET.mode = 'sp'; NET.inMatch = false; P.dead = false;
  enemies.forEach((e) => scene.remove(e.g)); enemies.length = 0;
  G.state = 'menu'; document.exitPointerLock(); $('hud').classList.add('hidden'); $('board').classList.add('hidden');
  loadMap(settings.map); applyQuality(); syncBtns();
  showOverlay('mp'); showMpMain();
  if (msg) mpError(msg);
}
function onDisconnect() { if (isMP()) leaveMP('Spojení s hostitelem bylo ukončeno.'); }
function sendInfo() {
  wsSend({ t: 'info', info: { name: NET.name, map: MAPS[NET.map].name, mode: MODES[NET.gm], state: NET.inMatch ? 'hraje se' : 'lobby' } });
}

/* ---------- lobby ---------- */
function playerList() { return [...NET.players.values()].map((p) => [p.id, p.name, p.team, p.kills, p.deaths, p.score, p.dead ? 1 : 0, p.ping || 0, p.avatar]); }
function balanceTeam() { let a = 0, b = 0; for (const p of NET.players.values()) p.team ? b++ : a++; return a <= b ? 0 : 1; }
function onHostMsg(m) {
  if (m.t === 'join') {
    if (NET.players.size >= 8) removeBot(); // skutečný hráč má přednost před botem
    const pl = mkPlayer(m.id, m.name); pl.team = balanceTeam(); pl.plat = m.plat; pl.awaitingAvatar=NET.inMatch;
    NET.players.set(m.id, pl);
    toClient(m.id, { t: 'w', id: m.id, gm: NET.gm, map: NET.map, limit: NET.limit, diff: coopDiff(), ver: VERSION });
    bcast({ t: 'pl', l: playerList() });
    addKillFeed(`➕ ${m.name} se připojil (${m.plat || '?'})`, false);
    if (m.ver !== VERSION) addKillFeed(`⚠ ${m.name} má jinou verzi hry (${m.ver})`, true);
    if (NET.inMatch) { ensureModel(pl); toClient(m.id, startMsg()); spawnPlayer(pl, true); }
    renderLobby(); sendInfo();
  } else if (m.t === 'leave') {
    const pl = NET.players.get(m.id);
    if (pl) { addKillFeed(`➖ ${pl.name} odešel`, false); dropModel(pl); NET.players.delete(m.id); }
    if (NET.upPending) NET.upPending.delete(m.id);
    bcast({ t: 'pl', l: playerList() }); renderLobby(); sendInfo();
  } else if (m.t === 'c') onFromClient(m.from, m.m);
}
function onFromClient(from, m) {
  const pl = NET.players.get(from); if (!pl) return;
  switch (m.t) {
    case 'st': {
      const now = performance.now() / 1000;
      if (pl.lastSt) { const dt = Math.max(0.016, now - pl.lastSt); pl.vel.set((m.p[0] - pl.pos.x) / dt, 0, (m.p[2] - pl.pos.z) / dt); }
      pl.pos.set(m.p[0], m.p[1], m.p[2]); pl.yaw = m.y; pl.pitch = m.pi; pl.wi = m.w; pl.flags = (m.f & ~2) | (pl.dead ? 2 : 0); pl.lastSt = now;
      pl.buf.push([now, m.p[0], m.p[1], m.p[2], m.y, m.pi, m.f]); if (pl.buf.length > 30) pl.buf.shift();
      break;
    }
    case 'avatar':
      if (NET.inMatch && !pl.awaitingAvatar) break;
      pl.awaitingAvatar=false;
      pl.avatar=avatarId(m.id);
      if (NET.inMatch) ensureModel(pl);
      bcast({t:'pl',l:playerList()});renderLobby();
      break;
    case 'team': if (!NET.inMatch && NET.gm === 'tdm') { pl.team = 1 - pl.team; bcast({ t: 'pl', l: playerList() }); renderLobby(); } break;
    case 'fuel': {
      const b=barrels[m.id];
      if(NET.inMatch&&!pl.dead&&Number.isInteger(m.id)&&b&&!b.spent){
        const origin=pl.pos.clone();origin.y+=1.55;
        const to=b.m.position.clone().sub(origin);
        const probe=new THREE.Raycaster(origin,to.clone().normalize(),0,Math.min(260,to.length()+.5));
        if(probe.intersectObjects(solidMeshes,false)[0]?.object===b.m)igniteFuel(m.id,from);
      }
      break;
    }
    case 'sh': bcast({ t: 'sh', i: from, o: m.o, e: m.e, w: m.w }, from); remoteShot(from, m.o, m.e, m.w); break;
    case 'hit': {
      if (pl.dead) break;
      const pt = new V3(...m.p);
      if (m.k === 'e') { const e = enemies.find((x) => x.eid === m.i && !x.dead); if (e) hurtEnemy(e, Math.min(m.d, 400), !!m.h, pt, pt.clone().sub(pl.pos).normalize(), { by: from }); }
      else applyDamage(m.i, Math.min(m.d, 300), pl.pos.clone(), from, !!m.h, pt);
      break;
    }
    case 'pj': {
      if (pl.dead) break;
      const w = W.find((x) => x.id === m.w);
      const base = { pos: new V3(...m.p), vel: new V3(...m.v), by: from, owner: 'player' };
      if (m.k === 'grenade') spawnProjectile({ ...base, kind: 'grenade', grav: 18, fuse: 2.0, splash: 230 * (m.m || 1), splashR: 7.5, life: 10 });
      else if (m.k === 'rocket' && w) spawnProjectile({ ...base, kind: 'rocket', dmg: w.dmg * (m.m || 1), splash: w.splash * (m.m || 1), splashR: w.splashR, life: 5 });
      else if (w) spawnProjectile({ ...base, kind: 'plasma', dmg: w.dmg * (m.m || 1), splash: w.splash * (m.m || 1), splashR: w.splashR, size: 0.07, color: COL.plasma, life: 3 });
      break;
    }
    case 'fall': applyDamage(from, Math.min(m.a, 200), null, from); break;
    case 'air': if (MAP.id === 'base' && Math.hypot(pl.pos.x - AIR.x, pl.pos.z - AIR.z) < 3) triggerAirstrike(); break;
    case 'upd': {
      const u = m.u;
      if (u === 'hp') { pl.maxHp += 25; pl.hp = pl.maxHp; } else if (u === 'armor') pl.armor = 100;
      else if (u === 'regen') { pl.regenBonus += 25; pl.regenMul *= 1.5; } else if (u === 'vamp') pl.vamp += 5;
      if (NET.upPending) NET.upPending.delete(from);
      break;
    }
  }
}
function onClientMsg(m) {
  switch (m.t) {
    case 'w': NET.gm = m.gm; NET.map = m.map; NET.limit = m.limit; NET.diff = m.diff; if (m.ver !== VERSION) mpError(`Pozor: hostitel má verzi ${m.ver}, ty ${VERSION}.`); renderLobby(); break;
    case 'pl': syncPlayerList(m.l); renderLobby(); break;
    case 'start': startMatchLocal(m); break;
    case 'lobby': NET.inMatch = false; G.state = 'menu'; document.exitPointerLock(); $('hud').classList.add('hidden'); showLobby(); break;
    case 's': applySnapshot(m); break;
    case 'sb': NET.board = m.b; NET.teamScore = m.ts; NET.timeLeft = m.tm; syncBoardToPlayers(m.b); break;
    case 'sh': remoteShot(m.i, m.o, m.e, m.w); break;
    case 'pj': spawnProjectile({ kind: m.k, owner: m.o === 'e' ? 'enemy' : 'player', pos: new V3(...m.p), vel: new V3(...m.v), size: m.s, grav: m.g || 0, fuse: m.f, color: COL[m.c] || COL.plasma, vis: true, splash: 0, life: m.k === 'grenade' ? (m.f || 2) : 6 });
      if (m.o === 'e') { const p = new V3(...m.p), d = p.distanceTo(camera.position); SFX.alienShot(clamp(1 - d / 140, 0.06, 1) * 0.6, SFX.spatial(p), m.k !== 'bolt'); }
      else if (m.k === 'rocket' || m.k === 'plasma') { const p = new V3(...m.p), d = p.distanceTo(camera.position); if (d > 2) SFX.shot(m.k, clamp(1 - d / 120, 0.05, 1) * 0.8, SFX.spatial(p)); }
      break;
    case 'ex': { const p = new V3(...m.p); explosionFX(p, m.r, m.k); const d = p.distanceTo(camera.position), source = SFX.spatial(p);
      if (m.k === 'fire' || m.r > 3) SFX.explosion(clamp(1.2 - d / 120, 0.1, 1.2), source, m.grenade === true); else SFX.plasmaImpact(clamp(1 - d / 60, 0.1, 1), source);
      P.shake = Math.max(P.shake, clamp(1.6 - d / (m.r * 4), 0, 1.4)); break; }
    case 'dm': dmgFlashT = 0.12; SFX.hurt(); P.shake = Math.max(P.shake, 0.4); if (m.f) damageIndicator(m.f[0], m.f[1]); break;
    case 'fuel': spendFuel(m.id);break;
    case 'blast': if(!P.dead)P.vel.add(new V3(...m.v));break;
    case 'die': localDeath(m.by,m.killer,m.origin); break;
    case 'rs': respawnLocal(m.p, m.y, !!m.f); break;
    case 'kf': addKillFeed(m.h, !!m.hs); break;
    case 'kp': onNetKill(m.pts, m.n, !!m.h, !!m.g); break;
    case 'eh': { const e = enemies.find((x) => x.eid === m.i); if (e && !e.dead) { const pt = new V3(...m.p); burst(pt, null, COL.blood, m.h ? 14 : 7, 3.5, 0.05, 9.8, 0.6); enemyImpact(e, pt, m.h); } break; }
    case 'ek': { const e = enemies.find((x) => x.eid === m.i); if (e && !e.dead) enemyDeathFX(e, !!m.h, !!m.g, new V3(...m.f)); break; }
    case 'ph': { const pt = new V3(...m.p); burst(pt, null, new THREE.Color(0x8a0a0a), 8, 3, 0.05, 9.8, 0.5); break; }
    case 'bm': doBeamSpawn(m.x, m.z, m.k, 1.8); break;
    case 'pu': spawnPickup(m.k, m.x, m.z, m.i); break;
    case 'pr': { const i = pickups.findIndex((p) => p.pid === m.i); if (i >= 0) { scene.remove(pickups[i].mesh); pickups.splice(i, 1); } break; }
    case 'got': gotPickup(m.k); break;
    case 'cs': showCenter(m.a, m.b, m.d || 2.5); if (m.w) SFX.wave(); if (m.cleared) SFX.radio('clear',3,2); if (m.r) SFX.bossRoar(); break;
    case 'upg': openUpgrades(); break;
    case 'air': if (m.s === 'siren') { AIR.state = 'siren'; AIR.t = 10; showCenter('LETECKÝ ÚDER ZA 10 s', 'ukryj se pod střechou!', 3); } break;
    case 'end': showResults(m); break;
    case 'kick': leaveMP('Hostitel tě odpojil.'); break;
  }
}
function syncPlayerList(l) {
  const seen = new Set();
  for (const [id, name, team, k, d, s, dead, , avatar] of l) {
    seen.add(id);
    let pl = NET.players.get(id);
    if (!pl) { pl = mkPlayer(id, name); NET.players.set(id, pl); }
    pl.avatar=avatarId(avatar);
    if (NET.inMatch && id===NET.id) equipHands(pl.avatar);
    pl.name = name; pl.team = team; pl.kills = k; pl.deaths = d; pl.score = s; pl.dead = !!dead;
    if (NET.inMatch) ensureModel(pl);
  }
  for (const [id, pl] of NET.players) if (!seen.has(id)) { dropModel(pl); NET.players.delete(id); }
}
function syncBoardToPlayers(b) { for (const [id, name, team, k, d, s, dead] of b) { const pl = NET.players.get(id); if (pl) { pl.kills = k; pl.deaths = d; pl.score = s; pl.team = team; } } }

/* ---------- start zápasu ---------- */
function startMsg() { return { t: 'start', map: NET.map, gm: NET.gm, limit: NET.limit, diff: coopDiff(), tl: NET.timeLimit }; }
function hostStartMatch() {
  if (!isHost()) return;
  NET.inMatch = true; NET.ended = false; NET.matchT = 0; NET.teamScore = [0, 0]; NET.pickT = 3; NET.eidN = 1; NET.pidN = 1; NET.upPending = null;
  for (const pl of NET.players.values()) { pl.kills = pl.deaths = pl.score = 0; pl.dead = false; pl.maxHp = 100; pl.hp = 100; pl.armor = 0; pl.regenBonus = 0; pl.regenMul = 1; pl.vamp = 0; }
  bcast(startMsg());
  startMatchLocal(startMsg());
  for (const pl of NET.players.values()) spawnPlayer(pl, true);
  sendInfo();
}
function startMatchLocal(m) {
  NET.gm = m.gm; NET.map = m.map; NET.limit = m.limit; NET.timeLimit = m.tl || 600; NET.inMatch = true; NET.ended = false;
  if (isClient()) { NET.diff = m.diff; }
  SFX.init();
  loadMap(NET.map); applyQuality();
  resetGame();
  equipHands(NET.players.get(NET.id)?.avatar || settings.avatar);
  NET.spawns = computeSpawns();
  if (NET.gm !== 'coop') {
    G.interT = 0; G.list = []; G.wave = 0;
    W[3].unlocked = W[4].unlocked = true; WS[3] = { ammo: W[3].mag, res: W[3].res, next: 0, bloom: 0 }; WS[4] = { ammo: W[4].mag, res: W[4].res, next: 0, bloom: 0 }; updateSlots();
    showCenter(MODES[NET.gm], NET.gm === 'tdm' ? `tým ${TEAMN[NET.players.get(NET.id)?.team || 0]} · do ${NET.limit * 2} zabití` : `do ${NET.limit} zabití`, 3);
  } else {
    if (isClient()) { G.interT = 0; G.list = []; }
    showCenter('KOOPERACE', `${NET.players.size} hráčů proti invazi`, 3);
  }
  P.dead = isClient(); // klient čeká na spawn od hostitele
  for (const pl of NET.players.values()) { pl.buf = []; ensureModel(pl); }
  $('mp').classList.add('hidden');
  G.state = 'starting'; lockPointer();
}

/* ---------- spawn body ---------- */
function reachableCells() { // flood fill z výchozího místa mapy → jen místa, kam se dá dojít
  if (navDirty) buildNav();
  const n = NAV.n, cell = NAV.cell, B = NAV.blocked, seen = new Uint8Array(n * n);
  const s0 = freeCellNear(navCell(MAP.spawn[0], MAP.spawn[1]));
  if (s0 < 0) return seen;
  const q = [s0]; seen[s0] = 1;
  const cx = (c) => (Math.floor(c / n) + 0.5) * cell - NAV.half, cz = (c) => ((c % n) + 0.5) * cell - NAV.half;
  while (q.length) {
    const c = q.pop(), i = Math.floor(c / n), j = c % n, h0 = H(cx(c), cz(c));
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const k = a * n + b; if (seen[k] || B[k]) continue;
      if (Math.abs(H(cx(k), cz(k)) - h0) > 0.8 * cell) continue; // příliš strmé (skály, stěny kaňonu)
      seen[k] = 1; q.push(k);
    }
  }
  return seen;
}
function computeSpawns() {
  const seen = reachableCells(), n = NAV.n, cell = NAV.cell, cells = [];
  for (let k = 0; k < seen.length; k++) if (seen[k]) cells.push(k);
  const pts = [], rr = mulberry32(99);
  for (let t = 0; t < 3000 && pts.length < 220 && cells.length; t++) {
    const c = cells[Math.floor(rr() * cells.length)];
    const x = (Math.floor(c / n) + 0.5) * cell - NAV.half + (rr() - 0.5) * cell * 0.5, z = ((c % n) + 0.5) * cell - NAV.half + (rr() - 0.5) * cell * 0.5;
    if (Math.hypot(x, z) > 110) continue;                   // velký park – bojuje se blíž středu
    if (!spotFree(x, z, 1.2)) continue;
    if (groundAt(x, z, 999) > H(x, z) + 0.3) continue;      // ne pod střechou / na plošině
    pts.push([x, z]);
  }
  if (!pts.length) pts.push([MAP.spawn[0], MAP.spawn[1]]);
  let zmin = 1e9, zmax = -1e9; for (const p of pts) { zmin = Math.min(zmin, p[1]); zmax = Math.max(zmax, p[1]); }
  const A = (zmax - zmin) / 2, zc = (zmax + zmin) / 2;
  const pick = (cands, n) => { // rozprostřené body
    const out = []; if (!cands.length) return out;
    out.push(cands[0]);
    while (out.length < n && out.length < cands.length) {
      let best = null, bd = -1;
      for (const c of cands) { let md = 1e9; for (const o of out) md = Math.min(md, Math.hypot(c[0] - o[0], c[1] - o[1])); if (md > bd) { bd = md; best = c; } }
      out.push(best);
    }
    return out;
  };
  return { dm: pick(pts, 16), t0: pick(pts.filter((p) => p[1] < zc - A * 0.35), 8), t1: pick(pts.filter((p) => p[1] > zc + A * 0.35), 8), all: pts };
}
function pickSpawn(pl) {
  const S = NET.spawns || computeSpawns();
  if (NET.gm === 'coop') { const a = R() * 6.28; return [MAP.spawn[0] + Math.cos(a) * 2.5, MAP.spawn[1] + Math.sin(a) * 2.5, MAP.spawn[2]]; }
  let list = NET.gm === 'tdm' ? (pl.team ? S.t1 : S.t0) : S.dm;
  if (!list || !list.length) list = S.all.length ? S.all : [[0, 0]];
  const others = [...NET.players.values()].filter((o) => o !== pl && !o.dead && (NET.gm !== 'tdm' || o.team !== pl.team)).map((o) => (o.id === NET.id ? P.pos : o.pos));
  let best = list[0], bd = -1;
  for (const c of list) { let md = 1e9; for (const o of others) md = Math.min(md, Math.hypot(c[0] - o.x, c[1] - o.z)); md += R() * 6; if (md > bd) { bd = md; best = c; } }
  if (R() < 0.35 && S.all.length) { const c = S.all[Math.floor(R() * S.all.length)]; let md = 1e9; for (const o of others) md = Math.min(md, Math.hypot(c[0] - o.x, c[1] - o.z)); if (md > 18) best = c; } // trochu náhody
  const yaw = Math.atan2(best[0], best[1]); // pohled zhruba ke středu
  return [best[0], best[1], yaw];
}
function spawnPlayer(pl, full) {
  const [x, z, yaw] = pickSpawn(pl), y = H(x, z);
  pl.dead = false; pl.hp = pl.maxHp; pl.armor = 0; pl.pos.set(x, y, z); pl.buf = []; pl.respT = 0; pl.lastHurt = -99;
  if (pl.id === NET.id) respawnLocal([x, y, z], yaw, full);
  else toClient(pl.id, { t: 'rs', p: [r2(x), r2(y), r2(z)], y: r2(yaw), f: full ? 1 : 0 });
}
function respawnLocal(p, yaw, full) {
  stopKillcam();
  P.dead = false; P.pos.set(p[0], p[1], p[2]); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = 0; P.eye = 1.65; P.hp = P.maxHp; P.armor = 0;
  if (full && NET.gm !== 'coop') {
    WS = W.map((w) => ({ ammo: magOf(w), res: w.res, next: 0, bloom: 0 })); P.grenades = 2; P.reloadT = 0; resetWeaponMotion(); P.wi = 1; updateSlots();
  }
  camera.position.set(p[0], p[1] + 1.65, p[2]);
}
function localDeath(by,killer,origin) {
  beginKillcam(killer,origin?new V3(...origin):null,by);
  P.dead = true; P.hp = 0; mouse.left = false; P.reloadT = 0;
  SFX.hurt();
  showCenter('PADL JSI', (by ? 'zabil tě ' + by + ' · ' : '') + (NET.gm === 'coop' ? 'vrátíš se v další vlně' : 'respawn za 3 s'), 3);
}

/* ---------- poškození hráčů (počítá hostitel) ---------- */
function teamOf(id) { const p = NET.players.get(id); return p ? p.team : -1; }
function applyDamage(id, amt, from, by = -1, head = false, pt = null) {
  if (!isMP()) { if (id === NET.id) damagePlayer(amt, from); return; }
  if (!isHost()) return;
  const pl = NET.players.get(id); if (!pl || pl.dead) return;
  if (by >= 0 && by !== id) {
    if (NET.gm === 'coop') return;                              // v kooperaci se hráči nezraňují
    if (NET.gm === 'tdm' && teamOf(by) === pl.team) return;      // bez střelby do vlastních
  }
  if (pt) bcast({ t: 'ph', p: [r2(pt.x), r2(pt.y), r2(pt.z)] });
  if (id === NET.id) { damagePlayer(amt, from, by, head); return; }
  let a = amt * (by === -1 ? D().dmg : 1);
  if (pl.armor > 0) { const ab = Math.min(pl.armor, a * 0.6); pl.armor -= ab; a -= ab; }
  pl.hp -= a; pl.lastHurt = G.time;
  toClient(id, { t: 'dm', a: r2(a), f: from ? [r2(from.x), r2(from.z)] : null });
  if (pl.hp <= 0) playerKilled(id, by, head, from);
}
function playerKilled(id, by, head, origin) {
  const pl = NET.players.get(id); if (!pl || pl.dead) return;
  pl.dead = true; pl.hp = 0; pl.deaths++; pl.respT = NET.gm === 'coop' ? -1 : 3;
  const killer = by >= 0 ? NET.players.get(by) : null;
  let html;
  if (killer && by !== id) {
    const pts = 100 + (head ? 50 : 0);
    killer.kills++; killer.score += pts; if (NET.gm === 'tdm') NET.teamScore[killer.team]++;
    html = `<span style="color:#${new THREE.Color(playerColor(killer)).getHexString()}">${killer.name}</span> ☠ <span style="color:#${new THREE.Color(playerColor(pl)).getHexString()}">${pl.name}</span>${head ? ' · HLAVA' : ''}`;
    if (by === NET.id) onNetKill(pts, pl.name, head, false); else toClient(by, { t: 'kp', pts, n: pl.name, h: head ? 1 : 0 });
  } else if (by === id) { pl.score -= 50; html = `${pl.name} se zabil sám`; }
  else html = `👽 ufouni ☠ ${pl.name}`;
  bcast({ t: 'kf', h: html, hs: head ? 1 : 0 }); addKillFeed(html, head);
  if (id === NET.id) localDeath(killer && by !== id ? killer.name : '',by,origin?.toArray());
  else toClient(id, { t: 'die', killer:by, origin:origin?.toArray(), by: killer && by !== id ? killer.name : '' });
  checkMatchEnd();
}
function onNetKill(pts, name, head, gib) {
  G.kills++; G.score += pts;
  G.streak = G.time - G.streakT < 3 ? G.streak + 1 : 1; G.streakT = G.time;
  if (G.streak >= 2) { const t = STREAKS[Math.min(G.streak, STREAKS.length - 1)]; $('streak').innerHTML = `${t}<small>+${pts}</small>`; $('streak').classList.remove('pop'); void $('streak').offsetWidth; $('streak').classList.add('pop'); streakT = 1.6; SFX.streak(); }
  hitMarker(true, head); SFX.kill(head);
}
function checkMatchEnd() {
  if (!isHost() || NET.ended) return;
  if (NET.gm === 'dm') { const top = [...NET.players.values()].sort((a, b) => b.kills - a.kills)[0]; if (top && top.kills >= NET.limit) endMatch(`VYHRÁL ${top.name}`); }
  else if (NET.gm === 'tdm') { const L = NET.limit * 2; if (NET.teamScore[0] >= L) endMatch('VYHRÁLI ČERVENÍ'); else if (NET.teamScore[1] >= L) endMatch('VYHRÁLI MODŘÍ'); }
  else if ([...NET.players.values()].every((p) => p.dead)) endMatch(`INVAZE ZVÍTĚZILA · vlna ${G.wave}`);
}
function endMatch(title) {
  NET.ended = true;
  const m = { t: 'end', title, b: playerList(), ts: NET.teamScore, gm: NET.gm, wave: G.wave };
  bcast(m); showResults(m);
}
function showResults(m) {
  G.state = 'dead'; clearInput(); document.exitPointerLock();
  const rows = m.b.slice().sort((a, b) => b[5] - a[5]).map((r) => `<tr><td style="color:#${new THREE.Color(m.gm === 'tdm' ? TEAMC[r[2]] : PCOL[r[0] % 8]).getHexString()}">${r[1]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('');
  $('goStats').innerHTML = `<b style="font-size:26px">${m.title}</b>${m.gm === 'tdm' ? `<br>ČERVENÍ ${m.ts[0]} : ${m.ts[1]} MODŘÍ` : ''}<table class="sbt"><tr><th>Hráč</th><th>Zabití</th><th>Smrti</th><th>Body</th></tr>${rows}</table>`;
  $('goTitle').textContent = 'KONEC ZÁPASU';
  $('btnRestart').textContent = 'ZNOVU'; $('btnRestart').classList.toggle('hidden', !isHost());
  $('btnMenu').textContent = isHost() ? 'DO LOBBY' : 'ODPOJIT';
  setTimeout(() => { showOverlay('gameover'); $('hud').classList.add('hidden'); }, 1200);
}

/* ---------- výstřely ostatních ---------- */
function netShot(o, e) {
  if (!isMP()) return;
  const msg = { t: 'sh', o: [r2(o.x), r2(o.y), r2(o.z)], e: [r2(e.x), r2(e.y), r2(e.z)], w: P.wi };
  if (isHost()) bcast({ ...msg, i: NET.id }); else wsSend(msg);
}
function remoteShot(id, o, e, wi) {
  const pl = NET.players.get(id); if (!pl) return;
  const w = W[wi] || W[1];
  let from = new V3(...o);
  if (pl.model) { pl.model.flash.visible = true; pl.flashT = 0.06; if (pl.model.glb) { pl.model.muzzle(from); pl.model.flash.position.copy(pl.model.g.worldToLocal(from.clone())); } else pl.model.flash.getWorldPosition(from); }
  tracer(from, new V3(...e), w.id === 'plasma' ? 0x80ffe0 : 0xfff0b0);
  const d = from.distanceTo(camera.position);
  if (w.type === 'hit') SFX.shot(w.sound, clamp(1 - d / 150, 0.05, 1) * 0.85, SFX.spatial(from));
}
function damageIndicator(x, z) {
  const el = document.createElement('div'); el.className = 'dmgInd';
  el.style.transform = `rotate(${-relAngle(x, z)}rad)`; $('dmgRing').appendChild(el);
  setTimeout(() => (el.style.opacity = '0'), 350); setTimeout(() => el.remove(), 1400);
}

/* ---------- snapshoty ---------- */
function hostSnapshot() {
  const pl = [];
  for (const p of NET.players.values()) {
    if (p.id === NET.id) pl.push([p.id, r2(P.pos.x), r2(P.pos.y), r2(P.pos.z), r2(P.yaw), r2(P.pitch), P.wi, (P.crouch ? 1 : 0) | (P.dead ? 2 : 0), Math.ceil(P.hp), Math.ceil(P.armor)]);
    else pl.push([p.id, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.yaw), r2(p.pitch), p.wi, (p.flags & 1) | (p.dead ? 2 : 0), Math.ceil(p.hp), Math.ceil(p.armor)]);
  }
  const m = { t:'s',pl,spent:barrels.filter(b=>b.spent).map(b=>b.m.userData.fuel) };
  if (NET.gm === 'coop') {
    m.en = enemies.filter((e) => !e.dead).map((e) => [e.eid, ETYPES.indexOf(e.type), r2(e.g.position.x), r2(e.g.position.y), r2(e.g.position.z), r2(e.g.rotation.y), e.spawnT > 0 ? 1 : 0]);
    m.w = [G.wave, aliveCount() + G.list.length, Math.ceil(G.interT), G.clearT > 0 ? 1 : 0, G.boss ? r2(Math.max(0, G.boss.hp / G.boss.maxHp)) : -1];
  }
  if (MAP.id === 'base') m.a = [['ready', 'siren', 'strike', 'cooldown'].indexOf(AIR.state), r2(AIR.t), Math.ceil(AIR.cd)];
  bcast(m);
}
function applySnapshot(m) {
  for(const i of m.spent||[])spendFuel(i);
  const now = performance.now() / 1000;
  for (const [id, x, y, z, yaw, pitch, wi, f, hp, ar] of m.pl) {
    if (id === NET.id) { if (!P.dead) { P.hp = hp; P.armor = ar; } continue; }
    const pl = NET.players.get(id); if (!pl) continue;
    pl.dead = !!(f & 2); pl.flags = f; pl.wi = wi;
    pl.buf.push([now, x, y, z, yaw, pitch, f]); if (pl.buf.length > 30) pl.buf.shift();
    pl.pos.set(x, y, z);
  }
  if (m.en) {
    const seen = new Set();
    for (const [eid, tc, x, y, z, ry, sp] of m.en) {
      seen.add(eid);
      let e = enemies.find((q) => q.eid === eid);
      if (!e) { e = createEnemy(ETYPES[tc], x, z); e.eid = eid; e.remote = true; e.nb = []; e.g.position.y = y; if (!sp) { e.spawnT = 0.01; } }
      if (e.dead) continue;
      e.nb.push([now, x, y, z, ry]); if (e.nb.length > 20) e.nb.shift(); e.seenAt = now;
    }
    for (const e of enemies) if (e.remote && !e.dead && !seen.has(e.eid) && now - (e.seenAt || now) > 1.5) { scene.remove(e.g); e.remove = true; }
  }
  if (m.w) { NET.wv = m.w; G.wave = m.w[0]; G.interT = m.w[2]; }
  if (m.a && MAP.id === 'base') {
    const st = ['ready', 'siren', 'strike', 'cooldown'][m.a[0]];
    if (st === 'strike' && AIR.state !== 'strike') { AIR.state = 'strike'; AIR.t = 4; if (!AIR.jets.length) for (let i = 0; i < 3; i++) AIR.jets.push(buildJet()); AIR.jets.forEach((j, i) => { j.visible = true; j.position.set(-25 + i * 25, 55 + i * 4, 180 + i * 12); j.userData.v = 140; }); SFX.jet(); }
    AIR.state = st; if (st === 'siren') AIR.t = m.a[1]; AIR.cd = m.a[2];
  }
}
function lerpBuf(buf, t) {
  if (!buf.length) return null;
  if (t <= buf[0][0]) return buf[0];
  for (let i = buf.length - 1; i > 0; i--) {
    const a = buf[i - 1], b = buf[i];
    if (t >= a[0] && t <= b[0]) { const k = (t - a[0]) / Math.max(1e-4, b[0] - a[0]); return a.map((v, j) => (j === 4 ? lerpAngle(v, b[j], k) : j === 6 ? b[j] : v + (b[j] - v) * k)); }
  }
  return buf[buf.length - 1];
}
function updateRemotePlayers(dt) {
  const t = performance.now() / 1000 - 0.1;
  for (const pl of NET.players.values()) {
    if (pl.id === NET.id || !pl.model) continue;
    const s = lerpBuf(pl.buf, t), g = pl.model.g;
    if (!s) { g.visible = false; continue; }
    g.visible = true;
    const ox = g.position.x, oz = g.position.z;
    g.position.set(s[1], s[2], s[3]);
    g.rotation.y = s[4] + Math.PI;
    const crouch = s[6] & 1, dead = pl.dead;
    const travel = Math.hypot(g.position.x-ox,g.position.z-oz);
    if (!dead && travel<1.5 && travel>0.001) {
      pl.stepTravel = (pl.stepTravel || 0) + travel;
      if (pl.stepTravel >= 1.65) {
        pl.stepTravel -= 1.65;
        if (Math.abs(s[2]-groundAt(s[1],s[3],s[2]))<0.15) SFX.nearbyStep(g.position,false,!!crouch);
      }
    } else if (dead || travel>=1.5) pl.stepTravel=0;
    if (pl.model.glb) {
      const md = pl.model, sp = Math.hypot(g.position.x - ox, g.position.z - oz) / Math.max(dt, 1e-4);
      pl.spd = (pl.spd || 0) + (sp - (pl.spd || 0)) * damp(10, dt);
      md.setGun(pl.wi ?? 1);
      if (dead) md.play('Death', 0.12);
      else if (s[2] - groundAt(s[1], s[3], s[2] + 0.1) > 0.6) md.play('Jump_Idle', 0.15);
      else md.play(pl.spd > 5.5 ? 'Run_Shoot' : pl.spd > 0.8 ? 'Walk_Shoot' : 'Idle_Shoot', 0.22);
      const ts = md.cur === 'Run_Shoot' ? Math.min(1.4, Math.max(0.8, pl.spd / 6.5)) : md.cur === 'Walk_Shoot' ? Math.min(1.6, Math.max(0.6, pl.spd / 2.6)) : 1;
      md.acts[md.cur].timeScale = ts;
      md.mixer.update(dt);
      g.scale.set(1, crouch && !dead ? 0.74 : 1, 1);
      if (pl.flashT > 0) { pl.flashT -= dt; if (pl.flashT <= 0) md.flash.visible = false; }
      pl.tag.visible = !dead && g.position.distanceTo(camera.position) < 70;
      continue;
    }
    pl.model.torso.rotation.x = clamp(-s[5], -0.6, 0.6) * 0.5;
    g.scale.set(1, crouch ? 0.72 : 1, 1);
    g.rotation.x += ((dead ? -Math.PI / 2 * 0.95 : 0) - g.rotation.x) * damp(8, dt);
    const sp = Math.hypot(g.position.x - ox, g.position.z - oz) / Math.max(dt, 1e-4), amp = Math.min(sp / 3, 1);
    pl.phase += sp * dt * 2.4;
    for (let i = 0; i < 2; i++) { const o = i ? Math.PI : 0; pl.model.legs[i].rotation.x = Math.sin(pl.phase + o) * 0.55 * amp; pl.model.knees[i].rotation.x = Math.max(0, Math.sin(pl.phase + o + 1.6)) * 0.9 * amp; }
    if (pl.flashT > 0) { pl.flashT -= dt; if (pl.flashT <= 0) pl.model.flash.visible = false; }
    pl.tag.visible = !dead && g.position.distanceTo(camera.position) < 70;
  }
}
function updateRemoteEnemies(dt) {
  const t = performance.now() / 1000 - 0.1;
  for (const e of enemies) {
    if (!e.remote) continue;
    if (e.dead) { updateDeath(e, dt); continue; }
    if (e.spawnT > 0) { e.spawnT -= dt; const k = 1 - Math.max(0, e.spawnT) / 0.8; e.g.scale.set(e.T.scale * (0.3 + 0.7 * k), e.T.scale * k, e.T.scale * (0.3 + 0.7 * k)); if (e.spawnT <= 0) { e.g.scale.setScalar(e.T.scale); rebuildShootables(); } }
    const s = lerpBuf(e.nb.map((q) => [q[0], q[1], q[2], q[3], q[4], 0, 0]), t); if (!s) continue;
    const ox = e.g.position.x, oz = e.g.position.z;
    e.g.position.set(s[1], s[2], s[3]); e.g.rotation.y = s[4];
    animateEnemy(e, Math.hypot(e.g.position.x - ox, e.g.position.z - oz) / Math.max(dt, 1e-4), dt);
  }
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].remove) enemies.splice(i, 1);
}

/* ---------- hlavní síťový krok ---------- */
function netTick(dt) {
  if (!isMP()) return;
  updateRemotePlayers(dt);
  if (isClient()) {
    updateRemoteEnemies(dt);
    NET.sendT -= dt;
    if (NET.sendT <= 0 && NET.inMatch) {
      NET.sendT = 0.05;
      wsSend({ t: 'st', p: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)], y: r2(P.yaw), pi: r2(P.pitch), w: P.wi, f: (P.crouch ? 1 : 0) | (P.dead ? 2 : 0) });
    }
    return;
  }
  // hostitel
  NET.infoT -= dt; if (NET.infoT <= 0) { NET.infoT = 2; sendInfo(); }
  if (!NET.inMatch) return;
  NET.matchT += dt;
  for (const pl of NET.players.values()) {
    if (pl.id === NET.id) { if (P.dead && NET.gm !== 'coop' && pl.respT > 0) { pl.respT -= dt; if (pl.respT <= 0 && !NET.ended) spawnPlayer(pl, true); } continue; }
    if (pl.dead) { if (pl.respT > 0) { pl.respT -= dt; if (pl.respT <= 0 && !NET.ended) spawnPlayer(pl, true); } continue; }
    const cap = Math.min(pl.maxHp, D().regen + pl.regenBonus);
    if (G.time - pl.lastHurt > 5 && pl.hp < cap) pl.hp = Math.min(cap, pl.hp + D().regenRate * pl.regenMul * dt);
  }
  updateBots(dt);
  const me = NET.players.get(NET.id); if (me) { me.dead = P.dead; me.hp = P.hp; }
  if (NET.gm !== 'coop') {
    if (NET.matchT >= NET.timeLimit && !NET.ended) {
      const top = NET.gm === 'tdm' ? (NET.teamScore[0] === NET.teamScore[1] ? 'REMÍZA' : NET.teamScore[0] > NET.teamScore[1] ? 'VYHRÁLI ČERVENÍ' : 'VYHRÁLI MODŘÍ') : `VYHRÁL ${[...NET.players.values()].sort((a, b) => b.kills - a.kills)[0].name}`;
      endMatch('ČAS VYPRŠEL · ' + top);
    }
    NET.pickT -= dt;
    if (NET.pickT <= 0) {
      NET.pickT = 10;
      if (pickups.length < 10 && NET.spawns && NET.spawns.all.length) { const [x, z] = pick(NET.spawns.all); spawnPickup(pick(['health', 'health', 'ammo', 'ammo', 'armor', 'grenade']), x, z); }
    }
  } else if (NET.upPending) {
    NET.upT -= dt;
    if (!NET.upPending.size || NET.upT <= 0) { NET.upPending = null; G.interT = 6; }
  }
  NET.snapT -= dt; if (NET.snapT <= 0) { NET.snapT = 0.05; hostSnapshot(); }
  NET.boardT -= dt; if (NET.boardT <= 0) { NET.boardT = 1; NET.board = playerList(); bcast({ t: 'sb', b: NET.board, ts: NET.teamScore, tm: Math.max(0, Math.ceil(NET.timeLimit - NET.matchT)) }); NET.timeLeft = Math.max(0, Math.ceil(NET.timeLimit - NET.matchT)); }
}

/* ---------- UI: multiplayer menu, lobby, tabulka ---------- */
const LIMITS = [10, 20, 30, 50];
// Jediný malý náhledový renderer pro čtyři statické portréty.
function drawRoster() {
  const row=$('roster');
  if (!row.childElementCount) {
    for(const [id,title] of Object.entries(AVATARS)){
      const b=document.createElement('button'), c=document.createElement('canvas');
      b.type='button'; b.dataset.avatar=id; b.title=title;
      c.width=196;c.height=154;c.setAttribute('aria-hidden','true');
      b.append(c,document.createTextNode(title));
      b.onclick=()=>{
        if (NET.inMatch) return;
        settings.avatar=id; saveSettings();
        if (isHost()) {
          NET.players.get(NET.id).avatar=id;
          bcast({t:'pl',l:playerList()});renderLobby();
        } else if (isClient()) wsSend({t:'avatar',id});
        drawRoster();
      };
      row.append(b);
    }
  }
  for(const button of row.children) button.setAttribute('aria-pressed',String(button.dataset.avatar===settings.avatar));
  if(!CHAR.ready || row.dataset.ready) return;
  row.dataset.ready='1';
  const studio=new THREE.Scene(), lens=new THREE.PerspectiveCamera(36,196/154,0.05,10);
  const light=new THREE.DirectionalLight(0xffefd7,2.4);light.position.set(3,5,4);
  const rim=new THREE.DirectionalLight(0x65fff0,3.8);rim.position.set(-2,1,-2);
  studio.add(light,rim,new THREE.HemisphereLight(0xdaecff,0xa0a5bc,1.65));
  const photo=new THREE.WebGLRenderer({antialias:true,alpha:true});
  photo.setSize(196,154);
  for(const b of row.children) {
    const id=b.dataset.avatar, avatar=buildSoldier(1,suitColors[id],null,id);
    avatar.mixer.update(0.05); avatar.g.rotation.y=-0.3;
    studio.add(avatar.g);
    const y=HEAD_BOX[id==='Alien'?'Soldier':id][0][1]-0.29;
    lens.position.set(0,y,2.98);lens.lookAt(0,y,0);
    photo.render(studio,lens);
    b.firstChild.getContext('2d').drawImage(photo.domElement,0,0);
    studio.remove(avatar.g);
    avatar.mats.forEach(m=>m.dispose());
  }
  photo.dispose();
}
function showMpMain() {
  drawRoster();
  $('mpMain').classList.remove('hidden'); $('mpLobby').classList.add('hidden');
  $('mpName').value = NET.name;
  const nat = Native();
  $('mpHostNote').textContent = nat && nat.canHost ? `Hru uvidí ostatní ve stejné Wi-Fi/LAN (port ${NET.port}). Hostitel počítá celou hru – během zápasu nedávej aplikaci do pozadí.` : 'V prohlížeči nelze server spustit – zadej vpravo IP dedikovaného serveru (node electron/relay.js) a stiskni ZALOŽIT. Kartu hostitele nenechávej na pozadí.';
  syncMpBtns(); checkFw();
}
async function checkFw() {
  const nat = Native(), box = $('mpFw');
  if (!nat || !nat.fwCheck) { box.classList.add('hidden'); return; }
  try { const r = await nat.fwCheck(); box.classList.toggle('hidden', !r.need); } catch (e) { box.classList.add('hidden'); }
}
$('mpFwFix').onclick = async () => {
  const nat = Native(); if (!nat || !nat.fwFix) return;
  $('mpFwFix').disabled = true; $('mpFwFix').textContent = 'ČEKÁM NA HESLO…';
  try { await nat.fwFix(); } catch (e) { /* nic */ }
  $('mpFwFix').disabled = false; $('mpFwFix').textContent = 'POVOLIT VE FIREWALLU';
  await checkFw();
  if (!$('mpFw').classList.contains('hidden')) mpError('Porty se nepodařilo otevřít. Spusť v terminálu: sudo firewall-cmd --permanent --add-port=27777/tcp --add-port=27778/udp && sudo firewall-cmd --reload');
};
function syncMpBtns() {
  $('mpMode').textContent = 'Režim: ' + MODES[NET.gm];
  $('mpMap').textContent = 'Mapa: ' + MAPS[NET.map].name;
  $('mpLimit').textContent = NET.gm === 'coop' ? 'Obtížnost: ' + DIFFS[coopDiff()].name : 'Limit: ' + (NET.gm === 'tdm' ? NET.limit * 2 + ' zabití týmu' : NET.limit + ' zabití');
}
function renderHosts() {
  const box = $('mpList');
  if (!NET.hosts.length) { box.innerHTML = `<div class="note">${Native() ? 'Hledám hry v síti…' : 'Automatické hledání funguje v aplikaci pro PC a Android. Zadej IP ručně.'}</div>`; return; }
  box.innerHTML = '';
  for (const h of NET.hosts) {
    const d = document.createElement('div'); d.className = 'hostItem';
    d.innerHTML = `<b>${h.name || 'Hra'}</b> · ${h.mode || ''}<br><small>${h.map || ''} · ${h.players || 1}/${h.max || 8} · ${h.state || ''} · ${h.ip}</small>`;
    d.onclick = () => joinGame(h.ip, h.port);
    box.appendChild(d);
  }
}
function showLobby() {
  drawRoster();
  showOverlay('mp'); $('mpMain').classList.add('hidden'); $('mpLobby').classList.remove('hidden');
  renderLobby();
}
function renderLobby() {
  if (!isMP()) return;
  $('lobInfo').textContent = `${MODES[NET.gm]} · ${MAPS[NET.map] ? MAPS[NET.map].name : NET.map}` + (NET.gm === 'coop' ? '' : ` · do ${NET.gm === 'tdm' ? NET.limit * 2 : NET.limit} zabití`);
  $('lobIps').innerHTML = isHost() ? `Ostatní se připojí přes <b>Multiplayer → Připojit</b>, hra se jim zobrazí sama.<br>IP adresa pro ruční připojení: <b>${NET.ips.join(', ') || '?'}</b>` : '';
  const pl = [...NET.players.values()];
  $('lobPlayers').innerHTML = (NET.gm === 'tdm' ? [0, 1] : [null]).map((tm) => `<div class="lobTeam">${tm === null ? '' : `<h3 style="color:#${new THREE.Color(TEAMC[tm]).getHexString()}">${TEAMN[tm]}</h3>`}${pl.filter((p) => tm === null || p.team === tm).map((p) => `<div class="lobP" style="border-color:#${new THREE.Color(playerColor(p)).getHexString()}">${p.name}${p.id === NET.id ? ' (ty)' : ''}${p.id === 0 ? ' ★' : ''} · ${AVATARS[avatarId(p.avatar)]}</div>`).join('')}</div>`).join('');
  $('lobStart').classList.toggle('hidden', !isHost());
  $('lobTeam').classList.toggle('hidden', NET.gm !== 'tdm');
  $('lobBots').classList.toggle('hidden', !isHost());
  $('lobWait').textContent = isHost() ? `${pl.length}/8 hráčů` : `${pl.length}/8 hráčů · čeká se, až hostitel spustí hru`;
}
function renderBoard() {
  const b = (isHost() ? playerList() : NET.board).slice().sort((x, y) => y[5] - x[5]);
  const tl = NET.timeLeft != null ? `${Math.floor(NET.timeLeft / 60)}:${String(NET.timeLeft % 60).padStart(2, '0')}` : '';
  $('board').innerHTML = `<div class="bTitle">${MODES[NET.gm]} · ${MAPS[NET.map].name}${NET.gm !== 'coop' ? ' · ' + tl : ' · vlna ' + G.wave}</div>` +
    (NET.gm === 'tdm' ? `<div class="bTeams"><span style="color:#e86050">ČERVENÍ ${NET.teamScore[0]}</span> : <span style="color:#5a9af0">${NET.teamScore[1]} MODŘÍ</span></div>` : '') +
    `<table class="sbt"><tr><th>Hráč</th><th>Zabití</th><th>Smrti</th><th>Body</th></tr>${b.map((r) => `<tr class="${r[0] === NET.id ? 'me' : ''}"><td style="color:#${new THREE.Color(NET.gm === 'tdm' ? TEAMC[r[2]] : PCOL[r[0] % 8]).getHexString()}">${r[6] ? '☠ ' : ''}${r[1]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('')}</table>`;
}
function mpError(t) { $('mpErr').textContent = t; $('mpErr').classList.remove('hidden'); setTimeout(() => $('mpErr').classList.add('hidden'), 6000); }
{
  const nat = Native();
  if (nat && nat.onHosts) nat.onHosts((h) => { NET.hosts = h || []; if (!$('mp').classList.contains('hidden')) renderHosts(); });
  $('btnMP').onclick = () => { SFX.init(); showOverlay('mp'); showMpMain(); renderHosts(); };
  $('mpBack').onclick = () => showOverlay('menu');
  $('mpName').oninput = () => { NET.name = $('mpName').value.trim().slice(0, 16) || 'Hráč'; try { localStorage.setItem('mujdoom_name', NET.name); } catch (e) { /* nic */ } };
  $('mpMode').onclick = () => { const k = Object.keys(MODES); NET.gm = k[(k.indexOf(NET.gm) + 1) % k.length]; syncMpBtns(); };
  $('mpMap').onclick = () => { const k = Object.keys(MAPS); NET.map = k[(k.indexOf(NET.map) + 1) % k.length]; syncMpBtns(); };
  $('mpLimit').onclick = () => {
    if (NET.gm === 'coop') { settings.coopDifficulty = DIFF_ORDER[(DIFF_ORDER.indexOf(coopDiff()) + 1) % DIFF_ORDER.length]; saveSettings(); }
    else NET.limit = LIMITS[(LIMITS.indexOf(NET.limit) + 1) % LIMITS.length];
    syncMpBtns();
  };
  $('mpHost').onclick = () => hostGame();
  $('mpJoin').onclick = () => { const v = $('mpIp').value.trim(); if (!v) { mpError('Zadej IP adresu hostitele.'); return; } const [ip, port] = v.split(':'); joinGame(ip, port ? +port : NET.port); };
  $('lobStart').onclick = () => hostStartMatch();
  $('lobLeave').onclick = () => leaveMP();
  $('lobTeam').onclick = () => { if (isHost()) { const me = NET.players.get(NET.id); me.team = 1 - me.team; bcast({ t: 'pl', l: playerList() }); renderLobby(); } else wsSend({ t: 'team' }); };
  addEventListener('keydown', (e) => { if (e.code === 'Tab' && isMP() && NET.inMatch) { e.preventDefault(); renderBoard(); $('board').classList.remove('hidden'); } });
  addEventListener('keyup', (e) => { if (e.code === 'Tab') $('board').classList.add('hidden'); });
}


function menuPage(page){
  for(const id of ['rootMenu','soloMenu','optionsMenu'])$(id).classList.toggle('hidden',id!==page);
  $('bestNote').classList.toggle('hidden',page!=='soloMenu');
  $(page).scrollTop=0;
}
function soloLabel(){
  const rush=settings.solo==='rush';
  $('soloMode').textContent=rush?'NÁPOR':'INVAZE';
  $('modeText').textContent=rush?'Všechny zbraně od začátku. Dvakrát rychlejší příchod nepřátel.':'Přežij vlny a vybírej vylepšení. Každou pátou vlnu přijde Vládce.';
}
soloLabel();
$('soloMode').onclick=()=>{settings.solo=settings.solo==='rush'?'invasion':'rush';saveSettings();soloLabel();};
$('single').onclick=()=>menuPage('soloMenu');
$('preferences').onclick=()=>menuPage('optionsMenu');
document.querySelectorAll('.backRoot').forEach(b=>b.onclick=()=>menuPage('rootMenu'));
$('exitGame').onclick=()=>{
  const app=window.Capacitor?.Plugins?.App;
  if(app?.exitApp)return app.exitApp();
  window.close();
  $('exitGame').textContent='ZAVŘI KARTU HRY';
};
addEventListener('keydown',e=>{
  if(e.code!=='Escape'||e.repeat||G.state!=='menu')return;
  if(!$('menu').classList.contains('hidden'))menuPage('rootMenu');
  else if(!$('mp').classList.contains('hidden')&&!isMP())$('mpBack').click();
});
