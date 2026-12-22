// Builds solid shapes in the plain-colour look of the props: boxes, tubes, rings and balls. glow makes a part shine by itself.
import * as THREE from 'three';

export const lin = (h) => new THREE.Color(h).toArray();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export class Solid {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.ix = []; this.T = null; this.id = 0; }
  // o: { ro, me, glow, ao }
  v(P, N, col, o = {}) {
    const q = this.T ? this.T(P) : P, m = this.T ? sub(this.T([P[0] + N[0], P[1] + N[1], P[2] + N[2]]), q) : N, ro = o.ro ?? 0.6;
    this.p.push(...q); this.n.push(...nm(m)); this.u.push(o.glow ? 0.56 : o.id ? (o.id + 0.5) / 8 : 0.02, o.ao ?? 1); this.c.push(...col, o.me ? 0.5 + ro * 0.49 : ro * 0.49); return this.p.length / 3 - 1;
  }
  quad(a, b, c, d, col, o) { const N = nm(cr(sub(b, a), sub(d, a))), i = [a, b, c, d].map((P) => this.v(P, N, col, o)); this.ix.push(i[0], i[1], i[2], i[0], i[2], i[3]); }
  tri(a, b, c, col, o) { const N = nm(cr(sub(b, a), sub(c, a))); this.ix.push(this.v(a, N, col, o), this.v(b, N, col, o), this.v(c, N, col, o)); }
  box(x0, y0, z0, x1, y1, z1, col, o) {
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y0, z1], d = [x0, y0, z1], e = [x0, y1, z0], f = [x1, y1, z0], g = [x1, y1, z1], h = [x0, y1, z1];
    this.quad(e, h, g, f, col, o); this.quad(a, b, c, d, col, { ...o, ao: 0.55 }); this.quad(d, c, g, h, col, o); this.quad(b, a, e, f, col, o); this.quad(c, b, f, g, col, o); this.quad(a, d, h, e, col, o);
  }
  // a tube along points; r may be a list
  tube(pts, r, seg, col, o = {}, closed = false) {
    const n = pts.length, rows = [], R = (i) => (Array.isArray(r) ? r[i] : r); let U = null;
    for (let i = 0; i < n; i++) {
      const A = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], B = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], D = nm(sub(B, A));
      let s = U ? nm(cr(D, cr(U, D))) : nm(cr(D, Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); const t = cr(D, s); U = s;
      const w = []; for (let k = 0; k <= seg; k++) { const a = (k / seg) * 6.28318 + (o.turn || 0), C = Math.cos(a), S = Math.sin(a), N = [s[0] * C + t[0] * S, s[1] * C + t[1] * S, s[2] * C + t[2] * S]; w.push(this.v([pts[i][0] + N[0] * R(i), pts[i][1] + N[1] * R(i), pts[i][2] + N[2] * R(i)], N, typeof col[0] === 'number' ? col : col[i % col.length], o)); } rows.push(w);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = rows[i], b = rows[(i + 1) % n]; for (let k = 0; k < seg; k++) this.ix.push(a[k], a[k + 1], b[k], a[k + 1], b[k + 1], b[k]); }
    if (!closed && !o.open) for (const [i, d] of [[0, -1], [n - 1, 1]]) { const w = rows[i], D = nm(sub(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)])).map((q) => q * d), m = this.v(pts[i], D, typeof col[0] === 'number' ? col : col[0], o); for (let k = 0; k < seg; k++) this.ix.push(m, w[k], w[k + 1]); }
  }
  bar(a, b, r, col, o) { this.tube([a, b], r, r > 0.3 ? 14 : r > 0.12 ? 8 : 5, col, o); }
  ring(c, R, r, col, o = {}, ax = 'z', n = 64) { const P = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28318, x = Math.cos(a) * R, y = Math.sin(a) * R; P.push(ax === 'z' ? [c[0] + x, c[1] + y, c[2]] : ax === 'y' ? [c[0] + x, c[1], c[2] + y] : [c[0], c[1] + y, c[2] + x]); } this.tube(P, r, o.seg || 6, col, o, true); }
  // spun around a vertical line: rows of [height, radius]
  spun(c, rows, seg, col, o = {}) {
    const g = rows.map(([y, r], i) => { const q = rows[Math.min(i + 1, rows.length - 1)], w = rows[Math.max(i - 1, 0)], dy = q[0] - w[0], dr = q[1] - w[1]; return [...Array(seg + 1)].map((_, k) => { const a = (k / seg) * 6.28318, C = Math.cos(a), S = Math.sin(a); return this.v([c[0] + C * r, c[1] + y, c[2] + S * r], [C * dy, -dr, S * dy], typeof col === 'function' ? col(i, k) : col, o); }); });
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) this.ix.push(g[i][k], g[i + 1][k], g[i][k + 1], g[i][k + 1], g[i + 1][k], g[i + 1][k + 1]);
  }
  ball(c, r, col, o = {}, seg = 8) { const [a, b, d] = Array.isArray(r) ? r : [r, r, r], H = Math.max(4, seg >> 1), rows = []; for (let j = 0; j <= H; j++) { const t = (j / H) * Math.PI, w = []; for (let k = 0; k <= seg; k++) { const q = (k / seg) * 6.28318, x = Math.sin(t) * Math.cos(q), y = Math.cos(t), z = Math.sin(t) * Math.sin(q), j2 = o.rough ? 1 + (Math.sin(k % seg * 12.9 + j * 7.1) * 0.5) * o.rough : 1; w.push(this.v([c[0] + x * a * j2, c[1] + y * b * j2, c[2] + z * d * j2], [x / a, y / b, z / d], typeof col === 'function' ? col(j, k) : col, o)); } rows.push(w); } for (let j = 0; j < H; j++) for (let k = 0; k < seg; k++) this.ix.push(rows[j][k], rows[j][k + 1], rows[j + 1][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]); }
  // a six-sided crystal standing on b, pointing along d
  gem(b, d, len, r, col, o) { const D = nm(d), s = nm(cr(D, Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cr(D, s), at = (h, k, q) => { const a = k * 1.0472, C = Math.cos(a) * q, S = Math.sin(a) * q; return [0, 1, 2].map((i) => b[i] + D[i] * h + s[i] * C + t[i] * S); }, lo = o.both ? 0.26 : 0; for (let k = 0; k < 6; k++) { const m = 0.86 + ((k * 37) % 5) * 0.07, cc = col.map((x) => x * m); this.quad(at(len * lo, k, r), at(len * lo, k + 1, r), at(len * 0.72, k + 1, r * 0.92), at(len * 0.72, k, r * 0.92), cc, o); this.tri(at(len * 0.72, k, r * 0.92), at(len * 0.72, k + 1, r * 0.92), at(len, 0, 0), cc.map((x) => x * 1.15), o); if (lo) this.tri(at(len * lo, k + 1, r), at(len * lo, k, r), at(0, 0, 0), cc.map((x) => x * 0.8), o); } }
  geo() { const g = new THREE.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); F('position', this.p, 3); F('normal', this.n, 3); F('uv', this.u, 2); F('acol', this.c, 4); g.setIndex(this.ix); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
}
