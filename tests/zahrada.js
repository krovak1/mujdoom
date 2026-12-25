// Kontrola mapy DŮM NA LOUCE: schody, navigace do patra, výsadky a body pro multiplayer.
window.zahradaTest=()=>{
  loadMap('zahrada');resetGame();G.state='playing';
  if(MAP.id!=='zahrada')throw Error('Map');
  scene.updateMatrixWorld(true);
  const fail=[], check=(ok,text)=>{if(!ok)fail.push(text)};
  // hráč vyjde z příjezdu dveřmi po schodech do ložnice a zpátky ven na balkon
  const b={pos:new V3(-1.5,0,16),vel:new V3(),onGround:true};
  b.pos.y=groundAt(b.pos.x,b.pos.z,1);
  const walk=(x,z,y,name)=>{
    for(let i=0;i<900&&Math.hypot(x-b.pos.x,z-b.pos.z)>.12;i++){
      const dx=x-b.pos.x,dz=z-b.pos.z,l=Math.hypot(dx,dz);
      b.vel.set(dx/l*2.6,b.onGround?0:b.vel.y-22/60,dz/l*2.6);
      const {g}=movePlayerBody(b,1/60);
      if(b.pos.y<=g+.001){b.pos.y=g;b.onGround=true;b.vel.y=0}else b.onGround=false;
    }
    check(Math.hypot(x-b.pos.x,z-b.pos.z)<.13&&Math.abs(b.pos.y-y)<.4,name+' '+b.pos.toArray().map(v=>v.toFixed(2)));
  };
  walk(-1.5,13.3,0,'vchod');walk(-2.6,13.4,0,'předsíň');walk(-3.4,13.5,.17,'schody 1');walk(-4.06,13.4,.6,'schody 2');
  walk(-4.05,12,1.2,'schody 3');walk(-4.05,10.95,2.05,'schody 4');walk(-2.3,10.9,2.85,'chodba');
  walk(-1.65,10.4,2.85,'dveře ložnice');walk(-2.1,9.3,2.85,'ložnice');walk(-1.6,10.35,2.85,'chodba 2');walk(-.7,9.95,2.85,'dveře pokoje');
  walk(0,9.3,2.85,'pokoj');walk(1.2,8.95,2.85,'pokoj 2');walk(2.8,8.95,2.82,'balkon');
  // navigace: všechny stavby i patro jsou dosažitelné ze startu
  const seen=reachableCells();
  for(const [x,z,y,name] of [[-1,10,0,'obývák'],[-1.5,13.3,0,'předsíň'],[-2.1,9.3,2.85,'ložnice'],[1,9,2.85,'pokoj'],[1,12.5,2.85,'druhý pokoj'],[-2.4,12.6,2.85,'koupelna'],[-6.3,-8.4,0,'chata'],[17,-2.4,0,'výběh'],[-4,-26,0,'sad'],[32,0,0,'pole']]){
    const c=freeCellNear(navCell(x,z,y));check(c>=0&&seen[c],'nedostupné: '+name);
  }
  // Šedivec i Lovec dojdou za hráčem do ložnice, ze zahrady i z přízemí
  P.pos.set(-2.1,2.85,8.6);
  for(const [type,x,z] of [['grey',-3,20],['hunter',4,-6],['grey',0,9]]){
    enemies.length=0;NAV.pkey='';
    const e=createEnemy(type,x,z);e.spawnT=0;e.T={...e.T,prefer:undefined,bolt:undefined};e.prefer=0;
    let t=0;const hp=P.hp;
    for(;t<60*45;t++){P.hp=100;P.dead=false;G.state='playing';G.time+=1/60;updateEnemies(1/60);if(e.g.position.distanceTo(P.pos)<2.2)break}
    check(e.g.position.distanceTo(P.pos)<2.3,type+' nedošel: '+e.g.position.toArray().map(v=>v.toFixed(2))+' '+(t/60).toFixed(0)+' s');
    scene.remove(e.g);
  }
  enemies.length=0;
  // výsadky a multiplayer
  P.pos.set(-3.6,H(-3.6,23),23);
  for(let i=0;i<200;i++){const [x,z]=findSpawnSpot();check(groundAt(x,z,999)<=H(x,z)+.31&&spotFree(x,z,1.5)&&seen[navCell(x,z)],'výsadek '+[x,z])}
  const S=computeSpawns();check(S.t0.length===8&&S.t1.length===8&&S.dm.length===16,'body '+[S.t0.length,S.t1.length,S.dm.length]);
  if(fail.length)throw Error([...new Set(fail)].slice(0,12).join('\n'));
  return 'zahrada OK';
};
