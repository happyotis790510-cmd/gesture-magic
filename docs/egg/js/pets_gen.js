/* 偷蛋小英雄 3D — pets_gen.js（R5）：寵物產生器，註冊 PB[36..125]（90 隻）
   依 SE.PETS[id] 的 a（原型 30 種）＋ acc（配件 30 種）＋ c/c2 顏色組出模型；名字裡的關鍵字（象、松鼠、鯨、狼…）會換成子造型。
   用 id 當亂數種子做些微比例變化（耳朵大小、眼睛間距與大小、虹膜顏色、頭身比例、尾巴形狀），同原型也分得出來。
   風格同 0–35：圓滾滾軟膠玩具、大眼睛雙高光、腮紅、深咖啡描邊（items 的合併建構器自動加）。
   模型座標：臉朝 +Z、腳底 y=0、高約 1.1～1.3（items 再 ×PET_K）。每隻合併成 1 個 Mesh；金色/彩虹突變與 LOD 由 items 的 build/lodB 處理。 */
(function(){
const SE=window.SE;if(!SE||!SE.items||!SE.items._kit||!SE.PETS)return;
const T=THREE,K=SE.items._kit;
/* R5 美術總監修正：黃色＋圓胖＋長耳/腮紅的組合遠看像既有 IP 的電氣鼠，改色（只動顏色，UI 2D 縮圖也一起變） */
{const RC={89:['#d98a2a','#ffe6b0'],119:['#b0beff','#ffffff'],120:['#ec8a2a','#ffe6b8']};for(const id in RC){const P=SE.PETS[id];if(P&&P.gen){P.c=RC[id][0];P.c2=RC[id][1]}}}
const {B,G,PB,PX,V,QE,PI,TAU,rng,col,lerpC,basis,face,earsLong,earsRound,earsTri,horns,wingsLeaf,tail,flower,ringStack,lathe}=K;
const INK='#2e1a12';

/* ---------- 顏色工具 ---------- */
const clamp=(x,a,b)=>Math.max(a==null?0:a,Math.min(b==null?1:b,x));
const hx=c=>'#'+col(c).getHexString();
function hsl(c){const h={};col(c).getHSL(h);return h}
function shade(c,dl,ds,dh){const h=hsl(c);return'#'+new T.Color().setHSL((((h.h+(dh||0))%1)+1)%1,clamp(h.s+(ds||0)),clamp(h.l+(dl||0))).getHexString()}
const lum=c=>{const k=col(c);return .3*k.r+.59*k.g+.11*k.b};
const mix=(a,b,t)=>'#'+lerpC(col(a),col(b),t).getHexString();
const isRed=c=>{const h=hsl(c);return h.s>.35&&(h.h<.05||h.h>.93)};
const M=(p,q,s)=>new T.Matrix4().compose(V(...p),q||new T.Quaternion(),V(...(Array.isArray(s)?s:[s,s,s])));
// 和 c 區隔得開的點綴色
function accent(c,alt){const d=Math.abs(lum(c)-lum(alt));return d>.12?alt:(lum(c)>.55?shade(c,-.2,.05):shade(c,.2,-.05))}

/* ---------- 乾淨漸層肚子（同 pets_ext：去掉凸出的肚子橢球，改成身體頂點色漸層） ---------- */
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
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

/* ---------- 本檔幾何 ---------- */
const X={};
X.leafL=lathe(t=>Math.pow(Math.sin(PI*Math.pow(t,.75)),.9),5,6);
X.hornL=lathe(t=>Math.pow(1-t,.9)*(1-.15*t),4,7);
X.spike=lathe(t=>Math.pow(1-t,.7)*.9+.1*(1-t),4,6);
// 圓角方塊（機器人）：法線取自內盒方向，描邊連續
function rbox(seg,rad){const g=new T.BoxGeometry(1,1,1,seg,seg,seg);const P=g.attributes.position,N=g.attributes.normal,v=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3(),h=.5-rad;
 for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);c.set(clamp(v.x,-h,h),clamp(v.y,-h,h),clamp(v.z,-h,h));d.copy(v).sub(c);if(d.lengthSq()<1e-9)d.set(0,1,0);d.normalize();
  v.copy(c).addScaledVector(d,rad);P.setXYZ(i,v.x,v.y,v.z);N.setXYZ(i,d.x,d.y,d.z)}return g}
X.rbox=rbox(5,.3);X.rbox2=rbox(3,.25);
// 幽靈裙擺（下緣波浪）
X.skirt=(()=>{const pts=[[.02,.07],[.3,.03],[.47,.03],[.53,.14],[.54,.34],[.51,.56]].map(([x,y])=>new T.Vector2(x,y));const g=new T.LatheGeometry(pts,20);const P=g.attributes.position;
 for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),th=Math.atan2(x,z);if(y<.16){P.setY(i,y-.055*Math.cos(th*5)*(1-y/.16)*Math.min(1,Math.hypot(x,z)/.4))}}g.computeVertexNormals();return g})();
// 南瓜：6 瓣
X.pump=(()=>{const g=lathe(t=>Math.pow(Math.sin(PI*t),.75),8,24);const P=g.attributes.position;for(let i=0;i<P.count;i++){const x=P.getX(i),z=P.getZ(i),th=Math.atan2(x,z);const k=1-.09*Math.pow(Math.abs(Math.cos(th*3)),3);P.setX(i,x*k);P.setZ(i,z*k)}g.computeVertexNormals();return g})();
// 月牙
X.moon=new T.TorusGeometry(.62,.26,6,14,PI*1.25);
// 音符的旗子、緞帶等扁平小片沿用 leaf
const TOR=(r,tb,a,s)=>G.torus(r,tb,a,s);

/* ---------- 每隻的些微變化（id 當種子） ---------- */
const IRIS=['#6a4030','#6a4030','#3f5f9f','#3d7d55','#7a4a9a','#8a5a2a','#5a4a8a'];
function vary(id){const R=rng(id*7919+101);for(let i=0;i<4;i++)R();
 return{R,id,ear:.86+R()*.3,dEyeY:(R()-.5)*.07,eyeS:.95+R()*.17,dEyeP:(R()-.5)*.05,head:.95+R()*.1,plump:.94+R()*.12,tail:(R()*3)|0,iris:IRIS[(R()*IRIS.length)|0],k:R(),k2:R(),k3:R()}}
function flags(n){const f={};const L={elephant:'象',mammoth:'猛瑪',squirrel:'松鼠',hedgehog:'刺蝟',whale:'鯨',wolf:'狼',camel:'駱駝',jelly:'水母',spider:'蜘蛛',beetle:'甲蟲',snowman:'雪人',chest:'寶箱',candle:'燭火',giraffe:'長頸鹿',zebra:'斑馬',ptero:'翼龍',phoenix:'鳳凰',pegasus:'天馬',reindeer:'馴鹿',parrot:'鸚鵡',hawk:'鷹',crow:'鴉',maple:'楓',lotus:'荷葉',bambooLeaf:'竹葉',shoot:'竹筍',sakura:'櫻花',petal:'花瓣',coconut:'椰子',banana:'香蕉',moon:'月',straw:'稻草',bat:'蝙蝠',pharaoh:'法老',angel:'天使',ginger:'薑餅',jellyfood:'果凍',pudding:'布丁',macaron:'馬卡龍',aurora:'極光',cactus:'仙人掌',lizard:'蜥蜴',stone:'石獅',blackhole:'黑洞',drum:'鼓鼓',trumpet:'小號',gemini:'雙子',bandage:'繃帶',teddy:'絨毛',mars:'火星',meteor:'隕石',soda:'汽水',spore:'孢子',sailor:'水手',crew:'船員',coral:'紅蟹',temple:'神殿',golden:'黃金',storm:'風暴',thunder:'雷雲',nebula:'星雲',comet:'彗星',fire:'火焰',gold2:'小金',cloudy:'雲朵',seaT:'海龜',feather:'羽毛',space:'太空',windup:'發條',block:'積木'};
 for(const k in L)f[k]=n.indexOf(L[k])>=0;return f}

/* ---------- 共用 ---------- */
function base(b,P,v,o){o=o||{};const q=Object.assign({c:P.c,c2:P.c2,iris:v.iris},o);
 q.eyeY=(o.eyeY!=null?o.eyeY:.33)+v.dEyeY;q.eyeS=(o.eyeS||1)*v.eyeS;q.eyeP=(o.eyeP!=null?o.eyeP:0)+v.dEyeP;
 if(o.chP!=null)q.chP=o.chP+v.dEyeP;if(o.mP!=null)q.mP=o.mP+v.dEyeP;
 if(!q.blob&&!q.hr)q.hr=[.43*v.head,.34*v.head,.37*v.head];
 if(q.blob)q.br=(o.br||[.5,.5,.47]).map((x,i)=>i===1?x:x*v.head);
 const n0=b.P.length;const S=chibi(b,q);S.n0=n0;S.blob=!!q.blob;S.H=S.head;
 if(!q.blob){const p=b.P[n0];p.m.scale(V(v.plump,1,v.plump));S.body.r=[S.body.r[0]*v.plump,S.body.r[1],S.body.r[2]*v.plump];
  S.neck={y:.57,r:.37*v.plump,z:.02};S.back=[0,.46,-.36*v.plump];S.tailP=[.04,.28,-.37*v.plump]}
 else{const H=S.head;S.neck={y:Math.max(.26,H.c[1]-H.r[1]*.5),r:H.r[0]*.93,z:0};S.back=[0,H.c[1]*.9,-H.r[2]*.9];S.tailP=[.04,.3,-H.r[2]*.92]}
 return S}
function topOf(S){const H=S.H;return[H.c[0],H.c[1]+H.r[1],H.c[2]]}
// 把小建構器 h（以「頭半徑 .43、原點在頭頂」為單位）放到頭頂
function onTop(b,S,h,o){o=o||{};const H=S.H,k=(o.k||1)*H.r[0]/.43;const tp=topOf(S);
 b.sub(h,M([tp[0]+(o.dx||0),tp[1]+(o.dy==null?-.04:o.dy),tp[2]+(o.dz||0)],QE(o.rx==null?-.12:o.rx,o.ry||0,o.rz==null?.14:o.rz),k))}
// 在一組橢球（避開正臉）上隨機貼點
function scatter(b,E,n,R,fn,o){o=o||{};const y0=o.y0==null?-PI:o.y0,y1=o.y1==null?PI:o.y1,p0=o.p0==null?-.35:o.p0,p1=o.p1==null?.9:o.p1;let tries=0,k=0;
 while(k<n&&tries<n*10){tries++;const yaw=y0+R()*(y1-y0),pit=p0+R()*(p1-p0);const e=E[(R()*E.length)|0];
  const wy=Math.atan2(Math.sin(yaw),Math.cos(yaw));if(o.face&&e===o.face&&Math.abs(wy)<.95&&pit>-.6&&pit<.8)continue;
  const h=b.hit([e],yaw,pit);fn(h,k,yaw,pit);k++}}
// 平面臉（機器人螢幕）
function flatFace(b,cx,cy,z,s,o){o=o||{};const n=V(0,0,1),P=(x,y)=>V(cx+x*s,cy+y*s,z);const sp=o.sp||.16;
 for(const sd of[-1,1]){const ex=sd*sp;
  b.dAt(P(ex,.02),n,.088*s,.104*s,.05,o.ink||INK,{keep:true,g:G.s1});
  b.dAt(P(ex,-.022),n,.062*s,.044*s,.03,o.iris||'#3f5f9f',{keep:true,lift:.008});
  b.dAt(P(ex-.03,.052),n,.034*s,.038*s,.02,'#ffffff',{keep:true,lift:.016});
  b.dAt(P(ex+.034,-.03),n,.016*s,.016*s,.014,'#ffffff',{keep:true,lift:.018});
  b.dAt(P(sd*(sp+.12),-.1),n,.075*s,.042*s,.025,'#ff9db2',{keep:true,lift:.004})}
 b.dAt(P(0,-.12),n,.075*s,.05*s,.03,'#6e2424',{keep:true,lift:.004});b.dAt(P(0,-.142),n,.05*s,.024*s,.02,'#ff8193',{keep:true,lift:.012});b.dAt(P(0,-.092),n,.08*s,.014*s,.02,'#5a1c1c',{keep:true,lift:.006})}
// 鼻孔（龍/馬/恐龍）
function nostrils(b,S,c,dx){for(const sd of[-1,1]){const h=b.hit(S.surf,sd*(dx||.08),-.06);b.dAt(h.p,h.n,.016,.012,.02,c,{keep:true,lift:.01})}}
function whiskers(b,S,c){for(const sd of[-1,1])for(const k of[-1,1]){const h=b.hit(S.surf,sd*.6,-.13+k*.035);b.dAt(h.p,h.n,.085,.007,.01,c||'#8a5a3a',{keep:true,lift:.01,roll:sd*k*.12})}}
function puffTail(b,S,c,r){const t=S.tailP;b.e([t[0],t[1]+.02,t[2]-.02],[r||.12,r||.12,r||.12],c,{g:G.s1})}
// 尾巴三種：0 毛球、1 彎曲細尾、2 上翹葉形
function mamTail(b,S,c,v,tip){const t=S.tailP;
 if(v.tail===0){puffTail(b,S,tip||c,.12);return}
 if(v.tail===1){tail(b,[t,[t[0]+.16,t[1]+.04,t[2]-.18],[t[0]+.26,t[1]+.24,t[2]-.22],[t[0]+.2,t[1]+.38,t[2]-.12]],.06,c);if(tip)b.e([t[0]+.2,t[1]+.4,t[2]-.12],[.07,.07,.07],tip,{g:G.s1});return}
 b.seg(t,[t[0]+.12,t[1]+.36,t[2]-.22],.11,c,{g:G.leaf,flat:.6,up:[1,0,0]});if(tip)b.seg([t[0]+.08,t[1]+.24,t[2]-.15],[t[0]+.12,t[1]+.38,t[2]-.22],.07,tip,{g:G.leaf,flat:.65,up:[1,0,0],ow:.6})}
function eyeBall(b,c,r,o){o=o||{};const E={c:c,r:[r,r,r]};b.e(c,[r,r,r],o.c||'#ffffff',{g:G.s2});const h=b.hit([E],o.yaw||0,o.pit||.05);
 b.dAt(h.p,h.n,r*.62,r*.7,.05,INK,{keep:true,g:G.s1});b.dAt(h.p.clone().add(V(0,-r*.26,0)),h.n,r*.42,r*.28,.03,o.iris||'#6a4030',{keep:true,lift:.01});
 b.dAt(h.p.clone().add(V(-r*.2,r*.22,0)),h.n,r*.24,r*.26,.02,'#fff',{keep:true,lift:.022});b.dAt(h.p.clone().add(V(r*.22,-r*.22,0)),h.n,r*.11,r*.11,.02,'#fff',{keep:true,lift:.024});return E}

/* ================= 30 種原型 ================= */
const A={};
A.bunny=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.25,.17],faceC:mix(P.c2,'#ffffff',.5),noseC:'#ff8fa8'});const inner='#ffb6c8';const len=.5*v.ear+.06,w=.1+v.k2*.03;
 if(v.k<.3||F.macaron){// 一隻耳朵垂下來
  const y0=S.hy+.2;b.seg([-.16,y0,-.02],[-.3,y0+len,-.08],w,P.c,{g:G.leaf,flat:.55,up:[0,0,1]});b.seg([-.16,y0+.06,.015],[-.29,y0+len-.08,-.04],w*.5,inner,{g:G.leaf,flat:.4,up:[0,0,1],ow:0});
  const m=[.22,y0+len*.5,-.06];b.seg([.16,y0,-.02],m,w*.95,P.c,{sph:true,flat:.55,up:[0,0,1]});b.seg(m,[.5,y0+len*.2,0],w,P.c,{g:G.leaf,flat:.55,up:[0,.3,1]});b.seg([m[0]+.02,m[1]-.02,m[2]+.03],[.46,y0+len*.22,.03],w*.45,inner,{g:G.leaf,flat:.4,up:[0,.3,1],ow:0})}
 else earsLong(b,S,P.c,inner,{len,spread:.22+v.k2*.14,w});
 if(F.gemini){// 雙子：兩顆小髮髻
  for(const sd of[-1,1])b.e([sd*.3,S.top-.08,.0],[.1,.1,.1],shade(P.c,-.08),{g:G.s1})}
 puffTail(b,S,P.c2,.12);
 if(F.macaron){// 馬卡龍：頭上一顆小馬卡龍
  const h=new B();h.e([0,.04,0],[.16,.05,.16],'#ff9cc8',{g:G.s2});h.e([0,.1,0],[.15,.03,.15],'#fff3e0',{g:G.s1,ow:.4});h.e([0,.15,0],[.16,.05,.16],'#ffb8dc',{g:G.s2});onTop(b,S,h,{dx:.05,rz:.3,dz:.04})}
 return S};
A.slime=(b,P,v,F)=>{
 if(F.snowman){const c='#ffffff';b.e([0,.3,0],[.42,.32,.4],c,{g:G.s3});const H={c:[0,.78,.02],r:[.36*v.head,.32,.33]};b.e(H.c,H.r,c,{g:G.s3});
  face(b,[H],{eyeP:.08+v.dEyeP,eyeY:.34+v.dEyeY,eyeS:v.eyeS,iris:v.iris,chP:-.08,mP:-.2,nose:false});
  {const h=b.hit([H],0,-.05);b.seg([h.p.x,h.p.y,h.p.z-.03],[h.p.x,h.p.y-.02,h.p.z+.16],.05,'#ff8a2a',{g:G.horn,ow:.7})}
  for(let i=0;i<3;i++){const h=b.hit([{c:[0,.3,0],r:[.42,.32,.4]}],0,.55-i*.35);b.dAt(h.p,h.n,.045,.045,.04,'#4a3a3a',{g:G.s1,lift:.01})}
  for(const sd of[-1,1]){b.seg([sd*.34,.46,0],[sd*.62,.62,.04],.025,'#8a5a30',{g:G.cyl,ow:.6});b.seg([sd*.52,.57,.03],[sd*.6,.72,.02],.018,'#8a5a30',{g:G.cyl,ow:.5})}
  const S={H,head:H,surf:[H],top:H.c[1]+H.r[1],hy:H.c[1],blob:true,n0:0,neck:{y:.56,r:.33,z:.02},back:[0,.5,-.38],tailP:[0,.3,-.4]};return S}
 const R=[.58*v.head,.46,.54*v.head],H={c:[0,.46,0],r:R};const c0=col(P.c),c1=col(shade(P.c,.12,-.05)),cb=col(shade(P.c,-.1,.05));
 b.e(H.c,R,(p)=>p.y<.25?lerpC(cb,c0,p.y/.25):lerpC(c0,c1,(p.y-.25)/.6),{g:G.s3,glow:F.soda?.12:0});
 if(!F.chest&&!F.candle)b.seg([0,.8,-.02],[.03*(v.k<.5?-1:1),1.05+v.k2*.06,-.08],.17,shade(P.c,.12,-.05),{g:G.horn,ow:1});
 face(b,[H],{eyeP:.08+v.dEyeP,eyeY:.33+v.dEyeY,eyeS:1.08*v.eyeS,iris:v.iris,chP:-.06,chY:.6,mP:-.16,mW:1.6,nose:false});
 // 果凍高光
 {const h=b.hit([H],-.6,.75);b.dAt(h.p,h.n,.1,.06,.03,'#ffffff',{keep:true,lift:.006,glow:.6,roll:.6});const h2=b.hit([H],-.35,.95);b.dAt(h2.p,h2.n,.035,.035,.02,'#ffffff',{keep:true,lift:.006,glow:.6})}
 // 底下小腳丫
 for(const sd of[-1,1])b.e([sd*.25,.05,.3],[.11,.06,.12],shade(P.c,-.06),{g:G.s1});
 if(F.chest){// 寶箱：金色箍＋鎖頭
  b.add(TOR(1,.035,5,30),M([0,.46,0],QE(PI/2,0,0),[R[0]+.01,R[2]+.01,1]),'#ffd84a',{ow:.6,glow:.15});
  b.add(TOR(1,.03,5,30),M([0,.46,0],QE(0,PI/2,0),[R[2]*.99,R[1]+.01,1]),'#ffd84a',{ow:.6,glow:.15});
  const h=b.hit([H],0,-.62);b.dAt(h.p,h.n,.09,.11,.06,'#ffd84a',{g:G.s1,lift:.02,glow:.2});b.dAt(h.p,h.n,.025,.04,.02,'#6a3a12',{keep:true,lift:.05})}
 if(F.candle){// 燭火：上緣蠟滴
  for(let i=0;i<7;i++){const a=i/7*TAU+.3;const h=b.hit([H],a,.72);b.seg([h.p.x,h.p.y+.02,h.p.z],[h.p.x*1.04,h.p.y-.12-(i%3)*.05,h.p.z*1.04],.06,'#fff6e0',{sph:true,ow:.5})}}
 if(F.soda){for(let i=0;i<6;i++){const h=b.hit([H],PI*.5+i*.5,(i%3)*.3-.1);b.dAt(h.p,h.n,.03,.03,.03,'#ffffff',{g:G.s1,lift:.01,glow:.5})}}
 return{H,head:H,surf:[H],top:H.c[1]+R[1],hy:H.c[1],blob:true,n0:0,neck:{y:.3,r:R[0]*.95,z:0},back:[0,.5,-R[2]*.9],tailP:[0,.3,-R[2]]}};
A.dragon=(b,P,v,F)=>{const wc=F.cloudy?'#ffffff':F.fire?'#ffcf5a':F.gold2?'#ff5a3a':accent(P.c,P.c2);
 wingsLeaf(b,wc,{y:.58,tx:.64+v.k*.12,h:.26+v.k2*.08,w:.15});
 const S=base(b,P,v,{muzzle:[0,.28,.18],faceC:P.c2,nose:false});nostrils(b,S,shade(P.c,-.3));
 if(P.acc!=='horns')horns(b,S,mix(P.c2,'#fff3c4',.5),{h:.14+v.k*.08,w:.06,tx:.22+v.k2*.06});
 // 背鰭
 for(let i=0;i<3;i++)b.seg([0,.95-i*.22,-.32+i*.02],[0,1.03-i*.22,-.46+i*.02],.06,wc,{g:G.leaf,flat:.35,ow:.6,up:[1,0,0]});
 const t=S.tailP,t1=[t[0]+.25,.14,t[2]-.15],t2=[t[0]+.48,.24,t[2]-.22];tail(b,[t,t1,t2],.12,P.c);
 if(v.tail===2||P.acc==='flame'){}else b.seg(t2,[t2[0]+.16,t2[1]+.12,t2[2]-.04],.1,wc,{g:G.leaf,flat:.4,up:[0,0,1]});
 if(F.gold2){// 小金龍：兩條長龍鬚＋紅色頭鬃（中國龍特徵）
  for(const sd of[-1,1]){const m0=[sd*.1,.3,.38],m1=[sd*.34,.34,.34],m2=[sd*.48,.2,.26];b.seg(m0,m1,.022,'#ff7a3a',{g:G.cyl,ow:.5});b.seg(m1,m2,.02,'#ff7a3a',{g:G.cyl,ow:.5});b.e(m2,[.03,.03,.03],'#ffd04a',{g:G.s1,ow:.5})}
  for(let i=0;i<3;i++)b.seg([0,S.top-.02-i*.1,-.12-i*.1],[0,S.top+.08-i*.12,-.24-i*.1],.07,i%2?'#ff7a3a':'#ff5a3a',{g:G.leaf,flat:.4,ow:.6,up:[1,0,0]})}
 S.tailTip=t2;return S};
A.panda=(b,P,v,F)=>{const dark=lum(P.c2)<.4?P.c2:'#3a3644',white=lum(P.c)>.7?P.c:'#ffffff';
 const S=base(b,{c:white,c2:'#ffffff'},v,{muzzle:[0,.25,.16],faceC:'#ffffff',noseC:'#ff8fa8',footC:dark,armC:dark,eyeS:1.06});
 // 眼睛下垂的可愛黑眼圈（先貼，眼睛在上面）
 const ey=(.33+v.dEyeY)*1.22,ep=v.dEyeP;for(const sd of[-1,1]){const h=b.hit([S.head],sd*(ey+.03),ep-.03);b.dAt(h.p,h.n,.13,.15,.035,dark,{keep:true,roll:sd*.55,lift:-.004})}
 earsRound(b,S,dark,shade(dark,.12),{x:.31,y:.27,r:.13*v.ear+.02});
 // 肩上一圈黑色（像小背心）
 b.add(TOR(.36,.1,6,20),M([0,.62,0],QE(PI/2+.08,0,0),[v.plump,1,.95]),dark,{ow:.8});
 puffTail(b,S,white,.1);return S};
A.snake=(b,P,v,F)=>{const c=P.c,c2=P.c2,pat=shade(c,-.14,.05);const under=(p,n)=>n.y<-.35?col(c2):col(c);
 // 一圈盤起來的身體＋往前抬起的脖子＋大圓頭（不疊成一坨）
 b.add(TOR(.32,.16,9,24),M([0,.16,-.06],QE(PI/2,0,0),[1,1,1.1]),under,{});
 b.seg([.36,.12,-.2],[.62,.2,-.42],.11,c,{g:G.horn});
 const nk=[[0,.22,.22],[0,.44,.3],[0,.66,.2]],c0=col(c),c1=col(mix(c2,c,.25));tail(b,nk,.165,(p,n)=>lerpC(c0,c1,sstep(.35,.85,n.z)));
 const H={c:[0,.86,.16],r:[.38*v.head,.3,.33]};b.e(H.c,H.r,c,{g:G.s3});
 for(let i=0;i<8;i++){const th=PI*.35+i/8*PI*1.3,R0=.32,tb=.16,ph=PI/2-.25;const p=V(Math.sin(th)*(R0+tb*Math.cos(ph)),.16+tb*Math.sin(ph),-.06+Math.cos(th)*(R0+tb*Math.cos(ph))*1.1);
  const n=V(Math.sin(th)*Math.cos(ph),Math.sin(ph),Math.cos(th)*Math.cos(ph));b.dAt(p,n,.055,.055,.03,pat,{roll:PI/4,lift:.004})}
 face(b,[H],{eyeP:.06+v.dEyeP,eyeY:.36+v.dEyeY,eyeS:v.eyeS,iris:v.iris,chP:-.1,mP:-.2,mW:1.5,nose:false});
 for(let i=0;i<3;i++){const h=b.hit([H],PI+(i-1)*.4,.75);b.dAt(h.p,h.n,.06,.06,.03,pat,{roll:PI/4,lift:.004})}
 return{H,head:H,surf:[H],top:H.c[1]+H.r[1],hy:H.c[1],blob:true,n0:0,neck:{y:.66,r:.2,z:.18},back:[0,.5,-.3],tailP:[.4,.14,-.25]}};
A.mouse=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.25,.16],faceC:mix(P.c2,'#ffffff',.3),noseC:F.squirrel?'#4a2a20':'#ff8fa8'});const inner='#ffb6c8';
 if(F.squirrel){earsTri(b,S,P.c,inner,{x:.2,y:.16,tx:.3,h:.45*v.ear+.05,w:.12,fringe:P.c2});
  const t=S.tailP;b.seg([t[0],t[1]-.12,t[2]+.02],[t[0]+.14,1.0,t[2]-.3],.27,P.c,{g:G.spin,flat:.7,up:[1,0,0]});b.seg([t[0]+.1,.82,t[2]-.28],[t[0]+.04,1.14,t[2]-.08],.17,P.c,{g:G.spin,flat:.75,up:[1,0,0]});
  b.seg([t[0]+.06,.2,t[2]-.02],[t[0]+.15,.86,t[2]-.36],.12,P.c2,{g:G.spin,flat:.4,up:[1,0,0],ow:0})}
 else if(F.hedgehog){earsRound(b,S,P.c,inner,{x:.33,y:.18,r:.09,z:.1})}
 else{earsRound(b,S,P.c,inner,{x:.31+v.k*.04,y:.27,r:(.16+v.k2*.04)*v.ear});const t=S.tailP;tail(b,[t,[t[0]+.18,.14,t[2]-.15],[t[0]+.34,.24,t[2]-.2],[t[0]+.36,.42,t[2]-.12]],.04,shade(P.c,.08))}
 // 小門牙
 {const h=b.hit(S.surf,0,-.2+v.dEyeP);b.dAt(h.p,h.n,.035,.03,.03,'#ffffff',{keep:true,lift:.02,g:G.s1})}
 whiskers(b,S,shade(P.c,-.3));return S};
A.fox=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.3,.19],faceC:P.c2,noseC:'#3a2420',hr:[.45*v.head,.34*v.head,.38*v.head]});
 earsTri(b,S,P.c,F.aurora?'#b8f0ff':'#ffb4b0',{x:.22,y:.08,tx:.4+v.k*.06,h:(.58+v.k2*.1)*v.ear,w:.2,fringe:P.c2,g:G.leaf});
 const tc=F.aurora?(p=>{const t=clamp((p.y-.1)/.9);return t<.5?lerpC(col('#9ff0e0'),col('#b6a8ff'),t*2):lerpC(col('#b6a8ff'),col('#ffc6ec'),t*2-1)}):P.c;
 const bend=v.tail===1?.2:0;b.seg([.25,.1,-.2],[.9,.78+bend*.3,-.2-bend],.26,tc,{g:G.spin,flat:.75,up:[0,0,1]});b.seg([.7,.56+bend*.2,-.2-bend*.8],[.94,.84+bend*.3,-.2-bend],.15,F.aurora?'#ffffff':P.c2,{g:G.spin,flat:.8,up:[0,0,1]});
 return S};
A.bird=(b,P,v,F)=>{const beakC=F.crow||F.hawk||F.storm?'#ffcf3a':hsl(P.c).h>.04&&hsl(P.c).h<.14?'#ffd23f':'#ffa43a';
 const S=base(b,P,v,{blob:true,br:[.5,.47,.46],eyeP:.2,eyeY:.3,chP:.02,mP:.07,mouth:'beak',beakC,arms:false,footC:'#ffa43a',muzzle:F.hawk||F.storm?[.62,.34,.24]:null,faceC:'#ffffff'});
 const wc=F.ptero?shade(P.c,.08):shade(P.c,-.06);
 if(F.ptero){for(const sd of[-1,1]){b.seg([sd*.36,.62,-.1],[sd*.84,.8,-.22],.25,wc,{g:G.horn,flat:.12,up:[0,0,1],ow:.8});b.seg([sd*.4,.6,-.07],[sd*.76,.7,-.16],.13,'#ffe2c8',{g:G.horn,flat:.1,up:[0,0,1],ow:0})}}
 else for(const sd of[-1,1])b.seg([sd*.43,.56,-.04],[sd*(.6+v.k*.08),.3,.06],.15,wc,{g:G.leaf,flat:.35,up:[1,0,0]});
 // 尾羽
 if(F.phoenix){[[-.24,'#ff5a4a'],[0,'#ffcf3a'],[.24,'#ff8a2a']].forEach(([x,c],i)=>{b.seg([x*.4,.3,-.4],[x*1.5,.62,-.92-(i===1?.1:0)],.09,c,{g:G.leaf,flat:.5,glow:.3})})}
 else if(F.parrot){['#ff5a4a','#4aa8ff','#3fc45a'].forEach((c,i)=>b.seg([0,.32,-.4],[(i-1)*.16,.5+i*.04,-.78],.09,c,{g:G.leaf,flat:.45,ow:.7,up:[0,0,1]}))}
 else if(!F.ptero)b.seg([0,.32,-.42],[0,.48,-.66],.1,shade(P.c,-.1),{g:G.leaf,flat:.4,ow:.7,up:[0,0,1]});
 // 頭頂呆毛（沒有冠羽配件才加）
 if(P.acc!=='crest'&&P.acc!=='hat'&&P.acc!=='halo'){const tc=shade(P.c,-.1);if(v.tail===0){b.seg([0,S.top-.03,0],[-.06,S.top+.15,-.02],.05,tc,{g:G.leaf,flat:.4,ow:.7});b.seg([0,S.top-.03,0],[.08,S.top+.12,-.03],.04,tc,{g:G.leaf,flat:.4,ow:.7})}
  else if(v.tail===1){b.seg([0,S.top-.03,-.02],[.04,S.top+.12,-.04],.016,tc,{g:G.cyl,ow:.6});b.e([.05,S.top+.14,-.04],[.05,.05,.05],tc,{g:G.s1})}
  else b.seg([0,S.top-.04,-.02],[0,S.top+.16,-.12],.08,tc,{g:G.leaf,flat:.45,ow:.7,up:[1,0,0]})}
 return S};
A.deer=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.28,.18],faceC:P.c2,noseC:F.reindeer?'#ff4a4a':'#3a2420'});const inner='#ffc4c4';
 for(const sd of[-1,1]){b.seg([sd*.3,S.hy+.12,-.02],[sd*(.6+.06*v.ear),S.hy+.24,-.07],.1*v.ear+.01,P.c,{g:G.leaf,flat:.45,up:[0,.2,1]});b.seg([sd*.33,S.hy+.13,.005],[sd*(.56+.05*v.ear),S.hy+.23,-.04],.05*v.ear,inner,{g:G.leaf,flat:.3,up:[0,.2,1],ow:0})}
 const ac=F.reindeer?'#c8945a':F.giraffe?shade(P.c,-.25):'#fff0d0';
 if(F.giraffe){for(const sd of[-1,1]){b.seg([sd*.12,S.top-.08,-.03],[sd*.15,S.top+.14,-.05],.035,P.c,{g:G.cyl,ow:.6});b.e([sd*.15,S.top+.16,-.05],[.06,.06,.06],ac,{g:G.s1})}
  for(let i=0;i<4;i++){const h=b.hit([S.head],PI,1.1-i*.35);b.seg([h.p.x,h.p.y,h.p.z],[h.p.x,h.p.y+.03,h.p.z-.1],.05,shade(P.c,-.2),{g:G.leaf,flat:.4,ow:.5,up:[1,0,0]})}}
 else if(F.reindeer){for(const sd of[-1,1]){const a=[sd*.14,S.top-.06,-.04],m=[sd*.26,S.top+.2,-.08],t=[sd*.22,S.top+.38,-.06];b.seg(a,m,.04,ac,{g:G.cyl,ow:.7});b.seg(m,t,.035,ac,{g:G.cyl,ow:.7});b.e(t,[.045,.045,.045],ac,{g:G.s1});
  b.seg([sd*.22,S.top+.12,-.07],[sd*.4,S.top+.24,-.06],.03,ac,{g:G.cyl,ow:.6});b.e([sd*.4,S.top+.24,-.06],[.04,.04,.04],ac,{g:G.s1});b.seg(m,[sd*.12,S.top+.32,-.04],.028,ac,{g:G.cyl,ow:.6});b.e([sd*.12,S.top+.32,-.04],[.035,.035,.035],ac,{g:G.s1})}}
 else{for(const sd of[-1,1]){const a=[sd*.13,S.top-.06,-.04],t=[sd*.2,S.top+.12,-.06];b.seg(a,t,.04,ac,{g:G.cyl,ow:.7});b.e(t,[.05,.05,.05],ac,{g:G.s1});b.seg([sd*.17,S.top+.04,-.05],[sd*.28,S.top+.1,-.05],.025,ac,{g:G.cyl,ow:.6});b.e([sd*.28,S.top+.1,-.05],[.035,.035,.035],ac,{g:G.s1})}}
 if(P.acc!=='spots'&&!F.reindeer){const R=rng(v.id*13+5);scatter(b,[S.body,S.head],7,R,h=>b.dAt(h.p,h.n,.04,.04,.03,'#fffaf0',{lift:.004}),{y0:PI*.55,y1:PI*1.45,p0:.0,p1:.8})}
 puffTail(b,S,P.c2,.09);return S};
A.owl=(b,P,v,F)=>{const disc=mix(P.c2,'#ffffff',.3);const S=base(b,P,v,{blob:true,br:[.52,.5,.48],eyeP:.18,eyeY:.32,eyeS:1.15,chP:-.04,mP:.02,mouth:'beak',beakC:'#ffb13b',arms:false,footC:'#ffa43a'});
 const ey=(.32+v.dEyeY)*1.22,ep=.18+v.dEyeP;for(const sd of[-1,1]){const h=b.hit([S.head],sd*ey,ep);b.dAt(h.p,h.n,.17,.17,.03,disc,{keep:true,lift:-.006})}
 earsTri(b,S,P.c,shade(P.c,-.12),{x:.26,y:.28,tx:.36+v.k*.06,h:.62*v.ear+.02,w:.1,g:G.leaf});
 for(const sd of[-1,1])b.seg([sd*.46,.62,-.04],[sd*.6,.3,.04],.16,shade(P.c,-.08),{g:G.leaf,flat:.35,up:[1,0,0]});
 const ch=shade(P.c2,-.15);for(let i=0;i<5;i++){const h=b.hit([S.head],(i-2)*.24,-.42-(i%2)*.12);b.dAt(h.p,h.n,.04,.022,.02,ch,{lift:.004})}
 b.seg([0,.3,-.42],[0,.4,-.62],.12,shade(P.c,-.08),{g:G.leaf,flat:.4,ow:.7,up:[0,0,1]});
 if(lum(P.c)>.9){const R=rng(v.id);scatter(b,[S.head],6,R,h=>b.dAt(h.p,h.n,.025,.02,.02,'#b8c0d8',{lift:.004}),{y0:PI*.5,y1:PI*1.5})}
 return S};
A.monkey=(b,P,v,F)=>{const fc=P.c2;const S=base(b,P,v,{muzzle:[0,.3,.2],faceC:fc,noseC:'#5a3a2a',eyeS:1.02});
 const ey=(.33+v.dEyeY)*1.22;for(const sd of[-1,1]){const h=b.hit([S.head],sd*ey*.85,.06+v.dEyeP);b.dAt(h.p,h.n,.16,.15,.035,fc,{lift:-.004})}
 earsRound(b,S,P.c,fc,{x:.45,y:.0,r:.14*v.ear+.02,z:0});
 const t=S.tailP;tail(b,[t,[t[0]+.2,t[1]-.06,t[2]-.2],[t[0]+.38,t[1]+.12,t[2]-.3],[t[0]+.36,t[1]+.36,t[2]-.22],[t[0]+.2,t[1]+.4,t[2]-.12]],.05,P.c);
 {const h=b.hit([S.head],0,.95);b.seg([h.p.x,h.p.y-.04,h.p.z],[h.p.x+.06,h.p.y+.1,h.p.z-.02],.05,shade(P.c,-.06),{g:G.leaf,flat:.4,ow:.7})}
 if(F.banana){const h=new B();const bc='#ffe04a';h.seg([-.18,.05,0],[0,.14,0],.07,bc,{g:G.spin,flat:.8});h.seg([0,.14,0],[.2,.04,0],.07,bc,{g:G.spin,flat:.8});h.e([-.2,.05,0],[.025,.025,.025],'#6a4a20',{g:G.s0,ow:.4});onTop(b,S,h,{dx:.04,rz:.25,dz:.04})}
 return S};
A.frog=(b,P,v,F)=>{const c=P.c;const S=base(b,P,v,{blob:true,br:[.57,.42,.49],eyeP:.5,eyeY:.3,chP:.05,chY:.66,mP:.04,mW:2.3,nose:false,noEyes:true});
 const ex=.25+v.k*.05,er=.16*v.eyeS;for(const sd of[-1,1]){b.e([sd*ex,.8,.12],[er+.01,er,er],c,{g:G.s2});const E={c:[sd*ex,.8,.12],r:[er+.01,er,er]};const h=b.hit([E],0,.12);
  b.dAt(h.p,h.n,.1*v.eyeS,.11*v.eyeS,.05,INK,{keep:true});b.dAt(h.p.clone().add(V(0,-.035,0)),h.n,.065,.04,.03,v.iris,{keep:true,lift:.008});b.dAt(h.p.clone().add(V(-.03,.035,0)),h.n,.035,.04,.02,'#fff',{keep:true,lift:.02});b.dAt(h.p.clone().add(V(.028,-.04,0)),h.n,.017,.017,.02,'#fff',{keep:true,lift:.022})}
 const sp=shade(c,-.12);const R=rng(v.id*3+1);scatter(b,[S.head],5,R,h=>b.dAt(h.p,h.n,.06,.05,.03,sp,{}),{y0:PI*.6,y1:PI*1.4,p0:.1,p1:.7});
 if(F.drum){b.e([0,.3,.42],[.2,.14,.08],mix(P.c2,'#ffd0dc',.5),{g:G.s1,ow:.6})}
 for(const sd of[-1,1])b.e([sd*.36,.06,.28],[.13,.05,.12],shade(c,-.04),{g:G.s1});
 return S};
A.turtle=(b,P,v,F)=>{const shell=P.c,skin=F.meteor?'#b8b8c8':mix(P.c,'#f6ffd0',.45),rim=shade(P.c,-.12);
 const SH={c:[0,.36,-.1],r:[.5*v.plump,.38,.52]};
 for(const sx of[-1,1])for(const sz of[-1,1])b.e([sx*.36,.1,-.1+sz*.26],[.13,.1,.14],skin,{g:G.s1});
 b.seg([0,.22,-.55],[0,.2,-.74],.08,skin,{g:G.horn});
 const H={c:[0,.55,.34],r:[.3*v.head,.28,.27]};b.seg([0,.38,.1],[0,.5,.3],.16,skin,{sph:true});b.e(H.c,H.r,skin,{g:G.s3});
 b.e([0,.24,-.08],[.52*v.plump,.12,.54],P.c2,{g:G.s2});
 b.e(SH.c,SH.r,(p)=>lerpC(col(shell),col(shade(shell,.1)),clamp(p.y-.3)),{g:G.s3});
 b.add(TOR(1,.05,5,28),M([0,.27,-.1],QE(PI/2,0,0),[SH.r[0]+.01,SH.r[2]+.01,1]),rim,{ow:.7});
 const sc=F.meteor?'#6a6a7a':shade(shell,.14);[[0,1.4],[0,.8],[PI*.5,.75],[-PI*.5,.75],[PI,.8],[PI*.25,.35],[-PI*.25,.35],[PI*.75,.35],[-PI*.75,.35]].forEach(([y,p],i)=>{const h=b.hit([SH],y,p);b.dAt(h.p,h.n,i?.13:.15,i?.13:.15,.03,sc,{g:G.s1,lift:.004,roll:.5})});
 if(F.meteor){const R=rng(v.id);scatter(b,[SH],5,R,h=>b.dAt(h.p,h.n,.05,.05,.03,'#ffb84a',{lift:.006,glow:.6}),{y0:0,y1:TAU,p0:.3,p1:1.2})}
 face(b,[H],{eyeP:.12+v.dEyeP,eyeY:.36+v.dEyeY,eyeS:v.eyeS,iris:v.iris,chP:-.08,mP:-.18,nose:false});
 return{H,head:H,surf:[H],top:H.c[1]+H.r[1],hy:H.c[1],blob:true,n0:0,neck:{y:.42,r:.2,z:.24},back:[0,.6,-.4],tailP:[0,.25,-.6],shell:SH}};
A.dino=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.3,.2],faceC:P.c2,hr:[.42*v.head,.36*v.head,.4*v.head],nose:false,footC:shade(P.c,-.04)});nostrils(b,S,shade(P.c,-.3),.07);
 const pc=accent(P.c,F.lizard?'#ffcf5a':shade(P.c,-.14,.05));
 if(!F.lizard&&P.acc!=='horns')for(let i=0;i<4;i++){const h=b.hit(i<2?[S.head]:[S.body],PI,i<2?1.1-i*.5:.8-(i-2)*.5);b.seg([h.p.x,h.p.y-.02,h.p.z+.03],[h.p.x,h.p.y+.16,h.p.z-.06],.1-i*.01,pc,{g:G.leaf,flat:.4,ow:.7,up:[1,0,0]})}
 if(F.lizard){const R=rng(v.id);scatter(b,[S.head,S.body],12,R,h=>b.dAt(h.p,h.n,.045,.045,.03,pc,{lift:.004}),{face:S.head});for(let i=0;i<3;i++){const h=b.hit([S.head],0,1.05-i*.4+(i?0:0));const hh=b.hit([S.head],PI,.9-i*.45);b.seg([hh.p.x,hh.p.y,hh.p.z+.02],[hh.p.x,hh.p.y+.12,hh.p.z-.06],.06,pc,{g:G.leaf,flat:.4,ow:.6,up:[1,0,0]})}}
 const t=S.tailP;if(F.lizard)tail(b,[t,[t[0]+.25,.12,t[2]-.15],[t[0]+.5,.12,t[2]-.2],[t[0]+.64,.24,t[2]-.12]],.11,P.c);
 else b.seg([t[0]+.12,.22,t[2]+.1],[t[0]+.78,.08,t[2]-.08],.22,P.c,{g:G.horn,up:[0,1,0]});
 return S};
A.dog=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.27,.18],faceC:P.c2,noseC:'#3a2a30'});const ec=F.pudding?P.c2:shade(P.c,-.08);
 if(F.wolf||F.cactus||(v.k>.72&&!F.pudding))earsTri(b,S,P.c,F.wolf?'#bcd0ff':'#ffc0c0',{x:.24,y:.14,tx:.38,h:.54*v.ear+.04,w:.16});
 else for(const sd of[-1,1]){b.seg([sd*.28,S.hy+.24,-.02],[sd*(.46+v.k2*.06),S.hy-.12*v.ear,.06],.14,ec,{g:G.leaf,flat:.45,up:[sd*.2,0,1]})}
 if(v.k3<.4&&!F.pudding&&!F.space){const ey=(.33+v.dEyeY)*1.22;const h=b.hit([S.head],ey,v.dEyeP+.02);b.dAt(h.p,h.n,.13,.14,.035,shade(P.c,-.12),{lift:-.004})}
 if(F.pudding){// 焦糖淋醬帽
  const H=S.head;b.e([H.c[0],H.c[1]+.14,H.c[2]-.02],[H.r[0]*.92,H.r[1]*.6,H.r[2]*.92],P.c2,{g:G.s2});
  for(let i=0;i<7;i++){const a=(i/7)*TAU+.2;const h=b.hit([H],a,.42);b.seg([h.p.x,h.p.y+.04,h.p.z],[h.p.x*1.03,h.p.y-.08-(i%2)*.06,h.p.z*1.03],.07,P.c2,{sph:true,ow:.6})}
  b.e([.05,S.top+.12,0],[.08,.08,.08],'#ff3a5a',{g:G.s1});}
 const t=S.tailP;b.seg(t,[t[0]+.1,t[1]+.32,t[2]-.2],.09,P.c,{g:G.leaf,flat:.6,up:[1,0,0]});
 if(F.wolf){b.seg([t[0],t[1]-.05,t[2]],[t[0]+.25,t[1]+.4,t[2]-.3],.17,P.c,{g:G.spin,flat:.7,up:[1,0,0]});b.seg([t[0]+.16,t[1]+.28,t[2]-.22],[t[0]+.26,t[1]+.42,t[2]-.32],.09,P.c2,{g:G.spin,flat:.75,up:[1,0,0]})}
 return S};
A.horse=(b,P,v,F)=>{const mc=F.zebra?P.c2:F.pegasus?null:shade(P.c,-.15,.05);
 const S=base(b,P,v,{muzzle:[0,.33,.22],faceC:F.zebra?'#e4e0ec':mix(P.c2,P.c,.3),bellyC:F.zebra?'#ffffff':undefined,nose:false,footC:F.zebra?'#3a3644':shade(P.c,-.2),hr:[.42*v.head,.35*v.head,.39*v.head]});
 nostrils(b,S,F.zebra?'#1a1820':shade(P.c,-.35),.09);
 earsTri(b,S,P.c,'#ffc8d0',{x:.22,y:.2,tx:.3,h:.48*v.ear,w:.11});
 if(F.camel){b.e([0,.72,-.2],[.2,.2,.2],P.c,{g:G.s2});b.e([0,.64,-.4],[.17,.16,.17],P.c,{g:G.s2});
  {const h=b.hit([S.head],0,.9);b.e([h.p.x,h.p.y,h.p.z-.03],[.12,.08,.1],shade(P.c,-.1),{g:G.s1})}
  puffTail(b,S,shade(P.c,-.12),.07)}
 else{const MC=F.pegasus?['#ffb3e0','#c9a8ff','#a8e0ff']:[mc,shade(mc,.06),mc];
  for(let i=0;i<5;i++){const h=b.hit([S.head],PI,1.2-i*.36);b.e([h.p.x+(i%2?.04:-.04),h.p.y,h.p.z+.03],[.13-i*.008,.12,.12],MC[i%3],{g:G.s1,ow:.8})}
  b.e([.08,S.top-.03,.12],[.11,.09,.09],MC[0],{g:G.s1,ow:.8});
  const t=S.tailP;[[0,.0,0,.12],[.08,.14,-.12,.11],[.1,.0,-.22,.1]].forEach(([x,y,z,r],i)=>b.e([t[0]+x,t[1]+y,t[2]+z],[r,r*1.1,r],MC[i%3],{g:G.s1,ow:.8}))}
 if(F.zebra){// 斑馬紋：身體兩側三條、頭頂三條（細細的，可愛不雜）
  for(const sd of[-1,1])for(let k=0;k<3;k++){const h=b.hit([S.body],sd*(PI*.52+k*.3),.12);b.dAt(h.p,h.n,.032,.2,.03,P.c2,{lift:.004,roll:sd*.25})}
  for(let k=0;k<3;k++){const h=b.hit([S.head],PI+(k-1)*.45,.75);b.dAt(h.p,h.n,.028,.11,.03,P.c2,{lift:.004,roll:(k-1)*.5})}
  for(const sd of[-1,1]){const h=b.hit([S.head],sd*1.45,.25);b.dAt(h.p,h.n,.025,.1,.03,P.c2,{lift:.004,roll:sd*.6})}}
 return S};
A.lion=(b,P,v,F)=>{const m1=F.stone?shade(P.c,-.12,-.05):shade(P.c,-.08,.15,-.025),m2=F.stone?shade(P.c,-.2,-.05):shade(P.c,-.18,.2,-.04);
 const S=base(b,P,v,{muzzle:[0,.26,.17],faceC:P.c2,noseC:'#7a3a2a'});const H=S.head;
 // 花瓣形鬃毛（兩色交錯一圈，像花朵，不像寫實獅子）
 const n=12;for(let i=0;i<n;i++){const a=i/n*TAU;const rr=H.r[0]+.07;b.e([Math.sin(a)*rr,H.c[1]+Math.cos(a)*(H.r[1]+.07),H.c[2]-.16],[.14,.14,.11],i%2?m1:m2,{g:G.s1,ow:.8})}
 if(F.stone){for(let i=0;i<n;i++){const a=(i+.5)/n*TAU;const rr=H.r[0]-.02;b.e([Math.sin(a)*rr,H.c[1]+Math.cos(a)*(H.r[1]-.02),H.c[2]-.24],[.06,.06,.05],m2,{g:G.s0,ow:.6})}
  b.e([0,.6,.36],[.08,.08,.06],'#ff4a5a',{g:G.s1,ow:.7});b.add(TOR(.32,.03,5,20),M([0,.6,.02],QE(PI/2+.15,0,0),1),'#ff4a5a',{ow:.6})}
 earsRound(b,S,P.c,P.c2,{x:.27,y:.3,r:.1*v.ear+.01,z:.04});
 const t=S.tailP;tail(b,[t,[t[0]+.18,.16,t[2]-.15],[t[0]+.3,.32,t[2]-.2]],.045,P.c);b.e([t[0]+.32,.38,t[2]-.2],[.09,.1,.09],m2,{g:G.s1});
 return S};
A.crab=(b,P,v,F)=>{const c=P.c;const BD={c:[0,.36,0],r:[.56*v.plump,.33,.44]};
 for(const sd of[-1,1])for(let k=0;k<3;k++){const z=-.15+k*.15;b.seg([sd*.4,.25,z],[sd*.62,.12,z-.05],.05,c,{sph:true});b.seg([sd*.62,.12,z-.05],[sd*.68,.02,z-.03],.04,c,{g:G.horn})}
 b.e(BD.c,BD.r,(p,n)=>n.y<-.2?col(P.c2):col(c),{g:G.s3});
 for(const sd of[-1,1]){b.seg([sd*.16,.6,.18],[sd*.2,.82,.2],.035,c,{g:G.cyl,ow:.6});eyeBall(b,[sd*.2,.88,.2],.11*v.eyeS,{iris:v.iris,yaw:sd*.12})}
 // 大鉗子
 for(const sd of[-1,1]){const s=.9+v.k*.25;b.seg([sd*.42,.38,.18],[sd*.6,.46,.3],.07,c,{sph:true});const cc=[sd*.66,.58,.36];
  b.e(cc,[.15*s,.13*s,.1*s],c,{g:G.s2,rot:[0,0,sd*-.4]});b.seg([cc[0]+sd*.02,cc[1]+.06,cc[2]],[cc[0]-sd*.1,cc[1]+.22*s,cc[2]+.02],.06*s,c,{g:G.horn,ow:.8});b.seg([cc[0]+sd*.08,cc[1]+.06,cc[2]],[cc[0]+sd*.12,cc[1]+.24*s,cc[2]+.02],.065*s,c,{g:G.horn,ow:.8})}
 face(b,[BD],{noEyes:true,eyeP:.3,chP:.18,chY:.55,mP:.08,mW:1.6,nose:false});
 const R=rng(v.id);scatter(b,[BD],5,R,h=>b.dAt(h.p,h.n,.04,.04,.03,shade(c,.12),{lift:.004}),{y0:PI*.6,y1:PI*1.4,p0:.3,p1:1.2});
 return{H:{c:[0,.55,0],r:[.4,.3,.4]},head:BD,surf:[BD],top:.69,hy:.4,blob:true,n0:0,neck:{y:.42,r:.56,z:0},back:[0,.5,-.4],tailP:[0,.3,-.44]}};
A.seal=(b,P,v,F)=>{const S=base(b,P,v,{blob:true,hc:.66,pear:[.55,.37,.5],br:[.43,.41,.41],c2:'#ffffff',belly:false,eyeP:.12,eyeY:.36,eyeS:1.15,chP:-.03,chY:.62,mP:-.12,noseC:'#2a1d1a',arms:false,feet:false,muzzle:[.56,.2,.15],faceC:'#ffffff'});
 const fc=shade(P.c,-.06);for(const sd of[-1,1]){b.seg([sd*.4,.3,.28],[sd*.5,.1,.38],.11,fc,{sph:true});b.seg([sd*.15,.06,-.38],[sd*.5,.03,-.62],.13,fc,{g:G.leaf,flat:.35,up:[0,1,0]})}
 for(const sd of[-1,1])for(let k=-1;k<=1;k++){const h=b.hit(S.surf,sd*.23,-.08+k*.035);b.dAt(h.p,h.n,.008,.008,.01,'#9aa3b8',{lift:.006,g:G.s0,keep:true})}
 const R=rng(v.id);scatter(b,[S.head],6,R,h=>b.dAt(h.p,h.n,.035,.03,.02,shade(P.c,-.1),{lift:.004}),{y0:PI*.6,y1:PI*1.4,p0:.2,p1:1});
 b.e([0,.4,.5],[.26,.18,.08],P.c2,{ow:0,g:G.s1});return S};
A.penguin=(b,P,v,F)=>{const S=base(b,P,v,{blob:true,br:[.48,.54,.45],c2:P.c2,bellyC:P.c2,eyeP:.12,eyeY:.3,chP:-.04,mP:-.03,mouth:'beak',beakC:'#ffa43a',arms:false,footC:'#ffa43a',muzzle:[.62,.34,.3],faceC:P.c2});
 for(const sd of[-1,1])b.seg([sd*.44,.58,0],[sd*.62,.26,.12],.14,P.c,{g:G.leaf,flat:.35,up:[1,0,0]});
 b.e([0,.34,.32],[.33,.26,.16],P.c2,{ow:0,g:G.s2});return S};
A.pig=(b,P,v,F)=>{const ele=F.elephant;const sn=mix(P.c,'#ffd0dc',ele?.0:.4);
 const S=base(b,P,v,{muzzle:ele?null:[0,.22,.15],faceC:mix(P.c,'#ffffff',.25),nose:false,eyeP:ele?.12:0});
 if(ele){for(const sd of[-1,1]){b.e([sd*.47,S.hy+.04,-.06],[.26*v.ear+.03,.3*v.ear+.03,.06],P.c,{g:G.s2,rot:[0,sd*.5,sd*.15]});b.e([sd*.48,S.hy+.03,-.02],[.18*v.ear,.21*v.ear,.03],'#ffc0cc',{g:G.s1,ow:0,rot:[0,sd*.5,sd*.15]})}
  const hy=S.hy,z0=S.head.c[2]+S.head.r[2]-.06;const pts=[[0,hy-.04,z0-.02],[0,hy-.18,z0+.1],[0,hy-.27,z0+.22],[0,hy-.22,z0+.34],[0,hy-.1,z0+.38]];tail(b,pts,.1,P.c);b.e(pts[4],[.065,.06,.04],shade(P.c,-.08),{g:G.s1,rot:[.6,0,0]});
  if(F.mammoth){for(let i=0;i<5;i++){const h=b.hit([S.head],(i-2)*.3,1.0);b.e([h.p.x,h.p.y,h.p.z-.02],[.09,.11,.09],shade(P.c,-.14),{g:G.s1,ow:.7})}
   const R=rng(v.id);scatter(b,[S.body],8,R,h=>b.dAt(h.p,h.n,.05,.1,.03,shade(P.c,-.1),{lift:.004}))}
  if(F.trumpet){}
  puffTail(b,S,shade(P.c,-.06),.07)}
 else{{const h=b.hit(S.surf,0,-.12+v.dEyeP);b.dAt(h.p,h.n,.12,.09,.08,sn,{g:G.s2,lift:.03});for(const sd of[-1,1])b.dAt(h.p.clone().add(V(sd*.04,0,0)),h.n,.02,.03,.02,shade(sn,-.35),{keep:true,lift:.075})}
  for(const sd of[-1,1]){b.seg([sd*.24,S.hy+.24,-.02],[sd*.38,S.hy+.32,.12],.11,P.c,{g:G.leaf,flat:.45,up:[0,1,.4]})}
  const t=S.tailP;b.add(TOR(.06,.02,4,12),M([t[0],t[1]+.05,t[2]-.04],QE(0,PI/2,0),1),shade(P.c,-.04),{ow:.6})}
 return S};
A.fish=(b,P,v,F)=>{const c0=col(P.c),c1=col(shade(P.c,.12,-.05)),wh=F.whale;
 const br=wh?[.54,.46,.56]:[.47,.44,.52];const S=base(b,P,v,{blob:true,br,hc:wh?.5:.52,c:p=>lerpC(c0,c1,p.y),c2:P.c2,belly:false,eyeP:.12,eyeY:.42,eyeS:1.05,chP:-.06,chY:.62,mP:-.14,nose:false,arms:false,feet:false});
 const fc=F.jellyfood?shade(P.c,.15):accent(P.c,P.c2);
 if(wh){b.e([0,.3,.2],[.4,.18,.36],P.c2,{ow:0,g:G.s2});for(let i=0;i<3;i++)b.e([0,.18+i*.07,.38],[.28-i*.03,.01,.15],shade(P.c2,-.08),{ow:0,g:G.s1});
  for(const sd of[-1,1])b.seg([sd*.46,.32,.15],[sd*.74,.2,.3],.12,P.c,{g:G.leaf,flat:.35,up:[0,1,0]});
  b.seg([0,.38,-.48],[0,.5,-.76],.1,P.c,{sph:true});for(const sd of[-1,1])b.seg([0,.6,-.74],[sd*.32,.78,-.84],.13,P.c,{g:G.leaf,flat:.35,up:[0,0,1]});
  const ty=S.top;b.seg([0,ty-.04,0],[0,ty+.12,0],.045,'#bfeaff',{g:G.cyl,ow:.5,glow:.2});[[0,.2,.07],[-.1,.16,.05],[.1,.16,.05]].forEach(([x,y,r])=>b.e([x,ty+y,0],[r,r,r],'#dff6ff',{g:G.s1,ow:.6,glow:.3}))}
 else{for(const sd of[-1,1])b.seg([sd*.4,.4,.08],[sd*.7,.28,.18],.15,fc,{g:G.leaf,flat:.3,up:[0,1,0]});
  b.seg([0,.9,.05],[0,1.1+v.k*.06,-.25],.16,fc,{g:G.leaf,flat:.25,up:[1,0,0]});
  for(const sd of[-1,1])b.seg([0,.5,-.48],[0,.5+sd*.28,-.82],.17,fc,{g:G.leaf,flat:.25,up:[1,0,0]});b.e([0,.5,-.52],[.1,.1,.1],P.c,{g:G.s1,ow:.6});
  for(const sd of[-1,1])b.e([sd*.18,.07,.15],[.1,.06,.13],fc,{g:G.s1,ow:.8});
  const sc=shade(P.c,.18,-.1);for(let i=0;i<6;i++){const h=b.hit([S.head],PI*.55+i*.32,.1+(i%2)*.2);b.dAt(h.p,h.n,.06,.05,.03,sc,{lift:.004})}}
 return S};
A.sheep=(b,P,v,F)=>{const wool=P.c,skin=F.thunder?'#e8ecf6':lum(wool)>.85?'#ffe8dc':'#fff3ea';
 const S=base(b,{c:skin,c2:'#ffffff'},v,{muzzle:[0,.26,.17],faceC:'#fffaf4',noseC:'#ff8fb5',hr:[.4*v.head,.32*v.head,.35*v.head],eyeP:.04});
 const R=rng(v.id*5+3),W=[wool,shade(wool,.05),shade(wool,-.05)];
 for(let i=0;i<16;i++){const yaw=(i/16)*TAU+R()*.2,pit=-.2+R()*.7;const fr=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)));if(fr<.85&&pit<.45)continue;const h=b.hit([S.body],yaw,pit);
  b.e([h.p.x,h.p.y,h.p.z],[.12,.11,.12].map(x=>x*(.9+R()*.3)),W[i%3],{g:fr<1.45?G.s1:G.s0,ow:.7})}
 for(let i=0;i<8;i++){const a=i/8*TAU,rr=i%2?.2:.3,h=b.hit([S.head],a,1.0-(rr>.25?.3:0));b.e([h.p.x,h.p.y-.02,h.p.z-.02],[.14,.12,.14],W[i%3],{g:Math.cos(a)>-.2?G.s1:G.s0,ow:.7})}
 for(const sd of[-1,1]){b.seg([sd*.32,S.hy+.06,0],[sd*.54,S.hy-.08,.04],.09,skin,{g:G.leaf,flat:.45,up:[0,1,.3]});b.seg([sd*.35,S.hy+.06,.03],[sd*.5,S.hy-.06,.06],.045,'#ffb6d2',{g:G.leaf,flat:.3,up:[0,1,.3],ow:0})}
 if(v.k>.5){const hc=F.thunder?'#ffe46a':'#f6d6a0';for(const sd of[-1,1])b.add(TOR(.08,.03,5,12),M([sd*.33,S.hy+.14,-.04],QE(0,sd*1.2,0),1),hc,{ow:.6})}
 b.e(S.tailP,[.1,.1,.1],wool,{g:G.s1});return S};
A.octopus=(b,P,v,F)=>{const c=P.c;
 if(F.jelly){const bell={c:[0,.82,0],r:[.5*v.head,.4,.48*v.head]};const BC=p=>lerpC(col(c),col(shade(c,.15,-.05)),(p.y-.6)*1.6);b.e(bell.c,bell.r,BC,{g:G.s3,glow:.12});
  b.e([0,.6,0],[.47,.13,.45],shade(c,.06),{g:G.s2,glow:.1});
  for(let i=0;i<10;i++){const a=i/10*TAU;b.e([Math.sin(a)*.46,.53,Math.cos(a)*.44],[.12,.075,.12],i%2?'#ff9fd2':shade(c,.12),{g:G.s1,ow:.7})}
  for(let i=0;i<5;i++){const a=(i/5)*TAU+PI/5,dx=Math.sin(a)*.24,dz=Math.cos(a)*.22;const pts=[];for(let k=0;k<3;k++){const y=.52-k*.22,w=Math.sin(k*2+i)*.07;pts.push([dx*(1+k*.15)+w*Math.cos(a),y,dz*(1+k*.15)-w*Math.sin(a)])}
   for(let k=0;k<2;k++)b.seg(pts[k],pts[k+1],.075-k*.012,k%2?'#c8b0ff':'#a088ff',{g:G.leaf,flat:.4,up:[Math.cos(a),0,-Math.sin(a)],ow:.6})}
  face(b,[bell],{eyeP:-.02+v.dEyeP,eyeY:.34+v.dEyeY,eyeS:1.1*v.eyeS,iris:v.iris,chP:-.2,chY:.64,mP:-.3,nose:false});
  return{H:bell,head:bell,surf:[bell],top:bell.c[1]+bell.r[1],hy:bell.c[1],blob:true,n0:0,neck:{y:.6,r:.48,z:0},back:[0,.85,-.45],tailP:[0,.5,-.4]}}
 if(F.spider){const BD={c:[0,.5,0],r:[.48*v.head,.44,.46]};
  for(const sd of[-1,1])for(let k=0;k<4;k++){const z=.2-k*.16,a=[sd*.36,.42,z],m=[sd*.62,.5,z*1.3],t=[sd*.74,.06,z*1.4];b.seg(a,m,.06,shade(c,-.06),{sph:true});b.seg(m,t,.055,shade(c,-.06),{sph:true});b.e(t,[.06,.04,.06],P.c2,{g:G.s1,ow:.6})}
  b.e(BD.c,BD.r,c,{g:G.s3});face(b,[BD],{eyeP:.1+v.dEyeP,eyeY:.34+v.dEyeY,eyeS:1.08*v.eyeS,iris:v.iris,chP:-.08,mP:-.2,nose:false});
  for(const sd of[-1,1]){const h=b.hit([BD],sd*.22,.55);b.dAt(h.p,h.n,.04,.045,.03,INK,{keep:true,g:G.s1});b.dAt(h.p.clone().add(V(-.01,.012,0)),h.n,.013,.013,.01,'#fff',{keep:true,lift:.02})}
  return{H:BD,head:BD,surf:[BD],top:.94,hy:.5,blob:true,n0:0,neck:{y:.28,r:.46,z:0},back:[0,.6,-.42],tailP:[0,.4,-.45]}}
 const H={c:[0,.66,0],r:[.53*v.head,.5,.51*v.head]};const tc=shade(c,.08);
 for(let i=0;i<6;i++){const a=(i+.5)/6*TAU;const dx=Math.sin(a),dz=Math.cos(a);b.seg([dx*.18,.3,dz*.18],[dx*.48,.07,dz*.48],.15,tc,{sph:true,g:G.s1});b.e([dx*.56,.1+(v.tail===1?.04*(i%2):0),dz*.56],[.09,.08,.09],tc,{g:G.s1});b.e([dx*.52,.065,dz*.52],[.05,.03,.05],P.c2,{ow:0,g:G.s0})}
 b.e(H.c,H.r,c,{g:G.s3});face(b,[H],{eyeP:.08+v.dEyeP,eyeY:.33+v.dEyeY,eyeS:1.05*v.eyeS,iris:v.iris,chP:-.12,chY:.6,mP:-.24,nose:false});
 const sp=shade(c,.14,-.05);const R=rng(v.id);scatter(b,[H],5,R,h=>b.dAt(h.p,h.n,.05,.05,.03,sp,{lift:.004}),{y0:PI*.55,y1:PI*1.45,p0:.2,p1:1.1});
 if(F.mars){b.seg([0,1.12,0],[.04,1.28,-.02],.02,shade(c,-.2),{g:G.cyl,ow:.6});b.e([.05,1.3,-.02],[.06,.06,.06],'#ffe14a',{g:G.s1,glow:.5})}
 return{H,head:H,surf:[H],top:H.c[1]+H.r[1],hy:H.c[1],blob:true,n0:0,neck:{y:.3,r:.5,z:0},back:[0,.7,-.48],tailP:[0,.4,-.45]}};
A.cat=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.24,.16],faceC:P.c2,noseC:'#ff8a9a'});
 earsTri(b,S,P.c,F.blackhole?'#a890ff':'#ffb8b0',{x:.22,y:.16,tx:.36+v.k*.04,h:(.48+v.k2*.08)*v.ear,w:.15});
 if(v.k3<.5&&!F.angel&&!F.pharaoh){const sc=shade(P.c,lum(P.c)>.5?-.16:.14);[-.1,0,.1].forEach(x=>{const h=b.hit([S.head],x*1.4,.95);b.dAt(h.p,h.n,.025,.07,.02,sc,{lift:.004})})}
 whiskers(b,S,lum(P.c)<.3?'#c8c0ff':'#8a5a3a');
 const t=S.tailP;if(v.tail===2)tail(b,[t,[t[0]+.14,t[1]+.2,t[2]-.2],[t[0]-.02,t[1]+.46,t[2]-.14]],.06,P.c);
 else tail(b,[t,[t[0]+.22,t[1]+.04,t[2]-.16],[t[0]+.36,t[1]+.3,t[2]-.12],[t[0]+.3,t[1]+.5,t[2]-.04]],.055,P.c);
 if(F.blackhole){const R=rng(v.id);scatter(b,[S.head,S.body],8,R,(h,i)=>b.dAt(h.p,h.n,.03,.03,.02,i%2?'#ffffff':'#ffe46a',{g:G.star4,lift:.006,glow:.6,roll:R()*3}))}
 if(F.angel)for(const sd of[-1,1])[[.42,.3,.12],[.36,.08,.09]].forEach(([dx,dy,r])=>b.seg([sd*.28,.6,-.28],[sd*(.28+dx),.6+dy,-.4],r,'#ffffff',{g:X.leafL,flat:.3,up:[0,0,1]}));
 return S};
A.robot=(b,P,v,F)=>{const c=P.c,c2=P.c2,dk=shade(c,-.18),dog=F.block;
 const HB=[0,.82,.02],hs=[.82*v.head,.62,.66];b.add(X.rbox,M(HB,null,hs),c,{});
 const scr=mix(c2,'#ffffff',.55);b.add(X.rbox2,M([0,.8,.33],null,[.62*v.head,.42,.08]),dog?'#fff8e6':scr,{ow:.6});
 flatFace(b,0,.82,.38,1.05*v.eyeS,{iris:v.iris,sp:.15*v.head+v.dEyeY*.3});
 b.add(X.rbox,M([0,.34,0],null,[.66*v.plump,.48,.56]),c,{});b.add(X.rbox2,M([0,.32,.28],null,[.36,.26,.04]),c2,{ow:.5});
 ['#ff5a6a','#4ac8ff','#ffe14a'].forEach((cc,i)=>b.e([-.09+i*.09,.36,.31],[.032,.032,.02],cc,{g:G.s1,ow:0,keep:true,glow:.3}));
 if(dog){for(const sd of[-1,1])b.add(X.rbox2,M([sd*.3,1.16,-.04],QE(0,0,sd*-.35),[.16,.22,.08]),c2,{ow:.8});
  b.add(TOR(.06,.025,4,14),M([.04,.36,-.36],QE(0,PI/2,0),[1,1,2]),c2,{ow:.6});b.e([.04,.45,-.46],[.06,.06,.06],'#ff5a6a',{g:G.s1})}
 else{b.seg([0,1.12,0],[0,1.3,0],.022,'#8a8a9a',{g:G.cyl,ow:.6});b.e([0,1.33,0],[.065,.065,.065],F.mars?'#ffe14a':'#ff5a6a',{g:G.s1,glow:.5});
  for(const sd of[-1,1]){b.seg([sd*.4,.82,.02],[sd*.48,.82,.02],.09,dk,{g:G.cyl,ow:.7});b.e([sd*.5,.82,.02],[.04,.07,.07],c2,{g:G.s1})}}
 for(const sd of[-1,1]){b.seg([sd*.34,.44,.04],[sd*.48,.28,.12],.06,dk,{g:G.cyl,ow:.7});b.e([sd*.5,.25,.13],[.08,.08,.08],c2,{g:G.s1});
  b.seg([sd*.18,.12,.04],[sd*.18,.02,.04],.09,dk,{g:G.cyl,ow:.7});b.e([sd*.18,.04,.1],[.11,.06,.13],c2,{g:G.s1})}
 for(const[x,y]of[[-.3,.98],[.3,.98],[-.3,.62],[.3,.62]])b.e([x,y,.35],[.022,.022,.01],dk,{g:G.s0,ow:0});
 const H={c:HB,r:[hs[0]/2+.02,hs[1]/2+.02,hs[2]/2+.02]};
 return{H,head:H,surf:[H],top:HB[1]+hs[1]/2,hy:HB[1],blob:false,n0:0,neck:{y:.6,r:.38,z:0},back:[0,.42,-.3],tailP:[0,.3,-.3]}};
A.bee=(b,P,v,F)=>{const c=P.c,c2=P.c2,br='#5a3a26';
 if(F.beetle){const S=base(b,P,v,{blob:true,br:[.5,.47,.47],eyeP:.18,eyeY:.32,chP:-.02,mP:-.02,nose:false,arms:false,footC:shade(c,-.25)});
  const SH={c:[0,.56,-.1],r:[.5,.44,.44]};b.seg([0,1.02,-.04],[0,.3,-.62],.025,shade(c,-.3),{sph:true,ow:0});for(const sd of[-1,1])b.e([sd*.19,.6,-.15],[.33,.46,.46],(p)=>lerpC(col(shade(c,-.1)),col(shade(c,.15)),clamp(p.y-.3)),{g:G.s2,rot:[0,0,sd*.06]});
  b.seg([0,S.top-.06,.1],[0,S.top+.12,.2],.07,shade(c,-.15),{g:G.horn,ow:.8});
  for(const sd of[-1,1]){b.seg([sd*.1,S.top-.04,0],[sd*.2,S.top+.12,.04],.016,br,{g:G.cyl,ow:.5});b.e([sd*.2,S.top+.13,.04],[.035,.035,.035],br,{g:G.s1})}
  for(let i=0;i<4;i++){const h=b.hit([SH],PI+(i%2?.4:-.4),.6-((i/2)|0)*.4);b.dAt(h.p,h.n,.05,.05,.03,'#fff6c0',{lift:.01,glow:.4})}
  return S}
 const S=base(b,{c:'#000',c2},v,{blob:true,br:[.52,.5,.48],c:(p)=>p.y<.58&&Math.sin((p.y-.05)*22)>.35?col(br):col(c),eyeP:.18,eyeY:.32,chP:-.02,mP:-.04,nose:false,arms:false,footC:br});
 for(const sd of[-1,1]){b.seg([sd*.12,.9,-.22],[sd*.5,1.12,-.3],.17,'#f4fbff',{g:G.leaf,flat:.25,up:[0,0,1],glow:.2});b.seg([sd*.12,.82,-.26],[sd*.42,.88,-.36],.12,'#e6f4ff',{g:G.leaf,flat:.25,up:[0,0,1],glow:.2})}
 for(const sd of[-1,1]){b.seg([sd*.1,S.top-.04,0],[sd*.2,S.top+.15,.04],.016,br,{g:G.cyl,ow:.5});b.e([sd*.2,S.top+.16,.04],[.045,.045,.045],br,{g:G.s1})}
 b.seg([0,.32,-.44],[0,.28,-.58],.05,br,{g:G.horn,ow:.6});return S};
A.ghost=(b,P,v,F)=>{const c0=col(P.c),cl=col('#ddd2ff'),c=(p)=>lerpC(c0,cl,clamp((.62-p.y)/.55)),lift=.08;b.add(X.skirt,M([0,lift,0],null,[v.plump,1,v.plump]),c,{});
 const H={c:[0,.62+lift,0],r:[.5*v.plump,.5,.48*v.plump]};b.e(H.c,H.r,c,{g:G.s3,glow:.08});
 face(b,[H],{eyeP:.02+v.dEyeP,eyeY:.33+v.dEyeY,eyeS:1.1*v.eyeS,iris:'#6a5aa0',chP:-.15,chY:.6,mP:-.27,mW:1.1,nose:false});
 for(const sd of[-1,1])b.seg([sd*.46,.56+lift,.05],[sd*.66,.72+lift,.12],.1,c,{sph:true});
 b.seg([0,1.05+lift,-.05],[.1*(v.k<.5?1:-1),1.2+lift,-.12],.07,c,{g:G.horn,ow:.9});
 return{H,head:H,surf:[H],top:H.c[1]+H.r[1],hy:H.c[1],blob:true,n0:0,neck:{y:.42,r:.52,z:0},back:[0,.7,-.46],tailP:[0,.3,-.48]}};
A.bear=(b,P,v,F)=>{const S=base(b,P,v,{muzzle:[0,.27,.18],faceC:F.ginger?P.c:P.c2,noseC:'#3a2420',belly:!F.ginger});
 earsRound(b,S,P.c,F.ginger?shade(P.c,-.08):P.c2,{x:.3,y:.27,r:.12*v.ear+.02});
 if(F.ginger){// 糖霜線條＋鈕扣
  const ic='#ffffff';for(const sd of[-1,1]){b.add(TOR(.09,.018,4,14),M([sd*(.33+.0),.42,.33],QE(.3,0,sd*.5),1),ic,{ow:0});b.add(TOR(.11,.02,4,14),M([sd*.24,.09,.36],QE(PI/2-.3,sd*.35,0),1),ic,{ow:0})}
  ['#ff5a8a','#5ad08a'].forEach((cc,i)=>{const h=b.hit([S.body],0,.25-i*.35);b.dAt(h.p,h.n,.045,.045,.04,cc,{g:G.s1,lift:.01})});
  {const h=b.hit(S.surf,0,-.18+v.dEyeP);b.dAt(h.p,h.n,.1,.02,.02,ic,{keep:true,lift:.02})}}
 if(F.teddy){const h=b.hit([S.body],.25,.1);b.dAt(h.p,h.n,.09,.09,.03,'#ffb3c8',{lift:.006});b.add(TOR(.33,.035,5,20),M([0,.6,.03],QE(PI/2+.1,0,0),1),'#ff7aa8',{ow:.6});
  for(const sd of[-1,1])b.seg([0,.58,.37],[sd*.14,.62,.4],.06,'#ff7aa8',{g:G.leaf,flat:.5,ow:.6,up:[0,0,1]});b.e([0,.58,.38],[.04,.04,.03],'#ff5a8a',{g:G.s1,ow:.5})}
 if(F.jellyfood){const h=b.hit([S.head],-.5,.8);b.dAt(h.p,h.n,.08,.05,.03,'#ffffff',{keep:true,lift:.006,glow:.6,roll:.6})}
 puffTail(b,S,P.c,.09);return S};

/* ================= 30 種配件 ================= */
const ACC={};
ACC.none=()=>{};
ACC.mushhat=(b,S,P,v)=>{const red=isRed(P.c)||hsl(P.c).h<.08&&hsl(P.c).s>.3;const cap=red?'#fff1dc':'#ef4a43',dot=red?'#ef4a43':'#ffffff';const h=new B();
 const CE={c:[0,.07,0],r:[.42,.25,.4]};h.e(CE.c,CE.r,cap,{g:G.s3});h.e([0,-.0,0],[.38,.06,.36],'#fff6e4',{g:G.s2,ow:.6});
 [[0,1.35,.09],[.9,.6,.07],[2.2,.65,.07],[3.4,.6,.065],[4.6,.65,.07],[5.6,.55,.06],[-.5,.45,.05]].forEach(([y,p,s])=>h.dec([CE],y,p,s,s*.85,.03,dot,{lift:.004}));
 onTop(b,S,h,{rz:.2,dy:-.02})};
ACC.dots=(b,S,P,v,F)=>{const R=rng(v.id*11+7);const cs=F.spider?['#ff7ab8','#ffe14a','#7ae0ff','#9fe07a']:[accent(P.c,P.c2)];
 const E=S.body?[S.body,S.H]:[S.H];scatter(b,E,F.spore?11:10,R,(h,i)=>b.dAt(h.p,h.n,.05+R()*.03,.05+R()*.03,.03,cs[i%cs.length],{lift:.004,g:G.s1}),{p0:-.25,p1:1.2,face:S.H})};
ACC.bamboo=(b,S,P,v)=>{const g='#7cc84a',gd='#5aa23a';const x=.46,z=.2;for(let i=0;i<3;i++){const y0=.02+i*.34;b.seg([x,y0,z],[x+.02,y0+.32,z],.055,g,{g:G.cyl,ow:.8});b.add(TOR(.06,.02,4,10),M([x+.02,y0+.33,z],QE(PI/2,0,0),1),gd,{ow:.5})}
 b.seg([x+.03,1.0,z],[x+.22,1.1,z+.02],.07,'#8fd85a',{g:G.leaf,flat:.3,ow:.6});b.seg([x+.03,.95,z],[x-.12,1.08,z],.06,'#8fd85a',{g:G.leaf,flat:.3,ow:.6});
 b.e([.4,.42,.26],[.085,.1,.09],S.blob?P.c:(lum(P.c2)<.4?P.c2:P.c),{g:G.s1,ow:.8});
 {const h=new B();h.seg([0,0,0],[.14,.12,0],.06,'#8fd85a',{g:G.leaf,flat:.3,ow:.6});h.seg([0,0,0],[-.1,.12,0],.05,'#7cc84a',{g:G.leaf,flat:.3,ow:.6});onTop(b,S,h,{dx:-.16,rz:.4})}};
ACC.leaf=(b,S,P,v,F)=>{const h=new B();
 if(F.maple){const lc='#ff7a2a';for(let i=0;i<5;i++){const a=(i-2)*.62;h.seg([0,0,0],[Math.sin(a)*.24,.04+Math.cos(a)*.24,0],.09,i===2?'#ff5a2a':lc,{g:G.leaf,flat:.25,ow:.7,up:[0,0,1]})}h.seg([0,0,0],[0,-.1,0],.015,'#b0502a',{g:G.cyl,ow:.5});onTop(b,S,h,{rx:-.5,rz:.35,dx:.08})}
 else if(F.lotus){h.e([0,.02,0],[.42,.05,.4],'#6cbf4a',{g:G.s2,rot:[.1,0,0]});h.e([0,.05,.01],[.32,.03,.3],'#82d05e',{g:G.s1,ow:0,rot:[.1,0,0]});for(let i=0;i<5;i++){const a=i/5*TAU;h.seg([0,.06,0],[Math.sin(a)*.32,.04,Math.cos(a)*.3],.012,'#4f9a36',{g:G.cyl,ow:0})}
  h.e([.18,.1,.12],[.07,.06,.07],'#ffb7cc',{g:G.s1,ow:.6});onTop(b,S,h,{rz:.12,dy:-.03})}
 else if(F.bambooLeaf){[[.24,.18],[-.04,.3],[-.22,.16]].forEach(([x,y])=>h.seg([0,0,0],[x,y,0],.05,'#8fd85a',{g:G.leaf,flat:.3,ow:.6}));onTop(b,S,h,{rz:.2})}
 else{h.seg([0,-.02,0],[0,.13,0],.02,'#5a9a3a',{g:G.cyl,ow:.6});h.seg([0,.12,0],[.16,.22,0],.08,'#7cc24a',{g:G.leaf,flat:.3,ow:.6});h.seg([0,.1,0],[-.12,.18,0],.06,'#8fd05a',{g:G.leaf,flat:.3,ow:.6});onTop(b,S,h,{rz:.1})}};
ACC.sprout=(b,S,P,v,F)=>{const h=new B();
 if(F.shoot){const sc=['#c8a050','#e0c070','#b88a40'];for(let i=0;i<3;i++)h.seg([0,i*.07,0],[(i-1)*.02,.12+i*.09,0],.11-i*.025,sc[i],{g:G.horn,ow:.8});h.seg([0,.26,0],[.06,.36,0],.03,'#8fd05a',{g:G.leaf,flat:.4,ow:.6});onTop(b,S,h,{rz:.15})}
 else{h.seg([0,-.02,0],[0,.14,0],.02,'#5a9a3a',{g:G.cyl,ow:.6});for(const sd of[-1,1])h.seg([0,.13,0],[sd*.15,.2,0],.075,'#8ad85a',{g:G.leaf,flat:.3,ow:.6,up:[0,1,.4]});onTop(b,S,h,{rz:.06})}};
ACC.flower=(b,S,P,v,F)=>{const H=S.H;const pc=F.coconut?'#ff5a6a':F.sakura?'#ffc0d8':'#ffb0d0',cc=F.coconut?'#ffe14a':'#ffd84a';
 const yaw=.55,pit=.75;const h=b.hit([H],yaw,pit);flower(b,[h.p.x,h.p.y+.02,h.p.z],F.coconut?5:5,[h.n.x,h.n.y+.6,h.n.z],.13,pc,cc,{cup:.15,inner:F.sakura?'#ffe0ec':null});
 if(F.petal){for(let i=0;i<4;i++){const a=-.9+i*.6;const q=b.hit([H],a,.95);b.seg([q.p.x,q.p.y,q.p.z],[q.p.x+.02,q.p.y+.1,q.p.z+.02],.05,['#ffb0d0','#fff0a0','#c8b0ff','#a8e0ff'][i],{g:G.leaf,flat:.35,ow:.6})}}
 if(F.sakura){const R=rng(v.id);for(let i=0;i<3;i++){const q=b.hit([S.body||H],PI*.4+R()*PI*1.2,R()*.6);b.dAt(q.p,q.n,.04,.03,.02,'#ffc0d8',{lift:.006,roll:R()*3})}}};
ACC.spikes=(b,S,P,v,F)=>{const R=rng(v.id*3+2);
 if(F.cactus){const E=S.body?[S.head,S.body]:[S.H];scatter(b,E,22,R,h=>{if(h.p.z>.15&&Math.abs(h.p.x)<.3&&h.p.y>.4)return;b.dAt(h.p,h.n,.02,.02,.03,'#fff4b0',{lift:.012,g:G.s0})},{y0:-PI,y1:PI,p0:-.3,p1:1.2});
  const H=S.H,q=b.hit([H],-.4,.9);flower(b,[q.p.x,q.p.y,q.p.z],5,[q.n.x,q.n.y+.5,q.n.z],.12,'#ff8ec0','#ffe14a',{cup:.1});
  for(let i=0;i<4;i++){const q2=b.hit([S.body||H],PI*.5+i*.3*PI,.2);b.dAt(q2.p,q2.n,.016,.2,.02,shade(P.c,-.1),{lift:.002})}return}
 const sc=shade(P.c,-.12,.05),sc2=shade(P.c,-.04);const E=S.body?[S.head,S.body]:[S.H];
 for(const e of E){const rows=e===S.head||!S.body?3:2;for(let row=0;row<rows;row++){const pitch=-.1+row*.42,n=6-row;for(let i=0;i<n;i++){const yaw=PI*.45+(i/(n-1||1))*PI*1.1+(row%2)*.1;const h=b.hit([e],yaw,pitch);
  const tip=h.p.clone().addScaledVector(h.n,.18).add(V(0,.04,-.04));b.seg([h.p.x,h.p.y,h.p.z],[tip.x,tip.y,tip.z],.07,(i+row)%2?sc:sc2,{g:X.spike,ow:.7})}}}};
ACC.crest=(b,S,P,v)=>{const cc=accent(P.c,v.k<.5?'#ff5a4a':P.c2);const h=new B();[[-.12,.2],[0,.28],[.12,.2]].forEach(([x,y],i)=>h.seg([0,-.02,0],[x,y,-.06],.07,i===1?cc:shade(cc,.08),{g:G.leaf,flat:.45,ow:.8,up:[0,0,1]}));onTop(b,S,h,{rx:-.4,rz:0})};
ACC.bubbles=(b,S,P,v)=>{const top=topOf(S);[[.42,.1,.2,.1],[.56,.32,.12,.065],[-.44,-.05,.15,.08],[-.52,.2,.05,.05],[.3,.42,-.1,.05]].forEach(([x,y,z,r])=>b.e([x,top[1]+y-.2,z],[r,r,r],'#dff6ff',{g:G.s1,ow:.5,glow:.3}))};
ACC.stripes=(b,S,P,v,F)=>{const sc=F.bandage?shade(P.c,-.08,-.05):accent(P.c,P.c2);const E=S.body?[S.body]:[S.H];
 if(F.bandage){for(const e of[S.H,...(S.body?[S.body]:[])]){for(let i=0;i<3;i++){const y=e.c[1]+e.r[1]*(-.35+i*.4),ry=e.r[0]*Math.sqrt(1-((y-e.c[1])/e.r[1])**2)+.012;
   b.add(TOR(1,.022,4,26),M([e.c[0],y,e.c[2]],QE(PI/2+.12*(i-1),0,.1*(i%2?1:-1)),[ry,ry*e.r[2]/e.r[0],1]),'#ffffff',{ow:.5})}}
  {const h=b.hit([S.H],.7,.45);b.dAt(h.p,h.n,.07,.04,.03,'#ffb0c0',{lift:.01,roll:.5})}return}
 for(const e of E)for(const sd of[-1,1])for(let i=0;i<4;i++){const h=b.hit([e],sd*(PI*.4+i*.25),.15);b.dAt(h.p,h.n,.035,.22,.03,sc,{lift:.004,roll:sd*.15})}};
ACC.spots=(b,S,P,v,F)=>{const R=rng(v.id*17+1);const sc=F.giraffe?shade(P.c,-.2,.05,-.02):accent(P.c,shade(P.c,-.18,.05));const E=S.body?[S.body,S.head]:[S.H];
 scatter(b,E,F.giraffe?14:10,R,h=>{const s=F.giraffe?.075+R()*.03:.06+R()*.03;b.dAt(h.p,h.n,s,s*(.8+R()*.3),.03,sc,{lift:.004,roll:R()*3})},{p0:-.3,p1:1,face:S.H})};
ACC.scarf=(b,S,P,v,F)=>{const pal=['#ff5a5a','#5ab8ff','#ffcf3a','#7ed07a','#c98aff'];let sc=F.reindeer?'#ff4a4a':F.ginger?'#5ad08a':pal[(v.k*pal.length)|0];if(Math.abs(hsl(sc).h-hsl(P.c).h)<.06&&hsl(P.c).s>.3)sc=pal[((v.k*pal.length|0)+2)%pal.length];
 const N=S.neck;b.add(TOR(N.r,.06,6,22),M([0,N.y,N.z],QE(PI/2+.12,0,0),1),sc,{ow:.8});
 b.seg([.14,N.y-.02,N.z+N.r*.9],[.2,N.y-.24,N.z+N.r+.04],.08,sc,{g:G.leaf,flat:.4,up:[0,0,1],ow:.8});
 for(let i=0;i<3;i++)b.e([.2+i*0.0,N.y-.25,N.z+N.r+.05],[.02,.02,.02],shade(sc,.2),{g:G.s0,ow:0});
};
ACC.tusks=(b,S,P,v)=>{for(const sd of[-1,1]){const h=b.hit(S.surf,sd*.25,-.25);const a=[h.p.x,h.p.y,h.p.z-.02],m=[a[0]+sd*.06,a[1]-.14,a[2]+.08],t=[a[0]+sd*.02,a[1]-.12,a[2]+.22];b.seg(a,m,.045,'#fff8e8',{sph:true,ow:.7});b.seg(m,t,.04,'#fff8e8',{g:G.horn,ow:.7})}};
ACC.glow=(b,S,P,v,F)=>{for(let i=S.n0||0;i<b.P.length;i++){const p=b.P[i];if(!p.keep)p.glow+=.1}
 const top=topOf(S);const cs=F.aurora?['#9ff0e0','#b6a8ff','#ffc6ec']:F.blackhole?['#b8a0ff','#ffe46a','#ffffff']:['#ffffff','#fff6c0','#c8f0ff'];
 [[.5,.0,.15,.08],[-.5,.15,.1,.065],[.35,.32,-.05,.05],[-.3,.38,.1,.045]].forEach(([x,y,z,s],i)=>b.add(G.star4,M([x,top[1]+y-.25,z],QE(0,0,i*.4),s),cs[i%cs.length],{ow:0,glow:.8}));
 {const h=b.hit(S.surf,0,.62);b.dAt(h.p,h.n,.05,.07,.05,cs[0],{g:G.oct,ow:.8,hs:.18,glow:.7,lift:.03})}};
ACC.bolt=(b,S,P,v,F)=>{const bc='#ffe14a';const h=new B();h.add(G.bolt,M([0,.18,0],QE(0,0,-.25),.17),bc,{ow:.8,hs:.18,glow:.35});onTop(b,S,h,{dx:.1,rz:.3,dy:-.02});
 if(F.thunder||F.storm){const top=topOf(S);[[-.36,.12,.05,.13],[-.48,.04,-.05,.1],[-.24,.06,-.08,.1]].forEach(([x,y,z,r])=>b.e([x,top[1]+y,z],[r,r*.85,r],'#e8ecf8',{g:G.s1,ow:.7}))}
 const t=S.tailTip||S.tailP;b.add(G.bolt,M([t[0]+.12,t[1]+.18,t[2]-.04],QE(0,PI/2,-.3),.12),bc,{ow:.8,hs:.18,glow:.3})};
ACC.star=(b,S,P,v,F)=>{const sc='#ffe14a';
 if(F.moon){const h=b.hit(S.surf,0,.62);const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(0,0,0),h.n.clone().negate(),V(0,1,0))).multiply(QE(0,0,PI*.95));
  b.add(X.moon,new T.Matrix4().compose(h.p.clone().addScaledVector(h.n,.02),q,V(.15,.15,.08)),sc,{ow:.7,glow:.4})}
 else if(F.gemini){const h=new B();for(const sd of[-1,1])h.add(G.star,M([sd*.16,.12,0],QE(0,0,sd*.3),.08),sc,{ow:1,hs:.12,glow:.5});onTop(b,S,h,{rz:0})}
 else{const h=new B();h.seg([0,-.02,0],[.04,.18,-.02],.02,shade(P.c,-.25),{g:G.cyl,ow:.6});h.add(G.star,M([.05,.26,-.02],QE(0,0,-.2),.1),sc,{ow:1,hs:.12,glow:.55});onTop(b,S,h,{rz:.1})}
 const R=rng(v.id*7+3);const E=S.body?[S.body,S.head]:[S.H];scatter(b,E,F.moon?3:6,R,h=>b.dAt(h.p,h.n,.045,.045,.03,'#fff6c0',{g:G.star4,lift:.006,glow:.45,roll:R()*3}),{face:S.H})};
ACC.helmet=(b,S,P,v)=>{const H=S.H,k=1.13;const sg=new T.SphereGeometry(1,18,10,PI,PI);b.add(sg,M(H.c,null,[H.r[0]*k,H.r[1]*k,H.r[2]*k]),'#eef4ff',{ow:1});
 b.add(TOR(1,.045,6,30),M([H.c[0],H.c[1],H.c[2]],null,[H.r[0]*k,H.r[1]*k,1]),'#8fb8ff',{ow:.8});
 b.add(TOR(.4,.06,6,22),M([0,S.neck.y,S.neck.z],QE(PI/2,0,0),1),'#8fb8ff',{ow:.8});
 const tp=topOf(S);b.seg([tp[0],tp[1]+.02,tp[2]-.08],[tp[0]+.08,tp[1]+.2,tp[2]-.1],.02,'#8a8aa0',{g:G.cyl,ow:.6});b.e([tp[0]+.09,tp[1]+.22,tp[2]-.1],[.05,.05,.05],'#ff5a6a',{g:G.s1,glow:.5})};
ACC.ring=(b,S,P,v)=>{const y=S.body?.5:S.H.c[1]-.05,R0=S.body?.62:S.H.r[0]+.2,q=QE(PI/2+.22,0,.12),n=V(0,0,1).applyQuaternion(q);
 ['#ffb8d2','#fff0b0','#a8d8ff'].forEach((c,i)=>{const o=(i-1)*.034;b.add(TOR(R0-Math.abs(o)*.3,.028,4,26),new T.Matrix4().compose(V(0,y,0).addScaledVector(n,-o),q,V(1,1,1)),c,{ow:i===1?0:.7})});
 const tp=topOf(S);b.e([tp[0]+.36,tp[1]+.04,.06],[.06,.06,.06],'#ffe14a',{g:G.s1,glow:.4,ow:.6})};
ACC.horns=(b,S,P,v,F)=>{
 if(P.a==='dino'){const H=S.H;// 三角龍：頸盾＋三支角
  const fc=accent(P.c,shade(P.c,-.15,.05));b.e([0,H.c[1]+.08,H.c[2]-.24],[.5,.4,.06],fc,{g:G.s2,rot:[-.35,0,0]});
  for(let i=0;i<7;i++){const a=-1.3+i*(2.6/6);b.e([Math.sin(a)*.5,H.c[1]+.08+Math.cos(a)*.4,H.c[2]-.24-Math.cos(a)*.14],[.06,.06,.05],shade(fc,.12),{g:G.s1,ow:.6})}
  for(const sd of[-1,1])b.seg([sd*.15,H.c[1]+H.r[1]*.7,H.c[2]+.1],[sd*.2,H.c[1]+H.r[1]+.22,H.c[2]+.24],.06,'#fff3d0',{g:G.horn,ow:.8});
  const h=b.hit(S.surf,0,.0);b.seg([h.p.x,h.p.y,h.p.z-.04],[h.p.x,h.p.y+.13,h.p.z+.06],.045,'#fff3d0',{g:G.horn,ow:.8});return}
 const hc=F.gold2?'#ffe46a':'#fff3c4';for(const sd of[-1,1]){const a=[sd*.17,S.top-.08,-.04],m=[sd*.25,S.top+.14,-.1];b.seg(a,m,.065,hc,{g:G.horn,ow:.8,glow:F.gold2?.2:0});b.seg([sd*.22,S.top+.04,-.08],[sd*.34,S.top+.1,-.08],.035,hc,{g:G.horn,ow:.7})}
 if(F.gold2){const h=b.hit(S.surf,0,.6);b.dAt(h.p,h.n,.05,.06,.04,'#ff5a6a',{g:G.oct,hs:.15,ow:.8,glow:.4,lift:.03})}};
ACC.crown=(b,S,P,v,F)=>{
 if(F.pharaoh){const H=S.H;const st=(p)=>((Math.floor((p.y-H.c[1]+1)*14))%2)?col('#ffd24a'):col('#3a6ad8');
  b.e([H.c[0],H.c[1]+.07,H.c[2]-.03],[H.r[0]+.035,H.r[1]+.0,H.r[2]+.035],st,{g:G.s3});
  for(const sd of[-1,1])b.seg([sd*(H.r[0]+.0),H.c[1]+.02,H.c[2]-.02],[sd*(H.r[0]+.08),H.c[1]-.38,H.c[2]+.08],.12,st,{g:G.leaf,flat:.4,up:[1,0,0]});
  b.e([0,H.c[1]+H.r[1]*.62,H.c[2]+H.r[2]*.82],[.05,.07,.04],'#ff5a4a',{g:G.s1,ow:.7,glow:.2});
  b.add(TOR(.36,.06,6,22),M([0,.6,.02],QE(PI/2+.12,0,0),1),'#ffd24a',{ow:.8,glow:.15});return}
 const h=new B();const gc='#ffd24a';h.add(G.cyl,M([0,-.02,0],null,[.2,.1,.2]),gc,{ow:.8,glow:.15});
 for(let i=0;i<5;i++){const a=i/5*TAU;h.seg([Math.sin(a)*.18,.06,Math.cos(a)*.18],[Math.sin(a)*.21,.2,Math.cos(a)*.21],.05,gc,{g:G.horn,ow:.7,glow:.15});h.e([Math.sin(a)*.21,.21,Math.cos(a)*.21],[.03,.03,.03],'#fff6c0',{g:G.s0,ow:.5,glow:.3})}
 h.e([0,.05,.2],[.04,.05,.02],'#ff5a8a',{g:G.s1,ow:0,glow:.3});onTop(b,S,h,{rz:.18,dy:-.03})};
ACC.hat=(b,S,P,v,F)=>{const h=new B();
 if(F.straw){h.e([0,0,0],[.5,.04,.5],'#f2cf6a',{g:G.s2});h.e([0,.1,0],[.26,.15,.26],'#f6d87a',{g:G.s2});h.add(TOR(.25,.035,5,20),M([0,.05,0],QE(PI/2,0,0),1),'#ff5a4a',{ow:.5});
  for(let i=0;i<5;i++)h.seg([.48*Math.sin(i*.4+2),0,.48*Math.cos(i*.4+2)],[.56*Math.sin(i*.4+2),-.03,.56*Math.cos(i*.4+2)],.012,'#e0b04a',{g:G.cyl,ow:0});onTop(b,S,h,{rz:.15,dy:-.02})}
 else{h.e([0,.06,0],[.3,.12,.3],'#ffffff',{g:G.s2});h.add(G.cyl,M([0,-.02,0],null,[.31,.08,.31]),'#3a6ad8',{ow:.7});h.e([0,-.01,.0],[.4,.03,.4],'#ffffff',{g:G.s2});h.e([0,.17,0],[.05,.03,.05],'#3a6ad8',{g:G.s1,ow:.5});
  h.dec([{c:[0,.06,0],r:[.3,.12,.3]}],0,.2,.05,.05,.02,'#ffd24a',{g:G.star4,lift:.01});onTop(b,S,h,{rz:-.18,dy:-.02})}};
ACC.wings=(b,S,P,v,F)=>{const bk=S.back;
 if(F.bat){const wc=shade(P.c,-.06),mem=shade(P.c,.15);for(const sd of[-1,1]){b.seg([sd*.15,bk[1]+.1,bk[2]],[sd*.75,bk[1]+.36,bk[2]-.1],.26,wc,{g:G.horn,flat:.1,up:[0,0,1],ow:.8});
  b.seg([sd*.2,bk[1]+.08,bk[2]+.02],[sd*.6,bk[1]+.28,bk[2]-.06],.15,mem,{g:G.horn,flat:.1,up:[0,0,1],ow:0});b.seg([sd*.15,bk[1]+.0,bk[2]],[sd*.6,bk[1]+.1,bk[2]-.06],.15,wc,{g:G.horn,flat:.1,up:[0,0,1],ow:.6})}}
 else{const wc=['#ffffff','#fff4fa','#f0f4ff'];for(const sd of[-1,1])[[.5,.42,.15],[.46,.2,.13],[.36,.02,.11]].forEach(([dx,dy,r],i)=>b.seg([sd*.16,bk[1]+.06,bk[2]],[sd*(.16+dx),bk[1]+dy+.08,bk[2]-.12],r,wc[i],{g:X.leafL,flat:.3,up:[0,0,1]}))}};
ACC.flame=(b,S,P,v,F)=>{const fl=(p,s,dir)=>{const d=dir||[0,1,0],q=V(...d).normalize();const L=(k)=>[p[0]+q.x*k*s,p[1]+q.y*k*s,p[2]+q.z*k*s];
  b.seg(p,L(.42),.15*s,'#ff7a2a',{g:G.leaf,flat:.6,glow:.6,ow:.7});b.seg([p[0],p[1]+.01,p[2]+.02],L(.3),.1*s,'#ffcf3a',{g:G.leaf,flat:.6,glow:.85,ow:0});b.seg([p[0],p[1]+.01,p[2]+.04],L(.17),.055*s,'#fff6c0',{g:G.leaf,flat:.6,glow:1,ow:0})};
 if(P.a==='dragon'&&S.tailTip){const t=S.tailTip;fl([t[0]+.04,t[1]+.02,t[2]],.8,[.3,1,-.1]);const tp=topOf(S);fl([tp[0],tp[1]-.04,tp[2]-.06],.55,[0,1,-.1]);return}
 const tp=topOf(S);fl([tp[0],tp[1]-.04,tp[2]],F.candle?1.1:.85,[0,1,0])};
ACC.pumpkin=(b,S,P,v)=>{const h=new B();h.add(X.pump,M([0,-.06,0],null,[.36,.26,.36]),'#ff9a2a',{});h.seg([0,.18,0],[.03,.28,0],.035,'#6a8a3a',{g:G.cyl,ow:.6});h.seg([.03,.22,0],[.16,.26,.04],.06,'#7cc24a',{g:G.leaf,flat:.3,ow:.6});
 onTop(b,S,h,{rz:.2,dy:-.02});
 if(P.a==='dog'){const hh=b.hit([S.body||S.H],0,.2);b.dAt(hh.p,hh.n,.08,.07,.03,'#ffcf3a',{lift:.01})}};
ACC.key=(b,S,P,v)=>{/* 背上發條鑰匙：用 PX 做成會轉的零件（見下方註冊） */};
ACC.note=(b,S,P,v)=>{const tp=topOf(S);const nc=['#8a6aff','#ff7ab8'];[[.42,.0,.15,.09,0],[-.44,.18,.05,.07,1]].forEach(([x,y,z,s,i])=>{const p=[x,tp[1]+y-.12,z];b.e(p,[s,s*.8,s*.6],nc[i],{g:G.s1,ow:.8,rot:[0,0,.4]});
  b.seg([p[0]+s*.8,p[1],p[2]],[p[0]+s*.8,p[1]+s*3.2,p[2]],.018,nc[i],{g:G.cyl,ow:.6});b.seg([p[0]+s*.8,p[1]+s*3.1,p[2]],[p[0]+s*2,p[1]+s*2.2,p[2]],.06,nc[i],{g:G.leaf,flat:.4,ow:.6})});
 if(P.a==='pig'){const tr=S.trunkTip;const h=b.hit(S.surf,0,-.35);b.add(G.horn,M([h.p.x,h.p.y-.04,h.p.z+.16],QE(PI/2,0,0),[.12,.2,.12]),'#ffd24a',{ow:.8,glow:.15})}};
ACC.cone=(b,S,P,v)=>{const h=new B();const sc=mix(P.c,'#ffffff',.2);h.e([0,.06,0],[.3,.16,.3],sc,{g:G.s2});for(let i=0;i<6;i++){const a=i/6*TAU;h.seg([Math.sin(a)*.26,.06,Math.cos(a)*.26],[Math.sin(a)*.28,-.06-(i%2)*.05,Math.cos(a)*.28],.06,sc,{sph:true,ow:.6})}
 h.add(G.cone,M([0,.12,0],null,[.22,.4,.22]),(p)=>((Math.floor((p.x+p.y)*18)+Math.floor((p.z-p.y)*18))%2)?col('#e8a860'):col('#d08840'),{ow:.8});
 h.e([0,.54,0],[.05,.05,.05],'#ff3a5a',{g:G.s1});onTop(b,S,h,{rz:.12,dy:-.03})};
ACC.cloud=(b,S,P,v)=>{[[0,.08,.36,.16],[.3,.06,.24,.15],[-.3,.06,.24,.15],[.44,.08,-.04,.14],[-.44,.08,-.04,.14],[.24,.08,-.34,.14],[-.24,.08,-.34,.14],[0,.1,-.44,.13]].forEach(([x,y,z,r],i)=>b.e([x*1.1,y,z*1.1],[r*1.1,r*.8,r],i%2?'#ffffff':'#f0f8ff',{g:G.s1,ow:.7}))};
ACC.halo=(b,S,P,v,F)=>{const tp=topOf(S);b.add(TOR(.22,.035,6,24),M([tp[0],tp[1]+.18,tp[2]-.02],QE(PI/2-.25,0,.1),1),'#ffe46a',{ow:.7,glow:.6})};

/* ================= R7：聖誕限定寵物 126–129 的專屬配件（取代一般 acc） ================= */
/* R35 新配件：高帽、耳機、海盜帽、貝殼、新年小帽、提燈籠、舞獅頭 */
ACC.tophat=(b,S,P,v)=>{const h=new B(),c=P.a==='owl'?'#4a2a9a':'#3a3a5a';h.e([0,0,0],[.34,.035,.34],c,{g:G.s2});h.seg([0,0,0],[.02,.34,0],.22,c,{g:G.cyl});h.e([.02,.34,0],[.225,.03,.225],c,{g:G.s2,ow:.5});h.e([0,.07,0],[.235,.04,.235],'#ff5a6a',{g:G.s2,ow:0});h.e([.0,.08,.22],[.05,.05,.03],'#ffd23f',{g:G.s1,ow:.5,glow:.3});onTop(b,S,h,{rz:-.16,dy:-.02})};
ACC.phones=(b,S,P,v)=>{const H=S.H,c=['#ff5ab0','#5ab8ff','#ffcf3a'][v.id%3];b.add(TOR(H.r[0]*1.06,.045,6,26),M([H.c[0],H.c[1]+.03,H.c[2]-.04],QE(0,0,0),1),c,{ow:.8});for(const s of[-1,1]){b.e([s*(H.r[0]+.04),H.c[1]-.02,H.c[2]-.02],[.085,.15,.15],c,{g:G.s2,ow:.9});b.e([s*(H.r[0]+.1),H.c[1]-.02,H.c[2]-.02],[.03,.09,.09],'#ffffff',{g:G.s1,ow:.4,glow:.3})}};
ACC.pirate=(b,S,P,v)=>{const h=new B(),c=P.a==='dog'?'#e8384a':'#22264a';h.e([0,.06,0],[.3,.17,.27],c,{g:G.s2});h.e([0,.05,.16],[.43,.13,.09],c,{g:G.s2,rot:[-.25,0,0]});h.e([0,.05,-.16],[.4,.13,.09],c,{g:G.s2,rot:[.25,0,0]});for(const s of[-1,1])h.e([s*.4,.1,.02],[.1,.07,.16],c,{g:G.s1,ow:.7});h.e([0,.1,.25],[.065,.07,.03],'#ffffff',{g:G.s1,ow:.5});for(const s of[-1,1])h.e([s*.025,.11,.275],[.014,.018,.01],'#22264a',{g:G.s0,ow:0});h.e([0,.19,.0],[.31,.025,.28],'#ffd23f',{g:G.s2,ow:0});onTop(b,S,h,{rz:.1,dy:-.04})};
ACC.shellx=(b,S,P,v)=>{const h=new B();for(let i=-2;i<3;i++)h.seg([0,0,0],[i*.09,.26-.03*Math.abs(i),.02],.07,i%2?'#ffffff':'#ffb0c8',{g:G.leaf,flat:.5,up:[0,0,1],ow:.7});h.e([0,.02,.05],[.06,.05,.05],'#fff8d0',{g:G.s1,glow:.4});onTop(b,S,h,{rz:.12,dy:-.03})};
ACC.nyhat=(b,S,P,v)=>{const h=new B(),c=(P.c==='#ff4a4a'||P.c==='#e84a3a')?'#8a2ad0':'#e8302a';h.e([0,.02,0],[.31,.2,.31],c,{g:G.s2});h.add(TOR(.3,.04,5,24),M([0,.0,0],QE(PI/2,0,0),1),'#ffd24a',{ow:.6,glow:.15});h.e([0,.24,0],[.06,.06,.06],'#ffd24a',{g:G.s1,glow:.25});h.e([0,.08,.28],[.075,.075,.03],'#ffd24a',{g:G.s2,ow:.5,glow:.2});h.e([0,.08,.305],[.03,.03,.012],c,{g:G.s0,ow:0});onTop(b,S,h,{rz:.08,dy:-.05});
 const N=S.neck;b.add(TOR(N.r,.05,6,22),M([0,N.y,N.z],QE(PI/2+.12,0,0),1),c,{ow:.7});b.e([0,N.y-.09,N.z+N.r+.05],[.075,.05,.04],'#ffd24a',{g:G.s1,ow:.7,glow:.25})};
ACC.lan=(b,S,P,v)=>{const N=S.neck;b.add(TOR(N.r,.055,6,22),M([0,N.y,N.z],QE(PI/2+.12,0,0),1),P.a==='owl'?'#ffd24a':'#e8302a',{ow:.7});const x=S.H.r[0]+.2,y=S.H.c[1]+.05,z=S.H.c[2]+.1;b.seg([x-.12,y+.34,z-.04],[x+.06,y+.3,z],.018,'#8a5226',{g:G.cyl,ow:.6});b.seg([x-.16,y-.42,z-.08],[x-.12,y+.34,z-.04],.02,'#8a5226',{g:G.cyl,ow:.6});b.e([x+.05,y+.08,z],[.13,.12,.13],'#ff4a2a',{g:G.s2,ow:.8,glow:.4});for(const s of[-1,1])b.e([x+.05,y+.08+s*.11,z],[.065,.025,.065],'#ffd24a',{g:G.s1,ow:.5});b.seg([x+.05,y-.04,z],[x+.05,y-.17,z],.03,'#ffb02a',{g:G.cone,ow:.5});
 const h=new B();h.e([0,.02,0],[.09,.06,.05],'#ffd24a',{g:G.s1,glow:.25});for(const s of[-1,1])h.e([s*.11,.05,0],[.07,.07,.045],'#ffd24a',{g:G.s1,glow:.25});onTop(b,S,h,{dy:.02,rz:0})};
ACC.lionh=(b,S,P,v)=>{const h=new B();h.seg([0,0,0],[0,.24,.02],.06,'#ffd24a',{g:G.cone,ow:.7,glow:.2});for(const s of[-1,1]){h.e([s*.17,.02,.04],[.1,.08,.07],'#ff4a3a',{g:G.s1});h.e([s*.17,.02,.1],[.05,.04,.03],'#ffffff',{g:G.s0,ow:0})}for(let i=0;i<5;i++)h.e([(i-2)*.1,-.02,-.08],[.07,.08,.06],i%2?'#ffd24a':'#4ac86a',{g:G.s1,ow:.6});onTop(b,S,h,{dy:0,rz:0});const H=S.H;for(let i=0;i<10;i++){const a=i/10*TAU;b.e([H.c[0]+Math.cos(a)*H.r[0]*1.04,H.c[1]+Math.sin(a)*H.r[1]*1.04,H.c[2]-.06],[.08,.08,.07],i%2?'#ffffff':'#ffd24a',{g:G.s1,ow:.6})}};
const XACC={};
const bell=(b,p,s)=>{const [x,y,z]=p;b.e([x,y,z],[.085*s,.08*s,.075*s],'#ffc83a',{g:G.s2,ow:.8,glow:.22});b.add(TOR(.07*s,.02*s,5,14),M([x,y-.045*s,z],QE(PI/2,0,0),1),'#e8a21a',{ow:.5,glow:.15});
 b.add(TOR(.025*s,.01*s,4,10),M([x,y+.085*s,z],null,1),'#e8a21a',{ow:0});b.e([x,y-.03*s,z+.07*s],[.03*s,.012*s,.01*s],'#6a3a12',{g:G.s0,ow:0,keep:true});b.e([x-.03*s,y+.035*s,z+.06*s],[.02*s,.016*s,.01*s],'#fff8d8',{g:G.s0,ow:0,keep:true})};
const holly=(b,p,s)=>{const [x,y,z]=p;for(const sd of[-1,1])b.seg([x,y,z],[x+sd*.15*s,y+.05*s,z+.02*s],.06*s,'#2f9a4a',{g:G.leaf,flat:.3,up:[0,1,.4],ow:.7});
 [[-.03,.02],[.03,.02],[0,.055]].forEach(([dx,dy])=>b.e([x+dx*s,y+dy*s,z+.03*s],[.035*s,.035*s,.035*s],'#e8302a',{g:G.s1,ow:.6,glow:.15}))};
XACC[0]=(b,S,P,v)=>{ // 鈴鐺小熊：紅綠白條紋圍巾＋胸前金鈴鐺＋耳邊冬青
 const N=S.neck,stripe=p=>{const a=Math.atan2(p.x,p.z);return col(Math.sin(a*9)>0?'#2fa85a':'#ffffff')};
 b.add(TOR(N.r+.01,.075,7,26),M([0,N.y,N.z],QE(PI/2+.12,0,0),1),stripe,{ow:.8});
 b.seg([.16,N.y-.02,N.z+N.r*.85],[.24,N.y-.27,N.z+N.r+.05],.085,p=>col(Math.sin(p.y*40)>0?'#2fa85a':'#ffffff'),{g:G.leaf,flat:.4,up:[0,0,1],ow:.8});
 for(let i=0;i<3;i++)b.e([.21+i*.025,N.y-.3,N.z+N.r+.06],[.022,.03,.02],'#ffffff',{g:G.s0,ow:0});
 bell(b,[0,N.y-.1,N.z+N.r+.06],1.15);
 holly(b,[-.27,S.top-.06,.02],1)};
XACC[1]=(b,S,P,v)=>{ // 雪花精靈：頭頂大雪花（漂浮）＋冰晶刺＋身上冰晶閃光
 const tp=topOf(S);K.addSub(b,K.snowflake(),[0,tp[1]+.32,-.02],QE(-.18,0,.12),.27,'#8fd6ff',{ow:.7,glow:.22});
 b.e([0,tp[1]+.32,.0],[.06,.06,.035],'#ffffff',{g:G.s1,ow:.5,glow:.7});
 const R=rng(v.id*5+1);[[-.4,.74,.06,.085],[.4,.74,.06,.085],[-.46,.5,-.1,.1],[.46,.48,-.12,.09],[-.2,.86,-.22,.08],[.24,.84,-.24,.075],[0,.72,-.44,.1]].forEach(([x,y,z,r])=>{const d=V(x,y-.46,z).normalize();
  b.seg([x*.92,y*.97,z*.92],[x+d.x*r*1.6,y+d.y*r*1.6,z+d.z*r*1.6],r*.75,'#7fcfff',{g:G.oct,ow:.6,glow:.25,hs:.15})});
 scatter(b,[S.H],8,R,h=>b.dAt(h.p,h.n,.05,.05,.03,'#8fd6ff',{g:G.star4,lift:.008,glow:.3,roll:R()*3}),{face:S.H});
 for(const sd of[-1,1]){const h=b.hit([S.H],sd*.62,-.08);b.dAt(h.p,h.n,.06,.04,.02,'#9fd8ff',{keep:true,lift:.005})}};
XACC[2]=(b,S,P,v)=>{ // 禮物盒小貓：頭上綠色禮物盒帽＋金緞帶＋紅蝴蝶結
 const h=new B();h.add(G.box,M([0,.15,0],null,[.4,.28,.4]),'#2fa85a',{hs:.12});
 h.add(G.box,M([0,.15,0],null,[.12,.29,.43]),'#ffd23f',{ow:0,glow:.15});h.add(G.box,M([0,.15,0],null,[.43,.29,.12]),'#ffd23f',{ow:0,glow:.15});
 h.add(G.box,M([0,.31,0],null,[.43,.05,.43]),'#3fbf6a',{ow:.6});
 for(const sd of[-1,1]){h.add(TOR(.08,.032,5,14),M([sd*.08,.38,0],QE(0,0,sd*.5),[1.3,.9,1]),'#e8302a',{ow:.7});h.seg([sd*.03,.34,.02],[sd*.22,.3,.1],.05,'#e8302a',{g:G.leaf,flat:.3,up:[0,1,0],ow:.6})}
 h.e([0,.36,.02],[.045,.04,.04],'#ff5a4a',{g:G.s1,ow:.6});
 for(let i=0;i<4;i++){const a=i/4*TAU+PI/4;h.dec([{c:[0,.15,0],r:[.21,.15,.21]}],a,.2,.03,.03,.02,'#ffffff',{g:G.star4,lift:.01})}
 onTop(b,S,h,{rz:-.18,dy:-.03,rx:-.05});
 const N=S.neck;b.add(TOR(N.r*.98,.035,5,22),M([0,N.y,N.z],QE(PI/2+.12,0,0),1),'#e8302a',{ow:.6});bell(b,[0,N.y-.07,N.z+N.r+.03],.7)};
XACC[3]=(b,S,P,v)=>{ // 星光聖誕龍：頭頂金星（像樹頂星）＋身上一圈彩燈串
 const tp=topOf(S),h=new B();h.seg([0,-.02,0],[0,.12,0],.025,'#c8901a',{g:G.cyl,ow:.5});h.add(G.star,M([0,.27,0],QE(0,0,0),.17),'#ffd23f',{ow:1,hs:.12,glow:.6});
 h.add(G.star4,M([0,.27,.06],QE(0,0,PI/4),.06),'#ffffff',{ow:0,glow:.9,keep:true});onTop(b,S,h,{rz:.04,rx:-.08,dy:-.06});
 const E=S.body||S.H,c=E.c,r=E.r,LC=['#ff3b3b','#ffd23f','#3a8aff','#ffffff','#ff7ad0'],n=11;let prev=null;
 for(let i=0;i<=n;i++){const a=i/n*TAU*1.15-.3,y=c[1]+r[1]*(.55-.85*i/n),k=Math.sqrt(Math.max(.05,1-((y-c[1])/r[1])**2))*1.06;const p=[c[0]+Math.sin(a)*r[0]*k,y,c[2]+Math.cos(a)*r[2]*k];
  if(prev)b.seg(prev,p,.012,'#2a5a32',{g:G.cyl,ow:0});prev=p;
  if(i<n){b.e([p[0],p[1]-.035,p[2]],[.036,.048,.036],LC[i%LC.length],{g:G.s0,ow:.5,glow:.75,keep:true})}}
 for(let i=0;i<3;i++){const h2=b.hit([S.H],(i-1)*.9+PI,.5);b.dAt(h2.p,h2.n,.04,.04,.02,'#fff6c0',{g:G.star4,lift:.006,glow:.5})}};
/* ================= 註冊 90 隻 ================= */
/* 面數預算：超過就把小零件的球換成低段數版（臉部貼花不動），保證 LOD0 < 6000 三角面（含描邊） */
function tcount(b){let t=0;for(const p of b.P){const g=p.g,ic=g.index?g.index.count:g.attributes.position.count;t+=ic/3*(p.ow>0?2:1)}return t}
function pscale(p){const e=p.m.elements;return Math.max(Math.hypot(e[0],e[1],e[2]),Math.hypot(e[4],e[5],e[6]),Math.hypot(e[8],e[9],e[10]))}
function budget(b,max){if(tcount(b)<=max)return;
 const steps=[[G.s2,G.s1,.13],[G.s1,G.s0,.06],[G.s3,G.s2,.34],[G.s2,G.s1,.2],[G.s1,G.s0,.09],[G.s3,G.s2,.45],[G.s2,G.s1,.3]];
 for(const[a,c,lim]of steps){for(const p of b.P)if(p.g===a&&!p.keep&&pscale(p)<lim)p.g=c;if(tcount(b)<=max)return}
 for(const p of b.P){if(p.keep)continue;if(p.g===G.leaf)p.g=X.leafL;else if(p.g===G.horn)p.g=X.hornL;else if(p.g.type==='TorusGeometry'){const q=p.g.parameters;p.g=TOR(q.radius,q.tube,Math.max(3,q.radialSegments-2),Math.max(10,Math.round(q.tubularSegments*.65)))}}if(tcount(b)<=max)return;
 for(const p of b.P)if(!p.keep&&p.ow>0&&pscale(p)<.1)p.ow=0}
function build(b,P,id){const v=vary(id),F=flags(P.n||'');const fn=A[P.a]||A.slime;const S=fn(b,P,v,F);const xi=P.xmas&&SE.XPID0!=null?id-SE.XPID0:-1;const af=XACC[xi]||ACC[P.acc]||ACC.none;af(b,S,P,v,F);budget(b,5600);return S}
for(let id=36;id<SE.PETS.length;id++){const P0=SE.PETS[id];if(!P0||!P0.a)continue;
 PB[id]=(b,P)=>{build(b,P&&P.a?P:P0,id)};
 if(P0.acc==='key'&&PX)PX[id]=mut=>{const b=new B();const kc='#ffc531';b.seg([0,0,0],[0,0,.26],.035,kc,{g:G.cyl,ow:.7});
  for(const sd of[-1,1])b.add(TOR(.13,.04,5,14),new T.Matrix4().compose(V(sd*.15,0,.3),QE(0,PI/2,0),V(1,1,1)),kc,{ow:.7,glow:.15});
  b.e([0,0,.3],[.05,.05,.05],kc,{g:G.s1});return[{geo:b.build(mut),pos:[0,.58,-.34],rot:[.6,PI,0],spin:2}]};
}
SE.items._gen={A,ACC,vary,flags};
})();
