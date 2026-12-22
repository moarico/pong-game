// The lie of the land around the stadium: noise, shoreline, hills and ground meshes.
import * as THREE from 'three';
import { SUN_AZ } from '../env.js';

export const GROUND = -0.6, SEA = -5;

let seed = 7;
export const reseed = () => { seed = 7; }; // the same city every time

export const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- small value noise for the terrain
export function h2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}

function fbm(x, y, o = 5) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.1; a *= 0.5; } return s; }

function ridge(x, y) { let a = 0.5, s = 0, w = 1; for (let i = 0; i < 6; i++) { let n = 1 - Math.abs(noise(x, y) * 2 - 1); n *= n * w; w = clamp(n * 1.7, 0, 1); s += a * n; x = x * 2.1 + 3.7; y = y * 2.1 + 9.2; a *= 0.5; } return s; }

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// how far out the shore is in this direction (the bay opens toward the sunset)
export function shore(az) {
  const d = Math.abs(angDiff(az, SUN_AZ));
  return 250 + 40 * (noise(Math.cos(az) * 3 + 9, Math.sin(az) * 3 + 9) - 0.5) + 3200 * smooth(0.72, 1.25, d) + 260 * smooth(0.35, 0.72, d);
}

export function heightAt(x, z) {
  const r = Math.hypot(x, z), az = Math.atan2(z, x);
  let h = GROUND;
  const d = Math.abs(angDiff(az, SUN_AZ));
  // mountains behind the city, foothills first
  const far = smooth(1500, 3600, r) * smooth(0.95, 1.7, d);
  h += far * (60 + Math.pow(ridge(x / 1900 + 3, z / 1900), 1.35) * 1250);
  h += smooth(700, 1500, r) * smooth(0.9, 1.4, d) * fbm(x / 420, z / 420, 4) * 46;
  const c = shore(az);
  const out = smooth(c - 14, c + 40, r);
  h = h * (1 - out) + (SEA - 8) * out;
  // headlands and islands across the bay
  const isl = smooth(1300, 2100, r) * (1 - smooth(4200, 5200, r)) * smooth(0.16, 0.4, d) * out;
  h += isl * Math.max(0, fbm(x / 640 + 7.7, z / 640 + 2.2, 5) - 0.46) * 1150;
  return h;
}

export function polarGround(q) {
  const seg = q === 'high' ? 240 : q === 'medium' ? 180 : 120;
  const radii = [0];
  for (let r = 60; r < 7000; r *= q === 'high' ? 1.055 : q === 'medium' ? 1.075 : 1.12) radii.push(r);
  radii.push(7000);
  const pos = [], idx = [];
  for (const r of radii) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, heightAt(x, z), z);
  }
  for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) < SEA - 2) continue;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
