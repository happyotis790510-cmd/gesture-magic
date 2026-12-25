/* 偷蛋小英雄 網頁版 — net.js：不用登入的房間連線
   1) 三個公開 MQTT 轉送站（加密 WebSocket，其中一個走 443，學校或公司網路也比較不會擋）負責「找到彼此」與備援
   2) 找到後手機之間直接連線（WebRTC），延遲最低；連不起來就繼續用轉送站
   對外介面和 Claude 版的 room 一樣：peers / onPeers / presence / on / emit / leave */
(()=>{const BR=window.__BROKERS||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt'],ICE=window.__ICE||[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
const E=new TextEncoder(),D=new TextDecoder(),rid=n=>{const a=crypto.getRandomValues(new Uint8Array(n));return[...a].map(v=>'0123456789abcdefghijklmnopqrstuvwxyz'[v%36]).join('')};
/* ---------- 最小 MQTT 3.1.1（QoS 0） ---------- */
function broker(url,topic,onMsg,onUp){let ws=null,up=false,dead=false,wait=1000,ka=0,to=0,buf=new Uint8Array(0),heard=0;
 const str=s=>{const b=E.encode(s);return[b.length>>8,b.length&255,...b]};
 const pkt=(h,body)=>{let n=body.length;const l=[];do{let b=n%128;n=n>>7;if(n)b|=128;l.push(b)}while(n);const o=new Uint8Array(1+l.length+body.length);o[0]=h;o.set(l,1);o.set(body,1+l.length);return o};
 const raw=p=>{try{if(ws&&ws.readyState===1&&ws.bufferedAmount<200000)ws.send(p)}catch(e){}};
 function open(){if(dead)return;clearTimeout(to);clearInterval(ka);up=false;buf=new Uint8Array(0);let s;try{s=new WebSocket(url,'mqtt')}catch(e){return again()}ws=s;s.binaryType='arraybuffer';to=setTimeout(()=>{try{s.close()}catch(e){}if(ws===s&&!up)again()},9000);
  s.onopen=()=>raw(pkt(0x10,[...str('MQTT'),4,2,0,40,...str('egg3d_'+rid(14))]));
  s.onmessage=e=>{if(ws!==s)return;heard=Date.now();const a=new Uint8Array(e.data),b=new Uint8Array(buf.length+a.length);b.set(buf);b.set(a,buf.length);buf=b;parse()};
  s.onclose=()=>{if(ws===s)again()};s.onerror=()=>{}}
 function again(){clearTimeout(to);clearInterval(ka);const was=up;up=false;ws=null;if(was)onUp();if(dead)return;to=setTimeout(open,wait+Math.random()*500);wait=Math.min(20000,wait*1.8)}
 function parse(){for(;;){if(buf.length<2)return;let n=0,m=1,i=1,b;do{if(i>=buf.length)return;b=buf[i++];n+=(b&127)*m;m*=128}while(b&128&&i<5);if(n>65536){try{ws.close()}catch(e){}return}if(buf.length<i+n)return;const t=buf[0]>>4,p=buf.subarray(i,i+n);
   if(t===2){if(p[1]===0){raw(pkt(0x82,[0,1,...str(topic),0]))}else{try{ws.close()}catch(e){}return}}
   else if(t===9){clearTimeout(to);up=true;wait=1000;heard=Date.now();ka=setInterval(()=>{if(Date.now()-heard>50000){try{ws.close()}catch(e){}again();return}raw(new Uint8Array([0xc0,0]))},15000);onUp()}
   else if(t===3){const L=p[0]<<8|p[1];if(n>=2+L)try{onMsg(JSON.parse(D.decode(p.subarray(2+L))))}catch(e){}}
   buf=buf.slice(i+n)}}
 open();
 return{get up(){return up},pub(o){if(up)raw(pkt(0x30,[...str(topic),...E.encode(o)]))},kick(){if(!up||!ws||ws.readyState!==1){wait=1000;clearTimeout(to);const s=ws;ws=null;try{s&&s.close()}catch(e){}open()}},end(){dead=true;clearTimeout(to);clearInterval(ka);try{ws&&ws.close()}catch(e){}ws=null;up=false}}}
/* ---------- 房間 ---------- */
function join(code){const me=rid(10),t0=Date.now(),P=new Map(),L={},hs=[];let my={},seq=0,gone=false,lastRelay=0,stateCb=null;
 const topic='egg3d-hero/v1/'+code,all=(f)=>B.forEach(f);
 const wire=(k,d,to)=>JSON.stringify({f:me,n:++seq,k,d,...(to?{t:to}:{})});
 const relay=s=>all(b=>b.pub(s));
 const st=()=>{if(stateCb)stateCb()};
 const B=BR.map(u=>broker(u,topic,m=>got(m,false),()=>{if(!gone){if(B&&B.some(b=>b.up))hello(true);st()}}));
 const hello=ask=>relay(wire('hi',{p:my,t0,ask:ask?1:0}));
 const list=()=>[{peer:me,sameTab:true,kind:'viewer',presence:my},...[...P.values()].filter(p=>p.hi).map(p=>({peer:p.id,sameTab:false,kind:'viewer',presence:p.pres,t0:p.t0,direct:open(p)}))];
 const upd=()=>{const o={peers:list()};hs.forEach(f=>{try{f(o)}catch(e){console.error(e)}});st()};
 const open=p=>!!(p.dc&&p.dc.readyState==='open');
 function got(m,direct,from){if(gone||!m||typeof m!=='object'||typeof m.f!=='string'||m.f===me||m.f.length>20||m.t&&m.t!==me||!Number.isFinite(m.n))return;if(direct&&m.f!==from)return;
  let p=P.get(m.f);if(!p){if(m.k!=='hi'||P.size>=8)return;p={id:m.f,seen:new Set(),max:0,at:0,pres:{},tries:0,next:0};P.set(m.f,p)}
  if(p.seen.has(m.n)||m.n<p.max-400)return;p.seen.add(m.n);p.max=Math.max(p.max,m.n);if(p.seen.size>800)for(const v of p.seen)if(v<p.max-400)p.seen.delete(v);
  p.at=Date.now();const d=m.d;
  if(m.k==='hi'){if(!d||typeof d!=='object')return;const nw=!p.hi;p.hi=1;p.t0=+d.t0||0;p.pres=d.p&&typeof d.p==='object'?d.p:{};if(d.ask||nw)hello(false);upd();if(nw)rtc(p)}
  else if(m.k==='bye'){drop(p);upd()}
  else if(m.k==='sd')sdp(p,d);
  else(L[m.k]||[]).forEach(f=>{try{f({peer:m.f,sameTab:false,kind:'viewer',data:d})}catch(e){console.error(e)}})}
 function drop(p){closeRtc(p);P.delete(p.id)}
 function closeRtc(p){const c=p.pc;p.pc=p.dc=null;try{c&&c.close()}catch(e){}}
 /* 直接連線：id 小的那邊主動；一次把所有路徑收齊再送，少掉訊息也只要重來一次 */
 const gather=pc=>new Promise(r=>{if(pc.iceGatheringState==='complete')return r();const t=setTimeout(r,2200);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);r()}})});
 function mk(p){closeRtc(p);const pc=new RTCPeerConnection({iceServers:ICE});p.pc=pc;pc.onconnectionstatechange=()=>{if(p.pc!==pc)return;if(['failed','closed'].includes(pc.connectionState)){closeRtc(p);p.next=Date.now()+4000;st()}};return pc}
 function chan(p,dc){p.dc=dc;dc.onopen=()=>{p.tries=0;try{dc.send(wire('hi',{p:my,t0}))}catch(e){}st()};dc.onclose=()=>{if(p.dc===dc){closeRtc(p);p.next=Date.now()+3000;st()}};dc.onmessage=e=>{if(typeof e.data==='string'&&e.data.length<16000)try{got(JSON.parse(e.data),true,p.id)}catch(x){}}}
 async function rtc(p){if(!window.RTCPeerConnection||me>p.id||gone)return;p.tries++;p.next=Date.now()+(p.tries<5?14000:60000);
  try{const pc=mk(p);chan(p,pc.createDataChannel('g',{ordered:false,maxRetransmits:0}));await pc.setLocalDescription(await pc.createOffer());await gather(pc);if(p.pc!==pc)return;p.sid=rid(6);relay(wire('sd',{s:p.sid,y:'offer',x:pc.localDescription.sdp},p.id))}catch(e){closeRtc(p)}}
 async function sdp(p,d){if(!window.RTCPeerConnection||!d||typeof d.x!=='string')return;try{
   if(d.y==='offer'&&me>p.id){const pc=mk(p);pc.ondatachannel=e=>{if(p.pc===pc)chan(p,e.channel)};await pc.setRemoteDescription({type:'offer',sdp:d.x});await pc.setLocalDescription(await pc.createAnswer());await gather(pc);if(p.pc===pc)relay(wire('sd',{s:d.s,y:'answer',x:pc.localDescription.sdp},p.id))}
   else if(d.y==='answer'&&p.pc&&d.s===p.sid&&p.pc.signalingState==='have-local-offer')await p.pc.setRemoteDescription({type:'answer',sdp:d.x})}catch(e){console.info('[net] 直接連線失敗，改用轉送',e.message)}}
 const tick=setInterval(()=>{const n=Date.now();hello(false);let c=false;for(const p of P.values()){if(n-p.at>12000){drop(p);c=true}else if(p.hi&&me<p.id&&!open(p)&&n>p.next)rtc(p)}if(c)upd()},3000);
 const wake=()=>{if(!document.hidden&&!gone){all(b=>b.kick());hello(true)}},bye=()=>{const s=wire('bye',1);relay(s);for(const p of P.values())if(open(p))try{p.dc.send(s)}catch(e){}};
 document.addEventListener('visibilitychange',wake);addEventListener('online',wake);addEventListener('pagehide',bye);addEventListener('pageshow',wake);
 return{code,me,t0,peers:list,get up(){return B.some(b=>b.up)||[...P.values()].some(open)},onState(f){stateCb=f},onPeers(f){hs.push(f);upd()},on(k,f){(L[k]=L[k]||[]).push(f)},
  presence(d){my=Object.assign({},d);return Promise.resolve()},
  /* 有直連的走直連；還有人沒直連時才走轉送站，位置訊息每秒最多 8 次，不給公開站太大負擔 */
  emit(k,d,to){const s=wire(k,d,to);let need=false;for(const p of P.values()){if(!p.hi||to&&p.id!==to)continue;if(open(p)&&p.dc.bufferedAmount<60000)try{p.dc.send(s);continue}catch(e){}need=true}
   if(need){const n=Date.now();if(k==='m'){if(n-lastRelay<120)return Promise.resolve();lastRelay=n}relay(s)}return Promise.resolve()},
  leave(){if(gone)return;bye();gone=true;clearInterval(tick);document.removeEventListener('visibilitychange',wake);removeEventListener('online',wake);removeEventListener('pagehide',bye);removeEventListener('pageshow',wake);const b=B.slice();setTimeout(()=>b.forEach(x=>x.end()),300);for(const p of P.values())closeRtc(p);P.clear();hs.length=0;stateCb=null},
  _dbg:()=>({me,up:B.map(b=>b.up),peers:[...P.values()].map(p=>({id:p.id,direct:open(p),tries:p.tries,st:p.pc&&p.pc.connectionState}))})}}
window.EGGNET={join}})();
