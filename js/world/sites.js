'use strict';
/* ====== GREAT SITES: the air base, the navy, two huge castles and the boss lairs ======
   They are chosen before anything reads the terrain, so the ground under the big builds can be levelled. */
const PLATEAUS=[];                                         // {x0,x1,z0,z1,h,fall}: ground levelled (or raised) under a big build
function plateauW(x,z,p){
  const dx=Math.max(p.x0-x,0,x-p.x1), dz=Math.max(p.z0-z,0,z-p.z1);
  if(dx>=p.fall||dz>=p.fall) return 0;
  const d=Math.hypot(dx,dz); return d>=p.fall?0:1-smooth(d/p.fall);
}
function inPlateau(x,z,m){ m=m||0; for(let i=0;i<PLATEAUS.length;i++){ const p=PLATEAUS[i]; if(x>=p.x0-m&&x<=p.x1+m&&z>=p.z0-m&&z<=p.z1+m) return p; } return null; }
function heightRaw(x,z){
  let h=heightRaw0(x,z);
  for(let i=0;i<PLATEAUS.length;i++){ const w=plateauW(x,z,PLATEAUS[i]); if(w>0) h=Math.round(h+(PLATEAUS[i].h-h)*w); }
  return h;
}
const _bwS={};
function siteStats(x0,x1,z0,z1,step){                      // what the untouched ground looks like over a rectangle
  let n=0,s=0,s2=0,mn=1e9,mx=-1e9,bad=0;
  for(let x=x0;x<=x1+.1;x+=step)for(let z=z0;z<=z1+.1;z+=step){
    const h=heightRaw0(x,z), bw=biomeW(x,z,_bwS); n++; s+=h; s2+=h*h; if(h<mn) mn=h; if(h>mx) mx=h;
    if(h<=SEA+2||bw.desert>.45||bw.mesa>.45||bw.snow>.45||islandEdge(x,z)<.12) bad++;
  }
  const m=s/n; return {mean:m, std:Math.sqrt(Math.max(0,s2/n-m*m)), min:mn, max:mx, bad:bad/n};
}
function volcClear(x0,x1,z0,z1,m){ const cx=Math.max(x0,Math.min(VOLC.x,x1)), cz=Math.max(z0,Math.min(VOLC.z,z1)); return Math.hypot(cx-VOLC.x,cz-VOLC.z)>VOLC.R+m; }
// --- the air base: a 300 m runway running east-west, an apron, hangars and a tower, on the east side of the island
const AIRBASE=(function(){
  let best=null, bc=1e9;
  for(let a=-1.0;a<=1.01;a+=.1)for(let r=200;r<=600;r+=25){
    const cx=Math.round(Math.cos(a)*r), cz=Math.round(Math.sin(a)*r);
    const x0=cx-170, x1=cx+170, z0=cz-100, z1=cz+16;
    if(!volcClear(x0,x1,z0,z1,40)) continue;
    const st=siteStats(x0,x1,z0,z1,38);
    if(st.bad>.06||st.mean>DEPTH+46) continue;
    const e=islandEdge(cx,cz), cost=st.std+.12*(st.max-st.min)+Math.abs(e-1.5)*4;
    if(cost<bc){ bc=cost; best={x:cx,z:cz,h:Math.max(SEA+5,Math.round(st.mean))}; }
  }
  return best||{x:420,z:110,h:SEA+12};
})();
PLATEAUS.push({x0:AIRBASE.x-170,x1:AIRBASE.x+170,z0:AIRBASE.z-100,z1:AIRBASE.z+16,h:AIRBASE.h,fall:42,kind:'airbase'});
// --- two great castles somewhere on the green land, far from each other and from the air base
function findCastleSite(avoid,maxBad){
  let best=null, bc=1e9;
  for(let x=-660;x<=660;x+=44)for(let z=-660;z<=660;z+=44){
    if(islandEdge(x,z)<1.15) continue;
    let ok=true; for(const a of avoid) if(Math.hypot(x-a.x,z-a.z)<a.r){ ok=false; break; }
    if(!ok||!volcClear(x-66,x+66,z-66,z+66,70)) continue;
    const st=siteStats(x-64,x+64,z-64,z+64,32);
    if(st.bad>(maxBad||.04)||st.mean>DEPTH+42) continue;
    const cost=st.std+.1*(st.max-st.min)+Math.max(0,st.mean-DEPTH-30)*.3+st.bad*30;
    if(cost<bc){ bc=cost; best={x:x,z:z,h:Math.round(st.mean)}; }
  }
  return best;
}
const KUROGANE=findCastleSite([{x:AIRBASE.x,z:AIRBASE.z,r:420}]);
if(KUROGANE){ KUROGANE.h=Math.min(DEPTH+44,KUROGANE.h+3); PLATEAUS.push({x0:KUROGANE.x-64,x1:KUROGANE.x+64,z0:KUROGANE.z-64,z1:KUROGANE.z+64,h:KUROGANE.h,fall:36,kind:'kurogane'}); }
const CASTLE=findCastleSite([{x:AIRBASE.x,z:AIRBASE.z,r:340}].concat(KUROGANE?[{x:KUROGANE.x,z:KUROGANE.z,r:330}]:[]),.5);
if(CASTLE){ CASTLE.h=Math.min(DEPTH+40,CASTLE.h+5); PLATEAUS.push({x0:CASTLE.x-66,x1:CASTLE.x+66,z0:CASTLE.z-66,z1:CASTLE.z+66,h:CASTLE.h,fall:36,kind:'castle'}); }
// --- the navy: a pier below the air base, the carrier anchored out in deep water
const NAVY=(function(){
  const ax=AIRBASE.x, az=AIRBASE.z, L=Math.hypot(ax,az)||1, dx=ax/L, dz=az/L;
  let coast=null;
  for(let t=0;t<900;t+=4){ const x=Math.round(ax+dx*t), z=Math.round(az+dz*t);
    if(heightRaw0(x,z)<SEA-1&&islandEdge(x,z)<.2){ coast={x:x,z:z,t:t}; break; } }
  if(!coast) coast={x:Math.round(ax+dx*300),z:Math.round(az+dz*300),t:300};
  const axis=Math.abs(dx)>Math.abs(dz)?'z':'x';           // the carrier lies along the coast
  const sx=axis==='z'?Math.sign(dx)||1:0, sz=axis==='x'?Math.sign(dz)||1:0;   // straight out to sea
  let carrier=null, cb=1e9;                               // the nearest stretch of sea deep and clear enough for her
  for(let t=70;t<460;t+=15)for(let q=-240;q<=240;q+=20){
    const cx=Math.round(coast.x+sx*t+(axis==='z'?0:q)), cz=Math.round(coast.z+sz*t+(axis==='z'?q:0));
    const cost=t+Math.abs(q)*.6; if(cost>=cb) continue;
    let ok=true;
    for(let u=-112;u<=112&&ok;u+=14)for(let v=-26;v<=26&&ok;v+=13){
      const x=axis==='x'?cx+u:cx+v, z=axis==='x'?cz+v:cz+u;
      if(heightRaw0(x,z)>SEA-10) ok=false;
    }
    if(ok){ cb=cost; carrier={x:cx,z:cz,axis:axis}; }
  }
  if(!carrier) carrier={x:Math.round(coast.x+sx*260),z:Math.round(coast.z+sz*260),axis:axis};
  // the pier starts on the beach and runs straight out to sea
  let px=coast.x, pz=coast.z;
  for(let k=0;k<40&&heightRaw0(px-sx,pz-sz)<=SEA;k++){ px-=sx; pz-=sz; }
  return {coast:coast, carrier:carrier, sx:sx, sz:sz, pier:{x:px,z:pz,len:70}};
})();
const CARRIER=NAVY.carrier;
// --- the deep: a stretch of open ocean where something huge sleeps among old wrecks
const KRAKEN_SITE=(function(){
  let best=null, bc=1e9;
  for(let a=0;a<6.283;a+=.05){
    for(let r=520;r<1150;r+=20){
      const x=Math.round(Math.cos(a)*r), z=Math.round(Math.sin(a)*r);
      const ie=islandEdge(x,z); if(ie>-.75) continue; if(ie<-1.9) break;
      let ok=true;
      for(let u=-40;u<=40&&ok;u+=20)for(let v=-40;v<=40&&ok;v+=20) if(heightRaw0(x+u,z+v)>SEA-12) ok=false;
      if(!ok) continue;
      const d=Math.hypot(x-CARRIER.x,z-CARRIER.z), cost=Math.abs(d-460);
      if(cost<bc){ bc=cost; best={x:x,z:z,floor:heightRaw0(x,z)}; }
      break;
    }
  }
  return best||{x:CARRIER.x+400,z:CARRIER.z,floor:SEA-20};
})();
// --- the storm dragon's eyrie: the highest summit in the snowy peaks
const EYRIE=(function(){
  let best=null, bh=-1;
  for(let x=-700;x<=700;x+=12)for(let z=-700;z<=700;z+=12){
    if(Math.hypot(x-VOLC.x,z-VOLC.z)<VOLC.R+120) continue;
    const bw=biomeW(x,z,_bwS); if(bw.snow<.6) continue;
    const h=heightRaw0(x,z); if(h>bh){ bh=h; best={x:x,z:z,h:h}; }
  }
  return best||{x:-300,z:0,h:DEPTH+90};
})();
function nearSite(x,z,m){                                  // keep villages, temples and ships off the big builds
  if(inPlateau(x,z,m)) return true;
  const c=CARRIER, cl=c.axis==='x'?[118,30]:[30,118];
  if(Math.abs(x-c.x)<cl[0]+m&&Math.abs(z-c.z)<cl[1]+m) return true;
  if(Math.hypot(x-NAVY.pier.x,z-NAVY.pier.z)<80+m) return true;
  if(Math.hypot(x-KRAKEN_SITE.x,z-KRAKEN_SITE.z)<60+m) return true;
  return false;
}
function treeNear(x,z,r){
  for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++) if(treeAt(x+dx,z+dz)) return true;
  return false;
}
function findSpawn(){
  const o={};
  for(let pass=0;pass<2;pass++)
  for(let r=0;r<40;r++)for(let a=0;a<Math.max(1,r*6);a++){
    const x=Math.round(Math.cos(a/(r*6||1)*6.283)*r*8), z=Math.round(Math.sin(a/(r*6||1)*6.283)*r*8), h=heightAt(x,z);
    if(h<=SEA+2||h>DEPTH+40) continue;
    if(pass===0&&(biomeOf(x,z,o)!==0||slopeAt(x,z)>1)) continue;     // first try for flat meadow
    if(pass===0&&treeNear(x,z,7)) continue;                            // in an open clearing, not inside a canopy
    return {x:x+.5, z:z+.5};
  }
  return {x:8.5, z:8.5};
}
const SPAWN={x:AIRBASE.x-100+.5, z:AIRBASE.z-36+.5};   // on the air base apron, beside the jets
const COASTER=(function(){
  const ccx=AIRBASE.x-20, ccz=AIRBASE.z-190;              // the coaster cavern runs under the hills north of the air base
  let minG=1e9;
  for(let gx=Math.round(ccx-58);gx<=ccx+58;gx+=4)
  for(let gz=Math.round(ccz-58);gz<=ccz+58;gz+=4) minG=Math.min(minG,heightAt(gx,gz));
  const TOP=Math.max(40, Math.min(minG-6, WH-10));
  const BASE=Math.max(8, TOP-46);

  const pts=[];
  const cur=new THREE.Vector3(ccx, BASE, ccz);
  const UP=new THREE.Vector3(0,1,0);
  let head=0;
  function push(){ pts.push(cur.clone()); }
  push();
  function run(len,turn,rise,steps){
    steps=steps||Math.max(2,Math.round(len/4));
    for(let i=0;i<steps;i++){
      head+=turn/steps;
      cur.x+=Math.cos(head)*(len/steps);
      cur.z+=Math.sin(head)*(len/steps);
      cur.y+=rise/steps;
      push();
    }
  }
  function vloop(r,drift){                    // full vertical loop
    const F=new THREE.Vector3(Math.cos(head),0,Math.sin(head));
    const S=new THREE.Vector3(-Math.sin(head),0,Math.cos(head));
    const c0=cur.clone().addScaledVector(UP,r);
    const steps=24;
    for(let i=1;i<=steps;i++){
      const ang=i/steps*Math.PI*2;
      cur.copy(c0).addScaledVector(UP,-Math.cos(ang)*r)
                  .addScaledVector(F,Math.sin(ang)*r)
                  .addScaledVector(S,drift*(i/steps));
      push();
    }
  }
  function corkscrew(len,r,turns){            // barrel roll along the travel direction
    const F=new THREE.Vector3(Math.cos(head),0,Math.sin(head));
    const S=new THREE.Vector3(-Math.sin(head),0,Math.cos(head));
    const o=cur.clone(), steps=28;
    for(let i=1;i<=steps;i++){
      const t=i/steps, ang=t*Math.PI*2*turns;
      cur.copy(o).addScaledVector(F,len*t)
                 .addScaledVector(S,Math.sin(ang)*r)
                 .addScaledVector(UP,(1-Math.cos(ang))*r);
      push();
    }
  }
  const jumps=[];
  function jump(gapLen,drop){                 // rails stop, cart flies, rails resume
    const ai=pts.length-1;
    cur.x+=Math.cos(head)*gapLen; cur.z+=Math.sin(head)*gapLen; cur.y+=drop;
    push();
    jumps.push({ai:ai, bi:pts.length-1});
  }

  run(24,0,0);                   // station
  run(34,0,30,14);               // lift hill
  run(9,0,2);
  run(30,0,-27,14);              // first drop
  vloop(11,5);                   // VERTICAL LOOP
  run(15,0,5);
  run(16,-2.4,-7,10);            // hairpin left
  run(13,0,6);
  run(9,0,7,5);                  // launch ramp
  jump(18,-6);                   // JUMP
  run(12,0,-3);
  run(15,2.5,-4,10);             // hairpin right
  corkscrew(32,6,1);             // CORKSCREW
  run(13,0,-6);
  run(18,-1.9,-5,11);            // sharp bend
  run(20,0,9,9);                 // camel hump
  run(18,0,-11,9);
  run(16,-1.5,2,9);
  const home=pts[0];
  const lastP=pts[pts.length-1].clone();
  for(let i=1;i<=10;i++){
    const t=i/10;
    const p=new THREE.Vector3().lerpVectors(lastP,home,t);
    p.y+=Math.sin(t*Math.PI)*3;
    pts.push(p);
  }
  let lo=1e9,hi=-1e9;
  for(const p of pts){ lo=Math.min(lo,p.y); hi=Math.max(hi,p.y); }
  const span=Math.max(1,hi-lo), scale=Math.min(1,(TOP-BASE)/span);
  for(const p of pts){ p.y=BASE+(p.y-lo)*scale; }

  const curve=new THREE.CatmullRomCurve3(pts,true,'catmullrom',.5);
  const SAMPLES=600;
  const samples=curve.getSpacedPoints(SAMPLES);
  function uOf(v){
    let best=0,bd=1e9;
    for(let i=0;i<samples.length;i++){ const d=samples[i].distanceToSquared(v); if(d<bd){bd=d;best=i;} }
    return best/SAMPLES;
  }
  const gaps=jumps.map(function(j){ return {u0:uOf(pts[j.ai]), u1:uOf(pts[j.bi])}; });
  const station=curve.getPointAt(0);
  return {curve:curve, samples:samples, station:station, gaps:gaps,
          entrance:{x:Math.round(station.x), z:Math.round(station.z)}};
})();
