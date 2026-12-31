/* =====================================================================
   SKINY ZBRANÍ + GRANÁT
   ===================================================================== */
const P_DIGI = (cols, cell = 10) => (g, S, mode, rnd) => { // digitální maskování
  if (mode === 'map') for (let i = 0; i < 1400; i++) {
    g.fillStyle = cols[Math.floor(rnd() * cols.length)];
    const x = Math.floor(rnd() * S / cell) * cell, y = Math.floor(rnd() * S / cell) * cell, w = cell * (1 + Math.floor(rnd() * 3)), h = cell * (1 + Math.floor(rnd() * 2));
    g.fillRect(x, y, w, h);
  }
};
const P_TIGER = (g, S, mode, rnd) => { // tygří pruhy
  if (mode !== 'map') return;
  g.fillStyle = '#121212';
  for (let i = 0; i < 26; i++) {
    const x = rnd() * S, w = 8 + rnd() * 18;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= S; y += 32) g.lineTo(x + Math.sin(y * 0.02 + i) * 26 + (rnd() - 0.5) * 10, y);
    for (let y = S; y >= 0; y -= 32) g.lineTo(x + w + Math.sin(y * 0.02 + i) * 26 + (rnd() - 0.5) * 6, y);
    g.closePath(); g.fill();
  }
};
const P_DAMASCUS = (g, S, mode, rnd) => { // vlnitá ocel
  g.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const y0 = rnd() * S, a = 6 + rnd() * 14, f = 0.01 + rnd() * 0.02, ph = rnd() * 7;
    g.strokeStyle = mode === 'map' ? (i % 2 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.18)') : mode === 'bump' ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.08)';
    g.beginPath(); for (let x = 0; x <= S; x += 8) { const y = y0 + Math.sin(x * f + ph) * a; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  }
};
/* klíče materiálů VM, které skin přebarví (tělo zbraní); hlavně, mířidla a drobnosti zůstávají */
const SKIN_KEYS = ['poly', 'tan', 'mlok', 'pmag', 'olive', 'slide', 'blued', 'tanGrip', 'grip'];
const SKINS = [
  { id: 'std', name: 'STANDARD' },
  { id: 'desert', name: 'POUŠŤ', mk: () => {
    const body = surfaceSet({ seed: 41, base: '#b09a6c', rough: 0.62, scratches: 70, scratchColor: 'rgba(70,55,35,.35)', edge: '#d8c9a4', edgeWidth: 12, noiseAmt: 0.8 });
    const steel = surfaceSet({ seed: 42, base: '#9c8862', rough: 0.45, pattern: P_BRUSHED, scratches: 60, edge: '#e0d4b4', edgeWidth: 10 });
    return { poly: [body], tan: [body], mlok: [body], pmag: [body], olive: [body], tanGrip: [body], grip: [body], slide: [steel, 0.5], blued: [steel, 0.5] };
  } },
  { id: 'woodland', name: 'LES', mk: () => {
    const c = surfaceSet({ seed: 43, base: '#4f5a33', rough: 0.7, pattern: P_CAMO(['#2d3a1e', '#6b5a37', '#1c1d16', '#556b2f', '#3d4a26']), scratches: 40, scratchColor: 'rgba(160,160,140,.3)', edge: '#8c8f7a', edgeWidth: 10 });
    return { poly: [c], tan: [c], mlok: [c], pmag: [c], olive: [c], tanGrip: [c], slide: [c, 0.3], blued: [c, 0.3] };
  } },
  { id: 'winter', name: 'ZIMA', mk: () => {
    const c = surfaceSet({ seed: 44, base: '#d8dde2', rough: 0.66, pattern: P_DIGI(['#aab3bc', '#eef2f5', '#7d8790', '#c4ccd3']), scratches: 40, scratchColor: 'rgba(60,70,80,.35)', edge: '#ffffff', edgeWidth: 8 });
    return { poly: [c], tan: [c], mlok: [c], pmag: [c], olive: [c], tanGrip: [c], slide: [c, 0.25], blued: [c, 0.25] };
  } },
  { id: 'tiger', name: 'TYGR', mk: () => {
    const c = surfaceSet({ seed: 45, base: '#d9781e', rough: 0.5, pattern: P_TIGER, scratches: 40, edge: '#f0b060', edgeWidth: 8 });
    return { poly: [c], tan: [c], mlok: [c], pmag: [c], olive: [c], slide: [c, 0.3], blued: [c, 0.3] };
  } },
  { id: 'gold', name: 'ZLATO', mk: () => {
    const gold = surfaceSet({ seed: 46, base: '#c9a13a', rough: 0.22, pattern: P_DAMASCUS, scratches: 30, scratchColor: 'rgba(255,240,190,.4)', edge: '#ffe9a8', edgeWidth: 10 });
    const black = surfaceSet({ seed: 47, base: '#16161a', rough: 0.5, pattern: P_STIPPLE, edge: '#3a3a40', edgeWidth: 8 });
    return { slide: [gold, 1], blued: [gold, 1], olive: [gold, 0.9], poly: [black], tan: [black], mlok: [black], pmag: [gold, 0.9], tanGrip: [black], grip: [black] };
  } },
  { id: 'ufo', name: 'UFO', mk: () => {
    const c = surfaceSet({ seed: 48, base: '#2a2142', rough: 0.3, pattern: P_HEX, scratches: 20, scratchColor: 'rgba(170,140,255,.3)', edge: '#7a66c0', edgeWidth: 8,
      emissive: (g, S, rnd) => { g.strokeStyle = '#3ff6ff'; g.lineWidth = 3; g.shadowColor = '#3ff6ff'; g.shadowBlur = 8; for (let i = 0; i < 12; i++) { let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { if (rnd() < 0.5) x += (rnd() - 0.5) * 120; else y += (rnd() - 0.5) * 120; g.lineTo(x, y); } g.stroke(); } } });
    return { poly: [c, 0.5, true], tan: [c, 0.5, true], mlok: [c, 0.5, true], pmag: [c, 0.5, true], olive: [c, 0.5, true], slide: [c, 0.7, true], blued: [c, 0.7, true] };
  } },
];
const SKIN_ORIG = {};
for (const k of SKIN_KEYS) { const m = VM[k]; SKIN_ORIG[k] = { map: m.map, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap, metalness: m.metalness, emissiveMap: m.emissiveMap, emissive: m.emissive.clone(), ei: m.emissiveIntensity }; }
const SKIN_CACHE = {};
const MODEL_MATS = []; // materiály načtených modelů zbraní (plní p4d_models.js)
function applySkin(id) {
  const sk = SKINS.find((s) => s.id === id) || SKINS[0];
  const defs = sk.mk ? (SKIN_CACHE[sk.id] || (SKIN_CACHE[sk.id] = sk.mk())) : {};
  for (const k of SKIN_KEYS) {
    const m = VM[k], o = SKIN_ORIG[k], d = defs[k];
    if (d) {
      const [set, metal = 0, glow = false] = d;
      m.map = set.map; m.roughnessMap = set.roughnessMap; m.bumpMap = set.bumpMap; m.metalness = metal;
      if (glow && set.emissiveMap) { m.emissiveMap = set.emissiveMap; m.emissive.setHex(0xffffff); m.emissiveIntensity = 1.4; } else { m.emissiveMap = o.emissiveMap; m.emissive.copy(o.emissive); m.emissiveIntensity = o.ei; }
    } else { m.map = o.map; m.roughnessMap = o.roughnessMap; m.bumpMap = o.bumpMap; m.metalness = o.metalness; m.emissiveMap = o.emissiveMap; m.emissive.copy(o.emissive); m.emissiveIntensity = o.ei; }
    m.needsUpdate = true;
  }
  const body = defs.poly || defs.slide;
  for (const o of MODEL_MATS) {
    o.m.map = body ? body[0].map : o.map; o.m.needsUpdate = true;
  }
  settings.skin = sk.id;
}
function skinName() { return 'SKIN ZBRANÍ: ' + (SKINS.find((s) => s.id === settings.skin) || SKINS[0]).name; }
function nextSkin() { const i = SKINS.findIndex((s) => s.id === (settings.skin || 'std')); applySkin(SKINS[(i + 1) % SKINS.length].id); saveSettings(); document.querySelectorAll('.skin').forEach((b) => (b.textContent = skinName())); }
document.querySelectorAll('.skin').forEach((b) => { b.textContent = skinName(); b.onclick = () => { SFX.init && SFX.init(); nextSkin(); }; });
if (settings.skin && settings.skin !== 'std') applySkin(settings.skin);

/* ---------- granát (tříštivý, ve stylu M67) ---------- */
const fragSet = surfaceSet({ seed: 51, base: '#4a5530', rough: 0.6, scratches: 50, scratchColor: 'rgba(170,170,150,.4)', edge: '#7d8466', edgeWidth: 6, size: 256,
  pattern: (g, S, mode) => { // rýhy tříštivého pláště
    g.lineWidth = 5;
    g.strokeStyle = mode === 'map' ? 'rgba(10,14,6,.55)' : mode === 'bump' ? 'rgba(0,0,0,.95)' : 'rgba(255,255,255,.25)';
    for (let i = 0; i <= S; i += S / 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); }
    for (let j = 0; j <= S; j += S / 6) { g.beginPath(); g.moveTo(0, j); g.lineTo(S, j); g.stroke(); }
  } });
const GRN = {
  body: new THREE.MeshStandardMaterial({ ...fragSet, bumpScale: 3, metalness: 0.35, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.32, metalness: 0.95 }),
  band: new THREE.MeshStandardMaterial({ color: 0xd9b322, roughness: 0.45, metalness: 0.2 }),
  led: new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }),
};
const GRN_GEO = {
  body: new THREE.SphereGeometry(1, 18, 14), fuse: new THREE.CylinderGeometry(0.36, 0.42, 0.5, 14), cap: new THREE.CylinderGeometry(0.3, 0.3, 0.12, 14),
  band: new THREE.TorusGeometry(0.62, 0.07, 6, 20), ring: new THREE.TorusGeometry(0.32, 0.045, 6, 18), spoon: new THREE.BoxGeometry(0.18, 1.2, 0.07), led: new THREE.SphereGeometry(0.11, 8, 6),
};
function makeGrenade(r = 0.07, withPin = true) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(GRN_GEO.body, GRN.body); body.scale.set(1, 1.12, 1); g.add(body);
  const band = new THREE.Mesh(GRN_GEO.band, GRN.band); band.rotation.x = Math.PI / 2; band.position.y = 0.72; g.add(band);
  const fuse = new THREE.Mesh(GRN_GEO.fuse, GRN.metal); fuse.position.y = 1.25; g.add(fuse);
  const cap = new THREE.Mesh(GRN_GEO.cap, GRN.metal); cap.position.y = 1.55; g.add(cap);
  const spoon = new THREE.Mesh(GRN_GEO.spoon, GRN.metal); spoon.position.set(0.55, 0.75, 0); spoon.rotation.z = -0.32; g.add(spoon);
  if (withPin) { const ring = new THREE.Mesh(GRN_GEO.ring, GRN.metal); ring.position.set(-0.5, 1.3, 0.1); ring.rotation.y = 0.5; g.add(ring); g.userData.ring = ring; }
  const led = new THREE.Mesh(GRN_GEO.led, GRN.led); led.position.set(0, 1.25, 0.4); g.add(led); g.userData.led = led; g.userData.spoon = spoon;
  g.scale.setScalar(r); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
/* ruka s granátem při hodu (v prostoru kamery) */
const throwHand = new THREE.Group(); throwHand.visible = false; weaponScene.add(throwHand);
{
  const fist = B(throwHand, 0.082, 0.05, 0.085, VM.glove, 0, -0.005, 0.01);          // dlaň
  for (let k = 0; k < 4; k++) {                                                       // prsty sevřené kolem granátu
    const fx = -0.03 + k * 0.02;
    C(throwHand, 0.0105, 0.04, VM.glove, fx, 0.035, -0.035).rotation.set(0.5, 0, 0);
    C(throwHand, 0.0095, 0.03, VM.glove, fx, 0.075, -0.06).rotation.set(1.3, 0, 0);
  }
  C(throwHand, 0.012, 0.05, VM.glove, 0.045, 0.06, 0.0).rotation.set(0.2, 0, -0.9);  // palec
  limb(throwHand, new V3(0.01, -0.02, 0.04), new V3(0.12, -0.3, 0.4), 0.075, VM.sleeve);
  const gr = makeGrenade(0.05); gr.position.set(0.005, 0.085, -0.035); gr.rotation.z = 0.2; throwHand.add(gr); throwHand.userData.gr = gr;
  throwHand.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  fist.renderOrder = 1;
}
function updateThrowHand() {
  const T = 0.6, t = P.throwT > 0 ? 1 - P.throwT / T : 1;
  throwHand.visible = P.throwT > 0 && t < 0.7;
  if (!throwHand.visible) return;
  const gr = throwHand.userData.gr;
  gr.visible = t < 0.22;                                      // granát odletí po ~0,13 s
  if (gr.userData.ring) gr.userData.ring.visible = t < 0.06;  // vytažená pojistka
  const a = t < 0.22 ? t / 0.22 : 1, b = t < 0.22 ? 0 : (t - 0.22) / 0.48;
  throwHand.position.set(0.24 - 0.12 * a - 0.04 * b, -0.36 + 0.26 * a - 0.2 * b, -0.42 - 0.18 * a - 0.12 * b);
  throwHand.rotation.set(-0.6 + 0.9 * a + 0.6 * b, 0.25, -0.3 + 0.3 * a);
}
