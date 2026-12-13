
/* =====================================================================
   PROCEDURÁLNÍ TEXTURY
   ===================================================================== */
function canvasTex(size, draw, rx = 1, ry = rx, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const gray = (v) => { v = clamp(Math.round(v * 255), 0, 255); return `rgb(${v},${v},${v})`; };

/* Sada map pro jeden povrch (barva + drsnost + reliéf) se stejným rozložením škrábanců.
   Kvádry mají UV 0..1 na každé stěně → okraj textury = opotřebená hrana dílu. */
function surfaceSet(o) {
  const S = o.size || 512;
  const make = (mode) => canvasTex(S, (g) => {
    const rnd = mulberry32(o.seed || 7);
    const isMap = mode === 'map', isR = mode === 'rough', isB = mode === 'bump';
    g.fillStyle = isMap ? o.base : isR ? gray(o.rough) : gray(0.5);
    g.fillRect(0, 0, S, S);
    // jemný šum
    for (let i = 0; i < (o.noise ?? 9000); i++) {
      const x = rnd() * S, y = rnd() * S, v = rnd(), w = 1 + rnd() * 2;
      if (isMap) g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.08 * (o.noiseAmt ?? 1)})` : `rgba(255,255,255,${0.05 * (o.noiseAmt ?? 1)})`;
      else if (isR) g.fillStyle = gray(o.rough + (v - 0.5) * 0.15);
      else g.fillStyle = gray(0.5 + (v - 0.5) * 0.12);
      g.fillRect(x, y, w, w);
    }
    if (o.pattern) o.pattern(g, S, mode, rnd);
    // škrábance
    for (let i = 0; i < (o.scratches ?? 0); i++) {
      const x = rnd() * S, y = rnd() * S, len = 8 + rnd() * 60, a = (rnd() - 0.5) * 1.2 + (rnd() < 0.5 ? 0 : Math.PI / 2), al = 0.15 + rnd() * 0.35;
      g.lineWidth = 0.5 + rnd() * 1.2;
      g.strokeStyle = isMap ? (o.scratchColor || `rgba(210,215,220,${al})`) : isR ? gray(o.rough - 0.3) : gray(0.38);
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * 6, y + Math.sin(a) * len * 0.5 + (rnd() - 0.5) * 6, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    // opotřebené hrany
    if (o.edge) {
      const ew = o.edgeWidth || 18;
      for (let side = 0; side < 4; side++) for (let t = 0; t < S; t += 3) {
        const depth = Math.pow(rnd(), 2.2) * ew, w = 2 + rnd() * 6;
        const x = side === 0 ? t : side === 1 ? t : side === 2 ? 0 : S - depth;
        const y = side === 0 ? 0 : side === 1 ? S - depth : t;
        const ww = side < 2 ? w : depth, hh = side < 2 ? depth : w;
        g.fillStyle = isMap ? o.edge : isR ? gray(o.rough - 0.25) : gray(0.55);
        g.globalAlpha = 0.35 + rnd() * 0.5;
        g.fillRect(x, y, ww, hh);
      }
      g.globalAlpha = 1;
    }
    if (o.decal && isMap) o.decal(g, S);
  }, o.repeat || 1, o.repeat || 1, mode === 'map');
  const set = { map: make('map'), roughnessMap: make('rough'), bumpMap: make('bump') };
  if (o.emissive) set.emissiveMap = canvasTex(S, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); o.emissive(g, S, mulberry32(o.seed || 7)); });
  return set;
}

/* vzory */
const P_BRUSHED = (g, S, mode, rnd) => {
  for (let i = 0; i < 500; i++) {
    const y = rnd() * S, a = rnd() * 0.06;
    g.strokeStyle = mode === 'map' ? `rgba(255,255,255,${a})` : mode === 'rough' ? `rgba(0,0,0,${a * 1.5})` : `rgba(255,255,255,${a})`;
    g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (rnd() - 0.5) * 4); g.stroke();
  }
};
const P_STIPPLE = (g, S, mode, rnd) => {
  for (let y = 4; y < S; y += 7) for (let x = 4; x < S; x += 7) {
    const px = x + (rnd() - 0.5) * 4, py = y + (rnd() - 0.5) * 4, r = 1.2 + rnd() * 1.4;
    g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.22)' : mode === 'rough' ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.6)';
    g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
  }
};
const P_WOOD = (g, S, mode, rnd) => {
  for (let i = 0; i < 90; i++) {
    const y0 = rnd() * S, amp = 4 + rnd() * 14, fr = 0.004 + rnd() * 0.01, ph = rnd() * 6;
    const dark = rnd() < 0.6;
    g.strokeStyle = mode === 'map' ? (dark ? `rgba(40,18,6,${0.2 + rnd() * 0.35})` : `rgba(200,130,70,${0.08 + rnd() * 0.12})`) : mode === 'rough' ? 'rgba(255,255,255,.15)' : (dark ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.15)');
    g.lineWidth = 0.6 + rnd() * 2.4;
    g.beginPath();
    for (let x = 0; x <= S; x += 8) { const y = y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.1 + ph) * amp * 0.25; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  // suky
  for (let i = 0; i < 3; i++) {
    const x = rnd() * S, y = rnd() * S;
    for (let r = 2; r < 18; r += 3) { g.strokeStyle = mode === 'map' ? 'rgba(35,15,5,.4)' : 'rgba(0,0,0,.3)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y, r * 2.2, r, 0, 0, 7); g.stroke(); }
  }
};
const P_CAMO = (cols) => (g, S, mode, rnd) => {
  if (mode === 'map') {
    for (let i = 0; i < 70; i++) {
      g.fillStyle = cols[i % cols.length];
      const x = rnd() * S, y = rnd() * S, r = 14 + rnd() * 40;
      g.beginPath();
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = r * (0.6 + rnd() * 0.6); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.7; k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath(); g.fill();
    }
  }
  // tkanina
  for (let y = 0; y < S; y += 3) { g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.06)' : mode === 'bump' ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.05)'; g.fillRect(0, y, S, 1); }
  for (let x = 0; x < S; x += 3) { g.fillStyle = mode === 'map' ? 'rgba(255,255,255,.04)' : mode === 'bump' ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.05)'; g.fillRect(x, 0, 1, S); }
};
const P_LEATHER = (g, S, mode, rnd) => {
  for (let i = 0; i < 2500; i++) {
    const x = rnd() * S, y = rnd() * S;
    g.strokeStyle = mode === 'map' ? 'rgba(0,0,0,.15)' : mode === 'bump' ? 'rgba(0,0,0,.4)' : 'rgba(255,255,255,.1)';
    g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 10, y + (rnd() - 0.5) * 10); g.stroke();
  }
  // švy
  g.setLineDash([6, 5]); g.lineWidth = 2;
  g.strokeStyle = mode === 'map' ? 'rgba(140,130,110,.5)' : 'rgba(255,255,255,.4)';
  g.strokeRect(14, 14, S - 28, S - 28); g.setLineDash([]);
};
const P_HEX = (g, S, mode, rnd) => {
  const r = 22, h = r * Math.sqrt(3);
  g.lineWidth = 2.2;
  g.strokeStyle = mode === 'map' ? 'rgba(0,0,0,.55)' : mode === 'bump' ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.3)';
  for (let row = -1; row < S / h + 1; row++) for (let col = -1; col < S / (r * 1.5) + 1; col++) {
    const cx = col * r * 1.5, cy = row * h + (col % 2 ? h / 2 : 0);
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke();
  }
};
const P_SERRATIONS = (g, S, mode) => { // drážky na závěru pistole
  for (let x = S * 0.62; x < S * 0.95; x += 14) {
    g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.6)' : mode === 'bump' ? 'rgba(0,0,0,.9)' : 'rgba(255,255,255,.4)';
    g.fillRect(x, 0, 6, S);
  }
};
const P_MLOK = (g, S, mode) => {
  for (let x = 30; x < S - 60; x += 80) for (const y of [S * 0.3, S * 0.62]) {
    g.fillStyle = mode === 'map' ? 'rgba(10,10,10,.92)' : mode === 'bump' ? 'rgba(0,0,0,1)' : 'rgba(255,255,255,.5)';
    g.beginPath(); g.roundRect(x, y, 58, 26, 13); g.fill();
  }
};
const P_RIBS = (g, S, mode) => {
  for (let y = 40; y < S - 30; y += 36) {
    g.fillStyle = mode === 'map' ? 'rgba(0,0,0,.25)' : mode === 'bump' ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.08)';
    g.fillRect(20, y, S - 40, 10);
  }
};

/* záblesky / částice */
const softTex = canvasTex(64, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
}, 1, 1, false);
const smokeTex = canvasTex(128, (g, s) => {
  const rnd = mulberry32(99);
  for (let i = 0; i < 40; i++) {
    const x = s / 2 + (rnd() - 0.5) * s * 0.5, y = s / 2 + (rnd() - 0.5) * s * 0.5, r = s * (0.12 + rnd() * 0.2);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
}, 1, 1, false);
function starFlash(c1, c2, c3) {
  return canvasTex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, c1); gr.addColorStop(0.25, c2); gr.addColorStop(0.6, c3); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = c2; g.lineWidth = 6;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + R() * 0.3; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * s * 0.48, s / 2 + Math.sin(a) * s * 0.48); g.stroke(); }
  }, 1, 1, false);
}
const flashTex = starFlash('rgba(255,255,230,1)', 'rgba(255,200,90,.9)', 'rgba(255,110,20,.35)');
const plasmaFlashTex = starFlash('rgba(230,255,255,1)', 'rgba(80,255,200,.9)', 'rgba(20,180,255,.35)');
const addMat = (map, color = 0xffffff) => new THREE.MeshBasicMaterial({ map, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const flashMat = addMat(flashTex), plasmaFlashMat = addMat(plasmaFlashTex);
const flashSpriteMat = new THREE.SpriteMaterial({ map: flashTex, color: 0xffcc66, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
