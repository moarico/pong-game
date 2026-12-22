// Characters: blends recorded animation clips, then solves the arms so both hands really hold whatever is carried.
import * as THREE from 'three';
import { A } from './assets.js';
import { NB, Rig, qmul } from './bones.js';
import { clamp, wrapAngle } from './util.js';
import { strideAt, FEET, Limbs } from './limbs.js';

const UPPER = (i) => i >= 2 && i <= 44, FINGER = (i) => (i >= 11 && i <= 25) || (i >= 30 && i <= 44);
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
    this.steps = 0; // feet put down so far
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
    go('speed', ground || m === 'swim' ? sp : 0, 14); go('crouch', ground && s.crouch && !s.slide ? 1 : 0, 11); go('air', m === 'air' ? 1 : 0, m === 'air' ? 14 : 18); go('glide', m === 'glide' ? 1 : 0, 9); go('dive', m === 'dive' ? 1 : 0, 6); go('sit', m === 'car' ? 1 : 0, 30); go('swim', m === 'swim' ? 1 : 0, 7); go('slide', ground && s.slide ? 1 : 0, 12);
    go('aim', s.aim ? 1 : 0, 15); go('sprint', s.sprint && ground ? 1 : 0, 9); go('hold', s.gun && !s.act && m !== 'glide' && m !== 'dive' && m !== 'car' && m !== 'swim' ? 1 : 0, s.act ? 30 : 13);
    this.recoil *= Math.exp(-dt * 13);
    this.idle += dt;
    this.flinch = (this.flinch || 0) * Math.exp(-dt * 9);
    // hips follow the direction of travel; running backwards plays the stride in reverse
    let rel = 0, back = 1;
    if (sp > 0.4 && ground) { rel = wrapAngle(Math.atan2(-s.vx, -s.vz) - s.yaw); if (Math.abs(rel) > 1.95) { back = -1; rel = wrapAngle(rel + Math.PI); } }
    this.hipYaw += wrapAngle(rel - this.hipYaw) * Math.min(1, dt * 10);
    // leaning into a start, back against a stop, and into turns
    { const k = Math.min(1, dt * 7), ax0 = dt > 0 ? (s.vx - (this.pvx ?? s.vx)) / dt : 0, az0 = dt > 0 ? (s.vz - (this.pvz ?? s.vz)) / dt : 0, c = Math.cos(s.yaw), n = Math.sin(s.yaw); this.pvx = s.vx; this.pvz = s.vz; const f = ground ? clamp((-ax0 * n - az0 * c) / 30, -1, 1) : 0, l = ground ? clamp((ax0 * c - az0 * n) / 30, -1, 1) : 0; this.push = (this.push || 0) + (f - (this.push || 0)) * k; this.tilt = (this.tilt || 0) + (l - (this.tilt || 0)) * k; }
    const v = w.speed, stride = strideAt(v) * (1 - w.crouch * 0.25), p0 = this.phase;
    this.stride = stride; this.back = back;
    this.phase = (this.phase + (dt * v * back) / stride + 10) % 1;
    if (ground && v > 0.8) for (const c of FEET) { const a = (p0 - c + 1) % 1, b = (this.phase - c + 1) % 1; if (back > 0 ? b < a - 0.5 : b > a + 0.5) this.steps++; }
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
      if (s.act) this.lay(s.act, s.actT, s.actW ?? 1, s.full ? null : sp > 0.6 || !ground || s.upper ? UPPER : null);
      if (w.hold > 0.02 || s.item) this.lay('Pistol_Idle_Loop', 0, 1, FINGER);
    }
    this.solve(s, dt);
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
  hand(M, out = this.held) { if (!this.gunQ) return null; const q = Body._q ||= new THREE.Quaternion(), p = Body._p ||= new THREE.Vector3(), s = Body._s ||= new THREE.Vector3(1.3, 1.3, 1.3); out.compose(p.set(...this.gunP), q.set(...this.gunQ), s); return out.premultiply(M); }
}
Object.assign(Body.prototype, Limbs);

Body.rigs = {};
