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

/* R34 第 10 章 水上探險（54..59） */
const stk10=(a,len,col,top,tilt=-.12,rx=-.5)=>{const M=HOLD(a.hp,tilt,a.s<0?rx:-rx),m=x=>M.clone().multiply(x);a.add(cyl(.055,.055,len,8),col,m(TM(0,-.55,0)));if(top)top(m,len-.55);return m};
const whisk10=(n,C,A,y,col)=>{for(const s of[1,-1])for(let k=0;k<3;k++){const w=onEll(C,A,[.8,y-k*.12,s*.55],0);n.add(box(.02,.024,.36),col,faceTo(w.p,w.n).multiply(TM(.02,0,s*.12,s*(.22-k*.22),0,0)),{flat:1})}};
const capt10=(n,HC,HA,top,band,ti=.1)=>{const x=HC[0]-.06,y=HC[1]+HA[1];n.add(cyl(.5,.46,.24,20),band,TM(x,y-.02,0,0,0,ti));n.at(sph(1,.66,.24,.66,18),top,x-.03,y+.22,0,{rz:ti});n.add(cyl(.505,.485,.07,20),GOLD,TM(x,y-.08,0,0,0,ti),{ol:false});n.at(sph(.34,1,.18,1.15,12),'#22264a',x+.42,y-.06,0,{rz:-.22})};
const anch10=(n,M,k,col)=>{const m=q=>M.clone().multiply(q);n.add(box(.05,.36*k,.07*k),col,m(TM()),{ol:false});n.add(box(.05,.06*k,.24*k),col,m(TM(0,.09*k,0)),{ol:false});n.add(tor(.06*k,.024*k,TAU,5,10).rotateY(PI/2),col,m(TM(0,.23*k,0)),{ol:false});n.add(arc(.15*k,.036*k).rotateZ(PI).rotateY(PI/2),col,m(TM(0,-.04*k,0)),{ol:false})};
/* 54 水獺船長 */
G[54]=function(root,pivot,R){const BR='#a8704a',CR='#ffe8c8';const B=biped(root,pivot,R,{c:BR,c2:CR,belly:false,ear:'small',ei:'#ffb8a0',mz:'snout',mc:CR,nose:'#4a2a1a',fc:'#8a5838',hand:'#8a5838',HA:[.66,.56,.64]});const {body,head,HC,HA,C,A}=B;
 capt10(head,HC,HA,'#ffffff','#2f5fb0');anch10(head,TM(HC[0]+.6,HC[1]+HA[1]+.23,0,0,0,.1),1.05,GOLD);whisk10(head,HC,HA,-.2,'#5a3420');
 const v=new THREE.SphereGeometry(1,22,8,0,TAU,PI*.18,PI*.34);v.scale(A[0]*1.04,A[1]*1.04,A[2]*1.04);body.add(v,'#ffffff',TM(C[0],C[1],C[2]));for(const y of[.18,-.02])body.add(tor(1,.05,TAU,5,28).rotateX(PI/2).scale(A[0]*Math.sqrt(1-y*y/A[1]/A[1])*1.05,1,A[2]*Math.sqrt(1-y*y/A[1]/A[1])*1.05),'#3f8ae0',TM(C[0],C[1]+y,0),{ol:false});
 for(const s of[1,-1])on(body,cone(.13,.34,8).rotateZ(PI),'#ff5a5a',C,A,[1,.5,s*.12],.05,{},TM(0,-.06,0,s*.45,0,0));on(body,sph(.09,1,1,1,8),'#ff5a5a',C,A,[1,.68,0],.05);
 const tail=Node(root,[-.6,.55,0]);[[-.75,.5,.32],[-1.05,.42,.3],[-1.35,.44,.27],[-1.62,.54,.23],[-1.84,.7,.17]].forEach(q=>tail.at(sph(q[2],1.15,.62,1.15,12),BR,q[0],q[1],0));tail.build();R.tail=tail.g;
 const a=B.hand(-1);stk10(a,1.9,'#d8a060',(m,y)=>{a.add(sph(.27,1,1.75,.34,14),'#ffd23f',m(TM(0,y+.36,0,0,.6,0)));a.add(box(.62,.12,.24),'#ff5a5a',m(TM(0,y+.36,0,0,.6,0)),{ol:false})});
 const l=B.hand(1),p=l.hp;l.add(cyl(.5,.46,.08,20),'#4fc878',TM(p[0]+.1,p[1]+.05,p[2]+.1,0,0,-1.15));l.at(sph(.15,1,.9,1,10),'#ff8ab8',p[0]+.22,p[1]+.1,p[2]+.1);l.at(sph(.08,1,1,1,8),'#ffe07a',p[0]+.33,p[1]+.13,p[2]+.1,{ol:false});return B.done(3)};
/* 55 袋鼠農夫 */
G[55]=function(root,pivot,R){const TN='#c26a3a',CR='#ffe2bc',BL='#4a86e0';const B=biped(root,pivot,R,{c:TN,c2:CR,belly:false,mz:'snout',mc:CR,nose:'#5a2a1a',C:[0,1.0,0],A:[.74,.82,.7],HP:[0,1.65,0],HC:[.12,2.2,0],HA:[.56,.52,.54],feet:false,ar:.19});const {body,head,HC,HA,C,A}=B;
 for(const s of[1,-1]){head.at(sph(.2,.7,2.3,1,12),TN,HC[0]-.2,HC[1]+.98,s*.52,{rx:s*.62,rz:.1});head.at(sph(.12,.6,2,.95,10),'#ffb8a8',HC[0]-.09,HC[1]+.98,s*.53,{rx:s*.62,rz:.1,ol:false})}
 head.at(sph(.3,1.25,.7,.95,14),CR,HC[0]+.6,HC[1]-.2,0);head.at(sph(.1,.8,.75,1.25,10),'#4a2418',HC[0]+.95,HC[1]-.1,0,{ol:false});head.add(cyl(.86,.92,.08,24),'#ffd86a',TM(HC[0]-.05,HC[1]+HA[1]*.74,0,0,0,.14));head.at(sph(.48,1,.72,1,16),'#ffd86a',HC[0]-.1,HC[1]+HA[1]*.84,0,{rz:.14});head.add(tor(.47,.06,TAU,6,22).rotateX(PI/2),'#ff5a4a',TM(HC[0]-.07,HC[1]+HA[1]*.88,0,0,0,.14),{ol:false});
 const p0=new THREE.SphereGeometry(1,24,9,0,TAU,PI*.47,PI*.53);p0.scale(A[0]*1.05,A[1]*1.05,A[2]*1.05);body.add(p0,BL,TM(C[0],C[1],0));for(const s of[1,-1]){on(body,box(.06,.62,.15),BL,C,A,[1,.42,s*.4],.02,{ol:false});on(body,sph(.08,.5,1,1,8),GOLD,C,A,[1,.1,s*.4],.06,{ol:false})}
 on(body,sph(.4,.42,.8,1.05,16),'#6aa4f4',C,A,[1,-.42,0],-.02);const jx=C[0]+A[0]+.03,jy=C[1]+.06;body.at(sph(.2,1,1,1,14),'#f0ac74',jx,jy,0);for(const s of[1,-1]){body.at(sph(.055,1,2.6,.8,8),'#f0ac74',jx-.05,jy+.27,s*.1,{rx:s*.2});body.at(sph(.034,.6,1.2,1,8),INK,jx+.18,jy+.05,s*.075,{ol:false})}body.at(sph(.035,1,.8,1.2,6),'#5a2a1a',jx+.2,jy-.02,0,{ol:false});
 for(const s of[1,-1]){const L=Node(pivot,[0,.35,s*.4],.035);L.at(sph(.29,1,1.1,.8,12),TN,-.02,.42,s*.42);L.at(sph(.24,2,.6,.9,14),'#a8562c',.24,.16,s*.44);L.mode='step';L.bx=0;L.by=.35;L.ph=0;L.build();R.legs.push(L)}
 const tail=Node(root,[-.6,.7,0]);tail.add(tube([[-.5,.75,0],[-1.05,.4,0],[-1.6,.28,0],[-2.05,.55,0]],.21,16,10),TN,TM());tail.at(sph(.21,1.2,1,1,10),'#a8562c',-2.05,.57,0);tail.build();R.tail=tail.g;
 const a=B.hand(-1);stk10(a,1.8,'#a8703e',(m,y)=>{a.add(box(.1,.1,.62),'#c8d4e4',m(TM(0,y,0)));for(const z of[-.26,0,.26])a.add(cone(.055,.52,8),'#e8f0fa',m(TM(0,y+.05,z)))},-.12,-.68);return B.done(3.9)};
/* 56 海獅救生員 */
G[56]=function(root,pivot,R){const GY='#6a86b0',LT='#dceaf8';const B=blob(root,pivot,R,{c:GY,C:[.05,2.0,0],A:[.62,.6,.6],er:.15,elev:.16,spread:.46,bd:[.8,-.2,.66]});const {body,C,A}=B;
 body.at(sph(1,.8,.98,.78,22),GY,-.1,1.05,0);body.at(sph(1,.5,.92,.6,20),LT,.36,1.2,0,{ol:false});body.at(sph(.26,1,.72,1.2,14),LT,C[0]+.52,C[1]-.17,0);body.at(sph(.09,.9,.8,1.2,10),INK,C[0]+.77,C[1]-.06,0,{ol:false});body.add(arc(.09,.02).rotateZ(PI).rotateY(PI/2),MOUTH,TM(C[0]+.77,C[1]-.2,0),{flat:1});whisk10(body,C,A,-.14,'#33405a');
 body.add(tor(.92,.25,TAU,10,32).rotateX(PI/2),'#ffffff',TM(-.08,.92,0,0,0,.1));for(let k=0;k<4;k++)body.add(tor(.92,.264,TAU/8,10,8).rotateX(PI/2),'#ff4a4a',TM(-.08,.92,0,0,0,.1).multiply(TM(0,0,0,0,k*PI/2+PI/5,0)),{ol:false});
 body.add(cyl(.55,.6,.2,20),'#ff4a4a',TM(C[0]-.05,C[1]+A[1]*.72,0,0,0,.1));body.at(sph(.4,1.15,.2,1.25,14),'#ff4a4a',C[0]+.52,C[1]+A[1]*.66,0,{rz:-.1});body.add(box(.05,.2,.07),WH,TM(C[0]+.545,C[1]+A[1]*.75,0),{ol:false});body.add(box(.05,.07,.2),WH,TM(C[0]+.547,C[1]+A[1]*.75,0),{ol:false});
 for(const s of[1,-1]){const f=Node(B.par,[-.05,1.45,s*.68],.04);f.at(sph(.24,.8,2.1,.5,12),'#58739c',.02,1.25,s*1.12,{rx:-s*.95});f.build();f.s=s;f.hp=[0,1.2,s*1.3];R.arms.push(f);const L=Node(pivot,[0,.2,s*.4],.035);L.at(sph(.28,1.45,.42,1,14),'#58739c',.2,.13,s*.4,{ry:-s*.3});L.mode='step';L.bx=0;L.by=.2;L.ph=s>0?0:PI;L.build();R.legs.push(L)}
 const b=Node(body.g,[0,0,0],.04);b.at(sph(.46,1,1,1,20),WH,0,0,0);for(let k=0;k<3;k++){const g=new THREE.SphereGeometry(.468,6,14,k*TAU/3,TAU/6);b.add(g,['#ff5a6e','#ffd23f','#3fa8ff'][k],TM(),{ol:false})}b.build();const by=C[1]+A[1]+.5-(C[1]-A[1]);b.g.position.set(C[0]-.05,by,0);addEx(R,(dt,t,s)=>{const q=s==='chase'?9:3;b.g.position.y=by+Math.abs(Math.sin(t*q))*(s==='sleep'?0:.2);b.g.rotation.set(t*q*.3,t*q*.5,0)});
 return B.done(3.7)};
/* 57 鯨魚老船長 */
G[57]=function(root,pivot,R){const BL='#3f6ab8',LT='#e4f0ff';const B=blob(root,pivot,R,{c:BL,C:[0,1.4,0],A:[1.2,1.06,1.12],er:.17,elev:.2,spread:.5,bd:[.85,-.02,.68]});const {body,C,A}=B;
 on(body,sph(1,.3,.72,1,20),LT,C,A,[1,-.72,0],-.2,{ol:false});for(let k=-2;k<=2;k++)on(body,sph(.045,.5,5,1,8),'#a8c4e8',C,A,[1,-.86,k*.2],.05,{ol:false});
 [[0,-.17,.3],[.26,-.12,.27],[-.26,-.12,.27],[.5,.02,.21],[-.5,.02,.21],[.13,-.4,.25],[-.13,-.4,.25]].forEach(q=>{const e=onEll(C,A,[1,-.24+q[1],q[0]*1.15],-.02);body.at(sph(q[2],.75,1,1,12),WH,e.p[0],e.p[1],e.p[2])});for(const s of[1,-1])on(body,sph(.17,.8,.62,1.35,12),WH,C,A,[1,-.09,s*.15],.1,{},TM(0,0,0,-s*.25,0,0));on(body,sph(.075,.7,.6,1,8),'#8a2b2b',C,A,[1,-.23,0],.2,{ol:false});
 const HX=[.08,C[1]-.02,0],HB=[1,A[1]*.94,1];body.add(cyl(.66,.62,.26,22),'#22306a',TM(.12,2.42,0,0,0,-.1));body.at(sph(1,.84,.27,.84,20),'#22306a',.1,2.68,0,{rz:-.1});body.add(cyl(.665,.64,.08,22),GOLD,TM(.12,2.36,0,0,0,-.1),{ol:false});body.at(sph(.4,1,.18,1.25,14),'#14183a',.74,2.28,0,{rz:-.35});anch10(body,TM(.97,2.68,0,0,0,-.1),1.35,GOLD);
 for(const s of[1,-1]){on(body,sph(.2,.5,.42,1.3,10),WH,C,A,[1,.47,s*.44],.02,{ol:false});const f=Node(B.par,[0,1.35,s*1.0],.04);f.at(sph(.3,.8,1.7,.5,14),'#33589e',.12,1.02,s*1.3,{rx:-s*.5});f.s=s;f.hp=[.3,.95,s*1.42];if(s<0){const w=f.hp,M=TM(w[0]+.1,w[1]+.2,w[2]-.12,0,0,0);f.add(tor(.36,.07,TAU,7,22).rotateY(PI/2),'#b0743e',M);for(let k=0;k<4;k++)f.add(cyl(.035,.035,1.06,6),'#d89a5a',M.clone().multiply(TM(0,0,0,k*PI/4,0,0)).multiply(TM(0,-.53,0)),{ol:false});f.at(sph(.12,.8,1,1,10),GOLD,w[0]+.12,w[1]+.2,w[2]-.12);for(let k=0;k<8;k++){const a=k*PI/4;f.at(sph(.055,1,1,1,6),'#d89a5a',w[0]+.1,w[1]+.2+Math.cos(a)*.53,w[2]-.12+Math.sin(a)*.53)}}f.build();R.arms.push(f);
  const L=Node(pivot,[0,.22,s*.45],.035);L.at(sph(.3,1.35,.55,1,14),'#33589e',.15,.17,s*.45);L.mode='step';L.bx=0;L.by=.22;L.ph=s>0?0:PI;L.build();R.legs.push(L)}
 const tail=Node(root,[-.95,1,0]);tail.add(tube([[-.8,.95,0],[-1.4,.75,0],[-1.8,1.15,0],[-1.9,1.75,0]],.27,16,10),BL,TM());for(const s of[1,-1])tail.at(sph(.34,.42,.8,1.75,14),BL,-1.9,2.0,s*.46,{rx:-s*.5});tail.build();R.tail=tail.g;
 const w=Node(body.g,[0,0,0],.02);for(let k=0;k<7;k++){const a=k/6*TAU,o=k===6;w.at(sph(o?.2:.15,1,1.2,1,10),o?'#e8fcff':'#8adcff',o?0:Math.cos(a)*.3,o?.72:.56,o?0:Math.sin(a)*.3,{glow:1})}w.add(cyl(.1,.15,.62,10),'#a8ecff',TM(0,.25,0),{glow:1});w.build();w.g.position.set(-.3,C[1]+A[1]+.42-(C[1]-A[1]),0);addEx(R,(dt,t,s)=>{const k=.85+.28*Math.sin(t*(s==='chase'?10:s==='sleep'?1.2:3.4));w.g.scale.set(1,k,1)});return B.done(3.8)};
/* 58 海豚特技王 */
G[58]=function(root,pivot,R){const BL='#38a4ea',LT='#f4fcff';const B=biped(root,pivot,R,{float:.42,fa:.14,c:BL,c2:LT,mz:'none',C:[0,1.05,0],A:[.62,.82,.6],HP:[0,1.6,0],HC:[.1,2.12,0],HA:[.62,.56,.58],arms:false,elev:.2,spread:.46});const {body,head,HC,HA,C,A,par}=B;
 head.at(sph(.4,.7,.62,1.15,16),LT,HC[0]+.36,HC[1]-.24,0,{ol:false});head.at(sph(.29,1.7,.5,.9,16),'#2f94d4',HC[0]+.74,HC[1]-.12,0);head.at(sph(.27,1.6,.44,.88,14),LT,HC[0]+.7,HC[1]-.27,0);for(const s of[1,-1])head.add(tube([[HC[0]+1.05,HC[1]-.24,s*.08],[HC[0]+.85,HC[1]-.27,s*.24],[HC[0]+.55,HC[1]-.18,s*.33]],.02,8,5),'#2a6a9a',TM(),{ol:false});
 const hm=new THREE.SphereGeometry(1,22,8,0,TAU,0,PI*.44);hm.scale(.7,.64,.67);head.add(hm,'#ff5a8a',TM(HC[0]-.06,HC[1]+.08,0,0,0,.14));head.add(tor(.67,.055,TAU,6,26).rotateX(PI/2),WH,TM(HC[0]-.08,HC[1]+.21,0,0,0,.14),{ol:false});head.add(sph(.7,.24,.66,.12,10),'#ffd23f',TM(HC[0]-.06,HC[1]+.42,0,0,0,.14),{ol:false});on(head,starGeo(.19,.085,.06).rotateY(PI/2),'#ffd23f',[HC[0]-.06,HC[1]+.08,0],[.7,.64,.67],[.72,.72,0],.03,{glow:.5});
 body.add(cone(.3,.75,12).scale(1,1,.35),'#2f94d4',TM(-.72,1.35,0,0,0,1.0));
 for(const s of[1,-1]){const f=Node(par,[0,1.35,s*.52],.04);f.at(sph(.2,.8,2.3,.5,12),'#2f94d4',.06,1.52,s*.98,{rx:s*1.05,rz:-.1});f.build();f.s=s;f.base=0;R.wings.push(f)}
 const bd=Node(par,[0,.2,0],.045);bd.at(sph(1,1.45,.1,.46,24),'#ffd23f',.1,.1,0);bd.at(sph(1,1.38,.1,.14,18),'#ff5a8a',.1,.125,0,{ol:false});for(const x of[-.62,.92])bd.add(starGeo(.17,.08,.04).rotateX(-PI/2),WH,TM(x,.22,0),{ol:false});bd.build();
 body.at(sph(.3,1.1,.9,1,14),BL,-.12,.38,0);for(const s of[1,-1])body.at(sph(.25,1.5,.4,.8,12),'#2f94d4',-.42,.32,s*.26,{ry:s*.5});
 body.add(tor(1,.055,TAU,6,24).rotateX(PI/2).scale(A[0]*.98,1,A[2]*.98),'#ffd23f',TM(C[0],C[1]-.18,0),{ol:false});on(body,starGeo(.15,.07,.05).rotateY(PI/2),'#ff5a8a',C,A,[1,-.2,0],.05,{glow:.5});capeAt(B,'#ff5a8a',1.15);
 const h=Node(par,[-.35,1.6,0],.03),RC=['#ff5a6e','#ffb02a','#ffe14a','#5fdc7a','#4ac0ff','#a87aff'];for(let k=0;k<12;k++)h.add(tor(1.62,.085,TAU/12+.02,7,6).rotateZ(k*TAU/12).rotateY(PI/2),RC[k%6],TM(-.35,1.6,0),{glow:.4});h.build();addEx(R,(dt,t,s)=>{h.g.rotation.x+=dt*(s==='chase'?5:s==='sleep'?.3:1.2)});
 addEx(R,(dt,t,s)=>{bd.g.rotation.x=Math.sin(t*(s==='chase'?7:2))*.07});return B.done(3.8)};
/* 59 大烏賊魔王 */
G[59]=function(root,pivot,R){const PU='#8a5ae0',PU2='#a87af4',DK2='#6a3ec4',PK='#ffb8ec';const B=blob(root,pivot,R,{c:PU,C:[0,2.0,0],A:[1.0,.86,.98],float:.45,fa:.14,er:.29,elev:.02,spread:.44,bl:'#ff8ad0',bd:[.86,-.42,.62]});const {body,C,A,par}=B;
 const mp=[[1.0,0],[.96,.35],[.88,.75],[.72,1.2],[.48,1.62],[.22,1.92],[0,2.05]].map(p=>new THREE.Vector2(p[0],p[1]));body.add(new THREE.LatheGeometry(mp,26),PU,TM(-.03,2.1,0,0,0,.08));
 for(const s of[1,-1]){body.at(sph(.5,.32,.95,1.15,14),PU2,-.12,3.42,s*.74,{rx:s*.55});body.at(sph(.3,.4,.9,1.1,12),PK,-.0,3.42,s*.78,{rx:s*.55,ol:false})}
 [[.62,3.3,.2,.1],[.5,3.52,-.16,.07],[.66,3.12,-.3,.08]].forEach(q=>body.at(sph(q[3],.5,1,1,8),PK,q[0]-.05,q[1],q[2],{ol:false}));
 openMouth(body,C,A,[1,-.62,0],.17,.02);
 const CM=TM(-.02,2.72,0,0,0,.08),cm=q=>CM.clone().multiply(q);body.add(cyl(1.0,1.04,.3,28),GOLD,cm(TM()));for(const y of[0,.3])body.add(tor(1.03,.05,TAU,6,30).rotateX(PI/2),GOLD2,cm(TM(0,y,0)),{ol:false});
 for(let k=0;k<8;k++){const a=k/8*TAU+PI/8,x=Math.cos(a)*1.02,z=Math.sin(a)*1.02;body.add(cone(.2,.5,8),GOLD,cm(TM(x,.27,z,z*.18,0,-x*.18)));body.at(sph(.09,1,1,1,8),k%2?'#ff5a8a':'#5ae0ff',x*1.1-.09,3.5+x*.08,z*1.1)}
 {const e=cm(TM(1.06,.12,0));body.add(disc(.36,20),'#2a1f5a',e.clone().multiply(TM(.03,.06,0)),{flat:1});body.add(tor(.36,.06,TAU,6,22).rotateY(PI/2),GOLD2,e.clone().multiply(TM(.02,.06,0)));anch10(body,e.clone().multiply(TM(.08,.04,0)),1.25,WH)}
 const T8=[];for(let i=0;i<8;i++){const a=i/8*TAU+PI/8,c=Math.cos(a),s=Math.sin(a),n=Node(par,[c*.5,1.35,s*.5],.04),P=(r,y)=>[c*r,y,s*r],pts=[P(.45,1.5),P(.78,.95),P(1.02,.42),P(1.42,.22),P(1.76,.5),P(1.66,.86),P(1.42,.8),P(1.45,.62)];const cv=new THREE.CatmullRomCurve3(pts.map(p=>V3(...p)));const g=new THREE.TubeGeometry(cv,18,.3,8,false),q=g.attributes.position;for(let k=0;k<=18;k++){const c0=cv.getPointAt(k/18),f=1-.66*k/18;for(let j=0;j<=8;j++){const v=k*9+j;q.setXYZ(v,c0.x+(q.getX(v)-c0.x)*f,c0.y+(q.getY(v)-c0.y)*f,c0.z+(q.getZ(v)-c0.z)*f)}}n.add(g,i%2?PU:PU2,TM());{const e=cv.getPoint(1);n.at(sph(.105,1,1,1,6),i%2?PU:PU2,e.x,e.y,e.z)}
  for(let k=0;k<5;k++){const u=.34+k*.1,p=cv.getPoint(u),r=.29-.18*u;n.at(sph(r*.5,1,1,1,6),PK,p.x+c*r*.72,p.y+(u<.62?.25:.45)*r,p.z+s*r*.72,{ol:false})}n.build();T8.push([n,c,s,i])}
 addEx(R,(dt,t,s)=>{const v=s==='chase'?8:s==='sleep'?1:2.6,k=s==='chase'?.17:.09;T8.forEach(([n,c,z,i])=>{const q=Math.sin(t*v+i*.8)*k;n.g.rotation.z=c*q;n.g.rotation.x=-z*q});const b=Math.sin(t*v*.8)*.025;body.g.scale.set(1-b,1+b,1-b)});
 for(let k=0;k<1;k++){const hh=halo('rgba(200,150,255,.7)',3.4);hh.position.set(-.8,2.4,0);par.add(hh);addEx(R,(dt,t)=>hh.material.opacity=.4+.22*Math.sin(t*2.4))}
 twinkles(R,par,[[.8,3.9,1.2,'#e8d8ff'],[-.6,4.2,-1,'#b8f4ff'],[.4,4.4,.5,'#ffffff']],'○');return B.done(4.7)};
/* 第 11 章：鑰匙工程（60..65） */
const staffOut=(n,p,len,col,tilt=-.08,rx=-.42)=>{const M=HOLD(p,tilt,rx).multiply(TM(0,0,0,0,.7,0)),m=x=>M.clone().multiply(x);n.add(cyl(.05,.05,len,8),col,m(TM(0,-.35,0)));return m};
G[60]=function(root,pivot,R){ // 鎖匠浣熊：大鑰匙＋背上掛鎖＋鑰匙圈皮帶
 const B=biped(root,pivot,R,{c:'#8d93a6',c2:'#f4f0ea',hc:'#9aa0b4',ear:'round',ei:'#ffb8c8',mz:'snout',mc:'#ffffff',ac:'#8d93a6',hand:'#565c70',fc:'#565c70',HA:[.68,.6,.68],er:.15,elev:.1});const {body,head,HC,HA,C,A,par}=B;
 for(const s of[1,-1]){on(head,sph(.27,.22,.8,1.15,14),'#4c5268',HC,HA,[1,.08,s*.46],-.02,{ol:false});on(head,sph(.12,.4,.6,1.5,10),'#ffffff',HC,HA,[.9,.55,s*.42],-.01,{ol:false})}
 ballTail(body,[[-.6,.5,0],[-1.05,.4,.15],[-1.4,.75,.2],[-1.5,1.2,.15]],.27,.22,['#9aa0b4','#565c70'],8);
 // 工匠皮帽
 head.add(cyl(.5,.56,.24,18),'#c8763a',TM(HC[0]-.06,HC[1]+HA[1]+.02,0,0,0,.08));head.at(sph(.5,1,.42,1,16),'#d88a48',HC[0]-.07,HC[1]+HA[1]+.14,0);head.at(sph(.34,1.1,.2,1.1,12),'#a85a28',HC[0]+.42,HC[1]+HA[1]-.08,0);
 on(head,tor(.1,.035,TAU,6,14).rotateY(PI/2),GOLD,[HC[0]-.06,HC[1]+HA[1]+.02,0],[.54,.4,.54],[1,.1,0],.02,{glow:.4,ol:false});
 // 圍裙＋腰間鑰匙圈
 on(body,sph(.46,.25,1,1.05,16),'#d88a48',C,A,[1,-.2,0],.0);on(body,cyl(.1,.1,.03,12).rotateZ(PI/2),'#5a3014',C,A,[1,.0,0],.12,{ol:false});on(body,box(.03,.2,.09),'#5a3014',C,A,[1,-.2,0],.13,{ol:false});
 // 背上大掛鎖
 body.add(box(.34,.78,.86),'#ffb82a',TM(-.92,1.12,0));body.add(tor(.29,.09,PI,7,18).rotateY(PI/2),'#dfe6f2',TM(-.92,1.5,0));body.add(cyl(.14,.14,.4,12).rotateZ(PI/2),'#8a5210',TM(-.94,1.16,0),{ol:false});
 {const a=B.hand(-1),K1='#ffd23f',m=staffOut(a,a.hp,1.7,K1);a.add(cyl(.085,.085,1.6,10),K1,m(TM(0,.38,0)));a.add(tor(.27,.1,TAU,7,20),K1,m(TM(0,1.45,0)));a.add(tor(.12,.05,TAU,6,14),'#ff7a5a',m(TM(0,1.45,.02)),{ol:false});for(const [y,l] of[[-.36,.34],[-.12,.24]])a.add(box(l,.13,.12),K1,m(TM(l/2,y,0)))}
 twinkles(R,par,[[.7,2.9,-1.1,'#fff6b0'],[1.1,2.2,-1.3,'#ffffff']]);return B.done(3.1)};
G[61]=function(root,pivot,R){ // 雪人工頭：三層雪球＋安全帽＋圍巾＋雪鏟
 const B=biped(root,pivot,R,{c:'#ffffff',c2:'#eaf4ff',belly:false,hc:'#ffffff',mz:'none',arms:true,ac:'#ffffff',hand:'#ff7a3a',feet:true,fc:'#dcecff',A:[.98,.86,.94],C:[0,.95,0],HC:[.08,2.18,0],HP:[0,1.68,0],HA:[.66,.6,.64],ar:.2,er:.15,elev:.12,bd:[.8,-.18,.62]});const {body,head,HC,HA,C,A}=B;
 on(head,cone(.13,.62,12).translate(0,.22,0).rotateZ(-PI/2),'#ff8a2a',HC,HA,[1,-.12,0],-.02);for(let i=-2;i<=2;i++)on(head,sph(.045,.6,1,1,8),'#3a4258',HC,HA,[1,-.52+Math.abs(i)*.06,i*.15],.01,{ol:false});
 // 紅白圍巾
 body.add(tor(.52,.17,TAU,8,24).rotateX(PI/2),'#ff4a5a',TM(.03,1.68,0));for(let i=0;i<8;i++){const a=i/8*TAU;body.at(sph(.12,1,1.4,.7,8),'#ffffff',.03+Math.cos(a)*.61,1.68,Math.sin(a)*.61,{ry:-a+PI/2,ol:false})}
 body.add(box(.13,.66,.3),'#ff4a5a',TM(.86,1.28,-.42,.12,0,.16));body.add(box(.14,.1,.32),'#ffffff',TM(.88,1.16,-.43,.12,0,.16),{ol:false});
 for(let i=0;i<3;i++)on(body,sph(.085,.5,1,1,10),'#3a4258',C,A,[1,.3-i*.36,0],.01,{ol:false});
 // 安全帽
 const hx=HC[0]-.04,hy=HC[1]+HA[1]*.58;{const d=new THREE.SphereGeometry(.7,20,8,0,TAU,0,PI*.5);d.scale(1,.82,1);head.add(d,'#ffb82a',TM(hx,hy,0,0,0,.08))}head.add(cyl(.76,.76,.09,22),'#ff9a1a',TM(hx+.05,hy-.02,0,0,0,.08));head.add(tor(.68,.07,PI,6,18),'#fff0b0',TM(hx,hy-.08,0,0,0,.08),{ol:false});on(head,disc(.15,14),'#ffffff',[hx,hy,0],[.7,.58,.7],[1,.42,0],.02,{flat:1});on(head,starGeo(.12,.055,.03).rotateY(PI/2),'#4a90f0',[hx,hy,0],[.7,.58,.7],[1,.42,0],.03,{ol:false});
 // 大雪鏟
 {const a=B.hand(-1),m=staffOut(a,a.hp,1.9,'#a8683a');a.add(box(.7,.66,.1),'#4a90f0',m(TM(0,1.6,0)));a.add(box(.74,.12,.12),'#e8f2ff',m(TM(0,1.95,0)),{ol:false});a.add(sph(.36,1,.42,.6,12),'#ffffff',m(TM(0,2.02,.02)))}
 // 腳邊滾動的雪球
 {const n=Node(B.par,[.35,.34,1.35],.035);n.at(sph(.34,1,1,1,14),'#ffffff',.35,.34,1.35);for(const p of[[.2,.2,.18],[-.2,.1,.24],[.05,-.25,.2]])n.at(sph(.08,1,1,1,6),'#c8e0ff',.35+p[0],.34+p[1],1.35+p[2],{ol:false});n.build();addEx(R,(dt,t,s)=>{n.g.rotation.z-=dt*(s==='chase'?9:s==='sleep'?0:1.2)})}
 return B.done(3.2)};
G[62]=function(root,pivot,R){ // 挖土機隊長：黃色駕駛艙＋履帶＋大怪手臂
 const Y='#ffc22a',B=blob(root,pivot,R,{c:Y,geo:new THREE.SphereGeometry(1,24,16).scale(.86,.78,.84),A:[.86,.78,.84],C:[0,1.55,0],er:.19,spread:.42,elev:.12});const {body,C,A,par}=B;
 on(body,sph(.5,.2,.6,1.2,14),'#ffe9a8',C,A,[1,-.34,0],-.05,{ol:false});openMouth(body,C,A,[1,-.42,0],.15,.04);
 // 履帶
 for(const s of[1,-1]){const L=Node(pivot,[0,.36,s*.66],.04);L.add(new THREE.CylinderGeometry(.34,.34,.42,14).rotateX(PI/2),'#3a4054',TM(.62,.36,s*.66));L.add(new THREE.CylinderGeometry(.34,.34,.42,14).rotateX(PI/2),'#3a4054',TM(-.62,.36,s*.66));L.add(box(1.24,.68,.42),'#3a4054',TM(0,.36,s*.66));
  for(const x of[-.6,0,.6])L.add(new THREE.CylinderGeometry(.18,.18,.5,12).rotateX(PI/2),'#ffd860',TM(x,.36,s*.66),{ol:false});for(let k=0;k<5;k++)for(const y of[.02,.7])L.add(box(.12,.06,.45),'#6a7390',TM(-.56+k*.28,y,s*.66),{ol:false});L.build()}
 body.add(box(1.2,.22,1.1),'#e89a10',TM(0,.78,0));
 // 引擎與排氣管
 body.add(box(.5,.72,1.05),'#f0a818',TM(-.92,1.35,0));for(let k=0;k<3;k++)body.add(box(.06,.07,.7),'#3a4054',TM(-1.18,1.15+k*.18,0),{ol:false});body.add(cyl(.09,.1,.62,10),'#8a94ac',TM(-.92,1.95,.32));
 // 斜紋警示帶
 for(let i=-3;i<=3;i++)on(body,box(.05,.15,.13),i%2?'#3a4054':'#ffffff',C,A,[1,-.72,i*.2],.02,{ol:false});
 // 隊長帽
 body.add(cyl(.5,.44,.24,18),'#ff5a4a',TM(-.02,2.36,0,0,0,.06));body.add(cyl(.56,.52,.12,18),'#ff7a62',TM(-.03,2.52,0,0,0,.06));body.at(sph(.34,1.1,.18,1.1,12),'#3a4054',.4,2.27,0);body.add(starGeo(.16,.075,.05).rotateY(PI/2),GOLD,TM(.51,2.44,0),{glow:.7,ol:false});
 // 怪手臂（朝鏡頭側）
 const a=Node(par,[-.1,1.5,-.92],.04);a.at(sph(.25,1,1,1,12),'#e89a10',-.1,1.5,-.95);a.add(box(.24,1.1,.24),Y,TM(.12,2.0,-1.05,0,0,-.42));a.at(sph(.2,1,1,1,10),'#8a94ac',.35,2.5,-1.05);a.add(box(.2,1.1,.2),Y,TM(.78,2.25,-1.05,0,0,1.05));a.at(sph(.16,1,1,1,10),'#8a94ac',1.24,1.98,-1.05);
 {const b=new THREE.CylinderGeometry(.4,.4,.7,16,1,false,0,PI);a.add(b.rotateX(PI/2),'#ff7a4a',TM(1.3,1.7,-1.05,0,0,-.5));for(const z of[-.24,0,.24])a.add(cone(.08,.24,8),'#ffffff',TM(1.6,1.45,-1.05+z,0,0,-2.3))}a.build();a.s=-1;
 addEx(R,(dt,t,s)=>a.g.rotation.z=(s==='chase'?.24*Math.sin(t*9):s==='sleep'?-.12:.1*Math.sin(t*2.4))+.05);
 const h=Node(par,[0,1.4,.9],.04);h.at(sph(.2,1,1,1.3,12),'#e89a10',.1,1.4,.86);h.at(sph(.26,1,1,1,12),'#ffffff',.22,1.3,1.1);h.build();
 const lt=halo('rgba(255,120,80,.85)',.9);lt.position.set(-.55,2.45,.3);par.add(lt);body.at(sph(.13,1,1.1,1,10),'#ff5a3a',-.58,2.34,.3,{glow:1});addEx(R,(dt,t,s)=>lt.material.opacity=s==='sleep'?.1:.35+.35*Math.sin(t*(s==='chase'?14:4)));return B.done(3.1)};
G[63]=function(root,pivot,R){ // 大熊玩偶：補丁＋縫線＋發條鑰匙＋蝴蝶結
 const B=biped(root,pivot,R,{c:'#c98a58',c2:'#ffe4bc',hc:'#d29462',mz:'snout',mc:'#ffe4bc',nose:'#5a3420',ac:'#c98a58',hand:'#ffe4bc',fc:'#c98a58',C:[0,1.02,0],A:[.98,.9,.92],HC:[.12,2.28,0],HP:[0,1.72,0],HA:[.8,.68,.78],ar:.3,er:.16,elev:.1,spread:.4});const {body,head,HC,HA,C,A,par}=B;
 for(const s of[1,-1]){head.at(sph(.3,.8,1,1,14),'#d29462',HC[0]-.12,HC[1]+HA[1]*.82,s*.6);head.at(sph(.18,.6,1,1,12),'#ffb0c0',HC[0]+.09,HC[1]+HA[1]*.82,s*.6,{ol:false});
  const f=B.feet.find(x=>x.ph===(s>0?0:PI));f.at(sph(.2,.3,1,1,12),'#ffb0c0',.46,.2,s*.38,{ol:false})}
 // 補丁與縫線
 const patch=(n,P,Q,d,col,r)=>{on(n,box(.05,r,r),col,P,Q,d,.0);for(let k=0;k<4;k++){const a=k*PI/2,e=onEll(P,Q,d,.03),F=faceTo(e.p,e.n);n.add(box(.03,.035,.12),'#ffffff',F.clone().multiply(TM(.02,Math.cos(a)*r*.5,Math.sin(a)*r*.5,a,0,0)),{ol:false})}};
 patch(head,HC,HA,[.62,.62,-.5],'#ff7a9a',.32);patch(body,C,A,[.72,.05,-.66],'#5ac0e8',.36);patch(body,C,A,[.62,-.42,.66],'#ffd23f',.32);
 for(let i=0;i<5;i++)on(body,box(.03,.035,.15),'#a0623a',C,A,[1,.42-i*.22,0],.1,{ol:false});
 // 大蝴蝶結
 for(const s of[1,-1])body.at(sph(.34,.45,.75,1.1,14),'#ff5a7a',.78,1.66,s*.36,{rx:s*.35});body.at(sph(.15,.8,1,1,10),'#ffd23f',.94,1.66,0);
 // 背後發條
 const w=Node(par,[-1.25,1.2,0],.04);w.add(cyl(.07,.07,.55,8).rotateZ(PI/2),'#dfe6f2',TM(-1.15,1.2,0));for(const s of[1,-1])w.add(tor(.3,.1,TAU,7,18).rotateY(PI/2),GOLD,TM(-1.45,1.2+s*.34,0));w.build();w.g.position.set(-1.25,1.2,0);addEx(R,(dt,t,s)=>w.g.rotation.x+=dt*(s==='chase'?10:s==='sleep'?.4:2));
 // 派對小帽
 head.add(cone(.3,.62,14),'#5ac0e8',TM(HC[0]-.1,HC[1]+HA[1]-.07,0,0,0,.1));head.at(sph(.13,1,1,1,10),'#ffffff',HC[0]-.16,HC[1]+HA[1]+.56,0);for(let i=0;i<9;i++){const q=i/9*TAU;head.at(sph(.085,1,.8,1,8),'#ffd23f',HC[0]-.1+Math.cos(q)*.29,HC[1]+HA[1]-.04,Math.sin(q)*.29,{ol:false})}
 // 棒棒糖
 {const a=B.hand(-1),m=staffOut(a,a.hp,1.3,'#ffffff');a.add(cyl(.38,.38,.14,20).rotateX(PI/2),'#ff6a9a',m(TM(0,1.28,0)));a.add(tor(.24,.05,TAU*.85,6,18),'#ffffff',m(TM(0,1.28,-.07)),{ol:false});a.add(tor(.09,.045,TAU*.8,6,12),'#ffffff',m(TM(0,1.28,-.07)),{ol:false})}
 return B.done(3.7)};
G[64]=function(root,pivot,R){ // 礦工穿山甲：背甲鱗片＋長鼻＋十字鎬
 const S1='#c8843c',S2='#e0a050',S3='#a86a2c',B=biped(root,pivot,R,{c:'#f0cc98',c2:'#fff0d4',hc:'#f0cc98',mz:'none',ac:S1,hand:'#f0cc98',fc:'#e0b27a',A:[.82,.78,.76],C:[.05,.92,0],HC:[.2,1.92,0],HA:[.6,.52,.56],elev:.22,spread:.46,er:.145,bd:[.7,-.12,.72]});const {body,head,HC,HA,C,A,par}=B;
 // 長鼻子
 head.at(sph(.3,1.25,.72,.95,14),'#ffdcae',HC[0]+.58,HC[1]-.18,0);head.at(sph(.2,1.1,.8,.95,12),'#ffdcae',HC[0]+.86,HC[1]-.24,0);head.at(sph(.1,.8,.8,1.1,10),'#6a3a24',HC[0]+1.06,HC[1]-.19,0,{ol:false});head.add(arc(.13,.024).rotateZ(PI).rotateY(PI/2),MOUTH,TM(HC[0]+.92,HC[1]-.4,0,0,0,-.5),{ol:false});
 // 背甲：交疊大鱗片
 const BC=[-.22,1.08,0],BA=[.92,.96,.9];body.at(sph(1,BA[0],BA[1],BA[2],18),S3,BC[0],BC[1],BC[2]);
 for(let r=0;r<5;r++)for(let k=0;k<5;k++){const th=PI+(k-2+(r%2?.5:0))*.5,y=.82-r*.36,q=Math.sqrt(Math.max(.05,1-y*y));if(Math.cos(th)>-.3)continue;const e=onEll(BC,BA,[Math.cos(th)*q,y,Math.sin(th)*q],-.02);body.add(sph(.27,.32,1.05,.95,10),(r+k)%2?S1:S2,faceTo(e.p,e.n).multiply(TM(0,0,0,0,0,.35)),{olw:.02})}
 // 尾巴
 ballTail(body,[[-.8,.55,0],[-1.35,.35,.05],[-1.85,.4,.05],[-2.2,.7,0]],.4,.12,[S1,S2],8);
 // 頭頂鱗片＋礦工帽燈
 for(let k=0;k<3;k++)head.at(sph(.24,.6,1,1,10),k%2?S1:S2,HC[0]-.42-k*.03,HC[1]+.18-k*.24,(k%2?.2:-.2),{rz:.4});
 const hx=HC[0]-.06,hy=HC[1]+HA[1]*.62;{const d=new THREE.SphereGeometry(.6,18,8,0,TAU,0,PI*.5);d.scale(1,.8,1);head.add(d,'#ff6a3a',TM(hx,hy,0,0,0,.1))}head.add(cyl(.68,.68,.08,20),'#e04e22',TM(hx+.04,hy,0,0,0,.1));
 head.add(cyl(.18,.2,.2,14).rotateZ(PI/2),'#8a94ac',TM(hx+.56,hy+.26,0,0,0,.1));head.add(sph(.16,.6,1,1,12),'#fff6b0',TM(hx+.68,hy+.27,0),{glow:1,ol:false});const hl=halo('rgba(255,240,150,.8)',1.5);hl.position.set(hx+.75-B.HP[0],hy+.27-B.HP[1],0);head.g.add(hl);addEx(R,(dt,t)=>hl.material.opacity=.5+.25*Math.sin(t*3.2));
 // 十字鎬
 {const a=B.hand(-1),m=staffOut(a,a.hp,1.75,'#8a5226');a.add(tor(1.0,.1,PI*.52,7,16).rotateZ(PI*.24),'#c8d2e4',m(TM(0,.52,0)));a.add(box(.24,.26,.24),'#6a7690',m(TM(0,1.5,0)))}
 // 金塊
 [[.9,.14,1.0,.2],[1.15,.12,.7,.15]].forEach(p=>body.at(new THREE.IcosahedronGeometry(p[3],0),'#ffd23f',p[0],p[1],p[2],{glow:.4}));twinkles(R,par,[[1.1,.55,1,'#fff6b0'],[-.6,2.6,.6,'#fff6b0']]);return B.done(3)};
G[65]=function(root,pivot,R){ // 魔王 鼴鼠大王：圓胖、粉紅大鼻、大爪、礦工燈＋皇冠、披風
 const M='#7c5648',M2='#94695a',B=blob(root,pivot,R,{c:M,A:[1.22,1.24,1.18],C:[0,1.36,0],er:.17,spread:.34,elev:.36,bl:'#ff8aa8',bd:[.82,.12,.62]});const {body,C,A,par}=B;
 // 肚皮
 on(body,sph(.8,.22,.82,1.02,20),'#f2cfa8',C,A,[1,-.5,0],-.12,{ol:false});
 // 吻部＋粉紅大鼻＋門牙＋鬍鬚
 on(body,sph(.42,.75,.72,1.2,16),'#f8dcb8',C,A,[1,-.02,0],-.12);on(body,sph(.27,.95,.85,1.15,16),'#ff7fa6',C,A,[1,.12,0],.2);on(body,sph(.07,.5,.7,1.4,8),'#ffd0e0',C,A,[1,.2,-.06],.42,{ol:false});
 for(const s of[1,-1])on(body,box(.08,.2,.125),WH,C,A,[1,-.25,s*.065],.17,{ol:false});on(body,sph(.26,.35,.6,1.15,14),'#8a2b3b',C,A,[1,-.23,0],.1,{ol:false});
 for(const s of[1,-1])for(let k=0;k<2;k++){const e=onEll(C,A,[.9,.02-k*.1,s*.42],.05);body.add(cyl(.016,.01,.55,5).rotateX(PI/2),'#4a2f28',TM(e.p[0]+.02,e.p[1]-k*.03,e.p[2]+s*.18,s*(.12+k*.16)*(1),0,0),{ol:false})}
 // 小耳朵
 for(const s of[1,-1]){body.at(sph(.2,.7,1,1,12),M2,-.1,2.28,s*.78);body.at(sph(.11,.5,1,1,10),'#ff9db8',.03,2.28,s*.8,{ol:false})}
 // 披風（紅）＋毛邊
 capeAt(B,'#d8344a',1.75);for(let i=0;i<9;i++){const a=PI*.5+(i/8)*PI;body.at(sph(.2,1,.9,1,10),'#fff4e4',Math.cos(a)*1.0-.12,2.02+.05*Math.cos(a),Math.sin(a)*1.02)}
 // 皇冠＋礦工燈
 crown(body,TM(-.12,2.62,0,0,0,.08),.5,'#ff4a7a');body.add(tor(.66,.075,TAU,6,26).rotateX(PI/2),'#3a4054',TM(-.05,2.42,0,0,0,.12));body.add(cyl(.22,.25,.24,16).rotateZ(PI/2),'#8a94ac',TM(.62,2.5,0,0,0,.3));body.add(sph(.2,.6,1,1,14),'#fff6b0',TM(.76,2.54,0),{glow:1,ol:false});
 const hl=halo('rgba(255,240,150,.85)',2);hl.position.set(.85,2.54,0);body.g.add(hl);hl.position.y-=C[1]-A[1];addEx(R,(dt,t,s)=>hl.material.opacity=s==='sleep'?.15:.5+.3*Math.sin(t*(s==='chase'?10:3)));
 // 大爪子
 const arm=[];for(const s of[1,-1]){const a=Node(par,[0,1.6,s*1.05],.045);a.at(sph(.3,1,1.35,1,14),M,.15,1.36,s*1.22,{rx:-s*.4});a.at(sph(.42,.75,1,1.1,16),'#ff7fa6',.52,1.04,s*1.38);
  for(let k=0;k<3;k++){const z=(k-1)*.27;a.add(cone(.14,.42,10),'#fff0c8',TM(.72,.86,s*1.38+z,z*-.7,0,-2.2))}a.s=s;a.hp=[.5,1,s*1.38];a.build();arm.push(a)}
 // 腳
 for(const s of[1,-1]){const L=Node(pivot,[0,.24,s*.5],.04);L.at(sph(.34,1.35,.6,1,14),'#ff7fa6',.3,.19,s*.52);for(let k=-1;k<=1;k++)L.at(sph(.1,1,.8,.9,8),'#fff6e0',.74,.14,s*.52+k*.18,{ol:false});L.mode='step';L.bx=0;L.by=.24;L.ph=s>0?0:PI;L.build();R.legs.push(L)}
 // 腳邊土堆
 const d=Node(root,[0,0,0],.03);for(let i=0;i<8;i++){const a=PI*.55+i/7*PI*.9;d.at(sph(.26+.07*(i%3),1.15,.62,1,10),i%2?'#a06a3a':'#b87c46',Math.cos(a)*1.25,.12,Math.sin(a)*1.3)}d.build();
 addEx(R,(dt,t,s)=>{const f=s==='chase',k=Math.sin(t*(f?12:s==='sleep'?1.5:2.6));body.g.scale.set(1+k*.018,1-k*.022,1+k*.018);arm.forEach(a=>{a.g.rotation.z=(f?.42:.12)*Math.sin(t*(f?13:2.6)+(a.s>0?0:PI))+(f?.25:0)})});
 twinkles(R,par,[[.4,3.6,.8],[-.6,3.7,-.7],[.2,4,0]]);return B.done(3.8)};
/* R34 第 12 章「動物總動員」（66..71） */
// 斜握的長柄：n 手、p 手掌、len 長、col 色、tilt 往前倒、rx 往外倒（負值＝朝鏡頭那側外倒，不擋臉），low 握點以下長度
const pole12=(n,p,len,col,tilt,rx,low=.4,r=.05)=>{const M=TM(p[0],p[1],p[2],rx,0,tilt),m=x=>M.clone().multiply(x);n.add(cyl(r,r,len,8).translate(0,-low,0),col,m(TM()));return[m,len-low]};
const feet12=(pivot,R,z,y,mk)=>{for(const s of[1,-1]){const L=Node(pivot,[0,y,s*z],.035);mk(L,s*z);L.mode='step';L.bx=0;L.by=y;L.ph=s>0?0:PI;L.build();R.legs.push(L)}};
/* 66 母雞園長：白胖母雞、大紅雞冠、粉紅圍裙口袋裡探頭的小雞、帶隊小黃旗 */
G[66]=function(root,pivot,R){const W='#fffaf0',B=blob(root,pivot,R,{c:W,A:[1,1.1,.98],C:[0,1.42,0],er:.17,spread:.36,elev:.3,bd:[.82,.1,.62]});const {body,C,A}=B;
 for(const p of[[.34,2.52,.2],[.06,2.68,.27],[-.26,2.6,.23],[-.5,2.42,.17]])body.at(sph(p[2],1,1.15,.62,12),'#ff4238',p[0],p[1],0);
 {const e=onEll(C,A,[1,.16,0],-.06),F=faceTo(e.p,e.n);body.add(cone(.2,.46,14).rotateZ(-PI/2).scale(1,.72,1),'#ffb02a',F);for(const s of[1,-1])body.at(sph(.12,.8,1.45,.8,10),'#ff4238',e.p[0]+.1,e.p[1]-.24,s*.09)}
 for(const s of[1,-1])body.at(sph(.62,1,.72,.5,14),W,-.62,1.55,s*.36,{rz:-.5});[[0,.62,0],[.26,.5,.3],[-.26,.5,.3]].forEach((q,i)=>body.at(sph(.2,.8,q[1]*4.4,.7,12),i?'#ffd9a0':'#ff9a4a',-1.05-(i?0:.1),1.98,q[0],{rz:.75}));
 on(body,sph(.74,.24,.72,1,18),'#ff8ab4',C,A,[1,-.52,0],-.1);on(body,sph(.46,.3,.5,1,16),'#ffc4d8',C,A,[1,-.72,0],.02,{ol:false});
 {const q=[1.13,.98,0];body.at(sph(.25,1,1,1,14),'#ffe04a',q[0],q[1],q[2]);body.add(cone(.06,.13,8).rotateZ(-PI/2),'#ff8a2a',TM(q[0]+.27,q[1]+.01,0),{ol:false});for(const s of[1,-1])body.at(sph(.04,1,1.2,1,8),INK,q[0]+.21,q[1]+.09,s*.11,{ol:false});body.add(cone(.05,.16,6),'#ffb02a',TM(q[0],q[1]+.3,0),{ol:false});on(body,sph(.42,.34,.36,1,16),'#ff6a9c',C,A,[1,-.74,0],.1)}
 for(const s of[1,-1]){const a=Node(B.par,[0,1.75,s*.85],.04);a.at(sph(.4,.85,1.25,.42,14),W,.05,1.42,s*1.12,{rx:-s*.35});a.at(sph(.26,1,.9,.5,12),'#ffe9cc',.12,1.08,s*1.24,{rx:-s*.35});a.s=s;a.hp=[.24,1.1,s*1.3];
  if(s<0){const [m,y]=pole12(a,a.hp,1.9,'#a8703e',-.12,-.3,.35);a.at(sph(.15,1,1,1,10),W,a.hp[0],a.hp[1],a.hp[2]);const f=new THREE.Shape();f.moveTo(0,.36);f.lineTo(.82,0);f.lineTo(0,-.36);f.closePath();a.add(new THREE.ExtrudeGeometry(f,{depth:.07,bevelEnabled:false}).translate(0,0,-.035),'#ffd23f',m(TM(.03,y-.38,0,0,.5,0)));a.add(starGeo(.15,.07,.12),'#ff6a4a',m(TM(.24,y-.38,-.12,0,.5,0)),{ol:false});a.add(sph(.1,1,1,1,10),'#ff6a4a',m(TM(0,y+.05,0)))}
  a.build();R.arms.push(a)}
 feet12(pivot,R,.38,.24,(L,z)=>{L.add(cyl(.08,.08,.34,8),'#ff9a2a',TM(0,.1,z));for(const d of[-.36,0,.36])L.at(sph(.13,1.9,.6,.75,10),'#ff9a2a',.22,.09,z+d*.34,{ry:-d})});return B.done(3.2)};
/* 67 牛仔蠻牛：倒三角壯身體、寬大牛角、牛仔帽、鼻環、會轉的套索 */
G[67]=function(root,pivot,R){const F='#a8653a',B=biped(root,pivot,R,{c:F,c2:'#f6d4a4',hc:F,ac:F,hand:'#5a3420',fc:'#4a2a1a',mz:'none',C:[0,1.08,0],A:[.86,.86,1.0],HP:[.1,1.7,0],HC:[.24,2.16,0],HA:[.62,.56,.64],ar:.32,er:.15,spread:.44,elev:.2,bd:[.72,-.02,.76]});const {body,head,HC,HA,C,A}=B;
 for(const s of[1,-1])body.at(sph(.44,1,.86,.9,10),F,.02,1.6,s*.72);
 head.at(sph(.42,.86,.72,1.12,14),'#ffe2c0',HC[0]+.46,HC[1]-.26,0);for(const s of[1,-1])head.at(sph(.08,.7,1,1,8),'#7a4030',HC[0]+.81,HC[1]-.2,s*.19,{ol:false});head.add(tor(.13,.04,TAU,7,18).rotateY(PI/2),GOLD,TM(HC[0]+.86,HC[1]-.31,0,0,0,.2));on(head,arc(.17,.028).rotateZ(PI).rotateY(PI/2),MOUTH,[HC[0]+.46,HC[1]-.26,0],[.362,.303,.47],[1,-.62,0],.01,{flat:1});
 for(const s of[1,-1]){head.add(tube([[HC[0]-.02,HC[1]+.24,s*.5],[HC[0],HC[1]+.3,s*.92],[HC[0]+.08,HC[1]+.55,s*1.18],[HC[0]+.16,HC[1]+.86,s*1.16]],.13,12,9),'#fff2d4');head.at(sph(.13,1,1.5,1,8),'#ffb84a',HC[0]+.17,HC[1]+.92,s*1.15);head.at(sph(.2,.55,.6,1.25,9),F,HC[0]-.06,HC[1]+.02,s*.8,{rx:s*.35});}
 {const h=HC[1]+HA[1]*.8,X=HC[0]-.08;head.at(sph(.92,1,.11,.86,22),'#d8a050',X,h,0,{rz:.1});for(const s of[1,-1])head.at(sph(.5,1.3,.12,.32,10),'#d8a050',X,h+.1,s*.72,{rx:-s*.55,rz:.1});head.add(cyl(.5,.42,.42,18),'#d8a050',TM(X,h+.02,0,0,0,.1));for(const s of[1,-1])head.at(sph(.26,1.35,.62,.9,9),'#d8a050',X-.04,h+.44,s*.17,{rz:.1});head.add(cyl(.52,.5,.14,18),'#e8483a',TM(X+.01,h+.05,0,0,0,.1),{ol:false});head.add(starGeo(.16,.075,.07).rotateY(PI/2),GOLD,TM(X+.51,h+.16,0,0,0,.1),{glow:.5,ol:false})}
 body.add(tor(.5,.15,TAU,8,24).rotateX(PI/2),'#e8483a',TM(.12,1.72,0,0,0,-.12));on(body,cone(.34,.46,4).scale(.35,1,1).rotateX(PI),'#e8483a',C,A,[1,.55,0],.1);
 body.add(tor(1,.09,TAU,6,26).rotateX(PI/2).scale(.84,1,.98),'#5a3420',TM(0,.82,0),{ol:false});on(body,sph(.19,.5,1,1.25,10),GOLD,C,A,[1,-.3,0],.06,{ol:false});ballTail(body,[[-.8,.9,0],[-1.2,.8,.1],[-1.4,1.15,.15]],.08,.07,[F],7);body.at(sph(.17,1,1.4,1,8),'#5a3420',-1.42,1.28,.15);
 {const a=B.hand(-1),h=a.hp;a.add(tube([[h[0],h[1],h[2]],[h[0]+.12,h[1]+.5,h[2]-.45],[h[0]+.1,h[1]+1,h[2]-.75]],.045,10,6),'#ffe2a0');const P=[h[0]+.1,h[1]+1,h[2]-.75],q=new THREE.Group();q.position.set(P[0],P[1]-(C[1]+A[1]*.42),P[2]+A[2]*.9);a.g.add(q);const l=Node(q);l.add(tor(.48,.05,TAU,7,30).rotateX(PI/2),'#ffe2a0',TM(.0,.04,0));l.at(sph(.09,1,1,1,8),'#e8483a',.48,.04,0);l.build();addEx(R,(dt,t,s)=>{l.g.rotation.y+=dt*(s==='chase'?13:s==='sleep'?.8:4.5);q.rotation.x=-.25+Math.sin(t*3)*.12})}return B.done(3.4)};
/* 68 變色龍偵探：大捲尾巴、頭冠、彩色斑、格子偵探帽、大放大鏡；身上的斑點會變色 */
G[68]=function(root,pivot,R){const F='#58c85e',B=biped(root,pivot,R,{c:'#c8955a',c2:'#f4dcb0',hc:F,ac:'#c8955a',hand:F,fc:'#3fa850',mz:'none',belly:false,C:[0,.92,0],A:[.7,.74,.66],HP:[0,1.46,0],HC:[.12,1.98,0],HA:[.74,.56,.62],er:.2,spread:.62,elev:.26,blush:true,bd:[.8,-.2,.6]});const {body,head,HC,HA,C,A}=B;
 for(const s of[1,-1])on(head,sph(.3,.62,1,1,12),'#8ae474',HC,HA,[1,.26,s*.62],-.1);
 head.add(sph(.62,1,.95,.16,12),'#36a84c',TM(HC[0]-.42,HC[1]+.34,0,0,0,.55));head.at(sph(.36,1.15,.62,1,12),'#8ae474',HC[0]+.58,HC[1]-.22,0);for(const s of[1,-1])head.at(sph(.035,1,1,1,6),'#2a6a34',HC[0]+.98,HC[1]-.1,s*.1,{ol:false});{const m=[HC[0]+.58,HC[1]-.22,0];on(head,arc(.2,.032).rotateZ(PI).rotateY(PI/2),MOUTH,m,[.42,.225,.36],[1,-.2,0],.01,{flat:1})}
 // 偵探帽：圓頂＋前後帽簷＋格紋帶＋頂上小球
 {const X=HC[0]-.02,Y=HC[1]+.4;head.at(sph(.54,1.02,.72,1,14),'#e8b45a',X,Y,0,{rz:.06});head.at(sph(.36,1,.14,1.15,10),'#b8763a',X+.56,Y-.02,0,{rz:-.12});head.at(sph(.36,1,.14,1.15,10),'#b8763a',X-.56,Y-.04,0,{rz:.3});for(let i=0;i<4;i++){const a=i/4*PI;head.add(tor(1,.035,PI,5,18).scale(.56,.4,.55),'#b8463a',TM(X,Y,0,0,a+.4,0),{ol:false})}head.at(sph(.12,1,1,1,8),'#b8463a',X-.02,Y+.42,0)}
 // 風衣：立領、腰帶、鈕扣
 body.add(cyl(.44,.54,.3,18),'#a8743c',TM(.02,1.36,0,0,0,-.08));body.add(tor(1,.075,TAU,6,24).rotateX(PI/2).scale(.7,1,.66),'#8a5a2c',TM(0,.8,0),{ol:false});for(const s of[1,-1])on(body,sph(.3,.16,1.1,.55,9),'#e0b078',C,A,[1,.42,s*.36],-.01,{ol:false});on(body,sph(.12,.4,1,1,8),GOLD,C,A,[1,-.17,0],.04,{ol:false});for(const y of[.32,.06])for(const s of[1,-1])on(body,sph(.055,.5,1,1,8),'#7a4a20',C,A,[1,y,s*.22],.04,{ol:false});
 // 捲尾巴（面朝鏡頭側看得到的大漩渦）
 {const T=[];for(let i=0;i<34;i++){const u=i/33,a=-PI*.55-u*TAU*1.6,r=.78*(1-u)+.1;T.push([-1.25+Math.cos(a)*r,1.2+Math.sin(a)*r,0])}const tl=Node(B.par,[-.5,.7,0],.04),cols=['#58c85e','#58c85e','#ffd23f','#58c85e','#58c85e','#ff7ab0','#58c85e','#58c85e','#5ab8ff'];ballTail(tl,[[-.45,.6,0],[-.85,.42,0],...T.slice(3)],.26,.12,cols,23);tl.build();addEx(R,(dt,t,s)=>{tl.g.rotation.y=.35+Math.sin(t*(s==='chase'?7:2))*.14})}
 const dots=['#ffd23f','#ff7ab0','#5ab8ff'].map((c,i)=>{const n=Node(head.g,[0,0,0],.0);for(const s of[1,-1])on(n,sph(.1,.3,1,1,8),c,[HC[0],HC[1]-1.46,HC[2]],HA,[[-.1,.05,s],[.38,-.28,s*.95],[-.5,-.2,s*.9]][i],.01,{ol:false});n.build();return n});addEx(R,(dt,t)=>dots.forEach((n,i)=>n.g.visible=Math.sin(t*1.7+i*2.1)>-.55));
 {const a=B.hand(-1),[m,y]=pole12(a,a.hp,.95,'#8a5226',-.25,-.5,.2,.06);const c=TM(0,y+.36,0,0,.35,0);a.add(tor(.38,.075,TAU,8,26).rotateY(PI/2),GOLD,m(c));a.add(sph(.36,.12,1,1,14),'#c8f2ff',m(c),{ol:false});a.add(sph(.1,.4,1.5,.6,8),WH,m(TM(.05,y+.5,-.1,0,.35,.0)),{ol:false})}return B.done(3.1)};
/* 69 蜂蜜大熊：巧克力色大塊頭、頭上頂著蜂窩、六角蜂巢圍兜、蜂蜜棒、繞圈的小蜜蜂 */
G[69]=function(root,pivot,R){const F='#8a5230',B=biped(root,pivot,R,{c:F,c2:'#ffcf5a',hc:F,ac:F,hand:'#ffd89a',fc:'#6e3e22',ear:'round',ei:'#ffc27a',mz:'open',mr:.13,C:[0,1.18,0],A:[1.12,1.02,1.1],HP:[0,1.95,0],HC:[.16,2.44,0],HA:[.76,.64,.76],ar:.36,er:.16,spread:.44,elev:.14,belly:false,bd:[.76,-.16,.7]});const {body,head,HC,HA,C,A}=B;
 on(head,sph(.36,.6,.7,1.15,12),'#ffe0ac',HC,HA,[1,-.3,0],-.05);{const m=onEll(HC,HA,[1,-.3,0],-.05).p,MA=[.24,.25,.41];on(head,sph(.12,.7,.75,1.25,9),INK,m,MA,[1,.62,0],.02,{ol:false});openMouth(head,m,MA,[1,-.45,0],.12,.02)}
 // 蜂窩帽：一圈圈往上疊，前面有小洞，蜂蜜往下滴
 {const X=HC[0]-.08,Y=HC[1]+.52;[[.66,.0,.2],[.62,.24,.2],[.48,.46,.18],[.3,.64,.15]].forEach((q,i)=>head.at(sph(q[0],1,q[2]/q[0]*1.05,1,16),i%2?'#ffc23a':'#ffb01f',X,Y+q[1],0));head.at(sph(.09,1,1,1,8),'#ffd86a',X,Y+.82,0);head.at(sph(.15,.4,1,1,9),'#5a2f14',X+.6,Y+.23,0,{ol:false});for(const [a,l] of[[.7,.3],[-.75,.4],[1.5,.24],[-1.6,.3]])head.at(sph(.09,1,l/.09,1,8),'#ffa010',X+Math.cos(a)*.62,Y-.1-l*.3,Math.sin(a)*.66,{ol:false})}
 // 六角蜂巢圍兜
 on(body,sph(.8,.5,.9,.95,16),'#d87a10',C,A,[1,-.1,0],-.29);for(const [dy,dz,c] of[[0,0,'#fff2ae'],[0,.4,'#ffb41e'],[0,-.4,'#ffb41e'],[.35,.2,'#ffd65a'],[.35,-.2,'#ffc83a'],[-.35,.2,'#ffc83a'],[-.35,-.2,'#ffd65a']]){const y=C[1]-.1+dy,z=dz,x=A[0]*Math.sqrt(1-(y-C[1])**2/A[1]**2-z*z/A[2]**2);const e=onEll(C,A,[x/A[0],(y-C[1])/A[1],z/A[2]],dy||dz?.17:.2);body.add(new THREE.CylinderGeometry(.2,.2,.14,6).rotateZ(PI/2),c,faceTo(e.p,e.n),{ol:false})}
 body.add(tor(.72,.13,TAU,8,26).rotateX(PI/2),'#5fbe4a',TM(.04,2.0,0,0,0,-.06));body.at(sph(.17,1.1,.8,1.4,8),'#7ad85c',.78,1.92,-.36);
 {const a=B.hand(-1),[m,y]=pole12(a,a.hp,1.7,'#c88a4a',-.1,-.5,.45,.075);for(let i=0;i<5;i++){const r=[.2,.3,.34,.3,.2][i];a.add(sph(r,1,.3,1,12),i%2?'#d89a54':'#ffb41e',m(TM(0,y-.12+i*.15,0)))}a.add(sph(.1,1,2,1,8),'#ffb41e',m(TM(.3,y-.12,0)),{ol:false})}
 const bees=[0,1,2].map(k=>{const n=Node(B.par,[0,0,0],.025);n.at(sph(.17,1.3,1,1,9),'#ffd62e',0,0,0);for(const x of[-.09,.07])n.add(tor(.155,.035,TAU,5,14).rotateY(PI/2),INK,TM(x,0,0),{ol:false});for(const s of[1,-1]){n.at(sph(.13,.8,.2,1.3,8),'#eaf8ff',-.02,.18,s*.14,{rx:-s*.5});n.at(sph(.035,1,1,1,6),INK,.19,.05,s*.07,{ol:false})}n.build();return n});
 addEx(R,(dt,t,s)=>bees.forEach((n,k)=>{const a=t*(s==='chase'?3.4:s==='sleep'?.5:1.3)+k*TAU/3;n.g.position.set(Math.cos(a)*1.4,3.75+Math.sin(t*3+k*2)*.16,Math.sin(a)*1.4);n.g.rotation.y=-a-PI/2;n.g.rotation.x=Math.sin(t*9+k)*.15}));return B.done(3.9)};
/* 70 企鵝司令：矮胖企鵝、超高紅色軍樂帽＋金色羽飾、金肩章、紅披風、指揮棒 */
G[70]=function(root,pivot,R){const F='#2f4684',B=blob(root,pivot,R,{c:F,A:[.94,1.12,.92],C:[0,1.3,0],er:.17,spread:.34,elev:.42,bd:[.78,.2,.62]});const {body,C,A}=B;
 on(body,sph(.8,.3,1.02,.88,20),WH,C,A,[1,-.42,0],-.17,{ol:false});for(const s of[1,-1])on(body,sph(.36,.3,1,.95,16),WH,C,A,[1,.36,s*.36],-.075,{ol:false});
 {const e=onEll(C,A,[1,.24,0],-.04),Q=faceTo(e.p,e.n);body.add(sph(.2,1.35,.5,1,14),'#ffa82a',Q.clone().multiply(TM(.1,.03,0)));body.add(sph(.16,1.1,.4,.9,12),'#f08a1a',Q.clone().multiply(TM(.07,-.08,0)),{ol:false})}
 // 高帽
 {const X=-.06,Y=2.28;body.add(cyl(.57,.52,.24,20),'#22305c',TM(X,Y-.12,0,0,0,.08));body.add(cyl(.5,.6,.84,20),'#ff4a4a',TM(X-.01,Y+.1,0,0,0,.08));body.add(cyl(.62,.62,.14,20),GOLD,TM(X-.07,Y+.86,0,0,0,.08));body.at(sph(.4,1.2,.12,1.15,14),'#22305c',X+.44,Y-.06,0,{rz:-.2});body.add(starGeo(.25,.12,.09).rotateY(PI/2),GOLD,TM(X+.52,Y+.48,0,0,0,.02),{glow:.5});for(const s of[1,-1])body.add(tube([[X+.35,Y+.8,s*.45],[X+.56,Y+.5,s*.3],[X+.52,Y+.24,0]],.03,10,5),GOLD2,TM(),{ol:false});const f=Node(body.g,[X-.05,Y+.95-.18,0],.035);for(const [y,r,x] of[[.1,.15,0],[.3,.21,-.02],[.52,.22,-.08],[.72,.16,-.18]])f.at(sph(r,1,1.15,1,12),y>.5?'#ffffff':'#ffe27a',X-.05+x,Y+.77+y+.1,0);f.build();addEx(R,(dt,t,s)=>f.g.rotation.z=Math.sin(t*(s==='chase'?12:3))*.13)}
 // 肩章、綬帶、勳章
 for(const s of[1,-1]){body.at(sph(.34,1,.34,.8,14),GOLD,0,1.92,s*.78,{rx:s*.55});for(let k=0;k<5;k++)body.at(sph(.06,1,1.8,1,8),GOLD2,-.24+k*.13,1.78,s*1.0,{ol:false})}
 for(const y of[-.12,-.42])on(body,sph(.09,.5,1,1,10),GOLD,C,A,[1,y,0],.14,{ol:false});for(const s of[1,-1])on(body,sph(.17,.45,.75,1.1,12),'#ff4a4a',C,A,[1,.03,s*.17],.1);on(body,sph(.09,.7,1,1,10),GOLD,C,A,[1,.03,0],.15,{ol:false});
 {const q=[1,-.3,.42];on(body,box(.05,.22,.16),'#ff4a4a',C,A,[1,-.2,.42],.17,{ol:false});on(body,sph(.13,.4,1,1,14),GOLD,C,A,q,.19);on(body,starGeo(.08,.04,.04).rotateY(PI/2),WH,C,A,q,.26,{ol:false})}
 {const c=Node(B.par,[-.3,2.0,0],.04);c.add(sph(1,.14,.95,.86,18),'#c8324a',TM(-.98,1.18,0,0,0,-.2));c.build();addEx(R,(dt,t,s)=>c.g.rotation.z=-(s==='chase'?.3+Math.sin(t*14)*.1:.03+Math.sin(t*2)*.04))}
 for(const s of[1,-1]){const a=Node(B.par,[0,1.78,s*.82],.04);a.at(sph(.34,.62,1.6,.36,14),F,.06,1.36,s*1.08,{rx:-s*.38});a.s=s;a.hp=[.16,.98,s*1.24];if(s<0){a.at(sph(.17,1,1,1,10),WH,a.hp[0],a.hp[1],a.hp[2]);const [m,y]=pole12(a,a.hp,1.75,WH,-.15,-.42,.55,.055);a.add(sph(.2,1,1,1,14),GOLD,m(TM(0,y+.08,0)),{glow:.2});a.add(sph(.1,1,1,1,10),'#ff4a4a',m(TM(0,-.5,0)))}a.build();R.arms.push(a)}
 body.at(sph(.3,1,.4,.8,10),F,-.95,.5,0,{rz:-.5});feet12(pivot,R,.36,.18,(L,z)=>L.at(sph(.3,1.35,.45,1,14),'#ffa82a',.2,.13,z));
 addEx(R,(dt,t,s)=>{body.g.rotation.x=Math.sin(t*(s==='chase'?11:2.4))*(s==='sleep'?.02:.07)});return B.done(3.9)};
/* 71 犀牛魔王：低頭衝刺的四足重甲犀牛——金色大角、鋼鐵肩甲、紫披風、皇冠；鼻子噴氣、前腳刨地、角會發光 */
G[71]=function(root,pivot,R){const F='#8b93ac',F2='#747c98',ST='#5a4a8a',B=biped(root,pivot,R,{c:F,hc:F,belly:false,arms:false,feet:false,mz:'none',C:[-.5,1.38,0],A:[1.3,1.0,1.06],HP:[.45,1.55,0],HC:[1.0,1.56,0],HA:[.72,.66,.74],er:.19,spread:.62,elev:.36,bd:[.66,-.02,.8]});const {par,body,head,HC,HA,C,A}=B;
 // 頭：寬嘴、鼻孔、下巴、耳朵
 head.at(sph(.52,1,.78,1.12,16),'#b4bbd0',HC[0]+.56,HC[1]-.28,0);for(const s of[1,-1]){head.at(sph(.085,.7,1,1,8),'#4a4668',HC[0]+1.02,HC[1]-.24,s*.24,{ol:false});head.add(cone(.17,.44,10).scale(.7,1,1),F,TM(HC[0]-.32,HC[1]+.66,s*.56,s*.5,0,.15));head.add(cone(.09,.28,8).scale(.6,1,1),'#ffb0c0',TM(HC[0]-.24,HC[1]+.65,s*.56,s*.5,0,.15),{ol:false});head.add(cone(.075,.2,8),WH,TM(HC[0]+.86,HC[1]-.44,s*.34),{ol:false})}
 on(head,arc(.24,.03,PI*.8).rotateZ(PI+PI*.1).rotateY(PI/2),MOUTH,[HC[0]+.56,HC[1]-.28,0],[.52,.41,.58],[1,-.42,0],.01,{flat:1});
 // 大角（金色、往前上翹）＋小角；角根鋼環
 const horn=(p,r,h,z,c1,c2)=>{const M=TM(p[0],p[1],0,0,0,z);const m=x=>M.clone().multiply(x);const n=r>.2?9:5;for(let i=0;i<n;i++){const u=i/(n-1);head.add(sph(r*(1-u*.7),1,1.15,1,9),i%2?c2:c1,m(TM(u*u*h*-.28+0,u*h,0)))}head.add(cone(r*.31,h*.26,10),c2,m(TM(-h*.28,h,0,0,0,.45)))};
 horn([HC[0]+.84,HC[1]+.06],.29,1.25,-.86,'#ffc62e','#ffe070');head.add(tor(.29,.07,TAU,7,20).rotateX(PI/2),ST,TM(HC[0]+.88,HC[1]+.1,0,0,0,-.86),{ol:false});horn([HC[0]+.42,HC[1]+.46],.16,.42,-.3,'#ffc62e','#ffe070');
 crown(head,TM(HC[0]-.16,HC[1]+.76,0,0,0,.02),.36,'#ff3b6b');
 // 鋼甲：背甲三片＋鉚釘、金邊
  {const g=new THREE.SphereGeometry(1,26,9,0,TAU,0,PI*.36);g.scale(A[0]*1.05,A[1]*1.07,A[2]*1.06);body.add(g,'#7a3ac0',TM(C[0]-.06,C[1],0));body.add(tor(1,.075,TAU,6,34).rotateX(PI/2).scale(A[0]*.96,1,A[2]*.97),GOLD,TM(C[0]-.06,C[1]+A[1]*.46,0),{ol:false})}
 for(const s of[1,-1]){body.at(sph(.62,1.05,.95,.5,14),'#c6cde0',.12,1.62,s*.84,{rx:-s*.25});body.at(sph(.4,1.05,.95,.5,12),ST,.14,1.64,s*1.06,{rx:-s*.25,ol:false});body.add(starGeo(.24,.11,.08),GOLD,TM(.15,1.66,s*1.25,-s*.25,0,0),{glow:.4,ol:false});body.add(cone(.16,.44,10),GOLD,TM(.0,2.24,s*.84,s*.45,0,0));body.at(sph(.56,1.05,.9,.5,12),F2,-1.1,1.3,s*.74);for(const q of[[-.42,1.3],[-.42,.98],[-.12,1.0]])body.at(sph(.07,1,1,.6,8),'#c6cde0',q[0],q[1],s*1.04,{ol:false})}
 // 披風（從背後垂下、會飄）
 {const c=Node(par,[-1.35,2.0,0],.045);c.add(sph(1,.17,.92,.98,16),'#7a3ac0',TM(-1.92,1.32,0,0,0,-.5));c.add(sph(1,.17,.88,.9,14),'#ff5a8a',TM(-1.86,1.3,0,0,0,-.5),{ol:false});for(let i=0;i<7;i++){const z=-.75+i*.25;c.at(sph(.13,1,1,1,8),GOLD,-2.32+Math.abs(z)*.18,.56+Math.abs(z)*.3,z)}c.build();addEx(R,(dt,t,s)=>c.g.rotation.z=(s==='chase'?-.35:-.02)+Math.sin(t*(s==='chase'?13:2.2))*(s==='chase'?.12:.05))}
 // 四條粗腿＋金護腕；睡覺外的待機會用前腳刨地
 const legs=[];for(const [x,s,p] of[[.3,1,0],[.3,-1,PI],[-1.12,1,PI],[-1.12,-1,0]]){const L=Node(pivot,[x,.75,s*.56],.04);L.at(sph(.36,1,1.45,1,10),F,x,.62,s*.56);L.add(cyl(.34,.38,.24,16),x>0?GOLD:ST,TM(x,.24,s*.56));L.at(sph(.38,1.12,.56,1.05,10),F2,x+.04,.17,s*.56);for(const d of[-.2,0,.2])L.at(sph(.1,.8,1,1,8),'#fff2d4',x+.42-Math.abs(d)*.3,.13,s*.56+d,{ol:false});L.ph=p;L.amp=.55;L.build();legs.push(L);R.legs.push(L)}
 ballTail(body,[[-1.7,1.0,.35],[-2.0,.8,.45],[-2.1,.55,.5]],.08,.06,[F2],5);
 // 噴氣＋角光
 const puff=[1,-1].map(s=>{const h=halo('rgba(255,255,255,.95)',.6);h.position.set(HC[0]+1.1-.45,HC[1]-.24-1.55,s*.24);head.g.add(h);return h}),hg=halo('rgba(255,214,90,.8)',1.5);hg.position.set(HC[0]+1.75-.45,HC[1]+.95-1.55,0);head.g.add(hg);
 addEx(R,(dt,t,s)=>{const w=s==='chase'?2.4:s==='sleep'?.4:.9,u=(t*w)%1;puff.forEach((h,i)=>{const q=i?-1:1;h.position.set(HC[0]+.65+u*.7,HC[1]-1.79+u*.12,q*(.24+u*.3));h.scale.setScalar(.25+u*.75);h.material.opacity=(1-u)*.8});hg.material.opacity=.35+.3*Math.sin(t*4);
  body.g.rotation.z=s==='chase'?-.07+Math.sin(t*14)*.025:Math.sin(t*2)*.012});return B.done(3.4)};
/* 第 13 章 時空魔法塔（bi 72–77） */
/* 往外斜的手杖（追人時手臂會往內轉，不能擋到臉） */
const pole13=(a,len,col,top,tilt=-.2,rx=-.6)=>{const M=HOLD(a.hp,tilt,rx),m=x=>M.clone().multiply(x);a.add(cyl(.05,.05,len,8),col,m(TM(0,-.35,0)));if(top)top(m,len-.35);return m};
/* 72 時空站長：深藍制服、站長大盤帽、背後會轉的大傳送環、圓形信號牌 */
G[72]=function(root,pivot,R){const SK='#c8b4ff',NV='#2f3f9a',CY='#5ae8ff',OR='#ff9a3a';
 const B=biped(root,pivot,R,{c:NV,belly:false,hc:SK,ear:'small',ec:SK,ei:'#ff9ad8',mz:'open',mr:.13,ac:NV,hand:WH,fc:'#22285a',A:[.8,.74,.74],HA:[.66,.58,.64],HC:[.1,1.98,0],elev:-.02});const {body,head,HC,HA,C,A,par}=B;
 for(const s of[1,-1]){on(body,box(.05,.6,.15),OR,C,A,[1,.3,s*.26],.0,{ol:false},TM(0,0,0,-s*.42,0,0));body.at(sph(.25,1,.45,1,12),GOLD,0,C[1]+A[1]*.66,s*A[2]*.8)}
 for(let i=0;i<3;i++)on(body,sph(.075,.5,1,1,8),GOLD,C,A,[1,.12-i*.32,0],.03,{ol:false});body.add(tor(1,.05,TAU,6,26).rotateX(PI/2).scale(A[0]*.98,1,A[2]*.98),GOLD,TM(C[0],C[1]-.26,0),{ol:false});
 /* 大盤帽 */
 const H=m=>TM(HC[0]-.06,HC[1]+HA[1]*.7,0,0,0,.1).multiply(m);head.add(cyl(.56,.54,.24,22),NV,H(TM(0,.06,0)));head.add(cyl(.575,.565,.1,22),OR,H(TM(0,.02,0)),{ol:false});head.add(sph(.78,1,.27,1,22),'#4258c8',H(TM(-.02,.27,0)));head.add(sph(.4,.85,.12,1.15,14),'#1c2350',H(TM(.5,-.05,0,0,0,-.2)));
 head.add(starGeo(.2,.09,.06).rotateY(PI/2),GOLD,H(TM(.6,.14,0)),{glow:.7});
 /* 背後傳送環 */
 const w=Node(par,[-.8,1.5,0],.045);w.add(tor(1.12,.13,TAU,8,34).rotateY(PI/2),CY,TM(-.8,1.5,0),{glow:.8});w.add(tor(.9,.06,TAU,6,30).rotateY(PI/2),'#eafeff',TM(-.8,1.5,0),{ol:false,glow:1});
 for(let i=0;i<8;i++){const a=i/8*TAU;w.at(sph(.13,1,1,1,8),i%2?OR:GOLD,-.8,1.5+Math.cos(a)*1.12,Math.sin(a)*1.12)}
 w.build();const v=Node(par,[-.82,1.5,0],.02);v.add(disc(.9,28),'#4a2aa8',TM(-.82,1.5,0),{flat:1});v.add(flip(disc(.9,28)),'#4a2aa8',TM(-.83,1.5,0),{flat:1});for(let k=0;k<3;k++){const P=[];for(let i=0;i<8;i++){const a=k/3*TAU+i*.42,r=.12+i*.1;P.push([0,Math.cos(a)*r,Math.sin(a)*r])}v.add(tube(P,.045,16,5),k?'#8af2ff':'#ffb86a',TM(-.82,1.5,0),{ol:false,glow:1})}v.build();
 addEx(R,(dt,t,s)=>{const q=s==='chase'?5:s==='sleep'?.4:1.5;w.g.rotation.x+=dt*q*.5;v.g.rotation.x-=dt*q});
 /* 信號牌 */
 {const a=B.hand(-1),m=pole13(a,1.15,'#ffffff',null);a.add(cyl(.33,.33,.08,22).rotateZ(PI/2),'#3ad07a',m(TM(.04,1.0,0)));a.add(tor(.33,.05,TAU,6,24).rotateY(PI/2),WH,m(TM(0,1.0,0)),{ol:false});a.add(starGeo(.19,.09,.12).rotateY(PI/2),'#fff6b0',m(TM(0,1.0,0)),{ol:false,glow:.7})}
 return B.done(3.1)};
/* 73 時鐘兔爵士：薄荷綠發條布偶兔騎士，耳朵就是時針和分針、肚子是鐘面、背上發條鑰匙、齒輪盾 */
G[73]=function(root,pivot,R){const MT='#4fc8b4',BR='#ffbe3a',CP='#e0803a',DKT='#1f5a5a';
 const B=biped(root,pivot,R,{c:MT,belly:false,hc:MT,mz:'none',ac:'#e8f0f4',hand:BR,fc:CP,A:[.86,.84,.8],C:[0,.98,0],HP:[0,1.6,0],HC:[.12,2.14,0],HA:[.66,.56,.64],ar:.23,elev:.1,spread:.44});const {body,head,HC,HA,C,A,par}=B;
 on(head,sph(.27,.6,.62,1.1,14),'#e8fff8',HC,HA,[1,-.4,0],-.08,{ol:false});on(head,sph(.075,.8,.8,1.2,8),'#ff7a9a',HC,HA,[1,-.24,0],.06,{ol:false});for(const s of[1,-1])on(head,box(.05,.13,.1),WH,HC,HA,[1,-.66,s*.085],.03,{flat:1});
 /* 指針耳朵（一長一短、尖端是箭頭） */
 const ear=[1,-1].map(s=>{const L=s<0?1.25:.8,x=HC[0]-.1,y=HC[1]+HA[1]*.78,z=s*.3,n=Node(head.g,[0,0,0],.045);n.g.position.set(x-B.HP[0],y-B.HP[1],z);n.add(sph(.15,.8,1,1,10),BR,TM());n.add(box(.13,L,.2).translate(0,L/2,0),DKT,TM());n.add(sph(.26,.32,1,1,14),BR,TM(0,L*.62,0));n.add(sph(.14,.36,1,1,10),MT,TM(.02,L*.62,0),{ol:false});n.add(cone(.24,.46,4).scale(.5,1,1),DKT,TM(0,L-.03,0));n.build();n.s=s;return n});
 addEx(R,(dt,t,q)=>ear.forEach(n=>{const k=Math.round(t*(q==='chase'?7:q==='sleep'?.7:2)*(n.s<0?1:.5))%5;const g=n.s*.12+(n.s<0?-1:1)*k*.09;n.g.rotation.x+=(g-n.g.rotation.x)*Math.min(1,dt*18)}));
 /* 肚子鐘面 */
 const e=onEll(C,A,[1,-.02,0],.0),F=faceTo(e.p,e.n),P=m=>F.clone().multiply(m);body.add(cyl(.56,.6,.16,26).rotateZ(-PI/2),BR,P(TM(-.12,0,0)));body.add(disc(.48,26),'#fffbea',P(TM(.07,0,0)),{flat:1});for(let i=0;i<12;i++){const a=i/12*TAU;body.add(box(.03,i%3?.05:.1,i%3?.03:.05),i%3?'#8a6a4a':CP,P(TM(.08,Math.cos(a)*.4,Math.sin(a)*.4,a,0,0)),{flat:1})}
 const hd=(L,W,c,sp,dx)=>{const n=Node(par,[0,0,0],.02);const o=P(TM(dx,0,0));const p=V3().setFromMatrixPosition(o);n.g.position.copy(p);n.add(box(.03,L,W).translate(0,L/2,0),c,TM(),{flat:1});n.build();addEx(R,(dt,t,q)=>n.g.rotation.x=t*(q==='chase'?9:q==='sleep'?.6:1.8)*sp);return n};hd(.36,.055,DKT,1,.1);hd(.24,.075,'#ff5a5a',.3,.12);body.add(sph(.06,.7,1,1,8),CP,P(TM(.13,0,0)),{ol:false});
 /* 騎士肩甲 */
 for(const s of[1,-1]){body.at(sph(.34,1,.72,1,14),'#e8f0f4',0,C[1]+A[1]*.62,s*.76);body.at(sph(.09,1,1,1,8),BR,.05,C[1]+A[1]*.93,s*.8,{ol:false})}
 /* 背上發條鑰匙 */
 const k=Node(par,[-1.0,1.15,0],.04);k.add(cyl(.08,.08,.5,8).rotateZ(PI/2),CP,TM(-.8,1.15,0));for(const s of[1,-1])k.add(tor(.24,.09,TAU,6,16).rotateY(PI/2),BR,TM(-1.26,1.15,s*.27));k.build();addEx(R,(dt,t,q)=>k.g.rotation.x+=dt*(q==='chase'?8:q==='sleep'?.5:2));
 /* 齒輪盾＋時針長槍 */
 {const a=B.hand(1),p=a.hp;a.add(cyl(.42,.42,.12,18).rotateZ(PI/2),CP,TM(p[0]+.2,p[1]+.1,p[2]+.06));for(let i=0;i<8;i++){const q=i/8*TAU;a.add(box(.12,.16,.17),CP,TM(p[0]+.2,p[1]+.1+Math.cos(q)*.47,p[2]+.06+Math.sin(q)*.47,q,0,0))}a.add(cyl(.22,.22,.15,16).rotateZ(PI/2),BR,TM(p[0]+.26,p[1]+.1,p[2]+.06),{ol:false})}
 {const a=B.hand(-1);pole13(a,1.7,DKT,(m,y)=>{a.add(tor(.17,.06,TAU,6,16).rotateY(PI/2),BR,m(TM(0,y,0)));a.add(cone(.2,.55,4).scale(.5,1,1),BR,m(TM(0,y+.1,0)))},-.12)}
 return B.done(3.7)};
/* 74 變身巨人：青綠大個子、超大拳頭、小頭、橘色吊帶褲、胸口大星星，身體會一下變大一下變小 */
G[74]=function(root,pivot,R){const SK='#58c8d8',OR='#ff8a3a',PU='#7a4ad0';
 const B=biped(root,pivot,R,{c:SK,belly:false,hc:SK,mz:'open',mr:.15,ear:'small',ec:SK,ei:'#ffb0c0',ac:SK,hand:SK,fc:PU,A:[1.1,1.02,1.12],C:[0,1.28,0],HP:[0,2.1,0],HC:[.2,2.42,0],HA:[.56,.48,.56],ar:.38,er:.14,elev:.12,spread:.44});const {body,head,HC,HA,C,A,arms}=B;
 const pt=new THREE.SphereGeometry(1,24,8,0,TAU,PI*.54,PI*.46);pt.scale(A[0]*1.03,A[1]*1.03,A[2]*1.03);body.add(pt,OR,TM(C[0],C[1],0));body.add(tor(1,.08,TAU,6,28).rotateX(PI/2).scale(A[0]*1.02,1,A[2]*1.02),PU,TM(C[0],C[1]-.13,0),{ol:false});
 for(const s of[1,-1])for(let i=0;i<5;i++)on(body,sph(.17,.35,1,.9,8),OR,C,A,[1-i*.2,-.05+i*.27,s*.48],-.01,{ol:false});
 on(body,cyl(.42,.42,.08,24).rotateZ(PI/2),'#fff4d0',C,A,[1,.2,0],.0);on(body,starGeo(.34,.16,.08).rotateY(PI/2),GOLD,C,A,[1,.2,0],.05,{glow:.5});
 /* 頭：小角、衝天髮、星星頭帶 */
 head.add(tor(1,.055,TAU,6,24).rotateX(PI/2).scale(HA[0]*.98,1,HA[2]*.98),PU,TM(HC[0],HC[1]+.24,0,0,0,.12),{ol:false});for(let i=0;i<3;i++)head.add(cone(.15-.02*i,.5-.06*i,8),PU,TM(HC[0]+.12-i*.2,HC[1]+HA[1]*.88-i*.05,0,0,0,-.15+i*.42));for(const s of[1,-1])head.add(cone(.1,.26,8),'#fff4d0',TM(HC[0]+.02,HC[1]+HA[1]*.82,s*.34,s*.6,0,0));
 /* 大拳頭 */
 arms.forEach(a=>{const p=a.hp;a.at(sph(.46,1,.95,.95,16),SK,p[0]+.12,p[1]-.12,p[2]+a.s*.12);for(let i=0;i<3;i++)a.at(sph(.17,1,1,1,10),'#7adce8',p[0]+.45,p[1]-.02-i*.02,p[2]+a.s*.12+(i-1)*.23);a.add(tor(.36,.08,TAU,6,18).rotateX(PI/2),PU,TM(p[0]+.05,p[1]+.24,p[2]+a.s*.06));a.add(sph(.08,1,1,1,8),GOLD,TM(p[0]+.42,p[1]+.24,p[2]+a.s*.06),{ol:false})});
 addEx(R,(dt,t,s)=>{const w=Math.sin(t*(s==='chase'?5:1.6)),k=s==='sleep'?1:1+.07*Math.max(-.5,Math.min(1,w*1.8));body.g.scale.set(k,1+(k-1)*.4,k);arms.forEach(a=>a.g.scale.setScalar(1+(k-1)*1.7))});twinkles(R,B.par,[[1.1,3,.6,'#fff2a0','#ff9a3a'],[-.6,3.2,-.5,'#fff2a0','#ff9a3a'],[.2,3.4,.8,'#ffffff','#ff9a3a']],'★');return B.done(3.4)};
/* 75 鏡子魔術師：左右兩半不同色（像照鏡子）、彎彎高帽、繞著轉的鏡子、鏡面魔杖，飄在空中 */
G[75]=function(root,pivot,R){const PK='#ff5ab8',VI='#5a3aa8',SV='#e4ecff';
 const B=biped(root,pivot,R,{c:VI,belly:false,hc:SV,mz:'cat',nose:PK,float:.35,blush:true,ac:VI,hand:WH,A:[.62,.62,.58],C:[0,1.0,0],HA:[.68,.6,.66],HC:[.1,1.98,0],elev:.04,er:.16,spread:.42});const {body,head,HC,HA,C,A,par}=B;
 /* 對半配色 */
 const hf=(a,k,s)=>{const g=new THREE.SphereGeometry(1,14,14,s<0?0:PI,PI);g.scale(a[0]*k,a[1]*k,a[2]*k);return g};body.add(hf(A,1.012,1),PK,TM(C[0],C[1],0),{ol:false});body.at(cone(.8,1.05,20),VI,0,.14,0);{const g=new THREE.ConeGeometry(.82,1.07,14,1,true,PI/2,PI);body.add(g,PK,TM(0,.665,0),{ol:false})}for(let i=0;i<14;i++){const a=(i+.5)/14*TAU;body.at(sph(.19,1,.8,1,8),Math.sin(a)<-.01?PK:VI,Math.cos(a)*.7,.2,Math.sin(a)*.7)}
 for(let i=0;i<3;i++)body.at(sph(.075,.6,1,1,8),GOLD,.66-.02*i+(i>1?.02:0),1.22-i*.26,0,{ol:false});
 /* 領結 */
 for(const s of[1,-1])body.at(sph(.2,.55,.8,1.2,10),s>0?VI:PK,.52,1.42,s*.2);body.at(sph(.1,1,1,1,8),GOLD,.6,1.42,0);
 /* 臉頰鑽石 */
 on(head,new THREE.OctahedronGeometry(.13).scale(.25,1.35,.8),PK,HC,HA,[.8,-.1,.76],0,{flat:1});on(head,new THREE.OctahedronGeometry(.13).scale(.25,1.35,.8),'#5ab8ff',HC,HA,[.8,-.1,-.76],0,{flat:1});
 /* 彎彎高帽 */
 const M0=TM(HC[0]-.08,HC[1]+HA[1]*.72,0,0,0,.1),H=m=>M0.clone().multiply(m);head.add(cyl(.82,.82,.09,26),VI,H(TM()));[[.0,.04,.46,0],[-.02,.4,.48,.12],[-.1,.76,.52,.24]].forEach((q,i)=>head.add(cyl(q[2]+.04,q[2],.4,20),i%2?PK:VI,H(TM(q[0],q[1],0,0,0,q[3]))));head.add(cyl(.5,.49,.13,20),GOLD,H(TM(0,.13,0)),{ol:false});head.add(new THREE.OctahedronGeometry(.17).scale(.6,1.3,1),'#aef4ff',H(TM(.5,.2,0)),{glow:.7});
 /* 繞轉的鏡子 */
 const o=Node(par,[0,1.15,0],.035);for(let i=0;i<4;i++){const a=i/4*TAU+.4,m=TM(0,1.15+(i%2?.16:-.12),0,0,-a,0).multiply(TM(1.38,0,0));o.add(sph(.3,.18,1.3,1,16),i%2?GOLD:SV,m);for(const s of[1,-1])o.add(sph(.24,.1,1.3,1,14),'#a8e8ff',m.clone().multiply(TM(s*.04,0,0)),{ol:false,glow:.5});for(const s of[1,-1])o.add(box(.02,.3,.05),WH,m.clone().multiply(TM(s*.068,.05,.05,.5,0,0)),{flat:1})}o.build();addEx(R,(dt,t,s)=>{o.g.rotation.y+=dt*(s==='chase'?4:s==='sleep'?.3:.9)});
 {const a=B.hand(-1);pole13(a,1.0,'#2a2040',(m,y)=>{a.add(sph(.25,.3,1.2,1,16),GOLD,m(TM(0,y+.26,0)));a.add(sph(.19,.36,1.2,1,14),'#c8f4ff',m(TM(0,y+.26,0)),{ol:false,glow:.7})},-.35)}
 twinkles(R,par,[[.9,2.7,.7,'#ffffff','#ff7ad0'],[-.7,2.9,.5,'#ffffff','#7ab8ff'],[.4,3.3,-.7,'#ffffff','#ff7ad0']]);return B.done(3.75)};
/* 76 煙火狐狸：祭典外套＋頭巾、背上三支火箭、尾巴像煙火爆開、手拿仙女棒 */
G[76]=function(root,pivot,R){const OR='#ff8a3a',CR='#fff2dc',BL='#2a52d8',RD='#ff3f6a',FC=['#ffd23f','#ff5a9a','#5ae0ff','#8af07a','#ff9a3a','#c88aff'];
 const B=biped(root,pivot,R,{c:BL,belly:false,hc:OR,ear:'fox',ec:OR,ei:CR,mz:'cat',nose:INK,ac:BL,hand:OR,fc:OR,HA:[.66,.56,.64],A:[.74,.72,.7],ar:.24,elev:.08});const {body,head,HC,HA,C,A,par}=B;
 on(head,sph(.3,.42,.6,1.5,14),CR,HC,HA,[1,-.42,0],-.1,{ol:false});
 /* 祭典外套 */
 on(body,sph(.34,.24,1.3,.8,14),CR,C,A,[1,.05,0],-.04,{ol:false});for(const s of[1,-1])on(body,box(.06,.95,.13),RD,C,A,[1,.05,s*.4],.0,{ol:false},TM(0,0,0,-s*.12,0,0));body.add(tor(1,.08,TAU,6,26).rotateX(PI/2).scale(A[0]*1.0,1,A[2]*1.0),GOLD,TM(C[0],C[1]-.2,0),{ol:false});for(let i=0;i<9;i++){const a=.75+i/8*(TAU-1.5);on(body,starGeo(.1,.05,.03).rotateY(PI/2),WH,C,A,[Math.cos(a),-.68,Math.sin(a)],.01,{ol:false})}
 /* 扭轉頭巾 */
 for(let i=0;i<16;i++){const a=i/16*TAU;head.at(sph(.12,1,.85,1.15,8),i%2?RD:WH,HC[0]-.02+Math.cos(a)*HA[0]*.93,HC[1]+.29+Math.cos(a)*-.06,Math.sin(a)*HA[2]*.93,{ry:-a,ol:i%2===0||true})}
 /* 三支火箭 */
 [[-.5,RD],[0,GOLD],[.5,'#5ae0ff']].forEach(([z,c],i)=>{const m=TM(-.72,1.35+(i===1?.22:0),z,z*.55,0,.22),q=x=>m.clone().multiply(x);body.add(cyl(.17,.17,.8,12),c,q(TM(0,-.4,0)));body.add(cyl(.178,.178,.13,12),WH,q(TM(0,.08,0)),{ol:false});body.add(cone(.23,.38,12),i===1?RD:GOLD,q(TM(0,.39,0)));body.at(sph(.13,1,1,1,8),'#ffb03a',-.62+(-.1),.92+(i===1?.22:0),z*.92,{glow:1,ol:false})});
 /* 煙火尾巴 */
 const tl=Node(root,[-.55,.5,0],.04);ballTail(tl,[[-.6,.5,0],[-1.1,.5,.05],[-1.55,.85,.05]],.2,.32,[OR,'#ffa04a'],5);const TC=[-1.7,1.25,.05];tl.at(sph(.3,1,1,1,12),'#ffe14a',TC[0],TC[1],TC[2],{glow:1});for(let i=0;i<20;i++){const y=1-2*(i+.5)/20,r=Math.sqrt(1-y*y),a=i*2.4,d=[Math.cos(a)*r,y,Math.sin(a)*r];if(d[0]>.75)continue;const c=FC[i%6],l=i%2?.98:.72;coneAt(tl,[TC[0]+d[0]*l,TC[1]+d[1]*l,TC[2]+d[2]*l],[-d[0],-d[1],-d[2]],.13,l-.1,c,{seg:7});if(i%2)tl.add(starGeo(.17,.08,.07),i%4===1?'#fff6b0':WH,TM(TC[0]+d[0]*1.1,TC[1]+d[1]*1.1,TC[2]+d[2]*1.1,0,i,0),{glow:1})}tl.build();R.tail=tl.g;
 const hh=halo('rgba(255,190,90,.7)',2.2);hh.position.set(TC[0]+.55,TC[1]-.5,TC[2]);tl.g.add(hh);
 /* 仙女棒 */
 let sp;{const a=B.hand(-1),m=pole13(a,1.0,'#f4e0b8',null,-.4);const tip=V3().setFromMatrixPosition(m(TM(0,.78,0)));sp=Node(a.g,[0,0,0],.02);sp.g.position.set(tip.x,tip.y-(C[1]+A[1]*.42),tip.z+A[2]*.9);for(let i=0;i<14;i++){const y=1-2*(i+.5)/14,r=Math.sqrt(1-y*y),q=i*2.4;coneAt(sp,[Math.cos(q)*r*.2,y*.2,Math.sin(q)*r*.2],[Math.cos(q)*r,y,Math.sin(q)*r],.05,.36,i%2?'#ffe14a':'#ffffff',{seg:5,glow:1,ol:false})}sp.at(sph(.15,1,1,1,10),'#fff6c0',0,0,0,{glow:1,ol:false});sp.build()}
 addEx(R,(dt,t,s)=>{const k=s==='sleep'?.6:.9+.28*Math.sin(t*17);sp.g.scale.setScalar(k);sp.g.rotation.set(t*3,t*4,0);hh.material.opacity=.45+.3*Math.sin(t*6)});twinkles(R,par,[[-1.2,2.5,.5,'#ffe14a','#ff5a9a'],[-.4,2.9,-.6,'#8af0ff','#5a6af0'],[.7,2.9,.6,'#ffb0e0','#ff5a9a']]);return B.done(3.15)};
/* 77 蛋蛋魔王（最終魔王）：巨大裂紋蛋殼、裂縫裡露出眼睛、超大金皇冠（獨立節點 R.crown，方便偷走）、紫披風、權杖 */
G[77]=function(root,pivot,R){const IV='#fff2d8',PU='#7a2ac8',PU2='#4a1488',GD='#ffc22a',HI='#fff0a0',MG='#ff4ab8';
 const C=[0,1.72,0],A=[1.22,1.42,1.18],bp=[0,.3,0];
 /* 蛋形點：f＝0 頂端…π 底部、th＝0 正面 */
 const P=(f,th,k=1)=>{const r=Math.sin(f)*(1-.13*Math.cos(f))*k;return[C[0]+A[0]*r*Math.cos(th),C[1]+A[1]*k*Math.cos(f),C[2]+A[2]*r*Math.sin(th)]};
 const NR=(f,th)=>{const a=P(f,th),b=P(f+.01,th),c=P(f,th+.01);const n=V3(c[0]-a[0],c[1]-a[1],c[2]-a[2]).cross(V3(b[0]-a[0],b[1]-a[1],b[2]-a[2])).normalize();if(n.x*(a[0]-C[0])+n.y*(a[1]-C[1])+n.z*(a[2]-C[2])<0)n.negate();return[n.x,n.y,n.z]};
 const put=(n,geo,col,f,th,push=0,o={},m)=>{const p=P(f,th),q=NR(f,th),F=faceTo([p[0]+q[0]*push,p[1]+q[1]*push,p[2]+q[2]*push],q);n.add(geo,col,m?F.multiply(m):F,o)};
 const NC=44,F0=1.3,zig=i=>{const k=((i%4)+4)%4;return k===0?-1:k===2?1:0},gap=th=>{const d=Math.abs(Math.atan2(Math.sin(th),Math.cos(th)));return .012+.31*Math.pow(Math.max(0,Math.cos(Math.min(PI/2,d*1.02))),.55)};
 const edge=(i,up)=>{const th=i/NC*TAU,g=gap(th);return F0+(up?-1:1)*g+zig(i)*(.045+.13*g)};
 const part=up=>{const M=7,ps=[],id=[];for(let j=0;j<=M;j++)for(let i=0;i<=NC;i++){const e=edge(i%NC,up),f=up?.001+(e-.001)*j/M:e+(PI-.001-e)*j/M;ps.push(...P(f,i/NC*TAU))}for(let j=0;j<M;j++)for(let i=0;i<NC;i++){const a=j*(NC+1)+i,b=a+1,c=a+NC+1,d=c+1;id.push(a,b,c,b,d,c)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));g.setIndex(id);g.computeVertexNormals();return g};
 const body=Node(root,bp,.05);
 /* 殼裡的紫色核心 */
 {const g=new THREE.SphereGeometry(1,22,14),p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),k=(1-.13*y)*.93;p.setXYZ(i,p.getX(i)*A[0]*k,y*A[1]*.93,p.getZ(i)*A[2]*k)}g.computeVertexNormals();body.add(g,PU,TM(C[0],C[1],0),{ol:false})}
 body.add(part(false),IV,TM());
 const lid=Node(body.g,[0,0,0],.05);lid.g.position.set(-bp[0],-bp[1],0);lid.add(part(true),IV,TM());
 /* 大斑點＋細裂紋 */
 [[1.95,1.15,.24],[2.35,.35,.2],[2.25,-.75,.25],[1.95,-1.5,.2],[2.2,2.3,.27],[1.8,-2.4,.24],[2.45,-2,.2],[1.9,3.1,.2]].forEach(([f,th,r],i)=>put(body,sph(r,.12,1.1,1,16),i%2?'#ffb0e4':'#c9a0ff',f,th,-.005,{ol:false}));[[.62,.95,.17],[.66,-1.15,.19],[.6,2.6,.2],[.7,-2.5,.17]].forEach(([f,th,r],i)=>put(lid,sph(r,.12,1,1,14),i%2?'#c9a0ff':'#ffb0e4',f,th,-.005,{ol:false}));
 const crk=(n,L)=>{for(let i=0;i<L.length-1;i++){const [a,b]=L[i],[c,d]=L[i+1],p=P(a,b,1.004),q=P(c,d,1.004),v=V3(q[0]-p[0],q[1]-p[1],q[2]-p[2]),l=v.length(),nn=NR((a+c)/2,(b+d)/2);const X=V3(nn[0],nn[1],nn[2]),Y=v.normalize(),Z=X.clone().cross(Y).normalize();X.copy(Y).cross(Z);const m=new THREE.Matrix4().makeBasis(X,Y,Z).setPosition((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);n.add(box(.035,l+.03,.05*(1-i*.16)),'#5a2a78',m,{flat:1})}};
 crk(body,[[1.72,.62],[1.86,.74],[1.98,.62],[2.12,.76],[2.22,.68]]);crk(body,[[1.98,.62],[2.04,.46]]);crk(body,[[1.7,-.55],[1.85,-.42],[1.95,-.54],[2.05,-.4]]);crk(body,[[1.38,1.9],[1.6,2.02],[1.72,1.86],[1.9,2]]);crk(body,[[1.38,-1.9],[1.58,-2.0],[1.75,-1.84]]);crk(lid,[[1.0,.9],[.86,.78],[.74,.9]]);crk(lid,[[1.05,-.95],[.9,-.82],[.8,-.94],[.7,-.86]]);
 for(const s of[1,-1])put(body,sph(.17,.12,.62,1.15,12),'#ff8ac0',1.9,s*.62,.012,{flat:1});
 /* 得意的笑＋小虎牙 */
 {const p=P(1.98,0),q=NR(1.98,0),F=faceTo([p[0]+q[0]*.03,p[1]+q[1]*.03,p[2]],q),m=x=>F.clone().multiply(x);body.add(halfDisc(.27,20).scale(1,.8,1),'#6a1a4a',m(TM(0,.08,0)),{flat:1});body.add(tor(.27,.03,PI,6,18).rotateZ(PI).rotateY(PI/2).scale(1,.8,1),'#3a1030',m(TM(0,.08,0)),{flat:1});body.add(box(.03,.035,.6),'#3a1030',m(TM(0,.08,0)),{flat:1});for(const s of[1,-1])body.add(cone(.06,.13,6).rotateZ(PI),WH,m(TM(.03,.02,s*.14)),{flat:1})}
 lid.build();
 /* 超大皇冠：自己一個節點 */
 const TY=C[1]+A[1]-.2,cr=Node(lid.g,[0,0,0],.055),r=.72;cr.g.position.set(-.04,TY,0);cr.g.rotation.z=.06;
 cr.add(cyl(r*.95,r*1.03,.36,28),GD,TM(0,-.06,0));for(const y of[-.06,.3])cr.add(tor(r*(y>0?1.03:.96),.065,TAU,8,32).rotateX(PI/2),HI,TM(0,y,0),{ol:false});cr.add(sph(r*.93,1,.42,1,20),PU,TM(0,.3,0),{ol:false});
 for(let i=0;i<7;i++){const a=i/7*TAU,big=i===0,c=Math.cos(a),s=Math.sin(a),h=big?1.02:.74;cr.add(cone(.37,h,4).rotateY(PI/4).scale(.5,1,1),GD,TM(c*r*.98,.24,s*r*.98,0,-a,0).multiply(TM(0,0,0,0,0,-.14)));cr.at(sph(big?.16:.12,1,1,1,12),big?MG:HI,c*(r*.98+h*.14),.26+h,s*(r*.98+h*.14),big?{glow:.35}:{});cr.add(sph(.115,.5,1.25,1,10),['#ff4a8a','#4ad8ff','#6af08a','#ff4a8a','#4ad8ff','#6af08a','#4ad8ff'][i],TM(c*r*1.03,.12,s*r*1.03,0,-a,0),{ol:false,glow:.3})}
 cr.build();R.crown=cr.g;cr.g.name='crown';
 const hh=halo('rgba(255,200,80,.55)',3);hh.position.set(0,.45,0);cr.g.add(hh);
 body.build();
 R.eyes=Eyes(body.g,bp,[C[0],C[1],0],[A[0]*.95,A[1]*.95,A[2]*.95],.235,.36,.27,{pupil:'#3a0a5a'});
 /* 紫披風：開口在前、毛邊、金色扣子 */
 const cape=Node(root,[-.2,2.0,0],.04);{const a0=PI*1.03,al=PI*.94,sh=(k,d)=>{const g=new THREE.CylinderGeometry(1.2*k,1.72*k,1.75,24,5,true,a0,al),p=g.attributes.position;for(let i=0;i<p.count;i++){const y=(.875-p.getY(i))/1.75,a=Math.atan2(p.getX(i),p.getZ(i)),w=1+.05*y*Math.sin(a*14);p.setX(i,p.getX(i)*w);p.setZ(i,p.getZ(i)*w)}g.computeVertexNormals();g.translate(0,1.2,0);return g};cape.add(sh(1),PU,TM());cape.add(flip(sh(.985)),MG,TM(),{ol:false});
  for(let k=0;k<=18;k++){const a=a0+k/18*al,w=1+.05*Math.sin(Math.atan2(Math.sin(a),Math.cos(a))*14);cape.at(sph(.17,1,1,1,7),WH,Math.sin(a)*1.73*w,.36,Math.cos(a)*1.73*w,{ol:true})}
  for(let k=0;k<=16;k++){const a=a0+k/16*al;cape.at(sph(.17,1,.9,1,8),WH,Math.sin(a)*1.2,2.07,Math.cos(a)*1.2)}for(const s of[1,-1]){const a=s>0?a0+al:a0;cape.at(sph(.2,1,1,.6,12),GD,Math.sin(a)*1.22+.04,2.05,Math.cos(a)*1.22);cape.at(sph(.1,1,1,.8,8),MG,Math.sin(a)*1.22+.04,2.05,Math.cos(a)*1.36,{ol:false,glow:.4})}}
 cape.build();
 /* 手（白手套）＋權杖、靴子 */
 for(const s of[1,-1]){const a=Node(root,[0,1.65,s*1.15],.045);a.at(sph(.24,1,1.3,1,12),PU,.3,1.52,s*1.32,{rx:s*.5,rz:.4});a.at(sph(.31,1,1,1,14),WH,.58,1.3,s*1.5);a.add(tor(.23,.08,TAU,6,16).rotateX(PI/2),GD,TM(.44,1.42,s*1.42,s*.5,0,.7));a.s=s;a.hp=[.62,1.3,s*1.52];
  if(s<0){const m=pole13(a,1.6,GD,null,-.25,-.75);a.add(sph(.1,1,1,1,8),MG,m(TM(0,-.36,0)),{});a.add(tor(.2,.06,TAU,6,18).rotateX(PI/2),HI,m(TM(0,.72,0)),{ol:false});a.add(sph(.33,1,1.25,1,18),'#ff7ae0',m(TM(0,1.12,0)),{glow:.75});for(let i=0;i<4;i++){const q=i/4*TAU;a.add(cone(.09,.42,7),GD,m(TM(Math.cos(q)*.27,.74,Math.sin(q)*.27,Math.sin(q)*.25,0,-Math.cos(q)*.25)),{})}a.add(starGeo(.2,.09,.07).rotateY(PI/2),GD,m(TM(0,1.68,0)),{})}else for(let i=0;i<3;i++)a.at(sph(.13,1,1,1,8),WH,.84,1.36-Math.abs(i-1)*.06,1.5+(i-1)*.19);
  a.build();R.arms.push(a);
  const L=Node(pivot,[0,.24,s*.52],.045);L.at(sph(.38,1.3,.72,1,16),PU2,.26,.22,s*.52);L.add(tor(.27,.09,TAU,6,18).rotateX(PI/2),GD,TM(.1,.44,s*.52));L.mode='step';L.bx=0;L.by=.24;L.ph=s>0?0:PI;L.build();R.legs.push(L)}
 /* 動畫：蓋子開合、皇冠晃、披風飄、氣勢光 */
 const au=halo('rgba(200,90,255,.55)',6.2);au.position.set(-.9,1.9,0);root.add(au);
 addEx(R,(dt,t,s)=>{const f=s==='chase',z=s==='sleep',k=f?.05+.05*Math.sin(t*15):z?-.0:.03+.03*Math.sin(t*2.4);lid.g.position.y=-bp[1]+k;lid.g.rotation.z=f?Math.sin(t*15)*.02:0;body.g.rotation.x=Math.sin(t*(f?9:1.8))*.045;cr.g.rotation.x=Math.sin(t*(f?11:2.1)+.6)*.05;cr.g.position.y=TY+(f?Math.abs(Math.sin(t*9))*.1:0);cape.g.rotation.z=-(f?.2+Math.sin(t*13)*.06:.02+Math.sin(t*1.9)*.025);hh.material.opacity=z?.25:.4+.2*Math.sin(t*3);au.material.opacity=z?.2:.4+.15*Math.sin(t*2.2)});
 twinkles(R,root,[[1.3,.9,1.5,'#ffd8ff','#b04ae8'],[-1.6,1.5,1.3,'#ffe88a','#e0801a'],[1.5,2.6,.9,'#ffd8ff','#b04ae8'],[-1.7,2.4,-1,'#ffe88a','#e0801a']]);return 4.35};

/* ===== R35：第 14–16 章（78–95）、新年廟會（96–101）、無盡塔（102–107） ===== */
const cyC=(a,b,h,n)=>cyl(a,b,h,n).translate(0,-h/2,0),coC=(r,h,n)=>cone(r,h,n).translate(0,-h/2,0);
const hat35=(n,HC,HA,c,b,h=.55,r=.4,ti=.1)=>{const M=TM(HC[0]-.08,HC[1]+HA[1]-.04,0,0,0,ti),m=(x,y,z)=>M.clone().multiply(TM(x,y,z));n.add(cyC(r*1.55,r*1.6,.08,22),c,m(0,0,0));n.add(cyC(r*1.08,r*.92,h,20),c,m(0,h/2,0));n.add(cyC(r*1.0,r*.96,.14,20),b,m(0,.14,0),{ol:false})};
const ny35=(n,HC,HA,c='#e8302a')=>{const X=HC[0]-.04,Y=HC[1]+HA[1]*.55;const g=new THREE.SphereGeometry(1,20,8,0,TAU,0,PI*.5);g.scale(HA[0]*.86,.5,HA[2]*.88);n.add(g,c,TM(X,Y,0,0,0,.06));n.add(tor(1,.08,TAU,6,26).rotateX(PI/2).scale(HA[0]*.86,1.2,HA[2]*.88),GOLD,TM(X,Y+.02,0,0,0,.06),{ol:false});n.at(sph(.12,1,1,1,10),GOLD,X-.02,Y+.55,0);n.add(cyC(.13,.13,.05,14).rotateZ(PI/2),GOLD,TM(X+HA[0]*.86,Y+.17,0,0,0,.35));n.add(box(.06,.07,.07),'#c8281e',TM(X+HA[0]*.86+.03,Y+.17,0,0,0,.35),{ol:false})};
const lan35=(a,x,y,z,c='#ff3a2a',r=.3)=>{a.at(sph(r,1,.86,1,14),c,x,y,z,{glow:.35});for(const q of[-1,1])a.add(cyC(r*.5,r*.5,.08,12),GOLD,TM(x,y+q*r*.84,z),{ol:false});for(let i=0;i<3;i++)a.add(tor(r*1.02,.02,TAU,4,18).scale(1,.86,1),'#ffb84a',TM(x,y,z,0,i*PI/3,0),{ol:false});a.add(coC(.07,.26,6).rotateZ(PI),'#ffb02a',TM(x,y-r*1.25,z),{ol:false})};
const coll35=(b,B,c,n=10,r=.5,y=.56)=>{for(let i=0;i<n;i++){const a=i/n*TAU;b.at(sph(.13,1,.7,1,8),i%2?c:WH,B.C[0]+Math.cos(a)*r,B.C[1]+y,Math.sin(a)*r,{ol:false})}};
/* 78 熱氣球大象 */
G[78]=function(root,pivot,R){const E='#9ab0d8',B=biped(root,pivot,R,{c:E,c2:'#e8f0ff',mz:'none',ac:E,hand:E,fc:'#8098c4',C:[0,.9,0],A:[.82,.78,.78],HA:[.64,.62,.62],er:.14,spread:.5});const {body,head,HC,HA,C,A,par}=B;
 for(const s of[1,-1]){head.at(sph(.5,.24,1.05,.9,16),E,HC[0]-.16,HC[1]+.06,s*.86,{ry:s*.5});head.at(sph(.38,.2,1,.9,14),'#ffc0d0',HC[0]-.1,HC[1]+.04,s*.88,{ry:s*.5,ol:false})}
 head.add(tube([[HC[0]+.5,HC[1]-.12,0],[HC[0]+.9,HC[1]-.3,0],[HC[0]+1.12,HC[1]+.02,0],[HC[0]+1.06,HC[1]+.42,0]],.15,16,10),E,TM());head.at(sph(.17,1,.5,1,10),'#ffc0d0',HC[0]+1.05,HC[1]+.45,0);
 const H=Node(par,[0,3,0]);H.add(cyC(.32,.26,.3,14),'#c88a4a',TM(HC[0]-.1,HC[1]+.72,0));const f=new THREE.SphereGeometry(.82,20,14);f.scale(1,1.15,1);H.add(f,'#ff5a5a',TM(HC[0]-.1,HC[1]+2.05,0));for(let i=0;i<6;i++){const a=i/6*TAU;H.at(sph(.3,.62,2.9,.62,10),i%2?'#fff4d0':'#ffb82a',HC[0]-.1+Math.cos(a)*.58,HC[1]+2.05,Math.sin(a)*.58,{ol:false});if(i%2)H.add(cyC(.02,.02,.7,5),DK,TM(HC[0]-.1+Math.cos(a)*.28,HC[1]+1.1,Math.sin(a)*.28),{ol:false})}H.build();addEx(R,(dt,t)=>{H.g.rotation.z=Math.sin(t*1.4)*.07});
 body.add(tor(.62,.1,TAU,6,24).rotateX(PI/2),'#ff5a5a',TM(0,C[1]+.52,0));return B.done(4.2)};
/* 79 大風扇企鵝 */
G[79]=function(root,pivot,R){const N='#2f8aa0',B=biped(root,pivot,R,{c:N,c2:WH,bc:WH,mz:'beak',ac:N,hand:N,fc:'#ffb02a',A:[.78,.8,.74],HA:[.66,.58,.64]});const {body,head,HC,HA,C,par}=B;
 for(const s of[1,-1])on(head,sph(.3,.28,1,.95,12),WH,HC,HA,[1,.0,s*.42],-.06,{ol:false});head.add(tor(1,.07,TAU,6,26).rotateX(PI/2).scale(HA[0]*1.0,1.2,HA[2]*1.0),'#ff8a5a',TM(HC[0],HC[1]+.26,0));for(const s of[1,-1])on(head,sph(.17,.5,1,1,12),'#bff4ff',HC,HA,[1,.62,s*.34],.04,{glow:.2});
 body.add(tor(.5,.13,TAU,6,22).rotateX(PI/2),'#ff8a5a',TM(.05,C[1]+.56,0));const F=Node(par,[-.95,1.5,0]);F.add(tor(1.05,.11,TAU,7,30).rotateY(PI/2),WH,TM(-.95,1.5,0));for(let i=0;i<4;i++)F.add(box(.04,2,.05),'#c8e8ee',TM(-.95,1.5,0,i*PI/4,0,0),{ol:false});F.add(cyC(.14,.2,.9,10),'#5a6a88',TM(-.95,.45,0));F.build();
 const W=Node(par,[-.86,1.5,0]);for(let i=0;i<4;i++){const a=i*PI/2;W.at(sph(.34,.2,1.35,.66,10),i%2?'#ffd23f':'#ff8a5a',-.86,1.5+Math.cos(a)*.5,Math.sin(a)*.5,{rx:a+.35})}W.at(sph(.17,1,1,1,10),'#ff5a5a',-.84,1.5,0);W.build();addEx(R,(dt,t,s)=>{W.g.rotation.x+=dt*(s==='chase'?22:s==='sleep'?1.2:7)});return B.done(3)};
/* 80 風箏螳螂 */
G[80]=function(root,pivot,R){const M='#8ad04a',B=biped(root,pivot,R,{c:M,c2:'#f0ffc8',mz:'none',ac:M,hand:M,fc:'#5aa030',A:[.56,.78,.52],HC:[.12,2.0,0],HA:[.56,.46,.66],er:.2,spread:.62,elev:.2});const {body,head,HC,HA,C,A,par}=B;smile(head,HC,HA,[1,-.5,0],.12);
 for(const s of[1,-1]){head.add(tube([[HC[0],HC[1]+.4,s*.18],[HC[0]+.1,HC[1]+.85,s*.34],[HC[0]+.4,HC[1]+1.05,s*.42]],.035,10,6),'#5aa030',TM());head.at(sph(.09,1,1,1,8),'#ffe04a',HC[0]+.42,HC[1]+1.06,s*.43);body.at(sph(.6,1.1,.3,.5,14),'#b8f07a',-.7,1.1,s*.3,{rz:.35})}
 for(const s of[1,-1]){const a=B.hand(s),p=a.hp;a.add(tube([[p[0]-.05,p[1]+.1,p[2]],[p[0]+.3,p[1]+.62,p[2]],[p[0]+.62,p[1]+.5,p[2]],[p[0]+.72,p[1]+.16,p[2]]],.11,12,8),'#6ab838',TM());for(let i=0;i<3;i++)a.add(coC(.04,.13,5).rotateZ(PI),'#f4ffd8',TM(p[0]+.36+i*.13,p[1]+.44-i*.03,p[2]),{ol:false})}
 {const a=B.hand(-1),p=a.hp,K2=Node(par,[-.3,2.6,-1.2]);const q=new THREE.Shape();q.moveTo(0,.72);q.lineTo(.52,0);q.lineTo(0,-.9);q.lineTo(-.52,0);q.closePath();const g=new THREE.ExtrudeGeometry(q,{depth:.06,bevelEnabled:false}).translate(0,0,-.03);K2.add(g,'#ff5a7a',TM(-.3,3.2,-1.1));K2.add(box(.05,1.5,.08),'#ffe04a',TM(-.3,3.12,-1.1),{ol:false});K2.add(box(.95,.05,.08),'#ffe04a',TM(-.3,3.2,-1.1),{ol:false});[['#5ab8f0',0],['#ffe04a',1],['#6ad07a',2]].forEach(([c,i])=>K2.at(sph(.12,1.4,.7,.4,8),c,-.32-i*.12,2.15-i*.28,-1.1));K2.build();addEx(R,(dt,t)=>{K2.g.rotation.z=Math.sin(t*2)*.12;K2.g.position.y=2.6+Math.sin(t*1.6)*.1})}return B.done(3.5)};
/* 81 空中飛猴 */
G[81]=function(root,pivot,R){const F='#a8643a',S='#ffdcb8',B=biped(root,pivot,R,{c:'#e8384a',c2:'#ffd23f',belly:false,hc:F,ac:F,hand:S,fc:S,mz:'none',ar:.2});const {body,head,HC,HA,C,A,par}=B;
 on(head,sph(.36,.6,.72,1.15,16),S,HC,HA,[1,-.42,0],-.12,{ol:false});smile(head,HC,HA,[1,-.5,0],.13,MOUTH,.1);for(const s of[1,-1]){head.at(sph(.22,.6,1,.7,12),F,HC[0]-.06,HC[1],s*.64);head.at(sph(.13,.5,1,.7,10),S,HC[0]+.04,HC[1],s*.68,{ol:false})}hat35(head,HC,HA,'#3a3a5a','#ffd23f',.5,.32,.12);
 for(let i=0;i<5;i++)on(body,starGeo(.13,.06,.04).rotateY(PI/2),'#ffd23f',C,A,[1,.5-i*.3,Math.sin(i*2)*.5],.02,{glow:.4,ol:false});ballTail(body,[[-.6,.6,0],[-1.1,.7,.1],[-1.3,1.25,.1],[-.95,1.6,.05]],.1,.1,[F],9);
 capeAt(B,'#ffd23f');{const a=B.hand(-1),m=staffOut(a,a.hp,1.1,WH);for(const y of[-.2,.95])a.add(sph(.15,1,1,1,10),'#ff5a7a',m(TM(0,y,0)))}return B.done(3.5)};
/* 82 彩帶小丑熊 */
G[82]=function(root,pivot,R){const F='#ffe4f0',B=biped(root,pivot,R,{c:'#8a5af0',c2:'#ffe04a',belly:false,hc:F,ac:'#ff7ac0',hand:WH,fc:'#ff7ac0',ear:'round',ei:'#ff9ac8',mz:'none'});const {body,head,HC,HA,C,A,par}=B;
 on(head,sph(.17,1,1,1,12),'#ff4a5a',HC,HA,[1,-.14,0],.02);on(head,arc(.24,.05).rotateZ(PI).rotateY(PI/2),'#ff4a5a',HC,HA,[1,-.4,0],.02,{flat:1});for(const s of[1,-1]){for(let k=0;k<3;k++)head.at(sph(.22,1,1,1,10),['#ff8a3a','#ffe04a','#4ac8ff'][k],HC[0]-.14-k*.1,HC[1]+.16-k*.24,s*(.62+.04*k))}
 head.add(coC(.3,.85,14),'#4ac8ff',TM(HC[0]-.06,HC[1]+.9,0,0,0,.14));head.at(sph(.14,1,1,1,10),'#ffe04a',HC[0]-.12,HC[1]+1.35,0);coll35(body,B,'#ffe04a',12,.52,.52);for(let i=0;i<3;i++)on(body,sph(.11,.6,1,1,10),['#ffe04a','#ff7ac0','#6af0a0'][i],C,A,[1,.35-i*.38,0],.03);
 {const a=B.hand(-1);staffOut(a,a.hp,1.2,WH);const Rb=Node(par,[.5,2,-1.2]);const P=[];for(let i=0;i<26;i++){const u=i/25;P.push([.6+u*1.1,2+Math.sin(u*13)*.34,-1.3+Math.cos(u*13)*.34])}Rb.add(tube(P,.07,70,6),'#ff5ab8',TM());Rb.build();addEx(R,(dt,t)=>{Rb.g.rotation.y=Math.sin(t*3)*.25;Rb.g.scale.y=1+.15*Math.sin(t*5)})}return B.done(3.3)};
/* 83 風暴巨鳥（魔王） */
G[83]=function(root,pivot,R){const N='#4a62c0',B=blob(root,pivot,R,{c:N,C:[0,1.5,0],A:[1.15,1.2,1.05],er:.22,spread:.42,elev:.34,float:.25,fa:.14});const {body,C,A,par}=B;
 on(body,sph(.8,.25,.95,.95,18),'#dce8ff',C,A,[1,-.35,0],-.1,{ol:false});body.add(coC(.34,.78,14).rotateZ(-PI/2).scale(1,.8,1),'#ffb82a',TM(C[0]+1.35,C[1]+.18,0,0,0,-.18));body.add(coC(.2,.4,12).rotateZ(-PI/2),'#e88a1a',TM(C[0]+1.18,C[1]-.12,0,0,0,-.3),{ol:false});for(const s of[1,-1])body.add(box(.1,.12,.5),INK,TM(C[0]+.94,C[1]+.72,s*.44,s*.45,0,0),{ol:false});
 for(let i=0;i<5;i++)body.add(coC(.17,.8-.08*Math.abs(i-2),8),i%2?'#ffe04a':'#7a9aff',TM(C[0]-.1-.14*i,C[1]+1.35-.12*i,0,0,0,.25+.22*i));crown(body,TM(C[0]+.34,C[1]+1.12,0,0,0,-.18),.3,'#ffe04a');
 for(const s of[1,-1]){const L=[];for(let i=0;i<5;i++)L.push([-.1-.16*i,-.05-.1*i,.4+.3*i,.5,.62,1.35-.1*i,.5,i%2?'#7a9aff':N,.9-.1*i]);const w=wing(par,R,s,[-.1,1.9,.75],L.map(q=>[q[0]-.1,q[1]+1.95,q[2]+.55,.5,.55,1.4,.45,q[7],q[8]]));}for(const s of[1,-1])for(let k=-1;k<2;k++)body.add(coC(.07,.3,6).rotateZ(-PI/2-.5),'#ffb82a',TM(.28,.22,s*.36+k*.13));
 twinkles(R,par,[[1.2,3,-1,'#ffe04a'],[-.9,3.1,1,'#ffe04a'],[.4,3.5,.6,'#c8e0ff']],'⚡');return B.done(3.7)};
/* 84 鋼琴斑馬 */
G[84]=function(root,pivot,R){const B=biped(root,pivot,R,{c:'#3a3450',c2:WH,hc:WH,bc:WH,ac:WH,hand:'#3a3450',fc:'#3a3450',ear:'tuft',ei:'#ffb8d0',mz:'none'});const {body,head,HC,HA,C,A}=B;
 head.at(sph(.4,.95,.66,.95,16),'#5a5270',HC[0]+.5,HC[1]-.24,0);for(const s of[1,-1])head.at(sph(.05,1,1,1,6),INK,HC[0]+.86,HC[1]-.16,s*.15,{ol:false});for(let i=0;i<4;i++)for(const s of[1,-1])on(head,sph(.06,.5,2.6-.3*i,1,8),'#3a3450',HC,HA,[.25-i*.35,.55,s*.72],.0,{ol:false});for(let i=0;i<6;i++)head.add(box(.2,.36,.2),i%2?WH:'#3a3450',TM(HC[0]+.2-i*.17,HC[1]+.66-.05*i*i*.3,0,0,0,.1*i));
 on(body,sph(.17,.5,.6,1.5,10),'#ff5a7a',C,A,[1,.62,0],.06);for(let i=0;i<6;i++)body.add(box(.1,.34,.17),i%2?'#3a3450':WH,TM(.66,.62,-.45+i*.18,0,0,.12));body.add(box(.16,.12,1.3),'#ff8ad8',TM(.62,.42,0));
 {const a=B.hand(-1);staffOut(a,a.hp,1.3,'#3a3450');const p=a.hp;a.at(sph(.2,1.2,.9,.8,10),'#ff8ad8',p[0]+.28,p[1]+1.1,p[2]-.45);a.add(cyC(.03,.03,.6,6),'#ff8ad8',TM(p[0]+.46,p[1]+1.42,p[2]-.45))}return B.done(3)};
/* 85 大頭兵螞蟻 */
G[85]=function(root,pivot,R){const F='#c8503a',B=biped(root,pivot,R,{c:F,c2:'#ffc8a8',hc:F,ac:F,hand:'#8a2f22',fc:'#8a2f22',mz:'none',C:[0,.78,0],A:[.52,.56,.5],HP:[0,1.25,0],HC:[.1,2.0,0],HA:[.84,.74,.82],er:.18,elev:.05});const {body,head,HC,HA,par}=B;smile(head,HC,HA,[1,-.5,0],.16);
 body.at(sph(.56,1.15,.9,.95,14),'#a83e2c',-.78,.78,0);for(const s of[1,-1]){head.add(tube([[HC[0],HC[1]+.62,s*.26],[HC[0]+.16,HC[1]+1.1,s*.5],[HC[0]+.5,HC[1]+1.2,s*.6]],.05,12,6),'#8a2f22',TM());head.at(sph(.13,1,1,1,10),'#ffe04a',HC[0]+.54,HC[1]+1.2,s*.61,{glow:.4})}
 const g=new THREE.SphereGeometry(1,20,8,0,TAU,0,PI*.46);g.scale(.9,.72,.88);head.add(g,'#5a9a3a',TM(HC[0]-.06,HC[1]+.16,0,0,0,.1));head.add(tor(.88,.07,TAU,6,26).rotateX(PI/2),'#3f7a28',TM(HC[0]-.02,HC[1]+.24,0,0,0,.1));head.add(starGeo(.17,.08,.06).rotateY(PI/2),'#ffe04a',TM(HC[0]+.72,HC[1]+.5,0,0,0,.5),{glow:.5});
 {const a=B.hand(-1);const m=staffOut(a,a.hp,1.7,'#c8b0e0');a.at(sph(.17,1,1,1,12),'#ff5a8a',a.hp[0]+.02,a.hp[1]-.3,a.hp[2]-.1);a.add(coC(.06,.4,8),WH,m(TM(0,1.5,0)))}{const a=B.hand(1),p=a.hp;a.add(cyC(.46,.46,.09,20).rotateZ(PI/2),'#ffd84a',TM(p[0]+.22,p[1]+.1,p[2]));for(const k of[-.13,.13])for(const q of[-.13,.13])a.at(sph(.06,.4,1,1,6),'#8a5a1a',p[0]+.28,p[1]+.1+k,p[2]+q,{ol:false})}return B.done(3.4)};
/* 86 打鼓猩猩 */
G[86]=function(root,pivot,R){const F='#6a4a3a',S='#d8a888',B=biped(root,pivot,R,{c:F,c2:S,ac:F,hand:S,fc:S,mz:'none',C:[0,1.0,0],A:[.92,.86,.84],HP:[.1,1.6,0],HC:[.24,2.1,0],HA:[.58,.54,.56],ar:.28,er:.12});const {body,head,HC,HA,C,A,par}=B;
 on(head,sph(.36,.6,.72,1.15,16),S,HC,HA,[1,-.42,0],-.12,{ol:false});smile(head,HC,HA,[1,-.5,0],.14,MOUTH,.1);for(const s of[1,-1])head.at(sph(.16,.6,1,.7,10),S,HC[0]-.06,HC[1],s*.58);head.add(tor(1,.08,TAU,6,24).rotateX(PI/2).scale(HA[0],1.3,HA[2]),'#e8302a',TM(HC[0]-.02,HC[1]+.24,0,0,0,.08));
 body.add(cyC(.62,.62,.72,22).rotateZ(PI/2),'#e8403a',TM(1.05,.82,0));for(const q of[.7,1.4])body.add(tor(.63,.07,TAU,6,24).rotateY(PI/2),GOLD,TM(q,.82,0));body.add(cyC(.56,.56,.06,20).rotateZ(PI/2),'#fff6dc',TM(1.44,.82,0));body.add(tor(.9,.07,PI,6,20).rotateX(PI/2).rotateY(-PI/2),'#ffd23f',TM(.1,1.3,0,0,0,-.5),{ol:false});
 for(const s of[1,-1]){const a=B.hand(s),p=a.hp;a.add(cyC(.05,.05,.85,8),'#f0d0a0',TM(p[0]+.4,p[1]+.25,p[2]-s*.1,0,0,-1.1));a.at(sph(.15,1,1,1,10),'#ff8a3a',p[0]+.8,p[1]+.45,p[2]-s*.1)}addEx(R,(dt,t,s)=>{B.arms.forEach((a,i)=>{a.g.rotation.z=(s==='sleep'?0:Math.max(0,Math.sin(t*(s==='chase'?12:5)+i*PI))*.55)})});return B.done(2.9)};
/* 87 迪斯可羊駝 */
G[87]=function(root,pivot,R){const W='#fff0fa',B=biped(root,pivot,R,{c:W,c2:'#ffd0f0',ac:W,hand:'#c88aff',fc:'#c88aff',mz:'none',HP:[0,1.5,0],HC:[.16,2.5,0],HA:[.48,.46,.46],er:.12});const {body,head,HC,HA,C,A,par}=B;
 head.at(sph(.36,1,1.7,.95,14),W,.02,1.85,0);for(let i=0;i<12;i++){const a=i/12*TAU;body.at(sph(.24,1,1,1,8),i%2?W:'#ffe0f4',Math.cos(a)*.62,C[1]+.2*Math.sin(i*2),Math.sin(a)*.58,{ol:false})}head.at(sph(.26,1,.72,.9,12),'#ffe8d8',HC[0]+.42,HC[1]-.14,0);head.at(sph(.06,1,.7,1.2,8),'#c87a8a',HC[0]+.66,HC[1]-.06,0,{ol:false});
 for(const s of[1,-1])head.add(coC(.12,.46,8),W,TM(HC[0]-.12,HC[1]+.5,s*.26,s*.2,0,.1));for(let i=0;i<9;i++){const a=i*2.4;head.at(sph(.24,1,1,1,8),['#ff5ad0','#5ae0ff','#ffe04a'][i%3],HC[0]-.06+Math.cos(a)*.24,HC[1]+.48+.1*Math.sin(i),Math.sin(a)*.24)}
 head.add(box(.1,.2,.86),'#3a1a5a',TM(HC[0]+.42,HC[1]+.1,0));for(const s of[1,-1])head.add(starGeo(.2,.1,.05).rotateY(PI/2),'#ffe04a',TM(HC[0]+.5,HC[1]+.1,s*.22),{glow:.6});
 const D=Node(par,[-.2,3.9,-.9]);D.at(sph(.42,1,1,1,16),'#c8d0ff',-.2,3.9,-.9);for(let j=0;j<4;j++)for(let i=0;i<8;i++){const v=(j+1)/5*PI,a=i/8*TAU+j*.4;D.add(box(.16,.16,.05),['#ff8ad8','#8ae8ff','#ffe86a',WH][(i+j)%4],TM(-.2+Math.sin(v)*Math.sin(a)*.42,3.9+Math.cos(v)*.42,-.9+Math.sin(v)*Math.cos(a)*.42,0,a,0),{glow:.5,ol:false})}D.build();addEx(R,(dt,t)=>{D.g.rotation.y=t*1.8});twinkles(R,par,[[.5,3.9,-.4,'#ff8ad8'],[-.8,3.6,-.2,'#8ae8ff']]);return B.done(4.2)};
/* 88 搖滾刺蝟 */
G[88]=function(root,pivot,R){const F='#f0c8a0',B=biped(root,pivot,R,{c:'#2a2434',c2:'#e83a4a',belly:false,hc:F,ac:'#2a2434',hand:F,fc:'#e83a4a',ear:'small',ei:'#ffb0a0',mz:'snout',mc:'#ffe8d0'});const {body,head,HC,HA,C,A,par}=B;
 const L=[];for(let j=0;j<4;j++)for(let i=-2;i<3;i++)L.push([-.15-.35*j,1-.3*j,i*.34]);spikes(head,HC,HA,L,'#e83a5a',.62,.16);spikes(body,C,A,[[-1,.6,0],[-1,.1,.4],[-1,.1,-.4],[-1,-.3,0]],'#e83a5a',.4,.14);on(body,starGeo(.24,.11,.05).rotateY(PI/2),'#ffd23f',C,A,[1,.1,0],.03,{glow:.5});
 for(const s of[1,-1]){const a=B.hand(s);a.add(tor(.16,.06,TAU,6,14).rotateX(PI/2),'#c8d0e0',TM(a.hp[0]-.02,a.hp[1]+.18,a.hp[2]-s*.02))}
 {const Gt=Node(par,[.75,.95,0]);const M=(x,y,z)=>TM(.78+x,.95+y,z,.9,0,0);Gt.add(box(.16,.1,1.9),'#6a3a1a',TM(.84,1.15,-.55,.35,0,0));Gt.at(sph(.34,.4,1,1,14),'#ff3a5a',.8,.82,.38);Gt.at(sph(.27,.42,1,1,14),'#ff3a5a',.8,1.0,.0);Gt.at(sph(.12,.4,1,1,10),WH,.96,.84,.34,{ol:false});Gt.add(box(.14,.2,.34),'#ffd23f',TM(.84,1.5,-1.5,.35,0,0));Gt.build();addEx(R,(dt,t,s)=>{Gt.g.rotation.x=Math.sin(t*(s==='chase'?14:5))*.06})}twinkles(R,par,[[1,2.9,-.9,'#ffd23f'],[1.2,2.4,.9,'#ff8ad8']],'♪');return B.done(3.1)};
/* 89 大嘴蛙歌王（魔王） */
G[89]=function(root,pivot,R){const F='#58c858',B=blob(root,pivot,R,{c:F,C:[0,1.25,0],A:[1.25,1.05,1.2],eA:[1.0,1.3,1.1],er:.01,blush:false});const {body,C,A,par}=B;
 for(const s of[1,-1]){body.at(sph(.44,1,1,1,16),F,.35,2.25,s*.58);body.at(sph(.34,.7,1,1,16),WH,.6,2.3,s*.58,{ol:false});body.at(sph(.18,.6,1.1,1,12),INK,.82,2.32,s*.56,{ol:false});body.at(sph(.06,1,1,1,6),WH,.92,2.42,s*.5,{ol:false})}
 body.at(sph(.86,.5,.52,1.05,18),'#8a2b3a',.92,1.1,0);body.at(sph(.5,.5,.35,.9,14),'#ff7f9f',1.12,.86,0,{ol:false});body.add(tor(.9,.12,TAU,7,30).rotateY(PI/2).scale(.5,.56,1.06),'#3fa848',TM(1.06,1.1,0));on(body,sph(.9,.2,.5,1,16),'#f0ffd0',C,A,[1,-.75,0],-.08,{ol:false});
 for(const s of[1,-1])for(let k=0;k<2;k++)body.at(sph(.14,.5,1,1,10),'#ff9ab8',.95,1.5-.05*k,s*(.86),{ol:false});crown(body,TM(.1,2.36,0),.34,'#ff5ab8');body.add(coC(.24,.4,4).rotateZ(PI/2).rotateY(PI/2),'#ff3a8a',TM(1.2,.36,.2));body.add(coC(.24,.4,4).rotateZ(-PI/2).rotateY(PI/2),'#ff3a8a',TM(1.2,.36,-.2));
 for(const s of[1,-1]){const a=Node(par,[.2,1,s*1.1],.04);a.at(sph(.24,1,1.7,1,12),F,.35,.8,s*1.18,{rz:.3});a.at(sph(.2,1.2,.7,1.2,10),'#8ae07a',.55,.42,s*1.22);a.s=s;a.hp=[.6,.7,s*1.25];if(s<0){staffOut(a,[.6,.55,s*1.2],1.15,'#c8d0e0');a.at(sph(.22,1,1.15,1,14),'#5a5a78',.66,1.62,s*1.62);a.add(tor(.22,.05,TAU,6,16).rotateX(PI/2),GOLD,TM(.64,1.5,s*1.58))}a.build();R.arms.push(a)}
 for(const s of[1,-1])for(const k of[-.24,0,.24])body.at(sph(.2,1.3,.4,.55,8),'#ffb02a',.75,.1,s*.7+k);addEx(R,(dt,t,s)=>{const b=Math.sin(t*(s==='chase'?9:3))*.035;body.g.scale.set(1-b,1+b,1-b)});twinkles(R,par,[[1.5,2.4,-1,'#ff8ad8'],[1.6,1.9,1.1,'#ffe04a'],[.6,3.3,1,'#8ae8ff']],'♫');return B.done(3.3)};
/* 90 寄居蟹船員 */
G[90]=function(root,pivot,R){const F='#ff8a5a',B=biped(root,pivot,R,{c:F,c2:'#ffe4c8',ac:F,hand:F,fc:'#e06a3a',mz:'none',C:[.15,.75,0],A:[.62,.58,.62],HP:[.15,1.1,0],HC:[.3,1.55,0],HA:[.56,.5,.56],er:.16,spread:.5,elev:.4});const {body,head,HC,HA,par}=B;smile(head,HC,HA,[1,-.3,0],.14);
 body.at(sph(.95,1,1,.95,20),'#f0d0a0',-.55,1.35,0);for(let i=0;i<4;i++)body.add(tor(.8-.17*i,.12,TAU,6,24),i%2?'#ffffff':'#d88a5a',TM(-.62-.12*i,1.42+.14*i,0,0,PI/2,0));body.add(coC(.3,.7,12),'#d88a5a',TM(-1,2.25,0,0,0,.5));
 {const Y=HC[1]+.42;head.add(tor(1,.09,TAU,6,24).rotateX(PI/2).scale(.54,1.2,.54),'#e8384a',TM(HC[0]-.05,Y-.12,0));const g=new THREE.SphereGeometry(1,18,8,0,TAU,0,PI*.5);g.scale(.52,.36,.52);head.add(g,'#e8384a',TM(HC[0]-.05,Y-.12,0));head.at(sph(.16,1,1,1,8),'#e8384a',HC[0]-.5,Y-.05,-.3)}
 for(const s of[1,-1]){const a=B.hand(s),p=a.hp;a.at(sph(.36,1.15,.9,.7,14),F,p[0]+.3,p[1]+.1,p[2]+s*.1);a.add(coC(.16,.44,8).rotateZ(-PI/2+.5),F,TM(p[0]+.66,p[1]+.3,p[2]+s*.1));a.add(coC(.13,.4,8).rotateZ(-PI/2-.3),F,TM(p[0]+.68,p[1]-.02,p[2]+s*.1))}{const a=B.hand(-1),m=staffOut(a,[a.hp[0]+.4,a.hp[1]+.1,a.hp[2]-.1],1.3,'#b8783a');a.add(box(.1,.5,.42),'#c8d0e0',m(TM(0,1.2,0)))}return B.done(2.9)};
/* 91 獨眼小巨怪 */
G[91]=function(root,pivot,R){const F='#8a6ad8',B=biped(root,pivot,R,{c:F,c2:'#d8c8ff',ac:F,hand:F,fc:'#6a4ab8',mz:'none',blush:false,C:[0,.95,0],A:[.88,.86,.8],HC:[.1,2,0],HA:[.7,.66,.68],er:.01});const {body,head,HC,HA,C,A,par}=B;
 on(head,sph(.38,.45,1,1,20),WH,HC,HA,[1,.18,0],-.06);const ey=Node(R.headG||par,[HC[0]+.8,HC[1]+.14,0]);ey.at(sph(.21,.5,1,1,16),'#3ac88a',HC[0]+.76,HC[1]+.13,0,{ol:false});ey.at(sph(.12,.5,1,1,12),INK,HC[0]+.85,HC[1]+.13,0,{ol:false});ey.at(sph(.05,.6,1,1,8),WH,HC[0]+.9,HC[1]+.21,.07,{ol:false});ey.build();openMouth(head,HC,HA,[1,-.5,0],.2);for(const s of[1,-1]){on(head,coC(.06,.16,6).rotateZ(PI),WH,HC,HA,[1,-.34,s*.16],.03,{ol:false});head.add(coC(.17,.62,10),'#ffe8b0',TM(HC[0]-.1,HC[1]+.72,s*.42,s*.35,0,.1));on(body,sph(.15,.4,1,1,10),'#6a4ab8',C,A,[.3,.3,s*.9],-.03,{ol:false})}
 for(let i=0;i<8;i++){const a=i/8*TAU;body.add(coC(.16,.5,6).rotateZ(PI),i%2?'#c88a4a':'#e0a85a',TM(Math.cos(a)*.62,.42,Math.sin(a)*.58))}{const a=B.hand(-1),m=staffOut(a,a.hp,1.2,'#a8703a');a.at(sph(.01,1,1,1,4),F,a.hp[0],a.hp[1],a.hp[2]);a.add(sph(.34,1,1.5,1,14),'#b8804a',m(TM(0,1.15,0)));for(let i=0;i<5;i++)a.add(coC(.07,.2,6),'#ffe8b0',m(TM(Math.cos(i*1.25)*.3,1.2+.15*(i%2),Math.sin(i*1.25)*.3,Math.sin(i*1.25)*1.4,0,-Math.cos(i*1.25)*1.4)),{ol:false})}return B.done(3.2)};
/* 92 古城石猴 */
G[92]=function(root,pivot,R){const F='#a8a88a',D='#8a8a6c',B=biped(root,pivot,R,{c:F,c2:'#d8d8b8',ac:F,hand:D,fc:D,mz:'none',blush:false,HA:[.66,.6,.64]});const {body,head,HC,HA,C,A,par}=B;on(head,sph(.36,.6,.72,1.15,16),'#d8d8b8',HC,HA,[1,-.42,0],-.12,{ol:false});smile(head,HC,HA,[1,-.5,0],.14,'#5a5a3a',.1);
 for(const s of[1,-1]){head.add(cyC(.24,.24,.12,16).rotateX(PI/2),F,TM(HC[0]-.06,HC[1],s*.68));head.add(cyC(.13,.13,.14,12).rotateX(PI/2),'#4ac088',TM(HC[0]-.06,HC[1],s*.7),{glow:.5,ol:false})}head.add(box(.9,.24,1.1),D,TM(HC[0]-.08,HC[1]+.56,0));head.add(box(.68,.24,.84),F,TM(HC[0]-.08,HC[1]+.78,0));head.add(box(.44,.24,.56),D,TM(HC[0]-.08,HC[1]+1,0));head.at(sph(.16,1,1,1,12),'#4ac088',HC[0]+.4,HC[1]+.58,0,{glow:.7});
 on(body,tor(.24,.07,TAU,6,20).rotateY(PI/2),'#4ac088',C,A,[1,.05,0],.02,{glow:.6,ol:false});on(body,sph(.1,.5,1,1,10),'#4ac088',C,A,[1,.05,0],.02,{glow:.6,ol:false});for(const q of[[-.3,2.5,.5],[-.5,1.4,.55],[.3,2.72,-.3]])body.at(sph(.17,1.2,.5,1,8),'#6ab04a',q[0],q[1],q[2]);ballTail(body,[[-.6,.5,0],[-1.1,.6,.1],[-1.3,1.2,.1],[-1,1.5,.1]],.13,.13,[F,D],7);{const a=B.hand(-1),m=staffOut(a,a.hp,1.6,'#8a6a3a');a.add(sph(.22,1,1,1,12),'#4ac088',m(TM(0,1.35,0)),{glow:.6})}return B.done(3.2)};
/* 93 岩漿寶箱怪 */
G[93]=function(root,pivot,R){const W1='#a8583a',B=blob(root,pivot,R,{c:'#8a2b2b',geo:box(1.5,.9,1.6),C:[0,.95,0],A:[.78,.55,.84],er:.01,spread:.4,blush:false});const {body,C,A,par}=B;
 body.add(box(1.7,.85,1.9),W1,TM(0,.62,0));const L=Node(par,[-.85,1.35,0]);const ld=new THREE.CylinderGeometry(.85,.85,1.9,18,1,false,0,PI);L.add(ld.rotateX(PI/2).rotateZ(PI/2*0),W1,TM(0,1.75,0,0,0,PI*0));for(const z of[-.8,0,.8]){body.add(box(1.76,.9,.18),GOLD,TM(0,.62,z));L.add(tor(.88,.09,PI,6,20),GOLD,TM(0,1.75,z))}for(let i=0;i<6;i++){L.add(coC(.1,.28,6).rotateZ(PI),WH,TM(.8,1.72,-.75+i*.3),{ol:false});body.add(coC(.1,.24,6),WH,TM(.8,1.14,-.6+i*.24),{ol:false})}for(const s of[1,-1]){L.at(sph(.34,.5,1,1,16),WH,.84,2.12,s*.42);L.at(sph(.18,.5,1.1,1,12),INK,1.0,2.12,s*.38,{ol:false});L.at(sph(.06,.6,1,1,6),WH,1.08,2.22,s*.34,{ol:false});L.add(box(.1,.12,.5),'#5a2418',TM(1.0,2.5,s*.42,s*.35,0,0),{ol:false})}L.build();
 body.at(sph(.5,1.1,.24,.5,14),'#ff7a8a',1.0,.98,0);for(let i=0;i<6;i++)body.add(cyC(.2,.2,.07,12),'#ffd84a',TM(-.5+.2*i,1.12,-.5+.45*(i%3),.3,0,.2*(i%2)),{glow:.3,ol:false});for(const s of[1,-1]){body.at(sph(.34,1.1,.62,.9,12),'#5a2418',.35,.18,s*.55);L.g.add}
 for(const s of[1,-1]){const a=Node(par,[0,.9,s*1],.04);a.at(sph(.22,1,1,1,12),'#ff8a2a',.3,.9,s*1.15,{glow:.3});a.at(sph(.26,1,1,1,12),'#ffb02a',.6,1.0,s*1.3,{glow:.3});a.s=s;a.hp=[.6,1,s*1.3];a.build();R.arms.push(a)}addEx(R,(dt,t,s)=>{L.g.rotation.z=(s==='sleep'?.04:.2+.12*Math.sin(t*(s==='chase'?10:3)))});twinkles(R,par,[[.9,2.9,-.8,'#ffb02a'],[-.5,3,.8,'#ffe04a']]);return B.done(3)};
/* 94 黃金鱷魚王 */
G[94]=function(root,pivot,R){const F='#f0b82a',B=biped(root,pivot,R,{c:F,c2:'#fff4b8',ac:F,hand:F,fc:'#d89a1a',mz:'long',mc:F,snL:1.1,A:[.8,.8,.74],er:.15,elev:.45});const {body,head,HC,HA,C,A,par}=B;spikes(body,C,A,[[-1,.7,0],[-1,.2,0],[-1,-.3,0]],'#ff8a3a',.4,.16);ballTail(body,[[-.6,.5,0],[-1.2,.35,0],[-1.7,.45,.1],[-2.1,.8,.1]],.36,.1,[F,'#ffd25a'],8);
 crown(head,TM(HC[0]-.1,HC[1]+.52,0,0,0,.1),.34,'#ff3b6b','#fff0a0');capeAt(B,'#e83a5a',1.1);coll35(body,B,'#fff4b8',12,.55,.5);on(body,sph(.2,.5,1,1,12),'#4ac8ff',C,A,[1,.3,0],.04,{glow:.4});{const a=B.hand(-1),m=staffOut(a,a.hp,1.9,GOLD);a.add(sph(.28,1,1,1,14),'#ff5ab8',m(TM(0,1.65,0)),{glow:.4});a.add(tor(.32,.06,TAU,6,18),GOLD,m(TM(0,1.65,0)))}{const a=B.hand(1),p=a.hp;a.add(cyC(.3,.3,.1,18).rotateZ(PI/2),'#ffe04a',TM(p[0]+.16,p[1]+.1,p[2]))}twinkles(R,par,[[1,3.2,-.9],[-.6,3.1,.9],[1.3,1.9,1]]);return B.done(3.2)};
/* 95 海盜鯊魚王（魔王） */
G[95]=function(root,pivot,R){const F='#5a86b8',B=biped(root,pivot,R,{c:'#c8303a',c2:'#ffd23f',belly:false,hc:F,ac:'#2a3a6a',hand:F,fc:'#3a2a24',mz:'none',C:[0,1.05,0],A:[.92,.9,.86],HP:[0,1.6,0],HC:[.16,2.3,0],HA:[.92,.72,.78],ar:.28,er:.16,spread:.52,elev:.3});const {body,head,HC,HA,C,A,par}=B;
 on(head,sph(.7,.4,.55,1.05,16),WH,HC,HA,[1,-.5,0],-.2,{ol:false});on(head,halfDisc(.42,18),'#8a2b3a',HC,HA,[1,-.34,0],.07,{flat:1});for(let i=0;i<7;i++)on(head,coC(.075,.18,5).rotateZ(PI),WH,HC,HA,[1,-.24,(i-3)*.14],.06,{ol:false});head.add(coC(.34,.95,10).scale(1,1,.35),F,TM(HC[0]-.55,HC[1]+.75,0,0,0,.6));
 {const Y=HC[1]+.56,g=new THREE.SphereGeometry(1,20,8,0,TAU,0,PI*.5);g.scale(.6,.52,.62);head.add(g,'#22264a',TM(HC[0]+.1,Y,0,0,0,-.05));const q=new THREE.Shape();q.moveTo(-1.05,.0);q.quadraticCurveTo(-.75,.95,0,1.02);q.quadraticCurveTo(.75,.95,1.05,0);q.quadraticCurveTo(0,.34,-1.05,0);head.add(new THREE.ExtrudeGeometry(q,{depth:.14,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:1}).rotateY(PI/2).scale(1,.85,.9),'#22264a',TM(HC[0]+.42,Y-.02,0,0,0,.12));head.at(sph(.16,.5,1,1,12),WH,HC[0]+.72,Y+.45,0);for(const s of[1,-1]){head.at(sph(.045,1,1,1,6),INK,HC[0]+.8,Y+.48,s*.06,{ol:false});head.add(cyC(.035,.035,.5,6),WH,TM(HC[0]+.68,Y+.26,0,s*.9,0,0),{ol:false})}}
 on(head,sph(.24,.25,1,1,14),INK,HC,HA,[.9,.3,-.5],.07);capeAt(B,'#2a3a6a',1.15);body.add(tor(1,.1,TAU,6,26).rotateX(PI/2).scale(A[0]*1.0,1.2,A[2]*1.0),'#5a3420',TM(0,.78,0));body.add(box(.12,.3,.34),GOLD,TM(A[0]*1.02,.78,0));coll35(body,B,GOLD,12,.6,.62);
 {const a=B.hand(-1);sword(a,a.hp,{len:1.25,tilt:-.35})}{const a=B.hand(1),p=a.hp;a.add(cyC(.16,.2,.22,12),'#8a94a8',TM(p[0],p[1],p[2]));a.add(tor(.2,.055,PI*1.4,6,16),'#dfe6f2',TM(p[0]+.16,p[1]-.28,p[2],0,0,-.6))}return B.done(3.7)};
/* ===== 新年廟會 ===== */
/* 96 年糕師傅熊 */
G[96]=function(root,pivot,R){const F='#c88a5a',B=biped(root,pivot,R,{c:F,c2:'#ffe8d0',ear:'round',ei:'#ffc8a8',mz:'snout',mc:'#ffe8d0',ac:F,hand:'#a86a40',fc:'#a86a40',A:[.8,.76,.74]});const {body,head,HC,HA,C,A,par}=B;ny35(head,HC,HA);on(body,sph(.56,.22,1,1,18),'#e8302a',C,A,[1,-.12,0],-.03);on(body,box(.05,.34,.34),GOLD,C,A,[1,-.08,0],.1,{ol:false},TM(0,0,0,PI/4,0,0));on(body,box(.05,.2,.05),'#c8281e',C,A,[1,-.08,0],.14,{ol:false});on(body,box(.05,.05,.2),'#c8281e',C,A,[1,-.08,0],.14,{ol:false});
 {const a=B.hand(-1),p=a.hp;a.add(cyC(.5,.44,.34,20),'#d8a060',TM(p[0]+.35,p[1]+.1,p[2]-.1));for(let i=0;i<4;i++)a.at(sph(.2,1,.8,1,12),[WH,'#ffc8d4','#fff0b0',WH][i],p[0]+.35+.2*Math.cos(i*1.6),p[1]+.36,p[2]-.1+.2*Math.sin(i*1.6));a.at(sph(.19,1,.8,1,12),'#ffc8d4',p[0]+.35,p[1]+.56,p[2]-.1)}{const a=B.hand(1),m=staffOut(a,a.hp,1.3,'#d8a060',-.08,.42);a.add(cyC(.22,.22,.5,14).rotateZ(PI/2),'#b8783a',m(TM(0,1.0,0)))}return B.done(2.9)};
/* 97 醒獅隊長 */
const lion35=(head,HC,HA,c,c2)=>{for(let i=0;i<14;i++){const a=i/14*TAU;head.at(sph(.24,.7,1,1,10),i%2?WH:c2,HC[0]-.12,HC[1]+.06+Math.cos(a)*.72,Math.sin(a)*.76)}on(head,sph(.5,.5,.36,1.15,16),WH,HC,HA,[1,-.56,0],-.1);on(head,sph(.19,.9,.8,1.2,12),'#ff5a4a',HC,HA,[1,-.12,0],.0);for(const s of[1,-1]){on(head,tor(.2,.055,TAU,6,18).rotateY(PI/2),WH,HC,HA,[1,.24,s*.44],.01);head.at(sph(.17,.8,1,1,10),c,HC[0]-.06,HC[1]+.62,s*.5);head.at(sph(.1,.8,1,1,8),GOLD,HC[0]+.08,HC[1]+.64,s*.52,{ol:false})}head.add(coC(.13,.42,10),GOLD,TM(HC[0]+.24,HC[1]+.72,0,0,0,-.3));head.at(sph(.1,1,1,1,8),'#4ac8ff',HC[0]+.56,HC[1]+.44,0,{glow:.5})};
G[97]=function(root,pivot,R){const F='#ffb02a',B=biped(root,pivot,R,{c:F,c2:'#ff5a3a',hc:F,ac:F,hand:WH,fc:'#e8302a',mz:'none',blush:false,HA:[.7,.62,.68],er:.15,elev:.24,spread:.44});const {body,head,HC,HA,C,A,par}=B;lion35(head,HC,HA,F,'#ff5a3a');for(let j=0;j<3;j++)for(let i=0;i<9;i++){const a=i/9*TAU+j*.35;body.at(sph(.17,.8,.7,1,8),['#e8302a',WH,GOLD][(i+j)%3],Math.cos(a)*(.7-.04*j),1.1-j*.3,Math.sin(a)*(.66-.04*j),{ol:false})}
 {const a=B.hand(-1),p=a.hp;staffOut(a,p,1,'#2aa868');for(let i=0;i<5;i++)a.at(sph(.2,1.2,.7,1,8),i%2?'#4ac86a':'#7ae07a',p[0]+.2+.14*Math.cos(i*1.3),p[1]+.85+.12*(i%2),p[2]-.4+.16*Math.sin(i*1.3))}ballTail(body,[[-.6,.6,0],[-1,.8,0],[-1.2,1.3,0]],.14,.26,[GOLD,'#e8302a'],5);return B.done(3.1)};
/* 98 舞龍大頭寶寶 */
G[98]=function(root,pivot,R){const S='#ffe0c8',B=biped(root,pivot,R,{c:'#e8302a',c2:GOLD,hc:S,ac:'#e8302a',hand:S,fc:'#3a2a24',mz:'none',HC:[.1,2.05,0],HA:[.84,.76,.82],HP:[0,1.35,0],er:.14,bl:'#ff7a8a'});const {body,head,HC,HA,C,A,par}=B;openMouth(head,HC,HA,[1,-.42,0],.17);for(const s of[1,-1]){head.at(sph(.3,1,1,1,12),INK,HC[0]-.1,HC[1]+.62,s*.56);head.add(tor(.2,.07,TAU,6,14).rotateX(PI/2),'#ffd23f',TM(HC[0]-.08,HC[1]+.44,s*.52,s*.5,0,0))}head.at(sph(.4,1,.5,1,12),INK,HC[0]-.02,HC[1]+.68,0);on(head,sph(.07,.5,1,1,8),'#e8302a',HC,HA,[1,.42,0],.01,{ol:false});
 for(const y of[.35,0,-.35])on(body,sph(.09,.6,1,1,8),GOLD,C,A,[1,y,0],.02);{const a=B.hand(-1),p=a.hp,m=staffOut(a,p,1.7,'#8a2a1a');a.add(sph(.4,1.2,1,1,16),'#ffc02a',m(TM(0,1.65,0)));a.add(sph(.28,1,.6,1.1,12),'#ffe08a',m(TM(.38,1.5,0)));for(const s of[1,-1]){a.add(coC(.09,.44,8),WH,m(TM(-.1,2.05,s*.2,s*.3,0,.3)));a.add(sph(.1,1,1.2,1,8),WH,m(TM(.3,1.82,s*.2)),{ol:false});a.add(sph(.055,1,1.2,1,6),INK,m(TM(.38,1.82,s*.2)),{ol:false})}a.add(sph(.26,.8,1,1,10),'#e8302a',m(TM(-.42,1.7,0)))}return B.done(3.1)};
/* 99 燈籠貓老闆 */
G[99]=function(root,pivot,R){const F='#fff4e4',B=biped(root,pivot,R,{c:F,c2:WH,hc:F,ac:F,hand:F,fc:F,ear:'pointy',ei:'#ff9ab0',mz:'cat',HA:[.7,.6,.68]});const {body,head,HC,HA,C,A,par}=B;on(head,sph(.3,.3,1,1,12),'#ffa84a',HC,HA,[.3,.75,.6],-.02,{ol:false});on(head,sph(.24,.3,1,1,12),'#5a4440',HC,HA,[.3,.8,-.6],-.02,{ol:false});body.add(tor(.52,.1,TAU,6,24).rotateX(PI/2),'#e8302a',TM(.04,C[1]+.52,0));body.at(sph(.16,1,1,1,12),GOLD,.6,C[1]+.42,0);on(body,sph(.34,.3,1.25,.8,14),GOLD,C,A,[1,-.3,.0],.0);on(body,box(.05,.3,.05),'#c87a1a',C,A,[1,-.3,0],.1,{ol:false});
 {const a=B.hand(-1),m=staffOut(a,a.hp,1.5,'#8a5a34');const p=a.hp;lan35(a,p[0]+.5,p[1]+.75,p[2]-.45,'#ff4a2a',.36);a.add(cyC(.025,.025,.5,5),DK,TM(p[0]+.4,p[1]+1.25,p[2]-.45,0,0,.3),{ol:false})}{const a=B.hand(1),p=a.hp;a.at(sph(.2,1,1.2,1,12),F,p[0]+.05,p[1]+.55,p[2]);a.at(sph(.17,1,1,1,12),F,p[0]+.1,p[1]+.85,p[2])}ballTail(body,[[-.6,.5,0],[-1.1,.7,.1],[-1.2,1.3,.1]],.13,.16,[F,'#ffa84a'],6);return B.done(2.9)};
/* 100 煙火海豹 */
G[100]=function(root,pivot,R){const F='#8a94d8',B=biped(root,pivot,R,{c:F,c2:'#f0f0ff',bc:'#f0f0ff',ac:F,hand:F,fc:F,mz:'snout',mc:'#f0f0ff',A:[.84,.8,.76],HA:[.68,.6,.66]});const {body,head,HC,HA,C,A,par}=B;ny35(head,HC,HA,'#5a3ab8');body.at(sph(.34,1.7,.4,1,12),F,-1,.3,.3);body.at(sph(.34,1.7,.4,1,12),F,-1,.3,-.3);body.add(tor(.52,.1,TAU,6,24).rotateX(PI/2),'#ffd23f',TM(.04,C[1]+.56,0));
 for(const s of[1,-1]){const a=B.hand(s),p=a.hp;a.add(cyC(.14,.14,.9,12),s<0?'#e8302a':'#3a8aff',TM(p[0]+.16,p[1]+.45,p[2],0,0,-.15));a.add(coC(.2,.36,12),'#ffd23f',TM(p[0]+.24,p[1]+1.06,p[2],0,0,-.15));for(const y of[.2,.6])a.add(tor(.15,.035,TAU,5,14).rotateX(PI/2),WH,TM(p[0]+.13+y*.1,p[1]+.05+y,p[2]),{ol:false})}twinkles(R,par,[[1.1,3,-1.1,'#ff8ad8'],[.9,3.3,1,'#8ae8ff'],[-.4,3.5,0,'#ffe04a'],[1.6,2.4,0,'#a8ff9a']]);return B.done(3.1)};
/* 101 大年獸（魔王） */
G[101]=function(root,pivot,R){const F='#e03a68',B=quad(root,pivot,R,{c:F,c2:'#ffd8a0',lc:F,hoof:'#ffd23f',C:[-.2,1.15,0],A:[1.15,.78,.8],HP:[.6,1.5,0],HC:[1.0,2.05,0],HA:[.86,.78,.82],neck:false,snout:false,er:.19,spread:.5,elev:.25});const {body,head,C,A,HC,HA,par}=B;
 on(head,sph(.6,.45,.62,1.15,18),'#ffd8a0',HC,HA,[1,-.38,0],-.12);on(head,halfDisc(.42,18),'#7a1a2a',HC,HA,[1,-.42,0],.16,{flat:1});for(let i=0;i<5;i++)on(head,coC(i===0||i===4?.1:.07,i===0||i===4?.34:.17,6).rotateZ(PI),WH,HC,HA,[1,-.34,(i-2)*.22],.15,{ol:false});on(head,sph(.2,.9,.8,1.3,12),'#8a1a3a',HC,HA,[1,-.06,0],.1);
 for(const s of[1,-1]){head.add(box(.12,.16,.46),'#ffd23f',TM(HC[0]+.68,HC[1]+.58,s*.38,s*.4,0,.3));head.add(tube([[HC[0]-.1,HC[1]+.6,s*.5],[HC[0]-.2,HC[1]+1.15,s*.8],[HC[0]+.12,HC[1]+1.5,s*.86]],.15,12,8),'#ffd23f',TM());head.add(coC(.15,.36,8),'#fff0a8',TM(HC[0]+.2,HC[1]+1.62,s*.87,0,0,-.5))}
 for(let i=0;i<16;i++){const a=i/16*TAU,r=.92;head.at(sph(.34,.9,1,1,10),['#ff8a2a','#ffd23f','#ff5a3a'][i%3],HC[0]-.34,HC[1]+Math.cos(a)*r,Math.sin(a)*r)}for(let i=0;i<5;i++)body.add(coC(.2,.55,8),i%2?'#ffd23f':'#ff8a2a',TM(.2-i*.36,1.95-.05*i,0,0,0,.2+.1*i));for(let i=0;i<7;i++)on(body,sph(.16,.35,1,1,10),'#ff7a9a',C,A,[Math.cos(i*2)*.5,.5,i%2?.8:-.8],-.03,{ol:false});
 const tl=Node(par,[-1.2,1.3,0]);tl.add(tube([[-1.15,1.25,0],[-1.7,1.5,0],[-1.85,2.1,0]],.17,12,8),F,TM());for(let i=0;i<5;i++)tl.at(sph(.26,1,1,1,10),['#ffd23f','#ff8a2a','#ff5a3a'][i%3],-1.85+Math.cos(i*1.3)*.2,2.3+.1*i,Math.sin(i*1.3)*.2);tl.build();R.tail=tl.g;crown(head,TM(HC[0]+.05,HC[1]+.8,0),.3,'#4ae0ff');twinkles(R,par,[[1.6,3.4,-1,'#ffd23f'],[-.6,3,1,'#ff8a5a']]);return B.done(3.9)};
/* 無盡塔：老朋友帶著星光回來了 */
[66,70,62,76,73,53].forEach((b,i)=>{const src=()=>G[b];G[102+i]=function(root,pivot,R){const f=src(),top=f(root,pivot,R);const par=root;twinkles(R,par,[[1.1,3,-1.2,'#ffe88a'],[-.9,3.2,.9,'#c8e8ff'],[.3,3.9,-.3,'#ffffff'],[1.3,1.7,1.2,'#ffc8f4']]);const h=halo(['rgba(200,230,255,.55)','rgba(255,190,230,.55)','rgba(190,180,255,.55)','rgba(255,170,110,.55)','rgba(160,160,255,.6)','rgba(255,220,120,.65)'][i],4.6);h.position.set(-.6,1.9,0);par.add(h);addEx(R,(dt,t)=>{h.material.opacity=.45+.2*Math.sin(t*2)});return top}});
/* 暗色生態域：腳下加柔光圈，讓輪廓跳出來 */
const POOL={22:'#bff8ff',24:'#e8f0ff',26:'#ffd0f4',27:'#d8c8ff',32:'#ffd08a',39:'#fff0b0',50:'#bff6ff',52:'#9ff6ff',59:'#b8c8ff',64:'#ffd89a',72:'#c8b8ff',75:'#d8c8ff',76:'#ffd0a0',77:'#ffb8e8',87:'#e8a8ff',88:'#ffb0c8',89:'#ffb8e8',99:'#ffb0a0',100:'#c8b8ff',101:'#ffb080',106:'#b8b8ff',107:'#ffe0a0'};
for(let bi=12;bi<SE.NB;bi++){if(!G[bi])continue;BUILD[bi]=G[bi];if(POOL[bi])G[bi].pool=POOL[bi]}
})();
