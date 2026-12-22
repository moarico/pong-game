'use strict';
/* ============================== HOTBAR / PICKER UI ============================== */
const hbEl=document.getElementById('hotbar');
const toastEl=document.getElementById('toast');
let toastTimer=null;

function blockIcon(b,size){
  const cv=document.createElement('canvas'); cv.width=16; cv.height=16;
  const cc=cv.getContext('2d');
  if(cc){ cc.imageSmoothingEnabled=false;
    if(b===IT.SWORD||b===IT.BOW||b===IT.RIFLE||b===IT.ROCKET){                                           // smooth little portraits of the real weapons
      cv.width=cv.height=96; cv.className='smooth'; cc.scale(6,6); cc.lineCap=cc.lineJoin='round';
      const G=function(x0,y0,x1,y1,a,b2,c){ const g=cc.createLinearGradient(x0,y0,x1,y1); g.addColorStop(0,a); g.addColorStop(.5,b2); g.addColorStop(1,c); return g; }, poly=function(p,f){ cc.fillStyle=f; cc.beginPath(); p.forEach(function(q,k){ k?cc.lineTo(q[0],q[1]):cc.moveTo(q[0],q[1]); }); cc.closePath(); cc.fill(); }, line=function(p,w,c){ cc.strokeStyle=c; cc.lineWidth=w; cc.beginPath(); p.forEach(function(q,k){ k?cc.lineTo(q[0],q[1]):cc.moveTo(q[0],q[1]); }); cc.stroke(); };
      if(b===IT.SWORD){ poly([[4.6,10.3],[13.2,2.2],[14.6,1.4],[13.8,2.8],[5.7,11.4]],G(8,5,10,7,'#f4f8fb','#a9b6c2','#e2e9ef')); line([[5.5,10.5],[12.8,3.2]],.3,'#7d8a96'); line([[3.1,8.9],[7.1,12.9]],1,G(3,9,7,13,'#e8c068','#a87a2c','#e0b458')); line([[4.4,11.6],[2.4,13.6]],1.1,'#4a2c18'); cc.fillStyle='#c79a44'; cc.beginPath(); cc.arc(2,14,.95,0,7); cc.fill(); }
      else if(b===IT.BOW){ cc.strokeStyle=G(6,2,12,14,'#a8743c','#6b3f1c','#a8743c'); cc.lineWidth=1.1; cc.beginPath(); cc.moveTo(5,1.3); cc.bezierCurveTo(7,1.6,12.6,4,12.2,8); cc.bezierCurveTo(12.6,12,7,14.4,5,14.7); cc.stroke(); line([[5,1.3],[4,8],[5,14.7]],.28,'#f2ead6'); line([[4,8],[14,8]],.45,'#caa06a'); poly([[13.6,7.2],[15.4,8],[13.6,8.8]],'#c3ccd4'); poly([[4,8],[5.2,6.9],[6.6,7],[5.6,8],[6.6,9],[5.2,9.1]],'#e9e4d6'); }
      else if(b===IT.RIFLE){ line([[9,7.1],[15.2,7.1]],.6,'#3b4147'); poly([[4.4,6.2],[11.6,6.2],[11.6,8.4],[4.4,8.4]],G(0,6,0,8.4,'#6b747c','#3a4047','#23272b')); poly([[.7,6.5],[4.6,6.5],[4.6,8.3],[3,8.6],[.9,10.2]],G(0,6,0,10,'#7a4b2a','#54301a','#3a200f')); poly([[8.2,8.3],[9.9,8.3],[10.6,12],[8.9,12.3]],'#2b3035'); poly([[5.2,8.3],[6.4,8.3],[5.9,10.9],[4.6,10.9]],'#4a2c18'); poly([[5.4,4.2],[9.4,4.2],[9.4,5.4],[5.4,5.4]],G(0,4,0,5.4,'#59626a','#2a2f34','#1a1d20')); cc.fillStyle='#5a86c8'; cc.fillRect(9.3,4.1,.5,1.4); }
      else{ poly([[2.4,6],[12.6,6],[12.6,8.8],[2.4,8.8]],G(0,6,0,8.8,'#7e8c66','#4c5a3a','#2c3622')); poly([[.6,5.1],[2.5,6],[2.5,8.8],[.6,9.7]],'#3b472d'); poly([[12.6,6.4],[14.2,6.5],[15.6,7.4],[14.2,8.3],[12.6,8.4]],G(0,6,0,8.4,'#95a47a','#5b6b45','#38452a')); poly([[6.4,8.8],[7.8,8.8],[7.3,11.8],[5.9,11.8]],'#25292d'); poly([[7.6,4.6],[10.2,4.6],[10.2,6],[7.6,6]],'#2b3035'); }
    }else{
      const tile=DEFS[b].t[1], tx=(tile%COLS)*TP, ty=Math.floor(tile/COLS)*TP;
      if(b===B.LEAF||b===B.GLASS){ cc.fillStyle='#3a3a3a'; cc.fillRect(0,0,16,16); }
      cc.drawImage(atlas,tx,ty,16,16,0,0,16,16);
    } }
  cv.style.width=size+'px'; cv.style.height=size+'px';
  return cv;
}
function renderHotbar(pl){
  if(pl===undefined){ for(const q of players) renderHotbar(q); return; }
  if(!pl.barEl) return;
  pl.barEl.innerHTML='';
  pl.hotbar.forEach(function(b,i){
    const el=document.createElement('div');
    el.className='slot'+(i===pl.selSlot?' sel':'');
    const n=document.createElement('span'); n.className='num'; n.textContent=i+1;
    el.appendChild(n); el.appendChild(blockIcon(b,32));
    pl.barEl.appendChild(el);
  });
}
function toast(msg){
  toastEl.textContent=msg; toastEl.style.opacity=1;
  clearTimeout(toastTimer); toastTimer=setTimeout(function(){ toastEl.style.opacity=0; },1200);
}
function selectSlot(i,pl){
  pl=pl||P; pl.selSlot=i; renderHotbar(pl);
  if(pl===P) toast(nameOf(pl.hotbar[i]));
  refreshHand(pl);
}
initPlayers();
renderHotbar();
refreshHand();

const picker=document.getElementById('picker');
const pgrid=document.getElementById('pgrid');
let pickerOpen=false, pickIdx=0;
const PICKLIST=[IT.SWORD,IT.BOW,IT.RIFLE,IT.ROCKET].concat(PLACEABLE);
const pslots=[];
PICKLIST.forEach(function(b,i){
  const el=document.createElement('div'); el.className='pslot'; el.title=nameOf(b);
  el.appendChild(blockIcon(b,44));
  el.addEventListener('click',function(){ pickIdx=i; pickChoose(); });
  pgrid.appendChild(el); pslots.push(el);
});
function pickHl(){ for(let i=0;i<pslots.length;i++) pslots[i].classList.toggle('pksel',i===pickIdx); }
function pickMove(d){ pickIdx=(pickIdx+d+PICKLIST.length)%PICKLIST.length; pickHl(); }
function pickChoose(){ const b=PICKLIST[pickIdx];
  P.hotbar[P.selSlot]=b; renderHotbar(P); toast(nameOf(b)); refreshHand(P); togglePicker(false); }
function togglePicker(open){
  pickerOpen=open;
  if(open) pickHl();
  lastCX=null; lastCY=null;
  picker.style.display=open?'block':'none';
  if(open&&document.exitPointerLock) document.exitPointerLock();
  else if(!open&&playing) lockPointer();
}
