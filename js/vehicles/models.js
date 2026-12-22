'use strict';
// ---------- models (forward is -Z) ----------
function buildJet(c1,c2){                                   // a twin-engined fighter: blended body, swept wings, canted fins
  const D=0x343a41, W=0xd9dee2, root=new THREE.Group(), RD=0x5d666f;
  const B=[loft('z',[[-10,.02,.02,.02,-.22,RD],[-9.7,.13,.12,.11,-.21,RD],[-9.2,.26,.24,.21,-.19,RD],[-8.4,.42,.38,.33,-.16,RD],[-8.38,.42,.38,.33,-.16,c1],[-7.4,.58,.52,.45,-.12,c1],[-6.2,.72,.64,.55,-.08,c1],[-5,.84,.7,.62,-.05,c1,2.2],[-3.6,.98,.74,.66,-.02,c1,2.4],[-1.5,1.12,.8,.7,0,c1,2.6],[1,1.18,.84,.7,0,c1,2.7],[3.5,1.15,.8,.66,0,c1,2.7],[6,1.05,.68,.6,-.02,c1,2.8],[7.8,.92,.52,.5,-.05,c1,3],[8.5,.8,.4,.42,-.05,c1,3]],32),
    loft('z',[[-3.4,.1,.1,.2,.78,c2],[-2.6,.42,.42,.4,.62,c2],[-1,.48,.42,.5,.6,c2],[2,.44,.36,.5,.56,c2],[5,.3,.22,.4,.5,c2],[7.6,.1,.08,.2,.42,c2]],18),
    loft('z',[[7.6,.16,.14,.14,.05,c2],[8.8,.12,.1,.1,.02,c2],[9.4,.02,.02,.02,0,c2]],10)];
  for(const g of both([loft('z',[[-4.6,.42,.48,.5,-.2,c2,6,1.36],[-4.2,.43,.52,.54,-.2,c2,6,1.36],[-2.5,.46,.56,.55,-.18,c2,5,1.3],[0,.5,.54,.52,-.14,c1,4,1.12],[3,.5,.44,.46,-.08,c1,3,.9],[6,.4,.3,.34,-.05,c1,3,.7]],22),
    foil([[.9,-.1,-3.6,8.6,.17],[1.5,-.1,-1.6,6.5,.15],[2.2,-.11,-.5,5.1,.13],[4.2,-.13,1.05,3.2,.09],[6.05,-.15,2.45,1.55,.05]],c1),
    foil([[.85,-.05,5.5,3.3,.1],[2.4,-.07,6.5,2.3,.07],[4,-.1,7.7,1.15,.035]],c1),
    foil([[.78,.35,4.3,3.5,.1],[1.15,1.5,5.3,2.55,.075],[1.62,2.95,6.7,1.35,.035],[1.66,3.05,6.95,1,.02]],c2,D),
    rod([3,-.2,1.6],[3,-.48,1.6],.05,D,8),rod([4.4,-.2,2.4],[4.4,-.48,2.4],.05,D,8)])) B.push(g);
  root.add(sculpt(B,SM.paint));
  root.add(sculpt(both([loft('z',[[-4.66,.37,.43,.45,-.2,0x0a0b0d,6,1.36],[-4.5,.36,.42,.44,-.2,0x0a0b0d,6,1.36]],20)]).concat([tubeP([[0,.62,-7.2],[0,.7,-7.35],[0,.7,-7.7]],[.02,.012,.006],D,6,6)]),SM.rubber));
  root.add(sculpt([loft('z',[[-6.9,.03,.03,.1,.46,0x8a6a2c],[-6.5,.27,.22,.1,.5,0x8a6a2c],[-5.8,.42,.45,.1,.52,0x8a6a2c],[-5,.47,.62,.1,.54,0x8a6a2c],[-4.2,.45,.64,.1,.56,0x8a6a2c],[-3.4,.36,.5,.1,.6,0x8a6a2c],[-2.7,.16,.3,.1,.62,0x8a6a2c]],22)],SM.glass));
  root.add(sculpt([tubeP([[.475,.5,-4.9],[.43,.85,-4.9],[.27,1.08,-4.9],[0,1.175,-4.9],[-.27,1.08,-4.9],[-.43,.85,-4.9],[-.475,.5,-4.9]],.022,D,6,18)],SM.dark));
  root.add(sculpt(both(missileModel(2.9,.115,W).map(function(g){ return xf(g,[3,-.6,1.5]); }).concat(missileModel(2.7,.105,W).map(function(g){ return xf(g,[4.4,-.6,2.3]); }),missileModel(2.6,.085,W).map(function(g){ return xf(g,[6.14,-.15,3]); }))),SM.paint));
  const noz=[]; for(const s of [-.45,.45]){ noz.push(loft('z',[[7.9,.47,.47,.47,-.05,0x4a4642,2,s],[8.5,.46,.46,.46,-.05,0x6b6058,2,s],[9.15,.35,.35,.35,-.05,0x57504a,2,s],[9.1,.32,.32,.32,-.05,0x1c1816,2,s],[8.3,.36,.36,.36,-.05,0x0c0a09,2,s]],24,true)); for(let k=0;k<14;k++){ const a=k/14*6.283; noz.push(rod([s+Math.cos(a)*.455,-.05+Math.sin(a)*.455,8.45],[s+Math.cos(a)*.35,-.05+Math.sin(a)*.35,9.13],.014,0x3a3431,5)); } }
  root.add(sculpt(noz,SM.shell));
  root.add(sculpt([rod([-.45,-.05,8.32],[-.45,-.05,8.36],.33,0xb0481a,18),rod([.45,-.05,8.32],[.45,-.05,8.36],.33,0xb0481a,18),ball(6.1,-.13,2.5,.06,.05,.1,0x30ff40,8),ball(-6.1,-.13,2.5,.06,.05,.1,0xff3030,8)],SM.glow));
  const wh=function(x,y,z,r,w){ return [rod([x-w,y,z],[x+w,y,z],r,0x17181a,22),rod([x-w*1.08,y,z],[x+w*1.08,y,z],r*.55,0x8c9399,16)]; };
  const gear=sculpt([rod([0,-.5,-5.5],[0,-1.62,-5.62],.075,0xb8bfc5,10),rod([0,-.6,-4.8],[0,-1.25,-5.55],.04,0xb8bfc5,8)].concat(wh(0,-1.65,-5.62,.29,.1),both([rod([1.05,-.4,1.5],[1.4,-1.6,1.5],.09,0xb8bfc5,10),rod([.9,-.4,.7],[1.32,-1.25,1.45],.045,0xb8bfc5,8),prism(cham(.05,1.5,.01,1.62,1.5),cham(.05,1.7,.01,1.3,1.5),-1.25,-.5,c1)].concat(wh(1.42,-1.62,1.5,.33,.14)))),SM.dark);
  root.add(gear);
  const flames=[];
  for(const s of [-.45,.45]){ const f=new THREE.Mesh(flameGeo,flameMat), c=new THREE.Mesh(flameGeo,flameCoreMat);
    f.position.set(s,-.05,9); c.position.set(s,-.05,9); c.scale.set(.6,.6,1); f.layers.set(4); c.layers.set(4); f.frustumCulled=c.frustumCulled=false;
    root.add(f); root.add(c); flames.push(f,c); }
  return {root:root, gear:gear, flames:flames};
}
// a ship's hull from stations [z, half-beam at deck, half-beam at waterline, deck height, keel]
function hullParts(st,H,deckCol){
  const RD=0x6e221b, BK=0x17191c, side=newPart(), deck=newPart(), bul=[], bur=[];
  const lv=[[1,H],[.55,H],[.12,H],[.1199,BK],[-.12,BK],[-.1201,RD],[-.55,RD],[-1,RD]], wl=-.5;
  const n=lv.length*2, cH=lin3(deckCol), key=[];
  for(const s of st){ const row=[]; for(let q=0;q<n;q++){ const sd=q<lv.length?1:-1, e=lv[q<lv.length?q:n-1-q], u=e[0];
      const y=u>=0?wl+(s[3]-wl)*u:wl+(wl-s[4])*u, w=u>=0?s[2]+(s[1]-s[2])*Math.pow(u,1.5):s[2]*Math.sqrt(Math.max(0,1-Math.pow(-u,2.6)))+.02;
      row.push(pv(side,sd*w,y,s[0]+(u<0?-u*(s[5]||0):-(s[6]||0)*Math.max(0,u-.1)),lin3(e[1]))); } key.push(row);
    bul.push([-s[1],s[3],s[0]-(s[6]||0)*.9]); bur.push([s[1],s[3],s[0]-(s[6]||0)*.9]); }
  for(let r=0;r<st.length-1;r++) for(let q=0;q<n-1;q++){ const a=key[r][q],b=key[r][q+1],c=key[r+1][q],d=key[r+1][q+1]; side.i.push(a,b,c,b,d,c); }
  const L=key[st.length-1], cc=pv(side,0,0,st[st.length-1][0],lin3(H)), ed=L.map(function(i){ return pv(side,side.p[i*3],side.p[i*3+1],side.p[i*3+2],lin3(H)); }); for(let q=0;q<n-1;q++) side.i.push(ed[q],ed[q+1],cc);
  for(let r=0;r<st.length-1;r++){ const a=bul[r],b=bur[r],c=bul[r+1],d=bur[r+1], i0=pv(deck,a[0],a[1],a[2],cH), i1=pv(deck,b[0],b[1],b[2],cH), i2=pv(deck,c[0],c[1],c[2],cH), i3=pv(deck,d[0],d[1],d[2],cH); deck.i.push(i0,i2,i1,i1,i2,i3); }
  return {side:side, deck:deck, L:bul, R:bur};
}
function railing(edge,h,step,col){                          // stanchions and wires along a deck edge
  const o=[], P3=[]; let acc=0;
  for(let k=0;k<edge.length-1;k++){ const a=edge[k],b=edge[k+1],l=Math.hypot(b[0]-a[0],b[2]-a[2]); for(;acc<l;acc+=step){ const t=acc/l; P3.push([(a[0]+(b[0]-a[0])*t)*.97,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]); } acc-=l; }
  for(const p of P3) o.push(rod(p,[p[0],p[1]+h,p[2]],.022,col,4));
  for(const f of [.5,1]) o.push(tubeP(P3.map(function(p){ return [p[0],p[1]+h*f,p[2]]; }),.014,col,4,0)); return o;
}
function strip(w,d,y0,y1,x,z){ return prism(cham(w,d,Math.min(w,d)*.18,x,z),cham(w,d,Math.min(w,d)*.18,x,z),y0,y1,0x10151b); }   // a band of windows
function turretGroup(barrels,len,w){
  const S=0x8b959e, D=0x3c4248, g=new THREE.Group(), bar=new THREE.Group(), h=w*.5;
  const b=[[-h*.62,-w*.66],[h*.62,-w*.66],[h,-w*.2],[h,w*.36],[h*.7,w*.6],[-h*.7,w*.6],[-h,w*.36],[-h,-w*.2]], t=b.map(function(p){ return [p[0]*.9,p[1]<-w*.5?p[1]+w*.16:p[1]*.94]; });
  g.add(sculpt([loft('y',[[-.95,h*.86,h*.86,h*.86,0,S],[-.8,h*.86,h*.86,h*.86,0,S]],28),prism(b,t,-.8,.82,S)].concat(both([prism(cham(.5*h,.35*h,.05,h*1.02,w*.24),cham(.4*h,.3*h,.05,h*1.0,w*.24),.1,.55,S),rod([h*.45,.8,w*.2],[h*.45,1.0,w*.2],.12*w/4.4,S,10)])),SM.paint));
  const q=w/4.4, parts=[]; for(let i=0;i<barrels;i++){ const x=(i-(barrels-1)/2)*(w*.27); parts.push(loft('z',[[-len,.17*q,.17*q,.17*q,0,D,2,x],[-len+.02,.2*q,.2*q,.2*q,0,D,2,x],[-len*.55,.23*q,.23*q,.23*q,0,D,2,x],[-len*.3,.3*q,.3*q,.3*q,0,D,2,x],[0,.33*q,.33*q,.33*q,0,D,2,x]],14),ball(x,0,-.15,.46*q,.46*q,.55*q,0x4b4f48,12),rod([x,0,-len-.005],[x,0,-len+.1],.12*q,0x050505,12)); }
  bar.add(sculpt(parts,SM.dark)); bar.position.set(0,.15,-w*.5); g.add(bar);
  return {g:g, bar:bar, muzzles:barrels, len:len, w:w};
}
function mountAA(x,y,z,s,f){ return [loft('y',[[y,.5*s,.5*s,.5*s,-z,0x8b959e,2,x],[y+.5*s,.42*s,.42*s,.42*s,-z,0x8b959e,2,x],[y+.72*s,.2*s,.2*s,.2*s,-z,0x8b959e,2,x]],12),rod([x-.12*s,y+.55*s,z],[x-.12*s,y+.95*s,z+1.6*s*f],.05*s,0x33383d,6),rod([x+.12*s,y+.55*s,z],[x+.12*s,y+.95*s,z+1.6*s*f],.05*s,0x33383d,6)]; }
function buildBattleship(){
  const H=0x77828c, S=0x98a2aa, D=0x3a4046, root=new THREE.Group();
  const hl=hullParts([[-33.2,.12,.04,4.3,-2.4,3.4,1.6],[-31,1.35,.45,4.05,-3,2,1.2],[-28,2.6,1.15,3.75,-3.4,.6,.6],[-23,3.8,2.5,3.3,-3.4,0,0],[-17,4.45,3.8,2.85,-3.4,0,0],[-9,4.75,4.6,2.5,-3.4,0,0],[4,4.8,4.75,2.3,-3.4,0,0],[14,4.7,4.5,2.3,-3.3,0,0],[21,4.2,3.6,2.35,-2.8,0,0],[26,3.4,2.3,2.4,-1.8,0,0],[29.5,2.3,1.1,2.45,-1.1,0,0]],H,0x8c6b45);
  root.add(sculpt([hl.side],SM.hull)); root.add(sculpt([hl.deck],SM.deck));
  const P2=function(w,d,w2,d2,y0,y1,z,z2){ return prism(cham(w,d,w*.22,0,z),cham(w2,d2,w2*.22,0,z2===undefined?z:z2),y0,y1,S); };
  const sup=[P2(6.4,17,6,16.4,2.2,4.3,2),P2(5,8.6,4.7,8,4.3,6.2,-3.2,-3.1),P2(4.2,6,3.9,5.6,6.2,8.2,-3.9),P2(3.3,4.6,3.1,4.2,8.2,10,-4.2),P2(3.9,3.4,3.9,3.4,10,10.35,-4.2),P2(4.6,5.6,4.2,5.2,4.3,6.4,11.2),P2(2.6,3,2.3,2.6,6.4,8.2,11.2),
    loft('y',[[2.2,1.95,1.95,1.95,8,S],[3.65,1.95,1.95,1.95,8,S]],26),loft('y',[[10.35,1.05,1.05,1.05,4.2,S],[11.5,1,1,1,4.2,S],[11.7,.6,.6,.6,4.2,S]],20),rod([-1.75,11.2,-4.2],[1.75,11.2,-4.2],.2,S,10)];
  for(const z of [-1.5,2.6,6.6]) for(const g of both([loft('y',[[2.4,.95,1.1,.95,-z,S,3,3.5],[3.75,.9,1.05,.9,-z,S,3,3.5],[4,.6,.7,.6,-z,S,3,3.5]],16),rod([3.7,3.35,z-.8],[3.9,3.5,z-2.7],.09,D,8),rod([3.4,3.35,z-.8],[3.6,3.5,z-2.7],.09,D,8)])) sup.push(g);
  for(const q of [[2.4,6.2,-.4,.7,-1],[2,6.4,9.4,.7,1],[3.9,2.4,12.5,.7,1],[3.4,3.1,-21,.7,-1]]) for(const g of both(mountAA(q[0],q[1],q[2],q[3],q[4]))) sup.push(g);
  for(const z of [3,6]) for(const g of both([xf(loft('z',[[-1.5,.05,.05,.1,0,0xd6dadd],[-1,.36,.12,.32,0,0xd6dadd],[0,.46,.14,.38,0,0xd6dadd],[1,.38,.12,.32,0,0xd6dadd],[1.4,.2,.08,.2,0,0xd6dadd]],14),[2.55,4.95,z])])) sup.push(g);
  root.add(sculpt(sup,SM.hull));
  root.add(sculpt([loft('y',[[4.2,1.25,1.75,1.75,-3.8,0x68727b],[8.4,1.12,1.6,1.6,-4.1,0x68727b],[8.42,1.16,1.65,1.65,-4.1,0x15171a],[9.3,1.14,1.62,1.62,-4.2,0x15171a],[9.2,.95,1.4,1.4,-4.2,0x050505],[8,.9,1.3,1.3,-4.2,0x050505]],26,true)],SM.shell));
  const rig=[rod([0,8,-3],[0,18.5,-3.2],.16,D,10,.05),rod([-1.1,8,-1.6],[0,14,-3.1],.1,D,8),rod([1.1,8,-1.6],[0,14,-3.1],.1,D,8),rod([-2.1,14.2,-3.1],[2.1,14.2,-3.1],.055,D,6),rod([-1.5,16,-3.15],[1.5,16,-3.15],.045,D,6),rod([0,8,11.4],[0,14,11.6],.14,D,10,.04),rod([-1.6,11.4,11.5],[1.6,11.4,11.5],.05,D,6),rod([0,2.4,29.2],[0,4.6,29.8],.035,D,6)];
  for(const a of [[0,18,-3.2,0,13.6,11.6],[2,14.2,-3.1,1.5,11.4,11.5],[-2,14.2,-3.1,-1.5,11.4,11.5],[0,16,-3.1,0,4.3,-33.5],[0,13,11.6,0,4.6,29.8]]) rig.push(tubeP([[a[0],a[1],a[2]],[(a[0]+a[3])/2,(a[1]+a[4])/2-.5,(a[2]+a[5])/2],[a[3],a[4],a[5]]],.012,D,4,8));
  for(const x of [-1.2,1.2]) rig.push(tubeP([[x*.4,4.15,-31.5],[x,3.75,-28],[x*.9,3.5,-25]],.07,0x24282c,6,8),loft('y',[[3.4,.3,.3,.3,24.6,D,2,x],[4,.22,.22,.22,24.6,D,2,x],[4.1,.34,.34,.34,24.6,D,2,x]],12));
  for(const k of railing(hl.L,.75,2.2,0xaab2b8).concat(railing(hl.R,.75,2.2,0xaab2b8))) rig.push(k);
  rig.push(xf(loft('z',[[-.05,1.5,.7,.7,0,0x565e66,3],[.05,1.5,.7,.7,0,0x565e66,3]],18),[0,17,-3.3]));
  root.add(sculpt(rig,SM.dark));
  root.add(sculpt([strip(3.36,4.66,8.95,9.4,0,-4.2),strip(4.24,6.04,7.1,7.5,0,-3.9),strip(4.86,8.4,5.3,5.6,0,-3.15)],SM.glass));
  root.add(sculpt([ball(0,18.6,-3.2,.12,.12,.12,0xff4040,8),ball(0,14.1,11.6,.12,.12,.12,0xfff2c0,8)],SM.glow));
  const tA=turretGroup(3,8,4.4), tB=turretGroup(3,8,4.4), tC=turretGroup(3,8,4.4);
  tA.g.position.set(0,3.75,-15.6); tB.g.position.set(0,4.62,-8); tC.g.position.set(0,3.3,18.5); tC.base=Math.PI; tA.base=tB.base=0;
  for(const t of [tA,tB,tC]){ root.add(t.g); t.g.rotation.y=t.base; }
  return {root:root, turrets:[tA,tB,tC]};
}
function buildDestroyer(){                                  // a modern stealth destroyer: sloped sides, faceted tower
  const H=0x76818b, S=0x8f99a2, D=0x3a4046, root=new THREE.Group();
  const hl=hullParts([[-20.6,.1,.03,3.2,-1.8,2.6,1.6],[-19,.95,.3,3,-2.3,1.4,1],[-16.5,1.9,.85,2.75,-2.6,.4,.4],[-12,2.65,1.8,2.4,-2.6,0,0],[-6,3.05,2.75,2.05,-2.6,0,0],[2,3.1,3,1.8,-2.6,0,0],[10,3,2.8,1.75,-2.3,0,0],[15,2.8,2.4,1.75,-1.7,0,0],[17.4,2.65,2.1,1.75,-1.2,0,0]],H,0x474d54);
  root.add(sculpt([hl.side,hl.deck],SM.hull));
  const tw=[[-1.5,-7.4],[1.5,-7.4],[2.7,-5.6],[2.75,1.4],[1.9,2.6],[-1.9,2.6],[-2.75,1.4],[-2.7,-5.6]], up=tw.map(function(p){ return [p[0]*.68,(p[1]+2.4)*.72-2.4]; }), t2=up.map(function(p){ return [p[0]*.72,(p[1]+2.6)*.7-2.6]; });
  root.add(sculpt([prism(tw,up,1.8,6.2,S),prism(up.map(function(p){ return [p[0]*.86,p[1]*.9]; }),t2,6.2,8,S),prism(cham(5.2,9.4,.9,0,9),cham(4,8.6,.8,0,9),1.7,4.7,S),prism(cham(2.6,3.4,.5,0,4.2),cham(1.7,2.5,.4,0,4.4),1.8,6.4,0x68727b)].concat(both(mountAA(1.6,4.7,6.4,.6,1).concat(mountAA(2.5,1.9,-8.6,.5,-1))),[prism(cham(3.3,3.6,.2,0,-9.4),cham(3.3,3.6,.2,0,-9.4),2,2.3,S)]),SM.hull));
  const cells=[]; for(let i=0;i<4;i++)for(let j=0;j<4;j++) cells.push(prism(cham(.62,.7,.05,-1.14+i*.76,-10.7+j*.86),cham(.62,.7,.05,-1.14+i*.76,-10.7+j*.86),2.3,2.36,0x565e66));
  for(const g of [prism(cham(1.4,2.2,.3,0,4.4),cham(1.4,2.2,.3,0,4.4),6.4,6.75,0x0c0d0f),rod([0,8,-2.6],[0,13.6,-2.4],.2,D,10,.05),rod([-1.4,10.6,-2.5],[1.4,10.6,-2.5],.05,D,6),rod([-1,12,-2.45],[1,12,-2.45],.04,D,6),loft('y',[[8,.6,.6,.6,.6,S],[8.7,.6,.6,.6,.6,S],[9.15,.3,.3,.3,.6,S],[9.25,.02,.02,.02,.6,S]],18),loft('y',[[4.7,.5,.5,.5,-11,S],[5.3,.5,.5,.5,-11,S],[5.7,.25,.25,.25,-11,S]],16)].concat(railing(hl.L.slice(1),.65,2,0xaab2b8),railing(hl.R.slice(1),.65,2,0xaab2b8))) cells.push(g);
  root.add(sculpt(cells,SM.dark));
  root.add(sculpt([xf(prism(up.map(function(p){ return [p[0]*1.1,(p[1]+2.4)*1.05-2.4]; }),up.map(function(p){ return [p[0]*1.055,(p[1]+2.4)*1.03-2.4]; }),5,5.5,0x10151b),[0,0,0])].concat(both([xf(loft('z',[[-.03,.62,.62,.62,0,0x2b3138,5],[.03,.62,.62,.62,0,0x2b3138,5]],8),[1.83,3.7,-6.05],[-.36,-.98,0])])),SM.glass));
  root.add(sculpt([ball(0,13.7,-2.4,.1,.1,.1,0xff4040,8)],SM.glow));
  const t=turretGroup(1,5,2.6); t.g.position.set(0,3.35,-13); t.base=0; root.add(t.g);
  return {root:root, turrets:[t]};
}
function buildPatrol(){
  const H=0x6f7b85, S=0xa3adb5, D=0x33393f, root=new THREE.Group();
  const hl=hullParts([[-6.6,.05,.02,1.45,-.6,1.4,.7],[-5.8,.6,.12,1.35,-.95,.7,.3],[-4.4,1.15,.5,1.2,-1.1,0,0],[-2,1.6,1.15,1,-1.1,0,0],[1,1.72,1.45,.9,-1,0,0],[4.4,1.65,1.45,.88,-.85,0,0]],H,0x4a5057);
  root.add(sculpt([hl.side,hl.deck],SM.hull));
  const c0=[[-.75,-1.9],[.75,-1.9],[1.15,-1.3],[1.2,1.9],[1,2.1],[-1,2.1],[-1.2,1.9],[-1.15,-1.3]], c1=c0.map(function(p){ return [p[0]*.86,p[1]<0?p[1]*.36:p[1]*.95]; }), cm=c0.map(function(p,i){ return [p[0]*.985,p[1]+(c1[i][1]-p[1])*.35]; });
  root.add(sculpt([prism(c0,cm,.85,1.65,S),prism(c1.map(function(p){ return [p[0]*1.06,p[1]*1.05]; }),c1.map(function(p){ return [p[0]*1.06,p[1]*1.05]; }),2.5,2.62,S)],SM.hull));
  root.add(sculpt([prism(cm.map(function(p){ return [p[0]*.99,p[1]*.99]; }),c1,1.65,2.5,0x141b22)],SM.glass));
  root.add(sculpt([tubeP([[-1.05,.9,2.6],[-1,2.9,2.3],[-.7,3.3,2.2],[.7,3.3,2.2],[1,2.9,2.3],[1.05,.9,2.6]],.07,S,8,24),rod([0,3.3,2.2],[0,4.4,2.35],.03,D,6),loft('y',[[3.35,.32,.32,.32,-2.2,0xdfe4e8],[3.5,.36,.36,.36,-2.2,0xdfe4e8],[3.62,.3,.3,.3,-2.2,0xdfe4e8]],16),loft('y',[[.95,.4,.4,.4,3.6,D],[1.3,.2,.2,.2,3.6,D]],14)].concat(both([loft('z',[[4.2,.3,.42,.6,.9,0x22262a,3,.6],[4.95,.3,.42,.6,.9,0x22262a,3,.6]],14)]),railing(hl.L.slice(1),.55,1.2,0xc3cad0),railing(hl.R.slice(1),.55,1.2,0xc3cad0)),SM.dark));
  root.add(sculpt([ball(0,4.45,2.35,.07,.07,.07,0x60ff70,8)],SM.glow));
  const t=new THREE.Group(), bar=new THREE.Group(); bar.add(sculpt([rod([0,0,-2],[0,0,-.5],.032,D,10),rod([0,0,-1.5],[0,0,-.5],.055,D,10),loft('z',[[-.5,.09,.1,.1,0,D,4],[.35,.09,.1,.1,0,D,4]],12),rod([-.12,-.02,.35],[-.12,-.02,.6],.02,D,6),rod([.12,-.02,.35],[.12,-.02,.6],.02,D,6),prism(cham(.2,.3,.03,-.2,0),cham(.2,.3,.03,-.2,0),-.2,.05,0x4c5a3c)],SM.dark));
  t.add(bar); t.position.set(0,1.55,-3.6); root.add(t);
  return {root:root, turrets:[{g:t,bar:bar,base:0,muzzles:1,len:2,w:1}]};
}
