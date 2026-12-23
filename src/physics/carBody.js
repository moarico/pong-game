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
