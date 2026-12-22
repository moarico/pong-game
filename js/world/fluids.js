'use strict';
/* ====== FLOWING WATER AND LAVA ====== */
// one simulation, two liquids.
// Water: the sea and lakes pour into any hole dug beside them and fill it up to their own level; springs and
// water you pour make streams that run up to 7 blocks toward the nearest drop and tumble over every edge.
// Lava: thick and slow, it creeps 3 blocks at a time, pours down slopes, sets things alight, and freezes to
// obsidian, cobblestone or stone where it meets water.
const WSIM_R=72, WQ_MAX=40000;
function mkFluid(o){ o.q=new Set(); o.t=0; o.mask=new Map(); o.sleep=new Map(); return o; }
const FW=mkFluid({name:'water', is:WATERY, lv:WLEVEL, src:B.WATER, fall:B.WFALL, f1:B.WF1, max:8, step:.12, cap:900, drop:4,
  isSrc:function(b){ return b===B.WATER||b===B.SPRING; }});
const FLV=mkFluid({name:'lava', is:LAVAY, lv:LLEVEL, src:B.LAVA, fall:B.LFALL, f1:B.LF1, max:4, step:.55, cap:500, drop:3,
  isSrc:function(b){ return b===B.LAVA; }});
const FLUIDS=[FW,FLV];
let fSleepT=0;
const N7=[[0,0,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0]];
function wKey(x,y,z){ return ((x+1048576)*2097152+(z+1048576))*512+y; }
function fWake(F,x,y,z){ if(y>0&&y<WH-1&&F.q.size<WQ_MAX) F.q.add(wKey(x,y,z)); }
function fWakeAround(F,x,y,z){ for(const c of N7) fWake(F,x+c[0],y+c[1],z+c[2]); }
// something changed here: let any water or lava next to it settle again
function wakeWater(x,y,z){
  let w=0, l=0;
  for(const c of N7){ const b=getBlock(x+c[0],y+c[1],z+c[2]); if(WATERY[b]) w=1; else if(LAVAY[b]) l=1; }
  if(w||l){ fWakeAround(FW,x,y,z); fWakeAround(FLV,x,y,z); }
}
function fSupports(F,b){ return F.isSrc(b)||(b!==B.AIR&&!!DEFS[b].solid); }        // a liquid spreads sideways over this
function fOpen(F,b){ return b===B.AIR||b===B.FIRE||isPlant(b)||(F.is[b]&&!F.isSrc(b)); }
// block reads for the simulation, remembering the last chunk (cleared every tick)
let wbC=null, wbX=1e9, wbZ=1e9;
function wb(x,y,z){
  if(y<0||y>=WH) return B.AIR;
  const cx=x>>4, cz=z>>4;
  if(cx!==wbX||cz!==wbZ){ wbC=genChunk(cx,cz); wbX=cx; wbZ=cz; }
  return wbC.data[(x&15)+((z&15)<<4)+(y<<8)];
}
// a flow heads for the nearest place it can drop instead of spreading everywhere
function fDropDist(F,x,y,z,from,depth){
  if(!fSupports(F,wb(x,y-1,z))) return 0;
  if(depth>=F.drop) return 99;
  let best=99;
  for(let i=0;i<4;i++){
    if(i===(from^1)) continue;
    const d=DIR4[i], a=wb(x+d[0],y,z+d[1]);
    if(!fOpen(F,a)) continue;
    const r=fDropDist(F,x+d[0],y,z+d[1],i,depth+1)+1; if(r<best) best=r;
  }
  return best;
}
function fMaskOf(F,x,y,z){
  const k=wKey(x,y,z); let m=F.mask.get(k);
  if(m!==undefined) return m;
  let best=1e9, nb=0; m=0;
  for(let i=0;i<4;i++){
    const d=DIR4[i];
    if(!fOpen(F,wb(x+d[0],y,z+d[1]))) continue;
    const dd=fDropDist(F,x+d[0],y,z+d[1],i,1);
    if(dd<best){ best=dd; m=1<<i; nb=1; } else if(dd===best){ m|=1<<i; nb++; }
  }
  if(best>=99) m|=16;                              // nowhere to run: it only pools out a little way
  else if(nb>1){                                   // a stream keeps to one channel: pick one of the equal ways, always the same one
    let pick=(((x*73856093)^(z*19349663)^(y*83492791))>>>0)%nb;
    for(let i=0;i<4;i++) if(m&(1<<i)){ if(pick===0){ m=1<<i; break; } pick--; }
  }
  F.mask.set(k,m); return m;
}
// natural caves stay dry unless someone is right there to watch it pour in (a whole cave system would flood)
function wCaveBlocked(x,y,z){
  const h=heightAt(x,z);
  if(y>h||!isCave(x,y,z,h)) return false;
  for(const pl of players) if(Math.abs(pl.pos.x-x)<20&&Math.abs(pl.pos.z-z)<20&&Math.abs(pl.pos.y-y)<16) return false;
  return true;
}
// is the sea (or a lake) pouring down into this spot? then water piles up here until it reaches the sea's level
function fedByBody(x,y,z){
  let yy=y+1, k=0;
  while(k<64&&WATERY[wb(x,yy,z)]){ if(wb(x,yy,z)===B.WATER) return true; yy++; k++; }
  yy--;
  for(const d of DIR4) if(wb(x+d[0],yy,z+d[1])===B.WATER) return true;
  return false;
}
function fDesired(F,x,y,z,b){
  if(F===FW){
    if(LAVAY[b]){                                  // water meeting lava freezes it: obsidian from a pool, cobblestone from a flow
      let wet=WATERY[wb(x,y+1,z)];
      for(const d of DIR4) if(WATERY[wb(x+d[0],y,z+d[1])]) wet=1;
      return wet?(b===B.LAVA?B.OBSIDIAN:B.COBBLE):b;
    }
  }else if(WATERY[b]){                             // lava running into water sets as stone
    if(LAVAY[wb(x,y+1,z)]) return B.STONE;
    for(const d of DIR4){ const n=wb(x+d[0],y,z+d[1]); if(LAVAY[n]&&fSupports(FLV,wb(x+d[0],y-1,z+d[1]))) return B.STONE; }
    return b;
  }
  if(!fOpen(F,b)||(b===B.AIR&&wCaveBlocked(x,y,z))) return b;
  let best=0, body=0;
  for(let i=0;i<4;i++){
    const d=DIR4[i], n=wb(x+d[0],y,z+d[1]);
    if(!F.is[n]) continue;
    if(n===B.WATER) body++;
    if(!fSupports(F,wb(x+d[0],y-1,z+d[1]))) continue;           // that liquid is pouring down, not spreading
    const m=fMaskOf(F,x+d[0],y,z+d[1]);
    if(!(m&(1<<(i^1)))) continue;                                // it is running off another way
    const lv=F.lv[n]-((m&16)&&F===FW?3:1); if(lv>best) best=lv;
  }
  const up=wb(x,y+1,z);
  if(F===FW&&y<=SEA&&fSupports(F,wb(x,y-1,z))){                  // (only the sea and its lakes find their level)
    if(body>0) return B.WATER;                                   // the sea spills in and fills to its own level
    if(WATERY[up]&&fedByBody(x,y,z)) return B.WATER;             // a hole under the sea fills up from the bottom
  }
  if(F.is[up]) return F.fall;
  if(best<=0) return F.is[b]?B.AIR:b;
  return F.f1+best-1;
}
function nearPlayer(x,z,r){ for(const pl of players) if(Math.abs(pl.pos.x-x)<r&&Math.abs(pl.pos.z-z)<r) return true; return false; }
function fStep(F){
  wbX=1e9; F.mask.clear();
  const cur=F.q, edits=[]; F.q=new Set();
  let n=0;
  for(const k of cur){
    if(n>=F.cap){ F.q.add(k); continue; }           // the rest waits for the next tick
    const y=k%512, r=(k-y)/512, z=r%2097152-1048576, x=(r-(r%2097152))/2097152-1048576;
    if(!nearPlayer(x,z,WSIM_R)){                    // too far away to matter: park it until someone comes back
      const key=Math.floor(x/CH)+','+Math.floor(z/CH); let a=F.sleep.get(key);
      if(!a){ a=[]; F.sleep.set(key,a); } if(a.length<4000) a.push(k); continue;
    }
    n++;
    const b=wb(x,y,z), nb=fDesired(F,x,y,z,b);
    if(nb!==b) edits.push([x,y,z,nb,b]);
  }
  if(!edits.length) return;
  for(const e of edits) if(e[4]===B.FIRE) douse(e[0],e[1],e[2]);
  setBlocksBatch(edits,true);
  const fall=[];
  for(const e of edits){
    const nb=e[3];
    if(nb===B.STONE||nb===B.COBBLE||nb===B.OBSIDIAN){ lavaHiss(e[0],e[1],e[2]); continue; }
    if(!F.is[nb]) continue;
    if(F===FLV&&Math.random()<.2) igniteAround(e[0]+.5,e[1]+.5,e[2]+.5,1.8,.35,1);   // lava sets the grass and trees alight
    // a falling liquid drops the whole way at once
    let y=e[1]-1, k=0;
    while(y>1&&k<160){
      const b=getBlock(e[0],y,e[2]);
      if(!(b===B.AIR||b===B.FIRE||isPlant(b)||(F.is[b]&&!F.isSrc(b)&&b!==F.fall))||(b===B.AIR&&wCaveBlocked(e[0],y,e[2]))) break;
      if(b===B.FIRE) douse(e[0],y,e[2]);
      fall.push([e[0],y,e[2],F.fall]); y--; k++;
    }
  }
  if(fall.length) setBlocksBatch(fall,true);
}
function updateWater(dt){
  fSleepT+=dt;
  if(fSleepT>1.2){
    fSleepT=0;
    for(const F of FLUIDS) F.sleep.forEach(function(a,k){ const p=k.split(',');
      if(nearPlayer((+p[0]+.5)*CH,(+p[1]+.5)*CH,WSIM_R-12)){ F.sleep.delete(k); for(const q of a) if(F.q.size<WQ_MAX) F.q.add(q); } });
    for(const pl of players){                       // springs and lava wells start to run once someone is close enough to see them
      const pcx=Math.floor(pl.pos.x/CH), pcz=Math.floor(pl.pos.z/CH), r=Math.floor(WSIM_R/CH)-1;
      for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){
        const c=chunks.get((pcx+dx)+','+(pcz+dz));
        if(!c||c.springOn||!(c.springs||c.lavaSprings)) continue;
        c.springOn=true;
        for(const sp of (c.springs||[]).concat(c.lavaSprings||[])) wakeWater(sp[0],sp[1],sp[2]);
      }
    }
  }
  for(const F of FLUIDS){ F.t+=dt; if(F.t>=F.step&&F.q.size){ F.t=0; fStep(F); } }
}
// how a swimmer gets pushed: downhill along a flow, straight down in a waterfall
const _flow=[0,0,0];
function waterFlowAt(x,y,z){
  _flow[0]=_flow[1]=_flow[2]=0;
  const b=getBlock(x,y,z);
  if(!WATERY[b]||FW.isSrc(b)) return _flow;
  if(b===B.WFALL){ _flow[2]=1; return _flow; }
  const lv=WLEVEL[b];
  for(const d of DIR4){
    const n=getBlock(x+d[0],y,z+d[1]);
    const ln=WATERY[n]?WLEVEL[n]:((n===B.AIR||isPlant(n))?lv-1.5:lv);
    _flow[0]+=(lv-ln)*d[0]; _flow[1]+=(lv-ln)*d[1];
  }
  const l=Math.hypot(_flow[0],_flow[1]);
  if(l>0){ _flow[0]*=2.6/l; _flow[1]*=2.6/l; }
  return _flow;
}
