// Ruins out in the country: two long aqueducts, and small sites that look for their own free ground between the towns.
import { BLOCK, WORN, WARM } from '../mason.js';

const PI = Math.PI;

// from a to b in n spans; gone: spans that have fallen
export const AQUEDUCTS = [
  { a: [-140, 126], b: [-44, 172], n: 10, gone: [6], rise: 7.5 },
  { a: [159.5, -68], b: [257.5, -68], n: 7, gone: [1, 5], rise: 8 },
];

export function aqueduct(w, q, clear) {
  const { g, rng } = w, [ax, az] = q.a, [bx, bz] = q.b, l = Math.hypot(bx - ax, bz - az), s = l / q.n, ux = (bx - ax) / l, uz = (bz - az) / l, yaw = Math.atan2(-uz, ux), P = 1.15, r = s / 2 - P, at = (d) => [ax + ux * d, az + uz * d];
  let top = -99; for (let d = 0; d <= l; d += 4) top = Math.max(top, w.h(...at(d))); const Y = top + q.rise; w.tone = [1.10, 1.02, 0.88];
  const stands = []; for (let i = 0; i <= q.n; i++) stands.push(clear(...at(i * s)));
  stands.forEach((ok, i) => { if (!ok) return; const [x, z] = at(i * s), f = w.foot(x, z, 1.6), up = Y - r - f, n = Math.max(3, Math.round(up / 0.95)); g.slab([x, f + 0.2, z], [P + 0.4, 0.7, 1.9], [0, yaw, 0], BLOCK, w.shade(), 0.5); for (let k = 0; k < n; k++) g.slab([x, f + (k + 0.5) * up / n, z], [P - (k % 2) * 0.05 + (n - k) * 0.012, up / n / 2, 1.42 - (k % 2) * 0.05 + (n - k) * 0.012], [0, yaw + (rng() - 0.5) * 0.02, 0], k % 5 === 4 ? WORN : BLOCK, w.shade(k % 5 === 4 ? WARM : undefined)); g.slab([x, Y - r + 0.05, z], [P + 0.22, 0.16, 1.62], [0, yaw, 0], WORN, WARM); w.bar(x - uz * 0.6, z + ux * 0.6, x + uz * 0.6, z - ux * 0.6, P, f - 1, Y - r + 0.2); const cut = (i === 0 || q.gone.includes(i - 1)) && (i === q.n || q.gone.includes(i)); if (!cut) { g.slab([x, Y - r / 2 + 0.5, z], [P, r / 2 + 0.5, 1.28], [0, yaw, 0], BLOCK, w.shade()); w.bar(x - uz * 0.3, z + ux * 0.3, x + uz * 0.3, z - ux * 0.3, 1.1, Y - r, Y + 1); } });
  for (let i = 0; i < q.n; i++) {
    const c = (i + 0.5) * s; if (q.gone.includes(i) || !stands[i] || !stands[i + 1]) { const [x, z] = at(c); if (clear(x, z)) w.rubble(x, z, 4, 9, 0.75); for (const m of [-1, 1]) if (stands[i + (m > 0)] ) for (let k = 0; k < 3; k++) { const a = (k + 0.5) / 13 * PI, [X, Z] = at(c + m * Math.cos(a) * (r + 0.5)); g.slab([X, Y - r + 0.2 + Math.sin(a) * (r + 0.5), Z], [0.5, PI * r / 26, 1.2], [0, yaw, m > 0 ? a : PI - a], WORN, w.shade()); } continue; }
    for (let k = 0; k < 13; k++) { const a = (k + 0.5) / 13 * PI, [X, Z] = at(c + Math.cos(a) * (r + 0.42)); g.slab([X, Y - r + 0.2 + Math.sin(a) * (r + 0.42), Z], [0.46, PI * (r + 0.42) / 26 + 0.01, 1.36], [0, yaw, a], WORN, w.shade()); }
    for (let k = 0; k < 12; k++) { const u = (k + 0.5) / 12 * 2 - 1, lo = Math.sqrt(1 - u * u) * r - r + 0.75, [X, Z] = at(c + u * r); g.slab([X, Y + (lo + 1) / 2, Z], [r / 12 + 0.01, (1 - lo) / 2, 1.24], [0, yaw, 0], BLOCK, w.shade()); }
    const a = at(i * s), b = at((i + 1) * s); w.bar(...a, ...b, 1.1, Y + 0.2, Y + 1); for (let k = 0; k < 8; k++) { const [X, Z] = at(i * s + (k + 0.5) * s / 8); g.slab([X, Y + 1.08, Z], [s / 16, 0.13, 1.62], [0, yaw, 0], WORN, w.shade(WARM)); for (const m of [-1, 1]) if (rng() > 0.16) { g.slab([X - uz * m * 1.35, Y + 1.5, Z + ux * m * 1.35], [s / 16 - 0.02, 0.34, 0.2], [0, yaw, 0], BLOCK, w.shade()); } }
  }
  const k = q.gone[0] > 3 ? 2.5 : 3.5, [cx, cz] = at(k * s); w.chest(cx, cz, yaw, Y + 1.2); const [dx, dz] = at((k + 1) * s); w.drop(dx, dz, 2, Y + 1.2);
}

// small sites; each one needs a circle this wide with nothing on it
export const KINDS = [
  ['tower', 6.5, (w, r) => { const { x, z } = w, t = w.tower(x, z, { r: 2.9, h: 7.6, from: r() * 6, jag: 0.3 }); w.chest(x, z, 0, t); w.rubble(x + 4, z - 3, 2.5, 8); w.fire(x - 3.2, z + 4.8); w.wall(x + 3, z + 4.5, x + 6, z + 1, (q) => 2.2 - q * 1.4); }],
  ['heads', 6, (w, r) => { const { x, z } = w, a = r() * 6; w.tone = [0.9, 0.91, 0.92]; for (const [o, k] of [[-3.6, 0.95], [0, 1.25], [3.7, 0.85]]) w.head(x + Math.cos(a) * o, z - Math.sin(a) * o, a, k, (r() - 0.5) * 0.12); const [X, Z] = [x + Math.sin(a) * 3.8, z + Math.cos(a) * 3.8]; w.fire(X, Z); w.chest(X + Math.cos(a) * 1.8, Z - Math.sin(a) * 1.8, a); }],
  ['pavilion', 5.5, (w) => { const { x, z } = w, y = w.pavilion(x, z); w.chest(x, z, 0, y); for (const m of [-1, 1]) w.fire(x + m * 2.2, z + 4.9); w.path(x, z + 4.4, x, z + 8, 3, 0.2); }],
  ['guard', 5.5, (w, r) => { const { x, z } = w, a = r() * 6; w.guard(x, z, a, { k: 1.45, base: 1.7 }); const f = [Math.sin(a), Math.cos(a)]; for (const m of [-1, 1]) w.fire(x + f[0] * 3.2 + f[1] * m * 2.2, z + f[1] * 3.2 - f[0] * m * 2.2); w.path(x + f[0] * 2.6, z + f[1] * 2.6, x + f[0] * 7, z + f[1] * 7, 3, 0.2); w.chest(x - f[0] * 2.8, z - f[1] * 2.8, a + PI); w.rubble(x, z, 5, 6); }],
  ['colonnade', 7, (w, r) => { const { x, z } = w, a = r() * 6, u = [Math.cos(a), -Math.sin(a)], v = [Math.sin(a), Math.cos(a)], H = [5.6, 5.6, 5.6, 2.3, 1.5]; let y = 99; for (let i = 0; i < 3; i++) y = Math.min(y, w.foot(x + u[0] * (i * 3 - 6), z + u[1] * (i * 3 - 6))); H.forEach((h, i) => w.column(x + u[0] * (i * 3 - 6), z + u[1] * (i * 3 - 6), h, { yaw: a, ...(i < 3 ? { y } : {}) })); for (const [h, t, d, l] of [[5.95, 0.38, 0.66, BLOCK], [6.5, 0.18, 0.86, WORN]]) w.g.slab([x - u[0] * 3, y + h, z - u[1] * 3], [3.7, t, d], [0, a, 0], l, w.shade()); w.bar(x - u[0] * 6, z - u[1] * 6, x, z, 0.65, y + 5.6, y + 6.6); w.wall(x - u[0] * 6 + v[0] * 4, z - u[1] * 6 + v[1] * 4, x + u[0] * 2 + v[0] * 4, z + u[1] * 2 + v[1] * 4, (q) => 2.4 - Math.abs(q - 0.4) * 3); w.rubble(x + u[0] * 4.5, z + u[1] * 4.5, 2.6, 8); w.chest(x - u[0] * 2 + v[0] * 2, z - u[1] * 2 + v[1] * 2, a); w.fire(x + u[0] * 3.4 + v[0] * 3.4, z + u[1] * 3.4 + v[1] * 3.4); }],
  ['gate', 5.5, (w, r) => { const { x, z } = w, a = r() * 6, u = [Math.cos(a), -Math.sin(a)], v = [Math.sin(a), Math.cos(a)]; w.arch(x, z, a, { w: 2.3, h: 4.2, p: 0.95, d: 0.95, miss: [7, 8] }); for (const m of [-1, 1]) { w.wall(x + u[0] * m * 4.2, z + u[1] * m * 4.2, x + u[0] * m * 7.4, z + u[1] * m * 7.4, (q) => (m > 0 ? 3.2 : 2) * (1 - q * 0.8) + 0.4, { t: 0.55 }); w.fire(x + u[0] * m * 3.4 + v[0] * 2.4, z + u[1] * m * 3.4 + v[1] * 2.4); } w.path(x - v[0] * 6, z - v[1] * 6, x + v[0] * 6, z + v[1] * 6, 3, 0.25); w.chest(x + u[0] * 5 - v[0] * 1.8, z + u[1] * 5 - v[1] * 1.8, a + PI); w.rubble(x - u[0] * 1.5, z - u[1] * 1.5 , 3, 3, 0.35); }],
  ['obelisk', 5.5, (w) => { const { x, z } = w; w.obelisk(x, z, 11, 1.15); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; w.column(x + Math.cos(a) * 4.4, z + Math.sin(a) * 4.4, k === 1 ? 1.4 : 2.4, { k: 0.7 }); } w.fire(x, z + 3.4); w.chest(x, z - 2.9, PI); w.rubble(x + 3, z + 1, 2.4, 5); }],
];
