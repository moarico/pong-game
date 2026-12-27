import * as THREE from 'three';
import { common, sharedUniforms, atmosphere, wind } from './glsl.js';
import { TERRAIN } from './config.js';
import { terrainHeight } from './terrain.js';
import { hilltopSolids } from './ground.js';
import { mulberry32 } from './noise.js';

// ---------------------------------------------------------------------------
// What stands on the hill: a great vermilion gate with the sun going down inside
// it, old maples in their autumn crimson, stone lanterns, spider lilies in the
// grass, and leaves on the wind. Everything is grown and built in code. Leaves are
// real little shapes (no cut-out textures), so their edges stay sharp.
// ---------------------------------------------------------------------------

const { sunH, right } = TERRAIN;
// Places are given as metres toward the sun and metres to the right of it, from the spawn.
const place = (f, r) => new THREE.Vector3(sunH[0] * f + right[0] * r, 0, sunH[1] * f + right[1] * r);
const onGround = (v) => v.setY(terrainHeight(v.x, v.z));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;

// --- A mesh put together from parts, with a colour and a kind per vertex -------------

class Build {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.k = []; // kind: 0 bark, 1 lacquered wood, 2 stone, 3 light, 4 straw; and how glossy
    this.i = [];
  }

  vert(p, n, c, kind, gloss = 0) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.c.push(c[0], c[1], c[2]);
    this.k.push(kind, gloss);
    return this.p.length / 3 - 1;
  }

  // A tube through points, with a radius at each.
  tube(pts, radii, c, kind, { sides = 8, gloss = 0, cap = false } = {}) {
    const T = V();
    const A = V();
    const B = V();
    const up = Math.abs(pts[1].y - pts[0].y) > 0.9 * pts[1].distanceTo(pts[0]) ? V(1, 0, 0) : V(0, 1, 0);
    let prev = -1;
    for (let j = 0; j < pts.length; j++) {
      T.subVectors(pts[Math.min(j + 1, pts.length - 1)], pts[Math.max(j - 1, 0)]).normalize();
      A.crossVectors(up, T).normalize();
      B.crossVectors(T, A);
      const first = this.p.length / 3;
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const n = A.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        this.vert(pts[j].clone().addScaledVector(n, radii[j]), n, c, kind, gloss);
      }
      if (prev >= 0) {
        for (let s = 0; s < sides; s++) this.i.push(prev + s, first + s, prev + s + 1, prev + s + 1, first + s, first + s + 1);
      }
      prev = first;
    }
    if (cap) {
      const e = pts.length - 1;
      const mid = this.vert(pts[e], T.clone(), c, kind, gloss);
      const ring = this.p.length / 3;
      for (let s = 0; s <= sides; s++) {
        const o = (prev + s) * 3;
        this.vert(V(this.p[o], this.p[o + 1], this.p[o + 2]), T.clone(), c, kind, gloss);
      }
      for (let s = 0; s < sides; s++) this.i.push(mid, ring + s, ring + s + 1);
    }
  }

  // A beam along local x, its underside and top bent up toward the ends by `sweep`, the
  // ends slanted. m places it.
  beam(m, len, h, d, c, kind, { sweep = 0, slant = 0, seg = 14, gloss = 0, flare = 0 } = {}) {
    const N = new THREE.Matrix3().getNormalMatrix(m);
    const at = (u, y, z) => {
      const x = u * 2 - 1;
      const hh = h * (1 + flare * x * x);
      return V(x * (len / 2 + slant * (y + 0.5)), (y + 0.5) * hh - h / 2 + sweep * x * x * Math.abs(x), z * d).applyMatrix4(m);
    };
    const face = (f, n) => {
      const nn = n.clone().applyMatrix3(N).normalize();
      for (let s = 0; s <= seg; s++) {
        const [a, b] = f(s / seg);
        this.vert(a, nn, c, kind, gloss);
        this.vert(b, nn, c, kind, gloss);
      }
      const q = this.p.length / 3 - (seg + 1) * 2;
      for (let s = 0; s < seg; s++) this.i.push(q + s * 2, q + s * 2 + 2, q + s * 2 + 1, q + s * 2 + 1, q + s * 2 + 2, q + s * 2 + 3);
    };
    face((u) => [at(u, -0.5, 0.5), at(u, 0.5, 0.5)], V(0, 0, 1));
    face((u) => [at(u, 0.5, -0.5), at(u, -0.5, -0.5)], V(0, 0, -1));
    face((u) => [at(u, 0.5, 0.5), at(u, 0.5, -0.5)], V(0, 1, 0));
    face((u) => [at(u, -0.5, -0.5), at(u, -0.5, 0.5)], V(0, -1, 0));
    for (const e of [0, 1]) {
      const nn = V(e ? 1 : -1, 0, 0).applyMatrix3(N).normalize();
      const q = [at(e, -0.5, -0.5), at(e, 0.5, -0.5), at(e, 0.5, 0.5), at(e, -0.5, 0.5)].map((v) => this.vert(v, nn, c, kind, gloss));
      if (e) this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else this.i.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }

  // Turned stone: radius by height, with flat sides.
  turned(m, prof, sides, c, kind, spin = 0) {
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0] = prof[j];
      const [r1, y1] = prof[j + 1];
      const [cc, kk] = prof[j][2] ? [prof[j][2], 3] : [c, kind];
      for (let s = 0; s < sides; s++) {
        const a = ((s + spin) / sides) * Math.PI * 2;
        const b = ((s + 1 + spin) / sides) * Math.PI * 2;
        const P = [V(Math.cos(a) * r0, y0, Math.sin(a) * r0), V(Math.cos(b) * r0, y0, Math.sin(b) * r0), V(Math.cos(b) * r1, y1, Math.sin(b) * r1), V(Math.cos(a) * r1, y1, Math.sin(a) * r1)];
        const mid = (a + b) / 2;
        const slope = Math.atan2(r0 - r1, y1 - y0);
        const n = V(Math.cos(mid) * Math.cos(slope), Math.sin(slope), Math.sin(mid) * Math.cos(slope)).transformDirection(m);
        const q = P.map((v) => this.vert(v.applyMatrix4(m), n, cc, kk, 0));
        this.i.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.k, 2));
    g.setIndex(this.i);
    return g;
  }
}

// --- A maple -----------------------------------------------------------------------

function growMaple(b, sprigs, at, size, seed) {
  const r = mulberry32(seed);
  const rr = (a, c) => a + (c - a) * r();
  const bark = [0.085, 0.06, 0.05];
  const base = onGround(at.clone());
  const crown = base.clone().add(V(0, 5.2 * size, 0));
  const grow = (p, dir, len, rad, depth) => {
    const steps = depth === 0 ? 7 : 5;
    const pts = [p.clone()];
    const radii = [rad];
    const d = dir.clone();
    const q = p.clone();
    // The trunk winds; limbs reach out and level off, as old maples do.
    for (let s = 1; s <= steps; s++) {
      d.x += rr(-1, 1) * (depth === 0 ? 0.2 : 0.26);
      d.z += rr(-1, 1) * (depth === 0 ? 0.2 : 0.26);
      if (depth === 0) d.y = Math.max(d.y, 0.85);
      else d.y += (rr(0.05, 0.42) - d.y) * (depth === 1 ? 0.16 : 0.3);
      d.normalize();
      q.addScaledVector(d, len / steps);
      pts.push(q.clone());
      radii.push(rad * lerp(1, depth === 0 ? 0.62 : 0.42, s / steps));
    }
    if (depth === 0) radii[0] *= 1.6;
    b.tube(pts, radii, bark, 0, { sides: depth === 0 ? 11 : depth === 1 ? 7 : depth === 2 ? 5 : 4 });
    if (depth >= 2) {
      // Leaves lie in level sprays round the twigs.
      const n = depth === 2 ? 11 : 15;
      for (let k = 0; k < n; k++) {
        const o = pts[1 + Math.floor(r() * steps)];
        const a = r() * Math.PI * 2;
        const R = Math.sqrt(r()) * 1.0 * size;
        const s = o.clone().add(V(Math.cos(a) * R, rr(-0.16, 0.42) * size - R * 0.16, Math.sin(a) * R));
        if (s.y < base.y + 3.1 * size) continue;
        const out = Math.min(1, Math.hypot(s.x - crown.x, (s.y - crown.y) * 1.7, s.z - crown.z) / (4.6 * size));
        sprigs.push({ p: s, out: out * 0.75 + 0.25 * Math.min(1, Math.max(0, (s.y - base.y - 3 * size) / (3.5 * size))), hue: r(), yaw: r() * 6.283, tilt: rr(-0.35, 0.35), s: rr(0.8, 1.3) * size, key: r() });
      }
    }
    if (depth === 3) return;
    const kids = depth === 0 ? 5 : depth === 1 ? 4 : 3;
    const turn = r() * 6.283;
    for (let k = 0; k < kids; k++) {
      const t = depth === 0 ? lerp(0.62, 1, k / (kids - 1)) : lerp(0.35, 1, (k + r() * 0.6) / kids);
      const j = Math.min(steps, Math.round(t * steps));
      const a = turn + k * (depth === 0 ? 2.4 : 2.1) + rr(-0.4, 0.4);
      const side = V(Math.cos(a), 0, Math.sin(a));
      const nd = depth === 0 ? side.multiplyScalar(k > 2 ? 0.7 : 0.95).add(V(0, k > 2 ? rr(0.9, 1.4) : rr(0.4, 0.8), 0)) : d.clone().multiplyScalar(0.75).add(side.multiplyScalar(0.8)).add(V(0, rr(-0.05, 0.3), 0));
      grow(pts[j], nd.normalize(), len * (depth === 0 ? rr(0.72, 0.95) : rr(0.55, 0.72)), radii[j] * (depth === 0 ? 0.55 : 0.6), depth + 1);
    }
  };
  grow(base.clone().add(V(0, -0.3, 0)), V(rr(-0.25, 0.25), 1, rr(-0.25, 0.25)).normalize(), 3.5 * size, 0.3 * size, 0);
  // Roots gripping the hill.
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + r() * 0.5;
    const o = V(Math.cos(a), 0, Math.sin(a));
    b.tube([base.clone().add(V(0, 0.45 * size, 0)).addScaledVector(o, 0.1), base.clone().add(V(0, 0.12, 0)).addScaledVector(o, 0.42 * size), base.clone().add(V(0, -0.2, 0)).addScaledVector(o, 0.95 * size)], [0.2 * size, 0.12 * size, 0.05 * size], bark, 0, { sides: 6 });
  }
  hilltopSolids.push([base.x, base.z, 0.5 * size]);
}

// --- The gate ------------------------------------------------------------------------

function buildGate(b, at, size) {
  const base = onGround(at.clone());
  const face = Math.atan2(sunH[0], sunH[1]);
  const M = new THREE.Matrix4().compose(base, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), face), V(size, size, size));
  const red = [0.62, 0.075, 0.028];
  const black = [0.03, 0.026, 0.028];
  const T = (x, y, z) => M.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
  const to = (x, y, z) => V(x, y, z).applyMatrix4(M);
  for (const s of [-1, 1]) {
    const foot = 2.62;
    const top = 2.38;
    const x = (y) => s * lerp(foot, top, y / 5.6);
    b.tube([to(x(-0.8), -0.8, 0), to(x(0.55), 0.55, 0)], [0.36 * size, 0.35 * size], black, 1, { sides: 18, gloss: 0.5, cap: true });
    b.tube([0.5, 2, 3.6, 5.2, 5.7].map((y) => to(x(y), y, 0)), [0.3, 0.292, 0.28, 0.268, 0.262].map((v) => v * size), red, 1, { sides: 18, gloss: 0.6 });
    b.tube([to(x(5.5), 5.5, 0), to(x(5.72), 5.72, 0)], [0.35 * size, 0.38 * size], black, 1, { sides: 18, gloss: 0.5, cap: true });
    // Wedges where the tie beam passes through.
    b.beam(T(x(4.5) + s * 0.36, 4.74, 0), 0.14, 0.16, 0.3, black, 1, { seg: 1 });
    const w = to(x(0), 0, 0);
    hilltopSolids.push([w.x, w.z, 0.34 * size]);
  }
  b.beam(T(0, 4.5, 0), 6.5, 0.4, 0.22, red, 1, { gloss: 0.6, seg: 4 });
  b.beam(T(0, 5.12, 0), 0.34, 0.84, 0.18, red, 1, { gloss: 0.6, seg: 1 });
  b.beam(T(0, 5.92, 0), 7.3, 0.42, 0.44, red, 1, { sweep: 0.3, slant: 0.12, gloss: 0.6, seg: 20 });
  b.beam(T(0, 6.28, 0), 8.1, 0.32, 0.62, black, 1, { sweep: 0.42, slant: 0.2, gloss: 0.5, seg: 20, flare: 0.25 });
  // The name board, and a straw rope with its paper streamers.
  b.beam(T(0, 5.18, -0.16), 0.62, 0.9, 0.07, black, 1, { seg: 1, gloss: 0.5 });
  b.beam(T(0, 5.18, -0.205), 0.48, 0.74, 0.03, [0.5, 0.34, 0.1], 1, { seg: 1, gloss: 0.8 });
  const rope = [];
  const thick = [];
  for (let k = 0; k <= 22; k++) {
    const u = (k / 22) * 2 - 1;
    rope.push(to(u * 2.15, 4.02 - 0.62 * (1 - u * u) + Math.sin(k * 2.2) * 0.012, 0.02));
    thick.push(size * lerp(0.05, 0.15, 1 - u * u) * (1 + 0.1 * Math.sin(k * 2.9)));
  }
  b.tube(rope, thick, [0.55, 0.4, 0.2], 4, { sides: 9 });
  for (const u of [-0.72, -0.26, 0.26, 0.72]) {
    let y = 4.02 - 0.62 * (1 - u * u) - 0.1;
    for (let k = 0; k < 4; k++) {
      b.beam(T(u * 2.15 + (k % 2 ? 0.075 : -0.03), y - 0.12, 0.02), 0.15, 0.25, 0.008, [0.82, 0.8, 0.74], 2, { seg: 1 });
      y -= 0.22;
    }
  }
  return base;
}

function buildLantern(b, at, size, spin) {
  const base = onGround(at.clone());
  const m = new THREE.Matrix4().compose(base, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), spin), V(size, size, size));
  const stone = [0.3, 0.29, 0.265];
  const fire = [1.0, 0.46, 0.13];
  b.turned(m, [[0.4, -0.4], [0.4, 0.14], [0.3, 0.26], [0.17, 0.34], [0.145, 0.75], [0.16, 1.02], [0.3, 1.14], [0.36, 1.2], [0.36, 1.3], [0.23, 1.32]], 6, stone, 2);
  // The fire box: posts at the corners, light between them.
  b.turned(m, [[0.2, 1.32, fire], [0.2, 1.66]], 6, stone, 2);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    b.tube([V(Math.cos(a) * 0.215, 1.3, Math.sin(a) * 0.215).applyMatrix4(m), V(Math.cos(a) * 0.215, 1.68, Math.sin(a) * 0.215).applyMatrix4(m)], [0.04 * size, 0.04 * size], stone, 2, { sides: 4 });
  }
  b.turned(m, [[0.24, 1.66], [0.5, 1.7], [0.52, 1.78], [0.34, 1.92], [0.13, 2.06], [0.1, 2.12], [0.13, 2.2], [0.09, 2.32], [0, 2.42]], 6, stone, 2);
  hilltopSolids.push([base.x, base.z, 0.36 * size]);
}

// --- Leaves and flowers ------------------------------------------------------------------

// One maple leaf: five deep-cut points, a little cupped. Returns points round a middle.
function leafShape(size) {
  const lobes = [0, 0.95, -0.95, 1.95, -1.95];
  const long = [1, 0.86, 0.86, 0.52, 0.52];
  const tips = lobes.map((a, k) => [a, long[k] * size]).sort((a, b) => a[0] - b[0]);
  const ring = [];
  tips.forEach(([a, l], k) => {
    ring.push([Math.sin(a) * l, -0.16 * l, Math.cos(a) * l]);
    const n = tips[(k + 1) % tips.length];
    const mid = k === tips.length - 1 ? Math.PI : (a + n[0]) / 2;
    const d = size * (k === tips.length - 1 ? 0.12 : 0.24);
    ring.push([Math.sin(mid) * d, 0.02 * size, Math.cos(mid) * d]);
  });
  return ring;
}

function leafGeometry(list) {
  const pos = [];
  const mid = [];
  const idx = [];
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  for (const L of list) {
    m.compose(L.p, new THREE.Quaternion().setFromEuler(e.set(L.rx, L.ry, L.rz, 'YXZ')), V(1, 1, 1));
    const ring = leafShape(L.s).map((v) => V(...v).applyMatrix4(m));
    const n = V(0, 1, 0).transformDirection(m);
    const first = pos.length / 3;
    const c = V(0, 0, 0).applyMatrix4(m);
    for (const v of [c, ...ring]) {
      pos.push(v.x, v.y, v.z);
      mid.push(n.x, n.y, n.z, L.id);
    }
    for (let k = 0; k < ring.length; k++) idx.push(first, first + 1 + k, first + 1 + ((k + 1) % ring.length));
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(mid, 4));
  g.setIndex(idx);
  return g;
}

const leafLight = /* glsl */ `
// A leaf lit from in front or, far more beautifully, from behind.
vec3 leafLit(vec3 alb, vec3 N, vec3 V, float open) {
  if (dot(N, V) < 0.0) N = -N;
  float front = sat(dot(N, uSunDir));
  float behind = sat(-dot(N, uSunDir)) * 0.75 + 0.25;
  float look = pow(sat(dot(-V, uSunDir)), 3.0);
  vec3 glow = alb * vec3(1.5, 1.0, 0.7) * uSunColor * behind * (0.4 + 1.5 * look) * open;
  vec3 amb = mix(uAmbGround, uAmbSky, 0.5 + 0.5 * N.y) * mix(0.45, 1.0, open);
  vec3 c = alb * (uSunColor * front * 0.8 * open + amb * 0.8 + vec3(0.2, 0.17, 0.16)) + glow * 0.46;
  // Bright reds bend toward flame and gold instead of flattening out.
  float hot = max(c.r - 0.42, 0.0);
  return vec3(c.r - hot * 0.35, c.g + hot * 0.22, c.b + hot * 0.04);
}
// h: which leaf. From wine-dark through crimson to flame.
vec3 mapleColor(float h, float light) {
  vec3 c = mix(vec3(0.13, 0.008, 0.014), vec3(0.52, 0.03, 0.016), smoothstep(0.02, 0.45, h));
  c = mix(c, vec3(0.74, 0.18, 0.02), smoothstep(0.45, 0.95, h));
  return c * light;
}
`;

const sprigVert = /* glsl */ `
${common}
${sharedUniforms}
${wind}
attribute vec4 aLeaf;
attribute vec4 aAt; // where, and turned how far
attribute vec4 aLook; // hue, how far out in the crown, tilt, size
uniform float uLeaf;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vTint;
void main() {
  float c = cos(aAt.w);
  float s = sin(aAt.w);
  float ct = cos(aLook.z);
  float st = sin(aLook.z);
  vec3 p = position;
  vec3 n = aLeaf.xyz;
  // Each leaf trembles on its stalk.
  float g = windGust(aAt.xz);
  float ph = uTime * (5.0 + aLeaf.w * 0.7) + aLook.x * 40.0 + aLeaf.w * 9.0;
  p.y += sin(ph) * (0.012 + 0.03 * g) * uWindStrength;
  n = normalize(n + vec3(sin(ph), 0.0, cos(ph * 0.83)) * (0.1 + 0.35 * g * uWindStrength));
  p.yz = vec2(p.y * ct - p.z * st, p.y * st + p.z * ct);
  n.yz = vec2(n.y * ct - n.z * st, n.y * st + n.z * ct);
  p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c);
  n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c);
  // Never in the lens.
  float near = smoothstep(1.3, 2.8, distance(aAt.xyz, cameraPosition));
  vec3 w = aAt.xyz + p * aLook.w * uLeaf * near;
  float sway = sin(uTime * 1.1 + aAt.x * 0.4 + aAt.z * 0.3);
  w.xz += uWindDir * uWindStrength * (0.05 + 0.2 * g + 0.04 * sway) * (0.4 + 0.6 * aLook.y);
  w.y -= uWindStrength * g * 0.05;
  vWorld = w;
  vN = n;
  float h = fract(aLook.x + aLeaf.w * 0.19);
  vTint = vec3(h * 0.72 + aLook.y * 0.22, mix(0.16, 1.0, aLook.y * aLook.y) * (0.72 + 0.4 * fract(aLook.x * 7.3)), 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;

const sprigFrag = /* glsl */ `
${common}
${sharedUniforms}
${atmosphere}
${leafLight}
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vTint;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 col = leafLit(mapleColor(vTint.x, 0.8 + 0.4 * vTint.y), normalize(vN), V, vTint.y);
  col += uFlashLight * vec3(0.2, 0.22, 0.3) * vTint.y;
  gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
}
`;

// Leaves on the wind: they wrap in a box round the camera, tumbling, and never land.
const fallVert = /* glsl */ `
${common}
${sharedUniforms}
attribute vec4 aLeaf;
attribute vec4 aSeed;
uniform vec2 uDrift;
uniform vec3 uBox;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vTint;
mat3 turn(vec3 a, float t) {
  float c = cos(t);
  float s = sin(t);
  float o = 1.0 - c;
  return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.x * a.z - a.y * s, o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s, o * a.x * a.z + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c);
}
void main() {
  float r = aSeed.w;
  vec3 at = aSeed.xyz * uBox;
  at.xz += uDrift * (1.6 + r * 1.3);
  at.y -= uTime * (0.35 + 0.35 * fract(r * 7.0));
  // Swinging from side to side as they come down.
  float sw = uTime * (0.9 + r) + r * 60.0;
  at += vec3(sin(sw), 0.35 * cos(sw * 2.0), cos(sw * 0.8)) * 0.45;
  vec3 c = cameraPosition;
  at = c + mod(at - c + uBox * 0.5, uBox) - uBox * 0.5;
  at.y += uBox.y * 0.2;
  mat3 R = turn(normalize(vec3(sin(r * 50.0), 0.4, cos(r * 91.0))), uTime * (1.2 + 2.4 * fract(r * 13.0)) + r * 90.0);
  float d = distance(at, c);
  float edge = (1.0 - smoothstep(uBox.x * 0.34, uBox.x * 0.5, length(at.xz - c.xz))) * smoothstep(0.9, 2.2, d) * (1.0 - smoothstep(uBox.y * 0.4, uBox.y * 0.5, abs(at.y - uBox.y * 0.2 - c.y)));
  vWorld = at + R * position * (0.8 + 0.5 * fract(r * 3.0)) * edge;
  vN = R * aLeaf.xyz;
  vTint = vec3(fract(r * 5.0), 1.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

// Spider lilies: bare stems, and a burst of curled petals and long threads.
function lilyGeometry() {
  const pos = [];
  const info = []; // which part (0 stem, 1 petal, 2 thread), how far along
  const nor = [];
  const idx = [];
  const strip = (pts, wid, side, part) => {
    const first = pos.length / 3;
    pts.forEach((p, k) => {
      const t = k / (pts.length - 1);
      const d = V().subVectors(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]).normalize();
      const n = V().crossVectors(d, side).normalize();
      for (const s of [-1, 1]) {
        const v = p.clone().addScaledVector(side, s * wid[k]);
        pos.push(v.x, v.y, v.z);
        nor.push(n.x, n.y, n.z);
        info.push(part, t);
      }
      if (k) idx.push(first + k * 2 - 2, first + k * 2 - 1, first + k * 2, first + k * 2 - 1, first + k * 2 + 1, first + k * 2);
    });
  };
  strip([V(0, 0, 0), V(0.01, 0.6, 0), V(0, 1.2, 0)], [0.009, 0.008, 0.007], V(1, 0, 0), 0);
  strip([V(0, 0, 0), V(0.01, 0.6, 0), V(0, 1.2, 0)], [0.009, 0.008, 0.007], V(0, 0, 1), 0);
  for (let k = 0; k < 16; k++) {
    const a = k * 2.39996;
    const o = V(Math.cos(a), 0, Math.sin(a));
    const side = V(-o.z, 0, o.x);
    const lift = 0.05 + 0.05 * ((k * 7) % 5) * 0.25;
    const at = (r, y) => o.clone().multiplyScalar(r).add(V(0, 1.2 + y, 0));
    strip([at(0.015, 0), at(0.075, 0.03 + lift), at(0.125, 0.012 + lift), at(0.115, -0.05 + lift)], [0.006, 0.016, 0.014, 0.003], side, 1);
    if (k % 2) strip([at(0.02, 0.01), at(0.12, 0.02), at(0.19, 0.1)], [0.0035, 0.003, 0.004], side, 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(info, 2));
  g.setIndex(idx);
  return g;
}

const lilyVert = /* glsl */ `
${common}
${sharedUniforms}
${wind}
attribute vec2 aPart;
attribute vec4 aAt; // where, and turned how far
attribute vec2 aLook; // size, shade
uniform vec4 uTrail[4];
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vPart;
void main() {
  float c = cos(aAt.w);
  float s = sin(aAt.w);
  vec3 p = position * aLook.x;
  p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c);
  vec3 n = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
  float d = distance(aAt.xyz, cameraPosition);
  // Threads thinner than a pixel would crawl: petals broaden a little with distance.
  if (aPart.x > 0.5) p += n * 0.0;
  float bend = position.y / 1.2;
  bend *= bend;
  float g = windGust(aAt.xz);
  vec2 push = uWindDir * uWindStrength * (0.08 + 0.4 * g) + 0.05 * vec2(sin(uTime * 2.1 + aAt.x * 3.0), cos(uTime * 1.7 + aAt.z * 3.0));
  for (int i = 0; i < 4; i++) {
    vec2 o = aAt.xz - uTrail[i].xy;
    float l = length(o);
    push += o / max(l, 0.05) * uTrail[i].z * (1.0 - smoothstep(0.25, 0.95, l)) * 0.9;
  }
  vec3 w = aAt.xyz + p * smoothstep(0.5, 1.2, d);
  w.xz += push * bend * 0.75;
  w.y -= dot(push, push) * bend * 0.45;
  vWorld = w;
  vN = n;
  vPart = vec3(aPart, aLook.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;

const lilyFrag = /* glsl */ `
${common}
${sharedUniforms}
${atmosphere}
${leafLight}
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vPart;
void main() {
  vec3 alb = vPart.x < 0.5 ? mix(vec3(0.05, 0.07, 0.02), vec3(0.14, 0.17, 0.05), vPart.y) : mix(vec3(0.3, 0.008, 0.014), vec3(0.52, 0.03, 0.026), vPart.y) * (0.6 + 0.7 * vPart.z);
  if (vPart.x > 1.5) alb = mix(alb, vec3(0.9, 0.3, 0.12), vPart.y * vPart.y);
  vec3 col = leafLit(alb, normalize(vN), normalize(cameraPosition - vWorld), 1.0);
  gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
}
`;

// --- Wood, lacquer and stone ----------------------------------------------------------------

const solidVert = /* glsl */ `
attribute vec3 aColor;
attribute vec2 aKind;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vC;
varying vec2 vK;
void main() {
  vWorld = position;
  vN = normal;
  vC = aColor;
  vK = aKind;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

const solidFrag = /* glsl */ `
${common}
${sharedUniforms}
${atmosphere}
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vC;
varying vec2 vK;
float h13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float n3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = distance(cameraPosition, vWorld);
  float fine = 1.0 - smoothstep(9.0, 26.0, dist);
  vec3 alb = vC;
  float gloss = vK.y;
  float kind = vK.x;
  if (kind > 2.5 && kind < 3.5) {
    // Lamplight through oiled paper.
    float f = 0.85 + 0.15 * sin(uTime * 7.0 + vWorld.x * 3.0) * sin(uTime * 4.3 + vWorld.z);
    gl_FragColor = vec4(applyFog(vC * 7.0 * f, vWorld), 1.0);
    return;
  }
  // Grain, cracks and weather, worked into the surface as well as its colour.
  vec3 q = vWorld * (kind < 0.5 ? vec3(9.0, 2.2, 9.0) : kind < 1.5 ? vec3(11.0, 1.6, 11.0) : kind < 3.0 ? vec3(14.0) : vec3(20.0, 60.0, 20.0));
  float g0 = n3(q);
  float g1 = n3(q * 2.7 + 9.0);
  float g = g0 * 0.62 + g1 * 0.38;
  vec3 dp = vec3(n3(q + vec3(0.35, 0.0, 0.0)) - g0, n3(q + vec3(0.0, 0.35, 0.0)) - g0, n3(q + vec3(0.0, 0.0, 0.35)) - g0);
  float deep = (kind < 0.5 ? 1.5 : kind < 1.5 ? 0.35 : 0.8) * fine;
  N = normalize(N - (dp - N * dot(dp, N)) * deep);
  float big = n3(vWorld * 0.9 + 3.0);
  if (kind < 0.5) {
    alb *= 0.55 + 0.9 * g;
    alb = mix(alb, vec3(0.1, 0.12, 0.045), smoothstep(0.52, 0.75, big) * sat(N.y * 0.5 + 0.6) * 0.7);
  } else if (kind < 1.5) {
    // Old lacquer: darker in the grain, worn pale where rain runs.
    alb *= 0.78 + 0.4 * g;
    float worn = smoothstep(0.6, 0.86, big * 0.55 + g * 0.5);
    alb = mix(alb, alb * 0.45 + vec3(0.07, 0.05, 0.035), worn * 0.7);
    gloss *= 1.0 - worn;
  } else if (kind < 3.0) {
    alb *= 0.7 + 0.6 * g;
    if (vC.r < 0.5) alb = mix(alb, vec3(0.075, 0.095, 0.035), smoothstep(0.45, 0.72, big + N.y * 0.18) * 0.75);
  } else alb *= 0.6 + 0.8 * g;
  float NdL = sat(dot(N, uSunDir));
  float NdV = sat(dot(N, V));
  float low = smoothstep(-0.1, 1.2, vWorld.y - uFoot);
  vec3 col = alb * (uSunColor * NdL * low + mix(uAmbGround, uAmbSky, 0.5 + 0.5 * N.y) * mix(0.5, 1.15, low));
  // Light coming back off the grass and the camera's side of the sky.
  col += alb * vec3(0.62, 0.5, 0.42) * (0.5 + 0.5 * NdV) * mix(0.5, 1.0, low);
  // The sun wraps round the edges; lacquer takes a shine from the sky.
  float fres = pow(1.0 - NdV, 4.0);
  col += uSunColor * fres * pow(sat(dot(-V, uSunDir)), 2.0) * sat(dot(N, uSunDir) + 0.6) * (0.25 + 0.75 * alb) * 0.8;
  vec3 H = normalize(uSunDir + V);
  col += uSunColor * pow(sat(dot(N, H)), 60.0) * gloss * 0.5 * NdL;
  col += hazeColor(reflect(-V, N)) * 0.05 * gloss * (0.15 + fres);
  col += alb * uFlashLight * vec3(0.55, 0.65, 1.0) * (0.4 + 0.6 * sat(N.y));
  gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
}
`;

const inst = (g, name, data, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), n));

export class Grove {
  constructor(shared) {
    this.group = new THREE.Group();
    this.look = { value: 1 };
    const b = new Build();
    const sprigs = [];
    const maples = [[13, 8.6, 1.15, 7], [27, -21, 1.05, 23], [-19, 11, 1.0, 41]];
    maples.forEach(([f, r, s, seed], i) => {
      const from = sprigs.length;
      growMaple(b, sprigs, place(f, r), s, seed);
      for (let k = from; k < sprigs.length; k++) sprigs[k].tree = i;
    });
    const gate = place(23, 0.4);
    buildGate(b, gate, 1.18);
    [[17.5, -3.7, 0.3], [17.5, 4.4, 0.8], [8.5, -5.2, 0.5]].forEach(([f, r, s]) => buildLantern(b, place(f, r), 1, s));

    const foot = terrainHeight(0, 0);
    this.solid = new THREE.Mesh(b.geometry(), new THREE.ShaderMaterial({ uniforms: { ...shared, uFoot: { value: foot } }, vertexShader: solidVert, fragmentShader: `uniform float uFoot;\n${solidFrag}`, side: THREE.DoubleSide }));

    // Which leaves go first when a weaker device wants fewer: any, evenly.
    sprigs.sort((a, c) => a.key - c.key);
    const rand = mulberry32(5);
    const leaves = Array.from({ length: 8 }, (_, id) => {
      const a = id * 2.4;
      const R = 0.1 + 0.1 * Math.sqrt(id);
      return { id, p: V(Math.cos(a) * R, -R * 0.2, Math.sin(a) * R), rx: 0.35 + rand() * 0.7, ry: -a + Math.PI / 2 + (rand() - 0.5), rz: (rand() - 0.5) * 0.9, s: 0.12 + rand() * 0.055 };
    });
    this.leafMat = new THREE.ShaderMaterial({ uniforms: { ...shared, uLeaf: this.look }, vertexShader: sprigVert, fragmentShader: sprigFrag, side: THREE.DoubleSide });
    // A mesh to each tree, so those out of view cost nothing.
    this.crowns = maples.map((_, i) => {
      const mine = sprigs.filter((s) => s.tree === i);
      const lg = leafGeometry(leaves);
      inst(lg, 'aAt', mine.flatMap((s) => [s.p.x, s.p.y, s.p.z, s.yaw]), 4);
      inst(lg, 'aLook', mine.flatMap((s) => [s.hue, s.out, s.tilt, s.s]), 4);
      const box = new THREE.Box3().setFromPoints(mine.map((s) => s.p));
      lg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      lg.boundingSphere.radius += 1;
      const mesh = new THREE.Mesh(lg, this.leafMat);
      this.group.add(mesh);
      return { mesh, total: mine.length };
    });

    const fg = leafGeometry([{ id: 0, p: V(), rx: 0, ry: 0, rz: 0, s: 0.075 }]);
    const N = 340;
    inst(fg, 'aSeed', Array.from({ length: N * 4 }, () => rand()), 4);
    this.drift = new THREE.Vector2();
    this.falling = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms: { ...shared, uDrift: { value: this.drift }, uBox: { value: new THREE.Vector3(30, 9, 30) } }, vertexShader: fallVert, fragmentShader: sprigFrag, side: THREE.DoubleSide }));
    this.fallTotal = N;

    // Lilies in drifts: along the way to the gate, under the maples, and here and there.
    const at = [];
    const look = [];
    const bunch = (f, r, spread, n) => {
      for (let k = 0; k < n; k++) {
        const a = rand() * 6.283;
        const R = Math.sqrt(rand()) * spread;
        const p = onGround(place(f + Math.cos(a) * R, r + Math.sin(a) * R));
        at.push(p.x, p.y, p.z, rand() * 6.283);
        look.push(lerp(0.84, 1.16, rand()), rand());
      }
    };
    const beds = [[10, -3.4, 1.5, 34], [14, 3.2, 1.6, 36], [15.5, -4.6, 1.8, 40], [19, 5.6, 1.6, 34], [21, -5.4, 1.8, 40], [12.4, 7, 2.4, 46], [4.5, 6.4, 1.2, 22], [3, -7.5, 1.6, 30], [-5, -8, 1.8, 30], [-9, 6, 2, 36], [-17, 9, 2.6, 44], [26, -18, 3, 44], [2, 14, 2, 30], [-14, -12, 2.4, 34]];
    for (const [f, r, s, n] of beds) bunch(f, r, s, n);
    const gl = lilyGeometry();
    inst(gl, 'aAt', at, 4);
    inst(gl, 'aLook', look, 2);
    this.trail = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));
    this.lilies = new THREE.Mesh(gl, new THREE.ShaderMaterial({ uniforms: { ...shared, uTrail: { value: this.trail } }, vertexShader: lilyVert, fragmentShader: lilyFrag, side: THREE.DoubleSide }));
    this.lilyTotal = at.length / 4;
    for (const m of [this.solid, this.falling, this.lilies]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.setQuality({ grass: 1 });
  }

  setQuality(q) {
    const k = q.grass >= 1 ? 1 : q.grass > 0.5 ? 0.85 : q.grass > 0.4 ? 0.7 : 0.45;
    this.crowns.forEach((c, i) => {
      c.mesh.geometry.instanceCount = Math.round(c.total * k * (i ? 0.7 : 1));
    });
    // Fewer leaves, each a little larger, so the crowns stay full.
    this.look.value = 1 + (1 - k) * 0.35;
    this.falling.geometry.instanceCount = Math.round(this.fallTotal * (0.4 + 0.6 * k));
    this.lilies.geometry.instanceCount = Math.round(this.lilyTotal * k);
    // (Lilies are laid bed by bed: with fewer of them, the furthest beds go.)
  }

  // who: the samurai and those nearest him, to part the flowers.
  update(dt, w, who) {
    const k = dt * (0.5 + w.strength * 1.6);
    this.drift.x += w.dir.x * k;
    this.drift.y += w.dir.y * k;
    this.trail.forEach((v, i) => (who[i] ? v.set(who[i].x, who[i].z, 1, 0) : v.set(0, 0, 0, 0)));
  }
}

// ---------------------------------------------------------------------------
// When a foe falls, a flurry of crimson leaves goes up from where he stood.
// ---------------------------------------------------------------------------

const burstVert = fallVert
  .replace(/void main\(\) \{[\s\S]*$/, '')
  .replace('uniform vec2 uDrift;', 'uniform vec4 uAt[4]; // where, and how long ago\nuniform vec4 uDir[4];') + /* glsl */ `
void main() {
  int slot = int(aSeed.x * 3.999);
  float r = aSeed.w;
  float t = uAt[slot].w;
  float life = 1.5 + 1.6 * fract(r * 17.0);
  float a = aSeed.y * TAU;
  // Thrown out and up, caught by the air almost at once, then down on the wind.
  vec3 v = vec3(cos(a) * (1.2 + 3.4 * r), 1.6 + 4.2 * aSeed.z, sin(a) * (1.2 + 3.4 * r)) + uDir[slot].xyz * 3.2;
  float drag = (1.0 - exp(-t * 2.6)) / 2.6;
  vec3 at = uAt[slot].xyz + v * drag;
  at.y += 0.4 + 0.9 * fract(r * 5.0) - 0.42 * t * t / (1.0 + t);
  at.xz += uWindDir * uWindStrength * t * t * 0.7 / (1.0 + t * 0.4);
  at += vec3(sin(t * 3.0 + r * 40.0), 0.0, cos(t * 2.6 + r * 70.0)) * 0.12 * t;
  mat3 R = turn(normalize(vec3(sin(r * 50.0), 0.4, cos(r * 91.0))), t * (5.0 + 7.0 * fract(r * 13.0)) * exp(-t * 0.5) + r * 90.0);
  float k = t < life ? smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(life * 0.7, life, t)) : 0.0;
  vWorld = at + R * position * (0.7 + 0.7 * fract(r * 3.0)) * k;
  vN = R * aLeaf.xyz;
  vTint = vec3(fract(r * 5.0) * 0.8, 1.0, 0.0);
  gl_Position = k > 0.0 ? projectionMatrix * viewMatrix * vec4(vWorld, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
}
`;

export class LeafBurst {
  constructor(shared, count = 320) {
    const rand = mulberry32(77);
    const g = leafGeometry([{ id: 0, p: V(), rx: 0, ry: 0, rz: 0, s: 0.085 }]);
    inst(g, 'aSeed', Array.from({ length: count * 4 }, () => rand()), 4);
    this.at = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 99));
    this.dir = Array.from({ length: 4 }, () => new THREE.Vector4());
    this.next = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, uAt: { value: this.at }, uDir: { value: this.dir } }, vertexShader: burstVert, fragmentShader: sprigFrag, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  spray(p, dir) {
    this.at[this.next].set(p.x, p.y, p.z, 0);
    this.dir[this.next].set(dir.x, 0, dir.z, 0);
    this.next = (this.next + 1) % 4;
    this.mesh.visible = true;
  }

  update(dt) {
    if (!this.mesh.visible) return;
    let live = false;
    for (const v of this.at) {
      v.w += dt;
      if (v.w < 3.2) live = true;
    }
    this.mesh.visible = live;
  }
}
