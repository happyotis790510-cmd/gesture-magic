/* 偷蛋小英雄 3D — fxadm.js（R22 管理者後台：特效上架與機率）
   設定放在 SE.FXC（core.js），大玩家和小玩家共用；存本機＋雲端 data/users/<id>/stealegg_fxcfg，另一支手機會即時收到 */
(()=>{const SE=window.SE,$=id=>document.getElementById(id);let U,ref=null,un=null,saveT=0,tab=0,sel=0,io=null,tryT=0,armId=0;
const C=()=>SE.FXC,st=t=>{const e=$('faSt');if(e)e.textContent=t};
/* ---------- 存檔 ---------- */
function put(){try{localStorage.setItem('stealegg_fxcfg',JSON.stringify(C()))}catch(e){}}
function changed(){C().ts=Date.now();put();if(SE.WEB){SE.web.ownCfg();st('✓ 已儲存');nums();return}st('儲存中…');clearTimeout(saveT);saveT=setTimeout(push,700);nums()}
async function push(){if(!ref){st('✓ 已存在這台，連上雲端後會同步');return}try{await ref.set({json:JSON.stringify(C()),ts:C().ts});st('✓ 已儲存，兩支手機都會套用')}catch(e){st('雲端暫時存不了，先存在這台');saveT=setTimeout(push,8000)}}
function take(sn){if(!sn||!sn.exists)return false;const d=sn.data();if(!d||!d.json)return false;let c=null;try{c=SE.fxFix(JSON.parse(d.json))}catch(e){return false}if(c.ts<=C().ts)return c.ts===C().ts;SE.FXC=c;put();SE.emit('fxcfg');return true}
async function cloud(){if(ref||!SE.db||!SE.uid)return;const r=SE.db.doc('data/users/'+SE.uid+'/stealegg_fxcfg');try{const sn=await r.get();ref=r;if(!take(sn)&&C().ts>0&&!(sn&&sn.metadata&&sn.metadata.fromCache))push();if(r.onSnapshot&&!un)un=r.onSnapshot(take,()=>{un=null})}catch(e){ref=null;setTimeout(cloud,9000)}}
/* ---------- 計算 ---------- */
const pct=()=>{const w=C().w.map((v,i)=>SE.fxPool(i).length?v:0),t=w.reduce((a,b)=>a+b,0)||1;return w.map(v=>v*100/t)};
const p1=v=>(v>=10?v.toFixed(0):v.toFixed(1).replace(/\.0$/,''))+'%';
const XM=[[.3,'少一點'],[1,'正常'],[3,'多一點']];
function nums(){const P=pct(),all=[];for(let i=1;i<=SE.FXN;i++)if(!SE.FX[i].xmas)all.push(i);const on=all.filter(SE.fxOn).length;$('faN').textContent=on+' 上架・'+(all.length-on)+' 庫存';const s=$('aFxS');if(s)s.textContent=on+' 款上架、'+(all.length-on)+' 款在庫存';
 document.querySelectorAll('#faW .fw').forEach((d,i)=>{d.querySelector('i').style.width=P[i]+'%';d.querySelector('b').textContent=p1(P[i])});
 const L=SE.S.luck||0,fc=(.05+.01*Math.min(15,L)+.015*(SE.S.fxl||0))*C().q*100;$('faNote').textContent='一般蛋約 '+p1(Math.min(100,fc))+' 會帶特效，其中神話佔 '+p1(P[3])+'，等於每顆蛋約 '+p1(Math.min(100,fc)*P[3]/100)+' 開到神話（用現在這位玩家的幸運星計算，大蛋和彩虹蛋更高）。神話會先給還沒收集到的。';
 document.querySelectorAll('#faQ .qb').forEach(b=>b.classList.toggle('on',+b.dataset.v===C().q));
 document.querySelectorAll('#faTm .qb').forEach(b=>b.classList.toggle('on',+b.dataset.v===C().tm));
 document.querySelectorAll('.fsr').forEach(h=>{const L=grp(+h.dataset.s);h.querySelector('small').textContent=L.filter(SE.fxOn).length+'/'+L.length+(innerWidth<500?'':' 上架')});
 document.querySelectorAll('.fac').forEach(sync)}
const grp=s=>{const o=[];for(let i=1;i<=SE.FXN;i++)if(!SE.FX[i].xmas&&SE.srOf(i)===s)o.push(i);return o};
function sync(d){const id=+d.dataset.id,on=SE.fxOn(id);d.classList.toggle('on',on);d.querySelector('.fsw').textContent=on?'✓ 上架中':'＋ 點我上架';const x=C().x[id]||1,m=XM.find(q=>q[0]===x)||XM[1];d.querySelector('.fxm').textContent='出現：'+m[1];d.querySelector('.fxm').style.visibility=on?'':'hidden'}
/* 0 神話要重新平均時，其他等級按比例分攤，總和永遠 100 */
function bump(i,dv){const w=pctRaw(),nv=Math.max(0,Math.min(90,Math.round(w[i])+dv)),rest=w.reduce((a,b,k)=>k===i?a:a+b,0);C().w=w.map((v,k)=>k===i?nv:rest>0?v*(100-nv)/rest:(100-nv)/3);changed()}
const pctRaw=()=>{const t=C().w.reduce((a,b)=>a+b,0)||1;return C().w.map(v=>v*100/t)};
/* ---------- 畫面 ---------- */
function open(){U.openModal('mFxA');sel=0;$('faDet').classList.remove('show');render()}
function render(){const W=$('faW');W.innerHTML='';for(let i=3;i>=0;i--){const d=document.createElement('div');d.className='fw';d.style.setProperty('--c',SE.FXTC[i]);d.style.order=i;d.innerHTML='<span>'+SE.FXT[i]+'</span><button class="tb" style="--c:#8a96a8" aria-label="減少">−</button><div class="fbar"><i></i></div><button class="tb" style="--c:#5fd068" aria-label="增加">＋</button><b></b>';const B=d.querySelectorAll('.tb');B[0].onclick=()=>bump(i,-1);B[1].onclick=()=>bump(i,1);W.prepend(d)}
 const Q=$('faQ');Q.querySelectorAll('.qb').forEach(b=>b.remove());[[.5,'少一半'],[1,'正常'],[1.5,'多一半'],[2,'兩倍']].forEach(([v,n])=>{const b=document.createElement('button');b.className='tb qb';b.dataset.v=v;b.textContent=n;b.style.setProperty('--c','#45a8ff');b.onclick=()=>{C().q=v;changed()};Q.appendChild(b)});
 const Z=$('faTm');Z.querySelectorAll('.qb').forEach(b=>b.remove());[[0,'關閉'],[.04,'4%'],[.08,'8%'],[.15,'15%'],[.3,'30%'],[1,'每顆都有']].forEach(([v,n])=>{const b=document.createElement('button');b.className='tb qb';b.dataset.v=v;b.textContent=n;b.style.setProperty('--c','#ff8a3c');b.onclick=()=>{C().tm=v;changed()};Z.appendChild(b)});
 const Tb=$('faTab');Tb.innerHTML='';['全部','上架中','庫存','🎲 機率'].forEach((n,i)=>{const b=document.createElement('button');b.className='tb qb'+(tab===i?' on':'');b.textContent=n;b.style.setProperty('--c','#ffb21f');b.onclick=()=>{tab=i;render()};Tb.appendChild(b)});
 $('faBox').style.display=tab===3?'':'none';$('faG').innerHTML='';if(io)io.disconnect();if(tab===3){nums();return}
 io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const h=e.target;io.unobserve(h);const c=U.fxThumbEl(+h.dataset.id,false,128);c.onclick=()=>detail(+h.dataset.id);h.replaceWith(c)}),{root:$('mFxA').querySelector('.body'),rootMargin:'120px'});
 const G=$('faG');G.innerHTML='';const J=document.createElement('div');J.className='faj';G.appendChild(J);const ord=SE.SR.map((_,i)=>i).sort((a,b)=>(a<3)-(b<3)||(b>14)-(a>14)||a-b);
 for(const s of ord){let L=grp(s);if(tab)L=L.filter(i=>SE.fxOn(i)===(tab===1));if(!L.length)continue;const h=document.createElement('div');h.className='fsr';h.dataset.s=s;h.innerHTML='<span>'+SE.SR[s][1]+' '+SE.SR[s][0]+'</span><small></small><button class="tb" style="--c:#43b854">整組上架</button><button class="tb" style="--c:#8a96a8">整組下架</button>';const B=h.querySelectorAll('.tb');B[0].onclick=()=>setAll(s,1);B[1].onclick=()=>setAll(s,0);G.appendChild(h);const jb=document.createElement('button');jb.textContent=SE.SR[s][1]+' '+SE.SR[s][0];jb.onclick=()=>{h.scrollIntoView({block:'start',behavior:'smooth'})};J.appendChild(jb);
  const g=document.createElement('div');g.className='fag';for(const id of L){const d=document.createElement('div');d.className='fac';d.dataset.id=id;const ph=document.createElement('canvas');ph.width=ph.height=8;ph.dataset.id=id;d.appendChild(ph);io.observe(ph);
   if(SE.S.fxs[id])d.insertAdjacentHTML('beforeend','<span class="own">已擁有</span>');const n=document.createElement('div');n.className='nm';n.textContent=SE.FX[id].n;const b=document.createElement('button');b.className='fsw';b.onclick=()=>{C().on[id]=SE.fxOn(id)?0:1;changed();U.sfx.tick()};const x=document.createElement('button');x.className='fxm';x.onclick=()=>{const k=XM.findIndex(q=>q[0]===(C().x[id]||1));C().x[id]=XM[(k+1)%3][0];changed()};d.append(n,b,x);g.appendChild(d)}
  G.appendChild(g)}
 nums();st(C().ts?'':'目前是建議值')}
function setAll(s,v){grp(s).forEach(i=>{C().on[i]=v});changed();U.toast(SE.SR[s][0]+(v?' 全部上架了':' 全部下架了'))}
function detail(id){sel=id;armId=0;U.stopPreviews();const D=$('faDet'),f=SE.FX[id];D.innerHTML='';D.classList.add('show');const c=document.createElement('canvas');c.width=c.height=256;D.appendChild(U.fxPreview(c,id,false));const t=document.createElement('div');t.className='dt';t.innerHTML='<div style="font-size:20px"></div><p></p><div class="row"></div>';t.children[0].textContent=SE.SR[SE.srOf(id)][1]+' '+f.n+'（'+SE.FXT[f.t]+'）';t.children[1].textContent=(SE.fx.info(id)||{}).d||'';
 const add=(n,col,fn)=>{const b=document.createElement('button');b.className='tb';b.style.setProperty('--c',col);b.textContent=n;b.onclick=()=>fn(b);t.children[2].appendChild(b)};add(SE.fxOn(id)?'📦 放回庫存':'✓ 上架',SE.fxOn(id)?'#8a96a8':'#43b854',()=>{C().on[id]=SE.fxOn(id)?0:1;changed();U.sfx.tick();detail(id)});add('👕 試穿 30 秒','#b264ff',()=>tryOn(id));
 const who=(SE.ROLES[SE.role]||{}).n||'這位玩家';if(!SE.S.fxs[id])add('🎁 直接送給'+who,'#ff8a3a',b=>{if(armId!==id){armId=id;b.textContent='再按一次就送出';return}U.gainFx(id);SE.saveSoon();U.toast(f.n+' 送給'+who+'了！');render();detail(id)});add('關閉預覽','#8a96a8',()=>{U.stopPreviews();D.classList.remove('show')});D.appendChild(t);$('mFxA').querySelector('.body').scrollTo({top:0,behavior:'smooth'})}
function tryOn(id){U.stopPreviews();U.closeModal();SE.tryFx=id;SE.emit('trail',{});const b=$('tryBar');let n=30;const s=b.querySelector('span'),tx=()=>s.textContent='試穿 '+SE.FX[id].n+'　'+n;tx();b.classList.add('show');clearInterval(tryT);tryT=setInterval(()=>{n--;tx();if(n<=0)tryOff()},1000)}
function tryOff(){clearInterval(tryT);SE.tryFx=0;$('tryBar').classList.remove('show');SE.emit('trail',{})}
SE.fxAdm={init(){U=SE.ui;$('aFx').onclick=open;$('faRst').onclick=()=>{C().w=SE.FXCD.w.slice();C().q=1;C().tm=.08;changed()};$('tryBar').querySelector('button').onclick=()=>{tryOff();open()};
 SE.on('fxcfg',()=>{if($('mFxA').classList.contains('show'))render()});SE.on('cloudLoad',d=>{if(d&&d.ok)cloud()});if(SE.cloudReady())cloud();
 $('bAdm').addEventListener('click',()=>setTimeout(()=>{const on=[];for(let i=1;i<=SE.FXN;i++)if(SE.fxOn(i))on.push(i);$('aFxS').textContent=on.length+' 款上架'},50))},_open:open,_detail:detail,_try:tryOn}
})();
