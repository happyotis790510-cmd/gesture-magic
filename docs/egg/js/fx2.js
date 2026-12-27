/* 偷蛋小英雄 3D — fx2.js（R21：10 種「即時光影」神話，35–44）
   和舊款最大的不同：不用貼紙圖，全部用著色器即時算——地面陣、背後的大景、繞身的立體物、跑過留下的立體奇景。
   白天的亮地板會吃掉光，所以每一款都先在腳下鋪一圈夜色，光才會跳出來。
   一款 = {night 夜色, floor 地面 GLSL, back 背後大景, inst 繞身立體物[], wake 沿路立體奇景}
   全部動作都在 GPU 算（每款約 4–6 次繪製）；省電模式只留地面＋半數立體物。
   fx.js 會呼叫 SE.fx2.build(id, mode, save, L, tex) → {parts, wake}，每幀 step。 */
(function(){'use strict';
const T=THREE,SE=window.SE,TAU=Math.PI*2,PI=Math.PI;
const PRE={transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendEquation:T.AddEquation,side:T.DoubleSide};
const LIB=`uniform float uT,uHot,uPw,uBt,uAA,uFade,uAct;uniform vec3 uN,uA,uB,uC;uniform vec4 uQ;
#define PI 3.14159265
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
vec3 hue(float h){return .55+.45*cos(6.2832*(h+vec3(0.,.67,.33)));}
mat2 ro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float star(vec2 p,float k,float t){vec2 i=floor(p*k),f=fract(p*k)-.5;float h=h2(i);vec2 o=(vec2(h,fract(h*37.))-.5)*.6;float d=length(f-o);return step(.72,h)*(.5+.5*sin(t*(2.+h*5.)+h*40.))*smoothstep(.16,0.,d)*(.4+fract(h*91.));}
float ln(float d,float w){return smoothstep(w*2.2,0.,abs(d))*.35+smoothstep(w,0.,abs(d));}
vec4 fin(vec3 B,float A,vec3 g){g*=1.+uHot*.55;float a=clamp(A+uAA*max(g.r,max(g.g,g.b)),0.,1.);return vec4(B*A+g,a)*uFade;}
`;
const VQ='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
/* 平面類：body 可用 p(-1..1)、r、a、t，寫入 g(發光) B(底色) A(不透明度) */
const floorF=b=>LIB+`varying vec2 vUv;void main(){vec2 p=vUv*2.-1.;p.y=-p.y;float r=length(p),a=atan(p.y,p.x),t=uT;if(r>1.)discard;vec3 g=vec3(0.),B=uN;float A=.8*(1.-smoothstep(.42,1.,r)),M=1.-smoothstep(.6,.98,r);
{${b}}
g*=M;float w=clamp(uBt/.75,0.,1.);g+=mix(vec3(1.),uN*3.+.4,.5)*smoothstep(.07,0.,abs(r-w*1.02))*(1.-w)*step(.001,uBt)*.9;gl_FragColor=fin(B,A,g*(1.+uPw*.8));}`;
const backF=(b,asp)=>LIB+`varying vec2 vUv;void main(){vec2 q=vUv*2.-1.;vec2 p=q*vec2(${asp.toFixed(3)},1.);float r=length(p),a=atan(p.y,p.x),t=uT;vec3 g=vec3(0.),B=uN;float A=0.;
{${b}}
gl_FragColor=fin(B,clamp(A,0.,1.),g*(1.+uPw*.6));}`;
const RYX='mat3 rY(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}mat3 rX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}mat3 rZ(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}\n';
const VAR='varying vec3 vN,vV,vL;varying vec2 vUv;varying vec4 vS;varying float vF;\n';
/* 立體物：body 可改 P、N；aS=四個亂數、i=編號、vF=亮度/淡出 */
const instV=b=>LIB+VAR+RYX+`attribute vec4 aS;attribute float aI;void main(){vec3 P=position,N=normal;float i=aI,t=uT;vF=1.;vS=aS;vUv=uv;vL=position;
${b}
vec4 w=modelMatrix*vec4(P,1.);vN=mat3(modelMatrix)*N;vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
/* 沿路奇景：iW=(x,z,年齡0–1,大小) iS=(轉角,亂數,左右,秒)。E=長出來的彈跳、K=收場 */
const wakeV=b=>LIB+VAR+RYX+`attribute vec4 iW,iS;void main(){vec3 P=position,N=normal;float u=iW.z,t=uT;vF=1.;vS=vec4(iS.y,fract(iS.y*17.),iS.z,u);vUv=uv;vL=position;
float e=clamp(u/.24,0.,1.),E=1.-pow(1.-e,3.);E*=1.+.22*sin(e*PI);float K=1.-smoothstep(.72,1.,u);mat3 R=rY(iS.x);
${b}
P*=iW.w;vec4 w=vec4(P+vec3(iW.x,0.,iW.y),1.);vN=N;vV=cameraPosition-w.xyz;if(u>=1.||u<0.)w.y=-99.;gl_Position=projectionMatrix*viewMatrix*w;}`;
const solF=b=>LIB+VAR+`void main(){vec3 n=normalize(vN),v=normalize(vV);if(!gl_FrontFacing)n=-n;float nv=abs(dot(n,v)),fr=pow(1.-nv,2.5),t=uT;float li=.55+.45*dot(n,normalize(vec3(-.4,.8,.45)));vec3 h=normalize(v+normalize(vec3(-.4,.8,.45)));float sp=pow(max(dot(n,h),0.),40.);vec3 g=vec3(0.),B=uN;float A=1.;
{${b}}
if(A<.01&&max(g.r,max(g.g,g.b))<.01)discard;gl_FragColor=fin(B,clamp(A,0.,1.),g*(1.+uPw*.7));}`;

/* ---------- 模型 ---------- */
const G={};const geo=(k,f)=>G[k]||(G[k]=f());
function merge(L){const P=[],N=[],U=[];for(const [g0,m] of L){const g=(g0.index?g0.toNonIndexed():g0.clone());if(m)g.applyMatrix4(m);P.push(...g.attributes.position.array);N.push(...g.attributes.normal.array);U.push(...g.attributes.uv.array)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));return g}
const M4=(x,y,z,rx,ry,rz,s,sy)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx||0,ry||0,rz||0,'YXZ')),new T.Vector3(s||1,sy||s||1,s||1));
const flat=g=>{const q=g.index?g.toNonIndexed():g;q.computeVertexNormals();return q};
const crystal=()=>geo('crystal',()=>merge([[flat(new T.CylinderGeometry(.26,.2,1,6,1,true)),M4(0,.5,0)],[flat(new T.ConeGeometry(.26,.5,6,1,true)),M4(0,1.25,0)]]));
const cluster=()=>geo('cluster',()=>merge([[0,0,0,0,1.5,1],[.42,.1,-.38,.0,1,.8],[-.42,.05,.42,.3,1.1,.85],[.1,.36,-.1,.45,.75,.7],[-.15,-.34,.12,-.5,.8,.75],[.7,.2,-.75,.1,.55,.6],[-.72,-.1,.8,-.1,.6,.62]].map(([x,z,rz,rx,sy,s])=>[crystal(),M4(x,-.08,z,rx,0,rz,s,sy)])));
const octa=()=>geo('octa',()=>flat(new T.OctahedronGeometry(1,0)));
const ball=()=>geo('ball',()=>new T.SphereGeometry(1,24,16));
const quad=()=>geo('quad',()=>{const g=new T.PlaneGeometry(1,1);return g});
/* 花瓣：底在原點、往上長、中間兜起來（杯狀） */
const petal=()=>geo('petal',()=>{const nu=6,nv=9,P=[],U=[],I=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const v=j/nv,u=i/nu*2-1,w=.34*Math.pow(Math.sin(PI*Math.min(1,.06+Math.pow(v,.82)*.94)),.75)*(1-.0*v);P.push(u*w,v,.34*Math.sin(v*2.2)*.5+u*u*w*.75-.12*v*v);U.push(i/nu,v)}
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=j*(nu+1)+i;I.push(k,k+1,k+nu+1,k+1,k+nu+2,k+nu+1)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();return g});
const lotus=()=>geo('lotus',()=>{const L=[];[[8,1.12,1.0],[8,.72,.9],[6,.32,.72]].forEach(([n,til,s],k)=>{for(let i=0;i<n;i++)L.push([petal(),new T.Matrix4().makeRotationY(i/n*TAU+k*.39).multiply(M4(0,.05,.1,til,0,0,s))])});return merge(L)});
const lantern=()=>geo('lantern',()=>{const g=new T.LatheGeometry([[0,1.1],[.3,1.08],[.46,.95],[.5,.72],[.44,.3],[.34,0]].map(([x,y])=>new T.Vector2(x,y)),12);g.computeVertexNormals();return g});
const star3=()=>geo('star3',()=>{const P=[];for(let i=0;i<10;i++){const a=i/10*TAU+PI/2,b=(i+1)/10*TAU+PI/2,r=i%2?.45:1,q=i%2?1:.45,A=[Math.cos(a)*r,Math.sin(a)*r,0],B=[Math.cos(b)*q,Math.sin(b)*q,0];P.push(0,0,.34,...A,...B,0,0,-.34,...B,...A)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(P.length/3*2),2));g.computeVertexNormals();return g});
/* 蝴蝶：左右各一片（uv.x 0=身體 1=翅尖） */
const bfly=()=>geo('bfly',()=>{const P=[],U=[],N=[];for(const s of[-1,1]){const q=[[0,-1],[1,-1],[0,1],[1,-1],[1,1],[0,1]];for(const [x,z] of q){P.push(x*s,0,z);U.push(x,z*-.5+.5);N.push(0,1,0)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));return g});
const ringG=()=>geo('ringG',()=>{const g=new T.RingGeometry(1.35,2.25,48,1);return g});

/* 翅膀圖案（大小蝴蝶共用）：u 0..1 身體→翅尖、v 0..1 下→上。回傳 (內部距離, 邊框, 脈絡) */
const WING=`vec3 wing(vec2 q){vec2 c=vec2(q.x,q.y*2.-1.);float a=atan(c.y+.12,c.x),r=length(vec2(c.x,c.y+.12));
float up=1.02*pow(max(cos((a-.6)*1.38),0.),.72)*(1.-.05*cos(a*9.)),dn=.74*pow(max(cos((a+.82)*1.62),0.),.7)*(1.+.08*cos(a*17.));float R=max(up,dn);
float d=R-r;float v=smoothstep(.030,.0,abs(sin(a*7.5))*r*.33)*step(.12,r);v=max(v,smoothstep(.022,0.,abs(r-R*.62)-.004)*.9);return vec3(d,smoothstep(.13,.03,d)*step(0.,d),v);}\n`;

/* ---------- 十款 ---------- */
const S={};
/* 35 極光天幕 */
S[35]={night:'#06142e',R:8,
 floor:`float n=fbm(p*3.2+vec2(t*.12,-t*.18));float b=pow(.5+.5*sin(r*17.-t*2.2+n*8.),4.);vec3 c=mix(vec3(.1,1.,.62),vec3(.55,.35,1.),smoothstep(.2,.85,r+n*.3));g+=c*b*.75*smoothstep(1.,.2,r);
 float s6=abs(mod(a+t*.12,PI/3.)-PI/6.);vec2 k=r*vec2(cos(s6),sin(s6));float sn=ln(k.y,.007)*step(k.x,.52);for(int j=0;j<3;j++){float x0=.18+float(j)*.12;vec2 z=k-vec2(x0,0.);sn=max(sn,ln(z.y-z.x*1.2,.007)*step(0.,z.x)*step(z.x,.075));}g+=vec3(.6,1.,.95)*sn*1.1;g+=vec3(.8,1.,1.)*star(p,16.,t)*1.4;`,
 back:{w:19,h:8.6,y:3.7,z:-3.2,f:`float ex=1.-smoothstep(.62,1.,abs(q.x));float sky=smoothstep(-.95,-.3,q.y)*smoothstep(1.,.2,q.y)*ex;A=sky*.5;g+=vec3(.85,.95,1.)*star(p+vec2(t*.01,0.),7.,t)*sky*1.3;
 for(int j=0;j<4;j++){float f=float(j);float x=p.x*1.25+f*1.9+t*.09*(1.+f*.3);float w=fbm(vec2(x*.9,t*.13+f*3.));float y0=-.72+.17*f+.42*(w-.45)+.1*sin(x*2.1+t*.6);float hh=q.y-y0;float ray=.45+.75*ns(vec2(x*9.+w*7.,t*.5+f))*ns(vec2(x*23.,t*.9));
 float I=smoothstep(-.02,.045,hh)*exp(-max(hh,0.)*(2.1+f*.25))*ray;vec3 c=mix(vec3(.12,1.,.5),vec3(.1,.75,1.),smoothstep(0.,.35,hh));c=mix(c,vec3(.72,.25,1.),smoothstep(.25,.8,hh));c+=vec3(1.,.35,.6)*smoothstep(.05,0.,abs(hh-.0))*.35;g+=c*I*ex*(1.25-.15*f);}`},
 inst:[{g:octa,n:16,v:`float an=i*2.399+t*(.5+aS.x*.4),R=1.9+aS.y*1.9;P*=vec3(.1,.26,.1)*(.7+aS.z*.8);P=rY(t*2.+i)*P;N=rY(t*2.+i)*N;P+=vec3(cos(an)*R,.5+aS.w*3.+sin(t*1.3+i)*.25,sin(an)*R);`,f:`vec3 c=mix(vec3(.2,1.,.7),vec3(.6,.45,1.),vS.x);B=c*(.45+.5*li);g+=c*fr*.9+vec3(1.)*sp;`}],
 wake:{g:quad,ev:1.3,life:1.1,w:1,add:1,v:`P=vec3(position.x*3.4,(position.y+.5)*5.6*E,0.);P=rY(iS.x*.12)*P;vF=K*E;`,f:`float n=ns(vec2(vUv.x*14.+vS.x*30.,t*1.4));float y=vUv.y;float ex=smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x);vec3 c=mix(mix(vec3(.12,1.,.5),vec3(.1,.7,1.),smoothstep(0.,.4,y)),vec3(.8,.3,1.),smoothstep(.35,.9,y));float I=(.35+.9*n)*exp(-y*2.4)*smoothstep(0.,.06,y)*ex*vF;A=I*.5;B=c*.55;g+=c*I*.42;`}};
/* 36 星河萬象 */
const PLANET=`float k=vS.x*5.;vec3 L=normalize(vL);float la=L.y+.12*(fbm(vec2(atan(L.z,L.x)*2.,L.y*4.))-.5);vec3 c;
 if(vS.w>.9){c=mix(vec3(1.,.72,.4),vec3(.82,.42,.3),.5+.5*sin(la*17.));c=mix(c,vec3(1.,.93,.78),smoothstep(.55,.9,sin(la*9.+1.)));}
 else if(k<1.){float m=fbm(L.xz*2.6+L.y*2.);c=mix(vec3(.1,.45,1.),vec3(.25,.85,.4),smoothstep(.48,.54,m));c=mix(c,vec3(1.),smoothstep(.55,.7,fbm(L.xy*3.+t*.1)));}
 else if(k<2.){float m=abs(fbm(L.xy*3.+4.)-.48);c=vec3(.32,.1,.12);g+=vec3(1.,.4,.08)*smoothstep(.07,0.,m)*1.5;}
 else if(k<3.)c=mix(vec3(.55,.9,1.),vec3(.3,.5,1.),.5+.5*sin(la*12.));else if(k<4.)c=mix(vec3(1.,.5,.8),vec3(.6,.3,1.),.5+.5*sin(la*9.+2.));else c=mix(vec3(1.,.85,.3),vec3(1.,.5,.2),fbm(L.zy*4.));
 B=c*(.35+.85*li);`;
S[36]={night:'#0a0630',R:8,
 floor:`float sp2=a*2.+log(r+.04)*5.5-t*1.1;float n=fbm(ro(-t*.25)*p*6.);float arm=pow(.5+.5*cos(sp2+n*2.2),2.6);vec3 c=mix(vec3(1.,.55,.85),vec3(.3,.5,1.),smoothstep(.08,.7,r));g+=c*arm*(.35+n*1.3)*exp(-r*1.9)*1.5;g+=vec3(1.,.85,.6)*exp(-r*r*46.)*1.3;
 vec2 pr=ro(-t*.22)*p;g+=vec3(.9,.92,1.)*(star(pr,13.,t)+star(pr+3.,24.,t)*.8)*1.7;for(int j=0;j<4;j++)g+=vec3(.5,.7,1.)*ln(r-(.27+float(j)*.115),.0025)*.35;`,
 back:{w:12,h:8,y:3.4,z:-3,f:`float e=1.-smoothstep(.35,1.,length(q));vec2 k=p*1.7+vec2(t*.05,0.);float n=fbm(k+fbm(k*1.6+t*.06)*1.5);A=e*(.35+n*.5);B=mix(vec3(.05,.02,.2),vec3(.2,.05,.4),n);vec3 c=mix(vec3(1.,.25,.7),vec3(.2,.55,1.),smoothstep(.3,.75,fbm(k*.8+7.)));g+=c*pow(n,2.4)*e*2.1;g+=vec3(1.)*(star(p,8.,t)+star(p+5.,15.,t)*.7)*e*1.7;`},
 inst:[{g:ball,n:7,v:`float R=2.2+i*.55,an=i*2.1+t*(1.25-i*.11);float s=.2+aS.y*.2;if(i<.5){s=.98;P=rZ(.35)*rY(t*.35)*P;N=rZ(.35)*rY(t*.35)*N;P=P*s+vec3(-2.7,4.1+sin(t*.8)*.12,-2.7);vS.w=1.;}else{vS.w=0.;vS.x=mod(i,5.)/5.+.05;P=rY(t+i)*P*s+vec3(cos(an)*R,1.15+sin(an+i)*.75,sin(an)*R*.92);N=rY(t+i)*N;}`,f:PLANET+`g+=(vS.w>.9?vec3(1.,.7,.45):vec3(.5,.75,1.))*fr*1.1+sp*.35;`},
  {g:ringG,n:1,fl:1,v:`P=rZ(.35)*rX(1.25)*P*.98;P+=vec3(-2.7,4.1+sin(t*.8)*.12,-2.7);`,f:`float q=(length(vL.xy)-1.35)/.9;float b=.55+.45*sin(q*34.);A=.75*b*smoothstep(0.,.06,q)*smoothstep(1.,.9,q);B=mix(vec3(1.,.85,.62),vec3(.8,.55,.85),q);g+=B*.25*A;`}],
 wake:{g:ball,ev:2.1,life:1.2,w:1,v:`float s=(.38+.3*iS.y)*E*K;N=R*N;P=R*P*s;P.y+=.55+u*1.7;vS.x=iS.y;vS.w=0.;`,f:PLANET+`g+=vec3(.6,.7,1.)*fr*1.3+sp*.4;`}};
/* 37 萬花晶宮 */
const CRY=`float se=vS.x;vec3 ir=hue(nv*1.15+se+vL.y*.22+t*.08);vec3 dp=mix(vec3(.16,.12,.5),ir,.55);float fc=.5+.5*dot(n,vec3(.5,.3,.8));B=dp*(.45+.75*fc);A=.93;g+=ir*fr*1.15+vec3(1.)*sp*1.2;float sc=smoothstep(.09,0.,abs(fract(vL.y*.55-t*.45+se)-.5)-.02);g+=ir*sc*.5+ir*smoothstep(.35,0.,vL.y)*.45;`;
S[37]={night:'#140838',R:7.6,
 floor:`float s=PI/6.;float a2=abs(mod(a+t*.12,s*2.)-s);vec2 k=r*vec2(cos(a2),sin(a2))*2.4;vec2 k0=k;float e=exp(-r*1.6);for(int j=0;j<4;j++){k=abs(fract(k*1.34)-.5);float d=length(k)*exp(-length(k0)*.7);d=abs(sin(d*8.+t*.9)/8.);d=pow(.0095/max(d,.002),1.15);g+=hue(length(k0)*.35+float(j)*.23+t*.14)*d*e*.8;}g=min(g,vec3(1.7));`,
 back:{w:11,h:7.5,y:3.2,z:-3.3,f:`vec2 k=vec2(p.x,q.y+1.);float an=atan(k.x,k.y),R=length(k);float fan=pow(.5+.5*sin(an*13.+sin(t*.5)*2.),5.)+.6*pow(.5+.5*sin(an*21.-t*.7),7.);float m=smoothstep(1.95,.4,R)*smoothstep(1.35,.5,abs(an));A=m*.42;g+=hue(an*.42+.5+t*.05)*fan*m*.95;g+=vec3(1.)*star(p,9.,t)*m*1.5;`},
 inst:[{g:crystal,n:13,v:`float u=(i-6.)/6.,an=u*1.75;float gr=.92+.08*sin(t*1.7+i*1.3)+uPw*.25;float H=(2.7-abs(u)*1.45+mod(i,2.)*-.55)*gr;P*=vec3(1.05+.35*mod(i+1.,2.),H,1.05+.35*mod(i+1.,2.));float lz=-u*.62,lx=-.22;P=rZ(lz)*rX(lx)*P;N=rZ(lz)*rX(lx)*normalize(N*vec3(1.,.4,1.));P+=vec3(sin(an)*2.7,-.15,-1.1-cos(an)*1.35);vS.x=i*.13;`,f:CRY},
  {g:octa,n:12,v:`float an=i*.5236+t*1.1;P*=vec3(.13,.24,.13)*(.8+aS.z*.7);P=rY(t*3.+i)*P;N=rY(t*3.+i)*N;P+=vec3(cos(an)*2.15,1.35+sin(an*2.+t)*.55,sin(an)*2.15);vS.x=i*.083;`,f:CRY}],
 wake:{g:cluster,ev:1.35,life:1.25,w:1,v:`P=R*P*vec3(1.,E,1.)*1.12*(.25+.75*E);P.y-=(1.-K)*2.4;N=R*N;vS.x=iS.y;vF=1.;`,f:CRY}};
/* 38 千瓣蓮華 */
const PET=`float v=vUv.y,u=abs(vUv.x*2.-1.);vec3 c=mix(vec3(1.,.93,.78),vec3(1.,.5,.74),smoothstep(.05,.8,v));c=mix(c,vec3(.93,.2,.58),smoothstep(.7,1.,v)*.75);float ve=smoothstep(.16,0.,abs(sin(vUv.x*15.)))*.14*(1.-v);B=c*(.62+.45*li)-ve;A=.95;g+=vec3(1.,.72,.35)*smoothstep(.45,0.,v)*.55+vec3(1.,.6,.8)*smoothstep(.72,1.,u)*.55+vec3(1.,.8,.9)*fr*.35;float sh=smoothstep(.12,0.,abs(fract(v*.7-t*.35+vS.x)-.5)-.02);g+=vec3(1.,.85,.6)*sh*.28;`;
S[38]={night:'#2a0a34',R:7.4,
 floor:`for(int j=0;j<4;j++){float f=float(j);float n=8.+f*4.;float R=.2+f*.15;float pe=pow(abs(cos(a*n*.5+t*(.18+f*.05)*(mod(f,2.)<.5?1.:-1.)*n*.25)),.7);g+=mix(vec3(1.,.8,.35),vec3(1.,.45,.75),f/3.)*ln(r-(R+.105*pe),.0055)*.95;g+=vec3(1.,.8,.4)*ln(r-R,.0028)*.6;}g+=vec3(1.,.62,.4)*exp(-r*4.)*.55;float rp=pow(.5+.5*sin(r*34.-t*3.),10.);g+=vec3(1.,.7,.85)*rp*.16;g+=vec3(1.,.9,.6)*star(p,15.,t)*1.3;`,
 back:{w:8.4,h:8.4,y:3.5,z:-2.8,f:`float e=1.-smoothstep(.55,1.,r);A=e*.42;float ry=pow(.5+.5*sin(a*24.+t*.5),6.)*.5+pow(.5+.5*sin(a*12.-t*.8),8.);g+=vec3(1.,.78,.4)*ry*smoothstep(.95,.3,r)*smoothstep(.18,.4,r)*.75;for(int j=0;j<3;j++){float f=float(j);float n=10.+f*4.;float pe=pow(abs(cos(a*n*.5+t*(.5-f*.32))),.65);float R=.36+f*.14;float d=r-(R+.11*pe);g+=mix(vec3(1.,.85,.45),vec3(1.,.5,.8),f*.45)*(ln(d,.008)+smoothstep(.0,-.1,d)*smoothstep(-.16,-.05,d)*.25);}g+=vec3(1.,.9,.7)*ln(r-.33,.01)*1.2+vec3(1.,.72,.4)*smoothstep(.36,.0,r)*.75;A=max(A,smoothstep(.4,.2,r)*.6);`},
 inst:[{g:petal,n:30,v:`float L=i<8.?0.:i<18.?1.:2.;float n=L<.5?8.:L<1.5?10.:12.,k=L<.5?i:L<1.5?i-8.:i-18.;float an=k/n*2.*PI+L*.3+t*.22;float op=.5+.5*sin(t*1.1);float til=.42+L*.34+op*.16+uPw*.25;float s=1.45+L*.42;P*=vec3(1.18,1.,1.18)*s;P=rX(til)*P;N=rX(til)*N;P.z+=.55+L*.2;P.y+=.02;P=rY(an)*P;N=rY(an)*N;vS.x=k/n+L*.3;`,f:PET}],
 wake:{g:lotus,ev:1.7,life:1.35,w:1,v:`float o=mix(.35,1.,E);P=vec3(P.x*o,P.y*(1.55-.55*o),P.z*o)*1.15*E*K;P=R*P;N=R*N;P.y+=.05+u*.35;`,f:PET}};
/* 39 幻夢蝶舞 */
const BF=`vec3 w=wing(vUv);if(w.x<0.)discard;float se=vS.x;vec3 c=mix(vec3(.12,.55,1.),vec3(.95,.3,1.),fract(se*3.7));c=mix(c,vec3(1.,.75,.3),step(.8,se)*.8);B=mix(c*.9,vec3(.05,.02,.18),max(w.y,w.z*.8));A=.96*vF;g+=(c*(1.-w.y)*(.55+.4*(1.-vUv.x)))*vF;`;
S[39]={night:'#160a3c',R:7.4,
 floor:`vec2 k=p*5.2;vec2 id=floor(k);vec2 f=fract(k)-.5;float hh=h2(id+3.);f-=(vec2(hh,fract(hh*57.))-.5)*.3;float fa=atan(f.y,f.x)+t*(hh-.5),fr2=length(f);float bl=smoothstep(0.,1.,sin(t*.9+hh*20.)*.5+.75);float R=(.2+.13*cos(fa*5.))*bl;vec3 c=hue(.62+hh*.45);float in_=smoothstep(R,R-.05,fr2);g+=c*in_*(.45+1.4*fr2)*.95*smoothstep(1.,.25,length(id+.5)/5.2);g+=vec3(1.,.85,.4)*smoothstep(.07,.03,fr2)*1.1*smoothstep(1.,.25,length(id+.5)/5.2);g+=vec3(.6,.4,1.)*pow(.5+.5*sin(r*20.-t*2.),8.)*.25;g+=vec3(1.,.9,1.)*star(p,18.,t)*1.4;`,
 back:{wings:1,sz:4.5,y:2.2,z:-.9,f:WING,b:`vec2 w2=vec2(vUv.x,vUv.y);vec3 w=wing(w2);if(w.x<0.)discard;vec2 c=vec2(w2.x,w2.y*2.-1.);float R=length(c+vec2(0.,.12));vec3 k=mix(vec3(.25,.95,1.),vec3(.2,.35,1.),smoothstep(.1,.5,R));k=mix(k,vec3(.85,.25,1.),smoothstep(.42,.8,R));k=mix(k,vec3(1.,.55,.8),smoothstep(.72,1.,R));float cell=.6+.4*sin(R*22.-t*3.);B=mix(k*.75,vec3(.07,.02,.22),max(w.y,w.z));A=.93;g+=k*(1.-max(w.y,w.z))*(.42+.38*cell);float ed=smoothstep(.022,.0,w.x);g+=vec3(.6,.9,1.)*ed*.9;float dt=0.;for(int j=0;j<5;j++){float an=-.75+float(j)*.42;vec2 o=vec2(cos(an),sin(an))*.79-vec2(0.,.12);dt+=smoothstep(.04,.02,length((c-o)*vec2(1.,1.)));}g+=vec3(1.,.95,.7)*dt;g+=vec3(1.)*star(c,12.,t)*(1.-w.y)*1.3;`},
 inst:[{g:bfly,n:26,wing:1,v:`float fl=sin(t*(11.+aS.x*5.)+i*2.)*.62+.3;float x=abs(P.x);P=vec3(sign(P.x)*x*cos(fl),x*sin(fl),P.z)*(.32+aS.y*.3);float an=i*2.399+t*(.7+aS.z*.7),R=1.5+aS.w*2.5;P=rX(.75)*P;P=rY(sin(an)*.7+sin(t+i)*.4)*P;P+=vec3(cos(an)*R,.7+aS.x*3.2+sin(t*1.9+i*3.)*.45,sin(an)*R);`,f:BF}],
 wake:{g:bfly,ev:.7,life:1.5,w:1,N:22,wing:1,v:`float fl=sin(t*13.+iS.y*40.)*.62+.3;float x=abs(P.x);P=vec3(sign(P.x)*x*cos(fl),x*sin(fl),P.z)*(.42+.3*iS.y)*E;P=rY(sin(iS.x)*.7+sin(u*6.)*.4)*rX(.8)*P;P+=vec3(sin(u*7.+iS.x)*.7,.3+u*4.2,cos(u*5.+iS.x)*.5);vF=K;`,f:BF}};
/* 40 時空之門 */
const PORT=`float rr=r;float sw=a*3.+log(rr+.03)*7.+t*3.4;float n=fbm(vec2(cos(a),sin(a))*2.4+vec2(rr*4.-t*.9,t*.2));float s=pow(.5+.5*sin(sw+n*3.),2.);`;
S[40]={night:'#04202c',R:7.6,
 floor:`vec3 go=vec3(1.,.78,.32),tl=vec3(.2,1.,.92);g+=go*(ln(r-.78,.006)+ln(r-.7,.003)+ln(r-.3,.004));float a1=a+t*.15;float t60=abs(fract(a1/(2.*PI)*60.)-.5);g+=go*step(.38,t60)*step(.71,r)*step(r,.76)*.8;float s12=fract(a1/(2.*PI)*12.)-.5;float bars=step(abs(abs(s12)-.06),.022)+step(abs(s12),.0);g+=tl*bars*step(.56,r)*step(r,.67)*1.1;
 float a2=a-t*.5;g+=tl*step(.35,fract(a2/(2.*PI)*18.))*ln(r-.5,.012)*.8;float a3=a+t*.8;g+=go*step(.5,fract(a3/(2.*PI)*9.))*ln(r-.42,.009)*.8;
 vec2 h=ro(t*.9)*p;g+=go*smoothstep(.022,.008,abs(h.x))*step(0.,h.y)*step(h.y,.62)*1.1;h=ro(t*.09)*p;g+=tl*smoothstep(.03,.012,abs(h.x))*step(0.,h.y)*step(h.y,.42)*1.1;g+=tl*exp(-r*5.)*.5+vec3(1.,.95,.8)*star(p,16.,t)*1.2;`,
 back:{w:8.6,h:8.6,y:3.7,z:-2.9,f:PORT+`float in_=1.-smoothstep(.6,.63,r);B=mix(vec3(.01,.05,.12),vec3(.03,.22,.32),s);A=in_*.96;g+=in_*(mix(vec3(.1,.9,1.),vec3(.45,.35,1.),smoothstep(.1,.6,r))*s*(.25+r*1.25)*(.5+n)+vec3(.85,1.,1.)*exp(-r*r*38.)*1.5+vec3(1.)*star(ro(t*.5+1.2/(r+.25))*p,9.,t)*1.3);
 float fr3=smoothstep(.61,.63,r)*(1.-smoothstep(.8,.82,r));float bev=.55+.45*sin((r-.61)/.2*PI);vec3 gold=mix(vec3(.55,.32,.1),vec3(1.,.82,.4),bev*(.7+.3*sin(a*2.+1.)));B=mix(B,gold,fr3);A=max(A,fr3);float ru=a+t*.35;float cel=fract(ru/(2.*PI)*16.);float ci=floor(ru/(2.*PI)*16.);float ry=(r-.715)/.05;vec2 z=vec2((cel-.5)*3.2,ry);float gl=min(abs(z.x),min(abs(z.y-z.x*(h1(ci)>.5?1.:-1.)),abs(z.y-(h1(ci+7.)-.5))));float box=step(abs(z.x),.75)*step(abs(z.y),1.);g+=vec3(.35,1.,.95)*smoothstep(.2,.06,gl)*box*fr3*(.75+.4*sin(t*3.+ci));g+=vec3(.3,1.,1.)*(ln(r-.615,.012)+ln(r-.82,.008)*.6)+vec3(.2,.8,.9)*smoothstep(1.,.82,r)*step(.82,r)*.35;`},
 inst:[{g:octa,n:14,v:`float an=i*.449+t*.8;float R=2.3+.35*sin(i*2.);P*=vec3(.17,.34,.1);P=rY(-an)*rZ(sin(t+i)*.3)*P;N=rY(-an)*N;P+=vec3(cos(an)*R,1.4+sin(t*1.5+i*1.7)*.7,sin(an)*R);`,f:`vec3 c=mix(vec3(.15,.95,.9),vec3(1.,.8,.35),step(.5,fract(vS.x*7.)));B=c*(.4+.6*li);g+=c*fr+sp+c*.25;`}],
 wake:{g:quad,ev:2.3,life:1.15,w:1,add:1,v:`P=vec3(position.x*2.5,(position.y+.5)*3.7,0.)*E*K;P=rY(.35*iS.z)*P;P.y+=.05;`,f:`vec2 p=(vUv*2.-1.);float r=length(p),a=atan(p.y,p.x);if(r>1.)discard;`+PORT+`float in_=1.-smoothstep(.74,.8,r);B=vec3(.02,.12,.2);A=in_*.9;g+=in_*mix(vec3(.1,.95,1.),vec3(.5,.35,1.),r)*s*(.3+r)+vec3(1.,.82,.4)*ln(r-.82,.05)*.95+vec3(.8,1.,1.)*exp(-r*r*20.);`}};
/* 41 烈日神輪 */
const FIRE=`float y=vUv.y;`;
S[41]={night:'#3a0c04',R:7.8,
 floor:`float a1=a+t*.22;float k=abs(fract(a1/(2.*PI)*16.)-.5)*2.;float lg=mod(floor(a1/(2.*PI)*16.+.5),2.);float tip=mix(.62,.9,lg);float ed=.3+(tip-.3)*pow(k,1.25);float rayd=ed-r;float n=fbm(p*5.-vec2(0.,t*.6));g+=mix(vec3(1.,.85,.3),vec3(1.,.28,.05),smoothstep(.25,.85,r))*smoothstep(0.,.05,rayd)*step(.27,r)*(.2+n*.95)*.85;g+=vec3(1.,.8,.35)*(ln(rayd,.007)*step(.27,r)+ln(r-.27,.008)+ln(r-.22,.004));g+=vec3(1.,.5,.12)*exp(-r*5.)*.45;`,
 back:{w:10.4,h:10.4,y:4,z:-3.1,f:`vec2 d=p/max(r,1e-3);float n=fbm(d*2.6+vec2(-t*.35,t*.2)+r*1.8);float n2=fbm(d*6.+vec2(t*.3,-t*.5)-r*2.);float cor=pow(max(0.,1.-(r-.34)*1.7),3.)*(.35+n*1.1);float flare=smoothstep(.0,.35,n2*n*2.4-(r-.34)*1.9)*step(.33,r);A=smoothstep(.98,.35,r)*.5*step(.3,r)+step(r,.35);B=vec3(.35,.05,.01);float lim=smoothstep(1.,.8,r);g+=step(.33,r)*lim*(vec3(1.,.3,.03)*cor*.62+vec3(1.,.6,.12)*flare*.5);float ry=pow(.5+.5*sin(a*10.+t*.6),9.)+.6*pow(.5+.5*sin(a*16.-t*.45),12.);g+=vec3(1.,.55,.12)*ry*smoothstep(.98,.4,r)*step(.36,r)*.42;
 float m=smoothstep(.355,.335,r);if(m>0.){float z=sqrt(max(0.,1.-r*r/.1225));vec2 s=p/(.35*(1.+z))*3.;float q1=fbm(s+vec2(t*.12,0.)+fbm(s*2.-t*.15)*1.2);vec3 su=mix(vec3(.95,.22,.02),vec3(1.,.62,.08),smoothstep(.3,.6,q1));su=mix(su,vec3(1.,.95,.6),smoothstep(.58,.85,q1));B=mix(B,su*(.75+.3*z),m);A=max(A,m);g*=1.-m;g+=su*m*(.1+pow(1.-z,2.)*.75);}`},
 inst:[{g:crystal,n:14,v:`float an=i/14.*2.*PI+t*.75;float s=(mod(i,2.)<.5?1.:.68)*(1.+uPw*.3);P*=vec3(.5,1.2,.24)*s;P.y+=1.55;P=rZ(-an)*P;N=rZ(-an)*N;P=rX(-.62)*P;N=rX(-.62)*N;P+=vec3(0.,2.05,-1.35);`,f:`vec3 c=mix(vec3(1.,.5,.08),vec3(1.,.9,.45),vL.y*.6);B=c*(.5+.6*li);g+=c*fr*.8+vec3(1.,.95,.8)*sp+c*.28;`}],
 wake:{g:quad,ev:1.05,life:.95,w:1,add:1,v:`P=vec3(position.x*2.7,(position.y+.5)*(3.4+2.2*iS.y)*E,0.);vF=K;`,f:`float y=vUv.y,x=(vUv.x*2.-1.);x+=(fbm(vec2(x*2.+vS.x*9.,y*3.-t*3.2))-.5)*1.1*y;float n=fbm(vec2(x*3.+vS.x*20.,y*2.6-t*4.));float w=(1.-y)*.72*(1.+.3*sin(y*6.));float f=smoothstep(w,w*.25,abs(x))*smoothstep(1.,.55,y+n*.35)*smoothstep(0.,.1,y)*smoothstep(1.,.7,abs(vUv.x*2.-1.));A=f*.7*vF;B=vec3(.95,.2,.02);vec3 c=mix(vec3(1.,.28,.03),vec3(1.,.8,.25),smoothstep(.35,.95,f*n*1.9));g+=c*f*(.2+n*.55)*vF;`}};
/* 42 流星花火 */
S[42]={night:'#060a34',R:8,
 floor:`vec2 k=ro(t*.1)*p;float s8=PI/8.;float a8=abs(mod(atan(k.y,k.x),s8*2.)-s8);vec2 z=r*vec2(cos(a8),sin(a8));float l1=dot(z,vec2(cos(s8*3.),sin(s8*3.)))-.215;float cp=ln(l1,.0055)*step(r,.62)*step(.2,r);g+=vec3(.45,.75,1.)*cp;g+=vec3(1.,.82,.4)*(ln(r-.62,.004)+ln(r-.67,.0025));g+=vec3(1.,.8,.5)*exp(-r*6.)*.7;
 vec2 c=k*4.;vec2 id=floor(c);for(int j=0;j<2;j++){vec2 o=j==0?vec2(1.,0.):vec2(0.,1.);float hA=h2(id),hB=h2(id+o);vec2 pa=id+.5+(vec2(hA,fract(hA*37.))-.5)*.7,pb=id+o+.5+(vec2(hB,fract(hB*37.))-.5)*.7;vec2 q=c-pa,d=pb-pa;float u=clamp(dot(q,d)/dot(d,d),0.,1.);float ds=length(q-d*u);g+=vec3(.4,.6,1.)*smoothstep(.035,.0,ds)*step(.45,hA)*.5;g+=vec3(1.,.95,.8)*smoothstep(.12,0.,length(q))*(1.1+.6*sin(t*3.+hA*20.));}g+=vec3(1.)*star(k,22.,t);`,
 back:{w:15,h:8.4,y:3.8,z:-3.3,f:`float ex=1.-smoothstep(.45,1.,length(q));A=ex*.66;B=mix(vec3(.02,.03,.16),vec3(.13,.07,.36),fbm(p*1.4));vec2 c=p-vec2(0.,1.5);float R=length(c),an=atan(c.y,c.x);float id=floor(R*26.);float ph=h1(id)*6.28+t*(.1+h1(id+9.)*.12);float arc=mod(an-ph,1.7);float tr=smoothstep(.75*h1(id+3.)+.25,0.,arc)*step(.35,h1(id+5.));g+=hue(h1(id)*.35+.5)*tr*smoothstep(.5,.2,abs(fract(R*26.)-.5))*ex*.85;g+=vec3(1.)*(star(p,8.,t)+star(p+3.,15.,t))*ex*1.6;`},
 inst:[{g:quad,n:11,add:1,v:`float T=.95+aS.x*.5,ph=fract(t/T+aS.y);float id=floor(t/T+aS.y)+i*7.;vec2 l=vec2(h1(id)-.5,h1(id+3.)-.5)*vec2(11.,6.);l.y-=1.5;vec3 D=normalize(vec3(.62,1.,-.28));float dn=min(ph/.72,1.);vec3 H=vec3(l.x,.15,l.y)+D*(1.-dn)*11.;vec3 vd=normalize(cameraPosition-(modelMatrix*vec4(H,1.)).xyz);vec3 sd=normalize(cross(D,vd));float len=3.6;P=H+D*(position.y+.42)*len+sd*position.x*.95;vF=(1.-smoothstep(.72,.78,ph))*smoothstep(0.,.1,ph);vS.x=h1(id+5.);`,f:`float y=vUv.y,x=vUv.x*2.-1.;vec3 c=hue(vS.x*.55+.52);float hd=length(vec2(x*.95,(y-.08)*7.4));float w=.42*(1.-y)*smoothstep(.0,.1,y);float tl=smoothstep(max(w,.002),0.,abs(x))*pow(max(1.-y,0.),1.6);A=0.;g+=(vec3(1.,.97,.88)*smoothstep(.55,.1,hd)*1.7+c*smoothstep(1.,.2,hd)*.9+c*tl*1.3+vec3(1.)*smoothstep(max(w*.35,.001),0.,abs(x))*tl*.8)*vF;`},
  {g:quad,n:11,add:1,v:`float T=.95+aS.x*.5,ph=fract(t/T+aS.y);float id=floor(t/T+aS.y)+i*7.;vec2 l=vec2(h1(id)-.5,h1(id+3.)-.5)*vec2(11.,6.);l.y-=1.5;float k=clamp((ph-.72)/.28,0.,1.);P=vec3(position.x,0.,position.y)*3.8*(.2+.8*sqrt(k))+vec3(l.x,.12,l.y);vF=step(.72,ph)*(1.-k);vS.x=h1(id+5.);vS.y=k;`,f:`vec2 p=vUv*2.-1.;float r=length(p),a=atan(p.y,p.x);vec3 c=hue(vS.x*.55+.52);A=0.;float sp1=pow(.5+.5*cos(a*8.),14.)*smoothstep(1.,.1,r);g+=(c*smoothstep(.16,0.,abs(r-.8))*1.3+c*sp1*1.2+vec3(1.)*exp(-r*r*14.))*vF;`}],
 wake:{g:star3,ev:1.15,life:1.1,w:1,v:`float s=(.55+.35*iS.y)*E*K;P=rY(t*3.+iS.x)*rZ(t*1.5)*P*s;N=rY(t*3.+iS.x)*rZ(t*1.5)*N;P.y+=.65+sin(u*PI)*2.;vS.x=iS.y;`,f:`vec3 c=mix(vec3(1.,.8,.25),hue(vS.x*.5+.5),.22);B=c*(.7+.5*li);g+=c*(.22+fr*.9)+sp;`}};
/* 43 彩虹泡泡國 */
const BUB=`float th=nv*2.1+.45*sin(vL.y*2.6+t*1.2+vS.x*9.)+vS.x;vec3 ir=hue(th);A=.1+fr*.5;B=mix(vec3(.8,.93,1.),ir,.7);g+=ir*(fr*.85+.09)+vec3(1.)*smoothstep(.55,.9,sp)*1.4;vec3 hl=normalize(vec3(-.45,.7,.55));g+=vec3(1.)*smoothstep(.972,.985,dot(n,hl))*.95+vec3(1.)*smoothstep(.985,.993,dot(n,normalize(vec3(.5,-.35,.8))))*.6;A*=vF;g*=vF;`;
S[43]={night:'#1c2a6a',R:7.6,
 floor:`float n=fbm(p*3.+t*.15);float w=r+.03*sin(a*6.+t)+n*.05;float rp=pow(.5+.5*sin(w*30.-t*3.4),3.);g+=hue(w*1.25-t*.16)*rp*smoothstep(1.,.15,r)*.95;vec2 q=p*7.+vec2(sin(t*.6+p.y*4.),cos(t*.5+p.x*4.));float ca=1.-abs(ns(q)-ns(q*1.7+2.));g+=vec3(.8,.95,1.)*pow(ca,14.)*.35;g+=vec3(1.)*star(p,15.,t)*1.3;`,
 back:{w:13.4,h:7.6,y:3,z:-3,f:`vec2 c=vec2(p.x,q.y+.7);float R=length(c);float u=(R-1.)/.58;float in_=smoothstep(0.,.06,u)*smoothstep(1.,.94,u);float vis=smoothstep(-.0,.12,c.y);vec3 rb=hue(.0+(1.-u)*.78);rb=mix(rb,vec3(1.),.06);A=in_*vis*.86;B=rb*(.88+.14*sin(u*42.));g+=rb*in_*vis*(.3+.25*sin(c.x*5.-t*2.5+u*3.));g+=vec3(1.)*star(p,10.,t)*in_*1.6;g+=rb*exp(-pow((u-.5)*2.4,2.))*vis*.16;
 for(int j=0;j<2;j++){float sx=j==0?-1.:1.;float d=1e3;vec2 lo=vec2(0.);for(int k=0;k<5;k++){float f=float(k);vec2 o=vec2(sx*1.27+(f-2.)*.135,.1+.09*sin(f*2.3+1.)+.012*sin(t*1.5+f));float rr=.15+.05*sin(f*1.7+2.);float dd=length(c-o)-rr;if(dd<d){d=dd;lo=(c-o)/rr;}}float m=smoothstep(.012,-.012,d);vec3 cl=mix(vec3(.72,.8,1.),vec3(1.),smoothstep(-.8,.5,lo.y));B=mix(B,cl,m);A=max(A,m*.97);g*=1.-m;g+=vec3(.7,.85,1.)*m*.1+vec3(1.)*smoothstep(.05,0.,abs(d))*(1.-m)*.25;}`},
 inst:[{g:ball,n:17,dw:0,v:`float s,an=i*2.399+t*(.35+aS.x*.35);if(i<.5){s=1.95+.05*sin(t*3.);P*=1.+.02*sin(P.yzx*4.+t*4.);P=P*s+vec3(0.,1.45,0.);vF=.8;}else{s=.22+aS.y*aS.y*.62;float R=2.2+aS.z*2.4;float yy=fract(aS.w+t*(.07+aS.x*.06));P*=1.+.05*sin(P.yzx*3.+t*5.+i);P=P*s+vec3(cos(an)*R,.3+yy*5.2,sin(an)*R-.6);vF=smoothstep(0.,.1,yy)*smoothstep(1.,.88,yy);}`,f:BUB}],
 wake:{g:ball,ev:.8,life:1.4,w:1,N:18,dw:0,v:`float s=(.38+.62*iS.y)*E;s*=1.+.35*smoothstep(.86,1.,u);P*=1.+.05*sin(P.yzx*3.+t*5.);P=P*s;P.y+=s+u*2.8;P.x+=sin(t*2.+iS.x)*.2;vF=1.-smoothstep(.86,1.,u);vS.x=iS.y;`,f:BUB}};
/* 44 月夜天燈 */
const LAN=`float y=vL.y/1.1;vec3 c=mix(vec3(1.,.86,.42),vec3(1.,.36,.1),smoothstep(0.,1.,y));c=mix(c,mix(vec3(1.,.6,.75),vec3(1.,.8,.5),y),step(.72,vS.x)*.8);float rib=smoothstep(.1,0.,abs(fract(atan(vL.z,vL.x)/(2.*PI)*6.)-.5)-.0)*.22;B=c*(.92-rib);A=.97*vF;float fl=.85+.15*sin(t*9.+vS.x*40.);g+=c*(1.-y*.75)*.75*fl*vF+vec3(1.,.8,.4)*smoothstep(.12,0.,y)*.7*vF;`;
S[44]={night:'#040c2c',R:8,
 floor:`float w=0.;for(int j=0;j<4;j++){float f=float(j);vec2 o=vec2(sin(f*2.4),cos(f*3.1))*.45;w+=sin(length(p-o)*(26.+f*7.)-t*(1.6+f*.4))*.25;}B=mix(vec3(.02,.06,.2),vec3(.08,.2,.42),.5+.5*w);A=.88*(1.-smoothstep(.45,1.,r));g+=vec3(.75,.88,1.)*smoothstep(.42,.75,w)*.55*(1.-r);float co=smoothstep(.17+.05*w,.0,abs(p.x+w*.06))*smoothstep(.5,-.9,p.y);g+=vec3(1.,.95,.78)*co*(.35+.65*smoothstep(-.1,.4,w))*.95;vec2 k=p*4.4+w*.12;vec2 id=floor(k);float hh=h2(id+1.);vec2 f2=fract(k)-.5-(vec2(hh,fract(hh*31.))-.5)*.5;g+=vec3(1.,.6,.2)*exp(-dot(f2,f2)*34.)*step(.6,hh)*(.8+.3*sin(t*4.+hh*30.))*smoothstep(1.,.3,r)*1.1;`,
 back:{w:9.8,h:9.8,y:4.3,z:-3.2,f:`float e=1.-smoothstep(.5,1.,r);A=e*.58;B=vec3(.02,.05,.2);g+=vec3(.55,.7,1.)*exp(-max(r-.5,0.)*7.)*.34*step(.49,r)+vec3(.7,.8,1.)*ln(r-.74,.006)*.25;g+=vec3(1.)*star(p,9.,t)*e*step(.52,r)*1.6;
 float m=smoothstep(.505,.495,r);float z=sqrt(max(0.,1.-r*r*4.));vec2 s=p*2./(1.+z*.35);float mr=fbm(s*2.1+4.);vec3 mo=mix(vec3(1.,.97,.84),vec3(.8,.78,.74),smoothstep(.42,.62,mr));for(int j=0;j<9;j++){float f=float(j);vec2 o=vec2(h1(f+1.)-.5,h1(f+20.)-.5)*1.35;float R=.06+.12*h1(f+40.);float d=length(s-o)/R;mo=mix(mo,mo*.86,smoothstep(1.,.85,d));mo+=vec3(.1)*smoothstep(.14,0.,abs(d-1.))*(.5+.5*dot(normalize(s-o+1e-4),vec2(.6,-.8)));}B=mix(B,mo*(.74+.26*z),m);A=max(A,m);g=mix(g,mo*vec3(1.,.95,.8)*.13,m);
 float cl=0.;for(int j=0;j<2;j++){float f=float(j);float y=q.y+.42-f*.52;float n=fbm(vec2(p.x*2.2+t*(.12+f*.08)+f*9.,y*7.));cl=max(cl,smoothstep(.42,.68,n)*smoothstep(.17,.0,abs(y))*smoothstep(.95,.5,abs(q.x)));}B=mix(B,vec3(.72,.8,1.),cl*.85);A=max(A,cl*.85);g*=1.-cl*.6;`},
 inst:[{g:lantern,n:20,v:`float yy=fract(aS.x+t*(.045+aS.y*.04));float s=.34+aS.z*.34;float an=i*2.399;float R=1.9+aS.w*3.2;P*=s;P=rZ(sin(t*1.2+i)*.12)*P;N=rZ(sin(t*1.2+i)*.12)*N;P+=vec3(cos(an)*R+sin(t*.6+i)*.3,.2+yy*7.,sin(an)*R*.8-1.);vF=smoothstep(0.,.08,yy)*smoothstep(1.,.85,yy);`,f:LAN}],
 wake:{g:lantern,ev:1.05,life:1.6,w:1,N:16,v:`P*=(.62+.4*iS.y)*E;P=rZ(sin(t*2.+iS.x)*.14)*P;P.y+=.1+u*u*4.6;P.x+=sin(t+iS.x)*.2;vF=K;vS.x=iS.y;`,f:LAN}};

/* ---------- 建立與更新 ---------- */
const cN=new T.Color();const hasFx=id=>!!S[id];
const mkU=(d,L)=>({uT:{value:0},uHot:L?L.uni.uHot:{value:0},uPw:{value:0},uBt:{value:0},uAA:L?L.uni.uAddA:{value:0},uFade:{value:1},uAct:{value:0},uN:{value:new T.Color(d.night)},uA:{value:new T.Color((d.pal||[])[0]||'#fff')},uB:{value:new T.Color((d.pal||[])[1]||'#fff')},uC:{value:new T.Color((d.pal||[])[2]||'#fff')},uQ:{value:new T.Vector4(...(d.q||[8,0,0,0]))}});
/* 彩色積木模型（fx3）：多一個頂點色 aC=rgb＋發光量 */
const mv=(v,o)=>o.mdl?v.replace('void main','attribute vec4 aC;varying vec4 vC;void main').replace('vL=position;','vL=position;vC=aC;'):v,mf=(f,o)=>{if(o.wing)f=f.replace('void main',WING+'void main');return o.mdl?f.replace('void main','varying vec4 vC;void main'):f};
const mat=(vs,fs,U,o)=>new T.ShaderMaterial(Object.assign({uniforms:U,vertexShader:vs,fragmentShader:fs,depthWrite:false},PRE,o||{}));
function inst(o,U,save){const n=save?Math.ceil(o.n*.5):o.n,b=o.g(),g=new T.InstancedBufferGeometry();g.index=b.index;for(const k in b.attributes)g.setAttribute(k,b.attributes[k]);const s=new Float32Array(n*4),ii=new Float32Array(n);
 for(let i=0;i<n;i++){ii[i]=i;for(let j=0;j<4;j++){const q=Math.sin((i+1)*(12.9898+j*37.7))*43758.5453;s[i*4+j]=q-Math.floor(q)}}g.setAttribute('aS',new T.InstancedBufferAttribute(s,4));g.setAttribute('aI',new T.InstancedBufferAttribute(ii,1));g.instanceCount=n;
 const m=new T.Mesh(g,mat(mv(instV(o.v),o),mf(solF(o.f),o),U,{depthWrite:!(o.add||o.fl||o.dw===0)}));m.frustumCulled=false;m.renderOrder=o.add||o.dw===0?28:27;m.name='sefx-in';return m}
/* 一款的所有零件；L 還沒有時先給預設，掛上場景時 bind(L) */
function build(id,mode,save){const d=S[id],aura=mode==='aura',U=mkU(d,null),parts=[],g=new T.Group();g.name='sefx-hero';
 const add=(m,kind,o)=>{g.add(m);parts.push({kind:'hero',mesh:m,o:o||{},hk:kind});return m};
 const fl=new T.Mesh(quad(),mat(VQ,floorF(d.floor),U));fl.rotation.x=-PI/2;fl.position.y=.07;fl.scale.setScalar(d.R*2*(aura?.42:1));fl.renderOrder=25;fl.name='sefx-floor';fl.frustumCulled=false;add(fl,'floor');
 if(aura){const o=d.au!=null?d.inst[d.au]:d.inst[d.inst.length>1&&!d.inst[1].add&&!d.inst[1].fl?1:0];if(!save&&!o.add&&!(id===37&&o.n===13)){const m=inst(Object.assign({},o,{n:Math.min(o.n,id===38?18:9)}),U,false);m.scale.setScalar(.62);add(m,'in')}}
 else{if(d.back&&!save){const b=d.back;
   if(b.wings)for(const s of[1,-1]){const m=new T.Mesh(quad(),mat('varying vec2 vUv;void main(){vUv=uv;vec3 P=position;P.x+=.5;P.z+=.12*sin(P.x*2.6);gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);}',backF(b.b,1).replace('void main',b.f+'void main'),U));m.scale.set(b.sz*s,b.sz*1.28,b.sz);m.position.set(0,b.y,b.z);m.renderOrder=26;add(m,'wing',{s})}
   else{const m=new T.Mesh(quad(),mat(VQ,backF(b.f,b.w/b.h),U));m.scale.set(b.w,b.h,1);m.position.set(0,b.y,b.z);m.renderOrder=26;add(m,'back')}}
  for(const o of d.inst)add(inst(o,U,save),'in')}
 g.traverse(m=>{m.castShadow=false;m.userData.__r10=1});
 return{U,g,parts,wake:aura?null:wake(id,U,save)}}
function wake(id,U,save){const w=S[id].wake,N=save?6:(w.N||13),b=w.g(),g=new T.InstancedBufferGeometry();g.index=b.index;for(const k in b.attributes)g.setAttribute(k,b.attributes[k]);
 const a=new T.InstancedBufferAttribute(new Float32Array(N*4),4),s=new T.InstancedBufferAttribute(new Float32Array(N*4),4);a.setUsage(T.DynamicDrawUsage);s.setUsage(T.DynamicDrawUsage);g.setAttribute('iW',a);g.setAttribute('iS',s);g.instanceCount=0;
 const m=new T.Mesh(g,mat(mv(wakeV(w.v),w),mf(solF(w.f),w),U,{depthWrite:!(w.add||w.dw===0)}));m.frustumCulled=false;m.renderOrder=w.add||w.dw===0?28:27;m.name='sefx-wake';m.userData.__r10=1;
 return{m,N,list:[],dist:0,side:1,idle:0,o:w,write(L,sc){let n=0;for(const p of L){if(n>=N)break;if(p.age<0)continue;if(p.sd==null){p.sd=Math.random();p.ro=Math.random()*TAU}a.array.set([p.x,p.z,p.age/p.life,p.k*sc*(w.mdl?1.28:1)],n*4);s.array.set([p.ro,p.sd,p.f,p.age],n*4);n++}g.instanceCount=n;a.needsUpdate=s.needsUpdate=true;m.visible=n>0}}}
function step(h,t,face,act,pw,bt,cam,uni){const U=h.U;U.uT.value=t%997;U.uPw.value=pw||0;U.uBt.value=bt!=null&&bt<.8?Math.max(.002,bt):0;U.uAct.value=act;if(uni&&U.uHot!==uni.uHot)bind(h,uni);h.f=(h.f==null?face:h.f+(face-h.f)*.1);
 for(const q of h.parts){const m=q.mesh;if(q.hk==='back'){if(cam)m.quaternion.copy(cam.quaternion);m.position.x=-.55*h.f}
  else if(q.hk==='wing'){const fl=Math.sin(t*(act>.3?8:3.2))*(act>.3?.42:.26)+.18;if(cam)m.quaternion.copy(cam.quaternion);m.rotateY(-q.o.s*fl);m.rotateZ(q.o.s*.1);m.position.x=-.3*h.f}}}
function bind(h,uni){const f=m=>{m.material.uniforms.uHot=uni.uHot;m.material.uniforms.uAA=uni.uAddA};h.U.uHot=uni.uHot;h.U.uAA=uni.uAddA;h.parts.forEach(q=>f(q.mesh));if(h.wake)f(h.wake.m)}
function free(h){h.parts.forEach(q=>{q.mesh.material.dispose();if(q.mesh.geometry.isInstancedBufferGeometry)q.mesh.geometry.dispose()});if(h.wake){h.wake.m.geometry.dispose();h.wake.m.material.dispose()}}
/* 孵出來的瞬間：同一款的立體奇景繞一圈炸開，再補一圈大的 */
function burstWake(id,L,scene,P0,k,save){if(!S[id])return null;const U=mkU(S[id],L),w=wake(id,U,save),n=save?5:Math.min(w.N,12);for(let i=0;i<n;i++){const a=i/n*TAU+.3,R=(i%2?3.6:2.1)*k;w.list.push({x:P0.x+Math.cos(a)*R,z:P0.z+Math.sin(a)*R*.85,age:-.06*(i%2)-.02*i,life:1.7,k:1.05,f:i%2?1:-1})}
 const fl=new T.Mesh(quad(),mat(VQ,floorF(S[id].floor),U));fl.rotation.x=-PI/2;fl.position.set(P0.x,.09,P0.z);fl.renderOrder=25;fl.frustumCulled=false;fl.userData.__r10=1;scene.add(w.m,fl);let t=0;
 return{step(dt){t+=dt;U.uT.value+=dt;U.uBt.value=t<.8?Math.max(.002,t):0;const e=Math.min(1,t*3);fl.scale.setScalar(S[id].R*2*k*(.2+.8*(1-Math.pow(1-e,3))));U.uFade.value=Math.min(1,Math.max(0,(2.5-t)/.6));for(const p of w.list)p.age+=dt;w.list=w.list.filter(p=>p.age<p.life);w.write(w.list,k)},
  free(){scene.remove(w.m,fl);w.m.geometry.dispose();w.m.material.dispose();fl.material.dispose()}}}
SE.fx2={LIB,geo,merge,M4,flat,petal,lotus,burst:burstWake,has:hasFx,build,step,free,wake,mkU,_S:S};
})();
