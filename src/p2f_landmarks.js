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
