/* =====================================================================
   DALŠÍ VĚCI DO MAP + ATMOSFÉRA (světlušky, prach, fontána, tržiště,
   heliport s vrtulníkem, radar, větrný rukáv)
   ===================================================================== */
let worldAnims = []; // (dt, t) => void, mažou se při načtení mapy
const EXTRA_POS = []; // pozice nových objektů (pro ladění)

/* ---------- okolní částice kolem hráče (opakují se v kvádru kolem kamery) ---------- */
const AMB = { pts: null, kind: '', n: 0 };
const ambMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { time: { value: 0 }, col: { value: new THREE.Color() }, size: { value: 1 }, blink: { value: 0 }, op: { value: 1 } },
  vertexShader: `attribute float ph; uniform float time; uniform float size; uniform float blink; varying float vA;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
      float b = blink > 0.5 ? smoothstep(0.3, 1.0, sin(time*1.7 + ph*6.28)*0.5+0.5) : 0.55 + 0.45*sin(time*0.7 + ph*6.28);
      vA = b; gl_PointSize = size * (300.0 / -mv.z) * (0.6 + 0.4*b); }`,
  fragmentShader: `uniform vec3 col; uniform float op; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(col, (1.0 - d*2.0) * vA * op); }`,
});
function setAmbient(kind) {
  if (AMB.pts) { scene.remove(AMB.pts); AMB.pts.geometry.dispose(); AMB.pts = null; }
  AMB.kind = kind; if (!kind) return;
  const n = HIGH() ? (kind === 'fireflies' ? 260 : 700) : (kind === 'fireflies' ? 120 : 300);
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), ph = new Float32Array(n), vel = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = sr(-30, 30); pos[i * 3 + 1] = sr(0.3, kind === 'fireflies' ? 4 : 9); pos[i * 3 + 2] = sr(-30, 30); ph[i] = R(); vel[i * 3] = sr(-0.3, 0.3); vel[i * 3 + 1] = sr(-0.1, 0.1); vel[i * 3 + 2] = sr(-0.3, 0.3); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const p = new THREE.Points(g, ambMat); p.frustumCulled = false; p.userData.vel = vel; AMB.n = n; AMB.pts = p; scene.add(p);
  const u = ambMat.uniforms;
  if (kind === 'fireflies') { u.col.value.setHex(0xc8ff6a); u.size.value = 0.16; u.blink.value = 1; u.op.value = 1; ambMat.blending = THREE.AdditiveBlending; }
  else if (kind === 'dust') { u.col.value.setHex(0xe8d2a8); u.size.value = 0.07; u.blink.value = 0; u.op.value = 0.55; ambMat.blending = THREE.NormalBlending; }
  else if (kind === 'embers') { u.col.value.setHex(0xffb060); u.size.value = 0.06; u.blink.value = 0; u.op.value = 0.6; ambMat.blending = THREE.AdditiveBlending; }
  ambMat.needsUpdate = true;
}
function updateAmbient(dt, t) {
  const p = AMB.pts; if (!p) return;
  ambMat.uniforms.time.value = t;
  const pos = p.geometry.attributes.position.array, vel = p.userData.vel, cx = camera.position.x, cz = camera.position.z, cy = camera.position.y;
  const wind = AMB.kind === 'dust' ? 2.2 : AMB.kind === 'embers' ? 0.6 : 0;
  for (let i = 0; i < AMB.n; i++) {
    const k = i * 3;
    if (AMB.kind === 'fireflies') { vel[k] += sr(-1, 1) * dt; vel[k + 1] += sr(-0.6, 0.6) * dt; vel[k + 2] += sr(-1, 1) * dt; vel[k] *= 0.99; vel[k + 1] *= 0.98; vel[k + 2] *= 0.99; }
    pos[k] += (vel[k] + wind) * dt; pos[k + 1] += (vel[k + 1] + (AMB.kind === 'embers' ? 0.25 : 0)) * dt; pos[k + 2] += (vel[k + 2] + wind * 0.4) * dt;
    // obal kolem kamery
    if (pos[k] - cx > 30) pos[k] -= 60; else if (pos[k] - cx < -30) pos[k] += 60;
    if (pos[k + 2] - cz > 30) pos[k + 2] -= 60; else if (pos[k + 2] - cz < -30) pos[k + 2] += 60;
    const gy = H(pos[k], pos[k + 2]), top = AMB.kind === 'fireflies' ? 4 : 10;
    if (pos[k + 1] < gy + 0.2) pos[k + 1] = gy + top; else if (pos[k + 1] > Math.max(gy, cy) + top) pos[k + 1] = gy + 0.3;
  }
  p.geometry.attributes.position.needsUpdate = true;
}

/* ---------- PARK: fontána, dětské hřiště, světlušky ---------- */
const XM = {
  asphalt: new THREE.MeshStandardMaterial({ roughness: 0.94, map: canvasTex(256, (g, size) => {
    const rnd = mulberry32(731);
    g.fillStyle = '#494b4e'; g.fillRect(0, 0, size, size);
    for (let i = 0; i < 18000; i++) {
      g.fillStyle = rnd() < 0.6 ? 'rgba(12,14,18,.42)' : 'rgba(205,198,185,.32)';
      g.fillRect(rnd() * size, rnd() * size, 1 + rnd(), 1 + rnd());
    }
  }, 4) }),
  stone: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xb8b0a0, roughness: 0.85 }),
  water: new THREE.MeshStandardMaterial({ color: 0x2a5a78, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75, emissive: 0x0a2030 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.5, metalness: 0.2 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.5, metalness: 0.2 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2f6fb0, roughness: 0.5, metalness: 0.2 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8a9098, roughness: 0.35, metalness: 0.85 }),
  rope: new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.9 }),
  wood: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.85 }),
  heli: new THREE.MeshStandardMaterial({ color: 0x4d5636, roughness: 0.55, metalness: 0.35 }),
  heliDark: new THREE.MeshStandardMaterial({ color: 0x23261c, roughness: 0.6, metalness: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.6 }),
  white: new THREE.MeshBasicMaterial({ color: 0xe8e8e0 }),
  sock: new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8, side: THREE.DoubleSide }),
};
function fountain(x, z) {
  EXTRA_POS.push(['fontana', x, z]);
  const y = H(x, z), g = new THREE.Group(); g.position.set(x, y, z); world.add(g);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.3, 8, 36), XM.stone); rim.rotation.x = Math.PI / 2; rim.position.y = 0.45; rim.castShadow = rim.receiveShadow = true; g.add(rim);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.4, 0.5, 36, 1, true), XM.stone); wall.position.y = 0.25; g.add(wall);
  const water = new THREE.Mesh(new THREE.CircleGeometry(3.05, 36), XM.water); water.rotation.x = -Math.PI / 2; water.position.y = 0.38; g.add(water);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 12), XM.stone); col.position.y = 0.8; col.castShadow = true; g.add(col);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.4, 0.35, 20), XM.stone); bowl.position.y = 1.7; bowl.castShadow = true; g.add(bowl);
  const bw = new THREE.Mesh(new THREE.CircleGeometry(1.1, 20), XM.water); bw.rotation.x = -Math.PI / 2; bw.position.y = 1.86; g.add(bw);
  addCircle(x, z, 3.5, y + 0.75, 'fountain'); addCircle(x, z, 0.6, y + 2, 'fountain');
  const sm = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.75, 24), XM.stone); sm.visible = false; sm.position.set(x, y + 0.37, z); sm.userData.surf = 'stone'; world.add(sm); solidMeshes.push(sm);
  // vodotrysk – částice
  let tt = 0;
  worldAnims.push((dt) => { tt += dt; if (tt < 0.05) return; tt = 0; if (camera.position.distanceTo(g.position) > 60) return;
    for (let i = 0; i < 3; i++) emit(smokeSys, tmpA.set(x + sr(-0.08, 0.08), y + 2.0, z + sr(-0.08, 0.08)), tmpB.set(sr(-1.2, 1.2), sr(2.2, 3.2), sr(-1.2, 1.2)), 0.12, 0.7, 0.35, COL.smokeLight, { a: 0.35, grav: 9 }); });
}
function playground(x, z, rot) {
  EXTRA_POS.push(['hriste', x, z]);
  const y = H(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; world.add(g);
  // houpačky
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), XM.red); a.position.set(-3 + s * 0.0, 1.25, s * 0.9); a.rotation.x = s * 0.25; g.add(a); const b = a.clone(); b.position.x = 0; g.add(b); }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), XM.red); top.rotation.z = Math.PI / 2; top.position.set(-1.5, 2.5, 0); g.add(top);
  for (const sx of [-2.4, -0.6]) {
    const sw = new THREE.Group(); sw.position.set(sx, 2.5, 0); g.add(sw);
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.9, 4), XM.rope); r.position.set(s * 0.22, -0.95, 0); sw.add(r); }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.25), XM.yellow); seat.position.y = -1.9; sw.add(seat);
    const ph = R() * 6; worldAnims.push((dt, t) => { sw.rotation.z = Math.sin(t * 0.9 + ph) * 0.12; });
  }
  // skluzavka
  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.4), XM.blue); tower.position.set(2.5, 1.6, 0); tower.castShadow = true; g.add(tower);
  for (const [lx, lz] of [[1.85, -0.65], [3.15, -0.65], [1.85, 0.65], [3.15, 0.65]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), XM.steel); l.position.set(lx, 0.8, lz); g.add(l); }
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 3.2), XM.yellow); slide.position.set(2.5, 0.85, 2.15); slide.rotation.x = 0.52; slide.castShadow = true; g.add(slide);
  for (let k = 0; k < 5; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.12), XM.steel); st.position.set(2.5, 0.3 * k + 0.25, -0.9 - (4 - k) * 0.18); g.add(st); }
  // kolize (zjednodušeně)
  const c = Math.cos(rot), sn = Math.sin(rot), P2 = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
  for (const [lx, lz, r] of [[-3, 0.9, 0.15], [-3, -0.9, 0.15], [0, 0.9, 0.15], [0, -0.9, 0.15], [2.5, 0, 0.8], [2.5, 1.5, 0.45], [2.5, 2.4, 0.45], [2.5, 3.3, 0.45]]) { const [px, pz] = P2(lx, lz); addCircle(px, pz, r, y + 2.6, 'play'); }
}

/* ---------- POUŠŤ: tržiště, šňůry s prádlem ---------- */
const awnTex = (a, b) => canvasTex(64, (g, s) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * s / 8, 0, s / 8, s); } }, 1, 1);
const AWN = [awnTex('#c0392b', '#f2e6c8'), awnTex('#2e86c1', '#f2e6c8'), awnTex('#27ae60', '#f5e3b3'), awnTex('#d68910', '#3b2a1a')].map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }));
const FRUIT = [0xd35400, 0xc0392b, 0xf1c40f, 0x27ae60, 0x8e44ad].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
function marketStall(x, z, rot) {
  EXTRA_POS.push(['stanek', x, z]);
  const y = H(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; world.add(g);
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.2), XM.wood); table.position.y = 0.85; table.castShadow = true; g.add(table);
  for (const [lx, lz] of [[-1.2, -0.5], [1.2, -0.5], [-1.2, 0.5], [1.2, 0.5]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), XM.wood); l.position.set(lx, 0.42, lz); g.add(l); }
  for (const [lx, lz, h] of [[-1.35, -0.75, 2.5], [1.35, -0.75, 2.5], [-1.35, 0.75, 2.1], [1.35, 0.75, 2.1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, h, 6), XM.wood); p.position.set(lx, h / 2, lz); g.add(p); }
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.8), AWN[Math.floor(srnd() * AWN.length)]); awn.position.set(0, 2.32, 0); awn.rotation.x = -Math.PI / 2 + 0.22; awn.castShadow = true; g.add(awn);
  marketFlags(g, x * 0.35 + z * 0.2);
  // bedýnky s ovocem
  for (let k = 0; k < 3; k++) {
    const cr = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.45), XM.wood); cr.position.set(-0.8 + k * 0.8, 1.02, 0); g.add(cr);
    const fm = FRUIT[Math.floor(srnd() * FRUIT.length)], fr = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 5), fm, 12);
    const m4 = new THREE.Matrix4(); for (let i = 0; i < 12; i++) fr.setMatrixAt(i, m4.makeTranslation(-0.8 + k * 0.8 + ((i % 4) - 1.5) * 0.13, 1.16 + Math.floor(i / 8) * 0.07, (Math.floor(i / 4) % 2 - 0.5) * 0.18));
    g.add(fr);
  }
  const c = Math.cos(rot), sn = Math.sin(rot);
  addBox(x, z, Math.abs(c) > 0.5 ? 1.35 : 0.65, Math.abs(c) > 0.5 ? 0.65 : 1.35, y + 1.1, 'stall');
  const sm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.2), XM.wood); sm.visible = false; sm.position.set(x, y + 0.5, z); sm.rotation.y = rot; sm.userData.surf = 'wood'; world.add(sm); solidMeshes.push(sm);
  void sn;
}
const CLOTH = [0xf5f5f0, 0x3a6ea5, 0xc0392b, 0xe8c547, 0x6c8e3c, 0xd6a2c8].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, side: THREE.DoubleSide }));
function laundryLine(x1, z1, x2, z2, h) {
  EXTRA_POS.push(['pradlo', (x1 + x2) / 2, (z1 + z2) / 2]);
  const y1 = H(x1, z1) + h, y2 = H(x2, z2) + h, L = Math.hypot(x2 - x1, z2 - z1);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, L, 4), XM.rope); line.position.set((x1 + x2) / 2, (y1 + y2) / 2 - 0.15, (z1 + z2) / 2); line.rotation.z = Math.PI / 2; line.rotation.y = -Math.atan2(z2 - z1, x2 - x1); world.add(line);
  const n = Math.floor(L / 0.9);
  for (let i = 1; i < n; i++) {
    const t = i / n, px = x1 + (x2 - x1) * t, pz = z1 + (z2 - z1) * t, sag = Math.sin(t * Math.PI) * 0.3;
    const w = sr(0.4, 0.7), hh = sr(0.5, 0.9);
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), CLOTH[Math.floor(srnd() * CLOTH.length)]);
    cl.position.set(px, y1 + (y2 - y1) * t - 0.15 - sag - hh / 2, pz); cl.rotation.y = -Math.atan2(z2 - z1, x2 - x1); cl.castShadow = true; world.add(cl);
    const ph = R() * 6; worldAnims.push((dt, tm) => { cl.rotation.x = Math.sin(tm * 2.2 + ph) * 0.18 + 0.1; });
  }
}

/* ---------- ZÁKLADNA: heliport, vrtulník, radar, větrný rukáv ---------- */
function helipad(x, z) {
  const y = H(x, z);
  padLights(x, y, z);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.2, 0.2, 40), XM.asphalt); pad.position.set(x, y + 0.08, z); pad.receiveShadow = true; world.add(pad);
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.0, 40), new THREE.MeshBasicMaterial({ color: 0xe0b020 })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.2, z); world.add(ring);
  for (const [w, d, ox] of [[0.6, 4, -1.3], [0.6, 4, 1.3], [2.0, 0.6, 0]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, d), XM.white); b.rotation.x = -Math.PI / 2; b.position.set(x + ox, y + 0.2, z); world.add(b); }
}
function helicopter(x, z, rot) {
  EXTRA_POS.push(['vrtulnik', x, z]);
  const y = H(x, z) + 0.2, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; world.add(g);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 2.6, 6, 14), XM.heli); body.rotation.z = Math.PI / 2; body.position.set(0, 1.55, 0); body.scale.set(1, 1, 0.85); g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), XM.glass); nose.rotation.z = -Math.PI / 2; nose.position.set(2.1, 1.6, 0); nose.scale.set(0.9, 1, 0.8); g.add(nose);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 4.6, 10), XM.heli); tail.rotation.z = Math.PI / 2; tail.position.set(-4.1, 1.9, 0); g.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.3, 0.1), XM.heli); fin.position.set(-6.2, 2.4, 0); fin.rotation.z = -0.3; g.add(fin);
  for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), XM.heliDark); sk.rotation.z = Math.PI / 2; sk.position.set(0.2, 0.12, s * 0.95); g.add(sk); for (const lx of [-0.8, 1.2]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), XM.heliDark); st.position.set(lx, 0.45, s * 0.85); st.rotation.x = s * 0.3; g.add(st); } }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.5, 8), XM.heliDark); mast.position.set(0, 2.7, 0); g.add(mast);
  const rotor = new THREE.Group(); rotor.position.set(0, 2.95, 0); g.add(rotor);
  for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.04, 0.3), XM.heliDark); bl.position.x = 2.6; const arm = new THREE.Group(); arm.rotation.y = k * Math.PI / 2 + 0.3; arm.add(bl); rotor.add(arm); }
  const tr = new THREE.Group(); tr.position.set(-6.3, 2.5, 0.12); g.add(tr);
  for (let k = 0; k < 2; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.03), XM.heliDark); bl.rotation.z = k * Math.PI / 2; tr.add(bl); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  worldAnims.push((dt) => { rotor.rotation.y += dt * 0.35; }); // rotor se pomalu otáčí ve větru
  // kolize: trup a ocas (osa podle natočení)
  const c = Math.cos(rot), sn = Math.sin(rot), P2 = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
  for (const lx of [1.4, 0, -1.4]) { const [px, pz] = P2(lx, 0); addCircle(px, pz, 1.15, y + 2.7, 'heli'); }
  for (const lx of [-3, -4.6, -6.1]) { const [px, pz] = P2(lx, 0); addCircle(px, pz, 0.45, y + 2.4, 'heli'); }
  const hb = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.6, 2.1), XM.heli); hb.visible = false; hb.position.set(x, y + 1.5, z); hb.rotation.y = rot; hb.userData.surf = 'metal'; world.add(hb); solidMeshes.push(hb);
}
function radar(x, z) {
  EXTRA_POS.push(['radar', x, z]);
  const y = H(x, z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 4, 10), XM.steel); base.position.set(x, y + 2, z); base.castShadow = true; world.add(base);
  addCircle(x, z, 0.45, 999, 'radar');
  const head = new THREE.Group(); head.position.set(x, y + 4.2, z); world.add(head);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.4, 18, 10, 0, Math.PI * 2, 0, 0.9), XM.steel); dish.material = XM.steel.clone(); dish.material.side = THREE.DoubleSide; dish.rotation.x = -Math.PI / 2 - 0.35; dish.position.z = 0.4; dish.castShadow = true; head.add(dish);
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), XM.heliDark); feed.rotation.x = Math.PI / 2 - 0.35; feed.position.set(0, 0.2, 0.9); head.add(feed);
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false })); blink.position.set(0, 0.7, 0); head.add(blink);
  worldAnims.push((dt, t) => { head.rotation.y += dt * 0.6; blink.visible = (t % 1.2) < 0.15; });
}
function windsock(x, z) {
  const y = H(x, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 5, 8), XM.steel); pole.position.set(x, y + 2.5, z); world.add(pole); addCircle(x, z, 0.12, 999, 'pole');
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.15, 1.8, 12, 4, true), XM.sock); sock.rotation.z = Math.PI / 2; sock.position.set(x + 0.95, y + 4.8, z); sock.castShadow = true; world.add(sock);
  worldAnims.push((dt, t) => { sock.rotation.y = Math.sin(t * 0.5) * 0.3; sock.rotation.x = Math.sin(t * 3.1) * 0.06; });
}

// Směrovky na existujících lampách, bez změny kolizí a náhodného generátoru mapy.
const parkSigns = new Map();
function signFace(label, reverse) {
  const key = label + reverse;
  if (!parkSigns.has(key)) {
    const map = canvasTex(512, g => {
      g.scale(1, 4);
      g.fillStyle = '#123b38'; g.fillRect(0, 0, 512, 128);
      g.strokeStyle = '#efe9c6'; g.lineWidth = 5; g.strokeRect(7, 7, 498, 114);
      g.fillStyle = '#fff6db'; g.font = 'bold 68px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, reverse ? 305 : 207, 67, 335);
      if (reverse) { g.translate(512, 0); g.scale(-1, 1); }
      g.fillStyle = '#ffc65a'; g.beginPath();
      g.moveTo(480, 64); g.lineTo(430, 23); g.lineTo(430, 51);
      g.lineTo(397, 51); g.lineTo(397, 77); g.lineTo(430, 77);
      g.lineTo(430, 105); g.closePath(); g.fill();
    });
    parkSigns.set(key, new THREE.MeshBasicMaterial({ map }));
  }
  return parkSigns.get(key);
}
function parkWayfinding() {
  const poles = colliders.filter(c => c.kind === 'lamp');
  for (const [kind, x, z] of EXTRA_POS) {
    if (kind !== 'fontana' && kind !== 'hriste') continue;
    const distance = c => Math.hypot(x - c.x, z - c.z);
    const pole = poles.filter(c => distance(c) > 7).sort((a, b) => distance(a) - distance(b))[0];
    if (!pole) continue;
    poles.splice(poles.indexOf(pole), 1);
    const board = new THREE.Group();
    board.name = 'parkSign';
    board.position.set(pole.x, H(pole.x, pole.z) + 3.15, pole.z);
    board.rotation.y = Math.atan2(pole.z - z, x - pole.x);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 0.08), XM.steel);
    back.position.x = 1.03; board.add(back);
    for (const side of [1, -1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.5),
        signFace(kind === 'fontana' ? 'FONTÁNA' : 'HŘIŠTĚ', side < 0));
      face.position.set(1.03, 0, side * 0.041);
      if (side < 0) face.rotation.y = Math.PI;
      board.add(face);
    }
    world.add(board);
  }
}

// Jeden pás trojúhelníků na stánek. Závěs je na přední hraně markýzy.
const pennantMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.92 });
function marketFlags(stall, phase) {
  const positions = [], colors = [], palette = [0xce422b, 0xffc553, 0x188d89, 0xffe6af];
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.31;
    positions.push(x - 0.145, 0, 0, x, -0.29, 0, x + 0.145, 0, 0);
    const rgb = new THREE.Color(palette[i % palette.length]).toArray();
    colors.push(...rgb, ...rgb, ...rgb);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const flags = new THREE.Mesh(geo, pennantMat);
  flags.name = 'marketFlags'; flags.position.set(0, 2.125, 0.875);
  stall.add(flags);
  worldAnims.push((dt, t) => {
    flags.rotation.x = 0.18 + 0.25 * Math.sin(t * 2.4 + phase) + 0.09 * Math.sin(t * 5 + phase);
  });
}

const padLightMat = new THREE.MeshBasicMaterial({ color: 0x43ffad });
function padLights(x, y, z) {
  const lights = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.16, 0.1, 8), padLightMat, 16);
  lights.name = 'padLights';
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < lights.count; i++) {
    const angle = i * Math.PI / 8;
    lights.setMatrixAt(i, matrix.makeTranslation(6.5 * Math.cos(angle), 0, 6.5 * Math.sin(angle)));
  }
  lights.position.set(x, y + 0.23, z);
  world.add(lights);
  worldAnims.push((dt, t) => padLightMat.color.setHex(0x43ffad).multiplyScalar(1.35 + 0.45 * Math.sin(t * 3)));
}

/* ---------- napojení na mapy ---------- */
function freeNear(x, z, r, rad = 10) { for (let d = 0; d <= rad; d += 2) for (let k = 0; k < (d ? 8 : 1); k++) { const px = x + Math.cos(k * 0.785) * d, pz = z + Math.sin(k * 0.785) * d; if (spotFree(px, pz, r)) return [px, pz]; } return null; }
{
  const dPark = MAPS.park.detail, dDes = MAPS.desert.detail, dBase = MAPS.base.detail;
  MAPS.park.detail = () => {
    dPark();
    let p = freeNear(26, -24, 4.2, 14); if (p) fountain(p[0], p[1]);
    p = freeNear(-30, 26, 4.8, 16); if (p) playground(p[0], p[1], 0.6);
    p = freeNear(-58, -40, 4.2, 16); if (p) fountain(p[0], p[1]);
    parkWayfinding();
    setAmbient('fireflies');
  };
  MAPS.desert.detail = () => {
    dDes();
    let k = 0;
    for (let i = 0; i < 40 && k < 7; i++) { const x = sr(-60, 60), z = sr(-60, 70); if (spotFree(x, z, 2.6)) { marketStall(x, z, Math.floor(srnd() * 4) * Math.PI / 2); k++; } }
    // šňůry s prádlem mezi blízkými budovami
    const walls = colliders.filter((c) => c.t === 'b' && c.top > H(c.x, c.z) + 3 && c.hw > 2 && c.hd > 2 && Math.abs(c.x) < 72 && Math.abs(c.z) < 72);
    let n = 0;
    for (let i = 0; i < walls.length && n < 8; i++) for (let j = i + 1; j < walls.length && n < 8; j++) {
      const a = walls[i], b = walls[j];
      if (Math.abs(a.z - b.z) < 2 && Math.abs(a.x - b.x) > a.hw + b.hw + 2.5 && Math.abs(a.x - b.x) < a.hw + b.hw + 7) { const s = Math.sign(b.x - a.x); laundryLine(a.x + s * a.hw, a.z, b.x - s * b.hw, b.z, 4.2); n++; }
      else if (Math.abs(a.x - b.x) < 2 && Math.abs(a.z - b.z) > a.hd + b.hd + 2.5 && Math.abs(a.z - b.z) < a.hd + b.hd + 7) { const s = Math.sign(b.z - a.z); laundryLine(a.x, a.z + s * a.hd, b.x, b.z - s * b.hd, 4.2); n++; }
    }
    dressSouk();
    setAmbient('dust');
  };
  MAPS.base.detail = () => {
    dBase();
    // Rovná plocha za severními kontejnery. Kontroluj celý poloměr podstavce.
    let p = freeNear(41, -65, 7.2, 4);
    if (p) { helipad(p[0], p[1]); helicopter(p[0], p[1], 0.4); }
    p = freeNear(44, 40, 1.6, 10); if (p) radar(p[0], p[1]);
    p = freeNear(-6, -30, 0.6, 8); if (p) windsock(p[0], p[1]);
    dressOutpost();
    setAmbient('embers');
  };
}
// Červený kanál nese výšku, zelený drsnost. Oba sledují kresbu původní textury.
const reliefCache = new WeakMap();
function reliefFor(map) {
  if (reliefCache.has(map)) return reliefCache.get(map);
  const detail = canvasTex(map.image.width, (g, size) => {
    g.drawImage(map.image, 0, 0);
    const pixels = g.getImageData(0, 0, size, size), d = pixels.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = (d[i] + 2 * d[i + 1] + d[i + 2]) / 4;
      sum += d[i];
    }
    const mean = sum / (size * size);
    for (let i = 0; i < d.length; i += 4) {
      const delta = d[i] - mean;
      d[i] = 128 + delta * 2;
      d[i + 1] = 243 - delta * 0.8;
    }
    g.putImageData(pixels, 0, 0);
  }, map.repeat.x, map.repeat.y, false);
  reliefCache.set(map, detail);
  return detail;
}

const reliefMaterials = [
  [M.ground, 0.32], [M.concrete, 0.24], [M.crate, 0.22], [M.bark, 0.42],
  [pathMat, 0.3], [DM.sand, 0.18], [DM.stone, 0.35], [DM.plaster, 0.22],
  [DM.wood, 0.24], [BM.ground, 0.32], [BM.concrete, 0.24], [BM.grate, 0.28],
  [XM.stone, 0.24], [XM.asphalt, 0.22], ...BM.cont.map(m => [m, 0.4]),
];
// Poly Haven CC0. Keep the procedural surface until the local images have loaded.
const surfaceCache=new Map();
const realistic=()=>settings.realistic!==false;
function installSurface(material,name,tiles,decorate){
  if(typeof Image==='undefined'||material.userData.scan)return;
  if(!reliefMaterials.some(([m])=>m===material))reliefMaterials.push([material,.12]);
  material.userData.scan={original:material.map,name,tiles,decorate};
  applySurfaceQuality();
}
function loadSurface(scan,details){
  const layers=details?['nor_gl','rough']:['diff'];
  const key=scan.name+'/'+scan.tiles+'/'+layers[0];
  if(!surfaceCache.has(key)){
    const loader=new THREE.TextureLoader();
    surfaceCache.set(key,Promise.all(layers.map(async layer=>{
      const t=await loader.loadAsync('textures/'+scan.name+'_'+layer+'.webp');
      t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.setScalar(scan.tiles);
      t.anisotropy=IS_TOUCH?2:4;
      if(layer==='diff')t.colorSpace=THREE.SRGBColorSpace;
      return t;
    })));
  }
  return surfaceCache.get(key);
}
let brushedSteel;
const skies={
  park:['dikhololo_night',1,.75],
  desert:['kloofendal_48d_partly_cloudy_puresky',2,.60],
  base:['kloppenheim_06_puresky',3,.56],
  mall:['qwantani_dusk_2_puresky',4,.53],
  zahrada:['kloofendal_48d_partly_cloudy_puresky',2,.60]
};
let skyEpoch=0,skyKey='',skyRequest=Promise.resolve();
function syncPanorama(){
  if(!MAP.id||typeof Image==='undefined')return;
  const [name,mode,sun]=skies[MAP.id];
  const key=realistic()?name+(HIGH()?'':'_lite'):'';
  if(key===skyKey)return;
  const epoch=++skyEpoch;skyKey=key;
  const u=skyMat.uniforms;
  u.panorama.value?.dispose();u.panorama.value=null;u.photoMode.value=0;
  moonDisc.visible=moonGlow.visible=true;
  if(!key)return;
  const angle=Math.atan2(MOON_OFF.z,MOON_OFF.x);
  skyRequest=new THREE.TextureLoader().loadAsync('textures/'+key+'.webp').then(texture=>{
    if(epoch!==skyEpoch){texture.dispose();return;}
    texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=THREE.RepeatWrapping;
    u.shift.value=sun-angle/(2*Math.PI);
    u.panorama.value=texture;u.photoMode.value=mode;
    moonDisc.visible=moonGlow.visible=mode===1;
  }).catch(()=>{if(epoch===skyEpoch)skyKey='';console.warn('Missing sky',name)});
}
function applySurfaceQuality() {
  syncPanorama();
  const high = HIGH();
  for (const [mat, scale] of reliefMaterials) {
    const scan=mat.userData.scan;
    if(scan){
      const on=realistic(),detail=on&&high;
      if(on&&!scan.baseRequest){
        scan.baseRequest=loadSurface(scan,false).then(([t])=>{
          scan.base=scan.decorate?scan.decorate(t):t;
          applySurfaceQuality();
        }).catch(()=>console.warn('Missing surface',scan.name));
      }
      if(detail&&!scan.detailRequest){
        scan.detailRequest=loadSurface(scan,true).then(([normal,rough])=>{
          scan.normal=normal;scan.rough=rough;applySurfaceQuality();
        }).catch(()=>console.warn('Missing relief',scan.name));
      }
      const map=on&&scan.base||scan.original;
      const normal=detail&&scan.normal||null,rough=detail&&scan.rough||null;
      if(mat.map===map&&mat.normalMap===normal&&mat.roughnessMap===rough)continue;
      mat.map=map;mat.normalMap=normal;mat.roughnessMap=rough;
      mat.normalScale.set(.66,.66);
      if(mat===M.ground)mat.color.setScalar(on&&scan.base?3.4:1);
      mat.bumpMap=null;mat.needsUpdate=true;continue;
    }
    const detail = high ? reliefFor(mat.map) : null;
    if (mat.bumpMap === detail) continue;
    mat.bumpMap = mat.roughnessMap = detail;
    mat.bumpScale = scale;
    mat.needsUpdate = true;
  }
  if (high && !brushedSteel) {
    brushedSteel = surfaceSet({ size: 256, seed: 319, base: '#eeeeee', rough: 0.88,
      pattern: P_BRUSHED, scratches: 34, noise: 2400 });
  }
  for (const mat of [M.metal, BM.steel]) {
    const set = high ? brushedSteel : null;
    if (mat.map === (set?.map ?? null)) continue;
    mat.map = set?.map ?? null;
    mat.bumpMap = set?.bumpMap ?? null;
    mat.roughnessMap = set?.roughnessMap ?? null;
    mat.bumpScale = 0.16;
    mat.needsUpdate = true;
  }
}
applySurfaceQuality();

installSurface(M.ground,'grass_path_2',145);
installSurface(DM.plaster,'plastered_wall_02',2);
installSurface(XM.asphalt,'asphalt_02',3);
installSurface(M.crate,'wood_planks_dirt',1);
installSurface(DM.wood,'wood_planks_dirt',1);
installSurface(M.concrete,'concrete_wall_004',1);
installSurface(BM.concrete,'concrete_wall_004',1);
installSurface(BM.ground,'rocky_terrain_02',110);
installSurface(DM.sand,'sand_01',125);

// Detailní modely sdílejí geometrii. Kolize a zásahy stále řeší původní tělesa.
const propCache=new Map(),proxyMaterial=new THREE.MeshBasicMaterial({visible:false});
function localProp(name){
  if(!propCache.has(name))propCache.set(name,new GLTFLoader().loadAsync('models/'+name+'.glb').then(({scene:g})=>{
    const box=new THREE.Box3().setFromObject(g);
    g.position.sub(box.getCenter(new V3()));
    g.traverse(o=>{if(o.geometry)o.geometry.userData.shared=true});
    const centered=new THREE.Group();centered.add(g);
    return {centered,size:box.getSize(new V3())};
  }));
  return propCache.get(name);
}
function dressMap(){
  if(typeof Image==='undefined')return;
  const group=new THREE.Group();world.add(group);
  const city=MAP.id==='park', factory=MAP.id==='base';
  if(city||factory){
    const edge=BOUND+9, floors=city?5:3,cols=IS_TOUCH?4:7;
    const blocks=new THREE.InstancedMesh(new THREE.BoxGeometry(),city?M.concrete:BM.concrete,4);
    group.add(blocks);
    const placement=(side,x,y,z)=>new THREE.Matrix4().makeRotationY(side*Math.PI/2)
      .multiply(new THREE.Matrix4().makeTranslation(x,y,z));
    for(let i=0;i<4;i++)blocks.setMatrixAt(i,placement(i,0,floors*2-1,-edge-6).scale(new V3(cols*5,floors*4+2,12)));
    localProp(city?'modular_urban_apartments_facade':'modular_factory_facade').then(({centered,size})=>{
      if(!group.parent)return;
      centered.updateMatrixWorld(true);
      centered.traverse(o=>{
        if(!o.isMesh)return;
        const batch=new THREE.InstancedMesh(o.geometry,o.material,4*cols*floors);
        let k=0;
        for(let i=0;i<4;i++)for(let j=0;j<cols;j++)for(let f=0;f<floors;f++)
          batch.setMatrixAt(k++,placement(i,(j-(cols-1)/2)*5,f*4+2,-edge+.32)
            .scale(new V3(5,4,.58).divide(size)).multiply(o.matrixWorld));
        group.add(batch);
        batch.visible=realistic();
        worldAnims.push(()=>{batch.visible=realistic()});
      });
    }).catch(()=>console.warn('Facade unavailable'));
  }
  const nearby=[];
  for(const m of solidMeshes){
    const crate=m.geometry===crateGeo;
    if(!crate&&m.material!==DM.barrel)continue;
    const original=m.material;
    nearby.push({m,original,crate,detail:null,loading:false});
  }
  let elapsed=1;
  worldAnims.push(dt=>{
    elapsed+=dt;if(elapsed<.3)return;elapsed=0;
    // Mobile: at most two nearby props on low, four on higher settings.
    if(IS_TOUCH)nearby.sort((a,b)=>a.m.position.distanceToSquared(camera.position)-b.m.position.distanceToSquared(camera.position));
    const radius=IS_TOUCH?(HIGH()?12:9):19;
    let budget=IS_TOUCH?(settings.quality==='low'?2:4):Infinity;
    for(const entry of nearby){
      const {m,original,crate}=entry;
      const active=realistic()&&(IS_TOUCH||HIGH())&&m.position.distanceToSquared(camera.position)<radius*radius&&budget-- > 0;
      if(entry.detail){entry.detail.visible=active;m.material=active?proxyMaterial:original;continue;}
      if(!active||entry.loading)continue;
      entry.loading=true;
      localProp(crate?'wooden_crate_01':'wooden_barrels_01').then(({centered,size})=>{
        if(!group.parent)return;
        const g=centered.clone();g.scale.copy(crate?new V3(1.2,1.2,1.2):new V3(.84,1.2,.84)).divide(size);
        const detail=new THREE.Group();detail.add(g);detail.visible=false;detail.name="polyDetail";m.add(detail);entry.detail=detail;
        if(crate&&nearby.find(e=>e.crate&&e.loading)===entry)
          localProp('wooden_hammer_01').then(({centered,size})=>{
            const tool=centered.clone();tool.scale.setScalar(.52/Math.max(...size.toArray()));
            tool.rotation.z=Math.PI/2;tool.position.y=.6+new THREE.Box3().setFromObject(tool).getSize(new V3()).y/2;
            detail.add(tool);
          }).catch(()=>{});
      }).catch(()=>console.warn('Detail unavailable'));
    }
  });
}

const ridgeMaterials={};
for(const [id,tint] of Object.entries({park:0x9caebd,base:0xffe1c0,desert:0xffe7c4})){
  const mat=new THREE.MeshStandardMaterial({color:tint,vertexColors:true,roughness:.96});
  ridgeMaterials[id]=mat;
  installSurface(mat,id==='park'?'rock_face_02':'rock_face_03',1);
}
installSurface(BM.rock,'rock_face_03',3);
installSurface(M.rock,'rock_face_02',1);
// Pás vzdálených hřebenů. Vlastní periodické šumy nemění pořadí herních objektů.
function mountainRange(id){
  const canyon=id==='base',park=id==='park';
  const segments=IS_TOUCH?256:512,rows=IS_TOUCH?8:16;
  const geometry=new THREE.BufferGeometry(),points=[],colors=[],uv=[],indices=[];
  const phase=canyon?1.73:park?3.5:.4;
  for(let i=0;i<=segments;i++){
    const a=2*Math.PI*(i%segments)/segments,t=a+phase;
    const crest=.55+.19*Math.sin(5*t)+.13*Math.cos(9*t)+.11*Math.sin(17*t)
      +.08*Math.sin(31*t)+.045*Math.sin(67*t)+.025*Math.cos(113*t);
    const height=canyon?49+crest*58:park?23+crest*46:26+crest*68;
    for(let j=0;j<=rows;j++){
      const v=j/rows;
      const folds=Math.sin(29*t+v*2)+.55*Math.cos(61*t-v*3)+.3*Math.sin(105*t+v*8);
      const r=(canyon?106:park?277:177)+(canyon?46:68)*v+9*Math.sin(7*t)+folds*(8-4*v);
      const ledge=canyon?Math.sin(v*28+Math.sin(4*t))*1.6:0;
      const y=-6+(height+6)*v+Math.sin(v*Math.PI)*(folds*3+ledge);
      points.push(Math.cos(a)*r,y,Math.sin(a)*r);
      uv.push(i/segments*(canyon?28:40),y/26);
      const k=.72+.23*v+.06*folds+.05*Math.sin(y*.95+Math.sin(t*7));
      colors.push(k,k,k);
      if(i&&j){
        const p=i*(rows+1)+j,q=p-rows-1;
        indices.push(q-1,p-1,p,q-1,p,q);
      }
    }
  }
  for(const [key,data,n] of [['position',points,3],['uv',uv,2],['color',colors,3]])
    geometry.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,ridgeMaterials[id]);mesh.name='mountain-range';
  world.add(mesh);
}
