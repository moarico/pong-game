'use strict';
// ---------------- Kurogane: a Japanese castle five storeys tall ----------------
function jroof(S,cx,cz,hx,hz,y0,n,ridge){                  // hipped, tiled roof with wide eaves and upturned corners
  for(let i=0;i<n;i++){
    const ex=hx+2-i, ez=hz+2-i; if(ex<0||ez<0) break;
    S.rectRing(cx,cz,ex,ez,Math.min(2,Math.min(ex,ez)+1),y0+i,y0+i,B.ROOF_TILE);
    if(i===0) for(const sx of [-1,1]) for(const sz of [-1,1]) S.set(cx+sx*ex,y0+1,cz+sz*ez,B.ROOF_TILE);
    if(i===n-1||ex<=1||ez<=1){ S.box(cx-ex+1,y0+i,cz-ez+1,cx+ex-1,y0+i,cz+ez-1,B.DARK_WOOD);
      if(ridge){ const rl=Math.max(ex,ez); if(ex>=ez){ S.box(cx-ex,y0+i+1,cz,cx+ex,y0+i+1,cz,B.ROOF_TILE); S.set(cx-ex,y0+i+2,cz,B.GOLD); S.set(cx+ex,y0+i+2,cz,B.GOLD); }
        else{ S.box(cx,y0+i+1,cz-ez,cx,y0+i+1,cz+ez,B.ROOF_TILE); S.set(cx,y0+i+2,cz-ez,B.GOLD); S.set(cx,y0+i+2,cz+ez,B.GOLD); } }
      break; }
  }
}
function jwalls(S,cx,cz,hx,hz,y0,h){                        // white plaster between black timber posts and beams, lattice windows
  S.box(cx-hx,y0,cz-hz,cx+hx,y0+h-1,cz+hz,function(x,y,z){
    const ex=Math.abs(x-cx)===hx, ez=Math.abs(z-cz)===hz;
    if(!ex&&!ez) return B.AIR;
    const along=ex?z-cz:x-cx, ry=y-y0;
    if((ex&&ez)||Math.abs(along)%5===0||ry===0||ry===h-1) return B.DARK_WOOD;
    if(ry>=2&&ry<=3&&Math.abs(along)%5===2) return B.GLASS;
    return B.PLASTER; });
}
function sakura(S,x,z,g,s){                                // a cherry tree in full bloom
  if(!S.hit(x-6,z-6,x+6,z+6)) return;
  const th=4+s;
  S.box(x,g+1,z,x,g+th,z,B.DARK_WOOD);
  S.box(x-1,g+th-1,z,x+1,g+th-1,z,B.DARK_WOOD); S.box(x,g+th-1,z-1,x,g+th-1,z+1,B.DARK_WOOD);
  S.ell(x,g+th+1,z,4.6+s*.4,2.8,4.6+s*.4,function(px,py,pz,q){ if(q>.72&&hash3(px,py,pz)<.4) return; S.setW(px,py,pz,B.SAKURA,true); });
}
function stoneLantern(S,x,z,g){ S.box(x,g+1,z,x,g+2,z,B.CASTLE_STONE); S.set(x,g+3,z,B.GLOW); S.set(x,g+4,z,B.ROOF_TILE); }
function torii(S,x,z,g,axis){                               // a vermilion gate across the path
  for(const s of [-5,5]){ const px2=axis==='x'?x:x+s, pz2=axis==='x'?z+s:z; S.box(px2,g+1,pz2,px2,g+8,pz2,B.RED_LACQUER); }
  if(axis==='x'){ S.box(x,g+9,z-7,x,g+9,z+7,B.DARK_WOOD); S.box(x,g+7,z-5,x,g+7,z+5,B.RED_LACQUER); }
  else { S.box(x-7,g+9,z,x+7,g+9,z,B.DARK_WOOD); S.box(x-5,g+7,z,x+5,g+7,z,B.RED_LACQUER); }
}
const KG={};                                                // the keep's layout, shared with the Shogun's fight
if(KUROGANE){ KG.x=KUROGANE.x; KG.z=KUROGANE.z-4; KG.top=KUROGANE.h+14; KG.floor=KUROGANE.h+15; KG.half=18; }
function stampKurogane(S){
  const K=KUROGANE; if(!K) return;
  const cx=K.x, cz=K.z, g=K.h;
  if(!S.hit(cx-64,cz-64,cx+64,cz+64)) return;
  // a moat of still water behind stone banks
  S.ring(cx,cz,55,62,g-4,g,B.CASTLE_STONE);
  S.ring(cx,cz,56,61,g-3,g-1,B.WATER); S.ring(cx,cz,56,61,g,g+4,B.AIR);
  S.box(cx-3,g,cz+54,cx+3,g,cz+63,B.DARK_WOOD);                                   // the bridge
  for(let z=cz+54;z<=cz+63;z+=3){ S.box(cx-3,g+1,z,cx-3,g+2,z,B.RED_LACQUER); S.box(cx+3,g+1,z,cx+3,g+2,z,B.RED_LACQUER); }
  S.box(cx-3,g+2,cz+54,cx-3,g+2,cz+63,B.RED_LACQUER); S.box(cx+3,g+2,cz+54,cx+3,g+2,cz+63,B.RED_LACQUER);
  // battered stone walls with a plastered parapet
  for(let y=g-3;y<=g+8;y++){ const out=53-Math.floor((y-g+3)/4); S.ring(cx,cz,47,out,y,y,B.CASTLE_STONE); }
  S.ring(cx,cz,47,50,g+9,g+9,B.CASTLE_STONE);
  S.ring(cx,cz,50,50,g+10,g+12,function(x,y,z){ const a=Math.abs(x-cx)===50?z-cz:x-cx; if(a%6===0||y===g+10) return B.DARK_WOOD; if(y===g+11&&(a+60)%6===3) return B.DARK_WOOD; return B.PLASTER; });
  S.ring(cx,cz,49,51,g+13,g+13,B.ROOF_TILE);
  // the gate and its gatehouse
  S.box(cx-4,g+1,cz+45,cx+4,g+8,cz+54,B.AIR); S.box(cx-4,g,cz+45,cx+4,g,cz+54,B.GRAVEL);
  jwalls(S,cx,cz+50,10,4,g+9,7); S.box(cx-9,g+9,cz+47,cx+9,g+9,cz+53,B.DARK_WOOD);
  jroof(S,cx,cz+50,10,4,g+16,6,true);
  for(const s of [-1,1]) S.box(cx+s*5,g+1,cz+53,cx+s*5,g+8,cz+54,B.DARK_WOOD);      // the great doors, thrown open
  // two-storey corner turrets
  for(const sx of [-1,1]) for(const sz of [-1,1]){
    const tx=cx+sx*48, tz=cz+sz*48;
    if(!S.hit(tx-10,tz-10,tx+10,tz+10)) continue;
    S.box(tx-6,g+9,tz-6,tx+6,g+9,tz+6,B.CASTLE_STONE);
    jwalls(S,tx,tz,6,6,g+10,7); jroof(S,tx,tz,6,6,g+17,4,false);
    jwalls(S,tx,tz,4,4,g+21,6); jroof(S,tx,tz,4,4,g+27,6,true);
  }
  // the grounds: a gravel walk lined with lanterns, torii, cherry trees and a koi pond
  S.box(cx-3,g,cz+36,cx+3,g,cz+45,B.GRAVEL);
  for(let z=cz+38;z<=cz+44;z+=3){ stoneLantern(S,cx-6,z,g); stoneLantern(S,cx+6,z,g); }
  torii(S,cx,cz+43,g,'z');
  for(const sx of [-1,1]) for(let z=cz-30;z<=cz+30;z+=12){ stoneLantern(S,cx+sx*36,z,g); }
  for(const t of [[-36,32,1],[36,32,2],[-40,0,2],[40,-4,1],[-34,-34,2],[34,-36,1],[-18,40,0],[20,40,1],[-42,-18,0],[42,18,0]]) sakura(S,cx+t[0],cz+t[1],g,t[2]);
  S.ell(cx-30,g,cz+14,9,2,6,function(x,y,z,q){ S.setW(x,y,z,y>=g?(y===g?B.WATER:B.AIR):B.WATER,false); });
  S.ell(cx-30,g,cz+14,10,1,7,function(x,y,z,q){ if(q>.78&&y===g) S.setW(x,y,z,B.CASTLE_STONE,false); });
  for(const l of [[-33,13],[-27,16],[-30,11]]) S.set(cx+l[0],g+1,cz+l[1],B.LILY);
  // the keep: a battered stone base fourteen blocks high, then five storeys
  const kx=KG.x, kz=KG.z;
  for(let y=g-2;y<=g+14;y++){ const hh=26-Math.floor((y-g+2)/4); S.box(kx-hh,y,kz-hh,kx+hh,y,kz+hh,B.CASTLE_STONE); }
  for(let k=0;k<14;k++){ const z=kz+40-k; S.box(kx-3,g,z,kx+3,g+1+k,z,B.CASTLE_STONE); S.box(kx-3,g+2+k,z,kx+3,g+8+k,z,B.AIR);
    S.box(kx-4,g,z,kx-4,g+2+k,z,B.CASTLE_STONE); S.box(kx+4,g,z,kx+4,g+2+k,z,B.CASTLE_STONE); }
  S.box(kx-3,g+14,kz+18,kx+3,g+14,kz+26,B.CASTLE_STONE); S.box(kx-3,g+15,kz+18,kx+3,g+22,kz+26,B.AIR);
  const tiers=[[18,11],[14,8],[11,7],[8,6],[6,6]];
  let y=g+15;
  tiers.forEach(function(t,i){
    const hh=t[0], wh=t[1];
    S.box(kx-hh+1,y-1,kz-hh+1,kx+hh-1,y-1,kz+hh-1,i===0?B.TATAMI:B.DARK_WOOD);
    jwalls(S,kx,kz,hh,hh,y,wh);
    if(i<4) jroof(S,kx,kz,hh,hh,y+wh,4,false); else jroof(S,kx,kz,hh,hh,y+wh,12,true);
    if(i<4){ const nh=tiers[i+1][0]; S.box(kx-hh+1,y+wh+3,kz-hh+1,kx+hh-1,y+wh+3,kz+hh-1,B.DARK_WOOD);
      // a stair along the east wall up to the next floor, with a hole cut through the ceiling
      const rise=wh+4, sx2=kx+hh-3;
      for(let k=0;k<rise;k++){ const z=kz+hh-3-k; if(z<kz-hh+2) break; S.box(sx2,y,z,sx2+1,y+k,z,B.DARK_WOOD); }
      S.box(sx2,y+wh-1,kz+hh-3-rise+1,sx2+1,y+wh+3,kz+hh-3-rise+8,B.AIR);
      void nh; }
    y+=wh+4;
  });
  // the great hall: tatami, black pillars, lanterns and the Shogun's dais
  const f=KG.floor;
  for(const p of [[-9,-9],[9,-9],[-9,9],[9,9]]) S.box(kx+p[0],f,kz+p[1],kx+p[0]+1,f+10,kz+p[1]+1,B.DARK_WOOD);
  for(const p of [[-9,-7],[9,-7],[-9,11],[9,11]]) S.set(kx+p[0],f+5,kz+p[1],B.GLOW);
  S.box(kx-6,f,kz-16,kx+6,f,kz-12,B.DARK_WOOD);
  S.box(kx-7,f+1,kz-17,kx+7,f+4,kz-17,function(x,y,z){ return (x+y)%2?B.GOLD:B.BANNER; });
  for(const s of [-8,8]){ S.box(kx+s,f+1,kz-15,kx+s,f+2,kz-15,B.DARK_WOOD); S.set(kx+s,f+3,kz-15,B.GLOW); }
  for(const s of [-14,-6,6,14]) S.box(kx+s,f+3,kz-17,kx+s,f+8,kz-17,B.BANNER);
  S.box(kx-2,f,kz+18,kx+2,f+5,kz+18,B.AIR);                                       // the hall door
  S.set(kx+5,f,kz-15,B.CHEST); S.set(kx,y-6,kz,B.CHEST); S.set(kx,y-8,kz+2,B.GLOW);
}

// ---------------- Stormwatch: a great fortress of towers and walls ----------------
function towerR(S,x,z,r,y0,y1,roofH,mat){                    // a round tower: hollow, floored, windowed, crenellated, with a slate cone
  if(!S.hit(x-r-2,z-r-2,x+r+2,z+r+2)) return;
  S.cyl(x,z,r,y0,y1,function(px2,py,pz){ const a=Math.atan2(pz-z,px2-x), ry=py-y0;
    if(ry%9>=4&&ry%9<=6&&Math.abs(Math.sin(a*2))<.12) return B.GLASS; return mat?mat(px2,py,pz):stoneMix(px2,py,pz); },2);
  const sr=Math.max(1.2,r-2.4), da=1.15/sr;
  for(let fy=y0+9;fy<y1;fy+=9) S.col(x,z,r-1.5,function(px2,pz,d){ const a=Math.atan2(pz-z,px2-x), dA=((a-(fy-y0)*da)%6.283+6.283)%6.283;
    if((dA<2.6/sr||dA>6.283-.6/sr)&&d>sr-1.6) return; S.setW(px2,fy,pz,B.PLANK,false); });
  for(let y=y0+1;y<=y1;y++){ const a=(y-y0)*da, sx2=Math.round(x+Math.cos(a)*sr), sz2=Math.round(z+Math.sin(a)*sr); S.set(sx2,y,sz2,B.CASTLE_STONE); }
  S.cyl(x,z,r,y1+1,y1+2,function(px2,py,pz){ return ((px2+pz)&1)?B.CASTLE_STONE:B.AIR; },1);
  S.cyl(x,z,r-1,y1+1,y1+1,B.CASTLE_STONE);
  S.cone(x,z,r+1,y1+3,roofH,B.SLATE);
  S.set(x,y1+3+roofH+1,z,B.GOLD);
}
function stampFortress(S){
  const C=CASTLE; if(!C) return;
  const cx=C.x, cz=C.z, g=C.h;
  if(!S.hit(cx-66,cz-66,cx+66,cz+66)) return;
  // a dry moat with a drawbridge
  S.ring(cx,cz,57,62,g-5,g,B.AIR); S.box(cx-4,g,cz+56,cx+4,g,cz+63,B.PLANK);
  for(const s of [-4,4]) S.box(cx+s,g+1,cz+56,cx+s,g+1,cz+63,B.STEEL);
  // the curtain wall: 22 high, a wall walk, merlons
  S.ring(cx,cz,50,54,g-3,g+20,stoneMix);
  S.ring(cx,cz,54,54,g+21,g+22,function(x,y,z){ const a=Math.abs(x-cx)===54?z-cz:x-cx; return ((a+60)%3===0)?B.AIR:B.CASTLE_STONE; });
  S.ring(cx,cz,50,50,g+21,g+21,B.CASTLE_STONE);
  S.ring(cx,cz,50,50,g+22,g+22,function(x,y,z){ const a=Math.abs(x-cx)===50?z-cz:x-cx; return ((a+60)%12===0)?B.GLOW:B.AIR; });
  for(const s of [-1,1]){                                                        // stairs up to the wall walk
    for(let k=0;k<20;k++){ S.box(cx+s*(30+k),g+1,cz-49,cx+s*(30+k),g+1+k,cz-47,B.CASTLE_STONE); }
  }
  // corner, side and gate towers
  for(const sx of [-1,1]) for(const sz of [-1,1]) towerR(S,cx+sx*52,cz+sz*52,10,g-3,g+32,18);
  towerR(S,cx-52,cz,7,g-3,g+28,13); towerR(S,cx+52,cz,7,g-3,g+28,13); towerR(S,cx,cz-52,7,g-3,g+28,13);
  towerR(S,cx-12,cz+52,8,g-3,g+30,14); towerR(S,cx+12,cz+52,8,g-3,g+30,14);
  // the gatehouse: arched passage, portcullis, windows and banners
  S.box(cx-12,g-3,cz+48,cx+12,g+26,cz+56,stoneMix);
  S.box(cx-12,g+27,cz+48,cx+12,g+28,cz+56,function(x,y,z){ return (Math.abs(z-cz-52)===4&&(x+z)%2===0)||(Math.abs(z-cz-52)<4)?B.AIR:B.CASTLE_STONE; });
  S.box(cx-4,g+1,cz+47,cx+4,g+11,cz+57,function(x,y,z){ const u=x-cx; return y<=g+11-Math.floor(u*u/6)?B.AIR:-1; });
  S.box(cx-4,g+9,cz+55,cx+4,g+11,cz+55,function(x,y,z){ return ((x-cx)%2===0&&y<=g+11-Math.floor((x-cx)*(x-cx)/6))?B.STEEL:-1; });
  for(const u of [-6,-2,2,6]) S.box(cx+u,g+15,cz+56,cx+u,g+18,cz+56,B.GLASS);
  for(const u of [-9,9]) S.box(cx+u,g+12,cz+57,cx+u,g+22,cz+57,B.BANNER);
  S.box(cx-4,g,cz+47,cx+4,g,cz+57,B.GRAVEL);
  // the inner ward: a second, taller wall with its own towers
  S.ring(cx,cz,28,31,g+1,g+27,stoneMix);
  S.ring(cx,cz,31,31,g+28,g+29,function(x,y,z){ const a=Math.abs(x-cx)===31?z-cz:x-cx; return ((a+60)%3===0)?B.AIR:B.CASTLE_STONE; });
  S.box(cx-3,g+1,cz+27,cx+3,g+9,cz+32,B.AIR);
  for(const sx of [-1,1]) for(const sz of [-1,1]) towerR(S,cx+sx*30,cz+sz*30,6,g+1,g+38,12);
  // the keep: 46 high, four corner turrets and a central spire nearly a hundred blocks up
  const kz=cz-6;
  S.box(cx-16,g+1,kz-16,cx+16,g+46,kz+16,function(x,y,z){
    const ex=Math.abs(x-cx)>=15, ez=Math.abs(z-kz)>=15;
    if(!ex&&!ez){ if(y===g+13||y===g+25||y===g+36) return B.PLANK; if(y===g+46) return B.CASTLE_STONE; return B.AIR; }
    const along=ex?z-kz:x-cx, fl=(y-g-1)%12;
    if((ex&&Math.abs(x-cx)===16)||(ez&&Math.abs(z-kz)===16)){ if(fl>=3&&fl<=8&&(along+60)%6<2&&!(ex&&ez)) return B.GLASS; }
    return stoneMix(x,y,z); });
  S.rectRing(cx,kz,16,16,1,g+47,g+48,function(x,y,z){ return ((x+z)&1)?B.AIR:B.CASTLE_STONE; });
  for(const sx of [-1,1]) for(const sz of [-1,1]) towerR(S,cx+sx*16,kz+sz*16,4,g+1,g+54,9);
  towerR(S,cx,kz,6,g+46,g+70,26);
  S.box(cx-2,g+1,kz+15,cx+2,g+7,kz+16,B.AIR);                                    // the great door
  // the great hall: pillars, a red carpet to the throne, long tables and chandeliers
  for(const z of [-10,-4,2,8]) for(const sx of [-1,1]) S.box(cx+sx*9,g+1,kz+z,cx+sx*9+sx,g+12,kz+z+1,B.CASTLE_STONE);
  S.box(cx-1,g,kz-12,cx+1,g,kz+15,B.BANNER);
  S.box(cx-4,g+1,kz-15,cx+4,g+1,kz-12,B.CASTLE_STONE);
  S.box(cx-1,g+2,kz-14,cx+1,g+2,kz-14,B.GOLD); S.box(cx-1,g+3,kz-15,cx+1,g+5,kz-15,B.GOLD); S.set(cx,g+6,kz-15,B.DIAMOND);
  S.box(cx-5,g+3,kz-15,cx-5,g+10,kz-15,B.BANNER); S.box(cx+5,g+3,kz-15,cx+5,g+10,kz-15,B.BANNER);
  for(const sx of [-5,5]) S.box(cx+sx,g+1,kz-8,cx+sx,g+1,kz+8,B.PLANK);
  for(const z of [-6,2,10]){ S.set(cx,g+12,kz+z,B.STEEL); S.box(cx-1,g+11,kz+z,cx+1,g+11,kz+z,B.GLOW); }
  S.set(cx+3,g+2,kz-14,B.CHEST); S.set(cx,g+72,kz,B.CHEST);
  for(let fl=0;fl<3;fl++){                                                       // stairs up through the floors
    const y0=g+1+fl*12, z0=kz+12-(fl%2)*20, dir=fl%2?1:-1;
    for(let k=0;k<12;k++) S.box(cx+12,y0,z0+dir*k,cx+13,y0+k,z0+dir*k,B.CASTLE_STONE);
    S.box(cx+12,y0+12,z0+dir*7,cx+13,y0+12,z0+dir*11,B.AIR);
  }
  // the outer ward: barracks, stables, a smithy and a well
  S.box(cx-46,g+1,cz-20,cx-36,g+8,cz+20,function(x,y,z){ const e=x===cx-46||x===cx-36||Math.abs(z-cz)===20; return e?(y===g+4&&(z%4===0)?B.GLASS:B.BRICK):B.AIR; });
  for(let k=0;k<6;k++) S.box(cx-47+k,g+9+k,cz-21,cx-35-k,g+9+k,cz+21,B.SLATE);
  S.box(cx-36,g+1,cz-2,cx-36,g+3,cz+1,B.AIR);
  S.box(cx+36,g+1,cz-20,cx+46,g+7,cz+20,function(x,y,z){ const e=x===cx+46||Math.abs(z-cz)===20; return e?B.PLANK:(x===cx+36&&(z-cz)%5===0?B.LOG:B.AIR); });
  for(let k=0;k<6;k++) S.box(cx+35+k,g+8+k,cz-21,cx+47-k,g+8+k,cz+21,B.SLATE);
  S.cyl(cx-38,cz+38,2,g+1,g+2,B.COBBLE,1); S.cyl(cx-38,cz+38,1,g-3,g,B.WATER);
  S.box(cx+34,g+1,cz+34,cx+42,g+6,cz+42,function(x,y,z){ const e=x===cx+34||x===cx+42||z===cz+34||z===cz+42; return e?B.BRICK:(y===g+1&&x===cx+38&&z===cz+38?B.GLOW:B.AIR); });
  S.box(cx+34,g+1,cz+37,cx+34,g+3,cz+39,B.AIR);
  for(let k=0;k<5;k++) S.box(cx+33+k,g+7+k,cz+33,cx+43-k,g+7+k,cz+43,B.SLATE);
}
