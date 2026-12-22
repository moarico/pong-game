'use strict';
// ---------- the Kraken: a vast squid asleep under the wrecks; its tentacles rise out of the sea and slam down ----------
function makeKraken(){
  const K=KRAKEN_SITE, BD=0x6b1f3a, SP=0x9a3a52, UN=0xd28a8a, NT=8, NS=16;
  const root=new THREE.Group();
  const mW=surfMat('wet',{rough:.24,det:1}), mT=surfMat('wet',{rough:.24,det:.6});
  root.add(sculpt([loft('y',[[-1.4,2.6,2.4,2.4,0,UN],[-.6,4.4,4,4,0,UN],[.4,5,4.6,4.6,0,SP],[2,4.7,4.3,4.4,0,BD],[4,4.5,4,4.3,0,BD],[6,4.7,4,4.6,-.2,BD],[8.5,5.1,4.3,5,-.5,BD],[11,5,4.3,5,-1,BD],[13.5,4.3,3.8,4.4,-1.7,BD],[15.8,3.1,2.8,3.2,-2.4,BD],[17.6,1.6,1.5,1.7,-3,BD],[18.6,.3,.3,.3,-3.3,BD]],40)].concat(both([
    tubeP([[2.9,10.1,-2.9],[4.5,10.2,-1.5],[5,9.9,.2],[4.7,9.4,2]],[.35,.75,.7,.2],BD,12,18),tubeP([[3.1,7,-2.7],[4.55,6.9,-1.2],[4.7,7,.6]],[.25,.5,.2],BD,12,14),
    foil([[3.4,15.2,.6,6.2,.45],[5.4,15.9,1.2,5.2,.3],[7.6,16.2,2.6,3.2,.16],[8.6,16.1,3.8,1.2,.05]],SP)])),mW));
  root.add(sculpt([loft('y',[[2.2,.8,1,.3,4,0x2a1a10],[1.5,.75,1.5,.3,4,0x2a1a10],[.7,.35,1.6,.3,4,0x2a1a10],[.2,.06,1.3,.2,4,0x2a1a10]],14),loft('y',[[1,.9,.9,.3,3.8,0x1a0f08],[.4,.8,1.1,.3,3.8,0x1a0f08],[-.1,.3,.6,.2,3.8,0x1a0f08]],14)],surfMat('horn',{rough:.3,det:4})));
  const eyes=new THREE.Group(); eyes.add(sculpt(both([ball(4.62,0,-2.3,.62,.92,1.05,0xb06a10,26)]),surfMat('wet',{rough:.12,det:.4}))); eyes.add(sculpt(both([xf(ball(0,0,0,.12,.52,.78,0xff8a14,20),[5.08,0,-2.56],[0,.42,0])]),new THREE.MeshBasicMaterial({vertexColors:true,color:new THREE.Color(1.1,1.1,1.1)}))); eyes.add(sculpt(both([xf(ball(0,0,0,.1,.17,.6,0x030303,16),[5.17,0,-2.6],[0,.42,0])]),SM.rubber)); eyes.position.set(0,8.4,1.4); root.add(eyes);
  root.traverse(function(q){ if(q.isMesh) q.castShadow=true; }); scene.add(root);
  // tentacles: eight continuous tubes bent along curves every frame, with two rows of suckers underneath
  const TS=12, TR=NS*2+1, tP=new Float32Array(NT*TR*TS*3), tN=new Float32Array(NT*TR*TS*3), tG=new THREE.BufferGeometry();
  (function(){ const c=new Float32Array(tP.length), ix=[], a=lin3(BD), u=lin3(UN); for(let t=0;t<NT;t++)for(let r=0;r<TR;r++)for(let k=0;k<TS;k++){ const q=(t*TR+r)*TS+k, un=smooth01((-Math.sin(k/TS*6.28319)-.25)/.4); for(let j=0;j<3;j++) c[q*3+j]=a[j]+(u[j]-a[j])*un; if(r<TR-1){ const k2=(k+1)%TS, b0=(t*TR+r)*TS; ix.push(q,q+TS,b0+k2,b0+k2,q+TS,b0+TS+k2); } }
    tG.setAttribute('position',new THREE.BufferAttribute(tP,3)); tG.setAttribute('normal',new THREE.BufferAttribute(tN,3)); tG.setAttribute('color',new THREE.BufferAttribute(c,3)); tG.setIndex(ix); })();
  const inst=new THREE.Group(), tubes=sculpt(tG,mT); tubes.frustumCulled=false; inst.add(tubes);
  const sG=fuse([loft('y',[[0,.34,.34,.34,0,UN],[.16,.42,.42,.42,0,0xe9b9ae],[.24,.36,.36,.36,0,0xe9b9ae],[.12,.2,.2,.2,0,0x7a3a3a]],12,true)]), suck=new THREE.InstancedMesh(sG,surfMat('plain',{rough:.35,two:true}),NT*(TR-3)*2); suck.frustumCulled=false; inst.add(suck); scene.add(inst);
  const tent=[]; for(let i=0;i<NT;i++) tent.push({a:i/NT*6.283+.2, st:'idle', t:0, tip:new THREE.Vector3(), aim:new THREE.Vector3(), mid:new THREE.Vector3(), ph:Math.random()*6, hitDone:false});
  const home=new THREE.Vector3(K.x+.5,SEA-6,K.z+.5);
  const b=makeBoss({id:'kraken', name:'The Kraken', title:'Terror of the Deep', kanji:'海魔', color:'#7b2fb8', music:'kraken', maxhp:3200,
    hitCol:[.6,.2,.9], home:home.clone(), vis:520, dieDur:5});
  Object.assign(b,{root:root, eyes:eyes, inst:inst, tent:tent, pos:home.clone(), yaw:0, rise:0, diveT:22, diving:0, move:null, slamT:2});
  const m4=new THREE.Matrix4(), q4=new THREE.Quaternion(), s3=new THREE.Vector3(), up=new THREE.Vector3(0,1,0), d3=new THREE.Vector3();
  const R0=new THREE.Vector3(), C1=new THREE.Vector3(), C2=new THREE.Vector3(), P3=new THREE.Vector3(), Pp=new THREE.Vector3();
  const tU=new THREE.Vector3(), tF=new THREE.Vector3(), tS=new THREE.Vector3(), out0=new Float32Array(NT*2);
  function bez(t,a,b2,c,d,out){ const u=1-t; return out.set(u*u*u*a.x+3*u*u*t*b2.x+3*u*t*t*c.x+t*t*t*d.x, u*u*u*a.y+3*u*u*t*b2.y+3*u*t*t*c.y+t*t*t*d.y, u*u*u*a.z+3*u*u*t*b2.z+3*u*t*t*c.z+t*t*t*d.z); }
  function layTentacles(dt){
    const base=b.pos.y+1.5;
    for(let i=0;i<NT;i++){
      const T=tent[i], ca=Math.cos(T.a+b.yaw), sa=Math.sin(T.a+b.yaw), out=d3.set(ca,0,sa);
      R0.set(b.pos.x+ca*3.6,base,b.pos.z+sa*3.6); out0[i*2]=ca; out0[i*2+1]=sa;
      T.t+=dt;
      const lift=b.rise;
      if(T.st==='idle'){ const sw=Math.sin(b.t*.9+T.ph);
        T.tip.set(R0.x+out.x*(13+sw*2)+(-out.z)*Math.sin(b.t*.7+T.ph)*4, SEA-2+lift*(5+Math.sin(b.t*1.1+T.ph*2)*4), R0.z+out.z*(13+sw*2)+out.x*Math.sin(b.t*.7+T.ph)*4); }
      else if(T.st==='rise'){ const k=Math.min(1,T.t/.9); C2.copy(T.aim).sub(R0).setY(0).normalize();
        T.tip.lerp(_bv.set(R0.x+C2.x*9,SEA+24,R0.z+C2.z*9),Math.min(1,dt*4)); if(k>=1){ T.st='slam'; T.t=0; sfx('swing'); } }
      else if(T.st==='slam'){ T.tip.lerp(T.aim,Math.min(1,dt*10));
        if(T.tip.distanceTo(T.aim)<2||T.t>.5){ T.st='back'; T.t=0; const p=T.aim; splash(p.x,SEA+.9,p.z,3.5); waterBlast(p.x,SEA,p.z,4,30); sfx('boom'); shake=Math.max(shake,.7);
          for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3); if(Math.hypot(qp.x-p.x,qp.z-p.z)<7&&qp.y<SEA+12) bossHitPlayer(q,8,p,14); }
          if(!waterAt(p.x,SEA,p.z)&&solidAt(p.x,p.y-1,p.z)) explode(p.x,p.y,p.z,3,.6); } }
      else if(T.st==='back'){ if(T.t>1.6) T.st='idle'; T.tip.lerp(_bv.set(R0.x+out.x*13,SEA-2,R0.z+out.z*13),Math.min(1,dt*1.5)); }
      C1.copy(R0).addScaledVector(out,5); C1.y=base+lift*6;
      C2.copy(T.tip).addScaledVector(up,T.st==='slam'?8:4); C2.x+=(R0.x-T.tip.x)*.2; C2.z+=(R0.z-T.tip.z)*.2;
      Pp.copy(R0); tU.set(-out0[i*2],.0,-out0[i*2+1]);
      for(let k=0;k<TR;k++){ const u=k/(TR-1); bez(u,R0,C1,C2,T.tip,P3); bez(Math.min(1,u+.02),R0,C1,C2,T.tip,tF); bez(Math.max(0,u-.02),R0,C1,C2,T.tip,Pp); tF.sub(Pp).normalize();
        tU.addScaledVector(tF,-tU.dot(tF)); if(tU.lengthSq()<1e-4) tU.set(0,1,0).addScaledVector(tF,-tF.y); tU.normalize(); tS.crossVectors(tF,tU);      // tU points to the back of the arm
        const w=(k===TR-1?.04:(1.35*Math.pow(1-u,.85)+.13))*(1+.04*Math.sin(b.t*3-k*.6+T.ph));
        for(let q=0;q<TS;q++){ const t=q/TS*6.28319, cx=Math.cos(t), cy=Math.sin(t), o3=((i*TR+k)*TS+q)*3; for(let j=0;j<3;j++){ const n=(j===0?tS.x*cx+tU.x*cy:j===1?tS.y*cx+tU.y*cy:tS.z*cx+tU.z*cy); tN[o3+j]=n; tP[o3+j]=(j===0?P3.x:j===1?P3.y:P3.z)+n*w*(cy<0?.88:1); } }
        if(k>1&&k<TR-1) for(const e of [0,1]){ const a=(e?.42:-.42); d3.copy(tU).multiplyScalar(-Math.cos(a)).addScaledVector(tS,Math.sin(a)); q4.setFromUnitVectors(up,d3); m4.compose(_bv2.copy(P3).addScaledVector(d3,w*.84),q4,s3.setScalar(w*.95)); suck.setMatrixAt((i*(TR-3)+k-2)*2+e,m4); }
        if(k===Math.round(TR*.6)) T.mid.copy(P3);
      }
    }
    tG.attributes.position.needsUpdate=true; tG.attributes.normal.needsUpdate=true; suck.instanceMatrix.needsUpdate=true;
  }
  const ew1=new THREE.Vector3(), ew2=new THREE.Vector3(), hw=new THREE.Vector3();
  function parts(){
    root.updateMatrixWorld(true); b.parts.length=0;
    ew1.set(4.9,8.4,-1).applyMatrix4(root.matrixWorld); ew2.set(-4.9,8.4,-1).applyMatrix4(root.matrixWorld); hw.set(0,9,0).applyMatrix4(root.matrixWorld);
    b.parts.push({p:ew1,r:1.8,mul:2.5,aim:1},{p:ew2,r:1.8,mul:2.5,aim:1},{p:hw,r:5.6,mul:1.2,aim:1});
    for(const T of tent){ b.parts.push({p:T.tip,r:1.6,mul:.6},{p:T.mid,r:1.8,mul:.6}); }
  }
  function place(){ root.position.copy(b.pos); root.rotation.set(Math.sin(b.t*.8)*.04,b.yaw,Math.sin(b.t*.6)*.05); }
  function nearT(){ const pl=bossTarget(b); return pl?tgtPos(pl,new THREE.Vector3()):null; }
  b.trigger=function(pl){ const p=pl.veh?pl.veh.pos:pl.pos; return Math.hypot(p.x-home.x,p.z-home.z)<78&&p.y<SEA+90; };
  b.leash=function(pl){ const p=pl.veh?pl.veh.pos:pl.pos; return Math.hypot(p.x-home.x,p.z-home.z)<330; };
  b.reset=function(){ b.pos.copy(home); b.pos.y=SEA-26; b.rise=0; eyes.scale.y=.1; for(const T of tent){ T.st='idle'; } place(); layTentacles(0); parts(); };
  b.show=function(on){ root.visible=on; inst.visible=on; };
  b.sleep=function(dt){ b.pos.y=SEA-26; b.rise=0; place(); layTentacles(dt); parts();
    if(Math.random()<dt*6){ fx(PT.SPLASH,home.x+rs()*30,SEA+.95,home.z+rs()*30,0,.2,0,3,.6,2.2,.95,.97,1,.5,.4,0,0); }
    if(Math.random()<dt*.5) addRipple(home.x+rs()*20,home.z+rs()*20,.9); };
  b.intro=function(dt,t){
    eyes.scale.y+=((b.eyesOpen?1:.1)-eyes.scale.y)*Math.min(1,dt*5);
    if(t<3.2){ for(let i=0;i<3;i++) fx(PT.SPLASH,home.x+rs()*14,SEA+.95,home.z+rs()*14,rs(),1+Math.random()*2,rs(),1.5,.4,1.4,.95,.97,1,.7,.4,-3,0); }
    const k=t<3.2?0:Math.min(1,(t-3.2)/5);
    b.pos.y=SEA-26+(20*ease(k)); b.rise=Math.min(1,Math.max(0,(t-5.6)/2));
    if(t>5.6&&t<8.6&&Math.random()<.9){ for(let i=0;i<3;i++) fx(PT.SPLASH,b.pos.x+rs()*10,SEA+1+Math.random()*8,b.pos.z+rs()*10,rs()*3,-2,rs()*3,1.2,.5,1.6,.95,.97,1,.8,.2,-12,0); }
    const T=nearT(); if(T){ const want=Math.atan2(-(T.x-b.pos.x),-(T.z-b.pos.z)); let d=want-b.yaw; d=Math.atan2(Math.sin(d),Math.cos(d)); b.yaw+=d*Math.min(1,dt*.8); }
    place(); layTentacles(dt); parts();
  };
  b.onFight=function(){ b.pos.y=SEA-6; b.rise=1; b.eyesOpen=1; eyes.scale.y=1; b.slamT=1.5; b.diveT=22; };
  b.fight=function(dt){
    const T=nearT(); if(!T) return;
    const want=Math.atan2(-(T.x-b.pos.x),-(T.z-b.pos.z)); let d=want-b.yaw; d=Math.atan2(Math.sin(d),Math.cos(d)); b.yaw+=d*Math.min(1,dt*.7);
    b.diveT-=dt;
    if(b.diving){                                           // sinks, glides beneath the waves, and rises somewhere else
      b.diving-=dt; b.rise=Math.max(0,b.rise-dt);
      if(b.diving>2.5) b.pos.y=Math.max(SEA-26,b.pos.y-dt*8);
      else{ if(b.move){ b.pos.x=b.move.x; b.pos.z=b.move.z; b.move=null; } b.pos.y=Math.min(SEA-6,b.pos.y+dt*9); b.rise=Math.min(1,b.rise+dt*.8); }
      if(b.diving<=0){ b.diving=0; b.diveT=18+Math.random()*10; sfx('roar'); }
    }else if(b.diveT<=0){
      b.diving=5; const a=Math.random()*6.283, r=28+Math.random()*16; let nx=T.x+Math.cos(a)*r, nz=T.z+Math.sin(a)*r;
      if(heightAt(Math.floor(nx),Math.floor(nz))>SEA-10||Math.hypot(nx-home.x,nz-home.z)>280){ nx=home.x+rs()*30; nz=home.z+rs()*30; }
      b.move={x:nx,z:nz}; for(let i=0;i<40;i++) fx(PT.SMOKE,b.pos.x+rs()*14,SEA+.5,b.pos.z+rs()*14,rs()*3,.5,rs()*3,4,2,6,.05,.03,.08,.85,.6,0,0);
    }else{
      b.slamT-=dt;
      if(b.slamT<=0){ b.slamT=(b.phase===2?1.1:1.9)+Math.random();
        const free=tent.filter(function(x){ return x.st==='idle'; }); if(free.length){
          let best=free[0], bd=1e9; for(const x of free){ const ta=Math.cos(x.a+b.yaw)*(T.x-b.pos.x)+Math.sin(x.a+b.yaw)*(T.z-b.pos.z); if(-ta<bd){ bd=-ta; best=x; } }
          best.st='rise'; best.t=0; best.aim.set(T.x+rs()*3,Math.max(SEA+.9,surfaceY(T.x,T.z,T.y+2)),T.z+rs()*3);
          if(Math.hypot(T.x-b.pos.x,T.z-b.pos.z)>34){ best.aim.sub(b.pos).setY(0).setLength(32).add(b.pos); best.aim.y=SEA+.9; } } }
      if(b.phase===2&&Math.random()<dt*.25){ const p=b.pos; for(let i=0;i<8;i++) bossShot({p:new THREE.Vector3(p.x,SEA+8,p.z),v:new THREE.Vector3(Math.cos(i*.785)*22,10,Math.sin(i*.785)*22),life:2.5,dmg:4,r:1.5,grav:9.8,trail:'ink',col:[.3,.1,.5]}); sfx('splash'); }
    }
    place(); layTentacles(dt); parts();
    if(Math.random()<dt*2) addRipple(b.pos.x+rs()*8,b.pos.z+rs()*8,1);
  };
  b.onHurt=function(n){ if(n>30){ const p=b.pos; for(let i=0;i<20;i++) fx(PT.SMOKE,p.x+rs()*10,SEA+.4,p.z+rs()*10,rs()*3,.3,rs()*3,4,1.5,5,.04,.03,.07,.8,.5,0,0); } };
  b.onPhase2=function(){ toast('The Kraken thrashes in fury!'); sfx('roar'); };
  b.dying=function(dt){ b.pos.y-=dt*4; b.rise=Math.max(0,b.rise-dt*.4); for(const T of tent) T.st='back';
    if(Math.random()<.7) fx(PT.SMOKE,b.pos.x+rs()*12,SEA+.4,b.pos.z+rs()*12,rs()*3,.4,rs()*3,5,2,6,.05,.03,.08,.85,.5,0,0);
    if(Math.random()<.5) splash(b.pos.x+rs()*10,SEA+.9,b.pos.z+rs()*10,2); place(); layTentacles(dt); };
  b.onDeath=function(){ later(4.6,function(){ const x0=Math.floor(home.x), z0=Math.floor(home.z), e=[];
    for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++) e.push([x0+x,SEA+1,z0+z,B.PLANK]);
    e.push([x0,SEA+2,z0,B.CHEST],[x0+1,SEA+2,z0,B.GOLD],[x0-1,SEA+2,z0,B.GOLD],[x0,SEA+2,z0+1,B.DIAMOND],[x0,SEA+2,z0-1,B.GOLD],[x0+2,SEA+2,z0+2,B.CHEST]);
    setBlocksBatch(e); toast('A raft of sunken treasure floats up where the Kraken fell'); }); };
  b.cineSpots=function(){
    const hd=new THREE.Vector3(), a=Math.atan2(P.pos.z-home.z,P.pos.x-home.x);
    const at=function(r,y,da){ return new THREE.Vector3(home.x+Math.cos(a+(da||0))*r,y,home.z+Math.sin(a+(da||0))*r); };
    return { wideA:at(70,SEA+16,.2), wideB:at(55,SEA+9,.1), wideLook:new THREE.Vector3(home.x,SEA+2,home.z), wideFov:50,
      eyeA:at(16,SEA+1.6,.05), eyeB:at(13,SEA+1.4,0), eyeLook:function(){ return ew1.clone().lerp(ew2,.5); }, eyeFov:40,
      riseCam:function(k){ return at(30,SEA+2,-.5+k*.2); }, riseLook:function(){ hd.set(0,10,0).applyMatrix4(root.matrixWorld); return hd; }, riseFov:66,
      orbit:function(k){ return at(40,SEA+12,.9-k*1.2); }, orbitLook:function(){ hd.set(0,8,0).applyMatrix4(root.matrixWorld); return hd; }, orbitFov:55 };
  };
  b.cine=function(){ return bossShots4(b); };
  b.reset();
  return b;
}
