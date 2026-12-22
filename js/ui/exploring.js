'use strict';
/* ============================== EXPLORING ============================== */
const EXPLORE={found:[], treasure:0, bosses:[], t:0, biome:-1, biomeT:0, smokeT:0};
try{ const sv=JSON.parse(localStorage.getItem('mcjs-explore')||'{}'); if(Array.isArray(sv.found)) EXPLORE.found=sv.found.filter(function(n){ return LANDMARKS.some(function(L){ return L.name===n; }); }); EXPLORE.treasure=sv.treasure|0; if(Array.isArray(sv.bosses)) EXPLORE.bosses=sv.bosses; }catch(e){}
function saveExplore(){ try{ localStorage.setItem('mcjs-explore',JSON.stringify({found:EXPLORE.found,treasure:EXPLORE.treasure,bosses:EXPLORE.bosses})); }catch(e){} }
const journalEl=document.getElementById('journal');
let journalOpen=false;
function compass(dx,dz){ const a=Math.atan2(dx,-dz); return ['N','NE','E','SE','S','SW','W','NW'][((Math.round(a/(Math.PI/4))%8)+8)%8]; }
function renderJournal(){
  const rows=LANDMARKS.map(function(L){
    const dx=L.x-P.pos.x, dz=L.z-P.pos.z, d=Math.round(Math.hypot(dx,dz)), dir=compass(dx,dz), got=EXPLORE.found.indexOf(L.name)>=0;
    return got?'<div class="got">&#9733; '+L.name+' &mdash; '+d+' m '+dir+'</div>'
              :'<div class="no">? ? ? &mdash; something waits '+(d>500?'far ':'')+'to the '+dir+(L.kind==='sky'?' (look up!)':'')+'</div>';
  });
  rows.push('<div><b>Treasure chests opened: '+EXPLORE.treasure+'</b></div>');
  rows.push('<h2 style="margin-top:10px">LEGENDARY BEASTS</h2>');
  for(const b of BOSSES){ const dx=b.home.x-P.pos.x, dz=b.home.z-P.pos.z, d=Math.round(Math.hypot(dx,dz)), won=EXPLORE.bosses.indexOf(b.id)>=0;
    rows.push(won?'<div class="got">&#9876; '+b.kanji+' '+b.name+' &mdash; defeated</div>'
      :(b.seen?'<div>'+b.kanji+' '+b.name+' &mdash; '+d+' m '+compass(dx,dz)+'</div>':'<div class="no">'+b.kanji+' ? ? ? &mdash; something huge sleeps '+(d>500?'far ':'')+'to the '+compass(dx,dz)+'</div>')); }
  document.getElementById('jlist').innerHTML=rows.join('');
}
function toggleJournal(open){
  journalOpen=open===undefined?!journalOpen:open;
  if(journalOpen) renderJournal();
  journalEl.style.display=journalOpen?'block':'none';
  if(journalOpen&&document.exitPointerLock) document.exitPointerLock();
  else if(!journalOpen&&playing&&!pickerOpen&&!P.dead) lockPointer();
}
function openChest(x,y,z){
  setBlock(x,y,z,B.AIR);
  for(let i=0;i<40;i++) fx(PT.SPARK,x+.5,y+.5,z+.5,rs()*5,2+Math.random()*5,rs()*5,.8+Math.random()*.8,.12,.04,3.2,2.2,.4,1,.6,-6,0);
  for(let i=0;i<12;i++) fx(PT.GLOW,x+.5+rs(),y+.6+Math.random(),z+.5+rs(),rs(),.6,rs(),2+Math.random()*2,.12,.1,2,1.5,.3,2.5,.5,0,0);
  EXPLORE.treasure++; saveExplore(); sfx('chime');
  const loot=['a bag of gold','a fistful of diamonds','an ancient crown','a glowing amethyst','a pirate\'s compass','a golden apple','a dragon scale'];
  toast('Treasure! You found '+loot[Math.floor(Math.random()*loot.length)]+'  ('+EXPLORE.treasure+' opened)');
}
// lighthouse beams sweep the sea at night
const BEAM_VS=`varying float vT; varying vec3 vW; void main(){ vT=uv.y; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const BEAM_FS=`uniform float uNight; uniform float uRain; varying float vT; varying vec3 vW;
`+GLSL_ATMOS+`
void main(){ float a=pow(vT,2.2)*uNight*(0.6+0.4*uRain)*(1.0-fogAmt(vW)); gl_FragColor=vec4(vec3(1.0,0.86,0.6)*a*1.8,1.0); }`;
const beamMat=new THREE.ShaderMaterial({uniforms:U,vertexShader:BEAM_VS,fragmentShader:BEAM_FS,transparent:true,depthWrite:false,side:THREE.DoubleSide,
  blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor});
beamMat.userData.atmo=true;
const beamGeo=new THREE.CylinderGeometry(.5,9,170,20,1,true); beamGeo.translate(0,-85,0); beamGeo.rotateZ(Math.PI/2);
const BEAMS=LIGHTHOUSES.map(function(L,i){
  const g=new THREE.Group(); g.position.set(L.x+.5,L.h+25.5,L.z+.5);
  const a=new THREE.Mesh(beamGeo,beamMat), b=new THREE.Mesh(beamGeo,beamMat); b.rotation.y=Math.PI;
  for(const m of [a,b]){ m.frustumCulled=false; m.layers.set(4); g.add(m); }
  g.rotation.y=i*1.3; g.visible=false; scene.add(g); return g;
});
function updateExplore(dt){
  for(const g of BEAMS){ g.rotation.y+=dt*.55; g.visible=U.uNight.value>.05&&Math.hypot(g.position.x-P.pos.x,g.position.z-P.pos.z)<900; }
  // the volcano breathes smoke day and night
  const vd=Math.hypot(VOLC.x-P.pos.x,VOLC.z-P.pos.z);
  EXPLORE.smokeT-=dt;
  if(vd<1000&&EXPLORE.smokeT<=0){
    EXPLORE.smokeT=.12;
    const top=DEPTH+VOLC.LAVA+2;
    fx(PT.SMOKE,VOLC.x+rs()*10,top+Math.random()*4,VOLC.z+rs()*10,rs()*1.2+1.5,3+Math.random()*2,rs()*1.2+.8,14+Math.random()*8,6,26+Math.random()*12,.32,.3,.29,.55,.05,.35,.5);
    if(Math.random()<.3) fx(PT.SPARK,VOLC.x+rs()*8,top,VOLC.z+rs()*8,rs()*6,8+Math.random()*10,rs()*6,2+Math.random(),.25,.1,3.2,1.2,.3,1,.1,-9,0);
  }
  EXPLORE.t-=dt; if(EXPLORE.t>0) return; EXPLORE.t=.5;
  if(!playing||TITLE.on) return;
  for(const L of LANDMARKS){
    if(EXPLORE.found.indexOf(L.name)>=0) continue;
    if(Math.hypot(L.x-P.pos.x,L.z-P.pos.z)>L.r) continue;
    if(L.y!==undefined&&Math.abs(L.y-P.pos.y)>40) continue;
    EXPLORE.found.push(L.name); saveExplore(); sfx('found');
    toast('★ Discovered: '+L.name+'  ('+EXPLORE.found.length+'/'+LANDMARKS.length+')');
    if(journalOpen) renderJournal();
  }
  // say where you are when you cross into new country
  let bi=biomeOf(P.pos.x,P.pos.z,{});
  if(vd<VOLC.R*.9) bi=5; else if(heightAt(P.pos.x,P.pos.z)<SEA-4&&islandEdge(P.pos.x,P.pos.z)<0) bi=6;
  if(bi!==EXPLORE.biome){ EXPLORE.biomeT+=.5; if(EXPLORE.biomeT>=1.5){ EXPLORE.biome=bi; EXPLORE.biomeT=0; if(frame>200) toast(BIO_NAMES.concat(['The Fire Mountain','Open Sea'])[bi]); } }
  else EXPLORE.biomeT=0;
}
