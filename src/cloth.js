import * as THREE from 'three';
import { tornMaterial } from './charmat.js';

// ---------------------------------------------------------------------------
// Cloth: a travelling cape, simulated with Verlet integration at 120 Hz. The
// collar row is pinned to the shoulders; the rest hangs, collides with the
// body and streams in the wind.
// ---------------------------------------------------------------------------

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const lerp = (a, b, t) => a + (b - a) * t;

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _a = new THREE.Vector3();

export class Cloth {
  // rest(c, r) gives each particle's rest position in the anchor frame (the chest).
  constructor(material, cols, rows, rest, surface, size = [1, 1]) {
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.n = n;
    this.rest = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.rest.push(rest(c, r));
    this.p = new Float32Array(n * 3);
    this.q = new Float32Array(n * 3);
    this.anchorPrev = new Float32Array(cols * 3);
    this.anchorNext = new Float32Array(cols * 3);
    this.cons = [];
    const id = (c, r) => r * cols + c;
    const link = (i, j, k) => this.cons.push([i, j, this.rest[i].distanceTo(this.rest[j]), k]);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (c + 1 < cols) link(id(c, r), id(c + 1, r), 1);
        if (r + 1 < rows) link(id(c, r), id(c, r + 1), 1);
        if (c + 1 < cols && r + 1 < rows) {
          link(id(c, r), id(c + 1, r + 1), 0.7);
          link(id(c + 1, r), id(c, r + 1), 0.7);
        }
        if (c + 2 < cols) link(id(c, r), id(c + 2, r), 0.25);
        if (r + 2 < rows) link(id(c, r), id(c, r + 2), 0.25);
      }
    }
    // What is drawn is finer than what is simulated: a smooth surface through the
    // particles, shaded in the hollows of its folds.
    const S = (this.sub = 2);
    const rc = (this.rc = (cols - 1) * S + 1);
    const rr = (this.rr = (rows - 1) * S + 1);
    const rn = rc * rr;
    const g = new THREE.BufferGeometry();
    const dynamic = () => new THREE.BufferAttribute(new Float32Array(rn * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', (this.posAttr = dynamic()));
    g.setAttribute('normal', (this.norAttr = dynamic()));
    g.setAttribute('aColor', (this.colAttr = dynamic()));
    this.color = surface.color;
    this.across = new Float32Array(rows * rc * 3);
    const uv = [];
    const mt = [];
    const pt = [];
    for (let r = 0; r < rr; r++) {
      for (let c = 0; c < rc; c++) {
        uv.push((c / (rc - 1)) * size[0], (1 - r / (rr - 1)) * size[1]);
        mt.push(surface.rough, surface.metal, surface.trans, surface.bump);
        pt.push(surface.pat, surface.rim);
      }
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(mt, 4));
    g.setAttribute('aPat', new THREE.Float32BufferAttribute(pt, 2));
    const idx = [];
    for (let r = 0; r < rr - 1; r++) {
      for (let c = 0; c < rc - 1; c++) {
        const a = r * rc + c;
        const d = a + rc;
        idx.push(a, d, a + 1, a + 1, d, d + 1);
      }
    }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, tornMaterial(material));
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(1);
    this.acc = 0;
    this.time = 0;
    this.ready = false;
    this.drag = 1.5; // how readily the wind carries it
  }

  reset(matrix) {
    for (let i = 0; i < this.n; i++) {
      _v.copy(this.rest[i]).applyMatrix4(matrix);
      this.p[i * 3] = this.q[i * 3] = _v.x;
      this.p[i * 3 + 1] = this.q[i * 3 + 1] = _v.y;
      this.p[i * 3 + 2] = this.q[i * 3 + 2] = _v.z;
    }
    for (let c = 0; c < this.cols; c++) {
      for (let k = 0; k < 3; k++) this.anchorPrev[c * 3 + k] = this.p[c * 3 + k];
    }
    this.ready = true;
  }

  // matrix: this frame's anchor frame. colliders: { spheres: [[Vector3, r]], capsules: [[a, b, r]] }.
  update(dt, matrix, wind, colliders, back) {
    if (!this.ready) this.reset(matrix);
    for (let c = 0; c < this.cols; c++) {
      _v.copy(this.rest[c]).applyMatrix4(matrix);
      this.anchorNext[c * 3] = _v.x;
      this.anchorNext[c * 3 + 1] = _v.y;
      this.anchorNext[c * 3 + 2] = _v.z;
    }
    const h = 1 / 120;
    this.acc = Math.min(this.acc + dt, 0.1);
    const steps = Math.floor(this.acc / h);
    const P = this.p;
    const Q = this.q;
    for (let s = 0; s < steps; s++) {
      this.acc -= h;
      this.time += h;
      const f = (s + 1) / steps;
      // Pinned collar follows the shoulders, interpolated across sub-steps.
      let mx = 0;
      let my = 0;
      let mz = 0;
      for (let c = 0; c < this.cols; c++) {
        mx -= P[c * 3];
        my -= P[c * 3 + 1];
        mz -= P[c * 3 + 2];
        for (let k = 0; k < 3; k++) {
          const v = lerp(this.anchorPrev[c * 3 + k], this.anchorNext[c * 3 + k], f);
          P[c * 3 + k] = v;
          Q[c * 3 + k] = v;
        }
        mx += P[c * 3];
        my += P[c * 3 + 1];
        mz += P[c * 3 + 2];
      }
      // Inertia scale: most of the body's own motion carries the cloth along rigidly,
      // so only wind and the remainder swing it (a leap no longer flings it skyward).
      const inertia = 0.7 / this.cols;
      for (let i = this.cols; i < this.n; i++) {
        const o = i * 3;
        P[o] += mx * inertia;
        P[o + 1] += my * inertia;
        P[o + 2] += mz * inertia;
        Q[o] += mx * inertia;
        Q[o + 1] += my * inertia;
        Q[o + 2] += mz * inertia;
      }
      for (let i = this.cols; i < this.n; i++) {
        const o = i * 3;
        const vx = (P[o] - Q[o]) * 0.992;
        const vy = (P[o + 1] - Q[o + 1]) * 0.992;
        const vz = (P[o + 2] - Q[o + 2]) * 0.992;
        wind.velocityAt(P[o], P[o + 1], P[o + 2], _w);
        const row = Math.floor(i / this.cols);
        const ws = Math.hypot(_w.x, _w.z);
        // The hem ripples like a flag; the higher rows mostly drag along.
        const flap = Math.sin(this.time * (7 + ws * 1.5) - row * 0.8 + (i % this.cols) * 0.4) * ws * 0.12 * row;
        // Draped over the shoulders the cloth lies close; lower down the wind takes it.
        const drag = this.drag * (0.3 + 0.7 * row / (this.rows - 1));
        const ax = drag * (_w.x - vx / h) + back.x * flap;
        const ay = -9.8 + drag * 0.35 * (_w.y - vy / h) + flap * 0.3;
        const az = drag * (_w.z - vz / h) + back.z * flap;
        Q[o] = P[o];
        Q[o + 1] = P[o + 1];
        Q[o + 2] = P[o + 2];
        P[o] += vx + ax * h * h;
        P[o + 1] += vy + ay * h * h;
        P[o + 2] += vz + az * h * h;
      }
      for (let it = 0; it < 5; it++) {
        for (const [i, j, len, k] of this.cons) {
          const oi = i * 3;
          const oj = j * 3;
          const dx = P[oj] - P[oi];
          const dy = P[oj + 1] - P[oi + 1];
          const dz = P[oj + 2] - P[oi + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const diff = ((d - len) / d) * k;
          const pinI = i < this.cols;
          const pinJ = j < this.cols;
          const wi = pinI ? 0 : pinJ ? 1 : 0.5;
          const wj = pinJ ? 0 : pinI ? 1 : 0.5;
          P[oi] += dx * diff * wi;
          P[oi + 1] += dy * diff * wi;
          P[oi + 2] += dz * diff * wi;
          P[oj] -= dx * diff * wj;
          P[oj + 1] -= dy * diff * wj;
          P[oj + 2] -= dz * diff * wj;
        }
        // The row just under the collar rides on the shoulders; collide the rest,
        // and never let the cloth climb above the collar and over the head.
        let collarY = Infinity;
        for (let c = 0; c < this.cols; c++) collarY = Math.min(collarY, P[c * 3 + 1]);
        for (let i = this.cols; i < this.n; i++) {
          if (i >= this.cols * 2) this.collide(i, colliders);
          const cap = collarY + 0.14 - 0.01 * Math.floor(i / this.cols);
          if (P[i * 3 + 1] > cap) P[i * 3 + 1] = cap;
        }
        if (colliders.behind?.on) this.keepBehind(colliders.behind);
      }
    }
    for (let k = 0; k < this.cols * 3; k++) this.anchorPrev[k] = this.anchorNext[k];
    this.refine();
  }

  // Catmull-Rom through the particles, across and then down; normals from the finer
  // grid; the troughs between folds darker than their crests.
  refine() {
    const { cols, rows, rc, rr, sub: S, p: P, across: A } = this;
    const X = this.posAttr.array;
    const N = this.norAttr.array;
    const C = this.colAttr.array;
    const line = (src, dst, n, step, from, to, toStep) => {
      for (let i = 0; i < n; i++) {
        const last = i === n - 1;
        for (let s = 0; s < (last ? 1 : S); s++) {
          const t = s / S;
          const t2 = t * t;
          const t3 = t2 * t;
          const w0 = -0.5 * t3 + t2 - 0.5 * t;
          const w1 = 1.5 * t3 - 2.5 * t2 + 1;
          const w2 = -1.5 * t3 + 2 * t2 + 0.5 * t;
          const w3 = 0.5 * t3 - 0.5 * t2;
          const i1 = from + i * step;
          const i0 = i > 0 ? i1 - step : i1;
          const i2 = last ? i1 : i1 + step;
          const i3 = i < n - 2 ? i2 + step : i2;
          const o = to + (i * S + s) * toStep;
          for (let k = 0; k < 3; k++) dst[o + k] = src[i0 + k] * w0 + src[i1 + k] * w1 + src[i2 + k] * w2 + src[i3 + k] * w3;
        }
      }
    };
    for (let r = 0; r < rows; r++) line(P, A, cols, 3, r * cols * 3, r * rc * 3, 3);
    for (let c = 0; c < rc; c++) line(A, X, rows, rc * 3, c * 3, c * 3, rc * 3);
    const [cr, cg, cb] = this.color;
    for (let r = 0; r < rr; r++) {
      const up = (r > 0 ? r - 1 : r) * rc;
      const dn = (r < rr - 1 ? r + 1 : r) * rc;
      for (let c = 0; c < rc; c++) {
        const o = (r * rc + c) * 3;
        const l = (r * rc + Math.max(c - 1, 0)) * 3;
        const h = (r * rc + Math.min(c + 1, rc - 1)) * 3;
        const u = (up + c) * 3;
        const d = (dn + c) * 3;
        const ax = X[d] - X[u];
        const ay = X[d + 1] - X[u + 1];
        const az = X[d + 2] - X[u + 2];
        const bx = X[h] - X[l];
        const by = X[h + 1] - X[l + 1];
        const bz = X[h + 2] - X[l + 2];
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const k = 1 / (Math.hypot(nx, ny, nz) || 1);
        nx *= k;
        ny *= k;
        nz *= k;
        N[o] = nx;
        N[o + 1] = ny;
        N[o + 2] = nz;
        // How deep this point lies below its neighbours a hand's breadth to either side
        // (the normals face the body, so outward is minus n).
        const f = (r * rc + Math.max(c - 3, 0)) * 3;
        const e = (r * rc + Math.min(c + 3, rc - 1)) * 3;
        const deep = c < 3 || c > rc - 4 ? 0 : -((X[f] + X[e]) * 0.5 - X[o]) * nx - ((X[f + 1] + X[e + 1]) * 0.5 - X[o + 1]) * ny - ((X[f + 2] + X[e + 2]) * 0.5 - X[o + 2]) * nz;
        const shade = clamp(1 - deep * 26, 0.38, 1.22) * (0.55 + 0.45 * Math.min(1, (r / rr) * 5));
        C[o] = cr * shade;
        C[o + 1] = cg * shade;
        C[o + 2] = cb * shade;
      }
    }
    this.posAttr.needsUpdate = true;
    this.norAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  // Turn the whole cloth about an upright axis through c: for when the wearer is snapped
  // round in a single frame (a heavy blow does it) and the cloth must come along.
  turn(c, angle) {
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    for (const A of [this.p, this.q, this.anchorPrev]) {
      for (let o = 0; o < A.length; o += 3) {
        const x = A[o] - c.x;
        const z = A[o + 2] - c.z;
        A[o] = c.x + x * cs + z * sn;
        A[o + 2] = c.z - x * sn + z * cs;
      }
    }
  }

  // A gust or a sharp turn must not carry the cloth round (or through) the body to hang
  // down its front: each particle stays behind a line through chest and hips, the outer
  // edges free to come a little further round than the middle.
  keepBehind({ chest, hips, fwd }) {
    const P = this.p;
    const span = Math.max(chest.y - hips.y, 0.05);
    for (let i = this.cols * 2; i < this.n; i++) {
      const o = i * 3;
      const t = clamp((chest.y - P[o + 1]) / span, 0, 1);
      const x = lerp(chest.x, hips.x, t);
      const z = lerp(chest.z, hips.z, t);
      const u = ((i % this.cols) / (this.cols - 1)) * 2 - 1;
      const over = (P[o] - x) * fwd.x + (P[o + 2] - z) * fwd.z - (-0.06 + 0.24 * u * u);
      if (over <= 0) continue;
      P[o] -= fwd.x * over;
      P[o + 2] -= fwd.z * over;
    }
  }

  collide(i, colliders) {
    const o = i * 3;
    _v.set(this.p[o], this.p[o + 1], this.p[o + 2]);
    let moved = false;
    for (const [c, r] of colliders.spheres) {
      _w.subVectors(_v, c);
      const d = _w.length();
      if (d < r && d > 1e-6) {
        _v.copy(c).addScaledVector(_w, r / d);
        moved = true;
      }
    }
    for (const [a, b, r] of colliders.capsules) {
      _w.subVectors(b, a);
      const t = clamp(_a.subVectors(_v, a).dot(_w) / Math.max(_w.lengthSq(), 1e-8), 0, 1);
      _a.copy(a).addScaledVector(_w, t);
      _w.subVectors(_v, _a);
      const d = _w.length();
      if (d < r && d > 1e-6) {
        _v.copy(_a).addScaledVector(_w, r / d);
        moved = true;
      }
    }
    if (moved) {
      this.p[o] = _v.x;
      this.p[o + 1] = _v.y;
      this.p[o + 2] = _v.z;
    }
  }
}
