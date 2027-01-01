/* 偷蛋小英雄 3D — chap.js（R16）
   1. 章節：換章、章節地圖、終點傳送門
   2. 守衛招式：每章一種。場地分上中下三道；紅色＝等一下會被打、綠色＝安全。永遠至少留一道安全
      危險區跟著玩家一起移動，所以跑再快也看得到預告。被打中只會變慢，被守衛追上才算被抓
   3. 特殊蛋（彩虹、頭目、禮物）：圖案泡泡＋光柱＋語音，按一下飛過去，不用認字 */
(()=>{const SE=window.SE,$=id=>document.getElementById(id),T=THREE;let X=null,M=null,cd=0,inv=0,strips=[],props=[],told=false,SP=null,pil=[],portal=null,porT=0,going=false,lastSay=0,xmCd=30,bossCd=20,fails=0;
const LN=[[70,290],[290,510],[510,730]],mid=i=>(LN[i][0]+LN[i][1])/2,laneOf=y=>y<290?0:y<510?1:2,adj=i=>i===1?(Math.random()<.5?0:2):1;
/* 每章：預告秒數、冷卻、打中變慢幾秒、奇景圖（沿用特效的道具圖） */
const MV=[{T:1.25,cd:4.6,s:.6,p:5},{T:1.05,cd:3.8,s:.7,p:1},{T:.85,cd:3.4,s:.8,p:11},{T:.8,cd:3.2,s:.8,p:3},{T:.75,cd:3,s:.9,p:2},{T:.7,cd:2.8,s:.9,p:4},{T:.65,cd:2.6,s:1,p:0}];
const spd=()=>SE.pSpeed(X.PL.carry);
/* 一招＝一到三拍；每拍決定哪幾道危險。k：0 衝刺 1 連丟 2 黏地板 3 震波牆 4 瞬移 5 分身 */
function beats(k,o){const one=i=>[0,1,2].map(j=>j===i),but=i=>[0,1,2].map(j=>j!==i);
 if(k===0)return[{d:()=>one(laneOf(X.PL.y)),fx:'dash'}];
 if(k===1)return[0,1,2].map(()=>({d:()=>one(laneOf(X.PL.y))}));
 if(k===2){return[{d:()=>{const y=laneOf(X.PL.y),s=adj(y);return but(s)},hold:1}]}
 if(k===3)return[{d:()=>but(adj(laneOf(X.PL.y)))}];
 if(k===4)return[{d:()=>one(laneOf(X.PL.y)),fx:'tele'}];
 return[{d:()=>but(adj(laneOf(X.PL.y)))},{d:()=>but(adj(laneOf(X.PL.y)))}]}
function startMove(G){const c=SE.chap,boss=X.PL.carry&&X.PL.carry.boss,lose=SE.S.lose[G.bi]||0;let ks=[c<6?c:Math.random()*6|0];
 if(lose<3&&(c===6||boss&&c>0)){let k2=boss&&c<6?c-1:Math.random()*6|0;if(k2!==ks[0])ks.push(k2)}
 M={G,q:ks.flatMap(k=>beats(k)),i:-1,t:0,T:0,lose,p:MV[c].p};next()}
function next(){M.i++;if(M.i>=M.q.length){const m=MV[SE.chap],b=X.PL.carry&&X.PL.carry.boss;cd=m.cd*SE.ch.tune.cd*(1+.15*M.lose)*(b?.8:1);M=null;return}
 const b=M.q[M.i],m=MV[SE.chap];M.d=b.d();M.b=b;M.hold=0;M.t=0;M.T=Math.max(M.i?m.T*.92:m.T,.42+225/Math.max(80,spd()*(X.PL.slow>0?.5:1)))+.1*M.lose;
 if(!told){told=true;X.U.say('紅色會痛，快跑到綠色！')}else if(M.i===0)try{X.U.sfx.tick()}catch(e){}}
function clear(){M=null;cd=.3;strips.forEach(s=>s.visible=false)}
function strike(){const P=X.PL,G=M.G,b=M.b,m=MV[SE.chap],v=spd(),gap=Math.max(140,v*.28);
 for(let i=0;i<3;i++)if(M.d[i])burst(i,M.p);
 const g2=b.fx?gap:gap*SE.ch.tune.gap;if(G.st==='chase'&&G.x-P.x>g2){G.x=P.x+g2;if(b.fx)G.y=mid(laneOf(P.y))}
 if(b.fx==='tele'&&M.d[laneOf(P.y)]&&G.st==='chase'){G.x=P.x+gap*.8}
 touch();if(b.hold)M.hold=b.hold;else next()}
function touch(){const P=X.PL;if(inv>0||!M||!M.d[laneOf(P.y)])return;const m=MV[SE.chap];P.slow=m.s*SE.ch.tune.slow;inv=P.slow+1;X.spawnParts(P.x,P.y,1.4,'#ffffff',16,240);try{X.U.sfx.drop()}catch(e){}if(navigator.vibrate)try{navigator.vibrate(40)}catch(e){}}
/* R20：小玩家不喜歡地板紅色＋變慢，整組招式關掉（要恢復改成 true） */
const MOVES=false;
function moves(dt){if(!MOVES){X.PL.slow=0;return}const P=X.PL,c=P.carry;inv=Math.max(0,inv-dt);P.slow=Math.max(0,(P.slow||0)-dt);
 const G=c&&SE.S.tut>=4&&P.knock<=0&&P.x>SE.BASE_X1+140?X.GUARDS[c.b]:null,ok=G&&(G.st==='wake'||G.st==='chase');
 if(!ok){if(M||cd!==.3)clear();P.slow=c?P.slow:0;return}
 if(!M){cd-=dt;if(cd<=0)startMove(G);if(!M)return}
 M.t+=dt;if(M.hold>0){M.hold-=dt;touch();if(M&&M.hold<=0)next();return}
 if(M.t>=M.T)strike()}
/* ---------- 地面預告與奇景 ---------- */
function mk(){for(let i=0;i<3;i++){const m=new T.Mesh(new T.PlaneGeometry(90,11),new T.MeshBasicMaterial({color:'#ff3030',transparent:true,opacity:.4,depthWrite:false,fog:false}));m.rotation.x=-Math.PI/2;m.position.set(0,.09,mid(i)*X.K);m.renderOrder=3;m.visible=false;X.scene.add(m);strips.push(m)}
 for(let i=0;i<16;i++){const s=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,fog:false}));s.center.set(.5,0);s.visible=false;s.renderOrder=27;X.scene.add(s);props.push({s,t:9})}
 for(let i=0;i<2;i++){const m=new T.Mesh(new T.CylinderGeometry(1.5,1.9,26,18,1,true),new T.MeshBasicMaterial({transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}));m.renderOrder=5;m.visible=false;X.scene.add(m);pil.push(m)}
 const g=new T.Group(),r=new T.Mesh(new T.TorusGeometry(3.1,.42,10,36),new T.MeshBasicMaterial({color:'#ffd23f'})),d=new T.Mesh(new T.CircleGeometry(2.9,32),new T.MeshBasicMaterial({color:'#9a6bff',transparent:true,opacity:.75,side:T.DoubleSide}));const cv=document.createElement('canvas');cv.width=cv.height=256;const tx=new T.CanvasTexture(cv),sp=new T.Sprite(new T.SpriteMaterial({map:tx,transparent:true,depthWrite:false,fog:false}));sp.scale.set(4.4,4.4,1);sp.position.set(-.6,3.2,.4);sp.renderOrder=6;
 [r,d].forEach(m=>{m.position.y=3.2;m.rotation.y=-.9});g.add(r,d,sp);g.position.set((SE.BOUNDS.x1-10)*X.K,0,385*X.K);X.scene.add(g);portal={g,r,d,cv,tx,k:''}}
const TX={},ptex=i=>TX[i]||(TX[i]=(()=>{const t=new T.TextureLoader().load('art/fx_pr'+i+'.webp');return t})());
function burst(lane,p){let n=0;for(const o of props){if(o.t<.55||n>=6)continue;o.t=-n*.025;o.x=X.PL.x-700+n*230+Math.random()*60;o.z=mid(lane)+Math.random()*60-30;o.s.material.map=ptex(p);o.s.material.needsUpdate=true;n++}}
function draw3(dt,t){const P=X.PL;for(let i=0;i<3;i++){const m=strips[i];m.visible=!!M;if(!M)continue;const u=Math.min(1,M.t/M.T),dng=M.d[i];m.position.x=P.x*X.K;m.material.color.set(dng?'#ff2a2a':'#3dff6a');m.material.opacity=M.hold>0&&dng?.5:dng?.16+.34*u*(.75+.25*Math.sin(t*22)):.26+.08*Math.sin(t*8)}
 for(const o of props){o.t+=dt;const u=o.t/.55;o.s.visible=u>0&&u<1;if(!o.s.visible)continue;const k=u<.25?u/.25:u>.7?(1-u)/.3:1;o.s.position.set(o.x*X.K,.05,o.z*X.K);o.s.scale.set(4.2*(.6+.4*k),5*k+.01,1)}
 let pi=0;const put=(n,col)=>{const m=pil[pi++];if(!m)return;m.visible=true;m.position.set(n.x*X.K,13,n.y*X.K);m.material.color.set(col);m.material.opacity=.34+.16*Math.sin(t*4);m.rotation.y=t};
 if(SP&&SE.inCh(SP.n.bi)&&SP.n.egg===SP.e)put(SP.n,SP.k==='rainbow'?['#ff6a8a','#ffd23f','#6aff9a','#6ac8ff','#c88aff'][(t*4|0)%5]:SP.k==='boss'?'#ffc020':'#ff5a5a');
 const bn=bossNest(SE.chap);if(bn.egg&&bn.egg.boss&&!(SP&&SP.n===bn))put(bn,'#ffc020');for(;pi<pil.length;pi++)pil[pi].visible=false;
 const nx=SE.chap+1,vis=nx<SE.NCN&&Math.abs(P.x-SE.BOUNDS.x1)<1600;portal.g.visible=vis;if(vis){const op=SE.chOpen(nx),k=nx+(op?'o':'x');portal.r.rotation.z=t*1.4;portal.d.material.opacity=.6+.2*Math.sin(t*3);if(k!==portal.k){portal.k=k;const g=portal.cv.getContext('2d');g.clearRect(0,0,256,256);g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.font='900 '+(op?150:120)+'px "Noto Sans TC",sans-serif';if(op){g.lineWidth=26;g.strokeStyle='#4a2a12';g.strokeText(nx+1,128,134);g.fillStyle='#ffe14a';g.fillText(nx+1,128,134)}else g.fillText('🔒',128,134);portal.tx.needsUpdate=true;portal.r.material.color.set(op?'#ffd23f':'#8a8f98');portal.d.material.color.set(op?SE.CHAPS[nx][1]:'#5a5f68')}
  if(P.x>SE.BOUNDS.x1-70&&Math.abs(P.y-385)<150&&!P.carry&&P.knock<=0&&!X.isModal()){porT+=dt;if(porT>.3&&!going){porT=-2.5;if(op)go(nx);else locked()}}else if(porT>0)porT=0;else porT=Math.min(0,porT+dt)}}
const locked=c=>{if(c>=SE.NCN){const s=c===SE.CNY?(SE.S.tut<4?'先學會偷蛋，再來逛廟會':'新年活動結束了，明年再來'):'打開第 10 章，就能爬無盡塔！';X.U.toast('🔒 '+s);X.U.say(s);return}const t=SE.chTop(),n=SE.STARNEED-SE.chStars(t);if(t>=7&&n>0){X.U.toast('🔒 👟 練快一點，或再拿 '+n+' 顆 ⭐');X.U.say('還沒打開喔。去跑步機練快一點，或是在這一章再拿 '+n+' 顆星星！')}else{X.U.toast('🔒 👟 再練快一點就能打開！');X.U.say('還沒打開喔，去跑步機練快一點！')}};
/* ---------- 2D：躲開方向、頭目皇冠、特殊蛋方向 ---------- */
function tri(g,x,y,a,s,c){g.save();g.translate(x,y);g.rotate(a);g.scale(s,s);g.beginPath();g.moveTo(24,0);g.lineTo(-10,-20);g.lineTo(-10,20);g.closePath();g.lineWidth=5;g.lineJoin='round';g.strokeStyle='#4a2a12';g.stroke();g.fillStyle=c;g.fill();g.restore()}
function draw(g,t){const P=X.PL,[CW,CH]=X.size();
 if(M&&M.d[laneOf(P.y)]){const y=laneOf(P.y),s=[0,1,2].filter(i=>!M.d[i]).sort((a,b)=>Math.abs(a-y)-Math.abs(b-y)||0);if(s.length){const up=s[0]<y,q=X.toScreen(P.x,P.y,2),b=Math.sin(t*14)*6;tri(g,q.x-58,q.y+(up?-34-b:44+b),up?-Math.PI/2:Math.PI/2,1.5,'#3dff6a');if(s.length>1&&y===1)tri(g,q.x-58,q.y+44+b,Math.PI/2,1.5,'#3dff6a')}}
 if(P.slow>0){const q=X.toScreen(P.x,P.y,4);g.font='30px sans-serif';g.textAlign='center';g.fillText('💫',q.x,q.y)}
 const bn=bossNest(SE.chap),G=X.GUARDS[bn.bi];if(bn.egg&&bn.egg.boss||P.carry&&P.carry.boss){const q=X.toScreen(G.x,G.y,7);if(q.z<1&&q.x>-30&&q.x<CW+30){g.font='40px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('👑',q.x,q.y+Math.sin(t*4)*3)}}
 if(SP&&SP.im&&SE.inCh(SP.n.bi)&&!P.carry&&!P.chased){const q=X.toScreen(SP.n.x,SP.n.y,1.5);const off=q.z>1||q.x<60||q.x>CW-60;if(off){const s=SP.n.x>P.x?1:-1,cx=s>0?CW-(CW>CH?190:96):96,cy=CH*.72,b=Math.sin(t*6)*5;g.save();g.beginPath();g.arc(cx,cy,30,0,7);g.fillStyle='#fff8dc';g.fill();g.lineWidth=5;g.strokeStyle='#ffb21f';g.stroke();g.drawImage(SP.im,cx-25,cy-25,50,50);g.restore();tri(g,cx+s*(44+b),cy,s>0?0:Math.PI,.9,'#ffd23f')}}}
/* ---------- 頭目蛋：每章第 6 區最裡面那個巢，10 分鐘一次 ---------- */
const bossNest=c=>X.NESTS[(c*SE.CHL+SE.CHL-1)*5+4],ready=c=>c*SE.CHL<SE.CH1&&SE.S.tut>=4&&Date.now()-((SE.S.boss||{})[c]||0)>600000;
function roll(n){if(n===bossNest(SE.chap)&&ready(SE.chap)){const fx=Math.random()<.5?SE.rollFx():0;return{b:n.bi,r:2,s:1,m:Math.random()<.35?2:1,fx,boss:1}}return SE.wantRoll(SE.rollEgg(n.bi,n.depth),n.bi)}
const winable=SE.canWin;
/* ---------- 特殊蛋提示 ---------- */
function setSP(n,k){SP={n,k,e:n.egg,left:45,im:null,said:0};const e=n.egg;try{const c=SE.items.thumb('egg',{b:e.b,r:e.r,s:0,m:e.m||0,ev:e.ev,pid:e.pid},128);SP.im=c;const g=$('spCv').getContext('2d');g.clearRect(0,0,128,128);g.drawImage(c,0,0,128,128)}catch(err){}
 $('spCh').textContent=SE.inCh(n.bi)?'':SE.chLab(SE.chOf(n.bi));$('spCh').style.display=SE.inCh(n.bi)?'none':'';$('spEgg').dataset.k=k;$('spK').textContent=k==='boss'?'👑':k==='xmas'?'🎁':'🌈'}
const sayEgg=()=>X.U.say(SP.k==='boss'?'頭目蛋出現了！按這顆蛋！':SP.k==='xmas'?'聖誕禮物蛋來了！按這顆蛋！':'彩虹蛋來了！按這顆蛋！');
function endSP(){SP=null;$('spEgg').classList.remove('show')}
function rainbow(){const ok=X.NESTS.filter(n=>!n.taken&&!(n.egg&&n.egg.boss)&&SE.chOpen(SE.chOf(n.bi))&&winable(n.bi)&&(!SP||SP.n!==n)),inn=ok.filter(n=>SE.inCh(n.bi)),L=inn.length&&Math.random()<.7?inn:ok,n=L[Math.random()*L.length|0]||X.NESTS[2];n.egg=SE.rollEgg(n.bi,n.depth,true);n.egg.r=Math.max(n.egg.r,1);setSP(n,'rainbow');X.U.banner('🌈🥚');SE.emit('rainbow',{bi:n.bi})}
function sec(){if(!X||going)return;const P=X.PL,bn=bossNest(SE.chap);
 if(ready(SE.chap)&&!bn.taken&&!(bn.egg&&bn.egg.boss))bn.egg=roll(bn);
 if(SP){if(SP.n.egg!==SP.e){endSP();return}const hide=!!P.carry||P.chased||X.isModal()||SE.S.tut<4;$('spEgg').classList.toggle('show',!hide);if(hide)return;SP.left--;$('spEgg').style.setProperty('--p',(100*SP.left/45)+'%');if(SP.said===0){SP.said=1;sayEgg()}else if(SP.said===1&&SP.left<=29){SP.said=2;sayEgg()}if(SP.left<=0){const k=SP.k;endSP();if(k==='boss')bossCd=180}return}
 if(SE.S.tut<4||P.carry)return;bossCd--;xmCd--;
 if(bossCd<=0&&bn.egg&&bn.egg.boss&&winable(bn.bi)){bossCd=180;setSP(bn,'boss');return}
 if(xmCd<=0){const n=X.NESTS.find(n=>SE.inCh(n.bi)&&n.egg&&n.egg.ev&&winable(n.bi));if(n){xmCd=75;setSP(n,'xmas')}}}
function flyEgg(){if(!SP||going)return;const P=X.PL;if(P.carry||P.knock>0||X.isModal())return;
 if(SE.S.slots.length>=SE.cap()){X.U.toast('🥚❌ 孵化器滿了，先賣一些寵物');X.U.say('孵化器滿了，先賣掉一些寵物');const b=$('bPets');b.classList.add('hop');setTimeout(()=>b.classList.remove('hop'),6000);return}
 const n=SP.n,land=()=>{P.x=Math.max(SE.BASE_X1+40,n.x-330);P.y=Math.max(120,Math.min(690,n.y));X.snap();X.starBurst(P.x,P.y,1.4,'rb');$('spEgg').classList.remove('show');X.U.say('就在前面，快去偷！')};
 X.starBurst(P.x,P.y,1.4,'rb');if(SE.inCh(n.bi))land();else go(SE.chOf(n.bi),land)}
/* ---------- 換章 ---------- */
function apply(c){SE.chap=c;SE.S.ch=c;clear();X.GUARDS.forEach(G=>{G.x=G.hx;G.y=G.hy;G.st='sleep';G.face=-1});X.NESTS.forEach(n=>{if(SE.inCh(n.bi)&&!n.egg&&!n.taken)n.egg=roll(n)});if(SP){$('spCh').textContent=SE.chLab(SE.chOf(SP.n.bi));$('spCh').style.display=SE.inCh(SP.n.bi)?'none':''}bossCd=Math.min(bossCd,12)}
function go(c,after){if(going||!X)return;const P=X.PL;if(P.carry){X.U.toast('先把蛋帶回家');X.U.say('先把蛋帶回家，再換地圖');return}if(!SE.chOpen(c)){locked(c);return}
 going=true;const f=$('chFade');f.style.setProperty('--c',SE.CHAPS[c][1]);f.querySelector('b').textContent=SE.chLab(c);f.classList.add('show');
 setTimeout(()=>{try{apply(c);P.x=SE.SPAWN.x+330;P.y=SE.SPAWN.y+12;SE.world.setChapter(P.x);if(after)after();X.snap();SE.mark();SE.saveSoon();SE.emit('chapter',{c})}catch(e){console.error('[chap]',e)}
  setTimeout(()=>{f.classList.remove('show');going=false;if(!after){X.U.banner((c>=SE.NCN?SE.chLab(c)+' ':'')+SE.chName(c));X.U.say(c===SE.CNY?'新年廟會！偷到蛋，就有紅包！':c===SE.CTW?'無盡塔，現在第 '+(SE.S.tw.n*6+1)+' 樓！':SE.chName(c)+'！')}},420)},330)}
function openMap(){if(X.PL.carry){X.U.toast('先把蛋帶回家');X.U.say('先把蛋帶回家，再換地圖');return}const G=$('chG'),s=SE.S,top=SE.chTop();G.innerHTML='';
 const ord=[...(SE.NY.on()?[SE.CNY]:[]),SE.CTW,...Array.from({length:SE.NCN},(_,i)=>i)];for(const c of ord){const op=SE.chOpen(c),b=document.createElement('button');b.className='chc'+(c>=SE.NCN?' sp':'')+(op?'':' lock')+(c===SE.chap?' now':'')+(c===top&&c!==SE.chap?' hint':'');b.style.setProperty('--c',SE.CHAPS[c][1]);
  const n=document.createElement('b');n.className='cn';n.textContent=SE.chLab(c);b.appendChild(n);const p=X.U.petThumb(SE.pidOf(c*SE.CHL,2),0,0,!op);p.classList.add('cp');b.appendChild(p);
  const nm=document.createElement('span');nm.className='cm';nm.textContent=SE.CHAPS[c][0];b.appendChild(nm);
  const e=document.createElement('div');e.className='ce';if(op){for(let j=0;j<SE.CHL;j++){const i=document.createElement('i'),bi=c*SE.CHL+j;if([0,1,2].some(r=>s.index[SE.pidOf(bi,r)]))i.className='on';e.appendChild(i)}}else{const q=document.createElement('i');q.className='bar';const need=c>=SE.NCN?1e9:Math.log(1+SE.BIOMES[c*SE.CHL].req),k=document.createElement('u');k.style.width=Math.round(100*Math.min(1,Math.log(1+s.sp)/need))+'%';q.appendChild(k);e.append('👟',q)}b.appendChild(e);
  const d=document.createElement('div');d.className='cd';d.textContent=c===SE.CTW?(op?'🗼 '+(s.tw.n*6+1)+' 樓':'🔒 第 10 章'):c===SE.CNY?'🧧 '+s.ny.n:c*SE.CHL>=SE.CH0&&op?'⭐ '+SE.chal.total(c)+'/18':(op?(winable(c*SE.CHL+5)?'😄 ':winable(c*SE.CHL+2)?'😮 ':'😰 '):'🔒 ')+'🌶️'.repeat(Math.min(4,1+(c/2.4|0)));b.appendChild(d);
  if((s.star||{})[c]){const w=document.createElement('span');w.className='cw';w.textContent='👑';b.appendChild(w)}if(SP&&SE.chOf(SP.n.bi)===c){const w=document.createElement('span');w.className='cs';w.textContent=$('spK').textContent;b.appendChild(w)}
  b.onclick=()=>{if(!op){b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake');locked(c);return}X.U.closeModal();if(c===SE.chap){X.U.say('你已經在'+SE.CHAPS[c][0]+'了');return}go(c)};
  if(op){const w=document.createElement('div');w.className='cx';const ms=SE.missing(c);
   if(ms.length){const q=document.createElement('span');q.className='cq';q.appendChild(X.U.petThumb(ms[0],0,0,true));const n2=document.createElement('i');n2.textContent='?'+ms.length;q.appendChild(n2);q.onclick=ev=>{ev.stopPropagation();X.U.closeModal();X.U.say('帶你去找牠！');SE.findPet(ms[0])};w.appendChild(q)}else{const q=document.createElement('span');q.className='cq ok';q.textContent='💯';w.appendChild(q)}
   if((c>=8||c===7)&&c!==SE.CTW)SE.CHEST.forEach((n,i)=>{const got=s.sbx[c+'_'+i],can=!got&&SE.chStars(c)>=n,h=document.createElement('span');h.className='cc'+(got?' got':can?' can':'');h.innerHTML='<u>'+(got?'✅':'🎁')+'</u><i>'+n+'</i>';h.onclick=ev=>{ev.stopPropagation();if(SE.openChest(c,i))X.U.closeModal()};w.appendChild(h)});b.appendChild(w)}
  else if(c===SE.chTop()+1&&c>=8){const w=document.createElement('div');w.className='cx tip';w.textContent='或 ⭐ '+SE.chStars(c-1)+'/'+SE.STARNEED;b.appendChild(w)}
  G.appendChild(b)}
 X.U.openModal('mCh');{const q=G.querySelector('.hint')||G.querySelector('.now');if(q)q.scrollIntoView({block:'center'})}X.U.say('要去哪一章冒險？')}
function init(ctx){X=ctx;mk();$('bMap').onclick=()=>{if(!X.isModal())openMap()};$('spEgg').onclick=flyEgg;
 SE.on('deposit',d=>{fails=0;const e=d&&d.egg;if(e&&e.boss){const c=SE.chOf(e.b),s=SE.S,first=!(s.star||{})[c];s.boss=Object.assign({},s.boss,{[c]:Date.now()});s.star=Object.assign({},s.star,{[c]:1});SE.mark();SE.saveSoon();setTimeout(()=>{X.U.banner('👑 頭目蛋到手！');X.U.say(first?'太厲害了！'+SE.CHAPS[c][0]+'過關，拿到皇冠！':'太厲害了！頭目蛋到手！')},700)}});
 SE.on('caught',()=>{clear();if(++fails===3){fails=0;setTimeout(()=>{X.U.toast('👟 去跑步機練快一點，再來挑戰！',3500);X.U.say('去跑步機練快一點，再來挑戰！')},1500)}})}
SE.ch={tune:{cd:.6,gap:1.2,slow:1.15},init,moves,draw,draw3,roll,rainbow,sec,go,apply,want:s=>s.tut<4?0:Number.isInteger(s.ch)&&s.ch>=0&&s.ch<SE.NCH&&SE.chOpen(s.ch)?s.ch:(()=>{let t=0;for(let c=0;c<SE.NCN;c++)if(s.sp>=SE.BIOMES[c*SE.CHL].req)t=c;return t})(),get going(){return going},_dbg:()=>({M:M&&{i:M.i,t:M.t,T:M.T,d:M.d,n:M.q.length,hold:M.hold},SP:SP&&{k:SP.k,bi:SP.n.bi,left:SP.left},cd,inv}),_sp:(n,k)=>setSP(n,k)};
})();
