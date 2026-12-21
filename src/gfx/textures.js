// Canvas-drawn textures: LED ad boards, the big screens and team crests. Everything is drawn
// in code so the game ships without image files.
import * as THREE from 'three';

export const FONT = "'Oxanium', 'Eurostile', 'Arial Black', Arial, sans-serif";

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// the Rocket Arena crest: a shield with a rising car streak over a ball
export function crest(g, x, y, s, main = '#1f6bff', light = '#eaf3ff') {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.beginPath();
  g.moveTo(0, -1); g.bezierCurveTo(0.3, -0.86, 0.6, -0.8, 0.86, -0.78);
  g.bezierCurveTo(0.9, -0.1, 0.62, 0.6, 0, 1);
  g.bezierCurveTo(-0.62, 0.6, -0.9, -0.1, -0.86, -0.78);
  g.bezierCurveTo(-0.6, -0.8, -0.3, -0.86, 0, -1);
  g.closePath();
  const gr = g.createLinearGradient(0, -1, 0, 1);
  gr.addColorStop(0, main); gr.addColorStop(1, '#04102e');
  g.fillStyle = gr; g.fill();
  g.lineWidth = 0.09; g.strokeStyle = light; g.stroke();
  g.save(); g.clip();
  g.fillStyle = light;
  g.beginPath(); g.arc(0.28, -0.3, 0.27, 0, Math.PI * 2); g.fill();
  g.fillStyle = main;
  for (let i = 0; i < 5; i++) { const a = i * 1.257 - 0.3; g.beginPath(); g.arc(0.28 + Math.cos(a) * 0.2, -0.3 + Math.sin(a) * 0.2, 0.055, 0, Math.PI * 2); g.fill(); }
  g.beginPath(); g.arc(0.28, -0.3, 0.075, 0, Math.PI * 2); g.fill();
  // streak
  g.fillStyle = light;
  g.beginPath(); g.moveTo(-1, 0.62); g.bezierCurveTo(-0.5, 0.42, -0.1, 0.2, 0.12, -0.04); g.lineTo(0.34, 0.12); g.bezierCurveTo(0, 0.42, -0.4, 0.62, -1, 0.86); g.closePath(); g.fill();
  g.fillStyle = '#ff7a1a';
  g.beginPath(); g.moveTo(-1, 0.9); g.bezierCurveTo(-0.4, 0.68, 0.05, 0.46, 0.38, 0.17); g.lineTo(0.46, 0.24); g.bezierCurveTo(0.1, 0.58, -0.4, 0.8, -1, 1.06); g.closePath(); g.fill();
  g.restore();
  g.restore();
}

// Ad boards. Top half: sponsor loop. Bottom half: goal celebration loop (tinted by the shader).
export function boardTexture() {
  const W = 4096, H = 256, h = H / 2;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const ads = [
    { t: 'ROCKET ARENA', bg: ['#06122e', '#0e2f7a'], fg: '#ffffff', crest: true },
    { t: 'NITRO', bg: ['#2a0400', '#b81f00'], fg: '#ffe9c8', it: true, mark: 'bolt' },
    { t: 'SUPERSONIC', bg: ['#04161c', '#047d8c'], fg: '#d8fbff', it: true, mark: 'chev' },
    { t: 'AERIAL CUP', bg: ['#170b34', '#5b22c9'], fg: '#ffffff', mark: 'star' },
    { t: 'OCTA MOTORS', bg: ['#0a0c10', '#2a313c'], fg: '#ffb13d', mark: 'hex' },
    { t: 'TURBO COLA', bg: ['#33000f', '#d10a3c'], fg: '#ffffff', it: true, mark: 'dot' },
    { t: 'ROCKET ARENA', bg: ['#2b1000', '#c44a00'], fg: '#ffffff', crest: true },
    { t: 'FLIP RESET', bg: ['#021a0c', '#0a8f45'], fg: '#eafff2', it: true, mark: 'chev' },
  ];
  const w = W / ads.length;
  g.textBaseline = 'middle';
  ads.forEach((a, i) => {
    const x = i * w;
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, a.bg[0]); gr.addColorStop(0.5, a.bg[1]); gr.addColorStop(1, a.bg[0]);
    g.fillStyle = gr; g.fillRect(x, 0, w, h);
    g.save();
    g.beginPath(); g.rect(x, 0, w, h); g.clip();
    g.globalAlpha = 0.16; g.fillStyle = '#fff';
    for (let k = -2; k < 9; k++) { g.beginPath(); g.moveTo(x + k * 70, h); g.lineTo(x + k * 70 + 60, 0); g.lineTo(x + k * 70 + 78, 0); g.lineTo(x + k * 70 + 18, h); g.fill(); }
    g.globalAlpha = 1;
    g.fillStyle = a.fg;
    g.font = `${a.it ? 'italic ' : ''}800 ${a.t.length > 10 ? 54 : 66}px ${FONT}`;
    const tw = g.measureText(a.t).width;
    const iw = 84;
    const x0 = x + (w - tw - iw) / 2;
    g.fillText(a.t, x0 + iw, h / 2 + 4);
    const cx = x0 + 32, cy = h / 2;
    if (a.crest) crest(g, cx, cy, 44);
    else if (a.mark === 'bolt') { g.beginPath(); g.moveTo(cx + 12, cy - 40); g.lineTo(cx - 24, cy + 8); g.lineTo(cx - 2, cy + 8); g.lineTo(cx - 14, cy + 42); g.lineTo(cx + 26, cy - 10); g.lineTo(cx + 4, cy - 10); g.fill(); }
    else if (a.mark === 'chev') for (let k = 0; k < 3; k++) { g.globalAlpha = 0.4 + k * 0.3; g.beginPath(); g.moveTo(cx - 34 + k * 20, cy - 28); g.lineTo(cx - 14 + k * 20, cy); g.lineTo(cx - 34 + k * 20, cy + 28); g.lineTo(cx - 22 + k * 20, cy + 28); g.lineTo(cx - 2 + k * 20, cy); g.lineTo(cx - 22 + k * 20, cy - 28); g.fill(); }
    else if (a.mark === 'star') { g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 15 : 36, q = -Math.PI / 2 + k * Math.PI / 5; g.lineTo(cx + Math.cos(q) * r, cy + Math.sin(q) * r); } g.fill(); }
    else if (a.mark === 'hex') { g.lineWidth = 10; g.strokeStyle = a.fg; g.beginPath(); for (let k = 0; k <= 6; k++) { const q = k * Math.PI / 3; g.lineTo(cx + Math.cos(q) * 30, cy + Math.sin(q) * 30); } g.stroke(); }
    else { g.beginPath(); g.arc(cx, cy, 32, 0, 7); g.fill(); g.fillStyle = a.bg[1]; g.beginPath(); g.arc(cx + 9, cy - 9, 12, 0, 7); g.fill(); }
    g.restore();
  });
  // celebration loop in white on black
  g.fillStyle = '#000'; g.fillRect(0, h, W, h);
  g.fillStyle = '#fff';
  g.font = `italic 800 96px ${FONT}`;
  for (let i = 0; i < 8; i++) {
    const x = i * w;
    g.fillText('GOAL!', x + 40, h * 1.5 + 6);
    for (let k = 0; k < 3; k++) { const q = x + 372 + k * 44; g.beginPath(); g.moveTo(q, h + 22); g.lineTo(q + 34, h * 1.5); g.lineTo(q, H - 22); g.lineTo(q + 20, H - 22); g.lineTo(q + 54, h * 1.5); g.lineTo(q + 20, h + 22); g.fill(); }
  }
  return canvasTexture(c, true);
}

// big screens: redrawn only when something on them changes
export class ScreenTexture {
  constructor() {
    this.c = canvas(1024, 512);
    this.g = this.c.getContext('2d');
    this.tex = canvasTexture(this.c);
    this.key = '';
  }

  draw(s0, s1, clock, flash, info) {
    const key = `${s0}|${s1}|${clock}|${flash}|${info || ''}`;
    if (key === this.key) return;
    this.key = key;
    const g = this.g, W = 1024, H = 512;
    const bg = g.createLinearGradient(0, 0, W, H);
    if (flash) { const f = flash === 'blue'; bg.addColorStop(0, f ? '#021a5c' : '#5c1a00'); bg.addColorStop(0.5, f ? '#1467ff' : '#ff6a12'); bg.addColorStop(1, f ? '#021a5c' : '#5c1a00'); }
    else { bg.addColorStop(0, '#030a1e'); bg.addColorStop(1, '#0a1c44'); }
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.07; g.strokeStyle = '#fff'; g.lineWidth = 2;
    for (let i = -10; i < 30; i++) { g.beginPath(); g.moveTo(i * 50, 0); g.lineTo(i * 50 + 260, H); g.stroke(); }
    g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (flash) {
      g.fillStyle = '#fff';
      g.font = `italic 800 230px ${FONT}`;
      g.fillText('GOAL!', W / 2, H * 0.44);
      g.font = `700 64px ${FONT}`;
      g.fillText(info || '', W / 2, H * 0.8);
    } else {
      crest(g, W / 2, 92, 74);
      g.font = `800 40px ${FONT}`; g.fillStyle = '#dfeaff';
      const box = (x, a, b, n, name) => {
        const gr = g.createLinearGradient(0, 180, 0, 430);
        gr.addColorStop(0, a); gr.addColorStop(1, b);
        g.fillStyle = gr; g.beginPath(); g.roundRect(x, 190, 300, 240, 16); g.fill();
        g.fillStyle = '#fff'; g.font = `800 190px ${FONT}`; g.fillText(n, x + 150, 322);
        g.font = `700 34px ${FONT}`; g.fillText(name, x + 150, 462);
      };
      box(50, '#2f86ff', '#0a3bb0', s0, 'BLUE');
      box(674, '#ff9434', '#c24600', s1, 'ORANGE');
      g.fillStyle = '#fff'; g.font = `700 108px ${FONT}`;
      g.fillText(clock, W / 2, 318);
    }
    this.tex.needsUpdate = true;
  }

  dispose() { this.tex.dispose(); }
}

// tall feather flags on top of the end stands
export function flagTexture() {
  const c = canvas(256, 512);
  const g = c.getContext('2d');
  for (const t of [0, 1]) {
    const x = t * 128;
    const gr = g.createLinearGradient(x, 0, x, 512);
    gr.addColorStop(0, t ? '#ff9a3a' : '#3a8dff'); gr.addColorStop(1, t ? '#b83c00' : '#062f9c');
    g.fillStyle = gr; g.fillRect(x, 0, 128, 512);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath(); g.moveTo(x, 330); g.lineTo(x + 128, 240); g.lineTo(x + 128, 300); g.lineTo(x, 390); g.fill();
    crest(g, x + 64, 120, 46, t ? '#c24a00' : '#0c3fc0');
    g.save(); g.translate(x + 64, 340); g.rotate(-Math.PI / 2);
    g.fillStyle = '#fff'; g.font = `800 52px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t ? 'ORANGE' : 'BLUE', 0, 4);
    g.restore();
  }
  return canvasTexture(c);
}
