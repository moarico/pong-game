// Wheels: a lathed tyre plus a rim sculpted as a solid with repeated spokes. The outer face
// points toward +x; the car flips the right-hand side around.
import { cylX, contour, smin, smax, clamp, box } from './sdf.js';
import { M } from './materials.js';

const TAU = Math.PI * 2;

function lathe(out, prof, seg, kindOf) {
  // prof: [x, r] from the inner side to the outer side
  const n = prof.length, start = out.pos.length / 3;
  for (let j = 0; j < n; j++) {
    const a = prof[Math.max(0, j - 1)], b = prof[Math.min(n - 1, j + 1)];
    let tx = b[0] - a[0], tr = b[1] - a[1];
    const l = Math.hypot(tx, tr) || 1; tx /= l; tr /= l;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * TAU, c = Math.cos(t), s = Math.sin(t);
      out.pos.push(prof[j][0], prof[j][1] * c, prof[j][1] * s);
      out.nrm.push(-tr, tx * c, tx * s);
      out.mat.push(kindOf(j), prof[j][2] ?? 1);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
    const a = start + j * w + i, b = a + 1, c = a + w, d = c + 1;
    out.idx.push(a, b, c, b, d, c);
  }
}

// spokes: s(r, a, x) distance inside one repeated wedge; a = arc offset from the spoke centre line
const fold = (y, z, n, off = 0) => {
  const r = Math.hypot(y, z), w = TAU / n;
  let a = Math.atan2(z, y) + off;
  a = ((a % w) + w) % w - w / 2;
  return [r, a, r * Math.sin(a), r * Math.cos(a)];
};

function spokes(type, R, X) {
  // X: x of the outer face. returns f(x, y, z)
  const dish = (r) => X - 1.3 - 1.5 * Math.sin(clamp((r - R * 0.2) / (R * 0.8), 0, 1) * Math.PI); // concave face
  switch (type) {
    case 'turbine': return (x, y, z) => {
      const r0 = Math.hypot(y, z), [r, , s, q] = fold(y, z, 9, r0 * 0.085);
      return Math.max(Math.abs(s) - 0.62 - (R - q) * 0.03, Math.abs(x - dish(r) + 0.9 + s * 0.5) - 1.1, r - R) * 0.8;
    };
    case 'mesh': return (x, y, z) => {
      const r0 = Math.hypot(y, z);
      const a = fold(y, z, 10, r0 * 0.055), b = fold(y, z, 10, -r0 * 0.055);
      return Math.max(smin(Math.abs(a[2]) - 0.4, Math.abs(b[2]) - 0.4, 0.4), Math.abs(x - dish(r0) + 0.7) - 0.9, r0 - R) * 0.8;
    };
    case 'star': return (x, y, z) => {
      const [r, , s, q] = fold(y, z, 6);
      const w = 2.5 - q * 0.13;
      return smax(smax(Math.abs(s) - w, Math.abs(x - dish(r) + 0.9) - 1.1, 0.5), -(Math.hypot(s, (q - R * 0.64) * 0.55) - 0.75), 0.4) * 0.85 + Math.max(0, r - R);
    };
    case 'trail': return (x, y, z) => {
      const [r, , s, q] = fold(y, z, 8);
      const plate = Math.abs(x - X + 2.2) - 0.8;
      const hole = box(s, q, 0, 0, R * 0.66, 0, 1.6 + (q - R * 0.66) * 0.12, R * 0.18, 5, 0.9);
      const [, , s2, q2] = fold(y, z, 16);
      const bead = Math.max(Math.abs(r - R * 0.96) - R * 0.075, Math.abs(x - X + 0.5) - 0.8);
      const bolts = Math.max(Math.hypot(s2, q2 - R * 0.96) - 0.42, Math.abs(x - X) - 0.75);
      return Math.min(smax(Math.max(plate, r - R), -hole, 0.4), bead, bolts);
    };
    case 'disc': return (x, y, z) => {
      const [r, , s, q] = fold(y, z, 12);
      const dome = Math.abs(x - X + 1.2 + (r / R) * 0.8) - 0.55;
      return smax(Math.max(dome, r - R * 0.99), -box(s, q, 0, 0, R * 0.76, 0, 0.42, R * 0.12, 5, 0.35), 0.3);
    };
    default: return (x, y, z) => { // apex: pairs of thin spokes
      const [r, , s, q] = fold(y, z, 5);
      const gap = 0.55 + q * 0.13;
      const d = smin(Math.abs(s - gap) - 0.62, Math.abs(s + gap) - 0.62, 0.5);
      return smax(d, Math.abs(x - dish(r) + 0.85) - 1.05, 0.35) * 0.9 + Math.max(0, r - R);
    };
  }
}

// built once at radius 15 and scaled to fit
export function buildWheel(type) {
  const r = 15;
  const out = { pos: [], nrm: [], mat: [], idx: [] };
  const hw = 7.2, R = r * (type === 'trail' ? 0.62 : 0.74);
  const seg = 56;
  // tyre section, rounded shoulders and a slight sidewall bulge
  const p = [], b = hw + 0.55;
  const side = [[hw - 0.9, R - 0.5, 0.5], [hw - 0.2, R + 0.15, 0.85], [b, R + (r - R) * 0.38, 1], [b + 0.05, R + (r - R) * 0.58, 1], [hw - 0.1, r - (r - R) * 0.16, 1], [hw - 1.0, r - 0.22, 1], [hw - 2.4, r, 1]];
  for (const [x, rr, a] of side) p.push([-x, rr, a]);
  p.push([0, r + 0.05, 1]);
  for (const [x, rr, a] of side.slice().reverse()) p.push([x, rr, a]);
  lathe(out, p, seg, () => M.TIRE);
  // barrel, seen between the spokes
  const X = hw - 0.6;
  lathe(out, [[X + 0.1, R + 0.1, 1], [X - 0.1, R - 0.35, 1], [X - 0.9, R - 0.75, 0.9], [X - 2.4, R - 0.95, 0.6], [-hw + 1, R - 1.3, 0.25]].reverse().map(([x, q, a]) => [x, q, a]).reverse(), seg, (j) => (j < 2 ? M.RIM : M.RIMDARK));
  const sp = spokes(type, R - 0.4, X);
  const hub = (x, y, z) => cylX(x, y, z, 0, 0, R * 0.24, X - 5, X - 1.0, 0.5);
  const cell = 0.42;
  contour(out, (x, y, z) => smin(sp(x, y, z), hub(x, y, z), 0.7), [X - 6, -R - 0.6, -R - 0.6, X + 1.4, R + 0.6, R + 0.6], cell, M.RIM, { mirror: false, ao: (x, y, z) => Math.min(sp(x, y, z), hub(x, y, z), x - X + 5.6, R - 0.6 - Math.hypot(y, z)) });
  // centre cap, disc and caliper
  lathe(out, [[X - 0.85, R * 0.17, 1], [X - 0.55, R * 0.15, 1], [X - 0.45, 0.01, 1]], 16, () => M.CALIPER);
  lathe(out, [[X - 6, R * 0.8, 0.5], [X - 5.2, R * 0.82, 0.55], [X - 4.9, R * 0.8, 0.6], [X - 4.9, R * 0.3, 0.45]], seg, () => M.DISC);
  // closed back
  lathe(out, [[-hw + 1, R - 1.3, 0.3], [-hw + 1.2, 0.01, 0.3]].reverse(), 20, () => M.PLASTIC);
  return out;
}
