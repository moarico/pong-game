'use strict';
// ----- per-view helpers -----
const _m4=new THREE.Matrix4(), _v3=new THREE.Vector3(), _v3b=new THREE.Vector3(), _v4=new THREE.Vector4();
function placeShadow(pl){
  const r=QP.shadowR||64, cam=sun.shadow.camera;
  if(cam.right!==r){ cam.left=-r; cam.right=r; cam.top=r; cam.bottom=-r; cam.near=1; cam.far=r*2+700; cam.updateProjectionMatrix(); }
  const dir=_v3.copy(SKY.lightDir);
  const zA=dir, xA=_v3b.set(0,1,0).cross(zA).normalize(), yA=new THREE.Vector3().crossVectors(zA,xA);
  const texel=2*r/Math.max(256,sun.shadow.mapSize.x), p=pl.pos;
  const tx=Math.round(p.dot(xA)/texel)*texel, ty=Math.round(p.dot(yA)/texel)*texel, tz=p.dot(zA);
  sun.target.position.set(0,0,0).addScaledVector(xA,tx).addScaledVector(yA,ty).addScaledVector(zA,tz);
  sun.position.copy(sun.target.position).addScaledVector(zA,r+350);
  sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
}
const reflCam=new THREE.PerspectiveCamera(); reflCam.layers.set(0);
const _plane=new THREE.Plane(), _clip=new THREE.Vector4(), _q4=new THREE.Vector4(), _rot=new THREE.Matrix4();
function setupReflection(cam){
  const h=U.uWaterY.value;
  cam.updateMatrixWorld();
  const cp=_v3.setFromMatrixPosition(cam.matrixWorld);
  if(cp.y<h+.2||cp.y>h+260) return false;
  _rot.extractRotation(cam.matrixWorld);
  const look=_v3b.set(0,0,-1).applyMatrix4(_rot).add(cp);
  reflCam.position.set(cp.x,2*h-cp.y,cp.z);
  reflCam.up.set(0,1,0).applyMatrix4(_rot); reflCam.up.y=-reflCam.up.y;
  reflCam.lookAt(look.x,2*h-look.y,look.z);
  reflCam.far=cam.far; reflCam.updateMatrixWorld(); reflCam.matrixWorldInverse.copy(reflCam.matrixWorld).invert();
  reflCam.projectionMatrix.copy(cam.projectionMatrix);
  _plane.setFromNormalAndCoplanarPoint(_v3.set(0,1,0),_v3b.set(0,h,0)).applyMatrix4(reflCam.matrixWorldInverse);
  _clip.set(_plane.normal.x,_plane.normal.y,_plane.normal.z,_plane.constant);
  const pm=reflCam.projectionMatrix.elements;
  _q4.set((Math.sign(_clip.x)+pm[8])/pm[0],(Math.sign(_clip.y)+pm[9])/pm[5],-1,(1+pm[10])/pm[14]);
  _clip.multiplyScalar(2/_clip.dot(_q4));
  pm[2]=_clip.x; pm[6]=_clip.y; pm[10]=_clip.z+1; pm[14]=_clip.w;
  reflCam.projectionMatrixInverse.copy(reflCam.projectionMatrix).invert();
  U.uReflMat.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse);
  return true;
}
function sunScreen(cam,out){
  _v4.set(cam.position.x+SKY.sunDir.x*5000,cam.position.y+SKY.sunDir.y*5000,cam.position.z+SKY.sunDir.z*5000,1);
  _v4.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
  if(_v4.w<=0){ out.set(-9,-9); return 0; }
  out.set(_v4.x/_v4.w*.5+.5,_v4.y/_v4.w*.5+.5);
  _v3.set(0,0,-1).applyQuaternion(cam.quaternion);
  return Math.max(0,_v3.dot(SKY.sunDir));
}

const _sunUV=[new THREE.Vector2(),new THREE.Vector2()];
let lastShake=[0,0], reflFrame=0, lutFrame=0;
function renderFrame(dt){
  if(NOGL) return;
  adaptDt=Math.min(.1,dt||.016);
  ensureTargets();
  if(!MOBILE||(lutFrame++%3)===0) pass(lutMat,lutRT);
  const split=coop, views=split?[P,P2]:[P];
  const W=rtScene.width, H=rtScene.height;
  renderer.setRenderTarget(rtScene); renderer.setClearColor(0x000000,1); renderer.clear(true,true,false);
  let rayK=0;
  views.forEach(function(pl,vi){
    for(const q of [P,P2]) if(q.hand) q.hand.visible=(q===pl&&playing&&!vehOf(q)&&!CINE.on);
    if(split){ if(pl.avatar) pl.avatar.g.visible=false; const o=pl===P?P2:P; if(o.avatar) o.avatar.g.visible=!o.dead; }
    const vh=split?Math.floor(H/2):H, vy=split?(vi===0?H-vh:0):0;
    pl.cam.position.x+=lastShake[0]; pl.cam.position.y+=lastShake[1];
    pl.cam.layers.enableAll();
    if(sun.castShadow) placeShadow(pl);
    let shadowDone=false;
    const reflNow=QI===3||(reflFrame++&1)===0||!U.uReflOn.value;
    if(split||!rtRefl) U.uReflOn.value=0;
    else if(!reflNow){ pl.cam.updateMatrixWorld(); if(pl.cam.position.y<U.uWaterY.value+.2) U.uReflOn.value=0; }
    else if(!setupReflection(pl.cam)) U.uReflOn.value=0;
    else{
      renderer.shadowMap.needsUpdate=sun.castShadow; shadowDone=true;
      U.uSkyClouds.value=1;
      renderer.setRenderTarget(rtRefl); renderer.clear(true,true,false);
      renderer.render(scene,reflCam);
      U.uSkyClouds.value=0; U.uReflOn.value=1; U.uRefl.value=rtRefl.texture;
    }
    rtScene.viewport.set(0,vy,W,vh); rtScene.scissor.set(0,vy,W,vh); rtScene.scissorTest=split;
    renderer.setRenderTarget(rtScene);
    renderer.shadowMap.needsUpdate=sun.castShadow&&!shadowDone;
    const refr=!split&&QI>0&&!SKY.under;
    U.uRefrOn.value=refr?1:0; matWater.depthWrite=refr;
    if(refr){
      pl.cam.layers.set(0); pl.cam.layers.enable(2); pl.cam.layers.enable(3);
      renderer.render(scene,pl.cam);                                   // the solid world first
      renderer.shadowMap.needsUpdate=false;
      copyMat.uniforms.tIn.value=rtScene.texture; pass(copyMat,rtOpaque);
      linMat.uniforms.tDepth.value=rtScene.depthTexture; linMat.uniforms.uNF.value.set(pl.cam.near,pl.cam.far); pass(linMat,rtDepthLin);
      renderer.setRenderTarget(rtScene);
      pl.cam.layers.set(1); renderer.render(scene,pl.cam);             // then the water, looking into it
      pl.cam.layers.set(4); renderer.render(scene,pl.cam);             // then spray, smoke, sparks and rain on top
      pl.cam.layers.enableAll();
    }else renderer.render(scene,pl.cam);
    const ivp=vi===0?cloudMat.uniforms.uInvVP0.value:cloudMat.uniforms.uInvVP1.value;
    ivp.multiplyMatrices(pl.cam.matrixWorld,pl.cam.projectionMatrixInverse);
    (vi===0?cloudMat.uniforms.uCam0.value:cloudMat.uniforms.uCam1.value).setFromMatrixPosition(pl.cam.matrixWorld);
    const k=sunScreen(pl.cam,_sunUV[vi]);
    if(split) _sunUV[vi].y=vi===0?.5+_sunUV[vi].y*.5:_sunUV[vi].y*.5;
    rayK=Math.max(rayK,k);
    pl.cam.position.x-=lastShake[0]; pl.cam.position.y-=lastShake[1];
  });
  rtScene.scissorTest=false; rtScene.viewport.set(0,0,W,H); rtScene.scissor.set(0,0,W,H);
  // clouds (composited against scene depth, so they sit correctly in front of or behind mountains)
  const cu=cloudMat.uniforms; cu.tScene.value=rtScene.texture; cu.tDepth.value=rtScene.depthTexture; cu.uSplit.value=split?1:0;
  pass(cloudMat,rtClRaw);
  { const m=cloudMixMat.uniforms; m.tScene.value=rtScene.texture; m.tDepth.value=rtScene.depthTexture; m.tCl.value=rtClRaw.texture; m.uTexel.value.set(1/W,1/H); pass(cloudMixMat,rtCloud); }
  lumMat.uniforms.tIn.value=rtCloud.texture; pass(lumMat,lumRT);
  adaptMat.uniforms.tLum.value=lumRT.texture; adaptMat.uniforms.tPrev.value=adaptRT[adaptI].texture;
  adaptMat.uniforms.uDt.value=adaptDt; adaptMat.uniforms.uRange.value.set(.05,SKY.expMax);
  adaptI^=1; pass(adaptMat,adaptRT[adaptI]);
  // bloom
  let src=rtCloud;
  for(let i=0;i<bloomRTs.length;i++){
    bloomDownMat.uniforms.tIn.value=src.texture; bloomDownMat.uniforms.uTexel.value.set(1/src.width,1/src.height);
    bloomDownMat.uniforms.uThresh.value=i===0?2.0:0; bloomDownMat.uniforms.tExp.value=adaptRT[adaptI].texture;
    pass(bloomDownMat,bloomRTs[i]); src=bloomRTs[i];
  }
  for(let i=bloomRTs.length-1;i>0;i--){
    bloomUpMat.uniforms.tIn.value=bloomRTs[i].texture; bloomUpMat.uniforms.uTexel.value.set(1/bloomRTs[i].width,1/bloomRTs[i].height);
    pass(bloomUpMat,bloomRTs[i-1]);
  }
  // god rays: sky pixels near the sun smeared away from it
  const rays=QP.rays>0&&rayK>0.02&&SKY.sunVis>0.01;
  if(rays){
    rayMaskMat.uniforms.tCol.value=rtCloud.texture; rayMaskMat.uniforms.tDepth.value=rtScene.depthTexture;
    rayMaskMat.uniforms.uThresh.value=1.0; rayMaskMat.uniforms.tExp.value=adaptRT[adaptI].texture;
    pass(rayMaskMat,rtRayA);
    rayBlurMat.uniforms.tIn.value=rtRayA.texture; rayBlurMat.uniforms.uSun0.value.copy(_sunUV[0]); rayBlurMat.uniforms.uSun1.value.copy(_sunUV[1]);
    rayBlurMat.uniforms.uSplit.value=split?1:0;
    pass(rayBlurMat,rtRayB);
  }else{ renderer.setRenderTarget(rtRayB); renderer.clear(true,false,false); }
  // volumetric light: beams of sun (or moon) through gaps in trees, clouds and mountains
  const vk=WEATHER.vol;
  const volOn=QP.vol>0&&!split&&sun.castShadow&&sun.shadow.map&&!SKY.under&&vk>0;
  if(volOn){
    const vu=volMat.uniforms;
    vu.tDepth.value=rtScene.depthTexture; vu.tShadow.value=sun.shadow.map.texture; vu.uShadowR.value=QP.shadowR;
    vu.uInvVP.value.copy(cloudMat.uniforms.uInvVP0.value); vu.uCamP.value.copy(cloudMat.uniforms.uCam0.value);
    pass(volMat,rtVol);
  }
  const c=compMat.uniforms;
  c.tVol.value=rtVol.texture; c.uVolTexel.value.set(1/rtVol.width,1/rtVol.height);
  if(volOn) c.uVolCol.value.copy(U.uSunCol.value).multiplyScalar(3.2*vk); else c.uVolCol.value.setRGB(0,0,0);
  c.uSunUV.value.copy(_sunUV[0]); c.uAspect.value=W/H;
  c.uFlare.value=(!split&&QP.rays>0&&!SKY.under)?SKY.sunVis*(1-WEATHER.cloud)*Math.min(1,rayK*1.4):0;
  c.tScene.value=rtCloud.texture; c.tBloom.value=bloomRTs.length?bloomRTs[0].texture:rtRayB.texture; c.tRays.value=rtRayB.texture;
  c.tDepth.value=rtScene.depthTexture; c.tExp.value=adaptRT[adaptI].texture; c.uBloom.value=bloomRTs.length?.38:0;
  c.uRays.value=rays?rayK*rayK*(1.6+.9*smooth01(1-SKY.sunDir.y/.35))*SKY.sunVis:0; c.uRayCol.value.copy(U.uSunCol.value);
  c.uUnder.value=SKY.under?1:0; c.uNF.value.set(P.cam.near,P.cam.far);
  c.uWaterTint.value.setRGB(.012,.06,.075).multiplyScalar(Math.max(.05,U.uAmbient.value.g*2));
  c.uFlash.value=SKY.flash; c.uNightG.value=smooth01(U.uNight.value);
  pass(compMat,rtLDR);
  fxaaMat.uniforms.tIn.value=rtLDR.texture; fxaaMat.uniforms.uInv.value.set(1/rtLDR.width,1/rtLDR.height);
  renderer.setRenderTarget(null); renderer.setViewport(0,0,renderer.domElement.clientWidth||window.innerWidth,renderer.domElement.clientHeight||window.innerHeight);
  pass(fxaaMat,null);
}
// keep the frame rate up by trading render resolution
let frameMsAvg=16, dynT=0;
function updateDynRes(dt){
  frameMsAvg+=(Math.min(200,dt*1000)-frameMsAvg)*.05; dynT+=dt;
  if(scaleLocked||dynT<1.5) return; dynT=0;
  if(frameMsAvg>24&&renderScale>.5) renderScale=Math.max(.5,+(renderScale-.1).toFixed(2));
  else if(frameMsAvg<14.5&&renderScale<QP.scaleMax) renderScale=Math.min(QP.scaleMax,+(renderScale+.05).toFixed(2));
}
function applyQuality(i,silent){
  QI=(i+4)%4; QP=Q_PRESETS[QI];
  sun.castShadow=QP.shadow>0;
  if(QP.shadow>0&&sun.shadow.mapSize.x!==QP.shadow){
    if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; }
    sun.shadow.mapSize.set(QP.shadow,QP.shadow);
  }
  cloudMat.defines.CLOUD_STEPS=QP.clouds;
  if(QI===0) cloudMat.defines.CLOUD_CHEAP=''; else delete cloudMat.defines.CLOUD_CHEAP;
  cloudMat.needsUpdate=true;
  rayBlurMat.defines.RAY_SAMPLES=Math.max(8,QP.rays); rayBlurMat.needsUpdate=true;
  volMat.defines.VOL_STEPS=Math.max(4,QP.vol); volMat.needsUpdate=true;
  renderScale=Math.min(Math.max(renderScale,.5),QP.scaleMax);
  rtKey='';
  try{ localStorage.setItem('mcjs-quality',String(QI)); }catch(e){}
  if(!silent){ setRenderDistance(QP.rd,true); }
  if(!silent) toast('Graphics: '+QP.name+(QP.shadow?' — '+QP.shadow+' shadows':' — no shadows')+(QP.reflect?', reflections':''));
}
applyQuality(QI,true);
