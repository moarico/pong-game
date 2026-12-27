// The Iron King's arena in the courtyard of Frostcrown Keep: a march of pillars from the gate, a paved ring
// under a broken colonnade, low walls to hide behind, and a throne between two stone swords.
import { Mason, BLOCK, RUBBLE, WORN, PALE, WARM, DARK } from './mason.js';

const BLUE = [0.62, 0.74, 0.98], COLD = [1.0, 1.02, 1.06], STEEL = [0.72, 0.78, 0.88], NIGHT = [0.50, 0.52, 0.60];

// x, z: middle of the ring; y: the ground
export function arena(x, y, z, block, rng) {
  const g = new Mason(x, y, z), fires = [], chests = [], loot = [], shade = (c) => { const k = 0.84 + rng() * 0.28; return c.map((q) => q * k); };
  const at = (a, d) => [x + Math.cos(a) * d, z + Math.sin(a) * d], post = (X, Z, w, y0, y1) => block(X - w, y0, Z - w, X + w, y1, Z + w), fire = (X, Z, Y = y) => { g.bowl(X, Y, Z); post(X, Z, 0.4, Y - 0.5, Y + 1.15); fires.push({ x: X, y: Y + 1.36, z: Z, w: 0.36, h: 1.0, p: {} }); };

  // the ring: wedges of paving in circles, dark bands between them
  g.drum([x, y, z], [[-0.2, 1.7], [0.10, 1.65]], 24, WORN, WARM);
  [[1.75, 3.6, 12, PALE], [3.68, 4.2, 26, NIGHT], [4.28, 6.4, 20, COLD], [6.48, 8.7, 26, PALE], [8.78, 9.5, 44, NIGHT]].forEach(([r0, r1, n, c], b) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.28318 + b * 0.13, m = (r0 + r1) / 2, [X, Z] = at(a, m); if (b === 3 && rng() < 0.05) continue; g.slab([X, y + 0.0 + rng() * 0.035, Z], [(r1 - r0) / 2, 0.08, Math.PI * m / n - 0.035], [(rng() - 0.5) * 0.02, -a, (rng() - 0.5) * 0.02], b % 2 ? BLOCK : WORN, shade(c), 0.7); } });

  // columns around it, open towards the gate and the throne
  const A = [0.42, 1.08, 2.06, 2.72, 3.56, 4.22, 5.20, 5.86], H = [6.6, 6.6, 6.6, 2.4, 6.6, 6.6, 3.9, 6.6], R = 12.4;
  A.forEach((a, k) => { const [X, Z] = at(a, R); g.column(X, y, Z, H[k], -a, H[k] > 6, shade(COLD)); post(X, Z, 0.75, y - 1, y + H[k]); });
  for (const [i, j] of [[0, 1], [4, 5], [7, 0]]) { const a = at(A[i], R), b = at(A[j], R), w = Math.hypot(b[0] - a[0], b[1] - a[1]), e = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), X = (a[0] + b[0]) / 2, Z = (a[1] + b[1]) / 2; for (const [h, t, d, l] of [[6.93, 0.38, 0.66, BLOCK], [7.5, 0.2, 0.56, WORN], [7.84, 0.16, 0.92, BLOCK]]) g.slab([X, y + h, Z], [w / 2 + 0.5, t, d], [0, e, 0], l, l === WORN ? WARM : COLD); for (let q = 0; q <= 8; q++) post(a[0] + (b[0] - a[0]) * q / 8, a[1] + (b[1] - a[1]) * q / 8, 0.65, y + 6.55, y + 8); }
  for (const a of [0.75, 2.39, 3.89, 5.53]) fire(...at(a, 10.6));

  // the march from the gate: flagstones and two rows of pillars, tied together in pairs
  for (let d = 10.4; d < 30; d += 1.25) for (let s = -2; s <= 2; s++) { if (rng() < 0.05 || Math.abs(s) === 2 && rng() < 0.2) continue; g.slab([x + s * 1.24 + (rng() - 0.5) * 0.06, y + rng() * 0.04, z + d], [0.59, 0.08, 0.59], [(rng() - 0.5) * 0.03, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.03], rng() < 0.5 ? WORN : BLOCK, shade(s ? PALE : WARM), 0.7); }
  for (const m of [-1, 1]) for (let k = 0; k < 3; k++) { const X = x + m * 5.2, Z = z + 15.2 + k * 5.2, full = !(m < 0 && k === 2); g.column(X, y, Z, full ? 5.6 : 2.2, 0, full, shade(COLD), 0.85); post(X, Z, 0.65, y - 1, y + (full ? 5.6 : 2.2)); if (k < 2 && !(m < 0 && k === 1)) { g.slab([X, y + 5.92, Z + 2.6], [0.52, 0.34, 3.1], [0, 0, 0], BLOCK, COLD); g.slab([X, y + 6.36, Z + 2.6], [0.72, 0.12, 3.3], [0, 0, 0], WORN, WARM); for (let q = 0; q < 5; q++) post(X, Z + q * 1.3, 0.6, y + 5.55, y + 6.5); } if (k === 0) fire(x + m * 3.9, Z); }

  // low walls to fight behind
  for (const [X, Z, l, yaw, h] of [[-17.5, 4, 4, 0.5, 1.5], [17.5, -3, 4.5, -0.4, 1.7], [-15, -10, 3, -0.8, 1.2], [15.5, 11, 3.4, 0.7, 1.3], [-12, 17, 3, 0.1, 1.6], [22, 21, 3, -0.2, 1.4]]) {
    const n = Math.round(l / 0.92); for (let i = 0; i < n; i++) { const o = (i + 0.5 - n / 2) * 0.92, hh = Math.max(0.5, h - Math.abs(o / l) * 0.9 - rng() * 0.35), cx = x + X + Math.cos(yaw) * o, cz = z + Z - Math.sin(yaw) * o; g.slab([cx, y + hh / 2 - 0.15, cz], [0.47, hh / 2 + 0.15, 0.42], [0, yaw, 0], RUBBLE, shade(COLD), 0.5); g.slab([cx, y + hh + 0.06, cz], [0.5, 0.09, 0.52], [(rng() - 0.5) * 0.06, yaw, (rng() - 0.5) * 0.06], WORN, shade(PALE)); post(cx, cz, 0.5, y - 1, y + hh + 0.14); }
    for (let i = 0; i < 4; i++) { const k = 0.15 + rng() * 0.2; g.slab([x + X + (rng() - 0.5) * l * 1.3, y + k * 0.5, z + Z + 0.9 + rng() * 0.6], [k * 1.3, k, k], [rng() * 0.5, rng() * 6, rng() * 0.4], RUBBLE, shade(DARK), 0.6); }
    if (Math.abs(X) < 17) loot.push({ x: x + X, y: y + 0.1, z: z + Z - 1.3, rot: 0, w: 1.5 });
  }

  // the throne on its steps, looking down the march
  const Z = z - 17.5; for (let i = 0; i < 3; i++) { const w = 5 - i * 0.8, d = 3.2 - i * 0.7; g.slab([x, y + 0.3 * i + 0.05, Z - i * 0.25], [w, 0.25, d], [0, 0, 0], BLOCK, i % 2 ? WARM : PALE, 0.6); block(x - w, y - 1, Z - i * 0.25 - d, x + w, y + 0.3 * (i + 1), Z - i * 0.25 + d); }
  const T = y + 0.9; g.slab([x, T + 0.45, Z - 0.9], [1.15, 0.45, 0.85], [0, 0, 0], WORN, NIGHT, 0.6); for (const m of [-1, 1]) { g.slab([x + m * 1.2, T + 0.8, Z - 0.85], [0.24, 0.8, 0.95], [0, 0, 0], BLOCK, STEEL, 0.6); g.drum([x + m * 1.2, T + 1.6, Z + 0.0], [[0, 0.3], [0.2, 0.34], [0.42, 0.18]], 12, WORN, WARM); g.slab([x + m * 1.0, T + 3.5, Z - 1.6], [0.26, 0.9, 0.24], [0, 0, m * -0.3], BLOCK, STEEL); }
  g.slab([x, T + 1.7, Z - 1.7], [1.25, 1.7, 0.24], [-0.06, 0, 0], BLOCK, NIGHT); g.slab([x, T + 3.9, Z - 1.72], [0.42, 1.0, 0.2], [0, 0, 0], WORN, WARM); block(x - 1.4, T - 0.5, Z - 1.9, x + 1.4, T + 3.6, Z - 1.4); block(x - 1.4, T - 0.5, Z - 1.4, x + 1.4, T + 0.9, Z);
  for (const m of [-1, 1]) { // swords driven into the ground
    const X = x + m * 6.6; g.slab([X, y + 0.2, Z], [1.1, 0.4, 1.1], [0, 0.2 * m, 0], RUBBLE, COLD, 0.5); const P = (dx, h, dz) => [X + dx, y + h, Z + dz], w = 0.7, t = 0.14;
    for (const s of [-1, 1]) { const E = [P(-w, 5.6, 0), P(-w * 0.45, 0.4, 0), P(w * 0.45, 0.4, 0), P(w, 5.6, 0)], M0 = P(0, 0.4, s * t), M1 = P(0, 5.6, s * t); if (s > 0) { g.q(E[1], M0, M1, E[0], 9, BLUE); g.q(M0, E[2], E[3], M1, 9, BLUE); } else { g.q(M0, E[1], E[0], M1, 9, BLUE); g.q(E[2], M0, M1, E[3], 9, BLUE); } }
    g.slab([X, y + 5.8, Z], [1.7, 0.24, 0.3], [0, 0, 0], BLOCK, WARM); for (const s of [-1, 1]) g.slab([X + s * 1.7, y + 5.98, Z], [0.24, 0.36, 0.34], [0, 0, 0], WORN, WARM); g.drum([X, y + 6.0, Z], [[0, 0.2], [0.3, 0.24], [0.6, 0.19], [0.9, 0.24], [1.2, 0.19], [1.4, 0.2]], 10, WORN, DARK); g.drum([X, y + 7.4, Z], [[0, 0.2], [0.2, 0.42], [0.45, 0.42], [0.65, 0.2]], 12, WORN, WARM); block(X - 0.7, y - 1, Z - 0.4, X + 0.7, y + 7.6, Z + 0.4); fire(x + m * 3.9, Z + 2.2);
    chests.push({ x: X + m * 2, y, z: Z - 0.4, rot: 0 });
  }
  return { geo: g.build(), fires, chests, loot };
}
