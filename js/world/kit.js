// The building system. World buildings and player builds are the same thing: pieces on one 5 m grid that can be
// walked through, shot, harvested and knocked down.
import * as THREE from 'three';
import { TILE as T, LVL as L } from '../config.js';

export const FLOOR = 0, WX = 1, WZ = 2, RAMP = 3, ROOF = 4;
export const keyOf = (t, i, k, l) => (((i + 512) * 1024 + (k + 512)) * 32 + l + 4) * 5 + t;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // north (-z), east, south, west
const SCALE = [2.4, 2.4, 2.2, 2.4, 2.4, 2.6, 2.6, 3.2, 2.4, 2.5, 2, 2, 2, 2.2, 2.4, 3, 3, 3, 3, 4, 3, 2.6, 3];

// ---------- geometry ----------
export class Geo {
  constructor(ox = 0, oy = 0, oz = 0) { this.p = []; this.n = []; this.u = []; this.c = []; this.g = [[], [], []]; this.o = [ox, oy, oz]; this.b = 1; }

  // four corners, counter-clockwise from outside; ao is one number or one per corner
  quad(a, b, c, d, n, layer, tint, ao = 1) {
    const g = this.g[this.b], q = this.p.length / 3, s = 1 / SCALE[layer], ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    let i = 0;
    for (const v of [a, b, c, d]) {
      this.p.push(v[0] - this.o[0], v[1] - this.o[1], v[2] - this.o[2]);
      this.n.push(n[0], n[1], n[2]);
      if (ay > 0.8) this.u.push(v[0] * s, v[2] * s, layer);
      else if (ax > az) this.u.push(v[2] * s, (ay > 0.2 ? Math.hypot(v[0], v[1]) : v[1]) * s, layer);
      else this.u.push(v[0] * s, (ay > 0.2 ? Math.hypot(v[2], v[1]) : v[1]) * s, layer);
      this.c.push(tint[0], tint[1], tint[2], Array.isArray(ao) ? ao[i] : ao);
      i++;
    }
    g.push(q, q + 1, q + 2, q, q + 2, q + 3);
  }

  box(x0, y0, z0, x1, y1, z1, layer, tint, ao = 1, skip = '') {
    if (!skip.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], layer, tint, ao);
    if (!skip.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], layer, tint, ao);
    if (!skip.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], layer, tint, ao);
    if (!skip.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], layer, tint, ao);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], layer, tint, ao);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], layer, tint, ao * 0.7);
  }

  build() {
    const g = new THREE.BufferGeometry(), idx = [...this.g[0], ...this.g[1], ...this.g[2]];
    const nr = new Int8Array(this.n.length / 3 * 4), c = new Uint8Array(this.c.length);
    for (let i = 0; i < this.n.length / 3; i++) for (let k = 0; k < 3; k++) nr[i * 4 + k] = this.n[i * 3 + k] * 127;
    for (let i = 0; i < c.length; i++) c[i] = Math.min(255, this.c[i] * (i % 4 === 3 ? 255 : 160)); // tints up to 1.6
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true));
    g.setAttribute('auv', new THREE.Float32BufferAttribute(this.u, 3));
    g.setAttribute('acol', new THREE.BufferAttribute(c, 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

// openings: [from, to, bottom, top]
// bright trim is painted smooth, dark trim shows its wood
export const trimLayer = (c) => ((c[0] + c[1] + c[2]) / 3 > 0.5 ? 0 : 4);
export const HOLES = {
  wall: [], win: [[1.65, 3.35, 0.95, 2.65]], wide: [[0.8, 4.2, 0.85, 2.75]], twin: [[0.75, 2.05, 0.95, 2.65], [2.95, 4.25, 0.95, 2.65]], small: [[2.05, 2.95, 1.7, 2.55]],
  door: [[1.9, 3.1, 0, 2.45]], arch: [[1.35, 3.65, 0, 2.75]], garage: [[0.55, 4.45, 0, 2.95]], shop: [[0.35, 4.65, 0.5, 2.95]], half: [], rail: [], open: [[0.12, 4.88, 0, 3.4]],
};
export const PASS = new Set(['door', 'arch', 'garage', 'open']);
const W2 = 0.1;

// A wall on the x- or z-plane. sideOut: which side is outdoors (+1, -1, or 0 for an inner wall)
export function wallGeo(g, t, i, k, l, v, st, sideOut, o = {}) {
  const y0 = l * L, H = v === 'half' || v === 'rail' ? 1.05 : L, A = t === WX ? k * T : i * T, P = t === WX ? i * T : k * T, holes = HOLES[v] || [], th = sideOut ? W2 : 0.07;
  const pt = (u, y, s) => (t === WX ? [P + s, y0 + y, A + u] : [A + u, y0 + y, P + s]);
  const box = (u0, u1, v0, v1, s0, s1, layer, tint, ao, skip) => { const a = pt(u0, v0, s0), b = pt(u1, v1, s1); g.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), layer, tint, ao, skip); };
  const trim = st.trim, TL = trimLayer(trim);
  if (v === 'rail') {
    g.b = 1;
    for (let u = 0; u <= 5; u += 1.25) box(Math.min(u, 4.9), Math.min(u, 4.9) + 0.1, 0, 1, -0.05, 0.05, TL, trim, 1, 'b');
    box(0, 5, 0.95, 1.05, -0.08, 0.08, TL, trim); box(0, 5, 0.45, 0.53, -0.03, 0.03, TL, trim);
    return;
  }
  if (v === 'half') { g.b = 1; box(-0.1, 5.1, 0, 0.95, -W2, W2, st.out[0], st.out[1], 1, 'b'); box(-0.16, 5.16, 0.95, 1.05, -0.16, 0.16, 7, trim); return; }
  const us = [0, 5], vs = sideOut && o.ground ? [0, 0.6, 3.2, H] : [0, 0.5, 3.2, H];
  for (const h of holes) { us.push(h[0], h[1]); vs.push(h[2], h[3]); }
  const uq = (a) => [...new Set(a)].sort((x, y) => x - y), U = uq(us), V = uq(vs);
  for (const s of [-1, 1]) {
    const out = s === sideOut, look = out ? st.out : (o.looks && o.looks[s < 0 ? 0 : 1]) || st.in, d = s * th;
    g.b = out ? 1 : 2;
    const ao = (y) => (out ? (o.ground && y < 0.1 ? 0.62 : 1) : y < 0.05 ? 0.52 : y > H - 0.05 ? 0.55 : 0.86);
    for (let a = 0; a < U.length - 1; a++) for (let b = 0; b < V.length - 1; b++) {
      const u0 = U[a], u1 = U[a + 1], v0 = V[b], v1 = V[b + 1];
      if (holes.some((h) => u0 >= h[0] - 1e-6 && u1 <= h[1] + 1e-6 && v0 >= h[2] - 1e-6 && v1 <= h[3] + 1e-6)) continue;
      const e0 = u0 === 0 && out ? -W2 : u0, e1 = u1 === 5 && out ? 5 + W2 : u1, q = [pt(e0, v0, d), pt(e1, v0, d), pt(e1, v1, d), pt(e0, v1, d)], q0 = ao(v0), q1 = ao(v1);
      const n = t === WX ? [s, 0, 0] : [0, 0, s];
      if ((t === WZ) === (s > 0)) g.quad(q[0], q[1], q[2], q[3], n, look[0], look[1], [q0, q0, q1, q1]);
      else g.quad(q[1], q[0], q[3], q[2], n, look[0], look[1], [q0, q0, q1, q1]);
    }
  }
  g.b = sideOut ? 1 : 2;
  const F = th + 0.05, fa = sideOut ? 1 : 0.6, w = 0.1;
  for (const h of holes) {
    if (v === 'open') continue;
    box(h[0] - w, h[0] + 0.02, h[2], h[3] + w, -F, F, TL, trim, fa, 'b'); box(h[1] - 0.02, h[1] + w, h[2], h[3] + w, -F, F, TL, trim, fa, 'b'); box(h[0], h[1], h[3] - 0.02, h[3] + w, -F, F, TL, trim, fa, 'we');
    if (h[2] > 0) {
      box(h[0] - w - 0.05, h[1] + w + 0.05, h[2] - w, h[2] + 0.02, -F - 0.06, F + 0.06, TL, trim, fa);
      const m0 = g.g.map((a) => a.length), mw = h[1] - h[0], n = mw > 3.6 ? 3 : mw > 2.4 ? 3 : mw > 1.5 ? 2 : 1;
      for (let q = 1; q < n; q++) { const u = h[0] + (mw * q) / n; box(u - 0.03, u + 0.03, h[2], h[3], -0.03, 0.03, TL, trim, fa, 'tb'); }
      if (v !== 'shop' && v !== 'small') { const m = h[2] + (h[3] - h[2]) * 0.55; box(h[0], h[1], m - 0.03, m + 0.03, -0.03, 0.03, TL, trim, fa, 'we'); }
      const m1 = g.g.map((a) => a.length);
      if (v !== 'shop' && st.shut && mw < 2) for (const e of [h[0] - 0.62, h[1] + 0.1]) box(e, e + 0.52, h[2], h[3], sideOut > 0 ? th : -th - 0.05, sideOut > 0 ? th + 0.05 : -th, 4, st.shut, fa, 'b');
      const GLASS0 = g.g[0].length;
      if (sideOut) { g.b = 0; box(h[0], h[1], h[2], h[3], -0.02, 0.02, 22, [0.30, 0.36, 0.42], 1, 'tbwe' + (t === WX ? 'ns'.replace(/n|s/g, '') : '')); g.b = 1; }
      if (sideOut) { const P = (g.pane ||= []); m1.forEach((e, b) => { if (e > m0[b]) P.push([b, m0[b], e - m0[b]]); }); const z = GLASS0; if (g.g[0].length > z) P.push([0, z, g.g[0].length - z]); }
    }
    if (v === 'door') { // the door itself, standing open on the inside
      const s = sideOut ? -sideOut : 1, a = pt(h[0] + 0.02, 0.05, s * (th + 0.02)), b = pt(h[0] + 0.08, 2.4, s * (th + 1.08));
      g.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), 4, st.door || trim, 0.7);
    }
    if (v === 'garage') box(h[0], h[1], h[3] - 0.45, h[3], -0.05, 0.05, 8, st.door || trim, 0.9, 'we');
  }
  if (sideOut && o.ground) box(-0.14, 5.14, -0.9, 0.1, -W2 - 0.05, W2 + 0.05, 7, [0.62, 0.6, 0.58], 0.8, 'b');
  if (sideOut && !o.plain) box(-0.13, 5.13, H - 0.14, H + 0.04, -W2 - 0.045, W2 + 0.045, TL, trim, 1);
  if (o.post0) box(-0.17, 0.17, o.ground ? -0.9 : 0, H + 0.04, -0.17, 0.17, st.post?.[0] ?? TL, st.post?.[1] ?? trim, 1, 'b');
  if (o.post1) box(4.83, 5.17, o.ground ? -0.9 : 0, H + 0.04, -0.17, 0.17, st.post?.[0] ?? TL, st.post?.[1] ?? trim, 1, 'b');
}

export function floorGeo(g, i, k, l, top, under, o = {}) {
  const x = i * T, z = k * T, y = l * L + 0.08, e = (o.edge || [0, 0, 0, 0]).map((q) => q * (o.over || 0)), x0 = x - e[3], x1 = x + T + e[1], z0 = z - e[0], z1 = z + T + e[2], a = o.out ? 1 : 0.8;
  g.b = o.out ? 1 : 2;
  g.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], top[0], top[1], a);
  if (!o.ground) {
    g.quad([x0, y - 0.2, z0], [x1, y - 0.2, z0], [x1, y - 0.2, z1], [x0, y - 0.2, z1], [0, -1, 0], under[0], under[1], o.out ? 0.55 : 0.78);
    g.b = 1;
    g.box(x0, y - 0.2, z0, x1, y, z1, o.edgeLook ? o.edgeLook[0] : 4, o.edgeLook ? o.edgeLook[1] : under[1], 0.9, 'tb');
  }
}

// Stairs (steps with a smooth collider) or a flat ramp. dir: the way up
export function rampGeo(g, i, k, l, dir, look, o = {}) {
  const [dx, dz] = DIRS[dir], cx = i * T + T / 2, cz = k * T + T / 2, y = l * L + 0.08, w = o.w || 2.5, sx = -dz, sz = dx, a = o.out ? 1 : 0.6;
  const at = (f, s, h) => [cx + dx * f + sx * s, y + h, cz + dz * f + sz * s];
  g.b = o.out ? 1 : 2;
  if (o.steps) {
    const n = 12;
    for (let q = 0; q < n; q++) {
      const f0 = -2.5 + (q * T) / n, f1 = f0 + T / n, h0 = (q * L) / n, h1 = h0 + L / n;
      g.quad(at(f0, -w, h0), at(f0, w, h0), at(f0, w, h1), at(f0, -w, h1), [-dx, 0, -dz], look[0], [look[1][0] * 0.78, look[1][1] * 0.78, look[1][2] * 0.78], a);
      g.quad(at(f0 - 0.04, -w, h1), at(f0 - 0.04, w, h1), at(f1, w, h1), at(f1, -w, h1), [0, 1, 0], look[0], look[1], a);
      for (const s of [-1, 1]) { const q4 = [at(f0, s * w, Math.max(0, h0 - 0.35)), at(f1, s * w, Math.max(0, h1 - 0.35)), at(f1, s * w, h1), at(f0, s * w, h1)]; if (s > 0) q4.reverse(); g.quad(...q4, [sx * s, 0, sz * s], look[0], look[1], a * 0.9); }
    }
  } else {
    const nl = Math.hypot(T, L), n = [(-dx * L) / nl, T / nl, (-dz * L) / nl];
    g.quad(at(-2.5, -w, 0), at(-2.5, w, 0), at(2.5, w, L), at(2.5, -w, L), n, look[0], look[1], a);
    for (const s of [-1, 1]) { const q4 = [at(-2.5, s * w, -0.18), at(2.5, s * w, L - 0.18), at(2.5, s * w, L), at(-2.5, s * w, 0)]; if (s > 0) q4.reverse(); g.quad(...q4, [sx * s, 0, sz * s], 4, look[1], a); }
  }
  const nl = Math.hypot(T, L), d = o.steps ? 0.36 : 0.18;
  g.quad(at(-2.5, w, -d + (o.steps ? 0.3 : 0)), at(-2.5, -w, -d + (o.steps ? 0.3 : 0)), at(2.5, -w, L - d), at(2.5, w, L - d), [(dx * L) / nl, -T / nl, (dz * L) / nl], look[0], look[1], a * 0.6);
}
export function rampH(i, k, l, dir) {
  const [dx, dz] = DIRS[dir], cx = i * T + T / 2, cz = k * T + T / 2, y = l * L + 0.08;
  return (x, z) => y + Math.max(0, Math.min(1, ((x - cx) * dx + (z - cz) * dz) / T + 0.5)) * L;
}

// ---------- the registry ----------
export class Pieces {
  constructor(world, land) { this.world = world; this.land = land; this.map = new Map(); this.edges = new Map(); this.onDestroy = null; this.queue = []; this.rev = 0; }

  get(t, i, k, l) { return this.map.get(keyOf(t, i, k, l)); }

  // the grid lines a piece touches; pieces that share one hold each other up
  lines(p) {
    const { t, i, k, l } = p, e = (a, x, z, y) => ((x + 512) * 1024 + (z + 512)) * 128 + (y + 4) * 3 + a; // a: 0 along x, 1 along z, 2 upright
    const flat = (y) => [e(0, i, k, y), e(0, i, k + 1, y), e(1, i, k, y), e(1, i + 1, k, y)];
    if (t === WX) return [e(1, i, k, l), e(1, i, k, l + 1), e(2, i, k, l), e(2, i, k + 1, l)];
    if (t === WZ) return [e(0, i, k, l), e(0, i, k, l + 1), e(2, i, k, l), e(2, i + 1, k, l)];
    if (t === RAMP) { const hi = DIRS[p.dir], f = flat(l + 1), n = hi[1] < 0 ? 0 : hi[1] > 0 ? 1 : hi[0] < 0 ? 2 : 3; return [...flat(l), f[n]]; }
    return flat(l);
  }

  add(p) {
    p.key = keyOf(p.t, p.i, p.k, p.l);
    p.type = 'piece';
    p.max ??= p.hp;
    this.map.set(p.key, p);
    p.ls = this.lines(p);
    for (const q of p.ls) { let s = this.edges.get(q); if (!s) this.edges.set(q, (s = new Set())); s.add(p); }
    p.ground = this.isGrounded(p);
    this.collide(p);
    this.rev++;
    return p;
  }

  isGrounded(p) {
    const x0 = p.i * T, z0 = p.k * T, y = p.l * L, h = (x, z) => this.land.heightAt(x, z), m = p.t === FLOOR ? 0.7 : 0.35;
    const pts = p.t === WX ? [[x0, z0], [x0, z0 + 2.5], [x0, z0 + 5]] : p.t === WZ ? [[x0, z0], [x0 + 2.5, z0], [x0 + 5, z0]] : [[x0 + 0.3, z0 + 0.3], [x0 + 4.7, z0 + 0.3], [x0 + 0.3, z0 + 4.7], [x0 + 4.7, z0 + 4.7], [x0 + 2.5, z0 + 2.5]];
    return pts.some((q) => h(q[0], q[1]) > y - m);
  }

  collide(p) {
    const W = this.world, { t, i, k, l } = p, y = l * L, x = i * T, z = k * T, C = (p.cols = []);
    if (t === FLOOR) C.push(W.box(x, y - 0.12, z, x + T, y + 0.08, z + T, p));
    else if (t === RAMP) C.push(W.surface(x, z, x + T, z + T, y - 0.1, y + L + 0.1, rampH(i, k, l, p.dir), 0.3, p));
    else if (t === ROOF) C.push(W.surface(x, z, x + T, z + T, p.y0 ?? y, p.y1 ?? y + 2.4, p.h, 0.25, p));
    else {
      const holes = HOLES[p.v] || [], H = p.v === 'half' || p.v === 'rail' ? 1.05 : L, w = p.thin ? 0.08 : 0.11, us = [0, 5];
      for (const h of holes) us.push(h[0], h[1]);
      us.sort((a, b) => a - b);
      const add = (u0, u1, v0, v1) => { if (u1 - u0 > 0.02 && v1 - v0 > 0.02) C.push(t === WX ? W.box(x - w, y + v0, z + u0, x + w, y + v1, z + u1, p) : W.box(x + u0, y + v0, z - w, x + u1, y + v1, z + w, p)); };
      for (let a = 0; a < us.length - 1; a++) {
        const h = holes.find((q) => us[a] >= q[0] - 1e-6 && us[a + 1] <= q[1] + 1e-6), lo = p.ground ? -1 : 0;
        if (h) { if (h[2] > 0) add(us[a], us[a + 1], lo, h[2]); add(us[a], us[a + 1], h[3], H); } else add(us[a], us[a + 1], lo, H);
      }
    }
  }

  recollide(p) { for (const c of p.cols) this.world.remove(c); this.collide(p); this.rev++; }

  hurt(p, dmg, by) {
    if (p.gone) return false;
    p.hp -= dmg;
    if (p.hp > 0) return false;
    this.kill(p, by);
    return true;
  }

  kill(p, by, quiet) {
    if (p.gone) return;
    p.gone = true;
    this.map.delete(p.key);
    for (const c of p.cols) this.world.remove(c);
    for (const q of p.ls) this.edges.get(q)?.delete(p);
    this.rev++;
    p.bld?.hide(p);
    this.onDestroy?.(p, by, quiet);
    const seen = new Set();
    for (const q of p.ls) for (const o of this.edges.get(q) || []) if (!seen.has(o)) this.support(o, seen, by);
  }

  // follow connections until something stands on the ground; otherwise the whole cluster comes down
  support(p, seen, by) {
    const part = [p];
    seen.add(p);
    let held = false;
    for (let a = 0; a < part.length; a++) {
      const o = part[a];
      if (o.ground && !o.gone) { held = true; if (a > 3) break; }
      if (held) break;
      for (const q of o.ls) for (const n of this.edges.get(q) || []) if (!seen.has(n)) { seen.add(n); part.push(n); }
    }
    if (held) return;
    let d = 0;
    for (const o of part) if (!o.gone && !o.falling) { o.falling = true; this.queue.push({ o, t: 0.05 + (d++) * 0.018, by }); }
  }

  update(dt) {
    for (let a = this.queue.length - 1; a >= 0; a--) {
      const q = this.queue[a];
      q.t -= dt;
      if (q.t <= 0) { this.queue.splice(a, 1); this.kill(q.o, null, a % 3 > 0); }
    }
  }
}

// ---------- a finished building: one mesh, with a slice of it per piece ----------
export class Building {
  constructor(gfx, mats, name) { this.gfx = gfx; this.mats = mats; this.name = name; this.pieces = []; this.geo = null; }

  // parts: [piece, fn(geo)] in drawing order
  finish(parts, ox, oy, oz) {
    const g = new Geo(ox, oy, oz);
    for (const [p, fn] of parts) {
      const s = g.g.map((a) => a.length);
      g.pane = null; fn(g); p.pane = g.pane;
      p.rng ||= [];
      g.g.forEach((a, b) => { if (a.length > s[b]) p.rng.push([b, s[b], a.length - s[b]]); });
    }
    const n0 = g.g[0].length, n1 = g.g[1].length, all = n0 + n1 + g.g[2].length, off = [0, n0, n0 + n1];
    for (const [p] of parts) if (!p._o) { p._o = 1; p.rng = p.rng.map((r) => [off[r[0]] + r[1], r[2]]); p.bld = this; if (p.pane) p.pane = p.pane.map((r) => [off[r[0]] + r[1], r[2]]); }
    this.geo = g.build();
    this.far = n0 + n1;
    this.nearAt = n0;
    this.total = all;
    const mk = (m, sc) => { const q = new THREE.Mesh(this.geo, m); q.position.set(ox, oy, oz); q.updateMatrix(); q.matrixWorld.copy(q.matrix); q.matrixAutoUpdate = false; sc.add(q); return q; };
    this.mesh = mk(this.mats.build, this.gfx.scene);
    this.twin = mk(this.mats.buildDepth, this.gfx.shadow);
    // the window glass shares every point with the walls but is drawn see-through; up close it takes over from the painted far version
    const pg = (this.paneGeo = new THREE.BufferGeometry());
    for (const k in this.geo.attributes) pg.setAttribute(k, this.geo.attributes[k]);
    pg.setIndex(this.geo.index); pg.setDrawRange(0, n0); pg.boundingSphere = this.geo.boundingSphere; pg.boundingBox = this.geo.boundingBox;
    this.panes = new THREE.Mesh(pg, this.mats.pane); this.panes.matrixWorld.copy(this.mesh.matrixWorld); this.panes.matrixAutoUpdate = false; this.panes.position.copy(this.mesh.position); this.panes.updateMatrix(); this.panes.renderOrder = -2; this.panes.visible = false; this.panes.layers.set(1);
    if (n0) this.gfx.over.add(this.panes);
    this.center = this.geo.boundingSphere.center.clone().add(new THREE.Vector3(ox, oy, oz));
    this.radius = this.geo.boundingSphere.radius;
  }

  // the glass and the bars across it
  smash(p) { const r = p.pane; p.pane = null; if (r) this.blank(r); }
  hide(p) { p.pane = null; this.blank(p.rng || []); }

  blank(R) {
    const ix = this.geo.index;
    for (const [s, n] of R) { ix.array.fill(0, s, s + n); ix.addUpdateRange(s, n); }
    ix.needsUpdate = true;
  }

  update(cam) {
    const d = cam.position.distanceTo(this.center) - this.radius, near = d < 62;
    this.geo.setDrawRange(near ? this.nearAt : 0, near ? this.total - this.nearAt : this.far);
    this.panes.visible = near;
  }

  dispose() { this.gfx.scene.remove(this.mesh); this.gfx.shadow.remove(this.twin); this.gfx.over.remove(this.panes); this.geo.dispose(); }
}
