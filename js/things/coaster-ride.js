'use strict';
function makeCart(color,u0){
  const g=new THREE.Group();
  g.add(sculpt([loft('z',[[-1.25,.1,.05,.08,-.02,color],[-1.1,.36,.16,.2,0,color],[-.8,.5,.3,.26,.02,color,3],[-.4,.54,.36,.27,.02,color,4],[.5,.54,.4,.27,.02,color,4],[.75,.5,.4,.26,.02,color,4],[.82,.42,.34,.2,.02,color,4]],26)],SM.paint));
  g.add(sculpt([loft('z',[[-.35,.42,.02,.02,.4,0x14161a,4],[.6,.42,.02,.02,.44,0x14161a,4]],12),xf(prism(cham(.78,.16,.05),cham(.7,.1,.04),0,.5,0x2a1410),[0,.36,.62],[.14,0,0])],SM.leather));
  g.add(sculpt([tubeP([[-.42,.36,-.3],[-.4,.66,-.42],[.4,.66,-.42],[.42,.36,-.3]],.028,0xd0d5da,10,18)].concat(both([rod([.4,-.26,-.6],[.56,-.26,-.6],.13,0x22262a,16),rod([.4,-.26,.5],[.56,-.26,.5],.13,0x22262a,16)])),SM.steel));
  scene.add(g);
  const c={u:u0, v:0, riding:false, rider:null, mesh:g, air:null, clack:0,
           frameUp:new THREE.Vector3(0,1,0), frameRight:new THREE.Vector3(1,0,0), frameBack:new THREE.Vector3(0,0,1)};
  carts.push(c);
  return c;
}
const cart=makeCart(0x474c52, 0);        // player 1
const cart2=makeCart(0x7a3a8a, 0.018);   // player 2
function cartOf(pl){ for(const c of carts) if(c.rider===pl) return c; return null; }
function orientCart(c,p,f,roll){
  const back=f.t.clone().negate();
  let up=f.n.clone();
  if(roll) up.applyAxisAngle(f.t,roll);
  const right=new THREE.Vector3().crossVectors(up,back).normalize();
  up=new THREE.Vector3().crossVectors(back,right).normalize();
  c.mesh.position.copy(p).addScaledVector(f.n,.42);
  c.mesh.setRotationFromMatrix(new THREE.Matrix4().makeBasis(right,up,back));
  c.frameUp=up; c.frameRight=right; c.frameBack=back;
}
function seatRider(c,dt,air){
  const pl=c.rider, pos=c.mesh.position;
  pl.pos.set(pos.x,pos.y-.4,pos.z); pl.vel.set(0,0,0);
  pl.cam.position.copy(pos).addScaledVector(c.frameUp,.85);
  pl.cam.setRotationFromMatrix(new THREE.Matrix4().makeBasis(c.frameRight,c.frameUp,c.frameBack));
  pl.cam.rotateY(pl.yaw); pl.cam.rotateX(pl.pitch);
  const tFov=75+Math.max(0,(air?18:c.v)-8)*.85;
  if(Math.abs(pl.cam.fov-tFov)>.2){ pl.cam.fov+=(tFov-pl.cam.fov)*Math.min(1,6*dt); pl.cam.updateProjectionMatrix(); }
}
function rideToggle(pl){
  pl=pl||P;
  const mine=cartOf(pl);
  if(mine){
    mine.riding=false; mine.rider=null; mine.v=0; mine.air=null;
    const p=COASTER.curve.getPointAt(mine.u);
    pl.pos.set(p.x+1.8,p.y+.9,p.z); pl.vel.set(0,0,0);
    if(pl===P) toast('Hopped off!');
    setWind(0);
    return false;
  }
  let best=null,bd=6.5;
  for(const c of carts){
    if(c.rider) continue;
    const p=c.mesh.position, d=Math.hypot(p.x-pl.pos.x,p.z-pl.pos.z);
    if(d<bd&&Math.abs(p.y-pl.pos.y)<7){ bd=d; best=c; }
  }
  if(best){
    best.riding=true; best.rider=pl; best.v=4.0; best.air=null;
    toast(pl===P?'Riding! R to jump off':'P2 riding! X to jump off');
    sfx('ride');
    return true;
  }
  return false;
}
function updateCart(dt){
  for(const c of carts){
    if(c.air){                                    // flying over the jump gap
      c.air.t+=dt;
      c.air.vel.y-=22*dt;
      c.air.pos.addScaledVector(c.air.vel,dt);
      const land=COASTER.curve.getPointAt(c.air.u1);
      if(c.air.pos.distanceTo(land)<2.8 || (c.air.vel.y<0&&c.air.pos.y<=land.y) || c.air.t>3.2){
        c.u=c.air.u1;
        c.v=Math.max(7,Math.min(27,c.air.vel.length()));
        c.air=null;
        sfx('land'); shake=Math.max(shake,.55);
      }else{
        const back=c.air.vel.clone().normalize().negate();
        const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),back).normalize();
        const up=new THREE.Vector3().crossVectors(back,right).normalize();
        c.mesh.position.copy(c.air.pos);
        c.mesh.setRotationFromMatrix(new THREE.Matrix4().makeBasis(right,up,back));
        c.frameUp=up; c.frameRight=right; c.frameBack=back;
        if(c.rider) seatRider(c,dt,true);
        continue;
      }
    }
    if(c.riding&&playing){
      const f=frameAt(c.u);
      if(f.t.y>0.10&&c.v<5.0){                    // chain lift
        c.v=4.6;
        c.clack+=dt; if(c.clack>.26){ c.clack=0; sfx('clack'); }
      }else{
        c.v += (-21*f.t.y - .035*c.v)*dt;         // gravity along the track
        if(c.v<3.0) c.v=3.0;
        if(c.v>27) c.v=27;
      }
      const prevU=c.u;
      c.u=(c.u + c.v*dt/trackLen)%1;
      const g2=inGap(c.u);
      if(g2&&!inGap(prevU)){                      // launch off the end of the rails
        const f0=frameAt(g2.u0), p0=COASTER.curve.getPointAt(g2.u0);
        c.air={pos:p0.clone().addScaledVector(f0.n,.42),
               vel:f0.t.clone().multiplyScalar(Math.max(c.v,9)), u1:g2.u1, t:0};
        c.u=g2.u0;
        sfx('launch'); shake=Math.max(shake,.4);
        continue;
      }
    }
    const p=COASTER.curve.getPointAt(c.u), f=frameAt(c.u);
    const du=4/trackLen;
    const tN=COASTER.curve.getTangentAt((c.u+du)%1), tP=COASTER.curve.getTangentAt((c.u-du+1)%1);
    const lat=tN.clone().sub(tP).dot(f.b)/(2*du*trackLen);
    const roll=Math.max(-.45,Math.min(.45, c.v*c.v*lat*.05));
    orientCart(c,p,f,roll);
    if(c.rider) seatRider(c,dt,false);
  }
  let fastest=0, any=false;
  for(const c of carts) if(c.riding){ any=true; fastest=Math.max(fastest,c.air?18:c.v); }
  setWind(any?Math.max(0,(fastest-5)/26):0);
}
