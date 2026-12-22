const assert=require('node:assert/strict'), THREE=require('../game/lib/three.module.min.js'), V3=THREE.Vector3;
const camera=new THREE.PerspectiveCamera(),settings={music:true,volume:.7},R=Math.random,rand=(a,b)=>a+R()*(b-a),clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),relAngle=(x,z)=>Math.atan2(-x,-z),HIGH=()=>hi;
let hi=true,ctx,starts=0;
class Param{
 constructor(){this.value=0}
 setValueAtTime(v,t){assert(Number.isFinite(v+t));this.value=v}
 setTargetAtTime(v,t,d){assert(d>0);this.setValueAtTime(v,t)}
 exponentialRampToValueAtTime(v,t){assert(v>0);this.setValueAtTime(v,t)}
}
class Node{
 constructor(type){this.type=type;this.links=[];this.incoming=0;for(let p of 'positionX positionY positionZ upX upY upZ forwardX forwardY forwardZ frequency gain Q delayTime threshold ratio pan playbackRate'.split(' '))this[p]=new Param()}
 connect(dest){assert(dest);this.links.push(dest);dest.incoming++}
 start(t=0){starts++;this.startTime=t}
 stop(t=ctx.currentTime){assert(t>=this.startTime)}
}
class Context{
 constructor(){ctx=this;this.sampleRate=44100;this.nodes=[];this.currentTime=0;this.destination=new Node('destination');this.listener=new Node('listener')}
 createBuffer(ch,n,sr){return {getChannelData:()=>new Float32Array(n),duration:n/sr}}
}
for(const type of 'Panner StereoPanner BufferSource Delay Gain DynamicsCompressor Oscillator BiquadFilter Convolver'.split(' ')) Context.prototype['create'+type]=function(){let a=new Node(type);a.kind=type;this.nodes.push(a);return a};
const window={AudioContext:Context};
eval(require('fs').readFileSync('game/radio-cs.js','utf8'));
eval(require('fs').readFileSync('game/weapon-samples.js','utf8'));
const src=require('fs').readFileSync('game/game.js','utf8'),start=src.indexOf('const SFX =');
const SFX=eval(src.slice(start,src.indexOf('\n})();',start)+6)+';SFX');
SFX.setEnv('base');assert.equal(SFX.spatial(new V3()),0);SFX.init();
function directSources(play) {
 const before=ctx.nodes.length;
 play();
 return ctx.nodes.slice(before).filter(n=>n.kind==='BufferSource' && !n.loop);
}
const shots = Array.from({length:4},()=>directSources(()=>SFX.shot('rifle')));
assert(shots.every(s=>s.length===1 && s[0].buffer.duration<.09));
assert.equal(new Set(shots.map(s=>s[0].buffer)).size,3);
assert.equal(shots[0][0].buffer,shots[3][0].buffer);
assert(directSources(()=>SFX.shot('shotgun'))[0].buffer.duration>1.6);
const frag = directSources(()=>SFX.explosion(1,0,true));
assert(frag.length===1 && frag[0].buffer.duration>2.2);
assert(directSources(()=>SFX.explosion())[0].buffer!==frag[0].buffer);
const delays=ctx.nodes.filter(n=>n.kind==='Delay');
assert.equal(delays.length,3);assert.equal(delays[0].delayTime.value,.55);
for(const [id,d,first] of [['park',.42,.075],['desert',.16,.036],['base',.55,.115]]){
 SFX.setEnv(id);assert.equal(delays[0].delayTime.value,d);assert.equal(delays[1].delayTime.value,first);assert.equal(delays[2].delayTime.value,first*1.37);
 ctx.currentTime+=60;let before=starts;SFX.updateMusic(.3);assert(starts-before<14);
 for(hi of [true,false]){
 const source=SFX.spatial(new V3(2,1,-2));assert.equal(source.panningModel,hi?'HRTF':'equalpower');
 for(const k of ['rifle','pistol','plasma','rocket','shotgun'])SFX.shot(k,.75,source);
 SFX.alienShot(.75,source,true);SFX.explosion(.8,source);SFX.plasmaImpact(.5,source);SFX.step(.25);
 assert(source.incoming>=20);
 const a=SFX.spatial(new V3(30,0,0)),b=SFX.spatial(new V3(100,0,0));assert(a.frequency.value>b.frequency.value);
 assert.equal(a.links[0].positionX.value,30);
 }
 console.log(id,'OK')
}
let blocked=false;
const pointInSolid=()=>blocked,stepSurface=()=> 'concrete';
for(const surface of ['grass','sand','metal','concrete','wood']){
 const before=starts;
 SFX.step(.3,surface);SFX.land(surface);
 assert(starts-before>=7);
}
let n=starts;
SFX.nearbyStep(new V3(40,0,0));assert.equal(starts,n);
blocked=true;
SFX.nearbyStep(new V3(2,0,0));assert.equal(starts,n+4);
assert(ctx.nodes.some(node=>node.kind==='BiquadFilter'&&node.frequency.value===780));
blocked=false;
for(let i=0;i<10;i++) SFX.nearbyStep(new V3(2,0,0));
assert.equal(starts,n+20);
ctx.currentTime+=.2;
SFX.nearbyStep(new V3(20,0,0),true);assert.equal(starts,n+24);
camera.position.set(1,2,3);camera.rotation.y=Math.PI/2;SFX.updateMusic(.1);
assert.equal(ctx.listener.positionZ.value,3);assert(Math.abs(ctx.listener.forwardX.value+1)<.00001);
ctx.createPanner=null;assert.equal(SFX.spatial(new V3(4,0,0)),.8);
ctx.createStereoPanner=null;SFX.shot('pistol',.75,SFX.spatial(new V3(4,0,0)));
assert(ctx.nodes.some(n=>n.kind==='BufferSource' && n.loop===true));
assert(ctx.nodes.some(n=>n.kind==='BufferSource' && !n.loop));
assert.equal(SFX.radio('locknload'),true);
assert.equal(SFX.radio('ct_imhit'),false);
ctx.currentTime+=.02;
assert.equal(SFX.radio('ct_fireinhole',4),true);
SFX.setVoice(0);
ctx.currentTime+=12;
assert.equal(SFX.radio('clear'),false);
console.log('listener, stereo, mono, noise, scheduling OK');
