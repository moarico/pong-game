'use strict';
/* ====== FIRE ====== */
const fires=new Map(); let fireDirty=true;
const FIRE_CAP=320;
function burnOf(b){ return b>0&&DEFS[b]?(DEFS[b].burn||0):0; }
function ignite(x,y,z,life){
  if(fires.size>=FIRE_CAP||y<1||y>=WH-1) return false;
  const k=x+','+y+','+z; if(fires.has(k)) return false;
  const here=getBlock(x,y,z);
  if(here!==B.AIR&&here!==B.FIRE&&!isPlant(here)) return false;
  if(isPlant(here)) setBlocksBatch([[x,y,z,B.FIRE]],true); else setDataOnly(x,y,z,B.FIRE);
  fires.set(k,{x:x,y:y,z:z,age:0,life:life||(5+Math.random()*7),spreadT:.5+Math.random()*1.2,seed:Math.random()});
  fireDirty=true;
  return true;
}
function douse(x,y,z){
  const k=x+','+y+','+z;
  if(fires.delete(k)) fireDirty=true;
  if(getBlock(x,y,z)===B.FIRE) setDataOnly(x,y,z,B.AIR);
}
const N6=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
function burnOut(f){
  douse(f.x,f.y,f.z);
  const edits=[];
  const below=getBlock(f.x,f.y-1,f.z);
  if(below===B.GRASS&&Math.random()<.75) edits.push([f.x,f.y-1,f.z,B.DIRT]);
  for(const n of N6){
    const x=f.x+n[0], y=f.y+n[1], z=f.z+n[2], b=getBlock(x,y,z), bu=burnOf(b);
    if(b===B.TNT){ primeTNT(x,y,z,.6+Math.random()*.8); continue; }
    if(bu===2&&Math.random()<.8) edits.push([x,y,z,B.AIR]);
    else if(bu===1&&Math.random()<.35) edits.push([x,y,z,B.AIR]);
    else if(bu===3) edits.push([x,y,z,B.AIR]);
  }
  if(edits.length) setBlocksBatch(edits,true);
}
function nearAnyPlayer(x,z,r){ for(const pl of players){ const dx=pl.pos.x-x, dz=pl.pos.z-z; if(dx*dx+dz*dz<r*r) return true; } return false; }
function updateFires(dt,cp){
  if(!fires.size){ if(fireDirty) refreshFireMesh(); return; }
  let lit=0;
  for(const [k,f] of fires){
    if(getBlock(f.x,f.y,f.z)!==B.FIRE){ fires.delete(k); fireDirty=true; continue; }
    f.age+=dt;
    if(f.age>f.life){ burnOut(f); continue; }
    f.spreadT-=dt;
    if(f.spreadT<=0){
      f.spreadT=.7+Math.random()*1.4;
      if(fires.size<FIRE_CAP&&nearAnyPlayer(f.x,f.z,80)){
        for(let t=0;t<2;t++){
          const x=f.x+Math.round(rs()*2.2), y=f.y+Math.round(rs()*2.2), z=f.z+Math.round(rs()*2.2);
          const here=getBlock(x,y,z); if(here!==B.AIR&&!isPlant(here)) continue;
          let fuel=0; for(const n of N6) fuel=Math.max(fuel,burnOf(getBlock(x+n[0],y+n[1],z+n[2])));
          const p=fuel===2?.55:(fuel===3?.5:(fuel===1?.22:(getBlock(x,y-1,z)===B.GRASS?.06:0)));
          if(Math.random()<p) ignite(x,y,z);
        }
      }
      for(const n of N6) if(getBlock(f.x+n[0],f.y+n[1],f.z+n[2])===B.TNT) primeTNT(f.x+n[0],f.y+n[1],f.z+n[2],.8+Math.random());
    }
    const dx=f.x-cp.x, dy=f.y-cp.y, dz=f.z-cp.z, d2=dx*dx+dy*dy+dz*dz;
    if(d2<2500){
      if(Math.random()<dt*4) fx(PT.FIRE,f.x+.5+rs()*.5,f.y+.4,f.z+.5+rs()*.5,rs()*.4,1.6+Math.random(),rs()*.4,.45+Math.random()*.3,.55,.2,1,1,1,.9,1.5,2,0);
      if(Math.random()<dt*1.4) fx(PT.SMOKE,f.x+.5+rs()*.4,f.y+1.1,f.z+.5+rs()*.4,rs()*.3,1.2+Math.random(),rs()*.3,2.2+Math.random()*1.5,.5,1.8,.12,.11,.1,.4,.6,.3,.5);
      if(Math.random()<dt*.6) fx(PT.SPARK,f.x+.5,f.y+.6,f.z+.5,rs()*2,3+Math.random()*3,rs()*2,1+Math.random(),.08,.04,3,1.3,.3,1,.3,-3,0);
      if(lit<3&&d2<1600){ lit++; requestLight(f.x+.5,f.y+.8,f.z+.5,1,.55,.2,2.2+Math.sin(U.uTime.value*13+f.seed*40)*.5+Math.random()*.3,14); }
    }
  }
  if(fireDirty) refreshFireMesh();
}
function refreshFireMesh(){
  fireDirty=false;
  const a=fireGeo.attributes.iCell, arr=a.array; let n=0;
  for(const f of fires.values()){ if(n>=FIRE_MAX) break; arr[n*4]=f.x; arr[n*4+1]=f.y; arr[n*4+2]=f.z; arr[n*4+3]=f.seed; n++; }
  fireGeo.instanceCount=n; a.needsUpdate=true;
}
// fires sit on top of what an explosion left behind; scorched grass turns to dirt
function igniteAround(x,y,z,R,chance,cap){
  let lit=0;
  const tries=Math.round(R*R*1.6);
  for(let i=0;i<tries&&lit<cap;i++){
    const a=Math.random()*6.283, r=Math.sqrt(Math.random())*(R+1.5), bx=Math.floor(x+Math.cos(a)*r), bz=Math.floor(z+Math.sin(a)*r);
    for(let by=Math.floor(y+R);by>=Math.floor(y-R-2);by--){
      const b=getBlock(bx,by,bz);
      if(b===B.AIR||isPlant(b)) continue;
      if(OPAQUE[b]&&Math.random()<chance&&ignite(bx,by+1,bz,2.5+Math.random()*5)) lit++;
      break;
    }
  }
}

// lava throws the odd ember, sizzles, and sets nearby leaves alight
let lavaFxT=0;
function updateLavaFx(dt,cp){
  lavaFxT-=dt; if(lavaFxT>0) return; lavaFxT=.05;
  const pcx=Math.floor(cp.x/CH), pcz=Math.floor(cp.z/CH);
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
    const c=chunks.get((pcx+dx)+','+(pcz+dz)); if(!c||!c.lavaTops||!c.lavaTops.length) continue;
    if(Math.random()>.35) continue;
    const t=c.lavaTops[Math.floor(Math.random()*c.lavaTops.length)];
    fx(PT.SPARK,t[0]+Math.random(),t[1]+.9,t[2]+Math.random(),rs()*1.5,3+Math.random()*4,rs()*1.5,1+Math.random(),.1,.05,3.2,1.2,.25,1,.2,-9,0);
    if(Math.random()<.25) fx(PT.SMOKE,t[0]+.5,t[1]+1,t[2]+.5,rs()*.3,.8,rs()*.3,2.5,.4,1.4,.15,.13,.12,.25,.5,.25,.8);
    if(Math.random()<.02){ for(const n of N6){ const b=getBlock(t[0]+n[0],t[1]+1+n[1],t[2]+n[2]); if(burnOf(b)){ ignite(t[0],t[1]+1,t[2]); break; } } }
  }
}
