// Snow Day puck: a real rigid cylinder that slides on ice, tips onto its edge, spins and
// bounces off the boards.
import * as THREE from 'three';
import { BALL, GRAVITY, RULES, ARENA } from '../config.js';
import { arenaDist, arenaNormal } from '../arena.js';

const PR = BALL.puckR, PH = BALL.puckH;
const BOUND = Math.hypot(PR, PH);
// inverse inertia per unit mass, about the axis and across it
const INV_A = 2 / (PR * PR), INV_P = 12 / (3 * PR * PR + 4 * PH * PH);

const _ax = new THREE.Vector3(), _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
const _r = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();

// multiply v by the inverse inertia (per unit mass) of a puck whose axis is `ax`
export function puckInvInertia(ax, v) {
  const a = v.dot(ax);
  return v.multiplyScalar(INV_P).addScaledVector(ax, a * (INV_A - INV_P));
}

// apply a velocity impulse (impulse / mass) dv at offset r from the centre
export function puckImpulse(st, ax, r, dv) {
  st.vel.add(dv);
  st.angVel.add(puckInvInertia(ax, _c.crossVectors(r, dv)));
}

export function stepPuck(st, dt, force) {
  st.vel.y -= GRAVITY * dt;
  if (force) force(st, dt);
  st.vel.multiplyScalar(1 - 0.02 * dt);
  st.angVel.multiplyScalar(1 - 0.35 * dt);
  const sp = st.vel.length();
  if (sp > RULES.ballMax) st.vel.multiplyScalar(RULES.ballMax / sp);
  const w = st.angVel.length();
  if (w > 9) st.angVel.multiplyScalar(9 / w);
  st.pos.addScaledVector(st.vel, dt);
  if (w > 1e-4) st.quat.premultiply(_q.setFromAxisAngle(_t.copy(st.angVel).divideScalar(w), Math.min(w, 9) * dt)).normalize();
  if (arenaDist(st.pos.x, st.pos.y, st.pos.z) >= BOUND) return 0;

  let impact = 0;
  _ax.set(0, 1, 0).applyQuaternion(st.quat);
  arenaNormal(st.pos.x, st.pos.y, st.pos.z, _n);
  const cap = _n.dot(_ax) > 0 ? -1 : 1; // the face turned toward the surface
  _e1.copy(_n).addScaledVector(_ax, -_n.dot(_ax));
  if (_e1.lengthSq() < 1e-4) _e1.set(1, 0, 0).applyQuaternion(st.quat); else _e1.normalize();
  _e2.crossVectors(_ax, _e1);
  // eight points round the rim, the first straight toward the surface, plus the far rim's nearest
  let pen = 0;
  const nx = _n.x, ny = _n.y, nz = _n.z;
  for (let i = 0; i < 9; i++) {
    const a = i === 8 ? Math.PI : Math.PI + i * (Math.PI / 4);
    _r.copy(_e1).multiplyScalar(Math.cos(a) * PR).addScaledVector(_e2, Math.sin(a) * PR).addScaledVector(_ax, (i === 8 ? -cap : cap) * PH);
    const px = st.pos.x + _r.x, py = st.pos.y + _r.y, pz = st.pos.z + _r.z;
    const d = arenaDist(px, py, pz);
    if (d >= 0) continue;
    arenaNormal(px, py, pz, _n);
    pen = Math.max(pen, -d);
    _v.crossVectors(st.angVel, _r).add(st.vel);
    const vn = _v.dot(_n);
    if (vn >= 0) continue;
    puckInvInertia(_ax, _c.crossVectors(_r, _n));
    const k = 1 + _t.crossVectors(_c, _r).dot(_n);
    const e = vn > -90 ? 0 : (_n.y > 0.7 ? 0.45 : 0.85) * RULES.bounce;
    const j = (-(1 + e) * vn) / k;
    _t.copy(_n).multiplyScalar(j);
    puckImpulse(st, _ax, _r, _t);
    // ice barely grips
    _v.crossVectors(st.angVel, _r).add(st.vel).addScaledVector(_n, -_v.dot(_n));
    const tl = _v.length();
    if (tl > 1) puckImpulse(st, _ax, _r, _t.copy(_v).multiplyScalar(-Math.min(0.045 * j, tl * 0.3) / tl));
    impact = Math.max(impact, -vn);
  }
  if (pen > 0) {
    arenaNormal(st.pos.x, st.pos.y, st.pos.z, _n);
    if (!Number.isFinite(_n.x)) _n.set(nx, ny, nz);
    st.pos.addScaledVector(_n, pen * 0.8);
    // settle flat instead of wobbling on its rim for ever
    const up = Math.abs(_ax.y);
    if (_n.y > 0.7) {
      _t.crossVectors(_ax, _r.set(0, Math.sign(_ax.y) || 1, 0)).multiplyScalar(dt * (up > 0.35 ? 26 : 60));
      st.angVel.add(_t);
      const wy = st.angVel.y;
      st.angVel.multiplyScalar(1 - Math.min(1, dt * (up > 0.35 ? 5 : 1))); st.angVel.y = wy;
    }
  }
  st.pos.y = Math.max(PH * 0.9, Math.min(ARENA.height, st.pos.y));
  return impact;
}

// closest point of a slightly shrunken puck to p, both in world space
export function closestOnPuck(pos, quat, margin, p, out) {
  _ax.set(0, 1, 0).applyQuaternion(quat);
  out.copy(p).sub(pos);
  const h = out.dot(_ax);
  out.addScaledVector(_ax, -h);
  const l = out.length(), R = PR - margin, H = PH - margin;
  if (l > R) out.multiplyScalar(R / l);
  return out.addScaledVector(_ax, Math.max(-H, Math.min(H, h))).add(pos);
}
