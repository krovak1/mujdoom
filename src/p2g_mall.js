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
