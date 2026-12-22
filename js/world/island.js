// The island: heights, ground colours, places and roads. Pure data, so it also runs outside the browser.
import { makeNoise2D, fbm, smoothstep, clamp, lerp, makeRng, distToSegment } from '../core/util.js';
import { MAP, LVL } from '../config.js';

export const N = MAP.size / MAP.step; // cells per side
const S = MAP.step, H = MAP.half, V = N + 1;

// ---------- regions: each corner of the island has its own ground and trees ----------
const bell = (x, z, cx, cz, r0, r1) => 1 - smoothstep(r0, r1, Math.hypot(x - cx, z - cz));
export const RIFT = { x: -98, z: 136, r: 27 }, FALLS = { x: -46, z: -118, r: 33 };
export const coldAt = (x, z) => Math.max(bell(x, z, 205, -236, 92, 118), bell(x, z, 10, -238, 66, 100));
export function regionAt(x, z) {
  return { cold: coldAt(x, z), autumn: bell(x, z, 150, -112, 82, 128), desert: Math.max(bell(x, z, -205, 40, 66, 96), bell(x, z, -222, 152, 48, 76)), rift: bell(x, z, RIFT.x, RIFT.z, 34, 58), cherry: bell(x, z, -88, -76, 58, 84), pine: bell(x, z, -150, -178, 92, 124) };
}

// x, z: centre (multiples of 5); hx, hz: half size of the flat pad
export const PLACES = [
  { id: 'city', name: 'Neon Heights', x: 10, z: 10, hx: 75, hz: 65, lv: 2, fix: 1 },
  { id: 'suburb', name: 'Maple Grove', x: 135, z: -130, hx: 75, hz: 60, lv: 3, fix: 1 },
  { id: 'harbor', name: 'Harbor Point', x: 200, z: 65, hx: 65, hz: 65, lv: 1, fix: 1 },
  { id: 'camp', name: 'Timberline Camp', x: -135, z: -170, hx: 60, hz: 50, lv: 2, fix: 1 },
  { id: 'castle', name: 'Frostcrown Keep', x: 10, z: -220, hx: 50, hz: 45, lv: 10, fix: 1 },
  { id: 'cove', name: 'Thrill Pier', x: -35, z: 220, hx: 75, hz: 35, lv: 1, fix: 1 },
  { id: 'gas', name: 'Pit Stop', x: 115, z: 185, hx: 40, hz: 35, lv: 2 },
  { id: 'yard', name: 'Rusty Yard', x: -190, z: 40, hx: 60, hz: 55, lv: 2 },
];
export const SPOTS = [ // lone houses and landmarks
  { id: 'cabin', look: 'log', x: -40, z: -122, hx: 13, hz: 13, lv: 9, fix: 1 }, { id: 'ruin', look: 'castle', x: -20, z: 130, hx: 15, hz: 15, lv: 2 }, { id: 'tower', look: 'tower', x: -95, z: 75, hx: 11, hz: 11, lv: 4 },
  { id: 'barn', look: 'barn', x: -165, z: 155, hx: 22, hz: 20, lv: 2 }, { id: 'shop', look: 'shopT', x: 80, z: 128, hx: 20, hz: 17, lv: 2 },
  { id: 'boathouse', look: 'tealB', x: -70, z: -75, hx: 12, hz: 10, lv: 1, fix: 1 }, { id: 'cabin', look: 'logRed', x: 250, z: -45, hx: 14, hz: 14, lv: 2 },
  { id: 'radio', look: 'metal', x: 90, z: -205, hx: 12, hz: 12, lv: 8, fix: 1 }, { id: 'cabin', look: 'log', x: -235, z: -45, hx: 14, hz: 12, lv: 1 },
];
// flat shoulders for the river bridges: the deck runs between each pair
export const BRIDGES = [{ x: -170, z0: -100, z1: -50, lv: 1 }];
const LAKE = { x: -105, z: -72, r: 34 };
const RIVER = [[-128, -74], [-150, -76], [-172, -74], [-200, -80], [-228, -86], [-262, -84], [-330, -92]];

const p = (id) => PLACES.find((q) => q.id === id);
// w: width, kind: asphalt or dirt
export const ROADS = [
  { w: 9, kind: 'asphalt', pts: [[85, 10], [105, 18], [118, 44], [135, 60]] }, { w: 9, kind: 'asphalt', pts: [[10, 75], [16, 105], [40, 160], [75, 186]] }, { w: 9, kind: 'asphalt', pts: [[155, 186], [182, 178], [192, 155], [180, 130]] },
  { w: 9, kind: 'asphalt', pts: [[10, -55], [22, -85], [40, -118], [60, -132]] }, { w: 9, kind: 'asphalt', pts: [[210, -132], [224, -112], [222, -60], [212, -28], [208, 0]] }, { w: 9, kind: 'asphalt', pts: [[-65, 10], [-85, 26], [-108, 38], [-130, 39]] },
  { w: 8, kind: 'asphalt', pts: [[75, 189], [50, 200], [40, 205]] }, { w: 6, kind: 'dirt', pts: [[-170, -15], [-170, -34], [-170, -50]] }, { w: 6, kind: 'dirt', pts: [[-170, -100], [-168, -112], [-160, -122]] },
  { w: 5, kind: 'dirt', pts: [[135, -190], [122, -200], [102, -204]] }, { w: 5, kind: 'dirt', pts: [[-75, -165], [-52, -166], [-24, -158], [-4, -150]] }, { w: 7, kind: 'dirt', pts: [[34, -108], [12, -118], [-8, -132], [-2, -150], [10, -164], [10, -176]] }, { w: 5, kind: 'dirt', pts: [[-190, 95], [-180, 118], [-165, 135]] },
  { w: 5, kind: 'dirt', pts: [[-150, 165], [-120, 178], [-108, 205]] }, { w: 5, kind: 'dirt', pts: [[22, -85], [2, -92], [-16, -106], [-28, -120]] }, { w: 5, kind: 'dirt', pts: [[-85, 26], [-92, 50], [-95, 65]] },
];

export function makeIsland(seed = 7) {
  const n1 = makeNoise2D(seed), n2 = makeNoise2D(seed + 11), n3 = makeNoise2D(seed + 23), rng = makeRng(seed);
  const h = new Float32Array(V * V), pads = [...PLACES, ...SPOTS, ...BRIDGES.flatMap((b) => [b.z0 - 7, b.z1 + 7].map((z) => ({ id: 'bridge', x: b.x, z, hx: 7, hz: 7, lv: b.lv, fix: 1 })))].map((q) => ({ ...q, y: q.lv * LVL }));
  // ---- raw land
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const x = i * S - H, z = j * S - H, r = Math.hypot(x, z), a = Math.atan2(z, x);
      const lobe = (at, k, w) => { const q = Math.atan2(Math.sin(a - at), Math.cos(a - at)); return k * Math.exp(-q * q * w); };
      const R = 272 + 22 * n1(Math.cos(a) * 1.5 + 3, Math.sin(a) * 1.5) + 11 * n1(Math.cos(a) * 5, Math.sin(a) * 5 + 9) + lobe(-0.83, 62, 7) + lobe(-2.25, 26, 7) + lobe(2.4, 22, 6) + lobe(1.02, 16, 9);
      const land = R - r; // metres from the shore
      if (land < -60) { h[j * V + i] = -14; continue; }
      let y = land < 0 ? land * 0.22 : Math.min(3.4, land * 0.1) + smoothstep(26, 90, land) * 3.6;
      if (land > 14) {
        const g = smoothstep(22, 90, land);
        y += g * (fbm(n1, x * 0.0085, z * 0.0085, 4) * 10 + 3.2);
        y += g * Math.max(0, n2(x * 0.0075 + 5, z * 0.0075)) * 15;
        const mt = (cx, cz, rad, ht) => { const d = Math.hypot(x - cx, z - cz) / rad; if (d > 1) return 0; const k = (1 - d * d) ** 1.6; const rg = 1 - Math.abs(n3(x * 0.017, z * 0.017)), rf = 1 - Math.abs(n1(x * 0.045 + 7, z * 0.045)); return ht * k * (0.62 + 0.34 * rg * rg + 0.10 * rf); };
        const peak = (cx, cz, rad, ht) => { const d = Math.hypot(x - cx, z - cz) / rad; if (d > 1) return 0; const rg = 1 - Math.abs(n3(x * 0.021 + 3, z * 0.021)), rf = 1 - Math.abs(n1(x * 0.06, z * 0.06 + 5)); return ht * ((1 - d) ** 1.45 * 0.80 + (1 - d) * d * (rg * 0.62 + rf * 0.24)); };
        // rock tables with sheer sides
        const mesa = (cx, cz, rad, ht) => { const d = Math.hypot(x - cx, z - cz) + 5 * n2(x * 0.05, z * 0.05) + 1.6 * n1(x * 0.16, z * 0.16); return ht * (1 - smoothstep(rad - 4, rad + 3.5, d)) + ht * 0.16 * (1 - smoothstep(rad, rad + 20, d)); };
        y += smoothstep(10, 60, land) * (peak(208, -242, 122, 118) + peak(252, -205, 70, 42)  + mt(10, -246, 104, 46) + peak(-225, -208, 88, 74) + mt(-62, -214, 58, 30));
        y = Math.max(y, mesa(FALLS.x, FALLS.z, FALLS.r - 3, 34), mesa(-240, 152, 21, 33), mesa(-206, 194, 15, 42), mesa(-250, 108, 10, 24), mesa(96, -72, 13, 19), mesa(180, -22, 15, 22));
        { const d = Math.hypot(x - RIFT.x, z - RIFT.z) + 2.5 * n1(x * 0.09, z * 0.09); if (d < 46) y = d < RIFT.r ? lerp(1.5, y + 5, smoothstep(5, RIFT.r, d)) : y + 5 * (1 - smoothstep(RIFT.r, 46, d)); }
      }
      // the lake, with an outlet to the sea wide enough for boats
      const ld = Math.hypot((x - LAKE.x) * 0.8, z - LAKE.z) + 4 * n1(x * 0.04, z * 0.04);
      let rv = 99;
      for (let k = 0; k < RIVER.length - 1; k++) rv = Math.min(rv, distToSegment(x, z, RIVER[k][0], RIVER[k][1], RIVER[k + 1][0], RIVER[k + 1][1]).d);
      const wd = Math.min(ld - LAKE.r, rv + 2.2 * n1(x * 0.05, z * 0.05) - 10);
      if (wd < 26) y = lerp(Math.min(y, -3 + 3 * smoothstep(-13, 0.5, wd) + 2.6 * smoothstep(0, 9, wd)), y, smoothstep(5, 26, wd));
      const isl = Math.hypot(x + 112, z + 70);
      if (isl < 9) y = Math.max(y, 1.7 * (1 - (isl / 9) ** 2) + 0.1);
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
    const m = n < PLACES.length ? 26 : q.id === 'bridge' ? 9 : 15;
    for (let j = Math.max(0, ((q.z - q.hz - m + H) / S) | 0); j <= Math.min(N, ((q.z + q.hz + m + H) / S + 1) | 0); j++) {
      for (let i = Math.max(0, ((q.x - q.hx - m + H) / S) | 0); i <= Math.min(N, ((q.x + q.hx + m + H) / S + 1) | 0); i++) {
        const x = i * S - H, z = j * S - H, dx = Math.max(0, Math.abs(x - q.x) - q.hx), dz = Math.max(0, Math.abs(z - q.z) - q.hz), d = Math.max(0, Math.hypot(dx, dz) * (1 + 0.35 * n1(x * 0.03, z * 0.03 + n)) - 0.5), k = j * V + i;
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
    let y = P.map(([x, z]) => Math.max(1.6, at(x, z)));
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
  const GA = [92, 118, 54], GB = [66, 94, 46], GC = [128, 132, 68], DI = [140, 106, 72], SA = [226, 202, 152], SN = [226, 234, 246], AU = [150, 108, 70], RD = [180, 128, 98], RD2 = [156, 104, 78], VI = [92, 80, 134], CH = [206, 150, 156];
  for (let j = 0; j < size; j++) {
    const z = (j + 0.5) * st - H, v = clamp((z + H) / S, 0, V - 1.001), jj = v | 0, g = v - jj;
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * st - H, u = clamp((x + H) / S, 0, V - 1.001), ii = u | 0, f = u - ii, k = jj * V + ii, o = (j * size + i) * 4;
      const bl = (A) => (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + V] * (1 - f) + A[k + V + 1] * f) * g;
      const y = bl(h), sl = Math.hypot(h[k + 1] - h[k], h[k + V] - h[k]) / S, a = nz(x + 4000, z + 4000, 0.9), b = nz(x + 900, z + 5000, 0.33), c = fine(i, j);
      const t1 = clamp(0.5 + b * 0.95, 0, 1), t2 = clamp(a * 1.5 - 0.35, 0, 1);
      let r = lerp(lerp(GB[0], GA[0], t1), GC[0], t2), gg = lerp(lerp(GB[1], GA[1], t1), GC[1], t2), bb = lerp(lerp(GB[2], GA[2], t1), GC[2], t2), wg = 1, wd = 0, ws = 0, den = 1;
      const mixTo = (C, w) => { r = lerp(r, C[0], w); gg = lerp(gg, C[1], w); bb = lerp(bb, C[2], w); };
      const Q = x > -999 && regionAt(x + a * 9, z + b * 9);
      mixTo(AU, Q.autumn * clamp(0.42 + b * 0.7 + c * 0.05, 0, 0.62)); mixTo(VI, Q.rift * 0.86); mixTo(CH, Q.cherry * smoothstep(0.38, 0.62, a + c * 0.16) * 0.7); if (Q.pine) mixTo([58, 84, 44], Q.pine * 0.7);
      if (Q.desert) { mixTo(t1 > 0.5 ? RD : RD2, Q.desert * 0.94); wd = Q.desert * 0.9; wg = 1 - wd; }
      // worn earth patches
      const e = smoothstep(0.70, 0.86, nz(x + 2200, z + 3100, 1.6) + c * 0.08) * 0.7 * (1 - Q.rift); mixTo(DI, e); wd += e; wg -= e;
      // beach
      const sd = smoothstep(3.1 + a * 1.1, 1.7 + a * 0.9, y); mixTo(SA, sd); wg *= 1 - sd; wd *= 1 - sd; ws = sd;
      if (y < 0) { const q = clamp(-y / 6, 0, 1); r = lerp(r, 120, q * 0.6); gg = lerp(gg, 170, q * 0.4); }
      // snow on the north-east mountain
      const snow = smoothstep(17 + a * 6 + b * 5, 23 + a * 6 + b * 5, y) * Q.cold + smoothstep(52, 58, y + a * 4 + b * 5); const sn = Math.min(1, snow) * 0.98; mixTo(SN, sn); wg *= 1 - sn; wd *= 1 - sn; ws = Math.max(ws * (1 - sn), sn);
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
