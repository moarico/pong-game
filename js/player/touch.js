'use strict';
/* ============================== TOUCH (phones & tablets) ============================== */
// left thumb: a stick that appears wherever it lands; right thumb: drag to look, tap to break, hold still to keep breaking
const TOUCH={on:false, lastT:-1e9, joy:null, jx:0, jy:0, fx:0, fz:0, sprint:false, look:null, lx:0, ly:0, lt:0, moved:0, hold:false,
  jump:false, down:false, brk:false, plc:false, flyShown:null, slotT:0, slotI:-1};
const touchEl=document.getElementById('touch'), tjoy=document.getElementById('tjoy'), tknob=document.getElementById('tknob'), flyBtn=document.getElementById('tb-fly');
function joyIdle(){
  tjoy.classList.remove('on'); tknob.style.transform='';
  tjoy.style.left=Math.max(80,innerWidth*.12)+'px';
  tjoy.style.top=(innerHeight-Math.max(96,innerHeight*.26)-(innerHeight>innerWidth?56:0))+'px';
}
function enableTouch(){
  if(TOUCH.on) return;
  TOUCH.on=true; steerMode=false;
  document.body.classList.add('touch'); joyIdle();
}
function touchRelease(){
  TOUCH.joy=null; TOUCH.look=null; TOUCH.fx=TOUCH.fz=0; TOUCH.sprint=TOUCH.hold=TOUCH.jump=TOUCH.down=TOUCH.brk=TOUCH.plc=false;
  joyIdle(); document.querySelectorAll('.tbtn.on,.tsm.on').forEach(function(b){ b.classList.remove('on'); });
}
function toggleFly(pl){ pl=pl||P; pl.fly=!pl.fly; pl.vel.y=0; toast(pl.fly?'Flying ON':'Flying OFF'); blip(pl.fly?700:350,.1,'triangle',.18); }
function touchTick(){
  if(!TOUCH.on) return;
  if(TOUCH.look!==null&&!TOUCH.hold&&TOUCH.moved<14&&performance.now()-TOUCH.lt>420) TOUCH.hold=true;
  const dn=P.fly||P.inWater;
  if(TOUCH.flyShown!==dn+'|'+P.fly){ TOUCH.flyShown=dn+'|'+P.fly; document.body.classList.toggle('flying',dn); flyBtn.classList.toggle('lit',P.fly); }
}
window.addEventListener('pointerdown',function(e){ if(e.pointerType!=='mouse'){ TOUCH.lastT=performance.now(); enableTouch(); } },true);
window.addEventListener('pointerup',function(e){ if(e.pointerType!=='mouse') TOUCH.lastT=performance.now(); },true);
touchEl.addEventListener('pointerdown',function(e){
  if(e.pointerType==='mouse') return;
  e.preventDefault();
  if(!playing||pickerOpen||helpOpen) return;
  const x=e.clientX, y=e.clientY;
  if(TOUCH.joy===null&&x<innerWidth*.42&&y>innerHeight*.28){
    TOUCH.joy=e.pointerId; TOUCH.jx=x; TOUCH.jy=y;
    tjoy.style.left=x+'px'; tjoy.style.top=y+'px'; tjoy.classList.add('on');
  }else if(TOUCH.look===null){
    TOUCH.look=e.pointerId; TOUCH.lx=x; TOUCH.ly=y; TOUCH.lt=performance.now(); TOUCH.moved=0; TOUCH.hold=false;
  }else return;
  try{ touchEl.setPointerCapture(e.pointerId); }catch(err){}
},{passive:false});
touchEl.addEventListener('pointermove',function(e){
  if(e.pointerId===TOUCH.joy){
    let dx=e.clientX-TOUCH.jx, dy=e.clientY-TOUCH.jy; const R=56, d=Math.hypot(dx,dy);
    TOUCH.sprint=d>R*1.2;                                  // pushed past the rim: run
    if(d>R){ dx*=R/d; dy*=R/d; }
    TOUCH.fx=dx/R; TOUCH.fz=dy/R;
    tknob.style.transform='translate('+dx+'px,'+dy+'px)';
  }else if(e.pointerId===TOUCH.look){
    const dx=e.clientX-TOUCH.lx, dy=e.clientY-TOUCH.ly, k=3.3/Math.max(innerWidth,innerHeight);
    TOUCH.lx=e.clientX; TOUCH.ly=e.clientY; TOUCH.moved+=Math.abs(dx)+Math.abs(dy);
    P.yaw-=dx*k; P.pitch=Math.max(-1.55,Math.min(1.55,P.pitch-dy*k));
  }
},{passive:false});
function touchEnd(e){
  if(e.pointerId===TOUCH.joy){ TOUCH.joy=null; TOUCH.fx=TOUCH.fz=0; TOUCH.sprint=false; joyIdle(); }
  else if(e.pointerId===TOUCH.look){
    if(!TOUCH.hold&&TOUCH.moved<14&&performance.now()-TOUCH.lt<350&&playing&&!pickerOpen) primaryAction(P);   // a quick tap
    TOUCH.look=null; TOUCH.hold=false;
  }
}
touchEl.addEventListener('pointerup',touchEnd); touchEl.addEventListener('pointercancel',touchEnd);
function tbtn(id,down,up){
  const el=document.getElementById(id);
  el.addEventListener('pointerdown',function(e){
    e.preventDefault(); e.stopPropagation(); el.classList.add('on');
    try{ el.setPointerCapture(e.pointerId); }catch(err){}
    if(down) down();
  });
  const end=function(e){ e.stopPropagation(); el.classList.remove('on'); if(up) up(); };
  el.addEventListener('pointerup',end); el.addEventListener('pointercancel',end);
}
const canAct=function(){ return playing&&!P.dead&&!pickerOpen&&!helpOpen; };
tbtn('tb-jump',function(){ TOUCH.jump=true; const now=performance.now(); if(now-lastSpace<350&&canAct()&&!vehOf(P)) toggleFly(); lastSpace=now; },function(){ TOUCH.jump=false; });
tbtn('tb-break',function(){ if(canAct()) primaryAction(P); TOUCH.brk=true; },function(){ TOUCH.brk=false; });
tbtn('tb-place',function(){ if(canAct()) secondaryAction(P); TOUCH.plc=true; },function(){ TOUCH.plc=false; });
tbtn('tb-fly',function(){ if(!canAct()) return; if(vehOf(P)) P.vbomb=true; else toggleFly(); });
tbtn('tb-down',function(){ TOUCH.down=true; },function(){ TOUCH.down=false; });
tbtn('tb-blocks',function(){ if(playing&&!P.dead) togglePicker(!pickerOpen); });
tbtn('tb-ride',function(){ if(canAct()) interact(P); });
tbtn('tb-time',function(){ nextTimeOfDay(); });
tbtn('tb-weather',function(){ setWeather(WEATHER.state+1); });
tbtn('tb-gfx',function(){ applyQuality(QI+1); });
tbtn('tb-help',function(){ toggleHelp(); });
tbtn('tb-journal',function(){ toggleJournal(); });
tbtn('tb-pause',function(){ touchRelease(); if(pickerOpen) togglePicker(false); overlay.style.display='flex'; ovmsg.style.display='block'; playing=false; });
// tap a hotbar slot to use it, double-tap it to swap what is in it
P.barEl.addEventListener('pointerdown',function(e){
  const sl=e.target.closest('.slot'); if(!sl) return;
  e.preventDefault(); e.stopPropagation();
  const i=Array.prototype.indexOf.call(P.barEl.children,sl); if(i<0) return;
  const now=performance.now();
  if(i===TOUCH.slotI&&now-TOUCH.slotT<350&&playing&&!P.dead){ selectSlot(i,P); togglePicker(true); }
  else selectSlot(i,P);
  TOUCH.slotI=i; TOUCH.slotT=now;
});
// a tap on the controls must not turn into a click on whatever menu it just opened underneath the finger
['touchstart','touchend'].forEach(function(t){
  touchEl.addEventListener(t,function(e){ if(e.cancelable) e.preventDefault(); },{passive:false});
  P.barEl.addEventListener(t,function(e){ if(e.cancelable) e.preventDefault(); },{passive:false});
});
document.getElementById('pclose').addEventListener('click',function(e){ e.stopPropagation(); togglePicker(false); });
helpEl.addEventListener('click',function(){ if(TOUCH.on&&helpOpen) toggleHelp(false); });
document.getElementById('journal').addEventListener('click',function(){ if(TOUCH.on) toggleJournal(false); });
window.addEventListener('resize',function(){ if(TOUCH.on&&TOUCH.joy===null) joyIdle(); });
if(MOBILE) enableTouch();
