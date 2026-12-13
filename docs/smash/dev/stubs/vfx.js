// 假 vfx.js：記錄呼叫，放簡單網格讓截圖看得到
import { THREE, scene } from '../../js/core.js';
import { log } from './log.js';
const temp = [];
function blob(pos, color, r, life) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8 })); m.position.copy(pos); scene.add(m); temp.push({ m, life }); return m; }
function handle(name, mesh) {
  return { setPos(v) { mesh.position.copy(v); }, setRadius(r) { mesh.scale.setScalar(r); }, setScale(s) { mesh.scale.setScalar(s); },
    setCharge() {}, setStrength() {}, setVisible(b) { mesh.visible = b; }, pulse() { log(name + '.pulse', []); },
    dispose() { log(name + '.dispose', []); scene.remove(mesh); } };
}
export const VFX = {
  explosion(pos, scale = 1) { log('explosion', arguments); blob(pos, 0xff7a20, 3 * scale, 0.6); },
  fire(pos, d = 6, s = 1) { log('fire', arguments); blob(pos, 0xff3300, 0.8 * s, 2); },
  smoke(pos) { log('smoke', arguments); }, dust(pos) { log('dust', arguments); },
  sparks(pos, color, n = 20) { log('sparks', arguments); blob(pos, color, 0.5, 0.3); },
  shockwave(pos, r) { log('shockwave', arguments); },
  runeCircle(opts) { log('runeCircle', arguments);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: opts.color, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; scene.add(m); m.scale.setScalar(opts.radius || 3); return handle('runeCircle', m); },
  sun() { log('sun', arguments); const m = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffb627 })); scene.add(m); return handle('sun', m); },
  lightning(from, to, color) { log('lightning', arguments); },
  groundArcs(pos, r, d) { log('groundArcs', arguments); },
  vortex(pos) { log('vortex', arguments); const m = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 12), new THREE.MeshBasicMaterial({ color: 0x2a0844 })); m.position.copy(pos); scene.add(m); return handle('vortex', m); },
  trail(pos, color, size) { log('trail', arguments); },
  update(dt) { for (let i = temp.length - 1; i >= 0; i--) if ((temp[i].life -= dt) <= 0) { scene.remove(temp[i].m); temp.splice(i, 1); } },
};
