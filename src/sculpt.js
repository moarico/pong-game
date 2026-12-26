import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Digital clay. A creature is described as a field of soft primitives (ellipsoids,
// tapering limbs, rounded boxes) that melt into one another, get carved, wrinkled
// and pitted, and is then skinned into one continuous mesh (naive surface nets).
// Every vertex gets its true surface normal, with finer relief than the mesh
// itself can hold, and the light it would lose in its own folds: creases dark,
// ridges worn. Only the blocks of space near the surface are ever evaluated, so
// a head of twenty thousand vertices takes a few hundredths of a second.
// ---------------------------------------------------------------------------

// Smooth 3D value noise (0..1), good enough for bumps, wrinkles and mottling.
const PERM = new Uint8Array(512);
const VAL = new Float32Array(256);
{
  let s = 1337;
  const r = () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s >>> 8) / 16777216;
  };
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  for (let i = 0; i < 256; i++) VAL[i] = r();
}
export function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let fx = x - xi;
  let fy = y - yi;
  let fz = z - zi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const X = xi & 255;
  const Y = yi & 255;
  const Z = zi & 255;
  const A = PERM[X] + Y;
  const B = PERM[X + 1] + Y;
  const AA = PERM[A & 511] + Z;
  const AB = PERM[(A + 1) & 511] + Z;
  const BA = PERM[B & 511] + Z;
  const BB = PERM[(B + 1) & 511] + Z;
  const v = (h) => VAL[PERM[h & 511]];
  const x00 = v(AA) + (v(BA) - v(AA)) * fx;
  const x10 = v(AB) + (v(BB) - v(AB)) * fx;
  const x01 = v(AA + 1) + (v(BA + 1) - v(AA + 1)) * fx;
  const x11 = v(AB + 1) + (v(BB + 1) - v(AB + 1)) * fx;
  const y0 = x00 + (x10 - x00) * fy;
  const y1 = x01 + (x11 - x01) * fy;
  return y0 + (y1 - y0) * fz;
}
export const fbm3 = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1 + 3.7, y * 2.1, z * 2.1 - 1.3) * 0.3 + noise3(x * 4.3, y * 4.3 + 7.1, z * 4.3) * 0.15;
// Sharp creases where the noise crosses its middle: wrinkles, cracks (0 crease .. 1 between).
export const ridge3 = (x, y, z) => Math.min(1, Math.abs(noise3(x, y, z) - 0.5) * 4);

const _inv = new THREE.Matrix4();
const _v = new THREE.Vector3();

export class Clay {
  // mirror: model only the +x half; the other is its reflection.
  constructor({ mirror = false } = {}) {
    this.mirror = mirror;
    this.prims = [];
    this.relief = null; // (x, y, z) => metres, raises the surface itself
    this.fine = null; // (x, y, z) => metres, only felt by the normals
    this.maxRelief = 0.08;
  }

  push(p, o) {
    p.k = o.k ?? 0.15;
    p.sub = !!o.sub;
    p.m = o.m;
    this.prims.push(p);
    return this;
  }

  // An ellipsoid, optionally turned (Euler, radians).
  ell(x, y, z, rx, ry, rz, o = {}) {
    let M = null;
    if (o.rot) {
      _inv.makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2])).setPosition(x, y, z).invert();
      M = _inv.elements.slice();
    }
    const d = (px, py, pz) => {
      let lx = px - x;
      let ly = py - y;
      let lz = pz - z;
      if (M) {
        lx = M[0] * px + M[4] * py + M[8] * pz + M[12];
        ly = M[1] * px + M[5] * py + M[9] * pz + M[13];
        lz = M[2] * px + M[6] * py + M[10] * pz + M[14];
      }
      const ax = lx / rx;
      const ay = ly / ry;
      const az = lz / rz;
      const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
      const bx = ax / rx;
      const by = ay / ry;
      const bz = az / rz;
      const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
      return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
    };
    return this.push({ d, cx: x, cy: y, cz: z, cr: Math.max(rx, ry, rz) }, o);
  }

  // A limb from a to b, radius ra to rb.
  cap(a, b, ra, rb, o = {}) {
    const [ax, ay, az] = a;
    const bx = b[0] - ax;
    const by = b[1] - ay;
    const bz = b[2] - az;
    const L2 = bx * bx + by * by + bz * bz || 1e-9;
    const d = (px, py, pz) => {
      const qx = px - ax;
      const qy = py - ay;
      const qz = pz - az;
      let t = (qx * bx + qy * by + qz * bz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = qx - bx * t;
      const ey = qy - by * t;
      const ez = qz - bz * t;
      return Math.sqrt(ex * ex + ey * ey + ez * ez) - (ra + (rb - ra) * t);
    };
    return this.push({ d, cx: ax + bx / 2, cy: ay + by / 2, cz: az + bz / 2, cr: Math.sqrt(L2) / 2 + Math.max(ra, rb) }, o);
  }

  // A run of limbs through points; radii per point.
  limb(points, radii, o = {}) {
    for (let i = 0; i < points.length - 1; i++) this.cap(points[i], points[i + 1], radii[i], radii[i + 1], { ...o, k: i ? Math.min(o.k ?? 0.15, 0.6 * Math.min(radii[i], radii[i + 1])) : o.k });
    return this;
  }

  box(x, y, z, hx, hy, hz, r, o = {}) {
    let M = null;
    if (o.rot) {
      _inv.makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2])).setPosition(x, y, z).invert();
      M = _inv.elements.slice();
    }
    const d = (px, py, pz) => {
      let lx = px - x;
      let ly = py - y;
      let lz = pz - z;
      if (M) {
        lx = M[0] * px + M[4] * py + M[8] * pz + M[12];
        ly = M[1] * px + M[5] * py + M[9] * pz + M[13];
        lz = M[2] * px + M[6] * py + M[10] * pz + M[14];
      }
      const qx = Math.abs(lx) - hx + r;
      const qy = Math.abs(ly) - hy + r;
      const qz = Math.abs(lz) - hz + r;
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const oz = Math.max(qz, 0);
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
    };
    return this.push({ d, cx: x, cy: y, cz: z, cr: Math.hypot(hx, hy, hz) }, o);
  }

  // Any distance function, with a bounding sphere.
  fn(d, cx, cy, cz, cr, o = {}) {
    return this.push({ d, cx, cy, cz, cr }, o);
  }

  // The field at a point, over a list of primitives.
  at(list, x, y, z) {
    if (this.mirror && x < 0) x = -x;
    let d = 1e3;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const b = p.d(x, y, z);
      const k = p.k;
      if (p.sub) {
        const nb = -b;
        const h = Math.max(k - Math.abs(d - nb), 0) / k;
        d = Math.max(d, nb) + h * h * k * 0.25;
      } else {
        const h = Math.max(k - Math.abs(d - b), 0) / k;
        d = Math.min(d, b) + h * h * k * -0.25;
      }
    }
    return d;
  }

  // The blend of materials at a point: [{m, w}, ...] folded into one description.
  surfaceAt(list, x, y, z) {
    if (this.mirror && x < 0) x = -x;
    let d = 1e3;
    let cur = null;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const b = p.sub ? -p.d(x, y, z) : p.d(x, y, z);
      if (!p.m) {
        d = p.sub ? Math.max(d, b) : Math.min(d, b);
        continue;
      }
      if (!cur) {
        cur = { ...p.m, color: [...p.m.color] };
        d = b;
        continue;
      }
      const k = Math.max(p.k * 0.7, 0.02);
      // How much of this primitive's own surface shows here.
      let w = 0.5 + (0.5 * (p.sub ? b - d : d - b)) / k;
      w = w < 0 ? 0 : w > 1 ? 1 : w;
      if (w > 0) {
        const m = p.m;
        for (let c = 0; c < 3; c++) cur.color[c] += (m.color[c] - cur.color[c]) * w;
        cur.rough += (m.rough - cur.rough) * w;
        cur.metal += (m.metal - cur.metal) * w;
        cur.trans += (m.trans - cur.trans) * w;
        cur.bump += (m.bump - cur.bump) * w;
        cur.rim += (m.rim - cur.rim) * w;
        if (w > 0.5) cur.pat = m.pat;
      }
      d = p.sub ? Math.max(d, b) : Math.min(d, b);
    }
    return cur;
  }

  // Skin the clay into MeshBuilder B. min, max: the box; cell: mesh size (m).
  // paint(x, y, z, n, { ao, edge, m }) may return [r, g, b] multipliers (or a number).
  // uv(x, y, z, n) -> [u, v]; matrix places the result; ao: how far folds shade (m).
  skin(B, min, max, cell, { paint = null, uv = null, matrix = null, weights = null, ao = 0.5, aoK = 1 } = {}) {
    const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
    const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
    const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
    const BL = 6;
    const N = nx * ny * nz;
    const F = new Float32Array(N).fill(1);
    const bx = Math.ceil(nx / BL);
    const by = Math.ceil(ny / BL);
    const bz = Math.ceil(nz / BL);
    const lists = new Array(bx * by * bz).fill(null);
    const half = ((BL - 1) * cell) / 2;
    const rad = Math.sqrt(3) * half;
    const mrel = this.relief ? this.maxRelief : 0;
    const reach = rad + cell * 2 + ao + mrel;
    const relief = this.relief;
    for (let k = 0; k < bz; k++) {
      for (let j = 0; j < by; j++) {
        for (let i = 0; i < bx; i++) {
          const cx = min[0] + (i * BL + (BL - 1) / 2) * cell;
          const cy = min[1] + (j * BL + (BL - 1) / 2) * cell;
          const cz = min[2] + (k * BL + (BL - 1) / 2) * cell;
          const list = [];
          for (const p of this.prims) {
            const ax = this.mirror ? Math.max(Math.abs(cx), 0) : cx;
            const dd = Math.hypot(ax - p.cx, cy - p.cy, cz - p.cz) - p.cr;
            if (dd < reach + p.k) list.push(p);
          }
          if (!list.length) continue;
          const dc = this.at(list, cx, cy, cz);
          const active = Math.abs(dc) < (rad + cell) * 1.35 + mrel;
          const i1 = Math.min(nx, (i + 1) * BL);
          const j1 = Math.min(ny, (j + 1) * BL);
          const k1 = Math.min(nz, (k + 1) * BL);
          if (!active && dc > 0) continue;
          if (active) lists[(k * by + j) * bx + i] = list;
          for (let kk = k * BL; kk < k1; kk++) {
            for (let jj = j * BL; jj < j1; jj++) {
              let q = (kk * ny + jj) * nx + i * BL;
              for (let ii = i * BL; ii < i1; ii++, q++) {
                if (!active) {
                  F[q] = -1;
                  continue;
                }
                const x = min[0] + ii * cell;
                const y = min[1] + jj * cell;
                const z = min[2] + kk * cell;
                let d = this.at(list, x, y, z);
                if (relief && Math.abs(d) < mrel + cell * 2) d -= relief(this.mirror ? Math.abs(x) : x, y, z);
                F[q] = d;
              }
            }
          }
        }
      }
    }
    // One vertex per cell the surface passes through, at the mean of its edge crossings.
    const vid = new Int32Array(N).fill(-1);
    const base = B.count;
    const P = [];
    const cellList = [];
    const off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
    const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    let count = 0;
    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const q = (k * ny + j) * nx + i;
          let mask = 0;
          for (let c = 0; c < 8; c++) if (F[q + off[c]] < 0) mask |= 1 << c;
          if (mask === 0 || mask === 255) continue;
          let sx = 0;
          let sy = 0;
          let sz = 0;
          let n = 0;
          for (const [a, b] of EDGE) {
            const ina = (mask >> a) & 1;
            if (ina === ((mask >> b) & 1)) continue;
            const fa = F[q + off[a]];
            const fb = F[q + off[b]];
            const t = fa / (fa - fb);
            sx += (a & 1) + ((b & 1) - (a & 1)) * t;
            sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
            n++;
          }
          vid[q] = count++;
          P.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (k + sz / n) * cell);
          cellList.push(i, j, k);
        }
      }
    }
    // Vertices: normal, shade, material.
    const full = (x, y, z, list) => {
      let d = this.at(list, x, y, z);
      if (relief) d -= relief(this.mirror ? Math.abs(x) : x, y, z);
      return d;
    };
    const fine = this.fine;
    const e = cell * 0.45;
    const nrm = new THREE.Vector3();
    const nm = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    for (let v = 0; v < count; v++) {
      const x = P[v * 3];
      const y = P[v * 3 + 1];
      const z = P[v * 3 + 2];
      let list = null;
      for (let s = 0; s < 8 && !list; s++) {
        const ii = Math.min(bx - 1, Math.floor((cellList[v * 3] + (s & 1)) / BL));
        const jj = Math.min(by - 1, Math.floor((cellList[v * 3 + 1] + ((s >> 1) & 1)) / BL));
        const kk = Math.min(bz - 1, Math.floor((cellList[v * 3 + 2] + ((s >> 2) & 1)) / BL));
        list = lists[(kk * by + jj) * bx + ii];
      }
      list = list || this.prims;
      nrm.set(
        full(x + e, y, z, list) - full(x - e, y, z, list),
        full(x, y + e, z, list) - full(x, y - e, z, list),
        full(x, y, z + e, list) - full(x, y, z - e, list),
      );
      if (fine) {
        const f = e * 0.6;
        const X = this.mirror ? Math.abs(x) : x;
        const sg = this.mirror && x < 0 ? -1 : 1;
        nrm.x -= sg * (fine(X + f, y, z) - fine(X - f, y, z)) * (e / f);
        nrm.y -= (fine(X, y + f, z) - fine(X, y - f, z)) * (e / f);
        nrm.z -= (fine(X, y, z + f) - fine(X, y, z - f)) * (e / f);
      }
      if (nrm.lengthSq() < 1e-18) nrm.set(0, 1, 0);
      nrm.normalize();
      // Shade: how much nearer than expected everything is, stepping off the surface.
      let occ = 0;
      let w = 0.55;
      for (let s = 0; s < 3; s++) {
        const dd = ao * [0.12, 0.38, 1][s];
        occ += Math.max(0, dd - this.at(list, x + nrm.x * dd, y + nrm.y * dd, z + nrm.z * dd)) / dd * w;
        w *= 0.75;
      }
      const shade = Math.max(0.12, 1 - occ * aoK);
      // Ridges: the clay is thin just beneath them.
      const de = ao * 0.12;
      const edge = Math.min(1, Math.max(0, (this.at(list, x - nrm.x * de, y - nrm.y * de, z - nrm.z * de) + de) / de) * 1.6);
      const m = this.surfaceAt(list, x, y, z) || B._lastM;
      let t = paint ? paint(x, y, z, nrm, { ao: shade, edge, m }) : 1;
      if (!Array.isArray(t)) t = [t, t, t];
      _v.set(x, y, z);
      if (matrix) {
        _v.applyMatrix4(matrix);
        nrm.applyMatrix3(nm).normalize();
      }
      const [uu, vv] = uv ? uv(x, y, z, nrm) : [x + z, y];
      B.pos.push(_v.x, _v.y, _v.z);
      B.nor.push(nrm.x, nrm.y, nrm.z);
      B.uv.push(uu, vv);
      B.col.push(m.color[0] * t[0] * shade, m.color[1] * t[1] * shade, m.color[2] * t[2] * shade);
      B.mat.push(m.rough, m.metal, m.trans * shade, m.bump);
      B.pat.push(m.pat, m.rim * (m.keepRim ? 1 : 0.35 + 0.65 * shade));
      if (B.boneIndex) B.pushWeights(weights, _v);
    }
    // Quads across every grid edge the surface crosses.
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      a += base;
      b += base;
      c += base;
      d += base;
      if (flip) B.idx.push(a, c, b, b, c, d);
      else B.idx.push(a, b, c, b, d, c);
    };
    const sX = 1;
    const sY = nx;
    const sZ = nx * ny;
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const q = (k * ny + j) * nx + i;
          const s0 = F[q] < 0;
          if (s0 !== F[q + sX] < 0) quad(vid[q - sY - sZ], vid[q - sZ], vid[q - sY], vid[q], !s0);
          if (s0 !== F[q + sY] < 0) quad(vid[q - sX - sZ], vid[q - sZ], vid[q - sX], vid[q], s0);
          if (s0 !== F[q + sZ] < 0) quad(vid[q - sX - sY], vid[q - sY], vid[q - sX], vid[q], !s0);
        }
      }
    }
    return count;
  }
}

// A curved, tapering spike (fang, horn, claw, spine) from `base` along `dir`,
// bending toward `bend`. sides < 8 gives a faceted look when flat is set.
export function spike(B, base, dir, len, r, m, { bend = null, bow = 0.3, sides = 7, segs = 6, flat = 1, tint = null, taper = 1.15, root = 0.12 } = {}) {
  const D = new THREE.Vector3(...(Array.isArray(dir) ? dir : [dir.x, dir.y, dir.z])).normalize();
  const O = new THREE.Vector3(...(Array.isArray(base) ? base : [base.x, base.y, base.z]));
  const Q = bend ? new THREE.Vector3(...(Array.isArray(bend) ? bend : [bend.x, bend.y, bend.z])).normalize() : null;
  const side = new THREE.Vector3(Math.abs(D.y) > 0.9 ? 1 : 0, Math.abs(D.y) > 0.9 ? 0 : 1, 0).cross(D).normalize();
  if (Q) {
    side.copy(Q).addScaledVector(D, -Q.dot(D));
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
  }
  const other = new THREE.Vector3().crossVectors(D, side).normalize();
  const rings = [];
  for (let j = 0; j <= segs; j++) {
    const t = j / segs;
    const c = O.clone().addScaledVector(D, (t - root) * len);
    if (Q) c.addScaledVector(Q, bow * len * t * t);
    const rr = Math.max(r * Math.pow(1 - t, taper) * (t < 0.15 ? 0.85 + t : 1), r * 0.015);
    const ring = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      ring.push(c.clone().addScaledVector(side, Math.cos(a) * rr).addScaledVector(other, Math.sin(a) * rr * flat));
    }
    rings.push(ring);
  }
  B.grid(rings, m, null, { closed: true, tint: tint ? (p) => tint(p, Math.min(1, Math.max(0, p.distanceTo(O) / len))) : null });
}

// A faceted crystal shard with a sheared, chiselled tip: flat facets, uv.x running
// 0..sides round it (for lit edges), uv.y 0..1 along it.
export function shard(B, base, dir, len, r, m, { sides = 6, flat = 0.75, tip = 0.3, twist = 0, tint = null, rnd = Math.random } = {}) {
  const D = new THREE.Vector3(...(Array.isArray(dir) ? dir : [dir.x, dir.y, dir.z])).normalize();
  const O = new THREE.Vector3(...(Array.isArray(base) ? base : [base.x, base.y, base.z]));
  const S = new THREE.Vector3(Math.abs(D.y) > 0.9 ? 1 : 0, Math.abs(D.y) > 0.9 ? 0 : 1, 0).cross(D).normalize().applyAxisAngle(D, twist);
  const T = new THREE.Vector3().crossVectors(D, S).normalize();
  const jit = Array.from({ length: sides }, () => 0.8 + rnd() * 0.4);
  const apex = O.clone().addScaledVector(D, len).addScaledVector(S, (rnd() - 0.5) * r * 0.7).addScaledVector(T, (rnd() - 0.5) * r * 0.5);
  const lv = [[-0.12, 0.55], [0.12, 0.92], [1 - tip, 1.0]];
  const rings = lv.map(([h, k], l) => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    const hh = h * len + (l === 2 ? (jit[i] - 1) * len * 0.35 : 0);
    return O.clone().addScaledVector(D, hh).addScaledVector(S, Math.cos(a) * r * k * jit[i]).addScaledVector(T, Math.sin(a) * r * k * flat * jit[i]);
  }));
  const n = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const tri = (a, b, c, ua, va, ub, vb, uc, vc) => {
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    n.crossVectors(e1, e2).normalize();
    const bi = B.count;
    B.pushVertex(a, n, ua, va, m, null, tint);
    B.pushVertex(b, n, ub, vb, m, null, tint);
    B.pushVertex(c, n, uc, vc, m, null, tint);
    B.idx.push(bi, bi + 1, bi + 2);
  };
  for (let l = 0; l < 2; l++) {
    for (let i = 0; i < sides; i++) {
      const i2 = (i + 1) % sides;
      const a = rings[l][i];
      const b = rings[l][i2];
      const c = rings[l + 1][i];
      const d = rings[l + 1][i2];
      const v0 = l * 0.35;
      const v1 = l === 0 ? 0.35 : 0.75;
      tri(a, b, c, i, v0, i + 1, v0, i, v1);
      tri(b, d, c, i + 1, v0, i + 1, v1, i, v1);
    }
  }
  for (let i = 0; i < sides; i++) tri(rings[2][i], rings[2][(i + 1) % sides], apex, i, 0.75, i + 1, 0.75, i + 0.5, 1);
}
