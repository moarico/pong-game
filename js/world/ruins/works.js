// The stone yard: arches, walls, towers, giant heads, guardians and pavilions that every ruin on the island is put together from.
// One Works builds one site; each part finds its own footing, so ruins can stand on a slope.
import { Mason, BLOCK, RUBBLE, WORN, PALE, WARM, DARK, MOSS } from '../mason.js';

const PI = Math.PI;

export class Works {
  // h(x, z): height of the ground, solid(x0, y0, z0, x1, y1, z1): adds something you can't walk through
  constructor(x, z, h, solid, rng) { this.x = x; this.z = z; this.h = h; this.y = h(x, z); this.solid = solid; this.rng = rng; this.g = new Mason(x, this.y, z); this.fires = []; this.chests = []; this.loot = []; this.tone = PALE; }

  // the lowest ground under something r wide, so that nothing hangs in the air
  foot(x, z, r = 0.8) { const h = this.h; return Math.min(h(x, z), h(x + r, z), h(x - r, z), h(x, z + r), h(x, z - r)); }

  shade(c = this.tone) { const k = 0.84 + this.rng() * 0.28; return c.map((q) => q * k); }

  post(x, z, w, y0, y1) { this.solid(x - w, y0, z - w, x + w, y1, z + w); }

  // solid along a line, however it is turned
  bar(ax, az, bx, bz, w, y0, y1) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (w * 1.5))); for (let i = 0; i <= n; i++) this.post(ax + (bx - ax) * i / n, az + (bz - az) * i / n, w, y0, y1); }

  fire(x, z, y = this.foot(x, z, 0.4)) { this.g.bowl(x, y, z); this.post(x, z, 0.4, y - 0.5, y + 1.15); this.fires.push({ x, y: y + 1.36, z, w: 0.36, h: 1.0, p: {} }); }

  chest(x, z, rot = 0, y = this.h(x, z)) { this.chests.push({ x, y, z, rot }); }

  drop(x, z, w = 1.5, y = this.h(x, z)) { this.loot.push({ x, y: y + 0.1, z, rot: 0, w }); }

  column(x, z, h, { yaw = 0, k = 1, y = this.foot(x, z, k) } = {}) { const full = h > 3.5 && h % 1 < 0.95; this.g.column(x, y, z, h, yaw, full, this.shade(), k); this.post(x, z, 0.76 * k, y - 1, y + h); return y; }

  // fallen stones
  rubble(x, z, r, n, k = 0.4) { const { g, rng } = this; for (let i = 0; i < n; i++) { const a = rng() * 6.28, d = Math.sqrt(rng()) * r, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, s = k * (0.4 + rng() * 0.8), y = this.foot(X, Z, s * 0.6); g.slab([X, y + s * 0.45, Z], [s * 1.25, s * 0.8, s], [(rng() - 0.5) * 0.7, rng() * 6, (rng() - 0.5) * 0.7], rng() < 0.5 ? RUBBLE : BLOCK, this.shade(rng() < 0.25 ? MOSS : DARK), 0.6); if (s > 0.42) this.post(X, Z, s * 0.95, y - 0.5, y + s * 1.1); } }

  // worn flagstones along a line; w: how many side by side
  path(ax, az, bx, bz, w = 3, gone = 0.08) { const { g, rng } = this, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, yaw = Math.atan2(-uz, ux); for (let d = 0.55; d < l; d += 1.12) for (let s = 0; s < w; s++) { if (rng() < gone) continue; const o = (s - (w - 1) / 2) * 1.04 + (rng() - 0.5) * 0.08, X = ax + ux * d - uz * o, Z = az + uz * d + ux * o; g.slab([X, this.h(X, Z) + 0.01 + rng() * 0.05, Z], [0.51, 0.09, 0.48], [(rng() - 0.5) * 0.04, yaw + (rng() - 0.5) * 0.07, (rng() - 0.5) * 0.04], rng() < 0.6 ? WORN : BLOCK, this.shade(rng() < 0.2 ? MOSS : this.tone), 0.6); } }

  // paving in rings, with dark bands between
  round(x, z, R, dark = [0.56, 0.55, 0.58]) { const { g, rng } = this, y = this.h(x, z); g.drum([x, y, z], [[-0.2, 1.5], [0.07, 1.45]], 20, WORN, WARM); let r = 1.55, b = 0; while (r < R - 0.3) { const t = b % 2 ? 0.5 : Math.min(1.9, R - r), m = r + t / 2, n = Math.round(m * 6.283 / (b % 2 ? 0.95 : 1.75)); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.28318 + b * 0.13; if (rng() < 0.03) continue; g.slab([x + Math.cos(a) * m, y - 0.02 + rng() * 0.035, z + Math.sin(a) * m], [t / 2 - 0.02, 0.08, PI * m / n - 0.03], [(rng() - 0.5) * 0.02, -a, (rng() - 0.5) * 0.02], b % 2 ? BLOCK : WORN, this.shade(b % 2 ? dark : undefined), 0.7); } r += t + 0.04; b++; } }

  // a wall from a to b. top(q): height along it, 0 to 1; hole(q): [from, to] left open there
  wall(ax, az, bx, bz, top, { t = 0.45, hole = null, look = RUBBLE, step = 0.95, y = null } = {}) {
    const { g, rng } = this, l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / step)), w = l / n / 2, yaw = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) / n, H = top(q) - rng() * 0.3, X = ax + (bx - ax) * q, Z = az + (bz - az) * q, Y = y ?? this.foot(X, Z, w); if (H < 0.35) continue; const o = hole && hole(q);
      const part = (a, b) => { if (b - a < 0.2) return; g.slab([X, Y + (a + b) / 2, Z], [w + 0.01, (b - a) / 2, t * (0.96 + rng() * 0.08)], [0, yaw, 0], look, this.shade(look === RUBBLE ? WARM : undefined), a > 0 ? 1 : 0.5); this.bar(X - Math.cos(yaw) * w * 0.6, Z + Math.sin(yaw) * w * 0.6, X + Math.cos(yaw) * w * 0.6, Z - Math.sin(yaw) * w * 0.6, t, Y + a, Y + b); };
      if (o) { part(-0.6, Math.min(o[0], H)); if (H > o[1]) part(o[1], H); } else part(-0.6, H);
      if (!o || H > o[1] || H <= o[0]) g.slab([X, Y + H + 0.05, Z], [w + 0.04, 0.09, t + 0.08], [(rng() - 0.5) * 0.05, yaw, (rng() - 0.5) * 0.06], WORN, this.shade(rng() < 0.3 ? MOSS : undefined));
    }
  }

  // two piers and a ring of wedge stones. w: half the opening, h: where the curve starts, miss: stones that have fallen
  arch(x, z, yaw, { w = 2, h = 3.6, p = 0.75, d = 0.75, n = 11, miss = [], y = null, key = true } = {}) {
    const { g, rng } = this, C = Math.cos(yaw), S = -Math.sin(yaw), t = Math.max(0.45, w * 0.18), r = w + t, Y = y ?? Math.max(this.foot(x + C * w, z + S * w), this.foot(x - C * w, z - S * w));
    for (const m of [-1, 1]) { const o = (w + p) * m, X = x + C * o, Z = z + S * o, F = y ?? this.foot(X, Z, p), H = Y + h - F, k = Math.max(3, Math.round(H / 0.7)); g.slab([X, F + 0.25, Z], [p + 0.22, 0.45, d + 0.22], [0, yaw, 0], BLOCK, this.shade(), 0.5); for (let i = 0; i < k; i++) g.slab([X, F + 0.3 + (i + 0.5) * (H - 0.3) / k, Z], [p - (i % 2) * 0.05, (H - 0.3) / k / 2, d - (i % 2) * 0.05], [0, yaw + (rng() - 0.5) * 0.03, 0], BLOCK, this.shade()); g.slab([X, Y + h + 0.1, Z], [p + 0.18, 0.14, d + 0.16], [0, yaw, 0], WORN, WARM); this.bar(X - C * p * 0.5, Z - S * p * 0.5, X + C * p * 0.5, Z + S * p * 0.5, Math.min(p, d), F - 1, Y + h + 0.24); }
    for (let i = 0; i < n; i++) { if (miss.includes(i)) continue; const a = (i + 0.5) / n * PI, K = key && i === (n >> 1), X = x + C * Math.cos(a) * r, Z = z + S * Math.cos(a) * r, V = Y + h + 0.2 + Math.sin(a) * r; g.slab([X, V, Z], [K ? t * 1.25 : t, PI * r / n / 2 - 0.012, K ? d * 1.02 : d * 0.86], [0, yaw, a], WORN, this.shade(K ? WARM : undefined)); this.post(X, Z, t * 0.9, V - t * 0.8, V + t * 0.8); }
    return Y + h + 0.2 + r + t;
  }

  // a round tower with steps winding up the outside; top is open
  tower(x, z, { r = 3.4, h = 8, from = 0, y = this.foot(x, z, r), jag = 0 } = {}) {
    const { g, rng } = this, N = 26, rows = Math.round(h / 0.8);
    for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) { const a = (i + (j % 2) * 0.5) / N * 6.28318, u = (j + 0.5) * h / rows; g.slab([x + Math.cos(a) * (r - 0.3), y + u, z + Math.sin(a) * (r - 0.3)], [0.34 + rng() * 0.05, h / rows / 2, PI * r / N], [0, -a, 0], j % 4 === 3 ? WORN : BLOCK, this.shade(j % 4 === 3 ? WARM : undefined), j ? 1 : 0.5); }
    g.drum([x, y, z], [[h - 0.2, r + 0.1], [h - 0.05, r + 0.22], [h + 0.1, r + 0.22]], 28, WORN, WARM); for (let i = 0; i < 7; i++) { const u = ((i + 0.5) / 7 * 2 - 1) * r, w = Math.sqrt(r * r - u * u); this.solid(x - w, y - 1, z + u - r / 7, x + w, y + h + 0.1, z + u + r / 7); }
    const n = Math.ceil(h / 0.33), T = Math.min(6.283 * 1.25, n * 1.05 / (r + 0.8)); for (let i = 0; i < n; i++) { const a = from + (i + 0.5) / n * T, k = (i + 1) / n * h + (i === n - 1 ? 0.08 : 0), X = x + Math.cos(a) * (r + 0.72), Z = z + Math.sin(a) * (r + 0.72); g.slab([X, y + k - 0.17, Z], [0.86, 0.18, T / n * (r + 1.5) / 2 + 0.02], [0, -a, 0], WORN, this.shade(), 0.8); if (i % 3 === 1) g.slab([X, y + k - 0.75, Z], [0.55, 0.5, 0.3], [0, -a, 0], BLOCK, this.shade(DARK)); this.post(X, Z, 0.68, y + k - 1.2, y + k); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28318, e = from + T, gap = Math.abs(Math.atan2(Math.sin(a - e), Math.cos(a - e))) < 0.45; if (gap || rng() < jag) continue; const X = x + Math.cos(a) * (r - 0.12), Z = z + Math.sin(a) * (r - 0.12); g.slab([X, y + h + 0.5, Z], [0.3, 0.55, PI * r / 14 * 0.62], [0, -a, 0], BLOCK, this.shade()); this.post(X, Z, 0.4, y + h, y + h + 1.05); }
    return y + h + 0.1;
  }

  // a giant stone head, half sunk in the ground
  head(x, z, yaw, k = 1, lean = 0) {
    const { g } = this, y = this.foot(x, z, k) - 0.25 * k, c = Math.cos(yaw), s = Math.sin(yaw), tint = this.shade(), P = (u, v, w) => { const W = w + lean * v; return [x + (u * c + W * s) * k, y + v * k, z + (-u * s + W * c) * k]; };
    // height, half width, how far the face and the back of the head reach
    const R = [[0, 1.05, 0.85, 0.95], [0.7, 0.95, 0.75, 0.85], [1.0, 0.98, 1.12, 0.85], [1.45, 1.06, 1.16, 0.9], [2.1, 1.12, 1.02, 0.95], [2.75, 1.08, 0.86, 1.0], [2.9, 1.14, 1.12, 1.0], [3.3, 1.12, 1.1, 1.0], [4.1, 1.0, 0.92, 0.9], [4.45, 0.78, 0.62, 0.66]], N = 20;
    const at = (i, j) => { const [v, w, f, b] = R[i], a = j / N * 6.28318, S = Math.sin(a), C = Math.cos(a), e = (q) => Math.sign(q) * Math.abs(q) ** 0.62; return P(e(S) * w, v, C > 0 ? e(C) * f : e(C) * b); };
    for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < N; j++) g.q(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), WORN, tint, i ? 1 : 0.6);
    for (let j = 0; j < N; j += 2) g.q(P(0, 4.5, 0), at(R.length - 1, j), at(R.length - 1, j + 1), at(R.length - 1, (j + 2) % N), WORN, tint, 1);
    const B = (u, v, w, a, b, d, e, L = WORN, t = tint) => g.slab(P(u, v, w), [a * k, b * k, d * k], [e, yaw, 0], L, t); const D = tint.map((q) => q * 0.42);
    B(0, 2.98, 1.06, 1.08, 0.17, 0.26, 0.12); B(0, 2.25, 1.12, 0.21, 0.72, 0.24, -0.16); B(0, 1.72, 1.28, 0.34, 0.16, 0.22, 0); B(0, 1.34, 1.14, 0.5, 0.075, 0.14, 0); B(0, 1.12, 1.14, 0.44, 0.075, 0.12, 0); B(0, 1.235, 1.1, 0.46, 0.035, 0.12, 0, WORN, D); for (const m of [-1, 1]) { B(m * 0.55, 2.62, 0.9, 0.28, 0.12, 0.08, 0, WORN, D); B(m * 1.12, 2.2, -0.05, 0.12, 0.72, 0.24, 0); }
    this.post(x, z, 1.0 * k, y - 1, y + 4.4 * k);
  }

  // a hooded guardian leaning on a sword
  guard(x, z, yaw, { k = 1, y = this.foot(x, z, 1.2), base = 1.4 } = {}) {
    const { g } = this, c = Math.cos(yaw), s = Math.sin(yaw), tint = this.shade(), Y = y + base, P = (u, v, w) => [x + (u * c + w * s) * k, Y + v * k, z + (-u * s + w * c) * k], B = (u, v, w, a, b, d, e = [0, 0], L = WORN, t = tint) => g.slab(P(u, v, w), [a * k, b * k, d * k], [e[0], yaw, e[1]], L, t);
    g.slab([x, y + base / 2 - 0.2, z], [1.35 * k, base / 2 + 0.1, 1.35 * k], [0, yaw, 0], BLOCK, this.shade(), 0.5); g.slab([x, Y - 0.12, z], [1.5 * k, 0.14, 1.5 * k], [0, yaw, 0], WORN, WARM);
    g.drum(P(0, 0, 0), [[0, 1.15], [0.25, 1.08], [1.4, 0.84], [2.7, 0.74], [3.5, 0.9], [4.0, 0.98], [4.35, 0.66], [4.5, 0.3]].map(([a, b]) => [a * k, b * k]), 28, WORN, tint, { flute: 0.12, foot: 0.7 });
    for (const m of [-1, 1]) { g.drum(P(m * 0.80, 3.22, 0), [[0, 0.40], [0.3, 0.47], [0.62, 0.42], [0.82, 0.22]].map(([a, b]) => [a * k, b * k]), 14, WORN, tint); g.drum(P(m * 0.92, 3.6, 0.02), [[0, 0.33], [1.05, 0.30]].map(([a, b]) => [a * k, b * k]), 12, WORN, tint, { e: [PI - 0.42, yaw, 0] }); g.drum(P(m * 0.92, 2.72, 0.36), [[0, 0.33], [0.85, 0.24], [1.02, 0.2]].map(([a, b]) => [a * k, b * k]), 12, WORN, tint, { flute: 0.08, e: [PI / 2, yaw - m * 0.92, 0] }); }
    g.drum(P(0, 0, 0), [[4.25, 0.5], [4.6, 0.56], [5.0, 0.54], [5.35, 0.36], [5.6, 0.1]].map(([a, b]) => [a * k, b * k]), 16, WORN, tint); B(0, 4.72, 0.42, 0.3, 0.34, 0.14, [0.1, 0], WORN, tint.map((q) => q * 0.3));
    const M = [0.62, 0.74, 0.98]; B(0, 1.25, 1.12, 0.17, 1.25, 0.05, [0, 0], 9, M); B(0, 2.5, 1.12, 0.62, 0.09, 0.11, [0, 0], BLOCK, WARM); B(0, 2.85, 1.12, 0.075, 0.34, 0.075, [0, 0], WORN, DARK); g.drum(P(0, 3.12, 1.12), [[0, 0.06 * k], [0.08 * k, 0.15 * k], [0.24 * k, 0.15 * k], [0.32 * k, 0.05 * k]], 10, WORN, WARM);
    this.post(x, z, 1.35 * k, y - 1, Y); this.post(x, z, 0.85 * k, Y, Y + 5.4 * k);
  }

  // a needle of stone with a bright tip
  obelisk(x, z, H = 9, k = 1) { const { g } = this, y = this.foot(x, z, 1.3 * k), R = 1.41421 * k, e = [0, PI / 4, 0]; g.slab([x, y + 0.2, z], [1.35 * k, 0.5, 1.35 * k], [0, 0, 0], BLOCK, this.shade(), 0.5); g.slab([x, y + 0.85, z], [1.05 * k, 0.2, 1.05 * k], [0, 0, 0], WORN, WARM); g.drum([x, y, z], [[1.0, 0.78 * R], [H * 0.55, 0.64 * R], [H, 0.5 * R]], 4, BLOCK, this.shade(), { e }); g.drum([x, y, z], [[H, 0.5 * R], [H + 0.9 * k, 0.02]], 4, 9, [1.5, 1.12, 0.42], { e }); for (let i = 0; i < 5; i++) for (const m of [-1, 1]) g.slab([x, y + 2 + i * (H - 3) / 5, z + m * (0.79 - (2 + i * (H - 3) / 5) / H * 0.28) * k], [0.22 * k, 0.16, 0.04], [0, 0, i % 2 ? 0.78 : 0], WORN, DARK); this.post(x, z, 1.3 * k, y - 1, y + 0.7); this.post(x, z, 0.75 * k, y, y + H); }

  // a round pavilion: columns, a ring of beams and a dome
  pavilion(x, z, { r = 3.2, h = 4.6, n = 6, dome = [0.62, 0.86, 0.84] } = {}) {
    const { g } = this, y = this.foot(x, z, r) + 0.34; g.drum([x, y, z], [[-1.4, r + 1.1], [-0.05, r + 1.1], [0, r + 1.04]], 32, BLOCK, this.tone, { foot: 0.55 }); for (let i = 0; i < 5; i++) { const u = ((i + 0.5) / 5 * 2 - 1) * (r + 1), w = Math.sqrt((r + 1) ** 2 - u * u); this.solid(x - w, y - 1.5, z + u - (r + 1) / 5, x + w, y, z + u + (r + 1) / 5); }
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.28318; this.column(x + Math.cos(a) * r, z + Math.sin(a) * r, h, { yaw: -a, k: 0.62, y }); }
    g.drum([x, y, z], [[h, r - 0.45], [h, r + 0.5], [h + 0.42, r + 0.5], [h + 0.42, r + 0.72], [h + 0.62, r + 0.72]], 32, WORN, this.tone); const D = [[h + 0.6, r + 0.4]]; for (let i = 1; i <= 7; i++) { const a = i / 7 * PI / 2; D.push([h + 0.6 + Math.sin(a) * r * 0.8, Math.max(0.12, Math.cos(a) * (r + 0.3))]); } g.drum([x, y, z], D, 32, 5, dome); g.drum([x, y, z], [[h + 0.5 + r * 0.8, 0.3], [h + 0.9 + r * 0.8, 0.22], [h + 1.6 + r * 0.8, 0.03]], 10, 9, [1.5, 1.12, 0.42]);
    this.solid(x - r * 0.8, y + h, z - r * 0.8, x + r * 0.8, y + h + 0.9 + r * 0.3, z + r * 0.8); return y;
  }

  done() { return { geo: this.g.build(), fires: this.fires, chests: this.chests, loot: this.loot }; }
}
