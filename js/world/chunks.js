'use strict';
const chunks=new Map();   // "cx,cz" -> {data:Uint8Array, meshes:[], built:false}
function ck(cx,cz){ return cx+','+cz; }
function idx(lx,y,lz){ return lx + lz*CH + y*CH*CH; }

const LAVA_Y=DEPTH-6;                       // cave air below this pools into lava lakes
function genChunk(cx,cz){
  const key=ck(cx,cz); let c=chunks.get(key);
  if(c) return c;
  const data=new Uint8Array(CH*WH*CH);
  let minAir=WH, lavaLo=WH, lavaHi=-1;
  for(let lx=0;lx<CH;lx++)for(let lz=0;lz<CH;lz++){
    const wx=cx*CH+lx, wz=cz*CH+lz, h=heightAt(wx,wz), slope=slopeAt(wx,wz);
    const bw=biomeW(wx,wz,_bwG), vd=Math.hypot(wx-VOLC.x,wz-VOLC.z);
    const beach=h<=SEA+1, rocky=!beach&&(slope>=3||(h>DEPTH+56&&slope>=2));
    let top, sub, subDepth=3, mesa=false, desert=false;
    if(vd<VOLC.R*.92&&h>SEA){                       // the volcano: black basalt, glowing magma round the crater
      const hr=hash2(wx*7,wz*3);
      top=(vd<VOLC.CR+6&&hr<.55)?B.MAGMA:(hr<.07?B.OBSIDIAN:B.BASALT); sub=B.BASALT; subDepth=8;
    }else if(beach){
      if(h<SEA-3){ const g=vnoise(wx*.08+5,wz*.08-9); top=g>.64?B.GRAVEL:((h<SEA-8&&vnoise(wx*.05,wz*.05)>.55)?B.DIRT:B.SAND); }
      else top=bw.snow>.6?B.GRAVEL:(bw.mesa>.5?B.RED_SAND:B.SAND);
      sub=top===B.GRAVEL?B.GRAVEL:B.SAND;
    }else if(bw.mesa>.5){ mesa=true; top=slope>=3?terraBand(wx,h,wz):B.RED_SAND; sub=B.TERRA_O; subDepth=34; }
    else if(bw.desert>.5){ desert=true; top=B.SAND; sub=B.SAND; subDepth=4; }
    else if(h>=snowLine(wx,wz)||bw.snow>.55){ top=slope>=4?B.STONE:B.SNOW; sub=slope>=4?B.STONE:B.DIRT; }
    else if(rocky){ top=(h>DEPTH+50&&hash2(wx*3,wz*5)<.25)?B.GRAVEL:B.STONE; sub=B.STONE; }
    else{ top=B.GRASS; sub=B.DIRT; if(h>DEPTH+50) subDepth=2; }
    if(h+1<minAir) minAir=h+1;                       // air begins above the surface
    const caveTop=inPlateau(wx,wz,8)?h-16:h, caveBot=Math.max(4,h-CAVEBAND);
    for(let y=0;y<=h&&y<WH;y++){
      let b;
      if(y<=2) b=B.BEDROCK;
      else if(y<h-subDepth){
        b=B.STONE;
        const dep=h-y;                                  // how far under the surface
        if(dep<70||y<60){                               // ores only where it is worth rolling
          const r=hash2(wx*131+y*17, wz*157+y*29);
          if(dep<46&&r<0.018) b=B.COAL;
          else if(dep<66&&r>0.985) b=B.IRON;
          else if(y<58&&r>0.4&&r<0.405) b=B.DIAMOND;
        }
      }
      else if(y<h) b=mesa?terraBand(wx,y,wz):sub;
      else b=top;
      if(desert&&b===B.STONE&&y>=h-subDepth-6) b=B.SANDSTONE;
      if(y>2&&y>=caveBot&&y<=caveTop&&isCave(wx,y,wz,h)){
        if(y<minAir) minAir=y;                       // caves push air deeper
        if(y<=LAVA_Y){ data[idx(lx,y,lz)]=B.LAVA; if(y<lavaLo) lavaLo=y; if(y>lavaHi) lavaHi=y; }
        continue;
      }
      data[idx(lx,y,lz)]=b;
    }
    for(let y=h+1;y<=SEA;y++) data[idx(lx,y,lz)]=B.WATER;
    if(h<SEA&&bw.snow>.6&&islandEdge(wx,wz)>-.1) data[idx(lx,SEA,lz)]=B.ICE;          // lakes and rivers freeze over in the cold (the open sea doesn't)
    if(vd<VOLC.CR+1&&h<DEPTH+VOLC.LAVA){                        // the crater holds a lake of lava
      for(let y=h+1;y<=DEPTH+VOLC.LAVA;y++) data[idx(lx,y,lz)]=B.LAVA;
      if(h+1<lavaLo) lavaLo=h+1; if(DEPTH+VOLC.LAVA>lavaHi) lavaHi=DEPTH+VOLC.LAVA;
    }
  }
  // trees (scan beyond borders so canopies cross chunk edges)
  const set=function(x,y,z,b,keep){ const lx=x-cx*CH, lz=z-cz*CH;
    if(lx<0||lx>=CH||lz<0||lz>=CH||y<0||y>=WH) return;
    const i=idx(lx,y,lz); if(keep&&data[i]!==B.AIR) return; data[i]=b; };
  for(let wx=cx*CH-4;wx<cx*CH+CH+4;wx++)for(let wz=cz*CH-4;wz<cz*CH+CH+4;wz++){
    const tr=treeAt(wx,wz); if(!tr) continue;
    const h=heightAt(wx,wz);
    if(isCave(wx,h,wz,h)) continue;                  // never plant a tree over a cave mouth
    stampTree(tr,wx,wz,h,set);
  }
  // meadows: tall grass everywhere, flowers in patches; cacti in the desert, thick undergrowth in the jungle
  for(let lx=0;lx<CH;lx++)for(let lz=0;lz<CH;lz++){
    const wx=cx*CH+lx, wz=cz*CH+lz, h=heightAt(wx,wz);
    if(h+4>=WH||data[idx(lx,h+1,lz)]!==B.AIR) continue;
    const tb=data[idx(lx,h,lz)];
    if(tb===B.SAND||tb===B.RED_SAND){
      const rc=hash2(wx*17-5,wz*13+11);
      if(h>SEA+2&&rc<(tb===B.SAND?.008:.003)&&slopeAt(wx,wz)<2){ const ht=1+Math.floor(hash2(wx,wz*5)*3); for(let k=1;k<=ht;k++) data[idx(lx,h+k,lz)]=B.CACTUS; }
      continue;
    }
    if(tb!==B.GRASS) continue;
    const r=hash2(wx*13+7,wz*17-3);
    const jung=biomeW(wx,wz,_bwG).jungle;
    const meadow=fbm(wx*.02-55,wz*.02+91), pG=jung>.5?.75:Math.min(.62,Math.max(.03,(meadow-.3)*1.2));
    const fz=vnoise(wx*.07+300,wz*.07-200);
    if(r<pG) data[idx(lx,h+1,lz)]=((jung>.5&&r<pG*.5)||(r<pG*.55&&vnoise(wx*.035+500,wz*.035-700)>.58))?B.FERN:B.TALLGRASS;
    else if(fz>.7&&r<pG+.28){ const k=vnoise(wx*.05-90,wz*.05+40);
      data[idx(lx,h+1,lz)]=k<.4?B.ROSE:(k<.68?B.DANDELION:B.DAISY); }
  }
  // lily pads on sheltered shallow water, reeds along the banks
  for(let lx=0;lx<CH;lx++)for(let lz=0;lz<CH;lz++){
    const wx=cx*CH+lx, wz=cz*CH+lz, h=heightAt(wx,wz), r=hash2(wx*29-11,wz*31+5);
    if(h<SEA-1&&h>=SEA-10&&islandEdge(wx,wz)<.25&&biomeW(wx,wz,_bwG).snow<.2){   // coral reefs in the warm shallows off the coast
      const cn=vnoise(wx*.09+70,wz*.09-40);
      if(cn>.58&&r<.55){ const kind=[B.CORAL_R,B.CORAL_Y,B.CORAL_B][Math.floor(vnoise(wx*.05-9,wz*.05+3)*2.999)];
        data[idx(lx,h+1,lz)]=kind; if(r<.15&&h+2<SEA) data[idx(lx,h+2,lz)]=kind; }
    }
    if(h<SEA&&h>=SEA-4){
      if(r<.42&&vnoise(wx*.08+17,wz*.08-31)>.6&&data[idx(lx,SEA,lz)]===B.WATER&&data[idx(lx,SEA+1,lz)]===B.AIR) data[idx(lx,SEA+1,lz)]=B.LILY;
    }else if(h>=SEA+1&&h<=SEA+2&&r<.5&&h+1<WH){
      const t=data[idx(lx,h,lz)], a=data[idx(lx,h+1,lz)];
      if((t===B.GRASS||t===B.SAND)&&(a===B.AIR||isPlant(a))&&
         Math.min(heightAt(wx+2,wz),heightAt(wx-2,wz),heightAt(wx,wz+2),heightAt(wx,wz-2))<SEA) data[idx(lx,h+1,lz)]=B.REEDS;
    }
  }
  // amethyst geodes: rare glowing pockets deep in the rock
  if(hash2(cx*41+7,cz*29-3)<.06){
    const gx=6+Math.floor(hash2(cx,cz*3)*4), gz=6+Math.floor(hash2(cx*5,cz)*4), h0=heightAt(cx*CH+gx,cz*CH+gz);
    const gy=Math.max(14,h0-26-Math.floor(hash2(cx*3,cz*7)*22)), R=4.2+hash2(cx*9,cz*11)*1.6;
    for(let dy=-6;dy<=6;dy++)for(let dz=-6;dz<=6;dz++)for(let dx=-6;dx<=6;dx++){
      const d=Math.hypot(dx,dy,dz), lx=gx+dx, lz=gz+dz, y=gy+dy;
      if(d>R||lx<0||lx>=CH||lz<0||lz>=CH||y<3) continue;
      data[idx(lx,y,lz)]=d<R-2.2?B.AIR:(d<R-1.1?B.AMETHYST:B.BASALT);
      if(d<R-2.2&&y<minAir) minAir=y;
    }
  }
  const st=stampStructures(cx,cz,data);             // tunnels/rooms dug into the rock
  if(st.air<minAir) minAir=st.air;
  if(st.hi>=0){ lavaLo=Math.min(lavaLo,st.lo); lavaHi=Math.max(lavaHi,st.hi); }
  // top-most opaque block per column: the mesher derives sky light from it
  const hmap=new Int16Array(CH*CH);
  for(let lx=0;lx<CH;lx++)for(let lz=0;lz<CH;lz++){
    let y=Math.min(WH-1,Math.max(heightAt(cx*CH+lx,cz*CH+lz)+28,st.top||0));
    while(y>=0&&!OPAQUE[data[lx+(lz<<4)+(y<<8)]]) y--;
    hmap[lx+(lz<<4)]=y;
  }
  // springs: water gushing out of steep mountain faces (they start to flow once a player comes near)
  let springs=null;
  if(hash2(cx*7+3,cz*11-5)<.7) for(let t=0;t<24;t++){
    const lx=1+Math.floor(hash2(cx*13+t*7,cz*7-t*3)*14), lz=1+Math.floor(hash2(cx*5-t*11,cz*17+t)*14);
    const wx=cx*CH+lx, wz=cz*CH+lz, h=heightAt(wx,wz);
    if(h<SEA+10||h>snowLine(wx,wz)+8||h+2>=WH) continue;
    let d1=0, d2=0;                                  // it needs an opening right beside it and a real drop just beyond
    for(const d of DIR4){ d1=Math.max(d1,h-heightAt(wx+d[0],wz+d[1])); d2=Math.max(d2,h-heightAt(wx+d[0]*2,wz+d[1]*2)); }
    if(d1<2||d2<7) continue;
    const y=h-1;
    if(!OPAQUE[data[idx(lx,y,lz)]]||!OPAQUE[data[idx(lx,y+1,lz)]]||!OPAQUE[data[idx(lx,y-1,lz)]]) continue;
    data[idx(lx,y,lz)]=B.SPRING; springs=[[wx,y,wz]]; break;
  }
  if(st.springs&&st.springs.length) springs=(springs||[]).concat(st.springs.filter(function(p){ return p[0]>=cx*CH&&p[0]<cx*CH+CH&&p[2]>=cz*CH&&p[2]<cz*CH+CH; }));
  let lavaSprings=st.lavaSp?st.lavaSp.slice():null;
  for(let k=0;k<4;k++){
    const a=k*1.71+.4, wx=Math.round(VOLC.x+Math.cos(a)*(VOLC.CR+3)), wz=Math.round(VOLC.z+Math.sin(a)*(VOLC.CR+3)), lx=wx-cx*CH, lz=wz-cz*CH;
    if(lx<0||lx>=CH||lz<0||lz>=CH) continue;
    const y=heightAt(wx,wz); data[idx(lx,y,lz)]=B.LAVA;
    if(y<lavaLo) lavaLo=y; if(y>lavaHi) lavaHi=y;
    (lavaSprings||(lavaSprings=[])).push([wx,y,wz]);
  }
  c={data:data, meshes:[], built:false, minAir:Math.max(0,Math.min(minAir,WH)), hmap:hmap, lavaLo:lavaLo, lavaHi:lavaHi, cx:cx, cz:cz, springs:springs, lavaSprings:lavaSprings};
  chunks.set(key,c);
  return c;
}
function getBlock(x,y,z){
  if(y<0||y>=WH) return B.AIR;
  const cx=Math.floor(x/CH), cz=Math.floor(z/CH);
  const c=genChunk(cx,cz);
  return c.data[idx(x-cx*CH, y, z-cz*CH)];
}
function isSolid(x,y,z){ const b=getBlock(Math.floor(x),Math.floor(y),Math.floor(z)); return b!==B.AIR&&DEFS[b].solid; }
