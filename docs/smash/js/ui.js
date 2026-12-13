// ui.js — 所有 DOM 介面：首頁、選關、HUD、教學、結果、暫停、轉橫提示、家長面板（F 負責）
import { THREE, bus, CFG, camera, viewport, clamp } from './core.js';
import * as input from './input.js';
import * as spells from './spells.js';
import * as game from './game.js';
import * as audio from './audio.js';

const M = { input, spells, game, audio };
export function _inject(o) { Object.assign(M, o); }

const G = () => M.game.GAME;
const $ = id => document.getElementById(id);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const click = () => M.audio.play?.('click');
const say = (t, o) => M.audio.say?.(t, o);

/* ================= 樣式 ================= */
const CSS = `
#ui > #gm{pointer-events:none}
#gm{position:fixed;inset:0;font-family:"Zen Maru Gothic","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;font-weight:900;color:#fff;
 --sl:max(10px,env(safe-area-inset-left));--sr:max(10px,env(safe-area-inset-right));--st:max(8px,env(safe-area-inset-top));--sb:max(10px,env(safe-area-inset-bottom));
 --gold:#ffcf3f;--gold2:#ffa928;--blue:#4fb4ff;--blue2:#2f86f0;--pink:#ff7fb8;--pink2:#f2559a;--panel:rgba(24,18,56,.66);--tsh:0 2px 6px rgba(0,0,0,.45),0 1px 1px rgba(0,0,0,.35)}
#gm *{box-sizing:border-box}
#gm .hide{display:none!important}
#gm button{font-family:inherit;font-weight:900;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#gm .auto{pointer-events:auto}
.gt{text-shadow:var(--tsh)}
/* 按鈕 */
.gbtn{border:0;border-radius:22px;padding:10px 26px;min-height:58px;font-size:22px;color:#4b2600;display:inline-flex;align-items:center;justify-content:center;gap:10px;
 background:linear-gradient(180deg,#ffe57a,var(--gold) 45%,var(--gold2));box-shadow:0 5px 0 rgba(150,80,0,.55),0 10px 22px rgba(0,0,0,.28),inset 0 2px 0 rgba(255,255,255,.6);transition:transform .08s}
.gbtn:active{transform:translateY(4px);box-shadow:0 1px 0 rgba(150,80,0,.55),0 4px 10px rgba(0,0,0,.25),inset 0 2px 0 rgba(255,255,255,.6)}
.gbtn.blue{color:#fff;text-shadow:0 1px 2px rgba(0,40,100,.5);background:linear-gradient(180deg,#8fd3ff,var(--blue) 45%,var(--blue2));box-shadow:0 5px 0 rgba(10,70,160,.6),0 10px 22px rgba(0,0,0,.28),inset 0 2px 0 rgba(255,255,255,.5)}
.gbtn.pink{color:#fff;text-shadow:0 1px 2px rgba(120,0,60,.5);background:linear-gradient(180deg,#ffb0d6,var(--pink) 45%,var(--pink2));box-shadow:0 5px 0 rgba(160,20,90,.55),0 10px 22px rgba(0,0,0,.28),inset 0 2px 0 rgba(255,255,255,.5)}
.gbtn.ghost{color:#fff;background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),0 6px 16px rgba(0,0,0,.2);text-shadow:var(--tsh)}
.gbtn.sm{min-height:42px;font-size:16px;padding:6px 16px;border-radius:16px}
.gbtn.big{min-height:72px;font-size:26px;padding:12px 30px;border-radius:26px}
.gbtn.big .ico{font-size:34px}
.gpanel{background:var(--panel);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-radius:26px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.14),0 14px 40px rgba(0,0,0,.35)}
/* 全螢幕畫面 */
.gscr{position:absolute;inset:0;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;
 padding:var(--st) var(--sr) var(--sb) var(--sl);overflow:auto;animation:gfade .25s ease-out}
.gscr.dim{background:radial-gradient(ellipse at 50% 40%,rgba(30,20,80,.25),rgba(12,8,40,.62))}
.gscr.dark{background:rgba(12,8,36,.55);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
@keyframes gfade{from{opacity:0}}
.gscr h2{font-size:clamp(26px,5.2vw,42px);text-shadow:var(--tsh);margin:0}
.gscr p{margin:0;font-size:17px;text-shadow:var(--tsh);line-height:1.45}
.grow{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;align-items:center}
.gsmall{font-size:13px;opacity:.85;font-weight:700}
/* 首頁 */
#gTitle h1{margin:0;font-size:clamp(44px,9vw,84px);line-height:1.05;letter-spacing:2px;
 background:linear-gradient(180deg,#fff8c8 10%,#ffd23f 50%,#ff9d2e 95%);-webkit-background-clip:text;background-clip:text;color:transparent;
 filter:drop-shadow(0 3px 0 rgba(140,60,0,.55)) drop-shadow(0 8px 18px rgba(0,0,0,.4))}
#gTitle .sub{font-size:18px;opacity:.95}
.ghow{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.ghow div{min-width:96px;padding:8px 10px 6px;border-radius:20px;background:rgba(24,18,56,.5);box-shadow:inset 0 0 0 2px rgba(255,255,255,.14);font-size:14px;text-shadow:var(--tsh)}
.ghow b{display:block;font-size:30px;line-height:1.15;letter-spacing:2px}
.ghow i{font-style:normal;font-size:18px;opacity:.8;margin:0 2px}
#gParentBtn{position:absolute;right:var(--sr);bottom:var(--sb)}
#gTitle .logo{font-size:50px;animation:gbob 2.2s ease-in-out infinite;filter:drop-shadow(0 6px 10px rgba(0,0,0,.35))}
@keyframes gbob{50%{transform:translateY(-8px) rotate(-8deg)}}
/* 載入鏡頭 */
.gbar{width:min(380px,78vw);height:20px;border-radius:12px;background:rgba(0,0,0,.35);box-shadow:inset 0 0 0 2px rgba(255,255,255,.2);overflow:hidden}
.gbar i{display:block;height:100%;width:8%;border-radius:12px;background:linear-gradient(90deg,var(--gold),#fff27a);transition:width .3s}
/* 選關 */
#gLevels .head{display:flex;align-items:center;gap:14px;width:min(960px,100%);justify-content:space-between}
.gstarTotal{font-size:24px;padding:6px 16px;border-radius:18px;background:rgba(24,18,56,.55);box-shadow:inset 0 0 0 2px rgba(255,255,255,.14);text-shadow:var(--tsh)}
.gthemes{display:flex;gap:14px;width:min(960px,100%);justify-content:center}
.gtheme{flex:1;max-width:310px;border-radius:26px;padding:10px 10px 12px;position:relative;box-shadow:inset 0 0 0 2px rgba(255,255,255,.3),0 12px 28px rgba(0,0,0,.3);overflow:hidden}
.gtheme.day{background:linear-gradient(170deg,#7fd0ff 0%,#9be27a 100%)}
.gtheme.dusk{background:linear-gradient(170deg,#ff9f7a 0%,#b26ad6 100%)}
.gtheme.night{background:linear-gradient(170deg,#3a4aa8 0%,#1d2a5e 100%)}
.gtheme h3{margin:0 0 6px;font-size:21px;text-shadow:0 2px 4px rgba(0,0,0,.35)}
.glv{display:flex;gap:10px;justify-content:center}
.glvb{width:70px;height:70px;border:0;border-radius:50%;font-size:28px;color:#4b2600;position:relative;
 background:radial-gradient(circle at 35% 30%,#fff,#ffeaa0 60%,#ffcf3f);box-shadow:0 5px 0 rgba(120,60,0,.35),0 8px 16px rgba(0,0,0,.25)}
.glvb:active{transform:translateY(3px)}
.glvb .st{position:absolute;left:50%;bottom:-11px;transform:translateX(-50%);font-size:15px;letter-spacing:-2px;white-space:nowrap;filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))}
.glvb.lock{background:radial-gradient(circle at 35% 30%,#ddd,#a9a4bf);color:#5c5770;box-shadow:0 5px 0 rgba(0,0,0,.25)}
.glvb.next{animation:gpulse 1.1s ease-in-out infinite}
.glvb small{position:absolute;top:-6px;right:-4px;font-size:18px}
@keyframes gpulse{50%{transform:scale(1.1);box-shadow:0 0 0 6px rgba(255,255,255,.5),0 8px 16px rgba(0,0,0,.25)}}
.glvname{font-size:11px;margin-top:16px;display:flex;justify-content:space-around;opacity:.95;text-shadow:0 1px 3px rgba(0,0,0,.5)}
.glvname span{width:70px}
/* HUD */
#gHud{position:absolute;inset:0;pointer-events:none;z-index:0}
#gSpells{position:absolute;left:var(--sl);top:var(--st);display:flex;gap:8px}
.gsp{width:54px;height:54px;border-radius:50%;position:relative;isolation:isolate;display:flex;align-items:center;justify-content:center;font-size:28px;
 background:radial-gradient(circle at 35% 30%,rgba(110,90,200,.9),rgba(34,24,84,.88));box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),0 4px 10px rgba(0,0,0,.3);transition:transform .15s,box-shadow .15s}
.gsp::after{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(10,6,30,.68) calc(var(--cd,0)*360deg),transparent 0)}
.gsp .hd{position:absolute;right:-5px;bottom:-5px;font-size:17px;width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,.92);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 4px rgba(0,0,0,.3);z-index:2}
.gsp.on{transform:scale(1.18);box-shadow:inset 0 0 0 3px #fff3a0,0 0 0 3px var(--gold),0 0 22px 6px rgba(255,210,70,.75)}
.gsp.ult{background:radial-gradient(circle at 35% 30%,#f0c8ff,#b06ae8 55%,#5a1fa0)}
.gsp.ult::before{content:"";position:absolute;inset:-4px;border-radius:50%;background:conic-gradient(#d47bff calc(var(--ult,0)*360deg),rgba(255,255,255,.15) 0);z-index:-1}
.gsp.ult.full::before{background:conic-gradient(#ff8fe0,#b46bff,#ff8fe0);animation:gspin 1.4s linear infinite}
.gsp.ult:not(.full){filter:saturate(.6)}
@keyframes gspin{to{transform:rotate(1turn)}}
#gTR{position:absolute;right:var(--sr);top:var(--st);display:flex;gap:10px;align-items:center}
.gchip{background:var(--panel);border-radius:18px;padding:5px 14px;font-size:24px;min-width:84px;text-align:center;text-shadow:var(--tsh);box-shadow:inset 0 0 0 2px rgba(255,255,255,.14)}
.gchip.warn{background:rgba(220,40,70,.8);animation:gbeat .5s ease-in-out infinite}
@keyframes gbeat{50%{transform:scale(1.08)}}
#gPauseBtn{width:50px;height:50px;border-radius:50%;border:0;font-size:22px;background:rgba(255,255,255,.9);color:#3a2a6a;box-shadow:0 4px 10px rgba(0,0,0,.3);pointer-events:auto}
#gTop{position:absolute;left:50%;top:calc(var(--st) + 12px);transform:translateX(-50%);width:clamp(170px,30vw,360px);display:flex;align-items:center;gap:8px}
#gTop .ic{font-size:22px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}
.gprog{position:relative;flex:1;height:22px;border-radius:12px;background:rgba(20,14,50,.6);box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),0 3px 10px rgba(0,0,0,.25)}
.gprog i{position:absolute;left:3px;top:3px;bottom:3px;width:0;max-width:calc(100% - 6px);border-radius:9px;background:linear-gradient(90deg,#7fe0ff,#4fb4ff);transition:width .25s}
.gprog.ok i{background:linear-gradient(90deg,#fff1a0,#ffcf3f,#ff9d2e);box-shadow:0 0 12px rgba(255,200,60,.9)}
.gprog .goal{position:absolute;top:-6px;bottom:-6px;width:4px;margin-left:-2px;border-radius:2px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.25)}
.gprog .goal::after{content:"🎯";position:absolute;top:-17px;left:50%;transform:translateX(-50%);font-size:13px}
.gprog b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:14px;text-shadow:0 1px 3px rgba(0,0,0,.7)}
#gTip{position:absolute;left:50%;top:calc(var(--st) + 46px);transform:translateX(-50%);max-width:min(76vw,640px);padding:6px 20px;border-radius:20px;
 background:rgba(24,18,56,.5);font-size:clamp(18px,3vw,28px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:var(--tsh);box-shadow:inset 0 0 0 2px rgba(255,255,255,.12)}
#gTip:empty{display:none}
#gTouch{position:absolute;right:var(--sr);bottom:var(--sb);display:grid;grid-template-columns:repeat(3,auto);gap:10px;direction:rtl;pointer-events:auto}
#gTouch button{direction:ltr;width:74px;height:74px;border-radius:50%;border:0;font-size:36px;position:relative;
 background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.95),rgba(220,215,255,.85));box-shadow:0 5px 0 rgba(40,20,100,.35),0 8px 18px rgba(0,0,0,.3)}
#gTouch button .hd{position:absolute;left:-4px;top:-4px;font-size:18px}
#gTouch button::after{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(20,10,60,.55) calc(var(--cd,0)*360deg),transparent 0)}
#gTouch button.sel{background:radial-gradient(circle at 35% 30%,#fff6c0,var(--gold));transform:scale(1.1);box-shadow:0 0 0 4px #fff,0 0 22px 6px rgba(255,210,70,.8)}
#gTouch button.ult{background:radial-gradient(circle at 35% 30%,#f3c6ff,#b46bff)}
#gTouch button.ult.empty{filter:grayscale(.7) brightness(.85)}
#gRet{position:absolute;left:0;top:0;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;pointer-events:none;
 box-shadow:0 0 0 3px rgba(255,255,255,.95),0 0 0 5px rgba(0,0,0,.18),0 0 14px rgba(255,255,255,.6);transition:opacity .15s}
#gRet::before,#gRet::after{content:"";position:absolute;left:50%;top:50%;background:#fff;border-radius:2px;box-shadow:0 0 3px rgba(0,0,0,.4)}
#gRet::before{width:4px;height:14px;margin:-7px -2px}#gRet::after{width:14px;height:4px;margin:-2px -7px}
#gRet.charge{box-shadow:0 0 0 4px var(--gold),0 0 22px 6px rgba(255,190,60,.8)}
#gHandHint{position:absolute;left:var(--sl);bottom:calc(var(--sb) + var(--camH, min(18vw,165px)) + 8px);font-size:15px;padding:4px 12px;border-radius:14px;background:rgba(24,18,56,.6);text-shadow:var(--tsh)}
#gPops{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.gpop{position:absolute;transform:translate(-50%,-50%);font-size:clamp(34px,7vw,64px);white-space:nowrap;animation:gpop 1.1s cubic-bezier(.2,1.6,.4,1) forwards;
 background:linear-gradient(180deg,#fff,#ffe36a 55%,#ffab2e);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(140,60,0,.5)) drop-shadow(0 6px 12px rgba(0,0,0,.35))}
.gpop.combo{background:linear-gradient(180deg,#fff,#a8ecff 55%,#4fb4ff);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 3px 0 rgba(10,60,140,.5)) drop-shadow(0 6px 12px rgba(0,0,0,.35))}
.gpop.info{font-size:clamp(20px,3.6vw,30px);background:none;color:#fff;text-shadow:var(--tsh);filter:none}
@keyframes gpop{0%{opacity:0;transform:translate(-50%,-50%) scale(.3)}25%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}40%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-90%) scale(1)}}
/* 開場、教學卡 */
#gBanner{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);padding:14px 34px;text-align:center;animation:gin .4s cubic-bezier(.2,1.5,.4,1)}
#gBanner .t{font-size:clamp(28px,5vw,44px)}#gBanner .s{font-size:clamp(18px,3vw,24px);margin-top:4px;opacity:.95}
@keyframes gin{from{opacity:0;transform:translate(-50%,-50%) scale(.6)}}
#gTut{position:absolute;left:50%;top:calc(var(--st) + 100px);transform:translateX(-50%);width:max-content;max-width:min(560px,70vw);padding:5px 16px 6px;display:flex;align-items:center;gap:10px;pointer-events:none;animation:gin .35s cubic-bezier(.2,1.5,.4,1)}
#gTut .big{font-size:clamp(26px,4vw,36px);line-height:1;filter:drop-shadow(0 3px 6px rgba(0,0,0,.35))}
#gTut .arrow{font-size:18px;opacity:.85}
#gTut .txt{text-align:left;width:auto;max-width:min(380px,46vw)}
#gTut .txt b{display:block;font-size:clamp(17px,2.4vw,22px)}#gTut .txt span{font-size:clamp(12px,1.7vw,15px);line-height:1.3}
#gTut.mini{display:none}
#gStep{position:absolute;left:var(--sl);top:calc(var(--st) + 66px);font-size:15px;padding:4px 12px;border-radius:14px;background:rgba(24,18,56,.55);text-shadow:var(--tsh);display:flex;gap:4px;align-items:center}
#gStep i{width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,.3);display:inline-block}
#gStep i.d{background:var(--gold)}#gStep i.c{background:#fff;box-shadow:0 0 6px #fff}
/* 結果 */
#gResult .gpanel{padding:16px 34px 20px;display:flex;flex-direction:column;align-items:center;gap:8px;min-width:min(440px,92vw)}
#gResult h2{font-size:clamp(32px,6vw,48px)}
.gstars{font-size:clamp(46px,9vw,68px);letter-spacing:8px;line-height:1.1}
.gstars span{display:inline-block;opacity:.22;filter:grayscale(1);transform:scale(.6);transition:all .45s cubic-bezier(.2,2,.4,1)}
.gstars span.on{opacity:1;filter:drop-shadow(0 0 12px rgba(255,210,60,.9));transform:scale(1)}
.gstats{display:flex;gap:18px;font-size:19px;text-shadow:var(--tsh)}
.gstats div{display:flex;flex-direction:column;align-items:center}.gstats small{font-size:13px;opacity:.8;font-weight:700}
.gnew{font-size:15px;color:#fff3a0}
/* 暫停 */
#gPause .gpanel{padding:20px 34px;display:flex;flex-direction:column;align-items:center;gap:14px}
/* 轉橫 */
#gRotate .phone{font-size:72px;animation:grot 1.8s ease-in-out infinite}
@keyframes grot{0%,20%{transform:rotate(0)}50%,80%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
/* 家長 */
#gPin .dots{display:flex;gap:14px}#gPin .dots i{width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,.25);box-shadow:inset 0 0 0 2px rgba(255,255,255,.5)}
#gPin .dots i.f{background:#fff}
#gPin .dots.bad{animation:gshake .35s}
@keyframes gshake{25%{transform:translateX(-10px)}75%{transform:translateX(10px)}}
.gpad{display:grid;grid-template-columns:repeat(3,64px);gap:8px}
.gpad button{height:50px;border:0;border-radius:16px;font-size:22px;background:rgba(255,255,255,.92);color:#3a2a6a;box-shadow:0 3px 0 rgba(0,0,0,.2)}
#gPin .wrap{display:flex;gap:28px;align-items:center}
#gParent{justify-content:flex-start}
#gParent .gpanel{width:min(760px,100%);padding:14px 18px;text-align:left;display:grid;grid-template-columns:1fr 1fr;gap:10px 22px;font-size:16px}
#gParent .full{grid-column:1/-1}
#gParent label{display:flex;flex-direction:column;gap:4px;text-shadow:var(--tsh)}
#gParent label span{display:flex;justify-content:space-between}
#gParent input[type=range]{width:100%;accent-color:var(--gold);height:26px}
#gParent textarea{width:100%;height:54px;border-radius:12px;border:0;padding:6px 8px;font:12px monospace;background:rgba(255,255,255,.92);color:#222;resize:none}
#gParent .seg{display:flex;gap:6px}
#gParent .seg button{flex:1;border:0;border-radius:14px;min-height:40px;font-size:16px;background:rgba(255,255,255,.18);color:#fff;box-shadow:inset 0 0 0 2px rgba(255,255,255,.25)}
#gParent .seg button.on{background:var(--gold);color:#4b2600;box-shadow:none}
#gParent .head{width:min(760px,100%);display:flex;justify-content:space-between;align-items:center}
#gParent .msg{min-height:20px;font-size:14px;color:#fff3a0}
/* 小螢幕（手機橫拿） */
@media (max-height:520px){
 #gm .gscr{gap:9px}
 #gTitle h1{font-size:clamp(40px,8vw,62px)}#gTitle .logo{font-size:36px}#gTitle .sub{font-size:15px}
 .ghow div{min-width:84px;padding:5px 8px 4px;font-size:12px}.ghow b{font-size:24px}
 .gbtn.big{min-height:60px;font-size:22px;padding:8px 22px}.gbtn.big .ico{font-size:28px}
 .gsp{width:46px;height:46px;font-size:24px}.gsp .hd{width:20px;height:20px;font-size:14px}
 #gTip{top:calc(var(--st) + 42px);padding:4px 16px}
 #gStep{top:calc(var(--st) + 58px)}
 #gTouch button{width:64px;height:64px;font-size:30px}#gTouch{gap:8px}
 .gchip{font-size:20px;min-width:72px;padding:4px 10px}#gPauseBtn{width:44px;height:44px;font-size:19px}
 .glvb{width:58px;height:58px;font-size:23px}.glvname span{width:58px}.gtheme h3{font-size:18px}
 #gResult .gpanel{padding:10px 28px 14px;gap:4px}.gstars{font-size:46px}
 #gParent h2{font-size:26px}#gParent .gpanel{gap:6px 18px;padding:10px 16px}
 .gpad{grid-template-columns:repeat(3,58px);gap:6px}.gpad button{height:42px}
}
/* 直拿 */
@media (orientation:portrait){
 #gTop{top:calc(var(--st) + 60px);width:min(78vw,360px)}
 #gTip{top:calc(var(--st) + 96px);font-size:19px;max-width:92vw}
 #gStep{top:calc(var(--st) + 132px)}
 .gsp{width:42px;height:42px;font-size:22px}#gSpells{gap:6px}
 .gsp .hd{width:18px;height:18px;font-size:12px}
 .gchip{font-size:18px;min-width:60px;padding:4px 8px}#gPauseBtn{width:40px;height:40px;font-size:17px}
 .gthemes{flex-direction:column;align-items:center}.gtheme{width:100%}
 #gParent .gpanel{grid-template-columns:1fr}
 #gTut{top:calc(var(--st) + 196px);max-width:88vw}#gTut .txt{max-width:60vw}
 #gTouch button{width:66px;height:66px;font-size:30px}
}
`;

/* ================= 建 DOM ================= */
let root, hud, built = false;
const S = { screen: null, selK: null, lastTip: '', cdMax: {}, rotateOK: false, pinBuf: '', loading: false, tutTimer: 0, lastCur: null, lastComboShown: 0 };

function spellsList() { return M.game.spellList(); }
// 取第一個 emoji（含變體選擇字元），給小徽章用
function firstG(str) {
  try { if (Intl.Segmenter) { for (const x of new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(str)) return x.segment; } } catch (e) { /* */ }
  return [...str].slice(0, 2).join('');
}
const hasEmoji = t => /^[\u{1F000}-\u{1FFFF}\u2600-\u27BF]/u.test(t);

function buildDom() {
  const st = document.createElement('style'); st.id = 'gmStyle'; st.textContent = CSS; document.head.appendChild(st);
  const host = $('ui') || document.body;
  root = h('div'); root.id = 'gm'; host.appendChild(root);
  const SP = spellsList();

  // ---------- 首頁 ----------
  const title = h('div', 'gscr dim hide'); title.id = 'gTitle';
  title.innerHTML = `
    <div class="logo">🪄</div>
    <h1>魔法拆房大師</h1>
    <div class="sub gt">比手勢，用魔法把村莊拆光光！</div>
    <div class="ghow">${SP.map(s => `<div><b>${s.hand}<i>➜</i>${s.icon}</b>${s.name}</div>`).join('')}</div>
    <div class="grow">
      <button class="gbtn big blue" id="gCamBtn"><span class="ico">📷</span>用手勢玩</button>
      <button class="gbtn big" id="gTouchBtn"><span class="ico">👆</span>用手指玩</button>
    </div>
    <button class="gbtn ghost sm" id="gParentBtn">⚙️ 家長</button>`;
  root.appendChild(title);

  // ---------- 鏡頭載入 ----------
  const load = h('div', 'gscr dark hide'); load.id = 'gLoad';
  load.innerHTML = `<div style="font-size:60px">📷</div><h2 id="gLoadMsg">正在打開鏡頭…</h2>
    <div class="gbar"><i id="gLoadBar"></i></div><p class="gsmall" id="gLoadSub">如果跳出詢問，請按「允許」</p>
    <button class="gbtn ghost sm" id="gLoadCancel">👆 改用手指玩</button>`;
  root.appendChild(load);

  // ---------- 選關 ----------
  const lv = h('div', 'gscr dim hide'); lv.id = 'gLevels';
  root.appendChild(lv);

  // ---------- HUD ----------
  hud = h('div', 'hide'); hud.id = 'gHud';
  hud.innerHTML = `
    <div id="gSpells">${SP.map((s, i) => `<div class="gsp${i === 4 ? ' ult' : ''}" data-k="${s.k}">${s.icon}<span class="hd">${firstG(s.hand)}</span></div>`).join('')}</div>
    <div id="gTop"><span class="ic">🏠</span><div class="gprog" id="gProg"><i></i><div class="goal"></div><b></b></div></div>
    <div id="gTip"></div>
    <div id="gStep" class="hide"></div>
    <div id="gTR"><div class="gchip" id="gTime">90</div><button id="gPauseBtn" aria-label="暫停">⏸️</button></div>
    <div id="gRet" style="opacity:0"></div>
    <div id="gHandHint" class="hide">🖐️ 把手舉到鏡頭前</div>
    <div id="gTouch" class="hide">${SP.map((s, i) => `<button data-i="${i}" data-k="${s.k}" class="${i === 4 ? 'ult' : ''}">${s.icon}<span class="hd">${firstG(s.hand)}</span></button>`).join('')}</div>
    <div id="gPops"></div>
    <div id="gBanner" class="gpanel hide"></div>
    <div id="gTut" class="gpanel hide"></div>`;
  root.appendChild(hud);

  // ---------- 結果 ----------
  const res = h('div', 'gscr dark hide'); res.id = 'gResult'; root.appendChild(res);
  // ---------- 暫停 ----------
  const pz = h('div', 'gscr dark hide'); pz.id = 'gPause';
  pz.innerHTML = `<div class="gpanel"><h2>⏸️ 休息一下</h2>
    <div class="grow"><button class="gbtn big" id="gResume">▶️ 繼續</button></div>
    <div class="grow"><button class="gbtn blue" id="gRetry">🔄 重來</button><button class="gbtn pink" id="gToMenu">🗺️ 選關</button></div></div>`;
  root.appendChild(pz);
  // ---------- 家長 PIN ----------
  const pin = h('div', 'gscr dark hide'); pin.id = 'gPin';
  pin.innerHTML = `<div class="wrap"><div style="display:flex;flex-direction:column;gap:12px;align-items:center">
      <h2>⚙️ 家長專區</h2><p>請輸入家長密碼</p><div class="dots" id="gPinDots"><i></i><i></i><i></i><i></i></div>
      <p class="gsmall">預設密碼 1234</p><button class="gbtn ghost sm" id="gPinBack">⬅️ 返回</button></div>
    <div class="gpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div></div>`;
  root.appendChild(pin);
  // ---------- 家長面板 ----------
  const par = h('div', 'gscr dark hide'); par.id = 'gParent'; root.appendChild(par);
  // ---------- 轉橫提示 ----------
  const rot = h('div', 'gscr dark hide'); rot.id = 'gRotate';
  rot.innerHTML = `<div class="phone">📱</div><h2>把手機轉橫的</h2><p>轉橫比較好玩喔！</p>
    <button class="gbtn ghost sm" id="gRotOK">直的也要玩</button>`;
  root.appendChild(rot);

  wire();
}

/* ================= 畫面切換 ================= */
const SCREENS = ['gTitle', 'gLoad', 'gLevels', 'gResult', 'gPause', 'gPin', 'gParent'];
export function show(name) {
  S.screen = name;
  const map = { title: 'gTitle', load: 'gLoad', levels: 'gLevels', result: 'gResult', pause: 'gPause', pin: 'gPin', parent: 'gParent', hud: null };
  for (const id of SCREENS) $(id).classList.toggle('hide', map[name] !== id);
  const inGame = name === 'hud' || name === 'pause' || name === 'result';
  hud.classList.toggle('hide', !inGame);
  if (name === 'levels') renderLevels();
  if (name === 'parent') renderParent();
  updateCamWin();
  checkRotate();
}

function updateCamWin() {
  const cam = $('cam'); if (!cam) return;
  cam.style.display = (G().mode === 'cam' && (S.screen === 'hud' || S.screen === 'pause')) ? 'block' : 'none';
}

/* ================= 事件綁定 ================= */
function wire() {
  $('gTouchBtn').onclick = () => { click(); setMode('touch'); show('levels'); say('選一關吧！'); };
  $('gCamBtn').onclick = () => { click(); startCam(); };
  $('gLoadCancel').onclick = () => { click(); S.loading = false; setMode('touch'); show('levels'); };
  $('gParentBtn').onclick = () => { click(); S.pinBuf = ''; drawPin(); show('pin'); };
  $('gPauseBtn').onclick = () => { click(); M.game.pause(); };
  $('gResume').onclick = () => { click(); M.game.resume(); };
  $('gRetry').onclick = () => { click(); M.game.restart(); };
  $('gToMenu').onclick = () => { click(); M.game.quitToMenu(); };
  $('gPinBack').onclick = () => { click(); show('title'); };
  $('gRotOK').onclick = () => { click(); S.rotateOK = true; checkRotate(); };
  for (const b of $('gPin').querySelectorAll('.gpad button')) b.onclick = () => pinKey(b.dataset.k);
  for (const b of $('gTouch').querySelectorAll('button')) {
    b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); selectTouch(+b.dataset.i); });
  }
  addEventListener('resize', checkRotate);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'p') { if (G().paused) M.game.resume(); else M.game.pause(); }
    if (S.screen === 'hud' && G().mode === 'touch' && e.key >= '1' && e.key <= '5') selectTouch(+e.key - 1);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) M.game.pause(); });

  bus.on('game:title', () => show('title'));
  bus.on('game:menu', () => show('levels'));
  bus.on('game:start', onStart);
  bus.on('game:go', onGo);
  bus.on('game:pause', () => show('pause'));
  bus.on('game:resume', () => show('hud'));
  bus.on('game:bonus', d => {
    banner(d?.tutorial ? '🎉 五招都學會了！' : '🎉 達成目標！', d?.tutorial ? '你是魔法師了！' : '快！全部拆光光加分！', 2600);
    say(d?.tutorial ? '五招都學會了，你是魔法師了！' : '達成目標！全部拆光光！', { force: true });
  });
  bus.on('game:end', onEnd);
  bus.on('tutorial:step', onTutStep);
  bus.on('tutorial:done-step', () => { pop('好棒！👍', 50, 38, ''); say('好棒！', { force: true }); });
  bus.on('combo', d => { const n = +(d?.n ?? d?.count ?? d?.combo ?? d) || 0; showCombo(n); });
  bus.on('building:destroyed', d => onDestroyed(d));
  bus.on('save:changed', () => { if (S.screen === 'levels') renderLevels(); });
}

function setMode(m) {
  G().mode = m;
  try { if (M.input.HAND) M.input.HAND.mode = m; } catch (e) { /* */ }
  if (m === 'touch') { try { M.input.stopCamera?.(); } catch (e) { /* */ } }
}

async function startCam() {
  show('load'); S.loading = true;
  const bar = $('gLoadBar'), msg = $('gLoadMsg'), sub = $('gLoadSub');
  bar.style.width = '8%'; msg.textContent = '正在打開鏡頭…'; sub.textContent = '如果跳出詢問，請按「允許」';
  const onProgress = (p, t) => {
    if (!S.loading) return;
    if (p && typeof p === 'object') { t = p.text ?? p.msg ?? p.label; p = p.p ?? p.progress ?? p.value; }
    if (typeof p === 'string') { t = p; p = null; }
    if (typeof p === 'number' && isFinite(p)) bar.style.width = clamp(p <= 1 ? p * 100 : p, 5, 100) + '%';
    if (t) msg.textContent = t;
  };
  try {
    await M.input.initCamera(onProgress);
    if (!S.loading) return; // 使用者已改用手指
    S.loading = false;
    bar.style.width = '100%'; msg.textContent = '準備好了！';
    setMode('cam');
    say('鏡頭準備好了！', { force: true });
    setTimeout(() => show('levels'), 500);
  } catch (e) {
    if (!S.loading) return;
    S.loading = false;
    console.info('[ui] camera failed:', e?.message || e);
    msg.textContent = '鏡頭打不開 😢'; sub.textContent = '沒關係，改用手指玩！'; bar.style.width = '0%';
    say('鏡頭打不開，改用手指玩！', { force: true });
    setMode('touch');
    setTimeout(() => { if (S.screen === 'load') show('levels'); }, 1800);
  }
}

/* ================= 選關 ================= */
function renderLevels() {
  const el = $('gLevels'), L = M.game.LEVELS, SV = M.game.SAVE, themes = M.game.THEMES;
  const total = M.game.totalStars(), max = L.length * 3;
  const starStr = n => '⭐'.repeat(n) + '<span style="opacity:.35">' + '⭐'.repeat(3 - n) + '</span>';
  const nextI = Math.min(SV.unlocked, L.length - 1);
  el.innerHTML = `<div class="head"><button class="gbtn ghost sm" id="gLvBack">⬅️ 首頁</button>
      <h2>選一關！</h2><div class="gstarTotal">⭐ ${total} / ${max}</div></div>
    <div class="gthemes">${themes.map(T => {
      const idx = L.map((l, i) => i).filter(i => L[i].theme === T.key);
      return `<div class="gtheme ${T.key}"><h3>${T.icon} ${T.name}</h3><div class="glv">${idx.map(i => {
        const lock = !M.game.isUnlocked(i), b = SV.best[i];
        return `<button class="glvb${lock ? ' lock' : ''}${!lock && i === nextI && !b ? ' next' : ''}" data-i="${i}" aria-label="第${i + 1}關">${lock ? '🔒' : (L[i].tutorial ? '🎓' : L[i].boss ? '👑' : i + 1)}${!lock ? `<span class="st">${starStr(b?.stars || 0)}</span>` : ''}</button>`;
      }).join('')}</div><div class="glvname">${idx.map(i => `<span>${L[i].name}</span>`).join('')}</div></div>`;
    }).join('')}</div>`;
  $('gLvBack').onclick = () => { click(); M.game.showTitle(); };
  for (const b of el.querySelectorAll('.glvb')) b.onclick = () => {
    const i = +b.dataset.i;
    if (!M.game.isUnlocked(i)) { click(); say('先過前面的關卡喔！'); b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 250); return; }
    click(); M.game.startLevel(i);
  };
}

/* ================= 遊戲中 ================= */
let bannerTimer = 0;
function banner(t, s, ms = 1800) {
  const b = $('gBanner'); b.innerHTML = `<div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ''}`;
  b.classList.remove('hide'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.add('hide'), ms);
}

function onStart(d) {
  show('hud');
  $('gTut').classList.add('hide'); $('gStep').classList.add('hide');
  $('gPops').innerHTML = '';
  S.cdMax = {}; S.lastCur = null; S.lastComboShown = 0;
  const touch = G().mode === 'touch';
  $('gTouch').classList.toggle('hide', !touch);
  const L = M.game.LEVELS[d.level];
  if (d.tutorial) { banner(`🎓 ${L.name}`, '一起學五種魔法！', 1700); say('一起來學魔法吧！', { force: true }); }
  else {
    banner(`第 ${d.level + 1} 關　${L.name}`, `🎯 拆掉 ${Math.round(d.goal * 100)}%　⏱️ ${d.time} 秒`, 1700);
    say(`第${d.level + 1}關，${L.name}`, { force: true });
    if (touch) selectTouch(1, true);
  }
}
function onGo() {
  if (!G().tutorial) { pop('開始拆！', 50, 42); say('開始拆房子！', { force: true }); }
}

function selectTouch(i, silent) {
  const sp = spellsList()[i]; if (!sp) return;
  if (i === 4) {
    const ult = M.spells.SPELL_STATE?.ult ?? 1;
    if (ult < 1 && !G().tutorial) { if (!silent) { pop('能量還沒滿！', 50, 60, 'info'); say('黑洞能量還沒滿喔'); } return; }
  }
  S.selK = sp.k;
  try { M.spells.touchSelect?.(sp.k); } catch (e) { console.error(e); }
  try { M.input.setTouchGesture?.(sp.gesture || M.game.TOUCH_GESTURE[i]); } catch (e) { console.error(e); }
  if (!silent) { click(); say(sp.name); }
}

function onTutStep(d) {
  const sp = d.spell, n = d.step;
  if (G().mode === 'touch') { S.selK = sp.k; try { M.input.setTouchGesture?.(sp.gesture || M.game.TOUCH_GESTURE[n]); } catch (e) { /* */ } }
  const card = $('gTut');
  card.innerHTML = `<div class="big">${sp.hand}</div><div class="arrow">➜</div><div class="big">${sp.icon}</div>
    <div class="txt"><b>${sp.name}</b><span>${d.text}</span></div>`;
  card.classList.remove('hide'); card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
  clearTimeout(S.tutTimer); S.tutTimer = setTimeout(() => card.classList.add('hide'), 3000);
  const stp = $('gStep'); stp.classList.remove('hide');
  stp.innerHTML = `🎓 ${n + 1}/${d.steps} ` + Array.from({ length: d.steps }, (_, i) => `<i class="${i < n ? 'd' : i === n ? 'c' : ''}"></i>`).join('');
  say(`第${n + 1}招，${sp.name}！${d.text}`, { force: true });
}

function onEnd(r) {
  setTimeout(() => {
    const L = M.game.LEVELS[r.level] || {};
    const el = $('gResult');
    const win = r.win;
    el.innerHTML = `<div class="gpanel">
      <h2>${win ? '🎉 過關啦！' : '⏰ 時間到！'}</h2>
      <div class="gstars">${[0, 1, 2].map(() => '<span>⭐</span>').join('')}</div>
      <div class="gstats"><div>${Math.round(r.ratio * 100)}%<small>拆掉了</small></div><div>${r.score}<small>分數</small></div>${r.maxCombo > 1 ? `<div>x${r.maxCombo}<small>最高連擊</small></div>` : ''}</div>
      ${r.newBest ? '<div class="gnew">🏆 新紀錄！</div>' : (!win ? `<div class="gnew">要拆掉 ${Math.round(G().goal * 100)}% 才過關，再試一次！</div>` : '')}
      <div class="grow" style="margin-top:6px">
        ${win && r.hasNext ? '<button class="gbtn big" id="gNext">▶️ 下一關</button>' : ''}
        <button class="gbtn ${win && r.hasNext ? 'blue' : 'big'}" id="gAgain">🔄 再玩</button>
        <button class="gbtn pink" id="gMenu">🗺️ 選關</button>
      </div></div>`;
    show('result');
    $('gAgain').onclick = () => { click(); M.game.restart(); };
    $('gMenu').onclick = () => { click(); M.game.quitToMenu(); };
    if ($('gNext')) $('gNext').onclick = () => { click(); M.game.nextLevel(); };
    const spans = el.querySelectorAll('.gstars span');
    for (let i = 0; i < r.stars; i++) setTimeout(() => { spans[i].classList.add('on'); M.audio.play?.('star', i); }, 500 + i * 450);
    say(win ? (r.stars === 3 ? '太厲害了！三顆星！' : '過關啦！') : '時間到，再試一次！', { force: true });
    if (win && L.boss) setTimeout(() => say('你打倒魔王城堡了！', { force: true }), 2200);
  }, 700);
}

/* ---------- 彈跳字 ---------- */
function pop(text, xPct, yPct, cls = '') {
  const box = $('gPops'); if (!box) return;
  while (box.children.length > 4) box.firstChild.remove();
  if (cls !== 'info') { const busy = [...box.children].filter(c => !c.classList.contains('info') && Math.abs(parseFloat(c.style.left) - xPct) < 30).length; yPct += busy * 13; }
  const e = h('div', 'gpop ' + cls, text);
  e.style.left = xPct + '%'; e.style.top = yPct + '%';
  e.addEventListener('animationend', () => e.remove());
  box.appendChild(e);
}
function showCombo(n) {
  if (n < 2 || S.screen !== 'hud') return;
  if (n === S.lastComboShown) return;
  S.lastComboShown = n;
  // 只留最新的連擊字，不要一次疊好幾行
  $('gPops')?.querySelectorAll('.gpop.combo').forEach(el => el.remove());
  pop(`連擊 x${n}`, 72, 30, 'combo');
  if (n === 5 || n === 10) say(n === 5 ? '五連擊！' : '十連擊！好厲害！');
}
const _v = new THREE.Vector3();
let lastFallSay = 0;
function onDestroyed(d) {
  if (S.screen !== 'hud') return;
  let x = 50, y = 40;
  if (d?.center) {
    try {
      _v.copy(d.center); _v.y += 4; _v.project(camera);
      if (_v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1) { x = clamp((_v.x * 0.5 + 0.5) * 100, 15, 85); y = clamp((-_v.y * 0.5 + 0.5) * 100, 25, 75); }
    } catch (e) { /* */ }
  }
  pop('倒啦！', x, y);
  const now = performance.now();
  if (now - lastFallSay > 4500) { lastFallSay = now; say('倒啦！'); }
}

/* ---------- 每幀更新 HUD ---------- */
const DEFAULT_TIPS = { touch: ['👆 按住房子拖一拖，放開丟出去', '👆 點一下放法陣，再點一下引爆', '👆 按住變太陽，放開丟出去', '👆 點房子召喚閃電', '👆 按住變黑洞，放開爆炸'] };
function fmtTime(t) { t = Math.ceil(t); return t >= 60 ? `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}` : `${t}`; }

function frameHud() {
  if (hud.classList.contains('hide')) return;
  const g = G(), SS = M.spells.SPELL_STATE || {}, SP = spellsList(), HAND = M.input.HAND || {};
  const cur = SS.current ?? (g.mode === 'touch' ? S.selK : null);
  // 法術圖示
  const icons = $('gSpells').children, tb = $('gTouch').children;
  const ult = SS.ult ?? 0;
  for (let i = 0; i < SP.length; i++) {
    const k = SP[i].k;
    const cd = +(SS.cooldowns?.[k] || 0);
    if (cd > (S.cdMax[k] || 0)) S.cdMax[k] = cd;
    if (cd <= 0) S.cdMax[k] = 0;
    const frac = cd > 0 ? clamp(cd / (SP[i].cd || S.cdMax[k] || 1), 0, 1) : 0;
    const el = icons[i];
    el.classList.toggle('on', cur === k);
    el.style.setProperty('--cd', frac.toFixed(3));
    if (i === 4) { el.style.setProperty('--ult', ult.toFixed(3)); el.classList.toggle('full', ult >= 1); }
    const b = tb[i];
    if (b) {
      b.classList.toggle('sel', cur === k);
      b.style.setProperty('--cd', frac.toFixed(3));
      if (i === 4) b.classList.toggle('empty', ult < 1 && !g.tutorial);
    }
  }
  // 法術切換時（鏡頭模式）唸出名字
  if (cur && cur !== S.lastCur && g.mode === 'cam') { const s = SP.find(x => x.k === cur); if (s) say(s.name, { gap: 2 }); }
  S.lastCur = cur;
  // 提示
  let tip = SS.tip || '';
  if (tip && !hasEmoji(tip)) {
    const ks = SS.active || cur, sp = SP.find(x => x.k === ks);
    tip = (g.mode === 'touch' ? '👆 ' : sp ? sp.hand + ' ' : '✨ ') + tip;
  }
  if (!tip && cur) {
    const i = SP.findIndex(x => x.k === cur);
    tip = g.mode === 'touch' ? (SP[i]?.touchTip || DEFAULT_TIPS.touch[i]) : SP[i]?.tip || '';
  }
  if (!tip && g.mode === 'cam') tip = HAND.present ? '🤏 ☝️ 🖐️ ✌️ 🙌 比一個手勢！' : '🖐️ 把手舉到鏡頭前';
  if (!tip && g.mode === 'touch') tip = '👉 右下角選一個魔法';
  if (tip !== S.lastTip) { $('gTip').textContent = tip; S.lastTip = tip; }
  // 破壞率
  const r = g.ratio || 0, prog = $('gProg');
  prog.firstElementChild.style.width = `calc(${(r * 100).toFixed(1)}% - ${r > 0 ? 0 : 6}px)`;
  const goalEl = prog.querySelector('.goal');
  goalEl.style.left = (g.goal * 100) + '%';
  goalEl.style.display = g.tutorial ? 'none' : '';
  prog.classList.toggle('ok', !g.tutorial && r >= g.goal);
  prog.querySelector('b').textContent = Math.round(r * 100) + '%';
  // 時間
  const tm = $('gTime');
  if (g.tutorial) { tm.textContent = '🎓'; tm.classList.remove('warn'); }
  else if (g.phase === 'bonus' || (g.phase === 'end' && g.result?.win)) { tm.textContent = '🎉'; tm.classList.remove('warn'); }
  else { tm.textContent = '⏱️ ' + fmtTime(g.time); tm.classList.toggle('warn', g.time <= 10 && g.phase === 'play'); }
  // 準心
  const ret = $('gRet'), vp = viewport();
  const aim = HAND.aim || { x: 0.5, y: 0.5 };
  const showRet = S.screen === 'hud' && (g.mode === 'cam' ? HAND.present : HAND.touchDown);
  ret.style.opacity = showRet ? 1 : 0;
  if (showRet) ret.style.transform = `translate(${(aim.x * vp.w).toFixed(1)}px,${(aim.y * vp.h).toFixed(1)}px)`;
  ret.classList.toggle('charge', (SS.charge || 0) > 0.05);
  // 鏡頭
  $('gHandHint').classList.toggle('hide', !(g.mode === 'cam' && !HAND.present && S.screen === 'hud'));
  if (g.mode === 'cam') { const c = $('camCanvas'); if (c) { try { M.input.drawPreview?.(c); } catch (e) { /* */ } } }
  // 鏡頭模式沒有 combo 事件時，從 SPELL_STATE.combo 補
  if ((SS.combo || 0) >= 2 && SS.combo > S.lastComboShown) showCombo(SS.combo);
  if (!SS.combo || SS.combo < S.lastComboShown) S.lastComboShown = SS.combo || 0;
}

function loop() { requestAnimationFrame(loop); try { frameHud(); } catch (e) { if (!loop.err) { loop.err = 1; console.error('[ui]', e); } } }

/* ================= 轉橫提示 ================= */
function checkRotate() {
  const portrait = innerHeight > innerWidth && innerWidth < 760;
  const on = portrait && !S.rotateOK;
  $('gRotate')?.classList.toggle('hide', !on);
  if (on && G().running && !G().paused && S.screen === 'hud') M.game.pause();
}

/* ================= 家長 ================= */
function drawPin(bad) {
  const dots = $('gPinDots');
  [...dots.children].forEach((d, i) => d.classList.toggle('f', i < S.pinBuf.length));
  if (bad) { dots.classList.remove('bad'); void dots.offsetWidth; dots.classList.add('bad'); }
}
function pinKey(k) {
  click();
  if (k === '⌫') S.pinBuf = S.pinBuf.slice(0, -1);
  else if (k === '✓') { checkPin(); return; }
  else if (S.pinBuf.length < 4) S.pinBuf += k;
  drawPin();
  if (S.pinBuf.length === 4) setTimeout(checkPin, 120);
}
function checkPin() {
  if (S.pinBuf === (M.game.SAVE.pin || '1234')) { S.pinBuf = ''; show('parent'); }
  else { S.pinBuf = ''; drawPin(true); }
}
function renderParent() {
  const el = $('gParent'), C = CFG;
  const diff = [[0.7, '🐣 簡單'], [1, '🙂 普通'], [1.3, '🔥 困難']];
  el.innerHTML = `<div class="head"><h2>⚙️ 家長面板</h2><button class="gbtn sm" id="gParClose">✔️ 完成</button></div>
  <div class="gpanel">
    <label>手勢要停多久才算 <span><small>快</small><b id="vHold">${C.gestureHold.toFixed(2)} 秒</b><small>穩</small></span>
      <input type="range" id="sHold" min="0.05" max="0.5" step="0.01" value="${C.gestureHold}"></label>
    <label>準心靈敏度 <span><small>慢</small><b id="vGain">${C.aimGain.toFixed(1)} 倍</b><small>快</small></span>
      <input type="range" id="sGain" min="0.8" max="3" step="0.1" value="${C.aimGain}"></label>
    <label>難度（時間與目標）<div class="seg" id="segDiff">${diff.map(([v, t]) => `<button data-v="${v}" class="${Math.abs(C.difficulty - v) < 0.01 ? 'on' : ''}">${t}</button>`).join('')}</div></label>
    <label>聲音<div class="seg"><button id="tVoice" class="${C.voice ? 'on' : ''}">🗣️ 語音</button><button id="tSfx" class="${C.sfx ? 'on' : ''}">🔊 音效</button></div></label>
    <div class="full grow" style="justify-content:flex-start;gap:10px">
      <button class="gbtn blue sm" id="gUnlock">🔓 全部解鎖</button>
      <button class="gbtn sm" id="gExp">📤 產生存檔碼</button>
      <button class="gbtn sm" id="gImp">📥 讀入存檔碼</button>
      <button class="gbtn pink sm" id="gReset">🗑️ 重新開始</button>
    </div>
    <label class="full">存檔碼（換手機時複製貼上）<textarea id="gCode" placeholder="按「產生存檔碼」，或把存檔碼貼在這裡"></textarea></label>
    <label>改家長密碼（4 位數字）<div class="seg"><input id="gNewPin" inputmode="numeric" maxlength="4" style="flex:1;border:0;border-radius:12px;padding:6px 10px;font:900 18px inherit"><button id="gSetPin">儲存</button></div></label>
    <div class="msg" id="gParMsg"></div>
    <p class="full gsmall">存檔只放在這台裝置的瀏覽器裡；換裝置或清除瀏覽器資料前，先產生存檔碼。</p>
  </div>`;
  const msg = t => { $('gParMsg').textContent = t; };
  const saveCfg = () => M.game.save();
  $('gParClose').onclick = () => { click(); show('title'); };
  $('sHold').oninput = e => { C.gestureHold = +e.target.value; $('vHold').textContent = C.gestureHold.toFixed(2) + ' 秒'; saveCfg(); };
  $('sGain').oninput = e => { C.aimGain = +e.target.value; $('vGain').textContent = C.aimGain.toFixed(1) + ' 倍'; saveCfg(); };
  for (const b of $('segDiff').children) b.onclick = () => { click(); C.difficulty = +b.dataset.v; saveCfg(); renderParent(); };
  $('tVoice').onclick = () => { C.voice = !C.voice; saveCfg(); renderParent(); if (C.voice) say('語音打開了', { force: true }); };
  $('tSfx').onclick = () => { C.sfx = !C.sfx; saveCfg(); renderParent(); click(); };
  $('gUnlock').onclick = () => { click(); M.game.unlockAll(); msg('全部關卡都解鎖了！'); };
  $('gExp').onclick = () => { click(); const c = M.game.exportSave(); $('gCode').value = c; $('gCode').select(); try { navigator.clipboard?.writeText(c).then(() => msg('存檔碼已複製！'), () => msg('請長按複製存檔碼')); } catch (e) { msg('請長按複製存檔碼'); } };
  $('gImp').onclick = () => { click(); try { M.game.importSave($('gCode').value); renderParent(); $('gParMsg').textContent = '讀入成功！'; } catch (e) { msg('存檔碼不對，請再檢查一次'); } };
  $('gReset').onclick = () => {
    click();
    const b = $('gReset');
    if (b.dataset.arm) { M.game.resetSave(); renderParent(); $('gParMsg').textContent = '已經重新開始（設定保留在這台裝置）'; }
    else { b.dataset.arm = 1; b.textContent = '⚠️ 再按一次確定'; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = '🗑️ 重新開始'; } }, 3000); }
  };
  $('gSetPin').onclick = () => { click(); const v = $('gNewPin').value.trim(); if (/^\d{4}$/.test(v)) { M.game.SAVE.pin = v; M.game.save(); msg('密碼改好了：' + v); } else msg('要 4 位數字喔'); };
}

/* ================= 初始化 ================= */
export function init() {
  if (built) return; built = true;
  buildDom();
  loop();
  // main 可能先呼叫了 showTitle
  const ph = G().phase;
  if (G().running) show('hud'); else if (ph === 'title') show('title');
  checkRotate();
}
export function _state() { return S; }
