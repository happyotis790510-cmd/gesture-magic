// input.js — D：手勢辨識（前鏡頭 + MediaPipe HandLandmarker）與觸控輸入
// 座標約定：HAND.landmarks 是「已鏡像」的 MediaPipe 正規化座標（x 已做 1-x，像照鏡子）。
// HAND.fake(lm) / makeFakeHand(g) 用的是「原始」MediaPipe 座標（未鏡像，跟 detector 輸出一樣），
// 會走跟真鏡頭完全相同的流程（鏡像、手勢判斷、穩定、aim、預覽骨架）。
import { CFG, clamp } from './core.js';

export const HAND = {
  mode: 'touch',
  present: false,
  gesture: null,
  raw: null,
  aim: { x: .5, y: .5 },
  vel: { x: 0, y: 0 },
  push: 0,
  pinchAmt: 0,
  landmarks: null,
  touchDown: false,
};
// 測試用：直接餵一隻手的 21 點（原始 MediaPipe 座標），或 [手1, 手2]；null = 取消假手
Object.defineProperty(HAND, 'fake', {
  enumerable: false,
  value(lm) {
    if (!lm) {
      fakeHands = null; hands = [];
      if (HAND.mode === 'touch') { HAND.gesture = null; HAND.raw = null; HAND.present = false; HAND.landmarks = null; }
      return;
    }
    fakeHands = Array.isArray(lm[0]) ? lm : [lm];
    fakeDirty = true;
  },
});

const MP_VER = '0.10.14';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let detector = null, stream = null, video = null;
let fakeHands = null, fakeDirty = false;
let hands = [];            // [{lm(raw), g, size}] 最新一次偵測結果
let lastDetectAt = 0, lastTs = 0, lastVT = -1, lastSeen = -1e9;
let prevSize = 0, prevSizeAt = 0;
let candG = null, candT = 0, missT = 0;
let prevAimX = .5, prevAimY = .5;
let videoAspect = 4 / 3;
const aimTarget = { x: .5, y: .5 };

// ---------- 幾何小工具（x、z 乘上影像長寬比，讓距離不變形） ----------
function d3(a, b) {
  const dx = (a.x - b.x) * videoAspect, dy = a.y - b.y, dz = (a.z || 0) * .7 * videoAspect - (b.z || 0) * .7 * videoAspect;
  return Math.hypot(dx, dy, dz);
}
function palmWidth(p) { return Math.max(d3(p[5], p[17]), d3(p[0], p[9]) * .6); }

// 手指是否伸直：指尖到手腕 vs 第二指節到手腕，加上「整根手指夠直」的後備判斷（手往鏡頭指時距離會縮短）
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
function fingerExtended(p, [m, j, d, t]) {
  const w = p[0];
  const ratio = d3(p[t], w) / Math.max(1e-6, d3(p[j], w));
  if (ratio > 1.12) return true;
  if (ratio < .95) return false;
  // 介於中間：看 MCP→PIP 與 PIP→TIP 的夾角
  const ax = (p[j].x - p[m].x) * videoAspect, ay = p[j].y - p[m].y, az = (p[j].z - p[m].z) * .7 * videoAspect;
  const bx = (p[t].x - p[j].x) * videoAspect, by = p[t].y - p[j].y, bz = (p[t].z - p[j].z) * .7 * videoAspect;
  const c = (ax * bx + ay * by + az * bz) / Math.max(1e-6, Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz));
  return c > .8;
}

// 這一幀的手勢判斷（原始或鏡像座標皆可，左右無關）
export function classify(p) {
  if (!p || p.length < 21) return null;
  const pw = palmWidth(p);
  const ext = FINGERS.map(f => fingerExtended(p, f));
  // pinch 優先：拇指尖-食指尖很近，且食指尖沒有縮進掌心（避免握拳誤判）
  const pinchD = d3(p[4], p[8]) / pw;
  const indexOut = d3(p[8], p[0]) > d3(p[5], p[0]) * 1.1;
  if (pinchD < .35 && indexOut) return 'pinch';
  const n = ext.filter(Boolean).length;
  const thumbOut = d3(p[4], p[17]) > d3(p[3], p[17]) * 1.05 && d3(p[4], p[5]) > pw * .45;
  if (n >= 4) return 'open';
  if (n === 3 && thumbOut) return 'open';   // 漏偵一根手指時的容錯
  if (n === 0) return 'fist';
  if (ext[0] && ext[1] && !ext[2] && !ext[3]) return 'ya';
  if (ext[0] && !ext[1] && !ext[2] && !ext[3]) return 'point';
  return null;
}

function pinchAmount(p) {
  const r = d3(p[4], p[8]) / palmWidth(p);
  const tucked = d3(p[8], p[0]) < d3(p[5], p[0]) * 1.05;   // 握拳時食指縮回，不算捏
  return tucked ? 0 : clamp((1.0 - r) / (1.0 - .3), 0, 1);
}

// ---------- 鏡頭 ----------
export async function initCamera(onProgress = () => {}) {
  video = document.getElementById('camVideo');
  if (!video) throw new Error('找不到 #camVideo');
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('這個瀏覽器不能開鏡頭');
  onProgress(.1, '打開相機…');
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  video.srcObject = stream;
  video.muted = true; video.playsInline = true;
  await video.play();
  const cam = document.getElementById('cam');
  if (cam) cam.style.display = 'block';
  onProgress(.35, '下載手勢辨識（第一次比較久）…');
  const { HandLandmarker, FilesetResolver } = await import(/* @vite-ignore */ `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`);
  onProgress(.6, '載入模型…');
  const fs = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`);
  const opt = d => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate: d },
    runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5,
  });
  try { detector = await HandLandmarker.createFromOptions(fs, opt('GPU')); }
  catch (e) { console.warn('[input] GPU 失敗，改用 CPU', e?.message || e); detector = await HandLandmarker.createFromOptions(fs, opt('CPU')); }
  HAND.mode = 'cam';
  onProgress(1, '完成！');
}

export function stopCamera() {
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (video) video.srcObject = null;
  try { detector?.close?.(); } catch (e) { /* ignore */ }
  detector = null;
  const cam = document.getElementById('cam');
  if (cam) cam.style.display = 'none';
  HAND.mode = 'touch';
  HAND.present = false; HAND.landmarks = null; HAND.raw = null; HAND.gesture = null;
  HAND.push = 0; HAND.pinchAmt = 0;
  hands = []; candG = null; candT = 0; missT = 0;
}

function detect(now) {
  if (fakeHands) {
    if (!fakeDirty && now - lastDetectAt < 33) return false;
    fakeDirty = false; lastDetectAt = now;
    setHands(fakeHands, now);
    return true;
  }
  if (!detector || !video || video.readyState < 2) return false;
  if (now - lastDetectAt < 33) return false;            // 最多 30 次/秒
  if (video.currentTime === lastVT) return false;
  lastVT = video.currentTime; lastDetectAt = now;
  if (video.videoWidth) videoAspect = video.videoWidth / video.videoHeight;
  const ts = Math.max(Math.round(now), lastTs + 1); lastTs = ts;   // 遞增 timestamp
  let r;
  try { r = detector.detectForVideo(video, ts); } catch (e) { return false; }
  setHands(r?.landmarks || [], now);
  return true;
}

function setHands(list, now) {
  hands = list.map(lm => ({ lm, g: classify(lm), size: Math.hypot((lm[0].x - lm[9].x) * videoAspect, lm[0].y - lm[9].y) }));
  if (hands.length) lastSeen = now;
}

// ---------- 每幀 ----------
export function update(dt) {
  dt = Math.max(1e-4, dt || 1 / 60);
  const now = performance.now();
  const useCam = HAND.mode === 'cam' || fakeHands;
  if (useCam) {
    const fresh = detect(now);
    camUpdate(dt, now, fresh);
  } else {
    HAND.present = false; HAND.landmarks = null;
    HAND.push *= Math.exp(-dt * 8);
  }
  // 速度（螢幕寬高 / 秒），輕微平滑
  const vx = (HAND.aim.x - prevAimX) / dt, vy = (HAND.aim.y - prevAimY) / dt;
  const kv = 1 - Math.exp(-dt * 25);
  HAND.vel.x += (vx - HAND.vel.x) * kv; HAND.vel.y += (vy - HAND.vel.y) * kv;
  prevAimX = HAND.aim.x; prevAimY = HAND.aim.y;
}

const _mirror = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));

function camUpdate(dt, now, fresh) {
  const gone = now - lastSeen > 250;
  let g = null, h = null;
  if (!gone && hands.length) {
    const opens = hands.filter(x => x.g === 'open');
    if (hands.length >= 2 && opens.length >= 2) g = 'both';
    h = hands.reduce((a, b) => (b.size > a.size ? b : a));
    if (!g) g = h.g;
  }
  HAND.present = !!h;
  HAND.raw = g;

  // 穩定 + 遲滯：要連續 gestureHold 秒才切換；短暫錯誤偵測不會讓目前手勢斷掉
  const hold = Math.max(CFG.gestureHold ?? .15, .1);
  if (g === HAND.gesture) { missT = 0; candG = g; candT = 0; }
  else {
    missT += dt;
    if (g === candG) candT += dt; else { candG = g; candT = dt; }
    if (candG !== null && candT >= hold) { HAND.gesture = candG; missT = 0; candT = 0; }
    else if (candG === null && missT >= Math.max(hold, .2)) { HAND.gesture = null; missT = 0; }
  }

  if (!h) {
    HAND.landmarks = null; HAND.pinchAmt *= Math.exp(-dt * 6); HAND.push *= Math.exp(-dt * 8);
    prevSize = 0;
    return;
  }
  const lm = h.lm;
  // 鏡像 landmarks（重複使用物件，不每幀 new）
  for (let i = 0; i < 21; i++) { const s = lm[i], o = _mirror[i]; o.x = 1 - s.x; o.y = s.y; o.z = s.z || 0; }
  HAND.landmarks = _mirror;

  // aim：手掌中心（pinch/point 用食指尖），鏡像後以畫面中心放大
  const stableG = HAND.gesture;
  let ax, ay;
  if (stableG === 'pinch' || stableG === 'point' || (!stableG && (g === 'pinch' || g === 'point'))) {
    if (g === 'pinch' || stableG === 'pinch') { ax = (lm[4].x + lm[8].x) / 2; ay = (lm[4].y + lm[8].y) / 2; }
    else { ax = lm[8].x; ay = lm[8].y; }
  } else if (g === 'both' && hands.length >= 2) {
    const a = hands[0].lm, b = hands[1].lm;
    ax = (a[9].x + b[9].x) / 2; ay = (a[9].y + b[9].y) / 2;
  } else {
    ax = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
    ay = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;
  }
  const gain = CFG.aimGain ?? 1.5;
  aimTarget.x = clamp(((1 - ax) - .5) * gain + .5, 0, 1);
  aimTarget.y = clamp((ay - .5) * gain + .5, 0, 1);
  const ka = 1 - Math.exp(-dt * 14);
  HAND.aim.x += (aimTarget.x - HAND.aim.x) * ka;
  HAND.aim.y += (aimTarget.y - HAND.aim.y) * ka;

  // pinch 程度
  const pa = pinchAmount(lm);
  HAND.pinchAmt += (pa - HAND.pinchAmt) * (1 - Math.exp(-dt * 18));

  // push：手掌大小（手腕→中指根）變化率，>0 = 往鏡頭推
  if (fresh) {
    if (prevSize > 0 && now > prevSizeAt) {
      const rate = (h.size - prevSize) / prevSize / ((now - prevSizeAt) / 1000);
      const r = clamp(rate, -6, 6);
      HAND.push += (r - HAND.push) * .45;
    }
    prevSize = h.size; prevSizeAt = now;
  } else {
    HAND.push *= Math.exp(-dt * 3);
  }
}

// ---------- 觸控 ----------
export function setTouchGesture(g) {
  HAND.gesture = g || null;
  HAND.raw = g || null;
  candG = HAND.gesture; candT = 0; missT = 0;
}

let touchCanvas = null;
export function attachTouch(canvas) {
  if (!canvas || touchCanvas === canvas) return;
  touchCanvas = canvas;
  const setAim = e => {
    if (HAND.mode !== 'touch') return;
    const r = canvas.getBoundingClientRect();
    HAND.aim.x = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
    HAND.aim.y = clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
  };
  canvas.addEventListener('pointerdown', e => {
    setAim(e); HAND.touchDown = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', e => { if (HAND.touchDown || e.pointerType === 'mouse') setAim(e); });
  const up = () => { HAND.touchDown = false; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
}

// ---------- 小鏡頭骨架 ----------
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
let pctx = null, pcanvas = null;
export function drawPreview(canvasEl) {
  const c = canvasEl || document.getElementById('camCanvas');
  if (!c) return;
  if (c !== pcanvas) { pcanvas = c; pctx = c.getContext('2d'); }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (!w || !h) return;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const ctx = pctx;
  ctx.clearRect(0, 0, w, h);
  if (!HAND.present || !hands.length) return;
  // 影片用 object-fit:cover；canvas 跟影片一樣有 CSS scaleX(-1)，所以這裡畫「原始」座標
  const vw = video?.videoWidth || 640, vh = video?.videoHeight || 480;
  const s = Math.max(w / vw, h / vh), ox = (w - vw * s) / 2, oy = (h - vh * s) / 2;
  const gold = !!HAND.gesture;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3 * dpr;
  ctx.strokeStyle = gold ? '#ffd23f' : 'rgba(255,255,255,.9)';
  for (const hd of hands) {
    const p = hd.lm;
    ctx.beginPath();
    for (const [a, b] of BONES) {
      ctx.moveTo(p[a].x * vw * s + ox, p[a].y * vh * s + oy);
      ctx.lineTo(p[b].x * vw * s + ox, p[b].y * vh * s + oy);
    }
    ctx.stroke();
    ctx.fillStyle = gold ? '#fff6c8' : '#ffffff';
    for (let i = 0; i < 21; i++) {
      ctx.beginPath();
      ctx.arc(p[i].x * vw * s + ox, p[i].y * vh * s + oy, (i % 4 === 0 ? 3.2 : 2.4) * dpr, 0, 6.283);
      ctx.fill();
    }
  }
}

// ---------- 合成手型（測試用） ----------
// 回傳「原始」MediaPipe 座標（未鏡像）的右手，掌心朝鏡頭、手指朝上。
// gesture: 'open'|'fist'|'point'|'pinch'|'ya'|'relax'；opts: {x, y, size, tilt}
export function makeFakeHand(gesture = 'open', opts = {}) {
  const asp = 4 / 3;
  const s = opts.size ?? .2;                         // 手掌長（佔畫面高）
  const W = [(opts.x ?? .47) * asp, opts.y ?? .7, 0];  // 手腕（x 以高為單位）
  const tilt = opts.tilt ?? .1;                      // 手整體在畫面平面上的傾斜（弧度）
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const t = [ct, st, 0];        // 拇指側（原始影像中右手掌心朝鏡頭時拇指在 +x）
  const u = [st, -ct, 0];       // 手指方向（往上）
  const n = [0, 0, -1];         // 掌心法向（朝鏡頭 = z 負）
  const P = new Array(21);
  const at = (a, b, c) => [W[0] + s * (a * t[0] + b * u[0] + c * n[0]), W[1] + s * (a * t[1] + b * u[1] + c * n[1]), W[2] + s * (a * t[2] + b * u[2] + c * n[2])];
  const add = (p, d, L) => [p[0] + d[0] * L * s, p[1] + d[1] * L * s, p[2] + d[2] * L * s];
  const dir = (spread, flex) => {
    const cs = Math.cos(spread), ss = Math.sin(spread), cf = Math.cos(flex), sf = Math.sin(flex);
    return [cf * (ss * t[0] + cs * u[0]) + sf * n[0], cf * (ss * t[1] + cs * u[1]) + sf * n[1], cf * (ss * t[2] + cs * u[2]) + sf * n[2]];
  };
  const D = Math.PI / 180;
  const STRAIGHT = [6, 6, 4], CURL = [85, 100, 60], RELAX = [18, 24, 14], PINCH_I = [38, 70, 60];
  const base = [[.38, .95], [.12, 1.0], [-.12, .95], [-.34, .85]];
  const lens = [[.42, .26, .22], [.48, .30, .23], [.44, .28, .22], [.34, .22, .20]];
  const openSpread = [.13, .02, -.09, -.22];
  const yaSpread = [.2, -.12, 0, 0];
  const plan = {
    open: { f: [STRAIGHT, STRAIGHT, STRAIGHT, STRAIGHT], sp: openSpread },
    relax: { f: [RELAX, [22, 28, 16], [26, 32, 18], [30, 36, 20]], sp: [.08, .01, -.06, -.14] },
    fist: { f: [CURL, CURL, CURL, CURL], sp: [0, 0, 0, 0] },
    point: { f: [STRAIGHT, CURL, CURL, CURL], sp: [.05, 0, 0, 0] },
    ya: { f: [STRAIGHT, STRAIGHT, CURL, CURL], sp: yaSpread },
    pinch: { f: [PINCH_I, [14, 18, 10], [12, 16, 10], [10, 14, 8]], sp: [.05, -.04, -.14, -.28] },
  }[gesture] || null;
  const pl = plan || { f: [RELAX, RELAX, RELAX, RELAX], sp: [.08, .01, -.06, -.14] };
  P[0] = W.slice();
  for (let f = 0; f < 4; f++) {
    const i0 = 5 + f * 4;
    let p = at(base[f][0], base[f][1], 0); P[i0] = p;
    let th = 0;
    for (let k = 0; k < 3; k++) {
      th += pl.f[f][k] * D;
      p = add(p, dir(pl.sp[f] * (k === 0 ? 1 : .7), th), lens[f][k]);
      P[i0 + 1 + k] = p;
    }
  }
  // 拇指
  const C = at(.30, .22, .02); P[1] = C;
  const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const comb = (a, b, c) => norm([a * t[0] + b * u[0] + c * n[0], a * t[1] + b * u[1] + c * n[1], a * t[2] + b * u[2] + c * n[2]]);
  if (gesture === 'open' || gesture === 'relax' || !plan) {
    const k = gesture === 'open' ? 1 : .6;
    P[2] = add(C, comb(.75 * k + .3, .6, .25), .38);
    P[3] = add(P[2], comb(.6 * k + .25, .75, .2), .30);
    P[4] = add(P[3], comb(.5 * k + .2, .85, .15), .26);
  } else {
    let T;
    if (gesture === 'pinch') {
      T = add(P[8], comb(.05, -.02, .2), .06);
      P[2] = add(C, comb(.55, .55, .65), .38);
    } else if (gesture === 'fist') {
      T = add(lerp3(P[6], P[10], .5), n, .14);
      T = add(T, u, -.12);
      P[2] = add(C, comb(.3, .55, .8), .36);
    } else { // point / ya：拇指壓在中指、無名指上
      T = add(lerp3(P[10], P[14], .5), n, .13);
      T = add(T, u, -.1);
      P[2] = add(C, comb(.3, .55, .8), .36);
    }
    const mid = lerp3(P[2], T, .5);
    P[3] = add(mid, n, .06);
    P[4] = T;
  }
  return P.map(p => ({ x: p[0] / asp, y: p[1], z: p[2] / asp }));
}
