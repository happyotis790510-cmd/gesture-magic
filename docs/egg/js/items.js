/* 偷蛋小英雄 3D — items.js：巢、蛋、寵物（程序化 3D 模型）
   介面（合約第 3 節）：SE.items = { makeNest(), makeEgg(egg), makePet(id,size,mut) }
   - 回傳 {group, update(dt,t,extra)}；makeEgg / makePet 另有 dispose()。
   - R3 效能：makePet(id,size,mut,{lod}) 與 makeEgg 回傳物件有 setLod(0|1|2)（0 完整、1 中、2 低面數；只降球/圓柱/圓錐/環/車床的段數，
     外型與上色不變，各級幾何都有快取）。game 依樂園寵物數量與離鏡頭距離切換。
   - group 原點在腳底（底部）中心；寵物面向 +X（與 actors 一致，game 依左右轉 ±0.6 朝鏡頭）。
   - 效能：每個模型把所有零件＋黑色描邊（inverted hull，反向繞序直接併進同一個幾何）合併成「一個 Mesh = 1 個 draw call」。
     幾何依 (種類, 突變) 快取共用，材質全域共用；dispose() 只把物件從場景拿掉，不會釋放共用快取。
   - 尺寸：寵物 size0 約 1.55m 高（×1/1.2/1.4）；蛋 s0 約 1.7m 高（含頂飾，×1/1.28/1.56）；巢外徑約 3m，蛋座高 eggY≈0.25m。 */
(function(){
const SE=window.SE,T=THREE;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const col=c=>c instanceof T.Color?c:new T.Color(c);
const PI=Math.PI,TAU=PI*2;
function rng(seed){return()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646}}

/* ================= 共用幾何 ================= */
const G={};
G.s3=new T.SphereGeometry(1,18,12);
G.s2=new T.SphereGeometry(1,13,9);
G.s1=new T.SphereGeometry(1,8,6);
G.s0=new T.SphereGeometry(1,6,4);
G.cone=(()=>{const g=new T.ConeGeometry(1,1,12,1);g.translate(0,.5,0);return g})();       // 底 y0 尖 y1
G.cyl=(()=>{const g=new T.CylinderGeometry(1,1,1,8,1);g.translate(0,.5,0);return g})();      // y0..1
G.box=new T.BoxGeometry(1,1,1);
G.oct=new T.OctahedronGeometry(1,0);
function lathe(fn,n,seg){const p=[];for(let i=0;i<=n;i++){const t=i/n;p.push(new T.Vector2(Math.max(1e-3,fn(t)),t))}const g=new T.LatheGeometry(p,seg);g.computeVertexNormals();return g}
G.spin=lathe(t=>Math.pow(Math.sin(PI*t),.8),7,8);               // 紡錘：長 y0..1、最寬半徑 1
G.leaf=lathe(t=>Math.pow(Math.sin(PI*Math.pow(t,.75)),.9),6,7);  // 葉子/花瓣/火焰：靠根部較寬
G.horn=lathe(t=>Math.pow(1-t,.9)*(1-.15*t),5,9);                  // 圓錐角
function starShape(n,ro,ri){const s=new T.Shape();for(let i=0;i<n*2;i++){const a=PI/2+i*PI/n,r=i%2?ri:ro;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?s.lineTo(x,y):s.moveTo(x,y)}s.closePath();return s}
G.star=(()=>{const g=new T.ExtrudeGeometry(starShape(5,1,.48),{depth:.4,bevelEnabled:true,bevelThickness:.12,bevelSize:.1,bevelSegments:1});g.translate(0,0,-.2);g.computeVertexNormals();return g})();
G.star4=(()=>{const g=new T.ExtrudeGeometry(starShape(4,1,.32),{depth:.2,bevelEnabled:false});g.translate(0,0,-.1);return g})();
const TOR={};G.torus=(r,tb,a,b)=>{const k=[r,tb,a,b].join();return TOR[k]||(TOR[k]=new T.TorusGeometry(r,tb,a,b))};

/* ================= 材質（toon 3 階、頂點色、發光屬性、彩虹色相旋轉、塑膠邊光） ================= */
const gradTex=(()=>{const d=new Uint8Array([120,120,120,255,195,195,195,255,245,245,245,255]);const t=new T.DataTexture(d,3,1,T.RGBAFormat);t.minFilter=t.magFilter=T.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t})();
const HUE={value:0};
function patch(sh){
 sh.uniforms.uHue=HUE;
 sh.vertexShader='attribute float glow;\nvarying float vGlow;\n'+sh.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\n vGlow=glow;');
 sh.fragmentShader='varying float vGlow;\nuniform float uHue;\nvec3 hueShift(vec3 c,float a){const vec3 k=vec3(.57735);float ca=cos(a);return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.-ca);}\n'+
  sh.fragmentShader.replace('#include <color_fragment>','float keepC=step(5.,vGlow);float gl=vGlow-keepC*10.;\n#ifdef RAINBOW\n diffuseColor.rgb*=mix(max(hueShift(vColor,uHue),vec3(0.)),vColor,keepC);\n#else\n diffuseColor.rgb*=vColor;\n#endif')
  .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n float rimv=1.-max(dot(normal,vec3(0.,0.,1.)),0.);\n totalEmissiveRadiance+=diffuseColor.rgb*(gl+pow(rimv,3.)*.15);')}
function mkMat(rb){const m=new T.MeshToonMaterial({color:0xffffff,vertexColors:true,gradientMap:gradTex});if(rb)m.defines={RAINBOW:''};m.onBeforeCompile=patch;return m}
const MAT={n:mkMat(false),rb:mkMat(true)};

/* ================= 合併建構器 ================= */
const TH=.03;             // 描邊厚度（模型單位）
const GOLD=[col('#9c5c06'),col('#ffbf1f'),col('#fff3b8')];
function lerpC(a,b,t){return a.clone().lerp(b,Math.max(0,Math.min(1,t)))}
function mapCol(c,p,mode){
 if(!mode)return c;const l=.3*c.r+.59*c.g+.11*c.b;
 if(mode===1)return l<.55?lerpC(GOLD[0],GOLD[1],l/.55):lerpC(GOLD[1],GOLD[2],(l-.55)/.45);
 const h=(((p.y*.9+Math.atan2(p.x,p.z)/TAU*.6)%1)+1)%1;return new T.Color().setHSL(h,.82,.42+.36*l)}
function basis(d,up){const y=d.clone().normalize();let z=(up||V(0,0,1)).clone();z.sub(y.clone().multiplyScalar(z.dot(y)));
 if(z.lengthSq()<1e-6){z=Math.abs(y.x)<.9?V(1,0,0):V(0,0,1);z.sub(y.clone().multiplyScalar(z.dot(y)))}z.normalize();
 const x=new T.Vector3().crossVectors(y,z);return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))}
const QE=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x||0,y||0,z||0));
function rayEll(O,d,E){const c=E.c,r=E.r;const ox=(O.x-c[0])/r[0],oy=(O.y-c[1])/r[1],oz=(O.z-c[2])/r[2],dx=d.x/r[0],dy=d.y/r[1],dz=d.z/r[2];
 const a=dx*dx+dy*dy+dz*dz,b=2*(ox*dx+oy*dy+oz*dz),cc=ox*ox+oy*oy+oz*oz-1,D=b*b-4*a*cc;if(D<0)return -1;return(-b+Math.sqrt(D))/(2*a)}

class B{
 constructor(){this.P=[]}
 add(g,m,c,o){o=o||{};this.P.push({g,m,c,ow:o.ow==null?1:o.ow,keep:!!o.keep,glow:o.glow||0,hs:o.hs||0});return this}
 // 橢球：中心 c、半徑 r
 e(c,r,cl,o,q){o=o||{};return this.add(o.g||G.s2,new T.Matrix4().compose(V(...c),q||(o.rot?QE(...o.rot):new T.Quaternion()),V(...r)),cl,o)}
 // 沿 p0→p1 的零件（預設紡錘），rad 半徑，o.flat 扁平比例（z 方向），o.up 扁平面的法線參考
 seg(p0,p1,rad,cl,o){o=o||{};const a=V(...p0),b=V(...p1),d=b.clone().sub(a),L=d.length();const q=basis(d,o.up?V(...o.up):null);
  if(o.sph){return this.add(o.g||G.s1,new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),q,V(rad,L/2,rad*(o.flat||1))),cl,o)}
  return this.add(o.g||G.spin,new T.Matrix4().compose(a,q,V(rad,L,rad*(o.flat||1))),cl,o)}
 // 貼在表面（p 點、法線 n）的扁零件
 dAt(p,n,sx,sy,sz,cl,o){o=o||{};const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(0,0,0),n.clone().negate(),o.upv||V(0,1,0)));
  if(o.roll)q.multiply(QE(0,0,o.roll));const pos=p.clone().addScaledVector(n,-sz*.45+(o.lift||0));
  return this.add(o.g||G.s0,new T.Matrix4().compose(pos,q,V(sx,sy,sz)),cl,Object.assign({ow:0},o))}
 // 貼在一組橢球最外層表面：從 surf[0] 中心往 (yaw,pitch) 方向打射線
 hit(surf,yaw,pitch){const E0=surf[0],O=V(...E0.c),d=V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  let bt=-1,be=E0;for(const E of surf){const t=rayEll(O,d,E);if(t>bt){bt=t;be=E}}
  const p=O.clone().addScaledVector(d,bt);const n=V((p.x-be.c[0])/(be.r[0]**2),(p.y-be.c[1])/(be.r[1]**2),(p.z-be.c[2])/(be.r[2]**2)).normalize();return{p,n}}
 dec(surf,yaw,pitch,sx,sy,sz,cl,o){const h=this.hit(surf,yaw,pitch);return this.dAt(h.p,h.n,sx,sy,sz,cl,o)}
 sub(b2,m){for(const p of b2.P)this.P.push(Object.assign({},p,{m:m.clone().multiply(p.m)}));return this}
 build(mode){
  let nv=0,ni=0;const L=[];
  for(const p of this.P){const g=p.g,cnt=g.attributes.position.count,ic=g.index?g.index.count:cnt;const reps=p.ow>0?2:1;nv+=cnt*reps;ni+=ic*reps;L.push(p)}
  const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),cl=new Float32Array(nv*3),gl=new Float32Array(nv),idx=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
  let vo=0,io=0;const v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3(),ctr=new T.Vector3();
  for(const p of L){const g=p.g,P=g.attributes.position,N=g.attributes.normal,cnt=P.count,I=g.index;nm.getNormalMatrix(p.m);ctr.set(0,0,0).applyMatrix4(p.m);
   const glow=p.glow+(mode&&!p.keep?(mode===1?.14:.08):0),fnc=typeof p.c==='function',c0=fnc?null:col(p.c);
   for(let pass=0;pass<(p.ow>0?2:1);pass++){
    for(let i=0;i<cnt;i++){v.fromBufferAttribute(P,i).applyMatrix4(p.m);n.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();
     const k=(vo+i)*3;
     if(pass===0){let c=fnc?col(p.c(v,n)):c0;if(!p.keep)c=mapCol(c,v,mode);pos[k]=v.x;pos[k+1]=v.y;pos[k+2]=v.z;nor[k]=n.x;nor[k+1]=n.y;nor[k+2]=n.z;cl[k]=c.r;cl[k+1]=c.g;cl[k+2]=c.b;gl[vo+i]=glow+(p.keep?10:0)}
     else{if(p.hs)v.sub(ctr).multiplyScalar(1+p.hs*p.ow).add(ctr);else v.addScaledVector(n,TH*p.ow);
      pos[k]=v.x;pos[k+1]=v.y;pos[k+2]=v.z;nor[k]=-n.x;nor[k+1]=-n.y;nor[k+2]=-n.z;cl[k]=.27;cl[k+1]=.15;cl[k+2]=.08;gl[vo+i]=10}}
    const ic=I?I.count:cnt;
    for(let j=0;j<ic;j+=3){const a=I?I.getX(j):j,b=I?I.getX(j+1):j+1,c=I?I.getX(j+2):j+2;
     if(pass===0){idx[io++]=vo+a;idx[io++]=vo+b;idx[io++]=vo+c}else{idx[io++]=vo+a;idx[io++]=vo+c;idx[io++]=vo+b}}
    vo+=cnt}}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(nor,3));
  geo.setAttribute('color',new T.BufferAttribute(cl,3));geo.setAttribute('glow',new T.BufferAttribute(gl,1));geo.setIndex(new T.BufferAttribute(idx,1));geo.computeBoundingSphere();return geo}
}

/* ================= 共用小零件 ================= */
const INK='#2e1a12';
// 大眼睛：深色眼珠＋下方棕色虹膜＋兩顆高光
function eyes(b,surf,o){const y=(o.eyeY??.33)*1.22,p=o.eyeP??0,s=(o.eyeS||1)*.86;
 for(const sd of[-1,1]){const yw=sd*y;
  b.dec(surf,yw,p,.088*s,.108*s,.05,INK,{keep:true,g:G.s1});
  b.dec(surf,yw,p-.045*s,.062*s,.045*s,.03,o.iris||'#6a4030',{keep:true,lift:.008});
  b.dec(surf,yw-.034*s,p+.038*s,.036*s,.04*s,.02,'#ffffff',{keep:true,lift:.016});
  b.dec(surf,yw+.035*s,p-.045*s,.016*s,.016*s,.014,'#ffffff',{keep:true,lift:.018})}}
function cheeks(b,surf,o){const y=(o.chY??.62)*1.1,p=o.chP??((o.eyeP??0)-.17);for(const sd of[-1,1])b.dec(surf,sd*y,p,.08,.048,.025,'#ff9db2',{keep:true,lift:.004})}
function mouth(b,surf,o){const p=o.mP??((o.eyeP??0)-.2);
 if(o.mouth==='beak'){const h=b.hit(surf,0,p+.03);b.seg([h.p.x,h.p.y,h.p.z-.03],[h.p.x,h.p.y-.02,h.p.z+.13],.075,o.beakC||'#ffa43a',{g:G.horn,ow:.8,flat:.7,up:[0,1,0]});
  b.dec(surf,0,p-.08,.045,.03,.02,'#7a2a26',{keep:true,lift:.004});return}
 const w=o.mW||1.4;b.dec(surf,0,p,.06*w,.05,.03,'#6e2424',{keep:true,lift:.004});b.dec(surf,0,p-.022,.04*w,.024,.02,'#ff8193',{keep:true,lift:.012});b.dec(surf,0,p+.028,.064*w,.014,.02,'#5a1c1c',{keep:true,lift:.006});
 if(o.nose!==false){const h=b.hit(surf,0,p+.085);b.dAt(h.p,h.n,.042,.03,.04,o.noseC||'#3a2420',{keep:true,lift:.012,g:G.s1});
  b.dAt(h.p.clone().add(V(-.012,.01,0)),h.n,.012,.008,.01,'#ffffff',{keep:true,lift:.03})}}
function face(b,surf,o){if(!o.noEyes)eyes(b,surf,o);cheeks(b,surf,o);mouth(b,surf,o)}

// 標準 Q 版身體：大頭＋圓身、肚子、腳、小手
function chibi(b,o){const S={};const c=o.c,c2=o.c2;
 if(o.blob){const br=o.br||[.5,.5,.47],hc=o.hc||br[1];S.head={c:[0,hc,0],r:br};b.e(S.head.c,br,c,{g:G.s3});S.surf=[S.head];S.top=hc+br[1];S.hy=hc;
  if(o.pear)b.e([0,.3,0],o.pear,c,{g:G.s2});
  if(o.belly!==false)b.e([0,.33,o.pear?.15:.12],o.pear?[.42,.29,.4]:[.38,.3,.38],o.bellyC||c2,{ow:0});
  if(o.muzzle){S.mz={c:[0,o.muzzle[0],.16],r:[o.muzzle[1],o.muzzle[2],.36]};b.e(S.mz.c,S.mz.r,o.faceC||c2,{ow:0});S.surf.push(S.mz)}}
 else{S.body={c:[0,.36,0],r:[.45,.37,.4]};S.head={c:[0,.79,.03],r:o.hr||[.43,.34,.37]};b.e(S.body.c,S.body.r,c,{g:G.s2});b.e(S.head.c,S.head.r,c,{g:G.s3});
  S.surf=[S.head];S.top=S.head.c[1]+S.head.r[1];S.hy=S.head.c[1];
  if(o.belly!==false)b.e([0,.33,.09],[.36,.29,.35],o.bellyC||c2,{ow:0});
  if(o.muzzle){S.mz={c:[0,S.hy-.1,.1],r:[o.muzzle[1]||.3,o.muzzle[2]||.2,.33]};b.e(S.mz.c,S.mz.r,o.faceC||c2,{ow:0});S.surf.push(S.mz)}}
 const fz=o.blob?.33:.3,fy=.075;
 if(o.feet!==false)for(const sd of[-1,1]){b.e([sd*.24,fy,fz],[.12,.09,.17],o.footC||c,{g:G.s1,rot:[0,sd*.35,0]});if(o.pads)b.e([sd*.24+sd*.05,fy+.01,fz+.15],[.07,.055,.03],o.pads,{ow:0,g:G.s1,rot:[0,sd*.35,0]})}
 if(o.arms!==false)for(const sd of[-1,1])b.e([sd*(o.blob?.33:.33),o.blob?.42:.44,o.blob?.32:.3],[.085,.12,.09],o.armC||c,{g:G.s1,rot:[.3,0,sd*.5],ow:.8});
 face(b,S.surf,o);return S}

function earsLong(b,S,c,inner,o){o=o||{};for(const sd of[-1,1]){const y0=S.hy+.2,a=[sd*.16,y0,-.02],t=[sd*(o.spread||.3),y0+(o.len||.6),-.08];
 b.seg(a,t,o.w||.11,c,{g:G.leaf,flat:.55,up:[0,0,1]});b.seg([a[0],a[1]+.06,a[2]+.035],[t[0]*.95,t[1]-.08,t[2]+.04],(o.w||.11)*.5,inner,{g:G.leaf,flat:.4,up:[0,0,1],ow:0})}}
function earsRound(b,S,c,inner,o){o=o||{};const x=o.x||.3,y=S.hy+(o.y||.26),r=o.r||.11,z=o.z||-.02;for(const sd of[-1,1]){b.e([sd*x,y,z],[r,r,r*.62],c,{g:G.s1,rot:[0,0,-sd*.3]});b.e([sd*x,y-.005,z+r*.42],[r*.58,r*.58,r*.25],inner,{g:G.s1,ow:0,rot:[0,0,-sd*.3]})}}
function earsTri(b,S,c,inner,o){o=o||{};const g=o.g||G.horn;for(const sd of[-1,1]){const a=[sd*(o.x||.22),S.hy+(o.y||.18),-.04],t=[sd*(o.tx||.4),S.hy+(o.h||.66),-.08];
 b.seg(a,t,o.w||.15,c,{g,flat:.4,up:[0,0,1]});b.seg([a[0]*1.02,a[1]+.06,a[2]+.08],[t[0]*.92,t[1]-.1,t[2]+.075],(o.w||.15)*.58,inner,{g,flat:.2,up:[0,0,1],ow:0});
 if(o.fringe)b.seg([a[0]*.95,a[1]+.02,a[2]+.06],[a[0]*1.05,a[1]+.16,a[2]+.06],.06,o.fringe,{g:G.leaf,flat:.4,ow:0})}}
function horns(b,S,c,o){o=o||{};for(const sd of[-1,1])b.seg([sd*(o.x||.17),S.top-.08,-.04],[sd*(o.tx||.24),S.top+(o.h||.2),-.1],o.w||.065,c,{g:o.g||G.horn,ow:.8,hs:o.g===G.oct?.14:0})}
function comb(b,S,c){[[-.07,.0,.07],[0,.05,.085],[.07,0,.07]].forEach(([x,dy,r],i)=>b.e([x,S.top-.02+dy,-.01+i*.0],[r*.8,r,r*.7],c,{g:G.s1}))}
function wingsLeaf(b,c,o){o=o||{};for(const sd of[-1,1])b.seg([sd*.3,o.y||.55,-.2],[sd*(o.tx||.72),(o.y||.55)+(o.h||.32),-.34],o.w||.17,c,{g:G.leaf,flat:.3,up:[0,0,1]})}
function tail(b,pts,r,c,o){for(let i=0;i<pts.length-1;i++)b.seg(pts[i],pts[i+1],r*(1-i/pts.length*.5),c,Object.assign({sph:true},o||{}))}
// 雪花（扁平零件組）
function snowflake(){const s=new B();for(let i=0;i<3;i++){const q=QE(0,0,i*PI/3);s.add(G.box,new T.Matrix4().compose(V(0,0,0),q,V(.17,2,.16)),'#fff')}
 for(let i=0;i<6;i++){const a=i*PI/3;for(const sd of[-1,1]){const q=QE(0,0,a+sd*.75);const c=V(-Math.sin(a)*.6,Math.cos(a)*.6,0).add(V(-Math.sin(a+sd*.75),Math.cos(a+sd*.75),0).multiplyScalar(.2));
  s.add(G.box,new T.Matrix4().compose(c,q,V(.13,.42,.15)),'#fff')}}
 s.add(G.s1,new T.Matrix4().compose(V(0,0,0),new T.Quaternion(),V(.28,.28,.12)),'#fff');return s}
const SNOW=snowflake();
function addSub(b,sub,pos,q,sc,cl,o){const m=new T.Matrix4().compose(V(...pos),q||new T.Quaternion(),V(sc,sc,sc));for(const p of sub.P)b.add(p.g,m.clone().multiply(p.m),cl,o)}
function flower(b,pos,n,up,r,pc,cc,o){o=o||{};const u=V(...up).normalize(),q=basis(u),P=V(...pos);
 for(let i=0;i<n;i++){const a=i/n*TAU;const dir=V(Math.cos(a),o.cup||.25,Math.sin(a)).applyQuaternion(q);b.seg([P.x,P.y,P.z],[P.x+dir.x*r,P.y+dir.y*r,P.z+dir.z*r],r*.42,pc,{g:G.leaf,flat:.35,up:[u.x,u.y,u.z],ow:o.ow??.6})}
 if(o.inner){for(let i=0;i<n;i++){const a=(i+.5)/n*TAU;const dir=V(Math.cos(a)*.6,.8,Math.sin(a)*.6).applyQuaternion(q);b.seg([P.x,P.y,P.z],[P.x+dir.x*r*.85,P.y+dir.y*r*.85,P.z+dir.z*r*.85],r*.36,o.inner,{g:G.leaf,flat:.35,ow:.5})}}
 b.e([P.x+u.x*.02,P.y+u.y*.02,P.z+u.z*.02],[r*.28,r*.22,r*.28],cc,{g:G.s1,ow:.5},q)}

/* ================= 18 隻寵物 ================= */
const PB=[];
// 可選的「會動的額外零件」：PX[id]=(mut)=>[{geo,pos:[x,y,z],rot:[rx,ry,rz],spin}]（geo 已含描邊/上色；spin 弧度/秒，繞零件本地 z 軸轉）
const PX=[];const pxCache={};
// 0 葉耳兔
PB[0]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.25,.17],faceC:'#f8fff0',noseC:'#ff8fa8'});earsLong(b,S,P.c,'#ffb6c8',{len:.62});
 b.seg([.02,S.top-.02,0],[.0,S.top+.13,-.02],.02,'#5a9a3a',{g:G.cyl,ow:.6});b.seg([0,S.top+.12,-.02],[.13,S.top+.2,-.02],.07,'#7cc24a',{g:G.leaf,flat:.3,ow:.6});
 b.e([0,.3,-.36],[.12,.12,.12],'#ffffff',{g:G.s1})};
// 1 橡果小刺蝟（Gemini）
PB[1]=(b,P)=>{const S=chibi(b,{blob:true,br:[.52,.5,.48],c:P.c,c2:P.c2,muzzle:[.55,.4,.3],faceC:'#fcefd6',bellyC:'#fcefd6',eyeP:.08,eyeY:.34,chP:-.08,mP:-.12,footC:'#f6dcc0',armC:'#fbe6c8',pads:'#f2b9a4'});
 const R=rng(7);// 背上蓬鬆圓刺：一團團凸起
 for(let row=0;row<4;row++){const pitch=-.25+row*.32,n=7-row;for(let i=0;i<n;i++){const yaw=PI*.42+(i/(n-1||1))*PI*1.16+(row%2)*.12;const h=b.hit([S.head],yaw,pitch);
  const cc=lerpC(col('#9fd08f'),col('#7fbf78'),R()).getHex();b.e([h.p.x,h.p.y,h.p.z],[.15,.14,.15],cc,{g:G.s0,ow:.7},basis(h.n))}}
 earsRound(b,S,P.c,'#f6c0b8',{x:.36,y:.3,r:.1,z:.12});
 // 橡果帽
 const ty=S.top;b.e([0,ty-.05,-.02],[.32,.15,.3],'#8a5530',{g:G.s2});
 for(let i=0;i<14;i++){const a=i/14*TAU,rr=i%2?.18:.26;const h={p:V(Math.sin(a)*rr,ty-.05+.15*Math.sqrt(1-(rr/.32)**2),Math.cos(a)*rr*.94-.02)};b.e([h.p.x,h.p.y,h.p.z],[.04,.02,.04],'#a8703f',{ow:0,g:G.s0})}
 b.seg([0,ty+.08,-.02],[.02,ty+.2,-.02],.028,'#6b4220',{g:G.cyl,ow:.6});
 b.seg([.02,ty+.19,-.02],[.17,ty+.27,-.02],.075,'#7cc24a',{g:G.leaf,flat:.3,ow:.6,up:[0,1,.3]});b.seg([.02,ty+.19,-.02],[-.13,ty+.29,-.02],.07,'#8fd05a',{g:G.leaf,flat:.3,ow:.6,up:[0,1,.3]})};
// 2 古樹龍
PB[2]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.28,.18],faceC:'#d8f5c0',nose:false});horns(b,S,'#fff3c4');wingsLeaf(b,'#a8e07a');
 tail(b,[[.25,.18,-.25],[.5,.12,-.38],[.7,.2,-.45]],.12,P.c);
 for(let i=0;i<3;i++)b.seg([0,.9-i*.22,-.33+i*.02],[0,.98-i*.22,-.47+i*.02],.06,'#8fd05a',{g:G.leaf,flat:.35,ow:.6,up:[1,0,0]})};
// 3 泡泡青蛙
PB[3]=(b,P)=>{const c=P.c;const S=chibi(b,{blob:true,br:[.56,.44,.48],c,c2:P.c2,eyeP:.5,eyeY:.3,eyeS:.9,chP:.05,chY:.66,mP:.02,mW:2.2,nose:false,noEyes:true});
 for(const sd of[-1,1])b.e([sd*.25,.82,.12],[.17,.16,.16],c,{g:G.s2});
 S.surf=[S.head,{c:[-.25,.82,.12],r:[.17,.16,.16]},{c:[.25,.82,.12],r:[.17,.16,.16]}];
 for(const sd of[-1,1]){const h=b.hit([{c:[sd*.25,.82,.12],r:[.17,.16,.16]}],0,.1);b.dAt(h.p,h.n,.1,.11,.05,INK,{keep:true});b.dAt(h.p.clone().add(V(-.03,.035,0)),h.n,.035,.04,.02,'#fff',{keep:true,lift:.02});b.dAt(h.p.clone().add(V(.025,-.04,0)),h.n,.017,.017,.02,'#fff',{keep:true,lift:.022})}
 b.e([.42,.86,.1],[.1,.1,.1],'#dff6ff',{g:G.s1,ow:.5,glow:.25});b.e([.55,1.02,.05],[.06,.06,.06],'#dff6ff',{g:G.s1,ow:.5,glow:.25});
 for(let i=0;i<5;i++){const a=i/5*TAU+.4;const h=b.hit([S.head],a+PI,.15+(i%2)*.15);b.dAt(h.p,h.n,.07,.06,.03,'#6cc080',{})}};
// 4 睡蓮小水獺（Gemini）
PB[4]=(b,P)=>{const S=chibi(b,{blob:true,pear:[.56,.32,.5],br:[.47,.5,.44],c:P.c,c2:P.c2,muzzle:[.5,.34,.22],faceC:'#fbf3dc',eyeP:.16,eyeY:.33,chP:.0,chY:.6,mP:-.05,noseC:'#3a2a26'});
 earsRound(b,S,P.c,'#8cc3d4',{x:.38,y:.32,r:.09});
 b.seg([.36,.08,-.15],[.85,.04,.1],.15,P.c,{g:G.leaf,flat:.4,up:[0,1,0]});
 // 荷葉＋睡蓮
 const ty=S.top;b.e([0,ty-.05,0],[.4,.05,.38],'#6cbf4a',{g:G.s2,rot:[.32,0,-.08]});b.e([0,ty-.02,.01],[.3,.03,.28],'#82d05e',{g:G.s1,ow:0,rot:[.32,0,-.08]});
 for(let i=0;i<5;i++){const a=i/5*TAU;b.seg([0,ty-.01,-.02],[Math.sin(a)*.32,ty-.03,Math.cos(a)*.3-.02],.012,'#4f9a36',{g:G.cyl,ow:0})}
 flower(b,[0,ty,-.02],7,[0,1,0],.19,'#ffb7cc','#ffd84a',{cup:.6,inner:'#ff9cba'})};
// 5 水晶小鯨
PB[5]=(b,P)=>{const S=chibi(b,{blob:true,br:[.54,.46,.5],c:P.c,c2:P.c2,eyeP:.12,eyeY:.38,chP:-.05,mP:-.08,nose:false,arms:false,feet:false});
 for(let i=0;i<3;i++)b.e([0,.18+i*.08,.36+i*.0],[.32-i*.03,.012,.2],'#bfe6ff',{ow:0,g:G.s1});
 for(const sd of[-1,1])b.seg([sd*.45,.3,.15],[sd*.72,.18,.32],.12,P.c,{g:G.leaf,flat:.35,up:[0,1,0]});
 b.seg([0,.35,-.4],[0,.5,-.7],.1,P.c,{sph:true});for(const sd of[-1,1])b.seg([0,.62,-.68],[sd*.3,.82,-.78],.13,P.c,{g:G.leaf,flat:.35,up:[0,0,1]});
 const ty=S.top;b.seg([0,ty-.04,0],[0,ty+.14,0],.05,'#aee8ff',{g:G.cyl,ow:.5,glow:.2});
 [[0,.22,0,.08],[-.12,.18,.02,.06],[.12,.18,.02,.06],[-.2,.1,0,.045],[.2,.1,0,.045]].forEach(([x,y,z,r])=>b.e([x,ty+y,z],[r,r*1.1,r],'#d6f4ff',{g:G.s1,ow:.6,glow:.3}))};
// 6 沙沙雞
PB[6]=(b,P)=>{ // 沙沙雞：沙色圓滾鵪鶉、棕色斑點、頭頂一根捲羽毛、奶油色臉罩（原創，不用大雞冠）
 const c='#e3c28e',c2='#fff1d6';const S=chibi(b,{blob:true,br:[.52,.46,.48],c,c2,bellyC:c2,eyeP:.22,eyeY:.3,chP:.04,mP:.08,mouth:'beak',beakC:'#c98a4a',arms:false,footC:'#b98552',muzzle:[.6,.3,.2],faceC:'#fff4de'});
 const R=rng(23);for(let i=0;i<16;i++){const h=b.hit([S.head],PI*.45+(i/15)*PI*1.1+(R()-.5)*.2,-.25+R()*.85);b.dAt(h.p,h.n,.035+R()*.015,.028,.025,'#9a6634',{lift:.004})}
 for(let i=0;i<5;i++){const h=b.hit([S.head],(i-2)*.28,.62+(i%2)*.06);b.dAt(h.p,h.n,.03,.025,.02,'#9a6634',{lift:.004})}
 const t=S.top-.02;b.seg([0,t-.04,0],[.04,t+.16,-.02],.016,'#7a4a24',{g:G.cyl,ow:.6});b.seg([.04,t+.14,-.02],[-.02,t+.32,.06],.09,'#7a4a24',{g:G.leaf,flat:.45,ow:.7,up:[1,0,0]});
 for(const sd of[-1,1]){b.seg([sd*.44,.5,-.02],[sd*.58,.26,.06],.15,'#c9a06a',{g:G.leaf,flat:.4,up:[1,0,0]});for(let k=0;k<2;k++)b.e([sd*(.53-k*.02),.42-k*.08,.04],[.015,.05,.06],'#8a5a2c',{ow:0,g:G.s0,rot:[0,0,sd*.3]})}
 b.seg([0,.32,-.42],[0,.48,-.62],.1,'#c9a06a',{g:G.leaf,flat:.4,ow:.7,up:[0,0,1]})};
// 7 仙人掌小狐狸（Gemini）
PB[7]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.33,.2],faceC:'#fbe9cc',hr:[.45,.34,.38],eyeP:.08,eyeY:.32,chP:-.08,mP:-.16,noseC:'#3a2420'});
 earsTri(b,S,P.c,'#ffb4b0',{x:.22,y:.08,tx:.42,h:.64,w:.22,fringe:'#fbe9cc',g:G.leaf});
 const R=rng(11);for(let i=0;i<26;i++){const yaw=(R()*2-1)*PI*.95,pit=R()*1.3-.5;const surf=i<14?[S.head]:[S.body];const h=b.hit(surf,yaw,pit);if(Math.abs(yaw)<.7&&pit<.35&&i<14)continue;b.dAt(h.p,h.n,.022,.022,.03,'#f7e9a0',{lift:.01,g:G.s0})}
 for(let i=0;i<6;i++){const yaw=PI*.5+i*.4;const h=b.hit([S.body],yaw,.1);b.dAt(h.p,h.n,.018,.2,.02,'#8fc489',{lift:.002})}
 flower(b,[.24,S.top-.03,.12],5,[.45,1,.4],.15,'#ff8e86','#ffd25a',{cup:.1});b.seg([.18,S.top-.04,.06],[.08,S.top+.02,.12],.04,'#6cb05a',{g:G.leaf,flat:.3,ow:.5});
 // 蓬鬆尾巴（奶油色尾尖）
 b.seg([.25,.1,-.2],[.95,.8,-.18],.27,P.c,{g:G.spin,flat:.75,up:[0,0,1]});b.seg([.74,.56,-.18],[.98,.86,-.18],.16,'#fbe9cc',{g:G.spin,flat:.8,up:[0,0,1]});
 for(let i=0;i<4;i++){b.e([.4+i*.1,.24+i*.12,-.12-i*0.04],[.018,.018,.018],'#f7e9a0',{ow:0,g:G.s0})}};
// 8 烈陽鳳凰
PB[8]=(b,P)=>{ // 烈陽鳳凰：玫瑰紅圓身、腦後金色太陽環、三根圓頭冠羽、長長上翹的漸層尾羽（原創）
 const c='#f0566a',c2='#ffe6a6';const S=chibi(b,{blob:true,br:[.47,.47,.45],c,c2,eyeP:.2,eyeY:.3,chP:.02,mP:.07,mouth:'beak',beakC:'#ffb13b',arms:false,footC:'#e8963a'});
 b.add(G.torus(.34,.045,6,28),new T.Matrix4().compose(V(0,.82,-.36),QE(-.25,0,0),V(1,1,1)),'#ffcf3a',{ow:.8,glow:.45});
 for(let i=0;i<10;i++){const a=i/10*TAU;b.e([Math.sin(a)*.45,.82+Math.cos(a)*.45,-.41-Math.cos(a)*.11],[.045,.045,.03],'#ffe26a',{g:G.s0,ow:.5,glow:.5})}
 [-.1,0,.1].forEach((x,i)=>{const tip=[x*2.2,S.top+(i===1?.24:.17),-.06];b.seg([x*.5,S.top-.06,-.02],tip,.014,'#c23a4e',{g:G.cyl,ow:.5});b.e(tip,[.05,.05,.03],'#ffcf3a',{g:G.s1,ow:.7,glow:.4})});
 for(const sd of[-1,1])b.seg([sd*.42,.58,-.06],[sd*.56,.3,.04],.15,'#ffb13b',{g:G.leaf,flat:.35,up:[1,0,0]});
 [[-.24,.05],[0,.1],[.24,.05]].forEach(([x,dz],i)=>{const p0=[x*.4,.3,-.4],p1=[x*1.3,.72,-.95-dz],p2=[x*1.7,1.05,-.85-dz];b.seg(p0,p1,.09,i===1?'#ff7a4a':'#f0566a',{sph:true});b.seg(p1,p2,.08,'#ffcf3a',{g:G.leaf,flat:.5,glow:.35})})};
// 9 冰晶兔
PB[9]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.25,.17],faceC:'#f3fbff',noseC:'#ff9fb5'});earsLong(b,S,P.c,'#ffc8d8',{len:.56});
 for(const sd of[-1,1])b.e([sd*.31,S.hy+.85,-.08],[.07,.12,.07],'#8fdcff',{g:G.oct,hs:.18,ow:.8,glow:.12});
 b.e([0,.3,-.36],[.12,.12,.12],'#ffffff',{g:G.s1});b.e([.3,S.top-.04,.05],[.05,.08,.05],'#8fdcff',{g:G.oct,hs:.18,ow:.7,glow:.12,rot:[0,0,-.4]})};
// 10 雪花小海豹（Gemini）
PB[10]=(b,P)=>{const S=chibi(b,{blob:true,hc:.66,pear:[.55,.37,.5],br:[.43,.41,.41],c:P.c,c2:'#ffffff',belly:false,eyeP:.12,eyeY:.36,eyeS:1.15,chP:-.03,chY:.62,mP:-.12,noseC:'#2a1d1a',arms:false,feet:false,muzzle:[.56,.2,.15],faceC:'#ffffff'});
 const R=rng(5);for(let i=0;i<15;i++){const a=i/15*TAU;const rr=.43+R()*.03;b.e([Math.sin(a)*rr,.42+Math.sin(a*2)*.01,Math.cos(a)*rr*.96],[.13,.1,.13],lerpC(col('#9eaaf2'),col('#b4bdf8'),R()).getHex(),{g:G.s1,ow:.7})}
 for(const sd of[-1,1]){b.seg([sd*.4,.3,.28],[sd*.5,.1,.38],.11,'#eef3ff',{sph:true});b.seg([sd*.15,.06,-.38],[sd*.5,.03,-.62],.13,'#eef3ff',{g:G.leaf,flat:.35,up:[0,1,0]})}
 for(const sd of[-1,1])for(let k=-1;k<=1;k++){const h=b.hit(S.surf,sd*(.17+.06),-.08+k*.035);b.dAt(h.p,h.n,.008,.008,.01,'#9aa3b8',{lift:.006,g:G.s0,keep:true})}
 addSub(b,SNOW,[0,S.top+.12,0],QE(-.15,0,0),.16,'#a6e2f5',{ow:.8,hs:.12,glow:.15});b.e([0,S.top-.01,0],[.05,.05,.05],'#a6e2f5',{g:G.s0})};
// 11 冰晶龍
PB[11]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.28,.18],faceC:'#e8f4ff',nose:false});horns(b,S,'#e6fbff',{g:G.oct,w:.06,h:.24});
 for(const sd of[-1,1]){for(let k=0;k<3;k++)b.e([sd*(.42+k*.12),.62+k*.1-k*k*.03,-.28],[.06,.2-k*.03,.04],'#d6f2ff',{g:G.oct,hs:.16,ow:.8,glow:.3,rot:[0,0,sd*(-.6-k*.25)]})}
 tail(b,[[.25,.18,-.25],[.5,.12,-.38],[.68,.18,-.45]],.12,P.c);b.e([.72,.25,-.47],[.06,.12,.06],'#e6fbff',{g:G.oct,hs:.16,ow:.8,glow:.3,rot:[0,0,-.7]})};
// 12 熔岩鼠
PB[12]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.26,.17],faceC:'#ffe9d8',noseC:'#7a2a26'});earsRound(b,S,P.c,'#ffb0a0',{x:.33,y:.3,r:.17});
 tail(b,[[.2,.12,-.3],[.45,.08,-.45],[.62,.2,-.5],[.66,.4,-.42]],.045,'#d0603f');
 lavaCracks(b,[S.head],[[PI,.9],[PI*.75,.6],[PI*1.25,.6]],3);lavaCracks(b,[S.body],[[PI*.7,.5],[PI*1.3,.5],[1.5,.3],[-1.5,.3]],2)};
// 13 火山小恐龍（Gemini）
PB[13]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.3,.2],faceC:'#fde7c8',hr:[.42,.36,.4],eyeP:.1,eyeY:.34,chP:-.1,mP:-.18,nose:false,footC:'#f59c7c'});
 for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.07,-.06);b.dAt(h.p,h.n,.016,.012,.02,'#8a3a2a',{keep:true,lift:.01})}
 // 頭頂迷你火山
 const ty=S.top-.08;b.seg([0,ty-.05,-.02],[0,ty+.2,-.02],.3,'#7a4532',{g:new T.CylinderGeometry(.48,1,1,14,1).translate(0,.5,0),ow:1,hs:0});
 b.e([0,ty+.2,-.02],[.13,.03,.13],'#ffb02e',{g:G.s1,glow:.8,ow:0});b.e([0,ty+.205,-.02],[.08,.025,.08],'#ffe36a',{g:G.s1,glow:1,ow:0});
 for(const a of[.3,1.9,3.6,5])b.seg([Math.sin(a)*.14,ty+.2,Math.cos(a)*.14-.02],[Math.sin(a)*.21,ty+.08,Math.cos(a)*.21-.02],.045,'#ff9a2a',{sph:true,glow:.6,ow:.5});
 [[0,.36,.07],[.07,.46,.06],[.02,.54,.05]].forEach(([x,y,r])=>b.e([x,ty+y,-.02],[r,r*.9,r],'#f4f4f4',{g:G.s1,ow:.6}));
 // 背上金黃圓點＋短尾
 b.seg([.2,.2,-.22],[.95,.08,-.25],.22,P.c,{g:G.horn,up:[0,1,0]});
 const R=rng(3);for(let i=0;i<12;i++){const surf=i<6?[S.head]:[S.body];const h=b.hit(surf,PI*.55+R()*PI*.9,i<6?R()*.5:R()*.6-.1);b.dAt(h.p,h.n,.05,.05,.03,'#f5c04a',{lift:.004})}
 for(let i=0;i<4;i++)b.e([.38+i*.13,.25-i*.035,-.12-i*.02],[.045,.035,.04],'#f5c04a',{ow:0,g:G.s0});for(let i=0;i<4;i++){const h=b.hit([S.head],1.3+i*.25,.15+(i%2)*.18);b.dAt(h.p,h.n,.045,.045,.03,'#f5c04a',{lift:.004})}};
// 14 火焰小龍
PB[14]=(b,P)=>{ // 火焰小龍：紅莓色圓頭小龍、短圓角、背上一排小火苗鱗片、奶油肚、短圓尾（原創）
 const c='#d9415f',c2='#ffe9cf';const S=chibi(b,{blob:true,pear:[.54,.32,.48],br:[.46,.44,.44],hc:.62,c,c2,bellyC:c2,muzzle:[.5,.26,.18],faceC:'#ffd9cf',nose:false,eyeP:.12,eyeY:.36,chP:-.02,mP:-.12,footC:'#c4384f'});
 for(const sd of[-1,1])b.seg([sd*.2,S.top-.08,-.02],[sd*.27,S.top+.08,-.06],.07,'#fff0d0',{g:G.horn,ow:.8});
 for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.1,-.04);b.dAt(h.p,h.n,.014,.01,.02,'#7a1f30',{keep:true,lift:.01})}
 for(let i=0;i<5;i++){const a=PI+(i-2)*.0,pit=.75-i*.32;const y=i<3?S.hy:.3,surf=i<3?[S.head]:[{c:[0,.3,0],r:[.54,.32,.48]}];const h=b.hit(surf,PI,i<3?1.3-i*.45:.7-(i-3)*.5);
  b.seg([h.p.x,h.p.y-.02,h.p.z+.02],[h.p.x,h.p.y+.2,h.p.z-.06],.075,i%2?'#ffb02e':'#ff8a2a',{g:G.leaf,flat:.55,glow:.5,ow:.6});b.seg([h.p.x,h.p.y,h.p.z],[h.p.x,h.p.y+.08,h.p.z-.03],.03,'#fff09a',{g:G.leaf,flat:.5,glow:.8,ow:0})}
 b.e([.08,.16,-.52],[.17,.13,.16],c,{g:G.s1});b.e([.15,.2,-.64],[.07,.06,.07],'#ffb02e',{g:G.s0,glow:.5,ow:.6});
 wingsLeaf(b,'#ffa3b1',{y:.6,tx:.7,h:.28,w:.15})};
// 15 星星兔
PB[15]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,muzzle:[0,.25,.17],faceC:'#f8f4ff',noseC:'#ff8fb5'});earsLong(b,S,P.c,'#ffc0dc',{len:.6});
 b.e([0,.3,-.36],[.12,.12,.12],'#fff6c8',{g:G.s1});
 [[0,.85,.45],[0,-.9,.35],[1,.75,-.1],[1,-.8,0],[0,1.6,.2],[0,-1.7,.3],[1,1.9,.1],[1,-2.2,.2],[0,PI,.4],[1,PI,0]].forEach(([w,yaw,pit],i)=>{const h=b.hit(w?[S.body]:[S.head],yaw,pit);b.dAt(h.p,h.n,.075,.075,.04,i%3?'#ffe45a':'#fff6c0',{g:G.star,lift:.008,glow:.3,roll:i*.7})})};
// 16 土星小章魚（Gemini）
PB[16]=(b,P)=>{const S=chibi(b,{blob:true,br:[.52,.5,.5],c:P.c,c2:P.c2,belly:false,eyeP:.12,eyeY:.33,eyeS:1.05,chP:-.06,chY:.6,mP:-.14,nose:false,arms:false,feet:false});
 S.head.c[1]+=.14;// 抬高身體（下方是觸手）
 b.P.length=0;const H={c:[0,.66,0],r:[.53,.5,.51]};b.e(H.c,H.r,P.c,{g:G.s3});S.surf=[H];S.top=1.16;
 face(b,S.surf,{eyeP:.08,eyeY:.33,eyeS:1.05,chP:-.12,chY:.6,mP:-.24,nose:false});
 // 6 隻短胖觸手（尖端捲起）
 for(let i=0;i<6;i++){const a=(i+.5)/6*TAU;const dx=Math.sin(a),dz=Math.cos(a);
  b.seg([dx*.18,.3,dz*.18],[dx*.48,.07,dz*.48],.15,'#b9a6ea',{sph:true,g:G.s1});b.e([dx*.56,.1,dz*.56],[.09,.08,.09],'#b9a6ea',{g:G.s1});b.e([dx*.52,.065,dz*.52+0],[.05,.03,.05],'#e6dcff',{ow:0,g:G.s0})}
 // 行星環（粉彩色帶）
 ringStack(b,[0,.42,0],QE(PI/2+.2,0,.1),.7,.032,['#ffb8d2','#fff0b0','#a8d8ff']);
 // 頭頂觸角＋發光星星
 b.seg([0,1.12,0],[.04,1.3,-.02],.022,'#8a6a9a',{g:G.cyl,ow:.6});b.seg([.04,1.29,-.02],[.08,1.38,-.03],.022,'#8a6a9a',{g:G.cyl,ow:.6});
 b.add(G.star,new T.Matrix4().compose(V(.09,1.44,-.03),QE(0,0,-.2),V(.12,.12,.12)),'#ffd84a',{ow:1,hs:.12,glow:.6});
 const R=rng(13);for(let i=0;i<7;i++){const h=b.hit([H],(R()*2-1)*PI,.2+R()*.9);if(Math.abs(h.p.x)<.3&&h.p.z>.3&&h.p.y<.85)continue;b.dAt(h.p,h.n,.035,.035,.03,'#ffffff',{g:G.star4,lift:.005,glow:.4})}};
// 17 銀河鳥
PB[17]=(b,P)=>{ // 銀河鳥：靛紫漸層圓鳥、身上星點、頭頂一根捲曲觸羽頂著小星星、星光翅膀（原創）
 const S=chibi(b,{blob:true,br:[.5,.47,.47],c:p=>lerpC(col('#5f5fd6'),col('#9a8cff'),p.y),c2:'#ecebff',eyeP:.2,eyeY:.3,chP:.02,mP:.07,mouth:'beak',beakC:'#ffd23f',arms:false,footC:'#8a7ad8'});
 b.seg([0,S.top-.03,-.02],[.05,S.top+.14,-.05],.018,'#4848b8',{g:G.cyl,ow:.6});b.seg([.05,S.top+.13,-.05],[.13,S.top+.2,0],.018,'#4848b8',{g:G.cyl,ow:.6});
 b.add(G.star,new T.Matrix4().compose(V(.15,S.top+.25,.01),QE(0,0,-.3),V(.075,.075,.075)),'#ffe36a',{hs:.14,glow:.6});
 const R=rng(29);for(let i=0;i<9;i++){const h=b.hit([S.head],PI*.4+R()*PI*1.2,-.2+R()*.9);b.dAt(h.p,h.n,.03,.03,.02,'#ffffff',{g:G.star4,lift:.005,glow:.5,roll:R()*3})}
 for(const sd of[-1,1]){b.seg([sd*.44,.55,-.05],[sd*.66,.3,.08],.17,'#7b6ff0',{g:G.leaf,flat:.35,up:[1,0,0]});
  for(let k=0;k<2;k++)b.add(G.star4,new T.Matrix4().compose(V(sd*(.55+k*.04),.45-k*.08,.1),QE(0,sd*.9,0),V(.03,.03,.03)),'#fff6c0',{ow:0,glow:.6})}
 b.seg([0,.32,-.42],[0,.42,-.66],.1,'#5f5fd6',{g:G.leaf,flat:.4,ow:.7,up:[0,0,1]})};
// 粉彩行星環：幾圈細環沿環的法線方向疊起來（正面看是一條條色帶）
function ringStack(b,pos,q,R0,tb,cols){const n=V(0,0,1).applyQuaternion(q),P=V(...pos);cols.forEach((c,i)=>{const o=(i-(cols.length-1)/2)*tb*1.25;
 b.add(G.torus(R0-Math.abs(o)*.3,tb,6,32),new T.Matrix4().compose(P.clone().addScaledVector(n,-o),q,V(1,1,1)),c,{ow:i===0||i===cols.length-1?.8:.35})})}
// 熔岩裂紋（發光的折線）
function lavaCracks(b,surf,starts,n){const R=rng(17);for(const[yaw0,pit0]of starts){let yaw=yaw0,pit=pit0;let prev=b.hit(surf,yaw,pit).p;
 for(let i=0;i<n;i++){yaw+=(R()-.5)*.5;pit-=.16+R()*.08;const h=b.hit(surf,yaw,pit);b.seg([prev.x,prev.y,prev.z],[h.p.x,h.p.y,h.p.z],.022,'#ffcf3a',{sph:true,glow:.9,ow:0});prev=h.p}}}

/* ================= R3：新寵物 18–26 ================= */
// 閃電形（扁平擠出）
G.bolt=(()=>{const s=new T.Shape();[[.1,1],[.62,1],[.22,.22],[.62,.22],[-.3,-1],[-.02,-.12],[-.42,-.12]].forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth:.36,bevelEnabled:true,bevelThickness:.1,bevelSize:.08,bevelSegments:1});g.translate(0,0,-.18);g.computeVertexNormals();return g})();
// 糖霜甜甜圈用的扁環
const SPR=['#ff5c8a','#5cc8ff','#ffe14a','#7ee07a','#b98cff','#ffffff'];
function sprinkles(b,pts,R){pts.forEach(([p,n])=>{b.dAt(p,n,.016,.045,.016,SPR[(R()*SPR.length)|0],{keep:true,lift:.012,roll:R()*PI,g:G.s0})})}
// 18 棉花糖小羊
PB[18]=(b,P)=>{const S=chibi(b,{c:'#ffe6f2',c2:'#ffffff',hr:[.42,.33,.36],muzzle:[0,.27,.17],faceC:'#fffafc',bellyC:'#ffffff',noseC:'#ff8fb5',footC:'#ff9cc4',armC:'#fff0f7',eyeP:.04});
 const R=rng(181),W=['#ffcfe6','#fff0f8','#ffbcdc'];
 // 身上捲毛（一顆顆棉花糖）
 for(let i=0;i<15;i++){const yaw=(i/15)*TAU+R()*.2,pit=-.2+R()*.7;const fr=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)));if(fr<.85&&pit<.45)continue;const h=b.hit([S.body],yaw,pit);
  b.e([h.p.x,h.p.y,h.p.z],[.12,.11,.12].map(v=>v*(.9+R()*.3)),W[i%3],{g:fr<1.45?G.s1:G.s0,ow:.7})}
 // 頭頂捲毛帽
 for(let i=0;i<8;i++){const a=i/8*TAU,rr=i%2?.2:.3,h=b.hit([S.head],a,1.0-(rr>.25?.3:0));b.e([h.p.x,h.p.y-.02,h.p.z-.02],[.14,.12,.14],W[i%3],{g:Math.cos(a)>-.2?G.s1:G.s0,ow:.7})}

 // 垂下來的小耳朵
 for(const sd of[-1,1]){b.seg([sd*.32,S.hy+.06,0],[sd*.56,S.hy-.1,.04],.1,'#fff0f7',{g:G.leaf,flat:.45,up:[0,1,.3]});b.seg([sd*.35,S.hy+.06,.03],[sd*.52,S.hy-.08,.06],.05,'#ffb6d2',{g:G.leaf,flat:.3,up:[0,1,.3],ow:0})}
 // 紅櫻桃
 const ty=S.top+.12;b.e([.05,ty+.04,0],[.09,.085,.09],'#ff3a5a',{g:G.s1,glow:.12});b.e([.02,ty+.08,.06],[.025,.02,.015],'#ffffff',{g:G.s0,ow:0,keep:true});
 b.seg([.05,ty+.11,0],[.1,ty+.25,-.02],.012,'#5a8a2a',{g:G.cyl,ow:.6});b.seg([.1,ty+.24,-.02],[.2,ty+.27,-.02],.045,'#7cc24a',{g:G.leaf,flat:.3,ow:.5});};
// 19 甜甜圈貓
PB[19]=(b,P)=>{const S=chibi(b,{c:P.c,c2:P.c2,belly:false,muzzle:[0,.24,.16],faceC:'#fff4e0',noseC:'#ff8a9a',footC:'#e8b07a',armC:P.c});
 earsTri(b,S,P.c,'#ffb8b0',{x:.22,y:.16,tx:.36,h:.5,w:.15});
 // 額頭三條焦糖斑紋
 [-.1,0,.1].forEach(x=>{const h=b.hit([S.head],x*1.4,.95);b.dAt(h.p,h.n,.025,.07,.02,'#c98a52',{lift:.004})});
 // 鬍鬚
 for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.62,-.15);b.dAt(h.p,h.n,.09,.008,.01,'#8a5a3a',{keep:true,lift:.01,roll:sd*.12})}
 // 甜甜圈泳圈：焦糖麵團＋粉紅糖霜＋彩色糖粒
 const y0=.3;b.add(G.torus(.5,.15,8,20),new T.Matrix4().compose(V(0,y0,.0),QE(PI/2,0,0),V(1,1,1)),'#e8a860',{ow:.9});
 b.add(G.torus(.5,.135,8,20),new T.Matrix4().compose(V(0,y0+.06,0),QE(PI/2,0,0),V(1.01,1.01,.72)),p=>{const a=Math.atan2(p.x,p.z);return'#ff9cc8'},{ow:.6});
 for(let i=0;i<6;i++){const a=i/6*TAU+.2;b.e([Math.sin(a)*.64,y0-.03,Math.cos(a)*.64],[.05,.07,.05],'#ff9cc8',{g:G.s0,ow:0})}
 const R=rng(191),pts=[];for(let i=0;i<14;i++){const a=(i+R()*.6)/14*TAU,bb=.25+R()*1.1;const rad=V(Math.sin(a),0,Math.cos(a));const n=rad.clone().multiplyScalar(Math.cos(bb)).add(V(0,Math.sin(bb)/.72,0)).normalize();
  const p=rad.clone().multiplyScalar(.505+Math.cos(bb)*.136).add(V(0,y0+.06+Math.sin(bb)*.136*.72,0));pts.push([p,n])}sprinkles(b,pts,R);
 // 捲起來的尾巴
 tail(b,[[.0,.25,-.38],[.14,.48,-.58],[-.02,.74,-.52]],.06,P.c);b.e([-.03,.76,-.5],[.07,.07,.07],'#fff4e0',{g:G.s1,ow:.7})};
// 20 糖果獨角馬
PB[20]=(b,P)=>{const S=chibi(b,{c:'#fff0f8',c2:'#ffffff',hr:[.42,.35,.38],muzzle:[0,.3,.2],faceC:'#ffe6f2',noseC:'#ff8fb5',footC:'#c9a8ff',armC:'#fff0f8',eyeP:.08,chP:-.1,mP:-.17});
 earsTri(b,S,'#fff6fb','#ffc8e0',{x:.24,y:.2,tx:.32,h:.46,w:.11});
 // 螺旋糖果角
 const hb=[0,S.top-.08,.14],ht=[0,S.top+.34,.22];b.seg(hb,ht,.095,p=>{const a=Math.atan2(p.x,p.z-.17);const s=((a/TAU+p.y*6)%1+1)%1;return s<.33?'#ff6fae':s<.66?'#5cc4ff':'#ffd84a'},{g:G.horn,ow:.8});
 // 棒棒糖波浪鬃毛（粉紫）
 const MC=['#ffb3e0','#c9a8ff','#ffd0ec'];
 for(let i=0;i<6;i++){const pit=1.15-i*.33;const h=b.hit([S.head],PI,pit);b.e([h.p.x+(i%2?.05:-.05),h.p.y,h.p.z+.02],[.15-i*.008,.13,.13],MC[i%3],{g:G.s1,ow:.8})}
 [[.14,S.top-.03,.1],[-.15,S.top-.05,.08],[-.33,S.hy+.14,.02],[-.4,S.hy-.04,-.02],[-.38,S.hy-.2,-.04]].forEach(([x,y,z],i)=>b.e([x,y,z],[.12-i*.006,.11,.1],MC[i%3],{g:G.s1,ow:.8}));
 // 尾巴（三顆彩色毛球）
 [[0,.32,-.42,.13],[.06,.42,-.56,.12],[.02,.56,-.6,.1]].forEach(([x,y,z,r],i)=>b.e([x,y,z],[r,r,r],MC[i],{g:G.s1,ow:.8}));
 // 身上小愛心點點
 for(const sd of[-1,1]){const h=b.hit([S.body],sd*1.6,.15);b.dAt(h.p,h.n,.05,.05,.03,'#ffb3e0',{lift:.004,g:G.s0})}};
// 21 珊瑚小魚
PB[21]=(b,P)=>{const c=P.c;const bodyC=p=>{const z=p.z;return lerpC(col('#ff7a4a'),col('#ffb07a'),p.y)};
 const S=chibi(b,{blob:true,br:[.46,.44,.52],hc:.52,c:bodyC,c2:'#fff0dc',belly:false,eyeP:.12,eyeY:.42,eyeS:1.05,chP:-.06,chY:.62,mP:-.14,nose:false,arms:false,feet:false});
 // 白色條紋（貼著身體的扁環）
 for(const[z,w]of[[.25,.05],[-.24,.045]]){const f=Math.sqrt(1-(z/.52)**2);b.add(G.torus(1,w,6,26),new T.Matrix4().compose(V(0,.52,z),new T.Quaternion(),V(.46*f+.005,.44*f+.005,1.4)),'#ffffff',{ow:.7})}
 // 大魚鰭：兩側胸鰭、背鰭、尾鰭
 for(const sd of[-1,1])b.seg([sd*.4,.4,.08],[sd*.7,.28,.18],.15,'#ffcf6a',{g:G.leaf,flat:.3,up:[0,1,0]});
 b.seg([0,.9,.05],[0,1.12,-.25],.16,'#ffcf6a',{g:G.leaf,flat:.25,up:[1,0,0]});
 for(const sd of[-1,1])b.seg([0,.5,-.48],[0,.5+sd*.28,-.8],.17,'#ffcf6a',{g:G.leaf,flat:.25,up:[1,0,0]});
 b.e([0,.5,-.52],[.1,.1,.1],'#ff8a5a',{g:G.s1,ow:.6});
 // 小肚鰭當腳
 for(const sd of[-1,1])b.e([sd*.18,.07,.15],[.1,.06,.13],'#ffcf6a',{g:G.s1,ow:.8});
 // 頭頂粉紅珊瑚
 const ty=S.top-.03;const CC='#ff6fa8';b.seg([0,ty-.05,-.04],[0,ty+.18,-.06],.045,CC,{g:G.cyl,ow:.7});
 [[-.1,.24,-.04],[.12,.28,-.06],[-.02,.34,-.1]].forEach(([x,y,z])=>{b.seg([0,ty+.12,-.05],[x,ty+y,z],.035,CC,{g:G.cyl,ow:.7});b.e([x,ty+y,z],[.05,.05,.05],'#ff9cc4',{g:G.s1,ow:.7})});
 // 泡泡
 b.e([.48,1.0,.25],[.07,.07,.07],'#dff6ff',{g:G.s1,ow:.5,glow:.25});b.e([.6,1.15,.2],[.045,.045,.045],'#dff6ff',{g:G.s1,ow:.5,glow:.25})};
// 22 海星寶寶
PB[22]=(b,P)=>{const C=P.c,cy=.52,cz=0;const core={c:[0,cy,cz],r:[.36,.36,.27]};b.e(core.c,core.r,C,{g:G.s3});
 const R=rng(221);
 for(let i=0;i<5;i++){const a=i/5*TAU;const d=V(Math.sin(a),Math.cos(a),0),L=i===0?.5:.56;const tip=[d.x*L,cy+d.y*L,cz-.01];b.seg([d.x*.08,cy+d.y*.08,cz],tip,.24,C,{g:G.leaf,flat:.62,up:[0,0,1]});
  for(let k=1;k<4;k++){const tt=.25+k*.18;b.e([d.x*L*tt,cy+d.y*L*tt,cz+.15-k*.025],[.03,.03,.02],'#ff9a3a',{g:G.s0,ow:0})}}
 face(b,[core],{eyeP:.12,eyeY:.36,eyeS:1.05,chP:-.1,chY:.66,mP:-.22,nose:false});
 // 頭頂小珊瑚髮飾（小貝殼）
 b.e([.18,cy+.5,.05],[.07,.06,.04],'#ff9cc4',{g:G.s1,ow:.7});b.e([.18,cy+.5,.09],[.03,.03,.02],'#ffffff',{g:G.s0,ow:0,keep:true})};
// 23 水母仙子
PB[23]=(b,P)=>{const bell={c:[0,.82,0],r:[.5,.4,.48]};const BC=p=>lerpC(col('#9f86ff'),col('#dcd0ff'),(p.y-.6)*1.6);b.e(bell.c,bell.r,BC,{g:G.s3,glow:.12});
 b.e([0,.6,0],[.47,.13,.45],'#c4b2ff',{g:G.s2,glow:.1});
 // 波浪裙邊
 for(let i=0;i<10;i++){const a=i/10*TAU;b.e([Math.sin(a)*.46,.53,Math.cos(a)*.44],[.12,.075,.12],i%2?'#ff9fd2':'#d8c8ff',{g:G.s1,ow:.7})}
 // 5 條粉色緞帶觸手（波浪）
 for(let i=0;i<5;i++){const a=(i/5)*TAU+PI/5,dx=Math.sin(a)*.24,dz=Math.cos(a)*.22;const pts=[];for(let k=0;k<3;k++){const y=.52-k*.22,w=Math.sin(k*2+i)*.07;pts.push([dx*(1+k*.15)+w*Math.cos(a),y,dz*(1+k*.15)-w*Math.sin(a)])}
  for(let k=0;k<2;k++)b.seg(pts[k],pts[k+1],.075-k*.012,k%2?'#ffa8da':'#ff7fc0',{g:G.leaf,flat:.4,up:[Math.cos(a),0,-Math.sin(a)],ow:.6})}
 face(b,[bell],{eyeP:-.02,eyeY:.34,eyeS:1.1,chP:-.2,chY:.64,mP:-.3,nose:false});
 // 頭頂珍珠＋小光點
 b.e([0,bell.c[1]+bell.r[1]+.04,0],[.08,.08,.08],'#fffaf0',{g:G.s1,ow:.7,glow:.4});
 const R=rng(231);for(let i=0;i<6;i++){const h=b.hit([bell],PI*.3+R()*PI*1.4,.3+R()*.7);b.dAt(h.p,h.n,.03,.03,.02,'#ffffff',{lift:.006,glow:.5,g:G.s0})}};
// 24 雲朵小狗
PB[24]=(b,P)=>{const CW=p=>lerpC(col('#d8ebff'),col('#ffffff'),p.y*1.4);const S=chibi(b,{c:CW,c2:'#ffffff',muzzle:[0,.26,.18],faceC:'#ffffff',noseC:'#3a3050',footC:'#e8f2ff',armC:'#f4f9ff',eyeP:.06});
 const R=rng(241);
 for(let i=0;i<12;i++){const yaw=i/12*TAU+.26,pit=-.1+(i%3)*.25;if(Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))<.9)continue;const h=b.hit([S.body],yaw,pit);b.e([h.p.x,h.p.y,h.p.z],[.13,.12,.13],'#f6faff',{g:G.s0,ow:.6})}
 for(let i=0;i<5;i++){const a=(i-2)*.5,h=b.hit([S.head],a,1.05);b.e([h.p.x,h.p.y-.03,h.p.z-.04],[.12,.1,.12],'#ffffff',{g:G.s1,ow:.7})}
 // 雲朵耳朵（垂耳）
 for(const sd of[-1,1]){[[.42,.04,.02,.13],[.48,-.15,.05,.11]].forEach(([x,y,z,r])=>b.e([sd*x,S.hy+y,z],[r,r,r*.8],'#eef6ff',{g:G.s1,ow:.8}))}
 // 天藍色領巾
 const ny=.6;b.add(G.torus(.36,.05,5,18),new T.Matrix4().compose(V(0,ny,.02),QE(PI/2+.12,0,0),V(1,1,1)),'#5cc0ff',{ow:.8});
 b.seg([0,ny+.02,.34],[0,ny-.2,.4],.16,'#5cc0ff',{g:G.horn,flat:.3,up:[0,0,1],ow:.8});b.e([0,ny,.37],[.05,.04,.03],'#ffffff',{g:G.s0,ow:0});
 // 雲朵尾巴
 [[.0,.36,-.42,.12],[.04,.48,-.5,.1]].forEach(([x,y,z,r])=>b.e([x,y,z],[r,r,r],'#ffffff',{g:G.s1,ow:.7}))};
// 25 風鈴鳥
PB[25]=(b,P)=>{const S=chibi(b,{blob:true,br:[.48,.46,.46],c:p=>lerpC(col('#6cc4ff'),col('#a8e2ff'),p.y),c2:'#f0faff',eyeP:.2,eyeY:.3,chP:.02,mP:.07,mouth:'beak',beakC:'#ffb13b',arms:false,footC:'#ffb13b'});
 // 頭頂兩根小呆毛
 b.seg([0,S.top-.03,0],[-.06,S.top+.15,-.02],.05,'#4aa8f0',{g:G.leaf,flat:.4,ow:.7});b.seg([0,S.top-.03,0],[.08,S.top+.12,-.03],.04,'#4aa8f0',{g:G.leaf,flat:.4,ow:.7});
 // 紙飛機翅膀（三角扁片＋摺線）
 for(const sd of[-1,1]){b.seg([sd*.38,.52,-.08],[sd*.66,.8,-.4],.17,'#f6fcff',{g:G.horn,flat:.12,up:[sd*.3,.2,1],ow:.8});b.seg([sd*.38,.48,-.1],[sd*.6,.64,-.42],.12,'#c8e8fb',{g:G.horn,flat:.12,up:[sd*.3,-.5,1],ow:.8})}
 // 尾巴＋金色小風鈴
 b.seg([0,.38,-.38],[0,.5,-.62],.1,'#4aa8f0',{g:G.leaf,flat:.4,ow:.7,up:[0,0,1]});
 b.seg([0,.46,-.56],[0,.26,-.64],.008,'#8a6a3a',{g:G.cyl,ow:.4});
 const bellG=lathe(t=>t<.85?.55+.45*Math.pow(1-t,1.4)-.1*t:.25*(1-t)/.15+.05,7,12);
 b.add(bellG,new T.Matrix4().compose(V(0,.09,-.64),new T.Quaternion(),V(.13,.18,.13)),'#ffcf3a',{ow:.9,glow:.2});
 b.e([0,.1,-.64],[.035,.035,.035],'#c88a1a',{g:G.s0,ow:0});b.e([-.04,.2,-.58],[.02,.035,.01],'#fff6c0',{g:G.s0,ow:0,keep:true})};
// 26 閃電小龍
PB[26]=(b,P)=>{const S=chibi(b,{c:p=>lerpC(col('#ffc93a'),col('#ffe46a'),p.y),c2:P.c2,muzzle:[0,.28,.18],faceC:'#fff6c8',nose:false,footC:'#f5b52a'});
 horns(b,S,'#5aa8ff',{h:.18,w:.06});
 for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.08,-.06);b.dAt(h.p,h.n,.014,.01,.02,'#8a5a1a',{keep:true,lift:.01})}
 // 背上一排藍色閃電鱗片
 [[S.hy+.28,-.3,.13],[S.hy,-.4,.12],[.5,-.4,.11],[.3,-.4,.1]].forEach(([y,z,s],i)=>b.add(G.bolt,new T.Matrix4().compose(V(0,y,z),QE(0,PI/2,i%2?.25:-.1),V(s,s,s)),i%2?'#3a8cff':'#5ab8ff',{ow:.8,hs:.18,glow:.25}));
 // 尾巴＋閃電尾尖
 tail(b,[[.2,.15,-.3],[.45,.12,-.45],[.62,.24,-.5]],.1,'#ffd03a');
 b.add(G.bolt,new T.Matrix4().compose(V(.7,.42,-.5),QE(0,PI/2,-.3),V(.17,.17,.17)),'#3a8cff',{ow:.8,hs:.18,glow:.3});
 wingsLeaf(b,'#fff2a0',{y:.6,tx:.68,h:.26,w:.14})};

/* 不存在的寵物（例如 27–35 還沒載入）→ 安全退回：一顆有臉的彩色圓球 */
function fallbackPet(b,id){const P=SE.PETS[id]||{};const c=P.c||new T.Color().setHSL(((id*.137)%1+1)%1,.7,.72).getStyle();
 chibi(b,{blob:true,br:[.5,.48,.47],c,c2:P.c2||'#ffffff',eyeP:.12,chP:-.04,mP:-.1,nose:false});b.e([0,1.0,0],[.08,.08,.08],'#ffe14a',{g:G.s1,glow:.3})}

const PET_K=1.42;
const FACE_BIAS=.45; // 有傳 face 時，模型再往鏡頭(+Z)多轉一點，臉比較看得到       // 模型單位 → 公尺
const petCache={};
/* ---------- LOD：把零件的基本幾何換成低段數版本（只換「沒被改過頂點」的 Sphere/Cylinder/Cone/Torus/Lathe），外型與上色規則不變 ---------- */
const LOWG=new Map();
// 每級：段數倍率 f、最小 (寬,高) 段數、Lathe 輪廓點是否減半。臉部貼花（keep：眼睛、腮紅、嘴）用比較保守的設定
const LODS=[null,{f:.6,mw:8,mh:6,lp:0},{f:.36,mw:6,mh:4,lp:1,small:[5,3]}],LODK=[null,{f:.6,mw:8,mh:6,lp:0},{f:.5,mw:7,mh:5,lp:0}];
function sameGeo(a,b){const A=a.attributes.position,Bp=b.attributes.position;if(!A||!Bp||A.count!==Bp.count)return null;
 a.computeBoundingBox();b.computeBoundingBox();const off=a.boundingBox.min.clone().sub(b.boundingBox.min),v=new T.Vector3(),w=new T.Vector3(),st=Math.max(1,A.count/40|0);
 for(let i=0;i<A.count;i+=st){v.fromBufferAttribute(A,i);w.fromBufferAttribute(Bp,i).add(off);if(v.distanceToSquared(w)>1e-8)return null}return off}
function mkPrim(g,L){const p=g.parameters,f=L?L.f:1,sm=L&&L.small&&g.type==='SphereGeometry'&&p.widthSegments<=8,mw=L?(sm?L.small[0]:L.mw):0,mh=L?(sm?L.small[1]:L.mh):0,r=(n,m)=>Math.max(Math.min(n,m),Math.round(n*f));  // small：小零件（≤8 段的球）在最低級可再省
 switch(g.type){
  case'SphereGeometry':return new T.SphereGeometry(p.radius,r(p.widthSegments,mw),r(p.heightSegments,mh),p.phiStart,p.phiLength,p.thetaStart,p.thetaLength);
  case'CylinderGeometry':return new T.CylinderGeometry(p.radiusTop,p.radiusBottom,p.height,r(p.radialSegments,mw),p.heightSegments,p.openEnded,p.thetaStart,p.thetaLength);
  case'ConeGeometry':return new T.ConeGeometry(p.radius,p.height,r(p.radialSegments,mw),p.heightSegments,p.openEnded,p.thetaStart,p.thetaLength);
  case'TorusGeometry':return new T.TorusGeometry(p.radius,p.tube,r(p.radialSegments,Math.max(3,mh-1)),r(p.tubularSegments,mw+2),p.arc);
  case'LatheGeometry':{let pts=p.points;if(L&&L.lp&&pts.length>5)pts=pts.filter((q,i)=>i%2===0||i===pts.length-1);const q=new T.LatheGeometry(pts,r(p.segments,Math.min(mw,6)),p.phiStart,p.phiLength);q.computeVertexNormals();return q}}
 return null}
function lowGeo(g,lv,keep){if(!lv||!g.parameters)return g;const key=g.uuid+'_'+lv+(keep?'k':'');if(LOWG.has(key))return LOWG.get(key);let o=g;
 try{const ref=mkPrim(g,null),off=ref&&sameGeo(g,ref);if(off){const q=mkPrim(g,(keep?LODK:LODS)[lv]);if(q&&q.attributes.position.count<g.attributes.position.count){q.translate(off.x,off.y,off.z);o=q}}
  if(ref)ref.dispose()}catch(e){o=g}
 LOWG.set(key,o);return o}
function lodB(b,lv){if(lv)for(const p of b.P)p.g=lowGeo(p.g,lv,p.keep);return b}
function petGeo(id,mut,lv){lv=lv|0;const k=id+'_'+mut+(lv?'_L'+lv:'');if(petCache[k])return petCache[k];
 if(PB[id]){try{const b=new B();PB[id](b,SE.PETS[id]||{c:'#ffb3d1',c2:'#ffffff'});return petCache[k]=lodB(b,lv).build(mut)}catch(e){console.warn('pet build fail',id,e)}}
 const fk='fb'+k;if(petCache[fk])return petCache[fk];const b=new B();fallbackPet(b,id);return petCache[fk]=lodB(b,lv).build(mut)} // 不存在 → 彩色圓球（不快取在正式 key，之後載入的 PB 仍會生效）

/* ================= 蛋 ================= */
const EW=.4;
const eggR=f=>EW*Math.sin(f)*(1+.13*Math.cos(f)),eggY=f=>.5*(1-Math.cos(f));
function eggSurf(f,th){const r=eggR(f),y=eggY(f),e=.001,dr=(eggR(f+e)-eggR(f-e)),dy=(eggY(f+e)-eggY(f-e));const l=Math.hypot(dr,dy);const nr=dy/l,ny=-dr/l;
 return{p:V(r*Math.sin(th),y,r*Math.cos(th)),n:V(nr*Math.sin(th),ny,nr*Math.cos(th))}}
function shellGeo(ribs){const pts=[];const N=14;for(let i=0;i<=N;i++){const f=PI*i/N;pts.push(new T.Vector2(Math.max(1e-3,eggR(f)),eggY(f)))}
 const g=new T.LatheGeometry(pts,ribs?40:22);if(ribs){const P=g.attributes.position;for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),th=Math.atan2(x,z);const f=Math.acos(1-2*y);const k=1+.06*Math.cos(th*ribs)*Math.pow(Math.sin(f),.6);P.setX(i,x*k);P.setZ(i,z*k)}}
 g.computeVertexNormals();return g}
const SHELL=shellGeo(0),SHELLR=shellGeo(10);
const EGGLIFT=.06;      // 蛋殼底部抬高（底座裝飾）
function eggOn(b,f,th,sx,sy,sz,c,o){const s=eggSurf(f,th);s.p.y+=EGGLIFT;return b.dAt(s.p,s.n,sx,sy,sz,c,o)}
function leafRing(b,n,c1,c2,R0){const R=rng(21);for(let i=0;i<n;i++){const a=i/n*TAU+.2;const r0=R0||.26;const dir=V(Math.sin(a),.0,Math.cos(a));
 const len=.3+R()*.06;b.seg([dir.x*r0,.03,dir.z*r0],[dir.x*(r0+len*.55),.27+R()*.08,dir.z*(r0+len*.55)],.12,i%2?c1:c2,{g:G.leaf,flat:.3,up:[dir.x,.5,dir.z],ow:.8})}}
const EB=[];
EB[0]=(b)=>{ // 森林：奶油色＋綠苔斑點＋橡果帽＋葉底座
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>lerpC(col('#e8dcb8'),col('#f6efda'),p.y*1.2));
 const R=rng(31);for(let i=0;i<11;i++){eggOn(b,.8+(i%4)*.45+R()*.2,i/11*TAU*2+R()*.4,.06+R()*.05,.05+R()*.05,.03,R()<.5?'#97c873':'#82b866',{})}
 b.e([0,.93+EGGLIFT,0],[.25,.12,.25],'#8a5530',{g:G.s2});for(let i=0;i<12;i++){const a=i/12*TAU,rr=i%2?.12:.2;b.e([Math.sin(a)*rr,.93+EGGLIFT+.12*Math.sqrt(1-(rr/.25)**2),Math.cos(a)*rr],[.035,.018,.035],'#a8703f',{ow:0,g:G.s0})}
 b.seg([0,1.03+EGGLIFT,0],[.02,1.13+EGGLIFT,0],.025,'#6b4220',{g:G.cyl,ow:.6});b.seg([.02,1.12+EGGLIFT,0],[.15,1.2+EGGLIFT,.03],.065,'#7cc24a',{g:G.leaf,flat:.3,ow:.6});b.seg([.02,1.12+EGGLIFT,0],[-.12,1.21+EGGLIFT,-.02],.06,'#8fd05a',{g:G.leaf,flat:.3,ow:.6});
 leafRing(b,8,'#7fbf5a','#5ea84a')};
EB[1]=(b)=>{ // 湖泊：水藍漸層＋波浪＋荷葉睡蓮
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>{const th=Math.atan2(p.x,p.z),w=.42+Math.sin(th*4)*.03;const y=p.y-EGGLIFT;return y<w-.03?lerpC(col('#5fc0de'),col('#9be0f0'),y/w):y<w?'#d8f6ff':lerpC(col('#e4f4fb'),col('#fbfeff'),(y-w)*2)});
 const R=rng(41);for(let i=0;i<5;i++)eggOn(b,.6+R()*.5,R()*TAU,.03,.03,.025,'#e8fbff',{lift:.004});
 const ty=.97+EGGLIFT;b.e([0,ty,0],[.27,.04,.26],'#6cbf4a',{g:G.s2,rot:[.06,0,.05]});b.e([0,ty+.02,0],[.2,.025,.19],'#82d05e',{g:G.s1,ow:0,rot:[.06,0,.05]});
 flower(b,[0,ty+.03,0],6,[0,1,0],.2,'#ffb7cc','#ffd84a',{cup:.6,inner:'#ff9cba'});leafRing(b,8,'#6cc28a','#4fae76')};
EB[2]=(b)=>{ // 沙漠：薄荷綠仙人掌條紋＋粉花＋沙碗
 b.add(SHELLR,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>{const th=Math.atan2(p.x,p.z);return lerpC(col('#7fb67e'),lerpC(col('#98cc92'),col('#b4dea9'),(p.y-EGGLIFT)),.5+.5*Math.cos(th*10))});
 for(let i=0;i<10;i++)for(let j=0;j<3;j++){const f=.75+j*.6+(i%2)*.3,th=i/10*TAU;eggOn(b,f,th,.016,.016,.03,'#f7ecb0',{lift:.03,g:G.s0})}
 flower(b,[0,1+EGGLIFT,0],6,[0,1,0],.21,'#ff8e86','#ffd25a',{cup:.3});for(const sd of[-1,1])b.seg([0,.99+EGGLIFT,0],[sd*.16,1.0+EGGLIFT,.06],.05,'#6cb05a',{g:G.leaf,flat:.3,ow:.5});
 const bowl=lathe(t=>.26+.26*Math.pow(t,.7),6,24);const P=bowl.attributes.position;for(let i=0;i<P.count;i++){const x=P.getX(i),z=P.getZ(i),y=P.getY(i),th=Math.atan2(x,z);P.setY(i,y*(1+.18*Math.sin(th*7))*.28)}bowl.computeVertexNormals();
 b.add(bowl,new T.Matrix4(),p=>lerpC(col('#e7b07c'),col('#f6d6a6'),p.y*4),{ow:1});
 const tor=G.torus(.52,.045,6,30);b.add(tor,new T.Matrix4().compose(V(0,.28,0),QE(PI/2,0,0),V(1,1,.7)),'#f8dcb0',{ow:.6})};
EB[3]=(b)=>{ // 雪地：冰藍＋雪花＋雪球＋棉花雪底座
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>lerpC(col('#7aa4e2'),col('#cfe2fb'),(p.y-EGGLIFT)*1.15));
 const R=rng(51);for(let i=0;i<7;i++){const s=eggSurf([.85,1.45,2.05][i%3]+R()*.15,i/7*TAU*2+R()*.3);s.p.y+=EGGLIFT;const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(0,0,0),s.n.clone().negate(),V(0,1,0)));
  addSub(b,SNOW,[s.p.x+s.n.x*.01,s.p.y+s.n.y*.01,s.p.z+s.n.z*.01],q,.075+R()*.035,'#ffffff',{ow:0,glow:.2})}
 [[0,0,0,.1],[.08,-.02,.04,.07],[-.08,-.02,-.02,.07],[.02,-.03,-.08,.07],[-.03,-.02,.08,.07]].forEach(([x,y,z,r])=>b.e([x,1.0+EGGLIFT+y,z],[r,r*.85,r],'#f4f8ff',{g:G.s1,ow:.8}));
 addSub(b,SNOW,[0,1.22+EGGLIFT,0],QE(-.2,0,0),.14,'#a6e2f5',{ow:.9,hs:.12,glow:.15});
 for(let i=0;i<13;i++){const a=i/13*TAU;b.e([Math.sin(a)*.36,.07+(i%2)*.03,Math.cos(a)*.36],[.13,.1,.13],'#f2f6ff',{g:G.s0,ow:.8})}};
EB[4]=(b)=>{ // 火山：深橘＋發光熔岩裂紋＋岩石底座＋小火焰
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>lerpC(col('#8a2e16'),col('#e8682a'),(p.y-EGGLIFT)*1.1));
 const R=rng(61);for(let c=0;c<5;c++){let f=.35+R()*.3,th=c/5*TAU+R()*.5;let prev=eggSurf(f,th).p;for(let i=0;i<4;i++){f+=.28+R()*.12;th+=(R()-.5)*.6;const s=eggSurf(Math.min(f,2.9),th).p;
  b.seg([prev.x,prev.y+EGGLIFT,prev.z],[s.x,s.y+EGGLIFT,s.z],.024,'#ffd23a',{sph:true,glow:.95,ow:0});prev=s}}
 for(let i=0;i<3;i++)b.seg([(i-1)*.06,1.0+EGGLIFT-.02,0],[(i-1)*.1,1.18+EGGLIFT+(i===1?.1:0),0],.07-(i===1?0:.015),i===1?'#ffb21f':'#ff7a2a',{g:G.leaf,flat:.6,glow:.6});
 b.seg([0,1.0+EGGLIFT,.01],[0,1.12+EGGLIFT,.01],.04,'#fff09a',{g:G.leaf,flat:.5,glow:.9,ow:0});
 for(let i=0;i<8;i++){const a=i/8*TAU+.3;b.e([Math.sin(a)*.36,.08,Math.cos(a)*.36],[.13,.1,.12],i%2?'#4a3a36':'#5e4a42',{g:G.s0,ow:.8,rot:[0,a,0]});
  if(i%2)b.e([Math.sin(a+.4)*.4,.04,Math.cos(a+.4)*.4],[.07,.03,.07],'#ff9a2a',{g:G.s0,ow:0,glow:.8})}};
EB[5]=(b)=>{ // 太空：紫色漸層＋星星＋行星環
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>lerpC(col('#4c34a8'),col('#c09cf6'),(p.y-EGGLIFT)*1.15));
 const R=rng(71);for(let i=0;i<10;i++){const s=eggSurf(.7+(i%4)*.5+R()*.2,i/10*TAU*3+R()*.4);s.p.y+=EGGLIFT;b.dAt(s.p,s.n,.04+R()*.025,.04+R()*.025,.03,i%3?'#fff6c0':'#ffffff',{g:i%2?G.star:G.star4,lift:.005,glow:.5})}
 ringStack(b,[0,.48,0],QE(PI/2+.4,0,.2),.62,.036,['#ffb8d2','#fff0b0','#a8e8ff']);
 b.add(G.star,new T.Matrix4().compose(V(0,1.14+EGGLIFT,0),new T.Quaternion(),V(.09,.09,.09)),'#ffd84a',{hs:.14,glow:.6});
 for(let i=0;i<6;i++){const a=i/6*TAU;b.e([Math.sin(a)*.34,.06,Math.cos(a)*.34],[.12,.08,.12],i%2?'#8a7fb8':'#a69ad0',{g:G.s0,ow:.8});b.e([Math.sin(a)*.34,.13,Math.cos(a)*.34],[.05,.01,.05],'#6a5f98',{g:G.s0,ow:0})}};
G.disc=new T.CylinderGeometry(1,1,1,16,1).rotateX(PI/2);
/* ================= R3：新蛋主題 6–11 ================= */
function shellFacet(){const pts=[];const N=8;for(let i=0;i<=N;i++){const f=PI*i/N;pts.push(new T.Vector2(Math.max(1e-3,eggR(f)*1.04),eggY(f)-.5))}
 const g=new T.LatheGeometry(pts,9).toNonIndexed();g.computeVertexNormals();return g}
const SHELLF=shellFacet();
const SHELLHI=(()=>{const pts=[];const N=22;for(let i=0;i<=N;i++){const f=PI*i/N;pts.push(new T.Vector2(Math.max(1e-3,eggR(f)),eggY(f)))}const g=new T.LatheGeometry(pts,36);g.computeVertexNormals();return g})();
function cloudRing(b,n,r0,c1,c2,sz){for(let i=0;i<n;i++){const a=i/n*TAU;const s=(sz||.12)*(i%2?.85:1.1);b.e([Math.sin(a)*r0,.07+(i%2)*.04,Math.cos(a)*r0],[s,s*.8,s],i%2?c1:c2,{g:G.s1,ow:.8})}}
function wrapBowl(b,cA,cB,h){const bowl=lathe(t=>.27+.24*Math.pow(t,.8),5,30);const P=bowl.attributes.position;for(let i=0;i<P.count;i++){const x=P.getX(i),z=P.getZ(i),y=P.getY(i),th=Math.atan2(x,z),k=1+.05*Math.cos(th*14);P.setX(i,x*k);P.setZ(i,z*k);P.setY(i,y*(h||.3))}bowl.computeVertexNormals();
 b.add(bowl,new T.Matrix4(),p=>{const th=Math.atan2(p.x,p.z);return Math.cos(th*14)>0?cA:cB},{ow:1})}
EB[6]=(b)=>{ // 糖果：粉紅＋白色螺旋條紋＋彩色糖粒＋鮮奶油櫻桃＋杯子蛋糕紙杯
 b.add(SHELLHI,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>{const th=Math.atan2(p.x,p.z),y=p.y-EGGLIFT;const s=((th/TAU*2+y*1.6)%1+1)%1;return s<.5?lerpC(col('#ff8cc0'),col('#ffb0d6'),y):'#fff4fa'});
 const R=rng(611);for(let i=0;i<18;i++){const s=eggSurf(.7+R()*1.6,R()*TAU);s.p.y+=EGGLIFT;b.dAt(s.p,s.n,.014,.04,.016,SPR[i%SPR.length],{keep:true,lift:.012,roll:R()*PI,g:G.s0})}
 const ty=.98+EGGLIFT;[[.2,.07],[.15,.07],[.09,.06]].forEach(([r,tb],i)=>b.add(G.torus(r,tb,8,20),new T.Matrix4().compose(V(0,ty+i*.08,0),QE(PI/2,0,i*.6),V(1,1,1)),'#fffaf2',{ow:.7}));
 b.e([0,ty+.2,0],[.06,.06,.06],'#fffaf2',{g:G.s1,ow:.6});
 b.e([0,ty+.3,0],[.09,.085,.09],'#ff3a5a',{g:G.s1,ow:.8,glow:.12});b.e([-.03,ty+.33,.06],[.022,.02,.012],'#ffffff',{g:G.s0,ow:0,keep:true});b.seg([0,ty+.37,0],[.05,ty+.48,-.02],.012,'#5a8a2a',{g:G.cyl,ow:.6});
 wrapBowl(b,'#7fe0c8','#ffffff',.32);b.e([0,.3,0],[.5,.05,.5],'#ffd0e6',{g:G.s2,ow:0})};
EB[7]=(b)=>{ // 海底：深海藍漸層＋泡泡＋扇貝珍珠＋珊瑚海草底座
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>{const th=Math.atan2(p.x,p.z),y=p.y-EGGLIFT,w=.6+Math.sin(th*5)*.035;return y<w?lerpC(col('#1f8fc0'),col('#40c8e0'),y/w):y<w+.04?'#c8f6ff':lerpC(col('#7fe0ee'),col('#d8fbff'),(y-w)*2.4)});
 const R=rng(711);for(let i=0;i<7;i++){const s=eggSurf(.9+R()*1.1,R()*TAU);s.p.y+=EGGLIFT;const r=.025+R()*.03;b.dAt(s.p,s.n,r,r,.02,'#e8fbff',{lift:.006,glow:.25,g:G.s1});b.dAt(s.p.clone().add(V(-r*.3,r*.3,0)),s.n,r*.3,r*.3,.01,'#ffffff',{keep:true,lift:.02,g:G.s0})}
 // 扇貝（頂）
 const ty=.96+EGGLIFT;for(let i=0;i<7;i++){const a=(i-3)*.26;b.seg([0,ty,-.05],[Math.sin(a)*.22,ty+.08+Math.cos(a)*.12,-.05-Math.cos(a)*.03],.07,i%2?'#ffc8b0':'#ffb0a0',{g:G.leaf,flat:.4,up:[0,0,1],ow:.6})}
 b.e([0,ty+.05,.06],[.065,.065,.065],'#fffaf0',{g:G.s1,ow:.7,glow:.35});
 // 珊瑚＋海草＋沙
 b.e([0,.06,0],[.42,.07,.42],'#f2dca6',{g:G.s2,ow:.8});
 for(let i=0;i<6;i++){const a=i/6*TAU+.3,x=Math.sin(a)*.36,z=Math.cos(a)*.36;if(i%2){b.seg([x,.06,z],[x*1.1,.3+R()*.06,z*1.1],.035,'#ff6fa8',{g:G.cyl,ow:.7});b.seg([x*1.05,.18,z*1.05],[x*1.3,.32,z*1.3],.03,'#ff6fa8',{g:G.cyl,ow:.7});b.e([x*1.1,.32,z*1.1],[.045,.045,.045],'#ff9cc4',{g:G.s1,ow:.6});b.e([x*1.3,.33,z*1.3],[.04,.04,.04],'#ff9cc4',{g:G.s1,ow:.6})}
  else b.seg([x,.06,z],[x*1.15,.42,z*1.15],.07,i%4?'#3fbf8a':'#5ad8a0',{g:G.leaf,flat:.3,up:[x,0,z],ow:.7})}};
EB[8]=(b)=>{ // 天空：白→天藍＋小天使翅膀＋金色光環＋雲朵底座
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>lerpC(col('#8fd0ff'),col('#ffffff'),Math.min(1,(p.y-EGGLIFT)*1.25)));
 const R=rng(811);for(let i=0;i<4;i++){const s=eggSurf(1.2+R()*.8,i/4*TAU+R()*.4);s.p.y+=EGGLIFT;[[0,0,.06],[.06,-.01,.045],[-.06,-.01,.045]].forEach(([dx,dy,r])=>{const t=V(s.n.z,0,-s.n.x).normalize();b.dAt(s.p.clone().addScaledVector(t,dx).add(V(0,dy,0)),s.n,r,r*.8,.02,'#ffffff',{lift:.006,g:G.s1})})}
 for(const sd of[-1,1])for(let k=0;k<3;k++){const y=.62-k*.1;b.seg([sd*.37,y+EGGLIFT,-.05],[sd*(.68-k*.08),y+.2-k*.06+EGGLIFT,-.15],.12-k*.015,k===1?'#f0f8ff':'#ffffff',{g:G.leaf,flat:.3,up:[0,0,1],ow:.8})}
 b.add(G.torus(.17,.03,6,24),new T.Matrix4().compose(V(0,1.16+EGGLIFT,0),QE(PI/2-.25,0,0),V(1,1,1)),'#ffd23f',{ow:.8,glow:.5});
 cloudRing(b,11,.34,'#e4f2ff','#ffffff',.13)};
EB[9]=(b)=>{ // 水晶：多面切割紫色寶石殼＋水晶簇底座＋頂上水晶
 b.add(SHELLF,new T.Matrix4().makeTranslation(0,.5+EGGLIFT,0),p=>{const y=p.y-EGGLIFT;return lerpC(col('#7a4ad8'),col('#e0b8ff'),y*1.1)},{hs:.035});
 const R=rng(911);for(let i=0;i<6;i++){const s=eggSurf(.9+R()*1.2,R()*TAU);s.p.y+=EGGLIFT;b.dAt(s.p,s.n,.03,.045,.02,'#ffffff',{lift:.03,glow:.6,g:G.oct,keep:true})}
 [[0,.24,0,.08,.2],[.1,.16,.02,.05,.13],[-.09,.15,-.02,.05,.12]].forEach(([x,y,z,w,h],i)=>b.e([x,1.0+EGGLIFT+y-.1,z],[w,h,w],i?'#ff9ce8':'#c8a8ff',{g:G.oct,hs:.16,ow:.8,glow:.35,rot:[0,0,x*2]}));
 for(let i=0;i<9;i++){const a=i/9*TAU,rr=.36+(i%2)*.05,h=.1+(i%3)*.05;b.e([Math.sin(a)*rr,h*.6,Math.cos(a)*rr],[.06,h,.06],['#9a7aff','#ff9ce8','#7ad8ff'][i%3],{g:G.oct,hs:.16,ow:.8,glow:.3,rot:[Math.cos(a)*.4,0,-Math.sin(a)*.4]})}
 b.e([0,.04,0],[.38,.05,.38],'#4a3a7a',{g:G.s1,ow:.8})};
EB[10]=(b)=>{ // 機械：銀色金屬殼＋藍色螢幕笑臉＋螺絲＋天線＋齒輪
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>{const y=p.y-EGGLIFT;return (y>.3&&y<.36)||(y>.72&&y<.76)?'#7f8ea8':lerpC(col('#a8b4c8'),col('#eef2f8'),y)});
 for(let i=0;i<10;i++){const s=eggSurf(Math.acos(1-2*.33),i/10*TAU);s.p.y+=EGGLIFT;b.dAt(s.p,s.n,.022,.022,.02,'#5a6680',{lift:.012,g:G.s0})}
 // 螢幕
 const sc=eggSurf(Math.acos(1-2*.53),0);sc.p.y+=EGGLIFT;b.dAt(sc.p,sc.n,.22,.15,.05,'#2a3a5a',{lift:.004,g:G.s1});
 for(const sd of[-1,1]){b.dAt(sc.p.clone().add(V(sd*.08,.025,0)),sc.n,.028,.04,.02,'#5af0ff',{keep:true,lift:.03,glow:.9,g:G.s0})}
 b.dAt(sc.p.clone().add(V(0,-.045,0)),sc.n,.05,.016,.02,'#5af0ff',{keep:true,lift:.03,glow:.9,g:G.s0});
 // 天線
 const ty=1.0+EGGLIFT;b.e([0,ty-.02,0],[.09,.05,.09],'#7f8ea8',{g:G.s1,ow:.7});b.seg([0,ty,0],[0,ty+.2,0],.018,'#5a6680',{g:G.cyl,ow:.6});b.e([0,ty+.23,0],[.06,.06,.06],'#ff4a6a',{g:G.s1,ow:.7,glow:.7});
 // 側面齒輪
 const gs=eggSurf(1.5,PI*.62);gs.p.y+=EGGLIFT;b.dAt(gs.p,gs.n,.12,.12,.05,'#ffc83a',{lift:.02,g:G.disc,ow:.8});
 const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(0,0,0),gs.n.clone().negate(),V(0,1,0)));
 for(let i=0;i<8;i++){const a=i/8*TAU;const off=V(Math.cos(a)*.14,Math.sin(a)*.14,0).applyQuaternion(q);b.add(G.box,new T.Matrix4().compose(gs.p.clone().add(off).addScaledVector(gs.n,.01),q.clone().multiply(QE(0,0,a)),V(.05,.05,.05)),'#ffc83a',{ow:.6})}
 b.dAt(gs.p,gs.n,.04,.04,.03,'#c8901a',{lift:.07,g:G.s0});
 // 底座：金屬環＋螺絲
 b.add(G.torus(.36,.07,8,26),new T.Matrix4().compose(V(0,.07,0),QE(PI/2,0,0),V(1,1,.8)),'#8a98b0',{ow:.9});
 for(let i=0;i<8;i++){const a=i/8*TAU;b.e([Math.sin(a)*.36,.13,Math.cos(a)*.36],[.03,.02,.03],'#5a6680',{g:G.s0,ow:0})}};
EB[11]=(b)=>{ // 彩虹：粉彩彩虹條紋＋金星＋雲朵底座
 const RB=['#ff9aa8','#ffc078','#ffe878','#a8ec8a','#8ad0ff','#c8a8ff'].map(col);
 b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>{const y=Math.max(0,Math.min(.999,(p.y-EGGLIFT)));const f=y*6,i=f|0,t=f-i;return t>.82&&i<5?lerpC(RB[i],RB[i+1],(t-.82)/.18):RB[i]});
 const R=rng(1111);for(let i=0;i<8;i++){const s=eggSurf(.8+R()*1.5,R()*TAU);s.p.y+=EGGLIFT;b.dAt(s.p,s.n,.035,.035,.03,'#ffffff',{g:G.star4,lift:.006,glow:.5,roll:R()*3})}
 b.add(G.star,new T.Matrix4().compose(V(0,1.14+EGGLIFT,0),new T.Quaternion(),V(.1,.1,.1)),'#ffd84a',{hs:.14,glow:.6});
 for(const sd of[-1,1])b.e([sd*.1,1.0+EGGLIFT,0],[.08,.06,.07],'#ffffff',{g:G.s1,ow:.7});
 cloudRing(b,12,.35,'#fff0fb','#ffffff',.13)};

const EGG_K=1.42;
const eggCache={};
function eggGeo(bi,r,m,lv){lv=lv|0;const k=bi+'_'+r+'_'+m+(lv?'_L'+lv:'');if(eggCache[k])return eggCache[k];const b=new B();
 b.add(G.torus(.5,.06,6,32),new T.Matrix4().compose(V(0,.025,0),QE(PI/2,0,0),V(1,1,.45)),SE.RCOL[r],{keep:true,ow:.8,glow:r?.35:0});
 if(EB[bi]){try{EB[bi](b)}catch(e){console.warn('egg build fail',bi,e)}}else b.add(SHELL,new T.Matrix4().makeTranslation(0,EGGLIFT,0),p=>lerpC(col('#ffd0e8'),col('#fff6fb'),p.y));
 return eggCache[k]=lodB(b,lv).build(m)}

/* ================= 光暈與閃星 ================= */
function canvasTex(fn,s){const c=document.createElement('canvas');c.width=c.height=s||128;fn(c.getContext('2d'),c.width);const t=new T.CanvasTexture(c);return t}
const GLOWT=canvasTex((g,s)=>{const gr=g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);gr.addColorStop(0,'rgba(255,255,255,.9)');gr.addColorStop(.35,'rgba(255,255,255,.45)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,s,s)});
const SPARKT=canvasTex((g,s)=>{const h=s/2;const gr=g.createRadialGradient(h,h,0,h,h,h*.35);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,s,s);
 g.fillStyle='#fff';g.beginPath();for(let i=0;i<8;i++){const a=i*PI/4,r=i%2?h*.12:h*.95;g.lineTo(h+Math.cos(a)*r,h+Math.sin(a)*r)}g.closePath();g.fill()},64);
const glowMat={};function gMat(c){return glowMat[c]||(glowMat[c]=new T.SpriteMaterial({map:GLOWT,color:c,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.55,fog:true}))}
const sparkMat={};function sMat(c,sz){const k=c+sz;return sparkMat[k]||(sparkMat[k]=new T.PointsMaterial({map:SPARKT,color:c,size:sz,transparent:true,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true}))}
const SPARKG=(()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.42,.75,.25, .45,.55,.2, .1,1.1,-.3, -.3,.35,-.35, .38,1.0,.3],3));return g})();
const SHADOWG=new T.CircleGeometry(1,20).rotateX(-PI/2);
const SHADOWM=new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.2,depthWrite:false});
/* ---- 巢中蛋「可以偷」提示：地面稀有度柔光、頂上轉動光芒、傳說光柱 ---- */
const RAYT=canvasTex((g,s)=>{const h=s/2;g.translate(h,h);for(let i=0;i<8;i++){g.rotate(PI/4);const L=i%2?h*.62:h*.98,gr=g.createLinearGradient(0,0,0,-L);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.beginPath();g.moveTo(-h*.07,0);g.lineTo(0,-L);g.lineTo(h*.07,0);g.fill()}
 const c=g.createRadialGradient(0,0,0,0,0,h*.3);c.addColorStop(0,'rgba(255,255,255,1)');c.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=c;g.fillRect(-h,-h,s,s)});
const PILLART=canvasTex((g,s)=>{const gr=g.createLinearGradient(0,s,0,0);gr.addColorStop(0,'rgba(255,255,255,.85)');gr.addColorStop(.35,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,s,s);
 g.globalCompositeOperation='destination-in';const hg=g.createLinearGradient(0,0,s,0);hg.addColorStop(0,'rgba(0,0,0,.4)');hg.addColorStop(.5,'rgba(0,0,0,1)');hg.addColorStop(1,'rgba(0,0,0,.4)');g.fillStyle=hg;g.fillRect(0,0,s,s)},64);
// 可選的外部特效圖（art/fx_sparkle.png、art/fx_star.png）：載得到就換上，載不到就保留程式畫的
function tryArt(tex,url){try{const im=new Image();im.onload=()=>{tex.image=im;tex.needsUpdate=true};im.onerror=()=>{};im.src=url}catch(e){}}
tryArt(SPARKT,'art/fx_sparkle.png');
// 巢中「可以偷」提示星：Logo 貼紙風（金黃→橘漸層＋深咖啡描邊＋白色貼紙外框），一般混合，不再是加法發白的光團
const STICKT=canvasTex((g,s)=>{const h=s/2,P=(R,r)=>{g.beginPath();for(let i=0;i<10;i++){const a=-PI/2+i*PI/5,q=i%2?r:R;g.lineTo(h+Math.cos(a)*q,h+4+Math.sin(a)*q)}g.closePath()};
 g.lineJoin='round';P(h*.8,h*.4);g.lineWidth=s*.1;g.strokeStyle='#ffffff';g.stroke();g.lineWidth=s*.045;g.strokeStyle='#4a2a12';g.stroke();
 const gr=g.createLinearGradient(0,h*.25,0,h*1.75);gr.addColorStop(0,'#fff27a');gr.addColorStop(.5,'#ffc21f');gr.addColorStop(1,'#ff8a1a');g.fillStyle=gr;g.fill();
 g.fillStyle='rgba(255,255,255,.8)';g.beginPath();g.ellipse(h-s*.09,h-s*.1,s*.07,s*.035,-.5,0,7);g.fill()},128);
const NG={disc:new T.PlaneGeometry(1,1).rotateX(-PI/2),pillar:new T.CylinderGeometry(.42,.62,1,16,1,true).translate(0,.5,0)};
const nMat={};function ngMat(kind,c){const k=kind+c;if(nMat[k])return nMat[k];
 return nMat[k]=kind==='ray'?new T.SpriteMaterial({map:STICKT,color:'#ffffff',transparent:true,depthWrite:false,opacity:1,fog:true}):
  new T.MeshBasicMaterial({map:kind==='disc'?GLOWT:PILLART,color:c,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:kind==='pillar'?T.DoubleSide:T.FrontSide,opacity:kind==='disc'?.8:.5,fog:true})}
const NEST_SCALE=1.3;

/* ================= 對外介面 ================= */
let nestGeo=null;
function buildNest(){const b=new B();const R=rng(91);
 b.add(G.torus(1.12,.36,9,28),new T.Matrix4().compose(V(0,.24,0),QE(PI/2,0,0),V(1,1,.62)),p=>{const a=Math.atan2(p.x,p.z);const v=.5+.5*Math.sin(a*23+p.y*30)*Math.sin(a*7);return lerpC(col('#7d5128'),col('#b07a45'),v)},{ow:.9});
 b.e([0,.12,0],[1.0,.1,1.0],p=>lerpC(col('#5a3618'),col('#7a4c26'),Math.hypot(p.x,p.z)),{ow:0,g:G.s2});
 for(let i=0;i<22;i++){const a=i/22*TAU+R()*.2,rr=1.0+R()*.32,y=.3+R()*.14;const d=V(Math.cos(a),0,-Math.sin(a)).multiplyScalar(.45+R()*.25);const c=V(Math.sin(a)*rr,y,Math.cos(a)*rr);
  b.seg([c.x-d.x,c.y-.06+R()*.05,c.z-d.z],[c.x+d.x,c.y+.06-R()*.05,c.z+d.z],.035+R()*.015,R()<.5?'#6b431f':'#c08a52',{g:G.cyl,ow:0})}
 for(let i=0;i<7;i++){const a=R()*TAU,rr=1.32+R()*.15;const c=V(Math.sin(a)*rr,.2+R()*.15,Math.cos(a)*rr);const o=V(Math.sin(a+.5)*(rr+.35),.3+R()*.2,Math.cos(a+.5)*(rr+.35));b.seg([c.x,c.y,c.z],[o.x,o.y,o.z],.03,'#8a5a2b',{g:G.cyl,ow:.5})}
 for(let i=0;i<4;i++){const a=i*1.7+.4,rr=1.38;b.seg([Math.sin(a)*rr,.38,Math.cos(a)*rr],[Math.sin(a+.15)*(rr+.3),.46,Math.cos(a+.15)*(rr+.3)],.1,i%2?'#7cc24a':'#5ea84a',{g:G.leaf,flat:.3,up:[0,1,0],ow:.6})}
 return b.build(0)}

SE.items={
 PET_K,EGG_K,
 makeNest(){if(!nestGeo)nestGeo=buildNest();const g=new T.Group();const m=new T.Mesh(nestGeo,MAT.n);g.add(m);
  return{group:g,eggY:.25,update(){},dispose(){if(g.parent)g.parent.remove(g)}}},
 makeEgg(egg,opts){const bi=egg.b|0,r=egg.r|0,s=egg.s|0,m=egg.m|0;const k=[1,1.28,1.56][s]*EGG_K;
  const g=new T.Group(),inner=new T.Group();g.add(inner);inner.scale.setScalar(k);
  let lod=0;const mesh=new T.Mesh(eggGeo(bi,r,m,0),m===2?MAT.rb:MAT.n);inner.add(mesh);
  let glow=null,spark=null;
  if(r>=1||m){glow=new T.Sprite(gMat(m===1?'#ffd447':m===2?'#ffffff':SE.RCOL[r]));glow.position.y=.62;glow.scale.setScalar(r===2||m?1.9:1.6);glow.renderOrder=2;inner.add(glow)}
  if(r===2||m){spark=new T.Points(SPARKG,sMat(m===1?'#fff1a0':'#ffffff',.42*k));spark.renderOrder=3;inner.add(spark)}
  const ph=Math.random()*10;
  // 巢中模式：放大 1.3 倍＋地面柔光＋頂上轉動光芒（＋傳說光柱）＋呼吸
  const rc=m===1?'#ffd447':SE.RCOL[r];let nest=false,disc=null,ray=null,pillar=null;
  const N={group:g,mesh,h:1.25*k,
   setLod(l){l=Math.max(0,Math.min(2,l|0));if(l===lod)return;lod=l;mesh.geometry=eggGeo(bi,r,m,l)},get lod(){return lod},
   setNestMode(on){nest=!!on;
    if(nest&&!disc){disc=new T.Mesh(NG.disc,ngMat('disc',rc));disc.position.y=.04;disc.renderOrder=1;g.add(disc);
     ray=new T.Sprite(ngMat('ray',r?rc:'#ffffff'));ray.renderOrder=3;g.add(ray);
     if(r===2||m===2){pillar=new T.Mesh(NG.pillar,ngMat('pillar',m===2?'#ffe0ff':SE.RCOL[2]));pillar.scale.set(k*NEST_SCALE,9,k*NEST_SCALE);pillar.renderOrder=2;g.add(pillar)}}
    [disc,ray,pillar].forEach(o=>{if(o)o.visible=nest});N.h=1.25*k*(nest?NEST_SCALE:1);if(!nest)inner.scale.setScalar(k);return N},
   update(dt,t,ex){const tt=t+ph;inner.rotation.z=Math.sin(tt*2.1)*.045;inner.rotation.x=Math.sin(tt*1.7+1)*.03;
    if((tt%6)>5.4)inner.rotation.z+=Math.sin(tt*40)*.06;   // 偶爾抖一下（快孵化的感覺）
    if(m===2)HUE.value=t*1.6;
    if(glow){const p=.85+.15*Math.sin(tt*3);glow.material.opacity=(m?.75:r===2?.75:.6);glow.scale.setScalar((r===2||m?1.9:1.6)*p)}
    if(spark){spark.rotation.y=tt*.8;spark.scale.setScalar(.95+.1*Math.sin(tt*5))}
    if(nest){const br=Math.sin(tt*2.6),kk=k*NEST_SCALE;inner.scale.setScalar(kk*(1+.035*br));
     disc.scale.setScalar(kk*(2.1+.25*br));disc.material.opacity=.55+.3*(.5+.5*Math.sin(t*2.6));
     ray.position.y=kk*1.38+Math.abs(Math.sin(tt*2.2))*.22;ray.scale.setScalar(kk*(r===2?.62:r?.54:.46)*(1+.06*br));ray.material.rotation=Math.sin(tt*1.6)*.18;
     if(pillar)pillar.material.opacity=.32+.12*Math.sin(t*1.7)}},
   dispose(){if(g.parent)g.parent.remove(g)}};
  if(opts&&opts.nest)N.setNestMode(true);
  return N},
 makePet(id,size,mut,opts){id=id|0;size=size|0;mut=mut|0;const k=SE.SZDRAW[size]*PET_K;const lod0=opts&&opts.lod?Math.max(0,Math.min(2,opts.lod|0)):0;
  const g=new T.Group(),turn=new T.Group(),hop=new T.Group(),tilt=new T.Group();g.add(turn);turn.rotation.y=PI/2;turn.add(hop);hop.add(tilt);tilt.rotation.x=-.16;
  const sh=new T.Mesh(SHADOWG,SHADOWM);sh.scale.setScalar(.5*k);sh.position.y=.02;sh.renderOrder=1;turn.add(sh);
  hop.scale.setScalar(k);let lod=lod0;const mesh=new T.Mesh(petGeo(id,mut,lod0),mut===2?MAT.rb:MAT.n);tilt.add(mesh);
  const spins=[];if(PX[id]){const L=pxCache[id+'_'+mut]||(pxCache[id+'_'+mut]=PX[id](mut));L.forEach(q=>{const pv=new T.Group();pv.position.set(...q.pos);pv.rotation.set(...(q.rot||[0,0,0]));const m2=new T.Mesh(q.geo,mesh.material);pv.add(m2);tilt.add(pv);spins.push({m:m2,sp:q.spin||1})})}
  let spark=null,glow=null;if(mut){spark=new T.Points(SPARKG,sMat(mut===1?'#fff1a0':'#ffffff',.4*k));spark.renderOrder=3;hop.add(spark);
   glow=new T.Sprite(gMat(mut===1?'#ffcf40':'#ffffff'));glow.position.y=.55;glow.scale.setScalar(1.7);glow.material.opacity=.5;glow.renderOrder=2;hop.add(glow)}
  const ph=Math.random()*10;let mv=0,walk=0,bias=0;
  return{group:g,mesh,h:1.1*k,
   // 0=完整、1=中、2=低面數（樂園寵物多或離鏡頭遠時由 game 切換；幾何有快取，切換很便宜）
   setLod(l){l=Math.max(0,Math.min(2,l|0));if(l===lod)return;lod=l;mesh.geometry=petGeo(id,mut,l)},get lod(){return lod},
   update(dt,t,ex){const want=ex&&ex.moving?1:0;const fb=ex&&ex.face?(ex.face>0?1:-1)*FACE_BIAS:0;bias+=(fb-bias)*Math.min(1,dt*8);turn.rotation.y=PI/2-bias;mv+=(want-mv)*Math.min(1,dt*8);walk+=dt*(9+3*mv)*mv;
    const tt=t+ph,hp=Math.abs(Math.sin(walk));
    hop.position.y=hp*.32*k*mv;
    const sq=mv>.05?(1+(hp-.5)*.12*mv):1+Math.sin(tt*2.4)*.025;   // 走路 squash&stretch／閒置呼吸
    hop.scale.set(k/Math.sqrt(sq),k*sq,k/Math.sqrt(sq));
    tilt.rotation.z=Math.sin(walk)*.12*mv;tilt.rotation.x=-.16-.1*mv+(mv<.05?Math.sin(tt*1.3)*.02:0);
    sh.scale.setScalar(.5*k*(1-hp*.25*mv));
    if(mut===2)HUE.value=t*1.6;
    if(spark){spark.rotation.y=tt*.9;spark.scale.setScalar(.9+.12*Math.sin(tt*5))}
    if(glow)glow.scale.setScalar(1.7*(.9+.1*Math.sin(tt*3)));
    for(const q of spins)q.m.rotation.z+=(dt||0)*q.sp*(1+1.5*mv)},
   dispose(){if(g.parent)g.parent.remove(g)}}},
 // 測試/除錯用：三角面數
 _petGeo:(id,m,l)=>petGeo(id,m,l),_eggGeo:(b,r,m,l)=>eggGeo(b,r,m,l),
 stats(){const tri=g=>g.index.count/3;const o={};for(const k in petCache)o['pet'+k]=tri(petCache[k]);for(const k in eggCache)o['egg'+k]=tri(eggCache[k]);if(nestGeo)o.nest=tri(nestGeo);return o}
};

/* ================= R3：3D 縮圖與即時預覽（給介面用） =================
   SE.items.thumb(kind,args,px)  kind='pet' args={id,s,m,sil} ／ kind='egg' args={b,r,s,m}
     → 回傳 px×px 的 2D canvas（透明背景；每次回傳新的複本，可直接 appendChild）。依參數快取。
   SE.items.thumbURL(kind,args,px) → 同上的 dataURL（給 <img>/CSS 用），也有快取。
   SE.items.liveView(canvas) → {setPet(id,s,m), setEgg(egg), crack(k), render(t), dispose()}
   全部共用「一個」離屏 WebGLRenderer，畫完再 drawImage 到 2D canvas，不會多開 WebGL context。 */
let RR=null;
function offR(){if(RR)return RR;const c=document.createElement('canvas');c.width=c.height=8;
 RR=new T.WebGLRenderer({canvas:c,alpha:true,antialias:true,preserveDrawingBuffer:true});RR.setPixelRatio(1);RR.setClearColor(0x000000,0);return RR}
function mkStage(){const sc=new T.Scene();
 sc.add(new T.HemisphereLight(0xfff1dc,0xa88a78,.5));
 const key=new T.DirectionalLight(0xffeed6,.58);key.position.set(-3,6,7);sc.add(key);
 const fill=new T.DirectionalLight(0xdce8ff,.1);fill.position.set(6,2,4);sc.add(fill);
 const rim=new T.DirectionalLight(0xfff2d8,.34);rim.position.set(3,3,-8);sc.add(rim);
 const cam=new T.PerspectiveCamera(24,1,.05,200);const hold=new T.Group();sc.add(hold);return{sc,cam,hold}}
const ELEV=.24; // 鏡頭略俯視（弧度）
const CD=V(0,Math.sin(ELEV),Math.cos(ELEV)),CU=V(0,Math.cos(ELEV),-Math.sin(ELEV)),CR=V(1,0,0);
function hideShadow(g){g.traverse(o=>{if(o.isMesh&&o.geometry===SHADOWG)o.visible=false})}
// 依實際頂點把模型框進畫面（fill=佔畫面比例）；回傳腳底投影位置與影子寬度
function fitCam(st,meshes,fill,aspect){st.sc.updateMatrixWorld(true);let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9,w1=-1e9;const v=new T.Vector3();
 for(const m of meshes){const P=m.geometry.attributes.position,step=Math.max(1,(P.count/2500)|0);for(let i=0;i<P.count;i+=step){v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);
  const u=v.dot(CR),vv=v.dot(CU),w=v.dot(CD);if(u<u0)u0=u;if(u>u1)u1=u;if(vv<v0)v0=vv;if(vv>v1)v1=vv;if(w>w1)w1=w}}
 if(u0>u1){u0=v0=-1;u1=v1=1;w1=1}
 v0-=(u1-u0)*.06; // 預留底下影子
 const half=Math.max((u1-u0)/2/aspect,(v1-v0)/2)/fill,uc=(u0+u1)/2,vc=(v0+v1)/2;
 const c=CR.clone().multiplyScalar(uc).addScaledVector(CU,vc);const dist=half/Math.tan(st.cam.fov*PI/360)+w1;
 st.cam.aspect=aspect;st.cam.position.copy(c).addScaledVector(CD,dist);st.cam.lookAt(c);st.cam.updateProjectionMatrix();
 return{sw:(u1-u0)*.36}}
function drawShadow(g,st,W,H,sw,k){const p=V(st.hold.position.x,0,st.hold.position.z).project(st.cam);const x=(p.x+1)/2*W,y=(1-p.y)/2*H;
 const d=st.cam.position.distanceTo(V(0,0,0)),ppu=H/2/(Math.tan(st.cam.fov*PI/360)*d);const rx=Math.max(4,sw*ppu*(k||1)),ry=rx*.32;
 g.save();g.translate(x,y);g.scale(1,ry/rx);const gr=g.createRadialGradient(0,0,0,0,0,rx);gr.addColorStop(0,'rgba(74,42,18,.34)');gr.addColorStop(.6,'rgba(74,42,18,.16)');gr.addColorStop(1,'rgba(74,42,18,0)');
 g.fillStyle=gr;g.beginPath();g.arc(0,0,rx,0,TAU);g.fill();g.restore()}
let TMP=null;
function blit(g,st,W,H,sil,ss){const R=offR();ss=ss||1;const rw=Math.round(W*ss),rh=Math.round(H*ss);R.setSize(rw,rh,false);R.render(st.sc,st.cam);
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 if(!sil){g.drawImage(R.domElement,0,0,rw,rh,0,0,W,H);return}
 if(!TMP)TMP=document.createElement('canvas');TMP.width=W;TMP.height=H;const t=TMP.getContext('2d');t.clearRect(0,0,W,H);t.imageSmoothingQuality='high';t.drawImage(R.domElement,0,0,rw,rh,0,0,W,H);
 t.globalCompositeOperation='source-in';const gr=t.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#6a5a82');gr.addColorStop(1,'#3e3354');t.fillStyle=gr;t.fillRect(0,0,W,H);t.globalCompositeOperation='source-over';
 g.drawImage(TMP,0,0)}
function meshesOf(g){const L=[];g.traverse(o=>{if(o.isMesh&&o.visible&&o.geometry!==SHADOWG&&o.geometry.attributes.position&&!o.userData.nofit)L.push(o)});return L}
function placePet(st,id,s,m,yaw){const o=SE.items.makePet(id,s,m);hideShadow(o.group);o.update(0,0,{});st.hold.add(o.group);o.group.rotation.y=-PI/2+yaw;return o}
function placeEgg(st,e,yaw){const o=SE.items.makeEgg(e);o.update(0,0,{});st.hold.add(o.group);o.group.rotation.y=yaw;return o}
let TS=null;const TC={},TU={};
function thumbKey(kind,a,px){return kind==='egg'?['e',a.b|0,a.r|0,a.s|0,a.m|0,px,a.ev===1?'x':''].join('_'):['p',a.id|0,a.s|0,a.m|0,a.sil?1:0,px,PB[a.id|0]?1:0].join('_')}
function thumbMaster(kind,a,px){a=a||{};px=px||160;const key=thumbKey(kind,a,px);if(TC[key])return TC[key];
 if(!TS)TS=mkStage();const st=TS;let o=null;const out=document.createElement('canvas');out.width=out.height=px;const g=out.getContext('2d');
 try{HUE.value=.6;o=kind==='egg'?placeEgg(st,a,.15):placePet(st,a.id,a.s,a.m,.5);
  const f=fitCam(st,meshesOf(o.group),.8,1);drawShadow(g,st,px,px,f.sw);blit(g,st,px,px,kind!=='egg'&&a.sil,px<=256?2:1)}
 catch(e){console.warn('thumb',kind,a,e)}
 if(o){st.hold.remove(o.group)}return TC[key]=out}
function copyCanvas(c){const o=document.createElement('canvas');o.width=c.width;o.height=c.height;o.getContext('2d').drawImage(c,0,0);return o}
// 孵化裂紋（蛋殼單位空間；三階段）
let CRK=null;function crackGeos(){if(CRK)return CRK;CRK=[];
 // (f, th)：f 越大越靠下；th=0 朝鏡頭。三階段：主裂縫 → 分岔 → 裂開一圈
 const lines=[[[1.48,-.55],[1.62,-.34],[1.44,-.14],[1.64,.08],[1.46,.3],[1.6,.52]],
  [[1.44,-.14],[1.22,-.05],[1.08,-.2]],[[1.64,.08],[1.86,.18],[1.98,.04]],[[1.46,.3],[1.26,.42]],
  [[1.48,-.55],[1.62,-.78],[1.46,-1.0],[1.6,-1.25]],[[1.6,.52],[1.45,.74],[1.62,.98],[1.47,1.22]],[[1.62,-.34],[1.88,-.42],[2.02,-.3]],[[1.08,-.2],[.92,-.08]]];
 const lv=[[0],[1,2,3],[4,5,6,7]];
 for(const L of lv){const b=new B();for(const li of L){const pts=lines[li].map(([f,th])=>{const s=eggSurf(f,th);s.p.y+=EGGLIFT;return{p:s.p.addScaledVector(s.n,.006),n:s.n}});
  for(let i=0;i<pts.length-1;i++){const a=pts[i].p,c=pts[i+1].p;b.seg([a.x,a.y,a.z],[c.x,c.y,c.z],.016,'#4a2a12',{g:G.cyl,ow:0,keep:true});b.e([c.x,c.y,c.z],[.016,.016,.016],'#4a2a12',{g:G.s0,ow:0,keep:true});
   const a2=a.clone().addScaledVector(pts[i].n,.012),c2=c.clone().addScaledVector(pts[i+1].n,.012);b.seg([a2.x,a2.y,a2.z],[c2.x,c2.y,c2.z],.006,'#fff3a0',{g:G.cyl,ow:0,keep:true,glow:1.4})}}
  CRK.push(b.build(0))}return CRK}
const SHARDG=new T.SphereGeometry(1,5,3);
function liveView(canvas){const st=mkStage(),g2=canvas.getContext('2d');let o=null,kind=null,psz=0,cr=0,lt=null,yaw0=0,sw=1,cracks=[],shards=null,flash=null,fitR=null,fxh=null,fxId=0;
 st.sc.userData.__sefxPreview=true;   // R5：給 SE.fx 用（透明背景上的發光粒子也要算 alpha）
 function clear(){if(fxh){fxh.dispose();fxh=null}if(o){st.hold.remove(o.group)}o=null;cracks=[];shards=null;flash=null}
 // 以圓柱包住模型（轉動時不會出框）
 function measure(){st.hold.position.set(0,0,0);st.hold.rotation.set(0,0,0);st.hold.scale.setScalar(1);st.sc.updateMatrixWorld(true);let rm=0,y0=1e9,y1=-1e9;const v=new T.Vector3();
  for(const m of meshesOf(o.group)){const P=m.geometry.attributes.position,step=Math.max(1,(P.count/2000)|0);for(let i=0;i<P.count;i+=step){v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);rm=Math.max(rm,Math.hypot(v.x,v.z));y0=Math.min(y0,v.y);y1=Math.max(y1,v.y)}}
  fitR={rm,y0,y1}}
 function frame(W,H){const {rm,y0,y1}=fitR,hop=(y1-y0)*.1,ymax=y1+hop;const cE=Math.cos(ELEV),sE=Math.sin(ELEV);
  const v0=y0*cE-rm*sE*.7-rm*.08,v1=ymax*cE+rm*sE*.5,aspect=W/H;const fill=kind==='pet'?[.86,.76,.68][psz]||.86:.9,low=kind==='pet'?[0,.05,.08][psz]||0:0;
  const half=Math.max(rm*.92/aspect,(v1-v0)/2)/fill,vc=(v0+v1)/2+half*low;
  const c=CU.clone().multiplyScalar(vc);st.cam.aspect=aspect;st.cam.position.copy(c).addScaledVector(CD,half/Math.tan(st.cam.fov*PI/360)+rm*.3);st.cam.lookAt(c);st.cam.updateProjectionMatrix();sw=rm*.75}
 const api={
  setPet(id,s,m,fx){clear();kind='pet';psz=Math.max(0,Math.min(2,s|0));o=SE.items.makePet(id,s,m);hideShadow(o.group);st.hold.add(o.group);o.group.rotation.y=-PI/2;yaw0=.35;o.update(0,0,{});measure();if(fx)api.setFx(fx);return api},
  // R5：寵物身上顯示特效光環（SE.fx aura）；id=0 關掉
  setFx(id){fxId=id|0;if(fxh){fxh.dispose();fxh=null}if(fxId&&o&&SE.fx&&SE.fx.attach)fxh=SE.fx.attach(o.group,fxId,{mode:'aura',far:1e9,preview:true});return api},
  setEgg(e){clear();kind='egg';o=SE.items.makeEgg(e);st.hold.add(o.group);yaw0=0;o.update(0,0,{});measure();
   const inner=o.mesh.parent;cracks=crackGeos().map(gm=>{const m=new T.Mesh(gm,MAT.n);m.visible=false;m.userData.nofit=true;inner.add(m);return m});
   shards=new T.Group();const sc=e.m===1?'#ffd447':'#fff6e4';for(let i=0;i<9;i++){const sm=new T.Mesh(SHARDG,MAT.n);sm.geometry=shardGeo(sc);sm.userData.nofit=true;const a=i/9*TAU;sm.userData.v=V(Math.sin(a)*(.5+(i%3)*.15),1.2+(i%2)*.5,Math.cos(a)*(.5+(i%3)*.15)+.3);sm.userData.r=V(Math.random()*6,Math.random()*6,0);sm.visible=false;shards.add(sm)}
   inner.add(shards);flash=new T.Sprite(gMat('#fff3b0'));flash.userData.nofit=true;flash.position.y=.6;flash.scale.setScalar(.01);flash.visible=false;inner.add(flash);return api},
  crack(k){cr=Math.max(0,Math.min(1,+k||0));return api},
  render(t){if(t==null)t=performance.now()/1000;const dt=lt==null?0:Math.min(.1,Math.max(0,t-lt));lt=t;const W=canvas.width,H=canvas.height;g2.clearRect(0,0,W,H);if(!o||!W||!H)return;
   const h=st.hold;let yh=0,sq=1,shk=0;
   if(kind==='pet'){o.update(dt,t,{});const ph=(t*.85)%1;if(ph<.32){const q=ph/.32;yh=Math.sin(q*PI)*(fitR.y1-fitR.y0)*.13;sq=1+.06*Math.sin(q*PI)}else if(ph<.44){sq=1-.09*Math.sin((ph-.32)/.12*PI)}
    h.rotation.set(0,yaw0+Math.sin(t*.55)*.55,0)}
   else{o.update(dt,t,{});const pulse=.5+.5*Math.sin(t*2.2);yh=cr<.05?pulse*.04*(fitR.y1-fitR.y0):0;
    const burst=cr>0?(Math.sin(t*3.1)>.2?1:.25):0;shk=Math.sin(t*36)*.11*cr*burst;sq=1+.03*Math.sin(t*2.4)+cr*.05*Math.max(0,Math.sin(t*14));
    h.rotation.set(0,yaw0+Math.sin(t*.5)*.32*(1-cr),shk);
    cracks.forEach((m,i)=>m.visible=cr>[.18,.45,.72][i]);
    const q=Math.max(0,(cr-.86)/.14);if(shards)shards.children.forEach((s,i)=>{s.visible=q>0;const v=s.userData.v;s.position.set(v.x*q*.7,.55+v.y*q*.6-q*q*.5,v.z*q*.7);s.rotation.set(s.userData.r.x*q,s.userData.r.y*q,0);s.scale.setScalar(.07*(1-q*.3))});
    if(flash){flash.visible=cr>.6;const fk=Math.max(0,(cr-.6)/.4);flash.scale.setScalar(.5+fk*2.6);flash.material.opacity=.25+fk*.65}}
   h.position.y=yh;h.scale.set(1/Math.sqrt(sq),sq,1/Math.sqrt(sq));
   frame(W,H);if(fxh)fxh.update(dt,t,{cam:st.cam});drawShadow(g2,st,W,H,sw,1-.35*yh/Math.max(.01,(fitR.y1-fitR.y0)*.13));h.position.y=yh;blit(g2,st,W,H,false)},
  dispose(){clear();o=null}};
 return api}
const SHC={};function shardGeo(c){if(SHC[c])return SHC[c];const b=new B();b.e([0,0,0],[1,.35,.8],c,{g:SHARDG,hs:.25,ow:1});return SHC[c]=b.build(0)}
Object.assign(SE.items,{
 thumb(kind,args,px){return copyCanvas(thumbMaster(kind,args,px))},
 thumbURL(kind,args,px){const key=thumbKey(kind,args||{},px||160);return TU[key]||(TU[key]=thumbMaster(kind,args,px).toDataURL())},
 liveView,
 clearThumbs(){for(const k in TC)delete TC[k];for(const k in TU)delete TU[k]}});

/* 外掛擴充用（js/pets_ext.js 會用這些工具新增寵物 27–35） */
SE.items._kit={B,G,PB,PX,EB,V,QE,PI,TAU,rng,col,lerpC,basis,chibi,face,eyes,cheeks,mouth,earsLong,earsRound,earsTri,horns,comb,wingsLeaf,tail,flower,addSub,ringStack,eggOn,eggSurf,leafRing,starShape,lathe,EGGLIFT,snowflake,lavaCracks,SHELL,SHELLR,SHELLF,SHELLHI,SPR,sprinkles,cloudRing,wrapBowl,fallbackPet,MAT,HUE};
})();
