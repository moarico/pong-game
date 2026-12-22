'use strict';
/* ====== BOSSES: legendary beasts asleep in their lairs. Find one and a cut-scene shows it waking; then it's a fight ====== */
const BOSSES=[];
const bossBar=document.getElementById('bossbar'), bossFill=document.getElementById('bossfill'), bossName=document.getElementById('bossname');
const cineEl=document.getElementById('cine'), cardEl=document.getElementById('bcard'), victoryEl=document.getElementById('victory');
const _bv=new THREE.Vector3(), _bv2=new THREE.Vector3(), _bv3=new THREE.Vector3(), _bq=new THREE.Quaternion();
let SLOWMO=0, barBoss=null;
function bossTarget(b){                                     // who it's after: the nearest player (or the vehicle they're in)
  let best=null, bd=1e9;
  for(const pl of players){ if(pl.dead) continue; const v=pl.veh, p=v?v.pos:pl.pos, d=_bv.copy(p).sub(b.home).length(); if(d<bd){ bd=d; best=pl; } }
  return best;
}
function tgtPos(pl,out){ const v=pl.veh; return v?out.copy(v.pos):out.set(pl.pos.x,pl.pos.y+1,pl.pos.z); }
// ---------- hits ----------
function bossPartAt(x,y,z,pad){
  for(const b of BOSSES){ if(b.state!=='fight') continue;
    for(const pt of b.parts){ const dx=pt.p.x-x, dy=pt.p.y-y, dz=pt.p.z-z, r=pt.r+(pad||0); if(dx*dx+dy*dy+dz*dz<r*r) return {b:b,pt:pt}; } }
  return null;
}
function bossAtPoint(x,y,z,pad){ const h=bossPartAt(x,y,z,pad); return h?h.pt.p:null; }
function bossHitFx(p,b){
  const c=b.hitCol||[1,.5,.2];
  for(let i=0;i<10;i++) fx(PT.SPARK,p.x,p.y,p.z,rs()*10,rs()*10,rs()*10,.4+Math.random()*.4,.18,.05,c[0]*3,c[1]*3,c[2]*3,1,.6,-6,0);
  fx(PT.FLASH,p.x,p.y,p.z,0,0,0,.12,1.2,3,c[0],c[1],c[2],1,0,0,0);
}
function hurtBoss(b,n,pt){
  if(b.state!=='fight') return;
  n=Math.max(1,Math.round(n*((pt&&pt.mul)||1)));
  b.hp-=n; b.hurtT=.18; sfx('zhit');
  if(barBoss===b) bossFill.style.width=Math.max(0,b.hp/b.maxhp*100)+'%';
  if(b.hp<=0){ b.hp=0; killBoss(b); return; }
  if(b.phase===1&&b.hp<b.maxhp*.5){ b.phase=2; if(b.onPhase2) b.onPhase2(); }
  if(b.onHurt) b.onHurt(n,pt);
}
function bossBlast(x,y,z,R,power){
  for(const b of BOSSES){ if(b.state!=='fight') continue;
    let best=1e9, bp=null; for(const pt of b.parts){ const d=pt.p.distanceTo(_bv.set(x,y,z))-pt.r; if(d<best){ best=d; bp=pt; } }
    if(best<R+2) hurtBoss(b,Math.round(power*46*(1-Math.max(0,best)/(R+2))),bp); }
}
function bossMissileTarget(p,dir){
  let best=null, bs=.55;
  for(const b of BOSSES){ if(b.state!=='fight') continue;
    for(const pt of b.parts){ if(!pt.aim) continue; _bv.copy(pt.p).sub(p); const d=_bv.length(); if(d>1100||d<1) continue; const c=_bv.dot(dir)/d; if(c>bs){ bs=c; best=pt.p; } } }
  return best;
}
function bossMelee(pl,o,d){
  for(const b of BOSSES){ if(b.state!=='fight') continue;
    for(const pt of b.parts){ _bv.copy(pt.p).sub(o); const dist=_bv.length(); if(dist<4.5+pt.r&&_bv.normalize().dot(d)>.35){ hurtBoss(b,22,pt); bossHitFx(pt.p,b); return true; } } }
  return false;
}
function bossHitPlayer(pl,dmg,from,push){
  if(pl.veh){ vehDamage(pl.veh,dmg*4); return; }
  damage(dmg,pl);
  if(from){ _bv.set(pl.pos.x-from.x,0,pl.pos.z-from.z); const l=_bv.length()||1; pl.vel.x+=_bv.x/l*(push||7); pl.vel.z+=_bv.z/l*(push||7); pl.vel.y=Math.max(pl.vel.y,(push||7)*.6); }
  if(pl===P){ shake=Math.max(shake,.55); flashEl.style.opacity=.6; setTimeout(function(){ flashEl.style.opacity=0; },140); }
}
// ---------- what bosses throw at you ----------
const BSHOTS=[];
function bossShot(o){ const s=Object.assign({life:5,dmg:4,r:1.4,grav:0,boom:0,trail:'fire',col:[1,.45,.12]},o); BSHOTS.push(s); return s; }
function updateBossShots(dt){
  for(let i=BSHOTS.length-1;i>=0;i--){
    const s=BSHOTS[i]; s.life-=dt; s.v.y-=s.grav*dt;
    const n=Math.max(1,Math.ceil(s.v.length()*dt/.8)); let hit=false;
    for(let k=0;k<n&&!hit;k++){
      s.p.addScaledVector(s.v,dt/n);
      for(const pl of players){ if(pl.dead) continue; const v=pl.veh, q=v?v.pos:_bv2.set(pl.pos.x,pl.pos.y+.9,pl.pos.z), rr=s.r+(v?(v.kind==='jet'?6:v.spec.len*.4):.6);
        if(_bv.copy(q).sub(s.p).lengthSq()<rr*rr){ hit=true; bossHitPlayer(pl,s.dmg,s.p,5); break; } }
      if(!hit&&(solidAt(s.p.x,s.p.y,s.p.z)||(s.p.y<SEA+.9&&waterAt(s.p.x,s.p.y,s.p.z)))) hit=true;
    }
    const p=s.p, c=s.col;
    if(s.trail==='fire'){ fx(PT.FIRE,p.x+rs()*.5,p.y+rs()*.5,p.z+rs()*.5,rs(),rs(),rs(),.45,.9*s.r,.4*s.r,1,1,1,1,1,1,0); }
    else if(s.trail==='glow'){ fx(PT.GLOW,p.x,p.y,p.z,rs(),rs(),rs(),.5,.9*s.r,.3,c[0]*2,c[1]*2,c[2]*2,1,1,0,0); fx(PT.SPARK,p.x,p.y,p.z,rs()*4,rs()*4,rs()*4,.3,.2,.05,c[0]*3,c[1]*3,c[2]*3,1,.5,0,0); }
    else if(s.trail==='magma'){ fx(PT.FIRE,p.x,p.y,p.z,rs(),1,rs(),.6,1.6*s.r/2,.6,1,1,1,1,1,1,0); fx(PT.SMOKE,p.x,p.y,p.z,rs(),1,rs(),1.6,.6,2.4,.2,.18,.17,.5,.8,.5,0); }
    else if(s.trail==='ink'){ fx(PT.SMOKE,p.x,p.y,p.z,rs(),0,rs(),1.5,.6,2,.05,.03,.08,.8,1,0,0); }
    requestLight(p.x,p.y,p.z,c[0],c[1],c[2],1.6,12);
    if(hit||s.life<=0){
      if(hit){
        if(s.boom) explode(p.x,p.y,p.z,s.boom,.7);
        else{ for(let j=0;j<8;j++) fx(PT.FIRE,p.x,p.y,p.z,rs()*6,Math.random()*5,rs()*6,.5,.6,1.4,1,1,1,1,1,1,0); }
        if(s.ignite) ignite(Math.floor(p.x),Math.floor(p.y+.5),Math.floor(p.z),4+Math.random()*3);
        if(s.p.y<SEA+1.5&&waterAt(p.x,p.y,p.z)) splash(p.x,SEA+.9,p.z,1.2);
      }
      BSHOTS.splice(i,1);
    }
  }
}
