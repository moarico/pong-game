'use strict';
// ---------- the cut-scene engine ----------
const CINE={on:false, b:null, shots:null, i:0, t:0, fired:0, end:null, total:0};
function cineCam(pos,look,fov){
  const c=P.cam; c.position.copy(pos); c.up.set(0,1,0); c.lookAt(look);
  if(fov&&Math.abs(c.fov-fov)>.05){ c.fov=fov; c.updateProjectionMatrix(); }
}
function playCine(b,shots,end){
  CINE.on=true; CINE.b=b; CINE.shots=shots; CINE.i=0; CINE.t=0; CINE.fired=0; CINE.end=end; CINE.total=0;
  document.body.classList.add('cine'); cineEl.classList.add('on');
  mouse1=false; mouse2=false; P.vel.set(0,0,0);
  if(bossBar) bossBar.style.display='none';
}
function updateCine(dt){
  if(!CINE.on) return;
  const sh=CINE.shots[CINE.i]; CINE.t+=dt; CINE.total+=dt;
  if(sh.ev) for(let j=0;j<sh.ev.length;j++){ const bit=1<<j; if(!(CINE.fired&bit)&&CINE.t>=sh.ev[j][0]){ CINE.fired|=bit; sh.ev[j][1](); } }
  sh.cam(Math.min(1,CINE.t/sh.d),CINE.t);
  if(CINE.t>=sh.d){ CINE.i++; CINE.t=0; CINE.fired=0; if(CINE.i>=CINE.shots.length) endCine(); }
}
function endCine(){
  if(!CINE.on) return;
  CINE.on=false; document.body.classList.remove('cine'); cineEl.classList.remove('on'); hideCard();
  P.cam.fov=75; P.cam.updateProjectionMatrix();
  const e=CINE.end; CINE.end=null; if(e) e();
}
function skipCine(){ if(CINE.on&&CINE.total>.8) endCine(); }
cineEl.addEventListener('pointerdown',function(e){ e.preventDefault(); e.stopPropagation(); skipCine(); });
function showCard(b){
  cardEl.querySelector('.bk').textContent=b.kanji; cardEl.querySelector('.bn').textContent=b.card||b.name; cardEl.querySelector('.bt').textContent=b.card?b.name.replace(b.card,'').replace(/^ the /,'The ')+' \u00b7 '+b.title:b.title;
  cardEl.style.setProperty('--bc',b.color); cardEl.classList.remove('show'); void cardEl.offsetWidth; cardEl.classList.add('show');
}
function hideCard(){ cardEl.classList.remove('show'); }
function showVictory(b){
  victoryEl.querySelector('.vs2').textContent=b.name+' has fallen';
  victoryEl.classList.remove('show'); void victoryEl.offsetWidth; victoryEl.classList.add('show');
  setTimeout(function(){ victoryEl.classList.remove('show'); },5200);
}
// smooth camera helpers for the shots
function ease(k){ return k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2; }
function vlerp(a,b,k,out){ return (out||new THREE.Vector3()).set(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k,a.z+(b.z-a.z)*k); }
// ---------- boss music: taiko, flute and brass, written on the fly ----------
const BMUS={on:false, st:null, next:0, step:0};
function bossMusic(st){ BMUS.on=!!st; BMUS.st=st; BMUS.step=0; if(AC) BMUS.next=AC.currentTime+.08; }
function taiko(t,v,f){
  const A=AC, o=A.createOscillator(), g=A.createGain();
  o.type='sine'; o.frequency.setValueAtTime(f,t); o.frequency.exponentialRampToValueAtTime(f*.42,t+.32);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(v,t+.006); g.gain.exponentialRampToValueAtTime(.001,t+.6);
  o.connect(g); g.connect(master); o.start(t); o.stop(t+.62);
  const n=A.createBufferSource(); n.buffer=noiseB; const fl=A.createBiquadFilter(); fl.type='lowpass'; fl.frequency.value=650;
  const ng=A.createGain(); ng.gain.setValueAtTime(v*.55,t); ng.gain.exponentialRampToValueAtTime(.001,t+.1);
  n.connect(fl); fl.connect(ng); ng.connect(master); n.start(t,Math.random()*.4); n.stop(t+.12);
}
function kaHit(t,v){ const A=AC, n=A.createBufferSource(); n.buffer=noiseB; const f=A.createBiquadFilter(); f.type='bandpass'; f.frequency.value=2600; f.Q.value=2;
  const g=A.createGain(); g.gain.setValueAtTime(v,t); g.gain.exponentialRampToValueAtTime(.001,t+.05); n.connect(f); f.connect(g); g.connect(master); n.start(t,Math.random()*.4); n.stop(t+.06); }
function flute(t,f,d,v){
  const A=AC, o=A.createOscillator(), g=A.createGain(), lfo=A.createOscillator(), lg=A.createGain();
  o.type='sine'; o.frequency.setValueAtTime(f*.985,t); o.frequency.linearRampToValueAtTime(f,t+.08);
  lfo.frequency.value=5.2; lg.gain.setValueAtTime(0,t); lg.gain.linearRampToValueAtTime(f*.014,t+d*.6); lfo.connect(lg); lg.connect(o.frequency);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(v,t+.07); g.gain.setValueAtTime(v,t+d*.75); g.gain.exponentialRampToValueAtTime(.001,t+d);
  o.connect(g); g.connect(master); o.start(t); lfo.start(t); o.stop(t+d+.02); lfo.stop(t+d+.02);
  const n=A.createBufferSource(); n.buffer=noiseB; const bf=A.createBiquadFilter(); bf.type='bandpass'; bf.frequency.value=f*2; bf.Q.value=3;
  const ng=A.createGain(); ng.gain.setValueAtTime(v*.25,t); ng.gain.exponentialRampToValueAtTime(.001,t+d*.6); n.connect(bf); bf.connect(ng); ng.connect(master); n.start(t,Math.random()*.5); n.stop(t+d);
}
function brass(t,f,d,v){
  const A=AC, g=A.createGain(), lp=A.createBiquadFilter(); lp.type='lowpass'; lp.frequency.setValueAtTime(300,t); lp.frequency.exponentialRampToValueAtTime(2200,t+.12); lp.frequency.exponentialRampToValueAtTime(700,t+d);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(v,t+.05); g.gain.exponentialRampToValueAtTime(.001,t+d);
  for(const m of [1,1.5,2.003]){ const o=A.createOscillator(); o.type='sawtooth'; o.frequency.value=f*m; o.connect(lp); o.start(t); o.stop(t+d+.02); }
  lp.connect(g); g.connect(master);
}
function droneN(t,f,d,v){ const A=AC, o=A.createOscillator(), lp=A.createBiquadFilter(), g=A.createGain(); o.type='sawtooth'; o.frequency.value=f; lp.type='lowpass'; lp.frequency.value=260;
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(v,t+d*.3); g.gain.exponentialRampToValueAtTime(.001,t+d); o.connect(lp); lp.connect(g); g.connect(master); o.start(t); o.stop(t+d+.02); }
function gongAt(t,v){ const A=AC; [1,1.48,2.06,2.74,3.39,4.12].forEach(function(m,i){ const o=A.createOscillator(), g=A.createGain(); o.type='sine'; o.frequency.value=72*m;
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(v/(1+i*.6),t+.02+i*.01); g.gain.exponentialRampToValueAtTime(.001,t+4.5-i*.4); o.connect(g); g.connect(master); o.start(t); o.stop(t+4.6); }); }
const MUSIC={
  shogun:{bpm:116, root:146.8, scale:[0,1,5,7,8,12,13,17], don:[0,3,6,8,11,14], ka:[2,5,9,13,15], mel:[0,null,null,2,null,3,null,null,4,null,3,null,2,null,1,null, 5,null,4,null,3,null,null,2,3,null,2,null,1,null,0,null], inst:'flute'},
  dragon:{bpm:138, root:110, scale:[0,3,5,7,10,12,15], don:[0,4,8,10,12,14], ka:[2,6,11,15], mel:[0,null,null,null,2,null,3,null,4,null,null,null,3,null,2,null, 0,null,null,null,5,null,4,null,3,null,2,null,1,null,null,null], inst:'brass'},
  titan:{bpm:92, root:73.4, scale:[0,1,3,7,8,12], don:[0,6,8,11,14], ka:[4,12], mel:[0,null,null,null,null,null,1,null,0,null,null,null,4,null,3,null, 0,null,null,null,null,null,1,null,2,null,null,null,1,null,0,null], inst:'brass'},
  kraken:{bpm:100, root:98, scale:[0,2,3,6,7,8,11,12], don:[0,7,10,14], ka:[3,11], mel:[0,null,null,1,null,null,2,null,null,3,null,null,4,null,3,null, 2,null,null,1,null,null,0,null,null,6,null,null,5,null,4,null], inst:'flute'}
};
function bossMusicTick(){
  const A=AC; if(!A||!master||!BMUS.on) return;
  const st=BMUS.st, spb=60/st.bpm/4;
  if(BMUS.next<A.currentTime) BMUS.next=A.currentTime+.02;
  while(BMUS.next<A.currentTime+.25){
    const t=BMUS.next, s=BMUS.step%32, s16=s%16;
    if(st.don.indexOf(s16)>=0) taiko(t,s16===0?.55:.38,s16===0?82:96);
    if(st.ka.indexOf(s16)>=0) kaHit(t,.09);
    if(s===0) droneN(t,st.root/2,spb*32,.05);
    const m=st.mel[s]; if(m!==null&&m!==undefined){ const f=st.root*Math.pow(2,st.scale[m%st.scale.length]/12)*(st.inst==='flute'?2:1);
      if(st.inst==='flute') flute(t,f,spb*3.2,.075); else brass(t,f,spb*2.6,.05); }
    BMUS.next+=spb; BMUS.step++;
  }
}
