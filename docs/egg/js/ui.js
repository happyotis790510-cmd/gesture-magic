/* 偷蛋小英雄 3D — ui.js（介面：HUD、商店、寵物、圖鑑、孵化動畫、家長後台、搬家碼、直向提示、音效與語音）
   依賴 core.js（SE.*）。只碰 DOM，不碰 3D。介面見 CONTRACT.md 第 4 節。
   額外發出的事件（給 game.js 用）：
     'saveReplaced' {offline:0, reason:'load'|'reset'|'sell'}  存檔被換掉/寵物被賣掉，game 要重建寵物位置、清掉手上的蛋（reset/load）
     'sold' {slot}   賣掉第 slot 格寵物（已從 SE.S.slots 移除）
     'buy'  {k}      k='tm'|'slot'|'hat'|'boot'|'luck'|'cb'（合約）
     'modal' {on}    彈窗開關（game 也可直接用 SE.ui.isModal()）
     'tut'  {step}   孵化彈窗按「好棒！」時 tut 2→3 */
(function(){
const SE=window.SE;
const $=id=>document.getElementById(id);
const S=()=>SE.S;

/* ---------- 聲音 ---------- */
let AC=null;
function unlockAudio(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}else if(AC.state==='suspended'){try{AC.resume()}catch(e){}}}
function tone(f,d=.12,type='square',v=.08,f2){if(!AC||!S().voice)return;try{const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+d)}catch(e){}}
const sfx={
 note:f=>tone(f,.42,'triangle',.16),
 grab:()=>{tone(520,.1,'square',.07,900);setTimeout(()=>tone(900,.12,'square',.06,1300),90)},
 alarm:()=>{tone(700,.18,'sawtooth',.06,400);setTimeout(()=>tone(700,.18,'sawtooth',.06,400),200)},
 drop:()=>tone(400,.2,'triangle',.1,800),
 caught:()=>tone(300,.4,'sawtooth',.08,90),
 coin:()=>tone(1200,.08,'square',.04,1600),
 hatch:()=>[523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,.18,'triangle',.1),i*110)),
 buy:()=>{tone(660,.1,'triangle',.1);setTimeout(()=>tone(990,.14,'triangle',.1),90)},
 tick:()=>tone(880,.04,'square',.03),
 crack:()=>tone(260+Math.random()*120,.05,'square',.05,120),
 fx:t=>{const a=t>=3?[523,659,784,1047,1319,1568,2093]:t>=2?[587,740,880,1175,1480]:[660,880,1175,1568];a.forEach((f,i)=>setTimeout(()=>tone(f,.22,'triangle',.09),i*90));if(t>=2)setTimeout(()=>tone(2093,.5,'sine',.06,3136),a.length*90)},
 whoosh:()=>tone(200,.35,'sawtooth',.04,1400)};
let lastSay='',lastSayT=0,zhVoice=null;
function pickVoice(){try{const vs=speechSynthesis.getVoices();zhVoice=vs.find(v=>/zh[-_]TW/i.test(v.lang))||vs.find(v=>/^zh/i.test(v.lang))||null}catch(e){}}
try{speechSynthesis.onvoiceschanged=pickVoice;pickVoice()}catch(e){}
function say(t,queue){if(!S().voice||!t)return;const n=performance.now();if(t===lastSay&&n-lastSayT<4000)return;lastSay=t;lastSayT=n;
 try{if(!queue)speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='zh-TW';if(zhVoice)u.voice=zhVoice;u.rate=1.05;u.pitch=1.25;speechSynthesis.speak(u)}catch(e){}}


/* ---------- 提示文字（Logo 貼紙字、緞帶） ---------- */
// 彈窗（商店/寵物/圖鑑/孵化/後台）開著時，遊戲提示先存起來，等彈窗關掉再播，不蓋住彈窗內容。
// toast 只留最新一則、超過 6 秒就丟掉（「快跑回家」這種過時就沒意義）；banner（事件公告）留 20 秒。
const PEND={toast:null,banner:null};
let toastT=0,lastToast='',lastToastAt=0;
function toast(t,ms=2200){const n=performance.now();if(modal){PEND.toast={t,ms,at:n};return}
 if(t===lastToast&&n-lastToastAt<2500)return;lastToast=t;lastToastAt=n;const el=$('toast');if(!el)return;el.innerHTML=lt(t,'wh');
 el.classList.toggle('low',!!$('banner')?.classList.contains('show'));el.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),ms)}
let banT=0;
function banner(t){if(modal){PEND.banner={t,at:performance.now()};return}
 const b=$('banner');if(!b)return;b.innerHTML='<div class="ribbon"><span class="tail l"></span><span class="tail r"></span>'+lt(t,'sm')+'</div>';b.classList.add('show');
 $('toast')?.classList.add('low');clearTimeout(banT);banT=setTimeout(()=>{b.classList.remove('show');$('toast')?.classList.remove('low')},3500)}
function hideTips(){clearTimeout(toastT);clearTimeout(banT);$('toast')?.classList.remove('show','low');$('banner')?.classList.remove('show')}
function flushTips(){const n=performance.now(),b=PEND.banner,t=PEND.toast;PEND.banner=PEND.toast=null;
 if(b&&n-b.at<20000)setTimeout(()=>banner(b.t),260);
 if(t&&n-t.at<6000)setTimeout(()=>toast(t.t,t.ms),b?700:260)}

/* ---------- 繪圖工具（照 2D 版） ---------- */
function ol(g,w=4){g.lineWidth=w;g.strokeStyle='#4a2a12';g.lineJoin='round';g.lineCap='round'}
function ell(g,x,y,rx,ry,fill,stroke=true,rot=0){g.beginPath();g.ellipse(x,y,rx,ry,rot,0,Math.PI*2);if(fill){g.fillStyle=fill;g.fill()}if(stroke)g.stroke()}
function circ(g,x,y,r,fill,stroke=true){ell(g,x,y,r,r,fill,stroke)}
function poly(g,pts,fill,stroke=true){g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke)g.stroke()}
function rrect(g,x,y,w,h,r){g.beginPath();if(g.roundRect)g.roundRect(x,y,w,h,r);else{g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}}
function txt(g,t,x,y,size,col='#fff',w=5){g.font=`900 ${size}px "Noto Sans TC",system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';if(w>0){g.lineWidth=w;g.strokeStyle='#4a2a12';g.lineJoin='round';g.strokeText(t,x,y)}g.fillStyle=col;g.fillText(t,x,y)}
function star(g,x,y,r){g.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,rr=i%2?r*.35:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}g.closePath();g.fill()}
// 放大鏡圖示：1=加號（拉近）0=減號（拉遠）
function ICZ(g,p){g.save();g.lineCap='round';g.strokeStyle='#4a2a12';g.lineWidth=20;g.beginPath();g.moveTo(62,62);g.lineTo(82,82);g.stroke();g.strokeStyle='#ffb21f';g.lineWidth=9;g.stroke();g.beginPath();g.arc(40,40,29,0,7);g.fillStyle='#bdeeff';g.fill();g.strokeStyle='#4a2a12';g.lineWidth=8;g.stroke();g.lineWidth=9;g.beginPath();g.moveTo(26,40);g.lineTo(54,40);if(p){g.moveTo(40,26);g.lineTo(40,54)}g.stroke();g.restore()}
function mkGlow(c1,c2){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const gr=g.createRadialGradient(64,64,4,64,64,64);gr.addColorStop(0,c1);gr.addColorStop(.5,c2);gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return c}
const RBW=['#ff4f73','#ffb21f','#ffe94f','#62d26f','#45a8ff','#b264ff'];
const GLOW=[null,mkGlow('rgba(255,240,140,.95)','rgba(255,200,40,.45)'),mkGlow('rgba(255,255,255,.95)','rgba(200,120,255,.5)')];
const RGLOW=SE.RCOL.map(c=>mkGlow('rgba(255,255,255,.9)',c+'88'));

/* ---------- Gemini 圖（art/*.png） ---------- */
const IMG={};let imgPending=0;
// 載入畫面的真實進度（index.html 的 __LP）；載入畫面已經關掉就不用登記
const LP={add:()=>{try{if(window.__LP&&$('loading')){__LP.add();return true}}catch(e){}return false},done:()=>{try{window.__LP&&__LP.done()}catch(e){}}};
function tint(im,col,a){const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);g.globalCompositeOperation='source-atop';g.globalAlpha=a;
 if(col==='rb'){const gr=g.createLinearGradient(0,0,c.width,c.height);RBW.forEach((q,i)=>gr.addColorStop(i/5,q));g.fillStyle=gr}else g.fillStyle=col;g.fillRect(0,0,c.width,c.height);return c}
function loadArt(){const names=[...SE.PETS.filter(p=>p.img).map(p=>p.img),...SE.EGGIMG.filter(Boolean)];
 names.forEach(n=>{if(IMG[n])return;imgPending++;const lp=LP.add(),im=new Image();
  im.onload=()=>{try{IMG[n]={n:im,s:tint(im,'#2e3442',1),g:tint(im,'#ffcc33',.42),r:tint(im,'rb',.38)}}catch(e){IMG[n]={n:im,s:im,g:im,r:im}}if(lp)LP.done();done1()};
  im.onerror=()=>{if(lp)LP.done();done1()};im.src='art/'+n+'.png'})}
function done1(){if(--imgPending>0)return;SE.emit('artReady');// 圖都到了：重畫開著的清單
 if($('mShop')?.classList.contains('show'))renderShop();if($('mPets')?.classList.contains('show'))renderPets();if($('mDex')?.classList.contains('show'))renderDex()}

function drawEgg(g,x,y,e,k=1,t=0){
 if(e.ev){drawGiftEgg(g,x,y,(1+(e.s||0)*.28)*k,t,e.r);return}
 const EI=e.b!=null&&SE.EGGIMG[e.b]&&IMG[SE.EGGIMG[e.b]];const s=(1+(e.s||0)*.28)*k;
 if(EI){
  if(e.m){g.globalAlpha=.75+.25*Math.sin(t*4);g.drawImage(GLOW[e.m],x-46*s,y-66*s,92*s,92*s);g.globalAlpha=1}
  else if(e.r>=1){g.globalAlpha=.6;g.drawImage(RGLOW[e.r],x-40*s,y-60*s,80*s,80*s);g.globalAlpha=1}
  ol(g,3);ell(g,x,y,20*s,7*s,SE.RCOL[e.r]);
  const src=e.m===1?EI.g:e.m===2?EI.r:EI.n,h=50*s,w=h*src.width/src.height;g.drawImage(src,x-w/2,y-h+2*s,w,h);
  if(e.r>=2){g.fillStyle='#fff';star(g,x-14*s,y-40*s+Math.sin(t*5)*2,4*s);star(g,x+15*s,y-34*s,3.5*s)}
  return}
 if(e.m){g.globalAlpha=.75+.25*Math.sin(t*4);g.drawImage(GLOW[e.m],x-42*s,y-62*s,84*s,84*s);g.globalAlpha=1}
 else if(e.r>=1){g.globalAlpha=.55;g.drawImage(RGLOW[e.r],x-36*s,y-56*s,72*s,72*s);g.globalAlpha=1}
 g.save();g.translate(x,y);g.scale(s,s);ol(g,3.5);
 let fill=e.b!=null?(EGGCOL[e.b]||(SE.BIOMES[e.b]&&SE.BIOMES[e.b].sky)||SE.RCOL[e.r]):SE.RCOL[e.r];
 if(e.m===1)fill='#ffd447';
 if(e.m===2){const gr=g.createLinearGradient(-15,-40,15,0);RBW.forEach((c,i)=>gr.addColorStop(i/5,c));fill=gr}
 g.beginPath();g.moveTo(0,-40);g.bezierCurveTo(16,-40,19,-14,15,-6);g.bezierCurveTo(11,2,-11,2,-15,-6);g.bezierCurveTo(-19,-14,-16,-40,0,-40);g.fillStyle=fill;g.fill();
 // 主題花紋（沒 Gemini 圖的火山/太空蛋）
 if(!e.m&&e.b===4){g.save();g.clip();g.strokeStyle='#ffd23f';g.lineWidth=2.5;g.beginPath();g.moveTo(-12,-28);g.lineTo(-4,-22);g.lineTo(-8,-14);g.moveTo(6,-34);g.lineTo(10,-24);g.lineTo(4,-18);g.lineTo(9,-8);g.stroke();g.restore()}
 if(!e.m&&e.b===5){g.fillStyle='#ffe08a';star(g,-7,-24,4);star(g,6,-14,3);star(g,4,-32,2.5)}
 ol(g,3.5);g.beginPath();g.moveTo(0,-40);g.bezierCurveTo(16,-40,19,-14,15,-6);g.bezierCurveTo(11,2,-11,2,-15,-6);g.bezierCurveTo(-19,-14,-16,-40,0,-40);g.stroke();
 if(!e.m&&e.b===5){g.lineWidth=3;g.strokeStyle='#ffb6e0';g.beginPath();g.ellipse(0,-18,22,5,-.25,0,Math.PI);g.stroke();ol(g,3.5)}
 g.fillStyle='rgba(255,255,255,.55)';[[-6,-26,3.5],[6,-16,4.5],[-3,-10,2.5],[7,-31,2.5]].forEach(p=>{g.beginPath();g.arc(p[0],p[1],p[2],0,7);g.fill()});
 g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.ellipse(-7,-30,3,6,-.4,0,7);g.fill();
 ell(g,0,1,15,4.5,SE.RCOL[e.r]);
 if(e.r>=2){g.fillStyle='#fff';[[-11,-36],[12,-34]].forEach(p=>star(g,p[0],p[1]+Math.sin(t*5)*2,4))}
 g.restore()}
/* ---------- R7 聖誕：禮物盒蛋、聖誕帽、聖誕襪、禮物盒（2D 畫法） ---------- */
const EGGP=g=>{g.beginPath();g.moveTo(0,-40);g.bezierCurveTo(16,-40,19,-14,15,-6);g.bezierCurveTo(11,2,-11,2,-15,-6);g.bezierCurveTo(-19,-14,-16,-40,0,-40)};
function drawGiftEgg(g,x,y,s,t=0,r=0){g.save();g.translate(x,y);g.scale(s,s);
 const gl=g.createRadialGradient(0,-20,2,0,-20,40);gl.addColorStop(0,'rgba(255,240,150,.85)');gl.addColorStop(1,'rgba(255,240,150,0)');g.globalAlpha=.55+.2*Math.sin(t*3);g.fillStyle=gl;g.fillRect(-42,-62,84,84);g.globalAlpha=1;
 ol(g,3.5);ell(g,0,1,15,4.5,r>=2?'#ffc21f':'#2fc35a');
 const gr=g.createLinearGradient(-16,-40,16,0);gr.addColorStop(0,'#fffbd0');gr.addColorStop(.45,'#ffe14f');gr.addColorStop(1,'#f0a000');EGGP(g);g.fillStyle=gr;g.fill();
 g.save();EGGP(g);g.clip();
 g.fillStyle='rgba(255,255,255,.9)';[[-9,-30],[9,-24],[-10,-12],[10,-9],[2,-35]].forEach(p=>{g.beginPath();g.arc(p[0],p[1],1.6,0,7);g.fill()});
 const rb=g.createLinearGradient(-5,0,5,0);rb.addColorStop(0,'#c4232a');rb.addColorStop(.5,'#ff5a4f');rb.addColorStop(1,'#c4232a');g.fillStyle=rb;g.fillRect(-4.5,-44,9,48);
 g.strokeStyle='rgba(74,42,18,.55)';g.lineWidth=1.6;g.strokeRect(-4.5,-44,9,48);g.restore();
 ol(g,3.5);EGGP(g);g.stroke();
 // 蝴蝶結
 g.save();g.translate(0,-41);g.rotate(Math.sin(t*2.4)*.06);ol(g,3);
 ell(g,-8,-3,8,5.2,'#ef3b36',true,-.35);ell(g,8,-3,8,5.2,'#ef3b36',true,.35);poly(g,[-3,0,-8,9,-1,5],'#c4232a');poly(g,[3,0,8,9,1,5],'#c4232a');circ(g,0,-1,3.6,'#ff6a5a');g.restore();
 g.fillStyle='rgba(255,255,255,.8)';g.beginPath();g.ellipse(-8,-28,2.6,5.5,-.4,0,7);g.fill();
 if(r>=1){g.fillStyle='#fff';star(g,-15,-36+Math.sin(t*5)*2,3.5);star(g,15,-30,3)}
 g.restore()}
function giftEggCanvas(px,r){if(has3DThumb()){const c=thumbEl('egg',{b:SE.xmas?SE.xmas.hiBiome():0,r:r||0,s:0,m:0,ev:1});c.classList.add('xg3');return c}const c=document.createElement('canvas');c.width=c.height=px||128;const g=c.getContext('2d');const k=c.width/128;drawGiftEgg(g,64*k,110*k,2.1*k,1,r||0);c.className='th';return c}
const XFB={
 gift:g=>{ol(g,6);// 禮物盒
  const bx=g.createLinearGradient(0,40,0,88);bx.addColorStop(0,'#ff7a6a');bx.addColorStop(1,'#d8302b');rrect(g,18,44,60,42,8);g.fillStyle=bx;g.fill();g.stroke();
  const ld=g.createLinearGradient(0,30,0,50);ld.addColorStop(0,'#ff9d8c');ld.addColorStop(1,'#ef4a40');rrect(g,11,31,74,18,7);g.fillStyle=ld;g.fill();g.stroke();
  const rb=g.createLinearGradient(40,0,56,0);rb.addColorStop(0,'#ffb21f');rb.addColorStop(.5,'#fff27a');rb.addColorStop(1,'#ffb21f');g.fillStyle=rb;g.fillRect(41,31,14,55);ol(g,4);g.strokeRect(41,31,14,55);
  ol(g,5);ell(g,35,22,13,8,'#ffd23f',true,-.45);ell(g,61,22,13,8,'#ffd23f',true,.45);circ(g,48,27,6.5,'#ffe14f');
  g.fillStyle='rgba(255,255,255,.55)';g.fillRect(22,50,14,5);g.fillRect(22,58,7,4);
  g.fillStyle='#fff';[[84,18,6],[12,20,5]].forEach(([x,y,r])=>spark4(g,x,y,r,'#fff6a8'))},
 hat:g=>{ol(g,6);// 聖誕帽
  const hg=g.createLinearGradient(20,20,70,70);hg.addColorStop(0,'#ff6a5a');hg.addColorStop(1,'#d42a2a');g.beginPath();g.moveTo(16,66);g.quadraticCurveTo(30,22,62,14);g.quadraticCurveTo(84,12,86,36);g.quadraticCurveTo(76,30,70,34);g.quadraticCurveTo(78,50,80,66);g.closePath();g.fillStyle=hg;g.fill();g.stroke();
  g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.ellipse(38,42,5,12,.5,0,7);g.fill();
  ol(g,5);circ(g,84,40,10,'#fff');rrect(g,8,60,80,22,11);g.fillStyle='#fff';g.fill();g.stroke();
  g.fillStyle='#e6eef8';[[22,72],[40,74],[58,72],[74,73]].forEach(([x,y])=>{g.beginPath();g.arc(x,y,4,0,7);g.fill()})},
 sock:g=>{ol(g,6);// 聖誕襪
  const sg=g.createLinearGradient(0,20,0,90);sg.addColorStop(0,'#ff6a5a');sg.addColorStop(1,'#cf2a2a');g.beginPath();g.moveTo(30,26);g.lineTo(62,26);g.lineTo(62,58);g.quadraticCurveTo(62,70,74,72);g.quadraticCurveTo(88,76,84,86);g.quadraticCurveTo(80,94,60,90);g.lineTo(42,86);g.quadraticCurveTo(26,82,28,64);g.closePath();g.fillStyle=sg;g.fill();g.stroke();
  ol(g,4);g.beginPath();g.moveTo(64,74);g.quadraticCurveTo(88,76,84,86);g.quadraticCurveTo(80,94,62,90);g.quadraticCurveTo(70,84,64,74);g.fillStyle='#2fc35a';g.fill();g.stroke();
  ol(g,5);rrect(g,24,12,44,18,9);g.fillStyle='#fff';g.fill();g.stroke();
  g.fillStyle='#ffd23f';ol(g,3);g.save();g.translate(46,50);g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?5:11;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.closePath();g.fill();g.stroke();g.restore()},
 coins:g=>{// 金幣堆
  const one=(x,y,r)=>{const gr=g.createRadialGradient(x-r*.3,y-r*.35,1,x,y,r);gr.addColorStop(0,'#fff3a0');gr.addColorStop(.55,'#ffc21a');gr.addColorStop(1,'#e09a00');ol(g,4.5);circ(g,x,y,r,gr);g.lineWidth=2.5;g.strokeStyle='rgba(160,100,0,.6)';g.beginPath();g.arc(x,y,r*.6,0,7);g.stroke()};
  one(30,66,20);one(66,66,20);one(48,46,22);g.fillStyle='#fff';spark4(g,78,24,8,'#fff6a8');spark4(g,18,30,6,'#fff')},
 bigcoins:g=>{const one=(x,y,r)=>{const gr=g.createRadialGradient(x-r*.3,y-r*.35,1,x,y,r);gr.addColorStop(0,'#fff3a0');gr.addColorStop(.55,'#ffc21a');gr.addColorStop(1,'#e09a00');ol(g,4);circ(g,x,y,r,gr);g.lineWidth=2;g.strokeStyle='rgba(160,100,0,.6)';g.beginPath();g.arc(x,y,r*.6,0,7);g.stroke()};
  ol(g,5);rrect(g,14,58,68,28,8);g.fillStyle='#b86a2a';g.fill();g.stroke();one(26,52,15);one(70,52,15);one(38,40,16);one(58,40,16);one(48,26,17);
  ol(g,4);g.fillStyle='#ffd23f';rrect(g,14,58,68,8,4);g.fill();g.stroke();g.fillStyle='#fff';spark4(g,84,16,9,'#fff6a8');spark4(g,12,22,7,'#fff')}};
function xCanvas(k,px){const c=document.createElement('canvas');c.width=c.height=px||96;const g=c.getContext('2d');g.scale(c.width/96,c.width/96);try{XFB[k](g)}catch(e){}return c}
const isXPet=p=>!!p&&(p.ev===1||(SE.petId(p)>=SE.XPID0&&SE.petId(p)<SE.XPID0+SE.XPETS.length));
// 產生器寵物（id 36+，只有 a 原型）的 2D 退回畫法：原型 → 耳朵型
const ARCH_E={bunny:'long',fox:'tri',cat:'tri',dog:'round',mouse:'round',panda:'round',bear:'round',monkey:'round',lion:'round',sheep:'round',pig:'round',deer:'round',horse:'tri',dragon:'horn',dino:'none',bird:'comb',owl:'tri',slime:'none',snake:'none',frog:'none',turtle:'none',crab:'none',seal:'none',penguin:'none',fish:'none',octopus:'none',robot:'none',bee:'none',ghost:'none'};
const EGGCOL=['#fff2d0','#a8e0f5','#bfe8c8','#d8efff','#ff8a4a','#9a7fe0','#ffc2e2','#7fd6e8','#f4f8ff','#b9a3ff','#c9d2de','#ffe6a8'];

function drawPet(g,id,sz,m,t,sil){
 const P=SE.PETS[id];let c=P.c,c2=P.c2;
 const PI_=P.img&&IMG[P.img];
 if(PI_){const sq=1+Math.sin(t*3+id)*.045,k=SE.SZDRAW[sz||0],src=sil?PI_.s:m===1?PI_.g:m===2?PI_.r:PI_.n,h=56,w=h*src.width/src.height;g.save();g.scale(k*sq,k/sq);g.drawImage(src,-w/2,-h+2,w,h);if(m&&!sil){g.fillStyle='#fff';star(g,-22,-44+Math.sin(t*5)*3,5);star(g,24,-36+Math.cos(t*5)*3,4)}g.restore();return}
 if(m===1){c='#ffcc33';c2='#fff0a0'}else if(m===2){c=`hsl(${(t*90)%360},88%,62%)`;c2='#ffffff'}
 if(sil){c=c2='#2e3442'}
 const sq=1+Math.sin(t*3+id)*.045,k=SE.SZDRAW[sz||0];
 g.save();g.scale(k*sq,k/sq);ol(g,3.5);
 const e=P.e||ARCH_E[P.a]||'round',x=P.x;
 if(x==='wings'){ell(g,-26,-28,13,8,c2,true,-.5);ell(g,26,-28,13,8,c2,true,.5)}
 if(x==='flame'){poly(g,[-14,-30,-28,-46,-18,-44,-24,-58,-6,-38],sil?c:'#ffb21f');poly(g,[14,-30,28,-46,18,-44,24,-58,6,-38],sil?c:'#ffb21f')}
 if(x==='tail'){g.lineWidth=9;g.strokeStyle='#4a2a12';g.beginPath();g.moveTo(16,-12);g.quadraticCurveTo(38,-10,34,-30);g.stroke();g.lineWidth=5;g.strokeStyle=c;g.stroke();ol(g,3.5)}
 if(e==='long'){ell(g,-9,-44,6,16,c,true,-.2);ell(g,9,-44,6,16,c,true,.2);if(!sil){ell(g,-9,-44,2.5,10,'#ffb6c8',false,-.2);ell(g,9,-44,2.5,10,'#ffb6c8',false,.2)}}
 if(e==='round'){circ(g,-15,-35,8,c);circ(g,15,-35,8,c)}
 if(e==='tri'){poly(g,[-20,-28,-14,-50,-4,-36],c);poly(g,[20,-28,14,-50,4,-36],c)}
 if(e==='horn'){poly(g,[-10,-36,-13,-54,-3,-38],sil?c:'#fff3c4');poly(g,[10,-36,13,-54,3,-38],sil?c:'#fff3c4')}
 if(e==='comb'){const cc=sil?c:'#ff4b4b';circ(g,-6,-40,5,cc);circ(g,0,-44,6,cc);circ(g,6,-40,5,cc)}
 ell(g,0,-20,22,19,c);
 ell(g,-9,-2,7,4,c);ell(g,9,-2,7,4,c);
 if(!sil){ell(g,0,-13,13,9,c2,false);
  if(x==='spikes'){g.strokeStyle='#2f6b2a';g.lineWidth=2;[[-16,-26],[-12,-10],[14,-24],[16,-12],[0,-34]].forEach(p=>{g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(p[0]+3,p[1]-4);g.stroke()});ol(g,3.5)}
  circ(g,-8,-24,6,'#fff');circ(g,8,-24,6,'#fff');circ(g,-7,-23.5,3.2,'#1b1b1b',false);circ(g,9,-23.5,3.2,'#1b1b1b',false);circ(g,-6,-25,1.2,'#fff',false);circ(g,10,-25,1.2,'#fff',false);
  g.globalAlpha=.45;ell(g,-15,-15,4,2.5,'#ff7aa0',false);ell(g,15,-15,4,2.5,'#ff7aa0',false);g.globalAlpha=1;
  if(x==='beak')poly(g,[-5,-17,5,-17,0,-10],'#ffa43a');
  else{g.lineWidth=2.5;g.beginPath();g.arc(0,-17,3.5,.2,Math.PI-.2);g.stroke();ol(g,3.5)}
  if(x==='acorn'){ell(g,0,-37,17,8,'#7a4a20');g.beginPath();g.moveTo(0,-45);g.lineTo(2,-51);g.stroke()}
 }
 if(m&&!sil){g.fillStyle='#fff';star(g,-20,-40+Math.sin(t*5)*3,5);star(g,22,-34+Math.cos(t*5)*3,4)}
 g.restore()}


/* ---------- HUD ---------- */
let lastC=null,lastS=null;
function bump(id){const el=$(id);if(!el)return;el.classList.remove('bump');void el.offsetWidth;el.classList.add('bump')}
// 大數字（兆京垓秭穰）不爆版：字數多就縮字
function fitNum(el,t){if(!el)return;if(el.textContent!==t)el.textContent=t;const n=t.length;el.classList.toggle('lg',n>=6&&n<9);el.classList.toggle('xl',n>=9)}
function refreshHUD(){const s=S();
 if(lastC!==null&&Math.floor(s.coins)!==lastC)bump('pCoin');if(lastS!==null&&Math.floor(s.sp)!==lastS)bump('pSpd');lastC=Math.floor(s.coins);lastS=Math.floor(s.sp);
 fitNum($('coins'),SE.fmt(s.coins));fitNum($('spd'),SE.fmt(s.sp));
 const v=$('bVoice');if(v){v.classList.toggle('muted',!s.voice);const t=$('vTxt');if(t)t.textContent=s.voice?'聲音：開':'聲音：關'}}
function coinTarget(){const el=$('icCoin')||$('coins');if(!el)return{x:40,y:30};const r=el.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}}
function coinGlow(){const el=$('icCoin');if(!el)return;el.classList.remove('glow');void el.offsetWidth;el.classList.add('glow')}
/* ---------- HUD 圖示：先載 art/ic_*.png，失敗就用 canvas 畫 ---------- */
const FB={
 coin:g=>{const gr=g.createRadialGradient(36,34,4,48,48,40);gr.addColorStop(0,'#fff3a0');gr.addColorStop(.55,'#ffc21a');gr.addColorStop(1,'#e09a00');ol(g,6);circ(g,48,48,38,gr);g.lineWidth=4;g.strokeStyle='rgba(160,100,0,.7)';g.beginPath();g.arc(48,48,24,0,7);g.stroke();txt(g,'$',48,50,34,'#fff4b0',0)},
 boot:g=>{ol(g,6);g.beginPath();g.moveTo(30,14);g.lineTo(58,14);g.lineTo(58,52);g.quadraticCurveTo(86,56,86,74);g.lineTo(86,82);g.lineTo(18,82);g.lineTo(18,70);g.quadraticCurveTo(30,64,30,52);g.closePath();g.fillStyle='#45a8ff';g.fill();g.stroke();g.fillStyle='#fff';g.fillRect(20,70,64,7);ol(g,6);g.strokeRect(20,70,64,7);g.fillStyle='rgba(255,255,255,.6)';[[38,26],[38,38]].forEach(p=>g.fillRect(p[0],p[1],16,4))},
 shop:g=>{ol(g,6);rrect(g,18,44,60,40,8);g.fillStyle='#fff6d6';g.fill();g.stroke();g.beginPath();g.moveTo(12,42);g.lineTo(22,16);g.lineTo(74,16);g.lineTo(84,42);g.closePath();g.fillStyle='#ff5a4f';g.fill();g.stroke();g.fillStyle='#fff';g.beginPath();g.moveTo(32,16);g.lineTo(28,42);g.lineTo(40,42);g.lineTo(42,16);g.moveTo(54,16);g.lineTo(56,42);g.lineTo(68,42);g.lineTo(64,16);g.fill();ol(g,6);g.beginPath();g.moveTo(12,42);g.lineTo(22,16);g.lineTo(74,16);g.lineTo(84,42);g.closePath();g.stroke();const gr=g.createRadialGradient(44,58,2,48,62,14);gr.addColorStop(0,'#fff3a0');gr.addColorStop(1,'#ffc21a');circ(g,48,64,12,gr)},
 pets:g=>{g.save();g.translate(48,84);g.scale(1.25,1.25);drawPet(g,0,0,0,0,false);g.restore()},
 dex:g=>{ol(g,6);rrect(g,16,14,64,70,8);g.fillStyle='#45a8ff';g.fill();g.stroke();rrect(g,26,24,44,50,5);g.fillStyle='#fff';g.fill();g.stroke();g.save();g.translate(48,66);g.scale(.62,.62);drawPet(g,0,0,0,0,true);g.restore();txt(g,'?',48,40,22,'#ffd23f',4)},
 gear:g=>{g.save();g.translate(48,48);ol(g,6);g.beginPath();for(let i=0;i<16;i++){const a=i/16*Math.PI*2,r=i%2?30:40;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.closePath();g.fillStyle='#e6ebf1';g.fill();g.stroke();circ(g,0,0,13,'#8a96a8');g.restore()},
 sound:g=>{ol(g,6);poly(g,[14,38,30,38,52,18,52,78,30,58,14,58],'#fff');g.lineWidth=6;g.strokeStyle='#fff';g.beginPath();g.arc(52,48,16,-.9,.9);g.stroke();g.beginPath();g.arc(52,48,30,-.9,.9);g.stroke()},
 zin:g=>{ICZ(g,1)},zout:g=>{ICZ(g,0)},
 save:g=>{// 磁碟片＋向下箭頭
  ol(g,6);g.beginPath();g.moveTo(14,12);g.lineTo(70,12);g.lineTo(86,28);g.lineTo(86,86);g.lineTo(14,86);g.closePath();g.fillStyle='#4aa8ff';g.fill();g.stroke();
  g.fillStyle='#fff';g.fillRect(28,14,36,24);g.strokeRect(28,14,36,24);g.fillStyle='#4a2a12';g.fillRect(50,18,8,15);
  g.fillStyle='#fff8e6';g.fillRect(26,52,48,33);g.strokeRect(26,52,48,33);g.fillStyle='#3cc95a';g.font='900 30px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('✓',50,70)},
 fx:g=>{// 魔法星：彩虹星星＋小閃光
  g.save();g.translate(48,50);ol(g,6);g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?17:36;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.closePath();
  const gr=g.createLinearGradient(-30,-34,30,30);['#ff6f8f','#ffb21f','#ffe14f','#5fd068','#45a8ff','#b264ff'].forEach((c,i)=>gr.addColorStop(i/5,c));g.fillStyle=gr;g.fill();g.stroke();
  g.fillStyle='rgba(255,255,255,.75)';g.beginPath();g.ellipse(-8,-12,5,9,-.5,0,7);g.fill();g.restore();
  g.fillStyle='#fff';ol(g,3);[[80,18,9],[16,22,7],[82,76,6]].forEach(([x,y,r])=>{g.beginPath();g.moveTo(x,y-r);g.quadraticCurveTo(x,y,x+r,y);g.quadraticCurveTo(x,y,x,y+r);g.quadraticCurveTo(x,y,x-r,y);g.quadraticCurveTo(x,y,x,y-r);g.fillStyle='#fff6a8';g.fill();g.stroke()})},
 gift:g=>XFB.gift(g),sock:g=>XFB.sock(g),hat:g=>XFB.hat(g),
 cloud:g=>{ol(g,6);g.beginPath();g.arc(32,58,18,Math.PI*.5,Math.PI*1.5);g.arc(48,38,22,Math.PI,Math.PI*1.95);g.arc(68,54,20,-Math.PI*.6,Math.PI*.5);g.closePath();g.fillStyle='#fff';g.fill();g.stroke()}};
function fbCanvas(k){const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');try{(FB[k]||FB.gear)(g)}catch(e){}return c}
function setupIcons(root){(root||document).querySelectorAll('.ic[data-img],.ic[data-fb]').forEach(el=>{if(el._done)return;el._done=1;const k=el.dataset.fb;
 if(!el.dataset.img){el.textContent='';el.appendChild(fbCanvas(k));return}// 沒有 PNG：直接用 canvas 畫
 const lp=LP.add(),im=new Image();im.alt='';im.draggable=false;im.onload=()=>{el.textContent='';el.appendChild(im);if(lp)LP.done()};im.onerror=()=>{el.textContent='';el.appendChild(fbCanvas(k));if(lp)LP.done()};
 el.appendChild(fbCanvas(k));im.src='art/'+el.dataset.img+'.png'})}
let actOn=null;
function setAct(on){on=!!on;if(on===actOn)return;actOn=on;$('act').classList.toggle('on',on)}
let pwKey='';
function setPw(bi,win){const k=bi<0?'x':bi+':'+(win?1:0);if(k===pwKey)return;pwKey=k;const pw=$('pw');
 if(bi<0){pw.style.display='none';return}pw.style.display='flex';pw.classList.toggle('lose',!win);
 $('pwf').classList.toggle('sad',!win);$('pwt').textContent=win?'跑得贏':'跑不贏'}
let cloudTipT=0;
function setCloudText(t){const a=$('cloud');if(a){a.title=t;a.setAttribute('aria-label','存檔：'+t);a.classList.toggle('ok',/✓/.test(t));a.classList.toggle('err',/不了|連不上/.test(t))}
 const tp=$('cloudTip');if(tp)tp.textContent=t;const b=$('aCloud');if(b)b.textContent=t}
function showCloudTip(){const tp=$('cloudTip');if(!tp)return;tp.classList.add('show');clearTimeout(cloudTipT);cloudTipT=setTimeout(()=>tp.classList.remove('show'),2500)}
/* R8 手動存檔：等雲端真的寫完才說「存好了」；每 10 分鐘提醒一次 */
let saving=false,lastManual=Date.now(),saveT=0;
async function manualSave(){if(saving)return;saving=true;unlockAudio();setMenu(false);const b=$('bSave'),t=$('bSaveT');clearTimeout(saveT);
 b.classList.remove('good','bad','remind');b.classList.add('busy');t.textContent='存檔中';
 let r={cloud:false,local:false};try{r=await SE.saveNow()}catch(e){}
 b.classList.remove('busy');saving=false;
 if(SE.WEB&&r.local)r.cloud=true;if(r.cloud){lastManual=Date.now();b.classList.add('good');t.textContent='存好了';sfx.buy();banner('存檔成功！可以放心離開');say('存檔成功')}
 else if(r.local){b.classList.add('bad');t.textContent='再按';toast('先存在這台了，雲端還沒連上，等一下再按一次',3500);say('雲端還沒連上，等一下再按一次')}
 else{b.classList.add('bad');t.textContent='再按';toast('還沒存好，請再按一次',3500);say('還沒存好，請再按一次')}
 saveT=setTimeout(()=>{b.classList.remove('good','bad');t.textContent='存檔'},r.cloud?3000:6000)}
function remindSave(){if(saving||modal||document.hidden||Date.now()-lastManual<600000)return;lastManual=Date.now();const b=$('bSave');b.classList.add('remind');setTimeout(()=>b.classList.remove('remind'),6000);toast('要離開前，記得按「存檔」喔！',3500);say('要離開前，記得按存檔喔')}
/* 這台沒有紀錄時，先等雲端把存檔拿回來再開始玩，免得看起來像歸零 */
function waitCloud(){if(SE.hadLocal||!window.claude||!window.claude.use)return;const w=$('saveWait');w.classList.add('show');let off=false;
 const close=()=>{if(off)return;off=true;w.classList.remove('show')};
 SE.on('cloudLoad',close);SE.on('saveReplaced',close);
 setTimeout(()=>{if(!off){close();toast('還沒連上雲端，連上後會自動拿回你的存檔',4500)}},15000)}
function setMenu(on){const m=$('menu'),b=$('bMenu');if(!m)return;m.classList.toggle('show',!!on);if(b)b.setAttribute('aria-expanded',on?'true':'false')}

/* ---------- 彈窗 ---------- */
let modal=false;
function openModal(id){setMenu(false);hideTips();document.querySelectorAll('.modal').forEach(m=>m.classList.remove('show'));const m=$(id);if(m){m.classList.add('show');const b=m.querySelector('.body');if(b)b.scrollTop=0}
 modal=true;$('act').style.display='none';SE.emit('modal',{on:true})}
function closeModal(){stopHatch();if($('mFx')?.classList.contains('show')){stopPreviews();FTQ.length=0;const g=$('fxG');if(g)g.innerHTML=''}document.querySelectorAll('.modal').forEach(m=>m.classList.remove('show'));modal=false;$('act').style.display='';SE.emit('modal',{on:false});flushTips()}
const isModal=()=>modal;

/* ---------- 小工具：Logo 字、標籤 ---------- */
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function lt(t,cls){t=esc(t);return '<span class="lt '+(cls||'')+'" data-t="'+t+'"><i>'+t+'</i></span>'}
function tagEl(t,cls){const sp=document.createElement('span');sp.className='tag '+(cls||'');sp.textContent=t;return sp}
function rarTag(r){const sp=tagEl(SE.RN[r],'r'+r);const st=document.createElement('span');st.className='st';st.textContent='★'.repeat(r+1);sp.appendChild(st);return sp}
function petTags(p,noFx){const tg=document.createElement('div');tg.className='tags';if(isXPet(p))tg.appendChild(tagEl('聖誕限定','xm'));tg.appendChild(rarTag(p.r));if(p.s)tg.appendChild(tagEl(SE.SZN[p.s],'sz'));if(p.m)tg.appendChild(tagEl(SE.MN[p.m],p.m===1?'gold':'rb'));const ft=p.fx&&fxTag(p.fx);if(ft&&!noFx)tg.appendChild(ft);return tg}
function petLabel(p){return (p.m?SE.MN[p.m]:'')+(p.s?SE.SZN[p.s]:'')+SE.PETS[SE.petId(p)].n}
const coinH=c=>'<span class="coin '+(c||'sm')+'"></span>';

/* ---------- 縮圖：優先用 SE.items.thumb（3D），沒有就用 2D 畫法 ---------- */
const TPX=160;
const has3DThumb=()=>!!(SE.items&&typeof SE.items.thumb==='function');
function blank(c){try{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,W=c.width;for(let y=W*.2|0;y<W*.9;y+=W/10|0)for(let x=W*.15|0;x<W*.85;x+=W/10|0)if(d[(y*W+x)*4+3]>10)return false;return true}catch(e){return false}}
function draw2D(c,kind,a){const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);const k=c.width/144;g.save();g.scale(k,k);
 if(kind==='egg'){drawEgg(g,72,124,Object.assign({},a,{s:0}),2)}else{g.translate(72,122);g.scale(1.9,1.9);drawPet(g,a.id,0,a.m||0,0,a.sil)}g.restore()}
const TQ=[];let tqOn=false;
function pumpThumbs(){if(tqOn)return;tqOn=true;requestAnimationFrame(function step(){const t0=performance.now();
 while(TQ.length&&performance.now()-t0<14){const [c,kind,a,lp]=TQ.shift();if(lp)LP.done();if(!c.isConnected)continue;let ok=false;
  try{const src=SE.items.thumb(kind,a,TPX);if(src&&src.width&&!blank(src)){const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.drawImage(src,0,0,c.width,c.height);ok=true}}catch(e){}
  if(!ok)draw2D(c,kind,a);c.classList.remove('wait')}
 if(TQ.length)requestAnimationFrame(step);else tqOn=false})}
function thumbEl(kind,a){const c=document.createElement('canvas');c.width=c.height=TPX;c.className='th';
 if(has3DThumb()){c.classList.add('wait');TQ.push([c,kind,a,LP.add()]);pumpThumbs()}else draw2D(c,kind,a);return c}
// 合約：petThumb(id,size,mut,sil)
function petThumb(id,size,mut,sil){return thumbEl('pet',{id,s:size||0,m:mut||0,sil:!!sil})}
function eggThumb(e){return thumbEl('egg',{b:e.b,r:e.r,s:0,m:e.m||0,ev:e.ev===1?1:0})}
function xHat(el){const h=document.createElement('span');h.className='xhat';h.title='聖誕限定';el.appendChild(h)}

/* ---------- R5 光影特效：共用小工具 ---------- */
const FXN=()=>SE.FXN||((SE.FX&&SE.FX.length-1)||0);
const fxOf=id=>(id>0&&SE.FX&&SE.FX[id])||null;
const fxTC=t=>(SE.FXTC&&SE.FXTC[t])||'#ffd23f';
const fxTN=t=>(SE.FXT&&SE.FXT[t])||'';
const fxB=t=>(SE.FXB&&SE.FXB[t])||1;
const fxMul=t=>'×'+String(fxB(t)).replace(/\.0$/,'');
function fxTag(id){const f=fxOf(id);if(!f)return null;const sp=tagEl(f.n,'fx t'+f.t);sp.style.setProperty('--c',fxTC(f.t));sp.insertAdjacentHTML('afterbegin','<i class="fxs">✦</i>');return sp}
// 小角標＋光暈（寵物卡片、孵化格縮圖）
function fxMark(el,id){const f=fxOf(id);if(!f)return;el.classList.add('hasfx','fxt'+f.t);el.style.setProperty('--fxc',fxTC(f.t));
 const b=document.createElement('span');b.className='fxb';b.title=f.n;b.textContent='✦';el.appendChild(b)}
// 2D 退回預覽（SE.fx.preview 不存在時用）：依特效顏色畫環繞星光；等級越高越華麗
function fxCol(f,i,t){const c=f.cols[i%f.cols.length];return c==='rainbow'?'hsl('+((t*120+i*47)%360)+',95%,62%)':c}
function spark4(g,x,y,r,c){g.fillStyle=c;g.beginPath();g.moveTo(x,y-r);g.quadraticCurveTo(x,y,x+r,y);g.quadraticCurveTo(x,y,x,y+r);g.quadraticCurveTo(x,y,x-r,y);g.quadraticCurveTo(x,y,x,y-r);g.fill()}
function drawFx2D(g,id,W,H,t,sil){const f=fxOf(id);g.clearRect(0,0,W,H);if(!f)return;const cx=W/2,cy=H*.54,R=Math.min(W,H)*.42,tc=fxTC(f.t);
 if(sil){g.save();g.globalAlpha=.9;g.fillStyle='#3a3f52';for(let i=0;i<8;i++){const a=i/8*Math.PI*2;spark4(g,cx+Math.cos(a)*R*.62,cy+Math.sin(a)*R*.5,R*.16,'#3a3f52')}spark4(g,cx,cy,R*.5,'#3a3f52');g.restore();return}
 const gl=g.createRadialGradient(cx,cy,0,cx,cy,R*1.15);gl.addColorStop(0,'rgba(255,255,255,.95)');gl.addColorStop(.35,fxCol(f,0,t)+'');gl.addColorStop(1,'rgba(255,255,255,0)');g.globalAlpha=.55;g.fillStyle=gl;g.fillRect(0,0,W,H);g.globalAlpha=1;
 if(f.t>=2){g.save();g.translate(cx,cy);g.rotate(t*.6);for(let j=0;j<12;j++){g.rotate(Math.PI/6);g.globalAlpha=.28;g.fillStyle=j%2?tc:'#fff';g.beginPath();g.moveTo(0,0);g.lineTo(-R*.14,-R*1.3);g.lineTo(R*.14,-R*1.3);g.fill()}g.restore();g.globalAlpha=1}
 if(f.t>=3){g.lineWidth=R*.06;g.strokeStyle=fxCol(f,1,t);g.globalAlpha=.6+.3*Math.sin(t*4);g.beginPath();g.ellipse(cx,cy,R*.95,R*.42,Math.sin(t)*.2,0,7);g.stroke();g.globalAlpha=1}
 const N=8+f.t*5,mode=id%4;g.save();g.globalCompositeOperation='lighter';
 for(let i=0;i<N;i++){const ph=i/N,a=ph*Math.PI*2+t*(1.2+f.t*.3)*(mode===2?-1:1);let x,y,r=R*(.07+.05*((i*37%10)/10))*(1+.35*Math.sin(t*5+i));
  if(mode===0){x=cx+Math.cos(a)*R*.7;y=cy+Math.sin(a)*R*.45}
  else if(mode===1){const u=(ph+t*.45)%1;x=cx+Math.sin(i*2.3+t*2)*R*.55;y=cy+R*.6-u*R*1.3;r*=1-u*.5}
  else if(mode===2){const u=(ph+t*.3)%1;x=cx+Math.cos(a*2)*R*u*.95;y=cy+Math.sin(a*2)*R*u*.6}
  else{const u=(ph+t*.6)%1;x=cx-R*.9+u*R*1.8;y=cy+Math.sin(u*Math.PI*2+i)*R*.35}
  spark4(g,x,y,r*1.6,fxCol(f,i,t))}
 g.restore();spark4(g,cx,cy,R*(.28+.04*Math.sin(t*3)),'#fff');spark4(g,cx,cy,R*(.18+.03*Math.sin(t*3)),fxCol(f,0,t))}
const PV=[];let pvOn=false;// 開著的預覽（外部 handle 或 2D 退回）
function pvLoop(){if(pvOn)return;pvOn=true;requestAnimationFrame(function st(now){for(let i=PV.length-1;i>=0;i--){const v=PV[i];if(!v.c.isConnected){PV.splice(i,1);continue}if(v.fb)try{drawFx2D(v.g,v.id,v.c.width,v.c.height,now/1000+v.ph,v.sil)}catch(e){}}
 if(PV.some(v=>v.fb))requestAnimationFrame(st);else pvOn=false})}
function fxPreview(c,id,sil){let h=null,fb=true;
 if(!sil&&SE.fx&&typeof SE.fx.preview==='function'){try{h=SE.fx.preview(c,id);fb=false}catch(e){console.warn('fx.preview',e);fb=true}}
 PV.push({c,id,h,fb,sil,g:fb?c.getContext('2d'):null,ph:Math.random()*10});if(fb)pvLoop();return c}
function stopPreviews(){PV.splice(0).forEach(v=>{if(v.h){try{(v.h.dispose||v.h.stop||function(){}).call(v.h)}catch(e){}}})}
let fxNewDot=false;function setFxDot(on){fxNewDot=!!on;const b=$('bFx');if(b)b.classList.toggle('dot',fxNewDot)}
// 登記特效（孵化時呼叫）：回傳 {isNew, equipped}
function gainFx(id,force){const s=S();if(!fxOf(id))return{isNew:false,equipped:false};const isNew=!s.fxs[id]||!!force;let equipped=false;
 if(!s.fxs[id]){s.fxs[id]=1;SE.mark()}
 if(isNew){if(!(s.trail>0)){s.trail=id;equipped=true;SE.mark();SE.emit('trail',{fx:id})}SE.emit('fxGet',{fx:id,isNew:true});setFxDot(true)}
 return{isNew,equipped}}
function equipFx(id){const s=S();if(id&&!s.fxs[id])return;s.trail=id||0;SE.mark();SE.emit('trail',{fx:s.trail})}

/* ---------- 特效收藏頁 ----------
   效能：清單卡片只放 SE.fx.thumb 靜態縮圖（排隊、每幀做 1 張），只有上面「大預覽」那一張是即時 preview。
   小孩操作：點卡片 → 上面大預覽換成那個特效＋一句介紹 → 按大大的「裝上」。 */
let fxSel=0;
const FTQ=[];let ftqOn=false;
function pumpFxThumbs(){if(ftqOn)return;ftqOn=true;requestAnimationFrame(function st(){const t0=performance.now();
 while(FTQ.length&&performance.now()-t0<12){const [c,id]=FTQ.shift();if(!c.isConnected)continue;let ok=false;if(SE.fx&&SE.fx.artReady&&!SE.fx.artReady(id)){FTQ.push([c,id]);break}
  try{if(SE.fx&&typeof SE.fx.thumb==='function'){const src=SE.fx.thumb(id,c.width);if(src&&src.width){const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.drawImage(src,0,0,c.width,c.height);ok=true}}}catch(e){console.warn('fx.thumb',e)}
  if(!ok)try{drawFx2D(c.getContext('2d'),id,c.width,c.height,1.2,false)}catch(e){}c.classList.remove('wait');break}// 每幀最多 1 張（第一次要渲染 45 格）
 if(FTQ.length)requestAnimationFrame(st);else ftqOn=false})}
function fxThumbEl(id,sil,px){const c=document.createElement('canvas');c.width=c.height=px||128;c.className='fxpv';
 if(sil){try{drawFx2D(c.getContext('2d'),id,c.width,c.height,0,true)}catch(e){}return c}// 沒拿到：只畫一次剪影，不跑動畫
 c.classList.add('wait');FTQ.push([c,id]);pumpFxThumbs();return c}
const fxLockTxt=id=>{const f=fxOf(id);if(f&&f.xmas){const g=SE.XMAS&&SE.XMAS.goals.find(q=>q.k==='fx'&&q.fx===id);return '聖誕襪 '+(g?g.n:6)+' 顆可得'}return '孵蛋有機會開到喔！'};
const fxDesc=id=>{try{const i=SE.fx&&SE.fx.info&&SE.fx.info(id);if(i&&i.d)return i.d}catch(e){}return ''};
function renderFxDet(){const box=$('fxDet');if(!box)return;stopPreviews();box.innerHTML='';const s=S(),id=fxSel,f=fxOf(id);if(!f)return;const has=!!s.fxs[id],on=s.trail===id;
 box.className='fxdet t'+f.t+(has?'':' lock')+(on?' on':'');box.style.setProperty('--c',fxTC(f.t));
 const pv=document.createElement('div');pv.className='fxbigw';const c=document.createElement('canvas');c.width=c.height=240;c.className='fxbig';pv.appendChild(has?fxPreview(c,id,false):fxThumbEl(id,true,240));
 if(!has)pv.insertAdjacentHTML('beforeend','<span class="qm">?</span>');box.appendChild(pv);
 const tx=document.createElement('div');tx.className='fxdtx';
 tx.innerHTML='<span class="fxtier">'+'✦'.repeat(f.t+1)+' '+esc(fxTN(f.t))+'<i>'+coinH('xs')+fxMul(f.t)+'</i></span>'+lt(has||f.xmas?f.n:'？？？','fxdn')+
  '<p class="fxd">'+esc(has?(fxDesc(id)||'跑步的時候會出現'):fxLockTxt(id))+'</p>';
 if(f.xmas)tx.insertAdjacentHTML('afterbegin','<span class="xmb">活動限定</span>');
 const row=document.createElement('div');row.className='fxdrow';
 if(has){const b=document.createElement('button');b.className='tb fxgo'+(on?' on':'');b.innerHTML=on?'✓ 裝在身上':'裝上！';
  b.onclick=()=>{if(S().trail===id){say(f.n+'已經在你身上了');return}equipFx(id);sfx.buy();say('換上'+f.n+'！');refreshHUD();syncFxCards();renderFxDet()};row.appendChild(b);
  if(on){const off=document.createElement('button');off.className='tb fxoff';off.textContent='拿掉';off.onclick=()=>{equipFx(0);sfx.tick();say('拿掉特效了');syncFxCards();renderFxDet()};row.appendChild(off)}}
 else row.innerHTML='<span class="fxlockt">🔒 還沒拿到</span>';
 tx.appendChild(row);box.appendChild(tx)}
function syncFxCards(){const s=S();document.querySelectorAll('#fxG .fxc').forEach(d=>{const id=+d.dataset.id;d.classList.toggle('sel',id===fxSel);d.classList.toggle('on',s.trail===id)})}
function renderFx(){const G=$('fxG');if(!G)return;stopPreviews();FTQ.length=0;G.innerHTML='';const s=S(),N=FXN();let got=0;for(let i=1;i<=N;i++)if(s.fxs[i])got++;
 const ft=$('fxT');if(ft)ft.textContent=got+'/'+N;
 const xOn=!!(SE.XMAS&&SE.XMAS.on());const ids=[];for(let i=1;i<=N;i++)if(SE.FX[i]&&(s.fxs[i]||(SE.FX[i].xmas?xOn:SE.fxOn(i))))ids.push(i);const gk=i=>SE.FX[i].t*100+(SE.FX[i].t>2?SE.srOf(i):0);ids.sort((a,b)=>gk(a)-gk(b)||a-b);if(ft)ft.textContent=got+'/'+ids.length;
 if(!fxOf(fxSel))fxSel=fxOf(s.trail)?s.trail:(ids.find(i=>s.fxs[i])||ids[0]||0);
 const det=document.createElement('div');det.id='fxDet';det.className='fxdet';G.appendChild(det);
 const gr=document.createElement('div');gr.className='fxgrid';let lastT=-1;
 ids.forEach(id=>{const f=SE.FX[id],has=!!s.fxs[id];
  if(gk(id)!==lastT){lastT=gk(id);let gt=0,tt=0;ids.forEach(j=>{if(gk(j)===lastT){tt++;if(s.fxs[j])gt++}});const sr=f.t>2&&SE.SR[SE.srOf(id)];const h=document.createElement('div');h.className='fxsec';h.style.setProperty('--c',fxTC(f.t));h.innerHTML='<span>'+'✦'.repeat(f.t+1)+' '+esc(sr?fxTN(f.t)+'・'+sr[0]+' '+sr[1]:fxTN(f.t))+'</span><b>'+gt+'/'+tt+'</b><i>'+coinH('xs')+fxMul(f.t)+'</i>';gr.appendChild(h)}
  const d=document.createElement('div');d.className='fxc t'+f.t+(has?'':' lock');d.dataset.id=id;d.style.setProperty('--c',fxTC(f.t));
  d.appendChild(fxThumbEl(id,!has,128));
  if(!has)d.insertAdjacentHTML('beforeend','<span class="qm">?</span>');
  const nm=document.createElement('div');nm.className='nm';nm.textContent=has?f.n:f.xmas?fxLockTxt(id).replace(/可得$/,''):'？？？';d.appendChild(nm);
  if(f.xmas){d.classList.add('xm');d.insertAdjacentHTML('beforeend','<span class="xmb">活動限定</span>')}
  d.onclick=()=>{fxSel=id;sfx.tick();syncFxCards();renderFxDet();say(has?f.n+'。'+fxDesc(id):f.xmas?'聖誕活動限定！'+fxLockTxt(id).replace('可得','就能拿到'):'還沒拿到，孵蛋有機會開到'+fxTN(f.t)+'特效喔');
   const bd=$('mFx').querySelector('.body');if(bd&&det.offsetTop<bd.scrollTop)bd.scrollTo({top:0,behavior:'smooth'})};
  gr.appendChild(d)});
 G.appendChild(gr);syncFxCards();renderFxDet()}

/* ---------- 商店 ---------- */
const UP=[
 {k:'tm',n:'跑步機',col:'#45a8ff',img:'up_tm',lv:s=>s.tm,max:()=>SE.TMMAX,
  ef:s=>{const now=SE.tmGain();if(s.tm>=SE.TMMAX)return '每步 <b>+'+SE.fmt(now)+'</b>';const nx=Math.round(SE.TM[s.tm+1].g*(1+.3*(s.boot||0))*SE.tmkMul(s.tme));return '每步 +'+SE.fmt(now)+' → <b>+'+SE.fmt(nx)+'</b>'},
  sub:s=>s.tm>=SE.TMMAX?SE.TM[s.tm].n:'下一台：'+SE.TM[s.tm+1].n,v:'跑步機升級，每一步練更多速度',ok:'跑步機升級了！每一步練更多速度'},
 {k:'slot',n:'孵化器',col:'#ffb21f',img:'up_slot',lv:s=>s.slot,max:()=>SE.UPG.slot.max,
  ef:s=>s.slot>=SE.UPG.slot.max?'<b>'+SE.cap()+' 格</b>':SE.cap()+' 格 → <b>'+SE.capAt(s.slot+1)+' 格</b>',sub:()=>'可以放更多蛋和寵物',v:'孵化器變大，可以放更多蛋',ok:'孵化器變大了！'},
 {k:'hat',n:'孵化加速',col:'#b264ff',img:'up_hat',lv:s=>s.hat,max:()=>SE.UPG.hat.max,
  ef:s=>{const p=l=>Math.round((1-.85**l)*100);return s.hat>=SE.UPG.hat.max?'孵化快 <b>'+p(s.hat)+'%</b>':'孵化快 '+p(s.hat)+'% → <b>'+p(s.hat+1)+'%</b>'},sub:()=>'蛋更快變寵物',v:'孵化加速，蛋更快變寵物',ok:'孵化變快了！'},
 {k:'boot',n:'跑步鞋',col:'#ff5a6e',img:'up_boot',lv:s=>s.boot||0,max:()=>SE.UPG.boot.max,
  ef:s=>{const l=s.boot||0;return l>=SE.UPG.boot.max?'每步 <b>+'+l*30+'%</b>':'每步 +'+l*30+'% → <b>+'+(l+1)*30+'%</b>'},sub:()=>'跑步機每步練更多',v:'跑步鞋，跑步機每一步多三成',ok:'穿上新跑步鞋了！跑步練得更多'},
 {k:'luck',n:'幸運星',col:'#ffc21f',img:'up_luck',lv:s=>s.luck||0,max:()=>SE.UPG.luck.max,
  ef:s=>{const l=s.luck||0;return l>=SE.UPG.luck.max?'稀有 <b>+'+l*20+'%</b>':'稀有 +'+l*20+'% → <b>+'+(l+1)*20+'%</b>'},sub:()=>'更容易偷到稀有、傳說蛋',v:'幸運星，更容易偷到稀有和傳說的蛋',ok:'好運來了！更容易偷到稀有的蛋'},
 {k:'cb',n:'金幣磁鐵',col:'#ff7a3d',img:'up_cb',lv:s=>s.cb||0,max:()=>SE.UPG.cb.max,
  ef:s=>{const l=s.cb||0;return l>=SE.UPG.cb.max?'收入 <b>+'+l*25+'%</b>':'收入 +'+l*25+'% → <b>+'+(l+1)*25+'%</b>'},sub:()=>'寵物賺更多金幣',v:'金幣磁鐵，寵物賺更多金幣',ok:'金幣磁鐵升級！寵物賺更多錢'},
 {k:'twin',n:'雙胞胎蛋',col:'#ffb86a',img:'up_twin',ef:s=>UE(s,'twin','多一顆',l=>l*3+'%'),sub:()=>'放蛋時有機會變兩顆',v:'雙胞胎蛋，把蛋帶回家時有機會變成兩顆',ok:'更容易拿到雙胞胎蛋了！'},
 {k:'sneak',n:'隱身斗篷',col:'#9a7aff',img:'up_sneak',ef:s=>UE(s,'sneak','守衛慢醒',l=>(l*.12).toFixed(1),' 秒'),sub:()=>'守衛比較晚醒來',v:'隱身斗篷，守衛比較晚醒來，更容易跑掉',ok:'斗篷升級了！守衛更晚才醒來'},
 {k:'night',n:'夜間撲滿',col:'#6a8cff',img:'up_night',ef:s=>UE(s,'night','離線賺',l=>(50+l*5)+'%')+'<br>'+UE(s,'night','最久',l=>2+l,' 小時'),sub:()=>'關掉遊戲時也賺更多',v:'夜間撲滿，關掉遊戲的時候，寵物幫你賺更多、賺更久',ok:'睡覺也能賺更多金幣了！'},
 {k:'fxl',n:'彩光磁石',col:'#ff6ab8',img:'up_fxl',ef:s=>UE(s,'fxl','特效',l=>'+'+(l*1.5).toFixed(1).replace('.0','')+'%'),sub:()=>'蛋更容易帶光影特效',v:'彩光磁石，蛋更容易帶有光影特效',ok:'更容易開到光影特效了！'},
 {k:'feast',n:'寵物大餐',col:'#ff9a5a',emo:'🍖',ef:s=>UE(s,'feast','全部收入',l=>'+'+l*5+'%'),sub:()=>'所有寵物賺更多',v:'寵物大餐，所有寵物都賺更多金幣',ok:'寵物吃飽了！賺更多錢'},
 {k:'deco',n:'基地裝飾',col:'#6ad08a',emo:'🏰',ef:s=>{const l=s.deco||0,D=SE.DECO;return l>=D.length?'<b>全部蓋好了</b>':'下一個 <b>'+D[l][0]+' '+D[l][1]+'</b>'},sub:()=>'家裡多一樣漂亮的東西',v:'基地裝飾，買了家裡會多一樣漂亮的東西',ok:'蓋好了！回家看看！'},
 {k:'gold',n:'黃金巢',col:'#ffc21f',img:'up_gold',ef:s=>UE(s,'gold','金色彩虹',l=>'+'+l*30+'%'),sub:()=>'更常出現金色、彩虹蛋',v:'黃金巢，更常出現金色和彩虹蛋',ok:'金色和彩虹蛋變多了！'}];
UP.forEach(it=>{if(!it.lv){it.lv=s=>s[it.k]||0;it.max=()=>SE.UPG[it.k].max}});
function UE(s,k,pre,f,suf=''){const l=s[k]||0;return pre+' <i>'+(l>=SE.UPG[k].max?'<b>'+f(l)+suf+'</b>':f(l)+' → <b>'+f(l+1)+suf+'</b>')+'</i>'}
/* R15 商店分類與一次買幾級 */
const TABS=[{n:'全部',e:'🛒',k:null},{n:'孵化',e:'🥚',k:['slot','hat','twin']},{n:'偷蛋',e:'🏃',k:['tm','boot','sneak']},{n:'賺錢',e:'🪙',k:['cb','feast','night','deco']},{n:'運氣',e:'🍀',k:['luck','gold','fxl']}];let shopTab=0,shopN=1;
const UPIMG={};
function upIcon(it){const box=document.createElement('div');box.className='sic';
 const fb=()=>{const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');try{(FB[{tm:'boot',slot:'shop',hat:'gear',boot:'boot',luck:'coin',cb:'coin',twin:'dex',sneak:'fx',night:'coin',fxl:'fx',gold:'coin'}[it.k]]||FB.gear)(g)}catch(e){}return c};
 if(it.emo){const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');g.font='68px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(it.emo,48,54);box.appendChild(c)}
 else if(UPIMG[it.img]===false)box.appendChild(fb());
 else{const im=new Image();im.alt='';im.draggable=false;im.onerror=()=>{UPIMG[it.img]=false;im.replaceWith(fb())};im.onload=()=>{UPIMG[it.img]=true};im.src='art/'+it.img+'.png';box.appendChild(im)}
 box.onclick=()=>say(it.v);return box}
function renderShop(){const G=$('shopG');if(!G)return;const s=S();G.innerHTML='';const sc=$('shopCoins');if(sc)sc.innerHTML=coinH()+SE.fmt(s.coins);
 const bar0=document.createElement('div');bar0.id='shopBar';const tb=document.createElement('div');tb.className='tabs';
 TABS.forEach((t,i)=>{const b=document.createElement('button');b.className=i===shopTab?'on':'';b.textContent=t.e+' '+t.n;b.onclick=()=>{shopTab=i;sfx.tick();say(t.n);renderShop();$('mShop').querySelector('.body').scrollTop=0};tb.appendChild(b)});bar0.appendChild(tb);
 const nb=document.createElement('div');nb.className='tabs n';[[1,'買 1 級'],[10,'買 10 級'],[999,'買到最多']].forEach(([n,t])=>{const b=document.createElement('button');b.className=n===shopN?'on':'';b.textContent=t;b.onclick=()=>{shopN=n;sfx.tick();say(t);const y=$('mShop').querySelector('.body').scrollTop;renderShop();$('mShop').querySelector('.body').scrollTop=y};nb.appendChild(b)});bar0.appendChild(nb);G.appendChild(bar0);
 const rk=it=>{const p=SE.price[it.k]();return !p?3:p<s.coins*1e-3&&it.k!=='tm'?0:p<=s.coins?1:2};
 UP.map((it,i)=>[rk(it),i,it]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).forEach(([k0,,it])=>{if(TABS[shopTab].k&&!TABS[shopTab].k.includes(it.k))return;const hot=k0===0,N=hot?999:shopN,BK=SE.bulk(it.k,N),pr=BK.n?BK.sum:0,lv=it.lv(s),mx=it.max(),isTm=it.k==='tm';
  const d=document.createElement('div');d.className='sh'+(pr?'':' max')+(pr&&s.coins<pr?' poor':'')+(hot?' hot':'');d.style.setProperty('--c',it.col);
  d.appendChild(upIcon(it));
  const nm=document.createElement('div');nm.className='nm';nm.innerHTML='<span>'+esc(it.n)+'</span><span class="lvn">Lv '+(isTm?lv+1:lv)+'/'+(isTm?mx+1:mx)+'</span>';d.appendChild(nm);
  const bar=document.createElement('div');bar.className='lvb';const segs=isTm?mx+1:mx,fill=isTm?lv+1:lv;
  if(segs>15){bar.classList.add('cont');bar.style.setProperty('--tk',(100*5/segs)+'%');const q=document.createElement('b');q.style.width=(100*fill/segs)+'%';bar.appendChild(q)}// 級數多（跑步機 42、鞋 30）：連續進度條＋每 5 級一格刻度
  else for(let j=0;j<segs;j++){const q=document.createElement('i');if(j<fill)q.className='on';bar.appendChild(q)}d.appendChild(bar);
  const ef=document.createElement('div');ef.className='ef';ef.innerHTML=it.ef(s);ef.title=it.sub(s);d.appendChild(ef);
  if(isTm){// 手機看不到 title：下一台的名字用小字副標放進卡片（去掉「跑步機」三個字，字才不會太長）
   const nx=s.tm>=SE.TMMAX?SE.TM[s.tm]:SE.TM[s.tm+1],sb=document.createElement('div');sb.className='sub';d.classList.add('hs');
   const sw=document.createElement('span');sw.className='sw'+(nx.c==='rainbow'?' rb':'');if(nx.c!=='rainbow')sw.style.setProperty('--tc',nx.c);sb.appendChild(sw);
   sb.appendChild(document.createTextNode((s.tm>=SE.TMMAX?'最高級：':'下一台：')+nx.n.replace(/跑步機$/,'')));d.appendChild(sb);if(SE.tmUI){const mb=document.createElement('button');mb.className='tmkb';mb.textContent='🏃 換造型 '+Object.keys(s.tmk).length+'/'+SE.TMKN;mb.onclick=()=>SE.tmUI.open();d.appendChild(mb)}}
  const b=document.createElement('button');b.className='tb buy';
  if(!pr){b.innerHTML='滿級 ✦';b.disabled=true}else{b.innerHTML=(BK.n>1?'<small>+'+BK.n+' 級</small>':'')+'<span>'+coinH()+SE.fmt(pr)+'</span>';b.classList.toggle('lg',SE.fmt(pr).length>4);if(BK.n>1)b.classList.add('multi');b.classList.toggle('poor',s.coins<pr)}
  b.onclick=()=>{const B=SE.bulk(it.k,N),p=B.n?B.sum:0;if(!p)return;if(S().coins<p){say('金幣不夠喔，再多偷幾顆蛋');b.innerHTML='<small>還差</small><span>'+coinH()+SE.fmt(p-S().coins)+'</span>';b.classList.add('need');clearTimeout(b._t);b._t=setTimeout(()=>{if(b.isConnected){b.classList.remove('need');b.innerHTML='<span>'+coinH()+SE.fmt(SE.price[it.k]())+'</span>'}},1600);b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake');return}
   S().coins-=p;S()[it.k]=(S()[it.k]||0)+B.n;SE.mark();sfx.buy();say(it.ok);refreshHUD();SE.emit('buy',{k:it.k});const sy=$('mShop').querySelector('.body').scrollTop;renderShop();$('mShop').querySelector('.body').scrollTop=sy};
  d.appendChild(b);G.appendChild(d)})}

/* ---------- 我的寵物 ---------- */
function renderPets(){const G=$('petsG');if(!G)return;G.innerHTML='';const s=S();$('petsT').textContent=s.slots.length+'/'+SE.cap();
 let total=0;s.slots.forEach(x=>{if(x.k==='pet')total+=SE.incOf(x.p)});
 const sum=document.createElement('div');sum.className='sum';sum.innerHTML='每秒賺 '+coinH()+'<b>'+SE.fmt(total)+'</b>';G.appendChild(sum);const pi=$('petsInc');if(pi)pi.innerHTML='每秒 '+coinH()+SE.fmt(total);
 const bs=document.createElement('button');bs.className='tb buy';bs.id='bBatch';bs.innerHTML='<img src="art/up_sell.png" alt="">一鍵賣掉低階寵物';bs.onclick=()=>openBatch();if(s.slots.some(x=>x.k==='pet'))G.appendChild(bs);if(undo&&Date.now()<undo.til){const u=document.createElement('button');u.className='tb';u.id='bUndo';u.style.setProperty('--c','#45a8ff');u.textContent='↩ 剛剛賣錯了，還我';u.onclick=doUndo;G.appendChild(u)}
 if(!s.slots.length){const e=document.createElement('div');e.className='empty';e.textContent='還沒有寵物，去森林偷蛋吧！';G.appendChild(e)}
 // R15：蛋排前面，寵物照收入高到低排
 const ord=s.slots.map((x,i)=>[x,i]);ord.sort((a,b)=>(a[0].k==='pet')-(b[0].k==='pet')||(a[0].k==='pet'?SE.incOf(b[0].p)-SE.incOf(a[0].p):0));
 ord.forEach(([x,i])=>{const d=document.createElement('div');d.className='it';
  if(x.k==='egg'){d.classList.add('egg');d.appendChild(eggThumb(x.e));if(x.e&&x.e.ev){d.classList.add('xm');xHat(d)}if(x.e&&x.e.fx)fxMark(d,x.e.fx);const h=document.createElement('div');h.className='nm';h.textContent='孵化中';d.appendChild(h);
   const sm=document.createElement('small');sm.className='eggt';sm.dataset.i=i;sm.textContent='還要 '+Math.max(0,Math.ceil(x.t))+' 秒';d.appendChild(sm);
   const tot=SE.hatchT(x.e),bar=document.createElement('div');bar.className='bar';const f=document.createElement('i');f.style.width=Math.round(100*(1-Math.max(0,x.t)/tot))+'%';bar.appendChild(f);d.appendChild(bar);
   d.onclick=()=>say('蛋還在孵，再等 '+Math.max(0,Math.ceil(x.t))+' 秒')}
  else{const p=x.p,id=SE.petId(p);d.classList.add('r'+p.r);if(p.fx)fxMark(d,p.fx);if(isXPet(p)){d.classList.add('xm');xHat(d)}
   const cv=petThumb(id,p.s,p.m);cv.onclick=()=>say(petLabel(p));d.appendChild(cv);
   const h=document.createElement('div');h.className='nm';h.textContent=petLabel(p);d.appendChild(h);
   d.appendChild(petTags(p));
   const sm=document.createElement('small');sm.innerHTML='每秒 '+coinH('xs')+SE.fmt(SE.incOf(p));d.appendChild(sm);
   const b=document.createElement('button');b.className='tb buy sell';const sell=SE.incOf(p)*20;const lab=()=>{b.innerHTML='賣掉 '+coinH('xs')+SE.fmt(sell)};lab();let armed=false,at=0,armT=0;
   // 第一下只會變紅「再按一次賣掉」；0.45 秒內的第二下不算（避免連點誤賣）
   b.onclick=e=>{e.stopPropagation();if(!armed){armed=true;armT=performance.now();b.textContent='再按一次賣掉';b.classList.add('armed');say('真的要賣掉嗎？再按一次');clearTimeout(at);at=setTimeout(()=>{armed=false;lab();b.classList.remove('armed')},3500);return}
    if(performance.now()-armT<450)return;clearTimeout(at);const at2=S().slots.indexOf(x);if(at2<0||x.k!=='pet')return;S().coins+=sell;S().slots.splice(at2,1);SE.mark();sfx.coin();say('賣掉了，拿到 '+SE.fmt(sell)+' 金幣');refreshHUD();
    SE.emit('sold',{slot:i});SE.emit('saveReplaced',{offline:0,reason:'sell'});renderPets()};
   d.appendChild(b)}
  G.appendChild(d)})}
/* ---------- R15 一鍵批次賣 ----------
   先選要賣哪些，再看預覽（幾隻、多少金幣、長什麼樣子），按兩次才賣；賣完 60 秒內可以全部還原 */
const BM=[{t:'賺很少的',v:'賣掉賺很少的寵物',low:1},{t:'賺最少的一半',v:'賣掉賺最少的一半',half:1},{t:'普通',v:'賣掉普通的寵物',f:p=>p.r===0},{t:'普通＋稀有',v:'賣掉普通和稀有的寵物',f:p=>p.r<=1}];   // 賺很少＝不到最強寵物的 1%
const BK0=[{k:'fx',t:'有光影特效的'},{k:'mut',t:'金色和彩虹的'},{k:'xm',t:'聖誕限定的'},{k:'one',t:'每種留最好的一隻'}];
let bMode=0,bKeep={fx:0,mut:0,xm:1,one:0},undo=null;
function batchList(){const L=S().slots.filter(x=>x.k==='pet'),inc=x=>SE.incOf(x.p),M=BM[bMode];const topI=L.reduce((m,x)=>Math.max(m,inc(x)),0);let c=M.low?L.filter(x=>inc(x)<topI*.01):M.half?L.slice().sort((a,b)=>inc(a)-inc(b)).slice(0,Math.floor(L.length/2)):L.filter(x=>M.f(x.p));
 const best=new Map();if(bKeep.one)L.forEach(x=>{const id=SE.petId(x.p),b=best.get(id);if(!b||inc(x)>inc(b))best.set(id,x)});
 c=c.filter(x=>!(bKeep.fx&&x.p.fx)&&!(bKeep.mut&&x.p.m)&&!(bKeep.xm&&isXPet(x.p))&&!(bKeep.one&&best.get(SE.petId(x.p))===x));
 if(c.length&&c.length===L.length){const top=L.reduce((a,b)=>inc(b)>inc(a)?b:a);c=c.filter(x=>x!==top)}   // 至少留一隻，不然沒人賺錢
 return c.sort((a,b)=>inc(a)-inc(b))}
function openBatch(){renderBatch();openModal('mBatch');say('要賣掉哪些寵物呢？')}
function renderBatch(){const G=$('baG');if(!G)return;G.innerHTML='';const row=(t,cls)=>{const h=document.createElement('div');h.className='baH';h.textContent=t;G.appendChild(h);const r=document.createElement('div');r.className='tabs '+(cls||'');G.appendChild(r);return r};
 const a=row('要賣哪些？');BM.forEach((m,i)=>{const b=document.createElement('button');b.className=i===bMode?'on':'';b.textContent=m.t;b.onclick=()=>{bMode=i;sfx.tick();say(m.v);renderBatch()};a.appendChild(b)});
 const k=row('這些不要賣（點一下切換）','keep');BK0.forEach(m=>{const b=document.createElement('button');b.className=bKeep[m.k]?'on':'';b.textContent=(bKeep[m.k]?'🔒 ':'')+m.t;b.onclick=()=>{bKeep[m.k]=bKeep[m.k]?0:1;sfx.tick();say((bKeep[m.k]?'留著':'可以賣')+m.t);renderBatch()};k.appendChild(b)});
 const L=batchList(),sum=L.reduce((t,x)=>t+SE.incOf(x.p)*20,0),all=S().slots.filter(x=>x.k==='pet'),lose=L.reduce((t,x)=>t+SE.incOf(x.p),0),tot=all.reduce((t,x)=>t+SE.incOf(x.p),0);
 const p=document.createElement('div');p.className='baS';p.innerHTML=L.length?'會賣掉 <b>'+L.length+'</b> 隻，留下 '+(all.length-L.length)+' 隻<br><small>收入會少 '+(tot&&lose/tot<.001?'不到 0.1':(100*lose/(tot||1)).toFixed(1))+'%</small>':'沒有符合的寵物';G.appendChild(p);
 const g=document.createElement('div');g.className='baP';L.slice(0,24).forEach(x=>g.appendChild(petThumb(SE.petId(x.p),x.p.s,x.p.m)));if(L.length>24){const m=document.createElement('span');m.textContent='＋'+(L.length-24);g.appendChild(m)}G.appendChild(g);
 const b=$('baGo');b.disabled=!L.length;b.classList.remove('armed');clearTimeout(b._t);const lab=()=>{b.innerHTML=L.length?'全部賣掉 '+coinH()+SE.fmt(sum):'沒有可以賣的'};lab();let at=0;
 b.onclick=()=>{const n=performance.now();if(!L.length)return;if(!at){at=n;b.textContent='再按一次，賣掉 '+L.length+' 隻';b.classList.add('armed');say('要賣掉'+L.length+'隻，再按一次');b._t=setTimeout(()=>{at=0;lab();b.classList.remove('armed')},4000);return}if(n-at<450)return;clearTimeout(b._t);
  const s=S(),sold=L.filter(x=>s.slots.includes(x)&&x.k==='pet'),got=sold.reduce((t,x)=>t+SE.incOf(x.p)*20,0),set=new Set(sold);if(!sold.length)return;s.slots=s.slots.filter(x=>!set.has(x));s.coins+=got;undo={sold,got,s,til:Date.now()+60000};SE.mark();sfx.coin();refreshHUD();SE.emit('sold',{batch:sold.length});SE.emit('saveReplaced',{offline:0,reason:'sell'});
  renderPets();openModal('mPets');say('賣掉'+sold.length+'隻，拿到 '+SE.fmt(got)+' 金幣')}}
function doUndo(){const u=undo,s=S();if(!u||u.s!==s||Date.now()>u.til){undo=null;renderPets();return}
 if(s.coins<u.got){say('金幣已經花掉了，不能還原');toast('金幣已經花掉，不能還原了');return}if(s.slots.length+u.sold.length>SE.cap()){say('格子不夠，不能還原');toast('格子不夠，不能還原了');return}
 s.coins-=u.got;s.slots.push(...u.sold);undo=null;SE.mark();refreshHUD();SE.emit('sold',{undo:1});SE.emit('saveReplaced',{offline:0,reason:'sell'});renderPets();say('寵物都回來了')}
// 寵物視窗開著時每秒更新孵化倒數
setInterval(()=>{if(!modal||!$('mPets')?.classList.contains('show'))return;let need=false;document.querySelectorAll('#petsG .eggt').forEach(el=>{const x=S().slots[+el.dataset.i];if(!x||x.k!=='egg'){need=true;return}el.textContent='還要 '+Math.max(0,Math.ceil(x.t))+' 秒';const f=el.parentNode.querySelector('.bar i');if(f)f.style.width=Math.round(100*(1-Math.max(0,x.t)/SE.hatchT(x.e)))+'%'});if(need)renderPets()},1000);
// 商店開著時金幣變了就更新可買狀態
setInterval(()=>{if(modal&&$('mShop')?.classList.contains('show')){const sc=$('shopCoins');const t=coinH()+SE.fmt(S().coins);if(sc&&sc.innerHTML!==t){const sy=$('mShop').querySelector('.body').scrollTop;renderShop();$('mShop').querySelector('.body').scrollTop=sy}}},1000);

/* ---------- 圖鑑（42 區 × 3 = 126 隻；每 6 區一個「世界」，一次只畫一個世界） ---------- */
const WPER=6;let dexW=-1;
function dexWorlds(){return Math.ceil(SE.BIOMES.length/WPER)}
function renderDex(){const G=$('dexG');if(!G)return;G.innerHTML='';const s=S(),NBm=SE.BIOMES.length,total=NBm*3;let n=0;for(let b=0;b<NBm;b++)for(let r=0;r<3;r++)if(s.index[SE.pidOf(b,r)])n++;$('dexT').textContent=n+'/'+total;
 const NW=dexWorlds(),XN=(SE.XPETS||[]).length,xGot=XN?SE.XPETS.filter((_,j)=>s.index[SE.XPID0+j]).length:0,xTab=XN>0&&((SE.XMAS&&SE.XMAS.on())||xGot>0);
 if(dexW>=NW&&!xTab)dexW=-1;
 if(dexW<0){let hi=0;SE.BIOMES.forEach((b,bi)=>{if(s.sp>=b.req)hi=bi});dexW=SE.chap>=SE.NCN?SE.chap:Math.max(SE.chTop(),Math.min(NW-1,(hi/WPER)|0))}
 // 世界分頁
 const wn=document.createElement('div');wn.className='dexworlds';G.appendChild(wn);
 for(let w=0;w<NW;w++){let gw=0,tw=0;for(let bi=w*WPER;bi<Math.min(NBm,(w+1)*WPER);bi++)for(let r=0;r<3;r++){tw++;if(s.index[SE.pidOf(bi,r)])gw++}
  const bt=document.createElement('button');bt.className='dw'+(w===dexW?' on':'')+(gw===tw?' full':'')+(!SE.chOpen(w)?' far':'');
  const b0=SE.BIOMES[w*WPER];bt.style.setProperty('--g',b0.ground);bt.style.setProperty('--k',b0.sky);
  bt.innerHTML='<span class="wl">'+(w>=SE.NCN?SE.CHAPS[w][0].slice(0,2):'世界')+'</span><span class="wn">'+SE.chLab(w)+'</span><span class="wc">'+(gw===tw?'<span class="crown"></span>':gw+'/'+tw)+'</span>';
  bt.onclick=()=>{dexW=w;sfx.tick();say(w>=SE.NCN?SE.CHAPS[w][0]:'世界'+(w+1));renderDex();const db=$('dexBody');if(db)db.scrollTop=0;
   requestAnimationFrame(()=>{const on=$('dexG').querySelector('.dw.on');if(on)on.scrollIntoView({block:'nearest',inline:'center'})})};wn.appendChild(bt)}
 // R7：聖誕限定分頁
 if(xTab){const bt=document.createElement('button');bt.className='dw xm'+(dexW===NW?' on':'')+(xGot===XN?' full':'');
  bt.innerHTML='<span class="xhat"></span><span class="wl">聖誕</span><span class="wn">限定</span><span class="wc">'+(xGot===XN?'<span class="crown"></span>':xGot+'/'+XN)+'</span>';
  bt.onclick=()=>{dexW=NW;sfx.tick();say('聖誕限定寵物');renderDex();const db=$('dexBody');if(db)db.scrollTop=0};wn.appendChild(bt)}
 if(dexW===NW){const blk=document.createElement('div');blk.className='dexb xm';
  blk.innerHTML='<div class="dexh'+(xGot===XN?' full':'')+'"><span class="no">★</span>'+lt('聖誕限定','sm')+'<span class="sp"></span><b>'+(xGot===XN?'<span class="crown"></span>':'')+xGot+'/'+XN+'</b></div>';
  const gr=document.createElement('div');gr.className='dexg x4';
  SE.XPETS.forEach((P,j)=>{const id=SE.XPID0+j,has=s.index[id],r=P.xr||0;const d=document.createElement('div');d.className='it dx xm r'+r;if(!has)d.classList.add('lock');
   d.appendChild(petThumb(id,0,0,!has));if(!has)d.insertAdjacentHTML('beforeend','<span class="qm">?</span>');xHat(d);
   const nm=document.createElement('div');nm.className='nm';nm.textContent=has?P.n:'？？？';d.appendChild(nm);d.appendChild(rarTag(r));
   d.onclick=()=>say(has?'聖誕限定的'+P.n:'還沒找到，偷禮物盒蛋回家孵化就有機會');gr.appendChild(d)});
  blk.appendChild(gr);const tip=document.createElement('p');tip.className='xtip';tip.innerHTML='<span class="xegg"></span>巢裡的禮物盒蛋，偷回家孵化！';blk.appendChild(tip);
  const ge=tip.querySelector('.xegg');ge.appendChild(giftEggCanvas(64));
  G.appendChild(blk);requestAnimationFrame(()=>{const on=G.querySelector('.dw.on');if(on&&on.parentNode){const p=on.parentNode;p.scrollLeft=Math.max(0,on.offsetLeft-p.clientWidth/2+on.clientWidth/2)}});return}
 const nav=document.createElement('div');nav.className='dexnav';G.appendChild(nav);
 const wrap=document.createElement('div');wrap.className='dexwrap';
 for(let bi=dexW*WPER;bi<Math.min(NBm,(dexW+1)*WPER);bi++){const b=SE.BIOMES[bi];const blk=document.createElement('div');blk.className='dexb';blk.style.setProperty('--g',b.ground);blk.style.setProperty('--k',b.sky);
  const got=[0,1,2].filter(r=>s.index[SE.pidOf(bi,r)]).length;const far=!SE.chOpen(SE.chOf(bi));
  const h=document.createElement('div');h.className='dexh';h.innerHTML='<span class="no">'+(SE.isSp(bi)?bi%6+1:bi+1)+'</span>'+lt(b.name,'sm')+'<span class="sp"></span><b>'+got+'/3</b>';if(got===3)h.classList.add('full');blk.appendChild(h);
  const chip=document.createElement('button');chip.textContent=(SE.isSp(bi)?bi%6+1:bi+1)+' '+b.name;if(far)chip.classList.add('far');
  if(got===3){chip.classList.add('full');chip.insertAdjacentHTML('afterbegin','<span class="crown" aria-label="收集完"></span>');h.querySelector('b').insertAdjacentHTML('afterbegin','<span class="crown"></span>')}
  chip.onclick=()=>{blk.scrollIntoView({behavior:'smooth',block:'start'});say(b.name)};nav.appendChild(chip);
  const gr=document.createElement('div');gr.className='dexg';
  for(let r=0;r<3;r++){const id=SE.pidOf(bi,r),has=s.index[id],P=SE.PETS[id];if(!P)continue;const d=document.createElement('div');d.className='it dx r'+r;if(!has)d.classList.add('lock');
   d.appendChild(petThumb(id,0,0,!has));if(!has)d.insertAdjacentHTML('beforeend','<span class="qm">?</span>');const nm=document.createElement('div');nm.className='nm';nm.textContent=has?P.n:'？？？';d.appendChild(nm);d.appendChild(rarTag(r));
   if(has){const q=document.createElement('span');q.className='bdt'+(s.bud===id?' on':'');q.textContent=SE.budOf(id).e;d.appendChild(q)}else if(!far){const q=document.createElement('span');q.className='bdt go';q.textContent='🧭';d.appendChild(q)}
   d.onclick=()=>{if(has){SE.play.setBud(id);G.querySelectorAll('.bdt.on').forEach(x=>x.classList.remove('on'));if(S().bud===id)d.querySelector('.bdt').classList.add('on')}else if(!far){closeModal();if(SE.findPet(id))say('帶你去找牠！')}else say('還沒找到，在'+b.name)};gr.appendChild(d)}
  blk.appendChild(gr);wrap.appendChild(blk)}
 G.appendChild(wrap);
 requestAnimationFrame(()=>{const on=G.querySelector('.dw.on');if(on&&on.parentNode){const p=on.parentNode;p.scrollLeft=Math.max(0,on.offsetLeft-p.clientWidth/2+on.clientWidth/2)}})}

/* ---------- 孵化彈窗 ---------- */
let hAnim=0,hLive=null;
function stopHatch(){cancelAnimationFrame(hAnim);hAnim=0;{const ov=$('hFxOv');if(ov)ov.className=''}if(hLive){try{hLive.dispose()}catch(e){}hLive=null}}
const CONF=['#ff6f8f','#ffb21f','#ffe14f','#5fd068','#45a8ff','#b264ff','#ffffff'];
const RAYC=['#ffe27a','#7cc4ff','#ffc21f'];
function fitText(el,min){el.style.fontSize='';let fs=parseFloat(getComputedStyle(el).fontSize)||30;let n=0;while(el.scrollWidth>el.clientWidth+1&&fs>min&&n++<30){fs-=1;el.style.fontSize=fs+'px'}}
function sparkle(g,x,y,r,a){g.save();g.globalAlpha=a;g.translate(x,y);g.beginPath();for(let i=0;i<8;i++){const an=i*Math.PI/4-Math.PI/2,rr=i%2?r*.28:r;g.lineTo(Math.cos(an)*rr,Math.sin(an)*rr)}g.closePath();
 g.fillStyle='#ffd23f';g.strokeStyle='#4a2a12';g.lineWidth=Math.max(1.5,r*.14);g.lineJoin='round';g.fill();g.stroke();g.fillStyle='#fffbd0';g.beginPath();g.arc(-r*.08,-r*.12,r*.14,0,7);g.fill();g.restore()}
function showHatch(i,done){const s=S().slots[i];if(!s||s.k!=='pet'){if(done)done();return}
 stopHatch();openModal('hatch');
 const p=s.p,id=SE.petId(p),isNew=!S().index[id];let reward=0;
 if(isNew){S().index[id]=1;reward=SE.incOf(p)*30;S().coins+=reward;SE.mark();refreshHUD()}
 // R5 特效：一孵出來就登記（和圖鑑一樣），演出時才揭曉
 const fxId=fxOf(p.fx)?p.fx:0,F=fxOf(fxId);let fxInfo={isNew:false,equipped:false};
 if(fxId){fxInfo=gainFx(fxId,p.fxNew===1);if(p.fxNew!=null)delete p.fxNew}
 const name=petLabel(p),isX=isXPet(p);
 const card=$('hatch').querySelector('.card');card.classList.toggle('xmas',isX);card.classList.remove('done','pop','rar0','rar1','rar2','mut1','mut2','hasfx','fxin','fxdone','fxshake','fxttl','fxt0','fxt1','fxt2','fxt3');
 if(F){card.classList.add('hasfx','fxt'+F.t);card.style.setProperty('--fxc',fxTC(F.t))}
 const ribEl=$('hatch').querySelector('.hrib .ribbon');ribEl.classList.remove('blue','gold','rb','fx','xm');ribEl.style.removeProperty('--fxc');$('hRibT').classList.remove('wh');
 const rib=$('hRibT');const setRib=t=>{rib.dataset.t=t;rib.firstChild.textContent=t};setRib(isX?'禮物要打開了…':'蛋要孵出來了…');
 const hn=$('hName');hn.innerHTML='';
 const info=$('hInfo');info.innerHTML='';const tg=petTags(p,true);info.appendChild(tg);
 if(F){const ft=fxTag(fxId);ft.classList.add('fxlate');tg.appendChild(ft)}
 const l=document.createElement('div');l.className='hrow';l.innerHTML='每秒 '+coinH()+'<b>'+SE.fmt(SE.incOf(p))+'</b>'+(F?'<span class="fxx fxlate" style="--c:'+fxTC(F.t)+'">✦'+fxMul(F.t)+'</span>':'');info.appendChild(l);
 if(isNew){const nw=document.createElement('div');nw.className='hrow new';nw.innerHTML='新寵物獎勵 '+coinH()+'<b>+'+SE.fmt(reward)+'</b>';info.appendChild(nw)}
 if(F&&fxInfo.isNew){const fn=document.createElement('div');fn.className='hrow fxnew fxlate';fn.style.setProperty('--c',fxTC(F.t));fn.innerHTML='<i>新特效！</i>'+(fxInfo.equipped?'穿在主角身上了':'去 <b class="fxgo2">✦特效</b> 換上');info.appendChild(fn)}
 $('hNew').classList.toggle('on',isNew);
 // 特效全螢幕層
 const ov=$('hFxOv'),ovc=$('hFxCv');if(ov){ov.className='';ov.style.setProperty('--fxc',F?fxTC(F.t):'#fff')}
 let og=null,OW=0,OH=0;const odpr=Math.min(2,devicePixelRatio||1);
 if(F&&ov){ov.querySelector('.fxtier').innerHTML=lt('✦'+fxTN(F.t)+'特效✦','sm fxl');ov.querySelector('.fxname').innerHTML=lt(F.n+'！','fxl2');
  ov.querySelector('.fxsub').textContent=fxInfo.isNew?'新特效！':'寵物收入 '+fxMul(F.t);
  {const e=document.documentElement;OW=Math.round((e.clientWidth||innerWidth)*odpr);OH=Math.round((e.clientHeight||innerHeight)*odpr)}ovc.width=OW;ovc.height=OH;og=ovc.getContext('2d');og.clearRect(0,0,OW,OH)}
 // 畫布尺寸
 const stg=card.querySelector('.hstage'),R=stg.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);const W=Math.max(120,Math.round(R.width*dpr)),H=Math.max(120,Math.round(R.height*dpr));
 const back=$('hBack'),front=$('hFront');back.width=W;back.height=H;const FX=.22,ox=Math.round(W*FX),oy=Math.round(H*FX);front.width=W+ox*2;front.height=H+oy*2;const gb=back.getContext('2d'),gf=front.getContext('2d');
 const wrap=$('hMidWrap');wrap.innerHTML='';const mid=document.createElement('canvas');mid.width=W;mid.height=H;wrap.appendChild(mid);const gm=mid.getContext('2d');
 const egg={b:p.b,r:p.r,s:0,m:p.m};if(isX){egg.ev=1;if(p.pid!=null)egg.pid=p.pid}
 if(SE.items&&typeof SE.items.liveView==='function'){try{hLive=SE.items.liveView(mid);hLive.setEgg(egg)}catch(e){console.warn('liveView',e);hLive=null}}
 let t0=performance.now();let said=false,lastCrack=0,petSet=false,fxOn=false,fxLive=false,fxDoneF=false,fxOut=false;
 const k=W/260;// 2D 退回畫法的比例（原本 260 寬）
 let rc=isX?'#ff5a5a':p.m===2?null:p.m===1?'#ffd23f':RAYC[p.r];const CF=isX?['#ff3b3b','#2fc35a','#ffd23f','#ffffff','#ff3b3b','#2fc35a']:CONF;
 const FXS=2.5,FXE=FXS+1.5;// 特效登場時間（秒）、大字退場（和「好棒！」出現同一刻）
 const parts=[],oparts=[],stars=[...Array(7)].map((_,j)=>({a:j/7*Math.PI*2+.3,d:.36+.1*(j%3),r:(j%2?9:13),ph:j*1.7}));
 const spawn=()=>{for(let j=0;j<70;j++){const a=-Math.PI/2+SE.rnd(-1.4,1.4),v=SE.rnd(220,560)*k;parts.push({x:W/2,y:H*.52,vx:Math.cos(a)*v,vy:Math.sin(a)*v,rot:SE.rnd(0,6),vr:SE.rnd(-9,9),w:SE.rnd(7,13)*k,h:SE.rnd(4,7)*k,c:CF[j%CF.length],l:SE.rnd(1.6,2.8),shape:j%4})}
  const sc=isX?'#ef3b36':p.m===1?'#ffd447':(EGGCOL[p.b]||'#fff2d0');for(let j=0;j<6;j++){const sd=j%2?1:-1;parts.push({x:W/2,y:H*.58,vx:sd*SE.rnd(90,220)*k,vy:-SE.rnd(150,320)*k,rot:0,vr:sd*SE.rnd(4,8),w:SE.rnd(18,26)*k,h:0,c:sc,l:1.3,shell:1})}};
 // 特效登場：全螢幕閃光＋大字＋（神話）金光震動與大量紙花
 const fxCols=()=>F.cols.map((c,i)=>c==='rainbow'?RBW[i%RBW.length]:c);
 const fxStart=()=>{fxOn=true;const cols=fxCols(),tc=fxTC(F.t),myth=F.t>=3;
  if(hLive&&typeof hLive.setFx==='function'){try{hLive.setFx(fxId);fxLive=true}catch(e){console.warn('setFx',e);fxLive=false}}
  rc=myth?'#ffd23f':tc;card.classList.add('fxin','fxttl');if(myth)card.classList.add('fxshake');
  ribEl.classList.remove('blue','gold','rb');ribEl.classList.add(myth?'gold':'fx');ribEl.style.setProperty('--fxc',tc);$('hRibT').classList.add('wh');setRib('哇！還有特效！');
  if(ov){ov.className='on t'+F.t;void ov.offsetWidth}
  sfx.whoosh();setTimeout(()=>sfx.fx(F.t),120);
  say('還有'+fxTN(F.t)+'特效，'+F.n+'！'+(fxInfo.equipped?'已經裝到你身上了！':''),true);
  // 全螢幕紙花（等級越高越多；神話金色＋彩虹）
  if(og){const n=[50,80,120,240][F.t],pal=myth?['#ffd23f','#fff6a8','#ffffff','#ffb21f'].concat(RBW):cols.concat(['#ffffff',tc]);
   for(let j=0;j<n;j++){const a=SE.rnd(0,Math.PI*2),v=SE.rnd(300,900)*odpr*(myth?1.25:1);oparts.push({x:OW/2,y:OH*.45,vx:Math.cos(a)*v,vy:Math.sin(a)*v-200*odpr,rot:SE.rnd(0,6),vr:SE.rnd(-10,10),w:SE.rnd(8,16)*odpr,h:SE.rnd(5,9)*odpr,c:pal[j%pal.length],l:SE.rnd(1.8,3.2),shape:j%5})}
   if(myth)for(let j=0;j<16;j++){const a=j/16*Math.PI*2;oparts.push({x:OW/2,y:OH*.45,vx:Math.cos(a)*700*odpr,vy:Math.sin(a)*700*odpr,rot:0,vr:3,w:22*odpr,h:22*odpr,c:'#ffd23f',l:1.6,shape:9})}}};
 sfx.grab();say('蛋要孵出來了！');
 let lastT=0;
 const fr=now=>{if(!$('hatch').classList.contains('show'))return;const t=(now-t0)/1000,dt=Math.min(.05,t-lastT);lastT=t;
  const burst=t>=1.6,tt=t-1.6;
  if(F&&burst&&!fxOn&&t>=FXS)fxStart();
  if(F&&fxOn&&!fxDoneF&&t>=FXS+1.5){fxDoneF=true;card.classList.add('fxdone')}
  if(F&&fxOn&&!fxOut&&t>=FXE){fxOut=true;card.classList.remove('fxttl');if(ov)ov.classList.add('out')}
  // ---- 背景：放射光 + 光暈 ----
  gb.clearRect(0,0,W,H);const cx=W/2,cy=H*.5;
  const inten=burst?1:Math.min(.6,t/1.6*.6);
  const gl=gb.createRadialGradient(cx,cy,0,cx,cy,W*.5);gl.addColorStop(0,'rgba(255,255,255,'+(.95*inten+.05)+')');gl.addColorStop(.45,(rc||'#ffd6f0')+(burst?'aa':'55'));gl.addColorStop(1,'rgba(255,255,255,0)');gb.fillStyle=gl;gb.fillRect(0,0,W,H);
  if(inten>.05){gb.save();gb.translate(cx,cy);gb.rotate(t*(fxOn?.9:.45));const N=fxOn?20:16;for(let j=0;j<N;j++){gb.rotate(Math.PI*2/N);gb.fillStyle=j%2?(fxOn&&F.t>=3&&j%4===1?RBW[(j>>2)%RBW.length]:(rc||RBW[(j>>1)%RBW.length])):'#fff8e6';gb.globalAlpha=(j%2?.55:.75)*inten;gb.beginPath();gb.moveTo(0,0);gb.lineTo(-W*.09,-W*.75);gb.lineTo(W*.09,-W*.75);gb.closePath();gb.fill()}gb.restore();gb.globalAlpha=1}
  // ---- 中間：3D（或 2D 退回） ----
  const c=Math.max(0,Math.min(1,(t-.35)/1.25));
  if(!burst&&t>.5&&now-lastCrack>(t>1.1?90:220)){lastCrack=now;sfx.crack()}
  if(hLive){try{if(burst&&!petSet){petSet=true;hLive.setPet(id,p.s,p.m)}if(!burst)hLive.crack(c);hLive.render(t)}catch(e){console.warn('liveView',e);hLive=null}}
  if(!hLive){gm.setTransform(1,0,0,1,0,0);gm.clearRect(0,0,W,H);gm.setTransform(k,0,0,k,0,0);
   if(!burst){const amp=Math.min(1,t/1.3),sh=Math.sin(t*(28+t*20))*amp*7;gm.save();gm.translate(130+sh,205);gm.rotate(sh*.03);const sq=1+Math.sin(t*30)*.02*amp;gm.scale(1/sq,sq);drawEgg(gm,0,0,egg,2.6,t);
    if(c>0){gm.strokeStyle='#4a2a12';gm.lineWidth=3.5;gm.lineJoin='round';gm.beginPath();gm.moveTo(-26,-80);gm.lineTo(-26+10*c,-80+16*c);if(c>.33)gm.lineTo(-6,-70+(c-.33)*-18);if(c>.6)gm.lineTo(8,-82+(c-.6)*30);if(c>.8)gm.lineTo(22,-74);gm.stroke()}gm.restore()}
   else{gm.save();gm.translate(130,212-Math.abs(Math.sin(tt*3))*(tt>.6?6:0));gm.scale(2.7,2.7);drawPet(gm,id,0,p.m,t);gm.restore()}}
  // ---- 前景：紙花、蛋殼、閃星 ----
  gf.setTransform(1,0,0,1,0,0);gf.clearRect(0,0,front.width,front.height);gf.setTransform(1,0,0,1,ox,oy);
  if(burst&&!said){said=true;sfx.hatch();spawn();card.classList.add('done','pop','rar'+p.r);if(p.m)card.classList.add('mut'+p.m);
   const rk=isX?'xm':p.m===2?'rb':(p.m===1||p.r===2)?'gold':p.r===1?'blue':'';if(rk){ribEl.classList.add(rk);$('hRibT').classList.add('wh')}
   setRib(isX?'聖誕驚喜！':p.r===2||p.m?'哇！孵出來了！':'孵出來了！');hn.innerHTML=lt(name);fitText(hn,16);
   if(isX)say('聖誕驚喜！是聖誕限定的'+SE.PETS[id].n+'！'+(isNew?'新寵物！':''));else say(F?'孵出來了！是'+SE.PETS[id].n+'！':'孵出來了！是'+(p.m?SE.MN[p.m]:'')+SE.RN[p.r]+'的'+SE.PETS[id].n+'！'+(isNew?'新寵物！':''))}
  if(burst&&tt<2.5&&Math.random()<.35)parts.push({x:SE.rnd(-ox,W+ox),y:-oy-10,vx:SE.rnd(-30,30)*k,vy:SE.rnd(40,90)*k,rot:SE.rnd(0,6),vr:SE.rnd(-6,6),w:SE.rnd(7,12)*k,h:SE.rnd(4,6)*k,c:CF[(Math.random()*CF.length)|0],l:3,shape:1});
  for(let j=parts.length-1;j>=0;j--){const q=parts[j];q.l-=dt;if(q.l<=0){parts.splice(j,1);continue}q.vy+=(q.shell?900:380)*k*dt;q.vx*=q.shell?1:.985;if(!q.shell&&q.vy>120*k)q.vy=120*k;q.x+=q.vx*dt;q.y+=q.vy*dt;q.rot+=q.vr*dt;
   gf.save();gf.globalAlpha=Math.min(1,q.l*1.5);gf.translate(q.x,q.y);gf.rotate(q.rot);
   if(q.shell){const w=q.w;gf.beginPath();gf.moveTo(-w,0);gf.lineTo(w,0);gf.lineTo(w*.8,-w*.6);gf.lineTo(w*.35,-w*.25);gf.lineTo(0,-w*.7);gf.lineTo(-w*.35,-w*.25);gf.lineTo(-w*.8,-w*.6);gf.closePath();gf.fillStyle=q.c;gf.fill();gf.strokeStyle='#4a2a12';gf.lineWidth=2.5*k;gf.lineJoin='round';gf.stroke()}
   else if(q.shape===0){gf.fillStyle=q.c;gf.beginPath();gf.arc(0,0,q.h*.8,0,7);gf.fill()}
   else{gf.scale(1,Math.cos(q.rot*1.7));gf.fillStyle=q.c;gf.fillRect(-q.w/2,-q.h/2,q.w,q.h)}
   gf.restore()}
  // 特效環繞光點（3D 特效沒有時當主角；有時淡淡陪襯）
  if(fxOn){const ft=t-FXS,N=fxLive?8:14+F.t*4,Rr=W*.36,cols=fxCols();gf.save();gf.globalCompositeOperation='lighter';
   for(let j=0;j<N;j++){const a=j/N*Math.PI*2+ft*(1.6+F.t*.25),rr=Rr*(.85+.15*Math.sin(ft*3+j))*Math.min(1,ft*2.5),x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr*.55+H*.04;
    gf.globalAlpha=fxLive?.55:.95;spark4(gf,x,y,(fxLive?7:10+F.t*2)*k*(1+.35*Math.sin(ft*6+j)),F.cols[j%F.cols.length]==='rainbow'?'hsl('+((ft*160+j*40)%360)+',95%,62%)':cols[j%cols.length])}
   gf.restore();gf.globalAlpha=1}
  const sa=burst?1:Math.min(1,t/1.2)*.6;
  stars.forEach((st,j)=>{const tw=.5+.5*Math.sin(t*3.2+st.ph);const a=st.a+t*.15;sparkle(gf,cx+Math.cos(a)*W*st.d,cy+Math.sin(a)*H*st.d*.92,st.r*k*(.6+.5*tw)*(burst?Math.min(1.2,.4+tt*2):1),sa*(.35+.65*tw))});
  // 全螢幕紙花層
  if(og&&(oparts.length||fxOn)){og.clearRect(0,0,OW,OH);const myth=F.t>=3;
   if(fxOn&&t<FXE+.6&&Math.random()<(myth?.9:.4))oparts.push({x:SE.rnd(0,OW),y:-20,vx:SE.rnd(-40,40)*odpr,vy:SE.rnd(80,200)*odpr,rot:SE.rnd(0,6),vr:SE.rnd(-6,6),w:SE.rnd(8,14)*odpr,h:SE.rnd(5,8)*odpr,c:myth?(Math.random()<.6?'#ffd23f':RBW[(Math.random()*6)|0]):fxCols()[(Math.random()*F.cols.length)|0],l:4,shape:1+((Math.random()*4)|0)});
   for(let j=oparts.length-1;j>=0;j--){const q=oparts[j];q.l-=dt;if(q.l<=0||q.y>OH+40){oparts.splice(j,1);continue}
    if(q.shape===9){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=.93;q.vy*=.93;og.save();og.globalAlpha=Math.min(1,q.l);sparkle(og,q.x,q.y,q.w,1);og.restore();continue}
    q.vy+=500*odpr*dt;q.vx*=.97;if(q.vy>160*odpr)q.vy=160*odpr;q.x+=q.vx*dt;q.y+=q.vy*dt;q.rot+=q.vr*dt;
    og.save();og.globalAlpha=Math.min(1,q.l*1.2);og.translate(q.x,q.y);og.rotate(q.rot);
    if(q.shape===0){og.fillStyle=q.c;og.beginPath();og.arc(0,0,q.h*.8,0,7);og.fill()}else if(q.shape===4){spark4(og,0,0,q.w*.9,q.c)}else{og.scale(1,Math.cos(q.rot*1.7));og.fillStyle=q.c;og.fillRect(-q.w/2,-q.h/2,q.w,q.h)}og.restore()}}
  hAnim=requestAnimationFrame(fr)};
 hAnim=requestAnimationFrame(fr);
 // 點畫面快轉（孵很多顆時不用每次等完整演出）：搖蛋 → 直接破殼；特效大字 → 直接出「好棒！」
 $('hatch').onpointerdown=e=>{if(e.target.closest&&e.target.closest('#hOk'))return;const t=(performance.now()-t0)/1000;
  if(t<1.45){t0-=(1.6-t)*1000}else if(F&&t>=FXS-.2&&t<FXS+1.4){t0-=(FXS+1.5-t)*1000}};
 $('hOk').onclick=()=>{if(!card.classList.contains('done'))return;if(F&&!card.classList.contains('fxdone'))return;closeModal();
  if(S().tut===2){S().tut=3;SE.mark();SE.emit('tut',{step:3});setTimeout(()=>{say('寵物會自己賺金幣！現在去跑步機練速度，就能跑贏更厲害的守衛');banner('去「跑步機」練速度！')},400)}
  else if(F&&fxInfo.isNew)setTimeout(()=>toast(fxInfo.equipped?'主角換上「'+F.n+'」了！':'拿到新特效「'+F.n+'」！',2600),300);
  else if(isX&&S().xm){const n=S().xm.n||0,N=SE.XMAS.goals[SE.XMAS.goals.length-1].n;setTimeout(()=>toast('聖誕襪 '+Math.min(n,N)+' / '+N+(SE.xmas&&SE.xmas.dot()?'　有獎可領！':''),2600),300)}
  refreshHUD();if(done)done()}}


/* ---------- R7 聖誕節特別活動頁 ---------- */
const XG_ICON={coins:g=>g.min>=60?'bigcoins':'coins',hat:()=>'hat',fx:()=>null,egg:()=>null};
const XG_NAME={1:'金幣大禮包',3:'聖誕帽',6:'聖誕彩燈',10:'聖誕龍蛋',15:'超級大禮包'};
const xName=g=>XG_NAME[g.n]||g.t;
function xmCd(){const X=SE.xmas;if(!X)return '';const d=X.daysLeft();return d>0?'還有 '+d+' 天':d===0?'聖誕快樂！':'活動到 12/31'}
function syncXHud(){const h=$('xmHud');if(!h)return;const on=!!(SE.XMAS&&SE.XMAS.on()&&SE.xmas);h.classList.toggle('show',on);if(!on)return;
 const t=$('xmCd');if(t){const v=xmCd();if(t.textContent!==v)t.textContent=v;t.classList.toggle('xmday',SE.xmas.daysLeft()===0)}
 $('bXm')?.classList.toggle('dot',SE.xmas.dot())}
function xBurst(el){if(!el)return;el.classList.remove('xpop');void el.offsetWidth;el.classList.add('xpop')}
function renderXmas(){const G=$('xmG');if(!G||!SE.xmas)return;const s=S(),X=SE.XMAS,XM=SE.xmas,m=s.xm||{n:0,got:{}},N=X.goals[X.goals.length-1].n,n=m.n||0;G.innerHTML='';
 const ct=$('xmT');if(ct)ct.textContent=xmCd();
 // 上排：聖誕襪進度＋每日禮物
 const top=document.createElement('div');top.className='xtop';G.appendChild(top);
 const pr=document.createElement('div');pr.className='xprog stk2';top.appendChild(pr);
 const sk=document.createElement('div');sk.className='xsock';sk.appendChild(xCanvas('sock',112));pr.appendChild(sk);
 const pw=document.createElement('div');pw.className='xpw';pr.appendChild(pw);
 pw.innerHTML='<div class="xpn"><span class="xpl">聖誕襪</span>'+lt(Math.min(n,N)+' / '+N,'xnum')+'<span class="xpu">顆禮物蛋</span></div>';
 const bar=document.createElement('div');bar.className='xbar';const fl=document.createElement('i');fl.style.width=(100*Math.min(1,n/N))+'%';bar.appendChild(fl);
 X.goals.forEach(g=>{const mk=document.createElement('span');mk.className='xmk'+(n>=g.n?' on':'')+(m.got[g.n]?' got':'');mk.style.left=(100*g.n/N)+'%';mk.textContent=g.n;bar.appendChild(mk)});pw.appendChild(bar);
 const tip=document.createElement('div');tip.className='xtip';tip.innerHTML='<span class="xegg"></span>巢裡出現禮物盒蛋，偷回家孵化！';tip.querySelector('.xegg').appendChild(giftEggCanvas(64));pw.appendChild(tip);
 const dy=document.createElement('div');dy.className='xday stk2';top.appendChild(dy);
 const ok=XM.dailyOK(),xd=X.isXday();
 dy.innerHTML='<div class="xdl">'+lt(xd?'聖誕節禮物':'每日禮物','sm wh')+'</div>';const di=document.createElement('div');di.className='xdi'+(ok?' on':'');di.appendChild(xCanvas('gift',96));if(xd)di.insertAdjacentHTML('beforeend','<span class="x2">×2</span>');dy.appendChild(di);
 const db=document.createElement('button');db.className='tb xdb'+(ok?' on':'');db.disabled=!ok;db.innerHTML=ok?'打開！':'明天再來';dy.appendChild(db);
 db.onclick=()=>{const r=XM.claimDaily();if(!r.ok){say('今天的禮物已經拿過了，明天再來');return}sfx.hatch();xBurst(di);
  const msg=r.xday?'聖誕快樂！送你 '+r.eggs.length+' 顆禮物蛋！':'拿到 1 顆禮物蛋！';say(msg+(r.pend?'孵化器滿了，有空位就會放進去':'放進孵化器了'));
  setTimeout(()=>{renderXmas();toast(r.pend?'孵化器滿了，有空位就放進去':(r.xday?'聖誕快樂！':'禮物蛋放進孵化器了！'),2600)},420);syncXHud();refreshHUD()};
 // 里程碑
 const gl=document.createElement('div');gl.className='xgoals';G.appendChild(gl);
 X.goals.forEach(g=>{const got=!!m.got[g.n],can=n>=g.n&&!got;const d=document.createElement('div');d.className='xg'+(got?' got':can?' can':' lock');
  d.innerHTML='<span class="xgn"><i></i>'+g.n+'</span>';const ic=document.createElement('div');ic.className='xgi k'+g.k;
  const ik=XG_ICON[g.k](g);if(ik)ic.appendChild(xCanvas(ik,96));else if(g.k==='fx'){ic.appendChild(fxThumbEl(g.fx||21,false,96))}else{ic.appendChild(giftEggCanvas(96,2))}
  d.appendChild(ic);const nm=document.createElement('div');nm.className='nm';nm.textContent=xName(g);d.appendChild(nm);
  if(g.k==='coins'){const c=document.createElement('small');c.innerHTML=coinH('xs')+'+'+SE.fmt(XM.goalReward(g).coins);d.appendChild(c)}
  const b=document.createElement('button');b.className='tb xgb';
  if(got){b.innerHTML='✓ 已領';b.disabled=true;b.classList.add('done')}else if(can){b.innerHTML='領取！';b.classList.add('on')}else{b.innerHTML='<span class="lk"></span>還差 '+(g.n-n);b.disabled=true}
  b.onclick=()=>{const r=XM.claim(g.n);if(!r.ok){say(r.why==='got'?'已經領過了':'還差 '+(g.n-n)+' 顆禮物蛋');return}sfx.fx(2);xBurst(d);refreshHUD();let t='';
   if(r.k==='coins'){t='拿到 '+SE.fmt(r.coins)+' 金幣！';coinGlow()}
   else if(r.k==='hat')t='主角戴上聖誕帽了！';
   else if(r.k==='fx'){t=r.equipped?'主角換上聖誕彩燈了！':'拿到聖誕彩燈！去特效換上';setFxDot(!r.equipped)}
   else if(r.k==='egg')t=r.placed?'聖誕龍禮物蛋放進孵化器了！':'孵化器滿了，有空位就放進去';
   say(t);setTimeout(()=>{renderXmas();toast(t,2600)},420);syncXHud()};
  d.appendChild(b);d.onclick=e=>{if(e.target.closest('button'))return;say(xName(g)+(got?'，已經領過了':can?'，可以領了！':'，聖誕襪 '+g.n+' 顆可以拿'))};gl.appendChild(d)});
 // 限定寵物
 const ps=document.createElement('div');ps.className='xpets stk2';ps.innerHTML='<div class="xph">'+lt('聖誕限定寵物','sm')+'</div>';const pg=document.createElement('div');pg.className='xpg';ps.appendChild(pg);
 (SE.XPETS||[]).forEach((P,j)=>{const id=SE.XPID0+j,has=s.index[id],r=P.xr||0;const d=document.createElement('div');d.className='it dx xm r'+r+(has?'':' lock');
  d.appendChild(petThumb(id,0,0,!has));if(!has)d.insertAdjacentHTML('beforeend','<span class="qm">?</span>');xHat(d);
  const nm=document.createElement('div');nm.className='nm';nm.textContent=has?P.n:'？？？';d.appendChild(nm);d.appendChild(rarTag(r));
  d.onclick=()=>say(has?P.n:'還沒找到，偷禮物盒蛋回家孵化就有機會');pg.appendChild(d)});
 G.appendChild(ps)}
function openXmas(){unlockAudio();renderXmas();openModal('mXm');say('聖誕節特別活動！')}

/* ---------- 家長後台 ---------- */
const enc=s=>btoa(unescape(encodeURIComponent(s))),dec=s=>decodeURIComponent(escape(atob(s.trim())));
let resetArm=false,resetT=0;
// 畫質：自動（依 FPS 調整解析度與細節）／高／省電，存在 S.adm.q（game.js 會自己讀）
function syncQ(){const q=S().adm.q||'auto';document.querySelectorAll('#aQrow .qb').forEach(b=>{b.classList.toggle('on',b.dataset.q===q);b.onclick=()=>{S().adm.q=b.dataset.q;SE.mark();syncQ();admMsg('畫質：'+b.textContent+(b.dataset.q==='auto'?'（會依手機速度自動調整）':b.dataset.q==='save'?'（比較省電、比較不燙）':''))}})}
function syncXA(){const x=S().adm.xmas||'auto';document.querySelectorAll('#aXrow .qb').forEach(b=>{b.classList.toggle('on',b.dataset.x===x);b.onclick=()=>{S().adm.xmas=b.dataset.x;SE.mark();syncXA();const on=!!(SE.XMAS&&SE.XMAS.on());SE.emit('xmasToggle',{on});admMsg('聖誕活動：'+b.textContent+'（現在'+(on?'開著':'關著')+'）')}})}
function syncNA(){const x=S().adm.ny||'auto';document.querySelectorAll('#aNrow .qb').forEach(b=>{b.classList.toggle('on',b.dataset.x===x);b.onclick=()=>{S().adm.ny=b.dataset.x;SE.mark();SE.saveSoon();syncNA();admMsg('新年活動：'+b.textContent+'（現在'+(SE.NY.on()?'開著':'關著')+'）')}})}
function openAdm(){openModal('mAdm');const a=S().adm;syncQ();syncXA();syncNA();
 {const L=[...$('aCh').querySelectorAll('.qb')],sy=()=>L.forEach(b=>b.classList.toggle('on',+b.dataset.v===(S().adm.chal||1)));L.forEach(b=>b.onclick=()=>{S().adm.chal=+b.dataset.v;SE.mark();SE.saveSoon();sy()});sy()}
 [['aG','guard'],['aC','coin'],['aH','hatch']].forEach(([id,k])=>{$(id).value=a[k];$(id+'v').textContent='×'+(+a[k]).toFixed(2).replace(/\.?0+$/,'');$(id).oninput=e=>{S().adm[k]=+e.target.value;$(id+'v').textContent='×'+(+e.target.value).toFixed(2).replace(/\.?0+$/,'');SE.mark()}});
 $('aCode').value=enc(JSON.stringify(S()));setCloudText(SE.cloudSt);$('aMsg').textContent='';resetArm=false;$('aReset').textContent='重新開始'}
function admMsg(t,ok=true){const m=$('aMsg');m.textContent=t;m.style.color=ok?'#1e8a3a':'#d22'}

/* ---------- 直向提示 ---------- */
let rotDismiss=false;
function checkRotate(){$('rot').classList.toggle('show',matchMedia('(orientation:portrait)').matches&&!rotDismiss)}

/* ---------- init ---------- */
function init(){
 loadArt();setupIcons();
 {const pr=new Image();pr.onload=()=>$('act').classList.add('img');pr.src='art/btn_steal.png'}
 $('bMenu').onclick=e=>{unlockAudio();e.stopPropagation();setMenu(!$('menu').classList.contains('show'))};
 $('bSave').onclick=manualSave;setInterval(remindSave,15000);if(SE.roleOK)waitCloud();SE.on('role',()=>{refreshHUD();waitCloud()});
 $('cloud').onclick=e=>{e.stopPropagation();showCloudTip();setMenu(false)};
 addEventListener('pointerdown',e=>{const m=$('menu');if(m&&m.classList.contains('show')&&!m.contains(e.target)&&!$('bMenu').contains(e.target))setMenu(false)},true);
 $('bShop').onclick=()=>{unlockAudio();renderShop();openModal('mShop');say('商店')};
 $('bPets').onclick=()=>{unlockAudio();renderPets();openModal('mPets');say('我的寵物')};
 $('bDex').onclick=()=>{unlockAudio();renderDex();openModal('mDex');say('寵物圖鑑')};
 $('bFx').onclick=()=>{unlockAudio();setFxDot(false);openModal('mFx');renderFx();say('光影特效')};
 SE.on('fxGet',()=>setFxDot(true));
 // R7 聖誕活動
 if($('bXm'))$('bXm').onclick=()=>openXmas();
 if(SE.xmas){SE.xmas.init();['xmasToggle','xmasDot','xmasProg'].forEach(k=>SE.on(k,()=>{syncXHud();if(k==='xmasToggle'&&$('mDex')?.classList.contains('show'))renderDex()}));
  SE.on('xmasProg',d=>{if(modal&&$('mXm')?.classList.contains('show'))renderXmas()});setInterval(syncXHud,30000)}
 syncXHud();
 $('bVoice').onclick=()=>{unlockAudio();setMenu(false);S().voice=S().voice?0:1;SE.mark();refreshHUD();if(S().voice){say('聲音打開了');sfx.buy()}else{try{speechSynthesis.cancel()}catch(e){}}};
 $('bAdm').onclick=()=>{unlockAudio();setMenu(false);$('pinIn').value='';$('pinErr').textContent='';openModal('mPin');setTimeout(()=>$('pinIn').focus(),50)};
 document.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeModal);
 // 點彈窗外面的暗處也可以關（孵化彈窗除外）
 document.querySelectorAll('.modal').forEach(m=>m.addEventListener('pointerdown',e=>{if(e.target===m&&m.id!=='hatch')closeModal()}));
 $('pinOk').onclick=()=>{if($('pinIn').value===String(S().pin))openAdm();else{$('pinErr').textContent='密碼不對';$('pinIn').value=''}};
 $('pinIn').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')$('pinOk').click()});
 ['aCode','aPin'].forEach(id=>$(id).addEventListener('keydown',e=>e.stopPropagation()));// 打字時不要觸發遊戲的 WASD/空白
 $('aAdd').onclick=()=>{S().coins+=1000;SE.mark();refreshHUD();SE.emit('coins');admMsg('已送 1000 金幣')};
 $('aCopy').onclick=async()=>{$('aCode').value=enc(JSON.stringify(S()));try{await navigator.clipboard.writeText($('aCode').value);admMsg('已複製')}catch(e){$('aCode').select();admMsg('請長按上面文字手動複製')}};
 $('aLoad').onclick=()=>{try{const s=SE.fix(JSON.parse(dec($('aCode').value)));if(typeof s.coins!=='number')throw 0;SE.S=SE.newLine(s);SE.mark();SE.saveLocal();refreshHUD();SE.emit('saveReplaced',{offline:0,reason:'load'});admMsg('存檔載入成功');openAdm();admMsg('存檔載入成功')}catch(e){admMsg('搬家碼看不懂，請確認有完整貼上',false)}};
 $('aPinOk').onclick=()=>{const v=$('aPin').value.trim();if(!/^\d{4,6}$/.test(v)){admMsg('密碼要 4～6 位數字',false);return}S().pin=v;SE.mark();$('aPin').value='';admMsg('家長密碼已更新')};
 $('aReset').onclick=()=>{if(!resetArm){resetArm=true;$('aReset').textContent='再按一次：全部清空';admMsg('會清掉所有寵物和金幣，確定就再按一次',false);clearTimeout(resetT);resetT=setTimeout(()=>{resetArm=false;$('aReset').textContent='重新開始'},4000);return}
  clearTimeout(resetT);const keep={pin:S().pin,voice:S().voice};SE.S=SE.newLine(Object.assign(SE.defSave(),keep));SE.mark();SE.saveLocal();refreshHUD();SE.emit('saveReplaced',{offline:0,reason:'reset'});
  resetArm=false;$('aReset').textContent='重新開始';$('aCode').value=enc(JSON.stringify(S()));[['aG','guard'],['aC','coin'],['aH','hatch']].forEach(([id,k])=>{$(id).value=S().adm[k];$(id+'v').textContent='×'+S().adm[k]});admMsg('已重新開始')};
 $('hOk').addEventListener('pointerdown',e=>e.stopPropagation());
 $('rotOk').onclick=()=>{rotDismiss=true;checkRotate()};
 addEventListener('resize',checkRotate);addEventListener('orientationchange',()=>[200,700].forEach(t=>setTimeout(checkRotate,t)));matchMedia('(orientation:portrait)').addEventListener?.('change',checkRotate);checkRotate();
 const un=()=>unlockAudio();addEventListener('pointerdown',un,true);addEventListener('keydown',un,true);
 // 事件
 SE.on('cloud',t=>setCloudText(t));setCloudText(SE.cloudSt);
 ['coins','buy','deposit','grab','caught','tmStep','hatched'].forEach(n=>SE.on(n,()=>refreshHUD()));
 SE.on('coins',()=>coinGlow());
 SE.on('saveReplaced',d=>{refreshHUD();if(d&&d.offline>0)toast('不在的時候賺了 '+SE.fmt(d.offline)+' 金幣',3000)});
 refreshHUD();setPw(-1);setAct(false)}

SE.ui={fxThumbEl,fxPreview,stopPreviews,gainFx,renderFx,lt,init,refreshHUD,coinTarget,coinGlow,toast,banner,say,sfx,tone,unlockAudio,openModal,closeModal,isModal,setAct,setPw,showHatch,petThumb,
 renderXmas,openXmas,syncXHud,drawGiftEgg,
 // 額外（非合約必需）：給其他模組/測試用
 drawPet,drawEgg,eggThumb,checkRotate,renderShop,renderPets,renderDex,openAdm,renderFx,equipFx,gainFx,drawFx2D};
})();
