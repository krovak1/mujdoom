
/* =====================================================================
   STAV HRY, HRÁČ
   ===================================================================== */
const G = { state: 'menu', wave: 0, list: [], spawnT: 0, interT: 0, clearT: 0, score: 0, kills: 0, time: 0, best: 0, streak: 0, streakT: 0, slowmo: 0, boss: null, upgradesTaken: 0 };
const P = {
  pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, onGround: true, jumpHeld: false, eye: 1.65, crouch: false, sprinting: false,
  hp: 100, maxHp: 100, armor: 0, wi: 1, ads: 0, reloadT: 0, reloadMax: 1, switchT: 0, throwT: 0, meleeT: 0, recoilP: 0, recoilY: 0, shake: 0, bob: 0, lastHurt: -99,
  grenades: 2, maxGrenades: 3, mods: { dmg: 1, reload: 1, mag: 1, head: 1, speed: 1 }, regenBonus: 0, regenMul: 1, vamp: 0, flashlight: false,
};
const vm = { kick: 0, kickSpeed: 0, slideT: 0, shellCount: 0, inserted: 0, flashScale: 1, swayX: 0, swayY: 0, sprint: 0, land: 0, pumpT: 0, heat: 0 };
let flashT = 0, dmgFlashT = 0, hitT = 0, centerT = 0, pickupT = 0, streakT = 0, heartT = 0;
try { G.best = +localStorage.getItem('mujdoom_best2') || 0; } catch (e) { /* nic */ }
function playerEye(out = new V3()) { return out.set(P.pos.x, P.pos.y + P.eye, P.pos.z); }
function relAngle(x, z) { return Math.atan2(-(x - P.pos.x), -(z - P.pos.z)) - P.yaw; }

/* ---------- poškození hráče ---------- */
function damagePlayer(amount, from, by = -1, head = false) {
  if (isClient()) { if (!P.dead && by === -1 && !from) wsSend({ t: 'fall', a: r2(amount) }); return; }
  if (G.state !== 'playing' && !(isMP() && NET.inMatch)) return;
  if (P.dead) return;
  let a = amount * (by === -1 ? D().dmg : 1);
  if (P.armor > 0) { const ab = Math.min(P.armor, a * 0.6); P.armor -= ab; a -= ab; }
  P.hp -= a; P.lastHurt = G.time; P.shake = Math.max(P.shake, 0.4);
  dmgFlashT = 0.12; SFX.hurt();
  if (from) damageIndicator(from.x, from.z);
  if (P.hp <= 0) { P.hp = 0; if (isMP()) playerKilled(NET.id, by, head, from); else {beginKillcam(by,from);gameOver();} }
}
function hitMarker(killed, head) { const hm = $('hitmarker'); hm.classList.toggle('kill', killed); hm.classList.toggle('head', head && !killed); hitT = killed ? 0.3 : 0.15; }

/* ---------- zabití, série ---------- */
const STREAKS = ['', '', 'DVOJITÉ ZABITÍ', 'TROJITÉ ZABITÍ', 'ČTYŘNÁSOBNÉ', 'MASAKR!', 'NEZASTAVITELNÝ!', 'BŮH VÁLKY!'];
function onKill(e, head, gib, by) {
  if (isHost() && by !== undefined && by !== NET.id) { // zabil to vzdálený hráč
    const pl = NET.players.get(by);
    const pts = Math.round((e.T.score + (head ? 50 : 0) + (gib ? 25 : 0)) * D().score);
    if (pl) { pl.kills++; pl.score += pts; if (pl.vamp) pl.hp = Math.min(pl.maxHp, pl.hp + pl.vamp); toClient(by, { t: 'kp', pts, n: e.T.name, h: head ? 1 : 0, g: gib ? 1 : 0 }); }
    dropLoot(e); return;
  }
  const me = NET.players.get(NET.id);
  G.kills++;
  G.streak = G.time - G.streakT < 3 ? G.streak + 1 : 1; G.streakT = G.time;
  const mult = 1 + Math.min(G.streak - 1, 10) * 0.1;
  const pts = Math.round((e.T.score + (head ? 50 : 0) + (gib ? 25 : 0)) * mult * D().score);
  G.score += pts;
  addKillFeed(`☠ ${e.T.name}${head ? ' · HLAVA' : ''}${gib ? ' · ROZPRÁŠEN' : ''} <b>+${pts}</b>`, head);
  if (G.streak >= 2) {
    const t = STREAKS[Math.min(G.streak, STREAKS.length - 1)];
    $('streak').innerHTML = `${t}<small>×${mult.toFixed(1)} body</small>`; $('streak').classList.remove('pop'); void $('streak').offsetWidth; $('streak').classList.add('pop');
    streakT = 1.6; SFX.streak(); G.score += 50 * G.streak;
  }
  if (P.vamp) P.hp = Math.min(P.maxHp, P.hp + P.vamp);
  if (me) { me.kills++; me.score += pts; }
  dropLoot(e);
}
function dropLoot(e) {
  const x = e.g.position.x, z = e.g.position.z;
  if (e.type === 'boss') { spawnPickup('health', x + 1.5, z); spawnPickup('armor', x - 1.5, z); spawnPickup('ammo', x, z + 1.5); spawnPickup('grenade', x, z - 1.5); }
  else {
    const r = R();
    if (r < 0.2) spawnPickup('ammo', x, z); else if (r < 0.34) spawnPickup('health', x, z); else if (r < 0.39) spawnPickup('armor', x, z); else if (r < 0.45) spawnPickup('grenade', x, z);
  }
}
function addKillFeed(html, hs) {
  const kf = $('killfeed'), el = document.createElement('div');
  el.className = 'kf' + (hs ? ' hs' : ''); el.innerHTML = html; kf.prepend(el);
  while (kf.children.length > 5) kf.lastChild.remove();
  setTimeout(() => el.remove(), 4500);
}

/* ---------- předměty ---------- */
const pickups = [];
const pickupDefs = {
  health: { geo: new THREE.BoxGeometry(0.5, 0.35, 0.35), mat: new THREE.MeshStandardMaterial({ map: healthTex, roughness: 0.6, emissive: 0x330000 }), col: 0x60ff70 },
  ammo: { geo: new THREE.BoxGeometry(0.55, 0.3, 0.3), mat: new THREE.MeshStandardMaterial({ map: ammoTex, roughness: 0.6, emissive: 0x222200 }), col: 0xffd040 },
  armor: { geo: new THREE.BoxGeometry(0.5, 0.5, 0.15), mat: new THREE.MeshStandardMaterial({ map: armorTex, roughness: 0.4, metalness: 0.3, emissive: 0x001133 }), col: 0x60a0ff },
  grenade: { geo: new THREE.BoxGeometry(0.4, 0.4, 0.4), mat: new THREE.MeshStandardMaterial({ map: grenTex, roughness: 0.6, emissive: 0x111100 }), col: 0xffa040 },
};
function spawnPickup(type, x, z, pid) {
  const d = pickupDefs[type], m = new THREE.Mesh(d.geo, d.mat);
  m.castShadow = true; m.position.set(x, H(x, z) + 0.5, z); scene.add(m);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: d.col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
  glow.scale.setScalar(1.6); m.add(glow);
  const p = { type, mesh: m, x, z, t: rand(0, 6), life: isMP() && NET.gm !== 'coop' ? 60 : 35, pid: pid ?? NET.pidN++ };
  pickups.push(p);
  if (isHost()) bcast({ t: 'pu', i: p.pid, k: type, x: r2(x), z: r2(z) });
}
function gotPickup(k) {
  if (k === 'ammo') { W.forEach((w, i) => { if (w.unlocked && WS[i].res < maxResOf(w)) WS[i].res = Math.min(maxResOf(w), WS[i].res + Math.max(2, Math.ceil(magOf(w) * 1.5))); }); pickupMsg('+ MUNICE'); }
  else if (k === 'grenade') { P.grenades = Math.min(P.maxGrenades, P.grenades + 1); pickupMsg('+1 GRANÁT'); }
  else if (k === 'health') pickupMsg('+35 ZDRAVÍ'); else if (k === 'armor') pickupMsg('+50 VESTA');
  SFX.pickup();
}
function pickupMsg(t) { $('pickupMsg').textContent = t; $('pickupMsg').style.opacity = 1; pickupT = 1.5; }
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.t += dt; p.life -= dt;
    p.mesh.rotation.y += dt * 1.5;
    p.mesh.position.y = H(p.x, p.z) + 0.6 + Math.sin(p.t * 3) * 0.1;
    p.mesh.visible = p.life > 5 || Math.sin(p.t * 20) > 0;
    let take = false;
    if (isClient()) continue;
    if (isMP()) { // vzdálení hráči
      for (const pl of NET.players.values()) {
        if (pl.id === NET.id || pl.dead || Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) > 1.5 || Math.abs(pl.pos.y - H(p.x, p.z)) > 2.2) continue;
        if (p.type === 'health') { if (pl.hp >= pl.maxHp) continue; pl.hp = Math.min(pl.maxHp, pl.hp + 35); }
        else if (p.type === 'armor') { if (pl.armor >= 100) continue; pl.armor = Math.min(100, pl.armor + 50); }
        toClient(pl.id, { t: 'got', k: p.type }); take = true; break;
      }
    }
    if (!take && !P.dead && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 1.5 && Math.abs(P.pos.y - H(p.x, p.z)) < 2.2) {
      if (p.type === 'health' && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 35); pickupMsg('+35 ZDRAVÍ'); take = true; }
      else if (p.type === 'armor' && P.armor < 100) { P.armor = Math.min(100, P.armor + 50); pickupMsg('+50 VESTA'); take = true; }
      else if (p.type === 'grenade' && P.grenades < P.maxGrenades) { P.grenades++; pickupMsg('+1 GRANÁT'); take = true; }
      else if (p.type === 'ammo') {
        W.forEach((w, k) => { if (w.unlocked && WS[k].res < maxResOf(w)) { WS[k].res = Math.min(maxResOf(w), WS[k].res + Math.max(2, Math.ceil(magOf(w) * 1.5))); take = true; } });
        if (take) pickupMsg('+ MUNICE');
      }
    }
    if (take && !isMP()) SFX.pickup(); else if (take && pickupT === 1.5) SFX.pickup();
    if (take || p.life <= 0) { if (isHost()) bcast({ t: 'pr', i: p.pid }); scene.remove(p.mesh); p.mesh.children.forEach((c) => c.material && c.material.dispose()); pickups.splice(i, 1); }
  }
}

/* =====================================================================
   VLNY + VYLEPŠENÍ
   ===================================================================== */
function showCenter(text, sub = '', dur = 2.5) {
  $('centerMsg').innerHTML = text + (sub ? `<small>${sub}</small>` : '');
  $('centerMsg').style.opacity = 1; centerT = dur;
}
function buildWave(n) {
  const np = isMP() ? NET.players.size : 1;
  const list = [], count = Math.max(3, Math.round((5 + n * 2.2) * D().count * (1 + 0.5 * (np - 1))));
  let brutes = 0;
  for (let i = 0; i < count; i++) {
    const r = R();
    let t = 'grey';
    if (n >= 4 && r < 0.12 && brutes < 1 + Math.floor(n / 4)) { t = 'brute'; brutes++; }
    else if (n >= 2 && r < 0.4) t = 'hunter';
    else if (n >= 3 && r < 0.58) t = 'drone';
    list.push(t);
  }
  if (n % 5 === 0) list.splice(Math.floor(list.length / 2), 0, 'boss');
  return list;
}
function startWave() {
  G.wave++;
  if (MAP.id==="mall" && !isClient()) {
    const side=G.wave%2 ? 1 : -1;
    spawnPickup("armor",side*19,0);
    spawnPickup("ammo",-side*10,30);
  }
  G.list = buildWave(G.wave);
  showCenter(`VLNA ${G.wave}`, G.wave % 5 === 0 ? 'VLÁDCE SE BLÍŽÍ' : `${G.list.length} ufounů`, 2.8);
  SFX.wave();
  if (isHost()) {
    bcast({ t: 'cs', a: `VLNA ${G.wave}`, b: G.wave % 5 === 0 ? 'VLÁDCE SE BLÍŽÍ' : `${G.list.length} ufounů`, w: 1, d: 2.8 });
    for (const pl of NET.players.values()) if (pl.dead) spawnPlayer(pl, false);   // padlí se vrací
  }
}
function aliveCount() { return enemies.filter((e) => !e.dead).length + spawnQueue.length + scouts.filter((s) => s.task && !s.task.spawned).length; }
function updateWaves(dt) {
  if (G.interT > 0) { G.interT -= dt; if (G.interT <= 0) startWave(); return; }
  if (G.clearT > 0) {
    G.clearT -= dt;
    if (G.clearT <= 0) {
      if (isHost()) { NET.upPending = new Set([...NET.players.values()].filter((p) => !p.bot).map((p) => p.id)); NET.upT = 25; bcast({ t: 'upg' }); if (!P.dead || true) openUpgrades(); }
      else openUpgrades();
    }
    return;
  }
  if (NET.upPending) return;
  G.spawnT -= dt;
  const alive = aliveCount();
  if (G.list.length && alive < Math.max(3, Math.round(Math.min(6 + G.wave, 16) * D().alive)) && G.spawnT <= 0) {
    requestSpawn(G.list.shift());
    G.spawnT = rand(0.7, 1.5)*(!isMP()&&settings.solo==='rush'?.5:1);
  }
  if (G.wave > 0 && !G.list.length && alive === 0) {
    SFX.radio('clear',3,2);
    const bonus = G.wave * 250; G.score += bonus;
    W.forEach((w, k) => { if (w.unlocked) WS[k].res = Math.min(maxResOf(w), WS[k].res + magOf(w)); });
    showCenter(`VLNA ${G.wave} ODRAŽENA`, `bonus +${bonus} · doplněna munice`, 2.5);
    if (isHost()) bcast({ t: 'cs', a: `VLNA ${G.wave} ODRAŽENA`, b: 'vyber si vylepšení', d: 2.5, cleared: true });
    G.clearT = 2.2;
  }
}
const UPGRADES = [
  { id: 'dmg', icon: '💥', name: 'Těžká munice', desc: '+15 % poškození všech zbraní', apply: () => (P.mods.dmg *= 1.15) },
  { id: 'hp', icon: '❤️', name: 'Zocelení', desc: '+25 max. zdraví a plné vyléčení', apply: () => { P.maxHp += 25; P.hp = P.maxHp; } },
  { id: 'reload', icon: '⚡', name: 'Rychlé ruce', desc: 'o 20 % rychlejší přebíjení a výměna zbraní', apply: () => (P.mods.reload *= 0.8) },
  { id: 'mag', icon: '📦', name: 'Velké zásobníky', desc: '+30 % kapacita zásobníků i rezervy', apply: () => { P.mods.mag *= 1.3; W.forEach((w, k) => { if (w.unlocked) WS[k].res = maxResOf(w); }); } },
  { id: 'gren', icon: '💣', name: 'Granátník', desc: '+1 max. granát a doplnění všech', apply: () => { P.maxGrenades++; P.grenades = P.maxGrenades; } },
  { id: 'regen', icon: '🧬', name: 'Nanoboti', desc: 'regenerace o 25 výš a o 50 % rychleji', apply: () => { P.regenBonus += 25; P.regenMul *= 1.5; } },
  { id: 'speed', icon: '🏃', name: 'Sprinter', desc: '+12 % rychlost pohybu', apply: () => (P.mods.speed *= 1.12) },
  { id: 'armor', icon: '🛡️', name: 'Těžká vesta', desc: 'vesta okamžitě na 100', apply: () => (P.armor = 100) },
  { id: 'vamp', icon: '🩸', name: 'Upírství', desc: '+5 zdraví za každé zabití', apply: () => (P.vamp += 5) },
  { id: 'head', icon: '🎯', name: 'Lovec hlav', desc: '+30 % poškození do hlavy', apply: () => (P.mods.head *= 1.3) },
  { id: 'plasma', icon: '🟢', name: 'Ukořistěná plazma', desc: 'odemkne plazmovou pušku [4] – výbušné plazmové střely', cond: () => !W[3].unlocked && G.wave >= 2, weapon: 3 },
  { id: 'rocket', icon: '🚀', name: 'Raketomet RL-4', desc: 'odemkne raketomet [5] – plošné poškození', cond: () => !W[4].unlocked && G.wave >= 3, weapon: 4 },
];
function unlockWeapon(i) { W[i].unlocked = true; WS[i] = { ammo: magOf(W[i]), res: W[i].res, next: 0, bloom: 0 }; updateSlots(); switchWeapon(i); }
function openUpgrades() {
  const avail = UPGRADES.filter((u) => !u.cond || u.cond());
  const weapons = avail.filter((u) => u.weapon !== undefined), rest = avail.filter((u) => u.weapon === undefined).sort(() => R() - 0.5);
  const offer = [...weapons.slice(0, 1), ...rest].slice(0, 3);
  const box = $('cards'); box.innerHTML = '';
  offer.forEach((u, i) => {
    const c = document.createElement('div'); c.className = 'ucard' + (u.weapon !== undefined ? ' weapon' : '');
    c.innerHTML = `<div class="uicon">${u.icon}</div><div class="uname">${u.name}</div><div class="udesc">${u.desc}</div><div class="ukey">${i + 1}</div>`;
    c.onclick = () => chooseUpgrade(u);
    box.appendChild(c);
  });
  G.offer = offer;
  if (isMP() && G.state !== 'playing' && G.state !== 'paused') return;
  G.state = 'upgrade'; clearInput();
  document.exitPointerLock();
  showOverlay('upgrade');
  SFX.upgrade();
}
function chooseUpgrade(u) {
  if (G.state !== 'upgrade') return;
  if (u.weapon !== undefined) unlockWeapon(u.weapon); else u.apply();
  G.upgradesTaken++;
  addKillFeed(`⬆ ${u.name}`, false);
  if (isClient()) wsSend({ t: 'upd', u: u.id });
  else if (isHost()) { if (NET.upPending) NET.upPending.delete(NET.id); }
  else G.interT = 6;
  G.state = 'starting'; showOverlay(null);
  lockPointer();
}
addEventListener('keydown', (e) => { if (G.state === 'upgrade' && /^Digit[1-3]$/.test(e.code) && G.offer) { const u = G.offer[+e.code.slice(5) - 1]; if (u) chooseUpgrade(u); } });

/* =====================================================================
   VSTUP
   ===================================================================== */
const keys = {};
const mouse = { left: false, right: false, fired: false };
addEventListener('keydown', (e) => {
  if (G.state !== 'playing') return;
  keys[e.code] = true;
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyG') throwGrenade();
  if (e.code === 'KeyV' || e.code === 'KeyQ') melee();
  if (e.code === 'KeyF') { P.flashlight = !P.flashlight; SFX.flashlight(); }
  if (/^Digit[1-6]$/.test(e.code)) switchWeapon(+e.code.slice(5) - 1);
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('mousedown', (e) => {
  if (G.state !== 'playing') return;
  if (e.button === 0) { mouse.left = true; mouse.fired = false; }
  if (e.button === 2) mouse.right = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (G.state === 'playing') cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
addEventListener('mousemove', (e) => {
  if (G.state !== 'playing') return;
  const mx = clamp(e.movementX, -250, 250), my = clamp(e.movementY, -250, 250);
  const sens = 0.0021 * settings.sens * (1 - P.ads * 0.45);
  P.yaw -= mx * sens;
  P.pitch = clamp(P.pitch - my * sens, -1.5, 1.5);
  vm.swayX = clamp(vm.swayX - mx * 0.00006, -0.025, 0.025);
  vm.swayY = clamp(vm.swayY + my * 0.00006, -0.025, 0.025);
});
function clearInput() { for (const k in keys) keys[k] = false; mouse.left = mouse.right = false; }

/* =====================================================================
   UPDATE HRÁČE / ZBRANĚ / KAMERY
   ===================================================================== */
function updatePlayer(dt) {
  if (P.dead) { P.eye += (0.35 - P.eye) * damp(3, dt); P.vel.set(0, 0, 0); P.recoilP *= 0.9; P.shake *= 0.9; return; }
  let fx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), fz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
  const l = Math.hypot(fx, fz); if (l > 0) { fx /= l; fz /= l; }
  if (TOUCH.on && (TOUCH.mx || TOUCH.mz)) { fx = TOUCH.mx; fz = TOUCH.mz; }
  P.crouch = !!(keys.KeyC || keys.ControlLeft || TOUCH.crouch);
  P.sprinting = !!(keys.ShiftLeft || keys.ShiftRight || TOUCH.sprint) && fz < 0 && !P.crouch && P.ads < 0.3 && !mouse.left;
  const speed = (P.crouch ? 2.8 : P.sprinting ? 9.4 : P.ads > 0.5 ? 3.6 : 6) * P.mods.speed;
  const s = Math.sin(P.yaw), c = Math.cos(P.yaw);
  const wx = fx * c + fz * s, wz = -fx * s + fz * c;
  const accel = P.onGround ? 14 : 2.5;
  P.vel.x += (wx * speed - P.vel.x) * damp(accel, dt);
  P.vel.z += (wz * speed - P.vel.z) * damp(accel, dt);
  if (keys.Space && P.onGround && !P.jumpHeld) { P.vel.y = 8.65; P.onGround = false; SFX.jump(); }
  P.jumpHeld = !!keys.Space;
  P.vel.y -= 22 * dt;
  const was = P.onGround;
  const { g, distance } = movePlayerBody(P, dt);
  if (P.pos.y <= g || (was && P.vel.y <= 0 && P.pos.y - g < 0.45)) {
    if (!was && P.vel.y < -5) { SFX.land(stepSurface({x:P.pos.x,y:g,z:P.pos.z})); vm.land = Math.min(0.07, -P.vel.y * 0.006); if (P.vel.y < -15) damagePlayer((-P.vel.y - 15) * 5, null); }
    P.pos.y = g; P.vel.y = 0; P.onGround = true;
  } else P.onGround = false;
  P.eye += ((P.crouch ? 1.05 : 1.65) - P.eye) * damp(12, dt);
  const hs = Math.min(distance / Math.max(dt, 1e-6), Math.hypot(P.vel.x, P.vel.z));
  if (P.onGround && hs > 0.5) {
    const prev = P.bob; P.bob += dt * hs * (P.sprinting ? 1.25 : 1.55);
    if (Math.floor(prev / Math.PI) !== Math.floor(P.bob / Math.PI)) SFX.step(P.sprinting ? 0.35 : P.crouch ? 0.08 : 0.24, stepSurface(P.pos));
  }
  const cap = Math.min(P.maxHp, D().regen + P.regenBonus), rate = D().regenRate * P.regenMul;
  if (!isClient() && G.time - P.lastHurt > 5 && P.hp < cap) P.hp = Math.min(cap, P.hp + rate * dt);
  P.recoilP *= 1 - damp(7, dt); P.recoilY *= 1 - damp(7, dt); P.shake *= 1 - damp(8, dt);
  if (P.throwT > 0) P.throwT -= dt;
  if (P.meleeT > 0) P.meleeT -= dt;
  if (TOUCH.on) aimAssist(dt);
}
function updateCamera() {
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const bobY = P.onGround ? Math.sin(P.bob * 2) * 0.035 * Math.min(hs / 6, 1.5) * (1 - P.ads * 0.8) : 0;
  camera.position.set(P.pos.x, P.pos.y + P.eye + bobY, P.pos.z);
  const sh = Math.min(P.shake, 1.5);
  camera.rotation.set(P.pitch + P.recoilP + rand(-1, 1) * sh * 0.025, P.yaw + P.recoilY + rand(-1, 1) * sh * 0.025, rand(-1, 1) * sh * 0.01);
  const w = W[P.wi];
  const fov = 75 + (w.fovAds - 75) * P.ads + vm.sprint * 4;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const vfov = 56 - 10 * P.ads;
  if (Math.abs(vmCam.fov - vfov) > 0.01) { vmCam.fov = vfov; vmCam.updateProjectionMatrix(); }
  // baterka
  flashlight.intensity = P.flashlight ? 60 : 0; vmFlashlight.intensity = P.flashlight ? 0.6 : 0;
  if (P.flashlight) {
    flashlight.position.copy(camera.position).add(tmpA.set(0.25, -0.2, 0).applyQuaternion(camera.quaternion));
    flashlight.target.position.copy(camera.position).add(tmpA.set(0, 0, -10).applyQuaternion(camera.quaternion));
    flashlight.target.updateMatrixWorld();
  }
}
function resetWeaponMotion() {
  vm.kick = vm.kickSpeed = vm.slideT = vm.pumpT = vm.heat = flashT = 0;
  vmLight.intensity = muzzleLight.intensity = 0;
  for (const w of W) w.flash.visible = false;
}

function shellProgress(t) {
  return clamp((t - 0.14) / 0.7, 0, 1) * vm.shellCount;
}

function moveWeaponParts(w, dt, t) {
  const smooth = THREE.MathUtils.smoothstep;
  const ammo = WS[w.idx].ammo;
  const reach = smooth(t, 0, 0.12) - smooth(t, w.cell || w.shell || w.warhead ? 0.84 : 0.6, 1);
  if (w.magazine) {
    const out = smooth(t, 0.09, 0.32) - smooth(t, 0.41, w.cell ? 0.8 : 0.55);
    const travel = out * (w.cell ? 0.115 : w.slide ? 0.14 : 0.18);
    w.magazine.position.set(-0.02 * out, -travel, w.cell ? 0 : travel * 0.2);
    w.magazine.rotation.z = -0.07 * out;
    // Posun od přední rukojeti ke spodní části zásobníku.
    if (w.slide) w.support.position.set(-0.012, -0.053, 0.025);
    else if (w.cell) w.support.position.set(-0.025, -0.045, 0.23);
    else w.support.position.set(-0.026, -0.16, 0.34);
    w.support.position.multiplyScalar(reach).add(w.magazine.position);
  }
  if (w.slide) {
    vm.slideT = Math.max(0, vm.slideT - dt);
    const cycle = Math.sin(Math.PI * vm.slideT / 0.105);
    const lock = ammo === 0 ? 1 - smooth(t, 0.78, 0.86) : 0;
    w.slide.position.z = 0.032 * Math.max(cycle, lock);
  }
  if (w.shell) {
    const phase = shellProgress(t) % 1;
    w.shell.visible = t > 0.14 && t < 0.84 && phase < 0.85;
    const insert = smooth(phase, 0, 0.8);
    w.shell.position.set(-0.065 * (1 - insert), -0.14 + 0.081 * insert, 0.04 - 0.11 * insert);
    w.shell.rotation.x = (1 - insert) * 0.5;
    // Návrat ruky pro další náboj bez skoku na hranici cyklu.
    const push = insert - smooth(phase, 0.8, 1);
    w.support.position.set(-0.068 + 0.05 * push, -0.08 + 0.065 * push, 0.37 - 0.11 * push).multiplyScalar(reach);
    vm.pumpT = Math.max(0, vm.pumpT - dt);
    const pump = smooth(1 - vm.pumpT / 0.55, 0.3, 1);
    w.pump.position.z = w.pumpZ + 0.09 * Math.sin(Math.PI * pump);
  }
  if (w.warhead) {
    w.warhead.visible = ammo > 0 || t >= 0.45;
    const approach = t >= 0.45 ? 1 - smooth(t, 0.45, 0.85) : 0;
    w.warhead.position.set(-0.09 * approach, 0.04 * approach, -0.26 * approach);
    const load = smooth(t, 0.18, 0.45) - smooth(t, 0.85, 1);
    w.support.position.set(-0.045, 0.06, -0.34).multiplyScalar(load).add(w.warhead.position);
    if (t < 0.45) w.support.position.addScaledVector(tmpA.set(-0.09, 0.04, -0.26), load);
  }
}
function updateWeapon(dt) {
  const w = W[P.wi], s = WS[P.wi];
  s.bloom = Math.max(0, s.bloom - dt * 0.08);
  if (P.switchT > 0) P.switchT -= dt;
  if (P.reloadT > 0) {
    P.reloadT = Math.max(0, P.reloadT - dt);
    if (w.shell) {
      // Zvuk až při zasunutí náboje, aby po zrušení nepokračoval.
      const count = Math.floor(shellProgress(1 - P.reloadT / P.reloadMax) + 0.3);
      while (vm.inserted < count) { SFX.reload(P.reloadMax, w.id); vm.inserted++; }
    }
    if (P.reloadT <= 0) { const take = Math.min(magOf(w) - s.ammo, s.res); s.ammo += take; if (s.res !== Infinity) s.res -= take; }
  }
  const wantAds = P.wi!==5 && mouse.right && P.switchT <= 0 && P.reloadT <= 0 && !P.sprinting && P.throwT <= 0 && P.meleeT <= 0;
  P.ads += ((wantAds ? 1 : 0) - P.ads) * damp(14, dt);
  if (mouse.left && (w.auto || !mouse.fired)) { if (tryFire()) mouse.fired = true; }
  vm.heat = Math.max(0, vm.heat - dt * 0.6);
}
function updateViewmodel(dt) {
  const w = P.meleeT>0 ? W[5] : W[P.wi];
  W.forEach((x) => (x.g.visible = x === w));
  const hs = Math.hypot(P.vel.x, P.vel.z), adsK = 1 - P.ads * 0.88;
  let px = w.hip.x + (w.ads.x - w.hip.x) * P.ads, py = w.hip.y + (w.ads.y - w.hip.y) * P.ads, pz = w.hip.z + (w.ads.z - w.hip.z) * P.ads;
  let rx = 0, ry = 0, rz = 0;
  const bobAmt = P.onGround ? Math.min(hs / 6, 1.6) : 0;
  px += Math.sin(P.bob) * 0.012 * bobAmt * adsK; py -= Math.abs(Math.cos(P.bob)) * 0.012 * bobAmt * adsK;
  vm.sprint += ((P.sprinting && hs > 4 ? 1 : 0) - vm.sprint) * damp(10, dt);
  px -= 0.04 * vm.sprint; py -= 0.05 * vm.sprint; ry += 0.6 * vm.sprint; rx -= 0.25 * vm.sprint; rz += 0.15 * vm.sprint;
  vm.swayX *= 1 - damp(8, dt); vm.swayY *= 1 - damp(8, dt);
  px += vm.swayX * adsK; py += vm.swayY * adsK; ry += vm.swayX * 2 * adsK; rx += vm.swayY * 2 * adsK;
  // Přesné řešení kriticky tlumené pružiny nezávisí na délce snímku.
  const omega = w.pump || w.warhead ? 19 : 25;
  const decay = Math.exp(-omega * dt), slope = vm.kickSpeed + omega * vm.kick;
  vm.kick = (vm.kick + slope * dt) * decay;
  vm.kickSpeed = (vm.kickSpeed - omega * slope * dt) * decay;
  pz += vm.kick * (1 - P.ads * 0.45);
  rx += vm.kick * 2.2 * (1 - P.ads * 0.6);
  rz -= vm.kick * 0.38 * adsK;
  const reload = P.reloadT > 0 ? 1 - P.reloadT / P.reloadMax : 0;
  moveWeaponParts(w, dt, reload);
  if (reload > 0) {
    const tilt = THREE.MathUtils.smoothstep(reload, 0, 0.18) - THREE.MathUtils.smoothstep(reload, 0.83, 1);
    rz -= tilt * (w.shell ? 1.65 : w.warhead ? 0.38 : 1.02);
    rx += tilt * (w.warhead ? -0.22 : 0.18);
    py += tilt * (w.warhead ? 0.015 : 0.085);
    pz -= tilt * 0.09;
    px += tilt * (w.shell ? 0.015 : 0.045);
  }
  if (P.switchT > 0) { const d = P.switchT / (0.4 * P.mods.reload); py -= 0.25 * d; rx -= 0.8 * d; }
  if (P.throwT > 0) { const d = Math.sin((1 - P.throwT / 0.6) * Math.PI); py -= 0.2 * d; rz -= 0.6 * d; px -= 0.05 * d; }
  updateThrowHand();
  if (P.meleeT > 0) { const t = 1 - P.meleeT / 0.55, d = t < 0.25 ? t / 0.25 : Math.max(0, 1 - (t - 0.25) / 0.6); pz -= 0.18 * d; ry += 0.5 * d; rz -= 0.4 * d; px -= 0.06 * d; }
  if (P.crouch) rz += 0.04 * adsK;
  vm.land *= 1 - damp(10, dt); py -= vm.land;
  w.g.position.set(px, py, pz); w.g.rotation.set(rx, ry, rz);
  if (w.coils) {
    const k = 0.5 + vm.heat * 1.3 + Math.sin(G.time * 8) * 0.12;
    w.coils.forEach((c, i) => { const kk = k * (0.8 + 0.2 * Math.sin(G.time * 10 + i)); c.material.color.setRGB(0.37 * kk, 0.99 * kk, kk); });
    w.cell.material.opacity = WS[w.idx].ammo > 0 || reload > 0.55 ? 0.7 + Math.sin(G.time * 5) * 0.2 : 0.15;
  }
  if (flashT > 0) {
    const strength = flashT / 0.05;
    flashT = Math.max(0, flashT - dt);
    w.flash.visible = true;
    w.flash.scale.setScalar(vm.flashScale * (0.45 + 0.55 * strength));
    vmLight.intensity = 1.2 * strength * strength; vmLight.color.setHex(w.id === 'plasma' ? 0x40ffc8 : 0xffb84d);
    muzzleLight.intensity = 30 * strength * strength; muzzleLight.color.setHex(w.id === 'plasma' ? 0x40ffc8 : 0xffb84d);
    muzzleLight.position.copy(camera.position).addScaledVector(tmpA.set(0, 0, -1).applyQuaternion(camera.quaternion), 1.2);
  } else { w.flash.visible = false; vmLight.intensity = 0; muzzleLight.intensity = 0; }
}

/* =====================================================================
   HUD + MINIMAPA
   ===================================================================== */
const _txt = {};
function setT(id, v) { if (_txt[id] !== v) { _txt[id] = v; $(id).textContent = v; } }
function updateSlots() {
  document.querySelectorAll('#slots div').forEach((d) => { const i = +d.dataset.i; d.classList.toggle('on', i === P.wi); d.classList.toggle('locked', !W[i].unlocked); });
}
function updateHUD() {
  const w = W[P.wi], s = WS[P.wi];
  const me=isMP()?NET.players.get(NET.id):null;
  setT('score',me?.score??G.score);setT('kills',me?.kills??G.kills);
  setT('diffTag',isMP()&&NET.gm!=='coop'?'':D().name);
  if (isMP() && NET.gm !== 'coop') {
    const tl = NET.timeLeft != null ? `${Math.floor(NET.timeLeft / 60)}:${String(NET.timeLeft % 60).padStart(2, '0')}` : '';
    setT('waveTitle', NET.gm === 'tdm' ? `ČERVENÍ ${NET.teamScore[0]} : ${NET.teamScore[1]} MODŘÍ` : 'DEATHMATCH');
    const me = NET.players.get(NET.id);
    setT('enemyCount', `${me ? me.kills : 0} zabití · cíl ${NET.gm === 'tdm' ? NET.limit * 2 : NET.limit} · ${tl}`);
  } else {
    setT('waveTitle', G.wave ? `VLNA ${G.wave}` : 'PŘIPRAV SE');
    const left = isClient() && NET.wv ? NET.wv[1] : aliveCount() + G.list.length;
    setT('enemyCount', G.interT > 0 ? `další vlna za ${Math.ceil(G.interT)} s` : `Ufounů: ${left}` + (isMP() ? ` · hráčů ${[...NET.players.values()].filter((p) => !p.dead).length}/${NET.players.size}` : ''));
  }
  const hp = Math.ceil(P.hp);
  setT('hpText', `${hp} / ${P.maxHp}`);
  $('hpFill').style.width = (P.hp / P.maxHp * 100) + '%';
  setT('armorText',Math.ceil(P.armor));
  $('vitals').classList.toggle('critical',hp<=P.maxHp*.3);
  $('vitals').classList.toggle('wounded',hp>P.maxHp*.3&&hp<=P.maxHp*.6);
  $('arFill').style.width = P.armor + '%';
  setT('ammoMag', P.wi===5?'∞':s.ammo); setT('ammoRes', P.wi===5?'':s.res === Infinity ? '/ ∞' : `/ ${s.res}`); setT('weaponName', w.name);
  setT('gren', `${P.grenades}/${P.maxGrenades}`); setT('flIcon', P.flashlight ? 'ZAP' : 'VYP');
  const mg = magOf(w);
  $('magFill').style.width=100*clamp(P.reloadT>0?1-P.reloadT/P.reloadMax:s.ammo/mg,0,1)+'%';
  $('ammoBox').classList.toggle('loading',P.reloadT>0);
  $('ammoBox').classList.toggle('empty',s.ammo===0);
  $('ammoMag').style.color = s.ammo === 0 ? '#ff4a3a' : s.ammo <= mg * 0.25 ? '#ffcc33' : '#fff';
  setT('reloadMsg', P.reloadT > 0 ? 'PŘEBÍJENÍ…' : s.ammo === 0 ? (s.res > 0 ? (TOUCH.on?'PŘEBÍT':'R · PŘEBÍT') : 'DOŠLA MUNICE – ZMĚŇ ZBRAŇ') : s.ammo <= mg * 0.25 && s.res > 0 ? (TOUCH.on?'PŘEBÍT':'R · PŘEBÍT') : '');
  const ch = $('crosshair');
  ch.style.opacity = P.ads > 0.6 || vm.sprint > 0.5 ? 0 : 1;
  const gap = 4 + currentSpread() / Math.tan(camera.fov * Math.PI / 360) * innerHeight / 2;
  ch.children[0].style.transform = `translateY(${-gap - 9}px)`; ch.children[1].style.transform = `translateY(${gap}px)`;
  ch.children[2].style.transform = `translateX(${-gap - 9}px)`; ch.children[3].style.transform = `translateX(${gap}px)`;
  $('vignette').style.opacity = clamp((P.maxHp * 0.4 - P.hp) / (P.maxHp * 0.4), 0, 1) * (0.75 + 0.25 * Math.sin(G.time * 6));
  setT('usePrompt', AIR.near ? (AIR.state === 'ready' ? (TOUCH.on ? 'ťukni na ☢ – LETECKÝ ÚDER' : '[E] SPUSTIT LETECKÝ ÚDER') : AIR.state === 'cooldown' ? `letecký úder se dobíjí – ${Math.ceil(AIR.cd)} s` : 'LETECKÝ ÚDER PROBÍHÁ') : AIR.state === 'siren' ? `☢ LETECKÝ ÚDER ZA ${Math.ceil(AIR.t)} s – UKRYJ SE` : '');
  $('usePrompt').classList.toggle('alarm', AIR.state === 'siren');
  const bf = isClient() ? (NET.wv && NET.wv[4] >= 0 ? NET.wv[4] : null) : G.boss ? Math.max(0, G.boss.hp / G.boss.maxHp) : null;
  $('bossBar').classList.toggle('hidden', bf === null);
  if (bf !== null) $('bossFill').style.width = bf * 100 + '%';
  $('deadMsg').classList.toggle('hidden', !P.dead);
}
const mm = $('minimap'), mctx = mm.getContext('2d');
const MMC = { grey: '#7dff9a', hunter: '#ff4060', drone: '#40d0ff', brute: '#ffa040', boss: '#d070ff' };
function drawMinimap() {
  const S = 1.1;
  mctx.clearRect(0, 0, 200, 200);
  mctx.save();
  mctx.beginPath(); mctx.arc(100, 100, 98, 0, 7); mctx.clip();
  mctx.fillStyle = 'rgba(6,23,36,.88)'; mctx.fillRect(0, 0, 200, 200);
  mctx.translate(100, 100);
  mctx.strokeStyle='#7edce94a';mctx.lineWidth=1;
  for(const r of [33,66,92]){mctx.beginPath();mctx.arc(0,0,r,0,Math.PI*2);mctx.stroke();}
  mctx.beginPath();mctx.moveTo(-98,0);mctx.lineTo(98,0);mctx.moveTo(0,-98);mctx.lineTo(0,98);mctx.stroke();
  mctx.fillStyle='#78f5ff24';mctx.beginPath();mctx.moveTo(0,0);mctx.arc(0,0,98,-2.25,-.89);mctx.fill();
  mctx.rotate(P.yaw);
  mctx.fillStyle='#ffbc50';mctx.beginPath();mctx.moveTo(0,-98);mctx.lineTo(6,-85);mctx.lineTo(-6,-85);mctx.fill();
  for (const c of mapMarks) {
    const x = (c.x - P.pos.x) * S, y = (c.z - P.pos.z) * S;
    if (x * x + y * y > 130 * 130) continue;
    if (c.t === 'b') { mctx.fillStyle = c.kind === 'wall' ? 'rgba(200,200,190,.7)' : c.kind === 'car' ? 'rgba(150,90,60,.8)' : 'rgba(170,140,90,.7)'; mctx.fillRect(x - c.hw * S, y - c.hd * S, c.hw * 2 * S, c.hd * 2 * S); }
    else { mctx.fillStyle = c.kind === 'crystal' ? 'rgba(80,255,220,.8)' : c.kind === 'ufo' ? 'rgba(140,140,170,.8)' : c.kind === 'tree' ? 'rgba(60,110,50,.75)' : 'rgba(140,140,130,.7)'; mctx.beginPath(); mctx.arc(x, y, Math.max(1.5, c.r * S), 0, 7); mctx.fill(); }
  }
  for (const p of pickups) { const x = (p.x - P.pos.x) * S, y = (p.z - P.pos.z) * S; mctx.fillStyle = '#' + pickupDefs[p.type].col.toString(16).padStart(6, '0'); mctx.fillRect(x - 2.5, y - 2.5, 5, 5); }
  for (const e of enemies) {
    if (e.dead) continue;
    let x = (e.g.position.x - P.pos.x) * S, y = (e.g.position.z - P.pos.z) * S;
    const d = Math.hypot(x, y); if (d > 92) { x *= 92 / d; y *= 92 / d; }
    mctx.fillStyle = MMC[e.type]; mctx.beginPath(); mctx.arc(x, y, e.type === 'boss' ? 6 : e.type === 'brute' ? 4.5 : 3.2, 0, 7); mctx.fill();
  }
  if (isMP()) for (const pl of NET.players.values()) {
    if (pl.id === NET.id || pl.dead || !pl.model) continue;
    let x = (pl.model.g.position.x - P.pos.x) * S, y = (pl.model.g.position.z - P.pos.z) * S;
    const d = Math.hypot(x, y); if (d > 92) { x *= 92 / d; y *= 92 / d; }
    mctx.fillStyle = '#' + new THREE.Color(playerColor(pl)).getHexString(); mctx.beginPath(); mctx.moveTo(x, y - 5); mctx.lineTo(x + 4, y + 4); mctx.lineTo(x - 4, y + 4); mctx.closePath(); mctx.fill();
  }
  for (const q of spawnQueue) { const x = (q.x - P.pos.x) * S, y = (q.z - P.pos.z) * S; mctx.strokeStyle = '#2aff9a'; mctx.beginPath(); mctx.arc(x, y, 6, 0, 7); mctx.stroke(); }
  mctx.restore();
  mctx.fillStyle = '#fff'; mctx.strokeStyle='#092231';mctx.lineWidth=4;mctx.beginPath(); mctx.moveTo(100, 92); mctx.lineTo(106, 106); mctx.lineTo(100, 103); mctx.lineTo(94, 106); mctx.closePath(); mctx.stroke();mctx.fill();
  mctx.strokeStyle = '#72edf5'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(100, 100, 98, 0, 7); mctx.stroke();
}

/* =====================================================================
   MENU / STAVY
   ===================================================================== */
function resetGame() {
  stopKillcam();
  if(barrels.some(b=>b.spent))loadMap(MAP.id);
  enemies.forEach((e) => scene.remove(e.g)); enemies.length = 0;
  pickups.forEach((p) => scene.remove(p.mesh)); pickups.length = 0;
  projectiles.forEach((p) => scene.remove(p.mesh)); projectiles.length = 0;
  gibs.forEach((g) => scene.remove(g.m)); gibs.length = 0;
  spawnQueue.length = 0; scouts.forEach((s) => (s.task = null));
  holeDecals.clear(); bloodDecals.clear(); scorchDecals.clear();
  Object.assign(P, { yaw: MAP.spawn[2], pitch: 0, onGround: true, eye: 1.65, hp: 100, maxHp: 100, armor: 0, wi: 1, ads: 0, reloadT: 0, switchT: 0, throwT: 0, meleeT: 0, recoilP: 0, recoilY: 0, shake: 0, lastHurt: -99, grenades: D().grenades, maxGrenades: Math.max(3, D().grenades), regenBonus: 0, regenMul: 1, vamp: 0, flashlight: false });
  P.mods = { dmg: 1, reload: 1, mag: 1, head: 1, speed: 1 };
  TOUCH.crouch = false; mouse.right = false; mouse.left = false;
  P.pos.set(MAP.spawn[0], H(MAP.spawn[0], MAP.spawn[1]), MAP.spawn[1]); P.vel.set(0, 0, 0);
  W[3].unlocked = W[4].unlocked = !isMP() && settings.solo==='rush';
  resetWeaponMotion();
  WS = W.map((w) => ({ ammo: w.mag, res: w.res, next: 0, bloom: 0 }));
  P.dead = false; NET.upPending = null;
  Object.assign(G, { wave: 0, list: [], spawnT: 0, interT: 3, clearT: 0, score: 0, kills: 0, time: 0, streak: 0, streakT: -9, slowmo: 0, boss: null, upgradesTaken: 0 });
  rebuildShootables(); resetAirstrike();
  $('killfeed').innerHTML = '';
  updateSlots();
  SFX.radio('locknload',2,1);
  showCenter(!isMP()&&settings.solo==='rush'?'NÁPOR':'INVAZE ZAČALA', MAP.sub, 2.8);
}
function lockPointer() {
  if (TOUCH.on) { touchResume(); return; }
  const el = renderer.domElement;
  try {
    const p = el.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { const p2 = el.requestPointerLock(); if (p2 && p2.catch) p2.catch(() => lockFailed()); });
  } catch (e) { el.requestPointerLock(); }
}
function lockFailed() { if (G.state === 'starting') { G.state = 'paused'; showOverlay('pause'); } }
document.addEventListener('pointerlockerror', lockFailed);
function showOverlay(id) { if(id)stopKillcam(); if(id==='menu') menuPage('rootMenu'); $('pauseMP').classList.toggle('hidden', !isMP()); ['menu', 'pause', 'gameover', 'upgrade', 'mp'].forEach((o) => $(o).classList.toggle('hidden', o !== id)); }
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked) { if (G.state === 'paused' || G.state === 'starting') { G.state = 'playing'; showOverlay(null); $('hud').classList.remove('hidden'); } }
  else if (G.state === 'playing') { G.state = 'paused'; clearInput(); showOverlay('pause'); }
});
$('btnStart').onclick = () => { SFX.init(); resetGame(); G.state = 'starting'; lockPointer(); };
$('btnResume').onclick = () => { SFX.init(); G.state = 'starting'; lockPointer(); };
$('btnRestart').onclick = () => { SFX.init(); if (isMP()) { if (isHost()) hostStartMatch(); return; } resetGame(); G.state = 'starting'; lockPointer(); };
$('btnMenu').onclick = () => { if (isMP()) { if (isHost()) { NET.inMatch = false; bcast({ t: 'lobby' }); G.state = 'menu'; $('hud').classList.add('hidden'); enemies.forEach((e) => scene.remove(e.g)); enemies.length = 0; showLobby(); } else leaveMP(); return; } G.state = 'menu'; $('hud').classList.add('hidden'); updateBest(); showOverlay('menu'); };
$('btnQuit').onclick = () => { if (isMP()) { leaveMP(); return; } G.state = 'menu'; $('hud').classList.add('hidden'); updateBest(); showOverlay('menu'); };
function applyQuality() {
  applySurfaceQuality();
  const hi = HIGH();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityProfile().ratio));
  renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = hi;
  const shadowSize = settings.quality === 'ultra' ? 4096 : 2048;
  if (moon.shadow.mapSize.x !== shadowSize) {
    moon.shadow.mapSize.set(shadowSize, shadowSize);
    if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
    moon.shadow.needsUpdate = true;
  }
  scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); });
}
document.querySelectorAll('.sens').forEach((inp) => { inp.value = settings.sens; inp.oninput = () => { settings.sens = +inp.value; document.querySelectorAll('.sens').forEach((o) => (o.value = inp.value)); saveSettings(); }; });
document.querySelectorAll('.vol').forEach((inp) => { inp.value = settings.volume; inp.oninput = () => { settings.volume = +inp.value; SFX.setVolume(settings.volume); document.querySelectorAll('.vol').forEach((o) => (o.value = inp.value)); saveSettings(); }; });
document.querySelectorAll('.qual').forEach((b) => { b.onclick = () => { settings.quality = QUALITY_ORDER[(QUALITY_ORDER.indexOf(settings.quality) + 1) % QUALITY_ORDER.length]; saveSettings(); applyQuality(); syncBtns(); }; });
document.querySelectorAll('.diff').forEach((b) => { b.onclick = () => { settings.difficulty = DIFF_ORDER[(DIFF_ORDER.indexOf(settings.difficulty) + 1) % DIFF_ORDER.length]; saveSettings(); syncBtns(); }; });
document.querySelectorAll('.assist').forEach((b) => { b.onclick = () => { settings.assist = !settings.assist; saveSettings(); syncBtns(); }; });
function cycleMap(direction) {
  const ids = Object.keys(MAPS);
  settings.map = ids[(ids.indexOf(settings.map)+direction+ids.length)%ids.length];
  saveSettings(); loadMap(settings.map); applyQuality(); syncBtns();
}
$('prevMap').onclick = () => cycleMap(-1);
$('nextMap').onclick = () => cycleMap(1);
document.querySelectorAll('.mapBtn').forEach(b=>b.onclick=()=>cycleMap(1));
document.querySelectorAll('.voice').forEach(inp=>{
  inp.value=settings.voice;
  inp.oninput=()=>{
    settings.voice=+inp.value; SFX.setVoice(settings.voice); saveSettings();
    document.querySelectorAll('.voice').forEach(o=>o.value=inp.value);
  };
  inp.onchange=()=>{ if (settings.voice>0) { SFX.init(); SFX.radio('go',2,0.5); } };
});
document.querySelectorAll('.mus').forEach((b) => { b.onclick = () => { settings.music = !settings.music; saveSettings(); syncBtns(); }; });
document.querySelectorAll('.realistic').forEach(b=>b.onclick=()=>{
  settings.realistic=!realistic();saveSettings();applySurfaceQuality();syncBtns();
});
function syncBtns() {
  document.querySelectorAll('.realistic').forEach(b=>{
    b.textContent='Realistické textury a modely: '+(realistic()?'ZAP':'VYP');
    b.setAttribute('aria-pressed',String(realistic()));
  });
  document.querySelectorAll('.qual').forEach((b) => (b.textContent = 'Grafika: ' + qualityProfile().label));
  document.querySelectorAll('.mus').forEach((b) => (b.textContent = 'Hudba: ' + (settings.music ? 'ZAP' : 'VYP')));
  document.querySelectorAll('.diff').forEach((b) => (b.textContent = 'Obtížnost: ' + D().name));
  document.querySelectorAll('.mapBtn').forEach((b) => (b.textContent = 'Mapa: ' + MAP.name));
  document.querySelectorAll('.assist').forEach((b) => (b.textContent = 'Pomoc s mířením: ' + (settings.assist ? 'ZAP' : 'VYP')));
  document.querySelectorAll('.diffDesc').forEach((d) => (d.textContent = D().desc + (D().score !== 1 ? ` · body ×${D().score}` : '')));
  if ($('diffTag')) $('diffTag').textContent = D().name;
}
syncBtns();
function updateBest() { $('bestNote').textContent = `Nejlepší skóre   ${G.best || 0}`; }
function gameOver() {
  G.state = 'dead'; clearInput();
  const record = G.score > G.best;
  if (record) { G.best = G.score; try { localStorage.setItem('mujdoom_best2', G.best); } catch (e) { /* nic */ } }
  $('goTitle').textContent = 'UNESLI TĚ'; $('btnRestart').classList.remove('hidden'); $('btnRestart').textContent = 'ZNOVU'; $('btnMenu').textContent = 'MENU';
  $('goStats').innerHTML = `Mapa: <b>${MAP.name}</b> · Obtížnost: <b>${D().name}</b><br>Přežité vlny: <b>${Math.max(0, G.wave - 1)}</b><br>Zabití ufouni: <b>${G.kills}</b><br>Skóre: <b>${G.score}</b>${record ? '<br><b class="rec">NOVÝ REKORD!</b>' : `<br>Rekord: ${G.best}`}`;
  document.exitPointerLock();
  setTimeout(() => { if (G.state === 'dead') { showOverlay('gameover'); $('hud').classList.add('hidden'); } }, killcam ? 2450 : 1400);
}
updateBest();

/* =====================================================================
   HLAVNÍ SMYČKA
   ===================================================================== */
addEventListener('resize', () => {
  camera.aspect = vmCam.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});
let last = performance.now(), menuT = 0, frame = 0, worldT = 0, touchShown = null;
P.pos.set(0, H(0, 0), 0);
WS = W.map((w) => ({ ammo: w.mag, res: w.res, next: 0, bloom: 0 }));
updateSlots();

function loop(now) {
  requestAnimationFrame(loop);
  const realDt = Math.min((now - last) / 1000, 0.05); last = now;
  let dt = realDt;
  if (G.slowmo > 0) { G.slowmo -= realDt; dt *= G.slowmo > 0.5 ? 0.3 : 0.3 + (0.5 - G.slowmo) * 1.4; }
  worldT += dt;
  if (G.state==="menu" && !$("menu").classList.contains("hidden") && !NET.inMatch) { SFX.updateMusic(0.18); return; }
  const playing = G.state === 'playing';
  const mp = isMP() && NET.inMatch && G.state !== 'menu';
  if (playing || G.state === 'dead' || mp) {
    if (playing || mp) {
      G.time += dt;
      if (playing) { updatePlayer(dt); updateWeapon(dt); } else if (P.dead) updatePlayer(dt);
      if (!isClient()) {
        updateEnemies(dt); updateProjectiles(dt); updateSpawns(dt);
        if (!isMP() || NET.gm === 'coop') updateWaves(dt);
        updatePickups(dt); updateAirstrike(dt);
      } else { updateProjectiles(dt); updatePickups(dt); updateAirstrike(dt); }
      if (P.hp < 30 && !P.dead) { heartT -= dt; if (heartT <= 0) { heartT = 0.9; SFX.heartbeat(); } }
      if (mp) netTick(dt);
    } else if (isMP()) netTick(dt);
    if (G.state === 'dead' && !mp) { P.eye += (0.3 - P.eye) * damp(3, dt); updateProjectiles(dt); }
    updateFX(dt);
    updateCamera();
    updateViewmodel(dt);
    if(killcam)playKillcam(realDt);
  } else if (G.state === 'menu' || G.state === 'starting' && !G.wave && !G.time) {
    if (isMP()) netTick(realDt);
    menuT += realDt * 0.035;
    if (G.state==="menu" && (MAP.id==="base" || MAP.id==="desert")) {
      const z=MAP.id==='base'?44:80;
      camera.position.set(0.9*Math.sin(menuT*3),H(0,z)+1.55,z);
      camera.lookAt(-Math.min(5.5,camera.aspect*3),4.4,z-11);
    } else {
      camera.position.set(Math.sin(menuT)*50,H(0,0)+12,Math.cos(menuT)*50);
      camera.lookAt(10,25,-30);
    }
    updateFX(realDt); updateSpawns(realDt);
  }
  updateWorld(dt, worldT);
  SFX.updateMusic(G.state === 'menu' ? 0.18 : playing || mp ? (isMP() && NET.gm !== 'coop' ? 0.2 : G.interT > 0 || G.clearT > 0 ? 0.12 : 0.32) : 0.08);
  if (dmgFlashT > 0) { dmgFlashT -= realDt; $('dmgFlash').style.opacity = 1; } else $('dmgFlash').style.opacity = 0;
  if (hitT > 0) { hitT -= realDt; $('hitmarker').style.opacity = 1; } else $('hitmarker').style.opacity = 0;
  if (centerT > 0) { centerT -= realDt; if (centerT <= 0) $('centerMsg').style.opacity = 0; }
  if (pickupT > 0) { pickupT -= realDt; if (pickupT <= 0) $('pickupMsg').style.opacity = 0; }
  if (TOUCH.on) { const show = G.state === 'playing'; if (show !== touchShown) { touchShown = show; $('touch').classList.toggle('hidden', !show); } const u = document.querySelector('#touch [data-b="use"]'); if (u) u.classList.toggle('hidden', !(AIR.near && AIR.state === 'ready')); const bb = document.querySelector('#touch [data-b="board"]'); if (bb) bb.classList.toggle('hidden', !isMP()); }
  if (streakT > 0) { streakT -= realDt; if (streakT <= 0) $('streak').classList.remove('pop'); }

  sky.position.copy(camera.position);
  const fp = G.state === 'menu' ? tmpA.set(0, 0, 0) : P.pos;
  moon.position.set(Math.round(fp.x) + MOON_OFF.x, fp.y + MOON_OFF.y, Math.round(fp.z) + MOON_OFF.z);
  moon.target.position.set(Math.round(fp.x), fp.y, Math.round(fp.z)); moon.target.updateMatrixWorld();

  renderer.clear();
  if (HIGH()) composer.render(); else renderer.render(scene, camera);
  if (G.state !== 'menu' && !(G.state === 'starting' && !G.time)) {
    renderer.clearDepth();
    if(!killcam) renderer.render(weaponScene, vmCam);
    updateHUD();
    if ((frame++ & 1) === 0) drawMinimap();
  }
}
requestAnimationFrame(loop);
function simStep(dt) { // ladění: simulace bez vykreslování
  G.time += dt; updatePlayer(dt); updateWeapon(dt); if (!isClient()) { updateEnemies(dt); updateSpawns(dt); if (!isMP() || NET.gm === 'coop') updateWaves(dt); } updateProjectiles(dt); updatePickups(dt); updateAirstrike(dt); netTick(dt); updateFX(dt); updateCamera(); updateViewmodel(dt); updateWorld(dt, G.time); camera.updateMatrixWorld(); scene.updateMatrixWorld();
}
window.__mujdoom = { NET, hostStartMatch, hostGame, joinGame, leaveMP, connectWs, AIR, triggerAirstrike, H, simStep, mouse, keys, aliveCount, G, P, enemies, W, WS: () => WS, requestSpawn, createEnemy, startWave, openUpgrades, spawnPickup, explodeAt, loadMap, scene, camera, THREE, get buildSoldier() { return buildSoldier; }, get PCOL() { return PCOL; }, get dbg() { return { NAV, navCell, BOUND_: () => BOUND, PROPS_READY: () => PROPS.ready, world, reachableCells, EXTRA_POS, findSpawnSpot, spawnReach, SFX, updateThrowHand, throwHand, switchWeapon, applySkin, makeGrenade, throwGrenade, spotFree, shootables: () => shootables, rebuildShootables, computeSpawns, mkPlayer, ensureModel, CHAR, renderer, composer, TYPES, weaponScene, settings, applyQuality, MAPS, BOUND, updateWorld, bloom }; } };

let killcam=null;
function beginKillcam(id,origin,name){
  const attacker=isMP()&&id!==NET.id?NET.players.get(id):null;
  if(!attacker&&!origin)return;
  const target=attacker?.pos||origin;
  if(target.distanceTo(P.pos)<.5)return;
  killcam={attacker,target:target.clone(),eye:P.pos.clone().add(new V3(0,1.35,0)),time:0,fov:camera.fov};
  $('killcam').textContent='KILL CAM   /   '+(name||'ZDROJ ZÁSAHU');
  $('killcam').classList.remove('hidden');
  document.body.classList.add('watching');
}
function playKillcam(dt){
  const k=killcam;
  k.time+=dt;
  if(k.time>2.45&&isMP()){stopKillcam();return;}
  const focus=k.attacker?.model?.g.position||k.target;
  const aim=focus.clone();aim.y+=k.attacker?1.18:.45;
  camera.position.copy(k.eye);
  camera.lookAt(aim);
  camera.fov=THREE.MathUtils.lerp(k.fov,Math.max(28,66-aim.distanceTo(k.eye)*2),1-Math.exp(-4*k.time));
  camera.updateProjectionMatrix();
}
function stopKillcam(){
  if(!killcam)return;
  camera.fov=killcam.fov;camera.updateProjectionMatrix();killcam=null;
  $('killcam').classList.add('hidden');document.body.classList.remove('watching');
}
