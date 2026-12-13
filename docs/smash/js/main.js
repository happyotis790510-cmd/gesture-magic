// main.js — 開機與主迴圈（主管維護）
import { THREE, renderer, scene, camera, CAM_HOME, bus, CFG, _updates, _setViewport, TEST, DPR } from './core.js';
import * as world from './world.js';
import * as buildings from './buildings.js';
import { VFX } from './vfx.js';
import * as input from './input.js';
import * as hand from './hand.js';
import * as spells from './spells.js';
import * as game from './game.js';
import * as ui from './ui.js';
import * as audio from './audio.js';

function resize() {
  const w = innerWidth, h = innerHeight;
  _setViewport(w, h);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 75 : 60;
  camera.updateProjectionMatrix();
  world.resize?.(w, h);
  bus.emit('resize', { w, h });
}
addEventListener('resize', resize);

// 鏡頭震動
let shake = 0;
bus.on('shake', d => { shake = Math.min(1.2, shake + (d?.amount ?? 0.3)); });
const _look = new THREE.Vector3();

let last = performance.now(), t = 0, raf = 0;
function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  step(dt);
}
export function step(dt) {
  t += dt;
  input.update(dt);
  const playing = game.GAME.running && !game.GAME.paused;
  if (playing) {
    spells.update(dt);
    game.update(dt);
    for (const u of _updates) u.fn(dt, t);
  }
  buildings.update(dt);
  VFX.update(dt);
  hand.updateHandRig(dt);
  // 鏡頭：輕微晃動＋震動；準心讓視線跟著稍微轉
  shake = Math.max(0, shake - dt * 2.5);
  const a = input.HAND.aim;
  camera.position.set(
    CAM_HOME.x + Math.sin(t * 0.5) * 0.12 + (Math.random() - 0.5) * shake * 0.8,
    CAM_HOME.y + Math.sin(t * 0.8) * 0.06 + (Math.random() - 0.5) * shake * 0.8,
    CAM_HOME.z);
  _look.set((a.x - 0.5) * 10, 1.5 - (a.y - 0.5) * 6, -50);
  camera.lookAt(_look);
  world.updateWorld(dt, t);
  world.render(dt);
}

function boot() {
  resize();
  world.buildWorld('day');
  hand.createHandRig();
  input.attachTouch(document.getElementById('gl'));
  audio.init?.();
  ui.init?.();
  game.showTitle();
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

try { boot(); }
catch (e) {
  console.error(e);
  const el = document.getElementById('bootErr');
  el.style.display = 'flex';
  el.textContent = '遊戲載入失敗：' + e.message;
}

// 測試掛勾
if (TEST) {
  window.__smash = { THREE, scene, camera, bus, CFG, world, buildings, VFX, input, hand, spells, game, ui, step,
    stop() { cancelAnimationFrame(raf); },
    run(n = 30, dt = 1 / 30) { for (let i = 0; i < n; i++) step(dt); } };
}
