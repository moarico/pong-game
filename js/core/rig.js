// The battle bus's balloon, ropes and jet engines, made here in code. Colours use the 'gear' look 31 (plain colour, uv = roughness and metal).
import * as THREE from 'three';

const BLUE = [0.035, 0.13, 0.60], WHITE = [0.86, 0.87, 0.90], GOLD = [1.0, 0.52, 0.05], DARK = [0.03, 0.03, 0.04], STEEL = [0.55, 0.57, 0.6];
export function busRig() {
  const p = [], n = [], u = [], c = [], ix = [];
  const vert = (x, y, z, N, col, ro, me) => { p.push(x, y, z); const l = Math.hypot(...N) || 1; n.push(N[0] / l, N[1] / l, N[2] / l); u.push(ro, me); c.push(...col, 62.5 / 64); return p.length / 3 - 1; };
  // a ring of points swept along: rows of [along, radius]
  const turned = (rows, seg, place, col, ro, me) => {
    const at = rows.map(([a, r], i) => { const q = rows[Math.min(i + 1, rows.length - 1)], o = rows[Math.max(i - 1, 0)], da = q[0] - o[0], dr = q[1] - o[1]; return [...Array(seg + 1)].map((_, k) => { const t = (k / seg) * 6.2832, C = Math.cos(t), S = Math.sin(t), P = place(a, r * C, r * S), N = place(-dr, da * C, da * S, true); return vert(...P, N, typeof col === 'function' ? col(i) : col, ro, me); }); });
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) ix.push(at[i][k], at[i][k + 1], at[i + 1][k], at[i][k + 1], at[i + 1][k + 1], at[i + 1][k]);
  };
  // envelope: 20 puffed panels; each has its own points so the seams stay crisp
  const prof = (t) => { const a = t * Math.PI; return [4.2 + 6.6 * (1 - Math.cos(a)) * (1 + 0.08 * Math.cos(a)), 5.1 * Math.sin(a) ** 0.82 * (t < 0.5 ? 0.62 + 0.38 * Math.sin(a) : 1)]; }, G = 20, M = 4, H = 26;
  const pt = (t, a, f) => { const [y, r] = prof(0.055 + t * 0.945), q = r * (0.955 + 0.045 * Math.sin(f * Math.PI)); return [Math.cos(a) * q, y, Math.sin(a) * q * 1.15]; };
  for (let g = 0; g < G; g++) for (let h = 0; h < H; h++) {
    const mid = h / H, band = mid > 0.40 && mid < 0.58, col = band ? (g % 2 ? GOLD : WHITE) : mid < 0.09 || mid > 0.93 ? GOLD : g % 2 ? BLUE : [0.05, 0.22, 0.85], id = [];
    for (let k = 0; k <= M; k++) for (const j of [0, 1]) {
      const t = (h + j) / H, f = k / M, a = ((g + f) / G) * 6.2832, e = 0.01, P = pt(t, a, f), A = pt(t, a + e, Math.min(1, f + (e * G) / 6.2832)), A0 = pt(t, a - e, Math.max(0, f - (e * G) / 6.2832)), B = pt(Math.min(t + e, 1), a, f), B0 = pt(Math.max(t - e, 0), a, f), x = [A[0] - A0[0], A[1] - A0[1], A[2] - A0[2]], y = [B[0] - B0[0], B[1] - B0[1], B[2] - B0[2]], N = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]];
      if (Math.hypot(...N) < 1e-7) N[1] = 1;
      id.push(vert(...P, N, col, 0.5, 0));
    }
    for (let k = 0; k < M; k++) { const q = k * 2; ix.push(id[q], id[q + 1], id[q + 2], id[q + 1], id[q + 3], id[q + 2]); }
  }
  const up = (a, x, z) => [x, a, z], rope = (A, B, r, col = DARK, me = 0) => { const d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), v = new THREE.Vector3(); turned([[0, r], [l, r]], 6, (a, x, z, dir) => { v.set(x, a, z).applyQuaternion(q); return dir ? [v.x, v.y, v.z] : [v.x + A[0], v.y + A[1], v.z + A[2]]; }, col, 0.6, me); };
  turned([[4.35, 1.25], [4.3, 1.5], [4.6, 1.62], [4.9, 1.5], [4.85, 1.2]], 28, up, STEEL, 0.3, 1);
  turned([[3.5, 0.0], [3.5, 0.34], [3.95, 0.42], [4.05, 0.34]], 16, up, GOLD, 0.35, 1); // burner
  for (const s of [-1, 1]) for (const z of [-4.2, -1.5, 1.5, 4.2]) rope([s * 1.12, 2.5, z], [s * 1.35, 4.5, z * 0.24], 0.035), turned([[2.45, 0.09], [2.62, 0.09]], 8, (a, x, y, d) => (d ? [x, a, y] : [x + s * 1.12, a, y + z]), STEEL, 0.4, 1);
  for (const s of [-1, 1]) { // jets on short wings
    const J = (a, x, y, d) => (d ? [x, y, a] : [x + s * 1.72, y + 1.05, a]);
    turned([[1.5, 0.02], [1.55, 0.2], [1.75, 0.34], [2.1, 0.43], [2.6, 0.46]], 22, J, GOLD, 0.3, 1); turned([[2.6, 0.46], [2.66, 0.5], [3.7, 0.5], [3.76, 0.46]], 22, J, BLUE, 0.3, 0); turned([[3.76, 0.46], [4.3, 0.42], [4.75, 0.33], [4.95, 0.38], [4.9, 0.30], [4.4, 0.24], [4.4, 0]], 22, J, (i) => (i > 3 ? DARK : STEEL), 0.32, 1);
    rope([s * 1.15, 0.95, 2.9], [s * 1.5, 1.05, 2.9], 0.12, STEEL, 1); rope([s * 1.15, 0.95, 3.5], [s * 1.5, 1.05, 3.5], 0.12, STEEL, 1);
  }
  const g = new THREE.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  F('position', p, 3); F('normal', n, 3); F('uv', u, 2); F('acol', c, 4); g.setIndex(ix); g.computeBoundingBox(); g.computeBoundingSphere();
  return Object.assign(g, { gear: true });
}
