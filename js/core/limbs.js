// Steps, foot planting, aiming and reaching: bends arms and legs to meet a target.
import { clamp } from './util.js';
import { NB, qm, ax, qmul, slerp, qrot, add, mix, nrm, qinv, basis, dot, cross } from './bones.js';

// ---------- running ----------
// Metres covered by one full cycle (two steps), from measured human gait: quicker, shorter steps than a bounding clip.
export const strideAt = (v) => 0.75 + 0.62 * v - 0.028 * v * v, FEET = [0.03, 0.53], LEGS = [['leg_l', 1, 0.03], ['leg_r', -1, 0.53]];

const ease = (t) => t * t * (3 - 2 * t), key = (K, u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = clamp((u - a[0]) / (b[0] - a[0]), 0, 1), p = K[i - 1] || a, n = K[i + 2] || b, h = b[0] - a[0], o = []; for (let j = 1; j < a.length; j++) { const m0 = i ? ((b[j] - p[j]) / (b[0] - p[0])) * h : (b[j] - a[j]), m1 = K[i + 2] ? ((n[j] - a[j]) / (n[0] - a[0])) * h : (b[j] - a[j]), t2 = t * t, t3 = t2 * t; o.push((2 * t3 - 3 * t2 + 1) * a[j] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[j] + (t3 - t2) * m1); } return o; };

export const Limbs = {
  solve(s) {
    const sp0 = Math.hypot(s.vx || 0, s.vz || 0), R = this.rig, w = this.w, q = this.q, d = this.d, n = R.id, wq = this.wq, wp = this.wp;
    for (let i = 0; i < NB; i++) qm(q, i * 4, R.Q, i * 4, d, i * 4);
    const alive = s.mode !== 'dead' && s.mode !== 'dance', hy = alive ? this.hipYaw : 0, pitch = alive ? clamp(s.pitch, -1.2, 1.2) : 0, hold = w.hold, chest = hold * (0.18 + w.aim * 0.28) * (s.gun?.one ? 0.4 : 1), acts = alive && s.mode === 'ground' ? 1 : hold;
    const lean = -this.lean;
    if (hy) { const y = ax(0, 1, 0, hy); q.set(qmul(y, [q[0], q[1], q[2], q[3]]), 0); }
    const tw = ax(0, 1, 0, -hy / 3 - chest / 3), rec = s.mode === 'car' ? (s.seat?.rec ?? 0.15) / 3 : 0, bend = ax(1, 0, 0, -pitch * 0.24 * acts + this.flinch * 0.12 + (s.mode === 'ground' ? clamp(w.speed / 7.7, 0, 1) * -0.04 * (this.back || 1) + (this.push || 0) * 0.075 : 0) - rec + w.dive * -0.10), roll = ax(0, 0, 1, lean / 3);
    R.hook = (i) => {
      if (i === n.spine_01 || i === n.spine_02 || i === n.spine_03) { const a = qmul(qmul(bend, qmul(roll, tw)), [wq[i * 4], wq[i * 4 + 1], wq[i * 4 + 2], wq[i * 4 + 3]]); wq.set(a, i * 4); } else if (i === n.Head && alive) {
        const look = qmul(qmul(ax(1, 0, 0, -pitch * 0.75), ax(0, 0, 1, hold * w.aim * 0.10)), [R.wq[i * 4], R.wq[i * 4 + 1], R.wq[i * 4 + 2], R.wq[i * 4 + 3]]), a = [wq[i * 4], wq[i * 4 + 1], wq[i * 4 + 2], wq[i * 4 + 3]]; wq.set(slerp(a, look, s.act ? 0.35 : s.mode === 'car' ? 0.4 : 0.8), i * 4);
      }
    };
    R.fk(q, this.hip, wq, wp);
    R.hook = null;
    if (alive && s.mode === 'ground' && !s.slide) this.gait(s);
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
      let lt = [-0.005, g.fore[1] * 1.12 - 0.028, g.fore[0] * 1.12], lf = [0.72, 0.16, -0.68], lp = [0, 0.96, 0.28];
      if (g.one) { lt = [-0.02, -0.05, -0.02]; lf = [0.55, 0.1, -0.83]; lp = [0.8, 0.3, 0.5]; }
      const world = (v) => add(gp, qrot(gq, v));
      { const S1 = P(R.arm.l.u), m = (R.arm.l.a + R.arm.l.b) * 0.97; for (let i = 0; i < 9 && Math.hypot(...add(add(world(lt), nrm(qrot(gq, lf)), -R.arm.l.palm), S1, -1)) > m; i++) lt[2] *= 0.88; } // short arms hold the barrel further back
      let L = world(lt), LF = nrm(qrot(gq, lf)), LP = nrm(qrot(gq, lp));
      if (r1) { const mg = world([-0.02, (g.mag?.[1] ?? 0) * 1.12 - 0.09, (g.mag?.[0] ?? -0.1) * 1.12]), belt = [0.16, sh[1] - 0.5, 0.12], a = rl < 0.2 ? rl / 0.2 : 1, b = rl < 0.2 ? 0 : rl < 0.45 ? (rl - 0.2) / 0.25 : rl < 0.7 ? 1 - (rl - 0.45) / 0.25 : 0, c = rl > 0.8 ? (rl - 0.8) / 0.2 : 0; L = mix(mix(mix(L, mg, a), belt, b), L, c); }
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
  },

  // Puts the feet where a runner's feet go: planted and still on the ground while they carry weight, then folded up
  // behind and swung through. The hips dip as each foot takes the load and rise as it pushes off.
  gait(s) {
    const w = this.w, v = w.speed, k = clamp((v - 0.5) / 0.9, 0, 1) * (1 - w.slide) * (1 - w.air);
    if (k < 0.02) return;
    const R = this.rig, wp = this.wp, I = R.id, run = clamp((v - 2.2) / 3.2, 0, 1), fast = clamp((v - 5) / 2.7, 0, 1), cr = w.crouch, D = 0.62 - run * 0.27 - fast * 0.07, L = D * this.stride, hy = this.hipYaw, sn = Math.sin(hy), cs = Math.cos(hy);
    // hips
    const h0 = wp[I.pelvis * 3 + 1], ph = this.phase - FEET[0], bob = Math.cos((ph - D / 2) * 4 * Math.PI), want = 0.925 - run * 0.05 - fast * 0.025 - cr * 0.30 - Math.min(0.10, Math.hypot(s.gx || 0, s.gz || 0) * 0.22) - bob * (0.012 + run * 0.026), dy = (want - h0) * k;
    for (let i = 1; i < NB; i++) wp[i * 3 + 1] += dy;
    const up = run * (1 - cr * 0.5), heel = 0.16 + up * 0.36 + fast * 0.12, kick = -0.10 - up * 0.36, lift = 0.12 + up * 0.20 + fast * 0.07;
    for (const [n, m, c] of LEGS) {
      const u = (ph - (c - FEET[0]) + 2) % 1;
      let f, y, a; // forward, height of the ankle, pitch of the sole (down at the toes is negative)
      const front = L * (0.46 - fast * 0.05), back = front - L;
      if (u < D) { // carrying weight: the foot moves back exactly as fast as the body moves on
        const t = u / D, r = clamp((t - 0.5) / 0.5, 0, 1), e = ease(r);
        f = front - L * t; y = 0.085 + e * (0.075 + run * 0.045); a = (1 - ease(clamp(t / 0.22, 0, 1))) * (0.28 - run * 0.16) - e * (0.75 + run * 0.15); f += e * 0.045;
      } else {
        const t = (u - D) / (1 - D);
        [f, y, a] = key([[-0.12, back + 0.07, 0.10, -0.5], [0, back + 0.045, 0.16 + run * 0.045, -0.75 - run * 0.15], [0.30, back * (0.80 - run * 0.12) + kick * 0.2, heel, -0.95 - run * 0.55], [0.58, front * 0.22, heel * 0.62 + lift * 0.4, -0.55 - run * 0.25], [0.82, front * 1.08, lift * 0.82 + 0.02, 0.05], [1, front, 0.085, 0.28 - run * 0.16], [1.1, front - L * 0.08, 0.085, 0.15]], t);
        y = Math.max(y, 0.085);
      }
      const gx = s.gx || 0, gz = s.gz || 0; // uphill and downhill
      const x = m * (0.105 - run * 0.045), tx = x * cs + f * sn, tz = f * cs - x * sn, ca = Math.cos(a), sa = Math.sin(a);
      this.reach(n, [tx + wp[I.pelvis * 3] * 0.6, y + clamp(tx * gx + tz * gz, -0.3, 0.3), tz + wp[I.pelvis * 3 + 2] * 0.5], [(sn + m * 0.08 * cs) * ca, sa - 0.42 * ca, (cs - m * 0.08 * sn) * ca], [-sn * sa, ca, 0.42 * ca - cs * sa], [sn + m * 0.12 * cs, 0.12, cs - m * 0.12 * sn], k);
    }
  },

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
  },
};
