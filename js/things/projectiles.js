'use strict';
/* ====== PROJECTILES + EXPLOSIONS ====== */
const shots=[];
const shotGeo={arrow:null, bullet:fuse([rod([0,0,-.14],[0,0,.14],.022,0xffffff,8,.01)]), rocket:null};
const shotMat={arrow:new THREE.MeshLambertMaterial({color:0x8a6a3a}),
               bullet:new THREE.MeshBasicMaterial({color:0xffe27a}),
               rocket:new THREE.MeshLambertMaterial({color:0xc4352b})};
function shotMesh(kind){                                    // a fresh arrow, rocket or round, nose down range
  if(kind==='bullet') return new THREE.Mesh(shotGeo.bullet,shotMat.bullet);
  const g=new THREE.Group(), m=kind==='arrow'?arrowModel():rocketModel(); m.rotation.y=Math.PI; g.add(m); return g; }
function fire(kind,pl){
  pl=pl||P;
  const d=lookDir(pl), o=pl.cam.position.clone().addScaledVector(d,.9);
  const sp={arrow:38,bullet:96,rocket:26}[kind];
  const m=shotMesh(kind);
  m.position.copy(o); m.lookAt(o.clone().add(d)); scene.add(m);
  shots.push({m:m, v:d.clone().multiplyScalar(sp), kind:kind, life:kind==='rocket'?6:3.2,
              grav:kind==='arrow'?14:(kind==='rocket'?1.2:0)});
  sfx(kind==='arrow'?'bow':(kind==='bullet'?'shoot':'launch'));
  if(kind!=='arrow') addFlash(o.x,o.y,o.z,kind==='rocket'?3:1.4,9,.07);
  handSwing(pl);
}
function explode(x,y,z,R,power,noPlayerHurt){
  sfx('boom');
  const R2=R*R, edits=[], chain=[], blocks=[]; let wn=0;
  for(let dx=-R;dx<=R;dx++)for(let dy=-R;dy<=R;dy++)for(let dz=-R;dz<=R;dz++){
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2>R2) continue;
    const bx=Math.floor(x)+dx, by=Math.floor(y)+dy, bz=Math.floor(z)+dz;
    const b=getBlock(bx,by,bz);
    if(b===B.AIR||b===B.BEDROCK) continue;
    if(WATERY[b]) wn++;
    if(d2>R2*.55&&Math.random()<.4) continue;       // ragged crater edge
    if(b===B.TNT){ chain.push([bx,by,bz]); continue; }
    if(b===B.FIRE){ douse(bx,by,bz); continue; }
    edits.push([bx,by,bz,B.AIR]);
    if(blocks.length<60&&OPAQUE[b]) blocks.push(b);
  }
  setBlocksBatch(edits,true);
  // neighbouring TNT gets lit and pops a moment later — a real cascade
  for(const c of chain) primeTNT(c[0],c[1],c[2],.10+Math.random()*.30);
  explosionFX(x,y,z,R,blocks);
  if(wn) waterBlast(x,y,z,R,wn);
  igniteAround(x,y,z,R,.3,Math.round(R*1.5));
  const sd2=Math.hypot(P.pos.x-x,P.pos.y-y,P.pos.z-z);
  shake=Math.max(shake,Math.min(1.4,R*.22)*Math.max(0,1-sd2/70));
  bossBlast(x,y,z,R,power);
  vehBlast(x,y,z,R,power);
  if(!noPlayerHurt) for(const pl of players){
    const pd=Math.hypot(pl.pos.x-x,pl.pos.y-y,pl.pos.z-z);
    if(pd<R+2.5){
      damage(Math.round(power*(1-pd/(R+2.5))*11),pl);
      pl.vel.x+=(pl.pos.x-x)/(pd+.1)*9; pl.vel.y+=Math.max(3,(pl.pos.y-y)/(pd+.1)*8); pl.vel.z+=(pl.pos.z-z)/(pd+.1)*9;
    }
  }
}
