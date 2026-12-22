'use strict';
/* ============================== WORLD GEN ============================== */
const DEPTH=170;                           // solid rock stacked under the surface
const CH=16, WH=320, SEA=16+DEPTH;         // chunk size, world height, sea level
const RD_STEPS=[7,11,15,20];               // render distance presets, in chunks
let RDi=MOBILE?0:2, RD=RD_STEPS[RDi];               // start on "Far"
const CAVEBAND=46;                         // caves only live this far under the surface
function hash2(x,z){ let n=(Math.imul(x|0,374761393)+Math.imul(z|0,668265263))|0; n=Math.imul(n^(n>>>13),1274126177); n^=n>>>16; return (n>>>0)/4294967296; }
function smooth(t){ return t*t*(3-2*t); }
function smooth01(v){ v=clamp01(v); return v*v*(3-2*v); }
function vnoise(x,z){ const xi=Math.floor(x), zi=Math.floor(z), u=smooth(x-xi), v=smooth(z-zi);
  const a=hash2(xi,zi), b=hash2(xi+1,zi), c=hash2(xi,zi+1), d=hash2(xi+1,zi+1);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v; }
function fbm(x,z){ let s=0,a=.5,f=1; for(let i=0;i<4;i++){ s+=a*vnoise(x*f,z*f); a*=.5; f*=2; } return s; }
function hash3(x,y,z){ let n=(Math.imul(x|0,374761393)+Math.imul(y|0,1103515245)+Math.imul(z|0,668265263))|0;
  n=Math.imul(n^(n>>>13),1274126177); n^=n>>>16; return (n>>>0)/4294967296; }
function vnoise3(x,y,z){ const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z);
  const u=smooth(x-xi),v=smooth(y-yi),w=smooth(z-zi);
  const c000=hash3(xi,yi,zi),c100=hash3(xi+1,yi,zi),c010=hash3(xi,yi+1,zi),c110=hash3(xi+1,yi+1,zi);
  const c001=hash3(xi,yi,zi+1),c101=hash3(xi+1,yi,zi+1),c011=hash3(xi,yi+1,zi+1),c111=hash3(xi+1,yi+1,zi+1);
  const x00=c000+(c100-c000)*u, x10=c010+(c110-c010)*u, x01=c001+(c101-c001)*u, x11=c011+(c111-c011)*u;
  const y0=x00+(x10-x00)*v, y1=x01+(x11-x01)*v;
  return y0+(y1-y0)*w; }
const NZ=(function(){ let lo=9,hi=-9; for(let i=0;i<400;i++){ const v=vnoise3(i*.37,i*.71,i*.13); lo=Math.min(lo,v); hi=Math.max(hi,v); } return [1/(hi-lo),-(hi+lo)/2/(hi-lo)]; })();   // rescales vnoise3 to -.5...5
function isCave(x,y,z,h){
  if(y<4||y>h) return false;
  if(y<h-CAVEBAND) return false;                       // deep rock stays solid
  if(h<=SEA+2&&y>h-3) return false;                    // never breach the ocean floor
  if(vnoise3(x*.075, y*.11, z*.075)>.73) return true;  // winding tunnels
  return y<h-26 && vnoise3(x*.05+93, y*.07+11, z*.05+57)>.76; // deep caverns
}
function clamp01(v){ return v<0?0:(v>1?1:v); }
function ridged(x,z){ let s=0,a=.55,f=1,w=1;
  for(let i=0;i<5;i++){ let n=1-Math.abs(vnoise(x*f+17*i,z*f-9*i)*2-1); n*=n; n*=w; w=clamp01(n*1.7); s+=n*a; a*=.5; f*=2.03; }
  return s; }
// ---------- one big island in an open sea ----------
const ISLAND_R=720;                                        // the coast wanders around this far from the middle
const VOLC={x:330, z:-300, R:175, CR:20};                 // the volcano: foot radius and crater radius
VOLC.RIM=14+Math.pow(1-VOLC.CR/VOLC.R,1.6)*104; VOLC.LAVA=VOLC.RIM-4;
function islandEdge(x,z){                                 // > 0 on the island, < 0 out at sea (one unit is ~150 blocks)
  const wob=(fbm(x*.0024+900,z*.0024-300)-.5)*320+(fbm(x*.011-60,z*.011+40)-.5)*80;
  return (ISLAND_R+wob-Math.hypot(x,z))/150;
}
// how much of each biome is here; meadows and forest get whatever is left
const BIO_NAMES=['Meadows','Snowy Peaks','Desert','Jungle','Badlands'];
function biomeW(x,z,o){
  const t=fbm(x*.0026+13,z*.0026-71), w=fbm(x*.0029-210,z*.0029+33);
  o.snow=smooth(clamp01((.405-t)/.07));
  o.jungle=smooth(clamp01((t-.52)/.07))*smooth(clamp01((w-.54)/.06));
  o.desert=smooth(clamp01((fbm(x*.0029-900,z*.0029+400)-.535)/.05))*(1-o.snow)*(1-o.jungle);
  o.mesa=smooth(clamp01((fbm(x*.0033+500,z*.0033+800)-.6)/.05))*(1-o.snow)*(1-o.jungle)*(1-o.desert);
  return o;
}
function biomeOf(x,z,o){ biomeW(x,z,o); let best=0, bv=.5;
  if(o.snow>bv){ best=1; bv=o.snow; } if(o.desert>bv){ best=2; bv=o.desert; } if(o.jungle>bv){ best=3; bv=o.jungle; } if(o.mesa>bv){ best=4; } return best; }
function volcanoH(x,z){                                   // the cone with gullies down its flanks and a crater on top
  const dx=x-VOLC.x, dz=z-VOLC.z, d=Math.hypot(dx,dz);
  if(d>=VOLC.R) return -1;
  if(d<VOLC.CR) return VOLC.RIM-15*smooth(1-d/VOLC.CR);
  const f=1-d/VOLC.R;
  return 14+Math.pow(f,1.6)*104+(vnoise(Math.atan2(dz,dx)*6+20,d*.04)-.5)*40*f*(1-f);
}
const _bwH={}, _bwG={}, _bwT={}, _bwV={};
function heightRaw0(x,z){
  const bw=biomeW(x,z,_bwH);
  let h=17+fbm(x*.012+100,z*.012+100)*18;                 // rolling hills
  // mountain ranges: tall and jagged in the cold north, foothills elsewhere
  const mr=smooth(clamp01((fbm(x*.0042+311,z*.0042-127)-.5)/.15));
  const m=Math.max(mr*.6,bw.snow*.95)*(1-bw.desert)*(1-bw.mesa*.8);
  if(m>0.01) h+=m*(6+ridged(x*.0105+50,z*.0105-80)*92*m);
  if(bw.desert>0){                                        // rolling dunes
    const a=x*.045+z*.021+fbm(x*.01,z*.01)*6, dn=Math.abs(Math.sin(a))*.7+fbm(x*.03+9,z*.03)*.6;
    h=h*(1-bw.desert)+(18.5+dn*7)*bw.desert;
  }
  if(bw.mesa>0){                                          // flat-topped mesas with stepped cliffs
    const p=fbm(x*.010+40,z*.010-80), top=smooth(clamp01((p-.47)/.035));
    const mh=Math.floor((20+top*(24+fbm(x*.03,z*.03)*14))/3)*3;
    h=h*(1-bw.mesa)+mh*bw.mesa;
  }
  if(bw.jungle>0) h+=bw.jungle*(fbm(x*.02-30,z*.02+60)-.4)*16;
  const lk=smooth(clamp01((fbm(x*.0065-500,z*.0065+200)-.63)/.07));   // lakes
  if(lk>0) h=h*(1-lk)+10*lk;
  const rv=Math.abs(fbm(x*.0032+77,z*.0032-33)*2-1);      // rivers, cutting canyons through the hills
  if(rv<.06&&h>12){ const rk=smooth(clamp01((rv-.012)/.045)); h=12+(h-12)*rk; }
  const hv=volcanoH(x,z);
  if(hv>h) h=hv;
  // the coast: land slopes down to beaches, the sea floor drops away offshore, a few small islets
  const e=islandEdge(x,z);
  if(e<1.3){
    let floor=12-24*smooth(clamp01(-e/1.4));
    const isl=smooth(clamp01((vnoise(x*.012+50,z*.012+70)-.8)/.09))*smooth(clamp01((-e-.35)/.3));
    if(isl>0) floor+=isl*(22+fbm(x*.04,z*.04)*12);
    const land=smooth(clamp01(e/1.3));
    h=floor+(Math.max(h,17)-floor)*land;
  }
  return DEPTH+Math.min(118,Math.max(2,Math.floor(h)));
}
// orange, red and cream terracotta in bands, the way badland cliffs are layered
const TERRA_SEQ=[50,50,51,52,50,51,53];
function terraBand(x,y,z){ return TERRA_SEQ[((Math.floor((y+vnoise(x*.015,z*.015)*4)/2)%7)+7)%7]; }
// heightAt is hit thousands of times per chunk (trees, structures, slopes): cache it
const HC_SIZE=1<<18, hcX=new Int32Array(HC_SIZE).fill(0x7fffffff), hcZ=new Int32Array(HC_SIZE), hcV=new Int16Array(HC_SIZE);
function heightAt(x,z){
  x=Math.floor(x); z=Math.floor(z);
  const k=((Math.imul(x,73856093)^Math.imul(z,19349663))>>>0)&(HC_SIZE-1);
  if(hcX[k]===x&&hcZ[k]===z) return hcV[k];
  const v=heightRaw(x,z); hcX[k]=x; hcZ[k]=z; hcV[k]=v; return v;
}
function snowLine(x,z){ return DEPTH+60+Math.floor(vnoise(x*.03+40,z*.03-70)*10); }
function slopeAt(x,z){ return Math.max(Math.abs(heightAt(x+1,z)-heightAt(x-1,z)), Math.abs(heightAt(x,z+1)-heightAt(x,z-1))); }
function treeAt(x,z){
  if(inPlateau(x,z,6)) return null;
  const h=heightAt(x,z);
  if(h<=SEA+1||h>=snowLine(x,z)-3) return null;
  if(Math.hypot(x-VOLC.x,z-VOLC.z)<VOLC.R*.9) return null;
  const bw=biomeW(x,z,_bwT);
  if(bw.desert>.5||bw.mesa>.5) return null;
  const forest=fbm(x*.0085+700, z*.0085-410);
  let p=.0035+Math.max(0,forest-.4)*.17;
  if(h>DEPTH+46) p=p*1.25+.004;
  if(bw.jungle>.5) p=Math.max(p,.045);
  if(bw.snow>.5) p=Math.max(p,.012);
  if(hash2(x*7+5310, z*11-7741)>=p) return null;
  if(slopeAt(x,z)>2) return null;
  const r=hash2(x+91,z*3+17), r2=hash2(x*5-3,z+77);
  if(bw.jungle>.5) return r<.25?{k:'bush', th:1}:{k:'jungle', th:11+Math.floor(r2*9)};
  if(h>DEPTH+44||bw.snow>.5) return {k:'spruce', th:7+Math.floor(r2*6)};
  if(forest>.52&&r<.32) return {k:'birch', th:5+Math.floor(r2*3)};
  if(r>.86) return {k:'bigoak', th:7+Math.floor(r2*3)};
  return {k:'oak', th:4+Math.floor(r2*3)};
}
const SPRUCE_R=[0,1,1,2,1,2,3,2,3,3,2,3,3,2,3];
function stampTree(tr,wx,wz,h,set){
  const th=tr.th;
  if(tr.k==='spruce'){
    const top=h+th+1;
    for(let y=h+3;y<=top;y++){
      const r=SPRUCE_R[Math.min(top-y,SPRUCE_R.length-1)];
      for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++)
        if(dx*dx+dz*dz<=r*r+r*.8) set(wx+dx,y,wz+dz,B.SPRUCE_LEAF,true);
    }
    set(wx,top+1,wz,B.SPRUCE_LEAF,true);
    for(let dy=1;dy<=th;dy++) set(wx,h+dy,wz,B.SPRUCE_LOG,false);
  }else if(tr.k==='jungle'){                       // tall trunk, a broad crown and leaves trailing down like vines
    const cy=h+th;
    for(let dy=-2;dy<=2;dy++)for(let dx=-5;dx<=5;dx++)for(let dz=-5;dz<=5;dz++){
      const d=(dx*dx+dz*dz)/22+dy*dy/4.5;
      if(d>1) continue;
      if(d>.7&&hash2(wx+dx*13+dy*7,wz+dz*11-dy*3)<.4) continue;
      set(wx+dx,cy+dy,wz+dz,B.LEAF,true);
      if(dy===-2&&d>.55&&hash2(wx+dx*5,wz+dz*9)<.3) for(let k=1;k<=1+Math.floor(hash2(wx+dx,wz+dz)*4);k++) set(wx+dx,cy-2-k,wz+dz,B.LEAF,true);
    }
    for(let dy=1;dy<=th;dy++) set(wx,h+dy,wz,B.LOG,false);
    if(th>14) for(const bd of [[1,0],[-1,0],[0,1],[0,-1]]) if(hash2(wx+bd[0]*3,wz+bd[1]*5)<.6) set(wx+bd[0],h+1,wz+bd[1],B.LOG,false);
  }else if(tr.k==='bush'){
    set(wx,h+1,wz,B.LEAF,true);
    for(const bd of [[1,0],[-1,0],[0,1],[0,-1]]) if(hash2(wx*3+bd[0],wz*5+bd[1])<.6) set(wx+bd[0],h+1,wz+bd[1],B.LEAF,true);
    if(hash2(wx,wz*7)<.5) set(wx,h+2,wz,B.LEAF,true);
  }else if(tr.k==='bigoak'){
    const cy=h+th-1;
    for(let dy=-3;dy<=3;dy++)for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
      const d=(dx*dx+dz*dz)/11.5+dy*dy/6.8;
      if(d>1) continue;
      if(d>.68&&hash2(wx+dx*13+dy*7,wz+dz*11-dy*3)<.38) continue;
      set(wx+dx,cy+dy,wz+dz,B.LEAF,true);
    }
    for(let dy=1;dy<=th;dy++) set(wx,h+dy,wz,B.LOG,false);
    for(const bd of [[1,0],[-1,0],[0,1],[0,-1]]) if(hash2(wx+bd[0]*5,wz+bd[1]*7)<.5) set(wx+bd[0],h+th-2,wz+bd[1],B.LOG,false);
  }else{
    const leaf=tr.k==='birch'?B.BIRCH_LEAF:B.LEAF, log=tr.k==='birch'?B.BIRCH_LOG:B.LOG;
    for(let dy=th-2;dy<=th+1;dy++){
      const rad=dy>=th?1:2, y=h+dy;
      for(let dx=-rad;dx<=rad;dx++)for(let dz=-rad;dz<=rad;dz++){
        if(Math.abs(dx)===rad&&Math.abs(dz)===rad&&hash2(wx+dx*3,wz+dz*5+dy)<0.5) continue;
        set(wx+dx,y,wz+dz,leaf,true);
      }
    }
    for(let dy=1;dy<=th;dy++) set(wx,h+dy,wz,log,false);
  }
}
