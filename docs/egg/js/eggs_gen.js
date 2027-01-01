/* 偷蛋小英雄 3D — eggs_gen.js（R5）：30 種新主題蛋 EB[12..41] ＋「有特效的蛋」提示
   - 用 SE.items._kit 註冊 EB[SE.KINDS 12–41]；稀有度光環、突變（金色/彩虹）、LOD、合併成 1 個 Mesh 都沿用 items.js 的 eggGeo。
   - 模型單位：蛋殼高 1（底部抬高 EGGLIFT）、半徑約 0.4；頂飾到 ~1.3，底座在 r 0.3~0.5、y<0.35。每顆（含描邊）< 7000 三角面。
   - 特效提示：K.fxHint(eggObj, fxId) 在蛋外圍加一圈依 SE.FXTC[等級] 顏色的閃爍光暈（加法 Sprite）＋依特效顏色的旋轉閃光點（Points）。
     本檔包住 SE.items.makeEgg：egg.fx>0 的蛋第一次 update(dt>0) 時自動加上（縮圖只 update(0) 一次，不會畫進縮圖快取），舊蛋 0–11 也生效。
   - 果凍蛋另外有 Q 彈晃動。 */
(function(){
const SE=window.SE;if(!SE||!SE.items||!SE.items._kit)return;
const T=THREE,K=SE.items._kit;
const {G,EB,V,QE,PI,TAU,rng,lerpC,basis,flower,eggSurf,leafRing,EGGLIFT:L,SHELLR,SHELLF,cloudRing,ringStack}=K;
const KI=k=>SE.KINDS.indexOf(k);

/* ---------- 小工具 ---------- */
const C_={};const c_=h=>C_[h]||(C_[h]=new T.Color(h));
const mix=(a,b,t)=>lerpC(c_(a),c_(b),t);
const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const TR=y=>new T.Matrix4().makeTranslation(0,y,0);
const eggR=f=>.4*Math.sin(f)*(1+.13*Math.cos(f)),eggY=f=>.5*(1-Math.cos(f));
const fy=y=>Math.acos(1-2*Math.max(0,Math.min(1,y)));
const rOf=y=>eggR(fy(y));
function on(y,th){const s=eggSurf(fy(y),th);s.p.y+=L;return s}
function dec(b,y,th,sx,sy,sz,c,o){const s=on(y,th);return b.dAt(s.p,s.n,sx,sy,sz,c,o)}
// 較細的蛋殼（漸層/條紋用）：18 環 × 32 段
function mkShell(n,seg){const pts=[];for(let i=0;i<=n;i++){const f=PI*i/n;pts.push(new T.Vector2(Math.max(1e-3,eggR(f)),eggY(f)))}const g=new T.LatheGeometry(pts,seg);g.computeVertexNormals();return g}
const SHM=mkShell(18,32);
const SHELL=K.SHELL;
function shell(b,fn,o,g){b.add(g||SHM,TR(L),p=>fn(p.y-L,Math.atan2(p.x,p.z),p),o)}
// 蛋殼分段（俐落色帶/拼布）：y0..y1、方位 ph0..ph0+phl
const BC={};
function bandGeo(y0,y1,ph0,phl,seg){const k=[y0,y1,ph0,phl,seg].join();if(BC[k])return BC[k];const f0=fy(y0),f1=fy(y1),n=Math.max(2,Math.ceil((f1-f0)/(PI/16)));
 const pts=[];for(let i=0;i<=n;i++){const f=f0+(f1-f0)*i/n;pts.push(new T.Vector2(Math.max(1e-3,eggR(f)),eggY(f)))}
 const g=new T.LatheGeometry(pts,seg||24,ph0||0,phl==null?TAU:phl);g.computeVertexNormals();return BC[k]=g}
function band(b,y0,y1,c,o,ph0,phl,seg){b.add(bandGeo(y0,y1,ph0,phl,seg),TR(L),c,o)}
function hring(b,y,r,tb,c,o,tilt,rs,ts){b.add(G.torus(r,tb,rs||5,ts||28),new T.Matrix4().compose(V(0,y,0),QE(PI/2+(tilt||0),0,0),V(1,1,1)),c,o)}
function qN(n,up){return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(0,0,0),n.clone().negate(),up||V(0,1,0)))}
// 貼在殼上的小花（花瓣扁片）
function decFlower(b,y,th,sz,k,pc,cc,rot,o){const s=on(y,th),q=qN(s.n);o=o||{};
 for(let i=0;i<k;i++){const a=i/k*TAU+(rot||0);const off=V(Math.cos(a),Math.sin(a),0).applyQuaternion(q).multiplyScalar(sz*.5);
  b.dAt(s.p.clone().add(off),s.n,sz*(o.w||.34),sz*(o.l||.5),.02,Array.isArray(pc)?pc[i%pc.length]:pc,{lift:.004+i*.0006,roll:a-PI/2,g:o.g||G.s0})}
 if(cc)b.dAt(s.p,s.n,sz*.22,sz*.22,.02,cc,{lift:.01,g:G.s0})}
// 立體葉片扇（楓葉、花）：中心 P、法線 up、主葉朝 dir
function fan(b,P,up,dir,lens,angs,r,c,o){o=o||{};const u=V(...up).normalize(),d0=V(...dir).normalize();
 lens.forEach((ln,i)=>{const d=d0.clone().applyAxisAngle(u,angs[i]);b.seg(P,[P[0]+d.x*ln,P[1]+d.y*ln,P[2]+d.z*ln],r*(o.rk?o.rk[i]:1),Array.isArray(c)?c[i%c.length]:c,{g:o.g||X.leafL,flat:o.flat||.22,up:[u.x,u.y,u.z],ow:o.ow??.6,glow:o.glow||0})})}
function rocks(b,n,r0,cols,seed,sz){const R=rng(seed);for(let i=0;i<n;i++){const a=i/n*TAU+R()*.4,r=r0+R()*.06,s=(sz||.12)*(.8+R()*.5);b.e([Math.sin(a)*r,s*.45,Math.cos(a)*r],[s,s*.75,s*.9],cols[i%cols.length],{g:G.s0,ow:.8,rot:[R(),a,R()*.5]})}}
function tufts(b,n,r0,c1,c2,h,seed){const R=rng(seed);for(let i=0;i<n;i++){const a=i/n*TAU+R()*.3,r=r0+R()*.05,x=Math.sin(a)*r,z=Math.cos(a)*r;
 for(let k=-1;k<=1;k++){const tw=k*.35+R()*.2;b.seg([x,.02,z],[x*1.08+Math.cos(a)*tw*.12,(h||.24)*(1-.25*Math.abs(k))+R()*.05,z*1.08-Math.sin(a)*tw*.12],.03,k?c1:c2,{g:X.leafL,flat:.3,up:[x,0,z],ow:0})}}}
// 額外幾何
const X={};
X.cres=new T.TorusGeometry(1,.34,6,14,PI*1.25);                // 彎月
X.smile=new T.TorusGeometry(1,.26,4,10,PI);                     // 笑嘴
X.tri=(()=>{const s=new T.Shape();s.moveTo(0,1);s.lineTo(-.9,-.6);s.lineTo(.9,-.6);s.closePath();const g=new T.ExtrudeGeometry(s,{depth:.3,bevelEnabled:false});g.translate(0,0,-.15);g.computeVertexNormals();return g})();
X.pyr=(()=>{const g=new T.ConeGeometry(1,1,4,1);g.translate(0,.5,0);return g})();
X.box=G.box;
X.leafL=K.lathe(t=>Math.pow(Math.sin(PI*Math.pow(t,.75)),.9),5,6);   // 省面數葉片
X.s1b=new T.SphereGeometry(1,8,5);

/* ================= 30 顆新蛋 ================= */
const D={};
D.mushroom=b=>{ // 蘑菇森林：奶油殼＋紅白點蘑菇蓋＋小蘑菇草地
 shell(b,(y)=>mix('#f2dcb4','#fff6e4',y*1.3),null,SHELL);
 const R=rng(1201);for(let i=0;i<7;i++)dec(b,.15+R()*.45,R()*TAU,.03+R()*.02,.03+R()*.02,.02,'#e6c290',{lift:.003});
 const cap={c:[0,.88+L,0],r:[.45,.25,.45]};
 b.e([0,.83+L,0],[.42,.06,.42],'#f6e2c0',{g:G.s2});
 b.e(cap.c,cap.r,p=>mix('#e2342e','#ff7a5a',(p.y-.83-L)/.3),{g:G.s3});
 for(let i=0;i<8;i++){const top=i===0,h=b.hit([cap],i/7*TAU+.4,top?1.5:(.32+(i%2)*.42));b.dAt(h.p,h.n,top?.1:.07,top?.1:.062,.03,'#fff8ee',{lift:.004,g:G.s1})}
 [[.5,.44,.15,'#ff8a3a'],[2.5,.46,.12,'#e2342e'],[4.3,.45,.13,'#ffcf3a']].forEach(([a,r,s,c])=>{const x=Math.sin(a)*r,z=Math.cos(a)*r;b.seg([x,0,z],[x,s*1.1,z],s*.32,'#fff0d8',{g:G.cyl,ow:.7});b.e([x,s*1.12,z],[s*.75,s*.48,s*.75],c,{g:G.s1,ow:.8});b.e([x+s*.18,s*1.4,z+s*.3],[s*.16,s*.1,s*.16],'#ffffff',{g:G.s0,ow:0})});
 leafRing(b,7,'#7cc46a','#5aa84a');
 for(let i=0;i<9;i++){const a=i/9*TAU;b.e([Math.sin(a)*.34,.05,Math.cos(a)*.34],[.1,.06,.1],i%2?'#8fd07a':'#6cbf5a',{g:G.s0,ow:.6})}};
D.bamboo=b=>{ // 竹林：竹節殼＋竹葉＋竹筍
 const NODES=[.3,.62];
 shell(b,(y,th)=>{let c=mix('#4f9e42','#a6dc78',y*1.1);c.lerp(c_('#8ad06a'),(.5+.5*Math.cos(th*9))*.25);for(const n of NODES){const d=y-n;if(d>-.04&&d<0)c=c_('#3a7f32').clone();else if(d>=0&&d<.05)c.lerp(c_('#e0f8c0'),.45)}return c});
 NODES.forEach(n=>hring(b,n+L,rOf(n)+.004,.022,'#4a9a3a',{ow:.5}));
 b.seg([0,.93+L,0],[0,1.2+L,0],.035,'#6cbf4a',{g:G.cyl,ow:.7});b.e([0,1.2+L,0],[.042,.022,.042],'#3f8a36',{g:G.s0,ow:.6});
 [[.24,1.26,.05,'#7cd05a'],[-.22,1.22,-.03,'#5ab04a'],[.04,1.36,-.14,'#8fe06a'],[-.06,1.3,.16,'#6cc456']].forEach(([x,y,z,c])=>b.seg([0,1.12+L,0],[x,y+L,z],.065,c,{g:X.leafL,flat:.22,up:[0,1,0],ow:.6}));
 [.6,2.7,4.6].forEach((a,i)=>{const x=Math.sin(a)*.44,z=Math.cos(a)*.44,h=.24+i*.04;b.seg([x,0,z],[x,h,z],.08,'#d8bf72',{g:G.cone,ow:.8});b.seg([x,0,z],[x,h*.6,z],.095,'#8aac52',{g:G.cone,ow:.6})});
 leafRing(b,8,'#6cbf5a','#4f9e42')};
D.sakura=b=>{ // 櫻花：粉紅漸層＋櫻花瓣＋開花枝
 shell(b,(y)=>mix('#ffb0cc','#fff2f7',y*1.1),null,SHELL);
 const R=rng(1401);[[.3,.2],[.55,-.7],[.72,.55],[.42,1.5],[.36,-1.8]].forEach(([y,th],i)=>decFlower(b,y,th,.1+R()*.03,5,i%2?'#ffffff':'#ffd6e6','#ff6a9a',R()));
 b.seg([0,.95+L,0],[.15,1.15+L,.02],.035,'#7a4a2a',{ow:.7});b.seg([.06,1.03+L,0],[-.1,1.12+L,.04],.022,'#7a4a2a',{ow:.6});
 flower(b,[.15,1.17+L,.03],5,[.25,1,.35],.14,'#ffc4da','#ff5a8a',{cup:.3,ow:.5});
 flower(b,[-.1,1.13+L,.05],5,[-.3,1,.4],.1,'#ffffff','#ff7aa0',{cup:.3,ow:.5});
 for(let i=0;i<8;i++){const a=i/8*TAU+R()*.3,r=.36+R()*.1;b.e([Math.sin(a)*r,.035,Math.cos(a)*r],[.07,.025,.05],i%3?'#ffc0d6':'#ffffff',{g:G.s0,ow:.6,rot:[0,R()*3,0]})}
 for(let i=0;i<7;i++){const a=i/7*TAU+.2;b.e([Math.sin(a)*.47,.05,Math.cos(a)*.47],[.09,.06,.09],i%2?'#8fd07a':'#6cbf5a',{g:G.s0,ow:.6})}};
D.autumn=b=>{ // 楓葉：紅橘黃漸層＋楓葉圖案＋大楓葉＋橡實＋落葉堆
 shell(b,(y,th)=>y<.5?mix('#c8401f','#ff8a2a',y*2):mix('#ff8a2a','#ffd060',(y-.5)*2),null,SHELL);
 const R=rng(1501);[[.3,.3,'#ffe070'],[.55,-.6,'#a8301a'],[.72,.9,'#ffe070'],[.4,2.2,'#a8301a'],[.62,-2,'#ffe070'],[.25,-1.2,'#ffe070']].forEach(([y,th,c])=>decFlower(b,y,th,.12,5,c,null,R()*.6,{w:.3,l:.62}));
 const A=[0,.95,-.95,2.1,-2.1],LN=[.26,.2,.2,.13,.13];
 fan(b,[0,1.02+L,.02],[0,.35,1],[0,1,0],LN,A,.085,'#e8401f',{flat:.2,ow:.6});
 b.seg([0,.96+L,.02],[0,1.04+L,.02],.012,'#7a3a1a',{g:G.cyl,ow:.5});
 b.e([.2,1.0+L,-.05],[.07,.085,.07],'#c88a4a',{g:G.s1,ow:.8});b.e([.2,1.07+L,-.05],[.08,.045,.08],'#7a4a2a',{g:G.s1,ow:.7});b.seg([.2,1.1+L,-.05],[.22,1.15+L,-.05],.012,'#5a3a1a',{g:G.cyl,ow:.5});
 const LC=['#e8401f','#ff8a2a','#ffc83a','#c8301f','#ffa83a'];
 for(let i=0;i<14;i++){const a=i/14*TAU+R()*.3,r=.36+R()*.1;b.e([Math.sin(a)*r,.04+R()*.05,Math.cos(a)*r],[.1,.025,.07],LC[i%5],{g:G.s1,ow:.6,rot:[R()*.4,R()*3,R()*.4]})}};
D.jungle=b=>{ // 叢林：深淺綠波浪紋＋扶桑花＋香蕉葉
 shell(b,(y,th)=>{const c=mix('#3a9a46','#9ce060',y);const s=Math.sin(y*20+Math.sin(th*3)*1.6);return c.lerp(c_('#256a30'),sm(.55,.85,s)*.85)});
 flower(b,[0,1.01+L,.04],5,[0,1,.35],.2,'#ff3a5a','#ffd23a',{cup:.35,ow:.6,inner:'#ff7a8a'});
 b.seg([0,1.03+L,.06],[.02,1.22+L,.14],.016,'#ffd23a',{g:G.cyl,ow:.5});b.e([.02,1.23+L,.145],[.03,.03,.03],'#ff9a2a',{g:G.s0,ow:.5});
 for(const sd of[-1,1])b.seg([0,1.0+L,0],[sd*.22,1.06+L,-.1],.07,'#2f8a3a',{g:X.leafL,flat:.22,up:[0,1,0],ow:.6});
 for(let i=0;i<6;i++){const a=i/6*TAU+.25,dx=Math.sin(a),dz=Math.cos(a);b.seg([dx*.2,.02,dz*.2],[dx*.66,.4+(i%2)*.08,dz*.66],.16,i%2?'#3fae4a':'#5ac85a',{g:X.leafL,flat:.18,up:[dx,.6,dz],ow:.7})}
 b.seg([.36,.03,.3],[.44,.14,.36],.045,'#ffd84a',{ow:.6});b.seg([.4,.03,.26],[.5,.12,.3],.045,'#ffe46a',{ow:.6})};
D.swamp=b=>{ // 沼澤：青蛙斑點＋頭頂青蛙眼睛＋荷葉蓮花＋香蒲
 shell(b,(y,th)=>{const c=mix('#4a8638','#a8d06a',y*1.1);return c.lerp(c_('#d8eca0'),sm(.6,1,Math.cos(th))*sm(.45,.15,y)*.8)},null,SHELL);
 const R=rng(1701);for(let i=0;i<9;i++){const y=.3+R()*.5,th=(i/9)*TAU+R()*.4;if(Math.abs(Math.sin(th/2))<.18&&y>.72)continue;const r=.04+R()*.03;dec(b,y,th,r*1.35,r*1.25,.02,'#c4dc80',{lift:.003,g:G.s1});dec(b,y,th,r,r*.9,.02,'#2f5a24',{lift:.008,g:G.s1})}
 for(const sd of[-1,1]){const x=sd*.12,y=.98+L;b.e([x,y,.05],[.09,.085,.08],'#78b04a',{g:G.s1,ow:.8});b.e([x,y+.01,.1],[.062,.062,.04],'#ffffff',{g:G.s1,ow:0,keep:true});b.e([x,y+.005,.135],[.032,.036,.012],'#2a1a12',{g:G.s0,ow:0,keep:true});b.e([x-.012,y+.022,.145],[.01,.01,.006],'#ffffff',{g:G.s0,ow:0,keep:true});
  dec(b,.83,sd*.38,.05,.03,.02,'#ff9db2',{lift:.004,keep:true})}
 b.e([0,.02,0],[.56,.03,.56],'#5ab8c0',{g:G.s2,ow:.6});
 [[.8,.44],[3.4,.46]].forEach(([a,r],i)=>{const x=Math.sin(a)*r,z=Math.cos(a)*r;b.e([x,.05,z],[.16,.025,.15],'#5aa84a',{g:G.s1,ow:.7});if(!i)flower(b,[x,.08,z],6,[0,1,0],.08,'#ffb0cc','#ffd84a',{cup:.6,ow:.5})});
 [1.9,2.4,5.2].forEach((a,i)=>{const x=Math.sin(a)*.45,z=Math.cos(a)*.45,h=.42+i*.06;b.seg([x,0,z],[x,h,z],.012,'#5a8a3a',{g:G.cyl,ow:.5});b.e([x,h-.04,z],[.032,.075,.032],'#8a5030',{g:G.s1,ow:.7});b.seg([x,.02,z],[x+.05,h*.7,z+.03],.035,'#6aa848',{g:X.leafL,flat:.25,ow:0})})};
D.canyon=b=>{ // 峽谷：俐落紅岩地層色帶＋羽毛頭帶＋岩石
 const H=[0,.13,.25,.37,.5,.62,.74,.86,1],CC=['#a23e26','#d06a36','#f0a060','#c25230','#f6c890','#e07a40','#b84a2a','#ffd8a8'];
 for(let i=0;i<8;i++)band(b,H[i],H[i+1],CC[i],{ow:1},0,TAU,22);
 hring(b,.8+L,rOf(.8)+.006,.03,'#e8302a',{ow:.7});
 for(let i=0;i<7;i++)dec(b,.8,(i-3)*.42,.026,.026,.03,i%2?'#3ad0c8':'#ffd23a',{lift:.03,g:G.s0});
 for(const sd of[-1,1]){const tc=sd<0?'#e8402a':'#2ab8c8';b.seg([sd*.06,.9+L,-.06],[sd*.3,1.2+L,-.14],.075,p=>p.y>1.11+L?tc:'#fffaf0',{g:X.leafL,flat:.22,up:[0,0,1],ow:.7})}
 b.seg([0,.92+L,-.08],[0,1.24+L,-.16],.07,p=>p.y>1.14+L?'#ffc83a':'#fffaf0',{g:X.leafL,flat:.22,up:[0,0,1],ow:.7});
 rocks(b,8,.4,['#b85a32','#d9824f','#8a3a22'],1801,.13)};
D.savanna=b=>{ // 大草原：長頸鹿斑塊＋金合歡樹＋草叢
 shell(b,(y)=>mix('#eebc50','#fff0b0',y),null,SHELL);
 const R=rng(1901);for(let i=0;i<13;i++){const y=.12+((i*.618)%1)*.78,th=i/13*TAU*2+R()*.3;const r=.06+R()*.035;dec(b,y,th,r,r*(.75+R()*.4),.02,i%3?'#c07a2e':'#a8641e',{lift:.003,g:G.s1,roll:R()*3})}
 b.seg([0,.95+L,0],[.04,1.2+L,0],.028,'#8a5a2a',{g:G.cyl,ow:.6});b.seg([.03,1.12+L,0],[-.08,1.2+L,.02],.018,'#8a5a2a',{g:G.cyl,ow:.5});
 b.e([.04,1.24+L,0],[.27,.065,.22],'#72b03a',{g:G.s2,ow:.8});b.e([.1,1.29+L,-.02],[.15,.05,.12],'#8fd04a',{g:G.s1,ow:.6});b.e([-.1,1.22+L,.02],[.1,.04,.09],'#8fd04a',{g:G.s1,ow:.6});
 tufts(b,10,.4,'#c8c050','#a8b040',.26,1902)};
D.beach=b=>{ // 海灘：沙＋浪花＋海水漸層＋海星貝殼＋椰子樹
 shell(b,(y,th)=>{const w=.3+.03*Math.sin(th*5);return y<w-.035?mix('#efcf8c','#f8e4b0',y*3):y<w+.01?c_('#ffffff'):mix('#2cc4d4','#c8f6ff',(y-w)/.7)});
 const s=on(.42,.75);b.dAt(s.p,s.n,.12,.12,.08,'#ff8a4a',{g:G.star,lift:.025,ow:.7,hs:.12});
 const s2=on(.17,-.6);b.dAt(s2.p,s2.n,.07,.06,.03,'#ffb8c8',{g:G.s1,lift:.01,ow:.6});
 for(let k=-2;k<=2;k++)b.dAt(s2.p.clone().add(V(k*.02,.01,0)),s2.n,.006,.04,.01,'#ff8aa8',{g:G.s0,lift:.035,roll:k*.3});
 const R=rng(2001);for(let i=0;i<6;i++)dec(b,.55+R()*.35,R()*TAU,.02,.02,.02,'#ffffff',{lift:.004,glow:.2});
 const tp=[[0,.96+L,0],[.05,1.08+L,0],[.1,1.2+L,-.01],[.13,1.3+L,-.02]];for(let i=0;i<3;i++)b.seg(tp[i],tp[i+1],.03-i*.004,'#b07a45',{g:G.cyl,ow:.6});
 const top=tp[3];for(let i=0;i<6;i++){const a=i/6*TAU;b.seg(top,[top[0]+Math.sin(a)*.2,top[1]-.07,top[2]+Math.cos(a)*.2],.06,i%2?'#4fc05a':'#6ad06a',{g:X.leafL,flat:.2,up:[0,1,0],ow:.6})}
 b.e([top[0]+.03,top[1]-.04,top[2]+.03],[.032,.032,.032],'#8a5a2a',{g:G.s0,ow:.6});b.e([top[0]-.03,top[1]-.04,top[2]+.02],[.032,.032,.032],'#7a4a22',{g:G.s0,ow:.6});
 b.e([0,.04,0],[.5,.07,.5],'#f6dca0',{g:G.s2,ow:.8});
 b.add(G.star,new T.Matrix4().compose(V(.36,.1,.3),QE(-PI/2+.2,0,.4),V(.07,.07,.05)),'#ff6a8a',{ow:.6,hs:.12});
 b.e([-.38,.09,.26],[.06,.04,.05],'#fff0e0',{g:G.s1,ow:.6});b.e([.1,.08,-.44],[.05,.035,.045],'#ffc8a0',{g:G.s1,ow:.6})};
D.glacier=b=>{ // 冰河：多面冰殼＋霜紋＋雪帽冰柱＋冰塊
 b.add(SHELLF,TR(.5+L),p=>mix('#6ac2e4','#eefaff',(p.y-L)*1.1),{hs:.035});
 const R=rng(2101);for(let i=0;i<7;i++){const s=on(.2+R()*.55,R()*TAU);b.dAt(s.p,s.n,.04,.04,.02,'#ffffff',{g:G.star4,lift:.03,glow:.6,roll:R()*3})}
 b.e([0,.97+L,0],[.22,.1,.22],'#ffffff',{g:G.s2,ow:.8});
 for(let i=0;i<7;i++){const a=i/7*TAU,r=.24;b.e([Math.sin(a)*r,.9+L,Math.cos(a)*r],[.075,.05,.075],'#f6fbff',{g:G.s0,ow:.7})}
 for(let i=0;i<8;i++){const a=i/8*TAU+.2,r=.27,x=Math.sin(a)*r,z=Math.cos(a)*r;b.seg([x,.88+L,z],[x*1.04,(i%2?.7:.76)+L,z*1.04],.032,'#bfefff',{g:G.cone,ow:.6,glow:.25})}
 for(let i=0;i<7;i++){const a=i/7*TAU+R()*.3,r=.42,s=.13+R()*.05;b.e([Math.sin(a)*r,s*.5,Math.cos(a)*r],[s,s,s],i%2?'#a8e4f8':'#d0f2ff',{g:G.box,ow:.8,hs:.12,glow:.12,rot:[R()*.5,a,R()*.5]})}
 b.e([0,.02,0],[.5,.03,.5],'#e8f6ff',{g:G.s2,ow:.6})};
D.aurora=b=>{ // 極光：深藍夜空殼＋發光極光帶＋極光絲帶＋小星＋雪地
 shell(b,(y,th)=>{const base=mix('#16204a','#2c3c7a',y),c=.56+.1*Math.sin(th*2+1)+.05*Math.sin(th*5),a=1-sm(.04,.17,Math.abs(y-c));return base.lerp(mix('#4affb8','#b06aff',.5+.5*Math.sin(th*1.5)),a)},{glow:.2});
 const R=rng(2201);for(let i=0;i<10;i++){const y=i%2?.15+R()*.2:.8+R()*.12;dec(b,y,R()*TAU,.018,.018,.02,'#ffffff',{lift:.004,glow:.7,keep:true})}
 const N=12,pts=[];for(let i=0;i<=N;i++){const a=i/N*TAU,y=.42+.11*Math.sin(a*2+.5),r=rOf(y)+.07;pts.push([Math.sin(a)*r,y+L,Math.cos(a)*r,a])}
 for(let i=0;i<N;i++){const p=pts[i],q=pts[i+1],a=p[3];b.seg(p.slice(0,3),q.slice(0,3),.05,mix('#5affc8','#c08aff',.5+.5*Math.sin(a*2)),{sph:true,g:X.s1b,flat:.22,up:[Math.sin(a),0,Math.cos(a)],ow:.4,glow:.55})}
 b.add(G.star,new T.Matrix4().compose(V(0,1.16+L,0),new T.Quaternion(),V(.085,.085,.085)),'#fff2a0',{hs:.14,glow:.7});
 cloudRing(b,8,.36,'#e4ecff','#ffffff',.135);
 [[.9,.46],[3.9,.46]].forEach(([a,r])=>{const x=Math.sin(a)*r,z=Math.cos(a)*r;b.seg([x,.05,z],[x,.32,z],.08,'#2f7a5a',{g:G.cone,ow:.7});b.seg([x,.18,z],[x,.4,z],.06,'#3f9a6a',{g:G.cone,ow:.6});b.e([x,.38,z],[.03,.02,.03],'#ffffff',{g:G.s0,ow:0})})};
D.storm=b=>{ // 雷雨：灰藍風暴殼＋閃電＋雷雲＋雨滴
 shell(b,(y,th)=>{const c=mix('#6a7cae','#d2def4',y*1.1);return c.lerp(c_('#c8d4ea'),sm(.6,.95,Math.sin(y*9+th*2+Math.sin(th*3)))*.35)});
 [[.45,.5,.09],[.32,-.9,.07],[.6,2.2,.08],[.38,-2.6,.07]].forEach(([y,th,s])=>{const q=on(y,th);b.dAt(q.p,q.n,s,s*1.1,.06,'#ffe14a',{g:G.bolt,lift:.03,ow:.7,hs:.18,glow:.75,roll:-.2})});
 [[0,0,0,.16],[.15,-.03,.02,.12],[-.15,-.03,0,.12],[.06,.08,-.02,.11],[-.07,.07,.04,.1],[0,-.02,.1,.1]].forEach(([x,y,z,r],i)=>b.e([x,1.03+L+y,z],[r,r*.85,r],i%2?'#8892a8':'#a4aec4',{g:G.s1,ow:.8}));
 b.add(G.bolt,new T.Matrix4().compose(V(.12,.94+L,.2),QE(0,0,-.25),V(.075,.075,.075)),'#ffe14a',{glow:.85,ow:.8,hs:.18});
 cloudRing(b,11,.36,'#66708c','#8590aa',.13);
 const R=rng(2301);for(let i=0;i<7;i++){const a=i/7*TAU+.3,r=.5;b.e([Math.sin(a)*r,.18+R()*.15,Math.cos(a)*r],[.022,.045,.022],'#8ad8ff',{g:G.s0,ow:.5,glow:.35})}};
D.moon=b=>{ // 月球：灰白殼＋隕石坑＋彎月＋小旗
 shell(b,(y)=>mix('#b4b9c8','#eef0f6',y*1.1));
 const R=rng(2401);[[.3,.3,.07],[.55,-.4,.06],[.7,.6,.045],[.42,1.6,.065],[.62,-1.6,.05],[.22,-1,.05],[.48,2.7,.06],[.8,-.1,.04]].forEach(([y,th,r])=>{dec(b,y,th,r*1.3,r*1.3,.03,'#dfe2ec',{lift:.006,g:G.s1});dec(b,y,th,r,r,.02,'#9499ac',{lift:.012,g:G.s1})});
 b.add(X.cres,new T.Matrix4().compose(V(-.02,1.15+L,0),QE(0,0,PI*.55),V(.11,.11,.11)),'#ffe46a',{glow:.6,ow:.8});
 b.seg([.1,.98+L,0],[.12,1.24+L,0],.01,'#8a8a9a',{g:G.cyl,ow:.5});b.e([.2,1.2+L,0],[.16,.1,.012],'#ff5a6a',{g:G.box,ow:.7,hs:.15});
 b.e([.2,1.2+L,.012],[.025,.025,.006],'#ffffff',{g:G.star4,ow:0,keep:true});
 rocks(b,8,.4,['#9a9eb0','#c0c4d2','#7e8296'],2402,.11);b.e([0,.02,0],[.5,.03,.5],'#c9cbd6',{g:G.s2,ow:.6})};
D.mars=b=>{ // 火星：紅色沙丘紋＋隕石坑＋小火箭＋紅岩
 shell(b,(y,th)=>mix('#b8482a','#f0904a',y).lerp(c_('#ffb070'),sm(.5,.95,Math.sin(y*14+Math.sin(th*2)*1.2))*.55));
 [[.3,.4,.06],[.55,-.8,.05],[.65,1.9,.045]].forEach(([y,th,r])=>{dec(b,y,th,r*1.3,r*1.3,.03,'#e8905a',{lift:.006,g:G.s1});dec(b,y,th,r,r,.02,'#8a3420',{lift:.012,g:G.s1})});
 const y0=1.24+L;b.e([0,y0,0],[.11,.2,.11],'#ffffff',{g:G.s2,ow:.8});b.seg([0,y0+.13,0],[0,y0+.33,0],.085,'#ff4a3a',{g:G.cone,ow:.8});
 for(let i=0;i<3;i++){const a=i/3*TAU+.5;b.seg([Math.sin(a)*.07,y0-.08,Math.cos(a)*.07],[Math.sin(a)*.2,y0-.2,Math.cos(a)*.2],.06,'#ff4a3a',{g:X.leafL,flat:.25,up:[Math.cos(a),0,-Math.sin(a)],ow:.7})}
 b.e([0,y0+.03,.1],[.05,.05,.025],'#5ac8ff',{g:G.s1,ow:.6,glow:.4});
 b.seg([0,y0-.17,0],[0,y0-.3,0],.06,'#ffb02a',{g:X.leafL,flat:.6,glow:.85,ow:0});
 rocks(b,8,.4,['#a8402a','#d06a3a','#7a2e1e'],2501,.13);b.e([0,.02,0],[.5,.03,.5],'#d87a4a',{g:G.s2,ow:.6})};
D.saturn=b=>{ // 土星：粉彩橫紋＋大星環＋小衛星
 const SC=['#e8cfa0','#d6b488','#f2e2c2','#c8a8e0','#e4cff2'].map(c_);
 shell(b,(y)=>{const t=y*9,i=Math.floor(t),f=sm(.7,1,t-i);return SC[i%5].clone().lerp(SC[(i+1)%5],f)});
 ringStack(b,[0,.52,0],QE(PI/2+.38,0,.18),.68,.034,['#c8a8ff','#ffe8b0','#a8e0ff']);
 b.e([.52,.92+L,.12],[.055,.055,.055],'#ffd0a0',{g:G.s1,ow:.7});b.e([-.54,.24+L,.08],[.045,.045,.045],'#a8d8ff',{g:G.s1,ow:.7});
 b.add(G.star,new T.Matrix4().compose(V(0,1.14+L,0),new T.Quaternion(),V(.08,.08,.08)),'#ffd84a',{hs:.14,glow:.6});
 for(let i=0;i<7;i++){const a=i/7*TAU;b.e([Math.sin(a)*.36,.06,Math.cos(a)*.36],[.12,.08,.12],i%2?'#8a7ab8':'#b0a0d8',{g:G.s0,ow:.8})}};
D.nebula=b=>{ // 星雲：紫粉藍漩渦＋星點＋頂上發光漩渦
 shell(b,(y,th)=>{const s=Math.sin(th*2+y*9);return s>0?mix('#4a2a8a','#ff6ad0',s):mix('#4a2a8a','#6a8aff',-s)},{glow:.3});
 const R=rng(2701);for(let i=0;i<12;i++){const s=on(.12+R()*.8,R()*TAU);b.dAt(s.p,s.n,.025+R()*.02,.025+R()*.02,.02,'#ffffff',{g:i%3?G.star4:G.s0,lift:.006,glow:.8,keep:true,roll:R()*3})}
 const NC=['#ff7ad0','#a07aff','#7ad0ff'];for(let i=0;i<16;i++){const a=i*.62,r=.04+i*.016;b.e([Math.sin(a)*r,1.1+L+Math.cos(a)*r*.25,Math.cos(a)*r],[.022+i*.002,.022+i*.002,.022+i*.002],NC[i%3],{g:G.s0,ow:0,glow:.85})}
 b.e([0,1.1+L,0],[.055,.055,.055],'#ffffff',{g:G.s1,ow:.6,glow:.95});
 cloudRing(b,10,.35,'#4a2a8a','#7a4ac0',.13)};
D.dino=b=>{ // 恐龍：綠殼橘斑＋背上骨板＋蕨類＋骨頭
 shell(b,(y)=>mix('#58aa46','#a6e07a',y*1.1),null,SHELL);
 const R=rng(2801);for(let i=0;i<11;i++){const r=.035+R()*.03;dec(b,.15+R()*.7,i/11*TAU*2+R()*.4,r,r*.85,.02,i%2?'#ffc04a':'#ff9a3a',{lift:.003,g:G.s1})}
 const CR=[[.62,-PI/2],[.79,-PI/2],[.92,-PI/2],[.995,0],[.92,PI/2],[.79,PI/2],[.62,PI/2]];for(let i=0;i<CR.length;i++){const s=on(CR[i][0],CR[i][1]),h=.09+.09*Math.sin((i+.5)/CR.length*PI);const p0=s.p.clone().addScaledVector(s.n,-.02),p1=s.p.clone().addScaledVector(s.n,h);
  b.seg([p0.x,p0.y,p0.z],[p1.x,p1.y,p1.z],.08+.025*Math.sin((i+.5)/CR.length*PI),i%2?'#ff9a3a':'#ffb84a',{g:X.leafL,flat:.22,up:[0,0,1],ow:.7})}
 leafRing(b,8,'#3f8a36','#5ab04a',.28);
 b.seg([.3,.06,.36],[.46,.06,.16],.026,'#fff6e0',{g:G.cyl,ow:.7});[[.3,.36],[.46,.16]].forEach(([x,z])=>{b.e([x-.02,.06,z+.02],[.035,.03,.035],'#fff6e0',{g:G.s0,ow:.6});b.e([x+.02,.06,z-.02],[.035,.03,.035],'#fff6e0',{g:G.s0,ow:.6})});
 rocks(b,4,.44,['#8a8a6a','#a8a080'],2802,.1)};
D.temple=b=>{ // 神殿：大理石殼＋金色飾帶＋寶石＋金頂＋石台
 shell(b,(y,th)=>mix('#eadfc8','#fffaf0',y).lerp(c_('#d8cbb0'),Math.max(0,Math.cos(th*16))*.12));
 [.3,.72].forEach(y=>hring(b,y+L,rOf(y)+.004,.028,'#ffc83a',{ow:.6,glow:.25}));
 [0,1.2,-1.2,PI].forEach((th,i)=>{const s=on(.3,th);b.dAt(s.p,s.n,.035,.045,.035,i%2?'#ff5a8a':'#2ad0c0',{g:G.oct,lift:.04,ow:.6,hs:.14,glow:.4})});
 const s=on(.52,0);b.dAt(s.p,s.n,.08,.08,.03,'#ffc83a',{g:G.s1,lift:.008,ow:.6});b.dAt(s.p,s.n,.05,.06,.04,'#ff4a6a',{g:G.oct,lift:.035,ow:.5,hs:.14,glow:.45});
 b.e([0,.99+L,0],[.14,.07,.14],'#ffc83a',{g:G.s2,glow:.2});b.seg([0,1.03+L,0],[0,1.26+L,0],.06,'#ffc83a',{g:G.cone,ow:.8,glow:.2});b.e([0,1.28+L,0],[.04,.04,.04],'#2ad0c0',{g:G.oct,glow:.5,ow:.6,hs:.14});
 b.add(G.cyl,new T.Matrix4().compose(V(0,0,0),new T.Quaternion(),V(.42,.05,.42)),'#cdbb98',{ow:.8});b.add(G.cyl,new T.Matrix4().compose(V(0,0,0),new T.Quaternion(),V(.34,.11,.34)),'#e6d8b8',{ow:.8});
 for(let i=0;i<4;i++){const a=i/4*TAU+PI/4,x=Math.sin(a)*.4,z=Math.cos(a)*.4;b.add(G.cyl,new T.Matrix4().compose(V(x,0,z),new T.Quaternion(),V(.045,.3,.045)),'#f2e8d0',{ow:.7});b.e([x,.31,z],[.06,.03,.06],'#ffc83a',{g:G.s0,ow:.6})}};
D.pyramid=b=>{ // 金字塔：法老頭巾藍金條紋＋金領圈＋迷你金字塔
 band(b,0,.42,(p)=>mix('#e8c070','#f6dca0',(p.y-L)*2.4),{ow:1},0,TAU,22);
 band(b,.42,.5,'#ffcf3a',{ow:1,glow:.15},0,TAU,22);
 for(let i=0;i<16;i++)band(b,.5,1,i%2?'#ffcf3a':'#2a5ad0',{ow:1,glow:i%2?.12:0},i/16*TAU,TAU/16,2);
 for(let i=0;i<14;i++)dec(b,.4,i/14*TAU,.022,.022,.02,i%2?'#2ad0c0':'#ff5a6a',{lift:.02,g:G.s0});
 const s=on(.62,0);b.dAt(s.p,s.n,.05,.06,.04,'#2a5ad0',{g:G.oct,lift:.03,ow:.6,hs:.14,glow:.3});
 b.seg([0,1.0+L,0],[0,1.16+L,0],.05,'#ffcf3a',{g:G.cone,ow:.8,glow:.2});b.e([0,1.17+L,0],[.04,.04,.04],'#2a5ad0',{g:G.s1,ow:.6,glow:.3});
 b.e([0,.02,0],[.52,.03,.52],'#f2d08a',{g:G.s2,ow:.6});
 for(let i=0;i<4;i++){const a=i/4*TAU+PI/4,x=Math.sin(a)*.45,z=Math.cos(a)*.45;b.add(X.pyr,new T.Matrix4().compose(V(x,0,z),QE(0,a+PI/4,0),V(.12,.2,.12)),'#e8b860',{ow:.8,hs:.12})}};
D.pirate=b=>{ // 海盜灣：藍白水手條紋＋紅頭巾＋可愛骷髏旗＋金幣寶箱
 const H=[0,.13,.26,.39,.52,.65,.78];for(let i=0;i<6;i++)band(b,H[i],H[i+1],i%2?'#fff6ea':'#2a4a8a',{ow:1},0,TAU,22);
 band(b,.78,1,'#e8403a',{ow:1},0,TAU,22);
 const R=rng(3101);for(let i=0;i<8;i++)dec(b,.84+(i%2)*.06,i/8*TAU+R()*.3,.018,.018,.02,'#ffffff',{lift:.004});
 for(const sd of[-1,1])b.seg([sd*.03,.82+L,-.3],[sd*.14,.68+L,-.42],.06,'#e8403a',{g:X.leafL,flat:.3,up:[0,0,1],ow:.7});b.e([0,.84+L,-.31],[.05,.04,.04],'#c8302a',{g:G.s0,ow:.7});
 b.seg([0,.95+L,0],[0,1.44+L,0],.014,'#8a5a2a',{g:G.cyl,ow:.6});b.e([0,1.45+L,0],[.025,.025,.025],'#ffd23a',{g:G.s0,ow:.6});
 const fx=.14,fyy=1.33+L;b.e([fx,fyy,0],[.26,.16,.014],'#2a2a3a',{g:G.box,ow:.8,hs:.12});
 for(const sd of[-1,1])b.e([fx,fyy-.03,.012],[.012,.12,.006],'#ffffff',{g:G.box,ow:0,keep:true,rot:[0,0,sd*.8]});
 b.e([fx,fyy+.012,.014],[.045,.042,.01],'#ffffff',{g:G.s1,ow:0,keep:true});b.e([fx,fyy-.028,.014],[.028,.018,.01],'#ffffff',{g:G.s1,ow:0,keep:true});
 for(const sd of[-1,1])b.e([fx+sd*.016,fyy+.012,.024],[.011,.013,.005],'#2a2a3a',{g:G.s0,ow:0,keep:true});
 for(const sd of[-1,1])b.e([fx+sd*.03,fyy-.004,.022],[.008,.005,.004],'#ff9db2',{g:G.s0,ow:0,keep:true});
 for(let i=0;i<11;i++){const a=i/11*TAU+R()*.3,r=.38+R()*.08;b.add(G.cyl,new T.Matrix4().compose(V(Math.sin(a)*r,.02+R()*.03,Math.cos(a)*r),QE(R()*.5,0,R()*.5),V(.06,.018,.06)),'#ffcf3a',{ow:.6,glow:.2})}
 const cx=.38,cz=.26;b.e([cx,.07,cz],[.2,.13,.14],'#a8642a',{g:G.box,ow:.8,hs:.1,rot:[0,.6,0]});b.e([cx,.16,cz],[.21,.05,.15],'#c07a3a',{g:G.box,ow:.8,hs:.1,rot:[0,.6,0]});
 b.e([cx,.11,cz],[.03,.035,.155],'#ffcf3a',{g:G.box,ow:0,rot:[0,.6,0]});b.e([cx-.02,.2,cz-.02],[.05,.02,.05],'#ffe46a',{g:G.s0,ow:.5,glow:.4})};
D.haunted=b=>{ // 幽靈城堡：紫色夜殼＋蝙蝠翅膀＋頭頂小幽靈＋蠟燭
 shell(b,(y)=>mix('#5a3a9a','#b89ae8',y*1.1),{glow:.12},SHELL);// R5 AD：提亮，在深紫地面上看得出蛋形
 const R=rng(3201);for(let i=0;i<9;i++){const s=on(.15+R()*.75,R()*TAU);b.dAt(s.p,s.n,.025,.025,.02,'#c8ff7a',{g:G.star4,lift:.006,glow:.7,keep:true,roll:R()*3})}
 for(const sd of[-1,1]){for(let k=0;k<3;k++){b.seg([sd*.32,.62+L,-.04],[sd*(.66-k*.06),.86+L-k*.13,-.1-k*.02],.1-k*.012,k%2?'#4a3468':'#33244e',{g:X.leafL,flat:.18,up:[0,0,1],ow:.8})}
  b.seg([sd*.33,.66+L,-.04],[sd*.48,.96+L,-.08],.02,'#33244e',{g:G.horn,ow:.6})}
 const gy=1.12+L;b.e([0,gy,0],[.13,.15,.12],'#f8f6ff',{g:G.s2,glow:.15});b.seg([0,gy-.08,-.02],[.08,gy-.2,-.08],.07,'#f8f6ff',{g:G.horn,ow:.8,glow:.15});
 for(const sd of[-1,1]){b.e([sd*.13,gy-.04,.02],[.04,.025,.03],'#f8f6ff',{g:G.s0,ow:.7,rot:[0,0,-sd*.6]});b.e([sd*.045,gy+.02,.11],[.02,.028,.01],'#2a1a3a',{g:G.s0,ow:0,keep:true});b.e([sd*.07,gy-.02,.105],[.02,.012,.006],'#ff9db2',{g:G.s0,ow:0,keep:true})}
 b.e([0,gy-.035,.115],[.016,.018,.006],'#4a2a3a',{g:G.s0,ow:0,keep:true});
 cloudRing(b,10,.36,'#3e3060','#55447a',.12);
 [.7,2.9,4.9].forEach((a,i)=>{const x=Math.sin(a)*.46,z=Math.cos(a)*.46,h=.14+i*.04;b.add(G.cyl,new T.Matrix4().compose(V(x,0,z),new T.Quaternion(),V(.035,h,.035)),'#fff0d0',{ow:.7});b.seg([x,h+.01,z],[x,h+.1,z],.03,'#ffb02a',{g:X.leafL,flat:.6,glow:.85,ow:0})})};
D.pumpkin=b=>{ // 南瓜田：橘色南瓜稜紋＋發光笑臉＋南瓜蒂藤蔓＋稻草
 b.add(SHELLR,TR(L),p=>{const th=Math.atan2(p.x,p.z),y=p.y-L;return mix('#c8541a','#ff9a2a',.5+.5*Math.cos(th*10)).lerp(c_('#ffb84a'),y*.35)});
 for(const sd of[-1,1]){const s=on(.6,sd*.24);b.dAt(s.p,s.n,.075,.075,.04,'#6a2a0a',{g:X.tri,lift:.012,ow:0});b.dAt(s.p,s.n,.05,.05,.04,'#ffe04a',{g:X.tri,lift:.02,ow:0,glow:.9})}
 const sm2=on(.4,0);b.dAt(sm2.p,sm2.n,.12,.12,.06,'#6a2a0a',{g:X.smile,lift:.01,roll:PI,ow:0});b.dAt(sm2.p,sm2.n,.11,.1,.05,'#ffe04a',{g:X.smile,lift:.02,roll:PI,ow:0,glow:.9});
 b.seg([0,.97+L,0],[.04,1.16+L,0],.05,'#6a7a2a',{g:G.cyl,ow:.8});b.e([.04,1.16+L,0],[.055,.03,.055],'#5a6a22',{g:G.s0,ow:.6});
 b.seg([.02,1.03+L,0],[.24,1.08+L,.06],.09,'#4f9a3a',{g:X.leafL,flat:.22,up:[0,1,0],ow:.7});
 let pv=[-.02,1.02+L,0];for(let i=1;i<7;i++){const a=i*.9,r=.04+i*.012;const p=[-.08-Math.cos(a)*r*.6,1.02+L+i*.022,Math.sin(a)*r];b.seg(pv,p,.012,'#5aa83a',{sph:true,ow:.5});pv=p}
 b.add(G.torus(.42,.06,5,24),new T.Matrix4().compose(V(0,.05,0),QE(PI/2,0,0),V(1,1,.7)),'#f0d070',{ow:.8});
 const R=rng(3301);for(let i=0;i<10;i++){const a=R()*TAU,r=.4+R()*.08,d=V(Math.cos(a),0,-Math.sin(a)).multiplyScalar(.1);b.seg([Math.sin(a)*r-d.x,.07,Math.cos(a)*r-d.z],[Math.sin(a)*r+d.x,.1,Math.cos(a)*r+d.z],.012,i%2?'#ffe08a':'#e8c060',{g:G.cyl,ow:0})}};
D.xmas=b=>{ // 聖誕：綠殼＋彩球＋金色彩帶＋聖誕帽＋禮物雪地
 shell(b,(y)=>mix('#24804a','#58c46a',y),null,SHELL);
 const OC=['#ff3a4a','#ffd23a','#3a8aff','#ffffff','#ff7ad0'];const R=rng(3401);
 [[.25,.3],[.45,-.6],[.62,.7],[.35,1.8],[.55,-1.9],[.3,-1.1],[.68,2.6]].forEach(([y,th],i)=>{const s=on(y,th);b.dAt(s.p,s.n,.045,.045,.045,OC[i%5],{g:G.s1,lift:.035,ow:.6,glow:.2});b.dAt(s.p.clone().add(V(-.012,.014,0)),s.n,.012,.012,.01,'#ffffff',{g:G.s0,lift:.072,keep:true})});
 for(let i=0;i<26;i++){const y=.14+i*.027,th=y*TAU*1.6;dec(b,y,th,.022,.022,.02,'#ffd84a',{lift:.012,glow:.3})}
 hring(b,.86+L,rOf(.86)+.03,.055,'#ffffff',{ow:.8});
 b.seg([0,.87+L,0],[.12,1.32+L,-.05],.23,'#e8302a',{g:G.cone,ow:.8});b.e([.125,1.33+L,-.05],[.065,.065,.065],'#ffffff',{g:G.s1,ow:.7});
 b.e([0,.02,0],[.5,.04,.5],'#f6faff',{g:G.s2,ow:.6});
 [[.6,.44,.13,'#ff3a4a','#ffd23a'],[2.6,.45,.11,'#3a8aff','#ffffff'],[4.4,.44,.12,'#ffd23a','#ff3a4a']].forEach(([a,r,s,c,rb])=>{const x=Math.sin(a)*r,z=Math.cos(a)*r,q=[0,a,0];
  b.e([x,s*.5,z],[s,s,s],c,{g:G.box,ow:.8,hs:.12,rot:q});b.e([x,s*.5,z],[s*1.02,s*1.02,s*.22],rb,{g:G.box,ow:0,rot:q});b.e([x,s*.5,z],[s*.22,s*1.02,s*1.02],rb,{g:G.box,ow:0,rot:q});
  for(const sd of[-1,1])b.e([x+Math.cos(a)*sd*s*.18,s*1.05,z-Math.sin(a)*sd*s*.18],[s*.2,s*.12,s*.12],rb,{g:G.s0,ow:.6,rot:q})})};
D.toy=b=>{ // 玩具工廠：彩色拼布殼＋縫線＋發條鑰匙＋積木
 const PC=['#ff6a6a','#ffd23a','#5ac8ff','#7ad87a','#ff9ad0','#b08aff'],Y=[0,.27,.52,.76,1];
 for(let j=0;j<4;j++)for(let i=0;i<6;i++)band(b,Y[j],Y[j+1],PC[(i+j*2)%6],{ow:1},(i+(j%2)*.5)/6*TAU,TAU/6,4);
 for(let j=1;j<4;j++)for(let i=0;i<14;i++)dec(b,Y[j],i/14*TAU,.008,.022,.01,'#ffffff',{lift:.004,roll:PI/2,keep:true});
 const s=on(.55,PI*.8),n=s.n,e0=s.p.clone(),e1=s.p.clone().addScaledVector(n,.16);b.seg([e0.x,e0.y,e0.z],[e1.x,e1.y,e1.z],.025,'#ffc83a',{g:G.cyl,ow:.7});
 const q=basis(n,V(-n.z,0,n.x));const ax=V(1,0,0).applyQuaternion(q);
 for(const sd of[-1,1]){const c=e1.clone().addScaledVector(n,.03).addScaledVector(ax,sd*.06);b.add(G.torus(.055,.022,5,14),new T.Matrix4().compose(c,q,V(1,1,1)),'#ffc83a',{ow:.7,glow:.15})}
 b.e([e1.x,e1.y,e1.z],[.035,.035,.035],'#e8a82a',{g:G.s0,ow:.6});
 const R=rng(3501);for(let i=0;i<6;i++){const a=i/6*TAU+.3,r=.44,sz=.12+R()*.04;b.e([Math.sin(a)*r,sz*.5,Math.cos(a)*r],[sz,sz,sz],PC[i],{g:G.box,ow:.8,hs:.12,rot:[0,a+R(),0]});b.e([Math.sin(a)*r,sz+.01,Math.cos(a)*r],[sz*.22,.02,sz*.22],PC[(i+3)%6],{g:G.cyl,ow:.5})}};
D.music=b=>{ // 音樂王國：薰衣草殼＋五線譜＋音符＋大金音符＋鋼琴鍵
 shell(b,(y)=>mix('#b490ff','#f2eaff',y*1.1));
 for(let i=0;i<5;i++){const y=.4+i*.045;b.add(G.torus(rOf(y)+.003,.006,3,30),new T.Matrix4().compose(V(0,y+L,0),QE(PI/2,0,0),V(1,1,1)),'#5a3a8a',{ow:0})}
 [[.44,.35,'#ff5a9a'],[.53,-.3,'#3a2a6a'],[.49,1.1,'#3a8aff'],[.58,-1.2,'#ff8a2a'],[.42,2.2,'#3a2a6a']].forEach(([y,th,c])=>{const s=on(y,th),up=V(0,1,0).addScaledVector(s.n,-s.n.y).normalize(),sd=V().crossVectors(up,s.n).normalize();
  b.dAt(s.p,s.n,.035,.026,.02,c,{g:G.s1,lift:.008,roll:.4});const a=s.p.clone().addScaledVector(sd,-.03).addScaledVector(s.n,.012),e=a.clone().addScaledVector(up,.12);b.seg([a.x,a.y,a.z],[e.x,e.y,e.z],.008,c,{g:G.cyl,ow:0});
  const f=e.clone().addScaledVector(sd,-.05).addScaledVector(up,-.04);b.seg([e.x,e.y,e.z],[f.x,f.y,f.z],.018,c,{g:X.leafL,flat:.3,up:[s.n.x,s.n.y,s.n.z],ow:0})});
 b.e([-.05,1.08+L,.02],[.09,.068,.07],'#ffcf3a',{g:G.s1,rot:[0,0,.4],glow:.3,ow:.8});b.seg([.03,1.09+L,.02],[.03,1.36+L,.02],.018,'#ffcf3a',{g:G.cyl,ow:.8,glow:.3});
 b.seg([.03,1.36+L,.02],[.15,1.22+L,.02],.05,'#ffcf3a',{g:X.leafL,flat:.3,up:[0,0,1],ow:.8,glow:.3});
 const PAT=[0,1,0,1,0,0,1,0,1,0,1,0,0,1,0,1,0,0];for(let i=0;i<18;i++){const a=i/18*TAU,blk=PAT[i];const r=blk?.43:.42;b.e([Math.sin(a)*r,blk?.08:.04,Math.cos(a)*r],blk?[.04,.05,.1]:[.065,.04,.14],blk?'#2a2440':'#ffffff',{g:G.box,ow:blk?.6:.8,hs:.1,rot:[0,a,0]})}};
D.dessert=b=>{ // 甜點：蛋糕層色帶＋奶油滴＋鮮奶油櫻桃草莓＋盤子
 band(b,0,.3,(p)=>mix('#6a3a22','#9a5a32',(p.y-L)*3),{ow:1},0,TAU,18);band(b,.3,.36,'#fff6e6',{ow:1},0,TAU,18);
 band(b,.36,.62,'#ff9ab8',{ow:1},0,TAU,18);band(b,.62,.68,'#fff6e6',{ow:1},0,TAU,18);band(b,.68,1,'#ffe6b0',{ow:1},0,TAU,18);
 const R=rng(3701);for(let i=0;i<9;i++){const th=i/9*TAU+.3,len=.08+R()*.1;const a=on(.9,th),e=on(.9-len,th);b.seg([a.p.x,a.p.y,a.p.z],[e.p.x,e.p.y,e.p.z],.04,'#fffaf0',{sph:true,g:G.s0,ow:.6});b.e([e.p.x,e.p.y,e.p.z],[.038,.04,.038],'#fffaf0',{g:G.s0,ow:.6})}
 hring(b,.92+L,rOf(.92)+.01,.045,'#fffaf0',{ow:.6},0,4,22);
 for(let i=0;i<8;i++)dec(b,.49,i/8*TAU+.2,.03,.03,.02,'#ff4a6a',{lift:.004,g:G.s0});
 const ty=1.0+L;[[.16,.06],[.1,.055]].forEach(([r,tb],i)=>b.add(G.torus(r,tb,6,18),new T.Matrix4().compose(V(0,ty+i*.07,0),QE(PI/2,0,i*.6),V(1,1,1)),'#fffaf2',{ow:.7}));
 b.e([0,ty+.14,0],[.05,.05,.05],'#fffaf2',{g:G.s1,ow:.6});b.e([0,ty+.22,0],[.08,.075,.08],'#ff3a5a',{g:G.s1,ow:.8,glow:.12});b.e([-.03,ty+.25,.06],[.02,.018,.01],'#ffffff',{g:G.s0,ow:0,keep:true});b.seg([0,ty+.28,0],[.05,ty+.38,-.02],.012,'#5a8a2a',{g:G.cyl,ow:.6});
 for(let i=0;i<3;i++){const a=i/3*TAU+.5,r=.2;b.e([Math.sin(a)*r,ty-.02,Math.cos(a)*r],[.05,.06,.05],'#ff4a6a',{g:G.s1,ow:.7});b.e([Math.sin(a)*r,ty+.04,Math.cos(a)*r],[.04,.015,.04],'#5ab04a',{g:G.s0,ow:.5})}
 b.add(G.cyl,new T.Matrix4().compose(V(0,0,0),new T.Quaternion(),V(.42,.04,.42)),'#ffffff',{ow:.8});
 for(let i=0;i<10;i++){const a=i/10*TAU;b.e([Math.sin(a)*.42,.035,Math.cos(a)*.42],[.04,.025,.04],'#ffd6e6',{g:G.s0,ow:.5})}};
D.jelly=b=>{ // 果凍：透亮青粉漸層＋光澤＋小泡泡＋奶油櫻桃＋果凍丁（會 Q 彈晃動）
 shell(b,(y,th)=>mix('#2cc0dc','#ff6ac0',y).lerp(c_('#ffffff'),sm(.5,1,Math.cos(th+.6))*sm(.4,.8,y)*.2),{glow:.14});
 const h=on(.74,-.55);b.dAt(h.p,h.n,.12,.055,.02,'#ffffff',{keep:true,lift:.012,roll:.7,g:G.s1});const h2=on(.6,-.75);b.dAt(h2.p,h2.n,.03,.03,.02,'#ffffff',{keep:true,lift:.012,g:G.s0});
 const R=rng(3801);for(let i=0;i<9;i++){const r=.015+R()*.02;dec(b,.12+R()*.6,R()*TAU,r,r,.02,'#e8fcff',{lift:.004,glow:.4,g:G.s0})}
 const ty=.98+L;[[0,0,0,.09],[.06,-.02,.03,.06],[-.06,-.02,.02,.06],[0,.06,0,.05]].forEach(([x,y,z,r])=>b.e([x,ty+y,z],[r,r*.8,r],'#fffaf2',{g:G.s1,ow:.7}));
 b.e([0,ty+.14,0],[.07,.065,.07],'#ff3a5a',{g:G.s1,ow:.8,glow:.15});b.seg([0,ty+.19,0],[.04,ty+.28,-.02],.01,'#5a8a2a',{g:G.cyl,ow:.6});b.seg([.02,ty+.05,.05],[.14,ty+.08,.08],.04,'#5ad06a',{g:X.leafL,flat:.3,ow:.6});
 const JC=['#ff7ab0','#7ae08a','#ffd23a','#7ab8ff','#c08aff','#ff9a4a'];for(let i=0;i<6;i++){const a=i/6*TAU+.4,r=.43,s=.12+R()*.04;b.e([Math.sin(a)*r,s*.5,Math.cos(a)*r],[s,s,s],JC[i],{g:G.box,ow:.8,hs:.12,glow:.25,rot:[0,a+R(),0]})}};
D.zodiac=b=>{ // 星座天宮：深藍星空殼＋金色星座連線＋金彎月＋金星環
 shell(b,(y)=>mix('#2a2a8a','#6a5ad0',y),{glow:.2});// R5 AD：比深藍地面亮一階
 const R=rng(3901);for(let i=0;i<16;i++)dec(b,.08+R()*.86,R()*TAU,.01,.01,.01,'#ffffff',{lift:.004,glow:.6,keep:true});
 const CS=[[[.28,-.6],[.38,-.32],[.33,-.06],[.46,.1],[.56,-.12]],[[.62,.42],[.73,.66],[.8,.48],[.71,.3],[.62,.42]],[[.24,1.55],[.4,1.85],[.5,1.66],[.63,1.92]],[[.3,-1.7],[.45,-2.05],[.6,-1.8],[.5,-1.5]]];
 for(const C of CS){const P=C.map(([y,th])=>on(y,th));for(let i=0;i<P.length-1;i++){const a=P[i].p.clone().addScaledVector(P[i].n,.012),e=P[i+1].p.clone().addScaledVector(P[i+1].n,.012);b.seg([a.x,a.y,a.z],[e.x,e.y,e.z],.008,'#ffe8a0',{sph:true,g:G.s0,ow:0,glow:.7})}
  P.forEach((s,i)=>b.dAt(s.p,s.n,i%2?.03:.042,i%2?.03:.042,.02,'#ffd84a',{g:G.star4,lift:.02,glow:.85,roll:R()}))}
 b.add(X.cres,new T.Matrix4().compose(V(0,1.15+L,0),QE(0,0,PI*.55),V(.11,.11,.11)),'#ffd84a',{glow:.6,ow:.8});
 b.add(G.star,new T.Matrix4().compose(V(.1,1.24+L,0),new T.Quaternion(),V(.04,.04,.04)),'#fff2a0',{glow:.8,hs:.14});
 hring(b,.06,.4,.035,'#ffcf3a',{ow:.6,glow:.3});
 for(let i=0;i<6;i++){const a=i/6*TAU;b.add(G.star,new T.Matrix4().compose(V(Math.sin(a)*.42,.13,Math.cos(a)*.42),QE(0,a,0),V(.05,.05,.04)),'#ffd84a',{ow:.6,hs:.12,glow:.4})}};
D.dragon=b=>{ // 神龍：紅色龍鱗＋金色龍腹＋金龍角＋背刺＋金雲＋火焰龍珠
 shell(b,(y)=>mix('#c82a1c','#ff6a3a',y),null,SHELL);
 for(let j=0;j<5;j++){const y=.18+j*.115;for(let i=0;i<12;i++){const th=(i+(j%2)*.5)/12*TAU-PI;if(Math.abs(th)<.42&&y<.66)continue;if(Math.abs(th)>2.45)continue;dec(b,y,th,.075,.066,.03,(i+j)%2?'#e83a24':'#a8201a',{lift:.004,g:G.s0})}}
 for(let j=0;j<5;j++)dec(b,.2+j*.1,0,.12-j*.008,.042,.025,'#ffcf4a',{lift:.006,g:G.s1});
 for(const sd of[-1,1]){b.seg([sd*.1,.93+L,-.03],[sd*.2,1.15+L,-.1],.045,'#ffd04a',{g:G.horn,ow:.8,glow:.15});b.seg([sd*.15,1.03+L,-.06],[sd*.27,1.08+L,-.03],.028,'#ffd04a',{g:G.horn,ow:.7,glow:.15});}
 for(let i=0;i<5;i++){const s=on(.3+i*.13,PI);b.seg([s.p.x,s.p.y,s.p.z],[s.p.x+s.n.x*.1,s.p.y+s.n.y*.1,s.p.z+s.n.z*.1],.04,'#ffd04a',{g:G.cone,ow:.7})}
 for(let i=0;i<4;i++)b.seg([0,.97+L,-.04],[(i-1.5)*.07,1.13+L,-.15],.05,i%2?'#ff8a2a':'#ffb02a',{g:X.leafL,flat:.4,glow:.4,ow:.6});
 cloudRing(b,7,.37,'#ffd04a','#ffe88a',.155);
 b.e([0,.2,.46],[.07,.07,.07],'#fff0c0',{g:G.s1,ow:.7,glow:.55});for(let i=0;i<3;i++)b.seg([0,.18,.46],[(i-1)*.06,.36,.44],.045,i===1?'#ffb02a':'#ff6a2a',{g:X.leafL,flat:.5,glow:.7,ow:0})};
D.heaven=b=>{ // 神話天堂：白金發光殼＋大天使翅膀＋雙光環＋珍珠飾帶＋雲與金光
 shell(b,(y)=>mix('#ffd77a','#fff8ea',y*1.15),{glow:.03},SHELL);
 hring(b,.45+L,rOf(.45)+.005,.024,'#ffcf3a',{ow:.6,glow:.35});
 for(let i=0;i<8;i++)dec(b,.39,i/8*TAU,.018,.018,.02,'#ffffff',{lift:.018,glow:.4,g:G.s0});
 const s=on(.62,0);b.dAt(s.p,s.n,.065,.065,.04,'#ffcf3a',{g:G.star,lift:.025,ow:.7,hs:.14,glow:.5});
 for(const sd of[-1,1])for(let k=0;k<2;k++)for(let j=0;j<3;j++){const y0=.6+L-k*.06;b.seg([sd*.32,y0,-.06-k*.02],[sd*(.6+k*.1+j*.06),y0+.42-j*.17-k*.06,-.14-k*.04],.11-j*.01-k*.01,k?'#fff4d8':'#ffffff',{g:X.leafL,flat:.22,up:[0,0,1],ow:.7,glow:.12})}
 hring(b,1.22+L,.2,.03,'#ffd23f',{ow:.8,glow:.6},-.25,4,22);
 cloudRing(b,9,.37,'#fff8e8','#ffffff',.155);
 for(let i=0;i<6;i++){const a=i/6*TAU+.2,dx=Math.sin(a),dz=Math.cos(a);b.seg([dx*.36,.1,dz*.36],[dx*.66,.12,dz*.66],.045,'#ffd23f',{g:G.cone,flat:.3,up:[0,1,0],ow:.5,glow:.6})}};

/* R30：機關挑戰關的 12 種蛋 */
D.ballv=b=>{shell(b,y=>mix('#2a56d0','#7aa4ff',y*1.1),{glow:.03},SHELL);
 const c1=on(.62,-.28),c2=on(.62,.28),c3=on(.46,0);[c1,c2,c3].forEach(s=>b.dAt(s.p,s.n,.075,.085,.03,'#16245a',{lift:.006}));
 band(b,.14,.24,'#ffffff');band(b,.17,.21,'#ff5a6a',{});for(let i=0;i<6;i++)dec(b,.3+(i%2)*.5,1.2+i*.7,.04,.04,.02,'#d8e6ff',{lift:.01,g:G.star4,glow:.3});
 [.6,2.2,4.1,5.4].forEach((a,i)=>{const x=Math.sin(a)*.44,z=Math.cos(a)*.44;b.e([x,.12,z],[.075,.13,.075],'#ffffff',{g:G.s1,ow:.8});b.e([x,.29,z],[.05,.06,.05],'#ffffff',{g:G.s1,ow:.7});b.e([x,.23,z],[.045,.018,.045],'#ff4a4a',{g:G.s0,ow:0})});leafRing(b,7,'#7cc46a','#5aa84a')};
D.windmill=b=>{shell(b,y=>mix('#fff0c8','#ffffff',y),null,SHELL);band(b,.12,.22,'#ff7a5a');band(b,.7,.76,'#ff7a5a');dec(b,.3,0,.08,.1,.02,'#a8723c',{lift:.004});
 b.e([0,.92+L,0],[.27,.17,.27],'#ff6a4a',{g:G.s2});const c=on(.6,0);for(let i=0;i<4;i++){const a=i*PI/2+.4,x=Math.cos(a),y=Math.sin(a);b.seg([c.p.x,c.p.y,c.p.z+.08],[c.p.x+x*.42,c.p.y+y*.42,c.p.z+.09],.085,i%2?'#ffd23f':'#7ad0ff',{g:X.leafL,flat:.2,up:[0,0,1],ow:.7})}
 b.e([c.p.x,c.p.y,c.p.z+.1],[.06,.06,.04],'#ffb02a',{g:G.s1,ow:.7});for(let i=0;i<5;i++)decFlower(b,.16,1+i*1.1,.07,5,i%2?'#ffffff':'#ffd23f','#ff9a3a',i);leafRing(b,8,'#a8d86a','#7ab84a')};
D.gatec=b=>{shell(b,(y,th)=>{const r=Math.floor(y*8),k=(th/TAU*9+(r%2)*.5);return Math.abs(k-Math.round(k))<.05||Math.abs(y*8-Math.round(y*8))<.09?c_('#a8744a'):mix(r%2?'#d8986a':'#e4aa7c','#f4cc9c',y*.6)});
 for(let i=0;i<8;i++){const a=i/8*TAU;b.e([Math.sin(a)*.22,.97+L,Math.cos(a)*.22],[.065,.1,.065],'#e8b888',{g:G.s1,ow:.7})}b.e([0,.93+L,0],[.27,.06,.27],'#c8875a',{g:G.s2});
 dec(b,.32,0,.13,.17,.03,'#7a4a2a',{lift:.004});dec(b,.33,.1,.025,.025,.03,'#ffd23f',{lift:.035,glow:.3});b.seg([0,.95+L,0],[0,1.32+L,0],.022,'#8a5a34',{g:G.cyl,ow:.6});b.seg([0,1.27+L,0],[.24,1.24+L,0],.09,'#ff5a4a',{g:X.leafL,flat:.2,up:[0,1,0],ow:.6});leafRing(b,6,'#9ab86a','#7a9a4a')};
D.geyser=b=>{shell(b,y=>mix('#3fc0d8','#e4fcff',y*1.15),{glow:.05},SHELL);for(let i=0;i<9;i++)dec(b,.15+(i*.37%1)*.6,i*2.4,.05-.003*i,.05-.003*i,.03,'#ffffff',{lift:.012,glow:.3});
 for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([0,.9+L,0],[Math.sin(a)*.2,1.16+L,Math.cos(a)*.2],.055,'#a8f0ff',{g:X.leafL,flat:.6,ow:.6,glow:.35});b.e([Math.sin(a)*.24,1.15+L,Math.cos(a)*.24],[.045,.055,.045],'#ffffff',{g:G.s1,ow:.5,glow:.4})}b.seg([0,.9+L,0],[0,1.28+L,0],.07,'#ffffff',{g:X.leafL,glow:.4,ow:.6});cloudRing(b,8,.38,'#ffffff','#e4fcff',.14)};
D.bell=b=>{shell(b,y=>mix('#e8901a','#ffe27a',y*1.1),{glow:.05},SHELL);hring(b,.16+L,rOf(.16)+.02,.045,'#c86a14',{ow:.8});hring(b,.72+L,rOf(.72)+.006,.02,'#fff2b0',{ow:.5,glow:.3});
 const c=on(.5,0);b.dAt(c.p,c.n,.17,.17,.03,'#ffffff',{lift:.008,ow:.8});b.dAt(c.p,c.n,.02,.02,.05,'#5a3a22',{lift:.04});b.seg([c.p.x,c.p.y,c.p.z+.05],[c.p.x,c.p.y+.11,c.p.z+.04],.014,'#5a3a22',{g:G.cyl,ow:0});b.seg([c.p.x,c.p.y,c.p.z+.05],[c.p.x+.08,c.p.y+.02,c.p.z+.04],.014,'#ff5a4a',{g:G.cyl,ow:0});
 b.add(G.torus(.11,.03,6,18),new T.Matrix4().compose(V(0,1.06+L,0),QE(0,0,0),V(1,1,1)),'#c86a14',{ow:.8});for(const s of[-1,1])b.seg([s*.02,.98+L,.08],[s*.24,1.05+L,.1],.1,'#ff5a5a',{g:X.leafL,flat:.35,up:[0,0,1],ow:.7});leafRing(b,7,'#d8a04a','#b87a2a')};
D.carnival=b=>{shell(b,(y,th)=>{const k=Math.floor((th/TAU+1)*10)%2;return c_(k?'#ff5a7a':'#fff8ee').clone()});hring(b,.5+L,rOf(.5)+.01,.03,'#ffd23f',{ow:.6,glow:.25});for(let i=0;i<9;i++)dec(b,.5,i/9*TAU,.035,.035,.03,['#5ac8ff','#7ae07a','#ffd23f'][i%3],{lift:.03,glow:.5,g:G.s1});
 b.seg([0,.92+L,0],[0,1.36+L,0],.17,'#5ac8ff',{g:G.cone});b.e([0,1.36+L,0],[.07,.07,.07],'#ffd23f',{g:G.s1,ow:.7,glow:.4});b.e([0,.93+L,0],[.2,.05,.2],'#ffffff',{g:G.s2});for(let i=0;i<7;i++){const a=i/7*TAU;b.e([Math.sin(a)*.44,.09,Math.cos(a)*.44],[.09,.09,.09],['#ff5a7a','#ffd23f','#5ac8ff','#7ae07a'][i%4],{g:G.s1,ow:.7})}};
D.race=b=>{shell(b,y=>mix('#d8202a','#ff6a5a',y),{glow:.02},SHELL);for(let i=0;i<20;i++)for(let j=0;j<2;j++)if((i+j)%2)band(b,.2+j*.07,.27+j*.07,'#ffffff',{},i/20*TAU,TAU/20,3);else band(b,.2+j*.07,.27+j*.07,'#22222c',{},i/20*TAU,TAU/20,3);
 const c=on(.62,0);b.dAt(c.p,c.n,.13,.13,.02,'#ffffff',{lift:.006,ow:.7});b.dAt(c.p,c.n,.075,.075,.03,'#ffb01f',{g:G.star,lift:.02,hs:.12});b.seg([0,.55+L,-.38],[0,1.06+L,-.52],.13,'#ffd23f',{g:X.leafL,flat:.3,up:[1,0,0],ow:.7});
 for(const x of[-1,1])for(const z of[-1,1]){b.add(G.torus(.085,.045,6,14),new T.Matrix4().compose(V(x*.4,.13,z*.26),QE(0,PI/2,0),V(1,1,1)),'#22222c',{ow:.8});b.e([x*.41,.13,z*.26],[.05,.06,.06],'#e8eef6',{g:G.s1,ow:0})}};
D.typhoon=b=>{shell(b,(y,th)=>mix('#5a7ab0','#e8f2ff',.5+.5*Math.sin(th*2+y*16)));for(let i=0;i<4;i++)hring(b,.25+i*.2+L,rOf(.25+i*.2)+.05,.026,i%2?'#ffffff':'#a8c8f0',{ow:.6},.12*(i%2?1:-1));
 cloudRing(b,8,.38,'#8a9ab8','#c8d4e8',.15);for(let i=0;i<3;i++)b.e([(i-1)*.15,1+L+(i===1?.08:0),0],[.15,.12,.14],'#9aaac8',{g:G.s2});b.add(G.star4,new T.Matrix4().compose(V(0,1.0+L,.18),QE(0,0,.3),V(.1,.13,.05)),'#ffe14a',{glow:.6,hs:.1})};
D.bubble=b=>{shell(b,y=>mix('#2a6ad0','#a8f0ff',y*1.1),{glow:.1},SHELL);const R=rng(5001);for(let i=0;i<10;i++){const s=on(.14+R()*.66,R()*TAU),r=.04+R()*.05;b.e([s.p.x+s.n.x*r*.6,s.p.y+s.n.y*r*.6,s.p.z+s.n.z*r*.6],[r,r,r],i%3?'#d8fbff':'#ffc0ea',{g:G.s1,ow:.5,glow:.35});}
 b.e([0,1.08+L,0],[.17,.17,.17],'#c8f6ff',{g:G.s2,glow:.3});b.e([-.05,1.14+L,.13],[.04,.03,.02],'#ffffff',{g:G.s0,ow:0,glow:.8});b.e([.16,1.22+L,0],[.06,.06,.06],'#ffc0ea',{g:G.s1,glow:.3});for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([Math.sin(a)*.4,0,Math.cos(a)*.4],[Math.sin(a)*.5,.3+.06*(i%2),Math.cos(a)*.5],.05,i%2?'#ff8ac8':'#ffb06a',{g:X.leafL,ow:.6,glow:.15})}};
D.slime=b=>{shell(b,y=>mix('#3fc85a','#c8ffa8',y),{glow:.08},SHELL);for(let i=0;i<9;i++){const a=i/9*TAU,l=.16+.12*((i*5)%3);b.seg([Math.sin(a)*.3,.86+L,Math.cos(a)*.3],[Math.sin(a)*(rOf(.8-l)+.02),.8-l+L,Math.cos(a)*(rOf(.8-l)+.02)],.075,'#ff8ac8',{g:G.s1,ow:.6,glow:.12});}
 b.e([0,.9+L,0],[.33,.15,.33],'#ff9ad0',{g:G.s2,glow:.12});b.e([-.1,.98+L,.18],[.06,.035,.03],'#ffffff',{g:G.s0,ow:0,glow:.6});for(const s of[-1,1]){dec(b,.44,s*.24,.05,.07,.03,'#24442c',{lift:.012});dec(b,.47,s*.21,.018,.02,.03,'#ffffff',{lift:.04})}dec(b,.34,0,.05,.025,.02,'#24442c',{lift:.012});b.e([0,.03,0],[.5,.07,.5],'#5fdc6a',{g:G.s2,glow:.08})};
D.laser=b=>{shell(b,y=>mix('#28325a','#6a7ab8',y),null,SHELL);[.24,.5,.74].forEach((y,i)=>hring(b,y+L,rOf(y)+.006,.022,'#4af0ff',{ow:.5,glow:.9}));for(let i=0;i<6;i++){const a=i/6*TAU;const p=on(.24,a),q=on(.5,a+.26);b.seg([p.p.x,p.p.y,p.p.z],[q.p.x,q.p.y,q.p.z],.018,'#4af0ff',{g:G.cyl,ow:0,glow:.8})}
 const c=on(.5,0);b.dAt(c.p,c.n,.13,.13,.05,'#c8d4ec',{lift:.02,ow:.7});b.dAt(c.p,c.n,.08,.08,.06,'#eaffff',{lift:.05,glow:.9});b.seg([0,.95+L,0],[0,1.22+L,0],.03,'#c8d4ec',{g:G.cyl,ow:.6});b.e([0,1.26+L,0],[.075,.075,.075],'#ffd23f',{g:G.s1,glow:.6});for(let i=0;i<5;i++){const a=i/5*TAU+.3;b.e([Math.sin(a)*.42,.07,Math.cos(a)*.42],[.1,.08,.1],'#4a5888',{g:G.s1,ow:.7})}};
D.champ=b=>{shell(b,(y,th)=>mix('#ffb01f','#fff6b8',.5+.5*Math.sin(th*6)*(.5)+y*.3),{glow:.1},SHELL);hring(b,.3+L,rOf(.3)+.008,.028,'#ff4a5a',{ow:.6});const c=on(.56,0);b.dAt(c.p,c.n,.16,.16,.03,'#ff4a5a',{lift:.006,ow:.7});b.dAt(c.p,c.n,.11,.11,.05,'#ffffff',{g:G.star,lift:.03,hs:.14,glow:.4});
 for(const s of[-1,1])b.add(G.torus(.13,.032,6,18),new T.Matrix4().compose(V(s*.46,.62+L,0),QE(0,0,0),V(1,1.3,1)),'#ffc83a',{ow:.8,glow:.15});b.e([0,.95+L,0],[.24,.07,.24],'#ffc83a',{g:G.s2,glow:.15});for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([Math.sin(a)*.2,.95+L,Math.cos(a)*.2],[Math.sin(a)*.27,1.22+L,Math.cos(a)*.27],.07,'#ffc83a',{g:G.cone,ow:.7,glow:.15});b.e([Math.sin(a)*.27,1.24+L,Math.cos(a)*.27],[.035,.035,.035],['#ff4a5a','#4ac8ff','#7ae07a'][i%3],{g:G.s0,ow:.5,glow:.5})}
 cloudRing(b,9,.38,'#ffffff','#fff2c8',.14)};
/* R34 第 10 章 水上探險 */
D.lotus=b=>{shell(b,(y,th)=>{const k=Math.abs(Math.sin(th*4));return mix('#3fae78',k<.12?'#e4ffd8':'#a8f0b0',y*.9+(k<.12?.35:0))},null,SHELL);
 for(let j=0;j<2;j++)for(let i=0;i<8;i++){const a=(i+j*.5)/8*TAU,r=.3+j*.06,o=.5+j*.13,h=.42-j*.16;b.seg([Math.sin(a)*r,.03,Math.cos(a)*r],[Math.sin(a)*o,h,Math.cos(a)*o],.13,j?'#ff8ab8':'#ffc4dc',{g:X.leafL,flat:.35,up:[Math.sin(a),0,Math.cos(a)],ow:.7})}
 b.add(new T.CylinderGeometry(.33,.36,.05,18,1,false,.45,5.5),TR(.97+L),'#4fc878',{ow:.8});for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([0,1.0+L,0],[Math.sin(a)*.15,1.22+L,Math.cos(a)*.15],.065,i%2?'#ff8ab8':'#ffd4e6',{g:X.leafL,flat:.5,up:[Math.sin(a),0,Math.cos(a)],ow:.6})}b.e([0,1.1+L,0],[.06,.07,.06],'#ffe07a',{g:G.s1,glow:.4,ow:0});
 for(const[y,a]of[[.62,.3],[.55,-.42],[.74,-.1]])dec(b,y,a,.035,.045,.03,'#e8ffff',{lift:.012,glow:.4,g:G.s1})};
D.tramp=b=>{band(b,.42,1,p=>mix('#ffd89a','#fff4dc',p.y-L),{},0,TAU,28);band(b,0,.42,'#4a86e0',{},0,TAU,28);hring(b,.42+L,rOf(.42)+.004,.018,'#ffffff',{ow:0});for(const s of[-1,1]){const p=on(.36,s*.42),q=on(.72,s*.5);b.seg([p.p.x,p.p.y,p.p.z],[q.p.x,q.p.y,q.p.z],.045,'#4a86e0',{g:G.cyl,ow:.4});dec(b,.42,s*.43,.045,.045,.03,'#ffd23f',{lift:.03,g:G.s1})}dec(b,.24,0,.12,.09,.03,'#7ab0ff',{lift:.01});dec(b,.26,0,.05,.05,.03,'#ffffff',{g:G.star,lift:.035,hs:.1});
 for(let k=0;k<3;k++)hring(b,.05+k*.075,.36-k*.02,.03,k%2?'#ffffff':'#ff5a6a',{ow:.7},k%2?.06:-.06,5,20);
 b.add(new T.CylinderGeometry(.49,.52,.05,22),TR(.86+L),'#ffd04a',{ow:.8});b.e([0,.94+L,0],[.27,.19,.27],'#ffdc70',{g:G.s2});hring(b,.9+L,.275,.032,'#ff5a4a',{ow:.5});for(let i=0;i<5;i++)b.seg([.2,.9+L,.16],[.26+Math.sin(i*1.25)*.1,1.0+L+Math.cos(i*1.25)*.1,.24],.035,'#ffffff',{g:X.leafL,ow:.4});b.e([.25,1.0+L,.25],[.035,.035,.035],'#ff9a3a',{g:G.s0,ow:0})};
D.slide=b=>{shell(b,y=>mix('#2aa8f0','#d0faff',y*1.05),{glow:.05},SHELL);const N=30;for(let i=0;i<N;i++){const P=k=>{const u=k/N,y=.9-u*.8,a=u*TAU*2.25-.4,r=rOf(y)+.07;return[Math.sin(a)*r,y+L,Math.cos(a)*r]};b.seg(P(i),P(i+1.1),.062,i%2?'#ffd23f':'#ffe680',{g:G.cyl,ow:.7});if(i%5===2){const p=P(i+.5);b.e([p[0]*1.1,p[1]+.045,p[2]*1.1],[.045,.03,.045],'#ffffff',{g:G.s0,ow:0,glow:.4})}}
 b.add(G.torus(.19,.075,8,20),new T.Matrix4().compose(V(0,1.05+L,0),QE(PI/2+.25,0,0),V(1,1,1)),'#ff5a8a',{ow:.8});for(let i=0;i<4;i++){const a=i*PI/2+.5;b.e([Math.cos(a)*.19,1.05+L-Math.sin(a)*.05,Math.sin(a)*.19],[.06,.088,.06],'#ffffff',{g:G.s1,ow:0})}cloudRing(b,7,.42,'#ffffff','#b8f0ff',.14)};
D.whale=b=>{band(b,.36,1,p=>mix('#2a4f9c','#6a9ae8',(p.y-L)*1.1),{},0,TAU,30);band(b,0,.36,'#eaf4ff',{},-1.2,2.4,12);band(b,0,.36,'#3a62b4',{},1.2,TAU-2.4,18);for(let k=-2;k<=2;k++)dec(b,.2,k*.3,.012,.09,.02,'#8ab0e0',{lift:.012});for(const s of[-1,1]){dec(b,.54,s*.52,.065,.08,.03,'#1a2040',{lift:.012});dec(b,.57,s*.48,.024,.026,.03,'#ffffff',{lift:.045,g:G.s1});dec(b,.44,s*.72,.05,.03,.02,'#ff9ac0',{lift:.012});b.seg([s*.36,.42,0],[s*.68,.2,.1],.13,'#2a4f9c',{g:X.leafL,flat:.35,up:[0,1,0],ow:.8});b.seg([0,.3,-.44],[s*.34,.62,-.62],.13,'#2a4f9c',{g:X.leafL,flat:.35,up:[0,0,1],ow:.8})}
 b.e([0,.17,-.42],[.12,.14,.14],'#2a4f9c',{g:G.s1});b.add(X.smile,new T.Matrix4().compose(V(0,.5,on(.4,0).p.z+.012),QE(0,0,PI),V(.07,.05,.05)),'#1a2040',{ow:0});
 b.seg([0,.93+L,0],[0,1.18+L,0],.05,'#a8ecff',{g:G.cyl,glow:.35,ow:.6});for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([0,1.12+L,0],[Math.sin(a)*.21,1.24+L,Math.cos(a)*.21],.05,'#8adcff',{g:X.leafL,ow:.6,glow:.35});b.e([Math.sin(a)*.22,1.2+L,Math.cos(a)*.22],[.045,.055,.045],'#e8fcff',{g:G.s1,ow:.5,glow:.4})}b.e([0,1.24+L,0],[.07,.08,.07],'#ffffff',{g:G.s1,ow:.5,glow:.4});cloudRing(b,6,.36,'#5ab0f0','#a8e0ff',.13)};
D.dolphin=b=>{shell(b,(y,th)=>{const w=.42+.05*Math.sin(th*5);return y<w?mix('#ffffff','#e0f8ff',y*2):mix('#28a4e8','#a8ecff',(y-.4)*1.6)},{glow:.04},SHELL);const RC=['#ff5a6e','#ffb02a','#ffe14a','#5fdc7a','#4ac0ff','#a87aff'];for(let k=0;k<12;k++)b.add(new T.TorusGeometry(.6,.045,7,6,TAU/12+.02),new T.Matrix4().compose(V(0,.55+L,-.05),QE(0,0,k*TAU/12),V(1,1,1)),RC[k%6],{ow:.7,glow:.2});
 b.seg([0,.9+L,0],[0,1.1+L,0],.09,'#28a4e8',{g:G.cyl,ow:.8});for(const s of[-1,1])b.seg([0,1.06+L,0],[s*.36,1.3+L,0],.14,'#28a4e8',{g:X.leafL,flat:.4,up:[0,0,1],ow:.8});const c=on(.62,0);b.dAt(c.p,c.n,.13,.13,.05,'#ffd23f',{g:G.star,lift:.03,hs:.14,glow:.4});for(const s of[-1,1])dec(b,.52,s*.5,.045,.045,.03,'#ff8ab0',{g:G.star,lift:.02,hs:.08});
 for(let i=0;i<8;i++){const a=i/8*TAU+.2;b.seg([Math.sin(a)*.36,.0,Math.cos(a)*.36],[Math.sin(a)*.54,.26+.07*(i%2),Math.cos(a)*.54],.085,i%2?'#ffffff':'#7ad8ff',{g:X.leafL,ow:.6,glow:.15})}cloudRing(b,6,.34,'#d8f8ff','#ffffff',.12)};
D.squid=b=>{shell(b,y=>mix('#5a2fc0','#c89aff',y*1.05),{glow:.06},SHELL);for(const s of[-1,1]){dec(b,.5,s*.4,.105,.125,.03,'#ffffff',{lift:.008,ow:.6});dec(b,.49,s*.36,.06,.08,.03,'#2a1450',{lift:.032});dec(b,.54,s*.32,.024,.026,.03,'#ffffff',{lift:.06,g:G.s1});dec(b,.37,s*.62,.05,.03,.02,'#ff8ad0',{lift:.01});b.seg([s*.26,.86+L,-.04],[s*.6,1.02+L,-.08],.16,'#a87af4',{g:X.leafL,flat:.35,up:[0,0,1],ow:.8})}b.add(X.smile,new T.Matrix4().compose(V(0,.37+L,on(.35,0).p.z+.012),QE(0,0,PI),V(.055,.04,.05)),'#2a1450',{ow:0});
 for(let i=0;i<8;i++){const a=i/8*TAU+PI/8,s=Math.sin(a),c=Math.cos(a);const cv=new T.CatmullRomCurve3([[.26,.3],[.4,.12],[.54,.075],[.65,.15],[.645,.27],[.56,.31],[.52,.25]].map(([r,y])=>V(s*r,y,c*r))),g=new T.TubeGeometry(cv,11,.1,6,false),q=g.attributes.position;for(let k=0;k<=11;k++){const o=cv.getPointAt(k/11),f=1-.6*k/11;for(let j=0;j<=6;j++){const v=k*7+j;q.setXYZ(v,o.x+(q.getX(v)-o.x)*f,o.y+(q.getY(v)-o.y)*f,o.z+(q.getZ(v)-o.z)*f)}}b.add(g,new T.Matrix4(),i%2?'#8a5ae0':'#a87af4',{ow:.7});for(const u of[.45,.65]){const o=cv.getPoint(u);b.e([o.x+s*.045,o.y+.03,o.z+c*.045],[.032,.032,.032],'#ffb8ec',{g:G.s0,ow:0})}}
 b.add(new T.CylinderGeometry(.25,.27,.1,20),TR(.92+L),'#ffc83a',{ow:.8,glow:.15});for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([Math.sin(a)*.22,.95+L,Math.cos(a)*.22],[Math.sin(a)*.28,1.2+L,Math.cos(a)*.28],.07,'#ffc83a',{g:G.cone,ow:.7,glow:.15});b.e([Math.sin(a)*.28,1.21+L,Math.cos(a)*.28],[.036,.036,.036],i%2?'#ff5a8a':'#5ae0ff',{g:G.s0,ow:.5,glow:.5})}b.e([0,.95+L,0],[.2,.17,.2],'#8a5ae0',{g:G.s1,ow:.5})};
/* 第 11 章：鑰匙工程（60..65） */
D.keytown=b=>{shell(b,y=>mix('#e87a4a','#ffe0b0',y*1.15),null,SHELL);band(b,.4,.5,'#2fa8a0');hring(b,.4+L,rOf(.4)+.004,.014,'#ffe27a',{ow:0});hring(b,.5+L,rOf(.5)+.004,.014,'#ffe27a',{ow:0}); // 掛鎖蛋：鎖孔＋鎖環＋小鑰匙
 const c=on(.45,0);b.dAt(c.p,c.n,.17,.18,.05,'#ffc83a',{lift:.015,ow:.8});b.dAt(c.p.clone().add(V(0,.035,0)),c.n,.05,.05,.03,'#5a3014',{lift:.06});b.seg([0,c.p.y-.09,c.p.z+.07],[0,c.p.y+.03,c.p.z+.07],.028,'#5a3014',{g:G.cyl,ow:0});
 b.add(G.torus(.17,.045,7,20),new T.Matrix4().compose(V(0,.99+L,0),QE(0,0,0),V(1,1.25,1)),'#c8d4e8',{ow:.8});b.e([0,.95+L,0],[.23,.06,.2],'#ffc83a',{g:G.s2,ow:.8});
 [[-.46,-.35,'#ff5a6a'],[.46,.35,'#4aa8ff']].forEach(([x,rz,cl])=>{const z=.2;b.add(G.torus(.075,.026,6,14),new T.Matrix4().compose(V(x,.34,z),QE(0,0,0),V(1,1,1)),cl,{ow:.7});b.seg([x,.27,z],[x-rz*.12,.04,z],.025,cl,{g:G.cyl,ow:.7});b.e([x+.045,.09,z],[.045,.02,.02],cl,{g:G.box,ow:.6});b.e([x+.04,.15,z],[.035,.02,.02],cl,{g:G.box,ow:.6})});
 for(let i=0;i<9;i++){const a=i/9*TAU;b.e([Math.sin(a)*.36,.05,Math.cos(a)*.36],[.1,.055,.09],i%2?'#f0c89a':'#d89a70',{g:G.s0,ow:.6})}};
D.snowball=b=>{shell(b,y=>mix('#6aa8f4','#ffffff',y*1.6),null,SHELL); // 雪人蛋：雪帽＋圍巾＋胡蘿蔔鼻
 for(const s of[-1,1]){dec(b,.66,s*.33,.035,.045,.03,'#2a3450',{lift:.01});dec(b,.675,s*.3,.012,.013,.02,'#ffffff',{lift:.04})}const n=on(.59,0);b.seg([0,n.p.y,n.p.z-.02],[.02,n.p.y-.02,n.p.z+.2],.045,'#ff8a2a',{g:G.cone,ow:.7});
 hring(b,.44+L,rOf(.44)+.01,.06,'#ff4a5a',{ow:.8});for(let i=0;i<9;i++)dec(b,.44,i/9*TAU+.35,.026,.055,.03,'#ffffff',{lift:.055});const s=on(.42,.45);for(const k of[0,.11])b.e([s.p.x+.02+k*.5,s.p.y-.07-k*1.1,s.p.z+.055],[.055,.085,.035],'#ff4a5a',{g:G.s1,ow:.7});
 b.e([0,.93+L,0],[.29,.14,.29],'#ffb82a',{g:G.s2});b.e([0,.87+L,.03],[.34,.035,.35],'#ff9a1a',{g:G.s2,ow:.7});b.e([0,.97+L,.24],[.06,.05,.03],'#ffffff',{g:G.s1,ow:.4});for(let i=0;i<4;i++)dec(b,.2+(i%2)*.1,i*1.55+.6,.05,.05,.02,'#ffffff',{lift:.01});
 cloudRing(b,8,.38,'#ffffff','#d8e8ff',.16)};
D.brick=b=>{const CL=['#ff5a4a','#4aa8ff','#5ad06a','#ffd23f','#ff9a3a']; // 積木蛋：彩色方塊拼殼＋頂上疊積木
 for(let r=0;r<5;r++){const y0=.0+r*.2,n=6;for(let k=0;k<n;k++)band(b,y0,y0+.2,CL[(k*2+r*3)%5],{ow:.5},(k+(r%2)*.5)/n*TAU,TAU/n,4)}
 for(let r=1;r<5;r++)hring(b,r*.2+L,rOf(r*.2)-.002,.012,'#fff6d8',{ow:0});for(let r=1;r<4;r++)for(let k=0;k<6;k++){const th=(k+(r%2)*.5+.5)/6*TAU;dec(b,r*.2+.1,th,.045,.045,.05,CL[(k*2+r*3)%5],{lift:.02,g:G.s1,ow:.5})}
 b.add(G.box,new T.Matrix4().compose(V(0,1.04+L,0),QE(0,.4,0),V(.27,.2,.27)),'#4aa8ff',{ow:.8});b.add(X.tri,new T.Matrix4().compose(V(.02,1.25+L,0),QE(0,.4,0),V(.13,.12,.3)),'#ff5a4a',{ow:.8});
 [[.5,'#ffd23f'],[1.9,'#ff5a4a'],[3.2,'#5ad06a'],[4.4,'#4aa8ff'],[5.5,'#ff9a3a']].forEach(([a,c],i)=>b.add(G.box,new T.Matrix4().compose(V(Math.sin(a)*.43,.085,Math.cos(a)*.43),QE(0,a+.3*i,0),V(.18,.17,.18)),c,{ow:.8}))};
D.toybox=b=>{shell(b,y=>mix('#b87848','#e8b480',y*1.1),null,SHELL); // 玩偶熊蛋：熊耳＋補丁縫線＋蝴蝶結＋發條
 for(const s of[-1,1]){b.e([s*.25,.95+L,0],[.14,.14,.09],'#c98a58',{g:G.s2,ow:.8});b.e([s*.25,.95+L,.07],[.08,.08,.03],'#ffb0c0',{g:G.s1,ow:0});dec(b,.66,s*.36,.036,.045,.03,'#3a2420',{lift:.01});dec(b,.675,s*.33,.012,.013,.02,'#ffffff',{lift:.04});dec(b,.57,s*.62,.05,.03,.02,'#ff9ab0',{lift:.006})}
 dec(b,.55,0,.13,.1,.07,'#ffe4bc',{lift:.0});const n=on(.59,0);b.e([0,n.p.y,n.p.z+.075],[.04,.03,.025],'#5a3420',{g:G.s1,ow:0});
 for(const s of[-1,1])b.e([s*.12,.34+L,.4],[.12,.085,.05],'#ff5a7a',{g:G.s1,ow:.8,rot:[0,0,s*.25]});b.e([0,.34+L,.43],[.05,.05,.05],'#ffd23f',{g:G.s1,ow:.7});
 [[.72,-1,'#5ac0e8'],[.24,.75,'#ffd23f'],[.42,2,'#ff7a9a'],[.24,-.8,'#7ae0a0']].forEach(([y,th,c])=>{const s=on(y,th);b.dAt(s.p,s.n,.13,.13,.02,c,{lift:.008,g:G.box,ow:.6});for(const k of[-1,1]){b.dAt(s.p.clone().add(V(0,k*.065,0)),s.n,.014,.05,.02,'#ffffff',{lift:.014,g:G.box})}});
 b.seg([.36,.5+L,-.05],[.56,.5+L,-.05],.028,'#dfe6f2',{g:G.cyl,ow:.6});for(const k of[-1,1])b.add(G.torus(.075,.028,6,14),new T.Matrix4().compose(V(.6,.5+L+k*.085,-.05),QE(0,0,0),V(1,1,1)),'#ffc83a',{ow:.7});
 for(let i=0;i<8;i++){const a=i/8*TAU+.2;b.e([Math.sin(a)*.43,.08,Math.cos(a)*.43],[.085,.085,.085],['#ff6a9a','#ffd23f','#5ac0e8','#7ae0a0'][i%4],{g:G.s1,ow:.7})}};
D.mine=b=>{shell(b,(y,th)=>{const v=Math.sin(th*3+y*9)+Math.sin(th*5-y*14);return v>1.25?c_('#ffd23f').clone():mix('#5a3a2a','#a87450',y*1.1)},{glow:.05}); // 金礦蛋：金脈＋礦工帽燈＋金塊
 for(let i=0;i<7;i++){const h=on(.2+(i*.37%1)*.5,i*2.2+.9);b.e([h.p.x,h.p.y,h.p.z],[.065,.055,.065],i%2?'#ffd23f':'#ffb02a',{g:G.oct,ow:.7,glow:.35,rot:[i,i*2,0]})}
 b.e([0,.88+L,0],[.31,.2,.31],'#ff6a3a',{g:G.s2});b.e([0,.84+L,.03],[.37,.035,.38],'#e04e22',{g:G.s2,ow:.7});b.e([0,.95+L,.28],[.1,.1,.06],'#8a94ac',{g:G.s1,ow:.7});b.e([0,.95+L,.335],[.075,.075,.03],'#fff6b0',{g:G.s1,ow:0,glow:1});
 for(let i=0;i<7;i++){const a=i/7*TAU;b.e([Math.sin(a)*.42,.075,Math.cos(a)*.42],[.12,.09,.11],i%3===1?'#ffd23f':i%2?'#7a5238':'#8e6244',{g:i%3===1?G.oct:G.s0,ow:.7,glow:i%3===1?.35:0,rot:[i,i,0]})}};
D.mole=b=>{shell(b,y=>mix('#6a4638','#a07462',y),null,SHELL); // 鼴鼠大王蛋：粉紅鼻＋大爪＋皇冠
 dec(b,.24,0,.2,.2,.02,'#f2cfa8',{lift:.0,g:G.s2});dec(b,.5,0,.15,.095,.09,'#f8dcb8',{lift:0,ow:.6});const n=on(.55,0);b.e([0,n.p.y,n.p.z+.1],[.09,.07,.075],'#ff7fa6',{g:G.s2,ow:.7});b.e([-.025,n.p.y+.03,n.p.z+.165],[.025,.014,.01],'#ffe0ea',{g:G.s0,ow:0});
 for(const s of[-1,1]){dec(b,.68,s*.33,.034,.042,.03,'#2a1a14',{lift:.01});dec(b,.695,s*.3,.012,.013,.02,'#ffffff',{lift:.04});const e=on(.32,s*1.0);b.e([e.p.x+s*.03,e.p.y,e.p.z+.05],[.1,.09,.07],'#ff9db8',{g:G.s1,ow:.7});for(let k=-1;k<=1;k++)b.seg([e.p.x+s*.03+k*.05,e.p.y-.03,e.p.z+.09],[e.p.x+s*.03+k*.07,e.p.y-.15,e.p.z+.14],.026,'#fff6e0',{g:G.cone,ow:.6})}
 b.e([-.025,.4+L,n.p.z+.075],[.022,.04,.015],'#ffffff',{g:G.box,ow:.5});b.e([.025,.4+L,n.p.z+.075],[.022,.04,.015],'#ffffff',{g:G.box,ow:.5});
 b.e([0,.95+L,0],[.23,.07,.23],'#ffc83a',{g:G.s2,glow:.1});for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([Math.sin(a)*.19,.95+L,Math.cos(a)*.19],[Math.sin(a)*.25,1.2+L,Math.cos(a)*.25],.065,'#ffc83a',{g:G.cone,ow:.7,glow:.1});b.e([Math.sin(a)*.25,1.22+L,Math.cos(a)*.25],[.033,.033,.033],i%2?'#ff5a8a':'#5ac8ff',{g:G.s0,ow:.5,glow:.4})}
 for(let i=0;i<9;i++){const a=i/9*TAU;b.e([Math.sin(a)*.4,.06,Math.cos(a)*.4],[.14,.09+.02*(i%2),.12],i%2?'#b87c46':'#9a6234',{g:G.s1,ow:.7})}};
/* R34 第 12 章「動物總動員」的 6 種蛋 */
D.chick=b=>{shell(b,y=>y>.52?mix('#ffd83a','#fff08a',(y-.5)*2):mix('#ffe9d8','#ffffff',y*2),{glow:.03},SHELL); // 破殼小雞
 for(let i=0;i<12;i++){const a=(i+.5)/12*TAU,p=on(.46,a),q=on(.63,a);b.seg([p.p.x*1.03,p.p.y,p.p.z*1.03],[q.p.x*1.05,q.p.y,q.p.z*1.05],.115,'#ffffff',{g:G.cone,flat:.35,up:[p.n.x,0,p.n.z],ow:.6})}
 [[.2,.3,'#ff9ac0'],[.32,-.55,'#7ac8ff'],[.18,1.5,'#ffd23f'],[.32,2.3,'#ff9ac0'],[.2,3.4,'#7ac8ff'],[.33,4.5,'#ffd23f'],[.16,-1.0,'#ffb0d0']].forEach(q=>dec(b,q[0],q[1],.055,.055,.02,q[2],{lift:.006}));
 for(const s of[-1,1]){dec(b,.76,s*.36,.042,.055,.03,'#2a1a14',{lift:.012});dec(b,.78,s*.32,.016,.018,.03,'#ffffff',{lift:.04,g:G.s0});dec(b,.68,s*.62,.045,.03,.02,'#ff9ab8',{lift:.01})}
 const c=on(.7,0);b.seg([c.p.x,c.p.y,c.p.z-.02],[c.p.x,c.p.y,c.p.z+.15],.065,'#ff9a2a',{g:G.cone,ow:.7});[[0,1.2],[-.1,1.13],[.1,1.13]].forEach(q=>b.seg([0,.95+L,0],[q[0],q[1]+L,0],.05,'#ffb82a',{g:X.leafL,ow:.6}));
 for(const s of[-1,1])b.e([s*.42,.62+L,0],[.07,.13,.12],'#ffe04a',{g:G.s1,rot:[0,0,s*.5],ow:.7});for(let i=0;i<16;i++){const a=i/16*TAU,d=(i%2?.5:-.5);b.seg([Math.sin(a)*.4,.05+.05*(i%2),Math.cos(a)*.4],[Math.sin(a+d)*.54,.16,Math.cos(a+d)*.54],.035,i%3?'#e8b84a':'#c89030',{g:G.cyl,ow:.5})}b.e([0,.05,0],[.45,.07,.45],'#d8a43c',{g:G.s2,ow:.7})};
D.bull=b=>{shell(b,(y,th)=>{const v=Math.sin(th*2.3+y*5)+Math.sin(th*3+1.7-y*9)*.8;return v>.55?mix('#8a4a26','#a8623a',y):mix('#ffeed4','#fffaf0',y)},null); // 牛斑＋牛角＋牛仔帽
 for(const s of[-1,1]){b.seg([s*.3,.66+L,.02],[s*.56,.72+L,.02],.085,'#fff2d4',{g:G.cyl,ow:.8});b.e([s*.57,.73+L,.02],[.088,.088,.088],'#fff2d4',{g:G.s1});b.seg([s*.57,.72+L,.02],[s*.66,1.02+L,.04],.085,'#ffb84a',{g:G.cone,ow:.8})}
 b.e([0,.88+L,0],[.46,.045,.4],'#d8a050',{g:G.s2,ow:.9});b.e([0,1.0+L,0],[.25,.18,.23],'#d8a050',{g:G.s2,ow:.9});hring(b,.93+L,.245,.035,'#e8483a',{ow:.4});b.add(G.star,new T.Matrix4().compose(V(0,1.0+L,.24),QE(0,0,0),V(.08,.08,.06)),'#ffd23f',{glow:.4});
 for(const s of[-1,1])dec(b,.6,s*.36,.045,.055,.03,'#2a1a14',{lift:.012});dec(b,.42,0,.16,.11,.05,'#ffc4b0',{lift:.01,ow:.7});for(const s of[-1,1])dec(b,.44,s*.16,.025,.032,.03,'#8a4a40',{lift:.055,g:G.s0});const c=on(.36,0);b.add(G.torus(.075,.02,6,16),new T.Matrix4().compose(V(0,c.p.y-.03,c.p.z+.06),QE(-.2,0,0),V(1,1,1)),'#ffc02a',{ow:.6,glow:.2});
 for(let i=0;i<12;i++){const a=i/12*TAU;b.e([Math.sin(a)*.4,.07,Math.cos(a)*.4],[.12,.07,.09],i%2?'#e8b84a':'#d09a34',{g:G.s0,ow:.7,rot:[0,a,0]})}};
D.hide=b=>{shell(b,(y,th)=>{const v=Math.sin(th*4+y*11)*Math.sin(y*17-th*2);return v>.25?c_('#9ae068').clone():mix('#3f9a3c','#66c450',y)}); // 躲在草叢裡的蛋
 for(let k=0;k<2;k++)for(let i=0;i<9;i++){const a=(i+k*.5)/9*TAU,fr=Math.cos(a)>.75,h=(k?.5:.36)*(fr?.75:1.15)+.06*(i%3),r=k?.36:.46;b.seg([Math.sin(a)*r,0,Math.cos(a)*r],[Math.sin(a+.12)*(r+.13),h,Math.cos(a+.12)*(r+.13)],.085,['#3fa03c','#5cbc48','#86d85a'][(i+k)%3],{g:X.leafL,flat:.3,up:[Math.sin(a),0,Math.cos(a)],ow:.7})}
 for(const s of[-1,1]){dec(b,.62,s*.36,.095,.105,.04,'#ffffff',{lift:.01,ow:.7});dec(b,.62,s*.31,.048,.06,.04,'#2a1a14',{lift:.045});dec(b,.65,s*.27,.018,.02,.03,'#ffffff',{lift:.08,g:G.s0});dec(b,.49,s*.62,.05,.03,.02,'#ff9ab8',{lift:.01})}
 for(let i=0;i<5;i++){const a=i/5*TAU+.6;b.seg([0,.93+L,0],[Math.sin(a)*.3,1.02+L+.05*(i%2),Math.cos(a)*.3],.09,i%2?'#5cbc48':'#86d85a',{g:X.leafL,flat:.28,up:[0,1,0],ow:.7})}b.e([.06,1.04+L,.08],[.075,.075,.075],'#ff6a9a',{g:G.s1,ow:.7});for(let i=0;i<5;i++){const a=i/5*TAU;b.e([.06+Math.cos(a)*.09,1.03+L,.08+Math.sin(a)*.09],[.06,.035,.06],'#ffb0d0',{g:G.s0,ow:.6})}};
D.honey=b=>{shell(b,y=>mix('#ffb52a','#ffe27a',y*1.05),{glow:.05},SHELL); // 六角蜂巢＋頂上滴蜂蜜＋小蜜蜂
 const hx=G.torus(1,.17,3,6);for(let j=0;j<4;j++){const y=.13+j*.165,n=8;for(let i=0;i<n;i++){const a=(i+(j%2)*.5)/n*TAU,k=rOf(y)/.42;dec(b,y,a,.15*k,.115,.1,'#d9730a',{g:hx,lift:.052});if((i*3+j*2)%4===0)dec(b,y,a,.1*k,.085,.03,'#fff4b8',{lift:.016,g:G.s0,glow:.25})}}
 b.e([0,.87+L,0],[.27,.13,.27],'#ff8c0a',{g:G.s2,glow:.1});for(let i=0;i<7;i++){const a=i/7*TAU+.32,l=[.1,.24,.14,.28,.1,.22,.16][i],y=.82-l;{const q=on(.84-l*.45,a);b.e([q.p.x*1.02,q.p.y,q.p.z*1.02],[.055,.05+l*.42,.055],'#ff8c0a',{g:G.s0,ow:0,glow:.1})}const q=on(y,a);b.e([q.p.x*1.05,q.p.y-.02,q.p.z*1.05],[.065,.08,.065],'#ff8c0a',{g:G.s1,ow:.6,glow:.1})}b.e([-.13,.93+L,.19],[.07,.03,.03],'#ffffff',{g:G.s0,ow:0,glow:.7});
 const y0=1.13+L;b.e([0,y0,0],[.2,.15,.15],'#ffd62e',{g:G.s1,ow:.9});for(const x of[-.09,.02])b.e([x,y0,0],[.028,.155,.155],'#3a2416',{g:G.s1,ow:0});for(const s of[-1,1]){b.e([-.04,y0+.19,s*.09],[.1,.13,.035],'#e8f8ff',{g:G.s1,rot:[s*.45,0,.35],ow:.7,glow:.2})}b.e([.11,y0+.04,.115],[.026,.034,.02],'#2a1a14',{g:G.s0,ow:0});b.e([.19,y0+.03,.05],[.02,.03,.026],'#2a1a14',{g:G.s0,ow:0});b.seg([.12,y0+.11,.03],[.2,y0+.24,.06],.014,'#3a2416',{g:G.cyl,ow:0});b.e([.2,y0+.25,.06],[.03,.03,.03],'#3a2416',{g:G.s0,ow:0});leafRing(b,6,'#8cc84a','#6aa83a')};
D.parade=b=>{shell(b,(y,th)=>{const a=Math.atan2(Math.sin(th),Math.cos(th));return Math.abs(a)<.95-Math.max(0,y-.45)*1.1&&y<.74?mix('#e8f2ff','#ffffff',y*1.5):mix('#263c78','#4a68b0',y)},null,SHM); // 企鵝樂隊蛋
 for(const s of[-1,1]){dec(b,.64,s*.36,.046,.058,.03,'#22182a',{lift:.012});dec(b,.66,s*.32,.017,.019,.03,'#ffffff',{lift:.04,g:G.s0});dec(b,.54,s*.6,.045,.028,.02,'#ff9ab8',{lift:.01});b.e([s*.44,.42+L,0],[.07,.2,.14],'#2f4684',{g:G.s1,rot:[0,0,s*.35],ow:.8});b.e([s*.2,.04,.4],[.13,.05,.15],'#ffa82a',{g:G.s1,ow:.8})}const c=on(.55,0);b.e([c.p.x,c.p.y,c.p.z+.05],[.085,.045,.1],'#ffa82a',{g:G.s1,ow:.7});for(let i=0;i<2;i++)dec(b,.24+i*.13,0,.036,.036,.03,'#ffd23f',{lift:.012,ow:.5,glow:.3});
 b.e([0,.9+L,0],[.27,.06,.27],'#22305c',{g:G.s2});b.seg([0,.9+L,0],[0,1.2+L,0],.25,'#ff4a4a',{g:G.cyl,ow:.9});hring(b,1.2+L,.235,.04,'#ffc83a',{ow:.6,glow:.15});b.e([0,1.19+L,0],[.23,.03,.23],'#e03a3a',{g:G.s2,ow:0});b.add(G.star,new T.Matrix4().compose(V(0,1.05+L,.25),QE(0,0,0),V(.095,.095,.06)),'#ffd23f',{glow:.4,ow:.5});[[1.27,.07],[1.36,.09],[1.46,.075]].forEach((q,i)=>b.e([0,q[0]+L,0],[q[1],q[1],q[1]],i?'#ffffff':'#ffe27a',{g:G.s1,ow:.7}));
 for(let i=0;i<8;i++){const a=i/8*TAU+.4;if(Math.cos(a)>.7)continue;b.e([Math.sin(a)*.4,.07,Math.cos(a)*.4],[.13,.08,.11],i%2?'#ffffff':'#d8ecfc',{g:G.s0,ow:.7})}};
D.rhino=b=>{shell(b,y=>mix('#6c7492','#b0b8d0',y*1.05),null,SHELL); // 犀牛魔王：鋼甲片＋金色大角＋皇冠
 [[.08,.2],[.32,.4]].forEach(([a,c],i)=>{band(b,a,c,i?'#7a3ac0':'#5a4a8a');hring(b,c+L,rOf(c)+.012,.024,'#ffc83a',{ow:.5,glow:.15})});for(let i=0;i<8;i++)dec(b,.14,i/8*TAU+.3,.03,.03,.03,'#ffd86a',{lift:.012,g:G.s0,ow:0});
 for(const s of[-1,1]){const e=on(.7,s*.55);b.seg([e.p.x,e.p.y,e.p.z],[s*.36,1.02+L,.12],.09,'#8b93ac',{g:G.cone,ow:.7});dec(b,.68,s*.42,.055,.06,.03,'#ffffff',{lift:.012,ow:.6});dec(b,.68,s*.38,.03,.04,.03,'#c8203a',{lift:.045});const q=on(.76,s*.4);b.seg([q.p.x-s*.07,q.p.y-.03,q.p.z+.04],[q.p.x+s*.07,q.p.y+.03,q.p.z+.01],.02,'#2a1a2a',{g:G.cyl,ow:0});b.e([s*.44,.36+L,0],[.15,.17,.19],'#c6cde0',{g:G.s1,ow:.8});b.seg([s*.48,.44+L,0],[s*.66,.66+L,0],.07,'#ffc83a',{g:G.cone,ow:.7,glow:.1})}
 const c=on(.52,0);b.seg([0,c.p.y,c.p.z-.04],[0,c.p.y+.1,c.p.z+.16],.115,'#ffb41e',{g:G.cyl,ow:.8});b.e([0,c.p.y+.1,c.p.z+.16],[.116,.116,.116],'#ffc83a',{g:G.s1,ow:.8});b.seg([0,c.p.y+.09,c.p.z+.15],[0,c.p.y+.42,c.p.z+.27],.112,'#ffe070',{g:G.cone,ow:.8,glow:.15});
 b.e([0,.95+L,0],[.21,.07,.21],'#ffc83a',{g:G.s2,glow:.15});for(let i=0;i<6;i++){const a=i/6*TAU;b.seg([Math.sin(a)*.18,.95+L,Math.cos(a)*.18],[Math.sin(a)*.24,1.2+L,Math.cos(a)*.24],.07,'#ffc83a',{g:G.cone,ow:.7,glow:.15});b.e([Math.sin(a)*.24,1.21+L,Math.cos(a)*.24],[.035,.035,.035],['#ff4a6a','#4ac8ff','#c07aff'][i%3],{g:G.s0,ow:.5,glow:.5})}
 rocks(b,7,.4,['#a8543a','#c86a48','#8f4630'],7121,.14)};
D.warp=b=>{shell(b,(y,th)=>mix('#3a2a98','#a88aff',.5+.5*Math.sin(th*2+y*13)),{glow:.08},SHELL);
 const c=on(.52,0);b.dAt(c.p,c.n,.2,.24,.03,'#221258',{lift:.004,ow:.6});for(let k=0;k<3;k++)for(let i=0;i<5;i++){const a=k/3*TAU+i*.55,r=.035+i*.036;b.dAt(c.p.clone().add(V(Math.cos(a)*r,Math.sin(a)*r*1.15,0)),c.n,.018+i*.004,.018+i*.004,.02,k===1?'#ffb05a':'#7af0ff',{lift:.035,glow:.8,g:G.s0})}
 b.add(G.torus(.2,.032,6,24),new T.Matrix4().compose(c.p.clone().add(V(0,0,.035)),QE(-.04,0,0),V(1,1.18,1)),'#5ae8ff',{ow:.7,glow:.6});
 hring(b,.5+L,.52,.03,'#ff9a3a',{ow:.6,glow:.5},.32);b.e([.5,.67+L,.12],[.06,.06,.06],'#ffe08a',{g:G.s1,glow:.5});b.e([-.49,.36+L,.14],[.05,.05,.05],'#ff8ad8',{g:G.s1,glow:.4});
 b.e([0,.97+L,0],[.21,.07,.21],'#2f3f9a',{g:G.s2});b.e([0,1.07+L,0],[.27,.07,.27],'#4258c8',{g:G.s2});b.e([0,.96+L,.17],[.14,.02,.1],'#1c2350',{g:G.s1,ow:.5});b.add(G.star,new T.Matrix4().compose(V(0,1.06+L,.27),QE(0,0,0),V(.07,.07,.1)),'#ffd23f',{glow:.5,hs:.08});
 for(let i=0;i<10;i++){const a=i/10*TAU;b.e([Math.sin(a)*.42,.05,Math.cos(a)*.42],[.07,.05,.13],i%2?'#8a6a5a':'#c8b4ff',{g:G.s0,ow:.6,rot:[0,a,0]})}};
D.clock=b=>{shell(b,y=>mix('#2fa898','#a8f4dc',y*1.1),null,SHELL);band(b,.1,.17,'#ffbe3a');
 const c=on(.5,0);b.dAt(c.p,c.n,.27,.28,.05,'#ffbe3a',{lift:.004,ow:.8,g:G.s2});b.dAt(c.p,c.n,.22,.23,.05,'#fffbea',{lift:.03,ow:0,g:G.s2});for(let i=0;i<12;i++){const a=i/12*TAU;b.e([c.p.x+Math.sin(a)*.17,c.p.y+Math.cos(a)*.175,c.p.z+.065],[i%3?.012:.02,i%3?.012:.02,.012],i%3?'#8a6a4a':'#e0803a',{g:G.s0,ow:0})}
 b.seg([c.p.x,c.p.y,c.p.z+.09],[c.p.x+.03,c.p.y+.15,c.p.z+.08],.016,'#1f5a5a',{g:G.cyl,ow:0});b.seg([c.p.x,c.p.y,c.p.z+.09],[c.p.x+.1,c.p.y-.03,c.p.z+.08],.018,'#ff5a5a',{g:G.cyl,ow:0});b.e([c.p.x,c.p.y,c.p.z+.09],[.028,.028,.02],'#e0803a',{g:G.s0,ow:.4});
 for(const s of[-1,1]){b.seg([s*.12,.93+L,0],[s*.2,1.06+L,0],.03,'#e0803a',{g:G.cyl,ow:.6});b.e([s*.23,1.1+L,0],[.16,.12,.16],'#ffbe3a',{g:G.s2,glow:.08,rot:[0,0,-s*.6]});b.e([s*.28,1.2+L,0],[.03,.03,.03],'#ff5a5a',{g:G.s0,ow:.6});b.seg([s*.2,.1,.05],[s*.34,0,.1],.07,'#e0803a',{g:G.s1,ow:.7})}
 b.seg([0,.97+L,0],[0,1.2+L,0],.022,'#1f5a5a',{g:G.cyl,ow:.5});b.e([0,1.23+L,0],[.07,.05,.05],'#ff5a5a',{g:G.s1,ow:.7});
 [[1.9,'#ffbe3a',.13],[4.2,'#e0803a',.15],[3.1,'#ffbe3a',.11]].forEach(([a,col,r])=>{const x=Math.sin(a)*.45,z=Math.cos(a)*.45;b.e([x,r*.95,z],[r*.8,r*.8,.035],col,{g:G.s1,ow:.7,rot:[0,a,0]});for(let k=0;k<7;k++){const q=k/7*TAU;b.e([x+Math.cos(q)*Math.cos(a)*r*.85,r*.95+Math.sin(q)*r*.85,z-Math.cos(q)*Math.sin(a)*r*.85],[.03,.03,.03],col,{g:G.s0,ow:0})}})};
D.giant=b=>{shell(b,y=>mix('#1fa0b8','#a4f0f4',y*1.05),null,SHELL);band(b,0,.3,'#ff8a3a',{ow:1});hring(b,.3+L,rOf(.3)+.008,.032,'#7a4ad0',{ow:.6});
 const c=on(.55,0);b.dAt(c.p,c.n,.17,.17,.03,'#fff4d0',{lift:.006,ow:.7,g:G.s2});b.dAt(c.p,c.n,.145,.145,.05,'#ffc22a',{g:G.star,lift:.03,hs:.14,glow:.35});
 for(const s of[-1,1]){b.seg([s*.36,.52+L,.02],[s*.6,.5+L,.06],.09,'#3cbccc',{g:G.s1});b.seg([s*.58,.48+L,.06],[s*.56,.78+L,.08],.085,'#3cbccc',{g:G.s1});b.e([s*.54,.84+L,.09],[.12,.11,.12],'#6ad8e4',{g:G.s1});b.e([s*.57,.65+L,.07],[.1,.035,.1],'#7a4ad0',{g:G.s1,ow:0});for(let k=0;k<3;k++)b.e([s*(.48+k*.055),.87+L,.19],[.034,.045,.034],'#a4f0f4',{g:G.s0,ow:0})}
 for(let i=0;i<3;i++)b.seg([(i-1)*.08,.95+L,0],[(i-1)*.2,1.24+L-(i===1?-.06:0),0],.085,'#7a4ad0',{g:G.cone,ow:.7});
 [[.5,'#ff6a4a'],[2.1,'#ffd23f'],[3.6,'#ff6a4a'],[5.3,'#7ac8ff']].forEach(([a,r])=>{const x=Math.sin(a)*.47,z=Math.cos(a)*.47;b.e([x,.06,z],[.07,.075,.07],'#fff4d8',{g:G.box?G.s1:G.s1,ow:.7});b.seg([x,.1,z],[x,.24,z],.1,r,{g:G.cone,ow:.7});});leafRing(b,6,'#7cd058','#5ab03a')};
D.mirror=b=>{const CL=['#b4ccf8','#f4f8ff','#8fa8e4','#ffb4ea','#b09cec'];for(let j=0;j<8;j++)for(let i=0;i<14;i++)band(b,j/8,(j+1)/8,CL[(i*2+j*3+(i*j)%3)%5],{ow:1},i/14*TAU+(j%2)*TAU/28,TAU/14,1);
 const c=on(.5,0);b.dAt(c.p,c.n,.225,.29,.05,'#ffc22a',{lift:.01,ow:.8,g:G.s2});b.dAt(c.p,c.n,.175,.24,.05,'#8adcff',{lift:.035,ow:0,g:G.s2,glow:.35});b.seg([c.p.x-.09,c.p.y-.02,c.p.z+.1],[c.p.x+.04,c.p.y+.14,c.p.z+.075],.022,'#ffffff',{g:G.s0,ow:0,glow:.8});b.seg([c.p.x-.02,c.p.y-.1,c.p.z+.1],[c.p.x+.07,c.p.y+.0,c.p.z+.095],.014,'#ffffff',{g:G.s0,ow:0,glow:.8});b.e([c.p.x,c.p.y+.29,c.p.z+.0],[.055,.055,.04],'#ff5ab8',{g:G.s1,ow:.7});for(const s of[-1,1])b.e([c.p.x+s*.2,c.p.y-.21,c.p.z],[.05,.05,.04],'#ff5ab8',{g:G.s1,ow:.6});
 b.e([0,.97+L,0],[.33,.03,.33],'#5a3aa8',{g:G.s2});b.seg([0,.95+L,0],[-.03,1.16+L,0],.2,'#5a3aa8',{g:G.cyl,ow:.8});b.e([-.03,1.17+L,0],[.205,.03,.205],'#7a5ac8',{g:G.s2,ow:.5});b.e([0,1.01+L,0],[.21,.03,.21],'#ff5ab8',{g:G.s2,ow:0});b.add(G.star4,new T.Matrix4().compose(V(.12,1.24+L,.12),QE(0,0,.2),V(.09,.12,.04)),'#ffffff',{glow:.8,hs:.08});
 for(let i=0;i<8;i++){const a=i/8*TAU+.2,h=.2+.12*(i%2);b.seg([Math.sin(a)*.4,.02,Math.cos(a)*.4],[Math.sin(a)*.5,h,Math.cos(a)*.5],.07,['#c0e0ff','#ffb8ec','#e8f6ff'][i%3],{g:X.leafL,ow:.7,glow:.15})}};
D.firework=b=>{shell(b,y=>mix('#1c1a5a','#5a4ab8',y),{glow:.05},SHELL);const FC=['#ffd23f','#ff5a9a','#5ae0ff','#8af07a'];
 [[.56,0,.26,0],[.33,.85,.17,1],[.68,-.95,.16,2],[.27,-.62,.16,3],[.62,2.1,.14,1],[.4,3.1,.15,0],[.6,-2.1,.13,3]].forEach(([y,th,r,k])=>{const s=on(y,th),q=qN(s.n);for(let i=0;i<8;i++){const a=i/8*TAU,o=V(Math.cos(a),Math.sin(a),0).applyQuaternion(q);b.dAt(s.p.clone().add(o.clone().multiplyScalar(r*.55)),s.n,r*.1,r*.36,.014,FC[k],{lift:.012,roll:a-PI/2,glow:.85,g:G.s0});}b.dAt(s.p,s.n,r*.2,r*.2,.02,'#ffffff',{lift:.014,glow:.9,g:G.s0})});
 for(let i=0;i<13;i++){const y=1-1.25*(i+.5)/13,r=Math.sqrt(1-y*y),a=i*2.4,d=[Math.cos(a)*r,y,Math.sin(a)*r],P=[0,1.02+L,0];b.seg([P[0]+d[0]*.05,P[1]+d[1]*.05,P[2]+d[2]*.05],[d[0]*.3,P[1]+d[1]*.28,d[2]*.3],.035,FC[i%4],{g:X.leafL,ow:0,glow:.5});b.e([d[0]*.32,P[1]+d[1]*.3,d[2]*.32],[.036,.036,.036],i%2?'#ffffff':FC[(i+1)%4],{g:G.s0,ow:0,glow:.8})}
 [[.75,'#ff4a6a'],[2.6,'#5ae0ff'],[3.9,'#8af07a'],[5.5,'#ffd23f']].forEach(([a,c])=>{const x=Math.sin(a)*.46,z=Math.cos(a)*.46;b.seg([x,.04,z],[x,.26,z],.062,c,{g:G.cyl,ow:.7});b.e([x,.15,z],[.068,.02,.068],'#ffffff',{g:G.s0,ow:0});b.seg([x,.25,z],[x,.4,z],.085,c==='#ffd23f'?'#ff4a6a':'#ffd23f',{g:G.cone,ow:.7});});hring(b,.05,.42,.03,'#ff4a6a',{ow:.6})};
D.eggking=b=>{const N=24,cy=.56,zg=i=>[-.036,0,.036,0][i%4],gp=th=>.125*Math.pow(Math.max(0,Math.cos(th)),.6);
 shell(b,()=>c_('#5a1aa0'),{glow:.1,ow:0},SHELL);
 /* 上下兩片鋸齒蛋殼 */
 for(const up of[0,1]){const M=4,ps=[],id=[];for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){const a=i/N*TAU,th=Math.atan2(Math.sin(a),Math.cos(a)),e=cy+(up?1:-1)*(gp(th)+.004)+zg(i%N)*(1+gp(th)*4),y=up?e+(1-e)*j/M:e*(1-j/M),f=fy(y),r=eggR(f)*1.035+.004;ps.push(Math.sin(a)*r,.5+(eggY(f)-.5)*1.03,Math.cos(a)*r)}for(let j=0;j<M;j++)for(let i=0;i<N;i++){const p=j*(N+1)+i,q=p+1,r=p+N+1,s=r+1;up?id.push(p,q,r,q,s,r):id.push(p,r,q,q,r,s)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setIndex(id);g.computeVertexNormals();b.add(g,TR(L),p=>mix('#ffdcb8','#fffaf0',(p.y-L)*1.3),{ow:.7})}
 for(const s of[-1,1]){dec(b,cy-.005,s*.34,.075,.082,.03,'#ffffff',{lift:.018,ow:.4,g:G.s1});dec(b,cy-.012,s*.31,.045,.055,.03,'#3a0a5a',{lift:.045,g:G.s1});dec(b,cy+.014,s*.27,.016,.018,.02,'#ffffff',{lift:.075});dec(b,.33,s*.55,.05,.03,.02,'#ff8ac0',{lift:.02});dec(b,.27,s*1.15,.07,.075,.02,s>0?'#c9a0ff':'#ffb0e4',{lift:.016,g:G.s1})}
 dec(b,.3,0,.075,.032,.02,'#6a1a4a',{lift:.018,g:G.s1});for(const s of[-1,1])dec(b,.305,s*.1,.014,.02,.02,'#ffffff',{lift:.032});
 /* 大皇冠 */
 const y0=.93+L;b.e([0,y0+.07,0],[.27,.12,.27],'#7a2ac8',{g:G.s2,ow:0});b.add(G.torus(.29,.05,6,24),new T.Matrix4().compose(V(0,y0+.02,0),QE(PI/2,0,0),V(1,1,1.5)),'#ffc22a',{ow:.8,glow:.12});for(let i=0;i<7;i++){const a=i/7*TAU,h=i?.24:.32,x=Math.sin(a),z=Math.cos(a);b.seg([x*.29,y0+.03,z*.29],[x*.36,y0+.05+h,z*.36],.095,'#ffc22a',{g:G.cone,ow:.7,glow:.12});b.e([x*.365,y0+.07+h,z*.365],i?[.036,.036,.036]:[.05,.05,.05],i?'#fff0a0':'#ff4ab8',{g:G.s0,ow:.5,glow:.4});b.e([x*.34,y0+.02,z*.34],[.035,.045,.035],['#ff4a8a','#4ad8ff','#6af08a'][i%3],{g:G.s0,ow:0,glow:.5})}
 /* 披風＋毛邊底座 */
 for(let i=0;i<7;i++){const a=PI*.42+i/6*PI*1.16,x=Math.sin(a),z=Math.cos(a);b.seg([x*.36,.5+L,z*.36],[x*.52,.03,z*.52],.15,i%2?'#7a2ac8':'#8c3ada',{g:X.leafL,flat:.35,up:[x,0,z],ow:.7})}for(let i=0;i<13;i++){const a=i/13*TAU;b.e([Math.sin(a)*.47,.06,Math.cos(a)*.47],[.085,.07,.085],'#ffffff',{g:G.s0,ow:.7})}for(const s of[-1,1])b.e([s*.36,.42+L,.17],[.05,.05,.04],'#ffc22a',{g:G.s1,ow:.7})};

/* ===== R35：第 14–16 章、新年、無盡塔的蛋 ===== */
const st35=(b,col,n,y)=>{for(let i=0;i<(n||6);i++)dec(b,(y||.45)+.16*Math.sin(i*2.3),i/(n||6)*TAU+.3,.055,.055,.03,col,{g:G.star,lift:.006,hs:.08,glow:.3})},
 pole35=(b,x,y0,y1,c)=>b.seg([x,y0+L,0],[x,y1+L,0],.022,c,{g:G.cyl,ow:.6}),
 stripe35=(b,C1,n)=>{for(let i=0;i<n;i++)band(b,0,1,C1[i%C1.length],{ow:1},i/n*TAU,TAU/n,1)},
 tassel35=(b,x,y,z,c)=>{b.seg([x,y,z],[x,y-.13,z],.035,c,{g:G.cone,ow:.5});b.e([x,y+.01,z],[.03,.03,.03],'#ffd23f',{g:G.s0,ow:.5})},
 lan35=(b,x,y,z,r,c)=>{b.e([x,y,z],[r,r*.88,r],c||'#ff3a2a',{g:G.s2,ow:.7,glow:.35});for(const s of[-1,1])b.e([x,y+s*r*.85,z],[r*.5,r*.15,r*.5],'#ffd23f',{g:G.s1,ow:.4})},
 hat35=(b,y,c,r,h)=>{b.e([0,y+L,0],[r*1.6,.03,r*1.6],c,{g:G.s2});b.seg([0,y+L,0],[.02,y+h+L,0],r,c,{g:G.cyl,ow:.8});b.e([0,y+.06+L,0],[r*1.05,.035,r*1.05],'#ffd23f',{g:G.s2,ow:0})};
D.hotair=b=>{stripe35(b,['#ff5a5a','#fff4d0','#ffb82a'],12);b.e([0,.1,0],[.25,.13,.25],'#c88a4a',{g:G.s2,ow:.8});for(let i=0;i<4;i++){const a=i*PI/2+.78;b.seg([Math.sin(a)*.22,.14,Math.cos(a)*.22],[Math.sin(a)*.33,.4,Math.cos(a)*.33],.014,'#6a4424',{g:G.cyl,ow:.4})}b.e([0,1.0+L,0],[.1,.06,.1],'#ffb82a',{g:G.s1,glow:.3});for(const [x,z]of[[.42,.15],[-.42,.1],[.1,-.45]])for(let k=0;k<3;k++)b.e([x+(k-1)*.07,.08+.03*(k%2),z],[.08,.06,.07],'#ffffff',{g:G.s1,ow:.6})};
D.windy=b=>{shell(b,(y,th)=>mix('#3aa8b8','#c8fff0',.5+.5*Math.sin(th*3+y*12)),null,SHELL);for(let i=0;i<4;i++){const a=i*PI/2+.4;b.e([Math.cos(a)*.17,.55+L+Math.sin(a)*.17,.41],[.07,.15,.03],i%2?'#ffd23f':'#ff8a5a',{g:G.s1,ow:.7,rot:[0,0,a-PI/2+.5]})}b.e([0,.55+L,.44],[.05,.05,.04],'#ff5a5a',{g:G.s1});hring(b,.86+L,.3,.025,'#ffffff',{ow:.4,glow:.4},.3);hring(b,.3+L,.46,.025,'#ffffff',{ow:.4,glow:.4},-.25);for(let i=0;i<3;i++)b.seg([0,.95+L,0],[(i-1)*.2,1.2+L-.04*Math.abs(i-1),0],.05,'#8af0d8',{g:X.leafL,ow:.6})};
D.kite=b=>{shell(b,y=>mix('#8ac840','#f0ffb0',y*1.1),null,SHELL);const c=on(.55,0);b.dAt(c.p,c.n,.2,.25,.04,'#ff5a7a',{lift:.008,ow:.7,g:G.oct||G.s2});b.dAt(c.p,c.n,.11,.14,.05,'#ffe04a',{lift:.03,ow:0,g:G.oct||G.s2});['#5ab8f0','#ffb03a','#ff8ad0'].forEach((q,i)=>dec(b,.3-.09*i,.12*(i%2?1:-1),.06,.03,.02,q,{lift:.008,ow:.5}));b.seg([.05,.95+L,0],[.22,1.28+L,0],.02,'#b8844a',{g:G.cyl,ow:.5});b.e([.24,1.32+L,0],[.08,.1,.03],'#5ab8f0',{g:G.s1,rot:[0,0,-.6]});tufts(b,9,.42,'#8ac840','#b8e860',.16,31)};
D.trapeze=b=>{stripe35(b,['#ff4a5a','#fff8ec'],12);band(b,.44,.56,'#ffd23f',{ow:1});st35(b,'#ffffff',8,.5);hring(b,.72+L,.36,.03,'#ffd23f',{ow:.5,glow:.2});b.seg([0,.95+L,0],[0,1.25+L,0],.016,'#8a5226',{g:G.cyl,ow:.5});b.seg([.0,1.24+L,0],[.2,1.18+L,0],.06,'#4aa8ff',{g:G.cone,ow:.6});for(let i=0;i<8;i++){const a=i/8*TAU;b.e([Math.sin(a)*.42,.07,Math.cos(a)*.42],[.07,.07,.07],['#ffd23f','#4aa8ff'][i%2],{g:G.s1,ow:.6})}};
D.ribbon=b=>{shell(b,y=>mix('#c86af0','#ffd0f4',y),null,SHELL);['#ffe04a','#7ad8ff','#ffffff'].forEach((c,i)=>hring(b,.28+i*.2+L,rOf(.28+i*.2)+.02,.032,c,{ow:.5,glow:.15},.28));for(const s of[-1,1]){b.e([s*.16,1.0+L,0],[.15,.1,.06],'#ff5ab8',{g:G.s1,rot:[0,0,s*.35]});b.seg([s*.04,.97+L,.04],[s*.2,.8+L,.28],.045,'#ff5ab8',{g:G.leaf,flat:.4,up:[0,0,1],ow:.6})}b.e([0,1+L,.03],[.06,.06,.06],'#ffe04a',{g:G.s1,glow:.3});for(let i=0;i<9;i++)dec(b,.2+.07*i,i*2.4,.025,.025,.015,['#ffffff','#ffe04a','#7ad8ff'][i%3],{lift:.005,ow:0})};
D.rocbird=b=>{shell(b,y=>mix('#2f3f9a','#9ab8ff',y),null,SHELL);for(const s of[-1,1])for(let k=0;k<3;k++)b.e([s*(.42+.05*k),.55+L-.11*k,-.02],[.1,.24-.04*k,.16],k%2?'#dce8ff':'#4a62c0',{g:G.s1,ow:.7,rot:[0,0,-s*.5]});const c=on(.55,0);b.dAt(c.p,c.n,.15,.2,.05,'#ffe04a',{g:G.bolt||G.star4,lift:.01,hs:.1,glow:.5});for(let i=0;i<3;i++)b.seg([0,.95+L,-.02],[(i-1)*.16,1.28+L-.06*Math.abs(i-1),-.04],.06,i%2?'#ffe04a':'#6a8aff',{g:G.horn,ow:.7});for(let i=0;i<9;i++){const a=i/9*TAU;b.seg([Math.sin(a)*.34,.06,Math.cos(a)*.34],[Math.sin(a+.8)*.5,.1,Math.cos(a+.8)*.5],.045,i%2?'#a8743a':'#c8945a',{g:G.cyl,ow:.6})}};
D.pianost=b=>{shell(b,()=>c_('#fff8ff'),null,SHELL);for(let i=0;i<14;i++)band(b,.3,.56,i%2?'#ffffff':'#f0e8ff',{ow:.6},i/14*TAU,TAU/14-.03,1);for(let i=0;i<14;i++)if(i%7!==2&&i%7!==6)dec(b,.48,i/14*TAU+.22,.035,.075,.04,'#3a3450',{lift:.008,ow:.4,g:G.box||G.s1});band(b,.56,.62,'#8a5af0');band(b,.24,.3,'#8a5af0');b.seg([.04,.94+L,0],[.04,1.28+L,0],.025,'#3a3450',{g:G.cyl,ow:.6});b.e([-.04,.97+L,0],[.1,.075,.06],'#3a3450',{g:G.s1});b.e([.13,1.24+L,0],[.1,.045,.03],'#ff5ab8',{g:G.s1,rot:[0,0,-.6]})};
D.tinytown=b=>{shell(b,y=>mix('#6ac050','#e0ffb8',y),null,SHELL);const c=on(.3,0);b.dAt(c.p,c.n,.1,.14,.04,'#a8683a',{lift:.006,ow:.7});b.e([.05,.3+L,.5],[.016,.016,.016],'#ffd23f',{g:G.s0,ow:.4});for(const s of[-1,1])dec(b,.55,s*.42,.07,.07,.03,'#ffe88a',{lift:.006,ow:.7,glow:.4});b.e([0,.98+L,0],[.4,.19,.4],'#ff5a4a',{g:G.s3||G.s2});for(let i=0;i<7;i++){const a=i/7*TAU;b.e([Math.sin(a)*.3,1.06+L,Math.cos(a)*.3],[.055,.05,.055],'#ffffff',{g:G.s1,ow:.3})}b.seg([.16,1.1+L,0],[.16,1.3+L,0],.05,'#c88a5a',{g:G.cyl,ow:.6});leafRing(b,7,'#6ad050','#4fa838')};
D.drumv=b=>{shell(b,y=>mix('#c83a2a','#ff8a5a',y),null,SHELL);band(b,.24,.3,'#ffd23f');band(b,.66,.72,'#ffd23f');for(let i=0;i<10;i++){const a=i/10*TAU,a2=a+TAU/20,p=on(.3,a).p,q=on(.66,a2).p,r=on(.3,a+TAU/10).p;b.seg([p.x*1.03,p.y,p.z*1.03],[q.x*1.05,q.y,q.z*1.05],.014,'#fff0c0',{g:G.cyl,ow:.3});b.seg([q.x*1.05,q.y,q.z*1.05],[r.x*1.03,r.y,r.z*1.03],.014,'#fff0c0',{g:G.cyl,ow:.3})}b.e([0,.93+L,0],[.25,.05,.25],'#fff6dc',{g:G.s2,ow:.7});for(const s of[-1,1]){b.seg([s*.05,.98+L,0],[s*.3,1.22+L,0],.022,'#e0b070',{g:G.cyl,ow:.5});b.e([s*.32,1.24+L,0],[.055,.055,.055],'#4ac8ff',{g:G.s1,ow:.6})}};
D.disco=b=>{const q=['#ff7ad0','#7ae0ff','#ffe86a','#ffffff','#b88aff'];for(let j=0;j<8;j++)for(let i=0;i<14;i++)band(b,j/8,(j+1)/8,q[(i*3+j*2+(i*j)%4)%5],{ow:1,glow:.12},i/14*TAU+(j%2)*TAU/28,TAU/14,1);const c=on(.56,0);for(const s of[-1,1])dec(b,.58,s*.4,.13,.13,.04,'#3a1a5a',{g:G.star,lift:.02,hs:.12,ow:.7});b.seg([-.06,.6+L,.47],[.06,.6+L,.47],.018,'#ffd23f',{g:G.cyl,ow:.4});b.seg([0,.97+L,0],[0,1.16+L,0],.025,'#c8c8e8',{g:G.cyl,ow:.5});for(const [x,y,z]of[[.3,.95,.2],[-.34,.8,.2]])b.e([x,y+L,z],[.06,.09,.02],'#ffffff',{g:G.star4,ow:.4,glow:.8})};
D.rock=b=>{shell(b,y=>mix('#1e1a2a','#5a3a5a',y),null,SHELL);for(let i=0;i<5;i++)b.seg([0,.8+L-.02*i,-.12-.02*i],[0,1.3+L-.17*i,-.1-.16*i],.07,'#e83a5a',{g:G.cone,ow:.7});const c=on(.5,0);b.dAt(c.p,c.n,.16,.16,.05,'#ffd23f',{g:G.star,lift:.01,hs:.14,glow:.4});for(let i=0;i<12;i++){const a=i/12*TAU,p=on(.2,a);b.seg([p.p.x,p.p.y,p.p.z],[p.p.x*1.25,p.p.y+.02,p.p.z*1.25],.035,'#d8e0f0',{g:G.cone,ow:.5})}hring(b,.2+L,rOf(.2)+.01,.03,'#e83a5a',{ow:.5});for(const s of[-1,1])dec(b,.68,s*.5,.05,.13,.03,'#ffd23f',{g:G.bolt||G.star4,lift:.01,glow:.4})};
D.frogking=b=>{shell(b,y=>mix('#3fa848','#b8f08a',y),null,SHELL);for(const s of[-1,1]){b.e([s*.2,.98+L,.06],[.14,.14,.14],'#58c858',{g:G.s2});b.e([s*.2,1+L,.15],[.1,.1,.06],'#ffffff',{g:G.s1,ow:.4});b.e([s*.19,1+L,.2],[.045,.055,.03],'#2a1a14',{g:G.s0,ow:0})}const c=on(.5,0);b.dAt(c.p,c.n,.24,.1,.05,'#8a2b3a',{lift:.008,ow:.8});b.dAt(c.p,c.n,.13,.05,.06,'#ff7f9f',{lift:.03,ow:0});for(const s of[-1,1])dec(b,.52,s*.75,.05,.04,.02,'#ff9ab8',{lift:.005,ow:0});for(let i=0;i<5;i++){const a=i/5*TAU;b.seg([Math.sin(a)*.1,1.07+L,Math.cos(a)*.1],[Math.sin(a)*.14,1.25+L,Math.cos(a)*.14],.04,'#ffd23f',{g:G.cone,ow:.6,glow:.2})}for(const s of[-1,1])b.e([s*.09,.3+L,.44],[.1,.07,.04],'#ff3a8a',{g:G.s1,ow:.6,rot:[0,0,s*.3]});b.e([0,.3+L,.46],[.035,.035,.03],'#ffd23f',{g:G.s0,ow:.5})};
D.digbeach=b=>{shell(b,y=>mix('#ffb85a','#fff4c8',y),null,SHELL);const c=on(.52,0);for(const s of[-1,1])b.seg([c.p.x-s*.11,c.p.y-.13,c.p.z+.02],[c.p.x+s*.11,c.p.y+.13,c.p.z-.0],.035,'#ff4a3a',{g:G.s1,ow:.6});for(let i=0;i<7;i++)dec(b,.34+.07*i,-.9+.16*i*(i%2?1:.6),.022,.022,.012,'#a8643a',{lift:.005,ow:0});rocks(b,9,.4,['#ffe09a','#f0cc7a','#ffe8b0'],12,.14);b.seg([.3,.1,.3],[.42,.62,.34],.02,'#a8703a',{g:G.cyl,ow:.5});b.e([.45,.72,.35],[.075,.1,.03],'#c8d0e0',{g:G.s1,ow:.6});for(let i=-1;i<2;i++)b.seg([0,.93+L,0],[i*.15,1.16+L-.04*Math.abs(i),.02],.06,i?'#ff9ab0':'#ffffff',{g:G.leaf,flat:.5,up:[0,0,1],ow:.6})};
D.monden=b=>{shell(b,y=>mix('#6a4ab8','#c8a8ff',y),null,SHELL);const c=on(.56,0);b.dAt(c.p,c.n,.19,.2,.06,'#ffffff',{lift:.006,ow:.9,g:G.s2});b.dAt(c.p,c.n,.1,.11,.07,'#3ac88a',{lift:.05,ow:0,g:G.s2});b.dAt(c.p,c.n,.05,.06,.07,'#2a1a14',{lift:.085,ow:0});const m=on(.3,0);b.dAt(m.p,m.n,.16,.05,.04,'#5a1a3a',{lift:.006,ow:.6});for(let i=-1;i<2;i++)b.seg([m.p.x+i*.09,m.p.y+.045,m.p.z+.04],[m.p.x+i*.09,m.p.y-.02,m.p.z+.05],.026,'#ffffff',{g:G.cone,ow:.3});for(const s of[-1,1])b.seg([s*.17,.9+L,0],[s*.34,1.2+L,0],.07,'#ffe8b0',{g:G.horn,ow:.7});for(let i=0;i<6;i++)dec(b,.3+.1*(i%3),1+i*.75,.06,.05,.02,'#8a5ad8',{lift:.005,ow:0})};
D.ruins=b=>{for(let j=0;j<6;j++)for(let i=0;i<8;i++)band(b,j/6,(j+1)/6,['#c8c09a','#b8b088','#d8d0ac'][(i*2+j)%3],{ow:1},i/8*TAU+(j%2)*TAU/16,TAU/8-.02,1);const c=on(.52,0);b.dAt(c.p,c.n,.15,.15,.05,'#8a8a6c',{lift:.008,ow:.7});b.dAt(c.p,c.n,.09,.09,.06,'#4ac088',{lift:.04,ow:.3,glow:.6});for(const [y,t]of[[.75,.7],[.3,-.8],[.62,2.5],[.82,-.4]])dec(b,y,t,.1,.06,.03,'#6ab04a',{lift:.006,ow:.5});b.seg([0,.94+L,0],[.02,1.12+L,0],.03,'#5a9a3c',{g:G.cyl,ow:.5});for(const s of[-1,1])b.e([s*.11,1.16+L,0],[.12,.045,.07],'#7ac850',{g:G.s1,rot:[0,0,s*.4]});leafRing(b,7,'#6ab04a','#4a8a34')};
D.lavavault=b=>{shell(b,(y,th)=>Math.sin(th*4+Math.sin(y*14)*1.4)>.82?c_('#ffb02a'):mix('#4a1e18','#a8503a',y),{glow:.1},SHELL);band(b,.44,.54,'#ffc83a');const c=on(.49,0);b.dAt(c.p,c.n,.09,.11,.05,'#ffe08a',{lift:.02,ow:.8,glow:.2});b.dAt(c.p,c.n,.025,.035,.06,'#4a1e18',{lift:.06,ow:0});rocks(b,8,.4,['#5a2418','#7a3424'],5,.14);for(let i=0;i<5;i++)b.seg([(i-2)*.07,.92+L,0],[(i-2)*.13,1.24+L-.05*Math.abs(i-2),0],.06,i%2?'#ffe04a':'#ff6a2a',{g:X.leafL,ow:.5,glow:.6})};
D.goldfall=b=>{shell(b,y=>mix('#e8a01a','#fff4b0',y),{glow:.15},SHELL);for(let i=0;i<7;i++)dec(b,.3+.09*i,i*2.4,.085,.085,.03,'#ffe88a',{lift:.008,ow:.7,g:G.s2});[['#ff5a8a',.5,0],['#4ac8ff',.66,1.1],['#6af08a',.66,-1.1]].forEach(([c,y,t])=>dec(b,y,t,.09,.1,.05,c,{g:G.oct||G.s1,lift:.02,ow:.7,glow:.35}));for(let i=0;i<14;i++){const a=i*2.4,r=.36+.1*(i%3)/2;b.e([Math.sin(a)*r,.05+.03*(i%2),Math.cos(a)*r],[.085,.022,.085],i%2?'#ffd23f':'#ffe88a',{g:G.s1,ow:.6,rot:[.3*Math.sin(i),0,.3*Math.cos(i)]})}for(let i=0;i<5;i++){const a=i/5*TAU;b.seg([Math.sin(a)*.15,.95+L,Math.cos(a)*.15],[Math.sin(a)*.2,1.2+L,Math.cos(a)*.2],.05,'#ffd23f',{g:G.cone,ow:.6,glow:.3})}b.e([0,.97+L,0],[.19,.05,.19],'#ffd23f',{g:G.s2,ow:.6})};
D.sharkcap=b=>{shell(b,y=>y<.42?c_('#f4f8ff'):mix('#4a7ab8','#8ab8e8',y),null,SHELL);for(let i=0;i<9;i++){const p=on(.43,(i-4)*.17);b.seg([p.p.x,p.p.y+.02,p.p.z+.01],[p.p.x,p.p.y-.07,p.p.z+.03],.035,'#ffffff',{g:G.cone,ow:.5})}for(const s of[-1,1]){if(s>0)dec(b,.66,s*.36,.06,.07,.03,'#2a1a14',{lift:.01,ow:0});else dec(b,.66,s*.36,.1,.1,.03,'#22264a',{lift:.01,ow:.5})}b.seg([0,.75+L,-.3],[0,1.02+L,-.56],.13,'#4a7ab8',{g:G.cone,flat:.4,ow:.7});b.e([0,1+L,0],[.27,.15,.24],'#22264a',{g:G.s2});b.e([0,.98+L,.16],[.42,.13,.08],'#22264a',{g:G.s2,rot:[-.25,0,0]});b.e([0,1.03+L,.25],[.06,.065,.03],'#ffffff',{g:G.s1,ow:.4});for(let i=0;i<8;i++){const a=i/8*TAU;b.e([Math.sin(a)*.42,.05,Math.cos(a)*.42],[.1,.05,.1],'#c8e8ff',{g:G.s1,ow:.5})}};
D.nymarket=b=>{shell(b,y=>mix('#d8281e','#ff6a4a',y),null,SHELL);band(b,0,.12,'#ffd23f');band(b,.84,.9,'#ffd23f');const c=on(.52,0);b.dAt(c.p,c.n,.22,.22,.03,'#ffd23f',{g:G.oct||G.s2,lift:.006,ow:.7});b.seg([c.p.x,c.p.y+.09,c.p.z+.05],[c.p.x,c.p.y-.1,c.p.z+.05],.018,'#8a1a14',{g:G.cyl,ow:0});for(const [y,w]of[[.05,.045],[-.01,.09]])b.seg([c.p.x-w,c.p.y+y,c.p.z+.05],[c.p.x+w,c.p.y+y,c.p.z+.05],.016,'#8a1a14',{g:G.cyl,ow:0});for(const s of[-1,1])b.seg([c.p.x,c.p.y-.01,c.p.z+.05],[c.p.x+s*.08,c.p.y-.1,c.p.z+.05],.015,'#8a1a14',{g:G.cyl,ow:0});for(const s of[-1,1])b.e([s*.13,1+L,0],[.13,.09,.06],'#ffd23f',{g:G.s1,rot:[0,0,s*.4],glow:.15});b.e([0,1+L,.02],[.055,.055,.055],'#d8281e',{g:G.s1});for(let i=0;i<8;i++){const a=i/8*TAU;b.e([Math.sin(a)*.42,.06,Math.cos(a)*.42],[.09,.05,.06],i%2?'#ffd23f':'#ffe88a',{g:G.s1,ow:.6,rot:[0,a,0]})}};
D.lionsq=b=>{shell(b,y=>mix('#ff9a1a','#ffe08a',y),null,SHELL);for(let i=0;i<14;i++){const a=i/14*TAU;const p=on(.8,a).p;b.e([p.x*1.1,p.y,p.z*1.1],[.085,.085,.085],i%2?'#ffffff':'#e8302a',{g:G.s1,ow:.6})}for(const s of[-1,1]){dec(b,.58,s*.42,.11,.12,.04,'#ffffff',{lift:.008,ow:.7});dec(b,.58,s*.4,.055,.07,.05,'#2a1a14',{lift:.04,ow:0});b.e([s*.26,.98+L,.05],[.09,.1,.06],'#e8302a',{g:G.s1,ow:.7})}dec(b,.46,0,.075,.055,.06,'#e8302a',{lift:.01,ow:.6});const m=on(.3,0);b.dAt(m.p,m.n,.19,.06,.05,'#ffffff',{lift:.01,ow:.7});b.seg([0,.95+L,.05],[0,1.24+L,.1],.06,'#ffd23f',{g:G.cone,ow:.7,glow:.2});for(let j=0;j<10;j++){const a=j/10*TAU;b.e([Math.sin(a)*.44,.08,Math.cos(a)*.44],[.08,.09,.08],['#e8302a','#ffffff','#2aa868'][j%3],{g:G.s1,ow:.6})}};
D.dragonst=b=>{for(let j=0;j<7;j++)for(let i=0;i<10;i++)band(b,j/7,(j+1)/7,(i+j)%2?'#ffc02a':'#ffd86a',{ow:1},i/10*TAU+(j%2)*TAU/20,TAU/10,1);band(b,.0,.12,'#e8302a');for(const s of[-1,1]){b.seg([s*.14,.94+L,-.02],[s*.3,1.28+L,-.12],.055,'#fff0c0',{g:G.horn,ow:.7});b.seg([s*.06,.42+L,.42],[s*.42,.3+L,.5],.02,'#e8302a',{g:G.cone,ow:.4});dec(b,.64,s*.4,.09,.1,.04,'#ffffff',{lift:.01,ow:.7});dec(b,.64,s*.38,.045,.06,.05,'#2a1a14',{lift:.04,ow:0})}for(let i=0;i<4;i++)b.seg([0,.98+L-.1*i,-.12-.1*i],[0,1.14+L-.13*i,-.28-.12*i],.07,'#e8302a',{g:G.cone,ow:.6});b.e([0,.42+L,.47],[.1,.07,.05],'#ffe8a0',{g:G.s1,ow:.6});b.e([.42,.14,.32],[.1,.1,.1],'#ffffff',{g:G.s2,glow:.5,ow:.7});for(const [x,z]of[[-.4,.2],[.1,-.45],[-.2,.42]])for(let k=0;k<3;k++)b.e([x+(k-1)*.08,.07+.03*(k%2),z],[.08,.06,.07],'#ffffff',{g:G.s1,ow:.5})};
D.lanternnt=b=>{shell(b,y=>mix('#c8201a','#ff7a3a',.5+.5*Math.sin(y*3)),{glow:.35},SHELL);for(let i=0;i<8;i++){const a=i/8*TAU;let p0=null;for(let k=0;k<=6;k++){const p=on(.08+.84*k/6,a).p,q=[p.x*1.02,p.y,p.z*1.02];if(p0)b.seg(p0,q,.016,'#ffc04a',{g:G.cyl,ow:0});p0=q}}b.e([0,.95+L,0],[.2,.06,.2],'#ffd23f',{g:G.s2});b.e([0,.02+L,0],[.2,.06,.2],'#ffd23f',{g:G.s2});b.seg([0,.98+L,0],[0,1.22+L,0],.018,'#8a2a1a',{g:G.cyl,ow:.5});b.e([0,1.25+L,0],[.05,.05,.05],'#ffd23f',{g:G.s1,ow:.5});for(const a of[.5,2.5,4.4])tassel35(b,Math.sin(a)*.42,.2,Math.cos(a)*.42,'#ffb02a');lan35(b,.43,.24,.18,.1,'#ffb02a')};
D.fwpier=b=>{shell(b,y=>mix('#1a1a5a','#6a4ac8',y),{glow:.05},SHELL);[[.56,0,'#ffd23f'],[.72,1.3,'#ff6ab8'],[.4,-1.2,'#6ae8ff'],[.62,2.7,'#a8ff9a'],[.34,1.9,'#ff8a5a']].forEach(([y,t,c])=>{for(let i=0;i<8;i++){const a=i/8*TAU;dec(b,y+Math.sin(a)*.1,t+Math.cos(a)*.26,.02,.02,.015,c,{lift:.008,ow:0,glow:.9})}dec(b,y,t,.04,.04,.02,'#ffffff',{lift:.01,ow:0,glow:1})});for(const [x,z,c]of[[.36,.24,'#e8302a'],[-.38,.2,'#3a8aff'],[0,-.44,'#ffb02a']]){b.seg([x,.06,z],[x,.36,z],.06,c,{g:G.cyl,ow:.7});b.seg([x,.36,z],[x,.5,z],.09,'#ffd23f',{g:G.cone,ow:.6})}for(let i=0;i<7;i++){const a=i/7*TAU;b.seg([0,.96+L,0],[Math.cos(a)*.24,1.1+L+.12*(i%2),Math.sin(a)*.24],.02,['#ffd23f','#ff8ad8','#8ae8ff'][i%3],{g:G.cone,ow:.2,glow:.9})}};
D.nian=b=>{shell(b,y=>mix('#b8204a','#ff7a8a',y),null,SHELL);for(let i=0;i<12;i++){const a=i/12*TAU,p=on(.76,a).p;b.seg([p.x,p.y,p.z],[p.x*1.5,p.y+.12,p.z*1.5],.075,i%2?'#ffd23f':'#ff8a2a',{g:G.cone,ow:.6})}for(const s of[-1,1]){dec(b,.58,s*.4,.12,.11,.04,'#ffffff',{lift:.008,ow:.8});dec(b,.57,s*.37,.055,.065,.05,'#2a1a14',{lift:.04,ow:0});b.seg([s*.2,.69+L,.4],[s*.03,.64+L,.45],.03,'#ffd23f',{g:G.s1,ow:.5});b.seg([s*.16,.92+L,0],[s*.3,1.3+L,.04],.07,'#ffd23f',{g:G.horn,ow:.8})}const m=on(.32,0);b.dAt(m.p,m.n,.2,.09,.04,'#5a1020',{lift:.006,ow:.8});for(const s of[-1,1])b.seg([m.p.x+s*.12,m.p.y+.07,m.p.z+.04],[m.p.x+s*.12,m.p.y-.06,m.p.z+.06],.035,'#ffffff',{g:G.cone,ow:.5});for(let i=0;i<10;i++){const a=i/10*TAU;b.seg([Math.sin(a)*.4,.04,Math.cos(a)*.4],[Math.sin(a)*.5,.15,Math.cos(a)*.5],.05,i%2?'#e8302a':'#ffd23f',{g:G.cyl,ow:.6})}};
[['tw1','#9ac8ff','#ffffff','#ffe08a'],['tw2','#ff9ac8','#c8fff0','#ffffff'],['tw3','#8a7af0','#d8fbff','#ffc0f4'],['tw4','#ff6a3a','#ffe08a','#ffffff'],['tw5','#2a2a8a','#9a8aff','#ffe08a'],['tw6','#6a2ad0','#ffb8f0','#ffd23f']].forEach(([k,c1,c2,c3],n)=>{D[k]=b=>{shell(b,(y,th)=>n===1?mix(['#ff8ab0','#ffd06a','#8af0a0','#7ac8ff','#c89aff'][Math.min(4,y*5|0)],'#ffffff',.25):mix(c1,c2,y+.12*Math.sin(th*4)),{glow:.1},SHELL);st35(b,c3,7,.5);hring(b,.5+L,.56,.03,c3,{ow:.5,glow:.5},.35);b.e([.52,.62+L,.1],[.06,.06,.06],c3,{g:G.s1,glow:.6});
 for(let i=0;i<5;i++){const a=i/5*TAU;b.seg([Math.sin(a)*.12,.95+L,Math.cos(a)*.12],[Math.sin(a)*.17,1.15+L+(n===5?.08:0),Math.cos(a)*.17],.045,'#ffd23f',{g:G.cone,ow:.6,glow:.25})}b.e([0,.96+L,0],[.16,.04,.16],'#ffd23f',{g:G.s2,ow:.6});for(let i=0;i<8;i++){const a=i/8*TAU;b.e([Math.sin(a)*.42,.06,Math.cos(a)*.42],[.1,.07,.1],i%2?'#ffffff':c2,{g:G.s1,ow:.6})}for(let i=0;i<n+1;i++)dec(b,.24,(i-n/2)*.2,.028,.028,.02,c3,{lift:.006,ow:.3,glow:.6})}});
const NEWK=['mushroom','bamboo','sakura','autumn','jungle','swamp','canyon','savanna','beach','glacier','aurora','storm','moon','mars','saturn','nebula','dino','temple','pyramid','pirate','haunted','pumpkin','xmas','toy','music','dessert','jelly','zodiac','dragon','heaven','ballv','windmill','gatec','geyser','bell','carnival','race','typhoon','bubble','slime','laser','champ'].concat(SE.KINDS.slice(54));
NEWK.forEach(k=>{const i=KI(k);if(i>=0&&D[k])EB[i]=D[k]});

/* ================= R7：聖誕禮物蛋（e.ev===1）＝ EB[GIFTK+r] =================
   r0 紅底白緞帶、r1 綠底金緞帶（包裝紙斜紋）、r2 金色發光底紅緞帶；十字緞帶＋頂上大蝴蝶結＋小雪花＋底座一圈小彩燈（會閃：見 giftLights）。 */
const GIFTK=900;
const GIFT=[{p:'#e2343a',p2:'#ff6f62',dot:'#ffffff',rib:'#ffffff',rib2:'#ffe2e2',bow:'#ffffff',bow2:'#d8b4b4',gl:0,st:0},
 {p:'#1d9448',p2:'#56d06e',dot:'#fff2b0',rib:'#ffc83a',rib2:'#fff0a0',bow:'#ffc83a',bow2:'#c8901a',gl:.04,st:1},
 {p:'#f0b21c',p2:'#fff0a0',dot:'#ffffff',rib:'#e2343a',rib2:'#ff7a6a',bow:'#e2343a',bow2:'#a01c22',gl:.28,st:0}];
const BULBC=['#ff3b3b','#2fd35a','#ffd23f','#ffffff','#5ab8ff','#ff7ad0'];
const RIBG={};function ribGeo(w){if(RIBG[w])return RIBG[w];const pts=[];const n=20;for(let i=0;i<=n;i++){const f=PI*i/n;pts.push(new T.Vector2(Math.max(2e-3,eggR(f)*1.035+.004),eggY(f)))}
 const g=new T.LatheGeometry(pts,3,-w/2,w);g.computeVertexNormals();return RIBG[w]=g}
const GIFT_BULBS=(()=>{const L=[];for(let i=0;i<12;i++){const a=i/12*TAU+.13;L.push([Math.sin(a)*.6,.13+.035*Math.sin(i*2.1),Math.cos(a)*.6,i])}return L})();
function giftEgg(r){const C=GIFT[r];return b=>{
 shell(b,(y,th)=>{const c=mix(C.p,C.p2,Math.min(1,y*1.1));if(C.st){const s=Math.cos(th*7+y*9);if(s>.55)c.lerp(c_('#0f6a32'),.55)}return c},{glow:C.gl},SHELL);
 // 十字緞帶（四條經線，從底到頂）＋中線亮邊
 for(let i=0;i<4;i++){const th=i*PI/2;b.add(ribGeo(.36),new T.Matrix4().compose(V(0,L,0),QE(0,th,0),V(1,1,1)),(p)=>{const a=Math.atan2(p.x,p.z)-th,aa=Math.atan2(Math.sin(a),Math.cos(a));return Math.abs(aa)<.05?c_(C.rib2):c_(C.rib)},{ow:.5,glow:r===2?.12:.05})}
 // 小雪花點綴（避開緞帶）
 const R=rng(9001+r);for(let i=0;i<10;i++){const th=(i%4)*PI/2+PI/4+(R()-.5)*.5,y=.18+((i*.37)%1)*.62;dec(b,y,th,.045+R()*.02,.045+R()*.02,.02,C.dot,{g:G.star4,lift:.012,glow:.45,roll:R()*3,keep:r!==1})}
 for(let i=0;i<8;i++){const th=(i%4)*PI/2+PI/4+(R()-.5)*.9,y=.12+R()*.75;dec(b,y,th,.018,.018,.02,C.dot,{g:G.s0,lift:.006,glow:.3})}
 // 頂上大蝴蝶結：兩個環（外深內淺）＋結＋兩條垂下的尾巴
 const by=1.02+L;
 for(const sd of[-1,1]){const q=QE(-.45,sd*.3,sd*.32),P=V(sd*.19,by+.05,.02);
  b.add(G.torus(.14,.058,6,16),new T.Matrix4().compose(P,q,V(1.45,.82,1)),C.bow,{ow:.8,glow:r===2?.1:.04});
  b.add(G.s1,new T.Matrix4().compose(P.clone().add(V(0,0,-.012)),q,V(.15,.075,.03)),C.bow2,{ow:0});
  b.seg([sd*.04,by-.02,.07],[sd*.2,by-.24,.2],.07,C.bow,{g:X.leafL,flat:.3,up:[0,.3,1],ow:.7})}
 b.e([0,by+.03,.05],[.075,.07,.065],C.bow,{g:G.s1,ow:.8});b.e([-.022,by+.06,.105],[.024,.016,.01],'#ffffff',{g:G.s0,ow:0,keep:true});
 // 雪地底座＋小雪球
 b.e([0,.02,0],[.56,.045,.56],'#f4f9ff',{g:G.s2,ow:.6});
 for(let i=0;i<5;i++){const a=i/5*TAU+.5;b.e([Math.sin(a)*.42,.06,Math.cos(a)*.42],[.1,.06,.1],i%2?'#ffffff':'#e8f2ff',{g:G.s0,ow:.5})}
 // 底座一圈彩燈：深綠電線＋燈泡（燈泡本身是亮色；閃爍光暈由 giftLights 疊加）
 b.add(G.torus(.6,.014,3,30),new T.Matrix4().compose(V(0,.15,0),QE(PI/2,0,0),V(1,1,1)),'#2a5a32',{ow:0});
 for(const [x,y,z,i] of GIFT_BULBS){b.e([x,y-.05,z],[.045,.062,.045],BULBC[i%BULBC.length],{g:G.s1,ow:.4,glow:.4,keep:true})}};}
for(let r=0;r<3;r++)EB[GIFTK+r]=giftEgg(r);
// 閃爍的燈泡光暈（兩組交替閃，像聖誕燈串）；只在 update(dt>0) 時加（縮圖不畫）
const GLT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.3,'rgba(255,255,255,.9)');gr.addColorStop(.6,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
const GLG=[0,1].map(k=>{const pos=[],cl=[],tmp=new T.Color();for(const [x,y,z,i] of GIFT_BULBS){if(i%2!==k)continue;pos.push(x,y-.05,z);tmp.set(BULBC[i%BULBC.length]);cl.push(tmp.r,tmp.g,tmp.b)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(cl,3));return g});
function giftLights(N){const inner=N.mesh&&N.mesh.parent;if(!inner)return null;const L2=GLG.map(g=>{const m=new T.PointsMaterial({map:GLT,vertexColors:true,size:.42,transparent:true,depthWrite:false,sizeAttenuation:true,fog:true});const p=new T.Points(g,m);p.renderOrder=4;inner.add(p);return p});
 const ph=Math.random()*6;return{update(t){const k=Math.sin((t+ph)*4.2)>0;L2.forEach((p,i)=>{const on=(i===0)===k;p.material.opacity=on?.95:.25;p.material.size=on?1.15:.4})},
  dispose(){L2.forEach(p=>{if(p.parent)p.parent.remove(p);p.material.dispose()})}}}
K.GIFTK=GIFTK;

/* ================= 「有特效的蛋」提示 ================= */
function canvasTex(fn,s){const c=document.createElement('canvas');c.width=c.height=s;fn(c.getContext('2d'),s);return new T.CanvasTexture(c)}
const RINGT=canvasTex((g,s)=>{const h=s/2,gr=g.createRadialGradient(h,h,0,h,h,h);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.56,'rgba(255,255,255,0)');gr.addColorStop(.74,'rgba(255,255,255,.95)');gr.addColorStop(.84,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,s,s);
 g.translate(h,h);g.fillStyle='rgba(255,255,255,.9)';for(let i=0;i<12;i++){g.rotate(TAU/12);g.beginPath();g.moveTo(-s*.012,-h*.72);g.lineTo(0,-h*.97);g.lineTo(s*.012,-h*.72);g.fill()}},128);
const SPKT=canvasTex((g,s)=>{const h=s/2,gr=g.createRadialGradient(h,h,0,h,h,h*.45);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,s,s);
 g.fillStyle='#fff';g.beginPath();for(let i=0;i<8;i++){const a=i*PI/4,r=i%2?h*.13:h*.98;g.lineTo(h+Math.cos(a)*r,h+Math.sin(a)*r)}g.closePath();g.fill()},64);
const PG={};
function ptsGeo(fx,n){const k=fx+'_'+n;if(PG[k])return PG[k];const F=SE.FX[fx],cols=(F.cols||['#ffffff']).concat([SE.FXTC[F.t|0]]);const pos=[],cl=[],tmp=new T.Color();
 for(let i=0;i<n;i++){const a=i/n*TAU,y=.12+.85*((i*.618)%1),r=.5+.08*Math.sin(i*2.3);pos.push(Math.sin(a)*r,y,Math.cos(a)*r);const c=cols[i%cols.length];if(c==='rainbow')tmp.setHSL(i/n,.9,.65);else tmp.set(c);cl.push(tmp.r,tmp.g,tmp.b)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(cl,3));return PG[k]=g}
// N：makeEgg 回傳物件；fx：SE.FX 編號。回傳 {group,update(dt,t),dispose()}；update 由包好的 makeEgg 自動呼叫
function fxHint(N,fx){const F=SE.FX&&SE.FX[fx];if(!F||!N||!N.group)return null;const t=F.t|0,tc=SE.FXTC[t]||'#ffffff';
 const save=SE.S&&SE.S.adm&&SE.S.adm.q==='save';const g=new T.Group();g.name='fxHint';N.group.add(g);
 const ring=new T.Sprite(new T.SpriteMaterial({map:RINGT,color:tc,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.8,fog:true}));ring.renderOrder=4;g.add(ring);
 const n=save?6:8+t*3,pm=new T.PointsMaterial({map:SPKT,vertexColors:true,size:.4,transparent:true,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true,fog:true});
 const pts=new T.Points(ptsGeo(fx,n),pm);pts.renderOrder=5;g.add(pts);
 let pts2=null;if(t>=2&&!save){pts2=new T.Points(ptsGeo(fx,n),pm.clone());pts2.renderOrder=5;pts2.rotation.x=PI;g.add(pts2)}  // 史詩/神話：上下兩圈反向轉
 const ph=Math.random()*10,sp=1.1+t*.35;
 const H={group:g,update(dt,tt){tt+=ph;const h=N.h||1.8;
   ring.position.y=h*.5;ring.scale.setScalar(h*(1.62+.07*Math.sin(tt*4)+.06*t));ring.material.rotation=tt*.6;ring.material.opacity=.5+.4*(.5+.5*Math.sin(tt*5.3));
   pts.scale.setScalar(h);pts.rotation.y=tt*sp;pm.size=h*(.26+.05*t)*(.75+.35*Math.abs(Math.sin(tt*6)));pm.opacity=.65+.35*Math.sin(tt*8.5);
   if(pts2){pts2.position.y=h;pts2.scale.setScalar(h);pts2.rotation.y=-tt*sp*.8;pts2.material.size=h*(.26+.05*t)*(.75+.35*Math.abs(Math.cos(tt*6)));pts2.material.opacity=.65+.35*Math.cos(tt*8.5)}},
  dispose(){if(g.parent)g.parent.remove(g);ring.material.dispose();pm.dispose();if(pts2)pts2.material.dispose()}};
 H.update(0,0);return H}
K.fxHint=fxHint;

/* 包住 makeEgg：特效提示（所有蛋 0–41）＋果凍 Q 彈 */
const JI=KI('jelly');
const _mk=SE.items.makeEgg;
SE.items.makeEgg=function(egg,opts){const xg=!!(egg&&egg.ev===1);   // R7：聖誕禮物蛋改用 EB[GIFTK+r]
 const N=_mk.call(SE.items,xg?Object.assign({},egg,{b:GIFTK+Math.max(0,Math.min(2,egg.r|0))}):egg,opts);if(!egg||!N)return N;
 const fx=egg.fx|0,jelly=!xg&&(egg.b|0)===JI;if(!(fx>0&&SE.FX&&SE.FX[fx])&&!jelly&&!xg)return N;
 const up=N.update,dp=N.dispose;let H=null,XL=null;const ph=Math.random()*10;
 N.update=function(dt,t,ex){up.call(N,dt,t,ex);
  if(xg){if(!XL&&dt>0)XL=giftLights(N);if(XL)XL.update(t)}
  if(jelly&&N.mesh){const w=Math.sin((t+ph)*5.2)*(.6+.4*Math.sin((t+ph)*.9));N.mesh.scale.set(1+.045*w,1-.06*w,1+.045*w)}
  if(fx>0){if(!H&&dt>0)H=fxHint(N,fx);if(H)H.update(dt,t)}};
 N.dispose=function(){if(H){H.dispose();H=null}if(XL){XL.dispose();XL=null}return dp.call(N)};
 return N};
})();
