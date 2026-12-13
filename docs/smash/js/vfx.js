// vfx.js — C 法術特效（爆炸、火、煙、塵、火星、衝擊波、符文法陣、太陽、落雷、電弧、引力黑洞、拖尾）
// 設計：
//  - 兩個共用 GPU 粒子池（Points + ShaderMaterial）：additive（火/火星/電光）與 normal（煙/塵/碎屑）。
//    粒子運動全部在 vertex shader 用解析式算（起點＋速度＋阻力＋重力/浮力＋旋渦），CPU 只在發射時寫入 ring buffer。
//  - 網格特效（火球、閃光、衝擊波環、閃電帶、法陣、太陽、黑洞）全部預先建立並池化，不在每幀 new 物件。
//  - PointLight 固定 2 盞常駐場景（intensity 0 待命），避免燈數變動造成 shader 重新編譯。
import { THREE, scene, camera, bus, rnd, CFG, canvas } from './core.js';

const TAU = Math.PI * 2;
let T = 0;                               // 特效自己的時鐘（秒）
const Q = () => (CFG.quality === 'low' ? 0.5 : 1);   // 品質倍率

// ---------- 小工具 ----------
const _c = new THREE.Color();
function col(c, fallback = 0xffffff) {
  if (c == null) return _c.set(fallback);
  if (c.isColor) return _c.copy(c);
  if (Array.isArray(c)) return _c.setRGB(c[0], c[1], c[2]);
  return _c.set(c);
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
function randDir(out) {               // 單位球面隨機方向
  const u = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - u * u);
  return out.set(s * Math.cos(a), u, s * Math.sin(a));
}

// ---------- GLSL 共用 ----------
const GLSL_NOISE = /* glsl */`
float hash3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x), mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x), mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + vec3(1.7,9.2,3.1); a *= 0.5; } return s; }
vec3 fireRamp(float t){
  vec3 c = mix(vec3(0.035,0.025,0.025), vec3(0.5,0.035,0.005), smoothstep(0.0,0.3,t));
  c = mix(c, vec3(1.6,0.2,0.01), smoothstep(0.3,0.6,t));
  c = mix(c, vec3(2.4,0.68,0.06), smoothstep(0.6,0.85,t));
  c = mix(c, vec3(3.0,1.7,0.5), smoothstep(0.85,1.0,t));
  return c; }
`;

// ---------- 動態產生的粒子貼圖圖集（4×2 格，每格 128px） ----------
// 0 柔邊圓、1 火焰團、2 煙團、3 星芒火花、4 碎片（硬邊多邊形）、5 細長光條、6 木片、7 光環
const TEX = { SOFT: 0, FLAME: 1, SMOKE: 2, STAR: 3, CHIP: 4, STREAK: 5, SPLINTER: 6, RING: 7 };
function makeAtlas() {
  const S = 128, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const g = cv.getContext('2d');
  let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * S, (i / 4 | 0) * S); fn(); g.restore(); };
  const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  // 0 柔邊圓
  cell(0, () => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.75)'); gr.addColorStop(0.6, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S); });
  // 1 火焰團：幾團亮核心＋外圍不規則
  cell(1, () => { for (let k = 0; k < 14; k++) { const a = R() * TAU, d = R() * 26; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d * 1.1, 20 + R() * 22, 0.35); }
    blob(64, 66, 34, 0.7); });
  // 2 煙團：很多重疊的軟圓，邊緣起伏
  cell(2, () => { for (let k = 0; k < 22; k++) { const a = R() * TAU, d = Math.sqrt(R()) * 30; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 16 + R() * 20, 0.28); } });
  // 3 星芒火花
  cell(3, () => { blob(64, 64, 26, 1); g.globalCompositeOperation = 'lighter';
    for (const [w, h] of [[60, 5], [5, 60]]) { const gr = g.createLinearGradient(64 - w, 64 - h, 64 + w, 64 + h);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(64 - w, 64 - h, w * 2, h * 2); }
    blob(64, 64, 10, 1); });
  // 4 碎片（硬邊多邊形，帶明暗）
  cell(4, () => { g.beginPath(); const n = 6; for (let k = 0; k < n; k++) { const a = k / n * TAU + R() * 0.6, r = 26 + R() * 18; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#fff'; g.fill(); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.moveTo(64, 64); g.lineTo(100, 70); g.lineTo(80, 100); g.lineTo(50, 96); g.fill(); });
  // 5 細長光條
  cell(5, () => { const gr = g.createLinearGradient(0, 64, S, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(4, 58, S - 8, 12); blob(64, 64, 14, 0.8); });
  // 6 木片（細長）
  cell(6, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(22, 58); g.lineTo(106, 52); g.lineTo(110, 66); g.lineTo(26, 74); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(30, 66, 76, 5); });
  // 7 光環
  cell(7, () => { g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 8; g.shadowColor = '#fff'; g.shadowBlur = 14; g.beginPath(); g.arc(64, 64, 44, 0, TAU); g.stroke(); });
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}
const ATLAS = makeAtlas();

// ---------- GPU 粒子池 ----------
const PVERT = /* glsl */`
uniform float uTime; uniform float uPx; uniform float uFloor;
attribute vec3 aVel; attribute vec4 aT; attribute vec4 aSz; attribute vec4 aC0; attribute vec4 aC1; attribute vec4 aSw;
varying vec4 vCol; varying float vRot; varying float vTex; varying float vOcc;
void main(){
  vOcc = aSw.w != 0.0 ? 0.0 : aSw.x;
  float age = uTime - aT.x; float l = age / aT.y;
  if (age < 0.0 || l >= 1.0) { gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 0.0; vCol = vec4(0.0); return; }
  vec3 p;
  if (aSw.w != 0.0) {                       // 旋渦：繞中心（Y 軸）旋轉並縮向中心
    vec3 o = position - aSw.xyz; float a = aSw.w * age * (1.0 + l * 2.0); float c = cos(a), s = sin(a);
    o = vec3(c*o.x - s*o.z, o.y, s*o.x + c*o.z); float k = 1.0 - l;
    p = aSw.xyz + o * k * (0.35 + 0.65 * k);
  } else {
    float k = aT.z; vec3 d = k > 0.0 ? aVel * (1.0 - exp(-k * age)) / k : aVel * age;
    p = position + d; p.y += 0.5 * aT.w * age * age;
    if (aT.w < 0.0) p.y = max(p.y, uFloor);       // 受重力的火星/碎屑落地就停在地面（村莊地面高度 0）
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = mix(aSz.x, aSz.y, l) * uPx / max(0.2, -mv.z);
#ifdef ADD
  float f = smoothstep(0.0, 0.06, l) * pow(1.0 - l, 1.3);
#else
  float f = smoothstep(0.0, 0.12, l) * (1.0 - l);
#endif
  vCol = vec4(mix(aC0.rgb, aC1.rgb, l), aC0.a * f);
  vRot = aSz.z + aSz.w * age; vTex = aC1.w;
}`;
const PFRAG = /* glsl */`
uniform sampler2D uTex;
varying vec4 vCol; varying float vRot; varying float vTex; varying float vOcc;
void main(){
  vec2 pc = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot);
  pc = mat2(c, -s, s, c) * pc + 0.5;
  if (pc.x < 0.0 || pc.x > 1.0 || pc.y < 0.0 || pc.y > 1.0) discard;
  float ti = floor(vTex + 0.5); vec2 cell = vec2(mod(ti, 4.0), floor(ti / 4.0));
  vec4 tx = texture2D(uTex, (cell + 0.015 + pc * 0.97) * vec2(0.25, 0.5));
  float a = tx.a * vCol.a; if (a < 0.003) discard;
#ifdef ADD
  gl_FragColor = vec4(vCol.rgb * tx.rgb * a, a * vOcc);   // premultiplied：vOcc=0 純加亮、1 完全遮擋
#else
  gl_FragColor = vec4(vCol.rgb * tx.rgb, a);
#endif
}`;

class PSys {
  constructor(cap, additive) {
    this.cap = cap; this.head = 0; this.frameStart = 0; this.emitted = 0;
    const g = new THREE.BufferGeometry();
    const mk = (n, name) => { const a = new THREE.BufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.aP = mk(3, 'position'); this.aV = mk(3, 'aVel'); this.aT = mk(4, 'aT'); this.aS = mk(4, 'aSz');
    this.aC0 = mk(4, 'aC0'); this.aC1 = mk(4, 'aC1'); this.aW = mk(4, 'aSw');
    for (let i = 0; i < cap; i++) { this.aT.array[i * 4] = -1e6; this.aT.array[i * 4 + 1] = 1; }
    this.attrs = [this.aP, this.aV, this.aT, this.aS, this.aC0, this.aC1, this.aW];
    this.uni = { uTime: { value: 0 }, uPx: { value: 400 }, uFloor: { value: 0.08 }, uTex: { value: ATLAS } };
    const m = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: PVERT, fragmentShader: PFRAG,
      transparent: true, depthWrite: false, blending: additive ? THREE.CustomBlending : THREE.NormalBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      defines: additive ? { ADD: 1 } : {} });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 10;
    scene.add(this.points);
  }
  // 參數物件重用，避免每次 new
  emit(o) {
    const i = this.head; this.head = (this.head + 1) % this.cap; this.emitted++;
    const P = this.aP.array, V = this.aV.array, Tt = this.aT.array, S = this.aS.array, C0 = this.aC0.array, C1 = this.aC1.array, W = this.aW.array;
    P[i * 3] = o.x; P[i * 3 + 1] = o.y; P[i * 3 + 2] = o.z;
    V[i * 3] = o.vx; V[i * 3 + 1] = o.vy; V[i * 3 + 2] = o.vz;
    Tt[i * 4] = T + (o.delay || 0); Tt[i * 4 + 1] = o.life; Tt[i * 4 + 2] = o.drag || 0; Tt[i * 4 + 3] = o.grav || 0;
    S[i * 4] = o.s0; S[i * 4 + 1] = o.s1; S[i * 4 + 2] = Math.random() * TAU; S[i * 4 + 3] = o.spin || 0;
    C0[i * 4] = o.r0; C0[i * 4 + 1] = o.g0; C0[i * 4 + 2] = o.b0; C0[i * 4 + 3] = o.a;
    C1[i * 4] = o.r1; C1[i * 4 + 1] = o.g1; C1[i * 4 + 2] = o.b1; C1[i * 4 + 3] = o.tex;
    if (o.swirl) { W[i * 4] = o.cx; W[i * 4 + 1] = o.cy; W[i * 4 + 2] = o.cz; W[i * 4 + 3] = o.swirl; }
    else { W[i * 4] = o.occ || 0; W[i * 4 + 3] = 0; }
  }
  flush() {
    const n = this.emitted; if (!n) return;
    for (const a of this.attrs) {
      a.clearUpdateRanges(); const k = a.itemSize;
      if (n >= this.cap) a.addUpdateRange(0, this.cap * k);
      else { const s = this.frameStart, first = Math.min(n, this.cap - s);
        a.addUpdateRange(s * k, first * k); if (n > first) a.addUpdateRange(0, (n - first) * k); }
      a.needsUpdate = true;
    }
    this.emitted = 0; this.frameStart = this.head;
  }
}
const ADD = new PSys(4500, true);
const NRM = new PSys(1800, false);

// 共用發射參數物件
const E = { occ: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, drag: 0, grav: 0, s0: 1, s1: 1, spin: 0, r0: 1, g0: 1, b0: 1, a: 1, r1: 1, g1: 1, b1: 1, tex: 0, delay: 0, swirl: 0, cx: 0, cy: 0, cz: 0 };
function E0() { E.occ = 0; E.drag = 0; E.grav = 0; E.spin = 0; E.delay = 0; E.swirl = 0; E.a = 1; return E; }
function setC0(c, m = 1) { E.r0 = c.r * m; E.g0 = c.g * m; E.b0 = c.b * m; }
function setC1(c, m = 1) { E.r1 = c.r * m; E.g1 = c.g * m; E.b1 = c.b * m; }

// ---------- 光源池（2 盞） ----------
const LIGHTS = [];
for (let i = 0; i < 2; i++) {
  const L = new THREE.PointLight(0xffaa55, 0, 90, 1.6);
  L.userData = { i: 0, k: 4, flick: null }; scene.add(L); LIGHTS.push(L);
}
function flashLight(pos, color, intensity, decay = 4) {
  let L = LIGHTS[0]; if (LIGHTS[1].userData.i < L.userData.i) L = LIGHTS[1];
  L.position.copy(pos); L.position.y = Math.max(L.position.y, 1.5); L.color.set(color); L.userData.i = intensity; L.userData.k = decay; L.intensity = intensity;
  return L;
}

// ---------- 共用簡單 billboard（閃光） ----------
const softTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,.8)'); gr.addColorStop(0.5, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); return t;
})();
const FLASHES = [];
for (let i = 0; i < 5; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  s.visible = false; s.renderOrder = 15; s.userData = { t: 0, life: 0.2, size: 10, base: new THREE.Color() }; scene.add(s); FLASHES.push(s);
}
let flashIdx = 0;
function flash(pos, size, color = 0xffffff, life = 0.2, intensity = 3, depthTest = true) {
  const s = FLASHES[flashIdx = (flashIdx + 1) % FLASHES.length];
  s.position.copy(pos); s.visible = true; s.material.depthTest = depthTest;
  Object.assign(s.userData, { t: 0, life, size }); s.userData.base.set(color).multiplyScalar(intensity);
  s.material.color.copy(s.userData.base); s.scale.setScalar(size);
}

// ---------- 火球（帶 noise 的球體） ----------
const FIREBALL_MAT_SRC = {
  vertexShader: /* glsl */`
  uniform float uTime; uniform float uSeed; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  ${GLSL_NOISE}
  void main(){
    vec3 p = position; float n = fbm(p * 1.8 + vec3(uSeed, uSeed * 0.7, uTime * 0.6));
    p += normal * (n - 0.45) * 0.45;
    vP = position; vec4 wp = modelMatrix * vec4(p, 1.0); vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`,
  fragmentShader: /* glsl */`
  uniform float uTime; uniform float uAge; uniform float uSeed; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  ${GLSL_NOISE}
  void main(){
    float n = fbm(vP * 2.6 + vec3(uSeed, -uTime * 1.6, uSeed * 1.3));
    float n2 = vnoise(vP * 7.0 + vec3(0.0, -uTime * 3.0, 0.0));
    float facing = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
    float heat = 0.84 - uAge * 1.05 + (n - 0.5) * 0.9 + facing * 0.25 + (n2 - 0.5) * 0.15;
    if (n + n2 * 0.25 < uAge * 1.5 - 0.55) discard;          // 後期燒穿、散開
    vec3 c = fireRamp(clamp(heat, 0.0, 1.0));
    gl_FragColor = vec4(c, 1.0);
  }`,
};
const fireballGeo = new THREE.IcosahedronGeometry(1, 4);
const FIREBALLS = [];
for (let i = 0; i < 3; i++) {
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uAge: { value: 0 }, uSeed: { value: i * 13.1 } }, ...FIREBALL_MAT_SRC });
  const mesh = new THREE.Mesh(fireballGeo, m); mesh.visible = false; mesh.renderOrder = 5;
  mesh.userData = { t: 0, life: 1.6, R: 6, base: new THREE.Vector3() }; scene.add(mesh); FIREBALLS.push(mesh);
}
let fbIdx = 0;

// ---------- 衝擊波環（平面 ring shader） ----------
const RING_MAT_SRC = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
  uniform float uAge; uniform vec3 uColor; varying vec2 vUv;
  void main(){
    float r = length(vUv - 0.5) * 2.0;
    float edge = mix(0.15, 0.98, 1.0 - pow(1.0 - uAge, 3.0));
    float w = mix(0.06, 0.22, uAge);
    float band = smoothstep(edge - w, edge, r) * (1.0 - smoothstep(edge, edge + 0.02, r));
    float inner = (1.0 - smoothstep(0.0, edge, r)) * 0.18 * (1.0 - uAge);
    float a = (band + inner) * (1.0 - uAge) * (1.0 - uAge);
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * a, a);
  }`,
};
const ringGeo = new THREE.PlaneGeometry(2, 2);
const RINGS = [];
for (let i = 0; i < 6; i++) {
  const m = new THREE.ShaderMaterial({ uniforms: { uAge: { value: 0 }, uColor: { value: new THREE.Color(1, 0.8, 0.5) } }, ...RING_MAT_SRC,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(ringGeo, m); mesh.rotation.x = -Math.PI / 2; mesh.visible = false; mesh.renderOrder = 11;
  mesh.userData = { t: 0, life: 0.7 }; scene.add(mesh); RINGS.push(mesh);
}
let ringIdx = 0;

// ---------- 閃電帶（面向鏡頭的 quad strip，池化） ----------
const BOLT_MAX_PTS = 110, BOLT_MAX_SEG = 100;
const BOLT_MAT_SRC = {
  vertexShader: `attribute vec2 aUv; varying vec2 vUv; void main(){ vUv = aUv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
  uniform vec3 uColor; uniform float uI; varying vec2 vUv;
  void main(){
    float d = abs(vUv.x);
    float core = 1.0 - smoothstep(0.12, 0.3, d);
    float glow = pow(max(0.0, 1.0 - d), 2.0);
    float tip = smoothstep(0.0, 0.08, vUv.y) ;
    vec3 c = (vec3(1.0) * core * 2.6 + uColor * glow * 1.8) * uI * tip;
    gl_FragColor = vec4(c, 1.0);
  }`,
};
const BOLTS = [];
for (let i = 0; i < 14; i++) {
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(BOLT_MAX_PTS * 2 * 3), 3); pos.setUsage(THREE.DynamicDrawUsage);
  const uv = new THREE.BufferAttribute(new Float32Array(BOLT_MAX_PTS * 2 * 2), 2); uv.setUsage(THREE.DynamicDrawUsage);
  const idx = new THREE.BufferAttribute(new Uint16Array(BOLT_MAX_SEG * 6), 1); idx.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos); g.setAttribute('aUv', uv); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(0.35, 0.6, 1.4) }, uI: { value: 0 } }, ...BOLT_MAT_SRC,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 14;
  mesh.userData = { t: 0, life: 0.45, big: true, from: new THREE.Vector3(), to: new THREE.Vector3(), width: 1, branches: 3, rejit: 0, light: null, lightI: 0 };
  scene.add(mesh); BOLTS.push(mesh);
}
let boltIdx = 0;
// 產生鋸齒折線並寫成帶狀 quad
const _pts = [];
for (let i = 0; i < 40; i++) _pts.push(new THREE.Vector3());
function jagged(from, to, n, amp, out) {          // out: Vector3 陣列，回傳點數 n+1
  _v1.subVectors(to, from); const L = _v1.length(); _v1.normalize();
  _v2.set(0, 1, 0); if (Math.abs(_v1.y) > 0.9) _v2.set(1, 0, 0);
  _v3.crossVectors(_v1, _v2).normalize(); _v2.crossVectors(_v3, _v1).normalize();
  let ox = 0, oy = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, taper = Math.sin(Math.PI * t);
    ox += (Math.random() - 0.5) * amp * L / n * 2.2; oy += (Math.random() - 0.5) * amp * L / n * 2.2;
    ox *= 0.86; oy *= 0.86;
    const sx = ox * taper + (Math.random() - 0.5) * amp * L * 0.02, sy = oy * taper + (Math.random() - 0.5) * amp * L * 0.02;
    out[i].copy(from).addScaledVector(_v1, L * t).addScaledVector(_v3, i === 0 || i === n ? 0 : sx).addScaledVector(_v2, i === 0 || i === n ? 0 : sy);
  }
  return n + 1;
}
function writeStrip(geo, st, pts, n, w0, w1) {    // st: {v, i} 目前寫入位置
  const P = geo.attributes.position.array, U = geo.attributes.aUv.array, I = geo.index.array;
  if (st.v + n > BOLT_MAX_PTS) return;
  for (let k = 0; k < n; k++) {
    const p = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
    _v1.subVectors(b, a).normalize(); _v2.subVectors(camera.position, p).normalize();
    _v3.crossVectors(_v1, _v2).normalize();
    const t = k / (n - 1), w = (w0 + (w1 - w0) * t) * 0.5;
    const vi = st.v + k;
    P[vi * 6] = p.x + _v3.x * w; P[vi * 6 + 1] = p.y + _v3.y * w; P[vi * 6 + 2] = p.z + _v3.z * w;
    P[vi * 6 + 3] = p.x - _v3.x * w; P[vi * 6 + 4] = p.y - _v3.y * w; P[vi * 6 + 5] = p.z - _v3.z * w;
    U[vi * 4] = 1; U[vi * 4 + 1] = Math.min(1, t * 4 + 0.6); U[vi * 4 + 2] = -1; U[vi * 4 + 3] = Math.min(1, t * 4 + 0.6);
    if (k < n - 1 && st.i + 6 <= BOLT_MAX_SEG * 6) {
      const A = vi * 2, B = A + 1, C = A + 2, D = A + 3;
      I[st.i++] = A; I[st.i++] = B; I[st.i++] = C; I[st.i++] = B; I[st.i++] = D; I[st.i++] = C;
    }
  }
  st.v += n;
}
const _st = { v: 0, i: 0 };
const _bp = [];
for (let i = 0; i < 20; i++) _bp.push(new THREE.Vector3());
function buildBolt(mesh) {
  const u = mesh.userData, g = mesh.geometry; _st.v = 0; _st.i = 0;
  const segs = u.big ? 22 : 7;
  const n = jagged(u.from, u.to, segs, u.big ? 0.22 : 0.35, _pts);
  writeStrip(g, _st, _pts, n, u.width, u.width * 0.6);
  for (let b = 0; b < u.branches; b++) {
    const k = 3 + (Math.random() * (n - 7) | 0);
    const start = _pts[k];
    _v4.subVectors(u.to, u.from); const L = _v4.length() * rnd(0.18, 0.38);
    randDir(_v1); _v4.normalize().multiplyScalar(0.8).add(_v1.multiplyScalar(0.9)).normalize();
    _v2.copy(start).addScaledVector(_v4, L);
    const m = jagged(start, _v2, 8, 0.4, _bp);
    writeStrip(g, _st, _bp, m, u.width * 0.5, u.width * 0.1);
  }
  g.attributes.position.needsUpdate = true; g.attributes.aUv.needsUpdate = true; g.index.needsUpdate = true;
  g.setDrawRange(0, _st.i);
}
function spawnBolt(from, to, color, big, width, branches, life) {
  const mesh = BOLTS[boltIdx = (boltIdx + 1) % BOLTS.length];
  const u = mesh.userData; u.from.copy(from); u.to.copy(to); u.big = big; u.width = width; u.branches = branches;
  u.t = 0; u.life = life; u.rejit = 0; u.light = null;
  mesh.material.uniforms.uColor.value.copy(col(color, 0x5aa0ff)).multiplyScalar(1.3);
  mesh.visible = true; buildBolt(mesh);
  return mesh;
}
// 閃爍曲線：亮 → 暗 → 亮 → 暗 → 亮 → 消失
function boltFlicker(t, life) {
  const x = t / life;
  if (x < 0.16) return 1.4;
  if (x < 0.26) return 0.25;
  if (x < 0.42) return 1.1;
  if (x < 0.52) return 0.2;
  if (x < 0.68) return 0.9;
  return Math.max(0, 0.9 * (1 - (x - 0.68) / 0.32));
}

// ---------- 符文法陣 ----------
function makeRuneTextures() {
  const S = 1024, C = S / 2;
  const mk = () => { const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 10; return [cv, g]; };
  let seed = 1234; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ring = (g, r, w) => { g.lineWidth = w; g.beginPath(); g.arc(C, C, r * C, 0, TAU); g.stroke(); };
  // 原創符號：在 [-1,1] 框內組合 2~4 筆
  const glyph = (g, size) => {
    const k = 2 + (R() * 3 | 0); g.lineWidth = Math.max(3, size * 0.14);
    g.beginPath(); g.moveTo(0, -size); g.lineTo(0, size); g.stroke();       // 主幹
    for (let j = 0; j < k; j++) {
      const t = R() * 6 | 0, y = (R() * 2 - 1) * size * 0.7, sd = R() < 0.5 ? -1 : 1;
      g.beginPath();
      if (t === 0) { g.moveTo(0, y); g.lineTo(sd * size * 0.6, y - size * 0.35); }
      else if (t === 1) { g.moveTo(-size * 0.5, y); g.lineTo(size * 0.5, y); }
      else if (t === 2) { g.arc(sd * size * 0.3, y, size * 0.28, 0, TAU); }
      else if (t === 3) { g.moveTo(sd * size * 0.55, y - size * 0.3); g.lineTo(0, y); g.lineTo(sd * size * 0.55, y + size * 0.3); }
      else if (t === 4) { g.arc(0, y, size * 0.45, sd > 0 ? 0 : Math.PI, sd > 0 ? Math.PI : TAU); }
      else { g.moveTo(sd * size * 0.5, y); g.arc(sd * size * 0.5, y, size * 0.08, 0, TAU); }
      g.stroke();
    }
  };
  const glyphRing = (g, r, n, size) => {
    for (let i = 0; i < n; i++) { const a = i / n * TAU;
      g.save(); g.translate(C + Math.cos(a) * r * C, C + Math.sin(a) * r * C); g.rotate(a + Math.PI / 2); glyph(g, size); g.restore(); }
  };
  // 外層：雙圓環＋符文帶＋刻度
  const [cvA, a] = mk();
  ring(a, 0.975, 10); ring(a, 0.935, 4); glyphRing(a, 0.86, 30, 30); ring(a, 0.785, 6);
  a.lineWidth = 4;
  for (let i = 0; i < 72; i++) { const ang = i / 72 * TAU, r0 = 0.74, r1 = i % 3 === 0 ? 0.70 : 0.725;
    a.beginPath(); a.moveTo(C + Math.cos(ang) * r0 * C, C + Math.sin(ang) * r0 * C); a.lineTo(C + Math.cos(ang) * r1 * C, C + Math.sin(ang) * r1 * C); a.stroke(); }
  for (let i = 0; i < 8; i++) { const ang = i / 8 * TAU + 0.2; a.beginPath(); a.arc(C + Math.cos(ang) * 0.975 * C, C + Math.sin(ang) * 0.975 * C, 18, 0, TAU); a.fill(); }
  // 內層：六芒星＋放射線＋內圈小符文
  const [cvB, b] = mk();
  ring(b, 0.665, 7); ring(b, 0.36, 6); ring(b, 0.32, 3); ring(b, 0.12, 6);
  b.lineWidth = 7;
  for (let s = 0; s < 2; s++) { b.beginPath();
    for (let i = 0; i <= 3; i++) { const ang = (i / 3) * TAU + s * Math.PI / 3 - Math.PI / 2; const x = C + Math.cos(ang) * 0.66 * C, y = C + Math.sin(ang) * 0.66 * C; i ? b.lineTo(x, y) : b.moveTo(x, y); }
    b.stroke(); }
  b.lineWidth = 3;
  for (let i = 0; i < 24; i++) { const ang = i / 24 * TAU;
    b.beginPath(); b.moveTo(C + Math.cos(ang) * 0.13 * C, C + Math.sin(ang) * 0.13 * C); b.lineTo(C + Math.cos(ang) * (i % 2 ? 0.30 : 0.62) * C, C + Math.sin(ang) * (i % 2 ? 0.30 : 0.62) * C); b.stroke(); }
  for (let i = 0; i < 6; i++) { const ang = i / 6 * TAU - Math.PI / 2; b.lineWidth = 5;
    b.beginPath(); b.arc(C + Math.cos(ang) * 0.66 * C, C + Math.sin(ang) * 0.66 * C, 26, 0, TAU); b.stroke();
    b.beginPath(); b.arc(C + Math.cos(ang) * 0.66 * C, C + Math.sin(ang) * 0.66 * C, 9, 0, TAU); b.fill(); }
  glyphRing(b, 0.5, 12, 22);
  // 光暈：柔和的外環
  const cvG = document.createElement('canvas'); cvG.width = cvG.height = 256; const gg = cvG.getContext('2d');
  const gr = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.76, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.84, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  gg.fillStyle = gr; gg.fillRect(0, 0, 256, 256);
  const tex = cv => { const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t; };
  return { outer: tex(cvA), inner: tex(cvB), glow: tex(cvG) };
}
let RUNE_TEX = null;
const RUNE_MAT_SRC = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
  uniform sampler2D uMap; uniform vec3 uColor; uniform float uI; uniform float uWhite; uniform float uOcc; varying vec2 vUv;
  void main(){
    float a = texture2D(uMap, vUv).a;
    if (a < 0.004) discard;
    vec3 c = uColor * a * uI + vec3(1.0) * pow(a, 4.0) * uI * uWhite;
    gl_FragColor = vec4(c, a * uOcc * min(1.0, uI));     // premultiplied：部分遮擋背景，白天也看得出顏色
  }`,
};
const runeGeo = new THREE.PlaneGeometry(2, 2);
const RUNES = new Set();
function runeMat(map, white, occ) {
  return new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uColor: { value: new THREE.Color() }, uI: { value: 1 }, uWhite: { value: white }, uOcc: { value: occ } }, ...RUNE_MAT_SRC,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

// ---------- 太陽 ----------
const SUN_SRC = {
  vertexShader: `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  ${GLSL_NOISE}
  void main(){ vP = position; vec3 q = position + normal * (vnoise(position * 3.0 + vec3(0.0, -uTime * 1.2, uTime * 0.7)) - 0.5) * 0.09;
    vec4 wp = modelMatrix * vec4(q,1.0); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragmentShader: /* glsl */`
  uniform float uTime; uniform float uI; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  ${GLSL_NOISE}
  void main(){
    vec3 p = vP * 2.2;
    float n = fbm(p + vec3(uTime * 0.25, -uTime * 0.35, uTime * 0.2));
    float n2 = fbm(p * 2.3 - vec3(0.0, uTime * 0.6, uTime * 0.3) + n * 1.5);    // 扭曲流動的翻騰表面
    float facing = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
    float heat = 0.18 + smoothstep(0.32, 0.72, n2) * 0.78 + pow(facing, 2.0) * 0.08;
    heat -= smoothstep(0.5, 0.7, n) * 0.22;                // 暗斑
    float h = clamp(heat, 0.0, 1.0);
    vec3 c = mix(vec3(0.45, 0.035, 0.0), vec3(1.3, 0.15, 0.0), smoothstep(0.1, 0.4, h));
    c = mix(c, vec3(1.9, 0.48, 0.02), smoothstep(0.4, 0.7, h));
    c = mix(c, vec3(2.5, 1.1, 0.12), smoothstep(0.72, 0.95, h));
    c *= 0.6 + 0.4 * uI;
    c = mix(c * vec3(1.0, 0.45, 0.2), c, smoothstep(0.0, 0.5, facing));      // 邊緣偏橘紅
    gl_FragColor = vec4(c, 1.0);
  }`,
};
const CORONA_SRC = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
  uniform float uTime; uniform float uI; uniform vec3 uC; varying vec2 vUv;
  ${GLSL_NOISE}
  void main(){
    vec2 d = (vUv - 0.5) * 2.0; float r = length(d); float a = atan(d.y, d.x);
    float rays = fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, uTime * 0.5 - r * 2.0));
    float edge = 0.40;                                   // 太陽本體的半徑（相對）
    float g = exp(-(r - edge) * (9.0 - rays * 6.0)) * smoothstep(edge * 0.92, edge, r);
    g *= 1.0 - smoothstep(0.85, 1.0, r);
    g *= uI;
    gl_FragColor = vec4(uC * g, min(1.0, g * 0.55));
  }`,
};
const SUNS = new Set();

// ---------- 黑洞 ----------
const VCORE_SRC = {
  vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition-wp.xyz); gl_Position = projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: `uniform float uI; varying vec3 vN; varying vec3 vV;
  void main(){ float f = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0); float rim = pow(f, 3.0);
    gl_FragColor = vec4(vec3(0.9, 0.3, 1.6) * rim * 1.6 * uI, 1.0); }`,
};
const VDISC_SRC = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
  uniform float uTime; uniform float uI; uniform float uSpeed; varying vec2 vUv;
  ${GLSL_NOISE}
  void main(){
    vec2 d = (vUv - 0.5) * 2.0; float r = length(d); if (r > 1.0 || r < 0.3) discard;
    float a = atan(d.y, d.x);
    float sp = a * 3.0 + log(r) * 7.0 + uTime * uSpeed;           // 螺旋紋，相位隨時間往內流
    float bands = 0.5 + 0.5 * sin(sp);
    float n = vnoise(vec3(cos(a) * 4.0, sin(a) * 4.0, r * 6.0 + uTime * uSpeed * 0.4));
    float streak = pow(bands, 3.0) * (0.55 + 0.9 * n);
    float prof = smoothstep(0.3, 0.4, r) * pow(1.0 - r, 1.2);
    float hot = 1.0 - smoothstep(0.25, 0.6, r);
    vec3 c = mix(vec3(0.45, 0.08, 0.9), vec3(1.6, 0.45, 1.3), hot) + vec3(1.2, 0.9, 1.4) * pow(hot, 3.0) * 0.8;
    float g = (streak * 1.5 + 0.2) * prof * 1.5;
    gl_FragColor = vec4(c * g * uI, 1.0);
  }`,
};
const VHALO_SRC = {   // 面向鏡頭的光暈環＋暗色吸收
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
  uniform float uTime; uniform float uI; uniform float uDark; varying vec2 vUv;
  void main(){
    vec2 d = (vUv - 0.5) * 2.0; float r = length(d); float a = atan(d.y, d.x);
    if (uDark > 0.5) {                          // 暗色吸收層（normal blending）
      float al = (1.0 - smoothstep(0.24, 0.8, r)) * 0.7 * uI;
      gl_FragColor = vec4(0.05, 0.0, 0.08, al); return; }
    float ring = exp(-pow((r - 0.275) * 22.0, 2.0)) * (0.8 + 0.3 * sin(a * 5.0 + uTime * 4.0));
    float glow = exp(-max(0.0, r - 0.25) * 6.0) * 0.35 * step(0.22, r);
    vec3 c = vec3(1.1, 0.35, 1.6) * ring * 0.8 + vec3(0.5, 0.1, 0.9) * glow * 0.7;
    gl_FragColor = vec4(c * uI * (1.0 - smoothstep(0.8, 1.0, r)), 1.0);
  }`,
};
const VORTS = new Set();

// ---------- 持續效果列表 ----------
const FIRES = [];       // {pos, scale, end, acc, accS}
const ARCS = [];        // {pos, radius, end, acc}
const MAX_FIRES = 24;

// ================= API =================
const C_FIRE0 = new THREE.Color(), C_FIRE1 = new THREE.Color(), C_TMP = new THREE.Color(), C_TMP2 = new THREE.Color();

function emitFlame(x, y, z, s, vx, vy, vz, life, size, hot = 1, drag = 2.2, grav = 3, occ = 0.8) {
  const e = E0();
  e.x = x; e.y = y; e.z = z; e.vx = vx; e.vy = vy; e.vz = vz; e.life = life; e.drag = drag; e.grav = grav;
  e.s0 = size * rnd(0.7, 1.1); e.s1 = size * rnd(0.25, 0.5); e.spin = rnd(-2, 2);
  e.r0 = 1.9 * hot; e.g0 = 0.38 * hot * hot; e.b0 = 0.025 * hot; e.r1 = 0.55; e.g1 = 0.03; e.b1 = 0.0; e.a = 0.95; e.occ = occ; e.tex = Math.random() < 0.7 ? TEX.FLAME : TEX.SOFT;
  ADD.emit(e);
}
function emitSmoke(x, y, z, vx, vy, vz, life, s0, s1, dark = 0.12, light = 0.45, alpha = 0.65, delay = 0) {
  const e = E0();
  e.x = x; e.y = y; e.z = z; e.vx = vx; e.vy = vy; e.vz = vz; e.life = life; e.drag = 0.8; e.grav = 0.6;
  e.s0 = s0; e.s1 = s1; e.spin = rnd(-0.6, 0.6); e.delay = delay;
  e.r0 = dark; e.g0 = dark * 0.95; e.b0 = dark * 0.92; e.r1 = light; e.g1 = light; e.b1 = light * 1.02; e.a = alpha; e.tex = TEX.SMOKE;
  NRM.emit(e);
}
function emitSpark(x, y, z, c, speed, life, size, grav = -14, delay = 0) {
  const e = E0(); randDir(_v4);
  e.x = x; e.y = y; e.z = z; e.vx = _v4.x * speed; e.vy = Math.abs(_v4.y) * speed * 1.1 + speed * 0.2; e.vz = _v4.z * speed;
  e.life = life; e.drag = 1.2; e.grav = grav; e.s0 = size; e.s1 = size * 0.3; e.delay = delay;
  setC0(c, 2.6); setC1(c, 1.2); e.tex = Math.random() < 0.5 ? TEX.STAR : TEX.SOFT;
  ADD.emit(e);
}
function emitChip(x, y, z, c, speed, size, tex = TEX.CHIP) {
  const e = E0(); randDir(_v4);
  e.x = x; e.y = y; e.z = z; e.vx = _v4.x * speed; e.vy = Math.abs(_v4.y) * speed + speed * 0.4; e.vz = _v4.z * speed;
  e.life = rnd(0.7, 1.3); e.drag = 0.3; e.grav = -22; e.s0 = size; e.s1 = size * 0.8; e.spin = rnd(-10, 10);
  setC0(c); setC1(c, 0.85); e.a = 1.6; e.tex = tex;
  NRM.emit(e);
}

export const VFX = {
  // 大火球爆炸
  explosion(pos, scale = 1) {
    const s = scale, q = Q(), x = pos.x, y = pos.y, z = pos.z;
    const cnt = k => Math.round(k * q * Math.min(1.8, Math.sqrt(s)));
    // 1. 白色瞬間閃光
    _v1.set(x, y + 3 * s, z); flash(_v1, 30 * s, 0xfff2d0, 0.16, 2.2, false);
    // 2. 膨脹火球
    const fb = FIREBALLS[fbIdx = (fbIdx + 1) % FIREBALLS.length];
    fb.visible = true; fb.userData.t = 0; fb.userData.life = 1.5; fb.userData.R = 9 * s; fb.userData.base.set(x, y + 1.5 * s, z);
    fb.position.copy(fb.userData.base); fb.scale.setScalar(0.01); fb.material.uniforms.uSeed.value = Math.random() * 100;
    // 3a. 火焰粒子（往外爆＋浮起）
    for (let i = 0, n = cnt(170); i < n; i++) {
      randDir(_v4); const sp = rnd(14, 42) * s;
      emitFlame(x + _v4.x * s, y + Math.abs(_v4.y) * 2 * s + 1, z + _v4.z * s, s,
        _v4.x * sp, Math.abs(_v4.y) * sp * 0.8 + rnd(3, 8) * s, _v4.z * sp, rnd(0.7, 1.4), rnd(6, 11) * s, rnd(0.85, 1.25), 2.4, 5 * s);
    }
    // 3b. 一圈大型翻滾火團（讓火球輪廓破碎、像參考圖那樣滿畫面）
    for (let i = 0, n = cnt(70); i < n; i++) {
      randDir(_v4); _v4.y = Math.abs(_v4.y) * 0.9 + 0.1; const r = rnd(2, 9) * s, sp = rnd(4, 10) * s;
      const e = E0();
      e.x = x + _v4.x * r; e.y = y + 2 * s + _v4.y * r; e.z = z + _v4.z * r;
      e.vx = _v4.x * sp; e.vy = _v4.y * sp + rnd(2, 5) * s; e.vz = _v4.z * sp; e.life = rnd(1.0, 1.9); e.drag = 1.6; e.grav = 3 * s;
      e.s0 = rnd(9, 16) * s; e.s1 = rnd(12, 18) * s; e.spin = rnd(-1.5, 1.5); e.delay = rnd(0, 0.12);
      const hot = rnd(0.8, 1.2); e.r0 = 1.8 * hot; e.g0 = 0.3 * hot; e.b0 = 0.02 * hot; e.r1 = 0.2; e.g1 = 0.02; e.b1 = 0.005;
      e.a = 1; e.occ = 0.92; e.tex = TEX.FLAME; ADD.emit(e);
    }
    // 貼地火焰環
    for (let i = 0, n = cnt(70); i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(18, 32) * s;
      emitFlame(x, y + 0.8, z, s, Math.cos(a) * sp, rnd(0.5, 2) * s, Math.sin(a) * sp, rnd(0.6, 1.1), rnd(5, 9) * s, 0.9, 2.6, 2);
    }
    // 4. 往上捲的黑煙柱（延遲出現，慢慢散開）
    for (let i = 0, n = cnt(70); i < n; i++) {
      const a = Math.random() * TAU, r = Math.random() * 6 * s, up = rnd(4, 13) * s;
      emitSmoke(x + Math.cos(a) * r, y + rnd(1, 6) * s, z + Math.sin(a) * r,
        Math.cos(a) * rnd(1, 5) * s, up, Math.sin(a) * rnd(1, 5) * s, rnd(3.5, 6), rnd(8, 12) * s, rnd(18, 28) * s, 0.06, 0.38, 0.75, rnd(0.25, 0.9));
    }
    // 5. 火星、碎石
    for (let i = 0, n = cnt(90); i < n; i++) emitSpark(x, y + 2 * s, z, C_TMP.setRGB(1, 0.55, 0.15), rnd(14, 34) * s, rnd(1, 2.2), rnd(0.5, 1.1) * s);
    for (let i = 0, n = cnt(40); i < n; i++) emitChip(x, y + 1.5 * s, z, C_TMP.setRGB(0.28, 0.24, 0.22), rnd(10, 26) * s, rnd(0.6, 1.4) * s);
    // 6. 地面衝擊波環
    _v1.set(x, y + 0.15, z); VFX.shockwave(_v1, 22 * s, 0xffb070);
    // 7. 暫時的火光
    _v1.set(x, y + 6 * s, z); flashLight(_v1, 0xff7a30, 900 * s, 3.5);
    bus.emit('shake', { amount: Math.min(1, 0.55 * s) });
  },

  // 持續燃燒
  fire(pos, duration = 6, scale = 1) {
    if (FIRES.length >= MAX_FIRES) {                 // 超過上限：把最舊的縮短
      let shortened = 0;
      for (const f of FIRES) { if (f.end > T + 0.8) { f.end = T + 0.8; if (++shortened >= 1) break; } }
      if (FIRES.length >= MAX_FIRES + 8) FIRES.shift();
    }
    FIRES.push({ x: pos.x, y: pos.y, z: pos.z, s: scale, start: T, end: T + duration, acc: 0, accS: 0, accE: 0 });
  },

  smoke(pos, scale = 1) {
    const n = Math.round(10 * Q() * Math.min(2, scale));
    for (let i = 0; i < n; i++) emitSmoke(pos.x + rnd(-1, 1) * scale, pos.y + rnd(0, 1) * scale, pos.z + rnd(-1, 1) * scale,
      rnd(-1, 1) * scale, rnd(1.5, 4) * scale, rnd(-1, 1) * scale, rnd(2, 3.5), 3 * scale, 8 * scale, 0.18, 0.55, 0.6, rnd(0, 0.2));
  },

  dust(pos, scale = 1, tint) {
    const c = col(tint, 0xc8b596); const n = Math.round(8 * Q() * Math.min(2, scale));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(2, 6) * scale;
      const e = E0(); e.x = pos.x; e.y = pos.y + 0.3; e.z = pos.z; e.vx = Math.cos(a) * sp; e.vy = rnd(0.5, 3) * scale; e.vz = Math.sin(a) * sp;
      e.life = rnd(1.8, 3.2); e.drag = 1.8; e.grav = 0.4; e.s0 = 3 * scale; e.s1 = 9 * scale; e.spin = rnd(-0.5, 0.5);
      setC0(c, 0.95); setC1(c, 1.15); e.a = 0.85; e.tex = TEX.SMOKE; NRM.emit(e);
    }
  },

  sparks(pos, color = 0xffc060, n = 20) {
    const c = C_TMP2.copy(col(color));
    n = Math.round(n * Q());
    for (let i = 0; i < n; i++) emitSpark(pos.x, pos.y, pos.z, c, rnd(6, 18), rnd(0.4, 1.1), rnd(0.25, 0.6));
  },

  shockwave(pos, radius = 10, color = 0xffd2a0) {
    const r = RINGS[ringIdx = (ringIdx + 1) % RINGS.length];
    r.position.set(pos.x, pos.y + 0.12, pos.z); r.visible = true; r.userData.t = 0; r.userData.life = 0.75; r.userData.radius = radius;
    r.scale.setScalar(radius); r.material.uniforms.uAge.value = 0; r.material.uniforms.uColor.value.copy(col(color)).multiplyScalar(1.6);
  },

  // 符文法陣
  runeCircle(opts = {}) {
    if (!RUNE_TEX) RUNE_TEX = makeRuneTextures();
    const facing = opts.facing || 'up';
    const color = new THREE.Color(); color.copy(col(opts.color, 0xffcc55));
    const group = new THREE.Group();
    const tilt = new THREE.Group(); group.add(tilt);         // 面向設定在 tilt
    if (facing === 'up') tilt.rotation.x = -Math.PI / 2;
    else if (facing === 'down') tilt.rotation.x = Math.PI / 2;
    const glow = new THREE.Mesh(runeGeo, runeMat(RUNE_TEX.glow, 0, 0.75)); glow.scale.setScalar(1.28);
    const outer = new THREE.Mesh(runeGeo, runeMat(RUNE_TEX.outer, 0.18, 0.7));
    const inner = new THREE.Mesh(runeGeo, runeMat(RUNE_TEX.inner, 0.18, 0.7)); inner.position.z = 0.02;
    glow.renderOrder = 12; outer.renderOrder = 13; inner.renderOrder = 13;
    for (const m of [glow, outer, inner]) { m.frustumCulled = false; tilt.add(m); }
    scene.add(group);
    const st = { group, tilt, glow, outer, inner, color, facing, radius: opts.radius || 6, charge: 0, cv: 0, pulse: 0, visible: true, fade: 1, dying: false, spinA: 0, spinB: 0, born: T, acc: 0 };
    group.position.copy(opts.pos || _v1.set(0, 0, 0));
    RUNES.add(st);
    const h = {
      setPos(v) { group.position.copy(v); if (facing === 'up') group.position.y += 0.06; return h; },
      setRadius(r) { st.radius = r; return h; },
      setCharge(c) { st.charge = Math.max(0, Math.min(1, c)); return h; },
      setVisible(b) { st.visible = !!b; group.visible = !!b; return h; },
      setColor(c) { st.color.copy(col(c)); return h; },
      pulse() { st.pulse = 1; return h; },
      dispose() { st.dying = true; },
      get object() { return group; },
    };
    if (opts.pos) h.setPos(opts.pos);
    return h;
  },

  // 巨大太陽火球
  sun() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uI: { value: 1 } }, ...SUN_SRC }));
    const corona = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uI: { value: 1 }, uC: { value: new THREE.Color(1.3, 0.3, 0.02) } }, ...CORONA_SRC,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    corona.scale.setScalar(5); corona.renderOrder = 9; body.renderOrder = 6;
    group.add(body); scene.add(group); scene.add(corona);
    const st = { group, body, corona, scale: 1, sv: 0, charge: 0, cv: 0, acc: 0 };
    SUNS.add(st);
    return {
      setPos(v) { group.position.copy(v); return this; },
      setScale(s) { st.scale = s; return this; },
      setCharge(c) { st.charge = Math.max(0, Math.min(1, c)); return this; },
      get object() { return group; },
      dispose() { SUNS.delete(st); scene.remove(group); scene.remove(corona);
        body.geometry.dispose(); body.material.dispose(); corona.geometry.dispose(); corona.material.dispose(); },
    };
  },

  // 落雷：主雷＋分岔，閃爍 2~3 次
  lightning(from, to, color = 0x6aa8ff) {
    const L = from.distanceTo(to);
    const b = spawnBolt(from, to, color, true, Math.max(2, L * 0.12), 2 + (Math.random() * 3 | 0), 0.5);
    _v1.copy(to); _v1.y += 4;                        // 燈不可貼地（距離 0 會產生 NaN）
    b.userData.light = flashLight(_v1, C_TMP.copy(col(color, 0x6aa8ff)).lerp(C_TMP2.setRGB(1, 1, 1), 0.35), 450, 0);
    b.userData.lightI = 450;
    _v1.copy(to); _v1.y += 0.5;
    flash(_v1, 16, col(color, 0x6aa8ff).getHex(), 0.25, 3);
    _v1.copy(to).lerp(from, 0.5); flash(_v1, 30, 0xbfd8ff, 0.1, 1.2, false);
    VFX.sparks(to, 0xbfe0ff, 40);
    VFX.shockwave(to, 7, 0x9fc8ff);
    bus.emit('shake', { amount: 0.25 });
  },

  groundArcs(pos, radius = 5, duration = 1.5) {
    ARCS.push({ x: pos.x, y: pos.y, z: pos.z, r: radius, end: T + duration, acc: 0 });
  },

  // 紫黑色引力黑洞
  vortex(pos) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ uniforms: { uI: { value: 1 } }, ...VCORE_SRC }));
    core.renderOrder = 7;
    const discU = { uTime: { value: 0 }, uI: { value: 1 }, uSpeed: { value: 3 } };
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: discU, ...VDISC_SRC,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    disc.rotation.x = -Math.PI / 2 + 0.38; disc.renderOrder = 13;
    const disc2 = new THREE.Mesh(disc.geometry, disc.material); disc2.rotation.x = -Math.PI / 2 + 0.38; disc2.rotation.z = 0; disc2.scale.setScalar(0.62); disc2.renderOrder = 13;
    const haloU = { uTime: discU.uTime, uI: { value: 1 }, uDark: { value: 0 } };
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: haloU, ...VHALO_SRC,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.renderOrder = 14;
    const darkU = { uTime: discU.uTime, uI: { value: 1 }, uDark: { value: 1 } };
    const dark = new THREE.Mesh(halo.geometry, new THREE.ShaderMaterial({ uniforms: darkU, ...VHALO_SRC, transparent: true, depthWrite: false }));
    dark.renderOrder = 4;
    const bb = new THREE.Group(); bb.add(dark, halo);            // 面向鏡頭
    group.add(bb, disc, disc2, core);
    group.position.copy(pos); scene.add(group);
    const st = { group, core, disc, disc2, bb, halo, dark, discU, haloU, darkU, strength: 0.6, sv: 0, acc: 0, dying: false, die: 0, spin: 0 };
    VORTS.add(st);
    return {
      setPos(v) { group.position.copy(v); return this; },
      setStrength(s) { st.strength = Math.max(0, Math.min(1, s)); return this; },
      get object() { return group; },
      dispose() { st.dying = true; },
    };
  },

  // 投射物拖尾
  trail(pos, color = 0xffd080, size = 1) {
    const c = col(color);
    for (let i = 0; i < 2; i++) {
      const e = E0(); e.x = pos.x + rnd(-0.2, 0.2) * size; e.y = pos.y + rnd(-0.2, 0.2) * size; e.z = pos.z + rnd(-0.2, 0.2) * size;
      e.vx = rnd(-0.5, 0.5); e.vy = rnd(0, 1); e.vz = rnd(-0.5, 0.5); e.life = rnd(0.3, 0.55); e.drag = 1;
      e.s0 = size * rnd(1.2, 2); e.s1 = size * 0.2; setC0(c, 2.4); setC1(c, 0.8); e.tex = i ? TEX.SOFT : TEX.STAR; e.spin = rnd(-3, 3);
      ADD.emit(e);
    }
  },

  update(dt) {
    T += dt;
    ensurePooled();
    // 粒子尺寸換算：像素/公尺（在距離 1 公尺時）
    const hpx = (canvas && canvas.height) || innerHeight;
    const px = hpx / (2 * Math.tan(camera.fov * Math.PI / 360));
    ADD.uni.uPx.value = NRM.uni.uPx.value = px;
    ADD.uni.uTime.value = NRM.uni.uTime.value = T;
    const q = Q();

    // 光源衰減
    for (const L of LIGHTS) { const u = L.userData; if (u.k > 0) u.i *= Math.exp(-u.k * dt); L.intensity = u.i < 5 ? 0 : u.i; }

    // 閃光
    for (const s of FLASHES) { if (!s.visible) continue; const u = s.userData; u.t += dt; const k = u.t / u.life;
      if (k >= 1) { s.visible = false; continue; }
      s.scale.setScalar(u.size * (0.7 + 0.6 * k)); s.material.color.copy(u.base).multiplyScalar((1 - k) * (1 - k)); }

    // 火球
    for (const fb of FIREBALLS) { if (!fb.visible) continue; const u = fb.userData; u.t += dt; const k = u.t / u.life;
      if (k >= 1) { fb.visible = false; continue; }
      const r = u.R * (0.15 + 0.85 * (1 - Math.exp(-u.t * 7))) * (1 + k * 0.35);
      fb.scale.setScalar(r); fb.position.copy(u.base); fb.position.y += u.t * u.t * 2.5 + r * 0.25;
      fb.material.uniforms.uAge.value = k; fb.material.uniforms.uTime.value = T; }

    // 衝擊波
    for (const r of RINGS) { if (!r.visible) continue; const u = r.userData; u.t += dt; const k = u.t / u.life;
      if (k >= 1) { r.visible = false; continue; } r.material.uniforms.uAge.value = k; }

    // 閃電
    for (const b of BOLTS) { if (!b.visible) continue; const u = b.userData; u.t += dt;
      if (u.t >= u.life) { b.visible = false; b.material.uniforms.uI.value = 0; continue; }
      const f = u.big ? boltFlicker(u.t, u.life) : (1 - u.t / u.life) * 2.0 * (Math.random() < 0.3 ? 0.4 : 1);
      if (u.big) { const ph = u.t / u.life; const seg = ph < 0.26 ? 0 : ph < 0.52 ? 1 : 2; if (seg !== u.rejit) { u.rejit = seg; buildBolt(b); } }
      b.material.uniforms.uI.value = f;
      if (u.light) { u.light.userData.i = u.lightI * f; u.light.userData.k = 0; if (u.t + dt >= u.life) { u.light.userData.k = 8; u.light = null; } } }

    // 持續火焰
    for (let i = FIRES.length - 1; i >= 0; i--) {
      const f = FIRES[i]; if (T >= f.end) { FIRES.splice(i, 1); continue; }
      const s = f.s, rem = f.end - T, life = Math.min(1, (T - f.start) / 0.4) * Math.min(1, rem / 1.2);
      f.acc += dt * 50 * q * Math.sqrt(s) * life; f.accS += dt * 6 * q * life; f.accE += dt * 4 * q * life;
      while (f.acc >= 1) { f.acc--; const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 2.4 * s;
        emitFlame(f.x + Math.cos(a) * r, f.y + 0.5, f.z + Math.sin(a) * r, s, rnd(-0.8, 0.8) * s, rnd(4, 8) * s, rnd(-0.8, 0.8) * s,
          rnd(0.7, 1.3), (rnd(4.5, 7) * (1 - r / (3.2 * s)) + 1.5) * s, rnd(0.9, 1.25), 0.9, 6 * s); }
      while (f.accS >= 1) { f.accS--; emitSmoke(f.x + rnd(-1, 1) * s, f.y + rnd(5, 7) * s, f.z + rnd(-1, 1) * s,
        rnd(-0.8, 0.8), rnd(2.5, 4.5) * s, rnd(-0.8, 0.8), rnd(3, 5), 4 * s, 11 * s, 0.08, 0.36, 0.6); }
      while (f.accE >= 1) { f.accE--; const e = E0(); e.x = f.x + rnd(-1, 1) * s; e.y = f.y + rnd(1, 3) * s; e.z = f.z + rnd(-1, 1) * s;
        e.vx = rnd(-1, 1); e.vy = rnd(3, 7) * s; e.vz = rnd(-1, 1); e.life = rnd(1, 2); e.drag = 0.6; e.grav = 0.5; e.s0 = 0.35 * s; e.s1 = 0.1;
        e.r0 = 3; e.g0 = 0.9; e.b0 = 0.1; e.r1 = 1.5; e.g1 = 0.15; e.b1 = 0.0; e.tex = TEX.SOFT; ADD.emit(e); }
    }

    // 地面電弧
    for (let i = ARCS.length - 1; i >= 0; i--) {
      const a = ARCS[i]; if (T >= a.end) { ARCS.splice(i, 1); continue; }
      a.acc += dt * 30 * q;
      while (a.acc >= 1) { a.acc--;
        const a0 = Math.random() * TAU, r0 = Math.random() * a.r * 0.4, a1 = a0 + rnd(-1.2, 1.2), r1 = rnd(0.5, 1) * a.r;
        _a0.set(a.x + Math.cos(a0) * r0, a.y + rnd(0.2, 1.2), a.z + Math.sin(a0) * r0);
        _a1.set(a.x + Math.cos(a1) * r1, a.y + rnd(0.05, 0.3), a.z + Math.sin(a1) * r1);
        spawnBolt(_a0, _a1, 0x7ab6ff, false, rnd(0.5, 0.9), Math.random() < 0.6 ? 1 : 0, rnd(0.1, 0.2));
        if (Math.random() < 0.35) { for (let k = 0; k < 3; k++) emitSpark(_a1.x, _a1.y, _a1.z, C_TMP.setRGB(0.6, 0.8, 1), rnd(3, 8), rnd(0.2, 0.5), 0.3, -10); }
      }
    }

    // 符文法陣
    for (const st of RUNES) {
      st.cv += (st.charge - st.cv) * Math.min(1, dt * 6);
      st.pulse = Math.max(0, st.pulse - dt * 3.2);
      if (st.dying) { st.fade -= dt * 4; if (st.fade <= 0) { RUNES.delete(st); scene.remove(st.group);
        for (const m of [st.glow, st.outer, st.inner]) m.material.dispose(); continue; } }
      else st.fade = Math.min(1, st.fade + dt * 3);
      const appear = Math.min(1, (T - st.born) / 0.35), ease = 1 - Math.pow(1 - appear, 3);
      const c = st.cv, p = st.pulse;
      const sc = st.radius * (0.86 + 0.18 * c + 0.08 * p) * (0.4 + 0.6 * ease);
      st.tilt.scale.setScalar(sc);
      const spd = 0.35 + 2.2 * c;
      st.spinA += dt * spd; st.spinB -= dt * spd * 1.4;
      st.outer.rotation.z = st.spinA; st.inner.rotation.z = st.spinB;
      const I = (0.7 + 0.8 * c + 1.3 * p) * st.fade * ease * (0.95 + 0.05 * Math.sin(T * 20));
      const uo = st.outer.material.uniforms, ui = st.inner.material.uniforms, ug = st.glow.material.uniforms;
      uo.uColor.value.copy(st.color); ui.uColor.value.copy(st.color); ug.uColor.value.copy(st.color);
      uo.uI.value = I; ui.uI.value = I; ug.uI.value = I * (0.22 + 0.3 * c + 0.4 * p);
      if (st.facing === 'camera') st.group.quaternion.copy(camera.quaternion);
      // 蓄力時往上冒的光點
      if (st.visible && c > 0.05 && !st.dying) {
        st.acc += dt * 40 * c * q;
        while (st.acc >= 1) { st.acc--;
          const a = Math.random() * TAU, r = st.radius * rnd(0.3, 1);
          _v1.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(st.tilt.getWorldQuaternion(_q)).add(st.group.position);
          _v2.set(0, 0, st.facing === 'camera' ? -1 : 1).applyQuaternion(_q);   // 法陣法線方向（面向鏡頭的往前方噴，不噴進鏡頭）
          const e = E0(); e.x = _v1.x; e.y = _v1.y; e.z = _v1.z; const sp = rnd(2, 6) * (0.5 + c);
          e.vx = _v2.x * sp; e.vy = _v2.y * sp; e.vz = _v2.z * sp; e.life = rnd(0.5, 1.1); e.drag = 0.5;
          e.s0 = rnd(0.3, 0.7) * Math.max(0.25, st.radius / 6); e.s1 = 0.1; setC0(st.color, 2.5); setC1(st.color, 1); e.tex = TEX.STAR; ADD.emit(e);
        }
      }
    }

    // 太陽
    for (const st of SUNS) {
      st.cv += (st.charge - st.cv) * Math.min(1, dt * 5);
      st.sv += (st.scale - st.sv) * Math.min(1, dt * 8);
      const beat = 1 + Math.sin(T * (4 + st.cv * 6)) * 0.025 * (0.4 + st.cv);
      const R = st.sv * beat;
      st.body.scale.setScalar(R);
      st.body.material.uniforms.uTime.value = T; st.body.material.uniforms.uI.value = 0.75 + 0.6 * st.cv;
      st.corona.position.copy(st.group.position); st.corona.quaternion.copy(camera.quaternion);
      st.corona.scale.setScalar(R * 5.0);
      st.corona.material.uniforms.uTime.value = T; st.corona.material.uniforms.uI.value = 0.6 + 0.6 * st.cv;
      // 表面噴出的火舌
      st.acc += dt * (50 + 60 * st.cv) * q;
      const gp = st.group.position;
      while (st.acc >= 1) { st.acc--;
        randDir(_v4); _v1.copy(gp).addScaledVector(_v4, R * 0.95);
        const sp = R * rnd(0.3, 0.9);
        emitFlame(_v1.x, _v1.y, _v1.z, 1, _v4.x * sp, _v4.y * sp, _v4.z * sp, rnd(0.3, 0.65), R * rnd(0.3, 0.55), rnd(0.75, 1.0), 2.5, 0, 0.97);
      }
    }

    // 黑洞
    for (const st of VORTS) {
      if (st.dying) { st.die += dt * 3.5; if (st.die >= 1) { VORTS.delete(st); scene.remove(st.group);
        for (const m of [st.core, st.disc, st.halo, st.dark]) { m.geometry.dispose(); m.material.dispose(); } continue; } }
      st.sv += (st.strength - st.sv) * Math.min(1, dt * 3);
      const k = st.sv * (1 - st.die * st.die), wob = 1 + Math.sin(T * 9) * 0.03;
      const R = (1.8 + 3.6 * k) * wob;                    // 核心半徑
      st.core.scale.setScalar(R);
      st.disc.scale.setScalar(R * 3.3); st.disc2.scale.setScalar(R * 2.1);
      st.spin += dt * (1.2 + 3 * k);
      st.disc.rotation.z = st.spin * 0.2; st.disc2.rotation.z = -st.spin * 0.13;
      st.discU.uTime.value = T; st.discU.uSpeed.value = 2 + 6 * k; st.discU.uI.value = 0.6 + 0.8 * k;
      st.bb.quaternion.copy(camera.quaternion); st.bb.scale.setScalar(R * 3.8);
      st.haloU.uI.value = 0.7 + 0.6 * k; st.darkU.uI.value = 1;
      // 吸入的粒子流（旋渦軌跡）
      st.acc += dt * (60 + 160 * k) * q * (st.dying ? 0 : 1);
      const gp = st.group.position;
      while (st.acc >= 1) { st.acc--;
        const a = Math.random() * TAU, r = R * rnd(2.2, 4.2);
        const e = E0(); e.x = gp.x + Math.cos(a) * r; e.y = gp.y + rnd(-1, 1) * R * 1.2; e.z = gp.z + Math.sin(a) * r;
        e.vx = e.vy = e.vz = 0; e.life = rnd(0.9, 1.6) / (0.6 + k); e.swirl = 2.5 + 3 * k; e.cx = gp.x; e.cy = gp.y; e.cz = gp.z;
        e.s0 = R * rnd(0.12, 0.28); e.s1 = R * rnd(0.25, 0.4);
        const pink = Math.random() < 0.35;
        e.r0 = pink ? 1.8 : 0.9; e.g0 = pink ? 0.5 : 0.25; e.b0 = pink ? 1.5 : 2.0; e.r1 = 2.2; e.g1 = 1.4; e.b1 = 2.4; e.a = 0.9;
        e.tex = Math.random() < 0.25 ? TEX.STAR : TEX.SOFT; e.spin = rnd(-2, 2); ADD.emit(e);
      }
    }

    ADD.flush(); NRM.flush();
  },
};
// 若別的模組重建場景時把池化物件拿掉，自動加回（每幀只做幾十次 parent 檢查）
let POOLED = null;
function ensurePooled() {
  if (!POOLED) POOLED = [ADD.points, NRM.points, ...LIGHTS, ...FLASHES, ...FIREBALLS, ...RINGS, ...BOLTS];
  for (let i = 0; i < POOLED.length; i++) if (POOLED[i].parent !== scene) scene.add(POOLED[i]);
}
const _q = new THREE.Quaternion(), _a0 = new THREE.Vector3(), _a1 = new THREE.Vector3();

// ---------- chunk:break → 依材質噴塵土/碎屑 ----------
const MAT_FX = {
  stone: { dust: 0xbdb5a6, chip: [0.55, 0.53, 0.5], tex: TEX.CHIP },
  wood: { dust: 0xc9a77a, chip: [0.55, 0.36, 0.2], tex: TEX.SPLINTER },
  roof: { dust: 0xc49080, chip: [0.68, 0.28, 0.2], tex: TEX.CHIP },
  glass: { dust: 0xd8f0ff, chip: [0.75, 0.95, 1.2], tex: TEX.STAR },
};
let breakBudget = 0, lastBudgetT = -1;
const C_CHIP = new THREE.Color();
bus.on('chunk:break', d => {
  if (!d || !d.pos) return;
  if (T !== lastBudgetT) { lastBudgetT = T; breakBudget = 24; }       // 每幀最多處理 24 筆，避免大崩塌時爆量
  if (breakBudget-- <= 0) return;
  const m = MAT_FX[d.material] || MAT_FX.stone, n = Math.max(1, Math.min(6, d.count || 1));
  const sc = 0.6 + Math.min(1.4, n * 0.2);
  VFX.dust(d.pos, sc, m.dust);
  C_CHIP.setRGB(m.chip[0], m.chip[1], m.chip[2]);
  const k = Math.round(n * 2 * Q());
  if (d.material === 'glass') { for (let i = 0; i < k + 3; i++) emitSpark(d.pos.x, d.pos.y, d.pos.z, C_CHIP, rnd(4, 10), rnd(0.4, 0.9), 0.35, -14); }
  else for (let i = 0; i < k; i++) emitChip(d.pos.x, d.pos.y + 0.3, d.pos.z, C_CHIP, rnd(3, 9), rnd(0.4, 0.9), m.tex);
});

export default VFX;
