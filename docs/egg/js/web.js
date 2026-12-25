/* 偷蛋小英雄 網頁版 — web.js：選角色與取名字、開房間／輸入密碼／傳連結、特效設定跟著房主 */
(()=>{const SE=window.SE,$=id=>document.getElementById(id),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}},put=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
let U=null,X=null,H=null,room=null,view='home',typed='',checking=false,known=0,first=true;
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,app=matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches||navigator.standalone;
const urlCode=(new URLSearchParams(location.search).get('r')||'').replace(/\D/g,'').slice(0,4);
const W=SE.web={code:null,build,afterPick,open,joined,sync,gotCfg,ownCfg};
/* ---------- 建畫面 ---------- */
function build(ctx,h){X=ctx;U=ctx.U;H=h;
 const ws=document.querySelector('#who .ws');ws.textContent='';for(const r in SE.ROLES){const b=el('button');b.dataset.r=r;const c=el('canvas');c.width=c.height=240;b.append(c,el('span','wn',SE.ROLES[r].n));ws.appendChild(b)}
 const ed=el('div','tb wedit','✏️ 改名字');ed.setAttribute('role','button');ed.onclick=()=>{const on=$('who').classList.toggle('edit');ed.textContent=on?'✔ 改好了':'✏️ 改名字'};
 /* 改名字模式：點角色就能打字，不會直接開始 */
 ws.addEventListener('click',e=>{if(!$('who').classList.contains('edit'))return;const b=e.target.closest('button[data-r]');if(!b)return;e.stopPropagation();e.preventDefault();rename(b)},true);
 $('who').appendChild(ed);if(!app){const p=el('p','whint2',isIOS?'家長小提醒：先用 Safari 的「分享 → 加入主畫面」，再從桌面圖示開始玩，進度比較不會不見':'家長小提醒：從瀏覽器選單「加到主畫面」，下次直接從桌面打開');$('who').appendChild(p)}
 const hb=el('button','ib');hb.id='bRoom';hb.style.setProperty('--c','#ff8a3c');hb.setAttribute('aria-label','房間');hb.append(el('span','em','🏠'),el('b','','房間'));$('coHud').insertBefore(hb,$('coBuddy'));hb.onclick=()=>{try{U.unlockAudio()}catch(e){}if(!X.isModal())open()};
 const m=el('div','modal');m.id='mRoom';m.innerHTML='<div class="card" style="width:min(620px,100%)"><h2><span class="ttl"><span class="lt" data-t="一起玩"><i>一起玩</i></span></span><button class="tb x" aria-label="關閉">✕</button></h2><div class="body" id="roB"></div></div>';document.body.appendChild(m);m.querySelector('.x').onclick=()=>U.closeModal();m.addEventListener('pointerdown',e=>{if(e.target===m)U.closeModal()});
 $('roB').addEventListener('keydown',e=>e.stopPropagation());
 addEventListener('keydown',e=>{if(view!=='key'||!m.classList.contains('show'))return;if(/^\d$/.test(e.key))press(e.key);else if(e.key==='Backspace')press('⌫')},true);
 try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
 hud()}
function rename(b){const s=b.querySelector('.wn');if(b.querySelector('input'))return;const r=b.dataset.r,i=el('input','wnin');i.maxLength=8;i.value=SE.ROLES[r].n;i.setAttribute('aria-label','名字');s.replaceWith(i);i.focus();i.select();
 const done=()=>{const v=H.cleanN(i.value);if(v){SE.ROLES[r].n=v;put('se_nick_'+r,v)}i.replaceWith(el('span','wn',SE.ROLES[r].n))};i.onblur=done;i.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')i.blur()};i.onclick=e=>e.stopPropagation()}
/* ---------- 房間 ---------- */
function afterPick(){$('who').classList.remove('edit');sync();if(!first)return;first=false;
 if(urlCode.length===4){enter(urlCode,false);try{history.replaceState(null,'',location.pathname)}catch(e){}return}
 view='home';setTimeout(open,350)}
function open(){if(X.isModal())return;if(!SE.roleOK)return;view=W.code?'room':'home';render();U.openModal('mRoom');U.say(W.code?'房間密碼 '+W.code.split('').join(' '):'要自己玩，還是一起玩？')}
function enter(code,mine){if(W.code)quit(true);W.code=code;known=0;view='room';checking=true;const at=Date.now();
 put('se_room',code);SE.coop.connect();render();if(!$('mRoom').classList.contains('show')&&!X.isModal())U.openModal('mRoom');hud();
 /* 等別人回應：自己開的房間撞號就換一個；加入的房間滿了就退出 */
 const wait=()=>{if(W.code!==code||!room)return;const n=room.peers().length-1;if(mine&&n>0){const c=fresh(code);quit(true);enter(c,true);return}
  if(!mine&&n>3){const before=room.peers().filter(p=>!p.sameTab&&p.t0<room.t0).length;if(before>3){quit(true);view='home';render();U.toast('這個房間滿了（最多 4 個人）',4000);U.say('這個房間滿了');return}}
  if(Date.now()-at<(room.up?2600:9000)){setTimeout(wait,250);return}checking=false;render();if(mine)U.say('房間開好了，密碼是 '+code.split('').join(' '));};setTimeout(wait,600)}
const fresh=no=>{let c;do c=String(1000+Math.floor(Math.random()*9000));while(c===no);return c};
function quit(silent){SE.coop.leave();room=null;W.code=null;known=0;hud();if(!silent){view='home';render();U.say('離開房間了')}}
function joined(r){room=r}
function link(){return location.origin+location.pathname+'?r='+W.code+'&openExternalBrowser=1'}
async function share(b){const t='一起玩偷蛋小英雄！房間密碼 '+W.code,u=link();try{if(navigator.share){await navigator.share({title:'偷蛋小英雄',text:t,url:u});return}}catch(e){if(e&&e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(t+'\n'+u);b.textContent='✔ 連結複製好了，貼給朋友'}catch(e){U.toast(u,9000)}}
function press(k){if(k==='⌫')typed=typed.slice(0,-1);else if(typed.length<4)typed+=k;render();if(typed.length===4){const c=typed;typed='';setTimeout(()=>enter(c,false),180)}}
function big(ic,t,c,f){const b=el('button','robig');b.style.setProperty('--c',c);b.append(el('span','em',ic),el('b','',t));b.onclick=f;return b}
function render(){const B=$('roB');if(!B)return;B.textContent='';
 if(view==='home'){const g=el('div','rog');g.append(big('🏠','開新房間','#ff8a3c',()=>enter(fresh(),true)),big('🔑','輸入密碼','#45a8ff',()=>{typed='';view='key';render();U.say('輸入四個數字')}),big('🙂','自己玩','#5fd068',()=>{U.closeModal();U.say('出發！')}));B.appendChild(g);
  const l=get('se_room');if(/^\d{4}$/.test(l||'')){const b=el('button','tb','↩ 回到上次的房間 '+l);b.style.setProperty('--c','#ffb21f');b.onclick=()=>enter(l,false);B.appendChild(b)}}
 else if(view==='key'){const d=el('div','rodig');for(let i=0;i<4;i++)d.appendChild(el('span',typed[i]?'on':'',typed[i]||''));B.appendChild(d);const k=el('div','rokey');for(const c of['1','2','3','4','5','6','7','8','9','←','0','⌫']){const b=el('button','',c);b.onclick=()=>{if(c==='←'){view='home';render()}else press(c)};k.appendChild(b)}B.appendChild(k)}
 else{const T=el('div','rotop'),cl=el('div');cl.appendChild(el('div','rolab','房間密碼'));const d=el('div','rodig');for(const c of W.code||'')d.appendChild(el('span','on',c));cl.appendChild(d);T.appendChild(cl);B.appendChild(T);
  const L=el('div','rops');const add=(r,n,me)=>{const p=el('div','rop'),c=el('canvas');c.width=c.height=120;H.face(c,r);p.append(c,el('b','',n+(me?'（我）':'')));L.appendChild(p)};add(SE.role,SE.ROLES[SE.role].n,true);const M=SE.coop.mates();M.forEach(m=>add(m.role,m.n));T.appendChild(L);
  const up=room&&room.up;B.appendChild(el('p','rost',!up?'正在連線…如果一直連不上，換個網路再試':M.length?'大家都在，可以一起玩了！':checking?'正在找房間裡的朋友…':'請朋友輸入這個密碼，或把連結傳給他'));
  const w=el('div','rorow'),s=el('button','tb','📤 傳連結給朋友'),o=el('button','tb','▶ 開始玩'),q=el('button','tb','離開房間');s.style.setProperty('--c','#45a8ff');o.style.setProperty('--c','#5fd068');q.style.setProperty('--c','#8a96a8');s.onclick=()=>share(s);o.onclick=()=>{U.closeModal();U.say('出發！')};q.onclick=()=>quit();w.append(o,s,q);B.appendChild(w)}}
function hud(){const b=$('bRoom');if(!b)return;b.querySelector('b').textContent=W.code||'房間';b.classList.toggle('on',!!(W.code&&room&&room.up))}
let sT=0;function sync(){if(sT)return;sT=setTimeout(()=>{sT=0;hud();const n=SE.coop.mates().length;if(n>known&&get('se_fx_own'))[0,900,2500].forEach(t=>setTimeout(()=>SE.coop.send('cf',{json:JSON.stringify(SE.FXC)}),t));known=n;if($('mRoom').classList.contains('show')&&view==='room'&&!(document.activeElement&&document.activeElement.tagName==='INPUT'))render()},120)}
/* 特效上架設定：自己改過的以自己為準；沒改過的人跟著房間裡改過的那位 */
function ownCfg(){put('se_fx_own','1');SE.coop.send('cf',{json:JSON.stringify(SE.FXC)})}
function gotCfg(d){if(get('se_fx_own')||!d||typeof d.json!=='string'||d.json.length>9000)return;let c;try{c=SE.fxFix(JSON.parse(d.json))}catch(e){return}if(JSON.stringify(c)===JSON.stringify(SE.FXC))return;SE.FXC=c;put('stealegg_fxcfg',JSON.stringify(c));SE.emit('fxcfg')}
})();
