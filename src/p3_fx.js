
/* =====================================================================
   EFEKTY
   ===================================================================== */
/* ---------- stopovky ---------- */
const tracers = [];
for (let i = 0; i < 50; i++) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, toneMapped: false }));
  line.frustumCulled = false; line.visible = false; scene.add(line);
  tracers.push({ line, life: 0 });
}
let tracerIdx = 0;
function tracer(a, b, color = 0xfff0b0) {
  const t = tracers[tracerIdx++ % tracers.length], arr = t.line.geometry.attributes.position.array;
  arr[0] = a.x; arr[1] = a.y; arr[2] = a.z; arr[3] = b.x; arr[4] = b.y; arr[5] = b.z;
  t.line.geometry.attributes.position.needsUpdate = true;
  t.line.material.color.setHex(color); t.line.material.opacity = 1; t.line.visible = true; t.life = 0.06;
}

/* ---------- obtisky ---------- */
function decalPool(n, geo, mat) {
  const arr = [];
  for (let i = 0; i < n; i++) { const d = new THREE.Mesh(geo, mat); d.visible = false; d.renderOrder = 1; scene.add(d); arr.push(d); }
  let idx = 0;
  return {
    arr,
    put(point, normal, scale = 1) {
      const d = arr[idx++ % n];
      d.position.copy(point).addScaledVector(normal, 0.015);
      d.lookAt(tmpD.copy(point).add(normal)); d.rotateZ(R() * 6); d.scale.setScalar(scale * rand(0.8, 1.25)); d.visible = true;
    },
    clear() { arr.forEach((d) => (d.visible = false)); },
  };
}
const holeDecals = decalPool(140, new THREE.CircleGeometry(0.06, 10), new THREE.MeshBasicMaterial({ color: 0x100e0c, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
const bloodDecals = decalPool(70, new THREE.CircleGeometry(0.5, 12), new THREE.MeshBasicMaterial({ map: smokeTex, color: 0x2a9a18, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
const scorchDecals = decalPool(30, new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial({ map: softTex, color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
const UP = new V3(0, 1, 0);
function groundNormal(x, z, out = new V3()) {
  const e = 0.5; return out.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize();
}

/* ---------- billboard částice (glow + kouř) ---------- */
function billboardSystem(n, map, blending, toneMapped) {
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending, toneMapped });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float iAlpha;\nvarying float vAlpha;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = iAlpha;');
    sh.fragmentShader = 'varying float vAlpha;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
  };
  const geo = new THREE.PlaneGeometry(1, 1);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); alpha.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iAlpha', alpha);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = 2;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), white = new THREE.Color(1, 1, 1), data = [];
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, zero); mesh.setColorAt(i, white); data.push({ p: new V3(), v: new V3(), life: 0, max: 1, s0: 1, s1: 1, grav: 0, drag: 0, rot: 0, rv: 0, a: 1, fade: 0 }); }
  scene.add(mesh);
  return { mesh, data, alpha, n, idx: 0, zero };
}
const glowSys = billboardSystem(900, softTex, THREE.AdditiveBlending, false);
const smokeSys = billboardSystem(450, smokeTex, THREE.NormalBlending, true);
function emit(sys, pos, vel, s0, s1, life, color, o = {}) {
  const i = sys.idx++ % sys.n, d = sys.data[i];
  d.p.copy(pos); d.v.copy(vel); d.life = d.max = life; d.s0 = s0; d.s1 = s1;
  d.grav = o.grav || 0; d.drag = o.drag || 0; d.rot = R() * 6; d.rv = o.rv ?? rand(-1, 1); d.a = o.a ?? 1; d.fade = o.fade || 0;
  d.streak = o.streak || 0;
  d.wind = o.wind || 0;
  d.startColor = color;
  d.endColor = o.endColor || null;
  sys.mesh.setColorAt(i, color);
  sys.mesh.instanceColor.needsUpdate = true;
}
const _bq = new THREE.Quaternion(), _bz = new THREE.Quaternion(), _bm = new THREE.Matrix4(), _bs = new V3(), _zAxis = new V3(0, 0, 1);
const fxView = new THREE.Quaternion(), fxVelocity = new V3(), fxTint = new THREE.Color();
function updateBillboards(sys, dt) {
  let any = false, tinted = false;
  fxView.copy(camera.quaternion).invert();
  const breeze = MAP.id === 'desert' ? 2.2 : MAP.id === 'base' ? 0.8 : 0.45;
  for (let i = 0; i < sys.n; i++) {
    const d = sys.data[i]; if (d.life <= 0) continue;
    d.life -= dt; any = true;
    if (d.life <= 0) { sys.mesh.setMatrixAt(i, sys.zero); continue; }
    d.v.y -= d.grav * dt; if (d.drag) d.v.multiplyScalar(Math.max(0, 1 - d.drag * dt));
    d.p.addScaledVector(d.v, dt); d.rot += d.rv * dt;
    if (d.wind) {
      const drift = breeze * d.wind * dt * (1 - d.life / d.max);
      d.p.x += drift;
      d.p.z += drift * 0.4;
    }
    const t = 1 - d.life / d.max, s = d.s0 + (d.s1 - d.s0) * t;
    sys.alpha.array[i] = d.a * (d.fade ? Math.sin(Math.PI * t) : Math.min(1, (1 - t) * 2.5)) * Math.min(1, t * 12 + 0.3);
    if (d.endColor) {
      sys.mesh.setColorAt(i, fxTint.copy(d.startColor).lerp(d.endColor, THREE.MathUtils.smoothstep(t, 0.05, 0.82)));
      tinted = true;
    }
    // Délka stopy odpovídá rychlosti v rovině obrazu, ne rychlosti směrem ke kameře.
    let angle = d.rot, width = s;
    if (d.streak) {
      fxVelocity.copy(d.v).applyQuaternion(fxView);
      angle = Math.atan2(fxVelocity.y, fxVelocity.x);
      width += Math.min(s * 9, d.streak * Math.hypot(fxVelocity.x, fxVelocity.y));
    }
    _bq.copy(camera.quaternion).multiply(_bz.setFromAxisAngle(_zAxis, angle));
    sys.mesh.setMatrixAt(i, _bm.compose(d.p, _bq, _bs.set(width, s, s)));
  }
  if (tinted) sys.mesh.instanceColor.needsUpdate = true;
  if (any) { sys.mesh.instanceMatrix.needsUpdate = true; sys.alpha.needsUpdate = true; }
}

/* ---------- pevné úlomky (krev, hlína, třísky) ---------- */
const DN = 500;
const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), DN);
debris.frustumCulled = false; debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(debris);
const dd = [];
{ const z = new THREE.Matrix4().makeScale(0, 0, 0), w = new THREE.Color(1, 1, 1); for (let i = 0; i < DN; i++) { dd.push({ p: new V3(), v: new V3(), life: 0, max: 1, size: 0.05, grav: 9.8, rot: new THREE.Euler() }); debris.setMatrixAt(i, z); debris.setColorAt(i, w); } }
let debrisIdx = 0;
const COL = {
  blood: new THREE.Color(0x46e82a), bloodDark: new THREE.Color(0x1f8a12), dirt: new THREE.Color(0x4a4030), wood: new THREE.Color(0x7a5a35),
  concrete: new THREE.Color(0x8a8984), rock: new THREE.Color(0x77756f), metal: new THREE.Color(0x444444), crystal: new THREE.Color(0x40ffe0),
  spark: new THREE.Color(0xffc860), fire: new THREE.Color(0xff8a2a), fire2: new THREE.Color(0xffd27a), smoke: new THREE.Color(0x3a3836),
  smokeLight: new THREE.Color(0x6a6866), plasma: new THREE.Color(0x40ffc8), plasmaB: new THREE.Color(0x40a0ff), purple: new THREE.Color(0xb060ff), beam: new THREE.Color(0x2aff9a),
};
function burst(point, normal, color, count, speed, size, grav = 9.8, life = 0.7) {
  for (let i = 0; i < count; i++) {
    const idx = debrisIdx++ % DN, o = dd[idx];
    o.p.copy(point);
    o.v.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize().multiplyScalar(speed * rand(0.3, 1));
    if (normal) o.v.addScaledVector(normal, speed * 0.7);
    o.life = o.max = life * rand(0.6, 1.3); o.size = size * rand(0.6, 1.4); o.grav = grav; o.rot.set(R() * 6, R() * 6, R() * 6);
    debris.setColorAt(idx, color);
  }
  debris.instanceColor.needsUpdate = true;
}
const _dq = new THREE.Quaternion(), _dm = new THREE.Matrix4(), _ds = new V3();
function updateDebris(dt) {
  let any = false;
  for (let i = 0; i < DN; i++) {
    const o = dd[i]; if (o.life <= 0) continue;
    any = true; o.life -= dt;
    if (o.life <= 0) { debris.setMatrixAt(i, _dm.makeScale(0, 0, 0)); continue; }
    o.v.y -= o.grav * dt; o.p.addScaledVector(o.v, dt);
    const gy = H(o.p.x, o.p.z);
    if (o.p.y < gy) { o.p.y = gy; o.v.multiplyScalar(0.3); o.v.y = Math.abs(o.v.y) * 0.3; }
    o.rot.x += dt * 8; o.rot.y += dt * 6;
    const s = o.size * Math.min(1, o.life / o.max * 3);
    debris.setMatrixAt(i, _dm.compose(o.p, _dq.setFromEuler(o.rot), _ds.set(s, s, s)));
  }
  if (any) debris.instanceMatrix.needsUpdate = true;
}

/* ---------- rázové vlny ---------- */
// RingGeometry používá souřadnice celé kružnice. Zesílit střed úzkého prstence.
const waveTex = canvasTex(128, (g, n) => {
  const r = n / 2, gradient = g.createRadialGradient(r, r, 0, r, r, r);
  gradient.addColorStop(0.85, 'rgba(255,255,255,0)');
  gradient.addColorStop(0.95, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient; g.fillRect(0, 0, n, n);
}, 1, 1, false);
const rings = [];
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ map: waveTex, color: 0xffaa55, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); rings.push({ m, life: 0, max: 1, r: 1 });
}
let ringIdx = 0;
function shockRing(pos, radius, color) {
  const o = rings[ringIdx++ % rings.length];
  o.m.position.copy(pos); o.m.position.y = H(pos.x, pos.z) + 0.3; o.m.material.color.setHex(color); o.life = o.max = 0.45; o.r = radius; o.m.visible = true;
}
function updateRings(dt) {
  for (const o of rings) if (o.life > 0) {
    o.life = Math.max(0, o.life - dt); const t = 1 - o.life / o.max;
    o.m.scale.setScalar(0.25 + o.r * t * (2 - t) * 1.35); o.m.material.opacity = (1 - t) ** 2 * 0.7;
    if (o.life <= 0) o.m.visible = false;
  }
}

/* ---------- paprsky únosu (spawn) ---------- */
const beams = [];
for (let i = 0; i < 8; i++) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.0, 46, 24, 1, true), new THREE.MeshBasicMaterial({ map: softTex, color: 0x2aff9a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.visible = false; scene.add(m); beams.push({ m, life: 0, max: 1, x: 0, z: 0 });
}
function beamAt(x, z, dur = 1.8, color = 0x2aff9a) {
  const o = beams.find((b) => b.life <= 0) || beams[0];
  o.m.position.set(x, H(x, z) + 23, z); o.m.material.color.setHex(color); o.life = o.max = dur; o.x = x; o.z = z; o.m.visible = true;
  groundDecalFlash(x, z);
  return o;
}
function groundDecalFlash(x, z) { flashLight(tmpA.set(x, H(x, z) + 2, z), 0x2aff9a, 25, 18, 1.8); }
function updateBeams(dt) {
  for (const o of beams) if (o.life > 0) {
    o.life -= dt; const t = 1 - o.life / o.max;
    o.m.material.opacity = Math.sin(Math.PI * t) * 0.55; o.m.rotation.y += dt * 2;
    o.m.scale.set(0.6 + Math.sin(Math.PI * t) * 0.5, 1, 0.6 + Math.sin(Math.PI * t) * 0.5);
    if (R() < 0.7) emit(glowSys, tmpA.set(o.x + rand(-1.2, 1.2), H(o.x, o.z) + rand(0, 3), o.z + rand(-1.2, 1.2)), tmpB.set(0, rand(4, 10), 0), 0.3, 0.05, 1.2, COL.beam);
    if (o.life <= 0) o.m.visible = false;
  }
}

/* ---------- exploze ---------- */
const hotFlash = new THREE.Color(0xfff4ce), ionFlash = new THREE.Color(0xd0ffff);
const emberTint = new THREE.Color(0xde3810), ashTint = new THREE.Color(0x918a82);
function fxDetail(pos) {
  const distanceSq = pos.distanceToSquared(camera.position);
  return (HIGH() ? 1 : 0.55) * (distanceSq > 90 * 90 ? 0.35 : distanceSq > 45 * 45 ? 0.65 : 1);
}

function explosionFX(pos, radius, kind = 'fire') {
  const plasma = kind === 'plasma', detail = fxDetail(pos);
  const height = pos.y - H(pos.x, pos.z);
  const hot = plasma ? ionFlash : hotFlash, cool = plasma ? COL.plasmaB : emberTint;
  const color = plasma ? 0x40ffc8 : 0xff9a40;
  // Krátký záblesk, rozpínající se oblak a rychlé úlomky.
  emit(glowSys, pos, tmpB.set(0, 0, 0), radius * 1.7, radius * 0.35, 0.14, hot, { endColor: cool });
  const clouds = Math.ceil(18 * detail), sparks = Math.ceil(28 * detail);
  for (let i = 0; i < clouds; i++) {
    const v = tmpB.set(R() - 0.5, height < 1 ? R() * 0.7 : R() - 0.4, R() - 0.5);
    v.normalize().multiplyScalar(radius * rand(0.8, 2.1));
    emit(glowSys, pos, v, radius * 0.35, radius * rand(0.65, 1.15), rand(0.35, 0.75),
      plasma ? COL.plasma : COL.fire2, { drag: 3, grav: plasma ? 0 : -3, endColor: cool });
  }
  for (let i = 0; i < sparks; i++) {
    const v = tmpB.set(R() - 0.5, R() * 0.9, R() - 0.5).normalize().multiplyScalar(rand(8, 22));
    emit(glowSys, pos, v, 0.115, 0.035, rand(0.35, 0.9), hot,
      { streak: 0.038, grav: plasma ? 3 : 14, drag: 0.7, endColor: plasma ? COL.plasma : COL.spark });
  }
  if (!plasma) {
    for (let i = 0; i < Math.ceil(14 * detail); i++) {
      const offset = tmpA.copy(pos).add(tmpB.set(rand(-1, 1), rand(0, 1), rand(-1, 1)).multiplyScalar(radius * 0.32));
      emit(smokeSys, offset, tmpC.set(rand(-1, 1), rand(1.5, 3.5), rand(-1, 1)),
        radius * 0.4, radius * 1.35, rand(1.8, 3.2), COL.smoke,
        { drag: 0.8, grav: -0.75, a: 0.66, fade: 1, wind: 1, endColor: ashTint });
    }
  }
  flashLight(pos, color, 80, radius * 5, 0.45);
  if (height < 1.5) {
    burst(pos, UP, COL.dirt, Math.ceil(14 * detail), 9, 0.12, 14, 1.4);
    shockRing(pos, radius, plasma ? 0x40ffc8 : 0xffaa55);
    scorchDecals.put(tmpA.set(pos.x, H(pos.x, pos.z), pos.z), groundNormal(pos.x, pos.z), radius * 0.45);
  }
}

/* ---------- oheň ---------- */
function updateFires(dt) {
  for (const f of fireEmitters) {
    if (f.pos.distanceToSquared(camera.position) > 110 * 110) continue;
    const detail = fxDetail(f.pos);
    f.t += Math.min(dt, 0.1) * 26 * f.size * detail;
    while (f.t >= 1) {
      f.t -= 1;
      const base = tmpA.copy(f.pos).add(tmpB.set(rand(-0.4, 0.4) * f.size, 0, rand(-0.4, 0.4) * f.size));
      const rise = tmpC.set(rand(-0.3, 0.3), rand(1.5, 3) * f.size, rand(-0.3, 0.3));
      emit(glowSys, base, rise, 0.85 * f.size, 0.14, rand(0.5, 0.9), COL.fire2,
        { fade: 1, endColor: emberTint, streak: 0.16, wind: 0.35 });
      if (R() < 0.15) emit(glowSys, base, rise.multiplyScalar(1.7), 0.075, 0.018, rand(0.6, 1.4),
        COL.spark, { drag: 1, streak: 0.035, endColor: emberTint, wind: 1 });
      if (R() < 0.22) emit(smokeSys, tmpA.copy(f.pos).add(tmpB.set(0, 1.2 * f.size, 0)),
        tmpC.set(rand(-0.4, 0.4), rand(1.5, 2.5), rand(-0.4, 0.4)), 0.8 * f.size, 3 * f.size,
        rand(2.5, 4), COL.smoke, { a: 0.55, fade: 1, drag: 0.3, wind: 1, endColor: COL.smokeLight });
    }
  }
}

/* ---------- roztrhaná těla ---------- */
const gibs = [];
function gibEnemy(e, from, power) {
  e.g.updateMatrixWorld(true);
  for (const m of e.meshes) {
    if (!m.parent) continue;
    scene.attach(m);
    const dir = tmpA.copy(m.position).sub(from); dir.y = Math.max(dir.y, 0.3); dir.normalize();
    gibs.push({ m, v: dir.multiplyScalar(power * rand(0.5, 1.2)).add(tmpB.set(rand(-2, 2), rand(2, 6), rand(-2, 2))).clone(), av: new V3(rand(-10, 10), rand(-10, 10), rand(-10, 10)), life: rand(7, 9), bled: 0 });
  }
  const c = tmpC.copy(e.g.position); c.y += 1;
  burst(c, UP, COL.blood, 40, 9, 0.09, 12, 1.2);
  burst(c, UP, COL.bloodDark, 20, 6, 0.16, 12, 1.4);
  for (let i = 0; i < 12; i++) emit(glowSys, c, tmpB.set(rand(-1, 1), rand(0, 1), rand(-1, 1)).multiplyScalar(5), 0.8, 2, 0.6, COL.blood, { drag: 2, a: 0.5 });
  for (let i = 0; i < 4; i++) { const x = e.g.position.x + rand(-2.5, 2.5), z = e.g.position.z + rand(-2.5, 2.5); bloodDecals.put(tmpD.set(x, H(x, z), z), groundNormal(x, z), rand(1, 2.2)); }
}
function updateGibs(dt) {
  for (let i = gibs.length - 1; i >= 0; i--) {
    const g = gibs[i]; g.life -= dt;
    const gy = H(g.m.position.x, g.m.position.z) + 0.08;
    if (g.life < 1.5) g.m.position.y -= dt * 0.4;
    else {
      g.v.y -= 18 * dt; g.m.position.addScaledVector(g.v, dt);
      g.m.rotation.x += g.av.x * dt; g.m.rotation.y += g.av.y * dt; g.m.rotation.z += g.av.z * dt;
      if (g.m.position.y < gy) { g.m.position.y = gy; g.v.y *= -0.3; g.v.x *= 0.55; g.v.z *= 0.55; g.av.multiplyScalar(0.5); }
      g.bled += dt; if (g.bled > 0.06 && g.v.lengthSq() > 4) { g.bled = 0; burst(g.m.position, null, COL.blood, 1, 1, 0.06, 9, 0.6); }
    }
    if (g.life <= 0) { scene.remove(g.m); gibs.splice(i, 1); }
  }
}

/* ---------- čísla poškození ---------- */
const dmgNums = [];
{
  const layer = document.createElement('div'); layer.id = 'dmgNums'; document.body.appendChild(layer);
  for (let i = 0; i < 30; i++) { const el = document.createElement('div'); el.className = 'dn'; layer.appendChild(el); dmgNums.push({ el, life: 0, p: new V3(), vy: 0 }); }
}
let dnIdx = 0;
function damageNumber(pos, amount, crit) {
  const o = dmgNums[dnIdx++ % dmgNums.length];
  o.p.copy(pos); o.p.x += rand(-0.3, 0.3); o.life = 0.8; o.vy = 1.6;
  o.el.textContent = Math.round(amount); o.el.className = 'dn' + (crit ? ' crit' : '');
}
const _proj = new V3();
function updateDamageNumbers(dt) {
  for (const o of dmgNums) {
    if (o.life <= 0) { if (o.el.style.opacity !== '0') o.el.style.opacity = '0'; continue; }
    o.life -= dt; o.p.y += o.vy * dt; o.vy *= 0.95;
    _proj.copy(o.p).project(camera);
    if (_proj.z > 1) { o.el.style.opacity = '0'; continue; }
    o.el.style.transform = `translate(${(_proj.x * 0.5 + 0.5) * innerWidth}px,${(-_proj.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${0.8 + o.life * 0.5})`;
    o.el.style.opacity = Math.min(1, o.life * 3);
  }
}

function updateFX(dt) {
  for (const t of tracers) if (t.life > 0) { t.life -= dt; t.line.material.opacity = Math.max(0, t.life / 0.06); if (t.life <= 0) t.line.visible = false; }
  updateBillboards(glowSys, dt); updateBillboards(smokeSys, dt);
  updateDebris(dt); updateRings(dt); updateBeams(dt); updateFires(dt); updateGibs(dt); updateLights(dt); updateDamageNumbers(dt);
}
