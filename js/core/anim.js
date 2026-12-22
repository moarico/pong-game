// Characters: blends recorded animation clips, then solves the arms so both hands really hold whatever is carried.
import * as THREE from 'three';
import { A } from './assets.js';
import { material, depthMaterial, Pool } from './gfx.js';
import { clamp, wrapAngle } from './util.js';

const NB = 53, ROWS = 72;
// ---------- quaternion and vector helpers on plain arrays ----------
const qm = (o, i, a, ai, b, bi) => { const x = a[ai], y = a[ai + 1], z = a[ai + 2], w = a[ai + 3], X = b[bi], Y = b[bi + 1], Z = b[bi + 2], W = b[bi + 3]; o[i] = w * X + x * W + y * Z - z * Y; o[i + 1] = w * Y - x * Z + y * W + z * X; o[i + 2] = w * Z + x * Y - y * X + z * W; o[i + 3] = w * W - x * X - y * Y - z * Z; };
const qmul = (a, b) => { const o = [0, 0, 0, 1]; qm(o, 0, a, 0, b, 0); return o; };
const qinv = (a) => [-a[0], -a[1], -a[2], a[3]];
const qrot = (q, v, qi = 0) => { const x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3], a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const ax = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const slerp = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, o = [0, 1, 2, 3].map((i) => a[i] + (b[i] * s - a[i]) * t), l = Math.hypot(...o); return o.map((v) => v / l); };
const basis = (d, n) => { // columns: d, n (made square to d), d x n
  const x = nrm(d), z = nrm(cross(x, n)), y = cross(z, x), t = x[0] + y[1] + z[2];
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return q;
};

class Rig {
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

const UPPER = (i) => i >= 2 && i <= 44, FINGER = (i) => (i >= 11 && i <= 25) || (i >= 30 && i <= 44), ARMS = (i) => i >= 7 && i <= 44;
const clipData = new Map();
function clip(n) {
  let c = clipData.get(n);
  if (!c) { const d = A.anims.clips[n]; c = { ...d, q: new Int16Array(A.anims.buf, d.q, d.n * NB * 4), p: new Float32Array(A.anims.buf, d.p, d.n * 3) }; clipData.set(n, c); }
  return c;
}

// The pose of one character. set(state) every frame, then People draws it.
export class Body {
  constructor(c = { sex: 'm', sh: 1 }) {
    this.rig = Body.rigs[c.sex + c.sh] ||= new Rig(c.sex, c.sh);
    this.q = new Float32Array(NB * 4);
    this.wq = new Float32Array(NB * 4);
    this.wp = new Float32Array(NB * 3);
    this.d = new Float32Array(NB * 4);
    this.hip = [0, 0, 0];
    this.phase = Math.random();
    this.w = { speed: 0, crouch: 0, air: 0, aim: 0, hold: 0, sprint: 0, glide: 0, dive: 0, sit: 0, swim: 0, slide: 0, up: 0 };
    this.hipYaw = 0;
    this.idle = Math.random() * 2;
    this.recoil = 0;
    this.held = new THREE.Matrix4();
    this.land = 0;
    this.lean = 0;
  }

  start() { const d = this.d; for (let i = 0; i < NB; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = 1; } this.hip = [0, 0, 0]; this.first = true; }

  // blends a clip in on top of what is there
  lay(name, t, w, mask = null) {
    if (w <= 0.004) return;
    if (this.first) { w = 1; this.first = false; }
    const c = clip(name), f = c.loop ? (((t / c.T) % 1) + 1) % 1 * (c.n - 1) : clamp(t * 20, 0, c.n - 1.001), i0 = Math.min(f | 0, c.n - 2 < 0 ? 0 : c.n - 2), k = f - i0, a = i0 * NB * 4, b = a + NB * 4, Q = c.q, d = this.d, s = 1 / 32767;
    for (let i = 0; i < NB; i++) {
      if (mask && !mask(i)) continue;
      const o = i * 4;
      let g = Q[a + o] * Q[b + o] + Q[a + o + 1] * Q[b + o + 1] + Q[a + o + 2] * Q[b + o + 2] + Q[a + o + 3] * Q[b + o + 3] < 0 ? -k : k;
      const x = (Q[a + o] * (1 - k) + Q[b + o] * g) * s, y = (Q[a + o + 1] * (1 - k) + Q[b + o + 1] * g) * s, z = (Q[a + o + 2] * (1 - k) + Q[b + o + 2] * g) * s, r = (Q[a + o + 3] * (1 - k) + Q[b + o + 3] * g) * s;
      g = d[o] * x + d[o + 1] * y + d[o + 2] * z + d[o + 3] * r < 0 ? -w : w;
      d[o] = d[o] * (1 - w) + x * g; d[o + 1] = d[o + 1] * (1 - w) + y * g; d[o + 2] = d[o + 2] * (1 - w) + z * g; d[o + 3] = d[o + 3] * (1 - w) + r * g;
      const l = 1 / Math.hypot(d[o], d[o + 1], d[o + 2], d[o + 3]);
      d[o] *= l; d[o + 1] *= l; d[o + 2] *= l; d[o + 3] *= l;
    }
    if (!mask) for (let j = 0; j < 3; j++) this.hip[j] = this.hip[j] * (1 - w) + (c.p[i0 * 3 + j] * (1 - k) + c.p[i0 * 3 + 3 + j] * k) * w;
  }

  // s: { mode, vx, vz (world), yaw, pitch, crouch, aim, sprint, gun, item, act, actT, reload, slide, steer }
  pose(s, dt) {
    const w = this.w, go = (k, v, r = 10) => (w[k] += (v - w[k]) * Math.min(1, dt * r)), m = s.mode;
    const sp = Math.hypot(s.vx, s.vz), ground = m === 'ground';
    go('speed', ground || m === 'swim' ? sp : 0, 12); go('crouch', ground && s.crouch && !s.slide ? 1 : 0, 11); go('air', m === 'air' ? 1 : 0, m === 'air' ? 14 : 18); go('glide', m === 'glide' ? 1 : 0, 9); go('dive', m === 'dive' ? 1 : 0, 6); go('sit', m === 'car' ? 1 : 0, 30); go('swim', m === 'swim' ? 1 : 0, 7); go('slide', ground && s.slide ? 1 : 0, 12);
    go('aim', s.aim ? 1 : 0, 15); go('sprint', s.sprint && ground ? 1 : 0, 9); go('hold', s.gun && !s.act && m !== 'glide' && m !== 'dive' && m !== 'car' && m !== 'swim' ? 1 : 0, s.act ? 30 : 13);
    this.recoil *= Math.exp(-dt * 13);
    this.idle += dt;
    this.flinch = (this.flinch || 0) * Math.exp(-dt * 9);
    // hips follow the direction of travel; running backwards plays the stride in reverse
    let rel = 0, back = 1;
    if (sp > 0.4 && ground) { rel = wrapAngle(Math.atan2(-s.vx, -s.vz) - s.yaw); if (Math.abs(rel) > 1.95) { back = -1; rel = wrapAngle(rel + Math.PI); } }
    this.hipYaw += wrapAngle(rel - this.hipYaw) * Math.min(1, dt * 10);
    const v = w.speed, stride = w.crouch > 0.5 ? 1.9 : v < 2.6 ? 2.0 : v < 6.6 ? 4.2 : 4.75;
    this.phase = (this.phase + (dt * v * back) / stride + 10) % 1;
    this.start();
    const P = (n) => this.phase * clip(n).T;
    if (m === 'dead') { this.lay('Death01', s.actT, 1); } else if (m === 'dance') this.lay(s.dance || 'Dance_Loop', this.idle, 1);
    else {
      this.lay('Idle_Loop', this.idle, 1);
      this.lay('Walk_Loop', P('Walk_Loop'), clamp(v / 2.2, 0, 1));
      this.lay('Jog_Fwd_Loop', P('Jog_Fwd_Loop'), clamp((v - 2.2) / 2.2, 0, 1));
      this.lay('Sprint_Loop', P('Sprint_Loop'), clamp((v - 5.8) / 1.4, 0, 1) * 0.5);
      if (w.sprint > 0.02) this.lay('Jog_Fwd_Loop', P('Jog_Fwd_Loop'), w.sprint * 0.5, UPPER); // a calmer upper body than a track sprinter's
      if (w.crouch > 0.01) { this.lay('Crouch_Idle_Loop', this.idle, w.crouch * (1 - clamp(v / 1.6, 0, 1))); this.lay('Crouch_Fwd_Loop', P('Crouch_Fwd_Loop'), w.crouch * clamp(v / 1.6, 0, 1)); }
      this.lay('Slide_Loop', this.idle, w.slide);
      this.lay('Jump_Loop', this.idle, w.air);
      if (w.swim > 0.01) { this.lay('Swim_Idle_Loop', this.idle, w.swim); this.lay('Swim_Fwd_Loop', this.idle, w.swim * clamp(v / 2, 0, 1)); }
      this.lay('Idle_Loop', this.idle, Math.max(w.glide, w.dive));
      this.lay('Driving_Loop', this.idle, w.sit);
      if (s.act) this.lay(s.act, s.actT, s.actW ?? 1, sp > 0.6 || !ground || s.upper ? UPPER : null);
      if (w.hold > 0.02 || s.item) this.lay('Pistol_Idle_Loop', 0, 1, FINGER);
    }
    this.solve(s, dt);
  }

  solve(s) {
    const sp0 = Math.hypot(s.vx || 0, s.vz || 0), R = this.rig, w = this.w, q = this.q, d = this.d, n = R.id, wq = this.wq, wp = this.wp;
    for (let i = 0; i < NB; i++) qm(q, i * 4, R.Q, i * 4, d, i * 4);
    const alive = s.mode !== 'dead' && s.mode !== 'dance', hy = alive ? this.hipYaw : 0, pitch = alive ? clamp(s.pitch, -1.2, 1.2) : 0, hold = w.hold, chest = hold * (0.18 + w.aim * 0.28) * (s.gun?.one ? 0.4 : 1), acts = alive && s.mode === 'ground' ? 1 : hold;
    const lean = -this.lean;
    if (hy) { const y = ax(0, 1, 0, hy); q.set(qmul(y, [q[0], q[1], q[2], q[3]]), 0); }
    const tw = ax(0, 1, 0, -hy / 3 - chest / 3), rec = s.mode === 'car' ? (s.seat?.rec ?? 0.15) / 3 : 0, bend = ax(1, 0, 0, -pitch * 0.24 * acts + this.flinch * 0.12 - w.sprint * 0.055 - rec + w.dive * -0.10), roll = ax(0, 0, 1, lean / 3);
    R.hook = (i) => {
      if (i === n.spine_01 || i === n.spine_02 || i === n.spine_03) { const a = qmul(qmul(bend, qmul(roll, tw)), [wq[i * 4], wq[i * 4 + 1], wq[i * 4 + 2], wq[i * 4 + 3]]); wq.set(a, i * 4); } else if (i === n.Head && alive) {
        const look = qmul(qmul(ax(1, 0, 0, -pitch * 0.75), ax(0, 0, 1, hold * w.aim * 0.10)), [R.wq[i * 4], R.wq[i * 4 + 1], R.wq[i * 4 + 2], R.wq[i * 4 + 3]]), a = [wq[i * 4], wq[i * 4 + 1], wq[i * 4 + 2], wq[i * 4 + 3]]; wq.set(slerp(a, look, s.act ? 0.35 : s.mode === 'car' ? 0.4 : 0.8), i * 4);
      }
    };
    R.fk(q, this.hip, wq, wp);
    R.hook = null;
    const P = (i) => [wp[i * 3], wp[i * 3 + 1], wp[i * 3 + 2]], W = (i) => [wq[i * 4], wq[i * 4 + 1], wq[i * 4 + 2], wq[i * 4 + 3]];
    this.gunQ = null;
    if (hold > 0.02 && s.gun) {
      const g = s.gun, sh = P(n.upperarm_r), aimQ = qmul(ax(1, 0, 0, -pitch - this.recoil * 0.10), ax(0, 1, 0, Math.PI)), stock = Math.max(0.10, -g.stock / 100);
      const F = qrot(aimQ, [0, 0, -1]), U = qrot(aimQ, [0, 1, 0]);
      const long = !g.one, far = g.one ? 0.46 : Math.max(0.2, Math.min(0.31, stock + 0.01));
      const pA = add(add([sh[0] * (g.one ? 0.35 : 0.72), sh[1] + (g.shoulder ? 0.03 : 0.035), sh[2] + 0.02], F, far - this.recoil * 0.07), U, g.one ? 0.03 : 0.0);
      // relaxed: barrel down and across the body
      let rQ = qmul(qmul(ax(0, 1, 0, 0.55), ax(1, 0, 0, 0.42 - pitch * 0.35)), ax(0, 1, 0, Math.PI)), pR = [sh[0] * 0.75, sh[1] - (long ? 0.24 : 0.22), sh[2] + (long ? 0.24 : 0.32)];
      // carried out to the right, so whoever looks over the shoulder sees the weapon
      if (s.carry) { rQ = qmul(qmul(ax(0, 1, 0, -0.42), ax(1, 0, 0, -0.16 - pitch * 0.5)), ax(0, 1, 0, Math.PI)); pR = [sh[0] * 1.38, sh[1] - (long ? 0.21 : 0.15), sh[2] + (long ? 0.20 : 0.34)]; }
      // sprinting: held close across the chest, swinging a little with every stride
      const st = this.phase * 6.2832, sQ = qmul(qmul(ax(0, 1, 0, 0.98 + Math.sin(st) * 0.09), ax(1, 0, 0, -0.42 + Math.sin(st * 2) * 0.05)), ax(0, 1, 0, Math.PI)), pS = [sh[0] * 0.42 + Math.sin(st) * 0.035, sh[1] - 0.27 + Math.sin(st * 2 + 0.6) * 0.018, sh[2] + 0.27];
      const ready = Math.max(w.aim, s.ready ? 0.92 : 0);
      this.rd = (this.rd ?? 0) + (ready - (this.rd ?? 0)) * 0.3;
      let gq = slerp(rQ, sQ, w.sprint * 0.9), gp = mix(pR, pS, w.sprint * 0.9);
      gq = slerp(gq, aimQ, this.rd); gp = mix(gp, pA, this.rd);
      const rl = s.reload ?? -1, r1 = rl >= 0 ? Math.sin(clamp(rl, 0, 1) * Math.PI) ** 0.5 : 0;
      if (r1) { gq = qmul(gq, ax(0, 0, 1, r1 * 0.45)); gq = qmul(gq, ax(1, 0, 0, r1 * 0.2)); gp = add(gp, [0.02, -0.07, 0.02], r1); }
      const rf = nrm(qrot(gq, [0, -0.34, -0.94])), rp = qrot(gq, [-1, 0, 0]);
      this.reach('r', add(add(gp, rf, -R.arm.r.palm), rp, -0.028), rf, rp, [-0.55, -1, -0.15], hold);
      let lt = [-0.005, g.fore[1] - 0.025, g.fore[0]], lf = [0.72, 0.16, -0.68], lp = [0, 0.96, 0.28];
      if (g.one) { lt = [-0.02, -0.05, -0.02]; lf = [0.55, 0.1, -0.83]; lp = [0.8, 0.3, 0.5]; }
      const world = (v) => add(gp, qrot(gq, v));
      let L = world(lt), LF = nrm(qrot(gq, lf)), LP = nrm(qrot(gq, lp));
      if (r1) { const mg = world([-0.02, (g.mag?.[1] ?? 0) - 0.09, g.mag?.[0] ?? -0.1]), belt = [0.16, sh[1] - 0.5, 0.12], a = rl < 0.2 ? rl / 0.2 : 1, b = rl < 0.2 ? 0 : rl < 0.45 ? (rl - 0.2) / 0.25 : rl < 0.7 ? 1 - (rl - 0.45) / 0.25 : 0, c = rl > 0.8 ? (rl - 0.8) / 0.2 : 0; L = mix(mix(mix(L, mg, a), belt, b), L, c); }
      if (s.pump) L = add(L, F, -0.09 * Math.sin(clamp(s.pump, 0, 1) * Math.PI));
      this.reach('l', add(add(L, LF, -R.arm.l.palm), LP, -0.03), LF, LP, [0.7, -1, 0.1], hold);
      this.gunQ = gq; this.gunP = gp;
    } else if (w.glide > 0.05 && s.mode === 'glide') {
      // hanging in the harness: hands on the toggles, legs together and trailing behind every swing
      const t = this.idle, sw = Math.sin(t * 1.5) * 0.03, dr = clamp(sp0 * 0.016, 0, 0.26), h = P(1);
      for (const [k, m] of [['l', 1], ['r', -1]]) {
        const pull = clamp(-(s.bank || 0) * m, 0, 1) * 0.30;
        this.reach(k, [m * 0.385, R.shoulder[1] + 0.40 - pull, 0.10], [m * -0.15, 0.95, 0.25], [0, 0.2, 1], [m * 0.9, -0.5, -0.35], w.glide);
        this.reach(`leg_${k}`, [h[0] + m * 0.10 + sw, h[1] - 0.80 + (m > 0 ? 0.03 : 0), h[2] + 0.10 - dr + sw * m], [m * 0.12, -0.62, 0.72], [0, 0.75, 0.6], [m * 0.15, 0.1, 1], w.glide);
      }
    } else if (w.dive > 0.05 && s.mode === 'dive') {
      // free fall: a flat arch with bent arms and legs, or a head-first dart when looking down
      const t = this.idle, f = s.dart || 0, h = P(1), Y = R.shoulder[1], wb = (a, b) => Math.sin(t * a + b) * 0.022 + Math.sin(t * a * 2.7 + b * 2) * 0.010;
      for (const [k, m] of [['l', 1], ['r', -1]]) {
        const open = [m * (0.60 + wb(5, m)), Y + 0.24 + wb(4.1, m * 2), -0.10 + wb(6.3, m)], shut = [m * 0.36, h[1] - 0.02, -0.16 + wb(7, m)];
        this.reach(k, mix(open, shut, f), nrm(mix([m * 0.25, 0.95, 0.05], [m * 0.1, -1, -0.12], f)), nrm(mix([0, -0.1, 1], [-m, 0, 0.2], f)), mix([m * 0.8, -0.9, -0.3], [m, 0.2, -0.6], f), w.dive);
        const lo = [h[0] + m * (0.30 + wb(5.2, m)), h[1] - 0.60, h[2] - 0.40 + wb(4.7, m * 3)], ls = [h[0] + m * 0.10, h[1] - 0.80, h[2] - 0.16 + wb(6, m)];
        this.reach(`leg_${k}`, mix(lo, ls, f), nrm(mix([m * 0.2, -0.35, -0.9], [0, -0.95, -0.2], f)), nrm([0, -0.9, 0.35]), [m * 0.35, -0.2, 1], w.dive);
      }
    } else if (w.sit > 0.5) {
      // everything is measured from the hips, which rest exactly on the seat
      const h = P(1), S = s.seat || { foot: [-0.2, 0.6], rec: 0.15, wheel: 0.5 }, st = -(s.steer || 0) * 0.7;
      for (let i = 0; i < NB; i++) { wp[i * 3] -= h[0]; wp[i * 3 + 1] -= h[1]; wp[i * 3 + 2] -= h[2]; }
      const bars = S.bars, X = bars || 0.17, wy = bars ? 0.16 : P(n.upperarm_l)[1] - 0.20;
      for (const [k, m] of [['l', 1], ['r', -1]]) {
        const x = m * X;
        this.reach(k, bars ? [x, wy, S.wheel - st * m * 0.12] : [Math.cos(st) * x, wy + Math.sin(st) * x, S.wheel], bars ? [m * -0.35, -0.1, 0.93] : [0, 0.35, 0.93], bars ? [0, -1, -0.1] : [-x * 5, -0.3, 0], [m * 0.85, -1, 0], 1);
        this.reach(`leg_${k}`, [m * (S.wide || 0.13), S.foot[0], S.foot[1] - (m < 0 && !S.wide ? 0.05 : 0)], [m * 0.1, S.wide ? -0.1 : 0.35, 0.93], [0, 0.95, S.wide ? 0 : -0.35], [m * (S.wide ? 0.7 : 0.12), 0.9, 0.5], 1);
      }
    }
    if (s.item) { // pickaxe, medicine: carried in the right hand
      const a = R.arm.r, h = qmul(W(a.h), qinv(a.qh)), f = qrot(h, [1, 0, 0]), p = qrot(h, [0, 1, 0]), t = qrot(h, [0, 0, 1]), g = add(add(P(a.h), f, a.palm), p, 0.03);
      this.gunQ = qmul(basis([-f[0], -f[1], -f[2]], t), qinv(basis([0, 0, 1], [0, 1, 0]))); this.gunP = g;
    }
  }

  // two-bone reach: hand s to point t, fingers along f, palm facing p, elbow pushed toward pole
  reach(s, t, f, p, pole, k) {
    const a = this.rig.arm[s], wp = this.wp, wq = this.wq, S = [wp[a.u * 3], wp[a.u * 3 + 1], wp[a.u * 3 + 2]], H0 = [wp[a.h * 3], wp[a.h * 3 + 1], wp[a.h * 3 + 2]];
    if (k < 0.99) t = mix(H0, t, k);
    let v = add(t, S, -1), L = Math.hypot(...v);
    const mx = (a.a + a.b) * 0.995;
    if (L > mx) { v = v.map((x) => (x * mx) / L); L = mx; t = add(S, v); }
    if (L < 0.12) L = 0.12;
    const dir = nrm(v), c = clamp((a.a * a.a + L * L - a.b * a.b) / (2 * a.a * L), -1, 1), e = add(pole, dir, -dot(pole, dir)), h = a.a * Math.sqrt(1 - c * c), E = add(add(S, dir, a.a * c), nrm(e), h), up = add(E, S, -1), lo = add(t, E, -1), nn = cross(up, lo), set = (i, q) => { wq[i * 4] = q[0]; wq[i * 4 + 1] = q[1]; wq[i * 4 + 2] = q[2]; wq[i * 4 + 3] = q[3]; };
    const old = [wq[a.h * 4], wq[a.h * 4 + 1], wq[a.h * 4 + 2], wq[a.h * 4 + 3]];
    set(a.u, qmul(basis(up, nn), a.qu)); set(a.f, qmul(basis(lo, nn), a.qf)); wp.set(E, a.f * 3); wp.set(t, a.h * 3);
    const hq = qmul(basis(f, p), a.qh);
    set(a.h, k < 0.99 ? slerp(old, hq, k) : hq);
    this.rig.fk(this.q, this.hip, wq, wp, a.h + 1, a.h + (a.kids || 16));
  }

  // writes the skinning matrices, already in world space
  write(out, row, M) {
    const R = this.rig, e = M.elements;
    let o = row * NB * 12;
    for (let i = 0; i < NB; i++) {
      // bone rotation relative to the bind pose, about the bind position
      const a = [this.wq[i * 4], this.wq[i * 4 + 1], this.wq[i * 4 + 2], this.wq[i * 4 + 3]], b = [-R.wq[i * 4], -R.wq[i * 4 + 1], -R.wq[i * 4 + 2], R.wq[i * 4 + 3]], [x, y, z, w] = qmul(a, b);
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y + w * z), m2 = 2 * (x * z - w * y), m4 = 2 * (x * y - w * z), m5 = 1 - 2 * (x * x + z * z), m6 = 2 * (y * z + w * x), m8 = 2 * (x * z + w * y), m9 = 2 * (y * z - w * x), m10 = 1 - 2 * (x * x + y * y), bx = R.wp[i * 3], by = R.wp[i * 3 + 1], bz = R.wp[i * 3 + 2];
      const tx = this.wp[i * 3] - (m0 * bx + m4 * by + m8 * bz), ty = this.wp[i * 3 + 1] - (m1 * bx + m5 * by + m9 * bz), tz = this.wp[i * 3 + 2] - (m2 * bx + m6 * by + m10 * bz);
      for (let r = 0; r < 3; r++) { const a0 = e[r], a1 = e[4 + r], a2 = e[8 + r]; out[o++] = a0 * m0 + a1 * m1 + a2 * m2; out[o++] = a0 * m4 + a1 * m5 + a2 * m6; out[o++] = a0 * m8 + a1 * m9 + a2 * m10; out[o++] = a0 * tx + a1 * ty + a2 * tz + e[12 + r]; }
    }
  }

  // world matrix of the thing in the hands
  hand(M, out = this.held) { if (!this.gunQ) return null; const q = Body._q ||= new THREE.Quaternion(), p = Body._p ||= new THREE.Vector3(), s = Body._s ||= new THREE.Vector3(1.14, 1.14, 1.14); out.compose(p.set(...this.gunP), q.set(...this.gunQ), s); return out.premultiply(M); }
}
Body.rigs = {};

export class People {
  constructor(gfx) {
    this.gfx = gfx;
    this.data = new Float32Array(ROWS * NB * 12);
    const t = (this.tex = new THREE.DataTexture(this.data, NB * 3, ROWS, THREE.RGBAFormat, THREE.FloatType));
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    const U = { uBones: { value: t }, uCC: { value: A.tex.cc }, uCN: { value: A.tex.cn } };
    this.mat = material('char', {}, U, { side: THREE.DoubleSide });
    this.dep = depthMaterial('char', {}, U, { side: THREE.DoubleSide });
    this.pools = A.chars.map((c) => c.lod.map((g) => new Pool(gfx, g, this.mat, null, 4, { skin: true })));
    this.shadowPools = A.chars.map((c) => new Pool(gfx, c.lod[1], null, this.dep, 4, { skin: true }));
    this.row = 0;
  }

  begin() { this.row = 0; for (const p of this.pools) for (const q of p) q.begin(); for (const q of this.shadowPools) q.begin(); }

  // draws one body; dist picks the detail level, visible false keeps only its shadow
  draw(body, outfit, M, dist, { flash = 0, amb = 1, visible = true, shadow = true } = {}) {
    if (this.row >= ROWS) return;
    const r = this.row++, i = [r, outfit, flash, amb];
    body.write(this.data, r, M);
    if (visible) this.pools[outfit][dist < 14 ? 0 : dist < 55 ? 1 : 2].add(i);
    if (shadow && dist < 70) this.shadowPools[outfit].add(i);
  }

  end() {
    this.tex.needsUpdate = this.row > 0;
    for (const p of this.pools) for (const q of p) { q.end(false); }
    for (const q of this.shadowPools) q.end();
  }
}
