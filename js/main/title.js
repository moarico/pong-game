'use strict';
/* ====== THE TITLE: before you press play, the camera drifts over the sea at sunrise, the island beyond ====== */
const TITLE={on:true, t:0, shot:0, swoop:0, help:false, from:new THREE.Vector3(), fromQ:new THREE.Quaternion(), tod:.024, jets:null};
const _tv=new THREE.Vector3(), _tv2=new THREE.Vector3(), _tq=new THREE.Quaternion(), _tm=new THREE.Matrix4();
const TSHOTS=(function(){
  const c=new THREE.Vector3(CARRIER.x,SEA,CARRIER.z), sd=sunDirAt(TITLE.tod,new THREE.Vector3());
  const fw=new THREE.Vector3(sd.x,0,sd.z).normalize(), side=new THREE.Vector3(-fw.z,0,fw.x), isle=new THREE.Vector3(60,SEA+30,-60);
  const at=function(f,s,y){ return new THREE.Vector3(c.x-fw.x*f+side.x*s,SEA+y,c.z-fw.z*f+side.z*s); };
  return [
    {d:15, pos:function(k){ return at(175-k*60,58-k*6,3.2+k*1.2); }, look:function(k,p){ return _tv2.copy(p).addScaledVector(fw,600).addScaledVector(side,-170+k*40).setY(SEA+52); }, fov:64},
    {d:14, pos:function(k){ return at(-170+k*40,-150+k*20,10+k*40); }, look:function(k,p){ return _tv2.copy(c).lerp(isle,ease(Math.min(1,k*1.1))).setY(SEA+12+k*22); }, fov:56},
    {d:15, pos:function(k){ return _tv.set(isle.x+fw.x*760+side.x*(-300+k*380),SEA+120-k*20,isle.z+fw.z*760+side.z*(-300+k*380)).clone(); }, look:function(){ return _tv2.set(VOLC.x*.55,SEA+35,VOLC.z*.45); }, fov:55}
  ];
})();
function titleCam(){ const s=TSHOTS[TITLE.shot], k=Math.min(1,TITLE.t/s.d), p=s.pos(k); return {p:p, look:s.look(k,p).clone(), fov:s.fov}; }
function updateTitle(dt){
  document.body.classList.toggle('titlemode',TITLE.on&&TITLE.swoop<=0);
  if(!TITLE.on) return;
  const cam=P.cam;
  if(TITLE.swoop>0){                                        // PLAY: swoop from the sea down to the player on the apron
    TITLE.swoop=Math.max(0,TITLE.swoop-dt);
    const k=ease(1-TITLE.swoop/3.4), eye=_tv.set(P.pos.x,P.pos.y+EYE,P.pos.z);
    const mid=_tv2.copy(TITLE.from).lerp(eye,.5); mid.y=Math.max(TITLE.from.y,eye.y)+90;
    const u=1-k; cam.position.set(u*u*TITLE.from.x+2*u*k*mid.x+k*k*eye.x, u*u*TITLE.from.y+2*u*k*mid.y+k*k*eye.y, u*u*TITLE.from.z+2*u*k*mid.z+k*k*eye.z);
    _tq.setFromEuler(new THREE.Euler(P.pitch,P.yaw,0,'YXZ'));
    const look=k<.55?new THREE.Vector3().lerpVectors(TITLE.fromLook,eye,ease(k/.55)):eye.clone().add(new THREE.Vector3(-Math.sin(P.yaw),0,-Math.cos(P.yaw)).multiplyScalar(30));
    cam.up.set(0,1,0); cam.lookAt(look); if(k>.8) cam.quaternion.slerp(_tq,(k-.8)/.2);
    if(Math.abs(cam.fov-75)>.1){ cam.fov+=(75-cam.fov)*Math.min(1,dt*2); cam.updateProjectionMatrix(); }
    if(TITLE.swoop<=0){ TITLE.on=false; if(TITLE.jets) for(const j of TITLE.jets) j.root.visible=false; cam.fov=75; cam.updateProjectionMatrix();
      if(TITLE.help) setTimeout(function(){ toggleHelp(true); },200); TITLE.help=false;
      toastEl.textContent='Welcome to the island! Jets wait on the apron — press '+(TOUCH.on?'\u{1F6AA}':'R')+' beside one to fly'; toastEl.style.opacity=1;
      clearTimeout(toastTimer); toastTimer=setTimeout(function(){ toastEl.style.opacity=0; },6000); }
    return;
  }
  tod=TITLE.tod; SKY.ambT=Math.min(SKY.ambT,.1);
  TITLE.t+=dt;
  if(TITLE.t>=TSHOTS[TITLE.shot].d){ TITLE.t=0; TITLE.shot=(TITLE.shot+1)%TSHOTS.length; }
  const c=titleCam();
  cam.position.copy(c.p); cam.up.set(0,1,0); cam.lookAt(c.look);
  if(Math.abs(cam.fov-c.fov)>.05){ cam.fov=c.fov; cam.updateProjectionMatrix(); }
  P.pos.set(c.p.x,c.p.y-EYE,c.p.z); P.vel.set(0,0,0); P.fly=true;       // the world streams in around the camera
  // a pair of fighters screams past toward the sunrise
  if(!TITLE.jets){ TITLE.jets=[buildJet(0xa3adb7,0x949ea8),buildJet(0xb0b9c2,0x949ea8)]; for(const j of TITLE.jets){ scene.add(j.root); j.gear.visible=false; } }
  const s0=TSHOTS[0], on=TITLE.shot===0&&TITLE.t>4.5&&TITLE.t<12;
  TITLE.jets.forEach(function(j,i){
    j.root.visible=on; if(!on) return;
    const k=TITLE.t-4.5, sd=sunDirAt(TITLE.tod,_tv), fw=_tv2.set(sd.x,.06,sd.z).normalize();
    const start=s0.pos(0); j.root.position.set(start.x-fw.x*120+(i?14:-6),SEA+16+i*5+k*2,start.z-fw.z*120+(i?-10:6)).addScaledVector(fw,k*120);
    j.root.lookAt(j.root.position.clone().sub(fw)); j.root.rotateZ(Math.sin(k*.8+i)*.15);
    for(let n=0;n<j.flames.length;n++){ const f=j.flames[n]; f.visible=true; f.scale.z=(n%2?3.5:5)*(.9+Math.random()*.2); }
    if(Math.random()<.8) fx(PT.SMOKE,j.root.position.x-fw.x*9,j.root.position.y,j.root.position.z-fw.z*9,0,0,0,2.5,.5,2.2,1,1,1,.3,0,0,0);
  });
}
function titleToPlay(){
  if(!TITLE.on||TITLE.swoop>0) return;
  TITLE.from.copy(P.cam.position); TITLE.fromLook=titleCam().look;
  respawn(P); P.yaw=-Math.PI/2; P.pitch=-.05; P.fly=false;
  TITLE.swoop=3.4; tod=TITLE.tod+.004; document.body.classList.remove('titlemode');
}
