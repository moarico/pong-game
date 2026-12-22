'use strict';
/* ====== LANDMARKS: lighthouses, a castle, a giant tree, floating islands, sunken ruins ====== */
const _bwL={};
function findFlat(x0,z0,rmax,half,ok){              // nearest spot with fairly level ground around it
  for(let r=0;r<=rmax;r+=12)for(let a=0;a<Math.max(1,Math.round(r/6));a++){
    const ang=a/Math.max(1,Math.round(r/6))*6.283, x=Math.round(x0+Math.cos(ang)*r), z=Math.round(z0+Math.sin(ang)*r), h=heightAt(x,z);
    if(h<=SEA+2||h>DEPTH+48) continue;
    if(Math.hypot(x-VOLC.x,z-VOLC.z)<VOLC.R+40) continue;
    if(nearSite(x,z,half+30)) continue;
    let flat=true;
    for(const o of [[-half,-half],[half,-half],[-half,half],[half,half],[0,half],[half,0],[0,-half],[-half,0]]){ const hh=heightAt(x+o[0],z+o[1]); if(hh<=SEA+1||Math.abs(hh-h)>4){ flat=false; break; } }
    if(flat&&(!ok||ok(x,z))) return {x:x,z:z,h:h};
  }
  return null;
}
function findCoast(ang){                            // the last bit of dry land before the sea along a line from the middle
  for(let r=150;r<1100;r+=2){
    const x=Math.round(Math.cos(ang)*r), z=Math.round(Math.sin(ang)*r);
    if(heightAt(x,z)<=SEA+1&&islandEdge(x,z)<.3){            // the real coast, not a lake or a river
      for(let k=4;k<40;k++){ const bx=Math.round(Math.cos(ang)*(r-k)), bz=Math.round(Math.sin(ang)*(r-k)), h=heightAt(bx,bz);
        if(h>=SEA+2&&h<=SEA+14&&Math.hypot(bx-VOLC.x,bz-VOLC.z)>VOLC.R+10) return {x:bx,z:bz,h:h,ang:ang}; }
      return null;
    }
  }
  return null;
}
const LIGHTHOUSES=[];
for(const a of [.55,2.15,3.75,5.35]){ for(let t=0;t<12;t++){ const L=findCoast(a+t*.07); if(L){ LIGHTHOUSES.push(L); break; } } }
const GIANT_TREE=findFlat(SPAWN.x+170,SPAWN.z+210,260,8,function(x,z){ const b=biomeOf(x,z,_bwL); return b===0||b===3; });
const SKY_ISLANDS=[];
for(const a of [.9,2.5,4.0,5.6]){
  const x=Math.round(SPAWN.x+Math.cos(a)*310), z=Math.round(SPAWN.z+Math.sin(a)*310);
  let below=0; for(let dx=-16;dx<=16;dx+=4)for(let dz=-16;dz<=16;dz+=4) below=Math.max(below,heightAt(x+dx,z+dz));
  const y=Math.min(WH-16,Math.max(SEA+92,below+42));
  if(y-14>below+8) SKY_ISLANDS.push({x:x,y:y,z:z,R:10+Math.round(hash2(x,z)*4)});
}
function ruinsAt(gx,gz){                            // sunken ruins in the shallows off the coast
  if(hash2(gx*613+29,gz*421+7)>.55) return null;
  const x=gx*140+70+Math.floor((hash2(gx,gz*5)-.5)*40), z=gz*140+70+Math.floor((hash2(gx*5,gz)-.5)*40), h=heightAt(x,z);
  if(h<SEA-14||h>SEA-4) return null;
  const e=islandEdge(x,z); if(e>0||e<-1.4) return null;
  return {x:x,z:z,h:h};
}
function stampLighthouse(L,setW){                   // red and cream bands, a lantern room on top
  const x=L.x, z=L.z, g=L.h;
  for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
    const d=Math.hypot(dx,dz); if(d>4.3) continue;
    for(let y=g-5;y<=g;y++) setW(x+dx,y,z+dz,B.COBBLE,false);
    if(d>3.3) continue;
    for(let y=g+1;y<=g+22;y++) setW(x+dx,y,z+dz,d>2.3?(Math.floor((y-g-1)/4)%2?B.BRICK:B.TERRA_W):B.AIR,false);
    setW(x+dx,g+23,z+dz,d>3.3?B.AIR:B.COBBLE,false);
    for(let y=g+24;y<=g+26;y++) setW(x+dx,y,z+dz,d>2.3?B.GLASS:(d<1.2?B.GLOW:B.AIR),false);
    setW(x+dx,g+27,z+dz,B.BRICK,false); if(d<2.2) setW(x+dx,g+28,z+dz,B.BRICK,false); if(d<1) setW(x+dx,g+29,z+dz,B.GOLD,false);
  }
  const ring=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
  for(let st=0;st<22;st++){ const r=ring[st%8]; setW(x+r[0],g+1+st,z+r[1],B.COBBLE,false); }
  const dx=-Math.round(Math.cos(L.ang)*3), dz=-Math.round(Math.sin(L.ang)*3);
  setW(x+dx,g+1,z+dz,B.AIR,false); setW(x+dx,g+2,z+dz,B.AIR,false);
  setW(x,g+1,z,B.CHEST,false);
}
function stampCastle(C,setW){                       // curtain walls, four towers, a gatehouse and a keep
  const x0=C.x, z0=C.z, by=C.h;
  const mossy=function(x,y,z){ return hash3(x,y,z)<.3?B.MOSSY:B.COBBLE; };
  for(let dx=-17;dx<=17;dx++)for(let dz=-17;dz<=17;dz++){
    const x=x0+dx, z=z0+dz, g=heightAt(x,z), wall=Math.abs(dx)>=16||Math.abs(dz)>=16;
    for(let y=Math.min(g,by)-1;y<=by;y++) setW(x,y,z,B.COBBLE,false);
    for(let y=by+1;y<=by+16;y++) setW(x,y,z,B.AIR,false);
    if(Math.abs(dx)<=16&&Math.abs(dz)<=16){
      if(wall&&(Math.abs(dx)===16||Math.abs(dz)===16)){
        for(let y=by+1;y<=by+8;y++) setW(x,y,z,mossy(x,y,z),false);
        if((dx+dz)%2===0) setW(x,by+9,z,mossy(x,by+9,z),false);
      }else if(Math.abs(dx)<=1) setW(x,by,z,B.GRAVEL,false);       // a path from the gate to the keep
    }
  }
  for(const c of [[-16,-16],[16,-16],[-16,16],[16,16]])
    for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
      const d=Math.hypot(dx,dz), x=x0+c[0]+dx, z=z0+c[1]+dz; if(d>3.6) continue;
      for(let y=by+1;y<=by+14;y++) setW(x,y,z,d>2.6?mossy(x,y,z):B.AIR,false);
      setW(x,by+15,z,d>2.6&&((dx+dz)%2===0)?B.COBBLE:B.AIR,false);
      if(d<2.6) setW(x,by+7,z,B.PLANK,false);
      if(d<.8) setW(x,by+13,z,B.GLOW,false);
    }
  for(let dx=-1;dx<=1;dx++)for(let y=by+1;y<=by+4;y++) setW(x0+dx,y,z0+16,B.AIR,false);   // the gate
  setW(x0-2,by+5,z0+17,B.GLOW,false); setW(x0+2,by+5,z0+17,B.GLOW,false);
  for(let dx=-6;dx<=6;dx++)for(let dz=-6;dz<=6;dz++){                                      // the keep
    const x=x0+dx, z=z0+dz, edge=Math.abs(dx)===6||Math.abs(dz)===6;
    for(let y=by+1;y<=by+16;y++){
      let b=edge?mossy(x,y,z):B.AIR;
      if(edge&&(y-by)%5===3&&(dx+dz)%3===0) b=B.GLASS;
      if(!edge&&(y===by+6||y===by+11)) b=B.PLANK;
      setW(x,y,z,b,false);
    }
    if(edge&&(dx+dz)%2===0) setW(x,by+17,z,B.COBBLE,false);
    if(!edge&&Math.abs(dx)<=1&&Math.abs(dz)<=1){ setW(x,by+6,z,B.AIR,false); setW(x,by+11,z,B.AIR,false); }
  }
  for(let y=by+1;y<=by+15;y++) setW(x0+2,y,z0-2,B.COBBLE,false);                          // a stair column to climb
  for(let k=0;k<15;k++) setW(x0+1+(k%2),by+1+k,z0-1,B.COBBLE,false);
  setW(x0,by+1,z0+6,B.AIR,false); setW(x0,by+2,z0+6,B.AIR,false);
  setW(x0,by+5,z0,B.GLOW,false); setW(x0,by+10,z0,B.GLOW,false); setW(x0,by+15,z0,B.GLOW,false);
  setW(x0-4,by+12,z0-4,B.CHEST,false); setW(x0+4,by+1,z0+4,B.CHEST,false);
}
function stampGiantTree(T,setW){                    // an ancient oak, a hundred blocks across the canopy
  const x0=T.x, z0=T.z, g=T.h, top=g+30;
  for(let y=g-2;y<=top;y++)for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++) setW(x0+dx,y,z0+dz,B.LOG,false);
  for(const r of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]])        // roots
    for(let k=2;k<6;k++) setW(x0+r[0]*k,g+Math.max(0,2-k),z0+r[1]*k,B.LOG,false);
  const blobs=[[0,top+2,0,9]];
  for(let i=0;i<6;i++){ const a=i*1.05+.3, by=g+17+(i%3)*4, L=7+i%3*2;
    for(let k=1;k<=L;k++) setW(x0+Math.round(Math.cos(a)*k),by+Math.floor(k*.5),z0+Math.round(Math.sin(a)*k),B.LOG,false);
    blobs.push([Math.round(Math.cos(a)*L),by+Math.floor(L*.5)+1,Math.round(Math.sin(a)*L),5+i%2]); }
  for(const bl of blobs){ const R=bl[3];
    for(let dx=-R;dx<=R;dx++)for(let dy=-R;dy<=R;dy++)for(let dz=-R;dz<=R;dz++){
      const d=(dx*dx+dz*dz)/(R*R)+dy*dy/(R*R*.45); if(d>1) continue;
      if(d>.75&&hash3(x0+bl[0]+dx,bl[1]+dy,z0+bl[2]+dz)<.35) continue;
      setW(x0+bl[0]+dx,bl[1]+dy,z0+bl[2]+dz,B.LEAF,true);
    } }
  setW(x0,g+1,z0-2,B.CHEST,false); setW(x0,g+1,z0+2,B.GLOW,false);
}
function stampSkyIsland(S,setW,springs){            // a chunk of land floating high above, a waterfall pouring off its edge
  let top=0;
  for(let dx=-S.R-3;dx<=S.R+3;dx++)for(let dz=-S.R-3;dz<=S.R+3;dz++){
    const x=S.x+dx, z=S.z+dz, r=Math.hypot(dx,dz)/(S.R*(.85+vnoise(x*.15,z*.15)*.3));
    if(r>=1) continue;
    const y0=S.y+Math.floor(vnoise(x*.2+5,z*.2)*2), th=Math.floor(Math.pow(1-r*r,.6)*(7+S.R*.6)+vnoise(x*.3,z*.3)*4);
    for(let y=y0-th;y<=y0;y++) setW(x,y,z,y===y0?B.GRASS:(y>y0-3?B.DIRT:(hash3(x,y,z)<.04?B.IRON:B.STONE)),false);
    if(r<.8&&hash2(x*7,z*3)<.35) setW(x,y0+1,z,B.TALLGRASS,true);
    top=Math.max(top,y0);
  }
  const set=function(x,y,z,b,keep){ setW(x,y,z,b,keep); };
  stampTree({k:'oak',th:5},S.x+2,S.z-1,S.y+1,set); stampTree({k:'birch',th:6},S.x-4,S.z+3,S.y+1,set);
  setW(S.x,S.y+1,S.z+2,B.CHEST,false);
  const a=hash2(S.x,S.z*3)*6.283, ex=S.x+Math.round(Math.cos(a)*S.R*.62), ez=S.z+Math.round(Math.sin(a)*S.R*.62);
  setW(ex,S.y+1,ez,B.SPRING,false);
  if(springs) springs.push([ex,S.y+1,ez]);
  return top+12;
}
function stampRuins(R,setW){                        // a drowned temple: broken columns, a fallen arch, a chest in the sand
  const x0=R.x, z0=R.z, g=R.h;
  for(let dx=-5;dx<=5;dx++)for(let dz=-5;dz<=5;dz++){ if(hash2(x0+dx*7,z0+dz*5)<.25) continue; setW(x0+dx,g,z0+dz,hash3(dx,g,dz)<.4?B.MOSSY:B.COBBLE,false); }
  for(const p of [[-4,-4],[4,-4],[-4,4],[4,4],[0,-5],[-5,0]]){
    const ht=2+Math.floor(hash2(x0+p[0],z0+p[1])*6);
    for(let y=g+1;y<=Math.min(g+ht,SEA-1);y++) setW(x0+p[0],y,z0+p[1],B.MOSSY,false);
  }
  for(let dx=-4;dx<=4;dx++) if(hash2(x0+dx,z0)<.7) setW(x0+dx,Math.min(g+5,SEA-1),z0-4,B.COBBLE,false);
  setW(x0,g+1,z0,B.CHEST,false); setW(x0+2,g+1,z0+1,B.GLOW,false);
}
