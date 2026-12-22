// Measurements, colours and outlines every part of the stadium is built from.
import * as THREE from 'three';
import { ARENA, S } from '../../config.js';
import { wallOutline } from '../../arena.js';

export const HX = ARENA.halfX * S, HZ = ARENA.halfZ * S, H = ARENA.height * S, RR = ARENA.rampR * S;

export const GW = ARENA.goalHalfW * S, GH = ARENA.goalH * S, GD = ARENA.goalDepth * S;

export const GAP = 11.6; // half width of the opening in the end stands

export const BOARD0 = RR, BOARD1 = 4.7;

const BLUE = [0.012, 0.09, 0.42], ORANGE = [0.55, 0.12, 0.012];

export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const teamMix = (z) => mix3(BLUE, ORANGE, smooth(-16, 16, z));

// wall outline in metres with outward normals; split at the goal mouths and the stand gaps
export function outline(step = 4, arcs = 10) {
  const src = wallOutline(step / S, arcs).map((p) => ({ x: p.x * S, z: p.z * S, ox: -p.nx, oz: -p.nz, end: p.wall === 'orange' ? 1 : p.wall === 'blue' ? -1 : 0 }));
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const a = src[i], b = src[(i + 1) % src.length];
    out.push(a);
    if (Math.abs(a.oz) > 0.99 && Math.abs(b.oz) > 0.99) {
      const cuts = [GAP, -GAP].map((gx) => (gx - a.x) / (b.x - a.x)).filter((t) => t > 1e-4 && t < 1 - 1e-4).sort((p, q) => p - q);
      for (const t of cuts) out.push({ x: a.x + (b.x - a.x) * t, z: a.z, ox: a.ox, oz: a.oz, end: a.end });
    }
  }
  let s = 0;
  out.forEach((p, i) => { if (i) s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z); p.s = s; });
  return out;
}

// sweep a cross-section [offset outward, y] around the outline. Walking outward or upward
// makes faces that look at the pitch or the sky.
export function sweep(b, ring, prof, { skip = null, colorOf = null, ao = null } = {}) {
  const n = ring.length;
  for (let j = 0; j < prof.length - 1; j++) {
    const [o0, y0] = prof[j], [o1, y1] = prof[j + 1];
    const l = Math.hypot(o1 - o0, y1 - y0) || 1;
    const no = -(y1 - y0) / l, ny = (o1 - o0) / l;
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      if (skip && skip(p, q)) continue;
      const v = (r, o, y, a) => b.vert([r.x + r.ox * o, y, r.z + r.oz * o], [r.ox * no, ny, r.oz * no], colorOf ? colorOf(r.x + r.ox * o, y, r.z + r.oz * o) : b.color, a);
      const a0 = ao ? ao[j] : 1, a1 = ao ? ao[j + 1] : 1;
      const k = v(p, o0, y0, a0); v(q, o0, y0, a0); v(q, o1, y1, a1); v(p, o1, y1, a1);
      b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
}

export const inGoal = (p, q) => p.end !== 0 && q.end !== 0 && Math.abs((p.x + q.x) / 2) < GW;

export const inGap = (p, q) => p.end !== 0 && q.end !== 0 && Math.abs((p.x + q.x) / 2) < GAP;

// plain geometry with uv: u = metres along the wall, v = 0..1 over the profile
export function wallGeometry(ring, prof, skip) {
  const pos = [], uv = [], nrm = [], idx = [];
  const n = ring.length, m = prof.length;
  const len = [0];
  for (let j = 1; j < m; j++) len.push(len[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    if (skip && skip(p, q)) continue;
    const s0 = p.s, s1 = i === n - 1 ? p.s + Math.hypot(q.x - p.x, q.z - p.z) : q.s;
    const o = pos.length / 3;
    for (let j = 0; j < m; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(m - 1, j + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, no = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      for (const [r, s] of [[p, s0], [q, s1]]) {
        pos.push(r.x + r.ox * prof[j][0], prof[j][1], r.z + r.oz * prof[j][0]);
        nrm.push(r.ox * no, ny, r.oz * no);
        uv.push(s, len[j] / len[m - 1]);
      }
    }
    for (let j = 0; j < m - 1; j++) { const k = o + j * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
