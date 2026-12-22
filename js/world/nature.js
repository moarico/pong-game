// Trees, bushes and rocks: where they grow, how they fall.
import * as THREE from 'three';
import { A } from '../core/assets.js';
import { material, depthMaterial } from '../core/materials.js';
import { Pool } from '../core/pool.js';
import { regionAt, coldAt, PLACES, RIFT } from './island.js';
import { makeRng, fbm, clamp } from '../core/util.js';

// ---------- trees, bushes and rocks ----------
export const KIND = {
  oakA: { r: 0.34, hp: 150, m: 'wood', H: 6 }, oakB: { r: 0.62, hp: 190, m: 'wood', H: 4 }, oakC: { r: 0.6, hp: 190, m: 'wood', H: 4 }, pineA: { r: 0.32, hp: 150, m: 'wood', H: 12 }, pineB: { r: 0.34, hp: 150, m: 'wood', H: 9 }, dead: { r: 0.3, hp: 100, m: 'wood', H: 9 }, palm: { r: 0.24, hp: 120, m: 'wood', H: 7 },
  bush: { r: 0 }, rock1: { r: 1.15, hp: 220, m: 'stone', H: 1.3 }, rock2: { r: 0.95, hp: 220, m: 'stone', H: 1.1 }, rock3: { r: 0.85, hp: 220, m: 'stone', H: 1.3 }, fern: { small: 1 }, plant: { small: 1 }, flowerA: { small: 1 }, flowerB: { small: 1 }, nettle: { small: 1 }, grassTall: { small: 1 },
};

const SUM = [[1.05, 1.02, 0.85], [0.92, 1, 0.9], [1.18, 1.08, 0.78], [1, 1, 1]], FIR = [[0.9, 0.96, 0.92], [1, 1, 0.9], [1.05, 1.02, 0.82]], AUT = [[1.9, 1.15, 0.45], [2.1, 0.92, 0.38], [1.75, 1.3, 0.5]];
const PINK = [[3.3, 1.12, 4.3], [3.7, 1.35, 4.9], [2.9, 0.92, 3.6]], ODD = [[1.5, 0.62, 5.2], [0.8, 1.0, 5.6], [2.2, 0.55, 4.6]];
const LEAF = { oakA: SUM, oakB: SUM, oakC: SUM, pineA: FIR, pineB: FIR, dead: FIR, bush: SUM };

export class Nature {
  constructor(gfx, land, world, avoid, trees) {
    this.gfx = gfx;
    this.land = land;
    this.world = world;
    this.list = [];
    this.small = [];
    const U = { uTR: { value: A.tex.nature } };
    const mat = material('nature', { TINT: 1, WIND: '.10' }, U, { side: THREE.DoubleSide, alphaToCoverage: true }), dep = depthMaterial('nature', { WIND: '.10' }, U, { side: THREE.DoubleSide });
    this.mat = mat;
    this.dep = dep;
    this.pools = {};
    for (const k in KIND) this.pools[k] = KIND[k].small ? [new Pool(gfx, A.geo[`${k}_0`], mat, null, 64, { tint: true })] : [new Pool(gfx, A.geo[`${k}_0`], mat, null, 32, { tint: true }), new Pool(gfx, A.geo[`${k}_1`], mat, null, 64, { tint: true }), new Pool(gfx, A.geo[`${k}_1`], null, dep, 64, {}), new Pool(gfx, A.geo[`${k}_2`] || A.geo[`${k}_1`], mat, null, 128, { tint: true })];
    this.scatter(avoid, trees);
    this.falling = [];
  }

  put(k, x, z, s, rng, y) {
    const K = KIND[k], rot = rng() * 6.283, o = { k, x, y: y ?? this.land.heightAt(x, z) - 0.05, z, s, rot, m: null, rad: K.small ? 1 : k.startsWith('rock') || k === 'bush' ? 2.2 * s : 7.5 * s, cy: K.small ? 0.4 : k.startsWith('rock') || k === 'bush' ? 0.8 : 5.5 * s };
    o.m = new THREE.Matrix4().makeRotationY(rot).scale(new THREE.Vector3(s, s, s)).setPosition(x, o.y, z).elements.slice();
    const Q = regionAt(x, z), broad = k.startsWith('oak') || k === 'bush', lf = LEAF[k] ? rng.pick(broad && rng() < Q.rift ? ODD : broad && rng() < Q.cherry * 0.8 ? PINK : broad && rng() < 0.05 + Q.autumn * 0.85 ? AUT : LEAF[k]) : k === 'grassTall' && Q.rift > 0.3 ? [1.4, 0.8, 4.4] : [1, 1, 1], v = 0.86 + rng() * 0.28;
    o.a = [lf[0] * v, lf[1] * v, lf[2] * v, 1];
    const snow = o.y > 21 && coldAt(x, z) > 0.5, red = Q.desert > 0.5;
    if (snow) o.a = [1.9 * v, 2.1 * v, 2.5 * v, 1];
    o.b = k.startsWith('rock') ? (snow ? [1.7, 1.8, 2, 1] : red ? [1.55 * v, 0.88 * v, 0.62 * v, 1] : [0.80 * v, 0.80 * v, 0.80 * v, 1]) : [v, v, v, 1];
    if (K.small) { this.small.push(o); return o; }
    if (K.r) {
      const r = K.r * s * (k.startsWith('rock') ? 0.86 : 1);
      o.hp = o.max = K.hp;
      o.mat = K.m;
      o.type = 'tree';
      o.col = this.world.box(x - r, o.y - 1, z - r, x + r, o.y + K.H * s, z + r, o);
    }
    this.list.push(o);
    return o;
  }

  scatter(avoid, trees) {
    const L = this.land, I = L.isl, rng = makeRng(17), n = I.n2, cells = new Map(), key = (x, z) => ((x / 6) | 0) * 1000 + ((z / 6) | 0);
    const free = (x, z, r) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of cells.get(key(x + 600 + a * 6, z + 600 + b * 6)) || []) if (Math.hypot(o[0] - x, o[1] - z) < r + o[2]) return false; return true; };
    const mark = (x, z, r) => { const k = key(x + 600, z + 600); cells.has(k) || cells.set(k, []); cells.get(k).push([x, z, r]); };
    const ok = (x, z, m) => { const i = Math.round((x + I.H) / I.S), j = Math.round((z + I.H) / I.S), k = j * I.V + i; if (I.roadD[k] < m) return false; for (const a of avoid) if (x > a.x0 - m && x < a.x1 + m && z > a.z0 - m && z < a.z1 + m) return false; return true; };
    for (const t of trees) { this.put(t[0], t[1], t[2], t[3] || 1, rng); mark(t[1], t[2], 1.5); }
    for (let i = 0, c = 0; i < 16000 && c < 940; i++) {
      const x = rng.range(-325, 325), z = rng.range(-325, 325), y = L.heightAt(x, z);
      if (y < 1.0 || L.normalAt(x, z).y < 0.82) continue;
      const pad = PLACES.some((p) => Math.abs(x - p.x) < p.hx && Math.abs(z - p.z) < p.hz), f = fbm(n, x * 0.011, z * 0.011, 2), Q = regionAt(x, z), camp = Q.pine > 0.4 ? 0.75 : 0, den = pad ? 0 : clamp(0.30 + f * 1.3 + camp + Q.cherry * 0.35 + Q.autumn * 0.25 - Q.desert * 0.8, Q.desert > 0.5 ? 0.05 : 0.10, 1);
      if (Q.rift > 0.5 && Math.hypot(x - RIFT.x, z - RIFT.z) < RIFT.r + 3) continue;
      let k;
      if (y < 2.9) k = rng() < 0.5 ? 'palm' : null;
      else if (rng() > den) k = null;
      else if (Q.desert > 0.5) k = rng() < 0.6 ? 'dead' : 'bush';
      else if (y > 27 || camp || Q.cold > 0.4) k = rng.pick(['pineA', 'pineB', 'pineA', 'pineB', 'dead']);
      else if (Q.cherry > 0.4) k = rng.pick(['oakB', 'oakC', 'oakC']);
      else k = f > 0.35 && n(x * 0.004, z * 0.004 + 40) > 0.25 ? rng.pick(['pineA', 'pineB']) : rng.pick(['oakA', 'oakB', 'oakC', 'oakC', 'oakC', 'oakA', 'pineB']);
      if (!k || !ok(x, z, 3.2) || !free(x, z, k === 'palm' ? 4 : 2.4)) continue;
      this.put(k, x, z, rng.range(0.85, 1.3), rng); mark(x, z, 2); c++;
    }
    for (let i = 0, c = 0; i < 6000 && c < 420; i++) {
      const x = rng.range(-325, 325), z = rng.range(-325, 325), y = L.heightAt(x, z), rock = rng() < 0.34;
      if (y < (rock ? -0.6 : 2.6) || !ok(x, z, 1.8) || !free(x, z, 1.2)) continue;
      if (!rock && L.normalAt(x, z).y < 0.8) continue;
      this.put(rock ? rng.pick(['rock1', 'rock2', 'rock3']) : 'bush', x, z, rock ? rng.range(0.5, 1.9) : rng.range(0.7, 1.25), rng); mark(x, z, 1.4); c++;
    }
    for (let i = 0, c = 0; i < 9000 && c < 4600; i++) {
      const x = rng.range(-315, 315), z = rng.range(-315, 315), y = L.heightAt(x, z);
      if (y < 2.9 || y > 30 || !ok(x, z, 0.8)) continue;
      const f = n(x * 0.03, z * 0.03 + 9), k = f > 0.35 ? rng.pick(['flowerA', 'flowerB', 'flowerA']) : rng.pick(['fern', 'plant', 'nettle', 'grassTall', 'grassTall', 'grassTall']);
      for (let q = 0; q < 3; q++) this.put(k, x + rng.range(-1.6, 1.6), z + rng.range(-1.6, 1.6), rng.range(0.8, 1.4), rng), c++;
    }
    // small plants are looked up by square so only nearby ones cost anything
    this.grid = new Map();
    for (const o of this.small) { const k = Math.floor(o.x / 32) * 100 + Math.floor(o.z / 32); this.grid.has(k) || this.grid.set(k, []); this.grid.get(k).push(o); }
  }

  fell(o) { // a harvested tree topples, a rock crumbles
    this.world.remove(o.col);
    o.dead = true;
    if (o.mat === 'wood') this.falling.push({ o, t: 0, ax: Math.random() * 6.28 });
  }

  update(dt, cam) {
    const p = cam.position, fr = this.gfx.frustum, sf = this.gfx.sf, s = (this._s ||= new THREE.Sphere()), P = this.pools, far = 700;
    for (const k in P) for (const q of P[k]) q.begin();
    for (const o of this.list) {
      if (o.dead) continue;
      const dx = o.x - p.x, dz = o.z - p.z, d = dx * dx + dz * dz;
      if (d > far * far || (d > 40000 && o.rad < 3)) continue;
      s.center.set(o.x, o.y + o.cy, o.z); s.radius = o.rad;
      const q = P[o.k];
      if (fr.intersectsSphere(s)) q[d < 900 ? 0 : d < 7500 ? 1 : 3].add(o.m, o.a, o.b);
      if (d < 9000 && sf.intersectsSphere(s)) q[2].add(o.m);
    }
    const gx = Math.floor(p.x / 32), gz = Math.floor(p.z / 32);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of this.grid.get((gx + a) * 100 + gz + b) || []) {
      s.center.set(o.x, o.y + 0.4, o.z); s.radius = 1;
      if ((o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 2000 && fr.intersectsSphere(s)) P[o.k][0].add(o.m, o.a, o.b);
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i], o = f.o, M = (this._m ||= new THREE.Matrix4()), R = (this._r ||= new THREE.Matrix4());
      f.t += dt;
      if (f.t > 2.1) { this.falling.splice(i, 1); continue; }
      const a = Math.min(1.5, f.t * f.t * 1.3), sc = f.t > 1.5 ? Math.max(0.01, 1 - (f.t - 1.5) / 0.6) : 1;
      M.makeTranslation(o.x, o.y, o.z).multiply(R.makeRotationAxis(new THREE.Vector3(Math.cos(f.ax), 0, Math.sin(f.ax)), a)).multiply(R.makeRotationY(o.rot)).multiply(R.makeScale(o.s * sc, o.s * sc, o.s * sc));
      P[o.k][0].add(M, o.a, o.b); P[o.k][2].add(M);
    }
    for (const k in P) for (const q of P[k]) q.end();
  }

  dispose() { for (const k in this.pools) for (const q of this.pools[k]) { q.mesh?.parent?.remove(q.mesh); q.twin?.parent?.remove(q.twin); q.geo.dispose(); } }
}
