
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

/* ---------- vytvoření ---------- */
function createEnemy(type, x, z) {
  const T = TYPES[type];
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const e = {
    type, T, g, mats: [], meshes: [], hp: 0, maxHp: 0, dead: false, deadT: 0, remove: false,
    nextShot: G.time + rand(1.2, 2.5), burstLeft: 0, hasLos: false, losT: rand(0, 0.25), seenT: 0, phase: rand(0, 6),
    strafe: R() < 0.5 ? -1 : 1, strafeT: rand(1, 3), prefer: T.prefer ? rand(T.prefer[0], T.prefer[1]) : 0,
    detour: 0, detourT: 0, stuckT: 0, hitT: 0, knock: new V3(), vy: 0, air: false, leapCD: rand(1, 3), meleeCD: 0,
    spawnT: 0.8, flinchT: 0, flyH: rand(MAP.droneH[0], MAP.droneH[1]), orbit: rand(0, 6), orbitR: rand(13, 20), bossT: 4, bossPhase: 0, volley: 0, volleyT: 0, gibbed: false, r: T.rad * T.scale * (T.h > 2 ? 1.0 : 0.85),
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
  rigEnemy(e);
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
const outdoors = (x, z) => !MAP.upper || groundAt(x, z, 999) <= H(x, z) + 0.3; // paprsek nesmí skrz střechu
function findSpawnSpot() {
  const tgs = netTargets(), base = tgs.length ? pick(tgs).pos : P.pos;
  const small = BOUND < 120;
  for (let k = 0; k < 120; k++) {
    const a = rand(0, Math.PI * 2), d = small ? rand(25, 90) : rand(40, 110);
    const x = base.x + Math.cos(a) * d, z = base.z + Math.sin(a) * d;
    if (spotFree(x, z, 1.6) && outdoors(x, z) && spawnReach(x, z) && tgs.every((t) => Math.hypot(t.pos.x - x, t.pos.z - z) > 20)) return [x, z];
  }
  for (let k = 0; k < 200; k++) { const x = rand(-BOUND + 4, BOUND - 4), z = rand(-BOUND + 4, BOUND - 4); if (spotFree(x, z, 1.6) && outdoors(x, z) && spawnReach(x, z) && Math.hypot(x - base.x, z - base.z) > 15) return [x, z]; }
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
  SFX.alienShot(clamp(1 - d / 140, 0.06, 1) * 0.6, SFX.spatial(from), spec.kind !== 'bolt');
}
function canMelee(e, target) {
  const p = e.g.position;
  if (!e.hasLos || Math.abs(target.pos.y - p.y) > 1.8 * e.T.scale) return false;
  return lineOfSight(tmpA.set(p.x, p.y + Math.min(e.T.eye, 1.4), p.z),
    tmpB.set(target.pos.x, target.pos.y + target.eye * 0.7, target.pos.z));
}
function enemyMeleeHit(e, dmg) {
  const tg = e.tg; if (!tg) return;
  applyDamage(tg.id, dmg, e.g.position.clone(), -1);
  if (tg.local) { P.vel.add(tmpA.set(P.pos.x - e.g.position.x, 0, P.pos.z - e.g.position.z).normalize().multiplyScalar(6)); P.vel.y += 2; }
}
function bossAttack(e, dist) {
  const phase = e.bossPhase++ % 4;
  if (phase === 0 || phase === 2) { // vějíř
    const from = e.muzzles[phase === 2 ? 1 : 0].getWorldPosition(new V3());
    const tp = e.tg.pos, base = new V3(tp.x, tp.y + 1, tp.z);
    if (!lineOfSight(from, base)) { e.hasLos = false; e.losT = 0; return 0; }
    const spacing = dist < 12 ? 0.13 : 0.075;
    for (let i = -4; i <= 4; i++) {
      const dir = base.clone().sub(from); const ang = (i + (phase === 2 ? 0.5 * e.strafe : 0)) * spacing;
      const c = Math.cos(ang), s = Math.sin(ang); const x = dir.x * c - dir.z * s; dir.z = dir.x * s + dir.z * c; dir.x = x;
      enemyBolt(e, from, { dmg: 10, speed: 26, size: 0.18, kind: 'boss' }, 0.2, from.clone().add(dir));
    }
    return 2.2;
  }
  if (phase === 1) { // smršť
    e.volley = 10;
    e.volleyT = 0;
    return 2.6;
  }
  // povolá lovce
  for (let i = 0; i < 2 + Math.floor(G.wave / 10); i++) requestSpawn('hunter');
  showCenter('', 'Vládce povolává posily!', 1.6);
  SFX.bossRoar();
  return 3;
}
// Dávka běží v čase simulace. Pauza ji zastaví, ztráta cíle ji zruší.
function updateBossAttack(e, dt, dist) {
  if (!e.hasLos || !e.tg) { e.volley = 0; return; }
  e.bossT -= dt;
  if (e.bossT <= 0 && !e.volley) {
    e.bossT = (bossAttack(e, dist) + 1) * D().pause;
  }
  if (!e.volley) return;
  e.volleyT -= dt;
  if (e.volleyT > 0) return;
  const from = e.muzzles[e.volley % 2].getWorldPosition(new V3());
  const target = e.tg;
  if (!lineOfSight(from, tmpA.set(target.pos.x, target.pos.y + target.eye, target.pos.z))) {
    e.volley = 0;
    return;
  }
  enemyBolt(e, from, { dmg: 7, speed: 34, size: 0.14, kind: 'boss' }, 0.8);
  e.volley--;
  e.volleyT += e.hp < e.maxHp * 0.5 ? 0.09 : 0.11;
}

function alertNoise() { for (const e of enemies) if (!e.dead && e.seenT === 0) e.seenT = G.time - 0.3; }


/* ---------- navigace: mřížka + flow field k hráči ---------- */
const NAV = { cell: 1, n: 0, base: 0, up: null, link: null, path: null, half: 0, blocked: null, dist: null, queue: null, t: 0, pcell: -1 };
function buildNav() {
  navDirty = false;
  // Patro (MAP.upper) leží v poli za okrajem mapy: řádky od NAV.base výš. S přízemím ho spojuje NAV.link na schodech.
  const U = MAP.upper, cell = U ? 0.5 : BOUND < 120 ? 1 : 2, base = Math.ceil((BOUND * 2) / cell) + 2, n = base + (U ? Math.ceil((U.x1 - U.x0) / cell) + 2 : 0);
  NAV.cell = cell; NAV.n = n; NAV.half = BOUND + cell; NAV.base = base; NAV.up = U || null;
  NAV.link = U ? new Int32Array(n * n).fill(-1) : null; NAV.path = U ? new Map() : null;
  NAV.height = new Float32Array(n * n);
  NAV.blocked = new Uint8Array(n * n); NAV.dist = new Int32Array(n * n); NAV.queue = new Int32Array(n * n);
  const r = U ? 0.3 : 0.55;
  for (const c of colliders) {
    if (U && c.kind === 'stairs') continue; // po schodech vede vlastní cesta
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
    NAV.height[i * n + j] = H(x, z);
    if (Math.abs(x) > BOUND - 0.5 || Math.abs(z) > BOUND - 0.5) NAV.blocked[i * n + j] = 1;
  }
  if (U) buildUpperNav(U);
  NAV.pcell = -1; NAV.pkey = ''; NAV.t = 0;
}
function buildUpperNav(U) {
  const { n, cell, half, base, blocked, height, link, path } = NAV, r = 0.3;
  const inHole = (x, z) => x > U.hole[0] && x < U.hole[1] && z > U.hole[2] && z < U.hole[3];
  for (let i = base; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j, x = navX(k), z = navZ(k);
    height[k] = U.y; blocked[k] = 1;
    if (x < U.x0 || x > U.x1 || z < U.z0 || z > U.z1 || inHole(x, z) || groundAt(x, z, U.y + 0.1) < U.y - 0.1) continue;
    blocked[k] = colliders.some((c) => c.top > U.y + 0.5 && (c.bottom === undefined || c.bottom < U.y + 1.6) && touchesFootprint(c, x, z, r)) ? 1 : 0;
  }
  // Průchod dveřmi: buňky se odblokují a cíl kroku leží přesně v ose dveří.
  for (const [dx, dz, ux, uz, w, y] of ZAHRADA.dvere) {
    if (w < 0.5) continue;
    for (let t = -0.75; t <= 0.76; t += 0.125) {
      const x = dx - uz * t, z = dz + ux * t, k = navCell(x, z, y); if (k < 0) continue;
      blocked[k] = 0; if (Math.abs(t) < 0.45) path.set(k, [x, z]);
    }
  }
  // Schody: cesta středem ramen, výška podle stupňů.
  let y = 0, prev = -1;
  for (let i = 1; i < U.stairs.length; i++) {
    const [ax, az] = U.stairs[i - 1], [bx, bz] = U.stairs[i], m = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
    for (let s = 0; s <= m; s++) {
      const x = ax + (bx - ax) * s / m, z = az + (bz - az) * s / m, k = navCell(x, z, 0);
      y = Math.max(y, groundAt(x, z, y + 0.1));
      if (k !== prev) { blocked[k] = 0; path.set(k, [x, z]); height[k] = y; prev = k; }
    }
  }
  const top = navCell(U.top[0], U.top[1], U.y); blocked[top] = 0; link[prev] = top; link[top] = prev;
}
const navX = (c) => { const i = Math.floor(c / NAV.n); return NAV.up && i >= NAV.base ? NAV.up.x0 + (i - NAV.base + 0.5) * NAV.cell : (i + 0.5) * NAV.cell - NAV.half; };
const navZ = (c) => (c % NAV.n + 0.5) * NAV.cell - NAV.half;
// Sousední buňka ve směru k (0–7), k = 8 je spojka mezi přízemím a patrem.
function navNext(c, k) {
  if (k === 8) return NAV.link ? NAV.link[c] : -1;
  const n = NAV.n, i = (c / n | 0) + DIRS8[k][0], j = c % n + DIRS8[k][1];
  if (i < 0 || j < 0 || i >= n || j >= n) return -1;
  const id = i * n + j;
  return navStep(c, id) ? id : -1;
}
function navAim(c, next, x, z, out) { // směr ke středu buňky, ve dveřích a na schodech k jejich ose
  const p = NAV.path?.get(next);
  out.set((p ? p[0] : navX(next)) - x, 0, (p ? p[1] : navZ(next)) - z);
  const l = out.length(); if (l < 1e-4) return null;
  return out.divideScalar(l);
}
const navCell = (x, z, y = 0) => {
  const U = NAV.up;
  if (U && y > U.y - 0.6 && x > U.x0 && x < U.x1 && z > U.z0 && z < U.z1 && !(x > U.hole[0] && x < U.hole[1] && z > U.hole[2] && z < U.hole[3]))
    return (NAV.base + Math.floor((x - U.x0) / NAV.cell)) * NAV.n + Math.floor((z + NAV.half) / NAV.cell);
  const i = Math.floor((x + NAV.half) / NAV.cell), j = Math.floor((z + NAV.half) / NAV.cell); return i < 0 || j < 0 || i >= NAV.base || j >= NAV.n ? -1 : i * NAV.n + j; };
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function freeCellNear(c) {
  const n = NAV.n, B = NAV.blocked;
  if (c < 0) return -1; if (!B[c]) return c;
  const si = Math.floor(c / n), sj = c % n;
  for (let rr = 1; rr < 6; rr++) for (let di = -rr; di <= rr; di++) for (let dj = -rr; dj <= rr; dj++) { const i = si + di, j = sj + dj; if (i >= 0 && j >= 0 && i < n && j < n && !B[i * n + j] && (i >= NAV.base) === (si >= NAV.base)) return i * n + j; }
  return -1;
}
// Stejná pravidla při hledání cesty i při provádění kroku.
function navStep(c, next) {
  const { n, blocked, height, cell } = NAV;
  if (blocked[next]) return false;
  const stairs = NAV.path && NAV.path.has(c) && NAV.path.has(next);
  if (Math.abs(height[c] - height[next]) > (stairs ? 0.75 : 0.8 * cell)) return false;
  if (stairs) return true;
  const dz = next % n - c % n;
  if (!dz || next - c === dz) return true;
  return !blocked[c + dz] && !blocked[next - dz];
}
function updateFlow() { // BFS ze všech živých hráčů zároveň → každý ufoun jde k nejbližšímu
  const n = NAV.n, Dd = NAV.dist, Q = NAV.queue;
  const starts = [...new Set(netTargets().map((t) => freeCellNear(navCell(t.pos.x, t.pos.z, t.pos.y))).filter((c) => c >= 0))];
  if (!starts.length) { NAV.pkey = ''; Dd.fill(-1); return; }
  const key = starts.join(',');
  if (key === NAV.pkey) return;
  NAV.pkey = key;
  Dd.fill(-1);
  let qh = 0, qt = 0;
  for (const c of starts) { Dd[c] = 0; Q[qt++] = c; }
  while (qh < qt) {
    const c = Q[qh++], nd = Dd[c] + 1;
    for (let k = 0; k < 9; k++) {
      const id = navNext(c, k);
      if (id < 0 || Dd[id] >= 0) continue;
      Dd[id] = nd; Q[qt++] = id;
    }
  }
}
function flowDir(x, z, out, y = 0) {
  const c = navCell(x, z, y); if (c < 0) return null;
  let best = NAV.dist[c] >= 0 && !NAV.blocked[c] ? NAV.dist[c] : 1e9, next = -1;
  for (let k = 0; k < 9; k++) {
    const id = navNext(c, k); if (id < 0) continue;
    const d = NAV.dist[id];
    if (d >= 0 && d < best) { best = d; next = id; }
  }
  return next < 0 ? null : navAim(c, next, x, z, out);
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
      if (e.spawnT <= 0) { e.g.scale.setScalar(T.scale); rebuildShootables(); SFX.screech(0.5, SFX.spatial(gp), e.type === 'brute' || e.type === 'boss' ? 0.5 : 1); }
      continue;
    }
    // Drž viditelný cíl, dokud není jiný hráč výrazně blíž.
    let tg = null, nearest = null, best = Infinity;
    for (const t of TG) {
      if (e.tg?.id === t.id) tg = t;
      const d = t.pos.distanceToSquared(gp);
      if (d < best) { best = d; nearest = t; }
    }
    if (!nearest) {
      e.tg = null; e.hasLos = false; e.burstLeft = e.volley = 0;
      animateEnemy(e, 0, dt); continue;
    }
    e.losT -= dt;
    if (!tg || e.losT <= 0) {
      e.losT = 0.2 + R() * 0.1;
      const eye = tmpB.set(gp.x, gp.y + (T.fly ? 0 : T.eye * T.scale), gp.z);
      const visible = t => t.pos.distanceToSquared(gp) < 170 * 170 &&
        lineOfSight(eye, pe.set(t.pos.x, t.pos.y + t.eye, t.pos.z));
      const previous = tg;
      if (!tg || !e.hasLos || best < tg.pos.distanceToSquared(gp) * 0.64) tg = nearest;
      let seen = visible(tg);
      if (!seen && TG.length > 1) {
        // Nanejvýš jeden další paprsek. Ostatní hráče zkoušej postupně.
        e.probe = ((e.probe ?? -1) + 1) % TG.length;
        if (TG[e.probe] === tg) e.probe = (e.probe + 1) % TG.length;
        const other = previous && previous !== tg && e.hasLos ? previous : TG[e.probe];
        if (visible(other)) { tg = other; seen = true; }
      }
      if (e.tg?.id !== tg.id || !seen) e.volley = e.burstLeft = 0;
      e.hasLos = seen;
      if (seen && e.seenT <= 0) e.seenT = G.time;
    }
    e.tg = tg;
    pd.set(tg.pos.x - gp.x, 0, tg.pos.z - gp.z);
    const dist = pd.length() || 1e-3; pd.divideScalar(dist);
    if (e.flinchT > 0) e.flinchT -= dt;
    e.meleeCD -= dt;
    const ox = gp.x, oz = gp.z;

    if (T.fly) { updateDrone(e, dt, dist, pd); continue; }

    let mx = 0, mz = 0, spd = T.speed * (e.flinchT > 0 ? 0.3 : 1);
    if (e.type === 'hunter') {
      e.leapCD -= dt;
      const zig = e.hasLos ? Math.sin(G.time * 3 + e.phase) * 0.6 : 0;
      const fl = (!e.hasLos || e.stuckT > 0.2) && flowDir(gp.x, gp.z, _flow, gp.y);
      const bx = fl ? fl.x : pd.x, bz = fl ? fl.z : pd.z;
      mx = bx - bz * zig; mz = bz + bx * zig;
      if (!e.air && e.leapCD <= 0 && dist > 4 && dist < 11 && e.hasLos) { e.air = true; e.vy = 6.5; e.leapCD = rand(2.5, 4); e.leapV = 15; SFX.screech(0.7, SFX.spatial(gp), 1.3); }
      if (e.air) spd = e.leapV;
      if (dist < 1.6 + T.rad && e.meleeCD <= 0 && Math.abs(tg.pos.y - gp.y) < 1.8 && canMelee(e, tg)) { e.meleeCD = 0.85 * D().pause; enemyMeleeHit(e, T.melee); }
      if (e.hasLos && dist < 1.2) spd = 0;
    } else {
      if (!e.hasLos || dist > e.prefer) {
        const fl = (!e.hasLos || e.stuckT > 0.2) && flowDir(gp.x, gp.z, _flow, gp.y);
        if (fl) { mx = fl.x; mz = fl.z; } else { mx = pd.x; mz = pd.z; }
      }
      else if (dist < e.prefer * 0.45) { mx = -pd.x; mz = -pd.z; }
      else {
        e.strafeT -= dt; if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(1, 2.6); }
        // Změň stranu ještě před nárazem do překážky.
        const cell = navCell(gp.x, gp.z, gp.y);
        const sideOpen = side => {
          const next = navCell(gp.x - pd.z * side * NAV.cell, gp.z + pd.x * side * NAV.cell, gp.y);
          return cell >= 0 && next >= 0 && navStep(cell, next);
        };
        if (!sideOpen(e.strafe)) {
          if (sideOpen(-e.strafe)) { e.strafe *= -1; e.strafeT = 1.2; }
          else spd = 0;
        }
        mx = -pd.z * e.strafe; mz = pd.x * e.strafe; spd *= 0.6;
      }
      if (e.burstLeft > 0) spd *= 0.35;
      if (T.melee && dist < 2.6 * T.scale && e.meleeCD <= 0 && canMelee(e, tg)) { e.meleeCD = 1.6; enemyMeleeHit(e, T.melee); shockRing(gp, 3, 0xffaa55); P.shake = Math.max(P.shake, 0.6); SFX.meleeHit(); }
    }
    if (e.detourT > 0) { e.detourT -= dt; const c = Math.cos(e.detour), s = Math.sin(e.detour), tx = mx * c - mz * s; mz = mx * s + mz * c; mx = tx; }
    gp.x += (mx * spd + e.knock.x) * dt; gp.z += (mz * spd + e.knock.z) * dt;
    e.knock.multiplyScalar(1 - damp(6, dt));
    // V domě se menší ufouni protáhnou dveřmi, Kolos a Vládce zůstanou venku.
    collide(gp, NAV.up && e.T.h < 2 ? Math.min(e.r, 0.3) : e.r, gp.y);
    for (const o of enemies) {
      if (o === e || o.dead || o.T.fly) continue;
      const sx = gp.x - o.g.position.x, sz = gp.z - o.g.position.z, d2 = sx * sx + sz * sz, md = e.r + o.r + 0.2;
      if (d2 < md * md && d2 > 1e-6) { const d = Math.sqrt(d2), push = (md - d) * 0.5; gp.x += sx / d * push; gp.z += sz / d * push; }
    }
    const gy = NAV.up ? groundAt(gp.x, gp.z, gp.y + 0.06) : H(gp.x, gp.z);
    if (e.air) { e.vy -= 20 * dt; gp.y += e.vy * dt; if (gp.y <= gy) { gp.y = gy; e.air = false; } }
    else gp.y = gy;
    const moved = Math.hypot(gp.x - ox, gp.z - oz);
    if ((mx || mz) && spd > 0 && moved < spd * dt * 0.3) { e.stuckT += dt; if (e.stuckT > 1.2) { e.detour = (R() < 0.5 ? -1 : 1) * rand(0.9, 1.6); e.detourT = rand(0.5, 1.0); e.stuckT = 0; } }
    else e.stuckT = Math.max(0, e.stuckT - dt);
    e.g.rotation.y = lerpAngle(e.g.rotation.y, Math.atan2(pd.x, pd.z), damp(e.type === 'hunter' ? 12 : 7, dt));
    animateEnemy(e, moved / Math.max(dt, 1e-4), dt);

    // střelba
    if (e.type === 'boss') {
      updateBossAttack(e, dt, dist);
    } else if (T.bolt && e.hasLos && dist < 95 && G.time - e.seenT > 0.6) {
      if (e.burstLeft <= 0 && G.time >= e.nextShot) e.burstLeft = T.burst;
      if (e.burstLeft > 0 && G.time >= e.nextShot) {
        enemyBolt(e, e.muzzle.getWorldPosition(new V3()), T.bolt);
        if (G.state === 'dead' && !isMP()) return;
        e.burstLeft--;
        e.nextShot = G.time + (e.burstLeft > 0 ? T.gap : rand(T.pause[0], T.pause[1]) * D().pause);
      }
    } else if (e.burstLeft > 0) { e.burstLeft = 0; e.nextShot = G.time + rand(0.5, 1); }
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
  animateEnemy(e, 0, dt);
  if (e.T.bolt && e.hasLos && dist < 80 && G.time - e.seenT > 0.5) {
    if (e.burstLeft <= 0 && G.time >= e.nextShot) e.burstLeft = e.T.burst;
    if (e.burstLeft > 0 && G.time >= e.nextShot) {
      enemyBolt(e, e.muzzle.getWorldPosition(new V3()), e.T.bolt);
      e.burstLeft--; e.nextShot = G.time + (e.burstLeft > 0 ? e.T.gap : rand(e.T.pause[0], e.T.pause[1]) * D().pause);
    }
  }
}
// Bod zásahu je dostupný i vzdáleným hráčům. Převod do os protivníka
// nepoužívá inverzi matice během zhmotnění (měřítko může být nulové).
function enemyImpact(e, point, head) {
  const dx = point.x - e.g.position.x, dz = point.z - e.g.position.z;
  const yaw = e.g.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
  const k = (head ? 0.26 : 0.16) * (e.type === 'boss' ? 0.4 : e.type === 'brute' ? 0.65 : 1);
  const radius = Math.max(0.1, e.r);
  e.roll = k * clamp((dx * c - dz * s) / radius, -1, 1);
  e.pitch = -k * clamp((dx * s + dz * c) / radius, -1, 1);
  e.impactT = 0.24;
  e.hitT = 0.09;
  for (const m of e.mats) {
    m.emissive.setHex(head ? 0xffb568 : 0xffffff);
    m.emissiveIntensity = head ? 0.95 : 0.6;
  }
}

function animateEnemy(e, sp, dt) {
  e.motionTime += dt;
  if (e.hitT > 0) {
    const remain = Math.max(0, e.hitT - dt);
    for (const m of e.mats) m.emissiveIntensity *= remain / e.hitT;
    e.hitT = remain;
  }
  e.impactT = Math.max(0, e.impactT - dt);
  const t = e.impactT / 0.24;
  const kick = t * t * Math.min(1, (1 - t) * 7);
  const pose = e.pose, breath = Math.sin(e.motionTime * 2.8);
  pose.rotation.x = e.pitch * kick;
  pose.rotation.z = e.roll * kick;
  if (e.T.fly) {
    pose.rotation.z += Math.sin(e.motionTime * 1.7) * 0.15;
    e.saucer.rotation.y += dt * 4;
    return;
  }
  const amp = Math.min(sp / (e.type === 'hunter' ? 6 : 3), 1);
  const priorStep = Math.floor(e.phase / Math.PI);
  e.phase += sp * dt * (e.type === 'hunter' ? 1.6 : e.type === 'grey' ? 2.6 : 1.5);
  if (Math.floor(e.phase / Math.PI) !== priorStep && !e.air && !e.dead && !(e.spawnT>0) && sp<22 &&
      (!e.remote || e.g.position.y <= H(e.g.position.x,e.g.position.z)+0.12)) {
    SFX.nearbyStep(e.g.position, e.type==='brute' || e.type==='boss');
  }
  const step = Math.sin(e.phase) * amp;
  if (e.type === 'hunter') {
    const airborne = e.remote ? e.g.position.y > H(e.g.position.x, e.g.position.z) + 0.12 : e.air;
    for (let i = 0; i < 4; i++) {
      const stride = i === 0 || i === 3 ? step : -step;
      e.legs[i].rotation.x = airborne ? (i < 2 ? -0.7 : 0.7) : stride * 0.7;
      e.knees[i].rotation.x = airborne ? 0.45 : Math.max(0, stride) * 0.32;
    }
    pose.position.y = 0.7 + Math.abs(step) * 0.06 + breath * 0.012;
    pose.rotation.x += airborne ? -0.4 : 0;
    e.tail.rotation.z = Math.sin(e.motionTime * 4) * 0.22 + step * 0.25;
    return;
  }
  pose.rotation.x += breath * 0.018 + amp * 0.045;
  pose.rotation.z += step * 0.035;
  pose.rotation.y = -step * 0.075;
  for (let i = 0; i < 2; i++) {
    e.legs[i].rotation.x = (i ? -step : step) * 0.55;
    e.knees[i].rotation.x = Math.max(0, Math.sin(e.phase + (i ? Math.PI : 0) + 1.6)) * 0.9 * amp;
  }
  if (e.type !== 'boss') e.arms[0].sh.rotation.x = -0.2 - step * 0.07;
  if (e.core) {
    const pulse = 1 + Math.sin(e.motionTime * 6) * 0.15;
    e.core.scale.set(e.coreS[0] * pulse, e.coreS[1] * pulse, e.coreS[2]);
  }
}

/* ---------- zásah a smrt ---------- */
function hurtEnemy(e, dmg, head, point, dir, o = {}) {
  if (e.dead) return false;
  if (isClient()) { // klient jen hlásí zásah hostiteli
    enemyImpact(e, point, head);
    burst(point, dir.clone().negate(), COL.blood, head ? 16 : 8, 3.5, 0.05, 9.8, 0.6);
    damageNumber(point, dmg, head);
    wsSend({ t: 'hit', k: 'e', i: e.eid, d: r2(dmg), h: head ? 1 : 0, p: [r2(point.x), r2(point.y), r2(point.z)] });
    SFX.hit(head);
    return false;
  }
  e.hp -= dmg;
  if (isHost()) bcast({ t: 'eh', i: e.eid, p: [r2(point.x), r2(point.y), r2(point.z)], h: head ? 1 : 0 }, o.by);
  enemyImpact(e, point, head);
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
  const d = e.g.position.distanceTo(P.pos);
  SFX.alienDie(clamp(1.2 - d / 90, 0.15, 1), SFX.spatial(e.g.position), e.type === 'brute' || e.type === 'boss' ? 0.45 : e.type === 'hunter' ? 1.4 : 1);
  if (mine) SFX.kill(head);
  if (e.type === 'boss') { bossDeath(e); return; }
  if (e.type === 'drone') { e.droneFall = true; e.vy = 0; return; }
  if (gib) { e.gibbed = true; gibEnemy(e, from, 9); e.remove = true; scene.remove(e.g); }
}
function bossDeath(e) {
  if (!isMP()) G.slowmo = 2.2;
  const c = e.g.position.clone();
  for (let i = 0; i < 6; i++) setTimeout(() => explosionFX(c.clone().add(tmpA.set(rand(-2, 2), rand(1, 5), rand(-2, 2))), 4, i % 2 ? 'fire' : 'plasma'), i * 180);
  setTimeout(() => { if (!e.remove) { gibEnemy(e, c, 14); e.remove = true; scene.remove(e.g); SFX.explosion(1.3, SFX.spatial(c)); } }, 1100);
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
