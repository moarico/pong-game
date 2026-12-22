'use strict';
// ---------- the life of a boss ----------
function makeBoss(o){
  const b=Object.assign({state:'sleep', t:0, seen:false, parts:[], phase:1, hurtT:0, shown:true, vis:600, introT:0},o);
  b.hp=b.maxhp; BOSSES.push(b); return b;
}
function bossBarShow(b){
  barBoss=b; bossName.innerHTML='<span class="bkj">'+b.kanji+'</span>'+b.name.toUpperCase();
  bossBar.style.setProperty('--bc',b.color); bossBar.style.display='block'; bossFill.style.width=Math.max(0,b.hp/b.maxhp*100)+'%';
}
function wakeBoss(b){
  b.state='intro'; b.introT=0;
  if(b.seen){ startFight(b); return; }
  b.seen=true; playCine(b,b.cine(),function(){ startFight(b); });
}
function startFight(b){
  b.state='fight'; b.introT=99; if(b.onFight) b.onFight();
  bossBarShow(b); bossMusic(MUSIC[b.music]);
  if(!CINE.on) toast(b.kanji+'  '+b.name+' — '+b.title);
}
function resetBoss(b){
  b.state='sleep'; b.hp=b.maxhp; b.phase=1; if(b.reset) b.reset();
  if(barBoss===b){ bossBar.style.display='none'; barBoss=null; }
  bossMusic(null); toast(b.name+' returns to its slumber...');
}
function killBoss(b){
  b.state='dying'; b.dieT=b.dieDur||4; SLOWMO=1.4;
  if(barBoss===b){ bossBar.style.display='none'; barBoss=null; }
  bossMusic(null); if(AC) gongAt(AC.currentTime+.05,.35); sfx('roar');
  setTimeout(function(){ showVictory(b); sfx('found'); },900);
  if(EXPLORE.bosses.indexOf(b.id)<0){ EXPLORE.bosses.push(b.id); saveExplore(); }
  if(b.onDeath) b.onDeath();
}
function updateBosses(dt){
  updateBossShots(dt);
  for(const b of BOSSES){
    const far=Math.hypot(b.home.x-P.pos.x,b.home.z-P.pos.z)>b.vis;
    if(far&&b.state!=='fight'&&b.state!=='dying'){ if(b.shown){ b.shown=false; b.show(false); } continue; }
    if(!b.shown&&b.state!=='dead'){ b.shown=true; b.show(true); }
    b.t+=dt; b.hurtT=Math.max(0,b.hurtT-dt);
    if(b.state==='sleep'){ b.sleep(dt); if(!CINE.on&&playing&&!P.dead&&b.trigger(P)) wakeBoss(b); }
    else if(b.state==='intro'){ b.introT+=dt; b.intro(dt,b.introT); }
    else if(b.state==='fight'){ b.fight(dt); const tp=bossTarget(b); if(!tp||!b.leash(tp)) resetBoss(b); }
    else if(b.state==='dying'){ b.dieT-=dt; b.dying(dt); if(b.dieT<=0){ b.state='dead'; b.shown=false; b.show(false); } }
  }
}
function bossShots4(b){                                     // the standard wake-up: wide, the eye, the rising, the name
  const I=b.cineSpots();
  return [
    {d:3.2, cam:function(k){ cineCam(vlerp(I.wideA,I.wideB,ease(k),_bv3),I.wideLook,I.wideFov||48); }, ev:[[0,function(){ if(AC) gongAt(AC.currentTime+.02,.3); }]]},
    {d:2.4, cam:function(k){ cineCam(vlerp(I.eyeA,I.eyeB,k,_bv3),I.eyeLook(),I.eyeFov||32); }, ev:[[1.0,function(){ b.eyesOpen=1; sfx('sting'); }]]},
    {d:3.2, cam:function(k){ cineCam(I.riseCam(k),I.riseLook(k),I.riseFov||58); }, ev:[[1.6,function(){ sfx('roar'); sfx('quake'); shake=Math.max(shake,1.3); }]]},
    {d:3.8, cam:function(k){ cineCam(I.orbit(k),I.orbitLook(k),I.orbitFov||52); }, ev:[[.15,function(){ showCard(b); if(AC) taiko(AC.currentTime+.02,.7,70); }],[3.5,hideCard]]}
  ];
}
