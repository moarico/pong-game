// The centrepiece of each named place: clock tower and gardens, sea fort, stone circle, chapel, step pyramid, city gate.
import { BLOCK, RUBBLE, WORN, PALE, WARM, DARK } from '../mason.js';

const PI = Math.PI, SAND = [1.22, 0.98, 0.70], GREY = [0.86, 0.88, 0.90];

// where they stand: r is kept clear of street things, trees and grass (bare: how much of it has no grass)
export const SITES = [
  { id: 'clock', x: 116, z: -117, r: 9, bare: 7 }, { id: 'fort', x: 236, z: 116, r: 14.5, bare: 11 }, { id: 'henge', x: -160, z: -187, r: 12, bare: 4 },
  { id: 'chapel', x: 88, z: 207, r: 10.5, bare: 6 }, { id: 'pyramid', x: -149, z: 1, r: 15, bare: 13 }, { id: 'heads', x: -106, z: -190, r: 11, bare: 0 },
];

const MAKE = {
  // Maple Grove: a clock tower on open arches in a paved ring
  clock(w) {
    const { g, x, z, y } = w; w.round(x, z, 7.6); const s = 1.9, H = 5.2;
    for (const a of [0, PI / 2]) for (const m of [-1, 1]) w.arch(x + (a ? m * s : 0), z + (a ? 0 : m * s), a, { w: 1.35, h: 2.7, p: 0.55, d: 0.55, y, n: 9 });
    g.slab([x, y + H, z], [2.75, 0.45, 2.75], [0, 0, 0], BLOCK, PALE); g.slab([x, y + H + 0.55, z], [3.0, 0.14, 3.0], [0, 0, 0], WORN, WARM); w.solid(x - 2.9, y + H - 0.45, z - 2.9, x + 2.9, y + H + 0.7, z + 2.9);
    for (let i = 0; i < 7; i++) g.slab([x, y + H + 1.15 + i * 0.9, z], [1.95 - (i % 2) * 0.05, 0.46, 1.95 - (i % 2) * 0.05], [0, 0, 0], i === 3 ? WORN : BLOCK, w.shade(i === 3 ? WARM : PALE)); const T = y + H + 7.0; w.solid(x - 1.95, y + H, z - 1.95, x + 1.95, T, z + 1.95);
    g.slab([x, T + 0.1, z], [2.35, 0.2, 2.35], [0, 0, 0], WORN, WARM); g.drum([x, T + 0.3, z], [[0, 3.2], [0.9, 2.3], [3.6, 0.14]], 4, 5, [0.62, 0.78, 0.98], { e: [0, PI / 4, 0] }); g.drum([x, T + 3.6, z], [[0, 0.16], [0.4, 0.3], [0.7, 0.16], [1.7, 0.03]], 10, 9, [1.5, 1.12, 0.42]); w.solid(x - 1.6, T, z - 1.6, x + 1.6, T + 2, z + 1.6);
    for (let k = 0; k < 4; k++) { const a = k * PI / 2, C = Math.sin(a), N = Math.cos(a), P = (o, u, d) => [x + C * d + N * o, y + H + 4.9 + u, z + N * d - C * o], e = (d) => [PI / 2, a, d]; g.drum(P(0, 0, 1.9), [[0, 1.42], [0.14, 1.42], [0.2, 1.3]], 32, 9, [1.4, 1.05, 0.4], { e: e(0) }); g.drum(P(0, 0, 2.0), [[0, 1.24], [0.13, 1.24]], 32, 9, [1.5, 1.46, 1.34], { e: e(0) }); for (let i = 0; i < 12; i++) { const b = i * PI / 6; g.slab(P(Math.sin(b) * 1.04, Math.cos(b) * 1.04, 2.15), [0.045, i % 3 ? 0.08 : 0.15, 0.02], [0, a, -b], 9, [0.1, 0.1, 0.12]); } g.slab(P(0.26, 0.17, 2.17), [0.065, 0.36, 0.02], [0, a, -1.0], 9, [0.1, 0.1, 0.12]); g.slab(P(-0.22, 0.42, 2.19), [0.045, 0.5, 0.02], [0, a, 0.48], 9, [0.1, 0.1, 0.12]); }
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; w.fire(x + Math.cos(a) * 6.4, z + Math.sin(a) * 6.4); for (const o of [-0.36, 0.36]) { const b = a + o; g.slab([x + Math.cos(b) * 6.9, y + 0.3, z + Math.sin(b) * 6.9], [0.36, 0.34, 1.1], [0, -b, 0], RUBBLE, w.shade(WARM), 0.5); g.slab([x + Math.cos(b) * 6.9, y + 0.68, z + Math.sin(b) * 6.9], [0.44, 0.07, 1.2], [0, -b, 0], WORN, PALE); w.post(x + Math.cos(b) * 6.9, z + Math.sin(b) * 6.9, 0.7, y - 0.5, y + 0.74); } }
    w.chest(x, z, 0, y + 0.08); w.drop(x + 4, z, 1.5);
  },

  // Harbor Point: a round sea fort with guns on the walls and a tower to climb
  fort(w) {
    const { g, x, z, y, rng } = w, R = 12.5, N = 44; w.tone = [1.04, 1.0, 0.93]; w.round(x, z, 9.4);
    for (let i = 0; i < N; i++) { const a = i / N * 6.28318, d = Math.abs(Math.atan2(Math.sin(a - PI), Math.cos(a - PI))); if (d < 0.26) continue; const b = Math.abs(Math.atan2(Math.sin(a - 0.9), Math.cos(a - 0.9))), H = b < 0.5 ? 1.0 + b * 4 + rng() * 0.6 : 3.4, X = x + Math.cos(a) * R, Z = z + Math.sin(a) * R, f = w.foot(X, Z, 1); for (let j = 0, u = f - 0.6; u < y + H - 0.1; j++) { const t = Math.min(1.0, y + H - u); g.slab([X, u + t / 2, Z], [0.9 - (j % 2) * 0.06 + (j < 2 ? 0.16 : 0), t / 2, PI * R / N + 0.03], [0, -a, 0], j % 3 === 2 ? WORN : BLOCK, w.shade(j % 3 === 2 ? WARM : undefined), j ? 1 : 0.6); u += t; } w.post(X, Z, 0.95, f - 1, y + H);
      if (H > 3 && i % 2) { g.slab([X + Math.cos(a) * 0.55, y + H + 0.45, Z + Math.sin(a) * 0.55], [0.34, 0.5, 0.62], [0, -a, 0], BLOCK, w.shade()); w.post(X + Math.cos(a) * 0.55, Z + Math.sin(a) * 0.55, 0.45, y + H, y + H + 0.95); } }
    w.rubble(x + Math.cos(0.9) * 13, z + Math.sin(0.9) * 13, 3.6, 12, 0.6); w.arch(x - R, z, PI / 2, { w: 2.1, h: 3.0, p: 0.95, d: 1.05, y });
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const a = PI + s * (0.42 + i * 0.075), k = (i + 1) * 0.34, X = x + Math.cos(a) * (R - 1.7), Z = z + Math.sin(a) * (R - 1.7); g.slab([X, y + k / 2 - 0.1, Z], [0.9, k / 2 + 0.1, 0.42], [0, -a, 0], BLOCK, w.shade(), 0.6); w.post(X, Z, 0.62, y - 0.5, y + k); } // steps up to the wall
    const top = w.tower(x + 2, z - 1, { r: 3.3, h: 8.6, from: 2.6, y }); w.chest(x + 2, z - 1, 0, top); w.fire(x + 3.8, z - 2.4, top);
    for (const a of [-0.9, -0.3, 0.2, 1.7, 2.3]) { const X = x + Math.cos(a) * (R - 0.1), Z = z + Math.sin(a) * (R - 0.1), Y = y + 3.42, I = [0.13, 0.14, 0.17]; g.drum([X - Math.cos(a) * 0.9, Y + 0.62, Z - Math.sin(a) * 0.9], [[0, 0.1], [0.05, 0.24], [0.2, 0.32], [0.9, 0.28], [2.3, 0.19], [2.35, 0.26], [2.55, 0.26], [2.56, 0.13]], 16, 9, I, { e: [PI / 2 - 0.05, PI / 2 - a, 0] }); for (const m of [-1, 1]) { g.slab([X - Math.sin(a) * m * 0.36, Y + 0.34, Z + Math.cos(a) * m * 0.36], [0.62, 0.3, 0.08], [0, -a, 0.12], 3, [0.8, 0.6, 0.42]); for (const o of [-0.4, 0.4]) g.drum([X + Math.cos(a) * o - Math.sin(a) * m * 0.44, Y + 0.2, Z + Math.sin(a) * o + Math.cos(a) * m * 0.44], [[-0.05, 0.02], [-0.05, 0.2], [0.05, 0.2]], 12, 3, [0.6, 0.44, 0.3], { e: [PI / 2, -a, 0] }); } w.post(X, Z, 0.5, Y, Y + 0.8); for (let i = 0; i < 4; i++) g.drum([X - Math.sin(a) * (1.0 + (i % 2) * 0.24), Y + (i > 1 ? 0.3 : 0.1), Z + Math.cos(a) * (1.0 + (i % 2) * 0.24)], [[-0.11, 0.02], [-0.06, 0.1], [0, 0.12], [0.06, 0.1], [0.11, 0.02]], 10, 9, I); }
    w.fire(x - 7.5, z - 3.6); w.fire(x - 7.5, z + 3.6); w.chest(x + 4, z + 6.5, 0.6); w.drop(x - 3, z + 6, 2); w.drop(x - 4, z - 6.5);
    w.path(x - 13.6, z, x - 24, z, 3, 0.12);
  },

  // Timberline Camp: standing stones with an altar fire in the middle
  henge(w) {
    const { g, x, z, y, rng } = w, N = 14, R = 9.4; w.tone = GREY; w.round(x, z, 4.4); const at = (a, r) => [x + Math.cos(a) * r, z + Math.sin(a) * r], gone = [3, 8], low = [6, 11];
    const stone = (X, Z, a, H, k = 1) => { const f = w.foot(X, Z, 1), t = w.shade(); g.slab([X, f + H * 0.25 - 0.3, Z], [0.5 * k, H * 0.25 + 0.3, 0.98 * k], [0, -a, 0], 19, t, 0.5); g.slab([X, f + H * 0.75, Z], [0.46 * k, H * 0.25, 0.9 * k], [0, -a + 0.03, 0], 19, t); w.post(X, Z, 0.8 * k, f - 1, f + H); };
    for (let i = 0; i < N; i++) { const a = i / N * 6.28318; if (gone.includes(i)) { const [X, Z] = at(a, R + 0.8); g.slab([X, w.foot(X, Z) + 0.35, Z], [2.0, 0.42, 0.9], [0.1, -a + 0.4, 0.06], 19, w.shade(), 0.6); w.bar(X - 1, Z, X + 1, Z, 0.8, y - 1, y + 0.75); continue; } stone(...at(a, R), a, low.includes(i) ? 2.2 + rng() : 4.2); }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; if ([...gone, ...low].some((q) => q === i || q === j)) continue; const a = (i + 0.5) / N * 6.28318, [X, Z] = at(a, R * Math.cos(PI / N)); g.slab([X, y + 4.55, Z], [0.56, 0.36, R * Math.sin(PI / N) + 0.02], [0, -a, (rng() - 0.5) * 0.02], 19, w.shade()); const p = at(i / N * 6.28318, R), q = at((i + 1) / N * 6.28318, R); w.bar(...p, ...q, 0.6, y + 4.2, y + 4.9); }
    for (const a of [0.8, 2.36, 3.93, 5.5]) { const t = [-Math.sin(a), Math.cos(a)], [X, Z] = at(a, 6.1); for (const m of [-1, 1]) stone(X + t[0] * m * 1.35, Z + t[1] * m * 1.35, a, 5.7, 0.92); g.slab([X, y + 6.1, Z], [0.62, 0.42, 2.35], [0, -a, 0], 19, w.shade()); w.bar(X - t[0] * 1.6, Z - t[1] * 1.6, X + t[0] * 1.6, Z + t[1] * 1.6, 0.6, y + 5.7, y + 6.5); }
    g.slab([x, y + 0.45, z], [1.5, 0.35, 0.8], [0, 0.4, 0], 19, w.shade(), 0.5); g.slab([x, y + 0.88, z], [1.8, 0.13, 1.0], [0, 0.4, 0], WORN, GREY); w.post(x, z, 1.2, y - 1, y + 1); w.fire(x + 0.9, z - 0.4, y + 1); w.fire(x - 0.9, z + 0.4, y + 1); w.chest(x, z + 2.6); w.drop(x, z - 3, 2);
    w.path(x + 10, z + 1, x + 21, z + 3, 2, 0.15);
  },

  // Pit Stop: what is left of a chapel, its gable still up
  chapel(w) {
    const { g, x, z, y, rng } = w, W = 5.2, L = 8; w.round(x, z - 5.6, 1.9); for (let i = -4; i <= 4; i++) for (let k = -6; k <= 6; k++) { if (rng() < 0.1) continue; g.slab([x + i * 1.12, y - 0.01 + rng() * 0.04, z + k * 1.14], [0.54, 0.08, 0.55], [(rng() - 0.5) * 0.03, (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.03], (i + k) % 2 ? WORN : BLOCK, w.shade((i + k) % 2 ? PALE : DARK), 0.7); }
    const win = (n, lo, hi) => (q) => { const f = (q * n) % 1, d = Math.abs(f - 0.5); return d < 0.21 ? [lo, hi - d * d * 18] : null; };
    w.wall(x - W, z - L, x - W, z + L, (q) => 5.4 - q * 1.6 - (q > 0.55 && q < 0.75 ? 2.2 : 0), { t: 0.5, hole: win(4, 1.3, 4.4), step: 0.62 }); w.wall(x + W, z - L, x + W, z + L, (q) => (q < 0.45 ? 5.2 - q * 2 : 2.4 - q * 1.2), { t: 0.5, hole: win(4, 1.3, 4.2), step: 0.62 });
    w.wall(x - W, z - L, x + W, z - L, (q) => 5.4 + (0.5 - Math.abs(q - 0.5)) * 9.6, { t: 0.55, step: 0.52, hole: (q) => { const d = Math.abs(q - 0.5) * W * 2; return d < 1.9 ? [2.2, 5.6 + Math.sqrt(3.7 - d * d)] : null; } });
    for (const m of [-0.62, 0.62]) g.slab([x + m, y + 4.4, z - L], [0.1, 2.2, 0.14], [0, 0, 0], WORN, PALE); g.slab([x, y + 5.0, z - L], [1.9, 0.1, 0.14], [0, 0, 0], WORN, PALE); g.slab([x, y + 6.4, z - L], [1.7, 0.1, 0.14], [0, 0, 0], WORN, PALE);
    w.wall(x - W, z + L, x + W, z + L, (q) => 4.6 - Math.abs(q - 0.4) * 5, { t: 0.55, step: 0.52, hole: (q) => { const d = Math.abs(q - 0.5) * W * 2; return d < 2.6 ? [-1, 9] : null; } }); w.arch(x, z + L, 0, { w: 1.6, h: 2.8, p: 0.7, d: 0.7, y, miss: [7] });
    for (const m of [-1, 1]) for (const [k, h] of [[-5, 5.4], [-1.2, m > 0 ? 2.1 : 5.4], [2.6, m > 0 ? 3.1 : 1.6], [6, m < 0 ? 5.4 : 2.4]]) w.column(x + m * 3.1, z + k, h, { k: 0.6 });
    for (const m of [-1, 1]) for (const k of [-6, 0, 6]) { const X = x + m * (W + 0.8), H = k > 3 && m > 0 ? 1.4 : 3.2; g.slab([X, y + H / 2 - 0.2, z + k], [0.5, H / 2 + 0.2, 0.55], [0, 0, 0], BLOCK, w.shade(), 0.5); g.slab([X, y + H + 0.1, z + k], [0.6, 0.12, 0.65], [0, 0, m * -0.35], WORN, WARM); w.post(X, z + k, 0.55, y - 1, y + H); }
    for (const [o, k, h] of [[0, 1.4, 0.2], [0.35, 1.05, 0.4]]) { g.slab([x, y + h - 0.1, z - 6.2 - o * 0.5], [2.4 - o, 0.12, k], [0, 0, 0], BLOCK, PALE, 0.7); w.solid(x - 2.4 + o, y - 0.5, z - 6.2 - o * 0.5 - k, x + 2.4 - o, y + h, z - 6.2 - o * 0.5 + k); } w.chest(x, z - 6.3, 0, y + 0.42); w.fire(x - 1.7, z - 6.4, y + 0.4); w.fire(x + 1.7, z - 6.4, y + 0.4); w.fire(x - 2.6, z + 9.6); w.fire(x + 2.6, z + 9.6);
    w.rubble(x + 3.4, z + 3, 2.4, 9); w.rubble(x - 6.8, z + 3, 1.8, 6); w.drop(x, z + 1, 2); w.path(x, z + 8.8, x, z + 12.5, 3);
  },

  // Rusty Yard: a stepped pyramid with a shrine on top, giant heads at the foot of the stair
  pyramid(w) {
    const { g, x, z, y } = w, n = 6, S = 12, D = 1.62, I = 1.62; w.tone = SAND;
    for (let i = 0; i < n; i++) { const s = S - i * I, Y = y + i * D; for (let j = 0; j < 2; j++) g.slab([x, Y + (j + 0.5) * 0.66 - (i ? 0 : 0.1), z], [s - j * 0.05, 0.36, s - j * 0.05], [0, 0, 0], BLOCK, w.shade(), i ? 0.85 : 0.5); g.slab([x, Y + D - 0.15, z], [s + 0.12, 0.17, s + 0.12], [0, 0, 0], WORN, w.shade([1.3, 1.08, 0.80])); w.solid(x - s - 0.1, y - 1, z - s - 0.1, x + s + 0.1, Y + D, z + s + 0.1); for (let k = -3; k <= 3; k++) for (const [a, b, e] of [[k, s, 0], [k, -s, 0], [s, k, 1], [-s, k, 1]]) { const u = k * s / 3.6; if (!e && b > 0 && Math.abs(u) < 2.6) continue; g.slab([x + (e ? a : u), Y + 0.78, z + (e ? u : b)], [e ? 0.08 : s / 11, 0.36, e ? s / 11 : 0.08], [0, 0, 0], WORN, w.shade([0.94, 0.62, 0.40])); } }
    const T = y + n * D, m = 30, run = 12.2 / m, z1 = z + S - (n - 1) * I; for (let i = 0; i < m; i++) { const h = (m - i) * (n * D) / m, Z = z1 + (i + 0.5) * run; g.slab([x, y + h - 0.3, Z], [1.75, 0.31, run / 2 + 0.01], [0, 0, 0], WORN, w.shade([1.25, 1.03, 0.76])); w.solid(x - 1.75, y - 1, Z - run / 2, x + 1.75, y + h, Z + run / 2); for (const s of [-1, 1]) { g.slab([x + s * 2.1, y + h / 2 + 0.1, Z], [0.36, h / 2 + 0.2, run / 2 + 0.01], [0, 0, 0], BLOCK, SAND, 0.8); w.solid(x + s * 2.1 - 0.36, y - 1, Z - run / 2, x + s * 2.1 + 0.36, y + h + 0.3, Z + run / 2); } }
    for (const s of [-1, 1]) { w.head(x + s * 4.4, z + 14.6, 0, 1.0); w.fire(x + s * 2.6, z1 + 12.9); w.obelisk(x + s * 11.4, z + 14.6, 8.5); }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { w.column(x + a * 2.5, z + b * 2.4 - 0.2, 4.2, { k: 0.62, y: T }); w.fire(x + a * 9.6, z + b * 9.6, y + 2 * D); } g.slab([x, T + 4.5, z - 0.2], [3.3, 0.34, 3.2], [0, 0, 0], BLOCK, SAND); g.slab([x, T + 4.95, z - 0.2], [3.55, 0.13, 3.45], [0, 0, 0], WORN, [1.3, 1.08, 0.8]); g.slab([x, T + 5.4, z - 0.2], [2.4, 0.36, 2.3], [0, 0, 0], BLOCK, SAND); g.drum([x, T + 5.7, z - 0.2], [[0, 0.5], [0.3, 0.8], [1.0, 1.0], [1.7, 0.8], [2.1, 0.1]], 20, 9, [1.6, 1.15, 0.38]); w.solid(x - 3.3, T + 4.15, z - 3.5, x + 3.3, T + 5.1, z + 3.1);
    w.chest(x, z - 1, 0, T); w.drop(x + 1.4, z + 0.6, 2.5, T); w.drop(x - 9, z + 13, 1.5); w.chest(x + 8, z + 13.6, 0);
  },

  // above Timberline Camp: a row of giant heads looking out to sea
  heads(w) { w.tone = GREY; [[-7, 1.5, 1.0, 0], [-2.4, 0.3, 1.25, 0.03], [2.8, 0.2, 1.05, -0.05], [7.2, 1.4, 1.3, 0]].forEach(([o, d, k, l]) => { w.g.slab([w.x + o, w.y + 0.02, w.z + d], [1.9 * k, 0.28, 1.7 * k], [0, 0, 0], RUBBLE, w.shade(DARK), 0.6); w.head(w.x + o, w.z + d, PI + o * 0.03, k, l); }); w.fire(w.x, w.z - 4.2); w.chest(w.x + 1.8, w.z + 3.4, PI); w.rubble(w.x - 5, w.z - 3, 3, 7); w.drop(w.x - 4, w.z - 4, 1.5); },
};

export function makePlaces(put) { for (const s of SITES) put(MAKE[s.id], s.x, s.z, 500 + s.x, s.id); }

// a triumphal arch over the avenue into the city
export function cityGate(w, half = 5.4) {
  const { g, x, z, y } = w, P = 1.35, H = 7.2, D = 1.9; w.tone = [1.08, 1.05, 0.99]; w.arch(x, z, 0, { w: half, h: H, p: P, d: D, y, n: 17 }); const T = y + H + half + 2.6;
  for (const m of [-1, 1]) { const X = x + m * (half + P); g.slab([X + m * 0.0, y + H + 3.9, z], [P, 3.6, D - 0.1], [0, 0, 0], BLOCK, w.shade()); w.solid(X - P, y + H, z - D, X + P, T, z + D); for (const s of [-1, 1]) { w.g.column(X, y, z + s * (D + 0.72), H + 0.6, 0, true, w.shade(), 0.62); w.post(X, z + s * (D + 0.72), 0.55, y - 1, y + H + 0.6); g.slab([X, y + H + 0.95, z + s * (D + 0.4)], [0.95, 0.34, 0.95], [0, 0, 0], BLOCK, WARM); w.guard(X, z + s * (D + 0.5), s > 0 ? 0 : PI, { k: 0.72, y: y + H + 1.2, base: 0.35 }); } }
  for (let i = 0; i < 22; i++) { const u = -half + (i + 0.5) * half / 11, lo = H + 0.2 + Math.sqrt(Math.max(0, (half + 1.8) ** 2 - u * u)); if (y + lo < T) g.slab([x + u, (y + lo + T) / 2, z], [half / 22 + 0.01, (T - y - lo) / 2, D - 0.25], [0, 0, 0], BLOCK, w.tone); }
  w.solid(x - half, T - 0.9, z - D, x + half, T, z + D); g.slab([x, T + 0.15, z], [half + 2 * P + 0.3, 0.2, D + 0.35], [0, 0, 0], WORN, WARM); g.slab([x, T + 1.1, z], [half + 2 * P - 0.3, 0.8, D - 0.2], [0, 0, 0], BLOCK, w.shade()); g.slab([x, T + 2.05, z], [half + 2 * P + 0.1, 0.17, D + 0.15], [0, 0, 0], WORN, WARM); w.solid(x - half - 2 * P, T, z - D - 0.2, x + half + 2 * P, T + 2.2, z + D + 0.2);
  for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) g.slab([x + i * 1.35, T + 1.1, z + s * (D - 0.16)], [0.5, 0.52, 0.07], [0, 0, 0], WORN, w.shade(i % 2 ? WARM : PALE));
  g.drum([x, T + 2.2, z], [[0, 1.2], [0.4, 1.2], [0.5, 0.6], [0.9, 0.5], [1.4, 1.0], [2.2, 1.25], [3.0, 1.0], [3.4, 0.1]], 24, 9, [1.5, 1.12, 0.42]); w.chest(x + 3.4, z, 0, T + 2.22); w.fire(x - 5.8, z, T + 2.2); w.fire(x + 6.4, z, T + 2.2);
}

// front gardens in Maple Grove: low walls, a small arch and a stone path to every door
export function gardens(w, houses) {
  for (const { x0, x1, front, s, road } of houses) { const c = (x0 + x1) / 2, e = front + s * Math.min(7.5, Math.abs(road - front) - 3); w.path(c, front + s * 0.7, c, e + s * 1.4, 2, 0.06); w.arch(c, e, 0, { w: 1.25, h: 2.0, p: 0.42, d: 0.42, n: 9 }); for (const [a, b] of [[x0 - 1.5, c - 2.1], [c + 2.1, x1 + 1.5]]) w.wall(a, e, b, e, (q) => 1.05 + (Math.abs(q - 0.5) > 0.47 ? 0.45 : 0) + 0.15, { t: 0.3, step: 0.8 }); for (const X of [x0 - 1.5, x1 + 1.5]) w.wall(X, e, X, front + s * 1.5, () => 1.1, { t: 0.3, step: 0.8 }); }
}
