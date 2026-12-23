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
    check(barrels.length,'no barrels '+id);
  }
  resetGame();G.state='playing';check(W[4].unlocked,'rush');
  P.pos.set(0,0,29);P.yaw=0;updateCamera();
  const e= createEnemy('grey',0,27)||enemies.at(-1);
  spawnProjectile({kind:'grenade',owner:'player',pos:new V3(0,.35,27),vel:new V3(),fuse:.02,splash:230,splashR:7.5});
  updateProjectiles(.04);check(e.dead&&P.hp<100&&P.vel.y>0,'grenade '+[e.hp,P.hp,P.vel.y]);
  barrel(0,15,true);barrel(2,15,true);igniteFuel(barrels.length-1);
  check(barrels.at(-2).spent&&!colliders.includes(barrels.at(-2).collider),'fuel');
  switchWeapon(5);P.switchT=0;tryFire();updateViewmodel(.016);
  check(P.meleeT>0&&W[5].g.visible,'knife');
  window.frameGame(performance.now());
  damagePlayer(500,new V3(1,1,25));check(killcam,'camera');playKillcam(.05);stopKillcam();
  await Promise.all(propCache.values());check(M.crate.userData.scan,'surface');
  return [IS_TOUCH,counts,renderer.getPixelRatio()];
};
