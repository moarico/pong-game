// The basketball court: a rim, net and backboard at each end, and what counts as a goal.
import * as THREE from 'three';
import { ARENA, BALL_R, GRAVITY, RULES } from '../config.js';

// uu; the hoop at +z belongs to orange
export const HOOP = { y: 620, r: 340, tube: 16, z: ARENA.halfZ - 500, net: 250, netR: 270, boardZ: ARENA.halfZ - 130, boardW: 560, board0: 560, board1: 1180 };

const _n = new THREE.Vector3();

// Which goal a ball at p is in: 0 = blue's, 1 = orange's, -1 = neither.
export function goalAt(p) {
  if (RULES.hoops) {
    const s = p.z > 0 ? 1 : -1;
    if (p.y > HOOP.y - 40 || p.y < HOOP.y - HOOP.net) return -1;
    return Math.hypot(p.x, p.z - s * HOOP.z) < HOOP.r - BALL_R * 0.35 ? (s > 0 ? 1 : 0) : -1;
  }
  if (Math.abs(p.x) < ARENA.goalHalfW && p.y < ARENA.goalH) {
    if (p.z > ARENA.halfZ + BALL_R) return 1;
    if (p.z < -ARENA.halfZ - BALL_R) return 0;
  }
  return -1;
}

function bounce(st, n, pen, e) {
  st.pos.addScaledVector(n, pen);
  const vn = st.vel.dot(n);
  if (vn >= 0) return 0;
  st.vel.addScaledVector(n, -(1 + e) * vn);
  return -vn;
}

// Pushes the ball off the rim, the net and the backboard. `prevY` is its height before this
// step. Returns the hardest impact.
export function hitHoop(st, prevY) {
  const p = st.pos, s = p.z > 0 ? 1 : -1, R = BALL_R;
  if (Math.abs(p.z) < HOOP.z - HOOP.r - R - 40 || p.y > HOOP.board1 + R || p.y < HOOP.y - HOOP.net - R - 40) return 0;
  let hit = 0;
  const dx = p.x, dz = p.z - s * HOOP.z, r = Math.hypot(dx, dz) || 1e-3;
  // backboard
  const bz = s * HOOP.boardZ, cx = Math.max(-HOOP.boardW, Math.min(HOOP.boardW, p.x)), cy = Math.max(HOOP.board0, Math.min(HOOP.board1, p.y));
  const cz = s > 0 ? Math.max(bz, p.z) : Math.min(bz, p.z);
  _n.set(p.x - cx, p.y - cy, p.z - cz);
  let d = _n.length();
  if (d < R) {
    if (d < 1e-3) { _n.set(0, 0, -s); d = -Math.abs(p.z - bz); } else _n.divideScalar(d);
    if (_n.y > 0.5) _n.set(0, 0.55, -s * 0.835); // nothing comes to rest on top of the board
    hit = Math.max(hit, bounce(st, _n, R - d, 0.62));
  }
  // rim
  _n.set(dx - (dx / r) * HOOP.r, p.y - HOOP.y, dz - (dz / r) * HOOP.r);
  d = _n.length();
  if (r > R && d < R + HOOP.tube && d > 1e-3) hit = Math.max(hit, bounce(st, _n.divideScalar(d), R + HOOP.tube - d, 0.55));
  // the net only opens from above
  const y0 = HOOP.y - HOOP.net;
  if (p.y < HOOP.y && goalAt(p) < 0) {
    if (r < HOOP.netR && p.y < y0 && p.y + R > y0) hit = Math.max(hit, bounce(st, _n.set(0, -1, 0), p.y + R - y0, 0.3));
    else if (p.y > y0 && r < HOOP.netR + R && r > HOOP.netR - 60) hit = Math.max(hit, bounce(st, _n.set(dx / r, 0, dz / r), HOOP.netR + R - r, 0.3));
  } else if (p.y < HOOP.y && prevY < y0 && r < HOOP.netR) hit = Math.max(hit, bounce(st, _n.set(0, -1, 0), p.y + R - y0, 0.3));
  return hit;
}

const gauss = () => Math.random() + Math.random() + Math.random() - 1.5;

// Turns a touch already heading for the hoop into a shot at it: a car cannot lift the ball that
// high on its own. Aim help makes it more accurate. car.lob = { chance, error (uu) }.
export function lob(car, ball) {
  const { chance, error } = car.lob, s = car.team === 0 ? 1 : -1, v = ball.vel, p = ball.pos;
  const tx = -p.x, tz = s * HOOP.z - p.z, d = Math.hypot(tx, tz), sp = Math.hypot(v.x, v.z);
  if (d < 500 || d > 4300 || sp < 500 || p.y > HOOP.y || (v.x * tx + v.z * tz) / (d * sp) < 0.8 || Math.random() > chance) return;
  const T = 1.75 + d / 3000 /* high enough to clear the front of the rim */, drag = 1 + 0.0155 * T;
  v.x = ((tx + gauss() * error) / T) * drag; v.z = ((tz + gauss() * error) / T) * drag;
  v.y = ((HOOP.y - 30 - p.y + 0.5 * GRAVITY * T * T) / T) * drag;
}
