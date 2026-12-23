
/* =====================================================================
   DOTYKOVÉ OVLÁDÁNÍ (Android / mobil / tablet)
   ===================================================================== */
{
  const wrap = document.createElement('div');
  wrap.id = 'touch'; wrap.className = 'hidden';
  wrap.innerHTML = `
    <div id="tjoy" class="hidden"><div id="tknob"></div></div>
    <div class="tb big" data-b="fire"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-fire"/></svg></div>
    <div class="tb" data-b="jump" style="right:calc(5vw + 6.5vh);bottom:39.5vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-jump"/></svg></div>
    <div class="tb" data-b="reload" style="right:calc(5vw + 19.9vh);bottom:33.9vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-reload"/></svg></div>
    <div class="tb" data-b="ads" style="right:calc(5vw + 25.5vh);bottom:20.5vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-ads"/></svg></div>
    <div class="tb" data-b="crouch" style="right:calc(5vw + 19.9vh);bottom:7.1vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-crouch"/></svg></div>
    <div class="tb sm" data-b="swap" style="right:5vw;top:33vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-swap"/></svg></div>
    <div class="tb sm" data-b="grenade" style="right:calc(5vw + 12vh);top:33vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-grenade"/></svg></div>
    <div class="tb sm" data-b="melee" style="right:calc(5vw + 24vh);top:33vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-melee"/></svg></div>
    <div class="tb sm" data-b="light" style="right:calc(5vw + 36vh);top:33vh"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-light"/></svg></div>
    <div class="tb sm hidden" data-b="use" style="right:calc(5vw + 34vh);bottom:40vh;border-color:#ffb347">☢</div>
    <div class="tb sm hidden" data-b="board" style="left:calc(50% + 150px);top:6px">≡</div>
    <div class="tb sm" data-b="pause" style="left:calc(50% + 92px);top:6px"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#hud-pause"/></svg></div>`;
  document.body.appendChild(wrap);
}
const tState = {};
let joyId = null, joyX = 0, joyY = 0;
const JOY_R = () => Math.min(innerHeight * 0.13, 90);
function touchLook(dx, dy) {
  const sens = 0.0042 * settings.sens * (1 - P.ads * 0.5);
  P.yaw -= dx * sens;
  P.pitch = clamp(P.pitch - dy * sens, -1.5, 1.5);
  vm.swayX = clamp(vm.swayX - dx * 0.0001, -0.025, 0.025);
  vm.swayY = clamp(vm.swayY + dy * 0.0001, -0.025, 0.025);
}
function touchPress(act, el, down) {
  if (down && !['ads', 'crouch', 'light'].includes(act)) el.classList.add('on');
  if (act === 'fire') { mouse.left = down; if (down) mouse.fired = false; }
  else if (act === 'jump') keys.Space = down;
  if (!down) { if (act !== 'ads' && act !== 'crouch' && act !== 'light') el.classList.remove('on'); return; }
  if (act === 'ads') { mouse.right = !mouse.right; el.classList.toggle('on', mouse.right); }
  else if (act === 'crouch') { TOUCH.crouch = !TOUCH.crouch; el.classList.toggle('on', TOUCH.crouch); }
  else if (act === 'reload') startReload();
  else if (act === 'grenade') throwGrenade();
  else if (act === 'melee') melee();
  else if (act === 'swap') cycleWeapon(1);
  else if (act === 'light') { P.flashlight = !P.flashlight; SFX.flashlight(); el.classList.toggle('on', P.flashlight); }
  else if (act === 'pause') touchPause();
  else if (act === 'board') { renderBoard(); $('board').classList.toggle('hidden'); }
  else if (act === 'use') triggerAirstrike();
  if (navigator.vibrate && (act === 'grenade' || act === 'melee')) navigator.vibrate(15);
}
function touchPause() {
  if (G.state !== 'playing') return;
  G.state = 'paused'; clearInput(); touchReset(); showOverlay('pause');
}
function touchReset() {
  for (const k in tState) delete tState[k];
  joyId = null; TOUCH.mx = TOUCH.mz = 0; TOUCH.sprint = false; mouse.left = false;
  $('tjoy').classList.add('hidden');
  document.querySelectorAll('#touch .tb').forEach((b) => { if (!['ads', 'crouch', 'light'].includes(b.dataset.b)) b.classList.remove('on'); });
}
function touchResume() {
  SFX.init();
  G.state = 'playing'; showOverlay(null); $('hud').classList.remove('hidden');
  touchReset();
  document.querySelector('#touch [data-b="ads"]').classList.toggle('on', mouse.right);
  document.querySelector('#touch [data-b="crouch"]').classList.toggle('on', TOUCH.crouch);
  document.querySelector('#touch [data-b="light"]').classList.toggle('on', P.flashlight);
  if (!window.Capacitor) {
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* nic */ }
    try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* nic */ }
  }
}
if (TOUCH.on) {
  const el = $('touch');
  el.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (G.state !== 'playing') return;
    for (const t of e.changedTouches) {
      const b = t.target.closest && t.target.closest('[data-b]');
      if (b) { tState[t.identifier] = { type: b.dataset.b === 'fire' ? 'fire' : 'btn', el: b, act: b.dataset.b, lx: t.clientX, ly: t.clientY }; touchPress(b.dataset.b, b, true); continue; }
      if (t.clientX < innerWidth * 0.42 && joyId === null) {
        joyId = t.identifier; joyX = t.clientX; joyY = t.clientY;
        const j = $('tjoy'); j.style.left = joyX + 'px'; j.style.top = joyY + 'px'; j.classList.remove('hidden');
        $('tknob').style.transform = 'translate(-50%,-50%)';
        tState[t.identifier] = { type: 'joy' };
      } else tState[t.identifier] = { type: 'look', lx: t.clientX, ly: t.clientY };
    }
  }, { passive: false });
  el.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const o = tState[t.identifier]; if (!o) continue;
      if (o.type === 'joy') {
        const r = JOY_R();
        let dx = t.clientX - joyX, dy = t.clientY - joyY;
        const d = Math.hypot(dx, dy);
        if (d > r * 1.6) { joyX += dx / d * (d - r * 1.6); joyY += dy / d * (d - r * 1.6); const j = $('tjoy'); j.style.left = joyX + 'px'; j.style.top = joyY + 'px'; dx = t.clientX - joyX; dy = t.clientY - joyY; }
        const k = Math.min(1, Math.hypot(dx, dy) / r), a = Math.atan2(dy, dx);
        const dead = k < 0.12 ? 0 : (k - 0.12) / 0.88;
        TOUCH.mx = Math.cos(a) * dead; TOUCH.mz = Math.sin(a) * dead;
        TOUCH.sprint = Math.hypot(dx, dy) > r * 1.25 && TOUCH.mz < -0.6;
        $('tknob').style.transform = `translate(calc(-50% + ${Math.cos(a) * k * r}px), calc(-50% + ${Math.sin(a) * k * r}px))`;
        $('tjoy').classList.toggle('sprint', TOUCH.sprint);
      } else if (o.type === 'look' || o.type === 'fire') {
        touchLook(t.clientX - o.lx, t.clientY - o.ly); o.lx = t.clientX; o.ly = t.clientY;
      }
    }
  }, { passive: false });
  const end = (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const o = tState[t.identifier]; if (!o) continue;
      if (o.type === 'joy') { joyId = null; TOUCH.mx = TOUCH.mz = 0; TOUCH.sprint = false; $('tjoy').classList.add('hidden'); }
      else if (o.type === 'fire' || o.type === 'btn') touchPress(o.act, o.el, false);
      delete tState[t.identifier];
    }
  };
  el.addEventListener('touchend', end, { passive: false });
  el.addEventListener('touchcancel', end, { passive: false });
  // výběr zbraně ťuknutím na slot
  document.querySelectorAll('#slots div').forEach((d) => d.addEventListener('click', () => switchWeapon(+d.dataset.i)));
}
/* pomoc s mířením – jemné přitažení k ufounovi poblíž zaměřovače */
function aimAssist(dt) {
  if (!settings.assist) return;
  let best = null, bestA = P.ads > 0.5 ? 0.16 : 0.11, bdy = 0, bdp = 0;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  for (const e of enemies) {
    if (e.dead || e.spawnT > 0 || !e.hasLos) continue;
    const dx = e.g.position.x - cx, dz = e.g.position.z - cz, dy = e.g.position.y + e.T.h * 0.55 * e.T.scale - cy;
    const hd = Math.hypot(dx, dz); if (hd > 75) continue;
    let da = Math.atan2(-dx, -dz) - P.yaw; da = ((da + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const dp = Math.atan2(dy, hd) - P.pitch;
    const a = Math.hypot(da, dp);
    if (a < bestA) { bestA = a; best = e; bdy = da; bdp = dp; }
  }
  if (best) { const k = Math.min(1, dt * (P.ads > 0.5 ? 6 : 3.5)) * 0.55; P.yaw += bdy * k; P.pitch += bdp * k; }
}
/* tlačítko Zpět na Androidu, přechod aplikace do pozadí */
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.state === 'playing') { if (TOUCH.on) touchPause(); else document.exitPointerLock(); }
});
if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
  const App = window.Capacitor.Plugins.App;
  App.addListener('backButton', () => {
    if (G.state === 'playing') touchPause();
    else if (G.state === 'paused') touchResume();
    else if (G.state === 'upgrade') { /* nutno vybrat */ }
    else if (G.state === 'dead') $('btnMenu').click();
    else if(!$('mp').classList.contains('hidden')) $(isMP()?'lobLeave':'mpBack').click();
    else if($('rootMenu').classList.contains('hidden')) menuPage('rootMenu');
    else App.exitApp();
  });
}
