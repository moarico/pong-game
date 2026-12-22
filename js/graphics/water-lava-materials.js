'use strict';
// ---------- water: reflective, depth-tinted, sun glints, shore foam ----------
const FLUID_VS=`attribute vec4 aLight;
varying vec3 vW; varying vec4 vL; varying vec3 vN;
void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vL=aLight; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }`;
const WATER_VS=`attribute vec4 aLight; uniform float uTime; uniform float uWaterY; uniform float uWave;
varying vec3 vW; varying vec4 vL; varying vec3 vN; varying float vVZ;
void main(){
  vec4 w=modelMatrix*vec4(position,1.0);
  if(abs(w.y-uWaterY)<0.04){                       // a gentle swell rolls across open water
    float sw=sin(w.x*0.45+uTime*1.1)*0.5+sin(w.z*0.38-uTime*0.9)*0.35+sin((w.x-w.z)*0.21+uTime*0.6)*0.45;
    w.y+=sw*0.028*uWave;
  }
  vW=w.xyz; vL=aLight; vN=normal; vec4 vp=viewMatrix*w; vVZ=-vp.z; gl_Position=projectionMatrix*vp;
}`;
const WATER_FS=`uniform sampler2D uWaterN; uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn; uniform float uWaterY;
uniform vec4 uRip[16]; uniform float uRain;
uniform sampler2D tOpaque; uniform sampler2D tDepthLin; uniform float uRefrOn; uniform vec2 uRes;
varying vec3 vW; varying vec4 vL; varying vec3 vN; varying float vVZ;
`+GLSL_ATMOS+`
vec2 wN(vec2 uv){ return texture(uWaterN,uv).xy*2.0-1.0; }
vec2 stillN(vec2 p){
  return wN(p*0.035+uTime*vec2(0.010,0.006))*0.55+wN(p*0.09-uTime*vec2(0.007,0.012))*0.35+wN(p*0.016+uTime*vec2(-0.003,0.005))*0.7;
}
// flow mapping: two copies of the ripples slide downstream half a cycle apart and cross-fade
vec2 flowN(vec2 p, vec2 v){
  float t=uTime*0.8, p0=fract(t), p1=fract(t+0.5), b=abs(1.0-2.0*p0);
  vec2 a=wN(p*0.11-v*p0)*0.8+wN(p*0.23-v*p0*1.3+0.31)*0.5;
  vec2 c=wN(p*0.11-v*p1+0.5)*0.8+wN(p*0.23-v*p1*1.3+0.81)*0.5;
  return mix(a,c,b);
}
// rings spreading out from splashes, swimmers and anything that lands in the water
vec2 ripples(vec2 p){
  vec2 g=vec2(0.0);
  for(int i=0;i<16;i++){
    vec4 r=uRip[i]; float age=uTime-r.z;
    if(age<0.0||age>3.5) continue;
    vec2 d=p-r.xy; float dl=length(d)+1e-3, x=dl-age*1.7;
    if(abs(x)>1.0) continue;
    g+=d/dl*sin(x*15.0)*exp(-x*x*5.0)*exp(-age*1.1)*r.w/(1.0+age*1.5);
  }
  return g;
}
vec2 rainRip(vec2 p){
  vec2 g=vec2(0.0);
  for(int l=0;l<2;l++){
    vec2 q=p*(1.7+float(l)*0.9)+float(l)*7.31, c=floor(q), f=fract(q)-0.5;
    vec3 h=fract(vec3(c.xyx)*vec3(0.1031,0.1030,0.0973)); h+=dot(h,h.yzx+33.33); h=fract((h.xxy+h.yzz)*h.zyx);
    float t=fract(uTime*1.4+h.z); vec2 d=f-(h.xy-0.5)*0.5; float dl=length(d)+1e-3, x=dl-t*0.42;
    g+=d/dl*sin(x*55.0)*exp(-x*x*500.0)*(1.0-t)*(1.0-t);
  }
  return g;
}
void main(){
  vec3 dv=cameraPosition-vW; float dist=length(dv); vec3 V=dv/dist;
  bool top=vN.y>0.5, under=!gl_FrontFacing, fall=vL.w>0.5;
  vec2 fl=top?vN.xz*(127.0/7.0/16.0):vec2(0.0);     // the surface slope: which way the water runs and how fast
  float sp=length(fl), foam=0.0;
  vec3 n;
  if(top){
    float k=mix(0.45,0.1,clamp(dist/220.0,0.0,1.0));
    vec2 g=stillN(vW.xz)*k;
    if(sp>0.004) g=mix(g,flowN(vW.xz,fl*7.0)*0.75,smoothstep(0.004,0.05,sp));
    if(dist<90.0){ g+=ripples(vW.xz)*0.9; if(uRain>0.01) g+=rainRip(vW.xz)*0.6*uRain*vL.y; }
    n=normalize(vec3(g.x,1.0,g.y));
    float fz=texture(uWaterN,vW.xz*0.21-fl*uTime*3.5).z;
    foam=smoothstep(0.06,0.3,sp)*smoothstep(0.42,0.7,fz)*0.85;
  }else if(fall){                                    // a waterfall: white streaks racing down the sheet
    float hc=vW.x+vW.z;
    float s1=texture(uWaterN,vec2(hc*0.31,vW.y*0.045+uTime*0.62)).z, s2=texture(uWaterN,vec2(hc*0.73+0.3,vW.y*0.08+uTime*1.05)).z;
    vec2 gn=wN(vec2(hc*0.5,vW.y*0.06+uTime*0.8));
    n=normalize(vN+vec3(gn.x*abs(vN.z),gn.y,gn.x*abs(vN.x))*0.35);
    foam=smoothstep(0.38,0.72,s1*0.6+s2*0.55)*0.85+0.2;
  }else n=normalize(vN);
  if(under) n=-n;
  float cosT=clamp(dot(n,V),0.0,1.0);
  float F=0.02+0.98*pow(1.0-cosT,5.0);
  if(under&&cosT<0.66) F=1.0;
  vec3 R=reflect(-V,n);
  float sky=vL.y;
  vec3 refl;
  if(!under){
    vec3 Rs=normalize(vec3(R.x,abs(R.y)+0.02,R.z));
    refl=skyLut(Rs);
    vec2 cq=vW.xz+Rs.xz*((uCloud.x-uWaterY)/max(Rs.y,0.05));
    refl=mix(refl,uSunCol*0.9+uAmbient*1.1,cloudCover(cq)*0.8*smoothstep(0.0,0.15,Rs.y));
    if(uReflOn>0.5&&top&&abs(vW.y-uWaterY)<0.3){
      vec4 rc=uReflMat*vec4(vW,1.0);
      vec2 ruv=rc.xy/rc.w+n.xz*0.05*(1.0-clamp(dist/250.0,0.0,1.0));
      refl=texture(uRefl,clamp(ruv,0.001,0.999)).rgb;
    }
    refl*=mix(0.08,1.0,sky);
  }else refl=vec3(0.01,0.05,0.06)*uAmbient*4.0;
  float sd=max(dot(R,uSunDir),0.0);
  vec3 spec=under?vec3(0.0):uSunCol*(pow(sd,2200.0)*70.0+pow(sd,180.0)*1.0)*sky*cloudShade(vW)*(1.0-uRain*0.8);
  vec3 lightIn=uAmbient*(0.3+0.9*sky)+uSunCol*max(uSunDir.y,0.0)*1.1*sky;
  if(uRefrOn>0.5&&!under&&!fall){
    // look through the surface at what lies beneath, bent by the waves; the deeper it is, the more the water swallows
    vec2 suv=gl_FragCoord.xy/uRes;
    float th0=max(texture(tDepthLin,suv).r-vVZ,0.0);
    vec2 ruv=suv+n.xz*0.045*clamp(th0*0.5,0.0,1.0)/max(vVZ*0.05,1.0);
    if(texture(tDepthLin,ruv).r<vVZ) ruv=suv;                 // never pull in things standing in front of the water
    float th=max(texture(tDepthLin,ruv).r-vVZ,0.0);
    vec3 below=texture(tOpaque,ruv).rgb;
    vec3 trans=exp(-th*vec3(0.46,0.13,0.075));                // red goes first, blue-green carries furthest
    vec3 refr=below*trans+vec3(0.012,0.085,0.125)*lightIn*2.4*(1.0-exp(-th*0.2));
    float wv=texture(uWaterN,vW.xz*0.12+uTime*vec2(0.02,0.013)).z;
    float shore=smoothstep(0.6,0.0,th)*smoothstep(0.4,0.75,wv+0.22*sin(th*13.0-uTime*1.8));   // foam where it laps the shore
    foam=max(foam,shore*0.6);
    vec3 col=mix(refr,atmosphere(refl,vW),F)+(spec+foam*lightIn*1.1)*(1.0-fogAmt(vW));
    gl_FragColor=vec4(col,1.0);
    return;
  }
  float depth=fall?1.5:vL.x*12.0;
  vec3 bodyC=mix(vec3(0.16,0.62,0.55),vec3(0.035,0.22,0.34),1.0-exp(-depth*0.25));
  float alpha=mix(0.55,0.94,1.0-exp(-depth*0.25));
  if(top&&!under&&sp<0.004){ float fn=texture(uWaterN,vW.xz*0.08+uTime*0.012).z; foam=smoothstep(0.35,0.0,depth)*smoothstep(0.45,0.8,fn)*0.45; }
  vec3 col=mix(bodyC*lightIn,refl,F)+spec+foam*lightIn*1.1;
  alpha=clamp(max(alpha,F)+foam,0.0,1.0);
  if(!under) col=atmosphere(col,vW);
  gl_FragColor=vec4(col,alpha);
}`;
const matWater=new THREE.ShaderMaterial({uniforms:U,vertexShader:WATER_VS,fragmentShader:WATER_FS,
  transparent:true,depthWrite:false,side:THREE.DoubleSide});
matWater.userData.atmo=true;
// ---------- lava: self-lit, slowly churning crust ----------
const LAVA_FS=`varying vec3 vW; varying vec4 vL; varying vec3 vN;
`+GLSL_ATMOS+`
void main(){
  bool top=vN.y>0.5;
  vec2 p=abs(vN.y)>0.5?vW.xz:(abs(vN.x)>0.5?vec2(vW.z,vW.y*1.6):vec2(vW.x,vW.y*1.6));
  if(vL.w>0.5) p.y+=uTime*0.8;                                // a lava fall streams downward
  else if(top) p-=vN.xz*(127.0/7.0/16.0)*uTime*1.6;          // the crust drifts down the slope
  p=floor(p*24.0)/24.0;
  float t=uTime;
  float h=texture(uNoise,p*0.07+vec2(t*0.006,t*0.004)).r*0.6+texture(uNoise,p*0.19-vec2(t*0.009,-t*0.005)).g*0.4
         +texture(uNoise,p*0.45+vec2(t*0.02,0.0)).b*0.15;
  vec3 glow=mix(vec3(1.3,0.16,0.012),vec3(3.0,1.15,0.2),smoothstep(0.42,0.85,h));
  vec3 col=mix(glow,vec3(0.09,0.012,0.004),smoothstep(0.36,0.22,h)*0.9)*(0.9+0.1*sin(t*2.3+h*12.0));
  gl_FragColor=vec4(atmosphere(col,vW),1.0);
}`;
const matLava=new THREE.ShaderMaterial({uniforms:U,vertexShader:FLUID_VS,fragmentShader:LAVA_FS});
matLava.userData.atmo=true;

// [dir, 4 corners (c00,c10,c01,c11), shade, tile slot]
const FACES=[
  [[0,1,0],  [[0,1,1],[1,1,1],[0,1,0],[1,1,0]], 1.0, 0],
  [[0,-1,0], [[0,0,0],[1,0,0],[0,0,1],[1,0,1]], 0.5, 2],
  [[0,0,1],  [[0,0,1],[1,0,1],[0,1,1],[1,1,1]], 0.8, 1],
  [[0,0,-1], [[1,0,0],[0,0,0],[1,1,0],[0,1,0]], 0.8, 1],
  [[1,0,0],  [[1,0,1],[1,0,0],[1,1,1],[1,1,0]], 0.65,1],
  [[-1,0,0], [[0,0,0],[0,0,1],[0,1,0],[0,1,1]], 0.65,1],
];
// per face, per corner: the two in-plane neighbour offsets used for smooth lighting and AO
const FACE_AO=FACES.map(function(F){ const dir=F[0], ta=[]; for(let i=0;i<3;i++) if(dir[i]===0) ta.push(i);
  return F[1].map(function(cn){ const o1=[0,0,0], o2=[0,0,0]; o1[ta[0]]=cn[ta[0]]?1:-1; o2[ta[1]]=cn[ta[1]]?1:-1; return [o1,o2]; }); });
const CORNER_UV=[[0,1],[1,1],[0,0],[1,0]];      // texture arrays store rows top-down
const AOV=[255,196,156,118];
const YSTRIDE=CH*CH;
function faceVisible(cur,nb){
  if(nb===B.AIR||nb===B.FIRE) return true;
  if(OPAQUE[nb]) return false;
  if(nb===cur) return false;              // water-water, leaf-leaf, glass-glass
  const ck=DEFS[cur].kind, nk=DEFS[nb].kind;
  if(ck==='water') return nk!=='lava'&&!WATERY[nb];
  if(ck==='lava') return !LAVAY[nb];
  return true;
}

// compact vertices: Int16 positions in 1/16 block, Int8 normals, Uint8 uv / tile / light
function MeshBuf(){ this.cap=8192; this.n=0; this.alloc(this.cap); }
MeshBuf.prototype.alloc=function(cap){
  const o=this.n?this:null, p=new Int16Array(cap*3), nr=new Int8Array(cap*3), uv=new Uint8Array(cap*2), t=new Uint8Array(cap), lt=new Uint8Array(cap*4);
  if(o){ p.set(this.pos); nr.set(this.nrm); uv.set(this.uv); t.set(this.tile); lt.set(this.lt); }
  this.pos=p; this.nrm=nr; this.uv=uv; this.tile=t; this.lt=lt; this.cap=cap;
};
MeshBuf.prototype.v=function(x,y,z,nx,ny,nz,u,v,t,a,s,b,w){
  if(this.n>=this.cap) this.alloc(this.cap*2);
  const n=this.n++, i3=n*3, i2=n*2, i4=n*4;
  this.pos[i3]=x; this.pos[i3+1]=y; this.pos[i3+2]=z;
  this.nrm[i3]=nx; this.nrm[i3+1]=ny; this.nrm[i3+2]=nz;
  this.uv[i2]=u; this.uv[i2+1]=v; this.tile[n]=t;
  this.lt[i4]=a; this.lt[i4+1]=s; this.lt[i4+2]=b; this.lt[i4+3]=w;
};
const MBUF={opaque:new MeshBuf(), cutout:new MeshBuf(), plant:new MeshBuf(), water:new MeshBuf(), lava:new MeshBuf()};
const KIND_MAT={opaque:matSolid, cutout:matCutout, plant:matPlant, water:matWater, lava:matLava};
function freeArray(){ this.array=null; }
function geoFrom(mb){
  const n=mb.n, geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(mb.pos.slice(0,n*3),3));
  geo.setAttribute('normal',new THREE.BufferAttribute(mb.nrm.slice(0,n*3),3,true));
  geo.setAttribute('uv',new THREE.BufferAttribute(mb.uv.slice(0,n*2),2));
  geo.setAttribute('aTile',new THREE.BufferAttribute(mb.tile.slice(0,n),1));
  geo.setAttribute('aLight',new THREE.BufferAttribute(mb.lt.slice(0,n*4),4,true));
  const q=n>>2, idx=n>65535?new Uint32Array(q*6):new Uint16Array(q*6);
  for(let i=0,b=0;i<q;i++,b+=4){ const o=i*6; idx[o]=b; idx[o+1]=b+1; idx[o+2]=b+2; idx[o+3]=b+2; idx[o+4]=b+1; idx[o+5]=b+3; }
  geo.setIndex(new THREE.BufferAttribute(idx,1));
  geo.computeBoundingSphere();
  for(const k in geo.attributes) geo.attributes[k].onUpload(freeArray);
  geo.index.onUpload(freeArray);
  return geo;
}

// lava light: flood-fill a 15-level light field around the chunk (only when lava is near)
let BLQ=new Int32Array(1);
function computeBlockLight(DA,y0,y1){
  const W=46, A=W*W, ny=y1-y0+1, vol=A*ny, L=new Uint8Array(vol), OP=new Uint8Array(vol);
  if(BLQ.length<vol) BLQ=new Int32Array(vol);
  const q=BLQ; let qh=0, qt=0;
  for(let yy=0;yy<ny;yy++){ const yo=(y0+yy)<<8;
    for(let z=0;z<W;z++){ const wz=z-15, zr=((wz>>4)+1)*3, zo=(wz&15)<<4;
      for(let x=0;x<W;x++){ const wx=x-15, b=DA[((wx>>4)+1)+zr][(wx&15)+zo+yo], i=x+z*W+yy*A;
        if(OPAQUE[b]) OP[i]=1;
        if(EMIT[b]){ L[i]=EMIT[b]; q[qt++]=i; } } } }
  while(qh<qt){
    const i=q[qh++], l=L[i]-1; if(l<=0) continue;
    const x=i%W, z=((i/W)|0)%W, yy=(i/A)|0;
    let j;
    if(x>0){ j=i-1; if(!OP[j]&&L[j]<l){ L[j]=l; q[qt++]=j; } }
    if(x<W-1){ j=i+1; if(!OP[j]&&L[j]<l){ L[j]=l; q[qt++]=j; } }
    if(z>0){ j=i-W; if(!OP[j]&&L[j]<l){ L[j]=l; q[qt++]=j; } }
    if(z<W-1){ j=i+W; if(!OP[j]&&L[j]<l){ L[j]=l; q[qt++]=j; } }
    if(yy>0){ j=i-A; if(!OP[j]&&L[j]<l){ L[j]=l; q[qt++]=j; } }
    if(yy<ny-1){ j=i+A; if(!OP[j]&&L[j]<l){ L[j]=l; q[qt++]=j; } }
  }
  return L;
}

const SKYH=new Int16Array(22*22), SKYMH=new Int16Array(18*18);
