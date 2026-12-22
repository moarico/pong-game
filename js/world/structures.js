'use strict';
/* ====== STRUCTURES: villages & ships ====== */
function villageAt(vx,vz){
  if(hash2(vx*911+5, vz*677+9)>0.34) return null;
  const cx=vx*96+48+Math.floor((hash2(vx*3+1,vz)-.5)*24);
  const cz=vz*96+48+Math.floor((hash2(vx,vz*3+2)-.5)*24);
  const h=heightAt(cx,cz);
  if(h<=SEA+1||h>DEPTH+26) return null;
  if(Math.hypot(cx-VOLC.x,cz-VOLC.z)<VOLC.R+30) return null;
  if(nearSite(cx,cz,30)) return null;
  { const bw=biomeW(cx,cz,_bwV); if(bw.desert>.4||bw.snow>.4||bw.mesa>.4) return null; }
  for(const o of [[14,2],[-13,4],[3,14],[-2,-13]]){
    const hh=heightAt(cx+o[0],cz+o[1]);
    if(hh<=SEA||Math.abs(hh-h)>5) return null;
  }
  return {x:cx,z:cz,h:h};
}
function housesOf(v){
  const offs=[[14,2],[-13,4],[3,14],[-2,-13],[12,-12]];
  const hs=[];
  offs.forEach(function(o,i){
    if(i===4&&hash2(v.x+i,v.z)<0.4) return;
    hs.push({x:v.x+o[0], z:v.z+o[1]});
  });
  return hs;
}
function stampHouse(hp,v,setW){
  const bx=hp.x, bz=hp.z, by=v.h;
  const ddx=v.x-bx, ddz=v.z-bz;
  const door=Math.abs(ddx)>Math.abs(ddz) ? (ddx>0?[1,0]:[-1,0]) : (ddz>0?[0,1]:[0,-1]);
  for(let ox2=-3;ox2<=3;ox2++)for(let oz2=-3;oz2<=3;oz2++){
    const x=bx+ox2, z=bz+oz2, g=heightAt(x,z);
    for(let y=Math.min(g,by);y<by;y++) setW(x,y,z,B.COBBLE,false);
    setW(x,by,z,B.COBBLE,false);
    for(let y=by+1;y<=by+4;y++) setW(x,y,z,B.AIR,false);
    const eX=Math.abs(ox2)===3, eZ=Math.abs(oz2)===3;
    if(eX||eZ){
      const corner=eX&&eZ;
      for(let y=by+1;y<=by+4;y++) setW(x,y,z, corner?B.LOG:B.PLANK, false);
      if(!corner&&((eZ&&ox2%2===0)||(eX&&oz2%2===0))) setW(x,by+2,z,B.GLASS,false);
    }
  }
  setW(bx+door[0]*3, by+1, bz+door[1]*3, B.AIR, false);
  setW(bx+door[0]*3, by+2, bz+door[1]*3, B.AIR, false);
  setW(bx, by+4, bz, B.GLOW, false);                          // a lamp hanging from the ceiling lights the windows at night
  const lx=bx+door[0]*5+door[1]*2, lz=bz+door[1]*5+door[0]*2, lg=heightAt(lx,lz);
  if(lg>=SEA&&Math.abs(lg-by)<4){                             // and a lamp post by the door
    setW(lx,lg+1,lz,B.SPRUCE_LOG,false); setW(lx,lg+2,lz,B.SPRUCE_LOG,false); setW(lx,lg+3,lz,B.GLOW,false); }
  for(let L=0;L<4;L++){
    const r=3-L, y=by+5+L;
    for(let ox2=-r;ox2<=r;ox2++)for(let oz2=-r;oz2<=r;oz2++) setW(bx+ox2,y,bz+oz2,B.PLANK,false);
  }
}
function shipAt(sxc,szc){
  if(hash2(sxc*531+11, szc*773+7)>0.3) return null;
  const x=sxc*80+40+Math.floor((hash2(sxc,szc*9+4)-.5)*20);
  const z=szc*80+40+Math.floor((hash2(sxc*9+2,szc)-.5)*20);
  if(heightAt(x,z)>SEA-3||heightAt(x-7,z)>SEA-3||heightAt(x+7,z)>SEA-3) return null;
  if(nearSite(x,z,20)||Math.hypot(x-KRAKEN_SITE.x,z-KRAKEN_SITE.z)<120) return null;
  if(heightAt(x,z-3)>SEA-3||heightAt(x,z+3)>SEA-3) return null;
  return {x:x,z:z};
}
function stampShip(sp,setW){
  const D=SEA+1;
  for(let dx=-6;dx<=6;dx++){
    const w=Math.abs(dx)>4?1:2;
    for(let dz=-2;dz<=2;dz++){
      if(Math.abs(dz)>w) continue;
      const x=sp.x+dx, z=sp.z+dz;
      setW(x,SEA-2,z,B.PLANK,false);
      for(let y=SEA-1;y<=SEA;y++){
        const side=Math.abs(dz)===w||Math.abs(dx)===6;
        setW(x,y,z, side?B.PLANK:B.AIR, false);
      }
      setW(x,D,z,(dx===2&&dz===0)?B.AIR:B.PLANK,false);
      if((Math.abs(dz)===w||Math.abs(dx)===6)&&dx<3) setW(x,D+1,z,B.PLANK,false);
    }
  }
  setW(sp.x+2,SEA-1,sp.z,B.PLANK,false);            // step below the deck hatch
  for(let y=D+1;y<=D+6;y++) setW(sp.x,y,sp.z,B.LOG,false);
  for(let dz=-2;dz<=2;dz++)for(let y=D+2;y<=D+5;y++) if(dz!==0) setW(sp.x+1,y,sp.z+dz,B.SNOW,false);
  for(let dx=3;dx<=6;dx++)for(let dz=-1;dz<=1;dz++){
    const x=sp.x+dx, z=sp.z+dz;
    const wall=dx===3||dx===6||Math.abs(dz)===1;
    for(let y=D+1;y<=D+2;y++) setW(x,y,z, wall?B.PLANK:B.AIR, false);
    setW(x,D+3,z,B.PLANK,false);
  }
  setW(sp.x+3,D+1,sp.z,B.AIR,false);
  setW(sp.x+3,D+2,sp.z,B.AIR,false);
  setW(sp.x,D+7,sp.z,B.GLOW,false);                           // masthead light
  setW(sp.x+5,D+3,sp.z,B.GLOW,false);                         // cabin lamp
  setW(sp.x+5,D+1,sp.z,B.CHEST,false);                        // the captain's chest
}
function templeAt(tx,tz){
  if(hash2(tx*733+17, tz*397+23)>0.36) return null;
  const x=tx*104+52+Math.floor((hash2(tx*5,tz+9)-.5)*22);
  const z=tz*104+52+Math.floor((hash2(tx+4,tz*5)-.5)*22);
  const h=heightAt(x,z);
  if(h<=SEA||h>DEPTH+24) return null;
  if(Math.hypot(x-VOLC.x,z-VOLC.z)<VOLC.R+30) return null;
  if(nearSite(x,z,20)) return null;
  for(const o of [[8,0],[-8,0],[0,8],[0,-8]]){
    const hh=heightAt(x+o[0],z+o[1]);
    if(hh<=SEA-1||Math.abs(hh-h)>6) return null;
  }
  return {x:x,z:z,h:h};
}
function stampTemple(t,setW){
  const by=t.h;
  for(let dx=-10;dx<=10;dx++)for(let dz=-10;dz<=10;dz++){          // foundation
    const g=heightAt(t.x+dx,t.z+dz);
    for(let y=Math.min(g,by);y<=by;y++) setW(t.x+dx,y,t.z+dz,B.SANDSTONE,false);
  }
  for(let L=0;L<10;L++){                                            // stepped pyramid
    const r=10-L, y=by+1+L;
    for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++) setW(t.x+dx,y,t.z+dz,B.SANDSTONE,false);
  }
  for(let dx=-6;dx<=6;dx++)for(let dz=-6;dz<=6;dz++)                // grand inner chamber
    for(let y=by+1;y<=by+5;y++) setW(t.x+dx,y,t.z+dz,B.AIR,false);
  for(const pp of [[-4,-4],[4,-4],[-4,4],[4,4]])                    // pillars
    for(let y=by+1;y<=by+5;y++) setW(t.x+pp[0],y,t.z+pp[1],B.SANDSTONE,false);
  for(let dx=6;dx<=10;dx++)for(let dz=-1;dz<=1;dz++)                // entrance corridor
    for(let y=by+1;y<=by+3;y++) setW(t.x+dx,y,t.z+dz,B.AIR,false);
  setW(t.x,by+1,t.z,B.CHEST,false); setW(t.x-1,by+1,t.z,B.GOLD,false);   // treasure!
  setW(t.x,by+1,t.z-1,B.GOLD,false); setW(t.x-1,by+1,t.z-1,B.DIAMOND,false);
  setW(t.x,by+2,t.z,B.GOLD,false);
  for(const pp of [[-4,-4],[4,-4],[-4,4],[4,4]]) setW(t.x+pp[0],by+3,t.z+pp[1],B.GLOW,false);  // braziers set in the pillars
  setW(t.x+10,by+1,t.z+2,B.GLOW,false); setW(t.x+10,by+1,t.z-2,B.GLOW,false);
}
function towerAt(tx,tz){
  if(hash2(tx*577+31, tz*491+13)>0.3) return null;
  const x=tx*88+44+Math.floor((hash2(tx*7,tz+3)-.5)*18);
  const z=tz*88+44+Math.floor((hash2(tx+8,tz*7)-.5)*18);
  const h=heightAt(x,z);
  if(h<=SEA+1||h>DEPTH+26) return null;
  if(Math.hypot(x-VOLC.x,z-VOLC.z)<VOLC.R+20) return null;
  if(nearSite(x,z,12)) return null;
  if(Math.abs(heightAt(x+3,z)-h)>4||Math.abs(heightAt(x,z+3)-h)>4) return null;
  return {x:x,z:z,h:h};
}
function stampTower(t,setW){
  const by=t.h;
  for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){
    const g=heightAt(t.x+dx,t.z+dz);
    for(let y=Math.min(g,by);y<=by;y++) setW(t.x+dx,y,t.z+dz,B.COBBLE,false);
    for(let y=by+1;y<=by+11;y++){
      const wall=Math.abs(dx)===2||Math.abs(dz)===2;
      setW(t.x+dx,y,t.z+dz, wall?B.COBBLE:B.AIR, false);
    }
    setW(t.x+dx,by+12,t.z+dz,B.COBBLE,false);
    if((Math.abs(dx)===2||Math.abs(dz)===2)&&((dx+dz+40)%2===0)) setW(t.x+dx,by+13,t.z+dz,B.COBBLE,false);
  }
  setW(t.x,by+1,t.z-2,B.AIR,false); setW(t.x,by+2,t.z-2,B.AIR,false);  // doorway
  const ring=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
  for(let st=0;st<11;st++){ const r=ring[st%8]; setW(t.x+r[0],by+1+st,t.z+r[1],B.COBBLE,false); }
  setW(t.x,by+12,t.z,B.AIR,false);                                     // hatch to the top
  setW(t.x-2,by+5,t.z,B.GLASS,false); setW(t.x+2,by+8,t.z,B.GLASS,false);
  setW(t.x,by+13,t.z,B.GOLD,false);                                    // beacon
  for(const c of [[-2,-2],[2,-2],[-2,2],[2,2]]) setW(t.x+c[0],by+13,t.z+c[1],B.GLOW,false);   // lanterns on the battlements
  setW(t.x-2,by+3,t.z+1,B.GLOW,false); setW(t.x+2,by+9,t.z-1,B.GLOW,false);
}
// ====== DRAGON LAIR: fixed spot so it is always findable ======
const LAIR=(function(){
  let x=Math.round(SPAWN.x)-96, z=Math.round(SPAWN.z)+72;
  for(let k=0;k<160;k++){                       // find somewhere on solid land
    const h=heightAt(x,z);
    let ok=h>SEA+3&&!nearSite(x,z,50);
    for(let a=-10;a<=10&&ok;a+=5)for(let b=-10;b<=10&&ok;b+=5)
      if(heightAt(x+a,z+b)<=SEA+1) ok=false;
    if(ok) break;
    x+=7; z+=3;
  }
  const h=heightAt(x,z);
  const floor=Math.max(14, h-70);               // arena floor, deep underground
  return {x:x, z:z, h:h, floor:floor, R:30, top:floor+34};
})();
function stampLair(setW){
  const L=LAIR;
  // hollow the arena dome
  for(let dx=-L.R-2;dx<=L.R+2;dx++)for(let dz=-L.R-2;dz<=L.R+2;dz++){
    const rr=Math.sqrt(dx*dx+dz*dz);
    if(rr>L.R+2) continue;
    const domeH=Math.round(Math.sqrt(Math.max(0,(L.R+2)*(L.R+2)-rr*rr))*0.95);
    for(let y=L.floor;y<=L.floor+domeH;y++){
      if(rr>L.R||y>L.floor+domeH-1) setW(L.x+dx,y,L.z+dz, (rr>L.R-1||y>=L.floor+domeH-1)?B.STONE:B.AIR, false);
      else setW(L.x+dx,y,L.z+dz,B.AIR,false);
    }
    if(rr<=L.R) setW(L.x+dx,L.floor-1,L.z+dz,(dx%7===0&&dz%7===0&&rr>3)?B.GLOW:B.SANDSTONE,false);   // arena floor, studded with glowstone
  }
  // obsidian-style pillars ringing the arena, gold crowns on top
  for(let i=0;i<8;i++){
    const a=i/8*Math.PI*2, px2=L.x+Math.round(Math.cos(a)*(L.R-7)), pz2=L.z+Math.round(Math.sin(a)*(L.R-7));
    const ph=14+((i%3)*3);
    for(let y=L.floor;y<L.floor+ph;y++)
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++) setW(px2+dx,y,pz2+dz,B.BEDROCK,false);
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++) setW(px2+dx,L.floor+ph,pz2+dz,(dx===0&&dz===0)?B.GLOW:B.GOLD,false);
  }
  // entry shaft from the surface straight down into the arena
  for(let y=L.floor+2;y<=L.h+2;y++){
    for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){
      const edge=Math.abs(dx)===2||Math.abs(dz)===2;
      setW(L.x+dx,y,L.z+dz, edge?B.BEDROCK:B.AIR, false);
    }
    const st=(y-L.floor)%4, sp=[[1,0],[0,1],[-1,0],[0,-1]][st];
    setW(L.x+sp[0],y,L.z+sp[1],B.BEDROCK,false);     // climbable steps
    if((y-L.floor)%7===4) setW(L.x+2,y,L.z,B.GLOW,false);
  }
  // UNMISSABLE surface marker: black ziggurat ring with gold spikes
  for(let dx=-9;dx<=9;dx++)for(let dz=-9;dz<=9;dz++){
    const rr=Math.sqrt(dx*dx+dz*dz);
    if(rr>9||rr<3) continue;
    const gy=heightAt(L.x+dx,L.z+dz);
    const th=rr>7?1:(rr>5?2:3);
    for(let k=0;k<th;k++) setW(L.x+dx,gy+1+k,L.z+dz,B.BEDROCK,false);
  }
  for(let i=0;i<8;i++){
    const a=i/8*Math.PI*2, px2=L.x+Math.round(Math.cos(a)*7), pz2=L.z+Math.round(Math.sin(a)*7);
    const gy=heightAt(px2,pz2);
    for(let k=0;k<7;k++) setW(px2,gy+2+k,pz2, k>4?B.GOLD:B.BEDROCK, false);
  }
  for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)
    for(let y=L.h+1;y<=L.h+3;y++) setW(L.x+dx,y,L.z+dz,B.AIR,false);   // keep the mouth open
}

// bucket track samples by chunk once so carving never rescans the whole ride
const COASTER_BUCKETS=(function(){
  const m=new Map();
  for(let i=0;i<COASTER.samples.length;i++){
    const p=COASTER.samples[i];
    const bcx=Math.floor(Math.round(p.x)/CH), bcz=Math.floor(Math.round(p.z)/CH);
    for(let a2=-1;a2<=1;a2++)for(let b2=-1;b2<=1;b2++){
      const k=(bcx+a2)+','+(bcz+b2);
      let arr=m.get(k); if(!arr){ arr=[]; m.set(k,arr); }
      arr.push(i);
    }
  }
  return m;
})();
function coasterSamplesNear(cx,cz){ return COASTER_BUCKETS.get(cx+','+cz)||[]; }
