'use strict';
// ---------- hands and people ----------
function fistParts(r,skin){                                 // a right hand closed round an upright grip of radius r
  const o=[], q=r+.024;
  for(let i=0;i<4;i++){ const y=-.062+i*.041, a=[]; for(let k=0;k<=6;k++){ const t=-.5+k*.72; a.push([Math.cos(t)*q*(k>4?.9:1),y+(k*.002),-Math.sin(t)*q]); } o.push(tubeP(a,[.022,.0235,.022,.019,.013],skin,8,14)); }
  o.push(ball(q+.012,-.005,.028,.034,.082,.052,skin,14));                                   // back of the hand
  o.push(tubeP([[q+.01,.03,.05],[q*.5,.075,.055],[-q*.35,.082,.02],[-q*.8,.07,-.03]],[.026,.026,.021,.014],skin,8,10)); // thumb
  return o;
}
function armGroup(r,skin,sleeve,dir){                       // that hand, its wrist and a sleeved forearm running off towards dir
  const g=new THREE.Group(), q=r+.05, a=[q,-.02,.06], d=dir;
  g.add(sculpt(fistParts(r,skin).concat([tubeP([a,[a[0]+d[0]*.22,a[1]+d[1]*.22,a[2]+d[2]*.22]],[.043,.04],skin,12,3)]),SM.skin));
  const c=[a[0]+d[0]*.18,a[1]+d[1]*.18,a[2]+d[2]*.18], e=[a[0]+d[0]*1.5,a[1]+d[1]*1.5,a[2]+d[2]*1.5];
  g.add(sculpt([tubeP([c,e],[.056,.062,.075,.092,.1],sleeve,16,8),tubeP([c,[c[0]+d[0]*.06,c[1]+d[1]*.06,c[2]+d[2]*.06]],[.066,.066],sleeve,16,2)],SM.cloth));
  return g;
}
const SKIN=0xc98f68, SLEEVE=0x3b4a35;
function makeAvatar(col){
  const g=new THREE.Group(), in_=new THREE.Group(); in_.rotation.y=Math.PI; g.add(in_);
  const PT=0x2f3440, BT=0x2a1d14, HR=0x2b1a10;
  in_.add(sculpt([loft('y',[[.88,.165,.11,.115,0,col],[.98,.155,.1,.11,0,col],[1.1,.15,.1,.1,0,col],[1.25,.185,.125,.11,0,col],[1.38,.2,.125,.12,0,col],[1.46,.17,.09,.1,.01,col],[1.51,.075,.06,.07,.01,col]],22),
    loft('y',[[.8,.16,.11,.12,0,PT],[.92,.168,.115,.12,0,PT]],20)],SM.cloth));
  in_.add(sculpt([loft('y',[[.9,.172,.12,.125,0,BT],[.945,.172,.12,.125,0,BT]],22),ball(0,.922,-.122,.025,.02,.008,0xb8963c,8)],SM.leather));
  in_.add(sculpt([loft('y',[[1.45,.056,.052,.055,.01,SKIN],[1.55,.052,.05,.052,.005,SKIN],[1.575,.05,.075,.05,.012,SKIN],[1.6,.062,.094,.07,.005,SKIN],[1.64,.072,.1,.085,0,SKIN],[1.7,.077,.098,.095,0,SKIN],[1.76,.076,.094,.095,0,SKIN],[1.81,.064,.078,.08,0,SKIN],[1.84,.03,.04,.04,0,SKIN]],20),
    loft('y',[[1.655,.018,.024,.01,.095,SKIN],[1.675,.014,.022,.01,.095,SKIN],[1.715,.009,.01,.01,.092,SKIN]],8)].concat(both([ball(.079,1.69,.005,.012,.028,.018,SKIN,8)])),SM.skin));
  in_.add(sculpt([loft('y',[[1.66,.072,-.03,.1,0,HR],[1.72,.083,-.01,.106,0,HR],[1.765,.085,.075,.107,0,HR],[1.8,.08,.1,.1,0,HR],[1.84,.055,.066,.07,0,HR],[1.858,.02,.02,.02,0,HR]],20)].concat(both([tubeP([[.016,1.728,-.098],[.034,1.734,-.096],[.052,1.728,-.084]],[.003,.005,.002],HR,6,6)])),SM.cloth));
  in_.add(sculpt(both([ball(.031,1.705,-.087,.0125,.009,.009,0xf2efe8,10)]).concat(both([ball(.031,1.705,-.0935,.0055,.0055,.004,0x1b2b3a,8)])),SM.glass));
  const legs=[], arms=[];
  for(const s of [-1,1]){
    const l=new THREE.Group(); l.position.set(s*.088,.88,0);
    l.add(sculpt([loft('y',[[.02,.082,.1,.1,0,PT],[-.15,.08,.092,.09,0,PT],[-.4,.056,.065,.058,0,PT],[-.52,.056,.055,.068,-.005,PT],[-.74,.05,.05,.052,0,PT]],16)],SM.cloth));
    l.add(sculpt([loft('y',[[-.66,.055,.054,.058,0,BT],[-.78,.047,.05,.056,0,BT],[-.82,.048,.1,.062,.02,BT],[-.86,.052,.155,.066,.03,BT],[-.88,.052,.158,.066,.03,BT]],16)],SM.leather)); in_.add(l); legs.push(l);
    const a=new THREE.Group(); a.position.set(s*.225,1.42,0); a.rotation.z=s*.09;
    a.add(sculpt([loft('y',[[.045,.03,.04,.04,0,col],[.02,.06,.066,.066,0,col],[-.1,.056,.06,.058,0,col],[-.28,.046,.05,.048,0,col],[-.36,.047,.048,.046,.005,col],[-.5,.036,.038,.036,.012,col]],14)],SM.cloth));
    a.add(sculpt([loft('y',[[-.48,.026,.028,.026,.014,SKIN],[-.55,.028,.036,.026,.016,SKIN],[-.6,.02,.042,.03,.018,SKIN],[-.67,.013,.032,.026,.022,SKIN],[-.7,.007,.02,.014,.022,SKIN]],12)],SM.skin)); in_.add(a); arms.push(a);
  }
  return {g:g, legs:legs, arms:arms};
}
// ---------- what you carry ----------
function makeItemMesh(it){
  const g=new THREE.Group(), ST=0xc9d1d8, BR=0xa07a34, LE=0x3a2415, GM=0x2b2f34, WD=0x5b3518;
  if(it===IT.SWORD){                                        // an arming sword: fullered blade, brass furniture, wrapped grip
    const R=[], C=[]; for(let k=0;k<=16;k++){ const u=k/16, w=k===16?.001:.05*(1-.28*u)*(u>.9?Math.sqrt(Math.max(0,1-(u-.9)/.1)):1), t=.0105*(1-.4*u), f=u<.68?.0045:.0105*(1-.4*u), y=.03+u*.98;
      R.push([[0,y,-w],[t*.9,y,-w*.38],[Math.min(t,f),y,0],[t*.9,y,w*.38],[0,y,w],[-t*.9,y,w*.38],[-Math.min(t,f),y,0],[-t*.9,y,-w*.38]]); C.push(lin3(ST)); }
    g.add(sculpt([skinRings(R,C)],SM.chrome));
    g.add(sculpt([tubeP([[0,.035,-.17],[0,.012,-.09],[0,.008,0],[0,.012,.09],[0,.035,.17]],[.013,.018,.024,.018,.013],BR,12,16),ball(0,.036,-.175,.02,.02,.02,BR,10),ball(0,.036,.175,.02,.02,.02,BR,10),ball(0,-.255,0,.036,.036,.036,BR,14)],SM.steel));
    const wr=[]; for(let k=0;k<=60;k++){ const t=k/60; wr.push([Math.cos(t*62)*.021,-.225+t*.215,Math.sin(t*62)*.021]); }
    g.add(sculpt([rod([0,-.235,0],[0,.005,0],.02,LE,12),tubeP(wr,.0042,LE,5,180)],SM.leather));
    const a=armGroup(.022,SKIN,SLEEVE,[.30,-.42,.86]); a.position.y=-.12; g.add(a);
    g.rotation.set(.12,0,-.5);
  }else if(it===IT.BOW){                                    // a recurve bow with an arrow on the string
    g.add(sculpt([tubeP([[0,.62,-.02],[0,.56,-.1],[0,.42,-.09],[0,.2,-.03],[0,0,0],[0,-.2,-.03],[0,-.42,-.09],[0,-.56,-.1],[0,-.62,-.02]],[.009,.013,.018,.022,.026,.022,.018,.013,.009],WD,12,40)],SM.wood));
    g.add(sculpt([tubeP([[0,.09,-.006],[0,-.09,-.006]],[.031,.031],LE,12,4)],SM.leather));
    g.add(sculpt([rod([0,.61,-.02],[0,.02,.2],.0035,0xe8e0cc,6),rod([0,.02,.2],[0,-.61,-.02],.0035,0xe8e0cc,6)],SM.cloth));
    g.add(arrowModel(),armGroup(.028,SKIN,SLEEVE,[.30,-.45,.84])); g.children[g.children.length-2].position.set(0,.02,-.16); g.rotation.z=-.25;
  }else if(it===IT.RIFLE){
    g.add(sculpt([loft('z',[[-.36,.03,.045,.04,.01,GM,4],[-.33,.033,.052,.045,.01,GM,4],[.2,.034,.055,.05,.01,GM,4],[.32,.03,.05,.04,.01,GM,4]],20),loft('z',[[-.72,.026,.03,.03,.015,GM,3],[-.7,.03,.036,.036,.015,GM,3],[-.36,.032,.04,.038,.015,GM,3]],18),
      rod([0,.02,-.72],[0,.02,-1.02],.0115,GM,12),rod([0,.02,-1.0],[0,.02,-1.12],.018,GM,12),loft('y',[[.0,.022,.035,.045,.0,GM,4],[-.1,.021,.034,.045,.012,GM,4],[-.22,.021,.034,.044,.045,GM,4]],14)].map(function(q,i){ return i===4?xf(q,[0,-.02,-.08]):q; }),SM.paint));
    g.add(sculpt([loft('y',[[.0,.02,.028,.034,0,LE,3],[-.12,.021,.028,.034,-.03,LE,3],[-.17,.022,.03,.036,-.045,LE,3]],14)].map(function(q){ return xf(q,[0,-.03,.2]); }).concat([loft('z',[[.3,.018,.028,.028,.0,LE,3],[.42,.022,.034,.06,-.005,LE,3],[.62,.024,.036,.1,-.008,LE,3],[.66,.024,.036,.105,-.008,LE,3]],16)]),SM.leather));
    g.add(sculpt([rod([0,.115,-.2],[0,.115,.12],.021,GM,14),rod([0,.115,-.27],[0,.115,-.19],.031,GM,16,.021),rod([0,.115,.11],[0,.115,.18],.021,GM,16,.026),rod([0,.06,-.12],[0,.1,-.12],.012,GM,8),rod([0,.06,.05],[0,.1,.05],.012,GM,8),rod([.02,.115,-.03],[.045,.115,-.03],.012,GM,10)],SM.dark));
    g.add(sculpt([ball(0,.115,-.268,.026,.026,.008,0x35507a,12),ball(0,.115,.178,.021,.021,.006,0x35507a,12)],SM.glass));
    const a=armGroup(.03,SKIN,SLEEVE,[.34,-.42,.84]); a.position.set(0,-.12,.235); g.add(a);
    const b=new THREE.Group(), bi=armGroup(.036,SKIN,SLEEVE,[.18,-.74,.65]); bi.rotation.set(1.45,0,0); bi.scale.x=-1; b.add(bi); b.position.set(0,-.005,-.5); g.add(b);
  }else{                                                    // a shoulder launcher
    const OD=0x47523a; g.add(sculpt([rod([0,0,-.62],[0,0,.62],.085,OD,24),loft('z',[[.6,.085,.085,.085,0,OD],[.68,.1,.1,.1,0,OD],[.8,.14,.14,.14,0,OD],[.84,.145,.145,.145,0,OD]],24),rod([0,0,-.66],[0,0,-.58],.097,OD,24),rod([0,0,-.12],[0,0,-.06],.094,OD,24),rod([0,0,.22],[0,0,.28],.094,OD,24)],SM.paint));
    g.add(sculpt([loft('y',[[-.07,.02,.03,.03,0,GM,3],[-.24,.02,.028,.032,-.03,GM,3]],12)].map(function(q){ return xf(q,[0,0,.12]); }).concat([rod([.0,-.08,-.2],[0,-.22,-.22],.02,GM,10),loft('z',[[-.18,.03,.03,.03,.14,GM,4,-.05],[.02,.03,.03,.03,.14,GM,4,-.05]],12)]),SM.dark));
    g.add(sculpt([ball(-.05,.14,-.18,.02,.02,.008,0x35507a,10)],SM.glass));
    const rk=rocketModel(); rk.position.z=-.62; g.add(rk);
    const a=armGroup(.03,SKIN,SLEEVE,[.34,-.42,.84]); a.position.set(0,-.15,.14); g.add(a);
  }
  return g;
}
function arrowModel(){ const g=new THREE.Group(), F=0xe9e4d6; g.add(sculpt([rod([0,0,-.36],[0,0,.36],.006,0x9a7444,8)],SM.wood)); g.add(sculpt([rod([0,0,-.44],[0,0,-.35],.0005,0xb9c2c9,6,.014)],SM.chrome));
  g.add(sculpt([0,2.094,4.189].map(function(a){ return xf(foil([[.004,0,.18,.16,.002],[.03,0,.24,.1,.001]],F),[0,0,0],[0,0,a]); }),SM.cloth)); return g; }
function rocketModel(){ const g=new THREE.Group(), OD=0x4c5a3c; g.add(sculpt([loft('z',[[-.34,.004,.004,.004,0,OD],[-.28,.03,.03,.03,0,OD],[-.16,.055,.055,.055,0,OD],[-.02,.06,.06,.06,0,OD],[.06,.03,.03,.03,0,OD],[.34,.028,.028,.028,0,0x2b2f34]],16)].concat([0,1.571,3.142,4.712].map(function(a){ return xf(foil([[.02,0,.18,.15,.006],[.1,0,.26,.08,.003]],0x2b2f34),[0,0,0],[0,0,a]); })),SM.paint)); return g; }
function missileModel(L,r,c){ const h=L/2; return [loft('z',[[-h,.002,.002,.002,0,c],[-h+r*1.2,r*.62,r*.62,r*.62,0,c],[-h+r*3,r,r,r,0,c],[h,r,r,r,0,c]],14)].concat([.785,2.356,3.927,5.498].map(function(a){ return xf(foil([[r*.8,0,h-L*.17,L*.16,r*.16],[r*3.1,0,h-L*.07,L*.07,r*.08]],0x8d959c),[0,0,0],[0,0,a]); }),[.785,2.356,3.927,5.498].map(function(a){ return xf(foil([[r*.8,0,-h+L*.24,L*.1,r*.14],[r*2.5,0,-h+L*.3,L*.04,r*.07]],0x8d959c),[0,0,0],[0,0,a]); })); }
