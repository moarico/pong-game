'use strict';
// ----- horizon: a coarse heightfield out to 1.5 km so the world never ends at a fog wall -----
const LOD_S=8, LOD_E=1280, LOD_N=LOD_E*2/LOD_S+1;
U.uLodInner={value:200};
const LOD_VS=`attribute vec4 aCol; varying vec3 vW; varying vec4 vC; varying vec3 vNrm;
void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vC=aCol; vNrm=normal; gl_Position=projectionMatrix*viewMatrix*w; }`;
const LOD_FS=`uniform float uLodInner; varying vec3 vW; varying vec4 vC; varying vec3 vNrm;
`+GLSL_ATMOS+`
void main(){
  vec2 dc=vW.xz-cameraPosition.xz;
  if(dot(dc,dc)<uLodInner*uLodInner) discard;
  vec3 n=normalize(vNrm), col;
  float sh=cloudShade(vW);
  if(vC.a>0.5){
    vec3 V=normalize(cameraPosition-vW);
    float F=0.02+0.98*pow(1.0-max(V.y,0.0),5.0);
    vec3 R=normalize(vec3(-V.x,abs(V.y)+0.02,-V.z));
    float sd=max(dot(R,uSunDir),0.0);
    col=mix(vec3(0.03,0.14,0.22)*(uAmbient+uSunCol*0.5),skyLut(R),F)+uSunCol*(pow(sd,400.0)*8.0+pow(sd,40.0)*0.3)*sh;
  }else{
    // fake the voxel look at a distance: each block gets a flat top or side face and its own tint
    vec3 cell=floor(vW+vec3(0.5,0.0,0.5));
    float hsh=fract(sin(dot(cell.xz,vec2(12.9898,78.233))+cell.y*3.1)*43758.5453);
    bool topF=n.y>0.62;
    vec3 fn=topF?vec3(0.0,1.0,0.0):normalize(abs(n.x)>abs(n.z)?vec3(sign(n.x),0.0,0.0):vec3(0.0,0.0,sign(n.z)));
    vec3 alb=pow(vC.rgb,vec3(2.2))*(0.88+0.24*hsh);
    if(!topF&&vC.g>vC.r*1.2) alb=mix(alb,vec3(0.16,0.10,0.06),0.65);
    float face=topF?1.0:(abs(fn.x)>0.5?0.82:0.9);
    vec3 fr=fract(vW+vec3(0.5,0.0,0.5));
    float edge=topF?min(min(fr.x,1.0-fr.x),min(fr.z,1.0-fr.z)):min(fr.y,1.0-fr.y);
    face*=mix(0.84,1.0,smoothstep(0.02,0.09,edge));
    col=alb*face*(uSunCol*3.2*max(dot(fn,uSunDir),0.0)*sh+uAmbient*(0.55+0.45*fn.y));
  }
  gl_FragColor=vec4(atmosphere(col,vW),1.0);
}`;
const lodMat=new THREE.ShaderMaterial({uniforms:U,vertexShader:LOD_VS,fragmentShader:LOD_FS});
lodMat.userData.atmo=true;
const lodGeo=new THREE.BufferGeometry();
(function(){ const n=LOD_N, idx=new Uint32Array((n-1)*(n-1)*6); let o=0;
  for(let z=0;z<n-1;z++)for(let x=0;x<n-1;x++){ const a=z*n+x, b=a+1, c=a+n, d=c+1; idx[o++]=a; idx[o++]=c; idx[o++]=b; idx[o++]=b; idx[o++]=c; idx[o++]=d; }
  lodGeo.setIndex(new THREE.BufferAttribute(idx,1));
  lodGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*n*3),3));
  lodGeo.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(n*n*3),3,true));
  lodGeo.setAttribute('aCol',new THREE.BufferAttribute(new Uint8Array(n*n*4),4,true)); })();
const lodMesh=new THREE.Mesh(lodGeo,lodMat); lodMesh.frustumCulled=false; lodMesh.visible=false; scene.add(lodMesh);
let lodBuild=null, lodCX=1e9, lodCZ=1e9;
function updateLod(px,pz){
  if(!lodBuild){
    const cx=Math.round(px/256)*256, cz=Math.round(pz/256)*256;
    if(cx===lodCX&&cz===lodCZ) return;
    lodBuild={cx:cx,cz:cz,row:0,h:new Float32Array(LOD_N*LOD_N)};
  }
  const b=lodBuild, t0=performance.now(), n=LOD_N;
  while(b.row<n&&performance.now()-t0<5){
    const wz=b.cz-LOD_E+b.row*LOD_S;
    for(let x=0;x<n;x++) b.h[b.row*n+x]=heightAt(b.cx-LOD_E+x*LOD_S,wz);
    b.row++;
  }
  if(b.row<n) return;
  const P3=lodGeo.attributes.position.array, N3=lodGeo.attributes.normal.array, C4=lodGeo.attributes.aCol.array, H=b.h;
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=z*n+x, h=H[i], wx=b.cx-LOD_E+x*LOD_S, wz=b.cz-LOD_E+z*LOD_S;
    const hl=H[z*n+Math.max(0,x-1)], hr=H[z*n+Math.min(n-1,x+1)], hu=H[Math.max(0,z-1)*n+x], hd=H[Math.min(n-1,z+1)*n+x];
    const water=h<SEA;
    P3[i*3]=x*LOD_S-LOD_E; P3[i*3+1]=water?SEA+.6:h-.2; P3[i*3+2]=z*LOD_S-LOD_E;
    let nx=-(hr-hl)/(2*LOD_S), nz=-(hd-hu)/(2*LOD_S), l=Math.hypot(nx,1,nz);
    if(water){ nx=0; nz=0; l=1; }
    N3[i*3]=Math.round(nx/l*127); N3[i*3+1]=Math.round(127/l); N3[i*3+2]=Math.round(nz/l*127);
    const steep=Math.max(Math.abs(hr-hl),Math.abs(hd-hu))/(2*LOD_S);
    let r,g,bb;
    const bw=biomeW(wx,wz,_bwV), vd=Math.hypot(wx-VOLC.x,wz-VOLC.z);
    if(water){ r=g=bb=0; }
    else if(Math.abs(wx-AIRBASE.x)<=152&&wz>=AIRBASE.z-64&&wz<=AIRBASE.z+12){ r=.27; g=.28; bb=.3; if(wz<AIRBASE.z-24){ r=.62; g=.61; bb=.58; } }
    else if((CASTLE&&Math.abs(wx-CASTLE.x)<=54&&Math.abs(wz-CASTLE.z)<=54)||(KUROGANE&&Math.abs(wx-KUROGANE.x)<=52&&Math.abs(wz-KUROGANE.z)<=52)){ r=.52; g=.51; bb=.48; }
    else if(vd<VOLC.R*.92){ r=.2; g=.19; bb=.19; if(vd<VOLC.CR+12){ r=.55; g=.2; bb=.08; } }
    else if(h<=SEA+1){ r=.86; g=.81; bb=.6; }
    else if(bw.mesa>.5){ const k=Math.floor(h/2)%3; r=[.72,.58,.8][k]; g=[.4,.27,.68][k]; bb=[.22,.2,.6][k]; }
    else if(bw.desert>.5){ r=.86; g=.78; bb=.55; }
    else if(h>=snowLine(wx,wz)||bw.snow>.55){ r=.93; g=.95; bb=.98; if(steep>.9){ r=.55; g=.55; bb=.56; } }
    else if(steep>.38){ r=.5; g=.5; bb=.5; }
    else if(bw.jungle>.5){ r=.18; g=.46; bb=.12; }
    else{ const f=smooth(clamp01((fbm(wx*.0085+700,wz*.0085-410)-.4)/.25)), hi=clamp01((h-DEPTH-44)/12);
      r=.37-.15*f-.05*hi; g=.62-.18*f-.12*hi; bb=.22-.08*f-.03*hi; }
    C4[i*4]=Math.round(r*255); C4[i*4+1]=Math.round(g*255); C4[i*4+2]=Math.round(bb*255); C4[i*4+3]=water?255:0;
  }
  for(const k of ['position','normal','aCol']) lodGeo.attributes[k].needsUpdate=true;
  lodMesh.position.set(b.cx,0,b.cz); lodMesh.updateMatrix(); lodMesh.visible=true;
  lodCX=b.cx; lodCZ=b.cz; lodBuild=null;
}
