/* =====================================================================
   RUCE: "First Person hands rigged" od DavidFischer, CC BY 4.0
   (models/hands/license.txt). Model má kostru, prsty se ohýbají podle úchopu.
   Dokud se nenačte, zůstávají vidět procedurální ruce.
   ===================================================================== */
const WRIST_MAX = 30 * Math.PI / 180;
const HAND_LEN = 0.082; // vzdálenost zápěstí – kořen prostředníku ve hře
/* f = směr zápěstí → klouby, a = směr ukazovák → malík, at = posun středu dlaně, curl = ohyb prstů ve stupních */
const HAND_POSE = {
  grip: { side: 'R', f: [-0.08, -0.12, -1], a: [0, -1, 0.15], at: [0.027, -0.004, 0.012],
    curl: { index: [28, 45, 30], middle: [55, 80, 50], ring: [58, 80, 50], pinky: [62, 75, 50], thumb: [18, 28, 30] } },
  cup: { side: 'L', f: [0.5, 0.28, -0.82], a: [0.85, 0, 0.52], at: [-0.01, -0.03, 0.004],
    curl: { index: [28, 48, 35], middle: [32, 52, 38], ring: [36, 55, 40], pinky: [40, 58, 40], thumb: [0, 12, 15] } },
  wrap: { side: 'L', f: [0.3, -0.2, -1], a: [0, -1, -0.15], at: [-0.036, -0.012, -0.012],
    curl: { index: [45, 62, 40], middle: [50, 68, 40], ring: [52, 70, 40], pinky: [55, 70, 40], thumb: [5, 12, 15] } },
};
function handBone(root, name) {
  let found = null;
  const re = new RegExp('^' + name.replace(/\./g, '') + '_?\\d{2,3}$');
  root.traverse((o) => { if (!found && o.isBone && re.test(o.name.replace(/\./g, ''))) found = o; });
  return found;
}
const wpos = (o) => o.getWorldPosition(new V3());
function turnWorld(b, axis, deg) { // otočí kost kolem osy zadané v souřadnicích modelu
  const p = b.parent.getWorldQuaternion(new THREE.Quaternion());
  const r = new THREE.Quaternion().setFromAxisAngle(axis, deg * Math.PI / 180);
  b.quaternion.premultiply(p.clone().invert().multiply(r).multiply(p));
  b.updateWorldMatrix(false, true);
}
/* rozdělí plochy na rukavici a rukáv podle toho, ke kterým kostem jsou přivázané */
function splitSleeve(mesh) {
  const g = mesh.geometry, idx = g.index, J = g.attributes.skinIndex, Wt = g.attributes.skinWeight;
  const armBone = mesh.skeleton.bones.map((b) => /clavicle|deltoid|upper|forearm[LR]_|forearm\.[LR]_/.test(b.name));
  const share = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (armBone[J.getComponent(v, k)]) s += Wt.getComponent(v, k); return s; };
  const hand = [], sleeve = [];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    (t.reduce((s, v) => s + share(v), 0) > 1.5 ? sleeve : hand).push(...t);
  }
  g.setIndex([...hand, ...sleeve]); g.clearGroups();
  g.addGroup(0, hand.length, 0); g.addGroup(hand.length, sleeve.length, 1);
}
function poseHand(source, pose) {
  const rig = cloneSkinned(source), wrap = new THREE.Group(); wrap.add(rig);
  wrap.updateMatrixWorld(true);
  const S = pose.side, other = S === 'R' ? 'L' : 'R';
  const bone = (n) => handBone(rig, n);
  const W0 = wpos(bone('hand.' + S)), M = wpos(bone(`f_middle.01.${S}`)), I = wpos(bone(`f_index.01.${S}`)), K = wpos(bone(`f_pinky.01.${S}`));
  const f = M.clone().sub(W0).normalize();
  const a = K.clone().sub(I); a.addScaledVector(f, -a.dot(f)).normalize();
  const n = f.clone().cross(a); // kolmice na dlaň, znaménko podle palce
  if (wpos(bone(`thumb.02.${S}`)).sub(W0).dot(n) < 0) n.negate();
  const bend = f.clone().cross(n).normalize();
  for (const [name, angles] of Object.entries(pose.curl)) {
    const thumb = name === 'thumb';
    angles.forEach((deg, i) => {
      const b = bone(`${thumb ? 'thumb' : 'f_' + name}.0${i + 1}.${S}`);
      if (b) turnWorld(b, thumb && i === 0 ? f : bend, thumb && i === 0 ? (S === 'R' ? -deg : deg) : deg);
    });
  }
  const basis = (x, y) => { const z = x.clone().cross(y).normalize(); return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z); };
  const tf = new V3(...pose.f).normalize(), ta = new V3(...pose.a); ta.addScaledVector(tf, -ta.dot(tf)).normalize();
  const rot = new THREE.Quaternion().setFromRotationMatrix(basis(tf, ta).multiply(basis(f, a).invert()));
  const scale = HAND_LEN / M.distanceTo(W0), palm = W0.clone().lerp(M, 0.65);
  return { wrap, rig, bone, rot, scale, palm, wrist: W0, S, other };
}
function placeHand(h, at, elbow) {
  const { wrap, rig, bone, rot, scale, palm, wrist, S, other } = h;
  // druhá ruka se schová
  for (const n of [`clavicle.${other}`, `forearm.${other}.001`]) { const b = bone(n); if (b) b.scale.setScalar(1e-4); }
  wrap.updateMatrixWorld(true);
  const pos = at.clone().sub(palm.clone().multiplyScalar(scale).applyQuaternion(rot));
  // předloktí se otočí kolem zápěstí k lokti
  const upper = bone(`upper_arm.${S}`), elbowNow = wpos(upper);
  const want = elbow.clone().sub(pos).applyQuaternion(rot.clone().invert()).divideScalar(scale);
  const q = new THREE.Quaternion().setFromUnitVectors(elbowNow.clone().sub(wrist).normalize(), want.sub(wrist).normalize());
  // zápěstí se nesmí zlomit: ohyb proti klidové poloze je omezený
  const bend = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  if (bend > WRIST_MAX) q.copy(new THREE.Quaternion().slerp(q, WRIST_MAX / bend));
  const from = wpos(upper), to = from.clone().sub(wrist).applyQuaternion(q).add(wrist);
  const pq = upper.parent.getWorldQuaternion(new THREE.Quaternion());
  upper.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
  upper.position.copy(upper.parent.worldToLocal(to));
  wrap.position.copy(pos); wrap.quaternion.copy(rot); wrap.scale.setScalar(scale);
  wrap.updateMatrixWorld(true);
  const group = new THREE.Group(); group.add(wrap);
  group.add(longSleeve(rig, S, wrist.clone().applyMatrix4(wrap.matrixWorld)));
  return group;
}
/* model končí pod loktem – rukáv pokračuje až za okraj obrazu, ať ruka nevisí ve vzduchu */
function longSleeve(rig, side, wrist) {
  const points = [], v = new V3();
  rig.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible) return;
    o.skeleton.update();
    const g = o.geometry, J = g.attributes.skinIndex, start = g.groups[1].start;
    for (let i = start; i < g.index.count; i++) {
      const k = g.index.getX(i);
      if (!new RegExp('[._]?' + side + '[._]').test(o.skeleton.bones[J.getComponent(k, 0)].name.slice(-6))) continue;
      o.getVertexPosition(k, v); points.push(v.clone().applyMatrix4(o.matrixWorld));
    }
  });
  let max = 0;
  for (const p of points) max = Math.max(max, p.distanceTo(wrist));
  const ring = points.filter((p) => p.distanceTo(wrist) > max * 0.9);
  const end = ring.reduce((s, p) => s.add(p), new V3()).divideScalar(ring.length || 1);
  const r = ring.reduce((s, p) => s + p.distanceTo(end), 0) / (ring.length || 1);
  const dir = end.clone().sub(wrist).normalize().add(new V3(side === 'R' ? 0.15 : -0.3, -0.7, 0.55)).normalize();
  const from = end.clone().lerp(wrist, 0.06), to = from.clone().addScaledVector(dir, 0.6);
  const sleeve = new THREE.Group();
  bone(sleeve, from, to, r * 0.92, VM.sleeve, r * 1.35);
  return sleeve;
}
/* kde přesně má ruka sedět, aby se opírala o model a nevisela vedle něj (změřeno na modelech) */
const HAND_FIX = {
  plasma: { grip: [0, -0.14, -0.09], cup: [-0.004, -0.137, -0.28] },
  rocket: { cup: [-0.004, -0.118, -0.235] },
};
function mountHands(source) {
  source.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (o.geometry.attributes.position.count < 1000) { o.visible = false; return; } // nehty jsou pod rukavicí
    splitSleeve(o); o.material = [VM.glove, VM.sleeve]; o.frustumCulled = false;
  });
  for (const w of W) {
    const hands = [], arms = [];
    w.g.traverse((o) => { if (o.userData.hand) hands.push(o); if (o.userData.forearm) arms.push(o); });
    for (const old of hands) {
      const mirrored = old.scale.x < 0, parent = old.parent;
      const pose = HAND_POSE[mirrored ? 'wrap' : old.userData.hand];
      const fix = HAND_FIX[w.id] && HAND_FIX[w.id][old.userData.hand];
      if (fix) old.position.set(...fix);
      const arm = arms.find((g) => g.parent === parent && (g.userData.forearm.wrist.x < old.position.x) === (pose.side === 'L')) || arms.find((g) => g.parent === parent);
      // lokty vycházejí z toho, kde je ruka teď (modely zbraní ji mohly posunout)
      const at = old.position.clone().add(new V3(...pose.at));
      const elbow = arm ? arm.userData.forearm.elbow.clone().add(arm.position) : at.clone().add(new V3(pose.side === 'R' ? 0.1 : -0.2, -0.22, 0.4));
      const h = placeHand(poseHand(source, pose), at, elbow);
      h.userData.arm = true; parent.add(h);
      old.visible = false; if (arm) arm.visible = false;
      arms.splice(arms.indexOf(arm), arm ? 1 : 0);
    }
  }
}
Promise.all([weaponModelsReady, new GLTFLoader().loadAsync('models/hands/scene.gltf')])
  .then(([, gltf]) => mountHands(gltf.scene))
  .catch((e) => console.warn('Model rukou se nenačetl:', e));
