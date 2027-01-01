/* 偷蛋小英雄 3D — world.js（場景美術）
   SE.world = { init(scene), update(dt,t,st), setPads(n,states), setTreadmill(tier), setBelt(speed), refreshSigns() }
   額外（非合約、方便整合用）：SE.world.root（世界 Group）、SE.world.padTop（孵化格墊子頂面高度，公尺）
   效能：裝飾物全部用 InstancedMesh（每區每種 1 個 draw call，且每區各自有包圍球 → 不在畫面的區會被剔除）、
         地面用每區 1 張 canvas 貼圖（影子、小路、裂縫都畫在貼圖上）、無即時陰影、粒子共 200 顆。
   R3 效能：區域延遲建立（init 只建基地＋森林，其餘閒置時分步建，離玩家 ±3 區以外整區釋放）、每組裝飾用緊包圍盒做視錐剔除、
         W.setQuality(0..2) 畫質分級、game 需在 update 的 st 帶 cam（相機）並設定 W.renderer（預先上傳貼圖用）。 */
(function(){
const SE=window.SE, K=SE.K, V3=THREE.Vector3;
const ART=(()=>{try{const u=document.currentScript&&document.currentScript.src;if(u)return u.replace(/js\/world\.js(\?.*)?$/,'art/')}catch(e){}return 'art/'})();
const FONT='"Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei","Heiti TC",system-ui,sans-serif';
const KINDS=SE.KINDS, BI=SE.BIOMES;

/* ---------- 小工具 ---------- */
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
const C=h=>new THREE.Color(h),WHITE=new THREE.Color(1,1,1);
const mixHex=(a,b,k=.5)=>'#'+C(a).lerp(C(b),k).getHexString();
const rgba=(h,a)=>{const c=C(h);return`rgba(${c.r*255|0},${c.g*255|0},${c.b*255|0},${a})`};
// 幾何：加上頂點色、套矩陣
function part(geo,color,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){
 const g=geo.clone();g.deleteAttribute('uv');
 g.applyMatrix4(new THREE.Matrix4().compose(new V3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),new V3(sx,sy,sz)));
 const n=g.attributes.position.count,a=new Float32Array(n*3),c=C(color);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}
 g.setAttribute('color',new THREE.BufferAttribute(a,3));return g}
// 雪松：每層頂端與邊緣一圈白雪（頂點色）
function snowy(geo,color,x,y,z){const g=part(geo,color,x,y,z),p=g.attributes.position,c=g.attributes.color,base=C(color),w=C('#ffffff');let y0=1e9,y1=-1e9;for(let i=0;i<p.count;i++){y0=Math.min(y0,p.getY(i));y1=Math.max(y1,p.getY(i))}
 for(let i=0;i<p.count;i++){const u=(p.getY(i)-y0)/(y1-y0),k=u>.6?1:u<.05?.0:0;const cc=base.clone().lerp(w,u>.45?1:0);c.setXYZ(i,cc.r,cc.g,cc.b)}return g}
function keep(geo,x,y,z,sx,sy,sz,rx,ry,rz){const g=geo.clone();g.applyMatrix4(new THREE.Matrix4().compose(new V3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),new V3(sx,sy,sz)));return g}
function merge(list){
 let nv=0,ni=0;list.forEach(g=>{nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count});
 const P=new Float32Array(nv*3),N=new Float32Array(nv*3),Co=new Float32Array(nv*3),I=new(nv>65535?Uint32Array:Uint16Array)(ni);
 let vo=0,io=0;list.forEach(g=>{const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
  P.set(p.array,vo*3);N.set(n.array,vo*3);Co.set(c.array,vo*3);
  if(g.index){const a=g.index.array;for(let i=0;i<a.length;i++)I[io+i]=a[i]+vo;io+=a.length}else{for(let i=0;i<p.count;i++)I[io+i]=i+vo;io+=p.count}
  vo+=p.count;g.dispose()});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('color',new THREE.BufferAttribute(Co,3));g.setIndex(new THREE.BufferAttribute(I,1));g.computeBoundingSphere();return g}
// 共用 buffer 的輕量複本（讓每區有自己的包圍球）
// 區域重建時沿用同一批輕量複本（不會每次重建都多出新的 geometry 物件）
function share(geo){if(curReg){const L=curReg.sh||(curReg.sh=[]),i=curReg.si++,o=L[i];if(o&&o.__src===geo)return o;const g=share0(geo);g.__src=geo;L[i]=g;return g}return share0(geo)}
function share0(geo){if(!geo.boundingSphere)geo.computeBoundingSphere();const g=new THREE.BufferGeometry();for(const k in geo.attributes){geo.attributes[k].__shared=true;g.setAttribute(k,geo.attributes[k])}g.setIndex(geo.index);g.boundingSphere=geo.boundingSphere.clone();return g}
const SG=(r,w=12,h=9)=>new THREE.SphereGeometry(r,w,h);
const HS=(r,w=12,h=6)=>new THREE.SphereGeometry(r,w,h,0,Math.PI*2,0,Math.PI/2);
const CY=(rt,rb,h,s=10)=>new THREE.CylinderGeometry(rt,rb,h,s);
const CO=(r,h,s=10,hs=1)=>new THREE.ConeGeometry(r,h,s,hs);
function lumpy(seed,w=9,h=6,amt=.16){const g=SG(1,w,h),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const n=Math.sin(x*3.1+seed)*Math.cos(z*2.7+seed*1.3)+Math.sin(y*3.7+seed*2.1)*.6;const k=1+n*amt;p.setXYZ(i,x*k,y*k,z*k)}g.computeVertexNormals();return g}
function rrShape(w,h,r){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s}
// 圓角平台：XZ 平面 w×d，高 h（底在 y=0）
function slab(w,d,h,r,bev=.1,cs=5,bs=2){const g=new THREE.ExtrudeGeometry(rrShape(w-bev*2,d-bev*2,Math.max(.05,r-bev)),{depth:Math.max(.01,h-bev*2),bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelSegments:bs,curveSegments:cs});g.rotateX(-Math.PI/2);g.translate(0,bev,0);return g}
function panel(w,h,t,r=.2,bev=.06){return slab(w,h,t,r,bev).rotateX(Math.PI/2).translate(0,h/2,-t/2)}
function heartShape(){const s=new THREE.Shape();s.moveTo(0,-.9);s.bezierCurveTo(-1.6,.1,-.9,1.2,0,.45);s.bezierCurveTo(.9,1.2,1.6,.1,0,-.9);return s}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function txt(g,s,x,y,size,fill,stroke='#4a2a12',lw){g.font=`900 ${size}px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';if(stroke){g.lineWidth=lw||size*.2;g.strokeStyle=stroke;g.strokeText(s,x,y)}g.fillStyle=fill;g.fillText(s,x,y)}
function label(text,color,h=1.7){const c=canvas(512,128),g=c.getContext('2d');txt(g,text,256,66,92,color,'#4a2a12',20);const tx=new THREE.CanvasTexture(c);tx.anisotropy=4;
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,transparent:true,depthWrite:false}));sp.scale.set(h*4,h,1);return sp}

/* ---------- 材質（圓潤玩具風：全部 MeshToon 3 階） ---------- */
let M={};const GROUNDK=new THREE.Color(.9,.9,.9);
let GRAD=null;function grad(){if(GRAD)return GRAD;GRAD=new THREE.DataTexture(new Uint8Array([120,195,255]),3,1,THREE.LuminanceFormat);GRAD.minFilter=GRAD.magFilter=THREE.NearestFilter;GRAD.generateMipmaps=false;GRAD.needsUpdate=true;return GRAD}
function toonM(o={}){o=Object.assign({},o);delete o.shininess;delete o.specular;delete o.flatShading;o.gradientMap=grad();return new THREE.MeshToonMaterial(o)}
const SWAY_T={value:0};
// 搖擺（樹冠、花草）：只動高於 y0 的頂點，依 instance 位置錯開相位
function swayCode(y0,amp){return `#ifdef USE_INSTANCING
 vec3 ip_=instanceMatrix[3].xyz;
#else
 vec3 ip_=vec3(0.);
#endif
 float sw_=max(position.y-${y0.toFixed(2)},0.)*${amp.toFixed(3)};
 transformed.x+=sin(uSwT*1.7+ip_.x*.37+ip_.z*.21)*sw_;transformed.z+=cos(uSwT*1.3+ip_.x*.29)*sw_*.5;`}
function patchV(m,code,key){m.onBeforeCompile=sh=>{sh.uniforms.uSwT=SWAY_T;sh.vertexShader='uniform float uSwT;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+code)};m.customProgramCacheKey=()=>key;return m}
function swayM(y0,amp,o){return patchV(toonM(Object.assign({vertexColors:true},o)),swayCode(y0,amp),'sw'+y0+'_'+amp)}
// 反面描邊（深棕 #3a2a1e）：沿法線外推
const OUTC='#3a2a1e';
function outlineM(th,sway){const m=new THREE.MeshBasicMaterial({color:OUTC,side:THREE.BackSide});return patchV(m,`transformed+=normal*${th.toFixed(3)};\n`+(sway?swayCode(sway[0],sway[1]):''),'ol'+th+(sway||''))}
const OLM={};function olMat(th,sway){const k=th+'|'+sway;return OLM[k]||(OLM[k]=outlineM(th,sway))}
function addOutline(mesh,th=.05,sway,geo){const g=geo||mesh.geometry,o=mesh.isInstancedMesh?new THREE.InstancedMesh(g,olMat(th,sway),mesh.count):new THREE.Mesh(g,olMat(th,sway));
 if(mesh.isInstancedMesh){o.instanceMatrix=mesh.instanceMatrix;if(geo)g.boundingSphere=mesh.geometry.boundingSphere}
 o.position.copy(mesh.position);o.rotation.copy(mesh.rotation);o.scale.copy(mesh.scale);o.frustumCulled=mesh.frustumCulled;o.name=mesh.name+':ol';(mesh.parent||root).add(o);mesh.userData.ol=o;return o}
function mats(){
 M.v=toonM({vertexColors:true});
 M.vl=M.v;
 M.wood=toonM({color:'#8a5a2b'});
 M.glass=toonM({color:'#d8f4ff',transparent:true,opacity:.38,depthWrite:false,emissive:0x203040});
 M.swT=swayM(1.5,.03);   // 樹冠
 M.swG=swayM(.05,.22);   // 花草
 M.glow=new THREE.MeshBasicMaterial({vertexColors:true});                                     // 熔岩、火山口（脈動）
 M.glow2=new THREE.MeshBasicMaterial({vertexColors:true});                                    // 太空發光物（閃爍）
 M.cry=toonM({vertexColors:true,emissive:0x1e2a44});
 M.cry2=toonM({vertexColors:true,emissive:0x2a2058});                                          // 水晶洞窟：比較亮的自發光
 M.swK=swayM(.2,.16);                                                                         // 海草（大幅搖擺）
 M.bub=toonM({color:'#e6faff',transparent:true,opacity:.55,depthWrite:false,emissive:0x2a5a70}); // 海底氣泡
 const wc=canvas(128,128),wg=wc.getContext('2d');wg.fillStyle='#45ade0';wg.fillRect(0,0,128,128);
 wg.strokeStyle='rgba(255,255,255,.55)';wg.lineWidth=4;wg.lineCap='round';const R=rng(5);
 for(let i=0;i<9;i++){const x=R()*128,y=R()*128,w=14+R()*22;wg.beginPath();wg.moveTo(x,y);wg.quadraticCurveTo(x+w/2,y-5,x+w,y);wg.stroke()}
 M.waterTex=new THREE.CanvasTexture(wc);M.waterTex.wrapS=M.waterTex.wrapT=THREE.RepeatWrapping;M.waterTex.repeat.set(3,3);
 M.water=toonM({map:M.waterTex,emissive:0x0a2a3a});
 M.waterS=toonM({map:M.waterTex,color:'#a8e0a0',emissive:0x0a2a1a});
 {const c=canvas(4,64),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,64);gr.addColorStop(0,'#000');gr.addColorStop(.35,'#fff');gr.addColorStop(.8,'#fff');gr.addColorStop(1,'#000');g.fillStyle=gr;g.fillRect(0,0,4,64);
  M.aur=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.84,alphaMap:new THREE.CanvasTexture(c),depthWrite:false,side:THREE.DoubleSide,fog:false})}
 M.jel=toonM({vertexColors:true,transparent:true,opacity:.86,emissive:0x2a1a2a});
}

/* ---------- 幾何庫（公尺，原點在地面中心） ---------- */
let G={};
function geos(){
 const tree=(c1,c2,apples,lo,trunk='#8a5a2b',fruit='#ff4f5a')=>{const a=lo?6:10,b=lo?4:7;const L=[part(CY(.3,.42,1.7,lo?6:8),trunk,0,.85,0),part(SG(1.15,a,b),c1,-.75,2.2,0),part(SG(1.12,a,b),c1,.78,2.25,.1),part(SG(1.25,a,b),c1,0,3.05,-.05),part(SG(.95,a,b),c1,.05,2.3,.75)];if(lo)return merge(L);L.push(part(SG(.42,8,5),c2,-.35,3.5,.65),part(SG(.3,8,5),c2,.75,2.85,.75));
  if(apples)[[-.9,2.4,.8],[.6,2.0,.95],[.2,3.3,.95],[1.2,2.7,.5]].forEach(p=>L.push(part(SG(.2,6,4),fruit,...p)));return merge(L)};
 TREE=tree;
 G.treeLo=tree('#000','#000',0,1);G.treeA_lo=tree('#3a9e45','#7fd66a',0,1);G.treeB_lo=tree('#4fb84a','#9be27f',0,1);G.treeF_lo=tree('#45ad4c','#8fe07a',0,1);G.treeA=tree('#3a9e45','#7fd66a');G.treeB=tree('#4fb84a','#9be27f');G.treeF=tree('#45ad4c','#8fe07a',1);
 G.treeL=tree('#4fbf8a','#9fe8c0');G.treeL2=tree('#3faf9a','#8fe0c8');G.treeL_lo=tree('#4fbf8a','#9fe8c0',0,1);G.treeL2_lo=tree('#3faf9a','#8fe0c8',0,1);
 G.bush=merge([part(SG(.8,10,7),'#ffffff',0,.45,0,1,.8,1),part(SG(.6,10,7),'#ffffff',-.7,.35,.15,1,.8,1),part(SG(.62,10,7),'#ffffff',.68,.36,-.1,1,.8,1),part(SG(.25,6,5),'#ffffff',-.2,.95,.45)]);
 G.rock=merge([part(lumpy(1.7),'#ffffff',0,.3,0,1,.62,.85)]);
 G.rock2=merge([part(lumpy(4.2),'#ffffff',0,.35,0,1.1,.75,.9),part(lumpy(2.3,8,6),'#ffffff',.9,.18,.4,.5,.4,.5)]);
 G.blob=merge([part(SG(1,14,8),'#ffffff')]);
 const fl=[];[['#ff7aa0',-.3,0],['#ffd23f',.3,.2],['#ffffff',.05,-.3],['#b98cff',-.1,.4]].forEach(([c,x,z],i)=>{const h=.45+i%2*.15;fl.push(part(CY(.035,.035,h,4),'#3f9a3f',x,h/2,z),part(SG(.2,7,4),c,x,h,z,1,.5,1),part(SG(.08,5,3),'#ffb21f',x,h+.07,z))});
 fl.push(part(SG(.2,6,4),'#5cbf4a',-.1,.08,.1,1.6,.4,1.4));G.flowers=merge(fl);
 G.mush=merge([part(CY(.16,.22,.55,7),'#fff4dc',0,.27,0),part(HS(.5,10,4),'#ff4f4f',0,.5,0,1,.8,1),...[[.22,.78,.18],[-.25,.72,.12],[.02,.85,-.2],[-.05,.7,.38]].map(p=>part(SG(.08,4,2),'#ffffff',...p)),
  part(CY(.1,.14,.32,6),'#fff4dc',.55,.16,.25),part(HS(.3,8,3),'#ff9a3d',.55,.3,.25,1,.8,1)]);
 G.stump=merge([part(CY(.55,.65,.55,12),'#9b6a3c',0,.27,0),part(CY(.5,.5,.04,12),'#e8c48a',0,.56,0),part(CY(.18,.18,.04,10),'#c99a5a',0,.585,0)]);
 G.pine=merge([part(CY(.22,.3,1,8),'#7a4f2b',0,.5,0),snowy(CO(1.55,1.9,10,3),'#2f8f6a',0,1.7,0),snowy(CO(1.2,1.7,10,3),'#36a077',0,2.6,0),snowy(CO(.85,1.5,10,3),'#3db083',0,3.4,0),part(SG(.18,6,5),'#ffffff',0,4.18,0)]);
 G.pineG=merge([part(CY(.22,.3,1,8),'#7a4f2b',0,.5,0),part(CO(1.55,1.9,10),'#2f8f6a',0,1.7,0),part(CO(1.2,1.7,10),'#36a077',0,2.6,0),part(CO(.85,1.5,10),'#3db083',0,3.4,0),part(SG(.14,6,5),'#3db083',0,4.13,0)]);
 const cac=(arms)=>{const c='#5fb04a',L=[part(CY(.42,.46,2.1,10),c,0,1.05,0),part(HS(.42,10,4),c,0,2.1,0),part(SG(.2,6,4),'#ff7aa0',0,2.52,0),part(SG(.1,5,3),'#ffd23f',0,2.68,0)];
  for(let i=0;i<5;i++){const a=i/5*6.283;L.push(part(new THREE.BoxGeometry(.05,1.9,.05),'#8fd66e',Math.cos(a)*.43,1.05,Math.sin(a)*.43,1,1,1,0,-a,0))}
  arms.forEach(([s,h,l])=>{L.push(part(CY(.25,.25,l,7),c,s*.5,h,0,1,1,1,0,0,Math.PI/2),part(CY(.25,.25,.8,7),c,s*(.42+l/2),h+.4,0),part(HS(.25,7,3),c,s*(.42+l/2),h+.8,0),part(SG(.25,7,4),c,s*(.42+l/2),h,0))});return merge(L)};
 G.cac1=cac([[-1,1,.5],[1,1.4,.4]]);G.cac2=cac([[1,.9,.45]]);
 G.cacBall=merge([part(SG(.55,9,6),'#6cc050',0,.45,0,1,.85,1),part(SG(.13,5,3),'#ff7aa0',0,.95,0),part(SG(.4,8,5),'#5fb04a',.65,.32,.2,1,.85,1),part(SG(.1,5,3),'#ffd23f',.65,.68,.2)]);
 G.mesa=merge([part(CY(3.6,4.4,3,12),'#d98c4a',0,1.5,0),part(CY(3.3,3.6,2.2,12),'#e8a865',0,4.1,0),part(CY(3.35,3.35,.25,12),'#f2c584',0,5.25,0)]);
 G.snowpile=merge([part(SG(.85,10,7),'#ffffff',0,.3,0,1.2,.6,1),part(SG(.6,10,7),'#f4faff',.8,.22,.3,1,.6,1),part(SG(.5,10,7),'#eaf4ff',-.75,.2,-.2,1,.6,1)]);
 G.snowman=merge([part(SG(.72,12,8),'#ffffff',0,.62,0),part(SG(.5,12,8),'#ffffff',0,1.45,0),part(SG(.38,12,8),'#ffffff',0,2.1,0),part(CO(.08,.45,8),'#ff8a1f',0,2.08,.55,1,1,1,Math.PI/2,0,0),
  part(SG(.055,6,4),'#1b1b1b',-.13,2.2,.33),part(SG(.055,6,4),'#1b1b1b',.13,2.2,.33),part(new THREE.TorusGeometry(.4,.1,6,16),'#ff4f5a',0,1.8,0,1,1,1,Math.PI/2,0,0),
  part(CY(.3,.3,.06,12),'#3a3a5a',0,2.42,0),part(CY(.2,.22,.35,12),'#3a3a5a',0,2.62,0),part(SG(.06,6,4),'#1b1b1b',0,1.55,.48),part(SG(.06,6,4),'#1b1b1b',0,1.32,.48)]);
 G.crystal=merge([part(new THREE.OctahedronGeometry(.5),'#ffffff',0,.8,0,.7,1.8,.7,0,.3,.1),part(new THREE.OctahedronGeometry(.4),'#ffffff',.45,.5,.15,.6,1.4,.6,0,0,-.5),part(new THREE.OctahedronGeometry(.35),'#ffffff',-.4,.4,-.1,.6,1.2,.6,0,.6,.55)]);
 G.reeds=(()=>{const L=[];for(let i=-2;i<=2;i++){const h=1.7+Math.abs(i)*.2;L.push(part(CO(.07,h,3),'#3f9a5a',i*.16,h/2,(i%2)*.12,1,1,1,0,0,-i*.12))}
  [[-.32,1.85],[.3,1.75]].forEach(([x,h])=>{L.push(part(SG(.12,6,4),'#8a5a2b',x*1.6,h,0,1,2.6,1))});return merge(L)})();
 G.pool=(()=>{const g=CY(1,1,.06,28);return g})();G.poolS=G.pool;
 G.rim=merge([part(CY(1,1,.04,28),'#e8f6d0')]);
 G.lily=merge([part(new THREE.CylinderGeometry(.45,.45,.04,14,1,false,.4,5.6),'#62d26f',0,0,0),part(SG(.13,8,5),'#ff9ec4',.08,.08,.05,1,.8,1),part(SG(.07,6,4),'#ffe08a',.08,.15,.05)]);
 G.lily2=merge([part(new THREE.CylinderGeometry(.38,.38,.04,14,1,false,.6,5.4),'#4fc25f',0,0,0)]);
 G.cone=merge([part(CY(.75,2.6,2.7,14),'#4a2a22',0,1.35,0),part(CY(.82,.82,.18,14),'#3a201a',0,2.72,0),part(lumpy(3,8,6),'#5a352a',1.8,.3,.9,.7,.4,.6),part(lumpy(5,8,6),'#5a352a',-1.9,.25,-.5,.6,.35,.6)]);
 G.coneGlow=merge([part(CY(.66,.66,.05,14),'#ffb21f',0,2.82,0),part(CY(.4,.4,.06,12),'#fff08a',0,2.84,0),part(SG(.22,8,6),'#ff7a2f',0,1.5,1.62,1,3.4,.35,-.62,0,0),part(SG(.18,8,6),'#ff9a3d',.95,1.4,1.3,1,3,.35,-.62,.62,0)]);
 G.lava=merge([part(CY(1,1,.05,24),'#ff6a1f',0,.03,0),part(CY(.66,.66,.06,20),'#ffb21f',0,.04,0),part(CY(.3,.3,.07,14),'#fff08a',.15,.05,-.1)]);
 G.bigVolc=merge([part(CY(2.6,10,9,16),'#4a2a22',0,4.5,0),part(CY(2.75,2.75,.4,16),'#3a201a',0,9.05,0)]);
 G.bigVolcGlow=merge([part(CY(2.4,2.4,.1,16),'#ffb21f',0,9.27,0),part(CY(1.4,1.4,.12,14),'#fff08a',0,9.3,0),part(SG(.6,8,6),'#ff7a2f',0,6,4.4,1,6,.4,-.66,0,0)]);
 G.crater=merge([part(new THREE.TorusGeometry(1,.32,6,16),'#ffffff',0,.05,0,1,1,.55,Math.PI/2,0,0)]);
 G.planet=merge([part(SG(1,16,11),'#ffffff')]);
 G.ring=merge([part(new THREE.TorusGeometry(1.65,.09,3,26),'#fff4c2',0,0,0,1,1,1,Math.PI/2-.35,0,.2)]);
 G.rocket=merge([part(CY(.55,.6,2.4,14),'#f4f6ff',0,1.6,0),part(CO(.55,1,14),'#ff4f5a',0,3.3,0),part(SG(.28,10,7),'#7fd0ff',0,2,.5,1,1,.5),part(new THREE.TorusGeometry(.3,.06,6,14),'#ffd23f',0,2,.52),
  ...[0,1,2].map(i=>{const a=i/3*6.283+.5;return part(new THREE.BoxGeometry(.12,1,.7),'#ff4f5a',Math.sin(a)*.62,.75,Math.cos(a)*.62,1,1,1,0,a,0)}),part(CY(.4,.5,.4,12),'#8a96a8',0,.3,0)]);
 G.mountain=merge([part(CO(7,9,12),'#9fbad8',0,4.5,0),part(CO(3.2,4.1,12),'#ffffff',0,6.95,0),part(CO(4.5,5.5,12),'#b7cde6',3.5,2.75,1)]);
 G.darkMount=merge([part(CO(7,8,12),'#3a2420',0,4,0),part(CO(5,6,12),'#4a2a22',4,3,1)]);
 G.tuft=merge([-1,0,1].map(i=>part(CO(.08,.55+(i===0?.15:0),3),'#ffffff',i*.09,.27,(i&1)*.05,1,1,1,i*.1,0,-i*.32)));
 G.flowersLo=merge([['#ff7aa0',-.25,0],['#ffd23f',.25,.15],['#b98cff',0,-.25]].flatMap(([c,x,z],i)=>[part(CY(.035,.035,.5,3),'#3f9a3f',x,.25,z),part(SG(.2,6,3),c,x,.5,z,1,.5,1),part(SG(.08,4,2),'#ffb21f',x,.56,z)]));
 G.pebble=merge([part(lumpy(7.7,8,5,.14),'#ffffff',0,.08,0,1,.5,.8)]);
 G.post=merge([part(CY(.14,.16,1,8),'#9b6a3c',0,.5,0),part(SG(.16,8,5),'#9b6a3c',0,1,0)]);
 geos3();
}
let TREE=null;
function starShape(n=5,ro=1,ri=.46){const s=new THREE.Shape();for(let i=0;i<n*2;i++){const r=i%2?ri:ro,a=i/(n*2)*Math.PI*2+Math.PI/2,x=Math.cos(a)*r,y=Math.sin(a)*r;i?s.lineTo(x,y):s.moveTo(x,y)}s.closePath();return s}
function gearShape(n=10,ro=1,ri=.8,hole=.28){const s=new THREE.Shape(),w=Math.PI*2/n;for(let i=0;i<n;i++){const b=i*w;[[ri,b],[ro,b+w*.14],[ro,b+w*.46],[ri,b+w*.6]].forEach(([r,a],k)=>{const x=Math.cos(a)*r,y=Math.sin(a)*r;(i||k)?s.lineTo(x,y):s.moveTo(x,y)})}s.closePath();
 const h=new THREE.Path();h.absarc(0,0,hole,0,Math.PI*2,true);s.holes.push(h);return s}
const ext=(shape,depth,bev=.06,cs=6)=>{const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelSegments:1,curveSegments:cs});g.translate(0,0,-depth/2);return g};
function recolor(g,fn){const p=g.attributes.position,c=g.attributes.color;for(let i=0;i<p.count;i++){const cc=C(fn(p.getX(i),p.getY(i),p.getZ(i)));c.setXYZ(i,cc.r,cc.g,cc.b)}return g}
// 「方向桿」：從 (x,y,z) 往 (a 方位角, t 傾角) 長 len 的圓柱
function limb(geo,col,x,y,z,len,a,t){const dx=Math.sin(t)*Math.cos(a),dy=Math.cos(t),dz=-Math.sin(t)*Math.sin(a);return part(geo,col,x+dx*len/2,y+dy*len/2,z+dz*len/2,1,1,1,0,a,-t)}
/* ---------- R3：6 個新生態域的幾何 ---------- */
function geos3(){
 const RB=['#ff5a6e','#ff9a3d','#ffd84a','#62d26f','#45a8ff','#a07bff'];
 // ===== 糖果王國 =====
 const lolli=(c1,c2)=>{const L=[part(CY(.1,.1,3.1,6),'#fffaf2',0,1.55,0)];for(let i=0;i<5;i++)L.push(part(CY(.108,.108,.16,6),'#ff6b8a',0,.35+i*.58,0,1,1,1,0,0,.25));
  L.push(part(SG(1.05,11,7),c1,0,3.75,0,1,1,.42));const pts=[];for(let i=0;i<=40;i++){const u=i/40,r=.08+.88*u,a=u*Math.PI*4.2;pts.push(new V3(Math.cos(a)*r,3.75+Math.sin(a)*r,.44*Math.sqrt(Math.max(0,1-(r/1.05)**2))+.03))}
  L.push(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),40,.085,4),c2));L.push(part(SG(.16,6,4),'#ffffff',-.42,4.15,.38,1,.7,.5));
  L.push(part(SG(.13,5,3),'#ff6b8a',.22,2.72,.1,1.4,.7,.7),part(SG(.13,5,3),'#ff6b8a',-.22,2.72,.1,1.4,.7,.7));return merge(L)};
 G.lolliA=lolli('#ff7ab8','#ffffff');G.lolliB=lolli('#5fd8c0','#fff6c8');G.lolliC=lolli('#ffd23f','#ff7a3d');
 G.treeC=TREE('#ffa8d8','#ffd6ee',1,0,'#fff0f6','#ff5a7a');G.treeC2=TREE('#c8a8ff','#ece0ff',1,0,'#fff0f6','#ffd23f');G.treeC_lo=TREE('#ffa8d8','#ffd6ee',0,1,'#fff0f6');G.treeC2_lo=TREE('#c8a8ff','#ece0ff',0,1,'#fff0f6');
 G.cupcake=(()=>{const L=[part(CY(1.6,1.25,1.8,12),'#ff8ac0',0,.9,0)];for(let i=0;i<10;i++){const a=i/10*6.283;L.push(part(new THREE.BoxGeometry(.16,1.82,.1),'#ffc0de',Math.cos(a)*1.44,.9,Math.sin(a)*1.44,1,1,1,-Math.sin(a)*.19,-a,Math.cos(a)*.19))}
  L.push(part(new THREE.TorusGeometry(1.42,.42,6,16),'#fff4f8',0,1.95,0,1,1,1,Math.PI/2,0,0),part(SG(1.4,12,6),'#fff4f8',0,2.2,0,1,.55,1),part(SG(.98,12,6),'#ffe0ee',0,2.85,0,1,.62,1),part(SG(.55,10,6),'#fff4f8',0,3.4,0),part(SG(.34,8,6),'#ff3b5a',0,3.98,0),part(CY(.03,.04,.5,4),'#5a8a3a',.1,4.4,0,1,1,1,0,0,-.4));
  const SPC=['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#b98cff'];const R=rng(9);for(let i=0;i<12;i++){const a=R()*6.283,v=R()*.9,r=1.4*Math.cos(v*.9),y=2.2+Math.sin(v*1.1)*.75;L.push(part(new THREE.BoxGeometry(.2,.06,.06),SPC[i%5],Math.cos(a)*r,y,Math.sin(a)*r,1,1,1,R()*3,R()*3,R()*3))}
  L.push(part(panel(.85,1.2,.14,.4),'#b0603a',0,0,1.36,1,1,1,-.19,0,0),part(SG(.07,6,4),'#ffd23f',.25,.6,1.48),part(CY(.28,.28,.08,10),'#9fe0ff',-.75,1.15,1.16,1,1,1,Math.PI/2-.19,0,0),part(new THREE.TorusGeometry(.28,.05,4,10),'#ffffff',-.75,1.15,1.2,1,1,1,-.19,0,0));return merge(L)})();
 G.gumdrop=merge([part(HS(.7,10,5),'#cfcfcf',0,0,0,1,1.25,1),...[[.3,.55,.25],[-.25,.6,.3],[.05,.82,-.1],[-.4,.35,-.3],[.45,.3,-.25],[0,.45,.55],[.2,.75,.2]].map(p=>part(SG(.07,5,3),'#ffffff',...p))]);
 G.wrapped=merge([part(SG(.32,12,8),'#ffffff',0,.32,0,1.25,1,1),part(CO(.24,.36,8),'#ffffff',.55,.32,0,1,1,1,0,0,Math.PI/2),part(CO(.24,.36,8),'#ffffff',-.55,.32,0,1,1,1,0,0,-Math.PI/2),part(new THREE.TorusGeometry(.26,.05,4,12),'#f0f0f0',.32,.32,0,1,1,1,0,Math.PI/2,0),part(new THREE.TorusGeometry(.26,.05,4,12),'#f0f0f0',-.32,.32,0,1,1,1,0,Math.PI/2,0)]);
 const sprinkles=(L,cx,cy,cz,r,n,seed,flat)=>{const SPC=['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#ffffff'],R=rng(seed);for(let i=0;i<n;i++){const a=R()*6.283,k=.7+R()*.3;L.push(part(new THREE.BoxGeometry(.16,.05,.05),SPC[i%5],cx+Math.cos(a)*r*k,cy+(flat?0:R()*.1),cz+Math.sin(a)*r*k,1,1,1,0,R()*3,0))}};
 G.donut=(()=>{const L=[part(new THREE.TorusGeometry(.72,.36,6,14),'#d9965a',0,.36,0,1,1,1,Math.PI/2,0,0),part(new THREE.TorusGeometry(.72,.3,5,14),'#ff8ac4',0,.52,0,1,1,.55,Math.PI/2,0,0)];sprinkles(L,0,.72,0,.72,10,3,1);return merge(L)})();
 G.donutUp=(()=>{const L=[part(new THREE.TorusGeometry(.72,.36,8,18),'#d9965a',0,1.08,0),part(new THREE.TorusGeometry(.72,.3,6,18),'#ff8ac4',0,1.08,.16,1,1,.55)];const R=rng(4),SPC=['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#ffffff'];for(let i=0;i<16;i++){const a=R()*6.283;L.push(part(new THREE.BoxGeometry(.16,.05,.05),SPC[i%5],Math.cos(a)*.72,1.08+Math.sin(a)*.72,.36,1,1,1,0,0,R()*3))}return merge(L)})();
 G.cane=(()=>{const L=[];for(let i=0;i<9;i++)L.push(part(CY(.17,.17,.3,6),i%2?'#ffffff':'#ff3b4f',0,.15+i*.3,0));for(let i=0;i<6;i++)L.push(part(new THREE.TorusGeometry(.45,.17,6,3,Math.PI/6+.02),i%2?'#ff3b4f':'#ffffff',.45,2.7,0,1,1,1,0,0,i*Math.PI/6));L.push(part(SG(.17,8,5),'#ffffff',.9,2.7,0));return merge(L)})();
 // ===== 海底世界 =====
 const coral=seed=>{const R=rng(seed),L=[part(CY(.16,.22,1,6),'#f4f4f4',0,.5,0),part(SG(.2,7,5),'#ffffff',0,1,0)];for(let k=0;k<5;k++){const a=k*1.3+R(),t=.45+R()*.4,len=.7+R()*.6,bx=0,by=.55+R()*.4;L.push(limb(CY(.1,.14,len,6),'#f4f4f4',bx,by,0,len,a,t));
   const dx=Math.sin(t)*Math.cos(a),dy=Math.cos(t),dz=-Math.sin(t)*Math.sin(a);L.push(part(SG(.16,7,5),'#ffffff',bx+dx*len,by+dy*len,dz*len));const t2=t*.4,l2=.5;L.push(limb(CY(.07,.1,l2,5),'#f4f4f4',bx+dx*len,by+dy*len,dz*len,l2,a+.4,t2),part(SG(.12,6,4),'#ffffff',bx+dx*len+Math.sin(t2)*Math.cos(a+.4)*l2,by+dy*len+Math.cos(t2)*l2,dz*len-Math.sin(t2)*Math.sin(a+.4)*l2))}return merge(L)};
 G.coral=coral(3);G.coral2=coral(11);
 G.fan=merge([part(CY(.08,.12,.6,6),'#e8e8e8',0,.3,0),part(SG(1,12,9),'#ffffff',0,1.15,0,1,.85,.12),...[-.5,0,.5].map(a=>part(CY(.03,.04,1.4,4),'#e0e0e0',Math.sin(a)*.4,1,.12,1,1,1,0,0,-a))]);
 G.brain=merge([part(lumpy(2.2,10,6,.12),'#ffffff',0,.25,0,.9,.6,.85),...[0,1,2].map(i=>part(new THREE.TorusGeometry(.45-i*.12,.05,3,12),'#d8d8d8',0,.55-i*.02,0,1,1,1,Math.PI/2,0,i))]);
 const kelp=(h,seed)=>{const g=new THREE.CylinderGeometry(.05,.17,h,4,8);g.translate(0,h/2,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)+Math.sin(y*1.7+seed)*.25*(y/h));p.setZ(i,p.getZ(i)*.45)}g.computeVertexNormals();return g};
 G.kelp=merge([part(kelp(3.4,0),'#3fae6a',0,0,0),part(kelp(2.6,2),'#56c47a',.35,0,.15,1,1,1,0,.8,0),part(kelp(2.9,4),'#2f9a5a',-.3,0,-.1,1,1,1,0,-.6,0),part(SG(.22,6,4),'#ffd84a',.05,3.4,0),part(SG(.16,6,4),'#ffd84a',.4,2.6,.15)]);
 G.shell=merge([part(HS(.5,12,4),'#ffffff',0,0,0,1,.4,.85),...[-1.1,-.7,-.35,0,.35,.7,1.1].map(a=>part(CY(.035,.035,.9,4),'#e8e8e8',Math.sin(a)*.22,.12,Math.cos(a)*.22-.05,1,1,1,Math.PI/2-.35,a,0)),part(CY(.12,.2,.12,8),'#f0f0f0',0,.04,-.45)]);
 G.conch=merge([part(CO(.32,.95,10),'#ffffff',0,.3,0,1,1,1,0,0,Math.PI/2+.25),part(SG(.3,10,7),'#f4e0d8',-.42,.3,0),part(new THREE.TorusGeometry(.22,.06,4,10),'#ffd0c0',-.25,.3,0,1,1,1,0,Math.PI/2,0)]);
 G.starfish=merge([part(ext(starShape(5,.55,.24),.12,.06,2),'#ffffff',0,.1,0,1,1,1,-Math.PI/2,0,0),...[0,1,2,3,4].map(i=>{const a=i/5*6.283+Math.PI/2;return part(SG(.05,4,3),'#fff0c0',Math.cos(a)*.3,.2,-Math.sin(a)*.3)})]);
 G.vent=merge([part(lumpy(6.1,9,6),'#7a8a9a',0,.25,0,.8,.45,.8),part(CY(.25,.32,.35,10),'#5a6a7a',0,.4,0),part(CY(.2,.2,.05,10),'#2a3a4a',0,.58,0)]);
 G.bubble=merge([part(SG(.2,8,6),'#ffffff'),part(SG(.06,5,3),'#ffffff',-.08,.09,.12)]);
 G.crate=(()=>{const L=[part(new THREE.BoxGeometry(1.3,1.1,1.1),'#a8723c',0,.55,0)];[-.4,0,.4].forEach(y=>L.push(part(new THREE.BoxGeometry(1.34,.06,1.14),'#7a4f28',0,.55+y,0)));[[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>L.push(part(new THREE.BoxGeometry(.12,1.14,.12),'#5a6a7a',a*.62,.55,b*.52)));L.push(part(new THREE.BoxGeometry(1.36,.08,.3),'#3fae6a',.1,1.1,.2,1,1,1,0,.4,0));return merge(L)})();
 G.chest=(()=>{const L=[part(new THREE.BoxGeometry(1.3,.75,.85),'#b0603a',0,.38,0),part(new THREE.CylinderGeometry(.43,.43,1.3,10,1,false,0,Math.PI),'#c0703f',0,.75,0,1,1,1,0,0,Math.PI/2),part(new THREE.BoxGeometry(.12,.8,.88),'#ffd23f',-.45,.4,0),part(new THREE.BoxGeometry(.12,.8,.88),'#ffd23f',.45,.4,0),part(new THREE.BoxGeometry(.22,.26,.1),'#ffd23f',0,.7,.44)];
  [[.2,.08,.6],[-.3,.06,.62],[.45,.06,.55],[-.05,.06,.75]].forEach(p=>L.push(part(CY(.13,.13,.05,10),'#ffd23f',...p)));return merge(L)})();
 G.arch=merge([part(new THREE.TorusGeometry(3.2,1,7,14,Math.PI),'#ffffff',0,0,0),part(lumpy(1.1,8,6),'#e8e8e8',3.2,0,0,1.3,.8,1.2),part(lumpy(2.3,8,6),'#e8e8e8',-3.2,0,0,1.3,.8,1.2)]);
 G.ship=(()=>{const L=[part(SG(1,16,10),'#7a5232',0,.4,0,5,1.6,1.8),part(new THREE.BoxGeometry(9.4,.2,3),'#a8723c',0,1.55,0),part(CY(.18,.22,7,8),'#6e4522',.6,4.9,0,1,1,1,0,0,-.25),part(new THREE.BoxGeometry(3,2.4,.08),'#efe2c4',1.3,5.2,.25,1,1,1,0,0,-.25),part(new THREE.BoxGeometry(1.4,.4,2.6),'#5a3a22',-3.2,1.8,0)];
  [-2,0,2].forEach(x=>L.push(part(new THREE.TorusGeometry(.32,.08,5,12),'#c9a24e',x,.9,1.7),part(CY(.26,.26,.05,10),'#2a3a4a',x,.9,1.66,1,1,1,Math.PI/2,0,0)));const m=merge(L);m.rotateZ(.12);return m})();
 // ===== 天空之城 =====
 G.puff=merge([part(SG(1.2,10,7),'#ffffff',0,.75,0,1,.8,1),part(SG(.9,9,6),'#f4f8ff',-1.05,.5,.2,1,.75,1),part(SG(.95,9,6),'#f4f8ff',1.05,.55,-.1,1,.75,1),part(SG(.7,8,6),'#ffffff',.3,1.45,.25),part(SG(.6,8,5),'#ffffff',-.5,1.2,.45)]);
 G.rbow=(()=>{const L=[];RB.forEach((c,i)=>L.push(part(new THREE.TorusGeometry(2.5-i*.2,.12,4,18,Math.PI),c,0,0,0,1,1,1.6)));[-1,1].forEach(sx=>L.push(part(SG(.75,9,6),'#ffffff',sx*2,.35,0,1.3,.75,1),part(SG(.55,8,5),'#f4f8ff',sx*2.5,.3,.3,1,.7,1)));return merge(L)})();
 const balloon=cols=>{const env=part(SG(1.3,12,8),'#ffffff',0,2.75,0,1,1.15,1);recolor(env,(x,y,z)=>cols[Math.floor((Math.atan2(z,x)+Math.PI)/(Math.PI*2)*12)%cols.length]);
  const L=[env,part(CY(.62,.32,.55,12),cols[0],0,1.35,0),part(new THREE.BoxGeometry(.7,.55,.7),'#a8723c',0,.28,0),part(new THREE.TorusGeometry(.42,.06,4,10),'#7a4f28',0,.56,0,1,1,1,Math.PI/2,0,Math.PI/4)];
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>L.push(part(CY(.02,.02,.85,3),'#7a4f28',a*.28,.95,b*.28)));L.push(part(SG(.3,8,6),'#ffffff',-.45,3.4,.95,1,1.2,.5));return merge(L)};
 G.balloonA=balloon(['#ff5a6e','#ffffff','#ffd84a','#ffffff']);G.balloonB=balloon(['#45a8ff','#ffffff','#ff8ac4','#ffffff']);
 G.windmill=merge([part(CY(.55,.95,3.6,8),'#fff8f0',0,1.8,0),part(CO(.85,1.2,8),'#ff6b6b',0,4.2,0),part(new THREE.BoxGeometry(.6,.95,.1),'#a8723c',0,.48,.86,1,1,1,-.12,0,0),part(CY(.2,.2,.06,10),'#9fe0ff',0,2.5,.68,1,1,1,Math.PI/2-.11,0,0),part(CY(.14,.14,.5,8),'#c9d2de',0,3.3,.7,1,1,1,Math.PI/2,0,0)]);
 G.blades=merge([...[0,1,2,3].map(i=>{const a=i*Math.PI/2;return part(new THREE.BoxGeometry(.42,1.7,.06),i%2?'#ffd84a':'#ffffff',Math.sin(a)*1,Math.cos(a)*1,0,1,1,1,0,0,-a)}),part(SG(.22,8,6),'#ff6b6b',0,0,.06)]);
 G.island=(()=>{const L=[part(CO(1.7,2.3,8),'#a8723c',0,-1.15,0,1,1,1,Math.PI,0,0),part(CY(1.75,1.7,.4,10),'#7fd66a',0,0,0),part(SG(.65,8,6),'#5cbf4a',-.5,1.25,-.2),part(SG(.5,8,6),'#6ccc50',-.1,1.55,0),part(CY(.1,.14,.9,5),'#8a5a2b',-.35,.6,-.1),part(SG(.18,6,4),'#ff7aa0',.7,.3,.6),part(SG(.18,6,4),'#ffd23f',.9,.3,.1),part(SG(.5,8,6),'#ffffff',1.2,-.2,.9,1.2,.6,1)];return merge(L)})();
 G.goldStar=merge([part(CY(.35,.45,.4,10),'#ffffff',0,.2,0),part(CY(.06,.06,.6,5),'#e8e8e8',0,.7,0),part(ext(starShape(5,.55,.25),.18,.05,2),'#ffd84a',0,1.4,0)]);
 // ===== 水晶洞窟 =====
 const shard=(L,x,z,r,h,a,t,col)=>{const pr=CY(r,r,h,6),tip=CO(r,h*.45,6);L.push(limb(pr,col,x,0,z,h,a,t));const dx=Math.sin(t)*Math.cos(a),dy=Math.cos(t),dz=-Math.sin(t)*Math.sin(a);L.push(limb(tip,col,x+dx*h,dy*h,z+dz*h,h*.45,a,t))};
 G.cluster=(()=>{const L=[];shard(L,0,0,.32,2.1,0,0,'#ffffff');shard(L,.35,.1,.22,1.4,0,.45,'#f0f0f0');shard(L,-.3,.15,.24,1.6,Math.PI,.4,'#ffffff');shard(L,.05,.4,.18,1.1,-Math.PI/2,.5,'#e8e8e8');shard(L,-.1,-.35,.2,1.25,Math.PI/2,.42,'#f4f4f4');L.push(part(lumpy(8.8,8,5),'#4a3b7a',0,.05,0,.8,.3,.7));return merge(L)})();
 G.stalag=merge([part(lumpy(1.9,8,8,.1),'#ffffff',0,1.1,0,.55,1.25,.55),part(CO(.55,2.4,8),'#ffffff',0,1.6,0),part(CO(.3,1.3,7),'#e8e8e8',.55,.65,.2),part(CO(.25,.9,7),'#e8e8e8',-.5,.45,-.1)]);
 G.glowMush=merge([part(CY(.12,.18,.75,7),'#e8e0ff',0,.37,0),part(HS(.5,12,5),'#ffffff',0,.7,0,1,.75,1),...[[.2,.95,.2],[-.22,.92,.15],[.05,1.02,-.18]].map(p=>part(SG(.07,5,3),'#ffffff',...p)),part(CY(.08,.12,.45,6),'#e8e0ff',.5,.22,.25),part(HS(.3,10,4),'#ffffff',.5,.42,.25,1,.75,1)]);
 G.track=(()=>{const L=[];[-.55,.55].forEach(z=>L.push(part(new THREE.BoxGeometry(12,.12,.14),'#a0a8b8',0,.2,z)));for(let x=-5.8;x<6;x+=.8)L.push(part(new THREE.BoxGeometry(.32,.1,1.6),'#6e4522',x,.07,0));return merge(L)})();
 G.cart=(()=>{const L=[part(slab(1.9,1.25,.9,.2,.06),'#8a6a4a',0,.35,0),part(slab(2,1.35,.12,.2,.04),'#5a6a7a',0,1.2,0)];[[-.6,-.55],[.6,-.55],[-.6,.55],[.6,.55]].forEach(([x,z])=>L.push(part(CY(.25,.25,.1,10),'#3a3f4a',x,.3,z,1,1,1,Math.PI/2,0,0)));
  [[0,0,0],[.45,.1,.2],[-.45,.05,-.15],[.2,0,-.3]].forEach(([x,y,z],i)=>L.push(part(new THREE.OctahedronGeometry(.36),['#ff8fe0','#7ffcff','#c8a8ff','#ffe08a'][i],x,1.35+y,z,.8,1.3,.8,0,i,.2)));return merge(L)})();
 G.caveMount=merge([part(CO(7,9,9),'#3a2c66',0,4.5,0),part(CO(4.5,6,9),'#4a3b7a',4,3,1),part(CO(3,4,8),'#2e2454',-4.2,2,1)]);
 // ===== 機械城 =====
 G.gear=merge([part(ext(gearShape(10,1,.8,.28),.3,.05,4),'#ffffff'),part(CY(.2,.2,.42,8),'#8a96a8',0,0,0,1,1,1,Math.PI/2,0,0)]);
 G.gearPost=merge([part(new THREE.BoxGeometry(1.2,.3,.8),'#6f7c8e',0,.15,-.2),part(new THREE.BoxGeometry(.3,1.6,.3),'#8a96a8',0,1,-.4)]);
 G.gearFlat=merge([part(ext(gearShape(8,1,.78,.3),.18,.04,4),'#ffffff',0,.1,0,1,1,1,-Math.PI/2,0,0)]);
 G.pipes=(()=>{const L=[part(CY(.3,.3,3.2,8),'#ffffff',0,.5,0,1,1,1,0,0,Math.PI/2),part(SG(.36,10,7),'#e8e8e8',1.6,.5,0),part(CY(.3,.3,2.6,10),'#ffffff',1.6,1.8,0),part(SG(.34,10,7),'#e8e8e8',1.6,3.1,0),part(CY(.22,.22,1,8),'#ffffff',1.1,3.1,0,1,1,1,0,0,Math.PI/2)];
  [-1,0,1.15].forEach(x=>L.push(part(CY(.38,.38,.12,10),'#5a6a7a',x,.5,0,1,1,1,0,0,Math.PI/2)));[1.1,2.4].forEach(y=>L.push(part(CY(.38,.38,.12,10),'#5a6a7a',1.6,y,0)));
  L.push(part(new THREE.TorusGeometry(.32,.06,5,14),'#ff4f4f',.2,1.05,0,1,1,1,0,0,0),part(CY(.05,.05,.5,5),'#5a6a7a',.2,.8,0),part(CY(.4,.45,.3,10),'#5a6a7a',-1.6,.15,0));return merge(L)})();
 G.lamp=merge([part(CY(.35,.45,.3,8),'#4a5568',0,.15,0),part(CY(.1,.13,3.4,6),'#5a6578',0,1.85,0),part(CY(.17,.17,.12,6),'#ffc23f',0,1.2,0),part(CY(.38,.24,.25,8),'#4a5568',0,3.62,0),part(SG(.28,8,6),'#ffe2a0',0,3.38,0),part(SG(.1,6,4),'#ffc23f',0,3.85,0)]);
 G.bolts=(()=>{const L=[],R=rng(21);for(let i=0;i<7;i++){const a=R()*6.283,r=R()*.55,y=.06+(.55-r)*.5;if(i%3)L.push(part(CY(.16,.16,.1,6),'#e8e8e8',Math.cos(a)*r,y,Math.sin(a)*r,1,1,1,R(),R(),R()));else L.push(part(CY(.06,.06,.5,6),'#d8d8d8',Math.cos(a)*r,y+.05,Math.sin(a)*r,1,1,1,1.3,R()*3,0),part(CY(.14,.14,.1,6),'#e8e8e8',Math.cos(a)*r+.2,y+.05,Math.sin(a)*r,1,1,1,0,0,Math.PI/2))}L.push(part(SG(.55,10,6),'#bfc8d4',0,0,0,1,.35,1));return merge(L)})();
 const sl=(w,d,h,r,b)=>slab(w,d,h,r,b,3,1);G.robotSt=(()=>{const L=[part(CY(1.1,1.2,.5,10),'#6f7c8e',0,.25,0),part(sl(1.5,1,1.4,.35,.12),'#ff9a4a',0,.55,0),part(sl(1.3,1.05,1.05,.35,.12),'#fff1dc',0,2.0,0),part(new THREE.BoxGeometry(1,.6,.1),'#1f2a3a',0,2.52,.5),
  part(SG(.12,8,6),'#7ffcff',-.22,2.52,.56),part(SG(.12,8,6),'#7ffcff',.22,2.52,.56),part(CY(.04,.04,.5,5),'#8a96a8',0,3.3,0),part(SG(.13,8,6),'#ff4f5a',0,3.58,0),part(CY(.18,.18,.2,8),'#8a96a8',-.75,2.5,0,1,1,1,0,0,Math.PI/2),part(CY(.18,.18,.2,8),'#8a96a8',.75,2.5,0,1,1,1,0,0,Math.PI/2)];
  [-1,1].forEach(s=>L.push(limb(CY(.13,.13,.8,7),'#8a96a8',s*.8,1.75,0,.8,s>0?0:Math.PI,2.5),part(SG(.2,8,6),'#ffc23f',s*1.12,1.05,0)));L.push(part(ext(heartShape(),.1,.03,3),'#ff6b8a',0,1.3,.52,.18,.18,1));return merge(L)})();
 G.crateM=merge([part(new THREE.BoxGeometry(1.3,1.2,1.3),'#ffc93f',0,.6,0),part(new THREE.BoxGeometry(1.34,.16,1.34),'#4a3a2a',0,.35,0),part(new THREE.BoxGeometry(1.34,.16,1.34),'#ff8a3d',0,.55,0),part(new THREE.BoxGeometry(1.34,.16,1.34),'#4a3a2a',0,.75,0),part(new THREE.BoxGeometry(.7,.34,.04),'#5a3a22',0,1.0,.66),part(SG(.07,6,4),'#7dff9a',-.2,1.0,.69),part(SG(.07,6,4),'#ff5a4a',.2,1.0,.69)]);
 G.factory=merge([part(CY(2,2.4,9,12),'#c99a72',0,4.5,0),part(CY(2.1,2.1,.4,12),'#ffc23f',0,6,0),part(CY(2.15,2.15,.4,12),'#6f7c8e',0,8.6,0),part(CY(.7,.8,4,10),'#6f7c8e',1,11,0),part(CY(.85,.85,.3,10),'#ff6b4f',1,13,0),part(new THREE.BoxGeometry(5,4,4),'#e0b48a',-3,2,1),part(new THREE.BoxGeometry(5.2,.3,4.2),'#6f7c8e',-3,4.1,1)]);
 G.battery=merge([part(CY(.35,.35,1,10),'#62d26f',0,.5,0),part(CY(.36,.36,.25,10),'#2d3748',0,.95,0),part(CY(.12,.12,.15,8),'#c9d2de',0,1.15,0),part(new THREE.BoxGeometry(.08,.3,.02),'#ffffff',0,.5,.36),part(new THREE.BoxGeometry(.3,.08,.02),'#ffffff',0,.5,.36)]);
 G.neon=merge([part(CY(.1,.12,2.6,6),'#6a5440',0,1.3,0),part(CY(.3,.38,.2,8),'#6a5440',0,.1,0),part(panel(1.9,1.2,.26,.3,.08),'#ff8a3d',0,1.8,.13),part(panel(1.6,.92,.08,.24,.03),'#ffe9b0',0,1.94,.2),part(ext(heartShape(),.08,.02,3),'#ff5a7a',-.42,2.42,.26,.24,.24,1),part(SG(.13,8,6),'#ffa02f',.12,2.4,.24,1,1,.6),part(SG(.13,8,6),'#ffa02f',.5,2.4,.24,1,1,.6)]);
 // ===== 彩虹仙境 =====
 // 圓鼓鼓的愛心（兩顆球當上瓣＋一顆球＋倒圓錐尖）：比擠出的平面心形柔和
 const puffHeart=(L,x,y,z,k,col,hi,lo)=>{const a=lo?6:k>.5?10:6,b=lo?4:k>.5?6:4;L.push(part(SG(.9,a,b),col,x-.66*k,y+.6*k,z,k,k,.8*k),part(SG(.9,a,b),col,x+.66*k,y+.6*k,z,k,k,.8*k),part(SG(.95,a,b),col,x,y,z,1.05*k,.95*k,.78*k),part(CO(.98,1.15,a),col,x,y-.72*k,z,k,k,.74*k,Math.PI,0,0));
  if(hi)L.push(part(SG(.26,8,6),'#ffffff',x-.7*k,y+.85*k,z+.6*k,k,.8*k,.5*k))};
 G.heartTree=(()=>{const L=[part(CY(.25,.38,2.4,7),'#c08a5a',0,1.2,0)];puffHeart(L,0,3.35,0,1,'#f2f2f2',1);puffHeart(L,-1.25,2.6,.45,.34,'#ffffff');puffHeart(L,1.2,3.0,.4,.3,'#ffffff');return merge(L)})();
 G.heartTree_lo=(()=>{const L=[part(CY(.25,.38,2.4,5),'#c08a5a',0,1.2,0)];puffHeart(L,0,3.35,0,1,'#f2f2f2',0,1);puffHeart(L,-1.25,2.6,.45,.34,'#ffffff',0,1);puffHeart(L,1.2,3.0,.4,.3,'#ffffff',0,1);return merge(L)})();
  G.starFl=(()=>{const L=[],cols=['#ffd84a','#ff8ac4','#7fc8ff'];[[0,1.1,0],[.45,.8,.2],[-.4,.7,.1]].forEach(([x,h,z],i)=>{L.push(part(CY(.04,.05,h,3),'#5cbf4a',x,h/2,z),part(new THREE.ExtrudeGeometry(starShape(5,.32,.15),{depth:.1,bevelEnabled:false}).translate(0,0,-.05),cols[i],x,h+.1,z),part(SG(.08,4,3),'#ffffff',x,h+.1,z+.1))});L.push(part(SG(.22,6,4),'#6ccc50',0,.08,0,1.8,.4,1.4));return merge(L)})();
 G.treeR=TREE('#ffb8d8','#fff0f8',0,0,'#c08a5a');G.treeR2=TREE('#b8e0ff','#f0f8ff',0,0,'#c08a5a');G.treeR_lo=TREE('#ffb8d8','#fff0f8',0,1,'#c08a5a');G.treeR2_lo=TREE('#b8e0ff','#f0f8ff',0,1,'#c08a5a');
 G.rbowBig=G.rbow;
}

/* ---------- 狀態 ---------- */
const W=SE.world={root:null,padTop:.75,cullX:42}; // cullX：玩家左右多少公尺內的裝飾才畫（直向鏡頭拉遠時 game 可調大）
let scene,root,hemi,dir,skyCol=C(SE.BASE.sky),fog;
let dyn=[];          // 每幀要動的東西 {mesh,items,fn}
let padMesh,heartMesh,lockMesh,incN={n:-1},padN=0,padStates=[];
let tm={},beltSpeed=0,tierNow=0;
let signs=[],signLast=0,signPending=false,signCheckT=0;
let safety={},smoke=[];
let parts={};let CULL=[];
/* 區域延遲建立：REG[i] 對應 regions()[i]（0=基地、1..12=生態域）。init 只建基地＋第 1 區，其餘在閒置時間分步建立；
   玩家所在區 ±1 一定建好（沒建好就立刻補建），±2 閒置預先建，離開 ±3 以外的區整個釋放（地面大貼圖、招牌、拱門）。 */
let REG=[],curReg=null,FR=null;const FRM=new THREE.Matrix4(),FRF=new THREE.Frustum();
const cpush=e=>{e.reg=curReg;CULL.push(e);return e};
const dpush=e=>{e.reg=curReg;dyn.push(e);return e};

/* ---------- 地面 ---------- */
const PAL={base:['#8fdc6a','#82d15e','#cdeea0'],forest:['#6cc650','#5db744','#a5dd6e'],lake:['#7fd0a8','#6cc29a','#a8e6c8'],desert:['#f2cf7a','#e8bf62','#f8e2a6'],snow:['#e4eef8','#c9d9ec','#f1f6fc'],volcano:['#6b3a2e','#5a2f25','#83493a'],space:['#2b2350','#241d45','#3a3070'],
 candy:['#ffb8dc','#f6a0cb','#fff4f9'],ocean:['#e9d7a6','#d9c38e','#f5ead0'],cloud:['#bfe1ff','#a8d2fb','#ffeab4'],crystal:['#5b4a8f','#4a3b7a','#9a88d8'],robot:['#cdbda4','#bba98e','#f2e6cf'],rainbow:['#d8f5c8','#c2eaae','#ffffff']};
const lastOf=i=>i!=null&&i%SE.CHL===SE.CHL-1;   // 每章最後一區
const LASTB=SE.NB-1,LASTK=KINDS[LASTB];
const YA=-420,YB=1180; // 地面貼圖涵蓋 y 範圍（px）
const pathTop=x=>320+Math.sin(x/140)*30, pathBot=x=>450+Math.sin(x/160)*30;
function regions(){const R=[{kind:'base',xa:-900,xb:800}];BI.forEach((b,i)=>R.push({kind:KINDS[i],xa:b.x0,xb:lastOf(i)?b.x1+800:b.x1,bi:i}));return R}
function paintGround(reg,prev,next,deco){
 const cw=1536,ch=768,c=canvas(cw,ch),g=c.getContext('2d'),{xa,xb,kind}=reg,pal=PAL[kind],R=rng(xa+911);
 const sx=cw/(xb-xa),sy=ch/(YB-YA);g.setTransform(sx,0,0,sy,-xa*sx,-YA*sy);
 const W_=xb-xa,H_=YB-YA,rx=()=>xa+R()*W_,ry=()=>YA+R()*H_;
 g.fillStyle=pal[0];g.fillRect(xa,YA,W_,H_);
 g.fillStyle=mixHex(pal[0],pal[1],.65);for(let i=0;i<W_/16;i++){g.beginPath();g.ellipse(rx(),ry(),24+R()*44,12+R()*18,R()*.4-.2,0,7);g.fill()}
 // 生態域細節
 if(kind==='base'||kind==='forest'||kind==='lake'){g.strokeStyle=rgba(pal[1],.9);g.lineWidth=3;g.lineCap='round';for(let i=0;i<W_/3;i++){const x=rx(),y=ry();g.beginPath();g.moveTo(x-4,y-7);g.lineTo(x,y);g.lineTo(x+4,y-8);g.stroke()}
  g.fillStyle=kind==='lake'?'rgba(255,255,255,.7)':'rgba(255,240,140,.85)';for(let i=0;i<W_/12;i++){g.beginPath();g.arc(rx(),ry(),2.2,0,7);g.fill()}}
 if(kind==='desert'){g.strokeStyle='rgba(217,169,78,.8)';g.lineWidth=4;g.lineCap='round';for(let i=0;i<W_/45;i++){const x=rx(),y=ry();g.beginPath();g.arc(x,y+60,60+R()*30,Math.PI*1.25,Math.PI*1.75);g.stroke()}
  g.fillStyle='rgba(201,154,90,.7)';for(let i=0;i<W_/8;i++){g.beginPath();g.ellipse(rx(),ry(),3,2,0,0,7);g.fill()}}
 if(kind==='snow'){for(let i=0;i<W_/22;i++){const x=rx(),y=ry(),r=40+R()*80;const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(120,150,195,.20)');gr.addColorStop(1,'rgba(120,150,195,0)');g.fillStyle=gr;g.beginPath();g.ellipse(x,y,r*1.4,r*.6,0,0,7);g.fill()}
  g.lineCap='round';for(let i=0;i<W_/30;i++){const x=rx(),y=ry(),w=40+R()*70;g.strokeStyle='rgba(140,165,205,.32)';g.lineWidth=7;g.beginPath();g.arc(x,y+w*.9,w,Math.PI*1.3,Math.PI*1.7);g.stroke();g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=3;g.beginPath();g.arc(x,y+w*.9-5,w,Math.PI*1.32,Math.PI*1.6);g.stroke()}
  for(let i=0;i<W_/70;i++){const x=rx(),y=ry();if(Math.abs(y-385)<90)continue;g.fillStyle='#c6e4fb';g.beginPath();g.ellipse(x,y,50+R()*50,16+R()*12,0,0,7);g.fill();g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=4;g.beginPath();g.moveTo(x-25,y-3);g.lineTo(x-5,y-7);g.moveTo(x+5,y+4);g.lineTo(x+20,y+1);g.stroke()}
  g.fillStyle='#ffffff';for(let i=0;i<W_/14;i++){g.beginPath();g.arc(rx(),ry(),1.6,0,7);g.fill()}}
 if(kind==='volcano'){g.lineCap='round';g.lineJoin='round';for(let i=0;i<W_/32;i++){const x=rx(),y=ry(),pts=[[x,y]];let a=R()*6.28;for(let k=0;k<4;k++){a+=R()-.5;pts.push([pts[k][0]+Math.cos(a)*(14+R()*14),pts[k][1]+Math.sin(a)*(8+R()*8)])}
   g.strokeStyle='#2e1712';g.lineWidth=9;g.beginPath();pts.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.stroke();g.strokeStyle='#ff8a1f';g.shadowColor='#ff6a00';g.shadowBlur=10;g.lineWidth=4;g.stroke();g.shadowBlur=0;g.strokeStyle='#ffd23f';g.lineWidth=1.5;g.stroke()}
  g.fillStyle='rgba(30,14,10,.35)';for(let i=0;i<W_/50;i++){g.beginPath();g.ellipse(rx(),ry(),30+R()*40,12+R()*14,0,0,7);g.fill()}}
 if(kind==='space'){for(let i=0;i<W_/40;i++){const x=rx(),y=ry(),r=60+R()*90,gr=g.createRadialGradient(x,y,0,x,y,r);const cc=['#6a3fb0','#2f5fb0','#b03f8a'][R()*3|0];gr.addColorStop(0,rgba(cc,.35));gr.addColorStop(1,rgba(cc,0));g.fillStyle=gr;g.beginPath();g.ellipse(x,y,r,r*.5,0,0,7);g.fill()}
  for(let i=0;i<W_/4;i++){g.fillStyle=R()<.3?'#ffe08a':'#ffffff';g.globalAlpha=.4+R()*.6;g.beginPath();g.arc(rx(),ry(),R()*2.2+.5,0,7);g.fill()}g.globalAlpha=1}

 if(kind==='candy'){g.globalAlpha=.85;for(let i=0;i<W_/40;i++){const x=rx(),y=ry(),r=26+R()*40;g.fillStyle=R()<.5?'#fff0f7':'#ffd2ea';g.beginPath();for(let k=0;k<9;k++){const a=k/9*6.283;g.arc(x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.45,r*.32,0,7)}g.fill()}g.globalAlpha=1;
  const SPC=['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#b98cff','#ffffff','#ff9a3d'];g.globalAlpha=.8;for(let i=0;i<W_/11;i++){const x=rx(),y=ry();g.save();g.translate(x,y);g.rotate(R()*3.14);g.fillStyle=SPC[R()*SPC.length|0];rr(g,-6,-2,12,4.4,2.2);g.fill();g.restore()}g.globalAlpha=1
  for(let i=0;i<W_/60;i++){const x=rx(),y=ry();g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.arc(x,y,8+R()*6,0,7);g.fill();g.fillStyle='rgba(255,120,180,.35)';g.beginPath();g.arc(x+3,y+3,4,0,7);g.fill()}}
 if(kind==='ocean'){g.strokeStyle='rgba(201,168,110,.6)';g.lineWidth=4;g.lineCap='round';for(let i=0;i<W_/40;i++){const x=rx(),y=ry();g.beginPath();g.arc(x,y+50,50+R()*30,Math.PI*1.28,Math.PI*1.72);g.stroke()}
  g.lineJoin='round';for(let i=0;i<W_/7;i++){const x=rx(),y=ry(),w=18+R()*26;g.strokeStyle=R()<.5?'rgba(150,225,255,.55)':'rgba(220,250,255,.6)';g.lineWidth=2.5+R()*2;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+w*.3,y-8,x+w*.6,y+8,x+w,y+R()*6-3);g.stroke()}
  for(let i=0;i<W_/18;i++){const x=rx(),y=ry();g.fillStyle=['#ffd0c0','#ffffff','#f7c8e0'][R()*3|0];g.beginPath();g.arc(x,y,2.4,0,7);g.fill()}}
 if(kind==='cloud'){for(let i=0;i<W_/26;i++){const x=rx(),y=ry(),r=30+R()*46;const B=[[0,0,1],[-.7,.15,.7],[.7,.12,.75],[-.25,-.35,.6],[.3,-.3,.62]];
   g.fillStyle='rgba(140,165,215,.42)';B.forEach(([a,b,c])=>{g.beginPath();g.arc(x+a*r,y+b*r*.6+7,c*r*.55,0,7);g.fill()});g.fillStyle='#ffffff';B.forEach(([a,b,c])=>{g.beginPath();g.arc(x+a*r,y+b*r*.6,c*r*.55,0,7);g.fill()})}
  for(let i=0;i<W_/16;i++){g.fillStyle=R()<.5?'rgba(255,230,140,.8)':'rgba(170,210,255,.7)';g.beginPath();g.arc(rx(),ry(),2.2,0,7);g.fill()}}
 if(kind==='crystal'){g.lineCap='round';g.lineJoin='round';for(let i=0;i<W_/26;i++){const x=rx(),y=ry(),pts=[[x,y]];let a=R()*6.28;for(let k=0;k<4;k++){a+=R()-.5;pts.push([pts[k][0]+Math.cos(a)*(14+R()*16),pts[k][1]+Math.sin(a)*(8+R()*8)])}
   g.strokeStyle='#332a5c';g.lineWidth=6;g.beginPath();pts.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.stroke()}
  for(let i=0;i<W_/36;i++){const x=rx(),y=ry(),r=30+R()*50;g.fillStyle='rgba(40,30,80,.35)';g.beginPath();g.ellipse(x,y,r,r*.45,0,0,7);g.fill()}
  for(let i=0;i<W_/9;i++){const x=rx(),y=ry(),cc=['#7ffcff','#ff8fe0','#c8a8ff'][R()*3|0];g.fillStyle=cc;g.shadowColor=cc;g.shadowBlur=8;g.beginPath();g.arc(x,y,1.6+R()*1.8,0,7);g.fill()}g.shadowBlur=0}
  if(kind==='robot'){const TS=96;g.lineWidth=4;for(let x=Math.floor(xa/TS)*TS;x<xb;x+=TS)for(let y=Math.floor(YA/TS)*TS;y<YB;y+=TS){const v=R();g.fillStyle=v<.12?'#c2b096':v<.22?'#d8cab2':pal[0];g.fillRect(x,y,TS,TS);g.strokeStyle='#a8937a';g.strokeRect(x+2,y+2,TS-4,TS-4);g.strokeStyle='rgba(255,250,235,.45)';g.beginPath();g.moveTo(x+5,y+TS-6);g.lineTo(x+5,y+5);g.lineTo(x+TS-6,y+5);g.stroke();
   if(v>.5){g.fillStyle='#a08a6c';[[10,10],[TS-10,10],[10,TS-10],[TS-10,TS-10]].forEach(([a,b])=>{g.beginPath();g.arc(x+a,y+b,3.6,0,7);g.fill()})}
   // 暖色點綴：黃黑警示角、橘色齒輪貼花、琥珀色地燈
   if(v>.86&&v<.9){g.save();g.beginPath();g.rect(x+6,y+6,TS-12,TS-12);g.clip();for(let k=-TS;k<TS*2;k+=22){g.fillStyle=(k/22|0)%2?'#ffc23f':'#4a3a2a';g.beginPath();g.moveTo(x+k,y+TS);g.lineTo(x+k+11,y+TS);g.lineTo(x+k+11+TS*.5,y+TS*.5);g.lineTo(x+k+TS*.5,y+TS*.5);g.closePath();g.fill()}g.restore()}
   else if(v>.8&&v<.86){const cx=x+TS/2,cy=y+TS/2,ro=28,ri=21,n=8;g.fillStyle='rgba(240,140,60,.55)';g.beginPath();for(let k=0;k<n*4;k++){const a=k/(n*4)*6.283,r=(k%4<2)?ro:ri;g.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r)}g.closePath();g.fill();g.fillStyle=pal[0];g.beginPath();g.arc(cx,cy,8,0,7);g.fill()}
   else if(v>.93){g.strokeStyle='rgba(140,115,85,.55)';g.lineWidth=3;for(let k=1;k<5;k++){g.beginPath();g.moveTo(x+14,y+k*TS/5);g.lineTo(x+TS-14,y+k*TS/5);g.stroke()}g.lineWidth=4}
   if(v>.28&&v<.4){const cx=x+TS,cy=y+TS;g.globalCompositeOperation='lighter';const gr=g.createRadialGradient(cx,cy,0,cx,cy,40);gr.addColorStop(0,'rgba(255,170,70,.9)');gr.addColorStop(1,'rgba(255,140,40,0)');g.fillStyle=gr;g.beginPath();g.arc(cx,cy,40,0,7);g.fill();g.globalCompositeOperation='source-over';g.fillStyle='#ffe08a';g.beginPath();g.arc(cx,cy,7,0,7);g.fill();g.strokeStyle='#c07a2a';g.lineWidth=2;g.stroke();g.lineWidth=4}}
  for(let i=0;i<W_/120;i++){const x=rx(),y=ry();g.fillStyle='rgba(120,90,60,.14)';g.beginPath();g.ellipse(x,y,30+R()*30,12+R()*10,0,0,7);g.fill()}}
 if(TH[kind])paintTH(g,kind,{xa,xb,W_,H_,R,rx,ry,pal});
 if(kind==='rainbow'){for(let i=0;i<W_/5;i++){const x=rx(),y=ry();g.fillStyle=['#ffffff','#ffd0e8','#fff0a0','#d0e8ff','#e8d0ff'][R()*5|0];g.globalAlpha=.85;g.beginPath();for(let k=0;k<5;k++){const a=k/5*6.283;g.moveTo(x,y);g.arc(x+Math.cos(a)*2.6,y+Math.sin(a)*2.6,2.4,0,7)}g.fill();g.globalAlpha=1}
  g.strokeStyle='rgba(130,200,110,.8)';g.lineWidth=3;g.lineCap='round';for(let i=0;i<W_/4;i++){const x=rx(),y=ry();g.beginPath();g.moveTo(x-4,y-7);g.lineTo(x,y);g.lineTo(x+4,y-8);g.stroke()}}
 // 裝飾物影子、發光暈
 deco.forEach(d=>{if(d.y<YA-50||d.y>YB+50||d.hover)return;const r=d.sh;if(!r)return;const cx=d.x+r*.38,cy=d.y+r*.3;g.save();g.translate(cx,cy);g.scale(1.25,.7);const gr=g.createRadialGradient(0,0,0,0,0,r);gr.addColorStop(0,'rgba(20,30,10,.3)');gr.addColorStop(.7,'rgba(20,30,10,.24)');gr.addColorStop(1,'rgba(20,30,10,0)');g.fillStyle=gr;g.beginPath();g.arc(0,0,r,0,7);g.fill();g.restore()});
 deco.forEach(d=>{if(!d.glow)return;const r=d.glow,gc=d.glowC||'#ff781e';g.globalCompositeOperation='lighter';const gr=g.createRadialGradient(d.x,d.y,0,d.x,d.y,r);gr.addColorStop(0,rgba(gc,.7));gr.addColorStop(1,rgba(gc,0));g.fillStyle=gr;g.beginPath();g.ellipse(d.x,d.y,r,r*.62,0,0,7);g.fill();g.globalCompositeOperation='source-over'});
 deco.forEach(d=>{if(!d.ring)return;g.fillStyle=d.ring[0];g.beginPath();g.ellipse(d.x,d.y,d.ring[1],d.ring[2],0,0,7);g.fill()});
 // 與相鄰區的交界：漸層融合
 const blend=(col,x0,x1,clip)=>{const gr=g.createLinearGradient(x0,0,x1,0);gr.addColorStop(0,rgba(col,1));gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(Math.min(x0,x1),YA,Math.abs(x1-x0),H_)};
 const BW=170;
 if(prev)blend(mixHex(PAL[prev][0],pal[0]),xa,xa+BW);if(next)blend(mixHex(PAL[next][0],pal[0]),xb,xb-BW);
 // 上下邊緣淡出到地色（接遠方大地面）
 [[YA,YA+90],[YB,YB-90]].forEach(([a,b])=>{const gr=g.createLinearGradient(0,a,0,b);gr.addColorStop(0,rgba(pal[0],1));gr.addColorStop(1,rgba(pal[0],0));g.fillStyle=gr;g.fillRect(xa,Math.min(a,b),W_,90)});
 // 小路
 const px0=kind==='base'?150:xa;
 const pathP=()=>{g.beginPath();g.moveTo(px0,pathTop(px0));for(let x=px0;x<=xb;x+=20)g.lineTo(x,pathTop(x));for(let x=xb;x>=px0;x-=20)g.lineTo(x,pathBot(x));g.closePath()};
 g.save();pathP();g.fillStyle=pal[2];g.fill();g.lineWidth=7;g.strokeStyle=rgba(pal[1],.85);g.stroke();g.clip();
 g.fillStyle=rgba(pal[1],.45);for(let i=0;i<W_/16;i++){const x=xa+R()*W_,y=300+R()*180;g.beginPath();g.ellipse(x,y,6+R()*6,3+R()*3,0,0,7);g.fill()}
 pathDeco(g,kind,xa,xb,R,pal);
 if(prev)blend(mixHex(PAL[prev][2],pal[2]),xa,xa+BW);if(next)blend(mixHex(PAL[next][2],pal[2]),xb,xb-BW);
 g.restore();pathEdge(g,kind,px0,xb,R,pal);
 if(kind==='base'){
  // 寵物樂園草地、孵化器下方地墊、家門前步道、安全區字
  const P=SE.PEN;g.fillStyle='#b9e98f';rr(g,P.x0-12,P.y0-12,P.x1-P.x0+24,P.y1-P.y0+24,30);g.fill();g.strokeStyle='#7fc95a';g.lineWidth=6;g.stroke();
  g.fillStyle='rgba(255,255,255,.55)';for(let i=0;i<120;i++){g.beginPath();g.arc(P.x0+R()*(P.x1-P.x0),P.y0+R()*(P.y1-P.y0),2.5,0,7);g.fill()}
  const I=SE.INCUBATOR;const gr=g.createRadialGradient((I.x0+I.x1)/2,(I.y0+I.y1)/2,40,(I.x0+I.x1)/2,(I.y0+I.y1)/2,320);gr.addColorStop(0,'rgba(0,0,0,.25)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.beginPath();g.ellipse((I.x0+I.x1)/2,(I.y0+I.y1)/2+10,280,170,0,0,7);g.fill();
  const H=SE.HOUSE;g.fillStyle='rgba(0,0,0,.22)';g.beginPath();g.ellipse((H.x0+H.x1)/2,H.y1-50,125,90,0,0,7);g.fill();
   const T=SE.TMR;g.fillStyle='rgba(0,0,0,.25)';rr(g,T.x0-4,T.y0+8,T.x1-T.x0+16,T.y1-T.y0+8,20);g.fill();
  const sg=g.createRadialGradient(728,382,10,728,382,70);sg.addColorStop(0,'rgba(255,255,255,.55)');sg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sg;g.beginPath();g.ellipse(728,382,70,58,0,0,7);g.fill();
 drawIcon(g,'safe',728,372,36);txt(g,'安全區',728,418,20,'#ffffff','#4a2a12',6);baseCv={g,tex:null};
 }
 const tx=new THREE.CanvasTexture(c);tx.anisotropy=8;if(kind==='base'&&baseCv)baseCv.tex=tx;
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry((xb-xa)*K,(YB-YA)*K),new THREE.MeshLambertMaterial({map:tx,color:GROUNDK}));
 if(kind==='base'||kind==='forest')GMATS.push({mat:mesh.material,w:(xb-xa)*K,h:(YB-YA)*K});mesh.rotation.x=-Math.PI/2;mesh.position.set((xa+xb)/2*K,0,(YA+YB)/2*K);root.add(mesh);cpush({m:mesh,x0:xa*K-20,x1:xb*K+20,box:new THREE.Box3(new V3(xa*K,-.2,YA*K),new V3(xb*K,.2,YB*K))});if(curReg)curReg.tex.push(tx);
}
// 新區小路花樣（在小路 clip 內）
function pathDeco(g,kind,xa,xb,R,pal){
 if(kind==='candy'){const SPC=['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#b98cff'];for(let i=0;i<(xb-xa)/9;i++){const x=xa+R()*(xb-xa),y=290+R()*200;g.save();g.translate(x,y);g.rotate(R()*3.14);g.fillStyle=SPC[R()*5|0];rr(g,-5,-1.8,10,3.6,1.8);g.fill();g.restore()}}
 if(kind==='ocean'){g.strokeStyle='rgba(140,215,255,.5)';g.lineWidth=3;for(let i=0;i<(xb-xa)/10;i++){const x=xa+R()*(xb-xa),y=300+R()*180,w=16+R()*20;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+w*.3,y-6,x+w*.6,y+6,x+w,y);g.stroke()}}
 if(kind==='cloud'){g.strokeStyle='rgba(200,150,70,.45)';g.lineWidth=3;for(let x=xa;x<xb;x+=30){g.beginPath();g.moveTo(x,pathTop(x));g.lineTo(x,pathBot(x));g.stroke()}
  g.fillStyle='rgba(255,255,255,.5)';for(let x=xa;x<xb;x+=30){g.fillRect(x+4,pathTop(x)+6,20,4)}}
 if(kind==='crystal'){g.fillStyle='rgba(255,255,255,.18)';for(let i=0;i<(xb-xa)/14;i++){const x=xa+R()*(xb-xa),y=300+R()*180;g.beginPath();g.ellipse(x,y,10+R()*10,4+R()*3,0,0,7);g.fill()}}
 if(kind==='robot'){g.fillStyle='rgba(255,200,40,.85)';for(let x=xa+20;x<xb;x+=80){const m=(pathTop(x)+pathBot(x))/2;g.beginPath();g.moveTo(x,m-22);g.lineTo(x+18,m);g.lineTo(x,m+22);g.lineTo(x-10,m+22);g.lineTo(x+8,m);g.lineTo(x-10,m-22);g.closePath();g.fill()}}
 if(kind==='rainbow'){const RB=['#ffb3c1','#ffd6a0','#fff3a0','#c8f0b0','#b8dcff','#dcc8ff'];RB.forEach((c,k)=>{g.beginPath();for(let x=xa-20;x<=xb+20;x+=20){const t=pathTop(x),b=pathBot(x);g.lineTo(x,t+(b-t)*k/6)}for(let x=xb+20;x>=xa-20;x-=20){const t=pathTop(x),b=pathBot(x);g.lineTo(x,t+(b-t)*(k+1)/6)}g.closePath();g.fillStyle=c;g.fill()});
  g.fillStyle='rgba(255,255,255,.7)';for(let i=0;i<(xb-xa)/12;i++){const x=xa+R()*(xb-xa),y=300+R()*180;g.beginPath();g.arc(x,y,2,0,7);g.fill()}}
 if(TH[kind])pathTH(g,kind,{xa,xb,R,pal,W_:xb-xa})}
// 新區小路邊緣（clip 外）：糖霜滴、發光邊、黃黑警示線…
function pathEdge(g,kind,xa,xb,R,pal){
 if(kind==='candy'){g.fillStyle=pal[2];for(let x=xa;x<xb;x+=16){const t=pathTop(x),b=pathBot(x),d=R();g.beginPath();g.arc(x,t,7,Math.PI,0);g.fill();if(d<.3){rr(g,x-3.5,b-4,7,10+R()*12,3.5);g.fill()}g.beginPath();g.arc(x,b,6.5,0,Math.PI);g.fill()}}
 if(kind==='crystal'){g.save();g.strokeStyle='#7ffcff';g.shadowColor='#7ffcff';g.shadowBlur=12;g.lineWidth=3;[pathTop,pathBot].forEach(f=>{g.beginPath();for(let x=xa;x<=xb;x+=20)x===xa?g.moveTo(x,f(x)):g.lineTo(x,f(x));g.stroke()});g.restore()}
 if(kind==='robot'){[pathTop,pathBot].forEach((f,s)=>{for(let x=xa;x<xb;x+=24){const y=f(x)+(s?3:-3);g.fillStyle=(x/24|0)%2?'#ffc23f':'#3a3f4a';g.beginPath();g.moveTo(x,y-4);g.lineTo(x+12,y-4);g.lineTo(x+24,y+4);g.lineTo(x+12,y+4);g.closePath();g.fill()}})}
 if(kind==='cloud'){g.fillStyle='#ffffff';for(let x=xa;x<xb;x+=22){[pathTop,pathBot].forEach((f,s)=>{g.beginPath();g.arc(x+R()*6,f(x)+(s?4:-4),9+R()*5,0,7);g.fill()})}}
 if(kind==='rainbow'){g.fillStyle='#ffffff';for(let x=xa;x<xb;x+=18){[pathTop,pathBot].forEach(f=>{g.beginPath();g.arc(x,f(x),4,0,7);g.fill()})}}
 if(TH[kind])edgeTH(g,kind,{xa,xb,R,pal})}
function underGround(R){   // R＝基地＋這一章的 6 區
 const LASTK=R[R.length-1].kind; // 一整片超大地面（貼圖範圍外），頂點色在區與區之間漸變
 const xs=[];R.forEach((r,i)=>{xs.push([r.xa*K,i?mixHex(PAL[R[i-1].kind][0],PAL[r.kind][0]):PAL[r.kind][0]]);xs.push([(r.xa+r.xb)/2*K,PAL[r.kind][0]])});xs.push([R[R.length-1].xb*K,PAL[LASTK][0]]);
 xs.unshift([-200,PAL.base[0]]);xs.push([R[R.length-1].xb*K+300,PAL[LASTK][0]]);
 const P=[],Co=[],I=[];xs.forEach(([x,c],i)=>{const cc=C(c);[-160,200].forEach(z=>{P.push(x,-.03,z);Co.push(cc.r,cc.g,cc.b)});if(i){const a=(i-1)*2;I.push(a,a+1,a+2,a+1,a+3,a+2)}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(Co,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(P.map((_,i)=>i%3===1?1:0),3));g.setIndex(I);
 const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,color:GROUNDK}));root.add(m);return m;
}

/* ---------- 裝飾物配置 ---------- */
const nearNest=(x,y,r=110)=>SE.NEST_POS.some(n=>Math.hypot(n.x-x,n.y-y)<r);
function placer(seed){
 const R=rng(seed),list=[],ob=[];
 const free=(x,y,r)=>!ob.some(o=>Math.hypot(o.x-x,(o.y-y)*1.2)<(o.r+r)*.75);
 const api={R,list,ob,
  block(x,y,r){ob.push({x,y,r})},
  add(type,x,y,o={}){const it=Object.assign({type,x,y,s:1,ry:R()*6.283},o);list.push(it);ob.push({x,y,r:o.r||30});return it},
  scatter(n,xa,xb,ya,yb,pick,opt={}){let tries=0,k=0;while(k<n&&tries<n*12){tries++;const x=xa+R()*(xb-xa),y=ya+R()*(yb-ya);
    if(opt.clear!==false&&y>-20&&y<790&&(nearNest(x,y)||Math.abs(y-385)<(opt.path||105)))continue;if(opt.ok&&!opt.ok(x,y))continue;
    const p=pick(R,x,y);if(!p)continue;const r=p.r||30;if(!free(x,y,r))continue;api.add(p.type,x,y,p);k++}}};
 return api}
const T=(type,s,r,sh,extra)=>Object.assign({type,s,r,sh},extra||{});
const tint=(R,cols,v=.12)=>{const c=C(cols[R()*cols.length|0]);const k=1-v/2+R()*v;return c.multiplyScalar(k)};
function kitFor(kind){
 if(TH[kind])return kitFromTH(TH[kind]);
 const rs=(R,a,b)=>a+R()*(b-a);
 if(kind==='base'||kind==='forest'){const tr=R=>{const s=rs(R,.85,1.2),q=R();return T(q<.4?'treeA':q<.8?'treeB':'treeF',s,52*s,48*s,{c:tint(R,['#ffffff'])})};
  return{tall:tr,
   low:(R)=>{const q=R();if(q<.4)return T('bush',rs(R,.7,1.1),30,26,{c:tint(R,['#4fb84a','#5cc85a','#3fa848'])});if(q<.65)return T('flowers',rs(R,.9,1.3),18,0);if(q<.8)return T('mush',rs(R,.8,1.2),18,14);if(q<.9)return T('stump',rs(R,.8,1.1),22,20);return T('rock',rs(R,.5,.9),24,22,{c:tint(R,['#9aa6b0','#aab4bc'])})},
   bg:(R)=>R()<.35?T('blob',1,240,0,{sx:rs(R,9,15),sy:rs(R,3,5),sz:rs(R,6,9),c:tint(R,['#3f9a48','#4aa84f','#378f42']),y0:-1}):T(R()<.5?'treeA':'treeB',rs(R,1.6,2.3),90,0,{c:tint(R,['#ffffff'])})}}
 if(kind==='lake')return{tall:R=>{const q=R();if(q<.6){const s=rs(R,.85,1.15);return T(R()<.5?'treeL':'treeL2',s,50*s,46*s,{c:tint(R,['#ffffff'])})}return q<.85?T('reeds',rs(R,.9,1.3),24,16):T('rock',rs(R,.6,1),26,22,{c:tint(R,['#a7b8b0','#b8c8c0'])})},
   low:R=>{const q=R();if(q<.4)return T('reeds',rs(R,.7,1.1),22,14);if(q<.65)return T('flowers',rs(R,.9,1.2),18,0);if(q<.82)return T('bush',rs(R,.7,1),28,24,{c:tint(R,['#4fbf8a','#5cc89a'])});return T('rock',rs(R,.5,.9),24,20,{c:tint(R,['#a7b8b0','#98aaa2'])})},
   bg:R=>R()<.4?T('blob',1,240,0,{sx:rs(R,9,15),sy:rs(R,3,5),sz:rs(R,6,9),c:tint(R,['#4fae8a','#5cbf9a','#3f9f80']),y0:-1}):T(R()<.5?'treeL':'treeL2',rs(R,1.6,2.2),90,0,{c:tint(R,['#ffffff'])})};
 if(kind==='desert')return{tall:R=>{const q=R();if(q<.55){const s=rs(R,.85,1.25);return T(R()<.6?'cac1':'cac2',s,32*s,30*s)}if(q<.85)return T('rock2',rs(R,.8,1.4),36,34,{c:tint(R,['#c99a5a','#d4a86a','#b8874a'])});return T('cacBall',rs(R,.9,1.2),24,22)},
   low:R=>{const q=R();if(q<.4)return T('rock',rs(R,.5,1),24,22,{c:tint(R,['#c99a5a','#d9ae70'])});if(q<.7)return T('cacBall',rs(R,.7,1),22,20);if(q<.85)return T('blob',1,40,0,{sx:rs(R,1.5,2.6),sy:rs(R,.4,.7),sz:rs(R,1,1.6),c:tint(R,['#ecc56e','#f4d488']),y0:-.15});return T('cac2',rs(R,.6,.8),24,22)},
   bg:R=>R()<.4?T('mesa',rs(R,.8,1.3),180,0):T('blob',1,240,0,{sx:rs(R,8,14),sy:rs(R,2.2,4),sz:rs(R,5,8),c:tint(R,['#ecc56e','#e8bd60','#f2cf7a']),y0:-.6})};
 if(kind==='snow')return{tall:R=>{const q=R();if(q<.68){const s=rs(R,.85,1.25);return T('pine',s,42*s,40*s)}if(q<.88)return T('snowpile',rs(R,.9,1.4),36,22);return T('rock',rs(R,.7,1.1),28,24,{c:tint(R,['#cfe3f7','#e0ecfa'])})},
   low:R=>{const q=R();if(q<.42)return T('snowpile',rs(R,.7,1.1),30,18);if(q<.62)return T('crystal',rs(R,.7,1.1),20,16,{c:tint(R,['#9fe3ff','#bfe9ff','#c9d8ff'])});if(q<.8)return T('rock',rs(R,.5,.9),24,20,{c:tint(R,['#cfe3f7','#b8d4f0'])});if(q<.88)return T('snowman',1,30,26,{ry:rs(R,-.5,.5)});return T('pine',rs(R,.55,.7),28,24)},
   bg:R=>R()<.45?T('mountain',rs(R,.9,1.4),190,0):T('pine',rs(R,1.6,2.2),70,0)};
 if(kind==='volcano')return{tall:R=>{const q=R();if(q<.3){const s=rs(R,.8,1.15);return T('cone',s,62*s,0,{glow:80*s})}if(q<.75)return T('rock2',rs(R,.8,1.4),36,34,{c:tint(R,['#3a2420','#4a2e28','#2e1c18'])});return T('crystal',rs(R,.9,1.3),24,20,{c:tint(R,['#7a4fb0','#5a3a8a','#ff8a5a'])})},
   low:R=>{const q=R();if(q<.45)return T('rock',rs(R,.5,1),24,22,{c:tint(R,['#3a2420','#4a2e28'])});if(q<.7)return T('crystal',rs(R,.6,.9),20,16,{c:tint(R,['#7a4fb0','#5a3a8a'])});return T('lava',rs(R,.9,1.5),36,0,{glow:60,sx:rs(R,1.2,1.8),sz:rs(R,.7,1)})},
   bg:R=>R()<.4?T('bigVolc',rs(R,.8,1.2),200,0):T('darkMount',rs(R,.8,1.3),190,0)};
 const sm=(R,a=.35)=>rs(R,-a,a); // 面向鏡頭的東西只小角度轉
 const LOL=R=>['lolliA','lolliB','lolliC'][R()*3|0],GUM=['#ff5a8a','#ffd23f','#5fd8c0','#a98bff','#ff9a3d','#7fe08a'];
 if(kind==='candy')return{
  tall:R=>{const q=R();if(q<.3){const s=rs(R,.85,1.2);return T(LOL(R),s,34*s,30*s,{ry:sm(R)})}
   if(q<.55){const s=rs(R,.85,1.15);return T(R()<.6?'treeC':'treeC2',s,50*s,46*s,{c:tint(R,['#ffffff'])})}
   if(q<.64)return T('cupcake',rs(R,1.05,1.35),66,58,{ry:sm(R,.3)});if(q<.82)return T('cane',rs(R,.9,1.3),22,16,{ry:rs(R,-.8,.8)});
   return T('gumdrop',rs(R,1,1.6),30,26,{c:tint(R,GUM,.06)})},
  low:R=>{const q=R();if(q<.3)return T('gumdrop',rs(R,.5,.9),22,18,{c:tint(R,GUM,.06)});if(q<.5)return T('wrapped',rs(R,.8,1.2),20,14,{c:tint(R,GUM,.06)});if(q<.68)return T('donut',rs(R,.75,1.1),26,24);
   if(q<.84)return T(LOL(R),rs(R,.45,.6),20,16,{ry:sm(R)});return T('cane',rs(R,.5,.7),16,12,{ry:rs(R,-.8,.8)})},
  bg:R=>{const q=R();if(q<.35)return T('blob',1,240,0,{sx:rs(R,9,15),sy:rs(R,3,5),sz:rs(R,6,9),c:tint(R,['#ff9ecf','#ffc0e0','#f7a8d8','#d8b8ff']),y0:-1});if(q<.6)return T(LOL(R),rs(R,1.9,2.6),90,0,{ry:sm(R,.25)});
   if(q<.82)return T('cupcake',rs(R,1.9,2.5),120,0,{ry:sm(R,.25)});return T('donutUp',rs(R,2,3),110,0,{ry:sm(R,.25)})}};
 if(kind==='ocean')return{
  tall:R=>{const q=R(),CO_=['#ff7a8a','#ff9a5a','#c98aff','#ffb3d1','#ffd84a'];if(q<.3){const s=rs(R,.9,1.4);return T(R()<.5?'coral':'coral2',s,32*s,26*s,{c:tint(R,CO_,.06)})}
   if(q<.52)return T('kelp',rs(R,.85,1.35),20,14);if(q<.64)return T('fan',rs(R,.9,1.4),26,18,{ry:sm(R),c:tint(R,['#c98aff','#ff9a5a','#ff7aa8'],.06)});if(q<.75)return T('brain',rs(R,1,1.6),30,26,{c:tint(R,['#ffb3d1','#ffd84a','#9fe0a0'],.06)});
   if(q<.84)return T('crate',rs(R,.9,1.2),30,30,{ry:sm(R,.6)});if(q<.89)return T('chest',rs(R,.9,1.1),28,26,{ry:sm(R,.3)});return T('rock2',rs(R,.8,1.3),34,30,{c:tint(R,['#8fa6b8','#a0b4c4','#7f96a8'])})},
  low:R=>{const q=R();if(q<.22)return T('shell',rs(R,.7,1.1),18,12,{c:tint(R,['#ffd0c0','#ffe8d8','#f0c8f0','#ffffff'],.06)});if(q<.36)return T('conch',rs(R,.8,1.1),18,12,{c:tint(R,['#ffe0d0','#f8d0e8'],.06)});
   if(q<.52)return T('starfish',rs(R,.8,1.2),18,0,{c:tint(R,['#ff8a5a','#ffb03f','#ff7aa8','#c98aff'],.06)});if(q<.68)return T('kelp',rs(R,.5,.75),16,10);if(q<.84)return T('coral',rs(R,.5,.8),20,16,{c:tint(R,['#ff7a8a','#ff9a5a','#c98aff'],.06)});
   return T('brain',rs(R,.6,.9),22,18,{c:tint(R,['#ffb3d1','#ffd84a','#9fe0a0'],.06)})},
  bg:R=>{const q=R();if(q<.35)return T('blob',1,240,0,{sx:rs(R,9,15),sy:rs(R,3,5),sz:rs(R,6,9),c:tint(R,['#5aa8b8','#4f98b0','#6ab8c0']),y0:-1});if(q<.6)return T('arch',rs(R,.9,1.3),160,0,{ry:sm(R,.3),c:tint(R,['#8fa6b8','#7f96a8'])});
   if(q<.8)return T('kelp',rs(R,2,2.8),60,0);return T(R()<.5?'coral':'coral2',rs(R,2.5,3.5),110,0,{c:tint(R,['#ff7a8a','#ff9a5a','#c98aff'],.06)})}};
 if(kind==='cloud')return{
  tall:R=>{const q=R();if(q<.36)return T('puff',rs(R,.8,1.3),52,40,{sx:rs(R,1,1.4)});if(q<.5)return T('rbow',rs(R,.8,1.05),64,30,{ry:sm(R,.2)});if(q<.64)return T('windmill',rs(R,.9,1.1),40,36,{ry:sm(R,.15)});
   if(q<.82)return T(R()<.5?'balloonA':'balloonB',rs(R,.9,1.2),36,0,{hover:rs(R,2.5,5.5)});return T('island',rs(R,.8,1.1),50,0,{hover:rs(R,2.8,4.8)})},
  low:R=>{const q=R();if(q<.5)return T('puff',rs(R,.45,.7),30,22,{sx:rs(R,1,1.4)});if(q<.72)return T('goldStar',rs(R,.8,1.1),18,14,{ry:sm(R,.3),c:tint(R,['#ffffff','#fff4d0'])});if(q<.86)return T('rbow',rs(R,.4,.55),34,16,{ry:sm(R,.2)});return T('flowers',rs(R,.9,1.2),16,0)},
  bg:R=>{const q=R();if(q<.5)return T('blob',1,240,0,{sx:rs(R,9,15),sy:rs(R,3,5),sz:rs(R,6,9),c:tint(R,['#ffffff','#f0f6ff','#e8f0ff'],.04),y0:-1});if(q<.75)return T('island',rs(R,1.8,2.6),110,0,{hover:rs(R,5,9)});
   return T(R()<.5?'balloonA':'balloonB',rs(R,1.8,2.4),90,0,{hover:rs(R,6,11)})}};
 const CRY=['#7ffcff','#c8a0ff','#ff8fe0','#a0c8ff'];
 if(kind==='crystal')return{
  tall:R=>{const q=R();if(q<.42){const s=rs(R,.9,1.5),c=tint(R,CRY,.04);return T('cluster',s,30*s,22*s,{c,gl:[1.4,2.6,c],ry:R()*6.28})}if(q<.62)return T('stalag',rs(R,.8,1.4),28,24,{c:tint(R,['#5a4a8f','#4a3b7a','#6a58a0'])});
   if(q<.82){const c=tint(R,CRY,.04);return T('glowMush',rs(R,1,1.5),22,16,{c,gl:[.8,2.2,c]})}return T('rock2',rs(R,.8,1.3),34,30,{c:tint(R,['#3a2c66','#4a3b7a','#2e2454'])})},
  low:R=>{const q=R();if(q<.35){const c=tint(R,CRY,.04);return T('crystal',rs(R,.7,1.1),20,14,{c,gl:[.9,1.8,c]})}if(q<.6){const c=tint(R,CRY,.04);return T('glowMush',rs(R,.6,.9),18,12,{c,gl:[.6,1.5,c]})}
   if(q<.8)return T('stalag',rs(R,.45,.7),20,16,{c:tint(R,['#5a4a8f','#6a58a0'])});return T('rock',rs(R,.5,.9),24,20,{c:tint(R,['#3a2c66','#4a3b7a'])})},
  bg:R=>{if(R()<.45){const s=rs(R,3,4.5),c=tint(R,CRY,.04);return T('cluster',s,160,0,{c,gl:[1.4,2.4,c]})}return T('caveMount',rs(R,.8,1.3),190,0)}};
 const MET=['#ffc23f','#c9d2de','#e08a4a'];
 if(kind==='robot')return{
  tall:R=>{const q=R();if(q<.24)return T('gearUp',rs(R,.9,1.3),36,30,{ry:sm(R,.25),c:tint(R,MET,.05),spd:rs(R,.5,1.2)*(R()<.5?-1:1)});if(q<.42)return T('pipes',rs(R,.8,1.1),40,34,{ry:sm(R,.6),c:tint(R,['#3fb8b0','#ff8a4a','#5aa0ff'],.05)});
   if(q<.58)return T('lamp',rs(R,.9,1.1),18,14,{gl:[3.38,2.6,C('#ffb64a')]});if(q<.7)return T('robotSt',rs(R,1.05,1.3),36,32,{ry:sm(R,.3)});if(q<.8)return T('crateM',rs(R,.8,1.2),30,30,{ry:sm(R,.5)});if(q<.9)return T('neon',rs(R,1,1.2),22,16,{ry:sm(R,.3),gl:[2.4,2.4,C('#ffb050')]});return T('battery',rs(R,1,1.4),18,16,{ry:sm(R,.4)})},
  low:R=>{const q=R();if(q<.35)return T('bolts',rs(R,.8,1.2),20,16);if(q<.6)return T('gearFlat',rs(R,.5,.8),24,0,{c:tint(R,MET,.05)});if(q<.8)return T('crateM',rs(R,.5,.7),22,20,{ry:sm(R,.5)});return T('battery',rs(R,.6,.8),14,12,{ry:sm(R,.4)})},
  bg:R=>{const q=R();if(q<.5)return T('factory',rs(R,.8,1.2),170,0,{ry:sm(R,.3)});return T('gearUp',rs(R,3,4.5),120,0,{ry:sm(R,.2),c:tint(R,MET,.05),spd:rs(R,.2,.5)*(R()<.5?-1:1)})}};
 if(kind==='rainbow')return{
  tall:R=>{const q=R();if(q<.24){const s=rs(R,.85,1.2);return T('heartTree',s,44*s,40*s,{ry:sm(R,.3),c:tint(R,['#ff8ab8','#ffa8c8','#d8a8ff','#ffb89a'],.05)})}
   if(q<.52){const s=rs(R,.85,1.15);return T(R()<.5?'treeR':'treeR2',s,50*s,46*s,{c:tint(R,['#ffffff'])})}if(q<.68)return T('rbow',rs(R,.9,1.2),64,30,{ry:sm(R,.2)});if(q<.84)return T('puff',rs(R,.6,.9),40,30,{sx:rs(R,1,1.4)});
   return T('starFl',rs(R,1.1,1.5),20,0)},
  low:R=>{const q=R();if(q<.35)return T('starFl',rs(R,.8,1.2),18,0);if(q<.6)return T('flowers',rs(R,.9,1.3),18,0);if(q<.75)return T('mush',rs(R,.8,1.1),18,14);if(q<.9)return T('puff',rs(R,.35,.5),24,18,{sx:rs(R,1,1.3)});
   return T('heartTree',rs(R,.45,.6),24,20,{ry:sm(R,.3),c:tint(R,['#ff8ab8','#d8a8ff'],.05)})},
  bg:R=>{const q=R();if(q<.35)return T('rbow',rs(R,2.6,3.6),200,0,{ry:sm(R,.15)});if(q<.7)return T('blob',1,240,0,{sx:rs(R,9,15),sy:rs(R,3,5),sz:rs(R,6,9),c:tint(R,['#a8e6a0','#ffd0e8','#d0e8ff']),y0:-1});
   return T('heartTree',rs(R,1.8,2.4),90,0,{ry:sm(R,.25),c:tint(R,['#ff8ab8','#d8a8ff','#ffb89a'],.05)})}};
 // space
 return{tall:R=>{const q=R();if(q<.32)return T('crater',rs(R,1,1.8),40,0,{c:tint(R,['#3a3070','#463a86']),ring:1});if(q<.55)return T('rock2',rs(R,.8,1.3),34,30,{c:tint(R,['#5a4f8c','#6a5fa0','#4a4078'])});if(q<.82)return T('crystal',rs(R,.9,1.4),24,20,{c:tint(R,['#ff8fe0','#7ffcff','#b98cff'])});return T('planet',rs(R,.7,1.1),40,0,{hover:rs(R,2.4,4),c:tint(R,['#ff8fb1','#7fd0ff','#ffd23f','#9fe3a0'],0)})},
   low:R=>{const q=R();if(q<.35)return T('crater',rs(R,.8,1.3),34,0,{c:tint(R,['#3a3070','#463a86']),ring:1});if(q<.65)return T('rock',rs(R,.5,.9),24,22,{c:tint(R,['#5a4f8c','#6a5fa0'])});return T('crystal',rs(R,.6,1),20,16,{c:tint(R,['#ff8fe0','#7ffcff','#b98cff'])})},
   bg:R=>R()<.5?T('planet',rs(R,4,7),200,0,{hover:rs(R,3,7),c:tint(R,['#ff8fb1','#7fd0ff','#ffd23f','#9fe3a0','#c7b6ee'],0),ringed:1}):T('rock2',rs(R,3,5),150,0,{c:tint(R,['#4a4078','#5a4f8c'])})};
}
function decorate(reg){
 const {kind,xa,xb}=reg,P=placer(xa*3+17),kit=kitFor(kind),isB=kind==='base';
 const b=reg.bi!=null?BI[reg.bi]:null;
 if(b){P.block(b.x0+70,330,90);if(reg.bi%SE.CHL>0){P.block(b.x0,240,60);P.block(b.x0,530,60)}}
 let ok=null,okP=null;
 if(isB){const box=(r,m)=>(x,y)=>x>r.x0-m&&x<r.x1+m&&y>r.y0-m&&y<r.y1+m;const H=box(SE.HOUSE,50),I=box(SE.INCUBATOR,40),Pn=box(SE.PEN,40),Tm=box({x0:SE.TMR.x0,x1:SE.TMR.x1+40,y0:SE.TMR.y0-80,y1:SE.TMR.y1},40);
  const Mc=(x,y)=>x>400&&x<640&&y>20&&y<130;ok=(x,y)=>!(H(x,y)||I(x,y)||Pn(x,y)||Tm(x,y)||Mc(x,y))&&x<770&&!(y>300&&y<470&&x>130)&&Math.hypot(x-SE.SPAWN.x,y-SE.SPAWN.y)>90;okP=(x,y)=>!(H(x,y)||I(x,y)||Pn(x,y)||Tm(x,y))}
 const x0=isB?xa:xa+40,x1=isB?800:(lastOf(reg.bi)?xb:xb-30),w=(x1-x0)/1400;
 // 遠景（玩家走不到）
 P.scatter(Math.round(9*w),x0,x1,-310,-175,kit.bg,{clear:false});
 if(kind==='lake'){for(let x=x0+180;x<x1-100;x+=420)P.add('pool',x+P.R()*80,-110+P.R()*40,{sx:10+P.R()*5,sz:3+P.R(),r:220})}
 if(kind==='volcano'){for(let x=x0+250;x<x1-100;x+=520)P.add('lava',x,-120,{s:1,sx:7,sz:2.4,r:180,glow:200})}
 if(kind==='ocean'){P.add('ship',x0+520+P.R()*300,-235,{s:1,ry:.15,r:260})}
 if(kind==='crystal'){for(let x=x0+130;x<x1-130;x+=240){if(nearNest(x,80,130))continue;P.add('track',x,80,{ry:0,s:1,r:1,sh:0})}const cx=x0+500+P.R()*300;if(!nearNest(cx,80,130))P.add('cart',cx,80,{ry:0,s:1,r:60,sh:34})}
 const th=TH[kind];if(th)decorTH(P,th,x0,x1,w);
 if(kind==='robot'){let k=0;for(let x=x0+190;x<x1-60;x+=280){const y=k++%2?292:478;if(nearNest(x,y))continue;P.add('lamp',x,y,{s:1,ry:0,r:24,sh:14,gl:[3.38,2.6,C('#ffb64a')]})}}
 // 邊緣走廊（高的在遠側，矮的在近側）
 P.scatter(Math.round(30*w),x0,x1,-150,20,kit.tall,{clear:false,ok});
 P.scatter(Math.round((isB?18:40)*w),x0,x1,20,135,kit.tall,{ok});
 P.scatter(Math.round(30*w),x0,x1,650,750,(R,x,y)=>y>705&&R()<.35?Object.assign(kit.tall(R),{s:.8}):kit.low(R),{ok});
 P.scatter(Math.round(26*w),x0,x1,770,900,kit.low,{clear:false,ok});
 P.scatter(Math.round(30*w),x0,x1,900,1150,kit.tall,{clear:false,ok});
 // 中間（少量、矮）
 if(kind==='lake'){P.scatter(Math.round(8*w),x0+60,x1-60,150,630,R=>({type:'pool',sx:2.4+R()*1.8,sz:1.2+R()*.8,r:85}),{path:150,ok})}
 if(kind==='volcano'){P.scatter(Math.round(6*w),x0+60,x1-60,150,630,R=>T('lava',1,60,0,{sx:1.2+R()*.8,sz:.8+R()*.4,glow:70}),{path:140,ok})}
 if(kind==='candy')P.scatter(Math.round(6*w),x0+60,x1-60,150,630,R=>T('donut',.9+R()*.4,30,28),{path:140,ok});
 if(kind==='ocean'){P.scatter(Math.round(7*w),x0+60,x1-60,150,640,()=>T('vent',1,30,20),{path:140,ok});P.scatter(Math.round(10*w),x0+40,x1-40,150,640,R=>T('starfish',.8+R()*.4,18,0,{c:tint(R,['#ff8a5a','#ffb03f','#ff7aa8'],.06)}),{path:120,ok})}
 if(kind==='crystal')P.scatter(Math.round(10*w),x0+40,x1-40,150,640,R=>{const c=tint(R,['#7ffcff','#c8a0ff','#ff8fe0'],.04);return T('crystal',.6+R()*.4,18,12,{c,gl:[.8,1.6,c]})},{path:125,ok});
 if(kind==='robot')P.scatter(Math.round(7*w),x0+40,x1-40,150,640,R=>T('gearFlat',.6+R()*.5,30,0,{c:tint(R,['#ffc23f','#c9d2de','#e08a4a'],.05)}),{path:125,ok});
 if(kind==='rainbow')P.scatter(Math.round(12*w),x0,x1,140,740,R=>T('starFl',.8+R()*.4,14,0),{path:110,ok});
 if(kind==='space'){P.scatter(Math.round(7*w),x0,x1,140,640,R=>T('crater',1+R()*.8,50,0,{c:tint(R,['#3a3070','#463a86']),ring:1}),{path:140,ok});
  P.scatter(Math.round(10*w),x0,x1,60,700,R=>T('asteroid',.7+R()*.6,0,0,{hover:2.6+R()*2.5,c:tint(R,['#8a7fc0','#6a5fa0','#a09ad0'])}),{clear:false});
  P.scatter(2,x0+100,x1-100,25,110,()=>T('rocket',1,40,36,{ry:0}),{})}
 P.scatter(Math.round((isB?10:24)*w),x0,x1,150,640,R=>{const t=kit.low(R);t.s*=.85;return t},{path:140,ok});
 const TC0={base:['#5cbf44','#6ccc50'],forest:['#4fae3c','#5fbf48'],lake:['#4fb07a','#5cbf8a'],desert:['#c9a24e','#b8913f'],ocean:['#5fb59a','#4fa88a'],rainbow:['#8fdc6a','#a5e67a','#b5ec8a']}[kind]||null,TC=TC0||(th&&th.TC)||null;
 const FL={base:1,forest:1,lake:1,rainbow:1}[kind]||(th&&th.FL)||0;
 if(FL){P.scatter(Math.round(26*w),x0,x1,140,740,R=>T('flowers',.8+R()*.5,14,0),{path:110,ok});if(kind!=='lake')P.scatter(Math.round(12*w),x0,x1,140,740,R=>T('mush',.7+R()*.4,14,10),{path:110,ok})}
 const PC={base:'#b9c4c8',forest:'#aab4bc',lake:'#b8c8c0',desert:'#d4a86a',snow:'#c9dcf2',volcano:'#3a2420',space:'#6a5fa0',candy:['#ff7ab8','#5fd8c0','#ffd23f','#b98cff','#ffffff'],ocean:['#f4e4c0','#ffd0c0','#ffffff'],cloud:['#ffffff','#e4eefc'],crystal:['#8a78c8','#7ffcff','#c8a0ff'],robot:['#e6d6bc','#ffc23f','#c8955e'],rainbow:['#ffb3d1','#ffe08a','#a0d8ff','#c8b0ff']}[kind]||(th&&th.PC)||'#c8c8c8';
 for(let x=Math.max(x0,isB?160:x0);x<x1;x+=14+P.R()*22){const top=P.R()<.5,y=top?pathTop(x)-6-P.R()*8:pathBot(x)+6+P.R()*8;if(okP&&!okP(x,y))continue;P.list.push({type:'pebble',x,y,s:.18+P.R()*.22,ry:P.R()*6.28,c:tint(P.R,Array.isArray(PC)?PC:[PC],.25)})}
 if(TC)for(let i=0;i<Math.round((isB?220:450)*w);i++){const x=x0+P.R()*(x1-x0),y=-150+P.R()*1000;if(Math.abs(y-385)<70&&P.R()<.8)continue;if(ok&&!ok(x,y))continue;P.list.push({type:'tuft',x,y,s:.8+P.R()*.7,ry:P.R()*6.28,c:tint(P.R,TC,.2)})}
 if(isB){P.scatter(18,xa,30,-260,1150,kit.tall,{clear:false});P.scatter(12,40,270,140,640,kit.tall,{ok});}
 if(lastOf(reg.bi)){const e=BI[LASTB].x1;P.scatter(60,e-10,xb,-260,1150,kit.tall,{clear:false});P.scatter(6,e+100,xb,-200,1000,kit.bg,{clear:false})}
 // 湖：荷葉、蘆葦圍著水池
 if(kind==='lake'){P.list.filter(d=>d.type==='pool').slice().forEach(d=>{const n=d.sx>6?10:3;for(let i=0;i<n;i++){const a=P.R()*6.283,k=P.R()*.65;P.list.push({type:P.R()<.6?'lily':'lily2',x:d.x+Math.cos(a)*k*d.sx/K*.9,y:d.y+Math.sin(a)*k*d.sz/K*.9,s:.8+P.R()*.6,ry:P.R()*6.28,yo:.08})}
  const m=d.sx>6?4:2;for(let i=0;i<m;i++){const a=P.R()*6.283;P.list.push({type:'reeds',x:d.x+Math.cos(a)*d.sx/K*1.02,y:d.y+Math.sin(a)*d.sz/K*1.02,s:.8+P.R()*.4,ry:P.R()*6.28,sh:14})}
  d.ring=d.ring||['#c9efc0',d.sx/K+14,d.sz/K+12];d.ry=0})}
 if(th&&th.pools)P.list.filter(d=>d.type==='pool'||d.type==='poolS').forEach(d=>{if(th.pools.mat==='waterS')lilyAround(P,d);else{d.ring=['#fff4d8',d.sx/K+16,d.sz/K+14];d.ry=0}});
 P.list.forEach(d=>{if(d.ring===1)d.ring=[(th&&th.ringC)||'rgba(20,14,44,.9)',d.s*.85/K,d.s*.85/K];if(d.gl&&!d.glow&&(kind==='crystal'||kind==='robot'||(th&&th.glowG))&&!d.hover){d.glow=d.gl[1]*(kind==='robot'?16:11)*(d.s||1);d.glowC='#'+d.gl[2].getHexString()}});
 return P.list;
}
const _bv=new V3();
const GLOWTYPES={cone:'coneGlow',bigVolc:'bigVolcGlow'};
const OUTL={neon:.04,treeC:.07,treeC2:.07,treeR:.07,treeR2:.07,lolliA:.05,lolliB:.05,lolliC:.05,cupcake:.05,crate:.04,chest:.04,windmill:.05,balloonA:.05,balloonB:.05,island:.05,robotSt:.04,pipes:.04,lamp:.03,crateM:.04,heartTree:.05,cart:.04,treeA:.07,treeB:.07,treeF:.07,treeL:.07,treeL2:.07,pine:.05,pineG:.05,cac1:.05,cac2:.05,cone:.05,rock2:.04,snowman:.04,rocket:.04,stump:.04,mesa:.06};
let GL=[];
function buildDecor(list,tag){GL=[];
 if(tag==='base')list=list.filter(d=>!(/^tree/.test(d.type)&&d.x>-10&&d.x<300&&d.y>535&&d.y<690)); // 跑步機正前方不放樹，才看得到造型
 const by={};list.forEach(d=>{const k=d.type+'|'+Math.floor(d.x/500)+'|'+Math.floor((d.y+600)/300);(by[k]=by[k]||[]).push(d)});
 for(const key in by){const items=by[key],type=key.split('|')[0];
  const mk=(geoKey,mat,opts={})=>{const base=gget(geoKey);if(!base)return;const geo=share(base),m=new THREE.InstancedMesh(geo,mat,items.length),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();
   let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,rad=0;const bb=new THREE.Box3(),bsC=base.boundingSphere.center,bsR=base.boundingSphere.radius;
   items.forEach((d,i)=>{const s=d.s||1,sx=(d.sx||1)*s,sy=(d.sy||1)*s,sz=(d.sz||1)*s,y=(d.hover||0)+(d.yo||0)+(d.y0||0);
    {const r=bsR*Math.max(sx,sy,sz)+(opts.pad||0)*s+(d.hover?.6:.15),cx=d.x*K,cy=y+bsC.y*sy,cz=d.y*K;bb.expandByPoint(_bv.set(cx-r,cy-r,cz-r));bb.expandByPoint(_bv.set(cx+r,cy+r,cz+r))}
    e.set(0,d.ry||0,0);q.setFromEuler(e);mx.compose(new V3(d.x*K,y,d.y*K),q,new V3(sx,sy,sz));m.setMatrixAt(i,mx);
    m.setColorAt(i,opts.tint!==false&&d.c||WHITE);d._base=mx.clone();
    x0=Math.min(x0,d.x*K);x1=Math.max(x1,d.x*K);z0=Math.min(z0,d.y*K);z1=Math.max(z1,d.y*K);rad=Math.max(rad,base.boundingSphere.radius*Math.max(sx,sy,sz)+y+(opts.pad||0)*s)});
   geo.boundingSphere=new THREE.Sphere(new V3((x0+x1)/2,0,(z0+z1)/2),Math.hypot(x1-x0,z1-z0)/2+rad);
   if(m.instanceColor)m.instanceColor.needsUpdate=true;m.name=tag+':'+geoKey;root.add(m);m.frustumCulled=true;cpush({m,x0:x0-rad,x1:x1+rad,box:bb,far:items.every(d=>d.y<-170||d.y>900)||geoKey==='tuft'||geoKey==='pebble'});return m};
  if(type==='pool'){mk('pool',M.water,{tint:false});continue}
  if(type==='poolS'){mk('poolS',M.waterS,{tint:false});continue}
  const offF=items.every(d=>d.x<0||d.x>BI[LASTB].x1||d.y<-20||d.y>790);const isTree=/^tree/.test(type);
  if(type==='gearUp'){mk('gearPost',M.v,{tint:false});const gm=mk('gear',M.v,{pad:2.6});if(gm){if(!offF)addOutline(gm,.04);dpush({kind:'spin',meshes:[gm],items,off:[0,1.45,0],x0:Math.min(...items.map(d=>d.x))*K,x1:Math.max(...items.map(d=>d.x))*K})}continue}
  if(type==='vent'){mk('vent',M.v,{tint:false});const n=5,bm=new THREE.InstancedMesh(share(G.bubble),M.bub,items.length*n);let xa_=1e9,xb_=-1e9;items.forEach(d=>{xa_=Math.min(xa_,d.x*K);xb_=Math.max(xb_,d.x*K)});
   bm.geometry.boundingSphere=new THREE.Sphere(new V3((xa_+xb_)/2,3,items[0].y*K),(xb_-xa_)/2+12);bm.name=tag+':bubbles';root.add(bm);{const zs=items.map(d=>d.y*K);cpush({m:bm,x0:xa_-4,x1:xb_+4,box:new THREE.Box3(new V3(xa_-2,0,Math.min(...zs)-2),new V3(xb_+2,8,Math.max(...zs)+2))})}dpush({kind:'bubble',meshes:[bm],items,n,x0:xa_,x1:xb_});continue}
  const LOD=isTree||type==='heartTree';const gk=type==='asteroid'?'rock':(LOD&&offF&&gget(type+'_lo'))?type+'_lo':type;
  const mat=(TH[tag]&&TYPEMAT[type])?M[TYPEMAT[type]]:isTree?M.swT:(type==='tuft'||type==='flowers'||type==='reeds'||type==='starFl')?M.swG:type==='kelp'?M.swK:type==='lava'?M.glow:(tag==='crystal'&&(type==='crystal'||type==='cluster'||type==='glowMush'))?M.cry2:type==='crystal'?M.cry:(type==='blob'||type==='mountain'||type==='darkMount'||type==='mesa'||type==='bigVolc'||type==='caveMount')?M.vl:M.v;
  const m=mk(gk,mat,{pad:items[0].hover?2:0});
  if(m&&OUTL[type]&&!offF){const o=addOutline(m,OUTL[type],(isTree||SWAYOL[type])?[1.5,.03]:null,isTree?share(G.treeLo):gget(type+'_lo')?share(gget(type+'_lo')):null);m.userData.ol=o}
  if(GLOWTYPES[type])mk(GLOWTYPES[type],M[GLOWMAT[GLOWTYPES[type]]]||M.glow,{tint:false});
  const xr={x0:Math.min(...items.map(d=>d.x))*K,x1:Math.max(...items.map(d=>d.x))*K};
  if(type==='planet'){const r=mk('ring',M.v,{tint:false});dpush(Object.assign({kind:'float',meshes:[m,r],items,ringIdx:items.map(d=>d.ringed||d.s<2)},xr))}
  else if(type==='asteroid')dpush(Object.assign({kind:'float',meshes:[m],items,spin:1},xr));
  else if(m&&items[0].hover)dpush(Object.assign({kind:'float',meshes:[m],items,slow:1},xr));
  if(type==='windmill'){const bl=mk('blades',M.v,{tint:false,pad:4});if(bl)dpush(Object.assign({kind:'spin',meshes:[bl],items,off:[0,3.3,1]},xr))}
  items.forEach(d=>{if(d.gl){const s=d.s||1;GL.push({x:d.x*K,y:d.gl[0]*s*(d.sy||1)+(d.hover||0),z:d.y*K,sz:d.gl[1]*s,c:d.gl[2]})}});
 }
 if(GL.length)mkGlow(GL);
}
// 發光暈（加法混合的圓點，一區一個 draw call）：水晶、發光蘑菇、路燈
const GVS=`attribute float sz;attribute vec3 pc;attribute float ph;uniform float t;uniform float vh;varying vec3 vc;varying float va;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);va=.72+.28*sin(t*1.8+ph);vc=pc;gl_PointSize=min(sz*projectionMatrix[1][1]*vh*.5/-mv.z,vh*.5);gl_Position=projectionMatrix*mv;}`;
const GFS=`uniform sampler2D map;uniform float op;varying vec3 vc;varying float va;void main(){vec4 c=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vc*c.rgb*c.a*op*va,1.);}`;
let GLOWU=null;
function mkGlow(list){if(!GLOWU){GLOWU={t:SWAY_T,vh:{value:800},op:{value:.6},map:{value:ptex('dot')}}}
 const n=list.length,P=new Float32Array(n*3),Cc=new Float32Array(n*3),Sz=new Float32Array(n),Ph=new Float32Array(n);let x0=1e9,x1=-1e9;
 list.forEach((d,i)=>{P[i*3]=d.x;P[i*3+1]=d.y;P[i*3+2]=d.z;const c=C(d.c).lerp(WHITE,.25);Cc[i*3]=c.r;Cc[i*3+1]=c.g;Cc[i*3+2]=c.b;Sz[i]=d.sz;Ph[i]=i*1.7;x0=Math.min(x0,d.x);x1=Math.max(x1,d.x)});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('pc',new THREE.BufferAttribute(Cc,3));g.setAttribute('sz',new THREE.BufferAttribute(Sz,1));g.setAttribute('ph',new THREE.BufferAttribute(Ph,1));g.computeBoundingSphere();
 const m=new THREE.ShaderMaterial({uniforms:GLOWU,vertexShader:GVS,fragmentShader:GFS,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
 const p=new THREE.Points(g,m);const v2=new THREE.Vector2();p.onBeforeRender=r=>{r.getDrawingBufferSize(v2);GLOWU.vh.value=v2.y};p.renderOrder=3;root.add(p);g.computeBoundingBox();const gb=g.boundingBox.clone().expandByScalar(2);cpush({m:p,x0:x0-8,x1:x1+8,box:gb})}

/* ---------- 交界拱門（每區入口） ---------- */
const GATE=[null,['#7fc8e8','#ff9ec4','#62d26f'],['#e0a35a','#ff7aa0','#5fb04a'],['#bfe6ff','#ffffff','#45a8ff'],['#4a2e28','#ff7a2f','#ffd23f'],['#8a86c8','#7ffcff','#ffd23f'],
 ['#ff8ac0','#fff4f8','#ff3b5a'],['#3fb8c8','#ffd0c0','#ff9a6b'],['#ffffff','#ffd84a','#7fc8ff'],['#6a58b0','#7ffcff','#ff8fe0'],['#8794a6','#ffc23f','#45a8ff'],['#ffb3d1','#b6f0a0','#ffd84a']];
const GATEGLOW={4:'#ffb21f',5:'#9ffcff',9:'#9ffcff',10:'#ffe14a',11:'#ffd0f0'};
function gate(bi){const [a,b2,c2]=GATE[bi],x=BI[bi].x0*K,L=[],dk=mixHex(a,'#000000',.18);
 const flag=new THREE.Shape();flag.moveTo(0,0);flag.quadraticCurveTo(1.3,-.15,2.5,-.55);flag.quadraticCurveTo(1.3,-.85,0,-1.4);flag.lineTo(0,0);
 const fg=new THREE.ExtrudeGeometry(flag,{depth:.08,bevelEnabled:false,curveSegments:6});
 [230,540].forEach(y=>{const z=y*K;
  L.push(part(CY(1.25,1.4,.45,14),dk,x,.22,z),part(CY(.95,1.1,.35,14),a,x,.62,z),part(CY(.62,.72,2.2,14),a,x,1.9,z),part(new THREE.TorusGeometry(.66,.13,6,16),b2,x,1.6,z,1,1,1,Math.PI/2,0,0),part(new THREE.TorusGeometry(.66,.13,6,16),b2,x,2.4,z,1,1,1,Math.PI/2,0,0),
   part(CY(.9,.9,.3,14),dk,x,3.15,z),...gateTop(KINDS[bi],x,3.85,z,b2,c2),
   part(CY(.07,.07,3,6),'#f4f4f4',x,5.6,z),part(SG(.16,8,5),c2,x,7.15,z),part(fg,b2,x+.05,7,z-.04),part(fg,c2,x+.05,6.4,z-.03,.55,.45,1.2))});
 const gm=new THREE.Mesh(merge(L),M.v);root.add(gm);addOutline(gm,.05);
 if(GATEGLOW[bi]&&bi>=12)mkGlow([230,540].map(y=>({x,y:3.9,z:y*K,sz:4.2,c:C(GATEGLOW[bi])})));
 else if(GATEGLOW[bi]){const gl=new THREE.Mesh(merge([230,540].map(y=>part(SG(.8,12,8),GATEGLOW[bi],x,3.85,y*K))),M.glow2);root.add(gl);cpush({m:gl,x0:x-6,x1:x+6,box:new THREE.Box3(new V3(x-3,0,230*K-3),new V3(x+3,9,540*K+3))})}
 cpush({m:gm,x0:x-6,x1:x+6,box:new THREE.Box3(new V3(x-3,0,230*K-3),new V3(x+4,9,540*K+3))})}

/* ---------- 招牌 ---------- */
function drawSign(s){const b=BI[s.bi],c=s.c,g=c.getContext('2d'),win=SE.canWin(s.bi);s.win=win;
 g.clearRect(0,0,512,320);rr(g,10,10,492,300,46);g.fillStyle='#fff8e6';g.fill();g.lineWidth=16;g.strokeStyle='#4a2a12';g.stroke();
 g.save();rr(g,18,18,476,108,38);g.clip();g.fillStyle=b.ground;g.fillRect(0,0,512,126);g.restore();
 txt(g,b.name,256,74,b.name.length>3?78:92,'#ffffff','#4a2a12',18);
 const fx=118,fy=222;g.beginPath();g.arc(fx,fy,56,0,7);g.fillStyle=win?'#62d26f':'#ff4f4f';g.fill();g.lineWidth=10;g.strokeStyle='#4a2a12';g.stroke();
 g.fillStyle='#4a2a12';g.beginPath();g.arc(fx-19,fy-14,8,0,7);g.arc(fx+19,fy-14,8,0,7);g.fill();g.lineWidth=9;g.lineCap='round';g.beginPath();if(win)g.arc(fx,fy+2,24,.35,Math.PI-.35);else g.arc(fx,fy+34,22,Math.PI+.4,-.4);g.stroke();
 if(!win){g.fillStyle='#7fd0ff';g.beginPath();g.ellipse(fx+30,fy+6,7,11,0,0,7);g.fill()}
 const sp=SE.isSp(s.bi),tw=s.bi>=102;txt(g,tw?'無盡塔':sp?'恭喜發財':'需要',320,190,46,'#4a2a12',null);txt(g,tw?SE.twFloor(s.bi)+' 樓':sp?'🧧×3':SE.fmt(b.req),320,252,66,win?'#2f9a3f':'#e23b3b',null);
 s.tex.needsUpdate=true}
function makeBoard(x,z,bw,bh,cw,ch,sc=1){const grp=new THREE.Group();grp.position.set(x,0,z);grp.scale.setScalar(sc);root.add(grp);
 const post=new THREE.Mesh(merge([part(CY(.2,.24,2.6,10),'#8a5a2b',0,1.3,-.05),part(CY(.5,.6,.3,12),'#6e4522',0,.15,-.05)]),M.v);grp.add(post);addOutline(post,.04);
 const c=canvas(cw,ch),tex=new THREE.CanvasTexture(c);tex.anisotropy=8;
 const brd=new THREE.Group();brd.position.set(0,3.25,0);brd.rotation.x=-.42;grp.add(brd);
 const wood=new THREE.Mesh(panel(bw+.3,bh+.2,.3,.5,.08).translate(0,-(bh+.2)/2,-.05),M.wood);brd.add(wood);addOutline(wood,.05);
 const face=new THREE.Mesh(new THREE.PlaneGeometry(bw,bh),new THREE.MeshBasicMaterial({map:tex,transparent:true}));face.position.set(0,0,.2);brd.add(face);
 return{c,tex,grp}}
function makeSign(bi){const b=BI[bi],o=makeBoard((b.x0+70)*K,330*K,4.4,2.75,512,320);const s={bi,c:o.c,tex:o.tex,win:null,reg:curReg,grp:o.grp};signs.push(s);drawSign(s)}
// 基地招牌：圖示（art/sign_*.png，沒有就用 canvas 畫）＋字
const BASESIGN=[{key:'home',t:'我的家',x:262,y:412,col:'#ff6b4f'},{key:'incubator',t:'孵化器',x:668,y:96,col:'#ffb21f'},{key:'pen',t:'寵物樂園',x:268,y:612,col:'#62d26f'},{key:'treadmill',t:'跑步機',x:30,y:505,col:'#45a8ff'}];
function drawIcon(g,key,cx,cy,r){g.save();g.translate(cx,cy);g.lineJoin='round';g.lineWidth=8;g.strokeStyle='#4a2a12';
 if(key==='home'){g.fillStyle='#ffe3b0';g.beginPath();g.rect(-r*.6,-r*.15,r*1.2,r*.85);g.fill();g.stroke();g.fillStyle='#ff6b4f';g.beginPath();g.moveTo(-r*.85,-r*.1);g.lineTo(0,-r*.85);g.lineTo(r*.85,-r*.1);g.closePath();g.fill();g.stroke();g.fillStyle='#8a5a2b';g.beginPath();g.rect(-r*.18,r*.25,r*.36,r*.45);g.fill();g.stroke()}
 else if(key==='incubator'){g.fillStyle='#fff4dc';g.beginPath();g.ellipse(0,r*.08,r*.55,r*.72,0,0,7);g.fill();g.stroke();g.fillStyle='#7fd66a';[[-.2,-.2,.14],[.22,.1,.11],[-.05,.4,.1]].forEach(([a,b,c])=>{g.beginPath();g.arc(a*r,b*r,c*r,0,7);g.fill()});g.fillStyle='#ffd23f';g.beginPath();g.arc(r*.55,-r*.55,r*.16,0,7);g.fill();g.stroke()}
 else if(key==='pen'){g.fillStyle='#ff9ec4';g.beginPath();g.ellipse(0,r*.25,r*.42,r*.36,0,0,7);g.fill();g.stroke();[[-.5,-.2],[-.2,-.55],[.2,-.55],[.5,-.2]].forEach(([a,b])=>{g.beginPath();g.ellipse(a*r,b*r,r*.16,r*.2,0,0,7);g.fill();g.stroke()})}
 else if(key==='treadmill'){g.fillStyle='#2d3748';g.beginPath();g.roundRect?g.roundRect(-r*.8,r*.15,r*1.6,r*.4,r*.18):g.rect(-r*.8,r*.15,r*1.6,r*.4);g.fill();g.stroke();g.strokeStyle='#ffd23f';g.lineWidth=12;g.lineCap='round';[-.45,0,.45].forEach(a=>{g.beginPath();g.moveTo(a*r-r*.12,-r*.55);g.lineTo(a*r+r*.12,-r*.3);g.lineTo(a*r-r*.12,-r*.05);g.stroke()})}
 else{g.fillStyle='#ffffff';g.beginPath();g.moveTo(0,-r*.85);g.quadraticCurveTo(r*.45,-r*.6,r*.75,-r*.62);g.quadraticCurveTo(r*.78,r*.4,0,r*.85);g.quadraticCurveTo(-r*.78,r*.4,-r*.75,-r*.62);g.quadraticCurveTo(-r*.45,-r*.6,0,-r*.85);g.fill();g.stroke();g.strokeStyle='#2fae4a';g.lineWidth=14;g.lineCap='round';g.beginPath();g.moveTo(-r*.32,0);g.lineTo(-r*.05,r*.3);g.lineTo(r*.38,-r*.25);g.stroke()}
 g.restore()}
function drawBaseSign(s){const g=s.c.getContext('2d');g.clearRect(0,0,512,256);rr(g,10,10,492,236,40);g.fillStyle='#fff8e6';g.fill();g.lineWidth=14;g.strokeStyle='#4a2a12';g.stroke();
 if(!s.img){g.beginPath();g.arc(118,128,86,0,7);g.fillStyle=s.col;g.fill();g.lineWidth=10;g.stroke()}
 if(s.img){g.drawImage(s.img,22,22,212,212)}else drawIcon(g,s.key,118,128,68);
 const n=s.t.length;txt(g,s.t,340,130,n>3?64:80,'#4a2a12',null);s.tex.needsUpdate=true}
function loadImg(src,ok){src=src.replace(/^art\//,ART);const im=new Image();im.onload=()=>ok(im);im.onerror=()=>{};im.src=src}
function makeBaseSigns(){BASESIGN.forEach(d=>{const o=makeBoard(d.x*K,d.y*K,3.6,1.8,512,256,.85);const s=Object.assign({},d,{c:o.c,tex:o.tex});drawBaseSign(s);loadImg('art/sign_'+d.key+'.png',im=>{s.img=im;drawBaseSign(s)})})}

/* ---------- 基地 ---------- */
function buildBase(){
 // 我的家
 const H=SE.HOUSE,hx=(H.x0+H.x1)/2*K,hz=(H.y0+H.y1)/2*K-.6,L=[];
 const wall=slab(7.6,6,3.6,.6,.15);L.push(part(wall,'#ffe3b0',hx,0,hz));
 L.push(part(slab(8,6.4,.35,.6,.1),'#d9b98a',hx,0,hz));
 const tri=new THREE.Shape();tri.moveTo(-5,0);tri.lineTo(5,0);tri.lineTo(0,3.4);tri.lineTo(-5,0);
 const roof=new THREE.ExtrudeGeometry(tri,{depth:7,bevelEnabled:true,bevelThickness:.18,bevelSize:.22,bevelSegments:3});roof.translate(0,0,-3.5);
 L.push(part(roof,'#ff6b4f',hx,3.5,hz),part(roof,'#e8553c',hx,3.42,hz,1.02,.97,1.01));
 L.push(part(CY(.42,.42,.1,18),'#fff8e6',hx,5.05,hz+3.72,1,1,1,Math.PI/2,0,0),part(CY(.32,.32,.12,18),'#9fd8ff',hx,5.05,hz+3.75,1,1,1,Math.PI/2,0,0));
 L.push(part(new THREE.BoxGeometry(.8,1.8,.8),'#c0563f',hx+2.6,5,hz-.8),part(new THREE.BoxGeometry(1,.25,1),'#8a3a2a',hx+2.6,5.95,hz-.8));
 L.push(part(panel(1.7,2.7,.3,.6),'#8a5a2b',hx,0,hz+3.1),part(SG(.13,8,6),'#ffd23f',hx+.52,1.35,hz+3.3));
 L.push(part(slab(2,.5,.2,.15,.05),'#e9d9b8',hx,0,hz+3.35));
 [-2.5,2.5].forEach(dx=>{L.push(part(panel(1.7,1.5,.25,.3),'#ffffff',hx+dx,1.5,hz+3.05),part(panel(1.3,1.1,.2,.22),'#9fd8ff',hx+dx,1.7,hz+3.15),
  part(new THREE.BoxGeometry(.08,1.1,.1),'#ffffff',hx+dx,2.25,hz+3.27),part(new THREE.BoxGeometry(1.3,.08,.1),'#ffffff',hx+dx,2.25,hz+3.27),
  part(slab(1.8,.5,.4,.12,.05),'#c0563f',hx+dx,1.15,hz+3.2),part(SG(.16,8,5),'#ff7aa0',hx+dx-.5,1.62,hz+3.3),part(SG(.16,8,5),'#ffd23f',hx+dx,1.62,hz+3.3),part(SG(.16,8,5),'#ff7aa0',hx+dx+.5,1.62,hz+3.3))});
 // 信箱
 L.push(part(CY(.08,.08,1.2,6),'#8a5a2b',hx+5,0.6,hz+3.8),part(slab(.7,.5,.5,.2,.05),'#45a8ff',hx+5,1.2,hz+3.8),part(new THREE.BoxGeometry(.06,.35,.2),'#ff4f4f',hx+5.38,1.6,hz+3.8));
 [[0,4.1],[.5,5.2],[-.2,6.3],[.4,7.4]].forEach(([dx,dz],i)=>L.push(part(CY(.62,.68,.14,12),i%2?'#d9cfbd':'#cfc4b0',hx+dx,.07,hz+dz,1,1,.8)));
 [[-1.5,4.2],[1.5,4.3],[-1.7,5.6],[1.8,5.5],[-3.6,3.9],[3.4,4]].forEach(([dx,dz],i)=>L.push(keep(G.flowersLo,hx+dx,0,hz+dz,1.1,1.1,1.1,0,i,0)));
 const hm=new THREE.Mesh(merge(L),M.v);root.add(hm);addOutline(hm,.06);
 for(let i=0;i<3;i++){const s=new THREE.Mesh(SG(.35,10,7),toonM({color:'#ffffff',transparent:true,opacity:.8,depthWrite:false}));root.add(s);smoke.push({m:s,o:i/3,x:hx+2.6,y:6.2,z:hz-.8})}
 // 孵化器平台
 const I=SE.INCUBATOR,iw=(I.x1-I.x0)*K,id=(I.y1-I.y0)*K,ix=(I.x0+I.x1)/2*K,iz=(I.y0+I.y1)/2*K,Lb=[];
 Lb.push(part(slab(iw+.4,id+.4,.28,1.4,.1),'#c9b48e',ix,0,iz),part(slab(iw,id,.55,1.3,.12),'#e9d9b8',ix,0,iz));
 [[I.x0,I.y0],[I.x1,I.y0],[I.x0,I.y1],[I.x1,I.y1]].forEach(([x,y],k)=>{const px=x*K+(k%2?-.6:.6),pz=y*K+(k<2?.6:-.6);Lb.push(part(CY(.14,.18,2.6,8),'#8a96a8',px,1.85,pz),part(CY(.35,.4,.25,10),'#8a96a8',px,.65,pz),part(HS(.45,10,5),'#ffb21f',px,3.15,pz,1,.6,1))});
 for(let i=0;i<5;i++)Lb.push(part(slab(2.4,.5,.22-i*.0,.18,.05),'#d9c7a0',ix-6+i*3,0,I.y1*K+.45));
 const SC=['#ff6b6b','#ffb21f','#ffe14f','#62d26f','#45a8ff','#b98cff'];let ci=0;
 const edge=(ax,az,bx,bz,n)=>{for(let k=0;k<n;k++){const t=(k+.5)/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t,len=Math.hypot(bx-ax,bz-az)/n*.86;Lb.push(part(new THREE.BoxGeometry(len,.16,.5),SC[ci++%SC.length],x,.6,z,1,1,1,0,-Math.atan2(bz-az,bx-ax),0))}};
 const ex0=I.x0*K+.25,ex1=I.x1*K-.25,ez0=I.y0*K+.25,ez1=I.y1*K-.25;edge(ex0+1,ez0,ex1-1,ez0,12);edge(ex1-1,ez1,ex0+1,ez1,12);edge(ex0,ez0+1,ex0,ez1-1,6);edge(ex1,ez1-1,ex1,ez0+1,6);
 const pm=new THREE.Mesh(merge(Lb),M.v);root.add(pm);
 // 編號圈（畫在平台上的貼花）
 const nc=canvas(1024,512);incN.c=nc;incN.tex=new THREE.CanvasTexture(nc);incN.tex.anisotropy=8;
 const nd=new THREE.Mesh(new THREE.PlaneGeometry(iw,id),new THREE.MeshBasicMaterial({map:incN.tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));nd.rotation.x=-Math.PI/2;nd.position.set(ix,.565,iz);root.add(nd);
 buildIncubatorMachine(ix,I.y0*K-2.1);
 const bulbs=new THREE.Mesh(merge([[I.x0,I.y0],[I.x1,I.y0],[I.x0,I.y1],[I.x1,I.y1]].map(([x,y],k)=>part(SG(.3,10,7),'#fff2a8',x*K+(k%2?-.6:.6),3.05,y*K+(k<2?.6:-.6)))),M.glow2);root.add(bulbs);
 // 孵化格墊子（最多 SE.SLOTMAX=48）
 const pg=slab(2.6,1.62,.2,.45,.06,3,1);padMesh=new THREE.InstancedMesh(pg,toonM({}),SE.SLOTMAX);
 const lk=merge([part(slab(.72,.3,.6,.14,.05,2,1).rotateX(Math.PI/2).translate(0,.3,0),'#ffd23f',0,0,0),part(new THREE.TorusGeometry(.24,.08,4,8,Math.PI),'#c9d2de',0,.62,0),part(CY(.07,.07,.12,8),'#1b1b1b',0,.32,.16,1,1,1,Math.PI/2,0,0)]);
 lockMesh=new THREE.InstancedMesh(lk,M.v,SE.SLOTMAX);for(let i=0;i<SE.SLOTMAX;i++)lockMesh.setColorAt(i,WHITE);lockMesh.frustumCulled=false;root.add(lockMesh);
 const hg=new THREE.ExtrudeGeometry(heartShape(),{depth:.18,bevelEnabled:true,bevelThickness:.08,bevelSize:.08,bevelSegments:1,curveSegments:4});hg.translate(0,0,-.09);
 heartMesh=new THREE.InstancedMesh(hg,toonM({color:'#ff6b8a',emissive:'#4a0a1a',shininess:60,specular:0x555555}),SE.SLOTMAX);
 [padMesh,heartMesh].forEach(m=>{m.frustumCulled=false;root.add(m)});
 // 寵物樂園圍欄
 const P=SE.PEN,posts=[],rails=[];const pz0=P.y0*K-.6,pz1=P.y1*K+.6,px0=P.x0*K-.6,px1=P.x1*K+.6;
 for(let x=px0;x<=px1+.01;x+=(px1-px0)/11){posts.push([x,pz0],[x,pz1])}
 for(let z=pz0+(pz1-pz0)/6;z<pz1-.1;z+=(pz1-pz0)/6){posts.push([px0,z],[px1,z])}
 const fl=posts.map(([x,z])=>part(CY(.16,.18,1.1,8),'#9b6a3c',x,.55,z)).concat(posts.map(([x,z])=>part(SG(.2,8,5),'#c98a4a',x,1.12,z)));
 [[px0,pz0,px1,pz0],[px0,pz1,px1,pz1],[px0,pz0,px0,pz1],[px1,pz0,px1,pz1]].forEach(([a,b,c,d])=>{const len=Math.hypot(c-a,d-b),rot=Math.atan2(d-b,c-a);[.45,.85].forEach(h=>fl.push(part(new THREE.BoxGeometry(len,.14,.1),'#c98a4a',(a+c)/2,h,(b+d)/2,1,1,1,0,-rot,0)))});
 const fm=new THREE.Mesh(merge(fl),M.v);root.add(fm);addOutline(fm,.035);
 buildPenProps();
 // 跑步機
 buildTreadmill();
 makeBaseSigns();
 // 安全線
 const sp=[];for(let y=40;y<=750;y+=40)sp.push(y);
 const pgeo=merge([part(CY(.2,.22,1,10),'#ffffff',0,.5,0),part(SG(.26,10,7),'#ffffff',0,1.05,0)]);
 safety.mat=new THREE.MeshBasicMaterial({vertexColors:true,color:'#ffffff'});safety.posts=new THREE.InstancedMesh(pgeo,safety.mat,sp.length);
 sp.forEach((y,i)=>safety.posts.setMatrixAt(i,new THREE.Matrix4().makeTranslation(SE.BASE_X1*K,0,y*K)));safety.posts.frustumCulled=false;root.add(safety.posts);
 const dc=canvas(32,128),dg=dc.getContext('2d');dg.fillStyle='#ffffff';rr(dg,4,8,24,72,10);dg.fill();safety.tex=new THREE.CanvasTexture(dc);safety.tex.wrapT=THREE.RepeatWrapping;safety.tex.repeat.set(1,20);
 safety.stripMat=new THREE.MeshBasicMaterial({map:safety.tex,transparent:true,opacity:.85,depthWrite:false});
 const strip=new THREE.Mesh(new THREE.PlaneGeometry(.75,40),safety.stripMat);strip.rotation.x=-Math.PI/2;strip.position.set(SE.BASE_X1*K,.03,19);root.add(strip);
 const gc=canvas(64,64),gg=gc.getContext('2d'),gr=gg.createLinearGradient(0,0,64,0);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');gg.fillStyle=gr;gg.fillRect(0,0,64,64);
 safety.glowMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(gc),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
 const glow=new THREE.Mesh(new THREE.PlaneGeometry(3.2,40),safety.glowMat);glow.rotation.x=-Math.PI/2;glow.position.set(SE.BASE_X1*K,.04,19);root.add(glow);
}
function buildTreadmill(){
 const R=SE.TMR,x0=R.x0*K,x1=R.x1*K,z0=R.y0*K,z1=R.y1*K,cx=(x0+x1)/2,cz=(z0+z1)/2,L=x1-x0,D=z1-z0;
 const g=new THREE.Group();root.add(g);tm.group=g;
 tm.mat=toonM({color:'#b07a45',shininess:50,specular:0x333333});
 tm.trim=toonM({color:'#8a5a2b',shininess:40,specular:0x222222});
 const base=new THREE.Mesh(slab(L,D,.55,.8,.14),tm.mat);base.position.set(cx,0,cz);g.add(base);addOutline(base,.05);
 const plinth=new THREE.Mesh(slab(L+.4,D+.4,.22,.9,.08),tm.trim);plinth.position.set(cx,0,cz);g.add(plinth);
 // 輸送帶
 const bc=canvas(64,64),bg=bc.getContext('2d');bg.fillStyle='#2d3748';bg.fillRect(0,0,64,64);bg.fillStyle='#4a5568';bg.fillRect(26,0,14,64);bg.fillStyle='rgba(255,255,255,.06)';bg.fillRect(0,0,64,4);bg.fillRect(0,60,64,4);
 tm.belt=new THREE.CanvasTexture(bc);tm.belt.wrapS=THREE.RepeatWrapping;tm.belt.repeat.set((L-1.6)/1.5,1);tm.belt.anisotropy=4;
 const belt=new THREE.Mesh(new THREE.PlaneGeometry(L-1.6,D-1.1),new THREE.MeshLambertMaterial({map:tm.belt}));belt.rotation.x=-Math.PI/2;belt.position.set(cx,.585,cz);g.add(belt);
 tm.rollers=[];[x0+.8,x1-.8].forEach(x=>{const r=new THREE.Mesh(CY(.3,.3,D-1.1,16),toonM({color:'#c9d2de',shininess:80,specular:0x888888}));r.rotation.x=Math.PI/2;r.position.set(x,.42,cz);g.add(r);tm.rollers.push(r)});
 // 側邊扶手（只在遠側，近側保持低矮看得到人物）
 const metal=toonM({color:'#e8edf5',shininess:90,specular:0x999999});
 [x0+1,x1-1].forEach(x=>{const p=new THREE.Mesh(CY(.1,.1,1.3,8),metal);p.position.set(x,1.2,z0+.35);g.add(p)});
 const rail=new THREE.Mesh(CY(.12,.12,L-1.8,10),metal);rail.rotation.z=Math.PI/2;rail.position.set(cx,1.85,z0+.35);g.add(rail);
 [x0+1,x1-1].forEach(x=>{const k=new THREE.Mesh(SG(.16,10,7),metal);k.position.set(x,1.85,z0+.35);g.add(k)});
 // 右側控制台（螢幕面向鏡頭）
 const cxp=x1-1.4,czp=z0+.2;
 [-1.2,1.2].forEach(d=>{const p=new THREE.Mesh(CY(.13,.15,2.4,8),metal);p.position.set(cxp+d,1.6,czp);g.add(p)});
 const pnl=new THREE.Group();pnl.position.set(cxp,3.35,czp);pnl.rotation.x=-.45;g.add(pnl);
 const frame=new THREE.Mesh(panel(3.9,2.05,.3,.35,.07).translate(0,-1.025,0),tm.mat);pnl.add(frame);addOutline(frame,.05);
 const sc=canvas(512,256);tm.sc=sc;tm.scTex=new THREE.CanvasTexture(sc);tm.scTex.anisotropy=8;
 const scr=new THREE.Mesh(new THREE.PlaneGeometry(3.5,1.75),new THREE.MeshBasicMaterial({map:tm.scTex}));scr.position.z=.17;pnl.add(scr);
 // 前端小燈
 tm.cx=cx;tm.cz=cz;tm.std=g.children.filter(o=>o!==pnl).concat(frame);
 tm.lamp=new THREE.Mesh(SG(.2,10,7),new THREE.MeshBasicMaterial({color:'#62ff9a'}));tm.lamp.position.set(1.6,1.1,.1);pnl.add(tm.lamp);
}
/* R29：造型跑步機。把原本的台身藏起來換成 tmx.js 的造型；螢幕共用同一片，數字改成實際每步速度 */
let tmkNow=0,tmkRig=null;
W.setTmk=function(id){id=id|0;if(!tm.group||id===tmkNow)return;if(tmkRig){tm.group.remove(tmkRig.g);tmkRig.free();tmkRig=null}tmkNow=id;if(id&&SE.tmx){const r=SE.tmx.make(id);if(r){r.g.position.set(tm.cx,0,tm.cz);tm.group.add(r.g);tmkRig=r}else tmkNow=0}tm.std.forEach(o=>o.visible=!tmkRig);tm.shake=1;drawScreen(tierNow)};
function drawScreen(tier){const g=tm.sc.getContext('2d'),T=SE.TM[tier];g.clearRect(0,0,512,256);rr(g,6,6,500,244,34);g.fillStyle='#1b2a3a';g.fill();g.lineWidth=10;g.strokeStyle='#0d1620';g.stroke();
 g.save();rr(g,6,6,500,244,34);g.clip();const gr=g.createLinearGradient(0,0,512,0);if(T.c==='rainbow'){['#ff4f4f','#ffb21f','#ffe14f','#62d26f','#45a8ff','#b98cff'].forEach((c,i)=>gr.addColorStop(i/5,c))}else{gr.addColorStop(0,T.c);gr.addColorStop(1,T.c)}g.fillStyle=gr;g.fillRect(0,0,512,96);g.restore();
 const TK=SE.TMK[tmkNow];txt(g,TK?TK.n:T.n,256,54,62,'#ffffff','#4a2a12',12);if(TK){txt(g,'每步 +'+SE.fmt(SE.tmGain()),256,146,70,'#62ff9a','#0d1620',10);txt(g,'速度 ×'+(+SE.tmkMul(tmkNow).toFixed(1)),256,216,46,'#ffe14f','#0d1620',9)}else txt(g,'每步 +'+SE.fmt(SE.tmGain()),256,170,80,'#62ff9a','#0d1620',10);tm.scTex.needsUpdate=true}

/* ---------- 遠方背景、天空、粒子 ---------- */
function ptex(kind){const c=canvas(64,64),g=c.getContext('2d');g.translate(32,32);
 if(kind==='leaf'){g.rotate(.6);g.fillStyle='#7fd66a';g.beginPath();g.ellipse(0,0,26,12,0,0,7);g.fill();g.strokeStyle='#3a9e45';g.lineWidth=3;g.beginPath();g.moveTo(-24,0);g.lineTo(24,0);g.stroke()}
 else if(kind==='bubble'){g.strokeStyle='rgba(255,255,255,.95)';g.lineWidth=5;g.beginPath();g.arc(0,0,22,0,7);g.stroke();g.fillStyle='rgba(200,240,255,.35)';g.fill();g.fillStyle='#fff';g.beginPath();g.arc(-8,-9,6,0,7);g.fill()}
 else if(kind==='snow'){const gr=g.createRadialGradient(0,0,0,0,0,28);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.5,'rgba(255,255,255,.9)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.beginPath();g.arc(0,0,28,0,7);g.fill()}
 else if(kind==='sprk'){g.rotate(.7);g.fillStyle='#fff';rr(g,-26,-9,52,18,9);g.fill();g.fillStyle='rgba(255,255,255,.6)';rr(g,-20,-6,30,5,2.5);g.fill()}
 else if(kind==='feather'){g.rotate(-.5);g.fillStyle='#ffffff';g.beginPath();g.moveTo(0,-28);g.quadraticCurveTo(16,-6,0,28);g.quadraticCurveTo(-16,-6,0,-28);g.fill();g.strokeStyle='rgba(190,205,230,.9)';g.lineWidth=2.5;g.beginPath();g.moveTo(0,-24);g.lineTo(0,30);g.stroke()}
 else if(kind==='star'){g.fillStyle='#fff';g.beginPath();for(let i=0;i<8;i++){const r=i%2?7:30,a=i/8*6.283;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.fill();const gr=g.createRadialGradient(0,0,0,0,0,16);gr.addColorStop(0,'rgba(255,255,220,1)');gr.addColorStop(1,'rgba(255,255,220,0)');g.fillStyle=gr;g.beginPath();g.arc(0,0,16,0,7);g.fill()}
 else{const gr=g.createRadialGradient(0,0,0,0,0,30);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.35,'rgba(255,255,255,.8)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.beginPath();g.arc(0,0,30,0,7);g.fill()}
 return new THREE.CanvasTexture(c)}
const PK=[ // 每區環境粒子：貼圖、顏色、大小(公尺)、混合、運動方式 mo（float 飄、fall 落、rise 升、wind 橫吹、spark 火花拋物線）、tw 閃爍、multi 多色
 {tex:'dot',col:'#fff3a0',size:.32,add:false,mo:'float',sw:1},     // 基地：花粉
 {tex:'leaf',col:'#ffffff',size:.6,add:false,mo:'fall',sw:1},      // 森林：落葉
 {tex:'bubble',col:'#ffffff',size:.55,add:false,mo:'rise'},        // 湖泊：泡泡
 {tex:'dot',col:'#f0c878',size:.3,add:false,mo:'wind'},            // 沙漠：沙塵
 {tex:'snow',col:'#ffffff',size:.42,add:false,mo:'fall',sw:1,vy:2},// 雪地：雪花
 {tex:'dot',col:'#ffa040',size:.38,add:true,mo:'rise',vy:2},       // 火山：火星
 {tex:'star',col:'#fff8c0',size:.48,add:true,mo:'float',tw:1},     // 太空：閃星
 {tex:'sprk',col:'#ffffff',size:.26,add:false,mo:'fall',sw:1,vy:1.6,multi:['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#b98cff','#ffffff']}, // 糖果：糖粒
 {tex:'bubble',col:'#ffffff',size:.5,add:false,mo:'rise',vy:1.4},  // 海底：泡泡
 {tex:'dot',col:'#ffffff',size:.3,add:false,mo:'float',sw:1,multi:['#ffd84a','#ff9ec4','#7fc8ff','#ffffff']}, // 天空：彩色光點
 {tex:'star',col:'#ffffff',size:.34,add:true,mo:'float',tw:1,multi:['#7ffcff','#ff8fe0','#c8a8ff','#ffffff']}, // 水晶：閃光
 {tex:'dot',col:'#ffd060',size:.22,add:true,mo:'spark'},           // 機械城：小火花
 {tex:'star',col:'#ffffff',size:.4,add:true,mo:'float',tw:1,multi:['#ff8ab8','#ffd84a','#7fe08a','#7fc8ff','#c8a0ff','#ffb03f']}]; // 彩虹：彩色閃星
const PVS=`attribute float ph;attribute float sz;attribute vec3 pc;uniform float t;uniform float vh;uniform float tw;varying float va;varying vec3 vc;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vc=pc;va=mix(1.,.3+.7*abs(sin(t*2.3+ph)),tw);gl_PointSize=sz*(1.+.35*tw*va)*projectionMatrix[1][1]*vh*.5/-mv.z;gl_Position=projectionMatrix*mv;}`;
const PFS=`uniform sampler2D map;uniform vec3 col;uniform float op;varying float va;varying vec3 vc;void main(){vec4 c=texture2D(map,gl_PointCoord);gl_FragColor=vec4(col*vc*c.rgb,c.a*op*va);if(gl_FragColor.a<.01)discard;}`;
function mkPoints(n){const g=new THREE.BufferGeometry(),P=new Float32Array(n*3),ph=new Float32Array(n),sz=new Float32Array(n),pc=new Float32Array(n*3).fill(1);for(let i=0;i<n;i++){ph[i]=Math.random()*6.28;sz[i]=.6+Math.random()*.8}
 g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('pc',new THREE.BufferAttribute(pc,3));g.setAttribute('ph',new THREE.BufferAttribute(ph,1));g.setAttribute('sz',new THREE.BufferAttribute(sz,1));
 const u={t:{value:0},vh:{value:800},tw:{value:0},map:{value:null},col:{value:C('#ffffff')},op:{value:0}};
 const m=new THREE.ShaderMaterial({uniforms:u,vertexShader:PVS,fragmentShader:PFS,transparent:true,depthWrite:false});
 const p=new THREE.Points(g,m);p.frustumCulled=false;const v2=new THREE.Vector2();p.onBeforeRender=r=>{r.getDrawingBufferSize(v2);u.vh.value=v2.y};root.add(p);return{p,u,P,n,vel:new Float32Array(n*3),kind:-9}}
let PT={};
function initParticles(){PT.tex={};['dot','leaf','bubble','snow','star','sprk','feather'].forEach(k=>PT.tex[k]=ptex(k));['petal','maple','note','rain'].forEach(k=>PT.tex[k]=ptex5(k));PT.amb=mkPoints(140);PT.gs=mkPoints(60);PT.gs.u.map.value=PT.tex.star;PT.gs.u.col.value=C('#ffffff');PT.gs.u.tw.value=1;PT.gs.p.material.blending=THREE.AdditiveBlending;PT.gs.u.op.value=0}
function respawn(S,i,k,px,pz,full){const P=S.P,v=S.vel,R=Math.random,d=PK[k],mo=d.mo,vy=d.vy||1;P[i*3]=px+(R()*2-1)*24;P[i*3+2]=pz-20+R()*28;
 let y=R()*9;if(!full){if(mo==='fall')y=9+R()*.5;else if(mo==='rise')y=0;}if(mo==='wind')y=R()*3;if(mo==='spark')y=full?R()*3:R()*2.5;P[i*3+1]=y;
 v[i*3]=mo==='wind'?-(5+R()*4):mo==='spark'?(R()-.5)*3:(R()-.5)*.6;v[i*3+1]=mo==='fall'?-(.6+R()*.6)*vy:mo==='rise'?(.7+R()*.7)*vy:mo==='spark'?2+R()*3:k===6?(R()-.5)*.2:(R()-.5)*.3;v[i*3+2]=(mo==='spark'?(R()-.5)*3:(R()-.5)*.6)}
function stepParticles(dt,t,px,pz,kind){const S=PT.amb,def=PK[kind+1];
 if(S.kind!==kind){S.u.op.value=Math.max(0,S.u.op.value-dt*3);if(S.u.op.value<=0||S.kind===-9){S.kind=kind;S.u.map.value=PT.tex[def.tex];S.u.col.value=C(def.col);S.p.material.blending=def.add?THREE.AdditiveBlending:THREE.NormalBlending;S.p.material.needsUpdate=true;S.u.tw.value=def.tw?1:0;
  const sz=S.p.geometry.attributes.sz,pc=S.p.geometry.attributes.pc;for(let i=0;i<S.n;i++){respawn(S,i,kind+1,px,pz,true);sz.array[i]=def.size*(.6+Math.random()*.8);const c=def.multi?C(def.multi[i%def.multi.length]):WHITE;pc.setXYZ(i,c.r,c.g,c.b)}sz.needsUpdate=true;pc.needsUpdate=true}}
 else S.u.op.value=Math.min(kind===-1?.75:1,S.u.op.value+dt*2);
 const k=kind+1,P=S.P,v=S.vel,sw=(PK[k].sw||0)*.6,spk=PK[k].mo==='spark';
 for(let i=0;i<S.n;i++){const j=i*3;if(spk)v[j+1]-=7*dt;P[j]+=v[j]*dt+(sw?Math.sin(t*1.7+i)*sw*dt:0);P[j+1]+=v[j+1]*dt;P[j+2]+=v[j+2]*dt;
  const dx=P[j]-px;if(dx<-25)P[j]+=50;else if(dx>25)P[j]-=50;const dz=P[j+2]-(pz-6);if(dz<-15)P[j+2]+=28;else if(dz>13)P[j+2]-=28;
  if(P[j+1]<0||P[j+1]>10)respawn(S,i,k,px,pz,false)}
 S.p.geometry.attributes.position.needsUpdate=true;S.u.t.value=t;
 // 太空地面閃星
 const G2=PT.gs,on=kind===5||kind===11||(kind>=12&&!!(TH[KINDS[kind]]||{}).gs);G2.u.op.value=on?Math.min(1,G2.u.op.value+dt*2):Math.max(0,G2.u.op.value-dt*3);G2.p.visible=G2.u.op.value>0;G2.u.t.value=t;
 if(G2.p.visible){if(G2.kind!==kind&&on){G2.kind=kind;const sz=G2.p.geometry.attributes.sz,pc=G2.p.geometry.attributes.pc,ml=PK[kind+1].multi;for(let i=0;i<G2.n;i++){G2.P[i*3]=px+(Math.random()*2-1)*24;G2.P[i*3+1]=.15;G2.P[i*3+2]=pz-16+Math.random()*24;sz.array[i]=.35+Math.random()*.5;const c=ml?C(ml[i%ml.length]):WHITE;pc.setXYZ(i,c.r,c.g,c.b)}sz.needsUpdate=true;pc.needsUpdate=true}
  for(let i=0;i<G2.n;i++){const j=i*3;const dx=G2.P[j]-px;if(dx<-25)G2.P[j]+=50;else if(dx>25)G2.P[j]-=50;const dz=G2.P[j+2]-(pz-4);if(dz<-13)G2.P[j+2]+=24;else if(dz>11)G2.P[j+2]-=24}G2.p.geometry.attributes.position.needsUpdate=true}else G2.kind=-9}

const ZAX=new V3(0,0,1);
const _DM=new THREE.Matrix4(),_DQ=new THREE.Quaternion(),_DQ2=new THREE.Quaternion(),_DE=new THREE.Euler(),_DV=new V3(),_DS=new V3(),_DP=new V3(),_DT=new V3(1e-4,1e-4,1e-4);
function updDyn(t,px,E){const mx=_DM,q=_DQ,q2=_DQ2,e=_DE,v=_DV,sc=_DS;dyn.forEach(d=>{if(E&&d.reg!==E)return;
  if(px!=null&&d.x1!=null&&(d.x1<px-W.cullX-12||d.x0>px+W.cullX+12))return;
  if(d.kind==='bubble'){const m=d.meshes[0];d.items.forEach((it,j)=>{for(let k=0;k<d.n;k++){const u=(t*.32+k/d.n+j*.37)%1,s=(.45+u*.9)*Math.min(1,(1-u)*8,u*12);
    mx.makeScale(s,s,s);mx.setPosition(it.x*K+Math.sin(t*2.2+k*1.9+j)*.18*(1+u),.55+u*6,it.y*K+Math.cos(t*1.7+k)*.1);m.setMatrixAt(j*d.n+k,mx)}});m.instanceMatrix.needsUpdate=true;return}
  if(d.kind==='spin'){d.items.forEach((it,i)=>{const s=it.s||1;sc.set(s,s,s);e.set(0,it.ry||0,0);q.setFromEuler(e);v.set(d.off[0]*s,d.off[1]*s,d.off[2]*s).applyQuaternion(q);v.x+=it.x*K;v.z+=it.y*K;v.y+=it.hover||0;
    q2.setFromAxisAngle(ZAX,t*(it.spd||1.3)+i);q.multiply(q2);mx.compose(v,q,sc);d.meshes[0].setMatrixAt(i,mx)});d.meshes[0].instanceMatrix.needsUpdate=true;return}
  d.items.forEach((it,i)=>{const b=it._base,bob=Math.sin(t*(d.slow?.9:1.2)+i*1.7)*(d.slow?.35:.25);e.set(d.spin?t*.4+i:0,(it.ry||0)+(d.slow?Math.sin(t*.3+i)*.25:t*(d.spin?.5:.15)),d.spin?t*.3:0);q.setFromEuler(e);
   const sx=(it.sx||1)*it.s,sy=(it.sy||1)*it.s,sz=(it.sz||1)*it.s;mx.compose(_DP.set(it.x*K,(it.hover||0)+bob,it.y*K),q,sc.set(sx,sy,sz));d.meshes.forEach((m,mi)=>{if(mi===1&&d.ringIdx&&!d.ringIdx[i])mx.scale(_DT);m.setMatrixAt(i,mx)})});d.meshes.forEach(m=>m.instanceMatrix.needsUpdate=true)});}

/* ---------- 第二輪：孵化機、樂園道具、遠景佈景板、雲、草地細節 ---------- */
function buildIncubatorMachine(x,z){const L=[];
 L.push(part(CY(1.95,2.15,.5,22),'#2fa898',x,.25,z),part(CY(1.75,1.85,.95,22),'#5fd0c0',x,.97,z),part(new THREE.TorusGeometry(1.8,.13,6,26),'#ffd23f',x,1.45,z,1,1,1,Math.PI/2,0,0),part(CY(1.55,1.55,.1,22),'#fff4dc',x,1.48,z),
  part(SG(.34,12,8),'#fff4dc',x-.62,1.9,z+.1,1,1.3,1),part(SG(.3,12,8),'#bfe6ff',x+.55,1.86,z+.25,1,1.3,1),part(SG(.34,12,8),'#ffd0dc',x,1.92,z-.5,1,1.3,1),
  part(CY(.4,.62,.4,16),'#2fa898',x,3.1,z),part(new THREE.TorusGeometry(.5,.08,6,16),'#ffd23f',x,2.92,z,1,1,1,Math.PI/2,0,0),part(CY(.1,.1,.35,8),'#8a96a8',x,3.45,z),
  part(panel(1.5,.6,.16,.15),'#2d3748',x,.62,z+1.76),part(SG(.1,8,5),'#ff4f4f',x-.45,.92,z+1.86),part(SG(.1,8,5),'#ffd23f',x,.92,z+1.86),part(SG(.1,8,5),'#62d26f',x+.45,.92,z+1.86));
 [-1,1].forEach(sx=>{L.push(part(CY(.2,.2,1.6,10),'#c9d2de',x+sx*2.25,.55,z+.3,1,1,1,Math.PI/2,0,0),part(SG(.26,10,6),'#c9d2de',x+sx*2.25,.55,z+1.1),part(CY(.3,.34,1.1,12),'#8a96a8',x+sx*2.25,.55,z-.55))});
 const m=new THREE.Mesh(merge(L),M.v);root.add(m);addOutline(m,.05);
 const dome=new THREE.Mesh(HS(1.55,22,10),M.glass);dome.position.set(x,1.5,z);dome.renderOrder=2;root.add(dome);
 const bulb=new THREE.Mesh(SG(.3,12,8),new THREE.MeshBasicMaterial({color:'#fff2a8'}));M.bulb=bulb.material;bulb.position.set(x,3.82,z);root.add(bulb);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(1.4,.06,6,26),new THREE.MeshBasicMaterial({color:'#ffb21f'}));ring.rotation.x=Math.PI/2;ring.position.set(x,1.56,z);root.add(ring)}
function buildPenProps(){const L=[],W2=[],k=v=>v*K;
 // 樂園道具的 2D 碰撞圓（px），給 game 的寵物避障用
 W.penObstacles=[{x:338,y:482,r:36,k:'house'},{x:712,y:672,r:17,k:'bowl'},{x:682,y:678,r:17,k:'bowl'},{x:398,y:690,r:14,k:'ball'},{x:640,y:696,r:13,k:'ball'},{x:560,y:468,r:13,k:'ball'},
  {x:331,y:662,r:28,k:'pond'},{x:359,y:662,r:28,k:'pond'},...[480,640].flatMap(x=>[-28,0,28].map(d=>({x:x+d,y:455,r:17,k:'flowers'})))];
 // 寵物小屋（右上角）
 const hx=k(338),hz=k(482),H0=L.length;L.push(part(slab(2.6,2,1.7,.3,.08),'#ffd08a',hx,0,hz));
 const tri=new THREE.Shape();tri.moveTo(-1.65,0);tri.lineTo(1.65,0);tri.lineTo(0,1.3);tri.lineTo(-1.65,0);const rf=new THREE.ExtrudeGeometry(tri,{depth:2.3,bevelEnabled:true,bevelThickness:.08,bevelSize:.1,bevelSegments:2});rf.translate(0,0,-1.15);
 L.push(part(rf,'#45a8ff',hx,1.7,hz),part(panel(.95,1.15,.12,.45),'#5a3a2a',hx,.05,hz+1.02),part(panel(.9,.32,.08,.1),'#ffffff',hx,1.3,hz+1.03),part(SG(.12,8,5),'#ff9ec4',hx,2.55,hz+1.18));
 for(let i=H0;i<L.length;i++){L[i].translate(-hx,0,-hz);L[i].scale(.78,.78,.78);L[i].translate(hx,0,hz)}
 // 飼料盆、水盆（右下）
 const bowl=(x,z,col,fill)=>{L.push(part(CY(.55,.42,.3,16),col,x,.15,z),part(new THREE.TorusGeometry(.5,.08,6,18),col,x,.3,z,1,1,1,Math.PI/2,0,0),part(CY(.45,.45,.04,14),fill,x,.27,z));if(fill==='#a0642d')for(let i=0;i<6;i++)L.push(part(SG(.09,6,4),'#c98a4a',x+Math.cos(i)*.25,.32,z+Math.sin(i*1.7)*.22))};
 bowl(k(712),k(672),'#ff5a5a','#a0642d');bowl(k(712)-1.5,k(672)+.3,'#45a8ff','#7fd0ff');
 // 球
 const ball=(x,z,c1,c2,r)=>{L.push(part(HS(r,12,6),c1,x,r,z),part(HS(r,12,6),c2,x,r,z,1,1,1,Math.PI,0,0),part(new THREE.TorusGeometry(r*1.01,.05,5,18),'#ffffff',x,r,z,1,1,1,Math.PI/2,0,0))};
 ball(k(398),k(690),'#ff4f5a','#ffffff',.38);ball(k(640),k(696),'#ffd23f','#45a8ff',.32);ball(k(560),k(468),'#62d26f','#ffffff',.3);
 // 小水池（左下）
 const qx=k(345),qz=k(662);for(let i=0;i<12;i++){const a=i/12*6.283;L.push(part(lumpy(i*1.3,6,4),i%3?'#b9c4c8':'#cfd8dc',qx+Math.cos(a)*1.75,.12,qz+Math.sin(a)*1.15,.32,.22,.28))}
 L.push(keep(G.lily,qx+.4,.08,qz-.2,1,1,1,0,0,0));
 // 花圃（上緣內側）
 [k(480),k(640)].forEach(x=>{const z=k(455);L.push(part(slab(4,.9,.32,.4,.08),'#9b6a3c',x,0,z),part(slab(3.7,.6,.06,.28,.03),'#6e4522',x,.31,z));for(let i=0;i<4;i++)L.push(keep(G.flowersLo,x-1.35+i*.9,.32,z,1.05,1.05,1.05,0,i*1.3,0))});
 const m=new THREE.Mesh(merge(L),M.v);root.add(m);addOutline(m,.04);
 const wtr=new THREE.Mesh(CY(1.5,1.5,.05,24),M.water);wtr.scale.z=.65;wtr.position.set(qx,.05,qz);root.add(wtr)}
// 遠景佈景板（世界後緣 z=-8 / -16），隨玩家 x 以 0.9 / 0.8 倍視差移動
const HILLC=['#5cbf4a','#3f9a48','#4fae8a','#e8b860','#b8cce4','#4a2a22','#3a3070','#ff9ecf','#3f9fc0','#ffffff','#2a1f50','#7d8a9c','#9fe0a0'],
 HILLF=['#9fd88a','#7fc87a','#8fd0b8','#f2d08a','#dce8f6','#7a4a3a','#5a4f9a','#ffd0e8','#7fcfe0','#dceaff','#4a3a80','#b0bccb','#ffd6f0'],
 CLOUDOP=[.92,.92,.92,.92,.92,.55,0,.92,0,1,0,.7,.95];
let BD=[],CLOUDS=[];
function hillCanvas(far){const c=canvas(1024,far?320:256),g=c.getContext('2d'),H=c.height,R=rng(far?77:33);
 const hump=(x,y,r,col)=>{g.fillStyle=col;[-1024,0,1024].forEach(o=>{g.beginPath();g.arc(x+o,y,r,0,7);g.fill()})};
 const pts=[];for(let x=0;x<1024;x+=70+R()*90)pts.push([x,H*(far?.5:.58)+R()*H*.14,(far?120:80)+R()*(far?110:70)]);
 pts.forEach(([x,y,r])=>hump(x,y+6,r,'#c4c4c4'));pts.forEach(([x,y,r])=>hump(x,y,r,'#e6e6e6'));pts.forEach(([x,y,r])=>hump(x-r*.25,y-r*.25,r*.45,'#ffffff'));
 g.fillStyle='#d8d8d8';g.fillRect(0,H*.82,1024,H*.18);
 if(!far){g.fillStyle='#b8b8b8';for(let i=0;i<26;i++){const x=R()*1024,y=H*.6+R()*H*.25;[-1024,0,1024].forEach(o=>{g.beginPath();g.arc(x+o,y,10+R()*14,0,7);g.fill()})}}
 return c}
function cloudCanvas(seed){const c=canvas(256,128),g=c.getContext('2d'),R=rng(seed);g.fillStyle='rgba(200,215,235,.9)';
 const B=[[70,78,36],[118,62,46],[168,72,38],[200,86,26],[44,90,24]];B.forEach(([x,y,r])=>{g.beginPath();g.arc(x+2,y+8,r,0,7);g.fill()});g.fillStyle='#ffffff';B.forEach(([x,y,r])=>{g.beginPath();g.arc(x,y,r,0,7);g.fill()});
 g.fillRect(44,80,160,30);return c}
function buildBackdrop(){
 [{z:-8,h:10,par:.9,far:0,tw:40},{z:-16,h:15,par:.8,far:1,tw:60}].forEach(L=>{const tex=new THREE.CanvasTexture(hillCanvas(L.far));tex.wrapS=THREE.RepeatWrapping;
  const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.3,color:L.far?HILLF[0]:HILLC[0]});const m=new THREE.Mesh(new THREE.PlaneGeometry(160,L.h),mat);m.position.set(0,L.h/2-.4,L.z);m.renderOrder=-1;root.add(m);BD.push(Object.assign(L,{m,mat,tex,ptex:tex,tc:C(mat.color)}))});
 // 兩層共用同一張 bg_hills 貼圖（重複與捲動改寫在 UV 上，不再上傳兩份 2048 貼圖）
 loadImg('art/bg_hills.png',im=>{const t=new THREE.Texture(im);t.wrapS=THREE.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;BD.forEach(L=>{L.itex=t})});
 for(let i=0;i<4;i++){const tex=new THREE.CanvasTexture(cloudCanvas(i*13+5)),sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,opacity:.92}));sp.scale.set(7+i,3.5+i*.5,1);root.add(sp);CLOUDS.push({sp,ox:i*14-20,z:-4-i*2.2,y:10+(i%2)*1.5,sp2:.4+i*.15});
  loadImg('art/cloud_'+(i+1)+'.png',im=>{const t=new THREE.Texture(im);t.needsUpdate=true;sp.material.map=t;sp.material.needsUpdate=true;sp.scale.set(8+i,8*(im.height/im.width)+i*.5,1)})}}
let HCC=null,HFC=null;const IMGC0=C('#cfe6d2'),IMGC1=C('#ffffff');
function updBackdrop(dt,t,px,bi,k){if(!HCC){HCC=HILLC.map(C);HFC=HILLF.map(C)}const tc=HCC[bi+1],tf=HFC[bi+1];
 const green=bi<=1;BD.forEach(L=>{const useImg=green&&L.itex,tx=useImg?L.itex:L.ptex;if(L.mat.map!==tx){L.mat.map=tx;L.tex=tx}L.m.position.x=px;{const o=px*(1-L.par)/L.tw,r=160/L.tw;if(L.uo!==o){L.uo=o;const uv=L.m.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,(i%2?r:0)+o);uv.needsUpdate=true}}const want=useImg?(L.far?IMGC0:IMGC1):(L.far?tf:tc);L.mat.color.lerp(want,k)});
 const cl=CLOUDOP[bi+1];CLOUDS.forEach(c=>{c.ox+=c.sp2*dt;const span=60;let rx=((c.ox+px*.15)%span+span)%span-span/2;c.sp.position.set(px+rx,c.y,c.z);c.sp.material.opacity+=(cl-c.sp.material.opacity)*k;c.sp.material.color.setHex(bi===4?0xb8a8a0:0xffffff);c.sp.visible=c.sp.material.opacity>.02})}
// 草地細節貼圖（art/tex_grass.png，有才用；每 8m 重複一次，乘上原本顏色）
const GMATS=[];let baseCv=null;
function loadGrassDetail(){loadImg('art/tex_grass.png',im=>{const t=new THREE.Texture(im);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;const cc=canvas(16,16),cg=cc.getContext('2d');cg.drawImage(im,0,0,16,16);const px_=cg.getImageData(0,0,16,16).data;let ar=0,ag=0,ab=0;for(let i=0;i<px_.length;i+=4){ar+=px_[i];ag+=px_[i+1];ab+=px_[i+2]}const n_=px_.length/4*255,avg=new THREE.Vector3(ar/n_,ag/n_,ab/n_);
 GMATS.forEach(({mat,w,h})=>{mat.onBeforeCompile=sh=>{sh.uniforms.dMap={value:t};sh.uniforms.dAvg={value:avg};sh.uniforms.dRep={value:new THREE.Vector2(w/8,h/8)};sh.fragmentShader='uniform sampler2D dMap;uniform vec2 dRep;uniform vec3 dAvg;\n'+sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb*=mix(vec3(1.),texture2D(dMap,vUv*dRep).rgb/dAvg,.7);')};mat.customProgramCacheKey=()=>'gdet';mat.needsUpdate=true})})}
function drawNumbers(){const I=SE.INCUBATOR,c=incN.c,g=c.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);const sx=c.width/(I.x1-I.x0),sy=c.height/(I.y1-I.y0);g.setTransform(sx,0,0,sy,-I.x0*sx,-I.y0*sy);
 const SC=['#ff6b6b','#ffb21f','#62d26f','#45a8ff','#b98cff','#ff8fd0'];
 for(let i=0;i<Math.min(SE.SLOTMAX,padN+2);i++){const p=SE.slotPos(i),lk=i>=padN,cx=p.x-21,cy=p.y+11;g.beginPath();g.arc(cx,cy,7,0,7);g.fillStyle=lk?'#b8ae9a':SC[i%6];g.fill();g.lineWidth=2;g.strokeStyle='#3a2a1e';g.stroke();
  g.font=`900 ${i>=9?8.5:10}px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.lineWidth=3;g.strokeStyle='#3a2a1e';g.strokeText(String(i+1),cx,cy+.5);g.fillStyle='#ffffff';g.fillText(String(i+1),cx,cy+.5)}
 incN.n=padN;incN.tex.needsUpdate=true}
/* ---------- 區域延遲建立 / 釋放 ---------- */
// 分 4 步：0→1 配置裝飾、1→2 畫地面貼圖、2→3 上傳貼圖、3→4 建 InstancedMesh＋拱門＋招牌
const RST=W._rs=[];  // 除錯：最近 100 步的 [區, 步驟, 毫秒]
function regionStep(E){const t0=performance.now(),st0=E.st;try{regionStep1(E)}finally{RST.push([E.i,st0,Math.round(performance.now()-t0)]);if(RST.length>100)RST.shift()}}
function regionStep1(E){const save=root;E.si=E.si||0;if(E.st===3)E.si=0;if(!E.grp){E.grp=new THREE.Group();E.grp.name='reg'+E.i;root.add(E.grp)}root=E.grp;curReg=E;
 try{if(E.st===0){E.deco=decorate(E.r);E.st=1}
  else if(E.st===1){paintGround(E.r,E.prev,E.next,E.deco);E.st=2}
  else if(E.st===2){if(W.renderer&&W.renderer.initTexture)E.tex.forEach(t=>W.renderer.initTexture(t));E.st=3}  // 先上傳地面貼圖，避免第一次出現在畫面時卡一下
  else if(E.st===3){const d0=dyn.length;buildDecor(E.deco,E.r.kind);const bi=E.r.bi;if(bi!=null){if(bi%SE.CHL>0)gate(bi);makeSign(bi)}E.deco=null;E.st=4;updDyn(0,null,E)}}
 finally{root=save;curReg=null}}
function freeze(E){E.grp.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false});E.grp.updateMatrixWorld(true)}  // 區內裝飾都是靜態：不用每幀重算矩陣
function buildRegion(i){const E=REG[i];if(!E)return;while(E.st<4)regionStep(E);E.grp.visible=true;if(!E.frozen){E.frozen=1;freeze(E)}}
function releaseRegion(E){if(E.i===0||!E.grp||E.st===0)return;
 CULL=CULL.filter(c=>c.reg!==E);dyn=dyn.filter(d=>d.reg!==E);signs=signs.filter(s=>s.reg!==E);
 E.tex.forEach(t=>{t.dispose();t.image=null});E.tex=[];
 E.grp.traverse(o=>{if(o.isInstancedMesh&&o.dispose)o.dispose();if(o.material&&o.material.map&&o.material.map.isCanvasTexture&&o.material.map!==baseCv?.tex){o.material.map.dispose()}
  if(o.geometry&&!o.isInstancedMesh&&!o.isPoints&&o.geometry.attributes.position&&!o.geometry.attributes.position.__shared)o.geometry.dispose()});
 root.remove(E.grp);E.grp=null;E.deco=null;E.st=0;E.frozen=0}
let idleOn=false,lastRi=0;
const ric=window.requestIdleCallback?(f=>requestIdleCallback(f,{timeout:400})):(f=>setTimeout(()=>f({timeRemaining:()=>8,didTimeout:true}),60));
function idleKick(){if(idleOn)return;idleOn=true;ric(idleWork)}
function idleWork(dl){idleOn=false;let best=null,bd=1e9;
 ACT.forEach(E=>{const d=Math.abs(E.loc-lastRi);if(E.st<4&&d<=2&&d<bd){bd=d;best=E}});
 if(!best)return;const t0=performance.now();do{regionStep(best)}while(best.st<4&&(dl.timeRemaining?dl.timeRemaining()>12:performance.now()-t0<6));
 if(best.st===4){best.grp.visible=true;if(!best.frozen){best.frozen=1;freeze(best)}}idleKick()}
function manageRegions(px){const bx=SE.biomeAt(px/K),ri=bx<0?(px/K<800?0:SE.CHL):bx%SE.CHL+1;lastRi=ri;
 // 畫面（cull 範圍）碰得到的區：一定要立刻建好；隔壁區：每幀最多做一步（分幀），其餘交給閒置時間
 const a=px-W.cullX-6,b=px+W.cullX+6;let stepped=false;
 for(let j=ri-1;j<=ri+1;j++){const E=ACT[j];if(!E||E.st>=4)continue;const xa=E.r.xa*K,xb=E.r.xb*K;
  if(xb>a&&xa<b)buildRegion(E.i);else if(!stepped){stepped=true;regionStep(E);if(E.st>=4)buildRegion(E.i)}}
 ACT.forEach(E=>{if(E.st>0&&Math.abs(E.loc-ri)>3)releaseRegion(E)});
 if(ACT.some(E=>E.st<4&&Math.abs(E.loc-ri)<=2))idleKick()}
/* R16：換章節。放掉別章的區域，把這一章的 6 區排進來；真正建造交給 manageRegions（看得到的立刻建，其餘分幀） */
let ACT=[],UG=[];
function pickAct(){ACT=[REG[0]];for(let j=0;j<SE.CHL;j++)ACT.push(REG[1+SE.chap*SE.CHL+j]);ACT.forEach((E,j)=>E.loc=j)}
W.setChapter=function(px){pickAct();REG.forEach(E=>{if(E.st>0&&!ACT.includes(E))releaseRegion(E)});UG.forEach(m=>{if(m)m.visible=false});const save=root;root=W.root;UG[SE.chap]=UG[SE.chap]||underGround(ACT.map(E=>E.r));root=save;UG[SE.chap].visible=true;lastRi=0;buildRegion(ACT[1].i);if(px!=null)manageRegions(px*K);idleKick()};
W.regionInfo=()=>REG.map(E=>E.st);
// 畫質（game 依 FPS／家長設定呼叫）：0 省電＝粒子減量、遠景裝飾／小草小石子／場景裝飾描邊不畫；1 中＝粒子略減；2 高
let QLV=2;W.setQuality=function(q){QLV=Math.max(0,Math.min(2,q|0));if(PT.amb){PT.amb.p.geometry.setDrawRange(0,[50,96,140][QLV]);PT.gs.p.geometry.setDrawRange(0,[24,40,60][QLV])}};

/* ================= R5：30 個新生態域（index 12–41）=================
   做法：TH 主題資料表（地面色/花紋、小路、道具組合、粒子、燈光霧、拱門）＋ GB 可重用的參數化道具建構器（第一次用到才建幾何）。
   每區沿用：區域延遲建立、InstancedMesh、CULL 視錐剔除、省電模式減量。 */
const GB={};
function gget(k){if(!G[k]&&GB[k]){G[k]=GB[k]();if(!G[k].boundingSphere)G[k].computeBoundingSphere()}return G[k]}
const PI=Math.PI;
const slab3=(w,d,h,r,bev=.1)=>slab(w,d,h,r,bev,3,1),panel3=(w,h,t,r=.2,bev=.06)=>slab3(w,h,t,r,bev).rotateX(PI/2).translate(0,h/2,-t/2);
// 小工具：圓盤（扁球，法線朝 a 方位）、肋紋球（南瓜）
const disc=(col,x,y,z,r,a=0,t=.12)=>part(SG(r,10,6),col,x,y,z,1,1,t,0,a,0);
function ribSphere(n=8,amt=.12,w=16,h=9){const g=SG(1,w,h),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1-amt*Math.abs(Math.sin(a*n/2));p.setXYZ(i,x*k,y,z*k)}g.computeVertexNormals();return g}
const stripeY=(g,cols,y0,y1)=>recolor(g,(x,y)=>cols[Math.max(0,Math.min(cols.length-1,Math.floor((y-y0)/(y1-y0)*cols.length)))]);
const sector=(g,cols,n)=>recolor(g,(x,y,z)=>cols[Math.floor((Math.atan2(z,x)+PI)/(PI*2)*n)%cols.length]);
const eyes=(L,x,y,z,s=1,sp=.18)=>{[-1,1].forEach(k=>L.push(part(SG(.07*s,6,4),'#2a1a10',x+k*sp*s,y,z),part(SG(.025*s,4,3),'#ffffff',x+k*sp*s+.02*s,y+.03*s,z+.05*s)));[-1,1].forEach(k=>L.push(part(SG(.06*s,6,4),'#ff9ab0',x+k*(sp+.12)*s,y-.1*s,z-.02*s,1,.6,.5)))};
function crescentShape(r=1,k=.62){const s=new THREE.Shape();s.absarc(0,0,r,PI*.5,PI*1.5,false);s.absarc(r*.38,0,r*k*1.05,PI*1.5,PI*.5,true);return s}

/* ---------- 共用道具建構器 ---------- */
GB.leafPile=()=>merge([part(SG(.7,9,5),'#ef7a2a',0,.15,0,1.3,.4,1),part(SG(.55,9,5),'#e0452e',.6,.12,.25,1,.4,1),part(SG(.5,8,5),'#f2b52a',-.55,.1,-.2,1,.4,1),...[0,1,2,3,4].map(i=>part(SG(.16,5,3),['#ef7a2a','#ffd04a','#e0452e'][i%3],Math.cos(i*1.3)*1.1,.04,Math.sin(i*1.7)*.8,1,.2,.6,0,i,0))]);
GB.petalPile=()=>merge([part(SG(.7,9,5),'#ffc0d6',0,.1,0,1.3,.3,1),part(SG(.45,8,5),'#ffe0ec',.55,.08,.2,1,.3,1),...[0,1,2,3,4,5].map(i=>part(SG(.13,5,3),'#ff9fc0',Math.cos(i*1.1)*1.1,.03,Math.sin(i*1.9)*.8,1,.25,.6,0,i,0))]);
GB.lantern=()=>{const L=[part(CY(.08,.11,2.8,6),'#6e4522',0,1.4,0),part(new THREE.BoxGeometry(.9,.1,.1),'#6e4522',.38,2.75,0),part(CY(.02,.02,.25,3),'#3a2a1e',.72,2.6,0),
 part(SG(.42,10,7),'#ff4a4a',.72,2.05,0,1,.9,1),part(CY(.22,.24,.12,8),'#ffc23f',.72,2.43,0),part(CY(.24,.22,.12,8),'#ffc23f',.72,1.68,0),part(CY(.03,.05,.3,4),'#ffc23f',.72,1.47,0),
 ...[0,1,2].map(i=>part(new THREE.TorusGeometry(.4-.05*Math.abs(i-1),.015,3,14),'#c8302a',.72,1.85+i*.2,0,1,1,1,PI/2,0,0)),part(CY(.25,.3,.15,8),'#5a3a22',0,.07,0)];return merge(L)};
GB.stoneLantern=()=>merge([part(CY(.55,.65,.25,8),'#a8aab0',0,.12,0),part(CY(.18,.24,1.1,8),'#b8bac0',0,.8,0),part(new THREE.BoxGeometry(.8,.18,.8),'#a8aab0',0,1.42,0),part(new THREE.BoxGeometry(.6,.5,.6),'#c8cad0',0,1.76,0),
 ...[0,1].map(i=>part(new THREE.BoxGeometry(.4,.3,.62),'#ffe27a',0,1.78,0,1,1,1,0,i*PI/2,0)),part(CO(.72,.5,4),'#8a8c94',0,2.25,0,1,1,1,0,PI/4,0),part(SG(.13,6,4),'#a8aab0',0,2.56,0)]);
GB.pagoda=()=>{const L=[part(slab3(4.2,4.2,.5,.4,.1),'#c9b8a0',0,0,0)];let y=.5;[[3,1.7,'#ff5a4a'],[2.3,1.4,'#ff6a4a'],[1.6,1.2,'#ff7a4a']].forEach(([w,h,c])=>{L.push(part(new THREE.BoxGeometry(w,h,w),c,0,y+h/2,0),part(new THREE.BoxGeometry(w*.4,h*.6,.05),'#ffe0a0',0,y+h*.5,w/2+.02));
  ['#2f8f7a'].forEach(rc=>L.push(part(CO(w*.92,.9,4),rc,0,y+h+.42,0,1,1,1,0,PI/4,0),part(new THREE.TorusGeometry(w*.66,.06,3,4),'#ffc23f',0,y+h+.02,0,1,1,1,PI/2,0,PI/4)));
  [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>L.push(part(SG(.13,6,4),'#ffc23f',a*w*.62,y+h+.1,b*w*.62)));y+=h+.75});
 L.push(part(CY(.06,.1,1.2,6),'#ffc23f',0,y+.5,0),...[0,1,2].map(i=>part(SG(.14-.03*i,6,4),'#ffd84a',0,y+.25+i*.32,0)));return merge(L)};
GB.torii=()=>{const L=[];[-2.1,2.1].forEach(x=>L.push(part(CY(.26,.32,4.3,10),'#ff4a3a',x,2.15,0),part(CY(.38,.38,.4,10),'#3a2a2a',x,.2,0)));
 L.push(part(new THREE.BoxGeometry(6.2,.36,.55),'#3a2a2a',0,4.5,0),part(new THREE.BoxGeometry(5.6,.3,.5),'#ff4a3a',0,4.2,0),part(new THREE.BoxGeometry(.9,.42,.62),'#3a2a2a',3.35,4.62,0,1,1,1,0,0,.25),part(new THREE.BoxGeometry(.9,.42,.62),'#3a2a2a',-3.35,4.62,0,1,1,1,0,0,-.25),
  part(new THREE.BoxGeometry(5.2,.26,.36),'#ff4a3a',0,3.4,0),part(new THREE.BoxGeometry(.28,.85,.3),'#ff4a3a',0,3.8,0),part(new THREE.BoxGeometry(.7,.6,.12),'#ffd23f',0,3.82,.18));return merge(L)};
const TREEK=(c1,c2,tr,fr)=>[()=>TREE(c1,c2,fr?1:0,0,tr,fr),()=>TREE(c1,c2,0,1,tr)];
[['treeSk','#ffb8d0','#ffe2ee','#8a5a4a','#ffffff'],['treeSk2','#ffd0e2','#fff2f8','#8a5a4a','#ff8ab0'],['treeMp','#ef7a2a','#ffb84a','#7a4a2a','#ffd23f'],['treeMp2','#e0452e','#ff8a5a','#7a4a2a'],['treeMp3','#f2b52a','#ffe07a','#7a4a2a','#e0452e'],
 ['treeMu','#5fbf6a','#9fe08a','#8a5a2b','#ff5a5a'],['treeJg','#2f9a48','#5fc85a','#7a5232','#ffd23f'],['treeJl','#7ae0e0','#d0fff8','#ffb0d0','#ff7ab0'],['treeJl2','#ffa8d8','#ffe0f2','#9fe3e0','#7ad0ff'],['treeHv','#fff4d6','#ffffff','#e8c87a','#ffd23f'],['treeDn','#4f9a3a','#8fcf5a','#7a5232']].forEach(([k,a,b,t,f])=>{const [h,l]=TREEK(a,b,t,f);GB[k]=h;GB[k+'_lo']=l});
GB.mushHouse=()=>{const L=[part(CY(1.45,1.8,3.2,14),'#fff1d8',0,1.6,0),part(HS(3,16,7),'#ff5a5a',0,3.05,0,1,.72,1),part(CY(2.85,2.85,.22,16),'#ffe0c0',0,3.04,0)];
 [[0,.5],[1.2,.75],[2.3,.4],[3.3,.85],[4.4,.5],[5.4,.7],[.6,1.2],[2.9,1.25],[4.9,1.2]].forEach(([a,e])=>L.push(part(SG(.42,8,5),'#ffffff',Math.cos(a)*Math.cos(e)*2.95,3.05+Math.sin(e)*2.1,Math.sin(a)*Math.cos(e)*2.95,1,.5,1,e*Math.sin(a),0,-e*Math.cos(a))));
 L.push(part(panel3(.95,1.45,.14,.45),'#8a5a2b',0,0,1.78),part(SG(.08,6,4),'#ffd23f',.28,.75,1.82),disc('#ffe36a',-.95,2.2,1.42,.34,-.6),disc('#ffe36a',.95,2.25,1.42,.3,.6),part(new THREE.TorusGeometry(.34,.06,4,12),'#8a5a2b',-.95,2.2,1.44,1,1,1,0,-.6,0),
  part(slab3(1.6,.6,.12,.2,.04),'#d9c7a0',0,0,2.35),part(CY(.18,.25,.8,8),'#fff1d8',1.6,3.9,-.6),part(HS(.5,10,4),'#ffb03a',1.6,4.25,-.6,1,.7,1));
 [[-1.9,1.9],[1.9,1.8],[-2.4,.6]].forEach(([x,z],i)=>L.push(keep(G.flowersLo,x,0,z,1,1,1,0,i,0)));return merge(L)};
const bigMush=(cap,dot,under)=>()=>{const L=[part(CY(.38,.55,2.3,9),'#fff1d8',0,1.15,0),part(HS(1.55,12,5),cap,0,2.2,0,1,.75,1),part(CY(1.45,1.45,.12,12),under||'#ffe8d0',0,2.2,0)];
 [[0,.4],[1.6,.7],[3.1,.45],[4.6,.75],[2.3,1.2]].forEach(([a,e])=>L.push(part(SG(.24,6,4),dot,Math.cos(a)*Math.cos(e)*1.52,2.2+Math.sin(e)*1.12,Math.sin(a)*Math.cos(e)*1.52,1,.5,1)));return merge(L)};
GB.mushR=bigMush('#ff5a5a','#ffffff');GB.mushB=bigMush('#5aa8ff','#ffffff','#e0f0ff');GB.mushY=bigMush('#ffc23f','#fff4d0');GB.mushP=bigMush('#c08aff','#ffe8ff','#f4e8ff');
GB.bambooCl=()=>{const L=[],R=rng(31);for(let k=0;k<5;k++){const a=k*1.26+R(),d=k?.5+R()*.35:0,x=Math.cos(a)*d,z=Math.sin(a)*d,h=4+R()*2.4,seg=4,c=k%2?'#86d45e':'#62b84a';
  for(let s=0;s<seg;s++){L.push(part(new THREE.CylinderGeometry(.13,.14,h/seg-.05,5,1,true),c,x,(s+.5)*h/seg,z),part(CY(.17,.17,.08,5),'#4f9a3a',x,(s+1)*h/seg,z))}
  for(let j=0;j<3;j++){const b=j*2.1+a;L.push(part(SG(.55,6,3),'#7fdc6a',x+Math.cos(b)*.5,h-.15-j*.4,z+Math.sin(b)*.5,1.3,.1,.4,0,-b,(j%2?.35:-.35)))}}return merge(L)};
GB.bambooSh=()=>{const L=[];for(let k=0;k<3;k++){const x=(k-1)*.35,h=.6+k%2*.4;L.push(part(CO(.18,h,6),k%2?'#c9a36a':'#a8823a',x,h/2,k*.1),part(SG(.12,5,3),'#7fdc6a',x,h,k*.1,1,.5,1))}return merge(L)};
GB.panda=()=>{const L=[part(SG(.7,10,7),'#ffffff',0,.7,0,1,.9,.9),part(SG(.5,10,7),'#ffffff',0,1.55,.1),...[-1,1].map(k=>part(SG(.18,6,4),'#333344',k*.38,1.95,.05)),...[-1,1].map(k=>part(SG(.12,6,4),'#333344',k*.17,1.6,.5,1,1.3,.6)),
 ...[-1,1].map(k=>part(SG(.05,4,3),'#ffffff',k*.16,1.64,.58)),part(SG(.06,5,3),'#333344',0,1.45,.6),...[-1,1].map(k=>part(SG(.26,7,5),'#333344',k*.55,.85,.35)),...[-1,1].map(k=>part(SG(.28,7,5),'#333344',k*.38,.2,.4,1,.7,1.2)),
 part(CY(.04,.05,1.2,4),'#7fcf5a',.45,1.1,.6,1,1,1,.3,0,-.4),part(SG(.15,5,3),'#7fdc6a',.75,1.6,.75,1,.3,.6)];return merge(L)};
GB.archBridge=()=>{const L=[];for(let i=0;i<9;i++){const a=PI*(.15+i*.7/8),x=Math.cos(a)*-3,y=Math.sin(a)*1.6-.6;L.push(part(new THREE.BoxGeometry(.75,.14,1.8),'#c8302a',x,y,0,1,1,1,0,0,-(a-PI/2)*.55))}
 [-1,1].forEach(s=>{for(let i=0;i<5;i++){const a=PI*(.2+i*.6/4),x=Math.cos(a)*-3,y=Math.sin(a)*1.6-.6;L.push(part(CY(.06,.06,.7,5),'#ff5a3a',x,y+.4,s*.85),part(SG(.09,5,3),'#ffc23f',x,y+.78,s*.85))}});return merge(L)};
GB.acornHouse=()=>{const L=[part(SG(2,14,9),'#d99a5a',0,2,0,1,1.1,1),part(HS(2.15,14,5),'#7a4a2a',0,2.5,0,1,.8,1),part(CY(.16,.22,.9,6),'#5a3a1a',0,4.4,0,1,1,1,0,0,.3)];
 for(let i=0;i<14;i++){const a=i*2.4,e=.25+(i%4)*.3;L.push(part(SG(.22,5,3),'#8a5a32',Math.cos(a)*Math.cos(e)*2.1,2.5+Math.sin(e)*1.65,Math.sin(a)*Math.cos(e)*2.1))}
 L.push(part(panel3(.95,1.4,.14,.45),'#6e4522',0,.25,1.9),disc('#ffe36a',-.95,2.1,1.85,.32,-.45),part(SG(.4,8,5),'#62b84a',1.4,4.2,.3,1.2,.25,.7,0,.4,.5),part(slab3(1.6,.6,.12,.2,.04),'#d9c7a0',0,0,2.4));return merge(L)};
GB.haybale=()=>merge([part(CY(.8,.8,1.5,12),'#e8c45a',0,.8,0,1,1,1,0,0,PI/2),part(CY(.62,.62,1.52,10),'#f4d880',0,.8,0,1,1,1,0,0,PI/2),...[-.4,.4].map(x=>part(CY(.82,.82,.08,12),'#a8823a',x,.8,0,1,1,1,0,0,PI/2))]);
GB.palm=()=>{const L=[];let x=0,y=0;for(let i=0;i<6;i++){const t=.04+i*.07;L.push(limb(CY(.2-.015*i,.24-.015*i,.85,7),i%2?'#b8824a':'#9a6a3a',x,y,0,.85,0,t));x+=Math.sin(t)*.85;y+=Math.cos(t)*.85}
 for(let j=0;j<7;j++){const b=j/7*PI*2+.3,d=.35+(j%2)*.25;L.push(part(SG(1,8,4),j%2?'#4fc05a':'#3aa84a',x+Math.cos(b)*1.25*Math.cos(d),y+.1-Math.sin(d)*1.25,Math.sin(b)*1.25*Math.cos(d),1.45,.07,.36,0,-b,-d))}
 [[.25,-.25,.1],[-.15,-.3,.2],[.05,-.3,-.25]].forEach(([a,b,c])=>L.push(part(SG(.2,6,4),'#7a5232',x+a,y+b,c)));return merge(L)};
GB.fern=()=>{const L=[];for(let j=0;j<8;j++){const b=j/8*PI*2,u=.5+(j%2)*.3;L.push(part(SG(1,8,3),j%2?'#5fc85a':'#3fae4a',Math.cos(b)*.9*Math.cos(u),.15+Math.sin(u)*.9,Math.sin(b)*.9*Math.cos(u),1.1,.06,.34,0,-b,u))}L.push(part(SG(.3,6,4),'#2f9a48',0,.15,0,1,.5,1));return merge(L)};
GB.hibis=()=>{const L=[part(CY(.04,.05,.9,4),'#3f9a3f',0,.45,0)];[0,1,2,3,4].forEach(i=>{const a=i/5*PI*2;L.push(part(SG(.24,7,4),'#ff5a7a',Math.cos(a)*.22,.95,Math.sin(a)*.22,1,.35,.7,0,-a,.4))});L.push(part(SG(.1,5,3),'#ffe24a',0,1.02,0),part(SG(.3,6,3),'#4fae3c',.25,.25,.1,1.3,.2,.6),part(SG(.3,6,3),'#4fae3c',-.25,.5,-.1,1.3,.2,.6,0,2,0));return merge(L)};
GB.totem=()=>{const L=[],cols=['#3fb8b0','#ff8a3d','#62d26f','#ffd23f'];[0,1,2].forEach(i=>{const y=i*1.15,c=cols[i];L.push(part(slab3(1.2,1,1.1,.3,.08),c,0,y,0));eyes(L,0,y+.72,.52,1.6,.17);L.push(part(new THREE.BoxGeometry(.5,.1,.06),'#4a2a12',0,y+.32,.52))});
 L.push(part(CO(.25,.5,4),'#ffd23f',0,1.15+.45,.75,1,1,1,PI/2,0,0),...[-1,1].map(k=>part(slab3(1.1,.5,.14,.15,.04),cols[3],k*1.05,3.1,0,1,1,1,0,0,k*.35)),part(HS(.62,10,4),'#ff5a6e',0,3.45,0),part(SG(.18,6,4),'#ffd23f',0,4.05,0));return merge(L)};
const roundHut=(wall,roof,trim)=>()=>merge([part(CY(1.5,1.65,1.8,12),wall,0,.9,0),part(CO(2.25,1.9,12),roof,0,2.7,0),part(new THREE.TorusGeometry(2,.12,4,14),trim,0,1.82,0,1,1,1,PI/2,0,0),part(CY(.06,.1,.6,5),'#7a5232',0,3.85,0),
 part(panel3(.8,1.25,.14,.38),'#6e4522',0,0,1.6),disc('#ffe36a',-.95,1.15,1.25,.26,-.65),disc('#ffe36a',.95,1.15,1.25,.26,.65)]);
GB.hutJ=roundHut('#c9a36a','#e8c45a','#a8823a');GB.hutS=roundHut('#e0a36a','#f2d08a','#b8824a');
GB.stiltHut=()=>{const L=[];[[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>L.push(part(CY(.13,.15,1.6,6),'#6e4522',a*1.1,.8,b*.9)));L.push(part(slab3(2.8,2.4,.2,.2,.05),'#a8723c',0,1.5,0),part(slab3(2.2,1.8,1.4,.3,.08),'#8fbf5a',0,1.7,0),part(CO(2,1.4,4),'#c9a36a',0,3.8,0,1,1,1,0,PI/4,0),
 part(panel3(.6,.95,.12,.3),'#5a3a22',0,1.7,.92),disc('#ffe36a',.7,2.5,.92,.2),part(new THREE.BoxGeometry(.5,.08,1.4),'#a8723c',0,.9,1.8,1,1,1,-.6,0,0));return merge(L)};
GB.willow=()=>{const L=[part(CY(.32,.55,2.6,7),'#5a4a32',0,1.3,0),part(SG(1.5,9,6),'#4f7f3a',0,3.2,0,1,.7,1),part(SG(1.1,9,6),'#5f9a4a',.9,3,.4,1,.7,1),part(SG(1.1,9,6),'#5a8f42',-.9,3.05,-.3,1,.7,1)];
 for(let i=0;i<9;i++){const a=i/9*PI*2;L.push(part(SG(.32,6,4),i%2?'#6fa85a':'#5a944a',Math.cos(a)*1.6,2.2,Math.sin(a)*1.4,1,2.2,.8,0,-a,0))}return merge(L)};
GB.logM=()=>merge([part(CY(.45,.5,2.6,9),'#8a6a42',0,.45,0,1,1,1,0,.3,PI/2),part(SG(.47,8,5),'#d9b880',1.24,.45,-.4,.15,1,1,0,.3,0),part(SG(.5,7,4),'#6fae4a',-.3,.85,.1,1.4,.35,.8),part(CY(.08,.1,.3,5),'#fff1d8',.4,.95,-.1),part(HS(.2,7,3),'#ff7a5a',.4,1.1,-.1)]);
GB.spire=()=>{const L=[];let y=0,r=1.35;['#c9643c','#e08a4a','#d9703c','#f2a865','#c9643c'].forEach((c,i)=>{const hh=1.05;L.push(part(lumpy(i*2+1,9,5,.07),c,0,y+hh*.5,0,r,hh*.62,r));y+=hh;r*=.86});L.push(part(lumpy(9,9,5,.1),'#e8a865',0,y+.2,0,r*1.6,.4,r*1.6));return merge(L)};
GB.tipi=()=>{const g=CO(1.6,3.4,10,4);g.translate(0,1.7,0);const L=[part(g,'#fff1dc')];stripeY(L[0],['#fff1dc','#ff7a5a','#fff1dc','#45a8ff','#fff1dc','#fff1dc','#ffd23f','#fff1dc'],0,3.4);
 [0,1,2,3].forEach(i=>{const a=i/4*PI*2+.4;L.push(limb(CY(.04,.04,1.2,4),'#7a4a2a',Math.cos(a)*.18,3.1,Math.sin(a)*.18,1.2,a,.35))});L.push(part(SG(.55,8,5),'#4a2a12',0,.5,1.15,1,1.1,.3,-.4,0,0));return merge(L)};
GB.acacia=()=>{const L=[part(CY(.2,.3,2.3,6),'#8a5a32',0,1.15,0),limb(CY(.12,.16,1.4,5),'#8a5a32',0,2.1,0,1.4,0,.7),limb(CY(.12,.16,1.4,5),'#8a5a32',0,2.1,0,1.4,PI,.65)];
 [[0,3,0,1.7],[1.3,3,.2,1.2],[-1.3,3.05,-.2,1.25],[.2,3.3,-.6,1]].forEach(([x,y,z,r])=>L.push(part(SG(r,10,5),'#7fa83a',x,y,z,1,.32,1)));return merge(L)};
GB.baobab=()=>{const L=[part(CY(1.1,1.5,3.8,10),'#b8946a',0,1.9,0),part(CY(1.12,1.12,.1,10),'#a88458',0,3.8,0)];for(let i=0;i<5;i++){const a=i/5*PI*2;L.push(limb(CY(.16,.25,1.3,5),'#a88458',Math.cos(a)*.6,3.7,Math.sin(a)*.6,1.3,a,.8));L.push(part(SG(.65,8,5),'#8fbf4a',Math.cos(a)*1.5,4.6,-Math.sin(a)*1.5,1,.5,1))}
 L.push(part(panel3(.8,1.2,.14,.38),'#6e4522',0,.1,1.4),disc('#ffe36a',.7,2.3,1.25,.25,.4));return merge(L)};
GB.termite=()=>merge([part(lumpy(3,8,6,.14),'#c07a42',0,1.2,0,.75,1.5,.75),part(lumpy(5,8,5,.14),'#b06a38',.6,.6,.2,.45,.75,.45),part(CO(.3,.8,7),'#c07a42',0,2.75,0)]);
GB.umbrella=()=>{const c=CO(1.7,.7,12,1);const L=[part(CY(.05,.05,2.6,5),'#ffffff',0,1.3,0),sector(part(c,'#ffffff',0,2.65,0),['#ff5a6e','#ffffff','#45a8ff','#ffffff'],12),part(SG(.1,6,4),'#ffd23f',0,3.05,0),part(slab3(1.6,.9,.12,.3,.04),'#45c8ff',1.1,0,.6,1,1,1,0,.4,0)];
 const g=merge(L);g.rotateZ(.08);return g};
GB.beachBall=()=>merge([sector(part(SG(.45,12,8),'#ffffff',0,.45,0),['#ff5a6e','#ffd23f','#45a8ff','#ffffff','#62d26f','#ffffff'],6),part(SG(.1,6,3),'#ffffff',0,.9,0,1,.3,1)]);
GB.sandcastle=()=>{const S='#f2d08a',D='#e0b86a',L=[part(slab3(4,3,.3,.4,.08),D,0,0,0)];[[-1.5,-1],[1.5,-1],[-1.5,1],[1.5,1]].forEach(([x,z])=>{L.push(part(CY(.5,.58,1.7,10),S,x,1.15,z));for(let i=0;i<5;i++){const a=i/5*PI*2;L.push(part(new THREE.BoxGeometry(.2,.22,.2),S,x+Math.cos(a)*.42,2.1,z+Math.sin(a)*.42))}});
 [[0,-1,3,.3],[0,1,3,.3],[-1.5,0,.3,2],[1.5,0,.3,2]].forEach(([x,z,w,d])=>L.push(part(new THREE.BoxGeometry(w,1,d),S,x,.8,z)));L.push(part(CY(.85,1,2.6,12),S,0,1.6,0),part(CO(.9,1.1,12),'#ffb88a',0,3.45,0),part(CY(.03,.03,.9,4),'#ffffff',0,4.3,0),part(new THREE.BoxGeometry(.5,.3,.03),'#ff5a6e',.26,4.58,0),
  part(SG(.38,8,5),'#a8823a',0,.75,1.02,1,1.3,.3),...[0,1,2].map(i=>part(SG(.12,6,4),['#ffd0c0','#ffffff','#ff9ac4'][i],-1+i,.55,1.42,1,.6,1)));return merge(L)};
GB.surf=()=>merge([recolor(part(SG(1,10,6),'#ffffff',0,1.2,0,.34,1.3,.07),(x)=>Math.abs(x)<.08?'#ff5a6e':'#7ad0ff'),part(lumpy(2,6,4),'#e8c87a',0,.08,0,.5,.18,.4)]).rotateZ(.15);
GB.iceberg=()=>merge([part(lumpy(1.3,9,6,.12),'#cfeeff',0,.8,0,1.4,1.1,1.1),part(lumpy(2.7,8,6,.12),'#e8f8ff',.9,1.6,.2,.8,1,.7),part(lumpy(4.1,8,6,.1),'#ffffff',-.5,1.9,-.1,.7,.6,.7),part(lumpy(6,8,5,.1),'#a8dcff',1.2,.4,.6,.6,.45,.5)]);
GB.igloo=()=>{const L=[part(HS(1.9,16,7),'#ffffff',0,0,0),...[.55,1.05,1.45].map(y=>part(new THREE.TorusGeometry(Math.sqrt(3.61-y*y)+.02,.04,3,24),'#cfe6ff',0,y,0,1,1,1,PI/2,0,0)),part(CY(.75,.8,1.3,12,1,false),'#ffffff',0,.62,1.9,1,1,1,PI/2,0,0)];
 L.push(part(SG(.55,10,6),'#4a6a9a',0,.55,2.5,1,1.05,.15),part(SG(.24,6,4),'#ffffff',-.9,1.6,1.3),part(SG(.2,6,4),'#bfe6ff',.8,1.5,1.4));return merge(L)};
GB.penguin=()=>{const L=[part(SG(.5,10,7),'#3a5a8a',0,.6,0,1,1.25,.95),part(SG(.38,10,6),'#ffffff',0,.55,.2,1,1.2,.8),part(SG(.36,9,6),'#3a5a8a',0,1.25,0),part(SG(.27,8,5),'#ffffff',0,1.22,.13,1,.9,.9)];eyes(L,0,1.3,.38,1.1,.12);
 L.push(part(CO(.09,.2,6),'#ffa83a',0,1.18,.48,1,1,1,PI/2,0,0),...[-1,1].map(k=>part(SG(.14,6,4),'#ffa83a',k*.2,.06,.22,1,.4,1.3)),...[-1,1].map(k=>part(SG(.22,6,4),'#3a5a8a',k*.48,.65,0,.35,1,.6,0,0,k*.3)),part(new THREE.TorusGeometry(.3,.08,4,12),'#ff5a5a',0,1.0,0,1,1,1,PI/2,0,0));return merge(L)};
GB.aurora=()=>{// R5 美術修正：極光彩帶加大、加亮（下緣亮白、往上漸層成紫粉），兩層交錯更有份量
 const mk=(w,h,ph,zs)=>{const g=new THREE.PlaneGeometry(w,h,28,6),p=g.attributes.position,n=p.count,co=new Float32Array(n*3),c0=C('#3dffb0'),c2=C('#5ad8ff'),c1=C('#c070ff'),c3=C('#ff8ae0'),wh=C('#eafff6');
  for(let i=0;i<n;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,Math.sin(x*.55+ph)*1.1*zs);p.setY(i,y+h/2+Math.sin(x*.4+ph)*.5);const u=(y+h/2)/h;
   const base=(Math.sin(x*.35+ph)>0?c0:c2).clone();const c=u<.1?wh.clone().lerp(base,u/.1):u<.86?base:base.lerp(Math.sin(x*.9)>0?c1:c3,(u-.86)/.14);co[i*3]=c.r;co[i*3+1]=c.g;co[i*3+2]=c.b}
  g.setAttribute('color',new THREE.BufferAttribute(co,3));return g};
 const g=mk(15,5.8,0,1);g.rotateX(-.85);g.computeVertexNormals();g.computeBoundingSphere();return g};// 往後仰：俯視鏡頭才看得到整片彩帶
GB.stormCloud=()=>merge([part(SG(1.2,10,7),'#8a98b8',0,.75,0,1,.75,1),part(SG(.9,9,6),'#7a88a8',-1.05,.5,.2,1,.7,1),part(SG(.95,9,6),'#9aa8c4',1.05,.55,-.1,1,.7,1),part(SG(.7,8,6),'#a8b4cc',.3,1.4,.25),part(SG(.6,8,5),'#8a98b8',-.5,1.2,.45)]);
const boltShape=()=>{const s=new THREE.Shape();[[0,0],[.5,0],[.15,-.7],[.55,-.7],[-.2,-1.9],[.05,-.95],[-.35,-.95]].forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s};
GB.stormBolt=()=>merge([part(ext(boltShape(),.14,.04,1),'#ffe14a',-.15,.1,.3,1.1,1.1,1)]);
GB.rod=()=>merge([part(CY(.5,.6,.3,8),'#5a6578',0,.15,0),part(CY(.09,.13,4,6),'#9aa6b8',0,2.2,0),...[1.6,2.8].map(y=>part(new THREE.TorusGeometry(.28,.05,4,10),'#ffd23f',0,y,0,1,1,1,PI/2,0,0)),part(SG(.32,10,7),'#fff38a',0,4.35,0),part(CO(.05,.5,4),'#c9d2de',0,4.85,0)]);
GB.stormTower=()=>{const L=[part(CY(1.5,1.8,6,10),'#8a96b0',0,3,0),part(CY(1.75,1.75,.5,10),'#6a7690',0,6.1,0)];for(let i=0;i<8;i++){const a=i/8*PI*2;L.push(part(new THREE.BoxGeometry(.45,.5,.45),'#6a7690',Math.cos(a)*1.55,6.55,Math.sin(a)*1.55,1,1,1,0,-a,0))}
 L.push(part(CY(.25,.4,.9,8),'#5a6578',0,6.8,0),part(SG(.75,12,8),'#fff38a',0,7.7,0),part(panel3(1.1,1.7,.14,.5),'#4a3a2a',0,0,1.7),disc('#ffe36a',-.8,3.6,1.5,.28,-.5),disc('#ffe36a',.6,4.6,1.55,.28,.4));return merge(L)};
GB.moonDome=()=>{const L=[part(CY(2.1,2.2,.45,16),'#e8ecf4',0,.22,0),part(HS(1.9,16,6),'#a8dcff',0,.42,0),...[0,1,2].map(i=>part(new THREE.TorusGeometry(1.92,.07,4,20,PI),'#ffffff',0,.42,0,1,1,1,0,i*PI/3,0)),part(CY(.7,.75,1.4,10),'#e8ecf4',0,.7,2.2,1,1,1,PI/2,0,0),part(SG(.55,8,5),'#ff8a5a',0,.72,2.9,1,1,.15),
 part(CY(.05,.05,1.4,4),'#c9d2de',1.1,2.6,-.4),part(SG(.32,8,4),'#ffffff',1.1,3.35,-.4,1,.35,1,.6,0,0),part(SG(.1,6,4),'#ff4f5a',1.1,3.5,-.4)];return merge(L)};
GB.rover=()=>{const L=[part(slab3(1.8,1.2,.7,.3,.08),'#f4f6ff',0,.55,0),part(slab3(1.9,1.3,.12,.3,.04),'#ffc23f',0,1.25,0)];[-.65,0,.65].forEach(x=>[-.7,.7].forEach(z=>L.push(part(CY(.28,.28,.2,10),'#5a6578',x,.3,z,1,1,1,PI/2,0,0))));
 L.push(part(CY(.06,.06,.6,5),'#c9d2de',.5,1.6,0),part(slab3(.6,.35,.35,.12,.04),'#f4f6ff',.5,1.85,0),...[-1,1].map(k=>part(SG(.09,6,4),'#45a8ff',.5+k*.13,2.02,.18)),part(CY(.05,.05,.7,4),'#c9d2de',-.55,1.6,-.2),part(SG(.36,8,4),'#ffffff',-.55,2.05,-.2,1,.3,1,.5,0,0),part(slab3(.9,.6,.04,.08,.02),'#45a8ff',-.2,1.32,0));return merge(L)};
GB.flagM=()=>merge([part(CY(.06,.06,2.4,5),'#e8ecf4',0,1.2,0),part(new THREE.BoxGeometry(1.1,.7,.04),'#ff7ab0',.56,2.05,0),part(ext(starShape(5,.2,.09),.05,.01,1),'#ffffff',.56,2.05,.04),part(CY(.25,.3,.15,8),'#9aa6b8',0,.07,0)]);
GB.marsBase=()=>{const D=gget('moonDome'),L=[];[[0,0,1],[-3.6,.6,.7],[3.4,.4,.75]].forEach(([x,z,s])=>{const g=D.clone();g.scale(s,s,s);g.translate(x,0,z);L.push(g)});
 [[-1.8,.3],[1.7,.2]].forEach(([x,z])=>L.push(part(CY(.35,.35,1.6,8),'#e8ecf4',x,.45,z,1,1,1,0,0,PI/2)));return merge(L)};
GB.ringArc=()=>{const L=[];[['#ffe8c0',4.2],['#ffb89a',3.6],['#c8a8ff',3.0]].forEach(([c,r])=>L.push(part(new THREE.TorusGeometry(r,.28,5,30,PI),c,0,-.3,0,1,1,.35,0,0,0)));L.push(part(SG(.55,10,7),'#fff4c2',0,2.2,0));return merge(L)};
GB.orbLamp=()=>merge([part(CY(.4,.55,.4,8),'#5a4a8f',0,.2,0),part(CY(.14,.18,1.5,6),'#7a6ab0',0,1.1,0),part(new THREE.TorusGeometry(.42,.06,4,14),'#ffd23f',0,2.05,0,1,1,1,PI/2-.4,0,.3),part(SG(.3,10,7),'#e8d8ff',0,2.05,0)]);
GB.glowOrb=()=>merge([part(SG(.55,12,8),'#ffffff',0,0,0),part(new THREE.TorusGeometry(.85,.05,4,20),'#ffffff',0,0,0,1,1,1,PI/2-.5,0,.3)]);
GB.portal=()=>{const L=[part(slab3(4.6,2,.4,.6,.1),'#4a3a7a',0,0,0),part(new THREE.TorusGeometry(2.1,.38,8,24),'#a07aff',0,2.6,0),part(new THREE.TorusGeometry(2.1,.16,4,24),'#ffd23f',0,2.6,.3)];for(let i=0;i<8;i++){const a=i/8*PI*2;L.push(part(SG(.2,6,4),'#ffd23f',Math.cos(a)*2.1,2.6+Math.sin(a)*2.1,.42))}return merge(L)};
GB.portalGlow=()=>{const g=new THREE.CircleGeometry(1.75,24);const p=g.attributes.position,n=p.count,co=new Float32Array(n*3);for(let i=0;i<n;i++){const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y)/1.75,a=Math.atan2(y,x)+r*4,c=C('#2a1050').lerp(C(Math.sin(a*2)>0?'#ff7ad0':'#7a8aff'),r*.9);co[i*3]=c.r;co[i*3+1]=c.g;co[i*3+2]=c.b}
 g.deleteAttribute('uv');g.setAttribute('color',new THREE.BufferAttribute(co,3));g.translate(0,2.6,.02);return g};
GB.cycad=()=>{const L=[part(CY(.32,.42,1.2,8),'#9a7a4a',0,.6,0)];for(let i=0;i<3;i++)L.push(part(new THREE.TorusGeometry(.38-.03*i,.06,3,8),'#7a5a32',0,.25+i*.35,0,1,1,1,PI/2,0,0));for(let j=0;j<7;j++){const b=j/7*PI*2,u=.3+(j%2)*.25;L.push(part(SG(1,8,3),j%2?'#6fbf4a':'#4fa83a',Math.cos(b)*1*Math.cos(u),1.3+Math.sin(u)*.9,Math.sin(b)*1*Math.cos(u),1.15,.07,.3,0,-b,u))}return merge(L)};
GB.bone=()=>merge([part(CY(.18,.18,1.8,8),'#fff6e4',0,.25,0,1,1,1,0,0,PI/2),...[[-1,-.2],[-1,.2],[1,-.2],[1,.2]].map(([x,z])=>part(SG(.28,8,6),'#fff6e4',x*.95,.25,z))]);
GB.dinoTop=()=>{const G1='#5fbf4a',G2='#7fd66a',L=[part(SG(1.6,12,8),G1,0,1.7,0,1.35,.85,.85),...[[-1.2,-.5],[-1.2,.5],[1.1,-.5],[1.1,.5]].map(([x,z])=>part(CY(.32,.38,1.1,8),G1,x,.55,z))];
 let x=1.6,y=2.2;for(let i=0;i<5;i++){L.push(part(SG(.42-.03*i,8,6),i%2?G2:G1,x,y,0));x+=.28;y+=.55}L.push(part(SG(.55,10,7),G2,x+.2,y,0,1.3,.85,.9));eyes(L,x+.5,y+.1,.42,1.4,.14);
 for(let i=0;i<5;i++)L.push(part(SG(.4-.06*i,8,5),i%2?G2:G1,-1.9-i*.42,1.6-i*.2,0));L.push(part(slab3(4.6,2.4,.35,.5,.1),'#a8723c',0,0,0));
 [-.6,0,.6].forEach(x=>L.push(part(SG(.15,6,4),'#ff7aa0',x,2.6,.95)));return merge(L)};
GB.pillar=()=>merge([part(slab3(1.3,1.3,.35,.15,.05),'#e8dcc0',0,0,0),part(CY(.42,.48,3.4,12),'#f4ead2',0,2.05,0),part(CY(.55,.42,.3,12),'#e8dcc0',0,3.9,0),part(new THREE.BoxGeometry(1.3,.3,1.3),'#e8dcc0',0,4.2,0),...[0,1,2,3,4,5].map(i=>{const a=i/6*PI*2;return part(new THREE.BoxGeometry(.06,3.3,.06),'#d8ccb0',Math.cos(a)*.47,2.05,Math.sin(a)*.47)})]);
GB.pillarB=()=>merge([part(slab3(1.3,1.3,.35,.15,.05),'#e0d4b8',0,0,0),part(CY(.44,.48,1.6,12),'#f0e6cc',0,1.15,0),part(CY(.44,.44,1.4,12),'#f0e6cc',1.3,.45,.3,1,1,1,0,.5,PI/2),part(lumpy(2,6,4),'#d8ccb0',-.6,.15,.6,.3,.2,.3),part(SG(.3,6,3),'#7fbf5a',.2,1.95,0,1,.3,1)]);
GB.lionSt=()=>{const L=[part(slab3(1.8,1.4,.8,.2,.06),'#d8c39a',0,0,0),part(SG(.75,10,7),'#e8b84a',0,1.4,-.1,1,.95,1.1)];for(let i=0;i<10;i++){const a=i/10*PI*2;L.push(part(SG(.3,6,4),'#c8862a',Math.cos(a)*.62,2.15+Math.sin(a)*.62,.15))}
 L.push(part(SG(.55,10,7),'#f2c860',0,2.15,.25),part(SG(.2,8,5),'#fff0c8',0,2.0,.7,1.3,.8,.8),part(SG(.07,5,3),'#4a2a12',0,2.08,.84));eyes(L,0,2.3,.72,1.2,.14);L.push(...[-1,1].map(k=>part(SG(.18,6,4),'#f2c860',k*.32,.95,.75,1,.8,1.3)));return merge(L)};
GB.templeFront=()=>{const L=[part(slab3(9,4.2,.4,.3,.08),'#d8ccb0',0,0,0),part(slab3(8.2,3.6,.4,.3,.08),'#e8dcc0',0,.4,0),part(slab3(7.4,3,.4,.3,.08),'#f4ead2',0,.8,0)];[-2.7,-.9,.9,2.7].forEach(x=>{L.push(part(CY(.38,.42,3.6,12),'#fff8e6',x,3,0),part(new THREE.BoxGeometry(.95,.25,.95),'#e8dcc0',x,4.9,0))});
 L.push(part(new THREE.BoxGeometry(7.2,.6,2.4),'#f4ead2',0,5.3,0));const tri=new THREE.Shape();tri.moveTo(-3.8,0);tri.lineTo(3.8,0);tri.lineTo(0,1.6);tri.closePath();L.push(part(ext(tri,2.2,.06,1),'#e8dcc0',0,5.6,0),part(CY(.5,.5,.12,14),'#ffd23f',0,6.15,1.15,1,1,1,PI/2,0,0),part(new THREE.BoxGeometry(7.2,.12,.1),'#ffc23f',0,5.25,1.22));return merge(L)};
GB.urn=()=>merge([part(SG(.5,10,7),'#e0864a',0,.6,0,1,1.1,1),part(CY(.22,.3,.4,10),'#e0864a',0,1.25,0),part(CY(.32,.3,.1,10),'#4a2a12',0,1.48,0),part(new THREE.TorusGeometry(.42,.05,3,12,PI),'#4a2a12',0,.7,0,1,1,1,0,0,0),...[-1,1].map(k=>part(new THREE.TorusGeometry(.18,.05,4,8),'#e0864a',k*.4,1.1,0,1,1,1,0,PI/2,0)),part(CY(.25,.32,.12,10),'#c06a3a',0,.06,0)]);
GB.pyrBig=()=>{const g=CO(5,5,4,5);g.rotateY(PI/4);g.translate(0,2.5,0);const c=CO(1.02,1.02,4);c.rotateY(PI/4);c.translate(0,4.49,0);return merge([stripeY(part(g,'#e9c77a'),['#e0b860','#e9c77a','#e0b860','#e9c77a','#f2d48a'],0,5),part(c,'#ffd23f'),part(SG(.45,8,6),'#5a3a22',0,.4,2.6,1,1.2,.25)])};
GB.obelisk=()=>{const g=CY(.32,.48,4,4);g.rotateY(PI/4);const t=CO(.33,.6,4);t.rotateY(PI/4);return merge([part(slab3(1.4,1.4,.3,.15,.05),'#d8b868',0,0,0),part(g,'#f2d48a',0,2.3,0),part(t,'#ffd23f',0,4.6,0),part(new THREE.BoxGeometry(.06,.5,.04),'#4a6aaa',0,3,.38),part(SG(.1,6,4),'#45a8ff',0,2.4,.4,1,1,.4)])};
GB.sphinx=()=>{const L=[part(slab3(3.2,6,.4,.4,.1),'#d8b868',0,0,0),part(SG(1.4,12,8),'#f2c870',0,1.35,-.6,.85,.75,1.6),...[-1,1].map(k=>part(SG(.4,8,5),'#f2c870',k*.55,.6,1.7,.8,.6,1.6)),part(SG(1,12,8),'#f2c870',0,2.5,1.4)];
 const hd=part(SG(1.12,12,8),'#ffffff',0,2.6,1.25,1.1,1.05,1);stripeY(hd,['#2f5fb0','#ffd23f','#2f5fb0','#ffd23f','#2f5fb0','#ffd23f'],1.5,3.75);L.push(hd,part(SG(.9,10,7),'#f2c870',0,2.42,1.75,.9,.85,.6),part(SG(.14,6,4),'#e89a6a',0,2.3,2.28,1,.7,.6));
 [-1,1].forEach(k=>L.push(part(CO(.3,.6,4),'#f2c870',k*.48,3.75,1.2)));eyes(L,0,2.55,2.25,1.4,.2);L.push(part(CY(.08,.12,2.3,6),'#f2c870',.9,.6,-2,1,1,1,1.2,0,0),part(SG(.5,8,5),'#2f5fb0',0,1.55,2.05,1,.25,.5));return merge(L)};
GB.barrel=()=>merge([part(CY(.52,.52,1.2,12),'#b07a45',0,.6,0,1,1,1),part(SG(.58,12,6),'#b07a45',0,.6,0,1,.85,1),...[.2,1].map(y=>part(new THREE.TorusGeometry(.55,.05,4,14),'#5a6578',0,y,0,1,1,1,PI/2,0,0)),part(CY(.48,.48,.05,12),'#d9a86a',0,1.22,0)]);
GB.anchor=()=>merge([part(CY(.12,.12,2.4,6),'#7a8698',0,1.5,0),part(new THREE.TorusGeometry(.95,.13,5,14,PI),'#7a8698',0,.95,0,1,1,1,0,0,PI),part(new THREE.BoxGeometry(1.4,.18,.18),'#7a8698',0,2.2,0),part(new THREE.TorusGeometry(.25,.07,4,10),'#7a8698',0,2.85,0),...[-1,1].map(k=>part(CO(.2,.4,4),'#7a8698',k*.95,1.05,0)),part(new THREE.TorusGeometry(.45,.08,4,10),'#c9a24e',.2,.3,.1,1,1,1,PI/2,0,0)]).rotateZ(.15);
GB.cannon=()=>merge([part(CY(.3,.4,1.8,10),'#3a3f4a',0,.95,0,1,1,1,0,0,PI/2-.25),part(new THREE.TorusGeometry(.3,.06,4,10),'#c9a24e',.85,1.15,0,1,1,1,0,PI/2,0),part(new THREE.BoxGeometry(1.2,.4,.8),'#8a5a2b',-.1,.4,0),...[-1,1].map(k=>part(CY(.4,.4,.12,10),'#6e4522',-.1,.4,k*.46,1,1,1,PI/2,0,0)),...[0,1,2].map(i=>part(SG(.16,6,4),'#3a3f4a',-1+i*.3,.16,.7))]);
GB.flagP=()=>merge([part(CY(.07,.08,3.6,5),'#6e4522',0,1.8,0),part(new THREE.BoxGeometry(1.5,1,.04),'#2d2a3a',.78,3.05,0),part(SG(.26,8,6),'#ffffff',.78,3.12,.04,1,1,.3),part(new THREE.BoxGeometry(.3,.12,.04),'#ffffff',.78,2.85,.04),...[-1,1].map(k=>part(SG(.06,5,3),'#2d2a3a',.78+k*.1,3.14,.12)),part(SG(.1,6,4),'#ffd23f',0,3.65,0)]);
GB.castle=()=>{const P1='#a08ad8',P2='#6a4aa0',RF='#4a3480',L=[part(slab3(8,5,.4,.6,.1),'#5a4a70',0,0,0),part(CY(2.1,2.4,4.2,12),P1,0,2.3,0),part(CO(2.5,3,12),RF,0,5.9,0),part(SG(.25,6,4),'#ffd23f',0,7.5,0)];
 [[-2.8,-.8],[2.8,-.8],[-2.6,1.4],[2.6,1.4]].forEach(([x,z],i)=>{const h=3.6+(i%2)*.7;L.push(part(CY(.85,.95,h,10),i<2?P1:'#b8a4e8',x,.2+h/2,z),part(CO(1.15,2,10),RF,x,.2+h+1,z),part(CY(.06,.06,.8,4),'#ffd23f',x,.2+h+2.3,z),part(new THREE.BoxGeometry(.5,.32,.03),'#7affd8',x+.27,.2+h+2.5,z));
  L.push(disc('#ffe36a',x,.2+h*.6,z+.92,.25))});
 L.push(part(panel3(1.3,2,.18,.6),'#3a2a52',0,.4,2.3),disc('#ffe36a',-.8,3.4,2.05,.3,-.35),disc('#ffe36a',.8,3.4,2.05,.3,.35),part(CY(.5,.5,.12,14),'#ffe36a',0,4.6,1.65,1,1,1,PI/2-.25,0,0));return merge(L)};
GB.castleGlow=()=>{const L=[];[[-2.8,-.8,3.6],[2.8,-.8,4.3],[-2.6,1.4,3.6],[2.6,1.4,4.3]].forEach(([x,z,h])=>L.push(disc('#ffe36a',x,.2+h*.6,z+.94,.27)));L.push(disc('#ffe36a',-.8,3.4,2.08,.33,-.35),disc('#ffe36a',.8,3.4,2.08,.33,.35));return merge(L)};
const pumpkinParts=(L,x,y,z,s,col)=>{L.push(part(ribSphere(8,.13,14,8),col,x,y+.72*s,z,s,.75*s,s),part(CY(.08*s,.12*s,.4*s,5),'#6a8a3a',x,y+1.4*s,z,1,1,1,0,0,.2),part(SG(.3*s,6,3),'#62b84a',x+.3*s,y+1.38*s,z,1.2,.2,.6,0,0,.4))};
GB.pumpkin=()=>{const L=[];pumpkinParts(L,0,0,0,1,'#ff8a2a');return merge(L)};
GB.pumpkins=()=>{const L=[];pumpkinParts(L,0,0,0,1.8,'#ff8a2a');pumpkinParts(L,2,0,.4,1.1,'#ffa83a');pumpkinParts(L,-1.8,0,.6,1.2,'#ff7a1a');pumpkinParts(L,.6,0,1.9,.7,'#ffc23f');return merge(L)};
GB.jackO=()=>{const L=[];pumpkinParts(L,0,0,0,1.1,'#ff7a1a');return merge(L)};
GB.jackOGlow=()=>{const L=[],z=1.06;[-1,1].forEach(k=>L.push(part(CO(.17,.26,3),'#ffe36a',k*.3,.98,z-.02,1,1,.3,0,0,PI)));L.push(part(SG(.3,10,4),'#ffd23f',0,.6,z-.06,1.15,.42,.3),part(CO(.08,.14,3),'#ffe36a',0,.8,z));return merge(L)};
GB.tomb=()=>merge([part(panel3(1,1.3,.3,.45,.06),'#a8a4b8',0,.1,0),part(slab3(1.3,.6,.15,.12,.04),'#8a86a0',0,0,0),part(new THREE.BoxGeometry(.14,.55,.06),'#7a7690',0,.95,.04),part(new THREE.BoxGeometry(.4,.14,.06),'#7a7690',0,1.05,.04),part(SG(.25,6,3),'#6a9a5a',.4,.08,.35,1.3,.3,1)]);
GB.deadTree=()=>{const L=[part(CY(.22,.42,2.6,7),'#5a4a5a',0,1.3,0)];[[.4,1.5,.9,.7],[2.6,1.9,1,.5],[4.3,2.3,.8,.6],[1.5,2.6,.7,.3]].forEach(([a,y,len,t])=>{L.push(limb(CY(.07,.12,len,5),'#5a4a5a',0,y,0,len,a,t));const dx=Math.sin(t)*Math.cos(a),dy=Math.cos(t),dz=-Math.sin(t)*Math.sin(a);
 L.push(limb(CY(.04,.07,.5,4),'#5a4a5a',dx*len,y+dy*len,dz*len,.5,a+.8,t+.5),part(SG(.09,5,3),'#7affd8',dx*len,y+dy*len+.05,dz*len))});L.push(part(lumpy(3,6,4),'#4a3a4a',0,.1,0,.8,.25,.8));return merge(L)};
GB.ghost=()=>{const L=[part(SG(.7,12,8),'#f4f0ff',0,.4,0,1,1.25,1)];for(let i=0;i<5;i++){const a=i/5*PI*2;L.push(part(SG(.26,6,4),'#f4f0ff',Math.cos(a)*.52,-.45,Math.sin(a)*.52))}eyes(L,0,.6,.6,1.6,.13);L.push(part(SG(.12,6,4),'#4a2a52',0,.3,.66,1,.8,.4),...[-1,1].map(k=>part(SG(.2,6,4),'#f4f0ff',k*.72,.35,0,.6,1,.6,0,0,k*.6)));return merge(L)};
GB.scarecrow=()=>{const L=[part(CY(.08,.1,3.2,5),'#8a5a2b',0,1.6,0),part(new THREE.BoxGeometry(2.4,.12,.12),'#8a5a2b',0,2.3,0),part(slab3(.9,.5,1.1,.2,.06),'#5aa0ff',0,1.4,0),part(new THREE.BoxGeometry(.25,.25,.06),'#ffd23f',.2,1.9,.27),
 ...[-1,1].map(k=>part(SG(.25,6,4),'#e8c45a',k*1.25,2.25,0,1,.6,.6)),part(SG(.45,10,7),'#f2d08a',0,2.9,0),part(CY(.7,.7,.06,12),'#c9a24e',0,3.3,0),part(CO(.42,.6,10),'#c9a24e',0,3.6,0),part(new THREE.TorusGeometry(.4,.06,4,12),'#ff5a5a',0,3.35,0,1,1,1,PI/2,0,0)];eyes(L,0,2.95,.4,1.5,.15);
 L.push(part(new THREE.TorusGeometry(.14,.03,3,8,PI),'#4a2a12',0,2.78,.42,1,1,1,0,0,PI));return merge(L)};
GB.corn=()=>{const L=[];for(let k=0;k<3;k++){const x=(k-1)*.4,z=k%2*.25,h=2.4+k*.3;L.push(part(CY(.06,.08,h,5),'#7fbf4a',x,h/2,z));[.8,1.4,1.9].forEach((y,j)=>L.push(part(SG(.5,6,3),'#62b84a',x+(j%2?.3:-.3),y,z,1.2,.08,.25,0,j*1.7,j%2?-.5:.5)));L.push(part(SG(.13,6,4),'#ffd23f',x+.12,1.6,z+.08,1,2.2,1,0,0,-.3))}return merge(L)};
GB.barn=()=>{const L=[part(new THREE.BoxGeometry(4.5,2.8,3.6),'#e0453a',0,1.4,0)];const s=new THREE.Shape();s.moveTo(-2.6,0);s.lineTo(2.6,0);s.lineTo(2.6,.3);s.lineTo(0,2);s.lineTo(-2.6,.3);s.closePath();L.push(part(ext(s,3.9,.08,1),'#7a5a4a',0,2.75,0));
 L.push(part(panel3(1.8,2,.12,.2),'#ffffff',0,0,1.82),part(panel3(1.55,1.75,.14,.15),'#e0453a',0,.12,1.85),part(new THREE.BoxGeometry(.12,2.2,.06),'#ffffff',0,1,1.94,1,1,1,0,0,.72),part(new THREE.BoxGeometry(.12,2.2,.06),'#ffffff',0,1,1.94,1,1,1,0,0,-.72),disc('#ffe36a',0,3.6,1.88,.35));return merge(L)};
/* R35 新道具：馬戲帳篷、風箏、音箱、迪斯可球柱、寶箱、紅燈籠架、鞭炮串 */
GB.bigTop=()=>{const L=[],n=10;for(let i=0;i<n;i++){const a=i/n*PI*2,c=i%2?'#ffffff':'#ff4a5a',b=new THREE.CylinderGeometry(3.05,3.05,2.4,1,1,true,a,PI*2/n),t=new THREE.CylinderGeometry(.18,3.5,2.3,1,1,true,a,PI*2/n);L.push(part(b,c,0,1.2,0),part(t,c,0,3.5,0),part(SG(.42,5,3),i%2?'#ffd23f':'#45a8ff',Math.sin(a+PI/n)*3.25,2.35,Math.cos(a+PI/n)*3.25,1,.7,1))}
 L.push(part(CY(.07,.07,1.3,6),'#ffd23f',0,5.2,0),part(ext(starShape(5,.5,.22),.14,.04,2),'#ffd23f',0,5.95,0),part(SG(.95,12,8),'#4a1e3a',0,.5,2.75,1,1.45,.35),part(new THREE.TorusGeometry(.95,.14,6,18,PI),'#ffd23f',0,.8,2.98));return merge(L)};
GB.kiteP=()=>{const L=[part(CY(.06,.07,2.1,6),'#b8844a',0,1.05,0)],s=(c,w,h,x,y)=>{const q=new THREE.Shape();q.moveTo(0,h);q.lineTo(w,0);q.lineTo(0,-h*1.25);q.lineTo(-w,0);q.closePath();return part(ext(q,.1,.03,1),c,x,y,0,1,1,1,0,0,.25)};L.push(s('#ff5a7a',.95,1.05,.1,3.1),s('#ffe04a',.55,.6,.1,3.14));L.push(part(SG(.14,8,6),'#ffffff',-.1,3.3,.16),part(SG(.14,8,6),'#ffffff',.3,3.22,.16),part(SG(.07,6,4),'#2a1a1a',-.09,3.28,.28),part(SG(.07,6,4),'#2a1a1a',.31,3.2,.28));
 ['#5ab8f0','#ffb03a','#6ad07a','#ff8ad0'].forEach((c,i)=>{const x=.42+i*.14*(i%2?1:-1),y=1.75-i*.36;L.push(part(SG(.2,6,4),c,x-.13,y,0,1,.6,.4,0,0,.5),part(SG(.2,6,4),c,x+.13,y,0,1,.6,.4,0,0,-.5))});return merge(L)};
GB.speaker=()=>{const L=[part(slab3(1.9,3,1.5,.16,.05),'#3a3450',0,0,0)];[[.95,.72,'#ff5a8a'],[2.2,.5,'#5ae0ff']].forEach(([y,r,c])=>L.push(part(CY(r,r,.12,18),c,0,y,.76,1,1,1,PI/2,0,0),part(CY(r*.8,r*.8,.14,18),'#1e1a2e',0,y,.78,1,1,1,PI/2,0,0),part(SG(r*.38,10,6),'#ffe04a',0,y,.84,1,1,.5)));[-1,1].forEach(s=>L.push(part(SG(.09,6,4),'#ffe04a',s*.74,2.78,.78)));return merge(L)};
GB.discoP=()=>{const L=[part(CY(.55,.75,.35,12),'#4a2a8a',0,.17,0),part(CY(.11,.11,2.6,8),'#c8b8f0',0,1.6,0)],C2=['#ff8ad8','#8ae8ff','#ffe86a','#ffffff','#c8a0ff'];for(let j=0;j<5;j++){const v=(j+.5)/5*PI,n=Math.max(4,Math.round(9*Math.sin(v)));for(let i=0;i<n;i++){const a=i/n*PI*2;L.push(part(new THREE.BoxGeometry(.52,.46,.16),C2[(i*3+j*2)%5],Math.sin(v)*Math.sin(a)*.95,3.5+Math.cos(v)*.95,Math.sin(v)*Math.cos(a)*.95,1,1,1,v-PI/2,a,0))}}L.push(part(SG(.9,12,8),'#a898d8',0,3.5,0));return merge(L)};
GB.chest=()=>{const L=[part(slab3(2.2,1.05,1.5,.1,.04),'#b8703a',0,0,0),part(CY(.76,.76,2.2,16,1),'#c8803f',0,1.05,-.12,1,1,1,0,0,PI/2)];[-.85,0,.85].forEach(x=>L.push(part(new THREE.BoxGeometry(.2,1.1,1.56),'#ffc83a',x,.54,0),part(new THREE.TorusGeometry(.78,.08,5,16,PI),'#ffc83a',x,1.05,-.12,1,1,1,0,PI/2,0)));L.push(part(SG(.28,10,6),'#ffe88a',0,.92,.8,1,1.1,.5),part(SG(.1,6,4),'#5a2a14',0,.9,.94));[[-.7,.3],[-.2,.1],[.35,.35],[.8,.15]].forEach(([x,z],i)=>L.push(part(CY(.28,.28,.1,12),'#ffd84a',x+(i%2?.1:0),.08+.0*i,1+z,1,1,1,i%2?.3:0,0,.2)));return merge(L)};
GB.lanternS=()=>{const L=[part(CY(.12,.16,4.3,5),'#8a2a1a',-.9,2.15,0),part(new THREE.BoxGeometry(2.1,.16,.16),'#8a2a1a',-.1,4.15,0),part(SG(.16,5,4),'#ffd23f',-.9,4.4,0),part(CY(.04,.04,.3,4),'#ffd23f',.6,3.95,0),part(SG(.72,8,6),'#ff3a2a',.6,3.25,0,1.1,.92,1.1),part(CY(.34,.34,.16,7),'#ffd23f',.6,3.9,0),part(CY(.34,.34,.16,7),'#ffd23f',.6,2.6,0),part(CO(.13,.55,8),'#ffb02a',.6,2.25,0,1,1,1,PI,0,0)];for(let i=0;i<3;i++){const a=i/3*PI;L.push(part(new THREE.TorusGeometry(.76,.04,3,9),'#ffb84a',.6,3.25,0,1.07,.9,1.07,0,a,0))}L.push(part(CY(.5,.6,.24,6),'#6a2416',-.9,.12,0));return merge(L)};
GB.cracker=()=>{const L=[part(CY(.1,.13,4,5),'#4a9a4a',0,2,0),part(CY(.07,.07,1,6),'#4a9a4a',.4,3.9,0,1,1,1,0,0,PI/2)];for(let j=0;j<5;j++)for(const s of[-1,1]){const y=3.5-j*.56;L.push(part(CY(.17,.17,.54,5),j%2?'#ff3a2a':'#e82a1e',.78+s*.17,y,0,1,1,1,0,0,s*.55),part(CY(.19,.19,.09,5),'#ffd23f',.78+s*.28,y-.15,0,1,1,1,0,0,s*.55))}L.push(part(SG(.3,7,5),'#ffd23f',.78,3.85,0,1,.8,1),part(ext(starShape(5,.24,.11),.1,.03,1),'#ffe88a',.78,.3,0),part(SG(.24,8,6),'#7ac87a',0,.1,0,1.6,.6,1.6));return merge(L)};
GB.xmasTree=()=>{const L=[part(CY(.25,.3,.8,7),'#8a5a2b',0,.4,0),part(CO(1.7,2,12,2),'#2f9a5a',0,1.6,0),part(CO(1.3,1.7,12,2),'#36a865',0,2.6,0),part(CO(.9,1.5,12,2),'#3db870',0,3.5,0),part(ext(starShape(5,.42,.19),.14,.04,2),'#ffd23f',0,4.45,0)];
 const OC=['#ff4a4a','#ffd23f','#45a8ff','#ff7ad0','#ffffff'];let k=0;[[1.15,1.3,8],[.9,2.3,7],[.6,3.2,5]].forEach(([r,y,n])=>{for(let i=0;i<n;i++){const a=i/n*PI*2+y;L.push(part(SG(.14,5,3),OC[k++%5],Math.cos(a)*r,y,Math.sin(a)*r))}});
 L.push(part(new THREE.TorusGeometry(1.05,.05,3,18),'#ffe36a',0,1.75,0,1,1,.9,PI/2-.15,0,0),part(new THREE.TorusGeometry(.75,.05,3,16),'#ffe36a',0,2.75,0,1,1,.9,PI/2+.12,0,0));return merge(L)};
const gift=(box,rib)=>()=>merge([part(slab3(1,1,.85,.12,.04),box,0,0,0),part(new THREE.BoxGeometry(.2,.88,1.04),rib,0,.43,0),part(new THREE.BoxGeometry(1.04,.88,.2),rib,0,.43,0),...[-1,1].map(k=>part(new THREE.TorusGeometry(.18,.06,4,10),rib,k*.17,1,0,1,1,.6,0,0,k*.6)),part(SG(.08,5,3),rib,0,.95,0)]);
GB.giftR=gift('#ff4a4a','#ffd23f');GB.giftB=gift('#45a8ff','#ffffff');GB.giftG=gift('#62d26f','#ff4a4a');GB.giftP=gift('#c08aff','#ffd23f');
GB.gingerHouse=()=>{const L=[part(new THREE.BoxGeometry(4,2.8,3.2),'#c8803a',0,1.4,0)];const s=new THREE.Shape();s.moveTo(-2.4,0);s.lineTo(2.4,0);s.lineTo(0,2.2);s.closePath();L.push(part(ext(s,3.6,.12,1),'#fff8f0',0,2.75,0),part(ext(s,3.5,.06,1),'#ff7ab0',0,2.85,0,.92,.92,1));
 [-1.3,-.4,.5,1.4].forEach((x,i)=>L.push(part(SG(.2,6,4),['#ff4a4a','#62d26f','#ffd23f','#45a8ff'][i],x,3.3-Math.abs(x)*.55,1.6)));L.push(part(panel3(1,1.6,.14,.48),'#7a3a1a',0,0,1.62),...[-1.3,1.3].map(x=>part(panel3(.8,.8,.1,.15),'#ffe36a',x,1.4,1.62)),...[-1.3,1.3].map(x=>part(new THREE.BoxGeometry(.8,.08,.05),'#ffffff',x,1.8,1.7)),
  part(new THREE.BoxGeometry(4.1,.12,.05),'#ffffff',0,2.6,1.65),part(new THREE.BoxGeometry(.5,1.4,.5),'#c8803a',1.2,4,-.6),part(new THREE.BoxGeometry(.6,.18,.6),'#fff8f0',1.2,4.75,-.6));return merge(L)};
GB.lampX=()=>merge([part(CY(.3,.4,.3,8),'#3a4a5a',0,.15,0),part(CY(.08,.1,3,6),'#3a4a5a',0,1.65,0),part(CY(.32,.2,.25,8),'#3a4a5a',0,3.4,0),part(SG(.25,8,6),'#fff2a8',0,3.15,0),part(new THREE.TorusGeometry(.32,.1,5,12),'#2f9a5a',0,2.4,.1),part(SG(.12,6,4),'#ff4a4a',0,2.1,.2),...[0,1,2,3,4,5,6,7].map(i=>{const a=i/8*PI*2;return part(SG(.06,4,3),i%2?'#ff4a4a':'#ffd23f',Math.cos(a)*.32,2.4+Math.sin(a)*.32,.2)})]);
GB.blocks=()=>{const L=[],CL=['#ff5a6e','#45a8ff','#ffd23f','#62d26f','#ff9a3d','#b98cff'];let y=0;for(let i=0;i<5;i++){const s=1.1-i*.1,r=i*.55;L.push(part(new THREE.BoxGeometry(s,s,s).translate(0,s/2,0),CL[i%6],(i%2)*.15-.07,y,(i%3-1)*.1,1,1,1,0,r,0));
 L.push(disc('#ffffff',(i%2)*.15-.07+Math.sin(r)*s*.52,y+s/2,(i%3-1)*.1+Math.cos(r)*s*.52,.18,r,.1));y+=s}return merge(L)};
GB.blockCastle=()=>{const CL=['#ff5a6e','#45a8ff','#ffd23f','#62d26f','#ff9a3d','#b98cff'],L=[part(slab3(7,3,.4,.3,.06),'#f2d0a0',0,0,0)];
 [-2.4,2.4].forEach((x,k)=>{for(let i=0;i<4;i++)L.push(part(slab3(1.3,1.3,1.1,.12,.05,2,1),CL[(i+k*2)%6],x,.4+i*1.1,0));L.push(part(CO(1,1.3,4),CL[(k+4)%6],x,5.45,0,1,1,1,0,PI/4,0))});
 L.push(part(new THREE.BoxGeometry(3.6,.9,1.1),CL[2],0,3.15,0),part(new THREE.CylinderGeometry(1,1,1.1,12,1,false,PI/2,PI),CL[1],0,3.15,0,1,1,1,PI/2,0,0),part(slab3(1.2,1.1,2.3,.12,.05),CL[3],-1.2,.4,0),part(slab3(1.2,1.1,2.3,.12,.05),CL[5],1.2,.4,0),
  part(CY(.55,.55,1,8),CL[0],0,4.1,0),part(ext(starShape(5,.4,.18),.14,.04,2),'#ffd23f',0,5.1,0));return merge(L)};
GB.soldier=()=>{const L=[...[-1,1].map(k=>part(CY(.15,.15,.8,8),'#2f4f9a',k*.2,.4,0)),part(slab3(.8,.55,.9,.18,.05),'#ff4a4a',0,.8,0),part(new THREE.BoxGeometry(.84,.1,.6),'#ffffff',0,1.0,0),part(new THREE.BoxGeometry(.1,.9,.6),'#ffffff',.1,1.25,0,1,1,1,0,0,.6),
 part(SG(.35,10,7),'#ffd8b8',0,2.0,0),part(CY(.36,.36,.8,10),'#2d2a3a',0,2.6,0),part(SG(.1,6,4),'#ffd23f',0,2.4,.36),part(CY(.12,.12,.1,8),'#ff4a4a',0,3.05,0),...[0,1,2].map(i=>part(SG(.06,5,3),'#ffd23f',0,1.15+i*.22,.29)),...[-1,1].map(k=>part(CY(.12,.12,.8,6),'#ff4a4a',k*.52,1.35,0)),
 part(new THREE.TorusGeometry(.2,.05,4,10),'#ffd23f',0,1.35,-.45),part(CY(.04,.04,.25,4),'#ffd23f',0,1.35,-.32,1,1,1,PI/2,0,0)];eyes(L,0,2.05,.33,1,.12);return merge(L)};
GB.top=()=>{const g=CO(.7,.9,12,3);g.rotateX(PI);g.translate(0,.55,0);const h=HS(.72,12,6);h.scale(1,.5,1);h.translate(0,1,0);return merge([sector(part(g,'#ffffff'),['#ff5a6e','#ffd23f','#45a8ff','#62d26f'],8),sector(part(h,'#ffffff'),['#ff5a6e','#ffd23f','#45a8ff','#62d26f'],8),part(CY(.07,.07,.5,6),'#8a5a2b',0,1.5,0)])};
GB.duck=()=>{const L=[part(SG(.6,10,7),'#ffd84a',0,.5,0,1,.85,1.2),part(SG(.4,10,7),'#ffd84a',0,1.15,.45),part(SG(.2,8,5),'#ff9a3d',0,1.06,.86,1,.5,1.3),part(SG(.25,6,4),'#ffd84a',0,.75,-.72,.6,.8,1,.6,0,0)];eyes(L,0,1.25,.78,1.2,.14);return merge(L)};
GB.noteG=()=>merge([part(SG(.42,10,6),'#ffffff',0,0,0,1.15,.85,.6,0,0,.35),part(CY(.06,.06,2,5),'#ffffff',.42,1,0),part(SG(.4,8,4),'#ffffff',.72,1.6,0,.9,.25,.25,0,0,-.7)]);
GB.noteD=()=>merge([part(SG(.38,10,6),'#ffffff',0,0,0,1.15,.85,.6,0,0,.35),part(SG(.38,10,6),'#ffffff',1.2,.3,0,1.15,.85,.6,0,0,.35),part(CY(.06,.06,1.9,5),'#ffffff',.4,.95,0),part(CY(.06,.06,1.9,5),'#ffffff',1.6,1.25,0),part(new THREE.BoxGeometry(1.3,.22,.12),'#ffffff',1,2.05,0,1,1,1,0,0,.25)]);
GB.drum=()=>{const L=[part(CY(.85,.85,1,14),'#ff4a6a',0,.6,0),part(CY(.88,.88,.08,14),'#ffffff',0,1.12,0),...[.12,1.08].map(y=>part(new THREE.TorusGeometry(.87,.06,4,16),'#ffd23f',0,y,0,1,1,1,PI/2,0,0))];for(let i=0;i<8;i++){const a=i/8*PI*2;L.push(part(CY(.02,.02,1.05,3),'#ffffff',Math.cos(a)*.88,.6,Math.sin(a)*.88,1,1,1,0,0,(i%2?.5:-.5)))}
 [-1,1].forEach(k=>L.push(part(CY(.04,.05,1,5),'#c08a5a',k*.3,1.45,.1,1,1,1,0,0,k*.5),part(SG(.09,6,4),'#ffffff',k*.55,1.85,.1)));return merge(L)};
GB.piano=()=>{const s=new THREE.Shape();s.moveTo(-2,-1.2);s.lineTo(2,-1.2);s.lineTo(2,-.2);s.bezierCurveTo(2,.8,.8,.6,.4,1.3);s.bezierCurveTo(0,2.2,-2,2.4,-2,1.4);s.closePath();const body=ext(s,.9,.1,8);body.rotateX(-PI/2);
 const L=[part(body,'#4a3a6a',0,1.6,0)];const lid=ext(s,.08,.02,8);lid.rotateX(-PI/2);const lg=part(lid,'#3a2a5a');lg.rotateX(.55);lg.translate(0,2.75,0);L.push(lg,part(CY(.04,.04,1.3,4),'#ffd23f',.6,2.7,-1));
 [[-1.8,-1],[1.8,-1],[-1.6,1.6]].forEach(([x,z])=>L.push(part(CY(.12,.1,1.6,6),'#3a2a5a',x,.8,-z)));L.push(part(new THREE.BoxGeometry(4,.18,.7),'#ffffff',0,1.95,1.45));for(let i=0;i<12;i++){if(i%7===2||i%7===6)continue;L.push(part(new THREE.BoxGeometry(.16,.12,.42),'#2a2238',-1.7+i*.31,2.07,1.32))}
 L.push(part(new THREE.BoxGeometry(4.1,.12,.12),'#ffd23f',0,1.85,1.82),part(slab3(1.2,.5,.5,.12,.04),'#4a3a6a',0,0,2.6));return merge(L)};
GB.metro=()=>{const g=CY(.15,.75,2.2,4);g.rotateY(PI/4);return merge([part(g,'#c08a5a',0,1.1,0),part(new THREE.BoxGeometry(.06,1.8,.06),'#ffd23f',0,1.3,.38,1,1,1,0,0,.35),part(new THREE.BoxGeometry(.25,.2,.08),'#ffd23f',-.25,1.9,.4),part(panel3(.5,.4,.06,.08),'#fff1dc',0,.3,.5)])};
GB.cake=()=>{const L=[];[[2.2,1.2,'#ff9ac4'],[1.6,1,'#fff4f8'],[1.05,.9,'#8a5a3a']].reduce((y,[r,h,c],i)=>{L.push(part(CY(r,r,h,16),c,0,y+h/2,0),part(new THREE.TorusGeometry(r,.16,5,18),'#ffffff',0,y+h,0,1,1,1,PI/2,0,0));for(let k=0;k<10;k++){const a=k/10*PI*2;L.push(part(SG(.15,6,4),'#ffffff',Math.cos(a)*r,y+h-.2,Math.sin(a)*r,1,1.6,1))}return y+h},0);
 [[0,0],[.5,.3],[-.45,.35],[.1,-.5]].forEach(([x,z],i)=>i?L.push(part(SG(.22,8,6),'#ff3b5a',x,3.3,z),part(SG(.1,5,3),'#62b84a',x,3.5,z)):L.push(part(CY(.07,.07,.6,5),'#7fc8ff',x,3.4,z),part(SG(.08,5,3),'#ffd23f',x,3.78,z,1,1.6,1)));return merge(L)};
GB.macaron=()=>merge([part(SG(.55,10,5),'#ffffff',0,.62,0,1,.42,1),part(CY(.5,.5,.16,10),'#fff8f0',0,.42,0),part(SG(.55,10,5),'#ffffff',0,.22,0,1,.42,1)]);
GB.iceCream=()=>{const c=CO(.5,1.6,8);c.rotateX(PI);const L=[part(c,'#e8b870',0,.8,0),part(SG(.55,9,6),'#ff9ac4',0,1.75,0),part(SG(.5,9,6),'#9fe8c8',0,2.35,0),part(SG(.18,6,4),'#ff3b5a',0,2.9,0)];for(let i=0;i<6;i++){const a=i/6*PI*2;L.push(part(SG(.16,5,3),'#ff9ac4',Math.cos(a)*.48,1.5,Math.sin(a)*.48,1,1.4,1))}
 L.push(part(lumpy(1,6,4),'#e8b870',0,.08,0,.5,.15,.5));return merge(L)};
GB.jellyB=()=>merge([part(slab3(1.4,1.4,1.2,.5,.2,4,2),'#ffffff',0,0,0),part(SG(.25,6,4),'#ffffff',-.35,1.1,.35,1.4,.4,.7)]);
GB.bean=()=>merge([part(SG(.35,10,6),'#ffffff',0,.3,0,1.5,.85,.85,0,.3,0)]);
GB.gummy=()=>{const L=[part(SG(1,12,8),'#ffffff',0,1.3,0,1,1.15,.85),part(SG(.75,12,8),'#ffffff',0,2.75,0),...[-1,1].map(k=>part(SG(.3,8,5),'#ffffff',k*.55,3.35,0)),...[-1,1].map(k=>part(SG(.38,8,5),'#ffffff',k*.95,1.6,.2,1,1.3,1,0,0,k*.5)),...[-1,1].map(k=>part(SG(.42,8,5),'#ffffff',k*.5,.38,.25,1,.9,1.2)),part(SG(.3,8,5),'#ffffff',0,2.55,.6,1.2,.8,.8)];eyes(L,0,2.85,.68,1.4,.16);return merge(L)};
GB.starPil=()=>merge([part(slab3(1.2,1.2,.35,.2,.05),'#4a3a8a',0,0,0),part(CY(.3,.38,2.8,8),'#6a5ab0',0,1.75,0),part(new THREE.TorusGeometry(.4,.06,4,12),'#ffd23f',0,3.1,0,1,1,1,PI/2,0,0),part(ext(starShape(5,.6,.27),.2,.05,2),'#ffe36a',0,3.85,0)]);
GB.crescent=()=>merge([part(ext(crescentShape(1,.62),.3,.08,8),'#ffe36a',0,0,0),part(SG(.1,5,3),'#ffffff',-.3,.5,.2)]);
GB.armil=()=>{const L=[part(slab3(3,3,.5,.6,.1),'#4a3a8a',0,0,0),part(CY(.35,.6,1.5,10),'#6a5ab0',0,1.2,0),part(SG(.85,14,9),'#ffe36a',0,3.3,0)];[[0,0],[PI/2,0],[.6,.8],[-.6,.8]].forEach(([a,b],i)=>L.push(part(new THREE.TorusGeometry(1.7-i*.06,.08,4,28),i%2?'#ffd23f':'#c8b8ff',0,3.3,0,1,1,1,a,b,0)));
 for(let i=0;i<6;i++){const a=i/6*PI*2;L.push(part(SG(.14,6,4),'#ffffff',Math.cos(a)*1.7,3.3,Math.sin(a)*1.7))}return merge(L)};
GB.dragonSt=()=>{const pts=[];for(let i=0;i<=40;i++){const u=i/40,a=u*PI*4;pts.push(new V3(Math.cos(a)*(1.1-u*.3),.6+u*2.6,Math.sin(a)*(1.1-u*.3)))}const L=[part(slab3(3,3,.5,.6,.1),'#b5603e',0,0,0),part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),40,.3,6),'#ffc23f')];
 const e=pts[40];L.push(part(SG(.55,10,7),'#ffc23f',e.x+.2,e.y+.35,e.z,1.3,.9,.9),part(SG(.3,8,5),'#ffe08a',e.x+.75,e.y+.25,e.z,1.2,.8,.9),...[-1,1].map(k=>part(CO(.08,.6,5),'#ff5a3a',e.x,e.y+.9,e.z+k*.25,1,1,1,k*.3,0,.4)));eyes(L,e.x+.35,e.y+.5,e.z+.45,1.2,.14);
 for(let i=4;i<40;i+=5){const p=pts[i];L.push(part(CO(.12,.35,4),'#ff5a3a',p.x,p.y+.32,p.z))}return merge(L)};
GB.cloudTemple=()=>{const L=[part(SG(2.6,12,7),'#ffffff',0,.4,0,1.3,.4,1),part(SG(1.6,10,6),'#f4f8ff',-2.6,.35,.6,1,.45,1),part(SG(1.6,10,6),'#f4f8ff',2.6,.35,.4,1,.45,1),part(CY(2.4,2.5,.35,16),'#fff8e6',0,1.25,0)];
 for(let i=0;i<8;i++){const a=i/8*PI*2;L.push(part(CY(.2,.22,2.6,8),'#ffffff',Math.cos(a)*1.95,2.7,Math.sin(a)*1.95),part(CY(.3,.25,.18,8),'#ffd23f',Math.cos(a)*1.95,4.05,Math.sin(a)*1.95))}
 L.push(part(CY(2.4,2.4,.3,16),'#fff8e6',0,4.25,0),part(HS(1.9,16,6),'#ffd23f',0,4.4,0),part(CY(.06,.1,.9,6),'#ffd23f',0,6.6,0),part(ext(starShape(5,.35,.16),.1,.03,2),'#fff2a8',0,7.2,0),part(new THREE.TorusGeometry(2.42,.08,4,24),'#ffd23f',0,1.45,0,1,1,1,PI/2,0,0));return merge(L)};
GB.harp=()=>{const L=[part(slab3(1.6,1,.3,.25,.06),'#ffd23f',0,0,0),part(CY(.14,.18,3.4,8),'#ffc23f',-.6,1.95,0),part(new THREE.TorusGeometry(1.1,.14,6,18,PI*.75),'#ffd23f',.15,2.6,0,1,1.25,1,0,0,.25),part(SG(.25,8,6),'#fff2a8',-.6,3.75,0)];
 for(let i=0;i<6;i++){const x=-.4+i*.22,h=2.6-i*.25;L.push(part(CY(.015,.015,h,3),'#ffffff',x,.4+h/2,0))}L.push(part(SG(.5,8,5),'#ffffff',1,3.3,.1,1.2,.35,.6,0,0,-.5),part(SG(.4,8,5),'#ffffff',1.3,2.7,.1,1,.3,.55,0,0,-.8));return merge(L)};

/* ---------- 地面花紋（canvas，2D px 座標） ---------- */
const GP={
 grass:(g,o,A)=>{g.strokeStyle=o.c||rgba(A.pal[1],.9);g.lineWidth=3;g.lineCap='round';for(let i=0;i<A.W_/(o.n||3);i++){const x=A.rx(),y=A.ry();g.beginPath();g.moveTo(x-4,y-7);g.lineTo(x,y);g.lineTo(x+4,y-8);g.stroke()}},
 dots:(g,o,A)=>{g.globalAlpha=o.a||1;for(let i=0;i<A.W_/(o.n||12);i++){g.fillStyle=o.c[A.R()*o.c.length|0];g.beginPath();g.arc(A.rx(),A.ry(),(o.r||2.2)*(.6+A.R()*.8),0,7);g.fill()}g.globalAlpha=1},
 glowdots:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||10);i++){const cc=o.c[A.R()*o.c.length|0];g.fillStyle=cc;g.shadowColor=cc;g.shadowBlur=8;g.beginPath();g.arc(A.rx(),A.ry(),1.6+A.R()*1.8,0,7);g.fill()}g.shadowBlur=0},
 blobs:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||30);i++){const x=A.rx(),y=A.ry(),r=(o.r||50)*(.6+A.R()*.8),cc=o.c[A.R()*o.c.length|0],gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,rgba(cc,o.a||.35));gr.addColorStop(1,rgba(cc,0));g.fillStyle=gr;g.beginPath();g.ellipse(x,y,r,r*.55,0,0,7);g.fill()}},
 leaves:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||8);i++){const x=A.rx(),y=A.ry();g.save();g.translate(x,y);g.rotate(A.R()*6.28);g.fillStyle=o.c[A.R()*o.c.length|0];g.globalAlpha=.85;g.beginPath();if(o.petal){g.moveTo(0,-5);g.quadraticCurveTo(5,-1,0,5);g.quadraticCurveTo(-5,-1,0,-5)}else g.ellipse(0,0,6,3,0,0,7);g.fill();g.restore()}g.globalAlpha=1},
 maple:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||14);i++){const x=A.rx(),y=A.ry(),s=4+A.R()*3;g.save();g.translate(x,y);g.rotate(A.R()*6.28);g.fillStyle=o.c[A.R()*o.c.length|0];g.beginPath();for(let k=0;k<5;k++){const a=k/5*6.283-1.57;g.lineTo(Math.cos(a)*s*1.4,Math.sin(a)*s*1.4);g.lineTo(Math.cos(a+.63)*s*.55,Math.sin(a+.63)*s*.55)}g.closePath();g.fill();g.restore()}},
 ripples:(g,o,A)=>{g.strokeStyle=o.c;g.lineWidth=o.w||4;g.lineCap='round';for(let i=0;i<A.W_/(o.n||45);i++){const x=A.rx(),y=A.ry();g.beginPath();g.arc(x,y+60,60+A.R()*30,PI*1.25,PI*1.75);g.stroke()}},
 cracks:(g,o,A)=>{g.lineCap='round';g.lineJoin='round';for(let i=0;i<A.W_/(o.n||32);i++){const x=A.rx(),y=A.ry(),pts=[[x,y]];let a=A.R()*6.28;for(let k=0;k<4;k++){a+=A.R()-.5;pts.push([pts[k][0]+Math.cos(a)*(14+A.R()*14),pts[k][1]+Math.sin(a)*(8+A.R()*8)])}
  g.strokeStyle=o.c;g.lineWidth=o.w||6;g.beginPath();pts.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.stroke();if(o.glow){g.strokeStyle=o.glow;g.shadowColor=o.glow;g.shadowBlur=10;g.lineWidth=2.5;g.stroke();g.shadowBlur=0}}},
 craters:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||40);i++){const x=A.rx(),y=A.ry(),r=14+A.R()*36;g.fillStyle=o.c;g.beginPath();g.ellipse(x,y,r,r*.55,0,0,7);g.fill();g.strokeStyle=o.l;g.lineWidth=4;g.beginPath();g.ellipse(x,y+2,r,r*.55,0,.1,PI-.1);g.stroke();g.strokeStyle='rgba(0,0,0,.18)';g.beginPath();g.ellipse(x,y-1,r*.9,r*.48,0,PI+.2,-.2);g.stroke()}},
 stars:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||5);i++){g.fillStyle=A.R()<.3?'#ffe08a':'#ffffff';g.globalAlpha=.4+A.R()*.6;g.beginPath();g.arc(A.rx(),A.ry(),A.R()*2.2+.5,0,7);g.fill()}g.globalAlpha=1},
 tiles:(g,o,A)=>{const S=o.s||80;for(let x=Math.floor(A.xa/S)*S;x<A.xb;x+=S)for(let y=Math.floor(YA/S)*S;y<YB;y+=S){const off=((y/S|0)%2)*S*.5*(o.brick?1:0),v=A.R();g.fillStyle=o.c[v*o.c.length|0];rr(g,x+off+3,y+3,S-6,S-6,o.r||8);g.fill();if(o.l){g.strokeStyle=o.l;g.lineWidth=3;g.stroke()}if(v<.15&&o.moss){g.fillStyle=o.moss;g.beginPath();g.ellipse(x+off+S*.3,y+S*.7,S*.25,S*.12,0,0,7);g.fill()}}},
 checker:(g,o,A)=>{const S=o.s||90;for(let x=Math.floor(A.xa/S)*S;x<A.xb;x+=S)for(let y=Math.floor(YA/S)*S;y<YB;y+=S){const k=((x/S|0)+(y/S|0)*3)%o.c.length;g.fillStyle=o.c[(k+o.c.length)%o.c.length];g.fillRect(x,y,S,S);g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.arc(x+S,y+S/2,S*.12,0,7);g.fill();g.fillStyle='rgba(0,0,0,.06)';g.fillRect(x,y+S-4,S,4)}},
 drifts:(g,o,A)=>{g.lineCap='round';for(let i=0;i<A.W_/(o.n||30);i++){const x=A.rx(),y=A.ry(),w=40+A.R()*70;g.strokeStyle=o.c||'rgba(140,165,205,.32)';g.lineWidth=7;g.beginPath();g.arc(x,y+w*.9,w,PI*1.3,PI*1.7);g.stroke();g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=3;g.beginPath();g.arc(x,y+w*.9-5,w,PI*1.32,PI*1.6);g.stroke()}},
 puddles:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||70);i++){const x=A.rx(),y=A.ry();if(Math.abs(y-385)<90)continue;g.fillStyle=o.c;g.beginPath();g.ellipse(x,y,40+A.R()*50,14+A.R()*12,0,0,7);g.fill();g.strokeStyle=o.l||'rgba(255,255,255,.6)';g.lineWidth=3;g.beginPath();g.moveTo(x-20,y-3);g.lineTo(x-4,y-6);g.stroke()}},
 clouds:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||26);i++){const x=A.rx(),y=A.ry(),r=30+A.R()*46;const B=[[0,0,1],[-.7,.15,.7],[.7,.12,.75],[-.25,-.35,.6],[.3,-.3,.62]];g.fillStyle=o.sh||'rgba(140,165,215,.42)';B.forEach(([a,b,c])=>{g.beginPath();g.arc(x+a*r,y+b*r*.6+7,c*r*.55,0,7);g.fill()});g.fillStyle=o.c||'#ffffff';B.forEach(([a,b,c])=>{g.beginPath();g.arc(x+a*r,y+b*r*.6,c*r*.55,0,7);g.fill()})}},
 swirls:(g,o,A)=>{g.lineCap='round';for(let i=0;i<A.W_/(o.n||40);i++){const x=A.rx(),y=A.ry(),r=10+A.R()*16;g.strokeStyle=o.c[A.R()*o.c.length|0];g.lineWidth=o.w||4;g.beginPath();for(let k=0;k<=24;k++){const a=k/24*PI*3.2,rr_=r*k/24;g.lineTo(x+Math.cos(a)*rr_,y+Math.sin(a)*rr_*.6)}g.stroke()}},
 staff:(g,o,A)=>{for(let j=0;j<6;j++){const y0=-260+j*230+(j%2)*40;if(Math.abs(y0+20-385)<110)continue;g.strokeStyle=o.c;g.lineWidth=2.5;for(let l=0;l<5;l++){g.beginPath();for(let x=A.xa;x<=A.xb;x+=20)g.lineTo(x,y0+l*10+Math.sin(x/120+j)*8);g.stroke()}
  for(let x=A.xa+40+A.R()*60;x<A.xb;x+=70+A.R()*80){const y=y0+(A.R()*5|0)*10-5+Math.sin(x/120+j)*8;g.fillStyle=o.n[A.R()*o.n.length|0];g.beginPath();g.ellipse(x,y,7,5,-.4,0,7);g.fill();g.fillRect(x+5,y-30,2.5,30)}}},
 sprinkles:(g,o,A)=>{g.globalAlpha=.8;for(let i=0;i<A.W_/(o.n||11);i++){const x=A.rx(),y=A.ry();g.save();g.translate(x,y);g.rotate(A.R()*3.14);g.fillStyle=o.c[A.R()*o.c.length|0];rr(g,-6,-2,12,4.4,2.2);g.fill();g.restore()}g.globalAlpha=1},
 frost:(g,o,A)=>{g.globalAlpha=.85;for(let i=0;i<A.W_/(o.n||40);i++){const x=A.rx(),y=A.ry(),r=26+A.R()*40;g.fillStyle=o.c[A.R()*o.c.length|0];g.beginPath();for(let k=0;k<9;k++){const a=k/9*6.283;g.arc(x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.45,r*.32,0,7)}g.fill()}g.globalAlpha=1},
 rows:(g,o,A)=>{for(let y=YA+20;y<YB;y+=o.s||46){if(y>290&&y<490)continue;g.strokeStyle=o.c;g.lineWidth=12;g.lineCap='round';g.beginPath();for(let x=A.xa;x<=A.xb;x+=30)g.lineTo(x,y+Math.sin(x/90)*4);g.stroke();g.strokeStyle=o.l;g.lineWidth=3;g.beginPath();for(let x=A.xa;x<=A.xb;x+=30)g.lineTo(x,y-5+Math.sin(x/90)*4);g.stroke()}},
 prints:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||90);i++){let x=A.rx(),y=A.ry();const a=A.R()*6.28;for(let s=0;s<4;s++){const px_=x+Math.cos(a)*s*50+(s%2?Math.sin(a)*14:-Math.sin(a)*14),py_=y+Math.sin(a)*s*50+(s%2?-Math.cos(a)*14:Math.cos(a)*14);g.save();g.translate(px_,py_);g.rotate(a+PI/2);g.fillStyle=o.c;g.beginPath();g.ellipse(0,4,8,10,0,0,7);g.fill();[-1,0,1].forEach(k=>{g.beginPath();g.ellipse(k*8,-9+Math.abs(k)*3,3.5,6,k*.4,0,7);g.fill()});g.restore()}}},
 constel:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||110);i++){const x=A.rx(),y=A.ry(),pts=[];for(let k=0;k<5;k++)pts.push([x+(A.R()-.5)*120,y+(A.R()-.5)*70]);g.strokeStyle=o.l;g.lineWidth=2;g.beginPath();pts.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.stroke();pts.forEach(p=>{g.fillStyle=o.c;g.shadowColor=o.c;g.shadowBlur=10;g.beginPath();g.arc(p[0],p[1],3.4,0,7);g.fill()});g.shadowBlur=0}},
 bands:(g,o,A)=>{g.globalCompositeOperation='lighter';for(let i=0;i<A.W_/(o.n||160);i++){const x=A.rx(),y=A.ry(),w=180+A.R()*160,cc=o.c[A.R()*o.c.length|0];g.strokeStyle=rgba(cc,o.a||.22);g.lineWidth=26+A.R()*20;g.lineCap='round';g.beginPath();for(let k=0;k<=10;k++){const u=k/10;g.lineTo(x+u*w,y+Math.sin(u*PI*2+i)*24)}g.stroke()}g.globalCompositeOperation='source-over'},
 hearts:(g,o,A)=>{for(let i=0;i<A.W_/(o.n||40);i++){const x=A.rx(),y=A.ry(),s=3+A.R()*3;g.fillStyle=o.c[A.R()*o.c.length|0];g.beginPath();g.moveTo(x,y+s);g.bezierCurveTo(x-s*2,y-s*.5,x-s,y-s*2,x,y-s*.8);g.bezierCurveTo(x+s,y-s*2,x+s*2,y-s*.5,x,y+s);g.fill()}},
 wavelines:(g,o,A)=>{g.lineJoin='round';for(let i=0;i<A.W_/(o.n||8);i++){const x=A.rx(),y=A.ry(),w=18+A.R()*26;g.strokeStyle=o.c[A.R()*o.c.length|0];g.lineWidth=2.5+A.R()*2;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+w*.3,y-8,x+w*.6,y+8,x+w,y+A.R()*6-3);g.stroke()}}
};
/* ---------- 小路花樣（在小路 clip 內）／邊緣 ---------- */
const PD={
 stones:(g,o,A)=>{for(let x=A.xa+10;x<A.xb;x+=o.s||46){const m=(pathTop(x)+pathBot(x))/2+(A.R()-.5)*40;g.fillStyle=o.c;g.beginPath();g.ellipse(x,m,16+A.R()*6,11+A.R()*4,A.R(),0,7);g.fill();g.strokeStyle=o.l;g.lineWidth=3;g.stroke()}},
 planks:(g,o,A)=>{const w=o.w||34;for(let x=A.xa;x<A.xb;x+=w){g.fillStyle=(x/w|0)%2?o.c:o.c2||o.c;g.fillRect(x,pathTop(x)-6,w-3,pathBot(x)-pathTop(x)+12);g.fillStyle=o.l;g.beginPath();g.arc(x+6,pathTop(x)+14,2.5,0,7);g.arc(x+6,pathBot(x)-14,2.5,0,7);g.fill()}},
 bricks:(g,o,A)=>{const h=o.h||26,w=o.w||52;for(let y=290;y<500;y+=h){const r=(y/h|0);for(let x=A.xa-w+(r%2)*w/2;x<A.xb;x+=w){g.fillStyle=o.c[(A.R()*o.c.length)|0];rr(g,x+2,y+2,w-4,h-4,o.r||5);g.fill();if(o.l){g.strokeStyle=o.l;g.lineWidth=2;g.stroke()}}}},
 piano:(g,o,A)=>{const w=30;for(let x=A.xa-w;x<A.xb;x+=w){const t=pathTop(x)-4,b=pathBot(x)+4;g.fillStyle='#ffffff';g.fillRect(x+1.5,t,w-3,b-t);g.fillStyle='rgba(180,160,220,.6)';g.fillRect(x+1.5,b-12,w-3,8);const k=Math.round(x/w),m=((k%7)+7)%7;if(m!==2&&m!==6){g.fillStyle='#2a2238';rr(g,x+w-9,t,18,(b-t)*.55,4);g.fill()}}},
 stripes:(g,o,A)=>{const w=o.w||28;for(let x=A.xa-200;x<A.xb;x+=w*2){g.fillStyle=o.c;g.beginPath();g.moveTo(x,280);g.lineTo(x+w,280);g.lineTo(x+w+120,500);g.lineTo(x+120,500);g.closePath();g.fill()}},
 glitter:(g,o,A)=>{for(let i=0;i<(A.xb-A.xa)/(o.n||5);i++){const x=A.xa+A.R()*(A.xb-A.xa),y=290+A.R()*200;g.fillStyle=o.c[A.R()*o.c.length|0];if(o.glow){g.shadowColor=g.fillStyle;g.shadowBlur=6}g.beginPath();g.arc(x,y,1.5+A.R()*1.8,0,7);g.fill()}g.shadowBlur=0},
 leaves:(g,o,A)=>{const a2=Object.assign({},A,{rx:()=>A.xa+A.R()*(A.xb-A.xa),ry:()=>290+A.R()*200});GP.leaves(g,Object.assign({n:6},o),a2)},
 maple:(g,o,A)=>{const a2=Object.assign({},A,{rx:()=>A.xa+A.R()*(A.xb-A.xa),ry:()=>290+A.R()*200});GP.maple(g,Object.assign({n:10},o),a2)},
 cobble:(g,o,A)=>{for(let x=A.xa;x<A.xb;x+=22)for(let y=pathTop(x)-4;y<pathBot(x)+4;y+=18){g.fillStyle=o.c[A.R()*o.c.length|0];rr(g,x+((y/18|0)%2)*11+1,y+1,20,16,6);g.fill();if(o.l){g.strokeStyle=o.l;g.lineWidth=1.6;g.stroke()}}},
 choco:(g,o,A)=>{const S=40;for(let x=Math.floor(A.xa/S)*S;x<A.xb;x+=S)for(let y=280;y<500;y+=S){g.fillStyle=o.c;rr(g,x+3,y+3,S-6,S-6,6);g.fill();g.fillStyle=o.l;rr(g,x+6,y+5,S-14,6,3);g.fill()}},
 tracks:(g,o,A)=>{[-22,22].forEach(d=>{for(let x=A.xa;x<A.xb;x+=14){const m=(pathTop(x)+pathBot(x))/2+d+Math.sin(x/200)*10;g.fillStyle=o.c;g.fillRect(x,m-6,9,12)}})},
 ice:(g,o,A)=>{g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=2.5;for(let i=0;i<(A.xb-A.xa)/30;i++){const x=A.xa+A.R()*(A.xb-A.xa),y=300+A.R()*180;g.beginPath();g.moveTo(x,y);g.lineTo(x+10+A.R()*20,y+(A.R()-.5)*20);g.lineTo(x+20+A.R()*25,y+(A.R()-.5)*30);g.stroke()}
  g.fillStyle='rgba(255,255,255,.45)';for(let i=0;i<(A.xb-A.xa)/60;i++){const x=A.xa+A.R()*(A.xb-A.xa),y=310+A.R()*160;g.beginPath();g.ellipse(x,y,26,5,-.3,0,7);g.fill()}},
 rainbow:(g,o,A)=>pathDeco(g,'rainbow',A.xa,A.xb,A.R,A.pal),
 hearts:(g,o,A)=>{const a2=Object.assign({},A,{rx:()=>A.xa+A.R()*(A.xb-A.xa),ry:()=>290+A.R()*200});GP.hearts(g,Object.assign({n:16},o),a2)},
 swirls:(g,o,A)=>{const a2=Object.assign({},A,{W_:A.xb-A.xa,rx:()=>A.xa+A.R()*(A.xb-A.xa),ry:()=>300+A.R()*180});GP.swirls(g,o,a2)},
 clouds:(g,o,A)=>{for(let x=A.xa;x<A.xb;x+=60){const m=(pathTop(x)+pathBot(x))/2;g.fillStyle=o.c;[[0,0,22],[-18,6,15],[18,5,16]].forEach(([a,b,r])=>{g.beginPath();g.arc(x+a+A.R()*10,m+b+(A.R()-.5)*40,r,0,7);g.fill()})}}
};
const PE={
 scallop:(g,o,A)=>{g.fillStyle=o.c;for(let x=A.xa;x<A.xb;x+=16){const t=pathTop(x),b=pathBot(x),d=A.R();g.beginPath();g.arc(x,t,7,PI,0);g.fill();if(o.drip&&d<.3){rr(g,x-3.5,b-4,7,10+A.R()*12,3.5);g.fill()}g.beginPath();g.arc(x,b,6.5,0,PI);g.fill()}},
 glow:(g,o,A)=>{g.save();g.strokeStyle=o.c;g.shadowColor=o.c;g.shadowBlur=12;g.lineWidth=o.w||3;[pathTop,pathBot].forEach(f=>{g.beginPath();for(let x=A.xa;x<=A.xb;x+=20)x===A.xa?g.moveTo(x,f(x)):g.lineTo(x,f(x));g.stroke()});g.restore()},
 stripe:(g,o,A)=>{[pathTop,pathBot].forEach((f,s)=>{for(let x=A.xa;x<A.xb;x+=24){const y=f(x)+(s?3:-3);g.fillStyle=(x/24|0)%2?o.c:o.c2;g.beginPath();g.moveTo(x,y-4);g.lineTo(x+12,y-4);g.lineTo(x+24,y+4);g.lineTo(x+12,y+4);g.closePath();g.fill()}})},
 puffs:(g,o,A)=>{g.fillStyle=o.c;for(let x=A.xa;x<A.xb;x+=22){[pathTop,pathBot].forEach((f,s)=>{g.beginPath();g.arc(x+A.R()*6,f(x)+(s?4:-4),9+A.R()*5,0,7);g.fill()})}},
 dots:(g,o,A)=>{for(let x=A.xa;x<A.xb;x+=o.s||18){[pathTop,pathBot].forEach(f=>{g.fillStyle=o.c2&&(x/(o.s||18)|0)%2?o.c2:o.c;if(o.glow){g.shadowColor=g.fillStyle;g.shadowBlur=8}g.beginPath();g.arc(x,f(x),o.r||4,0,7);g.fill()})}g.shadowBlur=0},
 bulbs:(g,o,A)=>{[pathTop,pathBot].forEach(f=>{g.strokeStyle='#2f6a3a';g.lineWidth=2;g.beginPath();for(let x=A.xa;x<=A.xb;x+=10)g.lineTo(x,f(x)+Math.sin(x/12)*3);g.stroke();for(let x=A.xa;x<A.xb;x+=24){const c=o.c[(x/24|0)%o.c.length];g.fillStyle=c;g.shadowColor=c;g.shadowBlur=10;g.beginPath();g.ellipse(x,f(x)+5,3.5,5,0,0,7);g.fill()}});g.shadowBlur=0},
 rope:(g,o,A)=>{[pathTop,pathBot].forEach(f=>{g.lineWidth=7;g.strokeStyle=o.c;g.beginPath();for(let x=A.xa;x<=A.xb;x+=10)g.lineTo(x,f(x));g.stroke();g.strokeStyle=o.l;g.lineWidth=2;for(let x=A.xa;x<A.xb;x+=9){g.beginPath();g.moveTo(x,f(x)-3);g.lineTo(x+5,f(x)+3);g.stroke()}})},
 tufts:(g,o,A)=>{g.strokeStyle=o.c;g.lineWidth=3;g.lineCap='round';[pathTop,pathBot].forEach((f,s)=>{for(let x=A.xa;x<A.xb;x+=9){const y=f(x)+(s?5:-5)+A.R()*4;g.beginPath();g.moveTo(x-4,y-6);g.lineTo(x,y);g.lineTo(x+4,y-7);g.stroke()}})},
 line:(g,o,A)=>{[pathTop,pathBot].forEach(f=>{g.strokeStyle=o.c;g.lineWidth=o.w||5;g.beginPath();for(let x=A.xa;x<=A.xb;x+=20)g.lineTo(x,f(x));g.stroke()})}
};

/* ---------- 主題資料表 ----------
   kit 每筆：[型別, 權重, 尺寸最小, 尺寸最大, 佔地半徑r, 影子sh, 選項]
   選項：c 色票（tint）、v 色差、gl [高, 光暈大小, 色]（發光暈）、hv [懸浮高度範圍]、yo 固定抬高、ry 'sm' 只小角度轉、sx/sy/sz 範圍、ringed 行星環、ring 1 地面坑 */
const BLOB=(cols,w=1)=>['blob',w,1,1,240,0,{sx:[9,15],sy:[3,5],sz:[6,9],c:cols,y0:-1}];
const TH={
 mushroom:{pal:['#7cc46a','#6ab558','#f4e2b8'],gd:[['grass',{}],['dots',{c:['#ffffff','#ff9ec4','#ffe36a'],n:14}],['blobs',{c:['#4fa848'],r:60,a:.3}]],pd:[['stones',{c:'#e8d4a0',l:'#c9b080'}]],pe:[['tufts',{c:'#5aa848'}]],
  tall:[['mushR',3,.8,1.2,34,30,{ry:'sm'}],['mushB',2,.8,1.1,34,30,{ry:'sm'}],['mushY',1.5,.7,1,30,26,{ry:'sm'}],['mushP',1.5,.7,1,30,26,{ry:'sm'}],['treeMu',2.5,.85,1.2,50,46,{}]],
  low:[['mush',3,.8,1.3,18,14],['flowers',2,.9,1.3,18,0],['glowMush',1.5,.6,1,18,12,{c:['#ff9ec4','#9fe3ff','#ffe36a'],gl:[.8,1.8,'#ffd0f0']}],['stump',1,.8,1.1,22,20],['bush',1.5,.7,1,28,24,{c:['#4fb84a','#5cc85a']}]],
  bg:[BLOB(['#4fa848','#5cb852']),['mushR',1,2.2,3,110,0,{ry:'sm'}],['mushB',1,2,2.8,100,0,{ry:'sm'}],['treeMu',1,1.6,2.2,90,0]],
  hero:[['mushHouse',2,1,1.15,90,80,{ry:'sm'}]],mid:[['mush',8,.7,1.1,18]],TC:['#4fae3c','#5fbf48'],FL:1,PC:['#f4e2b8','#ffffff','#ff9ec4'],
  pk:{tex:'dot',col:'#ffffff',size:.3,add:true,mo:'float',tw:1,multi:['#ffe36a','#ff9ec4','#9fe3ff','#ffffff']},env:['#e8fff0','#fff4dc',1,30,70,'#5cbf4a','#9fd88a',.92],gate:['#ff5a5a','#fff1d8','#ffd23f'],gtop:'mush'},
 bamboo:{pal:['#8fcf6e','#7fbf5e','#e8dcb0'],gd:[['grass',{}],['leaves',{c:['#6fbf4a','#a8e07a','#5aa83a'],n:9}]],pd:[['stones',{c:'#c9c4b0',l:'#a8a490',s:40}]],pe:[['tufts',{c:'#62b84a'}]],
  tall:[['bambooCl',5,.8,1.25,30,24],['lantern',1.2,.9,1.1,18,12,{ry:'sm',gl:[2.05,2.4,'#ff8a4a']}],['stoneLantern',1,.9,1.2,20,16,{ry:'sm',gl:[1.78,1.6,'#ffe27a']}],['rock2',1,.8,1.3,34,30,{c:['#a8b4a0','#98a890']}]],
  low:[['bambooSh',3,.8,1.3,16,10],['bush',2,.6,1,26,22,{c:['#5cbf4a','#6ccc50']}],['rock',1.5,.5,.9,22,20,{c:['#a8b4a0','#b8c4b0']}],['panda',.5,.8,1,26,22,{ry:'sm'}]],
  bg:[BLOB(['#5aa848','#6ab858']),['bambooCl',2,1.8,2.6,80,0],['pagoda',.6,1.4,1.8,140,0,{ry:'sm'}]],
  hero:[['pagoda',1,1,1.1,80,70,{ry:'sm'}],['archBridge',1,1,1,70,0,{ry:0}]],mid:[['lantern',3,.85,1,18,{ry:'sm',gl:[2.05,2.2,'#ff8a4a']}]],TC:['#5aae3c','#6abf48'],PC:['#c9c4b0','#e8e0c8'],
  pk:{tex:'leaf',col:'#ffffff',size:.55,add:false,mo:'fall',sw:1},env:['#e8fff0','#fff8e0',1,30,70,'#4f9a3a','#a8d88a',.92],gate:['#62b84a','#ff4a4a','#ffd23f'],gtop:'lantern',gg:'#ff8a4a'},
 sakura:{pal:['#f6c9d8','#ecb4c8','#fff2f6'],gd:[['leaves',{c:['#ff9fc0','#ffffff','#ffc0d6'],n:4,petal:1}],['blobs',{c:['#ffb0c8'],r:60,a:.35}]],pd:[['leaves',{c:['#ff9fc0','#ffc0d6'],petal:1}],['stones',{c:'#e8d8d0',l:'#c8b0a8',s:50}]],pe:[['dots',{c:'#ffffff',c2:'#ffb0c8',r:4}]],
  tall:[['treeSk',4,.85,1.2,50,46,{}],['treeSk2',3,.85,1.15,50,46,{}],['stoneLantern',1,.9,1.15,20,16,{ry:'sm',gl:[1.78,1.6,'#ffe27a']}],['lantern',.8,.9,1.1,18,12,{ry:'sm',gl:[2.05,2.2,'#ff8a8a']}]],
  low:[['petalPile',3,.7,1.2,26,0],['flowers',2,.9,1.2,18,0],['bush',2,.6,1,26,22,{c:['#ffb0c8','#ffd0e0','#8fcf6e']}],['rock',1,.5,.8,22,20,{c:['#c8c0c8']}]],
  bg:[BLOB(['#ffb0c8','#f6a8c0','#ffd0e0']),['treeSk',2,1.6,2.3,90,0],['torii',.5,1.4,1.7,130,0,{ry:'sm'}]],
  hero:[['torii',2,1,1.1,90,0,{ry:0}]],mid:[['petalPile',6,.6,1,22]],FL:1,TC:['#8fcf6e','#a8dc80'],PC:['#ffffff','#ffd0e0','#e8d8d0'],
  pk:{tex:'petal',col:'#ffffff',size:.45,add:false,mo:'fall',sw:1,vy:.7,multi:['#ffb0c8','#ff9fc0','#ffffff']},env:['#fff0f6','#fff4ec',1,30,70,'#f09ab8','#ffd0e0',.92],gate:['#ff4a3a','#ffd0e0','#ffffff'],gtop:'flower'},
 autumn:{pal:['#e8a35a','#d8904a','#f6dca8'],gd:[['maple',{c:['#e0452e','#ff8a2a','#ffd04a','#c8642a'],n:6}],['blobs',{c:['#c87a3a'],r:50,a:.3}]],pd:[['maple',{c:['#e0452e','#ff8a2a','#ffd04a']}]],pe:[['dots',{c:'#c8803a',r:4.5}]],
  tall:[['treeMp',3,.85,1.2,50,46,{}],['treeMp2',2.5,.85,1.2,50,46,{}],['treeMp3',2,.85,1.15,50,46,{}],['haybale',1,.9,1.1,28,26,{ry:'sm'}]],
  low:[['leafPile',3,.7,1.2,28,0],['mush',2,.8,1.2,18,14],['stump',1.5,.8,1.1,22,20],['pumpkin',1,.5,.7,20,16,{ry:'sm'}]],
  bg:[BLOB(['#d8803a','#e89a4a','#c86a2a']),['treeMp',2,1.6,2.3,90,0],['treeMp2',1,1.6,2.2,90,0]],
  hero:[['acornHouse',2,1,1.1,80,70,{ry:'sm'}]],mid:[['leafPile',6,.6,1,24]],TC:['#c8a04a','#b8903a'],PC:['#c8803a','#e8b870','#a06a3a'],
  pk:{tex:'maple',col:'#ffffff',size:.55,add:false,mo:'fall',sw:1,vy:.8,multi:['#e0452e','#ff8a2a','#ffd04a']},env:['#fff4e0','#ffe8c8',1,30,70,'#d8803a','#f2c08a',.92],gate:['#c8642a','#ffd04a','#e0452e'],gtop:'maple'},
 jungle:{pal:['#4fa64a','#43963f','#c9b480'],gd:[['grass',{c:'#3a8a38'}],['leaves',{c:['#2f8a3a','#6fcf5a'],n:8}],['dots',{c:['#ff5a7a','#ffd23f'],n:40,r:3}]],pd:[['stones',{c:'#a89a70',l:'#7a6a48',s:44}]],pe:[['tufts',{c:'#2f8a3a'}]],
  tall:[['palm',3,.85,1.2,36,30],['treeJg',3,.9,1.25,50,46,{}],['fern',2,1,1.5,30,22],['totem',.6,.9,1.05,24,20,{ry:'sm'}]],
  low:[['fern',3,.6,1,24,18],['hibis',2.5,.8,1.2,16,0,{ry:'sm'}],['bush',2,.7,1.1,28,24,{c:['#2f9a48','#3fae4a']}],['rock',1,.5,.9,22,20,{c:['#8a9a80']}]],
  bg:[BLOB(['#2f8a3a','#3a9a42','#2a7a32']),['treeJg',2,1.7,2.4,90,0],['palm',1,1.8,2.4,70,0]],
  hero:[['totem',1,1.1,1.25,40,30,{ry:'sm'}],['hutJ',1,1,1.1,60,50,{ry:'sm'}]],mid:[['fern',6,.5,.8,20]],TC:['#3a9a38','#2f8a30'],PC:['#a89a70','#c9b480'],
  pk:{tex:'dot',col:'#e8ff8a',size:.26,add:true,mo:'float',tw:1},env:['#e0fff0','#fff8e0',.97,28,66,'#2f8a3a','#7fc87a',.92],gate:['#3fae4a','#ff8a3d','#ffd23f'],gtop:'leaf'},
 swamp:{pal:['#6f9e5a','#5f8e4a','#a8a070'],gd:[['puddles',{c:'#4a7a5a',l:'rgba(200,255,220,.5)',n:40}],['grass',{c:'#4f7f3a'}],['dots',{c:['#c8e87a'],n:20}]],pd:[['planks',{c:'#a8823a',c2:'#987232',l:'#6e4a22',w:32}]],pe:[['tufts',{c:'#4f7f3a'}]],
  tall:[['willow',3,.85,1.2,46,42],['reeds',3,.9,1.4,24,16],['logM',1,.9,1.2,30,26,{ry:'any'}],['rock2',1,.8,1.2,34,30,{c:['#7a8a6a','#6a7a5a']}]],
  low:[['reeds',3,.7,1.1,20,14],['lily',2,.8,1.2,18,0],['glowMush',1,.5,.8,16,12,{c:['#c8ff7a','#7affd8'],gl:[.8,1.6,'#c8ff7a']}],['bush',1.5,.7,1,26,22,{c:['#4f7f3a','#5a8f42']}]],
  bg:[BLOB(['#4f7f3a','#5a8f42']),['willow',2,1.6,2.2,90,0]],
  hero:[['stiltHut',2,1,1.15,70,60,{ry:'sm'}]],pools:{mat:'waterS',big:1,small:7},TC:['#4f7f3a','#5f8f4a'],PC:['#8a8a6a','#a8a070'],
  pk:{tex:'dot',col:'#d8ff7a',size:.3,add:true,mo:'float',tw:1},env:['#e0f0d8','#f0f8e0',.95,28,64,'#4f7f3a','#9fbf8a',.8],gate:['#5f8e4a','#c8e87a','#7affd8'],gtop:'leaf'},
 canyon:{pal:['#d9824f','#c9723f','#f2c08a'],gd:[['ripples',{c:'rgba(160,80,40,.45)',n:40}],['cracks',{c:'#a85a32',n:40,w:4}],['dots',{c:['#a85a32'],n:10,r:2}]],pd:[['stones',{c:'#e8a870',l:'#c08050',s:50}]],pe:[['dots',{c:'#b8663a',r:5,s:22}]],
  tall:[['spire',3,.8,1.3,36,32],['cac1',2,.8,1.2,30,28],['cac2',1.5,.8,1.1,28,26],['rock2',2,.9,1.5,36,34,{c:['#c9643c','#d9784a','#b8582f']}],['tipi',.8,.9,1.05,34,30,{ry:'sm'}]],
  low:[['rock',3,.5,1,24,22,{c:['#c9643c','#d98050']}],['cacBall',2,.7,1,22,20],['blob',1,1,1,40,0,{sx:[1.5,2.6],sy:[.4,.7],sz:[1,1.6],c:['#e09a60'],y0:-.15}]],
  bg:[['mesa',2,.9,1.4,180,0,{c:['#ffb08a','#ff9a70']}],['arch',1,1.2,1.6,170,0,{ry:'sm',c:['#d9703c','#e0804a']}],['spire',1,2.2,3,100,0]],
  hero:[['tipi',2,1.1,1.25,50,40,{ry:'sm'}]],TC:['#c9a24e','#b8913f'],PC:['#c9643c','#e8a870'],
  pk:{tex:'dot',col:'#f0a870',size:.3,add:false,mo:'wind'},env:['#fff0e0','#ffd8b0',1,30,70,'#c9643c','#f2b08a',.85],gate:['#c9643c','#ffd23f','#45a8ff'],gtop:'feather'},
 savanna:{pal:['#d8c26a','#c8b25a','#f2e2a0'],gd:[['grass',{c:'#b8a04a',n:2.5}],['blobs',{c:['#a8b04a','#c8a04a'],r:60,a:.3}],['dots',{c:['#ffffff','#ffd23f'],n:30}]],pd:[['stones',{c:'#e0c890',l:'#b89a60',s:52}]],pe:[['tufts',{c:'#a8903a'}]],
  tall:[['acacia',4,.85,1.25,56,50],['termite',1.5,.8,1.2,24,22],['rock2',1.5,.9,1.4,36,34,{c:['#c8a878','#b89868']}],['baobab',.6,.8,1,46,40,{ry:'sm'}]],
  low:[['tuft',4,1.6,2.6,10,0,{c:['#c8b04a','#d8c060','#b8a040']}],['bush',2,.6,1,26,22,{c:['#9aa83a','#8a9a3a']}],['rock',1.5,.5,.9,22,20,{c:['#c8a878']}]],
  bg:[BLOB(['#c8b25a','#b8a24a']),['acacia',2,1.6,2.3,110,0],['rock2',1,3,4.5,140,0,{c:['#b89868']}]],
  hero:[['baobab',1,1.1,1.25,60,50,{ry:'sm'}],['hutS',1,1,1.1,60,50,{ry:'sm'}]],TC:['#c8b04a','#b8a040','#d8c060'],PC:['#c8a878','#e0c890'],
  pk:{tex:'dot',col:'#fff0a0',size:.28,add:false,mo:'float',sw:1},env:['#fff8e0','#ffe8b0',1,32,74,'#b8a24a','#f2e2a0',.92],gate:['#c8a04a','#ff8a3d','#62b84a'],gtop:'sun'},
 beach:{pal:['#f5e2a8','#e8d090','#fff4d8'],gd:[['ripples',{c:'rgba(210,170,100,.5)'}],['dots',{c:['#ffd0c0','#ffffff','#f7c8e0'],n:16,r:2.4}]],pd:[['planks',{c:'#d9b07a',c2:'#cfa66e',l:'#a8823a',w:30}]],pe:[['dots',{c:'#ffffff',r:3.5}]],
  tall:[['palm',4,.9,1.25,36,30],['umbrella',1.5,.9,1.1,30,26,{ry:'sm'}],['surf',1,.9,1.1,14,10,{ry:'sm'}],['sandcastle',.5,.6,.8,40,34,{ry:'sm'}]],
  low:[['shell',2,.7,1.1,18,12,{c:['#ffd0c0','#ffe8d8','#f0c8f0','#ffffff']}],['starfish',2,.8,1.2,18,0,{c:['#ff8a5a','#ffb03f','#ff7aa8']}],['beachBall',1.5,.8,1.1,16,14],['conch',1,.8,1.1,18,12]],
  bg:[['palm',2,1.8,2.4,70,0],['island',1,1.8,2.4,110,0,{hv:[2,4]}]],
  hero:[['sandcastle',2,1.1,1.3,60,50,{ry:'sm'}]],pools:{mat:'water',big:1,small:0},mid:[['starfish',8,.8,1.2,18,{c:['#ff8a5a','#ffb03f','#ff7aa8']}]],TC:null,PC:['#ffffff','#ffd0c0','#f4e4c0'],
  pk:{tex:'dot',col:'#ffffff',size:.24,add:true,mo:'float',tw:1},env:['#eafaff','#fff8e8',1,32,74,'#3fb8d8','#9fe3ff',.92],gate:['#45c8ff','#ffffff','#ff7a5a'],gtop:'shell'},
 glacier:{pal:['#cfe9f7','#b8d8ee','#f4fbff'],gd:[['blobs',{c:['#9cc8ea'],r:70,a:.25}],['drifts',{}],['cracks',{c:'rgba(150,190,230,.5)',n:50,w:3}],['dots',{c:['#ffffff'],n:12,r:1.8}]],pd:[['ice',{}]],pe:[['glow',{c:'#bfefff',w:3}]],
  tall:[['iceberg',3,.8,1.3,36,30],['pine',2,.85,1.2,42,40],['crystal',2,1,1.5,24,18,{c:['#bfe9ff','#9fe3ff','#e8f8ff'],gl:[.9,1.8,'#bfefff']}],['snowpile',1.5,.9,1.3,34,20]],
  low:[['snowpile',3,.6,1,28,18],['crystal',2,.6,1,18,14,{c:['#bfe9ff','#9fe3ff'],gl:[.9,1.4,'#bfefff']}],['penguin',1.2,.8,1.1,16,14,{ry:'sm'}],['rock',1,.5,.9,22,20,{c:['#cfe3f7']}]],
  bg:[['mountain',2,1,1.5,190,0],['iceberg',2,2.4,3.4,120,0]],
  hero:[['igloo',2,1,1.15,60,50,{ry:'sm'}]],mid:[['penguin',3,.8,1,16,{ry:'sm'}]],TC:null,PC:['#ffffff','#cfe3f7'],
  pk:{tex:'snow',col:'#ffffff',size:.4,add:false,mo:'fall',sw:1,vy:1.5},env:['#e8f4ff','#f0f8ff',.94,30,72,'#b8d8ee','#e8f4ff',.92],gate:['#9fd8ff','#ffffff','#45a8ff'],gtop:'crystal',gg:'#bfefff'},
 aurora:{pal:['#b9c6ec','#a6b4de','#e4ecff'],gd:[['bands',{c:['#5affb0','#a07aff','#5ad0ff'],a:.28,n:150}],['drifts',{c:'rgba(120,140,200,.3)'}],['stars',{n:16}]],pd:[['glitter',{c:['#7af0d8','#c8a8ff','#ffffff'],n:7,glow:1}]],pe:[['glow',{c:'#7af0d8'}]],
  tall:[['pine',4,.85,1.25,42,40],['crystal',2,1,1.5,24,18,{c:['#7af0d8','#c8a8ff','#9fe3ff'],gl:[.9,2,'#9fffe8']}],['snowpile',1.5,.9,1.3,34,20]],
  low:[['snowpile',3,.6,1,28,18],['crystal',2,.6,1,18,14,{c:['#7af0d8','#c8a8ff'],gl:[.9,1.4,'#9fffe8']}],['penguin',1,.8,1,16,14,{ry:'sm'}]],
  bg:[['mountain',2,1,1.5,190,0,{c:['#c8d0ff']}],['pine',2,1.6,2.2,70,0]],
  hero:[['aurora',4,1.1,1.3,0,0,{ry:'sm',hv:[0,.3],r:1,back:195}],['igloo',1,1,1.1,60,50,{ry:'sm'}]],TC:null,PC:['#ffffff','#c8d6f4'],gs:1,
  pk:{tex:'star',col:'#ffffff',size:.38,add:true,mo:'float',tw:1,multi:['#7af0d8','#a07aff','#5ad0ff','#ffffff']},env:['#b8c8ff','#d8e0ff',.88,28,66,'#4a5a9a','#8a9ad8',.3],gate:['#5a6ab0','#7af0d8','#c8a8ff'],gtop:'star',gg:'#9fffe8'},
 storm:{pal:['#7d8aa6','#6d7a96','#a8b4c8'],gd:[['puddles',{c:'#5a6a8a',l:'rgba(220,235,255,.6)',n:30}],['cracks',{c:'#5a6680',n:40,w:4,glow:'#ffe14a'}],['grass',{c:'#5a6a80',n:5}]],pd:[['cobble',{c:['#9aa6b8','#8a96a8','#a8b4c4'],l:'#6a7690'}]],pe:[['dots',{c:'#ffe14a',r:3,glow:1,s:26}]],
  tall:[['rod',2,.9,1.15,20,14,{gl:[4.35,2.6,'#ffe14a']}],['windmill',1.5,.9,1.1,40,36,{ry:'sm',c:['#c8d0e0']}],['rock2',2,.9,1.4,36,34,{c:['#6a7690','#7a86a0']}],['stormCloud',2,.8,1.2,40,30,{yo:[4,5.5]}]],
  low:[['rock',3,.5,1,24,22,{c:['#7a86a0','#8a96b0']}],['tuft',2,1,1.6,10,0,{c:['#5a7a6a','#6a8a7a']}],['bush',1.5,.6,1,26,22,{c:['#5a7a6a']}]],
  bg:[['darkMount',2,.9,1.4,190,0,{c:['#8a96b8','#7a86a8']}],['stormCloud',2,2,3,120,0,{yo:[6,9]}]],
  hero:[['stormTower',2,1,1.1,60,50,{ry:'sm',gl:[7.7,4.5,'#fff38a']}]],TC:['#5a7a6a','#6a8a7a'],PC:['#9aa6b8','#7a86a0'],
  pk:{tex:'rain',col:'#d8e8ff',size:.5,add:false,mo:'fall',vy:9},env:['#c8d4ec','#dde4f4',.86,26,62,'#5a6680','#9aa6c0',.7],gate:['#6a7690','#ffe14a','#7ad0ff'],gtop:'bolt',gg:'#ffe14a'},
 moon:{pal:['#c9cbd6','#b4b6c4','#e4e6ee'],gd:[['craters',{c:'#b0b2c0',l:'#e8eaf2',n:30}],['dots',{c:['#a0a2b0','#ffffff'],n:10,r:2}]],pd:[['tracks',{c:'rgba(140,142,160,.6)'}]],pe:[['dots',{c:'#ffd23f',c2:'#45a8ff',r:4,glow:1,s:30}]],
  tall:[['crater',3,1,1.8,40,0,{c:['#b8bac8','#a8aab8'],ring:1}],['rock2',2,.8,1.3,34,30,{c:['#9a9cac','#8a8c9c']}],['rocket',1,.9,1.1,40,36,{ry:0}],['flagM',1,.9,1.1,16,12,{ry:'sm'}],['rover',1,.9,1.1,30,28,{ry:'sm'}]],
  low:[['crater',3,.8,1.3,34,0,{c:['#b8bac8','#a8aab8'],ring:1}],['rock',3,.5,.9,24,22,{c:['#9a9cac','#aaacbc']}]],
  bg:[['planet',2,4,7,200,0,{hv:[3,7],c:['#6ab0ff','#7fd0ff','#9fe3a0'],ringed:1}],['rock2',1,3,5,150,0,{c:['#8a8c9c']}]],
  hero:[['moonDome',2,1,1.15,70,60,{ry:'sm'}]],mid:[['crater',6,1,1.6,50,{c:['#b8bac8'],ring:1}],['asteroid',8,.6,1.2,0,{hvAll:[2.6,5],c:['#a0a2b0','#8a8c9c'],clear:false}]],TC:null,PC:['#a0a2b0','#e4e6ee'],gs:1,ringC:'rgba(120,122,140,.85)',
  pk:{tex:'star',col:'#fff8e0',size:.42,add:true,mo:'float',tw:1},env:['#c8d0ff','#e8ecff',1,30,70,'#2a3050','#4a5070',0],gate:['#9aa6b8','#ffd23f','#45a8ff'],gtop:'moon',gg:'#fff4c2'},
 mars:{pal:['#c9643c','#b8582f','#e08a5a'],gd:[['ripples',{c:'rgba(140,50,20,.4)',n:40}],['craters',{c:'#b0502a',l:'#e8804a',n:60}],['dots',{c:['#8a3a1a','#e8a070'],n:10}]],pd:[['tracks',{c:'rgba(150,60,30,.55)'}]],pe:[['dots',{c:'#ffd23f',r:3.5,glow:1,s:30}]],
  tall:[['spire',3,.8,1.2,36,32,{c:['#ff9a7a','#e0805a']}],['rock2',2,.9,1.4,36,34,{c:['#a8482a','#c0583a']}],['crater',2,1,1.6,40,0,{c:['#b8582f'],ring:1}],['rover',1,.9,1.1,30,28,{ry:'sm'}],['flagM',.6,.9,1.1,16,12,{ry:'sm'}]],
  low:[['rock',3,.5,1,24,22,{c:['#a8482a','#c0583a']}],['crater',2,.8,1.2,34,0,{c:['#b8582f'],ring:1}],['crystal',1,.6,1,18,14,{c:['#ff8a5a','#ffb08a'],gl:[.9,1.4,'#ffb08a']}]],
  bg:[['mesa',2,1,1.4,180,0,{c:['#ff9a7a']}],['planet',1,3,5,180,0,{hv:[4,7],c:['#ffd8b0','#c8b0ff']}]],
  hero:[['marsBase',1,1,1,110,90,{ry:'sm'}]],TC:null,PC:['#a8482a','#e08a5a'],ringC:'rgba(110,40,20,.8)',
  pk:{tex:'dot',col:'#ffb08a',size:.3,add:false,mo:'wind'},env:['#ffd8c8','#ffc8a0',1,28,66,'#a8482a','#e08a5a',.4],gate:['#a8482a','#ffd8b0','#45a8ff'],gtop:'planet'},
 saturn:{pal:['#b9a2e0','#a890d0','#e0d4f8'],gd:[['bands',{c:['#ffe8c0','#ffb89a','#c8a8ff'],a:.3,n:120}],['stars',{n:6}]],pd:[['glitter',{c:['#ffe8c0','#ffffff','#ffb89a'],n:6,glow:1}]],pe:[['glow',{c:'#ffe8c0'}]],
  tall:[['crystal',3,1,1.5,24,18,{c:['#c8a8ff','#ffb89a','#ffe8c0'],gl:[.9,2,'#ffd8f0']}],['orbLamp',1.5,.9,1.1,18,14,{gl:[2.05,2.4,'#e8d8ff']}],['rock2',2,.8,1.3,34,30,{c:['#8a78c0','#9a88d0']}],['planet',1,.7,1.1,40,0,{hv:[2.4,4],c:['#ffb89a','#ffe8c0','#9fe3ff']}]],
  low:[['crater',2,.8,1.3,34,0,{c:['#a890d0'],ring:1}],['rock',2,.5,.9,24,22,{c:['#8a78c0']}],['crystal',2,.6,1,18,14,{c:['#c8a8ff','#ffb89a'],gl:[.9,1.4,'#ffd8f0']}]],
  bg:[['planet',3,4,7,200,0,{hv:[3,7],c:['#ffd8a0','#ffb89a','#e8c8ff'],ringed:1}]],
  hero:[['ringArc',2,1,1.15,80,0,{ry:'sm'}]],mid:[['asteroid',10,.6,1.3,0,{hvAll:[2.6,5],c:['#a898d8','#c8b8ff'],clear:false}]],TC:null,PC:['#c8a8ff','#ffe8c0'],gs:1,ringC:'rgba(80,60,130,.8)',
  pk:{tex:'star',col:'#ffffff',size:.42,add:true,mo:'float',tw:1,multi:['#ffe8c0','#ffb89a','#c8a8ff']},env:['#c8b8ff','#e0d0ff',.95,30,70,'#3a2a6a','#6a5aa0',0],gate:['#8a78c0','#ffe8c0','#ffb89a'],gtop:'planet',gg:'#ffe8c0'},
 nebula:{pal:['#3b2a6e','#30225e','#5a4a9a'],gd:[['blobs',{c:['#ff5ad0','#5a8aff','#a05aff','#5affd8'],r:90,a:.32,n:22}],['stars',{n:3}]],pd:[['glitter',{c:['#ff9ae8','#9ad0ff','#ffffff'],n:5,glow:1}]],pe:[['glow',{c:'#ff7ad0'}]],
  tall:[['cluster',3,.9,1.4,30,22,{c:['#ff8fe0','#7ffcff','#c8a0ff'],gl:[1.4,2.6,'#ffb0f0']}],['glowOrb',1.5,.8,1.2,30,0,{hv:[2,3.5],c:['#ff9ae8','#9ad0ff','#c8a8ff'],gl:[0,3,'#ffb0f0']}],['rock2',2,.8,1.3,34,30,{c:['#2a1f5a','#3a2a6e']}],['planet',1,.7,1.1,40,0,{hv:[2.4,4],c:['#ff8fb1','#7fd0ff','#c7b6ee']}]],
  low:[['crystal',3,.6,1,18,14,{c:['#ff8fe0','#7ffcff','#c8a0ff'],gl:[.9,1.6,'#ffb0f0']}],['glowMush',2,.6,.9,18,12,{c:['#ff8fe0','#7ffcff'],gl:[.6,1.5,'#ffb0f0']}],['rock',1.5,.5,.9,24,20,{c:['#2a1f5a']}]],
  bg:[['planet',2,4,7,200,0,{hv:[3,7],c:['#ff8fb1','#7fd0ff','#c7b6ee'],ringed:1}],['cluster',1,3,4.5,160,0,{c:['#ff8fe0','#7ffcff'],gl:[1.4,2.4,'#ffb0f0']}]],
  hero:[['portal',2,1,1.1,70,60,{ry:'sm',gl:[2.6,5,'#c08aff']}]],TC:null,PC:['#5a4a9a','#ff8fe0','#7ffcff'],gs:1,glowG:1,
  pk:{tex:'star',col:'#ffffff',size:.4,add:true,mo:'float',tw:1,multi:['#ff9ae8','#9ad0ff','#c8a8ff','#ffffff']},env:['#b8a8ff','#d0c0ff',.86,26,62,'#2a1f50','#4a3a80',0],gate:['#5a4a9a','#ff8fe0','#7ffcff'],gtop:'crystal',gg:'#ffb0f0'},
 dino:{pal:['#9cbf5e','#8aae4e','#d8c890'],gd:[['grass',{c:'#7a9e3e'}],['prints',{c:'rgba(90,110,40,.45)',n:120}],['blobs',{c:['#7a9a3a'],r:60,a:.3}]],pd:[['stones',{c:'#c8b880',l:'#a09060',s:46}]],pe:[['tufts',{c:'#7a9e3e'}]],
  tall:[['treeDn',2.5,.9,1.25,50,46,{}],['palm',2,.9,1.3,36,30],['cycad',2,.9,1.3,30,26],['fern',2,1,1.5,30,22],['cone',.8,.6,.9,50,0,{glow:60}]],
  low:[['fern',3,.6,1,24,18],['bone',1.5,.8,1.2,22,0,{ry:'any'}],['rock',2,.5,1,24,22,{c:['#9a9a80','#aaaa90']}],['bush',1.5,.7,1,28,24,{c:['#6a9a3a']}]],
  bg:[['bigVolc',1.5,.8,1.2,200,0],BLOB(['#7a9a3a','#6a8a3a']),['treeDn',1,1.6,2.3,90,0]],
  hero:[['dinoTop',2,1,1.1,80,70,{ry:'sm'}]],mid:[['bone',4,.7,1,22,{ry:'any'}]],TC:['#7a9e3e','#8aae4e'],PC:['#c8b880','#a09060'],
  pk:{tex:'leaf',col:'#ffffff',size:.5,add:false,mo:'fall',sw:1},env:['#f0ffe0','#fff4d8',1,30,70,'#6a8a3a','#b8d08a',.85],gate:['#7a9e3e','#fff6e4','#ff8a3d'],gtop:'bone'},
 temple:{pal:['#d8c39a','#c8b38a','#f2e6c8'],gd:[['tiles',{s:110,c:['#d8c39a','#d0bb92','#e0cba4'],l:'rgba(150,120,80,.45)',r:6,moss:'rgba(110,150,80,.45)'}],['cracks',{c:'rgba(140,110,70,.5)',n:60,w:2.5}]],pd:[['bricks',{c:['#f2e6c8','#eadcb8','#f8f0d8'],l:'rgba(170,140,100,.6)',w:60,h:30}]],pe:[['line',{c:'#c9a24e',w:6}]],
  tall:[['pillar',3,.9,1.1,26,22],['pillarB',2,.9,1.1,30,26,{ry:'any'}],['urn',1.5,.9,1.2,16,14],['lionSt',.8,.9,1.05,30,28,{ry:'sm'}],['treeA',1,.85,1.1,50,46,{}]],
  low:[['urn',2,.6,.9,14,12],['rock',2,.5,.9,22,20,{c:['#d8ccb0','#c8bca0']}],['bush',2,.6,1,26,22,{c:['#7fbf5a','#8fcf6a']}],['flowers',1,.9,1.2,16,0]],
  bg:[['pillar',2,1.6,2.2,60,0],BLOB(['#c8b38a','#d8c39a']),['templeFront',.5,1.3,1.6,170,0,{ry:'sm'}]],
  hero:[['templeFront',1,1,1,110,90,{ry:0}],['lionSt',2,1.1,1.25,40,36,{ry:'sm'}]],TC:['#8fbf5a','#7aae4a'],PC:['#e8dcc0','#c9a24e'],
  pk:{tex:'dot',col:'#fff0b0',size:.26,add:true,mo:'float',tw:1},env:['#fff8e8','#fff0d0',1,30,72,'#c8b38a','#f2e6c8',.92],gate:['#e8dcc0','#ffd23f','#45a8ff'],gtop:'sun'},
 pyramid:{pal:['#e9c77a','#d9b76a','#f6e2a8'],gd:[['ripples',{c:'rgba(200,150,70,.5)'}],['dots',{c:['#c9a05a'],n:9,r:2}]],pd:[['bricks',{c:['#ffd870','#ffcc5a','#ffe08a'],l:'rgba(180,130,40,.6)',w:56,h:28}]],pe:[['stripe',{c:'#2f5fb0',c2:'#ffd23f'}]],
  tall:[['obelisk',2,.9,1.15,22,18],['palm',2,.9,1.2,36,30],['pyrBig',1,.35,.5,60,0],['urn',1.5,.9,1.2,16,14],['cac2',1,.8,1.1,28,26]],
  low:[['rock',2,.5,1,24,22,{c:['#d9ae70','#c99a5a']}],['urn',2,.6,.9,14,12],['blob',1.5,1,1,40,0,{sx:[1.5,2.6],sy:[.4,.7],sz:[1,1.6],c:['#f2d08a'],y0:-.15}],['cacBall',1,.7,1,22,20]],
  bg:[['pyrBig',3,1.6,2.6,200,0],['palm',1,1.8,2.4,70,0]],
  hero:[['sphinx',1,1,1,100,80,{ry:0}],['pyrBig',1,.8,.9,100,0,{ry:0}]],TC:null,PC:['#ffd870','#c99a5a'],
  pk:{tex:'dot',col:'#f6d888',size:.28,add:false,mo:'wind'},env:['#fff4d8','#ffe8b8',1,32,74,'#e0b860','#f6e2a8',.85],gate:['#ffd23f','#2f5fb0','#ffffff'],gtop:'sun',gg:'#ffe36a'},
 pirate:{pal:['#e8d5a2','#d8c592','#f4e8c8'],gd:[['ripples',{c:'rgba(190,160,100,.5)'}],['dots',{c:['#ffffff','#ffd0c0'],n:20}]],pd:[['planks',{c:'#b07a45',c2:'#a06a3a',l:'#6e4a22',w:34}]],pe:[['rope',{c:'#d9b07a',l:'#a8823a'}]],
  tall:[['palm',3,.9,1.25,36,30],['barrel',2,.8,1.1,20,18],['cannon',1,.9,1.1,28,24,{ry:'sm'}],['anchor',1,.9,1.1,24,18,{ry:'sm'}],['flagP',1,.9,1.1,16,12,{ry:'sm'}],['crate',1.5,.8,1.1,28,28,{ry:'sm'}]],
  low:[['chest',1,.8,1,26,24,{ry:'sm'}],['barrel',2,.5,.7,16,14],['shell',2,.7,1.1,18,12,{c:['#ffd0c0','#ffffff']}],['starfish',1.5,.8,1.2,18,0,{c:['#ff8a5a','#ffb03f']}]],
  bg:[['ship',1,1.1,1.4,260,0,{ry:'sm'}],['palm',2,1.8,2.4,70,0]],
  hero:[['ship',1,1.05,1.15,150,0,{ry:.15}],['chest',2,1.2,1.4,30,28,{ry:'sm'}]],pools:{mat:'water',big:1,small:0},mid:[['barrel',3,.6,.8,16]],TC:null,PC:['#ffffff','#d9b07a'],
  pk:{tex:'feather',col:'#ffffff',size:.5,add:false,mo:'fall',sw:1,vy:.6,multi:['#3fc45a','#ff5a5a','#ffd23f','#45a8ff']},env:['#eafaff','#fff4e0',1,32,74,'#3fb8d8','#9fe3ff',.92],gate:['#8a5a2b','#ffd23f','#ff4a4a'],gtop:'star'},
 haunted:{pal:['#4b3f63','#3f3456','#6a5a84'],gd:[['blobs',{c:['#7affd8','#a07aff'],r:60,a:.16,n:40}],['cracks',{c:'#2f2642',n:40,w:4}],['grass',{c:'#3a3050',n:6}]],pd:[['cobble',{c:['#7a6a94','#6a5a84','#8a7aa4'],l:'#3a2f50'}]],pe:[['dots',{c:'#ffb03a',r:3.5,glow:1,s:30}]],
  tall:[['deadTree',3,.9,1.3,30,26],['tomb',2,.8,1.1,18,14,{ry:'sm'}],['jackO',1.5,.8,1.1,18,14,{ry:'sm',gl:[.8,2,'#ffb03a']}],['ghost',1.5,.8,1.1,0,0,{hv:[1.2,2.6],ry:'sm'}],['glowMush',1,1,1.4,20,14,{c:['#7affd8','#c8a8ff'],gl:[.8,2,'#7affd8']}]],
  low:[['tomb',2,.6,.9,16,12,{ry:'sm'}],['pumpkin',2,.5,.8,18,14,{ry:'sm'}],['rock',2,.5,.9,22,20,{c:['#5a4f70','#6a5f80']}],['glowMush',1.5,.6,.9,16,12,{c:['#7affd8','#c8a8ff'],gl:[.6,1.4,'#7affd8']}]],
  bg:[['deadTree',2,1.6,2.4,70,0],['castle',.5,1.4,1.8,200,0,{ry:'sm'}],['darkMount',1,.8,1.2,190,0,{c:['#6a5a8a']}]],
  hero:[['castle',1,1,1,120,100,{ry:0}],['jackO',3,1.2,1.5,24,18,{ry:'sm',gl:[.8,2.4,'#ffb03a']}]],TC:['#3a3050','#4a4060'],PC:['#6a5a84','#8a7aa4'],glowG:1,
  pk:{tex:'dot',col:'#ffffff',size:.32,add:true,mo:'float',tw:1,multi:['#7affd8','#c8a8ff','#ffb03a']},env:['#a89ad8','#c8b8f0',.82,24,58,'#2a2042','#4a3a6a',.2],gate:['#5a4a7a','#ff8a2a','#7affd8'],gtop:'pumpkin',gg:'#ffb03a'},
 pumpkin:{pal:['#7a5a3a','#6a4a2a','#c8a06a'],gd:[['rows',{c:'#6a4a2a',l:'rgba(200,150,90,.45)',s:52}],['dots',{c:['#ffa83a','#62b84a'],n:30}]],pd:[['leaves',{c:['#e8c45a','#d8b04a','#f2d880'],n:3}]],pe:[['tufts',{c:'#c8a04a'}]],
  tall:[['corn',3,.9,1.2,24,18],['haybale',2,.9,1.1,28,26,{ry:'sm'}],['scarecrow',1,.9,1.05,24,20,{ry:'sm'}],['treeMp',1.5,.85,1.1,50,46,{}],['jackO',1,.8,1,18,14,{ry:'sm',gl:[.8,1.8,'#ffb03a']}]],
  low:[['pumpkin',4,.6,1.1,20,16,{ry:'any',c:['#ff8a2a','#ffa83a','#ffc23f']}],['leafPile',2,.6,1,24,0],['post',1,1,1.2,10,8]],
  bg:[['barn',.7,1.3,1.6,150,0,{ry:'sm'}],['corn',2,1.4,1.8,40,0],['treeMp2',1,1.6,2.2,90,0]],
  hero:[['pumpkins',1,1,1.1,80,60,{ry:'sm'}],['scarecrow',1,1.2,1.35,30,26,{ry:'sm'}],['barn',1,1,1,90,80,{ry:0}]],mid:[['pumpkin',8,.6,1,20,{ry:'any'}]],TC:['#c8a04a','#b8903a'],PC:['#c8a06a','#a07a4a'],
  pk:{tex:'maple',col:'#ffffff',size:.5,add:false,mo:'fall',sw:1,vy:.8,multi:['#ff8a2a','#ffc23f','#c8642a']},env:['#fff0d8','#ffd8a8',.97,28,66,'#c87a3a','#f2b870',.85],gate:['#8a5a2b','#ff8a2a','#62b84a'],gtop:'pumpkin',gg:'#ffb03a'},
 xmas:{pal:['#f2f7ff','#dce8f8','#ffffff'],gd:[['drifts',{}],['dots',{c:['#ffffff'],n:10}],['blobs',{c:['#bcd4f0'],r:60,a:.25}]],pd:[['cobble',{c:['#e8dcd0','#f4ece4','#dcd0c4'],l:'#c8b8a8'}]],pe:[['bulbs',{c:['#ff4a4a','#ffd23f','#62d26f','#45a8ff']}]],
  tall:[['xmasTree',3,.85,1.15,40,38],['pine',2,.85,1.2,42,40],['lampX',1.2,.9,1.1,18,14,{ry:'sm',gl:[3.15,2.6,'#ffe9a0']}],['cane',1.5,.9,1.3,22,16,{ry:'any'}],['snowman',1,.9,1.1,30,26,{ry:'sm'}]],
  low:[['giftR',2,.6,1,18,16,{ry:'sm'}],['giftB',2,.6,1,18,16,{ry:'sm'}],['giftG',1.5,.6,1,18,16,{ry:'sm'}],['giftP',1,.6,1,18,16,{ry:'sm'}],['snowpile',2,.6,1,28,18]],
  bg:[['pine',3,1.6,2.2,70,0],['mountain',1,1,1.4,190,0]],
  hero:[['gingerHouse',2,1,1.1,80,70,{ry:'sm'}],['xmasTree',1,1.6,1.8,60,50]],mid:[['giftR',3,.7,1,18,{ry:'sm'}],['giftB',3,.7,1,18,{ry:'sm'}]],TC:null,PC:['#ffffff','#ff4a4a','#62d26f'],
  pk:{tex:'snow',col:'#ffffff',size:.42,add:false,mo:'fall',sw:1,vy:1.3},env:['#eef4ff','#fff4e8',.95,30,72,'#b8d0ee','#e8f2ff',.92],gate:['#ff4a4a','#ffffff','#62d26f'],gtop:'gift',gg:'#ffe9a0'},
 toy:{pal:['#f2d0a0','#e2c090','#fff0d8'],gd:[['checker',{s:100,c:['#ffd0d8','#d0e8ff','#fff0b0','#d8f4c8','#ead8ff']}]],pd:[['planks',{c:'#d9a870',c2:'#cf9e66',l:'#a87a42',w:26}]],pe:[['stripe',{c:'#ff5a6e',c2:'#ffffff'}]],
  tall:[['blocks',3,.8,1.2,22,20,{ry:'any'}],['soldier',1.5,.9,1.1,18,16,{ry:'sm'}],['top',1.5,.9,1.3,18,14,{ry:'any'}],['balloonA',1,.8,1.1,36,0,{hv:[2,4]}],['lolliA',1,.8,1.1,30,26,{ry:'sm'}]],
  low:[['beachBall',2,.8,1.2,16,14],['duck',2,.8,1.1,18,14,{ry:'sm'}],['blocks',1.5,.4,.6,16,14,{ry:'any'}],['top',1,.5,.8,14,12,{ry:'any'}]],
  bg:[['blockCastle',1,1.4,1.8,150,0,{ry:'sm'}],['blocks',2,2,3,60,0,{ry:'any'}],['balloonB',1,1.8,2.4,90,0,{hv:[5,9]}]],
  hero:[['blockCastle',2,.9,1,90,70,{ry:0}]],mid:[['beachBall',4,.8,1.1,16],['duck',3,.8,1,16,{ry:'sm'}]],TC:null,PC:['#ff5a6e','#45a8ff','#ffd23f','#62d26f'],
  pk:{tex:'sprk',col:'#ffffff',size:.26,add:false,mo:'fall',sw:1,vy:1.4,multi:['#ff5a6e','#ffd23f','#45a8ff','#62d26f','#b98cff']},env:['#fff4f8','#fff4e8',1,32,74,'#ffb0c8','#ffe0ec',.92],gate:['#45a8ff','#ffd23f','#ff5a6e'],gtop:'star'},
 music:{pal:['#e1cdf5','#d0bce8','#ffffff'],gd:[['staff',{c:'rgba(140,100,200,.45)',n:['#8a6aff','#ff6ab0','#4fb0ff','#ffb02a']}],['dots',{c:['#ffffff','#ffe36a'],n:16}]],pd:[['piano',{}]],pe:[['line',{c:'#ffd23f',w:5}]],
  tall:[['noteG',3,.8,1.2,22,0,{hv:[1,2.2],ry:'sm',c:['#8a6aff','#ff6ab0','#4fb0ff','#ffb02a']}],['noteD',2,.8,1.1,30,0,{hv:[1,2],ry:'sm',c:['#8a6aff','#ff6ab0','#4fb0ff']}],['drum',2,.9,1.2,24,22],['metro',1,.9,1.1,18,16,{ry:'sm'}],['treeR2',1,.85,1.1,50,46,{}]],
  low:[['drum',2,.5,.7,18,16],['flowers',2,.9,1.2,16,0],['starFl',2,.8,1.2,18,0],['noteG',1,.5,.7,16,0,{hv:[.6,1],ry:'sm',c:['#8a6aff','#ff6ab0']}]],
  bg:[['noteD',2,2.2,3,90,0,{hv:[3,6],ry:'sm',c:['#8a6aff','#ff6ab0','#4fb0ff']}],BLOB(['#c8b0f0','#d8c4f8']),['piano',.6,1.6,2,150,0,{ry:'sm'}]],
  hero:[['piano',2,1,1.1,80,70,{ry:'sm'}]],TC:['#a890e0','#b8a0f0'],PC:['#ffffff','#8a6aff','#ffd23f'],
  pk:{tex:'note',col:'#ffffff',size:.5,add:false,mo:'float',sw:1,multi:['#8a6aff','#ff6ab0','#4fb0ff','#ffb02a']},env:['#f8f0ff','#fff4ff',1,30,72,'#b8a0e8','#e8dcff',.92],gate:['#6a4aa0','#ffd23f','#ff6ab0'],gtop:'note'},
 dessert:{pal:['#f7d6b0','#e8c49a','#fff4e4'],gd:[['frost',{c:['#ffe8f0','#fff8f0','#ffd8e8'],n:40}],['sprinkles',{c:['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#b98cff'],n:12}]],pd:[['choco',{c:'#8a5a3a',l:'rgba(255,220,180,.35)'}]],pe:[['scallop',{c:'#fff8f0',drip:1}]],
  tall:[['cupcake',1.5,.8,1,50,44,{ry:'sm'}],['iceCream',2,.9,1.3,20,16,{ry:'sm'}],['lolliB',2,.8,1.1,30,26,{ry:'sm'}],['donutUp',1,.6,.8,40,0,{ry:'sm'}],['macaron',1.5,1,1.5,20,16,{c:['#ff9ac4','#9fe8c8','#ffe36a','#c8a8ff']}]],
  low:[['macaron',3,.6,1,16,14,{c:['#ff9ac4','#9fe8c8','#ffe36a','#c8a8ff']}],['donut',2,.7,1,24,22],['wrapped',2,.8,1.2,20,14,{c:['#ff5a8a','#ffd23f','#5fd8c0']}],['iceCream',1,.5,.7,16,12,{ry:'sm'}]],
  bg:[['cake',1,1.6,2.2,150,0,{ry:'sm'}],['cupcake',2,1.9,2.5,120,0,{ry:'sm'}],BLOB(['#ffc0d8','#ffe0c8'])],
  hero:[['cake',2,1,1.1,80,70,{ry:'sm'}]],mid:[['donut',6,.8,1.1,26]],TC:null,PC:['#ff9ac4','#ffffff','#8a5a3a'],
  pk:{tex:'sprk',col:'#ffffff',size:.26,add:false,mo:'fall',sw:1,vy:1.4,multi:['#ff4f7a','#ffd23f','#62c8ff','#7fe08a','#ffffff']},env:['#fff4f0','#fff0e8',1,30,72,'#ffb8c8','#ffe4d4',.92],gate:['#ff9ac4','#fff8f0','#8a5a3a'],gtop:'cherry'},
 jelly:{pal:['#9fe3e0','#8ad0d0','#ffd6ec'],gd:[['swirls',{c:['rgba(255,255,255,.5)','rgba(255,160,210,.4)'],n:30}],['blobs',{c:['#ff9ad0','#9ad8ff','#c8ff9a'],r:60,a:.3,n:28}],['hearts',{c:['#ff9ad0','#ffffff'],n:50}]],pd:[['swirls',{c:['rgba(255,255,255,.7)','rgba(255,140,200,.45)'],n:12,w:3}],['hearts',{c:['#ffffff','#ff7ab0','#9ad8ff']}]],pe:[['scallop',{c:'#ffffff',drip:1}]],
  tall:[['jellyB',3,.9,1.4,26,22,{c:['#ff6a9a','#5ad0ff','#7fe08a','#ffd23f','#c08aff']}],['gummy',1,.8,1,30,26,{ry:'sm',c:['#ff6a8a','#5ad0ff','#ffb03a']}],['treeJl',2,.85,1.2,50,46,{}],['treeJl2',2,.85,1.2,50,46,{}]],
  low:[['bean',3,.8,1.4,16,12,{ry:'any',c:['#ff6a9a','#5ad0ff','#7fe08a','#ffd23f','#c08aff','#ffffff']}],['jellyB',2,.5,.7,18,16,{c:['#ff6a9a','#5ad0ff','#7fe08a','#ffd23f']}],['starFl',1,.8,1.1,16,0]],
  bg:[['jellyB',2,2.5,3.5,100,0,{c:['#ff9ad0','#9ad8ff','#c8ff9a']}],['treeJl',1,1.6,2.2,90,0],BLOB(['#7fd0d0','#9fe3e0'])],
  hero:[['gummy',2,1.3,1.5,50,40,{ry:'sm',c:['#ff6a8a','#5ad0ff']}]],mid:[['bean',8,.8,1.2,16,{ry:'any',c:['#ff6a9a','#5ad0ff','#7fe08a','#ffd23f']}]],TC:null,PC:['#ffffff','#ff9ad0','#9ad8ff'],
  pk:{tex:'bubble',col:'#ffffff',size:.5,add:false,mo:'rise',vy:1},env:['#f0ffff','#fff8ff',1,32,74,'#7fd0d0','#d0fff8',.92],gate:['#5ad0ff','#ff9ad0','#ffd23f'],gtop:'heart'},
 zodiac:{pal:['#2f2a6b','#26215c','#4a4590'],gd:[['constel',{c:'#ffe36a',l:'rgba(255,240,170,.45)',n:90}],['stars',{n:4}],['blobs',{c:['#6a5aff','#ff7ad0'],r:80,a:.2,n:40}]],pd:[['glitter',{c:['#ffe36a','#ffffff'],n:6,glow:1}]],pe:[['glow',{c:'#ffe36a'}]],
  tall:[['starPil',2,.9,1.1,22,18,{gl:[3.85,2.6,'#ffe36a']}],['orbLamp',1.5,.9,1.1,18,14,{gl:[2.05,2.4,'#e8d8ff']}],['crescent',1.5,.9,1.3,26,0,{hv:[2,3.5],ry:'sm'}],['crystal',2,1,1.4,24,18,{c:['#c8b8ff','#ffe36a'],gl:[.9,1.8,'#ffe8a0']}]],
  low:[['starFl',3,.8,1.2,18,0],['crystal',2,.6,1,18,14,{c:['#c8b8ff','#ffe36a'],gl:[.9,1.4,'#ffe8a0']}],['rock',1,.5,.9,24,20,{c:['#4a4590']}]],
  bg:[['planet',2,4,7,200,0,{hv:[3,7],c:['#ffe36a','#c8b8ff','#7fd0ff'],ringed:1}],['crescent',1,3,4.5,120,0,{hv:[5,9],ry:'sm'}]],
  hero:[['armil',2,1,1.1,60,50,{ry:'sm',gl:[3.3,4,'#ffe36a']}]],mid:[['starFl',8,.8,1.1,14]],TC:null,PC:['#ffe36a','#c8b8ff'],gs:1,glowG:1,
  pk:{tex:'star',col:'#fff8c0',size:.45,add:true,mo:'float',tw:1,multi:['#ffe36a','#ffffff','#c8b8ff']},env:['#c8c0ff','#e8e0ff',.92,28,66,'#1c1446','#3a3480',0],gate:['#4a4590','#ffe36a','#c8b8ff'],gtop:'star',gg:'#ffe36a'},
 dragon:{pal:['#b5603e','#a5502e','#e8a070'],gd:[['swirls',{c:['rgba(255,210,80,.45)'],n:40,w:3}],['cracks',{c:'#8a3a22',n:50,w:3}],['dots',{c:['#ffd23f'],n:30}]],pd:[['bricks',{c:['#d84a3a','#c8402f','#e05a42'],l:'rgba(255,200,80,.55)',w:54,h:27}]],pe:[['line',{c:'#ffd23f',w:6}]],
  tall:[['pineG',2,.9,1.25,42,40,{c:['#5a8a5a']}],['lantern',2,.9,1.1,18,12,{ry:'sm',gl:[2.05,2.4,'#ff8a4a']}],['rock2',2,.9,1.4,36,34,{c:['#8a3a22','#a04a2f']}],['stoneLantern',1,.9,1.15,20,16,{ry:'sm',gl:[1.78,1.6,'#ffe27a']}]],
  low:[['rock',3,.5,1,24,22,{c:['#8a3a22','#a04a2f']}],['bush',2,.6,1,26,22,{c:['#5a8a5a']}],['lava',1,.9,1.3,36,0,{glow:50,sx:[1.2,1.6],sz:[.7,1]}]],
  bg:[['mountain',2,1,1.5,190,0,{c:['#e8a070']}],['pagoda',1,1.5,2,140,0,{ry:'sm'}],['bigVolc',.6,.8,1.1,200,0]],
  hero:[['dragonSt',1,1.1,1.25,50,40,{ry:'sm'}],['pagoda',1,1,1.1,80,70,{ry:'sm'}]],mid:[['lantern',3,.85,1,18,{ry:'sm',gl:[2.05,2.2,'#ff8a4a']}]],TC:null,PC:['#d84a3a','#ffd23f'],
  pk:{tex:'dot',col:'#ffb03a',size:.34,add:true,mo:'rise',vy:1.4},env:['#ffe8d0','#ffd0a0',.97,28,66,'#8a3a22','#e8a070',.6],gate:['#d84a3a','#ffd23f','#5a8a5a'],gtop:'flame',gg:'#ffb03a'},
 heaven:{pal:['#fff4d6','#f0dfb0','#ffeeb4'],gd:[['clouds',{sh:'rgba(220,200,150,.35)',n:30}],['glowdots',{c:['#ffe36a','#ffffff'],n:14}]],pd:[['glitter',{c:['#ffd23f','#fff2a8','#ffffff'],n:4,glow:1}]],pe:[['puffs',{c:'#ffffff'}],['dots',{c:'#ffd23f',c2:'#fff6c0',r:4.5,glow:1,s:26}]],
  tall:[['pillar',2,.9,1.1,26,22],['treeHv',2,.85,1.15,50,46,{}],['puff',2,.8,1.3,52,40,{sx:[1,1.4]}],['goldStar',1.5,.9,1.2,18,14,{ry:'sm'}],['harp',.6,.8,1,20,16,{ry:'sm'}]],
  low:[['puff',3,.45,.7,30,22,{sx:[1,1.4]}],['starFl',2,.8,1.2,18,0],['flowers',1.5,.9,1.2,16,0],['goldStar',1,.6,.8,14,12,{ry:'sm'}]],
  bg:[['island',2,1.8,2.6,110,0,{hv:[5,9]}],BLOB(['#ffffff','#fff8e8'],2),['rbow',1,2.6,3.4,200,0,{ry:'sm'}]],
  hero:[['cloudTemple',1,1,1,110,0,{ry:0}],['harp',2,1.3,1.5,36,30,{ry:'sm'}]],TC:null,FL:0,PC:['#ffd23f','#ffffff'],
  pk:{tex:'feather',col:'#ffffff',size:.5,add:false,mo:'fall',sw:1,vy:.5},env:['#fffcf0','#fff8e0',1.03,32,76,'#ffffff','#fff4d6',1],gate:['#ffffff','#ffd23f','#7fc8ff'],gtop:'halo',gg:'#fff2a8'},
 /* R30：機關挑戰關 */
 ballv:{pal:['#8fd06a','#7fc05a','#f0e0b0'],gd:[['grass',{}],['dots',{c:['#4a7af0','#ff5a6a','#ffd23f','#ffffff'],n:16,r:5}]],pd:[['stripes',{c:'rgba(255,255,255,.28)',w:30}]],pe:[['dots',{c:'#4a7af0',c2:'#ffffff',r:5}]],
  tall:[['beachBall',3,1.1,1.7,34,30],['treeA',2.5,.85,1.15,50,46],['treeB',1.5,.85,1.15,50,46],['blocks',1,.9,1.1,28,24,{ry:'sm'}]],
  low:[['beachBall',2,.45,.8,20,18],['flowers',2,.9,1.3,18,0],['bush',2,.6,1,26,22,{c:['#5cbf4a','#6ccc50']}]],
  bg:[BLOB(['#5cb852','#6cc860']),['beachBall',1.5,3,4.6,120,0],['treeA',1,1.6,2.2,90,0]],hero:[['blockCastle',1,1,1.1,80,70,{ry:'sm'}]],mid:[['flowers',6,.8,1.1,16]],TC:['#5fbf48','#6fcf54'],FL:1,PC:['#ffffff','#4a7af0','#ff5a6a'],
  pk:{tex:'dot',col:'#ffffff',size:.32,add:true,mo:'float',tw:1,multi:['#7ab0ff','#ffd23f','#ff8a9a']},env:['#f0fbff','#fff6e0',1,30,72,'#5cb852','#a8e08a',1],gate:['#4a7af0','#ffffff','#ffd23f'],gtop:'star'},
 windmill:{pal:['#a8d86a','#98c85a','#f2e2a8'],gd:[['grass',{}],['rows',{c:'rgba(120,170,60,.35)',l:'rgba(230,250,170,.5)'}],['dots',{c:['#ff5a5a','#ffd23f','#ffffff','#ff9ad0'],n:9,r:4}]],pd:[['cobble',{c:['#e8d8a0','#dcc88a','#f4e8bc'],l:'rgba(150,120,60,.35)'}]],pe:[['tufts',{c:'#7ab84a'}]],
  tall:[['windmill',2.2,.8,1.05,46,40,{ry:'sm'}],['haybale',2.5,.9,1.15,28,26,{ry:'sm'}],['treeB',2,.85,1.15,50,46],['barn',.6,.8,.9,60,50,{ry:'sm'}]],
  low:[['flowers',4,.9,1.4,18,0],['bush',1.5,.6,1,26,22,{c:['#7ac84a','#8ad85a']}],['haybale',1,.5,.7,20,18,{ry:'sm'}]],
  bg:[BLOB(['#8ac850','#9ad860']),['windmill',2,1.8,2.6,110,0,{ry:'sm'}],['mountain',.6,.9,1.2,190,0,{c:['#c8e8c0']}]],hero:[['barn',1,1,1.1,80,70,{ry:'sm'}]],mid:[['flowers',8,.8,1.2,16]],TC:['#7ab84a','#8ac85a'],FL:1,PC:['#f2e2a8','#ffffff'],
  pk:{tex:'petal',col:'#ffffff',size:.42,add:false,mo:'wind',multi:['#ffffff','#ffd23f','#ff9ad0']},env:['#f0fbff','#fff4d8',1.02,32,76,'#8ac850','#c8e89a',1],gate:['#ffffff','#ff6a4a','#ffd23f'],gtop:'sun'},
 gatec:{pal:['#d8b88a','#c8a878','#f0dcb4'],gd:[['tiles',{c:['#d8b88a','#cfae7e','#e2c498'],brick:1,s:84,moss:'#9ab86a'}]],pd:[['bricks',{c:['#e8caa0','#dcbc90','#f2d8b0'],l:'rgba(140,100,60,.35)',w:58,h:28}]],pe:[['line',{c:'#a87a4a',w:7}]],
  tall:[['pillar',2,.9,1.1,26,22],['lantern',2,.9,1.1,18,12,{ry:'sm',gl:[2.05,2.4,'#ff8a4a']}],['urn',1.5,.9,1.2,16,14],['treeB',1.5,.85,1.1,50,46],['cannon',1,.9,1.1,30,26,{ry:'sm'}]],
  low:[['barrel',2,.7,1,20,18],['bush',2,.6,1,26,22,{c:['#7ab85a','#8ac86a']}],['rock',2,.5,.9,22,20,{c:['#c8a878','#b89868']}]],
  bg:[['castle',1.5,1.3,1.8,200,0,{ry:'sm'}],['mesa',1,.9,1.3,180,0,{c:['#e8c89a']}],BLOB(['#a8c070','#b8d080'],1)],hero:[['castle',1,.8,.9,110,90,{ry:'sm'}]],TC:['#8ab85a','#9ac86a'],PC:['#e8caa0','#c8a878'],
  pk:{tex:'dot',col:'#fff0c8',size:.28,add:false,mo:'wind'},env:['#fff4e0','#ffe8c0',1,30,72,'#c8a070','#f0d8a8',.9],gate:['#c8875a','#f0d0a0','#ff5a4a'],gtop:'star'},
 geyser:{pal:['#a8dcc8','#98ccb8','#e8f8f0'],gd:[['puddles',{c:'rgba(90,216,232,.55)',n:60}],['swirls',{c:['rgba(255,255,255,.7)'],n:36,w:4}],['blobs',{c:['#7ae0e8'],r:70,a:.35}]],pd:[['stones',{c:'#f0f4e8',l:'#b8d0c0',s:44}]],pe:[['puffs',{c:'rgba(255,255,255,.85)'}]],
  tall:[['rock2',3,.9,1.4,36,34,{c:['#d8d0c0','#c8c0b0']}],['bambooCl',2,.8,1.1,30,24],['stoneLantern',1.5,.9,1.15,20,16,{ry:'sm',gl:[1.78,1.6,'#ffe27a']}],['puff',2,.7,1.1,50,36,{sx:[1,1.4]}]],
  low:[['rock',3,.5,1,24,22,{c:['#d8d0c0','#c8c0b0']}],['puff',2,.4,.6,28,20,{sx:[1,1.4]}],['lily',2,.8,1.1,18,0]],
  bg:[['mountain',2,1,1.4,190,0,{c:['#c0e0d8']}],BLOB(['#ffffff','#e8fbf8']),['bambooCl',1,1.8,2.4,80,0]],hero:[['pagoda',1,1,1.05,80,70,{ry:'sm'}]],mid:[['lily',6,.7,1,18]],TC:['#6ac08a','#7ad09a'],PC:['#ffffff','#a8ecf0'],
  pk:{tex:'bubble',col:'#ffffff',size:.5,add:false,mo:'rise',vy:1.1},env:['#f0fffc','#fff8ec',1,26,64,'#8accb8','#d0f0e4',1],gate:['#4fc8d8','#ffffff','#ff9a7a'],gtop:'shell'},
 bell:{pal:['#c89a6a','#b88a5a','#f0d4a0'],gd:[['tiles',{c:['#c89a6a','#d0a474','#bc8e5e'],s:90,l:'rgba(120,70,30,.25)'}],['blobs',{c:['#ffd87a'],r:80,a:.3}]],pd:[['cobble',{c:['#f0d4a0','#e4c48c','#f8e0b4'],l:'rgba(150,100,50,.35)'}]],pe:[['line',{c:'#ffc02a',w:6}],['dots',{c:'#fff0b0',r:3.5,glow:1,s:28}]],
  tall:[['lampX',2.5,.9,1.1,18,14,{ry:'sm',gl:[3.15,2.6,'#ffe9a0']}],['treeMp2',2,.85,1.1,50,46],['pillar',1.5,.9,1.05,26,22],['gearUp',1.5,.8,1.1,26,22,{ry:'sm'}]],
  low:[['leafPile',2.5,.7,1.1,28,0],['barrel',1,.6,.9,20,18],['bush',2,.6,1,26,22,{c:['#d8a04a','#c8903a']}]],
  bg:[['castle',1.5,1.3,1.7,200,0,{ry:'sm'}],BLOB(['#d8a04a','#c88a3a']),['treeMp2',1,1.6,2.1,90,0]],hero:[['blockCastle',1,1,1.1,80,70,{ry:'sm'}]],TC:['#b89a4a','#c8aa5a'],PC:['#f0d4a0','#ffc02a'],
  pk:{tex:'note',col:'#ffffff',size:.5,add:false,mo:'float',sw:1,multi:['#ffb02a','#ff7a5a','#ffffff']},env:['#fff0d8','#ffe0b0',1,28,68,'#c88a4a','#ffd8a0',.9],gate:['#8a5a34','#ffc02a','#fff0c8'],gtop:'note',gg:'#ffd87a'},
 carnival:{pal:['#ffb8d0','#ffa8c4','#fff2c8'],gd:[['checker',{s:96,c:['#ffc4d8','#fff0c0','#c8ecff','#ffe0f0']}],['sprinkles',{c:['#ff5a8a','#ffd23f','#5ac8ff','#7ae07a'],n:8}]],pd:[['stripes',{c:'rgba(255,90,120,.4)',w:32}]],pe:[['bulbs',{c:['#ff5a5a','#ffd23f','#5ac8ff','#7ae07a']}]],
  tall:[['lolliA',2,.9,1.2,26,20],['tipi',1.5,.9,1.1,44,40,{ry:'sm'}],['drum',1.5,.9,1.1,28,24],['gummy',1,.8,1,26,24,{ry:'sm'}],['iceCream',1.5,.9,1.2,24,20]],
  low:[['beachBall',2,.5,.8,20,18],['giftR',1.5,.7,1,18,16,{ry:'sm'}],['drum',1,.5,.7,18,16],['flowers',2,.9,1.2,18,0]],
  bg:[['balloonA',2,1.6,2.4,110,0,{hv:[5,9]}],['tipi',1.5,2.4,3.2,120,0,{ry:'sm'}],BLOB(['#ff9ac0','#ffc0d8'])],hero:[['blockCastle',1,1.05,1.15,80,70,{ry:'sm'}],['top',1,1.4,1.7,40,36]],mid:[['giftB',4,.6,.9,18,{ry:'sm'}]],TC:['#8ad86a','#9ae87a'],PC:['#ffd23f','#5ac8ff','#ff7ab0'],
  pk:{tex:'star',col:'#ffffff',size:.42,add:false,mo:'fall',sw:1,vy:.6,multi:['#ff5a8a','#ffd23f','#5ac8ff','#7ae07a']},env:['#fff2fa','#fff4dc',1,30,70,'#ff9ac0','#ffd8ea',1],gate:['#ff5a7a','#ffffff','#ffd23f'],gtop:'star',gg:'#ffe27a'},
 race:{pal:['#8a93a6','#7e879a','#5a6274'],gd:[['checker',{s:110,c:['#8a93a6','#929bae']}],['dots',{c:['#ffffff','#ff5a4a'],n:26,r:4}]],pd:[['stripes',{c:'rgba(255,255,255,.12)',w:40}]],pe:[['stripe',{c:'#ff4a3a',c2:'#ffffff'}]],
  tall:[['balloonB',1.2,.7,.9,30,24,{hv:[3,4]}],['lampX',2.5,.9,1.1,18,14,{ry:'sm',gl:[3.15,2.4,'#ffffff']}],['crate',2,.9,1.2,24,22,{ry:'sm'}],['treeB',1.5,.85,1.1,50,46]],
  low:[['barrel',3,.7,1,20,18],['crate',2,.5,.8,18,16,{ry:'sm'}],['bush',2,.6,1,26,22,{c:['#5cbf4a','#6ccc50']}]],
  bg:[['rocket',1,1.6,2.2,140,0,{ry:0}],BLOB(['#6ac05a','#7ad06a']),['balloonB',1,1.6,2.2,110,0,{hv:[5,9]}]],hero:[['rover',1,1.3,1.5,40,34,{ry:'sm'}]],TC:['#6ac05a','#7ad06a'],PC:['#ff4a3a','#ffffff'],
  pk:{tex:'dot',col:'#ffffff',size:.24,add:false,mo:'wind'},env:['#f0f6ff','#fff8ec',1.02,32,76,'#6ac05a','#b8d8f0',1],gate:['#2a2a34','#ff4a3a','#ffd23f'],gtop:'bolt'},
 typhoon:{pal:['#c8c0a0','#b8b090','#e0d8b8'],gd:[['ripples',{c:'rgba(120,130,130,.4)',n:34}],['puddles',{c:'rgba(90,130,170,.5)',n:56}],['wavelines',{c:['rgba(255,255,255,.5)'],n:12}]],pd:[['planks',{c:'#b89a70',c2:'#a88a60',l:'#7a6040',w:30}]],pe:[['rope',{c:'#d8c8a0',l:'#9a8460'}]],
  tall:[['palm',3.5,.85,1.2,36,30],['rock2',2,.9,1.4,36,34,{c:['#7a8494','#6a7484']}],['anchor',1,.9,1.1,22,18,{ry:'sm'}],['umbrella',1.5,.9,1.1,34,30,{ry:'sm'}]],
  low:[['barrel',2,.6,.9,20,18],['rock',2.5,.5,1,24,22,{c:['#7a8494','#8a94a4']}],['hibis',1.5,.8,1.1,20,14]],
  bg:[['stormCloud',3,1.6,2.6,120,0,{hv:[7,11]}],['mountain',1,.9,1.3,190,0,{c:['#7a90a8']}],['palm',1,1.7,2.3,70,0]],hero:[['stiltHut',1,1,1.05,80,70,{ry:'sm'}]],TC:['#7aa86a','#8ab87a'],PC:['#ffffff','#9ab0c8'],
  pk:{tex:'rain',col:'#d8ecff',size:.6,add:false,mo:'wind'},env:['#d8e4f4','#e8ecf4',.95,24,60,'#5a7088','#9ab0c4',1],gate:['#5a7aa8','#ffffff','#ffd23f'],gtop:'bolt',gg:'#d8f0ff'},
 bubble:{pal:['#3a7ab8','#306ca8','#6aa8d8'],gd:[['blobs',{c:['#5ae0e8','#7a8aff'],r:90,a:.3,n:24}],['ripples',{c:'rgba(160,230,255,.3)',n:32}],['glowdots',{c:['#9af0ff','#ffffff'],n:14}]],pd:[['glitter',{c:['#bff6ff','#ffffff','#ffd0f0'],n:6,glow:1}]],pe:[['glow',{c:'#7af0ff'}]],
  tall:[['coral',3,.9,1.3,30,24],['kelp',3,.9,1.3,20,14],['crystal',1.5,1,1.4,24,18,{c:['#7af0ff','#ffa8e0'],gl:[.9,1.8,'#bff6ff']}],['rock2',1.5,.8,1.3,34,30,{c:['#2a5a94','#3a6aa4']}]],
  low:[['coral',2,.5,.8,20,16],['shell',2,.8,1.1,18,14],['glowMush',2,.6,1,18,12,{c:['#7af0ff','#ff9ae0'],gl:[.7,1.5,'#bff6ff']}]],
  bg:[BLOB(['#2a5a94','#306aa8']),['coral',2,2.4,3.4,100,0],['kelp',1.5,2,3,70,0]],hero:[['shipwreck',1,1,1,90,70,{ry:'sm'}],['anchor',1,1.6,1.9,36,30,{ry:'sm'}]],mid:[['shell',6,.7,1,18]],TC:null,PC:['#bff6ff','#ffd0f0'],glowG:1,
  pk:{tex:'bubble',col:'#e8fcff',size:.55,add:true,mo:'rise',vy:1.2},env:['#c8e8ff','#d8f0ff',.98,24,58,'#1c4a84','#4a8ac8',0],gate:['#3a8ac8','#ff9ac8','#ffffff'],gtop:'shell',gg:'#9af0ff'},
 slime:{pal:['#9fe08a','#8fd07a','#e8f8b8'],gd:[['blobs',{c:['#ff9ad0','#7ad8ff','#ffe07a'],r:60,a:.35,n:26}],['swirls',{c:['rgba(255,255,255,.55)'],n:40,w:4}],['grass',{}]],pd:[['swirls',{c:['rgba(255,150,200,.6)','rgba(120,210,255,.6)'],n:30,w:4}]],pe:[['puffs',{c:'#fff4c8'}]],
  tall:[['jellyB',3,.9,1.3,30,26,{c:['#ff9ad0','#7ad8ff','#ffd86a','#8ae87a'],ry:'sm'}],['mushP',2,.8,1.1,34,30,{ry:'sm'}],['mushB',1.5,.7,1,30,26,{ry:'sm'}],['treeMu',1.5,.85,1.1,50,46]],
  low:[['jellyB',2.5,.45,.7,20,18,{c:['#ff9ad0','#7ad8ff','#ffd86a'],ry:'sm'}],['mush',2,.7,1.1,18,14],['flowers',2,.9,1.2,18,0]],
  bg:[BLOB(['#7ac86a','#8ad87a']),['jellyB',2,2.6,3.8,110,0,{c:['#ff9ad0','#7ad8ff','#ffd86a'],ry:'sm'}],['mushP',1,2.2,3,100,0,{ry:'sm'}]],hero:[['mushHouse',1,1,1.1,90,80,{ry:'sm'}]],TC:['#6ac05a','#7ad06a'],FL:1,PC:['#ff9ad0','#7ad8ff','#ffd86a'],
  pk:{tex:'bubble',col:'#ffffff',size:.45,add:false,mo:'rise',vy:.8,multi:['#ff9ad0','#7ad8ff','#ffd86a']},env:['#f4ffe8','#fff8e0',1,30,70,'#7ac86a','#c8f0a8',1],gate:['#5fdc6a','#ff8ac0','#ffd23f'],gtop:'cherry'},
 laser:{pal:['#3a4668','#323e5e','#56648c'],gd:[['tiles',{c:['#3a4668','#404c70','#343f60'],s:100,l:'rgba(90,220,255,.35)'}],['stars',{n:12}]],pd:[['bricks',{c:['#56648c','#4e5c84','#5e6c94'],l:'rgba(90,240,255,.4)',w:60,h:30}]],pe:[['glow',{c:'#5af0ff'}]],
  tall:[['crystal',2.5,1,1.5,24,18,{c:['#5af0ff','#8a9aff'],gl:[.9,2,'#9ff6ff']}],['orbLamp',2.5,.9,1.1,18,14,{gl:[2.05,2.4,'#9ff6ff']}],['crateM',2,.9,1.2,26,24,{ry:'sm'}],['rod',1,.9,1.1,18,14]],
  low:[['crateM',2,.5,.8,20,18,{ry:'sm'}],['crystal',2,.6,1,18,14,{c:['#5af0ff','#8a9aff'],gl:[.9,1.4,'#9ff6ff']}],['rock',1.5,.5,.8,22,20,{c:['#2a3450']}]],
  bg:[['marsBase',1,1.4,1.8,180,0,{ry:'sm'}],['planet',2,4,6,200,0,{hv:[4,8],c:['#5a8aff','#8a6aff'],ringed:1}],['rock2',1,3,4.5,150,0,{c:['#2a3450']}]],hero:[['moonDome',1,1,1.1,70,60,{ry:'sm'}],['marsBase',1,.9,1,110,90,{ry:'sm'}]],TC:null,PC:['#5af0ff','#ffd23f'],gs:1,glowG:1,
  pk:{tex:'star',col:'#9ff6ff',size:.4,add:true,mo:'float',tw:1},env:['#c0d0ff','#d8e4ff',.95,28,66,'#1a2448','#3a4a78',0],gate:['#5a6a90','#5af0ff','#ffd23f'],gtop:'bolt',gg:'#7af4ff'},
 champ:{pal:['#ffe08a','#f8d070','#fff4cc'],gd:[['tiles',{c:['#ffe08a','#ffe69a','#f8d67a'],s:96,l:'rgba(255,255,255,.7)'}],['glowdots',{c:['#ffffff','#fff2a0'],n:14}]],pd:[['rainbow',{}]],pe:[['line',{c:'#ff9a2a',w:6}],['dots',{c:'#ffffff',r:4,glow:1,s:28}]],
  tall:[['goldStar',2.5,1,1.3,18,14,{ry:'sm'}],['pillar',2.5,.95,1.15,26,22],['crystal',2,1,1.4,24,18,{c:['#ffd23f','#ff9ad0','#7ad8ff'],gl:[.9,1.8,'#fff2a8']}],['treeHv',1.5,.85,1.1,50,46],['starPil',1.5,.9,1.1,22,18,{gl:[3.85,2.6,'#ffe36a']}]],
  low:[['goldStar',2,.6,.9,14,12,{ry:'sm'}],['starFl',3,.8,1.2,18,0],['puff',1.5,.4,.6,28,20,{sx:[1,1.4]}]],
  bg:[['cloudTemple',1,1.5,1.9,200,0,{ry:0}],['rbow',1,2.6,3.4,200,0,{ry:'sm'}],BLOB(['#ffffff','#fff4d0'],2)],hero:[['cloudTemple',1,.95,1,110,0,{ry:0}],['dragonSt',1,1.1,1.25,50,40,{ry:'sm'}]],TC:null,PC:['#ffd23f','#ffffff','#ff9ad0'],gs:1,
  pk:{tex:'star',col:'#ffffff',size:.5,add:false,mo:'fall',sw:1,vy:.5,multi:['#ffd23f','#ffffff','#ff9ad0','#7ad8ff']},env:['#fffbe8','#fff4d0',1.03,32,76,'#ffd87a','#fff0b8',1],gate:['#ffc02a','#ffffff','#ff6a8a'],gtop:'halo',gg:'#fff2a8'},
 lotus:{pal:['#8fd8a0','#7cc890','#f0e0b8'],gd:[['grass',{c:'#6cc084'}],['puddles',{c:'rgba(70,200,215,.6)',l:'rgba(235,255,255,.75)',n:30}],['dots',{c:['#ff9ec4','#ffffff','#ffe36a'],n:16,r:3.4}]],pd:[['planks',{c:'#d8a870',c2:'#cc9a60',l:'#8a5f34',w:32}]],pe:[['rope',{c:'#fff0c8',l:'#c89a5a'}]],
  tall:[['willow',2.2,.85,1.15,46,42],['reeds',2.5,1,1.5,24,16],['bambooCl',1.2,.8,1.1,30,24],['lantern',1.3,.9,1.1,18,12,{ry:'sm',gl:[2.05,2.4,'#ff9ac0']}]],
  low:[['lily',3,1.1,1.7,18,0],['hibis',2,.8,1.1,20,14],['reeds',1.5,.7,1,20,14],['duck',.8,.6,.8,18,14,{ry:'sm'}]],
  bg:[BLOB(['#5cb878','#6cc888']),['willow',2,1.6,2.2,90,0],['bambooCl',1,1.8,2.4,80,0]],hero:[['stiltHut',1,1,1.1,70,60,{ry:'sm'}],['duck',1,1.9,2.2,46,40,{ry:.3}],['torii',1,.9,1,70,50,{ry:'sm'}]],pools:{mat:'waterS',big:1,small:6},mid:[['lily',14,1.2,1.8,18]],TC:['#5cb878','#6cc888'],FL:1,PC:['#ffffff','#ffc0d8'],
  pk:{tex:'petal',col:'#ffffff',size:.46,add:false,mo:'fall',sw:1,vy:.6,multi:['#ff9ec4','#ffffff','#ffc8dc']},env:['#eefffa','#fff6ec',1,30,70,'#6cc090','#c0f0dc',1],gate:['#3fae7a','#ff8ab8','#fff4d0'],gtop:'flower'},
 tramp:{pal:['#b8dc6a','#a8cc58','#ffe6a0'],gd:[['rows',{c:'rgba(130,180,50,.4)',l:'rgba(245,255,180,.6)',s:64}],['blobs',{c:['#ffd84a','#ff9ac0','#7ad0ff'],r:46,a:.5,n:20}],['dots',{c:['#ffffff','#ff6a5a'],n:20,r:4}]],pd:[['stripes',{c:'rgba(255,120,90,.45)',w:34}]],pe:[['stripe',{c:'#4a9af0',c2:'#ffffff'}]],
  tall:[['corn',1.3,.9,1.2,24,18],['haybale',2,.9,1.2,28,26,{ry:'sm'}],['scarecrow',.35,.9,1.05,24,20,{ry:'sm'}],['treeB',1.8,.85,1.1,50,46],['balloonB',.9,.6,.8,30,24,{hv:[2.6,3.6]}]],
  low:[['pumpkin',2,.6,1,20,16,{ry:'any',c:['#ff8a2a','#ffa83a']}],['flowers',3,.9,1.4,18,0],['post',1.4,1,1.2,10,8],['jellyB',1.6,.45,.65,20,18,{c:['#ff7ab0','#5ac8ff','#ffd23f'],ry:'sm'}]],
  bg:[BLOB(['#94c84a','#a4d858']),['barn',.7,1.4,1.8,150,0,{ry:'sm'}],['balloonB',1.3,1.6,2.2,110,0,{hv:[5,9]}]],hero:[['barn',1,1,1.1,80,70,{ry:'sm'}],['jellyB',1,1.9,2.2,56,50,{c:['#ff7ab0'],ry:.2}],['haybale',1,1.5,1.7,46,42,{ry:.2}]],mid:[['flowers',7,.8,1.2,16]],TC:['#84c04a','#94d058'],FL:1,PC:['#ffe6a0','#ff7ab0','#5ac8ff'],
  pk:{tex:'feather',col:'#ffffff',size:.42,add:false,mo:'wind',multi:['#ffe07a','#ffffff','#ffc84a']},env:['#f6fbff','#fff4d0',1.02,32,76,'#94c84a','#d8f0a0',1],gate:['#ff6a4a','#fff0c8','#4a9af0'],gtop:'sun'},
 slide:{pal:['#8fe0f0','#7cd2e6','#fff4c8'],gd:[['tiles',{c:['#8fe0f0','#a4e8f6','#80d6ea'],s:88,l:'rgba(255,255,255,.75)'}],['wavelines',{c:['rgba(255,255,255,.7)','rgba(40,150,230,.35)'],n:16}],['puddles',{c:'rgba(40,160,240,.45)',l:'rgba(255,255,255,.8)',n:44}]],pd:[['tiles',{}],['stripes',{c:'rgba(255,200,60,.5)',w:30}]],pe:[['stripe',{c:'#ff5a8a',c2:'#ffffff'}]],
  tall:[['umbrella',3,.9,1.15,34,30,{ry:'sm'}],['surf',2,.95,1.2,14,10,{ry:'sm'}],['lolliA',1.4,.9,1.2,30,26,{ry:'sm'}],['balloonA',1.2,.8,1.1,36,0,{hv:[2,3.6]}],['iceCream',1.4,.9,1.25,20,16,{ry:'sm'}]],
  low:[['beachBall',2.6,.6,1,18,16],['duck',2,.7,1,18,14,{ry:'sm'}],['donut',1.6,.8,1.1,24,20]],
  bg:[BLOB(['#58c4e8','#6cd0f0']),['balloonA',1.6,1.6,2.4,110,0,{hv:[5,9]}],['rbow',.8,2.2,3,200,0,{ry:'sm'}]],hero:[['duck',1,2.6,3,66,60,{ry:.35}],['cupcake',1,1.1,1.2,56,50,{ry:'sm'}],['iceCream',1,1.7,1.9,40,34,{ry:.2}]],pools:{mat:'water',big:1,small:0},mid:[['beachBall',4,.6,.9,18]],TC:['#6ad0a0','#7ae0b0'],PC:['#ffffff','#ffd23f','#ff7ab0'],
  pk:{tex:'bubble',col:'#ffffff',size:.5,add:false,mo:'rise',vy:1.2},env:['#f0fdff','#fff8e8',1.02,32,76,'#58c4e8','#b8f2ff',1],gate:['#ff5a8a','#ffffff','#ffd23f'],gtop:'cherry'},
 whale:{pal:['#d8dcb8','#c8cca6','#f6eed0'],gd:[['tiles',{c:['#dce0bc','#e6e6c8','#ccd4ac'],s:120,l:'rgba(120,140,110,.3)'}],['wavelines',{c:['rgba(70,140,200,.4)','rgba(255,255,255,.6)'],n:12}],['puddles',{c:'rgba(50,140,230,.6)',l:'rgba(230,246,255,.9)',n:26}]],pd:[['planks',{c:'#a87c52',c2:'#9a6e46',l:'#64462a',w:38}]],pe:[['rope',{c:'#ffe9b0',l:'#c8893a'}]],
  tall:[['crate',1.8,.9,1.2,26,24,{ry:'sm'}],['anchor',1.1,1,1.25,24,18,{ry:'sm'}],['lampX',.8,.9,1.1,18,14,{ry:'sm',gl:[3.15,2.6,'#ffe9a0']}],['flagP',1.4,1,1.2,16,12,{ry:'sm'}],['rock2',1.6,.9,1.3,36,34,{c:['#8296ae','#728aa4']}]],
  low:[['barrel',1.2,.6,.8,18,16],['crate',1,.5,.7,18,16,{ry:'sm'}],['post',1.4,1,1.3,10,8],['rock',2,.5,.9,22,20,{c:['#8296ae','#96aac0']}]],
  bg:[['ship',1.2,1.1,1.4,240,0,{ry:'sm'}],['mountain',1.2,.9,1.3,190,0,{c:['#90acd0']}],BLOB(['#6c94c4','#7ca4d0'])],hero:[['ship',1,.95,1.05,150,0,{ry:.15}],['stormTower',1,1,1.1,56,48,{ry:'sm',gl:[7.7,5,'#fff2a0']}],['anchor',1,1.7,1.9,36,30,{ry:.2}]],pools:{mat:'water',big:1,small:0},TC:['#6ca884','#7cb894'],PC:['#ffffff','#8296ae'],
  pk:{tex:'feather',col:'#ffffff',size:.42,add:false,mo:'wind'},env:['#eaf2ff','#fff2dc',1,28,68,'#5c88bc','#c0d8f4',1],gate:['#2f5fb0','#ffffff','#ffc83a'],gtop:'sun',gg:'#ffeaa0'},
 dolphin:{pal:['#ffdcc0','#f8ccac','#fff6e0'],gd:[['blobs',{c:['#7ae8e0','#9af0ea'],r:80,a:.5,n:20}],['ripples',{c:'rgba(255,170,150,.45)',n:30}],['dots',{c:['#ffffff','#ff8ab0','#ffd23f'],n:18,r:3}]],pd:[['rainbow',{}]],pe:[['puffs',{c:'rgba(255,255,255,.95)'}]],
  tall:[['coral',3,1,1.5,30,24],['palm',2.2,.9,1.2,36,30],['goldStar',1.8,.9,1.2,18,14,{ry:'sm'}],['balloonA',.8,.8,1,36,0,{hv:[2,3.6]}],['starPil',.8,.8,1,22,18]],
  low:[['conch',2,.9,1.3,18,12],['starfish',2.4,.9,1.4,18,0,{c:['#ff8a5a','#ffb03f','#ff7aa8','#8a8aff']}],['shell',2,.8,1.2,18,12,{c:['#ffd0e0','#c8f4ff','#ffffff']}],['coral',1.4,.5,.8,20,16]],
  bg:[['rbow',1.4,2.4,3.2,200,0,{ry:'sm'}],['island',1.4,1.8,2.6,110,0,{hv:[3,6]}],BLOB(['#58d4dc','#74e0e4'])],hero:[['sandcastle',1,1.2,1.35,60,50,{ry:'sm'}],['rbow',1,1,1.1,80,0,{ry:.1}],['goldStar',1,2,2.2,40,34,{ry:.2}]],pools:{mat:'water',big:1,small:0},mid:[['starfish',8,.8,1.2,18,{c:['#ff8a5a','#ffb03f','#ff7aa8','#8a8aff']}]],TC:null,PC:['#ffffff','#ff9ab8','#7ae8e0'],
  pk:{tex:'star',col:'#ffffff',size:.42,add:false,mo:'float',tw:1,multi:['#ffd23f','#ffffff','#ff9ad0','#7ae8ff']},env:['#f0fcff','#fff0e4',1.03,32,76,'#58d4dc','#b8f4fa',1],gate:['#28b8d8','#ffffff','#ff8ab0'],gtop:'shell',gg:'#fff2b8'},
 squid:{pal:['#7280c4','#6472b6','#a8a0d8'],gd:[['swirls',{c:['rgba(80,60,170,.5)','rgba(150,220,255,.4)'],n:40,w:6}],['blobs',{c:['#4a3aa0','#ff7ad0'],r:70,a:.3,n:26}],['glowdots',{c:['#a8f4ff','#ffc8f4'],n:14}]],pd:[['planks',{c:'#8a6a9a',c2:'#7c5e8c',l:'#4a3464',w:36}]],pe:[['dots',{c:'#ffd23f',c2:'#ff8ae0',r:4.5,glow:1,s:28}]],
  tall:[['cannon',2,1,1.25,30,26,{ry:'sm'}],['coral',1.6,1,1.5,30,24,{c:['#ff8ae0','#a88aff']}],['rock2',1.8,.9,1.4,36,34,{c:['#4a4a94','#5a58a8']}],['lantern',.45,.95,1.15,18,12,{ry:'sm',gl:[2.05,2.6,'#ffb0f0']}],['flagP',.8,1,1.2,16,12,{ry:'sm'}]],
  low:[['pumpkin',2.6,.6,.9,20,16,{ry:'any',c:['#4ac85a','#3ab04a']}],['barrel',1.6,.6,.9,18,16],['glowMush',1,.6,1,16,12,{c:['#7af0ff','#ff9ae0'],gl:[.7,1.5,'#c8f0ff']}],['chest',.8,.8,1,26,24,{ry:'sm'}]],
  bg:[['ship',1,1.2,1.5,240,0,{ry:'sm'}],BLOB(['#46489c','#5456ac']),['coral',1.8,2.4,3.4,100,0,{c:['#ff8ae0','#a88aff']}]],hero:[['shipwreck',1,1,1.05,90,70,{ry:'sm'}],['cannon',1,1.9,2.1,54,48,{ry:.3}],['chest',1,1.6,1.8,40,36,{ry:.2}]],TC:null,PC:['#a8a0d8','#ff9ae0'],gs:1,glowG:1,
  pk:{tex:'bubble',col:'#e8e4ff',size:.5,add:true,mo:'rise',vy:1,multi:['#a8f0ff','#ffb8f0','#ffffff']},env:['#d4d4ff','#f0e0ff',.98,28,66,'#343484','#8a80d4',.15],gate:['#5a3ab0','#ffd23f','#ff7ad0'],gtop:'star',gg:'#ffb8f0'},
 keytown:{pal:['#f2b08e','#e49a78','#fff0d0'],gd:[['tiles',{c:['#f2b08e','#eca482','#f7bc9c'],brick:1,s:72,l:'rgba(255,240,215,.75)'}],['dots',{c:['#ffd23f','#3fb8b0','#ffffff'],n:22,r:4}]],pd:[['cobble',{c:['#fff0d0','#f8e2b8','#fff8e4'],l:'rgba(190,130,90,.4)'}]],pe:[['line',{c:'#3fb8b0',w:8}]],
  tall:[['acornHouse',1.4,.75,.9,46,40,{ry:'sm'}],['lampX',1.6,.9,1.1,18,14,{ry:'sm',gl:[3.15,2.6,'#ffe9a0']}],['treeB',1.8,.85,1.1,50,46],['chest',1.4,1,1.3,28,24,{ry:'sm'}],['flagM',1.2,.9,1.1,16,12,{ry:'sm'}]],
  low:[['chest',1.6,.6,.85,22,20,{ry:'sm'}],['flowers',3,.9,1.3,18,0],['barrel',1.2,.6,.85,20,18],['bush',2,.6,1,26,22,{c:['#58c0a0','#6ad0b0']}]],
  bg:[['castle',1.2,1.3,1.7,200,0,{ry:'sm'}],['acornHouse',2,1.5,2,110,0,{ry:'sm'}],BLOB(['#7ad0a8','#90dcb8'],2)],hero:[['chest',1,2,2.2,50,44,{ry:'sm'}],['acornHouse',1,.95,1.05,70,60,{ry:'sm'}]],mid:[['flowers',6,.8,1.1,16]],TC:['#6ac0a0','#7ad0b0'],FL:1,PC:['#fff0d0','#3fb8b0','#ffd23f'],
  pk:{tex:'star',col:'#ffe27a',size:.36,add:false,mo:'float',tw:1},env:['#fff6e4','#fff0d4',1,30,72,'#7ad0a8','#ffdcb4',.95],gate:['#2fa8a0','#ffd23f','#ff7a5a'],gtop:'lantern',gg:'#ffd23f'},
 snowball:{pal:['#d4e6ff','#bcd4f8','#ffffff'],gd:[['drifts',{c:'rgba(120,160,235,.35)'}],['tracks',{c:'rgba(140,175,235,.4)'}],['dots',{c:['#ffffff'],n:9,r:5}]],pd:[['ice',{}]],pe:[['stripe',{c:'#ff8a3a',c2:'#ffffff'}]],
  tall:[['pine',3,.85,1.25,42,40],['snowman',.9,1,1.3,32,28,{ry:'sm'}],['snowpile',2.5,1.1,1.7,38,24],['flagM',1.2,.9,1.1,16,12,{ry:'sm'}]],
  low:[['snowpile',4,.6,1,28,18],['snowman',.7,.55,.7,20,16,{ry:'sm'}],['penguin',1,.7,1,16,14,{ry:'sm'}],['bush',1,.6,.9,26,22,{c:['#9ec4f4','#b0d2fa']}]],
  bg:[['mountain',2.5,1.2,1.7,190,0],['pine',2,1.7,2.4,70,0],BLOB(['#e4f0ff','#ffffff'],2)],hero:[['snowman',1,1.9,2.1,60,50,{ry:'sm'}],['igloo',1,1.05,1.15,60,50,{ry:'sm'}]],TC:null,PC:['#ffffff','#ff8a3a'],
  pk:{tex:'snow',col:'#ffffff',size:.46,add:false,mo:'fall',sw:1,vy:1.1},env:['#eef4ff','#fff0e4',.97,30,74,'#c4d8f8','#e0ecff',.95],gate:['#ff8a3a','#ffffff','#4a90f0'],gtop:'crystal',gg:'#dff2ff'},
 brick:{pal:['#ffc93a','#f4b820','#ffe89a'],gd:[['tiles',{c:['#ffc93a','#ffd152','#fbc02c'],s:64,r:6,l:'rgba(224,150,10,.45)'}],['dots',{c:['#ffe28a'],n:7,r:9}]],pd:[['planks',{c:'#5ab0ff',c2:'#4aa0f4',l:'#d8f0ff',w:46}]],pe:[['stripe',{c:'#2f3444',c2:'#ffd23f'}]],
  tall:[['blocks',3,.95,1.45,24,22,{ry:'any'}],['crateM',2,.9,1.3,26,24,{ry:'sm'}],['gearUp',1.2,.8,1.1,26,22,{ry:'sm'}],['pipes',.25,.8,1,26,22,{ry:'sm'}]],
  low:[['blocks',1.3,.45,.7,18,16,{ry:'any'}],['barrel',1.5,.6,.9,18,16],['crateM',1.5,.5,.7,18,16,{ry:'sm'}]],
  bg:[['blocks',3,2.4,3.6,70,0,{ry:'any'}],['blockCastle',1.2,1.5,2,150,0,{ry:'sm'}],['factory',.5,1,1.3,160,0,{ry:'sm'}]],hero:[['blocks',1,1.7,1.9,46,40,{ry:'sm'}],['crateM',1,1.6,1.8,44,38,{ry:'sm'}]],TC:null,PC:['#ff5a4a','#4aa8ff','#5ad06a'],
  pk:{tex:'dot',col:'#ffffff',size:.28,add:false,mo:'wind',multi:['#ff7a5a','#ffffff','#5ab0ff']},env:['#fffae8','#fff0c8',1,30,74,'#ff9a5a','#ffe0a0',1],gate:['#ff5a4a','#4aa8ff','#5ad06a'],gtop:'star',gg:'#ffe27a'},
 toybox:{pal:['#a8e4d8','#8ed4c8','#ffc0d4'],gd:[['tiles',{c:['#ffb4cc','#a8e4d8','#fff0c0','#ffd0a8','#c8c0ff'],s:130,r:16,l:'rgba(255,255,255,.95)'}],['stars',{n:26}]],pd:[['planks',{c:'#ff94b8',c2:'#ff84ac',l:'#ffe4ee',w:40}]],pe:[['rope',{c:'#fff4d8',l:'#e0a060'}]],
  tall:[['gummy',1,.8,1.1,30,26,{ry:'sm',c:['#c88a5a','#ff9ab8','#7ac8f0']}],['top',1.8,1,1.5,20,16,{ry:'any'}],['soldier',1.2,.9,1.2,18,16,{ry:'sm'}],['duck',1.2,1.2,1.7,26,22,{ry:'sm'}],['drum',1.2,.9,1.2,26,22]],
  low:[['beachBall',2.5,.6,1,18,16],['duck',2,.6,.9,18,14,{ry:'sm'}],['top',1.2,.5,.8,14,12,{ry:'any'}],['drum',1,.45,.65,16,14]],
  bg:[['gummy',.8,2.6,3.6,90,0,{ry:'sm',c:['#c88a5a','#ff9ab8','#7ac8f0']}],['duck',1.2,3,4,100,0,{ry:'sm'}],['balloonA',1,1.6,2.2,110,0,{hv:[5,9]}]],hero:[['duck',1,2.1,2.3,46,40,{ry:'sm'}],['gummy',1,1.4,1.5,46,40,{ry:'sm',c:['#c88a5a']}],['piano',1,1,1.1,80,70,{ry:'sm'}]],TC:null,PC:['#ffd23f','#ffffff','#7ac8f0'],
  pk:{tex:'sprk',col:'#ffffff',size:.28,add:false,mo:'float',sw:1,multi:['#ff6a9a','#ffd23f','#5ac8f0','#ffffff']},env:['#fff4f8','#fff0e0',1.02,30,72,'#ffa8c4','#ffe0ec',1],gate:['#ff6a9a','#5ac8c0','#ffd23f'],gtop:'heart',gg:'#ffb8d0'},
 mine:{pal:['#7a4e34','#6a4028','#a87448'],gd:[['blobs',{c:['#94603e','#5e3822'],r:80,a:.4,n:34}],['cracks',{c:'#53301c',n:44,w:4}],['glowdots',{c:['#ffd23f','#fff0a0'],n:10}]],pd:[['planks',{c:'#b47e4c',c2:'#a47040',l:'#6a4326',w:36}]],pe:[['line',{c:'#c8d0dc',w:7}],['dots',{c:'#ffd23f',c2:'#fff2a0',r:4.5,glow:1,s:30}]],
  tall:[['cluster',2.4,.8,1.2,30,24,{c:['#ffc93a','#ffe07a','#ff9a3a'],gl:[.9,2.2,'#ffd86a']}],['stalag',2.5,.9,1.4,28,24,{c:['#8a5a3c','#9a6846']}],['cart',1.6,.9,1.15,30,26,{ry:'sm'}],['lantern',1.8,.9,1.1,18,12,{ry:'sm',gl:[2.05,2.4,'#ffb04a']}],['crate',1.5,.8,1.1,26,24,{ry:'sm'}]],
  low:[['crystal',2.2,.6,1,18,14,{c:['#ffd23f','#ffb02a'],gl:[.9,1.5,'#ffe27a']}],['barrel',2,.6,.9,20,18],['rock',2.5,.5,1,24,22,{c:['#8a5a3c','#9a6846']}],['crate',1,.5,.7,18,16,{ry:'sm'}]],
  bg:[['mesa',2,1,1.4,180,0,{c:['#5e3822','#6a4028']}],['cluster',1.6,2.6,3.6,100,0,{c:['#ffc93a','#ffe07a']}],['rock2',2,2.6,3.8,120,0,{c:['#6a4028','#7a4e34']}]],hero:[['cart',1,1.7,1.9,50,44,{ry:'sm'}],['cluster',1,1.5,1.7,46,40,{c:['#ffc93a'],gl:[.9,3,'#ffd86a']}]],TC:null,PC:['#ffd23f','#a87448'],glowG:1,
  pk:{tex:'star',col:'#ffe27a',size:.4,add:true,mo:'float',tw:1},env:['#ffe4c0','#ffd8a0',.98,26,62,'#4a2a1a','#8a5a3a',.1],gate:['#8a5a34','#ffd23f','#c8d0dc'],gtop:'crystal',gg:'#ffd23f'},
 mole:{pal:['#cf9a5c','#bd8648','#f2d49a'],gd:[['craters',{c:'#a8703a',l:'#e8bc80',n:78}],['blobs',{c:['#8cc850','#9ad65e'],r:90,a:.75,n:70}],['grass',{}]],pd:[['cobble',{c:['#f2d49a','#e8c684','#f8e0b0'],l:'rgba(140,90,40,.35)'}]],pe:[['tufts',{c:'#6ab040'}]],
  tall:[['stump',2,1,1.5,30,26],['barrel',2.2,1,1.3,24,22],['mushR',1.2,.8,1.1,34,30,{ry:'sm'}],['blob',2,1.1,1.5,44,0,{sx:[1.2,1.6],sy:[.9,1.2],sz:[1,1.3],c:['#9a6234','#8a5428'],y0:-.1}],['flagM',1.2,1,1.2,16,12,{ry:'sm'}]],
  low:[['blob',2.6,.6,.9,30,0,{sx:[1.2,1.6],sy:[.7,1],sz:[1,1.3],c:['#9a6234','#8a5428'],y0:-.1}],['barrel',1.8,.6,.85,20,18],['mush',2,.8,1.2,18,14],['flowers',2,.9,1.2,18,0]],
  bg:[BLOB(['#9a6234','#b07840']),['mushR',1.2,2.2,3,110,0,{ry:'sm'}],['mesa',1,1,1.4,180,0,{c:['#c88a50']}]],hero:[['barrel',1,1.9,2.1,44,38,{ry:'sm'}],['mushHouse',1,1,1.1,90,80,{ry:'sm'}]],TC:['#7ab84a','#8ac85a'],FL:1,PC:['#f2d49a','#8a5428'],
  pk:{tex:'leaf',col:'#ffffff',size:.42,add:false,mo:'fall',sw:1,vy:.7,multi:['#8cc850','#d8a050','#ffd23f']},env:['#fff4dc','#ffe8c0',1,28,70,'#9a6234','#ecc890',.85],gate:['#8a5428','#ffd23f','#ff7a9a'],gtop:'star',gg:'#ffd23f'},
 chick:{pal:['#cde88a','#bfdf78','#fff0b0'],gd:[['grass',{}],['blobs',{c:['#fff4a8','#ffd8e4','#c8f0ff'],r:78,a:.45,n:24}],['dots',{c:['#ffffff','#ffd23f','#ff9ac0','#7ac8ff'],n:14,r:5}]],pd:[['checker',{s:92,c:['#fff4c0','#ffe08a','#ffeef4','#fff8dc']}]],pe:[['dots',{c:'#ff9ac0',c2:'#ffffff',r:5.5}]],
  tall:[['duck',2.4,1.5,2.1,34,28,{ry:'sm'}],['blocks',2.4,1,1.3,28,24,{ry:'sm'}],['treeA',2.2,.85,1.1,50,46,{}],['top',1.3,1.3,1.7,26,22,{ry:'sm'}],['lolliA',.9,.8,1,30,26,{ry:'sm'}]],
  low:[['duck',2.5,.7,1,18,14,{ry:'sm'}],['flowers',3,.9,1.3,18,0],['blocks',1.2,.6,.8,18,16,{ry:'any'}],['bush',1.6,.6,.95,26,22,{c:['#8fd45a','#a4e06c']}]],
  bg:[BLOB(['#a8dc6a','#c0e880']),['duck',1.3,4,5.4,130,0,{ry:'sm'}],['rbow',.8,2.4,3.1,200,0,{ry:'sm'}],['balloonA',1,1.6,2.2,110,0,{hv:[5,9]}]],
  hero:[['barn',1,.95,1.05,80,70,{ry:'sm'}],['blocks',1,1.7,2,44,38,{ry:'sm'}]],mid:[['flowers',6,.8,1.1,16]],TC:['#9ad85a','#b0e470'],FL:1,PC:['#fff0b0','#ffffff','#ffc0d8'],
  pk:{tex:'feather',col:'#ffffff',size:.46,add:false,mo:'fall',sw:1,vy:.55,multi:['#ffe86a','#ffffff','#ffd0e0']},env:['#fffbe8','#fff4d8',1.02,32,76,'#a8dc6a','#e8f4b8',1],gate:['#ff9ac0','#ffe04a','#7ac8ff'],gtop:'sun',gg:'#fff2a8'},
 bull:{pal:['#dcb27c','#d0a46c','#b0623a'],gd:[['rows',{c:'rgba(170,110,40,.32)',l:'rgba(255,232,150,.5)'}],['prints',{c:'rgba(130,76,30,.35)'}],['dots',{c:['#fff0b0','#b8783a'],n:16,r:3}]],pd:[['planks',{c:'#c88a52',c2:'#bc7e48',l:'#8a5428',w:34}]],pe:[['stripe',{c:'#e8483a',c2:'#fff4e0'}]],
  tall:[['haybale',4,1,1.4,30,28,{ry:'sm'}],['cac1',2,.9,1.25,30,28,{}],['crate',1.6,1,1.3,28,26,{ry:'sm'}],['windmill',1.2,.85,1,42,38,{ry:'sm'}],['scarecrow',.4,.95,1.1,24,20,{ry:'sm'}]],
  low:[['barrel',2.4,.7,1,20,18],['haybale',2,.5,.75,20,18,{ry:'sm'}],['tuft',2.4,1.6,2.4,10,0,{c:['#b8a048','#ccb860','#98883a']}],['cacBall',1.2,.7,1,22,20]],
  bg:[['mesa',2,1,1.5,180,0,{c:['#f09a5a','#e88848']}],BLOB(['#c8a468','#b89458'],1),['barn',1,1.6,2,150,0,{ry:'sm'}]],
  hero:[['barn',2,1.05,1.15,80,70,{ry:'sm'}]],TC:['#a8a048','#98903c'],PC:['#c88a52','#ffe0a0','#e8483a'],
  pk:{tex:'dot',col:'#ffe8b0',size:.3,add:false,mo:'wind'},env:['#fff0d8','#ffdca8',1.01,30,72,'#c08a50','#ffd8a0',.9],gate:['#b0632e','#fff0d0','#e8483a'],gtop:'star'},
 hide:{pal:['#5fae48','#54a03e','#c0dc80'],gd:[['blobs',{c:['#3f8e38','#86d060'],r:80,a:.42,n:32}],['grass',{}],['leaves',{c:['#3f9a3a','#a0e070','#7ac850'],n:9}]],pd:[['stones',{c:'#d8e8a0',l:'#9abc60',s:48}]],pe:[['tufts',{c:'#3f963a'}]],
  tall:[['fern',4,1.4,2.1,34,26],['treeJg',2.4,.9,1.2,50,46,{}],['bush',3,1.3,1.9,40,36,{c:['#3f9a3c','#54b04a','#76c858']}],['bambooCl',1.3,.85,1.15,30,24]],
  low:[['bush',3.6,.7,1.1,26,22,{c:['#4aa844','#66bc50','#8ad460']}],['fern',3,.6,1,22,18],['mush',1.4,.8,1.2,18,14],['hibis',1.6,.8,1.1,16,0,{ry:'sm'}]],
  bg:[BLOB(['#3a8a3a','#4a9a42'],2),['treeJg',2,1.7,2.3,90,0,{}],['fern',1.6,3,4.4,110,0]],
  hero:[['hutJ',1,1.05,1.15,60,50,{ry:'sm'}],['bush',2,2.1,2.5,54,46,{c:['#4aa844','#66bc50']}]],mid:[['mush',5,.6,.9,16]],TC:['#3f9a38','#52ae44','#76c858'],FL:1,PC:['#d8e8a0','#ff9ac8','#ffffff'],
  pk:{tex:'leaf',col:'#ffffff',size:.5,add:false,mo:'fall',sw:1,vy:.7},env:['#f0ffe4','#fff8e0',1,28,68,'#3a8a3a','#a0d880',1],gate:['#3f9a3c','#d8f08a','#ff8ac0'],gtop:'leaf'},
 honey:{pal:['#f6c048','#ecb23a','#fff0c0'],gd:[['blobs',{c:['#ffe27a','#e8931e'],r:74,a:.45,n:30}],['puddles',{c:'rgba(232,132,20,.55)',n:52}],['dots',{c:['#fff8d0','#b06ae0','#ffffff'],n:14,r:4}]],pd:[['cobble',{c:['#ffdc7a','#ffd060','#ffe89a'],l:'rgba(190,110,20,.5)'}]],pe:[['puffs',{c:'#ffa820'}]],
  tall:[['treeMp3',2,.9,1.2,50,46,{}],['mushY',1.6,1,1.4,34,30,{ry:'sm'}],['jellyB',2.2,1,1.4,30,26,{c:['#ffa81e','#ffc23a','#f08a14'],ry:'sm'}],['treeA',1.3,.85,1.1,50,46,{}]],
  low:[['flowers',2.2,1,1.4,18,0],['jellyB',2.2,.45,.7,20,18,{c:['#ffb020','#ffd04a'],ry:'sm'}],['stump',1.3,.8,1.1,22,20],['bush',2,.6,1,26,22,{c:['#7ab83e','#94cc4c']}],['urn',1.3,.9,1.2,16,14]],
  bg:[BLOB(['#e8a430','#f2b844','#8ac04a'],1),['treeMp3',2,1.6,2.2,90,0,{}],['mushY',1.2,2.2,3,110,0,{ry:'sm'}]],
  hero:[['acornHouse',2,1.05,1.15,80,70,{ry:'sm'}]],mid:[['flowers',4,.8,1.2,16]],TC:['#a8b83a','#c0c848','#8cb43c'],FL:1,PC:['#fff0c0','#ffa820','#b06ae0'],
  pk:{tex:'dot',col:'#ffe060',size:.36,add:true,mo:'float',tw:1},env:['#fff6d8','#ffe8a8',1.02,30,70,'#d8942a','#ffe298',1],gate:['#ff9e1a','#fff0b0','#8a5a2a'],gtop:'flower',gg:'#ffe27a'},
 parade:{pal:['#e2f0fa','#d2e6f6','#e8485a'],gd:[['drifts',{c:'rgba(130,180,230,.3)'}],['sprinkles',{c:['#ff5a7a','#ffd23f','#4aa8ff','#5ad08a','#b07aff'],n:9}]],pd:[['stripes',{c:'rgba(255,255,255,.26)',w:46}]],pe:[['line',{c:'#ffd23f',w:7}],['dots',{c:'#ffffff',r:4,glow:1,s:28}]],
  tall:[['penguin',3,1.4,1.9,32,28,{ry:'sm'}],['pine',2.2,.85,1.15,42,40],['drum',1.6,1.1,1.4,30,26],['soldier',1.4,1,1.25,20,18,{ry:'sm'}],['balloonA',1.2,.8,1.05,34,0,{hv:[2.4,4]}]],
  low:[['penguin',2.6,.75,1,16,14,{ry:'sm'}],['snowpile',2.2,.6,1,28,18],['drum',1.2,.55,.75,18,16],['giftR',1,.6,.9,18,16,{ry:'sm'}]],
  bg:[['mountain',1.6,1,1.4,190,0],['iceberg',1.4,2.4,3.2,120,0],['balloonA',1.6,1.6,2.4,110,0,{hv:[5,9]}]],
  hero:[['igloo',1,1.1,1.2,60,50,{ry:'sm'}],['drum',1,1.9,2.2,46,40]],TC:null,PC:['#ffffff','#ffd23f','#4aa8ff'],
  pk:{tex:'sprk',col:'#ffffff',size:.3,add:false,mo:'fall',sw:1,vy:1.1,multi:['#ff5a7a','#ffd23f','#4aa8ff','#5ad08a','#ffffff']},env:['#f0f8ff','#fff8f0',1,30,72,'#b0d0ec','#def0fc',1],gate:['#2f4a8a','#ffffff','#ffd23f'],gtop:'note',gg:'#fff2a8'},
 rhino:{pal:['#cf7a4e','#c26c42','#f0c48a'],gd:[['ripples',{c:'rgba(120,44,24,.32)',n:30}],['cracks',{c:'#8a3e26',n:46,w:3}],['prints',{c:'rgba(110,40,24,.38)'}]],pd:[['tiles',{c:['#f0c890','#e6ba80','#f6d4a0'],s:88,l:'rgba(150,70,34,.45)'}]],pe:[['stripe',{c:'#7a3ab0',c2:'#ffd23f'}]],
  tall:[['spire',3,.9,1.4,36,32],['pillar',2.4,1,1.25,26,22],['drum',2.2,1.3,1.7,34,30],['lantern',.7,1.1,1.3,18,12,{ry:'sm',gl:[2.05,2.6,'#ff8a3a']}],['pillarB',1,.95,1.15,30,26,{ry:'sm'}]],
  low:[['rock',3,.6,1.1,24,22,{c:['#a8543a','#8f4630']}],['drum',1.2,.55,.75,18,16],['barrel',1.2,.7,.95,20,18],['tuft',1.6,1.4,2.1,10,0,{c:['#c8963a','#b0802e']}]],
  bg:[['templeFront',1.2,1.4,1.7,170,0,{ry:'sm'}],['mesa',2,1,1.5,180,0,{c:['#c8603e','#b85236']}],['spire',1.4,2.6,3.6,120,0]],
  hero:[['drum',1,2.4,2.7,56,48],['lionSt',1,1.2,1.35,40,36,{ry:'sm'}]],TC:null,PC:['#f0c890','#7a3ab0','#ffd23f'],
  pk:{tex:'dot',col:'#ffa040',size:.34,add:true,mo:'rise',vy:1.2},env:['#ffecd8','#ffd0a0',.99,29,68,'#a8482e','#f0a070',.8],gate:['#7a3ab0','#ffd23f','#ff5a3a'],gtop:'flame',gg:'#ffb03a'},
 warp:{pal:['#6a5ab0','#5a4aa0','#a89ae8'],gd:[['tiles',{c:['#6a5ab0','#7262ba','#6252a6'],s:104,l:'rgba(120,240,255,.22)'}],['swirls',{c:['rgba(90,232,255,.75)','rgba(255,160,70,.75)'],n:46,w:4}],['stars',{n:9}]],pd:[['bricks',{c:['#b4aaf0','#a89ce6','#c0b8f6'],l:'rgba(70,50,140,.35)',w:64,h:30}],['tracks',{c:'rgba(74,56,140,.6)'}]],pe:[['stripe',{c:'#ff9a3a',c2:'#5ae8ff'}]],
  tall:[['orbLamp',2.5,.9,1.1,18,14,{gl:[2.05,2.4,'#8af2ff']}],['crystal',2,1,1.4,24,18,{c:['#5ae8ff','#ff9a4a'],gl:[.9,1.9,'#bff6ff']}],['lampX',2,.9,1.1,18,14,{ry:'sm',gl:[3.15,2.4,'#ffc88a']}],['crateM',1.5,.8,1.1,26,24,{ry:'sm'}]],
  low:[['giftB',1.5,.7,1,18,16,{ry:'sm'}],['crystal',2,.6,.9,18,14,{c:['#5ae8ff','#ff9a4a'],gl:[.9,1.4,'#bff6ff']}],['crateM',1.5,.5,.7,18,16,{ry:'sm'}],['starFl',2,.8,1.1,18,0]],
  bg:[['planet',2,3.5,5.5,200,0,{hv:[4,8],c:['#5ae8ff','#ff9a4a','#ff8ad8'],ringed:1}],['ringArc',1,1.8,2.3,160,0,{ry:'sm'}]],hero:[['portal',2,1,1.1,70,60,{ry:'sm',gl:[2.6,5,'#7af0ff']}],['rocket',1,1.2,1.35,40,36,{ry:0}]],TC:null,PC:['#5ae8ff','#ff9a4a','#ffffff'],gs:1,glowG:1,
  pk:{tex:'star',col:'#ffffff',size:.42,add:true,mo:'rise',vy:.9,multi:['#5ae8ff','#ffb06a','#ffffff']},env:['#d0c8ff','#e4dcff',.97,28,66,'#3a2a78','#6a5ab0',0],gate:['#4a3a98','#5ae8ff','#ff9a3a'],gtop:'planet',gg:'#8af2ff'},
 clock:{pal:['#cbb8e4','#bba6d8','#fff0d0'],gd:[['tiles',{c:['#cbb8e4','#d4c2ea','#c0acdc'],s:88,l:'rgba(255,240,200,.6)'}],['swirls',{c:['rgba(224,160,50,.5)'],n:60,w:4}]],pd:[['cobble',{c:['#fff0d0','#f6e2b8','#fff8e4'],l:'rgba(190,140,60,.35)'}]],pe:[['line',{c:'#d8942a',w:7}],['dots',{c:'#fff2b0',r:3.5,s:30}]],
  tall:[['gearUp',2,.8,1.25,26,22,{ry:'sm',c:['#ffc84a','#3fc0b0','#f09a5a']}],['metro',4,1,1.35,20,18,{ry:'sm'}]],
  low:[['metro',2.5,.5,.7,14,12,{ry:'sm'}],['bush',1.8,.6,.95,26,22,{c:['#4cc0a8','#5ed0b4']}]],
  bg:[['gearUp',2,3,4.6,130,0,{ry:'sm',c:['#ffd87a','#8ad8cc','#c8b0f0']}],BLOB(['#a890d0','#b8a2dc'],3),['stormTower',1,1.3,1.6,120,0,{ry:'sm'}]],hero:[['stormTower',1,.95,1.05,60,50,{ry:'sm',gl:[7.7,4,'#ffe9a0']}],['armil',1,1,1.15,60,50,{ry:'sm',gl:[3.3,3.4,'#ffe9a0']}]],TC:['#4cc0a8','#5ed0b4'],PC:['#ffc84a','#3fc0b0','#ffffff'],
  pk:{tex:'dot',col:'#ffe08a',size:.32,add:false,mo:'float',tw:1},env:['#faf4ff','#fff0d8',1,30,72,'#a890d0','#dccdf0',1],gate:['#8a68c0','#ffc84a','#3fc0b0'],gtop:'sun',gg:'#ffe9a0'},
 giant:{pal:['#f0cc7a','#e4bc66','#fff2c8'],gd:[['rows',{c:'rgba(226,160,60,.28)',l:'rgba(255,246,200,.5)',s:62}],['dots',{c:['#ff7a4a','#ffffff','#5ac0e8'],n:15,r:5}],['blobs',{c:['#8ad05a'],r:90,a:.5,n:26}]],pd:[['stones',{c:'#fffbe8',l:'#e0b060',s:52}]],pe:[['tufts',{c:'#6ac04a'}]],
  tall:[['treeA',2.5,1.2,1.6,60,54],['mushR',2,1.3,1.8,46,40,{ry:'sm'}],['goldStar',1.5,1.4,1.9,26,22,{ry:'sm'}],['blocks',1.5,1.2,1.5,34,30,{ry:'sm'}]],
  low:[['barn',1.6,.24,.32,26,22,{ry:'sm'}],['windmill',1.6,.32,.4,18,16,{ry:'sm'}],['mushHouse',1.2,.26,.34,26,22,{ry:'sm'}],['treeB',2.4,.28,.4,18,16],['flowers',2,1,1.4,18,0]],
  bg:[['mushR',2,3.4,4.6,130,0,{ry:'sm'}],BLOB(['#a8d060','#bade70'],1.4),['goldStar',1,3.4,4.4,110,0,{ry:'sm'}]],hero:[['blockCastle',1,1.1,1.2,90,80,{ry:'sm'}],['goldStar',2,2.2,2.6,50,40,{ry:'sm'}]],TC:['#6ac04a','#7cd058'],FL:1,PC:['#ffffff','#ffc83a','#ff7a4a'],
  pk:{tex:'star',col:'#ffffff',size:.5,add:false,mo:'float',sw:1,tw:1,multi:['#ffc83a','#ffffff','#ff8a5a']},env:['#fff8e4','#fff0c8',1.02,32,76,'#a8d060','#f6e6a8',1],gate:['#ff7a4a','#fff2c8','#ffc83a'],gtop:'star',gg:'#ffe27a'},
 mirror:{pal:['#9a8ac8','#8a78b8','#e8e4ff'],gd:[['checker',{s:92,c:['#e4def8','#8f7ec2','#b8aae2']}],['glowdots',{c:['#ffffff','#ffc8f4'],n:16}]],pd:[['bricks',{c:['#d8ecff','#e8f6ff','#ccdffa'],l:'rgba(255,255,255,.95)',w:46,h:46,r:3}],['ice',{}]],pe:[['line',{c:'#ff6ac0',w:6}],['dots',{c:'#ffffff',r:3.5,glow:1,s:26}]],
  tall:[['crystal',3.5,1.2,1.9,26,20,{c:['#e8f6ff','#c0dcff','#ffc8f0'],gl:[.9,2,'#ffffff']}],['pillar',2,.95,1.15,26,22],['cluster',1.5,.9,1.2,30,22,{c:['#e8f6ff','#ffb8ec'],gl:[1.4,2.2,'#ffe0fa']}],['orbLamp',1.5,.9,1.1,18,14,{gl:[2.05,2.4,'#ffc8f4']}]],
  low:[['crystal',3,.6,1,18,14,{c:['#e8f6ff','#c0dcff','#ffc8f0'],gl:[.9,1.4,'#ffffff']}],['giftP',1.5,.7,.95,18,16,{ry:'sm'}],['starFl',2,.8,1.1,18,0]],
  bg:[['iceberg',2,1.8,2.6,160,0,{ry:'sm'}],['cluster',1.5,3,4.2,150,0,{c:['#c0dcff','#ffb8ec'],gl:[1.4,2.4,'#ffe0fa']}],['crescent',1,3,4,120,0,{hv:[6,10],ry:'sm'}]],hero:[['portal',1,1,1.1,70,60,{ry:'sm',gl:[2.6,4.6,'#ffb0ec']}],['cluster',2,1.7,2,50,40,{c:['#e8f6ff','#ffb8ec'],gl:[1.4,3,'#ffffff']}]],TC:null,PC:['#ffffff','#ff9ade','#c0dcff'],gs:1,glowG:1,
  pk:{tex:'star',col:'#ffffff',size:.45,add:true,mo:'float',tw:1,multi:['#ffffff','#ffc8f4','#c0e4ff']},env:['#ece4ff','#fff0fc',.98,28,66,'#5a4888','#a894d8',0],gate:['#d0dcf4','#ff6ac0','#ffffff'],gtop:'crystal',gg:'#ffffff'},
 firework:{pal:['#4a4888','#3e3c7a','#7a78c0'],gd:[['sprinkles',{c:['#ff5a7a','#ffd23f','#5ae0ff','#8af07a'],n:12}],['blobs',{c:['#ff5a9a','#ffb03a','#4ac8ff'],r:100,a:.34,n:26}],['stars',{n:12}]],pd:[['stripes',{c:'rgba(255,214,90,.34)',w:36}]],pe:[['bulbs',{c:['#ff5a5a','#ffd23f','#5ae0ff','#8af07a']}]],
  tall:[['rocket',1.6,.7,.9,36,32,{ry:0}],['lantern',3,.95,1.2,18,12,{ry:'sm',gl:[2.05,2.6,'#ff8a4a']}],['drum',1.5,.9,1.15,28,24],['starPil',1.8,.9,1.1,22,18,{gl:[3.85,2.8,'#ffe36a']}]],
  low:[['giftR',2,.7,1,18,16,{ry:'sm'}],['drum',1.5,.5,.7,18,16],['lantern',1.5,.6,.75,14,10,{ry:'sm',gl:[2.05,1.8,'#ff8a4a']}],['starFl',2,.8,1.2,18,0]],
  bg:[['balloonA',2,1.6,2.4,110,0,{hv:[5,9]}],['tipi',1.6,2.4,3.2,120,0,{ry:'sm'}],BLOB(['#38367a','#444290'])],hero:[['tipi',1,1.3,1.45,56,48,{ry:'sm'}],['rocket',2,1.25,1.45,42,36,{ry:0}]],TC:null,PC:['#ff5a7a','#ffd23f','#5ae0ff'],gs:1,glowG:1,
  pk:{tex:'sprk',col:'#ffffff',size:.34,add:true,mo:'fall',sw:1,vy:1.1,multi:['#ff5a7a','#ffd23f','#5ae0ff','#8af07a','#ff9aff']},env:['#c8c8ff','#ffe8d0',.95,28,66,'#1c1a50','#4a4888',0],gate:['#ff4a6a','#ffd23f','#5ae0ff'],gtop:'flame',gg:'#ffd86a'},
 eggking:{pal:['#9a5a8a','#8a4c7c','#d89ac8'],gd:[['tiles',{c:['#9a5a8a','#a26292','#8e5080'],brick:1,s:92,l:'rgba(255,190,240,.25)'}],['cracks',{c:'#6a3064',n:46,w:5,glow:'#ff8ae0'}],['glowdots',{c:['#ffd86a','#ffb0f0'],n:20}]],pd:[['bricks',{c:['#e03a5a','#d43050','#ea4a68'],l:'rgba(255,214,110,.5)',w:70,h:34}]],pe:[['line',{c:'#ffc83a',w:8}],['dots',{c:'#fff6d0',r:4,glow:1,s:30}]],
  tall:[['pillar',.9,1,1.2,26,22],['crystal',3.6,1.1,1.6,24,18,{c:['#ff7ae0','#b070ff'],gl:[.9,2.1,'#ffb0f4']}],['goldStar',1.5,1,1.3,18,14,{ry:'sm'}],['stoneLantern',1.4,1,1.2,20,16,{ry:'sm',gl:[1.78,2,'#ffc85a']}]],
  low:[['bean',2,1.1,1.7,18,14,{ry:'any',c:['#fff4dc','#ffd0ec','#e0c8ff']}],['chest',.8,.7,.9,24,20,{ry:'sm'}],['crystal',2,.6,.9,18,14,{c:['#ff7ae0','#b070ff'],gl:[.9,1.5,'#ffb0f4']}],['goldStar',1.2,.6,.8,14,12,{ry:'sm'}]],
  bg:[['castle',1,1.4,1.9,200,0,{ry:'sm'}],['darkMount',2.4,.9,1.3,190,0,{c:['#8a5aa8','#7a4a98']}],['stormCloud',1,1.6,2.2,120,0,{hv:[8,11]}]],hero:[['castle',1,.85,.95,110,90,{ry:'sm'}],['chest',2,1.3,1.5,34,30,{ry:'sm'}]],TC:null,PC:['#ffc83a','#ff8ae0','#ffffff'],gs:1,glowG:1,
  pk:{tex:'dot',col:'#ffffff',size:.36,add:true,mo:'rise',vy:1.1,multi:['#ffd86a','#ff8ae0','#d0a0ff']},env:['#ffd8f4','#ffe8d0',.98,28,66,'#5a2a5a','#a8609a',.2],gate:['#7a2a8a','#ffc83a','#ff5a7a'],gtop:'halo',gg:'#ffd86a'},
 // R35：第 14–16 章、新年廟會、無盡塔
 hotair:{pal:['#a8e08a','#96d478','#fff0c8'],gd:[['clouds',{}],['grass',{}],['dots',{c:['#ffffff','#ff9a7a','#ffe04a'],n:12,r:5}]],pd:[['checker',{s:88,c:['#ffe8c0','#ffd8a0','#fff6e0','#ffe0b0']}]],pe:[['scallop',{c:'#ff7a5a'}]],
  tall:[['balloonA',3.2,1,1.5,34,0,{hv:[2,4]}],['bigTop',1,.5,.7,46,40,{ry:'sm'}],['treeA',2,.85,1.1,50,46,{}],['flagP',1.6,1,1.3,20,16]],
  low:[['bush',2,.6,1,26,22,{c:['#7ac85a','#94dc70']}],['flowers',3,.9,1.3,18,0],['crate',1.4,.7,.95,22,20,{ry:'sm'}]],
  bg:[BLOB(['#8ccc6a','#a8e088']),['balloonA',2.6,1.8,3,110,0,{hv:[5,11]}],['rbow',.8,2.4,3.1,200,0,{ry:'sm'}]],
  hero:[['bigTop',1,1,1.1,70,60,{ry:'sm'}],['balloonA',1,1.8,2,50,0,{hv:[2,3]}]],mid:[['flowers',5,.8,1.1,16]],TC:['#7cc85a','#94d870'],FL:1,PC:['#ff7a5a','#ffe04a','#ffffff'],
  pk:{tex:'feather',col:'#ffffff',size:.44,add:false,mo:'wind'},env:['#eefaff','#fff4d8',1.03,34,80,'#8ccc6a','#d8f4ff',1],gate:['#ff6a4a','#fff0c8','#ffc02a'],gtop:'sun',gg:'#ffe08a'},
 windy:{pal:['#8fd6b0','#7cc8a0','#e0f4e8'],gd:[['swirls',{c:'rgba(255,255,255,.4)'}],['grass',{}],['blobs',{c:['#b0ecd0','#6ab890'],r:74,a:.35}]],pd:[['stripes',{c:'rgba(255,255,255,.3)',w:50}]],pe:[['dots',{c:'#4ab8c8',r:5}]],
  tall:[['windmill',3,.9,1.3,42,38,{ry:'sm'}],['pine',2,.85,1.15,42,40],['top',1.4,1.2,1.6,26,22,{ry:'sm'}],['flagP',2,1,1.35,20,16]],
  low:[['tuft',3,1.6,2.4,10,0,{c:['#5ab88a','#7ad0a0','#48a078']}],['bush',2,.6,1,26,22,{c:['#58b888','#74cc9c']}],['rock',1.4,.6,1,24,22,{c:['#a8c8c0','#90b4ac']}]],
  bg:[BLOB(['#74c49a','#8ad4ac'],1),['windmill',1.6,2,2.8,140,0,{ry:'sm'}]],
  hero:[['windmill',2,1.5,1.7,64,54,{ry:'sm'}]],TC:['#58b888','#74cc9c'],FL:1,PC:['#4ab8c8','#ffffff','#ff8a5a'],
  pk:{tex:'leaf',col:'#ffffff',size:.5,add:false,mo:'wind'},env:['#eafffa','#f4fff0',1.01,32,76,'#74c49a','#c8f0ee',1],gate:['#3aa8b8','#ffffff','#ff8a5a'],gtop:'feather'},
 kite:{pal:['#c8e070','#b8d45c','#f6e8a8'],gd:[['rows',{c:'rgba(120,160,40,.25)',l:'rgba(255,255,200,.5)'}],['grass',{}],['dots',{c:['#ffffff','#ff9ac0','#ffb03a'],n:14,r:5}]],pd:[['planks',{c:'#e0b878',c2:'#d4a864',l:'#a87c40',w:36}]],pe:[['tufts',{c:'#8ab83a'}]],
  tall:[['acacia',2.4,.9,1.2,52,46,{}],['kiteP',3.4,1,1.5,28,20,{ry:'sm'}],['haybale',1.5,1,1.3,30,28,{ry:'sm'}],['flagP',1.5,1,1.3,20,16]],
  low:[['tuft',3.6,1.5,2.4,10,0,{c:['#9ac048','#b8d860','#88ac38']}],['flowers',2.6,.9,1.3,18,0],['stump',1,.7,1,22,20]],
  bg:[BLOB(['#a8cc50','#c0dc70'],1),['kiteP',2,2.2,3.2,110,0,{ry:'sm'}],['rbow',.6,2.4,3,200,0,{ry:'sm'}]],
  hero:[['kiteP',2,1.9,2.2,44,30,{ry:'sm'}]],mid:[['flowers',6,.8,1.1,16]],TC:['#a0c848','#b8d860'],FL:1,PC:['#ff6a8a','#ffb03a','#5ab8f0'],
  pk:{tex:'dot',col:'#fff8c0',size:.34,add:false,mo:'wind'},env:['#f4ffe4','#fff6c8',1.03,34,80,'#a0c44a','#d8f0ff',1],gate:['#5ab8f0','#ffe04a','#ff6a8a'],gtop:'star'},
 trapeze:{pal:['#f0c890','#e6ba7c','#ff7a8a'],gd:[['blobs',{c:['#ffdcae','#dca868'],r:80,a:.4}],['stars',{c:'#ffffff',n:10}],['sprinkles',{c:['#ff5a7a','#ffd23f','#4aa8ff'],n:9}]],pd:[['checker',{s:90,c:['#ff8a9a','#fff0e0','#ff7a8c','#fff8ec']}]],pe:[['bulbs',{c:['#ffe04a','#ffffff','#ff5a7a']}]],
  tall:[['bigTop',1.2,.55,.8,48,42,{ry:'sm'}],['lampX',1.4,1,1.2,18,14,{ry:'sm',gl:[3.15,2.6,'#ffe9a0']}],['drum',1.8,1.2,1.5,30,26],['top',1.6,1.3,1.7,26,22,{ry:'sm'}]],
  low:[['beachBall',2.4,.8,1.2,22,20],['drum',1.4,.55,.8,18,16],['giftP',1.2,.6,.9,18,16,{ry:'sm'}]],
  bg:[['bigTop',1.5,1.6,2.3,150,0,{ry:'sm'}],['balloonA',1.6,1.6,2.4,110,0,{hv:[5,9]}]],
  hero:[['bigTop',2,1.05,1.2,72,62,{ry:'sm'}]],TC:null,PC:['#ff7a8a','#fff0e0','#ffd23f'],
  pk:{tex:'sprk',col:'#ffffff',size:.34,add:false,mo:'fall',sw:1,vy:.8,multi:['#ff5a7a','#ffd23f','#4aa8ff','#ffffff']},env:['#fff0f4','#ffe8d0',1.01,30,72,'#d89a60','#ffb8c8',.8],gate:['#e8384a','#fff6e0','#ffc83a'],gtop:'star',gg:'#ffe27a'},
 ribbon:{pal:['#f4b0e0','#ec9cd4','#fff0c0'],gd:[['swirls',{c:'rgba(255,255,255,.45)'}],['hearts',{c:['#ffffff','#ffd0e8'],n:40}],['sprinkles',{c:['#7ad8ff','#ffe04a','#ffffff','#b07aff'],n:10}]],pd:[['rainbow',{}]],pe:[['dots',{c:'#ffffff',c2:'#ffe08a',r:5,glow:1,s:26}]],
  tall:[['lolliA',2.6,.9,1.2,30,26,{ry:'sm'}],['cane',2,1,1.4,22,16,{ry:'any'}],['balloonA',1.8,.8,1.1,34,0,{hv:[2.4,4]}],['ringArc',1,.7,.9,40,34,{ry:'sm'}]],
  low:[['gummy',1.6,.8,1.1,18,16,{ry:'sm'}],['giftP',1.6,.6,.95,18,16,{ry:'sm'}],['flowers',2.4,.9,1.3,18,0]],
  bg:[BLOB(['#e890cc','#f4a8dc']),['rbow',1.6,2.4,3.4,190,0,{ry:'sm'}],['lolliA',1.4,2.4,3.2,110,0,{ry:'sm'}]],
  hero:[['bigTop',1,1,1.1,70,60,{ry:'sm'}],['ringArc',1,1.3,1.5,60,50,{ry:'sm'}]],TC:null,FL:1,PC:['#ffffff','#7ad8ff','#ffe04a'],
  pk:{tex:'petal',col:'#ffffff',size:.5,add:false,mo:'fall',sw:1,vy:.7,multi:['#ff8ad0','#8adcff','#ffe86a','#c8a0ff']},env:['#fff0fc','#fff0e0',1.03,32,76,'#e890cc','#ffe0f6',1],gate:['#b05af0','#ffffff','#ff8ad0'],gtop:'heart',gg:'#ffd0f0'},
 rocbird:{pal:['#9aa8d0','#8898c4','#d8e0f4'],gd:[['clouds',{}],['swirls',{c:'rgba(220,230,255,.35)'}],['cracks',{c:'#6a78a8',n:30,w:3}]],pd:[['clouds',{c:'#ffffff'}]],pe:[['puffs',{c:'#ffffff'}]],
  tall:[['stormCloud',2.4,1,1.4,40,34,{ry:'sm'}],['spire',2.4,1,1.5,36,32],['deadTree',1.6,1,1.3,34,28,{ry:'sm'}],['rod',1,1,1.2,22,18]],
  low:[['rock',3,.6,1.1,24,22,{c:['#7a88b0','#6878a4']}],['rod',1.2,.8,1.2,22,18],['tuft',1.6,1.4,2,10,0,{c:['#c8a868','#b89858']}]],
  bg:[['mountain',2,1,1.5,190,0],['stormCloud',2,2.4,3.4,130,0,{ry:'sm'}]],
  hero:[['stormTower',1,1.1,1.25,60,50,{ry:'sm'}],['spire',1,2,2.4,50,42]],TC:null,PC:['#ffffff','#ffe04a','#5a6aa8'],
  pk:{tex:'feather',col:'#e0ecff',size:.55,add:false,mo:'wind'},env:['#e0e8ff','#e8ecff',.97,28,66,'#6a78a8','#98a8d8',.6],gate:['#3a4a88','#ffe04a','#e0ecff'],gtop:'bolt',gg:'#ffe88a'},
 pianost:{pal:['#c0a8e8','#b298de','#ffffff'],gd:[['blobs',{c:['#d8c4f6','#a88ad8'],r:78,a:.4}],['stars',{c:'#ffffff',n:9}]],pd:[['piano',{}]],pe:[['line',{c:'#5a3a9a',w:6}]],
  tall:[['piano',2,.9,1.15,42,36,{ry:'sm'}],['noteD',2.4,1.3,1.8,24,18,{ry:'sm',c:['#ff8ad8','#ffe04a','#6ad8ff']}],['noteG',2.2,1.4,1.9,22,16,{ry:'sm',c:['#ffffff','#a87af8']}],['harp',1.3,.9,1.15,30,26,{ry:'sm'}]],
  low:[['drum',1.6,.55,.8,18,16],['flowers',2,.9,1.3,18,0],['noteG',1.8,.7,1,14,10,{ry:'sm',c:['#ff8ad8','#8ae0ff']}]],
  bg:[BLOB(['#a890dc','#b8a0e8'],1),['noteD',2,3,4.2,110,0,{ry:'sm',c:['#ffffff','#ffd8f4']}]],
  hero:[['piano',2,1.5,1.7,64,54,{ry:'sm'}]],TC:null,FL:1,PC:['#ffffff','#3a3450','#ff8ad8'],
  pk:{tex:'note',col:'#ffffff',size:.55,add:false,mo:'rise',vy:.9},env:['#f6f0ff','#fff0fa',1.01,30,74,'#a088d4','#e8dcff',.9],gate:['#3a3450','#ffffff','#ff8ad8'],gtop:'note',gg:'#e0c8ff'},
 tinytown:{pal:['#98d870','#86ca5e','#fff0c8'],gd:[['grass',{}],['leaves',{c:['#5fb848','#b8ec88','#7ccc5c'],n:10}],['dots',{c:['#ffffff','#ff8a8a'],n:12,r:6}]],pd:[['cobble',{c:['#f8e4b8','#f0d8a4','#ffeccc'],l:'#c8a870'}]],pe:[['tufts',{c:'#4faa3a'}]],
  tall:[['mushR',3,1.5,2.2,40,34,{ry:'sm'}],['fern',2.6,1.6,2.4,34,26],['bean',1.2,1,1.3,28,22,{ry:'sm'}],['mushHouse',1.2,.9,1.1,46,40,{ry:'sm'}]],
  low:[['mushY',2,.8,1.2,22,18,{ry:'sm'}],['flowers',3,1.4,2,20,0],['acornHouse',.8,.35,.45,26,22,{ry:'sm'}]],
  bg:[BLOB(['#78c458','#90d470'],2),['mushR',1.8,3.2,4.6,120,0,{ry:'sm'}],['fern',1.4,3.4,4.6,110,0]],
  hero:[['mushHouse',2,1.4,1.6,66,56,{ry:'sm'}]],mid:[['flowers',6,1,1.4,16]],TC:['#6ac050','#84d068'],FL:1,PC:['#ff6a5a','#ffffff','#ffe08a'],
  pk:{tex:'dot',col:'#f8ffb0',size:.34,add:true,mo:'float',tw:1},env:['#f4ffe8','#fffbe0',1.02,30,70,'#70bc52','#c8f0a8',1],gate:['#e84a3a','#ffffff','#7ac85a'],gtop:'mush'},
 drumv:{pal:['#d88a58','#cc7c4a','#ffdca8'],gd:[['ripples',{c:'rgba(255,220,160,.35)',n:30}],['tracks',{c:'rgba(120,60,24,.3)'}],['blobs',{c:['#eca878','#b86a3c'],r:78,a:.38}]],pd:[['tiles',{c:['#ffdca8','#f6cc90','#ffe8c0'],s:84,l:'rgba(150,84,34,.45)'}]],pe:[['stripe',{c:'#e8403a',c2:'#ffe08a'}]],
  tall:[['drum',3.4,1.4,2,36,32],['totem',2,1,1.25,26,22,{ry:'sm'}],['palm',1.8,.9,1.2,40,34,{}],['lantern',.8,1.1,1.3,18,12,{ry:'sm',gl:[2.05,2.6,'#ffb03a']}]],
  low:[['drum',2.4,.55,.85,18,16],['rock',1.8,.6,1,24,22,{c:['#b06a40','#9a5832']}],['tuft',2,1.5,2.2,10,0,{c:['#e0a040','#c88c34']}]],
  bg:[['mesa',2.2,1,1.5,180,0,{c:['#e09058','#cc7c48']}],['drum',1.6,4,5.2,120,0]],
  hero:[['drum',2,2.6,3,58,50],['totem',1,1.7,1.9,40,34,{ry:'sm'}]],TC:null,PC:['#e8403a','#ffe08a','#ffffff'],
  pk:{tex:'note',col:'#fff0c0',size:.5,add:false,mo:'rise',vy:1},env:['#fff0dc','#ffdcb0',1,30,72,'#b8683c','#ffcf9c',.9],gate:['#c83a2a','#ffe08a','#5a2a14'],gtop:'sun',gg:'#ffc86a'},
 disco:{pal:['#6a3ab0','#5c309e','#ff8ad8'],gd:[['glowdots',{c:['#ff5ad0','#5ae0ff','#ffe04a'],n:22}],['blobs',{c:['#8a54d0','#4a2488'],r:84,a:.45}]],pd:[['checker',{s:74,c:['#ff7ad0','#7ad8ff','#ffe86a','#a88aff'],glow:1}]],pe:[['glow',{c:'#ffffff'}]],
  tall:[['discoP',2.6,1,1.4,28,24],['speaker',2.4,1,1.35,34,30,{ry:'sm'}],['starPil',1.5,1,1.25,26,22],['cluster',1.2,.9,1.2,32,28,{c:['#ff8ad8','#8ae0ff']}]],
  low:[['glowOrb',2.4,.7,1.1,18,16,{c:['#ff7ad0','#7ae0ff','#ffe86a']}],['speaker',1.4,.5,.7,22,20,{ry:'sm'}],['noteG',1.6,.8,1.1,14,10,{ry:'sm',c:['#ffffff','#ffe86a']}]],
  bg:[['discoP',1.3,2.6,3.6,130,0],['starPil',1.6,2,2.8,120,0]],
  hero:[['discoP',2,2,2.3,50,42]],TC:null,PC:['#ff7ad0','#7ae0ff','#ffe86a'],
  pk:{tex:'sprk',col:'#ffffff',size:.36,add:true,mo:'float',tw:1,multi:['#ff8ad8','#8ae8ff','#fff08a']},env:['#c8b0ff','#ffc8f0',.92,26,62,'#3a1a70','#5a2a90',.2],gate:['#ff4ac0','#ffe86a','#5ae0ff'],gtop:'star',gg:'#ff9ae8'},
 rock:{pal:['#7a3a5a','#6c304e','#ffb03a'],gd:[['cracks',{c:'#4a1e38',n:40,w:3}],['stars',{c:'#ffb03a',n:9}],['blobs',{c:['#9a4e74','#56243e'],r:78,a:.42}]],pd:[['planks',{c:'#5a3a4a',c2:'#4e3040',l:'#2e1a26',w:38}]],pe:[['bulbs',{c:['#ffb03a','#ff5a5a','#ffffff']}]],
  tall:[['speaker',3.6,1.1,1.6,36,32,{ry:'sm'}],['lampX',1.4,1.1,1.3,18,14,{ry:'sm',gl:[3.15,2.8,'#ff8a5a']}],['drum',1.6,1.2,1.5,30,26],['rod',1.4,.8,1.2,22,18]],
  low:[['speaker',1.8,.5,.75,22,20,{ry:'sm'}],['drum',1.6,.55,.8,18,16],['rock',1.4,.5,.9,24,22,{c:['#56304a','#482640']}]],
  bg:[['speaker',2.4,2.8,3.8,140,0,{ry:'sm'}],['spire',1.4,2,2.8,120,0]],
  hero:[['speaker',2,2,2.3,56,48,{ry:'sm'}]],TC:null,PC:['#ffb03a','#ff5a5a','#ffffff'],
  pk:{tex:'star',col:'#ffc84a',size:.4,add:true,mo:'rise',vy:1.3},env:['#f0c8d8','#ffc090',.94,26,62,'#4a1e38','#6a2e50',.3],gate:['#e83a4a','#ffb03a','#2a1a2a'],gtop:'bolt',gg:'#ffb05a'},
 frogking:{pal:['#8a4a78','#7c3e6a','#ffd86a'],gd:[['blobs',{c:['#a85e94','#6a3058'],r:80,a:.42}],['swirls',{c:'rgba(255,216,106,.3)'}]],pd:[['tiles',{c:['#ffe0a0','#f4cc84','#ffeab8'],s:80,l:'rgba(140,60,90,.5)'}]],pe:[['scallop',{c:'#ffd23f'}]],
  tall:[['pillarB',2.4,1,1.25,30,26,{ry:'sm'}],['harp',1.6,1,1.25,30,26,{ry:'sm'}],['lampX',1.6,1,1.25,18,14,{ry:'sm',gl:[3.15,2.8,'#ffe08a']}],['noteD',1.6,1.4,1.9,24,18,{ry:'sm',c:['#ffd23f','#ffffff']}]],
  low:[['urn',1.8,.9,1.2,16,14],['drum',1.3,.55,.8,18,16],['flowers',2,.9,1.3,18,0]],
  bg:[['templeFront',1.6,1.5,1.9,170,0,{ry:'sm'}],['noteD',1.6,3,4,110,0,{ry:'sm',c:['#ffd23f','#ff9ae0']}]],
  hero:[['piano',1,1.5,1.7,64,54,{ry:'sm'}],['harp',1,1.7,1.9,46,40,{ry:'sm'}]],TC:null,FL:1,PC:['#ffd23f','#ff8ad8','#ffffff'],
  pk:{tex:'note',col:'#ffe08a',size:.55,add:true,mo:'rise',vy:.8},env:['#ffd8f0','#ffe0b0',.97,28,66,'#5e2a4e','#7a3e68',.4],gate:['#c83a7a','#ffd23f','#ffffff'],gtop:'note',gg:'#ffd88a'},
 digbeach:{pal:['#ffe09a','#f6d284','#fff6d8'],gd:[['ripples',{c:'rgba(214,160,80,.35)',n:30}],['prints',{c:'rgba(190,136,60,.35)'}],['dots',{c:['#ffffff','#ff9a8a'],n:12,r:5}]],pd:[['planks',{c:'#d8a060',c2:'#cc9050',l:'#96662e',w:36}]],pe:[['rope',{}]],
  tall:[['palm',3.2,.9,1.25,40,34,{}],['umbrella',1.6,1,1.25,32,28,{ry:'sm'}],['chest',1.6,1.2,1.6,30,26,{ry:'sm'}],['anchor',1,1,1.25,26,22,{ry:'sm'}]],
  low:[['chest',1.6,.6,.85,20,18,{ry:'sm'}],['barrel',1.8,.7,1,20,18],['sandcastle',1.2,.6,.8,26,24,{ry:'sm'}],['beachBall',1,.7,1,20,18]],
  bg:[BLOB(['#f0cc7a','#ffdc94'],1),['palm',2,1.9,2.6,110,0,{}]],
  hero:[['chest',2,2.2,2.5,54,46,{ry:'sm'}]],TC:['#5cc070','#78d088'],PC:['#ff5a4a','#fff0c0','#4ab8d8'],
  pk:{tex:'sprk',col:'#fff0a0',size:.32,add:true,mo:'float',tw:1},env:['#f0fcff','#fff0c8',1.03,34,80,'#e0b868','#b8f0f8',1],gate:['#b8783a','#ffe08a','#4ab8d8'],gtop:'shell'},
 monden:{pal:['#5a9a78','#4c8a6a','#c8e8a8'],gd:[['blobs',{c:['#74b890','#3e7456'],r:80,a:.45}],['glowdots',{c:['#b8ff8a','#ffb0f0'],n:16}],['puddles',{c:'rgba(160,110,230,.4)',n:26}]],pd:[['stones',{c:'#c8e8a8',l:'#8ab878',s:52}]],pe:[['puffs',{c:'#8a6ad8'}]],
  tall:[['spire',2.4,1,1.4,36,32],['mushP',2.6,1.2,1.8,36,30,{ry:'sm'}],['cluster',1.6,1,1.3,32,28,{c:['#b08aff','#8affc8']}],['jellyB',1.5,1,1.4,30,26,{c:['#9ae05a','#b07af0'],ry:'sm'}]],
  low:[['mushB',2.4,.7,1.1,20,16,{ry:'sm'}],['glowOrb',1.6,.6,.9,18,16,{c:['#b8ff8a','#ffb0f0']}],['bone',1.2,.8,1.1,20,16,{ry:'any'}]],
  bg:[['spire',2.2,2.4,3.4,120,0],['mushP',1.6,3,4,120,0,{ry:'sm'}]],
  hero:[['mushP',2,2.4,2.8,54,46,{ry:'sm'}]],TC:null,PC:['#b07af0','#c8ff9a','#ffffff'],
  pk:{tex:'bubble',col:'#d8ffe8',size:.42,add:false,mo:'rise',vy:.7},env:['#d8f8e0','#e8ffc8',.97,28,66,'#36684c','#7cb890',.4],gate:['#6a3ab0','#b8ff8a','#ffffff'],gtop:'mush',gg:'#c8ffa0'},
 ruins:{pal:['#a8b070','#98a25e','#f0e0b0'],gd:[['grass',{}],['leaves',{c:['#6a9a3a','#c8d880','#88ac50'],n:10}],['cracks',{c:'#78804a',n:26,w:3}]],pd:[['bricks',{c:['#e8d8a8','#dccb98','#f0e2b8'],l:'#a8986a'}]],pe:[['tufts',{c:'#5a8a34'}]],
  tall:[['pillarB',2.4,1,1.25,30,26,{ry:'sm'}],['treeJg',2,.9,1.2,50,46,{}],['totem',1.5,1,1.3,26,22,{ry:'sm'}],['obelisk',1,.9,1.1,28,24]],
  low:[['fern',2.8,.8,1.2,22,18],['urn',1.5,1,1.3,16,14],['rock',1.6,.6,1,24,22,{c:['#c0b88a','#a8a074']}]],
  bg:[BLOB(['#7a9a48','#8cac58'],2),['templeFront',1.2,1.5,1.9,170,0,{ry:'sm'}],['treeJg',1.6,1.7,2.3,90,0,{}]],
  hero:[['templeFront',1,.8,.9,76,66,{ry:'sm'}],['lionSt',1,1.3,1.5,42,38,{ry:'sm'}]],TC:['#5a9a3c','#70ac50'],FL:1,PC:['#e8d8a8','#4ac088','#ffb03a'],
  pk:{tex:'leaf',col:'#ffffff',size:.46,add:false,mo:'fall',sw:1,vy:.6},env:['#f8ffe4','#fff4cc',1.01,30,72,'#6a8a3c','#c8e0a0',1],gate:['#8a7a4a','#4ac088','#ffe08a'],gtop:'sun'},
 lavavault:{pal:['#8a4a3a','#7a3e30','#ffb84a'],gd:[['cracks',{c:'#ff8a2a',n:46,w:4}],['blobs',{c:['#a85c48','#5e2c22'],r:78,a:.45}]],pd:[['bricks',{c:['#c88a5a','#b87a4c','#d89a68'],l:'#6a3a24'}]],pe:[['glow',{c:'#ffb02a'}]],
  tall:[['spire',2.6,1,1.5,36,32],['chest',2,1.3,1.7,32,28,{ry:'sm'}],['lantern',1.3,1.2,1.4,18,12,{ry:'sm',gl:[2.05,2.8,'#ff9a3a']}],['cannon',.8,1,1.2,32,28,{ry:'sm'}]],
  low:[['rock',2.8,.6,1.1,24,22,{c:['#6a3628','#582a1e']}],['chest',1.6,.6,.85,20,18,{ry:'sm'}],['glowOrb',1.3,.6,.9,18,16,{c:['#ffb02a','#ff6a2a']}]],
  bg:[['mountain',2,1,1.5,190,0],['spire',1.8,2.4,3.4,120,0]],
  hero:[['chest',2,2.3,2.7,56,48,{ry:'sm'}]],TC:null,PC:['#ffb02a','#ff5a2a','#ffe08a'],
  pk:{tex:'dot',col:'#ffa03a',size:.38,add:true,mo:'rise',vy:1.4},env:['#ffd8c0','#ffb880',.96,28,66,'#5e2a20','#e07a50',.5],gate:['#5a2418','#ffb02a','#ff5a2a'],gtop:'flame',gg:'#ff9a3a'},
 goldfall:{pal:['#f0c048','#e6b238','#fff4c0'],gd:[['glowdots',{c:['#fffbe0','#ffe88a'],n:22}],['ripples',{c:'rgba(255,255,220,.45)',n:28}],['blobs',{c:['#ffd870','#d89a24'],r:76,a:.4}]],pd:[['tiles',{c:['#fff4c0','#ffe89a','#fffbe0'],s:82,l:'rgba(200,140,30,.5)'}]],pe:[['dots',{c:'#ffffff',c2:'#ffe08a',r:5,glow:1,s:26}]],
  tall:[['chest',2.6,1.3,1.8,32,28,{ry:'sm'}],['dragonSt',1.3,.95,1.2,40,36,{ry:'sm'}],['pillar',1.8,1,1.3,26,22],['palm',1.8,.9,1.2,40,34,{}]],
  low:[['urn',2,1,1.4,16,14],['chest',1.8,.6,.9,20,18,{ry:'sm'}],['cluster',1.3,.5,.8,22,18,{c:['#ff8ad8','#8ae0ff','#8af0a0']}]],
  bg:[BLOB(['#e0a82c','#f0bc44'],1),['pyrBig',1,1,1.3,190,0],['rbow',.8,2.4,3.2,200,0,{ry:'sm'}]],
  hero:[['dragonSt',1,1.6,1.8,54,46,{ry:'sm'}],['chest',1,2.4,2.8,56,48,{ry:'sm'}]],TC:['#e0b83a','#f0cc5a'],PC:['#ffffff','#ff8ad8','#4ac8e8'],
  pk:{tex:'sprk',col:'#fff6b0',size:.4,add:true,mo:'fall',sw:1,vy:.9},env:['#fffbe0','#ffe8a0',1.03,32,76,'#d09a28','#ffeaa0',1],gate:['#c8861a','#fffbe0','#ff5a8a'],gtop:'sun',gg:'#ffe88a'},
 sharkcap:{pal:['#b08a5a','#a47e4e','#e8d0a0'],gd:[['rows',{c:'rgba(110,76,36,.3)',l:'rgba(255,230,180,.35)'}],['blobs',{c:['#c8a272','#8a683e'],r:74,a:.35}]],pd:[['planks',{c:'#d8b080',c2:'#cca270',l:'#8a6236',w:40}]],pe:[['rope',{}]],
  tall:[['cannon',2.4,1,1.3,34,30,{ry:'sm'}],['anchor',1.6,1.1,1.4,28,24,{ry:'sm'}],['flagP',2.2,1.1,1.5,20,16],['chest',1.4,1.3,1.6,32,28,{ry:'sm'}]],
  low:[['barrel',3,.8,1.1,20,18],['crate',2,.7,1,22,20,{ry:'sm'}],['chest',1.2,.6,.85,20,18,{ry:'sm'}]],
  bg:[['palm',2,2,2.8,110,0,{}],['mountain',1.3,1,1.4,190,0],['flagP',1.5,2.6,3.6,110,0]],
  hero:[['cannon',2,1.7,1.9,54,46,{ry:'sm'}]],TC:null,PC:['#e8383a','#ffffff','#2a4a8a'],
  pk:{tex:'bubble',col:'#d8f0ff',size:.36,add:false,mo:'wind'},env:['#e0f0ff','#ffe8c8',1,30,70,'#3a6aa0','#78a8d8',.9],gate:['#2a3a6a','#ffffff','#e8383a'],gtop:'shell',gg:'#a8dcff'},
 nymarket:{pal:['#e88a68','#dc7c5a','#ffe0a8'],gd:[['blobs',{c:['#f8a888','#c8664a'],r:78,a:.38}],['sprinkles',{c:['#ffd23f','#ffffff','#e8302a'],n:10}]],pd:[['cobble',{c:['#ffe4b8','#f8d8a4','#fff0cc'],l:'#c88a58'}]],pe:[['bulbs',{c:['#ffd23f','#ff5a4a','#ffffff']}]],
  tall:[['lanternS',2,1,1.3,24,18,{ry:'sm',gl:[3.3,3.2,'#ff8a5a']}],['cracker',2.4,1,1.35,24,20,{ry:'sm'}],['hutS',1.2,.85,1,46,40,{ry:'sm'}],['drum',1.3,1.1,1.4,30,26]],
  low:[['giftR',2.4,.7,1.05,18,16,{ry:'sm'}],['drum',1.4,.55,.8,18,16],['barrel',1.2,.7,.95,20,18],['cracker',1,.45,.6,16,12,{ry:'sm'}]],
  bg:[['pagoda',1.4,1.3,1.9,150,0,{ry:'sm'}],BLOB(['#d07050','#e08460'],1),['lanternS',1.6,2.2,3,110,0,{ry:'sm'}]],
  hero:[['pagoda',1,.95,1.05,66,56,{ry:'sm'}],['lanternS',1,1.9,2.2,40,32,{ry:'sm'}]],TC:['#e8a0b0','#f4b8c4'],PC:['#ffd23f','#e8302a','#ffffff'],
  pk:{tex:'petal',col:'#ffffff',size:.46,add:false,mo:'fall',sw:1,vy:.7,multi:['#ff6a5a','#ffd23f','#ffb8c8']},env:['#fff0dc','#ffe0b0',1.02,30,74,'#c86848','#ffd8ac',.9],gate:['#c8281e','#ffd23f','#fff0c0'],gtop:'lantern',gg:'#ffb05a'},
 lionsq:{pal:['#e06a50','#d25c44','#ffd88a'],gd:[['swirls',{c:'rgba(255,216,106,.4)'}],['blobs',{c:['#f08a70','#b84a36'],r:80,a:.38}]],pd:[['tiles',{c:['#ffe0a0','#f8d08a','#ffecbc'],s:86,l:'rgba(180,60,30,.5)'}]],pe:[['stripe',{c:'#c8281e',c2:'#ffd23f'}]],
  tall:[['lionSt',1.3,1.1,1.4,36,32,{ry:'sm'}],['drum',2.4,1.4,1.9,34,30],['lanternS',2,1.1,1.4,24,18,{ry:'sm',gl:[3.3,3.2,'#ff8a5a']}],['flagP',1.6,1.1,1.4,20,16]],
  low:[['drum',2.4,.6,.9,18,16],['giftR',1.4,.6,.9,18,16,{ry:'sm'}],['flowers',2,.9,1.3,18,0]],
  bg:[['pagoda',1.4,1.4,2,150,0,{ry:'sm'}],['cloudTemple',.5,1.3,1.6,170,0,{ry:'sm'}]],
  hero:[['lionSt',2,2,2.3,52,44,{ry:'sm'}]],TC:['#f0b0bc','#f8c4cc'],FL:1,PC:['#ffd23f','#ffffff','#e8302a'],
  pk:{tex:'sprk',col:'#ffe08a',size:.36,add:true,mo:'rise',vy:1},env:['#ffecd8','#ffe0a8',1.01,30,72,'#b84a36','#ffdca0',.9],gate:['#e8302a','#ffe08a','#2aa868'],gtop:'sun',gg:'#ffc86a'},
 dragonst:{pal:['#d85a48','#ca4e3c','#ffcf7a'],gd:[['bands',{c:['#ffcf7a','#ffb0d0'],a:.25,n:130}],['blobs',{c:['#ec7a66','#aa3c2e'],r:80,a:.38}]],pd:[['stones',{c:'#ffe4b0',l:'#d89a58',s:54}]],pe:[['scallop',{c:'#ffd23f'}]],
  tall:[['dragonSt',1.2,1,1.25,40,36,{ry:'sm'}],['lanternS',1.8,1,1.35,24,18,{ry:'sm',gl:[3.3,3.2,'#ff8a5a']}],['bambooCl',1.8,.9,1.2,30,24],['cracker',1.8,1,1.3,24,20,{ry:'sm'}]],
  low:[['stoneLantern',1.6,.8,1,20,16,{ry:'sm'}],['drum',1.6,.55,.8,18,16],['giftR',1.2,.6,.9,18,16,{ry:'sm'}]],
  bg:[['pagoda',1.5,1.4,2.1,150,0,{ry:'sm'}],['lanternS',1.6,2.4,3.2,110,0,{ry:'sm'}]],
  hero:[['dragonSt',2,1.7,1.9,54,46,{ry:'sm'}]],TC:['#f0a8b4','#f8bcc8'],PC:['#ffd23f','#ffffff','#2aa868'],
  pk:{tex:'petal',col:'#ffd86a',size:.42,add:false,mo:'fall',sw:1,vy:.8},env:['#ffe8d4','#ffd8a0',1,30,72,'#a83c2c','#ffc890',.8],gate:['#1f8a5a','#ffd23f','#e8302a'],gtop:'flame',gg:'#ffb04a'},
 lanternnt:{pal:['#8a3a58','#7c304c','#ffc06a'],gd:[['glowdots',{c:['#ffb04a','#ff7a5a','#ffe08a'],n:22}],['blobs',{c:['#a84e70','#62243c'],r:80,a:.42}]],pd:[['cobble',{c:['#e8b888','#dcaa78','#f0c698'],l:'#9a5a50'}]],pe:[['dots',{c:'#ffc04a',r:6,glow:1,s:30}]],
  tall:[['lanternS',2.7,1,1.45,24,18,{ry:'sm',gl:[3.3,3.8,'#ff9a4a']}],['hutS',1.2,.85,1,46,40,{ry:'sm'}],['willow',1.2,.85,1.05,46,40,{}],['pagoda',.8,.55,.7,44,38,{ry:'sm'}]],
  low:[['stoneLantern',2,.8,1.05,20,16,{ry:'sm',gl:[1.3,1.8,'#ffc06a']}],['glowOrb',1.6,.6,.9,18,16,{c:['#ff8a4a','#ffd23f','#ff6a7a']}],['barrel',1.2,.7,.95,20,18]],
  bg:[['pagoda',2,1.4,2,150,0,{ry:'sm'}],['lanternS',1.5,2.2,3.2,110,0,{ry:'sm',gl:[3.3,6,'#ff8a4a']}]],
  hero:[['lanternS',2,2.1,2.4,42,34,{ry:'sm',gl:[3.3,5,'#ff9a4a']}]],TC:['#a84a6a','#b85a7a'],PC:['#ffc04a','#ff6a5a','#ffffff'],
  pk:{tex:'dot',col:'#ffc86a',size:.46,add:true,mo:'rise',vy:.5},env:['#ffc8d0','#ffc890',.94,26,64,'#4e1c34','#6a2a4a',.15],gate:['#e8302a','#ffd23f','#ffffff'],gtop:'lantern',gg:'#ffa04a'},
 fwpier:{pal:['#4a4a98','#3e3e88','#c8b0e8'],gd:[['ripples',{c:'rgba(160,180,255,.3)',n:30}],['glowdots',{c:['#ff8ad8','#ffe08a','#8ae0ff'],n:20}]],pd:[['planks',{c:'#8a6a9a',c2:'#7c5c8c',l:'#4e3460',w:38}]],pe:[['bulbs',{c:['#ffe08a','#ff8ad8','#8ae0ff']}]],
  tall:[['cracker',2,1.1,1.5,24,20,{ry:'sm'}],['lanternS',2,1,1.35,24,18,{ry:'sm',gl:[3.3,3.6,'#ff9a5a']}],['rod',1.4,1,1.3,22,18],['cannon',1.6,1,1.2,32,28,{ry:'sm'}]],
  low:[['barrel',2,.7,1,20,18],['crate',2,.7,.95,22,20,{ry:'sm'}],['glowOrb',1.4,.6,.9,18,16,{c:['#ff8ad8','#ffe08a','#8ae0ff']}]],
  bg:[['pagoda',1.6,1.3,1.8,150,0,{ry:'sm'}],['mountain',1.3,1,1.4,190,0]],
  hero:[['cannon',1,1.8,2,54,46,{ry:'sm'}],['cracker',1,2.1,2.4,40,32,{ry:'sm'}]],TC:null,PC:['#ffe08a','#ff8ad8','#8ae0ff'],
  pk:{tex:'sprk',col:'#ffffff',size:.46,add:true,mo:'fall',sw:1,vy:1,multi:['#ff8ad8','#ffe08a','#8ae8ff','#a8ff9a']},env:['#c8ccff','#ffd0f0',.92,26,64,'#26265e','#34347a',.15],gate:['#e8302a','#ffe08a','#8ae0ff'],gtop:'star',gg:'#ffd88a'},
 nian:{pal:['#a83a48','#982e3c','#ffcf7a'],gd:[['cracks',{c:'#6a1a28',n:40,w:3}],['blobs',{c:['#c85262','#7a202e'],r:82,a:.42}],['glowdots',{c:['#ffb04a','#ffe08a'],n:14}]],pd:[['tiles',{c:['#f8d090','#eec07c','#ffdca4'],s:88,l:'rgba(140,30,40,.55)'}]],pe:[['stripe',{c:'#ffd23f',c2:'#c8281e'}]],
  tall:[['cracker',2,1.2,1.7,26,22,{ry:'sm'}],['lanternS',1.6,1.1,1.5,24,18,{ry:'sm',gl:[3.3,3.8,'#ff8a4a']}],['drum',1.8,1.5,2,36,32],['lionSt',1.2,1.1,1.35,36,32,{ry:'sm'}]],
  low:[['drum',2,.6,.85,18,16],['giftR',1.6,.7,1,18,16,{ry:'sm'}],['cracker',1.4,.5,.7,16,12,{ry:'sm'}]],
  bg:[['pagoda',1.5,1.6,2.3,150,0,{ry:'sm'}],['spire',1.2,2.2,3,120,0]],
  hero:[['cracker',1,2.4,2.7,42,34,{ry:'sm'}],['lionSt',1,2,2.2,52,44,{ry:'sm'}]],TC:null,PC:['#ffd23f','#ff6a4a','#ffffff'],
  pk:{tex:'dot',col:'#ffb04a',size:.42,add:true,mo:'rise',vy:1.1},env:['#ffd0c8','#ffc080',.96,28,66,'#6a1a28','#8a2a3e',.25],gate:['#8a1a28','#ffd23f','#ff6a4a'],gtop:'flame',gg:'#ff9a3a'},
 tw1:{pal:['#e8f2ff','#d8e8fc','#ffffff'],gd:[['clouds',{}],['blobs',{c:['#ffffff','#c8dcf8'],r:84,a:.5}]],pd:[['clouds',{c:'#ffffff'}]],pe:[['puffs',{c:'#ffffff'}]],tall:[['starPil',2.6,1,1.35,26,22],['cloudTemple',.9,.6,.75,44,38,{ry:'sm'}],['pillar',2,1,1.3,26,22]],low:[['flowers',2,.9,1.3,18,0],['glowOrb',1.6,.6,.9,18,16,{c:['#ffe08a','#8ad0ff']}]],bg:[['cloudTemple',1.8,1.4,2,160,0,{ry:'sm'}],['rbow',1,2.4,3.2,200,0,{ry:'sm'}]],hero:[['starPil',2,1.9,2.2,44,36]],TC:null,PC:['#ffe08a','#8ad0ff','#ffffff'],pk:{tex:'feather',col:'#ffffff',size:.44,add:false,mo:'fall',sw:1,vy:.5},env:['#ffffff','#fff8e0',1.04,32,78,'#c0d8f4','#e8f4ff',1],gate:['#8ab8f0','#ffffff','#ffd23f'],gtop:'feather',gg:'#ffffff'},
 tw2:{pal:['#d8f0c8','#c8e4b4','#ffffff'],gd:[['bands',{c:['#ffcf7a','#ffb0d0'],a:.25,n:130}],['hearts',{c:['#ffffff','#ffd0e8'],n:40}]],pd:[['rainbow',{}]],pe:[['dots',{c:'#ffffff',c2:'#ffe08a',r:5,glow:1,s:26}]],tall:[['lolliA',2,1,1.3,30,26,{ry:'sm'}],['ringArc',1.5,.7,.95,40,34,{ry:'sm'}],['starPil',1.6,1,1.3,26,22]],low:[['flowers',3,.9,1.4,18,0],['gummy',1.5,.8,1.1,18,16,{ry:'sm'}]],bg:[['rbow',2.2,2.4,3.4,190,0,{ry:'sm'}],BLOB(['#b8dca0','#ccecb4'])],hero:[['ringArc',2,1.5,1.7,60,50,{ry:'sm'}]],TC:['#a8d88a','#bce49c'],FL:1,PC:['#ff8ac0','#8ad0ff','#ffe08a'],pk:{tex:'petal',col:'#ffffff',size:.46,add:false,mo:'fall',sw:1,vy:.6,multi:['#ff9ac8','#9ad8ff','#ffe88a']},env:['#fff4fc','#fff8e0',1.04,32,78,'#b0d498','#ffe8f6',1],gate:['#ff8ac0','#8ad0ff','#ffe08a'],gtop:'heart',gg:'#ffd0f0'},
 tw3:{pal:['#b0a8f0','#a098e6','#e0f0ff'],gd:[['frost',{c:'#ffffff'}],['glowdots',{c:['#ffffff','#a8f0ff'],n:20}]],pd:[['ice',{}]],pe:[['dots',{c:'#d8f8ff',c2:'#ffe08a',r:5,glow:1,s:26}]],tall:[['cluster',3.4,1,1.5,32,28,{c:['#a8c8ff','#d8a8ff','#a8fff0']}],['starPil',1.6,1,1.3,26,22],['spire',1.3,.9,1.3,36,32]],low:[['cluster',2.4,.45,.75,20,16,{c:['#ffc0f0','#c0e0ff']}],['glowOrb',1.3,.6,.9,18,16,{c:['#c8b0ff','#a8f0ff']}]],bg:[['cluster',2.4,2.6,3.8,120,0,{c:['#98b0f8','#c898f8']}]],hero:[['cluster',2,2.1,2.5,50,42,{c:['#b8d0ff','#e0b0ff']}]],TC:null,PC:['#ffffff','#a8f0ff','#d8a8ff'],pk:{tex:'sprk',col:'#e8f8ff',size:.36,add:true,mo:'float',tw:1},env:['#e8e8ff','#f0f0ff',1,30,72,'#8478cc','#c8d0ff',.7],gate:['#6a5ad8','#c8f8ff','#ffb0f0'],gtop:'crystal',gg:'#c0e8ff'},
 tw4:{pal:['#e89070','#dc805e','#ffe0a0'],gd:[['cracks',{c:'#ffb04a',n:36,w:4}],['blobs',{c:['#f8ac8c','#c0644a'],r:80,a:.4}]],pd:[['tiles',{c:['#ffe0a0','#f8d08a','#ffecbc'],s:84,l:'rgba(180,70,30,.5)'}]],pe:[['glow',{c:'#ff8a2a'}]],tall:[['lantern',2,1.2,1.5,18,12,{ry:'sm',gl:[2.05,3,'#ff9a3a']}],['spire',2,1,1.4,36,32],['starPil',1.8,1,1.35,26,22]],low:[['rock',2,.6,1,24,22,{c:['#b06048','#984e38']}],['glowOrb',1.8,.6,.95,18,16,{c:['#ffb02a','#ff6a3a']}]],bg:[['mesa',1.8,1,1.5,180,0,{c:['#e07a50','#cc6840']}],['spire',1.5,2.4,3.4,120,0]],hero:[['dragonSt',1,1.5,1.7,54,46,{ry:'sm'}],['starPil',1,2,2.3,44,36]],TC:null,PC:['#ffb02a','#ffffff','#ff5a3a'],pk:{tex:'dot',col:'#ffb04a',size:.38,add:true,mo:'rise',vy:1.2},env:['#ffe8d8','#ffd0a0',1,30,72,'#b85a40','#ffc098',.7],gate:['#c83a1a','#ffe08a','#ff8a2a'],gtop:'flame',gg:'#ff9a3a'},
 tw5:{pal:['#4a48a8','#3e3c98','#c8c0ff'],gd:[['constel',{c:'#ffe36a',l:'rgba(255,240,170,.4)',n:90}],['glowdots',{c:['#ffffff','#ffe08a','#8ae0ff'],n:26}]],pd:[['glitter',{c:['#ffe08a','#ffffff','#8ae0ff'],n:6,glow:1}]],pe:[['glow',{c:'#a8b0ff'}]],tall:[['starPil',2.6,1,1.4,26,22],['armil',1.3,1,1.2,34,30,{ry:'sm'}],['cluster',1.5,.9,1.3,32,28,{c:['#8a8aff','#ff9af0']}]],low:[['glowOrb',2.6,.6,1,18,16,{c:['#ffe08a','#8ae0ff','#ff9af0']}],['crescent',1,.7,.95,22,18,{ry:'sm'}]],bg:[['starPil',1.8,2.4,3.4,120,0],['crescent',1.3,3,4.2,140,0,{ry:'sm'}]],hero:[['armil',2,1.9,2.2,52,44,{ry:'sm'}]],TC:null,PC:['#ffe08a','#8ae0ff','#ffffff'],pk:{tex:'star',col:'#ffffff',size:.42,add:true,mo:'float',tw:1},env:['#c8ccff','#e0d8ff',.93,26,64,'#26246a','#2c2a72',.1],gate:['#6a6af8','#ffe08a','#ffffff'],gtop:'moon',gg:'#c8d0ff'},
 tw6:{pal:['#8a68d0','#7c5ac4','#ffe08a'],gd:[['stars',{c:'#ffe08a',n:14}],['blobs',{c:['#a888e8','#6444a8'],r:82,a:.42}]],pd:[['tiles',{c:['#ffe8a8','#f8d88c','#fff2c8'],s:84,l:'rgba(100,60,170,.5)'}]],pe:[['scallop',{c:'#ffd23f'}]],tall:[['starPil',2.6,1.1,1.5,26,22],['pillarB',1.8,1,1.3,30,26,{ry:'sm'}],['lampX',1.4,1.1,1.3,18,14,{ry:'sm',gl:[3.15,3,'#ffe08a']}]],low:[['glowOrb',2,.7,1,18,16,{c:['#ffe08a','#c8a8ff']}],['urn',1.6,1,1.3,16,14],['giftP',1,.7,1,18,16,{ry:'sm'}]],bg:[['cloudTemple',1.5,1.5,2,170,0,{ry:'sm'}],['starPil',1.6,2.6,3.6,120,0]],hero:[['starPil',2,2.2,2.6,46,38]],TC:null,PC:['#ffe08a','#ffffff','#ff8ad8'],pk:{tex:'sprk',col:'#ffe88a',size:.4,add:true,mo:'fall',sw:1,vy:.7},env:['#e8d8ff','#ffe8c0',.98,28,68,'#5a38a0','#7a58c0',.3],gate:['#4a2a9a','#ffd23f','#ffffff'],gtop:'star',gg:'#ffe08a'}
};
// 各型別的材質（沒列的用 M.v）與描邊（場景裝飾描邊；省電模式不畫）
const TYPEMAT={aurora:'aur',jellyB:'jel',bean:'jel',gummy:'jel',glowOrb:'glow2',willow:'swT',palm:'swT',acacia:'swT',bambooCl:'swT',corn:'swT',cluster:'cry2',glowMush:'cry2',fern:'swG',hibis:'swG',bambooSh:'v',crystal:'cry'};
Object.assign(GLOWTYPES,{jackO:'jackOGlow',castle:'castleGlow',stormCloud:'stormBolt',portal:'portalGlow'});
const GLOWMAT={stormBolt:'glow2',portalGlow:'glow2'};
Object.assign(OUTL,{treeSk:.07,treeSk2:.07,treeMp:.07,treeMp2:.07,treeMp3:.07,treeMu:.07,treeJg:.07,treeJl:.07,treeJl2:.07,treeHv:.07,treeDn:.07,mushHouse:.06,mushR:.05,mushB:.05,mushY:.05,mushP:.05,pagoda:.05,torii:.05,acornHouse:.06,palm:.04,totem:.04,hutJ:.05,hutS:.05,stiltHut:.04,willow:.05,spire:.05,tipi:.05,acacia:.05,baobab:.05,
 sandcastle:.04,umbrella:.04,igloo:.05,iceberg:.04,penguin:.04,stormTower:.05,rod:.03,moonDome:.04,rover:.04,marsBase:.04,orbLamp:.03,portal:.05,dinoTop:.05,cycad:.04,pillar:.04,lionSt:.04,templeFront:.05,obelisk:.04,sphinx:.05,barrel:.04,cannon:.04,ship:.06,castle:.06,jackO:.04,pumpkins:.05,scarecrow:.04,barn:.05,deadTree:.04,ghost:.04,tomb:.03,
 xmasTree:.05,gingerHouse:.05,bigTop:.05,kiteP:.04,speaker:.045,discoP:.045,chest:.045,lanternS:.04,cracker:.035,giftR:.03,giftB:.03,giftG:.03,giftP:.03,blocks:.04,blockCastle:.05,soldier:.04,duck:.04,piano:.05,drum:.04,noteG:.04,noteD:.04,cake:.05,iceCream:.04,gummy:.05,jellyB:.04,starPil:.04,armil:.04,dragonSt:.05,cloudTemple:.05,harp:.04,lantern:.03,stoneLantern:.03,haybale:.04,panda:.04,archBridge:.04,pumpkin:.03,metro:.04,lampX:.03,top:.04,macaron:.03});
const SWAYOL={palm:1,willow:1,acacia:1,bambooCl:1,corn:1};
function kitFromTH(th){const pick=list=>{let s=0;list.forEach(e=>s+=e[1]);return R=>{let q=R()*s,e=list[0];for(const it of list){q-=it[1];if(q<=0){e=it;break}}return mkT(e,R)}};return{tall:pick(th.tall),low:pick(th.low),bg:pick(th.bg)}}
function mkT(e,R){const [type,,a,b,r,sh,o={}]=e,s=a+R()*(b-a),ex={};const rs=(v)=>Array.isArray(v)?v[0]+R()*(v[1]-v[0]):v;
 if(o.c)ex.c=tint(R,o.c,o.v!=null?o.v:.06);if(o.sx)ex.sx=rs(o.sx);if(o.sy)ex.sy=rs(o.sy);if(o.sz)ex.sz=rs(o.sz);if(o.y0!=null)ex.y0=o.y0;if(o.hv)ex.hover=rs(o.hv);if(o.yo)ex.yo=rs(o.yo);
 if(o.ry==='sm')ex.ry=(R()-.5)*.6;else if(typeof o.ry==='number')ex.ry=o.ry;if(o.gl)ex.gl=[o.gl[0],o.gl[1],C(o.gl[2])];if(o.ring)ex.ring=1;if(o.ringed)ex.ringed=1;if(o.glow)ex.glow=o.glow*s;
 return T(type,s,r*(o.r!=null?o.r:1)*s,sh*s,ex)}
// 招牌道具與中段散佈（避開巢 110px 與主路）
function decorTH(P,th,x0,x1,w){
 if(th.pools){const big=th.pools.big,mt=th.pools.mat;if(big)for(let x=x0+180;x<x1-100;x+=420)P.add(mt==='water'?'pool':'poolS',x+P.R()*80,-110+P.R()*40,{sx:10+P.R()*5,sz:3+P.R(),r:220});
  if(th.pools.small)P.scatter(Math.round(th.pools.small*w),x0+60,x1-60,150,630,R=>({type:'poolS',sx:2.4+R()*1.8,sz:1.2+R()*.8,r:85}),{path:150})}
 if(th.hero){const slots=[];for(let x=x0+130;x<x1-90;x+=110)slots.push(x);let si=0;const R=P.R;
  // 展示位：路邊上方、兩個巢中間（玩家走在路上一定看得到）
  const SP=[690,190,1190].map(dx=>x0+dx);let spi=0;
  th.hero.forEach(e=>{for(let n=0;n<e[1];n++){if(spi<SP.length&&!(e[6]&&e[6].back)){const x=SP[spi++]+(R()-.5)*30,y=Math.min(215,268-e[4]*.45)+(R()-.5)*10;if(!nearNest(x,y,Math.min(150,e[4]+60))){const t=mkT(e,R);t.r=e[4];P.add(t.type,x,y,t);continue}}for(let tries=0;tries<12;tries++){const x=slots[(si+tries*3)%slots.length]+(R()-.5)*40,y=e[6]&&e[6].back?e[6].back+R()*20:e[4]>90?55+R()*25:75+R()*45;si+=4;if(nearNest(x,y,e[4]>90?150:120))continue;if(P.ob.some(o=>Math.hypot(o.x-x,(o.y-y)*1.2)<(o.r+e[4])*.7))continue;
   const t=mkT(e,R);t.r=e[4];P.add(t.type,x,y,t);break}}})}
 if(th.mid)th.mid.forEach(([type,n,a,b,r,o={}])=>{const e=[type,1,a,b,r,0,o];if(o.hvAll)P.scatter(Math.round(n*w),x0,x1,60,700,R=>{const t=mkT(e,R);t.hover=o.hvAll[0]+R()*(o.hvAll[1]-o.hvAll[0]);t.r=0;return t},{clear:false});
  else P.scatter(Math.round(n*w),x0+40,x1-40,150,640,R=>mkT(e,R),{path:135})})}
function lilyAround(P,d){const n=d.sx>6?10:3;for(let i=0;i<n;i++){const a=P.R()*6.283,k=P.R()*.65;P.list.push({type:P.R()<.6?'lily':'lily2',x:d.x+Math.cos(a)*k*d.sx/K*.9,y:d.y+Math.sin(a)*k*d.sz/K*.9,s:.8+P.R()*.6,ry:P.R()*6.28,yo:.08})}
 const m=d.sx>6?4:2;for(let i=0;i<m;i++){const a=P.R()*6.283;P.list.push({type:'reeds',x:d.x+Math.cos(a)*d.sx/K*1.02,y:d.y+Math.sin(a)*d.sz/K*1.02,s:.8+P.R()*.4,ry:P.R()*6.28,sh:14})}d.ring=d.ring||['#b8d8a0',d.sx/K+14,d.sz/K+12];d.ry=0}
function paintTH(g,kind,A){const th=TH[kind];(th.gd||[]).forEach(([k,o])=>GP[k]&&GP[k](g,o,A))}
function pathTH(g,kind,A){const th=TH[kind];(th.pd||[]).forEach(([k,o])=>PD[k]&&PD[k](g,o,A))}
function edgeTH(g,kind,A){const th=TH[kind];(th.pe||[]).forEach(([k,o])=>PE[k]&&PE[k](g,o,A))}
// 拱門頂飾
function gateTop(kind,x,y,z,b2,c2){const L=[],t=(TH[kind]||{}).gtop||'ball';
 if(t==='mush'){L.push(part(HS(.95,14,6),'#ff5a5a',x,y-.1,z,1,.75,1),part(CY(.9,.9,.1,14),'#ffe8c8',x,y-.1,z),...[0,2,4].map(a=>part(SG(.16,6,4),'#ffffff',x+Math.cos(a)*.6,y+.35,z+Math.sin(a)*.6,1,.6,1)))}
 else if(t==='star'||t==='sun'){L.push(part(ext(starShape(t==='sun'?8:5,.85,t==='sun'?.55:.4),.3,.08,2),t==='sun'?'#ffc23f':c2,x,y,z))}
 else if(t==='pumpkin'){L.push(part(ribSphere(8,.13,14,8),'#ff8a2a',x,y,z,.8,.62,.8),part(CY(.07,.1,.35,5),'#6a8a3a',x,y+.55,z))}
 else if(t==='gift'){L.push(part(slab(1.2,1.2,1,.12,.04),'#ff4a4a',x,y-.55,z),part(new THREE.BoxGeometry(.24,1.04,1.24),'#ffd23f',x,y-.05,z),part(new THREE.BoxGeometry(1.24,1.04,.24),'#ffd23f',x,y-.05,z),...[-1,1].map(k=>part(new THREE.TorusGeometry(.2,.07,4,10),'#ffd23f',x+k*.2,y+.55,z,1,1,.6,0,0,k*.6)))}
 else if(t==='note'){L.push(part(SG(.42,10,6),'#8a6aff',x-.2,y-.2,z,1.15,.85,.6,0,0,.35),part(CY(.07,.07,1.5,5),'#8a6aff',x+.22,y+.5,z),part(SG(.4,8,4),'#8a6aff',x+.5,y+1.05,z,.9,.25,.25,0,0,-.7))}
 else if(t==='lantern'){L.push(part(SG(.6,10,7),'#ff4a4a',x,y,z,1,.9,1),part(CY(.3,.32,.16,8),'#ffc23f',x,y+.55,z),part(CY(.32,.3,.16,8),'#ffc23f',x,y-.55,z))}
 else if(t==='moon'){L.push(part(ext(crescentShape(.85,.62),.3,.08,8),'#ffe36a',x,y,z))}
 else if(t==='crystal'){L.push(part(new THREE.OctahedronGeometry(.7),c2,x,y+.2,z,.75,1.4,.75))}
 else if(t==='planet'){L.push(part(SG(.7,12,8),c2,x,y,z),part(new THREE.TorusGeometry(1.05,.08,3,22),b2,x,y,z,1,1,1,PI/2-.35,0,.2))}
 else if(t==='flower'){for(let i=0;i<5;i++){const a=i/5*PI*2;L.push(part(SG(.35,8,5),'#ffb8d0',x+Math.cos(a)*.38,y+Math.sin(a)*.38,z,1,1,.4))}L.push(part(SG(.2,8,5),'#ffe36a',x,y,z+.05))}
 else if(t==='maple'||t==='leaf'){const s=new THREE.Shape();for(let k=0;k<5;k++){const a=k/5*6.283+PI/2;s[k?'lineTo':'moveTo'](Math.cos(a)*.95,Math.sin(a)*.95);s.lineTo(Math.cos(a+.63)*.4,Math.sin(a+.63)*.4)}s.closePath();L.push(part(ext(s,.16,.05,2),t==='maple'?'#e0452e':'#3fae4a',x,y,z))}
 else if(t==='feather'){L.push(part(SG(.55,8,5),'#ff7a5a',x,y,z,.45,1.3,.25,0,0,.3),part(SG(.45,8,5),'#45a8ff',x+.35,y-.1,z,.4,1.1,.25,0,0,-.3),part(SG(.3,8,5),'#ffd23f',x,y-.7,z))}
 else if(t==='shell'){L.push(part(HS(.75,12,4),'#ffd0c0',x,y-.3,z,1,1,.55,PI/2,0,0),...[-.9,-.45,0,.45,.9].map(a=>part(CY(.04,.04,.75,4),'#ffffff',x+Math.sin(a)*.35,y-.1,z+.35,1,1,1,0,0,-a)))}
 else if(t==='bolt'){L.push(part(ext(boltShape(),.18,.05,1),'#ffe14a',x-.1,y+.9,z,.9,.9,1))}
 else if(t==='bone'){L.push(part(CY(.15,.15,1.2,8),'#fff6e4',x,y,z,1,1,1,0,0,.6),...[[-1,-1],[-1,1],[1,-1],[1,1]].map(([a,b])=>part(SG(.22,8,5),'#fff6e4',x+a*.32+b*.12,y-a*.48+b*.08,z)))}
 else if(t==='cherry'){L.push(part(SG(.5,10,7),'#ff3b5a',x-.25,y-.1,z),part(SG(.45,10,7),'#ff3b5a',x+.35,y-.2,z),part(CY(.04,.04,.9,4),'#5a8a3a',x,y+.5,z,1,1,1,0,0,.35))}
 else if(t==='heart'){L.push(part(SG(.5,10,7),'#ff7ab0',x-.32,y+.15,z,1,1,.7),part(SG(.5,10,7),'#ff7ab0',x+.32,y+.15,z,1,1,.7),part(CO(.68,.8,10),'#ff7ab0',x,y-.42,z,1,1,.7,PI,0,0))}
 else if(t==='flame'){L.push(part(SG(.55,10,7),'#ff7a2f',x,y,z,1,1.3,1),part(CO(.45,.9,10),'#ff9a3d',x,y+.85,z),part(SG(.32,8,6),'#ffd23f',x,y-.05,z+.2,1,1.2,1))}
 else if(t==='halo'){L.push(part(SG(.55,12,8),'#ffffff',x,y-.2,z),part(new THREE.TorusGeometry(.7,.1,5,22),'#ffd23f',x,y+.6,z,1,1,1,PI/2,0,0),...[-1,1].map(k=>part(SG(.5,8,5),'#ffffff',x+k*.75,y,z-.1,.45,1,.2,0,k*.4,k*.5)))}
 else L.push(part(SG(.75,14,9),b2,x,y,z),part(SG(.26,8,6),'#ffffff',x-.25,y+.3,z+.45));return L}
// 新的粒子貼圖
function ptex5(kind){const c=canvas(64,64),g=c.getContext('2d');g.translate(32,32);
 if(kind==='petal'){g.rotate(.5);g.fillStyle='#ffffff';g.beginPath();g.moveTo(0,-24);g.bezierCurveTo(22,-18,16,16,0,26);g.bezierCurveTo(-16,16,-22,-18,0,-24);g.fill();g.fillStyle='rgba(255,180,210,.6)';g.beginPath();g.ellipse(0,10,6,10,0,0,7);g.fill()}
 else if(kind==='maple'){g.fillStyle='#ffffff';g.beginPath();for(let k=0;k<5;k++){const a=k/5*6.283-1.57;g.lineTo(Math.cos(a)*28,Math.sin(a)*28);g.lineTo(Math.cos(a+.63)*11,Math.sin(a+.63)*11)}g.closePath();g.fill();g.strokeStyle='rgba(120,60,20,.4)';g.lineWidth=2;g.beginPath();g.moveTo(0,0);g.lineTo(0,28);g.stroke()}
 else if(kind==='note'){g.fillStyle='#ffffff';g.beginPath();g.ellipse(-8,14,12,9,-.4,0,7);g.fill();g.fillRect(1,-24,6,38);g.beginPath();g.moveTo(7,-24);g.quadraticCurveTo(24,-14,18,2);g.quadraticCurveTo(18,-12,7,-12);g.fill()}
 else if(kind==='rain'){const gr=g.createLinearGradient(0,-28,0,28);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(255,255,255,.95)');g.fillStyle=gr;g.rotate(.25);rr(g,-3,-28,6,56,3);g.fill()}
 return new THREE.CanvasTexture(c)}
// 把 30 區的資料併進舊的分區表（陣列以 bi+1 為索引）
let TH_OK=false;function extendTables(){if(TH_OK)return;TH_OK=true;
 SE.BIOMES_EXT.forEach(b=>{const th=TH[b.k];if(!th){console.warn('[world] 缺主題',b.k);return}PAL[b.k]=th.pal;const e=th.env;
  HEMI.push(e[0]);DIRC.push(e[1]);LI.push(e[2]);FOGN.push(e[3]);FOGF.push(e[4]);HILLC.push(e[5]);HILLF.push(e[6]);CLOUDOP.push(e[7]);GATE.push(th.gate);PK.push(th.pk)});
 SE.BIOMES_EXT.forEach((b,i)=>{const th=TH[b.k];if(th&&th.gg)GATEGLOW[12+i]=th.gg})}

/* ---------- 介面 ---------- */
W.init=function(sc){
 scene=sc;root=new THREE.Group();root.name='world';scene.add(root);W.root=root;extendTables();mats();geos();
 scene.background=skyCol.clone();fog=scene.fog=new THREE.Fog(skyCol.clone(),30,70);
 hemi=new THREE.HemisphereLight(0xdff4ff,0x8fd07a,.6);scene.add(hemi);
 dir=new THREE.DirectionalLight(0xfff1d6,.66);dir.position.set(-12,30,18);scene.add(dir);scene.add(dir.target);W.sun=dir;
 const R=regions();REG=R.map((r,i)=>({i,r,prev:!i?null:r.bi%SE.CHL===0?'base':R[i-1].kind,next:lastOf(r.bi)?null:R[i+1].kind,st:0,grp:null,deco:null,tex:[]}));
 buildRegion(0);W.setChapter();
 buildBase();buildBackdrop();loadGrassDetail();initParticles();updDyn(0);idleKick();
 loadImg('art/sign_safe.png',im=>{if(!baseCv||!baseCv.tex)return;baseCv.g.drawImage(im,686,330,84,84);baseCv.tex.needsUpdate=true});
 W.setTreadmill(SE.S.tm||0);W.setBelt(0);
 if(XM.want!=null){const w=XM.want;XM.want=null;W.setXmas(w)}
 const st=[];for(let i=0;i<SE.cap();i++){const s=SE.S.slots[i];st.push(s?(s.k==='egg'?'egg':'pet'):'empty')}W.setPads(SE.cap(),st);
};
W.setPads=function(n,states=[]){padN=Math.max(0,Math.min(SE.SLOTMAX,n|0));padStates=states.slice();const mx=new THREE.Matrix4(),col=new THREE.Color(),q=new THREE.Quaternion();let nl=0;
 for(let i=0;i<SE.SLOTMAX;i++){const p=SE.slotPos(i),lk=i>=padN,st=states[i]||'empty';
  const vis=i<padN+2,hs=vis?1:1e-4;mx.compose(new V3(p.x*K,.55,p.y*K),q,new V3(hs,hs,hs));padMesh.setMatrixAt(i,mx);
  col.set(lk?'#d3c9b4':st==='egg'?'#9fdcff':st==='pet'?'#ffb3cc':'#ffd08f');padMesh.setColorAt(i,col);
  if(lk&&vis){mx.compose(new V3(p.x*K,.75,p.y*K),q,new V3(1,1,1));lockMesh.setMatrixAt(nl++,mx)}}
 padMesh.count=Math.min(SE.SLOTMAX,padN+2);lockMesh.count=nl;   // 只畫看得到的格子（隱藏的不再送進 GPU）
 padMesh.instanceMatrix.needsUpdate=true;padMesh.instanceColor.needsUpdate=true;lockMesh.instanceMatrix.needsUpdate=true;if(incN.n!==padN)drawNumbers()};
W.setTreadmill=function(tier){tierNow=Math.max(0,Math.min(SE.TM.length-1,tier|0));const T=SE.TM[tierNow];
 if(T.c!=='rainbow'){tm.mat.color.set(T.c);tm.trim.color.set(T.c).multiplyScalar(.7)}
 tm.mat.emissive.set(tierNow>=12?(T.c==='rainbow'?'#ffffff':T.c):'#000000').multiplyScalar(tierNow>=12?.08+.12*(tierNow-12)/29:0);drawScreen(tierNow)};
W.setBelt=function(speed){beltSpeed=Math.max(0,+speed||0)}; // 公尺/秒（站著 5.5、跑步 13、不在跑步機上 0）
W.redrawSigns=()=>signs.forEach(q=>drawSign(q));
W.refreshSigns=function(){const now=performance.now();if(now-signLast<250){signPending=true;return}signLast=now;signPending=false;signs.forEach(s=>{if(SE.canWin(s.bi)!==s.win)drawSign(s)})};
const SKYO={robot:'#ffe4c8'};const tgtSky=C('#ffffff'),tgtHemi=C('#ffffff'),tgtDir=C('#ffffff'),
 HEMI=['#dff4ff','#dff4ff','#dff8ff','#fff1d8','#dde8f6','#ffd9c4','#c9c0ff','#ffeef8','#eefaff','#ffffff','#b8a8ff','#e8f0ff','#fff4ff'],
 DIRC=['#fff1d6','#fff1d6','#fff4e0','#ffe8c0','#e8f0fa','#ffc8a0','#d8d0ff','#fff0e8','#fff4dc','#fff8ec','#c8b8ff','#f4f6ff','#fff4e8'],
 LI=[1,1,1,1,.93,1,1,1,1,.95,.86,1,1],          // 燈光強度倍率（雪地稍暗不刺眼、水晶洞窟暗一點）
 FOGN=[30,30,30,30,30,30,30,30,30,32,26,30,32],FOGF=[70,70,70,70,70,70,70,70,72,74,62,70,74];
const CCM={},cc=h=>CCM[h]||(CCM[h]=C(h));
const _UM=new THREE.Matrix4(),_UQ=new THREE.Quaternion(),_UE=new THREE.Euler(),_UV=new V3(),_US=new V3();
W.update=function(dt,t,st){st=st||{};dt=Math.min(dt||0,.1);const px=(st.px!=null?st.px:SE.SPAWN.x)*K,pz=(st.py!=null?st.py:SE.SPAWN.y)*K;
 let bi=st.bi!=null?st.bi:SE.biomeAt(st.px!=null?st.px:0);if(bi<-1||bi>=SE.NB)bi=-1;
 tgtSky.copy(cc(bi>=0?(SKYO[KINDS[bi]]||BI[bi].sky):SE.BASE.sky));const k=1-Math.exp(-dt*2.2);scene.background.lerp(tgtSky,k);fog.color.copy(scene.background);
 tgtHemi.copy(cc(HEMI[bi+1]));tgtDir.copy(cc(DIRC[bi+1]));hemi.color.lerp(tgtHemi,k);dir.color.lerp(tgtDir,k);SWAY_T.value=t;
 const li=LI[bi+1];hemi.intensity+=(.6*li-hemi.intensity)*k;dir.intensity+=(.66*li-dir.intensity)*k;let fs=1;if(st.cam&&st.px!=null){const dx=st.cam.position.x-st.px*K,dy=st.cam.position.y,dz=st.cam.position.z-st.py*K;fs=Math.max(1,Math.min(3,Math.hypot(dx,dy,dz)/22))}/* R7：直向時鏡頭較遠，霧跟著往後推 */fog.near+=(FOGN[bi+1]*fs-fog.near)*k;fog.far+=(FOGF[bi+1]*fs-fog.far)*k;
 dir.position.set(px-12,30,pz+18);dir.target.position.set(px,0,pz);
 // 安全線
 const ch=!!st.chased,f=ch?.5+.5*Math.sin(t*14):.85+.15*Math.sin(t*2.5);safety.mat.color.setRGB(1,ch?.55+.45*f:1,ch?.55+.45*f:1);
 safety.stripMat.opacity=ch?.4+.6*f:.8;safety.glowMat.opacity=ch?f:.55+.2*Math.sin(t*2.5);safety.tex.offset.y=-t*.8;
 // 熔岩、發光物
 const s=.5+.5*Math.sin(t*2.4);M.glow.color.setRGB(1,.78+.22*s,.7+.3*s);const s2=.5+.5*Math.sin(t*3.1);M.glow2.color.setRGB(.8+.2*s2,.8+.2*s2,.8+.2*s2);
 M.waterTex.offset.set(t*.03,t*.02);if(M.bulb)M.bulb.color.setHSL(.14,1,.7+.15*Math.sin(t*3));
 // 跑步機
 if(beltSpeed>0){tm.belt.offset.x+=beltSpeed/1.5*dt;tm.rollers.forEach(r=>r.rotation.y-=beltSpeed/.3*dt)}
 if(tmkRig&&Math.abs(px-tm.cx)<34){tmkRig.bs=beltSpeed;tmkRig.update(dt,t,beltSpeed>8?1:beltSpeed>0?.4:0)}if(tm.shake>0){tm.shake=Math.max(0,tm.shake-dt*1.6);const q=1+.1*Math.sin(tm.shake*18)*tm.shake;tm.group.position.set(tm.cx*(1-q),0,tm.cz*(1-q));tm.group.scale.setScalar(q)}
 tm.lamp.material.color.setHex(beltSpeed>0?(Math.sin(t*12)>0?0x62ff9a:0xc8ffd8):0x62ff9a);
 if(SE.TM[tierNow].c==='rainbow'){tm.mat.color.setHSL((t*.22)%1,.8,.62);tm.trim.color.setHSL((t*.22+.5)%1,.7,.5)}
 // 孵化格愛心
 const mx=_UM,q=_UQ,e=_UE;let nh=0;
 for(let i=0;i<padN;i++){if(padStates[i]!=='pet')continue;const p=SE.slotPos(i);e.set(0,Math.sin(t*2+i)*.5,0);q.setFromEuler(e);const sc=.42*(1+.08*Math.sin(t*5+i));
  mx.compose(_UV.set(p.x*K,1.25+Math.sin(t*3+i)*.12,p.y*K),q,_US.set(sc,sc,sc));heartMesh.setMatrixAt(nh++,mx)}heartMesh.count=nh;heartMesh.instanceMatrix.needsUpdate=true;
 // 煙囪的煙
 smoke.forEach(o=>{const u=(t*.35+o.o)%1;o.m.position.set(o.x+u*.8,o.y+u*2.4,o.z-u*.4);o.m.scale.setScalar(.6+u*1.3);o.m.material.opacity=.85*(1-u)});
 // 漂浮的小行星/星球（只在太空附近才算）
 updDyn(t,px);

 // 招牌：節流後補畫＋每秒自我檢查一次
 if(signPending&&performance.now()-signLast>=250)W.refreshSigns();signCheckT-=dt;if(signCheckT<=0){signCheckT=1;if(signs.some(s=>SE.canWin(s.bi)!==s.win))W.refreshSigns()}
 manageRegions(px);
 // 剔除：先看 x 範圍，再用每組裝飾的緊包圍盒做視錐測試（比 InstancedMesh 的大包圍球準很多，畫面外的樹叢不會再送進 GPU）
 FR=null;if(st.cam){const cm=st.cam;cm.updateMatrixWorld();FRM.multiplyMatrices(cm.projectionMatrix,cm.matrixWorldInverse);FRF.setFromProjectionMatrix(FRM);FR=FRF}
 for(const c of CULL){const v=c.x1>px-W.cullX&&c.x0<px+W.cullX&&!(c.far&&QLV===0)&&(!FR||!c.box||FR.intersectsBox(c.box));c.m.visible=v;if(c.m.userData.ol)c.m.userData.ol.visible=v&&QLV>0}
 updBackdrop(dt,t,px,bi,k);
 stepParticles(dt,t,px,pz,bi);
 xmUpdate(dt,t,px,pz);
};

/* ===================== R7：基地聖誕裝飾 W.setXmas(on) =====================
   大聖誕樹（孵化台左後方：彩燈會閃、樹頂金星、樹下禮物堆）、小屋屋頂積雪＋屋簷彩燈、孵化台四根柱子繞彩燈串、樂園右上角雪人、
   基地地面薄薄積雪點（1 張貼花）、基地範圍飄雪（1 個 Points；玩家在後面的區域時只飄少量）。全部第一次打開時才建立；關掉＝整組隱藏。
   彩燈：所有燈泡合併成 A/B 兩個網格交替閃（＋兩組加法光暈 Points），電線 1 個網格。約 14 個 draw call。 */
const XM={on:false,want:null,grp:null,snow:null,obs:{x:712,y:485,r:28,k:'snowman'}};
const XC=['#ff3b3b','#2fd35a','#ffd23f','#ffffff','#45a8ff'];
function xmBuild(){const RT=W.root,g=new THREE.Group();g.name='xmas';RT.add(g);XM.grp=g;const R=rng(1225);
 const LB=[[],[]],WIRES=[];let bi=0;
 const bulbAt=(x,y,z)=>{LB[bi%2].push([x,y,z,XC[bi%XC.length]]);bi++};
 // 燈串：沿折線 pts 每 sp 公尺一顆燈泡，電線在燈泡之間微微下垂
 const string=(pts,sp,sag)=>{const W2=[];for(let i=0;i<pts.length-1;i++){const a=new V3(...pts[i]),b=new V3(...pts[i+1]),L=a.distanceTo(b),n=Math.max(1,Math.round(L/sp));
   for(let k=0;k<n;k++){const p0=a.clone().lerp(b,k/n),p1=a.clone().lerp(b,(k+1)/n),m=p0.clone().lerp(p1,.5);m.y-=sag;W2.push(p0,m);bulbAt(m.x,m.y-.05,m.z)}}W2.push(new V3(...pts[pts.length-1]));WIRES.push(W2)};
 const helix=(cx,cz,y0,y1,r0,r1,turns,n,ph)=>{const W2=[];for(let i=0;i<=n;i++){const u=i/n,a=(ph||0)+u*turns*Math.PI*2,r=r0+(r1-r0)*u,x=cx+Math.cos(a)*r,y=y0+(y1-y0)*u,z=cz+Math.sin(a)*r;W2.push(new V3(x,y,z));if(i<n)bulbAt(x,y-.07,z)}WIRES.push(W2)};
 const L=[],LO=[];   // L：一般玩具材質（有描邊）
 // ---- 大聖誕樹 ----
 const tx=11.4,tz=6.3,TT=[[3.1,2.9,2.3],[2.5,2.7,3.85],[1.9,2.4,5.25],[1.2,2.1,6.55]];
 L.push(part(CY(.42,.55,1.3,10),'#8a5a2b',tx,.65,tz));
 TT.forEach(([r,h,y],i)=>{const c=['#1f8a4a','#26995a','#2fa865','#38b870'][i];L.push(part(CO(r,h,16,2),c,tx,y,tz));
  for(let k=0;k<12;k++){const a=k/12*Math.PI*2+i*.4;L.push(part(SG(.32,6,3),k%2?'#ffffff':'#f0f7ff',tx+Math.cos(a)*r*.93,y-h/2+.12,tz+Math.sin(a)*r*.93,1.25,.45,1.1,0,-a,0))}
  for(let k=0;k<7;k++){const a=k/7*Math.PI*2+i*1.1+.3,f=.55+R()*.15,yy=y-h/2+h*(1-f)*.95,rr=r*f*1.02;L.push(part(SG(.24,7,5),['#ff3b3b','#ffd23f','#45a8ff','#ff7ad0','#ffffff'][(k+i)%5],tx+Math.cos(a)*rr,yy,tz+Math.sin(a)*rr))}});
 const env=y=>{for(const [r,h,yc] of TT){const y0=yc-h/2,y1=yc+h/2;if(y>=y0&&y<=y1&&(y<=y1-.55||yc===TT[3][2]))return r*(1-(y-y0)/h)}return .3};
 {const W2=[];const n=70;for(let i=0;i<=n;i++){const u=i/n,y=1.35+u*5.9,a=u*Math.PI*2*5.2,r=Math.max(.35,env(y)*.98+.12),x=tx+Math.cos(a)*r,z=tz+Math.sin(a)*r;W2.push(new V3(x,y,z));if(i<n&&i%1===0)bulbAt(x,y-.08,z)}WIRES.push(W2)}
 // 樹下禮物堆
 [['giftR',1.15,-1.6,2.4,.3],['giftG',.9,.2,2.9,-.4],['giftB',1.0,1.7,2.3,.7],['giftP',.75,-2.7,1.0,-.2],['giftR',.7,-3.0,-.4,.5],['giftG',.6,-.9,3.6,.9],['giftB',.55,.9,3.6,0]].forEach(([k,sc,dx,dz,ry])=>L.push(keep(gget(k),tx+dx,0,tz+dz,sc,sc,sc,0,ry,0)));
 L.push(part(SG(1.6,12,6),'#ffffff',tx,0,tz,2.1,.18,2.1));
 // ---- 小屋：屋頂積雪、煙囪雪、屋簷彩燈 ----
 const H=SE.HOUSE,hx=(H.x0+H.x1)/2*K,hz=(H.y0+H.y1)/2*K-.6,sa=Math.atan2(3.4,5),SL=Math.hypot(5,3.4);
 for(const sd of[-1,1]){const t0=.4,len=SL*(1-t0)+.25,tc=t0+(1-t0)/2,nx=-Math.sin(sa)*sd*-1,ny=Math.cos(sa);
  const px=hx+sd*(5-5*tc)+sd*Math.sin(sa)*.2,py=3.5+3.4*tc+ny*.2-.1;
  L.push(part(slab(len,7.5,.3,.14,.1),'#ffffff',px,py,hz,1,1,1,0,0,-sd*sa));
  for(let k=0;k<11;k++){const zz=hz-3.5+k*.7,ex=hx+sd*(5-5*t0)+sd*.05,ey=3.5+3.4*t0+.05;L.push(part(SG(.3,6,4),k%2?'#ffffff':'#f2f8ff',ex,ey-(k%3)*.06,zz,1,.8+(k%2)*.35,1))}}
 L.push(part(CY(.34,.34,7.6,10),'#ffffff',hx,6.98,hz,1,1,1,Math.PI/2,0,0));
 L.push(part(SG(.62,10,6),'#ffffff',hx+2.6,6.1,hz-.8,1,.42,1));
 [[-5.25,3.35],[0,7.05],[5.25,3.35]].reduce((a,b)=>{string([[hx+a[0],a[1],hz+3.85],[hx+b[0],b[1],hz+3.85]],.6,.12);return b});
 for(const sd of[-1,1])string([[hx+sd*5.3,3.3,hz+3.7],[hx+sd*5.3,3.3,hz-3.7]],.6,.12);
 // ---- 孵化台四根柱子：彩燈螺旋 ----
 const I=SE.INCUBATOR;[[I.x0,I.y0],[I.x1,I.y0],[I.x0,I.y1],[I.x1,I.y1]].forEach(([x,y],k)=>{const px=x*K+(k%2?-.6:.6),pz=y*K+(k<2?.6:-.6);helix(px,pz,.85,2.95,.3,.26,3,13,k)});
 // 孵化台前緣一條彩燈
 string([[I.x0*K+.8,.75,I.y1*K+.05],[I.x1*K-.8,.75,I.y1*K+.05]],.75,.06);
 // ---- 樂園雪人（右上角） ----
 {const sx=XM.obs.x*K,sz=XM.obs.y*K;L.push(keep(G.snowman,sx,0,sz,1.35,1.35,1.35,0,-.35,0));
  L.push(part(SG(1,10,5),'#ffffff',sx,0,sz,1.5,.2,1.5));
  [-1,1].forEach(s2=>L.push(part(CY(.04,.06,.9,5),'#7a4a22',sx+s2*.8,2.2,sz+.1,1,1,1,0,0,s2*1.0)));
  L.push(part(SG(.13,6,4),'#ff4f5a',sx+.02,3.72,sz-.05),part(new THREE.TorusGeometry(.33,.06,5,14),'#2fd35a',sx,3.2,sz,1,1,1,Math.PI/2,0,0))}
 // 合併主體
 const mm=new THREE.Mesh(merge(L),M.v);g.add(mm);addOutline(mm,.055);
 // 樹頂金星（會慢慢轉）＋光暈
 {const st=new THREE.Mesh(ext(starShape(5,.8,.36),.3,.08,2),new THREE.MeshBasicMaterial({color:'#ffd23f'}));st.position.set(tx,8.05,tz);g.add(st);addOutline(st,.06);XM.star=st;
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:ptex('dot'),color:'#ffe680',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.8}));halo.scale.setScalar(4.2);halo.position.set(tx,8.05,tz-.2);g.add(halo);XM.halo=halo}
 // 燈泡（A/B 兩組）＋光暈
 const sg=SG(.14,5,3);XM.bm=[];XM.bp=[];
 LB.forEach((list,k)=>{const geos=list.map(([x,y,z,c])=>part(sg,c,x,y,z,1,1.3,1));const m=new THREE.Mesh(merge(geos),new THREE.MeshBasicMaterial({vertexColors:true}));g.add(m);XM.bm.push(m);
  const pg=new THREE.BufferGeometry(),P=new Float32Array(list.length*3),Cc=new Float32Array(list.length*3);list.forEach(([x,y,z,c],i)=>{P.set([x,y,z],i*3);const cc=C(c);Cc.set([cc.r,cc.g,cc.b],i*3)});
  pg.setAttribute('position',new THREE.BufferAttribute(P,3));pg.setAttribute('color',new THREE.BufferAttribute(Cc,3));
  const pt=new THREE.Points(pg,new THREE.PointsMaterial({map:ptex('dot'),vertexColors:true,size:1.1,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.85}));pt.renderOrder=3;g.add(pt);XM.bp.push(pt)});
 XM.nb=LB[0].length+LB[1].length;
 // 電線（全部合成 1 個網格）
 {const tubes=WIRES.map(W2=>{const tb=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(W2),Math.max(4,W2.length),.025,3,false);tb.deleteAttribute('uv');const n=tb.attributes.position.count,a=new Float32Array(n*3).fill(0);for(let i=0;i<n;i++){a[i*3]=.12;a[i*3+1]=.33;a[i*3+2]=.18}tb.setAttribute('color',new THREE.BufferAttribute(a,3));return tb});
  g.add(new THREE.Mesh(merge(tubes),M.v))}
 // 地面薄雪（一張透明貼花蓋住整個基地）
 {const c=canvas(1024,1024),gx=c.getContext('2d'),RR=rng(77);
  for(let i=0;i<300;i++){const x=RR()*1024,y=RR()*1024,r=6+RR()*RR()*42,gr=gx.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.98)');gr.addColorStop(.7,'rgba(250,253,255,.9)');gr.addColorStop(1,'rgba(240,248,255,0)');gx.fillStyle=gr;gx.beginPath();gx.ellipse(x,y,r*1.3,r,RR()*3,0,7);gx.fill()}
  for(let i=0;i<500;i++){gx.fillStyle='rgba(255,255,255,'+(.5+RR()*.5)+')';gx.beginPath();gx.arc(RR()*1024,RR()*1024,1+RR()*2.5,0,7);gx.fill()}
  const tex=new THREE.CanvasTexture(c);tex.anisotropy=4;const w=SE.BASE_X1*K,d=SE.WH*K;
  const gm=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));gm.rotation.x=-Math.PI/2;gm.position.set(w/2,.02,d/2);gm.renderOrder=1;g.add(gm)}
 // 飄雪（1 個 Points，跟著玩家）
 {const n=260,P=new Float32Array(n*3),geo=new THREE.BufferGeometry();XM.sv=new Float32Array(n*2);for(let i=0;i<n;i++){P[i*3]=(Math.random()*2-1)*24;P[i*3+1]=Math.random()*16;P[i*3+2]=-14+Math.random()*30;XM.sv[i*2]=.8+Math.random()*.9;XM.sv[i*2+1]=Math.random()*6.28}
  geo.setAttribute('position',new THREE.BufferAttribute(P,3));geo.boundingSphere=new THREE.Sphere(new V3(),60);
  const pt=new THREE.Points(geo,new THREE.PointsMaterial({map:ptex('snow'),color:'#ffffff',size:.42,transparent:true,depthWrite:false,opacity:.95,fog:false}));pt.renderOrder=4;pt.frustumCulled=false;RT.add(pt);XM.snow=pt;XM.sn=n}
 g.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false});XM.star.matrixAutoUpdate=true;XM.halo.matrixAutoUpdate=true;g.updateMatrixWorld(true)}
W.setXmas=function(on){on=!!on;if(!W.root){XM.want=on;return}if(on&&!XM.grp)xmBuild();XM.on=on;if(XM.grp)XM.grp.visible=on;if(XM.snow)XM.snow.visible=on;
 const ob=W.penObstacles;if(ob){const i=ob.indexOf(XM.obs);if(on&&i<0)ob.push(XM.obs);if(!on&&i>=0)ob.splice(i,1)}};
W.xmasStats=function(){if(!XM.grp)return null;let tri=0,dc=0;XM.grp.traverse(o=>{if((o.isMesh||o.isPoints||o.isSprite)&&o.visible){dc++;if(o.geometry&&o.geometry.index)tri+=o.geometry.index.count/3;else if(o.isMesh)tri+=o.geometry.attributes.position.count/3}});return{tri,dc:dc+1,bulbs:XM.nb}};
function xmUpdate(dt,t,px,pz){if(!XM.on||!XM.grp)return;const inBase=px<SE.BASE_X1*K+12;
 const k=Math.sin(t*3.6)>0;XM.bm.forEach((m,i)=>{const on=(i===0)===k;m.material.color.setScalar(on?1:.42);XM.bp[i].material.opacity=on?.9:.08;XM.bp[i].visible=inBase});
 XM.grp.visible=px<SE.BASE_X1*K+60;
 if(XM.star){XM.star.rotation.y=t*.8;const s=1+.08*Math.sin(t*4);XM.star.scale.setScalar(s);XM.halo.material.opacity=.55+.35*Math.sin(t*4);XM.halo.scale.setScalar(4+.6*Math.sin(t*4))}
 const S=XM.snow;if(!S)return;const n=QLV===0?Math.round(XM.sn*.45):XM.sn,show=inBase?n:Math.round(n*.25);S.geometry.setDrawRange(0,show);S.material.opacity=inBase?.95:.7;
 S.position.set(px,0,pz);const P=S.geometry.attributes.position.array,V=XM.sv;
 for(let i=0;i<show;i++){P[i*3+1]-=V[i*2]*dt;P[i*3]+=Math.sin(t*1.3+V[i*2+1])*.35*dt;if(P[i*3+1]<0){P[i*3+1]+=16;P[i*3]=(Math.random()*2-1)*24;P[i*3+2]=-14+Math.random()*30}}
 S.geometry.attributes.position.needsUpdate=true}
})();
