import * as THREE from 'three';
import { BALL, BALL_R, GRAVITY, RULES, ARENA } from '../config.js';
import { stepPuck } from './puck.js';
import { arenaDist, arenaNormal } from '../arena.js';

const _n = new THREE.Vector3();
const _vPerp = new THREE.Vector3();
const _vPara = new THREE.Vector3();
const _spin = new THREE.Vector3();
const _s = new THREE.Vector3();
const _tmp = new THREE.Vector3();

// Ball bounce model after "Rocket Science" (chip): restitution on the normal
// component, spin-aware friction on the tangential component.
const MU = BALL.friction;
const Y_RATIO = 2.0;
const SPIN_A = 0.0003;

// Advances a plain ball state {pos, vel, angVel} by dt. Returns the impact
// speed of the strongest bounce this step (0 when nothing was hit).
export function stepBallState(st, dt, force) {
  if (RULES.puck) return stepPuck(st, dt, force);
  const R = BALL_R;
  st.vel.y -= GRAVITY * dt;
  if (force) force(st, dt); // game-mode forces (Heatseeker homing)
  st.vel.multiplyScalar(1 - BALL.drag * dt);
  const sp = st.vel.length();
  if (sp > RULES.ballMax) st.vel.multiplyScalar(RULES.ballMax / sp);
  st.pos.addScaledVector(st.vel, dt);

  let impact = 0;
  for (let iter = 0; iter < 2; iter++) {
    const d = arenaDist(st.pos.x, st.pos.y, st.pos.z);
    if (d >= R) break;
    arenaNormal(st.pos.x, st.pos.y, st.pos.z, _n);
    st.pos.addScaledVector(_n, R - d);
    const vn = st.vel.dot(_n);
    if (vn < 0) {
      _vPerp.copy(_n).multiplyScalar(vn);
      _vPara.copy(st.vel).sub(_vPerp);
      _spin.crossVectors(_n, st.angVel).multiplyScalar(R);
      _s.copy(_vPara).add(_spin);
      const sLen = Math.max(_s.length(), 1e-4);
      const ratio = -vn / sLen;
      const restitution = -vn < 40 ? 0 : RULES.bounce;
      const dvPara = _tmp.copy(_s).multiplyScalar(-Math.min(1, Y_RATIO * ratio) * MU);
      st.vel.addScaledVector(_vPerp, -(1 + restitution));
      st.vel.add(dvPara);
      st.angVel.add(_spin.crossVectors(dvPara, _n).multiplyScalar(SPIN_A * R));
      impact = Math.max(impact, -vn);
    }
  }

  // rolling: gently pull spin toward the rolling speed while on the floor
  const w = st.angVel.length();
  if (w > BALL.maxSpin) st.angVel.multiplyScalar(BALL.maxSpin / w);
  return impact;
}

// height of the ball's centre when it lies on the floor
export const restY = () => (RULES.puck ? BALL.puckH : BALL_R);

export class Ball {
  constructor() {
    this.pos = new THREE.Vector3(0, restY(), 0);
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.prevPos = this.pos.clone();
    this.prevQuat = this.quat.clone();
    this.lastTouch = null;
    this.prevTouch = null;
    this.lastTouchTime = -10;
    this.frozen = false;
    this.force = null; // optional (state, dt) => void applied every step and in predictions
    this.iceTimer = 0;
    this.attachedTo = null;
  }

  reset() {
    this.pos.set(0, restY(), 0);
    if (RULES.puck) this.quat.identity();
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.lastTouch = null;
    this.prevTouch = null;
    this.frozen = true;
    this.iceTimer = 0;
    this.attachedTo = null;
  }

  step(dt) {
    if (this.attachedTo) return 0; // carried on spikes; the mode moved it already
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    if (this.frozen) return 0;
    if (this.iceTimer > 0) {
      // Rumble freezer: the ball hangs in place until touched or thawed
      this.iceTimer -= dt;
      this.vel.set(0, 0, 0);
      this.angVel.multiplyScalar(0.95);
      return 0;
    }
    const impact = stepBallState(this, dt, this.force);
    if (RULES.puck) return impact; // the puck turns as part of its physics
    // visual spin
    const w = this.angVel.length();
    if (w > 1e-4) {
      _tmp.copy(this.angVel).divideScalar(w);
      _q.setFromAxisAngle(_tmp, w * dt);
      this.quat.premultiply(_q).normalize();
    }
    return impact;
  }

  // Which goal the ball is fully inside: 0 = blue's goal, 1 = orange's goal, -1 none.
  goalState() {
    const R = BALL_R;
    if (Math.abs(this.pos.x) < ARENA.goalHalfW && this.pos.y < ARENA.goalH) {
      if (this.pos.z > ARENA.halfZ + R) return 1;
      if (this.pos.z < -ARENA.halfZ - R) return 0;
    }
    return -1;
  }
}

const _q = new THREE.Quaternion();

// Predicts the ball path; fills `out` with {t, pos, vel} slices.
export function predictBall(ball, seconds, dt, out) {
  const st = {
    pos: ball.pos.clone(),
    vel: ball.vel.clone(),
    angVel: ball.angVel.clone(),
    quat: ball.quat.clone(),
  };
  const n = Math.round(seconds / dt);
  out.length = 0;
  if (ball.attachedTo) {
    // carried: assume the carrier keeps going for a moment
    for (let i = 0; i <= n; i++) {
      const t = Math.min(0.9, i * dt), p = st.pos.clone().addScaledVector(st.vel, t);
      p.x = Math.max(-ARENA.halfX + 150, Math.min(ARENA.halfX - 150, p.x));
      p.z = Math.max(-ARENA.halfZ - 400, Math.min(ARENA.halfZ + 400, p.z));
      p.y = Math.max(BALL_R, p.y);
      out.push({ t: i * dt, pos: p, vel: st.vel.clone() });
    }
    return out;
  }
  if (ball.frozen || ball.iceTimer > 0) {
    for (let i = 0; i <= n; i++) out.push({ t: i * dt, pos: st.pos.clone(), vel: ball.frozen ? new THREE.Vector3() : st.vel.clone() });
    return out;
  }
  for (let i = 0; i <= n; i++) {
    out.push({ t: i * dt, pos: st.pos.clone(), vel: st.vel.clone() });
    stepBallState(st, dt, ball.force);
  }
  return out;
}
