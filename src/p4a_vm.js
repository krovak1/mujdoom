
/* =====================================================================
   ZBRANĚ — modely v ruce s procedurálními PBR texturami
   ===================================================================== */
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  weaponScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  weaponScene.environmentIntensity = 0.5;
}
function wmat(set, o = {}) {
  const m = new THREE.MeshStandardMaterial({ ...set, bumpScale: o.bump ?? 2, roughness: 1, metalness: o.metal ?? 0, color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide });
  if (set.emissiveMap) { m.emissive = new THREE.Color(o.emissive ?? 0xffffff); m.emissiveIntensity = o.ei ?? 1.6; }
  return m;
}
const VM = (() => {
  const metalSet = surfaceSet({ seed: 11, base: '#4b5058', rough: 0.32, pattern: P_BRUSHED, scratches: 85, edge: '#c2c8d0', edgeWidth: 11 });
  const bluedSet = surfaceSet({ seed: 12, base: '#2b2f37', rough: 0.26, pattern: P_BRUSHED, scratches: 70, edge: '#9aa3ae', edgeWidth: 10 });
  const slideSet = surfaceSet({ seed: 13, base: '#2d3139', rough: 0.3, pattern: (g, S, m, r) => { P_BRUSHED(g, S, m, r); P_SERRATIONS(g, S, m); }, scratches: 60, edge: '#a7afba', edgeWidth: 10,
    decal: (g, S) => { g.fillStyle = 'rgba(200,205,210,.55)'; g.font = 'bold 34px Arial'; g.fillText('P226 · 9mm', S * 0.08, S * 0.58); } });
  const polySet = surfaceSet({ seed: 14, base: '#26282c', rough: 0.72, scratches: 40, scratchColor: 'rgba(110,110,110,.35)', edge: '#4c4f55', edgeWidth: 10, noiseAmt: 0.6 });
  const gripSet = surfaceSet({ seed: 15, base: '#25272b', rough: 0.85, pattern: P_STIPPLE, edge: '#3f4247', edgeWidth: 8 });
  const tanSet = surfaceSet({ seed: 16, base: '#8c7c5d', rough: 0.7, scratches: 50, scratchColor: 'rgba(60,50,35,.35)', edge: '#a99a7c', edgeWidth: 12, noiseAmt: 0.7 });
  const tanGripSet = surfaceSet({ seed: 17, base: '#887858', rough: 0.85, pattern: P_STIPPLE, edge: '#a89878', edgeWidth: 8 });
  const mlokSet = surfaceSet({ seed: 18, base: '#8a7a5b', rough: 0.7, pattern: P_MLOK, scratches: 30, scratchColor: 'rgba(60,50,35,.35)', edge: '#a99a7c', edgeWidth: 10 });
  const pmagSet = surfaceSet({ seed: 19, base: '#857555', rough: 0.75, pattern: P_RIBS, edge: '#a39374', edgeWidth: 8,
    decal: (g, S) => { g.fillStyle = 'rgba(40,32,20,.6)'; g.font = 'bold 40px Arial'; g.save(); g.translate(S * 0.55, S * 0.9); g.rotate(-Math.PI / 2); g.fillText('5.56 NATO', 0, 0); g.restore(); } });
  const woodSet = surfaceSet({ seed: 20, base: '#6a3819', rough: 0.4, pattern: P_WOOD, scratches: 25, scratchColor: 'rgba(230,180,130,.25)', edge: '#8e5730', edgeWidth: 14 });
  const gloveSet = surfaceSet({ seed: 21, base: '#33302b', rough: 0.8, pattern: P_LEATHER, noiseAmt: 1.2, edge: '#5a554c', edgeWidth: 10 });
  const sleeveSet = surfaceSet({ seed: 22, base: '#55553c', rough: 0.95, pattern: P_CAMO(['#454a2e', '#6e6545', '#2c2f22', '#7c7350', '#3b3828', '#5a5a3a']), noiseAmt: 0.6, repeat: 2 });
  const alienSet = surfaceSet({ seed: 23, base: '#2c2340', rough: 0.28, pattern: P_HEX, scratches: 30, scratchColor: 'rgba(170,140,255,.3)', edge: '#6a58a0', edgeWidth: 8,
    emissive: (g, S, rnd) => {
      g.strokeStyle = '#3ff6ff'; g.lineWidth = 3; g.shadowColor = '#3ff6ff'; g.shadowBlur = 8;
      for (let i = 0; i < 14; i++) {
        let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { if (rnd() < 0.5) x += (rnd() - 0.5) * 120; else y += (rnd() - 0.5) * 120; g.lineTo(x, y); }
        g.stroke(); g.fillStyle = '#9ffcff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
      }
    } });
  const alienDarkSet = surfaceSet({ seed: 24, base: '#1c1726', rough: 0.55, pattern: P_STIPPLE, edge: '#4a3f66', edgeWidth: 8 });
  const oliveSet = surfaceSet({ seed: 25, base: '#4e5934', rough: 0.62, scratches: 90, scratchColor: 'rgba(150,150,140,.5)', edge: '#8f9488', edgeWidth: 14,
    pattern: (g, S, mode, rnd) => { // odprýskaná barva
      for (let i = 0; i < 60; i++) { const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 7; g.fillStyle = mode === 'map' ? '#7d8077' : mode === 'rough' ? gray(0.35) : gray(0.4); g.beginPath(); g.ellipse(x, y, r * 1.6, r, rnd() * 3, 0, 7); g.fill(); }
    },
    decal: (g, S) => {
      g.fillStyle = '#d9b322'; g.fillRect(0, S * 0.08, S, S * 0.07);
      g.fillStyle = 'rgba(230,225,200,.8)'; g.font = 'bold 46px Courier New'; g.fillText('RL-4  HEAT', S * 0.1, S * 0.5);
      g.font = 'bold 26px Courier New'; g.fillText('ZADNÍ PROSTOR! ⚠', S * 0.1, S * 0.62);
    } });

  return {
    metal: wmat(metalSet, { metal: 0.85 }),
    blued: wmat(bluedSet, { metal: 0.9 }),
    bluedD: wmat(bluedSet, { metal: 0.9, side: THREE.DoubleSide }),
    slide: wmat(slideSet, { metal: 0.9, bump: 3 }),
    poly: wmat(polySet, { bump: 1.5 }),
    grip: wmat(gripSet, { bump: 4 }),
    tan: wmat(tanSet, { bump: 1.5 }),
    tanGrip: wmat(tanGripSet, { bump: 4 }),
    mlok: wmat(mlokSet, { bump: 4 }),
    pmag: wmat(pmagSet, { bump: 3 }),
    wood: wmat(woodSet, { bump: 2.5 }),
    glove: wmat(gloveSet, { bump: 2 }),
    sleeve: wmat(sleeveSet, { bump: 2.5 }),
    alien: wmat(alienSet, { metal: 0.65, bump: 2, emissive: 0xffffff, ei: 1.4 }),
    alienDark: wmat(alienDarkSet, { metal: 0.3, bump: 3 }),
    olive: wmat(oliveSet, { metal: 0.25, bump: 2 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: 0.3, metalness: 1 }),
    shell: new THREE.MeshStandardMaterial({ color: 0xa3181b, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.16, roughness: 0.02, metalness: 0.6, depthWrite: false }),
    lens: new THREE.MeshBasicMaterial({ color: 0xfff3d0, toneMapped: false }),
    red: new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }),
    tritium: new THREE.MeshBasicMaterial({ color: 0x55ff77, toneMapped: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0x5ffcff, toneMapped: false }),
    cell: new THREE.MeshBasicMaterial({ color: 0x66ff88, toneMapped: false, transparent: true, opacity: 0.9 }),
    warhead: new THREE.MeshStandardMaterial({ color: 0x5a6338, roughness: 0.5, metalness: 0.4 }),
    warheadTip: new THREE.MeshStandardMaterial({ color: 0xd9b322, roughness: 0.4, metalness: 0.3 }),
  };
})();

const flashGeo = new THREE.PlaneGeometry(0.17, 0.17);
function B(p, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); p.add(m); return m; }
function C(p, r, len, mat, x, y, z, seg = 18, r2 = r, open = false) { const g = new THREE.CylinderGeometry(r, r2, len, seg, 1, open); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); p.add(m); return m; }
function addFlash(p, x, y, z, mat = flashMat) { const f = new THREE.Mesh(flashGeo, mat); f.position.set(x, y, z); f.visible = false; p.add(f); return f; }
function limb(p, a, b, t, mat) {
  const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.BoxGeometry(t, t, len), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); p.add(m); return m;
}
const arm = (m) => { m.userData.arm = true; return m; };
/* ---------- ruce: dlaň, prsty po článcích, zápěstí a rukáv ---------- */
const vmUp = new V3(0, 1, 0);
function bone(p, a, b, r, mat, r2 = r) { // zaoblený článek mezi dvěma body
  const d = new V3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 10, 1, true), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(vmUp, d.normalize()); p.add(m);
  for (const [at, rr] of [[a, r], [b, r2]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(rr, 10, 8), mat); s.position.copy(at); p.add(s); }
}
function finger(p, points, r) {
  const v = points.map((q) => new V3(...q));
  for (let i = 0; i < v.length - 1; i++) bone(p, v[i], v[i + 1], r * (1 - i * 0.09), VM.glove, r * (1 - (i + 1) * 0.09));
}
function pad(p, w, h, d, x, y, z, mat = VM.glove) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.45), mat); m.position.set(x, y, z); p.add(m); return m;
}
/* pravá ruka obepínající pažbičku (osa rukojeti je svislá v počátku) */
function gripHand() {
  const h = new THREE.Group(); h.userData.hand = 'grip';
  pad(h, 0.026, 0.084, 0.058, 0.024, -0.004, 0.012);
  pad(h, 0.036, 0.062, 0.026, 0.01, -0.01, 0.034);
  [0.012, -0.012, -0.035].forEach((y, i) => finger(h, [[0.028, y, 0.002], [0.019, y - 0.002, -0.031], [-0.006, y - 0.004, -0.036], [-0.021, y - 0.005, -0.016]], 0.0108 - i * 0.0006));
  finger(h, [[0.029, 0.035, 0.008], [0.024, 0.039, -0.03], [0.008, 0.038, -0.05], [-0.004, 0.035, -0.05]], 0.0102);
  finger(h, [[0.012, 0.03, 0.032], [-0.014, 0.038, 0.02], [-0.024, 0.04, -0.008], [-0.024, 0.041, -0.03]], 0.0122);
  return h;
}
/* levá ruka pod předpažbím (osa zbraně jde počátkem ve směru -z) */
function cupHand() {
  const h = new THREE.Group(); h.userData.hand = 'cup';
  pad(h, 0.05, 0.028, 0.092, -0.012, -0.02, 0.002);
  [-0.034, -0.011, 0.012, 0.035].forEach((z, i) => finger(h, [[-0.022, -0.026, z], [0.012, -0.027, z - 0.004], [0.033, -0.006, z - 0.006], [0.033, 0.019, z - 0.007]], 0.011 - Math.abs(i - 1) * 0.0006));
  finger(h, [[-0.031, -0.016, 0.038], [-0.037, 0.008, 0.012], [-0.033, 0.022, -0.018], [-0.029, 0.026, -0.04]], 0.0128);
  return h;
}
/* předloktí od zápěstí k lokti s manžetou rukavice */
function forearm(p, wrist, elbow) {
  const g = new THREE.Group(), mid = wrist.clone().lerp(elbow, 0.17);
  bone(g, wrist, mid, 0.027, VM.glove, 0.033);
  bone(g, mid, wrist.clone().lerp(elbow, 0.24), 0.038, VM.dark);
  bone(g, wrist.clone().lerp(elbow, 0.22), elbow, 0.037, VM.sleeve, 0.058);
  g.userData.forearm = { wrist, elbow }; p.add(g); return arm(g);
}
function rightArm(p, x, y, z, turn) {
  const h = arm(gripHand()); h.position.set(x, y, z); if (turn) h.rotation.set(...turn); p.add(h);
  forearm(p, new V3(x + 0.016, y - 0.022, z + 0.045), new V3(x + 0.11, y - 0.22, z + 0.42));
}
function leftArm(parent, x, y, z) {
  const p = new THREE.Group(); parent.add(p);
  const h = arm(cupHand()); h.position.set(x, y, z); p.add(h);
  forearm(p, new V3(x - 0.035, y - 0.03, z + 0.046), new V3(x - 0.21, y - 0.3, z + 0.4));
  return p;
}

/* ---------- PISTOLE ---------- */
function buildPistol() {
  const g = new THREE.Group();
  const slide = new THREE.Group(); g.add(slide);
  B(slide, 0.03, 0.034, 0.2, VM.slide, 0, -0.02, -0.02);
  B(slide, 0.002, 0.012, 0.035, VM.dark, 0.0156, -0.012, -0.035);
  C(g, 0.0075, 0.012, VM.metal, 0, -0.024, -0.123);
  B(g, 0.028, 0.022, 0.17, VM.poly, 0, -0.048, -0.02);
  B(g, 0.022, 0.01, 0.05, VM.poly, 0, -0.063, -0.07);
  B(g, 0.031, 0.118, 0.054, VM.grip, 0, -0.1, 0.056, -0.22);
  B(g, 0.026, 0.01, 0.03, VM.poly, 0, -0.044, 0.076);
  B(g, 0.006, 0.005, 0.045, VM.poly, 0, -0.077, -0.022);
  B(g, 0.004, 0.018, 0.005, VM.metal, 0, -0.065, -0.004, 0.2);
  B(g, 0.008, 0.014, 0.01, VM.metal, 0, -0.012, 0.083, -0.4);
  const magazine = new THREE.Group(); g.add(magazine);
  B(magazine, 0.023, 0.105, 0.038, VM.blued, 0, -0.105, 0.058, -0.22);
  B(magazine, 0.033, 0.012, 0.056, VM.metal, 0, -0.158, 0.07, -0.22);
  B(slide, 0.004, 0.007, 0.006, VM.metal, 0, -0.0005, -0.108);
  const td = new THREE.SphereGeometry(0.0012, 8, 6);
  const t1 = new THREE.Mesh(td, VM.tritium); t1.position.set(0, 0.0015, -0.1047); slide.add(t1);
  for (const sx of [-0.009, 0.009]) { B(slide, 0.007, 0.008, 0.008, VM.metal, sx, -0.0005, 0.065); const t = new THREE.Mesh(td, VM.tritium); t.position.set(sx, 0.001, 0.0608); slide.add(t); }
  rightArm(g, 0.001, -0.098, 0.062, [-0.22, 0, 0]);
  const support = new THREE.Group(); g.add(support);
  const off = arm(gripHand()); off.scale.x = -1; off.position.set(-0.008, -0.108, 0.05); off.rotation.set(-0.22, 0.12, 0); support.add(off);
  forearm(support, new V3(-0.026, -0.128, 0.095), new V3(-0.18, -0.3, 0.42));
  return { g, support, slide, magazine, flash: addFlash(g, 0, -0.022, -0.145) };
}

/* ---------- M4A1 ---------- */
function buildRifle() {
  const g = new THREE.Group();
  B(g, 0.05, 0.056, 0.30, VM.metal, 0, -0.062, -0.06);           // horní pouzdro
  B(g, 0.046, 0.05, 0.2, VM.metal, 0, -0.112, -0.02);            // spodní pouzdro
  B(g, 0.052, 0.05, 0.07, VM.metal, 0, -0.14, -0.085);           // šachta zásobníku
  B(g, 0.002, 0.018, 0.06, VM.dark, 0.0262, -0.058, -0.05);      // výhozní okénko
  B(g, 0.003, 0.016, 0.05, VM.brass, 0.0255, -0.058, -0.05);     // náboj v okénku
  C(g, 0.008, 0.03, VM.blued, 0.03, -0.05, 0.0);                 // forward assist
  B(g, 0.032, 0.01, 0.04, VM.blued, 0, -0.033, 0.085);           // natahovák
  B(g, 0.024, 0.008, 0.62, VM.blued, 0, -0.03, -0.26);           // lišta
  for (let i = 0; i < 29; i++) B(g, 0.027, 0.006, 0.008, VM.blued, 0, -0.023, 0.04 - i * 0.021);
  B(g, 0.062, 0.06, 0.30, VM.mlok, 0, -0.065, -0.37);            // předpažbí M-LOK
  C(g, 0.011, 0.16, VM.blued, 0, -0.065, -0.6);
  C(g, 0.016, 0.065, VM.blued, 0, -0.065, -0.705, 6);            // tlumič plamene
  const magazine = new THREE.Group(); g.add(magazine);
  B(magazine, 0.031, 0.12, 0.068, VM.pmag, 0, -0.21, -0.088, 0.12);     // PMAG
  B(magazine, 0.031, 0.075, 0.064, VM.pmag, 0, -0.3, -0.064, 0.3);
  B(magazine, 0.035, 0.016, 0.076, VM.poly, 0, -0.34, -0.05, 0.3);
  B(g, 0.032, 0.1, 0.046, VM.tanGrip, 0, -0.165, 0.06, -0.35);   // pažbička
  B(g, 0.006, 0.006, 0.062, VM.metal, 0, -0.143, 0.0);
  B(g, 0.004, 0.02, 0.005, VM.metal, 0, -0.13, 0.006, 0.2);
  C(g, 0.014, 0.17, VM.blued, 0, -0.072, 0.17);                  // trubice pažby
  B(g, 0.046, 0.072, 0.17, VM.tan, 0, -0.09, 0.25);
  B(g, 0.04, 0.034, 0.09, VM.tan, 0, -0.058, 0.23);
  B(g, 0.048, 0.08, 0.016, VM.rubber, 0, -0.09, 0.335);
  B(g, 0.026, 0.075, 0.032, VM.tanGrip, 0, -0.13, -0.4);         // přední rukojeť
  C(g, 0.012, 0.075, VM.poly, 0.04, -0.06, -0.45);               // svítilna
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0105, 16), VM.lens); lens.position.set(0.04, -0.06, -0.4885); lens.rotation.y = Math.PI; g.add(lens);
  // kolimátor (tubus)
  B(g, 0.022, 0.02, 0.032, VM.blued, 0, -0.019, -0.1);
  C(g, 0.021, 0.058, VM.bluedD, 0, 0, -0.1, 30, 0.021, true);
  for (const z of [-0.129, -0.071]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0035, 8, 30), VM.blued); t.position.set(0, 0, z); g.add(t); }
  B(g, 0.01, 0.012, 0.012, VM.blued, 0.024, 0, -0.1);            // knoflík jasu
  const gl = new THREE.Mesh(new THREE.CircleGeometry(0.02, 24), VM.glass); gl.position.set(0, 0, -0.127); g.add(gl);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 8, 8), VM.red); dot.position.set(0, 0, -0.128); g.add(dot);
  rightArm(g, 0, -0.15, 0.06);
  const support = leftArm(g, -0.006, -0.14, -0.4);
  return { g, support, magazine, flash: addFlash(g, 0, -0.065, -0.76) };
}

/* ---------- M870 ---------- */
function buildShotgun() {
  const g = new THREE.Group();
  B(g, 0.05, 0.072, 0.24, VM.blued, 0, -0.04, -0.02);
  B(g, 0.002, 0.022, 0.07, VM.dark, 0.0256, -0.035, -0.03);
  C(g, 0.0125, 0.52, VM.blued, 0, -0.016, -0.38);
  B(g, 0.008, 0.004, 0.5, VM.blued, 0, -0.002, -0.38);
  C(g, 0.011, 0.42, VM.blued, 0, -0.046, -0.33);
  C(g, 0.0125, 0.02, VM.metal, 0, -0.046, -0.545);
  const pump = new THREE.Group(); pump.position.set(0, -0.048, -0.33); g.add(pump);
  B(pump, 0.054, 0.05, 0.16, VM.wood, 0, 0, 0);
  for (let i = 0; i < 6; i++) B(pump, 0.055, 0.003, 0.004, VM.dark, 0, -0.012, -0.05 + i * 0.02);
  const support = leftArm(pump, -0.01, -0.032, 0);
  B(g, 0.046, 0.08, 0.18, VM.wood, 0, -0.07, 0.17, 0.08);
  B(g, 0.044, 0.11, 0.16, VM.wood, 0, -0.1, 0.31, 0.18);
  B(g, 0.046, 0.122, 0.022, VM.rubber, 0, -0.11, 0.396, 0.18);
  B(g, 0.006, 0.006, 0.06, VM.metal, 0, -0.082, 0.04);
  B(g, 0.004, 0.02, 0.005, VM.metal, 0, -0.07, 0.045, 0.2);
  // náboje v bočním držáku
  const shellG = new THREE.CylinderGeometry(0.0095, 0.0095, 0.05, 12), capG = new THREE.CylinderGeometry(0.0098, 0.0098, 0.014, 12);
  B(g, 0.01, 0.06, 0.1, VM.poly, -0.03, -0.045, -0.04);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(shellG, VM.shell); s.position.set(-0.042, -0.04, -0.074 + i * 0.022); g.add(s);
    const c = new THREE.Mesh(capG, VM.brass); c.position.set(-0.042, -0.07, -0.074 + i * 0.022); g.add(c);
  }
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 8, 8), VM.brass); bead.position.set(0, -0.0005, -0.62); g.add(bead);
  rightArm(g, 0, -0.105, 0.08);
  const shell = new THREE.Group(); g.add(shell); shell.visible = false;
  C(shell, 0.0095, 0.05, VM.shell, 0, 0, 0, 12);
  C(shell, 0.0098, 0.014, VM.brass, 0, 0, 0.032, 12);
  return { g, support, shell, flash: addFlash(g, 0, -0.016, -0.67), pump };
}

/* ---------- PLAZMOVÁ PUŠKA (ukořistěná) ---------- */
function buildPlasma() {
  const g = new THREE.Group();
  B(g, 0.06, 0.07, 0.42, VM.alien, 0, -0.072, -0.15);
  B(g, 0.07, 0.04, 0.2, VM.alien, 0, -0.06, -0.05, 0, 0, 0);
  B(g, 0.012, 0.035, 0.3, VM.alien, 0, -0.025, -0.13);
  for (const sx of [-0.026, 0.026]) B(g, 0.014, 0.016, 0.22, VM.alien, sx, -0.072, -0.46);
  B(g, 0.07, 0.012, 0.05, VM.alienDark, 0, -0.04, -0.36);
  const core = C(g, 0.007, 0.24, VM.glow, 0, -0.072, -0.46);
  const coils = [];
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 8, 20), VM.glow.clone()); t.position.set(0, -0.072, -0.38 - i * 0.045); g.add(t); coils.push(t); }
  const magazine = new THREE.Group(); g.add(magazine);
  const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.07, 16), VM.cell); cell.position.set(0, -0.135, -0.07); magazine.add(cell);
  for (const y of [-0.098, -0.172]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 16), VM.metal); c.position.set(0, y, -0.07); magazine.add(c); }
  B(g, 0.033, 0.1, 0.046, VM.alienDark, 0, -0.15, 0.06, -0.35);
  B(g, 0.042, 0.06, 0.2, VM.alien, 0, -0.085, 0.17);
  B(g, 0.03, 0.08, 0.02, VM.alienDark, 0, -0.1, 0.27, 0.3);
  // holografický zaměřovač
  for (const sx of [-0.016, 0.016]) B(g, 0.003, 0.03, 0.006, VM.alienDark, sx, -0.01, -0.1);
  B(g, 0.035, 0.003, 0.006, VM.alienDark, 0, 0.006, -0.1);
  const ret = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0008, 6, 24), VM.glow); ret.position.set(0, 0, -0.1); g.add(ret);
  const rd = new THREE.Mesh(new THREE.SphereGeometry(0.0008, 6, 6), VM.glow); rd.position.set(0, 0, -0.1); g.add(rd);
  rightArm(g, 0, -0.15, 0.06);
  const support = leftArm(g, -0.01, -0.12, -0.3);
  return { g, support, magazine, flash: addFlash(g, 0, -0.072, -0.6, plasmaFlashMat), coils, cell, core };
}

/* ---------- RAKETOMET ---------- */
function buildRocket() {
  const g = new THREE.Group();
  C(g, 0.045, 0.95, VM.olive, 0, -0.075, -0.1, 24);
  C(g, 0.053, 0.06, VM.olive, 0, -0.075, -0.6, 24);
  C(g, 0.04, 0.13, VM.olive, 0, -0.075, 0.43, 24, 0.058, true);
  B(g, 0.03, 0.02, 0.5, VM.poly, 0, -0.03, -0.1);
  const warhead = new THREE.Group(); g.add(warhead);
  const cone = new THREE.ConeGeometry(0.04, 0.13, 18); cone.rotateX(-Math.PI / 2);
  const wh = new THREE.Mesh(cone, VM.warhead); wh.position.set(0, -0.075, -0.695); warhead.add(wh);
  C(warhead, 0.041, 0.03, VM.warheadTip, 0, -0.075, -0.64);
  B(g, 0.032, 0.105, 0.046, VM.grip, 0, -0.165, -0.04, -0.2);
  B(g, 0.03, 0.085, 0.036, VM.grip, 0, -0.155, -0.3);
  B(g, 0.006, 0.006, 0.05, VM.metal, 0, -0.13, -0.08);
  // mířidla
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0022, 8, 20), VM.metal); ring.position.set(0, 0, 0.02); g.add(ring);
  B(g, 0.004, 0.024, 0.004, VM.metal, 0, -0.014, 0.02);
  B(g, 0.0035, 0.03, 0.004, VM.metal, 0, -0.015, -0.3);
  B(g, 0.012, 0.008, 0.012, VM.metal, 0, -0.026, -0.3);
  rightArm(g, 0, -0.165, -0.04);
  const support = leftArm(g, -0.006, -0.16, -0.3);
  return { g, support, flash: addFlash(g, 0, -0.075, -0.78), warhead };
}
