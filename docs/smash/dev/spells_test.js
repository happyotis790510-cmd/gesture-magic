// spells.js 自動測試：模擬 HAND 手勢序列，記錄 stub 呼叫，檢查流程
import { THREE, renderer, scene, camera, bus } from '../js/core.js';
import * as spells from '../js/spells.js';
import * as B from './stubs/buildings.js';
import { VFX } from './stubs/vfx.js';
import { HAND } from './stubs/input.js';
import { CALLS } from './stubs/log.js';

const W = innerWidth, H = innerHeight;
renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
camera.lookAt(0, 3, -50); camera.updateMatrixWorld();
scene.background = new THREE.Color(0x8fc8ff);

const events = [];
for (const e of ['spell:charge', 'spell:cast', 'spell:impact', 'shake', 'combo', 'spell:select'])
  bus.on(e, d => events.push({ e, k: d && (d.k ?? d.n ?? d.amount) }));

const DT = 1 / 30;
function step(dt = DT) { spells.update(dt); B.update(dt); VFX.update(dt); }
function run(sec, fn) { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) { fn && fn(i / n, i); step(); } }
function aimAt(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera); HAND.aim.x = (v.x + 1) / 2; HAND.aim.y = (1 - v.y) / 2; }
function idle(sec) { HAND.gesture = null; HAND.pinchAmt = 0; HAND.vel.x = HAND.vel.y = 0; HAND.push = 0; HAND.touchDown = false; run(sec); }

const lines = []; let fails = 0;
const S = spells.SPELL_STATE;
function seg(name, fn) {
  const c0 = CALLS.length, e0 = events.length;
  fn();
  const calls = CALLS.slice(c0), ev = events.slice(e0);
  return { name, calls, ev, has: n => calls.filter(c => c.name === n), evs: n => ev.filter(x => x.e === n) };
}
function check(label, ok, extra = '') { if (!ok) fails++; lines.push(`${ok ? 'OK ' : 'NG '} ${label}${extra ? '  ' + extra : ''}`); }
const short = arr => arr.slice(0, 2).map(c => c.name + ' ' + c.args).join(' | ');

// 0. API
check('exports', Array.isArray(spells.SPELLS) && spells.SPELLS.length === 5 && typeof spells.update === 'function' && typeof spells.reset === 'function' && typeof spells.touchSelect === 'function');

// 1. 念力
let r = seg('tk', () => {
  aimAt(0, 8, -45); HAND.gesture = 'pinch'; HAND.pinchAmt = 1;
  run(0.6, t => { HAND.aim.y -= 0.004; HAND.vel.y = -0.24; });
  HAND.vel.x = 0.4; HAND.vel.y = -1.6; step();
  HAND.gesture = 'open'; HAND.pinchAmt = 0; run(0.3);
  idle(2.5);
});
check('念力 grab', r.has('grab').length >= 1, short(r.has('grab')));
check('念力 moveTo 每幀', r.has('handle.moveTo').length > 10, `moveTo×${r.has('handle.moveTo').length} last=${r.has('handle.moveTo').slice(-1)[0]?.args}`);
check('念力 throw', r.has('handle.throw').length === 1, short(r.has('handle.throw')));
check('念力 落地撞擊 damageSphere', r.has('damageSphere').length === 1 && r.evs('spell:impact').length === 1, short(r.has('damageSphere')));

// 1b. 念力沒抓到 → sparks + 重試
B._setGrabFail(3);
r = seg('tk-miss', () => { aimAt(0, 8, -45); HAND.gesture = 'pinch'; HAND.pinchAmt = 1; run(1.0); HAND.gesture = null; HAND.pinchAmt = 0; run(0.2); idle(0.5); });
check('念力沒抓到噴 sparks 並重試', r.has('sparks').length >= 1 && r.has('grab').length >= 4 && (r.has('handle.drop').length + r.has('handle.throw').length) === 1, `grab×${r.has('grab').length} sparks×${r.has('sparks').length}`);

// 2. 爆破
r = seg('boom', () => { aimAt(12, 3, -38); HAND.gesture = 'point'; run(0.8); HAND.gesture = 'fist'; run(0.2); idle(1.5); });
check('爆破 runeCircle(red, up)', r.has('runeCircle').length === 1, short(r.has('runeCircle')));
check('爆破 explosion + damageSphere(9,18,fire)', r.has('explosion').length === 1 && r.has('damageSphere').some(c => /9 18 \{"fire":true\}/.test(c.args)), short(r.has('explosion')) + ' | ' + short(r.has('damageSphere')));
check('爆破 fire on points', r.has('fire').length >= 3, `fire×${r.has('fire').length}`);

// 2b. 爆破蓄力不足提早握拳 → 等到 0.3 自動炸、威力小
r = seg('boom-early', () => { aimAt(-12, 3, -40); HAND.gesture = 'point'; run(0.1); HAND.gesture = 'fist'; run(0.4); idle(1.5); });
const rad = parseFloat((r.has('damageSphere')[0]?.args || '').split(' ')[1]);
check('爆破提早握拳：小爆炸', r.has('explosion').length === 1 && rad < 4, `radius=${rad}`);

// 3. 太陽
r = seg('sun', () => { aimAt(0, 0, -45); HAND.gesture = 'open'; run(2.0); HAND.push = 1.2; step(); HAND.push = 0; run(1.2); idle(3.2); });
check('太陽 sun() 出現並長大', r.has('sun').length === 1, '');
check('太陽 丟出→explosion(2.5)', r.has('explosion').some(c => / 2.5$/.test(c.args)), short(r.has('explosion')));
check('太陽 damageSphere(14,26)', /14 26/.test(r.has('damageSphere')[0]?.args), short(r.has('damageSphere')));
check('太陽 大火 + shake 1', r.has('fire').length >= 8 && r.evs('shake').some(x => x.k === 1), `fire×${r.has('fire').length}`);
check('太陽 trail 拖尾', r.has('trail').length > 10, `trail×${r.has('trail').length}`);

// 3b. 太陽蓄力很小就放開 → 淡出取消
r = seg('sun-cancel', () => { HAND.gesture = 'open'; run(0.2); HAND.gesture = null; run(1); });
check('太陽小蓄力放開 → 取消', r.has('explosion').length === 0 && r.has('sun.dispose').length === 1);
idle(0.5);

// 3c. 往下甩也能丟
r = seg('sun-fling', () => { HAND.gesture = 'open'; run(1.0); HAND.vel.y = 2; step(); HAND.vel.y = 0; run(1.2); idle(3.2); });
check('太陽 往下甩丟出', r.has('explosion').length === 1);

// 4. 落雷
r = seg('bolt', () => { aimAt(-4, 2, -60); HAND.gesture = 'ya'; run(2.0); idle(0.8); });
check('落雷 天空藍法陣 facing down', /"facing":"down"/.test(r.has('runeCircle')[0]?.args), short(r.has('runeCircle')));
check('落雷 2 秒劈 3 次', r.has('lightning').length === 3 && r.has('groundArcs').length === 3, `lightning×${r.has('lightning').length} ` + short(r.has('lightning')));
check('落雷 damageSphere(5,14)', r.has('damageSphere').every(c => / 5 14 /.test(c.args)));

// 5. 黑洞（先確認能量）
lines.push(`   ult=${S.ult.toFixed(2)} combo=${S.combo}`);
r = seg('hole-empty', () => { spells.SPELL_STATE.ult = 0.5; HAND.gesture = 'both'; run(0.5); });
check('黑洞能量不足 → 提示', r.has('vortex').length === 0 && S.tip === '能量還沒滿', S.tip);
idle(0.3);
S.ult = 1;
r = seg('hole', () => { aimAt(0, 0, -45); HAND.gesture = 'both'; run(3.0); idle(1.0); });
check('黑洞 vortex + pullDebris 每幀', r.has('vortex').length === 1 && r.has('pullDebris').length > 60, `pull×${r.has('pullDebris').length}`);
check('黑洞 每 0.3 秒拔碎塊', r.has('damageSphere').filter(c => / 4 4 /.test(c.args)).length >= 9);
check('黑洞 塌縮 explosion(3) + damageSphere(16,30)', r.has('explosion').some(c => / 3$/.test(c.args)) && r.has('damageSphere').some(c => / 16 30 /.test(c.args)));
check('黑洞 ult 歸零', S.ult === 0 || S.ult < 0.5, `ult=${S.ult.toFixed(2)}`);
idle(2.2);

// 5b. 黑洞 4 秒自動塌縮
S.ult = 1;
r = seg('hole-timeout', () => { HAND.gesture = 'both'; run(4.6); });
check('黑洞 4 秒自動塌縮', r.has('vortex.dispose').length === 1);
idle(2.2);

// 6. 觸控模式
HAND.mode = 'touch';
spells.touchSelect('boom');
r = seg('t-boom', () => { aimAt(12, 3, -38); HAND.touchDown = true; run(0.1); HAND.touchDown = false; run(0.5); idle(1.3); });
check('觸控 爆破 點一下（自動等蓄力到 0.3 再炸）', r.has('explosion').length === 1);
spells.touchSelect('sun');
r = seg('t-sun', () => { HAND.touchDown = true; run(1.5); HAND.touchDown = false; run(1.3); idle(3.2); });
check('觸控 太陽 按住放開丟', r.has('sun').length === 1 && r.has('explosion').length === 1);
spells.touchSelect('bolt');
r = seg('t-bolt', () => { HAND.touchDown = true; run(1.5); HAND.touchDown = false; run(0.5); });
check('觸控 落雷 按住連劈', r.has('lightning').length === 2, `×${r.has('lightning').length}`);
spells.touchSelect('tk');
r = seg('t-tk', () => { aimAt(-4, 6, -60); HAND.touchDown = true; run(0.5, () => { HAND.aim.y -= 0.004; HAND.vel.x = 0.8; HAND.vel.y = -0.5; }); HAND.touchDown = false; run(2.5); });
check('觸控 念力 按下抓、拖曳、放開丟', r.has('grab').length >= 1 && r.has('handle.throw').length === 1 && r.has('handle.moveTo').length > 5, short(r.has('handle.throw')));
spells.touchSelect('hole'); S.ult = 0;
r = seg('t-hole-empty', () => { HAND.touchDown = true; run(0.3); HAND.touchDown = false; run(0.1); });
check('觸控 黑洞能量不足提示', S.tip === '能量還沒滿' && r.has('vortex').length === 0, S.tip);

// 事件
const evNames = new Set(events.map(x => x.e));
check('事件 spell:charge/cast/impact/shake/combo 都有', ['spell:charge', 'spell:cast', 'spell:impact', 'shake', 'combo'].every(e => evNames.has(e)));
const sleeves = CALLS.filter(c => c.name === 'setSleeveColor').map(c => c.args);
check('換招呼叫 setSleeveColor', sleeves.length >= 5, sleeves.slice(0, 6).join(','));

// reset 不 crash
spells.reset();
check('reset()', S.active === null && S.ult === 0);

// 容錯：注入全部回傳 null / 丟例外的假模組
const nul = new Proxy({}, { get: () => () => null });
const thrower = new Proxy({}, { get: () => () => { throw new Error('not ready'); } });
let crashed = false;
const origWarn = console.warn; let warns = 0; console.warn = () => { warns++; };
try {
  for (const mod of [nul, thrower, {}]) {
    spells._inject({ buildings: mod, VFX: mod, input: { HAND }, hand: mod });
    HAND.mode = 'cam'; spells.reset();
    for (const g of ['pinch', 'point', 'fist', 'open', 'ya', 'both']) { HAND.gesture = g; S.ult = 1; run(0.6); }
    idle(1);
    HAND.mode = 'touch'; for (const k of ['tk', 'boom', 'sun', 'bolt', 'hole']) { spells.touchSelect(k); HAND.touchDown = true; run(0.5); HAND.touchDown = false; run(0.3); }
  }
} catch (e) { crashed = e.message; }
console.warn = origWarn;
spells._inject(null); HAND.mode = 'cam'; spells.reset();
check('容錯：buildings/VFX 回傳 null 或丟例外不 crash', !crashed, crashed || `(吞掉 ${warns} 個 warn)`);

const summary = `${fails ? '❌' : '✅'} ${lines.length - fails - 1 /*ult line*/}/${lines.filter(l => !l.startsWith('   ')).length} 通過，失敗 ${fails}`;
window.__result = summary + '\n' + lines.join('\n');
document.getElementById('out').textContent = window.__result;
console.log(window.__result);

// 之後即時展示：太陽蓄力 + 落雷法陣，給截圖看
CALLS.length = 0;
let tt = 0, last = performance.now();
HAND.mode = 'cam';
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; tt += dt;
  const ph = tt % 6;
  HAND.gesture = ph < 3 ? 'open' : (ph < 3.2 ? null : 'point');
  aimAt(Math.sin(tt * .5) * 10, 0, -45);
  step(dt);
  document.getElementById('tip').textContent = S.tip;
  document.getElementById('hud').textContent = `current=${S.current} active=${S.active} phase=${S.phase} charge=${S.charge.toFixed(2)} ult=${S.ult.toFixed(2)}`;
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
