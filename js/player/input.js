'use strict';
/* ============================== INPUT ============================== */
const helpEl=document.getElementById('help');
let helpOpen=false, helpShown=false;
function toggleHelp(force){
  helpOpen=(force===undefined)?!helpOpen:force;
  helpEl.style.display=helpOpen?'block':'none';
  if(helpOpen&&document.exitPointerLock) document.exitPointerLock();
  else if(!helpOpen&&playing&&!pickerOpen&&!P.dead) lockPointer();
}
const overlay=document.getElementById('overlay');
const ovmsg=document.getElementById('ovmsg');
let playing=false, locked=false, steerMode=false, mouseNX=0, mouseNY=0, lastCX=null, lastCY=null;

function lockPointer(){
  if(TOUCH.on) return;                              // touch screens look with a thumb, not a locked mouse
  const el=renderer.domElement;
  if(el&&el.requestPointerLock){ try{ el.requestPointerLock(); }catch(e){ steerMode=true; } }
  else steerMode=true;
}
function startGame(){
  const fromTitle=TITLE.on; if(fromTitle) titleToPlay();
  overlay.classList.remove('title'); overlay.classList.add('bg');
  playing=true;
  overlay.style.display='none';
  ovmsg.style.display='block';
  document.getElementById('splash').style.display='none';
  lockPointer();
  if(TOUCH.on){                                     // phones: go full screen and sideways when the browser allows it
    try{ const de=document.documentElement;
      if(de.requestFullscreen&&!document.fullscreenElement) de.requestFullscreen({navigationUI:'hide'}).then(function(){
        try{ screen.orientation.lock('landscape').catch(function(){}); }catch(e){} }).catch(function(){}); }catch(e){}
  }
  fitView();
  blip(520,.12,'triangle',.2);
  ac(); nextNote=0;
  if(!helpShown){ helpShown=true; if(fromTitle) TITLE.help=true; else setTimeout(function(){ toggleHelp(true); },260); }
  if(fromTitle) return;
  toastEl.textContent='Explore! Villages, ships, caves, a giant temple, and a roller coaster await';
  toastEl.style.opacity=1;
  clearTimeout(toastTimer); toastTimer=setTimeout(function(){ toastEl.style.opacity=0; },5000);
}
document.getElementById('playbtn').addEventListener('click',function(e){ e.stopPropagation(); startGame(); });
overlay.addEventListener('click',function(){ if(overlay.style.display!=='none') startGame(); });

document.addEventListener('pointerlockchange',function(){
  locked=document.pointerLockElement===renderer.domElement;
  lastCX=null; lastCY=null;
  if(!locked&&playing&&!pickerOpen&&!steerMode&&!helpOpen&&!P.dead){ overlay.style.display='flex'; playing=false; }
});
document.addEventListener('pointerlockerror',function(){ steerMode=true; });

document.addEventListener('mousemove',function(e){
  if(locked){
    P.yaw   -= e.movementX*.0022;
    P.pitch -= e.movementY*.0022;
  }else if(steerMode&&playing&&!pickerOpen){
    if(lastCX!==null){
      P.yaw   -= (e.clientX-lastCX)*.003;   // 1:1 — camera follows the mouse
      P.pitch -= (e.clientY-lastCY)*.003;
    }
    lastCX=e.clientX; lastCY=e.clientY;
    mouseNX=(e.clientX/window.innerWidth)*2-1;   // for edge-assist only
    mouseNY=(e.clientY/window.innerHeight)*2-1;
  }
  P.pitch=Math.max(-1.55,Math.min(1.55,P.pitch));
});

function primaryAction(pl){
  pl=pl||P;
  if(pl.dead||!playing||pickerOpen) return;
  if(vehOf(pl)){ pl.vfire=.15; return; }
  const it=pl.hotbar[pl.selSlot];
  if(it===IT.RIFLE){ if(pl.fireCool<=0){ fire('bullet',pl); pl.fireCool=.11; } return; }
  if(it===IT.ROCKET){ if(pl.fireCool<=0){ fire('rocket',pl); pl.fireCool=.17; } return; }
  if(it===IT.BOW){ if(pl.fireCool<=0){ fire('arrow',pl); pl.fireCool=.42; } return; }
  if(pl.mineCool>0) return;
  pl.mineCool=.22;                                  // one click breaks one block; holding keeps a steady pace
  if(it===IT.SWORD&&meleeSwing(pl)) return;
  const hit=raycast(7,pl);
  if(hit&&hit.b!==B.BEDROCK){
    if(hit.b===B.FIRE){ douse(hit.x,hit.y,hit.z); sfx('sizzle'); handSwing(pl); return; }
    if(hit.b===B.TNT||hit.b===B.NUKE){ primeTNT(hit.x,hit.y,hit.z); handSwing(pl); return; }
    if(hit.b===B.CHEST){ openChest(hit.x,hit.y,hit.z); handSwing(pl); return; }
    setBlock(hit.x,hit.y,hit.z,B.AIR); sfx('break'); spawnBurst(hit.x,hit.y,hit.z,hit.b); handSwing(pl);
  }else handSwing(pl);
}
function secondaryAction(pl){
  pl=pl||P;
  if(pl.dead||!playing||pickerOpen) return;
  if(vehOf(pl)){ pl.valt=.15; return; }
  const it=pl.hotbar[pl.selSlot];
  if(it<0){ if(it===IT.BOW&&pl.fireCool<=0){ fire('arrow',pl); pl.fireCool=.42; } return; }
  if(pl.placeCool>0) return;
  pl.placeCool=(it===B.NUKE||it===B.TNT1K)?.10:.13;     // holding the button lays them down fast
  const hit=raycast(7,pl);
  if(!hit) return;
  let px2=hit.x+hit.nx, py=hit.y+hit.ny, pz=hit.z+hit.nz;
  if(isPlant(hit.b)||hit.b===B.FIRE){ px2=hit.x; py=hit.y; pz=hit.z; }   // grass and flames get replaced, like Minecraft
  const t=getBlock(px2,py,pz);
  if(!replaceable(t)) return;
  if(it===B.TNT1K){ placeTNTStack(px2,py,pz); handSwing(pl); return; }
  if(it===B.FIRE){ if(t===B.FIRE) return; if(ignite(px2,py,pz,10+Math.random()*10)){ sfx('ignite'); handSwing(pl); } return; }
  if(t===B.FIRE) douse(px2,py,pz);
  const put=it===B.WATER?B.SPRING:it;
  const blocked=players.some(function(q){
    return DEFS[it].solid &&
      px2+1>q.pos.x-HALF && px2<q.pos.x+HALF &&
      pz+1>q.pos.z-HALF && pz<q.pos.z+HALF &&
      py+1>q.pos.y && py<q.pos.y+PH; });
  if(!blocked){ setBlock(px2,py,pz,put); sfx('place'); handSwing(pl); }
}
let mouse1=false, mouse2=false;
document.addEventListener('mousedown',function(e){
  if(!playing||pickerOpen||P.dead) return;
  if(performance.now()-TOUCH.lastT<900) return;     // a tap's leftover mouse event, already handled as touch
  if(CINE.on){ skipCine(); return; }
  if(!locked&&!steerMode) lockPointer();
  if(e.button===0){ mouse1=true; primaryAction(); }
  else if(e.button===2){ mouse2=true; secondaryAction(); }
});
document.addEventListener('mouseup',function(e){
  if(e.button===0) mouse1=false;
  if(e.button===2) mouse2=false;
});
window.addEventListener('blur',function(){ mouse1=false; mouse2=false; });
document.addEventListener('contextmenu',function(e){ e.preventDefault(); });

const KEYMAP={ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD'};
document.addEventListener('keydown',function(e){
  keys[KEYMAP[e.code]||e.code]=true;
  if(KEYMAP[e.code]||e.code==='Space') e.preventDefault();
  if(e.repeat&&!(pickerOpen&&KEYMAP[e.code])) return;   // auto-repeat may scroll the picker, never re-fire a toggle
  if(CINE.on){ if(e.code==='Space'||e.code==='Enter'||e.code==='KeyE') skipCine(); return; }
  if(e.code==='KeyR'&&playing&&!pickerOpen&&!P.dead) interact(P);
  if(e.code==='KeyF'&&vehOf(P)) P.vcam=P.vcam?0:1;
  if(e.code==='KeyB'&&vehOf(P)) P.vbomb=true;
  if(e.code==='Space'&&!vehOf(P)){
    const now=performance.now();
    if(now-lastSpace<280){ P.fly=!P.fly; P.vel.y=0; toast(P.fly?'Flying ON':'Flying OFF'); blip(P.fly?700:350,.1,'triangle',.18); }
    lastSpace=now;
  }
  if(e.code==='KeyE'&&playing&&!P.dead){ togglePicker(!pickerOpen); }
  if(e.code==='KeyH'){ toggleHelp(); }
  if(e.code==='KeyC'&&playing){ setCoop(!coop); }
  if(e.code==='KeyV'){ setRenderDistance(RDi+1); }
  if(e.code==='KeyQ'){ applyQuality(QI+1); }
  if(e.code==='KeyT'){ nextTimeOfDay(); }
  if(e.code==='KeyY'){ setWeather(WEATHER.state+1); }
  if(e.code==='KeyJ'){ toggleJournal(); }
  if(e.code==='KeyG'){
    godMode=!godMode;
    for(const pl of players){ pl.hp=MAXHP; pl.dead=false; renderHearts(pl); }
    document.getElementById('death').style.display='none';
    toast(godMode?'GOD MODE ON \u2014 unlimited health':'God mode OFF');
  }
  if(pickerOpen){
    if(e.code==='ArrowRight') pickMove(1);
    else if(e.code==='ArrowLeft') pickMove(-1);
    else if(e.code==='ArrowDown') pickMove(6);
    else if(e.code==='ArrowUp') pickMove(-6);
    else if(e.code==='Enter') pickChoose();
  }
  if(e.code==='KeyM'){ musicOn=!musicOn; toast(musicOn?'Music ON':'Music OFF'); }
  if(e.code==='Escape'&&pickerOpen){ togglePicker(false); }
  if(e.code.indexOf('Digit')===0){
    const n=parseInt(e.code.slice(5),10);
    if(n>=1&&n<=9) selectSlot(n-1);
  }
});
document.addEventListener('keyup',function(e){ keys[KEYMAP[e.code]||e.code]=false; });
document.addEventListener('wheel',function(e){
  if(!playing) return;
  selectSlot((P.selSlot+(e.deltaY>0?1:-1)+9)%9,P);
});
window.addEventListener('resize',function(){
  renderer.setSize(window.innerWidth,window.innerHeight);
  resizeCams();
});
