
/* =====================================================================
   MAPA 3: ZÁKLADNA V KAŇONU (západ slunce) — letecký úder
   ===================================================================== */
function Hbase(x, z) {
  let h = Math.sin(x * 0.07) * Math.cos(z * 0.06) * 0.15 + Math.sin(x * 0.21 + z * 0.13) * 0.05;
  const c = Math.hypot(x / 24, z / 19);
  if (c < 1.4) { const k = Math.min(1, (1.4 - c) / 0.6); h -= 1.9 * k * k * (3 - 2 * k); }    // sníženina uprostřed
  const r = Math.max(Math.abs(x) / 58, Math.abs(z) / 76);
  if (r > 1) h += Math.min(40, (r - 1) * 90) + Math.sin(x * 0.2) * Math.cos(z * 0.17) * 2;  // stěny kaňonu
  return h;
}
const milConcreteTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#bdb8ad'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = (140 + R() * 80) | 0; g.fillStyle = `rgba(${v},${v},${v - 6},.3)`; g.fillRect(R() * s, R() * s, 2, 2); }
  g.strokeStyle = 'rgba(60,60,60,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
  for (let i = 0; i < 6; i++) { const x = R() * s; const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(80,65,50,.18)'); g.fillStyle = gr; g.fillRect(x, s * 0.5, 6 + R() * 18, s * 0.5); }
  for (const [x, y] of [[20, 20], [s - 20, 20], [20, s / 2 + 20], [s - 20, s / 2 + 20]]) { g.fillStyle = 'rgba(30,30,30,.6)'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
});
const grateTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#2a2c2e'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#6b6f73'; g.lineWidth = 3;
  for (let i = 0; i <= s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(140,80,40,${R() * 0.3})`; g.fillRect(R() * s, R() * s, 3, 3); }
});
const hazardTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#e8b21c'; g.fillRect(0, 0, s, s); g.fillStyle = '#151515';
  for (let i = -s; i < s * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - s, s); g.lineTo(i - s, s); g.closePath(); g.fill(); }
  for (let i = 0; i < 800; i++) { g.fillStyle = `rgba(80,60,40,${R() * 0.3})`; g.fillRect(R() * s, R() * s, 2, 2); }
});
function corrTex(base) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(0,0,0,.28)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = gr; g.fillRect(x, 0, 16, s); }
    for (let i = 0; i < 30; i++) { const x = R() * s, y = R() * s, r = 5 + R() * 25; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(120,60,20,.55)'); gr.addColorStop(1, 'rgba(120,60,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
    for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(220,220,210,.25)'; g.lineWidth = 1; g.beginPath(); const x = R() * s, y = R() * s; g.moveTo(x, y); g.lineTo(x + R() * 30 - 15, y + R() * 10); g.stroke(); }
  });
}
const rockTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#8a6a4c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) { const d = R() < 0.5; g.fillStyle = d ? 'rgba(70,50,35,.18)' : 'rgba(190,150,110,.16)'; g.fillRect(0, R() * s, s, 2 + R() * 8); }
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.15})`; g.fillRect(R() * s, R() * s, 2, 2); }
});
const dirtTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#c8b89c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(90,70,50,${R() * 0.25})` : `rgba(255,245,225,${R() * 0.2})`; g.fillRect(R() * s, R() * s, 1 + R() * 3, 1 + R() * 3); }
  for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(70,55,40,.07)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, R() * s); g.bezierCurveTo(s * 0.3, R() * s, s * 0.6, R() * s, s, R() * s); g.stroke(); }
}, 80);
const BM = {
  ground: new THREE.MeshStandardMaterial({ map: dirtTex, vertexColors: true, roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ map: milConcreteTex, roughness: 0.9 }),
  grate: new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.5, metalness: 0.7 }),
  hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.7 }),
  rock: new THREE.MeshStandardMaterial({ map: rockTex, roughness: 1, flatShading: true }),
  rail: new THREE.MeshStandardMaterial({ color: 0xd0a020, roughness: 0.5, metalness: 0.6 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: 0.45, metalness: 0.8 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x4d5536, roughness: 0.7, metalness: 0.3 }),
  cont: [corrTex('#6d7a4a'), corrTex('#8a3a2a'), corrTex('#2f5a7a'), corrTex('#b07a2a')].map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.4 })),
  lampRed: new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }),
  button: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff0000, emissiveIntensity: 1.2, roughness: 0.3 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x1f8a4a }),
};

/* plošina, pod kterou se dá projít (kolize má spodek) */
function platform(x, z, w, d, top, mat = BM.grate, thick = 0.3) {
  const m = new THREE.Mesh(boxUV(w, thick, d, 1.5), mat); m.position.set(x, top - thick / 2, z); solid(m, 'metal');
  const c = addBox(x, z, w / 2, d / 2, top, 'platform'); c.bottom = top - thick;
  return c;
}
function rail(x1, z1, x2, z2, y) {
  const len = Math.hypot(x2 - x1, z2 - z1), m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len), BM.rail);
  m.position.set((x1 + x2) / 2, y + 1, (z1 + z2) / 2); m.lookAt(x2, y + 1, z2); world.add(m);
  for (let t = 0; t <= len; t += 2) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), BM.rail); p.position.set(x1 + (x2 - x1) * t / len, y + 0.5, z1 + (z2 - z1) * t / len); world.add(p); }
}
function post(x, z, top, r = 0.18) {
  const gy = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, top - gy + 0.3, 8), BM.steel); m.position.set(x, (top + gy - 0.3) / 2, z); solid(m, 'metal');
  addCircle(x, z, r, top - 0.31, 'post');
}
function cwall(x1, z1, x2, z2, h, th = 0.8) { dWall(x1, z1, x2, z2, h, th, BM.concrete); }
/* budova základny: místnost se dveřmi, střecha je pochozí plošina */
function room(x, z, w, d, h, doors, shelterList) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, gap = 3.2, gy = H(x, z), top = gy + h;
  const side = (key, a, b, fixed, horiz) => {
    const ds = doors.filter((dd) => dd[0] === key).map((dd) => dd[1]).sort((p, q) => p - q);
    let cur = a;
    for (const pos of ds) { const mid = (horiz ? x0 : z0) + pos; if (horiz) cwall(cur, fixed, mid - gap / 2, fixed, h); else cwall(fixed, cur, fixed, mid - gap / 2, h); cur = mid + gap / 2;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(horiz ? gap + 0.4 : 1, 0.35, horiz ? 1 : gap + 0.4), BM.hazard); fr.position.set(horiz ? mid : fixed, gy + 2.9, horiz ? fixed : mid); world.add(fr); }
    if (horiz) cwall(cur, fixed, b, fixed, h); else cwall(fixed, cur, fixed, b, h);
  };
  side('n', x0, x1, z0, true); side('s', x0, x1, z1, true); side('w', z0, z1, x0, false); side('e', z0, z1, x1, false);
  const roof = new THREE.Mesh(boxUV(w + 0.4, 0.4, d + 0.4), BM.concrete); roof.position.set(x, top + 0.2, z); solid(roof, 'concrete');
  const c = addBox(x, z, w / 2 + 0.2, d / 2 + 0.2, top + 0.4, 'roof'); c.bottom = top;
  // zábradlí po obvodu střechy
  rail(x0, z0, x1, z0, top + 0.4); rail(x0, z1, x1, z1, top + 0.4); rail(x0, z0, x0, z1, top + 0.4); rail(x1, z0, x1, z1, top + 0.4);
  // strop uvnitř – světla
  for (let i = 0; i < 2; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff0d0 })); l.position.set(x - w / 4 + i * w / 2, top - 0.05, z); world.add(l); }
  shelterList.push([x0, x1, z0, z1, top]);
  return top + 0.4;
}
function container(x, z, rotated, stack = 1) {
  const gy = H(x, z), w = rotated ? 2.4 : 6, d = rotated ? 6 : 2.4, mat = BM.cont[Math.floor(srnd() * BM.cont.length)];
  for (let i = 0; i < stack; i++) {
    const m = new THREE.Mesh(boxUV(w, 2.6, d, 2.6), i ? BM.cont[Math.floor(srnd() * BM.cont.length)] : mat);
    m.position.set(x, gy - 0.05 + 1.3 + i * 2.6, z); solid(m, 'metal');
  }
  addBox(x, z, w / 2, d / 2, gy - 0.05 + 2.6 * stack, 'container');
}
function barrier(x, z, horiz) {
  const gy = H(x, z), w = horiz ? 3 : 0.7, d = horiz ? 0.7 : 3;
  const m = new THREE.Mesh(boxUV(w, 1.1, d, 1.5), BM.concrete); m.position.set(x, gy + 0.5, z); solid(m, 'concrete');
  const s = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.18, d + 0.02), BM.hazard); s.position.set(x, gy + 0.75, z); world.add(s);
  addBox(x, z, w / 2, d / 2, gy + 1.05, 'barrier');
}
function tank(x, z, rot) {
  const g = new THREE.Group(), gy = H(x, z);
  const add = (geo, mat, px, py, pz, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; m.userData.surf = 'metal'; g.add(m); solidMeshes.push(m); return m; };
  add(new THREE.BoxGeometry(3.4, 1.1, 6.4), M.burnt, 0, 0.9, 0);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.7, 1.0, 6.8), BM.steel, s * 1.85, 0.55, 0);
  add(new THREE.CylinderGeometry(1.25, 1.4, 0.8, 10), M.burnt, 0, 1.85, -0.4, 0.4);
  const barrel = add(new THREE.CylinderGeometry(0.12, 0.14, 4, 10), BM.steel, 0, 2.0, -2.6); barrel.rotation.x = Math.PI / 2 - 0.08;
  g.position.set(x, gy - 0.1, z); g.rotation.y = rot; g.rotation.z = 0.05; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 3.3 : 2.2, swap ? 2.2 : 3.3, gy + 1.5, 'car');
  fireEmitters.push({ pos: new V3(x, gy + 2.3, z), size: 0.8, t: 0 });
}
/* Půdorys ve výšce postavy rozdělíme podél stěny kaňonu. */
function rockFootprint(m, side) {
  // Skalní kulisy nesmějí zasahovat do lávek a strážních věží.
  const axis = side < 2 ? 'x' : 'z', sign = Math.sign(m.position[axis]);
  const bounds = new THREE.Box3().setFromObject(m, true);
  const inner = sign > 0 ? bounds.min[axis] : -bounds.max[axis];
  m.position[axis] += sign * Math.max(0, (side < 2 ? 52 : 69) - inner);
  m.updateMatrixWorld(true);
  const pos = m.geometry.attributes.position, a = new V3(), b = new V3(), p = new V3(), pts = [];
  for (let i = 0; i < pos.count; i += 3) for (let k = 0; k < 3; k++) {
    a.fromBufferAttribute(pos, i + k).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pos, i + (k + 1) % 3).applyMatrix4(m.matrixWorld);
    for (let t = 0; t <= 1; t += 0.125) { p.lerpVectors(a, b, t); const g = H(p.x, p.z); if (p.y > g + 0.2 && p.y < g + 1.9) pts.push([p.x, p.z]); }
  }
  if (!pts.length) return;
  const along = side < 2 ? 1 : 0;
  const min = Math.min(...pts.map(p=>p[along])), max = Math.max(...pts.map(p=>p[along]));
  const n = Math.max(1,Math.ceil((max-min)/3)), size = (max-min)/n;
  for (let i=0; i<n; i++) {
    const start = min + i*size;
    const strip = pts.filter(p => p[along]>=start-0.8 && p[along]<=start+size+0.8);
    if (!strip.length) continue;
    const edge = Math.min(...strip.map(p=>sign*p[1-along]));
    const outer = side < 2 ? 59 : 77;
    if (edge >= outer) continue;
    const mid = sign*(outer+edge)/2, half = (outer-edge)/2, center = start+size/2;
    if (side < 2) addBox(mid,center,half,size/2+0.01,999,'cliff');
    else addBox(center,mid,size/2+0.01,half,999,'cliff');
  }
}
function cliffRocks() {
  for (let i = 0; i < 70; i++) {
    const side = i % 4, t = sr(-1, 1);
    const x = side === 0 ? sr(60, 66) : side === 1 ? sr(-66, -60) : t * 64, z = side === 2 ? sr(78, 84) : side === 3 ? sr(-84, -78) : t * 82;
    const m = new THREE.Mesh(rockGeo, BM.rock); const s = sr(5, 11);
    m.scale.set(s * sr(0.8, 1.4), s * sr(1.2, 2.4), s * sr(0.8, 1.4)); m.position.set(x, H(x, z) - 2, z); m.rotation.set(sr(0, 1), sr(0, 6), sr(0, 1)); m.castShadow = true; m.receiveShadow = true; m.userData.surf = 'rock'; world.add(m); solidMeshes.push(m);
    rockFootprint(m, side); // balvan u stěny kaňonu – postavy do něj nevejdou
  }
  for (let i = 0; i < 20; i++) { const a = sr(0, 6.28), d = sr(140, 220), h = sr(40, 90); const m = new THREE.Mesh(new THREE.ConeGeometry(sr(40, 70), h, 6), BM.rock); m.position.set(Math.cos(a) * d, H(Math.cos(a) * d, Math.sin(a) * d) + h / 2 - 10, Math.sin(a) * d); world.add(m); }
}

/* ---------- letecký úder ---------- */
const AIR = { state: 'ready', t: 0, cd: 0, x: 0, z: 0, near: false, shelters: [], jets: [], bombT: 0, sirenT: 0, button: null, lamp: null };
function inShelter(p) {
  for (const [x0, x1, z0, z1, top] of AIR.shelters) if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y < top) return true;
  return false;
}
function buildJet() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 12, 10), BM.steel); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 10), BM.steel); nose.rotation.x = -Math.PI / 2; nose.position.z = -7.5; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(13, 0.2, 3.5), BM.steel); wing.position.z = 0.8; g.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 2), BM.steel); tail.position.set(0, 1.4, 5); g.add(tail);
  const ex = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false })); ex.position.z = 6.2; g.add(ex);
  g.visible = false; scene.add(g); return g;
}
function triggerAirstrike() {
  if (AIR.state !== 'ready') return;
  if (isClient()) { wsSend({ t: 'air' }); return; }
  if (isHost()) bcast({ t: 'air', s: 'siren' });
  AIR.state = 'siren'; AIR.t = 10; AIR.sirenT = 0;
  showCenter('LETECKÝ ÚDER ZA 10 s', 'ukryj se pod střechou!', 3);
  addKillFeed('📡 Letecký úder vyžádán', false);
}
function updateAirstrike(dt) {
  if (!MAP || MAP.id !== 'base') { AIR.near = false; return; }
  AIR.near = !P.dead && Math.hypot(P.pos.x - AIR.x, P.pos.z - AIR.z) < 2.4;
  if (AIR.near && AIR.state === 'ready' && keys.KeyE) { keys.KeyE = false; triggerAirstrike(); }
  if (isClient()) { // stav řídí hostitel – tady jen vizuál
    if (AIR.lamp) AIR.lamp.color.setHex(AIR.state === 'ready' ? 0x30ff60 : (Math.sin(G.time * 12) > 0 ? 0xff2020 : 0x400000));
    if (AIR.state === 'siren') { AIR.sirenT -= dt; if (AIR.sirenT <= 0) { AIR.sirenT = 1; SFX.siren(); } }
    for (const j of AIR.jets) if (j.visible) { j.position.z -= j.userData.v * dt; if (j.position.z < -250) j.visible = false; }
    return;
  }
  if (AIR.lamp) AIR.lamp.color.setHex(AIR.state === 'ready' ? 0x30ff60 : (Math.sin(G.time * 12) > 0 ? 0xff2020 : 0x400000));
  if (AIR.state === 'siren') {
    AIR.t -= dt; AIR.sirenT -= dt;
    if (AIR.sirenT <= 0) { AIR.sirenT = 1; SFX.siren(); }
    if (AIR.t <= 0) {
      AIR.state = 'strike'; AIR.t = 4; AIR.bombT = 0.6;
      if (!AIR.jets.length) for (let i = 0; i < 3; i++) AIR.jets.push(buildJet());
      AIR.jets.forEach((j, i) => { j.visible = true; j.position.set(-25 + i * 25, 55 + i * 4, 180 + i * 12); j.userData.v = 140; });
      SFX.jet();
    }
  } else if (AIR.state === 'strike') {
    AIR.t -= dt; AIR.bombT -= dt;
    for (const j of AIR.jets) { j.position.z -= j.userData.v * dt; j.rotation.z = Math.sin(G.time * 2) * 0.05; if (j.position.z < -250) j.visible = false; }
    while (AIR.bombT <= 0 && AIR.t > 0.4) {
      AIR.bombT += 0.05;
      const outside = enemies.filter((e) => !e.dead && !inShelter(e.g.position));
      for (let k = 0; k < 20; k++) {
        let x = rand(-54, 54), z = rand(-72, 72);
        if (outside.length && R() < 0.5) { const e = pick(outside); x = e.g.position.x + rand(-3, 3); z = e.g.position.z + rand(-3, 3); }
        const p = new V3(x, H(x, z) + 0.3, z);
        if (inShelter(new V3(x, H(x, z) + 1, z))) continue;
        explodeAt(p, 7.5, 280, 'strike', 'fire'); break;
      }
    }
    if (AIR.t <= 0) { AIR.state = 'cooldown'; AIR.cd = 90; AIR.jets.forEach((j) => (j.visible = false)); }
  } else if (AIR.state === 'cooldown') { AIR.cd -= dt; if (AIR.cd <= 0) { AIR.state = 'ready'; addKillFeed('📡 Letecký úder je opět připraven', false); } }
}
function resetAirstrike() { AIR.state = 'ready'; AIR.t = 0; AIR.cd = 0; AIR.jets.forEach((j) => (j.visible = false)); }

function genBase() {
  AIR.shelters = []; dInst = { window: [], door: [], beam: [] };
  const cA = new THREE.Color(0xd6c3a0), cB = new THREE.Color(0xb39c78), cR = new THREE.Color(0x8a6a4c);
  terrain = makeTerrain(560, 140, BM.ground, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.09 + Math.cos(z * 0.07) * 2));
    const r = Math.max(Math.abs(x) / 58, Math.abs(z) / 76); if (r > 0.98) c.lerp(cR, Math.min(1, (r - 0.98) * 6));
    c.offsetHSL(0, 0, (R() - 0.5) * 0.03);
  });
  cliffRocks();
  // neviditelné hranice kaňonu
  addBox(-61, 0, 2, 90, 99, 'cliff'); addBox(61, 0, 2, 90, 99, 'cliff'); addBox(0, -79, 64, 2, 99, 'cliff'); addBox(0, 79, 64, 2, 99, 'cliff');

  // --- severní a jižní základna (zrcadlově) ---
  for (const s of [-1, 1]) {
    const zc = s * 60;
    const top = room(0, zc, 28, 14, 5, s < 0 ? [['s', 7], ['s', 21], ['w', 7]] : [['n', 7], ['n', 21], ['e', 7]], AIR.shelters);
    stairs(15.4, zc - s * 6.5, 0, s, 12, 1.8, (top - H(15.4, zc)) / 12, 0.6, BM.concrete); // venkovní schody na střechu
    // vedlejší sklad + kontejnery
    room(-24, zc + s * 2, 10, 10, 4, s < 0 ? [['s', 5], ['e', 5]] : [['n', 5], ['w', 5]], AIR.shelters);
    container(24, zc - s * 3, true); container(30, zc - s * 1, true, 2); container(-36, zc - s * 10, false);
    // pytle s pískem na střeše
    sandbags(-12, zc - s * 10.5, 4, true); sandbags(12, zc - s * 10.5, 4, true);
    // anténa a radar
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8, 6), BM.steel); ant.position.set(-11, top + 4, zc - s * 4); world.add(ant);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), BM.steel); dish.position.set(6, top + 1.2, zc - s * 3); dish.rotation.x = s * 0.9; dish.material.side = THREE.DoubleSide; world.add(dish);
    const lp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), BM.lampRed); lp.position.set(-11, top + 8.1, zc - s * 4); world.add(lp);
    // bariéry před základnou
    barrier(-6, zc - s * 13, true); barrier(6, zc - s * 13, true); barrier(-18, zc - s * 16, true); barrier(18, zc - s * 16, true);
  }
  // --- západní lávka podél skály ---
  const cx = -47, ctop = H(-47, 0) + 4.6;
  platform(cx, 0, 3, 92, ctop);
  rail(cx + 1.5, -46, cx + 1.5, 46, ctop);
  for (let z = -44; z <= 44; z += 11) post(cx + 1.4, z, ctop - 0.3);
  for (const zz of [-44, 44, 0]) stairs(-39.2, zz, -1, 0, 11, 2, (ctop - H(-42, zz)) / 11, 0.6, BM.concrete);
  // --- východní bunkr s tlačítkem leteckého úderu ---
  const bx = 47, btop = room(bx, 0, 18, 22, 4.4, [['w', 5], ['w', 17]], AIR.shelters);
  stairs(bx - 9 - 0.6, -13.5, 0, 1, 10, 1.6, (btop - H(bx - 9.6, -10)) / 10, 0.6, BM.concrete);
  const console_ = new THREE.Mesh(boxUV(1.4, 1.1, 0.8, 1), BM.steel); console_.position.set(bx + 6.5, H(bx, 0) + 0.55, 0); solid(console_, 'metal');
  addBox(bx + 6.5, 0, 0.7, 0.4, H(bx, 0) + 1.1, 'console');
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), BM.screen); scr.position.set(bx + 6.08, H(bx, 0) + 1.45, 0); scr.rotation.y = -Math.PI / 2; world.add(scr);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.1, 16), BM.button); btn.position.set(bx + 6.3, H(bx, 0) + 1.15, 0); world.add(btn);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x30ff60, toneMapped: false });
  for (const zz of [-10.6, 10.6]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampMat); l.position.set(bx - 9.2, H(bx, zz) + 3.6, zz > 0 ? 6.6 : -6.6); world.add(l); }
  const signTex = canvasTex(256, (g, s) => { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, s, s / 2); g.fillStyle = '#e8b21c'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('LETECKÝ ÚDER', s / 2, 52); g.font = 'bold 22px Arial'; g.fillText('[E] stiskni tlačítko', s / 2, 92); }, 1, 1);
  signTex.repeat.set(1, 2); const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: signTex })); sign.position.set(bx + 8.55, H(bx, 0) + 2.6, 0); sign.rotation.y = -Math.PI / 2; world.add(sign);
  AIR.x = bx + 5.8; AIR.z = 0; AIR.lamp = lampMat;
  // --- střed kaňonu ---
  tank(-6, 4, 0.7);
  container(14, -14, false); container(-16, 16, false); container(22, 10, true, 2); container(-24, -10, true, 2);
  crate(4, -8, 2); crate(5.2, -8); crate(-10, -22); crate(-11.2, -22, 2); crate(10, 22, 2); crate(11.2, 22);
  barrier(0, -28, true); barrier(0, 28, true); barrier(-30, 0, false); barrier(28, -24, false); barrier(-28, 24, false);
  sandbags(18, -2, 5, false); sandbags(-34, 34, 5, true); sandbags(34, -36, 5, true);
  for (const [x, z, r] of [[26, -40, 0], [-26, 40, 1], [36, 30, 0], [-34, -32, 1], [-14, -36, 0], [14, 36, 1]]) barrel(x, z, r);
  for (let i = 0; i < 10; i++) { const x = sr(-40, 40), z = sr(-40, 40); groundDecal(x, z, sr(1.5, 3.5), M.scorch, sr(0, 6)); }
  instFlush();
}
MAPS.base = {
  name: 'ZÁKLADNA – ZÁPAD SLUNCE', sub: 'udrž základnu · v bunkru je letecký úder', h: Hbase, tgrid: [560, 140], bound: 76, gen: genBase, spawn: [0, 44, 0], droneH: [10, 13],
  look: { sky: [0x3a5a96, 0xd8a074, 0xf6c48a], glow: 0x000000, stars: false, fog: [0xe3aa83, 0.0055], exposure: 1.1, sun: [0xffb477, 3.8], sunDir: [-110, 80, -45], disc: [0xffe0b0, 0xffa860, 34], hemi: [0x91a9e0, 0x795b49, 1.05], bloom: [0.4, 0.9], beam: 0.6 },
};
