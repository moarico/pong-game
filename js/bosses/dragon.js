'use strict';
// ---------- dragons: a serpent body that follows its head, great wings, a jaw that opens to roar and breathe ----------
function scP(p,s){ return [p[0]*s,p[1]*s,p[2]*s,p[3]*s,p[4]*s,p[5]*s,p[6],p[7],p[8],p[9]]; }
function dragonW(i,N){ if(i<5) return .72+i*.1; if(i<13) return 1.22+Math.sin((i-5)/8*Math.PI)*.28; return Math.max(.16,1.3*Math.pow(1-(i-13)/(N-13),1.1)); }
const WP={R:[0,0,0],E:[5.4,.35,1.5],W:[10.2,.15,-1.1],T:[[17.2,0,3],[15,-.15,7.4],[10.8,-.25,9.9],[6,-.2,9.8]],B:[0,-.1,6.6]};
function dragonWingGeo(s,col){                              // skin stretched between the fingers, sagging and scalloped at the edge
  const g=newPart(), c=lin3(col), L=function(a,b,t){ return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]; };
  const panel=function(a0,a1,b0,b1,sag,cut){ const U=9,V=7,k0=g.p.length/3; for(let u=0;u<=U;u++)for(let v=0;v<=V;v++){ const uu=u/U*(1-cut*Math.sin(v/V*Math.PI)*(u/U)), p=L(L(a0,a1,uu),L(b0,b1,uu),v/V); pv(g,p[0]*s,(p[1]-Math.sin(v/V*Math.PI)*sag*Math.sin(Math.min(1,uu*1.3)*1.57))*s,p[2]*s,c); }
    for(let u=0;u<U;u++)for(let v=0;v<V;v++){ const q=k0+u*(V+1)+v; g.i.push(q,q+1,q+V+1,q+1,q+V+2,q+V+1); } };
  const m=L(WP.E,WP.W,.12);
  panel(WP.W,WP.T[0],WP.W,WP.T[1],.5,.13); panel(WP.W,WP.T[1],WP.W,WP.T[2],.6,.13); panel(WP.W,WP.T[2],m,WP.T[3],.8,.13); panel(m,WP.T[3],WP.R,WP.B,.9,.12);
  panel(WP.R,WP.R,WP.E,WP.W,0,0);
  return fuse([g]);
}
function claws(x,y,z,s,col){ const o=[]; for(const k of [-1,0,1]) o.push(tubeP([[x+k*.22*s,y,z],[x+k*.34*s,y+.06*s,z-.45*s],[x+k*.4*s,y-.05*s,z-.85*s],[x+k*.42*s,y-.32*s,z-1.05*s]],[.15*s,.13*s,.09*s,.005],col,8,10)); return o; }
function makeDragon(o){
  const s=o.s, C=o.cols, N=26, segLen=1.55*s, objs=[];
  const add=function(m){ scene.add(m); objs.push(m); m.traverse(function(q){ if(q.isMesh){ q.castShadow=true; } }); return m; };
  // the head, with a jaw that opens and eyelids that lift
  const head=new THREE.Group(), jaw=new THREE.Group(), eyes=new THREE.Group(), mouthGlow=new THREE.Group();
  const mS=surfMat('scale',{rough:.38,metal:.12,det:s*1.15}), mB=surfMat('scale',{rough:.36,metal:.12,det:s*.5,uv:true}), mH=surfMat('horn',{rough:.4,det:s*2}), X=function(g){ return xf(g,[0,0,0],null,s); };
  const Hd=[loft('z',[[-4,.2,.16,.1,.1,C.body],[-3.8,.46,.34,.18,.08,C.body],[-3.35,.62,.46,.24,.06,C.body],[-2.7,.62,.42,.28,.04,C.body],[-2,.74,.5,.32,.05,C.body],[-1.45,.95,.78,.4,.05,C.body],[-.7,1.12,.98,.5,0,C.body],[.2,1.14,1,.68,0,C.body],[1.1,1,.96,.86,0,C.body],[2,.8,.84,.8,-.02,C.body]],30),
    loft('z',[[-3.9,.02,.02,.02,.42,C.dark],[-3,.16,.12,.2,.44,C.dark],[-1.6,.22,.16,.3,.72,C.dark],[-.2,.24,.14,.3,.96,C.dark],[1.8,.06,.05,.2,.84,C.dark]],12)];
  for(const g of both([tubeP([[.42,.4,-2.9],[.72,.66,-1.9],[1.02,.94,-1.15],[1.18,.86,-.3],[1.1,.8,.7]],[.06,.17,.25,.23,.1],C.body,10,18),tubeP([[.55,-.1,-3.2],[.98,-.12,-1.6],[1.22,-.05,-.3],[1.1,.05,1]],[.05,.13,.2,.12],C.body,10,16),ball(.3,.36,-3.66,.17,.12,.2,C.body,12)])) Hd.push(g);
  head.add(sculpt(Hd.map(X),mS));
  const Hn=both([tubeP([[.62,.8,.5],[.95,1.35,1.5],[1.3,1.75,2.9],[1.3,2.2,4.3],[1.02,3,5.5]],[.36,.3,.22,.13,.01],C.horn,12,26),tubeP([[1.05,.35,.7],[1.55,.5,1.5],[1.8,.65,2.5]],[.2,.13,.01],C.horn,10,12),tubeP([[1.08,-.1,.6],[1.5,-.2,1.3],[1.66,-.2,2]],[.16,.1,.01],C.horn,10,12),tubeP([[.98,-.4,.3],[1.28,-.62,.9],[1.36,-.72,1.5]],[.13,.08,.01],C.horn,8,10)]);
  for(let k=0;k<5;k++) Hn.push(tubeP([[0,.92+.04*k,-1.2+k*.62],[0,1.35+.08*k,-.95+k*.64],[0,1.6+.12*k,-.5+k*.68]],[.13,.08,.005],C.spine,8,8));
  if(o.whiskers) for(const g of both([tubeP([[.45,.1,-3.5],[1.3,.3,-4.2],[2.1,-.1,-3.2],[2.6,.5,-1.4],[3.3,.2,.6]],[.09,.07,.055,.04,.008],C.spine,8,30)])) Hn.push(g);
  const Tq=[]; for(const sd of [1,-1]) for(let k=0;k<9;k++){ const z=-3.72+k*.3, x=sd*(.36+.26*Math.min(1,k/2.5)), l=k===1?.52:(k===0?.3:.24+.06*(k%2)); Tq.push(tubeP([[x,-.1,z],[x*1.02,-.1-l*.6,z-.02],[x*.98,-.1-l,z+.05]],[.075,.055,.004],0xe9dfc6,7,5)); }
  head.add(sculpt(Hn.map(X),mH)); head.add(sculpt(Tq.map(X),SM.chrome===0?mH:mH)); head.add(sculpt(both([ball(.33,.42,-3.82,.07,.05,.09,0x050505,8)]).map(X),SM.rubber));
  const Jt=[]; for(const sd of [1,-1]) for(let k=0;k<8;k++){ const z=-4.1+k*.32, x=sd*(.3+.22*Math.min(1,k/2.5)), l=k===0?.46:.22+.06*(k%2); Jt.push(tubeP([[x,.08,z],[x*1.02,.08+l*.6,z],[x,.08+l,z+.05]],[.07,.05,.004],0xe9dfc6,7,5)); }
  jaw.add(sculpt([loft('z',[[-4.35,.12,.08,.1,-.06,C.belly],[-4.1,.38,.12,.22,-.06,C.belly],[-3.4,.52,.13,.28,-.05,C.belly],[-2.2,.62,.14,.34,-.05,C.belly],[-1,.82,.16,.42,-.03,C.belly],[.1,.9,.25,.45,0,C.belly]],24)].concat(o.whiskers?[tubeP([[0,-.3,-3.9],[0,-.8,-3.8],[0,-1.3,-3.3]],[.12,.09,.01],C.spine,8,8),tubeP([[.15,-.3,-3.6],[.25,-.7,-3.4],[.3,-1,-2.9]],[.1,.07,.01],C.spine,8,8),tubeP([[-.15,-.3,-3.6],[-.25,-.7,-3.4],[-.3,-1,-2.9]],[.1,.07,.01],C.spine,8,8)]:[]).map(X),mS)); jaw.add(sculpt(Jt.map(X),mH));
  jaw.add(sculpt([loft('z',[[-3.6,.03,.03,.03,.14,0x8a2a30],[-3.2,.16,.05,.05,.12,0x8a2a30],[-1.6,.3,.08,.08,.1,0x7a2028],[0,.36,.1,.1,.1,0x5a141c]],12)].map(X),SM.leather));
  jaw.position.set(0,-.55*s,.6*s); head.add(jaw);
  eyes.add(sculpt(both([ball(.98,0,-1.18,.15,.235,.27,C.eye,16)]).map(X),SM.glow)); eyes.add(sculpt(both([ball(1.075,0,-1.2,.065,.2,.055,0x020202,10)]).map(X),SM.rubber)); eyes.position.y=.44*s; head.add(eyes);
  mouthGlow.add(sculpt([ball(0,-.42,-1.9,.42,.22,1.1,C.glow,12)].map(X),SM.glow)); head.add(mouthGlow); mouthGlow.visible=false;
  add(head);
  // the body: one continuous scaled hide skinned over the spine every frame, with a crest of spines riding on it
  const segs=[];
  for(let i=0;i<N;i++){
    const w=dragonW(i,N), m=new THREE.Group(), sp=[];
    for(const f of [0,.5]) sp.push(tubeP([[0,w*.82*s,(-.2+f)*segLen],[0,w*1.32*s,(.05+f)*segLen],[0,w*1.62*s,(.45+f)*segLen]],[.2*w*s,.12*w*s,.004],C.spine,8,8));
    if(i===N-1) for(const q of [[0,1],[0,-1],[1,0],[-1,0]]) sp.push(tubeP([[0,0,.2*segLen],[q[0]*.7*s,q[1]*.7*s,.9*segLen],[q[0]*.95*s,q[1]*.95*s,1.7*segLen]],[.14*s,.12*s,.004],C.spine,8,10));
    m.add(sculpt(sp,mH));
    if(o.finGlow&&i<N-4) m.add(sculpt(both([ball(w*.93*s,.12*s,0,.05*s,.10*s,.17*segLen,C.glow,8)]),SM.glow));
    segs.push(add(m));
  }
  const BR=N*3+2, BS=22, bodyP=new Float32Array(BR*(BS+1)*3), bodyG=new THREE.BufferGeometry();
  (function(){ const c=new Float32Array(BR*(BS+1)*3), a=new Float32Array(BR*(BS+1)*2), ix=[], cb=lin3(C.body), cl=lin3(C.belly), cd=lin3(C.dark);
    for(let r=0;r<BR;r++)for(let k=0;k<=BS;k++){ const q=r*(BS+1)+k, t=k/BS*6.28319, up=-Math.cos(t), bl=smooth01((-up-.52)/.22), tp=smooth01((up-.55)/.4)*.8; for(let j=0;j<3;j++) c[q*3+j]=(cb[j]*(1-tp)+cd[j]*tp)*(1-bl)+cl[j]*bl;
      a[q*2]=k/BS*(26); a[q*2+1]=r*1.55; if(r<BR-1&&k<BS) ix.push(q,q+1,q+BS+1,q+1,q+BS+2,q+BS+1); }
    bodyG.setAttribute('position',new THREE.BufferAttribute(bodyP,3)); bodyG.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(bodyP.length),3)); bodyG.setAttribute('color',new THREE.BufferAttribute(c,3)); bodyG.setAttribute('aS',new THREE.BufferAttribute(a,2)); bodyG.setIndex(ix); })();
  const bodyM=sculpt(bodyG,mB); bodyM.frustumCulled=false; add(bodyM);
  const bC=new THREE.CatmullRomCurve3([]), bQ=new THREE.Quaternion(), bV=new THREE.Vector3(), bX=new THREE.Vector3(), bY=new THREE.Vector3(), bN=new THREE.Vector3(), bA=new THREE.Vector3();
  function skinBody(br){
    const pts=[head.position].concat(b.segPos), nA=bodyG.attributes.normal.array; bC.points=pts;
    for(let r=0;r<BR;r++){ const u=r/(BR-1), f=u*N, i=Math.min(N-1,Math.floor(f)), w=(r===BR-1?.02:dragonW(Math.max(0,f-1),N))*s*br, A=segs[Math.max(0,i-1)], Z=segs[Math.min(N-1,i)];
      bC.getPoint(u,bV); bQ.copy(A.quaternion).slerp(Z.quaternion,f-i); if(r<4) bQ.slerp(head.quaternion,1-r/4); bX.set(1,0,0).applyQuaternion(bQ); bY.set(0,1,0).applyQuaternion(bQ);
      for(let k=0;k<=BS;k++){ const t=k/BS*6.28319, cx=Math.sin(t), cy=-Math.cos(t), q=(r*(BS+1)+k)*3; bN.copy(bX).multiplyScalar(cx).addScaledVector(bY,cy); bA.copy(bV).addScaledVector(bX,cx*w).addScaledVector(bY,cy*w*(cy>0?.92:.84));
        bodyP[q]=bA.x; bodyP[q+1]=bA.y; bodyP[q+2]=bA.z; nA[q]=bN.x; nA[q+1]=bN.y; nA[q+2]=bN.z; } }
    bodyG.attributes.position.needsUpdate=true; bodyG.attributes.normal.needsUpdate=true;
  }
  // great wings on the shoulders
  const membMat=surfMat('membrane',{rough:.55,two:true,det:s}); membMat.emissive.setHex(C.membGlow).convertSRGBToLinear(); membMat.emissiveIntensity=.10;
  const wings=[];
  for(const side of [1,-1]){
    const g=new THREE.Group(), inner=new THREE.Group();
    const bn=[tubeP([WP.R,[2.8,.35,.9],WP.E],[.62,.44,.36],C.body,14,12),tubeP([WP.E,[7.8,.45,.3],WP.W],[.4,.34,.3],C.body,14,12),ball(WP.E[0],WP.E[1],WP.E[2],.42,.4,.42,C.body,12),ball(WP.W[0],WP.W[1],WP.W[2],.38,.36,.38,C.body,12)];
    const fg=WP.T.map(function(t,i){ const w=i===3?[WP.E[0]+.58,.33,1.19]:WP.W, m=[(w[0]+t[0])/2+.5*(1-i*.3),(w[1]+t[1])/2+.4,(w[2]+t[2])/2-.5*(1-i*.2)]; return tubeP([w,m,t],[.24,.15,.03],C.body,9,16); });
    inner.add(sculpt(bn.concat(fg).map(X),mS)); inner.add(sculpt([tubeP([WP.W,[10.7,.5,-1.9],[11.3,.4,-2.7],[11.5,-.1,-3.2]],[.2,.15,.09,.005],C.horn,8,10)].map(X),mH));
    const mem=new THREE.Mesh(dragonWingGeo(s,C.memb),membMat); mem.castShadow=true; inner.add(mem);
    g.add(inner); g.scale.x=side; add(g); wings.push({g:g,inner:inner,side:side});
  }
  // four legs that tuck up in flight
  const legs=[];
  for(const at of [5,12]) for(const side of [1,-1]){
    const g=new THREE.Group(), w=dragonW(at,N);
    g.add(sculpt([loft('y',[[.35,.2,.3,.3,0,C.body],[.05,.52,.62,.66,0,C.body],[-.6,.5,.62,.6,0,C.body],[-1.25,.32,.36,.4,-.08,C.body],[-1.5,.3,.34,.36,-.16,C.body],[-2.1,.25,.27,.3,-.12,C.body],[-2.55,.22,.26,.26,.02,C.body],[-2.75,.32,.5,.3,.05,C.body],[-2.86,.3,.46,.26,.05,C.body]],18)].map(X),mS));
    g.add(sculpt(claws(0,-2.72,-.2,1,C.horn).concat([tubeP([[0,-2.7,.2],[0,-2.75,.6],[0,-2.95,.85]],[.12,.08,.005],C.horn,8,8)]).map(X),mH));
    add(g); legs.push({g:g,at:at,side:side,off:w*.85*s});
  }
  const dummy=new THREE.Object3D();
  const b=makeBoss({id:o.id, name:o.name, card:o.card, title:o.title, kanji:o.kanji, color:o.color, music:'dragon', maxhp:o.maxhp, hitCol:o.hitCol,
    home:o.nest.clone(), vis:o.vis||700, dieDur:4.5});
  Object.assign(b,{s:s, N:N, segLen:segLen, head:head, jaw:jaw, eyes:eyes, mouthGlow:mouthGlow, segs:segs, wings:wings, legs:legs, objs:objs,
    path:[], hp0:new THREE.Vector3(), dir:new THREE.Vector3(0,0,-1), segPos:[], spd:0, mode:'circle', modeT:4, ang:0, flap:0,
    wingOpen:0, jawOpen:0, eyesOpen:0, eyeLid:.08, tuck:0, fall:0, breathT:0, castN:0, o:o});
  for(let i=0;i<N;i++) b.segPos.push(new THREE.Vector3());
  const A=o.arena;
  function ground(x,z){ return Math.max(surfaceY(x,z,o.nest.y+40),o.cave?o.nest.y:-1e9); }
  function coil(){                                          // asleep: the body wound round the nest, the head resting at its heart
    const pts=[], n=o.nest, a0=o.coilA||0;
    for(let k=0;k<=52;k++){ const a=a0+k*.21, r=(o.coilR||9)*s*(1-k/52*.62), x=n.x+Math.cos(a)*r, z=n.z+Math.sin(a)*r;
      const gy=o.cave?n.y:surfaceY(x,z,n.y+12); pts.push(new THREE.Vector3(x,gy+dragonW(Math.max(0,25-k/2),N)*.9*s,z)); }
    return pts;
  }
  b.reset=function(){
    b.path=coil(); const L=b.path.length;
    b.restHead=b.path[L-1].clone().addScaledVector(_bv.copy(b.path[L-1]).sub(b.path[L-2]).normalize(),1.6*s); b.restHead.y=b.path[L-1].y+.25*s;
    b.hp0.copy(b.restHead); b.path.push(b.restHead.clone());
    b.dir.copy(b.restHead).sub(b.path[L-1]).setY(0).normalize();
    b.eyesOpen=0; b.eyeLid=.08; b.wingOpen=0; b.jawOpen=0; b.mode='circle'; b.modeT=4; b.fall=0; b.spd=0; b.tuck=0;
    for(const m of objs) m.visible=b.shown;
    place(0);
  };
  function pushPath(){ const last=b.path[b.path.length-1]; if(last.distanceToSquared(b.hp0)>segLen*segLen*.09) b.path.push(b.hp0.clone()); }
  function place(dt){
    // body segments ride the path the head has flown
    let need=segLen*.95, acc=0, pA=b.hp0, i=0, lastK=0;
    for(let k=b.path.length-1;k>=0&&i<N;k--){ const pB=b.path[k], L=pA.distanceTo(pB);
      while(i<N&&acc+L>=need){ b.segPos[i].lerpVectors(pA,pB,L>0?(need-acc)/L:0); i++; need+=segLen; }
      acc+=L; pA=pB; lastK=k; }
    for(;i<N;i++) b.segPos[i].copy(i?b.segPos[i-1]:b.hp0);
    if(lastK>4) b.path.splice(0,lastK-3);
    const br=1+Math.sin(b.t*1.3)*.025*(b.state==='sleep'?1:0);
    for(let j=0;j<N;j++){ const m=segs[j], p=b.segPos[j], q=j?b.segPos[j-1]:b.hp0;
      m.position.copy(p); dummy.position.copy(p); dummy.lookAt(_bv.copy(p).multiplyScalar(2).sub(q)); m.quaternion.copy(dummy.quaternion); m.scale.set(br,br,1); }
    head.position.copy(b.hp0); skinBody(br);
    // eyes, jaw, wings, legs
    b.eyeLid+=((b.eyesOpen?1:.08)-b.eyeLid)*Math.min(1,dt*6); eyes.scale.y=b.eyeLid;
    jaw.rotation.x=-b.jawOpen*.6; mouthGlow.visible=!!(b.jawOpen>.3&&b.breathing);
    const sh=segs[4], open=b.wingOpen;
    for(const w of wings){
      w.g.position.copy(sh.position); w.g.quaternion.copy(sh.quaternion);
      const flap=open>.5?Math.sin(b.flap)*(.55+.25*open)-.1:0;
      w.inner.rotation.set(0,(1-open)*.9,open>.02?flap-(1-open)*1.1:-.15);
      w.inner.scale.set(.32+.68*open,1,.5+.5*open);
      w.inner.position.set(.8*s,.6*s,-.4*s);
    }
    for(const l of legs){ const sg=segs[l.at]; l.g.position.copy(sg.position).addScaledVector(_bv.set(1,0,0).applyQuaternion(sg.quaternion),l.side*l.off); l.g.quaternion.copy(sg.quaternion); l.g.rotateX(b.tuck*1.2); }
    // the parts you can hit
    b.parts.length=0;
    b.parts.push({p:head.position,r:2.6*s,mul:2,aim:1});
    for(const k of [1,4,7,10,13,17,21]) b.parts.push({p:b.segPos[k],r:dragonW(k,N)*1.7*s,mul:1,aim:k===7});
    for(const w of wings){ w.mid=w.mid||new THREE.Vector3(); w.mid.set(7*s,0,4*s).applyMatrix4(w.inner.matrixWorld); b.parts.push({p:w.mid,r:4*s,mul:.5}); }
  }
  function faceDir(d,dt,k){ dummy.position.copy(head.position); dummy.lookAt(_bv.copy(head.position).sub(d)); head.quaternion.slerp(dummy.quaternion,Math.min(1,dt*(k||5))); }
  function steer(target,spd,dt,turn){
    _bv2.copy(target).sub(b.hp0); const d=_bv2.length(); if(d>.01) _bv2.divideScalar(d);
    b.dir.lerp(_bv2,Math.min(1,dt*(turn||1.6))).normalize();
    b.spd+=(spd-b.spd)*Math.min(1,dt*1.5);
    b.hp0.addScaledVector(b.dir,b.spd*dt);
    if(o.cave){ const dx=b.hp0.x-A.x, dz=b.hp0.z-A.z, r=Math.hypot(dx,dz); if(r>A.r){ b.hp0.x=A.x+dx/r*A.r; b.hp0.z=A.z+dz/r*A.r; } b.hp0.y=Math.max(A.ymin,Math.min(A.ymax,b.hp0.y)); }
    else{ const gy=ground(b.hp0.x,b.hp0.z); if(b.hp0.y<gy+4*s){ b.hp0.y=gy+4*s; if(b.dir.y<0) b.dir.y*=-.3; } }
    faceDir(b.dir,dt,6); pushPath();
  }
  b.show=function(on){ for(const m of objs) m.visible=on; if(on) place(0); };
  b.sleep=function(dt){ b.hp0.copy(b.restHead); b.hp0.y+=Math.sin(b.t*1.3)*.12*s; faceDir(b.dir,dt,3); b.jawOpen=0; place(dt); };
  b.trigger=o.trigger; b.leash=o.leash;
  b.intro=function(dt,t){
    if(t<5.6){ b.sleep(dt); return; }
    if(t<8.8){                                              // rise up, spread the wings, roar
      const k=ease(Math.min(1,(t-5.6)/2.4));
      _bv3.copy(b.restHead).addScaledVector(b.dir,4*s*k); _bv3.y+=(o.cave?8:13)*s*k;
      b.hp0.copy(_bv3); pushPath();
      b.wingOpen=Math.min(1,Math.max(0,(t-6)/1.6)); b.tuck=b.wingOpen; b.flap+=dt*3;
      b.jawOpen=(t>7.1&&t<8.3)?1:0;
      if(b.jawOpen&&Math.random()<.6){ const mp=_bv.set(0,-.4*s,-3.6*s).applyMatrix4(head.matrixWorld); fx(o.breath==='storm'?PT.GLOW:PT.FIRE,mp.x,mp.y,mp.z,rs()*3,2+Math.random()*3,rs()*3,.7,.6*s,1.6*s,.5,.8,1,1,1,1,0); }
      dummy.position.copy(head.position); dummy.lookAt(_bv.copy(head.position).sub(b.dir).setY(head.position.y-.5)); head.quaternion.slerp(dummy.quaternion,Math.min(1,dt*3));
      place(dt); return;
    }
    b.flap+=dt*4.2; b.wingOpen=1; b.tuck=1;                  // and take to the air
    b.ang+=dt*.5; const R=o.cave?A.r*.6:22*s;
    steer(_bv3.set(A.x+Math.cos(b.ang)*R,o.cave?A.ymin+14:o.nest.y+(18+(t-8.8)*6)*s,A.z+Math.sin(b.ang)*R),o.cave?12:26,dt,1.2);
    place(dt);
  };
  b.onFight=function(){ b.eyesOpen=1; b.wingOpen=1; b.tuck=1; b.mode='circle'; b.modeT=3+Math.random()*2; if(b.hp0.distanceTo(b.restHead)<2*s){ b.hp0.y+=10*s; pushPath(); } };
  b.fight=function(dt){
    const pl=bossTarget(b); if(!pl) return;
    const T=tgtPos(pl,new THREE.Vector3());
    b.modeT-=dt; b.flap+=dt*(b.mode==='dive'?1.5:4.4); b.jawOpen=Math.max(0,b.jawOpen-dt*2); b.breathing=false;
    const cruise=o.cave?13:30, R=o.cave?A.r*.62:o.orbitR||90;
    if(b.mode==='circle'){
      b.ang+=dt*cruise/R*.8;
      steer(_bv3.set(A.x+Math.cos(b.ang)*R,o.cave?A.ymin+12+Math.sin(b.t*.8)*6:Math.max(A.y,T.y+18)+Math.sin(b.t*.6)*12,A.z+Math.sin(b.ang)*R),cruise,dt);
      if(b.modeT<=0){ const r=Math.random(); b.mode=r<.38?'dive':(r<.72?'breath':'special'); b.modeT=b.mode==='dive'?4:(b.mode==='breath'?3.4:4.5); b.castN=0; b.breathT=0;
        if(b.mode==='dive'){ sfx('roar'); toast(b.name+' dives!'); } }
    }else if(b.mode==='dive'){
      steer(T,cruise*2.1,dt,2.4); b.wingOpen=.55;
      if(b.hp0.distanceTo(T)<4*s||b.modeT<=0){ b.mode='climb'; b.modeT=2.5; }
    }else if(b.mode==='climb'){
      b.wingOpen=1; steer(_bv3.copy(b.hp0).addScaledVector(b.dir,40).setY((o.cave?A.ymin+22:Math.max(A.y,T.y+40))),cruise*1.2,dt,1.4);
      if(b.modeT<=0){ b.mode='circle'; b.modeT=3+Math.random()*3; }
    }else if(b.mode==='breath'){                            // hang in the air and pour fire at you
      _bv.copy(b.hp0).sub(T).setY(0).normalize();
      steer(_bv3.copy(T).addScaledVector(_bv,o.cave?14:30*s/1.4).setY(T.y+(o.cave?6:12)),cruise*.45,dt,2);
      _bv2.copy(T).sub(b.hp0).normalize(); faceDir(_bv2,dt,8);
      b.jawOpen=1; b.breathing=true; b.breathT-=dt;
      if(b.breathT<=0){ b.breathT=.08;
        const mp=_bv.set(0,-.4*s,-3.8*s).applyMatrix4(head.matrixWorld), d=_bv2.copy(T).sub(mp).normalize();
        d.x+=rs()*.12; d.y+=rs()*.12; d.z+=rs()*.12; d.normalize();
        bossShot({p:mp.clone(),v:d.multiplyScalar(o.cave?26:38),life:3,dmg:3,r:1.3*s,trail:o.breath==='fire'?'fire':'glow',col:C.fireCol,ignite:o.breath==='fire'&&Math.random()<.3});
      }
      if(b.modeT<=0){ b.mode='circle'; b.modeT=3+Math.random()*2; }
    }else if(b.mode==='special'){
      steer(_bv3.copy(b.hp0).addScaledVector(b.dir,30).setY(Math.max(A.y,T.y+30)),cruise*.6,dt);
      b.breathT-=dt;
      if(b.breathT<=0&&b.castN<(o.breath==='fire'?12:5)){ b.castN++; b.breathT=o.breath==='fire'?.3:.7; b.jawOpen=1;
        if(o.breath==='storm'){ const x=T.x+rs()*10, z=T.z+rs()*10; later(.55,function(){ strike(x,z);
          for(const q of players){ if(!q.dead&&Math.hypot(q.pos.x-x,q.pos.z-z)<6) bossHitPlayer(q,6,_bv.set(x,q.pos.y,z),8); } });
          for(let i=0;i<14;i++){ const a=i/14*6.283; fx(PT.GLOW,x+Math.cos(a)*4,surfaceY(x,z,T.y+10)+.3,z+Math.sin(a)*4,0,1,0,.6,.5,.2,.6,.9,1.6,1,0,0,0); } }
        else if(o.breath==='fire'){ const gx=T.x+rs()*30, gz=T.z+rs()*30, sp=new THREE.Vector3(gx+rs()*20,T.y+70,gz+rs()*20);
          bossShot({p:sp,v:new THREE.Vector3(gx,T.y,gz).sub(sp).normalize().multiplyScalar(42),life:4,dmg:5,r:1.6,trail:'magma',boom:3,ignite:true,col:[1,.4,.1]}); }
        else{ for(let i=0;i<10;i++){ const a=i/10*6.283; bossShot({p:b.hp0.clone(),v:new THREE.Vector3(Math.cos(a)*18,-6,Math.sin(a)*18),life:2.2,dmg:3,r:1.2,trail:'glow',col:[.8,.3,1]}); } }
      }
      if(b.modeT<=0){ b.mode='circle'; b.modeT=3+Math.random()*2; }
    }
    if(b.jawOpen>.5&&Math.random()<.3) sfx('crackle');
    // anything it touches gets hurt
    for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3);
      for(let k=0;k<4;k++){ const pt=b.parts[k]; if(pt&&pt.p.distanceTo(qp)<pt.r+(q.veh?5:1.2)){ bossHitPlayer(q,5,pt.p,10); break; } } }
    if(Math.random()<dt*.15) sfx('roar');
    place(dt);
  };
  b.onHurt=function(){ if(Math.random()<.12) sfx('roar'); };
  b.onPhase2=function(){ toast(b.name+' is enraged!'); sfx('roar'); };
  b.dying=function(dt){
    b.fall+=dt*14; b.hp0.y-=b.fall*dt; b.hp0.addScaledVector(b.dir,b.spd*dt*.5); b.wingOpen=Math.max(.2,b.wingOpen-dt*.5); b.jawOpen=1; pushPath();
    const gy=o.cave?A.ymin-2:ground(b.hp0.x,b.hp0.z);
    if(b.hp0.y<gy+1.5*s){ b.hp0.y=gy+1.5*s; if(!b.landed){ b.landed=1; sfx('boom'); shake=Math.max(shake,1.2);
      for(let i=0;i<40;i++) fx(PT.DUST,b.hp0.x+rs()*20,gy+1,b.hp0.z+rs()*20,rs()*6,2+Math.random()*4,rs()*6,3,2,7,.6,.55,.5,.6,.8,.3,0); } }
    if(Math.random()<.5){ const p=b.segPos[Math.floor(Math.random()*N)]; fx(PT.FIRE,p.x,p.y,p.z,rs()*4,4,rs()*4,.8,1,2.5,1,1,1,1,1,1,0); }
    if(b.dieT<.6) for(let i=0;i<4;i++){ const p=b.segPos[Math.floor(Math.random()*N)]; fx(PT.FLASH,p.x,p.y,p.z,0,0,0,.2,3,8,C.fireCol[0],C.fireCol[1],C.fireCol[2],1,0,0,0); }
    place(dt);
  };
  b.onDeath=function(){ later(4.4,function(){ if(o.loot) o.loot(); }); b.landed=0; b.fall=0; };
  b.cineSpots=function(){
    const n=o.nest, a=o.camA||.7, D=o.cave?20:44*s/1.5, up=o.cave?9:D*.42;
    const side=new THREE.Vector3(Math.cos(a+1.4),0,Math.sin(a+1.4));
    const safe=function(v){ if(!o.cave){ const g=surfaceY(v.x,v.z,v.y+30); if(v.y<g+2.5) v.y=g+2.5; } return v; };
    const eyeW=function(){ return _bv2.set(.98*s,.38*s,-.95*s).applyMatrix4(head.matrixWorld); };
    const sideOf=function(){ return new THREE.Vector3(1,0,0).applyQuaternion(head.quaternion); };
    const fwd=function(){ return new THREE.Vector3(0,0,-1).applyQuaternion(head.quaternion); };
    const eA=safe(b.restHead.clone().addScaledVector(sideOf(),6*s).addScaledVector(fwd(),-1*s).add(_bv.set(0,1.4*s,0)));
    const eB=safe(b.restHead.clone().addScaledVector(sideOf(),4.6*s).addScaledVector(fwd(),-.4*s).add(_bv.set(0,.9*s,0)));
    return {
      wideA:safe(new THREE.Vector3(n.x+Math.cos(a)*D,n.y+up,n.z+Math.sin(a)*D)), wideB:safe(new THREE.Vector3(n.x+Math.cos(a+.3)*D*.78,n.y+up*.72,n.z+Math.sin(a+.3)*D*.78)),
      wideLook:new THREE.Vector3(n.x,n.y+3*s,n.z), wideFov:o.cave?62:46,
      eyeA:eA, eyeB:eB, eyeLook:eyeW,
      riseCam:function(k){ return safe(new THREE.Vector3(n.x,n.y,n.z).addScaledVector(side,(o.cave?14:15*s)*(1+.1*k)).add(_bv.set(0,1.5*s,0))); },
      riseLook:function(){ return head.position.clone(); }, riseFov:o.cave?66:60,
      orbit:function(k){ const aa=a+2+k*1.1; return safe(new THREE.Vector3(head.position.x+Math.cos(aa)*(o.cave?14:24*s),head.position.y+4*s,head.position.z+Math.sin(aa)*(o.cave?14:24*s))); },
      orbitLook:function(){ return head.position.clone(); }
    };
  };
  b.cine=function(){ return bossShots4(b); };
  b.reset();
  return b;
}
