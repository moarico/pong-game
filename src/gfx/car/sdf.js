// Solid modelling for the cars: shapes are signed distance functions, turned into a mesh by
// dual contouring so curved panels stay smooth and creases stay sharp. x >= 0 is modelled and
// mirrored. Units are uu in car space (x left, y up, z forward).

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- combining
export const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

// ---- 3D primitives
export function box(x, y, z, cx, cy, cz, hx, hy, hz, r = 0) {
  const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r;
  const ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0);
  return Math.sqrt(ax * ax + ay * ay + az * az) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
// cylinder along x from x0 to x1
export function cylX(x, y, z, cy, cz, r, x0, x1, rnd = 0) {
  const d = Math.hypot(y - cy, z - cz) - r + rnd, w = Math.max(x0 - x, x - x1) + rnd;
  const a = Math.max(d, 0), b = Math.max(w, 0);
  return Math.sqrt(a * a + b * b) + Math.min(Math.max(d, w), 0) - rnd;
}
export function cylZ(x, y, z, cx, cy, r, z0, z1, rnd = 0) {
  const d = Math.hypot(x - cx, y - cy) - r + rnd, w = Math.max(z0 - z, z - z1) + rnd;
  const a = Math.max(d, 0), b = Math.max(w, 0);
  return Math.sqrt(a * a + b * b) + Math.min(Math.max(d, w), 0) - rnd;
}
export function capsule(x, y, z, a, b, r0, r1 = r0) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - mix(r0, r1, h);
}
export function ellipsoid(x, y, z, c, r) {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}

// ---- 2D outlines
// Corner points [a, b, radius]: straight edges with rounded corners -> closed polygon
export function rounded(points, seg = 5) {
  const out = [], n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i], a = points[(i + n - 1) % n], b = points[(i + 1) % n];
    const r = p[2] || 0;
    if (!r) { out.push([p[0], p[1]]); continue; }
    let ux = a[0] - p[0], uy = a[1] - p[1], vx = b[0] - p[0], vy = b[1] - p[1];
    const ul = Math.hypot(ux, uy), vl = Math.hypot(vx, vy);
    ux /= ul; uy /= ul; vx /= vl; vy /= vl;
    const d = Math.min(r, ul * 0.49, vl * 0.49);
    const p0 = [p[0] + ux * d, p[1] + uy * d], p2 = [p[0] + vx * d, p[1] + vy * d];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, s = 1 - t;
      out.push([s * s * p0[0] + 2 * s * t * p[0] + t * t * p2[0], s * s * p0[1] + 2 * s * t * p[1] + t * t * p2[1]]);
    }
  }
  return out;
}
// signed distance to a closed polygon
export function polygon(points) {
  const n = points.length;
  const X = new Float64Array(n), Y = new Float64Array(n), EX = new Float64Array(n), EY = new Float64Array(n), L = new Float64Array(n);
  for (let i = 0, j = n - 1; i < n; j = i++) {
    X[i] = points[i][0]; Y[i] = points[i][1];
    EX[i] = points[j][0] - points[i][0]; EY[i] = points[j][1] - points[i][1];
    L[i] = EX[i] * EX[i] + EY[i] * EY[i] || 1e-9;
  }
  return (px, py) => {
    let d = 1e9, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const wx = px - X[i], wy = py - Y[i], ex = EX[i], ey = EY[i];
      let t = (wx * ex + wy * ey) / L[i];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const bx = wx - ex * t, by = wy - ey * t, q = bx * bx + by * by;
      if (q < d) d = q;
      const c1 = py >= Y[i], c2 = py < Y[j], c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  };
}
// smooth curve through [t, value] keys (monotone cubic)
export function curve(keys) {
  const n = keys.length, T = keys.map((k) => k[0]), V = keys.map((k) => k[1]);
  const m = new Array(n).fill(0), s = [];
  for (let i = 0; i < n - 1; i++) s.push((V[i + 1] - V[i]) / (T[i + 1] - T[i]));
  m[0] = s[0]; m[n - 1] = s[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i]);
  return (t) => {
    if (t <= T[0]) return V[0];
    if (t >= T[n - 1]) return V[n - 1];
    let i = 0;
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * V[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * V[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

// ---------------------------------------------------------------- meshing
// f(x, y, z): distance; bounds [x0,y0,z0,x1,y1,z1]; cell: grid size; ao(x,y,z): shape used for occlusion.
// Adds to `out` = { pos, nrm, mat, idx } and mirrors in x when the piece is symmetric.
export function contour(out, f, bounds, cell, kind, { mirror = true, ao = null, hidden = null } = {}) {
  const [x0, y0, z0, x1, y1, z1] = bounds;
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1;
  const V = new Float32Array(nx * ny * nz).fill(1e3);
  const at = (i, j, k) => i + nx * (j + ny * k);
  // coarse pass: only evaluate near the surface
  const B = 4, reach = cell * B * 0.9;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(x0 + (i + B / 2) * cell, y0 + (j + B / 2) * cell, z0 + (k + B / 2) * cell);
    const skip = Math.abs(c) > reach * 1.9;
    for (let c2 = k; c2 < Math.min(k + B, nz); c2++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++) {
      V[at(a, b, c2)] = skip ? c : f(x0 + a * cell, y0 + b * cell, z0 + c2 * cell);
    }
  }
  const e = cell * 0.04;
  const grad = (x, y, z, o) => {
    const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
    let gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
    const l = Math.hypot(gx, gy, gz) || 1;
    o[0] = gx / l; o[1] = gy / l; o[2] = gz / l;
    return o;
  };
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const P = [], N = [], sharp = [];
  const n0 = [0, 0, 0];
  const EDGE = [];
  for (let a = 0; a < 3; a++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
    const p = [0, 0, 0], q = [0, 0, 0];
    p[(a + 1) % 3] = q[(a + 1) % 3] = u; p[(a + 2) % 3] = q[(a + 2) % 3] = v; q[a] = 1;
    EDGE.push([...p, ...q]);
  }
  const hp = new Float64Array(12 * 3), hn = new Float64Array(12 * 3);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let c = 0; c < 8; c++) if (V[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) neg++;
    if (neg === 0 || neg === 8) continue;
    let cnt = 0, mx = 0, my = 0, mz = 0;
    for (const E of EDGE) {
      const a = V[at(i + E[0], j + E[1], k + E[2])], b = V[at(i + E[3], j + E[4], k + E[5])];
      if (a < 0 === b < 0) continue;
      let lo = 0, hi = 1, va = a, vb = b, t = 0.5;
      const px = x0 + (i + E[0]) * cell, py = y0 + (j + E[1]) * cell, pz = z0 + (k + E[2]) * cell;
      const dx = (E[3] - E[0]) * cell, dy = (E[4] - E[1]) * cell, dz = (E[5] - E[2]) * cell;
      for (let it = 0; it < 3; it++) {
        t = lo + (hi - lo) * clamp(va / (va - vb), 0.05, 0.95);
        const vm = f(px + dx * t, py + dy * t, pz + dz * t);
        if (Math.abs(vm) < cell * 0.002) break;
        if (vm < 0 === va < 0) { lo = t; va = vm; } else { hi = t; vb = vm; }
      }
      const X = px + dx * t, Y = py + dy * t, Z = pz + dz * t;
      grad(X, Y, Z, n0);
      hp[cnt * 3] = X; hp[cnt * 3 + 1] = Y; hp[cnt * 3 + 2] = Z;
      hn[cnt * 3] = n0[0]; hn[cnt * 3 + 1] = n0[1]; hn[cnt * 3 + 2] = n0[2];
      mx += X; my += Y; mz += Z; cnt++;
    }
    if (!cnt) continue;
    mx /= cnt; my /= cnt; mz /= cnt;
    // pull the vertex onto the planes through the edge crossings; finds edges and corners
    let vx = mx, vy = my, vz = mz, spread = 1;
    for (let a = 0; a < cnt; a++) for (let b = a + 1; b < cnt; b++) spread = Math.min(spread, hn[a * 3] * hn[b * 3] + hn[a * 3 + 1] * hn[b * 3 + 1] + hn[a * 3 + 2] * hn[b * 3 + 2]);
    const its = spread < 0.9 ? 14 : 5;
    for (let it = 0; it < its; it++) {
      let fx = 0, fy = 0, fz = 0;
      for (let a = 0; a < cnt; a++) {
        const o = a * 3, d = hn[o] * (hp[o] - vx) + hn[o + 1] * (hp[o + 1] - vy) + hn[o + 2] * (hp[o + 2] - vz);
        fx += hn[o] * d; fy += hn[o + 1] * d; fz += hn[o + 2] * d;
      }
      const s = 1.6 / cnt;
      vx += fx * s; vy += fy * s; vz += fz * s;
    }
    const g = cell * 0.08;
    vx = clamp(vx, x0 + i * cell - g, x0 + (i + 1) * cell + g);
    vy = clamp(vy, y0 + j * cell - g, y0 + (j + 1) * cell + g);
    vz = clamp(vz, z0 + k * cell - g, z0 + (k + 1) * cell + g);
    if (mirror && x0 <= 0) vx = Math.max(vx, 0);
    id[at(i, j, k)] = P.length / 3;
    P.push(vx, vy, vz);
    grad(vx, vy, vz, n0);
    N.push(n0[0], n0[1], n0[2]);
    sharp.push(spread < 0.72 ? 1 : 0);
  }
  // triangles, with normals split across creases
  const tris = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const q = flip ? [a, d, c, b] : [a, b, c, d];
    // cut along the diagonal that follows the surface better
    const nd = (u, v) => N[u * 3] * N[v * 3] + N[u * 3 + 1] * N[v * 3 + 1] + N[u * 3 + 2] * N[v * 3 + 2];
    if (nd(q[0], q[2]) >= nd(q[1], q[3])) tris.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    else tris.push(q[1], q[2], q[3], q[1], q[3], q[0]);
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = V[at(i, j, k)] < 0;
    if (j > 0 && k > 0 && a !== V[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (i > 0 && k > 0 && a !== V[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (i > 0 && j > 0 && a !== V[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a);
  }
  const occ = ao || f;
  const occAt = (x, y, z, n) => {
    let o = 0, w = 1, s = 0;
    for (const h of [1.2, 2.6, 5, 9]) { const d = occ(x + n[0] * h, y + n[1] * h, z + n[2] * h); o += w * clamp((h - d) / h, 0, 1); s += w; w *= 0.72; }
    return clamp(1 - (o / s) * 1.25, 0.05, 1);
  };
  const cache = new Map();
  const start = out.pos.length / 3;
  const push = (v, n) => {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    out.pos.push(x, y, z);
    out.nrm.push(n[0], n[1], n[2]);
    out.mat.push(kind, occAt(x, y, z, n));
    return out.pos.length / 3 - 1;
  };
  const vert = (v, cx, cy, cz) => {
    if (!sharp[v]) {
      let r = cache.get(v * 64);
      if (r === undefined) { r = push(v, [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]); cache.set(v * 64, r); }
      return r;
    }
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    const t = 0.3, n = grad(x + (cx - x) * t, y + (cy - y) * t, z + (cz - z) * t, [0, 0, 0]);
    for (let s = 1; s < 64; s++) {
      const r = cache.get(v * 64 + s);
      if (r === undefined) { const q = push(v, n); cache.set(v * 64 + s, q); return q; }
      if (out.nrm[r * 3] * n[0] + out.nrm[r * 3 + 1] * n[1] + out.nrm[r * 3 + 2] * n[2] > 0.94) return r;
    }
    return push(v, n);
  };
  const i0 = out.idx.length;
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
    const cx = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, cy = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, cz = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3;
    if (mirror && P[a * 3] + P[b * 3] + P[c * 3] < 1e-6) continue;
    if (hidden && hidden(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]) && hidden(P[b * 3], P[b * 3 + 1], P[b * 3 + 2]) && hidden(P[c * 3], P[c * 3 + 1], P[c * 3 + 2])) continue;
    out.idx.push(vert(a, cx, cy, cz), vert(b, cx, cy, cz), vert(c, cx, cy, cz));
  }
  if (mirror) mirrorX(out, start, i0);
  return out;
}

export function mirrorX(out, start, i0) {
  const end = out.pos.length / 3, i1 = out.idx.length, off = end - start;
  for (let v = start; v < end; v++) {
    out.pos.push(-out.pos[v * 3], out.pos[v * 3 + 1], out.pos[v * 3 + 2]);
    out.nrm.push(-out.nrm[v * 3], out.nrm[v * 3 + 1], out.nrm[v * 3 + 2]);
    out.mat.push(out.mat[v * 2], out.mat[v * 2 + 1]);
  }
  for (let i = i0; i < i1; i += 3) out.idx.push(out.idx[i] + off, out.idx[i + 2] + off, out.idx[i + 1] + off);
}
