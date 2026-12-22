// Sculpts the giant basketball player of the finale (arms out, facing +z, centimetres),
// simplifies the mesh and writes src/gfx/legendMesh.js. Run after editing: node scripts/bake-legend.mjs
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { contour, capsule, ellipsoid, box, smin, smax, smooth } from '../src/gfx/car/sdf.js';

export const K = { SKIN: 0, JERSEY: 1, SHORTS: 2, SHOE: 3, SOLE: 4, SOCK: 5, BAND: 6, EYE: 7 };
const E = ellipsoid, C = capsule;

const torso = (x, y, z) => {
  let d = E(x, y, z, [0, 140, -0.5], [18.5, 17, 11.5]);
  d = smin(d, E(x, y, z, [8.5, 143, 6.5], [9, 7.5, 5]), 5); // chest muscles
  d = smin(d, E(x, y, z, [0, 118, 0], [14.2, 21, 9.6]), 9);
  d = smin(d, E(x, y, z, [0, 103, -0.5], [15.8, 12, 11]), 7);
  return smin(d, C(x, y, z, [6, 158, -2.5], [18, 153, -1.5], 5, 6), 7); // shoulders' slope
};
const head = (x, y, z) => {
  let d = E(x, y, z, [0, 186, -0.5], [7.7, 10.4, 9.8]);
  d = smin(d, E(x, y, z, [0, 178, 2.6], [6.1, 7.6, 7.2]), 5);
  d = smin(d, E(x, y, z, [0, 172.6, 6.4], [3, 2.2, 2.8]), 3); // chin
  d = smin(d, E(x, y, z, [3.4, 186.6, 7.9], [3.6, 1.2, 1.6]), 2); // brow
  d = smin(d, E(x, y, z, [4.7, 180.6, 5.8], [2, 1.7, 2.2]), 2.4); // cheek
  d = smax(d, -E(x, y, z, [3.1, 184, 9.8], [2.3, 1.5, 1.7]), 1.6); // eye socket
  d = smin(d, C(x, y, z, [0, 184.8, 8.9], [0, 180.4, 10.9], 0.75, 1.15), 1.6); // nose
  d = smin(d, E(x, y, z, [1.25, 180, 10], [1.05, 0.85, 1]), 0.9);
  d = smin(d, E(x, y, z, [0, 177.3, 9.1], [2.7, 0.75, 1.3]), 0.7); // lips
  d = smin(d, E(x, y, z, [0, 175.8, 8.9], [2.3, 0.85, 1.3]), 0.7);
  d = smin(d, E(x, y, z, [7.7, 182.6, -0.8], [1.1, 3.1, 2]), 0.8); // ear
  d = smax(d, -E(x, y, z, [8.7, 182.8, 0], [0.7, 1.9, 1.1]), 0.5);
  d = smin(d, C(x, y, z, [0, 157, -2.5], [0, 173, -0.5], 6.7, 5.9), 3.5);
  return smin(d, C(x, y, z, [5, 173, -1.5], [2, 158, 3.5], 1.7, 1.5), 2.2); // neck tendons
};
const arm = (x, y, z) => {
  let d = E(x, y, z, [20.5, 152, -1.5], [8.4, 7.6, 7.6]);
  d = smin(d, C(x, y, z, [21, 151.5, -1.5], [49, 152, -2], 6, 4.4), 4);
  d = smin(d, E(x, y, z, [35, 152.6, 1.8], [9.5, 4.6, 4.6]), 3); // biceps
  d = smin(d, E(x, y, z, [35, 150.6, -4.6], [10, 4.3, 4]), 3); // triceps
  d = smin(d, C(x, y, z, [49, 152, -2], [76, 152, -1], 4.4, 2.9), 2.5);
  d = smin(d, E(x, y, z, [57, 152.4, -1], [9.5, 4.9, 5]), 3);
  d = smin(d, box(x, y, z, 84, 152, 0, 5.6, 1.7, 4.7, 1.6), 3);
  for (const [z0, l, s] of [[-3.7, 7.6, -1.5], [-1.3, 9.6, -0.5], [1.3, 10, 0.5], [3.7, 9, 1.6]]) {
    d = smin(d, C(x, y, z, [88.5, 152, z0], [88.5 + l * 0.55, 151.8, z0 + s * 0.6], 1.15, 1), 0.7);
    d = smin(d, C(x, y, z, [88.5 + l * 0.55, 151.8, z0 + s * 0.6], [88.5 + l, 150.7, z0 + s], 1, 0.8), 0.3);
  }
  d = smin(d, C(x, y, z, [81, 151.5, 3.5], [85.5, 150.6, 8], 1.7, 1.25), 1.6);
  return smin(d, C(x, y, z, [85.5, 150.6, 8], [90, 150, 9.8], 1.2, 0.95), 0.4);
};
const leg = (x, y, z) => {
  let d = C(x, y, z, [9.5, 98, 0], [10.5, 55, 1], 9.6, 6);
  d = smin(d, E(x, y, z, [10.5, 78, 3.5], [7, 18, 6]), 4);
  d = smin(d, E(x, y, z, [10.5, 53.5, 3.4], [4.6, 5, 4]), 3); // kneecap
  d = smin(d, C(x, y, z, [10.5, 53, 0.5], [11, 9, -2], 5.4, 3.4), 3);
  d = smin(d, E(x, y, z, [12.4, 37, -3.6], [4.2, 11, 4.6]), 3); // calf
  return smin(d, E(x, y, z, [8.6, 35, -3.4], [3.9, 10, 4.4]), 3);
};
const jersey = (x, y, z) => {
  const fold = 0.35 * Math.sin(y * 0.55 + x * 0.35) * smooth(132, 108, y) + 0.25 * Math.sin(x * 0.7 - y * 0.2);
  let d = torso(x, y, z) - 1.3 - fold;
  d = smax(d, -E(x, y, z, [0, 163, 5.5], [10.5, 15, 16]), 1); // neck line
  d = smax(d, -(Math.hypot((x - 25.5) * 1.05, (y - 151) * 0.72) - 9.2), 1); // arm hole
  return smax(d, 101 - y, 0.8);
};
const shorts = (x, y, z) => {
  const a = Math.atan2(z, x - 11);
  const fold = 0.7 * Math.sin(a * 5 + 1) * smooth(95, 62, y) + 0.3 * Math.sin(a * 9 + y * 0.1);
  let d = C(x, y, z, [9.2, 99, -0.3], [11.6, 60, 0.6], 11.6, 13.6) - fold;
  d = smin(d, E(x, y, z, [0, 103, -0.5], [17.4, 13, 12.6]), 5);
  d = smax(d, y - 109, 0.8);
  d = smax(d, 60 - y, 0.8);
  d = smax(d, 0.35 - x + smooth(86, 92, y) * 9, 0.6);
  return smax(d, -(C(x, y, z, [11, 82, 0.4], [11.6, 50, 0.6], 9.5, 12.4)), 0.8); // open at the knee
};
const foot = (x, y, z) => {
  let d = C(x, y, z, [11.2, 7, -4], [12, 4.6, 15], 5.2, 4.2);
  d = smin(d, C(x, y, z, [11, 14, -2.6], [11, 7, -3], 5, 5.4), 3);
  d = smin(d, E(x, y, z, [12.2, 4.6, 14], [5.3, 4, 7]), 3);
  return smax(d, 2.6 - y, 0.6);
};
const sole = (x, y, z) => Math.max(Math.max(Math.hypot(Math.max(Math.abs(x - 11.7 - Math.max(0, z - 4) * 0.03) - 0.6 - 1.2 * smooth(-4, 14, z), 0), Math.max(Math.abs(z - 5.6) - 11, 0)) - 4.7, y - 3.1 - smooth(8, 21, z) * 0.9), 0.2 - y) * 0.95;

const out = { pos: [], nrm: [], mat: [], idx: [] };
const all = (x, y, z) => Math.min(jersey(x, y, z), y > 150 ? head(x, y, z) : 99, x > 10 && y > 135 ? arm(x, y, z) : 99, y < 115 ? Math.min(leg(x, y, z), shorts(x, y, z)) : 99);
const add = (f, b, cell, k) => contour(out, f, b, cell, k, { ao: all });
add(head, [-0.5, 154, -14, 13, 199, 15], 0.42, K.SKIN);
add((x, y, z) => smin(smin(torso(x, y, z), arm(x, y, z), 5), C(x, y, z, [0, 150, -2.5], [0, 162, -2], 7, 6.6), 4), [-0.7, 131, -15, 101, 167, 15], 0.62, K.SKIN);
add(leg, [-0.8, 12, -13, 24, 88, 15], 0.85, K.SKIN);
add(jersey, [-0.8, 99, -17, 28, 165, 18], 0.75, K.JERSEY);
add(shorts, [-0.8, 58, -18, 30, 111, 19], 0.85, K.SHORTS);
add(foot, [3, 1, -13, 21, 22, 25], 0.6, K.SHOE);
add(sole, [3, -1, -13, 22, 6, 25], 0.6, K.SOLE);
add((x, y, z) => smax(C(x, y, z, [11, 24, -2.2], [11, 14, -2.2], 5.2, 4.6), y - 23.5, 0.8), [3, 11, -11, 19, 26, 7], 0.6, K.SOCK);
add((x, y, z) => smax(Math.hypot(y - 152, z + 1.1) - 4.1, Math.abs(x - 73) - 2.8, 1), [68, 146, -7, 78, 158, 6], 0.55, K.BAND);
add((x, y, z) => E(x, y, z, [3.1, 183.9, 7.35], [1.5, 0.85, 1.3]), [0, 182, 5, 6, 186, 10], 0.25, K.EYE);

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;
const n0 = out.pos.length / 3, attr = new Float32Array(n0 * 5);
for (let i = 0; i < n0; i++) attr.set([out.nrm[i * 3], out.nrm[i * 3 + 1], out.nrm[i * 3 + 2], out.mat[i * 2 + 1], out.mat[i * 2] / 4], i * 5);
const [idx, err] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(out.idx), new Float32Array(out.pos), 3, attr, 5, [0.6, 0.6, 0.6, 0.2, 3], null, 22000 * 3, 0.02, []);
const map = new Map(), order = [];
const I = Uint16Array.from(idx, (v) => { let r = map.get(v); if (r === undefined) { r = order.length; order.push(v); map.set(v, r); } return r; });
if (order.length > 65535) throw new Error('too many vertices');
const v = new Int16Array(order.length * 6), raw = new Uint8Array(v.buffer);
order.forEach((s, i) => {
  for (let k = 0; k < 3; k++) v[i * 6 + k] = Math.round(out.pos[s * 3 + k] * 150);
  let [x, y, z] = [out.nrm[s * 3], out.nrm[s * 3 + 1], out.nrm[s * 3 + 2]];
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; z /= l;
  if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox < 0 ? -1 : 1); y = (1 - Math.abs(ox)) * (y < 0 ? -1 : 1); }
  v[i * 6 + 3] = Math.round(x * 32767); v[i * 6 + 4] = Math.round(y * 32767);
  raw[i * 12 + 10] = out.mat[s * 2]; raw[i * 12 + 11] = Math.round(out.mat[s * 2 + 1] * 255);
});
const b = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
writeFileSync(new URL('../src/gfx/legendMesh.js', import.meta.url), `// Generated by scripts/bake-legend.mjs - do not edit.\nexport const LEGEND = { v: '${b(v)}', i: '${b(I)}' };\n`);
console.log(`${out.idx.length / 3} -> ${I.length / 3} tris, ${order.length} verts, err ${err.toFixed(4)}`);
