
/* =====================================================================
   SVĚT — noční park pod mateřskou lodí
   ===================================================================== */
const grassTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#c8d4b4'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 6000; i++) {
    const v = (130 + R() * 110) | 0;
    g.fillStyle = `rgba(${v - 50},${v},${v - 70},${R() * 0.55})`;
    g.fillRect(R() * s, R() * s, 1 + R() * 2, 2 + R() * 5);
  }
}, 110);
const concreteTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#8f8d88'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = (100 + R() * 90) | 0; g.fillStyle = `rgba(${v},${v},${v - 6},.35)`; g.fillRect(R() * s, R() * s, 2, 2); }
  for (let i = 0; i < 16; i++) {
    const x = R() * s, y = R() * s, r = 10 + R() * 45;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(30,28,25,.35)'); gr.addColorStop(1, 'rgba(30,28,25,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  g.strokeStyle = 'rgba(30,30,30,.6)'; g.lineWidth = 1;
  for (let i = 0; i < 7; i++) { let x = R() * s, y = R() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += R() * 20 - 10; y += R() * 20 - 4; g.lineTo(x, y); } g.stroke(); }
  // graffiti
  g.font = 'bold 34px Arial'; g.fillStyle = 'rgba(80,255,120,.35)'; g.save(); g.translate(s * 0.15, s * 0.7); g.rotate(-0.1); g.fillText('ONI JSOU TU', 0, 0); g.restore();
});
const crateTex = canvasTex(256, (g, s) => {
  for (let y = 0; y < s; y += 32) {
    g.fillStyle = `hsl(32,${34 + R() * 10}%,${28 + R() * 9}%)`; g.fillRect(0, y, s, 32);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, s, 2);
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(40,25,10,${R() * 0.25})`; g.fillRect(0, y + 3 + R() * 28, s, 1); }
  }
  g.strokeStyle = '#4a321c'; g.lineWidth = 20; g.strokeRect(10, 10, s - 20, s - 20);
  g.lineWidth = 18; g.beginPath(); g.moveTo(20, 20); g.lineTo(s - 20, s - 20); g.stroke();
  g.fillStyle = 'rgba(20,20,20,.7)'; g.font = 'bold 26px Courier New'; g.fillText('ARMÁDA ČR', 60, 130);
});
const barkTex = canvasTex(128, (g, s) => {
  g.fillStyle = '#3e2f22'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 20 : 100},${R() < 0.5 ? 14 : 85},${R() < 0.5 ? 8 : 65},.35)`; g.fillRect(R() * s, 0, 1 + R() * 4, s); }
}, 2, 3);
const sandTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#5f5640'; g.fillRect(0, 0, s, s);
  for (let row = 0; row < 4; row++) for (let col = -1; col < 4; col++) {
    const x = col * 72 + (row % 2) * 36, y = row * 64;
    g.fillStyle = `hsl(42,${20 + R() * 10}%,${40 + R() * 10}%)`;
    g.beginPath(); g.roundRect(x + 2, y + 3, 68, 58, 22); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.stroke();
  }
});
const burntTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#2b2622'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) {
    const x = R() * s, y = R() * s, r = 8 + R() * 40;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, R() < 0.5 ? 'rgba(120,60,25,.5)' : 'rgba(10,8,6,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 0 : 140},${R() < 0.5 ? 0 : 80},0,.15)`; g.fillRect(R() * s, R() * s, 2, 2); }
});
const hullTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#3a3a4a'; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2;
  for (let i = 0; i < s; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i + 16); g.lineTo(s, i + 16); g.stroke(); }
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.06})`; g.fillRect(R() * s, R() * s, 2, 2); }
}, 4, 1);
function labelTex(bg, fg, draw) {
  return canvasTex(128, (g, s) => { g.fillStyle = bg; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 6; g.strokeRect(3, 3, s - 6, s - 6); g.fillStyle = fg; draw(g, s); });
}
const healthTex = labelTex('#e8e8e8', '#d01818', (g, s) => { g.fillRect(s * 0.4, s * 0.18, s * 0.2, s * 0.64); g.fillRect(s * 0.18, s * 0.4, s * 0.64, s * 0.2); });
const ammoTex = labelTex('#4a5233', '#f0c419', (g, s) => { g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.fillText('AMMO', s / 2, s / 2 + 12); g.fillRect(10, 18, s - 20, 8); g.fillRect(10, s - 26, s - 20, 8); });
const armorTex = labelTex('#2a4f8a', '#cfe2ff', (g, s) => { g.beginPath(); g.moveTo(s / 2, 18); g.lineTo(s - 26, 34); g.lineTo(s - 34, 84); g.lineTo(s / 2, s - 14); g.lineTo(34, 84); g.lineTo(26, 34); g.closePath(); g.fill(); });
const grenTex = labelTex('#3d4a2a', '#e8e0b0', (g, s) => { g.beginPath(); g.arc(s / 2, s / 2 + 8, 30, 0, 7); g.fill(); g.fillRect(s / 2 - 10, s / 2 - 34, 20, 18); });

const M = {
  ground: new THREE.MeshStandardMaterial({ map: grassTex, vertexColors: true, roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.95 }),
  crate: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.85 }),
  bark: new THREE.MeshStandardMaterial({ map: barkTex, roughness: 1 }),
  leaf: [0x2c4f22, 0x3a5e27, 0x22441b].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })),
  pine: new THREE.MeshStandardMaterial({ color: 0x1f3a1c, roughness: 0.9, flatShading: true }),
  rock: new THREE.MeshStandardMaterial({ color: 0x75736e, roughness: 0.95, flatShading: true }),
  sand: new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.45, metalness: 0.8 }),
  burnt: new THREE.MeshStandardMaterial({ map: burntTex, roughness: 0.9, metalness: 0.3 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.95 }),
  glassDark: new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.2, metalness: 0.5 }),
  benchWood: new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.8 }),
  bulb: new THREE.MeshStandardMaterial({ color: 0xffe7b0, emissive: 0xffc870, emissiveIntensity: 3 }),
  hull: new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.35, metalness: 0.8 }),
  ufoGlow: new THREE.MeshBasicMaterial({ color: 0x3dffb0, toneMapped: false }),
  crystal: [0x2bffd5, 0x7a5cff, 0x6bff3d].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.88 })),
  scorch: new THREE.MeshBasicMaterial({ map: softTex, color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  lightPool: new THREE.MeshBasicMaterial({ map: softTex, color: 0xffb860, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
};

/* ---------------- obloha ---------------- */
const sky = new THREE.Group(); scene.add(sky);
sky.add(new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { panorama:{value:null},photoMode:{value:0},shift:{value:0},top: { value: new THREE.Color(0x03040c) }, mid: { value: new THREE.Color(0x120f2a) }, bottom: { value: new THREE.Color(0x1d1834) }, glow: { value: new THREE.Color(0x0f3b2c) }, time: { value: 0 } },
  vertexShader: 'varying vec3 vP;\nvoid main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: [
    'uniform sampler2D panorama; uniform float photoMode, shift;',
    'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 glow; uniform float time; varying vec3 vP;',
    'void main(){',
    ' float h = clamp(vP.y, 0.0, 1.0);',
    ' vec3 c = mix(bottom, mid, smoothstep(0.0, 0.18, h));',
    ' c = mix(c, top, smoothstep(0.15, 0.7, h));',
    ' float a = sin(atan(vP.z, vP.x) * 5.0 + time * 0.12) * 0.5 + 0.5;',
    ' float band = smoothstep(0.05, 0.22, h) * (1.0 - smoothstep(0.22, 0.5, h));',
    ' c += glow * band * (0.6 + 0.8 * a);',
    ' if (glow.g > 0.01) {',
    '   float az = atan(vP.z,vP.x);',
    '   float fold = sin(az*6.0+time*0.06)+0.4*sin(az*13.0-time*0.09);',
    '   float dy = h - 0.32 - 0.085*fold;',
    '   float veil = exp(-abs(dy)*12.0)*(0.75+0.15*sin(az*127.0+fold*5.0)+0.1*sin(az*59.0));',
    '   c += mix(vec3(0.02,0.42,0.33),vec3(0.22,0.06,0.5),smoothstep(0.0,0.16,dy))*veil;',
    ' }',
    ' if(photoMode>0.5){',
    '   vec3 dir=normalize(vP);',
    '   float v=asin(clamp(dir.y,0.,1.))*0.63661977;',
    '   float u=atan(dir.z,dir.x)*0.15915494+shift;',
    '   if(photoMode==1.)v=0.24+0.76*v;',
    '   vec3 photo=texture2D(panorama,vec2(u,v)).rgb;',
    '   if(photoMode==1.)photo=photo*vec3(.042,.065,.16)+c*.59;',
    '   if(photoMode==2.)photo=photo*vec3(.88,1.08,1.37);',
    '   if(photoMode==3.)photo=photo*mix(vec3(2.2,.72,.26),vec3(.65,.75,1.),smoothstep(.05,.65,h)) + c*.24;',
    '   if(photoMode==4.)photo=photo*vec3(.48,.29,.64)+c*.54;',
    '   c=mix(c,photo,smoothstep(-.02,.105,dir.y));',
    ' }',
    ' gl_FragColor = vec4(c, 1.0);',
    '#include <tonemapping_fragment>',
    '#include <colorspace_fragment>',
    '}'].join('\n'),
})));
const skyMat = sky.children[0].material;
{ // hvězdy
  const N = 2500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = R(), v = R() * 0.85 + 0.15, th = u * Math.PI * 2, ph = Math.acos(v);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * 1000; pos[i * 3 + 1] = Math.cos(ph) * 1000; pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 1000;
    const b = 0.5 + R() * 0.8; col[i * 3] = b; col[i * 3 + 1] = b; col[i * 3 + 2] = b * (0.9 + R() * 0.3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sky.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, toneMapped: false })));
}
const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false, toneMapped: false }));
moonDisc.position.copy(MOON_OFF).normalize().multiplyScalar(900); sky.add(moonDisc);
const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x8899ff, transparent: true, opacity: 0.5, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
moonGlow.scale.setScalar(260); moonGlow.position.copy(moonDisc.position); sky.add(moonGlow);

/* ---------------- talíře (mateřská loď + průzkumníci) ---------------- */
function buildSaucer(r, fogless = false) {
  const g = new THREE.Group();
  const prof = [[0, -0.18], [0.35, -0.2], [0.8, -0.1], [1.0, 0], [0.85, 0.08], [0.45, 0.16], [0.3, 0.32], [0, 0.38]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  const hullMat = M.hull.clone(); hullMat.fog = !fogless;
  const hull = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), hullMat); hull.castShadow = !fogless; g.add(hull);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x40ffc0, emissive: 0x1aff9a, emissiveIntensity: 1.2, transparent: true, opacity: 0.7, roughness: 0.1, fog: !fogless }));
  dome.position.y = r * 0.3; g.add(dome);
  const n = Math.max(12, Math.round(r * 1.2));
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(Math.max(0.12, r * 0.035), 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: !fogless }), n);
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; m4.makeTranslation(Math.cos(a) * r * 0.97, 0, Math.sin(a) * r * 0.97); lights.setMatrixAt(i, m4); lights.setColorAt(i, c.setHSL(i % 2 ? 0.42 : 0.08, 1, 0.6)); }
  g.add(lights);
  const under = new THREE.Mesh(new THREE.CircleGeometry(r * 0.3, 32), new THREE.MeshBasicMaterial({ color: 0x3dffb0, toneMapped: false, fog: !fogless }));
  under.rotation.x = Math.PI / 2; under.position.y = -r * 0.19; g.add(under);
  g.userData = { lights, n, under };
  return g;
}
const mothership = buildSaucer(80, true);
mothership.position.set(20, 165, -60);
scene.add(mothership);
const motherBeam = new THREE.Mesh(new THREE.CylinderGeometry(10, 26, 170, 32, 1, true), new THREE.MeshBasicMaterial({ map: softTex, color: 0x2aff9a, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
motherBeam.position.set(20, 80, -60); scene.add(motherBeam);

/* ---------------- terén ---------------- */
const world = new THREE.Group(); scene.add(world);
const colliders = [];
const solidMeshes = [];
const mapMarks = [];
const crystals = [];
const flickerLamps = [];
let terrain = null, staticShootables = [];
// V hratelné oblasti dělíme velké trojúhelníky. Při průchodu blízkou
// ořezovou rovinou nemá jeden vrchol ovlivnit celé popředí. H() zachovává
// výšky původní triangulace i na švech, barvy interpolujeme stejně.
function refineGround(geo,size,seg) {
  const pos=geo.attributes.position, col=geo.attributes.color;
  const cell=size/seg, parts=Math.round(cell), span=Math.ceil((BOUND+cell)/cell);
  const a=seg/2-span,b=seg/2+span, count=(b-a)*parts;
  const keep=[], positions=Array.from(pos.array), colors=Array.from(col.array);
  const uv=Array.from(geo.attributes.uv.array);
  for(let j=0;j<seg;j++)for(let i=0;i<seg;i++){
    if(i>=a && i<b && j>=a && j<b) continue;
    const start=(j*seg+i)*6;
    for(let k=0;k<6;k++) keep.push(geo.index.array[start+k]);
  }
  for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
    const x=(i/parts-span)*cell,z=(j/parts-span)*cell;
    const ix=Math.floor(i/parts), iz=Math.floor(j/parts);
    const u=i/parts-ix,v=j/parts-iz;
    const tl=(a+iz)*(seg+1)+a+ix,br=tl+seg+2;
    const p=positions.length/3;
    positions.push(x,H(x,z),z);
    uv.push(x/size+0.5,0.5-z/size);
    for(let k=0;k<3;k++){
      const c0=col.array[tl*3+k], c1=col.array[(tl+1)*3+k];
      const c2=col.array[(br-1)*3+k], c3=col.array[br*3+k];
      colors.push(u+v<=1 ? c0*(1-u-v)+c1*u+c2*v : c3*(u+v-1)+c1*(1-v)+c2*(1-u));
    }
    if(i<count && j<count) keep.push(p,p+count+1,p+1,p+count+1,p+count+2,p+1);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.deleteAttribute('normal');geo.setIndex(keep);
}
function makeTerrain(size, seg, mat, colorFn, surf = 'dirt') {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [], c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, curH(x, z)); colorFn(c, x, z); cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  if (MAP.id!=='park') refineGround(geo,size,seg);
  geo.computeVertexNormals();
  const t = new THREE.Mesh(geo, mat);
  t.receiveShadow = true; t.userData.surf = surf;
  world.add(t);
  return t;
}

function addBox(x, z, hw, hd, top, kind = 'box') { const c = { t: 'b', x, z, hw, hd, top, kind }; colliders.push(c); mapMarks.push(c); return c; }
function addCircle(x, z, r, top = 999, kind = 'tree') { const c = { t: 'c', x, z, r, top, kind }; colliders.push(c); mapMarks.push(c); return c; }
function spotFree(x, z, rad) {
  for (const c of colliders) {
    const d = c.t === 'c' ? Math.hypot(x - c.x, z - c.z) - c.r : Math.max(Math.abs(x - c.x) - c.hw, Math.abs(z - c.z) - c.hd);
    if (d < rad) return false;
  }
  return Math.abs(x) < BOUND - 3 && Math.abs(z) < BOUND - 3;
}
const freeSpot = (x, z, rad) => Math.hypot(x, z) > 16 && spotFree(x, z, rad);
function solid(m, surf) { m.castShadow = m.receiveShadow = true; m.userData.surf = surf; world.add(m); solidMeshes.push(m); return m; }
function groundDecal(x, z, r, mat, rot = 0) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, H(x, z) + 0.06, z); world.add(m); return m;
}

const crateGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
function crate(x, z, stack = 1) {
  const base = H(x, z) - 0.08;
  for (let i = 0; i < stack; i++) {
    const m = new THREE.Mesh(crateGeo, M.crate);
    m.position.set(x, base + 0.6 + i * 1.2, z); m.rotation.y = i > 0 ? sr(-0.15, 0.15) : 0;
    solid(m, 'wood');
  }
  addBox(x, z, 0.6, 0.6, base + stack * 1.2, 'crate');
}
function wall(x, z, len, horiz, h) {
  const hw = horiz ? len / 2 : 0.25, hd = horiz ? 0.25 : len / 2;
  const base = Math.min(H(x - hw, z - hd), H(x + hw, z + hd), H(x, z)) - 0.3;
  const top = H(x, z) + h;
  const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, top - base, hd * 2), M.concrete);
  m.position.set(x, (top + base) / 2, z);
  solid(m, 'concrete');
  addBox(x, z, hw, hd, top, 'wall');
}
function sandbags(x, z, len, horiz) {
  const hw = horiz ? len / 2 : 0.35, hd = horiz ? 0.35 : len / 2;
  const base = Math.min(H(x - hw, z - hd), H(x + hw, z + hd)) - 0.25;
  const top = H(x, z) + 0.95;
  const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, top - base, hd * 2), M.sand);
  m.position.set(x, (top + base) / 2, z);
  solid(m, 'dirt');
  addBox(x, z, hw, hd, top, 'sand');
}
const trunkGeo = new THREE.CylinderGeometry(0.75, 1, 1, 9); trunkGeo.translate(0, 0.5, 0);
const leafGeo = new THREE.IcosahedronGeometry(1, 1);
const coneGeo = new THREE.ConeGeometry(1, 1, 8);
function tree(x, z, collide = true) {
  const h = sr(5, 9), r = sr(0.25, 0.42), y = H(x, z) - 0.2;
  const t = new THREE.Mesh(trunkGeo, M.bark);
  t.scale.set(r, h, r); t.position.set(x, y, z); t.castShadow = true; t.receiveShadow = true; t.userData.surf = 'wood';
  world.add(t);
  if (collide) { solidMeshes.push(t); addCircle(x, z, r + 0.05); }
  if (srnd() < 0.3) {
    for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(coneGeo, M.pine); const s = 2.6 - k * 0.55; c.scale.set(s, 2.4, s); c.position.set(x, y + Math.max(h * 0.45, 3.4) + k * 1.3, z); c.castShadow = collide; world.add(c); }
  } else {
    for (let k = 0; k < 4; k++) {
      const l = new THREE.Mesh(leafGeo, M.leaf[k % 3]); const s = sr(1.8, 3.1);
      l.scale.set(s, s * sr(0.75, 1.05), s); l.position.set(x + sr(-1.2, 1.2), y + h - 0.4 + k * 0.8 + sr(0, 0.5), z + sr(-1.2, 1.2));
      l.rotation.y = sr(0, 6); l.castShadow = collide; world.add(l);
    }
  }
}
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
function rock(x, z) {
  const sx = sr(0.6, 1.7), sy = sr(0.4, 1.1), sz = sr(0.6, 1.7), y = H(x, z) - 0.2;
  const m = new THREE.Mesh(rockGeo, M.rock); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(sr(0, 3), sr(0, 6), sr(0, 3));
  solid(m, 'rock');
  addCircle(x, z, Math.max(sx, sz) * 0.8, y + sy * 0.85, 'rock');
}
function bench(x, z, rot) {
  const g = new THREE.Group(), y = H(x, z);
  const part = (w, h, d, mat, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; m.userData.surf = mat === M.metal ? 'metal' : 'wood'; g.add(m); solidMeshes.push(m); };
  part(1.8, 0.07, 0.45, M.benchWood, 0, 0.45, 0); part(1.8, 0.35, 0.05, M.benchWood, 0, 0.78, -0.22);
  for (const sx of [-0.8, 0.8]) for (const sz of [-0.18, 0.18]) part(0.05, 0.45, 0.05, M.metal, sx, 0.22, sz);
  g.position.set(x, y, z); g.rotation.y = rot; world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 0.25 : 0.9, swap ? 0.9 : 0.25, y + 0.5, 'bench');
}
function lamp(x, z) {
  const y = H(x, z), working = srnd() < 0.65;
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), M.metal); p.position.set(x, y + 2.2, z); solid(p, 'metal');
  const mat = working ? M.bulb.clone() : new THREE.MeshStandardMaterial({ color: 0x333333 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat); b.position.set(x, y + 4.5, z); world.add(b);
  if (working) {
    const pool = groundDecal(x, z, 6, M.lightPool.clone());
    if (srnd() < 0.35) flickerLamps.push({ mat, pool, t: sr(0, 10) });
  }
  addCircle(x, z, 0.15, 999, 'lamp');
}
function car(x, z, rot) {
  const g = new THREE.Group(), y = H(x, z);
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; m.userData.surf = 'metal'; g.add(m); solidMeshes.push(m); return m; };
  add(new THREE.BoxGeometry(4.2, 0.85, 1.9), M.burnt, 0, 0.72, 0);
  add(new THREE.BoxGeometry(2.2, 0.7, 1.7), M.burnt, -0.25, 1.48, 0);
  add(new THREE.BoxGeometry(2.0, 0.55, 1.72), M.glassDark, -0.25, 1.5, 0);
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14); wg.rotateX(Math.PI / 2);
  for (const sx of [-1.35, 1.35]) for (const sz of [-0.9, 0.9]) add(wg, M.tire, sx, 0.33, sz);
  g.position.set(x, y - 0.05, z); g.rotation.y = rot; g.rotation.z = sr(-0.04, 0.04); world.add(g);
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, swap ? 0.95 : 2.1, swap ? 2.1 : 0.95, y + 1.85, 'car');
  groundDecal(x, z, 3.5, M.scorch, sr(0, 6));
  if (srnd() < 0.6) fireEmitters.push({ pos: new V3(x + sr(-0.8, 0.8), y + 1.3, z + sr(-0.5, 0.5)), size: 1, t: 0 });
}
function ufoWreck(x, z) {
  const y = H(x, z);
  const s = buildSaucer(7);
  s.position.set(x, y + 0.6, z); s.rotation.set(0.35, sr(0, 6), 0.15);
  s.traverse((o) => { if (o.isMesh) { o.userData.surf = 'metal'; solidMeshes.push(o); } });
  world.add(s);
  addCircle(x, z, 7.2, y + 3, 'ufo');
  groundDecal(x, z, 11, M.scorch);
  fireEmitters.push({ pos: new V3(x + 2, y + 1.5, z + 1), size: 1.6, t: 0 }, { pos: new V3(x - 3, y + 0.8, z - 2), size: 1.2, t: 0 });
}
const crystalGeo = new THREE.OctahedronGeometry(1, 0);
function crystalCluster(x, z) {
  const y = H(x, z), mat = M.crystal[Math.floor(srnd() * 3)];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(crystalGeo, mat);
    const h = sr(0.8, 2.6);
    m.scale.set(h * 0.28, h, h * 0.28);
    m.position.set(x + sr(-0.9, 0.9), y + h * 0.6, z + sr(-0.9, 0.9));
    m.rotation.set(sr(-0.4, 0.4), sr(0, 6), sr(-0.4, 0.4));
    solid(m, 'crystal'); m.castShadow = false;
  }
  addCircle(x, z, 1.3, y + 2, 'crystal');
  crystals.push({ mat, t: sr(0, 6) });
  const pool = groundDecal(x, z, 4.5, M.lightPool.clone()); pool.material.color.copy(mat.color); pool.material.opacity = 0.3;
}
function ruin(x, z) {
  const t = srnd(), h = sr(2.4, 3.6);
  if (t < 0.4) { wall(x, z, 8, true, h); wall(x - 3.75, z + 3, 6.5, false, h * 0.85); }
  else if (t < 0.7) { wall(x - 3, z, 4, true, h); wall(x + 3.2, z, 3, true, h * 0.55); wall(x, z + 5, 9, true, h * 0.7); }
  else { wall(x, z - 3, 7, true, h); wall(x - 3.25, z + 0.75, 7, false, h); wall(x + 3.25, z + 0.75, 7, false, h * 0.5); }
}
function place(n, rad, fn) {
  for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) {
    const x = sr(-BOUND + 8, BOUND - 8), z = sr(-BOUND + 8, BOUND - 8);
    if (freeSpot(x, z, rad)) { fn(x, z); break; }
  }
}

// Centrální stanoviště. Vlastní generátor zachová rozmístění překážek.
const courtTile = canvasTex(512, (g,n) => {
  const rnd = mulberry32(194);
  g.fillStyle = '#202632'; g.fillRect(0,0,n,n);
  for (let j=0;j<4;j++) for(let i=0;i<4;i++) {
    const x=i*128,y=j*128;
    g.fillStyle='hsl(208,12%,'+(40+rnd()*14)+'%)'; g.fillRect(x+2,y+2,124,124);
    g.strokeStyle='#a7b3b6'; g.strokeRect(x+3,y+3,122,122);
    for(let k=0;k<700;k++) {
      g.fillStyle=rnd()<0.5?'#ffffff24':'#090c2033';
      g.fillRect(x+3+rnd()*120,y+3+rnd()*120,2,2);
    }
  }
}, 4);
const plazaMat = new THREE.MeshStandardMaterial({map:courtTile, roughness:0.48, metalness:0.23});
const amberStrip = new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,0.65,0.09)});
const cyanStrip = new THREE.MeshBasicMaterial({color:new THREE.Color(0.12,1.8,2.1)});
const sectorMat = new THREE.MeshBasicMaterial({map:canvasTex(512,(g,n)=>{
  g.fillStyle='#13222f';g.fillRect(0,0,n,n);g.scale(1,2);
  g.fillStyle='#ffae40';g.fillRect(0,0,18,256);
  g.fillStyle='#e6ffff';g.font='bold 144px sans-serif';g.fillText('P  01',60,164);
  g.fillStyle='#60ebea';g.font='bold 36px sans-serif';g.fillText('P A R K   /   S E V E R',62,224,410);
})});
function parkStation(){
  const floor = new THREE.PlaneGeometry(16,16,32,32).rotateX(-Math.PI/2);
  const a=floor.attributes.position;
  for(let i=0;i<a.count;i++) a.setY(i,H(a.getX(i),a.getZ(i)));
  floor.computeVertexNormals();
  // Dlažba nahrazuje celé buňky terénu. Pod ní nesmí prosvítat druhý povrch.
  const geo=terrain.geometry, pos=geo.attributes.position, indices=geo.index.array;
  const kept=[];
  for(let i=0;i<indices.length;i+=3){
    const u=indices[i],v=indices[i+1],w=indices[i+2];
    const x=(pos.getX(u)+pos.getX(v)+pos.getX(w))/3;
    const z=(pos.getZ(u)+pos.getZ(v)+pos.getZ(w))/3;
    if(Math.abs(x)>=8 || Math.abs(z)>=8) kept.push(u,v,w);
  }
  geo.setIndex(kept);
  const court=new THREE.Mesh(floor,plazaMat);
  court.receiveShadow=true; court.userData.surf='concrete';
  world.add(court); solidMeshes.push(court);
  const steel=[],lights=[],rails=[],bags=[],panels=[],rnd=mulberry32(65);
  for(const side of [-1,1]){
    for(const axis of [0,1]){
      const x=axis?side*8:0,z=axis?0:side*8;
      for(let j=0;j<3;j++)for(let i=0;i<6;i++){
        const d=(i-2.5)*0.82+(j%2?0.08:-0.08);
        bags.push({x:x+(axis?0:d),y:H(x,z)+0.13+j*0.32,z:z+(axis?d:0),
          ry:axis*Math.PI/2+rnd()*0.06,sx:0.84,sy:0.36,sz:0.73,c:rnd()<0.5?0xc0ad89:0xe5cc98});
      }
    }
    const x=side*2.15,z=8,y=H(0,z);
    for(const [w,h,d,dy] of [[0.56,4.4,0.6,2.2],[0.83,1.3,0.78,0.65],[0.78,0.32,0.78,4.35],[0.24,1.3,0.24,4.9]])
      steel.push({x,y:y+dy,z,sx:w,sy:h,sz:d});
    lights.push({x,y:y+2.78,z:z-0.31,sx:0.105,sy:2.55,sz:0.035});
    rails.push({x,y:y+5.6,z,sx:0.2,sy:0.22,sz:0.2});
    for(let i=0;i<4;i++){
      panels.push({x,y:y+0.29+i*0.22,z:z-0.4,sx:0.68,sy:0.15,sz:0.04});
      rails.push({x:x+side*0.25,y:y+0.29+i*0.22,z:z-0.43,sx:0.09,sy:0.055,sz:0.02});
    }
    panels.push({x:x+side*0.23,y:y+2.65,z:z-0.31,sx:0.09,sy:2.6,sz:0.06});
    steel.push({x:x-side*0.59,y:y+3.46,z,sx:0.22,sy:1.55,sz:0.42,tz:-side*Math.PI/4});
    const post=new THREE.Mesh(new THREE.BoxGeometry(0.56,4.4,0.6),M.metal);
    post.visible=false;post.position.set(x,y+2.2,z);solid(post,'metal');addBox(x,z,0.28,0.30,y+4.4,'post');
    for(let i=0;i<15;i++){
      const px=side*3.3,pz=i-7;
      rails.push({x:px,y:H(px,pz)+0.052,z:pz,sx:0.055,sy:0.025,sz:0.68});
    }
    const light=new THREE.PointLight(side>0?0xff9348:0x52dfff,24,10,2);
    light.position.set(x,y+2.7,z-0.8);world.add(light);
  }
  const y=H(0,8);
  steel.push({x:0,y:y+4.1,z:8,sx:4.25,sy:0.5,sz:0.5});
  lights.push({x:0,y:y+3.86,z:7.73,sx:3.6,sy:0.045,sz:0.055});
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.16,1.08),sectorMat);
  sign.rotation.y=Math.PI;sign.position.set(0,y+4.51,7.65);world.add(sign);
  scatter(new THREE.BoxGeometry(),plazaMat,panels);
  scatter(new RoundedBoxGeometry(1,1,1,1,0.055),M.metal,steel,{shadow:true});
  scatter(new THREE.BoxGeometry(),cyanStrip,lights);
  scatter(new THREE.BoxGeometry(),amberStrip,rails);
  scatter(new RoundedBoxGeometry(1,1,1,2,0.24),M.sand,bags,{shadow:true});
}

function genPark() {
  const cA = new THREE.Color(0x52683c), cB = new THREE.Color(0x3a4e2e), cC = new THREE.Color(0x6a6046);
  terrain = makeTerrain(640, 160, M.ground, (c, x, z) => {
    c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(x * 0.06 + Math.cos(z * 0.04) * 2));
    if (Math.sin(x * 0.02 + 2) * Math.cos(z * 0.025) > 0.7) c.lerp(cC, 0.6);
    c.offsetHSL(0, 0, (R() - 0.5) * 0.04);
  });
  // základna hráče
  sandbags(0, -8, 5, true); sandbags(0, 8, 5, true); sandbags(-8, 0, 5, false); sandbags(8, 0, 5, false);
  for (const mesh of solidMeshes.slice(-4)) mesh.visible = false; // kolize zůstávají na původním místě
  crate(-5.5, -5.5); crate(5.5, 5.5, 2);
  lamp(3, -3);
  place(3, 12, ufoWreck);
  place(16, 8, ruin);
  place(14, 4, (x, z) => car(x, z, srnd() < 0.5 ? 0 : Math.PI / 2));
  place(22, 3, (x, z) => { crate(x, z, srnd() < 0.4 ? 2 : 1); if (srnd() < 0.8) crate(x + 1.22, z); if (srnd() < 0.6) crate(x, z + 1.22, srnd() < 0.3 ? 2 : 1); });
  place(20, 3, (x, z) => sandbags(x, z, sr(2.5, 4.5), srnd() < 0.5));
  place(18, 3, crystalCluster);
  place(100, 1.6, (x, z) => tree(x, z));
  place(40, 2, rock);
  place(10, 2.5, (x, z) => bench(x, z, srnd() < 0.5 ? 0 : Math.PI / 2));
  place(16, 2, lamp);
  place(25, 3, (x, z) => groundDecal(x, z, sr(1.5, 3.5), M.scorch, sr(0, 6)));
  parkStation();
  for (let i = 0; i < 90; i++) { const a = sr(0, Math.PI * 2), d = sr(BOUND + 6, 300); tree(Math.cos(a) * d, Math.sin(a) * d, false); }
}


/* ---------------- kolize ---------------- */
function collide(p, r, feetY, height = 1.75) {
  let hit = false;
  for (const c of colliders) {
    if (feetY >= c.top - (c.kind === 'stairs' ? 0.52 : 0.45001)) continue;
    if (c.bottom !== undefined && feetY + height <= c.bottom + 1e-6) continue;
    if (c.t === 'c') {
      const dx = p.x - c.x, dz = p.z - c.z, rr = c.r + r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr - 1e-9) {
        hit = true;
        const d = Math.sqrt(d2);
        p.x = c.x + (d ? dx/d : 1)*rr; p.z = c.z + (d ? dz/d : 0)*rr;
      }
    } else {
      const qx = clamp(p.x, c.x - c.hw, c.x + c.hw), qz = clamp(p.z, c.z - c.hd, c.z + c.hd);
      const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
      if (d2 < r * r - 1e-9) {
        hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = qx + dx / d * r; p.z = qz + dz / d * r; }
        else {
          const ox = c.hw - Math.abs(p.x - c.x), oz = c.hd - Math.abs(p.z - c.z);
          if (ox < oz) p.x = c.x + Math.sign(p.x - c.x || 1) * (c.hw + r); else p.z = c.z + Math.sign(p.z - c.z || 1) * (c.hd + r);
        }
      }
    }
  }
  if (Math.abs(p.x)>BOUND || Math.abs(p.z)>BOUND) hit=true;
  p.x = clamp(p.x, -BOUND, BOUND); p.z = clamp(p.z, -BOUND, BOUND);
  return hit;
}
const PLAYER_RADIUS = 0.32;
function touchesFootprint(c, x, z, r) {
  if (c.t === 'c') return (x-c.x)**2 + (z-c.z)**2 < (c.r+r)**2;
  const dx = Math.max(0, Math.abs(x-c.x)-c.hw);
  const dz = Math.max(0, Math.abs(z-c.z)-c.hd);
  return dx*dx + dz*dz < r*r;
}
function ceilingAt(p) {
  let top = Infinity;
  for (const c of colliders) {
    if (c.bottom > p.y && c.bottom < top && touchesFootprint(c, p.x, p.z, PLAYER_RADIUS-1e-6)) top = c.bottom;
  }
  return top;
}
// Krátké kroky zachovají stranu tenké zdi i při sprintu nebo odhození.
// Při kontaktu se dvěma stěnami ověřujeme i opravu z předchozího průchodu.
function movePlayerBody(body, dt) {
  const p = body.pos, v = body.vel, r = PLAYER_RADIUS;
  const count = Math.max(1, Math.ceil(Math.hypot(v.x,v.z)*dt / 0.14));
  const dx = v.x*dt/count, dz = v.z*dt/count;
  const startX = p.x, startZ = p.z;
  const height = body.crouch ? 1.18 : 1.75;
  let floor = p.y;
  for (let i=0; i<count; i++) {
    const x = p.x, z = p.z;
    p.x += dx; p.z += dz;
    let clear = false;
    for (let k=0; k<6; k++) {
      if (!collide(p,r,p.y,height)) { clear = true; break; }
    }
    if (!clear) { p.x=x; p.z=z; }
    floor = groundAt(p.x,p.z,p.y,r);
    if (body.onGround && v.y <= 0 && Math.abs(floor-p.y) <= 0.52) {
      if (floor + height > ceilingAt(p) + 1e-6) {
        p.x=x; p.z=z; floor=groundAt(x,z,p.y,r);
      } else p.y = floor;
    }
  }
  const ceiling = ceilingAt(p);
  p.y += v.y*dt;
  if (v.y > 0 && p.y + height > ceiling) { p.y = ceiling-height; v.y = 0; }
  // Zachovej dopad na hranu plošiny i při rychlém pádu.
  const g = Math.max(floor,groundAt(p.x,p.z,p.y,r));
  return { g, distance: Math.hypot(p.x-startX,p.z-startZ) };
}
function groundAt(x, z, feetY, radius = 0) {
  let g = H(x, z);
  for (const c of colliders) {
    if (c.top > 50 || feetY < c.top - (c.kind === 'stairs' ? 0.52 : 0.45001)) continue;
    const inside = radius ? touchesFootprint(c,x,z,radius-1e-6) : c.t === 'c' ? Math.hypot(x - c.x, z - c.z) < c.r : Math.abs(x - c.x) < c.hw + 0.15 && Math.abs(z - c.z) < c.hd + 0.15;
    if (inside && c.top > g) g = c.top;
  }
  return g;
}
function stepSurface(p) {
  if (MAP.id==='mall') return Math.abs(p.x)>15 && Math.abs(p.x)<21 && Math.abs(p.z)>12 && Math.abs(p.z)<24 ? 'metal' : 'concrete';
  for (const c of colliders) {
    if (Math.abs(c.top-p.y)>0.08 || !touchesFootprint(c,p.x,p.z,PLAYER_RADIUS)) continue;
    if (c.surface) return c.surface;
    if (c.kind==='platform' || c.kind==='container' || c.kind==='car') return 'metal';
    if (c.kind==='crate' || c.kind==='bench') return 'wood';
    if (c.kind==='sand') return 'sand';
    if (c.kind==='patro' || MAP.id==='zahrada' && c.kind==='stairs') return 'wood';
    return 'concrete';
  }
  if (MAP.id==='base' && Math.abs(p.x)<4 && Math.abs(p.z)<48) return 'concrete';
  if (MAP.id==='desert' && Math.abs(p.x)<1.9 && p.z>40 && p.z<80) return 'cloth';
  if (MAP.id==='zahrada') { const h=H(p.x,p.z); return h===zahradaTerrain(p.x,p.z) ? 'grass' : p.x>-5 && p.x<3.2 && p.z>6 && p.z<14.4 ? 'wood' : 'concrete'; }
  if (MAP.id==='park') return Math.max(Math.abs(p.x),Math.abs(p.z))<=8 ? 'concrete' : 'grass';
  if (MAP.id==='base' && AIR.shelters.some(([x0,x1,z0,z1])=>p.x>x0 && p.x<x1 && p.z>z0 && p.z<z1)) return 'concrete';
  return 'sand';
}
function pointInSolid(p) { // pro projektily
  if (p.y < H(p.x, p.z)) return true;
  for (const c of colliders) {
    if (p.y > c.top || (c.bottom !== undefined && p.y < c.bottom)) continue;
    if (c.t === 'c') { if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r) return true; }
    else if (Math.abs(p.x - c.x) < c.hw && Math.abs(p.z - c.z) < c.hd) return true;
  }
  return false;
}
const losRay = new THREE.Raycaster();
const losDir = new V3();
function lineOfSight(from, to) {
  for (let i = 1; i < 7; i++) {
    const t = i / 7, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
    if (H(x, z) > y - 0.15) return false;
  }
  losDir.subVectors(to, from); const dist = losDir.length(); losDir.normalize();
  losRay.set(from, losDir); losRay.far = dist;
  return losRay.intersectObjects(solidMeshes, false).length === 0;
}
function updateWorld(dt, t) {
  skyMat.uniforms.time.value = t;
  mothership.rotation.y += dt * 0.03;
  const ud = mothership.userData;
  motherBeam.material.opacity = (0.07 + Math.sin(t * 1.3) * 0.025) * (motherBeam.userData.k ?? 1);
  ud.under.material.color.setHSL(0.42, 1, 0.45 + Math.sin(t * 2) * 0.1);
  for (const c of crystals) { c.t += dt; c.mat.emissiveIntensity = 1.3 + Math.sin(c.t * 1.7) * 0.5; }
  for (const f of flickerLamps) {
    f.t += dt; const on = Math.sin(f.t * 23) + Math.sin(f.t * 7.3) > -0.6 ? 1 : 0.1;
    f.mat.emissiveIntensity = 3 * on; f.pool.material.opacity = 0.22 * on;
  }
  for (const f of worldAnims) f(dt, t);
  updateAmbient(dt, t);
}
