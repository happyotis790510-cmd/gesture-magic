// spells.js — 法術操作邏輯（E 負責）
// 手勢（HAND）→ 施法狀態機 → 呼叫 VFX 特效與 buildings 破壞。
// 所有對 buildings / VFX / hand 的呼叫都經過 safe 包裝：對方回傳 null、函式不存在、丟例外都不會 crash。
import { THREE, camera, bus, clamp, rnd, rayFromScreen, CAM_HOME } from './core.js';
import * as Bmod from './buildings.js';
import * as Vmod from './vfx.js';
import * as Imod from './input.js';
import * as Hmod from './hand.js';

// ───────────────────────── 法術資料（給 UI） ─────────────────────────
export const SPELLS = [
  { k: 'tk',   icon: '🌀', hand: '🤏',   name: '念力',     color: 0x9b6bff, css: '#9b6bff', gesture: 'pinch', cd: 0.4, tip: '捏住、拉起、丟出去' },
  { k: 'boom', icon: '💥', hand: '☝️✊', name: '爆破法陣', color: 0xff4a36, css: '#ff4a36', gesture: 'point', cd: 1.2, tip: '比一瞄準，握拳引爆' },
  { k: 'sun',  icon: '☀️', hand: '🖐️',   name: '太陽火球', color: 0xffb627, css: '#ffb627', gesture: 'open',  cd: 3.0, tip: '手舉高，再丟出去' },
  { k: 'bolt', icon: '⚡', hand: '✌️',   name: '落雷',     color: 0x6f8cff, css: '#6f8cff', gesture: 'ya',    cd: 0.3, tip: '比 YA 瞄準' },
  { k: 'hole', icon: '🌑', hand: '🙌',   name: '引力黑洞', color: 0x7a2bd9, css: '#7a2bd9', gesture: 'both',  cd: 2.0, tip: '兩手張開', ult: true },
];
const BY_K = Object.fromEntries(SPELLS.map(s => [s.k, s]));
const BY_GESTURE = Object.fromEntries(SPELLS.map(s => [s.gesture, s.k]));

export const SPELL_STATE = {
  current: null,      // 目前選中的招（袖子顏色、UI 發亮）
  active: null,       // 正在施放中的招（null = 閒置）
  phase: 'idle',      // 'idle' | 'search' | 'hold' | 'charge' | 'ready' | 'fly' | 'collapse'
  charge: 0,          // 0..1 目前蓄力
  cooldowns: { tk: 0, boom: 0, sun: 0, bolt: 0, hole: 0 },  // 剩餘秒數（最大值見 SPELLS[i].cd）
  ult: 0,             // 0..1 大絕能量
  combo: 0,
  tip: '',            // 畫面上的大字提示
  aimPoint: new THREE.Vector3(),  // 準心射線落點（世界座標）
  touchSel: 'tk',     // 觸控模式選的招
};

// 手感參數（集中在這裡方便調）
export const TUNE = {
  grabRadius: 3.2,        // 念力抓取半徑（比預設 2.5 寬鬆）
  grabRetry: 0.2,         // 捏著但沒抓到時，每隔幾秒再試一次
  tkLift: 3,              // 抓起後往上抬幾公尺
  tkLiftGain: 22,         // 手往上抬（aim.y 變小）每 1.0 再抬高幾公尺
  tkReleaseGrace: 0.12,   // pinch 消失多久才算放開（防閃爍）
  tkMinFwd: 7,            // 丟出最少往前速度 m/s
  tkMaxSpeed: 42,         // 丟出速度上限 m/s
  tkVelScale: 0.9,        // 螢幕速度 → 世界速度倍率
  boomChargeTime: 0.6,
  boomMinFire: 0.3,       // 最少蓄力多少才能引爆（不足會先存著，夠了自動炸）
  boomGrace: 0.6,         // point 消失後法陣保留多久等握拳
  sunGrowTime: 2.0,
  sunMinThrow: 0.25,      // 蓄力低於此值放開 = 取消
  sunPush: 0.8,           // HAND.push（手掌大小每秒變化率）超過 → 丟出
  sunFlingVy: 1.3,        // HAND.vel.y（往下，每秒螢幕高度比例）超過 → 丟出
  sunGrace: 0.35,
  sunFlyTime: 0.9,
  boltChargeTime: 0.4,
  boltInterval: 0.7,
  boltGrace: 0.35,
  holeMaxTime: 4,
  holeCollapse: 0.4,
  holeGrace: 0.4,
  ultChunks: 120,         // 破壞幾塊碎塊能量滿
  comboWindow: 2.0,
  sunSize: 9,             // 太陽滿蓄力的半徑（公尺），VFX.sun 的 setScale 單位是公尺
};

// ───────────────────────── 依賴（可注入假模組） ─────────────────────────
let inj = null;
/** 測試用：注入假模組 {buildings, VFX, input:{HAND}, hand}。正式環境不呼叫。 */
export function _inject(o) { inj = o || null; }
const B = () => (inj && inj.buildings) || Bmod;
const V = () => (inj && inj.VFX) || Vmod.VFX;
const HAND = () => (inj && inj.input && inj.input.HAND) || Imod.HAND || FALLBACK_HAND;
const HANDMOD = () => (inj && inj.hand) || Hmod;
const INPUTMOD = () => (inj && inj.input) || Imod;
const FALLBACK_HAND = { mode: 'touch', present: false, gesture: null, aim: { x: .5, y: .5 }, vel: { x: 0, y: 0 }, push: 0, pinchAmt: 0, touchDown: false };

const warned = new Set();
function call(obj, name, ...args) {
  if (!obj) return null;
  const f = obj[name];
  if (typeof f !== 'function') return null;
  try { return f.apply(obj, args); }
  catch (e) { if (!warned.has(name)) { warned.add(name); console.warn('[spells] ' + name + ' 失敗：', e); } return null; }
}
const vfx = (name, ...a) => call(V(), name, ...a);
const bld = (name, ...a) => call(B(), name, ...a);
const hcall = (h, name, ...a) => (h ? call(h, name, ...a) : null);
function emit(e, d) { bus.emit(e, d); }
function shake(amount) { emit('shake', { amount }); }

// ───────────────────────── 暫存向量（不每幀 new） ─────────────────────────
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _v = new THREE.Vector3();
const _right = new THREE.Vector3(), _up = new THREE.Vector3(), _fwd = new THREE.Vector3();
const aimHit = new THREE.Vector3();     // 本幀射線落點
const aimGround = new THREE.Vector3();  // 落點投影到地面
let aimOnBuilding = false;

function castAim() {
  const h = HAND();
  const r = rayFromScreen(h.aim.x, h.aim.y);
  _o.copy(r.origin); _d.copy(r.dir);
  const hit = bld('raycast', _o, _d);
  if (hit && hit.point && isFinite(hit.point.x)) {
    aimHit.copy(hit.point); aimOnBuilding = !!hit.hitBuilding;
  } else {
    aimOnBuilding = false;
    if (_d.y < -0.02) {
      const t = Math.min(-_o.y / _d.y, 160);
      aimHit.copy(_o).addScaledVector(_d, t);
    } else {
      aimHit.copy(_o).addScaledVector(_d, 70); // 瞄到天空：取前方 70m
    }
    aimHit.x = clamp(aimHit.x, -50, 50); aimHit.z = clamp(aimHit.z, -100, -8);
    aimHit.y = Math.max(0, aimHit.y);
    if (_d.y >= -0.02) aimHit.y = 0;
  }
  aimGround.set(aimHit.x, 0, aimHit.z);
  SPELL_STATE.aimPoint.copy(aimHit);
}

// ───────────────────────── 狀態 ─────────────────────────
const S = SPELL_STATE;
let timeNow = 0;
let lostT = 0;                 // 施放中的手勢消失了多久
let prevG = null;
const timers = [];             // 延遲執行 [{t, fn}]

// 念力
const tk = { handle: null, dist: 20, baseAimY: .5, lift: 0, retry: 0, sparkT: 0, flying: null, flyT: 0, flyPrev: new THREE.Vector3(), flyMoved: 0 };
const velHist = []; for (let i = 0; i < 10; i++) velHist.push({ x: 0, y: 0, t: -9 });
let velIdx = 0;
// 爆破
const boom = { circle: null, pos: new THREE.Vector3(), gpos: new THREE.Vector3(), fireReq: false, full: false };
// 太陽
const sun = { h: null, pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, c: 0, fading: 0, ready: false };
// 落雷
const bolt = { circle: null, sky: new THREE.Vector3(), ground: new THREE.Vector3(), next: 0, strikes: 0 };
// 黑洞
const hole = { h: null, pos: new THREE.Vector3(), t: 0, tick: 0, col: 0 };
let ultHintT = 0;

// ───────────────────────── 能量與連擊 ─────────────────────────
let lastBreakT = -99, lastComboIncT = -99;
bus.on('chunk:break', d => {
  const n = Math.max(1, (d && d.count) | 0 || 1);
  if (S.active !== 'hole') S.ult = Math.min(1, S.ult + n / TUNE.ultChunks);
  if (timeNow - lastBreakT > TUNE.comboWindow) S.combo = 0;
  lastBreakT = timeNow;
  if (timeNow - lastComboIncT > 0.25) {   // 同一擊的多個碎塊事件只算一次
    lastComboIncT = timeNow;
    S.combo++;
    if (S.combo >= 2) emit('combo', { n: S.combo });
  }
});
bus.on('game:start', () => reset());

// ───────────────────────── 公用 ─────────────────────────
function setCurrent(k) {
  if (!k || S.current === k) return;
  S.current = k;
  const sp = BY_K[k];
  hcall(HANDMOD(), 'setSleeveColor', sp.color);
  emit('spell:select', { k });
}
function later(t, fn) { timers.push({ t, fn }); }
function disposeLater(h, t = 0.25) { if (h) later(t, () => hcall(h, 'dispose')); }
function isTouch() { return HAND().mode === 'touch'; }

export function touchSelect(k) {
  if (!BY_K[k]) return;
  if (S.active && S.active !== k) endActive(true);
  S.touchSel = k;
  setCurrent(k);
  call(INPUTMOD(), 'setTouchGesture', BY_K[k].gesture);
}

function startActive(k) {
  S.active = k; S.charge = 0; lostT = 0; S.phase = 'charge';
  setCurrent(k);
  if (k === 'tk') { S.phase = 'search'; tk.retry = 0; tk.sparkT = 0; tryGrab(true); }
  else if (k === 'boom') {
    boom.fireReq = false; boom.full = false;
    boom.pos.copy(aimHit); boom.gpos.copy(aimGround);
    boom.circle = vfx('runeCircle', { color: 0xff3b2a, radius: 2, facing: 'up' });
    hcall(boom.circle, 'setPos', _t.set(boom.gpos.x, 0.08, boom.gpos.z));
    hcall(boom.circle, 'setCharge', 0);
    emit('spell:charge', { k, charge: 0 });
  } else if (k === 'sun') {
    sun.ready = false; sun.c = 0;
    sunHover(sun.pos);
    sun.h = vfx('sun');
    hcall(sun.h, 'setPos', sun.pos); hcall(sun.h, 'setScale', 0.15 * TUNE.sunSize); hcall(sun.h, 'setCharge', 0);
    emit('spell:charge', { k, charge: 0 });
  } else if (k === 'bolt') {
    bolt.strikes = 0; bolt.next = TUNE.boltChargeTime;
    bolt.ground.copy(aimHit);
    bolt.sky.set(aimGround.x, 30, aimGround.z);
    bolt.circle = vfx('runeCircle', { color: 0x4f9dff, radius: 6, facing: 'down' });
    hcall(bolt.circle, 'setPos', bolt.sky); hcall(bolt.circle, 'setCharge', 0);
    emit('spell:charge', { k, charge: 0 });
  } else if (k === 'hole') {
    hole.t = 0; hole.tick = 0; hole.col = 0;
    hole.pos.set(aimGround.x, 6, aimGround.z);
    hole.h = vfx('vortex', hole.pos);
    hcall(hole.h, 'setStrength', 0);
    S.phase = 'hold';
    emit('spell:charge', { k, charge: 1 });
    emit('spell:cast', { k, pos: hole.pos.clone() });
    shake(0.3);
  }
}

// cancel=true：直接取消（換招、reset）；false：依各招規則結算（丟出/引爆/塌縮）
function endActive(cancel) {
  const k = S.active;
  if (!k) return;
  if (k === 'tk') {
    if (tk.handle) { if (cancel) hcall(tk.handle, 'drop'); else tkThrow(); }
    tk.handle = null;
  } else if (k === 'boom') {
    if (!cancel && S.charge >= TUNE.boomMinFire) { boomFire(); return; }
    if (boom.circle) { hcall(boom.circle, 'setVisible', false); disposeLater(boom.circle, 0.05); boom.circle = null; }
  } else if (k === 'sun') {
    if (!cancel && S.charge >= TUNE.sunMinThrow) { sunThrow(); return; }
    if (sun.h) { sun.fading = 0.3; sun.c = S.charge; return finish(); } // 淡出在 updateSunFade 處理
  } else if (k === 'bolt') {
    if (!cancel && bolt.strikes === 0 && S.charge > 0.3) boltStrike();
    if (bolt.circle) { hcall(bolt.circle, 'setVisible', false); disposeLater(bolt.circle, 0.05); bolt.circle = null; }
    S.cooldowns.bolt = BY_K.bolt.cd;
  } else if (k === 'hole') {
    if (!cancel) { S.phase = 'collapse'; hole.col = 0; return; }
    hcall(hole.h, 'dispose'); hole.h = null;
  }
  finish();
}
function finish() { S.active = null; S.phase = 'idle'; S.charge = 0; lostT = 0; }

// ───────────────────────── 念力 ─────────────────────────
function tryGrab(first) {
  const h = HAND();
  const r = rayFromScreen(h.aim.x, h.aim.y);
  const handle = bld('grab', r.origin, r.dir, TUNE.grabRadius);
  if (handle && handle.center) {
    tk.handle = handle;
    tk.dist = clamp(camera.position.distanceTo(handle.center), 6, 90);
    tk.baseAimY = h.aim.y;
    tk.lift = 0;
    S.phase = 'hold';
    emit('spell:cast', { k: 'tk', pos: handle.center.clone() });
    vfx('sparks', handle.center, 0xd9c2ff, 30);
    shake(0.15);
    return true;
  }
  if (first || tk.sparkT <= 0) { vfx('sparks', aimHit, 0xb48cff, first ? 14 : 6); tk.sparkT = 0.5; }
  return false;
}
function pushVel(h) {
  const s = velHist[velIdx]; s.x = h.vel.x || 0; s.y = h.vel.y || 0; s.t = timeNow;
  velIdx = (velIdx + 1) % velHist.length;
}
function peakVel(out) {
  let best = -1; out.x = 0; out.y = 0;
  for (const s of velHist) {
    if (timeNow - s.t > 0.16) continue;
    const m = s.x * s.x + s.y * s.y;
    if (m > best) { best = m; out.x = s.x; out.y = s.y; }
  }
  return out;
}
const _pv = { x: 0, y: 0 };
function tkHold(dt) {
  const h = HAND(), hd = tk.handle;
  const r = rayFromScreen(h.aim.x, h.aim.y);
  tk.lift = Math.min(TUNE.tkLift, tk.lift + dt * TUNE.tkLift / 0.3);  // 0.3 秒內抬起
  const extra = Math.max(0, tk.baseAimY - h.aim.y) * TUNE.tkLiftGain;
  _t.copy(r.origin).addScaledVector(r.dir, tk.dist);
  _t.y = Math.max(1.5, _t.y + tk.lift + extra);
  hcall(hd, 'moveTo', _t, dt);
  S.charge = Math.min(1, tk.lift / TUNE.tkLift);
}
function tkThrow() {
  const h = HAND(), hd = tk.handle;
  if (!hd) return;
  peakVel(_pv);
  const vfov = THREE.MathUtils.degToRad(camera.fov || 60);
  const worldH = 2 * Math.min(tk.dist, 25) * Math.tan(vfov / 2), worldW = worldH * (camera.aspect || 1.8);
  camera.matrixWorld.extractBasis(_right, _up, _fwd); _fwd.negate();
  _fwd.y = 0; if (_fwd.lengthSq() < 1e-4) _fwd.set(0, 0, -1); _fwd.normalize();
  const sx = _pv.x * worldW * TUNE.tkVelScale, sy = -_pv.y * worldH * TUNE.tkVelScale;
  const sp = Math.hypot(sx, sy);
  // 往上甩：一半變成往上（最多 12），一半變成往前 → 小孩往上甩是「丟遠」，不會丟上天
  const up = sy > 0 ? Math.min(sy * 0.5, 12) : sy;
  _v.set(0, 0, 0).addScaledVector(_right, sx);
  _v.y = up + 2;
  // 往前：基本速度 + 甩越快丟越遠 + 推
  _v.addScaledVector(_fwd, TUNE.tkMinFwd + sp * 0.6 + Math.min(2, Math.max(0, h.push || 0)) * 8);
  if (_v.length() > TUNE.tkMaxSpeed) _v.setLength(TUNE.tkMaxSpeed);
  hcall(hd, 'throw', _v.clone());
  emit('spell:cast', { k: 'tk', pos: hd.center ? hd.center.clone() : aimHit.clone(), vel: _v.clone() });
  // 追蹤飛行，落地補一個撞擊
  tk.flying = hd; tk.flyT = 0; tk.flyMoved = 0;
  if (hd.center) tk.flyPrev.copy(hd.center);
  S.cooldowns.tk = BY_K.tk.cd;
}
function tkFlyUpdate(dt) {
  const hd = tk.flying; if (!hd) return;
  tk.flyT += dt;
  const c = hd.center;
  if (!c || tk.flyT > 3) { tk.flying = null; return; }
  const moved = c.distanceTo(tk.flyPrev);
  tk.flyMoved += moved;
  const speed = moved / Math.max(dt, 1e-3);
  tk.flyPrev.copy(c);
  // 飛了一段後，落到低處或突然停住（撞到東西）→ 撞擊
  if (tk.flyT > 0.15 && tk.flyMoved > 3 && (c.y < 2.2 || (speed < 2 && tk.flyT > 0.3))) {
    const n = hd.count || 10;
    const rad = clamp(2.5 + n * 0.04, 2.5, 6);
    _t.copy(c); _t.y = Math.max(0.5, _t.y);
    // 碎塊撞擊的破壞由 buildings.js 的 handle.throw 自己處理，這裡只補特效
    vfx('dust', _t, 1.4); vfx('shockwave', _t, rad * 1.5);
    shake(0.35);
    emit('spell:impact', { k: 'tk', pos: _t.clone(), scale: rad / 4 });
    tk.flying = null;
  }
}

// ───────────────────────── 爆破 ─────────────────────────
function boomUpdate(dt, holding, trigger) {
  const a = 1 - Math.exp(-12 * dt);
  if (holding && !boom.fireReq) { boom.pos.lerp(aimHit, a); boom.gpos.lerp(aimGround, a); }
  const prev = S.charge;
  S.charge = Math.min(1, S.charge + dt / TUNE.boomChargeTime);
  if (S.charge >= 1 && prev < 1) { boom.full = true; hcall(boom.circle, 'pulse'); emit('spell:charge', { k: 'boom', charge: 1 }); }
  hcall(boom.circle, 'setPos', _t.set(boom.gpos.x, 0.08, boom.gpos.z));
  hcall(boom.circle, 'setRadius', 2 + 7 * S.charge);
  hcall(boom.circle, 'setCharge', S.charge);
  S.phase = S.charge >= 1 ? 'ready' : 'charge';
  if (trigger) boom.fireReq = true;
  if (boom.fireReq && S.charge >= TUNE.boomMinFire) boomFire();
}
function boomFire() {
  const c = Math.max(TUNE.boomMinFire, S.charge);
  _t.copy(boom.pos); _t.y = Math.max(1.2, _t.y);
  const p = _t.clone();
  vfx('explosion', p, 0.8 + 1.2 * c);
  vfx('shockwave', p, 9 * c * 1.4);
  const res = bld('damageSphere', p, 9 * c, 18, { fire: true });
  spawnFires(res, p, c > 0.7 ? 3 : 1, 1, 0);
  shake(0.45 + 0.45 * c);
  hcall(boom.circle, 'pulse');
  if (boom.circle) { hcall(boom.circle, 'setVisible', false); disposeLater(boom.circle, 0.2); }
  boom.circle = null;
  emit('spell:cast', { k: 'boom', pos: p });
  emit('spell:impact', { k: 'boom', pos: p, scale: c });
  if (isTouch()) { call(INPUTMOD(), 'setTouchGesture', 'fist'); later(0.45, () => { if (S.touchSel === 'boom') call(INPUTMOD(), 'setTouchGesture', 'point'); }); }
  S.cooldowns.boom = BY_K.boom.cd;
  finish();
}
// 在 damageSphere 回傳點放火；沒有點就在中心附近放 fallbackN 個；ring>0 再額外圍一圈
function spawnFires(res, center, fallbackN, scale, ring) {
  const pts = res && Array.isArray(res.points) ? res.points : null;
  let n = 0;
  if (pts) for (const q of pts) { if (q && n < 8) { vfx('fire', q, 6, scale); n++; } }
  if (!n) for (let i = 0; i < fallbackN; i++) vfx('fire', _v.set(center.x + rnd(-2, 2), 0.2, center.z + rnd(-2, 2)).clone(), 5, scale);
  for (let i = 0; i < ring; i++) {
    const ang = i / ring * Math.PI * 2 + rnd(-.3, .3), rr = rnd(0.4, 0.8) * ring * 1.6;
    vfx('fire', new THREE.Vector3(center.x + Math.cos(ang) * rr, 0.2, center.z + Math.sin(ang) * rr), rnd(5, 9), scale * rnd(0.8, 1.3));
  }
}

// ───────────────────────── 太陽 ─────────────────────────
// 太陽懸在玩家與落點之間的空中（約 6 成距離、14 公尺高），整顆都在畫面裡，跟原作一樣有壓迫感
function sunHover(out) {
  out.set(aimGround.x * 0.6, 14, CAM_HOME.z + (aimGround.z - CAM_HOME.z) * 0.6);
  return out;
}
function sunUpdate(dt) {
  const a = 1 - Math.exp(-6 * dt);
  sunHover(_t);
  sun.pos.lerp(_t, a);
  const prev = S.charge;
  S.charge = Math.min(1, S.charge + dt / TUNE.sunGrowTime);
  if (S.charge >= 1 && prev < 1) emit('spell:charge', { k: 'sun', charge: 1 });
  if (!sun.ready && S.charge >= TUNE.sunMinThrow) sun.ready = true;
  hcall(sun.h, 'setPos', sun.pos);
  hcall(sun.h, 'setScale', (0.15 + 0.85 * S.charge) * TUNE.sunSize);
  hcall(sun.h, 'setCharge', S.charge);
  S.phase = S.charge >= 1 ? 'ready' : 'charge';
}
function sunThrow() {
  sun.c = Math.max(TUNE.sunMinThrow, S.charge);
  sun.from.copy(sun.pos); sun.to.copy(aimHit); sun.to.y = Math.max(0.5, sun.to.y);
  sun.t = 0;
  S.phase = 'fly';
  emit('spell:cast', { k: 'sun', pos: sun.to.clone() });
  shake(0.2);
  S.cooldowns.sun = BY_K.sun.cd;
}
function sunFly(dt) {
  sun.t += dt / TUNE.sunFlyTime;
  const u = Math.min(1, sun.t), e = u * u;            // 加速
  sun.pos.lerpVectors(sun.from, sun.to, e);
  sun.pos.y += Math.sin(Math.PI * u) * 6;             // 小拋物線
  hcall(sun.h, 'setPos', sun.pos);
  vfx('trail', sun.pos, 0xffa020, 3 + 4 * sun.c);
  if (u >= 1) {
    const p = sun.to.clone(), c = sun.c;
    vfx('explosion', p, 2.5);
    vfx('shockwave', p, 14 * c * 1.5);
    const res = bld('damageSphere', p, 14 * c, 26, { fire: true });
    spawnFires(res, p, 3, 1.4, Math.round(4 + 4 * c));
    shake(1);
    emit('spell:impact', { k: 'sun', pos: p, scale: 2.5 * c });
    hcall(sun.h, 'dispose'); sun.h = null;
    finish();
  }
}
function sunFadeUpdate(dt) {   // 取消時淡出（不擋其他招）
  if (!(sun.fading > 0) || !sun.h || S.active === 'sun') return;
  sun.fading -= dt;
  const k = Math.max(0, sun.fading / 0.3);
  hcall(sun.h, 'setScale', (0.15 + 0.85 * sun.c) * k * TUNE.sunSize);
  hcall(sun.h, 'setCharge', sun.c * k);
  if (sun.fading <= 0) { hcall(sun.h, 'dispose'); sun.h = null; }
}

// ───────────────────────── 落雷 ─────────────────────────
function boltUpdate(dt) {
  const a = 1 - Math.exp(-10 * dt);
  bolt.ground.lerp(aimHit, a);
  _t.set(aimGround.x, 30, aimGround.z);
  bolt.sky.lerp(_t, a);
  hcall(bolt.circle, 'setPos', bolt.sky);
  S.charge = Math.min(1, S.charge + dt / TUNE.boltChargeTime);
  hcall(bolt.circle, 'setCharge', S.charge);
  S.phase = S.charge >= 1 ? 'ready' : 'charge';
  bolt.next -= dt;
  if (bolt.next <= 0) { boltStrike(); bolt.next = TUNE.boltInterval; }
}
function boltStrike() {
  const to = bolt.ground.clone(); to.y = Math.max(0, to.y);
  vfx('lightning', bolt.sky.clone(), to, 0xa8d4ff);
  bld('damageSphere', to, 5, 14, {});
  vfx('groundArcs', to, 5, 0.8);
  vfx('sparks', to, 0xbfe0ff, 24);
  hcall(bolt.circle, 'pulse');
  shake(0.3);
  bolt.strikes++;
  emit('spell:cast', { k: 'bolt', pos: to });
  emit('spell:impact', { k: 'bolt', pos: to, scale: 1 });
}

// ───────────────────────── 黑洞 ─────────────────────────
function holeUpdate(dt) {
  const a = 1 - Math.exp(-3 * dt);
  if (S.phase !== 'collapse') { _t.set(aimGround.x, 6, aimGround.z); hole.pos.lerp(_t, a); }
  hcall(hole.h, 'setPos', hole.pos);
  if (S.phase === 'collapse') {
    hole.col += dt;
    hcall(hole.h, 'setStrength', 1);
    bld('pullDebris', hole.pos, 60, dt, 30);
    if (hole.col >= TUNE.holeCollapse) {
      const p = hole.pos.clone();
      _t.copy(p); _t.y = 3; const dp = _t.clone();
      vfx('explosion', p, 3);
      vfx('shockwave', dp, 22);
      const res = bld('damageSphere', dp, 16, 30, { fire: true });
      spawnFires(res, dp, 3, 1.2, 4);
      shake(1);
      emit('spell:impact', { k: 'hole', pos: p, scale: 3 });
      hcall(hole.h, 'dispose'); hole.h = null;
      S.ult = 0;
      S.cooldowns.hole = BY_K.hole.cd;
      finish();
    }
    return;
  }
  hole.t += dt;
  const s = Math.min(1, hole.t / 0.5);
  S.charge = 1 - hole.t / TUNE.holeMaxTime;
  hcall(hole.h, 'setStrength', s);
  bld('pullDebris', hole.pos, 30 * s, dt, 25);
  hole.tick -= dt;
  if (hole.tick <= 0) {
    hole.tick = 0.3;
    const ang = rnd(0, Math.PI * 2), rr = rnd(0, 6);
    _t.set(hole.pos.x + Math.cos(ang) * rr, rnd(1, 6), hole.pos.z + Math.sin(ang) * rr);
    bld('damageSphere', _t.clone(), 4, 4, { pull: true });
  }
  if (hole.t >= TUNE.holeMaxTime) endActive(false);
}

// ───────────────────────── 每幀 ─────────────────────────
export function update(dt) {
  if (!(dt > 0)) return;
  dt = Math.min(dt, 0.1);
  timeNow += dt;
  const h = HAND();
  for (const k in S.cooldowns) if (S.cooldowns[k] > 0) S.cooldowns[k] = Math.max(0, S.cooldowns[k] - dt);
  for (let i = timers.length - 1; i >= 0; i--) { if ((timers[i].t -= dt) <= 0) { const f = timers[i].fn; timers.splice(i, 1); try { f(); } catch (e) { console.warn('[spells] timer', e); } } }
  if (S.combo && timeNow - lastBreakT > TUNE.comboWindow) S.combo = 0;
  if (ultHintT > 0) ultHintT -= dt;
  tk.sparkT -= dt;
  pushVel(h);
  castAim();
  tkFlyUpdate(dt);
  sunFadeUpdate(dt);

  if (isTouch()) touchLogic(dt, h); else camLogic(dt, h);
  prevG = h.gesture;
  updateTip(h);
}

// 鏡頭手勢模式
function camLogic(dt, h) {
  const g = h.gesture;
  const k = S.active;
  if (!k) {
    const want = BY_GESTURE[g];
    if (!want) return;
    setCurrent(want);
    if (S.cooldowns[want] > 0) return;
    if (want === 'hole' && S.ult < 1) { ultHintT = 1.5; return; }
    startActive(want);
    return;
  }
  if (k === 'tk') {
    const pinching = g === 'pinch' || (h.pinchAmt || 0) > 0.6;
    lostT = pinching ? 0 : lostT + dt;
    if (S.phase === 'search') {
      if (lostT > TUNE.tkReleaseGrace) return endActive(true);
      tk.retry -= dt;
      if (tk.retry <= 0) { tk.retry = TUNE.grabRetry; tryGrab(false); }
      return;
    }
    tkHold(dt);
    if (lostT > TUNE.tkReleaseGrace) endActive(false);
  } else if (k === 'boom') {
    const fist = g === 'fist';
    const holding = g === 'point';
    lostT = holding || fist ? 0 : lostT + dt;
    boomUpdate(dt, holding, fist);
    if (S.active === 'boom' && lostT > TUNE.boomGrace) endActive(true);   // 沒握拳就收掉法陣
  } else if (k === 'sun') {
    if (S.phase === 'fly') return sunFly(dt);
    const holding = g === 'open' || (g === 'both' && S.ult < 1);
    if (g === 'both' && S.ult >= 1) { endActive(true); return; }  // 改放大絕
    lostT = holding ? 0 : lostT + dt;
    sunUpdate(dt);
    const fling = (h.push || 0) > TUNE.sunPush || (h.vel.y || 0) > TUNE.sunFlingVy || g === 'fist';
    if (fling && sun.ready) return sunThrow();
    if (g === 'fist' && !sun.ready) return endActive(true);
    if (lostT > TUNE.sunGrace) endActive(S.charge < 0.5);   // 蓄很多時手放下也幫他丟
  } else if (k === 'bolt') {
    const holding = g === 'ya';
    lostT = holding ? 0 : lostT + dt;
    if (holding || lostT < TUNE.boltGrace) boltUpdate(dt);
    if (lostT > TUNE.boltGrace) endActive(false);
  } else if (k === 'hole') {
    if (S.phase !== 'collapse') {
      const holding = g === 'both';
      lostT = holding ? 0 : lostT + dt;
      if (lostT > TUNE.holeGrace) endActive(false);
    }
    holeUpdate(dt);
  }
}

// 觸控模式：touchSelect 選招，touchDown + aim 驅動
let prevDown = false;
function touchLogic(dt, h) {
  const down = !!h.touchDown, pressed = down && !prevDown, released = !down && prevDown;
  prevDown = down;
  const sel = S.touchSel || 'tk';
  if (S.current !== sel && !S.active) setCurrent(sel);
  const k = S.active;
  if (!k) {
    if (!pressed) return;
    if (sel === 'hole' && S.ult < 1) { ultHintT = 1.5; return; }
    if (S.cooldowns[sel] > 0) return;
    startActive(sel);
    return;
  }
  if (k === 'tk') {
    if (S.phase === 'search') {
      if (!down) return endActive(true);
      tk.retry -= dt;
      if (tk.retry <= 0) { tk.retry = TUNE.grabRetry; tryGrab(false); }
      return;
    }
    tkHold(dt);
    if (!down) endActive(false);
  } else if (k === 'boom') {
    boomUpdate(dt, down, released);   // 放開 = 引爆（蓄力不足會等到 0.3 自動炸）
  } else if (k === 'sun') {
    if (S.phase === 'fly') return sunFly(dt);
    if (down) sunUpdate(dt);
    if (released || !down) endActive(false);  // 足夠就丟，不足淡出
  } else if (k === 'bolt') {
    if (down) boltUpdate(dt); else endActive(false);
  } else if (k === 'hole') {
    if (!down && S.phase !== 'collapse') endActive(false);
    if (S.active === 'hole') holeUpdate(dt);
  }
}

function updateTip(h) {
  const t = isTouch();
  const k = S.active;
  let tip;
  if (ultHintT > 0 && !k) tip = '能量還沒滿';
  else if (!k) {
    const cur = t ? S.touchSel : S.current;
    if (cur && S.cooldowns[cur] > 0.25) tip = '等一下下…';
    else if (cur) tip = t ? touchTip(cur) : BY_K[cur].tip;
    else tip = '比個手勢來施法！';
  } else if (k === 'tk') tip = S.phase === 'search' ? '對準房子捏住' : (t ? '拖到空中，放開丟出去！' : '拉起來，丟出去！');
  else if (k === 'boom') tip = S.charge >= 1 ? (t ? '放開引爆！' : '握拳引爆！') : '蓄力中…';
  else if (k === 'sun') tip = S.phase === 'fly' ? '轟——！' : (S.charge >= TUNE.sunMinThrow ? (t ? '放開丟出去！' : '往前推，丟出去！') : '太陽長大中…');
  else if (k === 'bolt') tip = '轟隆隆！';
  else if (k === 'hole') tip = S.phase === 'collapse' ? '爆炸啦！' : (t ? '放開就爆炸！' : '手放下就爆炸！');
  S.tip = tip;
}
function touchTip(k) {
  return { tk: '按住房子，拖曳丟出去', boom: '按住蓄力，放開引爆', sun: '按住長出太陽，放開丟', bolt: '按住一直劈雷', hole: '能量滿了！按住放黑洞' }[k];
}

export function reset() {
  if (tk.handle) hcall(tk.handle, 'drop');
  tk.handle = null; tk.flying = null;
  for (const h of [boom.circle, bolt.circle, sun.h, hole.h]) hcall(h, 'dispose');
  boom.circle = bolt.circle = sun.h = hole.h = null;
  sun.fading = 0;
  timers.length = 0;
  for (const k in S.cooldowns) S.cooldowns[k] = 0;
  S.active = null; S.phase = 'idle'; S.charge = 0; S.ult = 0; S.combo = 0; S.tip = '';
  lostT = 0; prevDown = false; ultHintT = 0;
  for (const s of velHist) s.t = -9;
}
