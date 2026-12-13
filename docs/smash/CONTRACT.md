# 魔法拆房大師 — 團隊介面規格（所有人必讀）

一個 3D 第一人稱網頁遊戲：玩家對鏡頭比手勢，用魔法把奇幻村莊的建築拆掉。
參考：網頁遊戲 "Small Magic"（patch.gg）的玩法類型與特效種類。**不可抄它的模型/貼圖/UI，不可做任何動漫角色招式**（例如五條悟、鳴人），全部原創。

## 技術
- 純前端，GitHub Pages 靜態網站，資料夾 `docs/smash/`。
- ES modules，無打包工具。`import * as THREE from 'three'`、後製用 `three/addons/...`（importmap 指到 jsdelivr three@0.170.0）。
- 手機（橫拿、前鏡頭）優先，也要能在電腦用。效能：DPR 上限 1.5、碎片用 InstancedMesh、不要每幀 new 物件、不要每幀 shadowBlur。
- 給 6 歲小孩玩：字少、大圖示、語音提示（speechSynthesis zh-TW）。介面文字一律繁體中文。

## 座標與場景約定
- 單位：公尺。+Y 向上。玩家（鏡頭）在 `(0, 6, 18)`，看向 -Z（村莊方向），`core.CAM_HOME`。
- 村莊範圍：x ∈ [-45, 45]、z ∈ [-95, -15]，這個範圍內地面高度 **= 0（平地）**。範圍外才有山丘，`world.groundHeight(x,z)` 提供。
- 美術方向（跟參考影片同一類）：明亮飽和的手繪感奇幻草原、柔和天空漸層與大朵雲、暖色陽光、淡淡霧氣/空氣感、Bloom 發光、卡通明暗（MeshToonMaterial 柔和三階），**不要粗黑描邊**。夜晚/黃昏關卡用藍紫/橘紅調。
- 建築造型：石塔（帶垛口）、風車（扇葉會轉）、木屋（斜屋頂）、穀倉、石牆、小教堂、城堡（最後關）。

## 檔案與負責人（只能改自己的檔案）
| 檔案 | 負責 |
|---|---|
| `index.html`、`js/core.js`、`js/main.js` | 主管（整合） |
| `js/world.js` | A 場景美術 |
| `js/buildings.js` | B 建築與破壞 |
| `js/vfx.js` | C 法術特效 |
| `js/input.js`、`js/hand.js` | D 手勢與 3D 手 |
| `js/spells.js` | E 法術邏輯 |
| `js/game.js`、`js/ui.js`、`js/audio.js` | F 關卡/介面/音效 |

自己模組的預覽頁可放 `dev/<名稱>.html`。**不要 git commit / push**，主管會整合。

## core.js（已寫好，大家 import）
```js
import { THREE, renderer, scene, camera, CAM_HOME, bus, CFG, onUpdate, rnd, clamp, lerp, pick, TEST, VW, VH, viewport } from './core.js';
```
- `bus.on(evt, fn)` / `bus.off(evt, fn)` / `bus.emit(evt, data)`：事件匯流排。
- `onUpdate(fn, order=0)`：註冊每幀更新 `fn(dt, t)`，order 小的先跑。遊戲暫停時不會呼叫。
- `viewport()` 回傳 `{w,h}` 目前 CSS 像素尺寸。
- `CFG`：可由家長面板調整的設定物件（`gestureHold`、`aimGain`、`difficulty`、`voice`、`sfx`、`quality`）。
- `camera` 已加入 `scene`；可以把東西掛在 camera 底下（例如手臂）。

## 各模組必須提供的 API

### A — world.js
```js
export function buildWorld(theme)      // theme: 'day'|'dusk'|'night'；可重複呼叫切換（要清掉舊的）
export function groundHeight(x, z)     // 村莊範圍回傳 0
export function render(dt)             // 負責 renderer 輸出（含 EffectComposer + UnrealBloomPass）。main.js 每幀呼叫
export function resize(w, h)
export function updateWorld(dt, t)     // 雲、草、水、風車以外的環境動畫
```
場景要有：天空、太陽/月亮、遠山、樹（會隨風擺）、草地顏色變化、小花、霧、可選的小河或池塘。光源：HemisphereLight + DirectionalLight（可開一個便宜的陰影，只有建築投影，品質低時關掉）。

### B — buildings.js
```js
export function makeVillage(layout)          // layout: [{type, x, z, rot, scale}]；清掉舊村莊再建新的
export function damageSphere(center, radius, force, opts={})
   // 球形範圍破壞：範圍內碎塊脫落變成飛散碎片（往外＋往上的衝量 force），
   // 失去支撐的上方碎塊要掉下來（崩塌）。opts.fire=true → 回傳的位置讓 C 放火。
   // 回傳 { broken: 數量, points: [Vector3...]（最多 8 個代表點） }
export function raycast(origin, dir)          // 打到建築或地面：{ point, normal, hitBuilding:bool, buildingId|null }
export function grab(origin, dir, radius=2.5) // 念力：把射線打到的那一截碎塊抓起來（變成一群受控碎片），回傳 handle 或 null
   // handle: { center:Vector3, count, moveTo(targetPos, dt), throw(velocity:Vector3), drop() }
export function pullDebris(center, strength, dt, radius=25) // 黑洞：把飛散中的碎片吸向 center（也可把附近完整建築碎塊拔起來）
export function getBuildings()               // [{ id, type, center:Vector3, radius, health:0..1, destroyed:bool }]
export function destructionRatio()           // 0..1，整個村莊被破壞的比例（依碎塊數）
export function update(dt)                   // 碎片物理：重力、地面彈跳/摩擦、旋轉、休息後沉入地面淡出
```
- 建築由碎塊組成（石塊、木板、屋瓦、窗），每棟 ≤ 160 塊。全部碎塊用少量 InstancedMesh（依材質），不要每塊一個 Mesh。
- 碎片之間不用互相碰撞，只碰地面。崩塌要好看：上面整截掉下來、斜倒、落地碎成小塊、揚起塵土（emit `chunk:break`，由 C 接）。
- 風車扇葉要轉；風車被打到扇葉要飛走。
- 事件：`bus.emit('chunk:break', {pos, material:'stone'|'wood'|'roof'|'glass', count})`、`bus.emit('building:destroyed', {id, type, center})`（health < 0.25 視為倒塌）。

### C — vfx.js
```js
export const VFX = {
  explosion(pos, scale=1),          // 大火球爆炸：閃光、火球膨脹、黑煙、火星、衝擊波環、碎石
  fire(pos, duration=6, scale=1),   // 持續燃燒的火焰＋煙（建築著火）
  smoke(pos, scale=1), dust(pos, scale=1), sparks(pos, color, n=20),
  shockwave(pos, radius),
  runeCircle(opts) -> handle,       // opts: {color, radius, facing:'up'|'down'|'camera'}；handle: {setPos(v), setRadius(r), setCharge(0..1), setVisible(b), pulse(), dispose()}
                                    // 地面紅色法陣（爆破）、天空藍色法陣（落雷，facing:'down'）、手前方法陣（facing:'camera'）
  sun() -> handle,                  // 巨大太陽火球：{setPos(v), setScale(s), setCharge(0..1), dispose()}；表面翻騰、日冕光暈、熱浪
  lightning(from, to, color),       // 一道主雷＋分岔，閃一下
  groundArcs(pos, radius, duration),// 地面亂竄的電弧
  vortex(pos) -> handle,            // 紫黑色引力黑洞：{setPos, setStrength(0..1), dispose()}；吸入的光帶、扭曲旋轉
  trail(pos, color, size),          // 投射物拖尾粒子
  update(dt)
};
```
- 一個共用 GPU 粒子池（Points + ShaderMaterial，additive）＋少量網格特效。要接 bus：`chunk:break` → 塵土/碎屑。
- 特效要「爽」：大爆炸要有短暫白閃、慢慢散開的煙柱、火光讓周圍變亮（可用 1～2 盞 PointLight 池）。

### D — input.js、hand.js
```js
// input.js
export const HAND = {
  mode: 'touch'|'cam',
  present: false,          // 鏡頭看到手
  gesture: null,           // 穩定後的手勢：'open'|'fist'|'point'|'pinch'|'ya'|'both'|null（both = 兩手都張開）
  raw: null,               // 這一幀的手勢
  aim: {x:.5, y:.5},       // 準心，螢幕正規化 0..1（已平滑、已放大靈敏度 CFG.aimGain）
  vel: {x:0, y:0},         // aim 每秒移動量（用來判斷「甩/丟」）
  push: 0,                 // 手往鏡頭推的速度（手掌變大），>0 是往前推
  pinchAmt: 0,             // 0..1，捏合程度
  landmarks: null,         // 主手 21 點（MediaPipe 正規化座標，已鏡像）或 null
  touchDown: false         // 觸控模式按著
};
export async function initCamera(onProgress)  // 開前鏡頭＋MediaPipe HandLandmarker（numHands:2，GPU 失敗改 CPU）
export function stopCamera()
export function update(dt)                     // 每幀更新 HAND
export function setTouchGesture(g)             // 觸控模式用 UI 按鈕切換目前手勢
export function attachTouch(canvas)            // 觸控模式：pointer 位置→aim，按下=touchDown
export function drawPreview(canvasEl)          // 左下角小鏡頭畫面畫骨架
// hand.js
export function createHandRig()                // 第一人稱 3D 手臂（袖子＋手掌＋五指，卡通膚色），掛在 camera 下
export function updateHandRig(dt)              // 跟著 HAND.landmarks 做出一樣的手勢與位置；觸控模式則指向 aim
```
- 手勢辨識要穩：同一手勢持續 `CFG.gestureHold` 秒才算數；pinch = 拇指尖與食指尖距離 < 手掌寬的 0.35。
- 3D 手是這遊戲的靈魂：真人手往哪、手指怎麼彎，畫面裡的手就怎麼動（用 landmarks 算每節指骨方向）。

### E — spells.js
```js
export const SPELLS = [ {k, icon, hand, name} ... ]  // 給 UI 顯示
export const SPELL_STATE = { current:null, charge:0, cooldowns:{}, combo:0 }
export function update(dt)   // 讀 HAND，呼叫 VFX 與 buildings
export function reset()
```
五招（手勢 → 效果，跟參考影片同類）：
1. 🤏 **念力**（pinch）：捏住對準的建築上半截 → `grab()` 拔起來，手移動它跟著移動；放開手指時依 `HAND.vel` 丟出去（撞地/撞建築造成 `damageSphere`）。
2. ☝️→✊ **爆破法陣**：比一 → 地面紅色法陣跟著準心落在建築上、慢慢蓄力；握拳 → 巨大爆炸 `VFX.explosion`＋`damageSphere(半徑 9)`＋著火。
3. 🖐️→（甩/握拳）**太陽火球**：手掌張開舉著 → 準心上方天空長出太陽、越來越大（2 秒滿）；往前推/往下甩/握拳 → 太陽飛向準心落點，超大爆炸（半徑 14）＋大火。
4. ✌️ **落雷**：比 YA → 準心正上方天空出現藍色法陣，每 0.7 秒劈一道雷（半徑 5 破壞＋地面電弧）。
5. 🙌 **引力黑洞**（大絕，要能量滿）：兩手張開 → 準心處出現紫色黑洞，吸碎片、拔起附近碎塊；手放下 → 向內塌縮後爆開（半徑 16）。
- 觸控模式：UI 選招後，點/拖/按住來施放（念力=拖曳、爆破=點一下放法陣再點一下引爆、太陽=按住蓄力放開丟、落雷=點、黑洞=按住）。
- 射線：用 `camera` 從 `HAND.aim` 打 `buildings.raycast`。
- 事件：`spell:charge {k}`、`spell:cast {k, pos}`、`spell:impact {k, pos, scale}`、`bus.emit('shake', {amount:0..1})`。
- 能量（大絕）：每破壞碎塊加一點，`SPELL_STATE.ult` 0..1。

### F — game.js、ui.js、audio.js
```js
// game.js
export const LEVELS = [ {name, theme, time, goal, layout:[...] } ... ]  // 至少 9 關（3 主題 × 3），第 1 關是教學
export function startLevel(i)
export function update(dt)       // 計時、勝負（destructionRatio ≥ goal 過關；時間到未達成失敗）、星星（依剩餘時間/破壞率）
export function showTitle()
export const GAME = { running, levelIndex, time, score, paused }
// ui.js：所有 DOM 介面（首頁、選關、HUD、教學提示、結果、暫停、家長面板 PIN 預設 1234）
// audio.js：WebAudio 合成音效，聽 bus 事件（chunk:break、spell:*、building:destroyed）
```
- 首頁兩個大按鈕：「📷 用手勢玩」「👆 用手指玩」。
- HUD：左上法術列（圖示＋手勢＋冷卻）、上方破壞率進度條與目標線、倒數時間、右上暫停、左下鏡頭小窗（`#cam`）。
- 教學關一步一步教五招（語音＋大圖示），用很容易拆的小屋。
- 存檔 localStorage（`smash_save_v1`）＋家長面板可產生/讀入存檔碼。
- 破壞爽度：連續破壞顯示「連擊 x5」、整棟倒塌顯示「倒啦！」。
- `bus.emit('game:start', {level})`、`bus.emit('game:end', {win, stars})`。

## 主迴圈（main.js，主管寫）
```
boot → world.buildWorld('day') → ui 顯示首頁
每幀：input.update → spells.update → game.update → onUpdate 註冊的函式 → buildings.update → VFX.update → hand.updateHandRig → world.updateWorld → world.render
```

## 測試
- `python3 /home/claude/tests/smash_harness.py <頁面相對路徑> <輸出名>`：用本機的 three 在無頭 Chrome 開頁面、等 3 秒、截圖到 `/home/claude/tests/out/<輸出名>.jpg`，並印出 console 錯誤。例：`python3 /home/claude/tests/smash_harness.py dev/buildings.html b1`。
- 頁面網址加 `?test` 時 `core.TEST=true`。
- 測試環境沒有鏡頭、沒有外網（Google 字型、MediaPipe 載不到是正常的）。

## 參考畫面（原作影片停格）
`/home/claude/tests/ref/` 底下：
- `ref_key4.jpg`：四個關鍵畫面 —（左上）念力把石塔整截拔起、塔身裂開冒白光碎屑；（右上）握拳引爆，滿畫面橘紅火焰、飛石、地面著火；（左下）手掌舉高，天上一顆巨大翻騰的橘黃太陽；（右下）黃昏藍紫色調，藍色天空法陣＋粗大藍白閃電劈在房子上。
- `ref_main.jpg`：整支影片 16 格（石塔被拆、紅色地面法陣、爆炸、太陽丟進村莊後整片火海、風車與木造房子、藍色法陣落雷、地面電弧）。
- `ref_vortex.jpg`：吸力球把碎片捲起來（我們做原創紫黑色黑洞，不要藍色、不要模仿那個動漫招式）。
- `ref_circle.jpg`：手掌前方巨大金色符文圓陣。
觀察到的細節：
- 畫面上方中間偏左有一行小小的操作提示（例如「捏住、拉起、丟出去」「握緊拳頭」「看準落點，再丟」「舉高瞄準，再丟」）→ 我們用中文大字＋圖示。
- 第一人稱手臂從畫面右下伸出，袖子顏色跟著目前招式變（念力紫、太陽黃、落雷藍紫、爆破紅）。
- 左上一排五個圓形法術圖示，目前的發亮。
- 美術：柔和卡通渲染、飽和的綠草地、厚實的大朵積雲、遠景霧化帶藍、樹是圓團狀樹冠（不是三角錐）、建築是石磚塔與木構房子、草地上有小花。

## 補充
- core.js 另有 `rayFromScreen(x, y)` → `{origin, dir}`（x,y 是 0..1 螢幕座標）。
