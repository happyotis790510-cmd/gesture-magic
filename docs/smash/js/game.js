// game.js — 關卡、計時、勝負、星星、存檔（F 負責）
import { bus, CFG, clamp } from './core.js';
import * as world from './world.js';
import * as buildings from './buildings.js';
import * as spells from './spells.js';

// 可由測試頁替換的模組參照
const M = { world, buildings, spells };
export function _inject(o) { Object.assign(M, o); }

/* ---------------- 關卡 ----------------
   村莊範圍 x∈[-40,40]、z∈[-90,-20]；玩家在 (0,6,18) 看向 -Z。
   s = scale。建築之間至少留 11~14 公尺。 */
const B = (type, x, z, rot = 0, scale = 1) => ({ type, x, z, rot, scale });

export const LEVELS = [
  // ---------- 白天 ----------
  { name: '魔法小學堂', icon: '🎓', theme: 'day', time: 0, goal: 0.5, tutorial: true, layout: [
    B('house', -15, -34, 0.3, 0.9), B('house', -5, -30, 0.1, 0.9), B('house', 6, -30, -0.1, 0.9),
    B('house', 16, -35, -0.3, 0.9), B('tower', 0, -48, 0, 0.9),
  ] },
  { name: '草原小村', icon: '🌼', theme: 'day', time: 90, goal: 0.55, layout: [
    B('house', -18, -32, 0.4), B('house', -6, -28, 0.1), B('house', 7, -30, -0.2), B('house', 19, -34, -0.5),
    B('windmill', -12, -52, 0.2), B('tower', 10, -54, 0),
  ] },
  { name: '風車農場', icon: '🌾', theme: 'day', time: 100, goal: 0.6, layout: [
    B('barn', -20, -36, 0.3), B('house', -4, -28, 0), B('house', 9, -30, -0.2), B('barn', 22, -38, -0.4),
    B('wall', 0, -44, 0), B('windmill', -26, -60, 0.4), B('windmill', 26, -62, -0.3),
    B('house', -10, -58, 0.2), B('tower', 8, -64, 0, 1.1),
  ] },
  // ---------- 黃昏 ----------
  { name: '黃昏小鎮', icon: '🌇', theme: 'dusk', time: 110, goal: 0.6, layout: [
    B('house', -22, -30, 0.5), B('house', -10, -27, 0.2), B('house', 10, -27, -0.2), B('house', 22, -30, -0.5),
    B('church', 0, -46, 0, 1.0), B('tower', -20, -52, 0), B('tower', 20, -52, 0),
    B('windmill', -32, -70, 0.3), B('barn', 30, -72, -0.3), B('house', 0, -68, 0, 1.1),
  ] },
  { name: '石牆要塞', icon: '🧱', theme: 'dusk', time: 120, goal: 0.65, layout: [
    B('wall', -16, -30, 0, 1.1), B('wall', 16, -30, 0, 1.1), B('tower', -30, -32, 0, 1.1), B('tower', 0, -34, 0, 1.1),
    B('tower', 30, -32, 0, 1.1), B('house', -18, -48, 0.2, 1.1), B('house', 18, -48, -0.2, 1.1),
    B('barn', 0, -56, 0, 1.1), B('tower', -24, -68, 0, 1.2), B('tower', 24, -68, 0, 1.2),
    B('house', -6, -76, 0.1, 1.1), B('house', 10, -78, -0.1, 1.1),
  ] },
  { name: '教堂廣場', icon: '⛪', theme: 'dusk', time: 130, goal: 0.7, layout: [
    B('church', 0, -58, 0, 1.3), B('house', -22, -28, 0.4, 1.1), B('house', -9, -26, 0.1, 1.1),
    B('house', 9, -26, -0.1, 1.1), B('house', 22, -28, -0.4, 1.1), B('house', -26, -44, 0.6, 1.1),
    B('house', 26, -44, -0.6, 1.1), B('tower', -14, -42, 0, 1.1), B('tower', 14, -42, 0, 1.1),
    B('windmill', -32, -72, 0.3, 1.2), B('windmill', 32, -74, -0.3, 1.2), B('barn', -14, -82, 0, 1.1),
    B('barn', 16, -84, 0, 1.1),
  ] },
  // ---------- 夜晚 ----------
  { name: '月光村莊', icon: '🌙', theme: 'night', time: 130, goal: 0.7, layout: [
    B('house', -26, -28, 0.5, 1.15), B('house', -13, -25, 0.2, 1.15), B('house', 0, -27, 0, 1.15),
    B('house', 13, -25, -0.2, 1.15), B('house', 26, -28, -0.5, 1.15), B('barn', -20, -45, 0.3, 1.2),
    B('barn', 20, -45, -0.3, 1.2), B('tower', 0, -44, 0, 1.2), B('windmill', -30, -64, 0.4, 1.25),
    B('church', 0, -64, 0, 1.2), B('windmill', 30, -64, -0.4, 1.25), B('tower', -14, -82, 0, 1.25),
    B('tower', 14, -82, 0, 1.25),
  ] },
  { name: '城牆之夜', icon: '🏰', theme: 'night', time: 140, goal: 0.75, layout: [
    B('wall', -22, -30, 0, 1.2), B('wall', 22, -30, 0, 1.2),
    B('tower', -36, -32, 0, 1.2), B('tower', -6, -33, 0, 1.2), B('tower', 6, -33, 0, 1.2), B('tower', 36, -32, 0, 1.2),
    B('house', -24, -48, 0.3, 1.2), B('house', -8, -46, 0.1, 1.2), B('house', 8, -46, -0.1, 1.2), B('house', 24, -48, -0.3, 1.2),
    B('barn', -20, -66, 0.2, 1.25), B('church', 4, -66, 0, 1.25), B('windmill', 30, -70, -0.3, 1.3),
    B('tower', -6, -86, 0, 1.3),
  ] },
  { name: '魔王城堡', icon: '👑', theme: 'night', time: 150, goal: 0.8, boss: true, layout: [
    B('castle', 0, -70, 0, 1.3),
    B('wall', -18, -40, 0, 1.25), B('wall', 18, -40, 0, 1.25), B('tower', -32, -42, 0, 1.3), B('tower', 32, -42, 0, 1.3),
    B('tower', 0, -44, 0, 1.2), B('house', -26, -26, 0.4, 1.2), B('house', -12, -24, 0.1, 1.2),
    B('house', 12, -24, -0.1, 1.2), B('house', 26, -26, -0.4, 1.2), B('tower', -36, -78, 0, 1.4),
    B('tower', 36, -78, 0, 1.4), B('church', -30, -58, 0.4, 1.1), B('barn', 30, -58, -0.4, 1.1),
  ] },
];

export const THEMES = [
  { key: 'day', name: '陽光草原', icon: '☀️' },
  { key: 'dusk', name: '黃昏小鎮', icon: '🌇' },
  { key: 'night', name: '月光之夜', icon: '🌙' },
];

/* ---------------- 教學 ----------------
   依 SPELLS 的順序（念力、爆破、太陽、落雷、黑洞）一步一步教。 */
const DEFAULT_SPELLS = [
  { k: 'tk', icon: '🌀', hand: '🤏', name: '念力', tip: '🤏 捏住、拉起、丟出去' },
  { k: 'blast', icon: '💥', hand: '☝️', name: '爆破', tip: '☝️ 比一瞄準，✊ 握拳引爆' },
  { k: 'sun', icon: '☀️', hand: '🖐️', name: '太陽', tip: '🖐️ 手張開舉高，✊ 握拳丟出去' },
  { k: 'bolt', icon: '⚡', hand: '✌️', name: '落雷', tip: '✌️ 比 YA 召喚閃電' },
  { k: 'hole', icon: '🌌', hand: '🙌', name: '黑洞', tip: '🙌 兩手張開，放下就爆炸' },
];
export const TOUCH_GESTURE = ['pinch', 'point', 'open', 'ya', 'both'];
export const TUTORIAL_TEXT = [
  { cam: '捏住房子，拉起來，丟出去！', touch: '按住房子拖一拖，放開丟出去！' },
  { cam: '比一瞄準，再握拳！碰！', touch: '點一下放法陣，再點一下引爆！' },
  { cam: '手張開舉高，變出大太陽，再握拳丟出去！', touch: '按住變出大太陽，放開丟出去！' },
  { cam: '比 YA，閃電劈下來！', touch: '點房子，閃電劈下來！' },
  { cam: '兩手張開，黑洞吸光光，手放下爆炸！', touch: '按住變出黑洞，放開就爆炸！' },
];
export function spellList() {
  const s = M.spells?.SPELLS;
  if (Array.isArray(s) && s.length >= 5) return s.slice(0, 5).map((x, i) => ({ ...DEFAULT_SPELLS[i], ...x }));
  return DEFAULT_SPELLS;
}

/* ---------------- 狀態 ---------------- */
export const GAME = {
  running: false, paused: false, levelIndex: -1, time: 0, timeMax: 0, score: 0,
  goal: 0, ratio: 0, phase: 'title', // 'title' | 'intro' | 'play' | 'bonus' | 'end'
  mode: 'touch',                     // 'touch' | 'cam'（UI 設定）
  combo: 0, comboBonus: 0, maxCombo: 0, destroyed: 0,
  tutorial: null,                    // { step, steps, startRatio }
  result: null,
};

/* ---------------- 存檔 ---------------- */
const SAVE_KEY = 'smash_save_v1';
const CFG_KEYS = ['gestureHold', 'aimGain', 'difficulty', 'voice', 'sfx', 'quality'];
function freshSave() { return { v: 1, best: {}, unlocked: 0, cfg: {}, pin: '1234' }; }
export let SAVE = loadSave();
function loadSave() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { s = null; }
  if (!s || s.v !== 1) s = freshSave();
  s.best ||= {}; s.cfg ||= {}; s.pin ||= '1234'; s.unlocked = s.unlocked | 0;
  for (const k of CFG_KEYS) if (k in s.cfg) CFG[k] = s.cfg[k];
  return s;
}
export function save() {
  for (const k of CFG_KEYS) SAVE.cfg[k] = CFG[k];
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* 私密模式等 */ }
}
export function exportSave() { save(); return btoa(unescape(encodeURIComponent(JSON.stringify(SAVE)))); }
export function importSave(code) {
  const s = JSON.parse(decodeURIComponent(escape(atob(String(code).trim()))));
  if (!s || s.v !== 1 || typeof s.best !== 'object') throw new Error('bad save');
  localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  SAVE = loadSave();
  bus.emit('save:changed', SAVE);
}
export function resetSave() {
  const pin = SAVE.pin;
  SAVE = freshSave(); SAVE.pin = pin; save();
  bus.emit('save:changed', SAVE);
}
export function unlockAll() { SAVE.unlocked = LEVELS.length - 1; save(); bus.emit('save:changed', SAVE); }
export function isUnlocked(i) { return i <= SAVE.unlocked; }
export function totalStars() { let n = 0; for (const k in SAVE.best) n += SAVE.best[k].stars || 0; return n; }

/* ---------------- 關卡流程 ---------------- */
let lastTheme = null;
const INTRO = 1.8, BONUS = 3;
let phaseT = 0, goalReachedLeft = 0, lastDestroyedSay = 0, tutHold = 0;

function effLevel(L) {
  const d = clamp(+CFG.difficulty || 1, 0.5, 1.6);
  return { time: L.time ? Math.round(L.time / d) : 0, goal: clamp(L.goal * d, 0.3, 0.92) };
}

export function startLevel(i) {
  i = clamp(i | 0, 0, LEVELS.length - 1);
  const L = LEVELS[i], E = effLevel(L);
  if (L.theme !== lastTheme) { try { M.world.buildWorld?.(L.theme); } catch (e) { console.error(e); } lastTheme = L.theme; }
  try { M.buildings.makeVillage?.(L.layout); } catch (e) { console.error(e); }
  try { M.spells.reset?.(); } catch (e) { console.error(e); }
  Object.assign(GAME, {
    running: true, paused: false, levelIndex: i, time: E.time, timeMax: E.time, goal: E.goal,
    score: 0, ratio: 0, phase: 'intro', combo: 0, comboBonus: 0, maxCombo: 0, destroyed: 0, result: null,
    tutorial: L.tutorial ? { step: -1, steps: 5, startRatio: 0, casts: 0 } : null,
  });
  phaseT = 0; goalReachedLeft = 0; tutHold = 0;
  bus.emit('game:start', { level: i, name: L.name, theme: L.theme, time: E.time, goal: E.goal, tutorial: !!L.tutorial });
}

export function restart() { startLevel(Math.max(0, GAME.levelIndex)); }
export function nextLevel() { startLevel(Math.min(LEVELS.length - 1, GAME.levelIndex + 1)); }

export function showTitle() {
  Object.assign(GAME, { running: false, paused: false, phase: 'title', tutorial: null });
  // 首頁背景放一座小村莊當風景
  try {
    if (lastTheme !== 'day') { M.world.buildWorld?.('day'); lastTheme = 'day'; }
    M.buildings.makeVillage?.(LEVELS[1].layout);
  } catch (e) { console.error(e); }
  bus.emit('game:title', {});
}

export function quitToMenu() {
  Object.assign(GAME, { running: false, paused: false, phase: 'menu', tutorial: null });
  bus.emit('game:menu', {});
}

export function pause() {
  if (!GAME.running || GAME.paused || GAME.phase === 'end') return;
  GAME.paused = true; bus.emit('game:pause', {});
}
export function resume() {
  if (!GAME.paused) return;
  GAME.paused = false; bus.emit('game:resume', {});
}

function ratioNow() {
  let r = 0;
  try { r = +M.buildings.destructionRatio?.() || 0; } catch (e) { r = 0; }
  return clamp(r, 0, 1);
}

/* ---------- 教學步驟 ---------- */
function tutStep(n) {
  const T = GAME.tutorial; T.step = n; T.casts = 0; T.startRatio = ratioNow(); tutHold = 0;
  const sp = spellList()[n];
  if (GAME.mode === 'touch') { try { M.spells.touchSelect?.(sp.k); } catch (e) { /* */ } }
  if (n === 4) fillUlt();
  bus.emit('tutorial:step', { step: n, steps: T.steps, spell: sp, text: TUTORIAL_TEXT[n][GAME.mode === 'cam' ? 'cam' : 'touch'] });
}
function fillUlt() { const S = M.spells?.SPELL_STATE; if (S) S.ult = 1; }
bus.on('spell:cast', d => { const T = GAME.tutorial; if (T && T.step >= 0 && d?.k === spellList()[T.step]?.k) T.casts++; });
bus.on('spell:impact', d => { const T = GAME.tutorial; if (T && T.step >= 0 && d?.k === spellList()[T.step]?.k) T.casts++; });

function updateTutorial(dt, r) {
  const T = GAME.tutorial;
  if (T.step < 0) { tutStep(0); return; }
  if (T.step === 4) fillUlt();
  // 村莊拆得差不多了就重建，讓後面的招式有東西拆
  if (r > 0.85 && T.step < 4) { try { M.buildings.makeVillage?.(LEVELS[0].layout); } catch (e) { /* */ } T.startRatio = 0; return; }
  const gained = r - T.startRatio;
  const need = T.step === 4 ? 0.12 : 0.06;
  const cur = M.spells?.SPELL_STATE?.current;
  const right = !cur || cur === spellList()[T.step].k;
  if ((gained >= need && (T.casts > 0 || right)) || (T.casts >= 3 && gained > 0.01)) tutHold += dt; else tutHold = 0;
  if (tutHold > 0.6) {
    bus.emit('tutorial:done-step', { step: T.step });
    if (T.step < 4) tutStep(T.step + 1);
    else { T.step = 5; GAME.phase = 'bonus'; phaseT = 0; goalReachedLeft = 0; bus.emit('game:bonus', { tutorial: true }); }
  }
}

/* ---------- 每幀 ---------- */
export function update(dt) {
  if (!GAME.running || GAME.paused) return;
  phaseT += dt;
  const r = ratioNow(); GAME.ratio = r;
  if (GAME.phase === 'intro') {
    if (phaseT >= INTRO) { GAME.phase = 'play'; phaseT = 0; bus.emit('game:go', {}); }
    return;
  }
  if (GAME.phase === 'play') {
    if (GAME.tutorial) { updateTutorial(dt, r); return; }
    GAME.time = Math.max(0, GAME.time - dt);
    if (r >= GAME.goal) {
      goalReachedLeft = GAME.time; GAME.phase = 'bonus'; phaseT = 0;
      bus.emit('game:bonus', { ratio: r });
      if (r >= 0.98) finish(true);
    } else if (GAME.time <= 0) finish(false);
    return;
  }
  if (GAME.phase === 'bonus') {
    if (GAME.tutorial) fillUlt();
    if (phaseT >= BONUS || r >= 0.98) finish(true);
  }
}

function calcStars(win, r, left) {
  if (!win) return 0;
  if (GAME.tutorial) return r >= 0.6 ? 3 : r >= 0.35 ? 2 : 1;
  let s = 1;
  if (r >= GAME.goal + 0.15) s = 2;
  if (r >= 0.95 || (GAME.timeMax > 0 && left >= GAME.timeMax * 0.5)) s = 3;
  return s;
}

function finish(win) {
  if (GAME.phase === 'end') return;
  const r = GAME.ratio = ratioNow();
  const left = win ? goalReachedLeft : 0;
  const stars = calcStars(win, r, left);
  const score = Math.round(r * 1000 + left * 10 + GAME.comboBonus);
  GAME.score = score; GAME.phase = 'end'; GAME.running = false;
  const i = GAME.levelIndex, prev = SAVE.best[i] || { stars: 0, score: 0 };
  const newBest = score > prev.score;
  if (win) {
    SAVE.best[i] = { stars: Math.max(prev.stars, stars), score: Math.max(prev.score, score) };
    if (i + 1 < LEVELS.length) SAVE.unlocked = Math.max(SAVE.unlocked, i + 1);
    save();
  }
  GAME.result = { win, stars, ratio: r, score, timeLeft: left, maxCombo: GAME.maxCombo, destroyed: GAME.destroyed,
    newBest: win && newBest, level: i, hasNext: i + 1 < LEVELS.length };
  bus.emit('game:end', GAME.result);
}
export function _finish(win) { finish(win); } // 測試用

/* ---------- 連擊與倒塌計分 ---------- */
let comboT = 0, comboTimer = null;
function addCombo(n) {
  if (!GAME.running) return;
  GAME.combo = n; GAME.maxCombo = Math.max(GAME.maxCombo, n);
  if (n >= 2) GAME.comboBonus += n * 10;
}
let sawComboEvt = false;
bus.on('combo', d => { if (d?.self) return; sawComboEvt = true; const n = +(d?.n ?? d?.count ?? d?.combo ?? d) || 0; addCombo(n); });
bus.on('building:destroyed', () => {
  if (!GAME.running) return;
  GAME.destroyed++;
  GAME.comboBonus += 20;
  // 沒有人發 combo 事件時，自己用「3 秒內連續倒塌」算連擊
  if (!sawComboEvt) {
    const now = performance.now();
    const n = now - comboT < 3000 ? GAME.combo + 1 : 1; comboT = now;
    addCombo(n);
    if (n >= 2) bus.emit('combo', { n, self: true });
    clearTimeout(comboTimer); comboTimer = setTimeout(() => { GAME.combo = 0; }, 3000);
  }
});
