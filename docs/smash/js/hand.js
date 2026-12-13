// hand.js — D：第一人稱 3D 手臂（掛在 camera 底下，從畫面右下伸出）
// 有 landmarks：每節指骨方向跟真人一致、手腕跟著手掌法向量轉；
// 沒有 landmarks（觸控/手不見）：用預設姿勢庫（依 HAND.gesture）並指向 HAND.aim。
import { THREE, camera, clamp } from './core.js';
import { HAND, makeFakeHand } from './input.js';

// ---------- 尺寸（手掌座標系：X→食指側、Y→手指方向、Z→掌心朝向；原點=手腕；單位公尺） ----------
const DEPTH = .5;            // 手掌離鏡頭距離
const SCALE = 1.4;
const PALM_C = new THREE.Vector3(0.001, 0.045, 0.002);
// 每根手指：起點（拇指為 CMC）、三節長度、半徑
const FINGER_DEF = [
  { base: [0.025, 0.020, 0.008], len: [0.036, 0.029, 0.025], r: 0.0125 },   // 拇指
  { base: [0.029, 0.083, 0], len: [0.037, 0.023, 0.020], r: 0.0108 },       // 食指
  { base: [0.0095, 0.088, 0], len: [0.041, 0.026, 0.021], r: 0.0112 },      // 中指
  { base: [-0.0105, 0.084, 0], len: [0.038, 0.024, 0.020], r: 0.0105 },     // 無名指
  { base: [-0.028, 0.075, 0], len: [0.030, 0.019, 0.018], r: 0.0094 },      // 小指
];
// landmarks 的骨頭（每根手指 3 節）
const BONE_IDX = [
  [[1, 2], [2, 3], [3, 4]],
  [[5, 6], [6, 7], [7, 8]],
  [[9, 10], [10, 11], [11, 12]],
  [[13, 14], [14, 15], [15, 16]],
  [[17, 18], [18, 19], [19, 20]],
];
const SKIN = 0xf3b088;
const AUTO_SLEEVE = { open: '#f2b134', fist: '#e0473a', point: '#e0473a', pinch: '#8a5cf0', ya: '#5a6cf0', both: '#6b2fb3' };
const DEFAULT_SLEEVE = '#5d7be8';

let rig = null, root = null, arm = null;
let sleeveMat, cuffMat, skinMat;
const fingerMeshes = [];   // [f][k] capsule
const knuckles = [];       // MCP 小球
const tipCaps = [];
let wristMesh, forearmSkin, sleeve, cuff, cuffRim, light;
let manualSleeve = null, inited = false;

// 目前（平滑後）每節骨頭在手掌座標系的方向
const cur = Array.from({ length: 15 }, () => new THREE.Vector3(0, 1, 0));
const tgt = Array.from({ length: 15 }, () => new THREE.Vector3(0, 1, 0));
const library = {};        // gesture -> Vector3[15]

// 暫存物件（不每幀 new）
const _v = Array.from({ length: 21 }, () => new THREE.Vector3());
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qLive = new THREE.Quaternion();
const _q3 = new THREE.Quaternion(), _qInv = new THREE.Quaternion(), _qTarget = new THREE.Quaternion();
const _UP = new THREE.Vector3(0, 1, 0), _AX = new THREE.Vector3(1, 0, 0), _AZ = new THREE.Vector3(0, 0, 1);
const _pos = new THREE.Vector3(), _posTarget = new THREE.Vector3(), _anchor = new THREE.Vector3();
const _col = new THREE.Color(), _colT = new THREE.Color(), _white = new THREE.Color(1, 1, 1);
let tSec = 0;

function toonGradient() {
  const data = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// landmarks（鏡像座標）→ 鏡頭座標向量（x 右、y 上、z：靠近鏡頭的點 → 往場景裡＝掌心朝場景）
function lmToVec(lm, out, asp) {
  for (let i = 0; i < 21; i++) out[i].set((lm[i].x - .5) * asp, -(lm[i].y - .5), (lm[i].z || 0) * asp);
}
// 由 21 點算手掌座標系；回傳 quaternion，並把 15 節骨頭方向（手掌座標）寫進 outDirs
function solvePalm(P, qOut, outDirs) {
  _X.subVectors(P[5], P[17]).normalize();            // 小指 → 食指
  _Y.subVectors(P[9], P[0]).normalize();             // 手腕 → 中指根
  _Z.crossVectors(_X, _Y).normalize();               // 掌心朝向
  _X.crossVectors(_Y, _Z).normalize();
  _m.makeBasis(_X, _Y, _Z);
  qOut.setFromRotationMatrix(_m);
  _qInv.copy(qOut).invert();
  for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) {
    const [i, j] = BONE_IDX[f][k];
    const d = outDirs[f * 3 + k];
    d.subVectors(P[j], P[i]);
    if (d.lengthSq() < 1e-10) d.set(0, 1, 0);
    d.normalize().applyQuaternion(_qInv);
    if (f > 0) {                                      // 手指不往手背過度反折
      if (d.z < -.3) { d.z = -.3; d.normalize(); }
    }
  }
}

function buildLibrary() {
  const tmpV = Array.from({ length: 21 }, () => new THREE.Vector3());
  const q = new THREE.Quaternion();
  for (const g of ['open', 'fist', 'point', 'pinch', 'ya', 'relax']) {
    const raw = makeFakeHand(g, { tilt: 0 });
    const mir = raw.map(p => ({ x: 1 - p.x, y: p.y, z: p.z }));
    const dirs = Array.from({ length: 15 }, () => new THREE.Vector3());
    lmToVec(mir, tmpV, 4 / 3);
    solvePalm(tmpV, q, dirs);
    library[g] = dirs;
  }
  library.both = library.open;
}

function capsule(r, len, mat) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 5, 12), mat);
  return m;
}

export function createHandRig() {
  if (rig) return rig;
  const grad = toonGradient();
  skinMat = new THREE.MeshToonMaterial({ color: SKIN, gradientMap: grad, emissive: new THREE.Color(SKIN).multiplyScalar(.05) });
  sleeveMat = new THREE.MeshToonMaterial({ color: DEFAULT_SLEEVE, gradientMap: grad, emissive: new THREE.Color(DEFAULT_SLEEVE).multiplyScalar(.1) });
  cuffMat = new THREE.MeshToonMaterial({ color: DEFAULT_SLEEVE, gradientMap: grad, emissive: new THREE.Color(DEFAULT_SLEEVE).multiplyScalar(.12) });

  rig = new THREE.Group(); rig.name = 'handRig';
  root = new THREE.Group(); root.name = 'hand'; root.scale.setScalar(SCALE);
  arm = new THREE.Group(); arm.name = 'arm';
  rig.add(root, arm);

  // 手掌：圓角方塊感（用壓扁的膠囊＋球組合，避免依賴 addons）
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skinMat);
  palm.scale.set(.043, .052, .019); palm.position.copy(PALM_C);
  const palmTop = new THREE.Mesh(new THREE.CapsuleGeometry(.016, .052, 6, 14), skinMat);
  palmTop.rotation.z = Math.PI / 2; palmTop.scale.set(1, 1, .95); palmTop.position.set(.0005, .074, .001);
  const palmLow = new THREE.Mesh(new THREE.CapsuleGeometry(.018, .028, 6, 14), skinMat);
  palmLow.rotation.z = Math.PI / 2; palmLow.position.set(0, .02, .002);
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skinMat);   // 拇指根肉
  thenar.scale.set(.017, .026, .016); thenar.position.set(.022, .032, .008); thenar.rotation.z = -.5;
  root.add(palm, palmTop, palmLow, thenar);

  wristMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skinMat);
  wristMesh.scale.set(.026, .02, .018); wristMesh.position.set(0, .004, .002);
  root.add(wristMesh);

  for (let f = 0; f < 5; f++) {
    const def = FINGER_DEF[f];
    fingerMeshes[f] = [];
    for (let k = 0; k < 3; k++) {
      const r = def.r * (1 - k * .07);
      const m = capsule(r, def.len[k], skinMat);
      root.add(m); fingerMeshes[f].push(m);
    }
    const kn = new THREE.Mesh(new THREE.SphereGeometry(def.r * (f === 0 ? 1.15 : 1.12), 12, 10), skinMat);
    kn.position.fromArray(def.base);
    root.add(kn); knuckles.push(kn);
  }

  // 前臂：一小截皮膚＋長袖＋反摺袖口（鏡頭座標系，逐幀拉長）
  forearmSkin = new THREE.Mesh(new THREE.CylinderGeometry(.021, .023, 1, 14, 1, true).translate(0, .5, 0), skinMat);
  sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.056, .036, 1, 18, 1, false).translate(0, .5, 0), sleeveMat);
  cuff = new THREE.Mesh(new THREE.CylinderGeometry(.043, .041, .034, 18, 1, false).translate(0, .017, 0), cuffMat);
  cuffRim = new THREE.Mesh(new THREE.TorusGeometry(.041, .006, 8, 22), cuffMat);
  arm.add(forearmSkin, sleeve, cuff, cuffRim);

  // 只照亮手的小補光（距離很短，不影響村莊）
  light = new THREE.PointLight(0xfff1e0, .45, 2.2, 2);
  light.position.set(.25, .35, .15);
  rig.add(light);

  rig.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 10; o.castShadow = false; o.receiveShadow = false; } });
  camera.add(rig);

  buildLibrary();
  const start = library.relax;
  for (let i = 0; i < 15; i++) { cur[i].copy(start[i]); tgt[i].copy(start[i]); }
  inited = false;
  applyFingers();
  return rig;
}

export function setSleeveColor(hex) {
  manualSleeve = hex == null ? null : hex;
}

// 依 cur 方向把每節手指擺好（手掌座標系內）
function applyFingers() {
  for (let f = 0; f < 5; f++) {
    const def = FINGER_DEF[f];
    _a.fromArray(def.base);
    for (let k = 0; k < 3; k++) {
      const d = cur[f * 3 + k], L = def.len[k];
      const m = fingerMeshes[f][k];
      _b.copy(_a).addScaledVector(d, L);
      m.position.copy(_a).add(_b).multiplyScalar(.5);
      m.quaternion.setFromUnitVectors(_UP, d);
      _a.copy(_b);
    }
  }
}

function screenToLocal(sx, sy, depth, out) {
  const th = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return out.set((sx * 2 - 1) * depth * th * camera.aspect, -(sy * 2 - 1) * depth * th, -depth);
}

export function updateHandRig(dt) {
  if (!rig) return;
  dt = Math.min(Math.max(dt || 1 / 60, 0), .1);
  tSec += dt;
  const lm = HAND.landmarks;
  const live = !!lm;
  const aim = HAND.aim;

  // 1) 目標手指方向＋手腕旋轉
  if (live) {
    lmToVec(lm, _v, 4 / 3);
    solvePalm(_v, _qLive, tgt);
  } else {
    const g = HAND.gesture && library[HAND.gesture] ? HAND.gesture : 'relax';
    const L = library[g];
    for (let i = 0; i < 15; i++) tgt[i].copy(L[i]);
  }

  // 2) 手掌在畫面上的位置：跟著 aim，但留在右下（手掌靠近準心偏下）
  const sx = clamp(.71 + (aim.x - .5) * .5, .42, .84);
  const sy = clamp(.70 + (aim.y - .5) * .36, .5, .82);
  const dMul = clamp(1.25 / (camera.aspect || 1), 1, 1.8);   // 直拿螢幕窄 → 手放遠一點
  let depth = (DEPTH - clamp(HAND.push, 0, 4) * .012 - (HAND.touchDown ? .03 : 0)) * dMul;
  screenToLocal(sx, sy + Math.sin(tSec * 1.6) * .004, depth, _posTarget);

  // 3) 旋轉：讓手指朝向準心（畫面平面上的 roll）＋往場景前傾
  const asp = camera.aspect || 1;
  const dx = (aim.x - sx) * asp, dy = -(aim.y - sy);
  let roll = Math.atan2(-dx, Math.max(.05, dy));
  roll = clamp(roll * .45, -.3, .55);
  if (live) {
    _q.setFromAxisAngle(_AZ, .18 + roll * .35);
    _q2.setFromAxisAngle(_AX, -.3);
    _qTarget.copy(_q).multiply(_q2).multiply(_q3.setFromAxisAngle(_UP, .35)).multiply(_qLive);
  } else {
    _q.setFromAxisAngle(_AZ, roll);
    _q2.setFromAxisAngle(_AX, -.35 + clamp((.5 - aim.y) * .4, -.2, .2));
    _qTarget.copy(_q).multiply(_q2).multiply(_q3.setFromAxisAngle(_UP, .35 + Math.PI));   // 預設姿勢＝看到右手手背
  }

  // 4) 平滑
  if (!inited) {
    root.quaternion.copy(_qTarget);
    _pos.copy(_posTarget);
    for (let i = 0; i < 15; i++) cur[i].copy(tgt[i]);
    inited = true;
  } else {
    const kq = 1 - Math.exp(-dt * (live ? 12 : 9));
    const kp = 1 - Math.exp(-dt * 14);
    const kf = 1 - Math.exp(-dt * (live ? 18 : 12));
    root.quaternion.slerp(_qTarget, kq);
    _pos.lerp(_posTarget, kp);
    for (let i = 0; i < 15; i++) cur[i].lerp(tgt[i], kf).normalize();
  }
  // 手腕位置 = 手掌中心目標 − 旋轉後的手掌中心偏移
  _c.copy(PALM_C).multiplyScalar(SCALE).applyQuaternion(root.quaternion);
  root.position.copy(_pos).sub(_c);
  applyFingers();

  // 5) 前臂：手腕 → 畫面右下外側的肩膀錨點
  screenToLocal(1.12, 1.45, .26 * dMul, _anchor);
  _a.set(0, -.006, 0).multiplyScalar(SCALE).applyQuaternion(root.quaternion).add(root.position);   // 手腕點
  _d.subVectors(_anchor, _a); const len = _d.length(); _d.divideScalar(len || 1);
  _q.setFromUnitVectors(_UP, _d);
  const skinLen = .03 * SCALE;
  forearmSkin.position.copy(_a); forearmSkin.quaternion.copy(_q); forearmSkin.scale.set(SCALE, skinLen, SCALE);
  _b.copy(_a).addScaledVector(_d, skinLen * .7);
  cuff.position.copy(_b); cuff.quaternion.copy(_q); cuff.scale.setScalar(SCALE);
  cuffRim.position.copy(_b); cuffRim.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(_AX, Math.PI / 2)); cuffRim.scale.setScalar(SCALE);
  _b.addScaledVector(_d, .028 * SCALE);
  sleeve.position.copy(_b); sleeve.quaternion.copy(_q); sleeve.scale.set(SCALE, Math.max(.01, len - skinLen), SCALE);

  // 6) 袖子顏色（手動優先，否則依手勢）
  const want = manualSleeve ?? (HAND.gesture ? AUTO_SLEEVE[HAND.gesture] : null) ?? DEFAULT_SLEEVE;
  _colT.set(want);
  const kc = 1 - Math.exp(-dt * 8);
  sleeveMat.color.lerp(_colT, kc);
  sleeveMat.emissive.copy(sleeveMat.color).multiplyScalar(.06);
  _col.copy(sleeveMat.color).lerp(_white, .3);
  cuffMat.color.copy(_col);
  cuffMat.emissive.copy(_col).multiplyScalar(.06);
}
