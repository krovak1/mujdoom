
/* =====================================================================
   UFOUNI
   ===================================================================== */
const TYPES = {
  grey:   { name: 'Šedivec', hp: 90,  speed: 3.6, h: 1.75, rad: 0.45, scale: 1,    score: 100,  prefer: [16, 30], burst: 3, gap: 0.18, pause: [1.0, 1.8], bolt: { dmg: 8, speed: 30, size: 0.1, kind: 'bolt' }, acc: 0.7, eye: 1.55 },
  hunter: { name: 'Lovec',   hp: 70,  speed: 8.5, h: 0.95, rad: 0.6, scale: 1,    score: 120,  melee: 14, eye: 0.8 },
  drone:  { name: 'Dron',    hp: 55,  speed: 7,   h: 0.6, rad: 0.95, scale: 1,    score: 130,  burst: 2, gap: 0.1, pause: [0.8, 1.4], bolt: { dmg: 5, speed: 40, size: 0.08, kind: 'bolt' }, acc: 0.75, eye: 0, fly: true },
  brute:  { name: 'Kolos',   hp: 480, speed: 2.6, h: 2.7, rad: 0.95, scale: 1,    score: 400,  prefer: [12, 24], burst: 1, gap: 0.2, pause: [1.6, 2.4], bolt: { dmg: 0, speed: 22, size: 0.3, kind: 'heavy', splash: 22, splashR: 3.2 }, acc: 0.8, melee: 28, eye: 2.4 },
  boss:   { name: 'VLÁDCE',  hp: 3200, speed: 2.2, h: 2.7, rad: 1.0, scale: 1.75, score: 3000, prefer: [14, 26], acc: 0.85, melee: 35, eye: 2.4, boss: true },
};
const enemies = [];
let shootables = staticShootables.slice();
function rebuildShootables() {
  shootables = staticShootables.slice();
  for (const e of enemies) if (!e.dead && e.spawnT <= 0) shootables.push(...e.meshes);
  if (typeof NET !== 'undefined' && isMP()) shootables.push(...remoteMeshes());
}

/* ---------- modely ---------- */
const EG = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 16, 12),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
};
const alienEyeMat = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.05, metalness: 0.6, emissive: 0x0b3a22, emissiveIntensity: 1 });
const redEyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false });
const glowGreen = new THREE.MeshBasicMaterial({ color: 0x5dffb0, toneMapped: false });
const glowOrange = new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false });
const glowPurple = new THREE.MeshBasicMaterial({ color: 0xc070ff, toneMapped: false });
const alienTex = canvasTex(256, (g, s) => { // světlý mimozemský pancíř – panely, švy, škrábance
  g.fillStyle = '#c4c8d2'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) { const x = R() * s, y = R() * s, w = 20 + R() * 70, h = 14 + R() * 50; g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '40,44,60'},${0.04 + R() * 0.08})`; g.fillRect(x, y, w, h); }
  g.strokeStyle = 'rgba(20,22,34,.55)'; g.lineWidth = 2;
  for (let y = 0; y < s; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); for (let x = (y / 64) % 2 * 32; x < s; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } }
  g.fillStyle = 'rgba(20,22,34,.6)'; for (let y = 6; y < s; y += 64) for (let x = 6; x < s; x += 32) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; for (let i = 0; i < 60; i++) { const x = R() * s, y = R() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R() * 14 - 7, y + R() * 6 - 3); g.stroke(); }
}, 2, 2);
const HITMAT_E = new THREE.MeshBasicMaterial({ visible: false });
const alienMetal = new THREE.MeshStandardMaterial({ map: alienTex, color: 0x9a9ab0, roughness: 0.35, metalness: 0.8 });
function part(parent, geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m;
}
function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

function modelGrey(e) {
  const g = e.g, skin = new THREE.MeshStandardMaterial({ color: 0xa8b8a4, roughness: 0.5 }), suit = new THREE.MeshStandardMaterial({ map: alienTex, color: 0x6a7488, roughness: 0.4, metalness: 0.55, emissive: 0x00ffaa, emissiveIntensity: 0 });
  e.mats.push(skin, suit);
  e.legs = []; e.knees = []; e.arms = [];
  for (const s of [-1, 1]) {
    const hip = pivot(g, 0.1 * s, 0.85, 0);
    part(hip, EG.box, suit, 0, -0.22, 0, 0.1, 0.44, 0.11);
    const knee = pivot(hip, 0, -0.44, 0);
    part(knee, EG.box, suit, 0, -0.2, 0, 0.08, 0.42, 0.09);
    part(knee, EG.box, skin, 0, -0.42, 0.04, 0.09, 0.05, 0.18);
    e.legs.push(hip); e.knees.push(knee);
  }
  part(g, EG.box, suit, 0, 1.1, 0, 0.32, 0.52, 0.2);
  part(g, EG.box, glowGreen, 0, 1.16, 0.105, 0.04, 0.3, 0.01);
  part(g, EG.cyl, skin, 0, 1.42, 0, 0.04, 0.14, 0.04);
  const head = part(g, EG.sph, skin, 0, 1.58, 0, 0.2, 0.23, 0.21);
  const chin = part(g, EG.cone, skin, 0, 1.42, 0.03, 0.1, 0.16, 0.1, Math.PI);
  const eyes = [];
  for (const s of [-1, 1]) eyes.push(part(g, EG.sph, alienEyeMat, 0.075 * s, 1.57, 0.15, 0.065, 0.035, 0.03, 0, 0, s * 0.45));
  [head, chin, ...eyes].forEach((m) => (m.userData.head = true));
  for (const s of [-1, 1]) {
    const sh = pivot(g, 0.2 * s, 1.33, 0); sh.rotation.order = 'YXZ';
    part(sh, EG.box, suit, 0, -0.2, 0, 0.07, 0.4, 0.07);
    const el = pivot(sh, 0, -0.4, 0);
    part(el, EG.box, skin, 0, -0.18, 0, 0.06, 0.36, 0.06);
    part(el, EG.sph, skin, 0, -0.38, 0, 0.05, 0.06, 0.04);
    e.arms.push({ sh, el });
  }
  // pistole v pravé ruce
  e.arms[1].sh.rotation.set(-1.45, -0.15, 0); e.arms[1].el.rotation.x = -0.1;
  e.arms[0].sh.rotation.set(-0.2, 0.2, 0.15);
  const gun = pivot(e.arms[1].el, 0, -0.4, 0.02);
  part(gun, EG.box, alienMetal, 0, 0, 0.05, 0.05, 0.06, 0.2, Math.PI / 2);
  part(gun, EG.sph, glowGreen, 0, -0.12, 0.05, 0.03, 0.03, 0.03);
  e.muzzle = pivot(gun, 0, -0.14, 0.05);
}
function modelHunter(e) {
  const g = e.g, skin = new THREE.MeshStandardMaterial({ color: 0x8a5a84, roughness: 0.35, metalness: 0.15, emissive: 0xff2040, emissiveIntensity: 0 });
  const plate = new THREE.MeshStandardMaterial({ color: 0x4a3450, roughness: 0.25, metalness: 0.6, emissive: 0xff2040, emissiveIntensity: 0 });
  e.mats.push(skin, plate);
  const body = pivot(g, 0, 0.7, 0); e.body = body;
  part(body, EG.sph, skin, 0, 0, 0, 0.32, 0.26, 0.62);
  part(body, EG.sph, plate, 0, 0.12, -0.05, 0.26, 0.14, 0.5);
  for (let i = 0; i < 4; i++) part(body, EG.cone, plate, 0, 0.22, 0.25 - i * 0.18, 0.05, 0.22, 0.05, -0.4);
  const head = part(body, EG.sph, skin, 0, 0.05, 0.62, 0.2, 0.16, 0.24); head.userData.head = true;
  for (const s of [-1, 1]) {
    part(body, EG.cone, plate, 0.1 * s, -0.02, 0.85, 0.03, 0.18, 0.03, Math.PI / 2 + 0.3, 0, s * 0.3).userData.head = true;
    for (let k = 0; k < 2; k++) part(body, EG.sph, redEyeMat, 0.07 * s + k * 0.04 * s, 0.12, 0.8 - k * 0.04, 0.025, 0.025, 0.025).userData.head = true;
  }
  part(body, EG.cone, plate, 0, 0.05, -0.75, 0.08, 0.5, 0.08, -Math.PI / 2 - 0.3);
  e.legs = []; e.knees = [];
  for (const [sx, sz] of [[-1, 0.35], [1, 0.35], [-1, -0.35], [1, -0.35]]) {
    const hip = pivot(body, 0.28 * sx, -0.02, sz); hip.rotation.z = sx * -0.9;
    part(hip, EG.box, skin, 0, -0.22, 0, 0.07, 0.44, 0.07);
    const knee = pivot(hip, 0, -0.44, 0); knee.rotation.z = sx * 1.5;
    part(knee, EG.cone, plate, 0, -0.25, 0, 0.05, 0.5, 0.05, Math.PI);
    e.legs.push(hip); e.knees.push(knee);
  }
  e.muzzle = pivot(body, 0, 0, 0.8);
}
function modelDrone(e) {
  const s = buildSaucer(0.75); e.g.add(s);
  const shell = new THREE.MeshStandardMaterial({ color: 0x55556a, roughness: 0.3, metalness: 0.8, emissive: 0xffffff, emissiveIntensity: 0 });
  e.mats.push(shell);
  s.children[0].material = shell;
  part(e.g, EG.sph, glowGreen, 0, -0.18, 0.2, 0.09, 0.09, 0.09);
  part(e.g, EG.sph, redEyeMat, 0, 0.05, 0.62, 0.08, 0.05, 0.05).userData.head = true;
  s.children[1].userData.head = true; s.userData.under.userData.head = true; // kopule a spodní jádro = slabá místa
  e.saucer = s; e.muzzle = pivot(e.g, 0, -0.2, 0.35);
}
function modelBrute(e, boss) {
  const g = e.g;
  const skin = new THREE.MeshStandardMaterial({ color: boss ? 0x6e5a88 : 0x7d8a6a, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0 });
  const armor = new THREE.MeshStandardMaterial({ map: alienTex, color: boss ? 0x8a6aa8 : 0x8a8c98, roughness: 0.3, metalness: 0.75, emissive: 0xffffff, emissiveIntensity: 0 });
  const glow = boss ? glowPurple : glowOrange;
  e.mats.push(skin, armor);
  e.legs = []; e.knees = []; e.arms = [];
  for (const s of [-1, 1]) {
    const hip = pivot(g, 0.28 * s, 1.15, 0);
    part(hip, EG.box, skin, 0, -0.3, 0, 0.28, 0.62, 0.3);
    part(hip, EG.box, armor, 0, -0.3, 0.12, 0.3, 0.45, 0.12);
    const knee = pivot(hip, 0, -0.6, 0);
    part(knee, EG.box, armor, 0, -0.26, 0, 0.24, 0.55, 0.26);
    part(knee, EG.box, armor, 0, -0.55, 0.08, 0.28, 0.12, 0.45);
    e.legs.push(hip); e.knees.push(knee);
  }
  part(g, EG.box, skin, 0, 1.3, 0, 0.75, 0.4, 0.45);
  part(g, EG.box, armor, 0, 1.75, 0, 1.0, 0.75, 0.6);
  part(g, EG.box, armor, 0, 1.75, -0.38, 0.7, 0.6, 0.25);
  const core = part(g, EG.sph, glow, 0, 1.78, 0.31, 0.14, 0.14, 0.08); e.core = core;
  for (const s of [-1, 1]) part(g, EG.sph, armor, 0.62 * s, 2.08, 0, 0.3, 0.24, 0.32);
  const head = part(g, EG.sph, skin, 0, 2.3, 0.08, 0.2, 0.22, 0.22);
  const helm = part(g, EG.box, armor, 0, 2.35, 0.06, 0.34, 0.26, 0.36);
  const visor = part(g, EG.box, glow, 0, 2.34, 0.25, 0.26, 0.04, 0.01);
  [head, helm, visor].forEach((m) => (m.userData.head = true));
  core.userData.head = true; // svítící jádro na hrudi = slabé místo
  const hbx = part(g, EG.box, HITMAT_E, 0, 2.34, 0.2, 0.52, 0.5, 0.48); hbx.castShadow = false; hbx.userData.head = true; // hlava kryta rameny – férová zóna
  if (boss) for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.35; part(g, EG.cone, armor, Math.sin(a) * 0.18, 2.6, Math.cos(a) * 0.05 - 0.05, 0.05, 0.35, 0.05, -0.2, 0, -a).userData.head = true; }
  for (const s of [-1, 1]) {
    const sh = pivot(g, 0.68 * s, 1.95, 0); sh.rotation.order = 'YXZ';
    part(sh, EG.box, skin, 0, -0.3, 0, 0.22, 0.6, 0.22);
    const el = pivot(sh, 0, -0.6, 0);
    part(el, EG.box, armor, 0, -0.28, 0, 0.26, 0.58, 0.26);
    e.arms.push({ sh, el });
  }
  // kanón na pravé ruce (boss na obou)
  e.muzzles = [];
  for (const i of boss ? [0, 1] : [1]) {
    e.arms[i].sh.rotation.set(-1.3, i ? -0.15 : 0.15, 0);
    const cn = pivot(e.arms[i].el, 0, -0.55, 0);
    part(cn, EG.cyl, armor, 0, 0, 0, 0.16, 0.45, 0.16);
    part(cn, EG.sph, glow, 0, -0.24, 0, 0.11, 0.06, 0.11);
    e.muzzles.push(pivot(cn, 0, -0.3, 0));
  }
  if (!boss) e.arms[0].sh.rotation.set(-0.2, 0, 0.2);
  e.muzzle = e.muzzles[0];
}

/* ---------- vytvoření ---------- */
function createEnemy(type, x, z) {
  const T = TYPES[type];
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const e = {
    type, T, g, mats: [], meshes: [], hp: 0, maxHp: 0, dead: false, deadT: 0, remove: false,
    nextShot: G.time + rand(1.2, 2.5), burstLeft: 0, hasLos: false, losT: rand(0, 0.25), seenT: 0, phase: rand(0, 6),
    strafe: R() < 0.5 ? -1 : 1, strafeT: rand(1, 3), prefer: T.prefer ? rand(T.prefer[0], T.prefer[1]) : 0,
    detour: 0, detourT: 0, stuckT: 0, hitT: 0, knock: new V3(), vy: 0, air: false, leapCD: rand(1, 3), meleeCD: 0,
    spawnT: 0.8, flinchT: 0, flyH: rand(MAP.droneH[0], MAP.droneH[1]), orbit: rand(0, 6), orbitR: rand(13, 20), bossT: 4, bossPhase: 0, gibbed: false, r: T.rad * T.scale * (T.h > 2 ? 1.0 : 0.85),
  };
  if (type === 'grey') modelGrey(e);
  else if (type === 'hunter') modelHunter(e);
  else if (type === 'drone') modelDrone(e);
  else modelBrute(e, type === 'boss');
  const hpScale = 1 + (G.wave - 1) * 0.06;
  e.eid = NET.eidN++;
  e.hp = e.maxHp = T.hp * hpScale * D().hp * (isHost() ? 1 + 0.3 * (NET.players.size - 1) : 1) * (type === 'boss' ? 1 + Math.floor(G.wave / 5 - 1) * 0.35 : 1);
  g.scale.setScalar(0.01);
  g.position.set(x, H(x, z) + (T.fly ? e.flyH : 0), z);
  g.rotation.y = Math.atan2(P.pos.x - x, P.pos.z - z);
  scene.add(g);
  for (const l of e.legs || []) l.traverse((o) => { if (o.isMesh && !o.userData.head) o.userData.limb = true; });
  for (const a of e.arms || []) (a.sh || a).traverse((o) => { if (o.isMesh && !o.userData.head) o.userData.limb = true; });
  g.traverse((o) => { if (o.isMesh) { o.userData.enemy = e; e.meshes.push(o); } });
  enemies.push(e);
  return e;
}

/* ---------- průzkumné talíře, které výsadek přivážejí ---------- */
const scouts = [];
for (let i = 0; i < 3; i++) {
  const s = buildSaucer(3.5); s.position.set(rand(-200, 200), 70, rand(-200, 200)); scene.add(s);
  scouts.push({ s, task: null, idle: new V3(rand(-150, 150), rand(60, 80), rand(-150, 150)) });
}
const spawnQueue = [];
let REACH = null, REACH_KEY = '';
function spawnReach(x, z) { // jen místa, kam se dá z výchozího bodu mapy dojít (ne za skalami / zdmi)
  if (navDirty || REACH_KEY !== MAP.id + ':' + colliders.length) { REACH = reachableCells(); REACH_KEY = MAP.id + ':' + colliders.length; }
  const c = navCell(x, z); return c >= 0 && REACH[c] === 1;
}
function findSpawnSpot() {
  const tgs = netTargets(), base = tgs.length ? pick(tgs).pos : P.pos;
  const small = BOUND < 120;
  for (let k = 0; k < 120; k++) {
    const a = rand(0, Math.PI * 2), d = small ? rand(25, 90) : rand(40, 110);
    const x = base.x + Math.cos(a) * d, z = base.z + Math.sin(a) * d;
    if (spotFree(x, z, 1.6) && spawnReach(x, z) && tgs.every((t) => Math.hypot(t.pos.x - x, t.pos.z - z) > 20)) return [x, z];
  }
  for (let k = 0; k < 200; k++) { const x = rand(-BOUND + 4, BOUND - 4), z = rand(-BOUND + 4, BOUND - 4); if (spotFree(x, z, 1.6) && spawnReach(x, z) && Math.hypot(x - base.x, z - base.z) > 15) return [x, z]; }
  return [0, 0];
}
function requestSpawn(type) {
  const [x, z] = findSpawnSpot();
  const sc = scouts.find((s) => !s.task);
  if (sc && type !== 'boss') sc.task = { x, z, type, phase: 'fly', t: 0 };
  else spawnQueue.push({ x, z, type, t: type === 'boss' ? 2.5 : 1.8, beamed: false });
}
function doBeamSpawn(x, z, type, dur) {
  if (isHost()) bcast({ t: 'bm', x: r2(x), z: r2(z), k: type });
  beamAt(x, z, dur, type === 'boss' ? 0xc070ff : 0x2aff9a);
  const d = Math.hypot(x - P.pos.x, z - P.pos.z);
  SFX.beam(clamp(1.3 - d / 100, 0.15, 1.3), -Math.sin(relAngle(x, z)) * 0.7);
}
function updateSpawns(dt) {
  for (const sc of scouts) {
    const s = sc.s;
    s.rotation.y += dt * 1.5;
    if (!sc.task) {
      s.position.lerp(sc.idle, damp(0.3, dt));
      if (s.position.distanceTo(sc.idle) < 5) sc.idle.set(rand(-150, 150), rand(60, 85), rand(-150, 150));
      continue;
    }
    const t = sc.task, target = tmpA.set(t.x, H(t.x, t.z) + 26, t.z);
    if (t.phase === 'fly') {
      const d = s.position.distanceTo(target);
      s.position.addScaledVector(tmpB.subVectors(target, s.position).normalize(), Math.min(d, 90 * dt));
      s.rotation.z = Math.sin(G.time * 3) * 0.1;
      if (d < 1) { t.phase = 'beam'; t.t = 0; doBeamSpawn(t.x, t.z, t.type, 1.8); }
    } else if (t.phase === 'beam') {
      t.t += dt;
      if (t.t > 0.9 && !t.spawned) { t.spawned = true; createEnemy(t.type, t.x, t.z); }
      if (t.t > 1.9) { sc.task = null; sc.idle.set(rand(-150, 150), rand(70, 90), rand(-150, 150)); }
    }
  }
  for (let i = spawnQueue.length - 1; i >= 0; i--) {
    const q = spawnQueue[i];
    if (!q.beamed) { q.beamed = true; doBeamSpawn(q.x, q.z, q.type, q.t + 0.6); if (q.type === 'boss') { SFX.bossRoar(); showCenter('VLÁDCE PŘICHÁZÍ', 'zabij ho!', 3); } }
    q.t -= dt;
    if (q.t <= 0) { createEnemy(q.type, q.x, q.z); spawnQueue.splice(i, 1); }
  }
}

/* ---------- útoky ---------- */
function enemyBolt(e, from, spec, spreadMul = 1, aimAt) {
  const tg = e.tg || { pos: P.pos, vel: P.vel, eye: P.eye, crouch: P.crouch };
  const target = aimAt ? aimAt.clone() : new V3(tg.pos.x, tg.pos.y + tg.eye * 0.75, tg.pos.z);
  const spd = spec.speed * D().proj;
  const dist = from.distanceTo(target), t = dist / spd;
  target.x += tg.vel.x * t * 0.6; target.z += tg.vel.z * t * 0.6;
  const inacc = D().inacc * (1 - e.T.acc) * (0.5 + dist / 40) * spreadMul * (tg.crouch ? 1.2 : 1) * (Math.hypot(tg.vel.x, tg.vel.z) > 6 ? 1.3 : 1);
  target.add(tmpB.set(rand(-1, 1), rand(-0.6, 0.8), rand(-1, 1)).multiplyScalar(inacc * 1.6));
  const vel = target.sub(from).normalize().multiplyScalar(spd);
  const color = spec.kind === 'heavy' ? COL.fire : spec.kind === 'boss' ? COL.purple : COL.beam;
  spawnProjectile({ kind: spec.kind, owner: 'enemy', pos: from.clone(), vel: vel.clone(), dmg: spec.dmg, splash: spec.splash || 0, splashR: spec.splashR || 0, size: spec.size, color, from: e.g.position.clone(), life: 5 });
  emit(glowSys, from, tmpB.set(0, 0, 0), spec.size * 8, 0.1, 0.12, color);
  const d = from.distanceTo(camera.position);
  SFX.alienShot(clamp(1 - d / 140, 0.06, 1) * 0.6, -Math.sin(relAngle(from.x, from.z)) * 0.8, spec.kind !== 'bolt');
}
function enemyMeleeHit(e, dmg) {
  const tg = e.tg; if (!tg) return;
  applyDamage(tg.id, dmg, e.g.position.clone(), -1);
  if (tg.local) { P.vel.add(tmpA.set(P.pos.x - e.g.position.x, 0, P.pos.z - e.g.position.z).normalize().multiplyScalar(6)); P.vel.y += 2; }
}
function bossAttack(e, dist) {
  e.bossT -= 1;
  const phase = e.bossPhase++ % 4;
  const from = e.muzzles[phase % 2].getWorldPosition(new V3());
  if (phase === 0 || phase === 2) { // vějíř
    const tp = (e.tg || { pos: P.pos }).pos, base = tmpC.set(tp.x, tp.y + 1, tp.z);
    for (let i = -4; i <= 4; i++) {
      const dir = base.clone().sub(from); const ang = i * 0.09;
      const c = Math.cos(ang), s = Math.sin(ang); const x = dir.x * c - dir.z * s; dir.z = dir.x * s + dir.z * c; dir.x = x;
      enemyBolt(e, from, { dmg: 10, speed: 26, size: 0.18, kind: 'boss' }, 0.2, from.clone().add(dir));
    }
    return 2.2;
  }
  if (phase === 1) { // smršť
    for (let i = 0; i < 10; i++) setTimeout(() => { if (!e.dead && G.state === 'playing') enemyBolt(e, e.muzzles[i % 2].getWorldPosition(new V3()), { dmg: 7, speed: 34, size: 0.14, kind: 'boss' }, 0.8); }, i * 110);
    return 2.6;
  }
  // povolá lovce
  for (let i = 0; i < 2 + Math.floor(G.wave / 10); i++) requestSpawn('hunter');
  showCenter('', 'Vládce povolává posily!', 1.6);
  SFX.bossRoar();
  return 3;
}
function alertNoise() { for (const e of enemies) if (!e.dead && e.seenT === 0) e.seenT = G.time - 0.3; }


/* ---------- navigace: mřížka + flow field k hráči ---------- */
const NAV = { cell: 1, n: 0, half: 0, blocked: null, dist: null, queue: null, t: 0, pcell: -1 };
function buildNav() {
  navDirty = false;
  const cell = BOUND < 120 ? 1 : 2, n = Math.ceil((BOUND * 2) / cell) + 2;
  NAV.cell = cell; NAV.n = n; NAV.half = BOUND + cell;
  NAV.blocked = new Uint8Array(n * n); NAV.dist = new Int32Array(n * n); NAV.queue = new Int32Array(n * n);
  const r = 0.55;
  for (const c of colliders) {
    if (c.top - H(c.x, c.z) < 0.5) continue; // nízké věci se dají překročit
    if (c.bottom !== undefined && c.bottom - H(c.x, c.z) > 1.9) continue; // plošiny – dá se projít pod nimi
    const ex = (c.t === 'c' ? c.r : c.hw) + r, ez = (c.t === 'c' ? c.r : c.hd) + r;
    const i0 = Math.max(0, Math.floor((c.x - ex + NAV.half) / cell)), i1 = Math.min(n - 1, Math.floor((c.x + ex + NAV.half) / cell));
    const j0 = Math.max(0, Math.floor((c.z - ez + NAV.half) / cell)), j1 = Math.min(n - 1, Math.floor((c.z + ez + NAV.half) / cell));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = (i + 0.5) * cell - NAV.half, z = (j + 0.5) * cell - NAV.half;
      if (c.t === 'c') { if (Math.hypot(x - c.x, z - c.z) < c.r + r) NAV.blocked[i * n + j] = 1; }
      else if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) NAV.blocked[i * n + j] = 1;
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i + 0.5) * cell - NAV.half, z = (j + 0.5) * cell - NAV.half;
    if (Math.abs(x) > BOUND - 0.5 || Math.abs(z) > BOUND - 0.5) NAV.blocked[i * n + j] = 1;
  }
  NAV.pcell = -1; NAV.pkey = ''; NAV.t = 0;
}
const navCell = (x, z) => { const i = Math.floor((x + NAV.half) / NAV.cell), j = Math.floor((z + NAV.half) / NAV.cell); return i < 0 || j < 0 || i >= NAV.n || j >= NAV.n ? -1 : i * NAV.n + j; };
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function freeCellNear(c) {
  const n = NAV.n, B = NAV.blocked;
  if (c < 0) return -1; if (!B[c]) return c;
  const si = Math.floor(c / n), sj = c % n;
  for (let rr = 1; rr < 6; rr++) for (let di = -rr; di <= rr; di++) for (let dj = -rr; dj <= rr; dj++) { const i = si + di, j = sj + dj; if (i >= 0 && j >= 0 && i < n && j < n && !B[i * n + j]) return i * n + j; }
  return -1;
}
function updateFlow() { // BFS ze všech živých hráčů zároveň → každý ufoun jde k nejbližšímu
  const n = NAV.n, B = NAV.blocked, Dd = NAV.dist, Q = NAV.queue;
  const starts = [...new Set(netTargets().map((t) => freeCellNear(navCell(t.pos.x, t.pos.z))).filter((c) => c >= 0))];
  if (!starts.length) return;
  const key = starts.join(',');
  if (key === NAV.pkey) return;
  NAV.pkey = key;
  Dd.fill(-1);
  let qh = 0, qt = 0;
  for (const c of starts) { Dd[c] = 0; Q[qt++] = c; }
  while (qh < qt) {
    const c = Q[qh++], ci = (c / n) | 0, cj = c - ci * n, nd = Dd[c] + 1;
    for (let k = 0; k < 8; k++) {
      const i = ci + DIRS8[k][0], j = cj + DIRS8[k][1];
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const id = i * n + j;
      if (B[id] || Dd[id] >= 0) continue;
      if (k >= 4 && (B[ci * n + j] || B[i * n + cj])) continue;
      Dd[id] = nd; Q[qt++] = id;
    }
  }
}
function flowDir(x, z, out) {
  const n = NAV.n, c = navCell(x, z); if (c < 0) return null;
  const ci = (c / n) | 0, cj = c - ci * n;
  let best = NAV.dist[c] >= 0 && !NAV.blocked[c] ? NAV.dist[c] : 1e9, bi = -1, bj = -1;
  for (let k = 0; k < 8; k++) {
    const i = ci + DIRS8[k][0], j = cj + DIRS8[k][1];
    if (i < 0 || j < 0 || i >= n || j >= n) continue;
    const d = NAV.dist[i * n + j];
    if (d >= 0 && d < best) { best = d; bi = i; bj = j; }
  }
  if (bi < 0) return null;
  const tx = (bi + 0.5) * NAV.cell - NAV.half, tz = (bj + 0.5) * NAV.cell - NAV.half;
  out.set(tx - x, 0, tz - z); const l = out.length(); if (l < 1e-4) return null;
  return out.divideScalar(l);
}
const _flow = new V3();

/* ---------- AI ---------- */
function updateEnemies(dt) {
  const pe = new V3(), pd = new V3(), TG = netTargets();
  let bossAlive = null;
  if (navDirty) buildNav();
  NAV.t -= dt; if (NAV.t <= 0) { NAV.t = 0.35; updateFlow(); }
  for (const e of enemies) {
    const gp = e.g.position, T = e.T;
    if (e.dead) { updateDeath(e, dt); continue; }
    if (e.type === 'boss') bossAlive = e;
    // zhmotnění
    if (e.spawnT > 0) {
      e.spawnT -= dt;
      const k = 1 - Math.max(0, e.spawnT) / 0.8;
      e.g.scale.set(T.scale * (0.3 + 0.7 * k), T.scale * k, T.scale * (0.3 + 0.7 * k));
      if (e.spawnT <= 0) { e.g.scale.setScalar(T.scale); rebuildShootables(); SFX.screech(0.5, -Math.sin(relAngle(gp.x, gp.z)) * 0.7, e.type === 'brute' || e.type === 'boss' ? 0.5 : 1); }
      continue;
    }
    // cíl = nejbližší živý hráč
    let tg = null, bd = 1e9;
    for (const t of TG) { const d = (t.pos.x - gp.x) ** 2 + (t.pos.z - gp.z) ** 2; if (d < bd) { bd = d; tg = t; } }
    if (!tg) { e.hasLos = false; e.burstLeft = 0; animateWalk(e, 0, dt); continue; }
    if (e.tg && e.tg.id !== tg.id) e.losT = 0;
    e.tg = tg;
    pe.set(tg.pos.x, tg.pos.y + tg.eye, tg.pos.z);
    pd.set(tg.pos.x - gp.x, 0, tg.pos.z - gp.z);
    const dist = pd.length() || 1e-3; pd.divideScalar(dist);
    e.losT -= dt;
    if (e.losT <= 0) {
      e.losT = 0.2 + R() * 0.1;
      const had = e.hasLos;
      e.hasLos = dist < 170 && lineOfSight(tmpB.set(gp.x, gp.y + (T.fly ? 0 : T.eye * T.scale), gp.z), pe);
      if (e.hasLos && !had && e.seenT <= 0) e.seenT = G.time;
    }
    if (e.hitT > 0) { e.hitT -= dt; if (e.hitT <= 0) e.mats.forEach((m) => (m.emissiveIntensity = 0)); }
    if (e.flinchT > 0) e.flinchT -= dt;
    e.meleeCD -= dt;
    const ox = gp.x, oz = gp.z;

    if (T.fly) { updateDrone(e, dt, dist, pd); continue; }

    let mx = 0, mz = 0, spd = T.speed * (e.flinchT > 0 ? 0.3 : 1);
    if (e.type === 'hunter') {
      e.leapCD -= dt;
      const zig = e.hasLos ? Math.sin(G.time * 3 + e.phase) * 0.6 : 0;
      const fl = (!e.hasLos || e.stuckT > 0.2) && flowDir(gp.x, gp.z, _flow);
      const bx = fl ? fl.x : pd.x, bz = fl ? fl.z : pd.z;
      mx = bx - bz * zig; mz = bz + bx * zig;
      if (!e.air && e.leapCD <= 0 && dist > 4 && dist < 11 && e.hasLos) { e.air = true; e.vy = 6.5; e.leapCD = rand(2.5, 4); e.leapV = 15; SFX.screech(0.7, -Math.sin(relAngle(gp.x, gp.z)) * 0.7, 1.3); }
      if (e.air) spd = e.leapV;
      if (dist < 1.6 + T.rad && e.meleeCD <= 0 && Math.abs(tg.pos.y - gp.y) < 1.8) { e.meleeCD = 0.85 * D().pause; enemyMeleeHit(e, T.melee); }
      if (dist < 1.2) spd = 0;
    } else {
      if (!e.hasLos || dist > e.prefer) {
        const fl = (!e.hasLos || e.stuckT > 0.2) && flowDir(gp.x, gp.z, _flow);
        if (fl) { mx = fl.x; mz = fl.z; } else { mx = pd.x; mz = pd.z; }
      }
      else if (dist < e.prefer * 0.45) { mx = -pd.x; mz = -pd.z; }
      else {
        e.strafeT -= dt; if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(1, 2.6); }
        mx = -pd.z * e.strafe; mz = pd.x * e.strafe; spd *= 0.6;
      }
      if (e.burstLeft > 0) spd *= 0.35;
      if (T.melee && dist < 2.6 * T.scale && e.meleeCD <= 0) { e.meleeCD = 1.6; enemyMeleeHit(e, T.melee); shockRing(gp, 3, 0xffaa55); P.shake = Math.max(P.shake, 0.6); SFX.meleeHit(); }
    }
    if (e.detourT > 0) { e.detourT -= dt; const c = Math.cos(e.detour), s = Math.sin(e.detour), tx = mx * c - mz * s; mz = mx * s + mz * c; mx = tx; }
    gp.x += (mx * spd + e.knock.x) * dt; gp.z += (mz * spd + e.knock.z) * dt;
    e.knock.multiplyScalar(1 - damp(6, dt));
    collide(gp, e.r, gp.y);
    for (const o of enemies) {
      if (o === e || o.dead || o.T.fly) continue;
      const sx = gp.x - o.g.position.x, sz = gp.z - o.g.position.z, d2 = sx * sx + sz * sz, md = e.r + o.r + 0.2;
      if (d2 < md * md && d2 > 1e-6) { const d = Math.sqrt(d2), push = (md - d) * 0.5; gp.x += sx / d * push; gp.z += sz / d * push; }
    }
    const gy = H(gp.x, gp.z);
    if (e.air) { e.vy -= 20 * dt; gp.y += e.vy * dt; if (gp.y <= gy) { gp.y = gy; e.air = false; } }
    else gp.y = gy;
    const moved = Math.hypot(gp.x - ox, gp.z - oz);
    if ((mx || mz) && spd > 0 && moved < spd * dt * 0.3) { e.stuckT += dt; if (e.stuckT > 1.2) { e.detour = (R() < 0.5 ? -1 : 1) * rand(0.9, 1.6); e.detourT = rand(0.5, 1.0); e.stuckT = 0; } }
    else e.stuckT = Math.max(0, e.stuckT - dt);
    e.g.rotation.y = lerpAngle(e.g.rotation.y, Math.atan2(pd.x, pd.z), damp(e.type === 'hunter' ? 12 : 7, dt));
    animateWalk(e, moved / Math.max(dt, 1e-4), dt);

    // střelba
    if (e.type === 'boss') {
      if (e.hasLos || dist < 40) { e.bossT -= dt; if (e.bossT <= 0) e.bossT = (bossAttack(e, dist) + 1) * D().pause; }
    } else if (T.bolt && e.hasLos && dist < 95 && G.time - e.seenT > 0.6) {
      if (e.burstLeft <= 0 && G.time >= e.nextShot) e.burstLeft = T.burst;
      if (e.burstLeft > 0 && G.time >= e.nextShot) {
        enemyBolt(e, e.muzzle.getWorldPosition(new V3()), T.bolt);
        if (G.state === 'dead' && !isMP()) return;
        e.burstLeft--;
        e.nextShot = G.time + (e.burstLeft > 0 ? T.gap : rand(T.pause[0], T.pause[1]) * D().pause);
      }
    } else if (e.burstLeft > 0) { e.burstLeft = 0; e.nextShot = G.time + rand(0.5, 1); }
    if (e.core) { const k = 1 + Math.sin(G.time * 6) * 0.15; e.core.scale.set(0.14 * k, 0.14 * k, 0.08); }
  }
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].remove) enemies.splice(i, 1);
  G.boss = bossAlive;
}
function updateDrone(e, dt, dist, pd) {
  const gp = e.g.position;
  e.orbit += dt * 0.5;
  const tp = e.tg.pos;
  const tx = tp.x + Math.cos(e.orbit) * e.orbitR, tz = tp.z + Math.sin(e.orbit) * e.orbitR;
  const ty = Math.max(H(tx, tz), tp.y) + e.flyH + Math.sin(G.time * 2 + e.phase) * 0.6;
  tmpA.set(tx - gp.x, ty - gp.y, tz - gp.z);
  const d = tmpA.length();
  if (d > 0.1) gp.addScaledVector(tmpA.normalize(), Math.min(d, e.T.speed * dt * (e.flinchT > 0 ? 0.3 : 1)));
  gp.add(tmpB.copy(e.knock).multiplyScalar(dt)); e.knock.multiplyScalar(1 - damp(4, dt));
  gp.x = clamp(gp.x, -BOUND, BOUND); gp.z = clamp(gp.z, -BOUND, BOUND);
  e.g.rotation.y = lerpAngle(e.g.rotation.y, Math.atan2(pd.x, pd.z), damp(6, dt));
  e.g.rotation.z = Math.sin(G.time * 1.7 + e.phase) * 0.15;
  e.saucer.rotation.y += dt * 4;
  if (e.T.bolt && e.hasLos && dist < 80 && G.time - e.seenT > 0.5) {
    if (e.burstLeft <= 0 && G.time >= e.nextShot) e.burstLeft = e.T.burst;
    if (e.burstLeft > 0 && G.time >= e.nextShot) {
      enemyBolt(e, e.muzzle.getWorldPosition(new V3()), e.T.bolt);
      e.burstLeft--; e.nextShot = G.time + (e.burstLeft > 0 ? e.T.gap : rand(e.T.pause[0], e.T.pause[1]) * D().pause);
    }
  }
}
function animateWalk(e, sp, dt) {
  const amp = Math.min(sp / (e.type === 'hunter' ? 6 : 3), 1);
  e.phase += sp * dt * (e.type === 'hunter' ? 1.6 : e.type === 'grey' ? 2.6 : 1.5);
  if (e.type === 'hunter') {
    for (let i = 0; i < 4; i++) { const o = i === 0 || i === 3 ? 0 : Math.PI; e.legs[i].rotation.x = Math.sin(e.phase + o) * 0.7 * amp; }
    e.body.position.y = 0.7 + Math.abs(Math.sin(e.phase)) * 0.06 * amp;
    e.body.rotation.x = e.air ? -0.4 : 0;
    return;
  }
  for (let i = 0; i < 2; i++) {
    const o = i ? Math.PI : 0;
    e.legs[i].rotation.x = Math.sin(e.phase + o) * 0.55 * amp;
    e.knees[i].rotation.x = Math.max(0, Math.sin(e.phase + o + 1.6)) * 0.9 * amp;
  }
  if (e.type === 'grey') e.arms[0].sh.rotation.x = -0.2 + Math.sin(e.phase) * 0.4 * amp;
}

/* ---------- zásah a smrt ---------- */
function hurtEnemy(e, dmg, head, point, dir, o = {}) {
  if (e.dead) return false;
  if (isClient()) { // klient jen hlásí zásah hostiteli
    e.mats.forEach((m) => { if (m.emissive) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.6; } }); e.hitT = 0.07;
    burst(point, dir.clone().negate(), COL.blood, head ? 16 : 8, 3.5, 0.05, 9.8, 0.6);
    damageNumber(point, dmg, head);
    wsSend({ t: 'hit', k: 'e', i: e.eid, d: r2(dmg), h: head ? 1 : 0, p: [r2(point.x), r2(point.y), r2(point.z)] });
    SFX.hit(head);
    return false;
  }
  e.hp -= dmg;
  if (isHost()) bcast({ t: 'eh', i: e.eid, p: [r2(point.x), r2(point.y), r2(point.z)], h: head ? 1 : 0 }, o.by);
  e.mats.forEach((m) => { if (m.emissive) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.6; } }); e.hitT = 0.07;
  e.flinchT = Math.max(e.flinchT, e.type === 'boss' ? 0.05 : 0.15);
  if (e.seenT <= 0) e.seenT = G.time - 0.3;
  burst(point, dir.clone().negate(), COL.blood, head ? 16 : 8, 3.5, 0.05, 9.8, 0.6);
  emit(glowSys, point, tmpB.set(0, 0.5, 0), 0.4, 0.9, 0.35, COL.blood, { a: 0.6 });
  if (R() < 0.3) { const x = point.x + rand(-1, 1), z = point.z + rand(-1, 1); bloodDecals.put(tmpD.set(x, H(x, z), z), groundNormal(x, z), rand(0.5, 1.1)); }
  damageNumber(point, dmg, head);
  if (e.type !== 'boss' && e.type !== 'brute') e.knock.addScaledVector(tmpA.set(dir.x, 0, dir.z).normalize(), o.explosive ? 10 : 1.2);
  if (e.hp <= 0) {
    const gib = o.explosive || (o.shotgun && R() < 0.6) || e.hp < -e.maxHp * 0.6 || e.type === 'drone';
    killEnemy(e, head, gib, o.from || point, o.by);
    return true;
  }
  if (!o.explosive && !head) SFX.hit(false); else if (head) SFX.hit(true);
  return false;
}
function killEnemy(e, head, gib, from, by) {
  if (isHost()) bcast({ t: 'ek', i: e.eid, h: head ? 1 : 0, g: gib ? 1 : 0, f: [r2(from.x), r2(from.y), r2(from.z)] });
  enemyDeathFX(e, head, gib, from, by === undefined || by === NET.id);
  onKill(e, head, gib, by);
}
function enemyDeathFX(e, head, gib, from, mine = false) {
  e.dead = true; e.deadT = 0;
  e.mats.forEach((m) => { m.emissiveIntensity = 0; });
  rebuildShootables();
  const rel = relAngle(e.g.position.x, e.g.position.z), d = e.g.position.distanceTo(P.pos);
  SFX.alienDie(clamp(1.2 - d / 90, 0.15, 1), -Math.sin(rel) * 0.7, e.type === 'brute' || e.type === 'boss' ? 0.45 : e.type === 'hunter' ? 1.4 : 1);
  if (mine) SFX.kill(head);
  if (e.type === 'boss') { bossDeath(e); return; }
  if (e.type === 'drone') { e.droneFall = true; e.vy = 0; return; }
  if (gib) { e.gibbed = true; gibEnemy(e, from, 9); e.remove = true; scene.remove(e.g); }
}
function bossDeath(e) {
  if (!isMP()) G.slowmo = 2.2;
  const c = e.g.position.clone();
  for (let i = 0; i < 6; i++) setTimeout(() => explosionFX(c.clone().add(tmpA.set(rand(-2, 2), rand(1, 5), rand(-2, 2))), 4, i % 2 ? 'fire' : 'plasma'), i * 180);
  setTimeout(() => { if (!e.remove) { gibEnemy(e, c, 14); e.remove = true; scene.remove(e.g); SFX.explosion(1.3); } }, 1100);
}
function updateDeath(e, dt) {
  e.deadT += dt;
  const gp = e.g.position;
  if (e.droneFall) {
    e.vy -= 15 * dt; gp.y += e.vy * dt; e.g.rotation.x += dt * 4; e.g.rotation.z += dt * 7;
    if (R() < 0.5) emit(smokeSys, gp, tmpB.set(0, 1, 0), 0.4, 1.5, 1.2, COL.smoke, { a: 0.7, fade: 1 });
    if (gp.y <= H(gp.x, gp.z) + 0.3) {
      e.droneFall = false;
      if (!e.remote) explodeAt(gp.clone(), 3, 15, 'enemy', 'fire');
      gibEnemy(e, gp.clone().add(tmpA.set(0, -1, 0)), 6); e.remove = true; scene.remove(e.g);
    }
    return;
  }
  if (e.type === 'boss') return;
  const k = Math.min(e.deadT / 0.6, 1), ease = 1 - (1 - k) * (1 - k);
  if (e.type === 'hunter') { e.g.rotation.z = Math.PI * 0.9 * ease; gp.y = H(gp.x, gp.z) + 0.3 * ease; }
  else e.g.rotation.x = -Math.PI / 2 * 0.97 * ease;
  if (e.deadT > 6) gp.y -= dt * 0.5;
  if (e.deadT > 8.5) { scene.remove(e.g); e.mats.forEach((m) => m.dispose()); e.remove = true; }
}
