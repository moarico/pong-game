'use strict';
/* ============================== CHUNK STREAMING ============================== */
let OFFSETS=[];
function rebuildOffsets(){
  OFFSETS=[];
  for(let dx=-RD;dx<=RD;dx++)for(let dz=-RD;dz<=RD;dz++){
    const d2=dx*dx+dz*dz;
    if(d2<=RD*RD) OFFSETS.push([dx,dz,d2]);          // circular, not square
  }
  OFFSETS.sort(function(a,b){ return a[2]-b[2]; });
}
rebuildOffsets();
function setRenderDistance(i,quiet){
  RDi=(i+RD_STEPS.length)%RD_STEPS.length;
  RD=RD_STEPS[RDi];
  rebuildOffsets();
  U.uLodInner.value=RD*CH-20;
  for(const pl of [P,P2]){ pl.cam.far=2400; pl.cam.updateProjectionMatrix(); }
  if(!quiet) toast('View distance: '+['Near','Far','Very far','Extreme'][RDi]+' ('+(RD*CH)+' blocks)');
}

let frame=0, LOADED_R=0;
const LOADED_AT=new THREE.Vector3();
function updateChunks(){
  const t0=performance.now();
  const anchor=coop&&P2?{x:(P.pos.x+P2.pos.x)/2,z:(P.pos.z+P2.pos.z)/2}:P.pos;
  const pcx=Math.floor(anchor.x/CH), pcz=Math.floor(anchor.z/CH);
  let built=0, gap=-1;
  for(const off of OFFSETS){
    const cx=pcx+off[0], cz=pcz+off[1], c=chunks.get(ck(cx,cz));
    if(c&&c.built) continue;
    if(gap<0) gap=off[2];
    buildChunkMesh(cx,cz);
    built++;
    // spend a fixed slice of each frame on terrain instead of a fixed count
    if(performance.now()-t0>(frame<240?(MOBILE?10:14):(MOBILE?4:7))) break;
  }
  LOADED_R=gap<0?RD*CH:Math.max(0,Math.sqrt(gap)*CH-CH*1.5); LOADED_AT.set(anchor.x,0,anchor.z);
  if(frame%90===0){
    chunks.forEach(function(c,key){
      const parts=key.split(','), dx=parts[0]-pcx, dz=parts[1]-pcz;
      const d2=dx*dx+dz*dz;
      if(c.built&&d2>(RD+2)*(RD+2)){
        for(const m of c.meshes){ scene.remove(m); m.geometry.dispose(); }
        c.meshes=[]; c.built=false;
      }
      // untouched chunks far away can be regenerated later; drop their data
      if(d2>(RD+(MOBILE?4:9))*(RD+(MOBILE?4:9))&&!c.edited) chunks.delete(key);
    });
  }
  if(frame%10===0){                                   // tall grass only near the camera
    const lim=QP.plants/CH+.75;
    chunks.forEach(function(c){ if(c.plant) c.plant.visible=Math.hypot(c.cx-pcx,c.cz-pcz)<=lim; });
  }
}
