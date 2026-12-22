'use strict';
// phones and tablets: touch controls and lighter graphics
const MOBILE=(function(){ try{ return matchMedia('(pointer:coarse)').matches&&(('ontouchstart' in window)||navigator.maxTouchPoints>0); }catch(e){ return false; } })();

/* ============================== BLOCKS ============================== */
const B={AIR:0,GRASS:1,DIRT:2,STONE:3,SAND:4,WATER:5,LOG:6,LEAF:7,PLANK:8,COBBLE:9,GLASS:10,BRICK:11,SNOW:12,BEDROCK:13,COAL:14,IRON:15,DIAMOND:16,GOLD:17,SANDSTONE:18,TNT:19,TNT1K:20,NUKE:21,
  TALLGRASS:22,ROSE:23,DANDELION:24,DAISY:25,FIRE:26,LAVA:27,BIRCH_LOG:28,BIRCH_LEAF:29,SPRUCE_LOG:30,SPRUCE_LEAF:31,GRAVEL:32,GLOW:33,
  WF1:34,WF2:35,WF3:36,WF4:37,WF5:38,WF6:39,WF7:40,WFALL:41,LILY:42,REEDS:43,FERN:44,
  CACTUS:45,ICE:46,OBSIDIAN:47,BASALT:48,MAGMA:49,TERRA_O:50,TERRA_R:51,TERRA_W:52,RED_SAND:53,AMETHYST:54,
  CORAL_R:55,CORAL_Y:56,CORAL_B:57,LF1:58,LF2:59,LF3:60,LFALL:61,MOSSY:62,CHEST:63,SPRING:64,
  STEEL:65,DECK:66,DECK_LINE:67,ASPHALT:68,RUNWAY_LINE:69,PLASTER:70,ROOF_TILE:71,DARK_WOOD:72,TATAMI:73,SAKURA:74,
  RED_LACQUER:75,CASTLE_STONE:76,HULL_RED:77,RUNE:78,SLATE:79,BANNER:80,CONCRETE:81};
// tiles: [top, side, bottom]  kind: opaque | cutout | water | plant | lava | fire   burn: how readily it catches fire
const DEFS=[];
DEFS[B.GRASS]  ={name:'Grass',     t:[0,1,2],   solid:1, kind:'opaque'};
DEFS[B.DIRT]   ={name:'Dirt',      t:[2,2,2],   solid:1, kind:'opaque'};
DEFS[B.STONE]  ={name:'Stone',     t:[3,3,3],   solid:1, kind:'opaque'};
DEFS[B.SAND]   ={name:'Sand',      t:[4,4,4],   solid:1, kind:'opaque'};
DEFS[B.WATER]  ={name:'Water',     t:[5,5,5],   solid:0, kind:'water'};
DEFS[B.LOG]    ={name:'Oak Log',   t:[7,6,7],   solid:1, kind:'opaque', burn:1};
DEFS[B.LEAF]   ={name:'Leaves',    t:[8,8,8],   solid:1, kind:'cutout', burn:2};
DEFS[B.PLANK]  ={name:'Planks',    t:[9,9,9],   solid:1, kind:'opaque', burn:1};
DEFS[B.COBBLE] ={name:'Cobblestone',t:[10,10,10],solid:1, kind:'opaque'};
DEFS[B.GLASS]  ={name:'Glass',     t:[11,11,11],solid:1, kind:'cutout'};
DEFS[B.BRICK]  ={name:'Bricks',    t:[12,12,12],solid:1, kind:'opaque'};
DEFS[B.SNOW]   ={name:'Snow',      t:[13,18,2], solid:1, kind:'opaque'};
DEFS[B.BEDROCK]={name:'Bedrock',   t:[14,14,14],solid:1, kind:'opaque'};
DEFS[B.COAL]   ={name:'Coal Ore',  t:[15,15,15],solid:1, kind:'opaque'};
DEFS[B.IRON]   ={name:'Iron Ore',  t:[16,16,16],solid:1, kind:'opaque'};
DEFS[B.DIAMOND]={name:'Diamond Ore',t:[17,17,17],solid:1, kind:'opaque'};
DEFS[B.GOLD]    ={name:'Gold Block', t:[19,19,19],solid:1, kind:'opaque'};
DEFS[B.SANDSTONE]={name:'Sandstone', t:[20,20,20],solid:1, kind:'opaque'};
DEFS[B.TNT]     ={name:'TNT',        t:[22,21,22],solid:1, kind:'opaque'};
DEFS[B.TNT1K]   ={name:'TNT x100',   t:[22,23,22],solid:1, kind:'opaque'};
DEFS[B.NUKE]    ={name:'NUKE',       t:[24,24,24],solid:1, kind:'opaque'};
DEFS[B.TALLGRASS]={name:'Tall Grass',  t:[25,25,25],solid:0, kind:'plant', burn:3};
DEFS[B.ROSE]     ={name:'Poppy',       t:[26,26,26],solid:0, kind:'plant', burn:3};
DEFS[B.DANDELION]={name:'Dandelion',   t:[27,27,27],solid:0, kind:'plant', burn:3};
DEFS[B.DAISY]    ={name:'Oxeye Daisy', t:[28,28,28],solid:0, kind:'plant', burn:3};
DEFS[B.FIRE]     ={name:'Fire',        t:[35,35,35],solid:0, kind:'fire'};
DEFS[B.LAVA]     ={name:'Lava',        t:[34,34,34],solid:0, kind:'lava'};
DEFS[B.BIRCH_LOG]={name:'Birch Log',   t:[7,29,7],  solid:1, kind:'opaque', burn:1};
DEFS[B.BIRCH_LEAF]={name:'Birch Leaves',t:[30,30,30],solid:1, kind:'cutout', burn:2};
DEFS[B.SPRUCE_LOG]={name:'Spruce Log', t:[7,31,7],  solid:1, kind:'opaque', burn:1};
DEFS[B.SPRUCE_LEAF]={name:'Spruce Leaves',t:[32,32,32],solid:1, kind:'cutout', burn:2};
DEFS[B.GRAVEL]   ={name:'Gravel',      t:[33,33,33],solid:1, kind:'opaque'};
DEFS[B.GLOW]     ={name:'Glowstone',   t:[39,39,39],solid:1, kind:'opaque'};
// flowing water: WF1 is the last thin trickle, WF7 sits right next to its source, WFALL pours straight down
for(let s=1;s<=7;s++) DEFS[B.WF1+s-1]={name:'Water', t:[5,5,5], solid:0, kind:'water'};
DEFS[B.WFALL]    ={name:'Water',       t:[5,5,5],   solid:0, kind:'water'};
DEFS[B.LILY]     ={name:'Lily Pad',    t:[40,40,40],solid:0, kind:'plant', burn:3};
DEFS[B.REEDS]    ={name:'Reeds',       t:[41,41,41],solid:0, kind:'plant', burn:3};
DEFS[B.FERN]     ={name:'Fern',        t:[42,42,42],solid:0, kind:'plant', burn:3};
DEFS[B.CACTUS]   ={name:'Cactus',      t:[43,44,43],solid:1, kind:'opaque', burn:1};
DEFS[B.ICE]      ={name:'Ice',         t:[45,45,45],solid:1, kind:'opaque'};
DEFS[B.OBSIDIAN] ={name:'Obsidian',    t:[46,46,46],solid:1, kind:'opaque'};
DEFS[B.BASALT]   ={name:'Basalt',      t:[47,47,47],solid:1, kind:'opaque'};
DEFS[B.MAGMA]    ={name:'Magma',       t:[48,48,48],solid:1, kind:'opaque'};
DEFS[B.TERRA_O]  ={name:'Orange Terracotta',t:[49,49,49],solid:1, kind:'opaque'};
DEFS[B.TERRA_R]  ={name:'Red Terracotta',t:[50,50,50],solid:1, kind:'opaque'};
DEFS[B.TERRA_W]  ={name:'White Terracotta',t:[51,51,51],solid:1, kind:'opaque'};
DEFS[B.RED_SAND] ={name:'Red Sand',    t:[52,52,52],solid:1, kind:'opaque'};
DEFS[B.AMETHYST] ={name:'Amethyst',    t:[53,53,53],solid:1, kind:'opaque'};
DEFS[B.CORAL_R]  ={name:'Fire Coral',  t:[54,54,54],solid:1, kind:'opaque'};
DEFS[B.CORAL_Y]  ={name:'Horn Coral',  t:[55,55,55],solid:1, kind:'opaque'};
DEFS[B.CORAL_B]  ={name:'Tube Coral',  t:[56,56,56],solid:1, kind:'opaque'};
// flowing lava: LF1 is the thin end of a flow, LF3 sits right next to its source, LFALL pours straight down
for(let s=1;s<=3;s++) DEFS[B.LF1+s-1]={name:'Lava', t:[34,34,34], solid:0, kind:'lava'};
DEFS[B.LFALL]    ={name:'Lava',        t:[34,34,34],solid:0, kind:'lava'};
DEFS[B.MOSSY]    ={name:'Mossy Cobblestone',t:[57,57,57],solid:1, kind:'opaque'};
DEFS[B.CHEST]    ={name:'Treasure Chest',t:[59,58,59],solid:1, kind:'opaque'};
// a spring (or water you place) feeds a stream but never spreads into a sea of its own
DEFS[B.SPRING]   ={name:'Water',       t:[5,5,5],   solid:0, kind:'water'};
// warships and the air base
DEFS[B.STEEL]    ={name:'Warship Steel',t:[60,60,60],solid:1, kind:'opaque'};
DEFS[B.DECK]     ={name:'Flight Deck', t:[61,60,60],solid:1, kind:'opaque'};
DEFS[B.DECK_LINE]={name:'Deck Marking',t:[62,60,60],solid:1, kind:'opaque'};
DEFS[B.ASPHALT]  ={name:'Asphalt',     t:[63,63,63],solid:1, kind:'opaque'};
DEFS[B.RUNWAY_LINE]={name:'Runway Paint',t:[64,63,63],solid:1, kind:'opaque'};
DEFS[B.HULL_RED] ={name:'Hull Paint',  t:[72,72,72],solid:1, kind:'opaque'};
DEFS[B.CONCRETE] ={name:'Concrete',    t:[76,76,76],solid:1, kind:'opaque'};
// Japanese castle
DEFS[B.PLASTER]  ={name:'White Plaster',t:[65,65,65],solid:1, kind:'opaque'};
DEFS[B.ROOF_TILE]={name:'Roof Tiles',  t:[66,66,66],solid:1, kind:'opaque'};
DEFS[B.DARK_WOOD]={name:'Black Timber',t:[67,67,67],solid:1, kind:'opaque', burn:1};
DEFS[B.TATAMI]   ={name:'Tatami',      t:[68,67,67],solid:1, kind:'opaque', burn:1};
DEFS[B.SAKURA]   ={name:'Cherry Blossom',t:[69,69,69],solid:1, kind:'cutout', burn:2};
DEFS[B.RED_LACQUER]={name:'Red Lacquer',t:[70,70,70],solid:1, kind:'opaque', burn:1};
DEFS[B.CASTLE_STONE]={name:'Castle Stone',t:[71,71,71],solid:1, kind:'opaque'};
// the fire temple and the great fortress
DEFS[B.RUNE]     ={name:'Fire Rune',   t:[73,73,73],solid:1, kind:'opaque'};
DEFS[B.SLATE]    ={name:'Slate Roof',  t:[74,74,74],solid:1, kind:'opaque'};
DEFS[B.BANNER]   ={name:'Banner',      t:[75,75,75],solid:1, kind:'opaque', burn:2};

// fully opaque blocks hide their neighbours' faces and block sky light
const OPAQUE=new Uint8Array(128);
for(let i=0;i<DEFS.length;i++) if(DEFS[i]&&DEFS[i].kind==='opaque') OPAQUE[i]=1;
// blocks that give off light (flood-filled through the air around them when a chunk is meshed)
const EMIT=new Uint8Array(128); EMIT[B.LAVA]=15; EMIT[B.GLOW]=15; EMIT[B.MAGMA]=7; EMIT[B.RUNE]=10;
for(let s=0;s<4;s++) EMIT[B.LF1+s]=15;
// every kind of water and how strong it runs (8 = a source or falling water, 1 = the last trickle)
const WATERY=new Uint8Array(128), WLEVEL=new Uint8Array(128);
WATERY[B.WATER]=1; WLEVEL[B.WATER]=8; WATERY[B.WFALL]=1; WLEVEL[B.WFALL]=8; WATERY[B.SPRING]=1; WLEVEL[B.SPRING]=8;
for(let s=1;s<=7;s++){ WATERY[B.WF1+s-1]=1; WLEVEL[B.WF1+s-1]=s; }
const DIR4=[[1,0],[-1,0],[0,1],[0,-1]];
const LAVAY=new Uint8Array(128), LLEVEL=new Uint8Array(128);   // lava: 4 = a source or falling lava, 1 = the thin end of a flow
LAVAY[B.LAVA]=1; LLEVEL[B.LAVA]=4; LAVAY[B.LFALL]=1; LLEVEL[B.LFALL]=4;
for(let s=1;s<=3;s++){ LAVAY[B.LF1+s-1]=1; LLEVEL[B.LF1+s-1]=s; }

const IT={SWORD:-1,BOW:-2,RIFLE:-3,ROCKET:-4};
const ITEMINFO={'-1':{name:'Iron Sword'},'-2':{name:'Bow'},'-3':{name:'Rifle'},'-4':{name:'Rocket Launcher'}};
function nameOf(e){ return e<0?ITEMINFO[e].name:DEFS[e].name; }
const PLACEABLE=[B.GRASS,B.DIRT,B.STONE,B.SAND,B.SANDSTONE,B.GRAVEL,B.LOG,B.BIRCH_LOG,B.SPRUCE_LOG,B.LEAF,B.BIRCH_LEAF,B.SPRUCE_LEAF,
  B.PLANK,B.COBBLE,B.GLASS,B.BRICK,B.SNOW,B.GOLD,B.TNT,B.TNT1K,B.NUKE,B.FIRE,B.LAVA,B.WATER,
  B.TALLGRASS,B.ROSE,B.DANDELION,B.DAISY,B.FERN,B.REEDS,B.GLOW,B.COAL,B.IRON,B.DIAMOND,
  B.CACTUS,B.ICE,B.OBSIDIAN,B.BASALT,B.MAGMA,B.TERRA_O,B.TERRA_R,B.TERRA_W,B.RED_SAND,B.AMETHYST,B.CORAL_R,B.CORAL_Y,B.CORAL_B,B.MOSSY,
  B.STEEL,B.DECK,B.ASPHALT,B.CONCRETE,B.CASTLE_STONE,B.PLASTER,B.ROOF_TILE,B.DARK_WOOD,B.TATAMI,B.SAKURA,B.RED_LACQUER,B.SLATE,B.BANNER,B.RUNE];
function isPlant(b){ return b>0&&DEFS[b].kind==='plant'; }
function replaceable(b){ return b===B.AIR||WATERY[b]||b===B.FIRE||b===B.LAVA||isPlant(b); }
