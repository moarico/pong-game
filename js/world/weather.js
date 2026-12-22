'use strict';
/* ====== WEATHER ====== */
const W_STATES=[{name:'Clear',cloud:0,rain:0,storm:0},{name:'Cloudy',cloud:.6,rain:0,storm:0},
  {name:'Rain',cloud:.85,rain:1,storm:0},{name:'Thunderstorm',cloud:1,rain:1,storm:1}];
const WEATHER={state:0, next:360, cloud:0, rain:0, storm:0, snow:0, vol:0, boltT:3, bolt:null, douseT:0};
function setWeather(i,quiet){
  WEATHER.state=(i+W_STATES.length)%W_STATES.length; WEATHER.next=300+Math.random()*420;
  if(!quiet) toast('Weather: '+W_STATES[WEATHER.state].name);
}
const RAIN_N=7000, RAIN_HS=64;
const rainHData=new Float32Array(RAIN_HS*RAIN_HS);
const rainHTex=new THREE.DataTexture(rainHData,RAIN_HS,RAIN_HS,THREE.RedFormat,THREE.FloatType);
rainHTex.magFilter=rainHTex.minFilter=THREE.NearestFilter; rainHTex.generateMipmaps=false; rainHTex.needsUpdate=true;
U.uRainH.value=rainHTex;
// rain falls in a box that follows the camera; a height map of the ground keeps it out from under roofs and overhangs
const RAIN_VS=`attribute vec4 aSeed; uniform float uTime; uniform float uRain; uniform float uSnowK; uniform sampler2D uRainH; uniform vec2 uRainO;
varying float vA; varying vec2 vUv;
void main(){
  const vec3 BOX=vec3(44.0,30.0,44.0);
  float sp=mix(15.0+aSeed.w*5.0,1.3+aSeed.w*0.8,uSnowK), drift=mix(2.2,0.5,uSnowK);
  vec3 p=aSeed.xyz*BOX;
  p.y-=uTime*sp;
  p.x+=uTime*drift+sin(uTime*1.7+aSeed.w*40.0)*uSnowK*0.7;
  p.z+=cos(uTime*1.3+aSeed.x*40.0)*uSnowK*0.7;
  vec3 c=cameraPosition+vec3(0.0,4.0,0.0);
  p=mod(p-c+BOX*0.5,BOX)+c-BOX*0.5;
  vec3 tc=cameraPosition-p; tc.y=0.0; tc=normalize(tc+vec3(1e-4,0.0,0.0));
  vec3 side=vec3(tc.z,0.0,-tc.x), fall=normalize(vec3(drift/sp,-1.0,0.0));     // faces the camera (front side)
  float wd=max(mix(0.03,0.075,uSnowK),length(cameraPosition-p)*0.0028);   // never thinner than about a pixel
  vec3 w=p+side*position.x*wd-fall*position.y*mix(0.95,0.075,uSnowK);
  vec2 huv=(p.xz-uRainO)/64.0+0.5;
  float inside=step(0.0,huv.x)*step(huv.x,1.0)*step(0.0,huv.y)*step(huv.y,1.0);
  vA=step(texture(uRainH,huv).r,p.y)*inside*step(fract(aSeed.w*7.13),uRain)*smoothstep(24.0,6.0,length(cameraPosition-p));
  vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);
}`;
const RAIN_FS=`uniform float uSnowK; varying float vA; varying vec2 vUv;
`+GLSL_ATMOS+`
void main(){
  if(vA<0.01) discard;
  float a=mix(smoothstep(1.0,0.0,abs(vUv.x-0.5)*2.0)*smoothstep(0.0,0.4,vUv.y)*0.5,smoothstep(1.0,0.35,length(vUv-0.5)*2.0)*0.85,uSnowK)*vA;
  gl_FragColor=vec4(uAmbient*mix(2.4,3.4,uSnowK)+uSunCol*0.3,a);
}`;
const rainGeo=new THREE.InstancedBufferGeometry();
(function(){ const base=new THREE.PlaneGeometry(1,1); rainGeo.setIndex(base.index);
  rainGeo.setAttribute('position',base.attributes.position); rainGeo.setAttribute('uv',base.attributes.uv);
  const sd=new Float32Array(RAIN_N*4); for(let i=0;i<sd.length;i++) sd[i]=Math.random();
  rainGeo.setAttribute('aSeed',new THREE.InstancedBufferAttribute(sd,4)); rainGeo.instanceCount=MOBILE?RAIN_N>>1:RAIN_N; })();
const rainMat=new THREE.ShaderMaterial({uniforms:U,vertexShader:RAIN_VS,fragmentShader:RAIN_FS,transparent:true,depthWrite:false});
rainMat.userData.atmo=true;
const rainMesh=new THREE.Mesh(rainGeo,rainMat);
rainMesh.frustumCulled=false; rainMesh.renderOrder=5; rainMesh.layers.set(4); rainMesh.visible=false;
let rainHX=1e9, rainHZ=1e9, rainHT=0;
function updateRainMap(force){
  const cp=P.cam.position, ox=Math.floor(cp.x)-32, oz=Math.floor(cp.z)-32;
  if(!force&&Math.abs(ox-rainHX)<4&&Math.abs(oz-rainHZ)<4) return;
  rainHX=ox; rainHZ=oz;
  for(let j=0;j<RAIN_HS;j++)for(let i=0;i<RAIN_HS;i++){
    const x=ox+i, z=oz+j, cx=Math.floor(x/CH), cz=Math.floor(z/CH), c=chunks.get(cx+','+cz);
    rainHData[j*RAIN_HS+i]=c&&c.hmap?c.hmap[(x-cx*CH)+((z-cz*CH)<<4)]+1:0;
  }
  rainHTex.needsUpdate=true; U.uRainO.value.set(ox+32,oz+32);
}
// lightning: a jagged bolt, a flash over everything, thunder a moment later (sound is slower than light)
const boltMat=new THREE.MeshBasicMaterial({color:new THREE.Color(7,7.5,11),transparent:true,depthWrite:false});
boltMat.userData.atmo=true;
function strike(sx,sz){
  const a=Math.random()*6.283, r=30+Math.random()*170, x=sx!==undefined?Math.floor(sx):Math.floor(P.pos.x+Math.cos(a)*r), z=sz!==undefined?Math.floor(sz):Math.floor(P.pos.z+Math.sin(a)*r);
  const g=heightAt(x,z)+1, top=Math.max(g+110,U.uCloud.value.x);
  const path=new THREE.CurvePath();
  let px=x+rs()*24, pz=z+rs()*24, prev=new THREE.Vector3(px,top,pz);
  const forks=[];
  for(let k=1;k<=22;k++){
    const t=k/22, y=top+(g-top)*t;
    if(k===22){ px=x; pz=z; } else { px+=(x-px)*.2+rs()*6; pz+=(z-pz)*.2+rs()*6; }
    const p=new THREE.Vector3(px,y,pz); path.add(new THREE.LineCurve3(prev,p));
    if(k>4&&k<16&&Math.random()<.18) forks.push(p.clone());
    prev=p;
  }
  const m=new THREE.Group();
  m.add(new THREE.Mesh(new THREE.TubeGeometry(path,path.curves.length*2,.32,4,false),boltMat));
  for(const f of forks){ const fp=new THREE.CurvePath(); let q=f.clone(); const dx=rs()*2, dz=rs()*2;
    for(let k=0;k<6;k++){ const n=q.clone().add(new THREE.Vector3(dx*5+rs()*4,-5-Math.random()*4,dz*5+rs()*4)); fp.add(new THREE.LineCurve3(q,n)); q=n; }
    m.add(new THREE.Mesh(new THREE.TubeGeometry(fp,12,.18,4,false),boltMat)); }
  m.traverse(function(o){ o.layers.set(4); }); scene.add(m);
  if(WEATHER.bolt) dropBolt();
  WEATHER.bolt={m:m,t:0,x:x,y:g,z:z};
  SKY.flash=Math.max(SKY.flash,.07+Math.random()*.06);
  const d=Math.hypot(x-P.pos.x,z-P.pos.z);
  setTimeout(function(){ sfx(d<70?'thunderNear':'thunder'); },Math.min(5000,d/343*1000));
  if(Math.random()<.4){ const b=getBlock(x,g-1,z); if(b===B.GRASS||(DEFS[b]&&DEFS[b].burn)) ignite(x,g,z,6); }
}
function dropBolt(){ const b=WEATHER.bolt; scene.remove(b.m); b.m.traverse(function(o){ if(o.geometry) o.geometry.dispose(); }); WEATHER.bolt=null; }
let rainG=null;
function setRainNoise(level){
  const A=AC; if(!A||!master) return;
  if(!rainG){
    const src=A.createBufferSource(); src.buffer=noiseB; src.loop=true;
    const f=A.createBiquadFilter(); f.type='bandpass'; f.frequency.value=2600; f.Q.value=.5;
    rainG=A.createGain(); rainG.gain.value=0;
    src.connect(f); f.connect(rainG); rainG.connect(master); src.start();
  }
  rainG.gain.setTargetAtTime(Math.min(.25,level*.25),A.currentTime,.4);
}
function updateWeather(dt){
  WEATHER.next-=dt;
  if(WEATHER.next<=0){ const r=Math.random(); setWeather(r<.5?0:(r<.72?1:(r<.9?2:3)),true); }
  const S=W_STATES[WEATHER.state], k=Math.min(1,dt*.12);
  WEATHER.cloud+=(S.cloud-WEATHER.cloud)*k; WEATHER.rain+=(S.rain-WEATHER.rain)*k*.8; WEATHER.storm+=(S.storm-WEATHER.storm)*k;
  const cp=P.cam.position, snowy=cp.y>snowLine(Math.floor(cp.x),Math.floor(cp.z))-6?1:0;
  WEATHER.snow+=(snowy-WEATHER.snow)*Math.min(1,dt*.5);
  U.uRain.value=WEATHER.rain*(1-WEATHER.snow*.6); U.uOvercast.value=WEATHER.cloud; U.uSnowK.value=WEATHER.snow;
  U.uWave.value=1+WEATHER.storm*.6;
  adaptMat.uniforms.uKey.value=.135*(1-.32*WEATHER.storm-.12*WEATHER.rain);
  rainMesh.visible=WEATHER.rain>.02&&!SKY.under;
  if(rainMesh.visible){
    rainHT-=dt; updateRainMap(rainHT<=0); if(rainHT<=0) rainHT=1.5;
    // drops bursting on the ground around you
    if(WEATHER.snow<.5) for(let i=0;i<WEATHER.rain*dt*90;i++){
      const x=Math.floor(cp.x+rs()*30), z=Math.floor(cp.z+rs()*30), cx=Math.floor(x/CH), cz=Math.floor(z/CH), c=chunks.get(cx+','+cz);
      if(!c||!c.hmap) continue;
      let y=c.hmap[(x-cx*CH)+((z-cz*CH)<<4)]+1;
      while(y<WH-1&&WATERY[getBlock(x,y,z)]) y++;
      if(Math.abs(y-cp.y)>20) continue;
      fx(PT.SPLASH,x+Math.random(),y+.02,z+Math.random(),rs()*.8,1+Math.random()*1.2,rs()*.8,.25,.03,.07,.85,.9,.95,.5,.5,-14,0);
    }
    // rain puts out fires that are open to the sky
    WEATHER.douseT-=dt;
    if(WEATHER.rain>.6&&WEATHER.snow<.5&&WEATHER.douseT<=0){
      WEATHER.douseT=.6; let n=0;
      for(const f of fires.values()){ if(n++>12) break;
        if(Math.random()<.35&&skyAccessAt(f.x,f.y+1,f.z)>=1) douse(f.x,f.y,f.z); }
    }
  }
  setRainNoise(rainMesh.visible&&WEATHER.snow<.5?WEATHER.rain*(.35+.65*SKY.access):0);
  // lightning
  if(WEATHER.storm>.6){
    WEATHER.boltT-=dt;
    if(WEATHER.boltT<=0){ WEATHER.boltT=3+Math.random()*10; strike(); if(Math.random()<.3) setTimeout(function(){ SKY.flash=Math.max(SKY.flash,.06); },120); }
  }
  if(WEATHER.bolt){
    const b=WEATHER.bolt; b.t+=dt;
    boltMat.opacity=b.t<.08||(b.t>.13&&b.t<.2)?1:.25;
    requestLight(b.x,b.y+12,b.z,.75,.82,1,7*Math.max(0,1-b.t/.3),260);
    if(b.t>.32) dropBolt();
  }
}
scene.add(rainMesh);
// birds wheel over the land by day
const BIRD_N=30;
const wingGeo=new THREE.BufferGeometry();
(function(){ const W=[[0,.10,-.12],[.18,.13,-.13],[.36,.10,-.10],[.52,.03,-.10],[.68,-.09,-.13]], p=[], q=[];   // [span, leading edge, trailing edge]
  for(let i=0;i<W.length-1;i++){ const a=W[i],b=W[i+1],ya=.05*Math.sin(a[0]*3.4),yb=.05*Math.sin(b[0]*3.4); p.push(a[0],ya,a[1],b[0],yb,b[1],a[0],ya-.012,a[2], a[0],ya-.012,a[2],b[0],yb,b[1],b[0],yb-.012,b[2]); }
  for(const f of [[[0,0,.26],[.035,.012,.12],[0,.045,.1]],[[0,.045,.1],[.035,.012,.12],[.03,0,-.12]],[[0,.045,.1],[.03,0,-.12],[0,.02,-.16]],[[0,.0,-.12],[.055,0,-.3],[0,0,-.27]],[[0,0,.26],[0,-.03,.05],[.035,.012,.12]],[[.035,.012,.12],[0,-.03,.05],[.03,0,-.12]]]) for(const v of f) p.push(v[0],v[1],v[2]);
  wingGeo.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); wingGeo.computeVertexNormals(); })();
const birdMat=new THREE.MeshBasicMaterial({color:0x17130f,side:THREE.DoubleSide});
const wingL=new THREE.InstancedMesh(wingGeo,birdMat,BIRD_N), wingR=new THREE.InstancedMesh(wingGeo,birdMat,BIRD_N);
wingL.frustumCulled=wingR.frustumCulled=false; scene.add(wingL); scene.add(wingR);
const FLOCKS=[0,1,2].map(function(i){ return {r:36+i*22,a:Math.random()*6.283,sp:(.1+Math.random()*.06)*(i%2?1:-1),h:34+i*14,init:false,x:0,y:0,z:0,cx:0,cz:0,yy:0}; });
const BIRDS=[]; for(let i=0;i<BIRD_N;i++) BIRDS.push({f:i%3,ox:(Math.random()-.5)*14,oy:(Math.random()-.5)*5,oz:(Math.random()-.5)*14,ph:Math.random()*6.283,fr:8+Math.random()*3});
const _bo=new THREE.Object3D();
function updateBirds(dt){
  const show=SKY.sunDir.y>.04&&WEATHER.rain<.3;
  wingL.visible=wingR.visible=show;
  if(!show) return;
  const t=U.uTime.value;
  for(const f of FLOCKS){
    if(!f.init||Math.hypot(f.cx-P.pos.x,f.cz-P.pos.z)>160){ f.cx=P.pos.x+(Math.random()-.5)*140; f.cz=P.pos.z+(Math.random()-.5)*140; f.init=false; }
    f.a+=f.sp*dt;
    f.x=f.cx+Math.cos(f.a)*f.r; f.z=f.cz+Math.sin(f.a)*f.r;
    const g=Math.max(heightAt(Math.floor(f.x),Math.floor(f.z)),SEA)+f.h;
    if(!f.init){ f.yy=g; f.init=true; } else f.yy+=(g-f.yy)*Math.min(1,dt*.4);
    f.hd=Math.atan2(-Math.sin(f.a)*Math.sign(f.sp),Math.cos(f.a)*Math.sign(f.sp));
  }
  for(let i=0;i<BIRD_N;i++){
    const b=BIRDS[i], f=FLOCKS[b.f];
    const glide=Math.sin(t*.4+b.ph)>.3;
    const flap=glide?.12:Math.sin(t*b.fr+b.ph)*.75;
    const ch=Math.cos(f.hd), sh=Math.sin(f.hd);
    const px=f.x+b.ox*ch+b.oz*sh+Math.sin(t*.7+b.ph)*1.2, pz=f.z-b.ox*sh+b.oz*ch+Math.cos(t*.6+b.ph)*1.2, py=f.yy+b.oy+Math.sin(t*.9+b.ph)*.8;
    _bo.position.set(px,py,pz); _bo.scale.set(1.3,1.3,1.3); _bo.rotation.set(0,f.hd,flap); _bo.updateMatrix(); wingR.setMatrixAt(i,_bo.matrix);
    _bo.scale.set(-1.3,1.3,1.3); _bo.rotation.set(0,f.hd,-flap); _bo.updateMatrix(); wingL.setMatrixAt(i,_bo.matrix);
  }
  wingL.instanceMatrix.needsUpdate=true; wingR.instanceMatrix.needsUpdate=true;
}
