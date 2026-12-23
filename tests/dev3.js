window.devTest=async()=>{
  function check(condition,label){if(!condition)throw Error(label)}
  check($('rootMenu').children.length===4,'menu');
  $('single').click();$('soloMode').click();
  check(settings.solo==='rush'&&$('soloMenu').offsetWidth,'solo');
  menuPage('rootMenu');$('preferences').click();check($('optionsMenu').offsetWidth,'options');
  menuPage('rootMenu');$('btnMP').click();check($('mp').offsetWidth,'mp');$('mpBack').click();
  if(IS_TOUCH)check(!HIGH(),'touch quality');
  const counts={};
  for(const id of ['desert','base','park','mall']){
    loadMap(id);counts[id]=barrels.length;
    await skyRequest;
    check(skyMat.uniforms.photoMode.value===skies[id][1]&&skyMat.uniforms.panorama.value.image.width===(HIGH()?2048:1024),'sky '+id);
    if(id!=='mall')check(world.getObjectByName('mountain-range')?.geometry.index.count>10000,'ridge '+id);
    if(IS_TOUCH&&id==='park'){
      camera.position.set(0,1.65,0);updateWorld(.35,0);
      await localProp('wooden_crate_01');await new Promise(r=>setTimeout(r,20));
      updateWorld(.35,.35);
      const n=solidMeshes.filter(o=>o.getObjectByName('polyDetail')?.visible).length;
      check(n>0&&n<=2,'mobile crate count '+n);
    }
    check(barrels.length,'no barrels '+id);
  }
  resetGame();G.state='playing';check(W[4].unlocked,'rush');
  crate(0,26);P.pos.set(0,0,28);P.yaw=0;
  keys.Space=keys.KeyW=true;
  for(let i=0;i<48;i++){if(i===27)keys.KeyW=false;updatePlayer(1/60)}
  keys.Space=false;
  check(P.onGround&&Math.abs(P.pos.y-1.12)<.02,'jump '+P.pos.toArray());
  P.pos.set(0,0,29);P.vel.set(0,0,0);P.yaw=0;updateCamera();
  const e= createEnemy('grey',0,27)||enemies.at(-1);
  spawnProjectile({kind:'grenade',owner:'player',pos:new V3(0,.35,27),vel:new V3(),fuse:.02,splash:230,splashR:7.5});
  updateProjectiles(.04);check(e.dead&&P.hp<100&&P.vel.y>0,'grenade '+[e.hp,P.hp,P.vel.y]);
  barrel(0,15,true);barrel(2,15,true);igniteFuel(barrels.length-1);
  check(barrels.at(-2).spent&&!colliders.includes(barrels.at(-2).collider),'fuel');
  const target=createEnemy('grey',0,27.5);
  camera.position.set(0,1.65,29);camera.lookAt(0,1,27.5);scene.updateMatrixWorld(true);
  switchWeapon(5);P.switchT=0;tryFire();updateViewmodel(.016);
  check(P.meleeT>0&&W[5].g.visible,'knife');
  await new Promise(resolve=>setTimeout(resolve,160));
  check(target.dead,'knife damage '+target.hp);
  window.frameGame(performance.now());
  damagePlayer(500,new V3(1,1,25));check(killcam,'camera');playKillcam(.05);stopKillcam();
  if(!IS_TOUCH)await Promise.all(['wooden_crate_01','wooden_barrels_01','wooden_hammer_01'].map(localProp));
  await Promise.all(propCache.values());check(M.crate.userData.scan,'surface');
  const mats=[BM.rock,M.rock,ridgeMaterials.desert,M.ground,DM.sand,DM.plaster,BM.ground,runwayMat,mallMaterials.get('porcelain')];
  await Promise.all(mats.map(m=>m.userData.scan.baseRequest));
  check(mats.every(m=>m.map===m.userData.scan.base&&m.map.image.width===512),'real surfaces');
  const toggle=document.querySelector('.realistic');toggle.click();
  check(!skyMat.uniforms.photoMode.value,'simple sky');
  check(mats.every(m=>m.map===m.userData.scan.original),'light surfaces');
  toggle.click();check(mats.every(m=>m.map===m.userData.scan.base),'restore surfaces');
  await skyRequest;check(skyMat.uniforms.photoMode.value===4,"restore sky");
  return [IS_TOUCH,counts,renderer.getPixelRatio()];
};

window.hudPreview=()=>{
  resetGame();G.state='playing';showOverlay(null);$('hud').classList.remove('hidden');
  P.hp=83;P.armor=58;G.score=1250;G.kills=12;G.wave=3;G.interT=0;
  G.list=Array(9).fill('grey');G.spawnT=8;
  centerT=0;$('centerMsg').style.opacity=0;
  updateCamera();updateHUD();drawMinimap();
  window.frameGame(performance.now());
  if(!$('slots').querySelector('[data-i="1"].on')||$('magFill').style.width!=='100%')throw Error('weapon HUD');
  if(IS_TOUCH&&document.querySelector('[data-b="fire"] svg').getBoundingClientRect().width<20)throw Error('touch fire icon');
  const rect=id=>$(id).getBoundingClientRect();
  const ids=['topLeft','waveBox','minimap','vitals','ammoBox'];
  for(const id of ids){
    const a=rect(id);
    if(!a.width||a.left<0||a.right>innerWidth||a.bottom>innerHeight)throw Error('HUD bounds '+id);
    for(const other of ids){
      if(id===other)continue;
      const b=rect(other);
      if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)throw Error('HUD overlap '+id+other);
    }
  }
  if($('armorText').textContent!=='58'||$('hpText').textContent!=='83 / 100')throw Error('vitals');
};
