// Unpacks the baked car models: int16 positions (1/200 uu), octahedral normals, surface + occlusion.
import * as THREE from 'three';
import { BAKED } from './baked.js';
import { REAL } from './real/index.js';
import { repair } from './repair.js';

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
    mat[i * 4] = raw[i * 12 + 10]; mat[i * 4 + 1] = raw[i * 12 + 11]; mat[i * 4 + 2] = 128;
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

// Every model is baked to the same length, which leaves long cars small and all of them narrower
// than the box that hits the ball (92 uu). Bodies, axles and tyres are drawn this much wider, so
// each car fills the box while the side view keeps its true shape.
const WIDEN = { skyline: 1.15, porsche: 1.1, revuelto: 1.03, corvette: 1.1, mustang: 1.12, m3: 1.13, challenger: 1.2, rx7: 1.08 };
const fitted = new Map();

export function realCar(name) {
  if (!fitted.has(name)) { const c = REAL[name], k = WIDEN[name] || 1; fitted.set(name, { ...c, w: c.w.map(([x, y, z, r]) => [x * k, y, z, r]) }); }
  return fitted.get(name);
}

// part: 'body', 'f' (front wheel) or 'r' (rear wheel); 18 bytes per vertex, see scripts/import-cars.mjs
export function realGeometry(name, part, lod = 0) {
  const key = `real/${name}/${part}${lod}`;
  if (cache.has(key)) return cache.get(key);
  const e = REAL[name][part], buf = bytes(e.v), v = new Int16Array(buf), raw = new Uint8Array(buf), u16 = new Uint16Array(buf), n = v.length / 9, wide = WIDEN[name] || 1;
  const pos = new Float32Array(n * 3), nrm = new Int16Array(n * 4), mat = new Uint8Array(n * 4), uv = new Uint16Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = i * 9;
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = v[o + k] / 200;
    pos[i * 3] *= wide;
    let x = v[o + 3] / 32767, y = v[o + 4] / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox < 0 ? -1 : 1); y = (1 - Math.abs(ox)) * (y < 0 ? -1 : 1); }
    x /= wide;
    const l = Math.hypot(x, y, z) || 1;
    nrm[i * 4] = (x / l) * 32767; nrm[i * 4 + 1] = (y / l) * 32767; nrm[i * 4 + 2] = (z / l) * 32767;
    for (let k = 0; k < 4; k++) mat[i * 4 + k] = raw[i * 18 + 10 + k];
    uv[i * 2] = u16[o + 7]; uv[i * 2 + 1] = u16[o + 8];
  }
  const index = new Uint16Array(bytes(lod ? e.l : e.i));
  if (part === 'body' || part === 'glass') repair(pos, nrm, mat, index);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, false));
  g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  g.userData.shared = true;
  cache.set(key, g);
  return g;
}

const sheets = new Map();
export function realSheet(name) {
  if (sheets.has(name)) return sheets.get(name);
  const t = new THREE.Texture();
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  const img = new Image();
  img.onload = () => { t.image = img; t.needsUpdate = true; };
  img.src = 'data:image/webp;base64,' + REAL[name].t;
  sheets.set(name, t);
  return t;
}
