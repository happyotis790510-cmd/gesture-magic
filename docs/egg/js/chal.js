/* 偷蛋小英雄 3D — chal.js（R30：機關挑戰關，第 43–54 關）
   每區幾個會動的機關。碰到只會彈開（不掉蛋、不變慢、地上不畫紅色），但守衛會趁機追上來。
   偷到蛋之後一路沒被撞＝3 顆星，撞 1–2 次＝2 顆，更多＝1 顆；第一次拿 3 顆星送一台跑步機。
   座標沿用遊戲的 px；每區 x0..x0+1400、y 70..730，巢在 x0+230/480/730/980/1230，機關排在巢與巢中間。 */
(()=>{const T=THREE,SE=window.SE,PI=Math.PI,TAU=PI*2,S=Math.sin,C=Math.cos;let X=null,R=null,cur=-1,L=[],T0=0,inv=0,bv=[0,0],hits=0,car=null,lx=0,told={},flash=0;
const X1=355,X2=605,X3=855,X4=1105,XX=[X1,X2,X3,X4];
const mod=(a,b)=>((a%b)+b)%b,cl=(v,a,b)=>Math.max(a,Math.min(b,v));
/* ---------- 每關的機關 ---------- */
const ball=(y,dir,v,ph)=>({k:'ball',y,dir,v,ph}),bar=(x,y,len,w,ph)=>({k:'bar',x,y,len,w,ph:ph||0}),gate=(x,w,ph,h)=>({k:'gate',x,w,ph,h:h||115}),gey=(x,y,ph,per)=>({k:'gey',x,y,ph,per:per||2.8}),bell=(x,w,ph)=>({k:'bell',x,w,ph}),
 carr=(x,dir,v,n,ph)=>({k:'car',x,dir,v,n,ph:ph||0}),tor=(cx,cy,ax,ay,w1,w2,ph)=>({k:'tor',cx,cy,ax,ay,w1,w2,ph}),bub=(hx,hy,v)=>({k:'bub',hx,hy,v}),slime=(x,y,dy,per,ph)=>({k:'slime',x,y,dy,per,ph}),las=(x,per,ph,on)=>({k:'las',x,per,ph,on:on||.42});
const gcol=(x,o,per)=>[130,275,420,565,690].map((y,i)=>gey(x,y,((i%2)*.5+o)%1,per));
const LV={
 42:()=>[ball(120,-1,230,0),ball(255,1,190,300),ball(385,-1,270,700),ball(520,1,210,1000),ball(655,-1,250,450)],
 43:()=>[bar(X1,240,150,1.15),bar(X2,540,160,-1.2,1),bar(X3,240,160,-1.3,2),bar(X4,530,165,1.35,.5)],
 44:()=>[gate(X1,.75,0,130),gate(X2+125,.95,2,122),gate(X4,1.15,4,115)],
 45:()=>[...gcol(X1,0,3),...gcol(X2,.25,3),...gcol(X3,.5,2.8),...gcol(X4,.75,2.6)],
 46:()=>[bell(X1,1.25,0),bell(X2,1.45,1.6),bell(X3,1.6,3),bell(X4,1.8,.8)],
 47:()=>[bar(X1,385,215,1.15),gate(X2,1,1,120),bell(X3,1.6,0),...gcol(X4,0,2.6),ball(120,-1,240,200),ball(655,1,240,600)],
 48:()=>[carr(X1,1,280,1),carr(X2,-1,330,1,200),carr(X3,1,360,2,100),carr(X4,-1,390,2,300),carr(X4+125,1,300,1,500)],
 49:()=>[tor(X1,385,90,270,.6,1.1,0),tor(X2,385,90,280,.8,.9,2),tor(X3,385,95,280,.7,1.2,4),tor(X4,385,90,280,.9,1,1),tor(730,385,420,120,.5,.8,3)],
 50:()=>[bub(X1,200,215),bub(X2,560,225),bub(X3,200,235),bub(X4,560,245),bub(730,385,205)],
 51:()=>[slime(X1,230,280,1.7,0),slime(X1,560,-300,1.7,.5),slime(X2,385,300,1.5,.2),slime(X3,230,300,1.5,.6),slime(X3,560,-300,1.5,.1),slime(X4,385,-300,1.35,.4)],
 52:()=>[las(X1,3,0,.42),las(X2,3,.72,.42),las(X3,2.7,.4,.45),las(X4,2.5,.1,.46),tor(480,385,60,240,.5,1,1),tor(980,385,60,240,.6,1.1,3)],
 53:()=>[gate(X1,1,0,132),las(X2,3,.3,.34),carr(X3,-1,340,1,0),bar(X4,385,185,1.35),tor(480,385,50,250,.5,.9,2),slime(X4+125,300,280,1.5,.3)]};
/* ---------- 造型 ---------- */
const BC=[['#4a7af0','#ffffff'],['#ff5a6a','#fff0a8'],['#ffb52a','#ffffff'],['#3fc27a','#fff6d0'],['#9a6af0','#ffe0ff']],CC=['#ff4a4a','#3a8aff','#ffc02a','#42c46a','#b06af0'],SC=['#5fdc6a','#ff8ac0','#5ac8ff','#ffc84a'];
const face=(m,x,y,z,s,ry)=>{for(const q of[-1,1]){const cx=x+q*.42*s;m.sph([.17*s,.23*s,.1*s],'#ffffff',[cx,y,z],.1,null,10);m.sph([.095*s,.14*s,.06*s],'#2a1a1a',[cx,y-.02*s,z+.075*s],0,null,8);m.sph(.04*s,'#ffffff',[cx+.03*s,y+.06*s,z+.13*s],.8,null,6)}m.tor(.14*s,.035*s,'#5a2a2a',[x,y-.3*s,z+.05*s],[0,0,PI],0,PI,10)};
function mk(o,i){const g=R.grp(),K=X.K;o.g=g;o.ph=o.ph||0;if(SE.chK[o.k]){SE.chK[o.k].mk(o,g,R,i);return}
 if(o.k==='ball'){const c=BC[i%5];o.m=R.grp(g);o.m.position.y=1.75;R.add('ball'+i%5,m=>{m.sph(1.7,c[0],[0,0,0],0,null,22);for(let k=0;k<6;k++){const a=k/6*TAU;m.sph([.42,.42,.14],c[1],[C(a)*1.62,S(a)*1.62,.0],.1,[PI/2,0,0],10)}m.tor(1.71,.13,c[1],null,[0,0,0],.1,TAU,30);m.sph([.4,.4,.16],c[1],[0,0,1.6],.1);m.sph([.4,.4,.16],c[1],[0,0,-1.6],.1)},{to:o.m,ol:1});o.R=36}
 else if(o.k==='bar'){const l=o.len*K;R.add('hub',m=>{m.cyl(.95,1.15,.7,'#b0703a',[0,.35,0],null,0,16);m.cyl(.5,.6,2,'#ffd23f',[0,1,0],null,.15,14);m.sph(.62,'#ff6a4a',[0,2.15,0],.2,null,14)},{to:g,ol:1});o.m=R.grp(g);o.m.position.y=1.35;
  R.add('arm'+o.len,m=>{for(const s of[-1,1]){m.box(l,.34,.42,'#8a5a30',[s*l/2,0,0]);for(let k=0;k<4;k++)m.box(l*.17,.86,.2,k%2?'#ffffff':'#ff8a3a',[s*l*(.28+k*.2),.12,.0],null,.06);m.sph(.5,'#ffd23f',[s*l,0,0],.35,null,12)}},{to:o.m,ol:1})}
 else if(o.k==='gate'){o.n=14;o.m=[];for(let k=0;k<o.n;k++){const q=R.add('brick'+k%2,m=>{m.box(1.7,3,2.3,k%2?'#c8875a':'#d89a68',[0,1.5,0]);m.box(1.86,.4,2.36,'#f0d0a0',[0,3.05,0]);for(const s of[-1,1])m.box(.5,.6,.7,'#f0d0a0',[0,3.5,s*.7]);m.box(1.76,.12,2.34,'#8a5a3a',[0,1,0]);m.box(1.76,.12,2.34,'#8a5a3a',[0,2,0])},{to:g,ol:1});q.position.z=(75+k*50-385)*K;o.m.push(q)}g.position.set(o.wx*K,0,385*K)}
 else if(o.k==='gey'){R.add('vent',m=>{m.tor(1.25,.42,'#b8a890',[0,.16,0],[PI/2,0,0],0,TAU,14);m.cyl(1.1,1.1,.12,'#4fd8ec',[0,.16,0],null,.4,16)},{to:g});o.m=R.add('jet',m=>{m.lat([[.95,0],[.7,1.2],[.62,2.6],[.95,3.6],[1.5,4],[1.2,4.3],[0,4.5]],'#7ae4ff',[0,0,0],null,1,.45,14);for(let k=0;k<7;k++){const a=k/7*TAU;m.sph([.5,.42,.5],'#f0fdff',[C(a)*1.25,3.9+S(k*2)*.2,S(a)*1.25],.5,null,8)}},{to:g});o.b=R.add('bubs',m=>{for(let k=0;k<6;k++){const a=k/6*TAU;m.sph(.24+.08*(k%2),'#e8fcff',[C(a)*.6,.35+(k%3)*.22,S(a)*.6],.5,null,8)}},{to:g});g.position.set(o.wx*K,0,o.y*K);o.R=44}
 else if(o.k==='bell'){R.add('rail',m=>{for(const s of[-1,1]){m.cyl(.32,.42,7.6,'#8a5a34',[0,3.8,s*17.2],null,0,12);m.sph(.6,'#ffd23f',[0,7.9,s*17.2],.2,null,12)}m.cyl(.2,.2,34.4,'#a8703e',[0,7.4,0],[PI/2,0,0],0,10)},{to:g,ol:1});o.m=R.grp(g);
  R.add('bell',m=>{m.cyl(.1,.1,3.4,'#6a4a30',[0,5.7,0]);m.lat([[1.95,.7],[2,1],[1.6,1.6],[1.35,2.8],[1,3.7],[.4,4.1],[0,4.15]],'#ffc02a',[0,0,0],null,1,.15,22);m.tor(1.97,.16,'#e88a1a',[0,.85,0],[PI/2,0,0],.1,TAU,24);m.sph(.5,'#c86a1a',[0,.6,0],0,null,12);m.sph(.32,'#8a5a34',[0,7.4,0]);face(m,0,2.3,1.42,1.15)},{to:o.m,ol:1});g.position.set(o.wx*K,0,385*K);o.R=52}
 else if(o.k==='car'){o.m=[];for(let k=0;k<o.n;k++){const c=CC[(i+k*2)%5],q=R.grp(g);R.add('car'+c,m=>{m.sph([1.45,.85,2.35],c,[0,.95,0],0,null,16);m.sph([1.1,.8,1.15],'#bfeaff',[0,1.65,-.2],.15,null,14);m.sph([1.02,.4,1],c,[0,2.12,-.25],0,null,12);for(const s of[-1,1])for(const z of[-1,1]){m.cyl(.55,.55,.42,'#2a2a34',[s*1.3,.55,z*1.35],[0,0,PI/2],0,14);m.cyl(.28,.28,.46,'#ffffff',[s*1.3,.55,z*1.35],[0,0,PI/2],.1,10)}for(const s of[-1,1])m.sph([.28,.24,.14],'#fff6b0',[s*.7,1.05,2.15],1,null,8);m.box(.6,.05,3.2,'#ffffff',[0,1.72,0],null,.05);m.box(2.4,.12,.6,c,[0,2,-2.2]);for(const s of[-1,1])m.box(.12,.7,.4,'#2a2a34',[s*.8,1.65,-2.1])},{to:q,ol:1});if(o.dir<0)q.rotation.y=PI;o.m.push(q)}R.add('road',m=>{m.box(4,.06,35,'#4a5266',[0,.05,0]);for(let k=0;k<11;k++)m.box(.22,.08,1.7,'#fff2b0',[0,.06,-16+k*3.2],null,.1);for(const s of[-1,1])m.box(.18,.08,35,'#ffffff',[s*1.8,.06,0],null,.1)},{to:g});g.position.set(o.wx*K,0,400*K)}
 else if(o.k==='tor'){o.m=[];for(let k=0;k<6;k++){const q=R.add('tw'+k,m=>{const r=.55+k*.34;m.tor(r,.27+k*.035,k%2?'#dfe9f6':'#8fb2dc',null,[PI/2,0,0],0,TAU,20);m.sph([.24,.2,.24],'#8fd06a',[r+.1,.1,0],.1,null,6)},{to:g});q.position.y=.4+k*.62;o.m.push(q)}R.add('twf',m=>face(m,0,2.7,1.75,1.25),{to:g});o.R=44}
 else if(o.k==='bub'){o.m=R.add('bub',m=>{m.sph(1.5,'#7ad4ff',[0,0,0],.28,null,20);m.tor(1.5,.1,'#ffffff',null,[0,0,0],.4,TAU,28);m.sph([.36,.24,.14],'#ffffff',[-.7,.95,.95],.9,[0,0,.6],8);face(m,0,.15,1.42,1.3);for(const s of[-1,1])m.sph([.2,.12,.08],'#ff9ac0',[s*.95,-.15,1.15],.1,null,8)},{to:g,ol:1});o.m.position.y=1.7;o.R=38;o.x=o.wx;o.y=o.hy;o.pop=0}
 else if(o.k==='slime'){const c=SC[i%4];o.m=R.add('slime'+c,m=>{m.sph([1.75,1.35,1.75],c,[0,1.2,0],.12,null,20);m.sph([1.9,.35,1.9],c,[0,.35,0],.12,null,18);m.sph([.4,.22,.16],'#ffffff',[-.7,2.1,.95],.8,[0,0,.5],8);face(m,0,1.35,1.62,1.5);for(const s of[-1,1])m.sph([.24,.13,.1],'#ff9ab8',[s*1,.95,1.38],.1,null,8);m.cone(.35,.6,c,[0,2.65,0],null,.12,10)},{to:g,ol:1});o.R=44}
 else if(o.k==='las'){R.add('post',m=>{for(const s of[-1,1]){m.cyl(.75,.95,.7,'#5a6a90',[0,.35,s*17.2],null,0,12);m.cyl(.42,.5,2.4,'#c8d2e4',[0,1.6,s*17.2],null,0,12);m.sph(.62,'#3af0ff',[0,2,s*(17.2-.25)],1,null,12);m.box(1.3,.24,1.1,'#ffd23f',[0,2.95,s*17.2],null,.2)}},{to:g,ol:1});o.m=R.add('beam',m=>{m.cyl(.34,.34,33.6,'#eaffff',[0,2,0],[PI/2,0,0],1,8);for(let k=0;k<12;k++)m.tor(.62,.12,'#3af0ff',[0,2,-15.5+k*2.8],null,1,TAU,12);m.cyl(.2,.2,33.6,'#3af0ff',[0,1,0],[PI/2,0,0],1,6)},{to:g});o.w=R.add('warn',m=>{for(let k=0;k<24;k++)m.sph(.13,'#8af6ff',[0,2,-16+k*1.4],1,null,6)},{to:g});o.m.castShadow=o.w.castShadow=false;g.position.set(o.wx*K,0,400*K)}}
/* ---------- 每幀：移動＋碰撞 ---------- */
let H=null;const seg=(px,py,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,u=cl(((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1),0,1);return[ax+dx*u,ay+dy*u]};
function upd(o,dt,t){const K=X.K,P=X.PL,g=o.g;if(SE.chK[o.k]){SE.chK[o.k].up(o,dt,t);return}if(Z.jump||Z.ride)lx=P.x;
 if(o.k==='ball'){const x=o.x0+30+mod(o.ph+o.dir*o.v*t,1340),e=Math.min(1,Math.min(x-o.x0-30,o.x0+1370-x)/60);o.x=x;g.position.set(x*K,0,o.y*K);g.scale.setScalar(Math.max(.01,e));o.m.rotation.z=-o.dir*o.v*t*K/1.7;if(e>.6)circ(x,o.y,o.R)}
 else if(o.k==='bar'){const a=o.ph+o.w*t,ex=C(a)*o.len,ey=S(a)*o.len;g.position.set(o.wx*K,0,o.y*K);o.m.rotation.y=-a;const q=seg(P.x,P.y,o.wx-ex,o.y-ey,o.wx+ex,o.y+ey),d=Math.hypot(P.x-q[0],P.y-q[1]);if(d<25){const s=o.w>0?1:-1,r=((q[0]-o.wx)*C(a)+(q[1]-o.y)*S(a))>0?1:-1;H=H||[-S(a)*s*r,C(a)*s*r]}}
 else if(o.k==='gate'){const c=400+235*S(o.w*t+o.ph);o.c=c;for(let k=0;k<o.n;k++){const y=75+k*50,d=Math.abs(y-c)-o.h+12,h=cl(d/34,0,1);const m=o.m[k];m.position.y=-3.9*(1-h);m.visible=h>.02}
  const side=lx<o.wx?-1:1;if((Math.abs(P.x-o.wx)<34||(lx-o.wx)*(P.x-o.wx)<0)&&Math.abs(P.y-c)>o.h-6&&P.knock<=0){P.x=o.wx+side*35;if(Math.abs(bv[0])<60)H=H||[side,0]}}
 else if(o.k==='gey'){const u=mod(t/o.per+o.ph,1),on=u<.4,wn=u>.76;const h=on?cl(u/.06,0,1)*cl((.4-u)/.05,0,1):0;o.m.visible=h>.02;o.m.scale.set(.9+.1*S(t*17),Math.max(.02,h*(.95+.05*S(t*23))),.9+.1*C(t*19));o.b.visible=wn;if(wn){o.b.position.y=S(t*16+o.y)*.18+.1;o.b.scale.setScalar(.6+(u-.76)*3)}if(h>.5)circ(o.wx,o.y,o.R)}
 else if(o.k==='bell'){const a=o.w*t+o.ph,y=400+275*S(a);o.m.position.z=(y-385)*K;o.m.rotation.x=-C(a)*.3;circ(o.wx,y,o.R)}
 else if(o.k==='car'){for(let k=0;k<o.n;k++){const s=mod(o.ph+k*840/o.n+o.v*t,840),y=o.dir>0?-20+s:820-s,q=o.m[k],e=cl(Math.min(s,840-s)/60,0,1);q.position.z=(y-400)*K;q.position.y=Math.abs(S(t*13+k))*.05;q.scale.setScalar(Math.max(.01,e));if(e>.6&&Math.abs(P.x-o.wx)<48&&Math.abs(P.y-y)<66)H=H||[P.x<o.wx?-1:1,o.dir*.5]}}
 else if(o.k==='tor'){const x=o.wx+o.ax*S(o.w1*t+o.ph),y=o.cy+o.ay*S(o.w2*t+o.ph*1.7);g.position.set(x*K,0,y*K);o.m.forEach((q,k)=>{q.rotation.y=-t*(9-k);q.position.x=S(t*5+k*.7)*.12*k;q.position.z=C(t*4.3+k*.7)*.1*k});circ(x,y,o.R)}
 else if(o.k==='bub'){const dx=P.x-o.x,dy=P.y-o.y,d=Math.hypot(dx,dy)||1;if(o.pop>0){o.pop-=dt;g.scale.setScalar(o.pop>.25?.01:1-o.pop*3.9);if(o.pop<=0)g.scale.setScalar(1);if(o.pop>.2){o.x=o.wx;o.y=o.hy}}else{const near=d<430&&P.x>SE.BASE_X1+60,tx=near?P.x:o.wx,ty=near?P.y:o.hy,ex=tx-o.x,ey=ty-o.y,q=Math.hypot(ex,ey)||1,v=Math.min(o.v*SE.S.adm.chal,q*3);o.vx=(o.vx||0)+(ex/q*v-(o.vx||0))*Math.min(1,dt*2.2);o.vy=(o.vy||0)+(ey/q*v-(o.vy||0))*Math.min(1,dt*2.2);o.x+=o.vx*dt;o.y+=o.vy*dt;if(d<o.R+16&&inv<=0){circ(o.x,o.y,o.R);o.pop=2.4;X.spawnParts(o.x,o.y,1.6,'#c8f4ff',14,200)}}
  g.position.set(o.x*K,S(t*2.4+o.hx)*.25,o.y*K);o.m.rotation.z=S(t*3+o.hx)*.12;o.m.rotation.y=cl((P.x-o.x)/500,-.7,.7)}
 else if(o.k==='slime'){const u0=t/o.per+o.ph,n=Math.floor(u0),u=u0-n,a=n%2,j=cl((u-.28)/.72,0,1),e=j*j*(3-2*j),y=o.y+o.dy*(a?1-e:e),h=S(j*PI)*4.4,sq=u<.28?S(u/.28*PI)*.28:0;g.position.set(o.wx*K,h,y*K);o.m.scale.set(1+sq-h*.03,1-sq+h*.05,1+sq-h*.03);if(h<1.5)circ(o.wx,y,o.R)}
 else if(o.k==='las'){const u=mod(t/o.per+o.ph,1),on=u<o.on,wn=u>.8;o.m.visible=on;o.w.visible=wn&&S(t*40)>-.2;if(on){o.m.scale.set(1+.12*S(t*50),1,1);o.m.position.y=S(t*31)*.03;if((Math.abs(P.x-o.wx)<26||(lx-o.wx)*(P.x-o.wx)<0)&&P.knock<=0){const s=lx<o.wx?-1:1;P.x=o.wx+s*28;H=H||[s,0]}}}}
function circ(x,y,r){const P=X.PL,dx=P.x-x,dy=P.y-y,d=Math.hypot(dx,dy);if(d<r+16&&!H)H=d>1?[dx/d,dy/d]:[-1,0]}
/* ---------- 換章時建立／收掉 ---------- */
const Z=SE.chZ;function clear(){if(R){L.forEach(o=>R.g.remove(o.g));L=[]}Z.reset();cur=-1}
function build(c){clear();cur=c;if(c*SE.CHL<SE.CH0)return;if(!R){R=SE.tmx.rig('ch',['#ffffff','#ffffff','#ffffff']);X.scene.add(R.g)}
 for(let j=0;j<SE.CHL;j++){const bi=c*SE.CHL+j,x0=SE.BIOMES[bi].x0;(LV[bi]||SE.chLV[bi]||(()=>[]))().forEach((o,i)=>{o.x0=x0;o.bi=bi;o.wx=x0+(o.x!=null?o.x:o.cx!=null?o.cx:o.hx!=null?o.hx:700);mk(o,i);L.push(o)})}}
function step(dt){const P=X.PL;if(cur!==SE.chap)build(SE.chap);
 const rode=Z.pre(dt,lx);if(rode){lx=P.x;bv=[0,0]}
 if(P.carry!==car){if(P.carry&&!car)hits=0;car=P.carry}
 if(!L.length||P.x<SE.BASE_X1-200){lx=P.x;bv[0]=bv[1]=0;return}
 if(Math.abs(P.x-lx)>220)lx=P.x; // 傳送過來的不算穿牆
 const dw=Z.slow>0?dt*.12:dt;T0+=dw*(SE.S.adm.chal||1)*(SE.chap===SE.CTW?1+Math.min(.35,.035*SE.S.tw.n):1);inv=Math.max(0,inv-dt);flash=Math.max(0,flash-dt);
 const b=SE.biomeAt(P.x);if(b>=SE.CH0&&!told[b]){told[b]=1;const B=SE.BIOMES[b];X.U.say(B.tip)}
 if(P.knock<=0){P.x+=bv[0]*dt;P.y+=bv[1]*dt;P.y=cl(P.y,SE.BOUNDS.y0,SE.BOUNDS.y1);const k=Math.exp(-dt*6);bv[0]*=k;bv[1]*=k}else bv[0]=bv[1]=0;
 H=null;for(const o of L){const far=Math.abs(o.x0+700-P.x)>1900;o.g.visible=!far;if(!far){const k2=SE.chK[o.k];if(k2)Z.setLx(lx);upd(o,o.k==='bull'||o.k==='bub'||o.k==='boss'?dw:dt,T0);if(k2)lx=Z.post()}}
 Z.post();if(H&&(rode||Z.big>0||Z.ride))H=null;if(H&&inv<=0&&SE.play&&SE.play.shield()){H=null;inv=.95}
 if(H&&inv<=0&&P.knock<=0){const n=Math.hypot(H[0],H[1])||1;bv=[H[0]/n*760,H[1]/n*760];inv=.95;flash=.6;if(P.carry&&SE.biomeAt(P.x)===P.carry.b)hits++;X.spawnParts(P.x,P.y,1.6,'#ffe14a',14,240);try{X.U.sfx.drop()}catch(e){}if(navigator.vibrate)try{navigator.vibrate(35)}catch(e){}if(!told.hit){told.hit=1;X.U.say('撞到會彈開，看準了再過！')}}
 lx=P.x}
const nstar=()=>hits===0?3:hits<=2?2:1;
function star(g,x,y,r,on){g.beginPath();for(let i=0;i<10;i++){const a=-PI/2+i*PI/5,q=i%2?r*.48:r;g.lineTo(x+C(a)*q,y+S(a)*q)}g.closePath();g.lineWidth=5;g.lineJoin='round';g.strokeStyle='#4a2a12';g.stroke();g.fillStyle=on?'#ffd23f':'#a89a90';g.fill()}
/* 抱著蛋的時候，頭上顯示現在還能拿幾顆星 */
function draw(g,t){const P=X.PL;Z.draw(g,t);if(!P.carry||P.carry.b<SE.CH0||P.knock>0)return;const q=X.toScreen(P.x,P.y,6.6),n=nstar();for(let i=0;i<3;i++)star(g,q.x+(i-1)*27,q.y+(i===1?-6:0),i<n?12+(flash>0?0:S(t*5+i)):9,i<n);if(flash>0){g.font='900 40px "Noto Sans TC",sans-serif';g.textAlign='center';g.fillText('💥',q.x,q.y+46)}}
function draw3(){if(R)R.U.uPw.value=.4}
function init(c){X=c;Z.init(c,{hit:(x,y)=>{H=H||[x,y]},L:()=>L});SE.on('deposit',d=>{const e=d&&d.egg;if(e&&e.b===107&&Z.won[107])Z.twUp();else if(e&&Z.won[e.b])setTimeout(()=>Z.resetBoss(e.b),1500);if(!e||e.b<SE.CH0)return;const n=nstar();SE.emit('stars',{n,b:e.b});const s=SE.S,old=s.cst[e.b]||0;hits=0;if(n>old){s.cst=Object.assign({},s.cst,{[e.b]:n});SE.mark();SE.saveSoon()}
  setTimeout(()=>{X.U.banner('⭐'.repeat(n)+(n===3?' 完美過關！':''));X.U.say(n===3?'三顆星！完全沒有被撞到，太厲害了！':n===2?'兩顆星！再來一次，不要被撞到，就有三顆星！':'一顆星！過關了！');if(n===3)X.starBurst(X.PL.x,X.PL.y,1.6,'rb');
   if(n===3&&old<3&&SE.tmUI){const id=SE.rollTm(e.b,null,true);if(id)setTimeout(()=>SE.tmUI.reveal(id),1600)}},e.boss?2600:900)})}
SE.chal={init,step,draw,draw3,clear,LV,total:c=>{let n=0;for(let j=0;j<SE.CHL;j++)n+=SE.S.cst[c*SE.CHL+j]||0;return n},_d:()=>({L,hits,inv,T0}),_t:v=>T0=v,_hit:(x,y,x0,t)=>{const P=X.PL,sx=P.x,sy=P.y,sl=lx,sk=P.knock,sb=bv;P.x=x;P.y=y;lx=x0;bv=[0,0];H=null;for(const o of L)if(o.k!=='bub'&&!SE.chK[o.k]&&Math.abs(o.wx-x)<(o.k==='ball'?9e9:420))upd(o,0,t);const r=!!H||Math.abs(P.x-x)>1;P.x=sx;P.y=sy;lx=sl;bv=sb;H=null;return r}};
})();
