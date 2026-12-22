'use strict';
/* ============================== SOUND ENGINE ============================== */
let AC=null, master=null, noiseB=null, windG=null, musicOn=true, nextNote=0;
function ac(){
  try{
    if(!AC){
      const C=window.AudioContext||window.webkitAudioContext; if(!C) return null;
      AC=new C();
      master=AC.createGain(); master.gain.value=.6; master.connect(AC.destination);
      const len=AC.sampleRate; noiseB=AC.createBuffer(1,len,AC.sampleRate);
      const d2=noiseB.getChannelData(0);
      for(let i=0;i<len;i++) d2[i]=Math.random()*2-1;
    }
    if(AC.state==='suspended') AC.resume();
    return AC;
  }catch(e){ return null; }
}
function tone(freq,dur,type,vol,slide){
  const A=ac(); if(!A) return;
  const o=A.createOscillator(), g=A.createGain();
  o.type=type||'square'; o.frequency.setValueAtTime(freq,A.currentTime);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),A.currentTime+dur);
  g.gain.setValueAtTime(vol||.15,A.currentTime);
  g.gain.exponentialRampToValueAtTime(.001,A.currentTime+dur);
  o.connect(g); g.connect(master); o.start(); o.stop(A.currentTime+dur+.02);
}
function blip(freq,dur,type,vol){ tone(freq,dur,type,vol); }
function noiseHit(dur,freq,vol,slideTo){
  const A=ac(); if(!A) return;
  const src=A.createBufferSource(); src.buffer=noiseB; src.loop=true;
  src.playbackRate.value=.8+Math.random()*.4;
  const f=A.createBiquadFilter(); f.type='lowpass'; f.frequency.setValueAtTime(freq,A.currentTime); f.Q.value=1;
  if(slideTo) f.frequency.exponentialRampToValueAtTime(slideTo,A.currentTime+dur);
  const g=A.createGain(); g.gain.setValueAtTime(vol,A.currentTime);
  g.gain.exponentialRampToValueAtTime(.001,A.currentTime+dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(0,Math.random()*.5); src.stop(A.currentTime+dur+.02);
}
function setWind(level){
  const A=ac(); if(!A) return;
  if(!windG){
    const src=A.createBufferSource(); src.buffer=noiseB; src.loop=true;
    const f=A.createBiquadFilter(); f.type='bandpass'; f.frequency.value=650; f.Q.value=.6;
    windG=A.createGain(); windG.gain.value=0;
    src.connect(f); f.connect(windG); windG.connect(master); src.start();
  }
  windG.gain.linearRampToValueAtTime(Math.min(.4,level*.4), A.currentTime+.12);
}
let fallG=null;
function setFallNoise(level){
  const A=AC; if(!A||!master) return;              // never start audio from the game loop
  if(!fallG){
    const src=A.createBufferSource(); src.buffer=noiseB; src.loop=true; src.playbackRate.value=.7;
    const f=A.createBiquadFilter(); f.type='lowpass'; f.frequency.value=1300; f.Q.value=.3;
    fallG=A.createGain(); fallG.gain.value=0;
    src.connect(f); f.connect(fallG); fallG.connect(master); src.start();
  }
  fallG.gain.setTargetAtTime(Math.min(.3,level*.3),A.currentTime,.3);
}
function sfx(name){
  switch(name){
    case 'break':  noiseHit(.14,1100,.45,300); tone(150,.08,'square',.12,-70); break;
    case 'place':  noiseHit(.05,2400,.2); tone(330,.05,'square',.1); break;
    case 'step':   noiseHit(.04,500+Math.random()*420,.09); break;
    case 'jump':   tone(300,.1,'triangle',.1,260); break;
    case 'land':   noiseHit(.13,300,.32); tone(95,.1,'sine',.18,-40); break;
    case 'splash': noiseHit(.3,2200,.3,500); tone(220,.18,'sine',.1,-120); break;
    case 'thunder': noiseHit(3.2,240,.5,45); tone(38,2.6,'sine',.22,-8); break;
    case 'chime':  tone(784,.35,'triangle',.12); setTimeout(function(){ tone(988,.35,'triangle',.12); },110); setTimeout(function(){ tone(1319,.6,'triangle',.12); },220); break;
    case 'found':  tone(523,.5,'sine',.12); setTimeout(function(){ tone(659,.5,'sine',.12); },150); setTimeout(function(){ tone(784,.5,'sine',.12); },300); setTimeout(function(){ tone(1047,.9,'sine',.14); },450); break;
    case 'thunderNear': noiseHit(.25,5000,.6,900); noiseHit(3.4,420,.7,50); tone(46,2.8,'sine',.3,-14); break;
    case 'clack':  noiseHit(.025,3200,.22); break;
    case 'ride':   tone(620,.12,'triangle',.2,160); break;
    case 'swing':  noiseHit(.09,900,.16,300); break;
    case 'shoot':  noiseHit(.07,3000,.34,600); tone(210,.07,'square',.14,-120); break;
    case 'bow':    noiseHit(.09,1500,.2,400); tone(430,.1,'triangle',.1,-180); break;
    case 'launch': noiseHit(.34,700,.34,180); tone(150,.32,'sawtooth',.14,-70); break;
    case 'boom':   noiseHit(.75,420,.55,55); tone(62,.6,'sine',.32,-32); noiseHit(.3,1800,.25,200); break;
    case 'fuse':   tone(880,.06,'square',.1); break;
    case 'tink':   noiseHit(.05,2600,.16); break;
    case 'hurt':   tone(190,.19,'sawtooth',.22,-90); noiseHit(.1,700,.18); break;
    case 'die':    tone(230,.9,'sawtooth',.26,-170); break;
    case 'zhit':   noiseHit(.11,620,.22,220); tone(140,.1,'square',.12,-50); break;
    case 'alarm':  tone(1180,.09,'square',.16); break;
    case 'ignite': noiseHit(.45,500,.32,2600); tone(160,.3,'sawtooth',.06,120); break;
    case 'sizzle': noiseHit(.3,5200,.14,1800); break;
    case 'crackle':noiseHit(.03,2400+Math.random()*1500,.05); break;
    case 'roar':   tone(70,1.1,'sawtooth',.34,-26); noiseHit(.9,420,.3,90); tone(140,.7,'square',.14,-60); break;
    case 'canopy': tone(260,.18,'triangle',.12,240); noiseHit(.25,1600,.14,500); break;
    case 'horn':   tone(110,1.1,'sawtooth',.16); tone(165,1.1,'sawtooth',.1); break;
    case 'eject':  noiseHit(.6,2600,.5,300); tone(520,.35,'square',.14,-320); break;
    case 'cannon': noiseHit(.05,3800,.24,1400); tone(95,.05,'square',.1,-30); break;
    case 'bigGun': noiseHit(1.4,520,.85,40); tone(38,1.2,'sine',.5,-14); noiseHit(.18,3200,.4,600); break;
    case 'missile':noiseHit(.9,1900,.32,500); tone(230,.7,'sawtooth',.05,420); break;
    case 'bombDrop':tone(950,1.1,'sine',.05,-700); break;
    case 'gong':   if(AC) gongAt(AC.currentTime+.01,.3); break;
    case 'sting':  tone(660,1.3,'sawtooth',.07,520); tone(990,1.1,'sawtooth',.04,700); noiseHit(1.2,5200,.12,900); break;
    case 'shing':  noiseHit(.35,7000,.22,2500); tone(2400,.6,'sine',.06,600); tone(3600,.4,'sine',.03); break;
    case 'kiai':   tone(180,.32,'sawtooth',.2,-60); noiseHit(.3,900,.25,300); break;
    case 'quake':  noiseHit(1.6,160,.6,40); tone(30,1.5,'sine',.35,-8); break;
    case 'nuke':   noiseHit(2.2,300,.75,40); tone(44,2.0,'sine',.42,-20);
                   noiseHit(1.1,1400,.4,120); tone(88,1.3,'sawtooth',.2,-50); break;
  }
}
function musicTick(){
  const A=AC; if(!A) return;
  if(BMUS.on){ bossMusicTick(); return; }
  if(!musicOn) return;
  if(A.currentTime<nextNote) return;
  nextNote=A.currentTime+1.4+Math.random()*2.6;
  const scale=[261.6,293.7,329.6,392,440,523.3,587.3,659.3];
  const n=scale[Math.floor(Math.random()*scale.length)];
  tone(n,3,'sine',.045);
  tone(n/2,3.4,'sine',.03);
  if(Math.random()<.45) tone(scale[Math.floor(Math.random()*scale.length)],2.6,'sine',.03);
}
