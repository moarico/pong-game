'use strict';
/* ====== BIG BUILDS: the air base, an aircraft carrier, the harbour, two great castles and the volcano's secret halls ======
   every shape is clipped to the 16x16 chunk being generated, so even a 130 m fortress costs little per chunk */
function mkStamp(x0,z0,setW){
  const X1=x0+CH-1, Z1=z0+CH-1, S={x0:x0,z0:z0,X1:X1,Z1:Z1,setW:setW,lavaSp:null};
  S.hit=function(xa,za,xb,zb){ return !(Math.max(xa,xb)<x0||Math.min(xa,xb)>X1||Math.max(za,zb)<z0||Math.min(za,zb)>Z1); };
  S.set=function(x,y,z,b){ if(x>=x0&&x<=X1&&z>=z0&&z<=Z1) setW(x,y,z,b,false); };
  S.box=function(xa,ya,za,xb,yb,zb,b,soft){
    if(xa>xb){ const t=xa; xa=xb; xb=t; } if(za>zb){ const t=za; za=zb; zb=t; } if(ya>yb){ const t=ya; ya=yb; yb=t; }
    const lx0=Math.max(xa,x0), lx1=Math.min(xb,X1), lz0=Math.max(za,z0), lz1=Math.min(zb,Z1);
    if(lx0>lx1||lz0>lz1) return;
    const fn=typeof b==='function';
    for(let x=lx0;x<=lx1;x++)for(let z=lz0;z<=lz1;z++)for(let y=ya;y<=yb;y++){ const v=fn?b(x,y,z):b; if(v>=0) setW(x,y,z,v,soft); }
  };
  S.ring=function(cx,cz,h0,h1,ya,yb,b){                    // square ring: half-sizes h0..h1 inclusive
    S.box(cx-h1,ya,cz-h1,cx+h1,yb,cz-h0,b); S.box(cx-h1,ya,cz+h0,cx+h1,yb,cz+h1,b);
    S.box(cx-h1,ya,cz-h0+1,cx-h0,yb,cz+h0-1,b); S.box(cx+h0,ya,cz-h0+1,cx+h1,yb,cz+h0-1,b);
  };
  S.rectRing=function(cx,cz,hx,hz,t,ya,yb,b){               // rectangular ring t thick with outer half-sizes hx,hz
    S.box(cx-hx,ya,cz-hz,cx+hx,yb,cz-hz+t-1,b); S.box(cx-hx,ya,cz+hz-t+1,cx+hx,yb,cz+hz,b);
    S.box(cx-hx,ya,cz-hz+t,cx-hx+t-1,yb,cz+hz-t,b); S.box(cx+hx-t+1,ya,cz-hz+t,cx+hx,yb,cz+hz-t,b);
  };
  S.col=function(cx,cz,r,fn){                               // every column within r of (cx,cz)
    const lx0=Math.max(Math.floor(cx-r),x0), lx1=Math.min(Math.ceil(cx+r),X1), lz0=Math.max(Math.floor(cz-r),z0), lz1=Math.min(Math.ceil(cz+r),Z1);
    for(let x=lx0;x<=lx1;x++)for(let z=lz0;z<=lz1;z++){ const d=Math.hypot(x-cx,z-cz); if(d<=r) fn(x,z,d); }
  };
  S.cyl=function(cx,cz,r,ya,yb,b,wall){
    const fn=typeof b==='function';
    S.col(cx,cz,r+.45,function(x,z,d){ if(wall&&d<r+.45-wall) return; for(let y=ya;y<=yb;y++){ const v=fn?b(x,y,z):b; if(v>=0) setW(x,y,z,v,false); } });
  };
  S.cone=function(cx,cz,r,y0,h,b){                          // a pointed roof: a shell two blocks thick
    S.col(cx,cz,r+.45,function(x,z,d){ const top=y0+Math.round(h*(1-d/(r+.45))); for(let y=Math.max(y0,top-2);y<=top;y++) setW(x,y,z,b,false); });
  };
  S.ell=function(cx,cy,cz,rx,ry,rz,fn){                     // fn(x,y,z,q) inside the ellipsoid, q = squared normalised radius
    const lx0=Math.max(Math.floor(cx-rx),x0), lx1=Math.min(Math.ceil(cx+rx),X1), lz0=Math.max(Math.floor(cz-rz),z0), lz1=Math.min(Math.ceil(cz+rz),Z1);
    for(let x=lx0;x<=lx1;x++)for(let z=lz0;z<=lz1;z++){ const qx=(x-cx)/rx, qz=(z-cz)/rz, q=qx*qx+qz*qz; if(q>1) continue;
      const yh=ry*Math.sqrt(1-q); for(let y=Math.ceil(cy-yh);y<=Math.floor(cy+yh);y++){ const qy=(y-cy)/ry; fn(x,y,z,q+qy*qy); } }
  };
  S.lava=function(x,y,z){ if(x<x0||x>X1||z<z0||z>Z1) return; setW(x,y,z,B.LAVA,false); (S.lavaSp||(S.lavaSp=[])).push([x,y,z]); };
  return S;
}
const stoneMix=function(x,y,z){ const r=hash3(x,y,z); return r<.6?B.CASTLE_STONE:(r<.84?B.COBBLE:B.MOSSY); };

// ---------------- the air base ----------------
function stampAirbase(S){
  const A=AIRBASE, cx=A.x, cz=A.z, g=A.h;
  if(!S.hit(cx-172,cz-102,cx+172,cz+18)) return;
  S.box(cx-162,g+1,cz-99,cx+162,g+24,cz+15,B.AIR);          // nothing grows on an air base
  S.box(cx-150,g,cz-10,cx+150,g,cz+10,function(x,y,z){ const u=x-cx, v=z-cz, au=Math.abs(u), av=Math.abs(v);
    if(av===9&&au<=148) return B.RUNWAY_LINE;                                   // edge stripes
    if(av<=7&&au>=136&&au<=146&&(v+12)%3!==0) return B.RUNWAY_LINE;            // threshold bars
    if(av===0&&au<=126&&((u+210)%14)<8) return B.RUNWAY_LINE;                   // dashed centre line
    if(av>=3&&av<=6&&au>=108&&au<=118) return B.RUNWAY_LINE;                   // touchdown zone
    return B.ASPHALT; });
  for(let u=-150;u<=150;u+=15){ S.set(cx+u,g,cz-11,B.GLOW); S.set(cx+u,g,cz+11,B.GLOW); }   // edge lights
  for(const s of [-1,1]) for(let k=0;k<4;k++) S.set(cx+s*(155+k*4),g,cz,B.GLOW);            // approach lights
  for(const tu of [-70,70]){ S.box(cx+tu-6,g,cz-25,cx+tu+6,g,cz-11,B.ASPHALT); S.box(cx+tu,g,cz-25,cx+tu,g,cz-11,B.DECK_LINE); }
  S.box(cx-124,g,cz-62,cx+124,g,cz-26,B.CONCRETE);                                            // the apron
  for(let i=0;i<8;i++){ const u=-105+i*30; S.box(cx+u,g,cz-44,cx+u,g,cz-30,B.DECK_LINE); S.box(cx+u-4,g,cz-45,cx+u+4,g,cz-45,B.DECK_LINE); }
  for(const hu of [-80,0,80]) stampHangar(S,cx+hu,cz-63,g);
  stampControlTower(S,cx+140,cz-46,g);
  for(const t of [[-146,-52],[-146,-34]]){ S.cyl(cx+t[0],cz+t[1],5,g+1,g+9,B.CONCRETE); S.cyl(cx+t[0],cz+t[1],5,g+10,g+10,B.STEEL); }
  S.box(cx-134,g+1,cz-88,cx-130,g+8,cz-84,B.CONCRETE);                                        // radar plinth
  // the road down to the harbour
  const p=NAVY.pier, ex=Math.max(cx-150,Math.min(cx+150,p.x)), ez=Math.max(cz-90,Math.min(cz+12,p.z));
  const L=Math.hypot(p.x-ex,p.z-ez);
  if(L>2&&S.hit(Math.min(ex,p.x)-4,Math.min(ez,p.z)-4,Math.max(ex,p.x)+4,Math.max(ez,p.z)+4)){
    const ux=(p.x-ex)/L, uz=(p.z-ez)/L;
    for(let x=S.x0;x<=S.X1;x++)for(let z=S.z0;z<=S.Z1;z++){
      const t=(x-ex)*ux+(z-ez)*uz; if(t<0||t>L) continue;
      const off=Math.abs((x-ex)*uz-(z-ez)*ux); if(off>3) continue;
      const h=heightAt(x,z); if(h<SEA) continue;
      S.setW(x,h,z,off>2.4?B.CONCRETE:B.ASPHALT,false);
      for(let y=h+1;y<=h+5;y++) S.setW(x,y,z,B.AIR,false);
    }
  }
}
function stampHangar(S,hx,hz,g){                            // an arched hangar, open to the south, 36 wide and 32 deep
  const R=18, D=32;
  if(!S.hit(hx-R-1,hz-D-1,hx+R+1,hz+1)) return;
  S.box(hx-R,g,hz-D,hx+R,g,hz,B.CONCRETE);
  for(let u=-R;u<=R;u++){
    const yo=Math.round(Math.sqrt(Math.max(0,R*R-u*u))*.9), ri=R-1.3, yi=Math.abs(u)<ri?Math.round(Math.sqrt(ri*ri-u*u)*.9):0;
    S.box(hx+u,g+1+yi,hz-D,hx+u,g+1+yo,hz,B.STEEL);
    S.box(hx+u,g+1,hz-D,hx+u,g+yo,hz-D,B.STEEL);
    if(Math.abs(u)<R-3&&(u+40)%8===0) for(let w=hz-D+5;w<=hz-3;w+=9) S.set(hx+u,g+yi,w,B.GLOW);
  }
  for(const s of [-1,1]) S.box(hx+s*R,g+1,hz-1,hx+s*R,g+3,hz,B.CONCRETE);
}
function stampControlTower(S,x,z,g){
  if(!S.hit(x-8,z-8,x+8,z+8)) return;
  S.box(x-4,g+1,z-4,x+4,g+22,z+4,B.CONCRETE); S.box(x-3,g+1,z-3,x+3,g+21,z+3,B.AIR);
  const ring=[[-3,-3],[-1,-3],[1,-3],[3,-3],[3,-1],[3,1],[3,3],[1,3],[-1,3],[-3,3],[-3,1],[-3,-1]];
  for(let k=0;k<21;k++){ const r=ring[k%12]; S.box(x+r[0],g+1,z+r[1],x+r[0],g+1+k,z+r[1],B.CONCRETE); }
  S.box(x-1,g+1,z+4,x,g+2,z+4,B.AIR);
  S.box(x-6,g+22,z-6,x+6,g+22,z+6,B.CONCRETE); S.box(x-2,g+22,z+1,x,g+22,z+3,B.AIR);
  S.box(x-6,g+23,z-6,x+6,g+27,z+6,B.GLASS); S.box(x-5,g+23,z-5,x+5,g+27,z+5,B.AIR);
  S.box(x-7,g+28,z-7,x+7,g+28,z+7,B.STEEL); S.box(x,g+29,z,x,g+36,z,B.STEEL); S.set(x,g+37,z,B.GLOW);
  S.set(x+4,g+23,z-4,B.CHEST);
}

// ---------------- the aircraft carrier ----------------
// local frame: u runs stern (-) to bow (+), v runs port (-) to starboard (+)
function carrierLocal(x,z){ const c=CARRIER; return c.axis==='x'?[x-c.x,z-c.z]:[z-c.z,x-c.x]; }
function carrierWorld(u,v){ const c=CARRIER; return c.axis==='x'?[c.x+u,c.z+v]:[c.x+v,c.z+u]; }
function carrierHullW(u){ if(u<-100||u>104) return -1; if(u>56) return 14*Math.sqrt(Math.max(0,(104-u)/48)); return 14; }
function carrierDeck(u,v){
  if(u<-103||u>108) return false;
  let w=20; if(u>78) w=Math.max(3,20*(108-u)/30);
  const port=(u>-94&&u<24)?w+7*smooth(clamp01((u+94)/28))*smooth(clamp01((24-u)/22)):w;
  return v>=-port&&v<=w;
}
const CV={keel:SEA-9, hangar0:SEA+3, hangar1:SEA+12, deck:SEA+14};
function stampCarrier(S){
  const c=CARRIER, e=c.axis==='x'?[112,30]:[30,112];
  if(!S.hit(c.x-e[0],c.z-e[1],c.x+e[0],c.z+e[1])) return;
  for(let x=S.x0;x<=S.X1;x++)for(let z=S.z0;z<=S.Z1;z++){
    const uv=carrierLocal(x,z), u=uv[0], v=uv[1], av=Math.abs(v), hw=carrierHullW(u);
    if(hw>=0&&av<=hw){
      for(let y=CV.keel;y<=CV.deck-1;y++){
        if(y<SEA-3&&av>hw-(SEA-3-y)*1.4) continue;                    // a rounded bilge
        let b=y<SEA?B.HULL_RED:B.STEEL;
        if(y>=CV.hangar0&&y<=CV.hangar1&&av<hw-1.5&&u>-86&&u<50) b=B.AIR;  // the hangar deck
        if(y>=CV.hangar0&&y<=CV.hangar1-1&&v>hw-2.5&&u>-34&&u<-14) b=B.AIR;  // the side elevator bay
        if(b!==B.AIR&&y===CV.hangar1&&av<hw-1.5&&u>-86&&u<50&&(Math.round(u)+400)%12===0&&(Math.round(v)+40)%8===0) b=B.GLOW;
        S.setW(x,y,z,b,false);
      }
      if(u>-86&&u<50&&av<hw-1.5) S.setW(x,CV.hangar0-1,z,B.STEEL,false);
    }
    if(carrierDeck(u,v)){
      S.setW(x,CV.deck-1,z,B.STEEL,false);
      let b=B.DECK;
      const ln=-7-(u+60)*.2;                                             // the angled landing deck
      if(u>-100&&u<34&&Math.abs(v-ln)<.55&&((Math.round(u)+300)%10)<6) b=B.RUNWAY_LINE;
      if(u>-100&&u<34&&(Math.abs(v-ln-11)<.55||Math.abs(v-ln+11)<.55)) b=B.RUNWAY_LINE;
      if(u>36&&u<104&&(Math.abs(v+5)<.55||Math.abs(v-5)<.55)) b=B.DECK_LINE;   // two bow catapults
      if((Math.round(u)+400)%14===0&&!carrierDeck(u,v+1.2)) b=B.GLOW;    // deck-edge lights
      S.setW(x,CV.deck,z,b,false);
    }
    // the island: bridge, funnel and mast on the starboard side
    if(v>=11&&v<=18&&u>=-36&&u<=2){
      const edge=v===11||v===18||u===-36||u===2;
      for(let y=CV.deck+1;y<=CV.deck+16;y++){
        let b=B.STEEL;
        if(!edge&&y>=CV.deck+12&&y<=CV.deck+14) b=B.AIR;
        else if(edge&&(y===CV.deck+12||y===CV.deck+13||y===CV.deck+7)) b=B.GLASS;
        S.setW(x,y,z,b,false);
      }
      if(u>=-28&&u<=-20&&v>=12&&v<=17) for(let y=CV.deck+17;y<=CV.deck+21;y++) S.setW(x,y,z,B.SLATE,false);
      if(Math.round(u)===-12&&Math.round(v)===14){ for(let y=CV.deck+17;y<=CV.deck+32;y++) S.setW(x,y,z,B.STEEL,false); S.setW(x,CV.deck+33,z,B.GLOW,false); }
      if(Math.abs(u+12)<=4&&Math.round(v)===14) S.setW(x,CV.deck+28,z,B.STEEL,false);
    }
    // the stern boarding platform and a stair shaft up to the flight deck
    if(u>=-108&&u<=-101&&av<=6) S.setW(x,SEA,z,B.STEEL,false);
    if(u>=-101&&u<=-96&&av<=2) for(let y=SEA+1;y<=SEA+3;y++) S.setW(x,y,z,B.AIR,false);
    if(u>=-96&&u<=-90&&av<=3) for(let y=SEA+1;y<=CV.deck;y++) S.setW(x,y,z,B.AIR,false);
  }
  const ring=[[-95,-2],[-94,-2],[-93,-2],[-92,-2],[-91,-2],[-91,-1],[-91,0],[-91,1],[-91,2],[-92,2],[-93,2],[-94,2],[-95,2],[-95,1],[-95,0],[-95,-1]];
  for(let k=0;k<CV.deck-SEA;k++){ const r=ring[k%16], w=carrierWorld(r[0],r[1]); S.box(w[0],SEA+1,w[1],w[0],SEA+1+k,w[1],B.STEEL); }
}

// ---------------- the harbour pier ----------------
function stampPier(S){
  const p=NAVY.pier, sx=NAVY.sx, sz=NAVY.sz, L=p.len;
  const ax=sx!==0, x1=p.x+sx*L, z1=p.z+sz*L;
  if(!S.hit(Math.min(p.x,x1)-10,Math.min(p.z,z1)-10,Math.max(p.x,x1)+10,Math.max(p.z,z1)+10)) return;
  for(let k=-4;k<=L;k++){
    const half=k>L-8?8:3;
    for(let w=-half;w<=half;w++){
      const x=ax?p.x+sx*k:p.x+w, z=ax?p.z+w:p.z+sz*k;
      if(x<S.x0||x>S.X1||z<S.z0||z>S.Z1) continue;
      const h=heightAt(x,z);
      if(h>SEA+1) continue;
      S.setW(x,SEA+1,z,B.PLANK,false);
      for(let y=SEA+2;y<=SEA+5;y++) S.setW(x,y,z,B.AIR,false);
      if(Math.abs(w)===half&&(k%6===0)){ for(let y=Math.max(h,SEA-12);y<=SEA+2;y++) S.setW(x,y,z,B.DARK_WOOD,false); if(k%12===0) S.setW(x,SEA+3,z,B.GLOW,false); }
    }
  }
  // the harbour office on the beach
  const bx=p.x-sx*10, bz=p.z-sz*10, g=heightAt(bx,bz);
  if(g>SEA&&S.hit(bx-8,bz-8,bx+8,bz+8)){
    S.box(bx-6,g-2,bz-6,bx+6,g,bz+6,B.CONCRETE);
    S.box(bx-6,g+1,bz-6,bx+6,g+6,bz+6,function(x,y,z){ const e=Math.abs(x-bx)===6||Math.abs(z-bz)===6; return e?((y===g+3||y===g+4)&&(x+z)%3===0?B.GLASS:B.CONCRETE):B.AIR; });
    S.box(bx-7,g+7,bz-7,bx+7,g+7,bz+7,B.STEEL); S.box(bx-1,g+1,bz+6,bx,g+2,bz+6,B.AIR); S.box(bx-1,g+1,bz-6,bx,g+2,bz-6,B.AIR);
    S.set(bx,g+6,bz,B.GLOW); S.set(bx+4,g+1,bz-4,B.CHEST);
  }
}
