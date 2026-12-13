// audio.js — 語音提示＋WebAudio 合成音效（F 負責）。不載入任何音檔。
import { bus, CFG } from './core.js';

let ctx = null, master = null, sfxBus = null, noiseBuf = null, inited = false;

/* ---------- 語音 ---------- */
let zhVoice = null, lastSay = { text: '', t: 0 }, sayBusyUntil = 0;
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices();
    zhVoice = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh[-_](HK|Hant)/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null;
  } catch (e) { zhVoice = null; }
}
/** 說一句話。opts.force：打斷目前的話；opts.gap：同一句話的最短間隔（秒） */
export function say(text, opts = {}) {
  if (!CFG.voice || !text || typeof speechSynthesis === 'undefined') return;
  const now = performance.now() / 1000;
  if (text === lastSay.text && now - lastSay.t < (opts.gap ?? 3)) return;
  if (!opts.force && now < sayBusyUntil) return;     // 還在講上一句就略過（節流）
  try {
    const clean = String(text).replace(/[\u{1F000}-\u{1FFFF}☀-➿️‍]/gu, '').trim();
    if (!clean) return;
    if (opts.force) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'zh-TW'; if (zhVoice) u.voice = zhVoice;
    u.rate = opts.rate ?? 1.05; u.pitch = opts.pitch ?? 1.25; u.volume = 1;
    speechSynthesis.speak(u);
    lastSay = { text, t: now };
    sayBusyUntil = now + Math.min(4, 0.35 + clean.length * 0.2);
  } catch (e) { /* 某些瀏覽器不支援 */ }
}

/* ---------- AudioContext（第一次點擊後才建立） ---------- */
function ensureCtx() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.25;
    master = ctx.createGain(); master.gain.value = 0.8;
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1;
    sfxBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
  return ctx;
}
function ready() { return CFG.sfx && ctx && ctx.state === 'running'; }

/* ---------- 合成小積木 ---------- */
function env(g, t0, a, peak, dec, end = 0.0001) {
  g.gain.cancelScheduledValues(t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + a);
  g.gain.exponentialRampToValueAtTime(end, t0 + a + dec);
}
function tone({ type = 'sine', f0 = 440, f1 = null, t = 0, a = 0.005, dur = 0.2, vol = 0.3, dest = sfxBus, curve = 'exp' }) {
  const t0 = ctx.currentTime + t;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t0);
  if (f1 != null) {
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + a + dur);
    else o.frequency.linearRampToValueAtTime(f1, t0 + a + dur);
  }
  env(g, t0, a, vol, dur);
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + a + dur + 0.05);
  return o;
}
function noise({ t = 0, a = 0.003, dur = 0.3, vol = 0.3, type = 'bandpass', f0 = 1000, f1 = null, q = 1, dest = sfxBus }) {
  const t0 = ctx.currentTime + t;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0);
  if (f1 != null) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + a + dur);
  const g = ctx.createGain(); env(g, t0, a, vol, dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t0, Math.random() * 1.5); s.stop(t0 + a + dur + 0.05);
}

/* ---------- 音效 ---------- */
const SFX = {
  stone(n) { // 石頭喀啦
    const k = Math.min(4, 1 + (n / 6 | 0));
    for (let i = 0; i < k; i++) {
      const t = i * (0.025 + Math.random() * 0.04);
      noise({ t, dur: 0.07 + Math.random() * 0.06, vol: 0.22, f0: 900 + Math.random() * 1400, q: 3 });
      tone({ type: 'triangle', f0: 180 + Math.random() * 160, f1: 90, t, dur: 0.08, vol: 0.12 });
    }
  },
  wood(n) { // 木頭啪
    const k = Math.min(3, 1 + (n / 8 | 0));
    for (let i = 0; i < k; i++) {
      const t = i * 0.05;
      noise({ t, dur: 0.05, vol: 0.28, type: 'highpass', f0: 1500, q: 0.7 });
      tone({ type: 'triangle', f0: 340 + Math.random() * 120, f1: 160, t, dur: 0.1, vol: 0.18 });
    }
  },
  roof(n) { // 屋瓦：清脆一點的喀
    for (let i = 0; i < Math.min(3, 1 + (n / 6 | 0)); i++)
      noise({ t: i * 0.035, dur: 0.06, vol: 0.2, f0: 2200 + Math.random() * 1500, q: 4 });
  },
  glass() { // 玻璃叮
    for (let i = 0; i < 3; i++) tone({ f0: 2200 + Math.random() * 2400, t: i * 0.03, dur: 0.35, vol: 0.08 });
    noise({ dur: 0.12, vol: 0.12, type: 'highpass', f0: 5000 });
  },
  charge(k) { // 蓄力上升音
    const base = { blast: 160, boom: 160, sun: 120, bolt: 260, hole: 70 }[k] ?? 200;
    tone({ type: 'sawtooth', f0: base, f1: base * 4, a: 0.05, dur: 1.1, vol: 0.06, curve: 'exp' });
    tone({ type: 'sine', f0: base * 2, f1: base * 6, a: 0.05, dur: 1.1, vol: 0.08 });
  },
  cast(k) { // 施放：咻＋法術音色
    noise({ dur: 0.35, vol: 0.18, f0: 400, f1: 3000, q: 1.5 });
    if (k === 'bolt') { noise({ dur: 0.5, vol: 0.4, type: 'highpass', f0: 2500 }); tone({ type: 'square', f0: 90, f1: 40, dur: 0.4, vol: 0.12 }); }
    else if (k === 'tk' || k === 'telekinesis') tone({ f0: 500, f1: 900, dur: 0.25, vol: 0.1 });
    else if (k === 'hole') tone({ type: 'sawtooth', f0: 60, f1: 30, a: 0.1, dur: 1.2, vol: 0.12 });
    else tone({ type: 'triangle', f0: 600, f1: 300, dur: 0.25, vol: 0.1 });
  },
  impact(scale = 1) { // 大爆炸：低頻轟＋雜訊
    const s = Math.min(2, Math.max(0.5, scale));
    tone({ f0: 110, f1: 28, a: 0.005, dur: 0.9 * s, vol: 0.6 });
    tone({ type: 'triangle', f0: 70, f1: 25, dur: 1.2 * s, vol: 0.35 });
    noise({ dur: 0.25, vol: 0.5, type: 'highpass', f0: 1800 });
    noise({ dur: 1.4 * s, vol: 0.55, type: 'lowpass', f0: 1600, f1: 120, q: 0.5 });
  },
  collapse() { // 倒塌轟隆
    noise({ a: 0.08, dur: 1.8, vol: 0.45, type: 'lowpass', f0: 600, f1: 80, q: 0.8 });
    tone({ f0: 55, f1: 30, a: 0.1, dur: 1.6, vol: 0.35 });
    for (let i = 0; i < 5; i++) noise({ t: 0.15 + i * 0.18 + Math.random() * 0.1, dur: 0.1, vol: 0.12, f0: 700 + Math.random() * 900, q: 3 });
  },
  combo(n) { // 連擊琶音，越高越尖
    const root = 520 * Math.pow(2, Math.min(12, n) / 24);
    [1, 1.25, 1.5, 2].forEach((m, i) => tone({ type: 'square', f0: root * m, t: i * 0.06, dur: 0.12, vol: 0.06 }));
  },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f0: f, t: i * 0.13, dur: i === 5 ? 0.6 : 0.16, vol: 0.18 })); },
  lose() { [523, 466, 415, 349].forEach((f, i) => tone({ type: 'triangle', f0: f, t: i * 0.2, dur: 0.3, vol: 0.15 })); },
  star(i) { tone({ type: 'triangle', f0: 880 * Math.pow(1.26, i), dur: 0.25, vol: 0.16 }); tone({ f0: 1760 * Math.pow(1.26, i), t: 0.04, dur: 0.3, vol: 0.06 }); },
  click() { tone({ type: 'triangle', f0: 700, f1: 1000, dur: 0.06, vol: 0.12 }); },
  start() { [392, 523, 659].forEach((f, i) => tone({ type: 'triangle', f0: f, t: i * 0.1, dur: 0.14, vol: 0.14 })); },
};

/** 給 UI 用：play('click') / play('star', 2) … */
export function play(name, ...args) {
  if (!ready() || !SFX[name]) return;
  try { SFX[name](...args); } catch (e) { /* 忽略 */ }
}

/* ---------- 節流 ---------- */
const lastAt = {};
function throttle(key, sec) {
  const now = performance.now() / 1000;
  if (now - (lastAt[key] || 0) < sec) return false;
  lastAt[key] = now; return true;
}

/* ---------- 初始化 ---------- */
export function init() {
  if (inited) return; inited = true;
  const unlock = () => {
    ensureCtx();
    if (ctx && ctx.state === 'running') {
      removeEventListener('pointerdown', unlock, true); removeEventListener('keydown', unlock, true); removeEventListener('touchend', unlock, true);
    }
  };
  addEventListener('pointerdown', unlock, true);
  addEventListener('keydown', unlock, true);
  addEventListener('touchend', unlock, true);
  try { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); } catch (e) { /* */ }

  bus.on('chunk:break', d => {
    const m = d?.material || 'stone';
    if (!throttle('chunk:' + m, m === 'glass' ? 0.12 : 0.07)) return;
    play(SFX[m] ? m : 'stone', d?.count || 1);
  });
  bus.on('spell:charge', d => { if (throttle('charge:' + (d?.k || ''), 0.9)) play('charge', d?.k); });
  bus.on('spell:cast', d => { if (throttle('cast:' + (d?.k || ''), 0.12)) play('cast', d?.k); });
  bus.on('spell:impact', d => { if (throttle('impact', 0.1)) play('impact', d?.scale ?? 1); });
  bus.on('building:destroyed', () => { if (throttle('collapse', 0.35)) play('collapse'); });
  bus.on('combo', d => { const n = +(d?.n ?? d?.count ?? d?.combo ?? d) || 2; if (throttle('combo', 0.2)) play('combo', n); });
  bus.on('game:end', d => play(d?.win ? 'win' : 'lose'));
  bus.on('game:go', () => play('start'));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
  });
}
export function _ctx() { return ctx; }
