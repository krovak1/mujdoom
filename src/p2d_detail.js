/* =====================================================================
   DETAILY MAP — tráva, cestičky, plot, kamínky, vojenské vybavení
   (volá se z loadMap po vygenerování mapy, MAP.detail)
   ===================================================================== */
const _scM = new THREE.Matrix4(), _scQ = new THREE.Quaternion(), _scE = new THREE.Euler(), _scP = new V3(), _scS = new V3(), _scC = new THREE.Color();
/* instancované detaily bez kolizí: list = [{x, z, y?, s, sx, sy, sz, ry, tx, tz, c}] */
function scatter(geo, mat, list, o = {}) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((a, i) => {
    _scP.set(a.x, a.y ?? H(a.x, a.z) + (o.y || 0), a.z);
    _scQ.setFromEuler(_scE.set(a.tx || 0, a.ry || 0, a.tz || 0));
    const s = a.s || 1; _scS.set(s * (a.sx || 1), s * (a.sy || 1), s * (a.sz || 1));
    im.setMatrixAt(i, _scM.compose(_scP, _scQ, _scS));
    if (a.c !== undefined) im.setColorAt(i, _scC.set(a.c));
  });
  im.castShadow = !!o.shadow; im.receiveShadow = o.receive !== false; im.userData.soft = !o.hard; world.add(im);
  return im;
}
/* trs trávy: několik zahnutých stébel, tmavší u kořene */
function tuftGeo(n = 7, h = 0.5, w = 0.045) {
  const pos = [], col = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R() * 0.6, r = R() * 0.08, hh = h * (0.6 + R() * 0.6), lean = 0.15 + R() * 0.3;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w;
    const mx = bx + dx * lean * hh * 0.35, mz = bz + dz * lean * hh * 0.35, my = hh * 0.55;
    const tx = bx + dx * lean * hh, tz = bz + dz * lean * hh, ty = hh;
    const v = [[bx - px, 0, bz - pz], [bx + px, 0, bz + pz], [mx + px * 0.7, my, mz + pz * 0.7], [mx - px * 0.7, my, mz - pz * 0.7], [tx, ty, tz]];
    const c = [0.55, 0.55, 0.85, 0.85, 1.1];
    for (const t of [[0, 1, 2], [0, 2, 3], [3, 2, 4]]) for (const k of t) { pos.push(...v[k]); col.push(c[k], c[k], c[k]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // normály nahoru → tráva se nesvítí podle natočení stébla (vypadá měkce)
  const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
  return g;
}
const tuftG = tuftGeo(13, 0.42, 0.022), tuftLowG = tuftGeo(7, 0.42, 0.03), tuftDryG = tuftGeo(9, 0.38, 0.03);
const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const pebbleG = new THREE.DodecahedronGeometry(1, 0);
const pebbleMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
const flowerG = new THREE.IcosahedronGeometry(0.07, 0); flowerG.translate(0, 0.32, 0);
const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x111111 });
const bushG = new THREE.IcosahedronGeometry(1, 1);
const bushMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });

/* pás (cesta) po terénu podél lomené čáry */
const gravelTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#9a917c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) { const v = (90 + R() * 110) | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 18},${0.35 + R() * 0.4})`; g.beginPath(); g.arc(R() * s, R() * s, 0.6 + R() * 1.6, 0, 7); g.fill(); }
}, 1, 1);
const pathMat = new THREE.MeshStandardMaterial({ map: gravelTex, color: 0x8c8676, roughness: 1, side: THREE.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
pathMat.onBeforeCompile = (sh) => { // měkké okraje cesty (alfa podle vzdálenosti od středu)
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge; varying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= smoothstep(1.0, 0.7, abs(vEdge));');
};
function ribbon(pts, width, mat, step = 1) {
  const pos = [], uv = [], edge = [], idx = []; let dist = 0;
  const seg = [];
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step)); for (let k = 0; k < n; k++) seg.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  seg.push(pts[pts.length - 1]);
  seg.forEach(([x, z], i) => {
    const [px, pz] = seg[Math.max(0, i - 1)], [nx, nz] = seg[Math.min(seg.length - 1, i + 1)];
    let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (i) dist += Math.hypot(x - seg[i - 1][0], z - seg[i - 1][1]);
    for (const sgn of [-1, 1]) {
      const vx = x - dz * width / 2 * sgn, vz = z + dx * width / 2 * sgn;
      pos.push(vx, H(vx, vz) + 0.05, vz); uv.push(sgn * width / 4, dist / 2); edge.push(sgn);
    }
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = -1; m.userData.soft = true; world.add(m);
  return seg;
}
/* náhodná místa bez kolizí */
function freePts(n, rad, fn, area = BOUND - 4, tries = 6) {
  const out = [];
  for (let i = 0; i < n * tries && out.length < n; i++) {
    const x = sr(-area, area), z = sr(-area, area);
    if (!spotFree(x, z, rad)) continue;
    const p = fn ? fn(x, z) : { x, z };
    if (p) out.push(p);
  }
  return out;
}


/* ---------------- rekvizity z Toon Shooter Kitu (Quaternius, CC0) ----------------
   kolize se zakládají hned (rozměry jsou známé), modely se doplní po načtení props.glb */
const PROPBOX = {"Barrier_Fixed":[-1.91,0,-0.34,1.9,3.18,0.33],"Barrier_Large":[-1.91,0,-0.34,1.9,3.18,0.33],"Barrier_Single":[-0.93,0,-0.33,0.96,0.62,0.33],"CardboardBoxes_3":[-0.58,0,-0.61,0.67,2.25,0.61],"Container_Long":[-2.18,0.03,-1.05,2.18,2.16,1.05],"Container_Small":[-1.1,0.04,-1.04,1.1,2.17,1.04],"Crate":[-0.39,0,-0.39,0.39,0.79,0.39],"Debris_BrokenCar":[-1.32,-0.1,-2.55,1.32,1.66,2.95],"Debris_Pile":[-1.01,0.01,-1.18,1.1,0.18,1.44],"Debris_Tires":[-0.57,-0.03,-0.57,1.18,1.06,0.57],"ExplodingBarrel":[-0.39,0,-0.39,0.39,1.02,0.39],"GasTank":[-0.5,0,-0.5,0.5,1.39,0.5],"MetalFence":[-1.77,0,-0.21,1.77,2.87,-0.09],"Pallet":[-0.85,-0.01,-0.73,0.85,0.19,0.73],"Pallet_Broken":[-0.86,0,-0.79,0.83,0.25,0.68],"Pipes":[-0.5,-0.02,-2.13,0.5,0.93,2.13],"SackTrench":[-1.63,-0.03,-0.56,1.72,1.24,0.37],"SackTrench_Small":[-1.23,-0.03,-0.51,1.25,0.97,0.41],"StreetLight":[-0.21,-0.01,-0.2,0.21,5.64,1.88],"Structure_1":[-4.64,-0.05,-1.81,3.34,4.51,2.71],"Structure_2":[-4,-0.16,-2.04,6.59,7.63,5.93],"Structure_3":[-4.54,-0.03,-1.81,3.34,9.49,2.71],"Structure_4":[-5.27,-0.03,-2.51,5.12,7.63,4.9],"Tank":[-1.19,0,-1.14,1.19,2.14,1.36],"TrafficCone":[-0.34,0,-0.34,0.34,0.64,0.34],"TrashContainer":[-1.22,-0.04,-0.65,1.22,1.99,0.65],"Tree_1":[-1.85,-0.01,-1.51,1.59,5.86,1.79],"Tree_2":[-1.04,0,-1.04,1.04,6.22,1.04],"Tree_3":[-2.29,0,-1.32,1.98,5.59,1.32],"Tree_4":[-1.63,0,-1.32,1.67,5.08,1.32],"WaterTank_Floor":[-0.88,-0.03,-2.28,0.88,1.88,2.28],"WaterTank_Platform":[-0.81,-0.05,-0.88,0.81,3.47,1.47]};
const PROPS = { ready: false, src: {}, pending: [] };
const PROP_SURF = { Crate: 'wood', Pallet: 'wood', Pallet_Broken: 'wood', CardboardBoxes_3: 'wood', SackTrench: 'dirt', SackTrench_Small: 'dirt', Tree_1: 'wood', Tree_2: 'wood', Tree_3: 'wood', Tree_4: 'wood' };
function fillProp(h) {
  if (h.parent !== world) return;
  const src = PROPS.src[h.userData.prop]; if (!src) return;
  const o = src.clone(); h.add(o);
  if (h.userData.solid) o.traverse((m) => { if (m.isMesh) { m.userData.surf = PROP_SURF[h.userData.prop] || 'metal'; solidMeshes.push(m); } });
}
new GLTFLoader().load('models/props.glb', (g) => {
  for (const sc of g.scenes) { const n = sc.children[0]; n.position.set(0, 0, 0); n.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); PROPS.src[n.name] = n; }
  PROPS.ready = true;
  for (const h of PROPS.pending) fillProp(h);
  PROPS.pending.length = 0;
  staticShootables = [terrain, ...solidMeshes]; rebuildShootables();
}, undefined, () => {});
/* umístí rekvizitu; ry po 90°; s = měřítko (kit je menší než náš svět) */
function prop(name, x, z, ry = 0, s = 1.5, o = {}) {
  const b = PROPBOX[name], y = o.y ?? H(x, z) - 0.03;
  const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = ry; h.scale.setScalar(s); h.userData.prop = name; h.userData.solid = o.collide !== false; world.add(h);
  if (o.collide !== false) {
    const c = Math.cos(ry), sn = Math.sin(ry), cx = (b[0] + b[3]) / 2 * s, cz = (b[2] + b[5]) / 2 * s;
    const ox = cx * c + cz * sn, oz = -cx * sn + cz * c, hw = (b[3] - b[0]) / 2 * s, hd = (b[5] - b[2]) / 2 * s, sw = Math.abs(sn) > 0.5;
    addBox(x + ox, z + oz, sw ? hd : hw, sw ? hw : hd, y + b[4] * s * (o.hf ?? 1), o.kind || 'prop');
  }
  if (PROPS.ready) fillProp(h); else PROPS.pending.push(h);
  return h;
}
function propR(name, s = 1.5) { const b = PROPBOX[name]; return Math.max(b[3] - b[0], b[5] - b[2]) / 2 * s; }
/* rekvizita na první volné místo z kandidátů (nebo náhodně v oblasti) */
function propAt(name, cands, ry = 0, s = 1.5, o = {}) {
  const r = propR(name, s) * 0.8;
  for (const [x, z, rr] of cands) for (let d = 0; d <= 14; d += 2) for (let k = 0; k < (d ? 8 : 1); k++) {
    const px = x + Math.cos(k * 0.785) * d, pz = z + Math.sin(k * 0.785) * d;
    if (Math.hypot(px, pz) > 10 && spotFree(px, pz, r)) return prop(name, px, pz, rr ?? ry, s, o);
  }
  return null;
}
function propScatter(name, n, area, s = 1.5, o = {}) {
  const r = propR(name, s) + 0.4;
  for (let i = 0; i < n; i++) for (let k = 0; k < 30; k++) {
    const x = sr(-area, area), z = sr(-area, area);
    if (Math.hypot(x, z) < (o.minR ?? 12) || !spotFree(x, z, o.collide === false ? r : r + 1.3)) continue; // volný průchod kolem
    prop(name, x, z, Math.floor(srnd() * 4) * Math.PI / 2, s, o); break;
  }
}

/* ---------------- PARK ---------------- */
const hedgeTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#24401c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(60,110,40,${0.4 + R() * 0.4})` : `rgba(10,25,8,${0.3 + R() * 0.4})`; g.beginPath(); g.ellipse(R() * s, R() * s, 2 + R() * 3, 1 + R() * 2, R() * 3, 0, 7); g.fill(); }
}, 1, 1);
const PD = {
  hedge: new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 0.95 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.5, metalness: 0.7 }),
  pillar: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xb0a898, roughness: 0.9 }),
  bin: new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 0.6, metalness: 0.4 }),
};
let parkPath = [];
function parkDetail() {
  const hi = HIGH();
  // --- cestičky: okruh kolem základny + paprsky k okrajům ---
  parkPath = [];
  const ring = [];
  for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, r = 36 + Math.sin(a * 3) * 4 + Math.cos(a * 5) * 2; ring.push([Math.cos(a) * r, Math.sin(a) * r]); }
  parkPath.push(ribbon(ring, 3.4, pathMat));
  for (let k = 0; k < 5; k++) {
    const a0 = 0.5 + k * Math.PI * 2 / 5, pts = [];
    for (let d = 38; d <= BOUND - 6; d += 6) { const a = a0 + Math.sin(d * 0.03 + k) * 0.18; pts.push([Math.cos(a) * d, Math.sin(a) * d]); }
    parkPath.push(ribbon(pts, 2.8, pathMat));
  }
  const pathD = (x, z) => { let m = 1e9; for (const s of parkPath) for (let i = 0; i < s.length; i += 2) { const d = (s[i][0] - x) ** 2 + (s[i][1] - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  // --- lavičky, koše a lampy podél okruhu ---
  for (let i = 0; i < 64; i += 4) {
    const [x, z] = ring[i], a = Math.atan2(z, x), ox = Math.cos(a) * 3, oz = Math.sin(a) * 3;
    if (i % 8 === 0) { if (spotFree(x + ox, z + oz, 1.2)) { bench(x + ox, z + oz, -a + Math.PI / 2 + Math.PI); const bx = x + ox + Math.cos(a + 1.57) * 1.6, bz = z + oz + Math.sin(a + 1.57) * 1.6; trashBin(bx, bz); } }
    else if (spotFree(x - ox * 0.9, z - oz * 0.9, 0.6)) lamp(x - ox * 0.9, z - oz * 0.9);
  }
  // --- živé ploty podél části okruhu ---
  const hedges = [];
  for (let i = 0; i < 64; i++) {
    if ((i % 16) > 9) continue;
    const [x1, z1] = ring[i], [x2, z2] = ring[i + 1], a = Math.atan2(z1, x1), cx = (x1 + x2) / 2 + Math.cos(a) * 5.2, cz = (z1 + z2) / 2 + Math.sin(a) * 5.2;
    if (!spotFree(cx, cz, 0.8)) continue;
    const len = Math.hypot(x2 - x1, z2 - z1) + 0.3;
    hedges.push({ x: cx, z: cz, y: H(cx, cz) + 0.5, sx: len, sy: 1.15, sz: 0.9, ry: -Math.atan2(z2 - z1, x2 - x1) });
    addCircle(cx, cz, 0.55, H(cx, cz) + 1.1, 'hedge');
  }
  scatter(new THREE.BoxGeometry(1, 1, 1), PD.hedge, hedges, { shadow: true });
  // --- plot po obvodu (litinový, se sloupky) ---
  const B = BOUND + 0.5, posts = [], rails = [], pillars = [];
  for (const [ax, az, horiz] of [[0, -B, 1], [0, B, 1], [-B, 0, 0], [B, 0, 0]]) {
    for (let t = -B; t <= B; t += 1.6) { const x = horiz ? t : ax, z = horiz ? az : t; posts.push({ x, z, y: H(x, z) + 0.9, sx: 0.05, sy: 1.8, sz: 0.05 }); }
    for (let t = -B; t < B; t += 8) {
      const x = horiz ? t + 4 : ax, z = horiz ? az : t + 4, y = H(x, z);
      for (const yy of [0.35, 1.55]) rails.push({ x, z, y: y + yy, sx: horiz ? 8.1 : 0.06, sy: 0.07, sz: horiz ? 0.06 : 8.1 });
    }
    for (let t = -B; t <= B; t += 24) { const x = horiz ? t : ax, z = horiz ? az : t; pillars.push({ x, z, y: H(x, z) + 1.1, sx: 0.6, sy: 2.4, sz: 0.6 }); }
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  scatter(box, PD.iron, posts); scatter(box, PD.iron, rails); scatter(box, PD.pillar, pillars, { shadow: true });
  // --- keře u stromů ---
  const bushes = [];
  for (const c of colliders) if (c.kind === 'tree' && srnd() < 0.55) for (let k = 0; k < 2; k++) {
    const a = sr(0, 6.28), d = sr(1.2, 2.6), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, s = sr(0.5, 1.1);
    bushes.push({ x, z, y: H(x, z) + s * 0.35, s, sy: 0.7, ry: sr(0, 6), c: _scC.setHSL(sr(0.24, 0.32), sr(0.35, 0.5), sr(0.12, 0.2)).clone() });
  }
  scatter(bushG, bushMat, bushes, { shadow: true });
  // --- tráva v trsech (mimo cesty a střed) ---
  const tufts = [], flowers = [], N = hi ? 26000 : 6000, GR = 115;
  for (let i = 0; tufts.length < N && i < N * 3; i++) {
    const cx = sr(-GR, GR), cz = sr(-GR, GR);
    if (Math.hypot(cx, cz) < 11 || pathD(cx, cz) < 2.2) continue;
    const n = 3 + Math.floor(srnd() * 8), hue = sr(0.2, 0.3);
    for (let k = 0; k < n; k++) {
      const x = cx + sr(-1.4, 1.4), z = cz + sr(-1.4, 1.4);
      tufts.push({ x, z, y: H(x, z) - 0.03, s: sr(0.8, 1.35), sy: sr(0.8, 1.3), ry: sr(0, 6.28), c: _scC.setHSL(hue + sr(-0.02, 0.02), sr(0.35, 0.55), sr(0.16, 0.26)).clone() });
    }
    if (srnd() < 0.12) { const fc = [0xf0f0e0, 0xffd84a, 0xb07aff, 0xff7aa8][Math.floor(srnd() * 4)]; for (let k = 0; k < 6; k++) { const x = cx + sr(-1.2, 1.2), z = cz + sr(-1.2, 1.2); flowers.push({ x, z, y: H(x, z), s: sr(0.8, 1.3), c: fc }); } }
  }
  scatter(hi ? tuftG : tuftLowG, grassMat, tufts);
  scatter(flowerG, flowerMat, flowers);
  // --- kontejnery na odpad, kreslené stromy, vraky ---
  propScatter('TrashContainer', 6, BOUND - 20, 1.5, { minR: 20 });
  propScatter('Debris_Tires', 5, BOUND - 20); propScatter('TrafficCone', 10, 60, 1.5);
  for (const t of ['Tree_1', 'Tree_2', 'Tree_3', 'Tree_4']) propScatter(t, 8, BOUND - 12, sr(1.3, 1.7), { minR: 24, hf: 1 });
  // --- kamínky a spadané větvičky ---
  scatter(pebbleG, pebbleMat, freePts(hi ? 500 : 200, 0.3, (x, z) => (pathD(x, z) < 2.5 ? null : { x, z, y: H(x, z), s: sr(0.06, 0.2), sy: 0.6, ry: sr(0, 6), c: _scC.setHSL(0.1, 0.05, sr(0.25, 0.45)).clone() })));
}
function trashBin(x, z) {
  const y = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.85, 12, 1, true), PD.bin); m.material.side = THREE.DoubleSide;
  m.position.set(x, y + 0.42, z); solid(m, 'metal');
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 6, 14), PD.iron); rim.rotation.x = Math.PI / 2; rim.position.set(x, y + 0.85, z); world.add(rim);
  addCircle(x, z, 0.3, y + 0.85, 'bin');
}

/* ---------------- POUŠŤ ---------------- */
function desertDetail() {
  const hi = HIGH();
  // kamínky, suché trsy, střepy
  scatter(pebbleG, pebbleMat, freePts(hi ? 900 : 350, 0.35, (x, z) => ({ x, z, y: H(x, z), s: sr(0.05, 0.22), sy: sr(0.4, 0.8), ry: sr(0, 6), c: _scC.setHSL(sr(0.07, 0.1), sr(0.25, 0.4), sr(0.45, 0.65)).clone() })));
  const dry = freePts(hi ? 700 : 260, 0.4, (x, z) => ({ x, z, y: H(x, z) - 0.02, s: sr(0.6, 1.2), ry: sr(0, 6), c: _scC.setHSL(sr(0.1, 0.14), sr(0.35, 0.55), sr(0.42, 0.6)).clone() }));
  scatter(tuftDryG, grassMat, dry);
  // drobné rekvizity v ulicích
  propScatter('ExplodingBarrel', 10, BOUND - 6); propScatter('GasTank', 5, BOUND - 6); propScatter('CardboardBoxes_3', 6, BOUND - 6);
  propScatter('Pallet', 8, BOUND - 6, 1.5, { collide: false }); propScatter('Pallet_Broken', 5, BOUND - 6, 1.5, { collide: false });
  propScatter('Debris_Tires', 4, BOUND - 6); propScatter('Debris_BrokenCar', 3, BOUND - 10); propScatter('TrashContainer', 4, BOUND - 6);
  propScatter('TrafficCone', 8, BOUND - 6, 1.5); propScatter('Debris_Pile', 6, BOUND - 6, 1.5, { collide: false });
  // keříky u zdí (pouštní)
  scatter(bushG, bushMat, freePts(hi ? 70 : 30, 0.8, (x, z) => { const s = sr(0.3, 0.6); return { x, z, y: H(x, z) + s * 0.3, s, sy: 0.65, ry: sr(0, 6), c: _scC.setHSL(sr(0.2, 0.26), 0.3, sr(0.2, 0.28)).clone() }; }), { shadow: true });
}

/* ---------------- ZÁKLADNA ---------------- */
const hescoTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#b8a27a'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '90,70,45' : '230,215,180'},${R() * 0.3})`; g.fillRect(R() * s, R() * s, 2, 2); }
  g.strokeStyle = 'rgba(70,72,70,.85)'; g.lineWidth = 1.5;
  for (let i = 0; i <= s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  g.fillStyle = 'rgba(40,40,40,.5)'; g.fillRect(0, 0, 3, s); g.fillRect(s - 3, 0, 3, s);
}, 1, 1);
const campTex = canvasTex(128, (g, s) => { // maskovací síť
  g.clearRect(0, 0, s, s);
  for (let i = 0; i < 140; i++) { g.fillStyle = ['#4d5a32', '#6b6a3e', '#3a4428', '#7d6e48'][Math.floor(R() * 4)]; g.beginPath(); g.ellipse(R() * s, R() * s, 4 + R() * 9, 3 + R() * 6, R() * 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(40,40,30,.9)'; g.lineWidth = 1; for (let i = 0; i <= s; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
}, 3, 3);
const canvasTentTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#5c6440'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '30,35,20' : '120,125,90'},${R() * 0.18})`; g.fillRect(R() * s, R() * s, 2, 3); }
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 2, s);
}, 2, 1);
const BD = {
  hesco: new THREE.MeshStandardMaterial({ map: hescoTex, roughness: 0.95 }),
  net: new THREE.MeshStandardMaterial({ map: campTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }),
  tent: new THREE.MeshStandardMaterial({ map: canvasTentTex, roughness: 0.95, side: THREE.DoubleSide }),
  lightHead: new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffe0a0, emissiveIntensity: 2.5 }),
  wood: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.9 }),
};
function hescoLine(x, z, n, horiz) {
  const y0 = H(x, z), list = [];
  for (let i = 0; i < n; i++) { const px = horiz ? x + (i - (n - 1) / 2) * 1.12 : x, pz = horiz ? z : z + (i - (n - 1) / 2) * 1.12; list.push({ x: px, z: pz, y: H(px, pz) + 0.68, sx: 1.08, sy: 1.4, sz: 1.08, ry: sr(-0.03, 0.03) }); }
  scatter(new THREE.BoxGeometry(1, 1, 1), BD.hesco, list, { shadow: true });
  const hw = horiz ? n * 0.56 : 0.56, hd = horiz ? 0.56 : n * 0.56;
  addBox(x, z, hw, hd, y0 + 1.4, 'hesco');
  const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 1.4, hd * 2), BD.hesco); m.visible = false; m.position.set(x, y0 + 0.7, z); m.userData.surf = 'dirt'; world.add(m); solidMeshes.push(m); // pro zásahy
}
function floodlight(x, z) {
  const y = H(x, z);
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 7, 8), BM.steel); p.position.set(x, y + 3.5, z); solid(p, 'metal');
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), BM.steel); bar.position.set(x, y + 7, z); world.add(bar);
  for (const s of [-0.55, 0.55]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.22), BD.lightHead); h.position.set(x + s, y + 6.75, z); h.rotation.x = 0.5; world.add(h); }
  addCircle(x, z, 0.2, 999, 'lamp');
  const pool = groundDecal(x, z, 7, M.lightPool.clone()); pool.material.opacity = 0.12;
}
function tent(x, z, rot) {
  const y = H(x, z), g = new THREE.Group(), L = 5, W = 3.6, Ht = 2.4;
  const shape = new THREE.Shape(); shape.moveTo(-W / 2, 0); shape.lineTo(0, Ht); shape.lineTo(W / 2, 0); shape.lineTo(-W / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false }); geo.translate(0, 0, -L / 2);
  const m = new THREE.Mesh(geo, BD.tent); m.castShadow = m.receiveShadow = true; m.userData.surf = 'dirt'; g.add(m); solidMeshes.push(m);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.6), new THREE.MeshBasicMaterial({ color: 0x141810 })); door.position.set(0, 0.8, L / 2 + 0.01); g.add(door);
  g.position.set(x, y - 0.05, z); g.rotation.y = rot; world.add(g);
  const sw = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, sw ? L / 2 : W / 2, sw ? W / 2 : L / 2, y + Ht * 0.8, 'tent');
}
function campNet(x, z, w, d, h) {
  const y = H(x, z);
  const g = new THREE.PlaneGeometry(w, d, 8, 8); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getZ(i) / d * 2; p.setY(i, -(Math.max(Math.abs(u), Math.abs(v)) ** 2) * 0.8 + sr(-0.15, 0.15)); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, BD.net); m.position.set(x, y + h, z); m.castShadow = true; m.receiveShadow = true; world.add(m);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = x + sx * (w / 2 - 0.3), pz = z + sz * (d / 2 - 0.3); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h - 0.6, 6), BD.wood); pole.position.set(px, H(px, pz) + (h - 0.6) / 2, pz); world.add(pole); addCircle(px, pz, 0.1, 999, 'pole'); }
}
function watchtower(x, z) {
  const y = H(x, z), top = y + 5.2;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.4, 0.22), BD.wood); l.position.set(x + sx * 1.3, y + 2.7, z + sz * 1.3); solid(l, 'wood'); }
  for (const yy of [1.6, 3.4]) for (const [dx, dz, w, d] of [[0, -1.3, 2.8, 0.1], [0, 1.3, 2.8, 0.1], [-1.3, 0, 0.1, 2.8], [1.3, 0, 0.1, 2.8]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), BD.wood); b.position.set(x + dx, y + yy, z + dz); b.rotation[w > 1 ? 'z' : 'x'] = 0.6; world.add(b); }
  const side = z>0 ? -1 : 1;
  platform(x, z, 3.4, 3.4, top, BD.wood, 0.2).surface='wood';
  for (const [dx, dz, w, d] of [[0, -1.65, 3.4, 0.12], [0, 1.65, 3.4, 0.12], [-1.65, 0, 0.12, 3.4], [1.65, 0, 0.12, 3.4]]) {
    if (dz*side>0) continue;
    const wl = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, d), BD.hesco); wl.position.set(x + dx, top + 0.5, z + dz); solid(wl, 'dirt'); addBox(x + dx, z + dz, w / 2, d / 2, top + 1.0, 'wall').bottom=top; }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.1, 4), BD.tent); roof.position.set(x, top + 2.9, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; world.add(roof);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), BD.wood); p.position.set(x + sx * 1.55, top + 1.2, z + sz * 1.55); world.add(p); }
  for (const sx of [-1,1]) for (const sz of [-1,1]) addBox(x+sx*1.3,z+sz*1.3,0.11,0.11,top,'tower');
  const start = z+side*(1.7+11.5*0.55);
  stairs(x,start,0,-side,12,1.3,(top-H(x,start))/12,0.55,BD.wood);
}
function baseDetail() {
  const hi = HIGH();
  // hesco valy – kryt na otevřeném prostranství
  hescoLine(-8, -40, 6, true); hescoLine(8, 40, 6, true); hescoLine(-38, 10, 5, false); hescoLine(38, -12, 5, false); hescoLine(20, -30, 4, true); hescoLine(-20, 30, 4, true);
  // stany a maskovací sítě
  tent(-30, -48, 0); tent(-22, -48, 0); tent(30, 48, Math.PI); tent(22, 48, Math.PI);
  campNet(26, -14, 10, 8, 3.2); campNet(-28, 14, 9, 9, 3.0);
  // strážní věže v rozích
  watchtower(-50, -66); watchtower(50, 66);
  // světlomety
  for (const [x, z] of [[-30, -30], [30, 30], [0, -46], [0, 46], [-40, 40], [40, -40]]) if (spotFree(x, z, 0.6)) floodlight(x, z);
  // kontejnerové stavby a vodárny po okrajích kaňonu
  propAt('Structure_4', [[-36, 34, 0], [-36, 40, 0]]);
  propAt('Structure_2', [[34, -34, Math.PI], [36, -40, Math.PI]]);
  propAt('Structure_1', [[-40, -20, Math.PI / 2], [-42, -26, Math.PI / 2]]);
  propAt('Structure_3', [[40, 22, -Math.PI / 2], [42, 26, -Math.PI / 2]]);
  propAt('WaterTank_Platform', [[-28, 52], [-32, 50], [28, -52]]); propAt('WaterTank_Platform', [[30, -50], [26, -54]]);
  // ploty a zátarasy u vjezdů
  for (const sgn of [-1, 1]) { propAt('Barrier_Fixed', [[-10, sgn * 44, 0]]); propAt('Barrier_Large', [[10, sgn * 44, 0]]); propAt('MetalFence', [[-30, sgn * 44, 0]]); propAt('MetalFence', [[30, sgn * 44, 0]]); }
  propAt('SackTrench', [[-12, -18, 0]]); propAt('SackTrench', [[12, 18, Math.PI]]); propAt('SackTrench', [[30, 4, Math.PI / 2]]); propAt('SackTrench_Small', [[-30, -4, -Math.PI / 2]]);
  // pouliční světla podél cesty
  for (let z = -36; z <= 36; z += 18) propAt('StreetLight', [[-8, z, Math.PI / 2], [-9, z + 2, Math.PI / 2]], 0, 1.5, { collide: false });
  // vraky, pneumatiky, palety, bedny, sudy, kužely
  propScatter('Debris_BrokenCar', 3, 48); propScatter('Debris_Tires', 6, 50); propScatter('Container_Small', 3, 46); propScatter('Container_Long', 2, 44);
  propScatter('Crate', 10, 50); propScatter('CardboardBoxes_3', 4, 50); propScatter('ExplodingBarrel', 10, 50); propScatter('GasTank', 4, 50);
  propScatter('TrashContainer', 3, 50); propScatter('Pipes', 3, 48);
  propScatter('Pallet', 8, 50, 1.5, { collide: false }); propScatter('Pallet_Broken', 6, 50, 1.5, { collide: false }); propScatter('Debris_Pile', 6, 50, 1.5, { collide: false }); propScatter('TrafficCone', 12, 50, 1.5);
  // drobnosti po zemi
  scatter(pebbleG, pebbleMat, freePts(hi ? 700 : 280, 0.35, (x, z) => ({ x, z, y: H(x, z), s: sr(0.05, 0.25), sy: sr(0.4, 0.8), ry: sr(0, 6), c: _scC.setHSL(sr(0.06, 0.09), sr(0.2, 0.35), sr(0.3, 0.5)).clone() }), 56));
  scatter(tuftDryG, grassMat, freePts(hi ? 500 : 200, 0.4, (x, z) => ({ x, z, y: H(x, z) - 0.02, s: sr(0.6, 1.1), ry: sr(0, 6), c: _scC.setHSL(sr(0.1, 0.13), sr(0.3, 0.45), sr(0.4, 0.55)).clone() }), 56));
}
MAPS.park.detail = parkDetail; MAPS.desert.detail = desertDetail; MAPS.base.detail = baseDetail;

