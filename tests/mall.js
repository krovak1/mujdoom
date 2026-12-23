window.mallTest=()=>{
  loadMap('mall');resetGame();G.state='playing';
  if(MAP.id!=='mall') throw Error('Map');
  const seen=reachableCells();
  const slots=computeSpawns();
  if(slots.t0.length!==8 || slots.t1.length!==8 || slots.dm.length!==16)throw Error("Spawn count");
  for(const [x,z] of slots.all)if(!seen[navCell(x,z)] || !spotFree(x,z,1.2))throw Error("Blocked spawn");
  for(const s of [-1,1]) for(const t of [-1,1]){
    for(const [x,z] of [[18,10],[31,6],[31,30],[7,13],[25,19],[26.5,19.5]]){
      if(!seen[navCell(s*x,t*z)]) throw Error('Navigation '+[x,z]);
    }
    const b={pos:new V3(18*s,0,26*t),vel:new V3(0,0,-6*t),onGround:true};
    for(let i=0;i<160;i++)movePlayerBody(b,1/60);
    if(Math.abs(b.pos.y-4)>.01 || Math.abs(b.pos.z-10*t)>.01)throw Error('Ramp ascent');
    b.vel.z*=-1;
    for(let i=0;i<160;i++)movePlayerBody(b,1/60);
    if(Math.abs(b.pos.y)>.01 || Math.abs(b.pos.z-26*t)>.01)throw Error('Ramp descent');
  }
};
