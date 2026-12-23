
/* =====================================================================
   DEFINICE ZBRANÍ, STŘELBA, PROJEKTILY, GRANÁTY, NA BLÍZKO
   ===================================================================== */
function buildKnife(){
  const g=new THREE.Group(), blade=new THREE.Group();
  g.add(blade);blade.rotation.set(-.42,-.45,.24);
  const steel=new THREE.MeshStandardMaterial({color:0xb8cdda,metalness:.78,roughness:.27,side:THREE.DoubleSide});
  const edge=new THREE.BufferGeometry();
  edge.setAttribute('position',new THREE.Float32BufferAttribute([
    -.023,.06,0, .023,.06,0, .022,.21,0, -.023,.06,0,.022,.21,0,-.023,.185,0,
    -.023,.185,0,.022,.21,0,.009,.29,0],3));
  edge.computeVertexNormals();blade.add(new THREE.Mesh(edge,steel));
  B(blade,.024,.146,.006,VM.metal,.004,.135,.002);
  B(blade,.084,.013,.028,VM.blued,0,.059,0);
  B(blade,.038,.15,.035,VM.grip,0,-.018,0);
  for(let i=0;i<6;i++)B(blade,.042,.006,.04,VM.olive,0,-.084+i*.024,0);
  rightArm(g,0,-.014,.01);
  return {g,flash:addFlash(g,0,0,0)};
}
const W = [
  { id: 'pistol', name: 'P226 PISTOLE', dmg: 38, head: 2.5, rpm: 430, auto: false, mag: 12, maxRes: Infinity, res: Infinity, reload: 1.25, spread: 0.009, bloomAdd: 0.006, pellets: 1, recoil: 0.032, kick: 0.035, range: 170, falloff: [30, 90, 0.6], sound: 'pistol', fovAds: 60, hip: new V3(0.12, -0.11, -0.33), ads: new V3(0, 0, -0.3), unlocked: true, type: 'hit', ...buildPistol() },
  { id: 'rifle', name: 'M4A1 KARABINA', dmg: 28, head: 2.2, rpm: 720, auto: true, mag: 30, maxRes: 300, res: 150, reload: 2.0, spread: 0.006, bloomAdd: 0.0035, pellets: 1, recoil: 0.021, kick: 0.025, range: 260, falloff: [60, 160, 0.7], sound: 'rifle', fovAds: 46, hip: new V3(0.13, -0.105, -0.3), ads: new V3(0, 0, -0.27), unlocked: true, type: 'hit', ...buildRifle() },
  { id: 'shotgun', name: 'M870 BROKOVNICE', dmg: 19, head: 1.5, rpm: 75, auto: false, mag: 6, maxRes: 48, res: 24, reload: 2.4, spread: 0.055, bloomAdd: 0, pellets: 10, recoil: 0.075, kick: 0.07, range: 70, falloff: [8, 35, 0.25], sound: 'shotgun', fovAds: 62, hip: new V3(0.13, -0.11, -0.31), ads: new V3(0, 0, -0.26), unlocked: true, type: 'hit', ...buildShotgun() },
  { id: 'plasma', name: 'PLAZMOVÁ PUŠKA', dmg: 34, splash: 14, splashR: 1.8, head: 1.6, rpm: 560, auto: true, mag: 40, maxRes: 240, res: 120, reload: 1.7, spread: 0.01, bloomAdd: 0.002, pellets: 1, recoil: 0.012, kick: 0.018, speed: 75, sound: 'plasma', fovAds: 55, hip: new V3(0.13, -0.1, -0.31), ads: new V3(0, 0, -0.28), unlocked: false, type: 'proj', ...buildPlasma() },
  { id: 'rocket', name: 'RAKETOMET RL-4', dmg: 80, splash: 240, splashR: 7, head: 1, rpm: 50, auto: false, mag: 1, maxRes: 12, res: 5, reload: 2.2, spread: 0.002, bloomAdd: 0, pellets: 1, recoil: 0.06, kick: 0.09, speed: 48, sound: 'rocket', fovAds: 52, hip: new V3(0.17, -0.075, -0.4), ads: new V3(0, 0.0, -0.3), unlocked: false, type: 'proj', ...buildRocket() },
  {id:'knife',name:'BOJOVÝ NŮŽ',type:'melee',dmg:105,auto:true,mag:1,res:0,maxRes:0,spread:0,fovAds:75,hip:new V3(.16,-.115,-.34),ads:new V3(.16,-.115,-.34),unlocked:true,...buildKnife()},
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
function colKey(c) { for (const k in COL) if (COL[k] === c) return k; return 'plasma'; }
function spawnProjectile(o) {
  let mesh;
  if (o.kind === 'rocket') mesh = new THREE.Mesh(rocketGeo, VM.olive);
  else if (o.kind === 'grenade') { mesh = makeGrenade(0.075, false); mesh.userData.spoon.visible = false; }
  else { mesh = new THREE.Mesh(projGeo, projMats[o.kind] || projMats.bolt); mesh.scale.setScalar(o.size || 0.12); }
  mesh.position.copy(o.pos); scene.add(mesh);
  const p = { life: 6, grav: 0, splash: 0, splashR: 0, ...o, mesh, pos: mesh.position, vel: o.vel.clone(), prev: new V3(), color: o.color || COL.plasma, trailT: 0 };
  if (p.by === undefined && p.owner === 'player') p.by = NET.id;
  projectiles.push(p);
  if (isHost() && NET.inMatch && !o.vis) bcast({ t: 'pj', k: o.kind, o: o.owner === 'enemy' ? 'e' : 'p', p: [r2(o.pos.x), r2(o.pos.y), r2(o.pos.z)], v: [r2(o.vel.x), r2(o.vel.y), r2(o.vel.z)], s: o.size, g: o.grav || 0, f: o.fuse, c: colKey(p.color) });
  return p;
}
function removeProjectile(i) { scene.remove(projectiles[i].mesh); projectiles.splice(i, 1); }
function updateProjectiles(dt) {
  const TG = isClient() ? [] : netTargets();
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
        if (p.vel.length()>2.5 && p.fuse<=(p.nextClink ?? Infinity)) {
          SFX.clink(p.pos,p.vel.length()); p.nextClink=p.fuse-0.09;
        }
      }
      p.mesh.rotation.x += dt * 10; p.mesh.rotation.z += dt * 3;
      { const led = p.mesh.userData.led; if (led) led.visible = Math.sin(G.time * (8 + (2 - Math.max(0, p.fuse)) * 14)) > 0; } // bliká rychleji před výbuchem
      if (p.fuse <= 0) { if (!p.vis) explodeAt(p.pos, p.splashR, p.splash, 'player', 'fire', null, p.by, true); removeProjectile(i); continue; }
      continue;
    }
    if (p.vis) { // jen vizuální kopie u klienta – zásahy počítá hostitel
      const near = p.owner === 'enemy' && segPointDist2(p.prev, p.pos, pc) < 0.5;
      if (p.owner === 'enemy' && !near && segPointDist2(p.prev, p.pos, pc) < 9 && !p.whizzed) { p.whizzed = true; SFX.whiz(-Math.sin(relAngle(p.pos.x, p.pos.z)) * 0.8); }
      if (near || pointInSolid(p.pos) || p.life <= 0) {
        if (!p.splash) for (let k = 0; k < 6; k++) emit(glowSys, p.pos, tmpB.set(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).multiplyScalar(4), 0.3, 0.05, 0.25, p.color, { drag: 3 });
        removeProjectile(i);
      }
      continue;
    }
    if (p.owner === 'enemy') {
      const rr = 0.5 + (p.size || 0.12);
      for (const tg of TG) {
        const c = tmpD.set(tg.pos.x, tg.pos.y + tg.eye * 0.6, tg.pos.z);
        if (segPointDist2(p.prev, p.pos, c) < rr * rr) { hit = true; if (!p.splash) applyDamage(tg.id, p.dmg, p.from, -1); break; }
      }
      if (!hit && segPointDist2(p.prev, p.pos, pc) < 9 && !p.whizzed && !P.dead) { p.whizzed = true; SFX.whiz(-Math.sin(relAngle(p.pos.x, p.pos.z)) * 0.8); }
    } else {
      const mul = p.by === NET.id ? P.mods.dmg : 1;
      for (const e of enemies) {
        if (e.dead) continue;
        const c = new V3(e.g.position.x, e.g.position.y + e.T.h * 0.5 * e.T.scale, e.g.position.z);
        const rr = e.T.rad * e.T.scale + (p.kind === 'rocket' ? 0.15 : 0.1);
        if (segPointDist2(p.prev, p.pos, c) < rr * rr) {
          hit = true;
          if (p.dmg) hurtEnemy(e, p.dmg * mul, false, p.pos.clone(), p.vel.clone().normalize(), { from: p.prev, explosive: p.kind === 'rocket', by: p.by });
          break;
        }
      }
      if (!hit && isMP() && NET.gm !== 'coop') for (const tg of TG) {
        if (tg.id === p.by) continue;
        const c = tmpD.set(tg.pos.x, tg.pos.y + tg.eye * 0.55, tg.pos.z);
        if (segPointDist2(p.prev, p.pos, c) < 0.55 * 0.55) { hit = true; if (p.dmg) applyDamage(tg.id, p.dmg * mul, p.prev.clone(), p.by, false, p.pos.clone()); break; }
      }
    }
    if (!hit && pointInSolid(p.pos)) hit = true;
    if (hit || p.life <= 0) {
      if (p.splash) explodeAt(p.pos, p.splashR, p.splash, p.owner, p.kind === 'rocket' ? 'fire' : 'plasma', p.from, p.by);
      else {
        for (let k = 0; k < 8; k++) emit(glowSys, p.pos, tmpB.set(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).multiplyScalar(4), 0.35, 0.05, 0.3, p.color, { drag: 3 });
        emit(glowSys, p.pos, tmpB.set(0, 0, 0), 1.2, 0.2, 0.15, p.color);
        if (p.owner === 'player') SFX.plasmaImpact(0.6, SFX.spatial(p.pos));
      }
      removeProjectile(i);
    }
  }
}

/* ---------- exploze s poškozením ---------- */
function spendFuel(id){
  const b=barrels[id]; if(!b||b.spent)return false;
  b.spent=true;b.m.visible=false;
  for(const list of [colliders,mapMarks,solidMeshes,staticShootables]){
    const i=list.indexOf(list===colliders||list===mapMarks?b.collider:b.m);
    if(i>=0)list.splice(i,1);
  }
  navDirty=true;rebuildShootables();return true;
}
function igniteFuel(id,by=NET.id){
  if(isClient()){wsSend({t:'fuel',id});return;}
  if(!spendFuel(id))return;
  if(isHost())bcast({t:'fuel',id});
  explodeAt(barrels[id].m.position.clone(),6,185,'player','fire',null,by);
}
function explodeAt(pos, radius, dmg, owner, kind, from, by, grenade = false) {
  pos=pos.clone();
  if(grenade)pos.y=Math.max(pos.y,H(pos.x,pos.z)+.24);
  explosionFX(pos, radius, kind);
  const dist = pos.distanceTo(camera.position), source = SFX.spatial(pos);
  if (kind === 'fire' || radius > 3) SFX.explosion(clamp(1.2 - dist / 120, 0.1, 1.2), source, grenade);
  else SFX.plasmaImpact(clamp(1 - dist / 60, 0.1, 1), source);
  P.shake = Math.max(P.shake, clamp(1.6 - dist / (radius * 4), 0, 1.4));
  if (isClient()) return;                       // poškození počítá hostitel
  if (isHost()) bcast({ t: 'ex', p: [r2(pos.x), r2(pos.y), r2(pos.z)], r: radius, k: kind, grenade });
  if (by === undefined && owner === 'player') by = NET.id;
  if (owner === 'player' || owner === 'strike') {
    const mul = owner === 'player' && by === NET.id ? P.mods.dmg : 1;
    for(const [id,b] of barrels.entries()){
      if(!b.spent && b.m.position.distanceTo(pos)<radius*.88)igniteFuel(id,by);
    }
    for (const e of enemies) {
      if (owner === 'strike' && inShelter(e.g.position)) continue;
      if (e.dead) continue;
      const c = new V3(e.g.position.x, e.g.position.y + e.T.h * 0.5 * e.T.scale, e.g.position.z);
      const d = c.distanceTo(pos);
      if(d>=radius+e.T.rad)continue;
      const fall=grenade?1-.83*(d/(radius+e.T.rad))**2:clamp(1-d/(radius+e.T.rad),.25,1);
      const killed=hurtEnemy(e, dmg * mul * fall, false, c.clone(), c.clone().sub(pos).normalize(), { explosive: true, from: pos.clone(), by: owner === 'player' ? by : undefined });
      if(grenade&&by===NET.id)hitMarker(killed,false);
    }
  }
  for (const tg of netTargets()) {
    const pd = tmpB.set(tg.pos.x, tg.pos.y + 0.9, tg.pos.z).distanceTo(pos);
    if (pd >= radius || (owner === 'strike' && inShelter(tmpC.set(tg.pos.x, tg.pos.y + 1, tg.pos.z)))) continue;
    const f = grenade ? 1-.85*(pd/radius)**2 : clamp(1 - pd / radius, 0.2, 1);
    const self = owner === 'player' && tg.id === by;
    const k = owner === 'player' ? (self ? 0.25 : 1) : owner === 'strike' ? 0.8 : 1;
    applyDamage(tg.id, dmg * f * k, from || pos, owner === 'player' ? by : -1);
    if(grenade && !tg.local && isHost() && (self||NET.gm==='dm'||(NET.gm==='tdm'&&teamOf(by)!==teamOf(tg.id))))
      toClient(tg.id,{t:'blast',v:tg.pos.clone().sub(pos).setY(0).normalize().multiplyScalar(8*f).setY(4*f).toArray()});
    if (tg.local && (!isMP()||owner!=='player'||self||NET.gm==='dm'||(NET.gm==='tdm'&&teamOf(by)!==teamOf(tg.id)))) {
      const push = tmpC.set(P.pos.x - pos.x, 0, P.pos.z - pos.z).normalize().multiplyScalar(8 * f);
      P.vel.x += push.x; P.vel.z += push.z; P.vel.y += 3 * f;
    }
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
  P.reloadT = P.reloadMax = w.reload * P.mods.reload;
  if (w.shell) {
    vm.shellCount = Math.min(magOf(w) - s.ammo, s.res);
    vm.inserted = 0;
  } else SFX.reload(P.reloadT, w.id);
}
function switchWeapon(n) {
  if (n === P.wi || P.switchT > 0 || !W[n] || !W[n].unlocked) return;
  P.wi = n; P.switchT = 0.4 * P.mods.reload; P.reloadT = 0; resetWeaponMotion(); SFX.swap();
  updateSlots();
}
function cycleWeapon(dir) {
  for (let k = 1; k <= W.length; k++) { const n = (P.wi + dir * k + W.length * 5) % W.length; if (W[n].unlocked) { switchWeapon(n); return; } }
}
function tryFire() {
  const w = W[P.wi], s = WS[P.wi];
  if (P.dead || P.switchT > 0 || P.reloadT > 0 || P.throwT > 0 || P.meleeT > 0 || G.time < s.next) return false;
  if(w.type==='melee'){melee();return true;}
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
    if (isClient()) wsSend({ t: 'pj', k: w.id === 'rocket' ? 'rocket' : 'plasma', w: w.id, m: r2(P.mods.dmg), p: [r2(start.x), r2(start.y), r2(start.z)], v: d2.multiplyScalar(w.speed).toArray().map(r2) });
    else if (w.id === 'rocket') {
      spawnProjectile({ kind: 'rocket', owner: 'player', pos: start, vel: d2.multiplyScalar(w.speed), dmg: w.dmg, splash: w.splash, splashR: w.splashR, life: 5 });
    }
    if (w.id === 'rocket') {
      for (let k = 0; k < 10; k++) emit(smokeSys, origin.clone().addScaledVector(_f, -0.6).addScaledVector(_r, 0.15), tmpB.copy(_f).multiplyScalar(-rand(3, 8)).add(tmpC.set(rand(-1, 1), rand(0, 1), rand(-1, 1))), 0.5, 2.5, 1.5, COL.smokeLight, { a: 0.6, fade: 1, drag: 2 });
    } else if (!isClient()) {
      spawnProjectile({ kind: 'plasma', owner: 'player', pos: start, vel: d2.multiplyScalar(w.speed), dmg: w.dmg, splash: w.splash, splashR: w.splashR, size: 0.07, color: COL.plasma, life: 3 });
    }
  }
  const k = (P.ads > 0.5 ? 0.65 : 1) * (P.crouch ? 0.8 : 1);
  P.pitch = clamp(P.pitch + w.recoil * k * 0.35, -1.5, 1.5);
  P.recoilP += w.recoil * k * 0.65; P.recoilY += rand(-1, 1) * w.recoil * 0.4 * k;
  s.bloom = Math.min(0.035, s.bloom + w.bloomAdd);
  vm.kickSpeed += w.kick * 54;
  vm.slideT = w.slide ? 0.105 : 0;
  flashT = 0.05;
  w.flash.rotation.z = R() * Math.PI * 2;
  vm.flashScale = rand(0.9, 1.15) * (w.warhead ? 1.8 : w.pump ? 1.4 : 1);
  vm.heat = Math.min(1, vm.heat + 0.12);
  P.shake = Math.max(P.shake, w.id === 'shotgun' || w.id === 'rocket' ? 0.5 : 0.15);
  SFX.shot(w.sound);
  if (w.pump && s.ammo > 0) { vm.pumpT = 0.55; SFX.pump(); }
  alertNoise();
  return true;
}
function hitPlayer(pid, dmg, head, point, origin) {
  const pl = NET.players.get(pid);
  if (!pl || pl.dead) return false;
  if (NET.gm === 'coop' || (NET.gm === 'tdm' && pl.team === teamOf(NET.id))) return false;
  burst(point, null, new THREE.Color(0x8a0a0a), head ? 12 : 6, 3, 0.05, 9.8, 0.5);
  damageNumber(point, dmg, head);
  if (isHost()) applyDamage(pid, dmg, origin, NET.id, head, point);
  else wsSend({ t: 'hit', k: 'p', i: pid, d: r2(dmg), h: head ? 1 : 0, p: [r2(point.x), r2(point.y), r2(point.z)] });
  SFX.hit(head);
  return true;
}
const LIMB_MUL = { enemy: 0.8, player: 0.75 }; // zásah do končetin
function fireHitscan(w, origin, muzzleW) {
  const spread = currentSpread();
  let hitAny = false, killed = false, head = false, firstEnd = null;
  for (let i = 0; i < w.pellets; i++) {
    const r = spread * Math.sqrt(R()), th = R() * Math.PI * 2;
    const dir = _f.clone().addScaledVector(_r, Math.cos(th) * r).addScaledVector(_u, Math.sin(th) * r).normalize();
    ray.set(origin, dir); ray.far = w.range;
    const hits = ray.intersectObjects(shootables, false);
    const showTracer = i === 0 || R() < 0.3;
    let h = null;
    for (const c of hits) { const pid = c.object.userData.player; if (pid !== undefined) { const pl = NET.players.get(pid); if (!pl || pl.dead || !c.object.parent || !pl.model || !pl.model.g.visible) continue; } h = c; break; }
    if (h) {
      const e = h.object.userData.enemy, pid = h.object.userData.player;
      const isHead = !!h.object.userData.head, isLimb = !isHead && !!h.object.userData.limb;
      const [n, f, mn] = w.falloff;
      const fall = h.distance <= n ? 1 : h.distance >= f ? mn : 1 - (1 - mn) * (h.distance - n) / (f - n);
      const dmg = w.dmg * fall * (isHead ? w.head * P.mods.head : isLimb ? (e ? LIMB_MUL.enemy : LIMB_MUL.player) : 1) * P.mods.dmg;
      if (e) {
        if (!e.dead) {
          hitAny = true; if (isHead) head = true;
          if (hurtEnemy(e, dmg, isHead, h.point, dir, { from: origin, shotgun: w.id === 'shotgun' && h.distance < 6, by: NET.id })) killed = true;
        }
      } else if (pid !== undefined) { if (hitPlayer(pid, dmg, isHead, h.point, origin)) { hitAny = true; if (isHead) head = true; } }
      else if(h.object.userData.fuel!==undefined)igniteFuel(h.object.userData.fuel);
      else impact(h);
      if (showTracer) tracer(muzzleW, h.point);
      if (i === 0) firstEnd = h.point.clone();
    } else {
      const end = origin.clone().addScaledVector(dir, w.range);
      if (showTracer) tracer(muzzleW, end);
      if (i === 0) firstEnd = end;
    }
  }
  if (firstEnd) netShot(muzzleW, firstEnd);
  if (hitAny) hitMarker(killed, head);
}
function impact(h) {
  const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new V3(0, 1, 0);
  const surf = h.object.userData.surf || 'dirt';
  holeDecals.put(h.point, n);
  burst(h.point, n, COL[surf] || COL.dirt, 6, 2.5, 0.04, 9.8, 0.5);
  emit(smokeSys, h.point, tmpB.copy(n).multiplyScalar(0.8), 0.15, 0.7, 0.8, COL.smokeLight, { a: 0.5, fade: 1 });
  if (surf === 'metal' || surf === 'concrete' || surf === 'rock' || surf === 'crystal') for (let k = 0; k < 4; k++) emit(glowSys, h.point, tmpB.copy(n).multiplyScalar(3).add(tmpC.set(rand(-3, 3), rand(-1, 3), rand(-3, 3))), 0.1, 0.03, 0.25, surf === 'crystal' ? COL.crystal : COL.spark, { grav: 10, streak: 0.035 });
}

/* ---------- granát ---------- */
function throwGrenade() {
  if (P.dead) return;
  if (P.grenades <= 0 || P.throwT > 0 || P.meleeT > 0) return;
  P.grenades--; P.throwT = 0.6; P.reloadT = 0;
  camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(_r, _u, _f); _f.negate();
  const pos = camera.getWorldPosition(new V3()).addScaledVector(_f, 0.5).addScaledVector(_r, 0.15);
  const vel = _f.clone().multiplyScalar(19).add(tmpA.set(0, 4, 0)).add(tmpB.set(P.vel.x, 0, P.vel.z));
  setTimeout(() => {
    if (G.state !== 'playing' && G.state !== 'paused') return;
    if (isClient()) wsSend({ t: 'pj', k: 'grenade', m: r2(P.mods.dmg), p: pos.toArray().map(r2), v: vel.toArray().map(r2) });
    else spawnProjectile({ kind: 'grenade', owner: 'player', pos, vel, grav: 18, fuse: 2.0, splash: 230, splashR: 7.5, life: 10 });
  }, 120);
  SFX.throwG();
}

/* ---------- útok na blízko ---------- */
function melee() {
  if (P.dead) return;
  if (P.meleeT > 0 || P.throwT > 0) return;
  const damage=W[5].dmg*P.mods.dmg;
  P.meleeT = 0.55; P.reloadT = 0; SFX.melee();
  setTimeout(() => {
    if (G.state !== 'playing'||P.dead||P.meleeT<=0) return;
    camera.updateMatrixWorld();camera.matrixWorld.extractBasis(_r, _u, _f); _f.negate();
    for (const e of enemies) {
      if (e.dead) continue;
      const c = new V3(e.g.position.x, e.g.position.y + e.T.h * 0.5 * e.T.scale, e.g.position.z);
      const d = tmpB.copy(c).sub(camera.position); const dist = d.length();
      if (dist < 2.6 + e.T.rad && d.normalize().dot(_f) > 0.55 && lineOfSight(camera.position,c)) {
        SFX.meleeHit(); P.shake = Math.max(P.shake, 0.35);
        hurtEnemy(e, damage, false, c.clone(), _f.clone(), { from: camera.position.clone(), melee: true });
        e.knock.copy(_f).multiplyScalar(7); e.knock.y = 0;
        hitMarker(e.dead, false);
        return;
      }
    }
    if (isMP()) for (const pl of NET.players.values()) {
      if (pl.id === NET.id || pl.dead || !pl.model) continue;
      const c = tmpA.copy(pl.model.g.position); c.y += 1;
      const d = tmpB.copy(c).sub(camera.position); const dist = d.length();
      if (dist < 2.8 && d.normalize().dot(_f) > 0.55 && lineOfSight(camera.position,c)) { if (hitPlayer(pl.id, damage, false, c.clone(), camera.position.clone())) { SFX.meleeHit(); hitMarker(false, false); } return; }
    }
  }, 110);
}
