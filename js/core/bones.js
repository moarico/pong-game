// The skeleton and the vector and quaternion maths behind it.
import { A } from './assets.js';

export const NB = 53, ROWS = 72;

// ---------- quaternion and vector helpers on plain arrays ----------
export const qm = (o, i, a, ai, b, bi) => { const x = a[ai], y = a[ai + 1], z = a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Z = b[bi + 2], W = b[bi + 3]; o[i] = w * X + x * W + y * Z - z * Y; o[i + 1] = w * Y - x * Z + y * W + z * X; o[i + 2] = w * Z + x * Y - y * X + z * W; o[i + 3] = w * W - x * X - y * Y - z * Z; };

export const qmul = (a, b) => { const o = [0, 0, 0, 1]; qm(o, 0, a, 0, b, 0); return o; };
export const qinv = (a) => [-a[0], -a[1], -a[2], a[3]];
export const qrot = (q, v, qi = 0) => { const x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3], a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
export const ax = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const slerp = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, o = [0, 1, 2, 3].map((i) => a[i] + (b[i] * s - a[i]) * t), l = Math.hypot(...o); return o.map((v) => v / l); };

export const basis = (d, n) => { // columns: d, n (made square to d), d x n
  const x = nrm(d), z = nrm(cross(x, n)), y = cross(z, x), t = x[0] + y[1] + z[2];
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return q;
};

export class Rig {
  constructor(sex, sh = 1) { // sh: how broad the shoulders are
    const S = A.anims.skel[sex], B = A.anims.bones;
    this.par = S.parent;
    this.T = new Float32Array(NB * 3);
    this.Q = new Float32Array(NB * 4);
    for (let i = 0; i < NB; i++) { this.T.set(/^upperarm/.test(B[i]) ? S.t[i].map((v) => v * sh) : S.t[i], i * 3); this.Q.set(S.q[i], i * 4); }
    this.id = {};
    B.forEach((b, i) => (this.id[b] = i));
    const wq = (this.wq = new Float32Array(NB * 4)), wp = (this.wp = new Float32Array(NB * 3));
    this.fk(this.Q, [0, 0, 0], wq, wp);
    const I = this.id, P = (n) => [wp[I[n] * 3], wp[I[n] * 3 + 1], wp[I[n] * 3 + 2]], W = (n) => [...wq.slice(I[n] * 4, I[n] * 4 + 4)];
    this.arm = {};
    for (const s of ['l', 'r']) {
      const m = s === 'l' ? 1 : -1, S0 = P(`upperarm_${s}`), E = P(`lowerarm_${s}`), H = P(`hand_${s}`), F = P(`middle_01_${s}`), inv0 = (d, n, q) => qmul(qinv(basis(d, n)), q);
      const n0 = [0, -m, 0];
      this.arm[s] = { u: I[`upperarm_${s}`], f: I[`lowerarm_${s}`], h: I[`hand_${s}`], a: Math.hypot(...add(E, S0, -1)), b: Math.hypot(...add(H, E, -1)), qu: inv0(add(E, S0, -1), n0, W(`upperarm_${s}`)), qf: inv0(add(H, E, -1), n0, W(`lowerarm_${s}`)), qh: inv0(add(F, H, -1), [0, -1, 0], W(`hand_${s}`)), palm: Math.hypot(...add(F, H, -1)) * 0.92 };
    }
    // legs in the same form, so feet can be put on pedals and running boards
    for (const s of ['l', 'r']) {
      const S0 = P(`thigh_${s}`), E = P(`calf_${s}`), H = P(`foot_${s}`), F = P(`ball_${s}`), inv0 = (d, n, q) => qmul(qinv(basis(d, n)), q), n0 = [1, 0, 0];
      this.arm[`leg_${s}`] = { u: I[`thigh_${s}`], f: I[`calf_${s}`], h: I[`foot_${s}`], a: Math.hypot(...add(E, S0, -1)), b: Math.hypot(...add(H, E, -1)), qu: inv0(add(E, S0, -1), n0, W(`thigh_${s}`)), qf: inv0(add(H, E, -1), n0, W(`calf_${s}`)), qh: inv0(add(F, H, -1), [0, 1, 0], W(`foot_${s}`)), kids: 2 };
    }
    this.shoulder = P('upperarm_r');
    this.eye = P('Head');
  }

  fk(q, hip, wq, wp, from = 0, to = NB) {
    for (let i = from; i < to; i++) {
      const p = this.par[i];
      if (p < 0) { wq[i * 4] = q[i * 4]; wq[i * 4 + 1] = q[i * 4 + 1]; wq[i * 4 + 2] = q[i * 4 + 2]; wq[i * 4 + 3] = q[i * 4 + 3]; wp[0] = wp[1] = wp[2] = 0; continue; }
      const t = [this.T[i * 3], this.T[i * 3 + 1], this.T[i * 3 + 2]];
      if (i === 1) { t[0] += hip[0]; t[1] += hip[1]; t[2] += hip[2]; }
      const v = qrot(wq, t, p * 4);
      wp[i * 3] = wp[p * 3] + v[0]; wp[i * 3 + 1] = wp[p * 3 + 1] + v[1]; wp[i * 3 + 2] = wp[p * 3 + 2] + v[2];
      qm(wq, i * 4, wq, p * 4, q, i * 4);
      if (this.hook) this.hook(i, wq, wp);
    }
  }
}
