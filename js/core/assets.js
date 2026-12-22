// Loads every model, texture and animation once, behind the loading bar.
import { busRig } from './rig.js';
import { chute } from './chute.js';
import * as THREE from 'three';
import { loadPack, geometry, imagePixels, arrayTexture, progress } from './pack.js';
import { G } from './materials.js';
import { OUTFITS } from '../config.js';
import { Solid } from '../world/shape.js';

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
  // modelled flames are only markers: remember where they stand, then let moving fire take their place
  A.flame = {};
  for (const n in A.geo) {
    const base = n.replace(/(_\d|_low|~)$/, ''); if (base !== 'fireplace' && base !== 'campfire') continue;
    const g = A.geo[n], ix = g.index, uv = g.attributes.uv, ps = g.attributes.position, b = [9, 9, 9, -9, -9, -9]; if (!ix || !uv) continue;
    for (let i = 0; i < ix.count; i += 3) { const id = Math.floor(uv.getX(ix.getX(i)) * 8 + 1e-3); if (id !== 4) continue; for (let q = 0; q < 3; q++) { const v = ix.getX(i + q), P = [ps.getX(v), ps.getY(v), ps.getZ(v)]; P.forEach((e, a) => { b[a] = Math.min(b[a], e); b[a + 3] = Math.max(b[a + 3], e); }); } for (let q = 0; q < 3; q++) ix.setX(i + q, 0); }
    if (n === base && b[3] > b[0]) A.flame[n] = { x: (b[0] + b[3]) / 2, y: b[1], z: (b[2] + b[5]) / 2, w: (b[3] - b[0]) * 0.8, h: (b[4] - b[1]) * 1.35 };
  }
  if (!A.flame.campfire) A.flame.campfire = { x: 0, y: 0.1, z: 0, w: 0.62, h: 0.95 };
  A.geo.glider = chute(); delete A.geo['glider~'];
  A.geo.acunit = acUnit(); delete A.geo['acunit~'];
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

// a rooftop air-conditioning unit: steel case on skids, slatted sides, a caged fan on top, pipes at the back
function acUnit() {
  const s = new Solid(), W = 0.62, D = 0.5, H = 0.98, CASE = [0.50, 0.50, 0.47], EDGE = [0.36, 0.37, 0.36], DARK = [0.03, 0.032, 0.036], M = { ro: 0.5, me: 1 }, P = { ro: 0.55 };
  for (const z of [-0.34, 0.34]) s.box(-W - 0.04, 0, z - 0.05, W + 0.04, 0.1, z + 0.05, DARK, P);
  s.box(-W, 0.1, -D, W, H, D, CASE, P);
  for (const x of [-W, W]) for (const z of [-D, D]) s.box(x - 0.025, 0.1, z - 0.025, x + 0.025, H + 0.02, z + 0.025, EDGE, P);
  s.box(-W - 0.02, H, -D - 0.02, W + 0.02, H + 0.05, D + 0.02, EDGE, P); s.box(-W - 0.012, 0.1, -D - 0.012, W + 0.012, 0.17, D + 0.012, EDGE, P);
  // slats over a dark opening
  s.box(-W + 0.08, 0.24, D, W - 0.36, H - 0.1, D + 0.004, DARK, P); s.box(W, 0.24, -D + 0.08, W + 0.004, H - 0.1, D - 0.08, DARK, P); s.box(-W - 0.004, 0.24, -D + 0.08, -W, H - 0.1, D - 0.08, DARK, P);
  for (let i = 0; i < 9; i++) { const y = 0.25 + i * 0.07; s.box(-W + 0.08, y, D, W - 0.36, y + 0.03, D + 0.022, CASE, P); for (const q of [-1, 1]) s.box(q > 0 ? W : -W - 0.022, y, -D + 0.08, q > 0 ? W + 0.022 : -W, y + 0.03, D - 0.08, CASE, P); }
  // service door, handle and warning plate
  s.box(W - 0.31, 0.24, D, W - 0.05, H - 0.1, D + 0.014, [0.42, 0.42, 0.40], P); s.box(W - 0.28, 0.52, D + 0.014, W - 0.255, 0.64, D + 0.035, DARK, M); s.box(W - 0.21, 0.70, D + 0.014, W - 0.09, 0.80, D + 0.018, [0.78, 0.42, 0.02], P);
  // the fan: a well, blades and a wire cage
  const y = H + 0.05; s.spun([0, y, 0], [[0, 0.43], [0.07, 0.43], [0.07, 0.39], [0.005, 0.39], [0.005, 0.001]], 24, (i) => (i > 2 ? DARK : EDGE), P);
  for (let i = 0; i < 5; i++) { const a = i * 1.2566, C = Math.cos(a), S = Math.sin(a), q = (r, t, h) => [C * r - S * t, y + h, S * r + C * t]; s.quad(q(0.06, 0.09, 0.02), q(0.36, 0.13, 0.02), q(0.36, -0.07, 0.05), q(0.06, -0.05, 0.05), [0.22, 0.23, 0.24], M); }
  s.spun([0, y, 0], [[0.01, 0.075], [0.085, 0.075], [0.095, 0.001]], 12, EDGE, M);
  for (const r of [0.17, 0.27, 0.36]) s.ring([0, y + 0.075, 0], r, 0.006, DARK, M, 'y', 20);
  for (let i = 0; i < 4; i++) { const a = i * 0.7854, C = Math.cos(a) * 0.4, S = Math.sin(a) * 0.4; s.bar([-C, y + 0.078, -S], [C, y + 0.078, S], 0.007, DARK, M); }
  for (const x of [-0.3, -0.18]) s.tube([[x, 0.05, -D - 0.32], [x, 0.05, -D - 0.12], [x, 0.12, -D - 0.06], [x, 0.4, -D - 0.06], [x, 0.44, -D + 0.02]], x < -0.2 ? 0.035 : 0.022, 7, x < -0.2 ? [0.05, 0.05, 0.055] : [0.55, 0.24, 0.1], M);
  const g = new THREE.BufferGeometry(), f = s.geo(), q = (n, w, C, k, lift) => { const a = f.attributes[n], m = a.itemSize, o = new C(a.count * w); for (let i = 0; i < a.count; i++) for (let j = 0; j < m; j++) o[i * w + j] = Math.round(Math.max(lift, Math.min(1, a.array[i * m + j])) * k); g.setAttribute(n, new THREE.BufferAttribute(o, w, true)); };
  g.setAttribute('position', f.attributes.position); q('normal', 4, Int8Array, 127, -1); q('uv', 2, Uint16Array, 65535, 0); q('acol', 4, Uint8Array, 255, 0);
  g.setIndex(f.index); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
