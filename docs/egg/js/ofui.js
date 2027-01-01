/* 偷蛋小英雄 3D — ofui.js（R32／R33：衣櫃。六套用金幣買；另外 10 套要收集指定的 4 隻寵物，集滿自動免費解鎖） */
(()=>{const T=THREE,SE=window.SE,$=id=>document.getElementById(id);let U,sel=0,pv=null,raf=0,shown=false;const thumbs={};
const pal=()=>SE.ROLES[SE.role].pal;
/* 每次換衣服都會產生新模型，舊的要把幾何收掉，手機才不會越玩越慢（材質是共用的，不能收） */
const free=v=>{if(!v||!v.group)return;v.group.traverse(o=>{if(o.isMesh&&o.geometry)o.geometry.dispose()})};
function stage(id){const st=SE.fx._stage();st.sc.traverse(o=>{if(o.isLight)o.intensity*=o.isDirectionalLight?.72:.84});const v=SE.actors.makePlayer(pal(),id);st.holder.add(v.group);st.sc.background=new T.Color(id?SE.OF[id].c:'#7ad08a').lerp(new T.Color('#3a3468'),.45);st.cam.fov=30;return{st,v}}
function draw(s,cv,t,dt,o){const R=SE.fx._pr(),c=s.st.cam,W=cv.width,H=cv.height;s.v.update(dt,t,{moving:o.run,running:o.run>0,face:1});s.v.group.rotation.y=o.a;c.position.set(0,3.5,o.z||7.7);c.lookAt(0,1.5,0);c.aspect=W/H;c.updateProjectionMatrix();R.setSize(W,H,false);R.render(s.st.sc,c);cv.getContext('2d').drawImage(R.domElement,0,0,W,H,0,0,W,H)}
function stop(){cancelAnimationFrame(raf);raf=0;if(pv){free(pv.v);pv=null}}
function play(id,cv){stop();cv=cv||$('ofBig');const me=pv=stage(id),t0=performance.now();let l=t0;const f=now=>{if(pv!==me)return;raf=requestAnimationFrame(f);if(document.hidden||now-l<28)return;const dt=Math.min(.06,(now-l)/1000),e=(now-t0)/1000;l=now;draw(me,cv,now/1000,dt,{run:e%7>3.5?1:0,a:-.25+Math.max(0,e-1.8)*.8})};raf=requestAnimationFrame(f)}
function thumb(id){const k=SE.role+id;if(!thumbs[k]){const c=document.createElement('canvas');c.width=c.height=180;const s=stage(id);for(let i=0;i<4;i++)s.v.update(.1,1+i*.1,{moving:0,face:1});draw(s,c,1.5,.03,{run:0,a:-.2,z:8});free(s.v);thumbs[k]=c}const c=document.createElement('canvas');c.width=c.height=180;c.getContext('2d').drawImage(thumbs[k],0,0);return c}
const own=id=>!id||!!SE.S.of[id];
function wear(id){SE.S.ofe=id;SE.mark();SE.saveSoon();SE.emit('outfit',{id});U.say(id?SE.OF[id].v:'換回原本的衣服')}
const has=p=>!!SE.S.index[p];
/* 要收集的寵物：有的是彩色打勾，沒有的是剪影；點一下會唸在哪一關 */
function setRow(k){const w=document.createElement('div');w.className='ofset';k.set.forEach(p=>{const bi=SE.biOfPid(p),b=document.createElement('button');b.className='ofp'+(has(p)?' ok':'');const c=U.petThumb(p,0,0,!has(p));b.appendChild(c);const t=document.createElement('small');t.textContent=has(p)?'✓':SE.isSp(bi)?SE.CHAPS[SE.chOf(bi)][0].slice(0,2):'第'+(bi+1)+'關';b.appendChild(t);b.onclick=()=>{U.sfx.tick();U.say(SE.PETS[p].n+(has(p)?'，已經有了':'，在'+(SE.isSp(bi)?SE.CHAPS[SE.chOf(bi)][0]:'第'+(bi+1)+'關')+'，'+SE.BIOMES[bi].name))};w.appendChild(b)});return w}
function info(){const s=SE.S,I=$('ofInf'),id=sel,k=SE.OF[id];I.textContent='';I.style.setProperty('--c',k?k.c:'#5fcf55');const add=(c,t)=>{const d=document.createElement('div');d.className=c;d.textContent=t;I.appendChild(d);return d};
 add('ty',k?k.e+' '+k.t:'🎒 原本');add('n',k?k.n:'小探險家');if(k&&k.set)I.appendChild(setRow(k));else if(k&&k.need&&!own(id)){const q=k.need(),w=add('ofneed','');w.innerHTML='<b>'+k.ic+' '+k.h+'</b><i><u style="width:'+Math.min(100,100*q[0]/q[1])+'%"></u></i><small>'+Math.min(q[0],q[1])+' / '+q[1]+'</small>'}else add('d',own(id)?'已經是你的了，隨時可以換':'買了就永遠是你的');const b=document.createElement('button');b.className='tb buy';const on=(s.ofe||0)===id;
 if(own(id)){b.textContent=on?'✓ 穿著中':'穿上';b.disabled=on;b.onclick=()=>{U.sfx.buy();wear(id);render(1)}}
 else if(k.need){const q=k.need(),op=SE.chOpen(k.c2);b.classList.add('go');if(q[0]>=q[1]){b.textContent='🎁 領取';b.onclick=()=>{U.closeModal();setTimeout(()=>check(true),350)}}else{b.textContent=op?'🧭 帶我去 '+SE.CHAPS[k.c2][0]:'🔒 還沒打開';b.onclick=()=>{U.closeModal();if(SE.chap===k.c2)U.say(k.h+'，加油！');else SE.ch.go(k.c2)}}}
 else if(k.set){const miss=k.set.filter(p=>!has(p)),near=miss.filter(p=>SE.chOpen(SE.chOf(SE.biOfPid(p))))[0];b.classList.add('go');
  if(!miss.length){b.textContent='🎁 領取';b.onclick=()=>{U.closeModal();setTimeout(()=>check(true),350)}}
  else{b.textContent=(near!=null?'🧭 帶我去找 ':'🔒 收集 ')+(4-miss.length)+'/4';b.onclick=()=>{if(near==null){U.say('還有寵物在後面的關卡，先繼續闖關');b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake');return}const bi=SE.biOfPid(near);U.closeModal();SE.findPet(near);setTimeout(()=>{},900)}}}
 else{const c=document.createElement('span');c.textContent='🪙 '+SE.fmt(k.p);b.append(c);if(s.coins<k.p)b.classList.add('poor');b.onclick=()=>{if(own(id))return;if(s!==SE.S){render(1);return}if(s.coins<k.p){c.textContent='還差 '+SE.fmt(k.p-s.coins);U.say('金幣不夠喔，再多偷幾顆蛋');b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake');return}
  s.coins-=k.p;s.of[id]=1;U.sfx.hatch();wear(id);U.refreshHUD();render(1)}}I.appendChild(b)}
function render(keep){const s=SE.S,G=$('ofG'),bd=$('mOf').querySelector('.body'),y=bd.scrollTop;G.textContent='';$('ofN').textContent=Object.keys(s.of).length+'/'+SE.OFN;
 [0,...SE.OFORD].forEach(id=>{const k=SE.OF[id],b=document.createElement('button');b.className='tmc'+(own(id)?'':' no')+((s.ofe||0)===id?' on':'')+(sel===id?' sel':'');b.dataset.id=id;b.style.setProperty('--c',k?k.c:'#8fe08a');b.appendChild(thumb(id));const n=document.createElement('span');n.textContent=k?k.n:'小探險家';const m=document.createElement('small');m.textContent=!k?'原本的':own(id)?k.e+' '+k.t:k.set?'🐾 '+k.set.filter(has).length+'/4':k.need?k.ic+' '+Math.min(...k.need())+'/'+k.need()[1]:k.e+' '+SE.fmt(k.p);b.append(n,m);
  if((s.ofe||0)===id){const u=document.createElement('span');u.className='use';u.textContent='穿著中';b.appendChild(u)}b.onclick=()=>{sel=id;U.sfx.tick();U.say(k?k.t+'，'+k.n:'小探險家');G.querySelectorAll('.tmc').forEach(x=>x.classList.toggle('sel',+x.dataset.id===id));info();play(id);bd.scrollTo({top:0,behavior:'smooth'})};G.appendChild(b)});info();if(keep)bd.scrollTop=y}
function open(){U.openModal('mOf');sel=SE.S.ofe||0;render();play(sel);U.say('今天要穿哪一套？')}
/* ---------- 集滿了：跳出解鎖畫面（借用開跑步機那個彈窗），直接穿上 ---------- */
let rev=false;
function check(now){if(rev||U.isModal()||!SE.roleOK||SE.S.tut<4)return;if(!now&&(SE.isCarry&&SE.isCarry()||SE._px>SE.BASE_X1))return;const id=SE.ofReady();if(!id)return;rev=true;const s=SE.S,k=SE.OF[id],C=$('mTmGet').querySelector('.card');s.of[id]=1;s.ofe=id;SE.mark();SE.saveSoon();
 C.classList.remove('open');C.style.setProperty('--gc',k.c);$('tgEgg').textContent='🎁';$('tgCv').getContext('2d').clearRect(0,0,800,450);$('tgK').textContent=k.need?k.ic+' '+k.h+'，達成！':'集滿 4 隻寵物，免費解鎖！';$('tgN').textContent=k.n;$('tgM').textContent=k.e+' '+k.t+'時裝　已經幫你穿上囉';U.openModal('mTmGet');U.say(k.need?'達成了！有禮物！':'寵物集滿了！有禮物！');
 setTimeout(()=>{SE.emit('outfit',{id});if(!$('mTmGet').classList.contains('show')){rev=false;return}C.classList.add('open');U.sfx.hatch();play(id,$('tgCv'));U.say('新衣服！'+k.v)},1100)}
function init(){U=SE.ui;$('bOf').onclick=()=>{if(!U.isModal())open()};SE.on('modal',d=>{if(!d||!d.on){stop();rev=false}});setInterval(()=>check(),1500);
 setInterval(()=>{$('bOf').classList.toggle('xm',$('xmHud').classList.contains('show')||$('nyHud').classList.contains('show'));const on=SE.roleOK&&SE.S.tut>=4&&!U.isModal()&&!(SE.isCarry&&SE.isCarry());if(on!==shown){shown=on;$('bOf').classList.toggle('show',on)}},250)}
SE.ofUI={init,open,free,thumb,check};
})();
