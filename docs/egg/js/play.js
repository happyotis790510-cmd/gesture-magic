/* 偷蛋小英雄 3D — play.js（R34：讓舊機制多一層玩法）
   1 跑步機踩拍子（最多 ×5） 2 帶寵物出門（⚡衝刺／💤守衛晚醒／🫧擋一次） 3 回家路上撿道具（三條路選一條）
   4 五顆燈：連續帶蛋回家，亮滿整章變金蛋 5 指定找寵物：缺哪一隻就去拿哪一隻，保證拿得到 6 兩人擊掌加速 7 星星寶箱
   全部只給好處，沒有懲罰；被抓不熄燈、沒踩到不扣。 */
(()=>{const SE=window.SE,$=id=>document.getElementById(id),PI=Math.PI,TAU=PI*2,S=Math.sin;let X=null,P=null;
const BD=[{e:'⚡',v:'偷到蛋會衝刺'},{e:'💤',v:'守衛會睡久一點'},{e:'🫧',v:'幫你擋一次機關'}],bdOf=id=>BD[Math.max(0,SE.biOfPid(id))%3];SE.budOf=bdOf;
let inc=0,incT=0,T=0,tmPh=0,tmX=1,tmHit=-1,tmGood=0,tmN=0,dash=0,freeze=0,five=0,fiveCd=0,shOn=true,items=[],lampT=0,lampF=0,tr=[],B=null,pops=[];
const beatT=.8;
const SP=SE.play={};
SP.inc=()=>{const n=performance.now();if(n-incT>4000||!inc){incT=n;inc=0;SE.S.slots.forEach(x=>{if(x.k==='pet')inc+=SE.incOf(x.p)})}return Math.max(1,inc)};
SP.float=(x,y,h,t)=>X.floatText(x,y,h,t,'#ffd23f');
/* ---------- 1 跑步機踩拍子 ---------- */
SP.tmMul=()=>tmX;
SP.beat=()=>{const n=Math.floor(tmPh/beatT+.5),off=Math.abs(tmPh-n*beatT);if(tmHit===n)return;tmHit=n;if(off<=.25){tmX=Math.min(5,tmX+.5);tmGood=.5;X.U.sfx.coin();X.starBurst(P.x,P.y,.6,tmX>=5?'rb':'#ffd23f');if(tmX===5&&!SP._5){SP._5=1;X.U.say('五倍速度！太厲害了！')}}else X.U.sfx.tick()};
/* ---------- 2 寵物夥伴 ---------- */
SP.setBud=id=>{const s=SE.S;s.bud=s.bud===id?-1:id;SE.mark();SE.saveSoon();X.U.sfx.buy();if(s.bud<0){X.U.say(SE.PETS[id].n+'回家休息了');return}X.U.say(SE.PETS[id].n+'跟你一起出門！牠'+bdOf(id).v);if(P)X.starBurst(P.x,P.y,1.6,'#ff9ad0')};
const nearPet=()=>{if(P.x>SE.BASE_X1||P.y<SE.PEN.y0-30)return null;let b=null,d=62;for(const[x,v]of X.slotV){if(v.kind!=='pet'||!v.pos)continue;const q=Math.hypot(v.pos.x-P.x,v.pos.y-P.y);if(q<d&&SE.petId(x.p)!==SE.S.bud){d=q;b=x}}return b};
let npT=0,np=null;SP.canPick=()=>P.x<SE.BASE_X1&&P.y>SE.PEN.y0-30&&np&&SE.S.tut>=4?'🐾':null;SP.pick=()=>{const x=nearPet();if(x)SP.setBud(SE.petId(x.p))};
const bud=()=>SE.S.bud>=0&&SE.S.index[SE.S.bud]?bdOf(SE.S.bud).e:'';
SP.sleepy=()=>bud()==='💤'?1:0;SP.shield=()=>{if(bud()!=='🫧'||!shOn)return false;shOn=false;X.starBurst(P.x,P.y,2,'#8ae8ff');X.U.sfx.hatch();pops.push({t:0,s:'🫧 擋住了！'});return true};
/* 跟在身後的寵物（自己和隊友共用） */
SP.follow=(o,id,x,y,f,dt,t,vis)=>{if(o.id!==id){if(o.h){X.killVis({holder:o.h,vis:o.v});o.h=o.v=null}o.id=id;if(id>=0&&SE.PETS[id]){o.v=X.I.makePet(id,0,0,{lod:1});o.h=X.wrap(o.v);o.h.scale.setScalar(.72);X.scene.add(o.h);o.x=x-60;o.y=y}}if(!o.h)return;o.h.visible=vis;if(!vis)return;const tx=x-f*66,ty=y+16,d=Math.hypot(tx-o.x,ty-o.y);if(d>600){o.x=tx;o.y=ty}const k=1-Math.exp(-dt*7),ox=o.x;o.x+=(tx-o.x)*k;o.y+=(ty-o.y)*k;const mv=d>8;if(Math.abs(o.x-ox)>.2)o.f=o.x>ox?1:-1;o.h.position.set(o.x*X.K,mv?Math.abs(S(t*13))*.5:0,o.y*X.K);const ry=(o.f||1)>0?.9:-.9;o.h.rotation.y+=(ry-o.h.rotation.y)*Math.min(1,dt*9);o.v.update(dt,t,{moving:mv,face:o.f||1})};
const mine={id:-1};
/* ---------- 3 路上的道具 ---------- */
const IT=['⚡','🧊','💰'],LY=[165,385,610];
function dropItems(e){items=[];const c=SE.chOf(e.b);if(c*SE.CHL<SE.CH0||SE.BIOMES[e.b].boss)return;const base=SE.BIOMES[e.b].x0,cols=[];for(let x=P.x-330;x>SE.BASE_X1+260&&cols.length<2;x-=700){let bx=null,bd=1e9;for(let j=0;j<SE.CHL;j++)for(let i=0;i<5;i++){const q=SE.BIOMES[c*SE.CHL+j].x0+230+i*250,d=Math.abs(q-x);if(d<bd){bd=d;bx=q}}if(!cols.includes(bx))cols.push(bx)}
 cols.forEach(x=>{const k=IT.slice().sort(()=>Math.random()-.5);LY.forEach((y,i)=>items.push({x,y,k:k[i],col:x}))})}
function take(o){items=items.filter(q=>q.col!==o.col);X.U.sfx.coin();X.starBurst(o.x,o.y,1.8,o.k==='🧊'?'#8ae8ff':'#ffd23f');if(o.k==='⚡')dash=Math.max(dash,2);else if(o.k==='🧊')freeze=1.3;else{const v=Math.round(SP.inc()*60);SE.S.coins+=v;SE.S.stats.earned+=v;SE.mark();SP.float(o.x,o.y,3,'+'+SE.fmt(v))}}
SP.spd=()=>Math.max(dash>0?1.32:1,five>0?1.25:1);SP.gk=()=>freeze>0?0:1;
/* ---------- 4 五顆燈 ---------- */
function lamp(n){const s=SE.S;if(s.tut<4)return;s.cmb=(s.cmb||0)+n;lampT=4;lampF=.6;if(s.cmb>=5){s.cmb=0;lampF=2.4;X.NESTS.forEach(q=>{if(SE.inCh(q.bi)&&q.egg&&!q.egg.ev&&!q.egg.want)q.egg=Object.assign({},q.egg,{m:Math.max(1,q.egg.m||0)})});setTimeout(()=>{X.U.banner('🌟 蛋全部變金色了！');X.U.say('五顆燈亮了！這一章的蛋全部變成金色！快去偷！');X.starBurst(P.x,P.y,3,'rb')},1700)}SE.mark()}
/* ---------- 5 指定找寵物 ---------- */
SE.missing=c=>{const o=[];for(let j=0;j<SE.CHL;j++)for(let r=0;r<3;r++){const id=SE.pidOf(c*SE.CHL+j,r);if(!SE.S.index[id])o.push(id)}const w=new Set();SE.OF.forEach((k,i)=>{if(k&&k.set&&!SE.S.of[i])k.set.forEach(p=>w.add(p))});return o.sort((a,b)=>(w.has(b)?1:0)-(w.has(a)?1:0)||a-b)};
const rOf=id=>{const b=SE.biOfPid(id);return[0,1,2].find(r=>SE.pidOf(b,r)===id)};
let want=-1;const hold=()=>SE.S.slots.some(x=>x.k==='egg'&&SE.petId(x.e)===want)||P.carry&&SE.petId(P.carry)===want;
function putWant(){if(want<0)return;if(SE.S.index[want]){want=-1;return}const b=SE.biOfPid(want);if(!SE.inCh(b)||hold())return;const N=X.NESTS.filter(n=>n.bi===b);if(N.some(n=>n.egg&&n.egg.want))return;const n=N[0].taken?N[1]:N[0];if(n.taken||n.egg&&n.egg.boss)return;n.egg={b,r:rOf(want),s:0,m:0,fx:0,want:1}}
/* 飛到那一關，最前面的巢就是那隻寵物的蛋 */
SE.findPet=id=>{const b=SE.biOfPid(id);if(P.carry){X.U.toast('先把蛋帶回家');X.U.say('先把蛋帶回家');return false}if(!SE.chOpen(SE.chOf(b)))return SE.warp(b);want=id;SE.warp(b);setTimeout(()=>{putWant();X.U.say(SE.S.index[id]?'':'第一個巢就是牠的蛋！快去偷！')},1500);return true};
/* 平常的巢：四顆有一顆是還沒收集到的 */
SE.wantRoll=(e,bi)=>{if(!e||e.boss||e.ev||e.m===2||SE.S.tut<4||Math.random()>.25)return e;const m=[0,1,2].filter(r=>!SE.S.index[SE.pidOf(bi,r)]);if(!m.length||m.length===3)return e;return Object.assign({},e,{r:m[Math.random()*m.length|0],q:1})};
/* ---------- 7 星星寶箱（第 8 章起，每章 6／12／18 顆星） ---------- */
SE.CHEST=[6,12,18];
SE.openChest=(c,i)=>{const s=SE.S,k=c+'_'+i,n=SE.chStars(c);if(s.sbx[k]){X.U.say('這個寶箱開過了');return false}if(n<SE.CHEST[i]){X.U.say('再拿 '+(SE.CHEST[i]-n)+' 顆星星，就能打開！');return false}
 if(i!==1&&s.slots.length>=SE.cap()){X.U.toast('🥚❌ 孵化器滿了，先賣一些寵物');X.U.say('孵化器滿了，先賣掉一些寵物');return false}
 s.sbx=Object.assign({},s.sbx,{[k]:1});const fx=()=>{const a=SE.fxPool(3).filter(q=>!s.fxs[q]);return a.length?a[Math.random()*a.length|0]:SE.rollFx()};X.U.sfx.hatch();
 if(i===1){const id=SE.rollTm(Math.min(95,c*SE.CHL),null,true);if(id)setTimeout(()=>SE.tmUI.reveal(id),500)}
 else{s.slots.push({k:'egg',e:{b:c*SE.CHL+(i===2?5:2),r:i===2?2:1,s:i===2?2:1,m:i===2?2:1,fx:fx()},t:3});X.U.say(i===2?'哇！巨大彩虹傳說蛋，在孵化器裡了！':'哇！會發光的特效蛋，在孵化器裡了！')}
 SE.mark();SE.saveSoon();X.U.banner('🎁 星星寶箱！');return true};
/* ---------- 一般的重複寵物不跳大視窗，合成一行小字 ---------- */
let qN=0,qT=0,qWait=0;SP.quiet=x=>{const p=x&&x.p;if(!p||SE.S.tut<4||!SE.S.index[SE.petId(p)]||p.fx||p.m===2||p.r===2||p.ev||p.s===2&&p.r)return false;if(qWait>0)return false;qWait=.12;qN++;qT=1.1;return true};
/* ---------- 每幀 ---------- */
SP.btn=l=>{if(l===B)return;B=l;const a=$('act');if(!a)return;if(a.dataset.im==null)a.dataset.im=a.classList.contains('img')?1:0;if(l){if(a.classList.contains('img')){a.dataset.im=1;a.classList.remove('img')}a.classList.add('dev');a.textContent=l}else{a.classList.remove('dev');a.textContent='偷！';if(a.dataset.im==='1')a.classList.add('img')}};
let wT=0;
SP.update=dt=>{T+=dt;dash=Math.max(0,dash-dt);freeze=Math.max(0,freeze-dt);five=Math.max(0,five-dt);fiveCd=Math.max(0,fiveCd-dt);lampT=Math.max(0,lampT-dt);lampF=Math.max(0,lampF-dt);tmGood=Math.max(0,tmGood-dt);qWait=Math.max(0,qWait-dt);if(qT>0){qT-=dt;if(qT<=0&&qN){X.U.toast('🐣 +'+qN+' 隻寵物');qN=0}}
 const on=SE.onTM&&SE.onTM();if(on){tmPh+=dt;if(!SP._t&&tmPh>2.2){SP._t=1;X.U.say('圈圈變小的時候按按鈕，跑得更快！')}}else if(tmPh){tmPh=0;tmX=1;tmHit=-1}
 if((npT-=dt)<0){npT=.2;np=P.x<SE.BASE_X1?nearPet():null}if((wT-=dt)<0){wT=1;putWant()}
 if(P.carry)for(const o of items)if(Math.hypot(o.x-P.x,o.y-P.y)<60&&!(P.h>1.5)){take(o);break}
 if(five<=0&&fiveCd<=0&&SE.coop&&SE.coop.near){const m=SE.coop.near(120);if(m){five=4;fiveCd=20;X.starBurst((m.x+P.x)/2,(m.y+P.y)/2,2.4,'rb');X.U.sfx.buy();X.U.banner('🙌 擊掌！');X.U.say('擊掌！一起加速！')}}};
SP.draw3=(dt,t)=>{SP.follow(mine,SE.S.bud>=0&&SE.S.index[SE.S.bud]?SE.S.bud:-1,P.x,P.y,P.face,dt,t,P.knock<=0&&!(SE.onTM&&SE.onTM()))};
const em=(g,e,x,y,s)=>{g.font=s+'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(e,x,y)},disc=(g,x,y,r,f)=>{g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=f;g.fill();g.lineWidth=4;g.strokeStyle='#4a2a12';g.stroke()};
const SIL={};const sil=id=>SIL[id]||(SIL[id]=SE.items.thumb('pet',{id,s:0,m:0,sil:true},96));
SP.draw=(g,t)=>{const s=SE.S;
 if(SE.onTM&&SE.onTM()){/* 圈圈縮到按鈕邊就按（畫在按鈕外圍，小孩眼睛不用兩邊看） */
  if(!SP.ab||T-SP.abT>1){const r=$('act').getBoundingClientRect();SP.ab=[r.left+r.width/2,r.top+r.height/2,r.width/2];SP.abT=T}const[ax,ay,ar]=SP.ab,u=(tmPh/beatT)%1,r=ar+8+58*(1-u);g.globalAlpha=.3+.7*u;g.beginPath();g.arc(ax,ay,r,0,7);g.lineWidth=11;g.strokeStyle='#4a2a12';g.stroke();g.lineWidth=6;g.strokeStyle=tmGood>0?'#7aff9a':'#ffe14a';g.stroke();g.globalAlpha=1;const y=ay-ar-34,k=tmGood>0?1.25:1;disc(g,ax,y,24*k,tmX>=5?'#ffb0e0':tmGood>0?'#7aff9a':'#fff6d6');X.txt(g,'×'+tmX,ax,y+1,(tmX%1?17:23)*k,'#ffe14a',5)}
 if(items.length&&P.carry)items.forEach((o,i)=>{const q=X.toScreen(o.x,o.y,2+.3*S(t*4+i));if(q.z>1||q.x<-40)return;disc(g,q.x,q.y,24,o.k==='🧊'?'#c8f4ff':o.k==='⚡'?'#fff2a0':'#ffe0b0');em(g,o.k,q.x,q.y+1,28)});
 if(mine.h&&mine.h.visible&&s.bud>=0){const q=X.toScreen(mine.x,mine.y,3.1),e=bud();if(q.z<1){g.globalAlpha=e==='🫧'&&!shOn?.35:1;disc(g,q.x,q.y,13,'#ffffff');em(g,e,q.x,q.y+1,15);g.globalAlpha=1}}
 if(np&&!P.carry&&P.x<SE.BASE_X1){const v=X.slotV.get(np);if(v&&v.pos){const q=X.toScreen(v.pos.x,v.pos.y,3);em(g,'🐾',q.x,q.y+S(t*7)*4,26)}}
 if(!P.carry)for(const n of X.NESTS){if(!n.egg||!SE.inCh(n.bi)||Math.abs(n.x-P.x)>1100||!(n.egg.q||n.egg.want))continue;const id=SE.petId(n.egg);if(s.index[id])continue;const q=X.toScreen(n.x,n.y,4.6);if(q.z>1)continue;const y=q.y+S(t*4+n.x)*4,w=n.egg.want?34:27;disc(g,q.x,y,w,n.egg.want?'#ffe14a':'#ffffff');g.drawImage(sil(id),q.x-w*.8,y-w*.8,w*1.6,w*1.6);X.txt(g,'?',q.x,y,w*.8,'#ffffff',5)}
 if((lampT>0||P.carry)&&s.tut>=4){const q=X.toScreen(P.x,P.y,P.carry?8.6:6.2);for(let i=0;i<5;i++){const on=lampF>1?true:i<(s.cmb||0),r=on?9+(lampF>0?3*S(t*20):0):7;disc(g,q.x+(i-2)*24,q.y-(P.carry?16:0),r,on?(lampF>1?['#ff6a8a','#ffd23f','#6aff9a','#6ac8ff','#c88aff'][(i+(t*8|0))%5]:'#ffe14a'):'rgba(80,60,50,.55)')}}
 pops=pops.filter(o=>(o.t+=1/60)<1.2);pops.forEach(o=>{const q=X.toScreen(P.x,P.y,7+o.t*2);X.txt(g,o.s,q.x,q.y,22,'#bff4ff',6)})};
SP.init=c=>{X=c;P=c.PL;SE.on('grab',d=>{shOn=true;if(bud()==='⚡')dash=2;dropItems(d.egg)});SE.on('caught',()=>{items=[];shOn=true});let three=0;SE.on('stars',d=>{three=d.n===3?1:0});
 SE.on('deposit',d=>{items=[];const m=SE.coop&&SE.coop.mateHome?SE.coop.mateHome():0;lamp(1);const b=d&&d.egg?d.egg.b:0;setTimeout(()=>{if(three||m)lamp(three+m);three=0},500)});SE.on('coHome',()=>lamp(1));
 SE.on('bossWin',d=>{if(d.bi===101)SE.S.ny.n+=2;const c=SE.chOf(d.bi),n=X.NESTS[(c*SE.CHL+SE.CHL-1)*5+4];if(!n.taken)n.egg={b:d.bi,r:2,s:1,m:Math.random()<.35?2:1,fx:d.first||Math.random()<.5?SE.rollFx():0,boss:1};if(d.first&&SE.tmUI){const id=SE.rollTm(d.bi,null,true);if(id)setTimeout(()=>SE.tmUI.reveal(id),3200)}});SE.on('role',()=>{want=-1})}
})();
