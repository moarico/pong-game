// Build-time source of the car models (see scripts/bake-cars.mjs).
// The car bodies, each sculpted as a solid: side outline x plan width x cross-section, with
// fenders blended on, wheel arches cut out and windows, lamps and grilles inlaid.
// Coordinates in uu: z forward (nose +73, tail -48), y up (ground -17), x sideways.
import { CAR } from '../../config.js';
import { box, cylX, cylZ, capsule, ellipsoid, rounded, polygon, curve, smin, smax, clamp, contour } from './sdf.js';
import { M } from './materials.js';

const FW = { z: CAR.wheels[0].z, r: CAR.wheels[0].r, y: -CAR.restHeight + CAR.wheels[0].r };
const RW = { z: CAR.wheels[2].z, r: CAR.wheels[2].r, y: -CAR.restHeight + CAR.wheels[2].r };
const poly = (pts, seg) => polygon(rounded(pts, seg));

// width-by-height body volume: side outline (z, y), half width along z, width factor along y
function volume({ side, plan, sect, k = 3 }) {
  const s = poly(side), w = curve(plan), h = curve(sect);
  return (x, y, z) => smax(s(z, y), (x - w(z) * h(y)) * 0.88, k);
}
// block over a wheel: outline (z, y) between two x planes, leaning in at the top
function fender({ side, x0, x1, lean = 0.1, k = 3, y0 = 0, bulge = 0, bz = 0 }) {
  const s = poly(side);
  return (x, y, z) => smax(s(z, y), Math.max(x - (x1 - Math.max(0, y - y0) * lean + bulge * Math.exp(-((z - bz) ** 2) / 200)), x0 - x) * 0.95, k);
}
const arch = (x, y, z, w, grow, x0) => cylX(x, y, z, w.y, w.z, w.r + grow, x0, 80);

function wing({ z, y, half, chord, thick = 1.7, sweep = 0, angle = 0.25, plate = null }) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return {
    blade: (x, y0, z0) => {
      const dz = z0 - z + (x * x) / (half * half) * sweep, dy = y0 - y - Math.cos((x / half) * 1.3) * 0.8;
      const a = dz * c - dy * s, b = dz * s + dy * c;
      // aerofoil: round nose, thin tail
      const t = clamp((a + chord / 2) / chord, 0, 1), th = thick * Math.sqrt(t) * (0.55 + 0.45 * t) * 0.9 + 0.12;
      return Math.max(Math.abs(b + (1 - t) * (1 - t) * 1.5) - th, Math.abs(a) - chord / 2, x - half) * 0.8;
    },
    plate: plate && ((x, y0, z0) => box(x, y0, z0, half + 0.5, y + (plate.dy || 0), z + (plate.dz || 0), 0.75, plate.h, plate.l, 0.7)),
  };
}

// ---------------------------------------------------------------- shared assembly
function assemble(def, cell) {
  const out = { pos: [], nrm: [], mat: [], idx: [] };
  const { shape, inlays, parts } = def;
  const cut = (x, y, z) => {
    let d = shape(x, y, z);
    for (const c of def.cuts || []) d = Math.max(d, -c(x, y, z));
    if (d > 3) return d;
    const s = def.skin ? def.skin(x, y, z) : shape(x, y, z);
    for (const n of inlays) {
      const m = n.mask(x, y, z);
      if (m < 4) d = Math.max(d, -Math.max(m, -(s + (n.depth || 2.2))));
    }
    return d;
  };
  // the ground plane and wheels darken the undersides
  const occ = (x, y, z) => Math.min(cut(Math.abs(x), y, z), y + 17.5);
  // parts of a piece that sit inside the bodywork can never be seen
  const hidden = (x, y, z) => cut(Math.abs(x), y, z) < -0.35;
  contour(out, cut, [-cell, -13, -56, 48, 50, 80], cell, M.PAINT, { ao: occ });
  for (const n of inlays) {
    const s = def.skin || shape;
    contour(out, (x, y, z) => Math.max(s(x, y, z) + (n.inset || 0.7), n.mask(x, y, z) - 0.25, -(s(x, y, z) + (n.depth || 2.2) + 1.2)), n.box || [-cell, -13, -56, 48, 50, 80], n.cell || cell * 1.15, n.kind, { ao: occ, hidden });
  }
  for (const p of parts) contour(out, p.f, p.box, p.cell || cell * 0.8, p.kind, { ao: p.selfAo ? (x, y, z) => Math.min(p.f(Math.abs(x), y, z), occ(x, y, z)) : occ, hidden });
  return out;
}

// outlines that start on the centre line carry on past it so no edge forms there
const mid = (pts, seg) => poly(pts.map((q) => (q[0] === 0 ? [-30, q[1]] : q)), seg);
const frontView = (pts, z0, seg) => { const p = mid(pts, seg); return (x, y, z) => Math.max(p(x, y), z0 - z); };
const rearView = (pts, z0, seg) => { const p = mid(pts, seg); return (x, y, z) => Math.max(p(x, y), z - z0); };
const sideView = (pts, x0, seg) => { const p = poly(pts, seg); return (x, y, z) => Math.max(p(z, y), x0 - x); };

function nozzles(xs, y, z, r = 4.1) {
  const parts = [];
  for (const cx of xs) {
    parts.push({ kind: M.METAL, cell: 0.62, box: [cx - r - 2, y - r - 2, z - 6, cx + r + 2, y + r + 2, z + 11], f: (x, yy, zz) => Math.max(cylZ(x, yy, zz, cx, y, r + 0.9, z - 3.4, z + 9, 0.6), -cylZ(x, yy, zz, cx, y, r - 0.1, z - 9, z + 2.4)) });
    parts.push({ kind: M.NOZZLE, cell: 0.8, box: [cx - r - 1, y - r - 1, z - 1, cx + r + 1, y + r + 1, z + 5], f: (x, yy, zz) => cylZ(x, yy, zz, cx, y, r - 0.3, z + 1.2, z + 3.6) });
  }
  return parts;
}
const under = (half = 25) => ({ kind: M.PLASTIC, cell: 1.6, box: [-1.6, -15, -50, 34, 2, 70], f: (x, y, z) => box(x, y, z, 0, -7, 9, half, 3.2, 54, 2) });
// dark liner that closes the wheel wells
const liners = () => [FW, RW].map((w) => ({ kind: M.PLASTIC, cell: 1.5, box: [14, w.y - w.r - 6, w.z - w.r - 6, 28, w.y + w.r + 6, w.z + w.r + 6], f: (x, y, z) => cylX(x, y, z, w.y, w.z, w.r + 1.2, 19, 23.5, 0.5) }));

// ---------------------------------------------------------------- 1. Comet: compact, tall, rally-buggy hatch
function comet() {
  const hull = volume({
    side: [[71, -8, 1.5], [77, -4, 1.5], [76.5, 3.5, 2], [66, 9.4, 3], [33, 17.6, 3], [-34, 22.4, 3], [-49, 21, 2], [-51.5, 11, 2], [-47, -4, 2], [-39, -9, 2], [40, -10, 2]],
    plan: [[-52, 25], [-36, 27.6], [-12, 27], [14, 26.6], [34, 27.4], [54, 25.6], [68, 22], [77, 17]],
    sect: [[-10, 0.9], [-3, 0.985], [4, 1.0], [8.4, 1.0], [9.8, 0.955], [17, 0.9], [23, 0.84]], k: 2,
  });
  const cabin = volume({
    side: [[39, 14, 0], [36, 17.4, 1.5], [10.5, 37.4, 4.5], [-13, 40.6, 6], [-27, 38.4, 4], [-44, 21.5, 2], [-44, 14, 0]],
    plan: [[-44, 20], [-27, 23.6], [-4, 25.4], [16, 24.6], [36, 21]],
    sect: [[14, 1.05], [19, 1.0], [30, 0.84], [38, 0.7], [41, 0.63]], k: 2.2,
  });
  const ff = fender({ side: [[74, -5, 1.5], [75.5, 2.5, 2.5], [67, 10.6, 3], [55, 16.6, 4], [41, 16.8, 4], [30.5, 9.5, 3], [25, -9, 0], [70, -9, 0]], x0: 14, x1: 42.8, lean: 0.52, y0: 7, k: 1.9 });
  const rf = fender({ side: [[-53, -4, 1.5], [-55.5, 9, 2.5], [-51, 20, 3.5], [-38, 24.6, 5], [-23, 23.4, 5], [-10, 12.5, 4], [-3.5, -9, 0], [-50, -9, 0]], x0: 14, x1: 45.6, lean: 0.5, y0: 11, k: 2.1 });
  const skirt = (x, y, z) => box(x, y, z, 24, -6.8, 9, 9.6, 2.8, 26, 1);
  const crease = (x, y, z) => smax(Math.abs(y - 8.6 - (z - 10) * -0.05) * 0.8 - 1.4, Math.max(x - 29.4, 12 - x, Math.abs(z - 10) - 22), 1.2);
  const body = (x, y, z) => smin(smin(hull(x, y, z), cabin(x, y, z), 1.6), Math.min(ff(x, y, z), rf(x, y, z)), 2.6);
  const scoop = (x, y, z) => smax(box(x, y, z, 0, 19 - (z - 44) * 0.27, 46, 9.2, 3, 13.5, 1.1), Math.abs(x) - 9.4 + (z - 34) * 0.1, 0.8);
  const shape = (x, y, z) => smin(smin(body(x, y, z), scoop(x, y, z), 1.2), Math.min(skirt(x, y, z), crease(x, y, z)), 1.4);
  const flare = (w, x0, x1, back, front) => (x, y, z) => Math.max(Math.abs(Math.hypot(y - w.y, z - w.z) - w.r - 3.3) - 1.5, x0 - x, x - x1 + Math.max(0, y - w.y - 8) * 0.12, back - y - (z < w.z ? 0 : 60), z > w.z ? front - y : -1e3);
  const w = wing({ z: -47, y: 45.5, half: 36, chord: 16, sweep: 3, angle: 0.24, plate: { h: 5.4, l: 9.4, dy: -1.4 } });
  return {
    name: 'comet', shape,
    cuts: [(x, y, z) => arch(x, y, z, FW, 2.1, 21), (x, y, z) => arch(x, y, z, RW, 2.2, 21),
      (x, y, z) => box(x, y, z, 0, 15.9, 60, 6.6, 1.5, 5, 0.6)],
    inlays: [
      { kind: M.GLASS, mask: frontView([[0, 19.2], [20.6, 19.2, 1.6], [16, 35.4, 2], [0, 36.6]], 5), box: [-1, 16, 2, 26, 41, 40] },
      { kind: M.GLASS, mask: sideView([[26, 21.6, 1.4], [8, 34.6, 2.2], [-6.4, 36, 1.2], [-7.6, 22, 1.2]], 11), box: [8, 18, -10, 30, 40, 30] },
      { kind: M.GLASS, mask: sideView([[-10.2, 36, 1.2], [-23.6, 35, 2.6], [-33.6, 26, 2], [-28, 23.4, 1.2], [-11, 22.2, 1.2]], 11), box: [8, 18, -38, 30, 40, -6] },
      { kind: M.GLASS, mask: rearView([[0, 25], [15, 25, 1.6], [12.8, 35.6, 2], [0, 36.6]], -24), box: [-1, 21, -50, 24, 41, -20] },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: sideView([[1, 0, 1], [-4.4, 11.4, 1.2], [8, 12.6, 1.2], [15, 1.4, 1.2]], 20), box: [16, -3, -8, 34, 16, 20] },
      { kind: M.HEAD, depth: 2, mask: frontView([[16.4, 4.6, 0.8], [18, 8.2, 0.8], [34.6, 12.6, 1], [37.6, 9.6, 1], [33, 6.4, 0.8]], 50), box: [12, 1, 48, 44, 18, 80], cell: 0.7 },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: frontView([[0, -0.6], [12.4, -0.6, 0.8], [14.4, 5.4, 1], [0, 6.4]], 50), box: [-1, -4, 50, 20, 12, 80] },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: frontView([[0, -6.4], [22, -6.4, 0.8], [27, -2.6, 0.8], [0, -2.8]], 50), box: [-1, -9, 50, 34, 1, 80] },
      { kind: M.TAIL, depth: 1.8, mask: rearView([[14, 13, 0.8], [12.4, 17.6, 0.8], [37, 17.2, 1], [40, 11, 1], [35.6, 10.4, 0.8], [33, 13, 0.8]], -36), box: [8, 7, -60, 46, 22, -36], cell: 0.7 },
      { kind: M.GRILLE, depth: 3, inset: 2, mask: rearView([[0, 7], [26, 7, 1], [29, 11, 1], [0, 11]], -36), box: [-1, 3, -58, 34, 15, -36] },
    ],
    parts: [
      under(25), ...liners(),
      { kind: M.PLASTIC, cell: 0.75, box: [34, -12, 30, 46, 14, 74], f: flare(FW, 36, 43.8, -8, -3) },
      { kind: M.PLASTIC, cell: 0.75, box: [36, -12, -56, 48, 20, -10], f: flare(RW, 38, 46.6, -7, -9) },
      { kind: M.CARBON, box: [-1, -12, 56, 36, -4, 86], f: (x, y, z) => box(x, y, z, 0, -8.8, 66.5 - x * x * 0.008, 31, 0.85, 14.5, 0.6) },
      { kind: M.CARBON, box: [18, -13, -18, 46, -4, 40], f: (x, y, z) => box(x, y, z, 32, -9.7, 9.5, 5.6, 0.9, 25, 0.7) },
      { kind: M.PLASTIC, box: [-1, -14, -58, 32, 3, -34], f: (x, y, z) => { const b = box(x, y, z, 0, -6, -44, 26, 4.6, 8, 1.2); const f = Math.abs(((x + 3.5) % 7) - 3.5) - 0.55; return Math.max(b, Math.min(box(x, y, z, 0, -3.4, -42, 26, 2, 8, 0.4), Math.max(f, -(z + 53)))); } },
      { kind: M.PAINT, cell: 0.72, box: [-0.8, 34, -62, 42, 54, -30], f: w.blade, selfAo: true },
      { kind: M.CARBON, cell: 0.72, box: [33, 34, -64, 42, 54, -30], f: w.plate },
      { kind: M.GLOSS, cell: 0.7, box: [10, 18, -56, 24, 48, -32], f: (x, y, z) => Math.max(box(x, y, z, 16.8, 33, -44.5 - (y - 33) * 0.16, 0.8, 13, 4.2 - (y - 22) * 0.07, 0.6), 20 - y) },
      { kind: M.GLOSS, cell: 0.62, box: [22, 16, 18, 38, 30, 32], f: (x, y, z) => smin(smax(ellipsoid(x, y, z, [32.4, 24.6, 25.4], [4.4, 2.8, 3.2]), 24.6 - z, 0.6), capsule(x, y, z, [23, 21, 26.4], [31, 23.8, 25.8], 0.85), 1) },
      { kind: M.GLOSS, cell: 0.7, box: [-0.7, 36, -30, 12, 48, 6], f: (x, y, z) => Math.max(box(x, y, z, 0, 40.2 - Math.max(0, -z - 6) * 0.13, -10, 7.4, 3.4, 13, 1.2), -box(x, y, z, 0, 41.2, 6, 5.9, 1.5, 9, 0.6)) },
      ...nozzles([8.5], 2.5, -48.5, 4.6),
    ],
  };
}

// ---------------------------------------------------------------- 2. Quadra: square-shouldered 80s rally coupe
function quadra() {
  const hull = volume({
    side: [[73, -8, 2], [76, -3, 2], [75.5, 9.5, 2.5], [71, 13.8, 3], [31, 19.2, 4], [-46, 21.6, 3], [-51, 18, 2], [-50, -2, 3], [-42, -9, 2], [40, -10, 2]],
    plan: [[-51, 33.5], [-40, 35.2], [0, 35.4], [40, 34.8], [66, 33], [76, 31]],
    sect: [[-10, 0.94], [-3, 0.985], [5, 1.0], [9.2, 1.0], [10.4, 0.972], [17, 0.955], [22, 0.94]], k: 1.9,
  });
  const cabin = volume({
    side: [[36, 15, 0], [33, 18.6, 2], [13, 36.4, 4], [-32, 38.4, 5], [-46, 22, 2], [-46, 14, 0]],
    plan: [[-46, 27.5], [-30, 29.6], [0, 30], [33, 27.6]],
    sect: [[14, 1.02], [20, 1.0], [30, 0.9], [37, 0.8], [40, 0.76]], k: 2.1,
  });
  const blister = (w, x1, h) => {
    const p = poly([[w.z - w.r - 8, -9], [w.z - w.r - 7.4, w.y + 3, 3], [w.z - w.r * 0.62 - 3, w.y + w.r + h, 4], [w.z + w.r * 0.62 + 3, w.y + w.r + h, 4], [w.z + w.r + 7.4, w.y + 3, 3], [w.z + w.r + 8, -9]]);
    return (x, y, z) => smax(p(z, y), Math.max(x - (x1 - Math.max(0, y - w.y - 7) * 0.32), 16 - x), 1.8);
  };
  const fb = blister(FW, 43.6, 5.6), rb = blister(RW, 45.6, 5.8);
  const shape = (x, y, z) => smin(smin(hull(x, y, z), cabin(x, y, z), 1.2), Math.min(fb(x, y, z), rb(x, y, z)), 1.6);
  const w = wing({ z: -45, y: 45.4, half: 33, chord: 15, sweep: 0.5, angle: 0.2, plate: { h: 4.6, l: 8.6, dy: -1.4 } });
  const box4 = (cx) => ({ kind: M.HEAD, depth: 2.2, mask: frontView([[cx - 4.6, 3.4, 1], [cx - 4.6, 10.6, 1], [cx + 4.6, 10.6, 1], [cx + 4.6, 3.4, 1]], 55), box: [cx - 7, 0, 60, cx + 7, 14, 80], cell: 0.8 });
  return {
    name: 'quadra', shape,
    cuts: [(x, y, z) => arch(x, y, z, FW, 2.1, 21), (x, y, z) => arch(x, y, z, RW, 2.2, 21),
      (x, y, z) => box(x, y, z, 15.5, 20.4 - (z - 48) * 0.13, 50, 5.6, 2.2, 5.4, 0.8)],
    inlays: [
      { kind: M.GLASS, mask: frontView([[0, 20.4], [24.6, 20.4, 1.5], [21.2, 34.6, 1.8], [0, 35.2]], 10), box: [-1, 17, 8, 31, 40, 38] },
      { kind: M.GLASS, mask: sideView([[26.5, 21.8, 1.2], [11.4, 34.4, 2], [-9.2, 35.4, 1], [-9.6, 22.2, 1]], 12), box: [14, 18, -12, 34, 40, 30] },
      { kind: M.GLASS, mask: sideView([[-12.2, 35.4, 1], [-29, 35.8, 2.2], [-38.4, 24.8, 1.4], [-12.4, 22.4, 1]], 12), box: [14, 18, -42, 34, 40, -8] },
      { kind: M.GLASS, mask: rearView([[0, 24.8], [22, 24.8, 1.5], [19.6, 35.4, 1.8], [0, 35.8]], -26), box: [-1, 21, -50, 30, 40, -22] },
      box4(25.4), box4(14.8),
      { kind: M.GRILLE, depth: 4, inset: 2.6, mask: frontView([[0, 3.4], [9.2, 3.4, 0.8], [9.2, 10.6, 0.8], [0, 10.6]], 55), box: [-1, 0, 58, 13, 14, 80] },
      { kind: M.GRILLE, depth: 4, inset: 2.6, mask: frontView([[0, -6.6], [27, -6.6, 1], [28.5, -1.8, 1], [0, -1.8]], 55), box: [-1, -9, 58, 34, 1, 80] },
      { kind: M.TAIL, depth: 1.8, mask: rearView([[15, 10.4, 0.8], [15, 16.8, 0.8], [32.4, 16.8, 1], [32.4, 10.4, 1]], -40), box: [12, 7, -56, 40, 20, -40], cell: 0.8 },
      { kind: M.GRILLE, depth: 2, inset: 1.2, mask: rearView([[0, 10.4], [13.4, 10.4, 0.8], [13.4, 16.8, 0.8], [0, 16.8]], -40), box: [-1, 7, -56, 18, 20, -40] },
    ],
    parts: [
      under(30), ...liners(),
      { kind: M.PLASTIC, box: [-1, -12, 58, 42, -4, 86], f: (x, y, z) => box(x, y, z, 0, -8.8, 67, 33, 0.95, 13, 0.7) },
      { kind: M.PLASTIC, box: [22, -13, -16, 48, -4, 38], f: (x, y, z) => box(x, y, z, 35.6, -9.2, 9, 5.6, 1.5, 25, 0.9) },
      { kind: M.PLASTIC, box: [-1, -14, -58, 36, 3, -36], f: (x, y, z) => { const b = box(x, y, z, 0, -6, -45, 30, 4.4, 7.6, 1); const f = Math.abs(((x + 4) % 8) - 4) - 0.55; return Math.max(b, Math.min(box(x, y, z, 0, -3.2, -43, 30, 2, 8, 0.4), Math.max(f, -(z + 53)))); } },
      { kind: M.PAINT, cell: 0.72, box: [-0.8, 34, -60, 38, 54, -28], f: w.blade, selfAo: true },
      { kind: M.GLOSS, cell: 0.72, box: [30, 34, -60, 38, 54, -28], f: w.plate },
      { kind: M.GLOSS, cell: 0.7, box: [14, 18, -56, 28, 48, -32], f: (x, y, z) => Math.max(box(x, y, z, 21, 33, -42.5 - (y - 33) * 0.1, 0.85, 13, 3.6, 0.6), 19 - y) },
      { kind: M.GLOSS, cell: 0.62, box: [28, 18, 16, 42, 30, 32], f: (x, y, z) => smin(box(x, y, z, 35.6, 24.6, 24.4, 3.7, 2.4, 2.1, 1.1), capsule(x, y, z, [28, 21.6, 25], [34, 23.4, 24.8], 0.9), 1) },
      // rally lamp pod
      { kind: M.GLOSS, cell: 0.7, box: [-0.7, 12, 60, 26, 26, 76], f: (x, y, z) => Math.min(cylZ(x, y, z, 6.4, 18.6, 4.9, 63.4, 68.6, 1), cylZ(x, y, z, 17.4, 18, 4.9, 62.4, 67.6, 1), box(x, y, z, 0, 14.4, 64, 20, 1, 1.6, 0.6)) },
      { kind: M.HEAD, cell: 0.7, box: [-0.7, 12, 64, 26, 26, 76], f: (x, y, z) => Math.min(cylZ(x, y, z, 6.4, 18.6, 4, 66, 69.2, 0.8), cylZ(x, y, z, 17.4, 18, 4, 65, 68.2, 0.8)) },
      // vent on the roof
      { kind: M.GLOSS, cell: 0.7, box: [-0.7, 34, -16, 12, 44, 12], f: (x, y, z) => Math.max(box(x, y, z, 0, 37.4, 0, 8, 2.4, 9, 1), -box(x, y, z, 0, 38, 10, 6.8, 1.1, 6, 0.6)) },
      ...nozzles([8.5], 1.5, -50, 4.2),
    ],
  };
}

// ---------------------------------------------------------------- 3. Stiletto: long, low supercar wedge
function stiletto() {
  const hull = volume({
    side: [[72, -9, 1.5], [78, -6.5, 1.5], [76, -1, 2.5], [60, 8, 14], [34, 15.4, 12], [-20, 21, 14], [-47, 21.8, 3], [-52, 15, 2.5], [-48, -3, 3], [-40, -10, 2], [40, -11, 2]],
    plan: [[-52, 34], [-36, 36.5], [-14, 32.5], [10, 30.5], [34, 32], [54, 33], [68, 27], [78, 16]],
    sect: [[-11, 0.9], [-5, 0.98], [2, 1.0], [8, 0.97], [15, 0.86], [22, 0.7]], k: 3,
  });
  const cabin = volume({
    side: [[46, 10, 0], [43, 13.2, 4], [12, 29.6, 14], [-8, 32, 14], [-26, 29, 12], [-50, 21, 4], [-48, 12, 0]],
    plan: [[-50, 12], [-30, 20], [-6, 24.4], [16, 24], [44, 17]],
    sect: [[10, 1.1], [16, 1.0], [24, 0.82], [30, 0.62], [33, 0.52]], k: 3,
  });
  const ff = fender({ side: [[70, -5, 2], [70, 1, 5], [60, 9.6, 8], [48, 12.4, 9], [33, 8, 8], [28, -3, 4], [28, -9, 0], [66, -9, 0]], x0: 14, x1: 42.8, lean: 0.3, y0: 1, k: 4.5 });
  const rf = fender({ side: [[-53, -2, 3], [-53, 12, 4], [-44, 19.5, 7], [-28, 21.2, 10], [-10, 14, 10], [-1, 2, 6], [-2, -10, 0], [-49, -10, 0]], x0: 14, x1: 45.6, lean: 0.28, y0: 4, k: 4.6 });
  const base = (x, y, z) => smin(smin(hull(x, y, z), cabin(x, y, z), 3), Math.min(ff(x, y, z), rf(x, y, z)), 6);
  const scoop = poly([[13, -1, 1.5], [-6, 13.5, 2.5], [3, 14.5, 2], [20, 6, 3], [22, -1, 1.5]]);
  const w = wing({ z: -47.5, y: 32.6, half: 38, chord: 14, sweep: 5, angle: 0.16, plate: { h: 4.2, l: 7.8, dy: -0.6, dz: -4.5 } });
  return {
    name: 'stiletto', shape: base,
    cuts: [(x, y, z) => arch(x, y, z, FW, 2.3, 21), (x, y, z) => arch(x, y, z, RW, 2.4, 21),
      (x, y, z) => Math.max(scoop(z, y), 25.5 - x),
      // hood channels
      (x, y, z) => Math.max(poly_stHood(x, z), 9 - y, 0) || Math.max(poly_stHood(x, z), 9 - y, -(base(x, y, z) + 2.4))],
    inlays: [
      { kind: M.GLASS, mask: frontView([[0, 14.6], [17.5, 14.4, 2], [13.6, 27.4, 3], [0, 28.8]], 8), box: [-1, 11, 4, 24, 33, 48] },
      { kind: M.GLASS, mask: sideView([[31, 17.2, 1.5], [10, 27, 5], [-8, 28.4, 3], [-19, 25.6, 2.5], [-10, 19.6, 1.5]], 9), box: [8, 14, -24, 28, 32, 34] },
      { kind: M.GRILLE, depth: 2.4, inset: 1.5, mask: (() => { const p = poly([[-30, -46], [10, -46, 1.5], [13, -22, 2], [-30, -20]]); return (x, y, z) => Math.max(p(x, z), 18 - y); })(), box: [-1, 16, -50, 17, 34, -17] },
      { kind: M.HEAD, depth: 1.8, mask: (() => { const p = poly([[17.5, 62.5, 1], [22, 65, 1], [36, 55, 1.4], [33.5, 50.5, 1.2]]); return (x, y, z) => Math.max(p(x, z), 0 - y); })(), box: [14, -2, 46, 42, 16, 70], cell: 0.75 },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: frontView([[0, -7.4], [11, -7.4, 0.8], [13, -2.6, 1], [0, -2.2]], 50), box: [-1, -10, 52, 18, 1, 82] },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: frontView([[17, -7.4, 1], [18.6, -1.4, 1.2], [32, -2.6, 1.4], [33, -7.4, 1]], 50), box: [14, -10, 50, 40, 2, 80] },
      { kind: M.TAIL, depth: 1.6, mask: rearView([[0, 14.8], [35, 14, 0.9], [36.5, 16.4, 0.9], [0, 17]], -38), box: [-1, 11, -58, 44, 20, -36], cell: 0.75 },
      { kind: M.GRILLE, depth: 3, inset: 2, mask: rearView([[0, 5.6], [31, 5.6, 1.4], [33, 12, 1.4], [0, 12.4]], -38), box: [-1, 2, -58, 42, 15, -36] },
    ],
    parts: [
      under(27), ...liners(),
      { kind: M.CARBON, box: [-1, -13, 54, 40, -6, 88], f: (x, y, z) => box(x, y, z, 0, -9.8, 65 - x * x * 0.013, 35, 0.8, 16, 0.6) },
      { kind: M.CARBON, box: [20, -14, -22, 48, -6, 40], f: (x, y, z) => box(x, y, z, 34.5, -10.4, 9, 6.6, 0.8, 27, 0.6) },
      { kind: M.CARBON, box: [-1, -15, -60, 36, 3, -34], f: (x, y, z) => { const b = box(x, y, z, 0, -6, -45, 29, 5, 9, 1); const f = Math.abs(((x + 3.6) % 7.2) - 3.6) - 0.5; return Math.max(b, Math.min(box(x, y, z, 0, -3, -44, 29, 1.6, 9, 0.4), Math.max(f, -(z + 55)))); } },
      { kind: M.CARBON, cell: 0.72, box: [-0.8, 24, -66, 42, 42, -34], f: w.blade, selfAo: true },
      { kind: M.PAINT, cell: 0.72, box: [35, 24, -66, 42, 42, -34], f: w.plate },
      { kind: M.GLOSS, cell: 0.7, box: [18, 14, -56, 32, 36, -34], f: (x, y, z) => Math.max(box(x, y, z, 24.5, 26, -46 - (y - 26) * 0.1, 0.8, 8, 4, 0.6), 17 - y) },
      { kind: M.GLOSS, cell: 0.62, box: [22, 12, 18, 40, 26, 36], f: (x, y, z) => smin(ellipsoid(x, y, z, [32.4, 20.4, 26.6], [4.2, 2, 2.6]), capsule(x, y, z, [23, 17, 28.6], [31, 19.6, 27], 0.7), 1) },
      ...nozzles([8.5], 5.4, -50.5, 4.2),
    ],
  };
}
const poly_stHood = poly([[7, 58, 1.5], [15.5, 52, 1.5], [14, 40, 2], [9.5, 38, 2]]);

// ---------------------------------------------------------------- 4. Bruiser: lifted desert pickup
function bruiser() {
  const hull = volume({
    side: [[72, -5, 2], [76, -1, 2], [76, 14, 3], [70, 19, 3.5], [30, 22.6, 4], [-46, 22.6, 2.5], [-50, 19, 2], [-50, -2, 3], [-44, -7, 2], [40, -8, 2]],
    plan: [[-50, 31], [-20, 32], [20, 32], [50, 31], [76, 29]],
    sect: [[-8, 0.95], [0, 1.0], [10, 1.0], [18, 0.97], [23, 0.93]], k: 2.2,
  });
  const cabin = volume({
    side: [[35, 18, 0], [33, 21.5, 2], [17, 40, 4], [-8, 41.4, 4], [-14, 38, 3], [-16, 22, 2], [-16, 16, 0]],
    plan: [[-16, 27.4], [0, 28], [33, 25.4]],
    sect: [[16, 1.03], [23, 1.0], [32, 0.9], [40, 0.8], [43, 0.76]], k: 2.4,
  });
  const fl = (w, x1) => {
    const p = poly([[w.z - w.r - 9, w.y - 4], [w.z - w.r - 9, w.y + 4, 3], [w.z - w.r * 0.6 - 2, w.y + w.r + 7.4, 5], [w.z + w.r * 0.6 + 2, w.y + w.r + 7.4, 5], [w.z + w.r + 9, w.y + 4, 3], [w.z + w.r + 9, w.y - 4]]);
    return (x, y, z) => smax(p(z, y), Math.max(x - (x1 - Math.max(0, y - w.y - 8) * 0.28), 16 - x), 2);
  };
  const ff = fl(FW, 42), rf = fl(RW, 44.6);
  const shape = (x, y, z) => smin(smin(hull(x, y, z), cabin(x, y, z), 1.4), Math.min(ff(x, y, z), rf(x, y, z)), 2.4);
  const bar = (pts, r, x) => (px, py, pz) => { let d = 1e3; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, capsule(px, py, pz, [pts[i][2] ?? x, pts[i][1], pts[i][0]], [pts[i + 1][2] ?? x, pts[i + 1][1], pts[i + 1][0]], r)); return d; };
  const cage = bar([[-17, 22, 25], [-14, 44.5, 21], [-34, 36, 23], [-46, 23, 26]], 1.35, 24);
  const bull = bar([[74, -4, 10], [81, 2, 11], [80, 17, 10], [73, 20, 9.5]], 1.3, 10);
  return {
    name: 'bruiser', shape,
    cuts: [(x, y, z) => arch(x, y, z, FW, 3.4, 20), (x, y, z) => arch(x, y, z, RW, 3.4, 20),
      (x, y, z) => box(x, y, z, 0, 26, -31.5, 24, 14, 14, 1.2)],
    inlays: [
      { kind: M.GLASS, mask: frontView([[0, 23.4], [22.6, 23.4, 1.5], [19.4, 38, 2], [0, 38.6]], 12), box: [-1, 20, 10, 30, 44, 38] },
      { kind: M.GLASS, mask: sideView([[27, 24.6, 1.2], [15.6, 37.4, 2], [-8.4, 38.4, 1.4], [-10.6, 24.8, 1.2]], 12), box: [14, 21, -14, 32, 44, 30] },
      { kind: M.GLASS, mask: rearView([[0, 25.6], [19, 25.6, 1.5], [17.6, 37, 2], [0, 37.4]], -8), box: [-1, 23, -20, 28, 44, -6] },
      { kind: M.HEAD, depth: 2.4, mask: (x, y, z) => Math.max(Math.hypot(x - 22, y - 10.4) - 5.2, 55 - z), box: [14, 2, 62, 32, 18, 80], cell: 0.7 },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: frontView([[0, 4.4], [14.8, 4.4, 1.2], [14.8, 15.4, 1.2], [0, 15.4]], 55), box: [-1, 0, 60, 20, 19, 80] },
      { kind: M.TAIL, depth: 1.8, mask: rearView([[24.6, 7.4, 0.8], [24.6, 18, 0.8], [29.6, 18, 0.8], [29.6, 7.4, 0.8]], -40), box: [21, 4, -56, 36, 22, -40], cell: 0.75 },
    ],
    parts: [
      under(28), ...liners(),
      { kind: M.PLASTIC, box: [-1, -10, 64, 40, 4, 88], f: (x, y, z) => box(x, y, z, 0, -3.6, 75 - x * x * 0.004, 32, 3.4, 5, 1.6) },
      { kind: M.METAL, cell: 0.62, box: [-0.6, -8, 68, 18, 24, 86], f: (x, y, z) => Math.min(bull(x, y, z), capsule(x, y, z, [-12, 17, 80], [10, 17, 80], 1.2), capsule(x, y, z, [-12, 3, 81], [11, 3, 81], 1.2)) },
      { kind: M.METAL, cell: 0.65, box: [-0.7, 18, -52, 32, 50, -10], f: (x, y, z) => Math.min(cage(x, y, z), capsule(x, y, z, [-22, 44.5, -14], [21, 44.5, -14], 1.35)) },
      { kind: M.GLOSS, cell: 0.7, box: [-0.7, 42, -20, 24, 54, -6], f: (x, y, z) => box(x, y, z, 0, 47.6, -14, 20, 2.6, 2.2, 0.8) },
      { kind: M.HEAD, cell: 0.7, box: [-0.7, 42, -14, 24, 54, -6], f: (x, y, z) => Math.max(box(x, y, z, 0, 47.6, -11.6, 19, 1.8, 0.7, 0.4), 0.5 - Math.abs(((x + 2) % 4.75) - 0.2)) },
      { kind: M.METAL, cell: 0.8, box: [26, -14, -16, 46, -2, 38], f: (x, y, z) => Math.min(capsule(x, y, z, [38, -8, -8], [38, -8, 27], 1.7), capsule(x, y, z, [38, -8, -2], [28, -5, -2], 1.2), capsule(x, y, z, [38, -8, 22], [28, -5, 22], 1.2)) },
      { kind: M.PLASTIC, box: [-1, -11, -58, 36, 4, -44], f: (x, y, z) => box(x, y, z, 0, -3.4, -50, 30, 3.4, 3.4, 1.2) },
      { kind: M.GLOSS, cell: 0.65, box: [24, 20, 14, 42, 34, 32], f: (x, y, z) => smin(box(x, y, z, 34.6, 28, 24.6, 3, 4, 1.8, 1.1), capsule(x, y, z, [26, 24.4, 25], [33, 26, 24.8], 0.9), 1) },
      // spare wheel in the bed
      { kind: M.TIRE, cell: 1.1, box: [-1, 12, -44, 16, 26, -18], f: (x, y, z) => { const q = Math.hypot(x, z + 31) - 9; return Math.hypot(Math.max(Math.abs(q) - 2.4, 0), Math.max(Math.abs(y - 18.5) - 2.6, 0)) - 1.6; } },
      ...nozzles([8.5], 4, -50.5, 4.4),
    ],
  };
}

// ---------------------------------------------------------------- 5. Marlin: wide, flat-decked muscle racer
function marlin() {
  const hull = volume({
    side: [[72, -8, 2], [77, -4, 2], [77, 7, 3], [71, 11, 4], [20, 17.8, 14], [-30, 20.4, 10], [-49, 22, 2.5], [-52, 17, 2], [-49, -2, 3], [-42, -9.5, 2], [40, -10, 2]],
    plan: [[-52, 35], [-34, 37.4], [-8, 33.6], [18, 32.4], [48, 35], [66, 34], [77, 29]],
    sect: [[-10, 0.9], [-3, 0.98], [4, 1.0], [11, 0.975], [17, 0.9], [22, 0.82]], k: 2.6,
  });
  const cabin = volume({
    side: [[24, 14, 0], [20, 18.4, 3], [0, 31.6, 7], [-18, 33.4, 9], [-46, 21, 4], [-46, 14, 0]],
    plan: [[-46, 21], [-24, 25.4], [-4, 26.4], [20, 24.6]],
    sect: [[14, 1.04], [19, 1.0], [27, 0.84], [33, 0.68]], k: 2.8,
  });
  const ff = fender({ side: [[72, -6, 2], [73, 4, 4], [64, 11.6, 6], [48, 14.2, 8], [33, 11.4, 8], [28, 0, 4], [28, -9, 0], [70, -9, 0]], x0: 14, x1: 43, lean: 0.26, y0: 2, k: 3.6 });
  const rf = fender({ side: [[-54, -2, 3], [-54, 13, 4], [-46, 20.6, 6], [-28, 21.8, 10], [-11, 15.5, 9], [-5, 2, 6], [-6, -9, 0], [-50, -9, 0]], x0: 14, x1: 45.8, lean: 0.26, y0: 4, k: 4 });
  const body = (x, y, z) => smin(smin(hull(x, y, z), cabin(x, y, z), 2.2), Math.min(ff(x, y, z), rf(x, y, z)), 5);
  const power = (x, y, z) => smin(body(x, y, z), box(x, y, z, 0, 17 - (z - 42) * 0.125, 44, 12.5, 3.4, 24, 1.6), 1.8);
  const deck = (x, y, z) => smin(power(x, y, z), box(x, y, z, 0, 23.4 + (z + 48) * -0.12, -48.6, 33, 1.3, 5.4, 1), 1.4);
  return {
    name: 'marlin', shape: deck,
    cuts: [(x, y, z) => arch(x, y, z, FW, 2.4, 21), (x, y, z) => arch(x, y, z, RW, 2.5, 21),
      (x, y, z) => box(x, y, z, 0, 16.6, 68, 10.6, 1.4, 6, 0.8),
      (x, y, z) => Math.max(Math.min(...[0, 1, 2].map((i) => box(x, y, z, 40, 8.2 - i * 0.2, 25.4 - i * 4.4, 7, 3.4, 1.15, 0.4))), 28 - x)],
    inlays: [
      { kind: M.GLASS, mask: frontView([[0, 18.8], [20.6, 18.8, 1.8], [16.4, 29.6, 2.4], [0, 30.6]], -1), box: [-1, 15, -4, 27, 36, 26] },
      { kind: M.GLASS, mask: sideView([[14, 20.2, 1.4], [0, 29.4, 3], [-15, 30.8, 3], [-15.6, 20.6, 1.2]], 10), box: [10, 17, -18, 30, 35, 20] },
      { kind: M.GLASS, mask: sideView([[-18, 30.4, 1.2], [-26, 28, 2], [-33.6, 22.6, 1.6], [-18.2, 21, 1.2]], 10), box: [10, 17, -38, 30, 35, -14] },
      { kind: M.GRILLE, depth: 2, inset: 1.2, mask: rearView([[0, 23.4], [15.5, 23.4, 1.6], [13.6, 31, 2], [0, 31.4]], -22), box: [-1, 19, -50, 24, 36, -18] },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: frontView([[0, 0.6], [31, 1.4, 1.4], [30, 7.6, 1.4], [0, 7.6]], 55), box: [-1, -3, 56, 38, 11, 82] },
      { kind: M.GRILLE, depth: 5, inset: 3, mask: frontView([[0, -6.6], [24, -6.6, 1], [26, -2.4, 1], [0, -2.4]], 55), box: [-1, -9, 56, 32, 1, 82] },
      { kind: M.TAIL, depth: 1.6, mask: (x, y, z) => { const q = Math.min(...[0, 1, 2].map((i) => box(x, y, 0, 14 + i * 7.4, 13.4, 0, 3, 3, 1, 0.7))); return Math.max(q, z + 38); }, box: [8, 8, -58, 38, 19, -38], cell: 0.72 },
    ],
    parts: [
      under(28), ...liners(),
      // round lamps sitting inside the full-width grille
      { kind: M.HEAD, cell: 0.66, box: [16, -3, 64, 34, 12, 80], f: (x, y, z) => Math.min(cylZ(x, y, z, 26.4, 4.4, 2.9, 66, 74.2 - x * 0.05, 0.8), cylZ(x, y, z, 19.4, 4.4, 2.5, 66, 74.8 - x * 0.05, 0.8)) },
      { kind: M.CHROME, cell: 0.66, box: [16, -3, 60, 34, 12, 80], f: (x, y, z) => Math.min(Math.max(cylZ(x, y, z, 26.4, 4.4, 3.5, 64, 73.4, 0.3), -cylZ(x, y, z, 26.4, 4.4, 2.8, 60, 90)), Math.max(cylZ(x, y, z, 19.4, 4.4, 3.1, 64, 74, 0.3), -cylZ(x, y, z, 19.4, 4.4, 2.4, 60, 90))) },
      { kind: M.CARBON, box: [-1, -13, 56, 40, -5, 88], f: (x, y, z) => box(x, y, z, 0, -9.2, 67 - x * x * 0.006, 34, 0.9, 14, 0.7) },
      { kind: M.PLASTIC, box: [20, -13, -20, 48, -4, 40], f: (x, y, z) => box(x, y, z, 35, -9.6, 9, 6, 1.1, 26, 0.8) },
      { kind: M.PLASTIC, box: [-1, -14, -60, 36, 3, -36], f: (x, y, z) => { const b = box(x, y, z, 0, -6, -45, 30, 4.6, 8, 1); const f = Math.abs(((x + 4) % 8) - 4) - 0.6; return Math.max(b, Math.min(box(x, y, z, 0, -3.2, -43, 30, 2, 8, 0.4), Math.max(f, -(z + 53)))); } },
      // blower poking through the hood
      { kind: M.CHROME, cell: 0.62, box: [-0.6, 16, 26, 12, 32, 54], f: (x, y, z) => Math.min(box(x, y, z, 0, 22, 40, 6.6, 3, 9, 1), Math.max(Math.abs((((z - 31) % 3) + 3) % 3 - 1.5) - 0.6, box(x, y, z, 0, 22, 40, 7.6, 3.4, 8.4, 0.5))) },
      { kind: M.GLOSS, cell: 0.62, box: [-0.6, 22, 28, 12, 34, 54], f: (x, y, z) => Math.max(box(x, y, z, 0, 27.4 - (44 - z) * 0.1, 40.6, 7.2, 2.6, 7.6, 1.2), -box(x, y, z, 0, 27.6, 49, 5.8, 1.5, 6, 0.6)) },
      { kind: M.GLOSS, cell: 0.62, box: [22, 14, 4, 40, 28, 22], f: (x, y, z) => smin(ellipsoid(x, y, z, [33, 21.6, 12.6], [4, 2.3, 2.6]), capsule(x, y, z, [24, 19, 13], [31, 21, 12.8], 0.8), 1) },
      // side pipes
      { kind: M.CHROME, cell: 0.7, box: [30, -12, -14, 48, -1, 36], f: (x, y, z) => capsule(x, y, z, [41, -5.8, -9], [40, -5.8, 28], 1.9) },
      ...nozzles([8.5], 3.4, -50.5, 4.4),
    ],
  };
}

export const MAKERS = { comet, quadra, stiletto, marlin, bruiser };
export const buildBody = (name, cell = 1) => assemble(MAKERS[name](), cell);
