'use strict';
/* ====== ROLLER COASTER: rails, ties, rideable minecart ====== */
const SEG=600;
// parallel-transport frames stay correct through loops and corkscrews,
// where a naive "up is +Y" orientation falls apart
const FRAMES=(function(){
  const fr=COASTER.curve.computeFrenetFrames(SEG,true);
  const up=new THREE.Vector3(0,1,0);
  const T0=fr.tangents[0], N0=fr.normals[0], B0=fr.binormals[0];
  const perp=up.clone().addScaledVector(T0,-up.dot(T0));
  if(perp.lengthSq()>1e-6){
    perp.normalize();
    const ang=Math.atan2(perp.dot(B0), perp.dot(N0));
    const ca=Math.cos(ang), sa=Math.sin(ang);
    for(let i=0;i<=SEG;i++){
      const N=fr.normals[i], B=fr.binormals[i];
      N.set(N.x*ca+B.x*sa, N.y*ca+B.y*sa, N.z*ca+B.z*sa).normalize();
      B.crossVectors(fr.tangents[i],N).normalize();
    }
  }
  return fr;
})();
function frameAt(u){
  const f=((u%1)+1)%1, i=Math.min(SEG,Math.floor(f*SEG));
  return {t:FRAMES.tangents[i], n:FRAMES.normals[i], b:FRAMES.binormals[i]};
}
function inGap(u){
  for(const g of COASTER.gaps){
    if(g.u0<g.u1){ if(u>g.u0&&u<g.u1) return g; }
    else if(u>g.u0||u<g.u1) return g;
  }
  return null;
}
(function buildTrack(){
  const pts=COASTER.curve.getSpacedPoints(SEG);
  const railA=[], railB=[], keep=[];
  for(let i=0;i<SEG;i++){
    const u=i/SEG, f=frameAt(u);
    keep.push(!inGap(u));
    railA.push(pts[i].clone().addScaledVector(f.b, .52));
    railB.push(pts[i].clone().addScaledVector(f.b,-.52));
  }
  const railMat=new THREE.MeshLambertMaterial({color:0x7d858f});
  function addRun(list){
    if(list.length<4) return;
    const c2=new THREE.CatmullRomCurve3(list,false);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(c2,list.length,.1,6,false),railMat));
  }
  for(const rail of [railA,railB]){
    let run=[];
    for(let i=0;i<SEG;i++){
      if(keep[i]) run.push(rail[i]);
      else { addRun(run); run=[]; }
    }
    if(run.length){ let i=0; while(i<SEG&&keep[i]){ run.push(rail[i]); i++; } addRun(run); }
  }
  const P2=[],N2=[],I2=[];
  function quad(p0,p1,p2,p3,n){
    const base=P2.length/3;
    [p0,p1,p2,p3].forEach(function(v){ P2.push(v.x,v.y,v.z); N2.push(n.x,n.y,n.z); });
    I2.push(base,base+1,base+2, base,base+2,base+3);
  }
  for(let i=0;i<SEG;i+=4){
    if(!keep[i]) continue;
    const f=frameAt(i/SEG), c0=pts[i].clone().addScaledVector(f.n,-.1);
    const e=[ c0.clone().addScaledVector(f.b,.68).addScaledVector(f.t,.17),
              c0.clone().addScaledVector(f.b,-.68).addScaledVector(f.t,.17),
              c0.clone().addScaledVector(f.b,-.68).addScaledVector(f.t,-.17),
              c0.clone().addScaledVector(f.b,.68).addScaledVector(f.t,-.17) ];
    const lo=e.map(function(v){ return v.clone().addScaledVector(f.n,-.16); });
    quad(e[0],e[1],e[2],e[3],f.n);
    quad(lo[3],lo[2],lo[1],lo[0],f.n.clone().negate());
    for(let k=0;k<4;k++){
      const k2=(k+1)%4, nn=e[k].clone().sub(c0).normalize();
      quad(e[k],lo[k],lo[k2],e[k2],nn);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(P2,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(N2,3));
  g.setIndex(I2);
  scene.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:0x7a5a32})));
  const markMat=new THREE.MeshBasicMaterial({color:0xffcf3a});
  for(const gp of COASTER.gaps){
    for(const uu of [gp.u0,gp.u1]){
      const p=COASTER.curve.getPointAt(uu), f=frameAt(uu);
      const m=new THREE.Mesh(new THREE.BoxGeometry(2.6,.28,.5),markMat);
      m.position.copy(p).addScaledVector(f.n,.4);
      const back=f.t.clone().negate();
      const right=new THREE.Vector3().crossVectors(f.n,back).normalize();
      m.setRotationFromMatrix(new THREE.Matrix4().makeBasis(right,f.n,back));
      scene.add(m);
    }
  }
})();
