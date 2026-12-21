// Unpacks the baked car models: int16 positions (1/200 uu), octahedral normals, surface + occlusion.
import * as THREE from 'three';
import { BAKED } from './baked.js';

const bytes = (b64) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
const cache = new Map();

// `lod`: 0 = full detail, 1 = light version for low settings
export function carGeometry(name, lod = 0) {
  const key = name + lod;
  if (cache.has(key)) return cache.get(key);
  const e = BAKED[name];
  const v = new Int16Array(bytes(e.v)), n = v.length / 6;
  const pos = new Float32Array(n * 3), nrm = new Int16Array(n * 4), mat = new Uint8Array(n * 4);
  const raw = new Uint8Array(v.buffer);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = v[i * 6 + k] / 200;
    let x = v[i * 6 + 3] / 32767, y = v[i * 6 + 4] / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox < 0 ? -1 : 1); y = (1 - Math.abs(ox)) * (y < 0 ? -1 : 1); }
    const l = Math.hypot(x, y, z) || 1;
    nrm[i * 4] = (x / l) * 32767; nrm[i * 4 + 1] = (y / l) * 32767; nrm[i * 4 + 2] = (z / l) * 32767;
    mat[i * 4] = raw[i * 12 + 10]; mat[i * 4 + 1] = raw[i * 12 + 11];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, false));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(lod ? e.l : e.i)), 1));
  g.computeBoundingSphere();
  g.userData.shared = true;
  cache.set(key, g);
  return g;
}
