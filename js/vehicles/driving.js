'use strict';
// ---------- controls ----------
function vin(pl){
  const o={fwd:0,side:0,boost:false,brake:false,fire:false,alt:false};
  if(pl===P){
    if(keys.KeyW) o.fwd+=1; if(keys.KeyS) o.fwd-=1; if(keys.KeyA) o.side-=1; if(keys.KeyD) o.side+=1;
    if(keys.Space||keys.ShiftLeft||keys.ShiftRight) o.boost=true; if(keys.ControlLeft||keys.KeyX) o.brake=true;
    if(TOUCH.on){ o.fwd-=TOUCH.fz; o.side+=TOUCH.fx; if(TOUCH.jump) o.boost=true; if(TOUCH.down) o.brake=true; }
  }
  o.fwd-=pl.input.fz; o.side+=pl.input.fx; if(pl.input.jump) o.boost=true;
  o.fire=pl.vfire>0; o.alt=pl.valt>0;
  o.fwd=Math.max(-1,Math.min(1,o.fwd)); o.side=Math.max(-1,Math.min(1,o.side));
  return o;
}

// ---------- flying ----------
const JET={thrust:19, ab:19, drag:.00125, stall:30, lift:42};
const _f=new THREE.Vector3(), _u=new THREE.Vector3(), _r=new THREE.Vector3(), _t=new THREE.Vector3(), _qi=new THREE.Quaternion(), _dq=new THREE.Quaternion(), _eu=new THREE.Euler();
function jetUpdate(v,dt){
  const pl=v.rider, inp=pl?vin(pl):null, q=v.q;
  _f.set(0,0,-1).applyQuaternion(q); _u.set(0,1,0).applyQuaternion(q); _r.set(1,0,0).applyQuaternion(q);
  if(inp){ v.thr=clamp01(v.thr+inp.fwd*dt*.6); v.ab=inp.boost&&v.thr>.15; }
  else{ v.ab=false; if(!v.ground) v.thr=Math.max(0,v.thr-dt*.04); }
  const onDeck=v.ground&&Math.abs(v.pos.y-(CV.deck+1+JET_GEAR))<.6&&(function(){ const uv=carrierLocal(v.pos.x,v.pos.z); return carrierDeck(uv[0],uv[1]); })();
  let acc=v.thr*JET.thrust+(v.ab?JET.ab:0)-JET.drag*v.speed*v.speed-9.8*_f.y;
  if(v.ground){
    acc-=1.5; if(inp&&(inp.brake||(inp.fwd<0&&v.thr<.01))) acc-=26;
    if(onDeck){ const uv=carrierLocal(v.pos.x,v.pos.z); if(v.thr>.8&&uv[0]>30&&Math.abs(Math.abs(uv[1])-5)<3){ acc+=48; if(!v.cat){ v.cat=1; sfx('launch'); } } if(v.thr<.25&&v.speed>8) acc-=22; }
  }else v.cat=0;
  if(!inp&&v.ground) acc=Math.min(acc,-6*Math.sign(v.speed));
  v.speed=Math.max(0,v.speed+acc*dt);
  const auth=clamp01((v.speed-10)/38);
  let pR=0, yR=0, rR=0, pe=0, ye=0;
  const bank=Math.atan2(-_r.y,_u.y);
  if(inp){
    _t.copy(lookDir(pl)).applyQuaternion(_qi.copy(q).invert());
    pe=Math.atan2(_t.y,-_t.z); ye=Math.atan2(_t.x,-_t.z);
    const off=Math.acos(Math.max(-1,Math.min(1,-_t.z)));
    const wantBank=Math.max(-1.35,Math.min(1.35,ye*2.4))*smooth01(off/.3);
    rR=Math.abs(inp.side)>.1?inp.side*3.4:Math.max(-2.6,Math.min(2.6,(wantBank-bank)*3.2));
    pR=Math.max(-1.7,Math.min(1.7,pe*3.2)); yR=Math.max(-.7,Math.min(.7,ye*1.4));
  }else rR=Math.max(-1,Math.min(1,-bank*1.5));
  v.pR=pR*auth;
  if(v.ground){
    yR=inp?Math.max(-1,Math.min(1,ye*1.8))*Math.min(1,.3+v.speed/18):0;
    pR=(v.speed>JET.lift&&pe>.04)?Math.min(.8,pe*2):0;
    _eu.set(pR*dt,-yR*dt,0,'XYZ'); _dq.setFromEuler(_eu); q.multiply(_dq);
    _f.set(0,0,-1).applyQuaternion(q);                       // wheels keep the wings level and the nose up or flat
    const hy=Math.atan2(-_f.x,-_f.z), pitch=Math.max(0,Math.asin(Math.max(-1,Math.min(1,_f.y))));
    q.setFromEuler(_eu.set(pitch,hy,0,'YXZ'));
  }else{
    _eu.set(pR*auth*dt,-yR*auth*dt,-rR*Math.max(auth,.35)*dt,'XYZ'); _dq.setFromEuler(_eu); q.multiply(_dq).normalize();
  }
  _f.set(0,0,-1).applyQuaternion(q); _u.set(0,1,0).applyQuaternion(q); _r.set(1,0,0).applyQuaternion(q);
  if(!v.ground){ if(v.speed<JET.stall) v.sink+=9.8*(1-v.speed/JET.stall)*dt; else v.sink*=Math.exp(-dt*1.5); } else v.sink=0;
  v.vel.copy(_f).multiplyScalar(v.speed); v.vel.y-=v.sink;
  v.pos.addScaledVector(v.vel,dt);
  // wheels, water and anything solid in the way
  const gy=surfaceY(v.pos.x,v.pos.z,v.pos.y), bottom=v.pos.y-JET_GEAR;
  if(bottom<=gy){
    const watery=waterAt(v.pos.x,gy-.5,v.pos.z);
    if(watery){ splash(v.pos.x,gy,v.pos.z,3); vehCrash(v,'ditched in the sea!'); return; }
    if(Math.abs(Math.atan2(-_r.y,_u.y))<.45&&Math.asin(Math.max(-1,Math.min(1,_f.y)))>-.3&&v.vel.y>-11&&v.pos.y-gy<JET_GEAR+1.5){
      if(!v.ground&&v.vel.y<-3){ sfx('land'); if(pl===P) shake=Math.max(shake,.4); }
      v.ground=true; v.pos.y=gy+JET_GEAR;
    }else{ vehCrash(v,'crashed!'); return; }
  }else if(v.ground){ if(bottom>gy+.8||v.vel.y>.4) v.ground=false; else v.pos.y=gy+JET_GEAR; }
  if(v.speed>3){
    for(const pt of [[0,0,-9],[6,0,2.5],[-6,0,2.5],[0,2.6,7]]){
      const x=v.pos.x+_r.x*pt[0]+_u.x*pt[1]+_f.x*-pt[2], y=v.pos.y+_r.y*pt[0]+_u.y*pt[1]+_f.y*-pt[2], z=v.pos.z+_r.z*pt[0]+_u.z*pt[1]+_f.z*-pt[2];
      if(solidAt(x,y,z)&&!(v.ground&&y<v.pos.y-1)){ vehCrash(v,'crashed!'); return; }
    }
  }
  if(v.pos.y>900){ v.pos.y=900; }
  // looks: gear up in the air, afterburner flames, vapour off the wingtips in hard turns
  v.m.gear.visible=v.ground||v.pos.y-gy<14;
  const fl=v.thr>.05?.6+v.thr*2.2+(v.ab?4.5:0):0;
  for(let i=0;i<v.m.flames.length;i++){ const f=v.m.flames[i]; f.visible=fl>0; f.scale.z=fl*(i%2?.7:1)*(.9+Math.random()*.2); f.material.opacity=v.ab?.95:.55; }
  if(v.ab) requestLight(v.pos.x+_f.x*-10,v.pos.y,v.pos.z+_f.z*-10,1,.55,.25,3,24);
  if(!v.ground&&v.speed>70&&Math.abs(v.pR)>.5&&Math.random()<.9)
    for(const s of [-1,1]) fx(PT.SMOKE,v.pos.x+_r.x*s*6.3,v.pos.y+_r.y*s*6.3,v.pos.z+_r.z*s*6.3,0,0,0,.9,.25,1.2,1,1,1,.35,0,0,0);
  if(!v.boomed&&v.speed>158){ v.boomed=1; sfx('boom'); if(pl===P){ shake=Math.max(shake,.5); toast('SONIC BOOM!'); }
    for(let i=0;i<24;i++){ const a=i/24*6.283; fx(PT.SMOKE,v.pos.x+_u.x*Math.cos(a)*4+_r.x*Math.sin(a)*4,v.pos.y+_u.y*Math.cos(a)*4+_r.y*Math.sin(a)*4,v.pos.z+_u.z*Math.cos(a)*4+_r.z*Math.sin(a)*4,0,0,0,.6,1,2.5,1,1,1,.5,0,0,0); } }
  if(v.speed<140) v.boomed=0;
  // weapons
  v.cool-=dt; v.cool2-=dt; v.cool3-=dt;
  if(inp&&inp.fire&&v.cool<=0){ v.cool=.06; v.gun^=1;
    const mz=_t.copy(v.pos).addScaledVector(_r,v.gun?1.2:-1.2).addScaledVector(_f,7).addScaledVector(_u,.2);
    const ap=aimPoint(pl,900,new THREE.Vector3()), dir=ap.sub(mz).normalize();
    if(dir.dot(_f)<.97) dir.copy(_f);
    launchShot('cannon',mz,dir,520,v.vel,1.6); }
  if(inp&&inp.alt&&v.cool2<=0){ v.cool2=.55; v.gun2=(v.gun2||0)^1;
    const mz=_t.copy(v.pos).addScaledVector(_r,v.gun2?3:-3).addScaledVector(_u,-.8);
    const sh=launchShot('missile',mz,_f,20,v.vel,7); sh.vmax=v.speed+260; sh.age=0; }
  if(pl&&pl.vbomb&&v.cool3<=0&&!v.ground){ v.cool3=.3; pl.vbomb=false;
    launchShot('bomb',_t.copy(v.pos).addScaledVector(_u,-1.6),_f,0,v.vel,12); }
}

// ---------- sailing ----------
function shipBlocked(v,x,z,yaw){
  const S=v.spec, fx=-Math.sin(yaw), fz=-Math.cos(yaw), rx=-fz, rz=fx, L=S.len/2-1, Bm=S.beam/2;
  for(const p of [[L,0],[-L,0],[L*.6,Bm],[L*.6,-Bm],[-L*.6,Bm],[-L*.6,-Bm],[0,Bm],[0,-Bm]]){
    const px2=x+fx*p[0]+rx*p[1], pz=z+fz*p[0]+rz*p[1];
    if(heightAt(Math.floor(px2),Math.floor(pz))>SEA-S.draft) return true;
    if(solidAt(px2,SEA,pz)||solidAt(px2,SEA+1,pz)) return true;
  }
  return false;
}
function shipUpdate(v,dt){
  const S=v.spec, pl=v.rider, inp=pl?vin(pl):null;
  if(inp){ v.thr=Math.max(-.4,Math.min(1,v.thr+inp.fwd*dt*.5)); if(inp.brake) v.thr*=Math.exp(-dt*3); v.rud=inp.side; }
  else{ v.rud=0; v.thr*=Math.exp(-dt*.3); }
  const flank=inp&&inp.boost?1.3:1;
  v.speed+=(v.thr*S.max*flank-v.speed)*Math.min(1,S.acc*dt);
  const turn=v.rud*S.turn*Math.max(.18,Math.min(1,Math.abs(v.speed)/(S.max*.35)))*(v.speed<-.5?-1:1);
  const ny=v.yaw-turn*dt, nx=v.pos.x-Math.sin(ny)*v.speed*dt, nz=v.pos.z-Math.cos(ny)*v.speed*dt;
  if(shipBlocked(v,nx,nz,ny)){ if(Math.abs(v.speed)>2){ sfx('land'); if(pl===P) shake=Math.max(shake,.3); } v.speed*=-.25; v.thr*=.3; }
  else{ v.pos.x=nx; v.pos.z=nz; v.yaw=ny; }
  v.t+=dt;
  const k=1/(.5+S.len/40), sp=v.speed/S.max;
  v.pitchA=Math.sin(v.t*1.1+v.ph)*.03*k+(S.planing?sp*.08:sp*.01);
  v.rollA=Math.sin(v.t*.75+v.ph*2)*.035*k+v.rud*sp*(S.planing?.18:.05);
  v.pos.y=SEA+.875+S.float+Math.sin(v.t*1.4+v.ph)*.2*k-(S.planing?0:0);
  v.q.setFromEuler(_eu.set(v.pitchA,v.yaw,-v.rollA,'YXZ'));
  v.vel.set(-Math.sin(v.yaw)*v.speed,0,-Math.cos(v.yaw)*v.speed);
  // wake, bow spray and foam
  v.wakeT-=dt;
  if(Math.abs(v.speed)>2&&v.wakeT<=0){
    v.wakeT=.05;
    const fx2=-Math.sin(v.yaw), fz2=-Math.cos(v.yaw), L=S.len/2, a=Math.abs(sp);
    for(let i=0;i<2;i++) fx(PT.SPLASH,v.pos.x-fx2*L+rs()*S.beam*.6,SEA+.95,v.pos.z-fz2*L+rs()*S.beam*.6,rs()*2,.3,rs()*2,2.5+Math.random()*2,.6,2.4+S.beam*.3,.95,.97,1,.45*a,.4,0,0);
    if(a>.35) fx(PT.SPLASH,v.pos.x+fx2*L*.92+rs(),SEA+1.3,v.pos.z+fz2*L*.92+rs(),rs()*4+fx2*3,2.5+Math.random()*3*a,rs()*4+fz2*3,.7,.2,.7,.95,.97,1,.7,.3,-12,0);
    if(Math.random()<.25) addRipple(v.pos.x-fx2*L,v.pos.z-fz2*L,.6+a);
  }
  if(v.kind==='battleship'||v.kind==='destroyer'){ if(Math.random()<dt*6){ const fp=new THREE.Vector3(0,v.kind==='battleship'?8:6,v.kind==='battleship'?4:3).applyQuaternion(v.q).add(v.pos);
    fx(PT.SMOKE,fp.x,fp.y,fp.z,rs()+v.vel.x*.2,1.5,rs()+v.vel.z*.2,4,1,4,.3,.3,.32,.35,.2,.5,0); } }
  // guns follow the crosshair
  if(pl){
    aimPoint(pl,1400,v.aim);
    v.cool-=dt; v.cool2-=dt;
    for(const t of v.m.turrets){
      t.g.updateMatrixWorld(); const tp=_t.setFromMatrixPosition(t.g.matrixWorld);
      const dx=v.aim.x-tp.x, dz=v.aim.z-tp.z, dist=Math.hypot(dx,dz);
      let want=Math.atan2(-dx,-dz)-v.yaw-(t.base||0); want=Math.atan2(Math.sin(want),Math.cos(want));
      const lim=v.kind==='patrol'?3.2:2.5; want=Math.max(-lim,Math.min(lim,want));
      const cur=t.g.rotation.y-(t.base||0), rate=v.kind==='patrol'?4:(v.kind==='destroyer'?1.4:.7);
      const nyaw=cur+Math.max(-rate*dt,Math.min(rate*dt,want-cur)); t.g.rotation.y=nyaw+(t.base||0);
      const spd=S.shell||120, h=v.aim.y-tp.y, g2=9.8, d2=Math.max(1,dist);
      const disc=spd*spd*spd*spd-g2*(g2*d2*d2+2*h*spd*spd);
      const el=v.kind==='patrol'?Math.atan2(h,d2):(disc>0?Math.atan((spd*spd-Math.sqrt(disc))/(g2*d2)):.7);
      t.bar.rotation.x+=(Math.max(-.1,Math.min(.75,el))-t.bar.rotation.x)*Math.min(1,dt*4);
      t.ready=Math.abs(want-nyaw)<.05;
    }
    if(inp.fire&&v.cool<=0){
      if(v.kind==='patrol'){ v.cool=.08; const t=v.m.turrets[0]; t.bar.updateMatrixWorld();
        const mz=new THREE.Vector3(0,0,-2).applyMatrix4(t.bar.matrixWorld), dir=v.aim.clone().sub(mz).normalize(); launchShot('bullet',mz,dir,130,v.vel,2.5); }
      else{ v.cool=S.reload; let any=false;
        v.m.turrets.forEach(function(t,ti){ if(!t.ready) return; any=true; t.bar.updateMatrixWorld();
          for(let b=0;b<t.muzzles;b++){ const x=(b-(t.muzzles-1)/2)*(t.w*.27);
            const mz=new THREE.Vector3(x,0,-t.len-.4).applyMatrix4(t.bar.matrixWorld), dir=new THREE.Vector3(0,0,-1).transformDirection(t.bar.matrixWorld);
            later(ti*.14+b*.07,function(){ if(v.dead) return; launchShot('shell',mz,dir,S.shell,v.vel,9); addFlash(mz.x,mz.y,mz.z,6,40,.12);
              for(let i=0;i<8;i++) fx(PT.SMOKE,mz.x+dir.x*2,mz.y,mz.z+dir.z*2,dir.x*8+rs()*3,dir.y*8+rs()*2,dir.z*8+rs()*3,2.5,1.5,6,.5,.48,.45,.55,.6,.3,0);
              fx(PT.FLASH,mz.x+dir.x*2,mz.y+dir.y*2,mz.z+dir.z*2,0,0,0,.15,4,8,1,.8,.5,1,0,0,0); }); }
        });
        if(any){ sfx(v.kind==='battleship'?'bigGun':'cannon'); if(pl===P) shake=Math.max(shake,v.kind==='battleship'?.9:.4); } else v.cool=.1; }
    }
    if(inp.alt&&v.cool2<=0){
      const up=new THREE.Vector3(0,v.kind==='patrol'?1.6:3,0).applyQuaternion(v.q).add(v.pos), dir=v.aim.clone().sub(up).normalize();
      if(v.kind==='battleship'){ v.cool2=.09; const side=new THREE.Vector3(Math.sign(new THREE.Vector3(1,0,0).applyQuaternion(v.q).dot(dir))*3.4,3.3,-1).applyQuaternion(v.q).add(v.pos);
        launchShot('bullet',side,v.aim.clone().sub(side).normalize(),140,v.vel,3); }
      else if(v.kind==='destroyer'){ v.cool2=.8; const vls=new THREE.Vector3(0,2.6,-9.5).applyQuaternion(v.q).add(v.pos);
        const sh=launchShot('missile',vls,new THREE.Vector3(0,1,0),30,v.vel,10); sh.vmax=240; sh.age=0; sh.goal=v.aim.clone(); }
      else { v.cool2=.35; launchShot('rocket',up,dir,60,v.vel,6); }
    }
  }
}

// ---------- every frame ----------
const LATER=[];                                           // things to do a moment from now, on game time
function later(t,fn){ LATER.push({t:t,fn:fn}); }
let vehHintT=0;
function updateVehicles(dt){
  for(let i=LATER.length-1;i>=0;i--){ const l=LATER[i]; l.t-=dt; if(l.t<=0){ LATER.splice(i,1); l.fn(); } }
  for(const pl of [P,P2]){ if(pl.vfire>0) pl.vfire-=dt; if(pl.valt>0) pl.valt-=dt; }
  for(const v of VEH){
    if(v.dead){ v.respawnT-=dt; if(v.respawnT<=0) respawnVeh(v); continue; }
    if(v.kind==='jet'){ if(v.rider||!v.ground||v.speed>0) jetUpdate(v,dt); }
    else if(v.rider||Math.abs(v.speed)>.05||Math.hypot(v.pos.x-P.pos.x,v.pos.z-P.pos.z)<500) shipUpdate(v,dt);
    if(v.dead) continue;
    syncVeh(v);
    if(v.rider) seatVeh(v.rider,v,dt);
    if(v.snd) vehSoundTick(v);
  }
  for(const r of RADARS) r.rotation.y+=dt*1.6;
  // a nudge when you walk up to something you can drive
  vehHintT-=dt;
  if(vehHintT<=0&&playing&&!vehOf(P)&&!P.dead){ vehHintT=1.2; const v=nearVeh(P);
    rideIcon(!!v);
    if(v&&v!==VEH.lastHint){ VEH.lastHint=v; toast((TOUCH.on?'Tap \u{1F6AA} to ':'Press R to ')+(v.kind==='jet'?'fly ':'take the helm of ')+v.name); }
    if(!v) VEH.lastHint=null; }
}
function seatVeh(pl,v,dt){
  pl.pos.set(v.pos.x,v.pos.y-1,v.pos.z); pl.vel.set(0,0,0);
  const cam=pl.cam, T=lookDir(pl);
  let fov=75;
  if(v.kind==='jet'){
    if(pl.vcam){ _f.set(0,1.25,-4.3).applyQuaternion(v.q); cam.position.copy(v.pos).add(_f); cam.quaternion.copy(v.q); cam.rotateY(0); }
    else{ const d=21+v.speed*.04; cam.position.set(v.pos.x-T.x*d,v.pos.y-T.y*d+4.4,v.pos.z-T.z*d);
      cam.rotation.set(0,0,0); cam.rotateY(pl.yaw); cam.rotateX(pl.pitch); }
    fov=75+Math.min(14,v.speed*.075)+(v.ab?5:0);
  }else{
    const S=v.spec, d=S.len*.75+10, hgt=S.len*.16+4;
    cam.position.set(v.pos.x-T.x*d,v.pos.y+hgt-T.y*d*.6,v.pos.z-T.z*d);
    if(cam.position.y<SEA+2) cam.position.y=SEA+2;
    cam.rotation.set(0,0,0); cam.rotateY(pl.yaw); cam.rotateX(pl.pitch);
  }
  if(!(v.kind==='jet'&&pl.vcam)){                             // don't let the camera sink into a cliff or a carrier's tower
    const fx2=v.pos.x, fy=v.pos.y+(v.kind==='jet'?2:v.spec.len*.12+2), fz=v.pos.z, dx=cam.position.x-fx2, dy=cam.position.y-fy, dz=cam.position.z-fz, L=Math.hypot(dx,dy,dz);
    for(let t=4;t<L;t+=1.5){ if(solidAt(fx2+dx*t/L,fy+dy*t/L,fz+dz*t/L)){ const k=Math.max(3,t-1.5)/L; cam.position.set(fx2+dx*k,fy+dy*k,fz+dz*k); break; } }
  }
  { const sy=surfaceY(cam.position.x,cam.position.z,cam.position.y+.5); if(cam.position.y<sy+1.2) cam.position.y=sy+1.2; }
  if(Math.abs(cam.fov-fov)>.2){ cam.fov+=(fov-cam.fov)*Math.min(1,4*dt); cam.updateProjectionMatrix(); }
  if(pl===P&&frame%3===0){
    const gy=v.kind==='jet'?surfaceY(v.pos.x,v.pos.z,v.pos.y):SEA;
    const kmh=Math.round(Math.abs(v.speed)*3.6), alt=Math.max(0,Math.round(v.pos.y-JET_GEAR-Math.max(SEA,gy)));
    vhudEl.innerHTML='<div class="vn">'+v.name+'</div><div>'+kmh+' km/h'+(v.kind==='jet'?' &nbsp;ALT '+alt+' m':'')+'</div>'+
      '<div class="vt"><i style="width:'+Math.round(Math.abs(v.thr)*100)+'%;'+(v.thr<0?'background:#f84':'')+'"></i></div>'+
      '<div>'+(v.kind==='jet'?(v.ab?'AFTERBURNER':(v.ground?(v.speed<1?'PARKED':'ROLLING'):'THROTTLE '+Math.round(v.thr*100)+'%')):(v.thr<0?'ASTERN':'AHEAD '+Math.round(v.thr*100)+'%'))+
      ' &nbsp;HULL '+Math.max(0,Math.round(v.hp/v.maxhp*100))+'%</div>'+
      '<div class="vk">'+(TOUCH.on?VHINT_T[v.kind]:VHINT[v.kind])+'</div>';
  }
  if(pl===P){
    if(v.kind==='jet'&&!pl.vcam){
      _t.copy(v.pos).addScaledVector(_f.set(0,0,-1).applyQuaternion(v.q),400).project(cam);
      if(_t.z<1){ vnoseEl.style.display='block'; vnoseEl.style.left=((_t.x*.5+.5)*100)+'%'; vnoseEl.style.top=((-_t.y*.5+.5)*100)+'%'; } else vnoseEl.style.display='none';
    }else vnoseEl.style.display='none';
  }
}
const VHINT={jet:'W/S throttle &middot; mouse steer &middot; A/D roll &middot; SPACE afterburner &middot; CLICK guns &middot; RIGHT-CLICK missiles &middot; B bombs &middot; F cockpit &middot; R eject',
  battleship:'W/S throttle &middot; A/D rudder &middot; mouse aims the 9 big guns &middot; CLICK fire &middot; RIGHT-CLICK side guns &middot; SPACE flank speed &middot; R leave',
  destroyer:'W/S throttle &middot; A/D rudder &middot; mouse aims &middot; CLICK gun &middot; RIGHT-CLICK missile &middot; SPACE flank speed &middot; R leave',
  patrol:'W/S throttle &middot; A/D steer &middot; mouse aims &middot; CLICK machine gun &middot; RIGHT-CLICK rockets &middot; SPACE flank speed &middot; R leave'};
const VHINT_T={jet:'stick: throttle &amp; roll &middot; drag to steer &middot; &#128682; eject', battleship:'stick: throttle &amp; rudder &middot; drag to aim &middot; &#128682; leave',
  destroyer:'stick: throttle &amp; rudder &middot; drag to aim &middot; &#128682; leave', patrol:'stick: throttle &amp; steer &middot; drag to aim &middot; &#128682; leave'};

// ---------- shots from vehicles ----------
const vshotGeo={cannon:fuse([rod([0,0,-1.6],[0,0,1.6],.05,0xffffff,6,.02)]), shell:fuse([loft('z',[[-.8,.01,.01,.01,0,0xffffff],[-.4,.16,.16,.16,0,0xffffff],[.1,.2,.2,.2,0,0xffffff],[.8,.2,.2,.2,0,0xffffff]],12)]),
  missile:fuse(missileModel(2.7,.13,0xe8ebee)), bomb:fuse([loft('z',[[-1.1,.01,.01,.01,0,0x4c5a3c],[-.85,.17,.17,.17,0,0x4c5a3c],[-.4,.29,.29,.29,0,0x4c5a3c],[.1,.29,.29,.29,0,0x4c5a3c],[.7,.13,.13,.13,0,0x4c5a3c],[1.1,.09,.09,.09,0,0x4c5a3c]],18)].concat([.785,2.356,3.927,5.498].map(function(a){ return xf(foil([[.08,0,.55,.6,.02],[.36,0,.75,.38,.012]],0x4c5a3c),[0,0,0],[0,0,a]); })))};
for(const k in vshotGeo) vshotGeo[k].rotateY(Math.PI);    // lookAt points +Z down range
const vshotMat={cannon:new THREE.MeshBasicMaterial({color:new THREE.Color(6,4.5,1.6)}), shell:new THREE.MeshBasicMaterial({color:new THREE.Color(5,3,1.2)}),
  missile:SM.paint, bomb:SM.paint};
function launchShot(kind,from,dir,speed,carry,life){
  const m=vshotGeo[kind]?new THREE.Mesh(vshotGeo[kind],vshotMat[kind]):shotMesh(kind); m.position.copy(from); m.lookAt(_mbV.copy(from).add(dir)); scene.add(m);
  const v=dir.clone().multiplyScalar(speed); if(carry) v.add(carry);
  const sh={m:m, v:v, kind:kind, life:life||4, grav:kind==='bomb'||kind==='shell'?9.8:(kind==='rocket'?1.2:0)};
  shots.push(sh);
  if(kind==='cannon'){ if(Math.random()<.5) sfx('cannon'); }
  else if(kind==='missile') sfx('missile');
  else if(kind==='bomb') sfx('bombDrop');
  else if(kind==='bullet') sfx('shoot');
  else if(kind==='rocket') sfx('launch');
  return sh;
}
const SHOT_BOOM={rocket:[4,1], shell:[6,1.5], missile:[5,1.3], bomb:[7,1.9]};
function shotBoom(sh,p){ const b=SHOT_BOOM[sh.kind]; explode(p.x,p.y,p.z,b[0],b[1]); }
// fast rounds test the world without forcing far-off chunks to be generated
const VFAST={cannon:1,shell:1,missile:1,bomb:1};
function shotWater(sh,p){ return VFAST[sh.kind]?waterAt(p.x,p.y,p.z)||(peekB(p.x,p.y,p.z)<0&&p.y<SEA+.9):WATERY[getBlock(Math.floor(p.x),Math.floor(p.y),Math.floor(p.z))]; }
function shotSolid(sh,p){ return VFAST[sh.kind]?solidAt(p.x,p.y,p.z):isSolid(Math.floor(p.x),Math.floor(p.y),Math.floor(p.z)); }
function cannonImpact(p){
  for(let i=0;i<5;i++) fx(PT.SPARK,p.x,p.y,p.z,rs()*8,Math.random()*6,rs()*8,.3+Math.random()*.3,.08,.02,3,2,.6,1,.5,-14,0);
  fx(PT.DUST,p.x,p.y,p.z,rs(),1,rs(),1.2,.4,1.6,.5,.45,.4,.5,1,.2,0);
  const x=Math.floor(p.x), y=Math.floor(p.y), z=Math.floor(p.z), b=getBlock(x,y,z);
  if(b!==B.AIR&&b!==B.BEDROCK&&!WATERY[b]&&Math.random()<.18){ if(b===B.TNT||b===B.NUKE) primeTNT(x,y,z); else setBlock(x,y,z,B.AIR); }
}
// steering for missiles in flight: chase a boss if one is ahead, otherwise fly to the point they were aimed at
function steerMissile(sh,dt){
  sh.age=(sh.age||0)+dt;
  const p=sh.m.position, sp=Math.min(sh.vmax||220,sh.v.length()+dt*140), dir=sh.v.clone().normalize();
  const tg=sh.age>.25?(missileTarget(p,dir)||sh.goal):null;
  if(tg){ const want=tg.clone().sub(p).normalize(); dir.lerp(want,Math.min(1,dt*(sh.goal&&!missileTarget(p,dir)?2.2:4))).normalize(); }
  sh.v.copy(dir).multiplyScalar(sp); sh.m.lookAt(_mbV.copy(p).add(dir));
}

// ---------- engine sound ----------
function vehSound(v,on){
  const A=AC; if(!A||!master) return;
  if(on&&!v.snd){
    const src=A.createBufferSource(); src.buffer=noiseB; src.loop=true;
    const f=A.createBiquadFilter(); f.type=v.kind==='jet'?'bandpass':'lowpass'; f.frequency.value=400; f.Q.value=v.kind==='jet'?.8:.5;
    const g=A.createGain(); g.gain.value=0;
    const o=A.createOscillator(); o.type='sawtooth'; o.frequency.value=60; const og=A.createGain(); og.gain.value=0; const of=A.createBiquadFilter(); of.type='lowpass'; of.frequency.value=300;
    src.connect(f); f.connect(g); g.connect(master); o.connect(of); of.connect(og); og.connect(master); src.start(); o.start();
    v.snd={src:src,f:f,g:g,o:o,og:og};
  }else if(!on&&v.snd){ const s=v.snd; v.snd=null; try{ s.g.gain.setTargetAtTime(0,A.currentTime,.2); s.og.gain.setTargetAtTime(0,A.currentTime,.2); s.src.stop(A.currentTime+.8); s.o.stop(A.currentTime+.8); }catch(e){} }
}
function vehSoundTick(v){
  const A=AC, s=v.snd; if(!A||!s) return; const t=A.currentTime;
  if(v.kind==='jet'){ const k=v.thr+(v.ab?.8:0);
    s.f.frequency.setTargetAtTime(500+k*1500,t,.15); s.g.gain.setTargetAtTime(.05+k*.16,t,.15);
    s.o.frequency.setTargetAtTime(70+k*90,t,.15); s.og.gain.setTargetAtTime(.02+k*.05,t,.15); }
  else{ const k=Math.abs(v.speed)/v.spec.max;
    s.f.frequency.setTargetAtTime(160+k*500,t,.3); s.g.gain.setTargetAtTime(.04+k*.12,t,.3);
    s.o.frequency.setTargetAtTime((v.kind==='patrol'?70:38)+k*40,t,.3); s.og.gain.setTargetAtTime(.04+k*.05,t,.3); }
}
