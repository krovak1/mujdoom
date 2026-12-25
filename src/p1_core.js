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
const VERSION = '3.0.0';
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
