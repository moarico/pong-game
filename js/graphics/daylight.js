'use strict';
/* ============================== DAY/NIGHT + LOOP ============================== */

const DAY_SECS=1200, NIGHT_SECS=600;               // 20 minutes of daylight, 10 of night
let tod=.024;                                      // the island wakes at sunrise
function lerp(a,b,t){ return a+(b-a)*t; }
const _starM4=new THREE.Matrix4();
const SKY={aurora:0, auroraT:0, metT:6, wasNight:false, expMax:5, sunDir:new THREE.Vector3(), lightDir:new THREE.Vector3(), exposure:.5, sunVis:1, under:false, flash:0, access:1, ambT:0};
const burnEl=document.getElementById('burnfx');
function sunDirAt(t,out){ const a=t*Math.PI*2; return (out||new THREE.Vector3()).set(Math.cos(a),Math.sin(a),.32).normalize(); }
// CPU twin of the sky shader: sun colour after the atmosphere, and the sky's average brightness for ambient light
const ATM={RG:6360e3,RT:6420e3,R:[5.802e-6,13.558e-6,33.1e-6],O:[.65e-6,1.881e-6,.085e-6],M:2.2e-6,ME:2.44e-6};
function rsFarJ(o,d,r){ const b=o[0]*d[0]+o[1]*d[1]+o[2]*d[2], c=o[0]*o[0]+o[1]*o[1]+o[2]*o[2]-r*r, h=b*b-c; return h<0?-1:-b+Math.sqrt(h); }
function rsNearJ(o,d,r){ const b=o[0]*d[0]+o[1]*d[1]+o[2]*d[2], c=o[0]*o[0]+o[1]*o[1]+o[2]*o[2]-r*r, h=b*b-c; return h<0?-1:-b-Math.sqrt(h); }
function densJ(p,out){ const h=Math.hypot(p[0],p[1],p[2])-ATM.RG; out[0]=Math.exp(-h/8000); out[1]=Math.exp(-h/1200); out[2]=Math.max(0,1-Math.abs(h-25000)/15000); }
function odJ(o,d,n,out){ out[0]=out[1]=out[2]=0; const t=rsFarJ(o,d,ATM.RT), ds=t/n, q=[0,0,0], p=[0,0,0];
  for(let i=0;i<n;i++){ const s=ds*(i+.5); p[0]=o[0]+d[0]*s; p[1]=o[1]+d[1]*s; p[2]=o[2]+d[2]*s; densJ(p,q); out[0]+=q[0]*ds; out[1]+=q[1]*ds; out[2]+=q[2]*ds; } }
const _od=[0,0,0], _ol=[0,0,0], _q=[0,0,0], _pp=[0,0,0], _orig=[0,ATM.RG+300,0];
function sunTrans(sd){
  const d=[sd.x,sd.y,sd.z];
  if(rsNearJ(_orig,d,ATM.RG)>0) return [0,0,0];
  odJ(_orig,d,16,_od);
  return [0,1,2].map(function(i){ return Math.exp(-(ATM.R[i]*_od[0]+ATM.ME*_od[1]+ATM.O[i]*_od[2])); });
}
function skyRad(d,sd){
  const s=[sd.x,sd.y,sd.z];
  let tMax=rsFarJ(_orig,d,ATM.RT); const tg=rsNearJ(_orig,d,ATM.RG); if(tg>0) tMax=tg;
  const N=12, ds=tMax/N, sR=[0,0,0], sM=[0,0,0]; _od[0]=_od[1]=_od[2]=0;
  for(let i=0;i<N;i++){
    const t=ds*(i+.5); _pp[0]=_orig[0]+d[0]*t; _pp[1]=_orig[1]+d[1]*t; _pp[2]=_orig[2]+d[2]*t;
    densJ(_pp,_q); _od[0]+=_q[0]*ds; _od[1]+=_q[1]*ds; _od[2]+=_q[2]*ds;
    if(rsNearJ(_pp,s,ATM.RG)>0) continue;
    odJ(_pp,s,6,_ol);
    for(let k=0;k<3;k++){ const att=Math.exp(-(ATM.R[k]*(_od[0]+_ol[0])+ATM.ME*(_od[1]+_ol[1])+ATM.O[k]*(_od[2]+_ol[2]))); sR[k]+=att*_q[0]*ds; sM[k]+=att*_q[1]*ds; }
  }
  const mu=d[0]*s[0]+d[1]*s[1]+d[2]*s[2], g=.76, g2=g*g;
  const pR=.0596831*(1+mu*mu), pM=.1193662*((1-g2)*(1+mu*mu))/((2+g2)*Math.pow(1+g2-2*g*mu,1.5));
  return [0,1,2].map(function(k){ return 20*(sR[k]*ATM.R[k]*pR+sM[k]*ATM.M*pM); });
}
const _skyAvg=new THREE.Color(), _tr=[1,1,1], _ambW=new THREE.Color(), _greyC=new THREE.Color();
function skyAmbient(sd){
  const az=Math.atan2(sd.z,sd.x), acc=[0,0,0];
  const dirs=[[0,1,0,.4]];
  for(let i=0;i<4;i++){ const a=az+i*Math.PI/2, e=.35; dirs.push([Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e),.15]); }
  for(const d of dirs){ const r=skyRad(d,sd); acc[0]+=r[0]*d[3]; acc[1]+=r[1]*d[3]; acc[2]+=r[2]*d[3]; }
  return acc;
}
function lum3(r,g,b){ return .2126*r+.7152*g+.0722*b; }
// how much open sky the camera sees: drives the eye's adaptation and darkens fog in caves
function skyAccessAt(x,y,z){
  const cx=Math.floor(x/CH), cz=Math.floor(z/CH), c=chunks.get(cx+','+cz);
  if(!c||!c.hmap) return 1;
  const top=c.hmap[(Math.floor(x)-cx*CH)+((Math.floor(z)-cz*CH)<<4)];
  return y>top?1:clamp01(1-(top-y)/10);
}
function updateSky(dt){
  tod=(tod+dt*.5/(tod<.5?DAY_SECS:NIGHT_SECS))%1;            // the sun is up for the first half of the cycle
  U.uTime.value+=dt;
  const sd=sunDirAt(tod,SKY.sunDir), sy=sd.y;
  U.uLutSun.value.copy(sd); U.uMoonDir.value.copy(sd).negate();
  const night=clamp01((-sy-.02)/.18); U.uNight.value=night;
  const tr=sunTrans(sd), sunFade=smooth01((sy+.03)/.12), moonK=clamp01((-sy-.06)/.15);
  SKY.sunVis=sunFade;
  if(sy>-.06){
    SKY.lightDir.copy(sd); sun.color.setRGB(tr[0],tr[1],tr[2]); sun.intensity=3.2*sunFade;
    U.uSunDir.value.copy(sd); U.uSunCol.value.setRGB(tr[0]*sunFade,tr[1]*sunFade,tr[2]*sunFade);
  }else{
    SKY.lightDir.copy(sd).negate(); sun.color.setRGB(.55,.66,1); sun.intensity=.42*moonK;
    U.uSunDir.value.copy(SKY.lightDir); U.uSunCol.value.setRGB(.55*.13*moonK,.66*.13*moonK,.13*moonK);
  }
  sun.intensity*=1-.82*WEATHER.cloud; U.uSunCol.value.multiplyScalar(1-.7*WEATHER.cloud);
  SKY.ambT-=dt;
  if(SKY.ambT<=0){
    SKY.ambT=.25;
    const a=skyAmbient(sd);
    _skyAvg.setRGB(a[0]+night*.006+moonK*.012,a[1]+night*.01+moonK*.016,a[2]+night*.02+moonK*.03);
  }
  { const l=lum3(_skyAvg.r,_skyAvg.g,_skyAvg.b)*(1-.3*WEATHER.storm);    // overcast light is flat and grey
    _ambW.copy(_skyAvg).lerp(_greyC.setRGB(l*.95,l,l*1.06),WEATHER.cloud*.75); }
  hemi.color.copy(_ambW); hemi.intensity=1;
  const sunIrr=3.2*sunFade*Math.max(sy,0)*(1-.82*WEATHER.cloud);
  hemi.groundColor.setRGB(.16,.17,.12).multiplyScalar(.55*(sunIrr*lum3(tr[0],tr[1],tr[2])+lum3(_ambW.r,_ambW.g,_ambW.b)));
  U.uAmbient.value.copy(_ambW);
  // eye adaptation: bright sky outdoors, dark cave underground
  const cp=P.cam.position;
  const acc=skyAccessAt(cp.x,cp.y,cp.z);
  SKY.access+=(acc-SKY.access)*(1-Math.exp(-dt*1.5));
  const skyL=lum3(_skyAvg.r,_skyAvg.g,_skyAvg.b), sunL=sunIrr*lum3(tr[0],tr[1],tr[2]);
  const sceneL=lerp(.015,.42*skyL+.3*sunL+.003+.04*moonK,SKY.access);
  const target=Math.min(3.2,Math.max(.08,.17/sceneL));
  SKY.exposure*=Math.exp((Math.log(target)-Math.log(SKY.exposure))*(1-Math.exp(-dt*1.3)));
  SKY.expMax=lerp(5,2.6,night);
  // haze: thicker near the horizon around sunrise and sunset, dark in caves
  const golden=smooth01(1-Math.abs(sy)/.3)*(1-night);
  U.uFog.value.set(.0008+.0005*golden+.004*WEATHER.rain,.016,LOD_E*.94,lerp(.05,1,SKY.access));
  // mist settles in the valleys around dawn, and whenever it rains
  U.uMist.value=(.011*smooth01(1-Math.abs(tod-.055)/.07)+.0015*night+.004*WEATHER.rain)*SKY.access;
  // how much haze lights up into beams: most at sunrise and sunset, a little at noon, faint moonbeams at night
  WEATHER.vol=(.0011+.0022*golden+.08*U.uMist.value+.0008*night)*(1-.75*WEATHER.cloud);
  U.uLodInner.value=Math.max(0,Math.min(RD*CH-20,LOADED_R-Math.hypot(cp.x-LOADED_AT.x,cp.z-LOADED_AT.z)));
  updateLod(P.pos.x,P.pos.z);
  U.uCloud.value.z=lerp(.42+.07*Math.sin(U.uTime.value*.011)+.04*Math.sin(U.uTime.value*.0037),.95,WEATHER.cloud);
  U.uCloud.value.w=.03*(1+1.6*WEATHER.storm+.5*WEATHER.rain);
  U.uWind.value.x+=dt*.0011*(1+2.5*WEATHER.storm); U.uWind.value.y+=dt*.0004*(1+2.5*WEATHER.storm);
  SKY.flash=Math.max(0,SKY.flash-dt*1.6);
  // the stars wheel round the pole through the night
  U.uStarRot.value.setFromMatrix4(_starM4.makeRotationZ(-tod*Math.PI*2));
  // some nights the northern lights come out
  const isNight=night>.5;
  if(isNight&&!SKY.wasNight) SKY.aurora=Math.random()<.45?.6+Math.random()*.6:0;
  SKY.wasNight=isNight;
  U.uAurora.value+=(SKY.aurora*night-U.uAurora.value)*Math.min(1,dt*.5);
  SKY.metT-=dt;
  if(SKY.metT<=0){
    SKY.metT=5+Math.random()*14;
    if(night>.5){
      const az=Math.random()*6.283, el=.35+Math.random()*.7;
      const a=new THREE.Vector3(Math.cos(az)*Math.cos(el),Math.sin(el),Math.sin(az)*Math.cos(el));
      const b=new THREE.Vector3(rs(),-.6-Math.random()*.6,rs()); b.addScaledVector(a,-b.dot(a)).normalize();
      U.uMetA.value.set(a.x,a.y,a.z,U.uTime.value); U.uMetB.value.set(b.x,b.y,b.z,.55+Math.random()*.6);
    }
  }
  SKY.under=!!WATERY[getBlock(Math.floor(cp.x),Math.floor(cp.y),Math.floor(cp.z))];
}
const TIME_STOPS=[[.015,'Sunrise'],[.09,'Morning'],[.25,'Noon'],[.455,'Golden hour'],[.488,'Sunset'],[.75,'Midnight']];
function nextTimeOfDay(){
  let i=TIME_STOPS.findIndex(function(t){ return t[0]>tod+.003; });
  if(i<0) i=0;
  tod=TIME_STOPS[i][0]; SKY.ambT=0;
  toast('Time: '+TIME_STOPS[i][1]);
}
function clockText(){ const h=(tod*24+6)%24; return String(Math.floor(h)).padStart(2,'0')+':'+String(Math.floor((h%1)*60)).padStart(2,'0'); }
// everything not written for the new pipeline (characters, carts, the dragon...) gets the same atmospheric fog
function patchAtmo(m){
  if(!m||m.userData.atmo) return;
  m.userData.atmo=true;
  if(!(m.isMeshLambertMaterial||m.isMeshBasicMaterial||m.isMeshStandardMaterial||m.isMeshPhongMaterial||m.isLineBasicMaterial)) return;
  m.onBeforeCompile=function(sh){
    bindU(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vAtmoW;')
      .replace('#include <project_vertex>','#include <project_vertex>\n{ vec4 aw=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\naw=instanceMatrix*aw;\n#endif\nvAtmoW=(modelMatrix*aw).xyz; }');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vAtmoW;\n'+GLSL_ATMOS)
      .replace('#include <fog_fragment>','gl_FragColor.rgb=atmosphere(gl_FragColor.rgb,vAtmoW);');
  };
  m.customProgramCacheKey=function(){ return 'atmo'; };
  m.needsUpdate=true;
}
function patchSceneMaterials(){
  scene.traverse(function(o){ const m=o.material; if(!m) return; if(Array.isArray(m)) m.forEach(patchAtmo); else patchAtmo(m); });
}
sunDirAt(tod,SKY.sunDir);
P.yaw=-Math.PI/2;                                   // first look: along the row of jets
patchSceneMaterials();
