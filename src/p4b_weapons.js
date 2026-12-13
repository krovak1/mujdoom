
/* =====================================================================
   DEFINICE ZBRANÍ, STŘELBA, PROJEKTILY, GRANÁTY, NA BLÍZKO
   ===================================================================== */
const W = [
  { id: 'pistol', name: 'P226 PISTOLE', dmg: 38, head: 2.5, rpm: 430, auto: false, mag: 12, maxRes: Infinity, res: Infinity, reload: 1.25, spread: 0.009, bloomAdd: 0.006, pellets: 1, recoil: 0.032, kick: 0.035, range: 170, falloff: [30, 90, 0.6], sound: 'pistol', fovAds: 60, hip: new V3(0.12, -0.11, -0.33), ads: new V3(0, 0, -0.3), unlocked: true, type: 'hit', ...buildPistol() },
  { id: 'rifle', name: 'M4A1 KARABINA', dmg: 28, head: 2.2, rpm: 720, auto: true, mag: 30, maxRes: 300, res: 150, reload: 2.0, spread: 0.006, bloomAdd: 0.0035, pellets: 1, recoil: 0.021, kick: 0.025, range: 260, falloff: [60, 160, 0.7], sound: 'rifle', fovAds: 46, hip: new V3(0.13, -0.105, -0.3), ads: new V3(0, 0, -0.27), unlocked: true, type: 'hit', ...buildRifle() },
  { id: 'shotgun', name: 'M870 BROKOVNICE', dmg: 19, head: 1.5, rpm: 75, auto: false, mag: 6, maxRes: 48, res: 24, reload: 2.4, spread: 0.055, bloomAdd: 0, pellets: 10, recoil: 0.075, kick: 0.07, range: 70, falloff: [8, 35, 0.25], sound: 'shotgun', fovAds: 62, hip: new V3(0.13, -0.11, -0.31), ads: new V3(0, 0, -0.26), unlocked: true, type: 'hit', ...buildShotgun() },
  { id: 'plasma', name: 'PLAZMOVÁ PUŠKA', dmg: 34, splash: 14, splashR: 1.8, head: 1.6, rpm: 560, auto: true, mag: 40, maxRes: 240, res: 120, reload: 1.7, spread: 0.01, bloomAdd: 0.002, pellets: 1, recoil: 0.012, kick: 0.018, speed: 75, sound: 'plasma', fovAds: 55, hip: new V3(0.13, -0.1, -0.31), ads: new V3(0, 0, -0.28), unlocked: false, type: 'proj', ...buildPlasma() },
  { id: 'rocket', name: 'RAKETOMET RL-4', dmg: 80, splash: 240, splashR: 7, head: 1, rpm: 50, auto: false, mag: 1, maxRes: 12, res: 5, reload: 2.2, spread: 0.002, bloomAdd: 0, pellets: 1, recoil: 0.06, kick: 0.09, speed: 48, sound: 'rocket', fovAds: 52, hip: new V3(0.17, -0.075, -0.4), ads: new V3(0, 0.0, -0.3), unlocked: false, type: 'proj', ...buildRocket() },
];
W.forEach((w, i) => { w.idx = i; w.g.visible = false; weaponScene.add(w.g); if (w.pump) w.pumpZ = w.pump.position.z; });
let WS = [];
const magOf = (w) => (w.mag <= 1 ? w.mag : Math.round(w.mag * P.mods.mag));
const maxResOf = (w) => (w.maxRes === Infinity ? Infinity : Math.round(w.maxRes * P.mods.mag));

/* ---------- geometrie ---------- */
function segPointDist2(a, b, p) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 0 ? ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2 : 0;
  t = clamp(t, 0, 1);
  const x = a.x + abx * t - p.x, y = a.y + aby * t - p.y, z = a.z + abz * t - p.z;
  return x * x + y * y + z * z;
}

/* ---------- projektily ---------- */
const projectiles = [];
const projGeo = new THREE.SphereGeometry(1, 10, 8);
const projMats = {
  plasma: new THREE.MeshBasicMaterial({ color: 0x9ffff0, toneMapped: false }),
  bolt: new THREE.MeshBasicMaterial({ color: 0x9fffb0, toneMapped: false }),
  heavy: new THREE.MeshBasicMaterial({ color: 0xffa060, toneMapped: false }),
  boss: new THREE.MeshBasicMaterial({ color: 0xd090ff, toneMapped: false }),
  grenade: new THREE.MeshStandardMaterial({ color: 0x3d4a2a, roughness: 0.6, metalness: 0.3 }),
};
const rocketGeo = (() => { const c = new THREE.CylinderGeometry(0.05, 0.05, 0.5, 10); c.rotateX(Math.PI / 2); return c; })();
const grenadeGeo = new THREE.SphereGeometry(0.07, 10, 8);
function spawnProjectile(o) {
  let mesh;
  if (o.kind === 'rocket') mesh = new THREE.Mesh(rocketGeo, VM.olive);
  else if (o.kind === 'grenade') mesh = new THREE.Mesh(grenadeGeo, projMats.grenade);
  else { mesh = new THREE.Mesh(projGeo, projMats[o.kind] || projMats.bolt); mesh.scale.setScalar(o.size || 0.12); }
  mesh.position.copy(o.pos); scene.add(mesh);
  const p = { life: 6, grav: 0, splash: 0, splashR: 0, ...o, mesh, pos: mesh.position, vel: o.vel.clone(), prev: new V3(), color: o.color || COL.plasma, trailT: 0 };
  projectiles.push(p);
  return p;
}
function removeProjectile(i) { scene.remove(projectiles[i].mesh); projectiles.splice(i, 1); }
function updateProjectiles(dt) {
  const pc = tmpC.set(P.pos.x, P.pos.y + P.eye * 0.6, P.pos.z);
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.prev.copy(p.pos);
    p.vel.y -= p.grav * dt;
    p.pos.addScaledVector(p.vel, dt);
    // stopa
    p.trailT += dt;
    if (p.kind === 'rocket') {
      p.mesh.lookAt(tmpA.copy(p.pos).add(p.vel));
      emit(glowSys, p.pos, tmpB.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0.5, 0.15, 0.25, COL.fire);
      if (p.trailT > 0.02) { p.trailT = 0; emit(smokeSys, p.pos, tmpB.set(rand(-0.5, 0.5), rand(0, 1), rand(-0.5, 0.5)), 0.4, 1.8, 1.8, COL.smokeLight, { a: 0.6, fade: 1 }); }
    } else if (p.kind !== 'grenade') {
      if (p.trailT > 0.016) { p.trailT = 0; emit(glowSys, p.pos, tmpB.set(0, 0, 0), (p.size || 0.12) * 5, 0.05, 0.22, p.color); }
    }
    let hit = false;
    if (p.kind === 'grenade') {
      p.fuse -= dt;
      if (pointInSolid(p.pos)) {
        const gy = H(p.pos.x, p.pos.z);
        p.pos.copy(p.prev);
        if (p.prev.y - gy < 0.3 || pointInSolid(tmpA.set(p.prev.x, p.prev.y - 0.2, p.prev.z))) { p.vel.y = Math.abs(p.vel.y) * 0.35; p.vel.x *= 0.6; p.vel.z *= 0.6; }
        else { p.vel.x *= -0.45; p.vel.z *= -0.45; p.vel.y *= 0.6; }
        if (p.vel.length() > 2.5) SFX.clink();
      }
      p.mesh.rotation.x += dt * 10;
      if (p.fuse <= 0) { explodeAt(p.pos, p.splashR, p.splash, 'player', 'fire'); removeProjectile(i); continue; }
    } else if (p.owner === 'enemy') {
      const rr = 0.5 + (p.size || 0.12);
      if (G.state === 'playing' && segPointDist2(p.prev, p.pos, pc) < rr * rr) {
        hit = true;
        if (!p.splash) damagePlayer(p.dmg, p.from);
      } else if (segPointDist2(p.prev, p.pos, pc) < 9 && !p.whizzed) { p.whizzed = true; SFX.whiz(-Math.sin(relAngle(p.pos.x, p.pos.z)) * 0.8); }
    } else {
      for (const e of enemies) {
        if (e.dead) continue;
        const c = tmpA.set(e.g.position.x, e.g.position.y + e.T.h * 0.5 * e.T.scale, e.g.position.z);
        const rr = e.T.rad * e.T.scale + (p.kind === 'rocket' ? 0.15 : 0.1);
        if (segPointDist2(p.prev, p.pos, c) < rr * rr) {
          hit = true;
          if (p.dmg) hurtEnemy(e, p.dmg * P.mods.dmg, false, p.pos.clone(), p.vel.clone().normalize(), { from: p.prev, explosive: p.kind === 'rocket' });
          break;
        }
      }
    }
    if (!hit && p.kind !== 'grenade' && pointInSolid(p.pos)) hit = true;
    if (hit || p.life <= 0) {
      if (p.splash) explodeAt(p.pos, p.splashR, p.splash, p.owner, p.kind === 'rocket' ? 'fire' : 'plasma', p.from);
      else {
        for (let k = 0; k < 8; k++) emit(glowSys, p.pos, tmpB.set(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).multiplyScalar(4), 0.35, 0.05, 0.3, p.color, { drag: 3 });
        emit(glowSys, p.pos, tmpB.set(0, 0, 0), 1.2, 0.2, 0.15, p.color);
        if (p.owner === 'player') SFX.plasmaImpact(0.6);
      }
      removeProjectile(i);
    }
  }
}

/* ---------- exploze s poškozením ---------- */
function explodeAt(pos, radius, dmg, owner, kind, from) {
  explosionFX(pos, radius, kind);
  const dist = pos.distanceTo(camera.position), rel = relAngle(pos.x, pos.z);
  if (kind === 'fire' || radius > 3) SFX.explosion(clamp(1.2 - dist / 120, 0.1, 1.2), -Math.sin(rel) * 0.7);
  else SFX.plasmaImpact(clamp(1 - dist / 60, 0.1, 1), -Math.sin(rel) * 0.7);
  P.shake = Math.max(P.shake, clamp(1.6 - dist / (radius * 4), 0, 1.4));
  if (owner === 'player' || owner === 'strike') {
    for (const e of enemies) {
      if (owner === 'strike' && inShelter(e.g.position)) continue;
      if (e.dead) continue;
      const c = tmpA.set(e.g.position.x, e.g.position.y + e.T.h * 0.5 * e.T.scale, e.g.position.z);
      const d = c.distanceTo(pos);
      if (d < radius + e.T.rad) hurtEnemy(e, dmg * P.mods.dmg * clamp(1 - d / (radius + e.T.rad), 0.25, 1), false, c.clone(), c.clone().sub(pos).normalize(), { explosive: true, from: pos.clone() });
    }
  }
  const pd = tmpB.set(P.pos.x, P.pos.y + 0.9, P.pos.z).distanceTo(pos);
  if (pd < radius && !(owner === 'strike' && inShelter(tmpC.set(P.pos.x, P.pos.y + 1, P.pos.z)))) {
    const f = clamp(1 - pd / radius, 0.2, 1);
    damagePlayer(dmg * f * (owner === 'player' ? 0.25 : owner === 'strike' ? 0.8 : 1), from || pos);
    const push = tmpC.set(P.pos.x - pos.x, 0, P.pos.z - pos.z).normalize().multiplyScalar(8 * f);
    P.vel.x += push.x; P.vel.z += push.z; P.vel.y += 3 * f;
  }
}

/* ---------- hráčova střelba ---------- */
const ray = new THREE.Raycaster();
const _f = new V3(), _r = new V3(), _u = new V3();
function currentSpread() {
  const w = W[P.wi];
  let s = w.spread + WS[P.wi].bloom;
  s += Math.hypot(P.vel.x, P.vel.z) / 9.2 * 0.035 * (w.id === 'shotgun' ? 0.3 : 1);
  if (!P.onGround) s += 0.04;
  if (P.crouch) s *= 0.7;
  s *= 1 - P.ads * (w.id === 'shotgun' ? 0.25 : 0.75);
  return s;
}
function startReload() {
  const w = W[P.wi], s = WS[P.wi];
  if (P.reloadT > 0 || P.switchT > 0 || s.ammo >= magOf(w) || s.res <= 0) return;
  P.reloadT = P.reloadMax = w.reload * P.mods.reload; SFX.reload(P.reloadT);
}
function switchWeapon(n) {
  if (n === P.wi || P.switchT > 0 || !W[n] || !W[n].unlocked) return;
  P.wi = n; P.switchT = 0.4 * P.mods.reload; P.reloadT = 0; vm.pumpT = 0; SFX.swap();
  updateSlots();
}
function cycleWeapon(dir) {
  for (let k = 1; k <= W.length; k++) { const n = (P.wi + dir * k + W.length * 5) % W.length; if (W[n].unlocked) { switchWeapon(n); return; } }
}
function tryFire() {
  const w = W[P.wi], s = WS[P.wi];
  if (P.switchT > 0 || P.reloadT > 0 || P.throwT > 0 || P.meleeT > 0 || G.time < s.next) return false;
  if (s.ammo <= 0) { SFX.empty(); s.next = G.time + 0.3; if (s.res > 0) startReload(); return true; }
  s.ammo--; s.next = G.time + 60 / w.rpm;
  camera.updateMatrixWorld();
  const origin = camera.getWorldPosition(new V3());
  camera.matrixWorld.extractBasis(_r, _u, _f); _f.negate();
  const muzzleW = origin.clone().addScaledVector(_r, 0.12).addScaledVector(_u, -0.1).addScaledVector(_f, 0.7);
  if (w.type === 'hit') fireHitscan(w, origin, muzzleW);
  else {
    const sp = currentSpread(), dir = _f.clone().addScaledVector(_r, rand(-1, 1) * sp).addScaledVector(_u, rand(-1, 1) * sp).normalize();
    // míříme na bod pod zaměřovačem (zarovnání projektilu)
    ray.set(origin, _f); ray.far = 300;
    const h = ray.intersectObjects(shootables, false)[0];
    const target = h ? h.point : origin.clone().addScaledVector(_f, 300);
    const start = w.id === 'rocket' ? origin.clone().addScaledVector(_u, -0.08).addScaledVector(_f, 0.6) : muzzleW;
    const d2 = target.clone().sub(start).normalize().lerp(dir, 0.5).normalize();
    if (w.id === 'rocket') {
      spawnProjectile({ kind: 'rocket', owner: 'player', pos: start, vel: d2.multiplyScalar(w.speed), dmg: w.dmg, splash: w.splash, splashR: w.splashR, life: 5 });
      for (let k = 0; k < 10; k++) emit(smokeSys, origin.clone().addScaledVector(_f, -0.6).addScaledVector(_r, 0.15), tmpB.copy(_f).multiplyScalar(-rand(3, 8)).add(tmpC.set(rand(-1, 1), rand(0, 1), rand(-1, 1))), 0.5, 2.5, 1.5, COL.smokeLight, { a: 0.6, fade: 1, drag: 2 });
    } else {
      spawnProjectile({ kind: 'plasma', owner: 'player', pos: start, vel: d2.multiplyScalar(w.speed), dmg: w.dmg, splash: w.splash, splashR: w.splashR, size: 0.07, color: COL.plasma, life: 3 });
    }
  }
  const k = (P.ads > 0.5 ? 0.65 : 1) * (P.crouch ? 0.8 : 1);
  P.pitch = clamp(P.pitch + w.recoil * k * 0.35, -1.5, 1.5);
  P.recoilP += w.recoil * k * 0.65; P.recoilY += rand(-1, 1) * w.recoil * 0.4 * k;
  s.bloom = Math.min(0.035, s.bloom + w.bloomAdd);
  vm.kick += w.kick; flashT = 0.05; vm.heat = Math.min(1, vm.heat + 0.12);
  P.shake = Math.max(P.shake, w.id === 'shotgun' || w.id === 'rocket' ? 0.5 : 0.15);
  SFX.shot(w.sound);
  if (w.pump && s.ammo > 0) { vm.pumpT = 0.55; SFX.pump(); }
  alertNoise();
  return true;
}
function fireHitscan(w, origin, muzzleW) {
  const spread = currentSpread();
  let hitAny = false, killed = false, head = false;
  for (let i = 0; i < w.pellets; i++) {
    const r = spread * Math.sqrt(R()), th = R() * Math.PI * 2;
    const dir = _f.clone().addScaledVector(_r, Math.cos(th) * r).addScaledVector(_u, Math.sin(th) * r).normalize();
    ray.set(origin, dir); ray.far = w.range;
    const hits = ray.intersectObjects(shootables, false);
    const showTracer = i === 0 || R() < 0.3;
    if (hits.length) {
      const h = hits[0], e = h.object.userData.enemy;
      if (e) {
        if (!e.dead) {
          const isHead = !!h.object.userData.head;
          const [n, f, mn] = w.falloff;
          const fall = h.distance <= n ? 1 : h.distance >= f ? mn : 1 - (1 - mn) * (h.distance - n) / (f - n);
          const dmg = w.dmg * fall * (isHead ? w.head * P.mods.head : 1) * P.mods.dmg;
          hitAny = true; if (isHead) head = true;
          if (hurtEnemy(e, dmg, isHead, h.point, dir, { from: origin, shotgun: w.id === 'shotgun' && h.distance < 6 })) killed = true;
        }
      } else impact(h);
      if (showTracer) tracer(muzzleW, h.point);
    } else if (showTracer) tracer(muzzleW, origin.clone().addScaledVector(dir, w.range));
  }
  if (hitAny) hitMarker(killed, head);
}
function impact(h) {
  const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new V3(0, 1, 0);
  const surf = h.object.userData.surf || 'dirt';
  holeDecals.put(h.point, n);
  burst(h.point, n, COL[surf] || COL.dirt, 6, 2.5, 0.04, 9.8, 0.5);
  emit(smokeSys, h.point, tmpB.copy(n).multiplyScalar(0.8), 0.15, 0.7, 0.8, COL.smokeLight, { a: 0.5, fade: 1 });
  if (surf === 'metal' || surf === 'concrete' || surf === 'rock' || surf === 'crystal') for (let k = 0; k < 4; k++) emit(glowSys, h.point, tmpB.copy(n).multiplyScalar(3).add(tmpC.set(rand(-3, 3), rand(-1, 3), rand(-3, 3))), 0.1, 0.03, 0.25, surf === 'crystal' ? COL.crystal : COL.spark, { grav: 10 });
}

/* ---------- granát ---------- */
function throwGrenade() {
  if (P.grenades <= 0 || P.throwT > 0 || P.meleeT > 0) return;
  P.grenades--; P.throwT = 0.6; P.reloadT = 0;
  camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(_r, _u, _f); _f.negate();
  const pos = camera.getWorldPosition(new V3()).addScaledVector(_f, 0.5).addScaledVector(_r, 0.15);
  const vel = _f.clone().multiplyScalar(19).add(tmpA.set(0, 4, 0)).add(tmpB.set(P.vel.x, 0, P.vel.z));
  setTimeout(() => { if (G.state === 'playing' || G.state === 'paused') spawnProjectile({ kind: 'grenade', owner: 'player', pos, vel, grav: 18, fuse: 2.0, splash: 230, splashR: 7.5, life: 10 }); }, 120);
  SFX.throwG();
}

/* ---------- útok na blízko ---------- */
function melee() {
  if (P.meleeT > 0 || P.throwT > 0) return;
  P.meleeT = 0.55; P.reloadT = 0; SFX.melee();
  setTimeout(() => {
    if (G.state !== 'playing') return;
    camera.matrixWorld.extractBasis(_r, _u, _f); _f.negate();
    for (const e of enemies) {
      if (e.dead) continue;
      const c = tmpA.set(e.g.position.x, e.g.position.y + e.T.h * 0.5 * e.T.scale, e.g.position.z);
      const d = tmpB.copy(c).sub(camera.position); const dist = d.length();
      if (dist < 2.6 + e.T.rad && d.normalize().dot(_f) > 0.4) {
        SFX.meleeHit(); P.shake = Math.max(P.shake, 0.35);
        hurtEnemy(e, 75 * P.mods.dmg, false, c.clone(), _f.clone(), { from: camera.position.clone(), melee: true });
        e.knock.copy(_f).multiplyScalar(7); e.knock.y = 0;
        hitMarker(e.dead, false);
        break;
      }
    }
  }, 110);
}
