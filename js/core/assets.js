// Loads every model, texture and animation once, behind the loading bar.
import * as THREE from 'three';
import { loadPack, geometry, imagePixels, arrayTexture, progress } from './pack.js';
import { OUTFITS } from '../config.js';

export const A = { geo: {}, guns: {}, chars: [], tex: {}, anims: null };
const TOTAL = 21.5e6;

async function layered(url, w, h) {
  const p = await imagePixels(url, w, h);
  return new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.length);
}

export async function loadAll(onProgress) {
  progress.total = window.SD_TEXT_ASSETS ? TOTAL * 1.28 : TOTAL;
  progress.onChange = () => onProgress(Math.min(0.97, progress.loaded / progress.total));
  const packs = ['props0', 'props1', 'props2', 'nature'];
  const jobs = packs.map(async (n) => { const p = await loadPack(n); for (const k in p.meshes) A.geo[k] = geometry(p, k); });
  jobs.push((async () => { const p = await loadPack('guns'); A.gunInfo = p.meshes; for (const k in p.meshes) A.guns[k] = geometry(p, k); })());
  jobs.push((async () => { A.anims = await loadPack('anims'); })());
  jobs.push((async () => { A.sfx = await loadPack('sfx'); })());
  jobs.push((async () => { A.tex.a = arrayTexture(await layered('assets/textures/tex_a.webp'), 512, 20, true); })());
  jobs.push((async () => { A.tex.n = arrayTexture(await layered('assets/textures/tex_n.webp'), 512, 20, false); })());
  jobs.push((async () => {
    const p = await layered('assets/textures/tex_nature.webp'), n = 12, out = new Uint8Array(512 * 512 * 4 * n), src = new Uint32Array(p.buffer, p.byteOffset, p.length / 4), dst = new Uint32Array(out.buffer);
    for (let y = 0; y < 512 * n; y++) for (let x = 0; x < 512; x++) dst[y * 512 + x] = (src[y * 1024 + x] & 0xffffff) | ((src[y * 1024 + x + 512] & 255) << 24);
    A.tex.nature = arrayTexture(out, 512, n, true, { aniso: 4 });
  })());
  // people
  const n = OUTFITS.length, col = new Uint8Array(1024 * 1024 * 4 * n), nor = new Uint8Array(512 * 512 * 4 * n);
  OUTFITS.forEach((o, i) => {
    jobs.push((async () => { const p = await loadPack(o.id); A.chars[i] = { sex: p.sex, lod: ['lod0', 'lod1', 'lod2'].map((k) => geometry(p, k)) }; })());
    jobs.push((async () => { col.set(await layered(`assets/textures/${o.id}_c.webp`, 1024, 1024), i * 1024 * 1024 * 4); })());
    jobs.push((async () => { nor.set(await layered(`assets/textures/${o.id}_n.webp`, 512, 512), i * 512 * 512 * 4); })());
  });
  await Promise.all(jobs);
  A.tex.cc = arrayTexture(col, 1024, n, true, { repeat: false, aniso: 4 });
  A.tex.cn = arrayTexture(nor, 512, n, false, { repeat: false, aniso: 2 });
  A.tex.noise = noiseTexture();
  onProgress(1);
  return A;
}

// tiling cloud noise used by the sky, water and effects
function noiseTexture() {
  const T = 256, d = new Uint8Array(T * T * 4);
  let s = 5;
  const lat = Float32Array.from({ length: 4096 }, () => ((s = (s * 16807) % 2147483647) / 2147483647));
  const oct = (i, j, c, z) => { const u = i / c, v = j / c, a = u | 0, b = v | 0, w = T / c, f = u - a, g = v - b, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), L = (x, y) => lat[((y % w) * 61 + (x % w) * 7 + c * 131 + z * 977) & 4095]; const t = L(a, b) * (1 - p) + L(a + 1, b) * p, m = L(a, b + 1) * (1 - p) + L(a + 1, b + 1) * p; return t * (1 - q) + m * q; };
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) for (let k = 0; k < 4; k++) {
    let v = 0, a = 0.5;
    for (let c = 64 >> (k & 1); c >= 2; c >>= 1) { v += oct(i, j, c, k) * a; a *= 0.5; }
    d[(j * T + i) * 4 + k] = Math.min(255, v * 262);
  }
  const t = new THREE.DataTexture(d, T, T, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
