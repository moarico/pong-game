'use strict';
/* ============================== RENDERER / SKY ============================== */
let renderer, NOGL=false;
try{
  renderer=new THREE.WebGLRenderer({antialias:false, powerPreference:'high-performance'});
  if(!renderer.capabilities.isWebGL2) throw new Error('WebGL2 is not available');
  renderer.toneMapping=THREE.NoToneMapping;          // tone mapping happens in our own post pass
  renderer.outputEncoding=THREE.LinearEncoding;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, MOBILE?1.5:2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false;
  renderer.autoClear=false;
  document.body.appendChild(renderer.domElement);
}catch(e){
  NOGL=true;
  renderer={domElement:document.createElement('canvas'), setSize:function(){}, render:function(){}, shadowMap:{},
    capabilities:{getMaxAnisotropy:function(){ return 1; }}, extensions:{has:function(){ return false; }}};
  setTimeout(function(){ const s=document.getElementById('splash'); if(s) s.textContent='This game needs WebGL2 — try the latest Chrome, Edge, Firefox or Safari'; },0);
}
for(const t of [TILEARR.alb,TILEARR.nrm,TILEARR.mat]) t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
const HDR_TYPE=renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType;
let players=[], P=null, P2=null, coop=false;

// sky light from above, bounce light from below; one directional light is the sun by day and the moon by night
const hemi=new THREE.HemisphereLight(0x9fc4ff,0x55603e,.6); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,3.2); scene.add(sun); scene.add(sun.target);
sun.castShadow=true; sun.shadow.bias=-0.00025; sun.shadow.normalBias=0.035;
// a small pool of point lights handed out each frame to explosions, fires and muzzle flashes
const PLIGHTS=[]; for(let i=0;i<(MOBILE?2:4);i++){ const l=new THREE.PointLight(0xff9a50,0,20,2); scene.add(l); PLIGHTS.push(l); }

// block highlight
const hl=new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002,1.002,1.002)),
  new THREE.LineBasicMaterial({color:0x111111}));
hl.visible=false; scene.add(hl);

/* ----- full-screen passes ----- */
const POST_VS='varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
const postScene=new THREE.Scene(), postCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const postQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)); postQuad.frustumCulled=false; postScene.add(postQuad);
function postMat(fs,uniforms,defines,blend){
  const m=new THREE.ShaderMaterial({uniforms:uniforms||{},vertexShader:POST_VS,fragmentShader:fs,defines:defines||{},depthTest:false,depthWrite:false});
  if(blend){ m.transparent=true; m.blending=THREE.CustomBlending; m.blendSrc=THREE.OneFactor; m.blendDst=THREE.OneFactor; }
  m.userData.atmo=true; return m;
}
function pass(mat,target){ postQuad.material=mat; renderer.setRenderTarget(target); renderer.render(postScene,postCam); }

// physically based sky (single scattering, Rayleigh + Mie + ozone) baked into a small lookup table every frame
const LUT_FS=`uniform vec3 uLutSun; uniform float uNight; uniform float uOvercast; varying vec2 vUv;
const float RG=6360e3, RT=6420e3, HR=8000.0, HM=1200.0;
const vec3 BR=vec3(5.802e-6,13.558e-6,33.1e-6), BO=vec3(0.650e-6,1.881e-6,0.085e-6);
const float BM=2.2e-6, BME=2.44e-6;
float rsFar(vec3 o,vec3 d,float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; return h<0.0?-1.0:-b+sqrt(h); }
float rsNear(vec3 o,vec3 d,float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; return h<0.0?-1.0:-b-sqrt(h); }
vec3 dens(float h){ return vec3(exp(-h/HR),exp(-h/HM),max(0.0,1.0-abs(h-25000.0)/15000.0)); }
void main(){
  float v=vUv.y*2.0-1.0, el=sign(v)*v*v*1.5707963, az=vUv.x*3.1415927;
  vec2 sh=uLutSun.xz; float sl=length(sh); sh=sl>1e-4?sh/sl:vec2(1.0,0.0);
  vec2 hd=sh*cos(az)+vec2(-sh.y,sh.x)*sin(az);
  vec3 rd=vec3(hd.x*cos(el),sin(el),hd.y*cos(el)), ro=vec3(0.0,RG+300.0,0.0);
  float tMax=rsFar(ro,rd,RT), tg=rsNear(ro,rd,RG); bool ground=tg>0.0; if(ground) tMax=tg;
  float ds=tMax/20.0; vec3 od=vec3(0.0), sR=vec3(0.0), sM=vec3(0.0), sMS=vec3(0.0);
  for(int i=0;i<20;i++){
    vec3 p=ro+rd*(ds*(float(i)+0.5)); vec3 dd=dens(length(p)-RG)*ds; od+=dd;
    sMS+=exp(-(BR*od.x+BME*od.y+BO*od.z))*(BR*dd.x+BM*dd.y*0.5);
    if(rsNear(p,uLutSun,RG)>0.0) continue;
    float dl=rsFar(p,uLutSun,RT)/8.0; vec3 ol=vec3(0.0);
    for(int j=0;j<8;j++){ vec3 q=p+uLutSun*(dl*(float(j)+0.5)); ol+=dens(length(q)-RG)*dl; }
    vec3 att=exp(-(BR*(od.x+ol.x)+BME*(od.y+ol.y)+BO*(od.z+ol.z)));
    sR+=att*dd.x; sM+=att*dd.y;
  }
  float mu=dot(rd,uLutSun), g=0.76, g2=g*g;
  float pR=0.0596831*(1.0+mu*mu), pM=0.1193662*((1.0-g2)*(1.0+mu*mu))/((2.0+g2)*pow(1.0+g2-2.0*g*mu,1.5));
  vec3 L=20.0*(sR*BR*pR+sM*BM*pM);
  L+=sMS*vec3(0.80,0.98,1.22)*1.15*smoothstep(-0.10,0.35,uLutSun.y);
  if(ground) L+=exp(-(BR*od.x+BME*od.y+BO*od.z))*vec3(0.06,0.07,0.05)*max(uLutSun.y,0.0)*4.0;
  L=mix(L,vec3(dot(L,vec3(0.2126,0.7152,0.0722)))*vec3(0.84,1.0,1.20),0.85*exp(-max(rd.y,0.0)*7.0)*smoothstep(0.06,0.38,uLutSun.y));
  float mUp=clamp(-uLutSun.y*4.0,0.0,1.0), mc=max(dot(rd,-uLutSun),0.0);     // the moon rides opposite the sun
  L+=uNight*(vec3(0.0016,0.0028,0.0062)*(0.55+0.45*max(rd.y,0.0))
     +mUp*vec3(0.006,0.011,0.024)*(0.55+0.45*(1.0-max(rd.y,0.0))+2.5*pow(mc,6.0)));
  L=mix(L,vec3(dot(L,vec3(0.2126,0.7152,0.0722)))*vec3(0.9,0.97,1.05)*0.8,uOvercast*0.8);
  gl_FragColor=vec4(L,1.0);
}`;
const lutRT=new THREE.WebGLRenderTarget(128,96,{type:HDR_TYPE,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false});
U.uSkyLUT.value=lutRT.texture;
const lutMat=postMat(LUT_FS,{uLutSun:U.uLutSun,uNight:U.uNight,uOvercast:U.uOvercast});

// sky dome: drawn after the terrain at the far plane so only visible sky pixels get shaded
const SKY_VS=`varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position=vec4(p.xy,p.w*0.99999,p.w); }`;
const SKY_FS=`uniform vec3 uMoonDir; uniform float uNight; uniform float uSkyClouds; uniform mat3 uStarRot; uniform float uAurora;
uniform vec4 uMetA; uniform vec4 uMetB; uniform float uRain; varying vec3 vDir;
`+GLSL_ATMOS+GLSL_CLOUDS+`
vec3 hash33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
// noise on the sphere: three projections blended by the direction
float triN(vec3 d, float s, int ch){ vec3 w=abs(d); w/=w.x+w.y+w.z;
  vec3 a=texture(uNoise,d.yz*s).rgb, b=texture(uNoise,d.zx*s+0.31).rgb, c=texture(uNoise,d.xy*s+0.67).rgb;
  vec3 m=a*w.x+b*w.y+c*w.z; return ch==0?m.r:(ch==1?m.g:m.b); }
vec3 stars(vec3 sd, float scale, float thr, float bright){
  vec3 p=sd*scale, c=floor(p), f=fract(p), h=hash33(c);
  if(h.x<thr) return vec3(0.0);
  float m=(h.x-thr)/(1.0-thr), r=length(f-(0.25+h*0.5));
  float px=length(fwidth(p))*0.6, rad=max(0.06+0.1*m,px);
  float tw=0.65+0.35*sin(uTime*(1.5+h.y*5.0)+h.z*60.0);
  vec3 col=mix(mix(vec3(0.62,0.74,1.0),vec3(1.0,0.78,0.52),h.y),vec3(1.0),0.45);
  return col*smoothstep(rad,rad*0.2,r)*bright*(0.035+m*m*m*2.6)*tw;
}
vec3 milkyWay(vec3 sd, out float band){
  vec3 gN=normalize(vec3(0.3,0.42,0.86));
  float b=dot(sd,gN);
  band=exp(-b*b*26.0);
  float n1=triN(sd,0.9,0), n2=triN(sd,2.2,2), n3=triN(sd,5.2,1);
  float dens=band*(0.35+0.9*n1)*(0.55+0.7*n2)+exp(-b*b*6.0)*0.22*n1;
  dens*=1.0-0.85*smoothstep(0.45,0.72,triN(sd,1.5,2)*0.6+n3*0.5)*exp(-b*b*80.0);      // dark dust lanes down the middle
  vec3 gC=normalize(vec3(0.85,-0.25,-0.3)); gC=normalize(gC-gN*dot(gC,gN));
  float core=pow(max(dot(sd,gC),0.0),3.0);
  vec3 col=mix(vec3(0.5,0.62,1.0),vec3(1.0,0.84,0.62),clamp(core*0.9+n2*0.25,0.0,1.0));
  col+=vec3(0.9,0.3,0.5)*smoothstep(0.6,0.82,n3)*band*0.5;                              // pink nebulae
  return col*dens*(1.0+core*2.2);
}
vec3 aurora(vec3 d){
  vec3 acc=vec3(0.0);
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  for(int i=0;i<14;i++){
    float t=(float(i)+jit)/14.0, h=1.0+t*0.75;
    vec2 p=d.xz/(d.y+0.08)*h;
    float n=texture(uNoise,p*0.045+vec2(uTime*0.0015,0.0)).b, n2=texture(uNoise,p*0.13-vec2(0.0,uTime*0.003)).g;
    float fold=abs(sin(p.x*0.55+n*7.0+uTime*0.04));
    acc+=mix(vec3(0.08,1.0,0.42),vec3(0.6,0.12,0.95),t*t)*smoothstep(0.32,0.0,fold)*(0.35+0.9*n2)*(1.0-t)*0.085;
  }
  return acc*smoothstep(0.05,0.55,-d.z)*smoothstep(0.02,0.16,d.y)*smoothstep(0.95,0.45,d.y);
}
void main(){
  vec3 d=normalize(vDir);
  if(d.y<-0.0004&&cameraPosition.y>uFogBase+0.5){
    float t=(cameraPosition.y-uFogBase-0.6)/-d.y; vec3 wp=cameraPosition+d*t;
    float F=0.02+0.98*pow(1.0+min(d.y,0.0),5.0); vec3 R=normalize(vec3(d.x,abs(d.y)+0.02,d.z)); float sd=max(dot(R,uSunDir),0.0);
    vec3 sea=mix(vec3(0.03,0.14,0.22)*(uAmbient+uSunCol*0.5),skyLut(R),F)+uSunCol*(pow(sd,400.0)*8.0+pow(sd,40.0)*0.3)*cloudShade(wp);
    gl_FragColor=vec4(atmosphere(sea,wp),1.0); return;
  }
  vec3 col=skyLut(normalize(vec3(d.x,max(d.y,0.004),d.z)))*(d.y>0.0?1.0:uFog.w);
  float cs=dot(d,uLutSun);
  { // the sun: a limb-darkened disc, squashed by refraction near the horizon, wrapped in a corona of soft rays
    vec3 ax=normalize(cross(uLutSun,vec3(0.0,1.0,0.0))+vec3(1e-4,0.0,0.0)), ay=cross(ax,uLutSun);
    vec2 sp=vec2(dot(d,ax),dot(d,ay)); sp.y*=mix(1.0,1.4,smoothstep(0.1,-0.01,uLutSun.y));
    float r=length(sp)/0.0098, up=step(0.0,uLutSun.y+0.025)*step(0.0,cs), mu=sqrt(max(1.0-r*r,0.0));
    col+=uSunCol*smoothstep(1.0,0.93,r)*(0.42+0.58*pow(mu,0.55))*95.0*up;
    float an=atan(sp.y,sp.x), ry=0.6+0.4*sin(an*11.0+uTime*0.04)*sin(an*7.0-uTime*0.03);
    col+=uSunCol*(exp(-max(r-1.0,0.0)*1.1)*0.9+exp(-r*0.16)*0.14*ry+pow(max(cs,0.0),90.0)*0.22)*up;
  }
  float hor=smoothstep(-0.01,0.05,d.y), clear=1.0-uRain*0.9;
  if(uNight>0.01&&d.y>-0.01){
    vec3 sd=uStarRot*d; float band;
    vec3 mw=milkyWay(sd,band);
    vec3 night=mw*0.24+stars(sd,230.0,0.982,5.0)+stars(sd,390.0,0.975-0.05*band,1.4)*(0.25+1.6*band);
    float ext=mix(0.2,1.0,smoothstep(0.0,0.35,d.y));                                    // thicker air near the horizon
    col+=night*uNight*hor*ext*clear;
    if(uAurora>0.001) col+=aurora(d)*uAurora*uNight*clear;
    // a shooting star now and then
    float mt=(uTime-uMetA.w)/uMetB.w;
    if(mt>0.0&&mt<1.0){
      vec3 a=uMetA.xyz, b=uMetB.xyz;
      float sA=atan(dot(d,b),dot(d,a)), off=abs(dot(d,cross(a,b))), head=mt*0.5;
      float tail=clamp(1.0-(head-sA)/0.16,0.0,1.0)*step(sA,head)*step(0.0,sA)*step(0.0,dot(d,a)+0.5);
      col+=vec3(0.85,0.92,1.0)*smoothstep(0.0025,0.0,off)*tail*tail*sin(mt*3.1416)*5.0*uNight*hor;
    }
    // the moon: a big cratered disc with a soft halo
    float cm=dot(d,uMoonDir);
    vec3 mx=normalize(cross(uMoonDir,vec3(0.0,0.0,1.0))), my=cross(mx,uMoonDir);
    vec2 mp=vec2(dot(d,mx),dot(d,my))/0.024; float r=length(mp);
    if(cm>0.0&&r<1.02){
      float z=sqrt(max(1.0-r*r,0.0));
      float mare=texture(uNoise,mp*0.16+0.3).r, cr=texture(uNoise,mp*0.5+0.7).g, fine=texture(uNoise,mp*1.5).b;
      float alb=0.6+0.4*smoothstep(0.66,0.4,mare)-0.13*smoothstep(0.55,0.78,cr)+0.1*(fine-0.5);
      col=mix(col,vec3(1.0,0.96,0.88)*alb*(0.45+0.55*z)*0.8*hor,smoothstep(1.02,0.97,r)*uNight);
    }
    cm=max(cm,0.0);
    col+=vec3(0.55,0.66,0.92)*(pow(cm,2500.0)*0.35+pow(cm,300.0)*0.08+pow(cm,24.0)*0.008)*uNight*hor;
  }
  if(uSkyClouds>0.5&&d.y>0.0){ vec4 cl=marchClouds(cameraPosition,d,1e7,0.5,6); col=col*cl.a+cl.rgb; }
  gl_FragColor=vec4(col,1.0);
}`;
const skyMat=new THREE.ShaderMaterial({uniforms:U,vertexShader:SKY_VS,fragmentShader:SKY_FS,side:THREE.BackSide,depthWrite:false});
skyMat.userData.atmo=true;
const skyMesh=new THREE.Mesh(new THREE.SphereGeometry(10,32,16),skyMat);
skyMesh.frustumCulled=false; skyMesh.renderOrder=1; scene.add(skyMesh);
