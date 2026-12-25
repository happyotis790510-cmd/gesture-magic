/* 偷蛋小英雄 3D — xmas.js（R7 聖誕節特別活動：活動邏輯）
   依賴 core.js 的 SE.XMAS / S.xm。介面在 ui.js（renderXmas、HUD 活動鈕）。載入順序：ui.js → xmas.js → game.js
   SE.xmas = {
     init()                 ui.init() 呼叫：開頭公告、補算進度、定時把等待中的禮物蛋放進孵化器
     incNow()               目前每秒總收入（至少 最高解鎖區倍率×100）
     hiBiome()              目前最高解鎖區
     goalReward(g)          里程碑獎勵預覽 {coins}
     canClaim(n) / claim(n) 聖誕襪里程碑：達到且沒領過才給 → {ok, why, k, coins, placed}
     dailyOK() / claimDaily()  每日聖誕禮物（每天 1 顆；12/24、12/25 加送 1 顆）
     placeEgg(e)            放進孵化格，滿了存到 S.xm.pend
     dot()                  HUD 要不要亮紅點（有獎可領或每日禮物還沒領）
     daysLeft()             距離 12/25 幾天（0 = 當天）
   }
   事件：發出 'xmasProg' {n}、'xmasHat' {on}、'trail' {fx}、'fxGet' {fx}、'xmasDot' {on}、'coins'；監聽 'hatched'、'sold'、'buy'、'saveReplaced'、'xmasToggle' */
(function(){
const SE=window.SE;const S=()=>SE.S;const X=SE.XMAS;
const U=()=>SE.ui||{};
const pad=n=>(n<10?'0':'')+n;
function now(){return SE.xmas&&SE.xmas._now?new Date(SE.xmas._now):new Date()}
function today(){const d=now();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function xm(){const s=S();if(!s.xm||typeof s.xm!=='object')s.xm={n:0,got:{},hat:0,day:''};const m=s.xm;if(!m.got)m.got={};if(!(m.n>=0))m.n=0;if(!Array.isArray(m.pend))m.pend=[];return m}
function hiBiome(){const s=S();let hi=0;SE.BIOMES.forEach((b,bi)=>{if(s.sp>=b.req)hi=bi});return hi}
function incNow(){const s=S();let t=0;s.slots.forEach(x=>{if(x.k==='pet'&&x.p)t+=SE.incOf(x.p)});return Math.max(t,SE.BIOMES[hiBiome()].mult*100)}
function goal(n){return X.goals.find(g=>g.n===n)}
function goalReward(g){return g&&g.k==='coins'?{coins:Math.round(incNow()*g.min*60)}:{}}
function canClaim(n){const g=goal(n),m=xm();return !!g&&m.n>=g.n&&!m.got[g.n]}
function dot(){if(!X.on())return false;const m=xm();return X.goals.some(g=>m.n>=g.n&&!m.got[g.n])||dailyOK()}
let lastDot=null;function syncDot(){const d=dot();if(d!==lastDot){lastDot=d;SE.emit('xmasDot',{on:d})}return d}

/* 禮物蛋放進孵化器（滿了先存著，等有空位再放） */
function placeEgg(e){const s=S();if(s.slots.length<SE.cap()){s.slots.push({k:'egg',e,t:SE.hatchT(e)});SE.mark();return true}
 xm().pend.push(e);SE.mark();return false}
function flushPend(){const m=xm();if(!m.pend.length)return 0;const s=S();let n=0;
 while(m.pend.length&&s.slots.length<SE.cap()){const e=m.pend.shift();s.slots.push({k:'egg',e,t:SE.hatchT(e)});n++}
 if(n){SE.mark();try{U().refreshHUD&&U().refreshHUD()}catch(e){}if(!(U().isModal&&U().isModal())){U().toast&&U().toast(n>1?n+' 顆禮物蛋放進孵化器了！':'禮物蛋放進孵化器了！',2600)}else pendMsg=n}
 return n}
let pendMsg=0;

/* 聖誕襪進度：孵出禮物蛋 +1（p.xc 標記已算過，避免重算；開遊戲時已孵好的也補算） */
function count(p){if(!p||p.ev!==1||p.xc)return false;p.xc=1;xm().n++;return true}
function scan(){let c=0;S().slots.forEach(x=>{if(x.k==='pet'&&count(x.p))c++});if(c){SE.mark();SE.emit('xmasProg',{n:xm().n})}syncDot();return c}

function claim(n){const g=goal(n),m=xm(),s=S();
 if(!g)return{ok:false,why:'nogoal'};if(m.got[g.n])return{ok:false,why:'got'};if(m.n<g.n)return{ok:false,why:'need',need:g.n-m.n};
 const r={ok:true,k:g.k,goal:g};
 if(g.k==='coins'){const c=goalReward(g).coins;s.coins+=c;s.stats.earned+=c;r.coins=c;SE.emit('coins')}
 else if(g.k==='hat'){m.hat=1;SE.emit('xmasHat',{on:true})}
 else if(g.k==='fx'){const id=g.fx||21;const was=!!s.fxs[id];s.fxs[id]=1;r.fx=id;if(!(s.trail>0)){s.trail=id;r.equipped=true;SE.emit('trail',{fx:id})}if(!was)SE.emit('fxGet',{fx:id,isNew:true})}
 else if(g.k==='egg'){const e=X.make(hiBiome(),g.pid!=null?g.pid:3);r.egg=e;r.placed=placeEgg(e)}
 m.got[g.n]=1;SE.mark();syncDot();return r}

function dailyOK(){return X.on()&&xm().day!==today()}
function claimDaily(){if(!X.on())return{ok:false,why:'off'};const m=xm();if(m.day===today())return{ok:false,why:'got'};
 const bi=hiBiome(),n=X.isXday()?2:1,eggs=[];let placed=0;
 for(let i=0;i<n;i++){const e=X.make(bi,X.pick());eggs.push(e);if(placeEgg(e))placed++}
 m.day=today();SE.mark();syncDot();return{ok:true,eggs,placed,pend:n-placed,xday:n>1}}

function daysLeft(){const d=now(),a=new Date(d.getFullYear(),d.getMonth(),d.getDate()),b=new Date(2026,11,25);return Math.round((b-a)/864e5)}

/* 開頭：第一次進活動公告；每日禮物提醒；禮物蛋 pend 定時放入 */
function intro(){if(!X.on())return;const m=xm();
 if(!m.seen){m.seen=1;SE.mark();U().banner&&U().banner('聖誕活動開始了！巢裡有禮物盒蛋');U().say&&U().say('聖誕活動開始了！巢裡有禮物盒蛋，偷回家孵化，可以拿到聖誕限定寵物喔！')}
 else if(dailyOK()){U().toast&&U().toast('今天的聖誕禮物來了！',2600)}}
let inited=false;
function init(){if(inited)return;inited=true;
 SE.on('hatched',()=>scan());
 ['sold','buy'].forEach(k=>SE.on(k,()=>setTimeout(flushPend,0)));
 SE.on('saveReplaced',()=>setTimeout(()=>{scan();flushPend();syncDot()},0));
 SE.on('modal',d=>{if(d&&!d.on&&pendMsg){const n=pendMsg;pendMsg=0;setTimeout(()=>U().toast&&U().toast(n>1?n+' 顆禮物蛋放進孵化器了！':'禮物蛋放進孵化器了！',2600),500)}});
 SE.on('xmasToggle',()=>{syncDot();if(X.on())setTimeout(intro,300)});
 // 開遊戲時已孵好的禮物蛋（離線孵化不會發 'hatched'）也補算；之後每 2 秒檢查空位與紅點
 setTimeout(()=>{scan();flushPend()},1500);
 setTimeout(intro,2600);
 setInterval(()=>{flushPend();syncDot();if(X.on()!==lastOn){lastOn=X.on();SE.emit('xmasToggle',{on:lastOn,auto:true})}},2000)}
let lastOn=X.on();

SE.xmas={init,incNow,hiBiome,goal,goalReward,canClaim,claim,dailyOK,claimDaily,placeEgg,flushPend,scan,dot,syncDot,daysLeft,today,_now:null};
})();
