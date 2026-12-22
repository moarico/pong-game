'use strict';
// ----- quality presets -----
const Q_PRESETS=[
  {name:'Low',    shadow:0,    shadowR:0,   reflect:0,   clouds:6,  rays:0,  vol:0,  scaleMax:.75, plants:40,  rd:0},
  {name:'Medium', shadow:1024, shadowR:56,  reflect:0,   clouds:8,  rays:24, vol:10, scaleMax:.85, plants:56,  rd:1},
  {name:'High',   shadow:2048, shadowR:80,  reflect:.45, clouds:12, rays:40, vol:16, scaleMax:1,   plants:80,  rd:2},
  {name:'Ultra',  shadow:4096, shadowR:110, reflect:.65, clouds:18, rays:64, vol:26, scaleMax:1,   plants:112, rd:2}];
let QI=MOBILE?0:2; try{ const s=parseInt(localStorage.getItem('mcjs-quality'),10); if(s>=0&&s<4) QI=s; }catch(e){}
let QP=Q_PRESETS[QI], renderScale=QP.scaleMax, scaleLocked=false;

// ----- post-processing passes -----
const CLOUD_FS=`uniform sampler2D tScene; uniform sampler2D tDepth; uniform mat4 uInvVP0; uniform mat4 uInvVP1;
uniform vec3 uCam0; uniform vec3 uCam1; uniform float uSplit; varying vec2 vUv;
`+GLSL_ATMOS+GLSL_CLOUDS+`
void main(){
  float dep=texture(tDepth,vUv).r;
  vec2 luv=vUv; mat4 iv=uInvVP0; vec3 cp=uCam0;
  if(uSplit>0.5){ if(vUv.y>=0.5) luv.y=(vUv.y-0.5)*2.0; else { luv.y=vUv.y*2.0; iv=uInvVP1; cp=uCam1; } }
  vec4 wp=iv*vec4(luv*2.0-1.0,dep*2.0-1.0,1.0); wp.xyz/=wp.w;
  vec3 rd=normalize(wp.xyz-cp);
  float tl=dep>=0.99998?1e7:length(wp.xyz-cp);
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  gl_FragColor=marchClouds(cp,rd,tl,jit,CLOUD_STEPS);
}`;
const CLOUDMIX_FS=`uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tCl; uniform vec2 uTexel; varying vec2 vUv;
void main(){ float d0=texture(tDepth,vUv).r; bool sky=d0>=0.99998; vec4 a=vec4(0.0); float w=0.0;
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 u=vUv+vec2(float(x),float(y))*uTexel; float k=(texture(tDepth,u).r>=0.99998)==sky?exp(-float(x*x+y*y)*0.16):0.0; a+=texture(tCl,u)*k; w+=k; }
  a/=max(w,1e-4); gl_FragColor=vec4(texture(tScene,vUv).rgb*a.a+a.rgb,1.0); }`;
const BLOOM_DOWN_FS=`uniform sampler2D tIn; uniform sampler2D tExp; uniform vec2 uTexel; uniform float uThresh; varying vec2 vUv;
vec3 s(vec2 o){ return texture(tIn,vUv+o*uTexel).rgb; }
void main(){
  vec3 col=s(vec2(0.0))*0.125+(s(vec2(-2,2))+s(vec2(2,2))+s(vec2(-2,-2))+s(vec2(2,-2)))*0.03125
    +(s(vec2(0,2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2)))*0.0625+(s(vec2(-1,1))+s(vec2(1,1))+s(vec2(-1,-1))+s(vec2(1,-1)))*0.125;
  if(uThresh>0.0){ col*=texture(tExp,vec2(0.5)).r*8.0; float br=max(col.r,max(col.g,col.b)), knee=uThresh*0.5;
    float soft=clamp(br-uThresh+knee,0.0,2.0*knee); soft=soft*soft/(4.0*knee+1e-4);
    col*=max(soft,br-uThresh)/max(br,1e-4); }
  gl_FragColor=vec4(min(col,vec3(30000.0)),1.0);
}`;
const BLOOM_UP_FS=`uniform sampler2D tIn; uniform vec2 uTexel; varying vec2 vUv;
void main(){ vec2 t=uTexel;
  vec3 c=texture(tIn,vUv+vec2(-t.x,t.y)).rgb+2.0*texture(tIn,vUv+vec2(0.0,t.y)).rgb+texture(tIn,vUv+t).rgb
    +2.0*texture(tIn,vUv+vec2(-t.x,0.0)).rgb+4.0*texture(tIn,vUv).rgb+2.0*texture(tIn,vUv+vec2(t.x,0.0)).rgb
    +texture(tIn,vUv-t).rgb+2.0*texture(tIn,vUv+vec2(0.0,-t.y)).rgb+texture(tIn,vUv+vec2(t.x,-t.y)).rgb;
  gl_FragColor=vec4(c/16.0,1.0); }`;
const RAYMASK_FS=`uniform sampler2D tCol; uniform sampler2D tDepth; uniform sampler2D tExp; uniform float uThresh; varying vec2 vUv;
void main(){ float d=texture(tDepth,vUv).r; vec3 c=texture(tCol,vUv).rgb*texture(tExp,vec2(0.5)).r*8.0; float l=dot(c,vec3(0.2126,0.7152,0.0722));
  gl_FragColor=vec4(d>=0.99998?c*smoothstep(uThresh,uThresh*4.0,l):vec3(0.0),1.0); }`;
const RAYBLUR_FS=`uniform sampler2D tIn; uniform vec2 uSun0; uniform vec2 uSun1; uniform float uSplit; varying vec2 vUv;
void main(){
  vec2 sp=(uSplit>0.5&&vUv.y<0.5)?uSun1:uSun0;
  vec2 dl=(vUv-sp)*(0.92/float(RAY_SAMPLES)), uv=vUv; float decay=1.0; vec3 acc=vec3(0.0);
  for(int i=0;i<RAY_SAMPLES;i++){ uv-=dl; acc+=texture(tIn,uv).rgb*decay; decay*=0.968; }
  gl_FragColor=vec4(acc/float(RAY_SAMPLES),1.0);
}`;
const VOL_FS=`#include <packing>
uniform sampler2D tDepth; uniform sampler2D tShadow; uniform mat4 uShadowM; uniform mat4 uInvVP; uniform vec3 uCamP;
uniform float uShadowR; uniform vec3 uSunDir; uniform float uFogBase; varying vec2 vUv;
void main(){
  float dep=texture(tDepth,vUv).r;
  vec4 wp=uInvVP*vec4(vUv*2.0-1.0,dep*2.0-1.0,1.0); wp.xyz/=wp.w;
  vec3 rd=wp.xyz-uCamP; float L=length(rd); rd/=max(L,1e-4);
  float tMax=min(dep>=0.99998?1e4:L,uShadowR*1.2);
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  float acc=0.0, tPrev=0.0;
  for(int i=0;i<VOL_STEPS;i++){                      // steps bunch up near the eye, where beams are sharpest
    float f=(float(i)+jit)/float(VOL_STEPS), t=tMax*f*f;
    vec3 p=uCamP+rd*t;
    vec4 sc=uShadowM*vec4(p,1.0);
    float lit=1.0;
    if(all(greaterThan(sc.xyz,vec3(0.001)))&&all(lessThan(sc.xyz,vec3(0.999)))) lit=step(sc.z-0.002,unpackRGBAToDepth(texture(tShadow,sc.xy)));
    acc+=lit*exp(-max(p.y-uFogBase,0.0)*0.018)*(t-tPrev); tPrev=t;
  }
  float mu=dot(rd,uSunDir), g=0.72, g2=g*g;
  gl_FragColor=vec4(acc*(0.06+(1.0-g2)/(12.566*pow(1.0+g2-2.0*g*mu,1.5))),0.0,0.0,1.0);
}`;
const COMPOSITE_FS=`uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tRays; uniform sampler2D tDepth;
uniform sampler2D tExp; uniform float uBloom; uniform float uRays; uniform vec3 uRayCol; uniform float uUnder; uniform vec2 uNF;
uniform vec3 uWaterTint; uniform float uTime; uniform float uFlash; uniform float uNightG; varying vec2 vUv;
uniform sampler2D tVol; uniform vec3 uVolCol; uniform vec2 uVolTexel; uniform vec2 uSunUV; uniform float uFlare; uniform float uAspect;
vec3 RRTAndODTFit(vec3 v){ vec3 a=v*(v+0.0245786)-0.000090537; vec3 b=v*(0.983729*v+0.4329510)+0.238081; return a/b; }
vec3 aces(vec3 c){
  const mat3 iM=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777);
  const mat3 oM=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602);
  return clamp(oM*RRTAndODTFit(iM*c),0.0,1.0);
}
void main(){
  float ex=texture(tExp,vec2(0.5)).r*8.0;
  vec3 c=texture(tScene,vUv).rgb;
  if(uUnder>0.5){
    float d=texture(tDepth,vUv).r, vz=(uNF.x*uNF.y)/((uNF.y-uNF.x)*d-uNF.y), dist=-vz;
    c=mix(c*vec3(0.55,0.9,1.0),uWaterTint,1.0-exp(-dist*0.085));
  }
  if(uVolCol.g>0.0){                                  // light shafts in the haze
    vec2 vt=uVolTexel;
    float vs=texture(tVol,vUv).r*0.4+(texture(tVol,vUv+vec2(vt.x,0.0)).r+texture(tVol,vUv-vec2(vt.x,0.0)).r
      +texture(tVol,vUv+vec2(0.0,vt.y)).r+texture(tVol,vUv-vec2(0.0,vt.y)).r)*0.15;
    c+=uVolCol*vs;
  }
  c=c*ex+texture(tBloom,vUv).rgb*uBloom+texture(tRays,vUv).rgb*uRays*uRayCol;
  if(uFlare>0.001){                                  // lens flare when you look toward an unblocked sun
    vec2 asp=vec2(uAspect,1.0), sp=uSunUV, ax=vec2(0.5)-sp;
    float vis=0.0;
    for(int i=0;i<6;i++){ vec2 o=vec2(float(i%3)-1.0,float(i/3)-0.5)*0.008; vis+=step(0.99998,texture(tDepth,clamp(sp+o,0.001,0.999)).r); }
    vis*=step(0.0,sp.x)*step(sp.x,1.0)*step(0.0,sp.y)*step(sp.y,1.0)/6.0;
    vec3 fl=vec3(1.0,0.75,0.45)*smoothstep(0.07,0.05,length((vUv-(sp+ax*0.55))*asp))*0.07
      +vec3(0.45,0.85,1.0)*smoothstep(0.035,0.02,length((vUv-(sp+ax*0.9))*asp))*0.12
      +vec3(0.75,0.5,1.0)*smoothstep(0.11,0.085,length((vUv-(sp+ax*1.35))*asp))*0.045
      +vec3(0.5,1.0,0.65)*smoothstep(0.025,0.012,length((vUv-(sp+ax*1.7))*asp))*0.15;
    float rr=length((vUv-(sp+ax*2.1))*asp);
    fl+=vec3(1.0,0.6,0.35)*smoothstep(0.21,0.18,rr)*smoothstep(0.15,0.19,rr)*0.05;
    fl+=vec3(0.75,0.86,1.0)*exp(-abs(vUv.y-sp.y)*220.0)*exp(-abs(vUv.x-sp.x)*3.6)*0.34;
    vec2 dv=(vUv-sp)*asp; float dl=length(dv), an=atan(dv.y,dv.x);
    float spk=pow(abs(cos(an*3.0+0.3)),120.0)+0.6*pow(abs(cos(an*3.0+0.82)),220.0);
    fl+=vec3(1.0,0.93,0.82)*spk*exp(-dl*6.0)*0.45+vec3(1.0,0.88,0.72)*exp(-dl*16.0)*0.3;
    float ring=exp(-pow((dl-0.3)*30.0,2.0));
    fl+=vec3(0.55+0.45*sin(dl*90.0),0.55+0.45*sin(dl*90.0+2.1),0.55+0.45*sin(dl*90.0+4.2))*ring*0.03;
    float sunL=dot(texture(tScene,clamp(sp,0.001,0.999)).rgb,vec3(0.2126,0.7152,0.0722))*ex;
    vis*=smoothstep(1.2,5.0,sunL);
    c+=fl*uFlare*vis;
    c+=vec3(1.0,0.9,0.75)*uFlare*vis*exp(-length((sp-vec2(0.5))*asp)*3.0)*0.05;
  }
  c+=vec3(1.0,0.92,0.8)*uFlash;
  if(uNightG>0.0&&texture(tDepth,vUv).r<0.99998){    // moonlit eyes: dim colours drain to a silvery blue, lamps keep theirs
    float lum=dot(c,vec3(0.2126,0.7152,0.0722)), sco=dot(c,vec3(0.06,0.5,0.44));
    c=mix(c,vec3(0.56,0.72,1.0)*sco*1.1,uNightG*0.72*(1.0-smoothstep(0.12,0.9,lum)));
  }
  c=aces(c*1.6);
  float l=dot(c,vec3(0.2126,0.7152,0.0722));
  c=mix(vec3(l),c,1.2);
  c=mix(c,c*c*(3.0-2.0*c),0.26);
  c*=mix(vec3(0.97,1.0,1.04),vec3(1.04,1.0,0.95),smoothstep(0.2,0.8,l));
  vec2 q=(vUv-0.5)*vec2(1.0,0.9); c*=1.0-0.30*pow(clamp(length(q)*1.35,0.0,1.0),2.5);
  c=pow(max(c,0.0),vec3(1.0/2.2));
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*37.0,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;
  gl_FragColor=vec4(c,1.0);
}`;
// eye adaptation measured on the GPU: log-average luminance through a mip chain, eased over time
const LUM_FS=`uniform sampler2D tIn; varying vec2 vUv;
void main(){ vec3 c=texture(tIn,vUv).rgb; float l=log(max(dot(c,vec3(0.2126,0.7152,0.0722)),1e-4));
  float w=1.0-0.6*length(vUv-0.5);
  gl_FragColor=vec4(clamp((l+12.0)/16.0,0.0,1.0)*w,w,0.0,1.0); }`;
const ADAPT_FS=`uniform sampler2D tLum; uniform sampler2D tPrev; uniform float uDt; uniform float uKey; uniform vec2 uRange; varying vec2 vUv;
void main(){
  vec4 m=textureLod(tLum,vec2(0.5),8.0);
  float L=exp(m.r/max(m.g,1e-4)*16.0-12.0);
  float target=clamp(uKey/L,uRange.x,uRange.y);
  float prev=texture(tPrev,vec2(0.5)).r*8.0;
  if(prev<=0.001) prev=target;
  float rate=target<prev?2.6:1.1;
  gl_FragColor=vec4(exp(mix(log(prev),log(target),1.0-exp(-uDt*rate)))/8.0,0.0,0.0,1.0);
}`;
const FXAA_FS=`uniform sampler2D tIn; uniform vec2 uInv; varying vec2 vUv;
void main(){
  vec3 nw=texture(tIn,vUv+vec2(-1.0,-1.0)*uInv).rgb, ne=texture(tIn,vUv+vec2(1.0,-1.0)*uInv).rgb;
  vec3 sw=texture(tIn,vUv+vec2(-1.0,1.0)*uInv).rgb, se=texture(tIn,vUv+vec2(1.0,1.0)*uInv).rgb, m=texture(tIn,vUv).rgb;
  vec3 lw=vec3(0.299,0.587,0.114);
  float lNW=dot(nw,lw), lNE=dot(ne,lw), lSW=dot(sw,lw), lSE=dot(se,lw), lM=dot(m,lw);
  float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE))), lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
  vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),((lNW+lSW)-(lNE+lSE)));
  float red=max((lNW+lNE+lSW+lSE)*0.03125,1.0/128.0), rcp=1.0/(min(abs(dir.x),abs(dir.y))+red);
  dir=clamp(dir*rcp,vec2(-8.0),vec2(8.0))*uInv;
  vec3 a=0.5*(texture(tIn,vUv+dir*(1.0/3.0-0.5)).rgb+texture(tIn,vUv+dir*(2.0/3.0-0.5)).rgb);
  vec3 b=a*0.5+0.25*(texture(tIn,vUv-dir*0.5).rgb+texture(tIn,vUv+dir*0.5).rgb);
  float lB=dot(b,lw);
  gl_FragColor=vec4((lB<lMin||lB>lMax)?a:b,1.0);
}`;
const cloudMat=postMat(CLOUD_FS,Object.assign({tScene:{value:null},tDepth:{value:null},uInvVP0:{value:new THREE.Matrix4()},uInvVP1:{value:new THREE.Matrix4()},
  uCam0:{value:new THREE.Vector3()},uCam1:{value:new THREE.Vector3()},uSplit:{value:0}},U),{CLOUD_STEPS:QP.clouds});
const cloudMixMat=postMat(CLOUDMIX_FS,{tScene:{value:null},tDepth:{value:null},tCl:{value:null},uTexel:{value:new THREE.Vector2()}});
const bloomDownMat=postMat(BLOOM_DOWN_FS,{tIn:{value:null},tExp:{value:null},uTexel:{value:new THREE.Vector2()},uThresh:{value:0}});
const bloomUpMat=postMat(BLOOM_UP_FS,{tIn:{value:null},uTexel:{value:new THREE.Vector2()}},null,true);
const rayMaskMat=postMat(RAYMASK_FS,{tCol:{value:null},tDepth:{value:null},tExp:{value:null},uThresh:{value:1}});
const rayBlurMat=postMat(RAYBLUR_FS,{tIn:{value:null},uSun0:{value:new THREE.Vector2()},uSun1:{value:new THREE.Vector2()},uSplit:{value:0}},{RAY_SAMPLES:Math.max(8,QP.rays)});
const compMat=postMat(COMPOSITE_FS,{tScene:{value:null},tBloom:{value:null},tRays:{value:null},tDepth:{value:null},
  tExp:{value:null},uBloom:{value:.5},uRays:{value:0},uRayCol:{value:new THREE.Color()},uUnder:{value:0},uNF:{value:new THREE.Vector2(.1,900)},
  uWaterTint:{value:new THREE.Color(.02,.08,.1)},uTime:U.uTime,uFlash:{value:0},uNightG:{value:0},
  tVol:{value:null},uVolCol:{value:new THREE.Color(0,0,0)},uVolTexel:{value:new THREE.Vector2()},uSunUV:{value:new THREE.Vector2()},uFlare:{value:0},uAspect:{value:1}});
const volMat=postMat(VOL_FS,{tDepth:{value:null},tShadow:{value:null},uShadowM:{value:sun.shadow.matrix},uInvVP:{value:new THREE.Matrix4()},
  uCamP:{value:new THREE.Vector3()},uShadowR:{value:80},uSunDir:U.uSunDir,uFogBase:U.uFogBase},{VOL_STEPS:Math.max(4,QP.vol)});
const lumMat=postMat(LUM_FS,{tIn:{value:null}});
const adaptMat=postMat(ADAPT_FS,{tLum:{value:null},tPrev:{value:null},uDt:{value:.016},uKey:{value:.135},uRange:{value:new THREE.Vector2(.05,4)}});
const lumRT=new THREE.WebGLRenderTarget(64,64,{type:THREE.UnsignedByteType,format:THREE.RGBAFormat,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:true,depthBuffer:false});
// half-float: in 8 bits the exposure could only move in ~15% steps, so at 60 fps it froze wherever it happened to be
const adaptRT=[0,1].map(function(){ return new THREE.WebGLRenderTarget(1,1,{type:HDR_TYPE,format:THREE.RGBAFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false}); });
let adaptI=0, adaptDt=.016;
const fxaaMat=postMat(FXAA_FS,{tIn:{value:null},uInv:{value:new THREE.Vector2()}});
const copyMat=postMat(`uniform sampler2D tIn; varying vec2 vUv; void main(){ gl_FragColor=texture(tIn,vUv); }`,{tIn:{value:null}});
const linMat=postMat(`uniform sampler2D tDepth; uniform vec2 uNF; varying vec2 vUv;
void main(){ float d=texture(tDepth,vUv).r; gl_FragColor=vec4((uNF.x*uNF.y)/(uNF.y-(uNF.y-uNF.x)*d),0.0,0.0,1.0); }`,{tDepth:{value:null},uNF:{value:new THREE.Vector2()}});

let rtClRaw=null, rtScene=null, rtCloud=null, rtLDR=null, rtRefl=null, rtRayA=null, rtRayB=null, rtVol=null, rtOpaque=null, rtDepthLin=null, bloomRTs=[], rtKey='';
function makeRT(w,h,o){ return new THREE.WebGLRenderTarget(Math.max(2,w|0),Math.max(2,h|0),Object.assign({minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
  format:THREE.RGBAFormat,type:HDR_TYPE,depthBuffer:false,stencilBuffer:false},o||{})); }
const _dbs=new THREE.Vector2();
function ensureTargets(){
  renderer.getDrawingBufferSize(_dbs);
  const dw=_dbs.x, dh=_dbs.y, sw=Math.max(64,Math.round(dw*renderScale)), sh=Math.max(64,Math.round(dh*renderScale));
  const key=dw+'x'+dh+':'+sw+'x'+sh+':'+QP.reflect;
  if(key===rtKey) return;
  rtKey=key;
  for(const t of [rtClRaw,rtScene,rtCloud,rtLDR,rtRefl,rtRayA,rtRayB,rtVol,rtOpaque,rtDepthLin].concat(bloomRTs)) if(t) t.dispose();
  rtScene=makeRT(sw,sh,{depthBuffer:true});
  rtScene.depthTexture=new THREE.DepthTexture(sw,sh); rtScene.depthTexture.type=THREE.UnsignedIntType;
  rtCloud=makeRT(sw,sh); rtClRaw=makeRT(sw,sh);
  rtLDR=makeRT(dw,dh,{type:THREE.UnsignedByteType});
  rtRefl=QP.reflect>0?makeRT(sw*QP.reflect,sh*QP.reflect,{depthBuffer:true}):null;
  rtRayA=makeRT(sw/4,sh/4); rtRayB=makeRT(sw/4,sh/4); rtVol=makeRT(sw/2,sh/2);
  rtOpaque=makeRT(sw,sh); rtDepthLin=makeRT(sw,sh,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
  U.tOpaque.value=rtOpaque.texture; U.tDepthLin.value=rtDepthLin.texture; U.uRes.value.set(rtScene.width,rtScene.height);
  bloomRTs=[]; let bw=sw>>1, bh=sh>>1;
  for(let i=0;i<6&&bw>=4&&bh>=4;i++){ bloomRTs.push(makeRT(bw,bh)); bw>>=1; bh>>=1; }
}
