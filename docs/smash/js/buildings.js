// buildings.js — B 建築與破壞物理
// 每棟建築由碎塊組成，全部碎塊放在少量全域 InstancedMesh（box / cone / pyr / glow）。
// 碎塊狀態：static（在建築上）、dynamic（飛散）、rest（落地休息）、sink（沉入地面）、group（整截剛體：傾倒/念力/飛行）、rotor（風車扇葉）。
// layout.rot 單位為「弧度」，繞 Y 軸；rot=0 時建築正面朝 +Z（朝玩家）。地面在村莊內 y=0。
import { THREE, scene, bus, rnd, clamp } from './core.js';

export const BUILDING_TYPES = ['tower', 'house', 'windmill', 'barn', 'wall', 'church', 'castle'];

// ───────────────────────── 常數與狀態陣列（SoA，不在每幀配置記憶體） ─────────────────────────
const MAXC = 8000;
const GRAV = -25, BOUNCE = 0.25;
const S_NONE = 0, S_STATIC = 1, S_DYN = 2, S_REST = 3, S_GROUP = 4, S_ROTOR = 5, S_SINK = 6;
const MATS = ['stone', 'wood', 'roof', 'glass'];
const M_STONE = 0, M_WOOD = 1, M_ROOF = 2, M_GLASS = 3;

const px = new Float32Array(MAXC), py = new Float32Array(MAXC), pz = new Float32Array(MAXC);
const qx = new Float32Array(MAXC), qy = new Float32Array(MAXC), qz = new Float32Array(MAXC), qw = new Float32Array(MAXC);
const sx = new Float32Array(MAXC), sy = new Float32Array(MAXC), sz = new Float32Array(MAXC);
const vx = new Float32Array(MAXC), vy = new Float32Array(MAXC), vz = new Float32Array(MAXC);
const wx = new Float32Array(MAXC), wy = new Float32Array(MAXC), wz = new Float32Array(MAXC);
const tm = new Float32Array(MAXC);
const aminY = new Float32Array(MAXC);           // 建造時的 AABB 底（判斷接地）
const ex = new Float32Array(MAXC), ey = new Float32Array(MAXC), ez = new Float32Array(MAXC); // 建造時 AABB 半寬
const crad = new Float32Array(MAXC);            // 碎塊大小半徑
const st = new Uint8Array(MAXC), kd = new Uint8Array(MAXC), mt = new Uint8Array(MAXC);
const ii = new Int32Array(MAXC), bi = new Int16Array(MAXC), pt = new Uint8Array(MAXC), lyr = new Int16Array(MAXC);
const mark = new Int32Array(MAXC), queue = new Int32Array(MAXC);
let stamp = 1;
let N = 0;
let buildings = [];
let groups = [];
let T = 0;
let totalOrig = 0;

// ───────────────────────── 材質與 InstancedMesh ─────────────────────────
const grad = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const matBase = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: grad });
const matGlow = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: grad, emissive: 0xffb347, emissiveIntensity: 0.55 });

const geoBox = new THREE.BoxGeometry(1, 1, 1);
const geoCone = new THREE.ConeGeometry(0.5, 1, 12);
const geoPyr = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); geoPyr.rotateY(Math.PI / 4);
const KINDS = [
  { name: 'box', geo: geoBox, mat: matBase, cap: 6000 },
  { name: 'cone', geo: geoCone, mat: matBase, cap: 300 },
  { name: 'pyr', geo: geoPyr, mat: matBase, cap: 300 },
  { name: 'glow', geo: geoBox, mat: matGlow, cap: 900 },
];
const K = { box: 0, cone: 1, pyr: 2, glow: 3 };
const root = new THREE.Group(); root.name = 'buildings';
scene.add(root);
const meshes = KINDS.map(k => {
  const m = new THREE.InstancedMesh(k.geo, k.mat, k.cap);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.setColorAt(0, new THREE.Color(1, 1, 1));
  m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
  root.add(m);
  return m;
});
const kcount = new Int32Array(KINDS.length);
const dirty = new Uint8Array(KINDS.length);

// 暫存（重用）
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _col = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0), _zAxis = new THREE.Vector3(0, 0, 1);

function writeM(i, mul = 1) {
  const m = meshes[kd[i]], a = m.instanceMatrix.array, o = ii[i] * 16;
  const x = qx[i], y = qy[i], z = qz[i], w = qw[i];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
  const wx2 = w * x2, wy2 = w * y2, wz2 = w * z2;
  const X = sx[i] * mul, Y = sy[i] * mul, Z = sz[i] * mul;
  a[o] = (1 - (yy + zz)) * X; a[o + 1] = (xy + wz2) * X; a[o + 2] = (xz - wy2) * X; a[o + 3] = 0;
  a[o + 4] = (xy - wz2) * Y; a[o + 5] = (1 - (xx + zz)) * Y; a[o + 6] = (yz + wx2) * Y; a[o + 7] = 0;
  a[o + 8] = (xz + wy2) * Z; a[o + 9] = (yz - wx2) * Z; a[o + 10] = (1 - (xx + yy)) * Z; a[o + 11] = 0;
  a[o + 12] = px[i]; a[o + 13] = py[i]; a[o + 14] = pz[i]; a[o + 15] = 1;
  dirty[kd[i]] = 1;
}
function hideM(i) {
  const a = meshes[kd[i]].instanceMatrix.array, o = ii[i] * 16;
  for (let k = 0; k < 16; k++) a[o + k] = 0;
  dirty[kd[i]] = 1;
}
// 旋轉後的盒子在 Y 方向的半高（精準接地）
function yExt(i) {
  const x = qx[i], y = qy[i], z = qz[i], w = qw[i];
  const r10 = 2 * (x * y + w * z), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - w * x);
  return 0.5 * (Math.abs(r10) * sx[i] + Math.abs(r11) * sy[i] + Math.abs(r12) * sz[i]);
}
function randSpin(i, mag) {
  wx[i] = rnd(-mag, mag); wy[i] = rnd(-mag, mag); wz[i] = rnd(-mag, mag);
}

// ───────────────────────── 破壞累計器（合併事件） ─────────────────────────
class Acc {
  constructor() { this.n = 0; this.gn = 0; this.cnt = [0, 0, 0, 0]; this.sum = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; this.cand = []; this.seen = 0; this.blds = new Set(); }
  add(i) {
    this.n++; const m = mt[i]; this.cnt[m]++;
    this.sum[m * 3] += px[i]; this.sum[m * 3 + 1] += py[i]; this.sum[m * 3 + 2] += pz[i];
    this.seen++;
    if (this.cand.length < 8) this.cand.push(new THREE.Vector3(px[i], py[i], pz[i]));
    else if (Math.random() < 8 / this.seen) this.cand[(Math.random() * 8) | 0].set(px[i], py[i], pz[i]);
  }
  emit() {
    for (let m = 0; m < 4; m++) {
      const c = this.cnt[m]; if (!c) continue;
      bus.emit('chunk:break', { pos: new THREE.Vector3(this.sum[m * 3] / c, this.sum[m * 3 + 1] / c, this.sum[m * 3 + 2] / c), material: MATS[m], count: c });
    }
  }
}

// ───────────────────────── 建造器 ─────────────────────────
let P = null; // 目前建築的零件清單（區域座標）
function piece(k, m, color, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0, layer = -1, part = 0, jit = 1) {
  P.push({ k, m, color, x, y, z, w, h, d, ry, rx, rz, layer, part, jit, rotor: false });
  return P[P.length - 1];
}
const pickc = a => a[(Math.random() * a.length) | 0];
const STONE = ['#cfc8b8', '#bdb5a5', '#d9d2c2', '#b1a999', '#c6bfae', '#c2bba4'];
const MOSS = ['#a9b48f', '#9fab86'];
const WOOD = ['#dca96c', '#cf9a5c', '#e5b97f', '#c98d50', '#d8a365'];
const DARKW = ['#8f5e3c', '#7f5235', '#996642'];
const ROOFS = [['#e2604e', '#d4513f', '#ea7058'], ['#e8843f', '#dc7433', '#f0954e'], ['#5b8fd6', '#4c7fc8', '#6a9fe0'], ['#43a7a0', '#389a92', '#52b5ad'], ['#9a6fc6', '#8a60b8', '#a87fd2']];
const BARNR = ['#cf4a3e', '#c04136', '#d95649', '#c84639'];
const PLASTER = ['#f4eddc', '#ece3cf', '#f7f1e3', '#e9dfc9'];
const SAIL = ['#f6eedb', '#efe4cc'];
const GLASS = '#ffe08a';
const stone = () => Math.random() < 0.08 ? pickc(MOSS) : pickc(STONE);

// 一圈磚（圓塔）
function ring(n, R, depth, y, h, layer, part, opts = {}) {
  const off = opts.off ?? 0;
  const w = 2 * R * Math.tan(Math.PI / n) * 1.03;
  const rc = R - depth / 2;
  for (let i = 0; i < n; i++) {
    const a = off + i * Math.PI * 2 / n;
    if (opts.skip && opts.skip(i, a)) continue;
    const col = opts.color ? opts.color() : stone();
    piece(opts.kind ?? K.box, opts.mat ?? M_STONE, col, Math.sin(a) * rc, y + h / 2, Math.cos(a) * rc,
      w * rnd(0.93, 1.03), h * rnd(0.94, 1.0), depth * rnd(0.9, 1.08), a, 0, 0, layer, part);
  }
}
// 一段直線磚牆（沿 x，置中於 cx,cz，旋轉 ry）
function brickRow(len, cx, cz, ry, y, h, depth, layer, part, opts = {}) {
  const cs = Math.cos(ry), sn = Math.sin(ry);
  let s = -len / 2;
  if (opts.half) s -= (opts.bl ?? 1.3) / 2;
  while (s < len / 2 - 0.05) {
    let l = (opts.bl ?? 1.3) * rnd(0.85, 1.15);
    let a = Math.max(s, -len / 2), b = Math.min(s + l, len / 2);
    s += l;
    if (b - a < 0.25) continue;
    const m = (a + b) / 2;
    if (opts.skip && opts.skip(m)) continue;
    const lx = cx + cs * m, lz = cz - sn * m;
    piece(opts.kind ?? K.box, opts.mat ?? M_STONE, opts.color ? opts.color() : stone(), lx, y + h / 2, lz,
      (b - a) - 0.04, h * rnd(0.94, 1), depth * rnd(0.92, 1.06), ry, 0, 0, layer, part);
  }
}

// 錐形/角錐屋頂：一圈圈傾斜的瓦片＋頂尖（n 為每圈片數，n=4 時是四角錐）
function coneRoof(Rb, y0, Hr, rings, cols, part, off = 0) {
  const beta = Math.atan2(Hr, Rb), slope = Math.hypot(Hr, Rb);
  const nR = rings.length, tipT = 0.82;
  for (let k = 0; k < nR; k++) {
    const n = rings[k];
    const t0 = k / nR * tipT, t1 = (k + 1) / nR * tipT, tm = (t0 + t1) / 2;
    const r = Rb * (1 - tm), y = y0 + Hr * tm;
    const w = n === 4 ? 2 * r * 1.08 : 2 * r * Math.tan(Math.PI / n) * 1.12;
    const len = slope * (t1 - t0) * 1.12;
    const o2 = off + (n === 4 ? 0 : (k % 2) * Math.PI / n);
    for (let i = 0; i < n; i++) {
      const a = o2 + i * Math.PI * 2 / n;
      piece(K.box, M_ROOF, cols[(i + k) % 3], Math.sin(a) * (r + 0.08), y + 0.05, Math.cos(a) * (r + 0.08), w, 0.22, len, a, beta, 0, -1, part);
    }
  }
  const rt = Rb * (1 - tipT);
  piece(n4(rings) ? K.pyr : K.cone, M_ROOF, cols[0], 0, y0 + Hr * tipT + (Hr * (1 - tipT)) / 2 + 0.05, 0, rt * 2.3, Hr * (1 - tipT) + 0.3, rt * 2.3, 0, 0, 0, -1, part);
}
const n4 = rings => rings[rings.length - 1] === 4 && rings[0] === 4;

function bTower(o = {}) {
  const R = o.R ?? 2.4, n = o.n ?? 10, h = o.h ?? 0.95, rows = o.rows ?? 11, d = 0.8, part = o.part ?? 0;
  const ox = o.x ?? 0, oz = o.z ?? 0, base = o.y ?? 0;
  const roof = o.roof ?? pickc(ROOFS);
  const sub = P.length;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * Math.PI / n;
    ring(n, R, d, base + r * h, h, r, part, {
      off,
      skip: (i, a) => {
        if (o.noOpen) return false;
        const wa = (r % 2) * Math.PI / n; // 這排正面那塊磚的角度
        const da = Math.abs(Math.atan2(Math.sin(a - wa), Math.cos(a - wa)));
        if (da > Math.PI / n * 0.5) return false;
        if (r === 0 && !o.noDoor) return true;
        return r === Math.round(rows * 0.45) || r === Math.round(rows * 0.75);
      },
    });
  }
  if (!o.noOpen) {
    if (!o.noDoor) piece(K.box, M_WOOD, pickc(DARKW), 0, base + h / 2, R - 0.35, 1.3, h - 0.03, 0.6, 0, 0, 0, 0, part);
    for (const r of [Math.round(rows * 0.45), Math.round(rows * 0.75)]) {
      const a = (r % 2) * Math.PI / n;
      piece(K.glow, M_GLASS, GLASS, Math.sin(a) * (R - 0.35), base + r * h + h / 2, Math.cos(a) * (R - 0.35), 0.8, h * 0.95, 0.55, a, 0, 0, r, part);
    }
  }
  const top0 = base + rows * h;
  // 外凸的托座環＋垛口
  if (!o.noCorbel) ring(n, R + 0.3, 0.9, top0, 0.5, rows, part, { off: 0.1 });
  const top = o.noCorbel ? top0 - 0.5 : top0;
  const nm = o.merlons ?? 7;
  for (let i = 0; i < nm; i++) {
    const a = i * Math.PI * 2 / nm;
    piece(K.box, M_STONE, stone(), Math.sin(a) * (R + 0.05), top + 0.5 + 0.4, Math.cos(a) * (R + 0.05), 0.95, 0.8, 0.65, a, 0, 0, rows + 1, part);
  }
  // 尖屋頂（瓦片一圈圈疊成錐）
  const rc = o.roofCol ?? roof;
  const Hr = R * 2.4;
  coneRoof(R + 0.15, top + 0.4, Hr, o.roofRings ?? [10, 8, 6, 4], rc, part, 0);
  if (!o.noFlag) {
    piece(K.box, M_WOOD, '#7a5134', 0, top + 0.4 + Hr + 0.5, 0, 0.12, 1.4, 0.12, 0, 0, 0, -1, part);
    piece(K.box, M_WOOD, '#f6c945', 0.45, top + 0.4 + Hr + 0.9, 0, 0.8, 0.5, 0.06, 0, 0, 0, -1, part);
  }
  if (ox || oz) for (let k = sub; k < P.length; k++) { P[k].x += ox; P[k].z += oz; }
}

function bHouse() {
  const W = 6, D = 5, roof = pickc(ROOFS);
  const hw = W / 2, hd = D / 2, pd = 0.22;
  // 石地基
  brickRow(W + 0.2, 0, hd - 0.1, 0, 0, 0.45, 0.35, 0, 0, { bl: 2.1 });
  brickRow(W + 0.2, 0, -hd + 0.1, 0, 0, 0.45, 0.35, 0, 0, { bl: 2.1 });
  brickRow(D - 0.4, hw - 0.1, 0, Math.PI / 2, 0, 0.45, 0.35, 0, 0, { bl: 1.8 });
  brickRow(D - 0.4, -hw + 0.1, 0, Math.PI / 2, 0, 0.45, 0.35, 0, 0, { bl: 1.8 });
  // 木板牆：每排每面切 3 段，切點交錯
  const rows = 6, rh = 0.47, y0 = 0.45;
  const woodSet = Math.random() < 0.5 ? WOOD : PLASTER;
  const wm = woodSet === WOOD ? M_WOOD : M_STONE;
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * rh;
    for (const [len, cx, cz, ry] of [[W, 0, hd - pd / 2, 0], [W, 0, -hd + pd / 2, 0], [D - pd * 2, hw - pd / 2, 0, Math.PI / 2], [D - pd * 2, -hw + pd / 2, 0, Math.PI / 2]]) {
      const c1 = (-1 / 6 + (r % 2 ? 0.09 : -0.05) + rnd(-0.04, 0.04)) * len, c2 = (1 / 6 + (r % 2 ? 0.07 : -0.08) + rnd(-0.04, 0.04)) * len;
      const cs = Math.cos(ry), sn = Math.sin(ry);
      for (const [a, b] of [[-len / 2, c1], [c1, c2], [c2, len / 2]]) {
        const m = (a + b) / 2;
        piece(K.box, wm, pickc(woodSet), cx + cs * m, y + rh / 2, cz - sn * m, (b - a) - 0.03, rh - 0.03, pd, ry, 0, 0, r + 1, 0);
      }
    }
  }
  const wallH = y0 + rows * rh; // 3.25
  // 角柱
  for (const [x, z] of [[hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) for (let k = 0; k < 2; k++)
    piece(K.box, M_WOOD, pickc(DARKW), x, y0 + (k + 0.5) * (wallH - y0) / 2, z, 0.34, (wallH - y0) / 2 - 0.02, 0.34, 0, 0, 0, -1, 0);
  // 窗與門
  for (const x of [-1.7, 1.7]) piece(K.glow, M_GLASS, GLASS, x, 1.95, hd + 0.02, 1.0, 0.9, 0.12, 0, 0, 0, -1, 0);
  piece(K.glow, M_GLASS, GLASS, hw + 0.02, 1.95, 0, 0.12, 0.9, 1.0, 0, 0, 0, -1, 0);
  piece(K.glow, M_GLASS, GLASS, -hw - 0.02, 1.95, 0, 0.12, 0.9, 1.0, 0, 0, 0, -1, 0);
  piece(K.box, M_WOOD, pickc(DARKW), 0, 0.45 + 0.85, hd + 0.04, 1.0, 1.7, 0.14, 0, 0, 0, -1, 0);
  // 山牆
  const rise = 2.4, phi = Math.atan2(rise, hw);
  for (const z of [hd - pd / 2, -hd + pd / 2]) for (let k = 0; k < 5; k++) {
    const yy = (k + 0.5) * 0.45, half = hw - yy / Math.tan(phi);
    piece(K.box, wm, pickc(woodSet), 0, wallH + yy, z, half * 2 - 0.05, 0.43, pd, 0, 0, 0, 9 + k, 0);
  }
  // 斜屋頂瓦片
  const slope = Math.hypot(hw, rise) + 0.55, nr = 5, nc = 4, tl = slope / nr, cl = (D + 0.9) / nc;
  const ridgeY = wallH + rise + 0.12;
  for (const side of [1, -1]) for (let j = 0; j < nr; j++) for (let c = 0; c < nc; c++) {
    const s = (j + 0.5) * tl;
    const x = side * Math.cos(phi) * s, y = ridgeY - Math.sin(phi) * s;
    const z = -(D + 0.9) / 2 + (c + 0.5) * cl;
    piece(K.box, M_ROOF, roof[(j + c) % 3], x, y, z, tl + 0.04, 0.2, cl - 0.04, 0, 0, -side * phi, 20 + j, 0);
  }
  piece(K.box, M_ROOF, roof[1], 0, ridgeY + 0.08, -1.4, 0.4, 0.3, 2.9, 0, 0, Math.PI / 4, -1, 0);
  piece(K.box, M_ROOF, roof[1], 0, ridgeY + 0.08, 1.4, 0.4, 0.3, 2.9, 0, 0, Math.PI / 4, -1, 0);
  // 煙囪
  for (let k = 0; k < 4; k++) piece(K.box, M_STONE, stone(), 1.4, wallH + 1.2 + k * 0.55, -1.2, 0.75 * rnd(0.95, 1.05), 0.53, 0.75 * rnd(0.95, 1.05), rnd(-0.05, 0.05), 0, 0, -1, 0);
}

function bWindmill() {
  // 石底座
  for (let r = 0; r < 4; r++) ring(9, 2.4, 0.8, r * 0.8, 0.8, r, 0, { off: (r % 2) * Math.PI / 9, skip: (i) => i === 0 && r < 2 });
  piece(K.box, M_WOOD, pickc(DARKW), 0, 0.8, 2.1, 1.1, 1.6, 0.4, 0, 0, 0, 0, 0);
  // 木塔身（八角，往上變細）
  const rows = 6, h = 0.9;
  for (let r = 0; r < rows; r++) {
    const R = 2.05 - r * 0.11;
    ring(8, R, 0.3, 3.2 + r * h, h, 4 + r, 0, { off: (r % 2) * 0.12, mat: M_WOOD, color: () => pickc(WOOD), skip: (i) => i === 0 && (r === 1 || r === 4) });
  }
  for (const r of [1, 4]) piece(K.glow, M_GLASS, GLASS, 0, 3.2 + r * h + h / 2, 2.05 - r * 0.11 - 0.12, 0.8, 0.8, 0.3, 0, 0, 0, 4 + r, 0);
  const top = 3.2 + rows * h; // 8.6
  const roof = pickc(ROOFS);
  coneRoof(2.15, top - 0.05, 2.6, [9, 6], roof, 0, 0);
  // 扇葉（rotor）
  const hub = { x: 0, y: top + 0.4, z: 2.15 };
  const rp = [];
  rp.push(piece(K.box, M_WOOD, pickc(DARKW), hub.x, hub.y, hub.z, 0.8, 0.8, 0.7));
  for (let k = 0; k < 4; k++) {
    const th = k * Math.PI / 2 + Math.PI / 4;
    const dx = Math.sin(th), dy = Math.cos(th), qx_ = Math.cos(th), qy_ = -Math.sin(th);
    rp.push(piece(K.box, M_WOOD, pickc(DARKW), hub.x + dx * 2.9, hub.y + dy * 2.9, hub.z + 0.15, 0.24, 5.6, 0.24, 0, 0, -th));
    for (let j = 0; j < 3; j++) {
      const s = 1.35 + j * 1.45;
      rp.push(piece(K.box, M_WOOD, pickc(SAIL), hub.x + dx * s + qx_ * 0.62, hub.y + dy * s + qy_ * 0.62, hub.z + 0.12, 1.0, 1.35, 0.07, 0, 0, -th));
    }
  }
  for (const p of rp) p.rotor = true;
  return { hub };
}

function bBarn() {
  const W = 7, D = 9, hw = W / 2, hd = D / 2, bh = 2, bd = 0.25;
  const wallH = 4;
  // 垂直木板，上下兩段
  for (let row = 0; row < 2; row++) {
    const y = row * bh + bh / 2;
    for (let i = 0; i < 7; i++) {
      const x = -3 + i;
      // 前面（門）
      if (!(row === 0 && Math.abs(x) <= 1)) piece(K.box, M_WOOD, pickc(BARNR), x, y, hd - bd / 2, 0.97, bh - 0.03, bd, 0, 0, 0, row, 0);
      piece(K.box, M_WOOD, pickc(BARNR), x, y, -hd + bd / 2, 0.97, bh - 0.03, bd, 0, 0, 0, row, 0);
    }
    for (let i = 0; i < 9; i++) {
      const z = -4 + i;
      piece(K.box, M_WOOD, pickc(BARNR), hw - bd / 2, y, z, bd, bh - 0.03, 0.97, 0, 0, 0, row, 0);
      piece(K.box, M_WOOD, pickc(BARNR), -hw + bd / 2, y, z, bd, bh - 0.03, 0.97, 0, 0, 0, row, 0);
    }
  }
  // 白色角邊
  for (const [x, z] of [[hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) for (let k = 0; k < 2; k++)
    piece(K.box, M_WOOD, '#f3eee3', x, k * bh + bh / 2, z, 0.35, bh - 0.02, 0.35, 0, 0, 0, -1, 0);
  // 門＋白色 X
  for (const x of [-0.78, 0.78]) {
    piece(K.box, M_WOOD, pickc(BARNR), x, 1.0, hd - 0.05, 1.5, 1.95, 0.22, 0, 0, 0, 0, 0);
    piece(K.box, M_WOOD, '#f3eee3', x, 1.0, hd + 0.08, 0.16, 2.3, 0.06, 0, 0, x > 0 ? 0.65 : -0.65, -1, 0);
  }
  // 山牆（隨折線屋頂形狀）
  const knee = { x: 2.3, y: 5.6 }, ridge = 6.7;
  const halfAt = y => y < knee.y ? hw + (knee.x - hw) * (y - wallH) / (knee.y - wallH) : knee.x * (ridge - y) / (ridge - knee.y);
  for (const z of [hd - bd / 2, -hd + bd / 2]) for (let k = 0; k < 5; k++) {
    const yy = wallH + (k + 0.5) * 0.52;
    if (z > 0 && k === 2) {
      const hw2 = halfAt(yy);
      piece(K.box, M_WOOD, pickc(BARNR), -(hw2 + 0.55) / 2, yy, z, hw2 - 0.55, 0.5, bd, 0, 0, 0, 2 + k, 0);
      piece(K.box, M_WOOD, pickc(BARNR), (hw2 + 0.55) / 2, yy, z, hw2 - 0.55, 0.5, bd, 0, 0, 0, 2 + k, 0);
      piece(K.glow, M_GLASS, GLASS, 0, yy, z + 0.02, 1.0, 0.5, 0.2, 0, 0, 0, -1, 0);
      continue;
    }
    piece(K.box, M_WOOD, pickc(BARNR), 0, yy, z, halfAt(yy) * 2 - 0.05, 0.5, bd, 0, 0, 0, 2 + k, 0);
  }
  // 折線屋頂
  const roof = ['#6c7a8c', '#5f6d80', '#788699'];
  const segs = [[{ x: hw + 0.35, y: wallH - 0.25 }, knee], [knee, { x: 0, y: ridge + 0.1 }]];
  const nc = 4, cl = (D + 0.8) / nc;
  for (const side of [1, -1]) for (let s = 0; s < 2; s++) {
    const [a, b] = segs[s];
    const ax = a.x, ay = a.y, bx = b.x, by = b.y;
    const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, ax - bx);
    for (let j = 0; j < 2; j++) for (let c = 0; c < nc; c++) {
      const t = (j + 0.5) / 2;
      const x = side * (ax + (bx - ax) * t), y = ay + (by - ay) * t + 0.12;
      const z = -(D + 0.8) / 2 + (c + 0.5) * cl;
      piece(K.box, M_ROOF, roof[(j + c + s) % 3], x, y, z, len / 2 + 0.08, 0.2, cl - 0.04, 0, 0, -side * ang, 10 + s * 2 + j, 0);
    }
  }
}

function bWall() {
  const L = 12, rows = 4, h = 0.8, d = 1.0;
  const third = L / 3;
  for (let r = 0; r < rows; r++) {
    for (let p = 0; p < 3; p++) {
      brickRow(third, -L / 2 + third * (p + 0.5), 0, 0, r * h, h, d, r, p, { bl: 1.35, half: r % 2 === 1 });
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = -L / 2 + 1 + i * 2;
    piece(K.box, M_STONE, stone(), x, rows * h + 0.35, 0, 1.0, 0.7, d * 0.95, 0, 0, 0, rows, Math.min(2, Math.floor((x + L / 2) / third)));
  }
}

function bChurch() {
  const W = 6, D = 9, hw = W / 2, hd = D / 2, t = 0.55;
  // 中殿牆（part 0）
  for (let r = 0; r < 3; r++) {
    const y = r * 1.33;
    brickRow(W, 0, -hd + t / 2, 0, y, 1.3, t, r, 0, { bl: 2.0, color: () => pickc(PLASTER), half: r % 2 });
    brickRow(W, 0, hd - t / 2, 0, y, 1.3, t, r, 0, { bl: 2.0, color: () => pickc(PLASTER), half: r % 2 });
    brickRow(D - t * 2, hw - t / 2, 0, Math.PI / 2, y, 1.3, t, r, 0, { bl: 2.05, color: () => pickc(PLASTER), half: r % 2 });
    brickRow(D - t * 2, -hw + t / 2, 0, Math.PI / 2, y, 1.3, t, r, 0, { bl: 2.05, color: () => pickc(PLASTER), half: r % 2 });
  }
  const wallH = 4;
  for (const z of [-1.8, 1.4]) for (const s of [1, -1]) piece(K.glow, M_GLASS, '#9fd0ff', s * (hw + 0.02), 2.2, z, 0.12, 1.5, 0.8, 0, 0, 0, -1, 0);
  const roof = pickc(ROOFS);
  const rise = 3.0, phi = Math.atan2(rise, hw), slope = Math.hypot(hw, rise) + 0.5, nr = 3, nc = 5, tl = slope / nr, cl = (D + 0.6) / nc;
  const ridgeY = wallH + rise + 0.12;
  for (const side of [1, -1]) for (let j = 0; j < nr; j++) for (let c = 0; c < nc; c++) {
    const s = (j + 0.5) * tl;
    piece(K.box, M_ROOF, roof[(j + c) % 3], side * Math.cos(phi) * s, ridgeY - Math.sin(phi) * s, -(D + 0.6) / 2 + (c + 0.5) * cl, tl + 0.04, 0.22, cl - 0.04, 0, 0, -side * phi, 10 + j, 0);
  }
  for (const z of [hd - t / 2, -hd + t / 2]) for (let k = 0; k < 3; k++) {
    const yy = (k + 0.5) * 0.95, half = hw - yy / Math.tan(phi);
    piece(K.box, M_STONE, pickc(PLASTER), 0, wallH + yy, z, half * 2 - 0.05, 0.93, t, 0, 0, 0, 3 + k, 0);
  }
  // 鐘樓（part 1），在正面
  const tz = hd + 1.6, S = 3.2, bt = 0.8;
  const rowsT = 8;
  for (let r = 0; r < rowsT; r++) {
    const y = r * 1.0, belfry = r === 5 || r === 6;
    for (const [cx, cz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) piece(K.box, M_STONE, pickc(PLASTER), cx * (S / 2 - bt / 2), y + 0.5, tz + cz * (S / 2 - bt / 2), bt, 0.98, bt, 0, 0, 0, r, 1);
    if (belfry) continue;
    for (const [cx, cz, ry] of [[0, 1, 0], [0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2]]) {
      if (r < 2 && cz === 1) continue;
      piece(K.box, M_STONE, pickc(PLASTER), cx * (S / 2 - 0.25), y + 0.5, tz + cz * (S / 2 - 0.25), S - bt * 2 + 0.02, 0.98, 0.5, ry, 0, 0, r, 1);
    }
  }
  piece(K.box, M_WOOD, pickc(DARKW), 0, 1.0, tz + S / 2 - 0.2, 1.5, 2.0, 0.4, 0, 0, 0, 0, 1);
  piece(K.box, M_WOOD, pickc(DARKW), 0, 5.0, tz, S - 0.1, 0.3, S - 0.1, 0, 0, 0, -1, 1);
  piece(K.glow, M_GLASS, '#ffd25a', 0, 5.75, tz, 1.0, 1.2, 1.0, 0, 0, 0, -1, 1);
  const tTop = rowsT * 1.0;
  const sp0 = P.length;
  coneRoof(S / 2 + 0.25, tTop, 4.6, [4, 4], roof, 1, 0);
  for (let k = sp0; k < P.length; k++) P[k].z += tz;
  piece(K.box, M_WOOD, '#f2c94c', 0, tTop + 5.2, tz, 0.16, 1.3, 0.16, 0, 0, 0, -1, 1);
  piece(K.box, M_WOOD, '#f2c94c', 0, tTop + 5.4, tz, 0.7, 0.16, 0.16, 0, 0, 0, -1, 1);
}

function bCastle() {
  const TX = 8.5, TZ = 7;
  let part = 0;
  for (const [x, z] of [[TX, TZ], [-TX, TZ], [TX, -TZ], [-TX, -TZ]]) {
    bTower({ x, z, R: 1.9, n: 7, rows: 6, h: 1.05, merlons: 5, roofRings: [7, 5], noCorbel: true, part: part++, noOpen: true, noFlag: z > 0, roofCol: ROOFS[4] });
  }
  const H = 4, rows = 3, rh = H / rows, d = 1.1;
  // 前後牆
  for (const [z, gate] of [[TZ, true], [-TZ, false]]) {
    const len = TX * 2 - 3.4;
    for (let r = 0; r < rows; r++) brickRow(len, 0, z, 0, r * rh, rh, d, r, part, { bl: 2.0, half: r % 2, skip: gate && r < 2 ? (m => Math.abs(m) < 1.4) : null });
    for (let i = 0; i < 4; i++) piece(K.box, M_STONE, stone(), -len / 2 + 1.4 + i * (len - 2.8) / 3, H + 0.35, z, 1.0, 0.7, d * 0.95, 0, 0, 0, rows, part);
    if (gate) {
      piece(K.box, M_WOOD, pickc(DARKW), 0, 1.33, z + 0.1, 2.7, 2.66, 0.5, 0, 0, 0, -1, part);
    }
    part++;
  }
  // 左右牆
  for (const x of [TX, -TX]) {
    const len = TZ * 2 - 3.4;
    for (let r = 0; r < rows; r++) brickRow(len, x, 0, Math.PI / 2, r * rh, rh, d, r, part, { bl: 2.0, half: r % 2 });
    for (let i = 0; i < 3; i++) piece(K.box, M_STONE, stone(), x, H + 0.35, -len / 2 + 1.4 + i * (len - 2.8) / 2, 1.0, 0.7, d * 0.95, Math.PI / 2, 0, 0, rows, part);
    part++;
  }
  // 主堡
  bTower({ x: 0, z: -2, R: 2.6, n: 8, rows: 4, h: 1.6, merlons: 5, roofRings: [7, 5], part: part++, noDoor: true, roofCol: ROOFS[0] });
}

// ───────────────────────── 建築完成：轉世界座標、鄰接、樓層 ─────────────────────────
function finalize(item, extra) {
  const id = buildings.length;
  const s = item.scale ?? 1, rot = item.rot ?? 0;
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const qB = new THREE.Quaternion().setFromAxisAngle(_up, rot);
  const i0 = N;
  const rotorIdx = [];
  const rotorLocal = [];
  for (const p of P) {
    if (N >= MAXC || kcount[p.k] >= KINDS[p.k].cap) { console.warn('[buildings] 碎塊容量不足'); break; }
    const i = N++;
    const lx = p.x * s, lyv = p.y * s, lz = p.z * s;
    px[i] = cs * lx + sn * lz; py[i] = lyv; pz[i] = -sn * lx + cs * lz;
    px[i] += item.x; pz[i] += item.z;
    _e.set(p.rx, p.ry, p.rz, 'YXZ'); _q.setFromEuler(_e);
    const lq = _q.clone();
    _q.premultiply(qB);
    qx[i] = _q.x; qy[i] = _q.y; qz[i] = _q.z; qw[i] = _q.w;
    sx[i] = p.w * s; sy[i] = p.h * s; sz[i] = p.d * s;
    vx[i] = vy[i] = vz[i] = wx[i] = wy[i] = wz[i] = 0; tm[i] = 0;
    kd[i] = p.k; ii[i] = kcount[p.k]++; mt[i] = p.m; bi[i] = id; pt[i] = p.part; lyr[i] = p.layer;
    st[i] = p.rotor ? S_ROTOR : S_STATIC;
    // AABB 半寬
    const x = qx[i], y = qy[i], z = qz[i], w = qw[i];
    const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - w * z), r02 = 2 * (x * z + w * y);
    const r10 = 2 * (x * y + w * z), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - w * x);
    const r20 = 2 * (x * z - w * y), r21 = 2 * (y * z + w * x), r22 = 1 - 2 * (x * x + y * y);
    const hx = sx[i] / 2, hy = sy[i] / 2, hz = sz[i] / 2;
    ex[i] = Math.abs(r00) * hx + Math.abs(r01) * hy + Math.abs(r02) * hz;
    ey[i] = Math.abs(r10) * hx + Math.abs(r11) * hy + Math.abs(r12) * hz;
    ez[i] = Math.abs(r20) * hx + Math.abs(r21) * hy + Math.abs(r22) * hz;
    aminY[i] = py[i] - ey[i];
    crad[i] = Math.cbrt(sx[i] * sy[i] * sz[i]) * 0.5;
    // 顏色
    _col.set(p.color);
    if (p.jit) _col.offsetHSL(rnd(-0.01, 0.01), rnd(-0.04, 0.04), rnd(-0.045, 0.045));
    const ca = meshes[p.k].instanceColor.array, co = ii[i] * 3;
    ca[co] = _col.r; ca[co + 1] = _col.g; ca[co + 2] = _col.b;
    if (p.rotor) {
      rotorIdx.push(i);
      rotorLocal.push([(p.x - extra.hub.x) * s, (p.y - extra.hub.y) * s, (p.z - extra.hub.z) * s, lq]);
    }
    writeM(i);
  }
  const i1 = N, n = i1 - i0;
  // 包圍盒
  const box = new THREE.Box3();
  let top = 0, rad = 0;
  for (let i = i0; i < i1; i++) {
    box.expandByPoint(_v.set(px[i] - ex[i], py[i] - ey[i], pz[i] - ez[i]));
    box.expandByPoint(_v.set(px[i] + ex[i], py[i] + ey[i], pz[i] + ez[i]));
    top = Math.max(top, py[i] + ey[i]);
    rad = Math.max(rad, Math.hypot(px[i] - item.x, pz[i] - item.z) + Math.max(ex[i], ez[i]));
  }
  // 鄰接（AABB 重疊，含 6cm 容差）
  const lists = [];
  for (let a = 0; a < n; a++) lists.push([]);
  const tol = 0.15;
  for (let a = 0; a < n; a++) {
    const A = i0 + a; if (st[A] !== S_STATIC) continue;
    for (let b = a + 1; b < n; b++) {
      const Bc = i0 + b; if (st[Bc] !== S_STATIC) continue;
      if (Math.abs(px[A] - px[Bc]) > ex[A] + ex[Bc] + tol) continue;
      if (Math.abs(py[A] - py[Bc]) > ey[A] + ey[Bc] + tol) continue;
      if (Math.abs(pz[A] - pz[Bc]) > ez[A] + ez[Bc] + tol) continue;
      lists[a].push(Bc); lists[b].push(A);
    }
  }
  const adjStart = new Int32Array(n + 1);
  let tot = 0;
  for (let a = 0; a < n; a++) { adjStart[a] = tot; tot += lists[a].length; }
  adjStart[n] = tot;
  const adj = new Int32Array(tot);
  for (let a = 0, k = 0; a < n; a++) for (const v of lists[a]) adj[k++] = v;
  // 分部與樓層
  const partMap = new Map();
  for (let i = i0; i < i1; i++) {
    if (st[i] !== S_STATIC) continue;
    if (!partMap.has(pt[i])) partMap.set(pt[i], { id: pt[i], layers: new Map() });
    if (lyr[i] < 0) continue;
    const L = partMap.get(pt[i]).layers;
    if (!L.has(lyr[i])) L.set(lyr[i], { id: lyr[i], idx: [], y0: 1e9, y1: -1e9, cx: 0, cz: 0, R: 0 });
    const l = L.get(lyr[i]);
    l.idx.push(i); l.y0 = Math.min(l.y0, py[i] - ey[i]); l.y1 = Math.max(l.y1, py[i] + ey[i]); l.cx += px[i]; l.cz += pz[i];
  }
  const parts = [];
  for (const p of partMap.values()) {
    const arr = [...p.layers.values()].sort((a, b) => a.y0 - b.y0);
    for (const l of arr) {
      l.cx /= l.idx.length; l.cz /= l.idx.length;
      for (const i of l.idx) l.R = Math.max(l.R, Math.hypot(px[i] - l.cx, pz[i] - l.cz) + 0.3);
      l.orig = l.idx.length;
      l.ox = Float32Array.from(l.idx.map(i => px[i])); l.oz = Float32Array.from(l.idx.map(i => pz[i]));
    }
    parts.push({ id: p.id, layers: arr });
  }
  const b = {
    id, type: item.type, x: item.x, z: item.z, rot, s, i0, i1, orig: n, alive: n, box, top,
    center: new THREE.Vector3(item.x, top / 2, item.z), radius: rad, health: 1, destroyed: false,
    adjStart, adj, parts, rotor: null, anchors: null,
  };
  if (rotorIdx.length) {
    const hub = extra.hub;
    const hw = new THREE.Vector3(cs * hub.x * s + sn * hub.z * s + item.x, hub.y * s, -sn * hub.x * s + cs * hub.z * s + item.z);
    const g = makeGroup(rotorIdx, 'rotor', b);
    g.G.copy(hw); g.qB = qB.clone(); g.ang = rnd(0, 6); g.spin = 1.1;
    for (let k = 0; k < rotorIdx.length; k++) {
      const [lx, ly2, lz, lq] = rotorLocal[k];
      g.lx[k] = lx; g.ly[k] = ly2; g.lz[k] = lz;
      g.lq[k * 4] = lq.x; g.lq[k * 4 + 1] = lq.y; g.lq[k * 4 + 2] = lq.z; g.lq[k * 4 + 3] = lq.w;
      st[rotorIdx[k]] = S_ROTOR;
    }
    b.rotor = g;
    const R = 6;
    box.expandByPoint(_v.set(hw.x - R, hw.y - R, hw.z - R)); box.expandByPoint(_v.set(hw.x + R, hw.y + R, hw.z + R));
    b.anchors = [];
    for (let i = i0; i < i1; i++) if (st[i] === S_STATIC && py[i] > hw.y - 2.4) b.anchors.push(i);
  }
  buildings.push(b);
  totalOrig += n;
  return b;
}

// ───────────────────────── 群組（剛體：傾倒 / 自由飛行 / 念力 / 扇葉） ─────────────────────────
function makeGroup(idx, mode, b) {
  const n = idx.length;
  const g = {
    mode, b, idx: Int32Array.from(idx), n,
    lx: new Float32Array(n), ly: new Float32Array(n), lz: new Float32Array(n), lq: new Float32Array(n * 4),
    G: new THREE.Vector3(), Q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(),
    P: new THREE.Vector3(), axis: new THREE.Vector3(), theta: 0, omega: 0, pvy: 0, pyT: 0, H: 1,
    target: new THREE.Vector3(), prevG: new THREE.Vector3(), estV: new THREE.Vector3(), thrown: false, alive: true, age: 0, minLY: 0,
  };
  for (const i of idx) st[i] = S_GROUP;
  groups.push(g);
  return g;
}
// 由目前世界位置建立局部座標（Q = identity）
function groupFromWorld(idx, mode, b) {
  const g = makeGroup(idx, mode, b);
  let cx = 0, cy = 0, cz = 0;
  for (const i of idx) { cx += px[i]; cy += py[i]; cz += pz[i]; }
  cx /= idx.length; cy /= idx.length; cz /= idx.length;
  g.G.set(cx, cy, cz); g.Q.identity();
  let minLY = 0;
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k];
    g.lx[k] = px[i] - cx; g.ly[k] = py[i] - cy; g.lz[k] = pz[i] - cz;
    g.lq[k * 4] = qx[i]; g.lq[k * 4 + 1] = qy[i]; g.lq[k * 4 + 2] = qz[i]; g.lq[k * 4 + 3] = qw[i];
    minLY = Math.min(minLY, g.ly[k] - ey[i]);
  }
  g.minLY = minLY;
  g.prevG.copy(g.G); g.target.copy(g.G);
  return g;
}
function startTip(g, dirX, dirZ, pivotX, pivotY, pivotZ, pyT, omega0) {
  g.mode = 'tip';
  g.P.set(pivotX, pivotY, pivotZ);
  g.axis.set(dirZ, 0, -dirX).normalize(); // up × dir
  g.theta = 0; g.omega = omega0; g.pvy = 0; g.pyT = pyT;
  let top = -1e9;
  for (let k = 0; k < g.n; k++) top = Math.max(top, g.G.y + g.ly[k]);
  g.H = Math.max(1.5, top - pivotY);
}
function groupWorld(g) {
  const Q = g.Q;
  let minY = 1e9, minK = 0;
  for (let k = 0; k < g.n; k++) {
    const i = g.idx[k];
    _v.set(g.lx[k], g.ly[k], g.lz[k]).applyQuaternion(Q);
    px[i] = g.G.x + _v.x; py[i] = g.G.y + _v.y; pz[i] = g.G.z + _v.z;
    _q2.set(g.lq[k * 4], g.lq[k * 4 + 1], g.lq[k * 4 + 2], g.lq[k * 4 + 3]).premultiply(Q);
    qx[i] = _q2.x; qy[i] = _q2.y; qz[i] = _q2.z; qw[i] = _q2.w;
    writeM(i);
    if (g.mode !== 'rotor' && g.mode !== 'grab') {
      const b = py[i] - yExt(i);
      if (b < minY) { minY = b; minK = k; }
    }
  }
  _gMinY = minY; _gMinK = minK;
}
let _gMinY = 0, _gMinK = 0;
function shatter(g, impact, doDamage = true) {
  if (!g.alive) return;
  g.alive = false;
  const acc = new Acc();
  const speed = g.v.length() + g.w.length() * 2;
  const sp = 1.5 + speed * 0.12;
  for (let k = 0; k < g.n; k++) {
    const i = g.idx[k];
    if (st[i] !== S_GROUP) continue;
    st[i] = S_DYN;
    const rx = px[i] - g.G.x, ry = py[i] - g.G.y, rz = pz[i] - g.G.z;
    vx[i] = g.v.x + (g.w.y * rz - g.w.z * ry) + rnd(-sp, sp);
    vy[i] = g.v.y + (g.w.z * rx - g.w.x * rz) + rnd(0, sp * 1.2);
    vz[i] = g.v.z + (g.w.x * ry - g.w.y * rx) + rnd(-sp, sp);
    if (vy[i] < -4) vy[i] *= 0.5;
    randSpin(i, 4 + speed * 0.3);
    acc.add(i);
  }
  acc.emit();
  if (g.n >= 25) bus.emit('shake', { amount: Math.min(0.55, g.n / 220) });
  if (doDamage && impact) {
    const f = clamp(speed * (g.thrown ? 0.9 : 0.6), 6, 22);
    damageSphere(impact, 2.5 + Math.sqrt(g.n) * 0.28 + (g.thrown ? 1 : 0), f, { internal: true });
  }
}
function updateGroup(g, dt) {
  g.age += dt;
  if (g.mode === 'rotor') {
    g.ang += g.spin * dt;
    _q3.setFromAxisAngle(_zAxis, g.ang);
    g.Q.copy(g.qB).multiply(_q3);
    groupWorld(g);
    return;
  }
  if (g.mode === 'grab') {
    // 輕微晃動＋依移動方向傾斜
    g.estV.subVectors(g.G, g.prevG).divideScalar(Math.max(dt, 1e-3));
    g.prevG.copy(g.G);
    _e.set(Math.sin(T * 3.1) * 0.05 + clamp(g.estV.z * 0.02, -0.3, 0.3), Math.sin(T * 1.7) * 0.06, Math.sin(T * 2.3) * 0.05 - clamp(g.estV.x * 0.02, -0.3, 0.3));
    _q3.setFromEuler(_e);
    g.Q.slerp(_q3, 1 - Math.exp(-6 * dt));
    groupWorld(g);
    return;
  }
  if (g.mode === 'tip') {
    let dy = 0;
    if (g.P.y > g.pyT) {
      g.pvy += GRAV * dt;
      const ny = Math.max(g.pyT, g.P.y + g.pvy * dt);
      dy = ny - g.P.y; g.P.y = ny;
      if (ny === g.pyT) g.pvy = 0;
    }
    g.G.y += dy;
    const alpha = (1.5 * -GRAV / g.H) * Math.sin(g.theta + 0.12);
    g.omega += alpha * dt;
    const dth = g.omega * dt;
    g.theta += dth;
    _q3.setFromAxisAngle(g.axis, dth);
    _v.subVectors(g.G, g.P).applyQuaternion(_q3);
    g.G.addVectors(g.P, _v);
    g.Q.premultiply(_q3);
    if (g.theta > 1.0) {
      g.mode = 'free';
      _v2.copy(g.axis).multiplyScalar(g.omega);
      _v.subVectors(g.G, g.P);
      g.v.crossVectors(_v2, _v); g.v.y += g.pvy;
      g.w.copy(_v2);
    }
  } else if (g.mode === 'free') {
    g.v.y += GRAV * dt;
    g.G.addScaledVector(g.v, dt);
    const wl = g.w.length();
    if (wl > 1e-5) { _v.copy(g.w).divideScalar(wl); _q3.setFromAxisAngle(_v, wl * dt); g.Q.premultiply(_q3); }
  }
  groupWorld(g);
  const minY = _gMinY, minK = _gMinK;
  const li = g.idx[minK];
  if (minY < 0.02) {
    shatter(g, _v3.set(px[li], Math.max(0.3, py[li]), pz[li]));
    return;
  }
  // 撞到別棟建築
  if (g.age > 0.15) {
    for (const b of buildings) {
      if (b === g.b && !g.thrown) continue;
      if (b.alive <= 0) continue;
      const tx = g.mode === 'free' && g.thrown ? g.G.x : px[li], ty = g.mode === 'free' && g.thrown ? g.G.y : py[li], tz = g.mode === 'free' && g.thrown ? g.G.z : pz[li];
      if (ty > b.top) continue;
      const d = Math.hypot(tx - b.x, tz - b.z);
      if (d < b.radius * 0.75) { shatter(g, _v3.set(tx, ty, tz)); return; }
    }
  }
  if (g.age > 12) shatter(g, null, false);
}

// ───────────────────────── 結構：樓層斷裂＋支撐 ─────────────────────────
function detach(i, svx, svy, svz, acc, spin = 6) {
  const b = buildings[bi[i]];
  if (st[i] === S_STATIC) b.alive--;
  st[i] = S_DYN;
  vx[i] = svx; vy[i] = svy; vz[i] = svz;
  randSpin(i, spin);
  if (acc) acc.add(i);
}
// 傾倒支點下方殘樁的高度
function stumpTop(b, part, belowY, x, z) {
  let top = 0;
  for (let i = b.i0; i < b.i1; i++) {
    if (st[i] !== S_STATIC || (part >= 0 && pt[i] !== part) || py[i] > belowY) continue;
    if (Math.hypot(px[i] - x, pz[i] - z) > 1.6) continue;
    top = Math.max(top, py[i] + ey[i]);
  }
  return top;
}
function structural(b, cx, cz, acc) {
  let collapsed = false;
  // 1) 樓層斷裂：某層剩不到 6 成 → 該層以上整截剛體傾倒（取破壞最嚴重的那層）
  for (const part of b.parts) {
    let L = null, worst = 1;
    for (const l of part.layers) {
      if (l.orig < 4) continue;
      let cnt = 0;
      for (const i of l.idx) if (st[i] === S_STATIC) cnt++;
      const f = cnt / l.orig;
      if (f < 0.6 && (!L || f < worst - 0.02)) { worst = f; L = l; }
    }
    if (!L) continue;
    {
      const cutY = (L.y0 + L.y1) / 2;
      const above = [];
      for (let i = b.i0; i < b.i1; i++) if (st[i] === S_STATIC && pt[i] === part.id && py[i] > cutY && lyr[i] !== L.id) above.push(i);
      if (!above.length) continue;
      // 缺口方向
      let hx = 0, hz = 0, hn = 0;
      for (let k = 0; k < L.idx.length; k++) if (st[L.idx[k]] !== S_STATIC) { hx += L.ox[k]; hz += L.oz[k]; hn++; }
      let dx = 0, dz = 0;
      if (hn) { dx = hx / hn - L.cx; dz = hz / hn - L.cz; }
      if (Math.hypot(dx, dz) < L.R * 0.2) {
        if (cx !== undefined) { dx = cx - L.cx; dz = cz - L.cz; }
        if (Math.hypot(dx, dz) < 0.1) { const a = rnd(0, 6.28); dx = Math.sin(a); dz = Math.cos(a); }
      }
      const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
      // 斷裂層剩下的碎掉
      for (const i of L.idx) if (st[i] === S_STATIC) {
        const ox = px[i] - L.cx, oz = pz[i] - L.cz, ol = Math.hypot(ox, oz) || 1;
        detach(i, ox / ol * rnd(1, 3) + dx * 2, rnd(0, 2), oz / ol * rnd(1, 3) + dz * 2, acc);
      }
      // 上半截底部少量碎屑掉落（裂開感）
      const grp = [];
      for (const i of above) {
        if (py[i] < L.y1 + 1.0 && Math.random() < 0.2) detach(i, rnd(-1.5, 1.5) + dx * 2, rnd(0, 1.5), rnd(-1.5, 1.5) + dz * 2, acc);
        else grp.push(i);
      }
      if (grp.length < 4) { for (const i of grp) detach(i, rnd(-1, 1), 0, rnd(-1, 1), acc); continue; }
      for (const i of grp) b.alive--;
      acc.gn += grp.length;
      const g = groupFromWorld(grp, 'tip', b);
      let gb = 1e9; for (const i of grp) gb = Math.min(gb, py[i] - ey[i]);
      // 鉸鏈在缺口對面（還連著的那側），上半截往缺口方向倒
      const pX = L.cx - dx * L.R * 0.75, pZ = L.cz - dz * L.R * 0.75;
      startTip(g, dx, dz, pX, gb, pZ, Math.min(gb, stumpTop(b, part.id, cutY, pX, pZ)), rnd(0.6, 0.9));
      collapsed = true;
    }
  }
  // 2) 支撐：從接地碎塊往上/側邊走，走不到的就掉
  stamp++;
  let qh = 0, qt = 0;
  for (let i = b.i0; i < b.i1; i++) if (st[i] === S_STATIC && aminY[i] < 0.1) { mark[i] = stamp; queue[qt++] = i; }
  while (qh < qt) {
    const c = queue[qh++];
    const a = c - b.i0;
    for (let k = b.adjStart[a]; k < b.adjStart[a + 1]; k++) {
      const nb = b.adj[k];
      if (st[nb] === S_STATIC && mark[nb] !== stamp && py[nb] >= py[c] - 0.15) { mark[nb] = stamp; queue[qt++] = nb; }
    }
  }
  stamp++;
  const supported = stamp - 1;
  for (let s0 = b.i0; s0 < b.i1; s0++) {
    if (st[s0] !== S_STATIC || mark[s0] === supported || mark[s0] === stamp) continue;
    // 未支撐連通塊
    const comp = [];
    qh = 0; qt = 0; queue[qt++] = s0; mark[s0] = stamp;
    while (qh < qt) {
      const c = queue[qh++]; comp.push(c);
      const a = c - b.i0;
      for (let k = b.adjStart[a]; k < b.adjStart[a + 1]; k++) {
        const nb = b.adj[k];
        if (st[nb] === S_STATIC && mark[nb] !== supported && mark[nb] !== stamp) { mark[nb] = stamp; queue[qt++] = nb; }
      }
    }
    if (comp.length >= 6) {
      for (const i of comp) b.alive--;
      acc.gn += comp.length;
      const g = groupFromWorld(comp, 'tip', b);
      let dx = g.G.x - (cx ?? g.G.x + rnd(-1, 1)), dz = g.G.z - (cz ?? g.G.z + rnd(-1, 1));
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      let minY = 1e9; for (const i of comp) minY = Math.min(minY, py[i] - ey[i]);
      startTip(g, dx, dz, g.G.x + dx * 1.2, minY, g.G.z + dz * 1.2, Math.min(minY, stumpTop(b, -1, minY, g.G.x + dx * 1.2, g.G.z + dz * 1.2)), rnd(0.15, 0.45));
      collapsed = true;
    } else {
      for (const i of comp) detach(i, rnd(-1, 1), rnd(-0.5, 0.5), rnd(-1, 1), acc, 3);
    }
  }
  // 3) 風車扇葉失去支撐
  if (b.rotor && b.rotor.mode === 'rotor' && b.anchors) {
    let ok = 0; for (const i of b.anchors) if (st[i] === S_STATIC) ok++;
    if (ok < b.anchors.length * 0.35) releaseRotor(b, cx, cz, 6, acc);
  }
  checkDestroyed(b, acc);
  return collapsed;
}
function releaseRotor(b, cx, cz, F, acc) {
  const g = b.rotor; if (!g || g.mode !== 'rotor') return;
  for (let k = 0; k < g.n; k++) if (st[g.idx[k]] === S_ROTOR) { st[g.idx[k]] = S_GROUP; b.alive--; }
  acc.gn += g.n;
  g.mode = 'free'; g.age = 0; g.thrown = true;
  let dx = g.G.x - (cx ?? g.G.x), dz = g.G.z - (cz ?? g.G.z - 1);
  const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  g.v.set(dx * F * 0.5, 5 + F * 0.25, dz * F * 0.5);
  _v.set(0, 0, 1).applyQuaternion(g.qB);
  g.w.copy(_v).multiplyScalar(g.spin * 3).add(_v2.set(rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1.5, 1.5)));
  b.rotor = null;
}
function checkDestroyed(b, acc) {
  b.health = b.alive / b.orig;
  if (!b.destroyed && b.health < 0.25) {
    b.destroyed = true;
    b.crumbleAt = T + 1.1; // 剩下的殘骸稍後垮掉（讓倒下的上半截先靠在殘樁上）
    if (b.rotor) releaseRotor(b, undefined, undefined, 4, acc);
    bus.emit('building:destroyed', { id: b.id, type: b.type, center: b.center.clone() });
  }
}

// ───────────────────────── 公開 API ─────────────────────────
export function makeVillage(layout) {
  for (const g of groups) g.alive = false;
  groups = []; buildings = []; N = 0; totalOrig = 0;
  kcount.fill(0);
  for (const m of meshes) m.instanceMatrix.array.fill(0);
  for (const item of layout || []) {
    const type = item.type;
    P = [];
    let extra = null;
    switch (type) {
      case 'tower': bTower(); break;
      case 'house': bHouse(); break;
      case 'windmill': extra = bWindmill(); break;
      case 'barn': bBarn(); break;
      case 'wall': bWall(); break;
      case 'church': bChurch(); break;
      case 'castle': bCastle(); break;
      default: console.warn('[buildings] 不支援的 type', type); continue;
    }
    finalize(item, extra);
    P = null;
  }
  meshes.forEach((m, k) => {
    m.count = kcount[k];
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor.needsUpdate = true;
  });
  return getBuildings();
}

export function damageSphere(center, radius, force = 1, opts = {}) {
  const F = force <= 3 ? force * 15 : force;
  const acc = new Acc();
  const r2 = radius * radius;
  const cx = center.x, cy = center.y, cz = center.z;
  for (const b of buildings) {
    if (b.alive <= 0) continue;
    if (b.box.distanceToPoint(center) > radius) continue;
    let hit = false;
    for (let i = b.i0; i < b.i1; i++) {
      if (st[i] !== S_STATIC) continue;
      const dx = px[i] - cx, dy = py[i] - cy, dz = pz[i] - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - crad[i];
      const t = d / radius;
      if (t >= 1) continue;
      const p = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38 * 0.85;
      if (Math.random() > p) continue;
      let l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      let nx = dx / l, ny = dy / l * 0.5 + 0.6, nz = dz / l;
      l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
      const spd = F * (1.05 - 0.55 * Math.max(0, t)) * rnd(0.55, 1.15);
      detach(i, nx * spd, ny * spd, nz * spd, acc, 4 + spd * 0.4);
      hit = true;
    }
    if (b.rotor && b.rotor.mode === 'rotor') {
      const g = b.rotor;
      for (let k = 0; k < g.n; k++) {
        const i = g.idx[k];
        const dx = px[i] - cx, dy = py[i] - cy, dz = pz[i] - cz;
        if (dx * dx + dy * dy + dz * dz < r2) { releaseRotor(b, cx, cz, F, acc); hit = true; break; }
      }
    }
    if (hit) structural(b, cx, cz, acc);
  }
  // 已在飛的碎片也被推
  const F2 = F * 0.55;
  for (let i = 0; i < N; i++) {
    const s = st[i];
    if (s !== S_DYN && s !== S_REST) continue;
    const dx = px[i] - cx, dy = py[i] - cy, dz = pz[i] - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) continue;
    const d = Math.sqrt(d2) || 1, t = d / radius;
    const spd = F2 * (1 - t) * rnd(0.6, 1.1);
    vx[i] += dx / d * spd; vy[i] += Math.abs(dy / d) * spd * 0.5 + spd * 0.5; vz[i] += dz / d * spd;
    if (s === S_REST) { st[i] = S_DYN; }
  }
  // 正在倒/飛的整截被炸碎
  if (!opts.internal) {
    for (let k = 0, n = groups.length; k < n; k++) {
      const g = groups[k];
      if (!g.alive || (g.mode !== 'tip' && g.mode !== 'free')) continue;
      if (g.G.distanceTo(center) < radius + 1) {
        _v.subVectors(g.G, center).normalize().multiplyScalar(F * 0.4); _v.y += F * 0.2;
        g.v.add(_v);
        shatter(g, null, false);
      }
    }
  }
  acc.emit();
  return { broken: acc.n + acc.gn, points: acc.cand };
}

const _rh = new Float64Array(3), _ro = new Float64Array(3), _rd = new Float64Array(3);
// 射線 vs 碎塊（OBB），回傳最近的碎塊
function rayChunk(origin, dir, out) {
  let best = Infinity, bestI = -1, bnx = 0, bny = 0, bnz = 0;
  const ray = _ray; ray.origin.copy(origin); ray.direction.copy(dir);
  for (const b of buildings) {
    if (b.alive <= 0) continue;
    const hp = ray.intersectBox(b.box, _v);
    if (!hp) continue;
    if (_v.distanceTo(origin) > best) continue;
    for (let i = b.i0; i < b.i1; i++) {
      const s = st[i]; if (s !== S_STATIC && s !== S_ROTOR) continue;
      // 轉到碎塊局部座標
      _q.set(-qx[i], -qy[i], -qz[i], qw[i]);
      _v2.set(origin.x - px[i], origin.y - py[i], origin.z - pz[i]).applyQuaternion(_q);
      _v3.copy(dir).applyQuaternion(_q);
      const h = _rh, o = _ro, d = _rd;
      h[0] = sx[i] / 2; h[1] = sy[i] / 2; h[2] = sz[i] / 2;
      o[0] = _v2.x; o[1] = _v2.y; o[2] = _v2.z; d[0] = _v3.x; d[1] = _v3.y; d[2] = _v3.z;
      let t0 = -Infinity, t1 = Infinity, ax = -1, sgn = 0;
      let ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) { if (o[a] < -h[a] || o[a] > h[a]) { ok = false; break; } continue; }
        let ta = (-h[a] - o[a]) / d[a], tb = (h[a] - o[a]) / d[a], sg = -1;
        if (ta > tb) { const tt = ta; ta = tb; tb = tt; sg = 1; }
        if (ta > t0) { t0 = ta; ax = a; sgn = sg; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) { ok = false; break; }
      }
      if (!ok || t1 < 0) continue;
      const t = t0 > 0 ? t0 : 0;
      if (t < best) {
        best = t; bestI = i;
        _v2.set(ax === 0 ? sgn : 0, ax === 1 ? sgn : 0, ax === 2 ? sgn : 0);
        _q.set(qx[i], qy[i], qz[i], qw[i]); _v2.applyQuaternion(_q);
        bnx = _v2.x; bny = _v2.y; bnz = _v2.z;
      }
    }
  }
  out.t = best; out.i = bestI; out.nx = bnx; out.ny = bny; out.nz = bnz;
  return bestI;
}
const _ray = new THREE.Ray();
const _hit = { t: 0, i: -1, nx: 0, ny: 0, nz: 0 };

export function raycast(origin, dir) {
  const i = rayChunk(origin, dir, _hit);
  if (i >= 0) {
    return {
      point: origin.clone().addScaledVector(dir, _hit.t),
      normal: new THREE.Vector3(_hit.nx, _hit.ny, _hit.nz),
      hitBuilding: true, buildingId: bi[i],
    };
  }
  let t = 400;
  if (dir.y < -1e-4) t = Math.min(t, -origin.y / dir.y);
  return { point: origin.clone().addScaledVector(dir, t), normal: new THREE.Vector3(0, 1, 0), hitBuilding: false, buildingId: null };
}

export function grab(origin, dir, radius = 2.5) {
  const hi = rayChunk(origin, dir, _hit);
  if (hi < 0) return null;
  const b = buildings[bi[hi]];
  const acc = new Acc();
  let g;
  if (st[hi] === S_ROTOR && b.rotor) {
    g = b.rotor;
    for (let k = 0; k < g.n; k++) if (st[g.idx[k]] === S_ROTOR) { st[g.idx[k]] = S_GROUP; b.alive--; }
    acc.gn += g.n;
    g.mode = 'grab'; g.age = 0; b.rotor = null;
    g.prevG.copy(g.G); g.target.copy(g.G);
  } else {
    const hx = origin.x + dir.x * _hit.t, hy = origin.y + dir.y * _hit.t, hz = origin.z + dir.z * _hit.t;
    // 欄中心估計：沿表面法線往內一個 radius
    const nl = Math.hypot(_hit.nx, _hit.nz) || 1;
    const ccx = hx - _hit.nx / nl * radius, ccz = hz - _hit.nz / nl * radius;
    const cutY = hy - radius * 0.35;
    const R = radius * 1.6;
    let sel = [];
    for (let i = b.i0; i < b.i1; i++) {
      if (st[i] !== S_STATIC) continue;
      if (py[i] < cutY) continue;
      if (Math.hypot(px[i] - ccx, pz[i] - ccz) > R) continue;
      sel.push(i);
    }
    if (sel.length < 3) {
      sel = [];
      for (let i = b.i0; i < b.i1; i++) if (st[i] === S_STATIC && Math.hypot(px[i] - hx, py[i] - hy, pz[i] - hz) < radius) sel.push(i);
    }
    if (!sel.length) sel = [hi];
    if (sel.length > 220) { sel.sort((a, c) => py[a] - py[c]); sel = sel.slice(sel.length - 220); }
    // 斷口下一排崩碎
    for (let i = b.i0; i < b.i1; i++) {
      if (st[i] !== S_STATIC) continue;
      if (py[i] >= cutY || py[i] < cutY - 0.9) continue;
      if (Math.hypot(px[i] - ccx, pz[i] - ccz) > R) continue;
      if (Math.random() < 0.55) detach(i, rnd(-2, 2), rnd(0.5, 3), rnd(-2, 2), acc, 5);
    }
    for (const i of sel) if (st[i] === S_STATIC) b.alive--;
    acc.gn += sel.length;
    g = groupFromWorld(sel, 'grab', b);
    structural(b, undefined, undefined, acc);
  }
  checkDestroyed(b, acc);
  acc.emit();
  const handle = {
    center: g.G, count: g.n,
    moveTo(target, dt = 1 / 60) {
      if (!g.alive || g.mode !== 'grab') return;
      g.target.copy(target);
      const minY = -g.minLY + 0.3;
      if (g.target.y < minY) g.target.y = minY;
      g.G.lerp(g.target, 1 - Math.exp(-7 * dt));
      g.G.x += Math.sin(T * 9.0) * 0.015; g.G.y += Math.sin(T * 7.3) * 0.015;
    },
    throw(velocity) {
      if (!g.alive || g.mode !== 'grab') return;
      g.mode = 'free'; g.thrown = true; g.age = 0;
      g.v.copy(velocity || g.estV);
      const s = g.v.length();
      g.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(1 + s * 0.08);
    },
    drop() {
      if (!g.alive || g.mode !== 'grab') return;
      g.mode = 'free'; g.thrown = true; g.age = 0;
      g.v.set(0, 0, 0); g.w.set(rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6));
    },
    get alive() { return g.alive && g.mode === 'grab'; },
  };
  return handle;
}

export function pullDebris(center, strength = 1, dt = 1 / 60, radius = 25) {
  // strength：0..1 為標準強度；>1 時視為加速度刻度（30 ≈ 1、60 ≈ 2）
  strength = clamp(strength > 1 ? strength / 30 : strength, 0, 2.5);
  if (!(dt > 0)) return;
  const cx = center.x, cy = center.y, cz = center.z, r2 = radius * radius;
  for (let i = 0; i < N; i++) {
    const s = st[i];
    if (s !== S_DYN && s !== S_REST && s !== S_SINK) continue;
    const dx = cx - px[i], dy = cy - py[i], dz = cz - pz[i];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) continue;
    if (s !== S_DYN) { if (s === S_SINK && tm[i] < 0.6) continue; st[i] = S_DYN; tm[i] = 0; writeM(i); }
    const d = Math.sqrt(d2) + 0.001;
    const k = strength * (1 - d / radius * 0.6);
    const a = 55 * k;
    vx[i] += (dx / d * a + (-dz / d) * 22 * k) * dt;
    vz[i] += (dz / d * a + (dx / d) * 22 * k) * dt;
    vy[i] += (dy / d * a + 25 * strength) * dt; // 抵消重力
    const damp = 1 - Math.min(0.9, (d < 3 ? 4 : 1.2) * strength * dt);
    vx[i] *= damp; vy[i] *= damp; vz[i] *= damp;
  }
  // 拔起附近建築碎塊
  const pr = radius * 0.4;
  let acc = null;
  for (const b of buildings) {
    if (b.alive <= 0 || b.box.distanceToPoint(center) > pr) continue;
    let any = false;
    for (let i = b.i0; i < b.i1; i++) {
      if (st[i] !== S_STATIC) continue;
      const dx = cx - px[i], dy = cy - py[i], dz = cz - pz[i];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > pr) continue;
      if (Math.random() < strength * dt * 2.2 * (1 - d / pr)) {
        if (!acc) acc = new Acc();
        detach(i, dx / d * 3, 3 + rnd(0, 2), dz / d * 3, acc, 5);
        any = true;
      }
    }
    if (b.rotor && b.rotor.mode === 'rotor' && b.rotor.G.distanceTo(center) < pr && Math.random() < strength * dt) { if (!acc) acc = new Acc(); releaseRotor(b, cx, cz, -8, acc); }
    if (any) structural(b, cx, cz, acc);
  }
  for (const g of groups) {
    if (!g.alive || g.mode !== 'free') continue;
    _v.subVectors(center, g.G); const d = _v.length();
    if (d < radius) { g.v.addScaledVector(_v.normalize(), 30 * strength * dt); g.v.y += 25 * strength * dt; }
  }
  if (acc) acc.emit();
}

export function getBuildings() {
  return buildings.map(b => ({ id: b.id, type: b.type, center: b.center, radius: b.radius, health: b.health, destroyed: b.destroyed }));
}

export function destructionRatio() {
  if (!totalOrig) return 0;
  let alive = 0;
  for (const b of buildings) alive += b.alive;
  return clamp(1 - alive / totalOrig, 0, 1);
}

// 除錯：檢查每棟建築在未受損時是否每塊都有支撐（回傳每棟懸空碎塊數，應全為 0）
export function checkSupport() {
  return buildings.map(b => {
    stamp++;
    let qh = 0, qt = 0;
    for (let i = b.i0; i < b.i1; i++) if (st[i] === S_STATIC && aminY[i] < 0.1) { mark[i] = stamp; queue[qt++] = i; }
    while (qh < qt) {
      const c = queue[qh++], a = c - b.i0;
      for (let k = b.adjStart[a]; k < b.adjStart[a + 1]; k++) {
        const nb = b.adj[k];
        if (st[nb] === S_STATIC && mark[nb] !== stamp && py[nb] >= py[c] - 0.15) { mark[nb] = stamp; queue[qt++] = nb; }
      }
    }
    let bad = 0; const info = [];
    for (let i = b.i0; i < b.i1; i++) if (st[i] === S_STATIC && mark[i] !== stamp) { bad++; if (info.length < 3) info.push([KINDS[kd[i]].name, MATS[mt[i]], +py[i].toFixed(2), lyr[i]]); }
    return [b.type, bad, info];
  });
}
// 除錯／效能統計
export function stats() {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < N; i++) c[st[i]]++;
  return { total: N, static: c[S_STATIC], dynamic: c[S_DYN], resting: c[S_REST] + c[S_SINK], grouped: c[S_GROUP], rotor: c[S_ROTOR], groups: groups.length, ginfo: groups.map(g => [g.mode, g.n, +g.theta.toFixed(2), +g.P.y.toFixed(2), +g.pyT.toFixed(2), +g.G.y.toFixed(2)]), buildings: buildings.map(b => [b.type, b.orig]) };
}

export function update(dt) {
  if (!(dt > 0)) return;
  dt = Math.min(dt, 0.05);
  T += dt;
  for (let k = 0, n = groups.length; k < n; k++) { const g = groups[k]; if (g.alive) updateGroup(g, dt); }
  if (groups.some(g => !g.alive)) groups = groups.filter(g => g.alive);
  for (const b of buildings) {
    if (b.crumbleAt && T >= b.crumbleAt) {
      b.crumbleAt = 0;
      const acc = new Acc();
      for (let i = b.i0; i < b.i1; i++) if (st[i] === S_STATIC) detach(i, rnd(-1.8, 1.8), rnd(0.5, 2.5), rnd(-1.8, 1.8), acc, 4);
      b.health = 0;
      acc.emit();
    }
  }
  // 太多碎片時加速清場
  let ndyn = 0;
  const drag = 1 - 0.12 * dt, wdec = 1 - 0.5 * dt;
  for (let i = 0; i < N; i++) {
    const s = st[i];
    if (s === S_DYN) {
      ndyn++;
      vy[i] += GRAV * dt;
      vx[i] *= drag; vy[i] *= drag; vz[i] *= drag;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
      // 角速度積分
      const ax = wx[i], ay = wy[i], az = wz[i];
      let x = qx[i], y = qy[i], z = qz[i], w = qw[i];
      const h = 0.5 * dt;
      const nx = x + h * (ax * w + ay * z - az * y);
      const ny = y + h * (ay * w + az * x - ax * z);
      const nz = z + h * (az * w + ax * y - ay * x);
      const nw = w + h * (-ax * x - ay * y - az * z);
      const il = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
      qx[i] = nx * il; qy[i] = ny * il; qz[i] = nz * il; qw[i] = nw * il;
      wx[i] *= wdec; wy[i] *= wdec; wz[i] *= wdec;
      const e = yExt(i);
      if (py[i] - e < 0) {
        py[i] = e;
        if (vy[i] < 0) {
          const impact = -vy[i];
          vy[i] = impact > 1.5 ? impact * BOUNCE : 0;
          const f = impact > 1.5 ? 0.7 : Math.max(0, 1 - 7 * dt);
          vx[i] *= f; vz[i] *= f;
          const wf = impact > 1.5 ? 0.6 : Math.max(0, 1 - 6 * dt);
          wx[i] *= wf; wy[i] *= wf; wz[i] *= wf;
        }
        if (vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i] < 0.35 && wx[i] * wx[i] + wy[i] * wy[i] + wz[i] * wz[i] < 1.5) {
          st[i] = S_REST; tm[i] = rnd(2.5, 4.5);
        }
      }
      if (py[i] < -5 || Math.abs(px[i]) > 400 || Math.abs(pz[i]) > 400) { st[i] = S_NONE; hideM(i); continue; }
      writeM(i);
    } else if (s === S_REST) {
      tm[i] -= dt * (ndyn > 2500 ? 3 : 1);
      if (tm[i] <= 0) { st[i] = S_SINK; tm[i] = 1.2; }
    } else if (s === S_SINK) {
      tm[i] -= dt;
      py[i] -= dt * 0.45;
      if (tm[i] <= 0) { st[i] = S_NONE; hideM(i); }
      else writeM(i, tm[i] / 1.2);
    }
  }
  for (let k = 0; k < meshes.length; k++) if (dirty[k]) { meshes[k].instanceMatrix.needsUpdate = true; dirty[k] = 0; }
}

// 示範村莊（給 F 做關卡參考）。rot 為弧度。
export function demoLayout() {
  return [
    { type: 'tower', x: 0, z: -32, rot: 0, scale: 1.5 },
    { type: 'house', x: -15, z: -26, rot: 0.35, scale: 1.4 },
    { type: 'house', x: 14, z: -25, rot: -0.4, scale: 1.4 },
    { type: 'windmill', x: 27, z: -43, rot: -0.35, scale: 1.4 },
    { type: 'barn', x: -28, z: -45, rot: 0.55, scale: 1.4 },
    { type: 'church', x: 8, z: -60, rot: 0.1, scale: 1.4 },
    { type: 'house', x: -11, z: -56, rot: 0.15, scale: 1.3 },
    { type: 'tower', x: -31, z: -74, rot: 0.3, scale: 1.5 },
    { type: 'house', x: 29, z: -69, rot: -0.6, scale: 1.3 },
    { type: 'wall', x: -38, z: -22, rot: 1.1, scale: 1.3 },
    { type: 'wall', x: 38, z: -22, rot: -1.0, scale: 1.3 },
    { type: 'house', x: -2, z: -82, rot: 0, scale: 1.3 },
    { type: 'windmill', x: 35, z: -87, rot: -0.5, scale: 1.4 },
  ];
}
