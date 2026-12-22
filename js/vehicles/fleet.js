'use strict';
// ---------- the fleet and the air wing ----------
function syncVeh(v){ v.m.root.position.copy(v.pos); v.m.root.quaternion.copy(v.q); }
const VEH=[];
const VSPEC={
  jet:{name:'F-55 Vortex fighter', reach:8},
  battleship:{name:'Battleship Thunderer', max:13, acc:.18, turn:.16, len:66, beam:9.5, draft:4, float:.4, reach:30, reload:2.4, shell:170, planing:0},
  destroyer:{name:'Destroyer Swift', max:19, acc:.3, turn:.28, len:42, beam:6.5, draft:3, float:.2, reach:20, reload:.55, shell:190, planing:0},
  patrol:{name:'Patrol boat', max:30, acc:.9, turn:.9, len:13, beam:3.4, draft:1, float:.25, reach:8, reload:.08, planing:1}
};
const JET_GEAR=1.95;
function yawOf(dx,dz){ return Math.atan2(-dx,-dz); }
function addVehicle(kind,x,y,z,yaw,label){
  const m=kind==='jet'?buildJet(VEH.length%2?0xa3adb7:0xb0b9c2,0x949ea8):kind==='battleship'?buildBattleship():kind==='destroyer'?buildDestroyer():buildPatrol();
  scene.add(m.root);
  const v={kind:kind, spec:VSPEC[kind], name:label||VSPEC[kind].name, m:m, pos:new THREE.Vector3(x,y,z), vel:new THREE.Vector3(),
    q:new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw,0,'YXZ')), yaw:yaw, speed:0, thr:0, ab:false, ground:kind==='jet', sink:0,
    rider:null, dead:false, respawnT:0, hp:kind==='battleship'?600:kind==='destroyer'?320:kind==='patrol'?120:100, maxhp:0,
    home:{x:x,y:y,z:z,yaw:yaw}, t:Math.random()*10, ph:Math.random()*6, cool:0, cool2:0, cool3:0, gun:0, snd:null, wakeT:0, aim:new THREE.Vector3(x,y,z-100),
    pitchA:0, rollA:0, rud:0};
  v.maxhp=v.hp;
  if(kind!=='jet'){ v.pos.y=SEA+.875+v.spec.float; }
  VEH.push(v); syncVeh(v);
  return v;
}
(function spawnFleet(){
  const A=AIRBASE, g=A.h+1+JET_GEAR;
  [-75,-45,-15,15].forEach(function(u,i){ addVehicle('jet',A.x+u,g,A.z-37,Math.PI,'Vortex '+(i+1)); });
  addVehicle('jet',A.x-80,g,A.z-80,Math.PI,'Vortex 5'); addVehicle('jet',A.x+80,g,A.z-80,Math.PI,'Vortex 6');
  const bow=CARRIER.axis==='x'?[1,0]:[0,1], dy=CV.deck+1+JET_GEAR;
  [[60,-5,'Vortex 7'],[-52,12,'Vortex 8'],[-74,12,'Vortex 9']].forEach(function(j){ const w=carrierWorld(j[0],j[1]); addVehicle('jet',w[0]+.5,dy,w[1]+.5,yawOf(bow[0],bow[1]),j[2]); });
  // warships ride at anchor on the seaward side of the carrier
  const sx=NAVY.sx, sz=NAVY.sz, ax=CARRIER.axis==='x'?[1,0]:[0,1];
  function openSea(x,z,len,beam){ for(let u=-len/2;u<=len/2;u+=6)for(let v=-beam;v<=beam;v+=beam) if(heightAt(Math.round(x+ax[0]*u+(-ax[1])*v),Math.round(z+ax[1]*u+ax[0]*v))>SEA-6) return false; return true; }
  function place(kind,off,along,label){
    for(let k=0;k<12;k++){ const x=CARRIER.x+sx*(off+k*14)+ax[0]*along, z=CARRIER.z+sz*(off+k*14)+ax[1]*along;
      if(openSea(x,z,VSPEC[kind].len,VSPEC[kind].beam)) return addVehicle(kind,x,0,z,yawOf(ax[0],ax[1]),label); }
    return null;
  }
  place('battleship',95,-40,'Battleship Thunderer'); place('destroyer',90,80,'Destroyer Swift'); place('destroyer',140,20,'Destroyer Lance');
  const p=NAVY.pier, lx=sx===0?1:0, lz=sz===0?1:0;
  [[22,'Patrol boat Hornet'],[38,'Patrol boat Wasp'],[54,'Patrol boat Viper']].forEach(function(b,i){
    const s=i%2?-1:1, x=p.x+sx*b[0]+lx*s*7.5, z=p.z+sz*b[0]+lz*s*7.5;
    if(heightAt(Math.round(x),Math.round(z))<SEA-1) addVehicle('patrol',x,0,z,yawOf(sx,sz),b[1]);
  });
})();
// spinning radar dishes on the control tower plinth and the carrier's mast
const RADARS=(function(){
  const mk=function(x,y,z,s){ const g=new THREE.Group(); g.add(sculpt([rod([0,0,0],[0,.9,0],.12,0x3a4048,12),rod([0,1,0],[0,1.15,-1.1*s],.05,0x3a4048,8),ball(0,1.15,-1.1*s,.12,.12,.16,0x3a4048,10)],SM.dark));
    g.add(sculpt([xf(loft('z',[[.34*s,.02,.02,.02,0,0xd8dde2],[.3*s,.8*s,.4*s,.4*s,0,0xd8dde2],[.12*s,1.5*s,.8*s,.8*s,0,0xd8dde2],[-.15*s,2.1*s,1.1*s,1.1*s,0,0xd8dde2]],28,true),[0,1.05,0],[.2,0,0])],SM.shell)); g.position.set(x,y,z); scene.add(g); return g; };
  const w=carrierWorld(-12,14.5);
  return [mk(AIRBASE.x-131.5,AIRBASE.h+9,AIRBASE.z-85.5,1.2), mk(w[0]+.5,CV.deck+33,w[1]+.5,.7)];
})();

// ---------- helpers ----------
function peekB(x,y,z){ x=Math.floor(x); y=Math.floor(y); z=Math.floor(z); if(y<0||y>=WH) return B.AIR;
  const c=chunks.get(ck(Math.floor(x/CH),Math.floor(z/CH))); if(!c) return -1; return c.data[idx(x-c.cx*CH,y,z-c.cz*CH)]; }
function solidAt(x,y,z){ const b=peekB(x,y,z); if(b<0) return y<heightAt(Math.floor(x),Math.floor(z))+1; return b!==B.AIR&&DEFS[b].solid===1; }
function surfaceY(x,z,yHint){                               // the first solid block or water surface at or below yHint
  const ix=Math.floor(x), iz=Math.floor(z), c=chunks.get(ck(Math.floor(ix/CH),Math.floor(iz/CH)));
  if(!c) return Math.max(heightAt(ix,iz)+1,SEA+.875);
  const lx=ix-c.cx*CH, lz=iz-c.cz*CH;
  for(let y=Math.min(WH-1,Math.floor(yHint+1)),k=0;k<80&&y>=0;k++,y--){ const b=c.data[idx(lx,y,lz)]; if(b===B.AIR) continue;
    if(WATERY[b]) return y+.875; if(DEFS[b].solid) return y+1; }
  return -1e9;
}
function waterAt(x,y,z){ const b=peekB(x,y,z); return b>0&&WATERY[b]; }
function vehOf(pl){ return pl&&pl.veh||null; }
function aimPoint(pl,maxD,out){                             // where the crosshair lands: terrain, water, or a boss
  const o=pl.cam.position, d=lookDir(pl); out=out||new THREE.Vector3();
  const v=pl.veh, t0=v?Math.max(8,(v.pos.x-o.x)*d.x+(v.pos.y-o.y)*d.y+(v.pos.z-o.z)*d.z+(v.spec.beam||6)):8;   // start past your own ship or plane
  for(let t=t0;t<maxD;t+=3){ const x=o.x+d.x*t, y=o.y+d.y*t, z=o.z+d.z*t;
    if(y<=SEA+.9&&y<o.y||solidAt(x,y,z)) return out.set(x,y,z);
    const bt=bossAt&&bossAt(x,y,z,4); if(bt) return out.copy(bt); }
  return out.copy(o).addScaledVector(d,maxD);
}
const bossAt=function(x,y,z,pad){ return bossAtPoint(x,y,z,pad); }, missileTarget=function(p,dir){ return bossMissileTarget(p,dir); };

// ---------- getting in and out ----------
const vhudEl=document.getElementById('vhud'), vnoseEl=document.getElementById('vnose');
function nearVeh(pl){
  let best=null, bd=1e9;
  for(const v of VEH){ if(v.dead||v.rider) continue;
    const d=Math.hypot(v.pos.x-pl.pos.x,v.pos.z-pl.pos.z); if(d<v.spec.reach&&Math.abs(v.pos.y-pl.pos.y)<12&&d<bd){ bd=d; best=v; } }
  return best;
}
function interact(pl){
  pl=pl||P;
  if(vehOf(pl)){ exitVeh(pl); return; }
  const v=nearVeh(pl); if(v){ enterVeh(pl,v); return; }
  rideToggle(pl);
}
const VLABEL={jet:['&#9650;<small>BOOST</small>','&#10040;<small>GUNS</small>','&#10148;<small>MISSILE</small>','&#128163;'],
  battleship:['&#9650;<small>FLANK</small>','&#10040;<small>MAIN GUNS</small>','&#10040;<small>2ND GUNS</small>',''],
  destroyer:['&#9650;<small>FLANK</small>','&#10040;<small>GUN</small>','&#10148;<small>MISSILE</small>',''],
  patrol:['&#9650;<small>FLANK</small>','&#10040;<small>GUN</small>','&#10148;<small>ROCKET</small>','']};
const TB_DEFAULT={};
function setTouchVeh(kind){
  const ids=['tb-jump','tb-break','tb-place','tb-fly'];
  ids.forEach(function(id,i){ const el=document.getElementById(id); if(!el) return; if(!(id in TB_DEFAULT)) TB_DEFAULT[id]=el.innerHTML;
    el.innerHTML=kind?VLABEL[kind][i]:TB_DEFAULT[id]; el.style.display=(kind&&!VLABEL[kind][i])?'none':''; });
  document.body.classList.toggle('inveh',!!kind);
  const dn=document.getElementById('tb-down'); if(dn){ if(!('tb-down' in TB_DEFAULT)) TB_DEFAULT['tb-down']=dn.innerHTML; dn.innerHTML=kind?'&#9660;<small>BRAKE</small>':TB_DEFAULT['tb-down']; }
  rideIcon(!!kind);
}
function rideIcon(door){ const el=document.getElementById('tb-ride'); if(el) el.innerHTML=door?'&#128682;':'&#127906;'; }
function enterVeh(pl,v){
  if(cartOf(pl)) rideToggle(pl);
  v.rider=pl; pl.veh=v; pl.fly=false; pl.chute=false; pl.vel.set(0,0,0); pl.vcam=0;
  { const f=new THREE.Vector3(0,0,-1).applyQuaternion(v.q); pl.yaw=Math.atan2(-f.x,-f.z); }
  pl.pitch=v.kind==='jet'?0:-.12;
  if(pl===P){
    setTouchVeh(v.kind); vhudEl.style.display='block';
    toast((v.kind==='jet'?'Strapped in: ':'Aboard: ')+v.name);
    sfx(v.kind==='jet'?'canopy':'horn');
  }
  vehSound(v,true);
}
function exitVeh(pl,eject){
  const v=pl.veh; if(!v) return;
  v.rider=null; pl.veh=null; pl.vfire=0; pl.valt=0;
  const r=new THREE.Vector3(1,0,0).applyQuaternion(v.q);
  if(v.kind==='jet'){
    if(v.ground&&!eject){ pl.pos.set(v.pos.x-r.x*4,surfaceY(v.pos.x-r.x*4,v.pos.z-r.z*4,v.pos.y+2)+.05,v.pos.z-r.z*4); pl.vel.set(0,0,0); }
    else{ pl.pos.set(v.pos.x,v.pos.y+3,v.pos.z); pl.vel.set(v.vel.x*.3,16,v.vel.z*.3); pl.chute=true; if(pl===P){ sfx('eject'); toast('EJECT! Parachute open'); } }
  }else{
    const s=v.spec.beam/2+2.5; pl.pos.set(v.pos.x+r.x*s,SEA+.2,v.pos.z+r.z*s); pl.vel.set(0,0,0);
    if(pl===P) toast('Over the side!');
  }
  { const f=new THREE.Vector3(0,0,-1).applyQuaternion(v.q); pl.yaw=Math.atan2(-f.x,-f.z); } pl.pitch=0;
  pl.cam.fov=75; pl.cam.updateProjectionMatrix();
  if(pl===P){ setTouchVeh(null); vhudEl.style.display='none'; vnoseEl.style.display='none'; }
  vehSound(v,false);
}
function vehCrash(v,why){
  if(v.dead) return;
  const pl=v.rider; if(pl) exitVeh(pl,true);
  v.dead=true; v.respawnT=25; v.m.root.visible=false; vehSound(v,false);
  const p=v.pos, big=v.kind==='battleship'?7:v.kind==='destroyer'?6:4;
  explode(p.x,p.y,p.z,big,1.2,true);
  for(let i=0;i<30;i++) fx(PT.FIRE,p.x+rs()*4,p.y+rs()*3,p.z+rs()*4,rs()*10,Math.random()*8,rs()*10,.8+Math.random(),1,3,1,1,1,1,1,1,0);
  if(why) toast(v.name+' '+why);
}
function vehDamage(v,n){ if(v.dead) return; v.hp-=n; if(v.rider===P) shake=Math.max(shake,.25); if(v.hp<=0) vehCrash(v,v.kind==='jet'?'shot down!':'is sinking!'); }
function vehBlast(x,y,z,R,power){ for(const v of VEH){ if(v.dead) continue; const d=v.pos.distanceTo(_vbp.set(x,y,z)); const rr=R+(v.kind==='battleship'?20:v.kind==='destroyer'?12:5); if(d<rr) vehDamage(v,Math.round(power*40*(1-d/rr))); } }
const _vbp=new THREE.Vector3();
function respawnVeh(v){
  v.dead=false; v.m.root.visible=true; v.hp=v.maxhp; v.speed=0; v.thr=0; v.sink=0; v.vel.set(0,0,0);
  v.pos.set(v.home.x,v.kind==='jet'?v.home.y:SEA+.875+v.spec.float,v.home.z); v.yaw=v.home.yaw; v.q.setFromEuler(new THREE.Euler(0,v.home.yaw,0,'YXZ')); v.ground=v.kind==='jet';
}
