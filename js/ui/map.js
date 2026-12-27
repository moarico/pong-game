// The corner map, the full map and the compass.
import { MAP } from '../config.js';
import { clamp, angleTo } from '../core/util.js';
import { ROADS, BRIDGES, PLACES, RIFT } from '../world/island.js';

export const Maps = {
  // ---------- map ----------
  makeMap() {
    const S = 1408, W = MAP.size, HH = MAP.half, u = S / W, c = (this.map = document.createElement('canvas')), M = this.M, L = M.land, x = c.getContext('2d'), im = x.createImageData(S, S), D = im.data, P = L.paint;
    c.width = c.height = S;
    const Q = S / 2, H = new Float32Array(Q * Q), n = Math.round(Math.sqrt(P.col.length / 4)), f = n / S;
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) H[j * Q + i] = L.heightAt((i * 2) / u - HH, (j * 2) / u - HH);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const a = i >> 1, b = j >> 1, h = H[b * Q + a], hx = H[b * Q + Math.min(Q - 1, a + 1)], hz = H[Math.min(Q - 1, b + 1) * Q + a], o = (j * S + i) * 4, q = (Math.floor(j * f) * n + Math.floor(i * f)) * 4, s = clamp(1.16 + (h - hx) * 0.26 + (h - hz) * 0.32, 0.6, 1.6);
      if (h < 0) { const k = clamp(-h / 9, 0, 1), e = h > -0.5 ? 40 : 0; D[o] = 62 - 44 * k + e; D[o + 1] = 164 - 74 * k + e; D[o + 2] = 196 - 50 * k + e; } else { D[o] = P.col[q] * s; D[o + 1] = P.col[q + 1] * s; D[o + 2] = P.col[q + 2] * s; }
      D[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    x.save(); x.scale(u, u); x.translate(HH, HH);
    for (const r of ROADS) { const p = r.path; x.lineCap = x.lineJoin = 'round'; for (const [w, k] of [[(r.w || 8) + 2, 'rgba(30,34,40,.55)'], [r.w || 8, r.kind === 'dirt' ? '#b08d62' : '#6b7078']]) { x.lineWidth = w; x.strokeStyle = k; x.beginPath(); p.forEach((a, i) => x[i ? 'lineTo' : 'moveTo'](a[0], a[2])); x.stroke(); } }
    for (const b of BRIDGES) { x.fillStyle = '#8a6b48'; x.fillRect(b.x - 5, b.z0, 10, b.z1 - b.z0); }
    const roof = ['#c9604a', '#5a86b8', '#cfa552', '#8f98a6', '#cfc8ba'];
    let i = 0;
    for (const b of M.towns.buildings) if (b.box) { const q = b.box; x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(q.x0 + 1.2, q.z0 + 1.2, q.x1 - q.x0, q.z1 - q.z0); x.fillStyle = roof[i++ % 5]; x.fillRect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 0.6; x.strokeRect(q.x0 + 0.3, q.z0 + 0.3, q.x1 - q.x0 - 0.6, q.z1 - q.z0 - 0.6); }
    x.restore();
  },

  // scale: pixels per metre; centre: world position in the middle
  drawMap(x, w, h, cx, cz, k, big) {
    const M = this.M, S = M.storm, me = M.me, X = (v) => (v - cx) * k + w / 2, Z = (v) => (v - cz) * k + h / 2;
    x.fillStyle = 'rgb(18,90,146)'; x.fillRect(0, 0, w, h);
    x.imageSmoothingEnabled = true;
    x.drawImage(this.map, X(-MAP.half), Z(-MAP.half), MAP.size * k, MAP.size * k);
    const live = S.phase > 0 || S.state === 'move';
    if (live) { x.save(); x.beginPath(); x.rect(0, 0, w, h); x.moveTo(X(S.cur.x) + S.cur.r * k, Z(S.cur.z)); x.arc(X(S.cur.x), Z(S.cur.z), S.cur.r * k, 0, 7, true); x.fillStyle = 'rgba(112,32,190,.42)'; x.fill('evenodd'); x.restore(); }
    const u = big ? 1.6 : 1.4;
    x.lineWidth = 2 * u; if (live) { x.strokeStyle = '#b06bff'; x.beginPath(); x.arc(X(S.cur.x), Z(S.cur.z), S.cur.r * k, 0, 7); x.stroke(); }
    if (S.next.r > 0) { x.strokeStyle = '#fff'; x.beginPath(); x.arc(X(S.next.x), Z(S.next.z), Math.max(2, S.next.r * k), 0, 7); x.stroke(); if (S.outsideNext(me.pos.x, me.pos.z) || Math.hypot(me.pos.x - S.next.x, me.pos.z - S.next.z) > S.next.r) { const d = Math.hypot(me.pos.x - S.next.x, me.pos.z - S.next.z), t = (d - S.next.r) / d; x.setLineDash([5 * u, 5 * u]); x.lineWidth = 1.6 * u; x.beginPath(); x.moveTo(X(me.pos.x), Z(me.pos.z)); x.lineTo(X(me.pos.x + (S.next.x - me.pos.x) * t), Z(me.pos.z + (S.next.z - me.pos.z) * t)); x.stroke(); x.setLineDash([]); } }
    const B = M.bus;
    if (B.d < B.len) { x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 2.4 * u; x.setLineDash([10, 7]); x.beginPath(); x.moveTo(X(B.x0 + B.dx * B.d), Z(B.z0 + B.dz * B.d)); x.lineTo(X(B.x0 + B.dx * B.len), Z(B.z0 + B.dz * B.len)); x.stroke(); x.setLineDash([]); x.fillStyle = '#ffd83a'; x.beginPath(); x.arc(X(B.x0 + B.dx * B.d), Z(B.z0 + B.dz * B.d), 6 * u, 0, 7); x.fill(); }
    if (big) { x.textAlign = 'center'; x.lineJoin = 'round'; for (const p of [...PLACES, { name: 'The Rift', s: 1, ...RIFT }, { name: 'Blossom Falls', s: 1, x: -78, z: -92 }, { name: 'Cloudbreak Peak', s: 1, x: 208, z: -236 }, { name: 'Lighthouse', s: 1, x: 172, z: 240 }]) { x.font = `${Math.round(w / (p.s ? 56 : 40))}px "Luckiest Guy", Impact, sans-serif`; x.lineWidth = w / 170; x.strokeStyle = 'rgba(10,20,50,.85)'; x.strokeText(p.name, X(p.x), Z(p.z)); x.fillStyle = p.s ? '#bfe9ff' : '#fff'; x.fillText(p.name, X(p.x), Z(p.z)); } }
    for (const o of M.loot.drops) if (!o.opened) { x.fillStyle = '#38a8ff'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.rect(X(o.x) - 5 * u, Z(o.z) - 5 * u, 10 * u, 10 * u); x.fill(); x.stroke(); }
    for (const b of M.bosses || []) if (b.alive) { const X0 = X(b.brain.home.x), Z0 = Z(b.brain.home.z), r = 8 * u; x.fillStyle = '#d92a3a'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(X0, Z0, r, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(X0 - r * 0.6, Z0 + r * 0.4); x.lineTo(X0 - r * 0.65, Z0 - r * 0.4); x.lineTo(X0 - r * 0.28, Z0); x.lineTo(X0, Z0 - r * 0.55); x.lineTo(X0 + r * 0.28, Z0); x.lineTo(X0 + r * 0.65, Z0 - r * 0.4); x.lineTo(X0 + r * 0.6, Z0 + r * 0.4); x.fill(); }
    if (this.pin) { x.fillStyle = '#ff4fa0'; x.strokeStyle = '#fff'; x.lineWidth = 2; const a = X(this.pin.x), b = Z(this.pin.z); x.beginPath(); x.moveTo(a, b); x.lineTo(a - 7 * u, b - 13 * u); x.arc(a, b - 14 * u, 7 * u, Math.PI, 0); x.closePath(); x.fill(); x.stroke(); }
    x.save(); x.translate(X(me.pos.x), Z(me.pos.z)); x.rotate(-M.camS.yaw); x.fillStyle = '#fff'; x.strokeStyle = '#17325e'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -9 * u); x.lineTo(6.5 * u, 7 * u); x.lineTo(0, 3.5 * u); x.lineTo(-6.5 * u, 7 * u); x.closePath(); x.fill(); x.stroke(); x.restore();
  },

  compass(C, S, me) {
    const x = this.cx, w = 560, h = 44, deg = ((-C.yaw * 180) / Math.PI + 720) % 360;
    x.clearRect(0, 0, w, h);
    x.textAlign = 'center';
    for (let a = 0; a < 360; a += 15) { const d = ((a - deg + 540) % 360) - 180, X = w / 2 + d * 3.6; if (X < 0 || X > w) continue; const m = a % 45 === 0, k = 1 - Math.abs(d) / 80; x.globalAlpha = Math.max(0, k); x.fillStyle = '#fff'; x.strokeStyle = 'rgba(0,10,30,.7)'; x.lineWidth = 4; x.font = m ? '800 23px "Barlow Condensed",sans-serif' : '700 15px "Barlow Condensed",sans-serif'; const t = m ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][a / 45] : a; x.strokeText(t, X, 24); x.fillText(t, X, 24); x.fillRect(X - 1, 30, 2, m ? 8 : 5); }
    x.globalAlpha = 1;
    const mk = (px, pz, c) => { const a = (-angleTo(me.pos.x, me.pos.z, px, pz) * 180) / Math.PI, d = ((a - deg + 900) % 360) - 180, X = clamp(w / 2 + d * 3.6, 8, w - 8); x.fillStyle = c; x.beginPath(); x.moveTo(X, 44); x.lineTo(X - 6, 33); x.lineTo(X + 6, 33); x.fill(); };
    if (this.pin) mk(this.pin.x, this.pin.z, '#ff4fa0');
    for (const o of this.M.loot.drops) if (!o.opened) mk(o.x, o.z, '#38a8ff');
    x.fillStyle = '#ffd83a'; x.beginPath(); x.moveTo(w / 2, 6); x.lineTo(w / 2 - 6, 0); x.lineTo(w / 2 + 6, 0); x.fill();
    void S;
  },
};
