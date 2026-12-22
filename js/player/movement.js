'use strict';
/* ============================== PLAYER ============================== */
const HALF=.3, PH=1.8, EYE=1.62, EPS=.001;
const SPAWNY=heightAt(Math.floor(SPAWN.x),Math.floor(SPAWN.z))+2;
function makePlayer(n){
  return { n:n,
    pos:new THREE.Vector3(SPAWN.x+(n===2?2:0), SPAWNY, SPAWN.z),
    vel:new THREE.Vector3(),
    yaw:0, pitch:0, onGround:false, fly:false, inWater:false,
    hp:20, dead:false, hurtCool:0, regenT:0, fireCool:0, placeCool:0, mineCool:0,
    bobT:0, bobAmt:0, swing:0, lastJump:0,
    hotbar:[IT.SWORD,IT.BOW,IT.RIFLE,IT.ROCKET,B.TNT,B.TNT1K,B.NUKE,B.STONE,B.PLANK],
    selSlot:0,
    cam:new THREE.PerspectiveCamera(75, 1, .1, 2400),
    hand:null, avatar:null,
    input:{fx:0,fz:0,jump:false,sprint:false,src:'keyboard'} };
}
const keys={};
let lastSpace=0;

function collideAxis(pl,axis){
  const x0=Math.floor(pl.pos.x-HALF), x1=Math.floor(pl.pos.x+HALF-EPS);
  const y0=Math.floor(pl.pos.y),      y1=Math.floor(pl.pos.y+PH-EPS);
  const z0=Math.floor(pl.pos.z-HALF), z1=Math.floor(pl.pos.z+HALF-EPS);
  for(let bx=x0;bx<=x1;bx++)for(let by=y0;by<=y1;by++)for(let bz=z0;bz<=z1;bz++){
    const b=getBlock(bx,by,bz);
    if(b===B.AIR||!DEFS[b].solid) continue;
    if(axis===1){
      if(pl.vel.y<=0){ pl.pos.y=by+1; pl.onGround=true; } else { pl.pos.y=by-PH-EPS; }
      pl.vel.y=0;
    }else if(axis===0){
      pl.pos.x = pl.vel.x>0 ? bx-HALF-EPS : bx+1+HALF+EPS; pl.vel.x=0;
    }else{
      pl.pos.z = pl.vel.z>0 ? bz-HALF-EPS : bz+1+HALF+EPS; pl.vel.z=0;
    }
    return;
  }
}

function step(pl,dt){
  if(arguments.length===1){ dt=pl; pl=P; }      // back-compat
  dt=Math.min(dt,.05);
  const IN=pl.input;
  let fx=IN.fx, fz=IN.fz;
  if(pl===P){                                    // player 1 also reads the keyboard and the touch stick
    if(keys.KeyW)fz-=1; if(keys.KeyS)fz+=1; if(keys.KeyA)fx-=1; if(keys.KeyD)fx+=1;
    if(TOUCH.on){ fx+=TOUCH.fx; fz+=TOUCH.fz; }
  }
  const len=Math.max(1,Math.hypot(fx,fz)); fx/=len; fz/=len;
  const sin=Math.sin(pl.yaw), cos=Math.cos(pl.yaw);
  const wx=fx*cos + fz*sin, wz=-fx*sin + fz*cos;
  const sprint=IN.sprint||(pl===P&&(keys.ShiftLeft||keys.ShiftRight||((pl.fly||pl.inWater)?TOUCH.down:TOUCH.sprint)));
  const jump=IN.jump||(pl===P&&(keys.Space||TOUCH.jump));
  let speed=pl.fly?14:(sprint?5.6:4.3);
  const wasWater=pl.inWater;
  pl.inWater=!!WATERY[getBlock(Math.floor(pl.pos.x),Math.floor(pl.pos.y+.4),Math.floor(pl.pos.z))];
  const feetB=getBlock(Math.floor(pl.pos.x),Math.floor(pl.pos.y+.2),Math.floor(pl.pos.z)), headB=getBlock(Math.floor(pl.pos.x),Math.floor(pl.pos.y+1.4),Math.floor(pl.pos.z));
  pl.inLava=feetB===B.LAVA||headB===B.LAVA;
  if(pl.inLava){ pl.burn=Math.max(pl.burn||0,4); damage(4,pl); }
  else if(feetB===B.FIRE||headB===B.FIRE){ pl.burn=Math.max(pl.burn||0,3); damage(1,pl); }
  if(pl.inWater) pl.burn=0;
  if(pl.burn>0){ pl.burn-=dt; pl.burnT=(pl.burnT||0)-dt; if(pl.burnT<=0){ pl.burnT=.8; damage(1,pl); } }
  if(pl.inWater&&!pl.fly) speed*=.55;
  if(pl.inLava&&!pl.fly) speed*=.4;
  const acc=pl.fly?60:(pl.onGround?50:14);
  let curX=0, curZ=0;                            // running water carries you along, waterfalls push you under
  if(pl.inWater&&!pl.fly){ const f=waterFlowAt(Math.floor(pl.pos.x),Math.floor(pl.pos.y+.4),Math.floor(pl.pos.z)); curX=f[0]; curZ=f[1]; if(f[2]) pl.vel.y-=14*dt; }
  pl.vel.x += (wx*speed+curX-pl.vel.x)*Math.min(1,acc*dt);
  pl.vel.z += (wz*speed+curZ-pl.vel.z)*Math.min(1,acc*dt);
  if(pl.fly){
    const up=(jump?1:0)-(sprint?1:0);
    pl.vel.y += (up*10-pl.vel.y)*Math.min(1,40*dt);
  }else if(pl.inLava){
    pl.vel.y -= 10*dt;
    if(pl.vel.y<-3.2) pl.vel.y=-3.2;
    if(jump) pl.vel.y=4.2;
  }else if(pl.inWater){                          // water holds you up: you bob at the surface unless you dive (sprint / DOWN)
    const eyeWet=WATERY[getBlock(Math.floor(pl.pos.x),Math.floor(pl.pos.y+1.5),Math.floor(pl.pos.z))];
    const target=jump?4.2:(sprint?-3.4:(eyeWet?1.5:-.35));
    pl.vel.y+=(target-pl.vel.y)*Math.min(1,(jump?9:3.2)*dt);
  }else{
    pl.vel.y -= 24*dt;
    if(jump&&pl.onGround){ pl.vel.y=8.3; sfx('jump'); }
  }
  if(pl.chute){ if(pl.vel.y<-5) pl.vel.y=-5; if(pl.onGround||pl.inWater||pl.fly) pl.chute=false; }
  const fallV=pl.vel.y, wasGround=pl.onGround;
  pl.onGround=false;
  pl.pos.y+=pl.vel.y*dt; collideAxis(pl,1);
  if(pl.onGround&&!wasGround&&fallV<-9){
    sfx('land');
    if(!pl.inWater&&fallV<-15) damage(Math.min(18,Math.round((-fallV-15)*1.5)),pl);
  }
  if(pl.inWater&&!wasWater){
    sfx('splash');
    const bx=Math.floor(pl.pos.x), bz=Math.floor(pl.pos.z); let sy=Math.floor(pl.pos.y+.4);
    for(let k=0;k<4&&WATERY[getBlock(bx,sy+1,bz)];k++) sy++;
    splash(pl.pos.x,sy+.88,pl.pos.z,Math.min(1.8,.45+Math.max(0,-fallV)*.09));
  }
  pl.pos.x+=pl.vel.x*dt; collideAxis(pl,0);
  pl.pos.z+=pl.vel.z*dt; collideAxis(pl,2);
  if(pl.pos.y<-12&&!pl.dead) die(pl);
  const hSpd=Math.hypot(pl.vel.x,pl.vel.z);
  const bobbing=pl.onGround&&hSpd>1&&!pl.fly;
  if(bobbing){ const pb=pl.bobT; pl.bobT+=hSpd*dt*1.55;
    if(Math.floor(pl.bobT/Math.PI)!==Math.floor(pb/Math.PI)) sfx('step'); }
  pl.bobAmt+=((bobbing?1:0)-pl.bobAmt)*Math.min(1,10*dt);
  aimCamera(pl);
  const tFov=(sprint&&hSpd>4.6&&!pl.fly)?82:75;
  if(Math.abs(pl.cam.fov-tFov)>.1){ pl.cam.fov+=(tFov-pl.cam.fov)*Math.min(1,8*dt); pl.cam.updateProjectionMatrix(); }
}
function aimCamera(pl){
  pl.cam.position.set(pl.pos.x, pl.pos.y+EYE+Math.sin(pl.bobT*2)*.05*pl.bobAmt, pl.pos.z);
  pl.cam.rotation.set(0,0,0); pl.cam.rotateY(pl.yaw); pl.cam.rotateX(pl.pitch);
  pl.cam.rotateZ(Math.sin(pl.bobT)*.006*pl.bobAmt);
}
function lookDir(pl){
  pl=pl||P;
  return new THREE.Vector3(
    -Math.sin(pl.yaw)*Math.cos(pl.pitch),
     Math.sin(pl.pitch),
    -Math.cos(pl.yaw)*Math.cos(pl.pitch));
}

/* ============================== RAYCAST (voxel DDA) ============================== */
function raycast(maxD,pl){
  pl=pl||P; maxD=maxD||7;
  const o=pl.cam.position.clone(), d=lookDir(pl);
  let x=Math.floor(o.x), y=Math.floor(o.y), z=Math.floor(o.z);
  const sx=d.x>0?1:-1, sy=d.y>0?1:-1, sz=d.z>0?1:-1;
  const tdx=Math.abs(1/(d.x||1e-9)), tdy=Math.abs(1/(d.y||1e-9)), tdz=Math.abs(1/(d.z||1e-9));
  let tmx=(sx>0?(x+1-o.x):(o.x-x))*tdx;
  let tmy=(sy>0?(y+1-o.y):(o.y-y))*tdy;
  let tmz=(sz>0?(z+1-o.z):(o.z-z))*tdz;
  let nx=0,ny=0,nz=0,t=0;
  while(t<=maxD){
    const b=getBlock(x,y,z);
    if(b!==B.AIR&&!WATERY[b]&&b!==B.LAVA) return {x:x,y:y,z:z,b:b,nx:nx,ny:ny,nz:nz};
    if(tmx<tmy&&tmx<tmz){ x+=sx; t=tmx; tmx+=tdx; nx=-sx; ny=0; nz=0; }
    else if(tmy<tmz){ y+=sy; t=tmy; tmy+=tdy; nx=0; ny=-sy; nz=0; }
    else{ z+=sz; t=tmz; tmz+=tdz; nx=0; ny=0; nz=-sz; }
  }
  return null;
}
