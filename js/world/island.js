// The island: heights, ground colours, places and roads. Pure data, so it also runs outside the browser.
import { makeNoise2D, fbm, smoothstep, clamp, lerp, makeRng, distToSegment } from '../core/util.js';
import { MAP, LVL } from '../config.js';

export const N = MAP.size / MAP.step; // cells per side
const S = MAP.step, H = MAP.half, V = N + 1;

// x, z: centre (multiples of 5); hx, hz: half size of the flat pad
export const PLACES = [
  { id: 'city', name: 'Neon Heights', x: 20, z: 20, hx: 75, hz: 65, lv: 3 },
  { id: 'suburb', name: 'Maple Grove', x: 195, z: -160, hx: 75, hz: 60, lv: 3 },
  { id: 'farm', name: 'Golden Acres', x: -225, z: 170, hx: 80, hz: 65, lv: 2 },
  { id: 'harbor', name: 'Harbor Point', x: 310, z: 110, hx: 65, hz: 65, lv: 1, fix: 1 },
  { id: 'camp', name: 'Timberline Camp', x: -165, z: -230, hx: 60, hz: 50, lv: 4 },
  { id: 'castle', name: 'Crown Citadel', x: 25, z: -315, hx: 50, hz: 45, lv: 7 },
  { id: 'cove', name: 'Coral Cove', x: -45, z: 340, hx: 75, hz: 35, lv: 1, fix: 1 },
  { id: 'lodge', name: 'Frostpeak Lodge', x: 285, z: -300, hx: 45, hz: 40, lv: 9 },
  { id: 'gas', name: 'Pit Stop', x: 165, z: 150, hx: 40, hz: 35, lv: 2 },
  { id: 'yard', name: 'Rusty Yard', x: -330, z: -65, hx: 60, hz: 55, lv: 2 },
];
export const SPOTS = [ // lone houses and landmarks
  { id: 'cabin', x: -60, z: -170, hx: 14, hz: 14, lv: 3 }, { id: 'house', x: 95, z: -80, hx: 17, hz: 16, lv: 3 }, { id: 'tower', x: -115, z: 85, hx: 11, hz: 11, lv: 4 }, { id: 'house', x: -120, z: 250, hx: 17, hz: 16, lv: 2 },
  { id: 'shop', x: 130, z: 265, hx: 20, hz: 17, lv: 1 }, { id: 'cabin', x: 150, z: -260, hx: 14, hz: 14, lv: 5 }, { id: 'tower', x: 245, z: 5, hx: 11, hz: 11, lv: 4 }, { id: 'house', x: -260, z: 40, hx: 17, hz: 16, lv: 2 },
  { id: 'boathouse', x: -85, z: -65, hx: 14, hz: 12, lv: 1, fix: 1 }, { id: 'cabin', x: -290, z: -190, hx: 14, hz: 14, lv: 4 }, { id: 'house', x: 230, z: 215, hx: 17, hz: 16, lv: 2 }, { id: 'ruin', x: 80, z: -200, hx: 16, hz: 16, lv: 5 },
  { id: 'ruin', x: -170, z: -10, hx: 14, hz: 14, lv: 2 }, { id: 'cabin', x: 330, z: -90, hx: 14, hz: 14, lv: 3 }, { id: 'shop', x: -20, z: 150, hx: 20, hz: 17, lv: 2 }, { id: 'radio', x: 375, z: -215, hx: 13, hz: 13, lv: 8 },
];
const LAKE = { x: -125, z: -95, r: 58 };

const p = (id) => PLACES.find((q) => q.id === id);
// w: width, kind: asphalt or dirt
export const ROADS = [
  { w: 9, kind: 'asphalt', pts: [[-55, 20], [-90, 40], [-120, 95], [-150, 150]] }, { w: 9, kind: 'asphalt', pts: [[95, 20], [130, 45], [150, 90], [165, 118]] }, { w: 9, kind: 'asphalt', pts: [[205, 150], [235, 140], [250, 112]] },
  { w: 9, kind: 'asphalt', pts: [[20, 85], [10, 120], [5, 180], [-10, 240], [-30, 305]] }, { w: 9, kind: 'asphalt', pts: [[20, -45], [45, -75], [80, -120], [120, -155]] }, { w: 9, kind: 'asphalt', pts: [[165, 185], [150, 215], [125, 240], [80, 290], [30, 335]] },
  { w: 8, kind: 'asphalt', pts: [[-270, -65], [-215, -20], [-170, 25], [-110, 45], [-90, 40]] }, { w: 8, kind: 'asphalt', pts: [[270, -160], [300, -140], [300, -60], [285, 0], [305, 45]] }, { w: 6, kind: 'dirt', pts: [[195, -220], [215, -250], [245, -285]] },
  { w: 5, kind: 'dirt', pts: [[80, -120], [60, -180], [45, -230], [30, -270]] }, { w: 5, kind: 'dirt', pts: [[-105, -230], [-60, -240], [-25, -290]] }, { w: 5, kind: 'dirt', pts: [[-165, -180], [-200, -120], [-215, -70], [-215, -20]] }, { w: 5, kind: 'dirt', pts: [[-225, 105], [-235, 60], [-215, -20]] },
  { w: 5, kind: 'dirt', pts: [[-225, 235], [-170, 280], [-120, 320]] }, { w: 5, kind: 'dirt', pts: [[-305, 170], [-350, 120], [-345, 40], [-330, -10]] }, { w: 5, kind: 'dirt', pts: [[-165, -180], [-120, -170], [-60, -155]] },
];

export function makeIsland(seed = 7) {
  const n1 = makeNoise2D(seed), n2 = makeNoise2D(seed + 11), n3 = makeNoise2D(seed + 23), rng = makeRng(seed);
  const h = new Float32Array(V * V), pads = [...PLACES, ...SPOTS].map((q) => ({ ...q, y: q.lv * LVL }));
  // ---- raw land
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const x = i * S - H, z = j * S - H, r = Math.hypot(x, z), a = Math.atan2(z, x);
      const q = Math.atan2(Math.sin(a + 0.74), Math.cos(a + 0.74)), R = 428 + 34 * n1(Math.cos(a) * 1.5 + 3, Math.sin(a) * 1.5) + 14 * n1(Math.cos(a) * 5, Math.sin(a) * 5 + 9) + 62 * Math.exp(-q * q * 7);
      const land = R - r; // metres from the shore
      if (land < -60) { h[j * V + i] = -14; continue; }
      let y = land < 0 ? land * 0.22 : Math.min(3.4, land * 0.085) + smoothstep(34, 130, land) * 5;
      if (land > 20) {
        const g = smoothstep(30, 120, land);
        y += g * (fbm(n1, x * 0.0052, z * 0.0052, 4) * 9 + 3.5);
        y += g * Math.max(0, n2(x * 0.0035 + 5, z * 0.0035)) * 11;
        const mt = (cx, cz, rad, ht) => { const d = Math.hypot(x - cx, z - cz) / rad; if (d > 1) return 0; const k = (1 - d * d) ** 1.6; return ht * k * (0.82 + 0.34 * (1 - Math.abs(n3(x * 0.014, z * 0.014))) - 0.12); };
        y += mt(318, -322, 170, 62) + mt(25, -330, 105, 24) + mt(-330, -270, 120, 34) + mt(-365, 270, 95, 24) + mt(390, -20, 70, 14);
      }
      // the lake and its island
      const ld = Math.hypot((x - LAKE.x) * 0.86, z - LAKE.z) + 7 * n1(x * 0.03, z * 0.03);
      if (ld < LAKE.r + 44) y = lerp(-3.2 + 3.2 * smoothstep(LAKE.r - 26, LAKE.r + 1, ld) + 2.2 * smoothstep(LAKE.r, LAKE.r + 12, ld), y, smoothstep(LAKE.r + 6, LAKE.r + 44, ld));
      const isl = Math.hypot(x + 140, z + 105);
      if (isl < 15) y = Math.max(y, 2.4 * (1 - (isl / 15) ** 2) + 0.2);
      h[j * V + i] = y;
    }
  }
  const at = (x, z) => { const u = clamp((x + H) / S, 0, N - 1e-4), v = clamp((z + H) / S, 0, N - 1e-4), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * V + i; return lerp(lerp(h[k], h[k + 1], f), lerp(h[k + V], h[k + V + 1], f), g); };
  // ---- flat pads
  const padAt = new Int8Array(V * V).fill(-1);
  for (const q of pads) { // each pad sits near the height of the land it replaces, on a whole storey
    let sum = 0, c = 0;
    for (let a = -1; a <= 1; a += 0.25) for (let b = -1; b <= 1; b += 0.25) { sum += at(q.x + a * q.hx, q.z + b * q.hz); c++; }
    if (!q.fix) q.lv = clamp(Math.round(sum / c / LVL), 1, 12);
    q.y = q.lv * LVL;
  }
  pads.forEach((q, n) => {
    const m = n < PLACES.length ? 40 : 20;
    for (let j = Math.max(0, ((q.z - q.hz - m + H) / S) | 0); j <= Math.min(N, ((q.z + q.hz + m + H) / S + 1) | 0); j++) {
      for (let i = Math.max(0, ((q.x - q.hx - m + H) / S) | 0); i <= Math.min(N, ((q.x + q.hx + m + H) / S + 1) | 0); i++) {
        const x = i * S - H, z = j * S - H, dx = Math.max(0, Math.abs(x - q.x) - q.hx), dz = Math.max(0, Math.abs(z - q.z) - q.hz), d = Math.max(0, Math.hypot(dx, dz) * (1 + 0.45 * n1(x * 0.021, z * 0.021 + n)) - 0.5), k = j * V + i;
        if (Math.hypot(dx, dz) < 1) padAt[k] = n;
        h[k] = lerp(q.y, h[k], smoothstep(0.6, m, d));
      }
    }
  });
  // ---- roads: smooth the height along each one, then ease the ground onto it
  const roadD = new Float32Array(V * V).fill(99), roadK = new Uint8Array(V * V);
  for (const rd of ROADS) {
    const P = [];
    for (let k = 0; k < rd.pts.length - 1; k++) {
      const [p0, p1, p2, p3] = [rd.pts[Math.max(0, k - 1)], rd.pts[k], rd.pts[k + 1], rd.pts[Math.min(rd.pts.length - 1, k + 2)]], L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.round(L / 3));
      for (let s = 0; s < n; s++) { const t = s / n, c = (a, b, d, e) => 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); P.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]); }
    }
    P.push(rd.pts[rd.pts.length - 1].slice());
    let y = P.map(([x, z]) => Math.max(1.3, at(x, z)));
    for (let it = 0; it < 26; it++) y = y.map((v, k) => (k === 0 || k === y.length - 1 ? v : (y[k - 1] + v * 2 + y[k + 1]) / 4));
    rd.path = P.map(([x, z], k) => [x, y[k], z]);
    const w = rd.w / 2 + 0.6, m = w + 9;
    for (let k = 0; k < P.length - 1; k++) {
      const [ax, az] = P[k], [bx, bz] = P[k + 1];
      for (let j = Math.max(0, ((Math.min(az, bz) - m + H) / S) | 0); j <= Math.min(N, ((Math.max(az, bz) + m + H) / S + 1) | 0); j++) {
        for (let i = Math.max(0, ((Math.min(ax, bx) - m + H) / S) | 0); i <= Math.min(N, ((Math.max(ax, bx) + m + H) / S + 1) | 0); i++) {
          const x = i * S - H, z = j * S - H, q = distToSegment(x, z, ax, az, bx, bz), id = j * V + i;
          if (q.d < roadD[id] + rd.w / 2) { const e = q.d - rd.w / 2; if (e < roadD[id]) { roadD[id] = e; roadK[id] = rd.kind === 'dirt' ? 2 : 1; rd._y ||= new Map(); rd._y.set(id, [q.d, lerp(y[k], y[k + 1], q.t)]); } }
        }
      }
    }
  }
  for (const rd of ROADS) {
    if (!rd._y) continue;
    for (const [id, [d, y]] of rd._y) if (padAt[id] < 0) h[id] = lerp(y, h[id], smoothstep(rd.w / 2 + 0.8, rd.w / 2 + 8, d));
    delete rd._y;
  }
  return { h, V, N, S, H, pads, roadD, roadK, padAt, at, rng, n1, n2, n3, lake: LAKE };
}

// Ground colour (sRGB) + occlusion, and material weights: R grass, G dirt, B sand or snow, A grass blade density.
export function paintGround(isl, size, marks) {
  const { h, V, S, H, n1, n2, roadD, roadK, padAt, pads } = isl, col = new Uint8Array(size * size * 4), spl = new Uint8Array(size * size * 4), st = MAP.size / size;
  const T = 256, tn = new Float32Array(T * T), tm = new Float32Array(T * T), rnd = makeRng(99), lat = Float32Array.from({ length: 4096 }, () => rnd() * 2 - 1);
  const oct = (i, j, c) => { const u = i / c, v = j / c, a = u | 0, b = v | 0, w = T / c, f = u - a, g = v - b, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), L = (x, y) => lat[((y % w) * 61 + (x % w) * 7 + c * 131) & 4095]; return lerp(lerp(L(a, b), L(a + 1, b), p), lerp(L(a, b + 1), L(a + 1, b + 1), p), q); };
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { tn[j * T + i] = oct(i, j, 32) * 0.62 + oct(i, j, 16) * 0.4 + oct(i, j, 8) * 0.22; tm[j * T + i] = rnd() * 1.4 - 0.7; }
  const nz = (x, z, f) => tn[(((z * f) & 255) << 8) | ((x * f) & 255)], fine = (i, j) => tm[((j & 255) << 8) | (i & 255)];
  const GA = [98, 156, 56], GB = [74, 136, 54], GC = [138, 166, 64], DI = [178, 138, 88], SA = [206, 180, 130], SN = [206, 220, 238], WT = [222, 184, 82], RO = [140, 134, 128];
  for (let j = 0; j < size; j++) {
    const z = (j + 0.5) * st - H, v = clamp((z + H) / S, 0, V - 1.001), jj = v | 0, g = v - jj;
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * st - H, u = clamp((x + H) / S, 0, V - 1.001), ii = u | 0, f = u - ii, k = jj * V + ii, o = (j * size + i) * 4;
      const bl = (A) => (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + V] * (1 - f) + A[k + V + 1] * f) * g;
      const y = bl(h), sl = Math.hypot(h[k + 1] - h[k], h[k + V] - h[k]) / S, a = nz(x + 4000, z + 4000, 0.9), b = nz(x + 900, z + 5000, 0.33), c = fine(i, j);
      const t1 = clamp(0.5 + b * 0.95, 0, 1), t2 = clamp(a * 1.5 - 0.35, 0, 1);
      let r = lerp(lerp(GB[0], GA[0], t1), GC[0], t2), gg = lerp(lerp(GB[1], GA[1], t1), GC[1], t2), bb = lerp(lerp(GB[2], GA[2], t1), GC[2], t2), wg = 1, wd = 0, ws = 0, den = 1;
      const mixTo = (C, w) => { r = lerp(r, C[0], w); gg = lerp(gg, C[1], w); bb = lerp(bb, C[2], w); };
      // worn earth patches
      const e = smoothstep(0.62, 0.8, nz(x + 2200, z + 3100, 1.6) + c * 0.08) * 0.8; mixTo(DI, e); wd += e; wg -= e;
      // beach
      const sd = smoothstep(3.1 + a * 1.1, 1.7 + a * 0.9, y); mixTo(SA, sd); wg *= 1 - sd; wd *= 1 - sd; ws = sd;
      if (y < 0) { const q = clamp(-y / 6, 0, 1); r = lerp(r, 120, q * 0.6); gg = lerp(gg, 170, q * 0.4); }
      // snow on the north-east mountain
      const cold = smoothstep(190, 120, Math.hypot(x - 330, z + 330) + b * 34), snow = smoothstep(23 + a * 5, 31 + a * 5, y) * smoothstep(210, 160, Math.hypot(x - 330, z + 330)) + smoothstep(40, 48, y + a * 3); const sn = Math.min(1, snow * 0.98 + cold * 0.25 * smoothstep(20, 28, y)); mixTo(SN, sn); wg *= 1 - sn; wd *= 1 - sn; ws = Math.max(ws * (1 - sn), sn);
      // fields around the farm
      if (x > -330 && x < -120 && z > 95 && z < 245) { const inb = padAt[(jj + (g > 0.5 ? 1 : 0)) * V + ii + (f > 0.5 ? 1 : 0)] < 0 ? 1 : 0; if (inb) { const row = (Math.sin(x * 2.1) * 0.5 + 0.5) * 0.28, w = smoothstep(0, 6, Math.min(x + 330, -120 - x, z - 95, 245 - z)) * 0.0; mixTo(WT, w * (0.8 + row)); } }
      // paths and road edges
      const rd = bl(roadD), dirt = roadK[k] === 2; const w = dirt ? smoothstep(0.9 + a * 1.2, -0.7, rd + c * 0.4) : smoothstep(1.7 + a, 0.2, rd + c * 0.4) * 0.85; mixTo(DI, w); wg *= 1 - w; wd = Math.max(wd * (1 - w), w); ws *= 1 - w;
      den = wg > 0.55 ? smoothstep(0.55, 0.8, wg) * smoothstep(0.75, 0.45, sl) : 0; if (rd < 1.5) den = 0;
      const sh = 1 + c * 0.05 + a * 0.03;
      col[o] = clamp(r * sh, 0, 255); col[o + 1] = clamp(gg * sh, 0, 255); col[o + 2] = clamp(bb * sh, 0, 255); col[o + 3] = 255;
      spl[o] = wg * 255; spl[o + 1] = clamp(wd, 0, 1) * 255; spl[o + 2] = ws * 255; spl[o + 3] = den * 255;
    }
  }
  // marks: rectangles painted afterwards { x0, z0, x1, z1, c: [r,g,b]|null, grass: 0|1, ao, soft, dirt }
  for (const m of marks || []) {
    const s = m.soft ?? 1.4, X0 = Math.max(0, Math.floor((m.x0 - s + H) / st)), X1 = Math.min(size - 1, Math.ceil((m.x1 + s + H) / st)), Z0 = Math.max(0, Math.floor((m.z0 - s + H) / st)), Z1 = Math.min(size - 1, Math.ceil((m.z1 + s + H) / st));
    for (let j = Z0; j <= Z1; j++) for (let i = X0; i <= X1; i++) {
      const x = (i + 0.5) * st - H, z = (j + 0.5) * st - H, d = Math.hypot(Math.max(m.x0 - x, 0, x - m.x1), Math.max(m.z0 - z, 0, z - m.z1)), w = 1 - smoothstep(0, s, d + (m.rough ? fine(i, j) * m.rough : 0)), o = (j * size + i) * 4;
      if (w <= 0) continue;
      if (m.c) { const stripe = m.rows ? 0.86 + 0.14 * Math.sin((m.rows === 'x' ? z : x) * 2.6) : 1; for (let q = 0; q < 3; q++) col[o + q] = lerp(col[o + q], m.c[q] * stripe * (1 + fine(i, j) * 0.05), w * (m.a ?? 1)); }
      if (m.ao !== undefined) col[o + 3] = Math.min(col[o + 3], lerp(255, m.ao * 255, w));
      if (m.grass === 0) { spl[o + 3] = lerp(spl[o + 3], 0, Math.min(1, w * 2)); }
      if (m.dirt) { spl[o] = lerp(spl[o], 0, w); spl[o + 1] = lerp(spl[o + 1], 255, w); spl[o + 2] = lerp(spl[o + 2], 0, w); }
      if (m.den !== undefined) spl[o + 3] = lerp(spl[o + 3], m.den * 255, w);
    }
  }
  return { col, spl };
}
