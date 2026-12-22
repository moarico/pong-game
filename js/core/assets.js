// Loads every model, texture and animation once, behind the loading bar.
import { busRig } from './rig.js';
import { chute } from './chute.js';
import * as THREE from 'three';
import { loadPack, geometry, imagePixels, arrayTexture, progress } from './pack.js';
import { G } from './gfx.js';
import { OUTFITS } from '../config.js';

export const A = { geo: {}, guns: {}, chars: [], tex: {}, anims: null };
const TOTAL = 42160960;

async function layered(url, w, h) {
  const p = await imagePixels(url, w, h);
  return new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.length);
}

export async function loadAll(onProgress) {
  progress.total = window.SD_TEXT_ASSETS ? TOTAL * 1.28 : TOTAL;
  progress.onChange = () => onProgress(Math.min(0.97, progress.loaded / progress.total));
  const packs = ['props0', 'props1', 'props2', 'nature'];
  const jobs = packs.map(async (n) => { const p = await loadPack(n); for (const k in p.meshes) if (!A.geo[k]?.gear) A.geo[k] = geometry(p, k); });
  jobs.push((async () => { const p = await loadPack('guns'); for (const k in p.meshes) A.guns[k] = geometry(p, k); })());
  // photographed guns, boats, crates and the bus: name, name_1 and name_2 are the same thing with less detail
  jobs.push((async () => { const p = await loadPack('gear'); A.gunInfo = p.meshes; for (const k in p.meshes) (/^(jetski|speedboat|ammobox|supply|bus)/.test(k) ? A.geo : A.guns)[k] = Object.assign(geometry(p, k), { gear: k !== 'bus_glass' }); })());
  const GL = 23, ga = new Uint8Array(1024 * 1024 * 4 * GL), gm = new Uint8Array(512 * 512 * 4 * GL);
  for (let i = 0; i < GL; i++) for (const [k, to, z] of [['c', ga, 1024], ['n', gm, 512]]) jobs.push((async () => { to.set(await layered(`assets/textures/gear/${String(i).padStart(2, '0')}_${k}.webp`, z, z), i * z * z * 4); })());
  jobs.push((async () => { A.anims = await loadPack('anims'); })());
  jobs.push((async () => { A.sfx = await loadPack('sfx'); })());
  const WL = 23, wa = new Uint8Array(1024 * 1024 * 4 * WL), wn = new Uint8Array(512 * 512 * 4 * WL);
  for (let i = 0; i < WL; i++) for (const [k, to, z] of [['c', wa, 1024], ['n', wn, 512]]) jobs.push((async () => { to.set(await layered(`assets/textures/world/${String(i).padStart(2, '0')}_${k}.webp`, z, z), i * z * z * 4); })());
  jobs.push((async () => {
    const t = A.tex.sky = new THREE.DataTexture(await layered('assets/textures/sky.webp', 4096, 1024), 4096, 1024, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  })());
  // bark, leaves, whole far-off trees, rocks and plants; cut-outs carry their mask in the right half
  const NL = 17, na = new Uint8Array(1024 * 1024 * 4 * NL), solid = (i) => i < 7 || i === 15;
  for (let i = 0; i < NL; i++) jobs.push((async () => {
    const p = await layered(`assets/textures/nature/${String(i).padStart(2, '0')}.webp`), o = i * 1024 * 1024;
    if (solid(i)) { na.set(p, o * 4); return; }
    const src = new Uint32Array(p.buffer, p.byteOffset, p.length / 4), dst = new Uint32Array(na.buffer);
    for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) dst[o + y * 1024 + x] = (src[y * 2048 + x] & 0xffffff) | ((src[y * 2048 + x + 1024] & 255) << 24);
  })());
  jobs.push((async () => { const p = await loadPack('cars'); A.cars = p.cars; for (const k in p.meshes) A.geo[`car_${k}`] = geometry(p, k); })());
  jobs.push((async () => { const p = await loadPack('home'); for (const k in p.meshes) A.geo[k] = Object.assign(geometry(p, k), { gear: true }); })());
  const CL = 19, ca = new Uint8Array(1024 * 1024 * 4 * CL), cm = new Uint8Array(512 * 512 * 4 * CL);
  for (let i = 0; i < CL; i++) for (const [k, to, z] of [['c', ca, 1024], ['n', cm, 512]]) jobs.push((async () => { to.set(await layered(`assets/textures/cars/${String(i).padStart(2, '0')}_${k}.webp`, z, z), i * z * z * 4); })());
  // people
  const n = OUTFITS.length, col = new Uint8Array(1024 * 1024 * 4 * n), nor = new Uint8Array(512 * 512 * 4 * n);
  OUTFITS.forEach((o, i) => {
    jobs.push((async () => { const p = await loadPack(o.id); A.chars[i] = { sex: p.sex, sh: p.sh || 1, lod: ['lod0', 'lod1', 'lod2'].map((k) => geometry(p, k)) }; })());
    jobs.push((async () => { col.set(await layered(`assets/textures/${o.id}_c.webp`, 1024, 1024), i * 1024 * 1024 * 4); })());
    jobs.push((async () => { nor.set(await layered(`assets/textures/${o.id}_n.webp`, 512, 512), i * 512 * 512 * 4); })());
  });
  await Promise.all(jobs);
  for (const k of ['bus', 'bus_1', 'bus_2']) { // team colours: white bodywork turns blue, red turns gold
    const c = A.geo[k]?.attributes.acol.array; if (!c) continue;
    for (let i = 0; i < c.length; i += 4) if (c[i + 3] > 246) { const r = c[i], g = c[i + 1], b = c[i + 2]; if (Math.min(r, g, b) > 110) { c[i] = 9; c[i + 1] = 40; c[i + 2] = 165; } else if (r > 90 && g < r * 0.35) { c[i] = 255; c[i + 1] = 135; c[i + 2] = 12; } }
  }
  A.geo.glider = chute(); delete A.geo['glider~'];
  A.geo.busballoon = busRig(); for (const n of ['busballoon~', 'busballoon_1', 'busballoon_2', 'busballoon_low']) delete A.geo[n];
  A.tex.cc = arrayTexture(col, 1024, n, true, { repeat: false, aniso: 4 });
  A.tex.cn = arrayTexture(nor, 512, n, false, { repeat: false, aniso: 2 });
  A.tex.a = arrayTexture(wa, 1024, WL, true);
  A.tex.n = arrayTexture(wn, 512, WL, false);
  A.tex.ct = arrayTexture(ca, 1024, CL, true);
  A.tex.cmr = arrayTexture(cm, 512, CL, false);
  A.tex.gt = arrayTexture(ga, 1024, GL, true, { repeat: false, aniso: 8 });
  A.tex.gm = arrayTexture(gm, 512, GL, false, { repeat: false, aniso: 4 });
  A.tex.nature = arrayTexture(na, 1024, NL, true, { repeat: false, aniso: 4 });
  G.uSky.value = A.tex.sky;
  G.uNoise.value = A.tex.noise = noiseTexture();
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
