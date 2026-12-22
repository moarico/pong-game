// Shape and handling numbers of a car in the physics world.
import * as THREE from 'three';
import { CAR } from '../config.js';

export const HB = CAR.hitboxHalf;

export const HO = CAR.hitboxOffset;

// Box inertia of the hitbox (local axes: x = left, y = up, z = forward).
export const INV_I = new THREE.Vector3(
  12 / (CAR.mass * ((2 * HB.y) ** 2 + (2 * HB.z) ** 2)),
  12 / (CAR.mass * ((2 * HB.x) ** 2 + (2 * HB.z) ** 2)),
  12 / (CAR.mass * ((2 * HB.x) ** 2 + (2 * HB.y) ** 2)),
);

// Hitbox sample points used for body-vs-arena collision.
export const BODY_POINTS = [];
for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
  BODY_POINTS.push(new THREE.Vector3(HO.x + sx * HB.x, HO.y + sy * HB.y, HO.z + sz * HB.z));
}
BODY_POINTS.push(
  new THREE.Vector3(HO.x, HO.y + HB.y, HO.z),
  new THREE.Vector3(HO.x, HO.y - HB.y, HO.z),
  new THREE.Vector3(HO.x + HB.x, HO.y, HO.z),
  new THREE.Vector3(HO.x - HB.x, HO.y, HO.z),
  new THREE.Vector3(HO.x, HO.y, HO.z + HB.z),
  new THREE.Vector3(HO.x, HO.y, HO.z - HB.z),
);

export function throttleAccel(speed) {
  if (speed < 1400) return 1600 - (1440 * speed) / 1400;
  if (speed < 1410) return 160 * (1 - (speed - 1400) / 10);
  return 0;
}

// Max turning curvature (1/uu) at a given forward speed.
const CURV = [[0, 0.0069], [500, 0.00398], [1000, 0.00235], [1500, 0.001375], [1750, 0.0011], [2500, 0.00088]];

export function curvature(speed) {
  speed = Math.abs(speed);
  for (let i = 1; i < CURV.length; i++) {
    if (speed <= CURV[i][0]) {
      const a = CURV[i - 1], b = CURV[i];
      const t = (speed - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return CURV[CURV.length - 1][1];
}
