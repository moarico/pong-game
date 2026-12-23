// How long jumps and drives take, for planning a hit.
import { ARENA, CAR, GRAVITY } from '../config.js';

export const DIFFICULTY = {
  rookie: { lob: { chance: 0.4, error: 560 }, itemDelay: 2.5, replan: 0.32, aimError: 650, boost: 0.35, dodge: false, kickoffFlip: false, jumpReach: 200, aerial: false, maxSpeed: 1900, wrongSideCare: 0.4 },
  pro: { lob: { chance: 0.65, error: 400 }, itemDelay: 1.0, replan: 0.14, aimError: 260, boost: 0.85, dodge: true, kickoffFlip: true, jumpReach: 420, aerial: false, maxSpeed: 2300, wrongSideCare: 0.8 },
  allstar: { lob: { chance: 0.85, error: 270 }, itemDelay: 0.4, replan: 0.05, aimError: 90, boost: 1, dodge: true, kickoffFlip: true, jumpReach: 1300, aerial: true, maxSpeed: 2300, wrongSideCare: 1 },
};

export const HZ = ARENA.halfZ;

export const GW = ARENA.goalHalfW;

// time for a held single jump to raise the car by dh (or Infinity)
export function jumpTime(dh) {
  if (dh <= 0) return 0;
  const a = (CAR.jumpHoldAccel - GRAVITY) / 2;
  if (dh <= 74.6) return (-CAR.jumpImpulse + Math.sqrt(CAR.jumpImpulse ** 2 + 4 * a * dh)) / (2 * a);
  const v = 453.3, h0 = 74.6;
  const disc = v * v - 4 * 325 * (dh - h0);
  if (disc < 0) return Infinity;
  return 0.2 + (v - Math.sqrt(disc)) / 650;
}

export function doubleJumpTime(dh) {
  if (dh <= 96) return jumpTime(dh);
  const v = 712, h0 = 96;
  const disc = v * v - 4 * 325 * (dh - h0);
  if (disc < 0) return Infinity;
  return 0.25 + (v - Math.sqrt(disc)) / 650;
}

const CURV = [[0, 0.0069], [500, 0.00398], [1000, 0.00235], [1500, 0.001375], [1750, 0.0011], [2500, 0.00088]];

export function curvature(speed) {
  for (let i = 1; i < CURV.length; i++) {
    if (speed <= CURV[i][0]) {
      const a = CURV[i - 1], b = CURV[i];
      return a[1] + ((b[1] - a[1]) * (speed - a[0])) / (b[0] - a[0]);
    }
  }
  return CURV[CURV.length - 1][1];
}

export function travelTime(dist, v0, vmax, accel) {
  v0 = Math.max(0, Math.min(v0, vmax));
  const tAcc = (vmax - v0) / accel;
  const dAcc = ((v0 + vmax) / 2) * tAcc;
  if (dist <= dAcc) return (-v0 + Math.sqrt(v0 * v0 + 2 * accel * dist)) / accel;
  return tAcc + (dist - dAcc) / vmax;
}
