import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/* =====================================================================
   MUJDOOM: INVAZE — FPS v prohlížeči (Three.js)
   ===================================================================== */

const $ = (id) => document.getElementById(id);
const R = Math.random;
const rand = (a, b) => a + R() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(R() * arr.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const V3 = THREE.Vector3;
const tmpA = new V3(), tmpB = new V3(), tmpC = new V3(), tmpD = new V3();
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let srnd = mulberry32(20261212);
const sr = (a, b) => a + srnd() * (b - a);

/* ---------------- dotykové zařízení ---------------- */
const IS_TOUCH = /[?&]touch=1/.test(location.search) || (matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
const TOUCH = { on: IS_TOUCH, mx: 0, mz: 0, sprint: false, crouch: false };
if (IS_TOUCH) document.documentElement.classList.add('touch');

/* ---------------- multiplayer – stav (logika v p8_net.js) ---------------- */
const VERSION = '3.2.0';
const NET = {
  mode: 'sp', ws: null, id: 0, name: 'Hráč', gm: 'dm', map: 'base', limit: 20, players: new Map(), inMatch: false,
  sendT: 0, snapT: 0, boardT: 0, infoT: 0, eidN: 1, pidN: 1, hosts: [], ips: [], port: 27777,
  board: [], teamScore: [0, 0], matchT: 0, timeLimit: 600, spawns: null, pickT: 0, upPending: null, upT: 0, wv: null, air: null, ended: false, lastSh: 0,
};
const isMP = () => NET.mode !== 'sp', isHost = () => NET.mode === 'host', isClient = () => NET.mode === 'client';
try { NET.name = localStorage.getItem('mujdoom_name') || 'Hráč' + Math.floor(R() * 90 + 10); } catch (e) { NET.name = 'Hráč'; }
const r2 = (v) => Math.round(v * 100) / 100;

/* ---------------- nastavení ---------------- */
const settings = { sens: 1, quality: IS_TOUCH ? 'low' : 'high', volume: 0.7, voice: 0.9, music: true, difficulty: 'normal', assist: true, map: 'park', botDiff: 'normal', skin: 'std' };
try {
  const s = JSON.parse(localStorage.getItem('mujdoom_settings') || '{}');
  Object.assign(settings, s);
} catch (e) { /* bez úložiště */ }
/* ---------------- obtížnost ----------------
   dmg = poškození hráči, hp = životy ufounů, inacc = nepřesnost, pause = prodleva mezi dávkami,
   proj = rychlost střel, count/alive = počet ufounů ve vlně / naráz, regen = strop regenerace, score = násobič bodů */
const DIFFS = {
  recruit: { name: 'REKRUT', dmg: 0.35, hp: 0.6, inacc: 1.9, pause: 1.7, proj: 0.7, count: 0.6, alive: 0.6, regen: 100, regenRate: 12, grenades: 4, score: 0.5, desc: 'na pohodu – ufouni málo zraňují, zdraví se doplní celé' },
  easy:    { name: 'LEHKÁ',  dmg: 0.6,  hp: 0.8, inacc: 1.4, pause: 1.3, proj: 0.85, count: 0.8, alive: 0.8, regen: 80, regenRate: 8, grenades: 3, score: 0.75, desc: 'méně ufounů, horší mušku, pomalejší střely' },
  normal:  { name: 'NORMÁLNÍ', dmg: 1, hp: 1, inacc: 1, pause: 1, proj: 1, count: 1, alive: 1, regen: 60, regenRate: 5, grenades: 2, score: 1, desc: 'vyvážená výzva' },
  hard:    { name: 'TĚŽKÁ',  dmg: 1.35, hp: 1.25, inacc: 0.8, pause: 0.85, proj: 1.12, count: 1.2, alive: 1.2, regen: 40, regenRate: 4, grenades: 2, score: 1.5, desc: 'víc ufounů, přesnější a odolnější' },
};
const DIFF_ORDER = ['recruit', 'easy', 'normal', 'hard'];
const coopDiff=()=>DIFFS[settings.coopDifficulty]?settings.coopDifficulty:'normal';
const D = () => DIFFS[NET.inMatch&&NET.gm==='coop'?(isClient()?NET.diff:coopDiff()):settings.difficulty] || DIFFS.normal;
function saveSettings() { try { localStorage.setItem('mujdoom_settings', JSON.stringify(settings)); } catch (e) { /* nic */ } }

/* ---------------- terén ---------------- */
let BOUND = 185;
let curH = Hpark, TGRID = null; // TGRID = [velikost, počet dílků] terénu aktuální mapy
/* výška terénu přesně podle vykreslené sítě (trojúhelníky jako v PlaneGeometry),
   aby postavy a předměty nezapadaly do strmých svahů a skal mezi vrcholy sítě */
function H(x, z) {
  if (!TGRID) return curH(x, z);
  const [S, n] = TGRID, cs = S / n, h0 = -S / 2;
  let fx = (x - h0) / cs, fz = (z - h0) / cs;
  if (fx < 0 || fz < 0 || fx >= n || fz >= n) return curH(x, z);
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
  const x0 = h0 + ix * cs, z0 = h0 + iz * cs, x1 = x0 + cs, z1 = z0 + cs;
  if (u + v <= 1) { const a = curH(x0, z0); return a + (curH(x1, z0) - a) * u + (curH(x0, z1) - a) * v; }
  const c = curH(x1, z1); return c + (curH(x0, z1) - c) * (1 - u) + (curH(x1, z0) - c) * (1 - v);
}
function Hpark(x, z) {
  return Math.sin(x * 0.028) * Math.cos(z * 0.031) * 2.6
    + Math.sin(x * 0.083 + 1.3) * 0.55
    + Math.cos(z * 0.071 + 0.4) * 0.6
    + Math.sin((x + z) * 0.15) * 0.18;
}

/* =====================================================================
   AUDIO — vše syntetizované
   ===================================================================== */
const SFX = (() => {
  let ctx = null, master, sfx, music, noiseBuf, nextNote = 0, step = 0, musicLevel = 0;
  let verb, verbG, echo, echoFb, echoLp, echoG, send, envId = 'park';
  const reflections = [];
  let windFilter, windGain, nextAmbient = 0, appliedEnv;
  const forward = new V3(), up = new V3();
  const weather = {
    mall: { cutoff: 280, volume: .012, echoHz: 2850 },
    zahrada: { cutoff: 420, volume: 0.034, echoHz: 1500 },
    park:   { cutoff: 310, volume: 0.036, echoHz: 1250 },
    desert: { cutoff: 820, volume: 0.065, echoHz: 2300 },
    base:   { cutoff: 460, volume: 0.052, echoHz: 1550 },
  };
  const ENV = { // délka dozvuku, hlasitost dozvuku, zpoždění ozvěny, zpětná vazba ozvěny, hlasitost ozvěny
    mall: [1.65,.27,.135,.21,.14],
    zahrada: [1.0, 0.18, 0.36, 0.16, 0.08], // louka s lesem v dálce
    park: [1.3, 0.22, 0.42, 0.18, 0.10],     // otevřený park v noci – měkký dozvuk
    desert: [1.0, 0.32, 0.16, 0.28, 0.16],   // ulice mezi domy – krátké odrazy
    base: [2.4, 0.3, 0.55, 0.38, 0.22],      // kaňon – dlouhá ozvěna od skal
  };
  function setEnv(id) {
    envId = Object.hasOwn(ENV, id) ? id : 'park';
    if (!ctx || envId === appliedEnv) return;
    appliedEnv = envId;
    const profile = weather[envId];
    windFilter.frequency.setTargetAtTime(profile.cutoff, ctx.currentTime, 0.4);
    windGain.gain.setTargetAtTime(profile.volume, ctx.currentTime, 0.5);
    echoLp.frequency.setTargetAtTime(profile.echoHz, ctx.currentTime, 0.12);
    nextAmbient = ctx.currentTime + 1;
    // První odrazy přicházejí z obou stran před hlavní ozvěnou.
    const spacing = { mall: .043, zahrada: 0.07, park: 0.075, desert: 0.036, base: 0.115 }[envId];
    reflections.forEach(({ delay, gain }, i) => {
      delay.delayTime.value = spacing * (i ? 1.37 : 1);
      gain.gain.value = (i ? 0.42 : 0.6) * ENV[envId][4];
    });
    const [len, vg, ed, fb, eg] = ENV[envId];
    const n = Math.floor(ctx.sampleRate * len), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 80 ? i / 80 : 1); }
    verb.buffer = ir; verbG.gain.value = vg; echo.delayTime.value = ed; echoFb.gain.value = fb; echoG.gain.value = eg;
  }
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = settings.volume;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.connect(master);
    // dozvuk (konvoluce) + ozvěna od skal/budov – sdílená sběrnice pro výstřely a výbuchy
    verb = ctx.createConvolver(); verbG = ctx.createGain(); verbG.gain.value = 0.35; verb.connect(verbG); verbG.connect(master);
    echo = ctx.createDelay(1.5); echoFb = ctx.createGain(); echoLp = ctx.createBiquadFilter(); echoLp.type = 'lowpass'; echoLp.frequency.value = 1400;
    echoG = ctx.createGain(); echoG.gain.value = 0;
    echo.connect(echoLp); echoLp.connect(echoFb); echoFb.connect(echo); echoLp.connect(echoG); echoG.connect(master);
    send = ctx.createGain(); send.connect(verb); send.connect(echo);
    if (ctx.createStereoPanner) for (const side of [-1, 1]) {
      const delay = ctx.createDelay(0.25), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      pan.pan.value = side * 0.65;
      send.connect(delay); delay.connect(gain); gain.connect(pan); pan.connect(master);
      reflections.push({ delay, gain });
    }
    music = ctx.createGain(); music.gain.value = 0; music.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    // vítr
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 310;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(windFilter); windFilter.connect(windGain); windGain.connect(sfx); src.start();
    const gust = ctx.createOscillator(), depth = ctx.createGain();
    gust.frequency.value = 0.095; depth.gain.value = 110;
    gust.connect(depth); depth.connect(windFilter.frequency); gust.start();
    setEnv(envId);
    // hukot mateřské lodi
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160;
    const hg = ctx.createGain(); hg.gain.value = 0.035;
    for (const fr of [41, 41.6, 82.3]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(hf); o.start(); }
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.15; const lg = ctx.createGain(); lg.gain.value = 60;
    lfo.connect(lg); lg.connect(hf.frequency); lfo.start();
    hf.connect(hg); hg.connect(sfx);
    loadRadio();
    loadRecordings();
    nextNote = ctx.currentTime + 0.1;
  }
  const now = () => (ctx ? ctx.currentTime : 0);
  // Jeden prostorový uzel pro všechny vrstvy stejné události.
  function spatial(position, blocked = false) {
    if (!ctx) return 0;
    const distance = position.distanceTo(camera.position);
    if (!ctx.createPanner || !ctx.listener || !('positionX' in ctx.listener)) {
      return -Math.sin(relAngle(position.x, position.z)) * 0.8;
    }
    const panner = ctx.createPanner();
    if (!panner.positionX) return -Math.sin(relAngle(position.x, position.z)) * 0.8;
    panner.panningModel = HIGH() ? 'HRTF' : 'equalpower';
    panner.rolloffFactor = 0; // hlasitost podle vzdálenosti už počítá volající
    panner.positionX.value = position.x;
    panner.positionY.value = position.y;
    panner.positionZ.value = position.z;
    panner.connect(sfx);
    if (!blocked && distance < 8) return panner;
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = blocked ? 780 : Math.max(1300, 17000 / (1 + distance * 0.095));
    air.connect(panner);
    return air;
  }
  function updateListener() {
    const l = ctx.listener;
    if (!l || !l.positionX) return;
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    l.positionX.value = camera.position.x; l.positionY.value = camera.position.y; l.positionZ.value = camera.position.z;
    l.forwardX.value = forward.x; l.forwardY.value = forward.y; l.forwardZ.value = forward.z;
    l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z;
  }
  function out(vol, pan, dest, wet = 0) {
    const g = ctx.createGain(); g.gain.value = vol;
    if (pan && typeof pan === 'object') g.connect(pan);
    else if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(dest || sfx); }
    else g.connect(dest || sfx);
    if (wet > 0 && send) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(send); }
    return g;
  }
  function noise(dur, freq, vol, o = {}) {
    if (!ctx) return;
    const t = o.at || now() + (o.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = o.rate || rand(0.9, 1.1);
    const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = o.q || 0.7;
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + (o.attack || 0.003)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(out(vol, o.pan, o.dest, o.wet));
    src.loop = true; src.start(t, R()); src.stop(t + dur + 0.05);
  }
  function tone(f1, f2, dur, vol, o = {}) {
    if (!ctx) return;
    const t = o.at || now() + (o.delay || 0);
    const osc = ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f1, t); osc.frequency.exponentialRampToValueAtTime(Math.max(f2, 1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let node = osc;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); node = f; }
    node.connect(g); g.connect(out(1, o.pan, o.dest, o.wet)); osc.start(t); osc.stop(t + dur + 0.05);
  }
  // Okamžik došlapu určuje pohyb, charakter zvuku materiál přímo pod nohou.
  let footSide = 1, nextVoices = 0, voices = 0, duckUntil = 0;
  const probe = new V3();
  function footfall(surface, v, pan, pitch = 1) {
    if (surface === "cloth") { noise(0.12,560,v*0.65,{pan,f2:220}); tone(100,50,0.08,v*0.22,{pan}); return; }
    const k = pitch * rand(0.94,1.06);
    tone(116*k,48*k,0.095,v*0.48,{pan});
    noise(0.085,480*k,v*0.95,{pan,f2:160});
    if (surface === 'metal') {
      tone(810*k,580*k,0.14,v*0.21,{pan,wet:0.19,type:'triangle'});
      noise(0.06,3900*k,v*0.45,{pan,type:'bandpass',delay:0.016});
    } else if (surface === 'wood') {
      tone(265*k,145*k,0.12,v*0.42,{pan,type:'triangle',delay:0.012,wet:0.1});
    } else if (surface === 'concrete') {
      noise(0.052,2450*k,v*0.64,{pan,f2:750,wet:0.13});
      noise(0.048,1400*k,v*0.32,{pan,delay:0.047});
    } else {
      const sand = surface === 'sand';
      noise(sand ? 0.18 : 0.12,(sand ? 1700 : 3300)*k,v*0.47,
        {pan,type:'bandpass',attack:0.018,f2:sand ? 420 : 1160,delay:0.012});
    }
  }
  function nearbyStep(pos, heavy=false, quiet=false) {
    if (!ctx) return;
    const d = pos.distanceTo(camera.position), range = heavy ? 23 : quiet ? 6 : 15;
    if (d>=range) return;
    const t = now();
    if (t>=nextVoices) { voices=0; nextVoices=t+0.12; }
    if (voices>=5) return;
    voices++;
    let blocked = false;
    const n = Math.ceil(d/0.4);
    for(let i=1;i<n;i++) {
      probe.lerpVectors(camera.position,pos,i/n);
      probe.y += 0.65*i/n;
      if (pointInSolid(probe)) { blocked=true; break; }
    }
    const gain = (heavy ? 0.82 : quiet ? 0.15 : 0.49) * (1-d/range) * (blocked ? 0.31 : 1);
    footfall(stepSurface(pos),gain,spatial(pos,blocked),heavy ? 0.66 : 1);
    if (!blocked && d<8) duckUntil = t+0.18;
  }
  // Krátké tlakové impulzy a nezávislé odrazy, bez smyčky při dávce.
  const reports = new Map(), radioBuffers = new Map(), radioTimes = new Map();
  let speaking = null, radioGain, voicePriority = 0, speechEnd = 0;
  function loadRadio() {
    radioGain = ctx.createGain();
    radioGain.gain.value = settings.voice ?? 0.9;
    radioGain.connect(master);
    for (const [key,encoded] of Object.entries(window.MUJ_RADIO || {})) {
      const raw = atob(encoded), buf = ctx.createBuffer(1,raw.length,22050);
      const samples = buf.getChannelData(0);
      let dc = 0, peak = 0;
      for (let i=0;i<raw.length;i++) {
        const v = (raw.charCodeAt(i)-128)/128;
        dc += (v-dc)*0.024;
        samples[i] = (v-dc)*Math.min(1,i/80,(raw.length-i)/150);
        peak = Math.max(peak,Math.abs(samples[i]));
      }
      const gain=Math.min(2,0.94/Math.max(peak,0.01));
      for(let i=0;i<samples.length;i++) samples[i]*=gain;
      radioBuffers.set(key,buf);
    }
  }
  function radio(key,priority=1,cooldown=5) {
    const buffer=radioBuffers.get(key), t=now();
    if (!buffer || !radioGain.gain.value || t<(radioTimes.get(key)??-1)) return false;
    if (t<speechEnd && priority<=voicePriority) return false;
    if (speaking) { speaking.onended=null; speaking.stop(); }
    const source=ctx.createBufferSource();
    source.buffer=buffer;
    source.connect(radioGain);
    source.onended=()=>{ if (speaking===source) speaking=null; source.disconnect(); };
    speaking=source; voicePriority=priority;
    speechEnd=t+buffer.duration+0.12;
    radioTimes.set(key,t+cooldown);
    source.start(t);
    return true;
  }
  // Rozbalit jednou při startu zvuku i v offline režimu bez načítání přes síť.
  const recordings = new Map();
  function loadRecordings() {
    for (const [kind,[rate,...clips]] of Object.entries(window.MUJ_WEAPONS || {})) {
      const buffers = clips.map(clip=>{
        const raw = atob(clip);
        const buffer = ctx.createBuffer(1,raw.length/2,rate);
        const data = buffer.getChannelData(0);
        for (let i=0;i<data.length;i++) {
          const word = raw.charCodeAt(2*i) | (raw.charCodeAt(2*i+1)<<8);
          data[i] = ((word<<16)>>16)/32768;
        }
        return buffer;
      });
      if (buffers.length) recordings.set(kind,{buffers,index:0});
    }
  }
  function playRecording(kind,vol,pan) {
    const bank = recordings.get(kind);
    if (!bank) return false;
    const source = ctx.createBufferSource();
    source.buffer = bank.buffers[bank.index];
    bank.index = (bank.index+1)%bank.buffers.length;
    const filter = ctx.createBiquadFilter();
    filter.type='lowpass';
    filter.frequency.value=Math.min(ctx.sampleRate*0.47,18000/(1+clamp(1-vol,0,1)*7));
    filter.Q.value=0.5;
    const gain=kind==='rifle' ? 0.96 : kind==='shotgun' ? 1.16 : 1.08;
    source.connect(filter);
    filter.connect(out(vol*gain,pan,null,kind==='rifle' ? 0.32 : 0.12));
    source.start(now());
    return true;
  }
  const profiles = {
    pistol: [0.42, 0.0024, 192, 0.034, 0.085],
    rifle: [0.55, 0.0016, 148, 0.048, 0.105],
    shotgun: [0.88, 0.0038, 102, 0.088, 0.17],
    blast: [2.4, 0.009, 71, 0.22, 0.46]
  };
  function makeReport(kind) {
    const [duration,shock,freq,body,tail]=profiles[kind];
    const rate=ctx.sampleRate, buffer=ctx.createBuffer(1,Math.ceil(rate*duration),rate);
    const data=buffer.getChannelData(0);
    let low=0, mid=0, phase=0;
    for(let i=0;i<data.length;i++) {
      const t=i/rate, u=t/shock, white=R()*2-1;
      low+=(white-low)*Math.min(1,2*Math.PI*freq/rate);
      mid+=(white-mid)*Math.min(1,2*Math.PI*1800/rate);
      phase+=2*Math.PI*freq*(0.57+0.8*Math.exp(-t/0.022))/rate;
      const front=(1-u)*Math.exp(-u*1.65);
      const crack=(white-mid)*Math.exp(-t/(shock*2.7));
      const punch=(0.38*Math.sin(phase)+1.4*mid)*Math.exp(-t/body);
      const rumble=(low*3.1+mid*0.32)*Math.exp(-t/tail);
      data[i]=Math.tanh(front*2.4+crack+punch+rumble)*Math.min(1,i/5,(data.length-i)/120);
    }
    return buffer;
  }
  function report(kind,vol,pan) {
    if (!ctx) return;
    const variant=kind+Math.floor(R()*3);
    if (!reports.has(variant)) reports.set(variant,makeReport(kind));
    const buffer=reports.get(variant), blast=kind==='blast', t=now();
    const rate=rand(0.955,1.05), far=clamp(1-vol,0,1);
    const gap=envId==='base' ? 0.102 : envId==='desert' ? 0.032 : 0.066;
    const play=(delay,gain,hz,wet)=>{
      const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
      src.buffer=buffer; src.playbackRate.value=rate;
      filter.type='lowpass'; filter.frequency.value=hz; filter.Q.value=0.45;
      src.connect(filter);filter.connect(out(gain*vol,pan,null,wet));src.start(t+delay);
    };
    play(0,blast ? 1.15 : kind==='pistol'?0.79:0.94,14500/(1+far*8),blast?0.48:0.27);
    if(vol>0.28) play(gap*rand(0.9,1.1),0.23,1850,0.16);
    if(blast || kind==='shotgun') play(gap*2.4,0.14,960,0.18);
  }
  // hudba – jednoduchý temný synth loop
  const BASS = [55, 0, 55, 0, 65.4, 0, 55, 0, 49, 0, 49, 0, 43.65, 0, 49, 58.3];
  const ARP = [440, 523, 659, 523, 392, 494, 587, 494, 349, 440, 523, 440, 330, 392, 494, 392];
  function updateAmbience() {
    if (now() < nextAmbient) return;
    nextAmbient = now() + rand(4, 9);
    const pan = rand(-0.85, 0.85);
    if (envId === 'park') {
      const pitch = rand(3550, 4050);
      for (let i = 0; i < 3; i++) tone(pitch, pitch * 1.05, 0.065, 0.012, { pan, delay: i * 0.11, attack: 0.016 });
    } else if (envId === 'desert') {
      noise(2.4, 850, 0.085, { type: 'bandpass', f2: 340, attack: 0.8, pan });
    } else {
      noise(1.8, 165, 0.1, { type: 'bandpass', q: 3, f2: 90, attack: 0.45, pan, wet: 0.3 });
    }
  }
  function updateMusic(level) {
    if (!ctx) return;
    updateListener();
    updateAmbience();
    const duck = now() < duckUntil || now() < speechEnd;
    musicLevel += (level * (duck ? 0.55 : 1) - musicLevel) * (duck ? 0.24 : 0.035);
    music.gain.value = settings.music ? musicLevel : 0;
    const spb = 60 / 112 / 4;
    // Po návratu ze skryté karty nedohánět všechny zmeškané takty.
    if (nextNote < ctx.currentTime - spb) nextNote = ctx.currentTime;
    while (nextNote < ctx.currentTime + 0.15) {
      const t = nextNote, s = step % 16, bar = Math.floor(step / 16) % 4;
      const tr = bar === 3 ? 1.122 : 1;
      if (BASS[s]) tone(BASS[s] * tr, BASS[s] * tr, spb * 1.8, 0.5, { type: 'sawtooth', lp: 420, at: t, dest: music });
      if (s % 8 === 0) tone(130, 38, 0.28, 0.9, { at: t, dest: music });
      if (s % 8 === 4) noise(0.15, 1800, 0.35, { at: t, dest: music, type: 'bandpass' });
      if (s % 2 === 1) noise(0.04, 7000, 0.12, { at: t, dest: music, type: 'highpass' });
      if (musicLevel > 0.2 && step % 2 === 0) tone(ARP[s] * tr * 0.5, ARP[s] * tr * 0.5, spb * 1.5, 0.08, { type: 'square', lp: 1600, at: t, dest: music });
      nextNote += spb; step++;
    }
  }
  return {
    init, updateMusic, spatial,
    setVolume(v) { if (master) master.gain.value = v; },
    shot(kind, vol = 1, pan = 0) {
      // vrstvy: prásknutí (crack) + úder (body) + sub + mechanika + dozvuk; vzdálené výstřely tlumené
      const far = clamp(1 - vol, 0, 1), lp = 1 - far * 0.75, v = (a, b) => rand(a, b), wet = 0.55 + far * 0.6;
      if (kind === 'pistol' || kind === 'rifle' || kind === 'shotgun') {
        if (!playRecording(kind,vol,pan)) report(kind,vol,pan);
        if (vol>0.65) {
          const delay = kind==='rifle' ? 0.022 : 0.047;
          noise(0.027,4100,0.24*vol,{pan,type:'bandpass',delay,q:2});
          noise(0.044,1450,0.19*vol,{pan,delay:delay+0.019});
        }
      } else if (kind === 'plasma') {
        tone(1700 * v(0.95, 1.05), 200, 0.16, 0.34 * vol, { type: 'square', lp: 3200 * lp, pan, wet });
        tone(820, 110, 0.24, 0.38 * vol, { type: 'sawtooth', lp: 1500 * lp, pan, wet });
        tone(2600, 5200, 0.07, 0.12 * vol, { type: 'triangle', pan });
        tone(70, 40, 0.18, 0.5 * vol, { pan });
        noise(0.09, 4200, 0.25 * vol, { type: 'highpass', pan });
      } else if (kind === 'rocket') {
        noise(0.06, 3000 * lp, 0.7 * vol, { type: 'highpass', pan, wet });
        noise(0.9, 1100 * lp, 1.0 * vol, { pan, f2: 260, wet, attack: 0.02 });
        tone(85, 35, 0.45, 0.7 * vol, { pan });
        noise(1.3, 2400, 0.22 * vol, { type: 'bandpass', q: 1.5, pan, f2: 700, delay: 0.05 });     // sykot motoru
      }
      // nábojnice dopadající na zem (jen vlastní střelba)
      if (vol > 0.95 && (kind === 'pistol' || kind === 'rifle') && R() < 0.75) { const d = v(0.35, 0.6); tone(v(3000, 4200), v(2600, 3600), 0.05, 0.05, { type: 'triangle', delay: d }); if (R() < 0.6) tone(v(3200, 4400), v(2800, 3800), 0.04, 0.03, { type: 'triangle', delay: d + v(0.06, 0.12) }); }
      if (vol > 0.95 && kind === 'shotgun') noise(0.05, 900, 0.12, { type: 'bandpass', q: 2, delay: v(0.6, 0.8) });
    },
    alienShot(vol, pan, big) {
      if (big) { tone(400, 60, 0.45, 0.6 * vol, { type: 'sawtooth', lp: 900, pan, wet: 0.45 }); noise(0.35, 600, 0.5 * vol, { pan }); }
      else { tone(1800, 300, 0.16, 0.35 * vol, { type: 'square', lp: 2500, pan, wet: 0.3 }); tone(900, 150, 0.2, 0.25 * vol, { type: 'triangle', pan }); }
    },
    screech(vol, pan, pitch = 1) {
      tone(900 * pitch, 300 * pitch, 0.35, 0.22 * vol, { type: 'sawtooth', lp: 2200, pan });
      tone(1250 * pitch, 500 * pitch, 0.3, 0.12 * vol, { type: 'square', lp: 1800, pan, delay: 0.03 });
    },
    alienDie(vol, pan, pitch = 1) { tone(700 * pitch, 80 * pitch, 0.6, 0.3 * vol, { type: 'sawtooth', lp: 1500, pan }); noise(0.3, 900, 0.3 * vol, { pan }); },
    explosion(vol = 1, pan = 0, grenade = false) {
      if (grenade && playRecording('grenade',vol,pan)) return;
      report('blast',vol,pan);
      noise(1.75,650,0.82*vol,{pan,f2:90,wet:0.34,delay:0.055});
      if (vol>0.45) for (let i=0;i<5;i++) {
        noise(rand(0.026,0.09),rand(900,4800),rand(0.08,0.24)*vol,
          {pan,type:'bandpass',q:1.6,delay:rand(0.13,0.76)});
      }
    },
    whiz(pan) { noise(0.14, 4500, 0.35, { pan, type: 'bandpass', q: 3 }); },
    plasmaImpact(vol = 1, pan = 0) { noise(0.2, 2500, 0.4 * vol, { pan, f2: 400 }); tone(600, 100, 0.15, 0.2 * vol, { pan, type: 'triangle' }); },
    empty() { noise(0.018, 3400, 0.5, { type: 'bandpass', q: 6 }); tone(1900, 1500, 0.03, 0.08, { type: 'square', lp: 3000 }); },
    reload(t, kind = 'rifle') {
      const clk = (d, f = 2200, vv = 0.5) => { noise(0.03, f, vv, { type: 'bandpass', q: 5, delay: d }); tone(f * 0.4, f * 0.3, 0.03, vv * 0.25, { type: 'square', lp: 2500, delay: d }); };
      if (kind === 'shotgun') {
        noise(0.06, 900, 0.45, { type: 'bandpass', q: 2 });
        clk(0.03, 1800, 0.3);
      } else if (kind === 'plasma') { tone(300, 1400, t * 0.6, 0.12, { type: 'sawtooth', lp: 1800, delay: 0.1 }); clk(t * 0.8, 2600, 0.5); tone(1200, 2400, 0.12, 0.15, { type: 'triangle', delay: t * 0.85 }); }
      else if (kind === 'rocket') { noise(0.2, 600, 0.4, { delay: 0.1 }); noise(0.25, 1100, 0.35, { type: 'bandpass', delay: t * 0.55 }); clk(t * 0.85, 1500, 0.6); }
      else { // pistole / puška: zásobník ven, dovnitř, závěr
        noise(0.05, 1400, 0.45, { type: 'bandpass', q: 3, delay: 0.1 }); tone(220, 160, 0.05, 0.2, { delay: 0.1 });
        clk(t * 0.5, 2000, 0.55); noise(0.04, 700, 0.35, { delay: t * 0.5 });
        clk(t * 0.85, 2800, 0.65); noise(0.03, 5000, 0.3, { type: 'highpass', delay: t * 0.86 });
      }
    },
    pump() { noise(0.07, 1100, 0.55, { type: 'bandpass', q: 2, delay: 0.12 }); tone(300, 200, 0.05, 0.15, { delay: 0.12 }); noise(0.06, 1900, 0.55, { type: 'bandpass', q: 3, delay: 0.3 }); tone(500, 380, 0.04, 0.15, { delay: 0.3 }); },
    setEnv,
    tap() { if (!ctx) return null; const d = ctx.createMediaStreamDestination(); master.connect(d); return d.stream; }, // pro nahrávání ukázek
    hit(head) { if (head) tone(1900, 2500, 0.1, 0.22, { type: 'triangle' }); else tone(1300, 1200, 0.05, 0.16, { type: 'square' }); },
    kill(head) { if (head) radio('enemydown',1,14); tone(700, 1400, 0.14, 0.2, { type: 'triangle' }); if (head) tone(1400, 2800, 0.18, 0.18, { type: 'triangle', delay: 0.05 }); },
    hurt() { radio('ct_imhit',1,21); noise(0.25, 500, 0.7); tone(95, 55, 0.2, 0.35); },
    nearbyStep, radio,
    setVoice(v) { if (radioGain) radioGain.gain.value=v; },
    step(v, surface = envId === 'park' ? 'grass' : 'sand') {
      footSide *= -1;
      footfall(surface,v,footSide*0.085);
    },
    jump() { noise(0.08, 400, 0.25); },
    land(surface='concrete') { footfall(surface,0.62,0,0.76); tone(80,40,0.14,0.28); },
    pickup() { tone(600, 1200, 0.12, 0.25, { type: 'triangle' }); tone(900, 1800, 0.12, 0.18, { type: 'triangle', delay: 0.08 }); },
    wave() { if (radio(['go','ct_enemys','letsgo'][Math.floor(R()*3)],2,1)) return; tone(110, 220, 1.2, 0.25, { type: 'sawtooth', lp: 900 }); tone(165, 330, 1.2, 0.18, { type: 'sawtooth', lp: 900, delay: 0.2 }); tone(220, 440, 1.0, 0.15, { type: 'sawtooth', lp: 1200, delay: 0.4 }); },
    swap() { noise(0.05, 1800, 0.35, { type: 'highpass' }); noise(0.05, 1200, 0.3, { type: 'highpass', delay: 0.15 }); },
    beam(vol, pan) { tone(150, 900, 1.3, 0.12 * vol, { type: 'sine', pan, attack: 0.3 }); tone(152, 905, 1.3, 0.08 * vol, { type: 'triangle', pan, attack: 0.3 }); },
    clink(pos,speed) {
      const v=clamp(speed/10,0.15,1)*clamp(1-pos.distanceTo(camera.position)/38,0,1);
      if (!v) return;
      const pan=spatial(pos);
      noise(0.055,1800,v*0.47,{pan,f2:420});
      tone(rand(850,1200),650,0.08,v*0.16,{pan,wet:0.18});
      noise(0.025,3600,v*0.22,{pan,delay:0.022,type:'bandpass'});
    },
    throwG() { radio('ct_fireinhole',4,1.8); noise(0.035,4700,0.28,{type:'highpass'}); tone(2900,2200,0.07,0.09,{delay:0.024}); noise(0.03, 3000, 0.25, { type: 'bandpass', q: 4, delay: 0.05 }); noise(0.18, 900, 0.3, { type: 'bandpass', delay: 0.1 }); },
    melee() { noise(0.12, 700, 0.45, { type: 'bandpass' }); },
    meleeHit() { tone(160, 60, 0.12, 0.5); noise(0.1, 1500, 0.5); },
    flashlight() { noise(0.02, 3000, 0.3, { type: 'highpass' }); },
    upgrade() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.25, 0.18, { type: 'triangle', delay: i * 0.07 })); },
    streak() { tone(440, 880, 0.3, 0.2, { type: 'square', lp: 2500 }); tone(660, 1320, 0.3, 0.15, { type: 'square', lp: 2500, delay: 0.08 }); },
    siren() { tone(420, 880, 0.5, 0.18, { type: 'sawtooth', lp: 2200 }); tone(880, 420, 0.5, 0.18, { type: 'sawtooth', lp: 2200, delay: 0.5 }); },
    jet() { noise(3.5, 300, 0.9, { f2: 2500, attack: 1.2 }); noise(3.5, 1500, 0.4, { f2: 300, attack: 1.5, delay: 0.5 }); },
    heartbeat() { tone(70, 40, 0.12, 0.4); tone(65, 40, 0.12, 0.3, { delay: 0.18 }); },
    bossRoar() { tone(120, 40, 1.8, 0.7, { type: 'sawtooth', lp: 600 }); tone(180, 60, 1.6, 0.4, { type: 'sawtooth', lp: 900, delay: 0.1 }); noise(1.5, 500, 0.5); },
  };
})();

/* =====================================================================
   RENDERER
   ===================================================================== */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const QUALITY = { low: { label: 'NÍZKÁ', ratio: 0.85, effects: false }, medium: { label: 'STŘEDNÍ', ratio: 1, effects: false }, high: { label: 'VYSOKÁ', ratio: 1.5, effects: true }, ultra: { label: 'ULTRA', ratio: 2, effects: true } };
const QUALITY_ORDER = Object.keys(QUALITY);
const qualityProfile = () => QUALITY[settings.quality] || QUALITY.high;
const HIGH = () => qualityProfile().effects;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityProfile().ratio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = HIGH();
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.domElement.className = 'game';
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1d1834, 0.0075);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 1500);
camera.rotation.order = 'YXZ';
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.75, 0.55, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// zbraň v ruce – vlastní scéna
const weaponScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.01, 10);
weaponScene.add(new THREE.HemisphereLight(0xb8c4ff, 0x302838, 1.1));
const vmSun = new THREE.DirectionalLight(0xc8d4ff, 1.6); vmSun.position.set(1, 2, 1.5); weaponScene.add(vmSun);
const vmLight = new THREE.PointLight(0xffb84d, 0, 2, 2); vmLight.position.set(0.1, -0.05, -0.7); weaponScene.add(vmLight);
const vmFlashlight = new THREE.PointLight(0xfff4e0, 0, 1.2, 2); vmFlashlight.position.set(0.15, 0.05, -0.1); weaponScene.add(vmFlashlight);

/* ---------------- světla ---------------- */
const hemi = new THREE.HemisphereLight(0x8a8fd8, 0x3a3a2a, 1.25); scene.add(hemi);
const moon = new THREE.DirectionalLight(0xc0ccff, 2.3);
moon.castShadow = true;
moon.shadow.mapSize.set(settings.quality === 'ultra' ? 4096 : 2048, settings.quality === 'ultra' ? 4096 : 2048);
moon.shadow.radius = 3;
Object.assign(moon.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.04;
scene.add(moon); scene.add(moon.target);

// Hloubka scény ukončí paprsek na první překážce. Stíny světla určují,
// které úseky mlhy jsou osvětlené. Zbraň a HUD se kreslí až po tomto průchodu.
for (const target of [composer.readBuffer, composer.writeBuffer]) {
  target.depthTexture = new THREE.DepthTexture(target.width, target.height);
}
const mistProfiles = {
  mall: { tint:0xaedaff, density:0.001, height:12, wind:0, light:0.45 },
  zahrada: { tint: 0xdfeaf2, density: 0.0018, height: 6, wind: 0.7, light: 0.7 },
  park:   { tint: 0x829fc5, density: 0.006, height: 5, wind: 0.45, light: 0.48 },
  desert: { tint: 0xffdfad, density: 0.003, height: 8, wind: 2.2, light: 0.85 },
  base:   { tint: 0xe7a07a, density: 0.004, height: 11, wind: 0.8, light: 0.78 },
};
class MistPass extends ShaderPass {
  constructor() {
    super(new THREE.ShaderMaterial({
      name: 'GroundMist', depthTest: false, depthWrite: false,
      uniforms: {
        tDiffuse: { value: null }, sceneDepth: { value: null }, sunDepth: { value: null },
        invProjection: { value: camera.projectionMatrixInverse }, viewWorld: { value: camera.matrixWorld },
        sunMatrix: { value: moon.shadow.matrix }, sunDir: { value: new V3() },
        tint: { value: new THREE.Color() }, sunlight: { value: new THREE.Color() },
        density: { value: 0 }, layerHeight: { value: 0 }, drift: { value: 0 }, samples: { value: 6 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: `
        #include <packing>
        varying vec2 vUv;
        uniform sampler2D tDiffuse, sceneDepth, sunDepth;
        uniform mat4 invProjection, viewWorld, sunMatrix;
        uniform vec3 tint, sunlight, sunDir;
        uniform float density, layerHeight, drift;
        uniform int samples;
        void main() {
          vec4 sceneColor = texture2D(tDiffuse, vUv);
          // Jeden neplatný HDR vzorek se při rozostření rozšíří přes celou obrazovku.
          if (any(isnan(sceneColor)) || any(isinf(sceneColor))) sceneColor = vec4(0.0,0.0,0.0,1.0);
          sceneColor = clamp(sceneColor, 0.0, 32.0);
          float z = texture2D(sceneDepth, vUv).r;
          vec4 endView = invProjection * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
          vec3 ray = mat3(viewWorld) * (endView.xyz / endView.w);
          float reach = min(length(ray), 52.0);
          if (reach <= 2.0) { gl_FragColor = sceneColor; return; }
          vec3 dir = normalize(ray);
          float strideLen = (reach - 2.0) / float(samples);
          float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
          vec3 p = viewWorld[3].xyz + dir * (2.0 + jitter * strideLen);
          vec3 delta = dir * strideLen;
          vec3 uvz = (sunMatrix * vec4(p, 1.0)).xyz;
          vec3 sunStep = mat3(sunMatrix) * delta;
          float mass = 0.0, lit = 0.0;
          for (int i = 0; i < samples; i++) {
            float wave = sin((p.x - drift) * 0.31 + p.z * 0.14)
                       * sin(p.z * 0.39 - drift * 0.17);
            float air = (1.0 - smoothstep(0.0, layerHeight, p.y - wave)) * (0.78 + 0.22 * wave);
            float blocker = unpackRGBAToDepth(texture2D(sunDepth, uvz.xy));
            float border = max(abs(uvz.x - 0.5), abs(uvz.y - 0.5));
            float sun = mix(step(uvz.z - 0.0004, blocker), 0.5, smoothstep(0.45, 0.5, border));
            mass += air;
            lit += air * sun;
            p += delta;
            uvz += sunStep;
          }
          float opacity = 1.0 - exp(-mass * strideLen * density);
          float forwardGlow = pow(max(dot(dir, sunDir), 0.0), 5.0);
          vec3 scatter = tint * 0.42 + sunlight * (0.55 + forwardGlow) * lit / max(mass, 0.001);
          gl_FragColor = vec4(mix(sceneColor.rgb, scatter, opacity), sceneColor.a);
        }`,
    }));
  }
  render(renderer, write, read) {
    // RenderPass právě aktualizoval kameru i stínovou mapu směrového světla.
    const u = this.uniforms, profile = mistProfiles[MAP.id] || mistProfiles.park;
    u.sceneDepth.value = read.depthTexture;
    u.sunDepth.value = moon.shadow.map?.texture ?? null;
    u.sunDir.value.copy(MOON_OFF).normalize();
    u.tint.value.setHex(profile.tint);
    u.sunlight.value.copy(moon.color).multiplyScalar(profile.light);
    u.density.value = profile.density;
    u.layerHeight.value = profile.height;
    u.drift.value = worldT * profile.wind;
    u.samples.value = settings.quality === 'ultra' ? 12 : 6;
    super.render(renderer, write, read);
  }
}
composer.insertPass(new MistPass(), 1);

const MOON_OFF = new V3(-70, 130, -60);
const muzzleLight = new THREE.PointLight(0xffb84d, 0, 22, 2); scene.add(muzzleLight);
const flashlight = new THREE.SpotLight(0xfff2dd, 0, 60, 0.42, 0.45, 1.4);
scene.add(flashlight); scene.add(flashlight.target);
// pool dynamických světel (pevný počet = bez rekompilace shaderů)
const lightPool = [];
for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffffff, 0, 20, 2); scene.add(l); lightPool.push({ l, life: 0, max: 1, peak: 0 }); }
let lightIdx = 0;
function flashLight(pos, color, intensity, dist, life) {
  const o = lightPool[lightIdx++ % lightPool.length];
  o.l.position.copy(pos); o.l.color.setHex(color); o.l.distance = dist; o.peak = intensity; o.life = o.max = life; o.l.intensity = intensity;
}
function updateLights(dt) {
  for (const o of lightPool) if (o.life > 0) { o.life -= dt; o.l.intensity = Math.max(0, o.life / o.max) * o.peak; }
}

const fireEmitters = []; // {pos, size}

/* =====================================================================
   PROCEDURÁLNÍ TEXTURY
   ===================================================================== */
function canvasTex(size, draw, rx = 1, ry = rx, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const gray = (v) => { v = clamp(Math.round(v * 255), 0, 255); return `rgb(${v},${v},${v})`; };

/* Sada map pro jeden povrch (barva + drsnost + reliéf) se stejným rozložením škrábanců.
   Kvádry mají UV 0..1 na každé stěně → okraj textury = opotřebená hrana dílu. */
function surfaceSet(o) {
  const S = o.size || 512;
  const make = (mode) => canvasTex(S, (g) => {
    const rnd = mulberry32(o.seed || 7);
    const isMap = mode === 'map', isR = mode === 'rough', isB = mode === 'bump';
    g.fillStyle = isMap ? o.base : isR ? gray(o.rough) : gray(0.5);
    g.fillRect(0, 0, S, S);
    // jemný šum
    for (let i = 0; i < (o.noise ?? 9000); i++) {
      const x = rnd() * S, y = rnd() * S, v = rnd(), w = 1 + rnd() * 2;
      if (isMap) g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.08 * (o.noiseAmt ?? 1)})` : `rgba(255,255,255,${0.05 * (o.noiseAmt ?? 1)})`;
      else if (isR) g.fillStyle = gray(o.rough + (v - 0.5) * 0.15);
      else g.fillStyle = gray(0.5 + (v - 0.5) * 0.12);
      g.fillRect(x, y, w, w);
    }
    if (o.pattern) o.pattern(g, S, mode, rnd);
    // škrábance
    for (let i = 0; i < (o.scratches ?? 0); i++) {
      const x = rnd() * S, y = rnd() * S, len = 8 + rnd() * 60, a = (rnd() - 0.5) * 1.2 + (rnd() < 0.5 ? 0 : Math.PI / 2), al = 0.15 + rnd() * 0.35;
      g.lineWidth = 0.5 + rnd() * 1.2;
      g.strokeStyle = isMap ? (o.scratchColor || `rgba(210,215,220,${al})`) : isR ? gray(o.rough - 0.3) : gray(0.38);
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * 6, y + Math.sin(a) * len * 0.5 + (rnd() - 0.5) * 6, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    // opotřebené hrany
    if (o.edge) {
      const ew = o.edgeWidth || 18;
      for (let side = 0; side < 4; side++) for (let t = 0; t < S; t += 3) {
        const depth = Math.pow(rnd(), 2.2) * ew, w = 2 + rnd() * 6;
        const x = side === 0 ? t : side === 1 ? t : side === 2 ? 0 : S - depth;
        const y = side === 0 ? 0 : side === 1 ? S - depth : t;
        const ww = side < 2 ? w : depth, hh = side < 2 ? depth : w;
        g.fillStyle = isMap ? o.edge : isR ? gray(o.rough - 0.25) : gray(0.55);
        g.globalAlpha = 0.35 + rnd() * 0.5;
        g.fillRect(x, y, ww, hh);
      }
      g.globalAlpha = 1;
    }
    if (o.decal && isMap) o.decal(g, S);
  }, o.repeat || 1, o.repeat || 1, mode === 'map');
  const set = { map: make('map'), roughnessMap: make('rough'), bumpMap: make('bump') };
  if (o.emissive) set.emissiveMap = canvasTex(S, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); o.emissive(g, S, mulberry32(o.seed || 7)); });
  return set;
}

/* vzory */
const P_BRUSHED = (g, S, mode, rnd) => {
  for (let i = 0; i < 500; i++) {
    const y = rnd() * S, a = rnd() * 0.06;
    g.strokeStyle = mode === 'map' ? `rgba(255,255,255,${a})` : mode === 'rough' ? `rgba(0,0,0,${a * 1.5})` : `rgba(255,255,255,${a})`;
    g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (rnd() - 0.5) * 4); g.stroke();
  }
};
const P_STIPPLE = (g, S, mode, rnd) => {
  for (let y = 4; y < S; y += 7) for (let x = 4; x < S; x += 7) {
    const px = x + (rnd() - 0.5) * 4, py = y + (rnd() - 0.5) * 4, r = 1.2 + rnd() * 1.4;
    g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.22)' : mode === 'rough' ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.6)';
    g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
  }
};
const P_WOOD = (g, S, mode, rnd) => {
  for (let i = 0; i < 90; i++) {
    const y0 = rnd() * S, amp = 4 + rnd() * 14, fr = 0.004 + rnd() * 0.01, ph = rnd() * 6;
    const dark = rnd() < 0.6;
    g.strokeStyle = mode === 'map' ? (dark ? `rgba(40,18,6,${0.2 + rnd() * 0.35})` : `rgba(200,130,70,${0.08 + rnd() * 0.12})`) : mode === 'rough' ? 'rgba(255,255,255,.15)' : (dark ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.15)');
    g.lineWidth = 0.6 + rnd() * 2.4;
    g.beginPath();
    for (let x = 0; x <= S; x += 8) { const y = y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.1 + ph) * amp * 0.25; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  // suky
  for (let i = 0; i < 3; i++) {
    const x = rnd() * S, y = rnd() * S;
    for (let r = 2; r < 18; r += 3) { g.strokeStyle = mode === 'map' ? 'rgba(35,15,5,.4)' : 'rgba(0,0,0,.3)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y, r * 2.2, r, 0, 0, 7); g.stroke(); }
  }
};
const P_CAMO = (cols) => (g, S, mode, rnd) => {
  if (mode === 'map') {
    for (let i = 0; i < 70; i++) {
      g.fillStyle = cols[i % cols.length];
      const x = rnd() * S, y = rnd() * S, r = 14 + rnd() * 40;
      g.beginPath();
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = r * (0.6 + rnd() * 0.6); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.7; k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath(); g.fill();
    }
  }
  // tkanina
  for (let y = 0; y < S; y += 3) { g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.06)' : mode === 'bump' ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.05)'; g.fillRect(0, y, S, 1); }
  for (let x = 0; x < S; x += 3) { g.fillStyle = mode === 'map' ? 'rgba(255,255,255,.04)' : mode === 'bump' ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.05)'; g.fillRect(x, 0, 1, S); }
};
const P_LEATHER = (g, S, mode, rnd) => {
  for (let i = 0; i < 2500; i++) {
    const x = rnd() * S, y = rnd() * S;
    g.strokeStyle = mode === 'map' ? 'rgba(0,0,0,.15)' : mode === 'bump' ? 'rgba(0,0,0,.4)' : 'rgba(255,255,255,.1)';
    g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 10, y + (rnd() - 0.5) * 10); g.stroke();
  }
  // švy
  g.setLineDash([6, 5]); g.lineWidth = 2;
  g.strokeStyle = mode === 'map' ? 'rgba(140,130,110,.5)' : 'rgba(255,255,255,.4)';
  g.strokeRect(14, 14, S - 28, S - 28); g.setLineDash([]);
};
const P_HEX = (g, S, mode, rnd) => {
  const r = 22, h = r * Math.sqrt(3);
  g.lineWidth = 2.2;
  g.strokeStyle = mode === 'map' ? 'rgba(0,0,0,.55)' : mode === 'bump' ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.3)';
  for (let row = -1; row < S / h + 1; row++) for (let col = -1; col < S / (r * 1.5) + 1; col++) {
    const cx = col * r * 1.5, cy = row * h + (col % 2 ? h / 2 : 0);
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke();
  }
};
const P_SERRATIONS = (g, S, mode) => { // drážky na závěru pistole
  for (let x = S * 0.62; x < S * 0.95; x += 14) {
    g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.6)' : mode === 'bump' ? 'rgba(0,0,0,.9)' : 'rgba(255,255,255,.4)';
    g.fillRect(x, 0, 6, S);
  }
};
const P_MLOK = (g, S, mode) => {
  for (let x = 30; x < S - 60; x += 80) for (const y of [S * 0.3, S * 0.62]) {
    g.fillStyle = mode === 'map' ? 'rgba(10,10,10,.92)' : mode === 'bump' ? 'rgba(0,0,0,1)' : 'rgba(255,255,255,.5)';
    g.beginPath(); g.roundRect(x, y, 58, 26, 13); g.fill();
  }
};
const P_RIBS = (g, S, mode) => {
  for (let y = 40; y < S - 30; y += 36) {
    g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.25)' : mode === 'bump' ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.08)';
    g.fillRect(20, y, S - 40, 10);
  }
};

/* záblesky / částice */
const softTex = canvasTex(64, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
}, 1, 1, false);
const smokeTex = canvasTex(128, (g, s) => {
  const rnd = mulberry32(99);
  for (let i = 0; i < 40; i++) {
    const x = s / 2 + (rnd() - 0.5) * s * 0.5, y = s / 2 + (rnd() - 0.5) * s * 0.5, r = s * (0.12 + rnd() * 0.2);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
}, 1, 1, false);
function starFlash(c1, c2, c3) {
  return canvasTex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, c1); gr.addColorStop(0.25, c2); gr.addColorStop(0.6, c3); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = c2; g.lineWidth = 6;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + R() * 0.3; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * s * 0.48, s / 2 + Math.sin(a) * s * 0.48); g.stroke(); }
  }, 1, 1, false);
}
const flashTex = starFlash('rgba(255,255,230,1)', 'rgba(255,200,90,.9)', 'rgba(255,110,20,.35)');
const plasmaFlashTex = starFlash('rgba(230,255,255,1)', 'rgba(80,255,200,.9)', 'rgba(20,180,255,.35)');
const addMat = (map, color = 0xffffff) => new THREE.MeshBasicMaterial({ map, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const flashMat = addMat(flashTex), plasmaFlashMat = addMat(plasmaFlashTex);
const flashSpriteMat = new THREE.SpriteMaterial({ map: flashTex, color: 0xffcc66, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });

/* =====================================================================
   SVĚT — noční park pod mateřskou lodí
   ===================================================================== */
const grassTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#c8d4b4'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 6000; i++) {
    const v = (130 + R() * 110) | 0;
    g.fillStyle = `rgba(${v - 50},${v},${v - 70},${R() * 0.55})`;
    g.fillRect(R() * s, R() * s, 1 + R() * 2, 2 + R() * 5);
  }
}, 110);
const concreteTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#8f8d88'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = (100 + R() * 90) | 0; g.fillStyle = `rgba(${v},${v},${v - 6},.35)`; g.fillRect(R() * s, R() * s, 2, 2); }
  for (let i = 0; i < 16; i++) {
    const x = R() * s, y = R() * s, r = 10 + R() * 45;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(30,28,25,.35)'); gr.addColorStop(1, 'rgba(30,28,25,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  g.strokeStyle = 'rgba(30,30,30,.6)'; g.lineWidth = 1;
  for (let i = 0; i < 7; i++) { let x = R() * s, y = R() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += R() * 20 - 10; y += R() * 20 - 4; g.lineTo(x, y); } g.stroke(); }
  // graffiti
  g.font = 'bold 34px Arial'; g.fillStyle = 'rgba(80,255,120,.35)'; g.save(); g.translate(s * 0.15, s * 0.7); g.rotate(-0.1); g.fillText('ONI JSOU TU', 0, 0); g.restore();
});
const crateTex = canvasTex(256, (g, s) => {
  for (let y = 0; y < s; y += 32) {
    g.fillStyle = `hsl(32,${34 + R() * 10}%,${28 + R() * 9}%)`; g.fillRect(0, y, s, 32);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, s, 2);
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(40,25,10,${R() * 0.25})`; g.fillRect(0, y + 3 + R() * 28, s, 1); }
  }
  g.strokeStyle = '#4a321c'; g.lineWidth = 20; g.strokeRect(10, 10, s - 20, s - 20);
  g.lineWidth = 18; g.beginPath(); g.moveTo(20, 20); g.lineTo(s - 20, s - 20); g.stroke();
  g.fillStyle = 'rgba(20,20,20,.7)'; g.font = 'bold 26px Courier New'; g.fillText('ARMÁDA ČR', 60, 130);
});
const barkTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#3e2f22'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 20 : 100},${R() < 0.5 ? 14 : 85},${R() < 0.5 ? 8 : 65},.35)`; g.fillRect(R() * s, 0, 1 + R() * 4, s); }
}, 2, 3);
const sandTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#5f5640'; g.fillRect(0, 0, s, s);
  for (let row = 0; row < 4; row++) for (let col = -1; col < 4; col++) {
    const x = col * 72 + (row % 2) * 36, y = row * 64;
    g.fillStyle = `hsl(42,${20 + R() * 10}%,${40 + R() * 10}%)`;
    g.beginPath(); g.roundRect(x + 2, y + 3, 68, 58, 22); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.stroke();
  }
});
const burntTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#2b2622'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) {
    const x = R() * s, y = R() * s, r = 8 + R() * 40;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, R() < 0.5 ? 'rgba(120,60,25,.5)' : 'rgba(10,8,6,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 0 : 140},${R() < 0.5 ? 0 : 80},0,.15)`; g.fillRect(R() * s, R() * s, 2, 2); }
});
const hullTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#3a3a4a'; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2;
  for (let i = 0; i < s; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i + 16); g.lineTo(s, i + 16); g.stroke(); }
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.06})`; g.fillRect(R() * s, R() * s, 2, 2); }
}, 4, 1);
function labelTex(bg, fg, draw) {
  return canvasTex(128, (g, s) => { g.fillStyle = bg; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 6; g.strokeRect(3, 3, s - 6, s - 6); g.fillStyle = fg; draw(g, s); });
}
const healthTex = labelTex('#e8e8e8', '#d01818', (g, s) => { g.fillRect(s * 0.4, s * 0.18, s * 0.2, s * 0.64); g.fillRect(s * 0.18, s * 0.4, s * 0.64, s * 0.2); });
const ammoTex = labelTex('#4a5233', '#f0c419', (g, s) => { g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.fillText('AMMO', s / 2, s / 2 + 12); g.fillRect(10, 18, s - 20, 8); g.fillRect(10, s - 26, s - 20, 8); });
const armorTex = labelTex('#2a4f8a', '#cfe2ff', (g, s) => { g.beginPath(); g.moveTo(s / 2, 18); g.lineTo(s - 26, 34); g.lineTo(s - 34, 84); g.lineTo(s / 2, s - 14); g.lineTo(34, 84); g.lineTo(26, 34); g.closePath(); g.fill(); });
const grenTex = labelTex('#3d4a2a', '#e8e0b0', (g, s) => { g.beginPath(); g.arc(s / 2, s / 2 + 8, 30, 0, 7); g.fill(); g.fillRect(s / 2 - 10, s / 2 - 34, 20, 18); });

const M = {
  ground: new THREE.MeshStandardMaterial({ map: grassTex, vertexColors: true, roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.95 }),
  crate: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.85 }),
  bark: new THREE.MeshStandardMaterial({ map: barkTex, roughness: 1 }),
  leaf: [0x2c4f22, 0x3a5e27, 0x22441b].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })),
  pine: new THREE.MeshStandardMaterial({ color: 0x1f3a1c, roughness: 0.9, flatShading: true }),
  rock: new THREE.MeshStandardMaterial({ color: 0x75736e, roughness: 0.95, flatShading: true }),
  sand: new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.45, metalness: 0.8 }),
  burnt: new THREE.MeshStandardMaterial({ map: burntTex, roughness: 0.9, metalness: 0.3 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.95 }),
  glassDark: new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.2, metalness: 0.5 }),
  benchWood: new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.8 }),
  bulb: new THREE.MeshStandardMaterial({ color: 0xffe7b0, emissive: 0xffc870, emissiveIntensity: 3 }),
  hull: new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.35, metalness: 0.8 }),
  ufoGlow: new THREE.MeshBasicMaterial({ color: 0x3dffb0, toneMapped: false }),
  crystal: [0x2bffd5, 0x7a5cff, 0x6bff3d].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.88 })),
  scorch: new THREE.MeshBasicMaterial({ map: softTex, color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  lightPool: new THREE.MeshBasicMaterial({ map: softTex, color: 0xffb860, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
};

/* ---------------- obloha ---------------- */
const sky = new THREE.Group(); scene.add(sky);
sky.add(new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { panorama:{value:null},photoMode:{value:0},shift:{value:0},top: { value: new THREE.Color(0x03040c) }, mid: { value: new THREE.Color(0x120f2a) }, bottom: { value: new THREE.Color(0x1d1834) }, glow: { value: new THREE.Color(0x0f3b2c) }, time: { value: 0 } },
  vertexShader: 'varying vec3 vP;\nvoid main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: [
    'uniform sampler2D panorama; uniform float photoMode, shift;',
    'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 glow; uniform float time; varying vec3 vP;',
    'void main(){',
    ' float h = clamp(vP.y, 0.0, 1.0);',
    ' vec3 c = mix(bottom, mid, smoothstep(0.0, 0.18, h));',
    ' c = mix(c, top, smoothstep(0.15, 0.7, h));',
    ' float a = sin(atan(vP.z, vP.x) * 5.0 + time * 0.12) * 0.5 + 0.5;',
    ' float band = smoothstep(0.05, 0.22, h) * (1.0 - smoothstep(0.22, 0.5, h));',
    ' c += glow * band * (0.6 + 0.8 * a);',
    ' if (glow.g > 0.01) {',
    '   float az = atan(vP.z,vP.x);',
    '   float fold = sin(az*6.0+time*0.06)+0.4*sin(az*13.0-time*0.09);',
    '   float dy = h - 0.32 - 0.085*fold;',
    '   float veil = exp(-abs(dy)*12.0)*(0.75+0.15*sin(az*127.0+fold*5.0)+0.1*sin(az*59.0));',
    '   c += mix(vec3(0.02,0.42,0.33),vec3(0.22,0.06,0.5),smoothstep(0.0,0.16,dy))*veil;',
    ' }',
    ' if(photoMode>0.5){',
    '   vec3 dir=normalize(vP);',
    '   float v=asin(clamp(dir.y,0.,1.))*0.63661977;',
    '   float u=atan(dir.z,dir.x)*0.15915494+shift;',
    '   if(photoMode==1.)v=0.24+0.76*v;',
    '   vec3 photo=texture2D(panorama,vec2(u,v)).rgb;',
    '   if(photoMode==1.)photo=photo*vec3(.042,.065,.16)+c*.59;',
    '   if(photoMode==2.)photo=photo*vec3(.88,1.08,1.37);',
    '   if(photoMode==3.)photo=photo*mix(vec3(2.2,.72,.26),vec3(.65,.75,1.),smoothstep(.05,.65,h)) + c*.24;',
    '   if(photoMode==4.)photo=photo*vec3(.48,.29,.64)+c*.54;',
    '   c=mix(c,photo,smoothstep(-.02,.105,dir.y));',
    ' }',
    ' gl_FragColor = vec4(c, 1.0);',
    '#include <tonemapping_fragment>',
    '#include <colorspace_fragment>',
    '}'].join('\n'),
})));
const skyMat = sky.children[0].material;
{ // hvězdy
  const N = 2500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = R(), v = R() * 0.85 + 0.15, th = u * Math.PI * 2, ph = Math.acos(v);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * 1000; pos[i * 3 + 1] = Math.cos(ph) * 1000; pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 1000;
    const b = 0.5 + R() * 0.8; col[i * 3] = b; col[i * 3 + 1] = b; col[i * 3 + 2] = b * (0.9 + R() * 0.3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sky.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, toneMapped: false })));
}
const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false, toneMapped: false }));
moonDisc.position.copy(MOON_OFF).normalize().multiplyScalar(900); sky.add(moonDisc);
const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x8899ff, transparent: true, opacity: 0.5, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
moonGlow.scale.setScalar(260); moonGlow.position.copy(moonDisc.position); sky.add(moonGlow);

/* ---------------- talíře (mateřská loď + průzkumníci) ---------------- */
function buildSaucer(r, fogless = false) {
  const g = new THREE.Group();
  const prof = [[0, -0.18], [0.35, -0.2], [0.8, -0.1], [1.0, 0], [0.85, 0.08], [0.45, 0.16], [0.3, 0.32], [0, 0.38]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  const hullMat = M.hull.clone(); hullMat.fog = !fogless;
  const hull = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), hullMat); hull.castShadow = !fogless; g.add(hull);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x40ffc0, emissive: 0x1aff9a, emissiveIntensity: 1.2, transparent: true, opacity: 0.7, roughness: 0.1, fog: !fogless }));
  dome.position.y = r * 0.3; g.add(dome);
  const n = Math.max(12, Math.round(r * 1.2));
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(Math.max(0.12, r * 0.035), 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: !fogless }), n);
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; m4.makeTranslation(Math.cos(a) * r * 0.97, 0, Math.sin(a) * r * 0.97); lights.setMatrixAt(i, m4); lights.setColorAt(i, c.setHSL(i % 2 ? 0.42 : 0.08, 1, 0.6)); }
  g.add(lights);
  const under = new THREE.Mesh(new THREE.CircleGeometry(r * 0.3, 32), new THREE.MeshBasicMaterial({ color: 0x3dffb0, toneMapped: false, fog: !fogless }));
  under.rotation.x = Math.PI / 2; under.position.y = -r * 0.19; g.add(under);
  g.userData = { lights, n, under };
  return g;
}
const mothership = buildSaucer(80, true);
mothership.position.set(20, 165, -60);
scene.add(mothership);
const motherBeam = new THREE.Mesh(new THREE.CylinderGeometry(10, 26, 170, 32, 1, true), new THREE.MeshBasicMaterial({ map: softTex, color: 0x2aff9a, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
motherBeam.position.set(20, 80, -60); scene.add(motherBeam);

/* ---------------- terén ---------------- */
const world = new THREE.Group(); scene.add(world);
const colliders = [];
const solidMeshes = [];
const mapMarks = [];
const crystals = [];
const flickerLamps = [];
let terrain = null, staticShootables = [];
// V hratelné oblasti dělíme velké trojúhelníky. Při průchodu blízkou
// ořezovou rovinou nemá jeden vrchol ovlivnit celé popředí. H() zachovává
// výšky původní triangulace i na švech, barvy interpolujeme stejně.
function refineGround(geo,size,seg) {
  const pos=geo.attributes.position, col=geo.attributes.color;
  const cell=size/seg, parts=Math.round(cell), span=Math.ceil((BOUND+cell)/cell);
  const a=seg/2-span,b=seg/2+span, count=(b-a)*parts;
  const keep=[], positions=Array.from(pos.array), colors=Array.from(col.array);
  const uv=Array.from(geo.attributes.uv.array);
  for(let j=0;j<seg;j++)for(let i=0;i<seg;i++){
    if(i>=a && i<b && j>=a && j<b) continue;
    const start=(j*seg+i)*6;
    for(let k=0;k<6;k++) keep.push(geo.index.array[start+k]);
  }
  for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
    const x=(i/parts-span)*cell,z=(j/parts-span)*cell;
    const ix=Math.floor(i/parts), iz=Math.floor(j/parts);
    const u=i/parts-ix,v=j/parts-iz;
    const tl=(a+iz)*(seg+1)+a+ix,br=tl+seg+2;
    const p=positions.length/3;
    positions.push(x,H(x,z),z);
    uv.push(x/size+0.5,0.5-z/size);
    for(let k=0;k<3;k++){
      const c0=col.array[tl*3+k], c1=col.array[(tl+1)*3+k];
      const c2=col.array[(br-1)*3+k], c3=col.array[br*3+k];
      colors.push(u+v<=1 ? c0*(1-u-v)+c1*u+c2*v : c3*(u+v-1)+c1*(1-v)+c2*(1-u));
    }
    if(i<count && j<count) keep.push(p,p+count+1,p+1,p+count+1,p+count+2,p+1);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.deleteAttribute('normal');geo.setIndex(keep);
}
function makeTerrain(size, seg, mat, colorFn, surf = 'dirt') {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [], c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, curH(x, z)); colorFn(c, x, z); cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  if (MAP.id!=='park') refineGround(geo,size,seg);
  geo.computeVertexNormals();
  const t = new THREE.Mesh(geo, mat);
  t.receiveShadow = true; t.userData.surf = surf;
  world.add(t);
  return t;
}

function addBox(x, z, hw, hd, top, kind = 'box') { const c = { t: 'b', x, z, hw, hd, top, kind }; colliders.push(c); mapMarks.push(c); return c; }
function addCircle(x, z, r, top = 999, kind = 'tree') { const c = { t: 'c', x, z, r, top, kind }; colliders.push(c); mapMarks.push(c); return c; }
function spotFree(x, z, rad) {
  for (const c of colliders) {
    const d = c.t === 'c' ? Math.hypot(x - c.x, z - c.z) - c.r : Math.max(Math.abs(x - c.x) - c.hw, Math.abs(z - c.z) - c.hd);
    if (d < rad) return false;
  }
  return Math.abs(x) < BOUND - 3 && Math.abs(z) < BOUND - 3;
}
const freeSpot = (x, z, rad) => Math.hypot(x, z) > 16 && spotFree(x, z, rad);
function solid(m, surf) { m.castShadow = m.receiveShadow = true; m.userData.surf = surf; world.add(m); solidMeshes.push(m); return m; }
function groundDecal(x, z, r, mat, rot = 0) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, H(x, z) + 0.06, z); world.add(m); return m;
}

const crateGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
function crate(x, z, stack = 1) {
  const base = H(x, z) - 0.08;
  for (let i = 0; i < stack; i++) {
    const m = new THREE.Mesh(crateGeo, M.crate);
    m.position.set(x, base + 0.6 + i * 1.2, z); m.rotation.y = i > 0 ? sr(-0.15, 0.15) : 0;
    solid(m, 'wood');
  }
  addBox(x, z, 0.6, 0.6, base + stack * 1.2, 'crate');
}
function wall(x, z, len, horiz, h) {
  const hw = horiz ? len / 2 : 0.25, hd = horiz ? 0.25 : len / 2;
  const base = Math.min(H(x - hw, z - hd), H(x + hw, z + hd), H(x, z)) - 0.3;
  const top = H(x, z) + h;
  const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, top - base, hd * 2), M.concrete);
  m.position.set(x, (top + base) / 2, z);
  solid(m, 'concrete');
  addBox(x, z, hw, hd, top, 'wall');
}
function sandbags(x, z, len, horiz) {
  const hw = horiz ? len / 2 : 0.35, hd = horiz ? 0.35 : len / 2;
  const base = Math.min(H(x - hw, z - hd), H(x + hw, z + hd)) - 0.25;
  const top = H(x, z) + 0.95;
  const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, top - base, hd * 2), M.sand);
  m.position.set(x, (top + base) / 2, z);
  solid(m, 'dirt');
  addBox(x, z, hw, hd, top, 'sand');
}
const trunkGeo = new THREE.CylinderGeometry(0.75, 1, 1, 9); trunkGeo.translate(0, 0.5, 0);
const leafGeo = new THREE.IcosahedronGeometry(1, 1);
const coneGeo = new THREE.ConeGeometry(1, 1, 8);
function tree(x, z, collide = true) {
  const h = sr(5, 9), r = sr(0.25, 0.42), y = H(x, z) - 0.2;
  const t = new THREE.Mesh(trunkGeo, M.bark);
  t.scale.set(r, h, r); t.position.set(x, y, z); t.castShadow = true; t.receiveShadow = true; t.userData.surf = 'wood';
  world.add(t);
  if (collide) { solidMeshes.push(t); addCircle(x, z, r + 0.05); }
  if (srnd() < 0.3) {
    for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(coneGeo, M.pine); const s = 2.6 - k * 0.55; c.scale.set(s, 2.4, s); c.position.set(x, y + Math.max(h * 0.45, 3.4) + k * 1.3, z); c.castShadow = collide; world.add(c); }
  } else {
    for (let k = 0; k < 4; k++) {
      const l = new THREE.Mesh(leafGeo, M.leaf[k % 3]); const s = sr(1.8, 3.1);
      l.scale.set(s, s * sr(0.75, 1.05), s); l.position.set(x + sr(-1.2, 1.2), y + h - 0.4 + k * 0.8 + sr(0, 0.5), z + sr(-1.2, 1.2));
      l.rotation.y = sr(0, 6); l.castShadow = collide; world.add(l);
    }
  }
}
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
function rock(x, z) {
  const sx = sr(0.6, 1.7), sy = sr(0.4, 1.1), sz = sr(0.6, 1.7), y = H(x, z) - 0.2;
  const m = new THREE.Mesh(rockGeo, M.rock); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(sr(0, 3), sr(0, 6), sr(0, 3));
  solid(m, 'rock');
  addCircle(x, z, Math.max(sx, sz) * 0.8, y + sy * 0.85, 'rock');
}
function bench(x, z, rot) {
  const g = new THREE.Group(), y = H(x, z);
  const part = (w, h, d, mat, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; m.userData.surf = mat === M.metal ? 'metal' : 'wood'; g.add(m); solidMeshes.push(m); };
  part(1.8, 0.07, 0.45, M.benchWood, 0, 0.45, 0); part(1.8, 0.35, 0.05, M.benchWood, 0, 0.78, -0.22);
  for (const sx of [-0.8, 0.8]) for (const sz of [-0.18, 0.18]) part(0.05, 0.45, 0.05, M.metal, sx, 0.22, sz);
  g.position.set(x, y, z); g.rotation.y = rot; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 0.25 : 0.9, swap ? 0.9 : 0.25, y + 0.5, 'bench');
}
function lamp(x, z) {
  const y = H(x, z), working = srnd() < 0.65;
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), M.metal); p.position.set(x, y + 2.2, z); solid(p, 'metal');
  const mat = working ? M.bulb.clone() : new THREE.MeshStandardMaterial({ color: 0x333333 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat); b.position.set(x, y + 4.5, z); world.add(b);
  if (working) {
    const pool = groundDecal(x, z, 6, M.lightPool.clone());
    if (srnd() < 0.35) flickerLamps.push({ mat, pool, t: sr(0, 10) });
  }
  addCircle(x, z, 0.15, 999, 'lamp');
}
function car(x, z, rot) {
  const g = new THREE.Group(), y = H(x, z);
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; m.userData.surf = 'metal'; g.add(m); solidMeshes.push(m); return m; };
  add(new THREE.BoxGeometry(4.2, 0.85, 1.9), M.burnt, 0, 0.72, 0);
  add(new THREE.BoxGeometry(2.2, 0.7, 1.7), M.burnt, -0.25, 1.48, 0);
  add(new THREE.BoxGeometry(2.0, 0.55, 1.72), M.glassDark, -0.25, 1.5, 0);
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14); wg.rotateX(Math.PI / 2);
  for (const sx of [-1.35, 1.35]) for (const sz of [-0.9, 0.9]) add(wg, M.tire, sx, 0.33, sz);
  g.position.set(x, y - 0.05, z); g.rotation.y = rot; g.rotation.z = sr(-0.04, 0.04); world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 0.95 : 2.1, swap ? 2.1 : 0.95, y + 1.85, 'car');
  groundDecal(x, z, 3.5, M.scorch, sr(0, 6));
  if (srnd() < 0.6) fireEmitters.push({ pos: new V3(x + sr(-0.8, 0.8), y + 1.3, z + sr(-0.5, 0.5)), size: 1, t: 0 });
}
function ufoWreck(x, z) {
  const y = H(x, z);
  const s = buildSaucer(7);
  s.position.set(x, y + 0.6, z); s.rotation.set(0.35, sr(0, 6), 0.15);
  s.traverse((o) => { if (o.isMesh) { o.userData.surf = 'metal'; solidMeshes.push(o); } });
  world.add(s);
  addCircle(x, z, 7.2, y + 3, 'ufo');
  groundDecal(x, z, 11, M.scorch);
  fireEmitters.push({ pos: new V3(x + 2, y + 1.5, z + 1), size: 1.6, t: 0 }, { pos: new V3(x - 3, y + 0.8, z - 2), size: 1.2, t: 0 });
}
const crystalGeo = new THREE.OctahedronGeometry(1, 0);
function crystalCluster(x, z) {
  const y = H(x, z), mat = M.crystal[Math.floor(srnd() * 3)];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(crystalGeo, mat);
    const h = sr(0.8, 2.6);
    m.scale.set(h * 0.28, h, h * 0.28);
    m.position.set(x + sr(-0.9, 0.9), y + h * 0.6, z + sr(-0.9, 0.9));
    m.rotation.set(sr(-0.4, 0.4), sr(0, 6), sr(-0.4, 0.4));
    solid(m, 'crystal'); m.castShadow = false;
  }
  addCircle(x, z, 1.3, y + 2, 'crystal');
  crystals.push({ mat, t: sr(0, 6) });
  const pool = groundDecal(x, z, 4.5, M.lightPool.clone()); pool.material.color.copy(mat.color); pool.material.opacity = 0.3;
}
function ruin(x, z) {
  const t = srnd(), h = sr(2.4, 3.6);
  if (t < 0.4) { wall(x, z, 8, true, h); wall(x - 3.75, z + 3, 6.5, false, h * 0.85); }
  else if (t < 0.7) { wall(x - 3, z, 4, true, h); wall(x + 3.2, z, 3, true, h * 0.55); wall(x, z + 5, 9, true, h * 0.7); }
  else { wall(x, z - 3, 7, true, h); wall(x - 3.25, z + 0.75, 7, false, h); wall(x + 3.25, z + 0.75, 7, false, h * 0.5); }
}
function place(n, rad, fn) {
  for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) {
    const x = sr(-BOUND + 8, BOUND - 8), z = sr(-BOUND + 8, BOUND - 8);
    if (freeSpot(x, z, rad)) { fn(x, z); break; }
  }
}

// Centrální stanoviště. Vlastní generátor zachová rozmístění překážek.
const courtTile = canvasTex(512, (g,n) => {
  const rnd = mulberry32(194);
  g.fillStyle = '#202632'; g.fillRect(0,0,n,n);
  for (let j=0;j<4;j++) for(let i=0;i<4;i++) {
    const x=i*128,y=j*128;
    g.fillStyle='hsl(208,12%,'+(40+rnd()*14)+'%)'; g.fillRect(x+2,y+2,124,124);
    g.strokeStyle='#a7b3b6'; g.strokeRect(x+3,y+3,122,122);
    for(let k=0;k<700;k++) {
      g.fillStyle=rnd()<0.5?'#ffffff24':'#090c2033';
      g.fillRect(x+3+rnd()*120,y+3+rnd()*120,2,2);
    }
  }
}, 4);
const plazaMat = new THREE.MeshStandardMaterial({map:courtTile, roughness:0.48, metalness:0.23});
const amberStrip = new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,0.65,0.09)});
const cyanStrip = new THREE.MeshBasicMaterial({color:new THREE.Color(0.12,1.8,2.1)});
const sectorMat = new THREE.MeshBasicMaterial({map:canvasTex(512,(g,n)=>{
  g.fillStyle='#13222f';g.fillRect(0,0,n,n);g.scale(1,2);
  g.fillStyle='#ffae40';g.fillRect(0,0,18,256);
  g.fillStyle='#e6ffff';g.font='bold 144px sans-serif';g.fillText('P  01',60,164);
  g.fillStyle='#60ebea';g.font='bold 36px sans-serif';g.fillText('P A R K   /   S E V E R',62,224,410);
})});
function parkStation(){
  const floor = new THREE.PlaneGeometry(16,16,32,32).rotateX(-Math.PI/2);
  const a=floor.attributes.position;
  for(let i=0;i<a.count;i++) a.setY(i,H(a.getX(i),a.getZ(i)));
  floor.computeVertexNormals();
  // Dlažba nahrazuje celé buňky terénu. Pod ní nesmí prosvítat druhý povrch.
  const geo=terrain.geometry, pos=geo.attributes.position, indices=geo.index.array;
  const kept=[];
  for(let i=0;i<indices.length;i+=3){
    const u=indices[i],v=indices[i+1],w=indices[i+2];
    const x=(pos.getX(u)+pos.getX(v)+pos.getX(w))/3;
    const z=(pos.getZ(u)+pos.getZ(v)+pos.getZ(w))/3;
    if(Math.abs(x)>=8 || Math.abs(z)>=8) kept.push(u,v,w);
  }
  geo.setIndex(kept);
  const court=new THREE.Mesh(floor,plazaMat);
  court.receiveShadow=true; court.userData.surf='concrete';
  world.add(court); solidMeshes.push(court);
  const steel=[],lights=[],rails=[],bags=[],panels=[],rnd=mulberry32(65);
  for(const side of [-1,1]){
    for(const axis of [0,1]){
      const x=axis?side*8:0,z=axis?0:side*8;
      for(let j=0;j<3;j++)for(let i=0;i<6;i++){
        const d=(i-2.5)*0.82+(j%2?0.08:-0.08);
        bags.push({x:x+(axis?0:d),y:H(x,z)+0.13+j*0.32,z:z+(axis?d:0),
          ry:axis*Math.PI/2+rnd()*0.06,sx:0.84,sy:0.36,sz:0.73,c:rnd()<0.5?0xc0ad89:0xe5cc98});
      }
    }
    const x=side*2.15,z=8,y=H(0,z);
    for(const [w,h,d,dy] of [[0.56,4.4,0.6,2.2],[0.83,1.3,0.78,0.65],[0.78,0.32,0.78,4.35],[0.24,1.3,0.24,4.9]])
      steel.push({x,y:y+dy,z,sx:w,sy:h,sz:d});
    lights.push({x,y:y+2.78,z:z-0.31,sx:0.105,sy:2.55,sz:0.035});
    rails.push({x,y:y+5.6,z,sx:0.2,sy:0.22,sz:0.2});
    for(let i=0;i<4;i++){
      panels.push({x,y:y+0.29+i*0.22,z:z-0.4,sx:0.68,sy:0.15,sz:0.04});
      rails.push({x:x+side*0.25,y:y+0.29+i*0.22,z:z-0.43,sx:0.09,sy:0.055,sz:0.02});
    }
    panels.push({x:x+side*0.23,y:y+2.65,z:z-0.31,sx:0.09,sy:2.6,sz:0.06});
    steel.push({x:x-side*0.59,y:y+3.46,z,sx:0.22,sy:1.55,sz:0.42,tz:-side*Math.PI/4});
    const post=new THREE.Mesh(new THREE.BoxGeometry(0.56,4.4,0.6),M.metal);
    post.visible=false;post.position.set(x,y+2.2,z);solid(post,'metal');addBox(x,z,0.28,0.30,y+4.4,'post');
    for(let i=0;i<15;i++){
      const px=side*3.3,pz=i-7;
      rails.push({x:px,y:H(px,pz)+0.052,z:pz,sx:0.055,sy:0.025,sz:0.68});
    }
    const light=new THREE.PointLight(side>0?0xff9348:0x52dfff,24,10,2);
    light.position.set(x,y+2.7,z-0.8);world.add(light);
  }
  const y=H(0,8);
  steel.push({x:0,y:y+4.1,z:8,sx:4.25,sy:0.5,sz:0.5});
  lights.push({x:0,y:y+3.86,z:7.73,sx:3.6,sy:0.045,sz:0.055});
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.16,1.08),sectorMat);
  sign.rotation.y=Math.PI;sign.position.set(0,y+4.51,7.65);world.add(sign);
  scatter(new THREE.BoxGeometry(),plazaMat,panels);
  scatter(new RoundedBoxGeometry(1,1,1,1,0.055),M.metal,steel,{shadow:true});
  scatter(new THREE.BoxGeometry(),cyanStrip,lights);
  scatter(new THREE.BoxGeometry(),amberStrip,rails);
  scatter(new RoundedBoxGeometry(1,1,1,2,0.24),M.sand,bags,{shadow:true});
}

function genPark() {
  const cA = new THREE.Color(0x52683c), cB = new THREE.Color(0x3a4e2e), cC = new THREE.Color(0x6a6046);
  terrain = makeTerrain(640, 160, M.ground, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.06 + Math.cos(z * 0.04) * 2));
    if (Math.sin(x * 0.02 + 2) * Math.cos(z * 0.025) > 0.7) c.lerp(cC, 0.6);
    c.offsetHSL(0, 0, (R() - 0.5) * 0.04);
  });
  // základna hráče
  sandbags(0, -8, 5, true); sandbags(0, 8, 5, true); sandbags(-8, 0, 5, false); sandbags(8, 0, 5, false);
  for (const mesh of solidMeshes.slice(-4)) mesh.visible = false; // kolize zůstávají na původním místě
  crate(-5.5, -5.5); crate(5.5, 5.5, 2);
  lamp(3, -3);
  place(3, 12, ufoWreck);
  place(16, 8, ruin);
  place(14, 4, (x, z) => car(x, z, srnd() < 0.5 ? 0 : Math.PI / 2));
  place(22, 3, (x, z) => { crate(x, z, srnd() < 0.4 ? 2 : 1); if (srnd() < 0.8) crate(x + 1.22, z); if (srnd() < 0.6) crate(x, z + 1.22, srnd() < 0.3 ? 2 : 1); });
  place(20, 3, (x, z) => sandbags(x, z, sr(2.5, 4.5), srnd() < 0.5));
  place(18, 3, crystalCluster);
  place(100, 1.6, (x, z) => tree(x, z));
  place(40, 2, rock);
  place(10, 2.5, (x, z) => bench(x, z, srnd() < 0.5 ? 0 : Math.PI / 2));
  place(16, 2, lamp);
  place(25, 3, (x, z) => groundDecal(x, z, sr(1.5, 3.5), M.scorch, sr(0, 6)));
  parkStation();
  for (let i = 0; i < 90; i++) { const a = sr(0, Math.PI * 2), d = sr(BOUND + 6, 300); tree(Math.cos(a) * d, Math.sin(a) * d, false); }
}


/* ---------------- kolize ---------------- */
function collide(p, r, feetY, height = 1.75) {
  let hit = false;
  for (const c of colliders) {
    if (feetY >= c.top - (c.kind === 'stairs' ? 0.52 : 0.45001)) continue;
    if (c.bottom !== undefined && feetY + height <= c.bottom + 1e-6) continue;
    if (c.t === 'c') {
      const dx = p.x - c.x, dz = p.z - c.z, rr = c.r + r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr - 1e-9) {
        hit = true;
        const d = Math.sqrt(d2);
        p.x = c.x + (d ? dx/d : 1)*rr; p.z = c.z + (d ? dz/d : 0)*rr;
      }
    } else {
      const qx = clamp(p.x, c.x - c.hw, c.x + c.hw), qz = clamp(p.z, c.z - c.hd, c.z + c.hd);
      const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
      if (d2 < r * r - 1e-9) {
        hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = qx + dx / d * r; p.z = qz + dz / d * r; }
        else {
          const ox = c.hw - Math.abs(p.x - c.x), oz = c.hd - Math.abs(p.z - c.z);
          if (ox < oz) p.x = c.x + Math.sign(p.x - c.x || 1) * (c.hw + r); else p.z = c.z + Math.sign(p.z - c.z || 1) * (c.hd + r);
        }
      }
    }
  }
  if (Math.abs(p.x)>BOUND || Math.abs(p.z)>BOUND) hit=true;
  p.x = clamp(p.x, -BOUND, BOUND); p.z = clamp(p.z, -BOUND, BOUND);
  return hit;
}
const PLAYER_RADIUS = 0.32;
function touchesFootprint(c, x, z, r) {
  if (c.t === 'c') return (x-c.x)**2 + (z-c.z)**2 < (c.r+r)**2;
  const dx = Math.max(0, Math.abs(x-c.x)-c.hw);
  const dz = Math.max(0, Math.abs(z-c.z)-c.hd);
  return dx*dx + dz*dz < r*r;
}
function ceilingAt(p) {
  let top = Infinity;
  for (const c of colliders) {
    if (c.bottom > p.y && c.bottom < top && touchesFootprint(c, p.x, p.z, PLAYER_RADIUS-1e-6)) top = c.bottom;
  }
  return top;
}
// Krátké kroky zachovají stranu tenké zdi i při sprintu nebo odhození.
// Při kontaktu se dvěma stěnami ověřujeme i opravu z předchozího průchodu.
function movePlayerBody(body, dt) {
  const p = body.pos, v = body.vel, r = PLAYER_RADIUS;
  const count = Math.max(1, Math.ceil(Math.hypot(v.x,v.z)*dt / 0.14));
  const dx = v.x*dt/count, dz = v.z*dt/count;
  const startX = p.x, startZ = p.z;
  const height = body.crouch ? 1.18 : 1.75;
  let floor = p.y;
  for (let i=0; i<count; i++) {
    const x = p.x, z = p.z;
    p.x += dx; p.z += dz;
    let clear = false;
    for (let k=0; k<6; k++) {
      if (!collide(p,r,p.y,height)) { clear = true; break; }
    }
    if (!clear) { p.x=x; p.z=z; }
    floor = groundAt(p.x,p.z,p.y,r);
    if (body.onGround && v.y <= 0 && Math.abs(floor-p.y) <= 0.52) {
      if (floor + height > ceilingAt(p) + 1e-6) {
        p.x=x; p.z=z; floor=groundAt(x,z,p.y,r);
      } else p.y = floor;
    }
  }
  const ceiling = ceilingAt(p);
  p.y += v.y*dt;
  if (v.y > 0 && p.y + height > ceiling) { p.y = ceiling-height; v.y = 0; }
  // Zachovej dopad na hranu plošiny i při rychlém pádu.
  const g = Math.max(floor,groundAt(p.x,p.z,p.y,r));
  return { g, distance: Math.hypot(p.x-startX,p.z-startZ) };
}
function groundAt(x, z, feetY, radius = 0) {
  let g = H(x, z);
  for (const c of colliders) {
    if (c.top > 50 || feetY < c.top - (c.kind === 'stairs' ? 0.52 : 0.45001)) continue;
    const inside = radius ? touchesFootprint(c,x,z,radius-1e-6) : c.t === 'c' ? Math.hypot(x - c.x, z - c.z) < c.r : Math.abs(x - c.x) < c.hw + 0.15 && Math.abs(z - c.z) < c.hd + 0.15;
    if (inside && c.top > g) g = c.top;
  }
  return g;
}
function stepSurface(p) {
  if (MAP.id==='mall') return Math.abs(p.x)>15 && Math.abs(p.x)<21 && Math.abs(p.z)>12 && Math.abs(p.z)<24 ? 'metal' : 'concrete';
  for (const c of colliders) {
    if (Math.abs(c.top-p.y)>0.08 || !touchesFootprint(c,p.x,p.z,PLAYER_RADIUS)) continue;
    if (c.surface) return c.surface;
    if (c.kind==='platform' || c.kind==='container' || c.kind==='car') return 'metal';
    if (c.kind==='crate' || c.kind==='bench') return 'wood';
    if (c.kind==='sand') return 'sand';
    if (c.kind==='patro' || MAP.id==='zahrada' && c.kind==='stairs') return 'wood';
    return 'concrete';
  }
  if (MAP.id==='base' && Math.abs(p.x)<4 && Math.abs(p.z)<48) return 'concrete';
  if (MAP.id==='desert' && Math.abs(p.x)<1.9 && p.z>40 && p.z<80) return 'cloth';
  if (MAP.id==='zahrada') { const h=H(p.x,p.z); return h===zahradaTerrain(p.x,p.z) ? 'grass' : p.x>-5 && p.x<3.2 && p.z>6 && p.z<14.4 ? 'wood' : 'concrete'; }
  if (MAP.id==='park') return Math.max(Math.abs(p.x),Math.abs(p.z))<=8 ? 'concrete' : 'grass';
  if (MAP.id==='base' && AIR.shelters.some(([x0,x1,z0,z1])=>p.x>x0 && p.x<x1 && p.z>z0 && p.z<z1)) return 'concrete';
  return 'sand';
}
function pointInSolid(p) { // pro projektily
  if (p.y < H(p.x, p.z)) return true;
  for (const c of colliders) {
    if (p.y > c.top || (c.bottom !== undefined && p.y < c.bottom)) continue;
    if (c.t === 'c') { if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r) return true; }
    else if (Math.abs(p.x - c.x) < c.hw && Math.abs(p.z - c.z) < c.hd) return true;
  }
  return false;
}
const losRay = new THREE.Raycaster();
const losDir = new V3();
function lineOfSight(from, to) {
  for (let i = 1; i < 7; i++) {
    const t = i / 7, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
    if (H(x, z) > y - 0.15) return false;
  }
  losDir.subVectors(to, from); const dist = losDir.length(); losDir.normalize();
  losRay.set(from, losDir); losRay.far = dist;
  return losRay.intersectObjects(solidMeshes, false).length === 0;
}
function updateWorld(dt, t) {
  skyMat.uniforms.time.value = t;
  mothership.rotation.y += dt * 0.03;
  const ud = mothership.userData;
  motherBeam.material.opacity = (0.07 + Math.sin(t * 1.3) * 0.025) * (motherBeam.userData.k ?? 1);
  ud.under.material.color.setHSL(0.42, 1, 0.45 + Math.sin(t * 2) * 0.1);
  for (const c of crystals) { c.t += dt; c.mat.emissiveIntensity = 1.3 + Math.sin(c.t * 1.7) * 0.5; }
  for (const f of flickerLamps) {
    f.t += dt; const on = Math.sin(f.t * 23) + Math.sin(f.t * 7.3) > -0.6 ? 1 : 0.1;
    f.mat.emissiveIntensity = 3 * on; f.pool.material.opacity = 0.22 * on;
  }
  for (const f of worldAnims) f(dt, t);
  updateAmbient(dt, t);
}

/* =====================================================================
   MAPA 2: POUŠTNÍ MĚSTO (den)
   ===================================================================== */
function Hdesert(x, z) {
  const r = Math.max(Math.abs(x), Math.abs(z));
  const inTown = Math.sin(x * 0.05) * Math.cos(z * 0.043) * 0.25 + Math.sin((x - z) * 0.11) * 0.08;
  if (r < 92) return inTown;
  const k = Math.min(1, (r - 92) / 40);
  return inTown + k * k * (6 + Math.sin(x * 0.03 + 1) * Math.cos(z * 0.027) * 5 + Math.sin(x * 0.09) * 1.5);
}
const dSandTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#efdcb4'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) { // vlnky
    const y0 = R() * s; g.strokeStyle = `rgba(150,110,60,${0.05 + R() * 0.08})`; g.lineWidth = 1 + R() * 2; g.beginPath();
    for (let x = 0; x <= s; x += 8) { const y = y0 + Math.sin(x * 0.05 + y0) * 4; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  }
  for (let i = 0; i < 6000; i++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(120,85,40,${R() * 0.2})` : `rgba(255,250,235,${R() * 0.25})`; g.fillRect(R() * s, R() * s, 1 + R() * 2, 1 + R() * 2); }
}, 70);
function blockTex(base, mortar, rows, plaster) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    const bh = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 0.5 : 0, bw = s / 3;
      for (let c = -1; c < 4; c++) {
        const x = (c + off) * bw;
        g.fillStyle = `hsla(${32 + R() * 8},${30 + R() * 15}%,${plaster ? 70 + R() * 10 : 55 + R() * 15}%,${plaster ? 0.12 : 0.45})`;
        g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
        if (!plaster) { g.strokeStyle = mortar; g.lineWidth = 3; g.strokeRect(x, r * bh, bw, bh); }
      }
    }
    for (let i = 0; i < 7000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(90,60,30,.13)' : 'rgba(255,245,225,.12)'; g.fillRect(R() * s, R() * s, 2, 2); }
    if (plaster) { // odloupnutá omítka a praskliny
      for (let i = 0; i < 5; i++) {
        const x = R() * s, y = R() * s, w = 20 + R() * 50, h = 14 + R() * 30;
        g.fillStyle = 'rgba(170,120,80,.55)'; g.beginPath(); g.ellipse(x, y, w / 2, h / 2, R(), 0, 7); g.fill();
        g.strokeStyle = 'rgba(120,80,50,.6)'; g.lineWidth = 1;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x - w / 3, y - h / 4 + k * h / 4); g.lineTo(x + w / 3, y - h / 4 + k * h / 4); g.stroke(); }
      }
      g.strokeStyle = 'rgba(90,60,40,.45)';
      for (let i = 0; i < 6; i++) { let x = R() * s, y = R() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += R() * 16 - 8; y += R() * 14; g.lineTo(x, y); } g.stroke(); }
    }
  });
}
const sandstoneTex = blockTex('#cfae7c', 'rgba(120,90,55,.55)', 8, false);
const plasterTex = blockTex('#e6d3ae', '', 8, true);
const ochreTex = blockTex('#d2a265', '', 8, true);
const woodPlankTex = canvasTex(128, (g, s) => {
  for (let x = 0; x < s; x += 21) { g.fillStyle = `hsl(25,${35 + R() * 15}%,${22 + R() * 10}%)`; g.fillRect(x, 0, 21, s); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, 0, 2, s); }
  for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(R() * s, R() * s, 1, 6 + R() * 20); }
});
function stripeTex(c1, c2) { return canvasTex(64, (g, s) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * 8, 0, 8, s); } }); }
const DM = {
  sand: new THREE.MeshStandardMaterial({ map: dSandTex, vertexColors: true, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ map: sandstoneTex, roughness: 0.95 }),
  plaster: new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.95 }),
  ochre: new THREE.MeshStandardMaterial({ map: ochreTex, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ map: woodPlankTex, roughness: 0.85 }),
  window: new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.7 }),
  beam: new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.9 }),
  cloth: [stripeTex('#b8322a', '#e8dcc0'), stripeTex('#2a5ab8', '#e8dcc0'), stripeTex('#2f8a3a', '#f0e0a0')].map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide })),
  palmTrunk: new THREE.MeshStandardMaterial({ map: barkTex, color: 0xc8a070, roughness: 1 }),
  palmLeaf: new THREE.MeshStandardMaterial({ color: 0x4f8a2a, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }),
  barrel: new THREE.MeshStandardMaterial({ color: 0x3a5f8a, roughness: 0.5, metalness: 0.6 }),
  barrelRed: new THREE.MeshStandardMaterial({ color: 0x9a2a20, roughness: 0.5, metalness: 0.6 }),
  carPaint: new THREE.MeshStandardMaterial({ color: 0xc8b896, roughness: 0.6, metalness: 0.4 }),
  sill: new THREE.MeshStandardMaterial({ color: 0xd8c8a4, roughness: 0.9 }),
  shutter: new THREE.MeshStandardMaterial({ map: woodPlankTex, roughness: 0.8 }),
  tank: new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5, metalness: 0.3 }),
  ac: new THREE.MeshStandardMaterial({ color: 0xcfd2d4, roughness: 0.5, metalness: 0.4 }),
  mountain: new THREE.MeshStandardMaterial({ color: 0xc49a68, roughness: 1, flatShading: true }),
  water: new THREE.MeshStandardMaterial({ color: 0x2a6a7a, roughness: 0.1, metalness: 0.3 }),
};
const stoneMats = [DM.stone, DM.plaster, DM.ochre];

/* box s UV v metrech → textura se opakuje rovnoměrně na velkých stěnách */
function boxUV(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
/* instancované detaily (okna, dveře, trámy) */
let dInst = null;
function instAdd(kind, x, y, z, sx, sy, sz, ry = 0, col) { (dInst[kind] || (dInst[kind] = [])).push([x, y, z, sx, sy, sz, ry, col]); }
function instFlush() {
  const bx = new THREE.BoxGeometry(1, 1, 1);
  const geos = { window: bx, door: bx, beam: new THREE.CylinderGeometry(0.5, 0.5, 1, 6).rotateX(Math.PI / 2), lintel: bx, sill: bx, shutter: bx, tank: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), ac: bx };
  const mats = { window: DM.window, door: DM.wood, beam: DM.beam, lintel: DM.beam, sill: DM.sill, shutter: DM.shutter, tank: DM.tank, ac: DM.ac };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), s = new V3();
  for (const k in dInst) {
    const arr = dInst[k]; if (!arr.length) continue;
    const im = new THREE.InstancedMesh(geos[k], mats[k], arr.length);
    const cc = new THREE.Color();
    arr.forEach((a, i) => { p.set(a[0], a[1], a[2]); q.setFromEuler(e.set(0, a[6], 0)); s.set(a[3], a[4], a[5]); im.setMatrixAt(i, m4.compose(p, q, s)); if (a[7] !== undefined) im.setColorAt(i, cc.set(a[7])); });
    im.castShadow = k === 'beam' || k === 'tank' || k === 'ac' || k === 'shutter'; im.receiveShadow = true; world.add(im);
  }
}

/* budova: blok s okny, dveřmi a trámy pod střechou */
function bld(x, z, w, d, h, o = {}) {
  const base = Math.min(H(x - w / 2, z - d / 2), H(x + w / 2, z + d / 2), H(x, z)) - 0.4, gy = H(x, z), top = gy + h;
  const mat = o.mat || stoneMats[Math.floor(srnd() * 3)];
  const m = new THREE.Mesh(boxUV(w, top - base, d), mat);
  m.position.set(x, (top + base) / 2, z); solid(m, 'concrete');
  addBox(x, z, w / 2, d / 2, top, 'wall');
  // atika
  const pt = 0.25, ph = 0.6;
  for (const [px, pz, pw, pd] of [[x, z - d / 2 + pt / 2, w, pt], [x, z + d / 2 - pt / 2, w, pt], [x - w / 2 + pt / 2, z, pt, d], [x + w / 2 - pt / 2, z, pt, d]]) {
    if (o.westStairs && px<x) {
      const len = (d-1.8)/2;
      for (const sign of [-1,1]) {
        const part = new THREE.Mesh(boxUV(pt,ph,len),mat);
        part.position.set(px,top+ph/2,z+sign*(len/2+0.9));
        part.castShadow=true; world.add(part);
      }
      continue;
    }
    const a = new THREE.Mesh(boxUV(pw, ph, pd), mat); a.position.set(px, top + ph / 2, pz); a.castShadow = true; world.add(a);
  }
  // fasády: okna, dveře, trámy
  const floors = Math.max(1, Math.floor((h - 0.5) / 3.2));
  const faces = [[0, -1, w, 0], [0, 1, w, Math.PI], [-1, 0, d, Math.PI / 2], [1, 0, d, -Math.PI / 2]];
  let doorDone = !!o.noDoor;
  for (const [nx, nz, len, ry] of faces) {
    const fx = x + nx * (w / 2 + 0.04), fz = z + nz * (d / 2 + 0.04);
    const n = Math.floor(len / 3.2);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5, px = fx + (nz ? t * len : 0), pz = fz + (nx ? t * len : 0);
      for (let f = 0; f < floors; f++) {
        if (f === 0 && !doorDone && srnd() < 0.3) { doorDone = true; instAdd('door', px, gy + 1.2, pz, nz ? 1.4 : 0.12, 2.4, nz ? 0.12 : 1.4); continue; }
        if (srnd() < 0.35) continue;
        const wy = gy + 1.9 + f * 3.2;
        instAdd('window', px, wy, pz, nz ? 0.9 : 0.12, 1.2, nz ? 0.12 : 0.9);
        instAdd('lintel', px + nx * 0.06, wy + 0.68, pz + nz * 0.06, nz ? 1.3 : 0.2, 0.16, nz ? 0.2 : 1.3);
        instAdd('sill', px + nx * 0.08, wy - 0.66, pz + nz * 0.08, nz ? 1.15 : 0.24, 0.1, nz ? 0.24 : 1.15);
        if (srnd() < 0.45) { const sc = [0x2f6a8a, 0x3f7a4a, 0x8a4a2a, 0x6a8aa0, 0x9a7a4a][Math.floor(srnd() * 5)]; for (const sd of [-1, 1]) instAdd('shutter', px + (nz ? sd * 0.72 : nx * 0.1), wy, pz + (nx ? sd * 0.72 : nz * 0.1), nz ? 0.5 : 0.06, 1.25, nz ? 0.06 : 0.5, 0, sc); }
        else if (f > 0 && srnd() < 0.3) instAdd('ac', px + nx * 0.35, wy - 0.95, pz + nz * 0.35, nz ? 0.8 : 0.55, 0.5, nz ? 0.55 : 0.8);
      }
      if (srnd() < 0.7) instAdd('beam', fx + nx * 0.35 + (nz ? t * len : 0), top - 0.45, fz + nz * 0.35 + (nx ? t * len : 0), 0.22, 0.22, 0.9, nx ? Math.PI / 2 : 0);
    }
  }
  // na střeše: nádrž na vodu / klimatizace
  if (!o.noRoof && w > 4 && d > 4 && srnd() < 0.55) {
    const rx = x + sr(-w / 2 + 1.5, w / 2 - 1.5), rz = z + sr(-d / 2 + 1.5, d / 2 - 1.5);
    if (srnd() < 0.6) { instAdd('tank', rx, top + 0.85, rz, 1.3, 1.5, 1.3); addCircle(rx, rz, 0.7, top + 1.6, 'tank'); }
    else { instAdd('ac', rx, top + 0.45, rz, 1.4, 0.9, 1.0); addBox(rx, rz, 0.7, 0.5, top + 0.9, 'ac'); }
  }
  return { top, mat };
}
/* zeď (osy x/z) */
function dWall(x1, z1, x2, z2, h, th = 0.8, mat = DM.stone) {
  const x = (x1 + x2) / 2, z = (z1 + z2) / 2, w = Math.abs(x2 - x1) || th, d = Math.abs(z2 - z1) || th;
  const base = Math.min(H(x1, z1), H(x2, z2), H(x, z)) - 0.4, top = H(x, z) + h;
  const m = new THREE.Mesh(boxUV(w, top - base, d), mat); m.position.set(x, (top + base) / 2, z); solid(m, 'concrete');
  addBox(x, z, w / 2, d / 2, top, 'wall');
}
/* oblouk – dva pilíře s kolizí + překlad bez kolize */
function arch(x, z, horiz, width, h = 5.5, mat = DM.stone) {
  const pw = 1.2, gy = H(x, z);
  for (const s of [-1, 1]) {
    const px = horiz ? x + s * (width / 2 + pw / 2) : x, pz = horiz ? z : z + s * (width / 2 + pw / 2);
    const m = new THREE.Mesh(boxUV(pw, h + 0.4, pw), mat); m.position.set(px, gy + h / 2 - 0.2, pz); solid(m, 'concrete');
    addBox(px, pz, pw / 2, pw / 2, gy + h, 'wall');
  }
  const L = width + pw * 2;
  const top = new THREE.Mesh(boxUV(horiz ? L : pw, 1.3, horiz ? pw : L), mat); top.position.set(x, gy + h + 0.25, z); top.castShadow = true; world.add(top); solidMeshes.push(top);
  // klenba (půlkruh)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(width / 2, 0.35, 6, 16, Math.PI), mat); ring.position.set(x, gy + h - width / 2 - 0.1, z); ring.rotation.y = horiz ? 0 : Math.PI / 2; ring.castShadow = true; world.add(ring);
}
/* schody na střechu (každý schod je kolizní box s výškou → dá se po nich vyjít) */
function stairs(x, z, dirX, dirZ, steps, width = 1.6, stepH = 0.42, stepD = 0.6, mat = DM.stone) {
  const gy = H(x, z);
  for (let i = 0; i < steps; i++) {
    const cx = x + dirX * i * stepD, cz = z + dirZ * i * stepD, top = gy + (i + 1) * stepH;
    const w = dirX ? stepD : width, d = dirZ ? stepD : width;
    const m = new THREE.Mesh(boxUV(w, top - gy + 0.3, d), mat); m.position.set(cx, (top + gy - 0.3) / 2, cz); solid(m, 'concrete');
    const stepBox = addBox(cx, cz, w / 2, d / 2, top, 'stairs');
    if (mat===BD.wood) stepBox.surface='wood';
  }
}
/* sklad – průchozí hala: obvodové zdi s vraty, střecha bez kolize */
function hall(x, z, w, d, h, doors) {
  const t = 0.8, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, gap = 7;
  const side = (key, a, b, fixed, horiz) => {
    if (doors.includes(key)) {
      const mid = (a + b) / 2;
      if (horiz) { dWall(a, fixed, mid - gap / 2, fixed, h, t, DM.ochre); dWall(mid + gap / 2, fixed, b, fixed, h, t, DM.ochre); }
      else { dWall(fixed, a, fixed, mid - gap / 2, h, t, DM.ochre); dWall(fixed, mid + gap / 2, fixed, b, h, t, DM.ochre); }
    } else if (horiz) dWall(a, fixed, b, fixed, h, t, DM.ochre); else dWall(fixed, a, fixed, b, h, t, DM.ochre);
  };
  side('n', x0, x1, z0, true); side('s', x0, x1, z1, true); side('w', z0, z1, x0, false); side('e', z0, z1, x1, false);
  const roof = new THREE.Mesh(boxUV(w + 1, 0.4, d + 1), DM.wood); roof.position.set(x, H(x, z) + h + 0.2, z); roof.castShadow = true; roof.receiveShadow = true; world.add(roof); solidMeshes.push(roof);
  for (let i = 1; i < 5; i++) { const b = new THREE.Mesh(boxUV(0.4, 0.5, d), DM.beam); b.position.set(x0 + i * w / 5, H(x, z) + h - 0.25, z); world.add(b); }
  // světlíky
  for (let i = 0; i < 3; i++) { const sky = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 3), new THREE.MeshBasicMaterial({ color: 0xfff4d8 })); sky.position.set(x - w / 4 + i * w / 4, H(x, z) + h - 0.02, z); world.add(sky); }
}
const barrels=[],fuelBand=new THREE.MeshBasicMaterial({color:0xffc833});
function barrel(x, z, red) {
  const gy = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 14), red ? DM.barrelRed : DM.barrel);
  m.position.set(x, gy + 0.6, z); solid(m, 'metal');
  const collider=addCircle(x,z,.45,gy+1.2,'barrel');
  if(red){
    m.userData.fuel=barrels.length;
    barrels.push({m,collider,spent:false});
    for(const y of [-.38,.38]){
      const band=new THREE.Mesh(new THREE.CylinderGeometry(.431,.431,.08,16),fuelBand);
      band.position.y=y;m.add(band);
    }
  }
}
function palm(x, z) {
  const gy = H(x, z), h = sr(6, 9), lean = sr(-0.25, 0.25), dir = sr(0, 6);
  let px = x, pz = z, py = gy;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2 - i * 0.012, 0.26 - i * 0.012, h / 6 + 0.05, 8), DM.palmTrunk);
    const k = i / 6; const ox = Math.cos(dir) * lean * k * k * 3, oz = Math.sin(dir) * lean * k * k * 3;
    seg.position.set(x + ox, gy + (i + 0.5) * h / 6, z + oz); seg.castShadow = true; world.add(seg); px = x + ox; pz = z + oz; py = gy + h;
  }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + sr(0, 0.3), leaf = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.6, 4, 1), DM.palmLeaf);
    leaf.scale.set(1, 1, 0.15); leaf.position.set(px + Math.cos(a) * 1.5, py - 0.3, pz + Math.sin(a) * 1.5);
    leaf.rotation.set(0, -a, 0); leaf.rotateZ(Math.PI / 2 + 0.35); leaf.castShadow = true; world.add(leaf);
  }
  addCircle(x, z, 0.3, 999, 'tree');
}
function stall(x, z, rot) {
  const gy = H(x, z), g = new THREE.Group(), cloth = DM.cloth[Math.floor(srnd() * 3)];
  for (const sx of [-1.3, 1.3]) for (const sz of [-0.9, 0.9]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), DM.beam); p.position.set(sx, 1.3, sz); g.add(p); }
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.3), cloth); roof.rotation.x = -Math.PI / 2 + 0.18; roof.position.y = 2.6; roof.castShadow = true; g.add(roof);
  const counter = new THREE.Mesh(boxUV(2.6, 0.9, 0.9), DM.wood); counter.position.set(0, 0.45, 0.5); counter.castShadow = true; g.add(counter); solidMeshes.push(counter); counter.userData.surf = 'wood';
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), new THREE.MeshStandardMaterial({ color: [0xff8a20, 0xd02020, 0x80c020, 0xf0d040][i] })); f.position.set(-0.9 + i * 0.6, 0.98, 0.5); g.add(f); }
  g.position.set(x, gy, z); g.rotation.y = rot; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5, ox = Math.sin(rot) * 0.5, oz = Math.cos(rot) * 0.5;
  addBox(x + ox, z + oz, swap ? 0.45 : 1.3, swap ? 1.3 : 0.45, gy + 0.9, 'crate');
}
function dCar(x, z, rot) {
  const g = new THREE.Group(), y = H(x, z);
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; m.userData.surf = 'metal'; g.add(m); solidMeshes.push(m); return m; };
  const paint = R() < 0.5 ? DM.carPaint : M.burnt;
  add(new THREE.BoxGeometry(4.2, 0.85, 1.9), paint, 0, 0.72, 0);
  add(new THREE.BoxGeometry(2.2, 0.7, 1.7), paint, -0.25, 1.48, 0);
  add(new THREE.BoxGeometry(2.0, 0.55, 1.72), M.glassDark, -0.25, 1.5, 0);
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14); wg.rotateX(Math.PI / 2);
  for (const sx of [-1.35, 1.35]) for (const sz of [-0.9, 0.9]) add(wg, M.tire, sx, 0.33, sz);
  g.position.set(x, y - 0.05, z); g.rotation.y = rot; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 0.95 : 2.1, swap ? 2.1 : 0.95, y + 1.85, 'car');
}
function well(x, z) {
  const gy = H(x, z);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 1.1, 20, 1, true), DM.stone); ring.material = DM.stone; ring.position.set(x, gy + 0.55, z); solid(ring, 'concrete');
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.2, 6, 24), DM.stone); rim.rotation.x = Math.PI / 2; rim.position.set(x, gy + 1.1, z); world.add(rim);
  const wtr = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), DM.water); wtr.rotation.x = -Math.PI / 2; wtr.position.set(x, gy + 0.7, z); world.add(wtr);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(boxUV(0.3, 3.2, 0.3), DM.wood); p.position.set(x + s * 2.2, gy + 1.6, z); solid(p, 'wood'); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.8, 6), DM.beam); bar.rotation.z = Math.PI / 2; bar.position.set(x, gy + 3.1, z); world.add(bar);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.4, 4), DM.wood); roof.position.set(x, gy + 3.9, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; world.add(roof);
  addCircle(x, z, 2.4, gy + 1.1, 'well');
}

function genDesert() {
  dInst = { window: [], door: [], beam: [] };
  const cA = new THREE.Color(0xf2dcae), cB = new THREE.Color(0xdcbf8a), cC = new THREE.Color(0xc9a46f);
  terrain = makeTerrain(620, 124, DM.sand, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.07 + Math.cos(z * 0.05) * 2));
    if (Math.max(Math.abs(x), Math.abs(z)) < 90 && Math.sin(x * 0.03) * Math.cos(z * 0.035) > 0.6) c.lerp(cC, 0.4);
    c.offsetHSL(0, 0, (R() - 0.5) * 0.03);
  });
  // hradby a nárožní věže
  const B = 90;
  dWall(-B, -B, B, -B, 7, 1.6); dWall(-B, B, B, B, 7, 1.6); dWall(-B, -B, -B, B, 7, 1.6); dWall(B, -B, B, B, 7, 1.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bld(sx * (B - 3), sz * (B - 3), 8, 8, 12, { mat: DM.stone, noDoor: true });

  // --- náměstí se studnou a čtyřmi oblouky ---
  bld(-13, -27, 16, 10, 6); bld(13, -27, 16, 10, 6.5);
  bld(-13, 27, 16, 10, 5.5); bld(13, 27, 16, 10, 6);
  bld(-27, -13, 10, 16, 6); bld(-27, 13, 10, 16, 7);
  bld(27, -13, 10, 16, 7); bld(27, 13, 10, 16, 5);
  const c1 = bld(-27, -27, 10, 10, 9, {westStairs:true}), c2 = bld(27, 27, 10, 10, 9);
  bld(27, -27, 10, 10, 8); bld(-27, 27, 10, 10, 8);
  stairs(-32.8, -15.45, 0, -1, 22, 1.6, (c1.top-H(-32.8,-15.45))/22, 0.55); // na věž SZ (z náměstí)
  arch(0, -22, true, 8.6); arch(0, 22, true, 8.6); arch(-22, 0, false, 8.6); arch(22, 0, false, 8.6);
  well(0, 0);
  palm(-14, -14); palm(14, -14); palm(-14, 14); palm(14, 14);
  stall(-12, 6, Math.PI / 2); stall(12, -6, -Math.PI / 2);
  crate(7, 12); crate(8.2, 12, 2); barrel(-8, -12); barrel(-7, -13, true);
  sandbags(-6, 16, 4, true); sandbags(6, -16, 4, true);

  // --- hlavní ulice na sever ---
  bld(-15, -42, 18, 12, 6); bld(-15, -60, 18, 12, 8);
  bld(15, -44, 18, 14, 7); const eastRoof = bld(15, -61, 18, 10, 5.5, {westStairs:true});
  stairs(5.3, -53.2, 0, -1, 14, 1.4, (eastRoof.top-H(5.3,-53.2))/14); // na střechu východní budovy
  arch(0, -52, true, 11.6, 6.5, DM.plaster);
  dCar(-3, -40, 0.1); crate(4.5, -47); crate(4.5, -48.3, 2); barrel(-4.5, -63); barrel(-4.8, -64.3, true);
  // severní dvůr
  sandbags(-12, -75, 6, true); sandbags(12, -75, 6, true); sandbags(0, -82, 5, true);
  crate(-25, -80, 2); crate(-26.3, -80); crate(25, -78); crate(25, -79.3, 2);
  dCar(-40, -76, Math.PI / 2); barrel(38, -82); barrel(39.2, -81, true); barrel(37, -80.5);
  palm(-6, -72); palm(30, -70);
  wall(-48, -74, 8, false, 3); wall(48, -74, 8, false, 3);

  // --- staré město (západ) – bloky domků s úzkými uličkami ---
  for (let gx = -82; gx <= -40; gx += 11) for (let gz = -82; gz <= 82; gz += 11) {
    if (gx > -45 && Math.abs(gz) < 40) continue;          // u náměstí nech prostor
    if (srnd() < 0.22) { if (srnd() < 0.5) crate(gx, gz, srnd() < 0.5 ? 2 : 1); else palm(gx, gz); continue; }
    const w = sr(6.5, 7.4), d = sr(6.5, 7.4), h = sr(3.8, 7.5);
    bld(gx, gz, w, d, h);
    if (h < 5.5 && srnd() < 0.35) stairs(gx + w / 2 + 0.5, gz - d / 2 + 0.6, 0, 1, Math.floor(h / 0.42), 1.1);
  }
  for (let i = 0; i < 14; i++) { const x = sr(-86, -36), z = sr(-86, 86); if (spotFree(x, z, 1)) barrel(x, z, srnd() < 0.3); }
  // průchod ze starého města na náměstí
  sandbags(-40, -6, 3, false); sandbags(-40, 6, 3, false);

  // --- východní dvůr s havarovaným UFO ---
  dWall(36, -40, 36, -6, 3.2); dWall(36, 6, 36, 40, 3.2);
  dWall(36, -40, 88, -40, 3.2, 0.8); dWall(36, 40, 88, 40, 3.2, 0.8);
  ufoWreck(62, 0);
  crystalCluster(52, -18); crystalCluster(74, 20); crystalCluster(70, -24);
  crate(46, 14); crate(46, 15.3, 2); crate(47.3, 14); crate(80, -8, 2); crate(80, -9.3);
  sandbags(44, -8, 4, false); sandbags(52, 28, 5, true); barrel(84, 30); barrel(83, 31.2, true);
  // --- sklady (SV a JV) ---
  hall(62, -64, 40, 28, 8, ['w', 's']);
  hall(62, 64, 40, 28, 8, ['w', 'n']);
  for (const sz of [-1, 1]) {
    crate(54, sz * 60, 2); crate(55.3, sz * 60, 2); crate(54, sz * 61.3); crate(70, sz * 66, 2); crate(70, sz * 64.7);
    crate(76, sz * 58); barrel(48, sz * 72); barrel(49.2, sz * 71, true); barrel(78, sz * 74);
    dCar(66, sz * 56, 0);
  }

  // --- trh na jihu (spawn hráče) ---
  bld(-24, 50, 14, 16, 6); bld(24, 50, 14, 16, 6.5);
  for (let i = 0; i < 4; i++) { stall(-9, 42 + i * 8, Math.PI / 2); stall(9, 42 + i * 8, -Math.PI / 2); }
  palm(-14, 76); palm(14, 76); palm(-34, 70); palm(34, 70);
  crate(-30, 82, 2); crate(-28.7, 82); crate(30, 82); barrel(22, 72); barrel(23.2, 73, true); dCar(40, 80, Math.PI / 2);
  bld(-40, 30, 8, 10, 5);

  // --- okolí: duny a hory ---
  // Zachovat pozice palem a následných dekorací ze stejného seedu.
  for(let i=0;i<26*5;i++)srnd();
  for (let i = 0; i < 30; i++) { const a = sr(0, 6.28), d = sr(100, 200); palm(Math.cos(a) * d, Math.sin(a) * d); colliders.pop(); mapMarks.pop(); }
  instFlush();
}

/* =====================================================================
   VÝBĚR MAPY
   ===================================================================== */
const starsPts = sky.children.find((c) => c.isPoints);
const MAPS = {
  park: {
    name: 'PARK – NOC', sub: 'braň park za každou cenu', h: Hpark, tgrid: [640, 160], bound: 185, gen: genPark, spawn: [0, 0, Math.PI], droneH: [6, 9],
    look: { sky: [0x03040c, 0x120f2a, 0x1d1834], glow: 0x0f3b2c, stars: true, fog: [0x202c40, 0.009], exposure: 1.2, sun: [0xb9d3ff, 2.8], sunDir: [-70, 130, -60], disc: [0xdfe6ff, 0x8899ff, 30], hemi: [0x91a9df, 0x273b32, 0.95], bloom: [0.65, 0.85], beam: 1 },
  },
  desert: {
    name: 'POUŠTNÍ MĚSTO – DEN', sub: 'udrž město do posledního muže', h: Hdesert, tgrid: [620, 124], bound: 88.5, gen: genDesert, spawn: [0, 80, 0], droneH: [11, 14],
    look: { sky: [0x2f6fc4, 0x86b6e6, 0xe9d8b4], glow: 0x000000, stars: false, fog: [0xe8cda3, 0.0065], exposure: 1.05, sun: [0xffe6bd, 3.8], sunDir: [70, 120, 45], disc: [0xfffbe8, 0xffe7b0, 22], hemi: [0xb6d5ff, 0xb58a58, 0.9], bloom: [0.28, 0.97], beam: 0.5 },
  },
};
let MAP = MAPS.park;
let navDirty = true;
/* okolní světlo z oblohy (odrazy na kovu, měkčí stíny postav) */
const envPm = new THREE.PMREMGenerator(renderer);
const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, sdir: { value: new V3() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 ground; uniform vec3 sun; uniform vec3 sdir; varying vec3 vP;\n' +
    'void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, ground, smoothstep(0.0, 0.25, -h));\n' +
    ' c += sun * (pow(max(dot(vP, sdir), 0.0), 24.0) * 6.0 + pow(max(dot(vP, sdir), 0.0), 3.0) * 0.4); gl_FragColor = vec4(c, 1.0); }',
}));
const envScene = new THREE.Scene(); envScene.add(envSky);
let envRT = null;
function buildEnv(L) {
  const u = envSky.material.uniforms;
  u.top.value.setHex(L.sky[0]); u.mid.value.setHex(L.sky[2]).lerp(new THREE.Color(L.fog[0]), 0.5); u.ground.value.setHex(L.hemi[1]).multiplyScalar(0.8);
  u.sun.value.setHex(L.sun[0]).multiplyScalar(L.stars ? 0.15 : 1); u.sdir.value.set(...L.sunDir).normalize();
  if (envRT) envRT.dispose();
  envRT = envPm.fromScene(envScene, 0.02); scene.environment = envRT.texture; scene.environmentIntensity = L.env ?? 1.0;
}
function applyLook(L) {
  buildEnv(L);
  skyMat.uniforms.top.value.setHex(L.sky[0]); skyMat.uniforms.mid.value.setHex(L.sky[1]); skyMat.uniforms.bottom.value.setHex(L.sky[2]); skyMat.uniforms.glow.value.setHex(L.glow);
  if (starsPts) starsPts.visible = L.stars;
  scene.fog.color.setHex(L.fog[0]); scene.fog.density = L.fog[1];
  renderer.toneMappingExposure = L.exposure;
  moon.color.setHex(L.sun[0]); moon.intensity = L.sun[1]; MOON_OFF.set(...L.sunDir);
  moonDisc.material.color.setHex(L.disc[0]); moonGlow.material.color.setHex(L.disc[1]); moonDisc.scale.setScalar(L.disc[2] / 30);
  moonDisc.position.copy(MOON_OFF).normalize().multiplyScalar(900); moonGlow.position.copy(moonDisc.position);
  hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2];
  bloom.strength = L.bloom[0]; bloom.threshold = L.bloom[1];
  motherBeam.userData.k = L.beam;
}
function loadMap(id) {
  if (!MAPS[id]) id = 'park';
  MAP = MAPS[id]; MAP.id = id;
  world.traverse((o) => { if(o.isInstancedMesh)o.dispose(); if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  world.clear(); barrels.length=0;
  colliders.length = 0; solidMeshes.length = 0; mapMarks.length = 0; crystals.length = 0; flickerLamps.length = 0; fireEmitters.length = 0;
  curH = MAP.h; BOUND = MAP.bound; TGRID = MAP.tgrid || null;
  srnd = mulberry32({ park: 20261212, desert: 4242, base: 777 }[id] || 1);
  worldAnims.length = 0; EXTRA_POS.length = 0;
  MAP.gen();
  if (MAP.detail) MAP.detail();
  const extra=id==='park'?[[10,7],[-11,-6],[22,-10],[-24,14],[8,-13],[-8,14]]:
    id==='mall'?[[7.9,21],[-7.9,-21],[18,-8],[-18,8]]:
    id==='zahrada'?[[-12.5,18],[14.5,-9.5],[21,1.6],[-9.5,-14.5],[-19,-12],[6,18.5]]:[];
  for(const [x,z] of extra)if(spotFree(x,z,.65))barrel(x,z,true);
  if(ridgeMaterials[id])mountainRange(id);
  dressMap();
  SFX.setEnv(MAP.id);
  staticShootables = [terrain, ...solidMeshes];
  applyLook(MAP.look);
  syncPanorama();
  navDirty = true;
}
[crateGeo, trunkGeo, leafGeo, coneGeo, rockGeo, crystalGeo].forEach((g) => (g.userData.shared = true));

/* =====================================================================
   MAPA 3: ZÁKLADNA V KAŇONU (západ slunce) — letecký úder
   ===================================================================== */
function Hbase(x, z) {
  let h = Math.sin(x * 0.07) * Math.cos(z * 0.06) * 0.15 + Math.sin(x * 0.21 + z * 0.13) * 0.05;
  const c = Math.hypot(x / 24, z / 19);
  if (c < 1.4) { const k = Math.min(1, (1.4 - c) / 0.6); h -= 1.9 * k * k * (3 - 2 * k); }    // sníženina uprostřed
  const r = Math.max(Math.abs(x) / 58, Math.abs(z) / 76);
  if (r > 1) h += Math.min(40, (r - 1) * 90) + Math.sin(x * 0.2) * Math.cos(z * 0.17) * 2;  // stěny kaňonu
  return h;
}
const milConcreteTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#bdb8ad'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = (140 + R() * 80) | 0; g.fillStyle = `rgba(${v},${v},${v - 6},.3)`; g.fillRect(R() * s, R() * s, 2, 2); }
  g.strokeStyle = 'rgba(60,60,60,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
  for (let i = 0; i < 6; i++) { const x = R() * s; const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(80,65,50,.18)'); g.fillStyle = gr; g.fillRect(x, s * 0.5, 6 + R() * 18, s * 0.5); }
  for (const [x, y] of [[20, 20], [s - 20, 20], [20, s / 2 + 20], [s - 20, s / 2 + 20]]) { g.fillStyle = 'rgba(30,30,30,.6)'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
});
const grateTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#2a2c2e'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#6b6f73'; g.lineWidth = 3;
  for (let i = 0; i <= s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(140,80,40,${R() * 0.3})`; g.fillRect(R() * s, R() * s, 3, 3); }
});
const hazardTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#e8b21c'; g.fillRect(0, 0, s, s); g.fillStyle = '#151515';
  for (let i = -s; i < s * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - s, s); g.lineTo(i - s, s); g.closePath(); g.fill(); }
  for (let i = 0; i < 800; i++) { g.fillStyle = `rgba(80,60,40,${R() * 0.3})`; g.fillRect(R() * s, R() * s, 2, 2); }
});
function corrTex(base) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(0,0,0,.28)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = gr; g.fillRect(x, 0, 16, s); }
    for (let i = 0; i < 30; i++) { const x = R() * s, y = R() * s, r = 5 + R() * 25; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(120,60,20,.55)'); gr.addColorStop(1, 'rgba(120,60,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
    for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(220,220,210,.25)'; g.lineWidth = 1; g.beginPath(); const x = R() * s, y = R() * s; g.moveTo(x, y); g.lineTo(x + R() * 30 - 15, y + R() * 10); g.stroke(); }
  });
}
const rockTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#8a6a4c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) { const d = R() < 0.5; g.fillStyle = d ? 'rgba(70,50,35,.18)' : 'rgba(190,150,110,.16)'; g.fillRect(0, R() * s, s, 2 + R() * 8); }
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.15})`; g.fillRect(R() * s, R() * s, 2, 2); }
});
const dirtTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#c8b89c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(90,70,50,${R() * 0.25})` : `rgba(255,245,225,${R() * 0.2})`; g.fillRect(R() * s, R() * s, 1 + R() * 3, 1 + R() * 3); }
  for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(70,55,40,.07)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, R() * s); g.bezierCurveTo(s * 0.3, R() * s, s * 0.6, R() * s, s, R() * s); g.stroke(); }
}, 80);
const BM = {
  ground: new THREE.MeshStandardMaterial({ map: dirtTex, vertexColors: true, roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ map: milConcreteTex, roughness: 0.9 }),
  grate: new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.5, metalness: 0.7 }),
  hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.7 }),
  rock: new THREE.MeshStandardMaterial({ map: rockTex, roughness: 1, flatShading: true }),
  rail: new THREE.MeshStandardMaterial({ color: 0xd0a020, roughness: 0.5, metalness: 0.6 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: 0.45, metalness: 0.8 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x4d5536, roughness: 0.7, metalness: 0.3 }),
  cont: [corrTex('#6d7a4a'), corrTex('#8a3a2a'), corrTex('#2f5a7a'), corrTex('#b07a2a')].map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.4 })),
  lampRed: new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }),
  button: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff0000, emissiveIntensity: 1.2, roughness: 0.3 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x1f8a4a }),
};

/* plošina, pod kterou se dá projít (kolize má spodek) */
function platform(x, z, w, d, top, mat = BM.grate, thick = 0.3) {
  const m = new THREE.Mesh(boxUV(w, thick, d, 1.5), mat); m.position.set(x, top - thick / 2, z); solid(m, 'metal');
  const c = addBox(x, z, w / 2, d / 2, top, 'platform'); c.bottom = top - thick;
  return c;
}
function rail(x1, z1, x2, z2, y) {
  const len = Math.hypot(x2 - x1, z2 - z1), m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len), BM.rail);
  m.position.set((x1 + x2) / 2, y + 1, (z1 + z2) / 2); m.lookAt(x2, y + 1, z2); world.add(m);
  for (let t = 0; t <= len; t += 2) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), BM.rail); p.position.set(x1 + (x2 - x1) * t / len, y + 0.5, z1 + (z2 - z1) * t / len); world.add(p); }
}
function post(x, z, top, r = 0.18) {
  const gy = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, top - gy + 0.3, 8), BM.steel); m.position.set(x, (top + gy - 0.3) / 2, z); solid(m, 'metal');
  addCircle(x, z, r, top - 0.31, 'post');
}
function cwall(x1, z1, x2, z2, h, th = 0.8) { dWall(x1, z1, x2, z2, h, th, BM.concrete); }
/* budova základny: místnost se dveřmi, střecha je pochozí plošina */
function room(x, z, w, d, h, doors, shelterList) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, gap = 3.2, gy = H(x, z), top = gy + h;
  const side = (key, a, b, fixed, horiz) => {
    const ds = doors.filter((dd) => dd[0] === key).map((dd) => dd[1]).sort((p, q) => p - q);
    let cur = a;
    for (const pos of ds) { const mid = (horiz ? x0 : z0) + pos; if (horiz) cwall(cur, fixed, mid - gap / 2, fixed, h); else cwall(fixed, cur, fixed, mid - gap / 2, h); cur = mid + gap / 2;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(horiz ? gap + 0.4 : 1, 0.35, horiz ? 1 : gap + 0.4), BM.hazard); fr.position.set(horiz ? mid : fixed, gy + 2.9, horiz ? fixed : mid); world.add(fr); }
    if (horiz) cwall(cur, fixed, b, fixed, h); else cwall(fixed, cur, fixed, b, h);
  };
  side('n', x0, x1, z0, true); side('s', x0, x1, z1, true); side('w', z0, z1, x0, false); side('e', z0, z1, x1, false);
  const roof = new THREE.Mesh(boxUV(w + 0.4, 0.4, d + 0.4), BM.concrete); roof.position.set(x, top + 0.2, z); solid(roof, 'concrete');
  const c = addBox(x, z, w / 2 + 0.2, d / 2 + 0.2, top + 0.4, 'roof'); c.bottom = top;
  // zábradlí po obvodu střechy
  rail(x0, z0, x1, z0, top + 0.4); rail(x0, z1, x1, z1, top + 0.4); rail(x0, z0, x0, z1, top + 0.4); rail(x1, z0, x1, z1, top + 0.4);
  // strop uvnitř – světla
  for (let i = 0; i < 2; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff0d0 })); l.position.set(x - w / 4 + i * w / 2, top - 0.05, z); world.add(l); }
  shelterList.push([x0, x1, z0, z1, top]);
  return top + 0.4;
}
function container(x, z, rotated, stack = 1) {
  const gy = H(x, z), w = rotated ? 2.4 : 6, d = rotated ? 6 : 2.4, mat = BM.cont[Math.floor(srnd() * BM.cont.length)];
  for (let i = 0; i < stack; i++) {
    const m = new THREE.Mesh(boxUV(w, 2.6, d, 2.6), i ? BM.cont[Math.floor(srnd() * BM.cont.length)] : mat);
    m.position.set(x, gy - 0.05 + 1.3 + i * 2.6, z); solid(m, 'metal');
  }
  addBox(x, z, w / 2, d / 2, gy - 0.05 + 2.6 * stack, 'container');
}
function barrier(x, z, horiz) {
  const gy = H(x, z), w = horiz ? 3 : 0.7, d = horiz ? 0.7 : 3;
  const m = new THREE.Mesh(boxUV(w, 1.1, d, 1.5), BM.concrete); m.position.set(x, gy + 0.5, z); solid(m, 'concrete');
  const s = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.18, d + 0.02), BM.hazard); s.position.set(x, gy + 0.75, z); world.add(s);
  addBox(x, z, w / 2, d / 2, gy + 1.05, 'barrier');
}
function tank(x, z, rot) {
  const g = new THREE.Group(), gy = H(x, z);
  const add = (geo, mat, px, py, pz, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; m.userData.surf = 'metal'; g.add(m); solidMeshes.push(m); return m; };
  add(new THREE.BoxGeometry(3.4, 1.1, 6.4), M.burnt, 0, 0.9, 0);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.7, 1.0, 6.8), BM.steel, s * 1.85, 0.55, 0);
  add(new THREE.CylinderGeometry(1.25, 1.4, 0.8, 10), M.burnt, 0, 1.85, -0.4, 0.4);
  const barrel = add(new THREE.CylinderGeometry(0.12, 0.14, 4, 10), BM.steel, 0, 2.0, -2.6); barrel.rotation.x = Math.PI / 2 - 0.08;
  g.position.set(x, gy - 0.1, z); g.rotation.y = rot; g.rotation.z = 0.05; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 3.3 : 2.2, swap ? 2.2 : 3.3, gy + 1.5, 'car');
  fireEmitters.push({ pos: new V3(x, gy + 2.3, z), size: 0.8, t: 0 });
}
/* Půdorys ve výšce postavy rozdělíme podél stěny kaňonu. */
function rockFootprint(m, side) {
  // Skalní kulisy nesmějí zasahovat do lávek a strážních věží.
  const axis = side < 2 ? 'x' : 'z', sign = Math.sign(m.position[axis]);
  const bounds = new THREE.Box3().setFromObject(m, true);
  const inner = sign > 0 ? bounds.min[axis] : -bounds.max[axis];
  m.position[axis] += sign * Math.max(0, (side < 2 ? 52 : 69) - inner);
  m.updateMatrixWorld(true);
  const pos = m.geometry.attributes.position, a = new V3(), b = new V3(), p = new V3(), pts = [];
  for (let i = 0; i < pos.count; i += 3) for (let k = 0; k < 3; k++) {
    a.fromBufferAttribute(pos, i + k).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pos, i + (k + 1) % 3).applyMatrix4(m.matrixWorld);
    for (let t = 0; t <= 1; t += 0.125) { p.lerpVectors(a, b, t); const g = H(p.x, p.z); if (p.y > g + 0.2 && p.y < g + 1.9) pts.push([p.x, p.z]); }
  }
  if (!pts.length) return;
  const along = side < 2 ? 1 : 0;
  const min = Math.min(...pts.map(p=>p[along])), max = Math.max(...pts.map(p=>p[along]));
  const n = Math.max(1,Math.ceil((max-min)/3)), size = (max-min)/n;
  for (let i=0; i<n; i++) {
    const start = min + i*size;
    const strip = pts.filter(p => p[along]>=start-0.8 && p[along]<=start+size+0.8);
    if (!strip.length) continue;
    const edge = Math.min(...strip.map(p=>sign*p[1-along]));
    const outer = side < 2 ? 59 : 77;
    if (edge >= outer) continue;
    const mid = sign*(outer+edge)/2, half = (outer-edge)/2, center = start+size/2;
    if (side < 2) addBox(mid,center,half,size/2+0.01,999,'cliff');
    else addBox(center,mid,size/2+0.01,half,999,'cliff');
  }
}
function cliffRocks() {
  for (let i = 0; i < 70; i++) {
    const side = i % 4, t = sr(-1, 1);
    const x = side === 0 ? sr(60, 66) : side === 1 ? sr(-66, -60) : t * 64, z = side === 2 ? sr(78, 84) : side === 3 ? sr(-84, -78) : t * 82;
    const m = new THREE.Mesh(rockGeo, BM.rock); const s = sr(5, 11);
    m.scale.set(s * sr(0.8, 1.4), s * sr(1.2, 2.4), s * sr(0.8, 1.4)); m.position.set(x, H(x, z) - 2, z); m.rotation.set(sr(0, 1), sr(0, 6), sr(0, 1)); m.castShadow = true; m.receiveShadow = true; m.userData.surf = 'rock'; world.add(m); solidMeshes.push(m);
    rockFootprint(m, side); // balvan u stěny kaňonu – postavy do něj nevejdou
  }
  for(let i=0;i<20*4;i++)srnd(); // zachovat seed mapy
}

/* ---------- letecký úder ---------- */
const AIR = { state: 'ready', t: 0, cd: 0, x: 0, z: 0, near: false, shelters: [], jets: [], bombT: 0, sirenT: 0, button: null, lamp: null };
function inShelter(p) {
  for (const [x0, x1, z0, z1, top] of AIR.shelters) if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y < top) return true;
  return false;
}
function buildJet() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 12, 10), BM.steel); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 10), BM.steel); nose.rotation.x = -Math.PI / 2; nose.position.z = -7.5; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(13, 0.2, 3.5), BM.steel); wing.position.z = 0.8; g.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 2), BM.steel); tail.position.set(0, 1.4, 5); g.add(tail);
  const ex = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false })); ex.position.z = 6.2; g.add(ex);
  g.visible = false; scene.add(g); return g;
}
function triggerAirstrike() {
  if (AIR.state !== 'ready') return;
  if (isClient()) { wsSend({ t: 'air' }); return; }
  if (isHost()) bcast({ t: 'air', s: 'siren' });
  AIR.state = 'siren'; AIR.t = 10; AIR.sirenT = 0;
  showCenter('LETECKÝ ÚDER ZA 10 s', 'ukryj se pod střechou!', 3);
  addKillFeed('📡 Letecký úder vyžádán', false);
}
function updateAirstrike(dt) {
  if (!MAP || MAP.id !== 'base') { AIR.near = false; return; }
  AIR.near = !P.dead && Math.hypot(P.pos.x - AIR.x, P.pos.z - AIR.z) < 2.4;
  if (AIR.near && AIR.state === 'ready' && keys.KeyE) { keys.KeyE = false; triggerAirstrike(); }
  if (isClient()) { // stav řídí hostitel – tady jen vizuál
    if (AIR.lamp) AIR.lamp.color.setHex(AIR.state === 'ready' ? 0x30ff60 : (Math.sin(G.time * 12) > 0 ? 0xff2020 : 0x400000));
    if (AIR.state === 'siren') { AIR.sirenT -= dt; if (AIR.sirenT <= 0) { AIR.sirenT = 1; SFX.siren(); } }
    for (const j of AIR.jets) if (j.visible) { j.position.z -= j.userData.v * dt; if (j.position.z < -250) j.visible = false; }
    return;
  }
  if (AIR.lamp) AIR.lamp.color.setHex(AIR.state === 'ready' ? 0x30ff60 : (Math.sin(G.time * 12) > 0 ? 0xff2020 : 0x400000));
  if (AIR.state === 'siren') {
    AIR.t -= dt; AIR.sirenT -= dt;
    if (AIR.sirenT <= 0) { AIR.sirenT = 1; SFX.siren(); }
    if (AIR.t <= 0) {
      AIR.state = 'strike'; AIR.t = 4; AIR.bombT = 0.6;
      if (!AIR.jets.length) for (let i = 0; i < 3; i++) AIR.jets.push(buildJet());
      AIR.jets.forEach((j, i) => { j.visible = true; j.position.set(-25 + i * 25, 55 + i * 4, 180 + i * 12); j.userData.v = 140; });
      SFX.jet();
    }
  } else if (AIR.state === 'strike') {
    AIR.t -= dt; AIR.bombT -= dt;
    for (const j of AIR.jets) { j.position.z -= j.userData.v * dt; j.rotation.z = Math.sin(G.time * 2) * 0.05; if (j.position.z < -250) j.visible = false; }
    while (AIR.bombT <= 0 && AIR.t > 0.4) {
      AIR.bombT += 0.05;
      const outside = enemies.filter((e) => !e.dead && !inShelter(e.g.position));
      for (let k = 0; k < 20; k++) {
        let x = rand(-54, 54), z = rand(-72, 72);
        if (outside.length && R() < 0.5) { const e = pick(outside); x = e.g.position.x + rand(-3, 3); z = e.g.position.z + rand(-3, 3); }
        const p = new V3(x, H(x, z) + 0.3, z);
        if (inShelter(new V3(x, H(x, z) + 1, z))) continue;
        explodeAt(p, 7.5, 280, 'strike', 'fire'); break;
      }
    }
    if (AIR.t <= 0) { AIR.state = 'cooldown'; AIR.cd = 90; AIR.jets.forEach((j) => (j.visible = false)); }
  } else if (AIR.state === 'cooldown') { AIR.cd -= dt; if (AIR.cd <= 0) { AIR.state = 'ready'; addKillFeed('📡 Letecký úder je opět připraven', false); } }
}
function resetAirstrike() { AIR.state = 'ready'; AIR.t = 0; AIR.cd = 0; AIR.jets.forEach((j) => (j.visible = false)); }

function genBase() {
  AIR.shelters = []; dInst = { window: [], door: [], beam: [] };
  const cA = new THREE.Color(0xd6c3a0), cB = new THREE.Color(0xb39c78), cR = new THREE.Color(0x8a6a4c);
  terrain = makeTerrain(560, 140, BM.ground, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.09 + Math.cos(z * 0.07) * 2));
    const r = Math.max(Math.abs(x) / 58, Math.abs(z) / 76); if (r > 0.98) c.lerp(cR, Math.min(1, (r - 0.98) * 6));
    c.offsetHSL(0, 0, (R() - 0.5) * 0.03);
  });
  cliffRocks();
  // neviditelné hranice kaňonu
  addBox(-61, 0, 2, 90, 99, 'cliff'); addBox(61, 0, 2, 90, 99, 'cliff'); addBox(0, -79, 64, 2, 99, 'cliff'); addBox(0, 79, 64, 2, 99, 'cliff');

  // --- severní a jižní základna (zrcadlově) ---
  for (const s of [-1, 1]) {
    const zc = s * 60;
    const top = room(0, zc, 28, 14, 5, s < 0 ? [['s', 7], ['s', 21], ['w', 7]] : [['n', 7], ['n', 21], ['e', 7]], AIR.shelters);
    stairs(15.4, zc - s * 6.5, 0, s, 12, 1.8, (top - H(15.4, zc)) / 12, 0.6, BM.concrete); // venkovní schody na střechu
    // vedlejší sklad + kontejnery
    room(-24, zc + s * 2, 10, 10, 4, s < 0 ? [['s', 5], ['e', 5]] : [['n', 5], ['w', 5]], AIR.shelters);
    container(24, zc - s * 3, true); container(30, zc - s * 1, true, 2); container(-36, zc - s * 10, false);
    // pytle s pískem na střeše
    sandbags(-12, zc - s * 10.5, 4, true); sandbags(12, zc - s * 10.5, 4, true);
    // anténa a radar
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8, 6), BM.steel); ant.position.set(-11, top + 4, zc - s * 4); world.add(ant);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), BM.steel); dish.position.set(6, top + 1.2, zc - s * 3); dish.rotation.x = s * 0.9; dish.material.side = THREE.DoubleSide; world.add(dish);
    const lp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), BM.lampRed); lp.position.set(-11, top + 8.1, zc - s * 4); world.add(lp);
    // bariéry před základnou
    barrier(-6, zc - s * 13, true); barrier(6, zc - s * 13, true); barrier(-18, zc - s * 16, true); barrier(18, zc - s * 16, true);
  }
  // --- západní lávka podél skály ---
  const cx = -47, ctop = H(-47, 0) + 4.6;
  platform(cx, 0, 3, 92, ctop);
  rail(cx + 1.5, -46, cx + 1.5, 46, ctop);
  for (let z = -44; z <= 44; z += 11) post(cx + 1.4, z, ctop - 0.3);
  for (const zz of [-44, 44, 0]) stairs(-39.2, zz, -1, 0, 11, 2, (ctop - H(-42, zz)) / 11, 0.6, BM.concrete);
  // --- východní bunkr s tlačítkem leteckého úderu ---
  const bx = 47, btop = room(bx, 0, 18, 22, 4.4, [['w', 5], ['w', 17]], AIR.shelters);
  stairs(bx - 9 - 0.6, -13.5, 0, 1, 10, 1.6, (btop - H(bx - 9.6, -10)) / 10, 0.6, BM.concrete);
  const console_ = new THREE.Mesh(boxUV(1.4, 1.1, 0.8, 1), BM.steel); console_.position.set(bx + 6.5, H(bx, 0) + 0.55, 0); solid(console_, 'metal');
  addBox(bx + 6.5, 0, 0.7, 0.4, H(bx, 0) + 1.1, 'console');
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), BM.screen); scr.position.set(bx + 6.08, H(bx, 0) + 1.45, 0); scr.rotation.y = -Math.PI / 2; world.add(scr);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.1, 16), BM.button); btn.position.set(bx + 6.3, H(bx, 0) + 1.15, 0); world.add(btn);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x30ff60, toneMapped: false });
  for (const zz of [-10.6, 10.6]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampMat); l.position.set(bx - 9.2, H(bx, zz) + 3.6, zz > 0 ? 6.6 : -6.6); world.add(l); }
  const signTex = canvasTex(256, (g, s) => { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, s, s / 2); g.fillStyle = '#e8b21c'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('LETECKÝ ÚDER', s / 2, 52); g.font = 'bold 22px Arial'; g.fillText('[E] stiskni tlačítko', s / 2, 92); }, 1, 1);
  signTex.repeat.set(1, 2); const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: signTex })); sign.position.set(bx + 8.55, H(bx, 0) + 2.6, 0); sign.rotation.y = -Math.PI / 2; world.add(sign);
  AIR.x = bx + 5.8; AIR.z = 0; AIR.lamp = lampMat;
  // --- střed kaňonu ---
  tank(-6, 4, 0.7);
  container(14, -14, false); container(-16, 16, false); container(22, 10, true, 2); container(-24, -10, true, 2);
  crate(4, -8, 2); crate(5.2, -8); crate(-10, -22); crate(-11.2, -22, 2); crate(10, 22, 2); crate(11.2, 22);
  barrier(0, -28, true); barrier(0, 28, true); barrier(-30, 0, false); barrier(28, -24, false); barrier(-28, 24, false);
  sandbags(18, -2, 5, false); sandbags(-34, 34, 5, true); sandbags(34, -36, 5, true);
  for (const [x, z, r] of [[26, -40, 0], [-26, 40, 1], [36, 30, 0], [-34, -32, 1], [-14, -36, 0], [14, 36, 1]]) barrel(x, z, r);
  for (let i = 0; i < 10; i++) { const x = sr(-40, 40), z = sr(-40, 40); groundDecal(x, z, sr(1.5, 3.5), M.scorch, sr(0, 6)); }
  instFlush();
}
MAPS.base = {
  name: 'ZÁKLADNA – ZÁPAD SLUNCE', sub: 'udrž základnu · v bunkru je letecký úder', h: Hbase, tgrid: [560, 140], bound: 76, gen: genBase, spawn: [0, 44, 0], droneH: [10, 13],
  look: { sky: [0x392d6c, 0xe87564, 0xffcb87], glow: 0x000000, stars: false, fog: [0xe3aa83, 0.0055], exposure: 1.1, sun: [0xffb477, 3.8], sunDir: [60, 53, -156], disc: [0xffe0b0, 0xffa860, 34], hemi: [0x91a9e0, 0x795b49, 1.05], bloom: [0.4, 0.9], beam: 0.6 },
};
/* =====================================================================
   DETAILY MAP — tráva, cestičky, plot, kamínky, vojenské vybavení
   (volá se z loadMap po vygenerování mapy, MAP.detail)
   ===================================================================== */
const _scM = new THREE.Matrix4(), _scQ = new THREE.Quaternion(), _scE = new THREE.Euler(), _scP = new V3(), _scS = new V3(), _scC = new THREE.Color();
/* instancované detaily bez kolizí: list = [{x, z, y?, s, sx, sy, sz, ry, tx, tz, c}] */
function scatter(geo, mat, list, o = {}) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((a, i) => {
    _scP.set(a.x, a.y ?? H(a.x, a.z) + (o.y || 0), a.z);
    _scQ.setFromEuler(_scE.set(a.tx || 0, a.ry || 0, a.tz || 0));
    const s = a.s || 1; _scS.set(s * (a.sx || 1), s * (a.sy || 1), s * (a.sz || 1));
    im.setMatrixAt(i, _scM.compose(_scP, _scQ, _scS));
    if (a.c !== undefined) im.setColorAt(i, _scC.set(a.c));
  });
  im.castShadow = !!o.shadow; im.receiveShadow = o.receive !== false; im.userData.soft = !o.hard; world.add(im);
  return im;
}
/* trs trávy: několik zahnutých stébel, tmavší u kořene */
function tuftGeo(n = 7, h = 0.5, w = 0.045) {
  const pos = [], col = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R() * 0.6, r = R() * 0.08, hh = h * (0.6 + R() * 0.6), lean = 0.15 + R() * 0.3;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w;
    const mx = bx + dx * lean * hh * 0.35, mz = bz + dz * lean * hh * 0.35, my = hh * 0.55;
    const tx = bx + dx * lean * hh, tz = bz + dz * lean * hh, ty = hh;
    const v = [[bx - px, 0, bz - pz], [bx + px, 0, bz + pz], [mx + px * 0.7, my, mz + pz * 0.7], [mx - px * 0.7, my, mz - pz * 0.7], [tx, ty, tz]];
    const c = [0.55, 0.55, 0.85, 0.85, 1.1];
    for (const t of [[0, 1, 2], [0, 2, 3], [3, 2, 4]]) for (const k of t) { pos.push(...v[k]); col.push(c[k], c[k], c[k]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // normály nahoru → tráva se nesvítí podle natočení stébla (vypadá měkce)
  const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
  return g;
}
const tuftG = tuftGeo(13, 0.42, 0.022), tuftLowG = tuftGeo(7, 0.42, 0.03), tuftDryG = tuftGeo(9, 0.38, 0.03);
const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const pebbleG = new THREE.DodecahedronGeometry(1, 0);
const pebbleMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
const flowerG = new THREE.IcosahedronGeometry(0.07, 0); flowerG.translate(0, 0.32, 0);
const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x111111 });
const bushG = new THREE.IcosahedronGeometry(1, 1);
const bushMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });

/* pás (cesta) po terénu podél lomené čáry */
const gravelTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#9a917c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) { const v = (90 + R() * 110) | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 18},${0.35 + R() * 0.4})`; g.beginPath(); g.arc(R() * s, R() * s, 0.6 + R() * 1.6, 0, 7); g.fill(); }
}, 1, 1);
const pathMat = new THREE.MeshStandardMaterial({ map: gravelTex, color: 0x8c8676, roughness: 1, side: THREE.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
pathMat.onBeforeCompile = (sh) => { // měkké okraje cesty (alfa podle vzdálenosti od středu)
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge; varying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= smoothstep(1.0, 0.7, abs(vEdge));');
};
function ribbon(pts, width, mat, step = 1) {
  const pos = [], uv = [], edge = [], idx = []; let dist = 0;
  const seg = [];
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step)); for (let k = 0; k < n; k++) seg.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  seg.push(pts[pts.length - 1]);
  seg.forEach(([x, z], i) => {
    const [px, pz] = seg[Math.max(0, i - 1)], [nx, nz] = seg[Math.min(seg.length - 1, i + 1)];
    let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (i) dist += Math.hypot(x - seg[i - 1][0], z - seg[i - 1][1]);
    for (const sgn of [-1, 1]) {
      const vx = x - dz * width / 2 * sgn, vz = z + dx * width / 2 * sgn;
      pos.push(vx, H(vx, vz) + 0.05, vz); uv.push(sgn * width / 4, dist / 2); edge.push(sgn);
    }
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = -1; m.userData.soft = true; world.add(m);
  return seg;
}
/* náhodná místa bez kolizí */
function freePts(n, rad, fn, area = BOUND - 4, tries = 6) {
  const out = [];
  for (let i = 0; i < n * tries && out.length < n; i++) {
    const x = sr(-area, area), z = sr(-area, area);
    if (!spotFree(x, z, rad)) continue;
    const p = fn ? fn(x, z) : { x, z };
    if (p) out.push(p);
  }
  return out;
}


/* ---------------- rekvizity z Toon Shooter Kitu (Quaternius, CC0) ----------------
   kolize se zakládají hned (rozměry jsou známé), modely se doplní po načtení props.glb */
const PROPBOX = {"Barrier_Fixed":[-1.91,0,-0.34,1.9,3.18,0.33],"Barrier_Large":[-1.91,0,-0.34,1.9,3.18,0.33],"Barrier_Single":[-0.93,0,-0.33,0.96,0.62,0.33],"CardboardBoxes_3":[-0.58,0,-0.61,0.67,2.25,0.61],"Container_Long":[-2.18,0.03,-1.05,2.18,2.16,1.05],"Container_Small":[-1.1,0.04,-1.04,1.1,2.17,1.04],"Crate":[-0.39,0,-0.39,0.39,0.79,0.39],"Debris_BrokenCar":[-1.32,-0.1,-2.55,1.32,1.66,2.95],"Debris_Pile":[-1.01,0.01,-1.18,1.1,0.18,1.44],"Debris_Tires":[-0.57,-0.03,-0.57,1.18,1.06,0.57],"ExplodingBarrel":[-0.39,0,-0.39,0.39,1.02,0.39],"GasTank":[-0.5,0,-0.5,0.5,1.39,0.5],"MetalFence":[-1.77,0,-0.21,1.77,2.87,-0.09],"Pallet":[-0.85,-0.01,-0.73,0.85,0.19,0.73],"Pallet_Broken":[-0.86,0,-0.79,0.83,0.25,0.68],"Pipes":[-0.5,-0.02,-2.13,0.5,0.93,2.13],"SackTrench":[-1.63,-0.03,-0.56,1.72,1.24,0.37],"SackTrench_Small":[-1.23,-0.03,-0.51,1.25,0.97,0.41],"StreetLight":[-0.21,-0.01,-0.2,0.21,5.64,1.88],"Structure_1":[-4.64,-0.05,-1.81,3.34,4.51,2.71],"Structure_2":[-4,-0.16,-2.04,6.59,7.63,5.93],"Structure_3":[-4.54,-0.03,-1.81,3.34,9.49,2.71],"Structure_4":[-5.27,-0.03,-2.51,5.12,7.63,4.9],"Tank":[-1.19,0,-1.14,1.19,2.14,1.36],"TrafficCone":[-0.34,0,-0.34,0.34,0.64,0.34],"TrashContainer":[-1.22,-0.04,-0.65,1.22,1.99,0.65],"Tree_1":[-1.85,-0.01,-1.51,1.59,5.86,1.79],"Tree_2":[-1.04,0,-1.04,1.04,6.22,1.04],"Tree_3":[-2.29,0,-1.32,1.98,5.59,1.32],"Tree_4":[-1.63,0,-1.32,1.67,5.08,1.32],"WaterTank_Floor":[-0.88,-0.03,-2.28,0.88,1.88,2.28],"WaterTank_Platform":[-0.81,-0.05,-0.88,0.81,3.47,1.47]};
const PROPS = { ready: false, src: {}, pending: [] };
const PROP_SURF = { Crate: 'wood', Pallet: 'wood', Pallet_Broken: 'wood', CardboardBoxes_3: 'wood', SackTrench: 'dirt', SackTrench_Small: 'dirt', Tree_1: 'wood', Tree_2: 'wood', Tree_3: 'wood', Tree_4: 'wood' };
function fillProp(h) {
  if (h.parent !== world) return;
  const src = PROPS.src[h.userData.prop]; if (!src) return;
  const o = src.clone(); h.add(o);
  if (h.userData.solid) o.traverse((m) => { if (m.isMesh) { m.userData.surf = PROP_SURF[h.userData.prop] || 'metal'; solidMeshes.push(m); } });
}
new GLTFLoader().load('models/props.glb', (g) => {
  for (const sc of g.scenes) { const n = sc.children[0]; n.position.set(0, 0, 0); n.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); PROPS.src[n.name] = n; }
  PROPS.ready = true;
  for (const h of PROPS.pending) fillProp(h);
  PROPS.pending.length = 0;
  staticShootables = [terrain, ...solidMeshes]; rebuildShootables();
}, undefined, () => {});
/* umístí rekvizitu; ry po 90°; s = měřítko (kit je menší než náš svět) */
function prop(name, x, z, ry = 0, s = 1.5, o = {}) {
  const b = PROPBOX[name], y = o.y ?? H(x, z) - 0.03;
  const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = ry; h.scale.setScalar(s); h.userData.prop = name; h.userData.solid = o.collide !== false; world.add(h);
  if (o.collide !== false) {
    const c = Math.cos(ry), sn = Math.sin(ry), cx = (b[0] + b[3]) / 2 * s, cz = (b[2] + b[5]) / 2 * s;
    const ox = cx * c + cz * sn, oz = -cx * sn + cz * c, hw = (b[3] - b[0]) / 2 * s, hd = (b[5] - b[2]) / 2 * s, sw = Math.abs(sn) > 0.5;
    addBox(x + ox, z + oz, sw ? hd : hw, sw ? hw : hd, y + b[4] * s * (o.hf ?? 1), o.kind || 'prop');
  }
  if (PROPS.ready) fillProp(h); else PROPS.pending.push(h);
  return h;
}
function propR(name, s = 1.5) { const b = PROPBOX[name]; return Math.max(b[3] - b[0], b[5] - b[2]) / 2 * s; }
/* rekvizita na první volné místo z kandidátů (nebo náhodně v oblasti) */
function propAt(name, cands, ry = 0, s = 1.5, o = {}) {
  const r = propR(name, s) * 0.8;
  for (const [x, z, rr] of cands) for (let d = 0; d <= 14; d += 2) for (let k = 0; k < (d ? 8 : 1); k++) {
    const px = x + Math.cos(k * 0.785) * d, pz = z + Math.sin(k * 0.785) * d;
    if (Math.hypot(px, pz) > 10 && spotFree(px, pz, r)) return prop(name, px, pz, rr ?? ry, s, o);
  }
  return null;
}
function propScatter(name, n, area, s = 1.5, o = {}) {
  const r = propR(name, s) + 0.4;
  for (let i = 0; i < n; i++) for (let k = 0; k < 30; k++) {
    const x = sr(-area, area), z = sr(-area, area);
    if (Math.hypot(x, z) < (o.minR ?? 12) || !spotFree(x, z, o.collide === false ? r : r + 1.3)) continue; // volný průchod kolem
    prop(name, x, z, Math.floor(srnd() * 4) * Math.PI / 2, s, o); break;
  }
}

/* ---------------- PARK ---------------- */
const hedgeTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#24401c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(60,110,40,${0.4 + R() * 0.4})` : `rgba(10,25,8,${0.3 + R() * 0.4})`; g.beginPath(); g.ellipse(R() * s, R() * s, 2 + R() * 3, 1 + R() * 2, R() * 3, 0, 7); g.fill(); }
}, 1, 1);
const PD = {
  hedge: new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 0.95 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.5, metalness: 0.7 }),
  pillar: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xb0a898, roughness: 0.9 }),
  bin: new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 0.6, metalness: 0.4 }),
};
let parkPath = [];
function parkDetail() {
  const hi = HIGH();
  // --- cestičky: okruh kolem základny + paprsky k okrajům ---
  parkPath = [];
  const ring = [];
  for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, r = 36 + Math.sin(a * 3) * 4 + Math.cos(a * 5) * 2; ring.push([Math.cos(a) * r, Math.sin(a) * r]); }
  parkPath.push(ribbon(ring, 3.4, pathMat));
  for (let k = 0; k < 5; k++) {
    const a0 = 0.5 + k * Math.PI * 2 / 5, pts = [];
    for (let d = 38; d <= BOUND - 6; d += 6) { const a = a0 + Math.sin(d * 0.03 + k) * 0.18; pts.push([Math.cos(a) * d, Math.sin(a) * d]); }
    parkPath.push(ribbon(pts, 2.8, pathMat));
  }
  const pathD = (x, z) => { let m = 1e9; for (const s of parkPath) for (let i = 0; i < s.length; i += 2) { const d = (s[i][0] - x) ** 2 + (s[i][1] - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  // --- lavičky, koše a lampy podél okruhu ---
  for (let i = 0; i < 64; i += 4) {
    const [x, z] = ring[i], a = Math.atan2(z, x), ox = Math.cos(a) * 3, oz = Math.sin(a) * 3;
    if (i % 8 === 0) { if (spotFree(x + ox, z + oz, 1.2)) { bench(x + ox, z + oz, -a + Math.PI / 2 + Math.PI); const bx = x + ox + Math.cos(a + 1.57) * 1.6, bz = z + oz + Math.sin(a + 1.57) * 1.6; trashBin(bx, bz); } }
    else if (spotFree(x - ox * 0.9, z - oz * 0.9, 0.6)) lamp(x - ox * 0.9, z - oz * 0.9);
  }
  // --- živé ploty podél části okruhu ---
  const hedges = [];
  for (let i = 0; i < 64; i++) {
    if ((i % 16) > 9) continue;
    const [x1, z1] = ring[i], [x2, z2] = ring[i + 1], a = Math.atan2(z1, x1), cx = (x1 + x2) / 2 + Math.cos(a) * 5.2, cz = (z1 + z2) / 2 + Math.sin(a) * 5.2;
    if (!spotFree(cx, cz, 0.8)) continue;
    const len = Math.hypot(x2 - x1, z2 - z1) + 0.3;
    hedges.push({ x: cx, z: cz, y: H(cx, cz) + 0.5, sx: len, sy: 1.15, sz: 0.9, ry: -Math.atan2(z2 - z1, x2 - x1) });
    addCircle(cx, cz, 0.55, H(cx, cz) + 1.1, 'hedge');
  }
  scatter(new THREE.BoxGeometry(1, 1, 1), PD.hedge, hedges, { shadow: true });
  // --- plot po obvodu (litinový, se sloupky) ---
  const B = BOUND + 0.5, posts = [], rails = [], pillars = [];
  for (const [ax, az, horiz] of [[0, -B, 1], [0, B, 1], [-B, 0, 0], [B, 0, 0]]) {
    for (let t = -B; t <= B; t += 1.6) { const x = horiz ? t : ax, z = horiz ? az : t; posts.push({ x, z, y: H(x, z) + 0.9, sx: 0.05, sy: 1.8, sz: 0.05 }); }
    for (let t = -B; t < B; t += 8) {
      const x = horiz ? t + 4 : ax, z = horiz ? az : t + 4, y = H(x, z);
      for (const yy of [0.35, 1.55]) rails.push({ x, z, y: y + yy, sx: horiz ? 8.1 : 0.06, sy: 0.07, sz: horiz ? 0.06 : 8.1 });
    }
    for (let t = -B; t <= B; t += 24) { const x = horiz ? t : ax, z = horiz ? az : t; pillars.push({ x, z, y: H(x, z) + 1.1, sx: 0.6, sy: 2.4, sz: 0.6 }); }
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  scatter(box, PD.iron, posts); scatter(box, PD.iron, rails); scatter(box, PD.pillar, pillars, { shadow: true });
  // --- keře u stromů ---
  const bushes = [];
  for (const c of colliders) if (c.kind === 'tree' && srnd() < 0.55) for (let k = 0; k < 2; k++) {
    const a = sr(0, 6.28), d = sr(1.2, 2.6), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, s = sr(0.5, 1.1);
    bushes.push({ x, z, y: H(x, z) + s * 0.35, s, sy: 0.7, ry: sr(0, 6), c: _scC.setHSL(sr(0.24, 0.32), sr(0.35, 0.5), sr(0.12, 0.2)).clone() });
  }
  scatter(bushG, bushMat, bushes, { shadow: true });
  // --- tráva v trsech (mimo cesty a střed) ---
  const tufts = [], flowers = [], N = hi ? 26000 : 6000, GR = 115;
  for (let i = 0; tufts.length < N && i < N * 3; i++) {
    const cx = sr(-GR, GR), cz = sr(-GR, GR);
    if (Math.hypot(cx, cz) < 11 || pathD(cx, cz) < 2.2) continue;
    const n = 3 + Math.floor(srnd() * 8), hue = sr(0.2, 0.3);
    for (let k = 0; k < n; k++) {
      const x = cx + sr(-1.4, 1.4), z = cz + sr(-1.4, 1.4);
      tufts.push({ x, z, y: H(x, z) - 0.03, s: sr(0.8, 1.35), sy: sr(0.8, 1.3), ry: sr(0, 6.28), c: _scC.setHSL(hue + sr(-0.02, 0.02), sr(0.35, 0.55), sr(0.16, 0.26)).clone() });
    }
    if (srnd() < 0.12) { const fc = [0xf0f0e0, 0xffd84a, 0xb07aff, 0xff7aa8][Math.floor(srnd() * 4)]; for (let k = 0; k < 6; k++) { const x = cx + sr(-1.2, 1.2), z = cz + sr(-1.2, 1.2); flowers.push({ x, z, y: H(x, z), s: sr(0.8, 1.3), c: fc }); } }
  }
  scatter(hi ? tuftG : tuftLowG, grassMat, tufts);
  scatter(flowerG, flowerMat, flowers);
  // --- kontejnery na odpad, kreslené stromy, vraky ---
  propScatter('TrashContainer', 6, BOUND - 20, 1.5, { minR: 20 });
  propScatter('Debris_Tires', 5, BOUND - 20); propScatter('TrafficCone', 10, 60, 1.5);
  for (const t of ['Tree_1', 'Tree_2', 'Tree_3', 'Tree_4']) propScatter(t, 8, BOUND - 12, sr(1.3, 1.7), { minR: 24, hf: 1 });
  // --- kamínky a spadané větvičky ---
  scatter(pebbleG, pebbleMat, freePts(hi ? 500 : 200, 0.3, (x, z) => (pathD(x, z) < 2.5 ? null : { x, z, y: H(x, z), s: sr(0.06, 0.2), sy: 0.6, ry: sr(0, 6), c: _scC.setHSL(0.1, 0.05, sr(0.25, 0.45)).clone() })));
}
function trashBin(x, z) {
  const y = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.85, 12, 1, true), PD.bin); m.material.side = THREE.DoubleSide;
  m.position.set(x, y + 0.42, z); solid(m, 'metal');
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 6, 14), PD.iron); rim.rotation.x = Math.PI / 2; rim.position.set(x, y + 0.85, z); world.add(rim);
  addCircle(x, z, 0.3, y + 0.85, 'bin');
}

/* ---------------- POUŠŤ ---------------- */
function desertDetail() {
  const hi = HIGH();
  // kamínky, suché trsy, střepy
  scatter(pebbleG, pebbleMat, freePts(hi ? 900 : 350, 0.35, (x, z) => ({ x, z, y: H(x, z), s: sr(0.05, 0.22), sy: sr(0.4, 0.8), ry: sr(0, 6), c: _scC.setHSL(sr(0.07, 0.1), sr(0.25, 0.4), sr(0.45, 0.65)).clone() })));
  const dry = freePts(hi ? 700 : 260, 0.4, (x, z) => ({ x, z, y: H(x, z) - 0.02, s: sr(0.6, 1.2), ry: sr(0, 6), c: _scC.setHSL(sr(0.1, 0.14), sr(0.35, 0.55), sr(0.42, 0.6)).clone() }));
  scatter(tuftDryG, grassMat, dry);
  // drobné rekvizity v ulicích
  propScatter('ExplodingBarrel', 10, BOUND - 6); propScatter('GasTank', 5, BOUND - 6); propScatter('CardboardBoxes_3', 6, BOUND - 6);
  propScatter('Pallet', 8, BOUND - 6, 1.5, { collide: false }); propScatter('Pallet_Broken', 5, BOUND - 6, 1.5, { collide: false });
  propScatter('Debris_Tires', 4, BOUND - 6); propScatter('Debris_BrokenCar', 3, BOUND - 10); propScatter('TrashContainer', 4, BOUND - 6);
  propScatter('TrafficCone', 8, BOUND - 6, 1.5); propScatter('Debris_Pile', 6, BOUND - 6, 1.5, { collide: false });
  // keříky u zdí (pouštní)
  scatter(bushG, bushMat, freePts(hi ? 70 : 30, 0.8, (x, z) => { const s = sr(0.3, 0.6); return { x, z, y: H(x, z) + s * 0.3, s, sy: 0.65, ry: sr(0, 6), c: _scC.setHSL(sr(0.2, 0.26), 0.3, sr(0.2, 0.28)).clone() }; }), { shadow: true });
}

/* ---------------- ZÁKLADNA ---------------- */
const hescoTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#b8a27a'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '90,70,45' : '230,215,180'},${R() * 0.3})`; g.fillRect(R() * s, R() * s, 2, 2); }
  g.strokeStyle = 'rgba(70,72,70,.85)'; g.lineWidth = 1.5;
  for (let i = 0; i <= s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  g.fillStyle = 'rgba(40,40,40,.5)'; g.fillRect(0, 0, 3, s); g.fillRect(s - 3, 0, 3, s);
}, 1, 1);
const campTex = canvasTex(128, (g, s) => { // maskovací síť
  g.clearRect(0, 0, s, s);
  for (let i = 0; i < 140; i++) { g.fillStyle = ['#4d5a32', '#6b6a3e', '#3a4428', '#7d6e48'][Math.floor(R() * 4)]; g.beginPath(); g.ellipse(R() * s, R() * s, 4 + R() * 9, 3 + R() * 6, R() * 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(40,40,30,.9)'; g.lineWidth = 1; for (let i = 0; i <= s; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
}, 3, 3);
const canvasTentTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#5c6440'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '30,35,20' : '120,125,90'},${R() * 0.18})`; g.fillRect(R() * s, R() * s, 2, 3); }
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 2, s);
}, 2, 1);
const BD = {
  hesco: new THREE.MeshStandardMaterial({ map: hescoTex, roughness: 0.95 }),
  net: new THREE.MeshStandardMaterial({ map: campTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }),
  tent: new THREE.MeshStandardMaterial({ map: canvasTentTex, roughness: 0.95, side: THREE.DoubleSide }),
  lightHead: new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffe0a0, emissiveIntensity: 2.5 }),
  wood: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.9 }),
};
function hescoLine(x, z, n, horiz) {
  const y0 = H(x, z), list = [];
  for (let i = 0; i < n; i++) { const px = horiz ? x + (i - (n - 1) / 2) * 1.12 : x, pz = horiz ? z : z + (i - (n - 1) / 2) * 1.12; list.push({ x: px, z: pz, y: H(px, pz) + 0.68, sx: 1.08, sy: 1.4, sz: 1.08, ry: sr(-0.03, 0.03) }); }
  scatter(new THREE.BoxGeometry(1, 1, 1), BD.hesco, list, { shadow: true });
  const hw = horiz ? n * 0.56 : 0.56, hd = horiz ? 0.56 : n * 0.56;
  addBox(x, z, hw, hd, y0 + 1.4, 'hesco');
  const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 1.4, hd * 2), BD.hesco); m.visible = false; m.position.set(x, y0 + 0.7, z); m.userData.surf = 'dirt'; world.add(m); solidMeshes.push(m); // pro zásahy
}
function floodlight(x, z) {
  const y = H(x, z);
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 7, 8), BM.steel); p.position.set(x, y + 3.5, z); solid(p, 'metal');
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), BM.steel); bar.position.set(x, y + 7, z); world.add(bar);
  for (const s of [-0.55, 0.55]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.22), BD.lightHead); h.position.set(x + s, y + 6.75, z); h.rotation.x = 0.5; world.add(h); }
  addCircle(x, z, 0.2, 999, 'lamp');
  const pool = groundDecal(x, z, 7, M.lightPool.clone()); pool.material.opacity = 0.12;
}
function tent(x, z, rot) {
  const y = H(x, z), g = new THREE.Group(), L = 5, W = 3.6, Ht = 2.4;
  const shape = new THREE.Shape(); shape.moveTo(-W / 2, 0); shape.lineTo(0, Ht); shape.lineTo(W / 2, 0); shape.lineTo(-W / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false }); geo.translate(0, 0, -L / 2);
  const m = new THREE.Mesh(geo, BD.tent); m.castShadow = m.receiveShadow = true; m.userData.surf = 'dirt'; g.add(m); solidMeshes.push(m);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.6), new THREE.MeshBasicMaterial({ color: 0x141810 })); door.position.set(0, 0.8, L / 2 + 0.01); g.add(door);
  g.position.set(x, y - 0.05, z); g.rotation.y = rot; world.add(g);
  const sw = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, sw ? L / 2 : W / 2, sw ? W / 2 : L / 2, y + Ht * 0.8, 'tent');
}
function campNet(x, z, w, d, h) {
  const y = H(x, z);
  const g = new THREE.PlaneGeometry(w, d, 8, 8); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getZ(i) / d * 2; p.setY(i, -(Math.max(Math.abs(u), Math.abs(v)) ** 2) * 0.8 + sr(-0.15, 0.15)); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, BD.net); m.position.set(x, y + h, z); m.castShadow = true; m.receiveShadow = true; world.add(m);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = x + sx * (w / 2 - 0.3), pz = z + sz * (d / 2 - 0.3); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h - 0.6, 6), BD.wood); pole.position.set(px, H(px, pz) + (h - 0.6) / 2, pz); world.add(pole); addCircle(px, pz, 0.1, 999, 'pole'); }
}
function watchtower(x, z) {
  const y = H(x, z), top = y + 5.2;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.4, 0.22), BD.wood); l.position.set(x + sx * 1.3, y + 2.7, z + sz * 1.3); solid(l, 'wood'); }
  for (const yy of [1.6, 3.4]) for (const [dx, dz, w, d] of [[0, -1.3, 2.8, 0.1], [0, 1.3, 2.8, 0.1], [-1.3, 0, 0.1, 2.8], [1.3, 0, 0.1, 2.8]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), BD.wood); b.position.set(x + dx, y + yy, z + dz); b.rotation[w > 1 ? 'z' : 'x'] = 0.6; world.add(b); }
  const side = z>0 ? -1 : 1;
  platform(x, z, 3.4, 3.4, top, BD.wood, 0.2).surface='wood';
  for (const [dx, dz, w, d] of [[0, -1.65, 3.4, 0.12], [0, 1.65, 3.4, 0.12], [-1.65, 0, 0.12, 3.4], [1.65, 0, 0.12, 3.4]]) {
    if (dz*side>0) continue;
    const wl = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, d), BD.hesco); wl.position.set(x + dx, top + 0.5, z + dz); solid(wl, 'dirt'); addBox(x + dx, z + dz, w / 2, d / 2, top + 1.0, 'wall').bottom=top; }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.1, 4), BD.tent); roof.position.set(x, top + 2.9, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; world.add(roof);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), BD.wood); p.position.set(x + sx * 1.55, top + 1.2, z + sz * 1.55); world.add(p); }
  for (const sx of [-1,1]) for (const sz of [-1,1]) addBox(x+sx*1.3,z+sz*1.3,0.11,0.11,top,'tower');
  const start = z+side*(1.7+11.5*0.55);
  stairs(x,start,0,-side,12,1.3,(top-H(x,start))/12,0.55,BD.wood);
}
function baseDetail() {
  const hi = HIGH();
  // hesco valy – kryt na otevřeném prostranství
  hescoLine(-8, -40, 6, true); hescoLine(8, 40, 6, true); hescoLine(-38, 10, 5, false); hescoLine(38, -12, 5, false); hescoLine(20, -30, 4, true); hescoLine(-20, 30, 4, true);
  // stany a maskovací sítě
  tent(-30, -48, 0); tent(-22, -48, 0); tent(30, 48, Math.PI); tent(22, 48, Math.PI);
  campNet(26, -14, 10, 8, 3.2); campNet(-28, 14, 9, 9, 3.0);
  // strážní věže v rozích
  watchtower(-50, -66); watchtower(50, 66);
  // světlomety
  for (const [x, z] of [[-30, -30], [30, 30], [0, -46], [0, 46], [-40, 40], [40, -40]]) if (spotFree(x, z, 0.6)) floodlight(x, z);
  // kontejnerové stavby a vodárny po okrajích kaňonu
  propAt('Structure_4', [[-36, 34, 0], [-36, 40, 0]]);
  propAt('Structure_2', [[34, -34, Math.PI], [36, -40, Math.PI]]);
  propAt('Structure_1', [[-40, -20, Math.PI / 2], [-42, -26, Math.PI / 2]]);
  propAt('Structure_3', [[40, 22, -Math.PI / 2], [42, 26, -Math.PI / 2]]);
  propAt('WaterTank_Platform', [[-28, 52], [-32, 50], [28, -52]]); propAt('WaterTank_Platform', [[30, -50], [26, -54]]);
  // ploty a zátarasy u vjezdů
  for (const sgn of [-1, 1]) { propAt('Barrier_Fixed', [[-10, sgn * 44, 0]]); propAt('Barrier_Large', [[10, sgn * 44, 0]]); propAt('MetalFence', [[-30, sgn * 44, 0]]); propAt('MetalFence', [[30, sgn * 44, 0]]); }
  propAt('SackTrench', [[-12, -18, 0]]); propAt('SackTrench', [[12, 18, Math.PI]]); propAt('SackTrench', [[30, 4, Math.PI / 2]]); propAt('SackTrench_Small', [[-30, -4, -Math.PI / 2]]);
  // pouliční světla podél cesty
  for (let z = -36; z <= 36; z += 18) propAt('StreetLight', [[-8, z, Math.PI / 2], [-9, z + 2, Math.PI / 2]], 0, 1.5, { collide: false });
  // vraky, pneumatiky, palety, bedny, sudy, kužely
  propScatter('Debris_BrokenCar', 3, 48); propScatter('Debris_Tires', 6, 50); propScatter('Container_Small', 3, 46); propScatter('Container_Long', 2, 44);
  propScatter('Crate', 10, 50); propScatter('CardboardBoxes_3', 4, 50); propScatter('ExplodingBarrel', 10, 50); propScatter('GasTank', 4, 50);
  propScatter('TrashContainer', 3, 50); propScatter('Pipes', 3, 48);
  propScatter('Pallet', 8, 50, 1.5, { collide: false }); propScatter('Pallet_Broken', 6, 50, 1.5, { collide: false }); propScatter('Debris_Pile', 6, 50, 1.5, { collide: false }); propScatter('TrafficCone', 12, 50, 1.5);
  // drobnosti po zemi
  scatter(pebbleG, pebbleMat, freePts(hi ? 700 : 280, 0.35, (x, z) => ({ x, z, y: H(x, z), s: sr(0.05, 0.25), sy: sr(0.4, 0.8), ry: sr(0, 6), c: _scC.setHSL(sr(0.06, 0.09), sr(0.2, 0.35), sr(0.3, 0.5)).clone() }), 56));
  scatter(tuftDryG, grassMat, freePts(hi ? 500 : 200, 0.4, (x, z) => ({ x, z, y: H(x, z) - 0.02, s: sr(0.6, 1.1), ry: sr(0, 6), c: _scC.setHSL(sr(0.1, 0.13), sr(0.3, 0.45), sr(0.4, 0.55)).clone() }), 56));
}
MAPS.park.detail = parkDetail; MAPS.desert.detail = desertDetail; MAPS.base.detail = baseDetail;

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
/* Pasáž ORBIT. Výška galerií je společná pro terén, hráče i navigaci. */
function mallHeight(x,z) {
  return Math.abs(x)<15 ? 0 : Math.max(0,Math.min(4,(24-Math.abs(z))/3));
}
MAPS.mall = {
  name:'OBCHODNÍ DŮM', sub:'ORBIT · ovládni atrium a obě galerie',
  bound:36, h:mallHeight, gen:genMall, spawn:[0,31,0], droneH:[6,8],
  look:{sky:[0x150f40,0x563e95,0xff9078],glow:0x322254,stars:true,
    fog:[0x51436a,.008], exposure:1.04,sun:[0xffead5,1.8],sunDir:[32,110,25],
    disc:[0xffede5,0xff8844,15],hemi:[0xcfe7ff,0xa38da8,1.65],bloom:[.46,.86],beam:0,env:.72}
};
const mallMaterials=new Map();
function mallMat(key,create){
  if(!mallMaterials.has(key)) mallMaterials.set(key,create());
  return mallMaterials.get(key);
}
function genMall(){
  setAmbient(null);
  const ink=0x17213b, navy=0x263850, ice=0xbdd7dd, cream=0xf3dfbc, brass=0xca8850;
  const teal=0x23ffe3, pink=0xff4788, gold=0xffae36, blue=0x589cff;
  const flat=mallMat('paint',()=>new THREE.MeshStandardMaterial({roughness:.48,metalness:.16}));
  const lit=mallMat('light',()=>new THREE.MeshBasicMaterial({toneMapped:false}));
  const mesh=(geo,mat,x,y,z)=>{
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);world.add(m);return m;
  };
  const batches=new Map(), dummy=new THREE.Object3D();
  function part(type,x,y,z,w,h,d,color,glow=false,rx=0,ry=0,rz=0){
    const key=type+Number(glow);
    if(!batches.has(key)) batches.set(key,[]);
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();
    batches.get(key).push([dummy.matrix.clone(),new THREE.Color(color)]);
  }
  const box=(...a)=>part('box',...a), drum=(...a)=>part('tube',...a);
  function wall(x,y,z,w,h,d,color,kind='wall'){
    const mat=mallMat(color,()=>new THREE.MeshStandardMaterial({color,roughness:.55}));
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x,y+h/2,z);solid(m,'concrete');
    const c=addBox(x,z,w/2,d/2,y+h,kind);if(y>0)c.bottom=y;
  }
  function sign(text,x,y,z,w,h,accent,rot=0){
    const mat=mallMat(text+accent,()=>new THREE.MeshBasicMaterial({toneMapped:false,map:canvasTex(512,(g,n)=>{
      g.fillStyle='#0a1527';g.fillRect(0,0,n,n);
      g.fillStyle='#'+accent.toString(16).padStart(6,'0');
      g.fillRect(0,0,n,15);g.fillRect(0,497,n,15);
      g.save();g.translate(256,262);g.scale(1,w/h);
      g.textAlign='center';g.textBaseline='middle';g.font='900 '+Math.floor(310*h/w)+'px Arial';
      g.shadowColor=g.fillStyle;g.shadowBlur=9;g.fillText(text,0,0,465);g.restore();
    })}));
    mesh(new THREE.PlaneGeometry(w,h),mat,x,y,z).rotation.y=rot;
  }
  const floor=mallMat('porcelain',()=>new THREE.MeshStandardMaterial({vertexColors:true,metalness:.22,roughness:.26,
    map:canvasTex(512,(g,n)=>{
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){
        g.fillStyle=(i+j)%2?'#c5ceda':'#d6dbe2';g.fillRect(i*128,j*128,128,128);
        g.strokeStyle='#7b8797';g.lineWidth=1.6;g.strokeRect(i*128,j*128,128,128);
      }
      for(let i=0;i<8000;i++){g.fillStyle='rgba(20,40,70,.06)';g.fillRect(srnd()*n,srnd()*n,2,2);}
    },20)}));
  installSurface(floor,'floor_tiles_02',20);
  terrain=makeTerrain(80,80,floor,(c,x,z)=>{
    const a=Math.abs(x), b=Math.abs(z);
    c.setHex(a>23?0x655f70:a<2||Math.abs(a-10)<1?0x293848:0x788195);
    if(a>15 && b>12 && b<24)c.setHex(0x515e72);
    if(a>33||b>33)c.multiplyScalar(.52);
    const near=(u,v,w,d)=>Math.exp(-((a-u)**2/w+(b-v)**2/d));
    c.multiplyScalar(1-.84*near(6,18,8,6)-.74*near(10,9,3,3)-.74*near(10,26,3,3)-.65*near(8,4,3,10)-.75*near(0,0,14,14));
    c.lerp(new THREE.Color(x<0?gold:teal),.38*near(6,21,5,10));
    c.lerp(new THREE.Color(x<0?teal:pink),.35*Math.exp(-Math.abs(a-21)*.6));
  },'concrete');
  // Střešní světlík a obvodové stěny
  for(const s of [-1,1]){
    wall(s*36.35,0,0,.7,15,73,navy);wall(0,0,s*36.35,72,15,.7,navy);
    box(s*25,14.4,0,22,.55,73,ink);
    box(s*14,14,0,.24,.25,72,cream,true);
    for(let i=-32;i<=32;i+=4){
      box(s*35.8,11,i,.45,6,.22,ice);
      box(s*25,14.04,i,17,.08,.28,cream,true);
      box(s*7,15.55,i,14.5,.23,.22,navy,false,0,0,-s*.2);
    }
    for(let x=0;x<=12;x+=3) box(s*x,17-x*.2,0,.13,.16,72,ice);
    for(let z=-24;z<=24;z+=12){
      const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.44,.44,14,16),mallMat('pillar',()=>new THREE.MeshStandardMaterial({color:ink})));
      pillar.position.set(s*22,7,z);solid(pillar,'metal');
      addCircle(s*22,z,.44,14,'column');
      for(const y of [5,9,13])drum(s*22,y,z,.97,.15,.97,s<0?teal:pink,true);
    }
  }
  // Světla nad galeriemi a směrovky viditelné z přízemí.
  for(const s of [-1,1]) for(const t of [-1,1]){
    const c=s<0?teal:pink;
    const z=24*t;
    sign(s<0?'↑   ARCADE':'↑   BISTRO',18*s,5.25,z,6,1.22,c,t>0?0:Math.PI);
    for(const dx of [-2.7,2.7])drum(18*s+dx,9.95,z,.065,8.2,.065,ice);
    for(const x of [22.45,32.8]){
      for(let j=0;j<3;j++){
        const d=14+j*3, y=mallHeight(x,d);
        wall(x*s,y-.38,d*t,2.25,1.56,2,ink,'planter');
        box(x*s,y+1.14,d*t,2.28,.095,2.04,c,true);
        for(let l=-1;l<=1;l++)part('ball',x*s+l*.59,y+1.36,d*t,.91,.72,.92,l?0x297154:0x439063);
      }
    }
    for(let i=4;i<8;i++){
      const z=t*(1.5+i*2.9),y=4-Math.max(0,Math.abs(z)-12)/3;
      box(13.96*s,y*.46,z,.09,y*.82,2.65,0x354961);
      box(13.90*s,y*.82,z,.06,.05,2.65,c,true);
    }
    for(const n of [0,1,2,3]){
      const x=s*(4+n*2.4);
      box(x,12.9,t*22,.12,4,.12,brass);
      drum(x,10.93,t*22,.86,.27,.86,brass);
      drum(x,10.74,t*22,.71,.18,.71,cream,true);
    }
  }
  // Čtyři páry pásů a ramp. Zábradlí kryje přesně hranu výškového zlomu.
  for(const s of [-1,1]){
    const accent=s<0?teal:pink;
    wall(14.55*s,0,0,1.1,4,24,navy);
    for(const y of [.23,3.8,4.76])box(14.55*s,y,0,1.16,.09,24,accent,true);
    for(let z=-12;z<=12;z+=2)box(14.55*s,4.41,z,.09,.82,.09,brass);
    sign(s<0?'01   /   GALERIE':'02   /   GALERIE',13.97*s,2.1,0,9,1.45,accent,-s*Math.PI/2);
    for(const t of [-1,1]){
      for(let i=0;i<12;i++){
        const z=t*(12.5+i), h=(12-i)/3;
        wall(s*14.55,0,z,1.1,h,1,navy,'stairs');
        box(s*14.55,h+.03,z,1.14,.06,1,accent,true);
        for(let j=0;j<3;j++){
          const v=12+i+(j+.5)/3;
          box(18*s,(24-v)/3+.025,t*v,5,.05,.07,ice,false,t*Math.atan(1/3));
        }
      }
      for(const x of [15.25,20.75,28,34]){
        box(s*x,2.06,18*t,.15,.07,12.65,accent,true,t*Math.atan(1/3));
      }
      // Šikmé pásy světla na boční stěně
      for(let i=0;i<5;i++)box(35.85*s,4+i*.45,18*t,.1,.13,12.6,accent,true,t*Math.atan(1/3));
    }
  }
  // Výlohy průchozích obchodů. Na obou koncích zůstává další úniková cesta.
  function shop(s,z,level,name,color,style){
    const y=level, x=s*24;
    wall(x,y+3.4,z,.55,2,11.8,ink);
    box(s*29.9,y+5.48,z,12,.18,11.9,navy);
    sign(name,s*23.69,y+4.4,z,10.6,1.52,color,-s*Math.PI/2);
    for(const dir of [-1,1]){
      const end=z+dir*5.7;
      wall(s*26,y,end,4.4,3.4,.32,navy);
      box(s*23.76,y+1.7,end,.1,3.4,.35,color,true);
      box(s*30,y+5.34,z+dir*3,10,.08,.28,cream,true);
      wall(s*28.5,y,z+dir*2.7,3.3,1.03,1.15,style===0?brass:navy,'counter');
      box(s*28.5,y+1.06,z+dir*2.7,3.44,.09,1.28,cream);
      for(let j=-1;j<=1;j++){
        const X=s*(28.5+j),Z=z+dir*2.7;
        if(name==='ARCADE'){
          const channel=[pink,teal,gold][j+1];
          wall(X,y+1.04,Z,.75,1.22,.93,ink);
          box(X-s*.39,y+1.75,Z,.05,.79,.78,channel,true);
          box(X-s*.43,y+1.75,Z,.05,.71,.70,navy);
          for(const k of [-1,0,1]){
            box(X-s*.47,y+1.85,Z+k*.22,.05,.09,.13,channel,true);
            box(X-s*.47,y+1.69,Z+k*.22,.05,.09,.13,gold,true);
          }
          box(X-s*.47,y+1.5,Z,.05,.035,.28,ice,true);
          box(X-s*.32,y+1.25,Z,.59,.11,.91,navy);
          drum(X-s*.53,y+1.38,Z+.24,.04,.2,.04,ice);
          part('ball',X-s*.53,y+1.5,Z+.24,.11,.11,.11,pink);
          drum(X-s*.53,y+1.32,Z-.19,.13,.06,.13,channel,true);
          box(X-s*.05,y+2.28,Z,.95,.15,.96,channel,true);
        }else if(style===0){
          drum(X,y+1.22,Z,.21,.24,.21,cream);drum(X,y+1.35,Z,.23,.04,.23,ink);
        }else if(style===1){
          box(X,y+1.45,Z,.52,.7,.56,ink);
          box(X-.27*s,y+1.46,Z,.04,.48,.45,color,true);
        }else{
          part('ball',X,y+1.36,Z,.51,.51,.51,j===0?gold:color);
        }
      }
    }
    wall(35.4*s,y,z,1.05,3.1,10.8,ink);
    for(let i=0;i<4;i++){
      const Y=y+.23+i*.73;
      box(s*34.77,Y,z,.26,.09,10.75,cream);
      box(s*34.63,Y,z,.03,.045,10.75,color,true);
      for(let j=0;j<20;j++){
        const c=[color,cream,brass,blue,pink][(i+Math.floor(j/3))%5];
        box(s*34.86,Y+.28,z-4.9+j*.515,.36,.46,.42,c);
      }
    }
  }
  for(const s of [-1,1]){
    shop(s,-30,0,s<0?'KNIHY':'PIXEL',s<0?gold:teal,1);
    shop(s,30,0,s<0?'KAVÁRNA':'SPORT',s<0?gold:pink,s<0?0:2);
    shop(s,-6,4,s<0?'ARCADE':'KOSMOS',s<0?teal:pink,1);
    shop(s,6,4,s<0?'PLANETA':'BISTRO',s<0?blue:gold,s<0?2:0);
  }
  // Kino na severu a jižní vestibul
  for(const t of [-1,1]){
    const c=t<0?pink:teal, rot=t<0?0:Math.PI;
    sign(t<0?'KINO  ★  LUNA':'ORBIT   /   VÝCHOD',0,6.6,35.35*t,19,3.2,c,rot);
    for(let q=-1;q<=1;q++){
      box(q*5,2.18,35.76*t,4.7,4.36,.24,ink);
      for(const side of [-1,1]){
        box(q*5+side*1.13,2.08,35.59*t,2.14,3.96,.14,navy);
        box(q*5+side*.25,1.36,35.47*t,.07,.87,.09,brass);
      }
      box(q*5,4.31,35.54*t,4.7,.1,.25,c,true);
    }
    for(const s of [-1,1]){
      for(let i=0;i<17;i++)box(s*(10+i*.81),6.5,35.76*t,.32,12,.46,i%4?brass:c,i%4===0);
      sign(t<0?'SÁL  0'+(s<0?1:2):'P  /  GARÁŽE',16*s,3,35.32*t,7,1.8,cream,rot);
    }
    for(let i=-12;i<=12;i++)drum(i*.74,4.62,t*34.6,.18,.18,.18,gold,true);
    box(0,4.84,t*34.9,19,.3,2,ink);
    for(const s of [-1,1]){
      const x=6*s,z=18*t;
      wall(x,0,z,4.6,1.15,3.1,navy,'counter');
      box(x,1.18,z,4.85,.13,3.35,cream);
      for(const dir of [-1,1]){
        box(x,.88,z+dir*1.56,4.5,.075,.05,s<0?gold:teal,true);
        drum(x+dir*2.14,2.11,z,.13,2.1,.13,brass);
        sign(s<0?'ESPRESSO':'INFO   /   i',x,3.25,z+dir*1.69,4.65,.83,s<0?gold:teal,dir>0?0:Math.PI);
      }
      box(x,3.25,z,4.72,.88,3.32,ink);
      box(x,2.78,z,4,.065,2.7,cream,true);
      box(x,1.51,z,.97,.52,.6,ink);
      box(x,1.53,z+.31,.79,.38,.04,blue,true);
      for(let i=0;i<9;i++)box(x-1.92+i*.48,.44,z+1.56,.14,.77,.09,brass);
    }
  }
  function palm(x,z){
    wall(x,0,z,2.2,.9,2.2,cream,'planter');
    box(x,.92,z,2,.08,2,ink);
    drum(x,2.08,z,.27,2.45,.27,brass);
    addCircle(x,z,.14,3.3);
    for(let i=0;i<14;i++){
      const a=i*2.4,r=i%2?.79:.6;
      part('ball',x+r*Math.sin(a),3.29+i%2*.26,z+r*Math.cos(a),.54,.18,2.05,
        [0x208564,0x55be76,0x23785e][i%3],false,i%2?-.4:.2,a);
    }
  }
  for(const s of [-1,1])for(const t of [-1,1]){
    palm(s*10,t*26);palm(s*10,t*9);
    wall(s*8,0,t*4,1.6,.78,4.3,s<0?0x167e83:0xbd384e,'bench');
    wall(s*8.64,.78,t*4,.32,.55,4.3,ink);
    for(let i=-2;i<=2;i++)box(s*7.9,.81,t*4+i*.84,1.32,.08,.78,s<0?0x289f99:0xea5d73);
    for(let i=0;i<3;i++)box(s*(3+i*.16),.014,t*17,.052,.025,33,i===1?ink:brass);
  }
  // Zásobovací místa, barevné vložky v dlažbě.
  for(const s of [-1,1]){
    for(const [x,z,c] of [[19*s,0,teal],[10*s,30,gold]]){
      const y=H(x,z);
      drum(x,y+.014,z,2.5,.025,2.5,navy);
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8;
        box(x+1.1*Math.sin(a),y+.036,z+1.1*Math.cos(a),.34,.02,.07,c,true,0,a);
      }
      for(const a of [0,Math.PI/2])box(x,y+.035,z,.32,.018,1.34,c,true,0,a);
    }
  }
  // Zavěšené planetárium s prstenci a pohybujícími se měsíci
  const planet=mesh(new THREE.SphereGeometry(2.42,48,32),mallMat('orbit',()=>new THREE.MeshBasicMaterial({
    map:canvasTex(512,(g,n)=>{
      const grad=g.createLinearGradient(0,0,0,n);
      ['#191950','#7854ca','#ff6881','#ffbc65','#fa674d','#922b70','#291152'].forEach((v,i)=>grad.addColorStop(i/6,v));
      g.fillStyle=grad;g.fillRect(0,0,n,n);
      for(let i=0;i<90;i++){
        g.fillStyle=i%2?'#ffedb835':'#49174a30';
        for(let x=0;x<n;x++)g.fillRect(x,i*6+5*Math.sin(x*Math.PI/128+i*.04),1,1+i%4);
      }
    })
  })),0,7.85,0);
  planet.name='Orbit';planet.rotation.z=.27;
  for(const [r,w,c] of [[3,.05,cream],[3.32,.14,gold],[3.65,.035,cream],[4.12,.055,teal]]){
    const ring=mesh(new THREE.TorusGeometry(r,w,8,96),mallMat('ring'+c,()=>new THREE.MeshBasicMaterial({color:c,toneMapped:false})),0,7.85,0);
    ring.rotation.set(1.24,.36,-.28);
  }
  const satellite=mesh(new THREE.SphereGeometry(.42,20,12),mallMat('moon',()=>new THREE.MeshStandardMaterial({color:teal,emissive:0x117d85})),4,8,0);
  worldAnims.push((dt,t)=>{
    planet.rotation.y+=dt*.15;
    satellite.position.set(4.65*Math.cos(t*.46),7.85+1.3*Math.sin(t*.46),4.65*Math.sin(t*.46));
  });
  for(let i=0;i<3;i++){
    drum(0,.15+i*.32,0,6-i*.46,.31,6-i*.46,ink);
    drum(0,.31+i*.32,0,6.04-i*.46,.052,6.04-i*.46,i===2?teal:brass,true);
  }
  const plinth=solid(new THREE.Mesh(new THREE.CylinderGeometry(2.56,3,1,40),mallMat('stone',()=>new THREE.MeshStandardMaterial({color:navy}))),'concrete');
  plinth.position.y=.49;addCircle(0,0,2.96,1,'counter');
  sign('O R B I T',0,1.7,.05,5.6,1.3,teal);
  sign('O R B I T',0,1.7,-.05,5.6,1.3,teal,Math.PI);
  wall(0,1,0,5.6,1.34,.08,ink);
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const c=s<0?gold:teal;
      for(const dx of [-1,1]){
        const x=s*6+dx*2.14;
        box(x,1.94,t*18,.18,1.76,.18,brass);
      }
      for(let i=0;i<5;i++){
        const x=s*6+(i-2)*.34;
        drum(x,1.39,18*t+.82,.18,.29,.18,i%2?c:cream);
        drum(x,1.55,18*t+.82,.21,.045,.21,ink);
      }
      for(const j of [-1,1])box(s*6,2.81,t*18+j*1.6,4.7,.07,.07,c,true);
    }
  }
  if(HIGH()){
    for(const [x,y,z,c,intensity,r] of [[0,4,0,0xff8844,54,13],[-6,2.55,18,gold,16,7],[6,2.55,18,teal,16,7]]){
      const lamp=new THREE.PointLight(c,intensity,r);
      lamp.position.set(x,y,z);world.add(lamp);
    }
  }
  for(const [key,items] of batches){
    const geo=key.startsWith('box')?new THREE.BoxGeometry():key.startsWith('ball')?new THREE.SphereGeometry(.5,10,7):new THREE.CylinderGeometry(.5,.5,1,16);
    const m=new THREE.InstancedMesh(geo,key.endsWith('1')?lit:flat,items.length);
    items.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c);});
    m.receiveShadow=true;m.castShadow=false;world.add(m);
  }
}
/* Vygenerováno z projektu krovak1/zahrada: kolize, podlahy a rozmístění pro mapu DŮM NA LOUCE. */
const ZAHRADA = {"box":[[-3.29,6.3,1.25,0.25,null,2.55,"wall"],[0.68,6.3,1.24,0.25,null,2.55,"wall"],[-3.52,6.2,1.48,0.2,null,2.6,"wall"],[0.91,6.2,1.47,0.2,null,2.6,"wall"],[0.68,14.08,1.24,0.25,null,2.55,"wall"],[-3.29,14.08,1.25,0.25,null,2.55,"wall"],[-3.52,14.18,1.48,0.2,null,2.6,"wall"],[0.67,14.18,1.71,0.2,null,2.6,"wall"],[2.2,7.3,0.24,1.3,null,2.6,"wall"],[2.2,13.065,0.24,1.315,null,2.6,"wall"],[2.95,10.2,0.24,1.7,null,2.6,"wall"],[2.55,8.73,0.55,0.22,null,2.6,"wall"],[2.55,11.65,0.55,0.22,null,2.6,"wall"],[-4.8,10.19,0.25,4.19,null,2.6,"wall"],[-3.275,10.32,1.265,0.13,null,2.55,"wall"],[-2.14,11.075,0.13,0.625,null,2.55,"wall"],[-4.055,11.56,0.485,0.13,null,1.48,"plot"],[-3.265,11.56,0.305,0.13,null,2.55,"wall"],[-2.325,11.56,0.055,0.13,null,2.55,"wall"],[-0.44,11.56,0.25,0.13,null,2.55,"wall"],[1.16,11.56,0.76,0.13,null,2.55,"wall"],[-3.5,12.245,0.07,0.555,null,2.55,"wall"],[-0.5,12.235,0.065,0.545,null,2.55,"wall"],[-0.5,13.695,0.065,0.225,null,2.55,"wall"],[0.07,12.63,0.51,0.06,null,2.55,"wall"],[0.51,12.13,0.065,0.44,null,2.55,"wall"],[-4.8,10.19,0.26,4.19,2.85,8.0,"plot"],[2.15,7.23,0.23,1.23,2.85,8.0,"plot"],[2.15,10.185,0.23,0.785,2.85,8.0,"plot"],[2.15,13.145,0.23,1.235,2.85,8.0,"plot"],[-1.4,6.45,3.6,0.4,2.85,8.0,"plot"],[-1.4,13.93,3.6,0.4,2.85,8.0,"plot"],[-3.43,10.385,1.11,0.075,2.85,5.44,"plot"],[-2.295,10.354,0.07,0.07,2.85,5.44,"plot"],[-2.165,10.222,0.07,0.07,2.85,5.44,"plot"],[-2.035,10.091,0.07,0.07,2.85,5.44,"plot"],[-1.906,9.959,0.07,0.07,2.85,5.44,"plot"],[-1.244,9.288,0.07,0.07,2.85,5.44,"plot"],[-1.147,9.189,0.07,0.07,2.85,5.44,"plot"],[-1.049,9.09,0.07,0.07,2.85,5.44,"plot"],[-0.945,9.094,0.07,0.07,2.85,5.44,"plot"],[-0.836,9.202,0.07,0.07,2.85,5.44,"plot"],[-0.727,9.309,0.07,0.07,2.85,5.44,"plot"],[-0.113,9.916,0.07,0.07,2.85,5.44,"plot"],[-0.004,10.023,0.07,0.07,2.85,5.44,"plot"],[0.105,10.131,0.07,0.07,2.85,5.44,"plot"],[0.106,10.24,0.07,0.07,2.85,5.44,"plot"],[-0.001,10.349,0.07,0.07,2.85,5.44,"plot"],[-0.108,10.459,0.07,0.07,2.85,5.44,"plot"],[-0.733,11.097,0.07,0.07,2.85,5.44,"plot"],[-0.84,11.206,0.07,0.07,2.85,5.44,"plot"],[-0.947,11.315,0.07,0.07,2.85,5.44,"plot"],[1.02,10.185,0.9,0.075,2.85,5.44,"plot"],[-1.0,7.77,0.07,1.31,2.85,5.44,"plot"],[-1.0,12.625,0.07,1.295,2.85,5.44,"plot"],[-2.885,11.485,0.685,0.065,2.85,5.44,"plot"],[-1.25,11.485,0.25,0.065,2.85,5.44,"plot"],[-3.5,12.67,0.075,1.25,2.85,5.44,"plot"],[3.36,10.195,0.05,1.945,2.8,3.8,"plot"],[2.88,8.25,0.48,0.05,2.8,3.8,"plot"],[2.88,12.14,0.48,0.05,2.8,3.8,"plot"],[-5.535,-7.115,0.06,0.215,null,3.0,"wall"],[-5.535,-10.075,0.06,1.225,null,3.0,"wall"],[-7.2,-7.0,1.7,0.06,null,3.0,"wall"],[-7.2,-11.2,1.7,0.06,null,3.0,"wall"],[-8.9,-9.1,0.06,2.1,null,3.0,"wall"],[17.1,-7.3,1.8,0.05,null,2.4,"wall"],[15.3,-4.25,0.05,3.05,null,2.4,"wall"],[18.9,-4.25,0.05,3.05,null,2.4,"wall"],[17.725,-1.2,1.175,0.05,null,2.4,"wall"],[-13.675,0.6,1.175,0.22,null,0.9,"plot"],[-14.5,4.6,0.06,0.6,null,2.0,"wall"],[-11.9,4.6,0.06,0.6,null,2.0,"wall"],[-23.9,-15.8,0.06,2.2,null,2.6,"wall"],[-22.8,-18.0,1.1,0.06,null,2.6,"wall"],[-23.625,-13.6,0.275,0.06,null,2.6,"wall"],[-22.1,-13.6,0.4,0.06,null,2.6,"wall"],[-3.27,6.95,1.23,0.49,null,0.7,"nabytek"],[-4.03,7.87,0.47,0.47,null,0.7,"nabytek"],[-4.38,9.05,0.15,0.5,null,0.72,"nabytek"],[0.8,8.2,0.75,0.45,null,0.8,"nabytek"],[1.515,9.25,1.165,0.29,null,0.87,"nabytek"],[2.39,10.19,0.29,0.65,null,0.87,"nabytek"],[1.85,11.12,0.83,0.28,null,0.87,"nabytek"],[0.71,11.11,0.29,0.29,0.72,2.02,"nabytek"],[0.71,11.11,0.29,0.29,null,0.715,"nabytek"],[-3.215,12.255,0.205,0.545,null,2.2,"nabytek"],[0.005,12.385,0.425,0.185,null,2.0,"nabytek"],[0.95,12.01,0.3,0.29,null,0.85,"nabytek"],[-3.5,7.9,1.0,0.82,2.85,3.45,"nabytek"],[-4.275,6.805,0.225,0.225,2.932,3.322,"nabytek"],[-4.275,8.985,0.225,0.215,2.932,3.322,"nabytek"],[-1.275,7.65,0.205,0.9,2.952,3.602,"nabytek"],[-3.305,10.02,0.755,0.28,2.852,5.002,"nabytek"],[-0.45,7.475,0.45,0.975,2.85,3.45,"nabytek"],[0.99,6.805,0.91,0.345,2.85,3.65,"nabytek"],[1.755,7.625,0.155,0.425,2.852,4.002,"nabytek"],[1.18,9.82,0.72,0.28,2.852,5.002,"nabytek"],[0.75,7.62,0.22,0.22,2.85,3.75,"nabytek"],[-0.45,12.905,0.45,0.975,2.85,3.45,"nabytek"],[0.99,13.575,0.91,0.345,2.85,3.65,"nabytek"],[1.755,12.755,0.155,0.425,2.852,4.002,"nabytek"],[1.18,10.56,0.72,0.28,2.852,5.002,"nabytek"],[0.75,12.76,0.22,0.22,2.85,3.75,"nabytek"],[-1.555,13.025,0.465,0.875,2.85,3.45,"nabytek"],[-4.45,3.94,0.06,0.06,null,2.35,"nabytek"],[-0.5,3.94,0.06,0.06,null,2.35,"nabytek"],[-8.45,11.85,0.15,3.75,null,2.3,"nabytek"],[-8.345,-10.095,0.465,1.015,null,0.588,"nabytek"],[-5.947,-10.312,0.372,0.812,0.978,1.018,"nabytek"],[-5.915,-10.34,0.365,0.79,null,1.038,"nabytek"],[-6.585,-10.1,0.135,0.2,null,0.538,"nabytek"],[-6.57,-7.45,0.65,0.37,null,0.938,"nabytek"],[-6.62,-8.02,0.2,0.2,null,0.638,"nabytek"],[-7.55,-7.33,0.2,0.2,0.558,0.628,"nabytek"],[-4.525,-10.35,0.375,0.6,null,0.6,"nabytek"],[-7.0,-12.325,0.46,0.535,null,0.93,"nabytek"],[-8.39,-7.5,0.29,0.26,null,1.0,"nabytek"],[17.345,-5.675,0.625,1.075,null,2.0,"nabytek"],[-7.6,-5.25,0.62,0.5,null,1.0,"nabytek"],[0.1,-2.55,0.6,1.25,null,0.2,"nabytek"],[0.1,0.95,0.6,1.25,null,0.2,"nabytek"],[2.1,-2.55,0.6,1.25,null,0.2,"nabytek"],[2.1,0.95,0.6,1.25,null,0.2,"nabytek"],[4.1,-2.55,0.6,1.25,null,0.2,"nabytek"],[4.1,0.95,0.6,1.25,null,0.2,"nabytek"],[-23.64,-16.8,0.26,1.0,null,1.2,"nabytek"],[-21.925,-15.8,0.325,2.2,null,2.0,"nabytek"],[-20.2,-19.4,0.25,0.21,null,0.8,"nabytek"],[-20.05,-20.35,0.25,0.21,null,0.8,"nabytek"],[-19.9,-21.3,0.25,0.21,null,0.8,"nabytek"],[5.3,-12.6,0.2,0.85,null,0.3,"nabytek"],[-2.75,8.12,0.6,0.3,null,0.814,"nabytek"],[-3.22,9.93,1.12,0.24,null,0.8,"nabytek"],[-1.65,8.45,0.36,0.36,null,0.814,"nabytek"],[1.55,6.95,0.15,0.15,null,0.8,"nabytek"],[0.42,7.52,0.2,0.2,null,0.8,"nabytek"],[0.42,8.88,0.2,0.2,null,0.8,"nabytek"],[1.17,7.52,0.2,0.2,null,0.8,"nabytek"],[1.17,8.88,0.2,0.2,null,0.8,"nabytek"],[-0.22,8.2,0.2,0.2,null,0.8,"nabytek"],[-2.7,4.85,0.45,0.6,null,0.75,"nabytek"],[-6.65,11.1,0.95,2.2,null,0.67,"nabytek"],[-3.445,13.435,0.135,0.485,null,0.168,"stairs"],[-3.857,13.88,0.277,0.04,null,0.335,"stairs"],[-3.818,13.758,0.238,0.081,null,0.335,"stairs"],[-3.778,13.637,0.198,0.04,null,0.335,"stairs"],[-3.738,13.516,0.158,0.081,null,0.335,"stairs"],[-3.699,13.354,0.119,0.081,null,0.335,"stairs"],[-3.659,13.233,0.079,0.04,null,0.335,"stairs"],[-3.62,13.112,0.04,0.081,null,0.335,"stairs"],[-4.22,13.556,0.32,0.04,0.283,0.503,"stairs"],[-4.26,13.678,0.28,0.081,0.283,0.503,"stairs"],[-4.3,13.799,0.24,0.04,0.283,0.503,"stairs"],[-4.34,13.88,0.2,0.04,0.283,0.503,"stairs"],[-4.18,13.475,0.28,0.04,0.283,0.503,"stairs"],[-4.1,13.395,0.28,0.04,0.283,0.503,"stairs"],[-4.02,13.314,0.2,0.04,0.283,0.503,"stairs"],[-3.9,13.233,0.16,0.04,0.283,0.503,"stairs"],[-3.78,13.152,0.12,0.04,0.283,0.503,"stairs"],[-3.74,13.071,0.08,0.04,0.283,0.503,"stairs"],[-3.62,12.99,0.04,0.04,0.283,0.503,"stairs"],[-4.1,12.99,0.44,0.04,0.451,0.671,"stairs"],[-4.18,13.069,0.36,0.04,0.451,0.671,"stairs"],[-4.22,13.148,0.32,0.04,0.451,0.671,"stairs"],[-4.3,13.227,0.24,0.04,0.451,0.671,"stairs"],[-4.38,13.306,0.16,0.04,0.451,0.671,"stairs"],[-4.42,13.385,0.12,0.04,0.451,0.671,"stairs"],[-4.5,13.465,0.04,0.04,0.451,0.671,"stairs"],[-4.06,12.822,0.48,0.127,0.618,0.838,"stairs"],[-4.06,12.568,0.48,0.127,0.786,1.006,"stairs"],[-4.06,12.312,0.48,0.127,0.954,1.174,"stairs"],[-4.06,12.058,0.48,0.127,1.121,1.341,"stairs"],[-4.06,11.803,0.48,0.127,1.289,1.509,"stairs"],[-4.06,11.548,0.48,0.127,1.456,1.676,"stairs"],[-4.5,11.143,0.04,0.277,1.624,1.844,"stairs"],[-4.38,11.182,0.08,0.238,1.624,1.844,"stairs"],[-4.26,11.222,0.04,0.198,1.624,1.844,"stairs"],[-4.14,11.262,0.08,0.158,1.624,1.844,"stairs"],[-3.98,11.301,0.08,0.119,1.624,1.844,"stairs"],[-3.86,11.341,0.04,0.079,1.624,1.844,"stairs"],[-3.74,11.38,0.08,0.04,1.624,1.844,"stairs"],[-4.34,10.66,0.2,0.2,1.792,2.012,"stairs"],[-4.18,10.9,0.28,0.04,1.792,2.012,"stairs"],[-4.1,10.98,0.28,0.04,1.792,2.012,"stairs"],[-4.02,11.06,0.2,0.04,1.792,2.012,"stairs"],[-4.1,10.7,0.04,0.16,1.792,2.012,"stairs"],[-4.02,10.74,0.04,0.12,1.792,2.012,"stairs"],[-3.9,11.14,0.16,0.04,1.792,2.012,"stairs"],[-3.94,10.82,0.04,0.04,1.792,2.012,"stairs"],[-3.78,11.22,0.12,0.04,1.792,2.012,"stairs"],[-3.74,11.3,0.08,0.04,1.792,2.012,"stairs"],[-3.62,11.38,0.04,0.04,1.792,2.012,"stairs"],[-3.857,10.5,0.277,0.04,1.959,2.179,"stairs"],[-3.818,10.62,0.238,0.08,1.959,2.179,"stairs"],[-3.778,10.74,0.198,0.04,1.959,2.179,"stairs"],[-3.738,10.86,0.158,0.08,1.959,2.179,"stairs"],[-3.699,11.02,0.119,0.08,1.959,2.179,"stairs"],[-3.659,11.14,0.079,0.04,1.959,2.179,"stairs"],[-3.62,11.26,0.04,0.08,1.959,2.179,"stairs"],[-3.437,10.94,0.143,0.48,2.127,2.347,"stairs"],[-3.15,10.94,0.143,0.48,2.295,2.515,"stairs"],[-2.863,10.94,0.143,0.48,2.462,2.682,"stairs"],[-1.16,8.375,3.54,2.075,2.55,2.85,"patro"],[-4.625,12.275,0.075,1.825,2.55,2.85,"patro"],[-1.085,14.0,3.465,0.1,2.55,2.85,"patro"],[-0.587,12.65,2.967,1.25,2.55,2.85,"patro"],[-0.163,10.925,2.543,0.475,2.55,2.85,"patro"],[2.84,10.195,0.54,1.965,2.52,2.82,"patro"],[-1.3,6.915,3.25,0.065,4.265,8.0,"strop"],[-1.3,13.465,3.25,0.065,4.265,8.0,"strop"],[-1.3,7.045,3.25,0.065,4.382,8.0,"strop"],[-1.3,13.335,3.25,0.065,4.382,8.0,"strop"],[-1.3,7.175,3.25,0.065,4.499,8.0,"strop"],[-1.3,13.205,3.25,0.065,4.499,8.0,"strop"],[-6.65,11.85,1.65,3.75,2.35,2.45,"strecha"],[-1.9,4.875,3.1,1.125,2.4,2.5,"strecha"],[-7.2,-9.1,1.7,2.1,2.3,2.4,"strecha"],[-22.8,-15.8,1.1,2.2,2.2,2.3,"strecha"],[17.1,-4.25,1.7,2.95,2.4,2.5,"strecha"]],"cir":[[18.4,-4.1,0.22,0.5]],"podlahy":[[-5.0,6.0,2.382,14.38,0.0],[2.382,8.494,3.13,11.886,0.0],[-5.0,3.75,1.2,6.0,-0.05],[-8.3,8.1,-5.0,28.0,-0.13],[2.38,5.1,4.3,15.6,-0.13],[1.2,5.1,2.38,6.0,-0.13],[-5.0,14.38,2.38,15.6,-0.13],[-2.9,14.38,0.1,15.75,-0.03],[-2.1,15.6,-0.6,19.5,-0.13],[-5.0,19.5,-0.6,21.0,-0.13],[-8.9,-11.2,-5.45,-7.0,0.138],[-5.08,-11.55,-2.75,-6.85,-0.1],[-5.46,-8.75,-5.14,-7.45,0.02],[-4.05,-6.65,-2.85,3.72,-0.1],[-2.85,2.5,26.0,3.7,-0.1],[15.35,-1.2,16.55,2.5,-0.1],[21.4,3.7,26.0,6.7,-0.1],[-2.85,-5.6,5.8,-4.4,-0.1],[4.6,-11.6,5.8,-5.6,-0.1],[-10.2,1.1,-4.05,2.3,-0.1],[-20.4,-3.4,-4.05,-2.2,-0.1],[-20.4,-12.9,-19.2,-3.4,-0.1],[-23.5,-12.9,-20.4,-11.7,-0.1],[-15.95,0.05,-14.85,1.15,1.25],[-23.9,-18.0,-21.7,-13.6,0.02],[-23.4,-13.6,-22.45,-13.2,-0.1]],"dvere":[[-2.67,11.56,1.0,0.0,0.54,0.0],[-1.54,11.56,1.0,0.0,0.86,0.0],[-0.902,11.56,-1.0,0.0,0.385,0.0],[0.105,11.56,1.0,0.0,0.55,0.0],[-0.5,13.125,0.0,1.0,0.65,0.0],[-1.505,14.21,1.0,0.0,0.93,0.0],[-1.66,6.16,1.0,0.0,0.72,0.0],[-0.94,6.16,-1.0,0.0,0.72,0.0],[-1.567,9.615,0.702,-0.712,0.74,2.85],[-0.42,9.613,0.712,0.702,0.67,2.85],[-0.421,10.778,-0.7,0.715,0.7,2.85],[-1.85,11.485,1.0,0.0,0.66,2.85],[2.22,8.93,0.0,1.0,0.9,2.85],[2.22,11.44,0.0,-1.0,0.9,2.85],[-5.53,-7.711,0.0,-1.0,0.754,0.158],[-5.53,-8.469,0.0,1.0,0.754,0.158],[15.92,-1.2,1.0,0.0,1.16,-0.2],[-22.925,-13.6,1.0,0.0,0.81,0.02]],"sad":[[-13.6,-6.6,0.95,"jablko",3.223],[-11.8,-10.2,1.0,"hruska",3.339],[-7.2,-14.4,0.9,"jablko",3.831],[-2.8,-15.0,0.85,"svestka",3.718],[8.6,-7.4,1.0,"tresen",5.36],[-12.4,-15.0,1.0,"hruska",3.39],[-8.6,-1.6,0.72,"svestka",0.504],[8.0,-1.4,0.9,"jablko",3.342],[11.6,7.4,0.85,"tresen",3.829],[2.0,-16.0,0.85,"svestka",2.837],[-19.02,-21.156,0.955,"jablko",4.222],[-14.018,-21.839,0.895,"tresen",1.739],[-9.504,-21.623,0.996,"hruska",0.803],[-4.503,-21.423,0.955,"svestka",5.319],[0.505,-21.231,0.929,"jablko",3.926],[4.752,-21.944,1.035,"tresen",6.159],[-19.203,-26.753,1.036,"hruska",2.187],[-14.147,-26.323,1.061,"svestka",0.902],[-9.05,-26.08,0.946,"jablko",0.16],[-5.023,-26.059,0.974,"tresen",3.314],[-0.03,-26.398,1.034,"hruska",0.56],[5.144,-26.855,0.961,"svestka",3.999],[-18.516,-31.372,0.967,"jablko",2.223],[-14.652,-31.067,0.955,"tresen",4.785],[-9.6,-31.245,0.937,"hruska",5.307],[-4.94,-31.681,1.008,"svestka",3.929],[-0.175,-31.431,0.944,"jablko",5.905],[5.353,-31.17,0.953,"tresen",5.788]],"nab":[["modern_coffee_table_01",-2.75,0.014,8.12,1.571,1],["modern_arm_chair_01",-1.65,0.014,8.45,-2.35,1],["modern_wooden_cabinet",-3.22,0.0,9.93,3.142,0.92],["ceramic_vase_01",-4.18,0.626,9.94,0.0,0.85],["pachira_aquatica_01",1.55,0.0,6.95,2.2,1],["potted_plant_04",-4.38,0.72,8.8,0.6,1.3],["wooden_bowl_01",-4.38,0.72,9.25,0.0,0.8],["wall_clock",-4.525,1.85,9.1,1.571,1.1],["dining_chair_02",0.42,0.0,7.52,0.0,1],["dining_chair_02",0.42,0.0,8.88,3.142,1],["dining_chair_02",1.17,0.0,7.52,0.0,1],["dining_chair_02",1.17,0.0,8.88,3.142,1],["dining_chair_02",-0.22,0.0,8.2,1.571,1],["tea_set_01",0.9,0.75,8.2,0.4,1],["wooden_bowl_01",0.45,0.75,8.2,0.0,0.9],["food_apple_01",0.42,0.785,8.17,0.0,0.9],["lemon",0.49,0.82,8.22,2.0,0.9],["food_apple_01",0.43,0.785,8.26,4.0,0.9],["modern_ceiling_lamp_01",0.8,1.36,8.2,0.0,1.02],["modern_ceiling_lamp_01",-2.7,1.45,8.3,0.0,0.95],["lemon",2.35,0.94,9.2,1.0,1],["food_apple_01",2.45,0.91,9.3,1.0,1],["food_apple_01",2.32,0.91,9.35,2.0,1],["potted_plant_04",2.55,1.02,10.8,1.0,0.9],["desk_lamp_arm_01",-4.28,3.372,8.98,1.6,0.62],["ceramic_vase_01",-1.28,3.602,6.95,1.0,0.8],["modern_ceiling_lamp_01",-2.8,4.757,8.6,0.0,0.55],["desk_lamp_arm_01",1.6,3.647,6.75,0.7,0.62],["modern_ceiling_lamp_01",0.5,4.815,8.7,0.0,0.5],["desk_lamp_arm_01",1.6,3.647,13.63,2.4,0.62],["modern_ceiling_lamp_01",0.5,4.815,11.68,0.0,0.5],["outdoor_table_chair_set_01",-2.7,-0.05,4.85,0.3,1],["covered_car",-6.65,-0.13,11.1,0.0,1.02],["potted_plant_04",-6.12,0.918,-7.3,1.0,1]]};
/* =====================================================================
   MAPA: DŮM NA LOUCE (den) — podle projektu krovak1/zahrada
   Kolize a podlahy jsou v ZAHRADA a vznikají hned, viditelná geometrie
   se doplní po načtení models/zahrada.glb. Posun: x = X - 5, z = Z + 6.
   ===================================================================== */
const zSmooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const ZPOND = { x: 10.5, z: -15.5, rx: 4.4, rz: 3.3, y: -0.42 };
function zahradaTerrain(x, z) {
  const X = x + 5, Z = z - 6, d = Math.hypot(X - 3, Z - 5);
  const q = Math.hypot((x - ZPOND.x) / ZPOND.rx, (z - ZPOND.z) / ZPOND.rz);
  return -0.2 + zSmooth(40, 110, d) * (2.6 * Math.sin(X * 0.021 + 1) * Math.cos(Z * 0.017 + 0.4) + 1.1 * Math.sin(X * 0.043 + Z * 0.031))
    + zSmooth(80, 200, d) * 9 - (1 - zSmooth(0.55, 1.15, q)) * 0.75;
}
function Hzahrada(x, z) { // podlahy domu, chaty a chodníky patří k terénu
  let y = -9;
  for (const f of ZAHRADA.podlahy) if (x > f[0] && x < f[2] && z > f[1] && z < f[3] && f[4] > y) y = f[4];
  return y > -9 ? y : zahradaTerrain(x, z);
}
MAPS.zahrada = {
  name: 'DŮM NA LOUCE', sub: 'ubraň dům, chatu i slepice', h: Hzahrada, bound: 40, gen: genZahrada, spawn: [-3.6, 23, 0], droneH: [9, 12],
  // patro domu: obdélník, výška podlahy a střed schodiště pro navigaci
  upper: { x0: -4.6, x1: 3.3, z0: 6.4, z1: 14, y: 2.85, hole: [-4.55, -2.72, 10.46, 13.92],
    stairs: [[-2.55, 13.42], [-3.35, 13.45], [-4.02, 13.42], [-4.06, 12.6], [-4.06, 11.4], [-4.03, 10.95], [-3.3, 10.94], [-2.9, 10.94]], top: [-2.35, 10.9] },
  look: { sky: [0x2f6fc4, 0x86b6e6, 0xdfe8e4], glow: 0x000000, stars: false, fog: [0xbfd3e2, 0.0052], exposure: 1.02, sun: [0xfff1d6, 3.6], sunDir: [-62, 105, 48],
    disc: [0xfffbe8, 0xffe7b0, 22], hemi: [0xe2ebf7, 0xc6c3ba, 0.95], bloom: [0.22, 0.97], beam: 0.5, env: 0.85 },
};

/* ---------- materiály ---------- */
const ZM = {};
function zahradaMat(f) {
  if (ZM[f]) return ZM[f];
  // barvy vrcholů jsou uložené poloviční, aby se vešly i světlejší než 1
  const o = { vertexColors: true, color: 0xffffff, roughness: 0.85 };
  if (f === 'kov') Object.assign(o, { metalness: 0.75, roughness: 0.4 });
  if (f === 'lesk') o.roughness = 0.4;
  if (f === 'taska') o.roughness = 0.6;
  if (f === 'svetlo') Object.assign(o, { emissive: 0xffe2ad, emissiveIntensity: 0.6 });
  if (f === 'sklo') Object.assign(o, { vertexColors: false, color: 0xbfd6dd, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
  if (f === 'sit') Object.assign(o, { vertexColors: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, map: canvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s); g.strokeStyle = '#1f4a3c'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(s, 0); g.lineTo(0, s); g.stroke(); }) });
  const m = ZM[f] = new THREE.MeshStandardMaterial(o);
  if (o.vertexColors) m.color.setScalar(2);
  if (['cihla', 'podlaha', 'srub', 'dlazba', 'drevo', 'beton', 'preklizka', 'osb'].includes(f)) installSurface(m, 'zahrada_' + f, 1);
  return m;
}
const zGlb = new Map(), zSurf = { cihla: 'concrete', beton: 'concrete', dlazba: 'concrete', barva: 'concrete', srub: 'wood', drevo: 'wood', podlaha: 'wood', preklizka: 'wood', osb: 'wood', taska: 'concrete', kov: 'metal' };
function zahradaModel(name) { // geometrie se mezi načteními mapy sdílí
  if (!zGlb.has(name)) zGlb.set(name, new GLTFLoader().loadAsync('models/' + name + '.glb').then(({ scene: g }) => { g.updateMatrixWorld(true); g.traverse((o) => { if (o.geometry) o.geometry.userData.shared = true; }); return g; }));
  return zGlb.get(name);
}

// Na nízkou kvalitu a na telefonu stačí třetina listů, jsou uložené v náhodném pořadí.
function zahradaRidke(g) {
  const c = g.clone(); c.setDrawRange(0, Math.floor(g.index.count * 0.36 / 6) * 6); return c;
}

function genZahrada() {
  setAmbient(null);
  const low = IS_TOUCH || !HIGH(), full = curH;
  // terén bez podlah, jinak by prosvítal pod dlažbou
  curH = zahradaTerrain;
  const cA = new THREE.Color(0x7d9a48), cB = new THREE.Color(0x5f8238), cW = new THREE.Color(0xcfae62), cO = new THREE.Color(0x59402a), cL = new THREE.Color(0x6a5136);
  terrain = makeTerrain(400, 100, M.ground, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.09 + Math.cos(z * 0.07) * 2));
    if (x > 28 && z < 22 && x < 115) { if (z > -14) c.copy(cO).multiplyScalar(0.8 + 0.3 * Math.sin(z * 4.2)); else c.copy(cW); }
    if (x > 15.3 && x < 18.9 && z > -7.3 && z < -1.2) c.lerp(cL, 0.85);
    if (Math.hypot((x - ZPOND.x) / ZPOND.rx, (z - ZPOND.z) / ZPOND.rz) < 1) c.copy(cL).multiplyScalar(0.6);
  }, 'grass');
  curH = full;

  // kolize domu, chaty, kurníku, včelína a nábytku
  for (const [x, z, hw, hd, bottom, top, kind] of ZAHRADA.box) {
    const c = { t: 'b', x, z, hw, hd, top, kind };
    if (bottom !== null) c.bottom = bottom;
    colliders.push(c);
    if (bottom === null && kind !== 'stairs' && kind !== 'strecha') mapMarks.push(c);
    if (kind === 'nabytek' || kind === 'patro') { // neviditelná tělesa pro střely
      const b = bottom ?? top - 1.2, m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, Math.max(0.05, top - b), hd * 2), M.concrete);
      m.position.set(x, (top + b) / 2, z); m.visible = false; m.userData.surf = 'wood'; world.add(m); solidMeshes.push(m);
    }
  }
  for (const [x, z, r, top] of ZAHRADA.cir) addCircle(x, z, r, top, 'column');

  // stromy: kmeny hned, koruny po načtení
  const listnac = [[-23, 5, 1], [21.5, -21, 0.95], [-14, 37, 1.15], [22, 25, 1.1], [-32, -18, 1.2]], smrk = [[10, 13.5, 0.9], [-17, 12, 0.8], [23.6, -15.5, 1], [11.8, 9.6, 0.65], [-15.8, 16, 0.6], [-26.5, -5, 1], [24.4, 24, 0.95]];
  const kmen = (x, z, r) => { const y = H(x, z), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.2, 2.6, 7), M.bark); m.position.set(x, y + 1.3, z); m.visible = false; m.userData.surf = 'wood'; world.add(m); solidMeshes.push(m); addCircle(x, z, r); };
  const sad = ZAHRADA.sad.map(([x, z, s, , r]) => [x, z, s, r]);
  sad.forEach(([x, z, s]) => kmen(x, z, 0.2 * s)); listnac.forEach(([x, z, s]) => kmen(x, z, 0.36 * s)); smrk.forEach(([x, z, s]) => kmen(x, z, 0.16 * s));
  const les = (name, list) => zahradaModel(name).then((g) => {
    if (MAP.id !== 'zahrada' || list.world !== terrain) return;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const leaf = o.material.name === 'leaves';
      if (leaf) { o.material.side = THREE.DoubleSide; o.material.alphaTest = 0.4; o.material.transparent = false; } o.material.metalness = 0;
      const geo = leaf && low ? zahradaRidke(o.geometry) : o.geometry, im = new THREE.InstancedMesh(geo, o.material, list.length), a = new THREE.Matrix4();
      list.forEach(([x, z, s, r = x * 1.7 + z], i) => im.setMatrixAt(i, a.compose(new V3(x, H(x, z) - 0.04, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0)), new V3(s, s, s)).multiply(o.matrixWorld)));
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); world.add(im);
    });
    if (moon.shadow) moon.shadow.needsUpdate = true;
  }).catch(() => console.warn('Missing model', name));
  for (const [n, l] of [['zahrada_ovocny', sad], ['zahrada_listnac', listnac], ['zahrada_smrk', smrk]]) { l.world = terrain; les(n, l); }

  // dům a ostatní stavby
  const here = terrain;
  zahradaModel('zahrada').then((g) => {
    if (terrain !== here) return;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const [f, , , solidFlag] = o.name.split('_'), m = new THREE.Mesh(o.geometry, zahradaMat(f));
      m.applyMatrix4(o.matrixWorld); m.name = o.name;
      m.castShadow = f !== 'sklo' && f !== 'sit' && f !== 'svetlo'; m.receiveShadow = f !== 'sklo'; if (f === 'sklo' || f === 'sit') m.renderOrder = 2;
      m.userData.surf = zSurf[f] || 'wood';
      world.add(m);
      if (solidFlag === '1' && f !== 'sklo') { solidMeshes.push(m); staticShootables.push(m); }
    });
    rebuildShootables(); moon.shadow.needsUpdate = true; MAP.ready = true;
  }).catch((e) => console.warn('Missing model zahrada', e));
  MAP.ready = false;
  const nabytek = new Map();
  for (const [n, x, y, z, ry, s] of ZAHRADA.nab) if (ZNAB.includes(n)) (nabytek.get(n) || nabytek.set(n, []).get(n)).push([x, y, z, ry, s]);
  for (const [n, list] of nabytek) zahradaModel('zahrada_' + n).then((g) => {
    if (terrain !== here) return;
    for (const [x, y, z, ry, s] of list) { const c = g.clone(); c.position.set(x, y, z); c.rotation.y = ry; c.scale.setScalar(s); c.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (n === 'dining_chair_02') o.material.color.setRGB(2.6, 2.4, 2.2); if (n === 'covered_car') o.material.color.setRGB(1.5, 2.4, 4.2); } }); world.add(c); }
  }).catch(() => console.warn('Missing model', n));

  zahradaZelen(low);
  // úkryty na louce
  crate(-12, 24, 2); crate(-10.8, 24.2); crate(8.5, 22, 1); crate(9.7, 21.6, 2); crate(-22, -6, 2); crate(-20.8, -6.2); crate(4, -22, 1); crate(24, -6, 2); crate(-1.5, -13.5, 1);
  sandbags(-9.5, 19.2, 4, true); sandbags(13, 3.5, 4, false); sandbags(-15, 3, 4, false); sandbags(0.5, -26.5, 5, true); sandbags(23, 9, 4, true); sandbags(-24, -26, 4, true);
}
const ZNAB = ['modern_coffee_table_01', 'modern_arm_chair_01', 'modern_wooden_cabinet', 'dining_chair_02', 'outdoor_table_chair_set_01', 'covered_car'];

const zLeafMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
const zBaleMat = new THREE.MeshStandardMaterial({ roughness: 1, map: canvasTex(128, (g, s) => { g.fillStyle = '#c9a552'; g.fillRect(0, 0, s, s); for (let i = 0; i < 1500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(110,78,24,.35)' : 'rgba(255,236,170,.3)'; g.fillRect(R() * s, R() * s, 1, 4 + R() * 14); } }, 3, 1) });
const zWaterMat = new THREE.MeshStandardMaterial({ color: 0x51613a, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.88 });
function zahradaZelen(low) {
  // jezírko s rákosím
  const w = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), zWaterMat); w.scale.set(ZPOND.rx, 1, ZPOND.rz); w.position.set(ZPOND.x, ZPOND.y, ZPOND.z); w.receiveShadow = true; world.add(w);
  const rakos = [], palice = [];
  for (let i = 0; i < (low ? 90 : 220); i++) { const a = 2.6 + srnd() * 2.9, q = 0.72 + srnd() * 0.34, x = ZPOND.x + Math.cos(a) * ZPOND.rx * q, z = ZPOND.z + Math.sin(a) * ZPOND.rz * q, h = 1.1 + srnd() * 0.8, y = zahradaTerrain(x, z); rakos.push({ x, z, y, sx: 1, sy: h, sz: 1, ry: srnd() * 6, tx: (srnd() - 0.5) * 0.2, tz: (srnd() - 0.5) * 0.2, c: srnd() < 0.5 ? 0x7f9440 : 0x94a552 }); if (i % 4 === 0) palice.push({ x, z, y: y + h, c: 0x4a2a16 }); }
  const st = new THREE.ConeGeometry(0.022, 1, 4); st.translate(0, 0.5, 0); scatter(st, zLeafMat, rakos); scatter(new THREE.CylinderGeometry(0.028, 0.028, 0.18, 6), zLeafMat, palice);
  // záhony: jahody, salát, květiny a rajčata (y = horní hrana hlíny)
  const list = [], plod = [], kv = [0xd8436c, 0xf0c33c, 0xf2efe6, 0x8f5bc7];
  const zah = [[-0.5, -3.8, 0], [-0.5, -0.3, 0], [1.5, -3.8, 1], [1.5, -0.3, 2], [3.5, -3.8, 3], [3.5, -0.3, 1]];
  for (const [x0, z0, typ] of zah) for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
    const x = x0 + 0.17 + i * 0.29, z = z0 + 0.2 + j * 0.3, y = 0.06, h = typ === 3 ? 0.55 : 0.1;
    list.push({ x, z, y: y + h, sx: typ === 3 ? 0.13 : 0.15, sy: h, sz: typ === 3 ? 0.13 : 0.15, ry: srnd() * 6, c: typ === 2 ? 0x9cc653 : [0x3f7a34, 0x4d8a3c][j % 2] });
    if (typ === 0) plod.push({ x: x + 0.12, z, y: y + 0.06, s: 0.035, c: 0xd11a22 }); if (typ === 1) plod.push({ x, z, y: y + 0.24, s: 0.05, c: kv[(i + j) % 4] });
    if (typ === 3) for (let k = 0; k < 3; k++) plod.push({ x: x + Math.cos(k * 2.1) * 0.12, z: z + Math.sin(k * 2.1) * 0.12, y: y + 0.3 + k * 0.25, s: 0.055, c: 0xd3301f });
  }
  scatter(new THREE.IcosahedronGeometry(1, 0), zLeafMat, list, { shadow: !low }); scatter(new THREE.SphereGeometry(1, 7, 5), zLeafMat, plod);
  for (const [x0, z0] of zah) { const c = { t: 'b', x: x0 + 0.6, z: z0 + 1.25, hw: 0.6, hd: 1.25, top: 0.1, kind: 'plot' }; colliders.push(c); mapMarks.push(c); }
  // balíky slámy a traktor
  const bg = new THREE.CylinderGeometry(0.68, 0.68, 1.2, 20); bg.rotateZ(Math.PI / 2);
  for (const [x, z, a] of [[19.6, 13.6, 0.3], [21.1, 15.2, 1.2], [22.9, 12.6, 2.2], [25, 16.5, 0.8], [18.2, 17.2, 1.9], [25.6, -8.4, 0.4], [25.2, -12.1, 1.3]]) { const m = new THREE.Mesh(bg.clone(), zBaleMat); m.position.set(x, H(x, z) + 0.66, z); m.rotation.y = a; solid(m, 'dirt'); addCircle(x, z, 0.8, H(x, z) + 1.32, 'balik'); }
  const tr = addBox(23.6, 4.4, 1.85, 0.95, 2.2, 'car'), tm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 1.5), M.metal); tm.position.set(tr.x, 0.75, tr.z); tm.visible = false; tm.userData.surf = 'metal'; world.add(tm); solidMeshes.push(tm);
  // tráva mimo dlažbu, záhony, výběh a pole
  const volno = (x, z) => spotFree(x, z, 0.35) && Hzahrada(x, z) === zahradaTerrain(x, z) && x < 27.5 && !(x > 15.2 && x < 19 && z > -7.4 && z < -1.1) && Math.hypot((x - ZPOND.x) / ZPOND.rx, (z - ZPOND.z) / ZPOND.rz) > 1.05;
  const tufts = freePts(HIGH() && !IS_TOUCH ? 6500 : IS_TOUCH ? 600 : 2200, 0.3, (x, z) => volno(x, z) && { x, z, y: zahradaTerrain(x, z) - 0.02, s: sr(0.45, 0.95), ry: sr(0, 6), c: _scC.setHSL(sr(0.21, 0.27), sr(0.48, 0.62), sr(0.5, 0.68)).clone() });
  scatter(HIGH() && !IS_TOUCH ? tuftG : tuftLowG, grassMat, tufts);
  scatter(flowerG, flowerMat, freePts(IS_TOUCH ? 60 : 260, 0.3, (x, z) => volno(x, z) && { x, z, y: zahradaTerrain(x, z), s: sr(0.7, 1.1), c: [0xf4d23c, 0xffffff, 0xf0b0d0][Math.floor(srnd() * 3)] }));
  // les kolem louky z předrenderovaných stromů
  if (typeof Image === 'undefined') return;
  const loader = new THREE.TextureLoader(), here = terrain;
  for (const [name, n, r0, r1, wide, tall] of [['zahrada_les_l', low ? 130 : 260, 62, 125, 1.28, 13], ['zahrada_les_s', low ? 220 : 520, 58, 140, 0.62, 16]]) {
    const pts = []; for (let i = 0; i < n; i++) { const a = srnd() * 6.283, r = r0 + Math.pow(srnd(), 1.4) * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r, s = tall * (0.7 + srnd() * 0.6), v = 0.62 + srnd() * 0.3; if (x > 40 && z < 26 && z > -80 && r < 118) continue; pts.push({ x, z, y: zahradaTerrain(x, z) - 0.3, s, ry: srnd() * 6, c: new THREE.Color(v, v, v * 0.92) }); }
    const pos = [], uv = [], nor = []; for (const k of [0, 1]) { const c = k ? 0 : wide / 2, s = k ? wide / 2 : 0; for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(c * i, j, s * i); uv.push((i + 1) / 2, j); nor.push(0, 1, 0); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    loader.loadAsync('textures/' + name + '.webp').then((t) => { if (terrain !== here) return; t.colorSpace = THREE.SRGBColorSpace; const im = scatter(g, new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide }), pts); im.frustumCulled = false; }).catch(() => console.warn('Missing forest'));
  }
}
/* Jižní tržiště a kaňon. Pevné detaily mimo průchody, světla a dekorace
   používají sdílené materiály. Všechny souřadnice jsou v prostoru mapy. */
function wovenPattern(background, band, gold) {
  return new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:0.94,
    map:canvasTex(512,(g,n)=>{
      g.fillStyle=background; g.fillRect(0,0,n,n);
      function diamond(x,y,r,color) {
        g.fillStyle=color; g.beginPath(); g.moveTo(x-r,y); g.lineTo(x,y-r);
        g.lineTo(x+r,y); g.lineTo(x,y+r); g.closePath(); g.fill();
      }
      for(let x=0;x<=512;x+=128) for(let y=0;y<=512;y+=128) {
        diamond(x,y,60,band); diamond(x,y,51,background); diamond(x,y,32,gold);
        diamond(x,y,25,band); diamond(x,y,11,background); diamond(x+64,y+64,8,gold);
      }
      for(const x of [0,448]) {
        g.fillStyle=band;g.fillRect(x,0,64,n);
        g.fillStyle=gold;g.fillRect(x+5,0,3,n);g.fillRect(x+56,0,3,n);
        for(let y=0;y<n;y+=48) { diamond(x+32,y,20,gold);diamond(x+32,y,12,background); }
      }
      for(let i=0;i<n;i+=3) {
        g.fillStyle='#ffedbc25';g.fillRect(0,i,n,1);
        g.fillStyle='#1f122323';g.fillRect(i,0,1,n);
      }
    })});
}
const soukRed=wovenPattern('#a22921','#451d32','#f3b84d');
const soukBlue=wovenPattern('#116c78','#162845','#f7d789');
const brass=new THREE.MeshStandardMaterial({color:0xc78732,roughness:0.38,metalness:0.56});
const glazed=new THREE.MeshStandardMaterial({color:0x16888a,roughness:0.29,metalness:0.18});
const lanternGlass=new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,1.35,0.28)});
function terrainStrip(x,z,w,d,mat,repeat=1,lift=0.045) {
  const geo=new THREE.PlaneGeometry(w,d,Math.ceil(w*2),Math.ceil(d*2)).rotateX(-Math.PI/2);
  const a=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<a.count;i++) {
    a.setY(i,H(x+a.getX(i),z+a.getZ(i))+lift);
    uv.setY(i,uv.getY(i)*repeat);
  }
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,mat);
  mesh.position.set(x,0,z);mesh.receiveShadow=true;world.add(mesh);
  return mesh;
}
function dressSouk() {
  const poles=[], trim=[], lamps=[], caps=[], spires=[], domes=[], drums=[];
  const hang=(x,y,z,s)=>{
    lamps.push({x,y,z,s,sy:1.55});
    for(const dir of [-1,1]) caps.push({x,y:y+dir*s*0.68,z,s,sy:0.28});
    trim.push({x,y:y-s*1.03,z,sx:s*0.24,sy:s*0.57,sz:s*0.24});
  };
  for(let i=0;i<5;i++){
    const z=76-i*8;
    terrainStrip(0,z,3.8,7.8,i%2?soukBlue:soukRed,2).name='wovenRunner';
  }
  // Oblouky látky se pohybují jen uprostřed, konce drží na sloupech stánků.
  for(let j=0;j<4;j++) {
    const z=66-8*j, h=5.8+(j%2)*0.8;
    for(const sign of [-1,1]){
      const x=sign*8.15,y=H(x,z);
      poles.push({x,y:(h+y)/2,z,sx:0.16,sy:h-y+0.4,sz:0.16});
      trim.push({x,y:h,z,sx:0.32,sy:0.28,sz:0.32});
      // Upevňovací lana sahají k okrajům plachty.
      poles.push({x,y:h,z,sx:0.14,sy:0.14,sz:4.4});
    }
    const geo=new THREE.PlaneGeometry(16.3,4.2,32,8).rotateX(-Math.PI/2);
    const a=geo.attributes.position, uv=geo.attributes.uv;
    for(let i=0;i<a.count;i++) {const u=uv.getX(i);uv.setXY(i,uv.getY(i),u*4);}
    const cloth=new THREE.Mesh(geo,j%2?soukRed:soukBlue);
    cloth.position.set(0,h,z);cloth.name='marketCanopy';cloth.castShadow=true;world.add(cloth);
    const wave=t=>{
      for(let i=0;i<a.count;i++){
        const x=a.getX(i), d=a.getZ(i), k=1-(x/8.15)**2;
        a.setY(i,k*(-1.28+0.14*Math.sin(d*3+t*1.6+x*0.45)+0.05*Math.cos(x*5)));
      }
      a.needsUpdate=true;
    };
    wave(0);geo.computeVertexNormals();
    worldAnims.push((dt,t)=>{if(Math.abs(camera.position.z-z)<55) wave(t);});
    for(let i=-3;i<=3;i++){
      const x=i*2.15, y=h-1.28*(1-(x/8.15)**2);
      trim.push({x,y:y-0.18,z:z+1.94,sx:0.03,sy:0.64,sz:0.03});
      hang(x,y-0.68,z+1.94,i===0?0.34:0.21);
    }
  }
  // Tyrkysové kupole nad tržištěm a věžemi kolem studny.
  for(const [x,z,r] of [[-24,50,5],[24,50,5],[-13,27,3.7],[13,27,3.7],[27,27,4],[-13,-27,3.7],[13,-27,3.7],[27,-27,4]]) {
    const roof=colliders.find(c=>c.kind==='wall' && c.x===x && c.z===z);
    if(!roof) continue;
    const y=roof.top;
    drums.push({x,y:y+0.65,z,sx:r,sz:r,sy:1.4});
    caps.push({x,y:y+1.35,z,sx:r*1.04,sz:r*1.04,sy:0.24});
    domes.push({x,y:y+1.48,z,s:r,sy:1.18});
    spires.push({x,y:y+1.48+r*1.18,z,sy:2.8});
  }
  for(const z of [-22,22]) for(const x of [-4.3,4.3]){
    trim.push({x,y:H(x,z)+3.6,z,sx:0.44,sy:0.05,sz:2.4});
    hang(x,3.04,z+Math.sign(z)*1.12,0.32);
  }
  scatter(new THREE.BoxGeometry(),DM.beam,poles,{shadow:true});
  scatter(new THREE.BoxGeometry(),brass,trim);
  scatter(new THREE.CylinderGeometry(0.86,0.86,1,8),lanternGlass,lamps);
  scatter(new THREE.CylinderGeometry(1,1,1,16),brass,caps);
  scatter(new THREE.CylinderGeometry(1,1,1,24),DM.ochre,drums);
  scatter(new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),glazed,domes,{shadow:true});
  scatter(new THREE.ConeGeometry(0.28,1,8),brass,spires);
}
const runwayMat=new THREE.MeshStandardMaterial({roughness:0.76,map:canvasTex(512,(g,n)=>{
  const random=mulberry32(283);
  g.fillStyle='#414650';g.fillRect(0,0,n,n);
  for(let i=0;i<65000;i++){
    g.fillStyle=random()<0.5?'#bec6c827':'#05080930';
    g.fillRect(random()*n,random()*n,1+random()*2,1.5);
  }
  for(const x of [18,480]){
    g.fillStyle='#db9223';g.fillRect(x,0,14,n);
    g.fillStyle='#fff4c8';g.fillRect(x+5,0,3,n);
  }
  g.fillStyle='#ddd3b1';g.fillRect(252,52,8,198);
  for(let i=0;i<2;i++){
    const x=i===0?62:390;
    g.beginPath();g.moveTo(x,290);g.lineTo(x+30,260);g.lineTo(x+60,290);
    g.lineTo(x+60,308);g.lineTo(x+30,278);g.lineTo(x,308);g.fill();
  }
  for(let i=0;i<2;i++){
    g.fillStyle='#191f26';g.fillRect(0,i*256,n,3);
    for(let x=50;x<500;x+=46) g.fillRect(x,i*256+6,3,3);
  }
  for(let i=0;i<4500;i++) {g.fillStyle='#282d383f';g.fillRect(random()*n,random()*n,2,random()*20);}
})});
// Zachovat směrové šipky a vodicí pruhy na asfaltu.
installSurface(runwayMat,'asphalt_02',1,t=>canvasTex(512,(g,n)=>{
  g.drawImage(t.image,0,0,n,n);
  const old=runwayMat.userData.scan.original.image;
  for(const [x,y,w,h] of [[18,0,14,512],[480,0,14,512],[252,52,8,198],[62,260,61,49],[390,260,61,49]])
    g.drawImage(old,x,y,w,h,x,y,w,h);
}));
const towerSign = new THREE.MeshBasicMaterial({map:canvasTex(1024,(g,n)=>{
  g.scale(1,4);g.fillStyle='#101d2a';g.fillRect(0,0,n,256);
  g.fillStyle='#efac38';g.fillRect(0,0,240,256);
  g.fillStyle='#151a20';g.font='900 154px sans-serif';g.fillText('07',12,184);
  g.fillStyle='#f4eed7';g.font='bold 114px sans-serif';g.fillText('ZÁKLADNA',278,145,700);
  g.fillStyle='#6bf5ff';g.font='bold 41px sans-serif';g.fillText('K A Ň O N     /     V S T U P',288,218);
})});
const signalRed=new THREE.MeshBasicMaterial({color:new THREE.Color(3,0.07,0.01)});
const coldLamp=new THREE.MeshBasicMaterial({color:new THREE.Color(2.1,2.7,3.2)});
function dressOutpost() {
  const steel=[],dark=[],hazard=[],amber=[],blue=[],beacons=[],floods=[];
  const box=(list,x,y,z,sx,sy,sz,tz=0)=>list.push({x,y,z,sx,sy,sz,tz});
  terrainStrip(0,0,8,96,runwayMat,12,0.055).name='runway';
  // Trasa končí před vstupem do kasáren. Podpěry neleží v dráze hráče.
  for(const dir of [-1,1]){
    const z=dir*33,top=6.9;
    for(const side of [-1,1]){
      const x=side*5, y=H(x,z);
      const support=new THREE.Mesh(new THREE.BoxGeometry(0.82,top-y,1),BM.steel);
      support.position.set(x,(top+y)/2,z);solid(support,'metal');
      addBox(x,z,0.41,0.5,top,'post');
      box(hazard,x,1.25,z,0.84,0.48,1.02);
      box(steel,x,5.4,z,1.05,0.5,1.1);
      box(steel,x-side*1.05,5.57,z,0.27,3.03,0.65,-side*Math.PI/4);
      box(blue,x,3.45,z+dir*0.52,0.13,3.1,0.04);
      box(amber,x,3.45,z-dir*0.52,0.13,3.1,0.04);
      box(steel,x,7.85,z,0.13,2.3,0.13);
      box(beacons,x,9.1,z,0.21,0.27,0.21);
      box(dark,x,7.81,z,1.83,0.94,0.28);
      for(let j=0;j<2;j++)for(let i=-2;i<=2;i++)
        box(floods,x+i*0.34,7.63+j*0.36,z+dir*0.16,0.25,0.25,0.06);
      for(let k=0;k<4;k++)
        box(steel,x+side*0.49,1.9+k*0.78,z,0.2,0.13,0.94);
    }
    for(const h of [6.25,7.18]) box(steel,0,h,z,11.6,0.24,0.83);
    for(let j=-5;j<=5;j++) box(dark,j,6.7,z,0.15,1.33,0.45,(j%2?1:-1)*Math.PI/4);
    box(blue,0,6.1,z,8,0.08,0.36);
    for(const face of [-1,1]){
      const plate=new THREE.Mesh(new THREE.PlaneGeometry(5.8,1.45),towerSign);
      plate.position.set(0,6.89,z+face*0.46);plate.rotation.y=face>0?0:Math.PI;
      world.add(plate);
    }
    // Světla a číslované bloky po obou stranách údolí.
    for(const side of [-1,1]){
      for(let i=0;i<23;i++){
        const x=side*3.86, p=dir*(1+i*2);
        box(i%4?amber:blue,x,H(x,p)+0.085,p,0.13,0.05,0.86);
      }
      const x=side*12, p=dir*62, y=H(0,dir*60)+5.4;
      for(let i=0;i<4;i++){
        const h=y+1.6+i*3.2;
        for(const sign of [-1,1]){
          box(steel,x+sign*1.05,h,p,0.19,3.3,0.2);
          box(steel,x,h,p,0.13,3.81,0.13,sign*0.58);
        }
        box(dark,x,h+1.6,p,2.5,0.26,1);
      }
      box(steel,x,y+14,p,0.16,3.3,0.16);
      box(beacons,x,y+15.7,p,0.32,0.32,0.32);
      box(amber,x,y+12.9,p,2.5,0.09,1.1);
    }
  }
  scatter(new THREE.BoxGeometry(),BM.steel,steel,{shadow:true});
  scatter(new THREE.BoxGeometry(),M.metal,dark);
  scatter(new THREE.BoxGeometry(),BM.hazard,hazard);
  scatter(new THREE.BoxGeometry(),amberStrip,amber);
  scatter(new THREE.BoxGeometry(),cyanStrip,blue);
  scatter(new THREE.BoxGeometry(),coldLamp,floods);
  const flash=scatter(new THREE.BoxGeometry(),signalRed,beacons);
  worldAnims.push((dt,t)=>{flash.visible=t%1.6<0.24;});
}
loadMap(settings.map);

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
/* =====================================================================
   MODELY ZBRANÍ (RETROFLESHED, Sotudios, Gamekorp; viz models/weapons/CREDITS.md)
   Dokud se model nenačte, zůstává vidět původní procedurální zbraň.
   sight = výška mířidel nad počátkem modelu (musí sedět na osu při ADS),
   grip/hold = kde jsou v souřadnicích zbraně pravá a levá ruka procedurální verze.
   ===================================================================== */
const VM_MODELS = {
  pistol: { sight: 0.066, grip: [0, -0.098, 0.062] },
  rifle: { sight: 0.12, grip: [0, -0.15, 0.06], hold: [-0.002, -0.133, -0.4] },
  shotgun: { sight: 0.102, grip: [0, -0.105, 0.08], hold: [-0.002, -0.064, -0.33] },
  rocket: { sight: 0.125, grip: [0, -0.165, -0.04], hold: [-0.006, -0.16, -0.3] },
  // sci-fi a nůž nemají úchopové body, proto jsou zadané ručně
  plasma: { scale: 0.4, rotY: -Math.PI / 2, at: [0, -0.122, -0.2], muzzle: [0, -0.085, -0.46], move: [0, -0.04, -0.02], holdMove: [0, -0.06, 0.02], cell: [0, -0.09, -0.11] },
  knife: {},
};
function weaponPart(root, name) { let found = null; root.traverse((o) => { if (!found && o.name === name) found = o; }); return found; }
function registerModelMats(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (!MODEL_MATS.some((e) => e.m === m)) MODEL_MATS.push({ m, map: m.map, metalness: m.metalness });
  });
}
function hideProcedural(node, keep) {
  for (const c of node.children) {
    if (keep.includes(c)) continue;
    if (c.userData.arm) continue;
    if (c.isMesh) c.visible = false;
    hideProcedural(c, keep);
  }
}
function mountKnife(w, model) {
  const blade = w.g.children.find((c) => c.isGroup && c.children.length > 5);
  hideProcedural(blade, []);
  const size = new THREE.Box3().setFromObject(model).getSize(new V3()), center = new THREE.Box3().setFromObject(model).getCenter(new V3());
  model.position.sub(center);
  const flat = new THREE.Group(); flat.add(model); flat.rotation.x = Math.PI / 2;
  const holder = new THREE.Group(); holder.add(flat);
  holder.scale.setScalar(0.34 / Math.max(size.x, size.y, size.z));
  holder.rotation.z = -Math.PI / 2; holder.position.set(0, 0.08, 0);
  blade.add(holder);
}
function mountWeapon(w, cfg, model) {
  if (w.id === 'knife') return mountKnife(w, model);
  const moving = [w.magazine, w.slide, w.pump, w.warhead].filter(Boolean);
  // před přepojením dílů vrátit zbraň i díly do klidové polohy
  const saved = { p: w.g.position.clone(), r: w.g.rotation.clone(), v: w.g.visible };
  w.g.position.set(0, 0, 0); w.g.rotation.set(0, 0, 0);
  if (w.magazine) { w.magazine.position.set(0, 0, 0); w.magazine.rotation.set(0, 0, 0); }
  if (w.slide) w.slide.position.set(0, 0, 0);
  if (w.pump) w.pump.position.z = w.pumpZ;
  if (w.warhead) w.warhead.position.set(0, 0, 0);
  if (w.support) w.support.position.set(0, 0, 0);
  hideProcedural(w.g, [w.flash, w.shell, w.id === 'plasma' ? w.magazine : null]);

  const holder = new THREE.Group(); holder.add(model);
  let move, holdMove, muzzle;
  if (cfg.at) {
    const box = new THREE.Box3().setFromObject(model);
    model.position.sub(box.getCenter(new V3()));
    holder.scale.setScalar(cfg.scale); holder.rotation.y = cfg.rotY; holder.position.set(...cfg.at);
    move = new V3(...cfg.move); holdMove = new V3(...cfg.holdMove); muzzle = new V3(...cfg.muzzle);
    w.magazine.children.forEach((c) => c.position.add(new V3(0, cfg.cell[1] + 0.07, cfg.cell[2] + 0.07)));
  } else {
    model.updateMatrixWorld(true);
    const socket = (n) => { const o = weaponPart(model, n); return o ? o.getWorldPosition(new V3()) : null; };
    const grip = socket('Socket_Grip'), guard = socket('Socket_Handguard');
    holder.position.set(0, -cfg.sight, cfg.grip[2] - grip.z);
    move = grip.clone().add(holder.position).sub(new V3(...cfg.grip));
    holdMove = cfg.hold ? guard.clone().add(holder.position).sub(new V3(...cfg.hold)) : move;
    if (w.id === 'rocket') holdMove = move;
    muzzle = socket('Socket_Muzzle').add(holder.position);
    if (w.id === 'rocket') muzzle.z -= 0.34;
  }
  w.g.add(holder);
  w.hip.add(new V3(-0.02, 0.038, -0.055)); // zbraň o kus výš a dál, ať jsou vidět obě ruce (míření se nemění)
  // ruce se posunou k rukojeti a předpažbí nového modelu
  const shiftArms = (node, offset) => node.children.forEach((c) => {
    if (c.userData.arm) c.position.add(offset);
    else if (c !== holder) shiftArms(c, c === w.support || c === w.pump ? holdMove : offset);
  });
  shiftArms(w.g, move);
  w.flash.position.copy(muzzle);
  w.g.updateMatrixWorld(true);
  for (const [group, name] of [[w.magazine, 'Magazine'], [w.slide, 'Slide'], [w.pump, 'Pump'], [w.warhead, 'Warhead']]) {
    const part = group && weaponPart(model, name);
    if (part) group.attach(part);
  }
  w.g.position.copy(saved.p); w.g.rotation.copy(saved.r); w.g.visible = saved.v;
}
const weaponLoader = new GLTFLoader();
const weaponModelsReady = Promise.all(W.map((w) => {
  const cfg = VM_MODELS[w.id];
  return weaponLoader.loadAsync(`models/weapons/${w.id}.glb`).then(({ scene: model }) => {
    if (w.id !== 'plasma' && w.id !== 'knife') registerModelMats(model);
    mountWeapon(w, cfg, model);
  }).catch((e) => console.warn('Model zbraně se nenačetl:', w.id, e));
})).then(() => applySkin(settings.skin));
/* =====================================================================
   RUCE: "First Person hands rigged" od DavidFischer, CC BY 4.0
   (models/hands/license.txt). Model má kostru, prsty se ohýbají podle úchopu.
   Dokud se nenačte, zůstávají vidět procedurální ruce.
   ===================================================================== */
const WRIST_MAX = 30 * Math.PI / 180;
const HAND_LEN = 0.082; // vzdálenost zápěstí – kořen prostředníku ve hře
/* f = směr zápěstí → klouby, a = směr ukazovák → malík, at = posun středu dlaně, curl = ohyb prstů ve stupních */
const HAND_POSE = {
  grip: { side: 'R', f: [-0.08, -0.12, -1], a: [0, -1, 0.15], at: [0.027, -0.004, 0.012],
    curl: { index: [28, 45, 30], middle: [55, 80, 50], ring: [58, 80, 50], pinky: [62, 75, 50], thumb: [18, 28, 30] } },
  cup: { side: 'L', f: [0.5, 0.28, -0.82], a: [0.85, 0, 0.52], at: [-0.01, -0.03, 0.004],
    curl: { index: [28, 48, 35], middle: [32, 52, 38], ring: [36, 55, 40], pinky: [40, 58, 40], thumb: [0, 12, 15] } },
  wrap: { side: 'L', f: [0.3, -0.2, -1], a: [0, -1, -0.15], at: [-0.036, -0.012, -0.012],
    curl: { index: [45, 62, 40], middle: [50, 68, 40], ring: [52, 70, 40], pinky: [55, 70, 40], thumb: [5, 12, 15] } },
};
function handBone(root, name) {
  let found = null;
  const re = new RegExp('^' + name.replace(/\./g, '') + '_?\\d{2,3}$');
  root.traverse((o) => { if (!found && o.isBone && re.test(o.name.replace(/\./g, ''))) found = o; });
  return found;
}
const wpos = (o) => o.getWorldPosition(new V3());
function turnWorld(b, axis, deg) { // otočí kost kolem osy zadané v souřadnicích modelu
  const p = b.parent.getWorldQuaternion(new THREE.Quaternion());
  const r = new THREE.Quaternion().setFromAxisAngle(axis, deg * Math.PI / 180);
  b.quaternion.premultiply(p.clone().invert().multiply(r).multiply(p));
  b.updateWorldMatrix(false, true);
}
/* rozdělí plochy na rukavici a rukáv podle toho, ke kterým kostem jsou přivázané */
function splitSleeve(mesh) {
  const g = mesh.geometry, idx = g.index, J = g.attributes.skinIndex, Wt = g.attributes.skinWeight;
  const armBone = mesh.skeleton.bones.map((b) => /clavicle|deltoid|upper|forearm[LR]_|forearm\.[LR]_/.test(b.name));
  const share = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (armBone[J.getComponent(v, k)]) s += Wt.getComponent(v, k); return s; };
  const hand = [], sleeve = [];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    (t.reduce((s, v) => s + share(v), 0) > 1.5 ? sleeve : hand).push(...t);
  }
  g.setIndex([...hand, ...sleeve]); g.clearGroups();
  g.addGroup(0, hand.length, 0); g.addGroup(hand.length, sleeve.length, 1);
}
function poseHand(source, pose) {
  const rig = cloneSkinned(source), wrap = new THREE.Group(); wrap.add(rig);
  wrap.updateMatrixWorld(true);
  const S = pose.side, other = S === 'R' ? 'L' : 'R';
  const bone = (n) => handBone(rig, n);
  const W0 = wpos(bone('hand.' + S)), M = wpos(bone(`f_middle.01.${S}`)), I = wpos(bone(`f_index.01.${S}`)), K = wpos(bone(`f_pinky.01.${S}`));
  const f = M.clone().sub(W0).normalize();
  const a = K.clone().sub(I); a.addScaledVector(f, -a.dot(f)).normalize();
  const n = f.clone().cross(a); // kolmice na dlaň, znaménko podle palce
  if (wpos(bone(`thumb.02.${S}`)).sub(W0).dot(n) < 0) n.negate();
  const bend = f.clone().cross(n).normalize();
  for (const [name, angles] of Object.entries(pose.curl)) {
    const thumb = name === 'thumb';
    angles.forEach((deg, i) => {
      const b = bone(`${thumb ? 'thumb' : 'f_' + name}.0${i + 1}.${S}`);
      if (b) turnWorld(b, thumb && i === 0 ? f : bend, thumb && i === 0 ? (S === 'R' ? -deg : deg) : deg);
    });
  }
  const basis = (x, y) => { const z = x.clone().cross(y).normalize(); return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z); };
  const tf = new V3(...pose.f).normalize(), ta = new V3(...pose.a); ta.addScaledVector(tf, -ta.dot(tf)).normalize();
  const rot = new THREE.Quaternion().setFromRotationMatrix(basis(tf, ta).multiply(basis(f, a).invert()));
  const scale = HAND_LEN / M.distanceTo(W0), palm = W0.clone().lerp(M, 0.65);
  return { wrap, rig, bone, rot, scale, palm, wrist: W0, S, other };
}
function placeHand(h, at, elbow) {
  const { wrap, rig, bone, rot, scale, palm, wrist, S, other } = h;
  // druhá ruka se schová
  for (const n of [`clavicle.${other}`, `forearm.${other}.001`]) { const b = bone(n); if (b) b.scale.setScalar(1e-4); }
  wrap.updateMatrixWorld(true);
  const pos = at.clone().sub(palm.clone().multiplyScalar(scale).applyQuaternion(rot));
  // předloktí se otočí kolem zápěstí k lokti
  const upper = bone(`upper_arm.${S}`), elbowNow = wpos(upper);
  const want = elbow.clone().sub(pos).applyQuaternion(rot.clone().invert()).divideScalar(scale);
  const q = new THREE.Quaternion().setFromUnitVectors(elbowNow.clone().sub(wrist).normalize(), want.sub(wrist).normalize());
  // zápěstí se nesmí zlomit: ohyb proti klidové poloze je omezený
  const bend = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  if (bend > WRIST_MAX) q.copy(new THREE.Quaternion().slerp(q, WRIST_MAX / bend));
  const from = wpos(upper), to = from.clone().sub(wrist).applyQuaternion(q).add(wrist);
  const pq = upper.parent.getWorldQuaternion(new THREE.Quaternion());
  upper.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
  upper.position.copy(upper.parent.worldToLocal(to));
  wrap.position.copy(pos); wrap.quaternion.copy(rot); wrap.scale.setScalar(scale);
  wrap.updateMatrixWorld(true);
  const group = new THREE.Group(); group.add(wrap);
  group.add(longSleeve(rig, S, wrist.clone().applyMatrix4(wrap.matrixWorld)));
  return group;
}
/* model končí pod loktem – rukáv pokračuje až za okraj obrazu, ať ruka nevisí ve vzduchu */
function longSleeve(rig, side, wrist) {
  const points = [], v = new V3();
  rig.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible) return;
    o.skeleton.update();
    const g = o.geometry, J = g.attributes.skinIndex, start = g.groups[1].start;
    for (let i = start; i < g.index.count; i++) {
      const k = g.index.getX(i);
      if (!new RegExp('[._]?' + side + '[._]').test(o.skeleton.bones[J.getComponent(k, 0)].name.slice(-6))) continue;
      o.getVertexPosition(k, v); points.push(v.clone().applyMatrix4(o.matrixWorld));
    }
  });
  let max = 0;
  for (const p of points) max = Math.max(max, p.distanceTo(wrist));
  const ring = points.filter((p) => p.distanceTo(wrist) > max * 0.9);
  const end = ring.reduce((s, p) => s.add(p), new V3()).divideScalar(ring.length || 1);
  const r = ring.reduce((s, p) => s + p.distanceTo(end), 0) / (ring.length || 1);
  const dir = end.clone().sub(wrist).normalize().add(new V3(side === 'R' ? 0.15 : -0.3, -0.7, 0.55)).normalize();
  const from = end.clone().lerp(wrist, 0.06), to = from.clone().addScaledVector(dir, 0.6);
  const sleeve = new THREE.Group();
  bone(sleeve, from, to, r * 0.92, VM.sleeve, r * 1.35);
  return sleeve;
}
/* kde přesně má ruka sedět, aby se opírala o model a nevisela vedle něj (změřeno na modelech) */
const HAND_FIX = {
  plasma: { grip: [0, -0.14, -0.09], cup: [-0.004, -0.137, -0.28] },
  rocket: { cup: [-0.004, -0.118, -0.235] },
};
function mountHands(source) {
  source.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (o.geometry.attributes.position.count < 1000) { o.visible = false; return; } // nehty jsou pod rukavicí
    splitSleeve(o); o.material = [VM.glove, VM.sleeve]; o.frustumCulled = false;
  });
  for (const w of W) {
    const hands = [], arms = [];
    w.g.traverse((o) => { if (o.userData.hand) hands.push(o); if (o.userData.forearm) arms.push(o); });
    for (const old of hands) {
      const mirrored = old.scale.x < 0, parent = old.parent;
      const pose = HAND_POSE[mirrored ? 'wrap' : old.userData.hand];
      const fix = HAND_FIX[w.id] && HAND_FIX[w.id][old.userData.hand];
      if (fix) old.position.set(...fix);
      const arm = arms.find((g) => g.parent === parent && (g.userData.forearm.wrist.x < old.position.x) === (pose.side === 'L')) || arms.find((g) => g.parent === parent);
      // lokty vycházejí z toho, kde je ruka teď (modely zbraní ji mohly posunout)
      const at = old.position.clone().add(new V3(...pose.at));
      const elbow = arm ? arm.userData.forearm.elbow.clone().add(arm.position) : at.clone().add(new V3(pose.side === 'R' ? 0.1 : -0.2, -0.22, 0.4));
      const h = placeHand(poseHand(source, pose), at, elbow);
      h.userData.arm = true; parent.add(h);
      old.visible = false; if (arm) arm.visible = false;
      arms.splice(arms.indexOf(arm), arm ? 1 : 0);
    }
  }
}
Promise.all([weaponModelsReady, new GLTFLoader().loadAsync('models/hands/scene.gltf')])
  .then(([, gltf]) => mountHands(gltf.scene))
  .catch((e) => console.warn('Model rukou se nenačetl:', e));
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

/* =====================================================================
   UFOUNI
   ===================================================================== */
const TYPES = {
  grey:   { name: 'Šedivec', hp: 90,  speed: 3.6, h: 1.75, rad: 0.45, scale: 1,    score: 100,  prefer: [16, 30], burst: 3, gap: 0.18, pause: [1.0, 1.8], bolt: { dmg: 8, speed: 30, size: 0.1, kind: 'bolt' }, acc: 0.7, eye: 1.55 },
  hunter: { name: 'Lovec',   hp: 70,  speed: 8.5, h: 0.95, rad: 0.6, scale: 1,    score: 120,  melee: 14, eye: 0.8 },
  drone:  { name: 'Dron',    hp: 55,  speed: 7,   h: 0.6, rad: 0.95, scale: 1,    score: 130,  burst: 2, gap: 0.1, pause: [0.8, 1.4], bolt: { dmg: 5, speed: 40, size: 0.08, kind: 'bolt' }, acc: 0.75, eye: 0, fly: true },
  brute:  { name: 'Kolos',   hp: 480, speed: 2.6, h: 2.7, rad: 0.95, scale: 1,    score: 400,  prefer: [12, 24], burst: 1, gap: 0.2, pause: [1.6, 2.4], bolt: { dmg: 0, speed: 22, size: 0.3, kind: 'heavy', splash: 22, splashR: 3.2 }, acc: 0.8, melee: 28, eye: 2.4 },
  boss:   { name: 'VLÁDCE',  hp: 3200, speed: 2.2, h: 2.7, rad: 1.0, scale: 1.75, score: 3000, prefer: [14, 26], acc: 0.85, melee: 35, eye: 2.4, boss: true },
};
const enemies = [];
let shootables = staticShootables.slice();
function rebuildShootables() {
  shootables = staticShootables.slice();
  for (const e of enemies) if (!e.dead && e.spawnT <= 0) shootables.push(...e.meshes);
  if (typeof NET !== 'undefined' && isMP()) shootables.push(...remoteMeshes());
}

/* ---------- modely ---------- */
const EG = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 16, 12),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
};
const alienEyeMat = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.05, metalness: 0.6, emissive: 0x0b3a22, emissiveIntensity: 1 });
const redEyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false });
const glowGreen = new THREE.MeshBasicMaterial({ color: 0x5dffb0, toneMapped: false });
const glowOrange = new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false });
const glowPurple = new THREE.MeshBasicMaterial({ color: 0xc070ff, toneMapped: false });
const alienTex = canvasTex(256, (g, s) => { // světlý mimozemský pancíř – panely, švy, škrábance
  g.fillStyle = '#c4c8d2'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) { const x = R() * s, y = R() * s, w = 20 + R() * 70, h = 14 + R() * 50; g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '40,44,60'},${0.04 + R() * 0.08})`; g.fillRect(x, y, w, h); }
  g.strokeStyle = 'rgba(20,22,34,.55)'; g.lineWidth = 2;
  for (let y = 0; y < s; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); for (let x = (y / 64) % 2 * 32; x < s; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } }
  g.fillStyle = 'rgba(20,22,34,.6)'; for (let y = 6; y < s; y += 64) for (let x = 6; x < s; x += 32) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; for (let i = 0; i < 60; i++) { const x = R() * s, y = R() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R() * 14 - 7, y + R() * 6 - 3); g.stroke(); }
}, 2, 2);
const HITMAT_E = new THREE.MeshBasicMaterial({ visible: false });
const alienMetal = new THREE.MeshStandardMaterial({ map: alienTex, color: 0x9a9ab0, roughness: 0.35, metalness: 0.8 });
function part(parent, geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m;
}
function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

/* ---------- vytvoření ---------- */
function createEnemy(type, x, z) {
  const T = TYPES[type];
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const e = {
    type, T, g, mats: [], meshes: [], hp: 0, maxHp: 0, dead: false, deadT: 0, remove: false,
    nextShot: G.time + rand(1.2, 2.5), burstLeft: 0, hasLos: false, losT: rand(0, 0.25), seenT: 0, phase: rand(0, 6),
    strafe: R() < 0.5 ? -1 : 1, strafeT: rand(1, 3), prefer: T.prefer ? rand(T.prefer[0], T.prefer[1]) : 0,
    detour: 0, detourT: 0, stuckT: 0, hitT: 0, knock: new V3(), vy: 0, air: false, leapCD: rand(1, 3), meleeCD: 0,
    spawnT: 0.8, flinchT: 0, flyH: rand(MAP.droneH[0], MAP.droneH[1]), orbit: rand(0, 6), orbitR: rand(13, 20), bossT: 4, bossPhase: 0, volley: 0, volleyT: 0, gibbed: false, r: T.rad * T.scale * (T.h > 2 ? 1.0 : 0.85),
  };
  if (type === 'grey') modelGrey(e);
  else if (type === 'hunter') modelHunter(e);
  else if (type === 'drone') modelDrone(e);
  else modelBrute(e, type === 'boss');
  const hpScale = 1 + (G.wave - 1) * 0.06;
  e.eid = NET.eidN++;
  e.hp = e.maxHp = T.hp * hpScale * D().hp * (isHost() ? 1 + 0.3 * (NET.players.size - 1) : 1) * (type === 'boss' ? 1 + Math.floor(G.wave / 5 - 1) * 0.35 : 1);
  g.scale.setScalar(0.01);
  g.position.set(x, H(x, z) + (T.fly ? e.flyH : 0), z);
  g.rotation.y = Math.atan2(P.pos.x - x, P.pos.z - z);
  scene.add(g);
  for (const l of e.legs || []) l.traverse((o) => { if (o.isMesh && !o.userData.head) o.userData.limb = true; });
  for (const a of e.arms || []) (a.sh || a).traverse((o) => { if (o.isMesh && !o.userData.head) o.userData.limb = true; });
  g.traverse((o) => { if (o.isMesh) { o.userData.enemy = e; e.meshes.push(o); } });
  rigEnemy(e);
  enemies.push(e);
  return e;
}

/* ---------- průzkumné talíře, které výsadek přivážejí ---------- */
const scouts = [];
for (let i = 0; i < 3; i++) {
  const s = buildSaucer(3.5); s.position.set(rand(-200, 200), 70, rand(-200, 200)); scene.add(s);
  scouts.push({ s, task: null, idle: new V3(rand(-150, 150), rand(60, 80), rand(-150, 150)) });
}
const spawnQueue = [];
let REACH = null, REACH_KEY = '';
function spawnReach(x, z) { // jen místa, kam se dá z výchozího bodu mapy dojít (ne za skalami / zdmi)
  if (navDirty || REACH_KEY !== MAP.id + ':' + colliders.length) { REACH = reachableCells(); REACH_KEY = MAP.id + ':' + colliders.length; }
  const c = navCell(x, z); return c >= 0 && REACH[c] === 1;
}
const outdoors = (x, z) => !MAP.upper || groundAt(x, z, 999) <= H(x, z) + 0.3; // paprsek nesmí skrz střechu
function findSpawnSpot() {
  const tgs = netTargets(), base = tgs.length ? pick(tgs).pos : P.pos;
  const small = BOUND < 120;
  for (let k = 0; k < 120; k++) {
    const a = rand(0, Math.PI * 2), d = small ? rand(25, 90) : rand(40, 110);
    const x = base.x + Math.cos(a) * d, z = base.z + Math.sin(a) * d;
    if (spotFree(x, z, 1.6) && outdoors(x, z) && spawnReach(x, z) && tgs.every((t) => Math.hypot(t.pos.x - x, t.pos.z - z) > 20)) return [x, z];
  }
  for (let k = 0; k < 200; k++) { const x = rand(-BOUND + 4, BOUND - 4), z = rand(-BOUND + 4, BOUND - 4); if (spotFree(x, z, 1.6) && outdoors(x, z) && spawnReach(x, z) && Math.hypot(x - base.x, z - base.z) > 15) return [x, z]; }
  return [0, 0];
}
function requestSpawn(type) {
  const [x, z] = findSpawnSpot();
  const sc = scouts.find((s) => !s.task);
  if (sc && type !== 'boss') sc.task = { x, z, type, phase: 'fly', t: 0 };
  else spawnQueue.push({ x, z, type, t: type === 'boss' ? 2.5 : 1.8, beamed: false });
}
function doBeamSpawn(x, z, type, dur) {
  if (isHost()) bcast({ t: 'bm', x: r2(x), z: r2(z), k: type });
  beamAt(x, z, dur, type === 'boss' ? 0xc070ff : 0x2aff9a);
  const d = Math.hypot(x - P.pos.x, z - P.pos.z);
  SFX.beam(clamp(1.3 - d / 100, 0.15, 1.3), -Math.sin(relAngle(x, z)) * 0.7);
}
function updateSpawns(dt) {
  for (const sc of scouts) {
    const s = sc.s;
    s.rotation.y += dt * 1.5;
    if (!sc.task) {
      s.position.lerp(sc.idle, damp(0.3, dt));
      if (s.position.distanceTo(sc.idle) < 5) sc.idle.set(rand(-150, 150), rand(60, 85), rand(-150, 150));
      continue;
    }
    const t = sc.task, target = tmpA.set(t.x, H(t.x, t.z) + 26, t.z);
    if (t.phase === 'fly') {
      const d = s.position.distanceTo(target);
      s.position.addScaledVector(tmpB.subVectors(target, s.position).normalize(), Math.min(d, 90 * dt));
      s.rotation.z = Math.sin(G.time * 3) * 0.1;
      if (d < 1) { t.phase = 'beam'; t.t = 0; doBeamSpawn(t.x, t.z, t.type, 1.8); }
    } else if (t.phase === 'beam') {
      t.t += dt;
      if (t.t > 0.9 && !t.spawned) { t.spawned = true; createEnemy(t.type, t.x, t.z); }
      if (t.t > 1.9) { sc.task = null; sc.idle.set(rand(-150, 150), rand(70, 90), rand(-150, 150)); }
    }
  }
  for (let i = spawnQueue.length - 1; i >= 0; i--) {
    const q = spawnQueue[i];
    if (!q.beamed) { q.beamed = true; doBeamSpawn(q.x, q.z, q.type, q.t + 0.6); if (q.type === 'boss') { SFX.bossRoar(); showCenter('VLÁDCE PŘICHÁZÍ', 'zabij ho!', 3); } }
    q.t -= dt;
    if (q.t <= 0) { createEnemy(q.type, q.x, q.z); spawnQueue.splice(i, 1); }
  }
}

/* ---------- útoky ---------- */
function enemyBolt(e, from, spec, spreadMul = 1, aimAt) {
  const tg = e.tg || { pos: P.pos, vel: P.vel, eye: P.eye, crouch: P.crouch };
  const target = aimAt ? aimAt.clone() : new V3(tg.pos.x, tg.pos.y + tg.eye * 0.75, tg.pos.z);
  const spd = spec.speed * D().proj;
  const dist = from.distanceTo(target), t = dist / spd;
  target.x += tg.vel.x * t * 0.6; target.z += tg.vel.z * t * 0.6;
  const inacc = D().inacc * (1 - e.T.acc) * (0.5 + dist / 40) * spreadMul * (tg.crouch ? 1.2 : 1) * (Math.hypot(tg.vel.x, tg.vel.z) > 6 ? 1.3 : 1);
  target.add(tmpB.set(rand(-1, 1), rand(-0.6, 0.8), rand(-1, 1)).multiplyScalar(inacc * 1.6));
  const vel = target.sub(from).normalize().multiplyScalar(spd);
  const color = spec.kind === 'heavy' ? COL.fire : spec.kind === 'boss' ? COL.purple : COL.beam;
  spawnProjectile({ kind: spec.kind, owner: 'enemy', pos: from.clone(), vel: vel.clone(), dmg: spec.dmg, splash: spec.splash || 0, splashR: spec.splashR || 0, size: spec.size, color, from: e.g.position.clone(), life: 5 });
  emit(glowSys, from, tmpB.set(0, 0, 0), spec.size * 8, 0.1, 0.12, color);
  const d = from.distanceTo(camera.position);
  SFX.alienShot(clamp(1 - d / 140, 0.06, 1) * 0.6, SFX.spatial(from), spec.kind !== 'bolt');
}
function canMelee(e, target) {
  const p = e.g.position;
  if (!e.hasLos || Math.abs(target.pos.y - p.y) > 1.8 * e.T.scale) return false;
  return lineOfSight(tmpA.set(p.x, p.y + Math.min(e.T.eye, 1.4), p.z),
    tmpB.set(target.pos.x, target.pos.y + target.eye * 0.7, target.pos.z));
}
function enemyMeleeHit(e, dmg) {
  const tg = e.tg; if (!tg) return;
  applyDamage(tg.id, dmg, e.g.position.clone(), -1);
  if (tg.local) { P.vel.add(tmpA.set(P.pos.x - e.g.position.x, 0, P.pos.z - e.g.position.z).normalize().multiplyScalar(6)); P.vel.y += 2; }
}
function bossAttack(e, dist) {
  const phase = e.bossPhase++ % 4;
  if (phase === 0 || phase === 2) { // vějíř
    const from = e.muzzles[phase === 2 ? 1 : 0].getWorldPosition(new V3());
    const tp = e.tg.pos, base = new V3(tp.x, tp.y + 1, tp.z);
    if (!lineOfSight(from, base)) { e.hasLos = false; e.losT = 0; return 0; }
    const spacing = dist < 12 ? 0.13 : 0.075;
    for (let i = -4; i <= 4; i++) {
      const dir = base.clone().sub(from); const ang = (i + (phase === 2 ? 0.5 * e.strafe : 0)) * spacing;
      const c = Math.cos(ang), s = Math.sin(ang); const x = dir.x * c - dir.z * s; dir.z = dir.x * s + dir.z * c; dir.x = x;
      enemyBolt(e, from, { dmg: 10, speed: 26, size: 0.18, kind: 'boss' }, 0.2, from.clone().add(dir));
    }
    return 2.2;
  }
  if (phase === 1) { // smršť
    e.volley = 10;
    e.volleyT = 0;
    return 2.6;
  }
  // povolá lovce
  for (let i = 0; i < 2 + Math.floor(G.wave / 10); i++) requestSpawn('hunter');
  showCenter('', 'Vládce povolává posily!', 1.6);
  SFX.bossRoar();
  return 3;
}
// Dávka běží v čase simulace. Pauza ji zastaví, ztráta cíle ji zruší.
function updateBossAttack(e, dt, dist) {
  if (!e.hasLos || !e.tg) { e.volley = 0; return; }
  e.bossT -= dt;
  if (e.bossT <= 0 && !e.volley) {
    e.bossT = (bossAttack(e, dist) + 1) * D().pause;
  }
  if (!e.volley) return;
  e.volleyT -= dt;
  if (e.volleyT > 0) return;
  const from = e.muzzles[e.volley % 2].getWorldPosition(new V3());
  const target = e.tg;
  if (!lineOfSight(from, tmpA.set(target.pos.x, target.pos.y + target.eye, target.pos.z))) {
    e.volley = 0;
    return;
  }
  enemyBolt(e, from, { dmg: 7, speed: 34, size: 0.14, kind: 'boss' }, 0.8);
  e.volley--;
  e.volleyT += e.hp < e.maxHp * 0.5 ? 0.09 : 0.11;
}

function alertNoise() { for (const e of enemies) if (!e.dead && e.seenT === 0) e.seenT = G.time - 0.3; }


/* ---------- navigace: mřížka + flow field k hráči ---------- */
const NAV = { cell: 1, n: 0, base: 0, up: null, link: null, path: null, half: 0, blocked: null, dist: null, queue: null, t: 0, pcell: -1 };
function buildNav() {
  navDirty = false;
  // Patro (MAP.upper) leží v poli za okrajem mapy: řádky od NAV.base výš. S přízemím ho spojuje NAV.link na schodech.
  const U = MAP.upper, cell = U ? 0.5 : BOUND < 120 ? 1 : 2, base = Math.ceil((BOUND * 2) / cell) + 2, n = base + (U ? Math.ceil((U.x1 - U.x0) / cell) + 2 : 0);
  NAV.cell = cell; NAV.n = n; NAV.half = BOUND + cell; NAV.base = base; NAV.up = U || null;
  NAV.link = U ? new Int32Array(n * n).fill(-1) : null; NAV.path = U ? new Map() : null;
  NAV.height = new Float32Array(n * n);
  NAV.blocked = new Uint8Array(n * n); NAV.dist = new Int32Array(n * n); NAV.queue = new Int32Array(n * n);
  const r = U ? 0.3 : 0.55;
  for (const c of colliders) {
    if (U && c.kind === 'stairs') continue; // po schodech vede vlastní cesta
    if (c.top - H(c.x, c.z) < 0.5) continue; // nízké věci se dají překročit
    if (c.bottom !== undefined && c.bottom - H(c.x, c.z) > 1.9) continue; // plošiny – dá se projít pod nimi
    const ex = (c.t === 'c' ? c.r : c.hw) + r, ez = (c.t === 'c' ? c.r : c.hd) + r;
    const i0 = Math.max(0, Math.floor((c.x - ex + NAV.half) / cell)), i1 = Math.min(n - 1, Math.floor((c.x + ex + NAV.half) / cell));
    const j0 = Math.max(0, Math.floor((c.z - ez + NAV.half) / cell)), j1 = Math.min(n - 1, Math.floor((c.z + ez + NAV.half) / cell));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = (i + 0.5) * cell - NAV.half, z = (j + 0.5) * cell - NAV.half;
      if (c.t === 'c') { if (Math.hypot(x - c.x, z - c.z) < c.r + r) NAV.blocked[i * n + j] = 1; }
      else if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) NAV.blocked[i * n + j] = 1;
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i + 0.5) * cell - NAV.half, z = (j + 0.5) * cell - NAV.half;
    NAV.height[i * n + j] = H(x, z);
    if (Math.abs(x) > BOUND - 0.5 || Math.abs(z) > BOUND - 0.5) NAV.blocked[i * n + j] = 1;
  }
  if (U) buildUpperNav(U);
  NAV.pcell = -1; NAV.pkey = ''; NAV.t = 0;
}
function buildUpperNav(U) {
  const { n, cell, half, base, blocked, height, link, path } = NAV, r = 0.3;
  const inHole = (x, z) => x > U.hole[0] && x < U.hole[1] && z > U.hole[2] && z < U.hole[3];
  for (let i = base; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j, x = navX(k), z = navZ(k);
    height[k] = U.y; blocked[k] = 1;
    if (x < U.x0 || x > U.x1 || z < U.z0 || z > U.z1 || inHole(x, z) || groundAt(x, z, U.y + 0.1) < U.y - 0.1) continue;
    blocked[k] = colliders.some((c) => c.top > U.y + 0.5 && (c.bottom === undefined || c.bottom < U.y + 1.6) && touchesFootprint(c, x, z, r)) ? 1 : 0;
  }
  // Průchod dveřmi: buňky se odblokují a cíl kroku leží přesně v ose dveří.
  for (const [dx, dz, ux, uz, w, y] of ZAHRADA.dvere) {
    if (w < 0.5) continue;
    for (let t = -0.75; t <= 0.76; t += 0.125) {
      const x = dx - uz * t, z = dz + ux * t, k = navCell(x, z, y); if (k < 0) continue;
      blocked[k] = 0; if (Math.abs(t) < 0.45) path.set(k, [x, z]);
    }
  }
  // Schody: cesta středem ramen, výška podle stupňů.
  let y = 0, prev = -1;
  for (let i = 1; i < U.stairs.length; i++) {
    const [ax, az] = U.stairs[i - 1], [bx, bz] = U.stairs[i], m = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
    for (let s = 0; s <= m; s++) {
      const x = ax + (bx - ax) * s / m, z = az + (bz - az) * s / m, k = navCell(x, z, 0);
      y = Math.max(y, groundAt(x, z, y + 0.1));
      if (k !== prev) { blocked[k] = 0; path.set(k, [x, z]); height[k] = y; prev = k; }
    }
  }
  const top = navCell(U.top[0], U.top[1], U.y); blocked[top] = 0; link[prev] = top; link[top] = prev;
}
const navX = (c) => { const i = Math.floor(c / NAV.n); return NAV.up && i >= NAV.base ? NAV.up.x0 + (i - NAV.base + 0.5) * NAV.cell : (i + 0.5) * NAV.cell - NAV.half; };
const navZ = (c) => (c % NAV.n + 0.5) * NAV.cell - NAV.half;
// Sousední buňka ve směru k (0–7), k = 8 je spojka mezi přízemím a patrem.
function navNext(c, k) {
  if (k === 8) return NAV.link ? NAV.link[c] : -1;
  const n = NAV.n, i = (c / n | 0) + DIRS8[k][0], j = c % n + DIRS8[k][1];
  if (i < 0 || j < 0 || i >= n || j >= n) return -1;
  const id = i * n + j;
  return navStep(c, id) ? id : -1;
}
function navAim(c, next, x, z, out) { // směr ke středu buňky, ve dveřích a na schodech k jejich ose
  const p = NAV.path?.get(next);
  out.set((p ? p[0] : navX(next)) - x, 0, (p ? p[1] : navZ(next)) - z);
  const l = out.length(); if (l < 1e-4) return null;
  return out.divideScalar(l);
}
const navCell = (x, z, y = 0) => {
  const U = NAV.up;
  if (U && y > U.y - 0.6 && x > U.x0 && x < U.x1 && z > U.z0 && z < U.z1 && !(x > U.hole[0] && x < U.hole[1] && z > U.hole[2] && z < U.hole[3]))
    return (NAV.base + Math.floor((x - U.x0) / NAV.cell)) * NAV.n + Math.floor((z + NAV.half) / NAV.cell);
  const i = Math.floor((x + NAV.half) / NAV.cell), j = Math.floor((z + NAV.half) / NAV.cell); return i < 0 || j < 0 || i >= NAV.base || j >= NAV.n ? -1 : i * NAV.n + j; };
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function freeCellNear(c) {
  const n = NAV.n, B = NAV.blocked;
  if (c < 0) return -1; if (!B[c]) return c;
  const si = Math.floor(c / n), sj = c % n;
  for (let rr = 1; rr < 6; rr++) for (let di = -rr; di <= rr; di++) for (let dj = -rr; dj <= rr; dj++) { const i = si + di, j = sj + dj; if (i >= 0 && j >= 0 && i < n && j < n && !B[i * n + j] && (i >= NAV.base) === (si >= NAV.base)) return i * n + j; }
  return -1;
}
// Stejná pravidla při hledání cesty i při provádění kroku.
function navStep(c, next) {
  const { n, blocked, height, cell } = NAV;
  if (blocked[next]) return false;
  const stairs = NAV.path && NAV.path.has(c) && NAV.path.has(next);
  if (Math.abs(height[c] - height[next]) > (stairs ? 0.75 : 0.8 * cell)) return false;
  if (stairs) return true;
  const dz = next % n - c % n;
  if (!dz || next - c === dz) return true;
  return !blocked[c + dz] && !blocked[next - dz];
}
function updateFlow() { // BFS ze všech živých hráčů zároveň → každý ufoun jde k nejbližšímu
  const n = NAV.n, Dd = NAV.dist, Q = NAV.queue;
  const starts = [...new Set(netTargets().map((t) => freeCellNear(navCell(t.pos.x, t.pos.z, t.pos.y))).filter((c) => c >= 0))];
  if (!starts.length) { NAV.pkey = ''; Dd.fill(-1); return; }
  const key = starts.join(',');
  if (key === NAV.pkey) return;
  NAV.pkey = key;
  Dd.fill(-1);
  let qh = 0, qt = 0;
  for (const c of starts) { Dd[c] = 0; Q[qt++] = c; }
  while (qh < qt) {
    const c = Q[qh++], nd = Dd[c] + 1;
    for (let k = 0; k < 9; k++) {
      const id = navNext(c, k);
      if (id < 0 || Dd[id] >= 0) continue;
      Dd[id] = nd; Q[qt++] = id;
    }
  }
}
function flowDir(x, z, out, y = 0) {
  const c = navCell(x, z, y); if (c < 0) return null;
  let best = NAV.dist[c] >= 0 && !NAV.blocked[c] ? NAV.dist[c] : 1e9, next = -1;
  for (let k = 0; k < 9; k++) {
    const id = navNext(c, k); if (id < 0) continue;
    const d = NAV.dist[id];
    if (d >= 0 && d < best) { best = d; next = id; }
  }
  return next < 0 ? null : navAim(c, next, x, z, out);
}
const _flow = new V3();

/* ---------- AI ---------- */
function updateEnemies(dt) {
  const pe = new V3(), pd = new V3(), TG = netTargets();
  let bossAlive = null;
  if (navDirty) buildNav();
  NAV.t -= dt; if (NAV.t <= 0) { NAV.t = 0.35; updateFlow(); }
  for (const e of enemies) {
    const gp = e.g.position, T = e.T;
    if (e.dead) { updateDeath(e, dt); continue; }
    if (e.type === 'boss') bossAlive = e;
    // zhmotnění
    if (e.spawnT > 0) {
      e.spawnT -= dt;
      const k = 1 - Math.max(0, e.spawnT) / 0.8;
      e.g.scale.set(T.scale * (0.3 + 0.7 * k), T.scale * k, T.scale * (0.3 + 0.7 * k));
      if (e.spawnT <= 0) { e.g.scale.setScalar(T.scale); rebuildShootables(); SFX.screech(0.5, SFX.spatial(gp), e.type === 'brute' || e.type === 'boss' ? 0.5 : 1); }
      continue;
    }
    // Drž viditelný cíl, dokud není jiný hráč výrazně blíž.
    let tg = null, nearest = null, best = Infinity;
    for (const t of TG) {
      if (e.tg?.id === t.id) tg = t;
      const d = t.pos.distanceToSquared(gp);
      if (d < best) { best = d; nearest = t; }
    }
    if (!nearest) {
      e.tg = null; e.hasLos = false; e.burstLeft = e.volley = 0;
      animateEnemy(e, 0, dt); continue;
    }
    e.losT -= dt;
    if (!tg || e.losT <= 0) {
      e.losT = 0.2 + R() * 0.1;
      const eye = tmpB.set(gp.x, gp.y + (T.fly ? 0 : T.eye * T.scale), gp.z);
      const visible = t => t.pos.distanceToSquared(gp) < 170 * 170 &&
        lineOfSight(eye, pe.set(t.pos.x, t.pos.y + t.eye, t.pos.z));
      const previous = tg;
      if (!tg || !e.hasLos || best < tg.pos.distanceToSquared(gp) * 0.64) tg = nearest;
      let seen = visible(tg);
      if (!seen && TG.length > 1) {
        // Nanejvýš jeden další paprsek. Ostatní hráče zkoušej postupně.
        e.probe = ((e.probe ?? -1) + 1) % TG.length;
        if (TG[e.probe] === tg) e.probe = (e.probe + 1) % TG.length;
        const other = previous && previous !== tg && e.hasLos ? previous : TG[e.probe];
        if (visible(other)) { tg = other; seen = true; }
      }
      if (e.tg?.id !== tg.id || !seen) e.volley = e.burstLeft = 0;
      e.hasLos = seen;
      if (seen && e.seenT <= 0) e.seenT = G.time;
    }
    e.tg = tg;
    pd.set(tg.pos.x - gp.x, 0, tg.pos.z - gp.z);
    const dist = pd.length() || 1e-3; pd.divideScalar(dist);
    if (e.flinchT > 0) e.flinchT -= dt;
    e.meleeCD -= dt;
    const ox = gp.x, oz = gp.z;

    if (T.fly) { updateDrone(e, dt, dist, pd); continue; }

    let mx = 0, mz = 0, spd = T.speed * (e.flinchT > 0 ? 0.3 : 1);
    if (e.type === 'hunter') {
      e.leapCD -= dt;
      const zig = e.hasLos ? Math.sin(G.time * 3 + e.phase) * 0.6 : 0;
      const fl = (!e.hasLos || e.stuckT > 0.2) && flowDir(gp.x, gp.z, _flow, gp.y);
      const bx = fl ? fl.x : pd.x, bz = fl ? fl.z : pd.z;
      mx = bx - bz * zig; mz = bz + bx * zig;
      if (!e.air && e.leapCD <= 0 && dist > 4 && dist < 11 && e.hasLos) { e.air = true; e.vy = 6.5; e.leapCD = rand(2.5, 4); e.leapV = 15; SFX.screech(0.7, SFX.spatial(gp), 1.3); }
      if (e.air) spd = e.leapV;
      if (dist < 1.6 + T.rad && e.meleeCD <= 0 && Math.abs(tg.pos.y - gp.y) < 1.8 && canMelee(e, tg)) { e.meleeCD = 0.85 * D().pause; enemyMeleeHit(e, T.melee); }
      if (e.hasLos && dist < 1.2) spd = 0;
    } else {
      if (!e.hasLos || dist > e.prefer) {
        const fl = (!e.hasLos || e.stuckT > 0.2) && flowDir(gp.x, gp.z, _flow, gp.y);
        if (fl) { mx = fl.x; mz = fl.z; } else { mx = pd.x; mz = pd.z; }
      }
      else if (dist < e.prefer * 0.45) { mx = -pd.x; mz = -pd.z; }
      else {
        e.strafeT -= dt; if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(1, 2.6); }
        // Změň stranu ještě před nárazem do překážky.
        const cell = navCell(gp.x, gp.z, gp.y);
        const sideOpen = side => {
          const next = navCell(gp.x - pd.z * side * NAV.cell, gp.z + pd.x * side * NAV.cell, gp.y);
          return cell >= 0 && next >= 0 && navStep(cell, next);
        };
        if (!sideOpen(e.strafe)) {
          if (sideOpen(-e.strafe)) { e.strafe *= -1; e.strafeT = 1.2; }
          else spd = 0;
        }
        mx = -pd.z * e.strafe; mz = pd.x * e.strafe; spd *= 0.6;
      }
      if (e.burstLeft > 0) spd *= 0.35;
      if (T.melee && dist < 2.6 * T.scale && e.meleeCD <= 0 && canMelee(e, tg)) { e.meleeCD = 1.6; enemyMeleeHit(e, T.melee); shockRing(gp, 3, 0xffaa55); P.shake = Math.max(P.shake, 0.6); SFX.meleeHit(); }
    }
    if (e.detourT > 0) { e.detourT -= dt; const c = Math.cos(e.detour), s = Math.sin(e.detour), tx = mx * c - mz * s; mz = mx * s + mz * c; mx = tx; }
    gp.x += (mx * spd + e.knock.x) * dt; gp.z += (mz * spd + e.knock.z) * dt;
    e.knock.multiplyScalar(1 - damp(6, dt));
    // V domě se menší ufouni protáhnou dveřmi, Kolos a Vládce zůstanou venku.
    collide(gp, NAV.up && e.T.h < 2 ? Math.min(e.r, 0.3) : e.r, gp.y);
    for (const o of enemies) {
      if (o === e || o.dead || o.T.fly) continue;
      const sx = gp.x - o.g.position.x, sz = gp.z - o.g.position.z, d2 = sx * sx + sz * sz, md = e.r + o.r + 0.2;
      if (d2 < md * md && d2 > 1e-6) { const d = Math.sqrt(d2), push = (md - d) * 0.5; gp.x += sx / d * push; gp.z += sz / d * push; }
    }
    const gy = NAV.up ? groundAt(gp.x, gp.z, gp.y + 0.06) : H(gp.x, gp.z);
    if (e.air) { e.vy -= 20 * dt; gp.y += e.vy * dt; if (gp.y <= gy) { gp.y = gy; e.air = false; } }
    else gp.y = gy;
    const moved = Math.hypot(gp.x - ox, gp.z - oz);
    if ((mx || mz) && spd > 0 && moved < spd * dt * 0.3) { e.stuckT += dt; if (e.stuckT > 1.2) { e.detour = (R() < 0.5 ? -1 : 1) * rand(0.9, 1.6); e.detourT = rand(0.5, 1.0); e.stuckT = 0; } }
    else e.stuckT = Math.max(0, e.stuckT - dt);
    e.g.rotation.y = lerpAngle(e.g.rotation.y, Math.atan2(pd.x, pd.z), damp(e.type === 'hunter' ? 12 : 7, dt));
    animateEnemy(e, moved / Math.max(dt, 1e-4), dt);

    // střelba
    if (e.type === 'boss') {
      updateBossAttack(e, dt, dist);
    } else if (T.bolt && e.hasLos && dist < 95 && G.time - e.seenT > 0.6) {
      if (e.burstLeft <= 0 && G.time >= e.nextShot) e.burstLeft = T.burst;
      if (e.burstLeft > 0 && G.time >= e.nextShot) {
        enemyBolt(e, e.muzzle.getWorldPosition(new V3()), T.bolt);
        if (G.state === 'dead' && !isMP()) return;
        e.burstLeft--;
        e.nextShot = G.time + (e.burstLeft > 0 ? T.gap : rand(T.pause[0], T.pause[1]) * D().pause);
      }
    } else if (e.burstLeft > 0) { e.burstLeft = 0; e.nextShot = G.time + rand(0.5, 1); }
  }
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].remove) enemies.splice(i, 1);
  G.boss = bossAlive;
}
function updateDrone(e, dt, dist, pd) {
  const gp = e.g.position;
  e.orbit += dt * 0.5;
  const tp = e.tg.pos;
  const tx = tp.x + Math.cos(e.orbit) * e.orbitR, tz = tp.z + Math.sin(e.orbit) * e.orbitR;
  const ty = Math.max(H(tx, tz), tp.y) + e.flyH + Math.sin(G.time * 2 + e.phase) * 0.6;
  tmpA.set(tx - gp.x, ty - gp.y, tz - gp.z);
  const d = tmpA.length();
  if (d > 0.1) gp.addScaledVector(tmpA.normalize(), Math.min(d, e.T.speed * dt * (e.flinchT > 0 ? 0.3 : 1)));
  gp.add(tmpB.copy(e.knock).multiplyScalar(dt)); e.knock.multiplyScalar(1 - damp(4, dt));
  gp.x = clamp(gp.x, -BOUND, BOUND); gp.z = clamp(gp.z, -BOUND, BOUND);
  e.g.rotation.y = lerpAngle(e.g.rotation.y, Math.atan2(pd.x, pd.z), damp(6, dt));
  animateEnemy(e, 0, dt);
  if (e.T.bolt && e.hasLos && dist < 80 && G.time - e.seenT > 0.5) {
    if (e.burstLeft <= 0 && G.time >= e.nextShot) e.burstLeft = e.T.burst;
    if (e.burstLeft > 0 && G.time >= e.nextShot) {
      enemyBolt(e, e.muzzle.getWorldPosition(new V3()), e.T.bolt);
      e.burstLeft--; e.nextShot = G.time + (e.burstLeft > 0 ? e.T.gap : rand(e.T.pause[0], e.T.pause[1]) * D().pause);
    }
  }
}
// Bod zásahu je dostupný i vzdáleným hráčům. Převod do os protivníka
// nepoužívá inverzi matice během zhmotnění (měřítko může být nulové).
function enemyImpact(e, point, head) {
  const dx = point.x - e.g.position.x, dz = point.z - e.g.position.z;
  const yaw = e.g.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
  const k = (head ? 0.26 : 0.16) * (e.type === 'boss' ? 0.4 : e.type === 'brute' ? 0.65 : 1);
  const radius = Math.max(0.1, e.r);
  e.roll = k * clamp((dx * c - dz * s) / radius, -1, 1);
  e.pitch = -k * clamp((dx * s + dz * c) / radius, -1, 1);
  e.impactT = 0.24;
  e.hitT = 0.09;
  for (const m of e.mats) {
    m.emissive.setHex(head ? 0xffb568 : 0xffffff);
    m.emissiveIntensity = head ? 0.95 : 0.6;
  }
}

function animateEnemy(e, sp, dt) {
  e.motionTime += dt;
  if (e.hitT > 0) {
    const remain = Math.max(0, e.hitT - dt);
    for (const m of e.mats) m.emissiveIntensity *= remain / e.hitT;
    e.hitT = remain;
  }
  e.impactT = Math.max(0, e.impactT - dt);
  const t = e.impactT / 0.24;
  const kick = t * t * Math.min(1, (1 - t) * 7);
  const pose = e.pose, breath = Math.sin(e.motionTime * 2.8);
  pose.rotation.x = e.pitch * kick;
  pose.rotation.z = e.roll * kick;
  if (e.T.fly) {
    pose.rotation.z += Math.sin(e.motionTime * 1.7) * 0.15;
    e.saucer.rotation.y += dt * 4;
    return;
  }
  const amp = Math.min(sp / (e.type === 'hunter' ? 6 : 3), 1);
  const priorStep = Math.floor(e.phase / Math.PI);
  e.phase += sp * dt * (e.type === 'hunter' ? 1.6 : e.type === 'grey' ? 2.6 : 1.5);
  if (Math.floor(e.phase / Math.PI) !== priorStep && !e.air && !e.dead && !(e.spawnT>0) && sp<22 &&
      (!e.remote || e.g.position.y <= H(e.g.position.x,e.g.position.z)+0.12)) {
    SFX.nearbyStep(e.g.position, e.type==='brute' || e.type==='boss');
  }
  const step = Math.sin(e.phase) * amp;
  if (e.type === 'hunter') {
    const airborne = e.remote ? e.g.position.y > H(e.g.position.x, e.g.position.z) + 0.12 : e.air;
    for (let i = 0; i < 4; i++) {
      const stride = i === 0 || i === 3 ? step : -step;
      e.legs[i].rotation.x = airborne ? (i < 2 ? -0.7 : 0.7) : stride * 0.7;
      e.knees[i].rotation.x = airborne ? 0.45 : Math.max(0, stride) * 0.32;
    }
    pose.position.y = 0.7 + Math.abs(step) * 0.06 + breath * 0.012;
    pose.rotation.x += airborne ? -0.4 : 0;
    e.tail.rotation.z = Math.sin(e.motionTime * 4) * 0.22 + step * 0.25;
    return;
  }
  pose.rotation.x += breath * 0.018 + amp * 0.045;
  pose.rotation.z += step * 0.035;
  pose.rotation.y = -step * 0.075;
  for (let i = 0; i < 2; i++) {
    e.legs[i].rotation.x = (i ? -step : step) * 0.55;
    e.knees[i].rotation.x = Math.max(0, Math.sin(e.phase + (i ? Math.PI : 0) + 1.6)) * 0.9 * amp;
  }
  if (e.type !== 'boss') e.arms[0].sh.rotation.x = -0.2 - step * 0.07;
  if (e.core) {
    const pulse = 1 + Math.sin(e.motionTime * 6) * 0.15;
    e.core.scale.set(e.coreS[0] * pulse, e.coreS[1] * pulse, e.coreS[2]);
  }
}

/* ---------- zásah a smrt ---------- */
function hurtEnemy(e, dmg, head, point, dir, o = {}) {
  if (e.dead) return false;
  if (isClient()) { // klient jen hlásí zásah hostiteli
    enemyImpact(e, point, head);
    burst(point, dir.clone().negate(), COL.blood, head ? 16 : 8, 3.5, 0.05, 9.8, 0.6);
    damageNumber(point, dmg, head);
    wsSend({ t: 'hit', k: 'e', i: e.eid, d: r2(dmg), h: head ? 1 : 0, p: [r2(point.x), r2(point.y), r2(point.z)] });
    SFX.hit(head);
    return false;
  }
  e.hp -= dmg;
  if (isHost()) bcast({ t: 'eh', i: e.eid, p: [r2(point.x), r2(point.y), r2(point.z)], h: head ? 1 : 0 }, o.by);
  enemyImpact(e, point, head);
  e.flinchT = Math.max(e.flinchT, e.type === 'boss' ? 0.05 : 0.15);
  if (e.seenT <= 0) e.seenT = G.time - 0.3;
  burst(point, dir.clone().negate(), COL.blood, head ? 16 : 8, 3.5, 0.05, 9.8, 0.6);
  emit(glowSys, point, tmpB.set(0, 0.5, 0), 0.4, 0.9, 0.35, COL.blood, { a: 0.6 });
  if (R() < 0.3) { const x = point.x + rand(-1, 1), z = point.z + rand(-1, 1); bloodDecals.put(tmpD.set(x, H(x, z), z), groundNormal(x, z), rand(0.5, 1.1)); }
  damageNumber(point, dmg, head);
  if (e.type !== 'boss' && e.type !== 'brute') e.knock.addScaledVector(tmpA.set(dir.x, 0, dir.z).normalize(), o.explosive ? 10 : 1.2);
  if (e.hp <= 0) {
    const gib = o.explosive || (o.shotgun && R() < 0.6) || e.hp < -e.maxHp * 0.6 || e.type === 'drone';
    killEnemy(e, head, gib, o.from || point, o.by);
    return true;
  }
  if (!o.explosive && !head) SFX.hit(false); else if (head) SFX.hit(true);
  return false;
}
function killEnemy(e, head, gib, from, by) {
  if (isHost()) bcast({ t: 'ek', i: e.eid, h: head ? 1 : 0, g: gib ? 1 : 0, f: [r2(from.x), r2(from.y), r2(from.z)] });
  enemyDeathFX(e, head, gib, from, by === undefined || by === NET.id);
  onKill(e, head, gib, by);
}
function enemyDeathFX(e, head, gib, from, mine = false) {
  e.dead = true; e.deadT = 0;
  e.mats.forEach((m) => { m.emissiveIntensity = 0; });
  rebuildShootables();
  const d = e.g.position.distanceTo(P.pos);
  SFX.alienDie(clamp(1.2 - d / 90, 0.15, 1), SFX.spatial(e.g.position), e.type === 'brute' || e.type === 'boss' ? 0.45 : e.type === 'hunter' ? 1.4 : 1);
  if (mine) SFX.kill(head);
  if (e.type === 'boss') { bossDeath(e); return; }
  if (e.type === 'drone') { e.droneFall = true; e.vy = 0; return; }
  if (gib) { e.gibbed = true; gibEnemy(e, from, 9); e.remove = true; scene.remove(e.g); }
}
function bossDeath(e) {
  if (!isMP()) G.slowmo = 2.2;
  const c = e.g.position.clone();
  for (let i = 0; i < 6; i++) setTimeout(() => explosionFX(c.clone().add(tmpA.set(rand(-2, 2), rand(1, 5), rand(-2, 2))), 4, i % 2 ? 'fire' : 'plasma'), i * 180);
  setTimeout(() => { if (!e.remove) { gibEnemy(e, c, 14); e.remove = true; scene.remove(e.g); SFX.explosion(1.3, SFX.spatial(c)); } }, 1100);
}
function updateDeath(e, dt) {
  e.deadT += dt;
  const gp = e.g.position;
  if (e.droneFall) {
    e.vy -= 15 * dt; gp.y += e.vy * dt; e.g.rotation.x += dt * 4; e.g.rotation.z += dt * 7;
    if (R() < 0.5) emit(smokeSys, gp, tmpB.set(0, 1, 0), 0.4, 1.5, 1.2, COL.smoke, { a: 0.7, fade: 1 });
    if (gp.y <= H(gp.x, gp.z) + 0.3) {
      e.droneFall = false;
      if (!e.remote) explodeAt(gp.clone(), 3, 15, 'enemy', 'fire');
      gibEnemy(e, gp.clone().add(tmpA.set(0, -1, 0)), 6); e.remove = true; scene.remove(e.g);
    }
    return;
  }
  if (e.type === 'boss') return;
  const k = Math.min(e.deadT / 0.6, 1), ease = 1 - (1 - k) * (1 - k);
  if (e.type === 'hunter') { e.g.rotation.z = Math.PI * 0.9 * ease; gp.y = H(gp.x, gp.z) + 0.3 * ease; }
  else e.g.rotation.x = -Math.PI / 2 * 0.97 * ease;
  if (e.deadT > 6) gp.y -= dt * 0.5;
  if (e.deadT > 8.5) { scene.remove(e.g); e.mats.forEach((m) => m.dispose()); e.remove = true; }
}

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

/* =====================================================================
   MULTIPLAYER (LAN) — hostitel počítá svět, klienti posílají vstupy
   Režimy: dm (deathmatch), tdm (týmový), coop (spolu proti invazi)
   ===================================================================== */
const MODES = { dm: 'DEATHMATCH', tdm: 'TÝMOVÝ DEATHMATCH', coop: 'KOOPERACE – INVAZE' };
const TEAMC = [0xd8402e, 0x2f78e0], TEAMN = ['ČERVENÍ', 'MODŘÍ'];
const PCOL = [0x5dffb0, 0xffb347, 0xff5ac8, 0x5ab0ff, 0xffe14a, 0xb07aff, 0xff7a4a, 0x9aff4a];
const ETYPES = ['grey', 'hunter', 'drone', 'brute', 'boss'];

/* ---------- nativní část (Electron / Android) ---------- */
function Native() {
  if (window.mujdoomNative) return window.mujdoomNative;
  const cap = window.Capacitor;
  if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
    const plug = (cap.Plugins && cap.Plugins.MujdoomNet) || (cap.registerPlugin && cap.registerPlugin('MujdoomNet'));
    if (plug) return {
      platform: 'android', canHost: true,
      startHost: (port) => plug.startHost({ port }), stopHost: () => plug.stopHost(),
      onHosts: (cb) => { plug.addListener('hosts', (d) => cb(d.hosts || [])); plug.startDiscovery().catch(() => {}); },
    };
  }
  return null;
}

/* ---------- model vojáka ---------- */
const SOLD = { skin: new THREE.MeshStandardMaterial({ color: 0xc99a74, roughness: 0.7 }), gun: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.4, metalness: 0.7 }), boot: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.9 }), goggle: new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.1, metalness: 0.8 }) };
/* ---------- animované postavy (Quaternius Toon Shooter, CC0) ---------- */
const AVATARS = {Soldier:'Voják', Enemy:'Žoldák', Hazmat:'Chemik', Alien:'Ufoun'};
const avatarId = id => typeof id==='string' && Object.hasOwn(AVATARS,id) ? id : 'Soldier';
settings.avatar = avatarId(settings.avatar);
const suitColors = {Soldier:0x7094a1,Enemy:0xe75f46,Hazmat:0xffba39,Alien:0x8252db};
const originalHands = [VM.glove,VM.sleeve].map(m=>({color:m.color.clone(),map:m.map}));
function equipHands(id) {
  const palette = {Alien:[0x91ed5e,0x6844af],Hazmat:[0x242c33,0xe29d23],Enemy:[0x343b45,0x963c30]}[id];
  [VM.glove,VM.sleeve].forEach((mat,i)=>{
    mat.color.copy(originalHands[i].color);
    if(palette) mat.color.setHex(palette[i]);
    mat.map=palette?null:originalHands[i].map;
    mat.needsUpdate=true;
  });
}
// Zásahové zóny jsou shodné s vojákem. Vzhled sleduje jeho animovanou kostru.
function alienSuit(meshes, mats, color) {
  const skin=toonMat(0x87dd5a), shell=toonMat(0xe4f0ee,{m:0.23}), trim=toonMat(color);
  mats.push(skin,shell,trim);
  const [head,chest,hips,...limbs]=meshes;
  tp(head,tSph(),skin,0,0,0,0.51,0.5,0.48);
  tp(head,tSph(),skin,0,-0.26,0.11,0.32,0.25,0.32);
  for(const sign of [-1,1]){
    bigEye(head,sign*0.205,-0.03,0.405,0.167,0.136,0.35,sign);
    tp(head,tCyl(0.018,0.024,0.32),trim,sign*0.21,0.56,0,1,1,1,0,0,-sign*0.37);
    tp(head,tSph(),glowGreen,sign*0.27,0.71,0,0.066,0.066,0.066);
    tp(chest,tSph(),trim,sign*0.49,0.28,0,0.2,0.21,0.41);
  }
  tp(chest,tRBox(1,1,1,0.26),shell,0,0,0);
  tp(chest,tRBox(0.72,0.74,0.42,0.13),trim,0,0,-0.53);
  tp(chest,tSph(),glowGreen,0,0.15,0.49,0.12,0.12,0.05);
  tp(hips,tRBox(1,1,1,0.24),trim,0,0,0);
  limbs.forEach((limb,i)=>{
    const arm=i%4>=2, lower=i%2;
    tp(limb,tRBox(1,1,1,0.29),arm&&lower?skin:shell,0,0,0);
    if(lower) tp(limb,tRBox(1.09,0.34,1.15,0.12),arm?skin:trim,0,0.38,0);
  });
}
const CHAR = { ready: false, src: {}, scale: 1 };
const CHAR_WEAP = ['AK', 'GrenadeLauncher', 'Knife_1', 'Knife_2', 'Pistol', 'Revolver', 'Revolver_Small', 'RocketLauncher', 'ShortCannon', 'Shotgun', 'Shovel', 'SMG', 'Sniper', 'Sniper_2'];
const WI_GUN = ['Pistol', 'AK', 'Shotgun', 'ShortCannon', 'RocketLauncher'];
const CHAR_MAIN = /Character_Main|Enemy_Red|Hazmat_Main/;
const HIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const HIT_MAT = new THREE.MeshBasicMaterial({ visible: false });
/* hlava (helma) podle skutečných rozměrů modelů v klidové póze: střed, velikost */
const HEAD_BOX = { Soldier: [[0, 2.1, 0.22], [0.9, 0.82, 0.9]], Enemy: [[0, 1.95, 0.18], [0.9, 0.96, 0.88]], Hazmat: [[0, 1.87, 0.16], [0.92, 0.8, 0.82]] };
(function loadChars() {
  const L = new GLTFLoader(); let n = 0;
  for (const k of ['Soldier', 'Enemy', 'Hazmat']) L.load('models/' + k + '.glb', (g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } });
    // Držení zbraně z prvního snímku. Nohy a pohyb těla dál řídí původní klip.
    const aim = THREE.AnimationClip.findByName(g.animations, 'Idle_Shoot');
    const armTrack = t => /(?:UpperArm|LowerArm|Hand|Shoulder)[LR]\./.test(t.name);
    const grip = aim.tracks.filter(armTrack).map(t => {
      const pose = t.clone();
      pose.times = t.times.slice(0,1);
      pose.values = t.values.slice(0,t.getValueSize());
      return pose;
    });
    for (const clip of g.animations) {
      if (['Idle_Shoot','Walk_Shoot','Run_Shoot','Jump_Idle'].includes(clip.name))
        clip.tracks = clip.tracks.filter(t => !armTrack(t)).concat(grip);
    }
    CHAR.src[k] = g;
    if (++n < 3) return;
    // měřítko podle výšky hlavy v klidové póze (hlava ≈ 1,62 m)
    const o = cloneSkinned(CHAR.src.Soldier.scene), mx = new THREE.AnimationMixer(o);
    mx.clipAction(THREE.AnimationClip.findByName(CHAR.src.Soldier.animations, 'Idle')).play(); mx.update(0); o.updateMatrixWorld(true);
    let hy = 0; o.traverse((b) => { if (b.isBone && b.name === 'Head') hy = b.getWorldPosition(new V3()).y; });
    CHAR.scale = hy > 0 ? 1.62 / hy : 1;
    CHAR.ready = true;
    if (!$('mp').classList.contains('hidden')) drawRoster();
    for (const pl of NET.players.values()) if (pl.model && !pl.model.glb) { pl.modelKey = null; ensureModel(pl); }
  }, undefined, () => {});
})();
function buildChar(id, color, teamColor, avatar) {
  const kind=avatar==='Alien'?'Soldier':avatar;
  const src = CHAR.src[kind], root = cloneSkinned(src.scene);
  root.scale.setScalar(CHAR.scale);
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(root);
  const weap = {}, mats = [];
  root.traverse((o) => {
    if (CHAR_WEAP.includes(o.name)) { weap[o.name] = o; o.visible = false; }
    if (o.isMesh && CHAR_MAIN.test(o.material.name)) { o.material = o.material.clone(); o.material.color.set(teamColor || color); mats.push(o.material); }
  });
  // zásahové zóny navázané na kosti animace: hlava, trup, pánev, ruce a nohy (končetiny)
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const c of src.animations) acts[c.name] = mixer.clipAction(c);
  acts.Idle_Shoot.play(); mixer.update(0); g.updateMatrixWorld(true);
  const bone = {}; root.traverse((o) => { if (o.isBone) bone[o.name] = o; });
  const wp = (b) => b.getWorldPosition(new V3());
  const meshes = [];
  const hit = (b, c, sz, q, flag) => {
    const m = new THREE.Mesh(HIT_BOX, HIT_MAT); m.position.copy(c); if (q) m.quaternion.copy(q); m.scale.copy(sz);
    g.add(m); m.updateMatrixWorld(true); (b || g).attach(m);
    m.userData.player = id; if (flag) m.userData[flag] = true; meshes.push(m); return m;
  };
  const seg = (b, a, e, r, flag) => { const d = e.clone().sub(a), len = d.length(); if (len < 1e-3) return; hit(b, a.clone().add(e).multiplyScalar(0.5), new V3(r * 2, len + r * 0.5, r * 2), new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), flag); };
  const hb = HEAD_BOX[kind];
  hit(bone.Head, new V3(...hb[0]), new V3(...hb[1]), null, 'head');
  hit(bone.Torso, new V3(0, 1.3, 0.06), new V3(0.8, 0.78, 0.6));
  hit(bone.Hips, new V3(0, 0.8, 0.02), new V3(0.74, 0.42, 0.48));
  for (const sd of ['L', 'R']) {
    const ul = bone['UpperLeg' + sd], ll = bone['LowerLeg' + sd], ua = bone['UpperArm' + sd], la = bone['LowerArm' + sd];
    if (ul && ll) { seg(ul, wp(ul), wp(ll), 0.16, 'limb'); const k = wp(ll); seg(ll, k, new V3(k.x, 0.05, k.z), 0.15, 'limb'); }
    if (ua && la) { seg(ua, wp(ua), wp(la), 0.12, 'limb'); const hd = la.children.find((c) => c.isBone); seg(la, wp(la), hd ? wp(hd) : wp(la).add(new V3(0, -0.3, 0)), 0.12, 'limb'); }
  }
  if (avatar==='Alien') {
    root.traverse(o=>{
      if(!o.isMesh || meshes.includes(o)) return;
      for(let node=o;node;node=node.parent) if(CHAR_WEAP.includes(node.name)) return;
      o.visible=false;
    });
    alienSuit(meshes,mats,teamColor || color);
  }
  acts.Idle_Shoot.stop();
  const flash = new THREE.Sprite(flashSpriteMat); flash.scale.setScalar(0.55); flash.visible = false; g.add(flash);
  acts.Death.setLoop(THREE.LoopOnce, 1); acts.Death.clampWhenFinished = true;
  const m = { g, glb: true, flash, meshes, mats, mixer, acts, weap, cur: null, gun: null };
  m.play = (name, fade = 0.2) => { if (m.cur === name) return; const a = acts[name]; if (!a) return; a.reset().play(); if (m.cur) acts[m.cur].crossFadeTo(a, fade, false); m.cur = name; };
  const knife=new THREE.Group();
  B(knife,.05,.035,.28,VM.metal,0,0,.13);
  B(knife,.12,.04,.025,VM.grip,0,0,0);
  knife.visible=false;
  const hand=bone.LowerArmR?.children.find(o=>o.isBone);
  if(hand)hand.add(knife);
  else {g.add(knife);knife.position.set(.32,1.22,.42);}
  weap.Knife=knife;
  m.setGun = (wi) => { const n = wi===5?'Knife':WI_GUN[wi] || 'AK'; if (m.gun === n) return; if (m.gun) weap[m.gun].visible = false; weap[n].visible = true; m.gun = n; };
  m.muzzle = (out) => { const w = weap[m.gun]; if (w) w.getWorldPosition(out); else g.getWorldPosition(out).y += 1.3; return out.add(tmpA.set(Math.sin(g.rotation.y - Math.PI), 0, Math.cos(g.rotation.y - Math.PI)).multiplyScalar(0.45)); };
  m.setGun(1); m.play('Idle_Shoot', 0);
  return m;
}
function buildSoldier(id, color, teamColor, avatar='Soldier') {
  if (CHAR.ready) return buildChar(id, color, teamColor, avatarId(avatar));
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const uni = new THREE.MeshStandardMaterial({ color: teamColor ? new THREE.Color(teamColor).lerp(new THREE.Color(0x4a4a40), 0.55) : 0x5a6040, roughness: 0.9 });
  const vest = new THREE.MeshStandardMaterial({ color: teamColor ? new THREE.Color(teamColor).lerp(new THREE.Color(0x202020), 0.65) : new THREE.Color(color).lerp(new THREE.Color(0x30352a), 0.72), roughness: 0.8 });
  const helm = new THREE.MeshStandardMaterial({ color: teamColor ? new THREE.Color(teamColor).lerp(new THREE.Color(0x303030), 0.25) : 0x4a5236, roughness: 0.6 });
  const band = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.5 });
  const add = (geo, mat, x, y, z, sx, sy, sz, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m; };
  const legs = [], knees = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.12 * s, 0.95, 0); g.add(hip);
    add(EG.box, uni, 0, -0.23, 0, 0.17, 0.46, 0.19, hip);
    const knee = new THREE.Group(); knee.position.set(0, -0.46, 0); hip.add(knee);
    add(EG.box, uni, 0, -0.23, 0, 0.15, 0.46, 0.17, knee); add(EG.box, SOLD.boot, 0, -0.46, 0.05, 0.16, 0.1, 0.28, knee);
    legs.push(hip); knees.push(knee);
  }
  const torso = new THREE.Group(); torso.position.y = 0.98; g.add(torso);
  add(EG.box, uni, 0, 0, 0, 0.42, 0.2, 0.25, torso);
  add(EG.box, uni, 0, 0.35, 0, 0.46, 0.56, 0.27, torso);
  add(EG.box, vest, 0, 0.38, 0, 0.5, 0.42, 0.33, torso);
  add(EG.box, vest, 0, 0.38, -0.22, 0.34, 0.4, 0.14, torso);
  add(EG.box, band, 0.26, 0.5, 0, 0.06, 0.12, 0.24, torso); add(EG.box, band, -0.26, 0.5, 0, 0.06, 0.12, 0.24, torso);
  const head = add(EG.sph, SOLD.skin, 0, 0.75, 0.01, 0.12, 0.13, 0.12, torso);
  const helmet = add(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), helm, 0, 0.77, 0, 0.145, 0.15, 0.15, torso);
  const gog = add(EG.box, SOLD.goggle, 0, 0.76, 0.11, 0.18, 0.05, 0.04, torso);
  const hb = add(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), band, 0, 0.8, 0, 0.152, 0.045, 0.152, torso); hb.material = band;
  add(EG.box, band, 0, 0.5, 0.17, 0.3, 0.06, 0.01, torso); add(EG.box, band, 0, 0.5, -0.29, 0.3, 0.06, 0.01, torso);
  [head, helmet, gog, hb].forEach((m) => (m.userData.head = true));
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.rotation.order = 'YXZ'; sh.position.set(0.3 * s, 0.58, 0); sh.rotation.set(-1.05, -s * 0.35, 0); torso.add(sh);
    add(EG.box, uni, 0, -0.17, 0, 0.13, 0.34, 0.14, sh);
    const el = new THREE.Group(); el.position.set(0, -0.34, 0); el.rotation.x = -0.5; sh.add(el);
    add(EG.box, uni, 0, -0.16, 0, 0.11, 0.32, 0.12, el); add(EG.box, SOLD.boot, 0, -0.34, 0, 0.09, 0.1, 0.1, el);
  }
  add(EG.box, SOLD.gun, 0.06, 0.42, 0.45, 0.06, 0.09, 0.75, torso); add(EG.box, SOLD.gun, 0.06, 0.32, 0.4, 0.04, 0.16, 0.07, torso);
  const flash = new THREE.Sprite(flashSpriteMat); flash.scale.setScalar(0.5); flash.position.set(0.06, 0.44, 0.9); flash.visible = false; torso.add(flash);
  const meshes = []; g.traverse((o) => { if (o.isMesh) { o.userData.player = id; meshes.push(o); } });
  return { g, legs, knees, torso, flash, meshes, mats: [uni, vest, helm, band] };
}
function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = 'bold 34px Segoe UI, Arial'; g.textAlign = 'center';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(text, 128, 44); g.fillStyle = '#' + new THREE.Color(color).getHexString(); g.fillText(text, 128, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(1.6, 0.4, 1); s.position.y = 2.2;
  return s;
}
function mkPlayer(id, name) {
  return { id, name, avatar: ['Soldier','Enemy','Hazmat'][id%3], team: 0, kills: 0, deaths: 0, score: 0, hp: 100, maxHp: 100, armor: 0, dead: false, respT: 0, lastHurt: -99, regenBonus: 0, regenMul: 1, vamp: 0,
    pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, wi: 1, flags: 0, buf: [], model: null, tag: null, flashT: 0, lastSt: 0, phase: 0 };
}
function playerColor(pl) { return NET.gm === 'tdm' ? TEAMC[pl.team] : PCOL[pl.id % PCOL.length]; }
function ensureModel(pl) {
  if (pl.id === NET.id) return;
  const key = NET.gm + ':' + pl.team + ':' + pl.avatar;
  if (pl.model && pl.modelKey === key) return;
  if (pl.model) scene.remove(pl.model.g);
  pl.model = buildSoldier(pl.id, playerColor(pl), NET.gm === 'tdm' ? TEAMC[pl.team] : null, pl.avatar); pl.modelKey = key;
  pl.tag = nameTag(pl.name, playerColor(pl)); pl.model.g.add(pl.tag);
  pl.model.g.visible = false; scene.add(pl.model.g);
  rebuildShootables();
}
function dropModel(pl) { if (pl.model) { scene.remove(pl.model.g); pl.model = null; rebuildShootables(); } }
function remoteMeshes() { const out = []; for (const pl of NET.players.values()) if (pl.model && pl.id !== NET.id) out.push(...pl.model.meshes); return out; }

/* ---------- cíle pro ufouny (všichni živí hráči) ---------- */
function netTargets() {
  const out = [];
  if (!P.dead && (G.state !== 'menu')) out.push({ id: NET.id, pos: P.pos, vel: P.vel, eye: P.eye, crouch: P.crouch, local: true });
  if (isHost()) for (const pl of NET.players.values()) {
    if (pl.id === NET.id || pl.dead || !pl.lastSt) continue;
    out.push({ id: pl.id, pos: pl.pos, vel: pl.vel, eye: (pl.flags & 1) ? 1.05 : 1.65, crouch: !!(pl.flags & 1), local: false });
  }
  return out;
}

/* ---------- spojení ---------- */
function wsSend(o) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)); }
function bcast(m, ex) { if (isHost()) wsSend({ t: 'all', m, ex }); }
function toClient(id, m) { if (isHost() && id !== NET.id && !isBot(id)) wsSend({ t: 'to', id, m }); }
function connectWs(url, role) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = makeSocket(url); } catch (e) { reject(new Error('Neplatná adresa')); return; }
    NET.ws = ws; let done = false;
    const to = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch (e) { /* nic */ } reject(new Error('Hostitel neodpovídá – zkontroluj, že jste ve stejné síti a že má hostitel ve firewallu povolený port 27777/tcp')); } }, 5000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', role, name: NET.name, ver: VERSION, plat: TOUCH.on ? 'mobil' : 'PC' }));
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!done) {
        if (m.t === 'relay') { done = true; clearTimeout(to); NET.id = m.id; resolve(m); return; }
        if (m.t === 'err') { done = true; clearTimeout(to); reject(new Error({ host: 'Na serveru už hra běží', nohost: 'Na této adrese neběží žádná hra', full: 'Hra je plná (8 hráčů)' }[m.e] || m.e)); return; }
      }
      try { isHost() ? onHostMsg(m) : onClientMsg(m); } catch (e) { console.error(e); }
    };
    ws.onerror = () => { if (!done) { done = true; clearTimeout(to); reject(new Error('Nelze se připojit k ' + url.replace('ws://', '') + ' – hostitel má nejspíš firewall blokující port 27777/tcp (na Linuxu: Multiplayer → POVOLIT VE FIREWALLU)')); } };
    ws.onclose = () => { if (done && NET.ws === ws) onDisconnect(); };
  });
}
async function hostGame() {
  const nat = Native();
  let url;
  NET.ips = [];
  if (nat && nat.canHost) {
    try { const r = await nat.startHost(NET.port); NET.ips = r.ips || []; } catch (e) { mpError('Server nelze spustit: ' + (e.message || e)); return; }
    url = 'ws://127.0.0.1:' + NET.port;
  } else {
    const ip = $('mpIp').value.trim();
    // bez zadané adresy hostuje přímo prohlížeč (pozvánky přes WebRTC)
    url = ip ? 'ws://' + (ip.includes(':') ? ip : ip + ':' + NET.port) : 'rtc:host'; if (ip) NET.ips = [ip];
  }
  try {
    NET.mode = 'host';
    await connectWs(url, 'host');
  } catch (e) { NET.mode = 'sp'; if (nat && nat.canHost) nat.stopHost(); mpError(e.message); return; }
  NET.players.clear();
  const me = mkPlayer(NET.id, NET.name); me.avatar=settings.avatar; NET.players.set(NET.id, me);
  NET.inMatch = false; NET.ended = false;
  sendInfo();
  showLobby();
}
async function joinGame(ip, port) {
  NET.mode = 'client';
  try { await connectWs('ws://' + ip + ':' + (port || NET.port), 'client'); }
  catch (e) { NET.mode = 'sp'; mpError(e.message); return; }
  wsSend({t:'avatar',id:settings.avatar});
  $('lobWait').textContent = 'Připojeno, čekám na hostitele…';
  showLobby();
}
function leaveMP(msg) {
  const wasHost = isHost();
  const ws = NET.ws; NET.ws = null;
  if (ws) try { ws.close(); } catch (e) { /* nic */ }
  if (wasHost) { const nat = Native(); if (nat && nat.canHost) nat.stopHost(); }
  for (const pl of NET.players.values()) dropModel(pl);
  equipHands('Soldier');
  NET.players.clear(); NET.mode = 'sp'; NET.inMatch = false; P.dead = false;
  enemies.forEach((e) => scene.remove(e.g)); enemies.length = 0;
  G.state = 'menu'; document.exitPointerLock(); $('hud').classList.add('hidden'); $('board').classList.add('hidden');
  loadMap(settings.map); applyQuality(); syncBtns();
  showOverlay('mp'); showMpMain();
  if (msg) mpError(msg);
}
function onDisconnect() { if (isMP()) leaveMP('Spojení s hostitelem bylo ukončeno.'); }
function sendInfo() {
  wsSend({ t: 'info', info: { name: NET.name, map: MAPS[NET.map].name, mode: MODES[NET.gm], state: NET.inMatch ? 'hraje se' : 'lobby' } });
}

/* ---------- lobby ---------- */
function playerList() { return [...NET.players.values()].map((p) => [p.id, p.name, p.team, p.kills, p.deaths, p.score, p.dead ? 1 : 0, p.ping || 0, p.avatar]); }
function balanceTeam() { let a = 0, b = 0; for (const p of NET.players.values()) p.team ? b++ : a++; return a <= b ? 0 : 1; }
function onHostMsg(m) {
  if (m.t === 'join') {
    if (NET.players.size >= 8) removeBot(); // skutečný hráč má přednost před botem
    const pl = mkPlayer(m.id, m.name); pl.team = balanceTeam(); pl.plat = m.plat; pl.awaitingAvatar=NET.inMatch;
    NET.players.set(m.id, pl);
    toClient(m.id, { t: 'w', id: m.id, gm: NET.gm, map: NET.map, limit: NET.limit, diff: coopDiff(), ver: VERSION });
    bcast({ t: 'pl', l: playerList() });
    addKillFeed(`➕ ${m.name} se připojil (${m.plat || '?'})`, false);
    if (m.ver !== VERSION) addKillFeed(`⚠ ${m.name} má jinou verzi hry (${m.ver})`, true);
    if (NET.inMatch) { ensureModel(pl); toClient(m.id, startMsg()); spawnPlayer(pl, true); }
    renderLobby(); sendInfo();
  } else if (m.t === 'leave') {
    const pl = NET.players.get(m.id);
    if (pl) { addKillFeed(`➖ ${pl.name} odešel`, false); dropModel(pl); NET.players.delete(m.id); }
    if (NET.upPending) NET.upPending.delete(m.id);
    bcast({ t: 'pl', l: playerList() }); renderLobby(); sendInfo();
  } else if (m.t === 'c') onFromClient(m.from, m.m);
}
function onFromClient(from, m) {
  const pl = NET.players.get(from); if (!pl) return;
  switch (m.t) {
    case 'st': {
      const now = performance.now() / 1000;
      if (pl.lastSt) { const dt = Math.max(0.016, now - pl.lastSt); pl.vel.set((m.p[0] - pl.pos.x) / dt, 0, (m.p[2] - pl.pos.z) / dt); }
      pl.pos.set(m.p[0], m.p[1], m.p[2]); pl.yaw = m.y; pl.pitch = m.pi; pl.wi = m.w; pl.flags = (m.f & ~2) | (pl.dead ? 2 : 0); pl.lastSt = now;
      pl.buf.push([now, m.p[0], m.p[1], m.p[2], m.y, m.pi, m.f]); if (pl.buf.length > 30) pl.buf.shift();
      break;
    }
    case 'avatar':
      if (NET.inMatch && !pl.awaitingAvatar) break;
      pl.awaitingAvatar=false;
      pl.avatar=avatarId(m.id);
      if (NET.inMatch) ensureModel(pl);
      bcast({t:'pl',l:playerList()});renderLobby();
      break;
    case 'team': if (!NET.inMatch && NET.gm === 'tdm') { pl.team = 1 - pl.team; bcast({ t: 'pl', l: playerList() }); renderLobby(); } break;
    case 'fuel': {
      const b=barrels[m.id];
      if(NET.inMatch&&!pl.dead&&Number.isInteger(m.id)&&b&&!b.spent){
        const origin=pl.pos.clone();origin.y+=1.55;
        const to=b.m.position.clone().sub(origin);
        const probe=new THREE.Raycaster(origin,to.clone().normalize(),0,Math.min(260,to.length()+.5));
        if(probe.intersectObjects(solidMeshes,false)[0]?.object===b.m)igniteFuel(m.id,from);
      }
      break;
    }
    case 'sh': bcast({ t: 'sh', i: from, o: m.o, e: m.e, w: m.w }, from); remoteShot(from, m.o, m.e, m.w); break;
    case 'hit': {
      if (pl.dead) break;
      const pt = new V3(...m.p);
      if (m.k === 'e') { const e = enemies.find((x) => x.eid === m.i && !x.dead); if (e) hurtEnemy(e, Math.min(m.d, 400), !!m.h, pt, pt.clone().sub(pl.pos).normalize(), { by: from }); }
      else applyDamage(m.i, Math.min(m.d, 300), pl.pos.clone(), from, !!m.h, pt);
      break;
    }
    case 'pj': {
      if (pl.dead) break;
      const w = W.find((x) => x.id === m.w);
      const base = { pos: new V3(...m.p), vel: new V3(...m.v), by: from, owner: 'player' };
      if (m.k === 'grenade') spawnProjectile({ ...base, kind: 'grenade', grav: 18, fuse: 2.0, splash: 230 * (m.m || 1), splashR: 7.5, life: 10 });
      else if (m.k === 'rocket' && w) spawnProjectile({ ...base, kind: 'rocket', dmg: w.dmg * (m.m || 1), splash: w.splash * (m.m || 1), splashR: w.splashR, life: 5 });
      else if (w) spawnProjectile({ ...base, kind: 'plasma', dmg: w.dmg * (m.m || 1), splash: w.splash * (m.m || 1), splashR: w.splashR, size: 0.07, color: COL.plasma, life: 3 });
      break;
    }
    case 'fall': applyDamage(from, Math.min(m.a, 200), null, from); break;
    case 'air': if (MAP.id === 'base' && Math.hypot(pl.pos.x - AIR.x, pl.pos.z - AIR.z) < 3) triggerAirstrike(); break;
    case 'upd': {
      const u = m.u;
      if (u === 'hp') { pl.maxHp += 25; pl.hp = pl.maxHp; } else if (u === 'armor') pl.armor = 100;
      else if (u === 'regen') { pl.regenBonus += 25; pl.regenMul *= 1.5; } else if (u === 'vamp') pl.vamp += 5;
      if (NET.upPending) NET.upPending.delete(from);
      break;
    }
  }
}
function onClientMsg(m) {
  switch (m.t) {
    case 'w': NET.gm = m.gm; NET.map = m.map; NET.limit = m.limit; NET.diff = m.diff; if (m.ver !== VERSION) mpError(`Pozor: hostitel má verzi ${m.ver}, ty ${VERSION}.`); renderLobby(); break;
    case 'pl': syncPlayerList(m.l); renderLobby(); break;
    case 'start': startMatchLocal(m); break;
    case 'lobby': NET.inMatch = false; G.state = 'menu'; document.exitPointerLock(); $('hud').classList.add('hidden'); showLobby(); break;
    case 's': applySnapshot(m); break;
    case 'sb': NET.board = m.b; NET.teamScore = m.ts; NET.timeLeft = m.tm; syncBoardToPlayers(m.b); break;
    case 'sh': remoteShot(m.i, m.o, m.e, m.w); break;
    case 'pj': spawnProjectile({ kind: m.k, owner: m.o === 'e' ? 'enemy' : 'player', pos: new V3(...m.p), vel: new V3(...m.v), size: m.s, grav: m.g || 0, fuse: m.f, color: COL[m.c] || COL.plasma, vis: true, splash: 0, life: m.k === 'grenade' ? (m.f || 2) : 6 });
      if (m.o === 'e') { const p = new V3(...m.p), d = p.distanceTo(camera.position); SFX.alienShot(clamp(1 - d / 140, 0.06, 1) * 0.6, SFX.spatial(p), m.k !== 'bolt'); }
      else if (m.k === 'rocket' || m.k === 'plasma') { const p = new V3(...m.p), d = p.distanceTo(camera.position); if (d > 2) SFX.shot(m.k, clamp(1 - d / 120, 0.05, 1) * 0.8, SFX.spatial(p)); }
      break;
    case 'ex': { const p = new V3(...m.p); explosionFX(p, m.r, m.k); const d = p.distanceTo(camera.position), source = SFX.spatial(p);
      if (m.k === 'fire' || m.r > 3) SFX.explosion(clamp(1.2 - d / 120, 0.1, 1.2), source, m.grenade === true); else SFX.plasmaImpact(clamp(1 - d / 60, 0.1, 1), source);
      P.shake = Math.max(P.shake, clamp(1.6 - d / (m.r * 4), 0, 1.4)); break; }
    case 'dm': dmgFlashT = 0.12; SFX.hurt(); P.shake = Math.max(P.shake, 0.4); if (m.f) damageIndicator(m.f[0], m.f[1]); break;
    case 'fuel': spendFuel(m.id);break;
    case 'blast': if(!P.dead)P.vel.add(new V3(...m.v));break;
    case 'die': localDeath(m.by,m.killer,m.origin); break;
    case 'rs': respawnLocal(m.p, m.y, !!m.f); break;
    case 'kf': addKillFeed(m.h, !!m.hs); break;
    case 'kp': onNetKill(m.pts, m.n, !!m.h, !!m.g); break;
    case 'eh': { const e = enemies.find((x) => x.eid === m.i); if (e && !e.dead) { const pt = new V3(...m.p); burst(pt, null, COL.blood, m.h ? 14 : 7, 3.5, 0.05, 9.8, 0.6); enemyImpact(e, pt, m.h); } break; }
    case 'ek': { const e = enemies.find((x) => x.eid === m.i); if (e && !e.dead) enemyDeathFX(e, !!m.h, !!m.g, new V3(...m.f)); break; }
    case 'ph': { const pt = new V3(...m.p); burst(pt, null, new THREE.Color(0x8a0a0a), 8, 3, 0.05, 9.8, 0.5); break; }
    case 'bm': doBeamSpawn(m.x, m.z, m.k, 1.8); break;
    case 'pu': spawnPickup(m.k, m.x, m.z, m.i); break;
    case 'pr': { const i = pickups.findIndex((p) => p.pid === m.i); if (i >= 0) { scene.remove(pickups[i].mesh); pickups.splice(i, 1); } break; }
    case 'got': gotPickup(m.k); break;
    case 'cs': showCenter(m.a, m.b, m.d || 2.5); if (m.w) SFX.wave(); if (m.cleared) SFX.radio('clear',3,2); if (m.r) SFX.bossRoar(); break;
    case 'upg': openUpgrades(); break;
    case 'air': if (m.s === 'siren') { AIR.state = 'siren'; AIR.t = 10; showCenter('LETECKÝ ÚDER ZA 10 s', 'ukryj se pod střechou!', 3); } break;
    case 'end': showResults(m); break;
    case 'kick': leaveMP('Hostitel tě odpojil.'); break;
  }
}
function syncPlayerList(l) {
  const seen = new Set();
  for (const [id, name, team, k, d, s, dead, , avatar] of l) {
    seen.add(id);
    let pl = NET.players.get(id);
    if (!pl) { pl = mkPlayer(id, name); NET.players.set(id, pl); }
    pl.avatar=avatarId(avatar);
    if (NET.inMatch && id===NET.id) equipHands(pl.avatar);
    pl.name = name; pl.team = team; pl.kills = k; pl.deaths = d; pl.score = s; pl.dead = !!dead;
    if (NET.inMatch) ensureModel(pl);
  }
  for (const [id, pl] of NET.players) if (!seen.has(id)) { dropModel(pl); NET.players.delete(id); }
}
function syncBoardToPlayers(b) { for (const [id, name, team, k, d, s, dead] of b) { const pl = NET.players.get(id); if (pl) { pl.kills = k; pl.deaths = d; pl.score = s; pl.team = team; } } }

/* ---------- start zápasu ---------- */
function startMsg() { return { t: 'start', map: NET.map, gm: NET.gm, limit: NET.limit, diff: coopDiff(), tl: NET.timeLimit }; }
function hostStartMatch() {
  if (!isHost()) return;
  NET.inMatch = true; NET.ended = false; NET.matchT = 0; NET.teamScore = [0, 0]; NET.pickT = 3; NET.eidN = 1; NET.pidN = 1; NET.upPending = null;
  for (const pl of NET.players.values()) { pl.kills = pl.deaths = pl.score = 0; pl.dead = false; pl.maxHp = 100; pl.hp = 100; pl.armor = 0; pl.regenBonus = 0; pl.regenMul = 1; pl.vamp = 0; }
  bcast(startMsg());
  startMatchLocal(startMsg());
  for (const pl of NET.players.values()) spawnPlayer(pl, true);
  sendInfo();
}
function startMatchLocal(m) {
  NET.gm = m.gm; NET.map = m.map; NET.limit = m.limit; NET.timeLimit = m.tl || 600; NET.inMatch = true; NET.ended = false;
  if (isClient()) { NET.diff = m.diff; }
  SFX.init();
  loadMap(NET.map); applyQuality();
  resetGame();
  equipHands(NET.players.get(NET.id)?.avatar || settings.avatar);
  NET.spawns = computeSpawns();
  if (NET.gm !== 'coop') {
    G.interT = 0; G.list = []; G.wave = 0;
    W[3].unlocked = W[4].unlocked = true; WS[3] = { ammo: W[3].mag, res: W[3].res, next: 0, bloom: 0 }; WS[4] = { ammo: W[4].mag, res: W[4].res, next: 0, bloom: 0 }; updateSlots();
    showCenter(MODES[NET.gm], NET.gm === 'tdm' ? `tým ${TEAMN[NET.players.get(NET.id)?.team || 0]} · do ${NET.limit * 2} zabití` : `do ${NET.limit} zabití`, 3);
  } else {
    if (isClient()) { G.interT = 0; G.list = []; }
    showCenter('KOOPERACE', `${NET.players.size} hráčů proti invazi`, 3);
  }
  P.dead = isClient(); // klient čeká na spawn od hostitele
  for (const pl of NET.players.values()) { pl.buf = []; ensureModel(pl); }
  $('mp').classList.add('hidden');
  G.state = 'starting'; lockPointer();
}

/* ---------- spawn body ---------- */
function reachableCells() { // flood fill z výchozího místa mapy → jen místa, kam se dá dojít
  if (navDirty) buildNav();
  const n = NAV.n, seen = new Uint8Array(n * n);
  const s0 = freeCellNear(navCell(MAP.spawn[0], MAP.spawn[1]));
  if (s0 < 0) return seen;
  const q = [s0]; seen[s0] = 1;
  while (q.length) {
    const c = q.pop();
    for (let k = 0; k < 9; k++) {
      if (k > 3 && k < 8) continue; // bez úhlopříček
      const id = navNext(c, k); if (id < 0 || seen[id]) continue;
      seen[id] = 1; q.push(id);
    }
  }
  return seen;
}
function computeSpawns() {
  const seen = reachableCells(), n = NAV.n, cell = NAV.cell, cells = [];
  for (let k = 0; k < NAV.base * n; k++) if (seen[k]) cells.push(k);
  const pts = [], rr = mulberry32(99);
  for (let t = 0; t < 3000 && pts.length < 220 && cells.length; t++) {
    const c = cells[Math.floor(rr() * cells.length)];
    const x = (Math.floor(c / n) + 0.5) * cell - NAV.half + (rr() - 0.5) * cell * 0.5, z = ((c % n) + 0.5) * cell - NAV.half + (rr() - 0.5) * cell * 0.5;
    if (Math.hypot(x, z) > 110) continue;                   // velký park – bojuje se blíž středu
    if (!spotFree(x, z, 1.2)) continue;
    if (groundAt(x, z, 999) > H(x, z) + 0.3) continue;      // ne pod střechou / na plošině
    pts.push([x, z]);
  }
  if (!pts.length) pts.push([MAP.spawn[0], MAP.spawn[1]]);
  let zmin = 1e9, zmax = -1e9; for (const p of pts) { zmin = Math.min(zmin, p[1]); zmax = Math.max(zmax, p[1]); }
  const A = (zmax - zmin) / 2, zc = (zmax + zmin) / 2;
  const pick = (cands, n) => { // rozprostřené body
    const out = []; if (!cands.length) return out;
    out.push(cands[0]);
    while (out.length < n && out.length < cands.length) {
      let best = null, bd = -1;
      for (const c of cands) { let md = 1e9; for (const o of out) md = Math.min(md, Math.hypot(c[0] - o[0], c[1] - o[1])); if (md > bd) { bd = md; best = c; } }
      out.push(best);
    }
    return out;
  };
  return { dm: pick(pts, 16), t0: pick(pts.filter((p) => p[1] < zc - A * 0.35), 8), t1: pick(pts.filter((p) => p[1] > zc + A * 0.35), 8), all: pts };
}
function pickSpawn(pl) {
  const S = NET.spawns || computeSpawns();
  if (NET.gm === 'coop') { const a = R() * 6.28; return [MAP.spawn[0] + Math.cos(a) * 2.5, MAP.spawn[1] + Math.sin(a) * 2.5, MAP.spawn[2]]; }
  let list = NET.gm === 'tdm' ? (pl.team ? S.t1 : S.t0) : S.dm;
  if (!list || !list.length) list = S.all.length ? S.all : [[0, 0]];
  const others = [...NET.players.values()].filter((o) => o !== pl && !o.dead && (NET.gm !== 'tdm' || o.team !== pl.team)).map((o) => (o.id === NET.id ? P.pos : o.pos));
  let best = list[0], bd = -1;
  for (const c of list) { let md = 1e9; for (const o of others) md = Math.min(md, Math.hypot(c[0] - o.x, c[1] - o.z)); md += R() * 6; if (md > bd) { bd = md; best = c; } }
  if (R() < 0.35 && S.all.length) { const c = S.all[Math.floor(R() * S.all.length)]; let md = 1e9; for (const o of others) md = Math.min(md, Math.hypot(c[0] - o.x, c[1] - o.z)); if (md > 18) best = c; } // trochu náhody
  const yaw = Math.atan2(best[0], best[1]); // pohled zhruba ke středu
  return [best[0], best[1], yaw];
}
function spawnPlayer(pl, full) {
  const [x, z, yaw] = pickSpawn(pl), y = H(x, z);
  pl.dead = false; pl.hp = pl.maxHp; pl.armor = 0; pl.pos.set(x, y, z); pl.buf = []; pl.respT = 0; pl.lastHurt = -99;
  if (pl.id === NET.id) respawnLocal([x, y, z], yaw, full);
  else toClient(pl.id, { t: 'rs', p: [r2(x), r2(y), r2(z)], y: r2(yaw), f: full ? 1 : 0 });
}
function respawnLocal(p, yaw, full) {
  stopKillcam();
  P.dead = false; P.pos.set(p[0], p[1], p[2]); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = 0; P.eye = 1.65; P.hp = P.maxHp; P.armor = 0;
  if (full && NET.gm !== 'coop') {
    WS = W.map((w) => ({ ammo: magOf(w), res: w.res, next: 0, bloom: 0 })); P.grenades = 2; P.reloadT = 0; resetWeaponMotion(); P.wi = 1; updateSlots();
  }
  camera.position.set(p[0], p[1] + 1.65, p[2]);
}
function localDeath(by,killer,origin) {
  beginKillcam(killer,origin?new V3(...origin):null,by);
  P.dead = true; P.hp = 0; mouse.left = false; P.reloadT = 0;
  SFX.hurt();
  showCenter('PADL JSI', (by ? 'zabil tě ' + by + ' · ' : '') + (NET.gm === 'coop' ? 'vrátíš se v další vlně' : 'respawn za 3 s'), 3);
}

/* ---------- poškození hráčů (počítá hostitel) ---------- */
function teamOf(id) { const p = NET.players.get(id); return p ? p.team : -1; }
function applyDamage(id, amt, from, by = -1, head = false, pt = null) {
  if (!isMP()) { if (id === NET.id) damagePlayer(amt, from); return; }
  if (!isHost()) return;
  const pl = NET.players.get(id); if (!pl || pl.dead) return;
  if (by >= 0 && by !== id) {
    if (NET.gm === 'coop') return;                              // v kooperaci se hráči nezraňují
    if (NET.gm === 'tdm' && teamOf(by) === pl.team) return;      // bez střelby do vlastních
  }
  if (pt) bcast({ t: 'ph', p: [r2(pt.x), r2(pt.y), r2(pt.z)] });
  if (id === NET.id) { damagePlayer(amt, from, by, head); return; }
  let a = amt * (by === -1 ? D().dmg : 1);
  if (pl.armor > 0) { const ab = Math.min(pl.armor, a * 0.6); pl.armor -= ab; a -= ab; }
  pl.hp -= a; pl.lastHurt = G.time;
  toClient(id, { t: 'dm', a: r2(a), f: from ? [r2(from.x), r2(from.z)] : null });
  if (pl.hp <= 0) playerKilled(id, by, head, from);
}
function playerKilled(id, by, head, origin) {
  const pl = NET.players.get(id); if (!pl || pl.dead) return;
  pl.dead = true; pl.hp = 0; pl.deaths++; pl.respT = NET.gm === 'coop' ? -1 : 3;
  const killer = by >= 0 ? NET.players.get(by) : null;
  let html;
  if (killer && by !== id) {
    const pts = 100 + (head ? 50 : 0);
    killer.kills++; killer.score += pts; if (NET.gm === 'tdm') NET.teamScore[killer.team]++;
    html = `<span style="color:#${new THREE.Color(playerColor(killer)).getHexString()}">${killer.name}</span> ☠ <span style="color:#${new THREE.Color(playerColor(pl)).getHexString()}">${pl.name}</span>${head ? ' · HLAVA' : ''}`;
    if (by === NET.id) onNetKill(pts, pl.name, head, false); else toClient(by, { t: 'kp', pts, n: pl.name, h: head ? 1 : 0 });
  } else if (by === id) { pl.score -= 50; html = `${pl.name} se zabil sám`; }
  else html = `👽 ufouni ☠ ${pl.name}`;
  bcast({ t: 'kf', h: html, hs: head ? 1 : 0 }); addKillFeed(html, head);
  if (id === NET.id) localDeath(killer && by !== id ? killer.name : '',by,origin?.toArray());
  else toClient(id, { t: 'die', killer:by, origin:origin?.toArray(), by: killer && by !== id ? killer.name : '' });
  checkMatchEnd();
}
function onNetKill(pts, name, head, gib) {
  G.kills++; G.score += pts;
  G.streak = G.time - G.streakT < 3 ? G.streak + 1 : 1; G.streakT = G.time;
  if (G.streak >= 2) { const t = STREAKS[Math.min(G.streak, STREAKS.length - 1)]; $('streak').innerHTML = `${t}<small>+${pts}</small>`; $('streak').classList.remove('pop'); void $('streak').offsetWidth; $('streak').classList.add('pop'); streakT = 1.6; SFX.streak(); }
  hitMarker(true, head); SFX.kill(head);
}
function checkMatchEnd() {
  if (!isHost() || NET.ended) return;
  if (NET.gm === 'dm') { const top = [...NET.players.values()].sort((a, b) => b.kills - a.kills)[0]; if (top && top.kills >= NET.limit) endMatch(`VYHRÁL ${top.name}`); }
  else if (NET.gm === 'tdm') { const L = NET.limit * 2; if (NET.teamScore[0] >= L) endMatch('VYHRÁLI ČERVENÍ'); else if (NET.teamScore[1] >= L) endMatch('VYHRÁLI MODŘÍ'); }
  else if ([...NET.players.values()].every((p) => p.dead)) endMatch(`INVAZE ZVÍTĚZILA · vlna ${G.wave}`);
}
function endMatch(title) {
  NET.ended = true;
  const m = { t: 'end', title, b: playerList(), ts: NET.teamScore, gm: NET.gm, wave: G.wave };
  bcast(m); showResults(m);
}
function showResults(m) {
  G.state = 'dead'; clearInput(); document.exitPointerLock();
  const rows = m.b.slice().sort((a, b) => b[5] - a[5]).map((r) => `<tr><td style="color:#${new THREE.Color(m.gm === 'tdm' ? TEAMC[r[2]] : PCOL[r[0] % 8]).getHexString()}">${r[1]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('');
  $('goStats').innerHTML = `<b style="font-size:26px">${m.title}</b>${m.gm === 'tdm' ? `<br>ČERVENÍ ${m.ts[0]} : ${m.ts[1]} MODŘÍ` : ''}<table class="sbt"><tr><th>Hráč</th><th>Zabití</th><th>Smrti</th><th>Body</th></tr>${rows}</table>`;
  $('goTitle').textContent = 'KONEC ZÁPASU';
  $('btnRestart').textContent = 'ZNOVU'; $('btnRestart').classList.toggle('hidden', !isHost());
  $('btnMenu').textContent = isHost() ? 'DO LOBBY' : 'ODPOJIT';
  setTimeout(() => { showOverlay('gameover'); $('hud').classList.add('hidden'); }, 1200);
}

/* ---------- výstřely ostatních ---------- */
function netShot(o, e) {
  if (!isMP()) return;
  const msg = { t: 'sh', o: [r2(o.x), r2(o.y), r2(o.z)], e: [r2(e.x), r2(e.y), r2(e.z)], w: P.wi };
  if (isHost()) bcast({ ...msg, i: NET.id }); else wsSend(msg);
}
function remoteShot(id, o, e, wi) {
  const pl = NET.players.get(id); if (!pl) return;
  const w = W[wi] || W[1];
  let from = new V3(...o);
  if (pl.model) { pl.model.flash.visible = true; pl.flashT = 0.06; if (pl.model.glb) { pl.model.muzzle(from); pl.model.flash.position.copy(pl.model.g.worldToLocal(from.clone())); } else pl.model.flash.getWorldPosition(from); }
  tracer(from, new V3(...e), w.id === 'plasma' ? 0x80ffe0 : 0xfff0b0);
  const d = from.distanceTo(camera.position);
  if (w.type === 'hit') SFX.shot(w.sound, clamp(1 - d / 150, 0.05, 1) * 0.85, SFX.spatial(from));
}
function damageIndicator(x, z) {
  const el = document.createElement('div'); el.className = 'dmgInd';
  el.style.transform = `rotate(${-relAngle(x, z)}rad)`; $('dmgRing').appendChild(el);
  setTimeout(() => (el.style.opacity = '0'), 350); setTimeout(() => el.remove(), 1400);
}

/* ---------- snapshoty ---------- */
function hostSnapshot() {
  const pl = [];
  for (const p of NET.players.values()) {
    if (p.id === NET.id) pl.push([p.id, r2(P.pos.x), r2(P.pos.y), r2(P.pos.z), r2(P.yaw), r2(P.pitch), P.wi, (P.crouch ? 1 : 0) | (P.dead ? 2 : 0), Math.ceil(P.hp), Math.ceil(P.armor)]);
    else pl.push([p.id, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.yaw), r2(p.pitch), p.wi, (p.flags & 1) | (p.dead ? 2 : 0), Math.ceil(p.hp), Math.ceil(p.armor)]);
  }
  const m = { t:'s',pl,spent:barrels.filter(b=>b.spent).map(b=>b.m.userData.fuel) };
  if (NET.gm === 'coop') {
    m.en = enemies.filter((e) => !e.dead).map((e) => [e.eid, ETYPES.indexOf(e.type), r2(e.g.position.x), r2(e.g.position.y), r2(e.g.position.z), r2(e.g.rotation.y), e.spawnT > 0 ? 1 : 0]);
    m.w = [G.wave, aliveCount() + G.list.length, Math.ceil(G.interT), G.clearT > 0 ? 1 : 0, G.boss ? r2(Math.max(0, G.boss.hp / G.boss.maxHp)) : -1];
  }
  if (MAP.id === 'base') m.a = [['ready', 'siren', 'strike', 'cooldown'].indexOf(AIR.state), r2(AIR.t), Math.ceil(AIR.cd)];
  bcast(m);
}
function applySnapshot(m) {
  for(const i of m.spent||[])spendFuel(i);
  const now = performance.now() / 1000;
  for (const [id, x, y, z, yaw, pitch, wi, f, hp, ar] of m.pl) {
    if (id === NET.id) { if (!P.dead) { P.hp = hp; P.armor = ar; } continue; }
    const pl = NET.players.get(id); if (!pl) continue;
    pl.dead = !!(f & 2); pl.flags = f; pl.wi = wi;
    pl.buf.push([now, x, y, z, yaw, pitch, f]); if (pl.buf.length > 30) pl.buf.shift();
    pl.pos.set(x, y, z);
  }
  if (m.en) {
    const seen = new Set();
    for (const [eid, tc, x, y, z, ry, sp] of m.en) {
      seen.add(eid);
      let e = enemies.find((q) => q.eid === eid);
      if (!e) { e = createEnemy(ETYPES[tc], x, z); e.eid = eid; e.remote = true; e.nb = []; e.g.position.y = y; if (!sp) { e.spawnT = 0.01; } }
      if (e.dead) continue;
      e.nb.push([now, x, y, z, ry]); if (e.nb.length > 20) e.nb.shift(); e.seenAt = now;
    }
    for (const e of enemies) if (e.remote && !e.dead && !seen.has(e.eid) && now - (e.seenAt || now) > 1.5) { scene.remove(e.g); e.remove = true; }
  }
  if (m.w) { NET.wv = m.w; G.wave = m.w[0]; G.interT = m.w[2]; }
  if (m.a && MAP.id === 'base') {
    const st = ['ready', 'siren', 'strike', 'cooldown'][m.a[0]];
    if (st === 'strike' && AIR.state !== 'strike') { AIR.state = 'strike'; AIR.t = 4; if (!AIR.jets.length) for (let i = 0; i < 3; i++) AIR.jets.push(buildJet()); AIR.jets.forEach((j, i) => { j.visible = true; j.position.set(-25 + i * 25, 55 + i * 4, 180 + i * 12); j.userData.v = 140; }); SFX.jet(); }
    AIR.state = st; if (st === 'siren') AIR.t = m.a[1]; AIR.cd = m.a[2];
  }
}
function lerpBuf(buf, t) {
  if (!buf.length) return null;
  if (t <= buf[0][0]) return buf[0];
  for (let i = buf.length - 1; i > 0; i--) {
    const a = buf[i - 1], b = buf[i];
    if (t >= a[0] && t <= b[0]) { const k = (t - a[0]) / Math.max(1e-4, b[0] - a[0]); return a.map((v, j) => (j === 4 ? lerpAngle(v, b[j], k) : j === 6 ? b[j] : v + (b[j] - v) * k)); }
  }
  return buf[buf.length - 1];
}
function updateRemotePlayers(dt) {
  const t = performance.now() / 1000 - 0.1;
  for (const pl of NET.players.values()) {
    if (pl.id === NET.id || !pl.model) continue;
    const s = lerpBuf(pl.buf, t), g = pl.model.g;
    if (!s) { g.visible = false; continue; }
    g.visible = true;
    const ox = g.position.x, oz = g.position.z;
    g.position.set(s[1], s[2], s[3]);
    g.rotation.y = s[4] + Math.PI;
    const crouch = s[6] & 1, dead = pl.dead;
    const travel = Math.hypot(g.position.x-ox,g.position.z-oz);
    if (!dead && travel<1.5 && travel>0.001) {
      pl.stepTravel = (pl.stepTravel || 0) + travel;
      if (pl.stepTravel >= 1.65) {
        pl.stepTravel -= 1.65;
        if (Math.abs(s[2]-groundAt(s[1],s[3],s[2]))<0.15) SFX.nearbyStep(g.position,false,!!crouch);
      }
    } else if (dead || travel>=1.5) pl.stepTravel=0;
    if (pl.model.glb) {
      const md = pl.model, sp = Math.hypot(g.position.x - ox, g.position.z - oz) / Math.max(dt, 1e-4);
      pl.spd = (pl.spd || 0) + (sp - (pl.spd || 0)) * damp(10, dt);
      md.setGun(pl.wi ?? 1);
      if (dead) md.play('Death', 0.12);
      else if (s[2] - groundAt(s[1], s[3], s[2] + 0.1) > 0.6) md.play('Jump_Idle', 0.15);
      else md.play(pl.spd > 5.5 ? 'Run_Shoot' : pl.spd > 0.8 ? 'Walk_Shoot' : 'Idle_Shoot', 0.22);
      const ts = md.cur === 'Run_Shoot' ? Math.min(1.4, Math.max(0.8, pl.spd / 6.5)) : md.cur === 'Walk_Shoot' ? Math.min(1.6, Math.max(0.6, pl.spd / 2.6)) : 1;
      md.acts[md.cur].timeScale = ts;
      md.mixer.update(dt);
      g.scale.set(1, crouch && !dead ? 0.74 : 1, 1);
      if (pl.flashT > 0) { pl.flashT -= dt; if (pl.flashT <= 0) md.flash.visible = false; }
      pl.tag.visible = !dead && g.position.distanceTo(camera.position) < 70;
      continue;
    }
    pl.model.torso.rotation.x = clamp(-s[5], -0.6, 0.6) * 0.5;
    g.scale.set(1, crouch ? 0.72 : 1, 1);
    g.rotation.x += ((dead ? -Math.PI / 2 * 0.95 : 0) - g.rotation.x) * damp(8, dt);
    const sp = Math.hypot(g.position.x - ox, g.position.z - oz) / Math.max(dt, 1e-4), amp = Math.min(sp / 3, 1);
    pl.phase += sp * dt * 2.4;
    for (let i = 0; i < 2; i++) { const o = i ? Math.PI : 0; pl.model.legs[i].rotation.x = Math.sin(pl.phase + o) * 0.55 * amp; pl.model.knees[i].rotation.x = Math.max(0, Math.sin(pl.phase + o + 1.6)) * 0.9 * amp; }
    if (pl.flashT > 0) { pl.flashT -= dt; if (pl.flashT <= 0) pl.model.flash.visible = false; }
    pl.tag.visible = !dead && g.position.distanceTo(camera.position) < 70;
  }
}
function updateRemoteEnemies(dt) {
  const t = performance.now() / 1000 - 0.1;
  for (const e of enemies) {
    if (!e.remote) continue;
    if (e.dead) { updateDeath(e, dt); continue; }
    if (e.spawnT > 0) { e.spawnT -= dt; const k = 1 - Math.max(0, e.spawnT) / 0.8; e.g.scale.set(e.T.scale * (0.3 + 0.7 * k), e.T.scale * k, e.T.scale * (0.3 + 0.7 * k)); if (e.spawnT <= 0) { e.g.scale.setScalar(e.T.scale); rebuildShootables(); } }
    const s = lerpBuf(e.nb.map((q) => [q[0], q[1], q[2], q[3], q[4], 0, 0]), t); if (!s) continue;
    const ox = e.g.position.x, oz = e.g.position.z;
    e.g.position.set(s[1], s[2], s[3]); e.g.rotation.y = s[4];
    animateEnemy(e, Math.hypot(e.g.position.x - ox, e.g.position.z - oz) / Math.max(dt, 1e-4), dt);
  }
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].remove) enemies.splice(i, 1);
}

/* ---------- hlavní síťový krok ---------- */
function netTick(dt) {
  if (!isMP()) return;
  updateRemotePlayers(dt);
  if (isClient()) {
    updateRemoteEnemies(dt);
    NET.sendT -= dt;
    if (NET.sendT <= 0 && NET.inMatch) {
      NET.sendT = 0.05;
      wsSend({ t: 'st', p: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)], y: r2(P.yaw), pi: r2(P.pitch), w: P.wi, f: (P.crouch ? 1 : 0) | (P.dead ? 2 : 0) });
    }
    return;
  }
  // hostitel
  NET.infoT -= dt; if (NET.infoT <= 0) { NET.infoT = 2; sendInfo(); }
  if (!NET.inMatch) return;
  NET.matchT += dt;
  for (const pl of NET.players.values()) {
    if (pl.id === NET.id) { if (P.dead && NET.gm !== 'coop' && pl.respT > 0) { pl.respT -= dt; if (pl.respT <= 0 && !NET.ended) spawnPlayer(pl, true); } continue; }
    if (pl.dead) { if (pl.respT > 0) { pl.respT -= dt; if (pl.respT <= 0 && !NET.ended) spawnPlayer(pl, true); } continue; }
    const cap = Math.min(pl.maxHp, D().regen + pl.regenBonus);
    if (G.time - pl.lastHurt > 5 && pl.hp < cap) pl.hp = Math.min(cap, pl.hp + D().regenRate * pl.regenMul * dt);
  }
  updateBots(dt);
  const me = NET.players.get(NET.id); if (me) { me.dead = P.dead; me.hp = P.hp; }
  if (NET.gm !== 'coop') {
    if (NET.matchT >= NET.timeLimit && !NET.ended) {
      const top = NET.gm === 'tdm' ? (NET.teamScore[0] === NET.teamScore[1] ? 'REMÍZA' : NET.teamScore[0] > NET.teamScore[1] ? 'VYHRÁLI ČERVENÍ' : 'VYHRÁLI MODŘÍ') : `VYHRÁL ${[...NET.players.values()].sort((a, b) => b.kills - a.kills)[0].name}`;
      endMatch('ČAS VYPRŠEL · ' + top);
    }
    NET.pickT -= dt;
    if (NET.pickT <= 0) {
      NET.pickT = 10;
      if (pickups.length < 10 && NET.spawns && NET.spawns.all.length) { const [x, z] = pick(NET.spawns.all); spawnPickup(pick(['health', 'health', 'ammo', 'ammo', 'armor', 'grenade']), x, z); }
    }
  } else if (NET.upPending) {
    NET.upT -= dt;
    if (!NET.upPending.size || NET.upT <= 0) { NET.upPending = null; G.interT = 6; }
  }
  NET.snapT -= dt; if (NET.snapT <= 0) { NET.snapT = 0.05; hostSnapshot(); }
  NET.boardT -= dt; if (NET.boardT <= 0) { NET.boardT = 1; NET.board = playerList(); bcast({ t: 'sb', b: NET.board, ts: NET.teamScore, tm: Math.max(0, Math.ceil(NET.timeLimit - NET.matchT)) }); NET.timeLeft = Math.max(0, Math.ceil(NET.timeLimit - NET.matchT)); }
}

/* ---------- UI: multiplayer menu, lobby, tabulka ---------- */
const LIMITS = [10, 20, 30, 50];
// Jediný malý náhledový renderer pro čtyři statické portréty.
function drawRoster() {
  const row=$('roster');
  if (!row.childElementCount) {
    for(const [id,title] of Object.entries(AVATARS)){
      const b=document.createElement('button'), c=document.createElement('canvas');
      b.type='button'; b.dataset.avatar=id; b.title=title;
      c.width=196;c.height=154;c.setAttribute('aria-hidden','true');
      b.append(c,document.createTextNode(title));
      b.onclick=()=>{
        if (NET.inMatch) return;
        settings.avatar=id; saveSettings();
        if (isHost()) {
          NET.players.get(NET.id).avatar=id;
          bcast({t:'pl',l:playerList()});renderLobby();
        } else if (isClient()) wsSend({t:'avatar',id});
        drawRoster();
      };
      row.append(b);
    }
  }
  for(const button of row.children) button.setAttribute('aria-pressed',String(button.dataset.avatar===settings.avatar));
  if(!CHAR.ready || row.dataset.ready) return;
  row.dataset.ready='1';
  const studio=new THREE.Scene(), lens=new THREE.PerspectiveCamera(36,196/154,0.05,10);
  const light=new THREE.DirectionalLight(0xffefd7,2.4);light.position.set(3,5,4);
  const rim=new THREE.DirectionalLight(0x65fff0,3.8);rim.position.set(-2,1,-2);
  studio.add(light,rim,new THREE.HemisphereLight(0xdaecff,0xa0a5bc,1.65));
  const photo=new THREE.WebGLRenderer({antialias:true,alpha:true});
  photo.setSize(196,154);
  for(const b of row.children) {
    const id=b.dataset.avatar, avatar=buildSoldier(1,suitColors[id],null,id);
    avatar.mixer.update(0.05); avatar.g.rotation.y=-0.3;
    studio.add(avatar.g);
    const y=HEAD_BOX[id==='Alien'?'Soldier':id][0][1]-0.29;
    lens.position.set(0,y,2.98);lens.lookAt(0,y,0);
    photo.render(studio,lens);
    b.firstChild.getContext('2d').drawImage(photo.domElement,0,0);
    studio.remove(avatar.g);
    avatar.mats.forEach(m=>m.dispose());
  }
  photo.dispose();
}
function showMpMain() {
  drawRoster();
  $('mpMain').classList.remove('hidden'); $('mpLobby').classList.add('hidden');
  $('mpName').value = NET.name;
  const nat = Native();
  $('mpHostNote').textContent = nat && nat.canHost ? `Hru uvidí ostatní ve stejné Wi-Fi/LAN (port ${NET.port}). Hostitel počítá celou hru – během zápasu nedávej aplikaci do pozadí.` : 'Po založení pozveš spoluhráče kódem nebo QR (stejná Wi-Fi/LAN, žádný server není potřeba). Kartu hostitele nenechávej na pozadí.';
  syncMpBtns(); checkFw();
}
async function checkFw() {
  const nat = Native(), box = $('mpFw');
  if (!nat || !nat.fwCheck) { box.classList.add('hidden'); return; }
  try { const r = await nat.fwCheck(); box.classList.toggle('hidden', !r.need); } catch (e) { box.classList.add('hidden'); }
}
$('mpFwFix').onclick = async () => {
  const nat = Native(); if (!nat || !nat.fwFix) return;
  $('mpFwFix').disabled = true; $('mpFwFix').textContent = 'ČEKÁM NA HESLO…';
  try { await nat.fwFix(); } catch (e) { /* nic */ }
  $('mpFwFix').disabled = false; $('mpFwFix').textContent = 'POVOLIT VE FIREWALLU';
  await checkFw();
  if (!$('mpFw').classList.contains('hidden')) mpError('Porty se nepodařilo otevřít. Spusť v terminálu: sudo firewall-cmd --permanent --add-port=27777/tcp --add-port=27778/udp && sudo firewall-cmd --reload');
};
function syncMpBtns() {
  $('mpMode').textContent = 'Režim: ' + MODES[NET.gm];
  $('mpMap').textContent = 'Mapa: ' + MAPS[NET.map].name;
  $('mpLimit').textContent = NET.gm === 'coop' ? 'Obtížnost: ' + DIFFS[coopDiff()].name : 'Limit: ' + (NET.gm === 'tdm' ? NET.limit * 2 + ' zabití týmu' : NET.limit + ' zabití');
}
function renderHosts() {
  const box = $('mpList');
  if (!NET.hosts.length) { box.innerHTML = `<div class="note">${Native() ? 'Hledám hry v síti…' : 'Automatické hledání funguje v aplikaci pro PC a Android. Zadej IP ručně.'}</div>`; return; }
  box.innerHTML = '';
  for (const h of NET.hosts) {
    const d = document.createElement('div'); d.className = 'hostItem';
    d.innerHTML = `<b>${h.name || 'Hra'}</b> · ${h.mode || ''}<br><small>${h.map || ''} · ${h.players || 1}/${h.max || 8} · ${h.state || ''} · ${h.ip}</small>`;
    d.onclick = () => joinGame(h.ip, h.port);
    box.appendChild(d);
  }
}
function showLobby() {
  drawRoster();
  showOverlay('mp'); $('mpMain').classList.add('hidden'); $('mpLobby').classList.remove('hidden');
  renderLobby();
}
function renderLobby() {
  if (!isMP()) return;
  $('lobInfo').textContent = `${MODES[NET.gm]} · ${MAPS[NET.map] ? MAPS[NET.map].name : NET.map}` + (NET.gm === 'coop' ? '' : ` · do ${NET.gm === 'tdm' ? NET.limit * 2 : NET.limit} zabití`);
  $('lobIps').innerHTML = isHost() && typeof WEBNET !== 'undefined' && WEBNET.relay ? 'Pro každého spoluhráče použij <b>POZVAT HRÁČE</b>.' : isHost() ? `Ostatní se připojí přes <b>Multiplayer → Připojit</b>, hra se jim zobrazí sama.<br>IP adresa pro ruční připojení: <b>${NET.ips.join(', ') || '?'}</b>` : '';
  const pl = [...NET.players.values()];
  $('lobPlayers').innerHTML = (NET.gm === 'tdm' ? [0, 1] : [null]).map((tm) => `<div class="lobTeam">${tm === null ? '' : `<h3 style="color:#${new THREE.Color(TEAMC[tm]).getHexString()}">${TEAMN[tm]}</h3>`}${pl.filter((p) => tm === null || p.team === tm).map((p) => `<div class="lobP" style="border-color:#${new THREE.Color(playerColor(p)).getHexString()}">${p.name}${p.id === NET.id ? ' (ty)' : ''}${p.id === 0 ? ' ★' : ''} · ${AVATARS[avatarId(p.avatar)]}</div>`).join('')}</div>`).join('');
  $('lobStart').classList.toggle('hidden', !isHost());
  $('lobTeam').classList.toggle('hidden', NET.gm !== 'tdm');
  $('lobBots').classList.toggle('hidden', !isHost());
  $('lobWait').textContent = isHost() ? `${pl.length}/8 hráčů` : `${pl.length}/8 hráčů · čeká se, až hostitel spustí hru`;
}
function renderBoard() {
  const b = (isHost() ? playerList() : NET.board).slice().sort((x, y) => y[5] - x[5]);
  const tl = NET.timeLeft != null ? `${Math.floor(NET.timeLeft / 60)}:${String(NET.timeLeft % 60).padStart(2, '0')}` : '';
  $('board').innerHTML = `<div class="bTitle">${MODES[NET.gm]} · ${MAPS[NET.map].name}${NET.gm !== 'coop' ? ' · ' + tl : ' · vlna ' + G.wave}</div>` +
    (NET.gm === 'tdm' ? `<div class="bTeams"><span style="color:#e86050">ČERVENÍ ${NET.teamScore[0]}</span> : <span style="color:#5a9af0">${NET.teamScore[1]} MODŘÍ</span></div>` : '') +
    `<table class="sbt"><tr><th>Hráč</th><th>Zabití</th><th>Smrti</th><th>Body</th></tr>${b.map((r) => `<tr class="${r[0] === NET.id ? 'me' : ''}"><td style="color:#${new THREE.Color(NET.gm === 'tdm' ? TEAMC[r[2]] : PCOL[r[0] % 8]).getHexString()}">${r[6] ? '☠ ' : ''}${r[1]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('')}</table>`;
}
function mpError(t) { $('mpErr').textContent = t; $('mpErr').classList.remove('hidden'); setTimeout(() => $('mpErr').classList.add('hidden'), 6000); }
{
  const nat = Native();
  if (nat && nat.onHosts) nat.onHosts((h) => { NET.hosts = h || []; if (!$('mp').classList.contains('hidden')) renderHosts(); });
  $('btnMP').onclick = () => { SFX.init(); showOverlay('mp'); showMpMain(); renderHosts(); };
  $('mpBack').onclick = () => showOverlay('menu');
  $('mpName').oninput = () => { NET.name = $('mpName').value.trim().slice(0, 16) || 'Hráč'; try { localStorage.setItem('mujdoom_name', NET.name); } catch (e) { /* nic */ } };
  $('mpMode').onclick = () => { const k = Object.keys(MODES); NET.gm = k[(k.indexOf(NET.gm) + 1) % k.length]; syncMpBtns(); };
  $('mpMap').onclick = () => { const k = Object.keys(MAPS); NET.map = k[(k.indexOf(NET.map) + 1) % k.length]; syncMpBtns(); };
  $('mpLimit').onclick = () => {
    if (NET.gm === 'coop') { settings.coopDifficulty = DIFF_ORDER[(DIFF_ORDER.indexOf(coopDiff()) + 1) % DIFF_ORDER.length]; saveSettings(); }
    else NET.limit = LIMITS[(LIMITS.indexOf(NET.limit) + 1) % LIMITS.length];
    syncMpBtns();
  };
  $('mpHost').onclick = () => hostGame();
  $('mpJoin').onclick = () => { const v = $('mpIp').value.trim(); if (!v) { mpError('Zadej IP adresu hostitele.'); return; } const [ip, port] = v.split(':'); joinGame(ip, port ? +port : NET.port); };
  $('lobStart').onclick = () => hostStartMatch();
  $('lobLeave').onclick = () => leaveMP();
  $('lobTeam').onclick = () => { if (isHost()) { const me = NET.players.get(NET.id); me.team = 1 - me.team; bcast({ t: 'pl', l: playerList() }); renderLobby(); } else wsSend({ t: 'team' }); };
  addEventListener('keydown', (e) => { if (e.code === 'Tab' && isMP() && NET.inMatch) { e.preventDefault(); renderBoard(); $('board').classList.remove('hidden'); } });
  addEventListener('keyup', (e) => { if (e.code === 'Tab') $('board').classList.add('hidden'); });
}


function menuPage(page){
  for(const id of ['rootMenu','soloMenu','optionsMenu'])$(id).classList.toggle('hidden',id!==page);
  $('bestNote').classList.toggle('hidden',page!=='soloMenu');
  $(page).scrollTop=0;
}
function soloLabel(){
  const rush=settings.solo==='rush';
  $('soloMode').textContent=rush?'NÁPOR':'INVAZE';
  $('modeText').textContent=rush?'Všechny zbraně od začátku. Dvakrát rychlejší příchod nepřátel.':'Přežij vlny a vybírej vylepšení. Každou pátou vlnu přijde Vládce.';
}
soloLabel();
$('soloMode').onclick=()=>{settings.solo=settings.solo==='rush'?'invasion':'rush';saveSettings();soloLabel();};
$('single').onclick=()=>menuPage('soloMenu');
$('preferences').onclick=()=>menuPage('optionsMenu');
document.querySelectorAll('.backRoot').forEach(b=>b.onclick=()=>menuPage('rootMenu'));
$('exitGame').onclick=()=>{
  const app=window.Capacitor?.Plugins?.App;
  if(app?.exitApp)return app.exitApp();
  window.close();
  $('exitGame').textContent='ZAVŘI KARTU HRY';
};
addEventListener('keydown',e=>{
  if(e.code!=='Escape'||e.repeat||G.state!=='menu')return;
  if(!$('menu').classList.contains('hidden'))menuPage('rootMenu');
  else if(!$('mp').classList.contains('hidden')&&!isMP())$('mpBack').click();
});
/* =====================================================================
   HRA PO SÍTI V PROHLÍŽEČI (bez serveru)
   Prohlížeč neumí naslouchat na portu, proto se hráči spojí přes WebRTC:
   hostitel pošle pozvánku (kód nebo QR), host vrátí odpověď. Relay, který
   jinak běží v electron/relay.js, tu běží přímo ve stránce hostitele.
   Jen místní síť: nepoužívají se žádné STUN/TURN servery.
   ===================================================================== */
const WEBNET = { relay: null, peers: new Set(), guest: null };
const RTC_PREFIX = 'MUJDOOM:';

/* stejná pravidla jako electron/relay.js */
function webRelay() {
  let host = null;
  const clients = new Map();
  const send = (peer, obj) => peer && peer.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
  return {
    message(peer, txt) {
      if (!peer.ready) {
        let m; try { m = JSON.parse(txt); } catch (e) { return; }
        if (m.t !== 'hello') return;
        peer.ready = true;
        if (m.role === 'host') { host = peer; peer.isHost = true; send(peer, { t: 'relay', id: 0 }); return; }
        if (!host || clients.size >= 7) { send(peer, { t: 'err', e: host ? 'full' : 'nohost' }); peer.close(); return; }
        let id = 1; while (clients.has(id)) id++;
        peer.id = id; clients.set(id, peer);
        send(peer, { t: 'relay', id });
        send(host, { t: 'join', id, name: String(m.name || 'Hráč').slice(0, 16), ver: m.ver, plat: m.plat });
        return;
      }
      let m; try { m = JSON.parse(txt); } catch (e) { return; }
      if (peer.isHost) {
        if (m.t === 'to') send(clients.get(m.id), m.m);
        else if (m.t === 'all') { const s = JSON.stringify(m.m); for (const [id, c] of clients) if (id !== m.ex) send(c, s); }
        else if (m.t === 'kick') { const c = clients.get(m.id); if (c) c.close(); }
      } else if (host) send(host, { t: 'c', from: peer.id, m });
    },
    closed(peer) {
      if (peer.isHost) {
        host = null;
        for (const c of clients.values()) { send(c, { t: 'err', e: 'hostleft' }); c.close(); }
        clients.clear();
      } else if (peer.id && clients.get(peer.id) === peer) { clients.delete(peer.id); send(host, { t: 'leave', id: peer.id }); }
    },
  };
}

/* náhrada WebSocketu pro hostitele: mluví přímo s relayem ve stránce */
function hostSocket() {
  const relay = (WEBNET.relay = webRelay());
  const ws = { readyState: 0 };
  const peer = { send: (s) => queueMicrotask(() => ws.onmessage && ws.onmessage({ data: s })), close: () => ws.close() };
  ws.send = (s) => relay.message(peer, s);
  ws.close = () => {
    if (ws.readyState === 3) return;
    ws.readyState = 3; relay.closed(peer); WEBNET.relay = null;
    for (const pc of [...WEBNET.peers]) setTimeout(() => dropPeer(pc), 200); // ať stihne odejít zpráva o konci
  };
  queueMicrotask(() => { ws.readyState = 1; ws.onopen && ws.onopen(); });
  return ws;
}
/* náhrada WebSocketu pro připojujícího se hráče: otevřený datový kanál */
function guestSocket() {
  const { pc, ch } = WEBNET.guest;
  const ws = { readyState: 1, send: (s) => ch.readyState === 'open' && ch.send(s) };
  ws.close = () => { ws.readyState = 3; dropPeer(pc); };
  ch.onmessage = (e) => ws.onmessage && ws.onmessage({ data: e.data });
  ch.onclose = () => { if (ws.readyState === 3) return; ws.readyState = 3; dropPeer(pc); ws.onclose && ws.onclose(); };
  queueMicrotask(() => ws.onopen && ws.onopen());
  return ws;
}
function makeSocket(url) {
  if (url === 'rtc:host') return hostSocket();
  if (url === 'rtc:guest') return guestSocket();
  return new WebSocket(url);
}
function dropPeer(pc) {
  if (!WEBNET.peers.delete(pc)) return;
  pc.close();
  if (WEBNET.guest && WEBNET.guest.pc === pc) WEBNET.guest = null;
}

/* ---------- kódy a QR ---------- */
async function packCode(sdp) {
  if (!window.CompressionStream) return RTC_PREFIX + 'T' + btoa(sdp);
  const bytes = new Uint8Array(await new Response(new Blob([sdp]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return RTC_PREFIX + 'Z' + btoa(String.fromCharCode(...bytes));
}
async function unpackCode(text, type) {
  try {
    const code = text.trim().replace(/\s/g, '');
    if (!code.startsWith(RTC_PREFIX) || code.length > 32000) throw Error();
    const body = code.slice(RTC_PREFIX.length + 1);
    let sdp;
    if (code[RTC_PREFIX.length] === 'T') sdp = atob(body);
    else {
      const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      sdp = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).text();
    }
    if (sdp.length > 24000 || !sdp.includes('m=application ') || /^m=(audio|video)/m.test(sdp)) throw Error();
    return { type, sdp };
  } catch (e) { throw new Error('Zkopíruj celý kód z druhého zařízení.'); }
}
async function showQR(holder, text) {
  try {
    const { default: qrcode } = await import('./lib/qrcode.js');
    const qr = qrcode(0, 'M'); qr.addData(text, 'Byte'); qr.make();
    const n = qr.getModuleCount(), size = Math.max(3, Math.floor(600 / (n + 8))), c = document.createElement('canvas');
    c.width = c.height = (n + 8) * size;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * size, (y + 4) * size, size, size);
    holder.replaceChildren(c);
  } catch (e) { holder.textContent = 'QR nejde vytvořit, pošli textový kód.'; }
}
async function readQR(file) {
  await import('./lib/jsQR.js');
  const bmp = await createImageBitmap(file), k = Math.min(1, 1750 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
  const found = window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  if (!found) throw new Error('QR nejde přečíst. Vyfoť celý kód zpříma, nebo vlož text.');
  return found.data;
}
/* počká na síťové adresy a vrátí popis spojení */
async function gatherSdp(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete') await new Promise((ok) => {
    const t = setTimeout(ok, 4500);
    pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } };
  });
  const sdp = pc.localDescription.sdp;
  if (!sdp.includes('a=candidate:')) throw new Error('Prohlížeč nenabídl síťové spojení. Zkus jiný prohlížeč nebo aplikaci ke stažení.');
  return sdp;
}

/* ---------- okno s pozvánkou ---------- */
function inviteDialog(host) {
  const dlg = document.createElement('dialog');
  dlg.id = 'rtcDlg';
  const give = `<div class="rtcShare hidden"><b>${host ? '1. Pošli spoluhráči pozvánku' : '2. Pošli odpověď hostiteli'}</b><textarea class="txt rtcOut" readonly></textarea>
    <button type="button" class="btn small rtcCopy">KOPÍROVAT</button><details><summary>Ukázat QR kód</summary><div class="rtcQR"></div></details></div>`;
  const take = `<div><b>${host ? '2. Vlož jeho odpověď' : '1. Vlož pozvánku od hostitele'}</b><textarea class="txt rtcIn" spellcheck="false" placeholder="${RTC_PREFIX}…"></textarea>
    <button type="button" class="btn small rtcScan">NAČÍST QR Z FOTKY</button><input type="file" accept="image/*" class="rtcFile hidden">
    <button type="button" class="btn small rtcOk">${host ? 'SPOJIT' : 'VYTVOŘIT ODPOVĚĎ'}</button></div>`;
  dlg.innerHTML = `<h3>${host ? 'POZVAT HRÁČE' : 'PŘIJMOUT POZVÁNKU'}</h3><p class="note">Jen ve stejné Wi-Fi nebo síti. Okno nech otevřené, dokud se nespojíte.</p>
    ${host ? give + take : take + give}<div class="note rtcStatus" role="status"></div><button type="button" class="btn small rtcClose">ZAVŘÍT</button>`;
  document.body.append(dlg); dlg.showModal();
  const q = (s) => dlg.querySelector(s), status = (t) => (q('.rtcStatus').textContent = t);
  q('.rtcClose').onclick = () => dlg.close();
  if (!window.RTCPeerConnection) { dlg.onclose = () => dlg.remove(); status('Tento prohlížeč neumí WebRTC.'); return; }
  const pc = new RTCPeerConnection({ iceServers: [] });
  WEBNET.peers.add(pc);
  let connected = false;
  dlg.onclose = () => { if (!connected) dropPeer(pc); dlg.remove(); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { if (dlg.open) status('Spojení selhalo. Zkontroluj síť a vytvoř novou pozvánku.'); dropPeer(pc); } };
  const share = async (sdp) => {
    const code = await packCode(sdp);
    q('.rtcOut').value = code; q('.rtcShare').classList.remove('hidden'); showQR(q('.rtcQR'), code);
    status(host ? '' : 'Čekám, až hostitel odpověď potvrdí…');
  };
  q('.rtcCopy').onclick = async () => {
    q('.rtcOut').select();
    try { await navigator.clipboard.writeText(q('.rtcOut').value); status('Zkopírováno.'); } catch (e) { status('Zkopíruj označený text ručně.'); }
  };
  q('.rtcScan').onclick = () => q('.rtcFile').click();
  q('.rtcFile').onchange = async () => {
    const f = q('.rtcFile').files[0]; if (!f) return;
    try { q('.rtcIn').value = await readQR(f); status('QR načten.'); } catch (e) { status(e.message); }
    q('.rtcFile').value = '';
  };
  if (host) {
    const ch = pc.createDataChannel('mujdoom');
    const peer = { send: (s) => ch.readyState === 'open' && ch.send(s), close: () => dropPeer(pc) };
    const relay = WEBNET.relay;
    ch.onopen = () => { connected = true; dlg.close(); };
    ch.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length < 262144) relay.message(peer, e.data); };
    ch.onclose = () => { relay.closed(peer); dropPeer(pc); };
    status('Připravuji pozvánku…');
    pc.createOffer().then((o) => gatherSdp(pc, o)).then(share).catch((e) => status(e.message));
  } else {
    pc.ondatachannel = (e) => {
      const ch = e.channel;
      const ready = () => { connected = true; WEBNET.guest = { pc, ch }; dlg.close(); joinRtc(); };
      if (ch.readyState === 'open') ready(); else ch.onopen = ready;
    };
  }
  q('.rtcOk').onclick = async () => {
    q('.rtcOk').disabled = true;
    try {
      await pc.setRemoteDescription(await unpackCode(q('.rtcIn').value, host ? 'answer' : 'offer'));
      if (host) status('Spojuji…');
      else await share(await gatherSdp(pc, await pc.createAnswer()));
    } catch (e) { q('.rtcOk').disabled = false; status(e.message); }
  };
}
async function joinRtc() {
  NET.mode = 'client';
  try { await connectWs('rtc:guest', 'client'); } catch (e) { NET.mode = 'sp'; mpError(e.message); return; }
  wsSend({ t: 'avatar', id: settings.avatar });
  $('lobWait').textContent = 'Připojeno, čekám na hostitele…';
  showLobby();
}
/* zavření karty hned oznámí konec, ať druhá strana nečeká na vypršení */
window.addEventListener('pagehide', () => { for (const pc of [...WEBNET.peers]) dropPeer(pc); });
/* přijmout pozvánku jde všude; zvát umí jen hostitel v prohlížeči (appky hostují po svém) */
{
  const join = document.createElement('button');
  join.className = 'btn small'; join.id = 'mpRtcJoin'; join.textContent = 'PŘIJMOUT POZVÁNKU';
  join.onclick = () => { NET.name = $('mpName').value.trim() || NET.name; inviteDialog(false); };
  $('mpList').before(join);
  const invite = document.createElement('button');
  invite.className = 'btn small hidden'; invite.id = 'lobInvite'; invite.textContent = 'POZVAT HRÁČE';
  invite.onclick = () => inviteDialog(true);
  $('lobPlayers').after(invite);
  new MutationObserver(() => invite.classList.toggle('hidden', !(isHost() && WEBNET.relay)))
    .observe($('mpLobby'), { attributes: true, childList: true, subtree: true, attributeFilter: ['class'] });
}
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
  const n = NAV.n;
  if (!b.field || b.field.length !== n * n) b.field = new Int32Array(n * n);
  const d = b.field; d.fill(-1);
  const g = freeCellNear(goalCell); if (g < 0) return;
  const q = NAV.queue; let h = 0, t = 0; q[t++] = g; d[g] = 0;
  while (h < t) {
    const c = q[h++];
    for (let k = 0; k < 9; k++) { const id = navNext(c, k); if (id < 0 || d[id] >= 0) continue; d[id] = d[c] + 1; q[t++] = id; }
  }
  b.gcell = goalCell;
}
const _bDir = new V3(), _bEye = new V3(), _bT = new V3(), _bE = new V3();
function botMoveDir(b, pos, out) {
  const d = b.field; out.set(0, 0, 0);
  if (!d) return false;
  const c = navCell(pos.x, pos.z, pos.y); if (c < 0) return false;
  let best = -1, bd = d[c] >= 0 ? d[c] : 1e9;
  for (let k = 0; k < 9; k++) { const id = navNext(c, k); if (id >= 0 && d[id] >= 0 && d[id] < bd) { bd = d[id]; best = id; } }
  return best >= 0 && !!navAim(c, best, pos.x, pos.z, out);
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
    if (goal) { b.goal = b.goal || new V3(); b.goal.set(goal.x, goal.y, goal.z); }
    if (b.goal) { const gc = navCell(b.goal.x, b.goal.z, b.goal.y); if (b.fieldT <= 0 || !b.field || Math.abs(gc - b.gcell) > 2 * NAV.n + 2) { botField(b, gc); b.fieldT = 1.5 + R(); } }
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
  collide(pl.pos, NAV.up ? 0.3 : 0.42, pl.pos.y);
  const gy = groundAt(pl.pos.x, pl.pos.z, pl.pos.y + (NAV.up ? 0.06 : 0.5));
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
