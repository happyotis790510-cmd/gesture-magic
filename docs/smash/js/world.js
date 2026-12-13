// world.js — A 場景美術：天空、雲、地形、樹、花草、池塘、柵欄、遠山、霧、燈光、後製
// API：buildWorld(theme) / groundHeight(x,z) / render(dt) / resize(w,h) / updateWorld(dt,t)
// 額外：getToonGradient()（柔和三階卡通明暗貼圖，B/D 可共用）、getTheme()
import { THREE, renderer, scene, camera, CFG, DPR, viewport } from './core.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ───────────────────────── 主題 ─────────────────────────
const THEMES = {
  day: {
    skyTop: '#2f7fe0', skyMid: '#73b4f0', skyHorizon: '#cfe9f7', fog: '#bcdcee', fogDensity: 0.0019,
    sunDir: [-0.55, 0.3, -0.78], sunColor: '#fff3d6', sunSize: 0.045, sunPower: 9, glow: '#fff0c8', glowStr: 0.55,
    lightDir: [-0.55, 0.85, 0.3], lightColor: '#fff1d8', lightInt: 2.6,
    hemiSky: '#cfe8ff', hemiGround: '#5f8f3a', hemiInt: 1.25,
    cloudLit: '#ffffff', cloudShade: '#a9bcd8', cloudCount: 12,
    grassTint: '#ffffff', far: '#6fb4a0', mountain: ['#5f9c8e', '#7fb0c8'],
    exposure: 1.05, bloom: [0.32, 0.55, 0.88], stars: false, moon: false, fireflies: false,
  },
  dusk: {
    skyTop: '#3b3f8f', skyMid: '#c46a8a', skyHorizon: '#ffab6a', fog: '#e8a07e', fogDensity: 0.0023,
    sunDir: [-0.42, 0.085, -0.9], sunColor: '#ffd08a', sunSize: 0.06, sunPower: 10, glow: '#ff9a50', glowStr: 1.0,
    lightDir: [-0.9, 0.36, 0.05], lightColor: '#ffb578', lightInt: 3.0,
    hemiSky: '#e0b0d8', hemiGround: '#7a6a3a', hemiInt: 1.45,
    cloudLit: '#ffc6a0', cloudShade: '#8a6a9e', cloudCount: 11,
    grassTint: '#ffffff', far: '#a8908a', mountain: ['#7a6a94', '#b88aa0'],
    exposure: 1.0, bloom: [0.45, 0.6, 0.82], stars: false, moon: false, fireflies: false,
  },
  night: {
    skyTop: '#090b2a', skyMid: '#1b2160', skyHorizon: '#3a3f8a', fog: '#24296a', fogDensity: 0.0024,
    sunDir: [0.42, 0.38, -0.82], sunColor: '#eef4ff', sunSize: 0.035, sunPower: 5, glow: '#7f9cff', glowStr: 0.45,
    lightDir: [0.45, 0.8, 0.25], lightColor: '#8fb0ff', lightInt: 1.25,
    hemiSky: '#4a5cb0', hemiGround: '#1d2a3a', hemiInt: 0.9,
    cloudLit: '#5a68a8', cloudShade: '#222a5a', cloudCount: 7,
    grassTint: '#ffffff', far: '#2f4a7a', mountain: ['#1f2d5a', '#2f3f7a'],
    exposure: 1.15, bloom: [0.7, 0.6, 0.75], stars: true, moon: true, fireflies: true,
  },
};

// ───────────────────────── 雜訊與地形 ─────────────────────────
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) { return vnoise(x, z) * 0.55 + vnoise(x * 2.03 + 17, z * 2.03 - 9) * 0.3 + vnoise(x * 4.1 - 5, z * 4.1 + 3) * 0.15; }
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 地面高度。村莊 x∈[-45,45], z∈[-95,-15] 為 0；外圍平滑升起成丘陵；玩家所在的南側是緩草坡。 */
export function groundHeight(x, z) {
  const dx = Math.max(0, Math.abs(x) - 45);
  const dzN = Math.max(0, -95 - z);
  const d = Math.hypot(dx, dzN);
  let h = 0;
  if (d > 0) {
    h += sstep(0, 38, d) * (7 + 12 * fbm(x * 0.013, z * 0.013));
    h += d * 0.085 * sstep(25, 90, d) * (0.6 + 0.8 * fbm(x * 0.006 + 5, z * 0.006 - 2));
  }
  const dzS = z + 2;               // z > -2 開始慢慢升起，到鏡頭處約 2.2m
  if (dzS > 0) h += 2.2 * sstep(0, 20, dzS);
  return h;
}

// 池塘（在村莊南側左前方，平地上）
const POND = { x: -22, z: -8.5, rx: 8.5, rz: 4.2 };
const inPond = (x, z, m = 0) => ((x - POND.x) / (POND.rx + m)) ** 2 + ((z - POND.z) / (POND.rz + m)) ** 2 < 1;
const inVillage = (x, z, m = 0) => x > -45 - m && x < 45 + m && z > -95 - m && z < -15 + m;

// 可重現的亂數
let _seed = 1;
function srand(s) { _seed = s >>> 0 || 1; }
function rand() { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; }
const rr = (a, b) => a + rand() * (b - a);

// ───────────────────────── 共用資源 ─────────────────────────
let _toonGrad = null;
/** 柔和的卡通明暗貼圖（LinearFilter → 柔邊三階）。給 MeshToonMaterial.gradientMap 用。 */
export function getToonGradient() {
  if (_toonGrad) return _toonGrad;
  const data = new Uint8Array([92, 112, 168, 222, 246, 255]);
  _toonGrad = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  _toonGrad.minFilter = _toonGrad.magFilter = THREE.LinearFilter;
  _toonGrad.generateMipmaps = false;
  _toonGrad.needsUpdate = true;
  return _toonGrad;
}

const U = { time: { value: 0 } };   // 所有 shader 共用的時間
const isMobile = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;

// ───────────────────────── 狀態 ─────────────────────────
let root = null;          // 本次 buildWorld 的所有物件
let disposables = [];     // 本次建立的 geometry/material/texture
let currentTheme = 'day', T = THEMES.day;
let hemi = null, sun = null;
let clouds = [];          // {mesh, speed}
let skyMat = null, waterMat = null;
let composer = null, renderPass = null, bloomPass = null, outputPass = null;
let builtQuality = null, shadowChanged = false;
let perfEma = 1 / 60, slowTime = 0, autoNoBloom = false;

const track = o => { disposables.push(o); return o; };
const col = c => new THREE.Color(c);

function quality() {
  const q = CFG.quality || 'auto';
  if (q === 'low' || q === 'high') return q;
  return 'auto';
}
const lowQ = () => quality() === 'low';

// 在材質上加入「隨風擺動」頂點程式碼
function addSway(mat, amp, start, end, speed = 1.3) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.time;
    sh.uniforms.uSway = { value: new THREE.Vector4(amp, start, end, speed) };
    sh.vertexShader = 'uniform float uTime; uniform vec4 uSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ipos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ipos = vec3(0.0);
      #endif
      float swk = smoothstep(uSway.y, uSway.z, position.y);
      float ph = uTime * uSway.w + ipos.x * 0.13 + ipos.z * 0.171;
      transformed.x += (sin(ph) + 0.45 * sin(ph * 2.37 + 1.3)) * uSway.x * swk;
      transformed.z += cos(ph * 0.83 + 0.7) * uSway.x * 0.55 * swk;`);
  };
  mat.customProgramCacheKey = () => 'sway';
  return mat;
}

function toonMat(opts = {}) {
  return track(new THREE.MeshToonMaterial({ gradientMap: getToonGradient(), ...opts }));
}

// 幫幾何上單一顏色的頂點色
function paint(geo, c) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3), cc = col(c);
  for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
function strip(geo) { // 只保留 position/normal/color，方便 merge
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(k)) geo.deleteAttribute(k);
  return geo.index ? geo.toNonIndexed() : geo;
}

// ───────────────────────── 天空 ─────────────────────────
function makeSky() {
  const geo = track(new THREE.SphereGeometry(1000, 48, 24));
  skyMat = track(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: col(T.skyTop) }, mid: { value: col(T.skyMid) }, hor: { value: col(T.skyHorizon) }, fogc: { value: col(T.fog) },
      sunDir: { value: new THREE.Vector3(...T.sunDir).normalize() }, sunColor: { value: col(T.sunColor) },
      sunSize: { value: T.sunSize }, sunPower: { value: T.sunPower }, glow: { value: col(T.glow) }, glowStr: { value: T.glowStr },
      moon: { value: T.moon ? 1 : 0 }, uTime: U.time,
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 top, mid, hor, fogc, sunDir, sunColor, glow; uniform float sunSize, sunPower, glowStr, moon, uTime;
      varying vec3 vDir;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.28, h));
        c = mix(c, top, smoothstep(0.22, 0.9, h));
        c = mix(c, fogc, smoothstep(0.02, -0.06, h));
        float sd = dot(d, sunDir);
        // 地平線上靠近太陽方位的暖光
        float az = max(0.0, dot(normalize(vec3(d.x,0.0,d.z)), normalize(vec3(sunDir.x,0.0,sunDir.z))));
        c += glow * pow(az, 6.0) * pow(1.0 - abs(h), 10.0) * glowStr * 0.35;
        // 光暈
        float g = max(sd, 0.0);
        c += glow * (pow(g, 12.0) * 0.45 + pow(g, 90.0) * 0.9) * glowStr;
        // 太陽 / 月亮 圓盤
        float cs = cos(sunSize);
        float disc = smoothstep(cs - 0.0006, cs + 0.0004, sd);
        vec3 dc = sunColor * sunPower;
        if (moon > 0.5) {
          vec3 t1 = normalize(cross(sunDir, vec3(0,1,0))); vec3 t2 = cross(t1, sunDir);
          vec2 mp = vec2(dot(d,t1), dot(d,t2)) / sunSize;
          float cr = vn(mp*3.0+3.0)*0.6 + vn(mp*7.0)*0.4;
          dc *= 0.75 + 0.25*smoothstep(0.35,0.7,cr);
        }
        c = mix(c, dc, disc);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const m = new THREE.Mesh(geo, skyMat);
  m.frustumCulled = false; m.renderOrder = -10;
  root.add(m);
}

function makeStars() {
  const N = 1400, pos = new Float32Array(N * 3), rnd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = rand(), v = rr(0.04, 1);
    const th = u * Math.PI * 2, y = Math.pow(v, 0.7), r = Math.sqrt(1 - y * y);
    pos[i * 3] = Math.cos(th) * r * 900; pos[i * 3 + 1] = y * 900; pos[i * 3 + 2] = Math.sin(th) * r * 900;
    rnd[i] = rand();
  }
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
  const mat = track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.time, px: { value: DPR } },
    vertexShader: `attribute float rnd; uniform float uTime, px; varying float vA; varying float vR;
      void main(){ vR = rnd; vA = (0.55 + 0.45*sin(uTime*(1.0+rnd*2.5) + rnd*60.0)) * smoothstep(0.0, 160.0, position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w*0.9999;
        gl_PointSize = (1.4 + rnd*rnd*3.2) * px; }`,
    fragmentShader: `varying float vA; varying float vR; void main(){ vec2 p = gl_PointCoord-0.5; float d = length(p);
      float a = smoothstep(0.5, 0.0, d); vec3 c = mix(vec3(0.75,0.85,1.0), vec3(1.0,0.95,0.8), vR);
      gl_FragColor = vec4(c*a*vA*1.6, 1.0);
      #include <colorspace_fragment>
    }`,
  }));
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = -9;
  root.add(pts);
}

// ───────────────────────── 雲 ─────────────────────────
function cloudGeometry(seed) {
  srand(seed);
  const parts = [];
  const n = 9 + (rand() * 6 | 0), len = rr(1.6, 2.4);
  const blobs = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    const r = (1 - Math.abs(t) * 1.25) * rr(0.75, 1.1) + 0.32;
    blobs.push([t * len * 2 + rr(-0.2, 0.2), r * 0.55 + rr(-0.05, 0.25), rr(-0.45, 0.45), r]);
  }
  for (let i = 0; i < 4; i++) blobs.push([rr(-0.6, 0.6), rr(0.6, 1.0), rr(-0.3, 0.3), rr(0.55, 0.8)]); // 頂部的大泡
  for (const [x, y, z, r] of blobs) {
    const g = new THREE.IcosahedronGeometry(r, 2);
    const p = g.attributes.position, nrm = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      let px = p.getX(i) + x, py = p.getY(i) + y, pz = p.getZ(i) + z;
      let ny = nrm.getY(i);
      if (py < 0) { py = 0 + (py) * 0.08; ny = -1; }    // 扁平底部
      p.setXYZ(i, px, py, pz);
      if (ny === -1) nrm.setXYZ(i, nrm.getX(i) * 0.2, -1, nrm.getZ(i) * 0.2);
    }
    nrm.needsUpdate = true;
    parts.push(strip(g));
  }
  const geo = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  return track(geo);
}

function makeClouds() {
  const mat = track(new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      lit: { value: col(T.cloudLit) }, shade: { value: col(T.cloudShade) }, hor: { value: col(T.skyHorizon) },
      sunDir: { value: new THREE.Vector3(...T.sunDir).normalize() }, glow: { value: col(T.glow) },
    },
    vertexShader: `varying vec3 vN; varying vec3 vW; varying float vY;
      void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vY = position.y;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 lit, shade, hor, sunDir, glow; varying vec3 vN; varying vec3 vW; varying float vY;
      void main(){
        vec3 n = normalize(vN);
        vec3 L = normalize(vec3(sunDir.x, max(sunDir.y, 0.35), sunDir.z));
        float l = 0.55 * (n.y*0.5+0.5) + 0.45 * (dot(n, L)*0.5+0.5);
        float k = smoothstep(0.38, 0.72, l);
        vec3 c = mix(shade, lit, k);
        vec3 V = normalize(cameraPosition - vW);
        float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
        float toSun = max(dot(-V, normalize(sunDir)), 0.0);
        c += glow * rim * (0.25 + 0.9*pow(toSun, 4.0)) * 0.6;
        c = mix(c, hor, (1.0 - smoothstep(0.0, 0.9, vY)) * 0.35);   // 底部融入大氣
        float dist = length(vW - cameraPosition);
        c = mix(c, hor, smoothstep(350.0, 700.0, dist) * 0.55);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const geos = [cloudGeometry(11), cloudGeometry(29), cloudGeometry(47), cloudGeometry(83)];
  srand(currentTheme === 'night' ? 905 : currentTheme === 'dusk' ? 404 : 101);
  clouds = [];
  for (let i = 0; i < T.cloudCount; i++) {
    const m = new THREE.Mesh(geos[i % geos.length], mat);
    const az = i < T.cloudCount * 0.8 ? rr(-1.25, 1.25) : rr(1.6, 4.6);   // 大多數在前方天空
    const dist = rr(300, 520);
    const elev = rr(0.07, 0.36);
    const s = rr(20, 34) * (dist / 400);
    m.position.set(Math.sin(az) * dist, 18 + Math.tan(elev) * dist, -Math.cos(az) * dist);
    m.scale.set(s, s * rr(0.85, 1.15), s * rr(0.8, 1.1));
    m.rotation.y = -az + rr(-0.4, 0.4);
    m.renderOrder = -8;
    root.add(m);
    clouds.push({ mesh: m, speed: rr(0.8, 1.8) });
  }
}

// ───────────────────────── 地面 ─────────────────────────
const NOISE_GLSL = `
  float gh21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float gvn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(gh21(i),gh21(i+vec2(1,0)),f.x), mix(gh21(i+vec2(0,1)),gh21(i+vec2(1,1)),f.x), f.y); }
`;

function makeGround() {
  const SEG = lowQ() ? 120 : 170, HALF = 650;
  const geo = track(new THREE.PlaneGeometry(2, 2, SEG, SEG));
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const warp = u => Math.sign(u) * Math.pow(Math.abs(u), 1.75) * HALF;  // 中心密、外圍疏
  for (let i = 0; i < p.count; i++) {
    const x = warp(p.getX(i)), z = warp(p.getZ(i)) - 40;
    p.setXYZ(i, x, groundHeight(x, z), z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mat = track(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const u = {
    g1: { value: col('#3f9628') }, g2: { value: col('#6cc63a') }, g3: { value: col('#b4dc4c') },
    g4: { value: col('#2f7f2a') }, far: { value: col(T.far) }, path: { value: col('#d9c48a') },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vGW = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vGW; uniform vec3 g1,g2,g3,g4,far,path;\n' + NOISE_GLSL + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      vec2 q = vGW.xz;
      float n1 = gvn(q*0.028) * 0.65 + gvn(q*0.07+3.1) * 0.35;
      float n2 = gvn(q*0.13 + 7.3);
      float n3 = gvn(q*0.55 + 1.7) * 0.6 + gvn(q*1.7) * 0.4;
      vec3 gc = mix(g1, g2, smoothstep(0.32, 0.68, n1));
      gc = mix(gc, g3, smoothstep(0.6, 0.9, n2) * 0.55);
      gc = mix(gc, g4, smoothstep(0.62, 0.85, 1.0 - n1) * 0.5);
      gc *= 0.9 + 0.2 * n3;
      // 通往村莊的小土路
      float px = vGW.x - 2.5 * sin(vGW.z * 0.07) - 1.0;
      float pw = 1.7 + 0.5 * gvn(q*0.3);
      float pm = smoothstep(pw, pw - 0.7, abs(px)) * smoothstep(-24.0, -13.0, vGW.z) * smoothstep(20.0, 12.0, vGW.z);
      gc = mix(gc, path * (0.9 + 0.2*n3), pm * 0.85);
      // 山坡上較黃、遠處偏藍綠（大氣透視）
      gc = mix(gc, g3 * 0.95, smoothstep(6.0, 30.0, vGW.y) * 0.25);
      float dist = length(vGW - cameraPosition);
      gc = mix(gc, far, smoothstep(70.0, 380.0, dist) * 0.65);
      vec4 diffuseColor = vec4( gc, opacity );`);
  };
  mat.customProgramCacheKey = () => 'ground';
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.name = 'ground';
  root.add(m);
}

// ───────────────────────── 遠山 ─────────────────────────
function makeMountains() {
  const segA = 220, rows = 7, R0 = 330, R1 = 760;
  const pos = [], colA = [], idx = [];
  const c0 = col(T.mountain[0]), c1 = col(T.mountain[1]), cs = col('#eef3ff');
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, r = R0 + (R1 - R0) * v;
    const bump = Math.sin(Math.PI * Math.pow(v, 0.8));
    for (let i = 0; i <= segA; i++) {
      const a = (i / segA) * Math.PI * 2;
      const ax = Math.cos(a) * 3, az = Math.sin(a) * 3;
      let ridge = fbm(ax + 10, az + 10 + v * 0.8);
      ridge = Math.pow(ridge, 1.8) * 170 + 25 + 35 * vnoise(ax * 5 + v * 3, az * 5) + 12 * vnoise(ax * 13, az * 13);
      const y = ridge * bump - 10;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r - 55);
      const k = Math.min(1, Math.max(0, y / 170));
      const cc = c0.clone().lerp(c1, k);
      if (y > 150 && currentTheme !== 'dusk') cc.lerp(cs, Math.min(1, (y - 150) / 50) * 0.6);
      colA.push(cc.r, cc.g, cc.b);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < segA; i++) {
    const a = j * (segA + 1) + i, b = a + 1, c = a + segA + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = track(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -5;
  root.add(m);
}

// ───────────────────────── 樹 ─────────────────────────
function crownGeometry(seed, detail, palette, trunkH) {
  srand(seed);
  const parts = [];
  const n = 5 + (rand() * 3 | 0);
  const cy = trunkH + 1.6;
  const greens = palette.map(col);
  const balls = [[0, cy + 0.6, 0, 1.75]];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rr(-0.3, 0.3);
    const up = rr(-0.5, 1.2);
    balls.push([Math.cos(a) * rr(0.9, 1.4), cy + up, Math.sin(a) * rr(0.9, 1.4), rr(1.0, 1.35)]);
  }
  balls.push([rr(-0.3, 0.3), cy + 1.9, rr(-0.3, 0.3), rr(1.0, 1.25)]);
  const center = new THREE.Vector3(0, cy + 0.5, 0), tmp = new THREE.Vector3();
  for (const [x, y, z, r] of balls) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position, nrm = g.attributes.normal;
    const cArr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      // 輕微隨機凹凸
      const j = 1 + (hash2(p.getX(i) * 3.1 + seed, p.getZ(i) * 2.7 + p.getY(i)) - 0.5) * 0.12;
      const px = p.getX(i) * j + x, py = p.getY(i) * j + y, pz = p.getZ(i) * j + z;
      p.setXYZ(i, px, py, pz);
      // 法線往樹冠中心外推 → 整團蓬鬆柔和的明暗
      tmp.set(px, py, pz).sub(center).normalize();
      tmp.multiplyScalar(0.75).add(new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).multiplyScalar(0.25)).normalize();
      nrm.setXYZ(i, tmp.x, tmp.y, tmp.z);
      const hk = Math.min(1, Math.max(0, (py - trunkH) / 4.2));
      const c = greens[0].clone().lerp(greens[1], hk).lerp(greens[2], Math.max(0, hk - 0.6) * 1.2);
      cArr[i * 3] = c.r; cArr[i * 3 + 1] = c.g; cArr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
    parts.push(strip(g));
  }
  return parts;
}

function treeGeometry(seed, detail, palette) {
  const trunkH = 2.4;
  const parts = crownGeometry(seed, detail, palette, trunkH);
  const trunk = new THREE.CylinderGeometry(0.22, 0.38, trunkH + 1.2, 6, 1);
  trunk.translate(0, (trunkH + 1.2) / 2, 0);
  paint(trunk, '#7a5232');
  parts.push(strip(trunk));
  const g = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return track(g);
}

function pineGeometry(detail) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.2, 0.3, 2.0, 5); trunk.translate(0, 1, 0); paint(trunk, '#6a4a2e'); parts.push(strip(trunk));
  const tiers = [[3.2, 3.6, 1.6], [2.5, 3.2, 3.6], [1.7, 2.8, 5.4], [0.9, 2.0, 7.0]];
  const dk = col('#1f6b46'), lt = col('#3f9a5a');
  tiers.forEach(([r, h, y], k) => {
    const c = new THREE.ConeGeometry(r, h, detail ? 9 : 6, 1);
    c.translate(0, y + h / 2 - 0.4, 0);
    const p = c.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - y) / h; const cc = dk.clone().lerp(lt, Math.min(1, t * 0.7 + k * 0.12));
      a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b;
    }
    c.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(strip(c));
  });
  const g = mergeGeometries(parts); parts.forEach(p => p.dispose());
  return track(g);
}

function bushGeometry(seed) {
  const parts = crownGeometry(seed, 0, ['#3c8f2c', '#62b83a', '#9ad24a'], -1.6);
  const g = mergeGeometries(parts); parts.forEach(p => p.dispose());
  g.scale(0.55, 0.45, 0.55);
  return track(g);
}

function instanced(geo, mat, list, { cast = false, receive = false, tint = null } = {}) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
  list.forEach((o, i) => {
    e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e);
    s.set(o.s, o.sy ?? o.s, o.s); v.set(o.x, o.y, o.z);
    m4.compose(v, q, s); im.setMatrixAt(i, m4);
    if (tint) { tint(c, o, i); im.setColorAt(i, c); }
  });
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  im.castShadow = cast; im.receiveShadow = receive;
  root.add(im);
  return im;
}

function treeSpotOK(x, z, m = 4) {
  if (inVillage(x, z, m)) return false;
  if (inPond(x, z, 3)) return false;
  if (z > -16 && Math.abs(x) < 20) return false;            // 不擋住鏡頭前方視線
  if (Math.hypot(x, z - 18) < 14) return false;
  return true;
}

function makeTrees() {
  const low = lowQ();
  const pal = [['#2f7f2a', '#5cb43a', '#a8d84e'], ['#3a8a2a', '#72c040', '#c4e05a'], ['#2a7436', '#4fa84a', '#8fd06a']];
  const nearMats = [], farMats = [];
  const leafMat = () => addSway(toonMat({ vertexColors: true }), 0.18, 2.6, 8.0, 1.25);
  srand(777);
  const near = [[], [], []], far = [[], [], []], pines = [], pinesFar = [];
  // 村莊邊緣一圈
  for (let i = 0; i < 400 && near[0].length + near[1].length + near[2].length < (low ? 70 : 110); i++) {
    const side = rand();
    let x, z;
    if (side < 0.35) { x = rr(-80, -48); z = rr(-125, -5); }
    else if (side < 0.7) { x = rr(48, 80); z = rr(-125, -5); }
    else { x = rr(-80, 80); z = rr(-135, -99); }
    if (!treeSpotOK(x, z)) continue;
    near[i % 3].push({ x, z, y: groundHeight(x, z) - 0.2, s: rr(1.3, 2.0), ry: rr(0, 6.28) });
  }
  // 前景兩側框景
  [[-28, -3, 1.9], [-36, 4, 1.7], [31, -4, 2.0], [25, 7, 1.5], [39, -10, 1.8], [-41, -12, 1.7]].forEach(([x, z, s], i) =>
    near[i % 3].push({ x, z, y: groundHeight(x, z) - 0.2, s, ry: i * 1.7 }));
  // 遠處山丘
  for (let i = 0; i < 1500 && far[0].length + far[1].length + far[2].length < (low ? 130 : 230); i++) {
    const x = rr(-320, 320), z = rr(-330, 10);
    if (!treeSpotOK(x, z, 30)) continue;
    if (Math.abs(x) < 85 && z > -140) continue;
    if (vnoise(x * 0.02, z * 0.02) < 0.45) continue;      // 成片的樹林
    far[i % 3].push({ x, z, y: groundHeight(x, z) - 0.3, s: rr(1.6, 2.6), ry: rr(0, 6.28) });
  }
  // 針葉林（遠處深色）
  for (let i = 0; i < 2000 && pines.length + pinesFar.length < (low ? 120 : 220); i++) {
    const x = rr(-350, 350), z = rr(-360, -20);
    if (!treeSpotOK(x, z, 18)) continue;
    if (vnoise(x * 0.025 + 9, z * 0.025) < 0.5) continue;
    const o = { x, z, y: groundHeight(x, z) - 0.3, s: rr(1.4, 2.3), ry: rr(0, 6.28) };
    (Math.hypot(x, z + 55) < 110 ? pines : pinesFar).push(o);
  }
  const tint = (c, o, i) => c.setHSL(0, 0, 1).offsetHSL(rr(-0.02, 0.02), 0, rr(-0.08, 0.06));
  for (let k = 0; k < 3; k++) {
    const mN = leafMat(); nearMats.push(mN);
    instanced(treeGeometry(100 + k * 13, 1, pal[k]), mN, near[k], { cast: true, tint });
    const mF = leafMat(); farMats.push(mF);
    instanced(treeGeometry(200 + k * 13, 0, pal[k]), mF, far[k], { cast: false, tint });
  }
  const pm = addSway(toonMat({ vertexColors: true }), 0.12, 2.0, 9.0, 1.1);
  instanced(pineGeometry(1), pm, pines, { cast: true, tint });
  instanced(pineGeometry(0), pm, pinesFar, { tint });
  // 灌木叢（村莊邊緣、池塘旁、柵欄旁）
  const bushes = [];
  for (let i = 0; i < 300 && bushes.length < (low ? 40 : 75); i++) {
    const x = rr(-75, 75), z = rr(-120, 14);
    if (inVillage(x, z, 1.5) || inPond(x, z, 0.8)) continue;
    if (Math.abs(x) < 9 && z > -16) continue;
    if (Math.hypot(x, z - 18) < 9) continue;
    bushes.push({ x, z, y: groundHeight(x, z) - 0.1, s: rr(0.8, 1.6), ry: rr(0, 6.28) });
  }
  const bm = addSway(toonMat({ vertexColors: true }), 0.05, 0.3, 2.0, 1.4);
  instanced(bushGeometry(31), bm, bushes, { cast: false, tint });
}

// ───────────────────────── 花草 ─────────────────────────
function grassTuftGeometry() {
  const pos = [], colA = [], nor = [];
  const base = col('#2f7a22'), tip = col('#9ad84c');
  const N = 7;
  srand(55);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + rr(-0.3, 0.3);
    const w = rr(0.06, 0.1), h = rr(0.45, 0.85), lean = rr(0.15, 0.35);
    const cx = Math.cos(a), cz = Math.sin(a), px = -cz, pz = cx;
    const ox = cx * 0.06, oz = cz * 0.06;
    pos.push(ox - px * w, 0, oz - pz * w, ox + px * w, 0, oz + pz * w, ox + cx * lean, h, oz + cz * lean);
    colA.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
    for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
  }
  const g = track(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
  return g;
}

function flowerHeadGeometry() {
  // 五瓣花：星形圓盤，中心偏黃
  const pos = [0, 0, 0], colA = [1, 0.92, 0.45], idx = [];
  const P = 5, S = P * 4;
  for (let i = 0; i <= S; i++) {
    const a = (i / S) * Math.PI * 2;
    const r = 0.12 + 0.1 * Math.pow(Math.abs(Math.cos(a * P / 2)), 1.5);
    pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); colA.push(1, 1, 1);
    if (i < S) idx.push(0, i + 2, i + 1);
  }
  const g = track(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setIndex(idx);
  return g;
}

function makeFlora() {
  const low = lowQ();
  const nTuft = low ? 700 : isMobile ? 1300 : 2000;
  const nFlower = low ? 350 : isMobile ? 600 : 900;
  srand(4242);
  const tufts = [], flowers = [];
  const sample = (near) => {
    // 偏向鏡頭附近（遠處看不到細節）
    for (let k = 0; k < 20; k++) {
      let x, z;
      if (near) { z = rr(-14, 15); x = rr(-30, 30) * (0.4 + 0.6 * rand()); }
      else { const r = Math.pow(rand(), 1.6) * 140; const a = rr(-Math.PI, Math.PI); x = Math.sin(a) * r * 1.2; z = 10 - Math.abs(Math.cos(a)) * r; }
      if (inPond(x, z, 0.3)) continue;
      if (Math.hypot(x, z - 18) < 5.5) continue;
      return [x, z];
    }
    return null;
  };
  for (let i = 0; i < nTuft; i++) {
    const p = sample(i < nTuft * 0.5); if (!p) continue;
    const [x, z] = p, inV = inVillage(x, z);
    if (inV && rand() < 0.4) continue;
    if (z > -22 && Math.abs(x - 2.5 * Math.sin(z * 0.07) - 1) < 2.0 && rand() < 0.85) continue;   // 小土路上少草
    const big = z > 7 && Math.abs(x) > 6 ? rr(1.0, 1.5) : 1;
    tufts.push({ x, z, y: groundHeight(x, z) - 0.03, s: rr(0.45, 0.85) * big * (inV ? 0.8 : 1), ry: rr(0, 6.28) });
  }
  // 池塘邊的高草（蘆葦感）
  for (let i = 0; i < 34; i++) {
    const a = rr(0, 6.28), k = rr(1.02, 1.3);
    const x = POND.x + Math.cos(a) * POND.rx * k, z = POND.z + Math.sin(a) * POND.rz * k;
    tufts.push({ x, z, y: 0, s: rr(1.0, 1.6), sy: rr(1.6, 2.4), ry: rr(0, 6.28) });
  }
  const palette = ['#ffffff', '#ffe14a', '#ff7fb0', '#c99bff', '#ff9a5c', '#8ec8ff', '#ffffff', '#ffe14a'].map(col);
  for (let i = 0; i < nFlower; i++) {
    const near = i < nFlower * 0.55;
    const p = sample(near); if (!p) continue;
    let [x, z] = p;
    // 一叢一叢
    const cl = vnoise(x * 0.15 + 3, z * 0.15);
    if (cl < 0.42 && rand() < 0.7) continue;
    if (inVillage(x, z) && rand() < 0.5) continue;
    flowers.push({ x, z, y: groundHeight(x, z), s: rr(0.75, 1.15) * (z > 5 ? 1.15 : 1), ry: rr(0, 6.28), ci: (cl * 11 + rand() * 4) | 0 });
  }
  const gm = addSway(track(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), 0.12, 0.05, 0.9, 2.0);
  instanced(grassTuftGeometry(), gm, tufts, { tint: (c, o) => c.setRGB(1, 1, 1).multiplyScalar(rr(0.85, 1.1)) });
  // 花：莖＋花頭，共用同一組矩陣
  const stem = new THREE.CylinderGeometry(0.018, 0.022, 0.5, 3, 1); stem.translate(0, 0.25, 0); paint(stem, '#3f8f2a');
  track(stem);
  const sm = addSway(track(new THREE.MeshLambertMaterial({ vertexColors: true })), 0.06, 0.05, 0.5, 2.0);
  instanced(stem, sm, flowers);
  const head = flowerHeadGeometry();
  head.rotateX(0.55); head.translate(0, 0.5, 0.02);
  const hm = addSway(track(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x222222 })), 0.06, 0.05, 0.5, 2.0);
  instanced(head, hm, flowers, { tint: (c, o) => c.copy(palette[o.ci % palette.length]) });
}

// ───────────────────────── 池塘、石頭、柵欄 ─────────────────────────
function makePond() {
  const geo = track(new THREE.CircleGeometry(1, 48));
  geo.rotateX(-Math.PI / 2);
  waterMat = track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: {
      uTime: U.time, deep: { value: col(currentTheme === 'night' ? '#1a2f6a' : '#2f8fc8') },
      shallow: { value: col(currentTheme === 'night' ? '#2f5a9a' : '#7fd6e6') }, sky: { value: col(T.skyHorizon) },
      sunDir: { value: new THREE.Vector3(...T.sunDir).normalize() }, sunColor: { value: col(T.sunColor) },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = position.xz; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 deep, shallow, sky, sunDir, sunColor; varying vec2 vUv; varying vec3 vW;
      ${NOISE_GLSL}
      void main(){
        float r = length(vUv);
        float edge = r + (gvn(vUv*4.0 + 2.0) - 0.5) * 0.18;
        float a = smoothstep(1.0, 0.86, edge);
        vec3 c = mix(deep, shallow, smoothstep(0.35, 0.95, edge));
        vec2 q = vW.xz * 0.9;
        float w1 = gvn(q + vec2(uTime*0.4, uTime*0.25)), w2 = gvn(q*1.7 - vec2(uTime*0.3, -uTime*0.35));
        vec3 n = normalize(vec3((w1 - 0.5)*0.5, 1.0, (w2 - 0.5)*0.5));
        vec3 V = normalize(cameraPosition - vW);
        float fr = pow(1.0 - max(dot(n, V), 0.0), 3.0);
        c = mix(c, sky, fr * 0.7);
        vec3 H = normalize(normalize(sunDir) + V);
        c += sunColor * pow(max(dot(n, H), 0.0), 140.0) * 2.5;
        c += vec3(1.0) * smoothstep(0.86, 0.95, edge) * smoothstep(1.0, 0.93, edge) * 0.35;   // 岸邊白線
        gl_FragColor = vec4(c, a * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const m = new THREE.Mesh(geo, waterMat);
  m.scale.set(POND.rx, 1, POND.rz);
  m.position.set(POND.x, 0.04, POND.z);
  root.add(m);
  // 岸邊泥土圈
  const bank = track(new THREE.CircleGeometry(1, 40)); bank.rotateX(-Math.PI / 2);
  const bm = track(new THREE.MeshLambertMaterial({ color: '#8fae4a', polygonOffset: true, polygonOffsetFactor: -1 }));
  const b = new THREE.Mesh(bank, bm); b.scale.set(POND.rx + 0.8, 1, POND.rz + 0.7); b.position.set(POND.x, 0.02, POND.z); b.receiveShadow = true;
  root.add(b);
  // 荷葉
  const pad = track(new THREE.CircleGeometry(0.55, 10, 0.3, Math.PI * 1.8)); pad.rotateX(-Math.PI / 2);
  const pm = track(new THREE.MeshLambertMaterial({ color: '#4fae3a', side: THREE.DoubleSide }));
  srand(9);
  const pads = [];
  for (let i = 0; i < 9; i++) { const a = rr(0, 6.28), k = rr(0.2, 0.75); pads.push({ x: POND.x + Math.cos(a) * POND.rx * k, z: POND.z + Math.sin(a) * POND.rz * k, y: 0.07, s: rr(0.7, 1.3), ry: rr(0, 6.28) }); }
  instanced(pad, pm, pads);
}

function makeRocks() {
  const g = track(new THREE.DodecahedronGeometry(1, 1));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + (hash2(p.getX(i) * 5.1, p.getZ(i) * 4.3 + p.getY(i)) - 0.5) * 0.25; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.65, p.getZ(i) * k); }
  g.computeVertexNormals();
  const mat = toonMat({ color: '#a5a39a' });
  srand(321);
  const list = [];
  for (let i = 0; i < 300 && list.length < 55; i++) {
    const x = rr(-90, 90), z = rr(-130, 14);
    if (inVillage(x, z, 2) || Math.hypot(x, z - 18) < 10 || (Math.abs(x) < 10 && z > -16)) continue;
    if (inPond(x, z, -0.5)) continue;
    list.push({ x, z, y: groundHeight(x, z) - 0.15, s: rr(0.35, 1.3), ry: rr(0, 6.28), rx: rr(-0.2, 0.2) });
  }
  // 池塘邊的石頭
  for (let i = 0; i < 12; i++) { const a = rr(0, 6.28); list.push({ x: POND.x + Math.cos(a) * (POND.rx + 0.4), z: POND.z + Math.sin(a) * (POND.rz + 0.3), y: 0, s: rr(0.3, 0.7), ry: rr(0, 6.28) }); }
  instanced(g, mat, list, { cast: true, receive: true, tint: (c) => c.setRGB(1, 1, 1).multiplyScalar(rr(0.85, 1.1)) });
}

function makeFences() {
  // 柵欄路徑：一段段折線（都在村莊外）
  const lines = [
    [[-46, -24], [-40, -16], [-31, -14.5], [-22, -15]],
    [[-46, -40], [-46, -60], [-47, -80]],
    [[16, -14.5], [26, -14.5], [36, -15.5], [46, -21]],
    [[47, -45], [47.5, -70]],
  ];
  const posts = [], rails = [];
  for (const L of lines) for (let i = 0; i < L.length - 1; i++) {
    const [x0, z0] = L[i], [x1, z1] = L[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.6)), ang = Math.atan2(x1 - x0, z1 - z0);
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (k < n || i === L.length - 2) posts.push({ x, z, y: groundHeight(x, z), s: 1, ry: ang + (hash2(x, z) - 0.5) * 0.2, rz: (hash2(z, x) - 0.5) * 0.12 });
      if (k < n) {
        const xm = x0 + (x1 - x0) * (t + 0.5 / n), zm = z0 + (z1 - z0) * (t + 0.5 / n), yb = groundHeight(xm, zm);
        const seg = len / n;
        rails.push({ x: xm, z: zm, y: yb + 0.55, s: 1, sy: 1, ry: ang, sz: seg });
        rails.push({ x: xm, z: zm, y: yb + 1.0, s: 1, sy: 1, ry: ang, sz: seg });
      }
    }
  }
  const pg = track(new THREE.BoxGeometry(0.22, 1.35, 0.22)); pg.translate(0, 0.62, 0);
  const rg = track(new THREE.BoxGeometry(0.09, 0.16, 1));
  const wm = toonMat({ color: '#a8743f' });
  instanced(pg, wm, posts, { cast: true, tint: c => c.setRGB(1, 1, 1).multiplyScalar(rr(0.85, 1.08)) });
  // 橫木需要非等比縮放：直接用矩陣
  if (rails.length) {
    const im = new THREE.InstancedMesh(rg, wm, rails.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
    rails.forEach((o, i) => { e.set(0, o.ry, (hash2(o.x, o.y) - 0.5) * 0.05); q.setFromEuler(e); s.set(1, 1, o.sz * 1.04); v.set(o.x, o.y, o.z); m4.compose(v, q, s); im.setMatrixAt(i, m4); });
    im.castShadow = true; im.computeBoundingSphere(); root.add(im);
  }
}

// ───────────────────────── 螢火蟲 ─────────────────────────
function makeFireflies() {
  const N = lowQ() ? 80 : 160, pos = new Float32Array(N * 3), rnd = new Float32Array(N);
  srand(66);
  for (let i = 0; i < N; i++) {
    let x, z;
    do { x = rr(-70, 70); z = rr(-110, 14); } while (Math.hypot(x, z - 18) < 6);
    pos[i * 3] = x; pos[i * 3 + 1] = groundHeight(x, z) + rr(0.5, 3.5); pos[i * 3 + 2] = z; rnd[i] = rand();
  }
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
  const mat = track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.time, px: { value: DPR * 1.0 } },
    vertexShader: `attribute float rnd; uniform float uTime, px; varying float vA;
      void main(){ vec3 p = position; float t = uTime * (0.3 + rnd*0.4) + rnd * 40.0;
        p += vec3(sin(t)*1.6, sin(t*1.7+rnd*5.0)*0.6, cos(t*0.8)*1.6);
        vA = smoothstep(0.2, 0.9, sin(uTime*(1.2+rnd*1.5) + rnd*30.0)*0.5+0.5);
        vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(260.0 / -mv.z, 2.0, 22.0) * px; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-0.5);
      float a = smoothstep(0.5, 0.0, d); a = a*a; gl_FragColor = vec4(vec3(1.0,0.95,0.45) * a * vA * 3.0, 1.0);
      #include <colorspace_fragment>
    }`,
  }));
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  root.add(pts);
}

// ───────────────────────── 燈光 ─────────────────────────
function makeLights() {
  hemi = new THREE.HemisphereLight(col(T.hemiSky), col(T.hemiGround), T.hemiInt);
  root.add(hemi);
  sun = new THREE.DirectionalLight(col(T.lightColor), T.lightInt);
  const d = new THREE.Vector3(...T.lightDir).normalize();
  sun.target.position.set(0, 0, -52);
  sun.position.copy(sun.target.position).addScaledVector(d, 140);
  root.add(sun, sun.target);
  const shadows = !lowQ();
  shadowChanged = renderer.shadowMap.enabled !== shadows;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = shadows;
  if (shadows) {
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    // 只照村莊範圍（含一點邊緣）
    const ext = currentTheme === 'dusk' ? 78 : 66;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 20; sc.far = 300;
    sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 3;
  }
}

// ───────────────────────── 後製 ─────────────────────────
function ensureComposer() {
  if (composer) return;
  const { w, h } = viewport();
  const rt = new THREE.WebGLRenderTarget(Math.max(1, w * DPR), Math.max(1, h * DPR), { type: THREE.HalfFloatType, samples: isMobile ? 2 : 4 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(DPR);
  composer.setSize(w, h);
  renderPass = new RenderPass(scene, camera);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.55, 0.88);
  outputPass = new OutputPass();
  composer.addPass(renderPass); composer.addPass(bloomPass); composer.addPass(outputPass);
}

// ───────────────────────── 公開 API ─────────────────────────
function clearWorld() {
  if (root) { scene.remove(root); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } }); }
  for (const d of disposables) d.dispose?.();
  disposables = []; clouds = []; root = null; skyMat = waterMat = null; hemi = sun = null;
}

/** 建立（或切換）整個環境。theme: 'day' | 'dusk' | 'night' */
export function buildWorld(theme = 'day') {
  clearWorld();
  currentTheme = THEMES[theme] ? theme : 'day';
  T = THEMES[currentTheme];
  builtQuality = quality();
  root = new THREE.Group(); root.name = 'world';
  scene.add(root);
  scene.background = col(T.fog);
  scene.fog = new THREE.FogExp2(col(T.fog), T.fogDensity);
  renderer.toneMappingExposure = T.exposure;

  makeLights();
  makeSky();
  if (T.stars) { srand(12); makeStars(); }
  makeClouds();
  makeMountains();
  makeGround();
  makeTrees();
  makeFlora();
  makePond();
  makeRocks();
  makeFences();
  if (T.fireflies) makeFireflies();

  ensureComposer();
  bloomPass.strength = T.bloom[0]; bloomPass.radius = T.bloom[1]; bloomPass.threshold = T.bloom[2];
  // 已存在的其他模組材質需要重新編譯以套用陰影開關
  if (shadowChanged) scene.traverse(o => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); } });
  return root;
}

export function getTheme() { return currentTheme; }

/** 環境動畫：雲飄、樹與草擺動（shader 時間）、螢火蟲、水波。 */
export function updateWorld(dt, t) {
  U.time.value = t ?? (U.time.value + dt);
  for (const c of clouds) {
    c.mesh.position.x += c.speed * dt;
    if (c.mesh.position.x > 560) c.mesh.position.x -= 1120;
  }
  if (root && quality() !== builtQuality && (quality() === 'low') !== (builtQuality === 'low')) buildWorld(currentTheme);
}

/** 每幀輸出畫面。品質 low（或 auto 偵測到太慢）時跳過 bloom。 */
export function render(dt = 1 / 60) {
  // auto 模式：持續太慢就關 bloom（測試模式不調整）
  if (quality() === 'auto' && !autoNoBloom && dt > 0) {
    perfEma += (dt - perfEma) * 0.05;
    slowTime = perfEma > 1 / 40 ? slowTime + dt : Math.max(0, slowTime - dt);
    if (slowTime > 5 && !new URLSearchParams(location.search).has('test')) autoNoBloom = true;
  }
  const useBloom = composer && !lowQ() && !autoNoBloom;
  if (useBloom) composer.render(dt);
  else renderer.render(scene, camera);
}

export function resize(w, h) {
  if (composer) { composer.setPixelRatio(DPR); composer.setSize(w, h); }
}
