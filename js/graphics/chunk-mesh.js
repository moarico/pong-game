'use strict';
function buildChunkMesh(cx,cz){
  const c=genChunk(cx,cz);
  const CS=[];
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++) CS.push(dx===0&&dz===0?c:genChunk(cx+dx,cz+dz));
  const DA=CS.map(function(q){ return q.data; }), dC=c.data;
  const bl=function(x,y,z){ if(y<0||y>=WH) return 0; return DA[((x>>4)+1)+((z>>4)+1)*3][(x&15)+((z&15)<<4)+(y<<8)]; };
  // everything below the deepest non-opaque cell around here is buried rock with no visible faces
  let yStart=WH; for(const q of CS){ const v=q.minAir; yStart=Math.min(yStart,(typeof v==='number'&&v===v)?v:0); }
  yStart=Math.max(0,yStart-1);
  // sky light: open sky above the column, dimmer under overhangs, dark deep in caves
  const H=SKYH, MH=SKYMH;
  for(let z=-3;z<19;z++)for(let x=-3;x<19;x++) H[(x+3)+(z+3)*22]=CS[((x>>4)+1)+((z>>4)+1)*3].hmap[(x&15)+((z&15)<<4)];
  for(let z=-1;z<17;z++)for(let x=-1;x<17;x++){ let m=32767;
    for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){ const v=H[(x+a+3)+(z+b+3)*22]; if(v<m) m=v; }
    MH[(x+1)+(z+1)*18]=m; }
  const skyAt=function(x,y,z){ if(y>H[(x+3)+(z+3)*22]) return 255; const m=MH[(x+1)+(z+1)*18]; if(y>m) return 160; const v=160-(m-y)*36; return v>0?v:0; };
  let BL=null, by0=0, by1=-1, lo=WH, hi=-1;
  for(const q of CS) if(q.lavaHi>=0){ if(q.lavaLo<lo) lo=q.lavaLo; if(q.lavaHi>hi) hi=q.lavaHi; }
  if(hi>=0){ by0=Math.max(0,lo-14); by1=Math.min(WH-1,hi+14); BL=computeBlockLight(DA,by0,by1); }
  const blkAt=function(x,y,z){ if(!BL||y<by0||y>by1) return 0; return BL[(x+15)+(z+15)*46+(y-by0)*2116]*17; };
  const wDepth=new Map();
  const waterDepth=function(x,y,z){ const k=(x+1)+(z+1)*18+y*400; let d=wDepth.get(k);
    if(d===undefined){ d=0; while(d<12&&WATERY[bl(x,y-d,z)]) d++; wDepth.set(k,d); } return d; };
  // water surface height (1/16 block) where four cells meet: full when water sits above, sources weigh
  // more than thin flows, and open air beside it pulls the edge down so the surface slopes the way it runs
  const wCH=new Map(), lCH=new Map();
  const fCorner=function(FL,X,y,Z){ const cache=FL===FW?wCH:lCH, key=(X+2)+(Z+2)*21+y*441; let h=cache.get(key); if(h!==undefined) return h;
    let s=0, w=0, any=false, full=false;
    const top=FL===FW?14:13, per=FL===FW?1.75:3.25;
    for(let ez=-1;ez<=0&&!full;ez++)for(let ex=-1;ex<=0;ex++){ const q=bl(X+ex,y,Z+ez);
      if(FL.is[q]){ any=true; if(FL.is[bl(X+ex,y+1,Z+ez)]){ full=true; break; }
        const lv=FL.lv[q], wt=FL.isSrc(q)?6:1; s+=(lv>=FL.max?top:lv*per)*wt; w+=wt; }
      else if(!(DEFS[q]&&DEFS[q].solid)) w+=1;
    }
    h=full?16:(any?s/w:-1); cache.set(key,h); return h; };
  const WTH=[0,0,0,0], splashes=[];
  for(const k in MBUF) MBUF[k].n=0;
  const ox=cx*CH, oz=cz*CH, lavaTops=[];
  for(let y=yStart;y<WH;y++)for(let lz=0;lz<CH;lz++)for(let lx=0;lx<CH;lx++){
    const i0=lx+(lz<<4)+(y<<8), b=dC[i0];
    if(b===B.AIR||b===B.FIRE) continue;
    const d=DEFS[b], kind=d.kind;
    if(kind==='plant'){                                   // crossed quads that sway in the wind
      const mb=MBUF.plant, tile=d.t[0], wx=ox+lx, wz=oz+lz;
      const r1=hash2(wx*31+y,wz*17-y), r2=hash2(wx*7-y*3,wz*13+5);
      const jx=(r1-.5)*.3, jz=(r2-.5)*.3, hg=b===B.TALLGRASS?.78+r1*.3:(b===B.REEDS?.95+r1*.4:(b===B.FERN?.62+r1*.25:.74));
      const sk=skyAt(lx,y,lz), bk=blkAt(lx,y,lz);
      if(b===B.LILY){                                     // a flat pad floating on the surface
        const a=r1*6.283, c0=Math.cos(a)*7.4, s0=Math.sin(a)*7.4, mx=lx*16+8, mz=lz*16+8, yy=y*16-1;
        for(let k=0;k<4;k++){ const px0=k&1?1:-1, pz0=k<2?1:-1;
          mb.v(Math.round(mx+px0*c0-pz0*s0),yy,Math.round(mz+px0*s0+pz0*c0),0,127,0,CORNER_UV[k][0],CORNER_UV[k][1],tile,255,sk,bk,0); }
        continue;
      }
      const x0=Math.round((lx+.15+jx)*16), x1=Math.round((lx+.85+jx)*16), z0=Math.round((lz+.15+jz)*16), z1=Math.round((lz+.85+jz)*16);
      const yb=y*16, yt=Math.round((y+hg)*16);
      mb.v(x0,yb,z0,0,127,0,0,1,tile,255,sk,bk,0); mb.v(x1,yb,z1,0,127,0,1,1,tile,255,sk,bk,0);
      mb.v(x0,yt,z0,0,127,0,0,0,tile,255,sk,bk,255); mb.v(x1,yt,z1,0,127,0,1,0,tile,255,sk,bk,255);
      mb.v(x0,yb,z1,0,127,0,0,1,tile,255,sk,bk,0); mb.v(x1,yb,z0,0,127,0,1,1,tile,255,sk,bk,0);
      mb.v(x0,yt,z1,0,127,0,0,0,tile,255,sk,bk,255); mb.v(x1,yt,z0,0,127,0,1,0,tile,255,sk,bk,255);
      continue;
    }
    let q0,q1,q2,q3,q4,q5;
    if(lx>0&&lx<CH-1&&lz>0&&lz<CH-1&&y>0&&y<WH-1){
      q0=dC[i0+YSTRIDE]; q1=dC[i0-YSTRIDE]; q2=dC[i0+CH]; q3=dC[i0-CH]; q4=dC[i0+1]; q5=dC[i0-1];
    }else{
      q0=bl(lx,y+1,lz); q1=bl(lx,y-1,lz); q2=bl(lx,y,lz+1); q3=bl(lx,y,lz-1); q4=bl(lx+1,y,lz); q5=bl(lx-1,y,lz);
    }
    if(OPAQUE[q0]&&OPAQUE[q1]&&OPAQUE[q2]&&OPAQUE[q3]&&OPAQUE[q4]&&OPAQUE[q5]) continue;
    const QS=[q0,q1,q2,q3,q4,q5];
    if(kind==='water'||kind==='lava'){                    // surfaces slope down the way the liquid runs
      const FL=kind==='water'?FW:FLV, mb=MBUF[kind], fall=b===FL.fall?255:0, sk0=skyAt(lx,y,lz), full=FL.is[q0], th=WTH;
      for(let k=0;k<4;k++) th[k]=full?16:Math.max(0,fCorner(FL,lx+(k&1),y,lz+(k>>1)));
      if(FL===FW&&fall&&splashes.length<32&&WATERY[bl(lx,y+2,lz)]&&(FW.isSrc(q1)||(q1!==B.AIR&&DEFS[q1].solid))) splashes.push([ox+lx+.5,y,oz+lz+.5]);
      if(FL===FLV&&q0===B.AIR&&lavaTops.length<48) lavaTops.push([ox+lx,y,oz+lz]);
      for(let fi=0;fi<6;fi++){
        const nb=QS[fi];
        if(!faceVisible(b,nb)) continue;
        const F=FACES[fi], dir=F[0], nx=lx+dir[0], ny=y+dir[1], nz=lz+dir[2];
        const sk=(skyAt(nx,ny,nz)+sk0)>>1, bk=blkAt(nx,ny,nz);
        for(let k=0;k<4;k++){
          const cn=F[1][k], X=lx+cn[0], Z=lz+cn[2], hc=th[cn[0]+cn[2]*2];
          let a0=255, vnx=dir[0]*127, vny=dir[1]*127, vnz=dir[2]*127;
          if(fi===0){
            if(FL===FW){ let dsum=0;
              for(let ez=-1;ez<=0;ez++)for(let ex=-1;ex<=0;ex++){ if(WATERY[bl(X+ex,y,Z+ez)]) dsum+=waterDepth(X+ex,y,Z+ez); }
              a0=Math.min(255,Math.round(dsum/4*21)); }
            // which way the surface runs downhill rides along in the normal's x/z
            const hl=fCorner(FL,X-1,y,Z), hr=fCorner(FL,X+1,y,Z), hd=fCorner(FL,X,y,Z-1), hu=fCorner(FL,X,y,Z+1);
            const gx=((hl<0?hc:hl)-(hr<0?hc:hr))*.5, gz=((hd<0?hc:hd)-(hu<0?hc:hu))*.5;
            vnx=Math.max(-110,Math.min(110,Math.round(gx*7))); vny=100; vnz=Math.max(-110,Math.min(110,Math.round(gz*7)));
          }
          mb.v(X*16,y*16+(cn[1]?Math.round(hc):0),Z*16,vnx,vny,vnz,CORNER_UV[k][0],CORNER_UV[k][1],d.t[0],a0,sk,bk,fall);
        }
      }
      continue;
    }
    const mb=MBUF[kind], fluid=kind==='lava';
    const low=(kind==='lava'&&q0!==B.LAVA)?3:0;
    const sway=(kind==='cutout'&&d.burn===2)?60:0;
    if(kind==='lava'&&q0===B.AIR&&lavaTops.length<48) lavaTops.push([ox+lx,y,oz+lz]);
    for(let fi=0;fi<6;fi++){
      const nb=QS[fi];
      if(!faceVisible(b,nb)) continue;
      const F=FACES[fi], dir=F[0], tile=d.t[F[3]], AOC=FACE_AO[fi];
      const nx=lx+dir[0], ny=y+dir[1], nz=lz+dir[2];
      for(let k=0;k<4;k++){
        const cn=F[1][k], o1=AOC[k][0], o2=AOC[k][1];
        const ax=nx+o1[0], ay=ny+o1[1], az=nz+o1[2], bx=nx+o2[0], by=ny+o2[1], bz=nz+o2[2];
        const s1=OPAQUE[bl(ax,ay,az)], s2=OPAQUE[bl(bx,by,bz)], cc=OPAQUE[bl(ax+o2[0],ay+o2[1],az+o2[2])];
        let sk=skyAt(nx,ny,nz), bk=blkAt(nx,ny,nz), cnt=1;
        if(!s1){ sk+=skyAt(ax,ay,az); bk+=blkAt(ax,ay,az); cnt++; }
        if(!s2){ sk+=skyAt(bx,by,bz); bk+=blkAt(bx,by,bz); cnt++; }
        if(!(s1&&s2)&&!cc){ sk+=skyAt(ax+o2[0],ay+o2[1],az+o2[2]); bk+=blkAt(ax+o2[0],ay+o2[1],az+o2[2]); cnt++; }
        const a0=fluid?255:AOV[(s1&&s2)?3:s1+s2+cc];
        mb.v((lx+cn[0])*16,(y+cn[1])*16-(cn[1]?low:0),(lz+cn[2])*16,dir[0]*127,dir[1]*127,dir[2]*127,
          CORNER_UV[k][0],CORNER_UV[k][1],tile,a0,Math.round(sk/cnt),Math.round(bk/cnt),sway);
      }
    }
  }
  for(const m of c.meshes){ scene.remove(m); m.geometry.dispose(); }
  c.meshes=[]; c.water=null; c.plant=null; c.lavaTops=lavaTops; c.splashes=splashes;
  for(const kind in MBUF){
    const mb=MBUF[kind];
    if(!mb.n) continue;
    const mesh=new THREE.Mesh(geoFrom(mb),KIND_MAT[kind]);
    mesh.position.set(ox,0,oz); mesh.scale.setScalar(1/16);
    mesh.matrixAutoUpdate=false; mesh.updateMatrix();
    mesh.castShadow=(kind==='opaque'||kind==='cutout');
    mesh.receiveShadow=(kind==='opaque'||kind==='cutout'||kind==='plant');
    if(kind==='cutout') mesh.customDepthMaterial=depthCutout;
    if(kind==='water'){ mesh.renderOrder=2; mesh.layers.set(1); c.water=mesh; }
    if(kind==='plant'){ mesh.layers.set(2); c.plant=mesh; }
    scene.add(mesh);
    c.meshes.push(mesh);
  }
  c.built=true;
}

const dirtyChunks=new Set();
// keep the chunk's bookkeeping honest after an edit: deepest open cell, sky heightmap, lava extent
function touchCell(c,lx,y,lz,b){
  if(!OPAQUE[b]&&y<c.minAir) c.minAir=Math.max(0,y);
  const k=lx+(lz<<4), top=c.hmap[k];
  if(OPAQUE[b]){ if(y>top) c.hmap[k]=y; }
  else if(y===top){ let t=y-1; while(t>=0&&!OPAQUE[c.data[lx+(lz<<4)+(t<<8)]]) t--; c.hmap[k]=t; }
  if(EMIT[b]){ if(y<c.lavaLo) c.lavaLo=y; if(y>c.lavaHi) c.lavaHi=y; }
}
function noteAir(c,y){
  if(!c) return;
  if(typeof c.minAir!=='number'||c.minAir!==c.minAir) c.minAir=0;
  if(y<c.minAir) c.minAir=Math.max(0,y);
}
function markAround(set,cx,cz,lx,lz,wide){
  set.add(cx+','+cz);
  const m=wide?14:1;
  if(lx<=m-1||wide) set.add((cx-1)+','+cz);
  if(lx>=CH-m||wide) set.add((cx+1)+','+cz);
  if(lz<=m-1||wide) set.add(cx+','+(cz-1));
  if(lz>=CH-m||wide) set.add(cx+','+(cz+1));
  if(wide){ set.add((cx-1)+','+(cz-1)); set.add((cx+1)+','+(cz-1)); set.add((cx-1)+','+(cz+1)); set.add((cx+1)+','+(cz+1)); }
}
function setBlocksBatch(list,deferred){
  const dirty=new Set();
  for(const e of list){
    const x=e[0], y=e[1], z=e[2], b=e[3];
    if(y<0||y>=WH) continue;
    const cx=Math.floor(x/CH), cz=Math.floor(z/CH), lx=x-cx*CH, lz=z-cz*CH;
    const cc=genChunk(cx,cz), i=idx(lx,y,lz), old=cc.data[i];
    cc.data[i]=b;
    cc.edited=true;
    touchCell(cc,lx,y,lz,b);
    wakeWater(x,y,z);
    markAround(dirty,cx,cz,lx,lz,EMIT[old]||EMIT[b]);
    if(lx===1||lx===CH-2||lz===1||lz===CH-2) markAround(dirty,cx,cz,lx===1?0:(lx===CH-2?CH-1:lx),lz===1?0:(lz===CH-2?CH-1:lz),false);
  }
  if(deferred){ dirty.forEach(function(k){ dirtyChunks.add(k); }); return; }
  dirty.forEach(function(k){ const p=k.split(','); const c=chunks.get(k); if(c&&c.built) buildChunkMesh(+p[0],+p[1]); });
}
// rebuild a few dirty chunks per frame, on a time budget, so big blasts and fires never stutter
function flushDirty(budget){
  if(!dirtyChunks.size) return 0;
  const t0=performance.now(); let n=0;
  for(const k of dirtyChunks){
    if(n>=(budget||6)||performance.now()-t0>6) break;
    dirtyChunks.delete(k);
    const c=chunks.get(k);
    if(c&&c.built){ const p=k.split(','); buildChunkMesh(+p[0],+p[1]); n++; }
  }
  return n;
}
function setBlock(x,y,z,b){
  if(y<0||y>=WH) return;
  const cx=Math.floor(x/CH), cz=Math.floor(z/CH), lx=x-cx*CH, lz=z-cz*CH;
  const cc=genChunk(cx,cz), i=idx(lx,y,lz), old=cc.data[i];
  cc.data[i]=b;
  cc.edited=true;
  touchCell(cc,lx,y,lz,b);
  wakeWater(x,y,z);
  buildChunkMesh(cx,cz);
  if(lx===0)    buildChunkMesh(cx-1,cz);
  if(lx===CH-1) buildChunkMesh(cx+1,cz);
  if(lz===0)    buildChunkMesh(cx,cz-1);
  if(lz===CH-1) buildChunkMesh(cx,cz+1);
  // light reaches further than faces: let neighbours catch up over the next frames
  const lazy=new Set(); markAround(lazy,cx,cz,lx,lz,EMIT[old]||EMIT[b]);
  if(lx===1) lazy.add((cx-1)+','+cz); if(lx===CH-2) lazy.add((cx+1)+','+cz);
  if(lz===1) lazy.add(cx+','+(cz-1)); if(lz===CH-2) lazy.add(cx+','+(cz+1));
  lazy.delete(cx+','+cz);
  lazy.forEach(function(k){ dirtyChunks.add(k); });
}
// fire lives in the block data but is drawn by its own renderer, so lighting/unlighting it needs no remesh
function setDataOnly(x,y,z,b){
  if(y<0||y>=WH) return;
  const cx=Math.floor(x/CH), cz=Math.floor(z/CH), lx=x-cx*CH, lz=z-cz*CH;
  const cc=genChunk(cx,cz);
  cc.data[idx(lx,y,lz)]=b; cc.edited=true;
  touchCell(cc,lx,y,lz,b);
}
