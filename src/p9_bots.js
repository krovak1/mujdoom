/* =====================================================================
   BOTI — počítačoví hráči v multiplayeru (simuluje je hostitel)
   ===================================================================== */
const BOT_NAMES = ['Karel', 'Franta', 'Jarda', 'Venca', 'Pepík', 'Honza', 'Mirek', 'Zdeněk', 'Lojza', 'Tonda', 'Béďa', 'Kuba'];
const BOT_DIFF = {
  easy:   { name: 'LEHKÁ',    acc: 0.24, react: [0.6, 1.0],  turn: 4,  rate: [2.2, 3.0], head: 0.05, speed: 4.6 },
  normal: { name: 'NORMÁLNÍ', acc: 0.4,  react: [0.35, 0.7], turn: 7,  rate: [1.4, 2.2], head: 0.12, speed: 5.2 },
  hard:   { name: 'TĚŽKÁ',    acc: 0.58, react: [0.18, 0.4], turn: 11, rate: [1.05, 1.5], head: 0.2, speed: 5.7 },
};
const BDF = () => BOT_DIFF[settings.botDiff] || BOT_DIFF.normal;
const isBot = (id) => { const p = NET.players.get(id); return !!(p && p.bot); };
function botCount() { let n = 0; for (const p of NET.players.values()) if (p.bot) n++; return n; }
function addBot() {
  if (!isHost() || NET.players.size >= 8) return false;
  const used = new Set([...NET.players.values()].map((p) => p.id % 8));
  let c = 0; while (c < 7 && used.has(c)) c++;
  let id = 96 + c + 8; while (NET.players.has(id)) id += 8;               // barva podle id % 8 – volná barva
  const names = new Set([...NET.players.values()].map((p) => p.name));
  const nm = BOT_NAMES.filter((n) => !names.has('BOT ' + n));
  const pl = mkPlayer(id, 'BOT ' + (nm.length ? nm[Math.floor(R() * nm.length)] : id));
  pl.bot = { t: 0, tgt: null, seen: false, goal: null, gcell: -1, field: null, fieldT: 0, react: 0, next: 0, mag: 30, reload: 0, strafe: 1, strafeT: 0, stuckT: 0, lastP: new V3(), vy: 0, wasDead: true, roamT: 0 };
  pl.team = balanceTeam(); pl.plat = 'bot'; pl.wi = [1, 1, 0, 2][Math.floor(R() * 4)];
  NET.players.set(id, pl);
  if (NET.inMatch) { ensureModel(pl); spawnPlayer(pl, true); }
  bcast({ t: 'pl', l: playerList() }); renderLobby(); sendInfo();
  return true;
}
function removeBot() {
  if (!isHost()) return false;
  const b = [...NET.players.values()].filter((p) => p.bot).pop(); if (!b) return false;
  dropModel(b); NET.players.delete(b.id);
  if (NET.upPending) NET.upPending.delete(b.id);
  bcast({ t: 'pl', l: playerList() }); renderLobby(); sendInfo();
  return true;
}

/* --- navigace: BFS pole vzdáleností k cíli, bot jde z kopce --- */
function botField(b, goalCell) {
  if (navDirty) buildNav();
  const n = NAV.n, B = NAV.blocked;
  if (!b.field || b.field.length !== n * n) b.field = new Int32Array(n * n);
  const d = b.field; d.fill(-1);
  const g = freeCellNear(goalCell); if (g < 0) return;
  const q = NAV.queue; let h = 0, t = 0; q[t++] = g; d[g] = 0;
  while (h < t) {
    const c = q[h++], i = Math.floor(c / n), j = c % n;
    for (const [di, dj] of DIRS8) {
      const a = i + di, bb = j + dj; if (a < 0 || bb < 0 || a >= n || bb >= n) continue;
      const k = a * n + bb; if (d[k] >= 0 || B[k]) continue;
      if (di && dj && (B[i * n + bb] || B[a * n + j])) continue; // neřezat rohy
      d[k] = d[c] + 1; q[t++] = k;
    }
  }
  b.gcell = goalCell;
}
const _bDir = new V3(), _bEye = new V3(), _bT = new V3(), _bE = new V3();
function botMoveDir(b, pos, out) {
  const n = NAV.n, d = b.field; out.set(0, 0, 0);
  if (!d) return false;
  const c = navCell(pos.x, pos.z); if (c < 0) return false;
  let best = -1, bd = d[c] >= 0 ? d[c] : 1e9;
  const i = Math.floor(c / n), j = c % n;
  for (const [di, dj] of DIRS8) { const a = i + di, bb = j + dj; if (a < 0 || bb < 0 || a >= n || bb >= n) continue; const k = a * n + bb; if (d[k] >= 0 && d[k] < bd) { bd = d[k]; best = k; } }
  if (best < 0) return false;
  out.set((Math.floor(best / n) + 0.5) * NAV.cell - NAV.half - pos.x, 0, ((best % n) + 0.5) * NAV.cell - NAV.half - pos.z);
  if (out.lengthSq() < 1e-6) return false;
  out.normalize(); return true;
}
/* --- cíle: hráči soupeřů, v kooperaci ufouni --- */
function botTargets(pl) {
  const out = [];
  if (NET.gm === 'coop') { for (const e of enemies) if (!e.dead && e.spawnT <= 0) out.push({ e, pos: e.g.position, h: e.T.h * e.T.scale * 0.6 }); return out; }
  for (const o of NET.players.values()) {
    if (o === pl || o.dead || (NET.gm === 'tdm' && o.team === pl.team)) continue;
    if (o.id === NET.id) { if (P.dead || G.state === 'menu') continue; out.push({ id: o.id, pos: P.pos, h: P.crouch ? 0.9 : 1.3, vel: P.vel }); }
    else out.push({ id: o.id, pos: o.pos, h: (o.flags & 1) ? 0.9 : 1.3, vel: o.vel });
  }
  return out;
}
function botThink(pl, dt) {
  const b = pl.bot, w = W[pl.wi] || W[1];
  if (b.wasDead) { b.wasDead = false; b.tgt = null; b.seen = false; b.field = null; b.gcell = -1; b.mag = w.mag; b.reload = 0; b.lastP.copy(pl.pos); b.stuckT = 0; b.vy = 0; pl.wi = [1, 1, 0, 2][Math.floor(R() * 4)]; }
  b.t -= dt; b.fieldT -= dt; b.strafeT -= dt; b.roamT -= dt;
  _bEye.set(pl.pos.x, pl.pos.y + 1.55, pl.pos.z);
  // --- výběr cíle 4× za sekundu ---
  if (b.t <= 0) {
    b.t = 0.25;
    const ts = botTargets(pl).map((t) => ({ t, d: Math.hypot(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z) })).sort((a, c) => a.d - c.d);
    let vis = null;
    for (const { t, d } of ts.slice(0, 3)) { if (d > 85) break; _bT.set(t.pos.x, t.pos.y + t.h, t.pos.z); if (lineOfSight(_bEye, _bT)) { vis = t; break; } }
    if (vis) { if (!b.seen || b.tgt !== vis.id && b.tgt !== vis.e) b.react = sr(BDF().react[0], BDF().react[1]); b.seen = true; b.tgtO = vis; b.tgt = vis.e || vis.id; }
    else { b.seen = false; b.tgtO = null; b.tgt = null; }
    // kam jít: k nejbližšímu soupeři, jinak bloudit po mapě
    let goal = null;
    if (ts.length) goal = ts[0].t.pos;
    else if (NET.spawns && NET.spawns.all.length && (b.roamT <= 0 || !b.goal)) { const s = NET.spawns.all[Math.floor(R() * NET.spawns.all.length)]; b.goal = new V3(s[0], 0, s[1]); b.roamT = 12; }
    if (goal) { b.goal = b.goal || new V3(); b.goal.set(goal.x, 0, goal.z); }
    if (b.goal) { const gc = navCell(b.goal.x, b.goal.z); if (b.fieldT <= 0 || !b.field || Math.abs(gc - b.gcell) > 2 * NAV.n + 2) { botField(b, gc); b.fieldT = 1.5 + R(); } }
  }
  // --- pohyb ---
  const speed = BDF().speed, dist = b.tgtO ? Math.hypot(b.tgtO.pos.x - pl.pos.x, b.tgtO.pos.z - pl.pos.z) : 1e9;
  const pref = pl.wi === 2 ? 6 : pl.wi === 0 ? 14 : 20;
  _bDir.set(0, 0, 0);
  if (b.seen && dist < pref * 1.6) {
    if (b.strafeT <= 0) { b.strafe = R() < 0.5 ? -1 : 1; b.strafeT = sr(0.6, 1.6); }
    const tx = b.tgtO.pos.x - pl.pos.x, tz = b.tgtO.pos.z - pl.pos.z, l = Math.hypot(tx, tz) || 1;
    _bDir.set(-tz / l * b.strafe, 0, tx / l * b.strafe);
    if (dist < pref * 0.6) _bDir.addScaledVector(_bT.set(-tx / l, 0, -tz / l), 0.7); else if (dist > pref) _bDir.addScaledVector(_bT.set(tx / l, 0, tz / l), 0.7);
    _bDir.normalize();
  } else botMoveDir(b, pl.pos, _bDir);
  const ox = pl.pos.x, oz = pl.pos.z;
  pl.pos.x += _bDir.x * speed * dt; pl.pos.z += _bDir.z * speed * dt;
  collide(pl.pos, 0.42, pl.pos.y);
  const gy = groundAt(pl.pos.x, pl.pos.z, pl.pos.y + 0.5);
  if (gy >= pl.pos.y - 0.05) { pl.pos.y = gy; b.vy = 0; } else { b.vy -= 22 * dt; pl.pos.y = Math.max(gy, pl.pos.y + b.vy * dt); }
  pl.vel.set((pl.pos.x - ox) / Math.max(dt, 1e-4), 0, (pl.pos.z - oz) / Math.max(dt, 1e-4));
  // zaseknutí → nový cíl
  b.stuckT += dt;
  if (b.stuckT > 1.5) { if (_bDir.lengthSq() > 0 && b.lastP.distanceTo(pl.pos) < 0.6) { b.roamT = 0; b.fieldT = 0; b.goal = null; if (NET.spawns && NET.spawns.all.length) { const s = NET.spawns.all[Math.floor(R() * NET.spawns.all.length)]; b.goal = new V3(s[0], 0, s[1]); b.roamT = 6; botField(b, navCell(s[0], s[1])); } } b.stuckT = 0; b.lastP.copy(pl.pos); }
  // --- míření ---
  let wantYaw = pl.yaw, wantPitch = 0;
  if (b.seen && b.tgtO) { const tp = b.tgtO.pos; wantYaw = Math.atan2(-(tp.x - pl.pos.x), -(tp.z - pl.pos.z)); wantPitch = Math.atan2(tp.y + b.tgtO.h - _bEye.y, Math.max(0.5, dist)); }
  else if (_bDir.lengthSq() > 0) wantYaw = Math.atan2(-_bDir.x, -_bDir.z);
  let dy = wantYaw - pl.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  pl.yaw += clamp(dy, -BDF().turn * dt, BDF().turn * dt); pl.pitch += (wantPitch - pl.pitch) * Math.min(1, 8 * dt);
  // --- střelba ---
  if (b.reload > 0) { b.reload -= dt; if (b.reload <= 0) b.mag = w.mag; }
  else if (b.seen && b.tgtO) {
    b.react -= dt;
    const range = pl.wi === 2 ? 22 : pl.wi === 0 ? 60 : 85;
    if (b.react <= 0 && Math.abs(dy) < 0.25 && dist < range && G.time >= b.next) {
      b.next = G.time + 60 / w.rpm * sr(BDF().rate[0], BDF().rate[1]) * (w.auto ? 1 : 1.15);
      if (--b.mag <= 0) b.reload = w.reload + 0.4;
      botFire(pl, w, b.tgtO, dist);
    }
  }
  pl.flags = 0;
  const now = performance.now() / 1000;
  pl.buf.push([now, pl.pos.x, pl.pos.y, pl.pos.z, pl.yaw, pl.pitch, 0]); if (pl.buf.length > 30) pl.buf.shift();
}
function botFire(pl, w, t, dist) {
  const acc = BDF().acc * clamp(1.15 - dist / 90, 0.3, 1.1) * (t.vel && Math.hypot(t.vel.x, t.vel.z) > 4 ? 0.75 : 1);
  const tp = _bT.set(t.pos.x, t.pos.y + t.h, t.pos.z);
  const from = _bE.set(pl.pos.x, pl.pos.y + 1.4, pl.pos.z);
  let hits = 0;
  const pel = w.pellets || 1;
  for (let k = 0; k < pel; k++) if (R() < acc * (pel > 1 ? 1.3 : 1)) hits++;
  const head = hits && R() < BDF().head, limb = hits && !head && R() < 0.3;
  const end = tp.clone();
  if (!hits) end.add(new V3(sr(-1.5, 1.5), sr(-0.6, 1.2), sr(-1.5, 1.5)));
  else end.add(new V3(sr(-0.15, 0.15), head ? 0.35 : sr(-0.4, 0.1), sr(-0.15, 0.15)));
  bcast({ t: 'sh', i: pl.id, o: [r2(from.x), r2(from.y), r2(from.z)], e: [r2(end.x), r2(end.y), r2(end.z)], w: pl.wi });
  remoteShot(pl.id, [from.x, from.y, from.z], [end.x, end.y, end.z], pl.wi);
  if (!hits) return;
  const fall = w.falloff ? clamp(1 - (dist - w.falloff[0]) / (w.falloff[1] - w.falloff[0]) * (1 - w.falloff[2]), w.falloff[2], 1) : 1;
  const dmg = w.dmg * hits * fall * (head ? w.head : limb ? (t.e ? LIMB_MUL.enemy : LIMB_MUL.player) : 1);
  if (t.e) hurtEnemy(t.e, dmg, head, end, end.clone().sub(from).normalize(), { by: pl.id });
  else applyDamage(t.id, dmg, from.clone(), pl.id, head, end);
}
function updateBots(dt) {
  if (!isHost() || !NET.inMatch || NET.ended) return;
  for (const pl of NET.players.values()) {
    if (!pl.bot) continue;
    if (pl.dead) { pl.bot.wasDead = true; continue; }
    botThink(pl, dt);
  }
}
/* --- tlačítka v lobby --- */
$('lobBotAdd').onclick = () => { if (!addBot()) mpError('Hra je plná (8 hráčů).'); };
$('lobBotDel').onclick = () => removeBot();
$('lobBotFill').onclick = () => { let k = 0; while (NET.players.size < 8 && addBot()) k++; if (!k) mpError('Hra je plná (8 hráčů).'); };
const BOT_ORDER = ['easy', 'normal', 'hard'];
function syncBotDiffBtn() { $('lobBotDiff').textContent = 'OBTÍŽNOST BOTŮ: ' + BDF().name; }
$('lobBotDiff').onclick = () => { settings.botDiff = BOT_ORDER[(BOT_ORDER.indexOf(settings.botDiff || 'normal') + 1) % 3]; saveSettings(); syncBotDiffBtn(); };
syncBotDiffBtn();
