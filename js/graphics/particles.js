'use strict';
/* ====== PARTICLES: fire, smoke, sparks, dust, debris ====== */
const PCOLORS={1:0x6aa84f,2:0x8a5f3c,3:0x8a8a8a,4:0xd9cf94,6:0x6b4a2a,7:0x3e7a2a,8:0xb08850,9:0x7d7d7d,10:0xcfe9ff,11:0xa04a3c,12:0xf4fbff,13:0x383838,14:0x555555,15:0xc89e7a,16:0x5fe3e0,17:0xf0c93c,18:0xe0d6a8,19:0xc4352b,20:0x8d1f18,21:0x2f3338,
  22:0x5fa23a,23:0xd42a1e,24:0xf5d23a,25:0xf4f4ee,26:0xff8a20,27:0xff6a10,28:0xe2ddd0,29:0x80b048,30:0x3f2b18,31:0x284a2a,32:0x7d7873,33:0xffd36a};
Object.assign(PCOLORS,{65:0x7c868f,66:0x40444a,67:0xe2b828,68:0x3a3b3e,69:0xecebe4,70:0xefebe1,71:0x4c5866,72:0x2b1f18,73:0xc5b779,
  74:0xf0b0c4,75:0xc4301c,76:0x8d8b84,77:0x8b2c24,78:0xff9a30,79:0x3c4552,80:0x9c1b1b,81:0xb9b7b1});
const PT={FIRE:0,SPARK:1,FLASH:2,SMOKE:3,DUST:4,STEAM:5,SPLASH:6,BUBBLE:7,GLOW:8};
const PART_VS=`attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iMisc;
varying vec2 vUv; varying vec4 vCol; varying vec3 vW; varying vec2 vSE;
void main(){
  vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  float c=cos(iMisc.y), s=sin(iMisc.y);
  vec2 q=vec2(c*position.x-s*position.y,s*position.x+c*position.y)*iMisc.x;
  vec3 w=iPos+rt*q.x+up*q.y;
  vW=w; vUv=uv; vCol=iCol; vSE=iMisc.zw;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);
}`;
const PART_ALPHA_FS=`varying vec2 vUv; varying vec4 vCol; varying vec3 vW; varying vec2 vSE;
`+GLSL_ATMOS+`
void main(){
  vec2 p=vUv*2.0-1.0; float r=length(p);
  float n=texture(uNoise,vUv*0.32+vSE.x*vec2(1.0,1.7)).r*0.65+texture(uNoise,vUv*0.8+vSE.x*3.1).g*0.35;
  float a=smoothstep(1.0,0.2,r)*smoothstep(0.1,0.6,n+0.4*(1.0-r))*vCol.a;
  if(a<0.004) discard;
  vec3 lit=vCol.rgb*(uAmbient*1.2+uSunCol*1.4*max(uSunDir.y+0.15,0.0)*cloudShade(vW))+vec3(3.0,1.15,0.3)*vSE.y;
  gl_FragColor=vec4(atmosphere(lit,vW),a);
}`;
const PART_ADD_FS=`varying vec2 vUv; varying vec4 vCol; varying vec3 vW; varying vec2 vSE;
`+GLSL_ATMOS+`
void main(){
  vec2 p=vUv*2.0-1.0; float r=length(p);
  float n=texture(uNoise,vUv*0.4+vSE.x*vec2(1.3,0.7)).g;
  float a=smoothstep(1.0,0.0,r); a*=a*(0.55+0.9*n);
  gl_FragColor=vec4(vCol.rgb*a*vCol.a*(1.0-fogAmt(vW)),1.0);
}`;
function PSys(max,additive){
  this.max=max; this.n=0; this.additive=additive;
  this.p=new Float32Array(max*3); this.v=new Float32Array(max*3); this.c=new Float32Array(max*3);
  this.life=new Float32Array(max); this.ml=new Float32Array(max); this.s0=new Float32Array(max); this.s1=new Float32Array(max);
  this.rot=new Float32Array(max); this.rv=new Float32Array(max); this.kind=new Uint8Array(max); this.seed=new Float32Array(max);
  this.drag=new Float32Array(max); this.grav=new Float32Array(max); this.em=new Float32Array(max); this.a0=new Float32Array(max);
  this.order=new Int32Array(max); this.dist=new Float32Array(max);
  const g=new THREE.InstancedBufferGeometry(), base=new THREE.PlaneGeometry(1,1);
  g.setIndex(base.index); g.setAttribute('position',base.attributes.position); g.setAttribute('uv',base.attributes.uv);
  this.iPos=new THREE.InstancedBufferAttribute(new Float32Array(max*3),3); this.iPos.setUsage(THREE.DynamicDrawUsage);
  this.iCol=new THREE.InstancedBufferAttribute(new Float32Array(max*4),4); this.iCol.setUsage(THREE.DynamicDrawUsage);
  this.iMisc=new THREE.InstancedBufferAttribute(new Float32Array(max*4),4); this.iMisc.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPos',this.iPos); g.setAttribute('iCol',this.iCol); g.setAttribute('iMisc',this.iMisc);
  g.instanceCount=0; this.geo=g;
  const m=new THREE.ShaderMaterial({uniforms:U,vertexShader:PART_VS,fragmentShader:additive?PART_ADD_FS:PART_ALPHA_FS,transparent:true,depthWrite:false});
  if(additive){ m.blending=THREE.CustomBlending; m.blendSrc=THREE.OneFactor; m.blendDst=THREE.OneFactor; }
  m.userData.atmo=true;
  this.mesh=new THREE.Mesh(g,m); this.mesh.frustumCulled=false; this.mesh.renderOrder=additive?4:3; this.mesh.layers.set(4); scene.add(this.mesh);
}
PSys.prototype.spawn=function(kind,x,y,z,vx,vy,vz,life,s0,s1,r,g,b,a,drag,grav,em){
  let i=this.n;
  if(i>=this.max){ i=Math.floor(Math.random()*this.max); } else this.n++;
  const i3=i*3;
  this.p[i3]=x; this.p[i3+1]=y; this.p[i3+2]=z; this.v[i3]=vx; this.v[i3+1]=vy; this.v[i3+2]=vz;
  this.c[i3]=r; this.c[i3+1]=g; this.c[i3+2]=b; this.a0[i]=a;
  this.life[i]=0; this.ml[i]=life; this.s0[i]=s0; this.s1[i]=s1; this.kind[i]=kind; this.seed[i]=Math.random();
  this.rot[i]=Math.random()*6.283; this.rv[i]=(Math.random()-.5)*(kind===PT.SMOKE?.6:2);
  this.drag[i]=drag; this.grav[i]=grav; this.em[i]=em||0;
};
PSys.prototype.kill=function(i){
  const j=--this.n; if(i===j) return;
  const i3=i*3, j3=j*3;
  for(let k=0;k<3;k++){ this.p[i3+k]=this.p[j3+k]; this.v[i3+k]=this.v[j3+k]; this.c[i3+k]=this.c[j3+k]; }
  this.life[i]=this.life[j]; this.ml[i]=this.ml[j]; this.s0[i]=this.s0[j]; this.s1[i]=this.s1[j]; this.rot[i]=this.rot[j];
  this.rv[i]=this.rv[j]; this.kind[i]=this.kind[j]; this.seed[i]=this.seed[j]; this.drag[i]=this.drag[j]; this.grav[i]=this.grav[j];
  this.em[i]=this.em[j]; this.a0[i]=this.a0[j];
};
PSys.prototype.update=function(dt,cam){
  let i=0;
  while(i<this.n){
    this.life[i]+=dt;
    if(this.life[i]>=this.ml[i]){ this.kill(i); continue; }
    const i3=i*3, dr=Math.max(0,1-this.drag[i]*dt);
    this.v[i3]*=dr; this.v[i3+1]=this.v[i3+1]*dr+this.grav[i]*dt; this.v[i3+2]*=dr;
    this.p[i3]+=this.v[i3]*dt; this.p[i3+1]+=this.v[i3+1]*dt; this.p[i3+2]+=this.v[i3+2]*dt;
    if(this.kind[i]===PT.SPARK&&this.v[i3+1]<0&&isSolid(this.p[i3],this.p[i3+1],this.p[i3+2])){ this.v[i3+1]*=-.3; this.v[i3]*=.5; this.v[i3+2]*=.5; this.p[i3+1]=Math.floor(this.p[i3+1])+1.02; }
    if(this.kind[i]===PT.BUBBLE&&!WATERY[getBlock(Math.floor(this.p[i3]),Math.floor(this.p[i3+1]),Math.floor(this.p[i3+2]))]){ this.kill(i); continue; }
    if(this.kind[i]===PT.GLOW){ this.v[i3]+=(Math.random()-.5)*dt*5; this.v[i3+1]+=(Math.random()-.5)*dt*3; this.v[i3+2]+=(Math.random()-.5)*dt*5; }
    this.rot[i]+=this.rv[i]*dt;
    i++;
  }
  const n=this.n, P3=this.iPos.array, C4=this.iCol.array, M4=this.iMisc.array, ord=this.order;
  for(let k=0;k<n;k++) ord[k]=k;
  if(!this.additive&&cam){
    const d=this.dist, cx=cam.x, cy=cam.y, cz=cam.z;
    for(let k=0;k<n;k++){ const k3=k*3, dx=this.p[k3]-cx, dy=this.p[k3+1]-cy, dz=this.p[k3+2]-cz; d[k]=dx*dx+dy*dy+dz*dz; }
    const sub=ord.subarray(0,n); sub.sort(function(a,b){ return d[b]-d[a]; });
  }
  for(let o=0;o<n;o++){
    const k=ord[o], k3=k*3, t=this.life[k]/this.ml[k], kind=this.kind[k];
    P3[o*3]=this.p[k3]; P3[o*3+1]=this.p[k3+1]; P3[o*3+2]=this.p[k3+2];
    const ease=1-(1-t)*(1-t), size=this.s0[k]+(this.s1[k]-this.s0[k])*ease;
    let r=this.c[k3], g=this.c[k3+1], b=this.c[k3+2], a=this.a0[k], em=0;
    if(kind===PT.FIRE){
      const hot=Math.max(0,1-t*2.4);
      r=1.3+2.7*hot; g=.22+2.2*hot*hot+.25*(1-t); b=.03+1.2*hot*hot*hot;
      a*=Math.pow(1-t,1.4)*Math.min(1,t*10);
    }else if(kind===PT.SPARK){ a*=1-t; }
    else if(kind===PT.FLASH){ a*=(1-t)*(1-t); }
    else if(kind===PT.GLOW){ a*=Math.min(1,t*5)*Math.min(1,(1-t)*5)*(.15+.85*Math.max(0,Math.sin(this.life[k]*2.4+this.seed[k]*40))); }
    else{ a*=Math.min(1,t*7)*Math.pow(1-t,1.3); em=this.em[k]*Math.max(0,1-t*2.5); }
    C4[o*4]=r; C4[o*4+1]=g; C4[o*4+2]=b; C4[o*4+3]=a;
    M4[o*4]=size; M4[o*4+1]=this.rot[k]; M4[o*4+2]=this.seed[k]; M4[o*4+3]=em;
  }
  this.geo.instanceCount=n;
  if(n){ this.iPos.needsUpdate=true; this.iCol.needsUpdate=true; this.iMisc.needsUpdate=true;
    this.iPos.updateRange.count=n*3; this.iCol.updateRange.count=n*4; this.iMisc.updateRange.count=n*4; }
};
const PS_ADD=new PSys(2200,true), PS_ALPHA=new PSys(2800,false);
function fx(kind,x,y,z,vx,vy,vz,life,s0,s1,r,g,b,a,drag,grav,em){
  (kind<=PT.FLASH||kind===PT.GLOW?PS_ADD:PS_ALPHA).spawn(kind,x,y,z,vx,vy,vz,life,s0,s1,r,g,b,a,drag,grav,em);
}
function rs(){ return Math.random()-.5; }
// rings on the water surface (the water shader draws the 16 most recent)
let ripI=0;
function addRipple(x,z,str){ U.uRip.value[ripI].set(x,z,U.uTime.value,str); ripI=(ripI+1)%16; }
function splash(x,y,z,power){
  const n=Math.round(5+power*12);
  for(let i=0;i<n;i++){ const a=Math.random()*6.283, r=Math.random()*.35*power, sp=(.4+Math.random())*power;
    fx(PT.SPLASH,x+Math.cos(a)*r,y+.05,z+Math.sin(a)*r,Math.cos(a)*sp,2+Math.random()*3.5*Math.sqrt(power),Math.sin(a)*sp,
      .45+Math.random()*.45,.07+.08*power,.2+.25*power,.86,.93,.97,.8,.5,-15,0); }
  for(let i=0;i<Math.round(power*3);i++)
    fx(PT.SPLASH,x+rs()*power,y+.2,z+rs()*power,rs(),.5+Math.random()*.6,rs(),1.2+Math.random(),.3*power,1.2*power,.92,.95,1,.2,.6,.1,0);
  addRipple(x,z,Math.min(1.6,.35+power*.6));
}
function waterBlast(x,y,z,R,wn){
  const n=Math.min(260,40+wn*2);
  for(let i=0;i<n;i++){ const a=Math.random()*6.283, r=Math.random()*R*.6;
    fx(PT.SPLASH,x+Math.cos(a)*r,y+Math.random()*R*.4,z+Math.sin(a)*r,Math.cos(a)*R*(.3+Math.random()*.8),6+Math.random()*R*3.2,Math.sin(a)*R*(.3+Math.random()*.8),
      1.2+Math.random()*1.4,.25,.9+Math.random()*R*.3,.9,.95,1,.75,.35,-14,0); }
  for(let i=0;i<Math.min(60,wn);i++)
    fx(PT.SPLASH,x+rs()*R*1.6,y+Math.random()*R,z+rs()*R*1.6,rs()*3,1+Math.random()*2,rs()*3,3+Math.random()*3,R*.4,R*1.4,.92,.95,1,.25,.4,.2,0);
  for(let i=0;i<3;i++) addRipple(x+rs()*R,z+rs()*R,1.5);
  addRipple(x,z,2.2);
  sfx('splash');
}
function lavaHiss(x,y,z){
  for(let i=0;i<6;i++) fx(PT.STEAM,x+.5+rs()*.8,y+1,z+.5+rs()*.8,rs()*.4,1.2+Math.random()*1.2,rs()*.4,1.6+Math.random()*1.4,.4,1.6,.9,.9,.9,.5,.6,.4,0);
  if(Math.random()<.3) sfx('sizzle');
}
let ffAcc=0;
function updateFireflies(dt){
  const night=U.uNight.value;
  if(night<.35||SKY.under||U.uRain.value>.3) return;
  ffAcc+=dt*night*16;
  const cp=P.pos;
  while(ffAcc>=1){
    ffAcc-=1;
    const a=Math.random()*6.283, r=5+Math.random()*26, x=Math.floor(cp.x+Math.cos(a)*r), z=Math.floor(cp.z+Math.sin(a)*r);
    const h=heightAt(x,z);
    if(h<SEA||Math.abs(h-cp.y)>16) continue;
    const top=getBlock(x,h,z), up=getBlock(x,h+1,z);
    if(top!==B.GRASS||(up!==B.AIR&&!isPlant(up))) continue;
    const g=.75+Math.random()*.25;
    fx(PT.GLOW,x+Math.random(),h+1.2+Math.random()*2,z+Math.random(),rs()*.5,rs()*.25,rs()*.5,5+Math.random()*5,.07,.07,.55*g,1.0*g,.22*g,2.4,.35,0,0);
  }
}
// mist and spray where waterfalls land, rings round swimmers, bubbles under water
const WFX_NEAR=[];
function updateWaterFx(dt){
  const cp=P.cam.position, pcx=Math.floor(cp.x/CH), pcz=Math.floor(cp.z/CH);
  let nearest=1e9;
  const near=WFX_NEAR; near.length=0;
  for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){
    const c=chunks.get((pcx+dx)+','+(pcz+dz));
    if(!c||!c.splashes||!c.splashes.length) continue;
    for(const sp of c.splashes){
      const d=Math.hypot(sp[0]-cp.x,sp[1]-cp.y,sp[2]-cp.z);
      if(d<nearest) nearest=d;
      if(d<64) near.push([d,sp]);
    }
  }
  near.sort(function(a,b){ return a[0]-b[0]; });
  for(let i=0;i<near.length&&i<10;i++){
    const sp=near[i][1];
    {
      if(Math.random()<dt*12) fx(PT.SPLASH,sp[0]+rs()*.8,sp[1]+.2,sp[2]+rs()*.8,rs()*2.4,1.5+Math.random()*3,rs()*2.4,.5+Math.random()*.5,.1,.35,.88,.94,.98,.7,.6,-12,0);
      if(Math.random()<dt*4) fx(PT.SPLASH,sp[0]+rs()*1.4,sp[1]+.4+Math.random(),sp[2]+rs()*1.4,rs()*1.2,.4+Math.random()*.6,rs()*1.2,2.2+Math.random()*1.5,.6,2.6,.92,.95,1,.2,.5,.15,0);
    }
  }
  setFallNoise(nearest<70?Math.pow(1-nearest/70,2):0);
  for(const pl of players){
    if(!pl.inWater||pl.dead) continue;
    const bx=Math.floor(pl.pos.x), bz=Math.floor(pl.pos.z), sy=Math.floor(pl.pos.y+.4);
    if(WATERY[getBlock(bx,sy+1,bz)]) continue;                 // swimming deep: no rings up top
    pl.wadeT=(pl.wadeT||0)-dt;
    const sp=Math.hypot(pl.vel.x,pl.vel.z);
    if(pl.wadeT<=0&&(sp>.8||Math.abs(pl.vel.y)>1.2)){
      pl.wadeT=.26; addRipple(pl.pos.x,pl.pos.z,.7+Math.min(.7,sp*.15));
      if(sp>2) for(let i=0;i<3;i++) fx(PT.SPLASH,pl.pos.x+rs()*.6,sy+.95,pl.pos.z+rs()*.6,rs()+pl.vel.x*.2,1+Math.random()*1.5,rs()+pl.vel.z*.2,.4,.06,.15,.86,.93,.97,.7,.5,-12,0);
    }
  }
  if(SKY.under){
    if(Math.random()<dt*7) fx(PT.BUBBLE,cp.x+rs()*4,cp.y-.5-Math.random()*2.5,cp.z+rs()*4,0,.9,0,4,.03,.06,.85,.95,1,.55,1.6,1.4,0);
    if(Math.random()<dt*.8){ const d=lookDir(P);
      for(let i=0;i<5;i++) fx(PT.BUBBLE,cp.x+d.x*.35+rs()*.1,cp.y-.15+i*.04,cp.z+d.z*.35+rs()*.1,rs()*.2,.8+Math.random()*.5,rs()*.2,3,.025,.05,.85,.95,1,.7,1.6,1.6,0); }
  }
}

// flying block chunks
const DEBRIS_MAX=360;
const debrisMesh=new THREE.InstancedMesh((function(){ const g=new THREE.IcosahedronGeometry(.6,1), p=g.attributes.position; for(let i=0;i<p.count;i++){ const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=1+.7*(vnoise3(x*2.3+9,y*2.3+4,z*2.3+7)*NZ[0]+NZ[1]); p.setXYZ(i,x*f,y*f*.8,z*f); } g.computeVertexNormals(); return g; })(),new THREE.MeshStandardMaterial({roughness:.95,metalness:0}),DEBRIS_MAX);
debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); debrisMesh.count=0; debrisMesh.frustumCulled=false; debrisMesh.receiveShadow=true;
debrisMesh.setColorAt(0,new THREE.Color(1,1,1)); scene.add(debrisMesh);
const debris=[], _dObj=new THREE.Object3D(), _dCol=new THREE.Color();
function spawnDebris(x,y,z,vx,vy,vz,col,size,life){
  if(debris.length>=DEBRIS_MAX) debris.shift();
  debris.push({x:x,y:y,z:z,vx:vx,vy:vy,vz:vz,rx:Math.random()*6,ry:Math.random()*6,ax:rs()*12,ay:rs()*12,s:size,t:0,life:life,col:col});
}
function updateDebris(dt){
  let n=0;
  for(let i=debris.length-1;i>=0;i--){
    const d=debris[i]; d.t+=dt;
    if(d.t>d.life){ debris.splice(i,1); continue; }
    d.vy-=24*dt; d.x+=d.vx*dt; d.y+=d.vy*dt; d.z+=d.vz*dt; d.rx+=d.ax*dt; d.ry+=d.ay*dt;
    if(!d.wet&&d.vy<0&&WATERY[getBlock(Math.floor(d.x),Math.floor(d.y),Math.floor(d.z))]){
      d.wet=true; if(d.vy<-3) splash(d.x,Math.floor(d.y)+.88,d.z,.25+Math.min(.6,d.s*.7)); d.vx*=.3; d.vz*=.3; d.vy*=.15; }
    if(d.wet) d.vy=Math.max(d.vy,-1.4);
    if(d.vy<0&&isSolid(d.x,d.y-d.s*.5,d.z)){ d.y=Math.floor(d.y-d.s*.5)+1+d.s*.5; d.vy*=-.35; d.vx*=.6; d.vz*=.6; d.ax*=.6; d.ay*=.6; }
  }
  for(const d of debris){
    const sc=d.s*Math.min(1,(d.life-d.t)*2.5);
    _dObj.position.set(d.x,d.y,d.z); _dObj.rotation.set(d.rx,d.ry,0); _dObj.scale.setScalar(Math.max(.001,sc)); _dObj.updateMatrix();
    debrisMesh.setMatrixAt(n,_dObj.matrix); _dCol.setHex(d.col); debrisMesh.setColorAt(n,_dCol); n++;
  }
  debrisMesh.count=n;
  debrisMesh.instanceMatrix.needsUpdate=true; if(debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate=true;
}
// block-break puffs (keeps the old call sites working)
const partPool=debris;
function spawnBurst(x,y,z,b){
  const col=PCOLORS[b]||0x999999;
  for(let i=0;i<6;i++) spawnDebris(x+.5+rs()*.6,y+.5+rs()*.6,z+.5+rs()*.6,rs()*4.5,Math.random()*3.5+1.5,rs()*4.5,col,.1+Math.random()*.09,.7+Math.random()*.5);
  _dCol.setHex(col);
  for(let i=0;i<2;i++) fx(PT.DUST,x+.5+rs()*.5,y+.5,z+.5+rs()*.5,rs()*.8,.5,rs()*.8,.7,.35,1.0,_dCol.r,_dCol.g,_dCol.b,.35,1.5,0,0);
}

// fire blocks: crossed flame sheets drawn with instancing, so lighting or burning out needs no chunk rebuild
const FIRE_MAX=700;
const FIRE_VS=`attribute vec4 iCell; varying vec2 vUv; varying vec3 vW; varying float vSeed; uniform float uTime;
void main(){
  vec3 p=position; float sw=sin(uTime*7.0+iCell.w*30.0+p.x*3.0)*0.05*p.y;
  vec3 w=iCell.xyz+p+vec3(sw,0.0,sw*0.7);
  vW=w; vUv=uv; vSeed=iCell.w;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);
}`;
const FIRE_FS=`precision highp sampler2DArray; uniform sampler2DArray uAlb; varying vec2 vUv; varying vec3 vW; varying float vSeed;
`+GLSL_ATMOS+`
void main(){
  float fr=mod(floor(uTime*9.0+vSeed*17.0),4.0);
  vec4 t=texture(uAlb,vec3(vUv,35.0+fr));
  if(t.a<0.5) discard;
  vec3 c=pow(t.rgb,vec3(2.2))*6.0;
  gl_FragColor=vec4(c*(1.0-fogAmt(vW)),1.0);
}`;
const fireGeo=(function(){
  const g=new THREE.InstancedBufferGeometry(), P=[], UV=[], I=[];
  function quad(x0,z0,x1,z1){ const b=P.length/3;
    P.push(x0,0,z0, x1,0,z1, x0,1.25,z0, x1,1.25,z1); UV.push(0,1, 1,1, 0,0, 1,0); I.push(b,b+1,b+2, b+2,b+1,b+3); }
  quad(.05,.05,.95,.95); quad(.05,.95,.95,.05); quad(.5,0,.5,1); quad(0,.5,1,.5);
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2)); g.setIndex(I);
  const ic=new THREE.InstancedBufferAttribute(new Float32Array(FIRE_MAX*4),4); ic.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iCell',ic); g.instanceCount=0; return g;
})();
const fireMesh=new THREE.Mesh(fireGeo,new THREE.ShaderMaterial({uniforms:U,vertexShader:FIRE_VS,fragmentShader:FIRE_FS,side:THREE.DoubleSide}));
fireMesh.material.userData.atmo=true; fireMesh.frustumCulled=false; scene.add(fireMesh);

// point-light pool: the brightest nearby requests win each frame
const lightReq=[], flashes=[];
function requestLight(x,y,z,r,g,b,intensity,dist){ lightReq.push({x:x,y:y,z:z,r:r,g:g,b:b,i:intensity,d:dist}); }
function addFlash(x,y,z,intensity,dist,dur){ flashes.push({x:x,y:y,z:z,i:intensity,d:dist,t:0,dur:dur}); }
function assignLights(dt,cp){
  for(let i=flashes.length-1;i>=0;i--){ const f=flashes[i]; f.t+=dt; if(f.t>=f.dur){ flashes.splice(i,1); continue; }
    const k=1-f.t/f.dur; requestLight(f.x,f.y,f.z,1,.72,.42,f.i*k*k,f.d); }
  for(const r of lightReq){ const dx=r.x-cp.x, dy=r.y-cp.y, dz=r.z-cp.z; r.score=r.i/(1+(dx*dx+dy*dy+dz*dz)/900); }
  lightReq.sort(function(a,b){ return b.score-a.score; });
  for(let i=0;i<PLIGHTS.length;i++){
    const L=PLIGHTS[i], r=lightReq[i];
    if(r){ L.position.set(r.x,r.y,r.z); L.color.setRGB(r.r,r.g,r.b); L.intensity=r.i; L.distance=r.d; } else L.intensity=0;
  }
  lightReq.length=0;
}

// an explosion: flash, fireball, rolling smoke, sparks, a dust ring and flying chunks of what it destroyed
function explosionFX(x,y,z,R,blocks){
  const k=R/4;
  addFlash(x,y,z,10*k,12+R*4,.4);
  for(let i=0;i<Math.round(28*k);i++){
    const dx=rs(), dy=rs()*.7+.15, dz=rs(), l=Math.hypot(dx,dy,dz)||1, sp=2+Math.random()*6*k;
    fx(PT.FIRE,x+dx/l*R*.25,y+dy/l*R*.25,z+dz/l*R*.25,dx/l*sp,dy/l*sp+1.5,dz/l*sp,.45+Math.random()*.7,R*.32,R*(.7+Math.random()*.4),1,1,1,1,2.6,3.5,0);
  }
  fx(PT.FLASH,x,y,z,0,0,0,.18,R*1.4,R*2.6,4,3.2,2.2,1,0,0,0);
  for(let i=0;i<Math.round(16*k);i++){
    const g=.16+Math.random()*.16;
    fx(PT.SMOKE,x+rs()*R*.9,y+rs()*R*.5,z+rs()*R*.9,rs()*3,1.4+Math.random()*3,rs()*3,3.5+Math.random()*4,R*.45,R*(1.4+Math.random()*.8),g,g*.95,g*.9,.62,.9,.55,1.2);
  }
  for(let i=0;i<Math.round(34*k);i++){
    const dx=rs(), dz=rs(), sp=8+Math.random()*12;
    fx(PT.SPARK,x,y,z,dx*sp,4+Math.random()*10,dz*sp,.6+Math.random()*.9,.16,.06,3.5,1.6,.4,1,.35,-16,0);
  }
  for(let i=0;i<Math.round(12*k);i++){
    const a=Math.random()*6.283, sp=5+Math.random()*5;
    fx(PT.DUST,x+Math.cos(a)*R*.6,y-R*.4,z+Math.sin(a)*R*.6,Math.cos(a)*sp,.6,Math.sin(a)*sp,1.8+Math.random(),R*.35,R*1.2,.42,.36,.29,.55,1.4,0,0);
  }
  const nd=Math.min(26,Math.round(9*k));
  for(let i=0;i<nd;i++){
    const b=blocks&&blocks.length?blocks[Math.floor(Math.random()*blocks.length)]:B.STONE, dx=rs(), dz=rs(), sp=5+Math.random()*9;
    spawnDebris(x+dx*R*.5,y+.5,z+dz*R*.5,dx*sp,6+Math.random()*9,dz*sp,PCOLORS[b]||0x888888,.22+Math.random()*.25,4+Math.random()*3);
  }
}
