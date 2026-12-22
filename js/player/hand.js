'use strict';
/* ====== HELD BLOCK IN HAND ====== */
const handMat=new THREE.MeshLambertMaterial({map:tex});

function makeBlockGeo(b){
  const d=DEFS[b], g={p:[],n:[],u:[],i:[]};
  for(const [dir,corners,sh,ti] of FACES){
    const tile=d.t[ti], tx=tile%COLS, ty=Math.floor(tile/COLS);
    const u0=tx/COLS,u1=(tx+1)/COLS,v1=1-ty/ROWS,v0=1-(ty+1)/ROWS;
    const uvs=[[u0,v0],[u1,v0],[u0,v1],[u1,v1]];
    const base=g.p.length/3;
    for(let k=0;k<4;k++){ const cn=corners[k];
      g.p.push(cn[0]-.5,cn[1]-.5,cn[2]-.5); g.n.push(dir[0],dir[1],dir[2]); g.u.push(uvs[k][0],uvs[k][1]); }
    g.i.push(base,base+1,base+2,base+2,base+1,base+3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(g.p,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(g.n,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(g.u,2));
  geo.setIndex(g.i);
  return geo;
}
function mat(c){ return new THREE.MeshLambertMaterial({color:c}); }
function refreshHand(pl){
  if(pl===undefined){ for(const q of players) refreshHand(q); return; }
  if(pl.hand) pl.cam.remove(pl.hand);
  const it=pl.hotbar[pl.selSlot];
  if(it<0){ pl.hand=makeItemMesh(it); pl.hand.scale.set(.66,.66,.66); }
  else{ pl.hand=new THREE.Group(); const bm=new THREE.Mesh(makeBlockGeo(it),handMat); bm.scale.set(.42,.42,.42); bm.rotation.y=.7; pl.hand.add(bm);
    const a=armGroup(.16,SKIN,SLEEVE,[.16,-.5,.85]); a.scale.setScalar(.8); a.position.set(.08,-.1,.1); pl.hand.add(a); }
  pl.cam.add(pl.hand);
  pl.hand.traverse(function(o){ o.layers.set(3); });
}
function handSwing(pl){ (pl||P).swing=1; }
function updateHand(dt){
  for(const pl of players){
    if(!pl.hand) continue;
    pl.swing=Math.max(0,pl.swing-dt*4.5);
    const dip=Math.sin(pl.swing*Math.PI)*.28;
    pl.hand.position.set(.55,-.5-dip*.5+Math.sin(pl.bobT*2)*.02*pl.bobAmt,-.92+dip*.18);
    pl.hand.rotation.x=.18-dip*1.1;
  }
}
