'use strict';
/* ============================== XBOX CONTROLLER ============================== */
const padEl=document.getElementById('pad');
const PADS={};
function dz(v,d){ d=d||.18; return Math.abs(v)<d?0:(v-Math.sign(v)*d)/(1-d); }
function padList(){
  const out=[];
  try{
    const gps=navigator.getGamepads?navigator.getGamepads():[];
    for(let i=0;i<gps.length;i++) if(gps[i]&&gps[i].connected) out.push(gps[i]);
  }catch(e){}
  return out;
}
window.addEventListener('gamepadconnected',function(){
  padEl.style.display='block';
  const n=padList().length;
  padEl.textContent='\uD83C\uDFAE '+n+' controller'+(n>1?'s':'');
  toast(n>1?'2nd controller \u2014 press C for co-op':'Controller connected!');
});
window.addEventListener('gamepaddisconnected',function(){
  if(padList().length===0){ padEl.style.display='none'; }
  toast('Controller disconnected');
});
function padState(gp,pl){
  let st=PADS[pl.n];
  if(!st){ st=PADS[pl.n]={prev:[],lastA:0}; }
  return st;
}
// runs one controller against one player
function applyPad(gp,pl,dt){
  const st=padState(gp,pl);
  const ax=gp.axes||[], bt=gp.buttons||[];
  const down=function(i){ return !!(bt[i]&&(bt[i].pressed||bt[i].value>.5)); };
  const hit=function(i){ return down(i)&&!st.prev[i]; };
  const commit=function(){ for(let i=0;i<20;i++) st.prev[i]=down(i); };
  pl.input.fx=0; pl.input.fz=0; pl.input.jump=false; pl.input.sprint=false;

  if(hit(8)){ toggleHelp(); commit(); return; }
  if(hit(3)&&playing&&!pl.dead&&pl===P){ togglePicker(!pickerOpen); commit(); return; }
  if(pickerOpen){
    if(pl===P){
      if(hit(15)) pickMove(1);
      if(hit(14)) pickMove(-1);
      if(hit(13)) pickMove(6);
      if(hit(12)) pickMove(-6);
      if(hit(0)) pickChoose();
    }
    commit(); return;
  }
  if(pl.dead){ if(hit(0)) respawn(pl); commit(); return; }
  if(CINE.on){ if(hit(0)) skipCine(); commit(); return; }
  if(!playing){ if(hit(0)) startGame(); commit(); return; }
  if(hit(9)&&pl===P){ overlay.style.display='flex'; playing=false; commit(); return; }

  pl.input.fx=dz(ax[0]||0); pl.input.fz=dz(ax[1]||0);
  const lookX=dz(ax[2]||0,.16), lookY=dz(ax[3]||0,.16);
  pl.yaw   -= lookX*Math.abs(lookX)*dt*4.4;
  pl.pitch -= lookY*Math.abs(lookY)*dt*3.4;
  pl.pitch=Math.max(-1.55,Math.min(1.55,pl.pitch));
  pl.input.sprint=down(10);
  pl.input.jump=down(0);
  if(hit(1)&&vehOf(pl)) pl.vbomb=true;
  if(hit(0)&&!vehOf(pl)){
    const now=performance.now();
    if(now-st.lastA<300){ pl.fly=!pl.fly; pl.vel.y=0; if(pl===P) toast(pl.fly?'Flying ON':'Flying OFF'); }
    st.lastA=now;
  }
  if(hit(2)) interact(pl);
  if(hit(5)) selectSlot((pl.selSlot+1)%9,pl);
  if(hit(4)) selectSlot((pl.selSlot+8)%9,pl);
  if(down(7)) primaryAction(pl);
  if(down(6)) secondaryAction(pl);          // hold LT to keep placing
  commit();
}
function pollPad(dt){
  const gps=padList();
  // auto-enable co-op the moment a second controller shows up
  if(gps.length>=2&&!coop) setCoop(true);
  for(const pl of [P,P2]){ pl.input.fx=0; pl.input.fz=0; pl.input.jump=false; pl.input.sprint=false; }
  if(!gps.length) return;
  if(coop){
    // 2 pads: P1=pad0, P2=pad1.  1 pad: P1 on keyboard+mouse, P2 on the pad.
    if(gps.length>=2){ applyPad(gps[0],P,dt); applyPad(gps[1],P2,dt); }
    else applyPad(gps[0],P2,dt);
  }else{
    applyPad(gps[0],P,dt);
  }
}
