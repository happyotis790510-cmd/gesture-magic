/* 偷蛋小英雄 3D — game.js（遊戲邏輯與整合：主迴圈、輸入、鏡頭、疊層）
   邏輯照搬 2D V3（test/ref_2d_v3.html）：update / act / caught / deposit / 每秒孵化與收入 / 彩虹蛋 / 教學 tut 0~4 / 跑步機 / 守衛 AI。
   畫面改 3D：呼叫 SE.world / SE.actors / SE.items / SE.ui。任何模組或方法不存在時，用本檔的「替身」（只給測試用）。
   所有存檔一律透過 SE.S 讀取（雲端/存檔碼/重新開始可能整個換掉 SE.S），畫面物件以「物件身分」同步，換檔會自動重建。 */
(function(){
'use strict';
const SE=window.SE,K=SE.K;
const $=id=>document.getElementById(id);
const rnd=SE.rnd,fmt=SE.fmt;
const S=()=>SE.S;

/* =====================================================================
   替身（Stand-ins）：其他模組不存在時才用。方塊/球，只求能測邏輯。
   ===================================================================== */
const lam=c=>new THREE.MeshLambertMaterial({color:c});
const STUB={};
STUB.world={
 _scene:null,_pads:null,_tm:null,_belt:0,_beltMesh:null,_line:null,
 init(scene){this._scene=scene;scene.background=new THREE.Color(SE.BASE.sky);scene.fog=new THREE.Fog(SE.BASE.sky,60,140);
  scene.add(new THREE.HemisphereLight(0xffffff,0x667755,.75));const d=new THREE.DirectionalLight(0xffffff,.6);d.position.set(-10,30,20);scene.add(d);
  const plane=(x0,x1,y0,y1,c,h=0)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry((x1-x0)*K,(y1-y0)*K),lam(c));m.rotation.x=-Math.PI/2;m.position.set((x0+x1)/2*K,h,(y0+y1)/2*K);scene.add(m);return m};
  plane(0,SE.BASE_X1,0,SE.WH,SE.BASE.ground);SE.BIOMES.forEach(b=>{plane(b.x0,b.x1,0,SE.WH,b.ground);plane(b.x0,b.x1,330,440,new THREE.Color(b.ground).offsetHSL(0,0,.08),.01)});
  const I=SE.INCUBATOR,P=SE.PEN,H=SE.HOUSE,T=SE.TMR;plane(I.x0,I.x1,I.y0,I.y1,'#e9d9b8',.02);plane(P.x0,P.x1,P.y0,P.y1,'#b9e98f',.02);
  const box=(x0,x1,y0,y1,h,c)=>{const m=new THREE.Mesh(new THREE.BoxGeometry((x1-x0)*K,h,(y1-y0)*K),lam(c));m.position.set((x0+x1)/2*K,h/2,(y0+y1)/2*K);scene.add(m);return m};
  box(H.x0,H.x1,H.y0,H.y1,4,'#ffe3b0');const roof=new THREE.Mesh(new THREE.ConeGeometry(7,3,4),lam('#ff6b4f'));roof.position.set((H.x0+H.x1)/2*K,5.5,(H.y0+H.y1)/2*K);roof.rotation.y=Math.PI/4;scene.add(roof);
  this._tm=box(T.x0,T.x1,T.y0,T.y1,.6,SE.TM[0].c);this._beltMesh=box(T.x0+12,T.x1-12,T.y0+12,T.y1-12,.65,'#2d3748');
  this._line=new THREE.Group();for(let y=20;y<SE.WH;y+=38){const m=new THREE.Mesh(new THREE.BoxGeometry(.3,1.2,1.1),new THREE.MeshBasicMaterial({color:'#ffffff'}));m.position.set(SE.BASE_X1*K,.6,y*K);this._line.add(m)}scene.add(this._line);
  this._pads=new THREE.Group();scene.add(this._pads)},
 update(dt,t,st){const sky=new THREE.Color(st.bi>=0?SE.BIOMES[st.bi].sky:SE.BASE.sky);this._scene.background.lerp(sky,Math.min(1,dt*2));this._scene.fog.color.copy(this._scene.background);
  this._line.visible=!st.chased||Math.sin(t*20)>0;if(this._beltMesh)this._beltMesh.material.color.setHSL(.6,.2,.2+.1*Math.abs(Math.sin(t*this._belt)))},
 setPads(n,states){const g=this._pads;while(g.children.length){const c=g.children.pop();c.geometry.dispose()}
  for(let i=0;i<n;i++){const p=SE.slotPos(i),m=new THREE.Mesh(new THREE.BoxGeometry(2.8,.25,1.3),lam(states[i]==='egg'?'#ffe9a8':states[i]==='pet'?'#ffd0dc':'#fff6d6'));m.position.set(p.x*K,.12,(p.y+5)*K);g.add(m)}},
 setTreadmill(tier){if(this._tm)this._tm.material.color.set(SE.TM[tier].c==='rainbow'?'#b264ff':SE.TM[tier].c)},
 setBelt(speed){this._belt=speed},
 refreshSigns(){}
};
function stubBody(color,r,eyes){const g=new THREE.Group();const b=new THREE.Mesh(new THREE.SphereGeometry(r,16,12),lam(color));b.position.y=r;g.add(b);
 if(eyes){for(const s of[-1,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(r*.18,8,6),new THREE.MeshBasicMaterial({color:'#1b1b1b'}));e.position.set(r*.75,r*1.25,s*r*.35);g.add(e)}}return{g,b}}
STUB.actors={
 makePlayer(){const {g,b}=stubBody('#ffd23f',1,true);const cap=new THREE.Mesh(new THREE.SphereGeometry(1.02,16,8,0,Math.PI*2,0,Math.PI/2.6),lam('#ff7a2f'));cap.position.y=1.15;g.add(cap);
  const inner=new THREE.Group();inner.add(g);const anchor=new THREE.Object3D();anchor.position.y=2.6;inner.add(anchor);
  return{group:inner,eggAnchor:anchor,update(dt,t,s){g.rotation.y=s.face>0?-.5:Math.PI+.5;const bob=s.moving>.1?Math.abs(Math.sin(t*14))*.25:Math.sin(t*3)*.05;b.position.y=1+bob;b.scale.set(1,1+(s.running?.1:0),1);g.rotation.z=s.knock>0?t*14:0}}},
 makeGuard(bi){const cols=['#ffffff','#f4f8ff','#c8553d','#e8f0ff','#5a2a22','#4b3f9e'];const {g,b}=stubBody(cols[bi],1.6,true);
  const ring=new THREE.Mesh(new THREE.RingGeometry(2.2,2.6,24),new THREE.MeshBasicMaterial({color:'#ff2828',transparent:true,opacity:.7,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.05;g.add(ring);
  const crest=new THREE.Mesh(new THREE.BoxGeometry(.6,.6,.6),lam(['#ff4b4b','#ffd23f','#ffd23f','#c7ccd6','#ffb21f','#ffe08a'][bi]));crest.position.y=3.4;g.add(crest);
  return{group:g,update(dt,t,s){g.rotation.y=s.face>0?-.4:Math.PI+.4;ring.visible=s.state==='chase';ring.material.opacity=.5+.3*Math.sin(t*12);b.scale.setScalar(s.state==='sleep'?1+.03*Math.sin(t*2):1);b.position.y=1.6+(s.state==='wake'?Math.abs(Math.sin(t*10))*.6:s.state==='chase'?Math.abs(Math.sin(t*18))*.3:0);b.material.emissive&&b.material.emissive.set(s.state==='chase'?'#550000':'#000000')}}}
};
const RB=['#ff4f73','#ffb21f','#ffe94f','#62d26f','#45a8ff','#b264ff'];
STUB.items={
 makeNest(){const g=new THREE.Group();const t=new THREE.Mesh(new THREE.TorusGeometry(1.3,.4,8,16),lam('#9b6a3c'));t.rotation.x=-Math.PI/2;t.position.y=.3;g.add(t);return{group:g,update(){}}},
 makeEgg(e){const g=new THREE.Group();const s=[1,1.28,1.56][e.s||0];const mat=lam(e.m===1?'#ffd447':e.m===2?'#ff4f73':SE.RCOL[e.r]);const m=new THREE.Mesh(new THREE.SphereGeometry(.7,16,12),mat);m.scale.set(s,s*1.3,s);m.position.y=.9*s;g.add(m);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.8*s,1.05*s,20),new THREE.MeshBasicMaterial({color:SE.RCOL[e.r],side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.04;g.add(ring);
  return{group:g,update(dt,t){m.position.y=.9*s+Math.sin(t*3)*.06;if(e.m===2)mat.color.setHSL((t*.25)%1,.85,.6)},dispose(){m.geometry.dispose();mat.dispose();ring.geometry.dispose();ring.material.dispose()}}},
 makePet(id,size,mut){const P=SE.PETS[id],k=SE.SZDRAW[size||0];const {g,b}=stubBody(mut===1?'#ffcc33':P.c,.8*k,true);
  for(const s of[-1,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(.25*k,8,6),b.material);e.position.set(0,1.55*k,s*.45*k);g.add(e)}
  return{group:g,update(dt,t,x){b.position.y=.8*k+(x&&x.moving?Math.abs(Math.sin(t*10))*.2:Math.sin(t*3)*.03);if(mut===2)b.material.color.setHSL((t*.25)%1,.85,.62)},dispose(){g.traverse(o=>{if(o.geometry)o.geometry.dispose()});b.material.dispose()}}}
};
let stubModal=false;
STUB.ui={
 init(){},
 refreshHUD(){const s=S();if($('coins'))$('coins').textContent=fmt(s.coins);if($('spd'))$('spd').textContent=fmt(s.sp);if($('bVoice'))$('bVoice').textContent=s.voice?'聲音':'靜音'},
 toast(t){const el=$('toast');if(!el)return;el.textContent=t;el.style.opacity=1;clearTimeout(el._t);el._t=setTimeout(()=>el.style.opacity=0,2200)},
 banner(t){const b=$('banner');if(!b)return;b.textContent=t;b.classList.add('show');clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove('show'),3500)},
 say(t){window.__said=(window.__said||[]).concat(t).slice(-20)},
 sfx:{grab(){},alarm(){},drop(){},caught(){},coin(){},hatch(){},buy(){},tick(){}},
 unlockAudio(){},
 openModal(id){document.querySelectorAll('.modal').forEach(m=>m.classList.remove('show'));$(id)&&$(id).classList.add('show');stubModal=true;if($('act'))$('act').style.display='none'},
 closeModal(){document.querySelectorAll('.modal').forEach(m=>m.classList.remove('show'));stubModal=false;if($('act'))$('act').style.display=''},
 isModal(){return stubModal},
 setAct(on){$('act')&&$('act').classList.toggle('on',!!on)},
 setPw(bi,win){const pw=$('pw');if(!pw)return;if(bi<0){pw.style.display='none';return}pw.style.display='flex';$('pwf').style.background=win?'#62d26f':'#ff4f4f';$('pwt').textContent=win?'跑得贏':'跑不贏'},
 showHatch(i,done){const s=S().slots[i];if(!s||s.k!=='pet'){done&&done();return}const p=s.p,id=SE.petId(p),isNew=!S().index[id];
  if(isNew){S().index[id]=1;S().coins+=SE.incOf(p)*30;SE.mark()}
  this.openModal('hatch');$('hName').textContent=SE.PETS[id].n;$('hInfo').textContent=SE.RN[p.r]+'　每秒賺 '+fmt(SE.incOf(p))+' 金幣'+(isNew?'　新寵物！':'');
  $('hOk').onclick=()=>{this.closeModal();if(S().tut===2){S().tut=3;SE.mark();SE.emit('tut',{step:3});setTimeout(()=>{this.say('寵物會自己賺金幣！現在去跑步機練速度，就能跑贏更厲害的守衛');this.banner('去「跑步機」練速度！')},400)}done&&done()}},
 petThumb(){return document.createElement('canvas')}
};
// index.html 會在 game.start() 之前呼叫 SE.ui.init()，所以 UI 替身要在載入時就掛好
if(!SE.ui)SE.ui=Object.assign({},STUB.ui,{_stub:true,_stubUI:true});
const mod=(real,stub)=>{const o=Object.assign({},stub);if(real)for(const k in real){if(typeof real[k]==='function')o[k]=real[k].bind(real);else o[k]=real[k]}if(real&&real.sfx)o.sfx=Object.assign({},stub.sfx||{},real.sfx);return o};

/* =====================================================================
   遊戲狀態（2D 座標）
   ===================================================================== */
const PL={x:SE.SPAWN.x,y:SE.SPAWN.y,face:1,carry:null,walk:0,mv:0,knock:0,chased:false};
const NESTS=SE.NEST_POS.map((n,i)=>({bi:n.bi,x:n.x,y:n.y,depth:n.depth,egg:null,re:.1+(i%5)*.2,taken:false}));
const GUARDS=SE.GUARD_HOME.map((h,bi)=>({bi,hx:h.x,hy:h.y,x:h.x,y:h.y,st:'sleep',t:0,face:-1}));
let W,A,I,U;                         // 合併後的模組（真的 + 替身補缺）
let renderer,scene,camera,ov,octx;
let CW=1,CH=1,DPR=1;
let tAll=0,lastT=0,started=false;
let parts=[],floats=[],revealQ=[],fx=[],coinsFx=[],pillars=[],hitStop=0,dustT=0,tmTime=0,tmExitHint=false;
let rainbowT=90,popT=0;
let lastTmk=0,lastOf=0,reDress=null,actOn=null,curB=-2,onTM=false,tmRun=false,tmAcc=0,tmSteps=0,tmHint=false,pwT=0;
let lastS=null,lastTm=-1,lastSp=-1,signT=0,padSig='',beltSpd=-1;
const keys={};let joy=null;
const isModal=()=>!!(U&&U.isModal&&U.isModal());
const unlockedB=()=>{let u=0;SE.BIOMES.forEach((b,i)=>{if(S().sp>=b.req)u=i});return u};
const setTut=n=>{S().tut=n;SE.mark();SE.emit('tut',{step:n})};

/* ---------- 3D 物件 ---------- */
let PLV=null,GV=[],NV=[],carryV=null,carryKey=null,trailH=null;
const slotV=new Map();          // slot 物件 → {kind, key, vis, holder, pos:{x,y,tx,ty,f}, moving}
let arrowSpr=null;const ARROW_TEX={};
const wrap=(obj)=>{const h=new THREE.Group();h.add(obj.group);return h};
/* R6：孵化台蛋超過 12 顆時改用 3D 縮圖貼片（每顆 2 個三角面），貼圖依蛋外觀快取共用 */
const eggTex=new Map();
function eggSprite(e){const k=[e.b,e.r,e.s,e.m,e.ev===1?'x':''].join(',');let tex=eggTex.get(k);
 if(!tex){let c=null;try{c=SE.items.thumb('egg',{b:e.b,r:e.r,s:e.s||0,m:e.m||0,ev:e.ev,pid:e.pid},128)}catch(err){}
  tex=c?new THREE.CanvasTexture(c):null;if(tex)eggTex.set(k,tex)}
 const mat=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,alphaTest:.05}),sp=new THREE.Sprite(mat);
 const group=new THREE.Group();sp.scale.set(1.75,1.75,1);sp.position.y=.85;group.add(sp);let ph=Math.random()*6;
 return{group,update(dt,t){sp.position.y=.85+Math.sin(t*2+ph)*.05;sp.material.rotation=Math.sin(t*1.6+ph)*.06},setLod(){},dispose(){mat.dispose()}}}
function killVis(v){if(!v)return;if(v.fxh){try{v.fxh.dispose()}catch(e){}v.fxh=null}if(v.holder&&v.holder.parent)v.holder.parent.remove(v.holder);if(v.vis&&v.vis.dispose)try{v.vis.dispose()}catch(e){}}

function spawnParts(x,y,h,col,n=14,sp=200){for(let i=0;i<n&&parts.length<220;i++){const a=Math.random()*7,v=rnd(sp*.3,sp);parts.push({x,y,h,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6,vh:rnd(3,8)*sp/200,life:rnd(.5,1),col,r:rnd(3,7)})}}
function floatText(x,y,h,t,col='#ffd23f'){if(floats.length<20)floats.push({x,y,h,t,col,life:1.2})}

/* ---------- 動作 ---------- */
function nearNest(){let best=null,bd=75;for(const n of NESTS){if(!n.egg||!SE.inCh(n.bi))continue;const d=Math.hypot(n.x-PL.x,n.y-PL.y);if(d<bd){bd=d;best=n}}return best}
function act(){if(isModal()||PL.knock>0)return;if(onTM){SE.play.beat();return}if(PL.carry||SE.chZ.ride||SE.chZ.act())return;const n=nearNest();if(!n){SE.play.pick();return}
 PL.carry=Object.assign({},n.egg,{nest:NESTS.indexOf(n)});n.egg=null;n.taken=true;U.sfx.grab();spawnParts(n.x,n.y,1.2,SE.RCOL[PL.carry.r],16);starBurst(n.x,n.y,1.4,PL.carry.m===2?'rb':SE.RCOL[PL.carry.r]);hitStop=.08;
 if(PL.carry.r>=2||PL.carry.m===2)U.say('哇！是'+(PL.carry.m===2?'彩虹':SE.RN[PL.carry.r])+'蛋！快跑回家！');else U.say('拿到了！快跑回家！');
 SE.emit('grab',{egg:PL.carry});
 if(S().tut===0)setTut(1);U.refreshHUD();updPw()}
function caught(G){const e=PL.carry;const n=NESTS[e.nest];delete e.nest;n.egg=e;n.taken=false;PL.carry=null;PL.knock=.7;const s=S();s.lose[G.bi]=Math.min(5,(s.lose[G.bi]||0)+1);SE.mark();U.sfx.caught();spawnParts(PL.x,PL.y,1.4,'#ffffff',20,260);U.say('被抓到了！蛋回去了，再試一次！');U.toast('被抓到了！再試一次');SE.emit('caught',{bi:G.bi});U.refreshHUD();updPw()}
function deposit(){const s=S();
 const used=s.slots.length;if(used>=SE.cap()){U.toast('孵化器滿了！去商店擴建，或到「寵物」按一鍵賣');U.say('孵化器滿了，去商店擴建，或是賣掉一些寵物');SE.emit('full');return false}
 const e=PL.carry,n=NESTS[e.nest];n.taken=false;n.re=12;delete e.nest;
 s.slots.push({k:'egg',e,t:SE.hatchT(e)});
 const tw=Math.random()<.03*(s.twin||0)&&s.slots.length<SE.cap();if(tw){const e2={b:e.b,r:e.r,s:e.s,m:e.m,fx:0};if(e.pid!=null){e2.pid=e.pid;e2.ev=e.ev}s.slots.push({k:'egg',e:e2,t:SE.hatchT(e2)});s.stats.eggs++}
 PL.carry=null;s.lose[e.b]=0;s.stats.eggs++;s.pity=e.r>=1?0:s.pity+1;SE.mark();SE.saveSoon();U.sfx.drop();spawnParts(PL.x,PL.y,1.8,'#ffd23f',18);if(tw){pillar(padOf(s.slots[s.slots.length-2]),e);U.banner('雙胞胎！多一顆蛋！');U.say('哇，是雙胞胎蛋！')}else U.say('放進孵化器了！');pillar(padOf(s.slots[s.slots.length-1]),e);
 SE.emit('deposit',{egg:e,slot:s.slots.length-1});
 if(s.tut===1){setTut(2);setTimeout(()=>U.say('等一下，蛋就會孵出寵物喔'),1500)}U.refreshHUD();updPw();return true}
/* R15：蛋才佔孵化墊。每顆蛋分到最前面的空墊子，孵化前不會換位置；墊子滿了的蛋照樣孵，只是不畫（回傳 -1） */
const padMap=new Map();function padOf(x){return padMap.has(x)?padMap.get(x):assignPads().has(x)?padMap.get(x):-1}
function assignPads(){const L=S().slots;for(const x of padMap.keys())if(x.k!=='egg'||!L.includes(x))padMap.delete(x);const used=new Set(padMap.values()),C=Math.min(SE.SLOTMAX,SE.cap());let j=0;for(const x of L){if(x.k!=='egg'||padMap.has(x))continue;while(used.has(j))j++;if(j>=C)break;used.add(j);padMap.set(x,j)}return padMap}
function updPw(){if(curB<0){U.setPw(-1,false);return}U.setPw(curB,curB>=SE.CH0?SE.canWin(curB):SE.pSpeed(PL.carry)>=SE.gSpeed(curB,PL.carry)*1.02)}

/* ---------- 特效：星星爆開、金幣飛向 HUD、光柱、揚塵、速度線 ---------- */
const FXI={};let PILLAR_GEO=null;
function fxCanvas(kind){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.translate(32,32);g.lineJoin='round';
 if(kind==='star'){g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?12:28;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.closePath();g.fillStyle='#fff';g.fill();g.lineWidth=4;g.strokeStyle='rgba(27,27,27,.85)';g.stroke()}
 else if(kind==='sparkle'){const gr=g.createRadialGradient(0,0,0,0,0,30);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.35,'rgba(255,240,170,.8)');gr.addColorStop(1,'rgba(255,220,120,0)');g.fillStyle=gr;g.fillRect(-32,-32,64,64);g.fillStyle='#fff';g.beginPath();g.moveTo(0,-30);g.lineTo(4,0);g.lineTo(0,30);g.lineTo(-4,0);g.closePath();g.moveTo(-30,0);g.lineTo(0,4);g.lineTo(30,0);g.lineTo(0,-4);g.closePath();g.fill()}
 else if(kind==='dust'){const gr=g.createRadialGradient(-4,-4,2,0,0,28);gr.addColorStop(0,'rgba(255,250,240,.95)');gr.addColorStop(.6,'rgba(225,210,185,.7)');gr.addColorStop(1,'rgba(200,185,160,0)');g.fillStyle=gr;g.beginPath();g.arc(0,0,28,0,7);g.fill()}
 else if(kind==='heart'){g.beginPath();g.moveTo(0,22);g.bezierCurveTo(-34,0,-18,-28,0,-12);g.bezierCurveTo(18,-28,34,0,0,22);g.fillStyle='#ff6b8a';g.fill();g.lineWidth=4;g.strokeStyle='#4a2a12';g.stroke()}
 else if(kind==='coin'){g.beginPath();g.arc(0,0,24,0,7);const gr=g.createRadialGradient(-8,-8,2,0,0,24);gr.addColorStop(0,'#fff3a0');gr.addColorStop(.55,'#ffc21a');gr.addColorStop(1,'#e09a00');g.fillStyle=gr;g.fill();g.lineWidth=5;g.strokeStyle='#4a2a12';g.stroke();g.lineWidth=4;g.strokeStyle='rgba(255,255,255,.8)';g.beginPath();g.arc(0,0,13,Math.PI*1.1,Math.PI*1.6);g.stroke()}
 return c}
function loadFx(){['star','heart','sparkle','dust','coin'].forEach(k=>{FXI[k]=fxCanvas(k);const im=new Image();im.onload=()=>{if(im.naturalWidth)FXI[k]=im};im.onerror=()=>{};im.src='art/fx_'+k+'.png'})}
const RBC=['#ff4f73','#ffb21f','#ffe94f','#62d26f','#45a8ff','#b264ff'];
function starBurst(x,y,h,col){for(let i=0;i<14;i++){const a=i/14*Math.PI*2+rnd(-.2,.2),v=rnd(160,320);fx.push({k:i%3?'star':'sparkle',x,y,h,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6,vh:rnd(4,9),life:rnd(.6,.9),max:.9,sz:rnd(16,30),rot:rnd(0,6),vr:rnd(-8,8),tint:col==='rb'?RBC[i%6]:i%2?col:'#ffd23f'})}}
function dust(x,y){if(fx.length<160)fx.push({k:'dust',x,y,h:.15,vx:rnd(-20,20),vy:rnd(-10,10),vh:rnd(.6,1.4),life:.5,max:.5,sz:rnd(14,22),grow:1.8,rot:0,vr:0,nog:true})}
function coinBurst(x,y,h){const q=toScreen(x,y,h);if(q.z>1)return;const tg=U.coinTarget?U.coinTarget():null,tx=tg&&tg.x!=null?tg.x:60,ty=tg&&tg.y!=null?tg.y:40,n=5+(Math.random()*4|0);
 for(let i=0;i<n;i++){const a=rnd(0,Math.PI*2),r=rnd(20,55);coinsFx.push({sx:q.x,sy:q.y,mx:q.x+Math.cos(a)*r,my:q.y+Math.sin(a)*r-30,tx,ty,t:-i*.05,dur:rnd(.65,.85),sz:rnd(18,24)})}}
function pillar(i,e){if(i<0)return;const sp=SE.slotPos(Math.max(0,i)),col=e&&e.m===2?'#ffffff':e?SE.RCOL[e.r]:'#ffd23f';
 if(!PILLAR_GEO)PILLAR_GEO=new THREE.CylinderGeometry(.9,1.25,14,16,1,true);const m=new THREE.Mesh(PILLAR_GEO,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
 m.position.set(sp.x*K,7,(sp.y+6)*K);m.renderOrder=5;scene.add(m);pillars.push({m,life:.9});
 for(let j=0;j<8;j++)fx.push({k:'sparkle',x:sp.x+rnd(-16,16),y:sp.y+6+rnd(-10,10),h:rnd(.5,2),vx:0,vy:0,vh:rnd(5,9),life:rnd(.6,1),max:1,sz:rnd(14,24),rot:0,vr:0,nog:true})}
function updateFx(dt){for(const p of fx){p.x+=p.vx*dt;p.y+=p.vy*dt;p.h+=p.vh*dt;if(!p.nog){p.vh-=18*dt;p.vx*=.96;p.vy*=.96}p.rot+=p.vr*dt;p.life-=dt}fx=fx.filter(p=>p.life>0);
 for(const c of coinsFx)c.t+=dt;let arrived=0;coinsFx=coinsFx.filter(c=>{if(c.t<c.dur)return true;arrived++;return false});if(arrived&&U.coinGlow)try{U.coinGlow()}catch(e){}
 for(const p of pillars){p.life-=dt;const k=Math.max(0,p.life/.9);p.m.material.opacity=.75*k;p.m.scale.set(.6+.6*k,1,.6+.6*k)}
 pillars=pillars.filter(p=>{if(p.life>0)return true;scene.remove(p.m);p.m.material.dispose();return false})}
const TINT={};function tinted(k,col){const key=k+col;if(TINT[key]&&TINT[key].src===FXI[k])return TINT[key].c;const src=FXI[k],c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.drawImage(src,0,0,64,64);g.globalCompositeOperation='source-atop';g.globalAlpha=.6;g.fillStyle=col;g.fillRect(0,0,64,64);TINT[key]={src,c};return c}
let speedLines=[];
function drawFx(g){const t=tAll;
 for(const p of fx){const q=toScreen(p.x,p.y,p.h);if(q.z>1)continue;const a=Math.max(0,p.life/p.max),sz=p.sz*(p.grow?1+(1-a)*p.grow:1)*(q.z<1?1:0);
  g.save();g.globalAlpha=p.k==='dust'?a*.8:Math.min(1,a*1.6);g.translate(q.x,q.y);g.rotate(p.rot);const im=p.tint&&p.k==='star'?tinted('star',p.tint):FXI[p.k];g.drawImage(im,-sz/2,-sz/2,sz,sz);g.restore()}
 for(const c of coinsFx){if(c.t<0)continue;const u=c.t/c.dur;let x,y;if(u<.3){const e=u/.3;x=c.sx+(c.mx-c.sx)*e;y=c.sy+(c.my-c.sy)*e}else{const e=(u-.3)/.7,ee=e*e;x=c.mx+(c.tx-c.mx)*ee;y=c.my+(c.ty-c.my)*ee}
  const sz=c.sz*(u>.85?1-(u-.85)/.15*.5:1);g.drawImage(FXI.coin,x-sz/2,y-sz/2,sz,sz)}
 // 被追：畫面邊緣速度線
 if(PL.chased){if(speedLines.length<28&&Math.random()<.9)speedLines.push({a:rnd(0,Math.PI*2),r:rnd(.62,.8),len:rnd(.12,.22),life:.35,w:rnd(2,5)});
  const cx=CW/2,cy=CH/2,R=Math.hypot(cx,cy);g.save();g.lineCap='round';
  for(const l of speedLines){l.life-=1/60;l.r+=.012;const r0=l.r*R,r1=(l.r+l.len)*R;g.globalAlpha=Math.max(0,l.life/.35)*.75;g.strokeStyle='#ffffff';g.lineWidth=l.w;g.beginPath();g.moveTo(cx+Math.cos(l.a)*r0,cy+Math.sin(l.a)*r0*.75);g.lineTo(cx+Math.cos(l.a)*r1,cy+Math.sin(l.a)*r1*.75);g.stroke()}
  g.restore();speedLines=speedLines.filter(l=>l.life>0)}else speedLines.length=0;
 // 跑步機提示：站上去 1.5 秒後顯示怎麼下來
 if(onTM&&tmTime>1.5){const q=toScreen(PL.x,SE.TMR.y1+14,0);g.globalAlpha=.85+.15*Math.sin(t*4);g.fillStyle='rgba(27,27,27,.55)';g.beginPath();g.roundRect(q.x-104,q.y-15,208,30,15);g.fill();txt(g,'⬆ ⬇ ⬅ 走一走就能下來',q.x,q.y,16,'#ffffff',4);g.globalAlpha=1}}

/* ---------- 每秒：孵化、收入、彩虹蛋 ---------- */
function perSecond(){if(!started||!SE.roleOK)return;const s=S();let inc=0;
 s.slots.forEach((x,i)=>{if(x.k==='egg'){x.t-=1;if(x.t<=0){const p=x.e;x.k='pet';x.p=p;delete x.e;delete x.t;revealQ.push(x);s.stats.hatched++;SE.emit('hatched',{slot:i})}}else inc+=SE.incOf(x.p)});
 if(inc>0){s.coins+=inc;s.stats.earned+=inc;SE.mark();U.refreshHUD();SE.emit('coins');
  if(++popT%3===0){const pets=s.slots.filter(x=>x.k==='pet'&&slotV.get(x));const x=pets[Math.random()*pets.length|0];if(x&&PL.x<1100){const v=slotV.get(x);floatText(v.pos.x,v.pos.y,2.4,'+'+fmt(inc*3));coinBurst(v.pos.x,v.pos.y,1.2);U.sfx.coin()}}}
 if(!isModal()){rainbowT--;if(rainbowT<=0){rainbowT=150;SE.ch.rainbow()}SE.ch.sec()}
}

/* ---------- 更新（照 2D update） ---------- */
function update(dt){
 tAll+=dt;const s=S();
 updateFx(dt);
 if(hitStop>0){hitStop-=dt;return}          // 偷到蛋的停格
 if(s!==lastS)onSaveChanged(true);SE._px=PL.x;
 let ix=0,iy=0;if(keys.arrowleft||keys.a)ix-=1;if(keys.arrowright||keys.d)ix+=1;if(keys.arrowup||keys.w)iy-=1;if(keys.arrowdown||keys.s)iy+=1;
 if(joy){ix+=joy.dx;iy+=joy.dy}
 let m=Math.hypot(ix,iy);if(m>1){ix/=m;iy/=m;m=1}
 const T=SE.TMR;onTM=false;tmRun=false;
 if(PL.knock>0){PL.knock-=dt;PL.x-=500*dt;if(PL.knock<=0){PL.x=SE.SPAWN.x;PL.y=SE.SPAWN.y;PL.knock=0}}
 else{onTM=!PL.carry&&PL.x>T.x0+8&&PL.x<T.x1-8&&PL.y>T.y0-6&&PL.y<T.y1+6;
  if(onTM){if(ix>.25){tmRun=true;ix=0}tmAcc+=dt*(tmRun?10:4);let n=0;while(tmAcc>=1){tmAcc--;n++}
   if(n){const g=Math.round(SE.tmGain()*n*SE.play.tmMul());s.sp+=g;SE.mark();tmSteps+=n;SE.emit('tmStep',{gain:g});if(tmSteps>=4){tmSteps=0;floatText(PL.x,PL.y,2.8,'+'+fmt(SE.tmGain()*4*SE.play.tmMul()),'#62ff9a');U.sfx.tick()}U.refreshHUD()}
   if(!tmHint){tmHint=true;U.say('在跑步機上往右推，跑越快練越多速度！')}
   tmTime+=dt;if(tmTime>6&&!tmExitHint){tmExitHint=true;U.say('要下來的話，往上、往下或往左走就可以囉')}
   if(s.tut===3&&s.sp>=20){setTut(4);U.say('速度變快了！現在可以去更遠的地方偷蛋囉');U.banner('跑步機升級在「商店」')}}
  if(!onTM)tmTime=0;
  const sp=SE.pSpeed(PL.carry)*(PL.slow>0?.5:1)*SE.play.spd();PL.x+=ix*sp*dt;PL.y+=iy*sp*dt;PL.mv=onTM?1:m;
  if(onTM){PL.walk+=dt*(tmRun?1.6:.7);PL.face=1}else if(m>.1){PL.walk+=dt*m;if(Math.abs(ix)>.15)PL.face=ix>0?1:-1}}
 dustT-=dt;if(PL.knock<=0&&((!onTM&&PL.mv>.5)||tmRun)&&dustT<=0){dustT=tmRun?.06:.09;dust(PL.x-PL.face*14+rnd(-6,6),PL.y+rnd(-4,6))}
 const B=SE.BOUNDS;PL.x=Math.max(B.x0,Math.min(B.x1,PL.x));PL.y=Math.max(B.y0,Math.min(B.y1,PL.y));
 if(PL.carry&&PL.x<SE.BASE_X1-30&&PL.knock<=0)deposit();
 for(const n of NESTS){if(!n.egg&&!n.taken&&SE.inCh(n.bi)){n.re-=dt;if(n.re<=0)n.egg=SE.ch.roll(n)}}
 SE.ch.moves(dt);SE.chal.step(dt);
 let chased=false;
 for(const G of GUARDS){if(!SE.inCh(G.bi))continue;const gs=SE.gSpeed(G.bi,PL.carry);
  // R14：守衛正在追隊友 → 跟著隊友那邊的位置跑，不理我；隊友脫身後走回家
  if(G.st!=='wake'&&G.st!=='chase'){const c=SE.coop&&SE.coop.guard(G.bi);if(c){if(G.st!=='co'){G.st='co';SE.emit('decoy',{bi:G.bi})}const k=Math.min(1,dt*8);G.face=c.x>G.x+1?1:c.x<G.x-1?-1:G.face;if(Math.hypot(c.x-G.x,c.y-G.y)>900){G.x=c.x;G.y=c.y}G.x+=(c.x-G.x)*k;G.y+=(c.y-G.y)*k;continue}if(G.st==='co')G.st='ret'}
  if(SE.chZ.guard(G))continue;
  if(G.st==='sleep'){if(PL.carry&&PL.carry.b===G.bi&&PL.x>SE.BASE_X1){G.st='wake';G.t=.6+.12*(s.sneak||0)+SE.play.sleepy();U.sfx.alarm();if(s.tut<2)U.say('守衛醒了！快跑！')}}
  else if(G.st==='wake'){G.t-=dt;G.face=PL.x>G.x?1:-1;if(G.t<=0)G.st='chase'}
  else if(G.st==='chase'){if(!PL.carry||PL.x<SE.BASE_X1||PL.carry.b!==G.bi){G.st='ret'}else{const dx=PL.x-G.x,dy=PL.y-G.y,d=Math.hypot(dx,dy);chased=true;const gk=SE.chZ.gk(G)*SE.play.gk();if(gk<=0||PL.h>1){G.face=dx>0?1:-1;continue}if(d<40){caught(G);G.st='ret'}else{const gs1=gs;{const gs=gs1*gk;G.x+=dx/d*gs*dt;G.y+=dy/d*gs*dt;G.face=dx>0?1:-1;G.x=Math.max(SE.BASE_X1+30,G.x)}}}}
  else{const dx=G.hx-G.x,dy=G.hy-G.y,d=Math.hypot(dx,dy);if(d<6){G.st='sleep';G.face=-1}else{G.x+=dx/d*130*dt;G.y+=dy/d*130*dt;G.face=dx>0?1:-1}}}
 PL.chased=chased;SE.play.update(dt);
 // 寵物遊走（樂園內）
 for(const [x,v] of slotV){if(v.kind!=='pet')continue;const p=v.pos,dx=p.tx-p.x,dy=p.ty-p.y,d=Math.hypot(dx,dy);
  if(d<4){v.moving=false;p.stuck=0;if(Math.random()<dt*.5){const q=penPick();p.tx=q.x;p.ty=q.y}}
  else{v.moving=true;let ux=dx/d,uy=dy/d;
   // 簡單圓形避障：靠近道具時往外推＋沿切線繞過去
   for(const o of penObs()){const ox=p.x-o.x,oy=p.y-o.y,od=Math.hypot(ox,oy)||.01,R=o.r+PET_R,zone=R+20;if(od>zone)continue;const nx=ox/od,ny=oy/od;
    if(ux*nx+uy*ny>.2&&od>R)continue;const w=(zone-od)/20,side=(ux*ny-uy*nx)>0?1:-1;ux+=nx*w*1.3+(-ny*side)*w*1.6;uy+=ny*w*1.3+(nx*side)*w*1.6}
   const ul=Math.hypot(ux,uy)||1;const ox0=p.x,oy0=p.y;p.x+=ux/ul*40*dt;p.y+=uy/ul*40*dt;penPush(p);
   if(Math.abs(p.x-ox0)>.05)p.f=p.x>ox0?1:-1;
   // 卡住（繞不過去）就換目標
   p.stuck=(p.stuck||0)+(Math.hypot(p.x-ox0,p.y-oy0)<40*dt*.35?dt:0)+dt*.02;if(p.stuck>2.5){p.stuck=0;const q=penPick();p.tx=q.x;p.ty=q.y}}}
 for(const p of parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.h+=p.vh*dt;p.vh-=22*dt;if(p.h<0){p.h=0;p.vh*=-.3}p.life-=dt}parts=parts.filter(p=>p.life>0);
 for(const f of floats){f.h+=2*dt;f.life-=dt}floats=floats.filter(f=>f.life>0);
 // 孵化彈窗（回到基地才跳）
 revealQ=revealQ.filter(x=>s.slots.includes(x));
 if(revealQ.length&&!isModal()&&SE.play.quiet(revealQ[0])){const x=revealQ.shift();delete x.p.fxNew;hatchDone(x)}
 else if(revealQ.length&&PL.x<SE.BASE_X1&&!isModal()){const x=revealQ.shift();const i=s.slots.indexOf(x);joy=null;U.showHatch(i,()=>hatchDone(x))}
 // 偷！按鈕
 const dv=PL.knock>0?null:onTM?(tmRun?'👟':null):PL.carry?null:SE.chZ.canAct()||(nearNest()?null:SE.play.canPick()),can=!!dv||!onTM&&!PL.carry&&PL.knock<=0&&!!nearNest();SE.play.btn(dv);if(can!==actOn){actOn=can;U.setAct(can)}
 // 跑得贏提示
 const bi=SE.biomeAt(PL.x);if(bi!==curB){curB=bi;updPw();SE.emit('biome',{bi})}
 pwT+=dt;if(bi>=0&&pwT>1){pwT=0;updPw()}
 // 世界同步：跑步機等級、招牌、孵化格
 if(s.tm!==lastTm){lastTm=s.tm;W.setTreadmill(s.tm)}
 if((s.ofe||0)!==lastOf&&reDress)reDress();
 if(s.tme!==lastTmk){lastTmk=s.tme;if(W.setTmk)W.setTmk(s.tme)}
 signT-=dt;if(s.sp!==lastSp&&signT<=0){lastSp=s.sp;signT=.5;W.refreshSigns()}
}
// 孵化彈窗按「好棒！」後：ui 已寫入 S.index、獎勵、tut 2→3（含語音/橫幅），這裡只同步畫面
function hatchDone(x){U.refreshHUD();updPw();
 // R29：每孵出一隻寵物，都有機會從蛋裡掉出造型跑步機
 if(SE.tmUI&&x&&x.p){const id=SE.rollTm(x.p.b);if(id)setTimeout(()=>SE.tmUI.reveal(id),350)}
 // R5：帶特效的寵物孵出 → 在樂園牠身上來一次大爆發（ui.js 已經登錄 S.fxs／自動裝上拖尾）
 const p=x&&x.p;if(p&&p.fx&&SE.fx&&SE.fx.burst){const v=slotV.get(x),P=SE.PEN;const pos=v&&v.holder?v.holder.position:new THREE.Vector3((P.x0+P.x1)/2*K,0,(P.y0+P.y1)/2*K);try{SE.fx.burst(scene,pos,p.fx)}catch(e){console.warn('[fx] burst',e)}}}
// 存檔被換掉（雲端載入 / 存檔碼 / 重新開始）：清手上的蛋、重 roll 所有巢、守衛回家、重建寵物與孵化格
function resetWorldState(){PL.carry=null;PL.h=0;PL.knock=0;PL.slow=0;const c=SE.ch.want(S()),mv=c!==SE.chap;SE.chap=c;S().ch=c;if(mv){PL.x=SE.SPAWN.x;PL.y=SE.SPAWN.y;SE.world.setChapter(PL.x);CAM.init=false}
 NESTS.forEach((n,i)=>{n.taken=false;n.egg=SE.inCh(n.bi)?SE.ch.roll(n):null});
 GUARDS.forEach(G=>{G.x=G.hx;G.y=G.hy;G.st='sleep';G.face=-1});
 for(const v of slotV.values())killVis(v);slotV.clear()}
function onSaveChanged(full){lastS=S();applyXmas();if(full)resetWorldState();lastTm=-1;lastSp=-1;signT=0;padSig='';
 revealQ=revealQ.filter(x=>lastS.slots.includes(x));
 if(full)lastS.slots.forEach(x=>{if(x.k==='egg'&&x.t<=0){x.k='pet';x.p=x.e;delete x.e;delete x.t;revealQ.push(x);lastS.stats.hatched++}});
 W.setTreadmill(lastS.tm);lastTm=lastS.tm;W.refreshSigns();lastSp=lastS.sp;U.refreshHUD();updPw()}

// R7：聖誕裝飾＋主角聖誕帽（依 SE.XMAS.on() 與 S.xm.hat）
let xmasNow=null;
function applyXmas(){const on=!!(SE.XMAS&&SE.XMAS.on());xmasNow=on;try{if(W&&W.setXmas)W.setXmas(on)}catch(e){console.warn('[xmas] world',e)}
 const hat=on&&!!(S().xm&&S().xm.hat);if(PLV&&PLV.vis&&PLV.vis.setHat)PLV.vis.setHat(hat)}
/* ---------- 樂園避障（world 提供 SE.world.penObstacles：[{x,y,r}] 2D px） ---------- */
const PET_R=11;
const penObs=()=>(SE.world&&SE.world.penObstacles)||[];
function penFree(x,y,m){for(const o of penObs())if(Math.hypot(x-o.x,y-o.y)<o.r+m)return false;return true}
function penPick(){const P=SE.PEN;for(let i=0;i<24;i++){const x=rnd(P.x0+20,P.x1-20),y=rnd(P.y0+30,P.y1-10);if(penFree(x,y,PET_R+6))return{x,y}}return{x:(P.x0+P.x1)/2,y:(P.y0+P.y1)/2}}
function penPush(p){const P=SE.PEN;for(const o of penObs()){const ox=p.x-o.x,oy=p.y-o.y,od=Math.hypot(ox,oy)||.01,R=o.r+PET_R;if(od<R){p.x=o.x+ox/od*R;p.y=o.y+oy/od*R}}
 p.x=Math.max(P.x0+12,Math.min(P.x1-12,p.x));p.y=Math.max(P.y0+20,Math.min(P.y1-6,p.y))}

/* ---------- 3D 同步 ---------- */
const v3=new THREE.Vector3(),v3b=new THREE.Vector3();
function syncScene(dt){const s=S(),t=tAll;
 if(SE.coop)SE.coop.update(dt,t);SE.ch.draw3(dt,t);SE.chal.draw3(dt,t);
 // 玩家
 PLV.holder.position.set(PL.x*K,PL.h||0,PL.y*K);{const z=SE.chZ.scale(),q=PLV.holder.scale.x;PLV.holder.scale.setScalar(q+(z-q)*Math.min(1,dt*10))}SE.play.draw3(dt,t);SE.deco.update(dt,t,PL.x);if(SE.ny)SE.ny.update(dt,t,PL.x);
 PLV.vis.update(dt,t,{moving:PL.mv>.1?Math.min(1,PL.mv):0,running:onTM&&tmRun,onTM,carrying:PL.carry,knock:Math.max(0,PL.knock),face:PL.face,chased:PL.chased});
 // R5 拖尾光影：S.trail 裝備的特效（0＝預設淡淡速度光影）；跑步機上用輸送帶速度讓拖尾往後流
 if(trailH){const want=SE.tryFx||s.trail||0;if(trailH.id!==want)trailH.setFx(want);
  if(PL.knock>0)trailH.update(dt,t,{speed:0,face:PL.face,cam:camera});
  else if(onTM){const bs=tmRun?Math.max(13,SE.pSpeed(null)*K):5.5;trailH.update(dt,t,{speed:bs,dirX:1,dirZ:0,belt:bs,face:1,cam:camera})}
  else trailH.update(dt,t,{face:PL.face,cam:camera})}
 // 手上的蛋
 const ck=PL.carry?PL.carry:null;
 if(ck!==carryKey){if(carryV){killVis(carryV);carryV=null}carryKey=ck;
  if(ck){const e={b:ck.b,r:ck.r,s:ck.s,m:ck.m,fx:ck.fx||0,ev:ck.ev,pid:ck.pid},vis=I.makeEgg(e),holder=wrap(vis);scene.add(holder);carryV={vis,holder}}}
 // 頭頂的蛋：縮到 0.75、往後（遠離鏡頭）往上偏，讓主角的眼睛露出來（世界座標跟著 eggAnchor 走）
 if(carryV){const an=PLV.vis.eggAnchor||PLV.holder;PLV.holder.updateMatrixWorld(true);an.getWorldPosition(v3);an.getWorldScale(v3b);const ws=v3b.y||1;
  carryV.holder.position.set(v3.x,v3.y+.3*ws,v3.z-.5*ws);carryV.holder.scale.setScalar(.75*ws);carryV.holder.rotation.set(-.12,0,0);carryV.vis.update(dt,t,{carried:true})}
 // 守衛
 // 守衛：離玩家很遠（>75m，畫面外）就整個不畫、不跑動畫
 GUARDS.forEach((G,i)=>{const near=SE.inCh(G.bi)&&Math.abs(G.x-PL.x)<1500;let v=GV[i];if(!near){if(v)v.holder.visible=false;return}if(!v){const vis=A.makeGuard(i);v=GV[i]={vis,holder:wrap(vis)};if(i%SE.CHL===SE.CHL-1)v.holder.scale.setScalar(1.25);scene.add(v.holder)}v.holder.visible=true;v.holder.position.set(G.x*K,0,G.y*K);v.vis.update(dt,t,{state:G.st==='co'?'chase':G.st==='boss'?'ret':G.st,face:G.face})});
 // 巢與巢上的蛋
 NESTS.forEach((n,i)=>{const near=SE.inCh(n.bi)&&Math.abs(n.x-PL.x)<1500;let v=NV[i];if(!near&&!SE.inCh(n.bi)){if(v){v.holder.visible=false;if(v.egg){killVis(v.egg);v.egg=null;v.key=null}}return}if(!v){if(!near)return;const nest=I.makeNest();v=NV[i]={nest,holder:wrap(nest),egg:null,key:null};v.holder.position.set(n.x*K,0,n.y*K);scene.add(v.holder)}v.holder.visible=near;if(v.egg)v.egg.holder.visible=near;if(near&&v.nest.update)v.nest.update(dt,t);
  if(n.egg!==v.key){if(v.egg){killVis(v.egg);v.egg=null}v.key=n.egg;if(n.egg){const vis=I.makeEgg(n.egg,{nest:true}),holder=wrap(vis);holder.position.set(n.x*K,.25,n.y*K);if(vis.setNestMode)vis.setNestMode(true);scene.add(holder);v.egg={vis,holder}}}
  if(v.egg&&Math.abs(n.x-PL.x)<1500)v.egg.vis.update(dt,t+i,{})});
 // 孵化格：蛋在墊子上、寵物在樂園
 for(const [x,v] of slotV){if(!s.slots.includes(x)){killVis(v);slotV.delete(x)}}
 const P=SE.PEN;
 // R6：孵化格到 48 格。樂園最多畫 PEN_SHOW 隻（收入最高的優先），光環最多 AURA_MAX 隻；其他寵物照樣賺錢，只是不畫
 const PEN_SHOW=QL>=2?20:QL===1?16:12,AURA_MAX=QL>=2?6:3;let nEggS=0;for(const x of s.slots)if(x.k==='egg')nEggS++;const EGG_SPR=(nEggS>12||s.slots.filter(x=>x.k==='egg'&&x.e&&x.e.ev===1).length>4)&&!!(SE.items&&SE.items.thumb);let showSet=null,auraSet=null;
 {const pets=s.slots.filter(x=>x.k==='pet');
  if(pets.length>PEN_SHOW){const sc=x=>SE.incOf(x.p)*(x.p.fx?2:1);showSet=new Set(pets.slice().sort((a,b)=>sc(b)-sc(a)).slice(0,PEN_SHOW))}
  const fxp=pets.filter(x=>x.p.fx&&(!showSet||showSet.has(x)));
  if(fxp.length>AURA_MAX)auraSet=new Set(fxp.sort((a,b)=>SE.FX[b.p.fx].t-SE.FX[a.p.fx].t).slice(0,AURA_MAX))}
 assignPads();s.slots.forEach((x,i)=>{if(x.k==='egg'&&!padMap.has(x))return;let v=slotV.get(x);const key=x.k==='egg'?x.e:x.p;
  if(x.k==='pet'&&showSet&&!showSet.has(x)){if(v){killVis(v);slotV.delete(x)}return}
  const mode=x.k==='egg'&&EGG_SPR?'spr':'3d';
  if(v&&(v.kind!==x.k||v.key!==key||(v.mode||'3d')!==mode)){killVis(v);v=Object.assign(v,{vis:null,holder:null})}
  if(!v){const q=penPick();v={pos:{x:q.x,y:q.y,f:1}};v.pos.tx=v.pos.x;v.pos.ty=v.pos.y;slotV.set(x,v)}
  if(!v.vis){v.kind=x.k;v.key=key;
   v.mode=mode;
   if(x.k==='egg'&&mode==='spr'){v.vis=eggSprite(x.e);v.holder=v.vis.group}
   else if(x.k==='egg'){v.vis=I.makeEgg(x.e);v.holder=wrap(v.vis);v.holder.scale.setScalar(.75)}
   else{const p=x.p;v.vis=I.makePet(SE.petId(p),p.s,p.m,{lod:petLodBase()});v.holder=wrap(v.vis);v.holder.scale.setScalar(.7);if(p.fx&&SE.fx&&(!auraSet||auraSet.has(x)))v.fxh=SE.fx.attach(v.holder,p.fx,{mode:'aura'})}
   scene.add(v.holder)}
  if(x.k==='egg'){const sp=SE.slotPos(padMap.get(x));v.holder.position.set(sp.x*K,.3,(sp.y+6)*K);v.vis.update(dt,t+i,{})}
  else{const p=v.pos;v.holder.position.set(p.x*K,0,p.y*K);const ry=p.f>0?-.6:Math.PI+.6;v.holder.rotation.y+=(ry-v.holder.rotation.y)*Math.min(1,dt*8);v.vis.update(dt,t+i,{moving:!!v.moving,face:p.f});if(v.fxh)v.fxh.update(dt,t,{cam:camera})}});
 // LOD：樂園寵物多／離鏡頭遠時換低面數版本（每 0.25 秒判斷一次）
 lodT-=dt;if(lodT<=0){lodT=.25;applyLod()}
 // 孵化墊
 const C=Math.min(SE.SLOTMAX,SE.cap()),st=Array(C).fill('empty');for(const j of padMap.values())st[j]='egg';
 const sig=C+':'+st.join(',');if(sig!==padSig){padSig=sig;W.setPads(C,st)}
 // 跑步機輸送帶（m/s；2D 110/260 px/s）
 const bs=onTM?(tmRun?260:110)*K:0;if(bs!==beltSpd){beltSpd=bs;W.setBelt(bs)}
 W.update(dt,t,{px:PL.x,py:PL.y,chased:PL.chased,bi:curB<0?-1:curB,onTM,running:onTM&&tmRun,cam:camera})
}

/* ---------- LOD 與自適應畫質 ---------- */
// 畫質：S.adm.q = 'auto'（依 FPS 自動）| 'high' | 'save'（省電）。QL 0=省電 1=中 2=高
let lodT=0,QL=2;
const qMode=()=>{const q=S().adm&&S().adm.q;return q==='high'||q==='save'?q:'auto'};
function petLodBase(){let n=0;for(const x of S().slots)if(x.k==='pet')n++;
 // 寵物：數量越多越早降級（樂園 24 隻時可見三角面 < 15 萬）
 return QL>=2?(n<=8?0:n<=14?1:2):QL===1?(n<=4?0:n<=10?1:2):(n<=4?1:2)}
function applyLod(){const cam=camera.position;const base=petLodBase();let nEgg=0;for(const x of S().slots)if(x.k==='egg')nEgg++;
 for(const v of slotV.values()){if(!v.vis||!v.vis.setLod)continue;const d=v.holder.position.distanceTo(cam);
  let l=v.kind==='pet'?base:(QL>=2?(nEgg>12?2:nEgg>6?1:0):(nEgg>6?2:1));if(d>34)l=Math.max(l,1);if(d>48)l=2;v.vis.setLod(l)}
 // 巢上的蛋：近的精細、遠的降級
 for(const v of NV){if(!v||!v.egg||!v.egg.vis.setLod)continue;const d=v.egg.holder.position.distanceTo(cam);v.egg.vis.setLod(d<(QL>=2?30:24)?0:d<44?1:2)}}
/* 自適應：每 2 秒看平均 FPS。auto：<45 先降 pixelRatio（1.5→1.25→1.0），到底再降細節到「中」（粒子減量、寵物更早換低面數）；
   持續 >56 約 8 秒才升回一級，上限 1.75。high：固定 1.75（不超過螢幕 DPR）；save：固定 1.0＋最省細節。 */
const PR_STEPS=[1,1.25,1.5,1.75];let prIdx=-1,fpsAcc=0,fpsN=0,fpsT=0,goodT=0,curQ='';
function prMax(){return Math.min(1.75,Math.max(1,devicePixelRatio||1))}
function setPR(i){const mx=prMax();let pr=PR_STEPS[Math.max(0,Math.min(PR_STEPS.length-1,i))];if(pr>mx)pr=mx;prIdx=i;if(Math.abs(renderer.getPixelRatio()-pr)>.01){DPR=pr;renderer.setPixelRatio(pr);renderer.setSize(CW,CH);ov.width=CW*DPR|0;ov.height=CH*DPR|0}}
function applyQuality(force){const q=qMode();if(q===curQ&&!force)return;curQ=q;
 if(q==='high'){QL=2;setPR(3)}else if(q==='save'){QL=0;setPR(0)}else{QL=2;setPR(PR_STEPS.findIndex(v=>v>=Math.min(1.5,prMax())))}
 if(W.setQuality)W.setQuality(QL);lodT=0;setGfx(q==='high'?2:q==='save'?0:autoGfx())}
// R10 畫面等級：2=發光＋陰影 1=發光 0=原本畫法。自動模式跑不動時先降這個，並記住，下次開不會又先卡一陣
let GFX=0,slowN=0;const gfxT0=performance.now();function autoGfx(){let v=2;try{const x=localStorage.getItem('stealegg_gfx');if(x!=null&&x!=='')v=Math.max(0,Math.min(2,+x||0))}catch(e){}return v}
function setGfx(n){GFX=n;if(SE.post)SE.post.setLevel(n)}
function fpsTick(rawDt){if(rawDt<=0||rawDt>.5)return;applyQuality(false);fpsAcc+=rawDt;fpsN++;fpsT+=rawDt;if(fpsT<2)return;
 const fps=fpsN/fpsAcc;fpsAcc=fpsN=fpsT=0;window.__fps=fps;if(curQ!=='auto')return;
 // 自動化測試（Playwright 等，navigator.webdriver）用軟體繪圖、FPS 很低：不自動降級，讓截圖和真機預設畫質一致（window.__forceAdapt=1 可強制開啟）
 if(navigator.webdriver&&!window.__forceAdapt)return;
 slowN=fps<45?slowN+1:0;if(fps<45){goodT=0;if(GFX>0&&SE.post&&SE.post.level>0){if(performance.now()-gfxT0<9000||slowN<2)return;slowN=0;setGfx(GFX-1);try{localStorage.setItem('stealegg_gfx',GFX)}catch(e){}}else if(prIdx>0)setPR(prIdx-1);else if(QL>1){QL=1;if(W.setQuality)W.setQuality(1);lodT=0}}   // 自動最多降到「中」；更省的「省電」要家長自己選
 else if(fps>56){goodT+=2;if(goodT>=8){goodT=0;if(QL<2){QL++;if(W.setQuality)W.setQuality(QL);lodT=0}else if(PR_STEPS[prIdx+1]&&PR_STEPS[prIdx+1]<=prMax())setPR(prIdx+1)}}else goodT=0}

/* ---------- 鏡頭：固定斜上方跟拍，不旋轉 ---------- */
const CAM={x:0,z:0,init:false};
const CAM_UP=15.5,CAM_BACK=16,FOV=38,VIEW_W=31,VIEW_H=13.5;
let viewW=VIEW_W,lookX=0;          // 動態可視寬度（基地 36／野外 31／被追 34）、往前看偏移
/* R13 視角遠近：1=原本，數字越大越遠。兩指縮放、畫面右邊的放大鏡、滑鼠滾輪、鍵盤 +/- 都能調；每台裝置各自記住 */
const ZMIN=.75,ZMAX=1.9;let zoomT=1,zoomV=1,pinch=null,zSaveT=0;const touches=new Map();
try{const z=+localStorage.getItem('stealegg_zoom');if(z>=ZMIN&&z<=ZMAX)zoomT=zoomV=z}catch(e){}
function setZoom(z){zoomT=Math.max(ZMIN,Math.min(ZMAX,z));if(Math.abs(zoomT-1)<.05)zoomT=1;const a=$('zIn'),b=$('zOut');if(a)a.classList.toggle('off',zoomT<=ZMIN+.001);if(b)b.classList.toggle('off',zoomT>=ZMAX-.001);
 clearTimeout(zSaveT);zSaveT=setTimeout(()=>{try{localStorage.setItem('stealegg_zoom',zoomT.toFixed(3))}catch(e){}},300)}
function zoomStep(d){setZoom(zoomT*Math.pow(1.18,d))}
function camDist(){const D=Math.hypot(CAM_UP,CAM_BACK),vh=2*D*Math.tan(FOV/2*Math.PI/180),vw=vh*CW/CH;
 return Math.max(.8,Math.min(2.4,Math.max(viewW/vw,VIEW_H/vh)))*zoomV}
function updateCamera(dt,snap){
 const wantW=PL.chased?34:PL.x<SE.BASE_X1?36:31,wantL=PL.knock>0?0:PL.face*3;
 if(snap){viewW=wantW;lookX=wantL}else{viewW+=(wantW-viewW)*Math.min(1,dt*1.5);lookX+=(wantL-lookX)*Math.min(1,dt*2)}
 zoomV=snap?zoomT:zoomV+(zoomT-zoomV)*Math.min(1,dt*9);const far=Math.max(1,zoomV);if(SE.world)SE.world.cullX=42*far;if(SE.post&&SE.post.setSpan)SE.post.setSpan(far);   // 拉遠時：裝飾和陰影的範圍跟著變大
 const k=camDist(),hw=Math.hypot(CAM_UP,CAM_BACK)*k*Math.tan(FOV/2*Math.PI/180)*(CW/CH);
 const WWm=SE.WW*K,WHm=SE.WH*K;let tx=PL.x*K+lookX,tz=PL.y*K;
 tx=Math.max(hw-7,Math.min(WWm-hw+7,tx));
 const zl=9*k,zh=WHm-5*k;tz=zl>zh?(zl+zh)/2:Math.max(zl,Math.min(zh,tz));
 if(snap||!CAM.init){CAM.x=tx;CAM.z=tz;CAM.init=true}else{const f=Math.min(1,dt*6);CAM.x+=(tx-CAM.x)*f;CAM.z+=(tz-CAM.z)*f;const LAG=3.5;CAM.x=Math.max(tx-LAG,Math.min(tx+LAG,CAM.x));CAM.z=Math.max(tz-LAG*.6,Math.min(tz+LAG*.6,CAM.z))}// R5：後期速度很快時鏡頭最多落後 3.5m，主角不會跑出畫面
 camera.position.set(CAM.x,CAM_UP*k,CAM.z+CAM_BACK*k);camera.lookAt(CAM.x,1,CAM.z-1.2*k)}

/* ---------- 指引箭頭（3D Sprite） ---------- */
function arrowTex(label){if(ARROW_TEX[label])return ARROW_TEX[label];const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');
 // Logo 貼紙風：金黃→橘漸層＋深咖啡描邊＋白色貼紙外框
 const gr=(y0,y1)=>{const q=g.createLinearGradient(0,y0,0,y1);q.addColorStop(0,'#fff27a');q.addColorStop(.5,'#ffc21f');q.addColorStop(1,'#ff8a1a');return q};
 g.font='900 52px "Noto Sans TC",sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
 g.lineWidth=22;g.strokeStyle='#ffffff';g.strokeText(label,128,52);g.lineWidth=11;g.strokeStyle='#4a2a12';g.strokeText(label,128,52);g.fillStyle=gr(28,76);g.fillText(label,128,52);
 const tri=()=>{g.beginPath();g.moveTo(84,112);g.quadraticCurveTo(128,104,172,112);g.quadraticCurveTo(178,118,172,128);g.lineTo(136,210);g.quadraticCurveTo(128,222,120,210);g.lineTo(84,128);g.quadraticCurveTo(78,118,84,112);g.closePath()};
 tri();g.lineWidth=20;g.strokeStyle='#ffffff';g.stroke();g.lineWidth=9;g.strokeStyle='#4a2a12';g.stroke();g.fillStyle=gr(108,215);g.fill();
 g.beginPath();g.moveTo(98,120);g.quadraticCurveTo(128,115,158,120);g.lineWidth=6;g.lineCap='round';g.strokeStyle='rgba(255,255,255,.75)';g.stroke();
 const tx=new THREE.CanvasTexture(c);ARROW_TEX[label]=tx;return tx}
function guideTarget(){const s=S();
 if(PL.carry)return{x:SE.BASE_X1-120,y:PL.y,h:0,l:'回家'};
 if(s.tut===3&&!onTM)return{x:(SE.TMR.x0+SE.TMR.x1)/2,y:(SE.TMR.y0+SE.TMR.y1)/2,h:0,l:'跑步機'};
 if(s.tut===0){const n=NESTS.filter(n=>n.bi===0&&n.egg).sort((a,b)=>a.x-b.x)[0];if(n)return{x:n.x,y:n.y,h:1,l:'偷蛋'}}
 return null}
const _SQ={x:0,y:0,z:0};   // 共用回傳物件（呼叫端都是立即使用，不保留）
function toScreen(x,y,h){v3.set(x*K,h,y*K).project(camera);_SQ.x=(v3.x+1)/2*CW;_SQ.y=(1-v3.y)/2*CH;_SQ.z=v3.z;return _SQ}

/* ---------- 疊層 #ov ---------- */
function txt(g,t,x,y,size,col='#fff',w=5){g.font=`900 ${size}px "Noto Sans TC",sans-serif`;g.textAlign='center';g.textBaseline='middle';if(w>0){g.lineWidth=w;g.strokeStyle='#4a2a12';g.lineJoin='round';g.strokeText(t,x,y)}g.fillStyle=col;g.fillText(t,x,y)}
function circ(g,x,y,r,fill,stroke=true){g.beginPath();g.arc(x,y,r,0,Math.PI*2);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.lineWidth=4;g.strokeStyle='#4a2a12';g.stroke()}}
let VIG=null,RVIG=null;
function mkVig(){const mk=(c0,c1)=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');const gr=g.createRadialGradient(128,128,70,128,128,180);gr.addColorStop(0,c0);gr.addColorStop(1,c1);g.fillStyle=gr;g.fillRect(0,0,256,256);return c};
 VIG=mk('rgba(0,0,0,0)','rgba(0,0,0,.25)');RVIG=mk('rgba(255,0,0,0)','rgba(255,20,20,.6)')}
function drawOverlay(){const g=octx,t=tAll,s=S();g.setTransform(DPR,0,0,DPR,0,0);g.clearRect(0,0,CW,CH);
 // 孵化倒數（墊子上）
 if(PL.x<1500){s.slots.forEach(x=>{if(x.k!=='egg'||!padMap.has(x))return;const sp=SE.slotPos(padMap.get(x)),q=toScreen(sp.x+17,sp.y-4,2.0);if(q.x<-20||q.x>CW+20||q.y<-20||q.y>CH+20)return;
  const tot=SE.hatchT(x.e);g.beginPath();g.arc(q.x,q.y,9,0,Math.PI*2);g.fillStyle='rgba(27,27,27,.55)';g.fill();g.lineWidth=4;g.strokeStyle='#62d26f';g.beginPath();g.arc(q.x,q.y,9,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(0,1-x.t/tot));g.stroke();{const tt=Math.max(0,Math.ceil(x.t));txt(g,tt>=100?Math.ceil(tt/60)+'分':tt+'',q.x,q.y,tt>=100?9:11,'#fff',3)}})}
 // 粒子
 for(const p of parts){const q=toScreen(p.x,p.y,p.h);if(q.z>1)continue;g.globalAlpha=Math.max(0,Math.min(1,p.life));g.fillStyle=p.col;g.beginPath();g.arc(q.x,q.y,p.r,0,7);g.fill()}g.globalAlpha=1;
 drawFx(g);
 SE.ch.draw(g,t);SE.chal.draw(g,t);SE.play.draw(g,t);if(SE.coop)SE.coop.draw(g,t);
 // 浮動數字
 for(const f of floats){const q=toScreen(f.x,f.y,f.h);if(q.z>1)continue;g.globalAlpha=Math.min(1,f.life*2);txt(g,f.t,q.x,q.y,22,f.col,5)}g.globalAlpha=1;
 // 守衛在畫面外追來：紅色警示箭頭
 for(const G of GUARDS){if(G.st!=='chase'&&G.st!=='wake')continue;const q=toScreen(G.x,G.y,2);if(q.z<1&&q.x>30&&q.x<CW-30&&q.y>40&&q.y<CH-30)continue;let sx=q.x,sy=q.y;if(q.z>1){sx=CW-sx;sy=CH-sy}const cx=Math.max(46,Math.min(CW-46,sx)),cy=Math.max(100,Math.min(CH-50,sy)),a=Math.atan2(sy-cy,sx-cx),pl=1+.15*Math.sin(t*14);
  g.save();g.translate(cx,cy);g.rotate(a);g.scale(pl,pl);g.lineWidth=4;g.strokeStyle='#4a2a12';g.lineJoin='round';g.beginPath();g.moveTo(26,0);g.lineTo(-8,-20);g.lineTo(-8,20);g.closePath();g.fillStyle='#ff4f4f';g.fill();g.stroke();g.restore();txt(g,'！',cx-Math.cos(a)*34,cy-Math.sin(a)*34,30,'#ff4f4f',6)}
 // 指引箭頭
 const tg=guideTarget();let show3d=false;
 if(tg&&(s.tut<4||PL.carry)){const bob=Math.sin(t*6)*.4,q=toScreen(tg.x,tg.y,tg.h+3.2);
  if(q.z<1&&q.x>40&&q.x<CW-40&&q.y>60&&q.y<CH-40){show3d=true;arrowSpr.material.map=arrowTex(tg.l);arrowSpr.position.set(tg.x*K,tg.h+3.6+bob,tg.y*K)}
  else{let sx=q.x,sy=q.y;if(q.z>1){sx=CW-sx;sy=CH-sy}const cx=Math.max(50,Math.min(CW-50,sx)),cy=Math.max(90,Math.min(CH-60,sy)),a=Math.atan2(sy-cy,sx-cx),b2=Math.sin(t*6)*4;
   g.save();g.translate(cx,cy);g.rotate(a);g.lineWidth=4;g.strokeStyle='#4a2a12';g.lineJoin='round';g.beginPath();g.moveTo(24+b2,0);g.lineTo(-6,-18);g.lineTo(-6,18);g.closePath();g.fillStyle='#ffd23f';g.fill();g.stroke();g.restore();
   txt(g,tg.l,cx-Math.cos(a)*36,cy-Math.sin(a)*36,20,'#ffd23f')}}
 arrowSpr.visible=show3d;
 // 暈影、快跑
 g.drawImage(VIG,0,0,CW,CH);
 if(PL.chased){g.globalAlpha=.55+.35*Math.sin(t*10);g.drawImage(RVIG,0,0,CW,CH);g.globalAlpha=1;txt(g,'快跑！',CW/2,CH*.2,40,'#ff4f4f',7)}
 // 搖桿
 if(joy){g.globalAlpha=.6;circ(g,joy.ox,joy.oy,62,'rgba(255,255,255,.25)');circ(g,joy.ox+joy.dx*60,joy.oy+joy.dy*60,28,'#ffd23f');g.globalAlpha=1}
 else if(s.tut<2&&!isModal()){g.globalAlpha=.5+.2*Math.sin(t*3);circ(g,110,CH-110,62,'rgba(255,255,255,.25)');circ(g,110+Math.sin(t*2)*30,CH-110,28,'#ffd23f');g.globalAlpha=1;txt(g,'左手拖這裡走路',110,CH-195,18)}
}

/* ---------- 主迴圈 ---------- */
let wasModal=false,perfPause=false;
function frameStep(dt){const frozen=hitStop>0;update(dt);updateCamera(frozen?0:dt);syncScene(frozen?0:dt);if(SE.post)SE.post.render(scene,camera);else renderer.render(scene,camera);drawOverlay()}
function loop(now){requestAnimationFrame(loop);if(perfPause)return;
 const rawDt=Math.max(0,(now-lastT)/1000),dt=Math.min(.05,rawDt);lastT=now;
 if(document.hidden)return;
 const md=isModal();
 if(md){if(!wasModal){wasModal=true;joy=null;octx.setTransform(1,0,0,1,0,0);octx.clearRect(0,0,ov.width,ov.height)}return}   // 開彈窗：停邏輯與 render
 if(wasModal){wasModal=false;U.refreshHUD();updPw()}
 fpsTick(rawDt);frameStep(dt)}

/* ---------- 輸入 ---------- */
function bindInput(){const stage=$('stage');const unlock=()=>{try{U.unlockAudio()}catch(e){}};
 addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys[k]=1;if(!isModal()&&(k==='+'||k==='='))zoomStep(-1);if(!isModal()&&k==='-')zoomStep(1);if(e.key===' '||k==='e'){act();e.preventDefault()}if(k.startsWith('arrow'))e.preventDefault();unlock()});
 addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=0});
 addEventListener('blur',()=>{for(const k in keys)keys[k]=0;joy=null;pinch=null;touches.clear()});
 // 兩指縮放：搖桿已經推出去時，第二根手指不算縮放（免得邊跑邊誤觸）
 const pd=()=>{const [a,b]=[...touches.values()];return Math.max(20,Math.hypot(a.x-b.x,a.y-b.y))};
 stage.addEventListener('pointerdown',e=>{unlock();if(isModal())return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size===2&&(!joy||Math.hypot(joy.dx,joy.dy)<.35)){joy=null;pinch={d:pd(),z:zoomT};return}if(pinch)return;if(e.clientX<CW*.62&&!joy){joy={id:e.pointerId,ox:e.clientX,oy:e.clientY,dx:0,dy:0};try{stage.setPointerCapture(e.pointerId)}catch(_){}}});
 stage.addEventListener('pointermove',e=>{const tp=touches.get(e.pointerId);if(tp){tp.x=e.clientX;tp.y=e.clientY}if(pinch){if(touches.size>1)setZoom(pinch.z*pinch.d/pd());return}if(joy&&e.pointerId===joy.id){let dx=e.clientX-joy.ox,dy=e.clientY-joy.oy;const d=Math.hypot(dx,dy),m=60;if(d>m){dx*=m/d;dy*=m/d}joy.dx=dx/m;joy.dy=dy/m}});
 const endJoy=e=>{touches.delete(e.pointerId);if(!touches.size)pinch=null;if(joy&&e.pointerId===joy.id)joy=null};stage.addEventListener('pointerup',endJoy);stage.addEventListener('pointercancel',endJoy);
 stage.addEventListener('wheel',e=>{if(isModal())return;e.preventDefault();setZoom(zoomT*Math.exp(Math.max(-60,Math.min(60,e.deltaY))*.0025))},{passive:false});
 [['zIn',-1],['zOut',1]].forEach(([id,d])=>{const b=$(id);if(b)b.onclick=()=>{unlock();zoomStep(d)}});setZoom(zoomT);
 const ab=$('act');if(ab)ab.addEventListener('pointerdown',e=>{e.preventDefault();unlock();act()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){joy=null;pinch=null;touches.clear()}else lastT=performance.now()});
 const first=()=>{removeEventListener('pointerdown',first,true);if(S().tut===0&&SE.roleOK)U.say('往右走，去森林偷一顆蛋！')};addEventListener('pointerdown',first,true)}
/* R26：iPhone 從桌面圖示打開時，轉向那一刻 innerWidth 可能還是舊的，之後也不再通知。
   改量鋪滿畫面的 #stage，並持續核對，尺寸不對就馬上重設 */
const stSize=()=>{const e=document.getElementById('stage');return[e&&e.clientWidth||innerWidth,e&&e.clientHeight||innerHeight]};
function fitCheck(){const[w,h]=stSize();if(w!==CW||h!==CH)resize()}
function resize(){[CW,CH]=stSize();DPR=prIdx<0?Math.min(1.5,devicePixelRatio||1):Math.min(prMax(),PR_STEPS[prIdx]);
 renderer.setPixelRatio(DPR);renderer.setSize(CW,CH);camera.aspect=CW/CH;camera.updateProjectionMatrix();
 ov.width=CW*DPR|0;ov.height=CH*DPR|0;ov.style.width=CW+'px';ov.style.height=CH+'px';updateCamera(0,true)}

/* ---------- 開始 ---------- */
function start(){if(started)return;window.__perfT={t0:performance.now()};
 W=mod(SE.world,STUB.world);A=mod(SE.actors,STUB.actors);I=mod(SE.items,STUB.items);U=mod(SE.ui,STUB.ui);U._stubUI=!!(SE.ui&&SE.ui._stubUI);
 const stubs=[!SE.world&&'world',!SE.actors&&'actors',!SE.items&&'items',(!SE.ui||SE.ui._stub)&&'ui'].filter(Boolean);
 if(stubs.length)console.info('[game] 使用替身模組：'+stubs.join(', '));
 renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(1.5,devicePixelRatio||1));
 $('stage').appendChild(renderer.domElement);
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(FOV,innerWidth/innerHeight,2,260);
 ov=$('ov');octx=ov.getContext('2d');mkVig();loadFx();
 SE.chap=SE.ch.want(SE.S);if(SE.roleOK)SE.S.ch=SE.chap;NESTS.forEach(n=>{n.re=.1});
 if(SE.world)SE.world.renderer=renderer;const _tw0=performance.now();try{W.init(scene);if('cullX' in W)W.cullX=40}catch(e){console.error('[game] world.init 失敗，改用替身世界',e);while(scene.children.length)scene.remove(scene.children[0]);W=mod(null,STUB.world);W.init(scene);stubs.push('world(init失敗)')}
 if(SE.post){SE.post.init(renderer);if(SE.world&&SE.world.sun)SE.post.sun(SE.world.sun)}
 window.__perfT.worldInit=performance.now()-_tw0;
 // 角色
 PLV={vis:null,holder:new THREE.Group()};scene.add(PLV.holder);
 const dress=()=>{const R=SE.ROLES[SE.role];if(PLV.vis){PLV.holder.remove(PLV.vis.group);if(SE.ofUI)SE.ofUI.free(PLV.vis)}lastOf=S().ofe||0;const pv=A.makePlayer(R.pal,lastOf);pv.group.scale.setScalar(R.sc);PLV.vis=pv;PLV.holder.add(pv.group)};dress();reDress=()=>{dress();applyXmas()};
 applyXmas();
 if(SE.fx&&SE.fx.attach){try{trailH=SE.fx.attach(PLV.holder,SE.S.trail||0,{mode:'trail'})}catch(e){console.warn('[fx] trail',e);trailH=null}}
 GV=[];NV=[];   // R16：守衛和巢第一次走近才建（開機更快、省記憶體）
 arrowSpr=new THREE.Sprite(new THREE.SpriteMaterial({map:arrowTex('偷蛋'),depthTest:false,transparent:true}));arrowSpr.scale.set(3.4,3.4,1);arrowSpr.renderOrder=999;arrowSpr.visible=false;scene.add(arrowSpr);
 addEventListener('resize',resize);resize();try{new ResizeObserver(fitCheck).observe(document.getElementById('stage'))}catch(e){}addEventListener('orientationchange',()=>[100,400,1000].forEach(t=>setTimeout(fitCheck,t)));addEventListener('pageshow',fitCheck);setInterval(fitCheck,700);applyQuality(true);
 // 離線收益、還原孵化格
 SE.on('role',()=>{dress();applyXmas()});
 const g=SE.roleOK?SE.applyOffline(SE.S):0;if(g>0){SE.mark();setTimeout(()=>U.toast('不在的時候賺了 '+fmt(g)+' 金幣'),600)}
 SE.S.slots.forEach(x=>{if(x.k==='egg'&&x.t<=0){x.k='pet';x.p=x.e;delete x.e;delete x.t;revealQ.push(x);SE.S.stats.hatched++}});
 lastS=SE.S;U.refreshHUD();W.setTreadmill(SE.S.tm);lastTm=SE.S.tm;
 // ui 事件：賣寵物只重建寵物/孵化格；載入、重置、雲端載入（無 reason）要整個重建
 SE.on('saveReplaced',d=>{const r=d&&d.reason;if(r==='sell'){padSig='';revealQ=revealQ.filter(x=>S().slots.includes(x));U.refreshHUD();return}
  onSaveChanged(true);if(U._stubUI&&d&&d.offline>0)U.toast('不在的時候賺了 '+fmt(d.offline)+' 金幣')});
 SE.on('sold',()=>{padSig=''});
 // R7 聖誕活動：家長切換活動 / 拿到聖誕帽；auto 模式跨日期（1/1 結束）每 30 秒自我檢查
 SE.on('xmasToggle',()=>applyXmas());SE.on('xmasHat',()=>applyXmas());setInterval(()=>{if(SE.XMAS&&SE.XMAS.on()!==xmasNow)applyXmas()},30000);
 SE.on('trail',()=>{if(trailH)trailH.setFx(SE.tryFx||S().trail||0)});
 SE.on('buy',d=>{const k=d&&d.k;if(k==='tm'){W.setTreadmill(S().tm);lastTm=S().tm}if(k==='slot')padSig='';if(k==='boot')W.setTreadmill(S().tm);U.refreshHUD();updPw()});SE.on('tmk',()=>{lastTmk=S().tme;if(W.setTmk)W.setTmk(lastTmk);W.setTreadmill(S().tm)});
 SE.on('modal',d=>{if(d&&!d.on)lastT=performance.now()});
 bindInput();
 if(SE.fxAdm)SE.fxAdm.init();if(SE.plAdm)SE.plAdm.init();if(SE.tmUI){SE.onTM=()=>onTM;SE.tmUI.init()}if(SE.ofUI){SE.isCarry=()=>!!PL.carry;/* 直接到第 bi 區門口（衣櫃的「帶我去找」用） */SE.warp=bi=>{const c=SE.chOf(bi),f=()=>{PL.x=SE.BIOMES[bi].x0+70;PL.y=390;PL.knock=0;K.snap&&K.snap()};if(!SE.chOpen(c)){SE.ch.go(c);return false}SE.ch.go(c,f);return true};SE.ofUI.init()}
 SE.play.init({PL,GUARDS,NESTS,K,U,I,scene,toScreen,isModal,spawnParts,starBurst,floatText,txt,wrap,killVis,slotV,snap:()=>{CAM.init=false;curB=-2;updateCamera(0,true);updPw()}});SE.deco.init({scene,K});
 SE.chal.init({PL,GUARDS,K,U,scene,toScreen,isModal,spawnParts,starBurst,txt});if(SE.ny)SE.ny.init({PL,K,U,scene,spawnParts,starBurst});SE.ch.init({PL,GUARDS,NESTS,K,U,scene,toScreen,isModal,spawnParts,starBurst,size:()=>[CW,CH],snap:()=>{CAM.init=false;curB=-2;updateCamera(0,true);updPw()}});
 if(SE.coop)SE.coop.init({PL,GUARDS,K,U,A,I,scene,camera,toScreen,txt,wrap,killVis,isModal,spawnParts,starBurst,size:()=>[CW,CH],updPw,onTM:()=>onTM,tmRun:()=>tmRun});
 setInterval(perSecond,1000);
 started=true;lastT=performance.now();requestAnimationFrame(loop);window.__perfT.startDone=performance.now();requestAnimationFrame(()=>{window.__perfT.firstFrame=performance.now()});
 setTimeout(()=>SE.initCloud(),50);
 window.__game={slotStats:()=>{const o={};for(const v of slotV.values()){if(!v.holder)continue;const k=v.kind+(v.fxh?'+fx':'');o[k]=o[k]||{n:0,tri:0,mesh:0};o[k].n++;v.holder.traverse(m=>{if(m.isMesh||m.isPoints){if(!m.visible)return;o[k].mesh++;const g=m.geometry;if(g)o[k].tri+=(g.index?g.index.count:g.attributes.position.count)/3*(m.isInstancedMesh?m.count:1)}})}return o},S:()=>SE.S,PL,NESTS,GUARDS,act,BIOMES:SE.BIOMES,get stubs(){return stubs},get revealQ(){return revealQ.length},pets:()=>[...slotV.values()].filter(v=>v.kind==='pet').map(v=>({x:v.pos.x,y:v.pos.y})),fxCount:()=>({fx:fx.length,coins:coinsFx.length,pillars:pillars.length}),
  zoom(z){if(z!=null)setZoom(z);return zoomT},
  sim(up,dn,j){if(j)joy={dx:j[0],dy:j[1]};else keys.arrowleft=1;keys.arrowup=up;keys.arrowdown=dn;hitStop=0;update(1/60);keys.arrowleft=keys.arrowup=keys.arrowdown=0;if(j)joy=null},
  perf:{pause(on){perfPause=!!on;lastT=performance.now()},quality(){applyQuality(false);return{q:curQ,QL,pr:renderer.getPixelRatio()}},pr(v){const i=PR_STEPS.indexOf(v);if(i>=0)setPR(i);return renderer.getPixelRatio()},step(n,dt){applyQuality(false);dt=dt||1/60;const g=renderer.getContext(),px=new Uint8Array(4),T=[];for(let i=0;i<(n||1);i++){const t0=performance.now();frameStep(dt);const t1=performance.now();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);T.push([t1-t0,performance.now()-t0])}return T},get renderer(){return renderer},get scene(){return scene},get camera(){return camera}},
  info:()=>({calls:renderer.info.render.calls,tris:renderer.info.render.triangles,geo:renderer.info.memory.geometries,tex:renderer.info.memory.textures,modal:isModal(),onTM,tmRun})};
}
SE.game={start};
})();
