// Turns the downloaded car models (see CREDITS.md) into src/gfx/car/real/, one file per car.
//   node scripts/import-cars.mjs <folder with .glb files> [filter]
// Each car is turned to face +z, scaled to the game, split into body and wheels, stripped of everything
// that can never be seen, given baked occlusion and packed with one small texture sheet.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { M } from '../src/gfx/car/materials.js';
import { CAR } from '../src/config.js';

const OUT = fileURLToPath(new URL('../src/gfx/car/real/', import.meta.url));
const LEN = 138, WIDE = 1, MID = 12, GROUND = -CAR.restHeight;
const TRIS = { body: [38000, 11000], wheel: [6500, 1800], glass: [4000, 1200] };

// yaw: quarter turns that bring the nose to +z. The lists are material names: paint takes the team
// colour, head/tail light up, lens is clear plastic in front of a lamp, skip is left out.
const CARS = {
  skyline: { file: 'nissan-gt-r', yaw: 0, paint: ['Material.001'], tire: ['Material.010'], glass: ['Material.006'], tailtex: ['Material.009'], lens: ['Material'], tail: ['Material.015'], skip: ['Cofre do motor', 'Radiador', 'Bateria', 'Polo positivo', 'Reservatório', 'METAL', 'PLASTIC', 'RUBBER'] },
  porsche: { file: 'porsche-911', yaw: 0, paint: ['Material.001'], tire: ['Material.008'], glass: ['Material.014'], head: ['Material.013'], tail: ['Material.006'], amber: ['Material.011', 'Material.010'], clear: ['Material.012'] },
  revuelto: { file: 'lamborghini-revuelto', yaw: 0, paint: ['Body'], tire: ['Tire'], glass: ['Windows'], caliper: ['Caliper'], head: ['Light', 'Headlight_light'], tail: ['Tail_light', 'Tail_light_brake', 'Taillight_rear'], lens: ['Headlight_glass.001', 'Headlight_glass', 'Taillight_glass', 'Turning_light_glass'], skip: ['Sphere'] },
  corvette: { file: 'chevrolet-corvette-c8', yaw: 2, paint: ['Body_Color'], tire: ['Tire_Treads', 'Tire_Sidewall'], glass: ['Windshield', 'Dark_Engine_View_Glass', 'Other_Glasses_than_Windshield'], head: ['Headlights'], glow: ['Day_Lights', 'Lights'], skip: ['License_Plate_Background', 'License_Plate'] },
  mustang: { file: 'ford-mustang', yaw: 0, paint: ['carpaint'], tire: ['tire'], glass: ['tinted_glass'], head: ['light', 'white_gloss'], tail: ['rearlight'], amber: ['orange'], caliper: ['brake'] },
  m3: { file: 'bmw-m3-e30', yaw: 0, paint: ['BMW_E30_M3_PAINT'], tire: ['BMW_E30_M3_TIRE'], glass: ['BMW_E30_M3_WINDOWS'], caliper: ['Brembo_Calipers'], skip: ['Logo_Plane'] },
  r8: { file: 'audi-r8', yaw: 0, paint: ['body'], tire: ['tire'], glass: ['glass'], head: ['white_lights'], tail: ['red_lights'], caliper: ['calipers'], skip: ['license_plate'] },
  challenger: { file: 'dodge-challenger', yaw: 0, paint: ['Carosserie'], tire: ['Tire'], glass: ['Material.001'], head: ['Material.003'], tail: ['Material.004', 'Material.006'], lens: ['Glace', 'Material.015'], caliper: ['plaquette_de_frein.001'], grey: ['Material.009', 'Material.012'] },
  rx7: { file: 'mazda-rx-7-fd', yaw: 0, paint: ['Material.007'], tire: ['Material.011'], glass: ['Material.003'], lens: ['Material.002', 'Material.008', 'Material.016'], head: ['Material.018'], tail: ['Material.017'] },
};

const lin = (v) => Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255;

async function load(key, dir) {
  const cfg = CARS[key];
  await MeshoptDecoder.ready; await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(`${dir}/${cfg.file}.glb`);
  const has = (l, n) => !!l && l.includes(n);
  const mats = [], matIx = new Map();
  const info = async (m) => {
    if (matIx.has(m)) return matIx.get(m);
    const n = m ? m.getName() : '', o = { name: n, uvMax: 0, tex: null, alpha: 1 };
    const f = m ? m.getBaseColorFactor() : [0.5, 0.5, 0.5, 1];
    o.col = f.slice(0, 3); o.alpha = f[3]; o.metal = m ? m.getMetallicFactor() : 0; o.rough = m ? m.getRoughnessFactor() : 0.6;
    const mr = m && m.getMetallicRoughnessTexture();
    if (mr) { const s = await sharp(mr.getImage()).stats(); o.rough *= s.channels[1].mean / 255; o.metal *= s.channels[2].mean / 255; }
    const t = m && m.getBaseColorTexture();
    if (t) { o.tex = t.getImage(); const s = await sharp(o.tex).stats(); o.avg = o.col.map((c, i) => c * Math.pow((s.channels[i] || s.channels[0]).mean / 255, 2.2)); }
    o.id = has(cfg.skip, n) ? -1 : has(cfg.lens, n) ? M.LENS : has(cfg.paint, n) ? M.PAINT : has(cfg.glass, n) ? M.GLASS : has(cfg.head, n) || has(cfg.clear, n) ? M.HEADTEX : has(cfg.tail, n) ? M.TAILTEX : has(cfg.caliper, n) ? M.CALIPER : has(cfg.tailtex, n) || has(cfg.glow, n) ? M.TAILTEX : M.TEX;
    const glow = has(cfg.tailtex, n) || has(cfg.glow, n);
    if (o.id === M.HEADTEX) { o.tex = null; o.col = [0.9, 0.9, 0.9]; }
    if (o.id === M.TAILTEX && !glow) { o.tex = null; o.col = [0.9, 0.02, 0.01]; }
    if (has(cfg.amber, n)) { o.tex = null; o.col = [0.8, 0.22, 0.01]; o.rough = 0.1; o.metal = 0; }
    o.tire = has(cfg.tire, n);
    if (o.tire) { o.metal = 0; o.rough = 0.8; const a = o.avg || o.col, g = Math.max(...a) || 1; if (g > 0.03) { const k = 0.03 / g; o.col = o.col.map((v) => v * k); if (o.avg) o.avg = o.avg.map((v) => v * k); } }
    if (has(cfg.grey, n)) { const g = Math.max(...o.col); o.col = [g, g, g]; }
    if (/plate|licen/i.test(n) && !cfg.paint.includes(n) && m.getMetallicFactor() < 1) o.plate = true;
    mats.push(o); matIx.set(m, mats.length - 1);
    return mats.length - 1;
  };
  const P = [], N = [], UV = [], MT = [], I = [];
  const c = Math.round(Math.cos(cfg.yaw * Math.PI / 2)), s = Math.round(Math.sin(cfg.yaw * Math.PI / 2));
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const w = node.getWorldMatrix();
    const det = w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9]) + w[8] * (w[1] * w[6] - w[2] * w[5]);
    // normals go through the cofactor matrix
    const C = [w[5] * w[10] - w[6] * w[9], w[6] * w[8] - w[4] * w[10], w[4] * w[9] - w[5] * w[8], w[9] * w[2] - w[1] * w[10], w[0] * w[10] - w[2] * w[8], w[8] * w[1] - w[0] * w[9], w[1] * w[6] - w[2] * w[5], w[2] * w[4] - w[0] * w[6], w[0] * w[5] - w[1] * w[4]];
    for (const p of mesh.listPrimitives()) {
      if (p.getMode() !== 4) continue;
      const mi = await info(p.getMaterial()), m = mats[mi];
      if (m.id < 0) continue;
      const a = p.getAttribute('POSITION'), nn = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), base = P.length / 3, v = [];
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, v); let x = w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12], y = w[1] * v[0] + w[5] * v[1] + w[9] * v[2] + w[13], z = w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14];
        P.push(c * x + s * z, y, -s * x + c * z);
        if (nn) nn.getElement(i, v); else v[0] = v[1] = v[2] = 0;
        x = C[0] * v[0] + C[3] * v[1] + C[6] * v[2]; y = C[1] * v[0] + C[4] * v[1] + C[7] * v[2]; z = C[2] * v[0] + C[5] * v[1] + C[8] * v[2];
        const l = Math.hypot(x, y, z) * Math.sign(det) || 1;
        N.push((c * x + s * z) / l, y / l, (-s * x + c * z) / l);
        if (uv) { uv.getElement(i, v); UV.push(v[0], v[1]); m.uvMax = Math.max(m.uvMax, Math.abs(v[0] - 0.5), Math.abs(v[1] - 0.5)); } else UV.push(0, 0);
        MT.push(mi);
      }
      const ix = p.getIndices(), n = ix ? ix.getCount() : a.getCount();
      for (let i = 0; i < n; i += 3) { const q = [0, 1, 2].map((k) => base + (ix ? ix.getScalar(i + k) : i + k)); if (det < 0) q.reverse(); I.push(...q); }
    }
  }
  return { cfg, mats, P: Float64Array.from(P), N: Float64Array.from(N), UV, MT, I };
}

// z-buffer from many directions: which triangles can be seen, and how open each vertex is
function look(P, I, res, views, onView) {
  let R = 0; const c = [0, 0, 0], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const i of I) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  for (let k = 0; k < 3; k++) { c[k] = (lo[k] + hi[k]) / 2; R += (hi[k] - lo[k]) ** 2; } R = Math.sqrt(R) / 2 * 1.01;
  const Z = new Float32Array(res * res), ID = new Int32Array(res * res), n = P.length / 3, X = new Float32Array(n), Y = new Float32Array(n), D = new Float32Array(n);
  for (let v = 0; v < views; v++) {
    const y = 1 - (v + 0.5) / views * 1.55, r = Math.sqrt(Math.max(0, 1 - y * y)), a = v * 2.399963; // from straight above to well below the horizon
    const d = [r * Math.cos(a), y, r * Math.sin(a)], ux = [-Math.sin(a), 0, Math.cos(a)], uy = [d[1] * ux[2] - d[2] * ux[1], d[2] * ux[0] - d[0] * ux[2], d[0] * ux[1] - d[1] * ux[0]];
    const k = res / 2 / R;
    for (let i = 0; i < n; i++) { const p = [P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]]; X[i] = (p[0] * ux[0] + p[1] * ux[1] + p[2] * ux[2]) * k + res / 2; Y[i] = (p[0] * uy[0] + p[1] * uy[1] + p[2] * uy[2]) * k + res / 2; D[i] = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; }
    Z.fill(-1e9); ID.fill(-1);
    for (let t = 0; t < I.length; t += 3) {
      const [A, B, C] = [I[t], I[t + 1], I[t + 2]], ax = X[A], ay = Y[A], bx = X[B], by = Y[B], cx = X[C], cy = Y[C], ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(ar) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(res - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(res - 1, Math.ceil(Math.max(ay, by, cy)));
      const e = -0.02;
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / ar, w = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / ar, q = 1 - u - w;
        if (u < e || w < e || q < e) continue;
        const z = u * D[A] + w * D[B] + q * D[C], o = py * res + px;
        if (z > Z[o]) { Z[o] = z; ID[o] = t / 3; }
      }
    }
    onView({ d, X, Y, D, Z, ID, res, tol: R * 0.012 });
  }
}

// `clear`: windows in front of all this; they hide nothing, and only their outer layer is kept
function cullAndShade(P, N, I, res, clear = null) {
  const nt = I.length / 3, front = new Float32Array(nt), back = new Float32Array(nt), open = new Float32Array(P.length / 3), sum = new Float32Array(P.length / 3);
  const G = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) { const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]); G[t * 3] = u[1] * v[2] - u[2] * v[1]; G[t * 3 + 1] = u[2] * v[0] - u[0] * v[2]; G[t * 3 + 2] = u[0] * v[1] - u[1] * v[0]; }
  look(P, clear ? [...I, ...clear] : I, res, 90, ({ d, ID }) => { for (let o = 0; o < ID.length; o++) { const t = ID[o]; if (t < 0 || t >= nt) continue; if (G[t * 3] * d[0] + G[t * 3 + 1] * d[1] + G[t * 3 + 2] * d[2] > 0) front[t]++; else back[t]++; } });
  const keep = [];
  for (let t = 0; t < nt; t++) {
    if (front[t] + back[t] < 2) continue;
    const q = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    if (back[t] > front[t] * 1.5) q.reverse(); // modelled inside out
    keep.push(...q);
  }
  const used = new Set(keep);
  look(P, keep, 420, 110, ({ d, X, Y, D, Z, res: r, tol }) => { for (const i of used) { const k = Math.abs(N[i * 3] * d[0] + N[i * 3 + 1] * d[1] + N[i * 3 + 2] * d[2]); const o = Math.min(r - 1, Math.max(0, Math.round(Y[i]))) * r + Math.min(r - 1, Math.max(0, Math.round(X[i]))); sum[i] += k; if (D[i] > Z[o] - tol) open[i] += k; } });
  const ao = new Float32Array(P.length / 3).fill(1);
  for (const i of used) ao[i] = Math.max(0.12, Math.min(1, (open[i] / (sum[i] || 1)) * 1.9));
  return { idx: keep, ao };
}

function pack(o, { P, N, UV, MT, mats, ao, scale }, idx, [t0, t1]) {
  // weld exact copies, then simplify while guarding shape, shading normals and texture seams
  const key = new Map(), order = [], re = (i) => { const k = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]].map((x) => Math.round(x * 2000)).join() + '|' + [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]].map((x) => Math.round(x * 40)).join() + '|' + MT[i] + (mats[MT[i]].use ? '|' + UV[i * 2].toFixed(4) + ',' + UV[i * 2 + 1].toFixed(4) : ''); let v = key.get(k); if (v === undefined) { v = order.length; order.push(i); key.set(k, v); } return v; };
  const J = Uint32Array.from(idx, re), n = order.length, pos = new Float32Array(n * 3), attr = new Float32Array(n * 5);
  order.forEach((i, j) => { for (let k = 0; k < 3; k++) { pos[j * 3 + k] = P[i * 3 + k]; attr[j * 5 + k] = N[i * 3 + k]; } attr[j * 5 + 3] = mats[MT[i]].use ? UV[i * 2] : 0; attr[j * 5 + 4] = mats[MT[i]].use ? UV[i * 2 + 1] : 0; });
  // materials must not bleed into each other: simplify each on its own, sharing the triangle budget by need
  const run = (src, target, w, err) => { const [r, e] = MeshoptSimplifier.simplifyWithAttributes(src, pos, 3, attr, 5, w, null, Math.min(src.length, target * 3), err, []); return [r, e]; };
  const [hi, e0] = run(J, t0, [0.35, 0.35, 0.35, 0.6, 0.6], 0.004);
  const [lo] = run(hi, t1, [0.08, 0.08, 0.08, 0.2, 0.2], 0.08);
  const map = new Map(), ord = [], rr = (ix) => Uint16Array.from(ix, (v) => { let r = map.get(v); if (r === undefined) { r = ord.length; ord.push(v); map.set(v, r); } return r; });
  const i0 = rr(hi), i1 = rr(lo);
  if (ord.length > 65535) throw new Error('too many vertices');
  const v = new Int16Array(ord.length * 9), raw = new Uint8Array(v.buffer), u16 = new Uint16Array(v.buffer);
  ord.forEach((j, i) => {
    const s = order[j], m = mats[MT[s]];
    for (let k = 0; k < 3; k++) v[i * 9 + k] = Math.round(P[s * 3 + k] * 200);
    let [x, y, z] = [N[s * 3], N[s * 3 + 1], N[s * 3 + 2]]; const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; z /= l;
    if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox < 0 ? -1 : 1); y = (1 - Math.abs(ox)) * (y < 0 ? -1 : 1); }
    v[i * 9 + 3] = Math.round(x * 32767); v[i * 9 + 4] = Math.round(y * 32767);
    raw.set([m.id, Math.round(ao[s] * 255), Math.round(Math.min(1, m.rough) * 255), Math.round(Math.min(1, m.metal) * 255)], i * 18 + 10);
    const c = m.cell, uu = m.use ? Math.min(1, Math.max(0, UV[s * 2])) : 0.5, vv = m.use ? Math.min(1, Math.max(0, UV[s * 2 + 1])) : 0.5;
    u16[i * 9 + 7] = Math.round((c[0] + uu * c[2]) * 65535); u16[i * 9 + 8] = Math.round((c[1] + vv * c[3]) * 65535);
  });
  const b = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  o.v = b(v); o.i = b(i0); o.l = b(i1);
  void scale;
  return `${J.length / 3}>${i0.length / 3}/${i1.length / 3} err ${e0.toFixed(4)} v${ord.length}`;
}

async function convert(key, dir) {
  const { cfg, mats, P, N, UV, MT, I } = await load(key, dir);
  // the four tyres tell us where everything is
  const T = []; { const seen = new Set(); for (const i of I) if (mats[MT[i]].tire && !seen.has(i)) { seen.add(i); T.push(i); } }
  const span = (a, f) => { let lo = 1e9, hi = -1e9; for (const i of a) { const v = f(i); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
  const mx = span(T, (i) => P[i * 3]), mz = span(T, (i) => P[i * 3 + 2]), cx = (mx[0] + mx[1]) / 2, cz = (mz[0] + mz[1]) / 2;
  const all = [...new Set(I)], bz = span(all, (i) => P[i * 3 + 2]), k = LEN / (bz[1] - bz[0]), y0 = span(T, (i) => P[i * 3 + 1])[0], bc = (bz[0] + bz[1]) / 2;
  for (let i = 0; i < P.length / 3; i++) { P[i * 3] = (P[i * 3] - cx) * k; P[i * 3 + 1] = (P[i * 3 + 1] - y0) * k + GROUND; P[i * 3 + 2] = (P[i * 3 + 2] - bc) * k + MID; }
  const cz2 = (cz - bc) * k + MID, W = {};
  for (const [nm, f] of [['f', 1], ['r', -1]]) {
    const w = T.filter((i) => P[i * 3] > 0 && (P[i * 3 + 2] - cz2) * f > 0), y = span(w, (i) => P[i * 3 + 1]), r = (y[1] - y[0]) / 2;
    let sx = 0, sz = 0, xx = 0, zz = 0, xz = 0; for (const i of w) { sx += P[i * 3]; sz += P[i * 3 + 2]; } sx /= w.length; sz /= w.length;
    for (const i of w) { const a = P[i * 3] - sx, b = P[i * 3 + 2] - sz; xx += a * a; zz += b * b; xz += a * b; }
    const steer = 0.5 * Math.atan2(2 * xz, zz - xx), z = span(w, (i) => P[i * 3 + 2]), x = span(w, (i) => P[i * 3]);
    W[nm] = { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, z: (z[0] + z[1]) / 2, r, w: (x[1] - x[0]) / 2, steer };
  }
  // connected pieces that fit inside a tyre belong to that wheel
  const par = new Int32Array(P.length / 3).map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  { const h = new Map(); for (const i of all) { const q = `${Math.round(P[i * 3] * 50)},${Math.round(P[i * 3 + 1] * 50)},${Math.round(P[i * 3 + 2] * 50)}`; const o = h.get(q); if (o === undefined) h.set(q, i); else par[find(i)] = find(o); } }
  for (let t = 0; t < I.length; t += 3) { const a = find(I[t]); par[find(I[t + 1])] = a; par[find(I[t + 2])] = find(a); }
  const fit = new Map();
  for (const i of all) {
    const r = find(i), x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let f = fit.get(r); if (f === undefined) f = 15;
    [['f', 1], ['r', 1], ['f', -1], ['r', -1]].forEach(([a, sg], q) => { const w = W[a]; if (Math.hypot(y - w.y, z - w.z) > w.r * 1.035 || Math.abs(x - sg * w.x) > w.w * 1.45) f &= ~(1 << q); });
    fit.set(r, f);
  }
  const parts = { body: [], f: [], r: [], glass: [] };
  for (let t = 0; t < I.length; t += 3) {
    const f = fit.get(find(I[t])), m = mats[MT[I[t]]], q = [I[t], I[t + 1], I[t + 2]];
    if (m.id === M.GLASS || m.id === M.LENS) { parts.glass.push(...q); continue; }
    if (!f || (m.id === M.CALIPER) || m.id === M.PAINT && !(f && m.id === M.PAINT && I.length)) { if (!(f && m.id === M.CALIPER && W.f.steer && false)) parts.body.push(...q); continue; }
    if (f & 1) parts.f.push(...q); else if (f & 2) parts.r.push(...q); // the far side reuses the near side's wheels
  }
  for (const nm of ['f', 'r']) {
    const w = W[nm], c = Math.cos(w.steer), s = Math.sin(w.steer), done = new Set();
    for (const i of parts[nm]) { if (done.has(i)) continue; done.add(i); const x = P[i * 3] - w.x, z = P[i * 3 + 2] - w.z; P[i * 3] = x * c - z * s; P[i * 3 + 2] = x * s + z * c; P[i * 3 + 1] -= w.y; const a = N[i * 3], b = N[i * 3 + 2]; N[i * 3] = a * c - b * s; N[i * 3 + 2] = a * s + b * c; }
    if (!w.steer || Math.abs(w.steer) < 0.03) w.steer = 0;
  }
  for (const i of new Set([...parts.body, ...parts.glass])) { P[i * 3] *= WIDE; const l = Math.hypot(N[i * 3] / WIDE, N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= WIDE * l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
  for (const nm of ['f', 'r']) if (!parts[nm].length) throw new Error('no wheel ' + nm + JSON.stringify(W));
  const sh = {}; for (const nm of ['body', 'f', 'r']) sh[nm] = cullAndShade(P, N, parts[nm], nm === 'body' ? 1300 : 420);
  sh.glass = cullAndShade(P, N, parts.glass, 900, parts.body);
  // texture sheet: pictures that are really visible, plus one flat swatch per plain material
  const need = new Map(); for (const nm of ['body', 'f', 'r', 'glass']) for (const i of sh[nm].idx) need.set(MT[i], (need.get(MT[i]) || 0) + 1);
  const pics = new Map();
  for (const [mi, n] of need) { const m = mats[mi]; m.use = !!m.tex && (m.id === M.TEX || m.id === M.TAILTEX) && m.uvMax < 1.1; if (m.tex && !m.use) m.col = m.avg; if (m.use) { const p = pics.get(m.tex) || { n: 0, ms: [] }; p.n += n; p.ms.push(m); pics.set(m.tex, p); } }
  const S = 2048, H = S / 2, Q = S / 4, comp = [], list = [...pics].sort((a, b) => b[1].n - a[1].n), free = [];
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) free.push([x * H, y * H, H]);
  const swatch = free.pop(); // bottom right quarter: swatches and small pictures
  const small = []; for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) small.push([swatch[0] + x * Q, swatch[1] + y * Q, Q]);
  const flats = small.pop();
  if (list.length > 3) while (free.length + small.length < list.length && free.length) { const [x, y] = free.pop(); for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) small.push([x + a * Q, y + b * Q, Q]); }
  for (const [img, p] of list) {
    const c = free.shift() || small.shift(); if (!c) { for (const m of p.ms) { m.use = false; m.col = m.avg; } continue; }
    const f = p.ms[0].col.map((v) => Math.pow(v, 1 / 2.2));
    const raw = await sharp(img).resize(c[2], c[2], { fit: 'fill' }).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < raw.data.length; i++) if (i % 4 < 3) raw.data[i] *= f[i % 4];
    comp.push({ input: raw.data, raw: { width: c[2], height: c[2], channels: raw.info.channels }, left: c[0], top: c[1] });
    for (const m of p.ms) m.cell = [(c[0] + 2) / S, (c[1] + 2) / S, (c[2] - 4) / S, (c[2] - 4) / S];
  }
  let q = 0;
  for (const mi of need.keys()) { const m = mats[mi]; if (m.use) continue; const x = flats[0] + (q % 8) * 32, y = flats[1] + (q >> 3) * 32; q++; m.cell = [x / S, y / S, 32 / S, 32 / S]; const [r, g, b] = m.col.map((v) => Math.round(lin(v))); comp.push({ input: { create: { width: 32, height: 32, channels: 4, background: { r, g, b, alpha: 1 } } }, left: x, top: y }); }
  const sheet = await sharp({ create: { width: S, height: S, channels: 4, background: { r: 20, g: 20, b: 20, alpha: 1 } } }).composite(comp).webp({ quality: 82, alphaQuality: 80 }).toBuffer();
  const e = { t: sheet.toString('base64') }, log = [];
  for (const nm of ['body', 'f', 'r', 'glass']) { e[nm] = {}; log.push(nm + ' ' + pack(e[nm], { P, N, UV, MT, mats, ao: sh[nm].ao }, sh[nm].idx, TRIS[nm] || TRIS.wheel)); }
  const R = (x) => Math.round(x * 100) / 100, rim = [...new Set(sh.body.idx)];
  let roof = [-99, 0]; for (const i of rim) if (Math.abs(P[i * 3]) < 6 && P[i * 3 + 2] > -22 && P[i * 3 + 2] < 14 && P[i * 3 + 1] > roof[0]) roof = [P[i * 3 + 1], P[i * 3 + 2]];
  e.w = [W.f, W.r].map((w) => [R(w.x * WIDE), R(w.y), R(w.z), R(w.r)]); e.roof = roof.map(R); e.back = R(span(rim, (i) => P[i * 3 + 2])[0]);
  const wd = span(rim, (i) => P[i * 3]);
  return { e, log: `${key}: ${log.join(' | ')} | sheet ${sheet.length >> 10}KB ${list.length} pics | steer ${R(W.f.steer)} wheels ${JSON.stringify(e.w)} width ${R(wd[1] - wd[0])} roof ${e.roof}` };
}

if (isMainThread) {
  const [dir, filter = ''] = process.argv.slice(2), jobs = Object.keys(CARS).filter((c) => c.includes(filter));
  mkdirSync(OUT, { recursive: true });
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const key = jobs.shift(); try { const { e, log } = await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { key, dir }, resourceLimits: { maxOldGenerationSizeMb: 3000 } }); w.once('message', ok); w.once('error', no); }); writeFileSync(`${OUT}${key}.js`, `// Generated by scripts/import-cars.mjs (see CREDITS.md, CC BY 4.0). Do not edit by hand.\nexport default ${JSON.stringify(e)};\n`); console.log(log); } catch (err) { console.log(key, 'FAILED', err.stack); } } }));
  const have = Object.keys(CARS).filter((c) => existsSync(`${OUT}${c}.js`));
  writeFileSync(`${OUT}index.js`, '// Generated by scripts/import-cars.mjs: the real car models, one file each.\n' + have.map((c) => `import ${c} from './${c}.js';\n`).join('') + `\nexport const REAL = { ${have.join(', ')} };\n`);
} else convert(workerData.key, workerData.dir).then((r) => parentPort.postMessage(r));
