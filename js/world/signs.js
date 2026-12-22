// Shop names, blade signs and billboards: everything is drawn on one canvas and shown by one mesh.
import * as THREE from 'three';
import { custom } from '../core/materials.js';
import { SKINS } from '../config.js';

const NAMES = { sky: ['SKYLINE TOWER'], sky2: ['MERIDIAN', 'APEX PLAZA'], high: ['THE BEACON', 'GRAND SUITES'], shop: ['CORNER MART', 'NORTHSIDE GROCER', 'HARBOR GOODS'], diner: ['ROCKET DINER', 'THE GOLDEN SPOON'], arcade: ['PIXEL PALACE', 'HIGH SCORE'], bank: ['ISLE BANK', 'FIRST VAULT'], gas: ['PIT STOP'], office: ['HEIGHTS TOWER', 'NORTH POINT'], flats: ['THE WINDSOR', 'RIVERVIEW'], parking: ['PARKING'], boathouse: ['BAIT & BOATS'], warehouse: ['DOCK 7', 'WEST DEPOT'], lodge: ['PINE LODGE'], factory: ['RUSTWORKS'] };
const LOOK = { sky: ['#0b1420', '#6fe3ff', 2.6], sky2: ['#1b2230', '#ffffff', 1.4], high: ['#2a1c16', '#ffc36b', 1.8], shop: ['#b3202a', '#fff4e0', 0.5], diner: ['#141a2c', '#ff5f8d', 2.6], arcade: ['#150f2c', '#4de3ff', 3], bank: ['#0f2a22', '#e9c66a', 0.7], gas: ['#c4201c', '#ffffff', 1.2], office: ['#20262e', '#dfe8f0', 0.8], flats: ['#2a1c16', '#ffc36b', 1.6], parking: ['#0f3f8f', '#ffffff', 1.2], boathouse: ['#e9e2cf', '#17465c', 0.2], warehouse: ['#e0b02c', '#1a1a1a', 0.2], lodge: ['#3a2413', '#f4dba4', 0.5], factory: ['#7a2f16', '#f1e3cb', 0.2] };
const BLADE = { arcade: ['ARCADE', '#1a1033', '#ff4fd8', 3.2], flats: ['HOTEL', '#101a30', '#ff5a4a', 3], diner: ['EATS', '#141a2c', '#ffd34d', 3] };
const W = 2048, H = 2048;

export class Signs {
  constructor(gfx) {
    const c = (this.c = document.createElement('canvas')); c.width = W; c.height = H; this.x = c.getContext('2d'); this.gfx = gfx; this.cells = new Map(); this.quads = []; this.n = { a: 0, b: 0, p: 0 };
    this.posters();
  }

  // names: 4 across, 128 high at the top; blades: 128 wide, 512 high in the middle; posters below
  name(plan) {
    const L = NAMES[plan], t = L[(this[plan] = (this[plan] ?? -1) + 1) % L.length];
    if (this.cells.has(t)) return this.cells.get(t);
    const i = this.n.a++, X = (i % 4) * 512, Y = Math.floor(i / 4) * 96, x = this.x, [bg, fg, glow] = LOOK[plan];
    x.fillStyle = bg; x.fillRect(X, Y, 512, 96); const g = x.createLinearGradient(0, Y, 0, Y + 96); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = g; x.fillRect(X, Y, 512, 96);
    x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(X + 9, Y + 9, 494, 78);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 62; do x.font = `${s--}px "Luckiest Guy", Impact, sans-serif`; while (x.measureText(t).width > 450); x.fillText(t, X + 256, Y + 53);
    const r = { u: [X, Y, 512, 96], glow }; this.cells.set(t, r); return r;
  }

  blade(plan) {
    const b = BLADE[plan]; if (!b) return null;
    if (this.cells.has(b[0])) return this.cells.get(b[0]);
    const X = this.n.b++ * 128, Y = 512, x = this.x; x.fillStyle = b[1]; x.fillRect(X, Y, 128, 512); x.strokeStyle = b[2]; x.lineWidth = 6; x.strokeRect(X + 10, Y + 10, 108, 492); x.fillStyle = b[2]; x.textAlign = 'center'; x.textBaseline = 'middle';
    const k = b[0].length, st = 460 / k; x.font = `${Math.min(92, st * 1.05)}px "Luckiest Guy", Impact, sans-serif`; [...b[0]].forEach((l, i) => x.fillText(l, X + 64, Y + 30 + st * (i + 0.55)));
    const r = { u: [X, Y, 128, 512], glow: b[3] }; this.cells.set(b[0], r); return r;
  }

  posters() {
    const x = this.x, P = [['DROP IN.', 'STAND OUT.', '#ff7a1a', '#5b1fd1'], ['REDLINE', 'TIRES', '#d21f26', '#1a1a1f'], ['STORM', 'SODA', '#7b2ff7', '#18c7ff'], ['KODIAK', 'OUTFITTERS', '#2e5b38', '#d9b15a'], ['VISIT', 'THE COVE', '#ffb347', '#13a0b8'], ['PIT STOP', 'FUEL', '#ffd21f', '#d6321a']];
    this.poster = P.map((p, i) => {
      const X = (i % 3) * 682, Y = 1024 + Math.floor(i / 3) * 384, g = x.createLinearGradient(X, Y, X + 682, Y + 384);
      x.save(); x.beginPath(); x.rect(X, Y, 682, 384); x.clip(); g.addColorStop(0, p[2]); g.addColorStop(1, p[3]); x.fillStyle = g; x.fillRect(X, Y, 682, 384);
      x.translate(X + 500, Y + 230); for (let q = 0; q < 18; q++) { x.rotate(Math.PI / 9); x.fillStyle = `rgba(255,255,255,${q % 2 ? 0.10 : 0.03})`; x.beginPath(); x.moveTo(0, 0); x.lineTo(900, -80); x.lineTo(900, 80); x.fill(); } x.setTransform(1, 0, 0, 1, 0, 0);
      const text = () => { x.save(); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.translate(X + 32, Y); x.transform(1, -0.05, -0.08, 1, 0, 0); x.lineJoin = 'round'; p.slice(0, 2).forEach((t, k) => { let s = 118; do x.font = `${s--}px "Luckiest Guy", Impact, sans-serif`; while (x.measureText(t).width > 400); x.lineWidth = 16; x.strokeStyle = 'rgba(10,10,30,.75)'; x.strokeText(t, 20, 175 + k * 118); x.fillStyle = k ? '#fff' : '#ffe9b0'; x.fillText(t, 20, 175 + k * 118); }); x.restore(); };
      text(); x.restore();
      const im = new Image(); im.onload = () => { x.save(); x.beginPath(); x.rect(X, Y, 682, 384); x.clip(); const h = 460, w = (h * im.width) / im.height; x.drawImage(im, X + 505 - w / 2, Y + 6, w, h); x.restore(); if (this.tex) this.tex.needsUpdate = true; }; im.src = `assets/ui/${SKINS[i % SKINS.length].id}.webp`;
      return { u: [X, Y, 682, 384], glow: 0.12 };
    });
  }

  // c: middle; r: the reader's right; w, h in metres. own: the wall piece it hangs on
  add(cell, c, r, w, h, own) { if (!cell) return; this.quads.push({ cell, c, r, w, h }); if (own) (own.signs ||= []).push(this.quads.length - 1); }

  finish() {
    const n = this.quads.length, p = new Float32Array(n * 12), nr = new Float32Array(n * 12), u = new Float32Array(n * 12), ix = [];
    this.quads.forEach((q, i) => {
      const [a, b, cw, ch] = q.cell.u, N = [-q.r[1], q.r[0]]; // right-hand rule: right x up = towards the reader
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([s, t], k) => { const o = i * 12 + k * 3; p[o] = q.c[0] + q.r[0] * s * q.w / 2; p[o + 1] = q.c[1] + t * q.h / 2; p[o + 2] = q.c[2] + q.r[1] * s * q.w / 2; nr[o] = N[0]; nr[o + 2] = N[1]; u[o] = (a + 1 + ((s + 1) / 2) * (cw - 2)) / W; u[o + 1] = (b + 1 + ((1 - t) / 2) * (ch - 2)) / H; u[o + 2] = q.cell.glow; });
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = (this.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('suv', new THREE.BufferAttribute(u, 3)); g.setIndex(ix);
    const t = (this.tex = new THREE.CanvasTexture(this.c)); t.flipY = false; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    const m = custom('attribute vec3 suv; varying vec3 vW, vN, vS; void main() { vS = suv; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', `varying vec3 vW, vN, vS; uniform sampler2D uT;
      void main() { vec3 a = texture2D(uT, vS.xy).rgb; float l = max(max(a.r, a.g), a.b); vec3 c = lit(a * .8, normalize(vN), vW, .45, 0., 1., 0., 0.) + a * smoothstep(.35, .9, l) * vS.z * .55; gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`, { uT: { value: t } }, { side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.gfx.scene.add(this.mesh);
  }

  hide(list) { for (const i of list) { this.g.attributes.position.array.fill(0, i * 12, i * 12 + 12); } this.g.attributes.position.needsUpdate = true; }
  dispose() { this.gfx.scene.remove(this.mesh); this.g?.dispose(); this.tex?.dispose(); }
}
