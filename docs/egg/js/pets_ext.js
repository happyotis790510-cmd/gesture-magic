/* 偷蛋小英雄 3D — pets_ext.js：寵物 27–35（水晶洞窟、機械城、彩虹仙境）
   用 items.js 匯出的 SE.items._kit 工具，風格與 0–17 一致：圓滾滾軟膠玩具、大眼睛、腮紅、描邊。
   模型座標：臉朝 +Z、腳底 y=0、整體高約 1.1～1.25（items 會再 ×PET_K）。每隻合併成 1 個 Mesh。 */
(function(){
const SE=window.SE;if(!SE||!SE.items||!SE.items._kit)return;
const T=THREE,K=SE.items._kit;
const {B,G,PB,PX,V,QE,PI,TAU,rng,col,lerpC,basis,face,earsTri,tail,starShape,lathe}=K;
/* 肚子改乾淨漸層：拿掉凸出的白色肚子橢球（低面數交界會鋸齒、像雜訊顆粒），改成身體頂點色由主色柔和漸變到肚子色 */
const sstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function chibi(b,o){const n0=b.P.length,S=K.chibi(b,o);if(o.belly===false||typeof o.c!=='string')return S;
 const bc=o.bellyC||o.c2;if(typeof bc!=='string')return S;
 const bellyP=o.blob?[0,.33,o.pear?.15:.12]:[0,.33,.09],bellyR=o.blob?(o.pear?[.42,.29,.4]:[.38,.3,.38]):[.36,.29,.35];
 let bi=-1;for(let i=n0;i<b.P.length;i++){const q=b.P[i],e=q.m.elements;if(q.ow===0&&q.c===bc&&Math.abs(e[12]-bellyP[0])<1e-6&&Math.abs(e[13]-bellyP[1])<1e-6&&Math.abs(e[14]-bellyP[2])<1e-6){bi=i;break}}
 if(bi<0)return S;b.P.splice(bi,1);
 const body=b.P[n0];if(!body||body.c!==o.c)return S;const c0=col(o.c),c1=col(bc);
 body.c=(v,n)=>{const dx=(v.x-bellyP[0])/bellyR[0],dy=(v.y-bellyP[1])/bellyR[1],dz=Math.max(0,(bellyP[2]+bellyR[2]*.55-v.z))/bellyR[2];
  const d=Math.sqrt(dx*dx*1.05+dy*dy+dz*dz*.6);const k=(1-sstep(.62,1.0,d))*sstep(-.15,.35,n.z);return lerpC(c0,c1,k)};
 if(o.blob&&o.pear){const pear=b.P[n0+1];if(pear&&pear.c===o.c)pear.c=body.c}
 return S}

/* ---------- 本檔自用幾何 ---------- */
const X={};
// 多面寶石（平面法線→卡通光影會出現切面）
X.dode=new T.DodecahedronGeometry(1,0);
X.ico1=new T.IcosahedronGeometry(1,1);
// 省面數版：葉片、圓錐刺、小球
X.leafL=lathe(t=>Math.pow(Math.sin(PI*Math.pow(t,.75)),.9),5,6);
X.hornL=lathe(t=>Math.pow(1-t,.9)*(1-.15*t),4,7);
X.s1b=new T.SphereGeometry(1,8,5);
// 齒輪
X.gear=(()=>{const s=new T.Shape(),n=8;for(let i=0;i<n*4;i++){const a=i/(n*4)*TAU,r=(i%4<2)?1:.76;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?s.lineTo(x,y):s.moveTo(x,y)}s.closePath();
 const h=new T.Path();h.absarc(0,0,.3,0,TAU,true);s.holes.push(h);
 const g=new T.ExtrudeGeometry(s,{depth:.28,bevelEnabled:false,curveSegments:8});g.translate(0,0,-.14);g.computeVertexNormals();return g})();
// 愛心（尖端朝下，寬約 1）
X.heart=(()=>{const s=new T.Shape(),x=-.25,y=-.47;const P=(a,b)=>[(a+x)*1.8,-(b+y)*1.8];
 s.moveTo(...P(.25,.25));s.bezierCurveTo(...P(.25,.25),...P(.2,0),...P(0,0));s.bezierCurveTo(...P(-.3,0),...P(-.3,.35),...P(-.3,.35));
 s.bezierCurveTo(...P(-.3,.55),...P(-.1,.77),...P(.25,.95));s.bezierCurveTo(...P(.6,.77),...P(.8,.55),...P(.8,.35));
 s.bezierCurveTo(...P(.8,.35),...P(.8,0),...P(.5,0));s.bezierCurveTo(...P(.35,0),...P(.25,.25),...P(.25,.25));
 const g=new T.ExtrudeGeometry(s,{depth:.3,bevelEnabled:true,bevelThickness:.1,bevelSize:.08,bevelSegments:1,curveSegments:6});g.translate(0,0,-.15);g.computeVertexNormals();return g})();
// 閃電
X.bolt=(()=>{const s=new T.Shape();[[.18,1],[-.42,-.02],[-.02,-.02],[-.22,-1],[.44,.16],[.04,.16]].forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth:.2,bevelEnabled:false});g.translate(0,0,-.1);return g})();
// 螺旋角（有凹槽的圓錐，底 y0 尖 y1）
X.spiral=(()=>{const g=lathe(t=>Math.pow(1-t,.85),10,10);const P=g.attributes.position;
 for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),th=Math.atan2(x,z);const k=1+.16*Math.sin(th*2-y*22)*(1-y);P.setX(i,x*k);P.setZ(i,z*k)}g.computeVertexNormals();return g})();

const nhash=n=>{const s=Math.sin(n.x*12.9898+n.y*78.233+n.z*37.719)*43758.5453;return s-Math.floor(s)};
// 寶石切面上色：上亮下暗＋每個切面隨機明暗
const facet=(dark,light,amt)=>(v,n)=>lerpC(col(dark),col(light),.42+.4*n.y+.18*n.z+(nhash(n)-.5)*(amt||.35));
const star4=(b,p,s,c,o)=>b.add(G.star4,new T.Matrix4().compose(V(...p),QE(0,0,(o&&o.roll)||0),V(s,s,s)),c,Object.assign({ow:0,glow:.6},o||{}));

/* ================= 27 寶石蝸牛 ================= */
PB[27]=(b,P)=>{const c=P.c,c2=P.c2;
 // 軟軟的腹足（往後拖）
 b.e([0,.13,-.12],[.34,.14,.6],c,{g:G.s2});b.e([0,.1,-.66],[.17,.09,.2],c,{g:G.s1});
 b.e([0,.31,.24],[.3,.24,.27],c,{g:G.s2});b.e([0,.3,.42],[.21,.16,.1],c2,{ow:0});
 const H={c:[0,.56,.3],r:[.41,.39,.37]};b.e(H.c,H.r,c,{g:G.s3});
 face(b,[H],{eyeP:.05,eyeY:.34,eyeS:1.05,chP:-.12,chY:.6,mP:-.21,nose:false});
 // 觸角＋發光小亮點
 for(const sd of[-1,1]){b.seg([sd*.13,.86,.26],[sd*.25,1.12,.2],.032,c,{g:G.cyl,ow:.6});b.e([sd*.26,1.15,.2],[.07,.07,.07],'#fff6a8',{g:G.s1,ow:.7,glow:.65})}
 // 紫色多面寶石殼＋金色托座
 b.add(G.torus(.3,.055,6,22),new T.Matrix4().compose(V(0,.32,-.3),QE(PI/2,0,0),V(1,1,1)),'#ffd46a',{ow:.8,glow:.1});
 b.add(X.dode,new T.Matrix4().compose(V(0,.68,-.32),QE(.35,.3,.12),V(.42,.45,.42)),facet('#6b3fd0','#ead6ff',.4),{ow:1,hs:.07,glow:.12});
 b.e([-.12,.92,-.2],[.07,.05,.04],'#ffffff',{g:G.s0,ow:0,glow:.6,rot:[.3,0,.6]});
 star4(b,[.2,.95,-.14],.06,'#ffffff');star4(b,[-.3,.68,-.06],.045,'#fff6c0',{roll:.4});star4(b,[.34,.55,-.2],.04,'#ffffff')};

/* ================= 28 水晶蝙蝠 ================= */
PB[28]=(b,P)=>{const c=P.c,c2=P.c2;
 const S=chibi(b,{blob:true,br:[.5,.47,.46],c,c2,eyeP:.12,eyeY:.33,eyeS:1.12,chP:-.04,mP:-.14,mW:1.2,nose:false,arms:false,footC:'#7d6be6'});
 earsTri(b,S,c,'#ffc6e6',{x:.24,y:.16,tx:.44,h:.72,w:.2});
 // 小尖牙
 for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.07,-.2);b.seg([h.p.x,h.p.y+.01,h.p.z],[h.p.x,h.p.y-.07,h.p.z+.015],.022,'#ffffff',{g:G.horn,ow:.5})}
 // 額頭小水晶
 {const h=b.hit(S.surf,0,.62);b.dAt(h.p,h.n,.06,.085,.06,'#7ff0ff',{g:G.oct,ow:.8,hs:.18,glow:.45,lift:.03})}
 // 水晶片翅膀（扇形）
 const WC=['#7f6cf2','#4fb4f0','#8f7cf6','#6f5ee0'];
 for(const sd of[-1,1]){const o=[sd*.36,.6,-.18];b.seg(o,[sd*.62,.82,-.26],.035,'#6a58d8',{g:G.cyl,ow:.6});
  [[.95,.62,.13],[.98,.32,.14],[.88,.02,.12],[.7,-.24,.1]].forEach(([dx,dy,r],i)=>{const L=[.58,.66,.58,.44][i];const a=[o[0]+sd*.18,o[1]+.08,o[2]-.04];
   b.seg(a,[a[0]+sd*dx*L,a[1]+dy*L,a[2]-.12],r,facet(WC[i],'#cfe4ff',.3),{sph:true,g:G.oct,flat:.3,up:[0,0,1],hs:.1,glow:.15})})}
 // 小肚肚水晶點
 star4(b,[0,.4,.5],.05,'#ffffff',{glow:.5})};

/* ================= 29 鑽石烏龜 ================= */
PB[29]=(b,P)=>{const c=P.c,c2=P.c2;
 // 腳與尾巴
 for(const[x,z]of[[.38,.22],[-.38,.22],[.36,-.4],[-.36,-.4]])b.e([x,.1,z],[.14,.11,.15],c,{g:G.s1});
 b.seg([0,.16,-.58],[0,.12,-.82],.08,c,{g:G.horn,ow:.8});
 // 身體下半＋鑽石殼
 b.e([0,.24,-.08],[.5,.2,.52],'#d8f6e8',{g:G.s2});
 b.add(G.torus(.53,.075,6,28),new T.Matrix4().compose(V(0,.3,-.09),QE(PI/2,0,0),V(1,1,1)),'#4fbf90',{ow:.9});
 b.add(X.ico1,new T.Matrix4().compose(V(0,.4,-.1),QE(0,.2,0),V(.58,.56,.58)),facet('#3a9ad8','#c8f2ff',.45),{ow:1,hs:.06,glow:.06});
 b.add(G.oct,new T.Matrix4().compose(V(0,1.0,-.1),QE(0,.4,0),V(.08,.11,.08)),'#ffb6e0',{ow:.8,hs:.18,glow:.45});
 star4(b,[.26,.86,.06],.055,'#ffffff');star4(b,[-.38,.66,.02],.04,'#ffffff',{roll:.5});
 // 頭（往前伸出）
 b.e([0,.3,.4],[.21,.19,.21],c,{g:G.s1});
 const H={c:[0,.5,.5],r:[.36,.34,.32]};b.e(H.c,H.r,c,{g:G.s3});
 face(b,[H],{eyeP:.08,eyeY:.36,eyeS:1.05,chP:-.12,chY:.62,mP:-.22,mW:1.2,nose:false});
 for(let i=0;i<3;i++){const h=b.hit([H],PI*.7+i*.3,.75);b.dAt(h.p,h.n,.045,.045,.03,'#5cc79a',{lift:.004})}};

/* ================= 30 齒輪小貓 ================= */
PB[30]=(b,P)=>{const c='#b3bfd0',c2=P.c2;
 const S=chibi(b,{c,c2,muzzle:[0,.27,.17],faceC:'#ffffff',noEyes:true,noseC:'#ff8fb0',eyeP:.06,chP:-.1,mP:-.17,footC:'#aeb9c8',armC:'#d6dde7'});
 earsTri(b,S,c,'#8fc0f0',{x:.23,y:.12,tx:.38,h:.56,w:.17});
 // 藍色發光螢幕眼
 for(const sd of[-1,1]){const yw=sd*.4;const h=b.hit(S.surf,yw,.08);
  b.dAt(h.p,h.n,.11,.125,.05,'#22304a',{keep:true,g:G.s1});
  b.dAt(h.p.clone().add(V(0,-.005,0)),h.n,.065,.085,.03,'#5ff0ff',{keep:true,glow:.85,lift:.012});
  b.dAt(h.p.clone().add(V(-sd*.0-.025,.035,0)),h.n,.028,.032,.02,'#ffffff',{keep:true,lift:.024});
  // 臉頰鉚釘
  const r=b.hit(S.surf,sd*.95,-.05);b.dAt(r.p,r.n,.03,.03,.03,'#8f9bb0',{g:G.s1,lift:.006})}
 // 耳朵旁小齒輪髮夾
 b.add(X.gear,new T.Matrix4().compose(V(.33,1.06,.12),QE(-.2,.5,.3),V(.09,.09,.09)),'#ffcc3a',{ow:.8,hs:.1,glow:.1});
 // 背上大金色齒輪（略斜，側面看得到）
 // （背上齒輪改成 PX 會轉動的零件，見檔尾）
 {const n=V(0,0,1).applyQuaternion(QE(0,.55,.2)),c0=V(.1,.6,-.44);const a=c0.clone().addScaledVector(n,-.09),e=c0.clone().addScaledVector(n,.09);b.seg([a.x,a.y,a.z],[e.x,e.y,e.z],.1,'#c98a12',{g:G.cyl,ow:.6})}
 // 肚子按鈕
 b.e([-.08,.38,.43],[.045,.045,.03],'#ff6b6b',{g:G.s1,ow:.5,glow:.2});b.e([.08,.38,.43],[.045,.045,.03],'#ffd84a',{g:G.s1,ow:.5,glow:.2});
 // 電線尾巴＋發光尾尖
 tail(b,[[.22,.18,-.3],[.45,.16,-.46],[.6,.32,-.5],[.58,.52,-.44]],.045,'#9aa6b8');b.e([.57,.58,-.43],[.075,.075,.075],'#5ff0ff',{g:G.s1,ow:.7,glow:.7})};

/* ================= 31 電池毛毛蟲 ================= */
PB[31]=(b,P)=>{const c=P.c,c2=P.c2;
 // 身體三節往後彎成 S 形、尾端翹起（正面與斜上方都看得到一節節電池）
 const SEG=[[.16,-.16,.3,.27,.2],[.44,-.46,.27,.25,.8],[.56,-.82,.24,.22,1.2]];
 SEG.forEach(([x,z,r,rz,ang],i)=>{const y=r+.02+i*.03;const E={c:[x,y,z],r:[r*1.02,r,rz]};const q=QE(0,ang,0),ax=V(0,0,1).applyQuaternion(q),C0=V(x,y,z),gc=col(i%2?'#6fd46c':c),sc=col('#dfe6ef');
  // 電池外觀：每節後段一圈銀色電極環
  b.e(E.c,E.r,gc,{g:G.s2},q);
  b.add(G.torus(r*.95,.055,5,18),new T.Matrix4().compose(V(x,y,z).addScaledVector(ax,-rz*.3),q,V(1,1,1)),sc,{ow:.6});
  b.e([x,y+r*.55,z],[r*.55,r*.22,rz*.6],c2,{ow:0,g:G.s1},q);   // 亮面
  
  for(const sd of[-1,1]){const h=b.hit([E],ang+sd*(PI/2-.3),.12);b.dAt(h.p,h.n,.15,.15,.06,'#ffd23a',{g:X.bolt,lift:.02,glow:.3,keep:true,ow:.7,hs:.1});
   const f=V(sd*r*.62,0,0).applyQuaternion(q);b.e([x+f.x,.05,z+f.z],[.07,.05,.08],'#4fae4c',{g:G.s0,ow:.7})}});
 {const [x,z,r,rz,ang]=SEG[2],y=r+.08,d=V(0,0,-1).applyQuaternion(QE(0,ang,0));const a=V(x,y,z).addScaledVector(d,rz-.02),e=a.clone().addScaledVector(d,.1);
  b.seg([a.x,a.y,a.z],[e.x,e.y,e.z],.09,'#e3e9f1',{g:G.cyl,ow:.7})}
 // 頭
 const H={c:[0,.52,.3],r:[.42,.4,.38]};b.e(H.c,H.r,c,{g:G.s3});
 for(const sd of[-1,1])b.e([sd*.22,.06,.34],[.09,.06,.1],'#4fae4c',{g:G.s1,ow:.6});
 face(b,[H],{eyeP:.06,eyeY:.35,eyeS:1.05,chP:-.11,chY:.6,mP:-.21,nose:false});
 for(const sd of[-1,1]){b.seg([sd*.14,.86,.26],[sd*.24,1.1,.24],.026,'#3f9a3c',{g:G.cyl,ow:.6});b.e([sd*.25,1.13,.24],[.065,.065,.065],'#fff25a',{g:G.s1,ow:.7,glow:.8});
  star4(b,[sd*.25,1.13,.31],.05,'#ffffff',{glow:.9})}};

/* ================= 32 機械恐龍 ================= */
PB[32]=(b,P)=>{const c=P.c,c2=P.c2;
 const S=chibi(b,{c,c2,muzzle:[0,.3,.2],faceC:'#d4e6ff',hr:[.43,.36,.4],eyeP:.1,eyeY:.34,chP:-.1,mP:-.18,nose:false,footC:'#3f7fe0',armC:'#4f92f4'});
 for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.08,-.07);b.dAt(h.p,h.n,.016,.012,.02,'#2a4a8a',{keep:true,lift:.01})}
 // 頭側橘色螺帽耳
 for(const sd of[-1,1]){b.seg([sd*.39,.82,0],[sd*.5,.82,0],.075,'#ff9a3a',{g:G.cyl,ow:.8});b.e([sd*.5,.82,0],[.02,.05,.05],'#c8661a',{g:G.s0,ow:0})}
 // 背上一排橘色螺絲刺
 [[S.head,PI,1.05],[S.head,PI,.55],[S.head,PI,.05],[S.body,PI,.45],[S.body,PI,-.05]].forEach(([E,yaw,pit],i)=>{const h=b.hit([E],yaw,pit);const p=h.p,n=h.n;
  b.dAt(p,n,.075,.075,.06,'#e8782a',{g:G.s1,lift:.02});
  const tip=p.clone().addScaledVector(n,.18-i*.012).add(V(0,.03,0));b.seg([p.x,p.y,p.z],[tip.x,tip.y,tip.z],.06,'#ffad4a',{g:X.hornL,ow:.8})});
 // 胸口愛心燈
 {const h=b.hit([S.body],0,.0);b.dAt(h.p.clone().add(V(0,.03,0)),h.n,.13,.13,.12,'#ff5a80',{g:X.heart,keep:true,glow:.75,ow:.8,hs:.12,lift:.04});
  b.dAt(h.p.clone().add(V(-.035,.065,0)),h.n,.025,.02,.02,'#ffffff',{keep:true,lift:.1,g:G.s1})}
 // 銀色鉚釘
 for(const sd of[-1,1])for(let k=0;k<2;k++){const h=b.hit([S.head],sd*(1.2+k*.35),.15);b.dAt(h.p,h.n,.025,.025,.02,'#dfe8f4',{g:G.s1,lift:.006})}
 // 機械尾巴
 tail(b,[[.22,.2,-.26],[.48,.14,-.42],[.7,.18,-.5]],.13,c);
 b.seg([.72,.2,-.51],[.84,.28,-.58],.06,'#ffad4a',{g:G.horn,ow:.8});
 [[.36,.17,-.35],[.58,.15,-.46]].forEach(p=>b.e(p,[.05,.05,.05],'#ff9a3a',{g:G.s0,ow:.6}))};

/* ================= 33 彩虹蝴蝶 ================= */
PB[33]=(b,P)=>{const c=P.c,c2=P.c2;
 const RB=(v)=>{const d=Math.hypot(v.x,(v.y-.62)*1.1);const t=Math.max(0,Math.min(1,(d-.28)/.72));return new T.Color().setHSL((.96+t*.78)%1,.78,.72)};
 for(const sd of[-1,1]){
  b.seg([sd*.22,.68,-.24],[sd*.95,1.18,-.36],.36,RB,{g:G.leaf,flat:.18,up:[0,0,1]});
  b.seg([sd*.22,.5,-.24],[sd*.78,.2,-.32],.26,RB,{g:G.leaf,flat:.18,up:[0,0,1]});
  [[.62,.92],[.78,1.06],[.5,.32]].forEach(([x,y],i)=>b.e([sd*x,y,-.22-(i<2?.08:.04)],[.05,.05,.02],'#ffffff',{g:G.s0,ow:0,glow:.3}))}
 const S=chibi(b,{blob:true,br:[.47,.46,.44],c,c2,eyeP:.12,eyeY:.33,eyeS:1.1,chP:-.04,mP:-.13,nose:false,footC:'#ff94bc',armC:c});
 // 觸角頂著愛心
 for(const sd of[-1,1]){b.seg([sd*.12,S.top-.05,.02],[sd*.2,S.top+.16,.06],.02,'#b04a7a',{g:G.cyl,ow:.6});b.seg([sd*.2,S.top+.16,.06],[sd*.3,S.top+.26,.1],.02,'#b04a7a',{g:G.cyl,ow:.6});
  b.add(X.heart,new T.Matrix4().compose(V(sd*.31,S.top+.29,.11),QE(0,0,-sd*.25),V(.09,.09,.09)),'#ff5d8f',{ow:.8,hs:.12,glow:.3})}
 // 肚子小條紋
 for(let i=0;i<2;i++)b.e([0,.22+i*.12,.42-i*.01],[.28-i*.05,.025,.05],'#ffc9dd',{ow:0,g:G.s1})};

/* ================= 34 星光小鹿 ================= */
PB[34]=(b,P)=>{const c=P.c,c2=P.c2;
 const S=chibi(b,{c,c2,muzzle:[0,.28,.18],faceC:'#fff4e2',noseC:'#6a3a2a',eyeP:.07,eyeY:.34,chP:-.08,mP:-.17,footC:'#b98a5a'});
 // 側伸的葉形耳
 for(const sd of[-1,1]){b.seg([sd*.3,S.hy+.12,-.04],[sd*.66,S.hy+.24,-.08],.13,c,{g:G.leaf,flat:.42,up:[0,1,.4]});b.seg([sd*.34,S.hy+.135,-.02],[sd*.6,S.hy+.23,-.04],.07,'#ffc3c8',{g:G.leaf,flat:.3,up:[0,1,.4],ow:0})}
 // 金色星星鹿角
 const GC='#ffcf3a';
 for(const sd of[-1,1]){const a=[sd*.15,S.top-.06,-.05],m=[sd*.2,S.top+.12,-.07],t=[sd*.24,S.top+.27,-.08],br=[sd*.38,S.top+.2,-.07];
  b.seg(a,m,.036,GC,{g:G.cyl,ow:.7});b.seg(m,t,.03,GC,{g:G.cyl,ow:.7});b.seg(m,br,.026,GC,{g:G.cyl,ow:.7});
  b.add(G.star,new T.Matrix4().compose(V(...t).add(V(0,.04,0)),QE(0,0,sd*.2),V(.075,.075,.075)),'#ffe46a',{hs:.14,glow:.5});
  b.add(G.star,new T.Matrix4().compose(V(...br).add(V(sd*.03,.02,0)),QE(0,0,-sd*.3),V(.055,.055,.055)),'#ffe46a',{hs:.14,glow:.5})}
 // 身上白色星點
 const R=rng(43);[[S.body,PI*.75,.5],[S.body,PI*1.25,.45],[S.body,PI,.15],[S.body,PI*.6,.05],[S.body,PI*1.4,.1],[S.head,PI*.8,.5],[S.head,PI*1.2,.55],[S.head,PI,.85]].forEach(([E,yaw,pit],i)=>{
  const h=b.hit([E],yaw,pit);b.dAt(h.p,h.n,.045+R()*.02,.045+R()*.02,.03,'#ffffff',{g:i%2?G.star4:G.s1,lift:.006,glow:.3,roll:R()*3})});
 {const h=b.hit(S.surf,0,.55);b.dAt(h.p,h.n,.04,.04,.03,'#fff6c8',{g:G.star4,lift:.008,glow:.5})}
 // 白色小短尾
 b.e([0,.4,-.4],[.11,.12,.1],'#ffffff',{g:G.s1})};

/* ================= 35 夢幻獨角獸 ================= */
PB[35]=(b,P)=>{const c='#fffbfe',c2=P.c2;
 const RC=['#ff8fab','#ffb070','#ffe27a','#9fe39a','#86ccff','#c2a2ff'];
 // 小羽翼（先畫，在身體後）
 for(const sd of[-1,1])[[.64,.38,.14],[.56,.06,.1]].forEach(([dx,dy,r],i)=>{const a=[sd*.3,.56,-.24];
  b.seg(a,[a[0]+sd*dx,a[1]+dy+.1,a[2]-.14],r,(v)=>lerpC(col('#ffffff'),col(i?'#e6dcff':'#ffe9a8'),Math.min(1,Math.abs(v.x)/.95)),{g:X.leafL,flat:.3,up:[0,0,1]})});
 const S=chibi(b,{c,c2,muzzle:[0,.28,.19],faceC:'#ffe4ef',nose:false,eyeP:.08,eyeY:.34,eyeS:1.05,chP:-.08,mP:-.18,iris:'#7a4aa8',footC:'#ffd36a'});
 for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.08,-.06);b.dAt(h.p,h.n,.016,.012,.02,'#e08aa8',{keep:true,lift:.01})}
 earsTri(b,S,c,'#ffc4dc',{x:.25,y:.12,tx:.37,h:.5,w:.13});
 // 金色螺旋角
 b.seg([0,S.top-.1,.16],[0,S.top+.36,.27],.09,'#ffd24a',{g:X.spiral,ow:.8,glow:.18});
 // 彩虹鬃毛：頭頂到後腦一排＋右側垂下一串（正面看得到彩虹）
 const HC=S.head.c,HR=S.head.r;
 for(let i=0;i<5;i++){const a=.35+i*.44;const d=V(0,Math.cos(a),-Math.sin(a));
  b.e([HC[0]+.03,HC[1]+d.y*(HR[1]+.03),HC[2]+d.z*(HR[2]+.03)],[.15,.14,.14],RC[i],{g:X.s1b,ow:.7})}
 [[-.2,.34,.1],[-.34,.2,.04],[-.43,.02,-.02]].forEach(([x,dy,z],i)=>b.e([x,HC[1]+dy,HC[2]+z],[.12-i*.008,.13,.12],RC[i+2],{g:X.s1b,ow:.7}));
 b.e([-.13,S.top-.05,.22],[.1,.08,.09],RC[0],{g:X.s1b,ow:.7});
 // 彩虹尾巴
 [[0,.8,-.74],[2,.58,-.8],[4,.36,-.72]].forEach(([k,y,z])=>b.seg([0,.32,-.36],[.08,y,z],.13,RC[k],{g:X.leafL,flat:.55,up:[1,0,0]}));
 star4(b,[-.34,1.2,.12],.05,'#fff6c0');star4(b,[.4,1.02,.18],.04,'#ffffff',{roll:.4})};
/* 30 齒輪小貓：背上大金色齒輪會慢慢轉（走路時轉快） */
if(PX)PX[30]=mut=>{const b=new B();b.add(X.gear,new T.Matrix4().compose(V(0,0,0),new T.Quaternion(),V(.3,.3,.3)),'#ffc531',{ow:1,hs:.06,glow:.12});
 return[{geo:b.build(mut),pos:[.1,.6,-.44],rot:[0,.55,.2],spin:1.4}]};
})();
