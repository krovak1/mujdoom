/* =====================================================================
   UFOUNI V KRESLENÉM STYLU (ladí s postavami Toon Shooter Kitu)
   – kostra (pivoty nohou/rukou) i zóny zásahu zůstávají stejné
   ===================================================================== */
const TGEO = {};
const tSph = () => TGEO.sph || (TGEO.sph = new THREE.SphereGeometry(1, 28, 20));
function tCap(r, len) { const k = 'c' + r + ':' + len; return TGEO[k] || (TGEO[k] = new THREE.CapsuleGeometry(r, len, 6, 16)); }
function tRBox(w, h, d, rad) { const k = 'b' + [w, h, d, rad].join(':'); return TGEO[k] || (TGEO[k] = new RoundedBoxGeometry(w, h, d, 3, rad)); }
function tTorus(r, t) { const k = 't' + r + ':' + t; return TGEO[k] || (TGEO[k] = new THREE.TorusGeometry(r, t, 10, 28)); }
function tCone(r, h) { const k = 'k' + r + ':' + h; return TGEO[k] || (TGEO[k] = new THREE.ConeGeometry(r, h, 14)); }
function tCyl(r1, r2, h) { const k = 'y' + r1 + ':' + r2 + ':' + h; return TGEO[k] || (TGEO[k] = new THREE.CylinderGeometry(r1, r2, h, 18)); }
const toonMat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.42, metalness: o.m ?? 0.05, emissive: 0xffffff, emissiveIntensity: 0, ...(o.extra || {}) });
/* kus modelu: geometrie má skutečné rozměry → měřítko 1 (kromě koulí) */
function tp(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { return part(parent, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz); }
const T_EYE = new THREE.MeshStandardMaterial({ color: 0x07070d, roughness: 0.08, metalness: 0.3 });
const T_SHINE = new THREE.MeshBasicMaterial({ color: 0xffffff });
const T_TEETH = new THREE.MeshStandardMaterial({ color: 0xf4f0e0, roughness: 0.3 });
const T_GLASS = new THREE.MeshStandardMaterial({ color: 0x8fe8ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });
function bigEye(parent, x, y, z, w, h, tilt, mirror) { // velké lesklé oko + odlesk
  const e1 = tp(parent, tSph(), T_EYE, x, y, z, w, h, w * 0.45, 0, mirror * 0.35, mirror * tilt);
  const s = tp(parent, tSph(), T_SHINE, x + mirror * w * 0.25, y + h * 0.35, z + w * 0.36, w * 0.18, w * 0.18, w * 0.08);
  s.castShadow = false; return [e1, s];
}

/* ---------- ŠEDIVEC → „zelený mužíček“ ve skafandru ---------- */
function modelGrey(e) {
  const g = e.g;
  const skin = toonMat(0x86dc5a, { r: 0.45 }), suit = toonMat(0xe4e9f0, { r: 0.32, m: 0.25 }), trim = toonMat(0x7a4fd8, { r: 0.4 });
  e.mats.push(skin, suit, trim);
  e.legs = []; e.knees = []; e.arms = [];
  for (const s of [-1, 1]) {
    const hip = pivot(g, 0.11 * s, 0.84, 0);
    tp(hip, tCap(0.1, 0.24), suit, 0, -0.2, 0);
    const knee = pivot(hip, 0, -0.42, 0);
    tp(knee, tCap(0.09, 0.22), suit, 0, -0.17, 0);
    tp(knee, tRBox(0.24, 0.14, 0.34, 0.06), trim, 0, -0.38, 0.04);           // bota
    e.legs.push(hip); e.knees.push(knee);
  }
  tp(g, tCap(0.24, 0.26), suit, 0, 1.12, 0, 1.1, 1, 0.85);                  // trup
  tp(g, tTorus(0.25, 0.04), trim, 0, 0.93, 0, 1.08, 0.85, 1, Math.PI / 2);  // opasek
  tp(g, tSph(), glowGreen, 0, 1.2, 0.2, 0.065, 0.065, 0.02).castShadow = false; // znak na hrudi
  tp(g, tCyl(0.06, 0.07, 0.12), skin, 0, 1.42, 0);                         // krk
  const head = tp(g, tSph(), skin, 0, 1.72, 0.01, 0.37, 0.33, 0.34);        // velká hlava
  const jaw = tp(g, tSph(), skin, 0, 1.52, 0.07, 0.19, 0.16, 0.18);
  const eyes = [...bigEye(g, -0.14, 1.7, 0.27, 0.12, 0.085, 0.35, -1), ...bigEye(g, 0.14, 1.7, 0.27, 0.12, 0.085, 0.35, 1)];
  const ant = [];
  for (const s of [-1, 1]) { ant.push(tp(g, tCyl(0.015, 0.015, 0.3), trim, 0.15 * s, 2.1, -0.02, 1, 1, 1, 0, 0, -0.35 * s)); ant.push(tp(g, tSph(), glowGreen, 0.2 * s, 2.24, -0.02, 0.055, 0.055, 0.055)); }
  [head, jaw, ...eyes, ...ant].forEach((m) => (m.userData.head = true));
  for (const s of [-1, 1]) {
    const sh = pivot(g, 0.29 * s, 1.3, 0); sh.rotation.order = 'YXZ';
    tp(sh, tSph(), trim, 0, 0, 0, 0.1, 0.1, 0.1);                    // rameno
    tp(sh, tCap(0.075, 0.22), suit, 0, -0.18, 0);
    const el = pivot(sh, 0, -0.38, 0);
    tp(el, tCap(0.07, 0.2), skin, 0, -0.16, 0);
    tp(el, tSph(), skin, 0, -0.36, 0, 0.07, 0.06, 0.06);                   // dlaň
    for (let k = -1; k <= 1; k++) tp(el, tCap(0.018, 0.06), skin, k * 0.035, -0.43, 0.02);
    e.arms.push({ sh, el });
  }
  e.arms[1].sh.rotation.set(-1.45, -0.15, 0); e.arms[1].el.rotation.x = -0.1;
  e.arms[0].sh.rotation.set(-0.2, 0.2, 0.15);
  // kreslená paprsková pistole
  const gun = pivot(e.arms[1].el, 0, -0.42, 0.02);
  tp(gun, tCap(0.05, 0.16), trim, 0, 0, 0.08, 1, 1, 1, Math.PI / 2);
  for (let k = 0; k < 3; k++) tp(gun, tTorus(0.045, 0.012), suit, 0, 0, 0.0 + k * 0.06, 1, 1, 1);
  tp(gun, tSph(), glowGreen, 0, 0, 0.2, 0.04, 0.04, 0.04).castShadow = false;
  tp(gun, tRBox(0.04, 0.1, 0.06, 0.015), trim, 0, -0.07, 0.02);
  e.muzzle = pivot(gun, 0, 0, 0.24);
}

/* ---------- LOVEC → jednooká mimozemská potvora ---------- */
function modelHunter(e) {
  const g = e.g;
  const skin = toonMat(0xd8509e, { r: 0.38 }), stripe = toonMat(0x6a2a8c, { r: 0.4 }), spike = toonMat(0xffd23c, { r: 0.35 }), leg = toonMat(0x2bb7b0, { r: 0.4 });
  e.mats.push(skin, stripe, spike, leg);
  const body = pivot(g, 0, 0.7, 0); e.body = body;
  tp(body, tSph(), skin, 0, 0, 0, 0.36, 0.3, 0.6);                              // tělo
  for (let i = 0; i < 3; i++) tp(body, tTorus(0.3 - Math.abs(i - 1) * 0.05, 0.035), stripe, 0, 0.02, 0.28 - i * 0.24, 1.15, 0.95, 1, 0, 0, 0).scale.set(1.15, 0.95, 1);
  for (let i = 0; i < 4; i++) tp(body, tCone(0.06, 0.2), spike, 0, 0.3, 0.3 - i * 0.18, 1, 1, 1, -0.35);
  e.tail = tp(body, tCone(0.07, 0.42), stripe, 0, 0.06, -0.7, 1, 1, 1, -Math.PI / 2 - 0.35);  // ocas
  const head = tp(body, tSph(), skin, 0, 0.1, 0.58, 0.26, 0.24, 0.26); head.userData.head = true;
  const eyeW = tp(body, tSph(), T_SHINE, 0, 0.16, 0.76, 0.13, 0.13, 0.08); eyeW.userData.head = true; // velké oko
  const pupil = tp(body, tSph(), T_EYE, 0, 0.16, 0.83, 0.07, 0.08, 0.03); pupil.userData.head = true;
  const glint = tp(body, tSph(), redEyeMat, 0.02, 0.19, 0.855, 0.02, 0.02, 0.01); glint.userData.head = true; glint.castShadow = false;
  // tlama se zuby
  const mouth = tp(body, tSph(), stripe, 0, -0.04, 0.74, 0.16, 0.05, 0.06); mouth.userData.head = true;
  for (let k = -2; k <= 2; k++) { const t = tp(body, tCone(0.018, 0.05), T_TEETH, k * 0.05, -0.02, 0.78, 1, 1, 1, Math.PI); t.userData.head = true; }
  for (const s of [-1, 1]) { const a = tp(body, tCyl(0.012, 0.012, 0.22), stripe, 0.1 * s, 0.38, 0.6, 1, 1, 1, -0.4, 0, -0.4 * s); a.userData.head = true; const b = tp(body, tSph(), spike, 0.15 * s, 0.47, 0.64, 0.035, 0.035, 0.035); b.userData.head = true; }
  e.legs = []; e.knees = [];
  for (const [sx, sz] of [[-1, 0.35], [1, 0.35], [-1, -0.35], [1, -0.35]]) {
    const hip = pivot(body, 0.3 * sx, -0.04, sz); hip.rotation.z = sx * -0.9;
    tp(hip, tCap(0.06, 0.34), leg, 0, -0.22, 0);
    const knee = pivot(hip, 0, -0.44, 0); knee.rotation.z = sx * 1.5;
    tp(knee, tCap(0.05, 0.36), leg, 0, -0.22, 0);
    tp(knee, tSph(), spike, 0, -0.45, 0, 0.06, 0.05, 0.06);
    e.legs.push(hip); e.knees.push(knee);
  }
  e.muzzle = pivot(body, 0, 0, 0.8);
}

/* ---------- DRON → létající talíř s ufounem v kopuli ---------- */
function modelDrone(e) {
  const g = e.g, s = new THREE.Group(); g.add(s);
  const hull = toonMat(0xc9d2de, { r: 0.25, m: 0.6 }), rim = toonMat(0xff4f8b, { r: 0.4 }), pilot = toonMat(0x86dc5a, { r: 0.45 });
  e.mats.push(hull, rim, pilot);
  tp(s, tSph(), hull, 0, 0, 0, 0.82, 0.2, 0.82);                                   // disk
  tp(s, tTorus(0.8, 0.06), rim, 0, 0, 0, 1, 1, 1, Math.PI / 2);                     // obruba
  const dome = tp(s, tSph(), T_GLASS, 0, 0.14, 0, 0.36, 0.3, 0.36); dome.castShadow = false;
  const under = tp(s, tSph(), glowGreen, 0, -0.16, 0, 0.24, 0.06, 0.24); under.castShadow = false;
  const lights = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const l = tp(s, tSph(), i % 2 ? glowGreen : glowOrange, Math.cos(a) * 0.68, 0.06, Math.sin(a) * 0.68, 0.045, 0.045, 0.045); l.castShadow = false; lights.push(l); }
  // pilot (kopule se netočí s talířem)
  const ph = pivot(g, 0, 0.17, 0);
  const head = tp(ph, tSph(), pilot, 0, 0.04, 0, 0.17, 0.15, 0.16);
  const pe = [...bigEye(ph, -0.06, 0.06, 0.12, 0.05, 0.035, 0.35, -1), ...bigEye(ph, 0.06, 0.06, 0.12, 0.05, 0.035, 0.35, 1)];
  [dome, under, head, ...pe].forEach((m) => (m.userData.head = true)); // kopule, pilot a spodní jádro = slabá místa
  const gun = pivot(g, 0, -0.14, 0.35);
  tp(gun, tCap(0.045, 0.14), rim, 0, 0, 0.05, 1, 1, 1, Math.PI / 2);
  tp(gun, tSph(), redEyeMat, 0, 0, 0.16, 0.035, 0.035, 0.035).castShadow = false;
  e.saucer = s; e.muzzle = pivot(g, 0, -0.14, 0.55);
}

/* ---------- KOLOS / VLÁDCE → obří tříoký ufoun v pancíři ---------- */
function modelBrute(e, boss) {
  const g = e.g;
  const skin = toonMat(boss ? 0xc23b3b : 0x8d5ad8, { r: 0.45 });
  const armor = toonMat(boss ? 0xe1b22e : 0x2db3a6, { r: 0.3, m: boss ? 0.6 : 0.25 });
  const dark = toonMat(boss ? 0x4a1d1d : 0x31275a, { r: 0.45 });
  const glow = boss ? glowPurple : glowOrange;
  e.mats.push(skin, armor, dark);
  e.legs = []; e.knees = []; e.arms = [];
  for (const s of [-1, 1]) {
    const hip = pivot(g, 0.3 * s, 1.15, 0);
    tp(hip, tCap(0.17, 0.36), skin, 0, -0.3, 0);
    const knee = pivot(hip, 0, -0.6, 0);
    tp(knee, tCap(0.15, 0.3), dark, 0, -0.24, 0);
    tp(knee, tRBox(0.36, 0.22, 0.52, 0.09), armor, 0, -0.5, 0.08);                 // chodidlo
    tp(knee, tSph(), armor, 0, 0.02, 0.08, 0.16, 0.14, 0.12);                      // koleno
    e.legs.push(hip); e.knees.push(knee);
  }
  tp(g, tSph(), skin, 0, 1.38, 0.02, 0.5, 0.42, 0.42);                             // břicho
  tp(g, tRBox(1.02, 0.78, 0.64, 0.2), armor, 0, 1.8, 0);                           // hrudní pancíř
  tp(g, tTorus(0.36, 0.06), dark, 0, 1.08, 0, 1.3, 1.1, 1, Math.PI / 2);           // opasek
  const core = tp(g, tSph(), glow, 0, 1.82, 0.33, 0.15, 0.15, 0.07); core.castShadow = false; e.core = core; e.coreS = [0.15, 0.15, 0.07];
  tp(g, tTorus(0.17, 0.035), dark, 0, 1.82, 0.32, 1, 1, 1);
  for (const s of [-1, 1]) tp(g, tSph(), armor, 0.62 * s, 2.12, 0, 0.32, 0.26, 0.34); // ramena
  // hlava: menší, tři svítící oči, velká čelist
  const head = tp(g, tSph(), skin, 0, 2.36, 0.14, 0.27, 0.25, 0.26);
  const jaw = tp(g, tRBox(0.36, 0.14, 0.3, 0.06), dark, 0, 2.2, 0.2);
  const eyes = [];
  for (const [x, y] of [[-0.11, 2.42], [0.11, 2.42], [0, 2.53]]) { const ey = tp(g, tSph(), glow, x, y, 0.385, 0.065, 0.065, 0.035); ey.castShadow = false; eyes.push(ey); }
  for (let k = -2; k <= 2; k++) eyes.push(tp(g, tCone(0.025, 0.07), T_TEETH, k * 0.06, 2.29, 0.35, 1, 1, 1, Math.PI));
  [head, jaw, ...eyes].forEach((m) => (m.userData.head = true));
  core.userData.head = true; // svítící jádro na hrudi = slabé místo
  const hbx = part(g, EG.box, HITMAT_E, 0, 2.36, 0.22, 0.55, 0.5, 0.48); hbx.castShadow = false; hbx.userData.head = true;
  if (boss) { // koruna z rohů
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.38; tp(g, tCone(0.06, 0.34), armor, Math.sin(a) * 0.24, 2.66, 0.1 + Math.cos(a) * 0.04 - 0.04, 1, 1, 1, -0.15, 0, -a).userData.head = true; }
  } else for (const s of [-1, 1]) tp(g, tCone(0.05, 0.22), dark, 0.18 * s, 2.58, 0.1, 1, 1, 1, -0.2, 0, -0.5 * s).userData.head = true;
  for (const s of [-1, 1]) {
    const sh = pivot(g, 0.7 * s, 1.98, 0); sh.rotation.order = 'YXZ';
    tp(sh, tCap(0.15, 0.36), skin, 0, -0.3, 0);
    const el = pivot(sh, 0, -0.6, 0);
    tp(el, tCap(0.16, 0.32), dark, 0, -0.26, 0);
    tp(el, tRBox(0.38, 0.3, 0.38, 0.1), armor, 0, -0.18, 0);                       // chránič předloktí
    e.arms.push({ sh, el });
  }
  e.muzzles = [];
  for (const i of boss ? [0, 1] : [1]) {
    e.arms[i].sh.rotation.set(-1.3, i ? -0.15 : 0.15, 0);
    const cn = pivot(e.arms[i].el, 0, -0.55, 0);
    tp(cn, tCyl(0.17, 0.2, 0.42), armor, 0, 0, 0);
    tp(cn, tTorus(0.17, 0.04), dark, 0, -0.18, 0, 1, 1, 1, Math.PI / 2);
    tp(cn, tSph(), glow, 0, -0.24, 0, 0.12, 0.06, 0.12).castShadow = false;
    e.muzzles.push(pivot(cn, 0, -0.3, 0));
  }
  if (!boss) { // levá ruka: tříprstá pěst
    e.arms[0].sh.rotation.set(-0.2, 0, 0.2);
    for (let k = -1; k <= 1; k++) tp(e.arms[0].el, tCap(0.05, 0.12), skin, k * 0.09, -0.55, 0.04);
  }
  e.muzzle = e.muzzles[0];
}

// Sestavit až po registraci zásahových zón. Dekorace nemají vlastní zásahy.
function rigEnemy(e) {
  const { g, type } = e;
  e.motionTime = e.phase;
  e.impactT = 0;
  e.pitch = e.roll = 0;
  if (type === 'hunter') {
    e.pose = e.body;
    return;
  }
  const height = type === 'grey' ? 0.84 : type === 'drone' ? 0 : 1.15;
  const pose = e.pose = pivot(g, 0, height, 0);
  for (const child of [...g.children]) {
    if (child === pose || e.legs?.includes(child)) continue;
    child.position.y -= height;
    pose.add(child);
  }
  if (type === 'drone') {
    // Světelný prstenec pod diskem.
    tp(e.saucer, tTorus(0.46, 0.018), glowGreen, 0, -0.164, 0, 1, 1, 1, Math.PI / 2).castShadow = false;
  } else if (type === 'grey') {
    tp(pose, tTorus(0.085, 0.016), e.mats[2], 0, 1.2 - height, 0.194);
    tp(pose, tRBox(0.28, 0.38, 0.14, 0.045), e.mats[2], 0, 1.17 - height, -0.21);
    tp(pose, EG.box, glowGreen, 0, 1.18 - height, -0.282, 0.16, 0.045, 0.01).castShadow = false;
  } else {
    for (const side of [-1, 1]) {
      tp(pose, EG.box, type === 'boss' ? glowPurple : glowOrange,
        side * 0.305, 1.82 - height, 0.323, 0.12, 0.055, 0.015, 0, 0, side * 0.32).castShadow = false;
    }
  }
}
