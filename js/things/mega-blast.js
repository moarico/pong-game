'use strict';
/* ====== STAGED MEGA BLAST (nuke / 1000-TNT) ====== */
const blasts=[], mushrooms=[], timers=[];
let shake=0, nukeFlash=0;
const nukeFlashEl=document.getElementById('nukeflash');
function bigBlast(x,y,z,R,label){
  sfx('nuke'); shake=Math.min(2.4,R*.055);
  nukeFlash=1; SKY.flash=Math.max(SKY.flash,1.4);
  addFlash(x,y+R*.3,z,70,R*7,3);
  explosionFX(x,y,z,Math.min(R,18),[B.STONE,B.DIRT,B.GRASS,B.STONE]);

  // queue the chunk columns the sphere touches, nearest first, so the crater
  // opens outward like a shockwave and each frame only rebuilds a couple of chunks
  const cx0=Math.floor((x-R*1.3)/CH), cx1=Math.floor((x+R*1.3)/CH);
  const cz0=Math.floor((z-R*1.3)/CH), cz1=Math.floor((z+R*1.3)/CH);
  const cols=[];
  for(let ccx=cx0;ccx<=cx1;ccx++)for(let ccz=cz0;ccz<=cz1;ccz++){
    const midx=ccx*CH+CH/2, midz=ccz*CH+CH/2;
    cols.push({cx:ccx, cz:ccz, d:Math.hypot(midx-x,midz-z)});
  }
  cols.sort(function(a,b){ return a.d-b.d; });
  blasts.push({x:x,y:y,z:z,R:R,cols:cols,i:0,edge:new Set()});
  mushroom(x,y,z,R);
  // the nuke never hurts the players - set it off and enjoy the view
}
// the mushroom cloud: a rising fireball feeding a stem and a rolling cap of lit smoke, plus a ground shockwave
function mushroom(x,y,z,R){ mushrooms.push({x:x,y:y,z:z,R:R,t:0,acc:0}); }
function updateMushrooms(dt){
  for(let i=mushrooms.length-1;i>=0;i--){
    const m=mushrooms[i]; m.t+=dt; const T=m.t, R=m.R;
    if(T>14){ mushrooms.splice(i,1); continue; }
    const capY=m.y+R*2.3*(1-Math.exp(-T*.55)), capR=R*(.45+.55*(1-Math.exp(-T*.4))), em=Math.max(0,1-T/3.5);
    m.acc+=dt*(T<1?220:(T<5?90:(T<9?30:0)))*Math.min(1,R/40+.25);
    while(m.acc>=1){
      m.acc-=1; const r=Math.random();
      if(r<.45){ const a=Math.random()*6.283, rr=capR*(.55+Math.random()*.6);
        fx(PT.SMOKE,m.x+Math.cos(a)*rr,capY+rs()*R*.35,m.z+Math.sin(a)*rr,Math.cos(a)*R*.05,R*.03+Math.random()*R*.03,Math.sin(a)*R*.05,6+Math.random()*6,R*.35,R*(.7+Math.random()*.4),.46,.41,.36,.85,.25,0,em*1.8);
      }else if(r<.8){ const h=Math.random(), sy=m.y+(capY-m.y)*h, w=R*.18*(1+h*.4);
        fx(PT.SMOKE,m.x+rs()*w,sy,m.z+rs()*w,rs()*R*.02,R*.06+Math.random()*R*.04,rs()*R*.02,4+Math.random()*4,R*.18,R*(.35+h*.25),.38,.33,.29,.8,.3,0,em*2.2);
      }else{ const a=Math.random()*6.283, rr=R*(.6+T*.5);
        fx(PT.DUST,m.x+Math.cos(a)*rr,m.y-R*.15+Math.random()*R*.15,m.z+Math.sin(a)*rr,Math.cos(a)*R*.25,R*.02,Math.sin(a)*R*.25,3+Math.random()*3,R*.25,R*.7,.55,.47,.37,.6,.5,0,em*.5);
      }
    }
    if(T<1.6) for(let k=0;k<4;k++) fx(PT.FIRE,m.x+rs()*R*.4,m.y+R*.15+Math.random()*(capY-m.y)*.6,m.z+rs()*R*.4,rs()*R*.3,R*.3*Math.random(),rs()*R*.3,.8+Math.random()*.8,R*.3,R*.8,1,1,1,1,1.2,2,0);
    if(em>0) requestLight(m.x,capY,m.z,1,.6,.3,40*em,R*6);
  }
}
let blastBudget=0;
function updateBlasts(dt){
  blastBudget=3;                                    // chunk columns per frame, shared by every blast
  for(let bi=blasts.length-1;bi>=0;bi--){
    const b=blasts[bi];
    let budget=blastBudget;
    while(budget-->0&&b.i<b.cols.length){
      const col=b.cols[b.i++];
      if(b.i===1) nukeFlash=Math.max(nukeFlash,.9);
      const c=genChunk(col.cx,col.cz), ox=col.cx*CH, oz=col.cz*CH;
      const R=b.R, R2=R*R;
      const y0=Math.max(1,Math.floor(b.y-R)), y1=Math.min(WH-1,Math.ceil(b.y+R));
      let touched=false, lowY=WH;
      for(let lx=0;lx<CH;lx++){
        const wx=ox+lx, ddx=wx-b.x;
        if(Math.abs(ddx)>R) continue;
        for(let lz=0;lz<CH;lz++){
          const wz=oz+lz, ddz=wz-b.z;
          const h2=ddx*ddx+ddz*ddz;
          if(h2>R2) continue;
          const yr=Math.sqrt(R2-h2);
          const ya=Math.max(y0,Math.ceil(b.y-yr)), yb=Math.min(y1,Math.floor(b.y+yr));
          for(let y=ya;y<=yb;y++){
            const i2=idx(lx,y,lz), bb=c.data[i2];
            if(bb===B.AIR||bb===B.BEDROCK) continue;
            const dy2=y-b.y, d=Math.sqrt(h2+dy2*dy2);
            if(d>R*.82&&Math.random()<.45) continue;   // ragged crater rim
            c.data[i2]=B.AIR; touched=true;
            if(y<lowY) lowY=y;
          }
        }
      }
      if(touched) for(let k=0;k<CH*CH;k++){ let t=c.hmap[k]; while(t>=0&&!OPAQUE[c.data[k+(t<<8)]]) t--; c.hmap[k]=t; }
      // scorched ring: grass burnt to dirt, plants gone
      for(let lx=0;lx<CH;lx++)for(let lz=0;lz<CH;lz++){
        const ddx=ox+lx-b.x, ddz=oz+lz-b.z, h2=ddx*ddx+ddz*ddz;
        if(h2<=R2||h2>R2*1.69) continue;
        const k=lx+(lz<<4), t=c.hmap[k]; if(t<1||t>=WH-1) continue;
        const ti=k+(t<<8);
        if(c.data[ti]===B.GRASS&&Math.random()<.85){ c.data[ti]=B.DIRT; touched=true; }
        if(isPlant(c.data[ti+256])){ c.data[ti+256]=B.AIR; touched=true; }
      }
      blastBudget--;
      if(touched){
        c.edited=true; noteAir(c,lowY);
        buildChunkMesh(col.cx,col.cz);
        dirtyChunks.delete(col.cx+','+col.cz);
        b.edge.add((col.cx-1)+','+col.cz); b.edge.add((col.cx+1)+','+col.cz);
        b.edge.add(col.cx+','+(col.cz-1)); b.edge.add(col.cx+','+(col.cz+1));
        for(let k=0;k<2;k++) spawnBurst(ox+Math.random()*CH, b.y+(Math.random()-.5)*R*.6, oz+Math.random()*CH, 3);
      }
    }
    if(blastBudget<=0&&b.i<b.cols.length) break;
    if(b.i>=b.cols.length){
      // every chunk next to a carved one was meshed against rock that is now gone,
      // inside the crater as well as around it, so queue them all to clean up the seams
      b.edge.forEach(function(k){ dirtyChunks.add(k); });
      igniteAround(b.x,b.y,b.z,b.R*1.05,.2,140);
      const R0=Math.floor(b.R-3), R1=Math.ceil(b.R+3), wy0=Math.max(1,Math.floor(Math.max(b.y-b.R,SEA-30))), wy1=Math.min(WH-2,SEA+1);
      for(let dx=-R1;dx<=R1;dx++)for(let dz=-R1;dz<=R1;dz++){
        const h2=dx*dx+dz*dz; if(h2<R0*R0||h2>R1*R1) continue;
        const x=Math.floor(b.x)+dx, z=Math.floor(b.z)+dz;
        for(let y=wy0;y<=wy1;y++) if(WATERY[getBlock(x,y,z)]){
          for(const d of DIR4) if(getBlock(x+d[0],y,z+d[1])===B.AIR) fWake(FW,x+d[0],y,z+d[1]);
          if(getBlock(x,y-1,z)===B.AIR) fWake(FW,x,y-1,z);
        }
      }
      blasts.splice(bi,1);
    }
  }
}
function countdown(x,y,z,t,R,msg){ timers.push({x:x,y:y,z:z,t:t,R:R,beep:0}); toast(msg); sfx('alarm'); }
function updateTimers(dt){
  for(let i=timers.length-1;i>=0;i--){
    const c=timers[i];
    c.t-=dt; c.beep-=dt;
    if(c.beep<=0){ c.beep=Math.max(.11,c.t*.22); sfx('alarm'); }
    if(c.t<=0){ timers.splice(i,1); bigBlast(c.x,c.y,c.z,c.R); }
  }
}
function placeTNTStack(x,y,z){        // 100 TNT: a 5 x 4 x 5 block of real TNT
  const edits=[];
  for(let dx=0;dx<5;dx++)for(let dy=0;dy<4;dy++)for(let dz=0;dz<5;dz++){
    const bx=x+dx-2, by=y+dy, bz=z+dz-2;
    if(by<1||by>=WH) continue;
    const t=getBlock(bx,by,bz);
    if(t===B.AIR||WATERY[t]||isPlant(t)) edits.push([bx,by,bz,B.TNT]);
  }
  setBlocksBatch(edits);
  toast(edits.length+' TNT placed \u2014 light one, they chain one by one');
  sfx('place');
  return edits.length;
}
const fuses=[];
function countTNTNear(x,y,z,R){
  let n=0;
  for(let dx=-R;dx<=R;dx++)for(let dy=-R;dy<=R;dy++)for(let dz=-R;dz<=R;dz++){
    const b=getBlock(x+dx,y+dy,z+dz);
    if(b===B.TNT||b===B.TNT1K) n++;
  }
  return n;
}
function clearTNTNear(x,y,z,R){
  const edits=[];
  for(let dx=-R;dx<=R;dx++)for(let dy=-R;dy<=R;dy++)for(let dz=-R;dz<=R;dz++){
    const b=getBlock(x+dx,y+dy,z+dz);
    if(b===B.TNT||b===B.TNT1K) edits.push([x+dx,y+dy,z+dz,B.AIR]);
  }
  setBlocksBatch(edits);
  return edits.length;
}
function primeTNT(x,y,z,t){
  const here=getBlock(x,y,z);
  if(here!==B.TNT&&here!==B.NUKE) return;
  if(here===B.NUKE){
    setBlock(x,y,z,B.AIR);
    countdown(x,y,z,3.0,40,'\u2622 NUKE ARMED \u2014 RUN!');
    return;
  }
  setBlocksBatch([[x,y,z,B.AIR]],true);
  const m=new THREE.Mesh(makeBlockGeo(B.TNT), new THREE.MeshLambertMaterial({map:tex}));
  m.position.set(x+.5,y+.5,z+.5); scene.add(m);
  fuses.push({m:m, t:t||2.2, x:x, y:y, z:z, vy:.5});
  sfx('fuse');
}
function updateFuses(dt){
  for(let i=fuses.length-1;i>=0;i--){
    const f=fuses[i];
    f.t-=dt; f.vy-=20*dt;
    f.m.position.y+=f.vy*dt;
    const by=Math.floor(f.m.position.y-.5);
    if(isSolid(Math.floor(f.m.position.x),by,Math.floor(f.m.position.z))){ f.m.position.y=by+1.5; f.vy=0; }
    const blink=Math.sin(f.t*26)>0;
    f.m.material.color.setHex(blink?0xffffff:0xff6a5a);
    f.m.scale.setScalar(1+Math.sin(f.t*26)*.06);
    if(Math.random()<dt*25) fx(PT.SPARK,f.m.position.x+rs()*.15,f.m.position.y+.55,f.m.position.z+rs()*.15,rs()*2,2+Math.random()*2,rs()*2,.4+Math.random()*.4,.08,.04,3.5,1.8,.5,1,.4,-8,0);
    requestLight(f.m.position.x,f.m.position.y+.6,f.m.position.z,1,.7,.35,.8+Math.random()*.6,8);
    if(f.t<=0){
      scene.remove(f.m); fuses.splice(i,1);
      explode(f.m.position.x, f.m.position.y, f.m.position.z, 4, 1);
    }
  }
}
function updateShots(dt){
  for(let i=shots.length-1;i>=0;i--){
    const sh=shots[i];
    sh.life-=dt;
    sh.v.y-=sh.grav*dt;
    if(sh.kind==='missile') steerMissile(sh,dt);
    const stepN=Math.max(1,Math.ceil(sh.v.length()*dt/.4));
    let hitB=false;
    for(let k=0;k<stepN&&!hitB;k++){
      sh.m.position.addScaledVector(sh.v,dt/stepN);
      const p=sh.m.position;
      if(!sh.wet&&shotWater(sh,p)){
        sh.wet=true; splash(p.x,Math.floor(p.y)+.88,p.z,sh.kind==='rocket'?1.3:.45);
        if(sh.kind==='dragonfire'){ lavaHiss(Math.floor(p.x),Math.floor(p.y),Math.floor(p.z)); sh.life=0; break; }
        if(SHOT_BOOM[sh.kind]&&sh.kind!=='rocket'){ hitB=true; break; }
        if(sh.kind!=='rocket') sh.v.multiplyScalar(.25);
      }
      if(shotSolid(sh,p)) hitB=true;
      if(sh.kind==='dragonfire'){                       // the dragon's breath
        for(const pl of players){
          if(pl.dead) continue;
          if(Math.abs(pl.pos.x-p.x)<1.1&&Math.abs(pl.pos.z-p.z)<1.1&&p.y>pl.pos.y-.4&&p.y<pl.pos.y+2.2){
            damage(sh.dmg||5,pl); hitB=true; break;
          }
        }
        if(hitB) break;
      }else{
        // player shots can hit a boss
        const bh=bossPartAt(p.x,p.y,p.z,(sh.kind==='cannon'||sh.kind==='bullet')?1:.4);
        if(bh){
          if(SHOT_BOOM[sh.kind]) shotBoom(sh,p);
          else hurtBoss(bh.b,{arrow:16,bullet:11,cannon:9}[sh.kind]||8,bh.pt);
          bossHitFx(p,bh.b);
          hitB=true; break;
        }
      }
    }
    if(sh.kind==='missile'){ const q=sh.m.position;
      fx(PT.SMOKE,q.x,q.y,q.z,rs()*.6,.4,rs()*.6,2.2+Math.random(),.4,2,.85,.85,.85,.5,1,.3,.4);
      fx(PT.FIRE,q.x,q.y,q.z,-sh.v.x*.03,-sh.v.y*.03,-sh.v.z*.03,.12,.5,.2,1,1,1,1,0,0,0);
      requestLight(q.x,q.y,q.z,1,.6,.3,2,14); }
    if(sh.kind==='shell'&&Math.random()<.5){ const q=sh.m.position; fx(PT.SMOKE,q.x,q.y,q.z,0,0,0,.8,.2,.7,.7,.7,.7,.25,0,0,0); }
    if(sh.kind==='rocket'){ const q=sh.m.position;
      fx(PT.SMOKE,q.x,q.y,q.z,rs()*.4,.3,rs()*.4,1.6+Math.random(),.25,1.1,.5,.5,.5,.45,1.2,.2,.6);
      fx(PT.FIRE,q.x,q.y,q.z,-sh.v.x*.05,-sh.v.y*.05,-sh.v.z*.05,.15,.35,.15,1,1,1,1,0,0,0);
      requestLight(q.x,q.y,q.z,1,.6,.3,1.5,10); }
    if(sh.kind==='dragonfire'){ const q=sh.m.position;
      fx(PT.FIRE,q.x+rs()*.3,q.y+rs()*.3,q.z+rs()*.3,rs(),rs(),rs(),.4,.8,.3,1,1,1,1,1,1,0);
      requestLight(q.x,q.y,q.z,.9,.35,1,1.6,12); }
    if(hitB||sh.life<=0){
      if(SHOT_BOOM[sh.kind]&&hitB) shotBoom(sh,sh.m.position);
      else if(sh.kind==='cannon'&&hitB) cannonImpact(sh.m.position);
      else if(sh.kind==='dragonfire'&&hitB){ const q=sh.m.position, l=sh.v.length()||1;
        ignite(Math.floor(q.x-sh.v.x/l*.6),Math.floor(q.y-sh.v.y/l*.6),Math.floor(q.z-sh.v.z/l*.6),4+Math.random()*3); }
      else if(hitB) sfx('tink');
      scene.remove(sh.m); shots.splice(i,1);
    }
  }
}
function meleeSwing(pl){
  pl=pl||P;
  handSwing(pl); sfx('swing');
  const d=lookDir(pl), o=pl.cam.position;
  return bossMelee(pl,o,d);
}

const trackLen=COASTER.curve.getLength();
const carts=[];
