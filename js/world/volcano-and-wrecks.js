'use strict';
// ---------------- the Fire Mountain's secret: a lava tube, the magma chamber, the sealed vault ----------------
const MAGMA_HALL={x:VOLC.x, z:VOLC.z, cy:DEPTH+38, rx:40, ry:18, lava:DEPTH+24, plat:DEPTH+27};
MAGMA_HALL.vault={x0:VOLC.x-2,x1:VOLC.x+2,y0:MAGMA_HALL.plat+1,y1:MAGMA_HALL.plat+5,z0:VOLC.z-45,z1:VOLC.z-44};
MAGMA_HALL.tube={x:VOLC.x-98, z:VOLC.z};
function stampVolcanoSecrets(S){
  const V=VOLC, H=MAGMA_HALL;
  if(S.hit(V.x-104,V.z-62,V.x+44,V.z+44)){
    S.ell(V.x,H.cy,V.z,H.rx+2.5,H.ry+2.5,H.rx+2.5,function(x,y,z){
      const qx=(x-V.x)/H.rx, qy=(y-H.cy)/H.ry, qz=(z-V.z)/H.rx, q=qx*qx+qy*qy+qz*qz;
      if(q>1){ const r=hash3(x,y,z); S.setW(x,y,z,r<.16?B.MAGMA:(r<.24?B.OBSIDIAN:B.BASALT),false); return; }
      S.setW(x,y,z,y<=H.lava?B.LAVA:B.AIR,false);
    });
    S.cyl(V.x,V.z,17,H.lava-6,H.plat,function(x,y,z){ const d=Math.hypot(x-V.x,z-V.z);
      if(y===H.plat){ if(d>15.6) return B.OBSIDIAN; if(Math.abs(d-11)<.6) return B.RUNE; }
      return B.BASALT; });
    for(let i=0;i<4;i++){ const a=.785+i*1.571, px2=V.x+Math.round(Math.cos(a)*29), pz2=V.z+Math.round(Math.sin(a)*29);
      S.cyl(px2,pz2,2.5,H.lava-5,H.cy+14,function(x,y,z){ return (y-H.lava)%7===0?B.MAGMA:B.OBSIDIAN; }); }
    S.box(V.x-33,H.plat,V.z-1,V.x-17,H.plat,V.z+1,B.OBSIDIAN);                   // bridge from the lava tube
    S.box(V.x-1,H.plat,V.z-44,V.x+1,H.plat,V.z-17,B.OBSIDIAN);                   // bridge to the vault
    S.box(V.x-2,H.plat+1,V.z-46,V.x+2,H.plat+5,V.z-30,B.AIR);
    for(const a of [.5,2.6,4.4]){ const r=24, x=V.x+Math.round(Math.cos(a)*r), z=V.z+Math.round(Math.sin(a)*r);
      const top=Math.floor(H.cy+H.ry*Math.sqrt(1-(r/H.rx)*(r/H.rx))); S.lava(x,top+1,z); S.set(x,top+2,z,B.BASALT); }
    // the vault: gold floor, rune walls, diamonds and chests, behind a door of obsidian that the Titan guards
    S.box(V.x-9,H.plat,V.z-62,V.x+9,H.plat+10,V.z-45,function(x,y,z){
      const e=Math.abs(x-V.x)===9||z===V.z-62||z===V.z-45||y===H.plat+10;
      if(y===H.plat) return B.GOLD; if(e) return (y-H.plat)%3===1?B.RUNE:B.OBSIDIAN; return B.AIR; });
    for(const c of [[-6,-58],[6,-58],[-6,-50],[6,-50]]) S.set(V.x+c[0],H.plat+1,V.z+c[1],B.CHEST);
    S.box(V.x-2,H.plat+1,V.z-61,V.x+2,H.plat+2,V.z-59,B.DIAMOND); S.box(V.x-1,H.plat+3,V.z-60,V.x+1,H.plat+3,V.z-60,B.GOLD);
    for(const c of [[-8,-61],[8,-61],[-8,-46],[8,-46]]) S.set(V.x+c[0],H.plat+9,V.z+c[1],B.GLOW);
    if(!MAGMA_HALL.open){ const d=H.vault; S.box(d.x0,d.y0,d.z0,d.x1,d.y1,d.z1,B.OBSIDIAN); }
    // the lava tube from the western slope: runes on the walls, an obsidian bridge over a river of lava
    const T=H.tube, ey=heightAt(T.x,T.z), x0=T.x, x1=V.x-30;
    for(let x=x0-6;x<=x1;x++){
      const t=clamp01((x-x0)/(x1-x0)), fl=Math.round(ey-2+(H.plat-(ey-2))*t);
      S.box(x,fl-1,V.z-3,x,fl+6,V.z+3,function(px2,py,pz){ const dz2=Math.abs(pz-V.z), dy=py-fl;
        if(dy===-1) return B.OBSIDIAN;
        if(dz2===3||dy===6||(dz2===2&&dy===5)){ return ((px2-x0)%10===0&&dy===3)?B.RUNE:(hash3(px2,py,pz)<.2?B.MAGMA:B.BASALT); }
        return B.AIR; });
      if(x<x0+6) S.box(x,fl+6,V.z-3,x,ey+6,V.z+3,B.AIR);
      if(Math.abs(x-(x0+32))<=3){ S.box(x,fl-4,V.z-9,x,fl-2,V.z+9,B.LAVA); S.box(x,fl-1,V.z-9,x,fl+4,V.z+9,B.AIR);
        S.box(x,fl-1,V.z-2,x,fl-1,V.z+2,B.OBSIDIAN); }
    }
    for(const s of [-5,5]) S.box(x0-6,ey-1,V.z+s,x0-5,ey+8,V.z+s+(s>0?1:-1),B.BASALT);  // the hidden gate: two basalt pillars and a rune
    S.box(x0-6,ey+8,V.z-5,x0-5,ey+8,V.z+5,B.BASALT); S.set(x0-6,ey+9,V.z,B.RUNE);
  }
  // the fire dragon's nest on the crater rim: obsidian spikes and a clutch of eggs
  const na=3.6, nx=Math.round(V.x+Math.cos(na)*(V.CR+6)), nz=Math.round(V.z+Math.sin(na)*(V.CR+6));
  if(S.hit(nx-8,nz-8,nx+8,nz+8)){ const ny=heightAt(nx,nz);
    for(let i=0;i<7;i++){ const a=i*.9, x=nx+Math.round(Math.cos(a)*6), z=nz+Math.round(Math.sin(a)*6); S.box(x,ny,z,x,ny+3+(i%3)*2,z,B.OBSIDIAN); }
    for(const e of [[0,0],[2,1],[-1,2]]){ S.box(nx+e[0],ny+1,nz+e[1],nx+e[0],ny+2,nz+e[1],B.MAGMA); S.set(nx+e[0],ny+3,nz+e[1],B.OBSIDIAN); }
    S.set(nx-2,ny+1,nz-1,B.CHEST); }
}
// ---------------- the storm dragon's eyrie on the highest peak ----------------
function stampEyrie(S){
  const E=EYRIE; if(!S.hit(E.x-12,E.z-12,E.x+12,E.z+12)) return;
  for(let i=0;i<10;i++){ const a=i*.628; for(let k=0;k<6;k++){ const r=10-k*.7, x=E.x+Math.round(Math.cos(a)*r), z=E.z+Math.round(Math.sin(a)*r); S.set(x,heightAt(x,z)+1+k,z,B.TERRA_W); } }
  S.box(E.x-2,E.h+1,E.z-2,E.x+2,E.h+1,E.z+2,B.GOLD); S.set(E.x,E.h+2,E.z,B.CHEST); S.set(E.x+1,E.h+2,E.z,B.DIAMOND);
}
// ---------------- the deep: wrecks scattered on the sea floor where the Kraken sleeps ----------------
function stampDeep(S){
  const K=KRAKEN_SITE; if(!S.hit(K.x-50,K.z-50,K.x+50,K.z+50)) return;
  for(const w of [[22,-14,0],[-28,18,1],[6,32,0]]){
    const x0=K.x+w[0], z0=K.z+w[1], g=heightAt(x0,z0);
    for(let u=-9;u<=9;u++){ const hw=Math.abs(u)>6?1:2; for(let v=-hw;v<=hw;v++){
      const x=w[2]?x0+v:x0+u, z=w[2]?z0+u:z0+v, h=heightAt(x,z);
      if(hash2(x*3,z*5)<.25) continue;
      S.set(x,h+1,z,Math.abs(v)===hw?B.DARK_WOOD:B.PLANK); if(Math.abs(v)===hw&&hash2(x,z)<.6) S.set(x,h+2,z,B.DARK_WOOD); } }
    S.set(x0,g+2,z0,B.CHEST);
    for(let k=0;k<7;k++) S.set(w[2]?x0+k-3:x0+2,g+2,w[2]?z0+2:z0+k-3,B.LOG);
  }
}
const LANDMARKS=[{name:'The Fire Mountain',kind:'volcano',x:VOLC.x,z:VOLC.z,r:140}];
if(CASTLE) LANDMARKS.push({name:'Stormwatch Fortress',kind:'castle',x:CASTLE.x,z:CASTLE.z,r:75});
if(KUROGANE) LANDMARKS.push({name:'Kurogane Castle',kind:'castle',x:KUROGANE.x,z:KUROGANE.z,r:75});
LANDMARKS.push({name:'Ironside Air Base',kind:'base',x:AIRBASE.x,z:AIRBASE.z-30,r:120});
LANDMARKS.push({name:'The Carrier Leviathan',kind:'ship',x:CARRIER.x,z:CARRIER.z,r:110});
LANDMARKS.push({name:'The Lava Tube (secret)',kind:'secret',x:MAGMA_HALL.tube.x-4,z:MAGMA_HALL.tube.z,r:14});
LANDMARKS.push({name:'The Magma Chamber (secret)',kind:'secret',x:VOLC.x,y:MAGMA_HALL.plat,z:VOLC.z,r:36});
LANDMARKS.push({name:'Heart of the Mountain (vault)',kind:'secret',x:VOLC.x,y:MAGMA_HALL.plat,z:VOLC.z-54,r:9});
LANDMARKS.push({name:'The Storm Eyrie',kind:'peak',x:EYRIE.x,z:EYRIE.z,r:40});
LANDMARKS.push({name:'The Drowned Graveyard',kind:'deep',x:KRAKEN_SITE.x,z:KRAKEN_SITE.z,r:70});
if(GIANT_TREE) LANDMARKS.push({name:'The Elder Oak',kind:'tree',x:GIANT_TREE.x,z:GIANT_TREE.z,r:40});
LIGHTHOUSES.forEach(function(L){ const a=Math.atan2(L.x,-L.z), d=['North','Northeast','East','Southeast','South','Southwest','West','Northwest'][((Math.round(a/(Math.PI/4))%8)+8)%8];
  LANDMARKS.push({name:d+' Lighthouse',kind:'lighthouse',x:L.x,z:L.z,r:40}); });
['Cloud Isle','Skyreach','Drifting Grove','Highfall'].forEach(function(n,i){ const S=SKY_ISLANDS[i]; if(S) LANDMARKS.push({name:n+' (sky island)',kind:'sky',x:S.x,y:S.y,z:S.z,r:34}); });
LANDMARKS.push({name:'The Dragon\'s Lair',kind:'lair',x:LAIR.x,z:LAIR.z,r:45});
function stampStructures(cx,cz,data){
  const x0=cx*CH, z0=cz*CH;
  let sAir=WH, eLo=WH, eHi=-1, sTop=0;
  function setW(x,y,z,b,soft){
    const lx=x-x0, lz=z-z0;
    if(lx<0||lx>=CH||lz<0||lz>=CH||y<1||y>=WH) return;
    const i=idx(lx,y,lz);
    if(soft&&data[i]!==B.AIR&&data[i]!==B.WATER) return;
    data[i]=b;
    if(OPAQUE[b]&&y>sTop) sTop=y;
    if(b===B.AIR&&y<sAir) sAir=y;              // tunnels and rooms dug into the rock
    if(EMIT[b]){ if(y<eLo) eLo=y; if(y>eHi) eHi=y; }
  }
  for(let vx=Math.floor((x0-44)/96);vx<=Math.floor((x0+CH+44)/96);vx++)
  for(let vz=Math.floor((z0-44)/96);vz<=Math.floor((z0+CH+44)/96);vz++){
    const v=villageAt(vx,vz); if(!v) continue;
    for(const hp of housesOf(v)) stampHouse(hp,v,setW);
  }
  for(let sx=Math.floor((x0-22)/80);sx<=Math.floor((x0+CH+22)/80);sx++)
  for(let sz=Math.floor((z0-22)/80);sz<=Math.floor((z0+CH+22)/80);sz++){
    const sh=shipAt(sx,sz); if(sh) stampShip(sh,setW);
  }
  for(let tx=Math.floor((x0-24)/104);tx<=Math.floor((x0+CH+24)/104);tx++)
  for(let tz=Math.floor((z0-24)/104);tz<=Math.floor((z0+CH+24)/104);tz++){
    const t=templeAt(tx,tz); if(t) stampTemple(t,setW);
  }
  for(let wx2=Math.floor((x0-14)/88);wx2<=Math.floor((x0+CH+14)/88);wx2++)
  for(let wz2=Math.floor((z0-14)/88);wz2<=Math.floor((z0+CH+14)/88);wz2++){
    const tw=towerAt(wx2,wz2); if(tw) stampTower(tw,setW);
  }
  if(Math.abs(x0+CH/2-LAIR.x)<LAIR.R+22&&Math.abs(z0+CH/2-LAIR.z)<LAIR.R+22) stampLair(setW);
  const nearLm=function(p,r){ return p&&Math.abs(x0+CH/2-p.x)<r+CH/2&&Math.abs(z0+CH/2-p.z)<r+CH/2; };
  for(const L of LIGHTHOUSES) if(nearLm(L,6)) stampLighthouse(L,setW);
  if(nearLm(GIANT_TREE,18)) stampGiantTree(GIANT_TREE,setW);
  let skyTop=0, sprs=null;
  for(const S of SKY_ISLANDS) if(nearLm(S,S.R+4)){ sprs=sprs||[]; skyTop=Math.max(skyTop,stampSkyIsland(S,setW,sprs)); }
  for(let gx=Math.floor((x0-8)/140);gx<=Math.floor((x0+CH+8)/140);gx++)
  for(let gz=Math.floor((z0-8)/140);gz<=Math.floor((z0+CH+8)/140);gz++){ const R=ruinsAt(gx,gz); if(R&&nearLm(R,7)) stampRuins(R,setW); }
  const SB=mkStamp(x0,z0,setW);
  stampAirbase(SB); stampCarrier(SB); stampPier(SB); stampFortress(SB); stampKurogane(SB); stampVolcanoSecrets(SB); stampEyrie(SB); stampDeep(SB);
  // hollow out the coaster cavern - only the samples near this chunk
  const near=coasterSamplesNear(cx,cz);
  for(let k=0;k<near.length;k++){
    const p=COASTER.samples[near[k]], bx=Math.round(p.x), by=Math.round(p.y), bz=Math.round(p.z);
    for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++)for(let dy=-4;dy<=5;dy++){
      if(dx*dx+dz*dz+dy*dy>19) continue;            // roomy enough for loops
      const y=by+dy; if(y<1||y>=WH) continue;
      setW(bx+dx,y,bz+dz,B.AIR,false);
    }
  }
  // glowstone set into the tunnel floor every few metres so the ride isn't pitch black
  for(let k=0;k<near.length;k++){
    if(near[k]%14) continue;
    const p=COASTER.samples[near[k]], bx=Math.round(p.x), by=Math.round(p.y)-5, bz=Math.round(p.z), lx=bx-x0, lz=bz-z0;
    if(lx<0||lx>=CH||lz<0||lz>=CH||by<1) continue;
    if(OPAQUE[data[idx(lx,by,lz)]]&&data[idx(lx,by+1,lz)]===B.AIR) setW(bx,by,bz,B.GLOW,false);
  }
  // entrance shaft from the surface down to the station
  const ex=COASTER.entrance.x, ez=COASTER.entrance.z;
  if(ex>=x0-3&&ex<x0+CH+3&&ez>=z0-3&&ez<z0+CH+3){
    const gTop=heightAt(ex,ez), sy=Math.round(COASTER.station.y);
    for(let y=sy;y<=gTop+1;y++){
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        const edge=Math.abs(dx)===1&&Math.abs(dz)===1;
        setW(ex+dx,y,ez+dz, edge?B.COBBLE:B.AIR, false);
      }
      const st=(y-sy)%4;                                     // ladder of step blocks
      const sp=[[1,0],[0,1],[-1,0],[0,-1]][st];
      setW(ex+sp[0],y,ez+sp[1],B.COBBLE,false);
      if((y-sy)%6===3) setW(ex+1,y,ez+1,B.GLOW,false);
    }
    for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){      // surface entrance ring
      const g2=heightAt(ex+dx,ez+dz);
      if(Math.abs(dx)===2||Math.abs(dz)===2) setW(ex+dx,g2+1,ez+dz,B.COBBLE,false);
    }
    setW(ex,gTop+2,ez,B.AIR,false);
    setW(ex+2,heightAt(ex+2,ez)+2,ez,B.GOLD,false);          // marker beacon
  }
  return {air:sAir, lo:eLo, hi:eHi, top:Math.max(skyTop,sTop+1), springs:sprs, lavaSp:SB.lavaSp};
}
