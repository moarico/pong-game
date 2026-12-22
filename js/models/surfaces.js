'use strict';
// ---------- surfaces: detail is computed on the model itself, and polished things reflect the real sky ----------
const SURF={
  plain:'',
  metal:`{ float a=pline(vO.z*0.62,0.008)+pline(vO.x*0.55+0.13,0.008)*step(0.5,abs(vOn.y))+pline(vO.y*0.8+0.3,0.010)*step(0.5,abs(vOn.x)); a=min(a,1.0);
    float g=tri(vO*0.11), f=tri(vO*0.9), st=tri(vec3(vO.x*1.4,vO.y*1.4,vO.z*0.08));
    diffuseColor.rgb*=(0.80+0.34*g)*(0.93+0.14*st)*(1.0-0.45*a); roughnessFactor=clamp(roughnessFactor+(f-0.5)*0.28+(st-0.5)*0.2,0.12,1.0); h=-a*0.012*uDet; }`,
  hull:`{ float a=pline(vO.z*0.36,0.006)+pline(vO.y*0.9,0.010)*step(abs(vOn.y),0.6); a=min(a,1.0);
    float g=tri(vO*0.07), st=tri(vec3(vO.x*0.9,vO.y*0.07,vO.z*0.9)), f=tri(vO*0.7);
    diffuseColor.rgb*=(0.80+0.36*g)*(1.0-0.30*a);
    float rust=smoothstep(0.60,0.80,st)*smoothstep(3.2,-0.4,vO.y)*step(abs(vOn.y),0.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.15,0.055,0.02),rust*0.55);
    roughnessFactor=clamp(roughnessFactor+(f-0.5)*0.3+rust*0.3,0.2,1.0); h=-a*0.02*uDet; }`,
  wood:`{ float a=pline(vO.x*2.6,0.05); float g=tri(vec3(vO.x*1.3,vO.y,vO.z*0.09)); diffuseColor.rgb*=(0.70+0.6*g)*(1.0-0.55*a); h=-a*0.01; }`,
  lacquer:`{ float g=tri(vO*1.6*uDet); float w=smoothstep(0.62,0.8,tri(vO*5.0*uDet)); diffuseColor.rgb=mix(diffuseColor.rgb*(0.85+0.3*g),diffuseColor.rgb*1.6+0.02,w*0.35); roughnessFactor=clamp(roughnessFactor+w*0.35,0.08,1.0); h=(g-0.5)*0.004; }`,
  cloth:`{ float g=tri(vO*2.2*uDet), w=sin(vO.x*420.0*uDet)*sin(vO.y*420.0*uDet); diffuseColor.rgb*=0.82+0.3*g+0.05*w; h=(g-0.5)*0.02/uDet; }`,
  skin:`{ float g=tri(vO*3.0*uDet), f=tri(vO*11.0*uDet); diffuseColor.rgb*=mix(vec3(0.94,0.86,0.82),vec3(1.05,1.04,1.02),g); h=(f-0.5)*0.0025/uDet; }`,
  scale:`{ vec2 q=scaleUV(); float r=floor(q.y); q.x+=0.5*mod(r,2.0); vec2 f=fract(q)-vec2(0.5,0.0); vec2 id=floor(vec2(q.x,r)); float rn=fract(sin(dot(mod(id,64.0),vec2(12.9,78.2)))*43758.5);
    float e=1.0-smoothstep(0.30,0.62,length(vec2(f.x,(f.y-0.35)*0.78))), aw=fwidth(q.y), k=1.0-smoothstep(0.25,0.9,aw);
    float g=tri(vO*0.12+0.3); diffuseColor.rgb*=mix(0.9,mix(0.36,1.12+0.3*rn,e),k)*(0.75+0.5*g); roughnessFactor=clamp(roughnessFactor+0.35*(1.0-e)*k+(rn-0.5)*0.12,0.12,1.0); h=e*(0.6+0.4*f.y)*uDet*k; }`,
  rock:`{ float a=trs(vO*0.030), b=trs(vO*0.075+0.4), c=tri(vO*0.45), f=tri(vO*1.6); float cr=abs(a*0.6+b*0.4-0.5);
    float v=1.0-smoothstep(0.002,0.011,cr), hl=1.0-smoothstep(0.0,0.045,cr);
    diffuseColor.rgb*=(0.45+1.1*c)*(0.8+0.4*f)*(1.0-0.6*hl); h=(b*0.6+c*0.35+f*0.05)*0.8-hl*0.22; roughnessFactor=0.95-0.25*c;
    float pulse=0.75+0.35*sin(uTime*1.7+vO.y*0.5+a*20.0); sEm=vec3(4.2,0.80,0.07)*v*pulse+vec3(0.75,0.08,0.005)*hl*hl*pulse; }`,
  wet:`{ float g=tri(vO*0.10), s=smoothstep(0.52,0.66,tri(vO*0.33+0.2)), f=trs(vO*0.30); diffuseColor.rgb=mix(diffuseColor.rgb*(0.65+0.7*g),diffuseColor.rgb*2.1+vec3(0.05,0.02,0.02),s*0.5); roughnessFactor=clamp(0.34+(f-0.5)*0.3,0.24,0.7); h=(f*0.8+s*0.12)*0.16*uDet; }`,
  membrane:`{ float g=trs(vO*0.03/uDet), a=trs(vO*0.055/uDet+0.2); float vn=1.0-smoothstep(0.004,0.022,abs(a-0.5)); diffuseColor.rgb*=(0.6+0.8*g)*(1.0-0.5*vn);
    vec3 V=normalize(vAtmoW-cameraPosition); sEm=diffuseColor.rgb*uSunCol*(0.35+2.6*pow(max(dot(V,uSunDir),0.0),3.0))*(1.0-0.5*vn); h=-vn*0.03*uDet; }`,
  horn:`{ float g=trs(vO*0.12), r=sin((vO.x+vO.y+vO.z)*9.0/uDet+g*8.0); diffuseColor.rgb*=0.72+0.45*g+0.08*r; h=r*0.012*uDet; }`
};
const SURF_HEAD=`uniform float uDet; varying vec3 vO; varying vec3 vOn; varying vec3 vAtmoW; varying vec2 vS;
`+GLSL_ATMOS+`
float tri(vec3 p){ vec3 w=abs(vOn); w=w*w; w/=max(w.x+w.y+w.z,1e-4); vec4 q=texture(uNoise,p.zy)*w.x+texture(uNoise,p.xz)*w.y+texture(uNoise,p.xy)*w.z; return q.b*0.68+q.g*0.32; }
float trs(vec3 p){ vec3 w=abs(vOn); w=w*w; w/=max(w.x+w.y+w.z,1e-4); return texture(uNoise,p.zy).b*w.x+texture(uNoise,p.xz).b*w.y+texture(uNoise,p.xy).b*w.z; }
float pline(float v,float w){ float d=0.5-abs(fract(v)-0.5), a=fwidth(v)+1e-5; return (1.0-smoothstep(w,w+a*1.4,d))*clamp(w*3.0/a,0.0,1.0); }
vec2 scaleUV(){
#ifdef S_UV
  return vS;
#else
  vec3 n=abs(vOn); return (n.y>max(n.x,n.z)?vO.xz:(n.x>n.z?vO.yz:vO.xy))*3.2/uDet;
#endif
}
vec3 sBump(vec3 N,float h){ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-g); }
`;
function surfMat(kind,o){
  o=o||{}; const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:o.rough===undefined?.5:o.rough,metalness:o.metal||0,side:o.two?THREE.DoubleSide:THREE.FrontSide});
  if(o.color!==undefined) m.color.setHex(o.color).convertSRGBToLinear();
  m.defines=o.uv?{S_UV:''}:{}; m.userData.atmo=true; const det={value:o.det||1};
  m.customProgramCacheKey=function(){ return 'surf-'+kind+(o.uv?'u':'')+(o.two?'2':''); };
  m.onBeforeCompile=function(sh){
    bindU(sh); sh.uniforms.uDet=det;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO; varying vec3 vOn; varying vec3 vAtmoW; varying vec2 vS;\n#ifdef S_UV\nattribute vec2 aS;\n#endif')
      .replace('#include <project_vertex>','#include <project_vertex>\nvO=position; vOn=normal; vS=vec2(0.0);\n#ifdef S_UV\nvS=aS;\n#endif\n{ vec4 aw=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\naw=instanceMatrix*aw;\n#endif\nvAtmoW=(modelMatrix*aw).xyz; }');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+SURF_HEAD)
      .replace('#include <normal_fragment_maps>','float h=0.0; vec3 sEm=vec3(0.0);\n'+SURF[kind]+'\nif(h!=0.0||dFdx(h)!=0.0) normal=sBump(normal,h);')
      .replace('#include <emissivemap_fragment>',`totalEmissiveRadiance+=sEm;
        { vec3 V=normalize(vAtmoW-cameraPosition), wn=inverseTransformDirection(normal,viewMatrix), R=reflect(V,wn);
          vec3 env=mix(uAmbient*vec3(0.30,0.31,0.26)+uSunCol*0.10*max(uSunDir.y,0.0),skyLut(normalize(vec3(R.x,abs(R.y)+0.02,R.z))),smoothstep(-0.12,0.12,R.y));
          if(R.y>0.06) env=mix(env,uAmbient*1.1+uSunCol*0.5,cloudCover(vAtmoW.xz+R.xz/R.y*320.0)*0.65);
          float rg=roughnessFactor; env=mix(env,uAmbient*(0.55+0.45*R.y),rg*rg);
          vec3 F0=mix(vec3(0.04),diffuseColor.rgb,metalnessFactor); float fr=pow(1.0-clamp(dot(-V,wn),0.0,1.0),5.0);
          totalEmissiveRadiance+=env*(F0+(max(vec3(1.0-rg),F0)-F0)*fr)*uFog.w*(1.0-0.4*rg); }`)
      .replace('#include <fog_fragment>','gl_FragColor.rgb=atmosphere(gl_FragColor.rgb,vAtmoW);');
  };
  return m;
}
const SM={
  paint:surfMat('metal',{rough:.42,metal:.35}), hull:surfMat('hull',{rough:.55,metal:.2}), deck:surfMat('wood',{rough:.8}),
  steel:surfMat('metal',{rough:.3,metal:.85,det:.4}), dark:surfMat('plain',{rough:.62,metal:.3}), rubber:surfMat('plain',{rough:.9}),
  glass:surfMat('plain',{rough:.05,metal:.75}), chrome:surfMat('metal',{rough:.34,metal:.8,det:.1}), shell:surfMat('plain',{rough:.5,metal:.5,two:true}),
  wood:surfMat('wood',{rough:.6}), skin:surfMat('skin',{rough:.55}), cloth:surfMat('cloth',{rough:.9}), leather:surfMat('skin',{rough:.5,det:1.6}),
  glow:new THREE.MeshBasicMaterial({vertexColors:true,color:new THREE.Color(3.5,3.5,3.5)})
};
