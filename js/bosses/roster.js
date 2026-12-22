'use strict';
// ---------- the roster ----------
const SHOGUN=makeShogun(), TITAN=makeTitan(), KRAKEN=makeKraken();
const RYUJIN=makeDragon({id:'ryujin', name:'Ryujin the Storm Dragon', card:'Ryujin', title:'Lord of the Highest Peak', kanji:'龍神', color:'#2fd3c4', s:1.5, maxhp:3400, whiskers:true,
  cols:{body:0x1d6a63,belly:0xd8b25a,spine:0xe9d48a,horn:0xece2cb,dark:0x0d2a27,eye:0x9ff6ff,memb:0x2a7f78,membGlow:0x2ab8aa,glow:0x8ff0ff,fireCol:[.5,.85,1.6]},
  hitCol:[.5,.9,1], breath:'storm', nest:new THREE.Vector3(EYRIE.x+.5,EYRIE.h+1,EYRIE.z+.5), coilR:10, camA:2.2,
  arena:{x:EYRIE.x,y:EYRIE.h+40,z:EYRIE.z,r:160}, orbitR:85, vis:900,
  trigger:function(pl){ const p=pl.veh?pl.veh.pos:pl.pos; return Math.hypot(p.x-EYRIE.x,p.z-EYRIE.z)<70&&p.y>EYRIE.h-45; },
  leash:function(pl){ const p=pl.veh?pl.veh.pos:pl.pos; return Math.hypot(p.x-EYRIE.x,p.z-EYRIE.z)<520; },
  loot:function(){ const e=[]; for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++) e.push([EYRIE.x+x,EYRIE.h+2,EYRIE.z+z,(x+z)&1?B.GOLD:B.DIAMOND]); e.push([EYRIE.x,EYRIE.h+3,EYRIE.z,B.CHEST]); setBlocksBatch(e); toast('The storm dragon\'s hoard glitters on the summit'); }});
const INF_NEST=(function(){ const na=3.6, x=Math.round(VOLC.x+Math.cos(na)*(VOLC.CR+6)), z=Math.round(VOLC.z+Math.sin(na)*(VOLC.CR+6)); return new THREE.Vector3(x+.5,heightAt(x,z)+1,z+.5); })();
const INFERNUS=makeDragon({id:'infernus', name:'Infernus the Fire Wyrm', card:'Infernus', title:'Guardian of the Fire Mountain', kanji:'炎龍', color:'#ff5a1f', s:1.25, maxhp:2800, finGlow:true,
  cols:{body:0x6a1410,belly:0x2a0d08,spine:0x3a0d08,horn:0x1c1412,dark:0x1a0806,eye:0xffd040,memb:0x5a1208,membGlow:0xff4a10,glow:0xff7a20,fireCol:[1.6,.6,.15]},
  hitCol:[1,.5,.15], breath:'fire', nest:INF_NEST, coilR:8, camA:1.2,
  arena:{x:VOLC.x,y:DEPTH+VOLC.RIM+30,z:VOLC.z,r:150}, orbitR:70, vis:900,
  trigger:function(pl){ const p=pl.veh?pl.veh.pos:pl.pos; return Math.hypot(p.x-INF_NEST.x,p.z-INF_NEST.z)<55&&p.y>INF_NEST.y-25; },
  leash:function(pl){ const p=pl.veh?pl.veh.pos:pl.pos; return Math.hypot(p.x-VOLC.x,p.z-VOLC.z)<480; },
  loot:function(){ const e=[], x0=Math.floor(INF_NEST.x), z0=Math.floor(INF_NEST.z), y0=Math.floor(INF_NEST.y); for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++) e.push([x0+x,y0,z0+z,(x+z)&1?B.GOLD:B.MAGMA]); e.push([x0,y0+1,z0,B.CHEST]); setBlocksBatch(e); toast('The fire wyrm\'s hoard smoulders on the crater rim'); }});
const NIDHOGG=makeDragon({id:'nidhogg', name:'Nidhogg the Cave Wyrm', card:'Nidhogg', title:'Devourer in the Dark', kanji:'黒龍', color:'#b04fe8', s:1.0, maxhp:1600, finGlow:true,
  cols:{body:0x1b1327,belly:0x2b1c3d,spine:0x120c1a,horn:0x0c0812,dark:0x0a0610,eye:0xd27aff,memb:0x2b1c3d,membGlow:0x8a3ad0,glow:0xc94fe8,fireCol:[1,.4,1.6]},
  hitCol:[.8,.35,1], breath:'void', cave:true, nest:new THREE.Vector3(LAIR.x+.5,LAIR.floor,LAIR.z+.5), coilR:9, camA:.4,
  arena:{x:LAIR.x+.5,y:LAIR.floor+12,z:LAIR.z+.5,r:LAIR.R-6,ymin:LAIR.floor+3,ymax:LAIR.floor+27}, vis:150,
  trigger:function(pl){ return Math.hypot(pl.pos.x-LAIR.x,pl.pos.z-LAIR.z)<LAIR.R&&pl.pos.y<LAIR.floor+30&&pl.pos.y>LAIR.floor-4; },
  leash:function(pl){ return Math.hypot(pl.pos.x-LAIR.x,pl.pos.z-LAIR.z)<LAIR.R+8&&pl.pos.y<LAIR.floor+45&&pl.pos.y>LAIR.floor-12; },
  loot:function(){ const e=[]; for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++) e.push([LAIR.x+dx,LAIR.floor,LAIR.z+dz,(Math.abs(dx)+Math.abs(dz))<3?B.GOLD:B.DIAMOND]); setBlocksBatch(e); toast('Nidhogg\'s hoard spills across the arena floor'); }});
const DRAGON=NIDHOGG;
