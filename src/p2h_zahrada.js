/* =====================================================================
   MAPA: DŮM NA LOUCE (den) — podle projektu krovak1/zahrada
   Kolize a podlahy jsou v ZAHRADA a vznikají hned, viditelná geometrie
   se doplní po načtení models/zahrada.glb. Posun: x = X - 5, z = Z + 6.
   ===================================================================== */
const zSmooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const ZPOND = { x: 10.5, z: -15.5, rx: 4.4, rz: 3.3, y: -0.42 };
function zahradaTerrain(x, z) {
  const X = x + 5, Z = z - 6, d = Math.hypot(X - 3, Z - 5);
  const q = Math.hypot((x - ZPOND.x) / ZPOND.rx, (z - ZPOND.z) / ZPOND.rz);
  return -0.2 + zSmooth(40, 110, d) * (2.6 * Math.sin(X * 0.021 + 1) * Math.cos(Z * 0.017 + 0.4) + 1.1 * Math.sin(X * 0.043 + Z * 0.031))
    + zSmooth(80, 200, d) * 9 - (1 - zSmooth(0.55, 1.15, q)) * 0.75;
}
function Hzahrada(x, z) { // podlahy domu, chaty a chodníky patří k terénu
  let y = -9;
  for (const f of ZAHRADA.podlahy) if (x > f[0] && x < f[2] && z > f[1] && z < f[3] && f[4] > y) y = f[4];
  return y > -9 ? y : zahradaTerrain(x, z);
}
MAPS.zahrada = {
  name: 'DŮM NA LOUCE', sub: 'ubraň dům, chatu i slepice', h: Hzahrada, bound: 40, gen: genZahrada, spawn: [-3.6, 23, 0], droneH: [9, 12],
  // patro domu: obdélník, výška podlahy a střed schodiště pro navigaci
  upper: { x0: -4.6, x1: 3.3, z0: 6.4, z1: 14, y: 2.85, hole: [-4.55, -2.72, 10.46, 13.92],
    stairs: [[-2.55, 13.42], [-3.35, 13.45], [-4.02, 13.42], [-4.06, 12.6], [-4.06, 11.4], [-4.03, 10.95], [-3.3, 10.94], [-2.9, 10.94]], top: [-2.35, 10.9] },
  look: { sky: [0x2f6fc4, 0x86b6e6, 0xdfe8e4], glow: 0x000000, stars: false, fog: [0xbfd3e2, 0.0052], exposure: 1.02, sun: [0xfff1d6, 3.6], sunDir: [-62, 105, 48],
    disc: [0xfffbe8, 0xffe7b0, 22], hemi: [0xe2ebf7, 0xc6c3ba, 0.95], bloom: [0.22, 0.97], beam: 0.5, env: 0.85 },
};

/* ---------- materiály ---------- */
const ZM = {};
function zahradaMat(f) {
  if (ZM[f]) return ZM[f];
  // barvy vrcholů jsou uložené poloviční, aby se vešly i světlejší než 1
  const o = { vertexColors: true, color: 0xffffff, roughness: 0.85 };
  if (f === 'kov') Object.assign(o, { metalness: 0.75, roughness: 0.4 });
  if (f === 'lesk') o.roughness = 0.4;
  if (f === 'taska') o.roughness = 0.6;
  if (f === 'svetlo') Object.assign(o, { emissive: 0xffe2ad, emissiveIntensity: 0.6 });
  if (f === 'sklo') Object.assign(o, { vertexColors: false, color: 0xbfd6dd, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
  if (f === 'sit') Object.assign(o, { vertexColors: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, map: canvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s); g.strokeStyle = '#1f4a3c'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(s, 0); g.lineTo(0, s); g.stroke(); }) });
  const m = ZM[f] = new THREE.MeshStandardMaterial(o);
  if (o.vertexColors) m.color.setScalar(2);
  if (['cihla', 'podlaha', 'srub', 'dlazba', 'drevo', 'beton', 'preklizka', 'osb'].includes(f)) installSurface(m, 'zahrada_' + f, 1);
  return m;
}
const zGlb = new Map(), zSurf = { cihla: 'concrete', beton: 'concrete', dlazba: 'concrete', barva: 'concrete', srub: 'wood', drevo: 'wood', podlaha: 'wood', preklizka: 'wood', osb: 'wood', taska: 'concrete', kov: 'metal' };
function zahradaModel(name) { // geometrie se mezi načteními mapy sdílí
  if (!zGlb.has(name)) zGlb.set(name, new GLTFLoader().loadAsync('models/' + name + '.glb').then(({ scene: g }) => { g.updateMatrixWorld(true); g.traverse((o) => { if (o.geometry) o.geometry.userData.shared = true; }); return g; }));
  return zGlb.get(name);
}

// Na nízkou kvalitu a na telefonu stačí třetina listů, jsou uložené v náhodném pořadí.
function zahradaRidke(g) {
  const c = g.clone(); c.setDrawRange(0, Math.floor(g.index.count * 0.36 / 6) * 6); return c;
}

function genZahrada() {
  setAmbient(null);
  const low = IS_TOUCH || !HIGH(), full = curH;
  // terén bez podlah, jinak by prosvítal pod dlažbou
  curH = zahradaTerrain;
  const cA = new THREE.Color(0x7d9a48), cB = new THREE.Color(0x5f8238), cW = new THREE.Color(0xcfae62), cO = new THREE.Color(0x59402a), cL = new THREE.Color(0x6a5136);
  terrain = makeTerrain(400, 100, M.ground, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.09 + Math.cos(z * 0.07) * 2));
    if (x > 28 && z < 22 && x < 115) { if (z > -14) c.copy(cO).multiplyScalar(0.8 + 0.3 * Math.sin(z * 4.2)); else c.copy(cW); }
    if (x > 15.3 && x < 18.9 && z > -7.3 && z < -1.2) c.lerp(cL, 0.85);
    if (Math.hypot((x - ZPOND.x) / ZPOND.rx, (z - ZPOND.z) / ZPOND.rz) < 1) c.copy(cL).multiplyScalar(0.6);
  }, 'grass');
  curH = full;

  // kolize domu, chaty, kurníku, včelína a nábytku
  for (const [x, z, hw, hd, bottom, top, kind] of ZAHRADA.box) {
    const c = { t: 'b', x, z, hw, hd, top, kind };
    if (bottom !== null) c.bottom = bottom;
    colliders.push(c);
    if (bottom === null && kind !== 'stairs' && kind !== 'strecha') mapMarks.push(c);
    if (kind === 'nabytek' || kind === 'patro') { // neviditelná tělesa pro střely
      const b = bottom ?? top - 1.2, m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, Math.max(0.05, top - b), hd * 2), M.concrete);
      m.position.set(x, (top + b) / 2, z); m.visible = false; m.userData.surf = 'wood'; world.add(m); solidMeshes.push(m);
    }
  }
  for (const [x, z, r, top] of ZAHRADA.cir) addCircle(x, z, r, top, 'column');

  // stromy: kmeny hned, koruny po načtení
  const listnac = [[-23, 5, 1], [21.5, -21, 0.95], [-14, 37, 1.15], [22, 25, 1.1], [-32, -18, 1.2]], smrk = [[10, 13.5, 0.9], [-17, 12, 0.8], [23.6, -15.5, 1], [11.8, 9.6, 0.65], [-15.8, 16, 0.6], [-26.5, -5, 1], [24.4, 24, 0.95]];
  const kmen = (x, z, r) => { const y = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.2, 2.6, 7), M.bark); m.position.set(x, y + 1.3, z); m.visible = false; m.userData.surf = 'wood'; world.add(m); solidMeshes.push(m); addCircle(x, z, r); };
  const sad = ZAHRADA.sad.map(([x, z, s, , r]) => [x, z, s, r]);
  sad.forEach(([x, z, s]) => kmen(x, z, 0.2 * s)); listnac.forEach(([x, z, s]) => kmen(x, z, 0.36 * s)); smrk.forEach(([x, z, s]) => kmen(x, z, 0.16 * s));
  const les = (name, list) => zahradaModel(name).then((g) => {
    if (MAP.id !== 'zahrada' || list.world !== terrain) return;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const leaf = o.material.name === 'leaves';
      if (leaf) { o.material.side = THREE.DoubleSide; o.material.alphaTest = 0.4; o.material.transparent = false; } o.material.metalness = 0;
      const geo = leaf && low ? zahradaRidke(o.geometry) : o.geometry, im = new THREE.InstancedMesh(geo, o.material, list.length), a = new THREE.Matrix4();
      list.forEach(([x, z, s, r = x * 1.7 + z], i) => im.setMatrixAt(i, a.compose(new V3(x, H(x, z) - 0.04, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0)), new V3(s, s, s)).multiply(o.matrixWorld)));
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); world.add(im);
    });
    if (moon.shadow) moon.shadow.needsUpdate = true;
  }).catch(() => console.warn('Missing model', name));
  for (const [n, l] of [['zahrada_ovocny', sad], ['zahrada_listnac', listnac], ['zahrada_smrk', smrk]]) { l.world = terrain; les(n, l); }

  // dům a ostatní stavby
  const here = terrain;
  zahradaModel('zahrada').then((g) => {
    if (terrain !== here) return;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const [f, , , solidFlag] = o.name.split('_'), m = new THREE.Mesh(o.geometry, zahradaMat(f));
      m.applyMatrix4(o.matrixWorld); m.name = o.name;
      m.castShadow = f !== 'sklo' && f !== 'sit' && f !== 'svetlo'; m.receiveShadow = f !== 'sklo'; if (f === 'sklo' || f === 'sit') m.renderOrder = 2;
      m.userData.surf = zSurf[f] || 'wood';
      world.add(m);
      if (solidFlag === '1' && f !== 'sklo') { solidMeshes.push(m); staticShootables.push(m); }
    });
    rebuildShootables(); moon.shadow.needsUpdate = true; MAP.ready = true;
  }).catch((e) => console.warn('Missing model zahrada', e));
  MAP.ready = false;
  const nabytek = new Map();
  for (const [n, x, y, z, ry, s] of ZAHRADA.nab) if (ZNAB.includes(n)) (nabytek.get(n) || nabytek.set(n, []).get(n)).push([x, y, z, ry, s]);
  for (const [n, list] of nabytek) zahradaModel('zahrada_' + n).then((g) => {
    if (terrain !== here) return;
    for (const [x, y, z, ry, s] of list) { const c = g.clone(); c.position.set(x, y, z); c.rotation.y = ry; c.scale.setScalar(s); c.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (n === 'dining_chair_02') o.material.color.setRGB(2.6, 2.4, 2.2); if (n === 'covered_car') o.material.color.setRGB(1.5, 2.4, 4.2); } }); world.add(c); }
  }).catch(() => console.warn('Missing model', n));

  zahradaZelen(low);
  // úkryty na louce
  crate(-12, 24, 2); crate(-10.8, 24.2); crate(8.5, 22, 1); crate(9.7, 21.6, 2); crate(-22, -6, 2); crate(-20.8, -6.2); crate(4, -22, 1); crate(24, -6, 2); crate(-1.5, -13.5, 1);
  sandbags(-9.5, 19.2, 4, true); sandbags(13, 3.5, 4, false); sandbags(-15, 3, 4, false); sandbags(0.5, -26.5, 5, true); sandbags(23, 9, 4, true); sandbags(-24, -26, 4, true);
}
const ZNAB = ['modern_coffee_table_01', 'modern_arm_chair_01', 'modern_wooden_cabinet', 'dining_chair_02', 'outdoor_table_chair_set_01', 'covered_car'];

const zLeafMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
const zBaleMat = new THREE.MeshStandardMaterial({ roughness: 1, map: canvasTex(128, (g, s) => { g.fillStyle = '#c9a552'; g.fillRect(0, 0, s, s); for (let i = 0; i < 1500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(110,78,24,.35)' : 'rgba(255,236,170,.3)'; g.fillRect(R() * s, R() * s, 1, 4 + R() * 14); } }, 3, 1) });
const zWaterMat = new THREE.MeshStandardMaterial({ color: 0x51613a, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.88 });
function zahradaZelen(low) {
  // jezírko s rákosím
  const w = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), zWaterMat); w.scale.set(ZPOND.rx, 1, ZPOND.rz); w.position.set(ZPOND.x, ZPOND.y, ZPOND.z); w.receiveShadow = true; world.add(w);
  const rakos = [], palice = [];
  for (let i = 0; i < (low ? 90 : 220); i++) { const a = 2.6 + srnd() * 2.9, q = 0.72 + srnd() * 0.34, x = ZPOND.x + Math.cos(a) * ZPOND.rx * q, z = ZPOND.z + Math.sin(a) * ZPOND.rz * q, h = 1.1 + srnd() * 0.8, y = zahradaTerrain(x, z); rakos.push({ x, z, y, sx: 1, sy: h, sz: 1, ry: srnd() * 6, tx: (srnd() - 0.5) * 0.2, tz: (srnd() - 0.5) * 0.2, c: srnd() < 0.5 ? 0x7f9440 : 0x94a552 }); if (i % 4 === 0) palice.push({ x, z, y: y + h, c: 0x4a2a16 }); }
  const st = new THREE.ConeGeometry(0.022, 1, 4); st.translate(0, 0.5, 0); scatter(st, zLeafMat, rakos); scatter(new THREE.CylinderGeometry(0.028, 0.028, 0.18, 6), zLeafMat, palice);
  // záhony: jahody, salát, květiny a rajčata (y = horní hrana hlíny)
  const list = [], plod = [], kv = [0xd8436c, 0xf0c33c, 0xf2efe6, 0x8f5bc7];
  const zah = [[-0.5, -3.8, 0], [-0.5, -0.3, 0], [1.5, -3.8, 1], [1.5, -0.3, 2], [3.5, -3.8, 3], [3.5, -0.3, 1]];
  for (const [x0, z0, typ] of zah) for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
    const x = x0 + 0.17 + i * 0.29, z = z0 + 0.2 + j * 0.3, y = 0.06, h = typ === 3 ? 0.55 : 0.1;
    list.push({ x, z, y: y + h, sx: typ === 3 ? 0.13 : 0.15, sy: h, sz: typ === 3 ? 0.13 : 0.15, ry: srnd() * 6, c: typ === 2 ? 0x9cc653 : [0x3f7a34, 0x4d8a3c][j % 2] });
    if (typ === 0) plod.push({ x: x + 0.12, z, y: y + 0.06, s: 0.035, c: 0xd11a22 }); if (typ === 1) plod.push({ x, z, y: y + 0.24, s: 0.05, c: kv[(i + j) % 4] });
    if (typ === 3) for (let k = 0; k < 3; k++) plod.push({ x: x + Math.cos(k * 2.1) * 0.12, z: z + Math.sin(k * 2.1) * 0.12, y: y + 0.3 + k * 0.25, s: 0.055, c: 0xd3301f });
  }
  scatter(new THREE.IcosahedronGeometry(1, 0), zLeafMat, list, { shadow: !low }); scatter(new THREE.SphereGeometry(1, 7, 5), zLeafMat, plod);
  for (const [x0, z0] of zah) { const c = { t: 'b', x: x0 + 0.6, z: z0 + 1.25, hw: 0.6, hd: 1.25, top: 0.1, kind: 'plot' }; colliders.push(c); mapMarks.push(c); }
  // balíky slámy a traktor
  const bg = new THREE.CylinderGeometry(0.68, 0.68, 1.2, 20); bg.rotateZ(Math.PI / 2);
  for (const [x, z, a] of [[19.6, 13.6, 0.3], [21.1, 15.2, 1.2], [22.9, 12.6, 2.2], [25, 16.5, 0.8], [18.2, 17.2, 1.9], [25.6, -8.4, 0.4], [25.2, -12.1, 1.3]]) { const m = new THREE.Mesh(bg.clone(), zBaleMat); m.position.set(x, H(x, z) + 0.66, z); m.rotation.y = a; solid(m, 'dirt'); addCircle(x, z, 0.8, H(x, z) + 1.32, 'balik'); }
  const tr = addBox(23.6, 4.4, 1.85, 0.95, 2.2, 'car'), tm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 1.5), M.metal); tm.position.set(tr.x, 0.75, tr.z); tm.visible = false; tm.userData.surf = 'metal'; world.add(tm); solidMeshes.push(tm);
  // tráva mimo dlažbu, záhony, výběh a pole
  const volno = (x, z) => spotFree(x, z, 0.35) && Hzahrada(x, z) === zahradaTerrain(x, z) && x < 27.5 && !(x > 15.2 && x < 19 && z > -7.4 && z < -1.1) && Math.hypot((x - ZPOND.x) / ZPOND.rx, (z - ZPOND.z) / ZPOND.rz) > 1.05;
  const tufts = freePts(HIGH() && !IS_TOUCH ? 6500 : IS_TOUCH ? 600 : 2200, 0.3, (x, z) => volno(x, z) && { x, z, y: zahradaTerrain(x, z) - 0.02, s: sr(0.45, 0.95), ry: sr(0, 6), c: _scC.setHSL(sr(0.21, 0.27), sr(0.48, 0.62), sr(0.5, 0.68)).clone() });
  scatter(HIGH() && !IS_TOUCH ? tuftG : tuftLowG, grassMat, tufts);
  scatter(flowerG, flowerMat, freePts(IS_TOUCH ? 60 : 260, 0.3, (x, z) => volno(x, z) && { x, z, y: zahradaTerrain(x, z), s: sr(0.7, 1.1), c: [0xf4d23c, 0xffffff, 0xf0b0d0][Math.floor(srnd() * 3)] }));
  // les kolem louky z předrenderovaných stromů
  if (typeof Image === 'undefined') return;
  const loader = new THREE.TextureLoader(), here = terrain;
  for (const [name, n, r0, r1, wide, tall] of [['zahrada_les_l', low ? 130 : 260, 62, 125, 1.28, 13], ['zahrada_les_s', low ? 220 : 520, 58, 140, 0.62, 16]]) {
    const pts = []; for (let i = 0; i < n; i++) { const a = srnd() * 6.283, r = r0 + Math.pow(srnd(), 1.4) * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r, s = tall * (0.7 + srnd() * 0.6), v = 0.62 + srnd() * 0.3; if (x > 40 && z < 26 && z > -80 && r < 118) continue; pts.push({ x, z, y: zahradaTerrain(x, z) - 0.3, s, ry: srnd() * 6, c: new THREE.Color(v, v, v * 0.92) }); }
    const pos = [], uv = [], nor = []; for (const k of [0, 1]) { const c = k ? 0 : wide / 2, s = k ? wide / 2 : 0; for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(c * i, j, s * i); uv.push((i + 1) / 2, j); nor.push(0, 1, 0); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    loader.loadAsync('textures/' + name + '.webp').then((t) => { if (terrain !== here) return; t.colorSpace = THREE.SRGBColorSpace; const im = scatter(g, new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide }), pts); im.frustumCulled = false; }).catch(() => console.warn('Missing forest'));
  }
}
