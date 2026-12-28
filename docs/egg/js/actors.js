/* 偷蛋小英雄 3D — actors.js（玩家與 12 隻守衛）
   SE.actors = { makePlayer(), makeGuard(bi) }
   回傳物件：.group（原點在腳底中心，面向 +X）、.update(dt,t,state)；玩家另有 .eggAnchor（頭頂上方，蛋的底部掛這裡）。
   畫風：圓潤玩具風、MeshToon 平滑色塊、黑色描邊（inverted hull，沿法線外推固定厚度）。
   效能：每個「會動的部位」把所有小零件合併成一個 mesh（頂點色），描邊也合併成一個 → 每隻角色約 15~25 個 draw call。 */
(function(){
const SE=window.SE=window.SE||{};
const PI=Math.PI,TAU=PI*2;

/* ---------- 共用材質 ---------- */
let GRAD=null;
function grad(){if(GRAD)return GRAD;const d=new Uint8Array([105,105,105,255,175,175,175,255,228,228,228,255,255,255,255,255]);
 GRAD=new THREE.DataTexture(d,4,1,THREE.RGBAFormat);GRAD.minFilter=GRAD.magFilter=THREE.NearestFilter;GRAD.generateMipmaps=false;GRAD.needsUpdate=true;return GRAD}
let TOON=null,GLOW=null,FLAT=null;const OLM={};
function toonMat(){return TOON||(TOON=new THREE.MeshToonMaterial({color:0xffffff,vertexColors:true,gradientMap:grad()}))}
function glowMat(){return GLOW||(GLOW=new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true}))}
function flatMat(){return FLAT||(FLAT=new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true}))}
function outlineMat(w){const k=w.toFixed(3);if(OLM[k])return OLM[k];
 const m=new THREE.ShaderMaterial({uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{ow:{value:w}}]),fog:true,side:THREE.BackSide,
  vertexShader:'uniform float ow;\n#include <fog_pars_vertex>\nvoid main(){vec4 mvPosition=modelViewMatrix*vec4(position+normal*ow,1.0);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
  fragmentShader:'#include <fog_pars_fragment>\nvoid main(){gl_FragColor=vec4(0.25,0.14,0.07,1.0);\n#include <fog_fragment>\n}'});
 return OLM[k]=m}

/* ---------- 幾何小工具 ---------- */
const SEG=16;let DET=1;   // DET：細節倍率（守衛建模時調低，控制三角面數）
function sph(r,sx=1,sy=1,sz=1,seg=SEG){seg=Math.max(6,Math.round(seg*DET));const g=new THREE.SphereGeometry(r,seg,Math.max(6,seg*.7|0));if(sx!==1||sy!==1||sz!==1)g.scale(sx,sy,sz);return g}
function cone(r,h,seg=12){const g=new THREE.ConeGeometry(r,h,seg,1);g.translate(0,h/2,0);return g}   // 底在 0，尖端朝 +Y
function cyl(r1,r2,h,seg=12){const g=new THREE.CylinderGeometry(r2,r1,h,seg,1);g.translate(0,h/2,0);return g}
function tube(pts,r,seg=16,rs=8){return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2]))),seg,r,rs,false)}
function arc(r,tb,a=PI){return new THREE.TorusGeometry(r,tb,6,14,a)}
function starGeo(R,r,d){const s=new THREE.Shape();for(let i=0;i<10;i++){const a=PI/2+i*PI/5,q=i%2?r:R;i?s.lineTo(Math.cos(a)*q,Math.sin(a)*q):s.moveTo(Math.cos(a)*q,Math.sin(a)*q)}
 const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false});g.translate(0,0,-d/2);return g}
const _q=new THREE.Quaternion(),_e=new THREE.Euler(),_v=new THREE.Vector3(),_s=new THREE.Vector3();
function TM(x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1){_e.set(rx,ry,rz);_q.setFromEuler(_e);return new THREE.Matrix4().compose(_v.set(x,y,z),_q,_s.set(s,s,s))}
/* 把一個面朝 +X 的小零件貼到「方向 dir 的表面」：回傳讓 +X 對齊 dir 的矩陣 */
function faceTo(pos,dir,s=1){const d=new THREE.Vector3(dir[0],dir[1],dir[2]).normalize();_q.setFromUnitVectors(new THREE.Vector3(1,0,0),d);return new THREE.Matrix4().compose(new THREE.Vector3(pos[0],pos[1],pos[2]),_q.clone(),_s.set(s,s,s))}
/* 橢球表面上某方向的點與法線 */
function onEll(c,a,dir,push=0){const d=new THREE.Vector3(dir[0],dir[1],dir[2]).normalize();
 const p=new THREE.Vector3(d.x*a[0],d.y*a[1],d.z*a[2]);const n=new THREE.Vector3(p.x/(a[0]*a[0]),p.y/(a[1]*a[1]),p.z/(a[2]*a[2])).normalize();
 p.add(n.clone().multiplyScalar(push));return{p:[c[0]+p.x,c[1]+p.y,c[2]+p.z],n:[n.x,n.y,n.z]}}

function merge(parts){let n=0;const G=parts.map(p=>{const g=p.g.clone();g.applyMatrix4(p.m);if(!g.attributes.normal)g.computeVertexNormals();n+=g.attributes.position.count;return g});
 const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),idx=[];let o=0;
 G.forEach((g,i)=>{const P=g.attributes.position,N=g.attributes.normal,c=parts[i].c,cnt=P.count;
  for(let k=0;k<cnt;k++){pos[(o+k)*3]=P.getX(k);pos[(o+k)*3+1]=P.getY(k);pos[(o+k)*3+2]=P.getZ(k);nor[(o+k)*3]=N.getX(k);nor[(o+k)*3+1]=N.getY(k);nor[(o+k)*3+2]=N.getZ(k);col[(o+k)*3]=c.r;col[(o+k)*3+1]=c.g;col[(o+k)*3+2]=c.b}
  if(g.index){const I=g.index.array;for(let k=0;k<I.length;k++)idx.push(I[k]+o)}else for(let k=0;k<cnt;k++)idx.push(k+o);
  o+=cnt;g.dispose()});
 const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.BufferAttribute(pos,3));out.setAttribute('normal',new THREE.BufferAttribute(nor,3));out.setAttribute('color',new THREE.BufferAttribute(col,3));out.setIndex(idx);out.computeBoundingSphere();return out}

/* 部位（會動的節點）：零件用「模型座標」擺，build 時換成以 pivot 為原點 */
function Node(parent,pivot=[0,0,0],ow=.045){const g=new THREE.Group();g.userData.isNode=1;g.position.set(pivot[0],pivot[1],pivot[2]);parent.add(g);
 const inv=new THREE.Matrix4().makeTranslation(-pivot[0],-pivot[1],-pivot[2]);const L={toon:[],glow:[],flat:[],ol:[]};
 const api={g,
  add(geo,col,m,o={}){const p={g:geo,c:new THREE.Color(col),m:inv.clone().multiply(m||new THREE.Matrix4())};if(o.olOnly){L.ol.push(p);return api}(o.glow?L.glow:o.flat?L.flat:L.toon).push(p);if(o.ol!==false&&!o.flat)L.ol.push(o.olw?Object.assign({},p,{olw:o.olw}):p);return api},
  at(geo,col,x,y,z,o={}){return api.add(geo,col,TM(x,y,z,o.rx||0,o.ry||0,o.rz||0,o.s||1),o)},
  build(){if(L.toon.length)g.add(new THREE.Mesh(merge(L.toon),toonMat()));if(L.glow.length)g.add(new THREE.Mesh(merge(L.glow),glowMat()));if(L.flat.length)g.add(new THREE.Mesh(merge(L.flat),flatMat()));
   if(L.ol.length){const om=new THREE.Mesh(merge(L.ol),outlineMat(ow));om.renderOrder=-1;g.add(om)}
   [L.toon,L.glow,L.flat,L.ol].forEach(a=>a.forEach(p=>p.g.dispose&&0));return api}};
 return api}

/* ---------- 眼睛組（開眼 / 生氣 / 閉眼 三套，切換可見） ----------
   n: Node，c=眼睛中心(兩眼中點，模型座標)，sp=半間距，r=眼白半徑，yaw=眼睛向外轉角，tilt=往上仰角 */
function Eyes(parent,pivot,C,A,elev,spread,r,o={}){const pc=o.pupil||'#1b1b1b',lash=o.lash;
 const ec=onEll(C,A,[1,elev,0]).p;const mk=()=>{const n=Node(parent,ec);if(parent.userData.isNode)n.g.position.set(ec[0]-pivot[0],ec[1]-pivot[1],ec[2]-pivot[2]);return n};const open=mk(),angry=mk(),shut=mk(),sad=mk();
 for(const s of[1,-1]){const e=onEll(C,A,[1,elev,s*spread],r*.12);const F=faceTo(e.p,e.n);const P=(m)=>F.clone().multiply(m);
  for(const [nd,red] of[[open,0],[angry,1]]){
   nd.add(sph(r,.42,red?1.0:1.18,1,16),'#ffffff',P(TM(0,0,0)),{flat:1});
   nd.add(sph(r*.62,.4,red?.95:1.12,1,14),red?'#e3242b':pc,P(TM(r*.2,-r*.08,-s*r*.06)),{flat:1});
   nd.add(sph(r*.2,.5,1,1,10),'#ffffff',P(TM(r*.38,r*.28,-s*r*.12)),{flat:1});
   nd.add(sph(r*.1,.5,1,1,8),'#ffffff',P(TM(r*.36,-r*.28,s*r*.12)),{flat:1});
   nd.add(new THREE.TorusGeometry(r*1.0,r*.09,5,20,PI*2).rotateY(PI/2).scale(1,red?1.0:1.18,1),'#1b1b1b',P(TM(r*.04,0,0)),{flat:1});
   if(red)nd.add(new THREE.BoxGeometry(r*.3,r*.32,r*1.7),'#1b1b1b',P(TM(r*.25,r*1.12,s*r*.1,-s*.55,0,0)),{flat:1});
   if(lash&&!red)for(let k=0;k<3;k++)nd.add(new THREE.BoxGeometry(r*.12,r*.5,r*.12),'#1b1b1b',P(TM(r*.05,r*1.2,s*(r*.35+k*r*.32),s*(.3+k*.35),0,0)),{flat:1});}
  shut.add(arc(r*.62,r*.13).rotateZ(PI).rotateY(PI/2),'#1b1b1b',P(TM(r*.12,r*.1,0)),{flat:1});
  sad.add(new THREE.BoxGeometry(r*.25,r*.22,r*1.3),'#1b1b1b',P(TM(r*.12,r*.15,0,.7,0,0)),{flat:1});
  sad.add(new THREE.BoxGeometry(r*.25,r*.22,r*1.3),'#1b1b1b',P(TM(r*.12,r*.15,0,-.7,0,0)),{flat:1});}
 [open,angry,shut,sad].forEach(n=>n.build());
 let cur='open';const api={set(k){if(k===cur)return;cur=k;open.g.visible=k==='open';angry.g.visible=k==='angry';shut.g.visible=k==='shut';sad.g.visible=k==='dizzy'},
  blink(v){open.g.scale.y=v;angry.g.scale.y=v}};
 api.set('x');api.set('open');return api}

/* ---------- canvas 文字 Sprite / 影子 / 警示圈 ---------- */
function textTex(txt,fill,stroke,px){const cv=document.createElement('canvas'),g=cv.getContext('2d');const f=`900 ${px}px "Arial Rounded MT Bold","PingFang TC","Microsoft JhengHei",sans-serif`;
 g.font=f;const w=Math.ceil(g.measureText(txt).width+px*.5),h=Math.ceil(px*1.35);cv.width=w;cv.height=h;g.font=f;g.textAlign='center';g.textBaseline='middle';
 g.lineJoin='round';g.lineWidth=px*.2;g.strokeStyle=stroke;g.strokeText(txt,w/2,h/2);g.fillStyle=fill;g.fillText(txt,w/2,h/2);
 const t=new THREE.CanvasTexture(cv);t.minFilter=THREE.LinearFilter;return{t,ar:w/h}}
const TEXC={};
function textSprite(txt,fill,stroke,hgt){const k=txt+fill+stroke;const T=TEXC[k]||(TEXC[k]=textTex(txt,fill,stroke,96));
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:T.t,transparent:true,depthWrite:false}));s.scale.set(hgt*T.ar,hgt,1);s.userData.ar=T.ar;s.renderOrder=10;return s}
let SHT=null;
function shadow(r){if(!SHT){const cv=document.createElement('canvas');cv.width=cv.height=64;const g=cv.getContext('2d');const gr=g.createRadialGradient(32,32,2,32,32,31);gr.addColorStop(0,'rgba(0,0,0,.42)');gr.addColorStop(.6,'rgba(0,0,0,.25)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);SHT=new THREE.CanvasTexture(cv)}
 const m=new THREE.Mesh(new THREE.PlaneGeometry(r*2,r*2),new THREE.MeshBasicMaterial({map:SHT,transparent:true,depthWrite:false}));m.rotation.x=-PI/2;m.position.y=.03;m.renderOrder=1;return m}
// 腳下柔和光圈（暗色地面上讓守衛輪廓跳出來）：奶油金色環狀漸層，一般混合
const LPT={};function lightPool(r,col){const T=LPT[col]||(LPT[col]=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=128;const g=cv.getContext('2d');const gr=g.createRadialGradient(64,64,4,64,64,63);
 gr.addColorStop(0,col+'00');gr.addColorStop(.42,col+'38');gr.addColorStop(.72,col+'7a');gr.addColorStop(.84,col+'40');gr.addColorStop(1,col+'00');g.fillStyle=gr;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(cv)})());
 const m=new THREE.Mesh(new THREE.PlaneGeometry(r*2,r*2),new THREE.MeshBasicMaterial({map:T,transparent:true,depthWrite:false}));m.rotation.x=-PI/2;m.position.y=.025;m.renderOrder=0;return m}
function warnRing(r){const g=new THREE.Group();
 const fill=new THREE.Mesh(new THREE.CircleGeometry(r,32),new THREE.MeshBasicMaterial({color:'#ff2a2a',transparent:true,opacity:.18,depthWrite:false}));
 const ring=new THREE.Mesh(new THREE.RingGeometry(r*.8,r,40),new THREE.MeshBasicMaterial({color:'#ff2a2a',transparent:true,opacity:.85,depthWrite:false}));
 const ring2=new THREE.Mesh(new THREE.RingGeometry(r*.9,r,40),new THREE.MeshBasicMaterial({color:'#ffd0d0',transparent:true,opacity:.6,depthWrite:false}));
 [fill,ring,ring2].forEach(m=>{m.rotation.x=-PI/2;m.renderOrder=2;g.add(m)});fill.position.y=.04;ring.position.y=.05;ring2.position.y=.055;g.visible=false;
 g.userData={fill,ring,ring2};return g}

function lerpA(a,b,k){let d=b-a;while(d>PI)d-=TAU;while(d<-PI)d+=TAU;return a+d*k}
/* 左右轉向：+X 朝右，偏 0.45 rad 朝鏡頭（+Z），轉身時經過「正面朝鏡頭」 */
const YAW_R=-.7,YAW_L=-PI+.7;
function yawFor(f){return f<0?YAW_L:YAW_R}
/* 主角：臉更朝鏡頭（俯視鏡頭下看得到表情） */
const PYAW_R=-1.0,PYAW_L=-PI+1.0;
function turn(cur,f,dt,pl){const tg=pl?(f<0?PYAW_L:PYAW_R):yawFor(f);const k=1-Math.exp(-dt*12);return cur+(tg-cur)*k}

/* ---------- R3 新增小工具 ---------- */
/* 非索引幾何（多面體）→ 以位置合併頂點的平滑版，只給描邊用（避免切面描邊裂開） */
function smoothOf(g){const P=g.attributes.position,map={},pos=[],idx=[];
 for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i);const k=Math.round(x*1e4)+','+Math.round(y*1e4)+','+Math.round(z*1e4);
  let j=map[k];if(j===undefined){j=map[k]=pos.length/3;pos.push(x,y,z)}idx.push(j)}
 const o=new THREE.BufferGeometry();o.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));o.setIndex(idx);o.computeVertexNormals();return o}
/* 切面寶石零件：顯示用平面法線，描邊用平滑版 */
function facet(n,geo,col,m,o={}){n.add(geo,col,m,Object.assign({},o,{ol:false}));if(o.ol!==false&&!o.glow)n.add(smoothOf(geo),col,m,{olOnly:1});return n}
/* 圓角方塊（超橢球）：機器人用 */
function sqball(sx,sy,sz,p=.42,seg=18){const g=new THREE.SphereGeometry(1,seg,Math.max(8,seg*.7|0)).toNonIndexed();const P=g.attributes.position;
 for(let i=0;i<P.count;i++){const f=c=>Math.sign(c)*Math.pow(Math.abs(c),p);P.setXYZ(i,f(P.getX(i))*sx,f(P.getY(i))*sy,f(P.getZ(i))*sz)}
 const s=smoothOf(g);g.dispose();return s}
/* 光暈 Sprite（加法混合） */
const HALOC={};
function halo(col,size){const T=HALOC[col]||(HALOC[col]=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=64;const g=cv.getContext('2d');const gr=g.createRadialGradient(32,32,1,32,32,31);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,col);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(cv);return t})());
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:T,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));s.scale.set(size,size,1);s.renderOrder=9;return s}
/* 平面圖形（貼在 +X 朝向的表面）：半圓嘴 */
function halfDisc(r,seg=16){return new THREE.CircleGeometry(r,seg,PI,PI).rotateY(PI/2)}
/* 翻面（內襯用）：反轉繞序與法線 */
function flip(g){const I=g.index.array;for(let i=0;i<I.length;i+=3){const t=I[i];I[i]=I[i+2];I[i+2]=t}const N=g.attributes.normal;for(let i=0;i<N.array.length;i++)N.array[i]*=-1;return g}
function disc(r,seg=16){return new THREE.CircleGeometry(r,seg).rotateY(PI/2)}

/* 主角的大眼睛：深咖啡大圓眼＋兩顆白色高光；撞飛時變 > < */
function KidEyes(parent,pp,C,A,elev,spread,r){const nodes=[];
 const mk=(ec)=>{const n=Node(parent,ec);n.g.position.set(ec[0]-pp[0],ec[1]-pp[1],ec[2]-pp[2]);return n};
 const sets={open:[],dizzy:[]};
 for(const s of[1,-1]){const e=onEll(C,A,[1,elev,s*spread],r*.02);const F=faceTo(e.p,e.n);const P=m=>F.clone().multiply(m);
  const o=mk(e.p),d=mk(e.p);
  o.add(sph(r,.38,1.3,1,10),'#2a160d',P(TM()),{flat:1});
  o.add(sph(r*.72,.3,.6,.84,8),'#7a4420',P(TM(r*.16,-r*.5,0)),{flat:1});
  o.add(sph(r*.36,.4,1.15,1,6),'#ffffff',P(TM(r*.32,r*.45,r*.26)),{flat:1});
  o.add(sph(r*.16,.4,1,1,6),'#ffffff',P(TM(r*.3,-r*.55,-r*.28)),{flat:1});
  
  // > <：尖端朝內
  const h=r*.62,w=r*.95,tz=-s*w*.5;
  for(const up of[1,-1]){const a=Math.atan2(-up*h,s*w);d.add(new THREE.BoxGeometry(r*.3,r*.3,Math.hypot(h,w)),'#2a160d',P(TM(r*.1,up*h*.5,tz+s*w*.5,a,0,0)),{flat:1})}
  o.build();d.build();sets.open.push(o);sets.dizzy.push(d)}
 let cur='';const api={set(k){if(k===cur)return;cur=k;sets.open.forEach(n=>n.g.visible=k==='open');sets.dizzy.forEach(n=>n.g.visible=k==='dizzy')},
  blink(v){sets.open.forEach(n=>n.g.scale.y=v)}};
 api.set('open');return api}

/* =========================================================
   玩家：小探險家英雄「阿蛋」（原創，R3 重新設計）
   大頭圓身（頭身 1:1）、膚色臉大亮眼腮紅笑嘴、紅橘探險帽＋金星徽章＋小護目鏡、咖啡色瀏海、
   天藍背帶褲＋黃色上衣、白手套、紅色小披風（會飄）、黃色蛋形小背包、深藍小鞋
   ========================================================= */
function makePlayer(pal,ofId){
 const F=ofId&&SE.OFB&&SE.OFB[ofId]||null;   // R32：時裝（造型在 outfits.js）；穿時裝時收起原本的帽子、披風、背包
 const group=new THREE.Group();group.name='player';
 // 美術總監 A：俯視鏡頭下主角太小、臉被帽子擋 → 整體放大 1.2 倍，並朝鏡頭（+Z）微微後仰，讓臉與表情更好讀
 const PS=1.2;group.add(shadow(1.0*PS));
 const lean=new THREE.Group();lean.scale.setScalar(PS);lean.rotation.x=.24;group.add(lean);
 const pivot=new THREE.Group();lean.add(pivot);pivot.rotation.y=PYAW_R;
 const root=new THREE.Group();pivot.add(root);
 const {GLOVE,SKIN,SKIN2,HAT,HAT2,BLUE,BLUE2,SHIRT,HAIR,SHOE,GOLD,CAPE}=Object.assign({SKIN:'#ffdcbf',SKIN2:'#ffc4a0',HAT:'#ff6436',HAT2:'#d9442a',BLUE:'#5cc4ff',BLUE2:'#3a9ee8',SHIRT:'#ffd84a',HAIR:'#8a4a22',SHOE:'#2b3a67',GOLD:'#ffc83a',CAPE:'#ff4a5a',GLOVE:'#ffffff'},pal||{},F?F.pal:{});   // R14：不同玩家換配色
 /* 身體（上衣＋背帶褲） */
 const body=Node(root,[0,0,0],.04);
 const TC=[0,.64,0],TA=[.42,.41,.42];
 body.at(sph(1,TA[0],TA[1],TA[2],14),SHIRT,TC[0],TC[1],TC[2]);
 const pants=new THREE.SphereGeometry(1,14,6,0,TAU,PI*.42,PI*.58);pants.scale(TA[0]*1.025,TA[1]*1.025,TA[2]*1.025);
 body.at(pants,BLUE,TC[0],TC[1],TC[2],{ol:false});
 if(!F){const e=onEll(TC,TA,[1,.12,0],.0);body.add(sph(1,.1,.2,.25,10),BLUE,faceTo(e.p,e.n),{ol:false});      // 胸前護片
  for(const s of[1,-1]){body.add(tube([[.33,.85,s*.17],[.16,1.0,s*.26],[-.18,.98,s*.27],[-.37,.72,s*.2]],.032,8,4),BLUE,TM(),{ol:false});
   const b=onEll(TC,TA,[1,.5,s*.42],.01);body.add(sph(.045,1,1,1,6),GOLD,TM(b.p[0],b.p[1],b.p[2]),{ol:false})}}
 if(!F){// 紅色披風領口＋金色扣子
 body.add(new THREE.TorusGeometry(.27,.06,5,14).rotateX(PI/2),CAPE,TM(-.02,1.0,0),{ol:false});
 body.at(sph(.075,1,1,1,8),GOLD,.27,.98,0);
 // 蛋形小背包（黃色籃子＋編織紋＋露出一顆小蛋）
 body.at(sph(1,.17,.25,.25,12),'#ffc23a',-.56,.64,0);
 body.at(sph(1,.178,.035,.258,8),'#e8961c',-.56,.72,0,{ol:false});
 body.at(sph(1,.178,.035,.258,8),'#e8961c',-.56,.56,0,{ol:false});
 body.at(sph(.12,1,1.25,1,10),'#fff3d6',-.6,.88,.06,{rz:.25});
 body.at(sph(.03,1,1,1,6),'#7ed0a0',-.54,.93,.15,{ol:false});
 body.at(sph(.03,1,1,1,6),'#ff9db0',-.67,.86,.12,{ol:false});
 }
 body.build();

 /* 頭 */
 const HP=[0,1.0,0];const head=Node(root,HP,.045);
 const HC=[.03,1.55,0],HA=[.6,.56,.59];
 head.at(sph(1,HA[0],HA[1],HA[2],18),SKIN,HC[0],HC[1],HC[2]);
 for(const s of[1,-1])head.at(sph(.12,.65,1,.55,6),SKIN,-.02,1.5,s*.58);
 // 後腦頭髮
 const hair=new THREE.SphereGeometry(1,12,7,-PI/2,PI,0,2.05);hair.scale(HA[0]*1.025,HA[1]*1.025,HA[2]*1.025);
 head.at(hair,HAIR,HC[0],HC[1],HC[2],{ol:false});
 // 瀏海三撮
 const hf=new THREE.SphereGeometry(1,12,4,PI/2,PI,0,1.2);hf.scale(HA[0]*1.02,HA[1]*1.02,HA[2]*1.02);head.at(hf,HAIR,HC[0],HC[1],HC[2],{ol:false});
 [[-.26,.37,.3],[0,.33,0],[.26,.37,-.3]].forEach(q=>{const e=onEll(HC,HA,[1,q[1],q[0]],-.03);head.add(sph(.12,.3,1,1.25,8),HAIR,faceTo(e.p,e.n).multiply(TM(0,0,0,q[2],0,0)),{ol:false})});
 // 臉：鼻子、腮紅、張嘴笑（+撞飛時的 O 嘴）
 {const n=onEll(HC,HA,[1,-.16,0],.0);head.add(sph(.05,.7,.8,1,6),SKIN2,faceTo(n.p,n.n),{ol:false});
  for(const s of[1,-1]){const e=onEll(HC,HA,[.85,-.2,s*.64],.0);head.add(sph(.105,.3,.62,1.2,8),'#ff9db0',faceTo(e.p,e.n),{flat:1})}}
 head.build();
 const mouth=Node(head.g,HC,.03),mouthO=Node(head.g,HC,.03);
 [mouth,mouthO].forEach(n=>n.g.position.set(HC[0]-HP[0],HC[1]-HP[1],HC[2]-HP[2]));
 {const m=onEll(HC,HA,[1,-.27,0],.012);const F=faceTo(m.p,m.n);
  mouth.add(halfDisc(.12,12),'#8a2b2b',F.clone().multiply(TM(0,.02,0)),{flat:1});
  mouth.add(disc(.06,12).scale(1,.6,1),'#ff7f8f',F.clone().multiply(TM(.004,-.055,0)),{flat:1});
  mouthO.add(disc(.075,14).scale(1,1.25,1),'#8a2b2b',F.clone().multiply(TM(0,-.02,0)),{flat:1})}
 mouth.build();mouthO.build();mouthO.g.visible=false;
 // 探險帽（帽頂＋帽緣＋帽帶＋金星徽章＋護目鏡）
 const hat=Node(head.g,HC,.045);hat.g.position.set(HC[0]-HP[0],HC[1]-HP[1],HC[2]-HP[2]);hat.g.rotation.z=.26;
 {const D=[HA[0]*1.04,HA[1]*1.02,HA[2]*1.04],T0=1.16;
  const dome=new THREE.SphereGeometry(1,16,6,0,TAU,0,T0);dome.scale(D[0],D[1],D[2]);hat.add(dome,HAT,TM(HC[0],HC[1],HC[2]));
  const by=Math.cos(T0)*D[1],br=Math.sin(T0);
  hat.add(new THREE.CylinderGeometry(1,1,.06,24).scale(D[0]*br+.09,1,D[2]*br+.07),HAT,TM(HC[0]+.04,HC[1]+by-.01,HC[2]));
  hat.add(new THREE.TorusGeometry(1,.05,4,18).rotateX(PI/2).scale(D[0]*Math.sin(1.13)+.005,1,D[2]*Math.sin(1.13)+.005),HAT2,TM(HC[0],HC[1]+Math.cos(1.13)*D[1],HC[2]),{ol:false});
  const sx=HC[0]+D[0]*Math.sin(.98)+.015,sy=HC[1]+Math.cos(.98)*D[1];
  hat.add(starGeo(.165,.08,.03).rotateY(PI/2),'#4a2a12',TM(sx,sy,0,0,0,-.55),{flat:1});
  hat.add(starGeo(.135,.062,.05).rotateY(PI/2),GOLD,TM(sx+.012,sy+.008,0,0,0,-.55),{glow:1,ol:false});
  // 護目鏡帶
    for(const s of[1,-1]){const e=onEll(HC,D,[Math.sin(.62)*Math.cos(.3),Math.cos(.62),s*Math.sin(.62)*Math.sin(.3)],.02);const F=faceTo(e.p,e.n);
   hat.add(new THREE.TorusGeometry(.072,.026,5,12).rotateY(PI/2),'#8a5226',F.clone(),{ol:false});
   hat.add(disc(.064,12),'#6fd0ff',F.clone().multiply(TM(.006,0,0)),{glow:1,ol:false});
   hat.add(disc(.022,6),'#ffffff',F.clone().multiply(TM(.012,.025,.02)),{glow:1,ol:false})}
  {const e=onEll(HC,D,[Math.cos(.0)*Math.sin(.62),Math.cos(.62),0],.02);hat.add(new THREE.BoxGeometry(.03,.025,.08),'#8a5226',faceTo(e.p,e.n),{ol:false})}}
 hat.build();
 // R7：聖誕帽（紅色帽身往後彎、白色毛邊、白毛球；預設隱藏，player.setHat(true) 換上）
 const xhat=Node(head.g,HC,.045);xhat.g.position.set(HC[0]-HP[0],HC[1]-HP[1],HC[2]-HP[2]);xhat.g.rotation.z=.2;xhat.g.visible=false;
 {const XR='#e8323a',XR2='#c42430',D=[HA[0]*1.05,HA[1]*1.03,HA[2]*1.05],T0=1.08;
  const dome=new THREE.SphereGeometry(1,16,6,0,TAU,0,T0);dome.scale(D[0],D[1],D[2]);xhat.add(dome,XR,TM(HC[0],HC[1],HC[2]));
  // 往後彎的帽尖：沿曲線一節一節變細
  const crv=new THREE.CatmullRomCurve3([[-.02,.42,0],[-.08,.66,0],[-.3,.86,0],[-.58,.86,0],[-.76,.66,0]].map(q=>new THREE.Vector3(HC[0]+q[0],HC[1]+q[1],HC[2]+q[2])));
  const N=9,P=crv.getSpacedPoints(N),up=new THREE.Vector3(0,1,0),qq=new THREE.Quaternion();
  for(let i=0;i<N;i++){const a=P[i],b=P[i+1],d=b.clone().sub(a),L=d.length(),r0=.34*(1-i/N*.82),r1=.34*(1-(i+1)/N*.82);
   const g=new THREE.CylinderGeometry(r1,r0,L,12,1,true);g.translate(0,L/2,0);qq.setFromUnitVectors(up,d.clone().normalize());
   xhat.add(g,XR,new THREE.Matrix4().compose(a,qq.clone(),new THREE.Vector3(1,1,1)));xhat.add(sph(r1,1,1,1,10),XR,TM(b.x,b.y,b.z),{ol:false})}
  // 白色毛邊（蓬蓬的：圓環＋一圈小毛球）
  const by=HC[1]+Math.cos(T0)*D[1],br=Math.sin(T0);
  const fur=new THREE.TorusGeometry(1,.12,7,26).rotateX(PI/2);{const p=fur.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=p.getY(i),a=Math.atan2(z,x),k=1+.1*Math.sin(a*11)*Math.sign(y+.001);p.setY(i,y*k)}fur.computeVertexNormals()}
  fur.scale(D[0]*br+.02,1,D[2]*br+.02);xhat.add(fur,'#ffffff',TM(HC[0],by,HC[2]));
  for(let i=0;i<14;i++){const a=i/14*TAU;xhat.add(sph(.085,1,.8,1,8),i%2?'#ffffff':'#f2f6ff',TM(HC[0]+Math.cos(a)*(D[0]*br+.04),by+.03,HC[2]+Math.sin(a)*(D[2]*br+.04)),{ol:false})}
  // 白毛球
  const tip=P[N];const pom=sph(.2,1,1,1,12);{const p=pom.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.07*Math.sin(x*40)*Math.sin(y*37+z*29);p.setXYZ(i,x*k,y*k,z*k)}pom.computeVertexNormals()}
  xhat.add(pom,'#ffffff',TM(tip.x-.02,tip.y-.08,tip.z));
  // 帽身小金星（跟原本探險帽一樣的英雄徽章，換成金色雪花感）
  const sx=HC[0]+D[0]*Math.sin(.52)+.02,sy=HC[1]+Math.cos(.52)*D[1];
  xhat.add(starGeo(.12,.055,.03).rotateY(PI/2),'#4a2a12',TM(sx,sy,0,0,0,-.5),{flat:1});
  xhat.add(starGeo(.095,.042,.05).rotateY(PI/2),GOLD,TM(sx+.012,sy+.006,0,0,0,-.5),{glow:1,ol:false})}
 xhat.build();
 const eyes=KidEyes(head.g,HP,HC,HA,-.04,.37,.115);
 /* 手臂（上衣袖子＋白手套） */
 const arms=[];for(const s of[1,-1]){const a=Node(root,[0,.9,s*.38],.04);
  a.at(sph(.14,1,1,1,8),SHIRT,0,.86,s*.42);a.at(sph(.08,1,1.5,1,8),SKIN,.01,.72,s*.46,{ol:false});
  a.at(sph(.13,1,1,1,8),GLOVE,.02,.58,s*.49);
  a.build();a.s=s;arms.push(a)}
 /* 腳（短褲管＋深藍小鞋＋白鞋底） */
 const feet=[];for(const s of[1,-1]){const f=Node(pivot,[0,0,s*.2],.04);
  f.add(cyl(.12,.13,.24,10),BLUE,TM(0,.14,s*.2),{ol:false});
  f.at(sph(.17,1.4,.72,1.05,12),SHOE,.07,.13,s*.21);f.at(sph(.17,1.42,.24,1.07,8),'#ffffff',.07,.04,s*.21,{ol:false});
  f.build();feet.push(f)}
 /* 紅色英雄披風（脖子後方為軸，走路會飄） */
 const cape=Node(root,[-.28,1.02,0],.035);
 {const sh=(rt,rb,h,y0)=>{const g=new THREE.CylinderGeometry(rt,rb,h,14,3,true,PI*1.2,PI*.6);g.translate(0,y0-h/2,0);return g};
  cape.add(sh(.5,.8,.8,1.04),CAPE,TM(.22,0,0));
  cape.add(flip(sh(.47,.77,.8,1.04)),'#c8303f',TM(.22,0,0),{ol:false});
  cape.add(sh(.805,.815,.05,.27),'#ffc83a',TM(.22,0,0),{ol:false});
  cape.add(starGeo(.12,.055,.03).rotateY(-PI/2),GOLD,TM(-.455,.62,0,0,0,.36),{glow:1,ol:false})}
 cape.build();
 if(F){hat.g.visible=false;cape.g.visible=false}
 /* 蛋掛點（帽子上方） */
 const eggAnchor=new THREE.Object3D();eggAnchor.position.set(0,F?F.top:2.24,0);root.add(eggAnchor);
 // 頭暈星星（被撞飛時）
 const dizzy=new THREE.Group();dizzy.position.y=2.45;root.add(dizzy);dizzy.visible=false;
 {const d=Node(dizzy,[0,0,0]);for(let i=0;i<4;i++){const a=i/4*TAU;d.add(starGeo(.2,.09,.07),i%2?'#ffffff':'#ffe14a',TM(Math.cos(a)*.75,0,Math.sin(a)*.75,-PI/2+.3,0,a),{glow:1,ol:false})}d.build()}
 // 速度線（跑步機快跑）
 const speed=new THREE.Group();group.add(speed);speed.visible=false;
 {const d=Node(speed,[0,0,0]);[[1.5,.45],[1.0,-.35],[.55,.5],[1.85,-.15]].forEach(q=>d.add(new THREE.BoxGeometry(1.0,.06,.06),'#ffffff',TM(-1.5,q[0],q[1]),{flat:1}));d.build()}

 const ofx=F?F.build({root,head:head.g,HP,HC,HA,TC,TA,arms,feet,pivot}):null;
 let ph=0,yaw=PYAW_R,spin=0,blinkT=2,raise=0,mvS=0,knockMax=0,runS=0;
 const P={group,eggAnchor,pivot,root,
  hasHat:false,setHat(on){on=!!on;P.hasHat=on;hat.g.visible=!on&&!F;xhat.g.visible=on&&!F;return P},
  update(dt,t,st={}){dt=Math.min(dt||0,.05);
   const mv=Math.max(0,Math.min(1,st.moving||0)),run=!!st.running,kn=st.knock||0,face=st.face||1;
   mvS+=(mv-mvS)*Math.min(1,dt*10);runS+=((run&&mv>.05?1:0)-runS)*Math.min(1,dt*6);
   ph+=dt*(11+13*runS)*(mv>.05?1:0)*(.4+.6*mv);
   if(kn>0){knockMax=Math.max(knockMax,kn);spin+=dt*14}else{knockMax=0;spin=spin%(TAU);spin+=(0-spin)*Math.min(1,dt*10)}
   yaw=turn(yaw,face,dt,1);pivot.rotation.y=yaw+spin;
   const s1=Math.sin(ph),c2=Math.cos(ph*2);
   if(kn>0){const k=Math.min(1,kn/(knockMax||.7));const hop=Math.abs(Math.sin((knockMax-kn)*9))*1.1*k+.2*k;
    root.position.y=hop;root.rotation.z=Math.sin(t*22)*.25;root.rotation.x=Math.cos(t*19)*.2;root.scale.set(1,1,1);eyes.set('dizzy');dizzy.visible=true;dizzy.rotation.y+=dt*8}
   else{dizzy.visible=false;root.rotation.x*=.8;
    if(mvS>.05){root.position.y=Math.abs(s1)*(.17+.1*runS)*mvS;const q=.06*mvS*c2;root.scale.set(1+q*.5,1-q,1+q*.5);root.rotation.z=-(.06+.12*runS)*mvS+Math.sin(ph)*.03}
    else{root.position.y=0;const b=Math.sin(t*3)*.022;root.scale.set(1-b*.5,1+b,1-b*.5);root.rotation.z*=.85}
    eyes.set('open')}
   mouth.g.visible=kn<=0;mouthO.g.visible=kn>0;
   // 頭：走路輕點、閒置左右晃
   head.g.rotation.z=.34+(kn>0?0:mvS>.05?Math.sin(ph*2)*.035*mvS-.04*runS:Math.sin(t*1.3)*.03);head.g.rotation.x=kn>0?0:mvS>.05?Math.sin(ph)*.04*mvS:Math.sin(t*.9)*.04;
   // 眨眼
   blinkT-=dt;let bl=1;if(blinkT<0){bl=Math.max(.08,Math.abs(blinkT*12-1));if(blinkT<-.17)blinkT=2+Math.random()*2.5}eyes.blink(kn>0?1:bl);
   // 腳步
   feet.forEach((f,i)=>{const p=ph+i*PI;const a=mvS>.05&&kn<=0;f.g.position.x=a?Math.sin(p)*(.28+.08*runS)*mvS:0;f.g.position.y=a?Math.max(0,Math.cos(p))*(.18+.06*runS)*mvS:0;f.g.rotation.z=a?-Math.sin(p)*.4*mvS:0});
   // 手：舉蛋 / 擺手
   raise+=((st.carrying?1:0)-raise)*Math.min(1,dt*12);
   arms.forEach((a,i)=>{const sw=kn>0?Math.sin(t*25+i)*.9:Math.sin(ph+i*PI)*(.6+.3*runS)*mvS;
    a.g.rotation.x=-a.s*(raise*2.75+(kn>0?1.3:0)+(1-raise)*.14);a.g.rotation.z=sw*(1-raise)+(raise?Math.sin(t*6+i)*.05*raise:0);
    const sc=1+raise*.35;a.g.scale.set(1,sc,1)});
   // 披風：閒置微擺、走路往後飄、快跑大幅飄
   const fl=kn>0?.9+Math.sin(t*20)*.3:.08+.32*mvS+.5*runS+Math.sin(t*(mvS>.05?14+8*runS:2.2))*(.06+.12*mvS+.1*runS);
   cape.g.rotation.z=-fl;cape.g.rotation.x=Math.sin(t*(mvS>.05?9:1.8))*(.03+.06*mvS);cape.g.scale.y=1+.06*runS+Math.sin(t*16)*.03*runS;
   if(ofx)ofx(dt,t,mvS,runS,kn>0,fl);
   speed.visible=runS>.3&&mvS>.3&&kn<=0;if(speed.visible){const d=face<0?-1:1;speed.rotation.y=d<0?PI:0;speed.position.x=-d*((t*7)%1)*.6}
  }};
 return P}

/* =========================================================
   守衛（12 隻：bi 0..11）
   ========================================================= */
function makeGuard(bi){
 bi=Math.max(0,Math.min(BUILD.length-1,bi|0));
 const group=new THREE.Group();group.name='guard'+bi;
 const SC=1.6;
 const ring=warnRing(1.9*SC*.75);group.add(ring);
 const sh=shadow(1.25*SC);group.add(sh);
 let pool=null;const PLC=BUILD[bi].pool||(bi===5?'#ffe08a':bi===9?'#bff8ff':null);if(PLC){pool=lightPool(1.75*SC,PLC);group.add(pool)}
 const scaler=new THREE.Group();scaler.scale.setScalar(SC);group.add(scaler);
 const pivot=new THREE.Group();scaler.add(pivot);pivot.rotation.y=YAW_L;
 const root=new THREE.Group();pivot.add(root);
 const R={legs:[],head:null,wings:[],tail:null,claws:[],fire:null,arms:[],extra:null};
 DET=.8;let top;try{top=BUILD[bi](root,pivot,R)}finally{DET=1}   // 回傳頭頂高度（模型單位）
 // 文字 Sprite
 const zs=[0,1,2].map(i=>{const s=textSprite('Z','#ffffff','#3b5bdb',1.2);group.add(s);return s});
 const bang=textSprite('！','#ff3b3b','#ffffff',2.2);group.add(bang);bang.visible=false;
 const topY=top*SC;
 let yaw=YAW_L,ph=0,prev='',stT=0,blinkT=1.5;
 const G={group,bi,
  update(dt,t,st={}){dt=Math.min(dt||0,.05);const s=st.state||'sleep';const face=st.face||-1;
   if(s!==prev){prev=s;stT=0}stT+=dt;
   const moving=s==='chase'||s==='ret';const fast=s==='chase';
   ph+=dt*(fast?16:moving?9:0);
   yaw=turn(yaw,face,dt);pivot.rotation.y=yaw;
   // 身體動作
   root.rotation.set(0,0,0);root.position.y=0;
   if(s==='sleep'){const b=Math.sin(t*1.7);root.scale.set(1-b*.025,1+b*.045,1-b*.025);root.rotation.z=-.06+Math.sin(t*.85)*.03;R.eyes.set('shut')}
   else if(s==='wake'){const k=Math.max(0,1-stT/.6);const hop=Math.abs(Math.sin(stT*10))*.7*k+(stT<.08?0:0);root.position.y=hop;const q=stT<.1?.15*(1-stT/.1):0;root.scale.set(1+q,1-q*1.4+Math.sin(stT*30)*.03*k,1+q);root.rotation.z=Math.sin(stT*40)*.06*k;R.eyes.set('angry');R.eyes.blink(1)}
   else if(fast){const w=Math.sin(t*18)*.08;root.scale.set(1+w,1-w,1+w);root.position.y=Math.abs(Math.sin(ph))*.28;root.rotation.z=-.16+Math.sin(ph*2)*.05;root.rotation.x=Math.sin(ph)*.08;R.eyes.set('angry');R.eyes.blink(1)}
   else{const w=Math.sin(t*2)*.03;root.scale.set(1+w,1-w,1+w);root.position.y=moving?Math.abs(Math.sin(ph))*.15:0;root.rotation.z=moving?-.06:0;R.eyes.set('open');
    blinkT-=dt;let bl=1;if(blinkT<0){bl=Math.max(.08,Math.abs(blinkT*12-1));if(blinkT<-.17)blinkT=1.5+Math.random()*2.5}R.eyes.blink(bl)}
   // 部位動畫
   const legAmp=moving?(fast?.6:.38):0;
   R.legs.forEach((L,i)=>{const p=ph+(L.ph||0);if(L.mode==='step'){L.g.position.x=L.bx+Math.sin(p)*legAmp*.6;L.g.position.y=L.by+Math.max(0,Math.cos(p))*legAmp*.35}else{L.g.rotation.z=Math.sin(p)*legAmp*(L.amp||1)}});
   if(R.head){const h=R.head;h.rotation.z=s==='sleep'?-.18+Math.sin(t*1.7)*.04:fast?Math.sin(ph*2)*.08:s==='wake'?.12:Math.sin(t*1.5)*.04;h.rotation.x=fast?Math.sin(ph)*.06:0}
   R.wings.forEach((w,i)=>{const sd=w.s;const f=fast?Math.sin(t*24)*.6:s==='wake'?.6+Math.sin(stT*30)*.3:moving?Math.sin(t*6)*.15:s==='sleep'?Math.sin(t*1.7)*.04:Math.sin(t*2)*.08;w.g.rotation.x=-sd*(f+(w.base||0))});
   if(R.tail){R.tail.rotation.z=(fast?Math.sin(t*14)*.18:s==='sleep'?Math.sin(t*1.2)*.04:Math.sin(t*3)*.08)+(R.tailBase||0);R.tail.rotation.y=fast?Math.cos(t*11)*.12:0}
   R.claws.forEach((c,i)=>{const o=fast?.35+Math.sin(t*16+i)*.35:s==='wake'?.6:s==='sleep'?.08:.2+Math.sin(t*2+i)*.1;c.top.rotation.z=o;c.bot.rotation.z=-o*.6;c.g.rotation.z=fast?Math.sin(ph+i*PI)*.2:s==='wake'?.35:0});
   R.arms.forEach((a,i)=>{a.g.rotation.x=-a.s*(fast?.5+Math.sin(t*18+i*PI)*.35:s==='wake'?1.9:moving?.15:.05);a.g.rotation.z=fast?Math.sin(ph+i*PI)*.5:moving?Math.sin(ph+i*PI)*.3:0});
   if(R.fire){const f=R.fire;const k=s==='sleep'?.75:fast?1.35:1;f.scale.set(k*(1+Math.sin(t*13)*.06),k*(1+Math.sin(t*17)*.14),k*(1+Math.cos(t*11)*.06));f.rotation.z=Math.sin(t*9)*.08}
   if(R.extra)R.extra(dt,t,s,stT);
   if(pool){const k=1+.05*Math.sin(t*2.2);pool.scale.set(k,k,1);pool.material.opacity=s==='chase'?.55:1}
   // Z z z
   zs.forEach((z,i)=>{z.visible=s==='sleep';if(!z.visible)return;const c=((t*.55+i/3)%1);const sz=(.7+c*.9);z.scale.set(sz*z.userData.ar,sz,1);
    z.position.set(.6*SC+c*1.1+Math.sin(c*6+i)*.25,topY+.2+c*2.2,.3);z.material.opacity=c<.15?c/.15:c>.75?(1-c)/.25:1});
   // ！
   bang.visible=s==='wake'||(s==='chase'&&stT<.35);if(bang.visible){const k=Math.min(1,stT/.12);const pop=1+Math.max(0,.45*(1-stT/.25))*Math.sin(Math.min(1,stT/.25)*PI);const h=2.2*k*pop;bang.scale.set(h*bang.userData.ar,h,1);bang.position.set(0,topY+.8+Math.abs(Math.sin(stT*9))*.35,0)}
   // 紅色警示圈
   ring.visible=fast;if(fast){const u=ring.userData,p=(t*2.2)%1;u.ring.scale.setScalar(1+Math.sin(t*12)*.06);u.ring.material.opacity=.65+.3*Math.sin(t*12);u.ring2.scale.setScalar(.5+p*.75);u.ring2.material.opacity=.7*(1-p);u.fill.material.opacity=.14+.1*Math.sin(t*12)}
   sh.scale.setScalar(1-Math.min(.35,root.position.y*.25));
  }};
 return G}

/* ---------- 6 隻守衛造型（模型單位：約與玩家同高，外層再放大 1.6 倍） ---------- */
const BUILD=[
/* 0 公雞將軍 */
function(root,pivot,R){
 const body=Node(root);
 const C=[0,1.05,0],A=[.86,.88,.8];
 body.at(sph(1,A[0],A[1],A[2],22),'#ffffff',C[0],C[1],C[2]);
 body.at(sph(.5,.6,.75,.95,14),'#f2f4f8',.55,.78,0,{ol:false});
 // 雞冠
 [[.18,1.98,.16],[.42,2.06,.19],[.64,1.94,.15],[-.05,1.86,.13]].forEach(q=>body.at(sph(q[2],1,1,.65,12),'#ff4b4b',q[0],q[1],0));
 // 嘴、肉垂
 body.add(cone(.17,.42,12),'#ffa43a',TM(.8,1.32,0,0,0,-PI/2+.15));
 body.at(sph(.09,1,1.7,.8,10),'#ff4b4b',.86,1.02,0);
 // 將軍肩章 + 胸前金星勳章 + 紅色披風領巾
 for(const s of[1,-1]){const e=onEll(C,A,[1,-.2,s*.75],.01);body.add(sph(.15,.3,1,1,12),'#ffb21f',faceTo(e.p,e.n),{});const e2=onEll(C,A,[1,-.2,s*.75],.05);body.add(starGeo(.11,.05,.04).rotateY(PI/2),'#fff1a8',faceTo(e2.p,e2.n),{glow:1,ol:false})}

 // 尾羽（會擺）
 const tail=Node(root,[-.7,1.2,0]);
 [['#3fae5a',-.95,1.9,.55,-.5],['#45a8ff',-1.12,1.75,.2,-.85],['#ff7a2f',-1.15,1.5,-.15,-1.15],['#9b5cff',-1.0,1.25,-.38,-1.45],['#3fae5a',-1.05,1.65,-.05,-1.0]].forEach(f=>tail.at(sph(.16,1,3.0,.55,12),f[0],f[1],f[2],f[3]*.25,{rz:f[4]+.9,rx:f[3]*.6}));
 tail.build();R.tail=tail.g;
 // 翅膀
 for(const s of[1,-1]){const w=Node(root,[-.05,1.25,s*.72]);w.at(sph(.38,1.2,.8,.32,14),'#e4e8f0',-.15,1.0,s*.8,{rz:.35});w.build();w.s=s;R.wings.push(w)}
 // 腳
 for(const s of[1,-1]){const L=Node(pivot,[0,.4,s*.32],.035);L.add(cyl(.06,.06,.4,8),'#ffa43a',TM(0,0,s*.32));
  [[.2,0],[.17,.5],[.17,-.5],[-.12,PI]].forEach(q=>L.at(sph(.06,1,.6,1,8).translate(q[0]*.6,0,0),'#ffa43a',0,.04,s*.32,{ry:q[1]}));L.build();L.ph=s>0?0:PI;R.legs.push(L)}
 body.build();
 R.eyes=Eyes(root,[0,0,0],C,A,.55,.42,.18);
 return 2.15},
/* 1 天鵝女王 */
function(root,pivot,R){
 const body=Node(root);
 body.at(sph(1,1.05,.68,.82,22),'#ffffff',-.15,.82,0);
 body.add(cone(.3,.7,12),'#ffffff',TM(-1.05,1.0,0,0,0,PI/2+.7));
 for(const s of[1,-1]){const w=Node(root,[-.1,1.05,s*.6]);w.at(sph(.5,1.35,.55,.3,16),'#eef2f8',-.4,1.15,s*.72,{rz:-.35});w.at(sph(.25,1.5,.4,.25,10),'#e2e8f2',-.95,1.42,s*.66,{rz:-.6});w.build();w.s=s;w.base=-.05;R.wings.push(w)}
 // 腳蹼
 for(const s of[1,-1]){const L=Node(pivot,[.1,.2,s*.35],.035);L.at(sph(.16,1.5,.35,1.1,10),'#ffa43a',.15,.06,s*.35);L.add(cyl(.06,.06,.2,8),'#ffa43a',TM(.05,.08,s*.35));L.build();L.mode='step';L.bx=.1;L.by=.2;L.ph=s>0?0:PI;R.legs.push(L)}
 // 脖子+頭（會點頭）
 const head=Node(root,[.45,.95,0]);
 head.add(tube([[.38,.9,0],[.75,1.45,0],[.62,2.0,0],[.82,2.42,0]],.17,20,10),'#ffffff',TM());
 head.at(sph(.36,1.12,1,.92,18),'#ffffff',.9,2.55,0);
 head.add(cone(.13,.38,12),'#ffa43a',TM(1.2,2.5,0,0,0,-PI/2-.15));
 head.at(sph(.08,1,1,1,8),'#2a2a2a',1.2,2.56,0,{ol:false});
 // 金色小皇冠
 {const CR=TM(.86,2.84,0,0,0,-.12);const cr=(m)=>CR.clone().multiply(m);
  head.add(cyl(.19,.22,.13,16),'#ffd23f',cr(TM()));
  for(let k=0;k<5;k++){const a=k/5*TAU+.3;head.add(cone(.07,.2,8),'#ffd23f',cr(TM(Math.cos(a)*.17,.1,Math.sin(a)*.17)),{ol:false});head.add(sph(.045,1,1,1,8),'#fff3b0',cr(TM(Math.cos(a)*.17,.32,Math.sin(a)*.17)),{ol:false})}
  head.add(sph(.06,.6,1,1,8),'#ff5aa0',cr(TM(.2,.07,0)),{ol:false});}
 for(const s of[1,-1])head.at(sph(.07,.4,.7,1.1,8),'#ffb6c8',1.12,2.42,s*.22,{flat:1,ry:-s*.6});
 head.build();R.head=head.g;
 body.build();
 R.eyes=Eyes(head.g,[.45,.95,0],[.9,2.55,0],[.36*1.12,.36,.36*.92],.45,.62,.12,{lash:1});
 return 3.2},
/* 2 沙漠蠍王 */
function(root,pivot,R){
 const body=Node(root);const C=[-.05,.62,0],A=[1.0,.42,.72];
 body.at(sph(1,A[0],A[1],A[2],22),'#c8553d',C[0],C[1],C[2]);
 [-.55,-.15,.25].forEach(x=>{const k=Math.sqrt(1-((x-C[0])/A[0])**2)*1.04;body.at(sph(1,.07,A[1]*k,A[2]*k,18),'#8a2f1e',x,C[1]+.02,0,{ol:false})});
 body.at(sph(.5,1,.42,1.2,14),'#e0835f',.15,.4,0,{ol:false});
 body.at(sph(.46,1,.82,1.05,18),'#d9663f',.88,.85,0);   // 頭
 // 王的標誌：額頭金色寶石
 body.at(sph(.09,.6,1,1,10),'#ffd23f',1.27,1.18,0,{ol:false});
 body.build();
 // 腳（左右各三，分兩組交替）
 for(const s of[1,-1])for(let gI=0;gI<2;gI++){const L=Node(pivot,[0,.55,s*.5],.035);
  [-.55,-.1,.35].forEach((x,i)=>{if((i+(s>0?0:1))%2!==gI)return;L.add(tube([[x,.55,s*.5],[x-.05,.6,s*.95],[x-.1,.0,s*1.15]],.07,10,6),'#a8442e',TM());L.at(sph(.08,1,1,1,8),'#8a2f1e',x-.1,.03,s*1.15)});
  L.build();L.ph=gI?PI:0;L.amp=.5;R.legs.push(L)}
 // 大鉗子
 for(const s of[1,-1]){const c=Node(root,[.75,.7,s*.5],.045);
  c.add(tube([[.75,.7,s*.5],[1.1,.78,s*.78],[1.45,.82,s*.75]],.11,10,8),'#c8553d',TM());
  c.at(sph(.3,1.2,.85,.85,16),'#d9663f',1.6,.85,s*.75);c.build();
  const top=Node(c.g,[0,0,0],.04);top.at(sph(.12,2.0,.6,.7,12),'#d9663f',.25,.1,0,{rz:.25});top.build();top.g.position.set(1.75-.75,.9-.7,s*.75-s*.5);
  const bot=Node(c.g,[0,0,0],.04);bot.at(sph(.1,1.8,.5,.6,12),'#c8553d',.22,-.06,0,{rz:-.2});bot.build();bot.g.position.set(1.75-.75,.8-.7,s*.75-s*.5);
  R.claws.push({g:c.g,top:top.g,bot:bot.g})}
 // 尾巴：一節一節彎過頭頂，黃色螫針
 const tail=Node(root,[-.95,.7,0]);
 const P0=new THREE.Vector3(-.95,.7,0),P1=new THREE.Vector3(-2.0,2.2,0),P2=new THREE.Vector3(-.05,2.45,0);const cv=new THREE.QuadraticBezierCurve3(P0,P1,P2);
 for(let i=0;i<6;i++){const p=cv.getPoint(.1+i*.16);const r=.3-i*.03;tail.at(sph(r,1,1,1,14),i%2?'#c8553d':'#b84a33',p.x,p.y,p.z)}
 const end=cv.getPoint(1),tg=cv.getTangent(1);
 tail.add(cone(.15,.45,12),'#ffd23f',new THREE.Matrix4().compose(end,new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(tg.x+.2,tg.y-.9,0).normalize()),new THREE.Vector3(1,1,1)));
 tail.at(sph(.17,1,1,1,12),'#ffd23f',end.x,end.y,end.z);
 tail.build();R.tail=tail.g;
 R.eyes=Eyes(root,[0,0,0],[.88,.85,0],[.46,.46*.82,.46*1.05],.7,.55,.15);
 return 2.7},
/* 3 冰霜雪怪 */
function(root,pivot,R){
 const body=Node(root);const C=[0,1.15,0],A=[.85,.98,.82];
 body.at(sph(1,A[0],A[1],A[2],22),'#f4f8ff',C[0],C[1],C[2]);
 // 毛茸茸：底部一圈與頭頂毛球
 for(let i=0;i<10;i++){const a=i/10*TAU;body.at(sph(.26,1,1,1,10),'#eef4fd',Math.cos(a)*.72,.42+(i%2)*.06,Math.sin(a)*.7)}
 [[.0,2.1,0,.22],[-.2,2.05,.18,.17],[-.15,2.05,-.2,.18],[.2,2.05,.1,.15]].forEach(q=>body.at(sph(q[3],1,1,1,10),'#f4f8ff',q[0],q[1],q[2]));
 // 藍臉
 const f=onEll(C,A,[1,.3,0],-.05);body.add(sph(.6,.25,.62,.82,18),'#9cc3e6',faceTo(f.p,f.n),{ol:false});
 // 嘴 + 小牙
 const m=onEll(C,[A[0]+.06,A[1],A[2]],[1,.0,0],0);body.add(sph(.13,.3,.55,1.4,12),'#4a5d8a',faceTo(m.p,m.n),{flat:1});
 for(const s of[1,-1])body.add(cone(.05,.12,6).rotateZ(PI),'#ffffff',TM(m.p[0]+.03,m.p[1]+.06,s*.1),{flat:1});
 // 灰角
 for(const s of[1,-1])body.add(cone(.14,.5,10),'#aeb6c4',TM(.05,1.98,s*.42,s*.55,0,-.1));
 // 腳
 for(const s of[1,-1]){const L=Node(pivot,[0,.2,s*.4]);L.at(sph(.28,1.35,.55,1,14),'#dfe8f5',.15,.14,s*.4);L.build();L.mode='step';L.bx=0;L.by=.2;L.ph=s>0?0:PI;R.legs.push(L)}
 // 手臂（肩膀為軸）
 for(const s of[1,-1]){const a=Node(root,[0,1.5,s*.78]);a.at(sph(.26,1,1.9,1,14),'#f4f8ff',.05,1.05,s*.95,{rx:s*.15});a.at(sph(.2,1,1,1,12),'#dfe8f5',.08,.62,s*1.0);a.build();a.s=s;R.arms.push(a)}
 body.build();
 R.eyes=Eyes(root,[0,0,0],C,[A[0]+.06,A[1],A[2]],.42,.28,.16,{pupil:'#1d3a6e'});
 return 2.3},
/* 4 熔岩犬 */
function(root,pivot,R){
 const body=Node(root);const C=[-.15,.95,0],A=[.95,.62,.62];
 body.at(sph(1,A[0],A[1],A[2],22),'#c0603e',C[0],C[1],C[2]);
 body.at(sph(.45,.8,.6,.9,14),'#f2a27a',.3,.62,0,{ol:false});
 // 發光裂紋
 const crack=(pts)=>body.add(tube(pts.map(d=>onEll(C,A,d,.005).p),.04,14,5),'#ffd23f',TM(),{glow:1,ol:false});
 crack([[-.6,.6,.6],[-.35,.35,.85],[-.1,.55,.75],[.15,.3,.9]]);crack([[-.6,.6,-.6],[-.35,.35,-.85],[-.1,.55,-.75],[.15,.3,-.9]]);
 crack([[-.85,.2,.4],[-.75,-.1,.6],[-.55,0,.8]]);crack([[-.85,.2,-.4],[-.75,-.1,-.6],[-.55,0,-.8]]);
 crack([[.1,.9,.35],[.25,.75,.5],[.45,.7,.45]]);crack([[.1,.9,-.35],[.25,.75,-.5],[.45,.7,-.45]]);
 body.build();
 // 背上火焰
 const fireG=new THREE.Group();fireG.position.set(-.35,1.45,0);root.add(fireG);R.fire=fireG;
 {const fN=Node(fireG,[0,0,0],.035);[[0,0,0,.3,.72],[-.34,-.06,.2,.22,.55],[-.32,-.06,-.2,.22,.5],[.3,-.08,.05,.2,.45]].forEach(q=>{const M=TM(q[0],q[1],q[2],0,0,.3);fN.add(sph(q[3],1,1,1,14),'#ffb21f',M,{glow:1});fN.add(cone(q[3]*.92,q[4],14),'#ffb21f',M,{glow:1,ol:false});fN.add(sph(q[3]*.6,1,1,1,10),'#ff5a1f',M.clone().multiply(TM(.03,.02,0)),{glow:1,ol:false});fN.add(cone(q[3]*.55,q[4]*.65,10),'#ff5a1f',M.clone().multiply(TM(.03,.02,0)),{glow:1,ol:false});fN.add(sph(q[3]*.3,1,1.3,1,8),'#fff3a0',M.clone().multiply(TM(.03,.02,0)),{glow:1,ol:false})});fN.build()}
 // 頭
 const head=Node(root,[.7,1.25,0]);
 head.at(sph(.52,1,.95,.95,20),'#c96a46',.95,1.5,0);
 head.at(sph(.3,1.1,.7,.85,14),'#f6b48e',1.38,1.34,0);
 head.at(sph(.1,1,.8,1.1,10),'#1d1010',1.68,1.42,0,{ol:false});
 head.add(sph(.08,.5,.6,1.4,8),'#ff8ab0',TM(1.5,1.13,0),{flat:1});
 for(const s of[1,-1])head.add(cone(.17,.45,10),'#8e3a22',TM(.75,1.88,s*.32,s*.5,0,.3));
 head.add(tube([[.95,1.98,0],[1.1,1.9,.08],[1.2,1.95,0]].map(d=>d),.03,8,5),'#ff8a1f',TM(),{glow:1,ol:false});
 head.build();R.head=head.g;
 // 四隻腳（對角交替）
 for(const [x,s,p] of[[.4,1,0],[.4,-1,PI],[-.6,1,PI],[-.6,-1,0]]){const L=Node(pivot,[x,.5,s*.36],.035);L.at(sph(.15,1,2.0,1,12),'#a24a2c',x,.3,s*.36);L.at(sph(.17,1.3,.6,1.1,10),'#7a3420',x+.06,.08,s*.36);L.build();L.ph=p;L.amp=.7;R.legs.push(L)}
 // 尾巴 + 火星尖端
 const tail=Node(root,[-1.0,1.05,0]);tail.add(tube([[-1.0,1.05,0],[-1.35,1.25,0],[-1.45,1.6,0]],.09,10,8),'#c0603e',TM());tail.at(sph(.15,1,1.3,1,12),'#ff8a1f',-1.45,1.68,0,{glow:1});tail.build();R.tail=tail.g;
 R.eyes=Eyes(head.g,[.7,1.25,0],[.95,1.5,0],[.52,.52*.95,.52*.95],.5,.5,.15,{pupil:'#2a0d08'});
 return 2.4},
/* 5 星空龍 */
function(root,pivot,R){
 const body=Node(root);const C=[0,1.0,0],A=[.78,.92,.75];
 body.at(sph(1,A[0],A[1],A[2],22),'#6c60e6',C[0],C[1],C[2]);
 const bl=onEll(C,A,[1,-.2,0],-.03);body.add(sph(.6,.18,.8,.85,16),'#ffd66b',faceTo(bl.p,bl.n),{ol:false});
 {const b2=onEll(C,A,[1,-.05,0],-.01);body.add(sph(.36,.1,.42,.5,12),'#fff1b8',faceTo(b2.p,b2.n),{ol:false})}
 // 星星斑點
 [[-.3,.5,.7],[-.6,.2,-.6],[.1,.75,-.5],[-.7,.55,.15],[-.4,-.2,.8],[.15,.3,.85]].forEach(d=>{const e=onEll(C,A,d,.005);body.add(starGeo(.11,.05,.04).rotateY(PI/2),'#ffe08a',faceTo(e.p,e.n),{glow:1,ol:false})});
 for(const s of[1,-1])body.at(sph(.22,1.35,.6,1,12),'#3b3185',.2,.16,s*.38);
 body.build();
 // 頭
 const head=Node(root,[.3,1.7,0]);
 head.at(sph(.5,1.05,.92,.95,20),'#6c60e6',.4,2.1,0);
 head.at(sph(.3,1.15,.72,.9,14),'#ffd98a',.82,1.95,0);
 for(const s of[1,-1])head.at(sph(.04,1,1,1,6),'#1b1640',1.1,2.02,s*.1,{ol:false});
 for(const s of[1,-1])head.add(cone(.09,.42,10),'#ffe08a',TM(.15,2.48,s*.22,s*.35,0,.45));
 head.at(sph(.08,.5,1,1,8),'#ffe08a',.55,2.56,0,{glow:1,ol:false});
 head.build();R.head=head.g;
 // 紫色翅膀（三片圓弧膜）
 for(const s of[1,-1]){const w=Node(root,[-.3,1.55,s*.5],.04);
  w.add(tube([[-.3,1.55,s*.5],[-.45,2.1,s*.9],[-.6,2.3,s*1.35]],.06,10,6),'#6a5cc4',TM());
  [[-.42,1.95,1.0,.42],[-.55,1.75,1.3,.36],[-.5,1.55,.85,.32]].forEach(q=>w.at(sph(q[3],1.1,.95,.25,14),'#b8a4ff',q[0],q[1],s*q[2],{rx:s*.5}));
  w.build();w.s=s;w.base=.1;R.wings.push(w)}
 // 尾巴
 const tail=Node(root,[-.6,.7,0]);tail.add(tube([[-.6,.7,0],[-1.1,.45,.1],[-1.5,.55,0],[-1.7,.85,-.05]],.15,16,8),'#6c60e6',TM());
 tail.add(cone(.2,.35,4),'#ffd66b',TM(-1.72,.9,-.05,0,0,.4));tail.add(starGeo(.1,.045,.04),'#ffe08a',TM(-1.15,.6,.25,0,-.3,0),{glow:1,ol:false});tail.build();R.tail=tail.g;
 // 星光閃爍
 const tw=[0,1,2].map(i=>{const s=textSprite('✦','#fff6c0','#8f7dff',.5);root.add(s);s.position.set(-.5+i*.5,1.2+i*.5,(i-1)*.9);return s});
 R.extra=(dt,t)=>tw.forEach((s,i)=>{const k=.5+.5*Math.sin(t*3+i*2.1);s.material.opacity=k;const h=.25+.3*k;s.scale.set(h*s.userData.ar,h,1)});
 R.eyes=Eyes(head.g,[.3,1.7,0],[.4,2.1,0],[.5*1.05,.5*.92,.5*.95],.45,.55,.16,{pupil:'#2a1f6e'});
 return 2.7},
/* 6 軟糖熊國王：粉紅軟糖熊、亮晶晶果凍光澤、小皇冠、棒棒糖權杖 */
function(root,pivot,R){
 const PK='#ff7fb6',LT='#ffb8d6',DK='#e0558f',GOLD='#ffc83a';
 const body=Node(root);const C=[0,.85,0],A=[.74,.72,.7];
 body.at(sph(1,A[0],A[1],A[2],22),PK,C[0],C[1],C[2]);
 {const e=onEll(C,A,[1,-.2,0],-.04);body.add(sph(.5,.22,.85,.95,16),LT,faceTo(e.p,e.n),{ol:false})}
 // 果凍光澤（白色亮點＋淡色內光）
 [[.35,.55,.62,.13],[-.2,.72,.6,.09],[.55,.25,-.6,.08]].forEach(q=>{const e=onEll(C,A,[q[0],q[1],q[2]],.0);body.add(sph(q[3],.3,1,.6,10),'#ffffff',faceTo(e.p,e.n),{glow:1,ol:false})});
 {const e=onEll(C,A,[-.3,.2,.9],-.06);body.add(sph(.32,.3,1,.8,12),'#ffc6de',faceTo(e.p,e.n),{glow:1,ol:false})}
 // 尾巴小球
 body.at(sph(.16,1,1,1,10),PK,-.72,.7,0);
 body.build();
 for(const s of[1,-1]){const L=Node(pivot,[0,.2,s*.38],.035);L.at(sph(.27,1.25,.72,1,14),PK,.12,.17,s*.38);L.at(sph(.12,.3,.9,1,10),LT,.44,.17,s*.38,{ol:false});L.build();L.mode='step';L.bx=0;L.by=.2;L.ph=s>0?0:PI;R.legs.push(L)}
 for(const s of[1,-1]){const a=Node(root,[.05,1.15,s*.62]);a.at(sph(.2,1,1.5,1,14),PK,.12,.88,s*.72,{rx:s*.2});
  if(s<0){a.add(cyl(.04,.04,1.25,8),'#fff6fb',TM(.25,.55,s*.82));
   a.add(new THREE.CylinderGeometry(.32,.32,.1,24).rotateX(PI/2),'#ffffff',TM(.25,1.85,s*.82));
   [[.25,'#ff4f9a'],[.17,'#7fd3ff'],[.09,'#ffd84a']].forEach(q=>{for(const z of[1,-1])a.add(new THREE.TorusGeometry(q[0],.04,6,22),q[1],TM(.25,1.85,s*.82+z*.05),{ol:false})});
   for(const z of[1,-1])a.at(sph(.08,1.3,.7,.7,8),'#7fd3ff',.25+z*.1,1.5,s*.82,{rz:z*.6})}
  a.build();a.s=s;R.arms.push(a)}
 // 頭（耳朵、口鼻、皇冠）
 const HP=[0,1.4,0],HC=[.12,1.86,0],HA=[.62,.56,.6];const head=Node(root,HP);
 head.at(sph(1,HA[0],HA[1],HA[2],22),PK,HC[0],HC[1],HC[2]);
 for(const s of[1,-1]){head.at(sph(.2,1,1,.7,12),PK,-.02,2.3,s*.4);head.at(sph(.11,.5,1,1,10),LT,.08,2.3,s*.42,{ol:false})}
 {const e=onEll(HC,HA,[1,-.38,0],-.1);head.add(sph(.26,.7,.66,1.05,14),LT,faceTo(e.p,e.n));
  const n=onEll(HC,HA,[1,-.2,0],.05);head.at(sph(.09,.8,.7,1.1,10),DK,n.p[0]+.02,n.p[1],0,{ol:false});
  const m=onEll(HC,HA,[1,-.45,0],.12);head.add(arc(.1,.022).rotateZ(PI).rotateY(PI/2),'#8a2b4a',faceTo(m.p,m.n),{flat:1});
  for(const s of[1,-1]){const b=onEll(HC,HA,[.8,-.18,s*.66],0);head.add(sph(.1,.3,.6,1.2,10),'#ff4f8a',faceTo(b.p,b.n),{flat:1})}
  const h=onEll(HC,HA,[.5,.6,.55],0);head.add(sph(.1,.3,1,.6,10),'#ffffff',faceTo(h.p,h.n),{glow:1,ol:false})}
 {const CR=TM(.08,2.36,0,0,0,-.12);const cr=m=>CR.clone().multiply(m);
  head.add(cyl(.24,.27,.16,18),GOLD,cr(TM()));
  for(let k=0;k<5;k++){const a=k/5*TAU+.2;head.add(cone(.08,.22,8),GOLD,cr(TM(Math.cos(a)*.24,.14,Math.sin(a)*.24)),{ol:false});head.add(sph(.05,1,1,1,8),'#fff3b0',cr(TM(Math.cos(a)*.24,.38,Math.sin(a)*.24)),{ol:false})}
  head.add(sph(.07,.6,1,1,8),'#ff3b6b',cr(TM(.27,.08,0)),{ol:false});
  for(const s of[1,-1])head.add(sph(.05,.6,1,1,8),'#4fc3ff',cr(TM(.19,.08,s*.18)),{ol:false})}
 head.build();R.head=head.g;
 R.eyes=Eyes(head.g,HP,HC,HA,.12,.42,.13);
 return 2.75},
/* 7 大鯊魚隊長：藍色圓胖鯊魚、船長帽、圓圓的牙齒 */
function(root,pivot,R){
 const BL='#4aa6f2',BL2='#3487d6',WH='#f3fbff',NV='#22407a',GOLD='#ffc83a';
 const body=Node(root);const C=[0,1.05,0],A=[.95,.86,.8];
 body.at(sph(1,A[0],A[1],A[2],24),BL,C[0],C[1],C[2]);
 const BC=[.13,.9,0],BA=[.86,.7,.68];body.at(sph(1,BA[0],BA[1],BA[2],20),WH,BC[0],BC[1],BC[2],{ol:false});
 // 嘴巴＋圓牙齒
 {const m=onEll(BC,BA,[1,.12,0],.0);const F=faceTo(m.p,m.n);body.add(sph(.36,.22,.3,1.15,16),'#7a2440',F,{flat:1});body.add(sph(.2,.2,.18,1.1,12),'#ff8aa6',F.clone().multiply(TM(.03,-.05,0)),{flat:1});
  for(let k=-2;k<=2;k++){const e=onEll(BC,BA,[1,.21,k*.17],.03);body.at(sph(.055,.7,1,1,8),'#ffffff',e.p[0],e.p[1],e.p[2],{flat:1})}
  for(const s of[1,-1]){const b=onEll(C,A,[.82,.0,s*.75],0);body.add(sph(.11,.3,.6,1.2,10),'#ff9db8',faceTo(b.p,b.n),{flat:1})}}
 // 腮（鰓紋）
 for(const s of[1,-1])for(let k=0;k<3;k++){const e=onEll(C,A,[.15-k*.15,-.05,s*1],0);body.add(sph(.035,1,4,1,6).scale(1,1,.6),BL2,faceTo(e.p,e.n).multiply(TM(0,0,0,0,0,0)),{flat:1})}
 // 背鰭
 body.add(cone(.32,.62,12).scale(1,1,.32),BL,TM(-.2,1.75,0,0,0,.5));
 body.build();
 // 側鰭（像翅膀拍動）
 for(const s of[1,-1]){const w=Node(root,[.15,.85,s*.7],.04);w.at(sph(.32,.85,.22,1.25,12),BL,.05,.72,s*.95,{rx:s*.55,rz:-.3});w.build();w.s=s;w.base=0;R.wings.push(w)}
 // 尾鰭
 const tail=Node(root,[-.85,1.0,0]);tail.at(sph(.24,1.25,.95,.7,12),BL,-.98,1.02,0);
 tail.add(cone(.22,.62,10).scale(1,1,.32),BL,TM(-1.1,1.1,0,0,0,.75));tail.add(cone(.2,.5,10).scale(1,1,.32),BL,TM(-1.1,.98,0,0,0,PI-.75));
 tail.build();R.tail=tail.g;
 // 小腳
 for(const s of[1,-1]){const L=Node(pivot,[0,.2,s*.4],.035);L.at(sph(.24,1.3,.7,1,12),BL2,.12,.15,s*.4);L.build();L.mode='step';L.bx=0;L.by=.2;L.ph=s>0?0:PI;R.legs.push(L)}
 // 船長帽（隨頭晃 → 掛在 root 上的帽子節點）
 const hat=Node(root,[.0,1.85,0]);
 {const HT=TM(.05,1.82,0,0,0,-.12);const h=m=>HT.clone().multiply(m);
  hat.add(cyl(.5,.42,.26,22),WH,h(TM()));
  hat.add(cyl(.43,.425,.1,22),NV,h(TM(0,.02,0)),{ol:false});
  hat.add(sph(.55,1,.22,1,20),WH,h(TM(0,.3,0)));
  hat.add(sph(.32,1.05,.16,1.35,14),NV,h(TM(.4,.03,0)));
  // 金色船錨
  const AN=h(TM(.5,.16,0));const an=m=>AN.clone().multiply(m);
  hat.add(new THREE.TorusGeometry(.035,.014,6,12).rotateY(PI/2),GOLD,an(TM(0,.09,0)),{glow:1,ol:false});
  hat.add(new THREE.BoxGeometry(.025,.17,.028),GOLD,an(TM(0,-.01,0)),{glow:1,ol:false});
  hat.add(new THREE.BoxGeometry(.025,.025,.1),GOLD,an(TM(0,.04,0)),{glow:1,ol:false});
  hat.add(new THREE.TorusGeometry(.065,.016,6,14,PI).rotateZ(PI).rotateY(PI/2),GOLD,an(TM(0,-.04,0)),{glow:1,ol:false})}
 hat.build();R.head=hat.g;
 R.eyes=Eyes(root,[0,0,0],C,A,.32,.48,.16);
 return 2.45},
/* 8 雲朵巨人：白雲身體、灰雲眉毛、手拿小閃電 */
function(root,pivot,R){
 const W='#ffffff',W2='#e2ecf8',G='#7f8ca3',Y='#ffd93a';
 const body=Node(root);const C=[0,1.22,0],A=[.84,.8,.8];
 body.at(sph(1,A[0],A[1],A[2],22),W,C[0],C[1],C[2]);
 [[-.5,.75,.45,.38],[.15,.92,-.42,.36],[-.62,.3,-.7,.36],[-.7,.38,.65,.34],[-.85,-.2,0,.4],[.3,.95,.35,.3],[-.25,1,0,.38],[-.35,.6,-.55,.34],[.55,.75,0,.22]].forEach(q=>{const d=new THREE.Vector3(q[0],q[1],q[2]).normalize();body.at(sph(q[3],1,1,1,12),W,C[0]+d.x*A[0]*.82,C[1]+d.y*A[1]*.82,C[2]+d.z*A[2]*.82)});
 for(let i=0;i<9;i++){const a=i/9*TAU+.2;body.at(sph(.3,1,.85,1,12),W2,Math.cos(a)*.66,.58+(i%2)*.05,Math.sin(a)*.64)}
 // 灰雲眉毛（各兩團）
 for(const s of[1,-1])[[.32,.0],[.5,.08]].forEach(q=>{const e=onEll(C,A,[1,.5+q[1]*.6,s*q[0]],.04);body.at(sph(.12,1,.8,1.2,10),G,e.p[0],e.p[1],e.p[2])});
 {const m=onEll(C,A,[1,-.12,0],.01);body.add(arc(.13,.03).rotateZ(PI).rotateY(PI/2),'#5a6a88',faceTo(m.p,m.n),{flat:1});
  for(const s of[1,-1]){const b=onEll(C,A,[.82,-.05,s*.66],0);body.add(sph(.12,.3,.6,1.2,10),'#ffb3c6',faceTo(b.p,b.n),{flat:1})}}
 body.build();
 for(const s of[1,-1]){const L=Node(pivot,[0,.22,s*.38],.035);L.at(sph(.3,1.1,.75,1,12),W2,.08,.2,s*.38);L.build();L.mode='step';L.bx=0;L.by=.22;L.ph=s>0?0:PI;R.legs.push(L)}
 let boltG=null;
 for(const s of[1,-1]){const a=Node(root,[0,1.4,s*.75]);a.at(sph(.25,1,1,1,12),W,.05,1.12,s*.92);a.at(sph(.23,1,1,1,12),W2,.1,.84,s*.98);
  if(s<0){const sh=new THREE.Shape();[[0,.5],[.24,.5],[.08,.12],[.28,.12],[-.12,-.55],[.0,-.05],[-.18,-.05]].forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));
   const bg=new THREE.ExtrudeGeometry(sh,{depth:.1,bevelEnabled:false});bg.translate(0,0,-.05);a.add(bg,Y,TM(.3,1.05,s*1.08,0,0,-.25),{glow:1,ol:false});
   a.add(bg.clone().scale(1.22,1.12,.6),'#b87400',TM(.3,1.05,s*1.08-s*.05,0,0,-.25),{flat:1})}
  a.build();a.s=s;R.arms.push(a);
  if(s<0){boltG=halo('rgba(255,220,60,.8)',1.4);boltG.position.set(.3,1.05-1.4,-1.08+.75);a.g.add(boltG)}}
 R.eyes=Eyes(root,[0,0,0],C,A,.22,.42,.15);
 R.extra=(dt,t,s)=>{const k=s==='chase'?(Math.sin(t*30)>0?1:.4):.55+.25*Math.sin(t*4);boltG.material.opacity=k;boltG.scale.setScalar(1.1+.5*k)};
 return 2.35},
/* 9 水晶石像：紫色水晶塊組成、胸口發光寶石 */
function(root,pivot,R){
 const P1='#a08af5',P2='#c4b2ff',P3='#a8f6ff',P0='#7a66d6';
 const body=Node(root);
 facet(body,new THREE.IcosahedronGeometry(.78,0).scale(1,1.12,.92),P1,TM(0,1.02,0,.2,.3,0));
 facet(body,new THREE.IcosahedronGeometry(.42,0).scale(1,.8,1),P0,TM(-.05,.45,0,.4,0,0));
 for(const s of[1,-1]){facet(body,new THREE.OctahedronGeometry(.3,0).scale(.6,1.5,.6),P3,TM(-.05,1.78,s*.58,s*.45,0,.1));facet(body,new THREE.OctahedronGeometry(.18,0).scale(.6,1.5,.6),P2,TM(-.3,1.62,s*.4,s*.25,0,.35))}
 facet(body,new THREE.OctahedronGeometry(.2,0).scale(.6,1.6,.6),P3,TM(-.55,1.4,0,0,0,.7));
 // 胸口寶石（發光）
 const gem=Node(root,[.74,1.12,0],.035);
 gem.add(new THREE.OctahedronGeometry(.2,0).scale(.55,1.2,1),'#ff6fd8',TM(.74,1.12,0),{glow:1});
 gem.add(new THREE.OctahedronGeometry(.1,0).scale(.55,1.2,1),'#ffe0f6',TM(.79,1.15,.02),{glow:1,ol:false});
 gem.build();
 const gh=halo('rgba(255,110,220,.85)',1.3);gh.position.set(.88,1.12,0);root.add(gh);
 body.build();
 for(const s of[1,-1]){const L=Node(pivot,[0,.4,s*.38],.035);facet(L,new THREE.IcosahedronGeometry(.27,0).scale(1.15,.85,1),P0,TM(.08,.2,s*.38));L.build();L.mode='step';L.bx=0;L.by=.4;L.ph=s>0?0:PI;R.legs.push(L)}
 for(const s of[1,-1]){const a=Node(root,[0,1.5,s*.76]);facet(a,new THREE.OctahedronGeometry(.3,0).scale(.7,1.3,.7),P1,TM(.02,1.18,s*.9));facet(a,new THREE.IcosahedronGeometry(.25,0),P2,TM(.05,.74,s*.95,.5,.3,0));a.build();a.s=s;R.arms.push(a)}
 // 頭（圓一點的寶石塊）＋頭頂水晶
 const HP=[.05,1.75,0],HC=[.12,2.12,0];const head=Node(root,HP);
 facet(head,new THREE.IcosahedronGeometry(.46,1),P2,TM(HC[0],HC[1],HC[2]));
 facet(head,new THREE.OctahedronGeometry(.18,0).scale(.6,1.7,.6),'#ffd66b',TM(.02,2.62,0,0,0,-.15));
 facet(head,new THREE.OctahedronGeometry(.12,0).scale(.6,1.6,.6),P3,TM(-.08,2.5,.2,.4,0,.1));
 {const m=onEll(HC,[.45,.45,.45],[1,-.42,0],.02);head.add(arc(.09,.022).rotateZ(PI).rotateY(PI/2),'#2d1b5e',faceTo(m.p,m.n),{flat:1});
  for(const s of[1,-1]){const b=onEll(HC,[.45,.45,.45],[.8,-.25,s*.62],.01);head.add(sph(.08,.3,.6,1.2,10),'#ff9be0',faceTo(b.p,b.n),{flat:1})}}
 head.build();R.head=head.g;
 R.eyes=Eyes(head.g,HP,HC,[.45,.45,.45],.08,.45,.12,{pupil:'#2d1b5e'});
 R.extra=(dt,t,s)=>{const sp=s==='chase'?9:s==='sleep'?1.2:3;const k=.5+.5*Math.sin(t*sp);gem.g.scale.setScalar(1+.12*k);gh.material.opacity=.45+.55*k;gh.scale.setScalar(1+.5*k)};
 return 2.85},
/* 10 機器人警長：銀藍方圓機器人、警長星章、頭頂警燈會閃 */
function(root,pivot,R){
 const S1='#8eb2dc',S2='#a8c6ea',S3='#6c8fbf',DK='#435a7c',GOLD='#ffc83a';
 const body=Node(root);
 body.add(sqball(.66,.6,.6),S1,TM(0,1.0,0));
 body.add(sqball(.06,.3,.36,.4,12),S3,TM(.64,1.04,0),{ol:false});
 body.add(starGeo(.22,.1,.03).rotateY(PI/2),'#4a2a12',TM(.7,1.12,.17),{flat:1});
 body.add(starGeo(.185,.085,.05).rotateY(PI/2),GOLD,TM(.72,1.12,.17),{glow:1,ol:false});
 body.at(sph(.035,1,1,1,8),'#4a2a12',.75,1.12,.17,{flat:1});
 ['#ff5a5a','#ffd23f','#5ee07a'].forEach((c,i)=>body.at(sph(.045,.6,1,1,8),c,.705,.98-i*.0,-.08-i*.1,{glow:1,ol:false}));
 body.add(sqball(.69,.07,.62,.42,16),DK,TM(0,.6,0),{ol:false});
 body.at(sph(.06,.6,1,1,8),GOLD,.68,.6,0,{ol:false});
 for(const s of[1,-1])body.add(new THREE.CylinderGeometry(.12,.12,.06,14).rotateX(PI/2),S3,TM(0,1.05,s*.6),{ol:false});
 body.build();
 for(const s of[1,-1]){const L=Node(pivot,[0,.42,s*.32],.035);L.add(cyl(.1,.1,.3,10),S3,TM(0,.12,s*.32));L.add(sqball(.22,.11,.18,.45,12),DK,TM(.07,.09,s*.32));L.build();L.mode='step';L.bx=0;L.by=.42;L.ph=s>0?0:PI;R.legs.push(L)}
 for(const s of[1,-1]){const a=Node(root,[0,1.3,s*.64]);a.at(sph(.15,1,1,1,12),S3,0,1.3,s*.68);a.add(cyl(.075,.075,.42,10),DK,TM(0,.85,s*.72),{ol:false});a.at(sph(.17,1,1,1,12),S2,.02,.8,s*.74);a.build();a.s=s;R.arms.push(a)}
 // 頭（螢幕臉＋耳朵＋警燈）
 const HP=[0,1.55,0],HC=[.05,2.02,0],HA=[.5,.42,.48];const head=Node(root,HP);
 head.add(cyl(.13,.13,.2,10),DK,TM(0,1.55,0),{ol:false});
 head.add(sqball(HA[0],HA[1],HA[2]),S2,TM(HC[0],HC[1],HC[2]));
 head.add(sqball(.05,.3,.37,.4,12),'#1f3b63',TM(.53,2.0,0),{ol:false});
 {const m=[.585,1.84,0];head.add(arc(.09,.02).rotateZ(PI).rotateY(PI/2),'#7fe8ff',TM(m[0],m[1],m[2]),{glow:1,ol:false})}
 for(const s of[1,-1]){head.add(new THREE.CylinderGeometry(.12,.12,.1,14).rotateX(PI/2),S3,TM(.05,2.02,s*.5));head.at(sph(.045,1,1,.6,8),'#7fe8ff',.05,2.02,s*.56,{glow:1,ol:false})}
 head.add(cyl(.17,.17,.08,14),DK,TM(.05,2.42,0));
 for(const z of[1,-1])head.at(sph(.12,1,1.1,1,12),z>0?'#8a2a3a':'#2a3a8a',.05,2.55,z*.1);
 head.build();R.head=head.g;
 const lamps=[['#ff3b4b',1],['#3b7bff',-1]].map(q=>{const n=Node(head.g,HP);n.g.position.set(0,0,0);n.at(sph(.135,1,1.1,1,12),q[0],.05,2.55,q[1]*.1,{glow:1,ol:false});n.build();
  const h=halo(q[1]>0?'rgba(255,60,80,.9)':'rgba(60,120,255,.9)',1.2);h.position.set(.05,2.6-HP[1],q[1]*.12);head.g.add(h);return{n,h}});
 R.eyes=Eyes(head.g,HP,HC,[.585,HA[1],HA[2]],.1,.4,.135);
 R.extra=(dt,t,s)=>{const f=s==='sleep'?0:s==='chase'?7:2.2;const on=f?((t*f)%1<.5?0:1):-1;
  lamps.forEach((l,i)=>{const v=on<0?false:on===i;l.n.g.visible=v;l.h.visible=v;if(v)l.h.scale.setScalar(1+.3*Math.sin(t*30))})};
 return 2.8},
/* 11 彩虹獨角獸王：白色胖獨角獸、彩虹鬃毛、金角、小披風 */
function(root,pivot,R){
 const W='#ffffff',PK='#ffd0e4',GOLD='#ffc83a',RB=['#ff6b6b','#ffa94d','#ffe066','#69db7c','#4dabf7','#b197fc'];
 const body=Node(root);const C=[-.1,1.0,0],A=[.92,.62,.6];
 body.at(sph(1,A[0],A[1],A[2],22),W,C[0],C[1],C[2]);
 // 小披風（蓋在背上）＋金邊＋星星
 const cp=new THREE.SphereGeometry(1,20,7,0,TAU,0,.95);cp.scale(A[0]*1.05,A[1]*1.06,A[2]*1.08);body.add(cp,'#a24bdc',TM(C[0]-.12,C[1],C[2]),{ol:false});
 {const y=Math.cos(.95)*A[1]*1.06,sx=Math.sin(.95)*A[0]*1.05,sz=Math.sin(.95)*A[2]*1.08;body.add(new THREE.TorusGeometry(1,.045,6,36).rotateX(PI/2).scale(sx,1,sz),GOLD,TM(C[0]-.12,C[1]+y,C[2]),{ol:false});
  for(const s of[1,-1]){const e=onEll([C[0]-.12,C[1],C[2]],[A[0]*1.05,A[1]*1.06,A[2]*1.08],[-.1,.75,s*.65],.01);body.add(starGeo(.12,.055,.03).rotateY(PI/2),GOLD,faceTo(e.p,e.n),{glow:1,ol:false})}}
 body.build();
 for(const [x,s,p] of[[.42,1,0],[.42,-1,PI],[-.58,1,PI],[-.58,-1,0]]){const L=Node(pivot,[x,.55,s*.33],.035);L.at(sph(.16,1,2.0,1,12),W,x,.33,s*.33);L.at(sph(.16,1.1,.55,1.05,12),GOLD,x+.03,.08,s*.33);L.build();L.ph=p;L.amp=.6;R.legs.push(L)}
 // 頭＋脖子＋鬃毛＋金角
 const HP=[.55,1.3,0],HC=[.95,1.86,0],HA=[.5,.46,.44];const head=Node(root,HP);
 head.at(sph(.34,1,1.35,1,16),W,.68,1.45,0,{rz:-.45});
 head.at(sph(1,HA[0],HA[1],HA[2],20),W,HC[0],HC[1],HC[2]);
 head.at(sph(.3,1.05,.8,.95,14),'#fff0f6',1.36,1.7,0);
 for(const s of[1,-1])head.at(sph(.04,1,1,1,6),'#e07aa6',1.65,1.76,s*.1,{ol:false});
 {const m=onEll([1.36,1.7,0],[.315,.24,.285],[.75,-.6,0],.01);head.add(arc(.08,.018).rotateZ(PI).rotateY(PI/2),'#a04a6a',faceTo(m.p,m.n),{flat:1})}
 for(const s of[1,-1]){const b=onEll(HC,HA,[.75,-.3,s*.66],0);head.add(sph(.08,.3,.6,1.2,10),'#ff9ec4',faceTo(b.p,b.n),{flat:1})}
 for(const s of[1,-1]){head.add(cone(.11,.32,10),W,TM(.78,2.22,s*.24,s*.35,0,.25));head.add(cone(.055,.2,8),PK,TM(.81,2.24,s*.25,s*.35,0,.25),{ol:false})}
 head.add(cone(.1,.6,12),GOLD,TM(1.08,2.18,0,0,0,-.4));
 for(let k=0;k<3;k++){const u=.12+k*.15;head.add(new THREE.TorusGeometry(.1*(1-u/.6)+.012,.018,5,14).rotateX(PI/2),'#fff1a8',TM(1.08+Math.sin(.4)*u,2.18+Math.cos(.4)*u,0,0,0,-.4),{ol:false})}
 // 彩虹鬃毛（頭頂到脖子後）
 const cv=new THREE.QuadraticBezierCurve3(new THREE.Vector3(.88,2.36,0),new THREE.Vector3(.28,2.42,0),new THREE.Vector3(.24,1.4,0));
 RB.forEach((c,i)=>{const p=cv.getPoint(i/5);head.at(sph(.2-i*.008,1,1,1,12),c,p.x,p.y,(i%2?.07:-.07))});
 head.at(sph(.11,1,1,1,10),RB[0],1.12,2.12,.14);head.at(sph(.1,1,1,1,10),RB[4],1.14,2.08,-.14);
 head.build();R.head=head.g;
 // 彩虹尾巴
 const tail=Node(root,[-.95,1.15,0]);const tc=new THREE.QuadraticBezierCurve3(new THREE.Vector3(-1.0,1.25,0),new THREE.Vector3(-1.55,1.6,0),new THREE.Vector3(-1.5,.85,0));
 RB.forEach((c,i)=>{const p=tc.getPoint(i/5);tail.at(sph(.19-i*.015,1,1,1,12),c,p.x,p.y,(i%2?.05:-.05))});tail.build();R.tail=tail.g;
 R.eyes=Eyes(head.g,HP,HC,HA,.22,.55,.13,{lash:1});
 const tw=[0,1,2].map(i=>{const s=textSprite('✦',['#ffe066','#ff9ec4','#9fe3ff'][i],'#b197fc',.5);root.add(s);s.position.set(-.6+i*.6,1.9+i*.25,(i-1)*.9);return s});
 R.extra=(dt,t)=>tw.forEach((s,i)=>{const k=.5+.5*Math.sin(t*3+i*2.1);s.material.opacity=k;const h=.25+.3*k;s.scale.set(h*s.userData.ar,h,1)});
 return 2.6}

];

SE.actors={makePlayer,makeGuard,_gx:{BUILD,kit:{Node,Eyes,sph,cone,cyl,tube,arc,starGeo,TM,faceTo,onEll,facet,sqball,halo,halfDisc,disc,flip,textSprite}}};   // R5 掛鉤：guards_gen.js 用 kit 把 bi 12–41 的造型補進 BUILD
})();
