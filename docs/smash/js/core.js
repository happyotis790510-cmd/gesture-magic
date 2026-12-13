// core.js — 共用核心（主管維護）。所有模組從這裡拿 THREE、場景、鏡頭、事件匯流排。
import * as THREE from 'three';
export { THREE };

export const TEST = new URLSearchParams(location.search).has('test');

export const CFG = {
  gestureHold: 0.15,   // 手勢要停多久才算（秒）
  aimGain: 1.5,        // 手移動 → 準心的放大倍率
  difficulty: 1,       // 時間與目標的倍率
  voice: true,
  sfx: true,
  quality: 'auto',     // 'low' | 'high' | 'auto'
};

export const canvas = document.getElementById('gl');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
export const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1200);
export const CAM_HOME = new THREE.Vector3(0, 7, 5);
camera.position.copy(CAM_HOME);
camera.lookAt(0, 3, -50);
scene.add(camera);

export let VW = innerWidth, VH = innerHeight;
export function viewport() { return { w: VW, h: VH }; }
export function _setViewport(w, h) { VW = w; VH = h; }

// 事件匯流排
const handlers = new Map();
export const bus = {
  on(e, fn) { if (!handlers.has(e)) handlers.set(e, new Set()); handlers.get(e).add(fn); return fn; },
  off(e, fn) { handlers.get(e)?.delete(fn); },
  emit(e, d) { const s = handlers.get(e); if (s) for (const fn of [...s]) { try { fn(d); } catch (err) { console.error(`[bus ${e}]`, err); } } },
};

// 每幀更新註冊
export const _updates = [];
export function onUpdate(fn, order = 0) { _updates.push({ fn, order }); _updates.sort((a, b) => a.order - b.order); return fn; }
export function offUpdate(fn) { const i = _updates.findIndex(u => u.fn === fn); if (i >= 0) _updates.splice(i, 1); }

// 小工具
export const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pick = a => a[Math.random() * a.length | 0];

// 由螢幕正規化座標（0..1）建立射線
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
export function rayFromScreen(x, y) {
  _ndc.set(x * 2 - 1, -(y * 2 - 1));
  _ray.setFromCamera(_ndc, camera);
  return { origin: _ray.ray.origin.clone(), dir: _ray.ray.direction.clone() };
}
