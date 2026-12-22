'use strict';
/* ============================== TEXTURE ATLAS ============================== */
// every tile is painted into this canvas (hotbar icons and held blocks read it), then copied
// into WebGL2 texture arrays with mipmaps, normal maps and a material map for the world
const COLS=8, ROWS=12, TP=16, NTILES=COLS*ROWS;
const atlas=document.createElement('canvas');
atlas.width=COLS*TP; atlas.height=ROWS*TP;
const actx=atlas.getContext('2d');

let seed=1337;
function rnd(){ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; }
function tileXY(i){ return [(i%COLS)*TP, Math.floor(i/COLS)*TP]; }
function px(ox,oy,x,y,c){ if(!actx)return; if(x<0||y<0||x>15||y>15) return; actx.fillStyle=c; actx.fillRect(ox+x,oy+y,1,1); }
function shade(hex,f){ const r=Math.min(255,Math.max(0,Math.round(((hex>>16)&255)*f))),
  g=Math.min(255,Math.max(0,Math.round(((hex>>8)&255)*f))), b=Math.min(255,Math.max(0,Math.round((hex&255)*f)));
  return 'rgb('+r+','+g+','+b+')'; }
function fillNoise(i,hex,lo,hi){ const [ox,oy]=tileXY(i); for(let y=0;y<16;y++)for(let x=0;x<16;x++) px(ox,oy,x,y,shade(hex,lo+rnd()*(hi-lo))); }
function pick(arr){ return arr[Math.floor(rnd()*arr.length)]; }
function clearTile(i){ const [ox,oy]=tileXY(i); actx.clearRect(ox,oy,16,16); }

function paintAtlas(){
  if(!actx) return;
  seed=1337;
  (function(){ const [ox,oy]=tileXY(0);                                  // grass top: clumpy, lush
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const n=rnd();
      px(ox,oy,x,y,shade(n<.2?0x4a8a2c:(n>.84?0x78ba48:0x5e9f39),.86+rnd()*.2)); }
    for(let i=0;i<16;i++){ const x=Math.floor(rnd()*16), y=Math.floor(rnd()*15);
      px(ox,oy,x,y,shade(0x8ccd58,.9+rnd()*.15)); px(ox,oy,x,y+1,shade(0x417a26,.95)); } })();
  (function(){ fillNoise(2,0x7b5638,.76,1.1); const [ox,oy]=tileXY(2);    // dirt with pebbles
    for(let i=0;i<16;i++){ const x=Math.floor(rnd()*16), y=Math.floor(rnd()*16);
      px(ox,oy,x,y,shade(rnd()<.5?0x9a7552:0x553823,.9+rnd()*.2)); } })();
  (function(){ const [ox,oy]=tileXY(1); actx.drawImage(atlas,2*TP,0,16,16,ox,oy,16,16);   // grass side
    for(let x=0;x<16;x++){ let d=2+Math.floor(rnd()*3); if(rnd()<.25) d+=2;
      for(let y=0;y<d;y++) px(ox,oy,x,y,shade(rnd()<.2?0x4a8a2c:0x5e9f39,.84+rnd()*.24)); } })();
  (function(){ fillNoise(3,0x858585,.8,1.06); const [ox,oy]=tileXY(3);    // stone with veins
    for(let i=0;i<7;i++){ const x=Math.floor(rnd()*14), y=Math.floor(rnd()*16), l=2+Math.floor(rnd()*3);
      for(let k=0;k<l;k++) px(ox,oy,x+k,y+(k===l-1&&rnd()<.5?1:0),shade(0x666666,.9+rnd()*.15)); }
    for(let i=0;i<9;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0x9e9e9e,.95+rnd()*.1)); })();
  (function(){ fillNoise(4,0xdccf9a,.9,1.05); const [ox,oy]=tileXY(4);    // sand grains
    for(let i=0;i<20;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(rnd()<.5?0xc4b37c:0xeee2b2,.95+rnd()*.1)); })();
  (function(){ fillNoise(5,0x3b6fd1,.85,1.0); const [ox,oy]=tileXY(5);    // water (icon only)
    for(let i=0;i<5;i++){ const y=2+i*3; for(let x=0;x<16;x++) if((x+i)%5<3) px(ox,oy,x,y,shade(0x6fa0e8,.95+rnd()*.15)); } })();
  (function(){ const [ox,oy]=tileXY(6);                                  // oak bark with grooves
    for(let x=0;x<16;x++){ const groove=(x%4===1)||(x%5===3);
      for(let y=0;y<16;y++){ const w=groove&&rnd()>.12;
        px(ox,oy,x,y,shade(w?0x47301a:(rnd()<.12?0x86603a:0x6a4b2c),.85+rnd()*.22)); } } })();
  (function(){ fillNoise(7,0xa8854e,.9,1.05); const [ox,oy]=tileXY(7);    // log top rings
    for(let r=2;r<8;r+=2) for(let a=0;a<40;a++){ const x=8+Math.round(Math.cos(a/40*6.28)*r), y=8+Math.round(Math.sin(a/40*6.28)*r);
      if(x>=0&&x<16&&y>=0&&y<16) px(ox,oy,x,y,shade(0x6b4a2a,.9+rnd()*.2)); } })();
  function leaves(i,pal,holes){ const [ox,oy]=tileXY(i); clearTile(i);
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ if(rnd()<holes) continue;
      const c=pick(pal), hi=((x*7+y*3)%9===0)?1.18:1; px(ox,oy,x,y,shade(c,(.82+rnd()*.3)*hi)); } }
  leaves(8,[0x3d7a29,0x2f6420,0x4f8f33,0x27561b],.17);                    // oak leaves
  (function(){ fillNoise(9,0xb08850,.9,1.06); const [ox,oy]=tileXY(9);    // planks
    for(let y=3;y<16;y+=4) for(let x=0;x<16;x++) px(ox,oy,x,y,shade(0x7a5a32,.9));
    px(ox,oy,4,1,shade(0x7a5a32,.9)); px(ox,oy,12,5,shade(0x7a5a32,.9)); px(ox,oy,2,9,shade(0x7a5a32,.9)); px(ox,oy,10,13,shade(0x7a5a32,.9)); })();
  (function(){ const [ox,oy]=tileXY(10);                                 // cobble: rounded stones in mortar
    for(let y=0;y<16;y++)for(let x=0;x<16;x++) px(ox,oy,x,y,shade(0x585858,.85+rnd()*.2));
    for(let s=0;s<11;s++){ const cx=rnd()*16, cy=rnd()*16, r=1.8+rnd()*2, base=.82+rnd()*.3;
      for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){ const d=Math.hypot(x,y); if(d>r) continue;
        const tx=((Math.round(cx+x))%16+16)%16, ty=((Math.round(cy+y))%16+16)%16;
        const lit=(x+y<-1)?1.15:((x+y>1)?.85:1);
        px(ox,oy,tx,ty,shade(0x8c8c8c,base*lit*(.92+rnd()*.12))); } } })();
  (function(){ const [ox,oy]=tileXY(11); actx.clearRect(ox,oy,16,16);    // glass
    for(let i=0;i<16;i++){ px(ox,oy,i,0,'#dff2ff'); px(ox,oy,i,15,'#dff2ff'); px(ox,oy,0,i,'#dff2ff'); px(ox,oy,15,i,'#dff2ff'); }
    for(let i=2;i<9;i++) px(ox,oy,i,11-i,'rgba(255,255,255,0.85)'); })();
  (function(){ fillNoise(12,0xa04a3c,.85,1.05); const [ox,oy]=tileXY(12); // bricks
    for(let y=0;y<16;y+=4) for(let x=0;x<16;x++) px(ox,oy,x,y,shade(0xd8d0c8,.9+rnd()*.1));
    for(let y=0;y<16;y+=4){ const off=(y/4)%2?2:9; for(let yy=y;yy<y+4&&yy<16;yy++){ px(ox,oy,off,yy,shade(0xd8d0c8,.95)); px(ox,oy,(off+7)%16,yy,shade(0xd8d0c8,.95)); } } })();
  (function(){ fillNoise(13,0xf2f7fc,.93,1.02); const [ox,oy]=tileXY(13); // snow top
    for(let i=0;i<10;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0xd5e2f0,.97)); })();
  fillNoise(14,0x383838,.6,1.25);                                         // bedrock
  function ore(i,hex){ const [ox,oy]=tileXY(i); actx.drawImage(atlas,3*TP,0,16,16,ox,oy,16,16);
    for(let c=0;c<5;c++){ const cx=2+Math.floor(rnd()*12), cy=2+Math.floor(rnd()*12);
      px(ox,oy,cx,cy,shade(hex,1)); px(ox,oy,cx+1,cy,shade(hex,.85)); px(ox,oy,cx,cy+1,shade(hex,1.1)); } }
  ore(15,0x2b2b2b); ore(16,0xc89e7a); ore(17,0x5fe3e0);
  (function(){ fillNoise(19,0xf0c93c,.85,1.08); const [ox,oy]=tileXY(19); // gold block
    for(let i=0;i<7;i++){ const x=1+Math.floor(rnd()*14), y=1+Math.floor(rnd()*14);
      px(ox,oy,x,y,'#fff3b0'); px(ox,oy,x+1,y,shade(0xb8922a,1)); }
    for(let i=0;i<16;i++){ px(ox,oy,i,0,shade(0xb8922a,1)); px(ox,oy,i,15,shade(0xb8922a,.9)); } })();
  (function(){ fillNoise(21,0xc4352b,.9,1.06); const [ox,oy]=tileXY(21); // TNT side
    for(let x=0;x<16;x++){ px(ox,oy,x,6,'#f0efe8'); px(ox,oy,x,7,'#f0efe8'); px(ox,oy,x,8,'#d8d4c4'); }
    for(let i=0;i<4;i++) px(ox,oy,3+i*3,7,'#2b2b2b'); })();
  (function(){ fillNoise(22,0xd9463a,.9,1.06); const [ox,oy]=tileXY(22); // TNT top
    for(let i=0;i<16;i++){ px(ox,oy,i,0,'#8d2a22'); px(ox,oy,0,i,'#8d2a22'); }
    px(ox,oy,8,7,'#2b2b2b'); px(ox,oy,8,6,'#2b2b2b'); px(ox,oy,7,5,'#e8d24a'); })();
  (function(){ fillNoise(23,0x8d1f18,.85,1.05); const [ox,oy]=tileXY(23); // TNT x100 side
    for(let x=0;x<16;x++){ px(ox,oy,x,5,'#ffe27a'); px(ox,oy,x,6,'#f0efe8'); px(ox,oy,x,10,'#f0efe8'); px(ox,oy,x,11,'#ffe27a'); }
    for(let i=0;i<5;i++){ px(ox,oy,2+i*3,8,'#2b2b2b'); px(ox,oy,3+i*3,8,'#2b2b2b'); } })();
  (function(){ fillNoise(24,0x2f3338,.8,1.12); const [ox,oy]=tileXY(24); // nuke casing
    for(let i=0;i<16;i++){ px(ox,oy,i,0,'#e8c020'); px(ox,oy,i,15,'#e8c020'); }
    for(let y=3;y<13;y++)for(let x=3;x<13;x++){
      const dd=Math.abs(x-8)+Math.abs(y-8);
      px(ox,oy,x,y, dd<2?'#f2d43c':(dd<5?'#1a1a1a':'#2f3338'));
    } })();
  (function(){ fillNoise(20,0xe0d6a8,.9,1.04); const [ox,oy]=tileXY(20); // sandstone
    for(let y=4;y<16;y+=5) for(let x=0;x<16;x++) px(ox,oy,x,y,shade(0xb8ad7e,.95+rnd()*.1));
    for(let i=0;i<10;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0xc7bc8d,.95)); })();
  (function(){ const [ox,oy]=tileXY(18); actx.drawImage(atlas,2*TP,0,16,16,ox,oy,16,16); // snowy side
    for(let x=0;x<16;x++){ const d=3+(x*5%3); for(let y=0;y<d;y++) px(ox,oy,x,y,shade(0xf4fbff,.92+rnd()*.08)); } })();
  (function(){ const [ox,oy]=tileXY(25); clearTile(25);                  // tall grass blades
    for(let b=0;b<11;b++){ const x0=1+rnd()*14, h=6+Math.floor(rnd()*10), lean=(rnd()-.5)*.6;
      for(let k=0;k<h;k++){ const t=k/h, x=Math.round(x0+lean*k);
        px(ox,oy,x,15-k,shade(t<.5?0x3f7a26:(t<.8?0x5fa23a:0x8acb56),.85+rnd()*.25)); } } })();
  function flower(i,petal,center,ring){ const [ox,oy]=tileXY(i); clearTile(i);
    for(let y=7;y<16;y++){ px(ox,oy,7,y,shade(0x3f7a26,.9+rnd()*.2)); }
    px(ox,oy,6,12,shade(0x4f8f33,1)); px(ox,oy,5,11,shade(0x4f8f33,.9)); px(ox,oy,8,10,shade(0x4f8f33,1)); px(ox,oy,9,9,shade(0x4f8f33,.9));
    for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){ const d=Math.hypot(x,y);
      if(ring?(d>1.3&&d<3.2):(d<2.6)) px(ox,oy,7+x,4+y,shade(petal,.85+rnd()*.25)); }
    px(ox,oy,7,4,center); px(ox,oy,8,4,center); px(ox,oy,7,5,center); }
  flower(26,0xd42a1e,'#2a1a10',false);                                    // poppy
  flower(27,0xf5d23a,'#e0a414',false);                                    // dandelion
  flower(28,0xf4f4ee,'#f0c020',true);                                     // oxeye daisy
  (function(){ fillNoise(29,0xe2ddd0,.9,1.05); const [ox,oy]=tileXY(29);  // birch bark
    for(let i=0;i<9;i++){ const x=Math.floor(rnd()*14), y=Math.floor(rnd()*16), l=2+Math.floor(rnd()*3);
      for(let k=0;k<l;k++) px(ox,oy,x+k,y,shade(0x2b2b2b,.9+rnd()*.3)); }
    for(let i=0;i<10;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0xb5b0a3,1)); })();
  leaves(30,[0x6a9a3a,0x80b048,0x5a8a30,0x94c25a],.18);                   // birch leaves
  (function(){ const [ox,oy]=tileXY(31);                                 // spruce bark
    for(let x=0;x<16;x++){ const groove=(x%3===1);
      for(let y=0;y<16;y++) px(ox,oy,x,y,shade(groove?0x2a1c0f:(rnd()<.15?0x553b22:0x3f2b18),.85+rnd()*.25)); } })();
  leaves(32,[0x284a2a,0x1f3d22,0x335c34,0x17321a],.14);                   // spruce needles
  (function(){ fillNoise(33,0x7d7873,.8,1.05); const [ox,oy]=tileXY(33);  // gravel pebbles
    for(let i=0;i<24;i++){ const x=Math.floor(rnd()*15), y=Math.floor(rnd()*15), c=pick([0x9a948d,0x5f5a55,0x8a7a6a,0xb0aaa2]);
      px(ox,oy,x,y,shade(c,1)); px(ox,oy,x+1,y,shade(c,.9)); px(ox,oy,x,y+1,shade(c,.8)); } })();
  (function(){ fillNoise(34,0xd85a10,.85,1.1); const [ox,oy]=tileXY(34);  // lava (icon)
    for(let i=0;i<8;i++){ const x=Math.floor(rnd()*14), y=Math.floor(rnd()*14);
      px(ox,oy,x,y,'#ffd040'); px(ox,oy,x+1,y,'#ffb020'); px(ox,oy,x,y+1,'#ffa018'); }
    for(let i=0;i<8;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),'#7a1404'); })();
  (function(){ fillNoise(39,0xd99a3a,.75,1.15); const [ox,oy]=tileXY(39);  // glowstone
    for(let i=0;i<14;i++){ const x=Math.floor(rnd()*15), y=Math.floor(rnd()*15); px(ox,oy,x,y,'#fff2a8'); px(ox,oy,x+1,y,'#ffd86a'); px(ox,oy,x,y+1,'#ffe48a'); }
    for(let i=0;i<10;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),'#7a4a18'); })();
  for(let f=0;f<4;f++){ const i=35+f, [ox,oy]=tileXY(i); clearTile(i);  // fire animation frames
    for(let x=0;x<16;x++){
      const prof=Math.sin(Math.PI*(x+.5)/16), wob=Math.sin(x*1.7+f*1.9)*.5+Math.sin(x*.6-f*2.3)*.5;
      const h=Math.max(2,Math.round(4+prof*10+wob*2.5+(rnd()-.5)*2));
      for(let k=0;k<h;k++){ const t=k/h; if(t>.75&&rnd()<.35) continue;
        const c=t<.28?0xfff2c0:(t<.5?0xffc23a:(t<.75?0xff7612:0xd2380a));
        px(ox,oy,x,15-k,shade(c,.92+rnd()*.12)); } } }
  (function(){ const [ox,oy]=tileXY(40); clearTile(40);                  // lily pad, seen from above
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const dx=x-7.5, dy=y-7.5, d=Math.hypot(dx,dy), a=Math.atan2(dy,dx);
      if(d>7.3||(a>-.32&&a<.06&&d>1.2)) continue;
      const vein=d>1.6&&Math.abs(Math.sin(a*4.5))<.13;
      px(ox,oy,x,y,shade(vein?0x6aa444:(d>6.3?0x2c6224:0x3c7a2a),.85+rnd()*.25)); } })();
  (function(){ const [ox,oy]=tileXY(41); clearTile(41);                  // reeds and cattails
    for(let b=0;b<7;b++){ const x0=1+Math.floor(rnd()*14), h=9+Math.floor(rnd()*7), lean=(rnd()-.5)*.25, cat=rnd()<.55;
      for(let k=0;k<h;k++){ const x=Math.round(x0+lean*k), y=15-k;
        if(cat&&k>=h-5&&k<h-1){ px(ox,oy,x,y,shade(0x5a3418,.85+rnd()*.25)); px(ox,oy,x+1,y,shade(0x4a2a12,.85+rnd()*.2)); }
        else px(ox,oy,x,y,shade(k<h*.5?0x4f7a2e:0x7aa048,.85+rnd()*.25)); } } })();
  (function(){ const [ox,oy]=tileXY(42); clearTile(42);                  // fern fronds
    for(let f=0;f<5;f++){ const a0=-Math.PI/2+(f-2)*.45, L=7+rnd()*7;
      for(let t=0;t<L;t+=.5){ const a=a0+(f-2)*t*.03, x=7.5+Math.cos(a)*t, y=15+Math.sin(a)*t;
        px(ox,oy,Math.round(x),Math.round(y),shade(0x3a6e28,.9+rnd()*.2));
        if(t>1.5&&Math.round(t*2)%2===0){ const l=Math.max(1,(1-t/L)*3.4);
          for(let q=1;q<=l;q++){ px(ox,oy,Math.round(x+Math.cos(a+1.2)*q),Math.round(y+Math.sin(a+1.2)*q),shade(0x4f8a32,.85+rnd()*.3));
            px(ox,oy,Math.round(x+Math.cos(a-1.2)*q),Math.round(y+Math.sin(a-1.2)*q),shade(0x4f8a32,.85+rnd()*.3)); } } } } })();
  // ---- island biomes, the volcano and treasure ----
  (function(){ fillNoise(43,0x5f8f3a,.85,1.1); const [ox,oy]=tileXY(43);               // cactus top
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const d=Math.hypot(x-7.5,y-7.5);
      if(d>6.6) px(ox,oy,x,y,shade(0x3a6a26,.9+rnd()*.15)); else if(d<2.2) px(ox,oy,x,y,shade(0x93c05e,.9+rnd()*.15)); } })();
  (function(){ const [ox,oy]=tileXY(44);                                                // cactus side: ribs and spines
    for(let y=0;y<16;y++)for(let x=0;x<16;x++) px(ox,oy,x,y,shade(x%4===1?0x5a9a3a:0x3b7027,.85+rnd()*.22));
    for(let i=0;i<16;i++){ const x=(Math.floor(rnd()*4)*4+3)&15, y=Math.floor(rnd()*16); px(ox,oy,x,y,'#ece6b8'); } })();
  (function(){ fillNoise(45,0x9fcaf2,.93,1.05); const [ox,oy]=tileXY(45);              // ice with white cracks
    for(let i=0;i<6;i++){ let x=rnd()*16, y=rnd()*16; const a=rnd()*6.28;
      for(let k=0;k<7;k++){ px(ox,oy,Math.floor(x)&15,Math.floor(y)&15,shade(0xeaf7ff,1)); x+=Math.cos(a); y+=Math.sin(a); } } })();
  (function(){ fillNoise(46,0x1b1126,.7,1.25); const [ox,oy]=tileXY(46);                // obsidian
    for(let i=0;i<12;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0x5c3c8e,.8+rnd()*.4)); })();
  (function(){ const [ox,oy]=tileXY(47);                                                // basalt: vertical grain
    for(let x=0;x<16;x++){ const c=rnd()<.3?0x48423f:0x34302f; for(let y=0;y<16;y++) px(ox,oy,x,y,shade(c,.8+rnd()*.3)); } })();
  (function(){ fillNoise(48,0x3a1309,.7,1.2); const [ox,oy]=tileXY(48);                 // magma: crust split by glowing cracks
    for(let i=0;i<5;i++){ let x=rnd()*16, y=rnd()*16;
      for(let k=0;k<12;k++){ px(ox,oy,Math.floor(x)&15,Math.floor(y)&15,k%3?'#ff8a1e':'#ffd34a'); x+=rnd()*2-1; y+=rnd()*1.4+.3; } } })();
  fillNoise(49,0xb4622e,.9,1.08); fillNoise(50,0x8f3e2c,.9,1.08); fillNoise(51,0xcfb2a0,.92,1.06);   // terracotta
  fillNoise(52,0xbd6a2c,.82,1.12);                                                        // red sand
  (function(){ fillNoise(53,0x6a3fb0,.8,1.15); const [ox,oy]=tileXY(53);               // amethyst crystals
    for(let i=0;i<9;i++){ const x=Math.floor(rnd()*14), y=Math.floor(rnd()*14); px(ox,oy,x,y,'#dcbcff'); px(ox,oy,x+1,y,'#b48cf0'); px(ox,oy,x,y+1,'#9a6ce0'); } })();
  [[54,0xd04a70],[55,0xe0c03a],[56,0x3a70d8]].forEach(function(c){ fillNoise(c[0],c[1],.8,1.15); const [ox,oy]=tileXY(c[0]);   // corals
    for(let i=0;i<20;i++){ const x=Math.floor(rnd()*15), y=Math.floor(rnd()*15); px(ox,oy,x,y,shade(c[1],1.35)); px(ox,oy,x+1,y+1,shade(c[1],.6)); } });
  (function(){ const [ox,oy]=tileXY(57), [cx0,cy0]=tileXY(10); actx.drawImage(atlas,cx0,cy0,16,16,ox,oy,16,16);   // mossy cobblestone
    for(let i=0;i<7;i++){ const x0=rnd()*16, y0=rnd()*16, r=1.5+rnd()*2.5;
      for(let y=0;y<16;y++)for(let x=0;x<16;x++) if(Math.hypot(x-x0,y-y0)<r&&rnd()<.8) px(ox,oy,x,y,shade(rnd()<.5?0x4f7a2a:0x6a8f36,.85+rnd()*.25)); } })();
  (function(){ const [ox,oy]=tileXY(58);                                                // chest front: planks, iron bands, gold latch
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const edge=x===0||x===15||y===0||y===15, band=y===5||y===6;
      px(ox,oy,x,y,edge?shade(0x3a2410,.9+rnd()*.2):(band?shade(0x5a5a5a,.9+rnd()*.2):shade(y%4===3?0x6a4520:0x9a6a34,.88+rnd()*.2))); }
    for(let y=5;y<10;y++)for(let x=6;x<10;x++) px(ox,oy,x,y,(x===6||x===9||y===9)?'#8a6a10':'#f2c84a'); })();
  (function(){ const [ox,oy]=tileXY(59);                                                // chest lid
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const edge=x===0||x===15||y===0||y===15;
      px(ox,oy,x,y,edge?shade(0x3a2410,.9+rnd()*.2):shade(x%4===3?0x6a4520:0x9a6a34,.88+rnd()*.2)); } })();

  // ---------- warships, the air base ----------
  (function(){ fillNoise(60,0x7c868f,.93,1.04); const [ox,oy]=tileXY(60);              // haze-grey warship steel: welded panels and rivets
    for(let i=0;i<16;i++){ px(ox,oy,i,0,shade(0x59626b,1)); px(ox,oy,0,i,shade(0x5f6871,1)); px(ox,oy,i,8,shade(0x6a737c,1)); }
    for(const c of [[2,2],[13,2],[2,13],[13,13],[2,6],[13,10]]){ px(ox,oy,c[0],c[1],'#a9b2ba'); px(ox,oy,c[0]+1,c[1]+1,'#4f575f'); }
    for(let i=0;i<5;i++){ const x=Math.floor(rnd()*14), y=1+Math.floor(rnd()*13); px(ox,oy,x,y,shade(0x6b5a4a,.9)); px(ox,oy,x,y+1,shade(0x7a6553,.8)); } })();
  (function(){ fillNoise(61,0x3f4348,.78,1.16); const [ox,oy]=tileXY(61);              // non-skid flight deck, scuffed by tyres
    for(let i=0;i<26;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0x5d6268,.9+rnd()*.2));
    for(let y=0;y<16;y++) if(rnd()<.5) px(ox,oy,5,y,shade(0x2a2c2f,1)); })();
  (function(){ const [ox,oy]=tileXY(62), [dx,dy]=tileXY(61); actx.drawImage(atlas,dx,dy,16,16,ox,oy,16,16);   // yellow deck marking
    for(let y=5;y<11;y++)for(let x=0;x<16;x++) if(rnd()<.93) px(ox,oy,x,y,shade(0xe2b828,.88+rnd()*.18)); })();
  (function(){ fillNoise(63,0x3a3b3e,.74,1.2); const [ox,oy]=tileXY(63);               // asphalt with light aggregate
    for(let i=0;i<22;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0x8a8a86,.85+rnd()*.3));
    for(let i=0;i<3;i++){ let x=rnd()*16, y=rnd()*16; for(let k=0;k<5;k++){ px(ox,oy,Math.floor(x)&15,Math.floor(y)&15,shade(0x1f2022,1)); x+=rnd()*2-1; y+=1; } } })();
  (function(){ const [ox,oy]=tileXY(64), [ax,ay]=tileXY(63); actx.drawImage(atlas,ax,ay,16,16,ox,oy,16,16);   // white runway paint, worn
    for(let y=0;y<16;y++)for(let x=0;x<16;x++) if(rnd()<.9) px(ox,oy,x,y,shade(0xecebe4,.88+rnd()*.14)); })();
  (function(){ fillNoise(65,0xefebe1,.95,1.03); const [ox,oy]=tileXY(65);              // white castle plaster
    for(let i=0;i<2;i++){ let x=rnd()*16, y=rnd()*16; for(let k=0;k<6;k++){ px(ox,oy,Math.floor(x)&15,Math.floor(y)&15,shade(0xc9c4b8,1)); x+=rnd()*2-1; y+=rnd(); } } })();
  (function(){ const [ox,oy]=tileXY(66);                                               // kawara roof tiles: round-backed rows
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const c=x%4, hi=c===1?1.22:(c===2?1.05:(c===3?.78:.62)), row=(y%8===7)?.6:1;
      px(ox,oy,x,y,shade(0x4c5866,hi*row*(.92+rnd()*.12))); } })();
  (function(){ const [ox,oy]=tileXY(67);                                               // black lacquered timber
    for(let x=0;x<16;x++){ const g=(x%5===2)?1.35:1; for(let y=0;y<16;y++) px(ox,oy,x,y,shade(0x2b1f18,g*(.85+rnd()*.25))); } })();
  (function(){ const [ox,oy]=tileXY(68);                                               // tatami: woven rush with a dark cloth border
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const edge=x<2||x>13, weave=y%2===0?1.06:.92;
      px(ox,oy,x,y,edge?shade(0x26331f,.85+rnd()*.25):shade(0xc5b779,weave*(.9+rnd()*.12))); } })();
  leaves(69,[0xf4b8cb,0xe795b0,0xfad3df,0xd97c9b,0xfbe3ea],.16);                       // cherry blossom
  (function(){ fillNoise(70,0xc4301c,.88,1.06); const [ox,oy]=tileXY(70);              // vermilion lacquer
    for(let y=0;y<16;y++){ px(ox,oy,3,y,shade(0xe0553a,1)); px(ox,oy,4,y,shade(0xd84a30,1)); } })();
  (function(){ const [ox,oy]=tileXY(71);                                               // big dressed castle stones
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const st=(y<7?(x<9?0:1):(x<5?2:(x<12?3:0))); const base=[.95,1.06,.9,1.0][st];
      const mortar=y===0||y===7||(y<7&&(x===0||x===9))||(y>7&&(x===5||x===12));
      px(ox,oy,x,y,mortar?shade(0x55534e,.9+rnd()*.15):shade(0x8d8b84,base*(.86+rnd()*.2))); } })();
  fillNoise(72,0x8b2c24,.85,1.08);                                                     // anti-fouling hull red
  (function(){ fillNoise(73,0x2a2321,.8,1.15); const [ox,oy]=tileXY(73);               // fire rune: glowing glyphs cut in black stone
    const glyph=[[3,3],[4,3],[5,3],[6,3],[3,4],[3,5],[4,6],[5,6],[6,6],[6,7],[6,8],[5,9],[4,9],[3,9],[10,3],[10,4],[10,5],[11,6],[12,6],[12,5],[12,4],[12,7],[12,8],[12,9],[11,9],[10,9],[8,12],[9,12],[7,13],[10,13]];
    for(const g of glyph){ px(ox,oy,g[0],g[1],'#ffb43a'); px(ox,oy,g[0]+1,g[1],'#ff7a14'); }
    for(const g of [[4,4],[11,7],[8,13]]) px(ox,oy,g[0],g[1],'#fff0a0'); })();
  (function(){ const [ox,oy]=tileXY(74);                                               // slate: overlapping dark scales
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const row=Math.floor(y/4), sx=(x+(row%2)*2)%4, d=(y%4)/4;
      px(ox,oy,x,y,shade(0x3c4552,(sx===0?.7:1)*(1.12-d*.35)*(.9+rnd()*.14))); } })();
  (function(){ const [ox,oy]=tileXY(75);                                               // crimson banner with a gold crest
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){ const fold=1+.12*Math.sin(x*.9);
      px(ox,oy,x,y,shade(0x9c1b1b,fold*(.88+rnd()*.14))); }
    for(let y=4;y<12;y++){ const w=4-Math.abs(y-8); for(let x=8-w;x<8+w;x++) px(ox,oy,x,y,(x===8-w||x===8+w-1)?'#8a6410':'#f0c43c'); } })();
  (function(){ fillNoise(76,0xb9b7b1,.93,1.05); const [ox,oy]=tileXY(76);              // poured concrete with form lines
    for(let x=0;x<16;x++){ px(ox,oy,x,7,shade(0x9c9a94,1)); px(ox,oy,x,15,shade(0x9c9a94,1)); }
    for(let i=0;i<6;i++) px(ox,oy,Math.floor(rnd()*16),Math.floor(rnd()*16),shade(0x8a8882,1)); })();
}
paintAtlas();

const tex=new THREE.CanvasTexture(atlas);
tex.magFilter=THREE.NearestFilter; tex.minFilter=THREE.NearestFilter; tex.generateMipmaps=false;

// per-tile surface properties: n = normal strength, r = roughness, tint = biome tint mask,
// tr = translucency (sun shining through), e = emissive, h = custom height profile
const TILEP={0:{n:.9,r:.92,tint:'all'},1:{n:1.1,r:.92,tint:'green'},2:{n:1.3,r:.96},3:{n:1.7,r:.74},4:{n:.7,r:.9},
  5:{n:.4,r:.1},6:{n:2.4,r:.86},7:{n:1.6,r:.8},8:{n:1.0,r:.6,tint:'all',tr:.8},9:{n:1.5,r:.66,h:'planks'},
  10:{n:2.8,r:.8},11:{n:.1,r:.05},12:{n:2.3,r:.82,h:'bricks'},13:{n:.5,r:.38},14:{n:2.4,r:.9},
  15:{n:1.7,r:.7},16:{n:1.7,r:.55},17:{n:1.7,r:.35},18:{n:1.2,r:.6},19:{n:1.0,r:.26},20:{n:1.3,r:.84},
  21:{n:.8,r:.8},22:{n:.8,r:.8},23:{n:.8,r:.8},24:{n:1.2,r:.4},
  25:{n:0,r:.7,tint:'all',tr:.9},26:{n:0,r:.65,tr:.85},27:{n:0,r:.65,tr:.85},28:{n:0,r:.65,tr:.85},
  29:{n:1.6,r:.75},30:{n:1.0,r:.6,tint:'all',tr:.85},31:{n:2.4,r:.88},32:{n:1.0,r:.7,tint:'all',tr:.6},
  33:{n:2.6,r:.86},34:{n:.6,r:.4,e:1},35:{n:0,r:1,e:1},36:{n:0,r:1,e:1},37:{n:0,r:1,e:1},38:{n:0,r:1,e:1},39:{n:1.2,r:.6,e:.9},
  40:{n:.8,r:.35,tint:'all',tr:.5},41:{n:0,r:.7,tint:'green',tr:.8},42:{n:0,r:.7,tint:'all',tr:.85},
  43:{n:1.2,r:.7},44:{n:1.5,r:.7},45:{n:.3,r:.05},46:{n:1.0,r:.1},47:{n:2.2,r:.85},48:{n:1.6,r:.75,e:.5},
  49:{n:.9,r:.85},50:{n:.9,r:.85},51:{n:.9,r:.85},52:{n:.7,r:.92},53:{n:1.5,r:.15,e:.55},
  54:{n:1.8,r:.6},55:{n:1.8,r:.6},56:{n:1.8,r:.6},57:{n:2.8,r:.86},58:{n:1.5,r:.6},59:{n:1.5,r:.6},
  60:{n:1.1,r:.42},61:{n:1.5,r:.86},62:{n:1.2,r:.7},63:{n:1.7,r:.93},64:{n:.7,r:.82},65:{n:.5,r:.9},66:{n:2.6,r:.48},
  67:{n:1.6,r:.4},68:{n:1.1,r:.86},69:{n:1.0,r:.62,tr:.8},70:{n:.6,r:.28},71:{n:2.6,r:.84,h:'bricks'},72:{n:.9,r:.6},
  73:{n:1.4,r:.5,e:.9},74:{n:2.0,r:.5},75:{n:.8,r:.92},76:{n:.9,r:.9}};
function buildTileArrays(){
  const S=16, N=NTILES, img=actx.getImageData(0,0,atlas.width,atlas.height).data;
  const alb=new Uint8Array(S*S*4*N), nrm=new Uint8Array(S*S*4*N), mat=new Uint8Array(S*S*4*N);
  const hgt=new Float32Array(S*S);
  for(let t=0;t<N;t++){
    const [ox,oy]=tileXY(t), P=TILEP[t]||{n:1,r:.8}, base=t*S*S*4;
    let ar=0,ag=0,ab=0,an=0;
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const si=((oy+y)*atlas.width+ox+x)*4, di=base+(y*S+x)*4;
      alb[di]=img[si]; alb[di+1]=img[si+1]; alb[di+2]=img[si+2]; alb[di+3]=img[si+3];
      if(img[si+3]>128){ ar+=img[si]; ag+=img[si+1]; ab+=img[si+2]; an++; }
      const r=img[si]/255, g=img[si+1]/255, b=img[si+2]/255, lum=.3*r+.59*g+.11*b;
      let h=lum;
      if(P.h==='bricks') h=(lum>.68&&Math.abs(r-b)<.12)?0:.75+lum*.25;          // mortar sits back
      else if(P.h==='planks') h=(y%4===3)?.1:.6+lum*.4;                          // board seams
      hgt[y*S+x]=h;
    }
    // bleed average colour into transparent pixels so mipmaps don't get dark fringes
    if(an) for(let p=0;p<S*S;p++){ const di=base+p*4; if(alb[di+3]<128){ alb[di]=ar/an; alb[di+1]=ag/an; alb[di+2]=ab/an; } }
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const hx=hgt[y*S+((x+1)&15)]-hgt[y*S+((x+15)&15)], hy=hgt[((y+1)&15)*S+x]-hgt[((y+15)&15)*S+x];
      let nx=-hx*P.n*1.6, ny=-hy*P.n*1.6, nz=1; const l=Math.hypot(nx,ny,nz); nx/=l; ny/=l; nz/=l;
      const di=base+(y*S+x)*4;
      nrm[di]=Math.round((nx*.5+.5)*255); nrm[di+1]=Math.round((ny*.5+.5)*255); nrm[di+2]=Math.round((nz*.5+.5)*255); nrm[di+3]=255;
      const r=alb[di]/255, g=alb[di+1]/255, b=alb[di+2]/255, lum=.3*r+.59*g+.11*b;
      const green=g>r*1.12&&g>b*1.12;
      mat[di]=Math.round(Math.min(1,Math.max(.03,P.r+(.5-lum)*.12))*255);
      mat[di+1]=Math.round((P.e||0)*255);
      mat[di+2]=(P.tint==='all'||(P.tint==='green'&&green))?255:0;
      mat[di+3]=Math.round((P.tr||0)*255);
    }
  }
  function arr(data,linear){
    const a=new THREE.DataTexture2DArray(data,S,S,N);
    a.format=THREE.RGBAFormat; a.type=THREE.UnsignedByteType;
    a.magFilter=THREE.NearestFilter; a.minFilter=THREE.LinearMipmapLinearFilter;
    a.wrapS=a.wrapT=THREE.RepeatWrapping; a.generateMipmaps=true; a.needsUpdate=true;
    return a;
  }
  return {alb:arr(alb), nrm:arr(nrm), mat:arr(mat)};
}
const TILEARR=buildTileArrays();
const PLANT_TILES=[25,26,27,28,40,41,42];
const PLANTARR=(function(){
  const N=128, cv=document.createElement('canvas'); cv.width=cv.height=N; const g=cv.getContext('2d',{willReadFrequently:true}), out=new Uint8Array(N*N*4*PLANT_TILES.length); seed=4242;
  const blade=function(x,h,lean,w,c0,c1){ const gr=g.createLinearGradient(0,N,0,N-h); gr.addColorStop(0,c0); gr.addColorStop(1,c1); g.fillStyle=gr; g.beginPath(); g.moveTo(x-w,N); g.quadraticCurveTo(x-w*.7+lean*.25,N-h*.55,x+lean,N-h); g.quadraticCurveTo(x+w*.9+lean*.3,N-h*.5,x+w,N); g.fill(); g.strokeStyle='rgba(20,40,8,.35)'; g.lineWidth=.8; g.beginPath(); g.moveTo(x,N); g.quadraticCurveTo(x+lean*.28,N-h*.55,x+lean,N-h); g.stroke(); };
  const stem=function(x,y,b){ g.strokeStyle='#4a7a2c'; g.lineWidth=3; g.beginPath(); g.moveTo(64,N); g.quadraticCurveTo(64+b,N-40,x,y); g.stroke(); for(const s of [-1,1]){ g.fillStyle=s>0?'#57903a':'#447a2c'; g.beginPath(); g.moveTo(64+b*.4,N-14-s*4); g.quadraticCurveTo(64+s*26,N-46,64+s*38,N-40+s*5); g.quadraticCurveTo(64+s*20,N-22,64+b*.4,N-12); g.fill(); } };
  const petals=function(x,y,n,r,w,c0,c1){ for(let k=0;k<n;k++){ g.save(); g.translate(x,y); g.rotate(k/n*6.283+rnd()*.12); const gr=g.createLinearGradient(0,0,0,-r); gr.addColorStop(0,c0); gr.addColorStop(1,c1); g.fillStyle=gr; g.beginPath(); g.moveTo(0,0); g.bezierCurveTo(-w,-r*.35,-w*.8,-r,0,-r); g.bezierCurveTo(w*.8,-r,w,-r*.35,0,0); g.fill(); g.strokeStyle='rgba(60,20,10,.18)'; g.lineWidth=.7; g.stroke(); g.restore(); } };
  PLANT_TILES.forEach(function(t,i){ g.clearRect(0,0,N,N);
    if(t===25) for(let k=0;k<26;k++){ const l=rnd(); blade(10+rnd()*108,42+rnd()*82,(rnd()-.5)*46,1.8+rnd()*2.2,l<.5?'#35611c':'#44752a',l<.5?'#7fb447':'#a3cc62'); }
    else if(t===26){ stem(66,46,6); petals(66,42,6,26,19,'#5a0a08','#e2301c'); petals(66,42,5,16,12,'#3a0505','#c4200f'); g.fillStyle='#15100c'; g.beginPath(); g.arc(66,42,6,0,7); g.fill(); g.fillStyle='#c9b25a'; for(let k=0;k<12;k++) g.fillRect(65+Math.cos(k*.52)*8,41+Math.sin(k*.52)*8,1.8,1.8); }
    else if(t===27){ stem(62,50,-5); petals(62,46,22,22,4,'#e09a08','#ffdf3c'); petals(62,46,16,13,3.4,'#d98a00','#ffd21e'); }
    else if(t===28){ stem(65,46,4); petals(65,42,17,25,5.4,'#dfe2dc','#ffffff'); g.fillStyle='#e6a90c'; g.beginPath(); g.arc(65,42,8.5,0,7); g.fill(); g.fillStyle='#b87a06'; for(let k=0;k<26;k++) g.fillRect(65+(rnd()-.5)*12,42+(rnd()-.5)*12,1.4,1.4); }
    else if(t===40){ g.fillStyle='#4f8f36'; g.beginPath(); g.moveTo(64,64); g.arc(64,64,58,.25,6.0); g.closePath(); g.fill(); g.strokeStyle='#8cc063'; g.lineWidth=1.6; for(let k=0;k<13;k++){ const a=.35+k*.45; g.beginPath(); g.moveTo(64,64); g.lineTo(64+Math.cos(a)*54,64+Math.sin(a)*54); g.stroke(); } petals(46,48,9,15,5,'#f6c8d6','#fff4f8'); g.fillStyle='#f0c23a'; g.beginPath(); g.arc(46,48,3.5,0,7); g.fill(); }
    else if(t===41){ for(let k=0;k<11;k++) blade(18+rnd()*92,74+rnd()*52,(rnd()-.5)*26,2+rnd()*1.6,'#46702a','#9dbd62'); for(let k=0;k<4;k++){ const x=30+k*22+rnd()*8, y=16+rnd()*18; g.strokeStyle='#6b8a3c'; g.lineWidth=2; g.beginPath(); g.moveTo(x,N); g.lineTo(x+2,y+26); g.stroke(); const gr=g.createLinearGradient(x-4,0,x+8,0); gr.addColorStop(0,'#4c2c14'); gr.addColorStop(.5,'#8a5a30'); gr.addColorStop(1,'#43260f'); g.fillStyle=gr; g.beginPath(); g.ellipse(x+2,y+16,4.4,15,0,0,7); g.fill(); g.strokeStyle='#8a6a3a'; g.lineWidth=1.2; g.beginPath(); g.moveTo(x+2,y+2); g.lineTo(x+3,y-9); g.stroke(); } }
    else for(let k=0;k<9;k++){ const a=-1.25+k*.31+(rnd()-.5)*.1, L=62+rnd()*34, dx=Math.sin(a), dy=-Math.cos(a); for(let j=0;j<=22;j++){ const u=j/22, x=64+dx*L*u, y=N-2+dy*L*u+u*u*Math.abs(dx)*34, r=(1-u)*15*Math.min(1,u*5)+1.2; for(const s of [-1,1]){ g.fillStyle=(j+k)%2?'#4d8a30':'#3b7024'; g.beginPath(); g.ellipse(x+s*dy*-r*.5,y+s*dx*r*.5+r*.12,r*.56,1.9,Math.atan2(s*dx+.3,-s*dy),0,7); g.fill(); } } g.strokeStyle='#5f8a3a'; g.lineWidth=1.3; g.beginPath(); g.moveTo(64,N); g.quadraticCurveTo(64+dx*L*.5,N+dy*L*.5,64+dx*L,N-2+dy*L+Math.abs(dx)*34); g.stroke(); }
    const d=g.getImageData(0,0,N,N).data; let r=0,gg=0,b=0,n=0; for(let q=0;q<N*N;q++) if(d[q*4+3]>100){ r+=d[q*4]; gg+=d[q*4+1]; b+=d[q*4+2]; n++; } for(let q=0;q<N*N;q++) if(d[q*4+3]<60){ d[q*4]=r/n; d[q*4+1]=gg/n; d[q*4+2]=b/n; } out.set(d,i*N*N*4); });
  const a=new THREE.DataTexture2DArray(out,N,N,PLANT_TILES.length); a.format=THREE.RGBAFormat; a.type=THREE.UnsignedByteType; a.magFilter=THREE.LinearFilter; a.minFilter=THREE.LinearMipmapLinearFilter; a.generateMipmaps=true; a.anisotropy=4; a.needsUpdate=true; return a;
})();

// tileable value noise: drives clouds, water ripples, lava flow and wind
function pNoise(x,y,P,s){ const xi=Math.floor(x), yi=Math.floor(y), u=x-xi, v=y-yi, su=u*u*(3-2*u), sv=v*v*(3-2*v);
  const m=function(a){ return ((a%P)+P)%P; };
  const h=function(a,b){ let n=(Math.imul(m(a),374761393)+Math.imul(m(b),668265263)+Math.imul(s,1442695041))|0; n=Math.imul(n^(n>>>13),1274126177); n^=n>>>16; return (n>>>0)/4294967296; };
  const a=h(xi,yi), b=h(xi+1,yi), c=h(xi,yi+1), d=h(xi+1,yi+1);
  return a+(b-a)*su+(c-a)*sv+(a-b-c+d)*su*sv; }
function pFbm(x,y,P,oct,s){ let t=0,a=.5,f=1,n=0; for(let i=0;i<oct;i++){ t+=a*pNoise(x*f,y*f,P*f,s+i*17); n+=a; a*=.5; f*=2; } return t/n; }
function makeNoiseTextures(){
  const S=256, d=new Uint8Array(S*S*4), w=new Uint8Array(S*S*4), hw=new Float32Array(S*S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const i=(y*S+x)*4, u=x/S, v=y/S;
    const big=pFbm(u*6,v*6,6,5,11), det=pFbm(u*24,v*24,24,4,29), mid=pFbm(u*12,v*12,12,4,47);
    d[i]=Math.min(255,Math.max(0,Math.round(((big-.5)*1.7+.5)*255)));
    d[i+1]=Math.round(det*255); d[i+2]=Math.round(mid*255); d[i+3]=Math.round(Math.random()*255);
    hw[y*S+x]=pFbm(u*8,v*8,8,5,71)*.7+pFbm(u*32,v*32,32,3,83)*.3;
  }
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const hx=hw[y*S+((x+1)&255)]-hw[y*S+((x+255)&255)], hy=hw[((y+1)&255)*S+x]-hw[((y+255)&255)*S+x];
    let nx=-hx*28, ny=-hy*28; const l=Math.hypot(nx,ny,1); const i=(y*S+x)*4;
    w[i]=Math.round((nx/l*.5+.5)*255); w[i+1]=Math.round((ny/l*.5+.5)*255); w[i+2]=Math.round(hw[y*S+x]*255); w[i+3]=255;
  }
  function t(data){ const tx=new THREE.DataTexture(data,S,S,THREE.RGBAFormat,THREE.UnsignedByteType);
    tx.wrapS=tx.wrapT=THREE.RepeatWrapping; tx.magFilter=THREE.LinearFilter; tx.minFilter=THREE.LinearMipmapLinearFilter;
    tx.generateMipmaps=true; tx.needsUpdate=true; return tx; }
  return {noise:t(d), water:t(w)};
}
const NOISETEX=makeNoiseTextures();
