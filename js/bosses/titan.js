'use strict';
// ---------- Ignis, the Magma Titan: a giant of basalt with a molten heart, asleep under the lava ----------
function makeTitan(){
  const H=MAGMA_HALL, V=VOLC, RK=0x2c2724, RK2=0x3a3330, OB=0x1a1226, LV=0xff6a14, CO=0xffd060;
  const root=new THREE.Group(), J={};
  function jt(name,parent,x,y,z){ const g=new THREE.Group(); g.position.set(x,y,z); (parent?J[parent]:root).add(g); J[name]=g; return g; }
  jt('hips',null,0,6,0);
  const mR=surfMat('rock',{rough:.92}), mO=surfMat('lacquer',{rough:.12,metal:.3,det:.25}); let bs=3; const bo=function(x,y,z,a,b2,c,k,am){ return ball(x,y,z,a,b2,c,k?RK2:RK,22,[am||.42,bs+=1.73]); };
  J.hips.add(sculpt([bo(0,0,0,2.7,1.9,2,0),bo(1.3,-.6,-.6,1.4,1.3,1.4,1),bo(-1.3,-.6,-.5,1.4,1.3,1.4,1),bo(0,-.9,.8,1.6,1.2,1.2,1)],mR));
  jt('torso','hips',0,1.5,0);
  J.torso.add(sculpt([bo(0,3.6,.3,3.9,3.2,2.5,0,.35),bo(2.1,4.6,-1,2.1,1.9,1.7,1),bo(-2.1,4.7,-1,2.1,1.9,1.7,1),bo(0,1,0,2.9,1.8,2.1,1),bo(1.3,1.9,-1.3,1.3,1.1,1.1,0),bo(-1.4,1.7,-1.2,1.3,1.1,1.1,0),bo(4,6,0,2.2,1.9,2.2,0,.5),bo(-4,6,0,2.2,1.9,2.2,0,.5),bo(0,6.5,.6,3,1.5,2.2,1),bo(2,6.2,1.8,1.9,1.6,1.4,0),bo(-2.2,5,2.1,1.9,2,1.3,1),bo(.4,3.4,2.5,2,1.8,1.2,0)],mR));
  const spk=[]; for(const q of [[4.2,7.3,.4,.5,2.4,.3],[4.9,6.9,-.6,.4,1.7,.6],[-4.2,7.3,.4,.5,2.4,-.3],[-4.9,6.9,-.6,.4,1.7,-.6],[1.4,6.6,2.4,.5,2.6,.2],[-1.3,6.4,2.6,.5,2.9,-.2],[0,4.4,3.3,.4,2,0]]) spk.push(tubeP([[q[0],q[1]-.6,q[2]],[q[0]+q[5]*q[4]*.5,q[1]+q[4]*.5,q[2]+.3],[q[0]+q[5]*q[4],q[1]+q[4],q[2]+.7]],[q[3],q[3]*.72,.01],OB,5,3));
  J.torso.add(sculpt(spk,mO));
  const core=sculpt([ball(0,0,0,1.05,1.15,.7,CO,20,[.3,5]),ball(0,0,-.25,.62,.68,.6,0xffffff,16,[.3,9])],SM.glow); core.position.set(0,3.7,-2.35); J.torso.add(core);
  jt('head','torso',0,7.6,0);
  J.head.add(sculpt([bo(0,1.1,.1,1.55,1.5,1.55,0,.25),bo(.75,1.72,-1.05,.95,.42,.6,1,.35),bo(-.75,1.72,-1.05,.95,.42,.6,1,.35),bo(0,-.15,-.75,1.15,.6,1,1,.3),bo(1.1,.5,-.8,.55,.6,.6,0),bo(-1.1,.5,-.8,.55,.6,.6,0),bo(0,.85,-1.35,.36,.5,.4,1)],mR));
  const cr=[]; for(let q=-3;q<=3;q++){ const l=2.7-Math.abs(q)*.42; cr.push(tubeP([[q*.42,1.9-Math.abs(q)*.12,.1],[q*.55,2.2+l*.5,.25],[q*.72,2.1+l,.55]],[.34,.25,.01],OB,5,3)); } J.head.add(sculpt(cr,mO));
  const eyes=sculpt(both([xf(ball(0,0,0,.36,.17,.16,0xffa020,14),[.66,1.2,-1.42],[0,0,.22])]).concat([ball(0,.26,-1.42,.7,.1,.2,LV,12,[.3,3])]),SM.glow); J.head.add(eyes);
  for(const sd of [1,-1]){
    jt('arm'+sd,'torso',sd*5.2,5.5,0).add(sculpt([bo(sd*.3,-.3,0,1.9,1.6,1.9,0),bo(0,-2.2,0,1.4,2.2,1.5,1),bo(sd*.5,-3.2,.2,1,1.2,1.1,0)],mR));
    const fo=jt('fore'+sd,'arm'+sd,0,-4.5,0), fp=[bo(0,.1,0,1.3,1.1,1.3,1),bo(0,-2.4,0,1.45,2.3,1.6,0),bo(sd*.7,-3.2,-.3,1,1.5,1.2,1),bo(0,-5.4,0,1.75,1.5,1.7,1)];
    for(let q=0;q<4;q++){ fp.push(bo(-1.2+q*.8,-6.5,-.9,.5,.75,.6,0,.3),bo(-1.2+q*.8,-6.9,-.1,.45,.5,.7,1,.3)); } fp.push(bo(-sd*1.7,-5.7,-.8,.55,.9,.6,0,.3)); fo.add(sculpt(fp,mR));
    fo.add(sculpt([0,1,2].map(function(q){ return tubeP([[sd*1.1,-1.2-q*1.1,.5],[sd*(2+.2*q),-1-q*1.1,.8],[sd*(2.9+.1*q),-.4-q*1.1,1.2]],[.35,.24,.01],OB,5,3); }),mO));
    jt('leg'+sd,'hips',sd*1.8,-1,0).add(sculpt([bo(0,-1.8,0,1.5,2.4,1.6,1),bo(sd*.4,-3.2,-.4,1.1,1.1,1.2,0)],mR));
    jt('shin'+sd,'leg'+sd,0,-4,0).add(sculpt([bo(0,-1.2,0,1.4,1.9,1.5,0),bo(0,-2.7,-.5,1.7,.8,2,1),bo(.7,-2.9,-1.9,.6,.5,.8,0),bo(-.7,-2.9,-1.9,.6,.5,.8,0)],mR));
  }
  root.traverse(function(q){ if(q.isMesh) q.castShadow=true; }); scene.add(root);
  const POSE={
    idle:{torsoX:.08,torsoY:0,headX:0,arm1:[.15,0,-.12],fore1:.25,arm_1:[.15,0,.12],fore_1:.25},
    roar:{torsoX:-.25,torsoY:0,headX:-.45,arm1:[.3,0,-1.25],fore1:.6,arm_1:[.3,0,1.25],fore_1:.6},
    raise:{torsoX:-.2,torsoY:0,headX:-.1,arm1:[2.7,0,-.25],fore1:.35,arm_1:[2.7,0,.25],fore_1:.35},
    pound:{torsoX:.55,torsoY:0,headX:.25,arm1:[.85,0,-.1],fore1:.05,arm_1:[.85,0,.1],fore_1:.05},
    throwA:{torsoX:-.05,torsoY:.6,headX:0,arm1:[-1.3,0,-.3],fore1:.8,arm_1:[.6,0,.3],fore_1:.4},
    throwB:{torsoX:.25,torsoY:-.45,headX:.1,arm1:[1.7,0,-.1],fore1:.1,arm_1:[.2,0,.3],fore_1:.3},
    sweepA:{torsoX:.15,torsoY:1,headX:0,arm1:[1.35,0,-.6],fore1:.15,arm_1:[.3,0,.4],fore_1:.4},
    sweepB:{torsoX:.15,torsoY:-1,headX:0,arm1:[1.35,0,.4],fore1:.15,arm_1:[.3,0,.4],fore_1:.4}
  };
  const cur=blendPose({},POSE.idle,POSE.idle,1);
  function apply(){ J.torso.rotation.set(cur.torsoX,cur.torsoY,0); J.head.rotation.set(cur.headX,0,0);
    J.arm1.rotation.set(cur.arm1[0],cur.arm1[1],cur.arm1[2]); J.fore1.rotation.x=cur.fore1; J['arm-1'].rotation.set(cur.arm_1[0],cur.arm_1[1],cur.arm_1[2]); J['fore-1'].rotation.x=cur.fore_1; }
  const bottom=H.lava-5, sunk=H.lava-15, ringR=25.5;
  const home=new THREE.Vector3(V.x+.5,bottom,V.z-ringR);
  const b=makeBoss({id:'titan', name:'Ignis the Magma Titan', card:'Ignis', title:'Heart of the Fire Mountain', kanji:'炎巨人', color:'#ff6a14', music:'titan', maxhp:3000,
    hitCol:[1,.55,.15], home:home.clone(), vis:200, dieDur:5});
  Object.assign(b,{root:root, J:J, core:core, eyes:eyes, pos:home.clone(), ang:-Math.PI/2, yaw:0, act:'idle', actT:2, from:{}, to:POSE.idle, k:1, hitDone:false, walkT:0});
  function setPose(name,dur){ blendPose(b.from,cur,cur,1); b.to=POSE[name]; b.k=0; b.pdur=dur||.4; }
  function tickPose(dt){ if(b.k<1){ b.k=Math.min(1,b.k+dt/b.pdur); blendPose(cur,b.from,b.to,ease(b.k)); } apply(); }
  function place(){ root.position.copy(b.pos); root.rotation.set(0,b.yaw,0); }
  const cw=new THREE.Vector3(), hw=new THREE.Vector3(), tw=new THREE.Vector3(), fw1=new THREE.Vector3(), fw2=new THREE.Vector3();
  function parts(){
    root.updateMatrixWorld(true); b.parts.length=0;
    core.getWorldPosition(cw); J.head.getWorldPosition(hw); hw.y+=1.2; J.torso.getWorldPosition(tw); tw.y+=3.5;
    fw1.set(0,-5.6,0).applyMatrix4(J.fore1.matrixWorld); fw2.set(0,-5.6,0).applyMatrix4(J['fore-1'].matrixWorld);
    b.parts.push({p:cw,r:1.8,mul:2.5,aim:1},{p:hw,r:2.2,mul:1.5,aim:1},{p:tw,r:4.2,mul:1},{p:fw1,r:2.2,mul:.7},{p:fw2,r:2.2,mul:.7});
  }
  const C=new THREE.Vector3(V.x+.5,H.plat+1,V.z+.5);
  b.trigger=function(pl){ return Math.hypot(pl.pos.x-C.x,pl.pos.z-C.z)<20&&pl.pos.y>H.plat-1&&pl.pos.y<H.plat+14; };
  b.leash=function(pl){ return Math.hypot(pl.pos.x-C.x,pl.pos.z-C.z)<44&&pl.pos.y>H.lava-8&&pl.pos.y<H.cy+22; };
  b.reset=function(){ b.pos.copy(home); b.pos.y=sunk; b.ang=-Math.PI/2; b.yaw=0; blendPose(cur,POSE.idle,POSE.idle,1); b.to=POSE.idle; b.k=1; b.eyesOpen=0; place(); apply(); parts(); };
  b.show=function(on){ root.visible=on; };
  function face(T,dt,rate){ const want=Math.atan2(-(T.x-b.pos.x),-(T.z-b.pos.z)); let d=want-b.yaw; d=Math.atan2(Math.sin(d),Math.cos(d)); b.yaw+=Math.max(-rate*dt,Math.min(rate*dt,d)); }
  b.sleep=function(dt){ b.pos.y=sunk+Math.sin(b.t*.6)*.3; core.scale.setScalar(.8+Math.sin(b.t*1.4)*.08); eyes.scale.y=.08; face(C,dt,.5); place(); parts();
    if(Math.random()<dt*3){ const p=b.pos; fx(PT.FIRE,p.x+rs()*4,H.lava+1,p.z+rs()*4,rs(),2,rs(),.8,.6,1.4,1,1,1,1,1,1,0); } };
  b.intro=function(dt,t){
    eyes.scale.y+=((b.eyesOpen?1:.08)-eyes.scale.y)*Math.min(1,dt*5);
    if(t<5.6){ b.sleep(dt); eyes.scale.y=b.eyesOpen?Math.min(1,eyes.scale.y+dt*3):.08; return; }
    const k=Math.min(1,(t-5.6)/2.6); b.pos.y=sunk+(bottom-sunk)*ease(k);
    if(t>7.0&&b.to===POSE.idle) setPose('roar',.5);
    if(t>8.9&&b.to===POSE.roar) setPose('idle',.8);
    if(k<1&&Math.random()<.9){ const p=b.pos; for(let i=0;i<2;i++){ fx(PT.FIRE,p.x+rs()*9,p.y+6+Math.random()*10,p.z+rs()*9,rs()*2,-4-Math.random()*4,rs()*2,1,.6,1.2,1,1,1,1,.4,-8,0); }
      fx(PT.SMOKE,p.x+rs()*8,H.lava+2,p.z+rs()*8,rs(),3,rs(),3,2,6,.25,.2,.2,.5,.5,.6,0); }
    core.scale.setScalar(1+Math.sin(b.t*4)*.12); face(C,dt,.6); tickPose(dt); place(); parts();
    requestLight(cw.x,cw.y,cw.z,1,.55,.2,4,30); requestLight(b.pos.x-Math.sin(b.yaw)*11+5,b.pos.y+17,b.pos.z-Math.cos(b.yaw)*11,1,.80,.58,7,40);
  };
  b.onFight=function(){ b.pos.y=bottom; b.eyesOpen=1; eyes.scale.y=1; setPose('idle',.4); b.act='idle'; b.actT=1.5; };
  b.fight=function(dt){
    const pl=bossTarget(b); if(!pl) return;
    const T=tgtPos(pl,_bv2);
    // wade round the ring of lava towards whoever it's after
    const pa=Math.atan2(T.z-C.z,T.x-C.x); let da=pa-b.ang; da=Math.atan2(Math.sin(da),Math.cos(da));
    const mv=(b.act==='idle')?Math.max(-1,Math.min(1,da*2))*(b.phase===2?.16:.11):0;
    b.ang+=mv*dt; b.walkT+=Math.abs(mv)*dt*14;
    b.pos.set(C.x+Math.cos(b.ang)*ringR,bottom+Math.abs(Math.sin(b.walkT))*.4,C.z+Math.sin(b.ang)*ringR);
    J.leg1.rotation.x=Math.sin(b.walkT)*.35*Math.min(1,Math.abs(mv)*10); J['leg-1'].rotation.x=-J.leg1.rotation.x;
    face(T,dt,b.act==='idle'?1.4:.4);
    const dist=Math.hypot(T.x-b.pos.x,T.z-b.pos.z);
    b.actT-=dt;
    if(b.act==='idle'&&b.actT<=0){
      const r=Math.random();
      if(b.phase===2&&r<.22){ b.act='erupt'; b.actT=2.2; setPose('roar',.5); sfx('roar'); b.spots=[]; for(let i=0;i<6;i++){ const a=Math.random()*6.283, rr=Math.random()*15; b.spots.push(new THREE.Vector3(C.x+Math.cos(a)*rr,H.plat+1,C.z+Math.sin(a)*rr)); } }
      else if(dist<17&&r<.55){ b.act='raise'; b.actT=1; setPose('raise',.9); sfx('quake'); }
      else if(dist<17){ b.act='sweepA'; b.actT=.8; setPose('sweepA',.7); }
      else{ b.act='throwA'; b.actT=.9; setPose('throwA',.8); }
    }
    else if(b.act==='raise'&&b.actT<=0){ b.act='pound'; b.actT=.25; setPose('pound',.22); }
    else if(b.act==='pound'&&b.actT<=0){
      b.act='rest'; b.actT=1.2; root.updateMatrixWorld(true); fw1.set(0,-6,0).applyMatrix4(J.fore1.matrixWorld);
      const ip=new THREE.Vector3(fw1.x,H.plat+1,fw1.z); shake=Math.max(shake,1.4); sfx('boom'); sfx('quake');
      for(let i=0;i<40;i++){ const a=i/40*6.283; fx(PT.FIRE,ip.x+Math.cos(a)*2,ip.y+.5,ip.z+Math.sin(a)*2,Math.cos(a)*16,2+Math.random()*3,Math.sin(a)*16,.9,.8,2,1,1,1,1,1.5,-4,0);
        fx(PT.DUST,ip.x,ip.y+.5,ip.z,Math.cos(a)*12,2,Math.sin(a)*12,1.6,1,3,.3,.26,.24,.7,1.5,.3,0); }
      for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3); if(Math.hypot(qp.x-ip.x,qp.z-ip.z)<12&&qp.y<ip.y+5) bossHitPlayer(q,8,ip,16); }
    }
    else if(b.act==='sweepA'&&b.actT<=0){ b.act='sweepB'; b.actT=.5; setPose('sweepB',.45); b.hitDone=false; sfx('swing'); }
    else if(b.act==='sweepB'){ if(!b.hitDone) for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3);
        if(Math.hypot(qp.x-b.pos.x,qp.z-b.pos.z)<18&&qp.y<H.plat+10){ bossHitPlayer(q,7,b.pos,18); b.hitDone=true; } }
      if(b.actT<=0){ b.act='rest'; b.actT=1; } }
    else if(b.act==='throwA'&&b.actT<=0){
      b.act='throwB'; b.actT=.35; setPose('throwB',.3); root.updateMatrixWorld(true); fw1.set(0,-5.6,0).applyMatrix4(J.fore1.matrixWorld);
      const tf=1.3, v=new THREE.Vector3((T.x-fw1.x)/tf,(T.y-fw1.y)/tf+.5*9.8*tf,(T.z-fw1.z)/tf);
      bossShot({p:fw1.clone(),v:v,life:3,dmg:6,r:1.8,grav:9.8,trail:'magma',boom:3,ignite:true,col:[1,.45,.12]}); sfx('launch');
    }
    else if(b.act==='throwB'&&b.actT<=0){ b.act='rest'; b.actT=.8; }
    else if(b.act==='erupt'){
      for(const sp of b.spots){ if(b.actT>.9){ if(Math.random()<.3) fx(PT.FIRE,sp.x+rs()*2,sp.y+.3,sp.z+rs()*2,0,1.5,0,.5,.4,.9,1,1,1,1,1,1,0); }
        else{ fx(PT.FIRE,sp.x+rs(),sp.y+Math.random()*2,sp.z+rs(),rs()*2,14+Math.random()*10,rs()*2,1,1,2.6,1,1,1,1,.3,-6,0); } }
      if(b.actT<=.9&&!b.hitDone){ b.hitDone=true; sfx('boom'); for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3); for(const sp of b.spots) if(Math.hypot(qp.x-sp.x,qp.z-sp.z)<3.2&&qp.y<sp.y+12){ bossHitPlayer(q,7,sp,10); break; } } }
      if(b.actT<=0){ b.act='rest'; b.actT=.6; b.hitDone=false; }
    }
    else if(b.act==='rest'&&b.actT<=0){ b.act='idle'; b.actT=(b.phase===2?1.2:2)+Math.random()*1.5; setPose('idle',.6); }
    core.scale.setScalar(1+Math.sin(b.t*(b.phase===2?7:4))*.12+(b.hurtT>0?.25:0));
    if(Math.random()<dt*4){ const p=b.pos; fx(PT.FIRE,p.x+rs()*5,H.lava+1,p.z+rs()*5,rs(),3,rs(),.8,.6,1.6,1,1,1,1,1,1,0); }
    tickPose(dt); place(); parts();
    requestLight(cw.x,cw.y,cw.z,1,.55,.2,4,30); requestLight(b.pos.x-Math.sin(b.yaw)*11+5,b.pos.y+17,b.pos.z-Math.cos(b.yaw)*11,1,.80,.58,7,40);
  };
  b.onPhase2=function(){ toast('The Titan\'s heart blazes — the floor is erupting!'); sfx('roar'); };
  b.dying=function(dt){
    b.pos.y-=dt*2.2; root.rotation.z=Math.min(.5,root.rotation.z+dt*.15); root.position.copy(b.pos);
    if(Math.random()<.7){ const p=b.pos; fx(PT.FIRE,p.x+rs()*8,p.y+4+Math.random()*12,p.z+rs()*8,rs()*6,4+Math.random()*6,rs()*6,1,1,2.5,1,1,1,1,.5,-6,0); }
    if(Math.random()<.2){ sfx('boom'); shake=Math.max(shake,.6); }
    core.scale.setScalar(1.3+Math.random()*.6);
  };
  b.onDeath=function(){ later(4,function(){
    const d=H.vault, e=[]; for(let x=d.x0;x<=d.x1;x++)for(let y=d.y0;y<=d.y1;y++)for(let z=d.z0;z<=d.z1;z++) e.push([x,y,z,B.AIR]);
    MAGMA_HALL.open=true; setBlocksBatch(e); sfx('found'); toast('The way to the Heart of the Mountain is open! (north bridge)');
    explosionFX(V.x,H.plat+3,V.z-44,4,[B.OBSIDIAN,B.OBSIDIAN]); root.rotation.z=0; }); };
  b.cineSpots=function(){
    const he=new THREE.Vector3(), gz=new THREE.Vector3(V.x+.5,H.lava+3,V.z-ringR);
    return { wideA:new THREE.Vector3(V.x-28,H.plat+7,V.z+6), wideB:new THREE.Vector3(V.x-19,H.plat+5,V.z+3), wideLook:gz, wideFov:58,
      eyeA:new THREE.Vector3(V.x+.5,H.lava+3,V.z-ringR+9), eyeB:new THREE.Vector3(V.x+.5,H.lava+2.6,V.z-ringR+7.5),
      eyeLook:function(){ J.head.getWorldPosition(he); he.y+=1.1; return he; }, eyeFov:40,
      riseCam:function(k){ return new THREE.Vector3(V.x+6-k*2,H.plat+2,V.z-14); }, riseLook:function(){ J.head.getWorldPosition(he); he.y-=3; return he; }, riseFov:68,
      orbit:function(k){ const a=-Math.PI/2+1.1-k*1.4; return new THREE.Vector3(C.x+Math.cos(a)*15,H.plat+4,C.z+Math.sin(a)*15); },
      orbitLook:function(){ J.torso.getWorldPosition(he); he.y+=3; return he; }, orbitFov:74 };
  };
  b.cine=function(){ return bossShots4(b); };
  b.reset();
  return b;
}
