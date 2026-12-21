// Path finding over the building grid: fields, floors, doors and stairs are all the same kind of step.
import { TILE as T, LVL as L } from '../config.js';
import { FLOOR, WX, WZ, RAMP, DIRS, PASS } from '../world/kit.js';

export class Nav {
  constructor(land, pieces) { this.land = land; this.P = pieces; this.h = new Map(); this.heap = []; }

  height(i, k) { const q = i * 4096 + k; let v = this.h.get(q); if (v === undefined) this.h.set(q, (v = this.land.heightAt(i * T + 2.5, k * T + 2.5))); return v; }

  // standing height of a cell on a level, or null
  stand(i, k, l) {
    if (this.P.get(FLOOR, i, k, l)) return l * L + 0.1;
    const h = this.height(i, k);
    if (Math.round(h / L) === l && h > -7) return h;
    return this.P.get(RAMP, i, k, l) ? l * L + L / 2 : null;
  }

  level(x, y, z) { const i = Math.floor(x / T), k = Math.floor(z / T), l = Math.floor((y + 1.2) / L); if (this.stand(i, k, l) !== null) return [i, k, l]; const r = Math.round(this.height(i, k) / L); return [i, k, this.stand(i, k, l + 1) !== null ? l + 1 : this.stand(i, k, l - 1) !== null ? l - 1 : r]; }

  wall(i, k, d, l) { const w = d === 0 ? this.P.get(WZ, i, k, l) : d === 2 ? this.P.get(WZ, i, k + 1, l) : d === 1 ? this.P.get(WX, i + 1, k, l) : this.P.get(WX, i, k, l); return w && !PASS.has(w.v); }

  steps(n, out) {
    const { i, k, l } = n, ramp = this.P.get(RAMP, i, k, l), here = this.stand(i, k, l);
    out.length = 0;
    for (let d = 0; d < 4; d++) {
      const a = i + DIRS[d][0], b = k + DIRS[d][1];
      if (ramp && d === ramp.dir) { if (this.stand(a, b, l + 1) !== null && !this.wall(i, k, d, l + 1)) out.push([a, b, l + 1, 1.3]); continue; }
      if (ramp && d !== (ramp.dir + 2) % 4) continue;
      if (this.wall(i, k, d, l)) continue;
      const r2 = this.P.get(RAMP, a, b, l), up = this.stand(a, b, l);
      if (r2 ? r2.dir === d : up !== null) { if (Math.abs((up ?? here) - here) < 3.4) out.push([a, b, l, up !== null && up < -1 ? 4 : 1 + Math.abs(up - here) * 0.15]); continue; }
      if (r2) continue;
      const down = this.P.get(RAMP, a, b, l - 1);
      if (down) { if (down.dir === (d + 2) % 4) out.push([a, b, l - 1, 1.3]); continue; }
      const t = this.height(a, b), tl = Math.round(t / L);
      if (tl !== l && Math.abs(t - here) < 3 && t > -7) { if (!this.wall(i, k, d, tl)) out.push([a, b, tl, 1.4]); } else for (let q = l - 1; q >= l - 2; q--) if (this.stand(a, b, q) !== null) { out.push([a, b, q, 3]); break; }
    }
  }

  // returns way points; when the goal is out of reach or far, the way to the nearest cell found
  path(from, to, limit = 650) {
    const [si, sk, sl] = this.level(from.x, from.y, from.z), [gi, gk, gl] = this.level(to.x, to.y, to.z), key = (i, k, l) => (i + 512) * 32768 + (k + 512) * 32 + l + 4, H = (i, k, l) => { const a = Math.abs(i - gi), b = Math.abs(k - gk); return a + b + Math.abs(l - gl) * 1.5; };
    const open = this.heap, seen = new Map(), out = [], push = (n) => { let c = open.length; open.push(n); while (c) { const p = (c - 1) >> 1; if (open[p].f <= n.f) break; open[c] = open[p]; c = p; } open[c] = n; }, pop = () => { const r = open[0], n = open.pop(); if (open.length) { let c = 0; for (;;) { let q = c * 2 + 1; if (q >= open.length) break; if (q + 1 < open.length && open[q + 1].f < open[q].f) q++; if (open[q].f >= n.f) break; open[c] = open[q]; c = q; } open[c] = n; } return r; };
    open.length = 0;
    const s = { i: si, k: sk, l: sl, g: 0, h: H(si, sk, sl), p: null };
    s.f = s.h;
    push(s);
    seen.set(key(si, sk, sl), 0);
    let best = s, n = 0;
    while (open.length && n++ < limit) {
      const c = pop();
      if (c.h < best.h) best = c;
      if (c.h === 0) break;
      this.steps(c, out);
      for (const [i, k, l, w] of out) {
        const q = key(i, k, l), g = c.g + w, o = seen.get(q);
        if (o !== undefined && o <= g) continue;
        seen.set(q, g);
        const h = H(i, k, l);
        push({ i, k, l, g, h, f: g + h * 1.15, p: c });
      }
    }
    const r = [];
    for (let c = best; c; c = c.p) { const y = this.stand(c.i, c.k, c.l) ?? c.l * L; r.push({ x: c.i * T + 2.5, y, z: c.k * T + 2.5 }); if (c.p) r.push({ x: (c.i + c.p.i) * T / 2 + 2.5, y, z: (c.k + c.p.k) * T / 2 + 2.5, door: 1 }); }
    r.pop();
    r.reverse();
    return { pts: r, done: best.h === 0 };
  }
}
