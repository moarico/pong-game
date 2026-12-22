// What turns a plain wall into part of a house: porches, awnings, sills with flowers, curtains, skirting, fire escapes, chimneys.
import { TILE as T, LVL as L } from '../config.js';
import { WX, HOLES, trimLayer } from './kit.js';

const CLOTH = [[0.80, 0.74, 0.62], [0.55, 0.20, 0.18], [0.24, 0.36, 0.50], [0.36, 0.44, 0.30], [0.86, 0.84, 0.80]], AWN = [[0.72, 0.14, 0.12], [0.10, 0.36, 0.42], [0.14, 0.30, 0.16], [0.80, 0.48, 0.10], [0.16, 0.20, 0.42]];
const BLOOM = [[1.1, 0.25, 0.3], [1.1, 0.85, 0.2], [1, 0.5, 0.9], [1.1, 1.1, 1.1]];
// one of these per room type; [layer, tint]
export const PAPER = { l: [[13, [0.86, 0.80, 0.66]], [0, [0.60, 0.68, 0.60]], [13, [0.62, 0.72, 0.80]], [0, [0.82, 0.62, 0.48]]], b: [[13, [0.74, 0.62, 0.74]], [13, [0.60, 0.74, 0.70]], [0, [0.52, 0.60, 0.74]], [13, [0.88, 0.76, 0.62]]], k: [[10, [0.92, 0.94, 0.88]], [10, [0.80, 0.90, 0.86]]], t: [[10, [0.66, 0.84, 0.90]], [10, [0.94, 0.94, 0.94]]], h: [[0, [0.86, 0.80, 0.70]], [13, [0.72, 0.70, 0.58]]], o: [[0, [0.70, 0.74, 0.78]], [3, [0.70, 0.52, 0.36]]], r: [[10, [0.94, 0.84, 0.72]]], s: [[0, [0.90, 0.88, 0.84]]], a: [[0, [0.24, 0.16, 0.42]]] };

export const wallTools = (g, t, i, k, l) => {
  const y0 = l * L, A = t === WX ? k * T : i * T, P = t === WX ? i * T : k * T, pt = (u, y, s) => (t === WX ? [P + s, y0 + y, A + u] : [A + u, y0 + y, P + s]);
  const box = (u0, u1, v0, v1, s0, s1, layer, tint, ao = 1, skip = '') => { const a = pt(u0, v0, s0), b = pt(u1, v1, s1); g.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), layer, tint, ao, skip); };
  // a sheet seen from both sides; up tells which side is the top
  const sheet = (a, b, c, d, layer, tint, ao = 1) => { const q = [a, b, c, d].map((v) => pt(...v)), e = (m, n) => [n[0] - m[0], n[1] - m[1], n[2] - m[2]], x = e(q[0], q[1]), y = e(q[0], q[2]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], m = Math.hypot(...n) || 1, N = n.map((v) => v / m); g.quad(...q, N, layer, tint, N[1] > 0 ? ao : ao * 0.6); g.quad(q[1], q[0], q[3], q[2], N.map((v) => -v), layer, tint, N[1] > 0 ? ao * 0.6 : ao); };
  return { pt, box, sheet };
};

// kind: 'home', 'city' or anything else; so: outward side; r: random numbers that stay the same for this wall
export function dress(g, t, i, k, l, v, st, so, o) {
  const { box, sheet } = wallTools(g, t, i, k, l), holes = HOLES[v] || [], trim = st.trim, TL = trimLayer(trim), r = o.r;
  if (v === 'rail' || v === 'open') return;
  if (v === 'half') { if (so && o.roof && o.city) { g.b = 1; box(-0.2, 5.2, 0.62, 0.82, so * 0.1, so * 0.3, 7, trim, 1); for (let u = 0.3; u < 5; u += 0.9) box(u, u + 0.22, 0.34, 0.62, so * 0.1, so * 0.24, 7, trim, 0.9); } return; }
  // skirting and cornice on every indoor side
  g.b = 2;
  const low = holes.filter((h) => h[2] < 0.1).flatMap((h) => [h[0] - 0.1, h[1] + 0.1]), cut = [0, ...low, 5];
  for (const s of so ? [-so] : [-1, 1]) { const th = so ? 0.1 : 0.07; for (let q = 0; q < cut.length; q += 2) if (cut[q + 1] - cut[q] > 0.1) box(cut[q], cut[q + 1], 0.08, 0.24, s * th, s * (th + 0.03), TL, trim, 0.72, 'b'); box(0, 5, 3.52, 3.68, s * th, s * (th + 0.05), TL, trim, 0.62, 't'); }
  if (!so) return;
  const win = holes.filter((h) => h[2] > 0.3);
  // curtains or blinds
  if (v !== 'shop' && v !== 'small' && o.lived) { const c = CLOTH[(r * 97 | 0) % CLOTH.length]; for (const h of win) { if (o.city && r < 0.5) { const d = 0.25 + ((r * 13) % 1) * 0.7; for (let y = h[3] - 0.04; y > h[3] - d; y -= 0.11) box(h[0], h[1], y - 0.075, y, -so * 0.07, -so * 0.085, 0, [0.9, 0.88, 0.8], 0.9); } else { for (const [a, b] of [[h[0] - 0.22, h[0] + 0.2], [h[1] - 0.2, h[1] + 0.22]]) { const m = (b - a) / 4; for (let q = 0; q < 4; q++) box(a + q * m, a + q * m + m, h[2] - 0.28, h[3] + 0.16, -so * 0.14, -so * (q % 2 ? 0.2 : 0.17), 12, c, q % 2 ? 0.8 : 0.62); } box(h[0] - 0.32, h[1] + 0.32, h[3] + 0.16, h[3] + 0.2, -so * 0.15, -so * 0.19, 4, [0.3, 0.2, 0.12], 0.7); } } }
  g.b = 1;
  if (o.home) {
    if (v === 'door' && o.ground) { // porch
      box(1.1, 3.9, -0.9, 0.07, so * 0.1, so * 1.65, 7, [0.72, 0.7, 0.66], 0.95, 'b'); box(1.6, 3.4, -0.9, -0.12, so * 1.65, so * 2.05, 7, [0.66, 0.64, 0.6], 0.9, 'b');
      for (const u of [1.24, 3.76]) { box(u - 0.07, u + 0.07, 0.07, 2.72, so * 1.44, so * 1.58, TL, trim, 1, 'tb'); box(u - 0.12, u + 0.12, 0.07, 0.2, so * 1.39, so * 1.63, TL, trim, 1, 'b'); box(u - 0.12, u + 0.12, 2.62, 2.72, so * 1.39, so * 1.63, TL, trim, 1); }
      box(1.0, 4.0, 2.72, 2.88, so * 0.1, so * 1.7, TL, trim, 0.95); const y = 2.88, p = 3.62;
      sheet([0.88, y, so * 0.1], [0.88, y, so * 1.82], [2.5, p, so * 1.82], [2.5, p, so * 0.1], st.roof[0] === 7 ? 5 : st.roof[0], st.roof[1]); sheet([2.5, p, so * 0.1], [2.5, p, so * 1.82], [4.12, y, so * 1.82], [4.12, y, so * 0.1], st.roof[0] === 7 ? 5 : st.roof[0], st.roof[1]);
      sheet([1.0, y, so * 1.68], [4.0, y, so * 1.68], [2.5, p - 0.05, so * 1.68], [2.5, p - 0.05, so * 1.68], st.out[0], st.out[1]);
      for (const u of [1.24, 3.76]) box(u - 0.03, u + 0.03, 0.82, 0.9, so * 0.1, so * 1.44, TL, trim, 1), box(u - 0.02, u + 0.02, 0.07, 0.82, so * 0.5, so * 0.54, TL, trim, 1, 'tb'), box(u - 0.02, u + 0.02, 0.07, 0.82, so * 0.95, so * 0.99, TL, trim, 1, 'tb');
    }
    if ((v === 'win' || v === 'twin') && r < 0.62) for (const h of win) { // flowers on the sill
      const y = h[2] - 0.12; box(h[0] - 0.04, h[1] + 0.04, y - 0.24, y, so * 0.12, so * 0.38, 4, [0.42, 0.26, 0.15], 1); box(h[0], h[1], y, y + 0.09, so * 0.15, so * 0.35, 17, [0.5, 0.86, 0.32], 1, 'b');
      for (let u = h[0] + 0.07, q = 0; u < h[1] - 0.05; u += 0.13, q++) { const c = BLOOM[(q + (r * 50 | 0)) % 4], e = ((q * 7) % 5) * 0.03, s = 0.16 + ((q * 3) % 4) * 0.045; box(u, u + 0.065, y + 0.08 + e, y + 0.145 + e, so * s, so * (s + 0.065), 0, c, 1); }
    }
  }
  if (o.city) {
    if (v === 'shop' && o.ground) { // striped awning
      const c = AWN[o.hue % AWN.length], n = 10; for (let q = 0; q < n; q++) { const a = 0.2 + (q * 4.6) / n, b = a + 4.6 / n, k2 = q % 2 ? [1.0, 0.97, 0.9] : c; sheet([a, 3.12, so * 0.1], [a, 2.62, so * 1.4], [b, 2.62, so * 1.4], [b, 3.12, so * 0.1], 12, k2); sheet([a, 2.62, so * 1.4], [a, 2.4, so * 1.42], [b, 2.4, so * 1.42], [b, 2.62, so * 1.4], 12, k2); }
      for (const u of [0.24, 4.76]) box(u - 0.02, u + 0.02, 2.6, 2.64, so * 0.1, so * 1.38, 8, [0.2, 0.2, 0.22]);
    }
    if (!o.ground && (v === 'win' || v === 'twin') && r > 0.72) { const h = win[0]; box(h[0] + 0.25, h[0] + 1.0, h[2] + 0.02, h[2] + 0.5, so * 0.05, so * 0.62, 9, [0.92, 0.92, 0.88]); for (let y = 0.1; y < 0.45; y += 0.07) box(h[0] + 0.3, h[0] + 0.95, h[2] + y, h[2] + y + 0.03, so * 0.62, so * 0.64, 8, [0.2, 0.2, 0.2]); }
    if (v !== 'shop') for (const h of win) { box(h[0] - 0.2, h[1] + 0.2, h[3] + 0.1, h[3] + 0.3, so * 0.1, so * 0.24, 7, trim, 1); }
    if (o.escape) { // iron stairs down the back
      const M = [0.16, 0.17, 0.19]; if (!o.ground) { box(0.3, 4.7, -0.02, 0.05, so * 0.1, so * 1.35, 8, M); for (const y of [0.55, 1.05]) box(0.3, 4.7, y, y + 0.05, so * 1.3, so * 1.35, 8, M), box(0.3, 0.35, y, y + 0.05, so * 0.1, so * 1.35, 8, M), box(4.65, 4.7, y, y + 0.05, so * 0.1, so * 1.35, 8, M); for (let u = 0.3; u < 4.71; u += 0.44) box(u, u + 0.03, 0.05, 1.05, so * 1.31, so * 1.34, 8, M, 1, 'tb'); }
      const b0 = o.ground ? 1.4 : 0.05; for (const u of [3.9, 4.4]) box(u, u + 0.05, b0, L, so * 0.95, so * 1.0, 8, M, 1, 'tb'); for (let y = b0 + 0.2; y < L; y += 0.32) box(3.95, 4.4, y, y + 0.035, so * 0.955, so * 0.99, 8, M);
    }
  }
}
