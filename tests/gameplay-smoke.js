// Appended to the game module by the Chromium preview job only.
window.checkGameplay = async () => {
  const hz = 44100;
  const audio = new OfflineAudioContext(2, 8*hz, hz);
  window.AudioContext = function () { return audio; };
  settings.quality = 'medium';
  SFX.init();
  camera.position.set(0,H(0,0)+1.65,0);
  camera.rotation.set(0,0,0);
  settings.music = false;
  SFX.updateMusic(0);
  const cues = [
    [0.2,()=>SFX.step(.4,'grass')], [0.65,()=>SFX.step(.4,'grass')],
    [1.1,()=>SFX.step(.4,'sand')], [1.55,()=>SFX.step(.4,'sand')],
    [2,()=>SFX.step(.4,'wood')], [2.45,()=>SFX.step(.4,'wood')],
    [2.9,()=>SFX.step(.4,'metal')], [3.35,()=>SFX.step(.4,'metal')],
    [3.8,()=>SFX.step(.4,'concrete')], [4.25,()=>SFX.step(.4,'concrete')],
    ...[-4,-2,0,2,4].map((x,i)=>[4.9+i*.48,()=>SFX.nearbyStep(new V3(x,H(x,-2),-2),true)])
  ];
  for (const [t,play] of cues) audio.suspend(t).then(()=>{ play(); return audio.resume(); });
  const result = await audio.startRendering();
  const channels = [result.getChannelData(0),result.getChannelData(1)];
  const energy = (i,t) => channels[i].slice(t*hz,(t+.15)*hz).reduce((a,v)=>a+v*v,0);
  for (const [t] of cues) {
    if (!(energy(0,t)+energy(1,t)>0.1)) throw Error('Missing footstep at '+t);
  }
  if (!(energy(0,4.9)>energy(1,4.9) && energy(1,6.82)>energy(0,6.82))) throw Error('Wrong stereo direction');
  loadMap('base');
  for (const fps of [20,60,144]) {
    for (const z of [-44,0,44]) {
      const body = {pos:new V3(-38,H(-38,z),z),vel:new V3(-8.6,0,0),onGround:true};
      for (let i=0;i<fps;i++) {
        body.vel.y=-22/fps;
        const {g}=movePlayerBody(body,1/fps);
        body.pos.y=Math.max(g,body.pos.y);
      }
      if (body.pos.x>-46 || body.pos.y<4.5) throw Error('Walkway blocked at '+z+' / '+fps);
    }
  }
  return channels.map(ch=>Array.from(ch,v=>Math.round(clamp(v,-1,1)*32767)));
};
