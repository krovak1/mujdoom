
document.body.innerHTML = ''; document.body.appendChild(renderer.domElement);
renderer.setPixelRatio(1); renderer.setSize(1600, 1000);
const bgScene = weaponScene; bgScene.background = new THREE.Color(0x1b1e26);
const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(2, 3, 2); bgScene.add(key);
const rim = new THREE.DirectionalLight(0x8899ff, 1.0); rim.position.set(-2, 1, -3); bgScene.add(rim);
const builds = [buildPistol, buildRifle, buildShotgun, buildPlasma, buildRocket];
const pos = [[-0.75, 0.62, 0.9], [0.45, 0.62, 1], [-0.45, 0.05, 1], [0.55, 0.05, 1], [-0.05, -0.55, 1]];
const objs = builds.map((f, i) => { const o = f(); o.g.traverse((m) => { if (m.userData.arm) m.visible = false; }); o.g.rotation.set(0.15, -Math.PI / 2 + 0.3, 0); o.g.position.set(pos[i][0], pos[i][1], 0); o.g.scale.setScalar(pos[i][2] * (i === 0 ? 2.2 : 1)); bgScene.add(o.g); o.flash.visible = false; return o; });
const cam = new THREE.PerspectiveCamera(30, 1.6, 0.01, 20); cam.position.set(0, 0.05, 3.1); cam.lookAt(0, 0.05, 0);
renderer.clear(); renderer.render(bgScene, cam);
window.__shots = [renderer.domElement.toDataURL('image/jpeg', 0.9)];
// detail M4
objs.forEach((o, i) => (o.g.visible = i === 1));
objs[1].g.position.set(0, 0, 0); objs[1].g.rotation.set(0.1, -Math.PI / 2 + 0.55, 0);
const cam2 = new THREE.PerspectiveCamera(28, 1.6, 0.01, 20); cam2.position.set(-0.05, 0.12, 1.25); cam2.lookAt(0, -0.06, 0);
renderer.clear(); renderer.render(bgScene, cam2);
window.__shots.push(renderer.domElement.toDataURL('image/jpeg', 0.9));
// z pohledu hráče
objs.forEach((o) => (o.g.visible = false));
const fp = buildRifle(); fp.g.position.set(0.13, -0.105, -0.3); bgScene.add(fp.g);
bgScene.background = new THREE.Color(0x2a2440);
vmCam.aspect = 1.6; vmCam.updateProjectionMatrix();
renderer.clear(); renderer.render(bgScene, vmCam);
window.__shots.push(renderer.domElement.toDataURL('image/jpeg', 0.9));
fp.g.visible = false;
const fp2 = buildShotgun(); fp2.g.position.set(0.13, -0.11, -0.31); bgScene.add(fp2.g);
renderer.clear(); renderer.render(bgScene, vmCam);
window.__shots.push(renderer.domElement.toDataURL('image/jpeg', 0.9));
window.__done = true;
