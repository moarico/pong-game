// The ruined temple on Skyhold: a stepped dais around a pool of light, a broken ring of fluted columns,
// paved paths, two gate arches and low walls to fight around. Everything is cut from the same photographed stone as the towns.
import { Mason, BLOCK, RUBBLE, WORN, PALE, WARM, DARK, MOSS } from './mason.js';

export const DAIS = 8.6, RISE = 0.34; // width of the lowest step, height of each

// S: { x, y, z, r }, block: adds something solid, rng: random numbers that stay the same
export function temple(S, block, rng) {
  const { x, y, z } = S, g = new Mason(x, y, z), loot = [], chests = [], fires = [], plants = [], solid = (cx, cz, r, y0, y1, n = 7) => { for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n * 2 - 1) * r, w = Math.sqrt(r * r - u * u), h = r / n; block(cx - w, y0, cz + u - h, cx + w, y1, cz + u + h); } };
  const at = (a, d, h = 0) => [x + Math.cos(a) * d, y + h, z + Math.sin(a) * d], shade = (c) => { const k = 0.86 + rng() * 0.26; return c.map((q) => q * k); };

  // three steps up to the pool
  for (let i = 0; i < 3; i++) { const R = DAIS - i * 0.95, h = RISE * (i + 1); g.drum([x, y, z], [[h - RISE - 0.1, R], [h - 0.05, R], [h, R - 0.06]], 40, BLOCK, i % 2 ? WARM : PALE, { foot: 0.55 }); solid(x, z, R - 0.05, y - 1, y + h, 9); }
  const top = y + RISE * 3; g.drum([x, top, z], [[0, 2.9], [0.42, 2.8], [0.5, 2.65], [0.5, 2.25], [0.12, 2.15]], 32, WORN, PALE, { foot: 0.5 }); solid(x, z, 2.8, top, top + 0.48, 7);

  // paths of worn flagstones to the four edges, each stone a little out of true
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, C = Math.cos(a), N = Math.sin(a); for (let d = DAIS + 0.5; d < 17.4; d += 1.12) for (const s of [-1, 0, 1]) { if (rng() < 0.07 + (d - 9) * 0.012) continue; const o = s * 1.02 + (rng() - 0.5) * 0.08; g.slab([x + C * d - N * o, y + 0.03 + rng() * 0.05, z + N * d + C * o], [0.5, 0.09, 0.47], [(rng() - 0.5) * 0.05, -a + (rng() - 0.5) * 0.07, (rng() - 0.5) * 0.05], rng() < 0.6 ? WORN : BLOCK, shade(rng() < 0.25 ? MOSS : PALE), 0.6); } }

  // the ring of columns, with the beams that still stand on them
  const R = 11.4, H = [7.4, 7.4, 7.4, 2.6, 7.4, 7.4, 4.3, 7.4], ang = (k) => k * Math.PI / 4 + Math.PI / 8;
  H.forEach((h, k) => {
    const [cx, , cz] = at(ang(k), R), full = h > 7, b = 0.75;
    g.column(cx, y, cz, h, -ang(k), full, shade(PALE));
    block(cx - b, y - 1, cz - b, cx + b, y + h, cz + b);
  });
  const beam = (k, part = 1) => { const a = at(ang(k), R), b = at(ang(k + 1), R), w = Math.hypot(b[0] - a[0], b[2] - a[2]) * part, e = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), m = [a[0] + (b[0] - a[0]) * part / 2, 0, a[2] + (b[2] - a[2]) * part / 2], u = w / 2 + (part < 1 ? 0 : 0.5); for (const [h, t, d, l] of [[7.75, 0.38, 0.66, BLOCK], [8.32, 0.2, 0.58, WORN], [8.66, 0.16, 0.92, BLOCK]]) g.slab([m[0], y + h - 0.02, m[2]], [u - (l === WORN ? 0.1 : 0), t, d], [0, e, 0], l, l === WORN ? WARM : PALE); const n = Math.round(w / 0.62); for (let i = 0; i < n; i++) { const q = (i + 0.5) / n - 0.5; for (const s of [-1, 1]) g.slab([m[0] + Math.cos(e) * q * w + Math.sin(e) * s * 0.62, y + 8.32, m[2] - Math.sin(e) * q * w + Math.cos(e) * s * 0.62], [0.13, 0.16, 0.06], [0, e, 0], WORN, PALE); } for (let i = 0; i <= 8; i++) { const q = i / 8 - 0.5, X = m[0] + Math.cos(e) * q * w, Z = m[2] - Math.sin(e) * q * w; block(X - 0.65, y + 7.35, Z - 0.65, X + 0.65, y + 8.8, Z + 0.65); } };
  beam(0); beam(1); beam(4); beam(7);
  { const a = at(ang(2), R), b = at(ang(3), R); g.slab([a[0] * 0.62 + b[0] * 0.38, y + 1.5, a[2] * 0.62 + b[2] * 0.38], [2.5, 0.4, 0.62], [0, Math.atan2(-(b[2] - a[2]), b[0] - a[0]), -0.42], BLOCK, shade(PALE), 0.7); const c = [a[0] * 0.62 + b[0] * 0.38, a[2] * 0.62 + b[2] * 0.38]; block(c[0] - 1.2, y - 1, c[1] - 1.2, c[0] + 1.2, y + 1.7, c[1] + 1.2); }

  // a column that came down across the grass, in pieces
  { const a = ang(6), yaw = 0.7, [bx, , bz] = at(a - 0.05, 14.6), dx = Math.sin(yaw + Math.PI / 2), dz = Math.cos(yaw + Math.PI / 2); [[-2.1, 1.7], [0.0, 1.9], [2.2, 1.5]].forEach(([o, l], i) => { const c = [bx + dx * o, y + 0.6 + (i - 1) * 0.02, bz + dz * o], t = Math.atan2(dx, dz) + (i - 1) * 0.12; g.drum([c[0] - Math.sin(t) * l / 2, c[1], c[2] - Math.cos(t) * l / 2], [[0, 0.02], [0.01, 0.62], [l, 0.62]], 28, WORN, shade(PALE), { flute: 0.13, e: [Math.PI / 2, t, 0] }); block(c[0] - 0.85, y - 1, c[2] - 0.85, c[0] + 0.85, y + 1.15, c[2] + 0.85); }); }

  // gates over the north and south paths: two piers and a ring of wedge stones
  for (const s of [-1, 1]) {
    const Z = z + s * 16.6; for (const m of [-1, 1]) { const X = x + m * 2.55; g.slab([X, y + 0.3, Z], [0.95, 0.4, 0.95], [0, 0, 0], BLOCK, PALE, 0.5); for (let i = 0; i < 5; i++) g.slab([X, y + 0.95 + i * 0.62, Z], [0.72 - (i % 2) * 0.05, 0.31, 0.74 - (i % 2) * 0.05], [0, (rng() - 0.5) * 0.05, 0], BLOCK, shade(PALE)); g.slab([X, y + 4.06, Z], [0.9, 0.14, 0.9], [0, 0, 0], WORN, WARM); block(X - 0.8, y - 1, Z - 0.8, X + 0.8, y + 4.2, Z + 0.8); }
    for (let i = 0; i < 11; i++) { if (s > 0 && (i === 6 || i === 7 || i === 8)) continue; const a = ((i + 0.5) / 11) * Math.PI, key = i === 5; g.slab([x + Math.cos(a) * 2.5, y + 4.2 + Math.sin(a) * 2.5, Z], [key ? 0.62 : 0.5, 0.36, key ? 0.72 : 0.6], [0, 0, a], WORN, shade(key ? WARM : PALE)); const X = x + Math.cos(a) * 2.5, Y = y + 4.2 + Math.sin(a) * 2.5; block(X - 0.42, Y - 0.42, Z - 0.6, X + 0.42, Y + 0.42, Z + 0.6); }
    if (s > 0) for (const [ox, oz, t] of [[-1.7, 1.7, 0.4], [-3.4, -1.2, 1.1], [-0.4, -1.5, 2]]) { g.slab([x + ox, y + 0.32, Z + oz], [0.5, 0.36, 0.58], [0.12, t, 0.1], WORN, shade(PALE), 0.6); block(x + ox - 0.5, y - 1, Z + oz - 0.5, x + ox + 0.5, y + 0.66, Z + oz + 0.5); }
  }

  // low walls between the paths, crumbling towards their ends
  [[0.52, 0.42, 2.5], [2.62, 0.38, 1.9], [3.72, 0.40, 2.7], [5.18, 0.22, 1.5]].forEach(([a0, span, h], w) => {
    const n = Math.round(span * 2 * 15.6 / 0.95); for (let i = 0; i < n; i++) { const q = (i + 0.5) / n * 2 - 1, a = a0 + q * span * 0.92, hh = Math.max(0.5, h * (1 - Math.abs(q) ** 2.2 * 0.85) - rng() * 0.45), [cx, , cz] = at(a, 15.6); if (w === 0 && i === (n >> 1)) continue; g.slab([cx, y + hh / 2 - 0.15, cz], [0.42, hh / 2 + 0.15, 0.55], [0, -a, 0], RUBBLE, shade(WARM), 0.5); g.slab([cx, y + hh + 0.06, cz], [0.5, 0.09, 0.58], [(rng() - 0.5) * 0.06, -a, (rng() - 0.5) * 0.08], WORN, shade(rng() < 0.4 ? MOSS : PALE)); block(cx - 0.55, y - 1, cz - 0.55, cx + 0.55, y + hh + 0.14, cz + 0.55); }
    for (let i = 0; i < 5; i++) { const a = a0 + (rng() - 0.5) * span * 2.4, [cx, , cz] = at(a, 14 + rng() * 0.8), k = 0.16 + rng() * 0.2; g.slab([cx, y + k * 0.5, cz], [k * 1.3, k, k], [rng() * 0.5, rng() * 6, rng() * 0.4], RUBBLE, shade(DARK), 0.6); }
    const c = at(a0 + 0.06, 13.9); if (w < 3) chests.push({ x: c[0], y, z: c[2], rot: Math.PI / 2 - a0 }); else loot.push({ x: c[0], y: y + 0.1, z: c[2], rot: 0, w: 1.5 });
  });

  // fire bowls at the corners of the dais
  for (let k = 0; k < 4; k++) { const [cx, , cz] = at(k * Math.PI / 2 + Math.PI / 4, 6.0); g.bowl(cx, top, cz); block(cx - 0.4, top, cz - 0.4, cx + 0.4, top + 1.15, cz + 0.4); fires.push({ x: cx, y: top + 1.36, z: cz, w: 0.34, h: 0.95, p: {} }); }
  { const c = at(Math.PI / 2, 4.6), d = at(-Math.PI / 2, 4.5); chests.push({ x: c[0], y: top, z: c[2], rot: 0 }); loot.push({ x: d[0], y: top + 0.1, z: d[2], rot: 0, w: 2 }); }

  // boulders and green that soften the feet of the stones
  for (let k = 0; k < 8; k++) { const a = ang(k) + 0.1, c = at(a, 12.9 + rng()); plants.push([k % 2 ? 'fern' : 'bush', c[0], c[2], k % 2 ? 1.5 : 0.7]); }
  for (let k = 0; k < 10; k++) { const a = Math.PI / 4 * k + 0.33 + rng() * 0.2, c = at(a, 17.6 + rng() * 0.8); plants.push([['rock1', 'rock2', 'rock3'][k % 3], c[0], c[2], 0.5 + rng() * 0.7]); }
  return { geo: g.build(), top, chests, loot, fires, plants };
}
