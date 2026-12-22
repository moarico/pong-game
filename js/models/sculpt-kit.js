'use strict';
/* ====== SCULPTING: everything that isn't a block is modelled with smooth surfaces ======
   lofts, airfoils, tubes and prisms are built as small parts, coloured per vertex and fused into one mesh per material */
const _hexC={};
function lin3(h){ return _hexC[h]||(_hexC[h]=(function(){ const c=new THREE.Color(h).convertSRGBToLinear(); return [c.r,c.g,c.b]; })()); }
function newPart(){ return {p:[],c:[],i:[]}; }
function pv(g,x,y,z,c){ g.p.push(x,y,z); g.c.push(c[0],c[1],c[2]); return g.p.length/3-1; }
function outward(g){                                       // make every closed part face outwards
  let v=0; const p=g.p, q=g.i;
  for(let k=0;k<q.length;k+=3){ const a=q[k]*3,b=q[k+1]*3,c=q[k+2]*3;
    v+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])-p[a+1]*(p[b]*p[c+2]-p[b+2]*p[c])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]); }
  if(v<0) for(let k=0;k<q.length;k+=3){ const t=q[k]; q[k]=q[k+1]; q[k+1]=t; }
  return g;
}
function skinRings(rings,cols,open){                       // rings of equal length -> a skin, capped at both ends
  const g=newPart(), n=rings[0].length, m=rings.length;
  for(let r=0;r<m;r++) for(let k=0;k<n;k++) pv(g,rings[r][k][0],rings[r][k][1],rings[r][k][2],cols[r]);
  for(let r=0;r<m-1;r++) for(let k=0;k<n;k++){ const a=r*n+k, b=r*n+(k+1)%n, c=a+n, d=b+n; g.i.push(a,b,c, b,d,c); }
  if(!open) for(const e of [0,m-1]){ const R=rings[e], c=[0,0,0]; for(const q of R) for(let j=0;j<3;j++) c[j]+=q[j]/n;
    const s=R.map(function(q){ return pv(g,q[0],q[1],q[2],cols[e]); }), o=pv(g,c[0],c[1],c[2],cols[e]);
    for(let k=0;k<n;k++) e?g.i.push(s[k],s[(k+1)%n],o):g.i.push(s[(k+1)%n],s[k],o); }
  return open?g:outward(g);
}
function sgp(v,e){ return Math.sign(v)*Math.pow(Math.abs(v),e); }
// a loft along z or y. station: [at, halfWidth, up(or front), down(or back), offset, colour, squareness, sideways]
function loft(axis,st,seg,open){
  const R=[], C=[]; seg=seg||20;
  for(const s of st){ const e=2/(s[6]||2), r=[], ox=s[7]||0;
    for(let k=0;k<seg;k++){ const t=k/seg*6.28319, a=sgp(Math.cos(t),e)*s[1]+ox, q=sgp(Math.sin(t),e), b=(q>0?q*s[2]:q*s[3])+(s[4]||0);
      r.push(axis==='z'?[a,b,s[0]]:[a,s[0],-b]); }
    R.push(r); C.push(lin3(s[5])); }
  return skinRings(R,C,open);
}
function smoothPath(pts,n){ const c=new THREE.CatmullRomCurve3(pts.map(function(p){ return new THREE.Vector3(p[0],p[1],p[2]); })); return c.getPoints(n); }
function tubeP(pts,rad,col,seg,n){                          // a tapering tube through points
  const P3=n===0?pts.map(function(p){ return new THREE.Vector3(p[0],p[1],p[2]); }):smoothPath(pts,n||10), m=P3.length; seg=seg||8;
  const R=[], C=[], N=new THREE.Vector3(), T=new THREE.Vector3(), Bn=new THREE.Vector3(), pr=new THREE.Vector3();
  const rf=typeof rad==='number'?function(){ return rad; }:function(u){ const f=u*(rad.length-1), i=Math.min(rad.length-2,Math.floor(f)); return rad[i]+(rad[i+1]-rad[i])*(f-i); };
  for(let k=0;k<m;k++){ T.copy(P3[Math.min(m-1,k+1)]).sub(P3[Math.max(0,k-1)]).normalize();
    if(!k){ N.set(Math.abs(T.y)>.9?1:0,Math.abs(T.y)>.9?0:1,0); } N.addScaledVector(T,-N.dot(T)).normalize(); Bn.crossVectors(T,N);
    const r=[], w=rf(k/(m-1)); for(let j=0;j<seg;j++){ const t=j/seg*6.28319; pr.copy(P3[k]).addScaledVector(N,Math.cos(t)*w).addScaledVector(Bn,Math.sin(t)*w); r.push([pr.x,pr.y,pr.z]); }
    R.push(r); if(Array.isArray(col)){ const a=lin3(col[0]), b=lin3(col[1]), u=k/(m-1); C.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u]); } else C.push(lin3(col)); }
  return skinRings(R,C);
}
function rod(a,b,r,col,seg,r2){ return tubeP([a,b],[r,r2===undefined?r:r2],col,seg||10,0); }
function ball(x,y,z,rx,ry,rz,col,seg,noise){
  const g=newPart(), c=lin3(col), w=seg||14, h=Math.max(6,Math.round(w*.7));
  for(let j=0;j<=h;j++) for(let k=0;k<w;k++){ const v=j/h*Math.PI, u=k/w*6.28319; let dx=Math.sin(v)*Math.cos(u), dy=Math.cos(v), dz=Math.sin(v)*Math.sin(u), f=1;
    if(noise){ const s=noise[1]; f=1+(vnoise3(dx*1.7+s,dy*1.7+s*2,dz*1.7)*NZ[0]+NZ[1])*noise[0]*2+(vnoise3(dx*4+s,dy*4,dz*4+s)*NZ[0]+NZ[1])*noise[0]; }
    pv(g,x+dx*rx*f,y+dy*ry*f,z+dz*rz*f,c); }
  for(let j=0;j<h;j++) for(let k=0;k<w;k++){ const a=j*w+k, b=j*w+(k+1)%w; g.i.push(a,b,a+w, b,b+w,a+w); }
  return outward(g);
}
// a wing, fin or blade. station: [x,y,leadingEdgeZ,chord,thickness]
function foil(st,col,tip){
  const n=9, R=[], C=[];
  for(let s=0;s<st.length;s++){ const a=st[Math.max(0,s-1)], b=st[Math.min(st.length-1,s+1)], q=st[s]; let nx=-(b[1]-a[1]), ny=b[0]-a[0]; const l=Math.hypot(nx,ny)||1; nx/=l; ny/=l;
    const r=[]; for(let k=0;k<n*2-2;k++){ const up=k<n, j=up?k:(n*2-2-k), u=.5-.5*Math.cos(j/(n-1)*Math.PI), t=(up?1:-.7)*q[4]*2.6*(.2969*Math.sqrt(u)-.126*u-.3516*u*u+.2843*u*u*u-.1036*u*u*u*u)*1.9;
      r.push([q[0]+nx*t,q[1]+ny*t,q[2]+u*q[3]]); }
    R.push(r); C.push(lin3(tip!==undefined&&s===st.length-1?tip:col)); }
  return skinRings(R,C);
}
function cham(w,d,c,x,z){ x=x||0; z=z||0; const a=w/2,b=d/2; return [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]].map(function(p){ return [p[0]+x,p[1]+z]; }); }
function prism(bot,top,y0,y1,col){                          // crisp-edged plating: bottom outline, top outline
  const g=newPart(), c=lin3(col), n=bot.length;
  for(let k=0;k<n;k++){ const j=(k+1)%n, a=pv(g,bot[k][0],y0,bot[k][1],c), b=pv(g,bot[j][0],y0,bot[j][1],c), d=pv(g,top[k][0],y1,top[k][1],c), e=pv(g,top[j][0],y1,top[j][1],c); g.i.push(a,b,d,b,e,d); }
  for(const q of [[bot,y0,0],[top,y1,1]]){ const s=q[0].map(function(p){ return pv(g,p[0],q[1],p[1],c); }); for(let k=1;k<n-1;k++) q[2]?g.i.push(s[0],s[k],s[k+1]):g.i.push(s[0],s[k+1],s[k]); }
  return outward(g);
}
function xf(g,t,r,s){                                       // move, turn and scale a part
  const m=new THREE.Matrix4().compose(new THREE.Vector3(t[0],t[1],t[2]),new THREE.Quaternion().setFromEuler(new THREE.Euler(r?r[0]:0,r?r[1]:0,r?r[2]:0)),
    typeof s==='number'?new THREE.Vector3(s,s,s):(s?new THREE.Vector3(s[0],s[1],s[2]):new THREE.Vector3(1,1,1))), v=new THREE.Vector3(), o={p:[],c:g.c,i:g.i};
  for(let k=0;k<g.p.length;k+=3){ v.set(g.p[k],g.p[k+1],g.p[k+2]).applyMatrix4(m); o.p.push(v.x,v.y,v.z); }
  return o;
}
function mir(g){ const o={p:g.p.slice(),c:g.c,i:g.i.slice()}; for(let k=0;k<o.p.length;k+=3) o.p[k]=-o.p[k]; for(let k=0;k<o.i.length;k+=3){ const t=o.i[k]; o.i[k]=o.i[k+1]; o.i[k+1]=t; } return o; }
function both(list){ const o=[]; for(const g of list) o.push(g,mir(g)); return o; }
function fuse(parts){
  let nv=0, ni=0; for(const g of parts){ nv+=g.p.length; ni+=g.i.length; }
  const p=new Float32Array(nv), c=new Float32Array(nv), ix=new Uint32Array(ni); let a=0, b=0;
  for(const g of parts){ p.set(g.p,a); c.set(g.c,a); for(let k=0;k<g.i.length;k++) ix[b+k]=g.i[k]+a/3; a+=g.p.length; b+=g.i.length; }
  const G=new THREE.BufferGeometry(); G.setAttribute('position',new THREE.BufferAttribute(p,3)); G.setAttribute('color',new THREE.BufferAttribute(c,3)); G.setIndex(new THREE.BufferAttribute(ix,1));
  G.computeVertexNormals(); G.computeBoundingSphere(); return G;
}
function sculpt(parts,mat){ const m=new THREE.Mesh(parts.isBufferGeometry?parts:fuse(parts),mat); m.castShadow=mat!==SM.glow; m.receiveShadow=true; return m; }
