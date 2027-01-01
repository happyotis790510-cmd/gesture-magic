/* 偷蛋小英雄 3D — coop.js（R14 兩人一起玩：選玩家、看到隊友、引開守衛、送禮物、打招呼）
   連線：room 只傳「現在」的位置與狀態（同一個登入帳號的另一台裝置），斷線就變回單人，不影響遊戲。
   禮物：放在 db 的信箱 data/users/<id>/lists/gifts_<玩家>，對方不在線也收得到；收過的編號記在 S.gf，不會重複領。
   巢裡的蛋兩邊各自獨立，不會搶同一顆；守衛則是共用的：隊友被追時，我這邊的同一隻守衛也會去追他。 */
(()=>{const SE=window.SE,$=id=>document.getElementById(id);let X=null,room=null,joining=false,joinT=0,mates=new Map(),sendT=0,lastSig='',beat=0,beatT=0,emo=null,unG=null,inbox=new Map(),got=null,sending=false,sameWarn=0,curOn=null,tk=null,tkSig='';
/* W＝網頁版（不用登入、房間密碼、最多 4 人）；Claude 版固定兩人、同帳號 */
const W=!!SE.WEB,MAXM=W?3:2;
const EM=['👋','❤️','😆','👍','🏃'],EMT=['哈囉！','我愛你！','哈哈哈！','你好棒！','快跑！'],nm=r=>SE.ROLES[r].n,mn=m=>W?m&&m.nk||'隊友':nm(m.role),tn=()=>{if(!W)return nm(SE.mate());const m=live();return m?mn(m):'隊友'},cleanN=v=>String(typeof v==='string'?v:'').replace(/[<>&"'`\\\u0000-\u001f\u200b-\u200f\u2028-\u202e]/g,'').trim().slice(0,8),num=(v,a,b,d)=>typeof v==='number'&&isFinite(v)?Math.max(a,Math.min(b,v)):d,int=(v,a,b,d)=>Math.round(num(v,a,b,d));
/* ---------- 頭像 ---------- */
function face(c,r){const g=c.getContext('2d'),k=c.width/100,P=Object.assign({HAT:'#ff6436',HAT2:'#d9442a',HAIR:'#8a4a22'},SE.ROLES[r].pal||{});g.setTransform(k,0,0,k,0,0);g.clearRect(0,0,100,100);g.lineJoin=g.lineCap='round';g.strokeStyle='#4a2a12';g.lineWidth=5;
 const el=(x,y,a,b,f,s)=>{g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fillStyle=f;g.fill();if(s)g.stroke()};
 el(15,60,9,10,'#ffdcbf',1);el(85,60,9,10,'#ffdcbf',1);el(50,58,35,32,'#ffdcbf',1);g.fillStyle=P.HAIR;g.beginPath();g.ellipse(50,44,34,17,0,Math.PI,0);g.fill();
 g.beginPath();g.moveTo(13,44);g.bezierCurveTo(12,2,88,2,87,44);g.closePath();g.fillStyle=P.HAT;g.fill();g.stroke();g.beginPath();g.ellipse(50,45,41,8,0,0,7);g.fillStyle=P.HAT2;g.fill();g.stroke();
 el(50,24,10,12,'#fff6dc',1);el(36,62,5.5,7.5,'#3a2417');el(64,62,5.5,7.5,'#3a2417');el(38,59,2,2.6,'#fff');el(66,59,2,2.6,'#fff');el(26,73,6,4,'#ffab9a');el(74,73,6,4,'#ffab9a');
 g.lineWidth=4;g.beginPath();g.arc(50,71,9,.25,Math.PI-.25);g.stroke();
 if(r==='dad'&&!W){g.lineWidth=3.5;g.beginPath();g.arc(36,62,11,0,7);g.moveTo(75,62);g.arc(64,62,11,0,7);g.moveTo(47,62);g.lineTo(53,62);g.stroke()}}
/* ---------- 選玩家 ---------- */
function ask(){const w=$('who');w.classList.add('show');w.querySelectorAll('button').forEach(b=>{b.classList.toggle('last',b.dataset.r===SE.role);
 b.onclick=async()=>{if(w.classList.contains('busy'))return;try{X.U.unlockAudio()}catch(e){}w.classList.add('busy');try{await SE.pickRole(b.dataset.r)}finally{w.classList.remove('busy')}w.classList.remove('show');X.U.say(nm(SE.role)+'，出發！');if(W)SE.web.afterPick()}})}
function onRole(){if(W){tk=null;tkSig='';face($('coFace'),'grn')}else{const m=SE.mate();face($('coFace'),m);$('coName').textContent=nm(m)}$('coHud').classList.add('show');$('coBuddy').classList.remove('on');curOn=null;lastSig='';clearMates();inbox.clear();got=null;if(unG){unG();unG=null}pub(true);connect()}
/* ---------- 連線 ---------- */
function bind(r){
   room=r;const dead=()=>{room=null;clearMates()};r.onPeers(c=>peers(c.peers),dead);
   /* R19 低延遲：位置改走即時訊息（實測單程約 0.2 秒、每筆都到）；presence 只留給剛加入的人和備援，一秒一次 */
   if(r.on&&r.emit){const mine=m=>!m.sameTab&&m.kind!=='agent'&&m.data&&typeof m.data==='object';
    r.on('m',m=>{if(mine(m)&&room===r)heard(m.peer,m.data)},()=>{});
    r.on('p',m=>{if(mine(m)&&isFinite(m.data.t))shoot('o',{to:m.peer,t:m.data.t})},()=>{});
    r.on('o',m=>{if(!mine(m)||!isFinite(m.data.t))return;const me=r.peers&&r.peers().find(p=>p.sameTab);if(me&&me.peer!==m.data.to)return;const v=(performance.now()-m.data.t)/2000;if(v>=0&&v<10){lat=lat==null?v:lat+(v-lat)*(v<lat?.5:.25);const q=mates.get(m.peer);if(q)q.lat=q.lat==null?v:q.lat+(v-q.lat)*(v<q.lat?.5:.25)}},()=>{})}
   if(W){r.on('g',m=>gotGift(m.peer,m.data));r.on('ga',m=>{if(m.data&&typeof m.data.id==='string'&&acks[m.data.id])acks[m.data.id]()});r.on('cf',m=>SE.web.gotCfg(m.data));r.onState(()=>SE.web.sync());SE.web.joined(r)}
   lastSig='';pub(true)}
function leave(){if(room&&room.leave)room.leave();room=null;clearMates();tk=null}
async function connect(){if(W){if(!SE.roleOK)return;if(!unG){loadBox();unG=()=>{}}if(!room&&SE.web.code)bind(window.EGGNET.join(SE.web.code));return}
 if(joining||!SE.roleOK||!window.claude||!window.claude.use)return;joining=true;
 try{if(!SE.uid||!SE.db){const u=await window.claude.use('user'),d=await window.claude.use('db');if(u&&d){SE.uid=SE.uid||await u.id();SE.db=SE.db||d}}
  if(!SE.uid)return;
  if(!unG)mailbox();
  if(!room){const R=await window.claude.use('room');if(R){const name=('fam-'+String(SE.uid).toLowerCase().replace(/[^a-z0-9_.-]/g,'')).slice(0,47);let r;try{r=await R.join(name)}catch(e){if(e&&e.code==='not_permitted')r=R;else throw e}
   bind(r)}}
 }catch(e){console.info('[coop] 連線稍後再試',e&&e.code||e)}finally{joining=false}}
const lat0=()=>lat;let lat=null,vx=0,vy=0,lx=null,ly=0,sX=0,sY=0,rep=0,presT=0,pingT=0;const shoot=(k,d)=>{if(room&&room.emit)try{const p=room.emit(k,d);if(p&&p.catch)p.catch(()=>{})}catch(e){}};
function pub(force){if(!room||!SE.roleOK)return;const P=X.PL,s=SE.S,c=P.carry,g=X.GUARDS.filter(G=>G.st==='chase'||G.st==='wake').slice(0,3).map(G=>[G.bi,Math.round(G.x),Math.round(G.y)]);
 const o={v:1,ch:SE.chap,r:SE.role,x:Math.round(P.x),y:Math.round(P.y),f:P.face,m:P.knock>0?0:+(P.mv||0).toFixed(1),k:P.knock>0?1:0,tm:X.onTM()?(X.tmRun()?2:1):0,o:s.ofe||0,c:c?{b:c.b,r:c.r,s:c.s||0,m:c.m||0,ev:c.ev||0,pid:c.pid==null?null:c.pid}:null,t:s.trail||0,bd:s.bud>=0&&s.index[s.bud]?s.bud:-1,dn:s.stats.eggs,h:SE.XMAS&&SE.XMAS.on()&&s.xm&&s.xm.hat?1:0,g,e:emo,sp:Math.round(s.sp),hb:beat};if(W)o.nk=nm(SE.role);
 const sig=JSON.stringify(o),same=sig===lastSig;if(!force&&same&&rep<=0&&presT>0)return;rep=same?rep-1:2;lastSig=sig;   // 停下來後多送兩次，掉一筆也不會停錯位置
 o.q=Date.now();o.vx=sX=Math.round(vx);o.vy=sY=Math.round(vy);if(room.emit){shoot('m',o);if(!force&&presT>0)return}presT=1;try{const p=room.presence(o);if(p&&p.catch)p.catch(()=>{})}catch(e){}}
function peers(list){const seen=new Set();for(const p of list){if(p.sameTab||p.kind==='agent')continue;seen.add(p.peer);heard(p.peer,p.presence);const m=mates.get(p.peer);if(m){m.sn=1;if(W)m.at=performance.now()}}
 for(const [k,m] of mates)if(!seen.has(k)&&(m.sn||performance.now()-m.at>3000)){kill(m);mates.delete(k)}}
/* 收到對方的狀態（即時訊息或 presence，誰新用誰） */
function heard(peer,d){let same=false;do{if(!d||d.v!==1||!SE.ROLES[d.r])break;if(!W&&d.r===SE.role){same=true;break}
  let m=mates.get(peer);if(m&&m.d&&d.q&&m.d.q&&d.q<=m.d.q)break;if(!m){if(mates.size>=MAXM)break;m={role:d.r,nk:cleanN(d.nk),peer,x:num(d.x,0,1e6,300),y:num(d.y,0,2000,390),mv:0};mates.set(peer,m);const hk=W?mn(m):'',hi=connect._hi=connect._hi||{};if(performance.now()-(hi[hk]||-1e9)>60000){hi[hk]=performance.now();X.U.banner(mn(m)+'來了！');X.U.say(mn(m)+'來了！')}if(W)SE.web.sync()}
  if(m.role!==d.r){kill(m);m.role=d.r}if(W)m.nk=cleanN(d.nk);m.d=d;m.at=performance.now();
  const e=d.e&&typeof d.e==='object'&&isFinite(d.e.t)?d.e:null,et=e?e.t:0;if(et!==m.et){const first=m.et===undefined;m.et=et;if(e&&(!first||Math.abs(Date.now()-et)<8000)){m.el=Date.now();m.ek=int(e.k,0,EM.length-1,0);card(m.role,m.ek,mn(m))}}}while(0);
 if(same&&performance.now()-sameWarn>120000){sameWarn=performance.now()||1;X.U.toast('另一台也選了「'+nm(SE.role)+'」，請其中一台按齒輪「換人玩」',6000)}}
const isL=m=>!!(m&&m.d&&performance.now()-m.at<16000),lives=()=>[...mates.values()].filter(isL);
/* 目前對到的隊友（頭像、送禮、飛過去的對象）；網頁版可以有三位，按頭像會輪流 */
const live=()=>{const t=mates.get(tk);if(isL(t))return t;for(const m of mates.values())if(isL(m))return m;return null};
/* ---------- 隊友的 3D 人物 ---------- */
function build(m){const R=SE.ROLES[m.role],v=X.A.makePlayer(R.pal,m.of||0);v.group.scale.setScalar(R.sc);m.vis=v;m.holder=X.wrap(v);X.scene.add(m.holder);m.tr=-1;m.fx=null;m.hat=null;m.ck=''}
function kill(m){if(m.egg){X.killVis(m.egg);m.egg=null}if(m.fx){try{m.fx.dispose()}catch(e){}m.fx=null}if(m.holder)X.scene.remove(m.holder);if(m.vis&&m.vis.dispose)try{m.vis.dispose()}catch(e){}m.vis=m.holder=null}
function clearMates(){for(const m of mates.values())kill(m);mates.clear()}
const v1=new THREE.Vector3(),v2=new THREE.Vector3();
function update(dt,t){if(!X)return;
 if(SE.roleOK){beatT+=dt;if(beatT>4){beatT=0;beat=(beat+1)%1000}const P=X.PL;if(lx!=null&&dt>0){const a=(P.x-lx)/dt,b=(P.y-ly)/dt,jump=Math.hypot(P.x-lx,P.y-ly)>300;vx=jump||X.onTM()?0:a;vy=jump||X.onTM()?0:b}lx=P.x;ly=P.y;
  sendT-=dt;presT-=dt;pingT-=dt;if(sendT<=0||sendT<.02&&Math.hypot(vx-sX,vy-sY)>180){sendT=.055;pub()}   // 每秒約 18 次；起跑、轉彎、停下來馬上送
  if(pingT<=0&&mates.size){pingT=2;shoot('p',{t:performance.now()})}joinT-=dt;if(joinT<=0){joinT=8;if(!room||!unG)connect()}}
 const lm=live(),on=!!lm;if(W){const sg=on?lm.role+mn(lm):'';if(sg!==tkSig){tkSig=sg;face($('coFace'),on?lm.role:'grn');$('coName').textContent=on?mn(lm):'隊友'}}const lat=W&&lm?lm.lat:lat0(),lt=on&&lat!=null?lat.toFixed(W?2:1)+'秒':'';if(lt!==$('coLat').textContent){$('coLat').textContent=lt;$('coLat').dataset.s=lat<.45?0:lat<1?1:2}if(on!==curOn){curOn=on;$('coBuddy').classList.toggle('on',on)}
 if(!got&&inbox.size&&!X.isModal()&&!X.PL.carry&&SE.roleOK&&(W||SE.cloudReady()))showGift();
 for(const m of mates.values()){const d=m.d,ok=d&&performance.now()-m.at<16000;if(!ok){if(m.holder)m.holder.visible=false;if(m.bf&&m.bf.h)m.bf.h.visible=false;m.vis&&m.fx&&m.fx.dispose&&(m.fx.dispose(),m.fx=null,m.tr=-1);continue}
  /* 預測：用對方的速度推算「現在」跑到哪，補掉網路的延遲；最多推 0.5 秒，停下來就不推 */
  const la=m.lat==null?lat:m.lat,pre=Math.min(.5,(la==null?.2:la)+Math.min(.25,(performance.now()-m.at)/1000))*.85,B=SE.BOUNDS,qx=num(d.vx,-2500,2500,0)*pre,qy=num(d.vy,-2500,2500,0)*pre,cl=(v,q,a,b)=>q?Math.max(Math.min(a,v),Math.min(Math.max(b,v),v+q)):v;
  const rx=num(d.x,0,1e6,m.x),ry=num(d.y,0,2000,m.y),tx=cl(rx,qx,B.x0,B.x1),ty=cl(ry,qy,B.y0,B.y1),dx=tx-m.x,dy=ty-m.y,D=Math.hypot(dx,dy),ox=m.x;
  if(D>700){m.x=tx;m.y=ty}else{const k=1-Math.exp(-dt*16);m.x+=dx*k;m.y+=dy*k}
  const near=Math.abs(m.x-X.PL.x)<1500&&(d.ch===SE.chap||m.x<780&&X.PL.x<780);const of=int(d.o,0,SE.OFN,0);if(m.vis&&of!==(m.of||0)){if(m.fx){try{m.fx.dispose()}catch(e){}m.fx=null}X.scene.remove(m.holder);if(SE.ofUI)SE.ofUI.free(m.vis);m.vis=m.holder=null}m.of=of;if(!m.vis){if(!near)continue;build(m)}
  m.holder.visible=near;const tr=near?int(d.t,0,SE.FXN,0):-1;if(tr!==m.tr){m.tr=tr;if(m.fx){try{m.fx.dispose()}catch(e){}m.fx=null}if(tr>=0&&SE.fx)try{m.fx=SE.fx.attach(m.holder,tr,{mode:'trail'})}catch(e){}}
  if(m.bf&&m.bf.h&&!near)m.bf.h.visible=false;const dn=int(d.dn,0,1e9,-1);if(dn>=0){if(m.dn!=null&&dn>m.dn&&dn-m.dn<4){m.dnT=performance.now();if(performance.now()-homeT<10000){homeT=-1e9;SE.emit('coHome')}}m.dn=dn}
  if(!near)continue;m.holder.position.set(m.x*X.K,0,m.y*X.K);const mv=Math.max(num(d.m,0,1,0),D>14?1:0),tm=int(d.tm,0,2,0),f=d.f<0?-1:1;
  if(SE.play){m.bf=m.bf||{id:-1};SE.play.follow(m.bf,int(d.bd,-1,SE.PETS.length-1,-1),m.x,m.y,f,dt,t+2,!tm&&!d.k)}
  const hat=!!d.h;if(hat!==m.hat){m.hat=hat;if(m.vis.setHat)m.vis.setHat(hat)}
  const c=d.c&&typeof d.c==='object'?d.c:null,ck=c?JSON.stringify(c):'';
  m.vis.update(dt,t+3,{moving:tm?1:mv,running:tm===2,onTM:!!tm,carrying:c,knock:d.k?.4:0,face:f,chased:!!(d.g&&d.g.length)});
  if(m.fx)m.fx.update(dt,t,tm?{speed:tm===2?13:5.5,dirX:1,dirZ:0,belt:tm===2?13:5.5,face:1,cam:X.camera}:{face:f,cam:X.camera});
  if(ck!==m.ck){m.ck=ck;if(m.egg){X.killVis(m.egg);m.egg=null}if(c){const e=cleanP(c);if(e){const vis=X.I.makeEgg(e),holder=X.wrap(vis);X.scene.add(holder);m.egg={vis,holder}}}}
  if(m.egg){const an=m.vis.eggAnchor||m.holder;m.holder.updateMatrixWorld(true);an.getWorldPosition(v1);an.getWorldScale(v2);const w=v2.y||1;m.egg.holder.position.set(v1.x,v1.y+.3*w,v1.z-.5*w);m.egg.holder.scale.setScalar(.75*w);m.egg.vis.update(dt,t,{carried:true})}}}
/* 隊友正被哪隻守衛追：回傳那隻守衛的位置 */
function guard(bi){for(const m of mates.values()){if(!m.d||m.d.ch!==SE.chap||performance.now()-m.at>3000||!Array.isArray(m.d.g))continue;for(const g of m.d.g)if(Array.isArray(g)&&g[0]===bi)return{x:num(g[1],0,1e6,0),y:num(g[2],0,2000,390)}}return null}
/* ---------- 畫面上的名字、表情、找隊友箭頭 ---------- */
function bubble(g,x,y,e,t){const a=(Date.now()-e.t)/2600;if(!(a>=0&&a<1))return;const k=a<.12?a/.12*1.15:a<.2?1.15-(a-.12)/.08*.15:1;g.save();g.globalAlpha=a>.85?(1-a)/.15:1;g.translate(x,y-Math.sin(t*5)*2);g.scale(k,k);g.beginPath();g.arc(0,0,27,0,7);g.moveTo(-8,24);g.lineTo(0,38);g.lineTo(9,23);g.fillStyle='#fff';g.strokeStyle='#4a2a12';g.lineWidth=4;g.stroke();g.fill();g.font='32px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#4a2a12';g.fillText(EM[e.k]||'👋',0,2);g.restore()}
/* 泡泡會被上面的按鈕蓋到時，改放在人物右邊 */
const side=(g,x,y,up,e,t)=>{const top=X.size()[1]<X.size()[0]?172:290;y-up<top?bubble(g,x+62,Math.max(top,y+26),e,t):bubble(g,x,y-up,e,t)};
/* 打招呼大卡片：在畫面下方，對方在哪一章都看得到，開著商店也看得到 */
let cT=0;function card(role,k,name){const mine=name==null;name=mine?nm(role):name;const c=$('emoCard');face($('emoFace'),role);$('emoE').textContent=EM[k];$('emoN').textContent=name+'：'+EMT[k];c.classList.toggle('me',mine);c.classList.remove('show');void c.offsetWidth;c.classList.add('show');clearTimeout(cT);cT=setTimeout(()=>c.classList.remove('show'),3200);
 X.U.say(mine?EMT[k]:name+'說，'+EMT[k]);if(!mine)try{X.U.sfx.buy()}catch(e){}}
function draw(g,t){if(!X)return;if(emo){const q=X.toScreen(X.PL.x,X.PL.y,4.2);side(g,q.x,q.y,20,emo,t)}
 const [CW,CH]=X.size();let far=0,ar=0;for(const m of mates.values()){if(!m.d||performance.now()-m.at>16000)continue;if(m.d.ch!==SE.chap&&!(m.x<780&&X.PL.x<780)){if(Number.isInteger(m.d.ch))X.txt(g,mn(m)+' 在 '+(m.d.ch<SE.NCH?SE.chName(m.d.ch).split('　')[0]:'別的地方'),CW/2,CH-16-20*far++,16,'#ffffff',5);continue}const q=X.toScreen(m.x,m.y,4),x=q.x,y=q.y,z=q.z;
  if(z<1&&x>10&&x<CW-10&&y>50&&y<CH-10){X.txt(g,mn(m),x,y,18,W?SE.ROLES[m.role].col:m.role==='dad'?'#9fd0ff':'#ffe08a',5);if(m.el)side(g,x,y,42,{k:m.ek,t:m.el},t)}
  else{const s=m.x>X.PL.x?1:-1,cx=s>0?CW-84:84,cy=CH*.56-46*ar++;g.save();g.translate(cx,cy);g.scale(s,1);g.beginPath();g.moveTo(26+Math.sin(t*5)*4,0);g.lineTo(4,-14);g.lineTo(4,14);g.closePath();g.fillStyle='#62d26f';g.strokeStyle='#4a2a12';g.lineWidth=4;g.lineJoin='round';g.fill();g.stroke();g.restore();X.txt(g,mn(m),cx-s*22,cy,17,'#ffffff',5)}}}
/* ---------- 按隊友頭像：飛到他身邊 ---------- */
let homeT=-1e9;/* R34：擊掌與「兩人都帶蛋回家」 */
const near=r=>{const P=X&&X.PL;if(!P)return null;for(const m of mates.values())if(m.holder&&m.holder.visible&&performance.now()-m.at<5000&&Math.hypot(m.x-P.x,m.y-P.y)<r)return m;return null},mateHome=()=>{for(const m of mates.values())if(m.dnT&&performance.now()-m.dnT<10000){m.dnT=0;return 1}homeT=performance.now();return 0};
function fly(){const m=live(),n=tn();if(!m){if(W){SE.web.open();return}X.U.toast(n+'還沒上線。請他也打開遊戲，選「'+n+'」',3500);X.U.say(n+'還沒上線');return}
 if(X.isModal()||X.PL.knock>0)return;if(X.PL.carry){X.U.toast('先把蛋帶回家，才能飛過去');X.U.say('先把蛋帶回家');return}
 if(Number.isInteger(m.d.ch)&&m.d.ch!==SE.chap&&m.x>=780){SE.ch.go(m.d.ch,()=>{X.PL.x=Math.max(SE.BASE_X1+40,m.x-70);X.PL.y=m.y});return}
 const P=X.PL,B=SE.BOUNDS;X.starBurst(P.x,P.y,1.4,'rb');P.x=Math.max(B.x0,Math.min(B.x1,m.x-70));P.y=Math.max(B.y0,Math.min(B.y1,m.y+10));X.starBurst(P.x,P.y,1.4,'rb');X.U.say('飛到'+n+'身邊！');X.updPw();if(W){const L=lives();tk=L[(L.indexOf(m)+1)%L.length].peer}}
/* ---------- 禮物 ---------- */
const box=r=>'data/users/'+SE.uid+'/lists/gifts_'+r;
/* 檢查蛋／寵物資料是不是合理的，免得壞資料把遊戲弄壞 */
function cleanP(p){if(!p||typeof p!=='object')return null;const o={b:int(p.b,0,SE.NB-1,-1),r:int(p.r,0,2,0),s:int(p.s,0,2,0),m:int(p.m,0,2,0),fx:int(p.fx,0,SE.FXN,0)};if(o.b<0)return null;if(p.pid!=null){o.pid=int(p.pid,0,SE.PETS.length-1,-1);if(o.pid<0)return null}if(p.ev)o.ev=1;return SE.PETS[SE.petId(o)]?o:null}
function mailbox(){const role=SE.role;unG=SE.db.collection(box(role)).onSnapshot(sn=>{if(role!==SE.role)return;inbox.clear();const done=SE.S.gf||[];sn.docs.forEach(d=>{const v=d.data();if(!v||v.v!==1)return;if(done.includes(d.id)){if(!(sn.metadata&&sn.metadata.fromCache)&&got!==d.id)del(role,d.id);return}inbox.set(d.id,v)})},()=>{unG=null})}
const del=(r,id)=>{try{const p=SE.db.doc(box(r)+'/'+id).delete();if(p&&p.catch)p.catch(()=>{})}catch(e){}};
/* 網頁版的禮物：直接傳給房間裡那位，對方收到會回條，收到回條才扣自己的 */
const acks={},LS=()=>'se_inbox_'+SE.role,keep=()=>{if(W)try{localStorage.setItem(LS(),JSON.stringify([...inbox]))}catch(e){}};
function loadBox(){inbox.clear();try{for(const [k,v] of JSON.parse(localStorage.getItem(LS())||'[]'))inbox.set(k,v)}catch(e){}}
function gotGift(peer,d){if(!SE.roleOK||!mates.has(peer)||!d||typeof d.id!=='string'||d.id.length>30||!d.g||!['coins','egg','pet'].includes(d.g.k))return;
 if(!inbox.has(d.id)&&!(SE.S.gf||[]).includes(d.id)){if(inbox.size>=20)return;const p=d.g.k==='coins'?null:cleanP(d.g.p);if(d.g.k!=='coins'&&!p)return;inbox.set(d.id,{v:1,from:'',fn:cleanN(d.fn)||'隊友',k:d.g.k,p,n:num(d.g.n,0,1e40,0),t:num(d.g.t,0,1e6,10)});keep()}
 room.emit('ga',{id:d.id},peer)}
async function sendW(gift){const m=live();if(!m||!room)throw Error('off');const id='g'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);let ok=false;acks[id]=()=>{ok=true};try{for(let i=0;i<24&&!ok;i++){if(i%3===0){if(!room)break;room.emit('g',{id,fn:nm(SE.role),g:gift},m.peer)}await new Promise(r=>setTimeout(r,400))}}finally{delete acks[id]}if(!ok)throw Error('timeout')}
async function send(gift,take){if(sending)return;if(W?!live():!SE.cloudReady()||!SE.db||!SE.uid){if(W){X.U.toast('他剛剛離開了，等他回來再送');return}X.U.toast('還沒連上雲端，等一下再送');return}
 sending=true;$('mGift').style.pointerEvents='none';const to=W?null:SE.mate(),toN=tn(),id='g'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
 try{if(W)await sendW(gift);else await Promise.race([SE.db.doc(box(to)+'/'+id).set(Object.assign({v:1,from:SE.role,ts:Date.now()},gift)),new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),10000))]);
  take();SE.mark();SE.saveSoon();X.U.refreshHUD();X.U.closeModal();X.U.banner('送給'+toN+'了！');X.U.say('送給'+toN+'了！');try{X.U.sfx.buy()}catch(e){}}
 catch(e){X.U.toast('沒送出去，東西還在你這裡，再試一次',4000)}finally{sending=false;$('mGift').style.pointerEvents=''}}
function label(p,egg){const P=SE.PETS[SE.petId(p)];return egg?(p.m===2?'彩虹':SE.RN[p.r])+'蛋':(p.m===2?'彩虹':p.m===1?'金色':'')+P.n}
const pic=(p,egg)=>egg?SE.items.thumb('egg',{b:p.b,r:p.r,s:p.s||0,m:p.m||0,ev:p.ev,pid:p.pid},160):X.U.petThumb(SE.petId(p),p.s,p.m);
function openGift(){if(W&&!live()){X.U.toast('要在同一個房間裡才能送禮物');X.U.say('要在同一個房間裡才能送禮物');SE.web.open();return}
 const s=SE.S,to=tn();if(W)tk=live().peer;$('gfTo').textContent='給'+to;const C=$('gfCoins'),G=$('gfG');C.innerHTML=G.innerHTML='';
 if(W&&lives().length>1){const R=document.createElement('div');R.className='gfwho';for(const m of lives()){const b=document.createElement('button'),c=document.createElement('canvas'),t=document.createElement('b');c.width=c.height=96;face(c,m.role);t.textContent=mn(m);b.append(c,t);b.classList.toggle('on',m.peer===tk);b.onclick=()=>{if(sending)return;tk=m.peer;openGift()};R.appendChild(b)}C.appendChild(R)}
 for(const k of [.1,.3,.5]){const n=Math.floor(s.coins*k);if(n<1)continue;const b=document.createElement('button');b.className='tb buy';b.textContent='🪙 '+SE.fmt(n)+' 金幣';arm(b,b.textContent,()=>{if(SE.S.coins<n)return;send({k:'coins',n},()=>{SE.S.coins=Math.max(0,SE.S.coins-n)})},n+'金幣');C.appendChild(b)}
 s.slots.forEach(x=>{const egg=x.k==='egg',p=egg?x.e:x.p,d=document.createElement('div');d.className='it r'+p.r;const cv=pic(p,egg);if(cv)d.appendChild(cv);const h=document.createElement('div');h.className='nm';h.textContent=label(p,egg);d.appendChild(h);const b=document.createElement('button');b.className='tb buy';
  arm(b,'送給'+to,()=>{if(!SE.S.slots.includes(x)||x.k!==(egg?'egg':'pet')){openGift();return}send(egg?{k:'egg',p:cp(p),t:Math.max(0,Math.round(x.t))}:{k:'pet',p:cp(p)},()=>{const i=SE.S.slots.indexOf(x);if(i>=0){SE.S.slots.splice(i,1);SE.emit('saveReplaced',{offline:0,reason:'sell'})}})},label(p,egg));d.appendChild(b);G.appendChild(d)});
 if(!s.slots.length){const e=document.createElement('div');e.className='empty';e.textContent='還沒有蛋和寵物可以送';G.appendChild(e)}
 X.U.openModal('mGift');X.U.say('要送什麼給'+to+'？')}
const cp=p=>JSON.parse(JSON.stringify(p));
function arm(b,t,go,name){b.textContent=t;let on=0,T=0;b.onclick=()=>{const n=performance.now();if(!on){on=n;b.textContent='再按一次就送出';b.classList.add('armed');X.U.say('要送'+name+'嗎？再按一次');T=setTimeout(()=>{on=0;b.textContent=t;b.classList.remove('armed')},3500);return}if(n-on<450)return;clearTimeout(T);on=0;b.textContent='送出中…';go()}}
function showGift(){const [id,v]=inbox.entries().next().value;const from=v.fn||nm(SE.ROLES[v.from]?v.from:SE.mate()),p=v.k==='coins'?null:cleanP(v.p),n=num(v.n,0,1e40,0);if(v.k!=='coins'&&!p){inbox.delete(id);return}
 if(p&&SE.S.slots.length>=SE.cap()){if(performance.now()-(showGift._f||-1e9)>60000){showGift._f=performance.now();X.U.toast(from+'送你禮物！但孵化器滿了，先空出一格才能收',5000);X.U.say(from+'送你禮物，先空出一格才能收喔')}return}
 got=id;const role=SE.role;$('goT').textContent=from+'送你一個禮物！';const G=$('goPic');G.innerHTML='';if(p){const c=pic(p,v.k==='egg');if(c)G.appendChild(c)}else{const d=document.createElement('div');d.className='big';d.textContent='🪙';G.appendChild(d)}
 const name=p?label(p,v.k==='egg'):SE.fmt(n)+' 金幣';$('goN').textContent=name;X.U.openModal('mGot');X.U.say(from+'送你'+name+'！');try{X.U.sfx.buy()}catch(e){}
 $('goOk').onclick=()=>{if(got!==id)return;const s=SE.S;X.U.closeModal();if(role!==SE.role){got=null;return}
  if(!(s.gf||[]).includes(id)){if(p){if(s.slots.length>=SE.cap()){got=null;return}if(v.k==='egg')s.slots.push({k:'egg',e:p,t:int(v.t,0,1e6,10)});else{s.slots.push({k:'pet',p});s.index[SE.petId(p)]=1;if(p.fx)s.fxs[p.fx]=1}SE.emit('saveReplaced',{offline:0,reason:'sell'})}else s.coins+=n;
   s.gf=(s.gf||[]).concat(id).slice(-80)}
  SE.mark();inbox.delete(id);if(W){SE.saveLocal();keep()}got=null;X.U.refreshHUD();X.U.say('謝謝'+from+'！');SE.saveNow().then(r=>{if(r.cloud&&role===SE.role)del(role,id)})}}   // 進度確定存好才把信箱裡的刪掉
function init(ctx){X=ctx;if(W)SE.web.build(ctx,{face,cleanN});const w=$('who');w.querySelectorAll('button').forEach(b=>face(b.querySelector('canvas'),b.dataset.r));
 $('coBuddy').onclick=fly;$('coGift').onclick=()=>{try{X.U.unlockAudio()}catch(e){}if(!X.isModal())openGift()};
 const E=$('coEmos');EM.forEach((e,k)=>{const b=document.createElement('button');b.textContent=e;b.onclick=()=>{emo={k,t:Date.now()};E.classList.remove('show');pub(true);card(SE.role,k);if(!live())X.U.toast(W?'房間裡還沒有別人':nm(SE.mate())+'還沒上線，等他打開遊戲才看得到',2600)};E.appendChild(b)});
 $('coEmo').onclick=()=>E.classList.toggle('show');addEventListener('pointerdown',e=>{if(!$('coHud').contains(e.target))E.classList.remove('show')},true);
 $('bRole').onclick=()=>{$('menu').classList.remove('show');if(X.PL.carry){X.U.toast('先把手上的蛋帶回家再換人');return}ask()};
 const xh=()=>$('coHud').classList.toggle('nox',!$('xmHud').classList.contains('show')&&!$('nyHud').classList.contains('show'));xh();setInterval(xh,3000);
 SE.on('role',onRole);SE.on('decoy',()=>{const m=W?lives().find(m=>m.d.g&&m.d.g.length&&Math.abs(m.x-X.PL.x)<1800):live(),n=W?mn(m):nm(SE.mate());if(m&&Math.abs(m.x-X.PL.x)<1800){X.U.toast(n+'引開守衛了！快去拿蛋！',3000);X.U.say(n+'引開守衛了！快去拿蛋！')}});
 if(SE.roleOK)onRole();else ask()}
SE.coop={near,mateHome,init,update,draw,guard,leave,connect,send:(k,d)=>shoot(k,d),mates:()=>lives().map(m=>({role:m.role,n:mn(m),lat:m.lat})),_dbg:()=>({lat,net:room&&room._dbg&&room._dbg(),room:!!room,mates:[...mates.values()].map(m=>({r:m.role,nk:m.nk,lat:m.lat,fxv:!!m.fx,x:m.x,vis:!!m.vis,d:m.d})),inbox:inbox.size,unG:!!unG})};
})();
