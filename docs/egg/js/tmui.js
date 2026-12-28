/* 偷蛋小英雄 3D — tmui.js（R29：開到跑步機的揭曉畫面、「我的跑步機」選單、站上跑步機時的換造型按鈕） */
(()=>{const T=THREE,SE=window.SE,$=id=>document.getElementById(id);let U,sel=0,pv=null,raf=0,thumbs={},shown=false,busy=false;
const mul=(id,s)=>'×'+(+SE.tmkMul(id,s).toFixed(1)),stars=n=>'★'.repeat(n)+'☆'.repeat(SE.TMSTAR-n);
/* 預覽：借用特效收藏頁那個畫布，不多開一個 3D 畫面（手機有數量上限） */
/* 看板內容：遊戲裡用原本那片螢幕，預覽時另外畫一片 */
const SG=new T.PlaneGeometry(3.7,1.85);
function board(id){const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');g.fillStyle='#0d1620';g.fillRect(0,0,256,128);g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.font='900 74px sans-serif';g.fillStyle='#62ff9a';g.fillText('×'+SE.TMK[id].mul,128,68);const x=new T.CanvasTexture(c),m=new T.MeshBasicMaterial({map:x}),o=new T.Mesh(SG,m);o.position.set(SE.tmx.L/2-1.4,3.35,-SE.tmx.D/2+.2);o.rotation.x=-.45;o.translateZ(.09);o.userData.free=()=>{x.dispose();m.dispose()};return o}
function stage(id){const st=SE.fx._stage();st.sc.background=null;const r=id?SE.tmx.make(id):null;if(r)st.holder.add(r.g);st.cam.fov=30;st.sc.traverse(o=>{if(o.isLight)o.intensity*=o.isDirectionalLight?.66:.8});if(r)r.g.add(board(id));return{st,r,free(){if(r){st.holder.remove(r.g);r.g.traverse(o=>o.userData.free&&o.userData.free());r.free()}}}}
function draw(S,cv,t,dt,o){o=o||{};const W=cv.width,H=cv.height,R=SE.fx._pr(),c=S.st.cam;S.r.bs=13;S.r.update(dt,t,o.run==null?1:o.run);const a=o.a||0;c.position.set(Math.sin(a)*18.4,9.6,Math.cos(a)*18.4);c.lookAt(0,1.95,-.7);c.aspect=W/H;c.updateProjectionMatrix();R.setSize(W,H,false);const ca=R.getClearAlpha();R.setClearAlpha(0);const k=SE.TMK[S.r.id];if(!S.bg)S.bg=new T.Color(k.pal[0]).lerp(new T.Color('#5a4a9a'),.45);S.st.sc.background=o.clear?null:S.bg;R.render(S.st.sc,c);R.setClearAlpha(ca);const g=cv.getContext('2d');g.clearRect(0,0,W,H);g.drawImage(R.domElement,0,0,W,H,0,0,W,H)}
function stop(){cancelAnimationFrame(raf);raf=0;if(pv){pv.free();pv=null}}
function play(id,cv,o){stop();if(!id)return;pv=stage(id);const me=pv;let l=performance.now();const f=now=>{if(pv!==me)return;raf=requestAnimationFrame(f);if(document.hidden)return;if(now-l<28)return;const dt=Math.min(.06,(now-l)/1000);l=now;draw(me,cv,now/1000,dt,Object.assign({a:Math.sin(now/2600)*.4},o))};raf=requestAnimationFrame(f)}
function thumb(id){if(!thumbs[id]){const c=document.createElement('canvas');c.width=224;c.height=140;const s=stage(id);for(let i=0;i<4;i++)s.r.update(.1,3+i*.1,1);draw(s,c,3.6,.05,{a:.25});s.free();thumbs[id]=c}const c=document.createElement('canvas');c.width=224;c.height=140;c.getContext('2d').drawImage(thumbs[id],0,0);return c}
/* ---------- 我的跑步機 ---------- */
function open(){U.openModal('mTm');sel=SE.S.tme||0;render();U.say('選一台你喜歡的跑步機')}
function info(){const s=SE.S,I=$('tmInf'),id=sel,k=SE.TMK[id];I.textContent='';const add=(c,t)=>{const d=document.createElement('div');d.className=c;d.textContent=t;I.appendChild(d);return d};
 const cv=$('tmBig'),own=!id||s.tmk[id]!=null;if(id&&own)play(id,cv);else{stop();const g=cv.getContext('2d');g.fillStyle='#3a3458';g.fillRect(0,0,640,360);g.fillStyle='#b8aee0';g.textAlign='center';g.textBaseline='middle';g.font='900 130px sans-serif';g.fillText(id?'？':'🏃',320,185)}
 if(!id){add('n',SE.TM[s.tm].n);add('m','×1');add('d','原本的跑步機，在商店升級')}else if(!own){add('n','還沒開到');add('m',mul(id,0));add('d','多偷蛋、多孵蛋，就有機會開出來！')}
 else{add('n',k.n);add('m','速度 '+mul(id));add('s',stars(s.tmk[id]));add('d',s.tmk[id]<SE.TMSTAR?'再開到同一台會多一顆星，速度更快':'五顆星，最厲害了！')}
 if(own){const b=document.createElement('button');b.className='tb buy';const on=(s.tme||0)===id;b.textContent=on?'✓ 使用中':'換上這台';b.disabled=on;b.onclick=()=>{SE.S.tme=id;SE.mark();SE.saveSoon();SE.emit('tmk',{id});U.sfx.buy();U.say(id?k.v:'換回原本的跑步機');render()};I.appendChild(b)}}
function render(){const s=SE.S,G=$('tmG');G.textContent='';$('tmN').textContent=Object.keys(s.tmk).length+'/'+SE.TMKN;
 for(let id=0;id<=SE.TMKN;id++){const own=!id||s.tmk[id]!=null,b=document.createElement('button');b.className='tmc'+(own?'':' no')+((s.tme||0)===id?' on':'')+(sel===id?' sel':'');if(id&&own)b.appendChild(thumb(id));else{const q=document.createElement('span');q.className='q';q.textContent=id?'？':'🏃';b.appendChild(q)}
  const n=document.createElement('span');n.textContent=!id?'原本的':own?SE.TMK[id].n:'？？？';const m=document.createElement('small');m.textContent=id?mul(id,own?undefined:0)+(own&&s.tmk[id]?' '+'★'.repeat(s.tmk[id]):''):'×1';b.append(n,m);if((s.tme||0)===id){const u=document.createElement('span');u.className='use';u.textContent='使用中';b.appendChild(u)}
  b.onclick=()=>{sel=id;U.sfx.tick();if(id)U.say(own?SE.TMK[id].v:'這台還沒開到，多孵蛋就有機會');document.querySelectorAll('.tmc').forEach((x,i)=>x.classList.toggle('sel',i===id));info();$('mTm').querySelector('.body').scrollTo({top:0,behavior:'smooth'})};G.appendChild(b)}info()}
/* ---------- 從蛋裡開出來 ---------- */
const queue=[];
function reveal(id){queue.push(id);next()}
function next(){if(busy||!queue.length)return;if(U.isModal()){setTimeout(next,600);return}busy=true;const id=queue.shift(),k=SE.TMK[id],r=SE.gainTm(id),C=$('mTmGet').querySelector('.card');$('tgEgg').textContent='🥚';C.classList.remove('open');C.style.setProperty('--gc',k.pal[1]);$('tgCv').getContext('2d').clearRect(0,0,800,450);
 $('tgK').textContent=r.isNew?'第 '+id+' 級跑步機！'+(id>=8?' 超級稀有！':''):r.coins?'五顆星已經滿了，換成金幣':'又開到一台，升一顆星！';$('tgN').textContent=k.n;$('tgM').textContent=r.coins?'+'+SE.fmt(r.coins)+' 金幣':'練速度 '+mul(id)+(r.star?'　'+'★'.repeat(r.star):'')+(r.equipped?'　已經換上囉':'');
 U.openModal('mTmGet');U.say('咦？蛋裡面還有東西');SE.saveSoon();U.refreshHUD();
 setTimeout(()=>{if(!$('mTmGet').classList.contains('show')){busy=false;return}C.classList.add('open');U.sfx.hatch();play(id,$('tgCv'));U.say((r.isNew?'開出跑步機了！':'跑步機升星了！')+k.v)},1100)}
function init(){U=SE.ui;$('bTm').onclick=()=>{if(!U.isModal())open()};$('tgOk').onclick=()=>U.closeModal();
 SE.on('modal',d=>{if(d&&d.on)return;stop();if(busy){busy=false;if(queue.length)setTimeout(next,500)}});
 /* 站上跑步機、而且至少有一台造型時，畫面下方出現「換造型」 */
 setInterval(()=>{const on=!!(SE.onTM&&SE.onTM())&&!U.isModal()&&Object.keys(SE.S.tmk).length>0;if(on!==shown){shown=on;$('bTm').classList.toggle('show',on)}},300)}
SE.tmUI={init,open,reveal,thumb,_stage:stage,_draw:draw};
})();
