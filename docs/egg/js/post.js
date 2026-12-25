/* 偷蛋小英雄 3D — post.js（R10 畫質升級：真正的發光暈開、即時陰影、亮部保色）
   SE.post.init(renderer)        開機建立；不支援就自動退回原本畫法
   SE.post.setLevel(0|1|2)       0=原本畫法（省電） 1=發光 2=發光＋陰影
   SE.post.render(scene,camera)  取代 renderer.render
   SE.post.sun(light)            指定投射陰影的太陽
   做法：場景先畫到「亮度可以超過 1」的 16 位元畫布 → 只挑超過門檻的地方暈開（特效核心才亮得過去，雪地和白牆不會）→ 合成時亮部保留顏色，不再整片變白 */
(()=>{const T=THREE,SE=window.SE;let R=null,ok=false,lv=0,W=0,H=0,rtS=null,mips=[],sun=null,scan=0,tick=0,curSc=null,shSz=0;
const HOT={value:0};   // 特效核心加亮倍率（fx.js 的材質共用這個 uniform）
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const cam=new T.OrthographicCamera(-1,1,1,-1,0,1),qs=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false;qs.add(quad);
const sm=(u,f)=>new T.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:'varying vec2 vUv;\n'+f,depthTest:false,depthWrite:false,blending:T.NoBlending});
let mB,mD,mU,mC;
function mats(){
 mB=sm({t:{value:null},px:{value:new T.Vector2()}},`uniform sampler2D t;uniform vec2 px;
vec3 g(vec2 o){vec3 c=clamp(texture2D(t,vUv+o*px).rgb,0.,12.);float m=max(c.r,max(c.g,c.b));float s=clamp(m-1.22,0.,.5);s=s*s;return c*(max(s,m-1.47)/max(m,1e-4));}
void main(){vec3 a=g(vec2(-1.,-1.)),b=g(vec2(1.,-1.)),c=g(vec2(-1.,1.)),d=g(vec2(1.,1.));
 float wa=1./(1.+max(a.r,max(a.g,a.b))),wb=1./(1.+max(b.r,max(b.g,b.b))),wc=1./(1.+max(c.r,max(c.g,c.b))),wd=1./(1.+max(d.r,max(d.g,d.b)));   // 壓住單點閃爍
 gl_FragColor=vec4((a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd),1.);}`);
 mD=sm({t:{value:null},px:{value:new T.Vector2()}},`uniform sampler2D t;uniform vec2 px;void main(){vec3 s=texture2D(t,vUv).rgb*4.;
 s+=texture2D(t,vUv-px).rgb+texture2D(t,vUv+px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv-vec2(px.x,-px.y)).rgb;gl_FragColor=vec4(s/8.,1.);}`);
 mU=sm({t:{value:null},b:{value:null},px:{value:new T.Vector2()},k:{value:1}},`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec2 h=px;vec3 s=texture2D(t,vUv+vec2(-h.x*2.,0.)).rgb+texture2D(t,vUv+vec2(h.x*2.,0.)).rgb+texture2D(t,vUv+vec2(0.,h.y*2.)).rgb+texture2D(t,vUv+vec2(0.,-h.y*2.)).rgb;
 s+=(texture2D(t,vUv+vec2(-h.x,h.y)).rgb+texture2D(t,vUv+h).rgb+texture2D(t,vUv+vec2(h.x,-h.y)).rgb+texture2D(t,vUv-h).rgb)*2.;gl_FragColor=vec4(s/12.*k+texture2D(b,vUv).rgb,1.);}`);
 mC=sm({t:{value:null},b:{value:null},k:{value:.34}},`uniform sampler2D t,b;uniform float k;void main(){vec3 c=max(texture2D(t,vUv).rgb,0.)+texture2D(b,vUv).rgb*k;
 float m=max(c.r,max(c.g,c.b));if(m>.9){vec3 lin=min(c,1.);float lw=.6*(1.-smoothstep(1.35,2.1,m));float n=.9+.1*(1.-exp(-(m-.9)*2.6));c*=n/m;c=mix(c,vec3(n),smoothstep(1.2,5.,m)*.7);c=mix(c,lin,lw);}   // 白天的亮面照原本的樣子，特效的強光才保色
 float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.07);gl_FragColor=vec4(clamp(c,0.,1.),1.);}`)}
function pass(m,rt){quad.material=m;R.setRenderTarget(rt);R.render(qs,cam)}
function free(){if(rtS)rtS.dispose();rtS=null;mips.forEach(r=>r.dispose());mips=[];W=H=0}
const v2=new T.Vector2();
function size(){R.getDrawingBufferSize(v2);const w=v2.x|0,h=v2.y|0;if(w===W&&h===H&&rtS)return;free();W=w;H=h;
 const o={type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false};
 rtS=new T.WebGLMultisampleRenderTarget(w,h,Object.assign({stencilBuffer:true},o));   // R13：這版引擎沒有模板時深度只有 16 位元，遠處地面會出現橫紋；開模板就變 24 位元
 rtS.samples=4;
 let a=w>>1,b=h>>1;for(let i=0;i<5&&a>7&&b>7;i++){mips.push(new T.WebGLRenderTarget(a,b,Object.assign({depthBuffer:false},o)));a>>=1;b>>=1}}
// 開機檢查：真的畫一次、讀回來，確定這台裝置能用 16 位元畫布
function probe(){if(!R.capabilities.isWebGL2)return false;const g=R.getContext();g.getExtension('EXT_color_buffer_float');g.getExtension('EXT_color_buffer_half_float');
 let rt=null;try{rt=new T.WebGLMultisampleRenderTarget(8,8,{type:T.HalfFloatType,format:T.RGBAFormat,generateMipmaps:false,stencilBuffer:true});rt.samples=4;const s=new T.Scene();s.background=new T.Color(0,1,0);while(g.getError());R.setRenderTarget(rt);R.render(s,cam);const st=g.checkFramebufferStatus(g.FRAMEBUFFER);R.setRenderTarget(null);
  const t=new T.WebGLRenderTarget(8,8,{depthBuffer:false});quad.material=mC;mC.uniforms.t.value=rt.texture;mC.uniforms.b.value=null;mC.uniforms.k.value=0;pass(mC,t);const px=new Uint8Array(4);R.readRenderTargetPixels(t,2,2,1,1,px);t.dispose();R.setRenderTarget(null);
  return st===g.FRAMEBUFFER_COMPLETE&&px[1]>180&&px[0]<90&&!g.getError()}catch(e){return false}finally{if(rt)rt.dispose();R.setRenderTarget(null)}}
/* 陰影：太陽跟著鏡頭走、對齊格點（跑步時陰影邊緣不會抖）；只有不透明的立體物件會投影，只有地面會接 */
T.ShaderChunk.shadowmap_pars_fragment=T.ShaderChunk.shadowmap_pars_fragment.replace(/return shadow;/,'return mix(.34,1.,shadow);');   // 不要死黑，卡通感
const SKIP=/pebble|tuft|flowers|blob|:ol/;
function mark(sc){sc.traverse(m=>{if(!m.isMesh||m.userData.__r10)return;m.userData.__r10=1;const a=Array.isArray(m.material)?m.material[0]:m.material;if(!a)return;let q=m,reg=false,wd=false;while(q){if(/^reg\d+$/.test(q.name||''))reg=true;if(q.name==='world')wd=true;q=q.parent}
  const n=m.geometry.index?m.geometry.index.count:(m.geometry.attributes.position||{count:0}).count;
  if(wd&&a.type==='MeshLambertMaterial'&&!a.transparent){m.receiveShadow=true;return}
  if(wd&&a.type==='MeshLambertMaterial'&&n<=6){m.receiveShadow=true;return}
  if(a.type==='MeshToonMaterial'&&!a.transparent&&!SKIP.test(m.name||'')&&n>90)m.castShadow=true})}
const _d=new T.Vector3(),_r=new T.Vector3(),_u=new T.Vector3(),_c=new T.Vector3();
function aimSun(c){const L=sun,s=L.shadow,half=s.camera.right;_c.set(c.position.x,0,c.position.z-c.position.y*.95);_d.set(-19,27,13).normalize();_r.set(0,1,0).cross(_d).normalize();_u.copy(_d).cross(_r);
 const tx=half*2/s.mapSize.x,a=Math.round(_c.dot(_r)/tx)*tx,b=Math.round(_c.dot(_u)/tx)*tx,e=_c.dot(_d);_c.set(0,0,0).addScaledVector(_r,a).addScaledVector(_u,b).addScaledVector(_d,e);
 L.target.position.copy(_c);L.position.copy(_c).addScaledVector(_d,46);L.updateMatrixWorld();L.target.updateMatrixWorld()}
const P=SE.post={HOT,get ok(){return ok},get level(){return lv},
 init(r){R=r;mats();ok=probe();if(!ok)console.info('[post] 這台裝置不支援，使用原本畫法');R.info.autoReset=false;R.shadowMap.enabled=true;R.shadowMap.autoUpdate=false;R.shadowMap.type=T.PCFSoftShadowMap;return ok},
 sun(l){sun=l;l.castShadow=lv>1;const s=l.shadow;s.mapSize.set(1536,1536);const c=s.camera;c.left=c.bottom=-27;c.right=c.top=27;c.near=4;c.far=92;c.updateProjectionMatrix();s.bias=-.0012;s.normalBias=.04;s.radius=2.2},
 setSpan(f){if(!sun)return;const h=27*Math.round(f*5)/5,c=sun.shadow.camera;if(c.right===h)return;c.left=c.bottom=-h;c.right=c.top=h;c.updateProjectionMatrix();const r=h/27;sun.shadow.bias=-.0012*r*r;sun.shadow.normalBias=.04*r*r},   // 範圍變大時陰影較粗，偏移跟著加大才不會有橫紋
 setLevel(n){n=ok?n:0;if(n===lv)return;lv=n;HOT.value=n?1.5:0;if(!n)free();if(sun)sun.castShadow=n>1;if(n<2&&sun&&sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}},
 render(sc,c){R.info.reset();if(!lv){R.render(sc,c);return}
  if(lv>1&&sun){if(sc!==curSc||(scan=(scan+1)%20)===0){curSc=sc;mark(sc)}tick^=1;if(tick||!sun.shadow.map){aimSun(c);R.shadowMap.needsUpdate=true}}   // 陰影隔一格更新一次，省一半
  try{size();R.setRenderTarget(rtS);R.render(sc,c);
   mB.uniforms.t.value=rtS.texture;mB.uniforms.px.value.set(1/W,1/H);pass(mB,mips[0]);
   for(let i=1;i<mips.length;i++){mD.uniforms.t.value=mips[i-1].texture;mD.uniforms.px.value.set(1/mips[i-1].width,1/mips[i-1].height);pass(mD,mips[i])}
   up();
   mC.uniforms.t.value=rtS.texture;mC.uniforms.k.value=P.k;pass(mC,null)}
  catch(e){console.warn('[post] 改回原本畫法',e);ok=false;P.setLevel(0);R.setRenderTarget(null);R.render(sc,c)}},
 k:.46,_mark:mark};
// 由小到大疊回去；每層用另一張同尺寸的暫存，避免同時讀寫同一張
let tmp=[];function up(){if(tmp.length!==mips.length-1||!tmp[0]||tmp[0].width!==mips[0].width||tmp[0].height!==mips[0].height){tmp.forEach(t=>t.dispose());tmp=mips.slice(0,-1).map(m=>m.clone())}
 let src=mips[mips.length-1];for(let i=mips.length-2;i>=0;i--){mU.uniforms.t.value=src.texture;mU.uniforms.b.value=mips[i].texture;mU.uniforms.px.value.set(.5/src.width,.5/src.height);mU.uniforms.k.value=.9;pass(mU,tmp[i]);src=tmp[i]}mC.uniforms.b.value=src.texture}
})();
