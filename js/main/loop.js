'use strict';
function tick(dt){
  for(const pl of [P,P2]){                            // cooldowns keep running while riding the coaster
    pl.hurtCool=Math.max(0,pl.hurtCool-dt);
    pl.fireCool=Math.max(0,pl.fireCool-dt);
    pl.placeCool=Math.max(0,pl.placeCool-dt);
    pl.mineCool=Math.max(0,pl.mineCool-dt);
  }
  pollPad(dt);
  shake=Math.max(0,shake-dt*2.2);
  touchTick();
  if(playing&&!pickerOpen&&!helpOpen&&!P.dead&&!CINE.on){       // hold to keep firing / placing
    if(mouse1||TOUCH.brk||TOUCH.hold) primaryAction(P);
    if(mouse2||TOUCH.plc) secondaryAction(P);
  }

  for(const pl of players){
    if(playing&&!pl.dead){ pl.regenT+=dt; if(pl.regenT>5&&pl.hp<MAXHP){ pl.regenT=0; heal(1,pl); } }
  }
  if(coop&&playing){                                  // player 2 runs its own physics
    if(!cartOf(P2)&&!vehOf(P2)){
      if(!P2.dead&&!pickerOpen&&!helpOpen) step(P2,dt);
      else aimCamera(P2);
    }
  }
  if(playing&&!pickerOpen&&!helpOpen&&!P.dead&&!cartOf(P)&&!vehOf(P)&&!CINE.on&&!(TITLE.on&&TITLE.swoop<=0)){
    if(steerMode&&!locked){
      // edge-assist: keep turning only when the cursor runs out of screen
      const edge=.86;
      if(Math.abs(mouseNX)>edge) P.yaw   -= Math.sign(mouseNX)*((Math.abs(mouseNX)-edge)/(1-edge))*dt*3.0;
      if(Math.abs(mouseNY)>edge) P.pitch -= Math.sign(mouseNY)*((Math.abs(mouseNY)-edge)/(1-edge))*dt*2.0;
      P.pitch=Math.max(-1.55,Math.min(1.55,P.pitch));
    }
    step(dt);
  }else if(!cartOf(P)&&!vehOf(P)&&!CINE.on){
    if(P.dead) P.vel.set(0,0,0);
    aimCamera(P);
  }
  updateCart(dt);
  if(!CINE.on) updateVehicles(dt);
  if(playing&&!cartOf(P)&&!vehOf(P)&&frame%120===60){
    for(const c of carts){
      const cp=c.mesh.position;
      if(!c.rider&&Math.hypot(cp.x-P.pos.x,cp.z-P.pos.z)<8){ toast('Press R to ride the coaster!'); break; }
    }
  }
  updateChunks();
  updateWeather(dt);
  // highlight
  const hit=(playing&&!P.dead&&!vehOf(P)&&!CINE.on&&P.hotbar[P.selSlot]>=0)?raycast(7,P):null;
  if(hit){ hl.visible=true; hl.position.set(hit.x+.5,hit.y+.5,hit.z+.5); }
  else hl.visible=false;
  updateSky(dt);
  // crosshair is the pointer: hide the OS cursor while playing un-locked
  document.body.style.cursor=(playing&&!pickerOpen&&steerMode&&!locked)?'none':'';
  updateHand(dt);
  updateShots(dt);
  updateFuses(dt);
  updateTimers(dt);
  updateBlasts(dt);
  updateMushrooms(dt);
  const cpos=P.cam.position;
  updateFires(dt,cpos);
  updateLavaFx(dt,cpos);
  updateDebris(dt);
  updateWater(dt);
  updateWaterFx(dt);
  updateFireflies(dt);
  updateBirds(dt);
  updateExplore(dt);
  PS_ADD.update(dt,cpos); PS_ALPHA.update(dt,cpos);
  assignLights(dt,cpos);
  if(frame%30===0) patchSceneMaterials();
  burnEl.style.opacity=(P.burn>0||P.inLava)?'1':'0';
  flushDirty(6);
  if(nukeFlash>0){
    nukeFlash=Math.max(0,nukeFlash-dt*.85);
    if(nukeFlashEl) nukeFlashEl.style.opacity=String(Math.pow(nukeFlash,1.6));
  }
  updateAvatars(dt);
  updateBosses(dt);
  updateCine(dt);
  updateTitle(dt);
  musicTick();
  // hud
  document.getElementById('coords').textContent=
    'XYZ '+Math.floor(P.pos.x)+' '+Math.floor(P.pos.y)+' '+Math.floor(P.pos.z)+
    (P.fly?'  ✈':'')+(P.inWater?'  ~water':'')+'  ★'+EXPLORE.found.length+'/'+LANDMARKS.length+

    (coop?'   2P':'')+'   '+Math.round(1000/Math.max(1,frameMsAvg))+' fps '+QP.name+(renderScale<.99?' '+Math.round(renderScale*100)+'%':'')+'   '+clockText();
  frame++;
}

function fitView(){
  const w=window.innerWidth, h=window.innerHeight;
  renderer.setSize(w,h,false);
  const el=renderer.domElement;
  if(el&&el.style){ el.style.width='100%'; el.style.height='100%'; el.style.display='block'; }
  resizeCams();
}
let lastW=0,lastH=0;
function renderScene(){
  if(NOGL) return;
  const w=window.innerWidth, h=window.innerHeight;
  if(w!==lastW||h!==lastH){ lastW=w; lastH=h; fitView(); }   // keep aspect honest every frame
  lastShake[0]=0; lastShake[1]=0;
  if(shake>0){ lastShake[0]=(Math.random()-.5)*shake*.5; lastShake[1]=(Math.random()-.5)*shake*.5; }
  if(!coop){ if(P.hand) P.hand.visible=playing&&!vehOf(P); if(P2.hand) P2.hand.visible=false; }
  renderFrame(lastDt);
}
let last=performance.now(), lastDt=.016, FROZEN=false;
function loop(){
  requestAnimationFrame(loop);
  const now=performance.now(), dt=(now-last)/1000; last=now;
  const sdt=Math.min(dt,.1);                    // a hitch or a background tab must not teleport fuses, shots and falling water
  const ts=SLOWMO>0?.3:1; if(SLOWMO>0) SLOWMO-=sdt;
  if(!FROZEN) tick(sdt*ts); lastDt=sdt*ts;
  updateDynRes(dt);
  renderScene();
}
if(!NOGL) loop();

/* test hooks */
window.MC={VEH:VEH, interact:interact, vehOf:vehOf, enterVeh:enterVeh, exitVeh:exitVeh, surfaceY:surfaceY, AIRBASE:AIRBASE, CARRIER:CARRIER, NAVY:NAVY,
  KUROGANE:KUROGANE, MAGMA_HALL:MAGMA_HALL, EYRIE:EYRIE, KRAKEN_SITE:KRAKEN_SITE, CV:CV, aimPoint:aimPoint, peekB:peekB, get LOADED_R(){ return LOADED_R; },
  SPAWN:SPAWN, DEPTH:DEPTH, SEA:SEA, WH:WH,
  get P(){ return P; }, get P2(){ return P2; }, get players(){ return players; },
  get coop(){ return coop; }, setCoop:setCoop, fitView:fitView, resizeCams:resizeCams,
  setFrozen:function(v){ FROZEN=v; }, TITLE:TITLE, titleToPlay:titleToPlay, DRAGON:DRAGON, LAIR:LAIR, BOSSES:BOSSES, CINE:CINE, wakeBoss:wakeBoss, killBoss:killBoss, hurtBoss:hurtBoss, skipCine:skipCine, startFight:startFight, KG:KG, BSHOTS:BSHOTS,
  get godMode(){ return godMode; }, setRenderDistance:setRenderDistance,
  get RD(){ return RD; }, get mouseHold(){ return {a:mouse1,b:mouse2}; },
  setMouse:function(a,b){ mouse1=a; mouse2=b; }, setGod:function(v){ godMode=v; for(const q of players) renderHearts(q); }, blasts:blasts, timers:timers,
  fuses:fuses, mushrooms:mushrooms, flushDirty:flushDirty, dirtyChunks:dirtyChunks,
  explode:explode, get nukeFlash(){ return nukeFlash; },
  placeTNTStack:placeTNTStack, bigBlast:bigBlast, countTNTNear:countTNTNear,
  renderScene:renderScene, applyPad:applyPad, carts:carts, cart2:cart2,
  frameAt:frameAt, inGap:inGap, cartOf:cartOf, rideToggle:rideToggle, COASTER:COASTER, cart:cart, rideToggle:rideToggle,
  shots:shots, fuses:fuses, explode:explode,
  primeTNT:primeTNT, fire:fire, meleeSwing:meleeSwing, primaryAction:primaryAction,
  secondaryAction:secondaryAction, damage:damage, respawn:respawn, toggleHelp:toggleHelp,
  pollPad:pollPad, PADS:PADS, towerAt:towerAt, pickMove:pickMove, pickChoose:pickChoose,
  togglePicker:togglePicker, IT:IT, B:B, nameOf:nameOf, get hotbar(){ return P.hotbar; },
  get hp(){ return P.hp; }, get dead(){ return P.dead; }, get helpOpen(){ return helpOpen; },
  get pickerOpen(){ return pickerOpen; },
  villageAt:villageAt, housesOf:housesOf, shipAt:shipAt, templeAt:templeAt,
  spawnBurst:spawnBurst, sfx:sfx, partPool:partPool, step:step, tick:tick, raycast:raycast, getBlock:getBlock, setBlock:setBlock,
  heightAt:heightAt, chunks:chunks, keys:keys, selectSlot:selectSlot,
  get selSlot(){ return P.selSlot; }, startGame:startGame, updateChunks:updateChunks, NOGL:NOGL,
  U:U, SKY:SKY, applyQuality:applyQuality, get QP(){ return QP; }, setTime:function(t){ tod=t; }, get tod(){ return tod; },
  setScale:function(v){ renderScale=v; scaleLocked=true; }, TOUCH:TOUCH, get MOBILE(){ return MOBILE; }, enableTouch:enableTouch, get playing(){ return playing; }, forcePlay:function(){ TITLE.on=false; TITLE.swoop=0; overlay.classList.remove('title'); helpShown=true; locked=true; steerMode=false; playing=true; ovmsg.style.display='block'; overlay.style.display='none'; if(helpOpen){ helpOpen=false; helpEl.style.display='none'; } }, fires:fires, ignite:ignite, explosionFX:explosionFX,
  PS_ADD:PS_ADD, PS_ALPHA:PS_ALPHA, debris:debris, renderFrame:renderFrame, buildChunkMesh:buildChunkMesh, slopeAt:slopeAt, biomeOf:biomeOf, VOLC:VOLC, islandEdge:islandEdge, LANDMARKS:LANDMARKS, EXPLORE:EXPLORE, LIGHTHOUSES:LIGHTHOUSES, CASTLE:CASTLE, GIANT_TREE:GIANT_TREE, SKY_ISLANDS:SKY_ISLANDS, toggleJournal:toggleJournal,
  updateWater:updateWater, get WQ(){ return FW.q; }, get LQ(){ return FLV.q; }, setAurora:function(v){ SKY.aurora=v; U.uAurora.value=v; },
  setWeather:setWeather, WEATHER:WEATHER, strike:strike,
  meteor:function(){ SKY.metT=0; }, WATERY:WATERY, splash:splash, addRipple:addRipple, wakeWater:wakeWater};
