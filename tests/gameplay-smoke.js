// Appended to the game module by the Chromium preview job only.
window.checkGameplay = async () => {
  const hz = 44100;
  const audio = new OfflineAudioContext(2, 18*hz, hz);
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
  const demo = [
    [8.1,()=>SFX.radio('locknload')], [9.5,()=>SFX.shot('pistol')],
    [10.45,()=>SFX.shot('rifle')], [10.53333,()=>SFX.shot('rifle')], [10.61667,()=>SFX.shot('rifle')],
    [11.65,()=>SFX.shot('shotgun')], [12.1,()=>SFX.pump()],
    [13.2,()=>SFX.throwG()], [14.32,()=>SFX.clink(new V3(2,1,-4),9)],
    [14.67,()=>SFX.clink(new V3(2,1,-5),4)],
    [15.2,()=>SFX.explosion(1,SFX.spatial(new V3(2,1,-5)),true)],
    [16.7,()=>SFX.radio('clear',3)]
  ];
  if (!window.MUJ_WEAPONS?.grenade || !window.MUJ_WEAPONS.shotgun || window.MUJ_WEAPONS.rifle.length!==4) throw Error('Missing recordings');
  if (!window.MUJ_RADIO?.ct_fireinhole) throw Error('Missing radio');
  for (const [t,play] of [...cues,...demo]) audio.suspend(t).then(()=>{ try { play(); } finally { audio.resume(); } });
  const result = await audio.startRendering();
  const channels = [result.getChannelData(0),result.getChannelData(1)];
  const energy = (i,t) => channels[i].slice(t*hz,(t+.15)*hz).reduce((a,v)=>a+v*v,0);
  for (const [t] of cues) {
    if (!(energy(0,t)+energy(1,t)>0.1)) throw Error('Missing footstep at '+t);
  }
  if (!(energy(0,4.9)>energy(1,4.9) && energy(1,6.82)>energy(0,6.82))) throw Error('Wrong stereo direction');
  for (const t of [8.45,9.5,10.45,11.65,13.58,15.2,17.1]) {
    if (!(energy(0,t)+energy(1,t)>0.1)) throw Error('Missing demo sound at '+t);
  }
  const routes = {
    base: [[-38,0,-8.6,0,4.5],[-38,-44,-8.6,0,4.5],[-38,44,-8.6,0,4.5],
      [-50,-57,0,-9,5],[50,57,0,9,5],[-7,50,0,6,-1],[7,-50,0,-6,-1]],
    desert: [[-32.8,-14.5,0,-12.5,8.7],[5.3,-52.3,0,-8.7,5.3]]
  };
  for (const [id,paths] of Object.entries(routes)) {
    loadMap(id);
    for (const fps of [20,60,144]) for (const [x,z,vx,vz,minY] of paths) {
      const body = {pos:new V3(x,H(x,z),z),vel:new V3(),onGround:true};
      const walk = (dx,dz) => {
        for (let i=0;i<fps;i++) {
          body.vel.set(dx,-22/fps,dz);
          const {g}=movePlayerBody(body,1/fps);
          body.pos.y=Math.max(g,body.pos.y);
        }
      };
      walk(vx,vz);
      if (id==='desert') walk(2,0);
      if (Math.abs(body.pos.x-x-vx-(id==='desert'?2:0))>0.1 ||
          Math.abs(body.pos.z-z-vz)>0.1 || body.pos.y<minY) {
        throw Error('Route blocked at '+[id,x,z,fps,body.pos.toArray()]);
      }
    }
  }
  return channels.map(ch=>Array.from(ch,v=>Math.round(clamp(v,-1,1)*32767)));
};

window.checkRoster = () => {
  if(!CHAR.ready) throw Error('Character rigs not ready');
  for(const id of Object.keys(AVATARS)){
    const rig=buildSoldier(1,suitColors[id],null,id);
    rig.mixer.update(0);
    const bones=['UpperArmL','UpperArmR','LowerArmL','LowerArmR'].map(n=>rig.g.getObjectByName(n));
    const grip=bones.map(b=>b.quaternion.clone());
    for(const action of ['Idle_Shoot','Walk_Shoot','Run_Shoot','Jump_Idle']){
      rig.play(action);
      for(let i=0;i<120;i++){
        rig.mixer.update(1/60);
        if(bones.some((b,j)=>b.quaternion.angleTo(grip[j])>0.005)) throw Error(id+' arm drift '+action);
      }
    }
    rig.mats.forEach(m=>m.dispose());
  }
  NET.mode='host';NET.id=0;NET.gm='tdm';NET.inMatch=false;
  NET.players.set(0,mkPlayer(0,'Test'));
  NET.players.set(1,mkPlayer(1,'Luna'));
  showLobby();
  document.querySelector('[data-avatar="Alien"]').click();
  onFromClient(1,{t:'avatar',id:'Hazmat'});
  const wire=JSON.parse(JSON.stringify(playerList()));
  if(wire[0][8]!=='Alien' || wire[1][8]!=='Hazmat') throw Error('Lobby mismatch');
  NET.mode='client';NET.id=1;NET.inMatch=true;
  syncPlayerList(wire);
  const alien=NET.players.get(0).model;
  const soldier=buildSoldier(0,PCOL[0],null,'Soldier');
  if(alien.meshes.length!==soldier.meshes.length || alien.meshes[0].children.length<5) throw Error('Alien mismatch');
  for(const rig of [alien,soldier]) {
    rig.setGun(2);rig.play('Run_Shoot');rig.mixer.update(.25);rig.g.updateMatrixWorld(true);
  }
  alien.meshes.forEach((m,i)=>{
    if(!m.matrixWorld.equals(soldier.meshes[i].matrixWorld)) throw Error('Hitbox mismatch');
  });
  NET.mode='host';NET.id=0;
  onFromClient(1,{t:'avatar',id:'Enemy'});
  if(NET.players.get(1).avatar!=='Hazmat') throw Error('Mid-round change');
};
