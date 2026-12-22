'use strict';
// ---------- posable figures: joints as nested groups, poses as sets of angles blended over time ----------
function blendPose(out,a,b,k){ for(const key in b){ const va=a[key]===undefined?b[key]:a[key], vb=b[key];
  if(Array.isArray(vb)){ out[key]=out[key]||[0,0,0]; for(let i=0;i<3;i++) out[key][i]=va[i]+(vb[i]-va[i])*k; } else out[key]=va+(vb-va)*k; } return out; }
// a ribbon of light that follows a blade through a cut
function SlashTrail(n,col){
  this.n=n; this.pts=[]; this.age=9;
  const g=new THREE.BufferGeometry(), pos=new Float32Array(n*2*3), cl=new Float32Array(n*2*3), ix=[];
  for(let i=0;i<n-1;i++){ const a=i*2; ix.push(a,a+1,a+2, a+1,a+3,a+2); }
  g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('color',new THREE.BufferAttribute(cl,3)); g.setIndex(ix);
  this.geo=g; this.col=col;
  this.mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  this.mesh.frustumCulled=false; this.mesh.layers.set(4); this.mesh.visible=false; scene.add(this.mesh);
}
SlashTrail.prototype.push=function(a,b){ this.pts.unshift([a.clone(),b.clone()]); if(this.pts.length>this.n) this.pts.pop(); this.age=0; };
SlashTrail.prototype.update=function(dt){
  this.age+=dt; const live=this.age<.18&&this.pts.length>1; this.mesh.visible=live; if(!live){ if(this.age>.18) this.pts.length=0; return; }
  const P3=this.geo.attributes.position.array, C3=this.geo.attributes.color.array, f=Math.max(0,1-this.age/.18);
  for(let i=0;i<this.n;i++){ const p=this.pts[Math.min(i,this.pts.length-1)], k=(1-i/(this.n-1))*f;
    P3.set([p[0].x,p[0].y,p[0].z],i*6); P3.set([p[1].x,p[1].y,p[1].z],i*6+3);
    C3.set([this.col[0]*k*.3,this.col[1]*k*.3,this.col[2]*k*.3],i*6); C3.set([this.col[0]*k,this.col[1]*k,this.col[2]*k],i*6+3); }
  this.geo.attributes.position.needsUpdate=true; this.geo.attributes.color.needsUpdate=true;
};
// ---------- the Oni Shogun ----------
function makeShogun(){
  if(!KUROGANE) return null;
  const S=3.1, BL=0x18181d, LC=0x8e1b1b, RD=0xa3201c, GD=0xc9a227, SV=0xdfe3e8, SK=0x2b2b30, WH=0xf0ece4;
  const root=new THREE.Group(), J={};
  function jt(name,parent,x,y,z){ const g=new THREE.Group(); g.position.set(x,y,z); (parent?J[parent]:root).add(g); J[name]=g; return g; }
  jt('hips',null,0,1,0);
  const mL=surfMat('lacquer',{rough:.24,metal:.15,det:3}), mG=surfMat('lacquer',{rough:.26,metal:.95,det:3}), mC=surfMat('cloth',{rough:.88,det:3}), mM=surfMat('lacquer',{rough:.2,metal:.1,det:4}), CL=0x1a1c2b;
  // lamellar armour: overlapping lacquered rows with a line of silk lacing along the lower edge of each
  const lam=function(y0,y1,n,w0,w1,d0,d1,sq,out){ const o=[], h=(y1-y0)/n; for(let i=0;i<n;i++){ const k=i/n,k2=(i+1)/n,wa=w0+(w1-w0)*k,wb=w0+(w1-w0)*k2,da=d0+(d1-d0)*k,db=d0+(d1-d0)*k2,f=1+(out||.05);
      o.push(loft('y',[[y0+h*i,wa,da,da,0,BL,sq],[y0+h*i+h*.12,wa*f,da*f,da*f,0,BL,sq],[y0+h*(i+.72),wb*f*.985,db*f*.985,db*f*.985,0,BL,sq],[y0+h*(i+1.04),wb*.97,db*.97,db*.97,0,BL,sq]],30));
      o.push(loft('y',[[y0+h*(i+.70),wb*f*.99,db*f*.99,db*f*.99,0,LC,sq],[y0+h*(i+.78),wb*f*1.012,db*f*1.012,db*f*1.012,0,LC,sq],[y0+h*(i+.93),wb*f*1.004,db*f*1.004,db*f*1.004,0,LC,sq],[y0+h*(i+.99),wb*f*.96,db*f*.96,db*f*.96,0,LC,sq]],30)); } return o; };
  J.hips.add(sculpt([loft('y',[[-.16,.19,.13,.14,0,CL],[.0,.2,.14,.145,0,CL],[.12,.195,.135,.14,0,CL]],22)],mC));
  J.hips.add(sculpt([loft('y',[[.045,.212,.15,.155,0,LC,2.4],[.095,.214,.152,.157,0,LC,2.4]],26),tubeP([[-.03,.07,-.158],[-.1,.12,-.18],[-.14,.06,-.175],[-.03,.065,-.165]],.012,LC,8,16),tubeP([[.03,.07,-.158],[.1,.12,-.18],[.14,.06,-.175],[.03,.065,-.165]],.012,LC,8,16),tubeP([[-.02,.06,-.165],[-.05,-.06,-.21],[-.06,-.14,-.215]],.011,LC,8,10)],mC));
  for(let q=0;q<8;q++){ const a=(q+.5)/8*6.2832; J.hips.add(sculpt(lam(-.34,.03,4,.086,.066,.013,.013,5,.04).map(function(g){ return xf(xf(g,[0,0,0],[.26,0,0]),[Math.sin(a)*.215,.0,-Math.cos(a)*.158],[0,-a,0]); }),mL)); }
  jt('torso','hips',0,.1,0);
  J.torso.add(sculpt(lam(-.02,.42,5,.198,.232,.142,.158,2.6,.03).concat([loft('y',[[.41,.23,.155,.16,0,BL,2.4],[.47,.21,.135,.15,0,BL,2.3],[.53,.13,.09,.11,0,BL]],28)]),mL));
  J.torso.add(sculpt([loft('y',[[.405,.236,.162,.166,0,GD,2.5],[.425,.236,.162,.166,0,GD,2.5]],30),ball(0,.33,-.172,.034,.034,.012,GD,16)].concat(both([tubeP([[.12,.42,-.15],[.13,.52,-.08],[.12,.55,.02],[.12,.48,.13]],.02,GD,8,14)])),mG));
  J.torso.add(sculpt([loft('y',[[.5,.075,.075,.085,-.01,CL],[.62,.06,.058,.062,-.01,CL]],18)],mC));
  J.torso.add(sculpt([rod([0,.3,.19],[0,1.62,.23],.011,SK,8),rod([0,1.6,.22],[0,1.6,.66],.009,SK,8)],SM.dark));
  (function(){ const g=newPart(), c=lin3(RD), d=lin3(GD); for(let i=0;i<=14;i++)for(let k=0;k<=8;k++){ const y=1.59-i/14*.78, z=.235+k/8*.41, x=Math.sin(k*.9+i*.35)*.018*(k/8+.2), r=Math.hypot((y-1.2),(z-.44)); pv(g,x,y,z,(r<.115&&r>.08)||r<.045?d:c); } for(let i=0;i<14;i++)for(let k=0;k<8;k++){ const q=i*9+k; g.i.push(q,q+9,q+1,q+1,q+9,q+10); } J.torso.add(sculpt([g],surfMat('cloth',{rough:.9,two:true,det:3}))); })();
  jt('head','torso',0,.6,0);
  const hm=[loft('y',[[.13,.128,.142,.15,0,BL],[.17,.132,.146,.154,0,BL],[.215,.124,.138,.146,0,BL],[.255,.1,.112,.12,0,BL],[.283,.06,.068,.074,0,BL],[.292,.02,.02,.02,0,BL]],30),xf(loft('z',[[-.085,.115,.012,.012,0,BL],[-.02,.13,.014,.014,.01,BL],[.04,.12,.012,.012,.02,BL]],16),[0,.148,-.12],[.32,0,0])];
  for(let i=0;i<4;i++){ const w=.145+i*.03, y=.135-i*.042; const g=loft('y',[[y-.045,w+.026,.02,w+.03,0,BL,2.2],[y-.03,w+.024,.02,w+.028,0,BL,2.2],[y,w,.02,w,0,BL,2.2]],30); hm.push(g); hm.push(loft('y',[[y-.05,w+.029,.022,w+.033,0,LC,2.2],[y-.038,w+.03,.022,w+.034,0,LC,2.2]],30)); }
  J.head.add(sculpt(hm,mL));
  const rib=[]; for(let q=0;q<12;q++){ const a=q/12*6.2832, x=Math.sin(a), z=-Math.cos(a), dz=z<0?.146:.154; rib.push(tubeP([[x*.134,.16,z*(dz+.002)],[x*.126,.215,z*(dz-.006)],[x*.101,.257,z*(dz-.03)],[x*.03,.293,z*.035]],.0045,GD,6,12)); }
  rib.push(loft('y',[[.288,.026,.026,.026,0,GD],[.302,.018,.018,.018,0,GD],[.306,.006,.006,.006,0,GD]],14),loft('y',[[.128,.134,.149,.157,0,GD],[.142,.136,.151,.159,0,GD]],30));
  for(const g of both([tubeP([[.012,.2,-.158],[.075,.24,-.172],[.13,.34,-.17],[.14,.46,-.15],[.115,.56,-.13]],[.02,.026,.022,.014,.002],GD,10,26),tubeP([[.14,.13,-.1],[.185,.17,-.09],[.19,.22,-.06]],[.022,.02,.006],GD,8,10)])) rib.push(g);
  rib.push(ball(0,.205,-.165,.026,.03,.014,GD,14)); J.head.add(sculpt(rib,mG));
  // the oni mask: brow, cheeks, flaring nose, snarling mouth
  J.head.add(sculpt([loft('y',[[-.052,.035,.08,.02,.03,RD],[-.03,.062,.115,.03,.02,RD],[.0,.082,.128,.03,.01,RD],[.05,.092,.134,.03,.0,RD],[.1,.094,.136,.03,0,RD],[.14,.092,.13,.03,0,RD]],26),loft('y',[[.035,.03,.032,.01,.126,RD],[.055,.026,.03,.01,.126,RD],[.09,.013,.018,.01,.126,RD],[.115,.008,.01,.01,.126,RD]],14)].concat(both([ball(.048,.045,-.115,.028,.02,.024,RD,14),tubeP([[.012,.118,-.142],[.045,.128,-.142],[.085,.15,-.12]],[.012,.017,.006],RD,8,12),tubeP([[.01,.03,-.142],[.035,.012,-.138],[.05,-.018,-.122],[.03,-.034,-.118]],[.008,.009,.008,.006],RD,8,14),ball(.02,.047,-.15,.014,.012,.014,RD,10)])),mM));
  J.head.add(sculpt([xf(ball(0,0,0,.034,.017,.012,0x120405,14),[0,-.005,-.128]),].concat(both([ball(.043,.093,-.131,.024,.014,.008,0x080203,12)])),SM.rubber));
  J.head.add(sculpt(both([tubeP([[.026,-.012,-.138],[.029,.012,-.15],[.026,.03,-.152]],[.0075,.006,.0008],WH,8,8),tubeP([[.014,.008,-.14],[.014,-.008,-.143]],[.005,.001],WH,6,3),tubeP([[.034,.006,-.137],[.035,-.016,-.14]],[.0065,.001],WH,6,3)]).concat([tubeP([[-.011,.008,-.141],[.011,.008,-.141]],[.006,.006],WH,6,3)]),SM.chrome===0?mM:surfMat('horn',{rough:.35,det:.3})));
  J.head.add(sculpt(both([tubeP([[.012,.03,-.15],[.05,.022,-.15],[.085,-.01,-.13],[.1,-.05,-.12]],[.008,.009,.006,.001],0xd8d2c4,7,14),tubeP([[.012,.026,-.152],[.045,.012,-.15],[.07,-.03,-.135],[.075,-.07,-.13]],[.007,.008,.005,.001],0xd8d2c4,7,14)]).concat([-.02,-.007,.007,.02].map(function(x){ return tubeP([[x*.7,-.04,-.11],[x,-.09,-.118],[x*.8,-.15,-.1]],[.009,.008,.001],0xd8d2c4,7,8); })),mC));
  const eyes=new THREE.Group(); eyes.add(sculpt(both([ball(.043,0,-.138,.016,.0095,.006,0xff3a14,12)]),SM.glow)); eyes.position.y=.093; J.head.add(eyes);
  for(const sd of [1,-1]){
    const a=jt('arm'+sd,'torso',sd*.29,.5,0);
    a.add(sculpt([loft('y',[[.05,.03,.04,.04,0,CL],[.02,.068,.075,.075,0,CL],[-.12,.066,.07,.07,0,CL],[-.32,.05,.054,.054,0,CL]],18)],mC));
    a.add(sculpt(lam(-.23,.05,6,.13,.115,.016,.016,5,.035).map(function(g){ return xf(xf(g,[0,0,0],[0,1.5708,0]),[sd*.088,-.02,0],[0,0,sd*.14]); }),mL)); a.add(sculpt([xf(prism(cham(.03,.25,.01),cham(.03,.24,.01),0,.02,GD),[sd*.082,.035,0],[0,0,sd*.14])],mG));
    const fa=jt('fore'+sd,'arm'+sd,0,-.32,0);
    fa.add(sculpt([loft('y',[[.02,.052,.056,.056,0,CL],[-.1,.056,.06,.06,0,CL],[-.26,.04,.043,.043,0,CL]],16)],mC));
    fa.add(sculpt([loft('y',[[-.05,.058,.063,.063,0,BL],[-.08,.062,.066,.066,0,BL],[-.2,.052,.055,.055,0,BL],[-.29,.045,.05,.048,0,BL]],18)].concat([0,1,2,3,4].map(function(q){ const t=-1+q*.5; return tubeP([[Math.sin(t)*.064,-.07,-Math.cos(t)*.068],[Math.sin(t)*.052,-.28,-Math.cos(t)*.054]],.006,BL,6,3); })),mL)); fa.add(sculpt([loft('y',[[-.055,.064,.069,.069,0,GD],[-.068,.065,.07,.07,0,GD]],18),loft('y',[[-.275,.05,.055,.053,0,GD],[-.292,.05,.055,.053,0,GD]],18)],mG));
    fa.add(sculpt(fistParts(.017,SK).map(function(g){ return xf(sd>0?g:mir(g),[0,-.345,0],[1.5708,0,0],.92); }),SM.leather));
    jt('hand'+sd,'fore'+sd,0,-.34,0);
    const lg=jt('leg'+sd,'hips',sd*.11,-.08,0);
    lg.add(sculpt([loft('y',[[.06,.09,.1,.1,0,CL],[-.08,.105,.115,.115,0,CL],[-.3,.095,.1,.105,0,CL],[-.44,.07,.075,.075,0,CL]],20)],mC));
    lg.add(sculpt(lam(-.36,-.08,4,.095,.1,.018,.02,4,.04).map(function(g){ return xf(g,[0,0,-.1],[-.08,0,0]); }),mL)); lg.add(sculpt([ball(0,-.45,-.04,.062,.06,.05,GD,16)],mG));
    const sn=jt('shin'+sd,'leg'+sd,0,-.45,0);
    sn.add(sculpt([loft('y',[[.02,.066,.07,.075,0,CL],[-.1,.066,.064,.09,0,CL],[-.32,.045,.045,.055,0,CL],[-.44,.043,.045,.045,0,CL]],18)],mC));
    sn.add(sculpt([loft('y',[[-.03,.07,.082,.02,0,BL],[-.12,.071,.08,.02,0,BL],[-.38,.05,.06,.02,0,BL]],18)].concat([-.9,-.45,0,.45,.9].map(function(t){ return tubeP([[Math.sin(t)*.073,-.05,-Math.cos(t)*.084],[Math.sin(t)*.052,-.37,-Math.cos(t)*.062]],.006,BL,6,3); })),mL)); sn.add(sculpt([loft('y',[[-.035,.074,.086,.02,0,GD],[-.05,.074,.086,.02,0,GD]],18)],mG));
    sn.add(sculpt([loft('z',[[-.17,.03,.012,.016,-.485,SK],[-.13,.052,.026,.016,-.485,SK],[-.04,.055,.05,.016,-.485,SK],[.04,.046,.07,.016,-.485,SK],[.075,.03,.04,.016,-.485,SK]],16)],SM.leather));
  }
  const kat=new THREE.Group();                              // a curved katana with a temper line, wrapped hilt and pierced guard
  (function(){ const R=[],C=[],E=[]; for(let k=0;k<=24;k++){ const u=k/24, z=-.09-u*1.05, y=.05*u*u, w=(.0165-.004*u)*(u>.93?Math.max(.05,(1-u)/.07):1), t=.0036; R.push([[0,y+w*.85,z],[t,y+w*.35,z],[t*.8,y-w*.3,z],[0,y-w,z],[-t*.8,y-w*.3,z],[-t,y+w*.35,z]]); C.push(lin3(SV)); E.push([0,y-w*.96,z]); }
    kat.add(sculpt([skinRings(R,C)],SM.chrome)); kat.add(sculpt([tubeP(E,.0016,0x9fb4e8,4,0)],SM.glow)); })();
  const kw=[[],[]]; for(let k=0;k<=70;k++){ const t=k/70; for(const d of [0,1]) kw[d].push([Math.cos(t*44*(d?-1:1))*.0135,Math.sin(t*44*(d?-1:1))*.0185,-.065+t*.25]); }
  kat.add(sculpt([loft('z',[[-.07,.012,.017,.017,0,0xe6dfcc],[.19,.0125,.018,.018,0,0xe6dfcc]],12)].concat(kw.map(function(q){ return tubeP(q,.0034,SK,5,160); })),SM.leather)); kat.add(sculpt([loft('z',[[-.084,.046,.05,.05,0,GD],[-.076,.046,.05,.05,0,GD]],24),loft('z',[[.185,.016,.021,.021,0,GD],[.205,.014,.019,.019,0,GD]],14),loft('z',[[-.1,.006,.017,.017,0,GD],[-.084,.0065,.018,.018,0,GD]],10)],mG)); J.hand1.add(kat);
  const scab=new THREE.Group(); { const q=[]; for(let k=0;k<=10;k++){ const u=k/10; q.push([0,.05*u*u,-.52+u*1.08]); } scab.add(sculpt([xf(tubeP(q,[.024,.0235,.022,.021],BL,14,0),[0,0,0],null,[.75,1.1,1])],mL)); scab.add(sculpt([rod([0,0,-.535],[0,0,-.5],.027,GD,16),rod([0,.05,.55],[0,.051,.575],.022,GD,14)],mG)); }
  scab.position.set(-.27,-.02,.05); scab.rotation.set(1.05,0,.22); J.hips.add(scab);
  root.scale.setScalar(S); root.traverse(function(q){ if(q.isMesh) q.castShadow=true; }); scene.add(root);
  const POSE={
    seiza:{hipsY:.3,torsoX:.12,torsoY:0,headX:.4,arm1:[.45,0,-.08],fore1:1,arm_1:[.45,0,.08],fore_1:1,leg1:1.5,shin1:-2.8,leg_1:1.5,shin_1:-2.8,kat:-.9},
    stand:{hipsY:.98,torsoX:0,torsoY:0,headX:0,arm1:[.1,0,-.1],fore1:.2,arm_1:[.1,0,.1],fore_1:.2,leg1:0,shin1:0,leg_1:0,shin_1:0,kat:-.9},
    draw:{hipsY:.95,torsoX:.05,torsoY:-.5,headX:0,arm1:[.9,-.9,.2],fore1:1.2,arm_1:[.4,0,.2],fore_1:.6,leg1:.2,shin1:-.2,leg_1:-.2,shin_1:-.1,kat:-2.6},
    guard:{hipsY:.92,torsoX:.1,torsoY:.2,headX:-.05,arm1:[.95,0,-.18],fore1:.55,arm_1:[1.05,0,.38],fore_1:.6,leg1:.35,shin1:-.45,leg_1:-.4,shin_1:-.15,kat:-.75},
    jodan:{hipsY:.9,torsoX:-.12,torsoY:.1,headX:-.1,arm1:[2.85,0,-.12],fore1:.25,arm_1:[2.75,0,.32],fore_1:.35,leg1:.4,shin1:-.5,leg_1:-.45,shin_1:-.2,kat:-.2},
    cut:{hipsY:.78,torsoX:.42,torsoY:-.15,headX:.1,arm1:[.35,0,-.15],fore1:.1,arm_1:[.5,0,.4],fore_1:.2,leg1:.85,shin1:-1,leg_1:-.6,shin_1:-.1,kat:-1.25},
    thrust:{hipsY:.8,torsoX:.3,torsoY:-.1,headX:-.2,arm1:[1.55,0,-.12],fore1:0,arm_1:[1.5,0,.3],fore_1:.08,leg1:1,shin1:-1.1,leg_1:-.7,shin_1:-.1,kat:-1.55},
    crouch:{hipsY:.62,torsoX:.35,torsoY:0,headX:-.2,arm1:[2.4,0,-.1],fore1:.6,arm_1:[2.3,0,.3],fore_1:.6,leg1:1.1,shin1:-1.9,leg_1:1.1,shin_1:-1.9,kat:-.3},
    kneel:{hipsY:.5,torsoX:.6,torsoY:0,headX:.6,arm1:[.2,0,-.2],fore1:.2,arm_1:[.2,0,.2],fore_1:.2,leg1:1.4,shin1:-1.5,leg_1:-.2,shin_1:-1.3,kat:-1.8}
  };
  const cur=blendPose({},POSE.seiza,POSE.seiza,1);
  function apply(){
    J.hips.position.y=cur.hipsY; J.torso.rotation.set(cur.torsoX,cur.torsoY,0); J.head.rotation.set(cur.headX,0,0);
    J.arm1.rotation.set(cur.arm1[0],cur.arm1[1],cur.arm1[2]); J.fore1.rotation.x=cur.fore1; J['arm-1'].rotation.set(cur.arm_1[0],cur.arm_1[1],cur.arm_1[2]); J['fore-1'].rotation.x=cur.fore_1;
    J.leg1.rotation.x=cur.leg1; J.shin1.rotation.x=cur.shin1; J['leg-1'].rotation.x=cur.leg_1; J['shin-1'].rotation.x=cur.shin_1; kat.rotation.x=cur.kat;
  }
  const f=KG.floor, kx=KG.x+.5, kz=KG.z+.5, home=new THREE.Vector3(kx,f,kz-13.2);
  const trail=new SlashTrail(10,[2.2,1.5,1.4]);
  const b=makeBoss({id:'shogun', name:'The Oni Shogun', title:'Lord of Kurogane Castle', kanji:'鬼将軍', color:'#c1121f', music:'shogun', maxhp:2200,
    hitCol:[1,.25,.15], home:home.clone(), vis:260, dieDur:4.2});
  Object.assign(b,{root:root, J:J, kat:kat, eyes:eyes, pos:home.clone(), yaw:0, act:'guard', actT:0, from:{}, to:POSE.guard, k:1, hitDone:false, vel:new THREE.Vector3(), walkT:0, lunge:null});
  function setPose(name,dur){ blendPose(b.from,cur,cur,1); b.to=POSE[name]; b.k=0; b.pdur=dur||.3; }
  function tickPose(dt){ if(b.k<1){ b.k=Math.min(1,b.k+dt/b.pdur); blendPose(cur,b.from,b.to,ease(b.k)); } apply(); }
  function place(){ root.position.copy(b.pos); root.rotation.set(0,b.yaw,0); }
  const tipW=new THREE.Vector3(), baseW=new THREE.Vector3();
  function bladeWorld(){ root.updateMatrixWorld(true); tipW.set(0,0,-1.13).applyMatrix4(kat.matrixWorld); baseW.set(0,0,-.62).applyMatrix4(kat.matrixWorld); }
  function parts(){
    b.parts.length=0; root.updateMatrixWorld(true);
    const hw=new THREE.Vector3(), tw=new THREE.Vector3(), pw=new THREE.Vector3();
    J.head.getWorldPosition(hw); hw.y+=.15*S; J.torso.getWorldPosition(tw); tw.y+=.28*S; J.hips.getWorldPosition(pw);
    b.parts.push({p:hw,r:.32*S,mul:2,aim:1},{p:tw,r:.42*S,mul:1,aim:1},{p:pw,r:.36*S,mul:1});
    for(const sd of ['1','-1']){ const lw=new THREE.Vector3(); J['shin'+sd].getWorldPosition(lw); b.parts.push({p:lw,r:.25*S,mul:.8}); }
  }
  function inHall(p,m){ return Math.abs(p.x-kx)<17+(m||0)&&Math.abs(p.z-kz)<17+(m||0)&&p.y>f-2-(m||0)&&p.y<f+11+(m||0); }
  b.trigger=function(pl){ return inHall(pl.pos,0); };
  b.leash=function(pl){ return inHall(pl.pos,6); };
  b.reset=function(){ b.pos.copy(home); b.yaw=Math.PI; blendPose(cur,POSE.seiza,POSE.seiza,1); b.to=POSE.seiza; b.k=1; b.eyesOpen=0; kat.visible=false; b.act='guard'; place(); apply(); parts(); };
  b.show=function(on){ root.visible=on; };
  b.sleep=function(dt){ eyes.scale.y=.05; cur.torsoX=.12+Math.sin(b.t*1.2)*.015; apply(); place(); parts(); };
  const key=function(){ requestLight(b.pos.x-Math.sin(b.yaw)*4+2,f+6.5,b.pos.z-Math.cos(b.yaw)*4,1,.72,.42,3.2,24); };
  b.intro=function(dt,t){ key();
    eyes.scale.y+=((b.eyesOpen?1:.05)-eyes.scale.y)*Math.min(1,dt*5);
    if(t>5.6&&b.to===POSE.seiza) setPose('stand',1.4);
    if(t>7.05&&b.to===POSE.stand){ kat.visible=true; setPose('draw',.12); sfx('shing'); }
    if(t>7.25&&b.to===POSE.draw) setPose('jodan',.35);
    if(t>8.1&&b.to===POSE.jodan){ setPose('guard',.6); sfx('kiai'); }
    if(t>7.05&&t<7.6){ bladeWorld(); trail.push(baseW,tipW); }
    if(t>8.8&&Math.random()<.5){ const p=b.pos; fx(PT.DUST,p.x+rs()*16,f+6+Math.random()*4,p.z+rs()*16,rs()*2,-.6,rs()*2,4,.12,.12,1,.62,.75,.9,.3,-.3,0); }
    trail.update(dt); tickPose(dt); place(); parts();
  };
  b.onFight=function(){ kat.visible=true; b.eyesOpen=1; eyes.scale.y=1; if(b.to===POSE.seiza||b.to===POSE.stand) setPose('guard',.4); b.act='guard'; b.actT=1.2; };
  b.fight=function(dt){
    const pl=bossTarget(b); if(!pl) return;
    const T=tgtPos(pl,_bv2), dx=T.x-b.pos.x, dz=T.z-b.pos.z, dist=Math.hypot(dx,dz);
    const want=Math.atan2(-dx,-dz); let dy=want-b.yaw; dy=Math.atan2(Math.sin(dy),Math.cos(dy));
    key(); const turn=(b.act==='cut'||b.act==='dash')?0:(b.phase===2?4:2.6);
    b.yaw+=Math.max(-turn*dt,Math.min(turn*dt,dy));
    const fwx=-Math.sin(b.yaw), fwz=-Math.cos(b.yaw);
    b.actT-=dt;
    if(b.act==='guard'){
      const step=dist>7?(b.phase===2?6.5:4.5):(dist<4.5?-2:0);
      b.pos.x+=fwx*step*dt; b.pos.z+=fwz*step*dt; b.walkT+=dt*Math.abs(step)*1.4;
      cur.leg1=b.to.leg1+Math.sin(b.walkT)*.45*Math.min(1,Math.abs(step)); cur['leg_1']=b.to.leg_1-Math.sin(b.walkT)*.45*Math.min(1,Math.abs(step));
      if(b.actT<=0){
        const r=Math.random();
        if(dist<8.5&&r<.6){ b.act='windup'; b.actT=b.phase===2?.38:.55; setPose('jodan',b.actT); }
        else if(dist>9&&r<.55){ b.act='crouch'; b.actT=.45; setPose('crouch',.4); }
        else if(dist<16){ b.act='dashprep'; b.actT=.4; setPose('guard',.3); sfx('kiai'); }
        else b.actT=.5;
      }
    }else if(b.act==='windup'){ if(b.actT<=0){ b.act='cut'; b.actT=.22; setPose('cut',.2); b.hitDone=false; sfx('swing'); sfx('shing'); } }
    else if(b.act==='cut'){
      bladeWorld(); trail.push(baseW,tipW);
      if(!b.hitDone) for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3), ax=qp.x-b.pos.x, az=qp.z-b.pos.z, d=Math.hypot(ax,az);
        if(d<7.2&&(ax*fwx+az*fwz)/(d||1)>.2&&qp.y<b.pos.y+8){ bossHitPlayer(q,7,b.pos,8); b.hitDone=true; } }
      if(b.actT<=0){ b.act='recover'; b.actT=b.phase===2?.35:.6; shake=Math.max(shake,.3);
        if(b.phase===2){ const p=new THREE.Vector3(b.pos.x+fwx*3,f+1.2,b.pos.z+fwz*3); bossShot({p:p,v:new THREE.Vector3(fwx*20,0,fwz*20),life:1.4,dmg:5,r:2.4,trail:'fire',col:[1,.3,.1]}); sfx('ignite'); } }
    }
    else if(b.act==='recover'){ if(b.actT<=0){ b.act='guard'; b.actT=.4+Math.random()*.8; setPose('guard',.35); } }
    else if(b.act==='dashprep'){ if(b.actT<=0){ b.act='dash'; b.actT=.55; setPose('thrust',.15); b.hitDone=false; b.lunge=new THREE.Vector3(fwx,0,fwz); sfx('swing'); } }
    else if(b.act==='dash'){
      b.pos.addScaledVector(b.lunge,30*dt); bladeWorld(); trail.push(baseW,tipW);
      if(!b.hitDone) for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3); if(Math.hypot(qp.x-tipW.x,qp.z-tipW.z)<3.2&&Math.abs(qp.y-tipW.y)<4){ bossHitPlayer(q,8,b.pos,9); b.hitDone=true; } }
      if(b.actT<=0){ b.act='recover'; b.actT=.5; }
    }
    else if(b.act==='crouch'){ if(b.actT<=0){ b.act='leap'; b.actT=.75; b.leapFrom=b.pos.clone(); b.leapTo=new THREE.Vector3(T.x-fwx*2.5,f,T.z-fwz*2.5); setPose('jodan',.3); sfx('kiai'); } }
    else if(b.act==='leap'){
      const k=1-b.actT/.75; b.pos.lerpVectors(b.leapFrom,b.leapTo,k); b.pos.y=f+Math.sin(k*Math.PI)*7;
      if(k>.6&&b.to!==POSE.cut) setPose('cut',.2);
      if(b.actT<=0){ b.pos.y=f; b.act='recover'; b.actT=.7; shake=Math.max(shake,1.1); sfx('boom'); sfx('quake');
        for(let i=0;i<36;i++){ const a=i/36*6.283; fx(PT.DUST,b.pos.x+Math.cos(a)*2,f+.4,b.pos.z+Math.sin(a)*2,Math.cos(a)*14,1.5,Math.sin(a)*14,1.1,.8,2.6,.62,.55,.48,.7,2.2,.2,0);
          fx(PT.SPARK,b.pos.x,f+.5,b.pos.z,Math.cos(a)*16,3,Math.sin(a)*16,.5,.15,.05,3,.8,.4,1,.8,-8,0); }
        for(const q of players){ if(q.dead) continue; const qp=tgtPos(q,_bv3); if(Math.hypot(qp.x-b.pos.x,qp.z-b.pos.z)<9.5&&qp.y<f+4) bossHitPlayer(q,7,b.pos,10); } }
    }
    // stay inside the hall
    b.pos.x=Math.max(kx-14.5,Math.min(kx+14.5,b.pos.x)); b.pos.z=Math.max(kz-14.5,Math.min(kz+14.5,b.pos.z));
    for(let i=0;i<4;i++){ const a=[[9,9],[-9,9],[9,-9],[-9,-9]][i], px2=kx+a[0]+.5, pz=kz+a[1]+.5, ddx=b.pos.x-px2, ddz=b.pos.z-pz, d=Math.hypot(ddx,ddz);
      if(d<2.4&&d>.01){ b.pos.x=px2+ddx/d*2.4; b.pos.z=pz+ddz/d*2.4; } }
    trail.update(dt); tickPose(dt); place(); parts();
    eyes.scale.y=b.hurtT>0?.6:1;
  };
  b.onPhase2=function(){ toast('The Shogun\'s blade bursts into flame!'); sfx('kiai'); sfx('ignite'); };
  b.onHurt=function(){ if(Math.random()<.15) sfx('kiai'); };
  b.dying=function(dt){
    if(b.to!==POSE.kneel){ setPose('kneel',.8); kat.visible=false; }
    if(b.dieT<2.6){ root.rotation.x=Math.min(1.35,root.rotation.x+dt*1.2); }
    if(Math.random()<.8){ const p=b.pos; fx(PT.DUST,p.x+rs()*6,p.y+2+Math.random()*6,p.z+rs()*6,rs()*3,1+Math.random(),rs()*3,3,.14,.14,1,.6,.75,.95,.3,-.4,0); }
    tickPose(dt); root.position.copy(b.pos); root.rotation.y=b.yaw;
  };
  b.onDeath=function(){ later(4.3,function(){ const e=[]; for(let x=-2;x<=2;x++) e.push([Math.floor(kx)+x,f,Math.floor(kz)-15,x===0?B.CHEST:B.GOLD]);
    e.push([Math.floor(kx),f+1,Math.floor(kz)-15,B.DIAMOND]); setBlocksBatch(e); toast('The Shogun\'s treasure lies on his dais'); root.rotation.x=0; }); };
  b.cineSpots=function(){
    const hd=new THREE.Vector3(); return {
      wideA:new THREE.Vector3(kx,f+4.5,kz+15), wideB:new THREE.Vector3(kx,f+3.6,kz+7.5), wideLook:new THREE.Vector3(kx,f+2.5,kz-13), wideFov:52,
      eyeA:new THREE.Vector3(kx+.6,f+2.1,kz-9.6), eyeB:new THREE.Vector3(kx+.3,f+2.2,kz-10.2), eyeLook:function(){ J.head.getWorldPosition(hd); hd.y+=.1*S; return hd; }, eyeFov:30,
      riseCam:function(k){ return new THREE.Vector3(kx+6.5-k,f+1.1,kz-6.5); }, riseLook:function(){ J.torso.getWorldPosition(hd); hd.y+=.5*S; return hd; }, riseFov:62,
      orbit:function(k){ const a=1.2+k*1.1; return new THREE.Vector3(b.pos.x+Math.sin(a)*11.5,f+4.2,b.pos.z+Math.cos(a)*11.5); },
      orbitLook:function(){ J.torso.getWorldPosition(hd); hd.y+=.35*S; return hd; }, orbitFov:50 };
  };
  b.cine=function(){ return bossShots4(b); };
  b.reset();
  return b;
}
