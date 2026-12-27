/* 偷蛋小英雄 3D — guards_gen.js（R5：守衛 bi 12–41，30 隻魔物）
   用 actors.js 的建模工具（SE.actors._gx.kit），把造型函式補進 BUILD[12..41]，makeGuard(bi) 介面、動畫、描邊、細節倍率完全沿用舊守衛。
   結構：身體原型（biped 雙足／quad 四足／blob 軟體／crab 螃蟹，可加 float 漂浮）＋耳朵/嘴型/配件小工具，每隻再加招牌配件。
   模型單位：約與玩家同高（頭頂 2.3–3.4），外層 makeGuard 再放大 1.6 倍；面向 +X；s=-1 那側朝鏡頭（主要手持物放這邊）。 */
(function(){
const SE=window.SE;if(!SE||!SE.actors||!SE.actors._gx)return;
const GX=SE.actors._gx,BUILD=GX.BUILD,K=GX.kit;
const {Node,Eyes,sph,cone,cyl,tube,arc,starGeo,TM,faceTo,onEll,halo,halfDisc,disc,flip,textSprite}=K;
const PI=Math.PI,TAU=PI*2;
const GOLD='#ffc83a',GOLD2='#fff1a8',DK='#4a2a12',INK='#2a1a14',BLUSH='#ff9db8',MOUTH='#7a2a2a',WH='#ffffff';
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
const box=(x,y,z)=>new THREE.BoxGeometry(x,y,z);
const tor=(r,t,a=TAU,rs=6,ts=18)=>new THREE.TorusGeometry(r,t,rs,ts,a);

/* ---------- 共用小工具 ---------- */
// 貼在橢球表面：零件面朝 +X → 轉成面朝表面法線
function on(n,geo,col,C,A,dir,push=0,o={},m){const e=onEll(C,A,dir,push);const F=faceTo(e.p,e.n);n.add(geo,col,m?F.multiply(m):F,o);return e}
function blush(n,C,A,col=BLUSH,d=[.8,-.2,.66],r=.1){for(const s of[1,-1])on(n,sph(r,.3,.6,1.2,10),col,C,A,[d[0],d[1],s*d[2]],0,{flat:1})}
function smile(n,C,A,d=[1,-.42,0],r=.1,col=MOUTH,push=.01){on(n,arc(r,r*.22).rotateZ(PI).rotateY(PI/2),col,C,A,d,push,{flat:1})}
function openMouth(n,C,A,d=[1,-.4,0],r=.12,push=.012){const e=onEll(C,A,d,push);const F=faceTo(e.p,e.n);
 n.add(halfDisc(r,14),'#8a2b2b',F.clone().multiply(TM(0,r*.15,0)),{flat:1});n.add(disc(r*.5,12).scale(1,.6,1),'#ff7f8f',F.clone().multiply(TM(.004,-r*.35,0)),{flat:1})}
function crown(n,M,r=.24,gem='#ff3b6b',col=GOLD){const cr=m=>M.clone().multiply(m);
 n.add(cyl(r,r*1.1,r*.66,18),col,cr(TM()));
 for(let k=0;k<5;k++){const a=k/5*TAU+.2;n.add(cone(r*.33,r*.92,8),col,cr(TM(Math.cos(a)*r,r*.6,Math.sin(a)*r)),{ol:false});n.add(sph(r*.2,1,1,1,8),GOLD2,cr(TM(Math.cos(a)*r,r*1.6,Math.sin(a)*r)),{ol:false})}
 n.add(sph(r*.3,.6,1,1,8),gem,cr(TM(r*1.08,r*.33,0)),{ol:false});
 for(const s of[1,-1])n.add(sph(r*.2,.6,1,1,8),'#4fc3ff',cr(TM(r*.78,r*.33,s*r*.72)),{ol:false})}
function addEx(R,f){(R._ex||(R._ex=[])).push(f);R.extra=(dt,t,s,st)=>R._ex.forEach(g=>g(dt,t,s,st))}
function twinkles(R,par,list,ch='✦'){const tw=list.map((q,i)=>{const s=textSprite(ch,q[3]||'#fff6c0',q[4]||'#8f7dff',.5);par.add(s);s.position.set(q[0],q[1],q[2]);return s});
 addEx(R,(dt,t)=>tw.forEach((s,i)=>{const k=.5+.5*Math.sin(t*3+i*2.1);s.material.opacity=k;const h=.25+.3*k;s.scale.set(h*s.userData.ar,h,1)}));return tw}
// 漂浮：回傳一個上下飄的 group（腳下沒有腳，影子留在地上）
function floater(root,R,h,amp=.12,sp=2.2){const F=new THREE.Group();F.position.y=h;root.add(F);addEx(R,(dt,t,s)=>{F.position.y=h+Math.sin(t*(s==='chase'?sp*2.4:s==='sleep'?sp*.5:sp))*amp});return F}
// 手持直立物的基準矩陣（握在手上、往前微傾）
const HOLD=(p,tilt=-.25,rx=0)=>TM(p[0],p[1],p[2],rx,0,tilt);

/* ---------- 耳朵 ---------- */
function ears(n,type,HC,HA,c,ci){if(!type||type==='none')return;
 const X=HC[0],Y=HC[1],H0=HA[0],H1=HA[1],H2=HA[2];
 for(const s of[1,-1]){
  if(type==='round'){const x=X-.22*H0,y=Y+.78*H1,z=s*.66*H2;n.at(sph(.2,1,1,.72,12),c,x,y,z,{ry:0});n.at(sph(.11,.5,1,1,10),ci,x+.1,y,z,{ol:false})}
  else if(type==='small'){const x=X-.2*H0,y=Y+.72*H1,z=s*.72*H2;n.at(sph(.13,1,1,.7,10),c,x,y,z);n.at(sph(.07,.5,1,1,8),ci,x+.06,y,z,{ol:false})}
  else if(type==='pointy'||type==='fox'||type==='tuft'){const big=type==='fox'?1.25:type==='tuft'?.8:1;const x=X-.12*H0,y=Y+.62*H1,z=s*.5*H2;
   n.add(cone(.17*big,.45*big,10),c,TM(x,y,z,s*.38,0,.18));n.add(cone(.09*big,.3*big,8),ci,TM(x+.07,y+.02,z,s*.38,0,.18),{ol:false});
   if(type==='fox')n.add(cone(.09,.18,8),INK,TM(x-.02*1,y+.42*big*.95,z+s*.17,s*.38,0,.18),{ol:false});
   if(type==='tuft')n.add(cone(.05,.22,6),c,TM(x-.04,y+.32,z+s*.12,s*.6,0,.1))}
  else if(type==='long'){const x=X-.18*H0,y=Y+H1*.85+.38,z=s*.26*H2/.6;n.at(sph(.14,1,3.2,.62,12),c,x,y,z,{rx:s*.18,rz:.12});n.at(sph(.08,.4,2.8,.5,10),ci,x+.08,y-.02,z,{rx:s*.18,rz:.12,ol:false})}
 }}
/* ---------- 嘴型 ---------- */
function muzzle(n,type,HC,HA,o){const c2=o.mc||o.c2||'#fff0dc',nose=o.nose||INK;
 if(type==='snout'){on(n,sph(.26,.7,.66,1.05,14),c2,HC,HA,[1,-.38,0],-.1);on(n,sph(.085,.8,.7,1.1,10),nose,HC,HA,[1,-.2,0],.05,{ol:false});smile(n,HC,HA,[1,-.48,0],.1,MOUTH,.12)}
 else if(type==='cat'){on(n,sph(.055,.8,.7,1.2,8),o.nose||'#ff7fa8',HC,HA,[1,-.2,0],.01,{ol:false});
  for(const s of[1,-1]){const e=onEll(HC,HA,[1,-.32,s*.09],.01);n.add(arc(.055,.014).rotateZ(PI).rotateY(PI/2),MOUTH,faceTo(e.p,e.n),{flat:1});
   for(let k=0;k<2;k++){const w=onEll(HC,HA,[.85,-.24-k*.08,s*.5],.0);n.add(box(.02,.018,.3),INK,faceTo(w.p,w.n).multiply(TM(.01,0,s*.1,s*(.15-k*.3),0,0)),{flat:1})}}}
 else if(type==='beak'){const e=onEll(HC,HA,[1,-.12,0],-.06);const F=faceTo(e.p,e.n);n.add(cone(.15,.36,12).rotateZ(-PI/2).scale(1,.75,1),o.beak||'#ffb02a',F.clone(),{});n.add(cone(.1,.2,10).rotateZ(-PI/2).scale(1,.6,1),o.beak2||'#e8901c',F.clone().multiply(TM(-.02,-.09,0)),{ol:false})}
 else if(type==='hook'){const e=onEll(HC,HA,[1,-.1,0],-.08);const F=faceTo(e.p,e.n);n.add(sph(.2,1.1,.85,.8,12),o.beak||'#ffc23a',F.clone().multiply(TM(.05,0,0)));n.add(cone(.09,.22,8).rotateZ(PI*.75),o.beak||'#ffc23a',F.clone().multiply(TM(.22,-.02,0)),{ol:false});n.add(sph(.12,1,.5,.75,10),o.beak2||'#e89a1c',F.clone().multiply(TM(.03,-.13,0)),{ol:false})}
 else if(type==='long'){const L=o.snL||1;const x=HC[0]+HA[0]*.62,y=HC[1]-HA[1]*.38;n.at(sph(.36,1.45*L,.62,.9,16),o.mc||o.c,x+.18*L,y,0);
  n.at(sph(.3,1.35*L,.42,.82,14),c2,x+.14*L,y-.12,0,{ol:false});
  for(const s of[1,-1]){n.at(sph(.05,1,.7,1,8),INK,x+.62*L,y+.17,s*.1,{ol:false});for(let k=0;k<4;k++)n.add(cone(.045,.1,6).rotateZ(PI),WH,TM(x+.1*L+k*.15*L,y-.06,s*.27),{ol:false})}
  n.add(arc(.32*L,.025,PI*.6).rotateX(PI/2).rotateY(-PI*.2),MOUTH,TM(x-.05,y-.07,0),{ol:false})}
 else if(type==='smile'){smile(n,HC,HA,[1,-.42,0],o.mr||.1)}
 else if(type==='open'){openMouth(n,HC,HA,[1,-.38,0],o.mr||.12)}
}

/* =========================================================
   身體原型
   ========================================================= */
/* biped：圓胖雙足（身體＋頭＋兩手＋兩腳）。回傳節點讓每隻再加招牌配件，最後 done(top) */
function biped(root,pivot,R,o){
 const par=o.float?floater(root,R,o.float,o.fa||.12):root;
 const C=o.C||[0,.85,0],A=o.A||[.72,.7,.66];
 const HP=o.HP||[0,1.38,0],HC=o.HC||[.1,1.92,0],HA=o.HA||[.62,.56,.6];
 const body=Node(par);body.at(sph(1,A[0],A[1],A[2],22),o.c,C[0],C[1],C[2]);
 if(o.belly!==false){const e=onEll(C,A,[1,-.2,0],-.04);body.add(sph(.5,.22,.85*A[1]/.72,.95*A[2]/.7,16),o.bc||o.c2,faceTo(e.p,e.n),{ol:false})}
 const head=Node(par,HP);if(o.noHead!==true)head.at(sph(1,HA[0],HA[1],HA[2],22),o.hc||o.c,HC[0],HC[1],HC[2]);
 ears(head,o.ear,HC,HA,o.ec||o.hc||o.c,o.ei||'#ffb6c8');
 muzzle(head,o.mz||'smile',HC,HA,o);
 if(o.blush!==false)blush(head,HC,HA,o.bl||BLUSH,o.bd);
 const arms=[];if(o.arms!==false)for(const s of[1,-1]){const sy=C[1]+A[1]*.42,sz=s*A[2]*.9;const a=Node(par,[0,sy,sz]);
  const ar=o.ar||.2;a.at(sph(ar,1,1.5,1,12),o.ac||o.c,.1,C[1]+.05,s*(A[2]+.06),{rx:s*.15});a.at(sph(ar*.78,1,1,1,10),o.hand||o.ac||o.c,.14,C[1]-.24,s*(A[2]+.12));
  a.s=s;a.hp=[.16,C[1]-.26,s*(A[2]+.14)];arms.push(a);R.arms.push(a)}
 const feet=[];if(o.feet!==false&&!o.float)for(const s of[1,-1]){const L=Node(pivot,[0,.2,s*.38],.035);L.at(sph(.27,1.25,.66,1,14),o.fc||o.c,.12,.17,s*.38);if(o.sole)L.at(sph(.27,1.27,.22,1.02,10),o.sole,.12,.05,s*.38,{ol:false});
  L.mode='step';L.bx=0;L.by=.2;L.ph=s>0?0:PI;feet.push(L);R.legs.push(L)}
 const B={par,body,head,arms,feet,C,A,HP,HC,HA,
  hand:s=>arms.find(a=>a.s===s),
  done(top){body.build();head.build();arms.forEach(a=>a.build());feet.forEach(f=>f.build());R.head=head.g;
   R.eyes=Eyes(head.g,HP,HC,o.eA||HA,o.elev!=null?o.elev:.12,o.spread||.42,o.er||.135,o.eo||{});return top||HC[1]+HA[1]+.3}};
 return B}
/* quad：四足（身體橫躺、脖子＋頭在前） */
function quad(root,pivot,R,o){
 const par=o.float?floater(root,R,o.float,o.fa||.12):root;
 const C=o.C||[-.1,1.0,0],A=o.A||[.92,.62,.6],LL=o.LL||1,ly=C[1]-A[1]*.55;
 const HP=o.HP||[.55,1.3,0],HC=o.HC||[.95,1.86,0],HA=o.HA||[.5,.46,.44];
 const body=Node(par);body.at(sph(1,A[0],A[1],A[2],22),o.c,C[0],C[1],C[2]);
 if(o.c2){body.at(sph(1,A[0]*.8,A[1]*.5,A[2]*.82,16),o.c2,C[0]+.05,C[1]-A[1]*.42,0,{ol:false})}
 const legs=[];for(const [x,s,p] of[[.42,1,0],[.42,-1,PI],[-.58,1,PI],[-.58,-1,0]]){const L=Node(o.float?par:pivot,[x,ly,s*.33],.035);
  L.at(sph(.16,1,ly/.33*.98,1,12),o.lc||o.c,x,ly*.6,s*.33);L.at(sph(.16,1.1,.55,1.05,12),o.hoof||INK,x+.03,.08,s*.33);L.ph=p;L.amp=.6;legs.push(L);R.legs.push(L)}
 const head=Node(par,HP);
 if(o.neck!==false)head.at(sph(.34,1,1.35,1,16),o.nc||o.c,HP[0]+.13,HP[1]+.15,0,{rz:-.45});
 head.at(sph(1,HA[0],HA[1],HA[2],20),o.hc||o.c,HC[0],HC[1],HC[2]);
 if(o.snout!==false){const sx=HC[0]+HA[0]*.82,sy=HC[1]-HA[1]*.35;head.at(sph(.3,1.05,.8,.95,14),o.sc||o.c2||o.c,sx,sy,0);
  for(const s of[1,-1])head.at(sph(.04,1,1,1,6),o.nos||'#7a4a3a',sx+.29,sy+.06,s*.1,{ol:false});
  on(head,arc(.08,.018).rotateZ(PI).rotateY(PI/2),MOUTH,[sx,sy,0],[.315,.24,.285],[.75,-.6,0],.01,{flat:1})}
 if(o.ear)ears(head,o.ear,HC,HA,o.c,o.ei||'#ffc6d8');
 blush(head,HC,HA,BLUSH,[.75,-.3,.66],.08);
 const B={par,body,head,legs,C,A,HP,HC,HA,
  done(top){body.build();head.build();legs.forEach(l=>l.build());R.head=head.g;R.eyes=Eyes(head.g,HP,HC,HA,o.elev!=null?o.elev:.22,o.spread||.55,o.er||.13,o.eo||{});return top||HC[1]+HA[1]+.35}};
 return B}
/* blob：頭身一體（史萊姆、水母、章魚、貓頭鷹）；眼睛直接長在身體上 */
function blob(root,pivot,R,o){
 const par=o.float?floater(root,R,o.float,o.fa||.12):root;
 const C=o.C||[0,1.0,0],A=o.A||[.85,.85,.8];
 const body=Node(par,[0,C[1]-A[1],0]);if(o.geo)body.add(o.geo,o.c,TM(C[0],C[1],C[2]));else body.at(sph(1,A[0],A[1],A[2],24),o.c,C[0],C[1],C[2]);
 if(o.blush!==false)blush(body,C,A,o.bl||BLUSH,o.bd||[.85,-.12,.6],.12);
 const B={par,body,C,A,
  done(top){body.build();const pv=[0,C[1]-A[1],0];R.eyes=Eyes(body.g,pv,C,o.eA||A,o.elev!=null?o.elev:.15,o.spread||.4,o.er||.16,o.eo||{});return top||C[1]+A[1]+.3}};
 return B}
/* 翅膀（Node，R.wings）：feathers=[[x,y,z,r,sx,sy,sz,col]] 以肩為軸 */
function wing(par,R,s,pv,feathers,base=0,ow=.04){const w=Node(par,[pv[0],pv[1],s*pv[2]],ow);feathers.forEach(f=>w.at(sph(f[3],f[4],f[5],f[6],12),f[7],f[0],f[1],s*f[2],{rx:s*(f[8]||0),rz:f[9]||0}));w.build();w.s=s;w.base=base;R.wings.push(w);return w}
// 尾巴（沿曲線一串球）
function ballTail(n,pts,r0,r1,cols,k=7){const cv=new THREE.CatmullRomCurve3(pts.map(p=>V3(p[0],p[1],p[2])));for(let i=0;i<k;i++){const u=i/(k-1),p=cv.getPoint(u);n.at(sph(r0+(r1-r0)*u,1,1,1,12),cols[i%cols.length],p.x,p.y,p.z)}}
// 背上一排小尖刺
function spikes(n,C,A,list,col,h=.28,r=.12){list.forEach(d=>{const e=onEll(C,A,d,-.03);const q=new THREE.Quaternion().setFromUnitVectors(V3(0,1,0),V3(e.n[0],e.n[1],e.n[2]));n.add(cone(r,h,8),col,new THREE.Matrix4().compose(V3(e.p[0],e.p[1],e.p[2]),q,V3(1,1,.55)))})}
// 指向法線的錐（用來做尖角、刺）
function coneAt(n,p,dir,r,h,col,o={}){const q=new THREE.Quaternion().setFromUnitVectors(V3(0,1,0),V3(dir[0],dir[1],dir[2]).normalize());n.add(cone(r,h,o.seg||8),col,new THREE.Matrix4().compose(V3(p[0],p[1],p[2]),q,V3(1,1,o.flat||1)),o)}
// 手持：劍
function sword(n,p,o={}){const M=HOLD(p,o.tilt!=null?o.tilt:-.3,o.rx||0),m=x=>M.clone().multiply(x),L=o.len||1.0;
 n.add(cyl(.045,.045,.32,8),o.hilt||'#8a5226',m(TM(0,-.16,0)));n.add(sph(.07,1,1,1,8),o.guard||GOLD,m(TM(0,-.2,0)),{ol:false});
 n.add(box(.42,.07,.12),o.guard||GOLD,m(TM(0,.16,0)));
 n.add(box(.2,L,.06).translate(0,L/2,0),o.col||'#eaf2ff',m(TM(0,.18,0)),o.glow?{glow:1}:{});
 n.add(cone(.1,.2,4).scale(1,1,.3),o.col||'#eaf2ff',m(TM(0,.18+L,0,0,PI/4,0)),Object.assign({ol:false},o.glow?{glow:1}:{}));
 if(!o.glow)n.add(box(.05,L*.9,.065).translate(0,L*.45,0),'#bcd0ea',m(TM(.02,.22,0)),{ol:false})}
// 手持：杖（頂端由 top(m) 畫）
function staff(n,p,len,col,top,tilt=-.2){const M=HOLD(p,tilt),m=x=>M.clone().multiply(x);n.add(cyl(.045,.045,len,8),col,m(TM(0,-.35,0)));if(top)top(m,len-.35);return m}

/* =========================================================
   30 隻守衛（bi 12..41）
   ========================================================= */
const G=[];
/* 12 蘑菇騎士：銀藍盔甲、紅色蘑菇帽（白點點）、小劍與葉子盾 */
G[12]=function(root,pivot,R){
 const B=biped(root,pivot,R,{c:'#c9d6ec',c2:'#eef4ff',hc:'#fff0d8',mz:'smile',ac:'#c9d6ec',hand:'#9fb0cc',fc:'#8a5a3a',HC:[.1,1.88,0],HA:[.58,.52,.56],elev:.0,spread:.42});
 const {body,head,HC,HA,C,A}=B;
 body.add(tor(1,.06,TAU,6,26).rotateX(PI/2).scale(A[0]*1.01,1,A[2]*1.01),'#8a5a3a',TM(C[0],C[1]-.22,0),{ol:false});
 on(body,sph(.09,.5,1,1,8),GOLD,C,A,[1,-.3,0],.03,{ol:false});
 on(body,starGeo(.14,.065,.04).rotateY(PI/2),GOLD,C,A,[1,.25,-.15],.02,{glow:1,ol:false});
 // 蘑菇帽
 const CC=[HC[0]-.04,HC[1]+.2,0],CA=[.92,.58,.92];
 const cap=new THREE.SphereGeometry(1,20,8,0,TAU,0,PI*.52);cap.scale(CA[0],CA[1],CA[2]);head.add(cap,'#ff5a4a',TM(CC[0],CC[1],CC[2],0,0,.16));
 head.add(cyl(CA[0]*.98,CA[0]*.86,.1,22),'#ffe8c8',TM(CC[0]+.01,CC[1]-.06,0,0,0,.16),{ol:false});
 [[.3,.6,0,.16],[-.2,.75,.45,.14],[-.2,.75,-.45,.14],[.25,.35,.75,.12],[.25,.35,-.75,.12],[-.65,.45,.3,.12],[-.65,.45,-.3,.12],[0,1,0,.12]].forEach(d=>{const e=onEll([0,0,0],CA,[d[0],d[1],d[2]],0);
  head.add(sph(d[3],.32,1,1,10).applyMatrix4(faceTo(e.p,e.n)),'#ffffff',TM(CC[0],CC[1],CC[2],0,0,.16),{ol:false})});
 // 劍＋葉子盾
 sword(B.hand(-1),B.hand(-1).hp,{len:.95});
 {const a=B.hand(1),p=a.hp;a.add(sph(.42,.2,1,1,16),'#5fc46a',TM(p[0]+.05,p[1]+.1,p[2]+.12));a.add(box(.05,.75,.04),'#3f9a4a',TM(p[0]+.13,p[1]+.1,p[2]+.12),{ol:false});
  for(const z of[1,-1])a.add(box(.04,.3,.03),'#3f9a4a',TM(p[0]+.13,p[1]+.1,p[2]+.12+z*.12,z*.8,0,0),{ol:false})}
 return B.done(2.62)};
/* 13 熊貓武士：白熊貓、黑耳黑手腳、紅頭巾、紅腰帶、竹子刀 */
G[13]=function(root,pivot,R){
 const BK='#33323f';
 const B=biped(root,pivot,R,{c:'#ffffff',c2:'#f4f4f8',ear:'round',ec:BK,ei:'#5a5868',mz:'snout',mc:'#ffffff',nose:BK,ac:BK,fc:BK,sole:'#5a5868'});
 const {body,head,HC,HA,C,A}=B;
 // 黑眼圈（水滴形、往外下斜 → 憨厚不像眼罩）
 for(const s of[1,-1])on(head,sph(.2,.3,1.12,.95,12),BK,HC,HA,[1,.06,s*.44],-.03,{flat:1},TM(0,-.02,s*.03,s*.5,0,0));
 // 紅頭巾＋飄帶
 head.add(tor(1,.05,TAU,6,24).rotateX(PI/2).scale(HA[0]*1.02,1,HA[2]*1.02),'#ff3b4b',TM(HC[0],HC[1]+.24,0,0,0,.18));
 for(const z of[1,-1])head.at(sph(.09,1,1.9,.5,8),'#ff3b4b',HC[0]-HA[0]-.12,HC[1]+.05,z*.12,{rx:z*.4,rz:-.6});
 head.at(sph(.08,1,1,1,8),'#ff3b4b',HC[0]-HA[0]+.02,HC[1]+.18,0);
 // 武士服：深藍外衣領口＋紅腰帶
 for(const z of[1,-1])on(body,box(.05,.62,.14),'#3f5fb0',C,A,[1,.25,z*.2],0,{ol:false},TM(0,0,0,-z*.45,0,0));
 body.add(tor(1,.07,TAU,6,26).rotateX(PI/2).scale(A[0]*1.0,1,A[2]*1.0),'#ff3b4b',TM(C[0],C[1]-.18,0),{ol:false});
 on(body,sph(.1,.6,1,1,8),'#ff3b4b',C,A,[1,-.26,-.25],.04,{ol:false});
 // 竹刀（綠竹節）
 {const a=B.hand(-1),M=HOLD(a.hp,-.35),m=x=>M.clone().multiply(x);
  a.add(cyl(.05,.05,.3,8),'#d9b46a',m(TM(0,-.15,0)));a.add(cyl(.12,.12,.05,12),'#3a3a4a',m(TM(0,.15,0)));
  for(let k=0;k<4;k++){a.add(cyl(.065,.065,.26,8),'#6fd05a',m(TM(0,.2+k*.27,0)));a.add(cyl(.078,.078,.035,8),'#4fa83f',m(TM(0,.2+k*.27,0)),{ol:false})}
  a.add(sph(.1,1.4,.5,.4,8),'#6fd05a',m(TM(.1,.6,0,0,0,-.6)),{ol:false})}
 return B.done(2.6)};
/* 14 狐狸巫女：橘狐狸、白上衣紅褲裙、三條蓬鬆尾巴、神樂鈴 */
G[14]=function(root,pivot,R){
 const OR='#ff9a4a',CR='#fff4e6';
 const B=biped(root,pivot,R,{c:'#ffffff',c2:'#ffffff',belly:false,hc:OR,ear:'fox',ec:OR,ei:CR,mz:'cat',nose:INK,ac:'#ffffff',hand:OR,fc:OR,ar:.22,eo:{lash:1},elev:.1});
 const {body,head,HC,HA,C,A}=B;
 const hk=new THREE.SphereGeometry(1,20,7,0,TAU,PI*.45,PI*.55);hk.scale(A[0]*1.03,A[1]*1.03,A[2]*1.03);body.add(hk,'#ff4a5a',TM(C[0],C[1],C[2]));
 body.add(tor(1,.05,TAU,6,26).rotateX(PI/2).scale(A[0]*1.02,1,A[2]*1.02),'#ff4a5a',TM(C[0],C[1]-.1,0),{ol:false});
 // 衣領（紅色 V 領邊）
 for(const s of[1,-1])on(body,box(.04,.5,.06),'#ff4a5a',C,A,[1,.35,s*.16],.01,{ol:false},TM(0,0,0,-s*.5,0,0));
 // 臉頰白毛
 on(head,sph(.3,.4,.6,1.4,14),CR,HC,HA,[1,-.38,0],-.1,{ol:false});
 // 頭上紅白蝴蝶結
 for(const z of[1,-1])head.at(sph(.13,.6,1,1.4,10),'#ff4a5a',HC[0]-.15,HC[1]+HA[1]*.9,z*.16,{rx:z*.5});
 head.at(sph(.07,1,1,1,8),'#ffffff',HC[0]-.15,HC[1]+HA[1]*.93,0);
 // 三條尾巴（扇形）
 const tail=Node(root,[-.6,.7,0]);
 [[-1.05,1.35,0,-.25],[-1.0,1.2,.5,.55],[-1.0,1.2,-.5,-.55]].forEach(q=>{tail.at(sph(.3,1,2.1,.95,14),OR,q[0],q[1],q[2],{rz:q[3]*0-.55,rx:q[3]});
  const tip=V3(q[0],q[1],q[2]).add(V3(-Math.sin(.55)*.55,Math.cos(.55)*.55,0).applyAxisAngle(V3(1,0,0),q[3]));tail.at(sph(.22,1,1.2,.9,12),CR,tip.x,tip.y,tip.z,{rx:q[3]})});
 tail.build();R.tail=tail.g;R.tailBase=0;
 // 神樂鈴
 staff(B.hand(-1),B.hand(-1).hp,1.0,'#d94a4a',(m,L)=>{[[0,0],[.1,.08],[-.1,.08],[0,.18],[.09,.26],[-.09,.26],[0,.36]].forEach(q=>B.hand(-1).add(sph(.07,1,1,1,10),GOLD,m(TM(q[0],L+q[1],0)),{glow:0}));
  for(const c of['#ff4a5a','#5ab0ff','#ffd23f'])B.hand(-1).add(box(.04,.4,.02),c,m(TM(c==='#5ab0ff'?.07:c==='#ffd23f'?-.07:0,L-.2,.03,0,0,c==='#5ab0ff'?-.3:c==='#ffd23f'?.3:0)),{ol:false})});
 return B.done(2.7)};
/* 15 松鼠國王：棕松鼠、超大捲尾、皇冠、紅披風白毛邊、橡果權杖 */
G[15]=function(root,pivot,R){
 const BR='#c8743a',CR='#ffe6c4';
 const B=biped(root,pivot,R,{c:BR,c2:CR,ear:'tuft',ei:'#ffc6a8',mz:'snout',mc:CR,nose:'#5a2a1a',HA:[.6,.54,.58]});
 const {body,head,HC,HA,C,A}=B;
 {const e=onEll(HC,HA,[1,-.52,0],.06);head.add(box(.05,.1,.1),'#ffffff',faceTo(e.p,e.n),{flat:1})}
 crown(head,TM(HC[0]-.06,HC[1]+HA[1]*.82,0,0,0,-.12),.22);
 // 紅披風＋白毛邊
 const cape=Node(root,[-.25,1.25,0],.035);
 {const sh=(rt,rb,h,y0)=>{const g=new THREE.CylinderGeometry(rt,rb,h,16,2,true,PI*1.15,PI*.7);g.translate(0,y0-h/2,0);return g};
  cape.add(sh(.55,.86,.95,1.3),'#d9304a',TM(.22,0,0));cape.add(flip(sh(.52,.83,.95,1.3)),'#a8203a',TM(.22,0,0),{ol:false});
  for(let k=0;k<9;k++){const a=PI*1.15+k/8*PI*.7;cape.at(sph(.08,1,1,1,8),'#ffffff',.22+Math.sin(a)*.87,.37,Math.cos(a)*.87,{ol:false})}
  for(let k=0;k<7;k++){const a=PI*1.15+k/6*PI*.7;cape.at(sph(.07,1,1,1,8),'#ffffff',.22+Math.sin(a)*.56,1.3,Math.cos(a)*.56,{ol:false})}}
 cape.build();addEx(R,(dt,t,s)=>{cape.g.rotation.z=-(s==='chase'?.35+Math.sin(t*14)*.1:.06+Math.sin(t*2)*.03)});
 // 超大捲尾
 const tail=Node(root,[-.6,.55,0]);
 ballTail(tail,[[-.62,.55,0],[-1.15,.9,0],[-1.25,1.7,0],[-.95,2.35,0],[-.55,2.45,0],[-.4,2.15,0]],.3,.24,[BR,'#d9874a'],9);
 tail.at(sph(.18,1,1,1,10),CR,-.48,2.25,0);tail.build();R.tail=tail.g;
 // 橡果權杖
 staff(B.hand(-1),B.hand(-1).hp,1.05,GOLD,(m,L)=>{const a=B.hand(-1);a.add(sph(.15,1,1.15,1,12),'#b0703a',m(TM(0,L+.05,0)));a.add(sph(.16,1,.55,1,12),'#6a3a1a',m(TM(0,L+.17,0)));a.add(cyl(.025,.02,.1,6),'#6a3a1a',m(TM(0,L+.22,0)),{ol:false})});
 return B.done(2.75)};
/* 16 猩猩大王：紫灰大猩猩、桃色臉肚、大手臂、葉子王冠、香蕉 */
G[16]=function(root,pivot,R){
 const FU='#7a6890',SK='#f2c8a8';
 const B=biped(root,pivot,R,{c:FU,c2:SK,A:[.86,.78,.76],C:[0,.92,0],HP:[0,1.5,0],HC:[.14,2.02,0],HA:[.6,.52,.58],ear:'small',ec:SK,ei:'#e8a888',mz:'none',ar:.28,hand:'#5a4a70',fc:'#5a4a70',elev:.18,spread:.38});
 const {body,head,HC,HA,C,A}=B;
 // 心形臉＋大鼻孔＋笑嘴
 on(head,sph(.5,.25,.78,1.05,16),SK,HC,HA,[1,-.05,0],-.12,{ol:false});
 on(head,sph(.18,.6,.6,1.1,12),SK,HC,HA,[1,-.3,0],-.02);
 for(const s of[1,-1])on(head,sph(.035,.6,1,1,6),INK,HC,HA,[1,-.27,s*.08],.06,{ol:false});
 openMouth(head,HC,HA,[1,-.5,0],.11,.03);
 head.at(sph(.5,.5,.18,1.1,14),FU,HC[0]+.38,HC[1]+.3,0);   // 眉骨
 // 葉子王冠
 for(let k=0;k<7;k++){const a=k/7*TAU;head.at(sph(.15,1.4,.45,.7,10),k%2?'#5fc46a':'#3fae5a',HC[0]-.05+Math.cos(a)*.42,HC[1]+HA[1]*.82,Math.sin(a)*.42,{ry:-a,rz:.6})}
 head.at(sph(.12,1,1,1,10),'#ffd23f',HC[0]+.35,HC[1]+HA[1]*.9,0);
 // 胸前金色獎章
 on(body,cyl(.15,.15,.05,16).rotateZ(PI/2),GOLD,C,A,[1,.35,0],0,{});
 on(body,starGeo(.1,.045,.04).rotateY(PI/2),'#ff7a3a',C,A,[1,.35,0],.04,{ol:false});
 // 香蕉
 {const a=B.hand(-1),p=a.hp;a.add(tube([[p[0],p[1],p[2]-.1],[p[0]+.35,p[1]+.25,p[2]-.25],[p[0]+.42,p[1]+.65,p[2]-.25],[p[0]+.25,p[1]+.95,p[2]-.15]],.12,14,8),'#ffe04a',TM());
  a.at(sph(.06,1,1,1,6),'#6a4a2a',p[0]+.25,p[1]+1.0,p[2]-.15,{ol:false})}
 return B.done(2.75)};
/* 17 鱷魚國王：綠鱷魚、長嘴圓牙、背刺、粗尾巴、皇冠＋寶珠權杖 */
G[17]=function(root,pivot,R){
 const GR='#5fbf5a',YE='#f4f0b0';
 const B=biped(root,pivot,R,{c:GR,c2:YE,mz:'long',mc:GR,snL:1.0,HC:[.05,1.9,0],HA:[.6,.5,.58],elev:.38,spread:.4,er:.13,fc:'#4fa84a'});
 const {body,head,HC,HA,C,A}=B;
 for(let k=0;k<4;k++){const e=onEll(C,A,[.96,-.55+k*.3,0],-.02);body.add(box(.03,.04,.6),'#d8d490',faceTo(e.p,e.n).multiply(TM(.0,0,0)),{ol:false})}
 spikes(body,C,A,[[-1,.6,0],[-1,.25,0],[-1,-.1,0]],'#3f9a4a',.22,.1);
 spikes(head,HC,HA,[[-.5,1,0],[-1,.5,0]],'#3f9a4a',.18,.08);
 for(const s of[1,-1])head.at(sph(.16,1,1,1,10),GR,HC[0]+.2,HC[1]+HA[1]*.55,s*.22);   // 眼睛凸起
 crown(head,TM(HC[0]-.15,HC[1]+HA[1]*.85,0,0,0,-.15),.2,'#4fe0ff');
 // 粗尾巴
 const tail=Node(root,[-.6,.55,0]);tail.add(tube([[-.55,.55,0],[-1.05,.38,0],[-1.5,.3,0],[-1.85,.42,0]],.24,16,10),GR,TM());
 tail.add(cone(.24,.4,10).rotateZ(PI/2),GR,TM(-1.82,.42,0),{ol:false});
 spikes(tail,[-1.2,.4,0],[.7,.24,.24],[[-.2,1,0],[.3,1,0],[-.6,1,0]],'#3f9a4a',.16,.08);tail.build();R.tail=tail.g;
 // 金項鍊
 body.add(tor(1,.045,TAU,6,24).rotateX(PI/2).scale(A[0]*.75,1,A[2]*.75),GOLD,TM(C[0]+.05,C[1]+A[1]*.62,0,0,0,-.2),{ol:false});
 on(body,sph(.08,1,1,1,8),'#ff3b6b',C,A,[1,.55,0],.03,{ol:false});
 staff(B.hand(-1),B.hand(-1).hp,1.1,GOLD,(m,L)=>{B.hand(-1).add(sph(.17,1,1,1,14),'#4fe0ff',m(TM(0,L+.1,0)),{glow:1});B.hand(-1).add(tor(.15,.03).rotateX(PI/2),GOLD,m(TM(0,L,0)),{ol:false})});
 return B.done(2.6)};
/* 18 老鷹酋長：棕身白頭、黃色勾嘴、彩色羽毛頭冠、翅膀手、黃爪 */
G[18]=function(root,pivot,R){
 const BR='#8a5a3a',BR2='#6e452b';
 const B=biped(root,pivot,R,{c:BR,c2:'#f2e2c8',hc:'#ffffff',mz:'hook',beak:'#ffc23a',beak2:'#e89a1c',arms:false,feet:false,HA:[.58,.54,.56],elev:.2,spread:.42,eo:{pupil:'#3a2010'}});
 const {body,head,HC,HA,C,A,par}=B;
 // 白頭到脖子
 body.at(sph(1,.52,.25,.5,14),'#ffffff',C[0]+.05,C[1]+A[1]*.78,0);
 // 羽毛頭冠：彩色珠帶＋扇形羽毛
 head.add(tor(1,.06,TAU,6,24).rotateX(PI/2).scale(HA[0]*1.02,1,HA[2]*1.02),'#ff5a4a',TM(HC[0],HC[1]+.2,0,0,0,.15));
 for(let k=0;k<5;k++){const e=onEll([HC[0],HC[1]+.2,0],[HA[0]*1.02,.01,HA[2]*1.02],[1,0,(k-2)*.35]);head.at(sph(.05,1,1,1,6),['#4fc3ff','#ffd23f','#5fd07a','#ffd23f','#4fc3ff'][k],e.p[0],e.p[1],e.p[2],{ol:false})}
 const FC=['#ff5a4a','#ffd23f','#4fc3ff','#5fd07a','#ff9a3a','#4fc3ff','#ffd23f'];
 for(let k=0;k<7;k++){const a=(k-3)*.32;const x=HC[0]-.28,y=HC[1]+.5;const M=TM(x,y,Math.sin(a)*.35,a*1.1,0,.25);
  head.add(sph(.1,1,3.6,.38,10).translate(0,.3,0),'#ffffff',M);head.add(sph(.08,1,1.6,.42,8).translate(0,.55,0),FC[k],M.clone(),{ol:false})}
 // 翅膀手（拍動）
 for(const s of[1,-1])wing(par,R,s,[0,1.25,A[2]*.85],[[-.05,.9,A[2]+.12,.28,.9,1.9,.35,BR,.12],[-.12,.55,A[2]+.15,.18,1,1.6,.3,BR2,.12,.3]],-.05);
 // 黃爪腳
 for(const s of[1,-1]){const L=Node(pivot,[0,.35,s*.32],.035);L.add(cyl(.07,.07,.35,8),'#ffc23a',TM(0,0,s*.32));
  [[.2,0],[.17,.5],[.17,-.5],[-.12,PI]].forEach(q=>L.at(sph(.07,1,.6,1,8).translate(q[0]*.7,0,0),'#ffc23a',0,.05,s*.32,{ry:q[1]}));L.build();L.ph=s>0?0:PI;R.legs.push(L)}
 // 尾羽
 const tail=Node(root,[-.6,.6,0]);[[-.95,.5,0],[-.9,.5,.2],[-.9,.5,-.2]].forEach((q,i)=>tail.at(sph(.14,2.2,.35,1,10),i?BR2:'#ffffff',q[0],q[1],q[2],{rz:.4,ry:q[2]*2}));tail.build();R.tail=tail.g;
 return B.done(3.1)};
/* 19 長頸鹿巨人：黃底咖啡斑、超長脖子、小角、綠葉圍巾 */
G[19]=function(root,pivot,R){
 const YE='#ffd25a',SP='#c8843a';
 const B=quad(root,pivot,R,{c:YE,c2:'#fff0c8',C:[-.15,1.45,0],A:[.92,.58,.56],LL:1.5,neck:false,HP:[.55,1.55,0],HC:[1.05,3.25,0],HA:[.42,.38,.38],sc:'#fff0c8',nos:'#8a5a3a',hoof:'#6a3a1a',ear:'small',elev:.25,spread:.55,er:.12});
 const {body,head,HC,HA,C,A}=B;
 [[.3,.5,.75],[-.3,.6,.7],[-.6,.2,.8],[.1,.1,.95],[-.1,.85,.4],[.4,.3,-.8],[-.4,.5,-.75],[-.7,.1,-.7],[.0,.0,-.95]].forEach(d=>on(body,sph(.17,.2,.8,1,10),SP,C,A,d,-.02,{ol:false}));
 // 長脖子（頭節點上，會點頭）
 head.add(tube([[.55,1.6,0],[.78,2.2,0],[.92,2.8,0],[1.0,3.1,0]],.2,16,10),YE,TM());
 [[.68,1.95],[.82,2.45],[.93,2.85]].forEach((q,i)=>{for(const s of[1,-1])head.at(sph(.11,.5,.9,1,8),SP,q[0]+.03,q[1],s*.17,{ol:false})});
 // 鬃毛
 for(let k=0;k<6;k++)head.at(sph(.07,1,1,1,8),'#a8642a',.55+k*.08-.18,1.85+k*.25,0,{ol:false});
 // 小角
 for(const s of[1,-1]){head.add(cyl(.05,.05,.28,8),YE,TM(HC[0]-.12,HC[1]+HA[1]*.7,s*.14,s*.2,0,.15));head.at(sph(.07,1,1,1,8),'#8a5a3a',HC[0]-.16,HC[1]+HA[1]*.7+.3,s*.2)}
 // 綠葉圍巾（脖子底）
 head.add(tor(.27,.09,TAU,6,18).rotateX(PI/2),'#5fc46a',TM(.62,1.75,0,0,0,-.35));
 for(const z of[1,-1])head.at(sph(.14,1.4,.45,.7,10),'#3fae5a',.85,1.65,z*.18,{rz:-.8,rx:z*.4});
 const tail=Node(root,[-1.0,1.6,0]);tail.add(tube([[-1.0,1.6,0],[-1.2,1.3,0],[-1.25,1.0,0]],.05,8,6),YE,TM());tail.at(sph(.1,1,1.5,1,8),'#8a5a3a',-1.25,.95,0);tail.build();R.tail=tail.g;
 return B.done(3.85)};
/* 20 螃蟹將軍：紅螃蟹、大鉗子、將軍頭盔＋紅纓、六隻腳 */
G[20]=function(root,pivot,R){
 const RD='#ff5a3a',RD2='#e0442a',LT='#ffd0b0';
 const body=Node(root);const C=[0,.85,0],A=[.85,.6,.78];
 body.at(sph(1,A[0],A[1],A[2],22),RD,C[0],C[1],C[2]);
 body.at(sph(1,A[0]*.85,A[1]*.5,A[2]*.85,16),LT,C[0]+.05,C[1]-A[1]*.45,0,{ol:false});
 [[-.2,.85,.4],[-.2,.85,-.4],[-.5,.7,0],[.1,.95,0]].forEach(d=>on(body,sph(.08,.4,1,1,8),'#ffb08a',C,A,d,0,{ol:false}));
 blush(body,C,A,BLUSH,[.85,-.05,.55],.12);smile(body,C,A,[1,-.25,0],.12);
 // 將軍頭盔
 const HM=[-.05,C[1]+A[1]*.78,0];
 const hel=new THREE.SphereGeometry(1,18,7,0,TAU,0,PI*.5);hel.scale(.48,.36,.48);body.add(hel,'#4a6ad8',TM(HM[0],HM[1],0));
 body.add(tor(.48,.05,TAU,6,22).rotateX(PI/2),GOLD,TM(HM[0],HM[1],0),{ol:false});
 body.add(cyl(.05,.04,.25,8),GOLD,TM(HM[0],HM[1]+.32,0));
 [[0,.65,0,.16],[-.15,.6,0,.13],[-.28,.52,0,.11]].forEach(q=>body.at(sph(q[3],1.2,1,.7,10),'#ff3b4b',HM[0]+q[0],HM[1]+q[1],0));
 body.add(starGeo(.13,.06,.04).rotateY(PI/2),GOLD,TM(HM[0]+.47,HM[1]+.12,0),{glow:1,ol:false});
 body.build();
 R.eyes=Eyes(root,[0,0,0],C,A,.45,.38,.15);
 // 六隻腳
 for(const s of[1,-1])for(let gI=0;gI<2;gI++){const L=Node(pivot,[0,.65,s*.6],.035);
  [-.45,-.05,.35].forEach((x,i)=>{if((i+(s>0?0:1))%2!==gI)return;L.add(tube([[x,.7,s*.6],[x-.05,.75,s*1.05],[x-.1,.0,s*1.2]],.075,10,6),RD2,TM());L.at(sph(.08,1,1,1,8),RD2,x-.1,.03,s*1.2)});
  L.build();L.ph=gI?PI:0;L.amp=.5;R.legs.push(L)}
 // 大鉗子
 for(const s of[1,-1]){const c=Node(root,[.55,.85,s*.6],.045);
  c.add(tube([[.55,.85,s*.6],[.95,.95,s*.95],[1.3,1.0,s*.95]],.11,10,8),RD,TM());
  c.at(sph(.34,1.15,.9,.85,16),RD,1.45,1.05,s*.95);c.build();
  const top=Node(c.g,[0,0,0],.04);top.at(sph(.14,2.0,.6,.75,12),RD,.28,.1,0,{rz:.25});top.build();top.g.position.set(1.62-.55,1.12-.85,s*.95-s*.6);
  const bot=Node(c.g,[0,0,0],.04);bot.at(sph(.11,1.8,.5,.65,12),RD2,.24,-.06,0,{rz:-.2});bot.build();bot.g.position.set(1.62-.55,.98-.85,s*.95-s*.6);
  R.claws.push({g:c.g,top:top.g,bot:bot.g})}
 return 2.35};
/* 21 海象長老：灰棕大海象、白長牙、鬍鬚墊、白眉毛、毛線帽、拐杖 */
G[21]=function(root,pivot,R){
 const BR='#b8947e',LT='#f2dccb';
 const B=biped(root,pivot,R,{c:BR,c2:LT,A:[.9,.82,.8],C:[0,.9,0],HP:[0,1.4,0],HC:[.2,1.92,0],HA:[.62,.54,.6],mz:'none',ac:BR,ar:.22,fc:'#9a7a66',elev:.2,spread:.4});
 const {body,head,HC,HA,C,A}=B;
 for(const s of[1,-1]){on(head,sph(.22,.8,.75,1,12),LT,HC,HA,[1,-.3,s*.22],-.06);
  for(let k=0;k<3;k++)on(head,sph(.025,1,1,1,6),'#8a6a5a',HC,HA,[1,-.27-k*.06,s*(.2+k*.06)],.1,{ol:false});
  const e=onEll(HC,HA,[1,-.5,s*.2],-.05);head.add(cone(.085,.55,10).rotateZ(PI-.15),'#ffffff',TM(e.p[0]+.14,e.p[1]+.02,e.p[2]))
  // 白長眉
  ;const b=onEll(HC,HA,[1,.42,s*.42],.0);head.at(sph(.11,1.4,.5,1.6,10),'#ffffff',b.p[0],b.p[1],b.p[2],{rx:s*.6})}
 on(head,sph(.09,1,.8,1.2,10),'#6a4a3a',HC,HA,[1,-.15,0],.04,{ol:false});
 // 藍毛線帽＋毛球
 const hat=new THREE.SphereGeometry(1,18,6,0,TAU,0,PI*.42);hat.scale(HA[0]*1.06,HA[1]*1.1,HA[2]*1.06);head.add(hat,'#4a8ae8',TM(HC[0]-.03,HC[1],0,0,0,.15));
 head.add(tor(1,.07,TAU,6,24).rotateX(PI/2).scale(HA[0]*.86,1,HA[2]*.86),'#ffffff',TM(HC[0]+.06,HC[1]+HA[1]*.55,0,0,0,.15),{ol:false});
 head.at(sph(.15,1,1,1,12),'#ffffff',HC[0]-.12,HC[1]+HA[1]*1.12,0);
 // 鰭狀手腳
 B.arms.forEach(a=>a.at(sph(.2,1.3,.4,1,10),'#9a7a66',.2,C[1]-.3,a.s*(A[2]+.12)));
 // 木頭拐杖（彎頭）
 {const a=B.hand(-1),p=a.hp;a.add(cyl(.05,.05,1.15,8),'#a8703a',TM(p[0]+.15,p[1]-1.0+.35,p[2]));a.add(tor(.13,.05,PI,6,12).rotateZ(0),'#a8703a',TM(p[0]+.02,p[1]+.5,p[2],0,0,0))}
 return B.done(2.75)};
/* 22 北極熊將軍：白熊、藍色將軍頭盔＋金星、藍披肩、冰晶劍、勳章 */
G[22]=function(root,pivot,R){
 const W='#f8fbff',W2='#e3eefb',BL='#3f6ad8';
 const B=biped(root,pivot,R,{c:W,c2:W2,ear:'round',ei:'#c8d8ee',mz:'snout',mc:W2,nose:'#2a3050',ac:W,fc:W2,A:[.78,.74,.7]});
 const {body,head,HC,HA,C,A}=B;
 const hel=new THREE.SphereGeometry(1,20,7,0,TAU,0,PI*.4);hel.scale(HA[0]*1.08,HA[1]*1.12,HA[2]*1.08);head.add(hel,BL,TM(HC[0]-.04,HC[1],0,0,0,.18));
 head.add(tor(1,.06,TAU,6,24).rotateX(PI/2).scale(HA[0]*.86,1,HA[2]*.86),GOLD,TM(HC[0]+.06,HC[1]+HA[1]*.6,0,0,0,.18),{ol:false});
 {const e=onEll([HC[0]-.04,HC[1],0],[HA[0]*1.08,HA[1]*1.12,HA[2]*1.08],[1,.95,0],.02);head.add(starGeo(.15,.07,.04).rotateY(PI/2),GOLD,TM(e.p[0]+.12,e.p[1]-.02,0,0,0,-.5),{glow:1,ol:false})}
 head.add(cyl(.04,.03,.2,8),GOLD,TM(HC[0]-.12,HC[1]+HA[1]*1.1,0,0,0,.18));
 [[0,.32,.13],[-.12,.28,.11],[-.22,.2,.09]].forEach(q=>head.at(sph(q[2],1.3,1,.7,10),'#7ad0ff',HC[0]-.14+q[0],HC[1]+HA[1]*1.1+q[1]-.05,0));
 // 藍披肩＋金肩章＋勳章
 body.add(tor(1,.12,TAU,6,24).rotateX(PI/2).scale(A[0]*.72,1,A[2]*.72),BL,TM(C[0],C[1]+A[1]*.68,0),{ol:false});
 for(const s of[1,-1])body.at(sph(.18,1,.4,1,12),GOLD,0,C[1]+A[1]*.62,s*A[2]*.85);
 [['#ff5a5a',-.12],['#4fc3ff',.12]].forEach(q=>{on(body,cyl(.08,.08,.04,12).rotateZ(PI/2),GOLD,C,A,[1,.2,q[1]-.15],0);on(body,box(.02,.12,.09),q[0],C,A,[1,.34,q[1]-.15],.02,{ol:false})});
 sword(B.hand(-1),B.hand(-1).hp,{len:1.0,col:'#9fe8ff',guard:'#4a8ae8',glow:1});
 return B.done(2.75)};
/* 23 雷鳥巨神：黃色大鳥坐在雷雲上、藍色大翅膀、閃電羽冠、電光閃爍 */
G[23]=function(root,pivot,R){
 const YE='#ffb43a',BL='#4a7aff',BL2='#7ab0ff';// R5 AD：黃＋閃電＋紅腮易聯想電氣鼠 → 改暖金橘、拿掉腮紅
 const B=biped(root,pivot,R,{float:.55,fa:.14,c:YE,c2:'#fff4b8',hc:YE,blush:false,mz:'beak',beak:'#ff8a2a',beak2:'#e86a1c',arms:false,feet:false,A:[.72,.7,.66],HP:[.05,1.4,0],HC:[.15,1.92,0],HA:[.55,.5,.52],elev:.2,spread:.42,eo:{pupil:'#1a2a6a'}});
 const {body,head,HC,HA,C,A,par}=B;
 // 閃電羽冠
 const bolt=new THREE.Shape();[[0,.5],[.24,.5],[.08,.12],[.28,.12],[-.12,-.55],[.0,-.05],[-.18,-.05]].forEach((p,i)=>i?bolt.lineTo(p[0],p[1]):bolt.moveTo(p[0],p[1]));
 const bg=new THREE.ExtrudeGeometry(bolt,{depth:.12,bevelEnabled:false});bg.translate(0,0,-.06);
 [[0,0,0],[-.2,-.08,.2],[-.2,-.08,-.2]].forEach((q,i)=>head.add(bg.clone().scale(i?.7:1,i?.7:1,1),i?BL2:BL,TM(HC[0]-.15+q[0],HC[1]+HA[1]+.35+q[1],q[2],q[2]*1.5,0,.35),{glow:i?0:1}));
 // 雷雲座（灰藍雲朵）
 const cloud=Node(par);[[0,.05,0,.55],[.5,.1,.3,.4],[-.5,.1,.3,.42],[.45,.08,-.35,.42],[-.45,.05,-.35,.4],[0,.12,.55,.38],[0,.12,-.55,.38],[.0,.25,0,.45]].forEach(q=>cloud.at(sph(q[3],1,.7,1,12),'#8a9ab8',q[0],q[1]-.05,q[2]));
 [[.55,-.12,0],[-.2,-.15,.4]].forEach(q=>cloud.add(bg.clone().scale(.5,.5,.6),YE,TM(q[0],q[1]-.15,q[2],0,0,.2),{glow:1,ol:false}));cloud.build();
 // 大翅膀
 for(const s of[1,-1])wing(par,R,s,[-.05,1.2,A[2]*.8],[[-.1,1.35,A[2]+.45,.5,.8,.45,1.4,BL,.3],[-.25,1.15,A[2]+.85,.36,.9,.35,1.25,BL2,.3],[-.05,1.0,A[2]+.3,.32,1.0,.4,1.2,YE,.3]],-.25);
 // 鋸齒尾羽
 const tail=Node(par,[-.6,.8,0]);[[-.95,.9,0,.6],[-.9,.8,.25,.3],[-.9,.8,-.25,.9]].forEach(q=>tail.add(bg.clone().scale(.75,.75,.8),BL,TM(q[0],q[1],q[2],0,0,PI/2+q[3]*.3)));tail.build();R.tail=tail.g;
 // 電光
 const zap=halo('rgba(120,200,255,.9)',2.6);zap.position.set(0,1.2,0);par.add(zap);
 addEx(R,(dt,t,s)=>{const k=s==='chase'?(Math.sin(t*40)>.2?1:.25):s==='sleep'?.25:.45+.25*Math.sin(t*5);zap.material.opacity=k;zap.scale.setScalar(2+1.2*k)});
 return B.done(3.3)};
/* 24 太空兔艦長：白兔、太空衣（橘條紋）、頭戴耳機天線、背噴射背包、胡蘿蔔火箭 */
G[24]=function(root,pivot,R){
 const SU='#e9f0ff',OR='#ff8a3a';
 const B=biped(root,pivot,R,{c:SU,c2:'#ffffff',belly:false,hc:'#ffffff',ear:'long',ec:'#ffffff',ei:'#ffb6c8',mz:'cat',nose:'#ff7fa8',ac:SU,hand:OR,fc:OR,sole:'#ffffff',eo:{lash:1}});
 const {body,head,HC,HA,C,A}=B;
 // 太空衣：胸前控制面板＋條紋＋領圈
 on(body,box(.06,.36,.48),'#5a6a9a',C,A,[1,.05,0],-.01,{});
 ['#ff5a5a','#ffd23f','#5ee07a'].forEach((c,i)=>on(body,sph(.045,.6,1,1,8),c,C,A,[1,.1,(i-1)*.22],.04,{glow:1,ol:false}));
 body.add(tor(1,.05,TAU,6,26).rotateX(PI/2).scale(A[0]*1.01,1,A[2]*1.01),OR,TM(C[0],C[1]-.25,0),{ol:false});
 body.add(tor(.44,.09,TAU,6,22).rotateX(PI/2),'#c8d0e8',TM(.02,C[1]+A[1]*.86,0));
 on(body,starGeo(.12,.055,.04).rotateY(PI/2),GOLD,C,A,[1,.4,-.42],.02,{glow:1,ol:false});
 // 耳機＋天線
 for(const s of[1,-1])head.add(cyl(.15,.15,.12,14).rotateX(PI/2),'#5a6a9a',TM(HC[0]-.05,HC[1]+.05,s*HA[2]*.98));
 head.add(cyl(.02,.02,.4,6),'#5a6a9a',TM(HC[0]-.05,HC[1]+.05,-HA[2]-.04,-.3,0,0),{ol:false});
 head.at(sph(.07,1,1,1,8),'#ff5a5a',HC[0]-.05,HC[1]+.45,-HA[2]-.16,{glow:1,ol:false});
 head.add(tor(.06,.012,PI,6,10).rotateY(PI/2).rotateX(PI/2),'#5a6a9a',TM(HC[0]+.3,HC[1]-.15,-HA[2]+.08),{ol:false});
 // 噴射背包
 for(const z of[1,-1]){body.add(cyl(.15,.15,.6,12),'#c8d0e8',TM(-A[0]-.05,C[1]-.25,z*.2));body.add(cone(.14,.15,12).rotateZ(PI),'#5a6a9a',TM(-A[0]-.05,C[1]-.25,z*.2),{ol:false});
  body.add(cone(.1,.32,10).rotateZ(PI),'#ffb02a',TM(-A[0]-.05,C[1]-.3,z*.2),{glow:1,ol:false})}
 // 胡蘿蔔火箭
 {const a=B.hand(-1),M=HOLD(a.hp,-.4),m=x=>M.clone().multiply(x);a.add(cone(.14,.75,12),OR,m(TM(0,-.1,0)));a.add(cyl(.14,.14,.05,12),'#e86a1c',m(TM(0,.1,0)),{ol:false});
  for(const r of[-.5,0,.5])a.add(sph(.06,1,2.4,.5,8),'#5fd07a',m(TM(0,-.2,0,0,r*2,PI+r)),{ol:false})}
 return B.done(3.0)};
/* 25 火星章魚：橘紅圓頭、八隻捲捲觸手、頭頂小飛碟帽、發光天線 */
G[25]=function(root,pivot,R){
 const OR='#ff7a5a',OR2='#ff9f7a',TA='#ff6a3a',TB='#ff8040';
 const F=floater(root,R,.35,.15,2.4);
 const body=Node(F,[0,.9,0]);const C=[0,1.45,0],A=[.82,.8,.78];
 body.at(sph(1,A[0],A[1],A[2],24),OR,C[0],C[1],C[2]);
 [[-.3,.7,.6,.12],[-.6,.4,-.5,.14],[.1,.85,-.4,.1],[-.75,.3,.3,.1],[.2,.6,.75,.09]].forEach(d=>on(body,sph(d[3],.25,1,1,10),'#ffb08a',C,A,[d[0],d[1],d[2]],0,{ol:false}));
 blush(body,C,A,'#ff4a8a',[.85,-.25,.58],.12);openMouth(body,C,A,[1,-.45,0],.11);
 // 小飛碟帽
 const UC=[-.02,C[1]+A[1]+.0,0];
 body.add(cyl(.55,.62,.1,24),'#b8c0d8',TM(UC[0],UC[1],0,0,0,-.18));body.add(cyl(.62,.5,.08,24),'#8a94b8',TM(UC[0]+.01,UC[1]-.06,0,0,0,-.18),{ol:false});
 body.add(new THREE.SphereGeometry(.3,16,8,0,TAU,0,PI/2),'#7af0ff',TM(UC[0]+.02,UC[1]+.08,0,0,0,-.18),{glow:1});
 for(let k=0;k<6;k++){const a=k/6*TAU;body.at(sph(.05,1,1,1,8),k%2?'#ffd23f':'#7aff8a',UC[0]+Math.cos(a)*.56+.01,UC[1]+.02-Math.cos(a)*.1,Math.sin(a)*.56,{glow:1,ol:false})}
 // 天線
 for(const s of[1,-1]){body.add(tube([[UC[0]-.1,UC[1]+.1,s*.25],[UC[0]-.15,UC[1]+.4,s*.4],[UC[0]-.05,UC[1]+.55,s*.5]],.025,8,5),'#8a94b8',TM(),{ol:false});body.at(sph(.08,1,1,1,8),'#7aff8a',UC[0]-.05,UC[1]+.58,s*.5,{glow:1})}
 body.build();R.head=body.g;
 R.eyes=Eyes(body.g,[0,.9,0],C,A,.1,.4,.17);
 // 八隻觸手（擺動）
 for(let k=0;k<8;k++){const a=k/8*TAU+PI/8,ca=Math.cos(a),sa=Math.sin(a);const L=Node(F,[ca*.45,.9,sa*.45],.035);
  const pts=[[ca*.45,.9,sa*.45],[ca*.75,.5,sa*.75],[ca*1.05,.25,sa*1.05],[ca*1.25,.35,sa*1.25],[ca*1.15,.5,sa*1.15]];
  L.add(tube(pts,.13,14,8),k%2?TA:TB,TM());L.at(sph(.13,1,1,1,8),k%2?TA:TB,pts[0][0],pts[0][1],pts[0][2],{ol:false});
  for(let j=1;j<3;j++)L.at(sph(.045,1,1,1,6),'#ffd8c8',pts[j][0]*1.0,pts[j][1]-.1,pts[j][2]*1.0,{ol:false});
  L.build();L.ph=k*.8;L.amp=.35;R.legs.push(L)}
 return 3.05};
/* 26 星環水母：粉紫水母傘、土星環繞著轉、飄飄觸手、發光 */
G[26]=function(root,pivot,R){
 const PK='#ff9ad8',PK2='#ffd0ee',PU='#b9a2ff';
 const C=[0,1.3,0],A=[.85,.72,.85];
 const bell=new THREE.SphereGeometry(1,24,10,0,TAU,0,PI*.62);bell.scale(A[0],A[1],A[2]);
 const B=blob(root,pivot,R,{c:PK,C,A,geo:bell,float:.9,fa:.22,elev:-.05,spread:.42,er:.15,eo:{lash:1},bd:[.85,-.32,.55]});
 const F=B.par,body=B.body;
 // 傘緣荷葉邊＋斑點
 for(let k=0;k<12;k++){const a=k/12*TAU;body.at(sph(.17,1,.6,1,10),k%2?PK:PK2,Math.cos(a)*A[0]*.86,C[1]+Math.cos(PI*.62)*A[1]-.02,Math.sin(a)*A[2]*.86,{ry:-a})}
 [[-.4,.8,.4],[-.5,.6,-.5],[.0,.95,0],[-.8,.4,0],[.2,.75,.6],[.2,.75,-.6]].forEach(d=>on(body,sph(.09,.3,1,1,8),'#ffffff',C,A,d,0,{glow:1,ol:false}));
 smile(body,C,A,[1,-.28,0],.1,MOUTH,.01);
 // 內光
 const gl=halo('rgba(255,140,220,.7)',3.2);gl.position.set(0,1.2,0);F.add(gl);
 // 觸手（6 條飄帶＋中間 4 條荷葉）
 for(let k=0;k<8;k++){const a=k/8*TAU+.2,ca=Math.cos(a),sa=Math.sin(a),r=.55;const L=Node(F,[ca*r,.95,sa*r],.03);
  const pts=[[ca*r,.95,sa*r],[ca*r*1.05+.05,.6,sa*r*1.05],[ca*r*.95-.05,.25,sa*r*.95],[ca*r*1.1,-.1,sa*r*1.1]];
  L.add(tube(pts,.06,12,6),k%2?PU:PK,TM());L.at(sph(.08,1,1,1,8),k%2?PK2:'#fff0a8',pts[3][0],pts[3][1],pts[3][2],{ol:false});L.build();L.ph=k*.9;L.amp=.25;R.legs.push(L)}
 // 土星環（會轉）
 const RY=1.62;const ring=Node(F,[0,RY,0],.03);ring.add(tor(1.1,.07,TAU,8,40).rotateX(PI/2),'#ffe07a',TM(0,RY,0));ring.add(tor(1.3,.04,TAU,6,40).rotateX(PI/2),PU,TM(0,RY,0),{ol:false});
 for(let k=0;k<3;k++){const a=k/3*TAU;ring.add(starGeo(.12,.055,.05).rotateX(PI/2),'#fff6c0',TM(Math.cos(a)*1.1,RY+.08,Math.sin(a)*1.1),{glow:1,ol:false})}
 ring.build();ring.g.rotation.z=.18;ring.g.rotation.x=.1;
 addEx(R,(dt,t,s)=>{ring.g.rotation.y+=dt*(s==='chase'?3.5:s==='sleep'?.3:1);gl.material.opacity=.5+.3*Math.sin(t*(s==='chase'?9:2))});
 const top=B.done(2.6);return top+.9};
/* 27 黑洞貓頭鷹：深紫貓頭鷹、肚子上是發光銀河漩渦、金色大眼框、角羽、繞身星星 */
G[27]=function(root,pivot,R){
 const PU='#7c68d8',PU2='#a08ef0',DKP='#1a1035';
 const B=blob(root,pivot,R,{c:PU,C:[0,1.15,0],A:[.82,.95,.78],elev:.42,spread:.4,er:.2,eo:{pupil:'#2a1050'},bd:[.85,.18,.62]});
 const {body,C,A}=B;
 // 臉盤（兩圈金框）
 for(const s of[1,-1]){on(body,sph(.32,.18,1,1,16),PU2,C,A,[1,.42,s*.4],-.06,{ol:false});on(body,tor(.27,.035,TAU,6,20).rotateY(PI/2),GOLD,C,A,[1,.42,s*.4],.03,{ol:false})}
 on(body,cone(.1,.22,8).rotateZ(PI),'#ffc23a',C,A,[1,.25,0],-.02,{});
 // 角羽
 for(const s of[1,-1])body.add(cone(.16,.5,8),PU,TM(.05,C[1]+A[1]*.85,s*.42,s*.45,0,-.1));
 // 銀河漩渦肚
 const BG=onEll(C,A,[1,-.35,0],-.04);const Fb=faceTo(BG.p,BG.n);
 body.add(disc(.45,24),DKP,Fb.clone(),{flat:1});
 body.add(tor(.34,.05,TAU,6,28).rotateY(PI/2),'#ff9aff',Fb.clone().multiply(TM(.015,0,0)),{glow:1,ol:false});
 body.add(tor(.22,.04,TAU*.8,6,22).rotateY(PI/2),'#a07aff',Fb.clone().multiply(TM(.02,0,0,.6,0,0)),{glow:1,ol:false});
 body.add(disc(.1,12),'#ffffff',Fb.clone().multiply(TM(.025,0,0)),{glow:1,ol:false});
 [[-.4,.7,.6],[-.6,.3,-.7],[-.8,.5,.1],[.1,.85,.5]].forEach(d=>on(body,starGeo(.08,.035,.03).rotateY(PI/2),'#fff6c0',C,A,d,0,{glow:1,ol:false}));
 // 翅膀
 for(const s of[1,-1])wing(root,R,s,[-.05,1.5,A[2]*.8],[[-.1,1.1,A[2]+.05,.36,.7,1.7,.32,PU2],[-.15,.75,A[2]+.08,.2,.8,1.5,.3,PU]],0);
 // 黃爪
 for(const s of[1,-1]){const L=Node(pivot,[0,.2,s*.3],.035);for(const r of[-.5,0,.5])L.at(sph(.07,1.6,.6,.8,8),'#ffc23a',.12,.1,s*.3,{ry:r});L.build();L.mode='step';L.bx=0;L.by=.2;L.ph=s>0?0:PI;R.legs.push(L)}
 // 繞身小星星（像被黑洞吸引）
 const orb=new THREE.Group();orb.position.y=1.2;root.add(orb);
 const st=[0,1,2,3].map(i=>{const s=textSprite('✦',['#fff6c0','#ff9aff','#9fe3ff','#fff6c0'][i],'#5a3aa8',.45);orb.add(s);return s});
 const gl=halo('rgba(170,120,255,.55)',3);gl.position.set(.6,.9,0);root.add(gl);
 addEx(R,(dt,t,s)=>{const sp=s==='chase'?4:s==='sleep'?.4:1.2;st.forEach((q,i)=>{const a=t*sp+i/4*TAU;q.position.set(Math.cos(a)*1.25,Math.sin(a*2)*.25,Math.sin(a)*1.25);const k=.6+.4*Math.sin(t*4+i);q.scale.set(.4*k*q.userData.ar,.4*k,1)});gl.material.opacity=.5+.25*Math.sin(t*3)});
 return B.done(2.45)};
/* 28 暴龍爺爺：綠色暴龍、大頭寬嘴、小短手、圓眼鏡、白鬍子、拐杖 */
G[28]=function(root,pivot,R){
 const GR='#7ccf6a',YE='#f0f0b0',ORS='#ffa04a';
 const B=biped(root,pivot,R,{c:GR,c2:YE,A:[.78,.75,.7],HP:[.15,1.4,0],HC:[.4,1.98,0],HA:[.7,.55,.6],mz:'none',ar:.13,fc:'#5fae4f',elev:.28,spread:.4,er:.13});
 const {body,head,HC,HA,C,A}=B;
 // 大嘴＋小牙
 openMouth(head,HC,HA,[1,-.35,0],.17,.01);
 for(const s of[1,-1]){const e=onEll(HC,HA,[1,-.22,s*.25],.02);head.add(cone(.04,.09,6).rotateZ(PI),WH,TM(e.p[0],e.p[1],e.p[2]),{ol:false});on(head,sph(.035,1,1,1,6),'#3a6a30',HC,HA,[1,.0,s*.12],.03,{ol:false})}
 // 白鬍子
 for(const s of[1,-1])on(head,sph(.14,.5,.6,1.5,10),'#ffffff',HC,HA,[1,-.15,s*.2],.0,{},TM(0,0,0,s*.4,0,0));
 // 圓眼鏡
 for(const s of[1,-1])on(head,tor(.16,.025,TAU,6,20).rotateY(PI/2),'#8a5a2a',HC,HA,[1,.28,s*.4],.04,{ol:false});
 on(head,box(.025,.025,.18),'#8a5a2a',HC,HA,[1,.32,0],.05,{ol:false});
 // 白眉
 for(const s of[1,-1])on(head,sph(.1,.5,.45,1.5,8),'#ffffff',HC,HA,[1,.6,s*.4],.0,{ol:false});
 // 背上圓刺
 spikes(body,C,A,[[-1,.5,0],[-1,.1,0]],ORS,.22,.12);spikes(head,HC,HA,[[-.7,.8,0],[-1,.3,0],[0,1,0]],ORS,.2,.11);
 // 粗尾巴
 const tail=Node(root,[-.6,.6,0]);tail.add(tube([[-.55,.65,0],[-1.05,.45,0],[-1.5,.32,0],[-1.8,.35,0]],.22,16,10),GR,TM());tail.at(sph(.12,1,1,1,8),GR,-1.85,.35,0,{ol:false});
 spikes(tail,[-1.1,.45,0],[.7,.22,.22],[[0,1,0],[-.5,1,0]],ORS,.16,.09);tail.build();R.tail=tail.g;
 // 拐杖
 {const a=B.hand(-1),p=a.hp;a.add(cyl(.05,.05,1.05,8),'#a8703a',TM(p[0]+.1,p[1]-.95+.35,p[2]-.05));a.add(tor(.12,.05,PI,6,12),'#a8703a',TM(p[0]-.02,p[1]+.45,p[2]-.05))}
 return B.done(2.75)};
/* 29 石獅守護神：米灰石獅、一圈圓捲鬃毛、紅彩帶金鈴、腳踩繡球 */
G[29]=function(root,pivot,R){
 const ST='#d6cbb5',ST2='#efe6d2',MN='#a8977a';
 const B=biped(root,pivot,R,{c:ST,c2:ST2,ear:'small',ei:'#c8b89a',mz:'snout',mc:ST2,nose:'#7a5a4a',HC:[.12,1.92,0],HA:[.6,.55,.58],ar:.22,fc:ST2,elev:.18});
 const {body,head,HC,HA,C,A}=B;
 // 圓捲鬃毛
 for(let ring=0;ring<2;ring++)for(let k=0;k<(ring?7:10);k++){const a=k/(ring?7:10)*PI*1.6-PI*.8+(ring?.2:0);const d=[-.35-ring*.4,Math.cos(a)*.9,Math.sin(a)*.9];const e=onEll(HC,HA,d,.02);head.at(sph(ring?.16:.19,1,1,1,10),ring?MN:'#b8a688',e.p[0],e.p[1],e.p[2])}
 for(const s of[1,-1])on(head,sph(.12,.4,.5,1.4,8),MN,HC,HA,[1,.52,s*.4],0);
 // 石紋
 [[-.3,.4,.8],[.2,-.4,.85],[-.6,.1,-.7]].forEach(d=>on(body,box(.02,.04,.25),'#b8a88a',C,A,d,0,{ol:false},TM(0,0,0,.5,0,0)));
 // 紅彩帶＋金鈴
 body.add(tor(1,.06,TAU,6,24).rotateX(PI/2).scale(A[0]*.8,1,A[2]*.8),'#ff3b4b',TM(C[0]+.05,C[1]+A[1]*.62,0,0,0,-.2),{ol:false});
 {const e=onEll(C,A,[1,.48,0],.06);body.at(sph(.14,1,1,1,12),GOLD,e.p[0],e.p[1]-.05,0);body.at(sph(.04,1,1,1,6),INK,e.p[0]+.13,e.p[1]-.1,0,{ol:false})}
 // 尾巴捲毛
 const tail=Node(root,[-.7,.8,0]);ballTail(tail,[[-.7,.8,0],[-1.0,1.15,0],[-.95,1.5,0]],.12,.2,[ST],4);[[-.95,1.6,0],[-1.1,1.5,.12],[-1.05,1.45,-.12]].forEach(q=>tail.at(sph(.15,1,1,1,10),MN,q[0],q[1],q[2]));tail.build();R.tail=tail.g;
 // 繡球（拿在手上）
 {const a=B.hand(-1),p=a.hp;const c=[p[0]+.35,p[1]-.05,p[2]-.08];a.at(sph(.3,1,1,1,16),'#ff4a5a',c[0],c[1],c[2]);
  for(const r of[0,PI/3,-PI/3])a.add(tor(.3,.03,TAU,5,22).rotateY(r),GOLD,TM(c[0],c[1],c[2]),{ol:false});
  a.add(box(.04,.5,.02),'#ffd23f',TM(c[0]-.05,c[1]-.45,c[2],0,0,.2),{ol:false})}
 return B.done(2.8)};
/* 30 法老貓：黑貓、藍金條紋頭巾、寬金項圈、彎頭權杖、細長尾巴 */
G[30]=function(root,pivot,R){
 const BK='#4a4060',BL='#3a6ad8';
 const B=biped(root,pivot,R,{c:BK,c2:'#6a6088',hc:BK,ear:'pointy',ei:'#ff9ab8',mz:'cat',nose:'#ff7fa8',ac:BK,fc:'#3a3050',HA:[.6,.54,.58],elev:.12,er:.15,eo:{pupil:'#1a5a3a',lash:1}});
 const {body,head,HC,HA,C,A}=B;
 on(head,sph(.3,.35,.55,1.3,14),'#6a6088',HC,HA,[1,-.38,0],-.1,{ol:false});
 // 條紋頭巾（後半頭＋兩側垂片）
 const nm=new THREE.SphereGeometry(1,20,8,PI*.5,PI,0,PI*.55);nm.scale(HA[0]*1.06,HA[1]*1.08,HA[2]*1.08);head.add(nm,GOLD,TM(HC[0]-.02,HC[1],0,0,PI,0));
 for(let k=0;k<4;k++){const bd=new THREE.SphereGeometry(1,20,1,PI*.5,PI,.25+k*.3,.09);bd.scale(HA[0]*1.075,HA[1]*1.095,HA[2]*1.095);head.add(bd,BL,TM(HC[0]-.02,HC[1],0,0,PI,0),{ol:false})}
 for(const s of[1,-1]){const M=TM(HC[0]-.12,HC[1]-.35,s*HA[2]*.95,s*.08,0,0);head.add(box(.3,.65,.08),GOLD,M);for(let k=0;k<3;k++)head.add(box(.31,.06,.09),BL,M.clone().multiply(TM(0,-.2+k*.18,0)),{ol:false})}
 head.add(new THREE.CylinderGeometry(.05,.07,.18,8),GOLD,TM(HC[0]+HA[0]*.75,HC[1]+HA[1]*.7,0,0,0,-.5));
 head.at(sph(.06,1,1,1,8),'#4fe0ff',HC[0]+HA[0]*.82,HC[1]+HA[1]*.66,0,{glow:1,ol:false});
 // 寬金項圈
 body.add(cyl(A[0]*.7,A[0]*.82,.12,22),GOLD,TM(C[0],C[1]+A[1]*.62,0));body.add(cyl(A[0]*.75,A[0]*.75,.05,22),BL,TM(C[0],C[1]+A[1]*.6,0),{ol:false});
 [-.3,0,.3].forEach(z=>on(body,sph(.06,.6,1,1,8),'#ff3b6b',C,A,[1,.62,z],.06,{ol:false}));
 // 細長尾巴
 const tail=Node(root,[-.65,.5,0]);tail.add(tube([[-.65,.5,0],[-1.05,.6,0],[-1.15,1.1,0],[-.95,1.45,0]],.07,14,6),BK,TM());tail.at(sph(.08,1,1,1,8),GOLD,-.95,1.47,0);tail.build();R.tail=tail.g;
 // 彎頭權杖（藍金條紋）
 {const a=B.hand(-1),M=HOLD(a.hp,-.15),m=x=>M.clone().multiply(x);a.add(cyl(.045,.045,1.1,8),GOLD,m(TM(0,-.4,0)));for(let k=0;k<5;k++)a.add(cyl(.05,.05,.07,8),BL,m(TM(0,-.3+k*.2,0)),{ol:false});
  a.add(tor(.13,.045,PI*1.2,6,12).rotateZ(-PI*.1),GOLD,m(TM(.13,.7,0)))}
 return B.done(2.72)};
/* 31 鸚鵡船長：紅鸚鵡、黃肚、藍黃翅膀、海盜三角帽（金星徽）、望遠鏡 */
G[31]=function(root,pivot,R){
 const RD='#ff4a4a',YE='#ffd23f',BL='#3a8ae8';
 const B=biped(root,pivot,R,{c:RD,c2:YE,hc:RD,mz:'hook',beak:'#fff0d0',beak2:'#4a4a5a',arms:false,fc:'#8a8a9a',HA:[.56,.52,.54],elev:.2,spread:.45,eo:{pupil:'#2a2a2a'}});
 const {body,head,HC,HA,C,A,par}=B;
 for(const s of[1,-1])on(head,sph(.22,.25,1,1.1,12),'#ffffff',HC,HA,[1,.15,s*.44],-.04,{ol:false});
 // 三角帽
 const TH=[HC[0]-.05,HC[1]+HA[1]*.7,0];
 const HT=TM(TH[0],TH[1],0,0,0,.12),ht=m=>HT.clone().multiply(m);
 head.add(new THREE.SphereGeometry(.42,18,6,0,TAU,0,PI/2).scale(1,.85,1),'#3a2a5a',ht(TM()));
 head.add(cyl(.62,.62,.05,20),'#3a2a5a',ht(TM(0,-.02,0)));
 for(let k=0;k<3;k++){const a=k/3*TAU+PI/3;const M=ht(TM(Math.cos(a)*.52,.12,Math.sin(a)*.52,0,-a,0));head.add(sph(.5,.12,.32,1,12),'#3a2a5a',M.clone().multiply(TM(0,0,0,0,0,.35)))}
 head.add(starGeo(.13,.06,.04).rotateY(PI/2),GOLD,TM(TH[0]+.5,TH[1]+.18,0,0,0,-.4),{glow:1,ol:false});
 // 翅膀手（藍＋黃）
 for(const s of[1,-1])wing(par,R,s,[0,1.25,A[2]*.85],[[-.05,.95,A[2]+.1,.28,.9,1.8,.35,BL,.12],[-.1,.6,A[2]+.13,.2,1,1.5,.3,YE,.12,.3]],-.05);
 // 長尾羽
 const tail=Node(root,[-.6,.55,0]);[[BL,0],[RD,.25],['#5fd07a',-.25]].forEach(q=>tail.at(sph(.13,3.4,.35,1,10),q[0],-1.1,.35,q[1],{rz:.35,ry:q[1]*1.2}));tail.build();R.tail=tail.g;
 on(body,starGeo(.13,.06,.04).rotateY(PI/2),GOLD,C,A,[1,.35,0],.02,{glow:1,ol:false});
 return B.done(3.0)};
/* 32 南瓜吸血鬼：南瓜頭（綠莖葉）、小尖牙、紫色西裝、黑紫披風紅內裡＋高領 */
G[32]=function(root,pivot,R){
 const OR='#ff8a2a',OR2='#ff9f4a',PU='#8a5ac8';
 const HA=[.66,.52,.64],HC=[.1,1.9,0];
 const B=biped(root,pivot,R,{c:PU,c2:'#ffffff',bc:'#ffffff',HC,HA,hc:OR,mz:'none',ac:PU,hand:'#ffffff',fc:'#2a2040',eA:[HA[0]*1.03,HA[1],HA[2]*1.03],elev:.12,er:.14});
 const {body,head,C,A}=B;
 for(let k=0;k<8;k++){const a=k/8*TAU;head.at(sph(1,HA[0]*.52,HA[1]*.98,HA[2]*.52,12),k%2?OR:OR2,HC[0]+Math.cos(a)*HA[0]*.46,HC[1],Math.sin(a)*HA[2]*.46)}
 head.add(cyl(.07,.09,.25,8),'#3f8a3a',TM(HC[0]-.05,HC[1]+HA[1]*.9,0,0,0,.3));head.at(sph(.16,1.4,.3,.8,10),'#5fc46a',HC[0]-.22,HC[1]+HA[1]*1.0,.12,{rz:.5});
 head.add(tube([[HC[0]-.05,HC[1]+HA[1]*1.05,0],[HC[0]+.15,HC[1]+HA[1]*1.2,-.1],[HC[0]+.2,HC[1]+HA[1]*1.05,-.2]],.02,8,4),'#3f8a3a',TM(),{ol:false});
 smile(head,HC,[HA[0]*1.03,HA[1],HA[2]*1.03],[1,-.4,0],.13,MOUTH,.02);
 for(const s of[1,-1]){const e=onEll(HC,[HA[0]*1.03,HA[1],HA[2]*1.03],[1,-.47,s*.09],.03);head.add(cone(.03,.09,6).rotateZ(PI),WH,TM(e.p[0],e.p[1]+.02,e.p[2]),{ol:false})}
 // 紅領結
 for(const z of[1,-1])on(body,sph(.1,.5,.7,1.2,8),'#ff3b4b',C,A,[1,.5,z*.12],.02,{ol:false});
 // 披風＋高領
 const cape=Node(root,[-.2,1.3,0],.035);
 {const sh=(rt,rb,h,y0)=>{const g=new THREE.CylinderGeometry(rt,rb,h,16,2,true,PI*1.05,PI*.9);g.translate(0,y0-h/2,0);return g};
  cape.add(sh(.55,.95,1.15,1.35),'#2a2040',TM(.18,0,0));cape.add(flip(sh(.52,.92,1.15,1.35)),'#d92a4a',TM(.18,0,0),{ol:false});
  for(const s of[1,-1])cape.add(sph(.32,.15,1,.8,10),'#2a2040',TM(.12,1.5,s*.42,s*.45,0,.3))}
 cape.build();addEx(R,(dt,t,s)=>{cape.g.rotation.z=-(s==='chase'?.45+Math.sin(t*14)*.12:.06+Math.sin(t*2)*.03)});
 // 小蝙蝠夥伴（繞頭飛）
 const bat=Node(root,[0,0,0],.03);bat.at(sph(.12,1,1,1,10),'#3a2a5a',0,0,0);for(const z of[1,-1])bat.add(cone(.16,.3,3).rotateX(z*PI/2).scale(1,1,.3),'#3a2a5a',TM(0,.02,z*.12));bat.at(sph(.03,1,1,1,6),'#ffe04a',.1,.03,.05,{glow:1,ol:false});bat.at(sph(.03,1,1,1,6),'#ffe04a',.1,.03,-.05,{glow:1,ol:false});bat.build();
 addEx(R,(dt,t,s)=>{const sp=s==='chase'?4:s==='sleep'?.5:1.5;const a=t*sp;bat.g.position.set(Math.cos(a)*1.1,2.6+Math.sin(t*5)*.15,Math.sin(a)*1.1);bat.g.rotation.y=-a-PI/2;bat.g.scale.y=1+.2*Math.sin(t*20)});
 return B.done(2.7)};
/* 33 稻草人大王：麻布袋頭、縫線笑嘴、大草帽＋小皇冠、藍吊帶褲＋補丁、草束、玉米權杖 */
G[33]=function(root,pivot,R){
 const SK='#e8cc90',BL='#4a7ad8',ST='#ffd25a';
 const B=biped(root,pivot,R,{c:'#e8504a',c2:BL,bc:BL,hc:SK,mz:'none',ac:'#e8504a',hand:ST,fc:'#8a5a3a',HA:[.6,.56,.58],elev:.12});
 const {body,head,HC,HA,C,A}=B;
 // 縫線嘴
 smile(head,HC,HA,[1,-.38,0],.15,'#6a4a2a',.01);
 for(let k=-2;k<=2;k++){const e=onEll(HC,HA,[1,-.5+Math.abs(k)*.04,k*.12],.02);head.add(box(.02,.1,.025),'#6a4a2a',faceTo(e.p,e.n),{flat:1})}
 on(head,box(.03,.18,.18),'#b88a50',HC,HA,[.6,.3,-.7],.0,{ol:false});
 // 大草帽＋紅帶＋小皇冠
 const HY=HC[1]+HA[1]*.62;head.add(cyl(1.0,1.0,.07,24),ST,TM(HC[0]-.02,HY,0,0,0,.12));head.add(cyl(.42,.5,.38,18),ST,TM(HC[0]-.04,HY,0,0,0,.12));
 head.add(cyl(.505,.505,.09,18),'#e8504a',TM(HC[0]-.04,HY+.04,0,0,0,.12),{ol:false});
 crown(head,TM(HC[0]-.08,HY+.38,0,0,0,.12),.18);
 for(let k=0;k<10;k++){const a=k/10*TAU;head.add(cone(.04,.18,4).rotateZ(PI*.5),'#e8b84a',TM(HC[0]-.02+Math.cos(a)*1.02,HY-.01,Math.sin(a)*1.02,0,-a,0),{ol:false})}
 // 吊帶＋補丁＋草束
 for(const s of[1,-1])on(body,box(.04,.55,.08),BL,C,A,[1,.45,s*.38],0,{ol:false});
 on(body,box(.05,.2,.2),'#ffd23f',C,A,[1,-.35,.25],.02,{ol:false});
 B.arms.forEach(a=>{for(const r of[-.5,0,.5])a.add(cone(.05,.25,4).rotateZ(PI),ST,TM(.14,C[1]-.25,a.s*(A[2]+.12),r,0,r*.5),{ol:false})});
 for(let k=0;k<5;k++){const a=k/5*TAU;body.add(cone(.04,.2,4),ST,TM(Math.cos(a)*.3,C[1]+A[1]*.85,Math.sin(a)*.3,Math.sin(a)*.5,0,-Math.cos(a)*.5),{ol:false})}
 // 玉米權杖
 staff(B.hand(-1),B.hand(-1).hp,.95,'#8a5a3a',(m,L)=>{const a=B.hand(-1);a.add(sph(.15,1,2.1,1,12),'#ffd23f',m(TM(0,L+.25,0)));for(let k=0;k<4;k++)a.add(tor(.14,.015,TAU,4,12).rotateX(PI/2),'#e8a82a',m(TM(0,L+.05+k*.13,0)),{ol:false});
  for(const r of[-.6,.6])a.add(sph(.08,1,3,.4,8),'#5fc46a',m(TM(r*.12,L+.15,0,0,0,r)),{})});
 return B.done(3.1)};
/* 34 馴鹿將軍：棕馴鹿、大鹿角、紅色將軍外套＋金肩章、金鈴項圈 */
G[34]=function(root,pivot,R){
 const BR='#b07a4a',LT='#f2dcc0',RD='#d9304a';
 const B=quad(root,pivot,R,{c:BR,c2:LT,sc:LT,hoof:'#5a3a2a',nos:'#3a2a1a',ear:'pointy',ei:'#f2c8b0',elev:.22});
 const {body,head,HC,HA,C,A}=B;
 on(head,sph(.08,1,.9,1.2,10),'#3a2a1a',[HC[0]+HA[0]*.82,HC[1]-HA[1]*.35,0],[.315,.24,.285],[1,.2,0],.02,{ol:false});
 // 鹿角
 for(const s of[1,-1]){const b=[HC[0]-.15,HC[1]+HA[1]*.75,s*.18];const P=(x,y,z)=>[b[0]+x,b[1]+y,b[2]+s*z];
  head.add(tube([P(0,0,0),P(-.05,.35,.15),P(-.15,.7,.35),P(-.05,1.0,.5)],.055,12,6),'#e8c890',TM());
  head.add(tube([P(-.06,.4,.17),P(.15,.6,.2),P(.25,.8,.22)],.045,8,5),'#e8c890',TM());
  head.add(tube([P(-.14,.68,.34),P(-.35,.85,.4),P(-.45,1.0,.42)],.045,8,5),'#e8c890',TM());
  head.add(tube([P(-.1,.9,.45),P(.1,1.1,.55)],.04,6,5),'#e8c890',TM())}
 // 將軍外套（背上紅披）＋金邊＋肩章
 const cp=new THREE.SphereGeometry(1,20,7,0,TAU,0,.95);cp.scale(A[0]*1.05,A[1]*1.06,A[2]*1.08);body.add(cp,RD,TM(C[0]-.05,C[1],C[2]),{ol:false});
 {const y=Math.cos(.95)*A[1]*1.06,sx=Math.sin(.95)*A[0]*1.05,sz=Math.sin(.95)*A[2]*1.08;body.add(tor(1,.045,TAU,6,36).rotateX(PI/2).scale(sx,1,sz),GOLD,TM(C[0]-.05,C[1]+y,C[2]),{ol:false})}
 for(const s of[1,-1]){body.at(sph(.17,1,.35,1,12),GOLD,C[0]+.5,C[1]+A[1]*.75,s*.32);for(let k=0;k<4;k++)body.add(cyl(.02,.02,.14,4),GOLD2,TM(C[0]+.4+k*.07,C[1]+A[1]*.62,s*.47),{ol:false})}
 {const e=onEll([C[0]-.05,C[1],0],[A[0]*1.05,A[1]*1.06,A[2]*1.08],[0,.8,-.6],.01);body.add(starGeo(.14,.065,.03).rotateY(PI/2),GOLD,faceTo(e.p,e.n),{glow:1,ol:false})}
 // 金鈴項圈
 head.add(tor(.3,.06,TAU,6,18).rotateX(PI/2),'#3fae5a',TM(.7,1.5,0,0,0,-.45));
 head.at(sph(.12,1,1,1,12),GOLD,.98,1.35,0);head.at(sph(.03,1,1,1,6),INK,1.08,1.28,0,{ol:false});
 const tail=Node(root,[-1.0,1.15,0]);tail.at(sph(.15,1.2,1.2,1,10),LT,-1.05,1.2,0);tail.build();R.tail=tail.g;
 return B.done(3.45)};
/* 35 發條兵隊長：紅外套玩具兵、高筒黑帽＋紅羽、胸前小鼓、背後金色發條（會轉） */
G[35]=function(root,pivot,R){
 const RD='#e8443a',SK='#ffe0c8',NV='#2a3a6a';
 const B=biped(root,pivot,R,{c:RD,c2:'#ffffff',belly:false,hc:SK,mz:'smile',ac:RD,hand:'#ffffff',fc:NV,sole:'#1a1a2a',HA:[.56,.54,.56],bl:'#ff7a8a',elev:.05});
 const {body,head,HC,HA,C,A}=B;
 // 白色交叉帶＋金扣
 for(const s of[1,-1])on(body,box(.04,.9,.1),'#ffffff',C,A,[1,.1,0],-.0,{ol:false},TM(0,0,0,s*.6,0,0));
 body.add(tor(1,.06,TAU,6,26).rotateX(PI/2).scale(A[0]*1.0,1,A[2]*1.0),NV,TM(C[0],C[1]-.3,0),{ol:false});
 // 小鼓
 {const e=onEll(C,A,[1,-.3,0],.05);body.add(cyl(.28,.28,.3,18).rotateZ(PI/2),'#ffffff',TM(e.p[0]+.1,e.p[1],0));body.add(cyl(.3,.3,.05,18).rotateZ(PI/2),GOLD,TM(e.p[0]+.24,e.p[1],0),{ol:false});body.add(cyl(.3,.3,.05,18).rotateZ(PI/2),GOLD,TM(e.p[0]-.04,e.p[1],0),{ol:false});
  for(let k=0;k<6;k++){const a=k/6*TAU;body.add(box(.3,.03,.03),RD,TM(e.p[0]+.1,e.p[1]+Math.cos(a)*.285,Math.sin(a)*.285,0,0,a%2?.3:-.3),{ol:false})}}
 // 金髮＋高筒帽
 for(const s of[1,-1])on(head,sph(.14,.6,1,.8,8),'#ffd23f',HC,HA,[-.1,.1,s*.95],-.02,{ol:false});
 const HY=HC[1]+HA[1]*.55;head.add(cyl(.42,.46,.75,18),'#2a2a4a',TM(HC[0]-.04,HY,0,0,0,.08));head.add(cyl(.47,.47,.08,18),GOLD,TM(HC[0]-.04,HY+.02,0,0,0,.08),{ol:false});
 head.add(cyl(.43,.43,.06,18),GOLD,TM(HC[0]-.1,HY+.7,0,0,0,.08),{ol:false});
 head.add(sph(.26,.55,.3,.95,10),'#1a1a2a',TM(HC[0]+.4,HY+.02,0,0,0,-.3));
 head.add(starGeo(.13,.06,.04).rotateY(PI/2),GOLD,TM(HC[0]+.42,HY+.38,0),{glow:1,ol:false});
 [[0,.95,.14],[-.04,1.15,.12],[-.1,1.3,.1]].forEach(q=>head.at(sph(q[2],1,1.3,.8,10),'#ff3b4b',HC[0]-.1+q[0],HY+q[1]-.08,0));
 // 鼓棒
 {const a=B.hand(-1),p=a.hp;a.add(cyl(.03,.03,.55,6),'#d9b46a',TM(p[0]+.05,p[1]-.05,p[2],0,0,-.9));a.at(sph(.06,1,1,1,8),'#ffffff',p[0]+.45,p[1]+.25,p[2])}
 // 發條
 const key=Node(root,[-A[0]-.05,C[1]+.1,0],.035);
 key.add(cyl(.05,.05,.35,8).rotateZ(PI/2),GOLD,TM(-A[0]-.2,C[1]+.1,0));
 for(const z of[1,-1]){key.add(tor(.15,.05,TAU,6,14).rotateY(PI/2),GOLD,TM(-A[0]-.42,C[1]+.1,z*.16))}
 key.build();addEx(R,(dt,t,s)=>{key.g.rotation.x+=dt*(s==='chase'?9:s==='sleep'?.4:2)});
 return B.done(3.25)};
/* 36 指揮家青蛙：綠青蛙、眼睛在頭頂、燕尾服＋白領結、指揮棒、飄音符 */
G[36]=function(root,pivot,R){
 const GR='#6ad06a',LT='#e8f8b8';
 const HA=[.68,.46,.66],HC=[.12,1.82,0];
 const B=biped(root,pivot,R,{c:'#2a2a3a',c2:'#ffffff',bc:'#ffffff',HC,HA,HP:[0,1.38,0],hc:GR,mz:'none',ac:'#2a2a3a',hand:GR,fc:GR,eA:[HA[0]*1.12,HA[1]*1.45,HA[2]*1.04],elev:.55,spread:.4,er:.15,bd:[.85,-.25,.62]});
 const {body,head,C,A}=B;
 for(const s of[1,-1]){const e=onEll(HC,HA,[1,.6,s*.4],-.08);head.at(sph(.24,1,1,1,14),GR,e.p[0]-.04,e.p[1],e.p[2])}
 smile(head,HC,HA,[1,-.28,0],.3,'#3a6a2a',.01);
 on(head,sph(.34,.2,.45,1,12),LT,HC,HA,[1,-.55,0],-.05,{ol:false});
 // 白領結
 for(const z of[1,-1])on(body,sph(.11,.5,.7,1.3,8),'#ffffff',C,A,[1,.55,z*.12],.02,{});
 on(body,sph(.05,1,1,1,6),'#ffffff',C,A,[1,.55,0],.06,{ol:false});
 [.1,-.15,-.4].forEach(y=>on(body,sph(.04,.6,1,1,6),'#2a2a3a',C,A,[1,y,0],.02,{ol:false}));
 // 燕尾
 for(const z of[1,-1])body.at(sph(.2,.4,1.4,.8,10),'#2a2a3a',-A[0]+.05,C[1]-.45,z*.18,{rz:-.3});
 // 指揮棒
 {const a=B.hand(-1),M=HOLD(a.hp,-.6),m=x=>M.clone().multiply(x);a.add(cyl(.05,.05,.15,8),'#c8843a',m(TM(0,-.08,0)));a.add(cyl(.018,.03,.65,6),'#ffffff',m(TM(0,.05,0)))}
 // 音符
 const notes=[0,1,2].map(i=>{const s=textSprite(i%2?'♫':'♪',['#ff7ad0','#8a6aff','#4fc3ff'][i],'#ffffff',.7);root.add(s);return s});
 addEx(R,(dt,t,s)=>notes.forEach((q,i)=>{const c=(t*.4+i/3)%1;q.visible=s!=='sleep';q.position.set(.4+Math.sin(c*6+i)*.5,2.2+c*1.4,(i-1)*.6);q.material.opacity=c<.15?c/.15:c>.75?(1-c)/.25:1;const h=.45+.25*Math.sin(t*4+i);q.scale.set(h*q.userData.ar,h,1)}));
 return B.done(2.5)};
/* 37 蛋糕主廚熊：奶茶色熊、高高廚師帽（草莓）、白圍裙、紅領巾、打蛋器 */
G[37]=function(root,pivot,R){
 const BR='#d9a070',LT='#ffe8cc';
 const B=biped(root,pivot,R,{c:BR,c2:'#ffffff',bc:'#ffffff',ear:'round',ei:'#ffc0a8',mz:'snout',mc:LT,nose:'#5a2a1a',fc:'#b87a4a'});
 const {body,head,HC,HA,C,A}=B;
 // 圍裙粉邊＋口袋草莓
 {const e=onEll(C,A,[1,-.2,0],-.02);body.add(tor(.43,.03,TAU,5,24).rotateY(PI/2).scale(1,.88*A[1]/.72*1.0,.95),'#ff8ab0',faceTo(e.p,e.n).multiply(TM(.06,0,0)),{ol:false})}
 on(body,sph(.09,.6,1.1,1,8),'#ff4a6a',C,A,[1,-.4,.25],.03,{ol:false});
 // 紅領巾
 body.add(tor(1,.08,TAU,6,24).rotateX(PI/2).scale(A[0]*.62,1,A[2]*.62),'#ff4a5a',TM(C[0],C[1]+A[1]*.75,0),{ol:false});
 on(body,cone(.14,.22,6).rotateZ(PI),'#ff4a5a',C,A,[1,.75,0],.0,{});
 // 高高廚師帽
 const HY=HC[1]+HA[1]*.62;head.add(cyl(.38,.4,.42,18),'#ffffff',TM(HC[0]-.05,HY,0,0,0,.12));
 [[0,.62,0,.36],[-.15,.55,.25,.28],[-.15,.55,-.25,.28],[.2,.52,0,.26],[-.32,.55,0,.26]].forEach(q=>head.at(sph(q[3],1,.85,1,12),'#ffffff',HC[0]-.05+q[0]+.06,HY+q[1],q[2]));
 head.at(sph(.13,1,1.15,1,12),'#ff4a6a',HC[0]+.05,HY+.95,0);head.at(sph(.07,1,.5,1,8),'#5fc46a',HC[0]+.05,HY+1.08,0,{ol:false});
 for(let k=0;k<5;k++)head.at(sph(.018,1,1,1,6),'#ffe04a',HC[0]+.13,HY+.92+(k%3)*.05,(k-2)*.04,{ol:false});
 // 打蛋器
 {const a=B.hand(-1),M=HOLD(a.hp,-.3),m=x=>M.clone().multiply(x);a.add(cyl(.05,.05,.3,8),'#ff8ab0',m(TM(0,-.1,0)));
  for(const r of[0,PI/3,-PI/3])a.add(tor(.13,.015,TAU,4,14).scale(1,1.8,1).rotateY(r),'#d8e2f0',m(TM(0,.42,0)),{ol:false})}
 // 小蛋糕（另一手）
 {const a=B.hand(1),p=a.hp;a.add(cyl(.2,.2,.18,14),'#ffd0e0',TM(p[0]+.05,p[1]+.05,p[2]));a.add(cyl(.205,.205,.05,14),'#ffffff',TM(p[0]+.05,p[1]+.2,p[2]),{ol:false});a.at(sph(.06,1,1,1,8),'#ff4a6a',p[0]+.05,p[1]+.28,p[2])}
 return B.done(3.25)};
/* 38 果凍史萊姆王：水藍果凍、亮晶晶反光、傾斜大皇冠、Q 彈晃動 */
G[38]=function(root,pivot,R){
 const CY='#6ad8ff',CY2='#a8ecff';
 const B=blob(root,pivot,R,{c:CY,C:[0,.9,0],A:[1.0,.88,.95],elev:.1,spread:.38,er:.18,bd:[.85,-.15,.55]});
 const {body,C,A}=B;
 // 頂端小尖＋底部果凍滴
 body.add(cone(.35,.5,16),CY,TM(-.1,C[1]+A[1]*.72,0,0,0,.4));
 for(let k=0;k<7;k++){const a=k/7*TAU+.3;body.at(sph(.22,1,.6,1,10),k%2?CY:CY2,Math.cos(a)*A[0]*.88,.12,Math.sin(a)*A[2]*.88)}
 // 反光
 [[.4,.55,.55,.18],[-.1,.75,.55,.12],[.55,.2,-.6,.1],[-.2,.65,-.6,.14]].forEach(q=>on(body,sph(q[3],.3,1,.55,10),'#ffffff',C,A,[q[0],q[1],q[2]],0,{glow:1,ol:false}));
 {const e=onEll(C,A,[-.3,.1,.9],-.08);body.add(sph(.42,.3,1,.8,12),CY2,faceTo(e.p,e.n),{glow:1,ol:false})}
 // 果凍裡的糖果
 [['#ff7ab0',[-.45,.2,.72]],['#ffe04a',[-.6,-.2,-.6]],['#7aff8a',[.1,-.35,.85]]].forEach(q=>on(body,sph(.09,.4,1,1,8),q[0],C,A,q[1],-.02,{ol:false}));
 openMouth(body,C,A,[1,-.3,0],.13);
 crown(body,TM(.1,C[1]+A[1]*.82,0,.0,0,-.3),.3,'#ff3b6b');
 // Q 彈：身體節點拉伸
 addEx(R,(dt,t,s)=>{const sp=s==='chase'?12:s==='sleep'?1.5:4,a=s==='chase'?.1:.05;const k=Math.sin(t*sp)*a;body.g.scale.set(1+k,1-k*1.3,1+k)});
 const top=B.done(2.4);return top};
/* 39 星座天馬：淡紫白天馬、星星斑點、星空鬃毛與尾巴、金蹄、羽毛翅膀、身邊閃星 */
G[39]=function(root,pivot,R){
 const W='#f0ecff',NV='#5a4ad8',NV2='#8a7aff';
 const B=quad(root,pivot,R,{c:W,c2:'#ffffff',sc:'#fff6ff',hoof:GOLD,nos:'#a08ad8',ear:'pointy',ei:'#d8c8ff',elev:.22,eo:{lash:1}});
 const {body,head,HC,HA,C,A,par}=B;
 [[.2,.6,.75],[-.3,.7,.6],[-.6,.4,-.7],[.1,.5,-.8],[-.7,.2,.6],[.4,.2,.9]].forEach(d=>on(body,starGeo(.1,.045,.04).rotateY(PI/2),'#ffd23f',C,A,d,0,{glow:1,ol:false}));
 // 星空鬃毛
 const cv=new THREE.QuadraticBezierCurve3(V3(HC[0]-.1,HC[1]+HA[1]*.9,0),V3(.28,2.42,0),V3(.24,1.4,0));
 for(let i=0;i<7;i++){const p=cv.getPoint(i/6);head.at(sph(.2-i*.01,1,1,1,12),i%2?NV:NV2,p.x,p.y,(i%2?.07:-.07));if(i%2)head.add(starGeo(.07,.03,.03).rotateY(PI/2),'#fff6c0',TM(p.x+.12,p.y,i%4?.15:-.15),{glow:1,ol:false})}
 head.add(starGeo(.13,.06,.05).rotateY(PI/2),GOLD,TM(HC[0]+HA[0]*.75,HC[1]+HA[1]*.6,0,0,0,-.4),{glow:1,ol:false});
 // 翅膀
 for(const s of[1,-1])wing(par,R,s,[-.1,1.45,.45],[[-.25,1.85,.9,.4,1.2,.45,1.0,W,.5],[-.45,1.75,1.25,.32,1.2,.38,.9,'#e0d8ff',.5],[-.6,1.6,1.5,.24,1.1,.32,.8,'#d0c4ff',.5],[-.05,1.6,.7,.3,1.0,.4,.8,W,.4]],.1);
 // 星空尾巴
 const tail=Node(root,[-.95,1.15,0]);const tc=new THREE.QuadraticBezierCurve3(V3(-1.0,1.25,0),V3(-1.6,1.6,0),V3(-1.5,.8,0));
 for(let i=0;i<6;i++){const p=tc.getPoint(i/5);tail.at(sph(.2-i*.018,1,1,1,12),i%2?NV:NV2,p.x,p.y,(i%2?.05:-.05))}tail.build();R.tail=tail.g;
 twinkles(R,root,[[-.6,2.5,.9,'#fff6c0'],[.4,2.9,-.8,'#9fe3ff'],[-1.4,2.2,0,'#ffd23f']]);
 return B.done(2.7)};
/* 40 金龍王（R5 美術修正：避免像黃色電氣鼠）：琥珀金橘龍身、奶油色分節龍腹、背上一排深色龍鱗、
   赤紅火焰鬃毛一路到尾巴、珊瑚色分岔鹿角、兩對長龍鬚＋龍眉、S 形長尾帶火焰尾鰭、手捧火焰龍珠；不加粉腮紅 */
G[40]=function(root,pivot,R){
 const GD='#d8701a',GD2='#e88c30',LT='#ffe3a6',SC='#b8581a',RD='#e8402a',RD2='#ff7a3a',HN='#d0502a';
 const B=biped(root,pivot,R,{c:GD,c2:LT,mz:'long',mc:GD2,snL:.95,HC:[.12,1.95,0],HA:[.6,.5,.54],A:[.7,.74,.6],elev:.38,spread:.4,er:.13,fc:'#c86a1e',hand:'#c86a1e',ac:GD,blush:false,eo:{pupil:'#3a1a08'}});
 const {body,head,HC,HA,C,A}=B;
 // 分節龍腹（橫向腹甲）
 for(let k=0;k<5;k++){const e=onEll(C,A,[1,-.62+k*.27,0],-.015);body.add(sph(.3,.14,.28,.95,10),k%2?'#ffd98a':'#fff0c8',faceTo(e.p,e.n),{ol:false})}
 // 背與身側龍鱗（深琥珀小鱗片，交錯排列）
 for(let r=0;r<3;r++)for(let k=0;k<5;k++){const yy=.55-r*.42,zz=(k-2)*.38+(r%2?.19:0);if(Math.abs(zz)>.85)continue;
  const e=onEll(C,A,[-.55,yy,zz],-.03);body.add(sph(.11,.35,1,1,8),SC,faceTo(e.p,e.n).multiply(TM(0,0,0,0,0,0)),{ol:false})}
 for(const s of[1,-1])for(let r=0;r<3;r++)for(let k=0;k<2;k++){const e=onEll(C,A,[.35-k*.45,.45-r*.4+(k?.2:0),s*.82],-.02);body.add(sph(.1,.3,1,1.1,8),SC,faceTo(e.p,e.n),{ol:false})}
 // 臉頰兩側火焰鰭（中國龍的腮鬃）
 for(const s of[1,-1])for(let k=0;k<3;k++){const e=onEll(HC,HA,[-.2,-.05+k*.3,s*.95],-.03);head.add(cone(.1,.36-k*.05,6),k%2?RD2:RD,TM(e.p[0]-.05,e.p[1],e.p[2]+s*.06,s*-1.25,0,.9))}
 // 珊瑚分岔鹿角（較長、往後掃）
 for(const s of[1,-1]){const b=[HC[0]-.22,HC[1]+HA[1]*.72,s*.2];const P=(x,y,z)=>[b[0]+x,b[1]+y,b[2]+s*z];
  head.add(tube([P(0,0,0),P(-.12,.38,.08),P(-.34,.68,.18)],.065,10,6),HN,TM());head.add(tube([P(-.1,.32,.07),P(.08,.55,.1)],.045,6,5),HN,TM());
  head.add(tube([P(-.24,.55,.13),P(-.42,.62,.3)],.04,6,5),HN,TM());head.at(sph(.065,1,1,1,8),HN,...P(-.34,.7,.18))}
 // 龍眉（兩撮火焰色眉毛，讓臉有龍的威嚴）
 for(const s of[1,-1]){const e=onEll(HC,HA,[.8,.55,s*.42],-.02);head.at(sph(.13,1.4,.45,.6,10),RD2,e.p[0],e.p[1],e.p[2],{rz:.5,rx:s*.3})}
 // 赤紅火焰鬃毛：頭後一圈＋沿背脊
 for(let k=0;k<6;k++){const e=onEll(HC,HA,[-1,.95-k*.32,(k%2?.25:-.25)],-.02);head.at(sph(.17,1,1.4,.55,10),k%2?RD:RD2,e.p[0],e.p[1],e.p[2],{rz:.5})}
 for(let k=0;k<4;k++){const e=onEll(C,A,[-1,.75-k*.38,0],-.04);const q=new THREE.Quaternion().setFromUnitVectors(V3(0,1,0),V3(e.n[0],e.n[1],e.n[2]));body.add(cone(.13,.34,8),k%2?RD2:RD,new THREE.Matrix4().compose(V3(e.p[0],e.p[1],e.p[2]),q,V3(1,1,.45)))}
 // 兩對長龍鬚（從鼻子兩側往後飄）
 const wh=Node(head.g,[0,0,0],.025);wh.g.position.set(-B.HP[0],-B.HP[1],0);
 for(const s of[1,-1]){const x=HC[0]+HA[0]*.62+.62,y=HC[1]-HA[1]*.22;
  wh.add(tube([[x,y,s*.12],[x+.1,y+.08,s*.42],[x-.1,y-.12,s*.72],[x-.05,y-.45,s*.88],[x-.2,y-.7,s*.92]],.03,16,5),RD2,TM());
  wh.add(tube([[x-.1,y-.12,s*.1],[x-.2,y-.2,s*.35],[x-.35,y-.15,s*.55]],.022,10,5),'#ffd04a',TM())}
 wh.build();
 // S 形長尾（龍身色）＋背鰭＋火焰尾鰭
 const tail=Node(root,[-.6,.6,0]);const tp=[[-.55,.6,0],[-1.05,.38,.3],[-1.55,.5,-.15],[-2.0,.62,.1],[-2.3,.9,0]];
 tail.add(tube(tp,.17,20,8),GD,TM());
 {const cv=new THREE.CatmullRomCurve3(tp.map(p=>V3(p[0],p[1],p[2])));for(let i=1;i<5;i++){const p=cv.getPoint(i/5.2);tail.add(cone(.09,.22,6),RD,TM(p.x,p.y+.15,p.z,0,0,.3))}}
 [[-2.38,1.05,0,.2,RD],[-2.45,.92,.13,.15,RD2],[-2.45,.92,-.13,.15,RD2],[-2.3,1.15,0,.12,'#ffd04a']].forEach(q=>tail.at(sph(q[3],1,1.6,.8,10),q[4],q[0],q[1],q[2],{rz:.3}));tail.build();R.tail=tail.g;
 // 火焰龍珠（紅金色、外面一圈火光）
 {const a=B.hand(-1),p=a.hp;const c=[p[0]+.32,p[1]+.1,p[2]-.05];a.at(sph(.24,1,1,1,16),'#c8f6ff',c[0],c[1],c[2],{glow:1});a.at(sph(.1,1,1,1,8),'#ffffff',c[0]+.1,c[1]+.1,c[2]+.05,{glow:1,ol:false});
  for(let k=0;k<5;k++){const ang=k/5*TAU;a.add(cone(.06,.2,6),'#ffc23a',TM(c[0]+Math.cos(ang)*.24,c[1]+Math.sin(ang)*.24,c[2],0,0,ang-PI/2),{ol:false,glow:1})}
  const ph=halo('rgba(255,210,90,.9)',1.4);ph.position.set(c[0],c[1]-B.hand(-1).g.position.y,c[2]-B.hand(-1).g.position.z);a.g.add(ph);addEx(R,(dt,t,s)=>{const k=.6+.4*Math.sin(t*(s==='chase'?10:3));ph.material.opacity=k;ph.scale.setScalar(1.1+.6*k)})}
 return B.done(3.05)};
/* 41 天使大將：圓臉小天使、金色捲髮、金盔甲、大羽翼、發光光環、光之劍 */
G[41]=function(root,pivot,R){
 const W='#fff8f0',SK='#ffe2cc',HR='#ffc23a',GOLD='#ffb020';
 const B=biped(root,pivot,R,{float:.3,fa:.1,c:W,c2:'#ffffff',belly:false,hc:SK,mz:'open',mr:.1,ac:W,hand:SK,HC:[.1,1.92,0],HA:[.58,.56,.58],elev:.1,er:.14,eo:{lash:1}});
 const {body,head,HC,HA,C,A,par}=B;
 // 白袍裙擺（代替腳）
 const sk=new THREE.CylinderGeometry(.62,.82,.5,20,1);sk.translate(0,.42,0);body.add(sk,W,TM());
 for(let k=0;k<8;k++){const a=k/8*TAU;body.at(sph(.18,1,.7,1,8),'#f2e6ff',Math.cos(a)*.78,.2,Math.sin(a)*.78)}
 // 金胸甲＋肩甲
 on(body,sph(.5,.24,.7,.95,16),GOLD,C,A,[1,.15,0],-.06,{});
 on(body,starGeo(.15,.07,.04).rotateY(PI/2),'#ffffff',C,A,[1,.2,0],.03,{glow:1,ol:false});
 for(const s of[1,-1])body.at(sph(.24,1,.6,1,12),GOLD,0,C[1]+A[1]*.62,s*A[2]*.82);
 body.add(tor(1,.06,TAU,6,26).rotateX(PI/2).scale(A[0]*1.01,1,A[2]*1.01),GOLD,TM(C[0],C[1]-.25,0),{ol:false});
 // 金色捲髮
 [[-.3,.75,0,.2],[-.1,.85,.35,.17],[-.1,.85,-.35,.17],[.25,.85,.2,.15],[.25,.85,-.2,.15],[-.6,.5,.4,.18],[-.6,.5,-.4,.18],[-.8,.2,0,.2],[.4,.7,0,.14],[-.4,.3,.75,.15],[-.4,.3,-.75,.15]].forEach(d=>{const e=onEll(HC,HA,[d[0],d[1],d[2]],-.02);head.at(sph(d[3],1,1,1,10),HR,e.p[0],e.p[1],e.p[2])});
 // 小翅膀頭飾
 for(const s of[1,-1])head.at(sph(.13,1.4,.6,.35,8),'#ffffff',HC[0]+.1,HC[1]+.15,s*(HA[2]+.04),{rx:s*.6,rz:-.4});
 // 大羽翼
 for(const s of[1,-1])wing(par,R,s,[-.35,1.45,.35],[[-.5,1.7,.7,.42,.9,.5,1.25,'#ffffff',.4],[-.65,1.5,1.15,.34,.95,.42,1.1,'#fff4e0',.4],[-.7,1.25,1.45,.26,.9,.35,.9,'#ffe8b8',.4],[-.45,1.25,.6,.3,.9,.4,.9,'#ffffff',.4]],.15);
 // 光環（浮在頭上）
 const hl=Node(head.g,[0,0,0],.03);hl.g.position.set(HC[0]-.05-B.HP[0],HC[1]+HA[1]+.28-B.HP[1],0);hl.add(tor(.32,.055,TAU,6,26).rotateX(PI/2),'#ffe14a',TM(),{glow:1});hl.build();hl.g.rotation.z=.2;
 const hh=halo('rgba(255,230,120,.8)',1.6);hl.g.add(hh);
 addEx(R,(dt,t,s)=>{hl.g.position.y=HC[1]+HA[1]+.28-B.HP[1]+Math.sin(t*2.5)*.05;hh.material.opacity=.5+.3*Math.sin(t*3)});
 // 光之劍
 sword(B.hand(-1),B.hand(-1).hp,{len:1.1,col:'#fff6b0',guard:GOLD,hilt:'#ffffff',glow:1});
 {const a=B.hand(-1);const sh=halo('rgba(255,240,150,.75)',1.3);sh.position.set(.45,.25,a.hp[2]-a.g.position.z);a.g.add(sh)}
 return B.done(2.95)};

/* R30：機關挑戰關的 12 隻守衛（42..53） */
const capeAt=(B,col,w=.95)=>{const g=sph(1,.16,.72,w*.72,14);B.body.add(g,col,TM(B.C[0]-B.A[0]*.92,B.C[1]-.12,0,0,0,-.22))};
const glove=(B,s,col=WH,r=.26)=>{const a=B.hand(s);a.at(sph(r,1,1,1,12),col,a.hp[0]+.06,a.hp[1],a.hp[2])};
G[42]=function(root,pivot,R){const B=blob(root,pivot,R,{c:'#3f6fe8',A:[1.02,1.02,1],C:[0,1.3,0],er:.17,spread:.34,elev:.12});const {body,C,A}=B;
 for(const d of[[.75,.72,.22],[.75,.72,-.22],[.6,.92,0]])on(body,sph(.13,.3,1.1,1,12),'#1a2a6a',C,A,d,0,{flat:1});on(body,sph(.2,.5,.6,1.2,12),'#ffffff',C,A,[1,-.32,0],0,{flat:1});openMouth(body,C,A,[1,-.36,0],.15,.05);
 crown(body,TM(-.05,2.26,0,0,0,.05),.36);for(const s of[1,-1]){const a=Node(B.par,[0,1.3,s*1.02]);a.at(sph(.26,1,1,1,12),WH,.12,1.2,s*1.12);a.s=s;a.hp=[.12,1.2,s*1.12];a.build();R.arms.push(a);const L=Node(pivot,[0,.24,s*.42],.035);L.at(sph(.3,1.3,.62,1,14),'#ff5a4a',.14,.18,s*.42);L.mode='step';L.bx=0;L.by=.24;L.ph=s>0?0:PI;L.build();R.legs.push(L)}
 addEx(R,(dt,t,s)=>{body.g.rotation.x=Math.sin(t*(s==='chase'?11:2))*.1});return B.done(3)};
G[43]=function(root,pivot,R){const B=biped(root,pivot,R,{c:'#ffffff',c2:'#ffe8b8',hc:'#ffe2c4',ac:'#ff7a5a',hand:WH,fc:'#8a5a34',mz:'smile',mr:.12});const {body,head,HC,HA,C,A}=B;
 head.add(cone(.66,.8,16),'#ff6a4a',TM(HC[0]-.05,HC[1]+HA[1]+.18,0,0,0,.08));head.add(tor(.56,.09,TAU,6,24).rotateX(PI/2),'#ffd23f',TM(HC[0]-.03,HC[1]+HA[1]*.72,0,0,0,.08),{ol:false});body.add(tor(1,.08,TAU,6,24).rotateX(PI/2).scale(A[0],1,A[2]),'#ff7a5a',TM(C[0],C[1]-.1,0),{ol:false});
 const w=Node(B.par,[-.85,1.5,0],.03);for(let k=0;k<4;k++){const a=k*PI/2+.4;w.add(box(.08,1.25,.42).translate(0,.8,0),k%2?'#ffd23f':'#7ad0ff',TM(-.85,1.5,0,a,0,0));w.add(box(.12,1.4,.09).translate(0,.7,0),'#8a5a34',TM(-.85,1.5,0,a,0,0),{ol:false})}w.at(sph(.2,1,1,1,10),'#ff6a4a',-.85,1.5,0);w.build();addEx(R,(dt,t,s)=>w.g.rotation.x+=dt*(s==='chase'?9:s==='sleep'?.6:2.2));
 staff(B.hand(-1),B.hand(-1).hp,1.7,'#8a5a34',(m,y)=>B.hand(-1).add(cone(.16,.5,10),'#d8e4f4',m(TM(0,y+.2,0))));return B.done(3.2)};
G[44]=function(root,pivot,R){const B=biped(root,pivot,R,{c:'#d8986a',c2:'#f0c89a',ac:'#c8875a',hand:'#e8b080',fc:'#a8704a',mz:'open',HA:[.66,.6,.64],A:[.86,.78,.8],C:[0,.95,0],HC:[.1,2.12,0],HP:[0,1.55,0],ar:.27,blush:true});const {body,head,HC,HA,C,A}=B;
 for(let j=0;j<4;j++)for(let i=0;i<6;i++){const th=(i+(j%2)*.5)/6*TAU;on(body,box(.06,.17,.42),(i+j)%2?'#e8b080':'#b8744a',C,A,[Math.cos(th),-.45+j*.3,Math.sin(th)],.0,{ol:false})}for(let i=0;i<7;i++){const a=i/7*TAU;head.add(box(.22,.28,.22),'#e8b888',TM(HC[0]+Math.cos(a)*.42,HC[1]+HA[1]+.1,Math.sin(a)*.42,0,-a,0))}head.add(cyl(.55,.55,.16,16),'#c8875a',TM(HC[0],HC[1]+HA[1]-.06,0));
 {const a=B.hand(-1),p=a.hp;a.add(box(.14,1,.82),'#8a5a34',TM(p[0]+.25,p[1]+.1,p[2]));a.add(box(.18,.12,.86),GOLD,TM(p[0]+.25,p[1]+.3,p[2]),{ol:false});a.add(starGeo(.2,.09,.05).rotateY(PI/2),GOLD,TM(p[0]+.36,p[1]+.02,p[2]),{glow:.6,ol:false})}return B.done(3.2)};
G[45]=function(root,pivot,R){const B=biped(root,pivot,R,{c:'#9a8ad8',c2:'#e8dcff',hc:'#9a8ad8',ear:'small',ei:'#ffb8d0',mz:'none',HA:[.6,.5,.62],A:[.9,.76,.84],fc:'#8070c0'});const {body,head,HC,HA,C,A}=B;
 head.at(sph(.42,1,.72,1.25,16),'#b8a8ec',HC[0]+.42,HC[1]-.2,0);for(const s of[1,-1]){head.at(sph(.07,.7,1,1,8),'#5a4a8a',HC[0]+.8,HC[1]-.04,s*.2,{ol:false});head.at(sph(.08,1,1.3,1,8),WH,HC[0]+.72,HC[1]-.48,s*.2,{ol:false})}
 body.add(new THREE.CylinderGeometry(.92,.98,.72,20),WH,TM(C[0],C[1]-.28,0));body.add(tor(.95,.05,TAU,5,24).rotateX(PI/2),'#5ac8ff',TM(C[0],C[1]-.05,0),{ol:false});head.at(sph(.3,1.2,.36,1,12),'#ffffff',HC[0]-.05,HC[1]+HA[1]+.02,0);head.at(sph(.18,1,.5,1,10),'#5ac8ff',HC[0]-.05,HC[1]+HA[1]+.16,0);
 {const a=B.hand(-1);const m=staff(a,a.hp,1.9,'#b8804a',null);a.add(new THREE.CylinderGeometry(.34,.28,.34,14),'#d8a468',m(TM(0,1.5,0)));a.add(new THREE.CylinderGeometry(.3,.3,.05,14),'#7ae8f8',m(TM(0,1.66,0)),{glow:.5,ol:false})}twinkles(R,B.par,[[.5,2.9,.5,'#e0fbff'],[-.4,3,-.4,'#e0fbff'],[.2,3.2,0,'#ffffff']],'○');return B.done(3)};
G[46]=function(root,pivot,R){const B=blob(root,pivot,R,{c:'#b8743c',A:[.86,1.15,.86],C:[0,1.25,0],er:.13,elev:.46,spread:.36,blush:false});const {body,C,A}=B;
 on(body,cyl(.56,.56,.12,24).rotateZ(PI/2),'#fff8e0',C,A,[1,-.05,0],-.05);on(body,tor(.58,.07,TAU,6,26).rotateY(PI/2),GOLD,C,A,[1,-.05,0],.02,{ol:false});for(let i=0;i<8;i++){const a=i/8*TAU;body.at(sph(.045,1,1,1,6),'#8a5a34',1,1.2+Math.cos(a)*.42,Math.sin(a)*.42,{ol:false})}
 const h=Node(body.g,[0,0,0],.02);h.g.position.set(1.02,0,0);h.add(box(.05,.42,.07).translate(0,.2,0),'#5a3a22',TM(),{ol:false});h.build();h.g.position.set(1,1.2-(C[1]-A[1]),0);addEx(R,(dt,t,s)=>h.g.rotation.x=t*(s==='chase'?7:1.2));
 for(const s of[1,-1])on(body,sph(.24,.5,.42,1.4,12),'#ffffff',C,A,[1,.24,s*.3],.02,{ol:false});body.add(cone(.62,.6,4).rotateY(PI/4),'#8a4a2a',TM(0,2.62,0));for(const s of[1,-1]){body.at(sph(.28,1,.8,1,12),GOLD,-.05,2.45,s*.62);body.at(sph(.07,1,1,1,8),'#c8801a',-.05,2.72,s*.62,{ol:false});const L=Node(pivot,[0,.22,s*.36],.035);L.at(sph(.26,1.3,.62,1,14),'#8a4a2a',.12,.17,s*.36);L.mode='step';L.bx=0;L.by=.22;L.ph=s>0?0:PI;L.build();R.legs.push(L)}return B.done(3.2)};
G[47]=function(root,pivot,R){const B=biped(root,pivot,R,{c:'#e8343f',c2:'#fff4e0',hc:'#ffc86a',ear:'round',ei:'#ffb0a0',mz:'cat',nose:'#8a4a2a',ac:'#e8343f',hand:WH,fc:'#22222c'});const {body,head,HC,HA,C,A}=B;
 for(let i=0;i<13;i++){const a=i/13*TAU;head.at(sph(.24,1,1,1,10),i%2?'#ff8a2a':'#e86a1c',HC[0]-.16,HC[1]+Math.cos(a)*.62,Math.sin(a)*.66)}head.add(cyl(.62,.62,.07,20),'#22222c',TM(HC[0]-.05,HC[1]+HA[1]+.02,0,0,0,.08));head.add(cyl(.42,.4,.6,18),'#22222c',TM(HC[0]-.08,HC[1]+HA[1]+.34,0,0,0,.08));head.add(cyl(.43,.42,.14,18),'#ffd23f',TM(HC[0]-.06,HC[1]+HA[1]+.12,0,0,0,.08),{ol:false});
 for(let i=0;i<3;i++)on(body,sph(.07,.5,1,1,8),GOLD,C,A,[1,.35-i*.34,0],.05,{ol:false});for(const s of[1,-1])body.at(sph(.24,1,.5,1,10),GOLD,0,C[1]+A[1]*.6,s*A[2]*.82);staff(B.hand(-1),B.hand(-1).hp,1.35,'#22222c',(m,y)=>B.hand(-1).add(starGeo(.3,.14,.08),'#ffe14a',m(TM(0,y+.25,0)),{glow:1}));capeAt(B,'#ffd23f');return B.done(3.4)};
G[48]=function(root,pivot,R){const B=biped(root,pivot,R,{c:'#ff4a3a',c2:'#ffffff',hc:'#ff4a3a',ac:'#ff4a3a',hand:'#22222c',fc:'#22222c',mz:'none',blush:false,HA:[.64,.6,.62],er:.16});const {body,head,HC,HA,C,A}=B;
 on(head,sph(.46,.35,.62,1.05,18),'#bfeaff',HC,HA,[1,.08,0],-.09,{ol:false});head.add(tor(.6,.055,PI*1.0,6,24).rotateY(PI/2),'#ffffff',TM(HC[0],HC[1]+.05,0),{ol:false});on(head,starGeo(.15,.07,.04).rotateY(PI/2),'#ffd23f',HC,HA,[.75,.85,0],.02,{glow:.5,ol:false});on(body,disc(.3,18),'#ffffff',C,A,[1,.1,0],.09,{flat:1});on(body,starGeo(.19,.09,.03).rotateY(PI/2),'#ffb01f',C,A,[1,.1,0],.1,{ol:false});
 for(const s of[1,-1]){body.add(cyl(.18,.22,.7,12).rotateZ(PI/2),'#c8d2e0',TM(-.8,1,s*.28));body.at(sph(.17,1.6,1,1,10),'#ffb02a',-1.25,1,s*.28,{glow:1,ol:false})}
 {const a=B.hand(-1),m=staff(a,a.hp,1.5,'#e8eef6',null);for(let i=0;i<4;i++)for(let j=0;j<3;j++)a.add(box(.2,.2,.05),(i+j)%2?'#22222c':'#ffffff',m(TM(.12+i*.2,.62+j*.2,0)),{ol:false})}return B.done(3)};
G[49]=function(root,pivot,R){const B=blob(root,pivot,R,{c:'#6a8ad0',A:[.92,.92,.88],C:[0,1.7,0],float:.25,er:.17,elev:.05});const {body,C,A}=B;openMouth(body,C,A,[1,-.38,0],.13);
 for(let i=0;i<8;i++){const a=i/8*TAU+.2,x=Math.cos(a),z=Math.sin(a);ballTail(body,[[x*.55,1.05,z*.55],[x*.85,.65,z*.85],[x*1.2,.55,z*1.2],[x*1.42,.85,z*1.42]],.23,.11,i%2?['#6a8ad0','#8aa8e8']:['#5a7ac0','#7a98d8'],6)}
 for(const p of[[0,2.62,0,.42],[.38,2.55,.24,.3],[.36,2.55,-.26,.3],[-.4,2.55,.1,.34],[-.05,2.84,.12,.3]])body.at(sph(p[3],1.1,.78,1,14),'#eef4ff',p[0],p[1],p[2]);const w=[0,1,2].map(k=>{const n=Node(B.par,[0,.75-k*.2,0],.02);n.add(tor(1.05-k*.26,.09,TAU*.8,6,26).rotateX(PI/2),'#ffffff',TM(0,.75-k*.2,0),{glow:.4});n.build();return n});addEx(R,(dt,t,s)=>w.forEach((n,k)=>n.g.rotation.y=-t*(s==='chase'?11:4)*(1-k*.2)));return B.done(3.3)};
G[50]=function(root,pivot,R){const B=blob(root,pivot,R,{c:'#ffc85a',A:[1.05,.98,1],C:[0,1.55,0],float:.2,er:.18,elev:.14,spread:.44});const {body,C,A}=B;
 on(body,sph(.8,.3,.72,1,18),'#fff8e4',C,A,[.8,-.62,0],-.12,{ol:false});on(body,tor(.13,.055,TAU,6,16).rotateY(PI/2),'#ff8a7a',C,A,[1,-.22,0],.04,{ol:false});const L=[];for(let i=0;i<22;i++){const y=1-2*(i+.5)/22,r=Math.sqrt(1-y*y),a=i*2.4;if(Math.cos(a)*r>.55)continue;L.push([Math.cos(a)*r,y,Math.sin(a)*r])}spikes(body,C,A,L,'#ff9a3a',.32,.12);
 for(const s of[1,-1]){const f=Node(B.par,[0,1.5,s*1],.03);f.at(sph(.34,.9,.7,.4,12),'#ff9a3a',-.05,1.5,s*1.2);f.build();addEx(R,(dt,t,q)=>f.g.rotation.y=Math.sin(t*(q==='chase'?22:5))*.5*s)}body.at(sph(.42,.35,1,.3,12),'#ff9a3a',-1.2,1.6,0);
 body.at(sph(.5,1.1,.4,1.1,14),'#2a5ac8',-.02,2.55,0);body.add(cyl(.4,.44,.2,16),'#2a5ac8',TM(-.02,2.44,0));on(body,starGeo(.13,.06,.05).rotateY(PI/2),GOLD,C,A,[.62,.86,0],.14,{glow:.6,ol:false});twinkles(R,B.par,[[1.2,2.5,.5],[-.6,2.9,.6],[.7,3,-.6]],'○');return B.done(3.2)};
G[51]=function(root,pivot,R){const B=blob(root,pivot,R,{c:'#5fdc6a',A:[1.15,1,1.1],C:[0,1.02,0],er:.2,elev:.16,spread:.4,geo:null});const {body,C,A}=B;openMouth(body,C,A,[1,-.3,0],.18);body.at(sph(1.2,1.05,.24,1,20),'#5fdc6a',0,.2,0,{ol:false});body.at(sph(.2,1.2,.7,.5,8),WH,.45,1.78,-.45,{ol:false});
 crown(body,TM(0,2.12,0,0,0,.06),.44,'#ff5ac8');for(const s of[1,-1]){body.at(sph(.34,1,1,1,12),'#7af08a',.1,.9,s*1.15);}capeAt({body,C,A},'#c03a8a',1.4);body.add(tor(.92,.12,TAU*.9,6,24).rotateX(PI/2),'#ffffff',TM(-.1,1.62,0),{ol:false});[[.9,.35,.9],[-.8,.3,1],[-.9,.3,-.8],[.8,.3,-1]].forEach((p,i)=>body.at(sph(.2,1,.8,1,10),['#ff9ad0','#7ad8ff','#ffd86a','#b08aff'][i],p[0],p[1],p[2]));
 addEx(R,(dt,t,s)=>{const k=Math.sin(t*(s==='chase'?12:s==='sleep'?1.6:3))*(s==='chase'?.12:.05);body.g.scale.set(1-k*.6,1+k,1-k*.6)});return B.done(3)};
G[52]=function(root,pivot,R){const B=biped(root,pivot,R,{c:'#5a6ab0',c2:'#c8d4f0',hc:'#c8d4f0',ac:'#c8d4f0',hand:'#4a5898',fc:'#4a5898',mz:'none',blush:false,HA:[.62,.52,.6],A:[.84,.76,.76],ar:.25});const {body,head,HC,HA,C,A}=B;
 on(head,sph(.42,.35,.42,1.15,16),'#1a2448',HC,HA,[1,.05,0],-.04,{ol:false});for(const s of[1,-1]){head.add(cone(.12,.5,8),'#ffd23f',TM(HC[0],HC[1]+HA[1]+.1,s*.36,s*.4,0,0));head.at(sph(.17,1,1,.7,10),'#ffd23f',HC[0],HC[1],s*.62);body.at(sph(.36,1,.8,1,14),'#ffd23f',-.02,C[1]+A[1]*.62,s*.78);body.add(cyl(.12,.14,.8,10).rotateZ(-PI/2+.2),'#8a9ad0',TM(.1,2.05,s*.92));body.at(sph(.14,1,1,1,8),'#5af0ff',.52,2.13,s*.92,{glow:1,ol:false})}
 on(body,disc(.24,18),'#5af0ff',C,A,[1,.12,0],.08,{flat:1,glow:1});on(body,tor(.27,.05,TAU,6,20).rotateY(PI/2),'#ffd23f',C,A,[1,.12,0],.07,{ol:false});sword(B.hand(-1),B.hand(-1).hp,{len:1.15,col:'#7af6ff',guard:'#ffd23f',hilt:'#4a5898',glow:1});const hl=halo('rgba(120,240,255,.6)',1.5);hl.position.set(.7,C[1],0);B.par.add(hl);addEx(R,(dt,t)=>hl.material.opacity=.4+.3*Math.sin(t*4));return B.done(3.1)};
G[53]=function(root,pivot,R){const Y='#ffb82a',B=biped(root,pivot,R,{c:Y,c2:'#fff4c8',hc:Y,ac:Y,hand:Y,fc:'#f09a1a',mz:'long',mc:Y,HA:[.62,.56,.6],A:[.86,.8,.8],C:[0,.95,0],HC:[.1,2.12,0],HP:[0,1.55,0],elev:.32});const {body,head,HC,HA,C,A,par}=B;
 for(const s of[1,-1]){head.add(cone(.13,.72,8),'#fff6d8',TM(HC[0]-.28,HC[1]+HA[1]+.22,s*.3,s*.35,0,.4));for(let k=0;k<3;k++)head.add(cone(.12,.42,7),'#ff5a4a',TM(HC[0]-.45,HC[1]+.15-k*.24,s*(.5-k*.04),s*1.1,0,.7),{ol:false})}crown(head,TM(HC[0]-.02,HC[1]+HA[1]+.06,0,0,0,.1),.3,'#ff4a8a');spikes(body,C,A,[[-1,.7,0],[-1,.25,0],[-1,-.2,0]],'#ff5a4a',.36,.15);ballTail(body,[[-.7,.6,0],[-1.3,.45,.1],[-1.75,.75,.1],[-1.95,1.2,0]],.34,.1,[Y,'#ffcf5a'],8);
 for(const s of[1,-1])wing(par,R,s,[-.4,1.5,.55],[[-.3,.5,.45,.5,.35,1.3,.18,'#ffffff',.5,.35],[-.45,.3,.85,.42,.35,1.2,.18,'#fff2b0',.8,.4],[-.55,0,1.05,.34,.35,1,.18,'#ffd86a',1.1,.5]]);
 on(body,disc(.27,18),'#ff4a5a',C,A,[1,.15,0],.06,{flat:1});on(body,starGeo(.2,.09,.05).rotateY(PI/2),'#ffffff',C,A,[1,.15,0],.09,{glow:.8,ol:false});const hh=halo('rgba(255,226,120,.75)',2.6);hh.position.set(-.5,2,0);par.add(hh);addEx(R,(dt,t)=>hh.material.opacity=.45+.25*Math.sin(t*2.6));twinkles(R,par,[[.9,2.9,.7],[-.7,3.1,-.7],[.3,3.4,.2],[-.9,2.2,1]]);return B.done(3.5)};

/* 暗色生態域：腳下加柔光圈，讓輪廓跳出來 */
const POOL={22:'#bff8ff',24:'#e8f0ff',26:'#ffd0f4',27:'#d8c8ff',32:'#ffd08a',39:'#fff0b0',50:'#bff6ff',52:'#9ff6ff'};
for(let bi=12;bi<SE.NB;bi++){if(!G[bi])continue;BUILD[bi]=G[bi];if(POOL[bi])G[bi].pool=POOL[bi]}
})();
