/* =====================================================================
   MODELY ZBRANÍ (RETROFLESHED, Sotudios, Gamekorp; viz models/weapons/CREDITS.md)
   Dokud se model nenačte, zůstává vidět původní procedurální zbraň.
   sight = výška mířidel nad počátkem modelu (musí sedět na osu při ADS),
   grip/hold = kde jsou v souřadnicích zbraně pravá a levá ruka procedurální verze.
   ===================================================================== */
const VM_MODELS = {
  pistol: { sight: 0.066, grip: [0, -0.098, 0.062] },
  rifle: { sight: 0.12, grip: [0, -0.15, 0.06], hold: [-0.002, -0.133, -0.4] },
  shotgun: { sight: 0.102, grip: [0, -0.105, 0.08], hold: [-0.002, -0.064, -0.33] },
  rocket: { sight: 0.125, grip: [0, -0.165, -0.04], hold: [-0.006, -0.16, -0.3] },
  // sci-fi a nůž nemají úchopové body, proto jsou zadané ručně
  plasma: { scale: 0.4, rotY: -Math.PI / 2, at: [0, -0.122, -0.2], muzzle: [0, -0.085, -0.46], move: [0, -0.04, -0.02], holdMove: [0, -0.06, 0.02], cell: [0, -0.09, -0.11] },
  knife: {},
};
function weaponPart(root, name) { let found = null; root.traverse((o) => { if (!found && o.name === name) found = o; }); return found; }
function registerModelMats(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (!MODEL_MATS.some((e) => e.m === m)) MODEL_MATS.push({ m, map: m.map, metalness: m.metalness });
  });
}
function hideProcedural(node, keep) {
  for (const c of node.children) {
    if (keep.includes(c)) continue;
    if (c.userData.arm) continue;
    if (c.isMesh) c.visible = false;
    hideProcedural(c, keep);
  }
}
function mountKnife(w, model) {
  const blade = w.g.children.find((c) => c.isGroup && c.children.length > 5);
  hideProcedural(blade, []);
  const size = new THREE.Box3().setFromObject(model).getSize(new V3()), center = new THREE.Box3().setFromObject(model).getCenter(new V3());
  model.position.sub(center);
  const flat = new THREE.Group(); flat.add(model); flat.rotation.x = Math.PI / 2;
  const holder = new THREE.Group(); holder.add(flat);
  holder.scale.setScalar(0.34 / Math.max(size.x, size.y, size.z));
  holder.rotation.z = -Math.PI / 2; holder.position.set(0, 0.08, 0);
  blade.add(holder);
}
function mountWeapon(w, cfg, model) {
  if (w.id === 'knife') return mountKnife(w, model);
  const moving = [w.magazine, w.slide, w.pump, w.warhead].filter(Boolean);
  // před přepojením dílů vrátit zbraň i díly do klidové polohy
  const saved = { p: w.g.position.clone(), r: w.g.rotation.clone(), v: w.g.visible };
  w.g.position.set(0, 0, 0); w.g.rotation.set(0, 0, 0);
  if (w.magazine) { w.magazine.position.set(0, 0, 0); w.magazine.rotation.set(0, 0, 0); }
  if (w.slide) w.slide.position.set(0, 0, 0);
  if (w.pump) w.pump.position.z = w.pumpZ;
  if (w.warhead) w.warhead.position.set(0, 0, 0);
  if (w.support) w.support.position.set(0, 0, 0);
  hideProcedural(w.g, [w.flash, w.shell, w.id === 'plasma' ? w.magazine : null]);

  const holder = new THREE.Group(); holder.add(model);
  let move, holdMove, muzzle;
  if (cfg.at) {
    const box = new THREE.Box3().setFromObject(model);
    model.position.sub(box.getCenter(new V3()));
    holder.scale.setScalar(cfg.scale); holder.rotation.y = cfg.rotY; holder.position.set(...cfg.at);
    move = new V3(...cfg.move); holdMove = new V3(...cfg.holdMove); muzzle = new V3(...cfg.muzzle);
    w.magazine.children.forEach((c) => c.position.add(new V3(0, cfg.cell[1] + 0.07, cfg.cell[2] + 0.07)));
  } else {
    model.updateMatrixWorld(true);
    const socket = (n) => { const o = weaponPart(model, n); return o ? o.getWorldPosition(new V3()) : null; };
    const grip = socket('Socket_Grip'), guard = socket('Socket_Handguard');
    holder.position.set(0, -cfg.sight, cfg.grip[2] - grip.z);
    move = grip.clone().add(holder.position).sub(new V3(...cfg.grip));
    holdMove = cfg.hold ? guard.clone().add(holder.position).sub(new V3(...cfg.hold)) : move;
    if (w.id === 'rocket') holdMove = move;
    muzzle = socket('Socket_Muzzle').add(holder.position);
    if (w.id === 'rocket') muzzle.z -= 0.34;
  }
  w.g.add(holder);
  w.hip.add(new V3(-0.02, 0.038, -0.055)); // zbraň o kus výš a dál, ať jsou vidět obě ruce (míření se nemění)
  // ruce se posunou k rukojeti a předpažbí nového modelu
  const shiftArms = (node, offset) => node.children.forEach((c) => {
    if (c.userData.arm) c.position.add(offset);
    else if (c !== holder) shiftArms(c, c === w.support || c === w.pump ? holdMove : offset);
  });
  shiftArms(w.g, move);
  w.flash.position.copy(muzzle);
  w.g.updateMatrixWorld(true);
  for (const [group, name] of [[w.magazine, 'Magazine'], [w.slide, 'Slide'], [w.pump, 'Pump'], [w.warhead, 'Warhead']]) {
    const part = group && weaponPart(model, name);
    if (part) group.attach(part);
  }
  w.g.position.copy(saved.p); w.g.rotation.copy(saved.r); w.g.visible = saved.v;
}
const weaponLoader = new GLTFLoader();
const weaponModelsReady = Promise.all(W.map((w) => {
  const cfg = VM_MODELS[w.id];
  return weaponLoader.loadAsync(`models/weapons/${w.id}.glb`).then(({ scene: model }) => {
    if (w.id !== 'plasma' && w.id !== 'knife') registerModelMats(model);
    mountWeapon(w, cfg, model);
  }).catch((e) => console.warn('Model zbraně se nenačetl:', w.id, e));
})).then(() => applySkin(settings.skin));
