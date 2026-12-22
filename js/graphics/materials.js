'use strict';
/* ============================== MESHING ============================== */
const scene=new THREE.Scene();

// uniforms shared by every custom shader: updating one value updates the whole world
const U={
  uTime:{value:0}, uSunDir:{value:new THREE.Vector3(0,1,0)}, uSunCol:{value:new THREE.Color(1,1,1)},
  uMoonDir:{value:new THREE.Vector3(0,-1,0)}, uLutSun:{value:new THREE.Vector3(0,1,0)}, uNight:{value:0}, uAmbient:{value:new THREE.Color(.5,.6,.8)},
  uSkyLUT:{value:null}, uNoise:{value:NOISETEX.noise}, uWaterN:{value:NOISETEX.water},
  uAlb:{value:TILEARR.alb}, uPlantA:{value:PLANTARR}, uNrm:{value:TILEARR.nrm}, uMatA:{value:TILEARR.mat},
  uFog:{value:new THREE.Vector4(.0026,.016,240,1)}, uFogBase:{value:SEA},
  uCloud:{value:new THREE.Vector4(DEPTH+128,DEPTH+260,.5,.03)}, uWind:{value:new THREE.Vector2()},
  uBlockCol:{value:new THREE.Color(1.0,.5,.18)}, uSkyClouds:{value:0},
  uRefl:{value:null}, uReflMat:{value:new THREE.Matrix4()}, uReflOn:{value:0}, uWaterY:{value:SEA+.875},
  uRip:{value:Array.from({length:16},function(){ return new THREE.Vector4(0,0,-100,0); })}, uRain:{value:0}, uWave:{value:1},
  uStarRot:{value:new THREE.Matrix3()}, uAurora:{value:0}, uMetA:{value:new THREE.Vector4(0,1,0,-100)}, uMetB:{value:new THREE.Vector4(1,0,0,1)},
  uOvercast:{value:0}, uMist:{value:0}, uSnowK:{value:0}, uRainH:{value:null}, uRainO:{value:new THREE.Vector2()},
  tOpaque:{value:null}, tDepthLin:{value:null}, uRefrOn:{value:0}, uRes:{value:new THREE.Vector2(1,1)}
};
function bindU(sh){ for(const k in U) sh.uniforms[k]=U[k]; }

const GLSL_ATMOS=`
uniform sampler2D uSkyLUT; uniform vec3 uLutSun; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec4 uFog; uniform float uFogBase;
uniform sampler2D uNoise; uniform vec4 uCloud; uniform vec2 uWind; uniform float uTime; uniform vec3 uAmbient; uniform float uMist;
vec3 skyLut(vec3 d){
  float el=asin(clamp(d.y,-1.0,1.0));
  float v=0.5+0.5*sign(el)*sqrt(abs(el)/1.5707963);
  vec2 sh=uLutSun.xz; float sl=length(sh); sh=sl>1e-4?sh/sl:vec2(1.0,0.0);
  vec2 dh=d.xz; float l=length(dh); dh=l>1e-4?dh/l:sh;
  float u=acos(clamp(dot(dh,sh),-1.0,1.0))*0.3183099;
  return texture(uSkyLUT,vec2(u,v)).rgb;
}
float cloudCover(vec2 xz){
  vec2 uv=xz*0.00058+uWind;
  float b=texture(uNoise,uv).r, m=texture(uNoise,uv*1.7-0.17).b;
  return clamp((b*0.72+m*0.28-(1.0-uCloud.z))*4.0,0.0,1.0);
}
float cloudShade(vec3 wp){
  if(uSunDir.y<0.04) return 1.0;
  float mid=(uCloud.x+uCloud.y)*0.5;
  return 1.0-cloudCover(wp.xz+uSunDir.xz*((mid-wp.y)/uSunDir.y))*0.7;
}
float fogAmt(vec3 wp){
  vec3 dv=wp-cameraPosition; float dist=length(dv);
  float h0=max(cameraPosition.y-uFogBase,0.0), h1=max(wp.y-uFogBase,0.0), k=uFog.y, dh=h1-h0;
  float od=uFog.x*dist*(abs(dh)>0.05?(exp(-k*h0)-exp(-k*h1))/(k*dh):exp(-k*h0));
  const float km=0.11;                               // a second, thin layer of mist hugging the water and the valleys
  od+=uMist*dist*(abs(dh)>0.05?(exp(-km*h0)-exp(-km*h1))/(km*dh):exp(-km*h0));
  return 1.0-exp(-od);
}
vec3 atmosphere(vec3 col, vec3 wp){
  vec3 dir=normalize(wp-cameraPosition);
  vec3 fc=skyLut(normalize(vec3(dir.x,max(dir.y,0.0)*0.5+0.03,dir.z)))*uFog.w;
  return mix(col,fc,fogAmt(wp));
}
`;
const GLSL_WIND=`
vec3 windOffset(vec3 p, float t){
  float g=texture(uNoise,p.xz*0.004+vec2(t*0.012,t*0.007)).b;
  float w=sin(t*1.8+p.x*0.5+p.z*0.35)*0.55+sin(t*3.1+p.x*1.3-p.z*0.8)*0.25;
  w*=(0.45+g*1.2)*(1.0+uRain*1.3);
  return vec3(w*0.10,0.0,w*0.065);
}
`;
const GLSL_PERTURB=`
vec3 pnArb(vec3 eye_pos, vec3 surf_norm, vec3 mapN, float faceDir, vec2 uv){
  vec3 q0=vec3(dFdx(eye_pos.x),dFdx(eye_pos.y),dFdx(eye_pos.z));
  vec3 q1=vec3(dFdy(eye_pos.x),dFdy(eye_pos.y),dFdy(eye_pos.z));
  vec2 st0=dFdx(uv), st1=dFdy(uv);
  vec3 N=surf_norm, q1perp=cross(q1,N), q0perp=cross(N,q0);
  vec3 T=q1perp*st0.x+q0perp*st1.x, Bt=q1perp*st0.y+q0perp*st1.y;
  float det=max(dot(T,T),dot(Bt,Bt));
  float sc=(det==0.0)?0.0:faceDir*inversesqrt(det);
  return normalize(T*(mapN.x*sc)+Bt*(mapN.y*sc)+N*mapN.z);
}
vec3 biomeTint(vec3 wp){
  float a=texture(uNoise,wp.xz*0.0016).b, b=texture(uNoise,wp.xz*0.006+0.5).g;
  vec3 t=mix(vec3(0.92,1.06,0.80),vec3(1.10,1.03,0.70),smoothstep(0.35,0.75,a));
  t=mix(t,vec3(0.78,0.95,0.86),smoothstep(0.55,0.85,b)*0.5);
  return mix(t,vec3(0.70,0.86,0.78),clamp((wp.y-${DEPTH+45}.0)/60.0,0.0,1.0)*0.6);
}
`;
const GLSL_CLOUDS=`
float cloudDens(vec3 p){
  float hf=(p.y-uCloud.x)/(uCloud.y-uCloud.x);
  if(hf<0.0||hf>1.0) return 0.0;
  vec2 uv=p.xz*0.00058+uWind;
  float cov=texture(uNoise,uv).r*0.7+texture(uNoise,uv*1.7-0.17).b*0.3-(1.0-uCloud.z);
  if(cov<=0.0) return 0.0;
  float top=clamp(cov*3.2,0.18,1.0);
  float shape=smoothstep(0.0,0.06,hf)*smoothstep(top,top*0.5,hf);
  float det=texture(uNoise,uv*4.1+vec2(p.y*0.0021,-p.y*0.0017)).g*0.65+texture(uNoise,uv*9.3+vec2(-p.y*0.003,p.y*0.0022)).b*0.35;
  float d=cov*2.6*shape-det*(0.25+hf*0.45)*0.6;
  return max(d,0.0)*uCloud.w;
}
float hgPhase(float mu,float g){ float g2=g*g; return (1.0-g2)/(12.566*pow(1.0+g2-2.0*g*mu,1.5)); }
vec4 marchClouds(vec3 ro, vec3 rd, float tLimit, float jit, int steps){
  if(abs(rd.y)<1e-4) return vec4(0.0,0.0,0.0,1.0);
  float tA=(uCloud.x-ro.y)/rd.y, tB=(uCloud.y-ro.y)/rd.y;
  float tn=max(min(tA,tB),0.0), tf=min(min(max(tA,tB),tn+2600.0),tLimit);
  if(tf<=tn||tn>14000.0) return vec4(0.0,0.0,0.0,1.0);
#ifdef CLOUD_CHEAP
  int n=int(clamp((tf-tn)/60.0,float(steps),float(steps)*1.5));
#else
  int n=int(clamp((tf-tn)/45.0,float(steps),float(steps)*3.0));
#endif
  float dt=(tf-tn)/float(n), mu=dot(rd,uSunDir);
  float ph=0.75+mix(hgPhase(mu,0.62),hgPhase(mu,-0.2),0.35)*9.0;
  vec3 ambTop=skyLut(vec3(0.0,1.0,0.0))*1.6+uSunCol*0.12, ambBot=skyLut(normalize(vec3(rd.x,0.05,rd.z)))*0.6+uAmbient*0.25;
  vec3 sunC=uSunCol*3.2;
  float T=1.0; vec3 acc=vec3(0.0);
  for(int i=0;i<64;i++){ if(i>=n) break;
    vec3 p=ro+rd*(tn+(float(i)+jit)*dt);
    float d=cloudDens(p);
    if(d>0.0004){
#ifdef CLOUD_CHEAP
      float od=cloudDens(p+uSunDir*60.0)*150.0;
#else
      float od=cloudDens(p+uSunDir*25.0)*25.0+cloudDens(p+uSunDir*70.0)*45.0+cloudDens(p+uSunDir*160.0)*90.0;
#endif
      float beer=max(exp(-od*1.1),exp(-od*0.25)*0.55);
      float powder=1.0-exp(-d*dt*2.0);
      float hf=(p.y-uCloud.x)/(uCloud.y-uCloud.x);
      vec3 S=sunC*beer*ph*mix(0.6,1.0,powder)+mix(ambBot,ambTop,hf);
      float a=1.0-exp(-d*dt);
      acc+=T*a*S; T*=1.0-a;
      if(T<0.03) break;
    }
  }
  float fade=exp(-tn*0.00026);
  acc=mix(skyLut(rd)*(1.0-T),acc,fade); T=mix(1.0-(1.0-T)*0.85,T,fade);
  return vec4(acc,T);
}
`;

// ---------- terrain: MeshStandardMaterial patched to read texture arrays, baked light and wind ----------
const T_VERT_HEAD=`attribute float aTile; attribute vec4 aLight;
varying float vTile; varying vec4 vLight; varying vec3 vWPos; varying vec2 vTUv;
uniform float uTime; uniform sampler2D uNoise; uniform float uRain;
`+GLSL_WIND;
const T_BEGIN=`vec3 transformed=vec3(position);
vTile=aTile; vLight=aLight; vTUv=uv;
vec3 tW0=(modelMatrix*vec4(transformed,1.0)).xyz;
if(aLight.w>0.0) transformed+=windOffset(tW0,uTime)*aLight.w*16.0;
vWPos=(modelMatrix*vec4(transformed,1.0)).xyz;
`;
const T_FRAG_HEAD=`precision highp sampler2DArray;
uniform sampler2DArray uAlb; uniform sampler2DArray uPlantA; uniform sampler2DArray uNrm; uniform sampler2DArray uMatA; uniform vec3 uBlockCol;
uniform float uWaterY; uniform sampler2D uWaterN; uniform float uRain;
varying float vTile; varying vec4 vLight; varying vec3 vWPos; varying vec2 vTUv;
`+GLSL_ATMOS+GLSL_PERTURB;
const T_MAP=`vec3 tUVW=vec3(vTUv,vTile);
#ifdef T_PLANT
vec4 tAlb=texture(uPlantA,vec3(vTUv,vTile<29.0?vTile-25.0:vTile-36.0));
#else
vec4 tAlb=texture(uAlb,tUVW);
#endif
vec4 tMat=texture(uMatA,tUVW);
#ifdef T_CUTOUT
  #ifdef T_PLANT
  vec2 tDx=dFdx(vTUv*128.0), tDy=dFdy(vTUv*128.0);
  #else
  vec2 tDx=dFdx(vTUv*16.0), tDy=dFdy(vTUv*16.0);
  #endif
  float tLod=max(0.0,0.5*log2(max(dot(tDx,tDx),dot(tDy,tDy))));
  if(tAlb.a*(1.0+tLod*0.4)<0.5) discard;
#endif
vec3 tCol=pow(tAlb.rgb,vec3(2.2));
if(tMat.b>0.5) tCol*=biomeTint(vWPos);
diffuseColor.rgb*=tCol;
float tWet=uRain*smoothstep(0.75,1.0,vLight.y);         // out in the rain: soaked darker and glossy
diffuseColor.rgb*=1.0-0.3*tWet;
float tSunVis=cloudShade(vWPos)*smoothstep(0.2,0.8,vLight.y);
vec3 tTrans=vec3(0.0);
float tCaust=0.0;
if(vWPos.y<uWaterY-0.03&&vLight.y>0.25){             // sunlight focused by the waves dances on the lake bed
  float cd=uWaterY-vWPos.y;
  vec2 cp=vWPos.xz+uSunDir.xz/max(uSunDir.y,0.25)*cd;
  float c1=texture(uWaterN,cp*0.105+uTime*vec2(0.021,0.013)).z, c2=texture(uWaterN,cp*0.081-uTime*vec2(0.016,0.023)+0.37).z;
  float cs=clamp(1.0-abs(c1-c2)*7.0,0.0,1.0);
  tCaust=cs*cs*cs*2.6*exp(-cd*0.08)*smoothstep(0.0,0.7,cd);
}
`;
const T_NORMAL=`#ifdef T_PLANT
  normal=normalize(vNormal);
#else
  { vec3 mapN=texture(uNrm,tUVW).xyz*2.0-1.0; normal=pnArb(-vViewPosition,normal,mapN,faceDirection,vTUv); }
#endif
`;
const T_AO=`float tAO=vLight.x, tSky=vLight.y, tBlk=vLight.z;
reflectedLight.indirectDiffuse*=tAO*(0.04+0.96*pow(tSky,1.6));
reflectedLight.indirectDiffuse+=diffuseColor.rgb*uBlockCol*(tBlk*tBlk*2.4)*(0.5+0.5*tAO);
reflectedLight.directDiffuse*=mix(1.0,tAO,0.4);
reflectedLight.directSpecular*=tAO;
reflectedLight.directDiffuse+=diffuseColor.rgb*tTrans*tMat.a*0.9;
`;
const T_LIGHTS=(function(){
  let s=THREE.ShaderChunk.lights_fragment_begin;
  const a='getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );';
  const at=s.indexOf(a);
  if(at<0) return s;
  let head=s.slice(0,at), tail=s.slice(at+a.length);
  const r='RE_Direct( directLight, geometry, material, reflectedLight );';
  const rt=tail.indexOf(r);
  tail=tail.slice(0,rt+r.length)+'\n\t\ttTrans+=directLight.color*(0.25+1.6*pow(saturate(dot(-directLight.direction,geometry.viewDir)),6.0));'+tail.slice(rt+r.length);
  return head+a+'\n\t\tdirectLight.color*=tSunVis*(1.0+tCaust);'+tail;
})();
function terrainMat(variant){
  const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:0,
    side:variant==='opaque'?THREE.FrontSide:THREE.DoubleSide});
  m.defines={};
  if(variant!=='opaque') m.defines.T_CUTOUT='';
  if(variant==='plant') m.defines.T_PLANT='';
  m.userData.atmo=true;
  m.customProgramCacheKey=function(){ return 'terrain-'+variant; };
  m.onBeforeCompile=function(sh){
    bindU(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+T_VERT_HEAD)
      .replace('#include <begin_vertex>',T_BEGIN);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+T_FRAG_HEAD)
      .replace('#include <map_fragment>',T_MAP)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=max(mix(tMat.r,tMat.r*0.3,tWet),0.04);')
      .replace('#include <normal_fragment_maps>',T_NORMAL)
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance=tCol*tMat.g*6.0;')
      .replace('#include <lights_fragment_begin>',T_LIGHTS)
      .replace('#include <aomap_fragment>',T_AO)
      .replace('#include <fog_fragment>','gl_FragColor.rgb=atmosphere(gl_FragColor.rgb,vWPos);');
  };
  return m;
}
const matSolid=terrainMat('opaque'), matCutout=terrainMat('cutout'), matPlant=terrainMat('plant');
// leaves cast leafy shadows (three's default depth pass would ignore the holes and the wind)
const depthCutout=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
depthCutout.customProgramCacheKey=function(){ return 'depth-cutout'; };
depthCutout.onBeforeCompile=function(sh){
  bindU(sh);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+T_VERT_HEAD)
    .replace('#include <begin_vertex>',T_BEGIN);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray uAlb;\nvarying float vTile; varying vec2 vTUv;\n')
    .replace('#include <map_fragment>','if(texture(uAlb,vec3(vTUv,vTile)).a<0.5) discard;');
};
