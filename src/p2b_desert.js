
/* =====================================================================
   MAPA 2: POUŠTNÍ MĚSTO (den)
   ===================================================================== */
function Hdesert(x, z) {
  const r = Math.max(Math.abs(x), Math.abs(z));
  const inTown = Math.sin(x * 0.05) * Math.cos(z * 0.043) * 0.25 + Math.sin((x - z) * 0.11) * 0.08;
  if (r < 92) return inTown;
  const k = Math.min(1, (r - 92) / 40);
  return inTown + k * k * (6 + Math.sin(x * 0.03 + 1) * Math.cos(z * 0.027) * 5 + Math.sin(x * 0.09) * 1.5);
}
const dSandTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#efdcb4'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) { // vlnky
    const y0 = R() * s; g.strokeStyle = `rgba(150,110,60,${0.05 + R() * 0.08})`; g.lineWidth = 1 + R() * 2; g.beginPath();
    for (let x = 0; x <= s; x += 8) { const y = y0 + Math.sin(x * 0.05 + y0) * 4; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  }
  for (let i = 0; i < 6000; i++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(120,85,40,${R() * 0.2})` : `rgba(255,250,235,${R() * 0.25})`; g.fillRect(R() * s, R() * s, 1 + R() * 2, 1 + R() * 2); }
}, 70);
function blockTex(base, mortar, rows, plaster) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    const bh = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 0.5 : 0, bw = s / 3;
      for (let c = -1; c < 4; c++) {
        const x = (c + off) * bw;
        g.fillStyle = `hsla(${32 + R() * 8},${30 + R() * 15}%,${plaster ? 70 + R() * 10 : 55 + R() * 15}%,${plaster ? 0.12 : 0.45})`;
        g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
        if (!plaster) { g.strokeStyle = mortar; g.lineWidth = 3; g.strokeRect(x, r * bh, bw, bh); }
      }
    }
    for (let i = 0; i < 7000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(90,60,30,.13)' : 'rgba(255,245,225,.12)'; g.fillRect(R() * s, R() * s, 2, 2); }
    if (plaster) { // odloupnutá omítka a praskliny
      for (let i = 0; i < 5; i++) {
        const x = R() * s, y = R() * s, w = 20 + R() * 50, h = 14 + R() * 30;
        g.fillStyle = 'rgba(170,120,80,.55)'; g.beginPath(); g.ellipse(x, y, w / 2, h / 2, R(), 0, 7); g.fill();
        g.strokeStyle = 'rgba(120,80,50,.6)'; g.lineWidth = 1;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x - w / 3, y - h / 4 + k * h / 4); g.lineTo(x + w / 3, y - h / 4 + k * h / 4); g.stroke(); }
      }
      g.strokeStyle = 'rgba(90,60,40,.45)';
      for (let i = 0; i < 6; i++) { let x = R() * s, y = R() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += R() * 16 - 8; y += R() * 14; g.lineTo(x, y); } g.stroke(); }
    }
  });
}
const sandstoneTex = blockTex('#cfae7c', 'rgba(120,90,55,.55)', 8, false);
const plasterTex = blockTex('#e6d3ae', '', 8, true);
const ochreTex = blockTex('#d2a265', '', 8, true);
const woodPlankTex = canvasTex(128, (g, s) => {
  for (let x = 0; x < s; x += 21) { g.fillStyle = `hsl(25,${35 + R() * 15}%,${22 + R() * 10}%)`; g.fillRect(x, 0, 21, s); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, 0, 2, s); }
  for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(R() * s, R() * s, 1, 6 + R() * 20); }
});
function stripeTex(c1, c2) { return canvasTex(64, (g, s) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * 8, 0, 8, s); } }); }
const DM = {
  sand: new THREE.MeshStandardMaterial({ map: dSandTex, vertexColors: true, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ map: sandstoneTex, roughness: 0.95 }),
  plaster: new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.95 }),
  ochre: new THREE.MeshStandardMaterial({ map: ochreTex, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ map: woodPlankTex, roughness: 0.85 }),
  window: new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.7 }),
  beam: new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.9 }),
  cloth: [stripeTex('#b8322a', '#e8dcc0'), stripeTex('#2a5ab8', '#e8dcc0'), stripeTex('#2f8a3a', '#f0e0a0')].map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide })),
  palmTrunk: new THREE.MeshStandardMaterial({ map: barkTex, color: 0xc8a070, roughness: 1 }),
  palmLeaf: new THREE.MeshStandardMaterial({ color: 0x4f8a2a, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }),
  barrel: new THREE.MeshStandardMaterial({ color: 0x3a5f8a, roughness: 0.5, metalness: 0.6 }),
  barrelRed: new THREE.MeshStandardMaterial({ color: 0x9a2a20, roughness: 0.5, metalness: 0.6 }),
  carPaint: new THREE.MeshStandardMaterial({ color: 0xc8b896, roughness: 0.6, metalness: 0.4 }),
  sill: new THREE.MeshStandardMaterial({ color: 0xd8c8a4, roughness: 0.9 }),
  shutter: new THREE.MeshStandardMaterial({ map: woodPlankTex, roughness: 0.8 }),
  tank: new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5, metalness: 0.3 }),
  ac: new THREE.MeshStandardMaterial({ color: 0xcfd2d4, roughness: 0.5, metalness: 0.4 }),
  mountain: new THREE.MeshStandardMaterial({ color: 0xc49a68, roughness: 1, flatShading: true }),
  water: new THREE.MeshStandardMaterial({ color: 0x2a6a7a, roughness: 0.1, metalness: 0.3 }),
};
const stoneMats = [DM.stone, DM.plaster, DM.ochre];

/* box s UV v metrech → textura se opakuje rovnoměrně na velkých stěnách */
function boxUV(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
/* instancované detaily (okna, dveře, trámy) */
let dInst = null;
function instAdd(kind, x, y, z, sx, sy, sz, ry = 0, col) { (dInst[kind] || (dInst[kind] = [])).push([x, y, z, sx, sy, sz, ry, col]); }
function instFlush() {
  const bx = new THREE.BoxGeometry(1, 1, 1);
  const geos = { window: bx, door: bx, beam: new THREE.CylinderGeometry(0.5, 0.5, 1, 6).rotateX(Math.PI / 2), lintel: bx, sill: bx, shutter: bx, tank: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), ac: bx };
  const mats = { window: DM.window, door: DM.wood, beam: DM.beam, lintel: DM.beam, sill: DM.sill, shutter: DM.shutter, tank: DM.tank, ac: DM.ac };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), s = new V3();
  for (const k in dInst) {
    const arr = dInst[k]; if (!arr.length) continue;
    const im = new THREE.InstancedMesh(geos[k], mats[k], arr.length);
    const cc = new THREE.Color();
    arr.forEach((a, i) => { p.set(a[0], a[1], a[2]); q.setFromEuler(e.set(0, a[6], 0)); s.set(a[3], a[4], a[5]); im.setMatrixAt(i, m4.compose(p, q, s)); if (a[7] !== undefined) im.setColorAt(i, cc.set(a[7])); });
    im.castShadow = k === 'beam' || k === 'tank' || k === 'ac' || k === 'shutter'; im.receiveShadow = true; world.add(im);
  }
}

/* budova: blok s okny, dveřmi a trámy pod střechou */
function bld(x, z, w, d, h, o = {}) {
  const base = Math.min(H(x - w / 2, z - d / 2), H(x + w / 2, z + d / 2), H(x, z)) - 0.4, gy = H(x, z), top = gy + h;
  const mat = o.mat || stoneMats[Math.floor(srnd() * 3)];
  const m = new THREE.Mesh(boxUV(w, top - base, d), mat);
  m.position.set(x, (top + base) / 2, z); solid(m, 'concrete');
  addBox(x, z, w / 2, d / 2, top, 'wall');
  // atika
  const pt = 0.25, ph = 0.6;
  for (const [px, pz, pw, pd] of [[x, z - d / 2 + pt / 2, w, pt], [x, z + d / 2 - pt / 2, w, pt], [x - w / 2 + pt / 2, z, pt, d], [x + w / 2 - pt / 2, z, pt, d]]) {
    if (o.westStairs && px<x) {
      const len = (d-1.8)/2;
      for (const sign of [-1,1]) {
        const part = new THREE.Mesh(boxUV(pt,ph,len),mat);
        part.position.set(px,top+ph/2,z+sign*(len/2+0.9));
        part.castShadow=true; world.add(part);
      }
      continue;
    }
    const a = new THREE.Mesh(boxUV(pw, ph, pd), mat); a.position.set(px, top + ph / 2, pz); a.castShadow = true; world.add(a);
  }
  // fasády: okna, dveře, trámy
  const floors = Math.max(1, Math.floor((h - 0.5) / 3.2));
  const faces = [[0, -1, w, 0], [0, 1, w, Math.PI], [-1, 0, d, Math.PI / 2], [1, 0, d, -Math.PI / 2]];
  let doorDone = !!o.noDoor;
  for (const [nx, nz, len, ry] of faces) {
    const fx = x + nx * (w / 2 + 0.04), fz = z + nz * (d / 2 + 0.04);
    const n = Math.floor(len / 3.2);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5, px = fx + (nz ? t * len : 0), pz = fz + (nx ? t * len : 0);
      for (let f = 0; f < floors; f++) {
        if (f === 0 && !doorDone && srnd() < 0.3) { doorDone = true; instAdd('door', px, gy + 1.2, pz, nz ? 1.4 : 0.12, 2.4, nz ? 0.12 : 1.4); continue; }
        if (srnd() < 0.35) continue;
        const wy = gy + 1.9 + f * 3.2;
        instAdd('window', px, wy, pz, nz ? 0.9 : 0.12, 1.2, nz ? 0.12 : 0.9);
        instAdd('lintel', px + nx * 0.06, wy + 0.68, pz + nz * 0.06, nz ? 1.3 : 0.2, 0.16, nz ? 0.2 : 1.3);
        instAdd('sill', px + nx * 0.08, wy - 0.66, pz + nz * 0.08, nz ? 1.15 : 0.24, 0.1, nz ? 0.24 : 1.15);
        if (srnd() < 0.45) { const sc = [0x2f6a8a, 0x3f7a4a, 0x8a4a2a, 0x6a8aa0, 0x9a7a4a][Math.floor(srnd() * 5)]; for (const sd of [-1, 1]) instAdd('shutter', px + (nz ? sd * 0.72 : nx * 0.1), wy, pz + (nx ? sd * 0.72 : nz * 0.1), nz ? 0.5 : 0.06, 1.25, nz ? 0.06 : 0.5, 0, sc); }
        else if (f > 0 && srnd() < 0.3) instAdd('ac', px + nx * 0.35, wy - 0.95, pz + nz * 0.35, nz ? 0.8 : 0.55, 0.5, nz ? 0.55 : 0.8);
      }
      if (srnd() < 0.7) instAdd('beam', fx + nx * 0.35 + (nz ? t * len : 0), top - 0.45, fz + nz * 0.35 + (nx ? t * len : 0), 0.22, 0.22, 0.9, nx ? Math.PI / 2 : 0);
    }
  }
  // na střeše: nádrž na vodu / klimatizace
  if (!o.noRoof && w > 4 && d > 4 && srnd() < 0.55) {
    const rx = x + sr(-w / 2 + 1.5, w / 2 - 1.5), rz = z + sr(-d / 2 + 1.5, d / 2 - 1.5);
    if (srnd() < 0.6) { instAdd('tank', rx, top + 0.85, rz, 1.3, 1.5, 1.3); addCircle(rx, rz, 0.7, top + 1.6, 'tank'); }
    else { instAdd('ac', rx, top + 0.45, rz, 1.4, 0.9, 1.0); addBox(rx, rz, 0.7, 0.5, top + 0.9, 'ac'); }
  }
  return { top, mat };
}
/* zeď (osy x/z) */
function dWall(x1, z1, x2, z2, h, th = 0.8, mat = DM.stone) {
  const x = (x1 + x2) / 2, z = (z1 + z2) / 2, w = Math.abs(x2 - x1) || th, d = Math.abs(z2 - z1) || th;
  const base = Math.min(H(x1, z1), H(x2, z2), H(x, z)) - 0.4, top = H(x, z) + h;
  const m = new THREE.Mesh(boxUV(w, top - base, d), mat); m.position.set(x, (top + base) / 2, z); solid(m, 'concrete');
  addBox(x, z, w / 2, d / 2, top, 'wall');
}
/* oblouk – dva pilíře s kolizí + překlad bez kolize */
function arch(x, z, horiz, width, h = 5.5, mat = DM.stone) {
  const pw = 1.2, gy = H(x, z);
  for (const s of [-1, 1]) {
    const px = horiz ? x + s * (width / 2 + pw / 2) : x, pz = horiz ? z : z + s * (width / 2 + pw / 2);
    const m = new THREE.Mesh(boxUV(pw, h + 0.4, pw), mat); m.position.set(px, gy + h / 2 - 0.2, pz); solid(m, 'concrete');
    addBox(px, pz, pw / 2, pw / 2, gy + h, 'wall');
  }
  const L = width + pw * 2;
  const top = new THREE.Mesh(boxUV(horiz ? L : pw, 1.3, horiz ? pw : L), mat); top.position.set(x, gy + h + 0.25, z); top.castShadow = true; world.add(top); solidMeshes.push(top);
  // klenba (půlkruh)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(width / 2, 0.35, 6, 16, Math.PI), mat); ring.position.set(x, gy + h - width / 2 - 0.1, z); ring.rotation.y = horiz ? 0 : Math.PI / 2; ring.castShadow = true; world.add(ring);
}
/* schody na střechu (každý schod je kolizní box s výškou → dá se po nich vyjít) */
function stairs(x, z, dirX, dirZ, steps, width = 1.6, stepH = 0.42, stepD = 0.6, mat = DM.stone) {
  const gy = H(x, z);
  for (let i = 0; i < steps; i++) {
    const cx = x + dirX * i * stepD, cz = z + dirZ * i * stepD, top = gy + (i + 1) * stepH;
    const w = dirX ? stepD : width, d = dirZ ? stepD : width;
    const m = new THREE.Mesh(boxUV(w, top - gy + 0.3, d), mat); m.position.set(cx, (top + gy - 0.3) / 2, cz); solid(m, 'concrete');
    const stepBox = addBox(cx, cz, w / 2, d / 2, top, 'stairs');
    if (mat===BD.wood) stepBox.surface='wood';
  }
}
/* sklad – průchozí hala: obvodové zdi s vraty, střecha bez kolize */
function hall(x, z, w, d, h, doors) {
  const t = 0.8, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, gap = 7;
  const side = (key, a, b, fixed, horiz) => {
    if (doors.includes(key)) {
      const mid = (a + b) / 2;
      if (horiz) { dWall(a, fixed, mid - gap / 2, fixed, h, t, DM.ochre); dWall(mid + gap / 2, fixed, b, fixed, h, t, DM.ochre); }
      else { dWall(fixed, a, fixed, mid - gap / 2, h, t, DM.ochre); dWall(fixed, mid + gap / 2, fixed, b, h, t, DM.ochre); }
    } else if (horiz) dWall(a, fixed, b, fixed, h, t, DM.ochre); else dWall(fixed, a, fixed, b, h, t, DM.ochre);
  };
  side('n', x0, x1, z0, true); side('s', x0, x1, z1, true); side('w', z0, z1, x0, false); side('e', z0, z1, x1, false);
  const roof = new THREE.Mesh(boxUV(w + 1, 0.4, d + 1), DM.wood); roof.position.set(x, H(x, z) + h + 0.2, z); roof.castShadow = true; roof.receiveShadow = true; world.add(roof); solidMeshes.push(roof);
  for (let i = 1; i < 5; i++) { const b = new THREE.Mesh(boxUV(0.4, 0.5, d), DM.beam); b.position.set(x0 + i * w / 5, H(x, z) + h - 0.25, z); world.add(b); }
  // světlíky
  for (let i = 0; i < 3; i++) { const sky = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 3), new THREE.MeshBasicMaterial({ color: 0xfff4d8 })); sky.position.set(x - w / 4 + i * w / 4, H(x, z) + h - 0.02, z); world.add(sky); }
}
const barrels=[],fuelBand=new THREE.MeshBasicMaterial({color:0xffc833});
function barrel(x, z, red) {
  const gy = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 14), red ? DM.barrelRed : DM.barrel);
  m.position.set(x, gy + 0.6, z); solid(m, 'metal');
  const collider=addCircle(x,z,.45,gy+1.2,'barrel');
  if(red){
    m.userData.fuel=barrels.length;
    barrels.push({m,collider,spent:false});
    for(const y of [-.38,.38]){
      const band=new THREE.Mesh(new THREE.CylinderGeometry(.431,.431,.08,16),fuelBand);
      band.position.y=y;m.add(band);
    }
  }
}
function palm(x, z) {
  const gy = H(x, z), h = sr(6, 9), lean = sr(-0.25, 0.25), dir = sr(0, 6);
  let px = x, pz = z, py = gy;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2 - i * 0.012, 0.26 - i * 0.012, h / 6 + 0.05, 8), DM.palmTrunk);
    const k = i / 6; const ox = Math.cos(dir) * lean * k * k * 3, oz = Math.sin(dir) * lean * k * k * 3;
    seg.position.set(x + ox, gy + (i + 0.5) * h / 6, z + oz); seg.castShadow = true; world.add(seg); px = x + ox; pz = z + oz; py = gy + h;
  }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + sr(0, 0.3), leaf = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.6, 4, 1), DM.palmLeaf);
    leaf.scale.set(1, 1, 0.15); leaf.position.set(px + Math.cos(a) * 1.5, py - 0.3, pz + Math.sin(a) * 1.5);
    leaf.rotation.set(0, -a, 0); leaf.rotateZ(Math.PI / 2 + 0.35); leaf.castShadow = true; world.add(leaf);
  }
  addCircle(x, z, 0.3, 999, 'tree');
}
function stall(x, z, rot) {
  const gy = H(x, z), g = new THREE.Group(), cloth = DM.cloth[Math.floor(srnd() * 3)];
  for (const sx of [-1.3, 1.3]) for (const sz of [-0.9, 0.9]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), DM.beam); p.position.set(sx, 1.3, sz); g.add(p); }
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.3), cloth); roof.rotation.x = -Math.PI / 2 + 0.18; roof.position.y = 2.6; roof.castShadow = true; g.add(roof);
  const counter = new THREE.Mesh(boxUV(2.6, 0.9, 0.9), DM.wood); counter.position.set(0, 0.45, 0.5); counter.castShadow = true; g.add(counter); solidMeshes.push(counter); counter.userData.surf = 'wood';
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), new THREE.MeshStandardMaterial({ color: [0xff8a20, 0xd02020, 0x80c020, 0xf0d040][i] })); f.position.set(-0.9 + i * 0.6, 0.98, 0.5); g.add(f); }
  g.position.set(x, gy, z); g.rotation.y = rot; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5, ox = Math.sin(rot) * 0.5, oz = Math.cos(rot) * 0.5;
  addBox(x + ox, z + oz, swap ? 0.45 : 1.3, swap ? 1.3 : 0.45, gy + 0.9, 'crate');
}
function dCar(x, z, rot) {
  const g = new THREE.Group(), y = H(x, z);
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; m.userData.surf = 'metal'; g.add(m); solidMeshes.push(m); return m; };
  const paint = R() < 0.5 ? DM.carPaint : M.burnt;
  add(new THREE.BoxGeometry(4.2, 0.85, 1.9), paint, 0, 0.72, 0);
  add(new THREE.BoxGeometry(2.2, 0.7, 1.7), paint, -0.25, 1.48, 0);
  add(new THREE.BoxGeometry(2.0, 0.55, 1.72), M.glassDark, -0.25, 1.5, 0);
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14); wg.rotateX(Math.PI / 2);
  for (const sx of [-1.35, 1.35]) for (const sz of [-0.9, 0.9]) add(wg, M.tire, sx, 0.33, sz);
  g.position.set(x, y - 0.05, z); g.rotation.y = rot; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 0.95 : 2.1, swap ? 2.1 : 0.95, y + 1.85, 'car');
}
function well(x, z) {
  const gy = H(x, z);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 1.1, 20, 1, true), DM.stone); ring.material = DM.stone; ring.position.set(x, gy + 0.55, z); solid(ring, 'concrete');
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.2, 6, 24), DM.stone); rim.rotation.x = Math.PI / 2; rim.position.set(x, gy + 1.1, z); world.add(rim);
  const wtr = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), DM.water); wtr.rotation.x = -Math.PI / 2; wtr.position.set(x, gy + 0.7, z); world.add(wtr);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(boxUV(0.3, 3.2, 0.3), DM.wood); p.position.set(x + s * 2.2, gy + 1.6, z); solid(p, 'wood'); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.8, 6), DM.beam); bar.rotation.z = Math.PI / 2; bar.position.set(x, gy + 3.1, z); world.add(bar);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.4, 4), DM.wood); roof.position.set(x, gy + 3.9, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; world.add(roof);
  addCircle(x, z, 2.4, gy + 1.1, 'well');
}

function genDesert() {
  dInst = { window: [], door: [], beam: [] };
  const cA = new THREE.Color(0xf2dcae), cB = new THREE.Color(0xdcbf8a), cC = new THREE.Color(0xc9a46f);
  terrain = makeTerrain(620, 124, DM.sand, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.07 + Math.cos(z * 0.05) * 2));
    if (Math.max(Math.abs(x), Math.abs(z)) < 90 && Math.sin(x * 0.03) * Math.cos(z * 0.035) > 0.6) c.lerp(cC, 0.4);
    c.offsetHSL(0, 0, (R() - 0.5) * 0.03);
  });
  // hradby a nárožní věže
  const B = 90;
  dWall(-B, -B, B, -B, 7, 1.6); dWall(-B, B, B, B, 7, 1.6); dWall(-B, -B, -B, B, 7, 1.6); dWall(B, -B, B, B, 7, 1.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bld(sx * (B - 3), sz * (B - 3), 8, 8, 12, { mat: DM.stone, noDoor: true });

  // --- náměstí se studnou a čtyřmi oblouky ---
  bld(-13, -27, 16, 10, 6); bld(13, -27, 16, 10, 6.5);
  bld(-13, 27, 16, 10, 5.5); bld(13, 27, 16, 10, 6);
  bld(-27, -13, 10, 16, 6); bld(-27, 13, 10, 16, 7);
  bld(27, -13, 10, 16, 7); bld(27, 13, 10, 16, 5);
  const c1 = bld(-27, -27, 10, 10, 9, {westStairs:true}), c2 = bld(27, 27, 10, 10, 9);
  bld(27, -27, 10, 10, 8); bld(-27, 27, 10, 10, 8);
  stairs(-32.8, -15.45, 0, -1, 22, 1.6, (c1.top-H(-32.8,-15.45))/22, 0.55); // na věž SZ (z náměstí)
  arch(0, -22, true, 8.6); arch(0, 22, true, 8.6); arch(-22, 0, false, 8.6); arch(22, 0, false, 8.6);
  well(0, 0);
  palm(-14, -14); palm(14, -14); palm(-14, 14); palm(14, 14);
  stall(-12, 6, Math.PI / 2); stall(12, -6, -Math.PI / 2);
  crate(7, 12); crate(8.2, 12, 2); barrel(-8, -12); barrel(-7, -13, true);
  sandbags(-6, 16, 4, true); sandbags(6, -16, 4, true);

  // --- hlavní ulice na sever ---
  bld(-15, -42, 18, 12, 6); bld(-15, -60, 18, 12, 8);
  bld(15, -44, 18, 14, 7); const eastRoof = bld(15, -61, 18, 10, 5.5, {westStairs:true});
  stairs(5.3, -53.2, 0, -1, 14, 1.4, (eastRoof.top-H(5.3,-53.2))/14); // na střechu východní budovy
  arch(0, -52, true, 11.6, 6.5, DM.plaster);
  dCar(-3, -40, 0.1); crate(4.5, -47); crate(4.5, -48.3, 2); barrel(-4.5, -63); barrel(-4.8, -64.3, true);
  // severní dvůr
  sandbags(-12, -75, 6, true); sandbags(12, -75, 6, true); sandbags(0, -82, 5, true);
  crate(-25, -80, 2); crate(-26.3, -80); crate(25, -78); crate(25, -79.3, 2);
  dCar(-40, -76, Math.PI / 2); barrel(38, -82); barrel(39.2, -81, true); barrel(37, -80.5);
  palm(-6, -72); palm(30, -70);
  wall(-48, -74, 8, false, 3); wall(48, -74, 8, false, 3);

  // --- staré město (západ) – bloky domků s úzkými uličkami ---
  for (let gx = -82; gx <= -40; gx += 11) for (let gz = -82; gz <= 82; gz += 11) {
    if (gx > -45 && Math.abs(gz) < 40) continue;          // u náměstí nech prostor
    if (srnd() < 0.22) { if (srnd() < 0.5) crate(gx, gz, srnd() < 0.5 ? 2 : 1); else palm(gx, gz); continue; }
    const w = sr(6.5, 7.4), d = sr(6.5, 7.4), h = sr(3.8, 7.5);
    bld(gx, gz, w, d, h);
    if (h < 5.5 && srnd() < 0.35) stairs(gx + w / 2 + 0.5, gz - d / 2 + 0.6, 0, 1, Math.floor(h / 0.42), 1.1);
  }
  for (let i = 0; i < 14; i++) { const x = sr(-86, -36), z = sr(-86, 86); if (spotFree(x, z, 1)) barrel(x, z, srnd() < 0.3); }
  // průchod ze starého města na náměstí
  sandbags(-40, -6, 3, false); sandbags(-40, 6, 3, false);

  // --- východní dvůr s havarovaným UFO ---
  dWall(36, -40, 36, -6, 3.2); dWall(36, 6, 36, 40, 3.2);
  dWall(36, -40, 88, -40, 3.2, 0.8); dWall(36, 40, 88, 40, 3.2, 0.8);
  ufoWreck(62, 0);
  crystalCluster(52, -18); crystalCluster(74, 20); crystalCluster(70, -24);
  crate(46, 14); crate(46, 15.3, 2); crate(47.3, 14); crate(80, -8, 2); crate(80, -9.3);
  sandbags(44, -8, 4, false); sandbags(52, 28, 5, true); barrel(84, 30); barrel(83, 31.2, true);
  // --- sklady (SV a JV) ---
  hall(62, -64, 40, 28, 8, ['w', 's']);
  hall(62, 64, 40, 28, 8, ['w', 'n']);
  for (const sz of [-1, 1]) {
    crate(54, sz * 60, 2); crate(55.3, sz * 60, 2); crate(54, sz * 61.3); crate(70, sz * 66, 2); crate(70, sz * 64.7);
    crate(76, sz * 58); barrel(48, sz * 72); barrel(49.2, sz * 71, true); barrel(78, sz * 74);
    dCar(66, sz * 56, 0);
  }

  // --- trh na jihu (spawn hráče) ---
  bld(-24, 50, 14, 16, 6); bld(24, 50, 14, 16, 6.5);
  for (let i = 0; i < 4; i++) { stall(-9, 42 + i * 8, Math.PI / 2); stall(9, 42 + i * 8, -Math.PI / 2); }
  palm(-14, 76); palm(14, 76); palm(-34, 70); palm(34, 70);
  crate(-30, 82, 2); crate(-28.7, 82); crate(30, 82); barrel(22, 72); barrel(23.2, 73, true); dCar(40, 80, Math.PI / 2);
  bld(-40, 30, 8, 10, 5);

  // --- okolí: duny a hory ---
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + sr(0, 0.2), d = sr(260, 340), h = sr(40, 110);
    const m = new THREE.Mesh(new THREE.ConeGeometry(sr(50, 90), h, 6), DM.mountain);
    m.position.set(Math.cos(a) * d, H(Math.cos(a) * d, Math.sin(a) * d) + h / 2 - 5, Math.sin(a) * d); m.rotation.y = sr(0, 6); world.add(m);
  }
  for (let i = 0; i < 30; i++) { const a = sr(0, 6.28), d = sr(100, 200); palm(Math.cos(a) * d, Math.sin(a) * d); colliders.pop(); mapMarks.pop(); }
  instFlush();
}

/* =====================================================================
   VÝBĚR MAPY
   ===================================================================== */
const starsPts = sky.children.find((c) => c.isPoints);
const MAPS = {
  park: {
    name: 'PARK – NOC', sub: 'braň park za každou cenu', h: Hpark, tgrid: [640, 160], bound: 185, gen: genPark, spawn: [0, 0, Math.PI], droneH: [6, 9],
    look: { sky: [0x03040c, 0x120f2a, 0x1d1834], glow: 0x0f3b2c, stars: true, fog: [0x202c40, 0.009], exposure: 1.2, sun: [0xb9d3ff, 2.8], sunDir: [-70, 130, -60], disc: [0xdfe6ff, 0x8899ff, 30], hemi: [0x91a9df, 0x273b32, 0.95], bloom: [0.65, 0.85], beam: 1 },
  },
  desert: {
    name: 'POUŠTNÍ MĚSTO – DEN', sub: 'udrž město do posledního muže', h: Hdesert, tgrid: [620, 124], bound: 88.5, gen: genDesert, spawn: [0, 80, 0], droneH: [11, 14],
    look: { sky: [0x2f6fc4, 0x86b6e6, 0xe9d8b4], glow: 0x000000, stars: false, fog: [0xe8cda3, 0.0065], exposure: 1.05, sun: [0xffe6bd, 3.8], sunDir: [70, 120, 45], disc: [0xfffbe8, 0xffe7b0, 22], hemi: [0xb6d5ff, 0xb58a58, 0.9], bloom: [0.28, 0.97], beam: 0.5 },
  },
};
let MAP = MAPS.park;
let navDirty = true;
/* okolní světlo z oblohy (odrazy na kovu, měkčí stíny postav) */
const envPm = new THREE.PMREMGenerator(renderer);
const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, sdir: { value: new V3() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 ground; uniform vec3 sun; uniform vec3 sdir; varying vec3 vP;\n' +
    'void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, ground, smoothstep(0.0, 0.25, -h));\n' +
    ' c += sun * (pow(max(dot(vP, sdir), 0.0), 24.0) * 6.0 + pow(max(dot(vP, sdir), 0.0), 3.0) * 0.4); gl_FragColor = vec4(c, 1.0); }',
}));
const envScene = new THREE.Scene(); envScene.add(envSky);
let envRT = null;
function buildEnv(L) {
  const u = envSky.material.uniforms;
  u.top.value.setHex(L.sky[0]); u.mid.value.setHex(L.sky[2]).lerp(new THREE.Color(L.fog[0]), 0.5); u.ground.value.setHex(L.hemi[1]).multiplyScalar(0.8);
  u.sun.value.setHex(L.sun[0]).multiplyScalar(L.stars ? 0.15 : 1); u.sdir.value.set(...L.sunDir).normalize();
  if (envRT) envRT.dispose();
  envRT = envPm.fromScene(envScene, 0.02); scene.environment = envRT.texture; scene.environmentIntensity = L.env ?? 1.0;
}
function applyLook(L) {
  buildEnv(L);
  skyMat.uniforms.top.value.setHex(L.sky[0]); skyMat.uniforms.mid.value.setHex(L.sky[1]); skyMat.uniforms.bottom.value.setHex(L.sky[2]); skyMat.uniforms.glow.value.setHex(L.glow);
  if (starsPts) starsPts.visible = L.stars;
  scene.fog.color.setHex(L.fog[0]); scene.fog.density = L.fog[1];
  renderer.toneMappingExposure = L.exposure;
  moon.color.setHex(L.sun[0]); moon.intensity = L.sun[1]; MOON_OFF.set(...L.sunDir);
  moonDisc.material.color.setHex(L.disc[0]); moonGlow.material.color.setHex(L.disc[1]); moonDisc.scale.setScalar(L.disc[2] / 30);
  moonDisc.position.copy(MOON_OFF).normalize().multiplyScalar(900); moonGlow.position.copy(moonDisc.position);
  hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2];
  bloom.strength = L.bloom[0]; bloom.threshold = L.bloom[1];
  motherBeam.userData.k = L.beam;
}
function loadMap(id) {
  if (!MAPS[id]) id = 'park';
  MAP = MAPS[id]; MAP.id = id;
  world.traverse((o) => { if(o.isInstancedMesh)o.dispose(); if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  world.clear(); barrels.length=0;
  colliders.length = 0; solidMeshes.length = 0; mapMarks.length = 0; crystals.length = 0; flickerLamps.length = 0; fireEmitters.length = 0;
  curH = MAP.h; BOUND = MAP.bound; TGRID = MAP.tgrid || null;
  srnd = mulberry32({ park: 20261212, desert: 4242, base: 777 }[id] || 1);
  worldAnims.length = 0; EXTRA_POS.length = 0;
  MAP.gen();
  if (MAP.detail) MAP.detail();
  const extra=id==='park'?[[10,7],[-11,-6],[22,-10],[-24,14],[8,-13],[-8,14]]:
    id==='mall'?[[7.9,21],[-7.9,-21],[18,-8],[-18,8]]:[];
  for(const [x,z] of extra)if(spotFree(x,z,.65))barrel(x,z,true);
  dressMap();
  SFX.setEnv(MAP.id);
  staticShootables = [terrain, ...solidMeshes];
  applyLook(MAP.look);
  navDirty = true;
}
[crateGeo, trunkGeo, leafGeo, coneGeo, rockGeo, crystalGeo].forEach((g) => (g.userData.shared = true));
