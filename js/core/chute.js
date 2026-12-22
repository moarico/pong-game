// The parachute: a square canopy of puffed cells, its lines and risers, sewn here in code. Forward is +z, the hands hold the risers at y = 0.
import * as THREE from 'three';

export function chute() {
  const p = [], n = [], u = [], c = [], ix = [], CELLS = 11, R = 4.3, HALF = 0.92, CH = 2.5, Y = 4.0;
  // id 1 and 2 take the two chosen colours, 0 keeps its own
  const vert = (P, N, id, ao, col) => { const l = Math.hypot(...N) || 1; p.push(...P); n.push(N[0] / l, N[1] / l, N[2] / l); u.push((id + 0.5) / 8, ao); c.push(...(col || (id === 1 ? [0.245, 0.245, 0.245] : [0.078, 0.078, 0.078])), 0.40); return p.length / 3 - 1; };
  const foil = (t) => 0.40 * Math.pow(t, 0.42) * (1 - t) * 1.9 + 0.02, zAt = (t) => CH * (0.42 - t); // t: 0 nose, 1 tail
  const at = (a, t, top, f) => { const puff = Math.sin(f * Math.PI), h = top ? foil(t) + 0.10 * puff * (1 - t * 0.5) : -0.05 * puff - 0.02, r = R + h, s = 1 - 0.10 * (Math.abs(a) / HALF) ** 3; return [Math.sin(a) * r, Y - R + Math.cos(a) * r + (1 - t) * -0.10, zAt(t) * s]; };
  const NT = 9, NF = 4;
  for (let k = 0; k < CELLS; k++) for (const top of [1, 0]) {
    const grid = [];
    for (let j = 0; j <= NT; j++) for (let i = 0; i <= NF; i++) {
      const f = i / NF, t = (j / NT) ** 1.4, a = ((k + f) / CELLS * 2 - 1) * HALF, e = 0.01, A = at(a, t, top, f), B = at(a + e, t, top, Math.min(1, f + e * CELLS / HALF / 2)), C = at(a, Math.min(1, t + e), top, f), x = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], y = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let N = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      if ((N[0] * Math.sin(a) + N[1] * Math.cos(a) > 0) !== !!top) N = N.map((v) => -v);
      const id = Math.abs(k - (CELLS - 1) / 2) < 1.5 ? 1 : t > 0.84 ? 2 : k % 2 ? 1 : 2;
      grid.push(vert(A, N, id, top ? 0.72 + 0.28 * Math.sin(f * Math.PI) : 0.62));
    }
    for (let j = 0; j < NT; j++) for (let i = 0; i < NF; i++) { const q = j * (NF + 1) + i, g = [grid[q], grid[q + 1], grid[q + NF + 1], grid[q + NF + 2]]; ix.push(g[0], g[1], g[2], g[1], g[3], g[2]); }
    if (top) { // the open mouths along the front edge
      const a0 = (k / CELLS * 2 - 1) * HALF, a1 = ((k + 1) / CELLS * 2 - 1) * HALF, M = [];
      for (let i = 0; i <= NF; i++) { const f = i / NF, a = a0 + (a1 - a0) * f; M.push(vert(at(a, 0, 1, f), [0, 0, 1], 0, 0.4, [0.02, 0.02, 0.025]), vert(at(a, 0, 0, f), [0, 0, 1], 0, 0.4, [0.02, 0.02, 0.025])); }
      for (let i = 0; i < NF; i++) { const q = i * 2; ix.push(M[q], M[q + 1], M[q + 2], M[q + 1], M[q + 3], M[q + 2]); }
    }
  }
  const rope = (A, B, r, col = [0.62, 0.62, 0.60]) => {
    const d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize(), s = new THREE.Vector3(0, 0, 1).cross(d).normalize(), t = d.clone().cross(s), b = p.length / 3;
    for (const P of [A, B]) for (let k = 0; k < 4; k++) { const C = Math.cos(k * 1.5708) * r, S = Math.sin(k * 1.5708) * r, N = [s.x * C + t.x * S, s.y * C + t.y * S, s.z * C + t.z * S]; vert([P[0] + N[0], P[1] + N[1], P[2] + N[2]], N, 0, 1, col); }
    for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; ix.push(b + k, b + q, b + 4 + k, b + q, b + 4 + q, b + 4 + k); }
  };
  for (const m of [-1, 1]) {
    const J = [m * 0.36, 0.42, 0.02];
    for (let k = 0; k < 6; k++) { const a = m * HALF * (0.09 + 0.182 * k), s = 1 - 0.10 * (Math.abs(a) / HALF) ** 3; for (const t of [0.04, 0.36, 0.70]) { const P = [Math.sin(a) * (R - 0.02), Y - R + Math.cos(a) * (R - 0.02) - (1 - t) * 0.1, zAt(t) * s]; rope([J[0], J[1], J[2] + (0.36 - t) * 0.1], P, 0.0085); } }
    for (const z of [-0.05, 0.05]) rope(J, [m * 0.20, -0.52, -0.06 + z], 0.022, [0.05, 0.05, 0.06]); // risers down to the harness
    rope([m * 0.40, 0.02, 0.06], [m * 0.37, 0.40, -0.02], 0.012, [0.9, 0.55, 0.08]); // steering toggles
    rope([m * 0.33, 0.0, 0.07], [m * 0.46, 0.0, 0.07], 0.028, [0.75, 0.10, 0.06]);
  }
  const g = new THREE.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  F('position', p, 3); F('normal', n, 3); F('uv', u, 2); F('acol', c, 4); g.setIndex(ix); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
