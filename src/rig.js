import * as THREE from 'three';
import { smoothstep, clamp } from './meshbuilder.js';

// ---------------------------------------------------------------------------
// The skeleton every figure shares, and how cloth hangs from it: bone lengths,
// the bind pose (standing at the origin, facing +Z, +X on his left) and the skin
// weights of the robe and the hakama.
// ---------------------------------------------------------------------------

export const DIM = {
  HIP_Y: 0.93,
  HIP_X: 0.1,
  HIP_DROP: 0.02,
  THIGH: 0.43,
  SHIN: 0.43,
  ANKLE_H: 0.075,
  HEEL: 0.055,
  BALL: 0.115,
  UPPER_ARM: 0.28,
  FOREARM: 0.25,
  GRIP: 0.072, // wrist to the centre of the fist
  HANDLE: 0.135, // right hand to left hand along a two-handed grip
};

export const REST = [
  ['hips', null, 0, DIM.HIP_Y, 0],
  ['spine', 'hips', 0, 0.085, -0.005],
  ['chest', 'spine', 0, 0.2, 0],
  ['neck', 'chest', 0, 0.25, -0.015],
  ['head', 'neck', 0, 0.08, 0.02],
  ['hat', 'head', 0, 0.16, 0],
  ['tail', 'head', 0, 0.12, -0.09],
  ['clavL', 'chest', 0.03, 0.195, -0.012],
  ['armL', 'clavL', 0.16, -0.01, 0],
  ['foreL', 'armL', 0, -DIM.UPPER_ARM, 0],
  ['handL', 'foreL', 0, -DIM.FOREARM, 0],
  ['clavR', 'chest', -0.03, 0.195, -0.012],
  ['armR', 'clavR', -0.16, -0.01, 0],
  ['foreR', 'armR', 0, -DIM.UPPER_ARM, 0],
  ['handR', 'foreR', 0, -DIM.FOREARM, 0],
  ['thighL', 'hips', DIM.HIP_X, -DIM.HIP_DROP, 0],
  ['shinL', 'thighL', 0, -DIM.THIGH, 0],
  ['footL', 'shinL', 0, -DIM.SHIN, 0],
  ['thighR', 'hips', -DIM.HIP_X, -DIM.HIP_DROP, 0],
  ['shinR', 'thighR', 0, -DIM.THIGH, 0],
  ['footR', 'shinR', 0, -DIM.SHIN, 0],
  ['hakL', 'hips', DIM.HIP_X, -DIM.HIP_DROP, 0],
  ['hakR', 'hips', -DIM.HIP_X, -DIM.HIP_DROP, 0],
  ['saya', 'hips', 0.13, 0.055, 0.105],
  ['sword', null, 0, 0, 0],
];

export const W = (...pairs) => pairs;

// How the scabbard hangs from its bone: mouth at the bone, running back and down.
export const SAYA_EULER = new THREE.Euler(-0.46, -0.38, 0.25, 'YXZ');
export const SAYA_DIR = new THREE.Vector3(0, 0, -1).applyEuler(SAYA_EULER);

export function torsoWeights(p) {
  const y = p.y;
  const hips = 1 - smoothstep(0.99, 1.1, y);
  const chest = smoothstep(1.17, 1.31, y);
  const spine = Math.max(0, 1 - hips - chest);
  const sh = smoothstep(0.1, 0.2, Math.abs(p.x)) * smoothstep(1.3, 1.41, y);
  const neck = smoothstep(1.475, 1.52, y) * 0.5;
  const clav = p.x > 0 ? 'clavL' : 'clavR';
  return W(['hips', hips], ['spine', spine], ['chest', chest * (1 - sh * 0.55) * (1 - neck)], [clav, chest * sh * 0.55], ['neck', chest * neck]);
}

// Each side of the hakama hangs from its own bone, which follows the thigh only
// part of the way (and lags like cloth); the middle blends the two.
export function hakamaWeights(p) {
  const t = clamp((1.0 - p.y) / 0.8, 0, 1);
  const sL = smoothstep(-0.12, 0.12, p.x);
  const hips = 1 - smoothstep(0.03, 0.45, t);
  const rest = 1 - hips;
  return W(['hips', hips], ['hakL', rest * sL], ['hakR', rest * (1 - sL)]);
}

// Box with rounded edges and analytic normals.
export function roundedBox(w, h, d, r, segs = 3) {
  const g = new THREE.BoxGeometry(w, h, d, segs * 2, segs * 2, segs * 2);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const ix = w / 2 - r;
  const iy = h / 2 - r;
  const iz = d / 2 - r;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -ix, ix), clamp(v.y, -iy, iy), clamp(v.z, -iz, iz));
    v.sub(c);
    if (v.lengthSq() < 1e-12) v.set(0, 1, 0);
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
  }
  return g;
}
