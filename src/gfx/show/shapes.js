// Pictures for the drones. Each is { p, n, c }: places (metres), directions they shine in
// (zero = every way) and colours, evenly spread over whatever is being drawn.
import * as THREE from 'three';
import { TEAM_COLORS } from '../../config.js';
import { realCar, realGeometry } from '../car/geometry.js';
import { M } from '../car/materials.js';
import { paintHex } from '../car/looks.js';

const make = (n) => ({ p: new Float32Array(n * 3), n: new Float32Array(n * 3), c: new Float32Array(n * 3) });
const put = (s, i, p, c, n) => { s.p.set(p, i * 3); s.c.set(c, i * 3); if (n) s.n.set(n, i * 3); };
const GOLD = [1.0, 0.66, 0.2];

export function cluster(n, r) {
  const s = make(n);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996, k = r * Math.cbrt(Math.random());
    put(s, i, [Math.cos(a) * q * k, y * k, Math.sin(a) * q * k], GOLD);
  }
  return s;
}

// a tilted two-armed spiral
export function galaxy(n, team) {
  const s = make(n), f = TEAM_COLORS[team].flameEnd, tilt = 0.5;
  for (let i = 0; i < n; i++) {
    const u = Math.pow((i + 0.5) / n, 0.62), arm = i % 2, a = u * 7.5 + arm * Math.PI + (Math.random() - 0.5) * 0.55, r = 6 + u * 84;
    const y = (Math.random() - 0.5) * 9 * (1 - u), x = Math.cos(a) * r, z = Math.sin(a) * r, w = Math.min(1, u * 1.5);
    put(s, i, [x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)], GOLD.map((g, k) => g * (1 - w) * 1.3 + f[k] * w));
  }
  return s;
}

// the winner's own car, traced from its real model
export function carShape(n, look, team) {
  const real = realCar(look.body), s = make(n), tris = [];
  const paint = new THREE.Color(paintHex(look, team)), top = Math.max(paint.r, paint.g, paint.b);
  // dark paint cannot glow: use the team colour instead
  const tc = TEAM_COLORS[team].flameEnd, body = top > 0.12 ? [paint.r / top, paint.g / top, paint.b / top] : tc.slice();
  for (let k = 0; k < 3; k++) body[k] = body[k] * 1.5 + 0.12;
  const colour = (id) => {
    if (id === M.HEAD || id === M.HEADTEX || id === M.LENS) return [2.6, 2.5, 2.2];
    if (id === M.TAIL || id === M.TAILTEX) return [3.0, 0.08, 0.04];
    if (id === M.GLASS) return [0.12, 0.2, 0.34];
    if (id === M.TIRE) return [0.16, 0.17, 0.2];
    if (id === M.PLASTIC || id === M.GRILLE || id === M.CARBON) return [0.2, 0.2, 0.24];
    if (id === M.RIM || id === M.CHROME || id === M.METAL) return [1.1, 1.1, 1.2];
    return body;
  };
  let area = 0, picked = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3(), e = new THREE.Vector3();
  const add = (g, ox, oy, oz, flip) => {
    const P = g.attributes.position, N = g.attributes.normal, A = g.attributes.aMat, I = g.index;
    for (let i = 0; i < I.count; i += 3) {
      const q = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
      const v = [a, b, c].map((t, k) => { t.fromBufferAttribute(P, q[k]); if (flip) { t.x *= -1; t.z *= -1; } return t.set(t.x + ox, t.y + oy, t.z + oz).toArray(); });
      nn.fromBufferAttribute(N, q[0]); if (flip) { nn.x *= -1; nn.z *= -1; }
      const w = e.subVectors(b, a).cross(c.sub(a)).length() / 2;
      if (w <= 0) continue;
      area += w;
      picked += Math.pow(w, 0.55); // small parts carry the detail, so they get more than their share
      tris.push({ v, n: nn.toArray(), c: colour(A.getX(q[0])), to: picked });
    }
  };
  add(realGeometry(look.body, 'body', 1), 0, 0, 0, false);
  add(realGeometry(look.body, 'glass', 1), 0, 0, 0, false);
  for (const [k, part] of [[0, 'f'], [1, 'r']]) for (const sx of [-1, 1]) { const [x, y, z] = real.w[k]; add(realGeometry(look.body, part, 1), sx * x, y, z, sx < 0); }
  // scatter plenty, keep one per little cube so they sit evenly
  const cell = Math.sqrt(area / n) * 0.55, seen = new Set(), keep = [], spare = [];
  for (let k = 0; k < n * 7 && keep.length < n; k++) {
    const at = Math.random() * picked;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (tris[m].to < at) lo = m + 1; else hi = m; }
    const t = tris[lo]; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const p = [0, 1, 2].map((j) => t.v[0][j] + (t.v[1][j] - t.v[0][j]) * u + (t.v[2][j] - t.v[0][j]) * v);
    const key = p.map((x) => Math.floor(x / cell)).join();
    if (seen.has(key)) { if (spare.length < n) spare.push([p, t]); } else { seen.add(key); keep.push([p, t]); }
  }
  while (keep.length < n) keep.push(spare[keep.length % spare.length]);
  const flames = Math.round(n * 0.07), K = 1.32;
  keep.forEach(([p, t], i) => {
    if (i < flames) { // boost pouring out of the back
      const u = Math.random(), r = 6 * (1 - u) * Math.sqrt(Math.random()), h = Math.random() * 6.28;
      put(s, i, [Math.cos(h) * r * K, (Math.sin(h) * r - 4) * K, (real.back - 4 - u * 34) * K], [2.4 - u, 1.5 - u * 1.2, 0.5 - u * 0.4]);
    } else put(s, i, [p[0] * K, p[1] * K, p[2] * K], t.c, t.n);
  });
  return s;
}

// the final score and who won, set in the game's own lettering
export function scoreShape(n, scores, win) {
  const W = 760, H = 420, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const col = [0, 1].map((t) => TEAM_COLORS[t].css);
  g.font = "800 270px Oxanium, 'Segoe UI', Arial, sans-serif";
  g.fillStyle = col[0]; g.fillText(String(scores[0]), W * 0.25, 150, 330);
  g.fillStyle = col[1]; g.fillText(String(scores[1]), W * 0.75, 150, 330);
  g.fillStyle = '#ffffff'; g.fillRect(W * 0.5 - 34, 138, 68, 26);
  g.font = "800 98px Oxanium, 'Segoe UI', Arial, sans-serif";
  g.fillStyle = '#ffd98a'; g.fillText(win ? 'ORANGE WINS' : 'BLUE WINS', W / 2, 352, W - 20);
  const d = g.getImageData(0, 0, W, H).data, lit = (x, y) => d[(y * W + x) * 4 + 3] > 120;
  let count = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 120) count++;
  const s = make(n), dots = [], K = 0.26, c = new THREE.Color();
  for (let step = Math.sqrt(count / n); ; step *= 1.02) {
    dots.length = 0;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) if (lit(Math.floor(x), Math.floor(y))) dots.push([x, y]);
    if (dots.length <= n) break;
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = dots[i % dots.length], o = (Math.floor(y) * W + Math.floor(x)) * 4;
    c.setRGB(d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, THREE.SRGBColorSpace);
    put(s, i, [(x - W / 2) * K, (H / 2 - y) * K, i >= dots.length ? -2 : 0], [c.r * 1.5, c.g * 1.5, c.b * 1.5]);
  }
  return s;
}
