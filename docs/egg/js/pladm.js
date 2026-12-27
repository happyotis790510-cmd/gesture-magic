/* 偷蛋小英雄 3D — pladm.js（R25 家長後台「玩家數值」：金幣、速度、商店等級直接設定）
   只改「現在選的這位玩家」。先改草稿，按「套用」才生效；套用時開新的存檔世代，調低也不會被舊存檔蓋回來 */
(()=>{const SE=window.SE,$=id=>document.getElementById(id),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const L=[['tm','跑步機'],['slot','孵化器'],['hat','孵化加速'],['boot','跑步鞋'],['luck','幸運星'],['cb','金幣磁鐵'],['twin','雙胞胎蛋'],['sneak','隱身斗篷'],['night','夜間撲滿'],['fxl','彩光磁石'],['gold','黃金巢']];
const UN=[['個',1],['萬',1e4],['億',1e8],['兆',1e12],['京',1e16],['垓',1e20],['秭',1e24],['穰',1e28]],CAP=1e36,TK=SE.TMK.slice(1).map((k,i)=>['k'+(i+1),k.n+' ×'+k.mul,i+1]),max=k=>k==='tm'?SE.TMMAX:/^k\d+$/.test(k)?SE.TMSTAR+1:SE.UPG[k].max;
let U=null,D=null,arm=0;
const split=v=>{let u=0;for(let i=UN.length-1;i>0;i--)if(v>=UN[i][1]){u=i;break}const q=v/UN[u][1];return[u?String(+q.toFixed(3)):String(Math.floor(q)),u]};
function minSlot(){let l=0;while(l<max('slot')&&SE.capAt(l)<SE.S.slots.length)l++;return l}
function numRow(k,label,quick){const r=el('div','row plr'),lab=el('label','',label),i=el('input','pin pln'),s=el('select','plu'),now=el('span','plv');i.type='text';i.inputMode='decimal';i.maxLength=12;i.setAttribute('aria-label',label);s.setAttribute('aria-label',label+'的單位');UN.forEach(([n],j)=>{const o=el('option','',n);o.value=j;s.appendChild(o)});
 const put=()=>{const[a,b]=split(D[k]);i.value=a;s.value=b;show()},show=()=>{now.textContent='＝ '+SE.fmt(D[k]);now.classList.remove('bad')};
 const read=()=>{const v=parseFloat(i.value.replace(/[,，\s]/g,''));if(!(v>=0)||!isFinite(v)){now.textContent='請輸入數字';now.classList.add('bad');D.bad=k;return}if(D.bad===k)D.bad=null;D[k]=Math.min(CAP,Math.floor(v*UN[+s.value][1]));show();dirty()};
 i.oninput=read;s.onchange=read;i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')i.blur()});r.append(lab,i,s,now);
 const q=el('div','plq');for(const[t,f]of quick){const b=el('button','tb plb',t);b.onclick=()=>{D.bad=null;D[k]=Math.min(CAP,Math.floor(f(D[k])));put();dirty()};q.appendChild(b)}r.appendChild(q);put();return r}
function lvRow(k,name){const r=el('div','row plr'),lab=el('label','',name),m=el('button','tb plb','−'),p=el('button','tb plb','＋'),g=el('input'),b=el('b');g.type='range';g.min=k==='slot'?minSlot():0;g.max=max(k);g.step=1;g.setAttribute('aria-label',name+'等級');m.setAttribute('aria-label',name+'減一級');p.setAttribute('aria-label',name+'加一級');
 const show=()=>{g.value=D[k];b.textContent=/^k\d+$/.test(k)?(D[k]?(D[k]-1)+'星':'沒有'):D[k]+'/'+max(k)},set=v=>{D[k]=Math.max(+g.min,Math.min(max(k),v));show();dirty()};g.oninput=()=>set(+g.value);m.onclick=()=>set(D[k]-1);p.onclick=()=>set(D[k]+1);r.append(lab,m,g,p,b);r._show=show;show();return r}
function msg(t,ok=true){const m=$('plMsg');m.textContent=t;m.style.color=ok?'#1e8a3a':'#d22'}
function dirty(){msg('還沒生效，改好請按「套用」',false)}
function fill(){const s=SE.S;D={coins:Math.floor(s.coins),sp:Math.floor(s.sp),bad:null};L.forEach(([k])=>D[k]=s[k]||0);TK.forEach(([k,,i])=>D[k]=s.tmk[i]==null?0:s.tmk[i]+1);$('plWho').textContent=SE.ROLES[SE.role].n;const B=$('plB');B.textContent='';
 B.append(el('div','sec','金幣和速度'),numRow('coins','金幣',[['歸零',()=>0],['×10',v=>Math.max(10,v*10)],['×1萬',v=>Math.max(1e4,v*1e4)]]),numRow('sp','速度',[['歸零',()=>0],['×2',v=>Math.max(2,v*2)],['×10',v=>Math.max(10,v*10)]]),el('div','sec','商店等級'));
 const R=L.map(([k,n])=>lvRow(k,n));const w=el('div','row'),a=el('button','tb plb','全部最高'),z=el('button','tb plb','全部歸零');a.onclick=()=>{L.forEach(([k])=>D[k]=max(k));R.forEach(r=>r._show());dirty()};z.onclick=()=>{L.forEach(([k])=>D[k]=k==='slot'?minSlot():0);R.forEach(r=>r._show());dirty()};w.append(a,z);B.appendChild(w);R.forEach(r=>B.appendChild(r));
 if(minSlot()>0)B.appendChild(el('p','fanote','孵化器最低只能調到 '+minSlot()+' 級，因為現在養了 '+SE.S.slots.length+' 個蛋和寵物，要留得下。'));
 B.append(el('div','sec','造型跑步機（蛋裡開出來的）'));TK.forEach(([k,n])=>B.appendChild(lvRow(k,n)));msg('')}
function open(){fill();U.openModal('mPl')}
async function apply(){if(D.bad){msg('有一格不是數字，請改好再套用',false);return}const s=SE.S,mn=minSlot();s.coins=D.coins;s.sp=D.sp;L.forEach(([k])=>s[k]=Math.max(k==='slot'?mn:0,Math.min(max(k),D[k])));s.tmk={};TK.forEach(([k,,i])=>{if(D[k]>0)s.tmk[i]=Math.min(SE.TMSTAR,D[k]-1)});if(s.tmk[s.tme]==null)s.tme=0;if(s.tut<5&&(D.sp>0||D.tm>0))s.tut=5;
 SE.S=SE.newLine(s);SE.mark();SE.saveLocal();SE.emit('buy',{k:'tm'});SE.emit('buy',{k:'slot'});SE.emit('tmk',{id:SE.S.tme});SE.emit('saveReplaced',{offline:0,reason:'load'});U.refreshHUD();fill();msg('已套用，存檔中…');const r=await SE.saveNow();msg(r.cloud||SE.WEB?'✓ 已套用並存好':'✓ 已套用，先存在這台，連上雲端會自動補存')}
SE.plAdm={init(){U=SE.ui;$('aPl').onclick=open;$('plGo').onclick=apply},_d:()=>D};
})();
