/* 偷蛋小英雄 3D — fx.js（R5：20 種光影特效；R9：＋7 種自然元素神話）
   ─────────────────────────────────────────────────────────────
   SE.fx.attach(obj3D, id, {mode:'trail'|'aura', scale, far})
       → {id, update(dt,t,info), setFx(id), setActive(bool), dispose()}
       trail：主角跑步拖尾（id=0 為預設淡淡速度光影）。info={speed(m/s), dirX, dirZ, belt(m/s 跑步機), face, cam}
       aura ：寵物身上常駐小光環（大小依模型高度自動縮放）。info={cam}（可省略）
   SE.fx.burst(scene, pos, id)      孵出瞬間的大爆發（自己播完自己清掉）
   SE.fx.preview(canvas, id, {pet}) 收藏頁即時預覽（主角原地跑＋拖尾；給 pet=寵物id 改成寵物 aura）
       → {setFx(id), render(t), start(), stop(), dispose()}；canvas 離開 DOM 自動停。
       多張預覽共用「一個」離屏 renderer、一個 rAF 迴圈、同一隻主角模型。
   SE.fx.thumb(id, px)              靜態縮圖（2D canvas 複本，有快取）
   SE.fx.info(id)                   {n, t, tn, tc, d}（名稱、等級、等級名、等級色、一句話介紹）
   技術：所有粒子共用一張程式畫的貼圖圖集（R=明暗、G=白色高光、B=深咖啡描邊），一個場景只有 1 個 Points（1 draw call），
         混合模式為「預乘 over」：同一批粒子可同時有一般貼紙（不透明）與加法發光（alpha=0）。
         緞帶拖尾＝動態三角帶（面向鏡頭）、光柱/光環/魔法陣/翅膀＝少量平面。省電模式（S.adm.q==='save'）粒子減半、拿掉次要網格。 */
(function(){
'use strict';
const SE=window.SE,T=THREE,TAU=Math.PI*2,PI=Math.PI;
const rnd=(a,b)=>a+Math.random()*(b-a);
const R2=v=>Array.isArray(v)?rnd(v[0],v[1]):v;
const pick=a=>Array.isArray(a)?a[(Math.random()*a.length)|0]:a;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const isSave=()=>!!(SE.S&&SE.S.adm&&SE.S.adm.q==='save');
const OUTC=[74/255,42/255,18/255];

/* =====================================================================
   1) 貼圖圖集（程式畫）：8×4 格，每格 128px
   ===================================================================== */
const CELL=128,GX=8,GY=8;   // R9：圖集擴到 8×8（1024×1024，保持 2 的次方）
const CI={glow:0,spark:1,star:2,heart:3,bubble:4,petal:5,candy:6,note:7,note2:8,snow:9,shard:10,bolt:11,flame:12,feather:13,smoke:14,gem:15,ember:16,ghost:17,swirl:18,ring:19,dust:20,lolly:21,cross:22,hbub:23,coin:24,streak:25,leaf:26,moon:27,bulb:28,gift:29,bell:30,confetti:31,drop:32,rock:33,flower:34,chunk:35,gear:36,fist:37,eye:38,wisp:39,cloud:40};
function starP(g,R,r,n,rot){g.beginPath();for(let i=0;i<n*2;i++){const a=(rot==null?-PI/2:rot)+i*PI/n,q=i%2?r:R;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath()}
function heartP(g,s){g.beginPath();g.moveTo(0,s*.62);g.bezierCurveTo(-s*1.25,-s*.05,-s*.62,-s*1.0,0,-s*.42);g.bezierCurveTo(s*.62,-s*1.0,s*1.25,-s*.05,0,s*.62);g.closePath()}
function lg(g,x0,y0,x1,y1,st){const q=g.createLinearGradient(x0,y0,x1,y1);st.forEach(s=>q.addColorStop(s[0],s[1]));return q}
function rg(g,x,y,r0,r1,st){const q=g.createRadialGradient(x,y,r0,x,y,r1);st.forEach(s=>q.addColorStop(s[0],s[1]));return q}
const SHADE=g=>lg(g,-30,-50,30,55,[[0,'#ffffff'],[.55,'#f2f2f2'],[1,'#b9b9b9']]);
const A=a=>'rgba(255,255,255,'+a+')';
function cyc(g){g.fillStyle=SHADE(g);g.fill()}
function petalP(g){g.beginPath();g.moveTo(0,48);g.bezierCurveTo(-40,22,-40,-30,-12,-46);g.lineTo(0,-34);g.lineTo(12,-46);g.bezierCurveTo(40,-30,40,22,0,48);g.closePath()}
function boltP(g){g.beginPath();g.moveTo(12,-56);g.lineTo(-24,4);g.lineTo(-2,6);g.lineTo(-14,56);g.lineTo(26,-10);g.lineTo(4,-10);g.lineTo(16,-56);g.closePath()}
function flameP(g,s){g.beginPath();g.moveTo(0,-56*s);g.bezierCurveTo(14*s,-28*s,40*s,-6*s,38*s,20*s);g.bezierCurveTo(36*s,44*s,16*s,56*s,0,56*s);g.bezierCurveTo(-16*s,56*s,-36*s,44*s,-38*s,20*s);g.bezierCurveTo(-40*s,-2*s,-18*s,-16*s,-8*s,-34*s);g.bezierCurveTo(-4*s,-22*s,4*s,-30*s,0,-56*s);g.closePath()}
function featherP(g){g.beginPath();g.moveTo(4,-56);g.bezierCurveTo(30,-36,26,20,-2,52);g.bezierCurveTo(-26,22,-24,-30,4,-56);g.closePath()}
function ghostP(g){g.beginPath();g.moveTo(-36,40);g.lineTo(-36,-6);g.bezierCurveTo(-36,-58,36,-58,36,-6);g.lineTo(36,40);g.quadraticCurveTo(30,52,22,40);g.quadraticCurveTo(14,52,6,40);g.quadraticCurveTo(0,30,-6,40);g.quadraticCurveTo(-14,52,-22,40);g.quadraticCurveTo(-30,52,-36,40);g.closePath()}
function noteP(g){g.beginPath();g.ellipse(-12,30,20,15,-.45,0,TAU);g.rect(2,-46,10,76);g.moveTo(12,-46);g.bezierCurveTo(30,-36,40,-22,30,0);g.bezierCurveTo(30,-16,22,-24,12,-26);g.closePath()}
function note2P(g){g.beginPath();g.ellipse(-26,34,16,12,-.45,0,TAU);g.ellipse(22,24,16,12,-.45,0,TAU);g.rect(-16,-36,8,70);g.rect(32,-46,8,70);g.moveTo(-16,-36);g.lineTo(40,-46);g.lineTo(40,-30);g.lineTo(-16,-20);g.closePath()}
function candyP(g){g.beginPath();g.ellipse(0,0,30,22,0,0,TAU);g.moveTo(-26,0);g.lineTo(-56,-22);g.quadraticCurveTo(-48,0,-56,22);g.closePath();g.moveTo(26,0);g.lineTo(56,-22);g.quadraticCurveTo(48,0,56,22);g.closePath()}
function gemP(g){g.beginPath();g.moveTo(-30,-26);g.lineTo(30,-26);g.lineTo(48,-6);g.lineTo(0,50);g.lineTo(-48,-6);g.closePath()}
function shardP(g){g.beginPath();g.moveTo(0,-58);g.lineTo(18,-6);g.lineTo(0,58);g.lineTo(-18,-6);g.closePath()}
function crossP(g,R){g.beginPath();g.moveTo(0,-R);g.quadraticCurveTo(R*.12,-R*.12,R,0);g.quadraticCurveTo(R*.12,R*.12,0,R);g.quadraticCurveTo(-R*.12,R*.12,-R,0);g.quadraticCurveTo(-R*.12,-R*.12,0,-R);g.closePath()}
function leafP(g){g.beginPath();g.moveTo(-44,30);g.bezierCurveTo(-30,-30,20,-44,46,-40);g.bezierCurveTo(40,-6,10,40,-44,30);g.closePath()}
function moonP(g){g.beginPath();g.arc(0,0,44,0,TAU);g.arc(18,-12,36,0,TAU,true)}
// R7 聖誕：燈泡（圓胖水滴＋燈座）、禮物盒、鈴鐺、彩帶捲
function bulbP(g){g.beginPath();g.moveTo(0,52);g.bezierCurveTo(-30,48,-36,6,-20,-18);g.lineTo(-14,-28);g.lineTo(14,-28);g.lineTo(20,-18);g.bezierCurveTo(36,6,30,48,0,52);g.closePath()}
function giftP(g){g.beginPath();g.rect(-40,-18,80,64);g.rect(-46,-34,92,20)}
function bellP(g){g.beginPath();g.moveTo(0,-44);g.bezierCurveTo(26,-44,28,-16,30,8);g.bezierCurveTo(32,24,44,30,46,38);g.lineTo(-46,38);g.bezierCurveTo(-44,30,-32,24,-30,8);g.bezierCurveTo(-28,-16,-26,-44,0,-44);g.closePath()}
function confP(g){g.beginPath();g.moveTo(-50,10);g.bezierCurveTo(-34,-28,-14,-28,-2,4);g.bezierCurveTo(10,36,30,36,50,-4);g.lineTo(50,12);g.bezierCurveTo(30,52,6,52,-8,16);g.bezierCurveTo(-18,-8,-30,-8,-40,24);g.closePath()}
// R9 自然元素：水滴、岩塊、花朵、冰塊
function dropP(g){g.beginPath();g.moveTo(0,-54);g.bezierCurveTo(12,-26,38,-4,38,20);g.bezierCurveTo(38,42,20,54,0,54);g.bezierCurveTo(-20,54,-38,42,-38,20);g.bezierCurveTo(-38,-4,-12,-26,0,-54);g.closePath()}
function rockP(g){g.beginPath();[[-46,14],[-34,-26],[-6,-46],[30,-34],[48,4],[34,38],[-8,46],[-36,38]].forEach(([x,y])=>g.lineTo(x,y));g.closePath()}
function flowerP(g){g.beginPath();for(let i=0;i<5;i++){const a=-PI/2+i*TAU/5;g.moveTo(Math.cos(a)*28+21,Math.sin(a)*28);g.arc(Math.cos(a)*28,Math.sin(a)*28,21,0,TAU)}}
// R12 屬性：齒輪、拳頭、水晶球、鬼火、祥雲
function gearP(g){g.beginPath();for(let i=0;i<8;i++){const a=i/8*TAU;[[-.24,38],[-.17,53],[.17,53],[.24,38]].forEach(([d,r])=>g.lineTo(Math.cos(a+d)*r,Math.sin(a+d)*r))}g.closePath()}
function fistP(g){g.beginPath();g.moveTo(-40,-14);for(let i=0;i<4;i++)g.arc(-29+i*19.5,-26,11,PI,0);g.lineTo(42,14);g.quadraticCurveTo(40,34,24,36);g.lineTo(22,52);g.lineTo(-24,52);g.lineTo(-26,36);g.quadraticCurveTo(-42,30,-40,-14);g.closePath()}
function wispP(g){g.beginPath();g.moveTo(8,-54);g.bezierCurveTo(-2,-34,40,-14,36,18);g.bezierCurveTo(34,42,16,52,0,52);g.bezierCurveTo(-24,52,-38,36,-36,14);g.bezierCurveTo(-34,-6,-16,-10,-20,-32);g.bezierCurveTo(-6,-24,-4,-40,8,-54);g.closePath()}
function cloudP(g){g.beginPath();g.moveTo(-34,28);g.arc(-32,8,19,PI*.55,PI*1.45);g.arc(-6,-14,24,PI*1.05,PI*1.8);g.arc(28,2,22,PI*1.4,PI*.45);g.closePath()}
function chunkP(g){g.beginPath();[[-34,-30],[8,-46],[40,-20],[36,26],[-4,46],[-40,22]].forEach(([x,y])=>g.lineTo(x,y));g.closePath()}
function outl(g,path,w){path();g.lineWidth=w;g.lineJoin='round';g.lineCap='round';g.strokeStyle='#fff';g.stroke();g.fillStyle='#fff';g.fill()}
function snowArms(g,w){g.strokeStyle='#fff';g.lineCap='round';g.lineWidth=w;for(let i=0;i<6;i++){g.save();g.rotate(i*PI/3);g.beginPath();g.moveTo(0,0);g.lineTo(0,-50);g.moveTo(0,-30);g.lineTo(-13,-42);g.moveTo(0,-30);g.lineTo(13,-42);g.stroke();g.restore()}}
// 每個圖示：s=形狀（灰階明暗，會被染色）、h=白色高光、o=描邊（畫在形狀下面，加粗的外框）
const ICONS=[
 /*glow*/ {s(g){g.fillStyle=rg(g,0,0,0,62,[[0,A(1)],[.18,A(.85)],[.45,A(.32)],[.75,A(.08)],[1,A(0)]]);g.fillRect(-64,-64,128,128)},h(g){g.fillStyle=rg(g,0,0,0,26,[[0,A(1)],[.5,A(.6)],[1,A(0)]]);g.fillRect(-64,-64,128,128)}},
 /*spark*/{s(g){g.fillStyle=rg(g,0,0,0,40,[[0,A(.9)],[.4,A(.3)],[1,A(0)]]);g.fillRect(-64,-64,128,128);g.fillStyle=rg(g,0,0,0,62,[[0,A(1)],[.6,A(.75)],[1,A(0)]]);
   for(const r of[0,PI/2]){g.save();g.rotate(r);g.beginPath();g.moveTo(0,-62);g.lineTo(7,0);g.lineTo(0,62);g.lineTo(-7,0);g.closePath();g.fill();g.restore()}
   for(const r of[PI/4,-PI/4]){g.save();g.rotate(r);g.beginPath();g.moveTo(0,-34);g.lineTo(4,0);g.lineTo(0,34);g.lineTo(-4,0);g.closePath();g.fill();g.restore()}},
  h(g){g.fillStyle=rg(g,0,0,0,18,[[0,A(1)],[1,A(0)]]);g.fillRect(-64,-64,128,128);g.fillStyle=A(.9);for(const r of[0,PI/2]){g.save();g.rotate(r);g.beginPath();g.moveTo(0,-40);g.lineTo(2.5,0);g.lineTo(0,40);g.lineTo(-2.5,0);g.closePath();g.fill();g.restore()}}},
 /*star*/ {s(g){starP(g,50,24,5);cyc(g)},h(g){g.fillStyle=A(.95);g.beginPath();g.ellipse(-8,-16,7,11,-.6,0,TAU);g.fill();g.beginPath();g.arc(9,-6,4,0,TAU);g.fill()},o(g){outl(g,()=>starP(g,50,24,5),13)}},
 /*heart*/{s(g){heartP(g,46);cyc(g)},h(g){g.fillStyle=A(.95);g.beginPath();g.ellipse(-20,-18,8,12,-.7,0,TAU);g.fill();g.beginPath();g.arc(-6,-24,4,0,TAU);g.fill()},o(g){outl(g,()=>heartP(g,46),13)}},
 /*bubble*/{s(g){g.beginPath();g.arc(0,0,46,0,TAU);g.fillStyle=rg(g,0,0,20,46,[[0,A(.12)],[.8,A(.35)],[1,A(.9)]]);g.fill();g.lineWidth=5;g.strokeStyle=A(.95);g.stroke()},h(g){g.lineWidth=7;g.lineCap='round';g.strokeStyle=A(1);g.beginPath();g.arc(0,0,34,PI*1.08,PI*1.42);g.stroke();g.fillStyle=A(1);g.beginPath();g.arc(16,-26,5,0,TAU);g.fill()}},
 /*petal*/{s(g){petalP(g);g.fillStyle=lg(g,0,48,0,-46,[[0,'#ffffff'],[.6,'#f4f4f4'],[1,'#d6d6d6']]);g.fill()},h(g){g.strokeStyle=A(.85);g.lineWidth=4;g.lineCap='round';g.beginPath();g.moveTo(0,38);g.lineTo(0,-6);g.stroke();g.fillStyle=A(.7);g.beginPath();g.ellipse(-12,4,6,14,.3,0,TAU);g.fill()},o(g){outl(g,()=>petalP(g),9)}},
 /*candy*/{s(g){candyP(g);cyc(g);g.save();g.beginPath();g.ellipse(0,0,30,22,0,0,TAU);g.clip();g.fillStyle='#9c9c9c';for(let x=-50;x<50;x+=20){g.beginPath();g.moveTo(x,-30);g.lineTo(x+9,-30);g.lineTo(x+29,30);g.lineTo(x+20,30);g.closePath();g.fill()}g.restore()},h(g){g.fillStyle=A(.95);g.beginPath();g.ellipse(-10,-10,9,5,-.4,0,TAU);g.fill()},o(g){outl(g,()=>candyP(g),12)}},
 /*note*/ {s(g){noteP(g);cyc(g)},h(g){g.fillStyle=A(.95);g.beginPath();g.ellipse(-18,25,6,4,-.45,0,TAU);g.fill()},o(g){outl(g,()=>noteP(g),12)}},
 /*note2*/{s(g){note2P(g);cyc(g)},h(g){g.fillStyle=A(.95);g.beginPath();g.ellipse(-30,30,5,3.5,-.45,0,TAU);g.ellipse(18,20,5,3.5,-.45,0,TAU);g.fill()},o(g){outl(g,()=>note2P(g),12)}},
 /*snow*/ {s(g){snowArms(g,9);g.fillStyle='#e6e6e6';starP(g,15,8,6);g.fill()},h(g){g.fillStyle=A(1);g.beginPath();g.arc(0,0,6,0,TAU);g.fill()},o(g){snowArms(g,17)}},
 /*shard*/{s(g){shardP(g);g.fillStyle=lg(g,-18,0,18,0,[[0,'#ffffff'],[.5,'#f0f0f0'],[.51,'#c8c8c8'],[1,'#b0b0b0']]);g.fill()},h(g){g.strokeStyle=A(.95);g.lineWidth=4;g.beginPath();g.moveTo(-2,-48);g.lineTo(-12,-6);g.stroke()},o(g){outl(g,()=>shardP(g),11)}},
 /*bolt*/ {s(g){boltP(g);g.fillStyle=lg(g,0,-56,0,56,[[0,'#ffffff'],[1,'#d8d8d8']]);g.fill()},h(g){g.strokeStyle=A(.9);g.lineWidth=5;g.lineJoin='round';g.beginPath();g.moveTo(10,-46);g.lineTo(-14,0);g.lineTo(2,0);g.stroke()},o(g){outl(g,()=>boltP(g),12)}},
 /*flame*/{s(g){flameP(g,1);g.fillStyle=rg(g,0,22,4,60,[[0,A(1)],[.7,A(.9)],[1,A(.25)]]);g.fill()},h(g){g.save();g.translate(0,16);flameP(g,.55);g.fillStyle=rg(g,0,10,2,34,[[0,A(1)],[1,A(.2)]]);g.fill();g.restore()}},
 /*feather*/{s(g){featherP(g);g.fillStyle=lg(g,-20,-50,20,50,[[0,'#ffffff'],[1,'#ececec']]);g.fill();g.strokeStyle='#dcdcdc';g.lineWidth=2.5;for(let i=-3;i<4;i++){g.beginPath();g.moveTo(2-i*1.2,i*12);g.lineTo(-16,i*12+10);g.moveTo(2-i*1.2,i*12);g.lineTo(18,i*12+6);g.stroke()}},
  h(g){g.strokeStyle=A(1);g.lineWidth=4;g.lineCap='round';g.beginPath();g.moveTo(4,-52);g.quadraticCurveTo(6,0,-2,58);g.stroke()},o(g){outl(g,()=>featherP(g),9)}},
 /*smoke*/{s(g){for(const [x,y,r] of[[-18,8,30],[16,10,28],[0,-12,32],[2,18,26]]){g.fillStyle=rg(g,x,y,0,r,[[0,A(.75)],[.6,A(.45)],[1,A(0)]]);g.beginPath();g.arc(x,y,r,0,TAU);g.fill()}}},
 /*gem*/  {s(g){gemP(g);g.fillStyle='#e8e8e8';g.fill();g.fillStyle='#ffffff';g.beginPath();g.moveTo(-30,-26);g.lineTo(30,-26);g.lineTo(18,-6);g.lineTo(-18,-6);g.closePath();g.fill();g.fillStyle='#bdbdbd';g.beginPath();g.moveTo(18,-6);g.lineTo(48,-6);g.lineTo(0,50);g.closePath();g.fill();g.fillStyle='#d0d0d0';g.beginPath();g.moveTo(-18,-6);g.lineTo(18,-6);g.lineTo(0,50);g.closePath();g.fill()},
  h(g){g.fillStyle=A(.95);g.beginPath();g.moveTo(-26,-22);g.lineTo(-8,-22);g.lineTo(-18,-10);g.closePath();g.fill()},o(g){outl(g,()=>gemP(g),11)}},
 /*ember*/{s(g){g.fillStyle=rg(g,0,0,0,34,[[0,A(1)],[.35,A(.8)],[1,A(0)]]);g.fillRect(-64,-64,128,128)},h(g){g.fillStyle=rg(g,0,0,0,13,[[0,A(1)],[1,A(0)]]);g.fillRect(-64,-64,128,128)}},
 /*ghost*/{s(g){ghostP(g);cyc(g);g.fillStyle='#3a3a3a';g.beginPath();g.ellipse(-13,-8,6,8,0,0,TAU);g.ellipse(13,-8,6,8,0,0,TAU);g.fill();g.fillStyle='#a8a8a8';g.beginPath();g.ellipse(-22,6,6,3.5,0,0,TAU);g.ellipse(22,6,6,3.5,0,0,TAU);g.fill()},
  h(g){g.fillStyle=A(1);g.beginPath();g.arc(-11,-11,2.6,0,TAU);g.arc(15,-11,2.6,0,TAU);g.fill();g.beginPath();g.ellipse(-20,-32,6,9,-.6,0,TAU);g.fill()},o(g){outl(g,()=>ghostP(g),12)}},
 /*swirl*/{s(g){g.strokeStyle=A(.95);g.lineCap='round';g.lineWidth=9;g.beginPath();for(let a=0;a<TAU*1.6;a+=.1){const r=4+a*5.2;g.lineTo(Math.cos(a)*r,Math.sin(a)*r*.8)}g.stroke();g.lineWidth=5;g.strokeStyle=A(.5);g.beginPath();g.moveTo(-56,30);g.quadraticCurveTo(-10,46,50,36);g.stroke()},h(g){g.strokeStyle=A(.8);g.lineWidth=3;g.lineCap='round';g.beginPath();for(let a=0;a<TAU*1.2;a+=.1){const r=4+a*5.2;g.lineTo(Math.cos(a)*r,Math.sin(a)*r*.8)}g.stroke()}},
 /*ring*/ {s(g){g.fillStyle=rg(g,0,0,30,58,[[0,A(0)],[.45,A(.9)],[.6,A(.9)],[1,A(0)]]);g.fillRect(-64,-64,128,128)},h(g){g.strokeStyle=A(.9);g.lineWidth=3;g.beginPath();g.arc(0,0,44,0,TAU);g.stroke()}},
 /*dust*/ {s(g){for(const [x,y,r] of[[-18,-10,16],[16,-16,11],[4,18,13]]){g.fillStyle=rg(g,x,y,0,r,[[0,A(1)],[.4,A(.6)],[1,A(0)]]);g.fillRect(-64,-64,128,128)}},h(g){for(const [x,y] of[[-18,-10],[16,-16],[4,18]]){g.fillStyle=A(1);g.beginPath();g.arc(x,y,3,0,TAU);g.fill()}}},
 /*lolly*/{s(g){g.beginPath();g.arc(0,-14,34,0,TAU);cyc(g);g.save();g.beginPath();g.arc(0,-14,34,0,TAU);g.clip();g.strokeStyle='#9a9a9a';g.lineWidth=7;g.beginPath();for(let a=0;a<TAU*2.2;a+=.1){const r=a*4.6;g.lineTo(Math.cos(a)*r,-14+Math.sin(a)*r)}g.stroke();g.restore()},
  h(g){g.fillStyle=A(1);g.fillRect(-4,20,8,38);g.beginPath();g.ellipse(-14,-28,7,10,-.6,0,TAU);g.fill()},o(g){g.beginPath();g.arc(0,-14,34,0,TAU);g.lineWidth=12;g.strokeStyle='#fff';g.stroke();g.fillStyle='#fff';g.fill();g.fillRect(-9,16,18,46)}},
 /*cross*/{s(g){crossP(g,54);cyc(g)},h(g){g.fillStyle=rg(g,0,0,0,16,[[0,A(1)],[1,A(0)]]);g.fillRect(-20,-20,40,40)},o(g){outl(g,()=>crossP(g,54),11)}},
 /*hbub*/ {s(g){g.beginPath();g.arc(0,0,48,0,TAU);g.fillStyle=rg(g,0,0,22,48,[[0,A(.1)],[.82,A(.3)],[1,A(.9)]]);g.fill();g.lineWidth=4;g.strokeStyle=A(.95);g.stroke();g.save();g.translate(0,4);heartP(g,24);g.fillStyle='#f2f2f2';g.fill();g.restore()},h(g){g.lineWidth=6;g.lineCap='round';g.strokeStyle=A(1);g.beginPath();g.arc(0,0,37,PI*1.1,PI*1.42);g.stroke();g.fillStyle=A(.9);g.beginPath();g.ellipse(-8,-6,4,6,-.6,0,TAU);g.fill()}},
 /*coin*/ {s(g){g.beginPath();g.arc(0,0,46,0,TAU);g.fillStyle=lg(g,-30,-40,30,46,[[0,'#ffffff'],[1,'#bdbdbd']]);g.fill();g.lineWidth=6;g.strokeStyle='#a8a8a8';g.beginPath();g.arc(0,0,32,0,TAU);g.stroke();starP(g,20,9,5);g.fillStyle='#fafafa';g.fill()},h(g){g.strokeStyle=A(1);g.lineWidth=6;g.lineCap='round';g.beginPath();g.arc(0,0,39,PI*1.1,PI*1.45);g.stroke()},o(g){g.beginPath();g.arc(0,0,46,0,TAU);g.lineWidth=12;g.strokeStyle='#fff';g.stroke();g.fillStyle='#fff';g.fill()}},
 /*streak*/{s(g){g.fillStyle=lg(g,-62,0,62,0,[[0,A(0)],[.7,A(.7)],[.9,A(1)],[1,A(0)]]);g.beginPath();g.ellipse(0,0,62,7,0,0,TAU);g.fill()},h(g){g.fillStyle=lg(g,-40,0,62,0,[[0,A(0)],[.85,A(1)],[1,A(0)]]);g.beginPath();g.ellipse(10,0,50,2.5,0,0,TAU);g.fill()}},
 /*leaf*/ {s(g){leafP(g);cyc(g);g.strokeStyle='#a0a0a0';g.lineWidth=3;g.beginPath();g.moveTo(-40,26);g.quadraticCurveTo(0,0,40,-36);g.stroke()},h(g){g.fillStyle=A(.85);g.beginPath();g.ellipse(-4,-14,10,4,-.6,0,TAU);g.fill()},o(g){outl(g,()=>leafP(g),11)}},
 /*moon*/ {s(g){moonP(g);cyc(g)},h(g){g.fillStyle=A(.9);g.beginPath();g.ellipse(-26,4,5,12,.2,0,TAU);g.fill()},o(g){outl(g,()=>moonP(g),12)}},
 /*bulb*/ {s(g){g.fillStyle=rg(g,0,14,0,64,[[0,A(.55)],[.6,A(.18)],[1,A(0)]]);g.fillRect(-64,-64,128,128);bulbP(g);g.fillStyle=rg(g,-6,14,4,44,[[0,'#ffffff'],[1,'#d8d8d8']]);g.fill();g.fillStyle='#5a5a5a';g.fillRect(-15,-46,30,20);g.fillStyle='#7a7a7a';g.fillRect(-15,-40,30,4)},
  h(g){g.fillStyle=A(1);g.beginPath();g.ellipse(-10,6,6,14,.25,0,TAU);g.fill();g.beginPath();g.arc(8,28,4,0,TAU);g.fill()},o(g){outl(g,()=>{bulbP(g);g.rect(-19,-50,38,26)},11)}},
 /*gift*/ {s(g){giftP(g);g.ellipse(-17,-44,18,11,-.4,0,TAU);g.ellipse(17,-44,18,11,.4,0,TAU);cyc(g);g.fillStyle='#b8b8b8';g.fillRect(-40,-14,80,5)},
  h(g){g.fillStyle=A(1);g.fillRect(-8,-34,16,80);g.fillRect(-40,4,80,12);g.beginPath();g.ellipse(-17,-44,18,11,-.4,0,TAU);g.fill();g.beginPath();g.ellipse(17,-44,18,11,.4,0,TAU);g.fill();g.fillStyle=A(.0);g.beginPath();g.arc(0,-38,8,0,TAU);g.fill()},
  o(g){outl(g,()=>{giftP(g);g.ellipse(-16,-44,20,13,-.4,0,TAU);g.ellipse(16,-44,20,13,.4,0,TAU)},12)}},
 /*bell*/ {s(g){bellP(g);g.fillStyle=lg(g,-40,-40,40,40,[[0,'#ffffff'],[.6,'#e6e6e6'],[1,'#a8a8a8']]);g.fill();g.fillStyle='#8a8a8a';g.fillRect(-46,32,92,8);g.beginPath();g.arc(0,44,10,0,TAU);g.fillStyle='#707070';g.fill()},
  h(g){g.fillStyle=A(1);g.beginPath();g.ellipse(-12,-18,6,16,.2,0,TAU);g.fill();g.lineWidth=6;g.strokeStyle=A(1);g.beginPath();g.arc(0,-50,9,0,TAU);g.stroke()},o(g){outl(g,()=>{bellP(g);g.arc(0,46,13,0,TAU);g.arc(0,-50,13,0,TAU)},12)}},
 /*confetti*/{s(g){confP(g);cyc(g)},h(g){g.strokeStyle=A(.9);g.lineWidth=4;g.lineCap='round';g.beginPath();g.moveTo(-40,8);g.bezierCurveTo(-30,-14,-18,-14,-8,6);g.stroke()},o(g){outl(g,()=>confP(g),9)}},
 /*drop*/ {s(g){dropP(g);g.fillStyle=rg(g,-6,14,4,52,[[0,'#ffffff'],[1,'#cfcfcf']]);g.fill()},h(g){g.fillStyle=A(1);g.beginPath();g.ellipse(-16,16,7,14,.25,0,TAU);g.fill();g.beginPath();g.arc(-8,38,4,0,TAU);g.fill()},o(g){outl(g,()=>dropP(g),11)}},
 /*rock*/ {s(g){rockP(g);g.fillStyle='#d8d8d8';g.fill();g.fillStyle='#ffffff';g.beginPath();[[-34,-26],[-6,-46],[30,-34],[6,-12],[-20,-6]].forEach(([x,y])=>g.lineTo(x,y));g.fill();g.fillStyle='#9a9a9a';g.beginPath();[[6,-12],[30,-34],[48,4],[34,38],[10,20]].forEach(([x,y])=>g.lineTo(x,y));g.fill()},h(g){g.fillStyle=A(.7);g.beginPath();g.ellipse(-12,-30,9,4,-.5,0,TAU);g.fill()},o(g){outl(g,()=>rockP(g),12)}},
 /*flower*/{s(g){flowerP(g);cyc(g);g.fillStyle='#8a8a8a';g.beginPath();g.arc(0,0,15,0,TAU);g.fill()},h(g){g.fillStyle=A(1);g.beginPath();g.arc(0,0,11,0,TAU);g.fill();g.beginPath();g.ellipse(-6,-36,8,4,-.3,0,TAU);g.fill()},o(g){outl(g,()=>flowerP(g),11)}},
 /*chunk*/{s(g){chunkP(g);g.fillStyle=lg(g,-40,-40,40,40,[[0,'#ffffff'],[.5,'#ededed'],[.51,'#d2d2d2'],[1,'#bcbcbc']]);g.fill()},h(g){g.strokeStyle=A(1);g.lineWidth=6;g.lineCap='round';g.beginPath();g.moveTo(-26,-18);g.lineTo(6,-32);g.stroke()},o(g){outl(g,()=>chunkP(g),11)}},
 /*gear*/ {s(g){gearP(g);g.fillStyle=lg(g,-40,-40,40,40,[[0,'#ffffff'],[.5,'#dcdcdc'],[1,'#9c9c9c']]);g.fill();g.fillStyle='#6a6a6a';g.beginPath();g.arc(0,0,16,0,TAU);g.fill()},h(g){g.strokeStyle=A(.9);g.lineWidth=5;g.lineCap='round';g.beginPath();g.arc(0,0,29,PI*1.05,PI*1.5);g.stroke()},o(g){outl(g,()=>gearP(g),10)}},
 /*fist*/ {s(g){fistP(g);g.fillStyle=lg(g,0,-40,0,52,[[0,'#ffffff'],[1,'#c8c8c8']]);g.fill();g.fillStyle='#a8a8a8';for(let i=0;i<3;i++)g.fillRect(-21+i*19.5,-26,3.5,24);g.fillRect(-30,8,44,5)},h(g){g.fillStyle=A(.9);for(let i=0;i<4;i++){g.beginPath();g.ellipse(-31+i*19.5,-29,4,5,0,0,TAU);g.fill()}},o(g){outl(g,()=>fistP(g),11)}},
 /*eye*/  {s(g){g.beginPath();g.arc(0,0,42,0,TAU);g.fillStyle=rg(g,-8,-10,4,46,[[0,'#ffffff'],[.6,'#d8d8d8'],[1,'#8c8c8c']]);g.fill()},h(g){g.fillStyle=A(1);g.beginPath();g.ellipse(-16,-20,11,7,-.7,0,TAU);g.fill();g.beginPath();for(let i=0;i<8;i++){const r=i%2?6:20,a=i/8*TAU;g.lineTo(6+Math.cos(a)*r,8+Math.sin(a)*r)}g.fill()},o(g){outl(g,()=>{g.beginPath();g.arc(0,0,42,0,TAU)},10)}},
 /*wisp*/ {s(g){wispP(g);g.fillStyle=rg(g,0,20,4,56,[[0,'#ffffff'],[1,'#bdbdbd']]);g.fill()},h(g){g.fillStyle=A(.85);g.beginPath();g.ellipse(0,26,15,18,0,0,TAU);g.fill()}},
 /*cloud*/{s(g){cloudP(g);g.fillStyle=lg(g,0,-40,0,30,[[0,'#ffffff'],[1,'#d0d0d0']]);g.fill();g.strokeStyle='#9a9a9a';g.lineWidth=5;g.lineCap='round';g.beginPath();g.arc(-6,-4,11,PI*.9,PI*2.5);g.stroke();g.beginPath();g.arc(26,8,9,PI,PI*2.5);g.stroke()},h(g){g.fillStyle=A(.9);g.beginPath();g.ellipse(-12,-29,9,4,-.4,0,TAU);g.fill()},o(g){outl(g,()=>cloudP(g),10)}}
];
let ATLAS=null;
function atlasTex(){if(ATLAS)return ATLAS;const Wd=CELL*GX,Hd=CELL*GY,data=new Uint8Array(Wd*Hd*4);
 const cv=document.createElement('canvas');cv.width=cv.height=CELL;const g=cv.getContext('2d');
 const layer=fn=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,CELL,CELL);if(!fn)return null;g.setTransform(1,0,0,1,64,64);fn(g);return g.getImageData(0,0,CELL,CELL).data};
 ICONS.forEach((ic,i)=>{const s=layer(ic.s),h=layer(ic.h),o=layer(ic.o);const cx=(i%GX)*CELL,cy=((i/GX)|0)*CELL;
  for(let y=0;y<CELL;y++)for(let x=0;x<CELL;x++){const k=(y*CELL+x)*4,as=s?s[k+3]/255:0,ah=h?h[k+3]/255:0,ao=o?o[k+3]/255:0;
   const d=((cy+y)*Wd+cx+x)*4;const a=Math.max(as,ao,ah*.9);
   data[d]=as>0?s[k]:255;data[d+1]=Math.round(255*Math.min(1,ah));data[d+2]=Math.round(255*ao*(1-as));data[d+3]=Math.round(255*a)}});
 const tx=new T.DataTexture(data,Wd,Hd,T.RGBAFormat);tx.minFilter=T.LinearMipmapLinearFilter;tx.magFilter=T.LinearFilter;tx.generateMipmaps=true;tx.flipY=false;tx.needsUpdate=true;
 return ATLAS=tx}

/* 網格用貼圖（白色，靠材質顏色染色） */
const TX={};
function ctex(name,size,draw){if(TX[name])return TX[name];const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');g.translate(size/2,size/2);draw(g,size/2);const t=new T.CanvasTexture(c);t.anisotropy=2;return TX[name]=t}
const MESHTEX={
 soft:()=>ctex('soft',128,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.9)],[.4,A(.45)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R)}),
 halo:()=>ctex('halo',256,(g,R)=>{g.fillStyle=rg(g,0,0,R*.62,R,[[0,A(0)],[.42,A(.55)],[.55,A(1)],[.68,A(.55)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.lineWidth=3;g.beginPath();g.arc(0,0,R*.81,0,TAU);g.stroke();
  for(let i=0;i<12;i++){const a=i/12*TAU;g.fillStyle=A(1);g.beginPath();g.arc(Math.cos(a)*R*.81,Math.sin(a)*R*.81,4,0,TAU);g.fill()}}),
 shock:()=>ctex('shock',256,(g,R)=>{g.fillStyle=rg(g,0,0,R*.4,R,[[0,A(0)],[.6,A(.25)],[.86,A(1)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R)}),
 magic:()=>ctex('magic',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.35)],[.6,A(.12)],[.95,A(.25)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.fillStyle=A(1);
  g.lineWidth=8;g.beginPath();g.arc(0,0,R*.93,0,TAU);g.stroke();g.lineWidth=4;g.beginPath();g.arc(0,0,R*.84,0,TAU);g.stroke();g.beginPath();g.arc(0,0,R*.56,0,TAU);g.stroke();
  for(let i=0;i<36;i++){const a=i/36*TAU;g.save();g.rotate(a);g.fillRect(-3,-R*.92,6,i%3?R*.05:R*.08);g.restore()}
  for(let i=0;i<8;i++){const a=i/8*TAU+PI/8;g.save();g.rotate(a);g.translate(0,-R*.7);starP(g,R*.06,R*.025,4,0);g.fill();g.restore()}
  g.lineWidth=5;g.beginPath();for(let i=0;i<=3;i++){const a=-PI/2+i*TAU/3;g.lineTo(Math.cos(a)*R*.55,Math.sin(a)*R*.55)}g.stroke();
  g.beginPath();for(let i=0;i<=3;i++){const a=PI/2+i*TAU/3;g.lineTo(Math.cos(a)*R*.55,Math.sin(a)*R*.55)}g.stroke();
  g.lineWidth=4;g.beginPath();g.arc(0,0,R*.2,0,TAU);g.stroke();starP(g,R*.14,R*.05,4,0);g.fill()}),
 crack:()=>ctex('crack',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.8)],[.35,A(.4)],[.8,A(.12)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.lineCap='round';g.lineJoin='round';
  let s=7;const rr=()=>{s=(s*9301+49297)%233280;return s/233280};
  for(let i=0;i<14;i++){let a=i/14*TAU+rr()*.3,r=R*.12;g.lineWidth=10;g.beginPath();g.moveTo(Math.cos(a)*r,Math.sin(a)*r);while(r<R*.9){r+=R*(.08+rr()*.08);a+=(rr()-.5)*.5;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.stroke()}
  g.lineWidth=7;g.beginPath();g.arc(0,0,R*.5,0,TAU);g.stroke()}),
 galaxy:()=>ctex('galaxy',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(1)],[.12,A(.8)],[.4,A(.2)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);let s=3;const rr=()=>{s=(s*9301+49297)%233280;return s/233280};
  for(let arm=0;arm<3;arm++)for(let i=0;i<260;i++){const u=i/260,a=arm*TAU/3+u*TAU*1.25+(rr()-.5)*.35,r=R*(.06+u*.88)+(rr()-.5)*R*.05;const sz=(1-u)*5+1.5+rr()*2;g.fillStyle=A(.35+rr()*.65*(1-u*.5));g.beginPath();g.arc(Math.cos(a)*r,Math.sin(a)*r,sz,0,TAU);g.fill()}}),
 vortex:()=>ctex('vortex',512,(g,R)=>{   // 黑洞：中心純黑、外圈紫白吸積盤（直接上色，不染色）
  g.fillStyle=rg(g,0,0,R*.2,R,[[0,'rgba(10,0,25,1)'],[.18,'rgba(10,0,25,1)'],[.26,'rgba(255,255,255,1)'],[.36,'rgba(190,140,255,.95)'],[.6,'rgba(110,50,200,.55)'],[1,'rgba(60,20,120,0)']]);g.fillRect(-R,-R,2*R,2*R);
  g.lineCap='round';for(let i=0;i<40;i++){const a0=i/40*TAU,r0=R*(.3+(i%7)/7*.6);g.strokeStyle=i%3?'rgba(220,190,255,.55)':'rgba(255,255,255,.8)';g.lineWidth=i%3?4:6;g.beginPath();g.arc(0,0,r0,a0,a0+.9-(r0/R)*.4);g.stroke()}
  g.fillStyle='#08000f';g.beginPath();g.arc(0,0,R*.21,0,TAU);g.fill()}),
 pillar:()=>{if(TX.pillar)return TX.pillar;const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
  for(let x=0;x<64;x++){const e=Math.sin(x/64*PI);g.fillStyle=A(.25+.75*e*e*(.6+.4*Math.abs(Math.sin(x*1.7))));g.fillRect(x,0,1,256)}
  g.globalCompositeOperation='destination-in';g.fillStyle=lg(g,0,256,0,0,[[0,A(1)],[.3,A(.75)],[1,A(0)]]);g.fillRect(0,0,64,256);
  const t=new T.CanvasTexture(c);t.wrapS=T.RepeatWrapping;return TX.pillar=t},
 wingA:()=>ctex('wingA',256,(g,R)=>{   // 天使翼：根部在右下（0.92,0.70），圓胖羽毛往左上散開（像貼紙的軟膠翅膀）
  g.translate(R*.84,R*.4);g.lineJoin='round';
  const fe=(a,len,w)=>{g.save();g.rotate(a);g.beginPath();g.ellipse(-len*.5,0,len*.5,w,0,0,TAU);g.restore()};
  const rows=[[5,R*1.5,R*.2,1.25,-.3],[5,R*1.1,R*.2,1.15,-.32],[4,R*.7,R*.19,1.05,-.34]];
  const draw=pass=>rows.forEach(([n,len,w,a0,da],ri)=>{for(let i=n-1;i>=0;i--){fe(a0+i*da,len*(1-i*.08),w);
   if(pass===0){g.lineWidth=12;g.strokeStyle='rgba(74,42,18,.9)';g.stroke()}else{g.fillStyle=lg(g,-len,0,0,0,[[0,ri===0?'#dfe7f6':'#eef3fb'],[1,'#ffffff']]);g.fill();g.lineWidth=2.5;g.strokeStyle='rgba(160,170,200,.8)';g.stroke()}}});
  draw(0);draw(1);
  g.fillStyle='#ffffff';g.beginPath();g.ellipse(-R*.2,-R*.12,R*.34,R*.22,-.6,0,TAU);g.fill();g.lineWidth=3;g.strokeStyle='rgba(160,170,200,.8)';g.stroke();
  g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.ellipse(-R*.3,-R*.2,R*.1,R*.05,-.6,0,TAU);g.fill()}),
 wingF:()=>ctex('wingF',256,(g,R)=>{   // 火焰翼：一片片火舌（白→會被染成橘），外緣深咖啡描邊、內芯亮黃白
  g.translate(R*.84,R*.4);
  const fl=(a,len,w)=>{g.save();g.rotate(a);g.beginPath();g.moveTo(0,-w*.6);g.bezierCurveTo(-len*.35,-w*1.3,-len*.75,-w*.7,-len,0);g.bezierCurveTo(-len*.7,w*.4,-len*.3,w*.9,0,w*.6);g.closePath();g.restore()};
  const L=[[1.3,R*1.55,R*.2],[1.02,R*1.4,R*.2],[.74,R*1.25,R*.19],[.46,R*1.05,R*.18],[.18,R*.85,R*.16],[-.1,R*.65,R*.14]];
  L.forEach(([a,len,w])=>{fl(a,len,w);g.lineWidth=11;g.strokeStyle='rgba(74,42,18,.85)';g.stroke()});
  L.forEach(([a,len,w])=>{fl(a,len,w);g.fillStyle=lg(g,-len,0,0,0,[[0,'#d8d8d8'],[1,'#ffffff']]);g.fill()});
  L.forEach(([a,len,w])=>{fl(a,len*.62,w*.45);g.fillStyle='rgba(255,255,255,1)';g.fill()})}),
 // R12：齒輪陣、星盤陣
 cogs:()=>ctex('cogs',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.55)],[.7,A(.25)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.fillStyle=A(.9);const cog=(r,n,w)=>{g.lineWidth=w;g.beginPath();for(let i=0;i<n;i++){const a=i/n*TAU,h=PI/n;[[-.55,.9],[-.38,1],[.38,1],[.55,.9]].forEach(([d,k])=>g.lineTo(Math.cos(a+d*h)*r*k,Math.sin(a+d*h)*r*k))}g.closePath();g.stroke()};cog(R*.95,24,9);cog(R*.5,12,8);g.lineWidth=6;g.beginPath();g.arc(0,0,R*.74,0,TAU);g.stroke();for(let i=0;i<6;i++){const a=i/6*TAU;g.beginPath();g.arc(Math.cos(a)*R*.62,Math.sin(a)*R*.62,R*.06,0,TAU);g.fill()}g.beginPath();g.arc(0,0,R*.2,0,TAU);g.stroke()}),
 zodiac:()=>ctex('zodiac',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.7)],[.6,A(.25)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.fillStyle=A(1);[.94,.78,.4].forEach((k,i)=>{g.lineWidth=[8,5,5][i];g.beginPath();g.arc(0,0,R*k,0,TAU);g.stroke()});const st=(x,y,r)=>{g.beginPath();for(let i=0;i<8;i++){const q=i%2?r*.3:r,a=i/8*TAU;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.fill()};const P=[];for(let i=0;i<12;i++){const a=i/12*TAU,k=i%2?.68:.54;P.push([Math.cos(a)*R*k,Math.sin(a)*R*k]);st(Math.cos(a)*R*.86,Math.sin(a)*R*.86,i%3?R*.05:R*.085)}g.lineWidth=3;g.beginPath();P.forEach(p=>g.lineTo(p[0],p[1]));g.closePath();g.stroke();P.forEach(p=>st(p[0],p[1],R*.06));st(0,0,R*.34)}),
 // R9：水波陣、花陣、岩石陣、雷陣
 ripple:()=>ctex('ripple',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.7)],[.6,A(.35)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.lineCap='round';[.28,.5,.72,.92].forEach((k,j)=>{g.lineWidth=12-j*2;g.beginPath();for(let a=0;a<=TAU+.02;a+=.05){const r=R*k*(1+.045*Math.sin(a*(7+j*2)+j));g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.stroke()})}),
 flora:()=>ctex('flora',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.6)],[.7,A(.22)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.fillStyle=A(.95);g.lineWidth=7;g.beginPath();g.arc(0,0,R*.9,0,TAU);g.stroke();
  for(let i=0;i<12;i++){g.save();g.rotate(i/12*TAU);g.beginPath();g.ellipse(0,-R*.72,R*.075,R*.17,0,0,TAU);g.fill();g.lineWidth=4;g.beginPath();g.ellipse(0,-R*.42,R*.1,R*.2,0,0,TAU);g.stroke();g.restore()}
  for(let i=0;i<6;i++){g.save();g.rotate(i/6*TAU+.26);g.translate(0,-R*.9);g.scale(.5,.5);flowerP(g);g.fill();g.restore()}g.scale(1.3,1.3);flowerP(g);g.fill()}),
 storm:()=>ctex('storm',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.85)],[.5,A(.3)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.fillStyle=A(1);g.lineJoin='round';g.lineWidth=9;g.beginPath();g.arc(0,0,R*.9,0,TAU);g.stroke();
  for(let i=0;i<10;i++){g.save();g.rotate(i/10*TAU);g.lineWidth=i%2?6:11;g.beginPath();g.moveTo(0,-R*.16);g.lineTo(R*.08,-R*.36);g.lineTo(-R*.05,-R*.42);g.lineTo(R*.06,-R*.64);g.lineTo(-R*.02,-R*.68);g.lineTo(0,-R*.9);g.stroke();g.restore()}}),
 snowring:()=>ctex('snowring',512,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(.35)],[.55,A(.14)],[.8,A(.3)],[.9,A(.08)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);g.strokeStyle=A(1);g.fillStyle=A(1);
  g.lineWidth=7;g.beginPath();g.arc(0,0,R*.86,0,TAU);g.stroke();g.lineWidth=3;g.beginPath();g.arc(0,0,R*.74,0,TAU);g.stroke();
  const fl=(x,y,k,r)=>{g.save();g.translate(x,y);g.rotate(r||0);g.scale(k,k);snowArms(g,9);g.restore()};
  for(let i=0;i<8;i++){const a=i/8*TAU;fl(Math.cos(a)*R*.8,Math.sin(a)*R*.8,i%2?.32:.48,a)}
  for(let i=0;i<24;i++){const a=i/24*TAU+.13;g.beginPath();g.arc(Math.cos(a)*R*.62,Math.sin(a)*R*.62,i%3?3:6,0,TAU);g.fill()}
  fl(0,0,1.1,0);g.globalAlpha=.6;for(let i=0;i<6;i++){const a=i/6*TAU+PI/6;fl(Math.cos(a)*R*.42,Math.sin(a)*R*.42,.24,a)}g.globalAlpha=1}),
 flash:()=>ctex('flash',256,(g,R)=>{g.fillStyle=rg(g,0,0,0,R,[[0,A(1)],[.12,A(.9)],[.35,A(.3)],[1,A(0)]]);g.fillRect(-R,-R,2*R,2*R);
  for(let i=0;i<16;i++){g.save();g.rotate(i/16*TAU);const L=i%2?R*.6:R*.98;g.fillStyle=lg(g,0,0,0,-L,[[0,A(.9)],[1,A(0)]]);g.beginPath();g.moveTo(-R*.035,0);g.lineTo(0,-L);g.lineTo(R*.035,0);g.closePath();g.fill();g.restore()}})
};

/* =====================================================================
   2) 特效設計表（說明見檔尾 SE.fx.SPEC_DOC）
   ===================================================================== */
const P=o=>Object.assign({c:'glow',a:0,k:0,n:10,s:[.25,.4],e:.4,l:[.6,1],m:'w',b:.08,u:[0,.4],r:.4,g:0,d:0,wob:0,bnc:0,h:[.5,2],sr:.35,bk:.45,sp:2,tw:0,op:1,rad:[1,1.2],w:[1.5,2.2],hy:[.6,2],vu:0,vr:0},o);
const E=[];
// 0 預設：淡淡的速度光影（每個人跑步都有）
E[0]={r:[{w:.8,k:['#ffffff','#e6f4ff'],a:.34,add:.35,core:.45,off:[-.25,1.0,0]}],
 p:[P({md:'t',c:'streak',a:1,k:'#ffffff',n:9,s:[.7,1.0],e:1.2,l:[.18,.3],b:.25,u:[0,0],r:.1,h:[.3,2],sr:.5,al:1,op:.8}),
    P({md:'t',c:'dust',a:1,k:'#fffbe8',n:5,s:[.25,.4],l:[.3,.5],u:[.2,.6],h:[.2,.8],op:.6})]};
E[1]={d:'金色星星沿路灑落、一閃一閃',
 r:[{w:.5,k:[0,1],a:.8,add:.6,core:.75,off:[-.2,1.15,0]}],
 p:[P({c:'star',k:0,n:20,s:[.24,.42],e:.2,l:[.7,1.2],b:.06,u:[.4,1.4],r:.5,g:1.2,sp:4,tw:14,h:[.6,2.1]}),
    P({c:'spark',a:1,k:1,n:24,s:[.3,.55],e:0,l:[.3,.6],b:.04,u:[0,.6],r:.3,tw:20,h:[.4,2.3]}),
    P({c:'dust',a:1,k:0,n:12,s:[.35,.55],l:[.5,.9],r:.6,h:[.3,1.6]}),
    P({md:'a',c:'star',k:0,n:3,m:'o',rad:[1.0,1.3],w:[1.4,2],hy:[.8,2],s:[.28,.38],e:.8,l:[1.6,2.4],tw:8})]};
E[2]={d:'粉紅愛心和泡泡一路飄上天',
 r:[{w:.55,k:[0,1],a:.75,add:.45,core:.55,off:[-.2,1.1,0],wave:{amp:.18,f:6}}],
 p:[P({c:'heart',k:0,n:14,s:[.32,.52],e:.7,l:[.9,1.5],b:.04,u:[.7,1.5],r:.3,wob:1.4,sp:1.2,h:[.6,2]}),
    P({c:'hbub',k:1,n:8,s:[.4,.65],e:1.3,l:[1,1.6],b:.03,u:[.5,1.2],r:.3,wob:1.1,sp:.6}),
    P({c:'bubble',k:1,n:10,s:[.2,.4],e:1.5,l:[.8,1.3],u:[.6,1.3],r:.4,wob:1.2,sp:.3}),
    P({c:'glow',a:1,k:0,n:6,s:[.6,.9],e:.3,l:[.3,.5],r:.2}),
    P({md:'a',c:'heart',k:0,n:3,m:'s',rad:[.8,1],w:[1.5,2],vu:.8,hy:[.2,.6],s:[.3,.42],e:.6,l:[1.6,2.2],sp:0})]};
E[3]={d:'櫻花瓣隨風翻滾飄落',
 r:[{w:.5,k:[0,1],a:.65,add:.35,core:.5,off:[-.2,1.2,0]}],
 p:[P({c:'petal',k:0,n:24,s:[.26,.42],e:.8,l:[1.1,1.9],b:.14,u:[.3,.9],r:.8,g:.7,d:1.2,wob:2.4,sp:5,h:[.6,2.4]}),
    P({c:'petal',k:1,n:6,s:[.22,.34],e:.8,l:[1,1.6],b:.12,u:[.3,.8],r:.8,g:.6,d:1.2,wob:2,sp:4}),
    P({c:'spark',a:1,k:1,n:10,s:[.22,.36],e:0,l:[.3,.5],tw:18}),
    P({md:'a',c:'petal',k:0,n:5,m:'o',rad:[.9,1.2],w:[1,1.6],hy:[.4,2.1],s:[.26,.36],e:.7,l:[1.6,2.4],sp:3})]};
E[4]={d:'彩色糖果、棒棒糖蹦蹦跳跳撒出來',
 r:[{w:.55,k:[0,1,2],a:.8,add:.25,core:.45,off:[-.2,1.1,0]}],
 p:[P({c:'candy',k:[0,1,2],n:12,s:[.38,.52],e:.9,l:[1,1.5],b:.08,u:[3,5],r:1.2,g:12,bnc:1,sp:8,h:[1,2]}),
    P({c:'lolly',k:[0,1,2],n:5,s:[.4,.55],e:.9,l:[1,1.5],b:.08,u:[3,5],r:1.2,g:12,bnc:1,sp:7,h:[1,2]}),
    P({c:'spark',a:1,k:2,n:10,s:[.3,.5],e:0,l:[.25,.45],tw:16}),
    P({md:'a',c:'candy',k:[0,1,2],n:3,m:'o',rad:[1,1.2],w:[1.6,2.2],hy:[.8,1.9],s:[.34,.42],e:.8,l:[1.6,2.2],sp:3})]};
E[5]={d:'音符一顆顆跳起來，拖尾像五線譜在跳舞',
 r:[{w:.42,k:[0,1],a:.8,add:.45,core:.55,off:[-.2,1.1,0],wave:{amp:.38,f:9}},{w:.12,k:[1,1],a:.5,add:.6,core:0,off:[-.2,.75,0],wave:{amp:.38,f:9}}],
 p:[P({c:'note',k:0,n:11,s:[.42,.58],e:.8,l:[.8,1.2],b:.04,u:[3,4.5],r:.4,g:7,sp:2,h:[.8,1.8]}),
    P({c:'note2',k:0,n:6,s:[.48,.62],e:.8,l:[.8,1.2],b:.04,u:[3,4.5],r:.4,g:7,sp:2}),
    P({c:'note',k:1,n:4,s:[.35,.45],e:.8,l:[.7,1],b:.04,u:[3,4],r:.4,g:7,sp:2}),
    P({c:'spark',a:1,k:0,n:12,s:[.3,.5],e:0,l:[.25,.45],tw:16}),
    P({md:'a',c:'note',k:0,n:2.5,m:'s',rad:[.8,1],w:[1.2,1.8],vu:.9,hy:[.4,.8],s:[.36,.46],e:.7,l:[1.6,2.2],sp:0})]};
E[6]={d:'雪花和冰晶碎片在身邊狂風亂舞',
 r:[{w:.6,k:[0,1],a:.8,add:.6,core:.75,off:[-.2,1.2,0]}],
 p:[P({c:'snow',k:[0,1],n:18,s:[.3,.52],e:.5,l:[.8,1.4],b:.12,u:[0,.6],r:.9,d:.8,sp:3,wob:1}),
    P({c:'shard',k:0,n:10,s:[.32,.46],e:.6,l:[.5,.8],b:.3,u:[0,1],r:1.4,sp:6}),
    P({c:'dust',a:1,k:1,n:14,s:[.3,.5],l:[.4,.8],r:.8}),
    P({c:'glow',a:1,k:0,n:6,s:[.7,1],e:.3,l:[.3,.5]}),
    P({md:'a',c:'snow',k:[0,1],n:4,m:'o',rad:[1,1.25],w:[2,2.6],hy:[.4,2],s:[.3,.42],e:.7,l:[1.4,2],sp:2})]};
E[7]={d:'一條又寬又亮的彩虹跟著跑，星星換顏色閃',
 r:[{w:1.05,mode:4,a:.92,add:.15,core:0,off:[-.1,1.2,0],ao:{r:.95,w:2.2,h:1.2,life:.8}}],
 p:[P({c:'star',k:'rb',n:16,s:[.3,.46],e:.3,l:[.7,1.1],b:.05,u:[.4,1.2],r:.5,g:1,sp:3,tw:14}),
    P({c:'cross',k:'rb',n:10,s:[.32,.5],e:.2,l:[.5,.8],tw:18,sp:0}),
    P({c:'spark',a:1,k:'#ffffff',n:16,s:[.3,.5],e:0,l:[.25,.45],tw:20}),
    P({c:'glow',a:1,k:'rb',n:8,s:[.7,1],e:.3,l:[.3,.5]})],
 x:{ground:{tx:'soft',k:'rb',r:1.6,a:.55,add:1}}};
E[8]={d:'閃電劈啪劈啪繞著身體，電球高速環繞',
 r:[{w:.6,k:[0,1],mode:1,a:.95,add:.8,core:1,jit:.28,off:[-.2,1.25,0]},{w:.32,k:[1,1],mode:1,a:.85,add:.9,core:1,jit:.38,off:[-.2,.6,0]}],
 p:[P({c:'bolt',k:0,n:14,s:[.5,.75],e:1,l:[.12,.22],b:0,u:[0,0],r:0,sr:1.1,h:[.2,2.6],sp:0}),
    P({c:'bolt',k:1,n:8,s:[.45,.65],e:1,l:[.12,.2],b:0,u:[0,0],r:0,sr:1.2,h:[.2,2.6],sp:0}),
    P({c:'spark',a:1,k:1,n:22,s:[.3,.5],e:0,l:[.15,.3],r:2,tw:24}),
    P({c:'glow',a:1,k:1,n:5,s:[1.4,1.9],e:.6,l:[.08,.16],sr:.8,h:[.6,2]}),
    P({c:'glow',a:1,k:0,n:3,m:'o',rad:[1.15,1.25],w:[6,7],hy:[.7,2],s:[.6,.7],e:1,l:[1,1.4],op:.95})],
 x:{ground:{tx:'soft',k:1,r:1.6,a:.6,add:1}}};
E[9]={d:'背後長出燃燒的火焰翅膀，火星往上竄',
 r:[{w:.75,k:[1,0],mode:2,a:.92,add:.75,core:.8,off:[-.3,1.2,0]}],
 p:[P({c:'flame',k:0,n:24,s:[.55,.85],e:.1,l:[.35,.6],b:.2,u:[1.5,3],r:.4,h:[.4,2],sp:.5}),
    P({c:'flame',a:1,k:1,n:12,s:[.32,.5],e:.1,l:[.3,.5],b:.2,u:[1.5,3],r:.4,h:[.4,2],sp:.5}),
    P({c:'ember',a:1,k:1,n:18,s:[.14,.24],e:.3,l:[.6,1.1],u:[1,3],r:1,tw:10}),
    P({md:'a',c:'flame',a:1,k:0,n:6,m:'s',rad:[.5,.7],w:[2,3],vu:1.6,hy:[.2,.5],s:[.4,.55],e:.1,l:[.6,.9],sp:0})],
 x:{wings:{tx:'wingF',k:0,add:0,size:3,y:1.35,a:.95},ground:{tx:'soft',k:0,r:1.6,a:.6,add:1}}};
E[10]={d:'三條會飄動的極光緞帶，像北極的天空',
 r:[{w:.95,k:[0,1],mode:3,a:.75,add:.7,core:.4,off:[-.3,1.9,0],wave:{amp:.4,f:3,ph:0},ao:{r:1.05,w:2.2,h:1.5,life:.9}},
    {w:.75,k:[1,2],mode:3,a:.7,add:.7,core:.35,off:[-.3,1.2,.3],wave:{amp:.35,f:3.5,ph:2},ao:{r:.95,w:-2.6,h:.8,ph:2,life:.9}},
    {w:.6,k:[2,0],mode:3,a:.65,add:.7,core:.3,off:[-.3,.6,-.3],wave:{amp:.3,f:4,ph:4}}],
 p:[P({c:'spark',a:1,k:[0,1,2],n:18,s:[.3,.5],e:0,l:[.3,.6],tw:16}),
    P({c:'dust',a:1,k:0,n:12,s:[.35,.55],l:[.5,.9],r:.5}),
    P({c:'cross',k:[0,1,2],n:6,s:[.3,.45],e:.2,l:[.6,.9],tw:10,sp:0})],
 x:{ground:{tx:'soft',k:0,r:1.6,a:.55,add:1}}};
E[11]={d:'身後不停「砰！」炸開三色煙火',
 r:[{w:.45,k:[0,1,2],a:.8,add:.6,core:.8,off:[-.2,1.1,0]}],
 p:[P({c:'spark',a:1,k:[0,1,2],boom:{ev:.34,cnt:30,spd:[3.4,5.2],one:1},s:[.45,.65],e:.1,l:[.6,.95],g:3,d:1.6,h:[2,3.2],bk:1.6,tw:12}),
    P({c:'cross',k:[0,1,2],boom:{ev:.34,cnt:14,spd:[2.6,4.2],one:1},s:[.36,.5],tw:10,e:.2,l:[.7,1],g:3,d:1.6,h:[2,3.2],bk:1.6,sp:4}),
    P({c:'ember',a:1,k:1,n:14,s:[.14,.22],e:.3,l:[.3,.5],u:[3,5],r:.3}),
    P({md:'a',c:'spark',a:1,k:[0,1,2],boom:{ev:.9,cnt:14,spd:[1.6,2.4],one:1},s:[.3,.42],e:.1,l:[.6,.9],g:2,d:1.6,h:[2.4,3],sr:.3})],
 x:{ground:{tx:'soft',k:1,r:1.6,a:.55,add:1}}};
E[12]={d:'閃亮寶石和冰晶旋轉，折射出稜鏡彩光',
 r:[{w:.62,k:[0,1,2,0],a:.8,add:.6,core:.8,off:[-.2,1.3,0]},{w:.36,mode:4,a:.5,add:.6,off:[-.2,.7,0]}],
 p:[P({c:'gem',k:[0,1],n:12,s:[.36,.52],e:.6,l:[.8,1.2],b:.1,u:[.5,1.5],r:.6,g:1,sp:4}),
    P({c:'shard',k:[0,1,2],n:10,s:[.32,.46],e:.6,l:[.6,1],b:.12,u:[0,1],r:.8,sp:7}),
    P({c:'cross',k:2,n:10,s:[.35,.55],e:.2,l:[.4,.7],tw:18,sp:0}),
    P({c:'spark',a:1,k:2,n:14,s:[.45,.75],e:0,l:[.2,.4]}),
    P({md:'a',c:'gem',k:[0,1],n:3,m:'o',rad:[1.05,1.15],w:[1.1,1.3],hy:[1.2,1.5],s:[.34,.42],e:.9,l:[2.2,2.8],sp:1.5})],
 x:{ground:{tx:'soft',k:0,r:1.6,a:.55,add:1}}};
E[13]={d:'腳下熔岩裂開，岩漿火球一路噴發',
 r:[{w:.9,k:[1,0],mode:2,a:.95,add:.6,core:.7,off:[-.3,.9,0]},{w:.42,k:[1,1],mode:2,a:.75,add:.8,core:.6,off:[-.3,1.8,0]}],
 p:[P({c:'flame',k:0,n:22,s:[.6,.95],e:.1,l:[.4,.7],b:.2,u:[1.5,3],r:.4,h:[.2,1.8],sp:.4}),
    P({c:'flame',a:1,k:1,n:10,s:[.5,.7],e:.1,l:[.3,.5],b:.2,u:[1.5,3],r:.4,h:[.2,1.8],sp:.4}),
    P({c:'ember',a:1,k:[0,1],n:24,s:[.14,.24],e:.3,l:[.7,1.2],u:[2,5],r:1.4,g:4,bnc:1,tw:8}),
    P({c:'smoke',k:'#9a6a58',n:4,s:[.5,.75],e:2,l:[.8,1.2],b:.05,u:[.8,1.6],r:.3,h:[1.4,2.4],op:.32,sp:.6}),
    P({c:'ember',a:1,k:[0,1],boom:{ev:.7,cnt:22,spd:[4,7],up:1},s:[.2,.32],e:.4,l:[.8,1.2],g:9,bnc:1,h:[.2,.4],bk:.8}),
    P({c:'glow',a:1,k:0,n:6,s:[1,1.4],e:.4,l:[.3,.5],h:[.2,1]}),
    P({md:'a',c:'ember',a:1,k:[0,1],n:8,m:'s',rad:[.6,.9],w:[1.5,2.5],vu:1.8,hy:[0,.3],s:[.16,.24],e:.3,l:[.8,1.2],tw:8})],
 x:{ground:{tx:'crack',k:0,r:2.1,spin:.25,a:.95,add:1}}};
E[14]={d:'青紫色魂火繞圈圈，可愛小幽靈跟著飄',
 r:[{w:.5,k:[0,1],a:.85,add:.8,core:.8,off:[-.2,1.3,0],hel:{r:.6,w:9,ph:0},ao:{r:1,w:2.6,h:1.2,life:.8}},{w:.5,k:[1,0],a:.85,add:.8,core:.8,off:[-.2,1.3,0],hel:{r:.6,w:9,ph:PI},ao:{r:1,w:2.6,h:1.2,ph:PI,life:.8}}],
 p:[P({c:'flame',a:1,k:[0,1],n:6,m:'o',rad:[1.15,1.35],w:[2.5,3.2],hy:[.6,2],s:[.55,.75],e:.6,l:[1.2,1.8],sp:0}),
    P({c:'ghost',k:[0,1],n:5,s:[.48,.62],e:.8,l:[1.1,1.7],b:0,u:[.6,1.2],wob:1.6,sp:.4,h:[.8,2]}),
    P({c:'spark',a:1,k:0,n:14,s:[.3,.5],e:0,l:[.3,.5],tw:18}),
    P({c:'smoke',a:1,k:1,n:6,s:[.6,.9],e:1.8,l:[.6,.9],u:[.4,.8],op:.6})],
 x:{ground:{tx:'magic',k:1,r:2.0,spin:-.5,a:.7,add:1}}};
E[15]={d:'身邊捲起小龍捲風，風帶和落葉螺旋往上',
 r:[{w:.42,k:[0,1],a:.8,add:.7,core:.6,off:[-.2,.6,0],hel:{r:.9,w:10,ph:0},ao:{r:.9,w:5,h:.6,life:.5}},
    {w:.4,k:[1,0],a:.75,add:.7,core:.6,off:[-.2,1.4,0],hel:{r:1.0,w:10,ph:2.1},ao:{r:1.1,w:5,h:1.4,ph:2,life:.5}},
    {w:.36,k:[0,1],a:.7,add:.7,core:.6,off:[-.2,2.2,0],hel:{r:1.1,w:10,ph:4.2}}],
 p:[P({c:'swirl',a:1,k:[0,1],n:20,m:'s',rad:[.4,.7],vr:.8,w:[6,9],vu:2.5,hy:[0,.3],s:[.55,.85],e:1.2,l:[.8,1.2],sp:4,op:.9}),
    P({c:'dust',a:1,k:1,n:18,m:'s',rad:[.5,.8],vr:.6,w:[5,8],vu:2.2,hy:[0,.5],s:[.3,.5],l:[.8,1.2]}),
    P({c:'smoke',k:'#eef8ff',n:8,m:'s',rad:[.4,.6],vr:.7,w:[4,6],vu:1.5,hy:[0,.3],s:[.5,.8],e:1.8,l:[.8,1.2],op:.55}),
    P({c:'leaf',k:'#8ad06a',n:6,m:'s',rad:[.6,.9],vr:.5,w:[5,7],vu:2,hy:[0,.5],s:[.26,.36],e:.8,l:[1,1.4],sp:6})],
 x:{ground:{tx:'shock',k:0,r:2.0,spin:3,a:.75,add:1}}};
E[16]={d:'頭上金色光環、金幣叮叮噹噹撒滿地',
 r:[{w:.7,k:[0,1],a:.92,add:.5,core:.8,off:[-.2,1.15,0]},{w:.32,k:[1,1],a:.75,add:.8,core:.8,off:[-.2,2.2,0]}],
 p:[P({c:'coin',k:0,n:13,s:[.36,.5],e:.8,l:[.8,1.2],b:.08,u:[3,4.5],r:.8,g:9,bnc:1,sp:6,h:[1,2]}),
    P({c:'star',k:[0,1],n:12,s:[.28,.42],e:.3,l:[.6,1],u:[.4,1],g:.5,tw:14,sp:3}),
    P({c:'spark',a:1,k:1,n:22,s:[.35,.55],e:0,l:[.25,.45],tw:18}),
    P({c:'glow',a:1,k:0,n:8,s:[.7,1],e:.3,l:[.3,.5]}),
    P({md:'a',c:'coin',k:0,n:2.5,m:'o',rad:[1.05,1.2],w:[1.8,2.2],hy:[.9,1.6],s:[.3,.38],e:.9,l:[1.6,2.2],sp:3})],
 x:{halo:{y:3.05,r:.68,k:0},ground:{tx:'magic',k:0,r:2.1,spin:.4,a:.8,add:1},gyro:{n:1,r:1.5,k:[1]}}};
E[17]={d:'腳下轉著一整個銀河，星塵被吸進漩渦',
 r:[{w:.72,k:[0,1],a:.88,add:.7,core:.6,off:[-.2,1.2,0]},{w:.4,k:[1,2],a:.8,add:.8,core:.8,off:[-.2,1.2,0],hel:{r:.5,w:7}}],
 p:[P({c:'dust',a:1,k:[0,1,2],n:22,m:'i',rad:[1.8,2.4],w:[2,3],hy:[.1,.5],s:[.3,.5],e:.4,l:[1,1.4]}),
    P({c:'star',k:2,n:10,s:[.26,.4],e:.2,l:[.6,1],tw:16,sp:2,u:[.3,.8]}),
    P({c:'spark',a:1,k:[0,1],n:18,s:[.35,.55],e:0,l:[.3,.5],tw:16}),
    P({c:'glow',a:1,k:0,n:6,s:[.8,1.2],e:.3,l:[.3,.5]}),
    P({c:'moon',k:2,n:2,s:[.34,.42],e:.8,l:[.8,1.2],u:[.6,1.2],sp:1}),
    P({md:'a',c:'star',k:[1,2],n:3,m:'o',rad:[1,1.2],w:[2,2.6],hy:[.8,1.8],s:[.26,.34],e:.8,l:[1.4,2],tw:10})],
 x:{disk:{tx:'galaxy',k:0,r:2.5,spin:1.2,a:.95,add:0},ground:{tx:'soft',k:1,r:2.4,a:.8,add:1},gyro:{n:1,r:1.5,k:[1]}}};
E[18]={d:'潔白天使翅膀＋天使光環，金色光柱從天而降',
 r:[{w:.85,k:[0,1],a:.92,add:.5,core:1,off:[-.3,1.5,0]},{w:.5,k:[1,0],a:.75,add:.7,core:.8,off:[-.3,.7,0]}],
 p:[P({c:'feather',k:'#ffffff',n:13,s:[.42,.62],e:.8,l:[1.2,2],b:.1,u:[.3,.9],r:.8,g:.5,d:1,wob:2,sp:2,h:[1,2.6]}),
    P({c:'spark',a:1,k:1,n:24,s:[.35,.6],e:0,l:[.3,.5],tw:20}),
    P({c:'glow',a:1,k:1,n:6,s:[.6,.9],e:.3,l:[.3,.5]}),
    P({c:'cross',k:1,n:9,s:[.32,.5],e:.2,l:[.5,.8],tw:14,sp:0}),
    P({c:'spark',a:1,k:1,n:14,m:'s',rad:[.9,1.1],w:[2,3],vu:5,hy:[0,.5],s:[.3,.45],e:.2,l:[1.2,1.8]}),
    P({md:'a',c:'feather',k:0,n:2.5,m:'o',rad:[1.05,1.2],w:[1,1.4],hy:[.4,1.8],s:[.36,.46],e:.8,l:[1.8,2.4],sp:1})],
 x:{wings:{tx:'wingA',k:0,add:0,size:3.2,y:1.35,a:1},halo:{y:3.05,r:.68,k:1},pillar:{k:1,r:1.45,h:11,a:.75},ground:{tx:'magic',k:1,r:2.4,spin:.35,a:.85,add:1},gyro:{n:2,r:1.7,k:[1,0]},flash:{ev:1.6,k:1,size:4.5}}};
E[19]={d:'腳下開出黑洞，四周星光全被吸進去',
 r:[{w:.85,k:[1,0],a:.95,add:.3,core:.9,off:[-.2,1.2,0]},{w:.45,k:[2,1],a:.85,add:.8,core:.9,off:[-.2,1.3,0],hel:{r:.55,w:8},ao:{r:1,w:3,h:1.2,life:.7}}],
 p:[P({c:'dust',a:1,k:[1,2],n:30,m:'i',rad:[2.2,2.8],w:[1.5,2.2],hy:[.1,2.4],s:[.3,.5],e:.3,l:[1,1.5]}),
    P({c:'spark',a:1,k:2,n:14,m:'i',rad:[2,2.6],w:[1.8,2.4],hy:[.3,2],s:[.4,.6],e:.2,l:[.9,1.3]}),
    P({c:'star',k:[1,2],n:8,s:[.28,.42],e:.2,l:[.6,1],tw:14,sp:3,u:[.3,.8]}),
    P({c:'smoke',k:1,n:5,s:[.5,.8],e:1.8,l:[.7,1],u:[.3,.8],op:.4,sp:.8}),
    P({c:'bolt',k:1,n:5,s:[.5,.7],e:1,l:[.1,.18],b:0,u:[0,0],r:0,sr:1.3,h:[.3,2.5],sp:0}),
    P({c:'spark',a:1,k:1,n:12,m:'s',rad:[.8,1],w:[-3,-2],vu:5,hy:[0,.4],s:[.3,.45],e:.2,l:[1.2,1.8]})],
 x:{disk:{tx:'vortex',k:'#ffffff',r:2.6,spin:-2.2,a:1,add:0},ground:{tx:'halo',k:1,r:2.5,spin:.6,a:.85,add:1},pillar:{k:1,r:1.25,h:11,a:.75},gyro:{n:3,r:1.8,k:[1,2,1]},flash:{ev:2,k:1,size:4}}};
E[20]={d:'彩虹光柱＋三圈彩虹光環＋彩虹翅膀，全部一起發光',
 r:[{w:1.15,mode:4,a:.92,add:.35,off:[-.2,1.2,0],ao:{r:1.05,w:2.4,h:1.4,life:.9}},{w:.5,k:[1,1],a:.9,add:.9,core:1,off:[-.2,1.3,0],hel:{r:.75,w:8}},{w:.5,k:['rb'],a:.85,add:.8,core:.7,off:[-.2,1.3,0],hel:{r:.75,w:8,ph:PI},ao:{r:1.15,w:-2.8,h:.8,life:.9}}],
 p:[P({c:'star',k:'rb',n:16,s:[.3,.48],e:.3,l:[.6,1],u:[.4,1.4],g:1,tw:14,sp:3}),
    P({c:'cross',k:'rb',n:12,s:[.35,.55],e:.2,l:[.5,.8],tw:18,sp:0}),
    P({c:'spark',a:1,k:1,n:28,s:[.4,.65],e:0,l:[.3,.5],tw:20}),
    P({c:'glow',a:1,k:'rb',n:6,s:[.6,.9],e:.3,l:[.3,.5]}),
    P({c:'spark',a:1,k:'rb',boom:{ev:.5,cnt:22,spd:[3,5]},s:[.35,.5],e:.1,l:[.6,.9],g:2.5,d:1.5,h:[2.2,3.2],bk:1.4}),
    P({c:'gem',k:'rb',n:5,s:[.34,.46],e:.6,l:[.8,1.1],u:[.6,1.4],g:1,sp:4}),
    P({c:'spark',a:1,k:'rb',n:16,m:'s',rad:[1,1.2],w:[2.5,3.2],vu:6,hy:[0,.4],s:[.32,.48],e:.2,l:[1.1,1.6]}),
    P({md:'a',c:'star',k:'rb',n:3,m:'o',rad:[1.05,1.25],w:[2,2.6],hy:[.6,2],s:[.3,.38],e:.8,l:[1.4,2],tw:10})],
 x:{pillar:{k:'rb',r:1.55,h:12,a:.8},gyro:{n:3,r:1.95,k:['rb','rb','rb']},halo:{y:3.05,r:.72,k:'rb'},ground:{tx:'magic',k:'rb',r:2.6,spin:.5,a:.9,add:1},wings:{tx:'wingA',k:'rb',add:0,size:3.3,y:1.35,a:.95},flash:{ev:1.25,k:1,size:5.5,shock:1}}};
// 21 聖誕彩燈（活動限定・史詩）：主角＝一串會閃的紅綠金白燈泡沿路拉出＋雪花＋小禮物盒拋出彈跳＋地面雪花陣；
//   寵物＝繞身體的彩燈串（螺旋燈串像聖誕樹，兩組交替閃）＋飄雪；孵化＝禮物盒炸開彩帶＋鈴鐺。md:'b' 的粒子只在孵化爆發出現。
E[21]={d:'一串紅綠金白小燈泡一路拉出來，小禮物蹦蹦跳，腳下轉著雪花陣',
 r:[{w:.13,k:['#1d5e30','#1d5e30'],deep:0,a:.95,add:0,core:0,off:[-.35,.95,0]},
    {w:.5,k:[0,1,2],a:.5,add:.75,core:.6,off:[-.25,1.55,0],wave:{amp:.28,f:5},ao:{r:1.2,w:1.5,h:1.5,life:.9}}],
 p:[P({md:'t',c:'bulb',k:[0,1,2,3],n:11,s:[.48,.56],e:.85,l:[.9,1.2],b:0,u:[0,0],r:0,sr:.04,bk:.35,h:[.8,.86],tw:9,sp:0,ro:[-.25,.25]}),
    P({c:'snow',k:'#ffffff',n:12,s:[.26,.42],e:.6,l:[1,1.6],b:.06,u:[.3,.9],r:.6,g:.4,d:1,wob:1.4,sp:2,h:[.6,2.4]}),
    P({c:'gift',k:[0,1,2],n:4,s:[.44,.56],e:.9,l:[1.1,1.6],b:.08,u:[3.5,5.5],r:1.2,g:12,bnc:1,sp:5,h:[1,1.8],ro:[-.3,.3]}),
    P({c:'spark',a:1,k:[2,3],n:14,s:[.3,.5],e:0,l:[.25,.45],tw:18}),
    P({c:'glow',a:1,k:[0,1,2],n:6,s:[.6,.9],e:.3,l:[.3,.5]}),
    P({md:'a',c:'bulb',k:[0,1,2,3],n:3,m:'o',rad:[1.15,1.25],w:[1.2,1.6],hy:[.4,1.8],s:[.3,.36],e:.9,l:[1.8,2.4],tw:7,ro:[-.2,.2]}),
    P({md:'a',c:'snow',k:'#ffffff',n:3,m:'s',rad:[.8,1],w:[1,1.5],vu:.7,hy:[.1,.4],s:[.24,.32],e:.6,l:[1.6,2.2],sp:1.5}),
    P({md:'b',c:'confetti',k:[0,1,2,3],n:1,s:[.4,.56],e:.8,l:[1.2,2],tw:0,sp:8}),
    P({md:'b',c:'bell',k:2,n:1,s:[.5,.62],e:.8,l:[1.2,1.8],sp:3}),
    P({md:'b',c:'gift',k:[0,1,2],n:1,s:[.5,.62],e:.8,l:[1.2,1.8],sp:4})],
 x:{ground:{tx:'snowring',k:'#d6f0ff',r:2.15,spin:.35,a:.95,add:1},lights:{n:16,r:1.05,y0:.3,y1:2.3,turns:1.75}},bx:{gift:1}};

/* R9：7 種自然元素神話（22–28）。除了粒子、拖尾、光柱，另有兩樣招牌：
   sp（spirit）＝主角背後飛著一隻巨大的元素守護獸（art/fx_sp*.webp）
   wk（wake）  ＝跑過的路上一路冒出元素奇景（art/fx_pr*.webp；1 個網格、1 draw call）。sky=1 從天上劈下來 */
E[22]={d:'火鳳凰張開翅膀跟著飛，腳下一路噴出火柱和岩漿',
 r:[{w:1.25,mode:2,k:[1,0,3],a:.95,add:.7,core:.9,off:[-.3,1.3,0]},{w:.6,mode:2,k:[2,0],a:.9,add:.8,core:.9,off:[-.3,1.3,0],hel:{r:.8,w:9},ao:{r:1.05,w:3,h:1.2,life:.8}},{w:.6,mode:2,k:[1,0],a:.9,add:.8,core:.9,off:[-.3,1.3,0],hel:{r:.8,w:9,ph:PI}}],
 p:[P({c:'flame',a:1,k:[0,1],n:26,s:[.6,1],e:.3,l:[.45,.8],b:.1,u:[1.6,3.2],r:.7,sp:.6,h:[.2,1.6]}),
    P({c:'ember',a:1,k:[1,2],n:26,s:[.25,.42],e:.1,l:[.7,1.3],b:.08,u:[2,4],r:1.4,wob:2,tw:12}),
    P({c:'rock',k:3,n:6,s:[.32,.5],e:.6,l:[.8,1.2],b:.1,u:[5,7.5],r:2,g:14,bnc:1,sp:8,h:[.2,.6]}),
    P({c:'smoke',k:'#5a3a34',n:5,s:[.6,.9],e:1.8,l:[.7,1.1],u:[1.2,2],op:.35}),
    P({c:'ember',a:1,k:[0,1],boom:{ev:.55,cnt:24,spd:[4,7],up:1},s:[.4,.6],e:.1,l:[.6,1],g:7,h:[.3,.6],bk:1.6}),
    P({md:'a',c:'flame',a:1,k:[0,1],n:6,m:'o',rad:[1.05,1.25],w:[2,2.8],hy:[.3,1.8],s:[.45,.65],e:.5,l:[1,1.5]})],
 x:{sp:{i:0,size:6.4},wk:{i:0,w:3.1,h:3.9,ev:1.5,life:.95},ground:{tx:'crack',k:0,r:2.8,spin:.3,a:1,add:1},pillar:{k:0,r:1.6,h:12,a:.75},gyro:{n:2,r:1.95,k:[1,0]},flash:{ev:1.1,k:1,size:5,shock:1,sk:0}}};
E[23]={d:'海浪大鯨魚陪你衝，路邊噴出一道道大水柱',
 r:[{w:1.35,k:[1,0,1],a:.92,add:.35,core:.8,off:[-.3,1.1,0],wave:{amp:.45,f:6},ao:{r:1.05,w:2.4,h:1.1,life:.9}},{w:.6,k:[2,0],a:.85,add:.5,core:1,off:[-.3,1.5,0],hel:{r:.85,w:7}},{w:.6,k:[0,2],a:.85,add:.5,core:1,off:[-.3,1.5,0],hel:{r:.85,w:7,ph:PI}}],
 p:[P({c:'drop',k:[0,1],n:26,s:[.28,.46],e:.6,l:[.7,1.1],b:.1,u:[4,7],r:1.8,g:13,bnc:1,h:[.2,1],ro:[-.3,.3]}),
    P({c:'bubble',k:[0,2],n:16,s:[.35,.75],e:1.3,l:[.9,1.5],b:.04,u:[.8,1.8],r:.7,wob:1.6}),
    P({c:'dust',a:1,k:2,n:16,s:[.35,.6],l:[.4,.7],r:1,h:[.1,1]}),
    P({c:'spark',a:1,k:2,n:14,s:[.35,.55],e:0,l:[.25,.45],tw:18}),
    P({c:'drop',k:[0,1,2],boom:{ev:.6,cnt:22,spd:[4,6.5],up:1},s:[.3,.46],e:.5,l:[.7,1.1],g:11,h:[.2,.5],bk:1.8}),
    P({c:'swirl',a:1,k:1,n:8,m:'s',rad:[.9,1.2],w:[5,7],vu:2,hy:[0,.3],s:[.6,.9],e:1.2,l:[.8,1.2],sp:3}),
    P({md:'a',c:'bubble',k:[0,2],n:5,m:'s',rad:[.8,1.1],w:[1.5,2.2],vu:1,hy:[.1,.5],s:[.26,.42],e:1.1,l:[1.4,2]})],
 x:{sp:{i:1,size:6.2},wk:{i:1,w:3.6,h:3.5,ev:1.6,life:1},ground:{tx:'ripple',k:0,r:2.9,spin:-.35,a:.95,add:1},pillar:{k:0,r:1.6,h:12,a:.7},gyro:{n:2,r:1.95,k:[2,0]},flash:{ev:1.4,k:2,size:4.6,shock:1}}};
E[24]={d:'閃電飛龍咆哮，天上的大閃電一路劈在你身後',
 r:[{w:.95,mode:1,k:[0,1],a:1,add:.9,core:1,jit:.55,off:[-.3,1.2,0]},{w:.6,mode:1,k:[1,2],a:.95,add:.9,core:1,jit:.5,off:[-.3,1.8,0],hel:{r:.7,w:12},ao:{r:1.1,w:5,h:1.2,life:.5}},{w:.6,mode:1,k:[0,2],a:.95,add:.9,core:1,jit:.5,off:[-.3,.7,0],hel:{r:.7,w:12,ph:PI}}],
 p:[P({c:'bolt',k:[0,1],n:24,s:[.7,1.15],e:1,l:[.1,.2],b:0,u:[0,0],r:0,sr:1.7,h:[.2,3],sp:0,ro:[-.5,.5]}),
    P({c:'spark',a:1,k:[0,2],n:34,s:[.4,.75],e:0,l:[.15,.35],b:.05,r:2.4,tw:30}),
    P({c:'smoke',k:'#6a5a9a',n:6,s:[.8,1.2],e:1.6,l:[.6,1],h:[2.6,3.4],u:[0,.2],op:.45}),
    P({c:'glow',a:1,k:1,n:7,s:[1,1.5],e:.4,l:[.15,.3]}),
    P({c:'ember',a:1,k:[0,1],n:10,m:'o',rad:[1.5,1.8],w:[7,10],hy:[.4,2.4],s:[.4,.6],e:.8,l:[.7,1.1]}),
    P({c:'spark',a:1,k:0,boom:{ev:.4,cnt:20,spd:[5,8]},s:[.4,.6],e:0,l:[.3,.5],h:[.2,.5],bk:2}),
    P({md:'a',c:'bolt',k:[0,1],n:6,s:[.45,.65],e:1,l:[.1,.18],r:0,sr:.7,h:[.4,2.2],sp:0})],
 x:{sp:{i:2,size:6.4},wk:{i:2,w:4.2,h:12,ev:1.7,life:.5,sky:1},ground:{tx:'storm',k:0,r:2.9,spin:1.1,a:1,add:1},pillar:{k:1,r:1.4,h:12,a:.65},gyro:{n:3,r:1.95,k:[0,1,0]},flash:{ev:.75,k:0,size:5.5,shock:1}}};
E[25]={d:'冰晶雪狼一起奔跑，路上咻咻長出巨大冰柱',
 r:[{w:1.15,k:[0,2],a:.92,add:.5,core:.9,off:[-.3,1.2,0]},{w:.55,mode:3,k:[1,0],a:.85,add:.7,core:.6,off:[-.3,1.9,0],wave:{amp:.3,f:5},ao:{r:1.1,w:2.2,h:1.4,life:.9}},{w:.5,k:[2,0],a:.8,add:.6,core:.9,off:[-.3,.6,0]}],
 p:[P({c:'snow',k:[0,2],n:28,s:[.34,.66],e:.5,l:[.9,1.5],b:.12,u:[.2,1.2],r:1.6,d:.7,sp:3,wob:1.4,h:[.3,3]}),
    P({c:'chunk',k:[0,1],n:10,s:[.28,.48],e:.7,l:[.8,1.2],b:.1,u:[4,6.5],r:2,g:13,bnc:1,sp:7,h:[.2,.6]}),
    P({c:'shard',k:0,n:14,s:[.36,.6],e:.5,l:[.4,.7],b:.25,r:2.4,sp:6}),
    P({c:'spark',a:1,k:2,n:26,s:[.35,.6],e:0,l:[.3,.5],tw:20}),
    P({c:'smoke',a:1,k:0,n:7,s:[.8,1.2],e:1.7,l:[.6,1],h:[.1,.5],op:.5}),
    P({c:'shard',k:[0,2],boom:{ev:.65,cnt:18,spd:[4,6.5],up:1},s:[.34,.5],e:.4,l:[.5,.9],g:7,sp:8,h:[.3,.6],bk:1.8}),
    P({md:'a',c:'snow',k:[0,2],n:5,m:'o',rad:[1.05,1.3],w:[1.8,2.4],hy:[.3,2],s:[.3,.46],e:.7,l:[1.4,2],sp:2})],
 x:{sp:{i:3,size:6},wk:{i:3,w:3.2,h:3.5,ev:1.4,life:1.15},ground:{tx:'snowring',k:0,r:2.9,spin:.4,a:1,add:1},pillar:{k:0,r:1.6,h:12,a:.7},gyro:{n:2,r:1.95,k:[2,0]},flash:{ev:1.3,k:2,size:4.8,shock:1}}};
E[26]={d:'旋風大鷹展翅，身後捲起一排排龍捲風',
 r:[{w:.8,k:[0,1],a:.85,add:.6,core:.9,off:[-.2,.6,0],hel:{r:1.1,w:12},ao:{r:1,w:6,h:.6,life:.5}},{w:.8,k:[2,1],a:.85,add:.6,core:.9,off:[-.2,1.4,0],hel:{r:1.25,w:12,ph:2.1},ao:{r:1.15,w:6,h:1.5,ph:2,life:.5}},{w:.8,k:[1,0],a:.85,add:.6,core:.9,off:[-.2,2.3,0],hel:{r:1.4,w:12,ph:4.2}}],
 p:[P({c:'swirl',a:1,k:[0,1,2],n:14,m:'s',rad:[1.9,2.4],vr:.9,w:[8,12],vu:3.2,hy:[0,.3],s:[.5,.8],e:1.3,l:[.8,1.2],sp:5}),
    P({c:'streak',a:1,k:1,n:18,s:[.9,1.5],e:1.2,l:[.2,.4],b:.35,u:[0,0],r:.2,h:[.2,3.2],sr:1.4,al:1}),
    P({c:'feather',k:'#ffffff',n:3,m:'s',rad:[2.5,3],vr:.4,w:[4,6],vu:2.2,hy:[0,.6],s:[.4,.6],e:.8,l:[1.1,1.6],sp:4}),
    P({c:'leaf',k:'#6fcf8a',n:3,m:'s',rad:[2.5,3],vr:.4,w:[5,7],vu:2.4,hy:[0,.6],s:[.3,.44],e:.8,l:[1,1.5],sp:6}),
    P({c:'smoke',k:'#eafcff',n:6,s:[.7,1.1],e:1.9,l:[.6,1],h:[.1,.6],r:1,op:.5}),
    P({md:'a',c:'swirl',a:1,k:[0,1],n:5,m:'s',rad:[.6,.9],w:[4,6],vu:1.4,hy:[0,.3],s:[.4,.6],e:1.1,l:[1,1.4],sp:4})],
 x:{sp:{i:4,size:6.6},wk:{i:4,w:3.4,h:4,ev:1.7,life:1.1,spin:1},ground:{tx:'shock',k:0,r:3,spin:4,a:.9,add:1},pillar:{k:0,r:1.6,h:12,a:.65},gyro:{n:3,r:2,k:[1,0,2]},flash:{ev:1.2,k:1,size:4.4,shock:1}}};
E[27]={d:'大岩龜轟隆隆，地面裂開衝出黃金水晶山',
 r:[{w:1.2,k:[1,0],a:.92,add:.3,core:.6,off:[-.3,.8,0]},{w:.5,k:[2,1],a:.9,add:.8,core:1,off:[-.3,1.5,0],hel:{r:.8,w:7},ao:{r:1.1,w:2.4,h:1.1,life:.9}}],
 p:[P({c:'rock',k:[0,3],n:20,s:[.34,.66],e:.8,l:[.9,1.4],b:.1,u:[4.5,8],r:2.4,g:15,bnc:1,sp:8,h:[.1,.5]}),
    P({c:'gem',k:[1,2],n:10,s:[.32,.5],e:.8,l:[.9,1.3],b:.08,u:[4,6.5],r:1.8,g:13,bnc:1,sp:5,h:[.2,.6]}),
    P({c:'smoke',k:'#d9b98a',n:12,s:[.8,1.3],e:1.8,l:[.6,1],u:[.4,1],r:1.4,h:[.1,.4],op:.55}),
    P({c:'spark',a:1,k:2,n:22,s:[.35,.6],e:0,l:[.3,.5],tw:18}),
    P({c:'rock',k:[0,3],n:4,m:'o',rad:[1.8,2.2],w:[2.2,3],hy:[.5,2.2],s:[.4,.6],e:.9,l:[1.4,2],sp:3}),
    P({c:'rock',k:[0,3],boom:{ev:.7,cnt:14,spd:[4,7],up:1},s:[.36,.6],e:.7,l:[.8,1.2],g:14,bnc:1,sp:8,h:[.1,.4],bk:1.8}),
    P({md:'a',c:'gem',k:[1,2],n:3,m:'o',rad:[1.05,1.25],w:[1.6,2.2],hy:[.4,1.8],s:[.28,.38],e:.9,l:[1.6,2.2],sp:2})],
 x:{sp:{i:5,size:6},wk:{i:5,w:3.4,h:3.3,ev:1.5,life:1.2},ground:{tx:'crack',k:1,r:3,spin:.12,a:1,add:1},pillar:{k:1,r:1.6,h:12,a:.7},gyro:{n:2,r:1.95,k:[1,2]},flash:{ev:.95,k:1,size:4.6,shock:1}}};
E[28]={d:'花角神鹿來了，跑過的地方通通開出巨大花朵',
 r:[{w:1.15,k:[0,1,3],a:.9,add:.35,core:.7,off:[-.3,1.2,0],wave:{amp:.25,f:4}},{w:.5,k:[2,3],a:.9,add:.4,core:.8,off:[-.3,1.3,0],hel:{r:.85,w:6},ao:{r:1.05,w:2.2,h:.9,life:.9}},{w:.5,k:[1,2],a:.9,add:.4,core:.8,off:[-.3,1.3,0],hel:{r:.85,w:6,ph:PI}}],
 p:[P({c:'flower',k:[0,1,3],n:20,s:[.36,.66],e:.8,l:[1.1,1.8],b:.08,u:[1,2.6],r:1.4,g:1,d:.6,wob:1.6,sp:3,h:[.3,2.4]}),
    P({c:'petal',k:[0,1],n:22,s:[.3,.48],e:.8,l:[1.2,2],b:.12,u:[.3,1],r:1.2,g:.6,d:1,wob:2.4,sp:5,h:[.8,3]}),
    P({c:'leaf',k:2,n:16,s:[.32,.5],e:.8,l:[1,1.6],b:.1,u:[.8,2],r:1.4,g:1.4,wob:2,sp:5}),
    P({c:'spark',a:1,k:3,n:24,s:[.35,.6],e:0,l:[.3,.5],tw:18}),
    P({c:'glow',a:1,k:[2,3],n:8,m:'s',rad:[1,1.5],w:[1.5,2.2],vu:1.6,hy:[0,.6],s:[.4,.6],e:.4,l:[1.2,1.8],tw:6}),
    P({c:'flower',k:[0,1,3],boom:{ev:.7,cnt:16,spd:[3.5,6],up:1},s:[.38,.56],e:.7,l:[.9,1.4],g:5,d:.8,sp:5,h:[.3,.6],bk:1.8}),
    P({md:'a',c:'flower',k:[0,1,3],n:3,m:'o',rad:[1.05,1.25],w:[1.4,2],hy:[.4,1.9],s:[.28,.4],e:.8,l:[1.6,2.2],sp:1.5})],
 x:{sp:{i:6,size:6.2},wk:{i:6,w:2.9,h:3.6,ev:1.3,life:1.35},ground:{tx:'flora',k:0,r:2.9,spin:.3,a:1,add:1},pillar:{k:3,r:1.6,h:12,a:.7},gyro:{n:2,r:1.95,k:[1,2]},flash:{ev:1.4,k:3,size:4.6,shock:1}}};
/* R12：6 種屬性神話（29–34），全部原創守護獸：祥龍、武僧犀牛、發條大象、占星貓頭鷹、毒蛙、提燈水母。圖＝fx_sp7–12／fx_pr7–12 */
E[29]={d:'紅金祥龍抱著龍珠飛，祥雲龍珠柱一路衝上天',
 r:[{w:1.3,mode:3,k:[1,0,2],a:.95,add:.6,core:.8,off:[-.3,1.3,0],wave:{amp:.4,f:5},ao:{r:1.05,w:2.4,h:1.1,life:.9}},{w:.6,k:[0,1],a:.9,add:.6,core:1,off:[-.3,1.3,0],hel:{r:.95,w:7}},{w:.6,k:[1,2],a:.9,add:.6,core:1,off:[-.3,1.3,0],hel:{r:.95,w:7,ph:PI}}],
 p:[P({c:'cloud',k:[2,1],n:12,s:[.5,.85],e:1.2,l:[.8,1.3],b:.06,u:[.4,1.4],r:1,h:[.1,1.6],op:.92,ro:[-.15,.15]}),
    P({c:'ember',a:1,k:[1,0],n:26,s:[.3,.5],e:.1,l:[.7,1.2],b:.08,u:[2,4],r:1.4,wob:2,tw:12}),
    P({c:'gem',k:[0,1],n:8,s:[.3,.46],e:.7,l:[.8,1.2],u:[4,6],r:1.8,g:12,bnc:1,sp:6,h:[.2,.6]}),
    P({c:'spark',a:1,k:2,n:22,s:[.4,.7],e:0,l:[.3,.5],tw:18}),
    P({c:'star',k:1,boom:{ev:.7,cnt:16,spd:[4,7],up:1},s:[.36,.55],e:.3,l:[.7,1.1],g:7,sp:6,h:[.3,.6],bk:1.8}),
    P({md:'a',c:'cloud',k:[2,1],n:4,m:'o',rad:[1.05,1.3],w:[1.6,2.2],hy:[.3,1.8],s:[.32,.46],e:.8,l:[1.4,2]})],
 x:{sp:{i:7,size:6.8},wk:{i:7,w:4.1,h:4.8,ev:1.5,life:1.15},ground:{tx:'magic',k:0,r:3,spin:.5,a:1,add:1},pillar:{k:1,r:1.6,h:12,a:.7},gyro:{n:2,r:1.95,k:[1,0]},flash:{ev:1.2,k:2,size:5,shock:1,sk:0}}};
E[30]={d:'犀牛武僧出拳，地面轟出一排巨大能量拳頭',
 r:[{w:1.2,mode:2,k:[0,1],a:.95,add:.6,core:.9,off:[-.3,1.2,0]},{w:.5,k:[2,1],a:.9,add:.7,core:1,off:[-.2,1.9,0],ao:{r:1.05,w:4,h:1.2,life:.6}},{w:.5,k:[2,1],a:.9,add:.7,core:1,off:[-.2,.6,0]}],
 p:[P({c:'fist',k:[0,1],n:9,s:[.5,.8],e:1.3,l:[.3,.5],b:.1,u:[.5,2],r:3,h:[.4,2.4],ro:[-.4,.4]}),
    P({c:'streak',a:1,k:2,n:18,s:[.9,1.5],e:1.2,l:[.18,.32],b:.4,u:[0,0],r:.2,h:[.2,2.8],sr:1.3,al:1}),
    P({c:'flame',a:1,k:[0,1],n:20,s:[.5,.85],e:.3,l:[.4,.7],b:.1,u:[1.6,3],r:.8,h:[.2,1.6]}),
    P({c:'rock',k:3,n:8,s:[.28,.46],e:.7,l:[.8,1.2],u:[4,7],r:2.2,g:14,bnc:1,sp:8,h:[.1,.4]}),
    P({c:'spark',a:1,k:2,boom:{ev:.42,cnt:18,spd:[5,9]},s:[.5,.8],e:0,l:[.25,.45],h:[.5,1.4],bk:1.6}),
    P({md:'a',c:'fist',k:[0,1],n:3,m:'o',rad:[1.05,1.25],w:[2.4,3.2],hy:[.4,1.8],s:[.3,.42],e:1,l:[1,1.5]})],
 x:{sp:{i:8,size:6.2},wk:{i:8,w:3.8,h:4.4,ev:1.6,life:.85},ground:{tx:'crack',k:0,r:2.9,spin:.2,a:1,add:1},pillar:{k:0,r:1.5,h:12,a:.65},gyro:{n:2,r:1.95,k:[2,0]},flash:{ev:.9,k:2,size:5.2,shock:1,sk:0}}};
E[31]={d:'發條大象噴著蒸汽，齒輪和鋼鐵塔從地底轉出來',
 r:[{w:1.1,k:[0,2],a:.92,add:.45,core:.9,off:[-.3,1.2,0]},{w:.45,mode:1,k:[1,2],a:.95,add:.8,core:1,jit:.25,off:[-.3,1.9,0],ao:{r:1.1,w:3.4,h:1.3,life:.7}},{w:.45,mode:1,k:[1,2],a:.95,add:.8,core:1,jit:.25,off:[-.3,.6,0]}],
 p:[P({c:'gear',k:[0,1,3],n:16,s:[.36,.7],e:.9,l:[.9,1.4],b:.1,u:[4,7],r:2.2,g:13,bnc:1,sp:9,h:[.1,.6]}),
    P({c:'smoke',k:'#eef4fa',n:11,s:[.7,1.1],e:1.9,l:[.6,1],u:[1.4,2.6],r:.8,h:[.2,1.2],op:.5}),
    P({c:'spark',a:1,k:[1,2],n:30,s:[.3,.55],e:0,l:[.3,.6],b:.1,u:[1,4],r:2,g:9,tw:16}),
    P({c:'gear',k:[0,1],n:4,m:'o',rad:[1.8,2.2],w:[2,2.8],hy:[.5,2.3],s:[.4,.62],e:.9,l:[1.4,2],sp:5}),
    P({c:'spark',a:1,k:1,boom:{ev:.5,cnt:22,spd:[4,8],up:1},s:[.35,.55],e:0,l:[.4,.7],g:10,h:[.2,.5],bk:1.7}),
    P({md:'a',c:'gear',k:[0,1],n:3,m:'o',rad:[1.05,1.25],w:[1.6,2.2],hy:[.4,1.8],s:[.28,.42],e:.9,l:[1.6,2.2],sp:4})],
 x:{sp:{i:9,size:6.4},wk:{i:9,w:4.0,h:4.6,ev:1.5,life:1.15},ground:{tx:'cogs',k:1,r:3,spin:.9,a:1,add:1},pillar:{k:0,r:1.6,h:12,a:.65},gyro:{n:3,r:1.95,k:[0,1,0]},flash:{ev:1.2,k:2,size:4.6,shock:1,sk:0}}};
E[32]={d:'占星貓頭鷹施魔法，漂浮水晶和星盤環繞全身',
 r:[{w:1.2,mode:3,k:[0,1,2],a:.95,add:.7,core:.7,off:[-.3,1.3,0],wave:{amp:.3,f:4}},{w:.5,k:[2,0],a:.9,add:.7,core:1,off:[-.3,1.3,0],hel:{r:1.05,w:5},ao:{r:1.05,w:2.2,h:1.2,life:1}},{w:.5,k:[1,2],a:.9,add:.7,core:1,off:[-.3,1.3,0],hel:{r:1.05,w:5,ph:PI}}],
 p:[P({c:'eye',k:[0,1],n:8,s:[.4,.66],e:.6,l:[.9,1.4],b:.04,u:[.6,1.8],r:1.1,wob:1.6,h:[.3,2.6]}),
    P({c:'ring',a:1,k:[0,2],n:9,s:[.5,.8],e:2.2,l:[.5,.8],r:.4,h:[.4,2.2]}),
    P({c:'star',a:1,k:[2,0],n:18,s:[.34,.6],e:.1,l:[.6,1],u:[.6,2],r:1.4,sp:4,tw:10}),
    P({c:'shard',k:[0,1],n:7,m:'o',rad:[1.7,2.2],w:[1.8,2.6],hy:[.4,2.6],s:[.4,.62],e:.9,l:[1.4,2]}),
    P({c:'star',a:1,k:[0,2],boom:{ev:.65,cnt:20,spd:[3.5,6.5]},s:[.4,.62],e:.1,l:[.6,1],sp:5,h:[.8,1.4],bk:1.6}),
    P({md:'a',c:'eye',k:[0,1],n:3,m:'o',rad:[1.05,1.25],w:[1.4,2],hy:[.5,1.9],s:[.28,.4],e:.9,l:[1.6,2.2]})],
 x:{sp:{i:10,size:6.2},wk:{i:10,w:3.8,h:4.7,ev:1.5,life:1.3},ground:{tx:'zodiac',k:0,r:3.1,spin:.45,a:1,add:1},pillar:{k:1,r:1.6,h:12,a:.75},gyro:{n:3,r:2,k:[0,2,1]},flash:{ev:1.4,k:0,size:5,shock:1,sk:0}}};
E[33]={d:'彩斑毒蛙咕嘟咕嘟，毒藥水噴泉沿路大爆發',
 r:[{w:1.3,k:[0,1],a:.94,add:.25,core:.55,off:[-.3,1,0],wave:{amp:.35,f:6},ao:{r:1.05,w:2.6,h:1,life:.9}},{w:.5,k:[2,0],a:.9,add:.6,core:.9,off:[-.3,1.6,0],hel:{r:.8,w:8}}],
 p:[P({c:'bubble',k:[0,2],n:20,s:[.4,.85],e:1.35,l:[.8,1.4],b:.04,u:[1,2.4],r:.9,wob:1.8,h:[.1,1.6]}),
    P({c:'drop',k:[0,1],n:20,s:[.3,.5],e:.6,l:[.7,1.1],b:.1,u:[4,7],r:1.8,g:13,bnc:1,h:[.2,.8],ro:[-.3,.3]}),
    P({c:'smoke',k:'#a060d8',n:10,s:[.8,1.3],e:1.9,l:[.8,1.2],u:[.5,1.4],r:.9,h:[.1,.8],op:.42}),
    P({c:'glow',a:1,k:[2,0],n:12,s:[.4,.7],e:.3,l:[.5,.9],u:[1,2],r:1,tw:9}),
    P({c:'drop',k:[0,1,2],boom:{ev:.55,cnt:20,spd:[4,7],up:1},s:[.32,.5],e:.5,l:[.7,1.1],g:11,h:[.2,.5],bk:1.8}),
    P({md:'a',c:'bubble',k:[0,2],n:5,m:'s',rad:[.8,1.1],w:[1.5,2.2],vu:1,hy:[.1,.5],s:[.28,.44],e:1.1,l:[1.4,2]})],
 x:{sp:{i:11,size:5.8},wk:{i:11,w:4.0,h:4.4,ev:1.5,life:1.05},ground:{tx:'ripple',k:0,r:3,spin:.5,a:1,add:1},pillar:{k:0,r:1.6,h:12,a:.7},gyro:{n:2,r:1.95,k:[2,0]},flash:{ev:1.2,k:2,size:4.6,shock:1,sk:0}}};
E[34]={d:'提燈水母飄呀飄，藍色鬼火和古老燈籠照亮夜路',
 r:[{w:1.2,mode:3,k:[0,1],a:.92,add:.7,core:.6,off:[-.3,1.3,0],wave:{amp:.4,f:3}},{w:.55,mode:2,k:[2,0],a:.9,add:.8,core:.9,off:[-.3,1.3,0],hel:{r:1,w:5},ao:{r:1.1,w:2.2,h:1.2,life:1}},{w:.55,mode:2,k:[1,0],a:.9,add:.8,core:.9,off:[-.3,1.3,0],hel:{r:1,w:5,ph:PI}}],
 p:[P({c:'wisp',a:1,k:[0,2],n:18,s:[.5,.9],e:.4,l:[.7,1.2],b:.05,u:[1,2.4],r:.9,wob:1.4,h:[.2,2],ro:[-.2,.2]}),
    P({c:'smoke',k:'#4a4a8c',n:9,s:[.9,1.4],e:1.7,l:[.8,1.3],u:[.2,.8],r:.8,h:[.1,.7],op:.45}),
    P({c:'ember',a:1,k:[0,2],n:22,s:[.26,.46],e:.1,l:[.9,1.5],u:[1,2.6],r:1.3,wob:2.4,tw:9}),
    P({c:'wisp',a:1,k:0,n:5,m:'o',rad:[1.7,2.2],w:[1.6,2.4],hy:[.4,2.6],s:[.55,.8],e:.8,l:[1.4,2],ro:[-.1,.1]}),
    P({c:'wisp',a:1,k:[0,1],boom:{ev:.7,cnt:14,spd:[3,6],up:1},s:[.45,.7],e:.2,l:[.7,1.1],h:[.3,.6],bk:1.8,ro:[-.2,.2]}),
    P({md:'a',c:'wisp',a:1,k:[0,2],n:4,m:'o',rad:[1.05,1.25],w:[1.3,1.9],hy:[.4,1.9],s:[.34,.5],e:.8,l:[1.5,2.1],ro:[-.1,.1]})],
 x:{sp:{i:12,size:6.4},wk:{i:12,w:3.8,h:4.7,ev:1.5,life:1.3},ground:{tx:'galaxy',k:0,r:3,spin:-.5,a:1,add:1},pillar:{k:1,r:1.6,h:12,a:.7},gyro:{n:2,r:1.95,k:[0,2]},flash:{ev:1.4,k:0,size:4.8,shock:1,sk:0}}};
/* R21：35–44 主景由 fx2.js 即時算；這裡只配緞帶和少量光點，畫面才乾淨。hero=主景 */
const HERO=(id,d,r,p)=>{E[id]={d,r,p,x:{hero:id}}};
const SILK=(k,w,o)=>Object.assign({w,mode:6,k,a:.95,add:.4,core:.2,off:[-.35,1.25,0]},o||{}),THIN=(k,ph,o)=>Object.assign({w:.34,k,a:.95,add:.8,core:1,off:[-.3,1.3,0],hel:{r:.95,w:6,ph},ao:{r:1.05,w:2.4,h:1.1+ph*.12,life:.9}},o||{});
const TWK=(k,n)=>P({c:'spark',a:1,k,n:n||16,s:[.3,.6],e:0,l:[.4,.8],r:1.2,h:[.3,2.8],tw:16}),MOTE=(k,n)=>P({c:'ember',a:1,k,n:n||16,s:[.2,.36],e:.1,l:[.9,1.6],b:.05,u:[.6,1.8],r:1.2,wob:2,tw:8,h:[.2,2.4]});
HERO(35,'整片極光從天上垂下來，綠色紫色的光幕跟著你飄',[SILK([0,1,2],1.7,{wave:{amp:.3,f:3}}),THIN([0,2],0),THIN([1,0],PI)],[TWK([0,2]),MOTE([0,1,2]),P({c:'snow',k:2,n:6,s:[.24,.4],e:.6,l:[1,1.6],u:[.3,.9],r:1,wob:1.4,sp:2,h:[.8,3]})]);
HERO(36,'腳下是一整個銀河，土星和小行星繞著你轉',[SILK([0,1],1.8,{mode:5}),THIN([2,1],0)],[TWK(2,22),MOTE([0,1]),P({c:'star',a:1,k:[2,0],n:8,s:[.26,.46],e:.2,l:[.7,1.1],r:1,tw:10,sp:3})]);
HERO(37,'巨大的彩虹水晶在背後張開，腳下是會變的萬花筒',[SILK([0,1,2],1.5),THIN([1,0],0),THIN([2,1],PI)],[TWK([0,1,2],24),P({c:'gem',k:[0,1,2],n:6,s:[.26,.4],e:.7,l:[.8,1.2],u:[4,6],r:1.6,g:12,bnc:1,sp:5,h:[.2,.6]}),MOTE([0,1])]);
HERO(38,'大蓮花在你腳下一層一層打開，跑過的地方也開滿蓮花',[SILK([0,1],1.6,{wave:{amp:.25,f:3}}),THIN([1,2],0),THIN([0,2],PI)],[TWK(1,18),MOTE([1,0],20),P({c:'petal',k:[0,2],n:14,s:[.26,.42],e:.8,l:[1.2,2],b:.1,u:[.3,1],r:1.2,g:.5,d:1,wob:2.4,sp:4,h:[.8,3]})]);
HERO(39,'長出超大發光蝴蝶翅膀，一大群蝴蝶陪你飛',[SILK([0,1,2],1.6,{wave:{amp:.4,f:4}}),THIN([2,0],0)],[TWK([0,2],22),MOTE([0,1,2],24)]);
HERO(40,'背後打開時空大門，腳下是一座轉動的魔法大時鐘',[SILK([0,1],1.5),THIN([1,2],0,{mode:1}),THIN([0,2],PI)],[TWK([1,2],20),MOTE([0,1]),P({c:'ring',a:1,k:[0,1],n:4,s:[.4,.6],e:2.2,l:[.5,.8],r:.4,h:[.4,2.2]})]);
HERO(41,'一顆真的會燃燒的太陽跟著你，金色光輪轉個不停',[SILK([0,1,2],1.9,{mode:2,core:.8}),THIN([1,2],0),THIN([0,1],PI)],[TWK([1,2],18),P({c:'ember',a:1,k:[0,1],n:30,s:[.24,.44],e:.1,l:[.7,1.3],b:.08,u:[2,4.5],r:1.6,wob:2,tw:12})]);
HERO(42,'滿天流星一顆一顆砸下來，落地炸成煙火',[SILK([0,2,1],1.6,{mode:5}),THIN([1,0],0),THIN([2,0],PI)],[TWK([0,1,2],24),MOTE([1,0]),P({c:'star',k:1,boom:{ev:.7,cnt:14,spd:[3.5,6],up:1},s:[.28,.44],e:.3,l:[.7,1.1],g:7,sp:5,h:[.3,.6],bk:1.8})]);
HERO(43,'躲進彩虹大泡泡裡，頭上掛著一道超大彩虹',[{w:1.15,mode:4,a:.95,add:.3,off:[-.3,1.25,0],wave:{amp:.3,f:4},ao:{r:1.05,w:2.4,h:1.2,life:.9}},THIN([1,2],0)],[TWK(1,20),P({c:'star',k:'rb',n:9,s:[.24,.4],e:.4,l:[.7,1.1],u:[.6,1.6],r:1.2,tw:10,sp:3}),MOTE([1,2],10)]);
HERO(44,'超大月亮升起來，一盞一盞天燈飛上天',[SILK([2,1],1.5,{wave:{amp:.3,f:2.5}}),THIN([0,1],0),THIN([1,0],PI)],[TWK(1,14),MOTE([0,1],26)]);
const DESC=E.map(e=>e&&e.d||'');
/* 主題庫存特效（fx3.js）用：k=緞帶模式 6絲綢 5星河 2火焰 4彩虹；pk=額外粒子 [圖示,數量,落下?] */
const heroAdd=(id,d,o)=>{o=o||{};const m=o.m||6,main=m===4?{w:1.15,mode:4,a:.95,add:.3,off:[-.3,1.25,0],ao:{r:1.05,w:2.4,h:1.2,life:.9}}:SILK([0,1,2],o.w||1.5,{mode:m,wave:{amp:.28,f:3}});
 const ps=[TWK([1,2],16),MOTE([0,1],14)];for(const [c,n,k,fall] of o.p||[])ps.push(fall?P({c,k,n,s:[.26,.42],e:.8,l:[1.2,2],b:.1,u:[.3,1],r:1.2,g:.6,d:1,wob:2.2,sp:4,h:[1,3.2]}):P({c,k,n,s:[.28,.46],e:.6,l:[.9,1.4],b:.06,u:[1,2.6],r:1.2,wob:1,sp:2,h:[.3,2.2]}));
 HERO(id,d,[main,THIN([1,2],0),THIN([0,2],PI)],ps);DESC[id]=d};

/* =====================================================================
   3) 顏色
   ===================================================================== */
const _c=new T.Color(),_W=new T.Color(1,1,1);
function fxCols(id){const f=SE.FX[id];return f?f.cols:['#ffffff']}
function colOf(k,cols,out){let v=Array.isArray(k)?pick(k):k;
 if(typeof v==='number')v=cols[v%cols.length]||cols[0];
 if(v==='rb'||v==='rainbow'){out.rb=Math.random();return out}
 out.rb=-1;_c.set(v);out.r=_c.r;out.g=_c.g;out.b=_c.b;return out}
// 緞帶身體用「加深」的顏色（亮色背景、雪地也看得清楚），中間再疊白色亮芯
const _h={};function deep(o,amt){if(amt===0)return{r:o.r,g:o.g,b:o.b};_c.setRGB(o.r,o.g,o.b);_c.getHSL(_h);if(_h.s<.08)_c.set('#bfe2ff');else _c.setHSL(_h.h,Math.max(_h.s,.85),Math.min(_h.l,.6));return{r:_c.r,g:_c.g,b:_c.b}}
function hsl(h,o){_c.setHSL(((h%1)+1)%1,.9,.62);o.r=_c.r;o.g=_c.g;o.b=_c.b;return o}

/* =====================================================================
   4) 場景層：一個場景一個 Points（全部粒子）＋ scene.onBeforeRender 時寫入緩衝
   ===================================================================== */
const CAP=3200;
const PVS=`attribute vec4 aCol;attribute vec4 aMisc;uniform float uScale;varying vec4 vCol;varying float vRot;varying vec2 vCell;varying float vAdd;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aMisc.x*uScale/max(.2,-mv.z);vCol=aCol;vRot=aMisc.y;float c=aMisc.z;vCell=vec2(mod(c,8.),floor(c/8.+.001));vAdd=aMisc.w;}`;
const PFS=`uniform sampler2D uTex;uniform float uAddA,uHot;varying vec4 vCol;varying float vRot;varying vec2 vCell;varying float vAdd;
void main(){vec2 p=gl_PointCoord-.5;float cs=cos(vRot),sn=sin(vRot);p=vec2(cs*p.x-sn*p.y,sn*p.x+cs*p.y)*1.02+.5;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)discard;
vec4 tx=texture2D(uTex,(vCell+p)/vec2(8.,8.));float a=tx.a*vCol.a;if(a<.004)discard;
vec3 c=vCol.rgb*(tx.r);c=mix(c,vec3(1.),tx.g);c=mix(c,vec3(${OUTC.map(v=>v.toFixed(3)).join(',')}),tx.b);
c*=1.+vAdd*uHot*(.35+tx.g*.9);
gl_FragColor=vec4(c*a,a*(1.-vAdd)+a*vAdd*uAddA);}`;
const RVS=`attribute vec4 aCol;varying vec4 vC;varying vec2 vUv;void main(){vC=aCol;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const RFS=`uniform float uT,uMode,uCore,uAdd,uAddA,uHot;varying vec4 vC;varying vec2 vUv;
vec3 hsv(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
void main(){float e=abs(vUv.y*2.-1.);float prof=1.-smoothstep(.5,1.,e);float core=1.-smoothstep(0.,.36,e);vec3 c=vC.rgb;float a=min(1.,vC.a*1.2)*prof;
if(uMode>5.5){float x=vUv.x*5.-uT*2.4;float s1=pow(.5+.5*sin(vUv.y*15.+sin(x)*2.2),2.),s2=pow(.5+.5*sin(vUv.y*27.-sin(x*1.7+1.)*2.8),4.);a=min(1.,vC.a*1.2)*(1.-smoothstep(.25,1.,e))*(.28+.6*s1+.5*s2);c=c*(.8+.6*s1)+s2*.16;}
else if(uMode>4.5){vec2 k=vec2(vUv.x*9.-uT*1.5,vUv.y*4.);float n=.5+.25*sin(k.x*1.3+sin(k.y*2.+k.x))+.25*sin(k.x*2.7-k.y*3.);vec2 q=vec2(vUv.x*46.-uT*8.,vUv.y*11.);vec2 qi=floor(q);float h=fract(sin(dot(qi,vec2(12.98,78.23)))*43758.5);float st=step(.86,h)*smoothstep(.4,.05,length(fract(q)-.5))*(.6+.4*sin(uT*9.+h*60.));c=mix(c*.55,c*1.25,n)+st*1.6;a=min(1.,vC.a*1.2)*(1.-smoothstep(.3,1.,e))*(.45+.55*n)+st*prof*vC.a;}
else if(uMode>3.5){float b=floor((1.-vUv.y)*6.99)/6.;c=hsv(vec3(b*.8,.72,1.));a=vC.a*(1.-smoothstep(.86,1.,e));core=0.;}
else if(uMode>2.5){a*=.62+.38*sin(vUv.x*16.-uT*5.+vUv.y*2.5);c*=.85+.3*sin(vUv.x*6.+uT*2.);}
else if(uMode>1.5){float n=.5*sin(vUv.x*28.+uT*19.)+.5*sin(vUv.x*11.-uT*13.+vUv.y*5.);a*=.72+.28*n;c=mix(c,vec3(1.,.95,.6),core*.6);}
else if(uMode>.5){a*=.45+.55*step(.3,fract(vUv.x*7.-uT*11.));core*=1.4;}
c=mix(c*mix(vec3(1.),c,.6)*.88,c,1.-smoothstep(.35,.9,e));c=mix(c,vec3(1.),clamp(core*uCore*(.75-.3*uHot),0.,1.));c*=1.+uHot*(.25+core*uCore*1.1);gl_FragColor=vec4(c*a,a*(1.-uAdd)+a*uAdd*uAddA);}`;
const PREMUL={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendEquation:T.AddEquation};
const v2tmp=new T.Vector2();
function getLayer(scene,preview){let L=scene.userData.__sefx;if(L)return L;
 const geo=new T.BufferGeometry(),pos=new Float32Array(CAP*3),col=new Float32Array(CAP*4),misc=new Float32Array(CAP*4);
 const mk=(n,a,s)=>{const b=new T.BufferAttribute(a,s);b.setUsage(T.DynamicDrawUsage);geo.setAttribute(n,b);return b};
 L={scene,em:new Set(),auto:new Set(),cam:null,uni:{uTex:{value:atlasTex()},uScale:{value:600},uAddA:{value:preview?.35:0},uHot:preview||!SE.post?{value:0}:SE.post.HOT},preview:!!preview,last:performance.now()/1000,mb:0,
  aPos:mk('position',pos,3),aCol:mk('aCol',col,4),aMisc:mk('aMisc',misc,4),pos,col,misc,n:0};
 geo.setDrawRange(0,0);geo.boundingSphere=new T.Sphere(new T.Vector3(),1e6);
 const mat=new T.ShaderMaterial(Object.assign({uniforms:L.uni,vertexShader:PVS,fragmentShader:PFS},PREMUL));
 L.points=new T.Points(geo,mat);L.points.frustumCulled=false;L.points.renderOrder=30;L.points.name='sefx';scene.add(L.points);
 const prev=scene.onBeforeRender;
 scene.onBeforeRender=function(r,s,c){if(prev)prev.apply(this,arguments);try{flush(L,r,c)}catch(e){console.warn('[fx]',e)}};
 scene.userData.__sefx=L;return L}
const _o={r:1,g:1,b:1,rb:-1};
function flush(L,r,cam){const now=performance.now()/1000,dt=Math.min(.05,Math.max(0,now-L.last));L.last=now;L.cam=cam;L.mb=isSave()?8:24;
 if(cam&&cam.isPerspectiveCamera){r.getDrawingBufferSize(v2tmp);L.uni.uScale.value=v2tmp.y*.5/Math.tan(cam.fov*PI/360)}
 for(const b of L.auto)b.step(dt,now);
 let n=0;const P3=L.pos,C4=L.col,M4=L.misc,t=now;
 const write=(list,addPass,ox,oy,oz)=>{for(let i=0;i<list.length&&n<CAP;i++){const p=list[i];if((p.add>.5)!==addPass||p.age<0)continue;
   const u=p.age/p.life;let a=Math.min(1,p.age/(p.life*.1+.001))*Math.min(1,(1-u)/.45)*p.op;if(p.tw)a*=.55+.45*Math.sin(t*p.tw+p.ph);if(a<=.003)continue;
   let x,y,z;if(p.rel){x=ox+Math.cos(p.ang)*p.rad;y=oy+p.hy;z=oz+Math.sin(p.ang)*p.rad}else{x=p.x;y=p.y;z=p.z}
   const k3=n*3,k4=n*4;P3[k3]=x;P3[k3+1]=y;P3[k3+2]=z;
   if(p.rb>=0)hsl(p.rb+t*.35,_o);else{_o.r=p.r;_o.g=p.g;_o.b=p.b}
   C4[k4]=_o.r;C4[k4+1]=_o.g;C4[k4+2]=_o.b;C4[k4+3]=a;
   M4[k4]=p.s0+(p.s1-p.s0)*u;M4[k4+1]=p.rot;M4[k4+2]=p.cell;M4[k4+3]=p.add;n++}};
 for(const pass of[true,false]){for(const e of L.em)if(e.vis)write(e.parts,pass,e.pos.x,e.pos.y,e.pos.z);for(const b of L.auto)write(b.parts,pass,b.pos.x,b.pos.y,b.pos.z)}
 L.n=n;L.points.geometry.setDrawRange(0,n);if(n){L.aPos.needsUpdate=true;L.aCol.needsUpdate=true;L.aMisc.needsUpdate=true;
  L.aPos.updateRange.count=n*3;L.aCol.updateRange.count=n*4;L.aMisc.updateRange.count=n*4}
 L.points.visible=n>0;
 for(const e of L.em)e.draw(cam,t)}

/* =====================================================================
   5) 粒子
   ===================================================================== */
function newPart(){return{x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:1,s0:.3,s1:.1,rot:0,vr:0,cell:0,r:1,g:1,b:1,rb:-1,add:0,op:1,tw:0,ph:0,rel:0,ang:0,rad:0,hy:0,w:0,vu:0,vr2:0,m:0,gr:0,dr:0,wob:0,wf:0,bnc:0}}
const POOL=[];const take=()=>POOL.pop()||newPart();
function stepParts(list,dt,belt,bx,bz){let j=0;
 for(let i=0;i<list.length;i++){const p=list[i];p.age+=dt;if(p.age>=p.life){POOL.push(p);continue}
  if(p.age<0){list[j++]=p;continue}
  p.rot+=p.vr*dt;
  if(p.rel){p.ang+=p.w*dt;if(p.m===3){p.rad=Math.max(.05,p.rad-p.vr2*dt);p.ang+=p.w*dt*(.6/(p.rad+.3));p.hy+=(p.hy*-.5)*dt}else{p.hy+=p.vu*dt;p.rad=Math.max(.05,p.rad+p.vr2*dt)}}
  else{if(p.gr)p.vy-=p.gr*dt;if(p.dr){const f=Math.max(0,1-p.dr*dt);p.vx*=f;p.vy*=f;p.vz*=f}
   p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.wob){const s=Math.cos(p.age*p.wf+p.ph)*p.wob*dt;p.x+=s;p.z+=s*.6}
   if(belt){p.x-=bx*belt*dt;p.z-=bz*belt*dt}
   if(p.bnc&&p.y<.06&&p.vy<0){p.y=.06;p.vy*=-.45;p.vx*=.7;p.vz*=.7}}
  list[j++]=p}
 list.length=j}

/* =====================================================================
   6) 緞帶拖尾
   ===================================================================== */
const RMAX=30;let RIDX=null;
function ribIndex(){if(RIDX)return RIDX;const a=[];for(let i=0;i<RMAX-1;i++){const k=i*2;a.push(k,k+1,k+2,k+1,k+3,k+2)}RIDX=new T.Uint16BufferAttribute(a,1);return RIDX}
function makeRibbon(spec){const g=new T.BufferGeometry();const pos=new Float32Array(RMAX*2*3),col=new Float32Array(RMAX*2*4),uv=new Float32Array(RMAX*2*2);
 const ap=new T.BufferAttribute(pos,3),ac=new T.BufferAttribute(col,4),au=new T.BufferAttribute(uv,2);ap.setUsage(T.DynamicDrawUsage);ac.setUsage(T.DynamicDrawUsage);au.setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',ap);g.setAttribute('aCol',ac);g.setAttribute('uv',au);g.setIndex(ribIndex());g.setDrawRange(0,0);g.boundingSphere=new T.Sphere(new T.Vector3(),1e6);
 const mat=new T.ShaderMaterial(Object.assign({uniforms:{uT:{value:0},uMode:{value:spec.mode||0},uCore:{value:spec.core||0},uAdd:{value:(spec.add==null?.5:spec.add)*.4},uAddA:{value:0},uHot:{value:0}},vertexShader:RVS,fragmentShader:RFS,side:T.DoubleSide},PREMUL));
 const m=new T.Mesh(g,mat);m.frustumCulled=false;m.renderOrder=29;m.name='sefx-rib';m.visible=false;
 return{spec,mesh:m,pts:[],ap,ac,au,cols:null,life:.5}}
const _t=new T.Vector3(),_s=new T.Vector3(),_vd=new T.Vector3();
function drawRibbon(R,cam,t,sc){const pts=R.pts,n=pts.length,m=R.mesh,life=R.life||.5;if(n<2||!cam){m.visible=false;return}m.visible=true;
 const s=R.spec,P3=R.ap.array,C4=R.ac.array,U2=R.au.array,cols=R.cols,w0=(s.w||.5)*sc*RWK,A0=s.a==null?.8:s.a,jit=(s.jit||0)*sc;
 m.material.uniforms.uT.value=t;
 for(let i=0;i<n;i++){const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)];_t.set(a.x-b.x,a.y-b.y,a.z-b.z);_vd.set(cam.position.x-p.x,cam.position.y-p.y,cam.position.z-p.z);
  _s.crossVectors(_t,_vd);const L=_s.length();if(L<1e-6)_s.set(0,1,0);else _s.multiplyScalar(1/L);
  const u=i/(n-1),fade=clamp(1-p.age/life,0,1),head=Math.min(1,(i+.6)/2.2);const w=w0*Math.pow(1-u*.92,.7)*head*(.55+.45*fade);
  let x=p.x,y=p.y,z=p.z;if(jit&&i>0&&i<n-1){x+=(Math.random()-.5)*jit;y+=(Math.random()-.5)*jit;z+=(Math.random()-.5)*jit}
  const k=i*6;P3[k]=x+_s.x*w*.5;P3[k+1]=y+_s.y*w*.5;P3[k+2]=z+_s.z*w*.5;P3[k+3]=x-_s.x*w*.5;P3[k+4]=y-_s.y*w*.5;P3[k+5]=z-_s.z*w*.5;
  if(cols==='rb'){hsl(u*.8-t*.6,_o)}else{const f=u*(cols.length-1),i0=Math.floor(f),i1=Math.min(cols.length-1,i0+1),q=f-i0,c0=cols[i0],c1=cols[i1];
   if(c0.rb||c1.rb)hsl(u*.8-t*.6,_o);else{_o.r=c0.r+(c1.r-c0.r)*q;_o.g=c0.g+(c1.g-c0.g)*q;_o.b=c0.b+(c1.b-c0.b)*q}}
  const al=A0*Math.sqrt(fade)*Math.pow(1-u,.35);const kc=i*8;C4[kc]=C4[kc+4]=_o.r;C4[kc+1]=C4[kc+5]=_o.g;C4[kc+2]=C4[kc+6]=_o.b;C4[kc+3]=C4[kc+7]=al;
  const ku=i*4;U2[ku]=u;U2[ku+1]=0;U2[ku+2]=u;U2[ku+3]=1}
 R.mesh.geometry.setDrawRange(0,(n-1)*6);R.ap.needsUpdate=R.ac.needsUpdate=R.au.needsUpdate=true}

/* =====================================================================
   7) 附加網格（地面陣、光環、光柱、翅膀、閃光、圓盤）
   ===================================================================== */
const PLANE=new T.PlaneGeometry(1,1);let PILLARG=null;
const WINGG=(()=>{const g=new T.PlaneGeometry(1,1);g.translate(-.42,.2,0);return g})();
function pillarGeo(){if(!PILLARG){PILLARG=new T.CylinderGeometry(1,1,1,24,1,true);PILLARG.translate(0,.5,0)}return PILLARG}
function meshMat(tex,col,add,op){return new T.MeshBasicMaterial({map:tex,color:col||'#ffffff',transparent:true,opacity:op==null?1:op,depthWrite:false,side:T.DoubleSide,blending:add?T.AdditiveBlending:T.NormalBlending})}
function colAt(k,cols,t,i){if(k==null)k=0;let v=typeof k==='number'?cols[k%cols.length]:k;if(v==='rb'||v==='rainbow'){_c.setHSL(((t*.15+i*.33)%1+1)%1,.85,.62);return _c}return _c.set(v)}
function buildExtras(x,mode,tier,save,cols){const aura=mode==='aura';if(aura&&!(x&&(x.ground||x.disk)))x=Object.assign({},x||{},{ground:{tx:'soft',k:0,r:1.5,a:.6,add:1}});if(!x)return null;const g=new T.Group();g.name='sefx-ex';const parts=[];
 const add=(mesh,kind,o)=>{mesh.renderOrder=28;mesh.frustumCulled=false;g.add(mesh);parts.push(Object.assign({mesh,kind},o));return mesh};
 if(x.ground){const o=x.ground,m=new T.Mesh(PLANE,meshMat(MESHTEX[o.tx](),'#fff',o.add!==0,o.a));m.rotation.x=-PI/2;m.position.y=.05;m.scale.setScalar(o.r*2);add(m,'ground',{o})}
 if(x.disk){const o=x.disk,m=new T.Mesh(PLANE,meshMat(MESHTEX[o.tx](),'#fff',!!o.add,o.a));m.rotation.x=-PI/2;m.position.y=.07;m.scale.setScalar(o.r*2);add(m,'disk',{o})}
 if(x.halo){const o=x.halo,m=new T.Mesh(PLANE,meshMat(MESHTEX.halo(),'#fff',true,1));m.scale.setScalar(o.r*2);add(m,'halo',{o})}
 if(x.gyro&&!save){const o=x.gyro,n=aura?Math.min(1,o.n):o.n;for(let i=0;i<n;i++){const m=new T.Mesh(PLANE,meshMat(MESHTEX.halo(),'#fff',true,.85));m.scale.setScalar(o.r*2);add(m,'gyro',{o,i})}}
 if(x.pillar&&!aura){const o=x.pillar;const pm=meshMat(MESHTEX.pillar(),'#fff',true,o.a);pm.side=T.BackSide;const m=new T.Mesh(pillarGeo(),pm);/* 只畫光柱後半圈：光柱在主角身後，不會把臉洗白 */m.scale.set(o.r,aura?o.h*.45:o.h,o.r);add(m,'pillar',{o})}
 if(x.wings){const o=x.wings,tex=MESHTEX[o.tx]();for(let i=0;i<2;i++){const m=new T.Mesh(WINGG,meshMat(tex,'#fff',o.add>=.5,o.a));m.renderOrder=27;const piv=new T.Group();piv.add(m);piv.scale.setScalar(o.size*(i?.86:1));add(piv,'wing',{o,i,m})}}
 if(x.lights&&aura){const o=x.lights,LG=lightsGeo(o,cols);for(let k=0;k<2;k++)add(new T.Mesh(LG.b[k],new T.MeshBasicMaterial({vertexColors:true})),'lights',{o,k});
  add(new T.Mesh(LG.w,new T.MeshLambertMaterial({color:'#1d5e30'})),'lightsW',{o})}
 if(x.sp&&!aura){const o=x.sp,sm=new T.SpriteMaterial({map:artTex('fx_sp'+o.i),transparent:true,depthWrite:false,opacity:0,fog:false}),m=new T.Sprite(sm);add(m,'spirit',{o});m.renderOrder=29;
  if(!save){const gm=new T.Sprite(new T.SpriteMaterial({map:MESHTEX.soft(),color:'#fff',transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.6,fog:false}));add(gm,'spiritG',{o});gm.renderOrder=24}}
 if(x.wk&&!aura)parts.push({mesh:null,kind:'wake',o:x.wk,wk:makeWake(x.wk,save)});
 if(x.flash&&!save){const o=x.flash,sm=new T.SpriteMaterial({map:MESHTEX.flash(),color:'#fff',transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0});add(new T.Sprite(sm),'flash',{o});
  if(o.shock){const m=new T.Mesh(PLANE,meshMat(MESHTEX.shock(),'#fff',true,0));m.rotation.x=-PI/2;m.position.y=.08;add(m,'shock',{o})}}
 return{g,parts}}
// R7：螺旋燈串（像繞在聖誕樹上的燈）：兩組燈泡交替閃（各 1 個網格）＋深綠電線
const LGC={};function lightsGeo(o,cols){const key=JSON.stringify(o)+cols.join();if(LGC[key])return LGC[key];const pts=[],B=[[],[]],tmp=new T.Color(),sg=new T.SphereGeometry(.085,8,6).toNonIndexed();
 for(let i=0;i<o.n;i++){const u=i/(o.n-1),a=u*o.turns*TAU,r=o.r*(1-.3*u),y=o.y0+(o.y1-o.y0)*u;pts.push(new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r));B[i%2].push([Math.cos(a)*r*1.04,y-.07,Math.sin(a)*r*1.04,cols[i%cols.length]])}
 const mk=L=>{const P=sg.attributes.position,n=P.count,pos=new Float32Array(L.length*n*3),cl=new Float32Array(L.length*n*3);L.forEach(([x,y,z,c],j)=>{tmp.set(c==='rainbow'?'#ffffff':c);for(let i=0;i<n;i++){const k=(j*n+i)*3;pos[k]=P.getX(i)+x;pos[k+1]=P.getY(i)*1.3+y;pos[k+2]=P.getZ(i)+z;cl[k]=tmp.r;cl[k+1]=tmp.g;cl[k+2]=tmp.b}});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(cl,3));return g};
 const w=new T.TubeGeometry(new T.CatmullRomCurve3(pts),o.n*3,.018,4,false);return LGC[key]={b:[mk(B[0]),mk(B[1])],w}}
/* R9：元素守護獸 art/fx_sp0–12.webp（512²）、奇景 art/fx_pr0–12.webp（512²，靠底），用到才載入 */
const CT={};
function artTex(name){if(CT[name])return CT[name];const t=new T.TextureLoader().load((SE.fx&&SE.fx.artBase||'art/')+name+'.webp',undefined,undefined,()=>{t.bad=1});t.anisotropy=2;return CT[name]=t}
/* 這個特效的圖載好了沒（縮圖要等圖到齊才畫；載入失敗也算好，免得一直等） */
function artReady(id){const x=E[id]&&E[id].x;if(!x||!x.sp)return true;return['fx_sp'+x.sp.i,'fx_pr'+x.wk.i].every(n=>{const t=artTex(n);return t.bad||!!(t.image&&t.image.naturalWidth)})}
/* 奇景：最多 N 片直立貼片合成 1 個網格。跑步時每隔 ev 公尺在身後左右冒出一片；站著時在腳邊慢慢冒 */
const WKN=14;
function makeWake(o,save){const N=save?6:WKN,g=new T.BufferGeometry(),pos=new Float32Array(N*12),uv=new Float32Array(N*8),idx=[];for(let i=0;i<N;i++){const k=i*4;idx.push(k,k+1,k+2,k+1,k+3,k+2)}
 g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage));g.setIndex(idx);g.setDrawRange(0,0);
 const m=new T.Mesh(g,new T.MeshBasicMaterial({map:artTex('fx_pr'+o.i),transparent:true,depthWrite:false,alphaTest:.06,side:T.DoubleSide,fog:false}));m.frustumCulled=false;m.renderOrder=27;m.name='sefx-wake';return{m,N,list:[],dist:0,side:1,idle:0}}
function stepWake(q,dt,pos,dir,speed,act,sc,belt){const w=q.wk,o=w.o||q.o,L=w.list;const spd=belt||speed,mv=spd*dt,lf=spd>1?Math.min(o.life,Math.max(.34,17/spd)):o.life;
 for(const p of L){p.age+=dt;if(belt){p.x-=dir.x*belt*dt;p.z-=dir.z*belt*dt}}
 for(let i=L.length-1;i>=0;i--)if(L[i].age>L[i].life)L.splice(i,1);
 const put=(x,z,k)=>{if(L.length<w.N)L.push({x,z,age:0,life:lf*(.85+Math.random()*.3),k:k*(.8+Math.random()*.45),f:Math.random()<.5?-1:1})};
 if(act>.3){w.dist+=mv;const step=Math.max(o.ev*sc,spd*lf/(w.N-2));if(w.dist>step){w.dist=0;w.side=-w.side;const s=w.side*(1.15+Math.random()*.7)*sc,b=(1+Math.random()*.6)*sc;
   put(pos.x-dir.x*b-dir.z*s,pos.z-dir.z*b+dir.x*s,1)}}
 else if((w.idle-=dt)<0){w.idle=.32;const a=Math.random()*TAU;put(pos.x+Math.cos(a)*2.1*sc,pos.z-Math.abs(Math.sin(a))*1.6*sc-.3,.62)}
 if(w.write){w.write(L,sc);return}
 const P3=w.m.geometry.attributes.position.array,U2=w.m.geometry.attributes.uv.array;let n=0;const u0=.004,u1=.996,v0=.004,v1=o.sky?.95:.996;
 // 依 z 由遠到近排，重疊才正確
 const S=L.slice().sort((a,b)=>a.z-b.z);
 for(const p of S){if(n>=w.N)break;const u=Math.max(0,p.age/p.life);let gy,gx;if(o.sky){gy=1;gx=u<.18?1.25:(u<.3?.35:u<.55?1.05:Math.max(0,(1-u)/.45))}
  else{const e=u<.22?1-Math.pow(1-u/.22,3)*1:1;gy=(u<.22?e*1.12:u<.34?1.12-.12*((u-.22)/.12):1)*(u>.72?Math.max(0,(1-u)/.28):1);gx=.55+.45*Math.min(1,gy)}
  const W=o.w*p.k*sc*gx*.5*p.f*(o.spin?Math.cos(p.age*13)*.25+.85:1),H=o.h*p.k*sc*gy,k=n*12,lean=H*.18;
  P3.set([p.x-W,.02,p.z,p.x+W,.02,p.z,p.x-W,H*.98,p.z-lean,p.x+W,H*.98,p.z-lean],k);U2.set([u0,v0,u1,v0,u0,v1,u1,v1],n*8);n++}
 w.m.geometry.setDrawRange(0,n*6);w.m.geometry.attributes.position.needsUpdate=w.m.geometry.attributes.uv.needsUpdate=true;w.m.visible=n>0}
function stepExtras(ex,t,cols,face,act){const pw=ex.pw||0,ch=ex.ch||0,bt=ex.bt,hot=ex.hot||0;for(const q of ex.parts){if(!q.mesh)continue;const m=q.mesh,o=q.o,mat=m.material;
  switch(q.kind){
  case 'wake':case 'hero':continue;
  case 'spirit':case 'spiritG':{const f=face<0?-1:1,run=act>.3,fl=Math.sin(t*(run?7:3)),k=o.size*(run?1:.84)*(1+pw*.26-ch*.13);q.f=(q.f==null?f:q.f+(f-q.f)*.14);
   const X=-1.5*q.f,Y=3.15+Math.sin(t*2.2)*.22,Z=-2.1;
   if(q.kind==='spirit'){m.position.set(X,Y,Z);const fp=q.f<0;mat.map.repeat.x=fp?-1:1;mat.map.offset.x=fp?1:0;m.scale.set(k*Math.max(.12,Math.abs(q.f))*(1+fl*.045),k*(1-fl*.06),1);mat.rotation=Math.sin(t*1.8)*.06*f;mat.opacity=Math.min(1,(q.o_=(q.o_||0)+.05))*(run?.96:.88)}
   else{m.position.set(X,Y,Z-.2);m.scale.setScalar(k*(1.35+.12*Math.sin(t*5)));mat.color.copy(colAt(0,cols,t,0));mat.opacity=Math.min(1,.28+.08*Math.sin(t*5)+pw*.5+ch*.2)}break}
  case 'ground':m.rotation.z=t*(o.spin||0);m.scale.setScalar(o.r*2*(1+pw*.45-ch*.22));mat.opacity=Math.min(1,(o.a==null?1:o.a)*(.72+.16*Math.sin(t*3)+pw*.4+ch*.2));mat.color.copy(colAt(o.k,cols,t,0));break;
  case 'disk':m.rotation.z=t*(o.spin||1);mat.color.copy(colAt(o.k,cols,t,0));break;
  case 'halo':m.position.y=o.y+Math.sin(t*2.5)*.06;m.rotation.set(-PI/2+.32,0,t*1.2);mat.color.copy(colAt(o.k,cols,t,0));mat.opacity=.85+.15*Math.sin(t*4);break;
  case 'gyro':{const i=q.i;m.position.y=1.35;m.rotation.set(t*(.9+i*.45)+i*1.1,t*.6*(i%2?-1:1)+i*2,i*.9);mat.color.copy(colAt(o.k[i%o.k.length],cols,t,i));mat.opacity=.75+.2*Math.sin(t*3+i);break}
  case 'pillar':mat.map.offset.x=t*.15;m.scale.x=m.scale.z=o.r*(1+pw*.7-ch*.45);mat.opacity=Math.min(1,(o.a||.5)*.62*(.8+.2*Math.sin(t*4))+pw*.5);mat.color.copy(colAt(o.k,cols,t,0));break;
  case 'wing':{const f=face<0?-1:1,fast=act>.3,fl=Math.sin(t*(fast?11:4)+q.i*.6)*(fast?.3:.15);
   // R5 美術修正：兩片翅膀都放在主角背後（z<0），不再蓋住臉；彩虹色調和白色，避免變成深藍/深綠的一大片
   m.position.set(-.34*f,o.y,q.i?-.62:-.36);m.rotation.set(0,f>0?0:PI,(q.i?.4:.12)+fl);q.m.material.color.copy(colAt(o.k,cols,t,q.i));if(o.k==='rb')q.m.material.color.lerp(_W,.45);break}
  case 'lights':{m.rotation.y=t*.7;const on=Math.sin(t*5.5)>0;mat.color.setScalar(on===(q.k===0)?1:.55);break}
  case 'lightsW':m.rotation.y=t*.7;break;
  case 'flash':{const ev=o.ev||1.5,ph=(t%ev)/ev,k=bt!=null?(bt<.34?Math.max(.01,bt/.34):0):ph<.22?ph/.22:0;m.position.set(-.3,1.4,-.5);mat.opacity=k>0?(1-k)*.6:0;m.scale.setScalar((o.size||4)*(.25+k*1.1));mat.color.copy(colAt(o.k,cols,t,0));break}
  case 'shock':{const ev=o.ev||1.5,ph=(t%ev)/ev,k=bt!=null?Math.min(1,bt/.6):ph<.5?ph/.5:1,e=1-(1-k)*(1-k);mat.opacity=k<1?(1-k)*.95:0;m.scale.setScalar(.5+e*(bt!=null?11:7));mat.color.copy(colAt(o.sk==null?1:o.sk,cols,t,0));break}
  }
  if(hot&&mat&&mat.color&&q.kind!=='spirit'&&q.kind!=='lights'&&q.kind!=='lightsW'&&mat.blending===T.AdditiveBlending)mat.color.multiplyScalar(1+hot*(q.kind==='flash'||q.kind==='shock'?1:q.kind==='halo'||q.kind==='gyro'?.7:.3+pw*.6))}}

/* =====================================================================
   8) 發射器（attach）
   ===================================================================== */
const SZK=1.75,RWK=2.2;   // 粒子大小、緞帶寬度的整體倍率（俯視鏡頭約 22m 遠）
const TIERCAP=[[260,40],[360,52],[480,66],[640,84]],TRK=2.2;   // 拖尾粒子上限、拖尾發射量倍率
const _wp=new T.Vector3(),_ws=new T.Vector3(),_q=new T.Quaternion(),_box=new T.Box3(),_pp=new T.Vector3();
function Emitter(obj,id,opts){this.obj=obj;this.opts=opts||{};this.mode=this.opts.mode==='aura'?'aura':'trail';this.parts=[];this.ribs=[];this.exb=null;this.active=true;this.vis=false;this.L=null;
 this.pos=new T.Vector3();this.prev=null;this.dir=new T.Vector3(1,0,0);this.act=0;this.face=1;this.acc=[];this.boomT=[];this.hgt=0;this.t=0;this.id=-1;this.def=null;this.sc=1;this.setFx(id|0)}
Emitter.prototype.setFx=function(id){id=id|0;if(!E[id])id=0;if(id===this.id)return;this._clear();this.id=id;this.vis=false;
 if(this.mode==='aura'&&id===0){this.def=null;return}
 const def=E[id],cols=fxCols(id),save=isSave();this.def=def;this.cols=cols;this.tier=id?SE.FX[id].t:0;this.save=save;
 this.specs=def.p.filter(p=>p.md!=='b'&&(this.mode==='trail'?p.md!=='a':p.md!=='t'));this.acc=this.specs.map(()=>Math.random());this.boomT=this.specs.map(()=>Math.random()*.3);
 const rs=this.mode==='trail'?def.r:def.r.filter(r=>r.ao);
 this.ribs=(save&&this.mode==='aura'?[]:rs.slice(0,save?1:3)).map(s=>{const R=makeRibbon(s);R.cols=s.mode===4?'rb':(s.k||[0]).map(k=>{const o=colOf(k,cols,{});return o.rb>=0?{rb:1}:deep(o,s.deep)});if(R.cols!=='rb'&&R.cols.length===1)R.cols=[R.cols[0],R.cols[0]];return R});
 if(def.x&&def.x.hero&&SE.fx2){const h=SE.fx2.build(def.x.hero,this.mode,save);this.exb={g:h.g,parts:h.parts.slice(),hero:h};if(h.wake)this.exb.parts.push({kind:'wake',o:h.wake.o,wk:h.wake})}
 else this.exb=buildExtras(def.x,this.mode,this.tier,save,cols);if(this.exb)this.exb.g.visible=false;this.dirty=true};
Emitter.prototype._clear=function(){for(const p of this.parts)POOL.push(p);this.parts.length=0;
 for(const R of this.ribs){if(R.mesh.parent)R.mesh.parent.remove(R.mesh);R.mesh.geometry.dispose();R.mesh.material.dispose()}this.ribs=[];
 if(this.exb){for(const q of this.exb.parts)if(q.wk){if(q.wk.m.parent)q.wk.m.parent.remove(q.wk.m);q.wk.m.geometry.dispose();q.wk.m.material.dispose()}if(this.exb.g.parent)this.exb.g.parent.remove(this.exb.g);if(this.exb.hero)SE.fx2.free(this.exb.hero);else this.exb.g.traverse(o=>{if(o.material)o.material.dispose()});this.exb=null}this.dirty=true};
Emitter.prototype._attachScene=function(){let o=this.obj;while(o.parent)o=o.parent;if(!o.isScene)return false;const L=getLayer(o,!!(this.opts.preview||o.userData.__sefxPreview));
 if(this.L!==L){if(this.L)this.L.em.delete(this);this.L=L;L.em.add(this);this.dirty=true}
 if(this.dirty){this.dirty=false;for(const R of this.ribs){R.mesh.material.uniforms.uAddA.value=L.uni.uAddA.value;R.mesh.material.uniforms.uHot=L.uni.uHot;if(R.mesh.parent!==o)o.add(R.mesh)}if(this.exb){if(this.exb.g.parent!==o)o.add(this.exb.g);for(const q of this.exb.parts)if(q.wk&&q.wk.m.parent!==o)o.add(q.wk.m)}}
 return true};
Emitter.prototype._hide=function(){if(!this.vis&&!this.parts.length)return;this.vis=false;for(const p of this.parts)POOL.push(p);this.parts.length=0;for(const R of this.ribs){R.pts.length=0;R.mesh.visible=false}if(this.exb){this.exb.g.visible=false;for(const q of this.exb.parts)if(q.wk){q.wk.list.length=0;q.wk.m.visible=false}}this.prev=null};
Emitter.prototype.update=function(dt,t,info){info=info||{};if(!this.active||!this.def){this._hide();return}if(!this._attachScene())return;
 if(this.save!==isSave()){const id=this.id;this.id=-1;this.setFx(id);this._attachScene()}
 const L=this.L,obj=this.obj,save=this.save,aura=this.mode==='aura';this.t=t==null?this.t+dt:t;t=this.t;
 // 可見性：物件或父層隱藏、離鏡頭太遠 → 停更新
 let o=obj,vis=true;while(o){if(!o.visible){vis=false;break}o=o.parent}
 obj.updateWorldMatrix(true,false);_wp.setFromMatrixPosition(obj.matrixWorld);
 const cam=info.cam||L.cam;if(vis&&cam){const far=this.opts.far||(aura?55:120);if(_wp.distanceTo(cam.position)>far)vis=false}
 // 寵物光環網格預算（很多寵物時只讓前面的有地面陣/緞帶）
 let heavy=true;if(aura&&vis){const need=(this.exb?this.exb.parts.length:0)+this.ribs.length;if(L.mb>=need)L.mb-=need;else heavy=false}
 if(!vis){this._hide();return}
 this.vis=true;
 // 尺寸：trail 以主角（約 2.75m）為準；aura 依模型高度自動縮放
 if(aura){if(!this.hgt||(this._hgtT-=dt)<0){const ms=obj.matrixWorld.getMaxScaleOnAxis()||1;_box.setFromObject(obj);this.hgt=clamp((_box.max.y-_box.min.y)/ms,.3,6);this._hgtT=4}
  _ws.setFromMatrixScale(obj.matrixWorld)}
 const sc=aura?(this.hgt*Math.max(_ws.x,_ws.y)/2.75)*(this.opts.scale||1)*1.15:(this.opts.scale||1);this.sc=sc;
 // 運動
 const pos=this.pos;let speed=info.speed,dx=info.dirX,dz=info.dirZ;
 if(this.prev&&dt>0){const mx=_wp.x-this.prev.x,mz=_wp.z-this.prev.z,md=Math.hypot(mx,mz);
  if(md>6){this.prev=null;for(const R of this.ribs)R.pts.length=0}   // 瞬移（被抓回家、傳送）：不要拉出一條長線
  else{if(speed==null)speed=md/dt;if(dx==null&&md>1e-4){dx=mx/md;dz=mz/md}}}
 if(speed==null)speed=0;if(dx!=null&&(dx||dz)){const l=Math.hypot(dx,dz)||1;this.dir.set(dx/l,0,dz/l)}
 if(info.face)this.face=info.face;else if(Math.abs(this.dir.x)>.2)this.face=this.dir.x>0?1:-1;
 const belt=info.belt||0;const moving=aura?0:(speed>1?1:0);this.act+=(moving-this.act)*Math.min(1,dt*8);
 const prevP=_pp.copy(this.prev||_wp);pos.copy(_wp);if(!this.prev)this.prev=new T.Vector3();this.prev.copy(_wp);
 const lenK=1+clamp(Math.log2(Math.max(1,speed/7)),0,3)*.45,qm=save?.45:1,cap=Math.round(TIERCAP[this.tier][aura?1:0]*qm);
 const dir=this.dir,sx=-dir.z,sz=dir.x;
 // 發射
 for(let si=0;si<this.specs.length;si++){const s=this.specs[si];
  if(s.boom){if(aura&&s.md!=='a')continue;if(!aura&&this.act<.3)continue;this.boomT[si]-=dt;if(this.boomT[si]>0)continue;this.boomT[si]=s.boom.ev*(aura?1:1/Math.sqrt(lenK))*(.8+Math.random()*.4);
   const bx=pos.x-dir.x*(s.bk||0)*sc+(Math.random()-.5)*.6*sc,by=pos.y+R2(s.h)*sc,bz=pos.z-dir.z*(s.bk||0)*sc+(Math.random()-.5)*.6*sc;const cnt=Math.round(s.boom.cnt*qm);
   const one=s.boom.one?colOf(s.k,this.cols,{}):null;
   for(let j=0;j<cnt&&this.parts.length<cap;j++){const p=this._spawn(s,sc);p.x=bx;p.y=by;p.z=bz;let ux=Math.random()*2-1,uy=Math.random()*2-1,uz=Math.random()*2-1;const ul=Math.hypot(ux,uy,uz)||1;ux/=ul;uy/=ul;uz/=ul;if(s.boom.up)uy=Math.abs(uy)*1.3+.3;
    const sp=R2(s.boom.spd)*sc;p.vx=ux*sp;p.vy=uy*sp;p.vz=uz*sp;if(one){p.rb=one.rb;p.r=one.r;p.g=one.g;p.b=one.b}}
   continue}
  let rate=s.n*qm;if(aura){if(s.md!=='a')rate*=.5}else rate*=(s.md==='t'?this.act:(.22+.78*this.act))*(.6+.4*lenK)*TRK;
  this.acc[si]+=rate*dt;
  while(this.acc[si]>=1){this.acc[si]-=1;if(this.parts.length>=cap)continue;const p=this._spawn(s,sc);
   if(p.rel)continue;
   const u=Math.random(),bx=prevP.x+(pos.x-prevP.x)*u,bz=prevP.z+(pos.z-prevP.z)*u,ang=Math.random()*TAU,rr=Math.sqrt(Math.random())*(s.sr+(aura?.45:0))*sc;
   const back=aura?0:(s.bk||0)*sc;p.x=bx-dir.x*back+Math.cos(ang)*rr;p.z=bz-dir.z*back+Math.sin(ang)*rr;p.y=pos.y+R2(s.h)*sc*(aura?.9:1);
   const bs=aura?0:speed*(s.b||0);let rx=Math.random()*2-1,ry=Math.random()*2-1,rz=Math.random()*2-1;const rl=Math.hypot(rx,ry,rz)||1;const rv=(s.r||0)*sc*Math.random()/rl;
   p.vx=-dir.x*bs+rx*rv;p.vz=-dir.z*bs+rz*rv;p.vy=R2(s.u)*sc+ry*rv*.5;
   if(s.al){p.rot=-Math.atan2(dir.z*.75,dir.x);p.vr=0}}}
 stepParts(this.parts,dt,aura?0:belt,dir.x,dir.z);
 // 緞帶
 for(const R of this.ribs){const s=R.spec;let life,ax,ay,az;
  if(aura){const ao=s.ao;life=ao.life||.8;const a=t*ao.w+(ao.ph||0);ax=pos.x+Math.cos(a)*ao.r*sc;az=pos.z+Math.sin(a)*ao.r*sc;ay=pos.y+(ao.h+Math.sin(t*2+(ao.ph||0))*.15)*sc}
  else{life=clamp((s.len||1)*5.2*lenK/Math.max(speed,4),.2,1.1);const off=s.off||[-.2,1.1,0];let fx=off[0],fy=off[1],fs=off[2];
   if(s.wave)fy+=Math.sin(t*s.wave.f+(s.wave.ph||0))*s.wave.amp;
   if(s.hel){const a=t*s.hel.w+(s.hel.ph||0);fs+=Math.cos(a)*s.hel.r;fy+=Math.sin(a)*s.hel.r}
   ax=pos.x+(dir.x*fx+sx*fs)*sc;ay=pos.y+fy*sc;az=pos.z+(dir.z*fx+sz*fs)*sc}
  R.life=life;const pts=R.pts;
  for(const p of pts){p.age+=dt;if(!aura&&belt){p.x-=dir.x*belt*dt;p.z-=dir.z*belt*dt}}
  while(pts.length&&pts[pts.length-1].age>life)pts.pop();
  const emit=heavy&&(aura||this.act>.05);
  if(emit){const sp=.16*sc;if(pts.length<2){pts.length=0;pts.push({x:ax,y:ay,z:az,age:0},{x:ax,y:ay,z:az,age:0})}
   else{const h=pts[0],p1=pts[1];h.x=ax;h.y=ay;h.z=az;h.age=0;if(Math.hypot(ax-p1.x,ay-p1.y,az-p1.z)>sp)pts.unshift({x:ax,y:ay,z:az,age:0})}
   if(pts.length>RMAX)pts.length=RMAX}
  else if(!heavy)pts.length=0}
 // 附加
 if(this.exb){const g=this.exb.g;g.visible=heavy;g.position.copy(pos);if(aura){obj.getWorldQuaternion(_q);g.quaternion.copy(_q)}else g.quaternion.identity();g.scale.setScalar(sc);
  if(!aura&&this.tier>2&&!save)this._beat(dt,pos,sc);this.exb.hot=L.preview?0:L.uni.uHot.value;
  for(const q of this.exb.parts)if(q.wk)stepWake(q,dt,pos,dir,speed,this.act,sc,belt);
  if(this.exb.hero)SE.fx2.step(this.exb.hero,t,aura?1:this.face,this.act,this.exb.pw,this.exb.bt,L.cam||cam,L.uni);
  stepExtras(this.exb,t,this.cols,aura?1:this.face,aura?.2:this.act)}};
/* R10 神話特效的節奏：每 3.8 秒一輪「蓄力（光點往身上吸、守護獸縮一下）→ 爆發（閃光、震波、奇景炸一圈）→ 餘韻」，起跑時先來一次 */
const BT=3.8,CHG=.6;
Emitter.prototype._beat=function(dt,pos,sc){const ex=this.exb;if(this.act<.3){ex.bt=null;ex.pw=ex.ch=0;return}if(ex.bt==null)ex.bt=BT-CHG;ex.bt+=dt;
 const cap=TIERCAP[3][0]+90;
 if(ex.bt>BT-CHG){this._ba=(this._ba||0)+dt*46;while(this._ba>=1){this._ba-=1;if(this.parts.length<cap)this._spawn({c:'glow',a:1,k:Math.random()<.5?0:1,m:'i',rad:[2.6,3.4],w:[3,5],hy:[.3,2.6],s:[.26,.42],e:.4,l:[.35,.5]},sc)}}
 if(ex.bt>=BT){ex.bt-=BT;
  for(let j=0;j<34&&this.parts.length<cap;j++){const sp=j%3?{c:'spark',a:1,k:1,s:[.5,.85],e:0,l:[.35,.6]}:{c:'glow',a:1,k:0,s:[.6,.95],e:.2,l:[.3,.5]},p=this._spawn(sp,sc),a=j/34*TAU+Math.random()*.2,v=rnd(8,13)*sc;p.x=pos.x;p.y=pos.y+rnd(.3,1.4)*sc;p.z=pos.z;p.vx=Math.cos(a)*v;p.vz=Math.sin(a)*v;p.vy=rnd(.5,4)*sc;p.dr=2.2}
  for(const s of this.specs){if(s.a||s.m&&s.m!=='w'||s.md==='a')continue;for(let j=0;j<8&&this.parts.length<cap;j++){const p=this._spawn(s,sc),a=Math.random()*TAU,v=rnd(4,8)*sc;p.x=pos.x;p.y=pos.y+.8*sc;p.z=pos.z;p.vx=Math.cos(a)*v;p.vz=Math.sin(a)*v;p.vy=rnd(3,7)*sc;p.gr=Math.max(p.gr,8*sc);p.life=Math.max(p.life,.8)}}
  for(const q of ex.parts)if(q.wk)for(let j=0;j<7;j++){const a=PI*(.08+j/6*.84);   // 只炸在身後半圈，不擋臉
   q.wk.list.push({x:pos.x+Math.cos(a)*3.1*sc,z:pos.z-Math.sin(a)*2.3*sc-.5,age:-.03*Math.abs(j-3),life:q.o.life*.95,k:1.12-.09*Math.abs(j-3),f:j<3?1:-1});while(q.wk.list.length>q.wk.N)q.wk.list.shift()}}
 ex.pw=Math.exp(-ex.bt/.34);ex.ch=clamp((ex.bt-(BT-CHG))/CHG,0,1);ex.ch*=ex.ch};
Emitter.prototype._spawn=function(s,sc){const p=take();p.age=0;p.life=R2(s.l);const sz=R2(s.s)*sc*SZK;p.s0=sz;p.s1=sz*(s.e==null?.4:s.e);p.cell=CI[s.c]||0;p.add=s.a?1:0;p.op=s.op==null?1:s.op;
 colOf(s.k,this.cols,p);p.tw=s.tw||0;p.ph=Math.random()*TAU;p.rot=Math.random()*TAU;p.vr=(Math.random()*2-1)*(s.sp||0);p.gr=(s.g||0)*sc;p.dr=s.d||0;p.wob=(s.wob||0)*sc;p.wf=rnd(2,4);p.bnc=s.bnc||0;
 p.rel=0;p.m=0;p.vx=p.vy=p.vz=0;if(s.ro!=null)p.rot=R2(s.ro);
 if(s.m==='o'||s.m==='s'||s.m==='i'){p.rel=1;p.m=s.m==='o'?1:s.m==='s'?2:3;p.ang=Math.random()*TAU;p.rad=R2(s.rad)*sc;p.hy=R2(s.hy)*sc;p.w=R2(s.w);p.vu=(s.vu||0)*sc;p.vr2=(s.m==='i'?p.rad/p.life*.95:(s.vr||0)*sc)}
 this.parts.push(p);return p};
Emitter.prototype.draw=function(cam,t){if(!this.vis){for(const R of this.ribs)R.mesh.visible=false;return}for(const R of this.ribs){if(R.mesh.parent)drawRibbon(R,cam,t,this.sc||1)}};
Emitter.prototype.dispose=function(){this._clear();if(this.L)this.L.em.delete(this);this.L=null;this.active=false};
function attach(obj,id,opts){const e=new Emitter(obj,id,opts);const api={
  get id(){return e.id},get mode(){return e.mode},
  update(dt,t,info){try{e.update(dt||0,t,info)}catch(err){console.warn('[fx]',err)}return api},
  setFx(id){e.setFx(id);return api},
  setActive(on){e.active=!!on;if(!on)e._hide();return api},
  dispose(){e.dispose()},_e:e};return api}

/* =====================================================================
   9) 孵出大爆發
   ===================================================================== */
function burst(scene,pos,id,opts){if(!scene||!scene.isScene)return null;id=id|0;const L=getLayer(scene,scene.userData.__sefxPreview);const def=E[id]||E[1],cols=fxCols(id||1),tier=id?SE.FX[id].t:0,save=isSave(),qm=save?.45:1;
 const P0=new T.Vector3(pos.x||0,pos.y||0,pos.z||0),k=(opts&&opts.scale)||1;
 const B={pos:P0,parts:[],t:0,meshes:[],dur:2.6};const kinds=def.p.filter(p=>!p.boom&&(!p.m||p.m==='w'));if(!kinds.length)kinds.push(P({c:'star',k:0}));
 const N=Math.round([60,90,130,200][tier]*qm);
 const sp=(s,n,spd,life,mul,up)=>{for(let j=0;j<n;j++){const p=take();p.age=-Math.random()*.08;p.life=R2(life);const base=s.s?(s.s[0]+s.s[1])/2:.4;const z=base*mul*k*SZK*rnd(.85,1.2);p.s0=z;p.s1=z*.2;p.cell=CI[s.c]||0;p.add=s.a?1:0;p.op=s.op==null?1:s.op;colOf(s.k==null?0:s.k,cols,p);
   p.tw=s.tw||0;p.ph=Math.random()*TAU;p.rot=Math.random()*TAU;p.vr=rnd(-6,6);p.gr=6*k;p.dr=1.1;p.wob=0;p.bnc=1;p.rel=0;p.m=0;
   let ux=Math.random()*2-1,uy=Math.random(),uz=Math.random()*2-1;const ul=Math.hypot(ux,uy,uz)||1;const v=R2(spd)*k;p.vx=ux/ul*v;p.vy=(uy/ul*up+.4)*v;p.vz=uz/ul*v;
   p.x=P0.x;p.y=P0.y+.8*k;p.z=P0.z;B.parts.push(p)}};
 kinds.forEach(s=>sp(s,Math.ceil(N/kinds.length),[6,12+tier*2],[1,1.8],1.5,1.3));
 sp({c:'spark',a:1,k:1,s:[.45,.6]},Math.round(N*.5),[6,12],[.35,.7],1,1);
 if(def.bx&&def.bx.gift){const p=take();Object.assign(p,{age:0,life:.5,s0:2.2*k*SZK,s1:4.5*k*SZK,cell:CI.gift,add:0,op:1,tw:0,ph:0,rot:0,vr:0,gr:0,dr:0,wob:0,bnc:0,rel:0,m:0,vx:0,vy:0,vz:0,x:P0.x,y:P0.y+1.3*k,z:P0.z});colOf(0,cols,p);B.parts.push(p)}
 sp({c:'glow',a:1,k:0,s:[1.2,1.8]},Math.round(8*qm)+tier*2,[1,3],[.3,.5],1,.5);
 const addM=(m,kind,o)=>{m.renderOrder=28;m.frustumCulled=false;m.position.copy(P0);scene.add(m);B.meshes.push(Object.assign({m,kind},o||{}));return m};
 {const m=new T.Mesh(PLANE,meshMat(MESHTEX.shock(),'#fff',true,1));m.rotation.x=-PI/2;addM(m,'shock').position.y+=.08}
 {const s=new T.Sprite(new T.SpriteMaterial({map:MESHTEX.flash(),color:'#fff',transparent:true,depthWrite:false,blending:T.AdditiveBlending}));addM(s,'flash').position.y+=1*k}
 if(tier>=1){const m=new T.Mesh(PLANE,meshMat(MESHTEX.magic(),'#fff',true,1));m.rotation.x=-PI/2;addM(m,'magic').position.y+=.06}
 if(tier>=2)addM(new T.Mesh(pillarGeo(),meshMat(MESHTEX.pillar(),'#fff',true,.8)),'pillar');
 if(tier>=3&&!save)for(let i=0;i<3;i++){const m=new T.Mesh(PLANE,meshMat(MESHTEX.halo(),'#fff',true,1));addM(m,'gyro',{i}).position.y+=1.3*k}
 const HB=def.x&&def.x.hero&&SE.fx2?SE.fx2.burst(def.x.hero,L,scene,P0,k,save):null;
 B.step=function(dt){B.t+=dt;const t=B.t;if(HB)HB.step(dt);stepParts(B.parts,dt,0,0,0);
  for(const q of B.meshes){const m=q.m,mat=m.material;mat.color.copy(colAt(q.kind==='flash'||q.kind==='shock'?1:0,cols,t*3,q.i||0));
   if(q.kind==='shock'){const e=Math.min(1,t/.9);m.scale.setScalar((1+e*8)*k);mat.opacity=(1-e)*.95}
   else if(q.kind==='flash'){const e=Math.min(1,t/.45);m.scale.setScalar((2+e*(6+tier*1.5))*k);mat.opacity=(1-e)}
   else if(q.kind==='magic'){m.rotation.z=t*1.5;m.scale.setScalar((2+Math.min(1,t*3)*2.5)*k);mat.opacity=Math.max(0,1-Math.max(0,t-1.2)/1.2)}
   else if(q.kind==='pillar'){const e=Math.min(1,t*4);m.scale.set(1.3*k*(2-e),14*k*e,1.3*k*(2-e));mat.opacity=.85*Math.max(0,1-Math.max(0,t-.8)/1.4);mat.map.offset.x=t*.2}
   else if(q.kind==='gyro'){const i=q.i,e=Math.min(1,t/1.6);m.scale.setScalar((1.5+e*3.5)*k);m.rotation.set(t*(1.5+i)+i,t*(i%2?-1:1)+i*2,i);mat.opacity=(1-e)*.95}}
  if(t>=B.dur&&!B.parts.length){L.auto.delete(B);if(HB)HB.free();for(const q of B.meshes){scene.remove(q.m);q.m.material.dispose()}}};
 L.auto.add(B);return B}

/* =====================================================================
   10) 收藏頁預覽 / 縮圖
   全部預覽共用：1 個離屏 renderer（另一個 WebGL context，只建一次）、1 個 rAF 迴圈、同一隻主角模型（輪流搬進各卡片的場景再畫）。
   ===================================================================== */
let PRR=null;function prR(){if(PRR)return PRR;const c=document.createElement('canvas');c.width=c.height=8;PRR=new T.WebGLRenderer({canvas:c,antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});PRR.setPixelRatio(1);return PRR}
function bgTex(id){const tier=id&&SE.FX[id]?SE.FX[id].t:0,key='bg'+tier;if(TX[key])return TX[key];const c=document.createElement('canvas');c.width=4;c.height=256;const g=c.getContext('2d');
 const tc=SE.FXTC[tier]||'#7fd6ff';const gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,'#1d1640');gr.addColorStop(.6,'#3a2a6e');gr.addColorStop(1,tc);g.fillStyle=gr;g.fillRect(0,0,4,256);
 return TX[key]=new T.CanvasTexture(c)}
const SUBJ={};   // 共用主角／寵物模型：key → {subj, t}
function subjOf(key,petId){if(SUBJ[key])return SUBJ[key];let s=null;
 try{if(petId!=null&&SE.items&&SE.items.makePet)s=SE.items.makePet(petId|0,0,0);else if(petId==null&&SE.actors&&SE.actors.makePlayer)s=SE.actors.makePlayer(SE.ROLES[SE.role].pal,SE.S.ofe||0)}catch(e){s=null}
 if(!s){const g=new T.Group();const m=new T.Mesh(new T.SphereGeometry(.9,20,14),new T.MeshLambertMaterial({color:'#ffd23f'}));m.position.y=1;g.add(m);s={group:g,update(){}}}
 s.group.traverse(o=>{if(o.isMesh&&o.material&&o.material.transparent&&o.renderOrder<0)o.visible=false});
 return SUBJ[key]={subj:s,t:-1}}
function mkStage(){const sc=new T.Scene();   // 不透明背景：發光照一般加法即可
 sc.add(new T.HemisphereLight(0xfff4e6,0x6a5a8a,.85));const d=new T.DirectionalLight(0xffffff,.7);d.position.set(-3,7,6);sc.add(d);
 const fl=new T.Mesh(PLANE,new T.MeshBasicMaterial({map:MESHTEX.soft(),color:'#c9b8ff',transparent:true,opacity:.4,depthWrite:false}));fl.rotation.x=-PI/2;fl.scale.setScalar(6);fl.position.y=.01;sc.add(fl);
 const holder=new T.Group();sc.add(holder);return{sc,holder,cam:new T.PerspectiveCamera(34,1,.1,200)}}
const PVL=new Set();let pvRaf=0;
function pvLoop(){if(pvRaf)return;const step=now=>{pvRaf=0;const t=now/1000;let any=false;
  for(const v of PVL){if(!v.run)continue;if(v.started&&!v.canvas.isConnected){v.api.dispose();continue}if(v.canvas.isConnected)v.started=true;any=true;
   if(document.hidden)continue;const r=v.canvas.getBoundingClientRect();if(v.canvas.isConnected&&!(r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&r.width>0))continue;v.api.render(t)}
  if(any)pvRaf=requestAnimationFrame(step)};pvRaf=requestAnimationFrame(step)}
function preview(canvas,id,opts){opts=opts||{};const st=mkStage(),pet=opts.pet!=null,key=pet?'p'+(opts.pet|0):'hero'+(SE.S.ofe||0),sh=subjOf(key,pet?opts.pet:null);
 let em=attach(st.holder,id,{mode:pet?'aura':'trail',far:1e9});
 if(pet){st.cam.position.set(0,2.2,5.6);st.cam.lookAt(0,.9,0)}else aim(id);
 function aim(n){if(pet)return;const far=E[n]&&E[n].x&&(E[n].x.sp||E[n].x.hero);if(far){st.cam.position.set(-2,5.6,16);st.cam.lookAt(-2,2.7,0)}else{st.cam.position.set(-1.4,4.6,10.8);st.cam.lookAt(-1.4,1.25,0)}}
 st.sc.background=bgTex(id);let lt=null;const g2=canvas.getContext('2d');
 const v={canvas,run:false,started:false,api:null};
 const api={
  get id(){return em?em.id:0},
  setFx(n){if(em){em.setFx(n);aim(n);st.sc.background=bgTex(n)}return api},
  sim(on){v.sim=on;return api},
  render(t){if(!em)return api;if(t==null)t=performance.now()/1000;const dt=lt==null?1/60:Math.min(.05,Math.max(0,t-lt));lt=t;const W=canvas.width,H=canvas.height;if(!W||!H)return api;
   const s=sh.subj;if(s.group.parent!==st.holder)st.holder.add(s.group);
   if(sh.t!==t){sh.t=t;try{if(pet)s.update(dt,t,{moving:false});else s.update(dt,t,{moving:1,running:true,onTM:true,carrying:null,knock:0,face:1})}catch(e){}}
   if(pet){s.group.rotation.y=-PI/2+.5+Math.sin(t*.5)*.3;em.update(dt,t,{cam:st.cam})}
   else em.update(dt,t,{speed:11,dirX:1,dirZ:0,belt:11,face:1,cam:st.cam});
   st.cam.aspect=W/H;st.cam.updateProjectionMatrix();if(v.sim)return api;const R=prR();R.setSize(W,H,false);R.render(st.sc,st.cam);g2.clearRect(0,0,W,H);g2.drawImage(R.domElement,0,0,W,H,0,0,W,H);return api},
  start(){v.run=true;PVL.add(v);pvLoop();return api},
  stop(){v.run=false;return api},
  dispose(){v.run=false;PVL.delete(v);if(em){em.dispose();em=null}if(sh.subj.group.parent===st.holder)st.holder.remove(sh.subj.group);
   const L=st.sc.userData.__sefx;if(L){L.points.geometry.dispose();L.points.material.dispose();for(const b of L.auto)for(const q of b.meshes)q.m.material.dispose();L.auto.clear();delete st.sc.userData.__sefx}st.sc.traverse(o=>{if(o.isMesh&&o.material&&o.material!==undefined&&o.geometry===PLANE)o.material.dispose()})}};
 v.api=api;if(opts.autoplay!==false)api.start();return api}
const THC={};
function thumb(id,px){px=px||160;const key=id+'_'+px;if(!THC[key]){const c=document.createElement('canvas');c.width=c.height=px;const p=preview(c,id,{autoplay:false});
  const hero=E[id]&&E[id].x&&E[id].x.hero,n=hero?30:45,d=hero?20:30;p.render(0);p.sim(true);for(let i=1;i<n-1;i++)p.render(i/d);p.sim(false);p.render((n-1)/d);p.dispose();/* 中間只算動作不畫，縮圖快很多 */THC[key]=c}
 const o=document.createElement('canvas');o.width=o.height=px;o.getContext('2d').drawImage(THC[key],0,0);return o}
function info(id){const f=SE.FX[id];if(!f)return null;return{n:f.n,t:f.t,tn:SE.FXT[f.t],tc:SE.FXTC[f.t],d:DESC[id]||''}}

SE.fx={_pr:prR,_stage:mkStage,heroAdd,attach,burst,preview,thumb,artReady,info,DESC,_E:E,_atlas:atlasTex,_layer:s=>s&&s.userData.__sefx};
})();
