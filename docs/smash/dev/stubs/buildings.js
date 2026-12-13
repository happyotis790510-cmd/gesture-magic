// 假 buildings.js（API 照 CONTRACT）：幾個方塊當建築，地面 y=0
import { THREE, scene, bus } from '../../js/core.js';
import { log } from './log.js';
const boxes = [];
const mat = new THREE.MeshLambertMaterial({ color: 0xc9b38f });
for (const [x, z, h] of [[-12, -40, 10], [0, -45, 14], [12, -38, 8], [-4, -60, 12], [18, -60, 9]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(5, h, 5), mat); m.position.set(x, h / 2, z); scene.add(m); boxes.push(m);
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x6fbf4a }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
scene.add(new THREE.HemisphereLight(0xffffff, 0x446622, 1.2));
const rc = new THREE.Raycaster();
export function makeVillage() {}
export function damageSphere(center, radius, force, opts = {}) {
  log('damageSphere', arguments);
  const n = Math.round(radius * 3);
  if (n) bus.emit('chunk:break', { pos: center.clone(), material: 'stone', count: n });
  const points = opts.fire ? [0, 1, 2].map(i => center.clone().add(new THREE.Vector3(i - 1, 0, i % 2))) : [];
  return { broken: n, points };
}
export function raycast(origin, dir) {
  scene.updateMatrixWorld();
  rc.set(origin, dir);
  const hit = rc.intersectObjects([...boxes, ground], false)[0];
  if (!hit) return null;
  return { point: hit.point, normal: hit.face.normal, hitBuilding: hit.object !== ground, buildingId: hit.object !== ground ? boxes.indexOf(hit.object) : null };
}
let grabFail = 0;
export function _setGrabFail(n) { grabFail = n; }
export function grab(origin, dir, radius = 2.5) {
  log('grab', arguments);
  if (grabFail > 0) { grabFail--; return null; }
  const r = raycast(origin, dir);
  if (!r || !r.hitBuilding) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshLambertMaterial({ color: 0xb48cff }));
  m.position.copy(r.point); scene.add(m);
  const vel = new THREE.Vector3(); let thrown = false;
  const h = { center: m.position, count: 20,
    moveTo(p, dt) { log('handle.moveTo', arguments); m.position.lerp(p, Math.min(1, dt * 10)); },
    throw(v) { log('handle.throw', arguments); vel.copy(v); thrown = true; },
    drop() { log('handle.drop', arguments); thrown = true; },
    _step(dt) { if (!thrown) return; vel.y -= 20 * dt; m.position.addScaledVector(vel, dt); if (m.position.y < 1.5) { m.position.y = 1.5; vel.multiplyScalar(0.3); } } };
  handles.push(h);
  return h;
}
const handles = [];
export function pullDebris(center, strength, dt, radius = 25) { log('pullDebris', [center, strength]); }
export function getBuildings() { return boxes.map((b, i) => ({ id: i, type: 'tower', center: b.position, radius: 3, health: 1, destroyed: false })); }
export function destructionRatio() { return 0; }
export function update(dt) { for (const h of handles) h._step(dt); }
