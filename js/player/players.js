'use strict';
/* ====== PLAYERS, AVATARS, CO-OP ====== */
function initPlayers(){
  P=makePlayer(1); P2=makePlayer(2);
  players=[P];
  for(const pl of [P,P2]){
    scene.add(pl.cam);
    const hud=document.getElementById(pl.n===1?'p1hud':'p2hud');
    pl.hudEl=hud;
    pl.heartsEl=hud.querySelector('.hearts2');
    pl.barEl=hud.querySelector('.bar2');
    const av=makeAvatar(pl.n===1?0x2e6b8a:0x7a3a8a);
    pl.avatar=av; pl.avParts=av; scene.add(av.g); av.g.visible=false;
    renderHearts(pl);
  }
  resizeCams();
}
function setCoop(on){
  if(coop===on) return;
  coop=on;
  if(on){
    players=[P,P2];
    P2.pos.set(P.pos.x+2, P.pos.y+1, P.pos.z);
    P2.vel.set(0,0,0); P2.yaw=P.yaw; P2.hp=MAXHP; P2.dead=false;
    document.getElementById('p1hud').className='phud split1';
    document.getElementById('p2hud').className='phud split2';
    document.getElementById('p2hud').style.display='block';
    toast('2-PLAYER CO-OP ON \u2014 P2 uses the controller');
  }else{
    players=[P];
    document.getElementById('p1hud').className='phud';
    document.getElementById('p2hud').className='phud';
    document.getElementById('p2hud').style.display='none';
    toast('Co-op off');
  }
  renderHotbar(); refreshHand(); resizeCams();
  sfx('ride');
}
function resizeCams(){
  // use the actual canvas size, not the window - the two differ inside an iframe
  const el=renderer.domElement;
  const w=(el&&el.clientWidth)||window.innerWidth, h=(el&&el.clientHeight)||window.innerHeight;
  for(const pl of [P,P2]){
    pl.cam.aspect = coop ? (w/(h/2)) : (w/h);
    pl.cam.updateProjectionMatrix();
  }
}
function nearestPlayer(pos){
  let best=P, bd=1e9;
  for(const pl of players){
    if(pl.dead) continue;
    const d=Math.hypot(pl.pos.x-pos.x,pl.pos.z-pos.z);
    if(d<bd){ bd=d; best=pl; }
  }
  return best;
}
function updateAvatars(dt){
  for(const pl of [P,P2]){
    if(!pl.avatar) continue;
    const show=coop&&!pl.dead;
    pl.avatar.g.visible=show;
    if(!show) continue;
    pl.avatar.g.position.set(pl.pos.x,pl.pos.y,pl.pos.z);
    pl.avatar.g.rotation.y=pl.yaw+Math.PI;
    const sp=Math.hypot(pl.vel.x,pl.vel.z);
    const sw=Math.sin(pl.bobT)*Math.min(1,sp/4)*.7;
    pl.avatar.legs[0].rotation.x=sw; pl.avatar.legs[1].rotation.x=-sw;
    pl.avatar.arms[0].rotation.x=-sw*.6; pl.avatar.arms[1].rotation.x=sw*.6;
  }
}

/* ====== HEALTH ====== */
const MAXHP=20;
const flashEl=document.getElementById('dmgflash'), deathEl=document.getElementById('death');
function renderHearts(pl){
  if(!pl.heartsEl) return;
  if(godMode){
    pl.heartsEl.innerHTML='<span style="color:#ffd84a">\u2665\u2665\u2665\u2665\u2665 \u221E</span>';
    return;
  }
  let out='';
  for(let i=0;i<10;i++){ const v=pl.hp-i*2;
    out+='<span style="color:'+(v>=2?'#ff4a4a':(v===1?'#ff9a9a':'#3a1a1a'))+'">'+(v>=1?'\u2665':'\u2661')+'</span>'; }
  pl.heartsEl.innerHTML=out;
}
let godMode=true;                 // unlimited health, on by default
function damage(n,pl){
  pl=pl||P;
  if(godMode) return;
  if(pl.dead||pl.hurtCool>0) return;
  pl.hp-=n; pl.hurtCool=.5; pl.regenT=0;
  flashEl.style.opacity=Math.min(.95,.35+n*.09);
  setTimeout(function(){ flashEl.style.opacity=0; },140);
  sfx('hurt'); renderHearts(pl);
  if(pl.hp<=0) die(pl);
}
function heal(n,pl){ pl=pl||P; pl.hp=Math.min(MAXHP,pl.hp+n); renderHearts(pl); }
function die(pl){
  pl=pl||P;
  if(pl.veh) exitVeh(pl);
  pl.dead=true; pl.hp=0; renderHearts(pl);
  if(pl===P){
    for(const c of carts) if(c.rider===pl){ c.riding=false; c.rider=null; c.air=null; }
    setWind(0);
    deathEl.style.display='flex';
    if(document.exitPointerLock) document.exitPointerLock();
  }else toast('Player 2 died \u2014 press A to respawn');
  sfx('die');
}
function respawn(pl){
  pl=pl||P;
  pl.dead=false; pl.hp=MAXHP; pl.hurtCool=0; pl.regenT=0; renderHearts(pl);
  pl.pos.set(SPAWN.x+(pl.n===2?2:0), heightAt(Math.floor(SPAWN.x),Math.floor(SPAWN.z))+2, SPAWN.z);
  pl.vel.set(0,0,0); pl.fly=false;
  if(pl===P){
    deathEl.style.display='none';
    if(playing) lockPointer();
  }
}
document.getElementById('respawn').addEventListener('click',function(e){ e.stopPropagation(); respawn(P); });
