// Mesh building helpers for the stadium and scenery. Every vertex carries a colour and four
// material numbers, so large parts of the world can be merged into a handful of draw calls.
import * as THREE from 'three';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _col = new THREE.Color();

// surface looks the shader knows about
export const KIND = { PLAIN: 0, CONCRETE: 1, METAL: 2, FACADE: 3, WINDOWS: 4, SEATS: 5, ROCK: 6, FOLIAGE: 7, GRASS: 8, ASPHALT: 9 };

const toLin = (c) => (typeof c === 'number' ? (_col.set(c), [_col.r, _col.g, _col.b]) : c);

export class Builder {
  constructor() {
    this.pos = []; this.nrm = []; this.col = []; this.mat = []; this.idx = [];
    this.color = [0.5, 0.5, 0.5];
    this.m = [0, 0.3, 1, 0]; // emissive, gloss, ao, kind
  }

  // set the look of everything added next
  look(color, { emit = 0, gloss = 0.25, ao = 1, kind = 0 } = {}) {
    this.color = toLin(color);
    this.m = [emit, gloss, ao, kind];
    return this;
  }

  vert(p, n, c = this.color, ao = 1) {
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.col.push(c[0], c[1], c[2]);
    this.mat.push(this.m[0], this.m[1], this.m[2] * ao, this.m[3]);
    return this.pos.length / 3 - 1;
  }

  // four corners counter-clockwise seen from the front
  quad(a, b, c, d, ao = null) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    _c.crossVectors(_a, _b);
    if (_c.lengthSq() < 1e-12) {
      _a.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
      _b.set(d[0] - b[0], d[1] - b[1], d[2] - b[2]);
      _c.crossVectors(_a, _b);
    }
    _c.normalize();
    const n = [_c.x, _c.y, _c.z];
    const o = this.vert(a, n, this.color, ao ? ao[0] : 1);
    this.vert(b, n, this.color, ao ? ao[1] : 1);
    this.vert(c, n, this.color, ao ? ao[2] : 1);
    this.vert(d, n, this.color, ao ? ao[3] : 1);
    this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }

  // axis-aligned box in a frame given by origin + yaw; size = full extents, base at y
  box(x, y, z, sx, sy, sz, yaw = 0, skip = '') {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2;
    const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    const v = [P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), P(-hx, sy, -hz), P(hx, sy, -hz), P(hx, sy, hz), P(-hx, sy, hz)];
    if (!skip.includes('t')) this.quad(v[7], v[6], v[5], v[4]);
    if (!skip.includes('b')) this.quad(v[0], v[1], v[2], v[3]);
    if (!skip.includes('f')) this.quad(v[3], v[2], v[6], v[7]);
    if (!skip.includes('k')) this.quad(v[1], v[0], v[4], v[5]);
    if (!skip.includes('r')) this.quad(v[2], v[1], v[5], v[6]);
    if (!skip.includes('l')) this.quad(v[0], v[3], v[7], v[4]);
  }

  // smooth grid: f(u, v) -> [x, y, z]; faces along +(dv x du) unless flipped
  surface(f, nu, nv, { flip = false, closeU = false, colorOf = null, aoOf = null } = {}) {
    const o = this.pos.length / 3;
    const e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      const p = f(u, v);
      const u0 = f(closeU ? u - e : Math.max(0, u - e), v), u1 = f(closeU ? u + e : Math.min(1, u + e), v);
      const v0 = f(u, Math.max(0, v - e)), v1 = f(u, Math.min(1, v + e));
      _a.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]);
      _b.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]);
      _c.crossVectors(_a, _b).normalize();
      if (flip) _c.negate();
      if (_c.lengthSq() < 0.5) _c.set(0, 1, 0);
      this.vert(p, [_c.x, _c.y, _c.z], colorOf ? toLin(colorOf(u, v, p)) : this.color, aoOf ? aoOf(u, v, p) : 1);
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = o + j * w + i, b = a + 1, c = a + w, d = c + 1;
      if (flip) this.idx.push(a, c, b, b, c, d); else this.idx.push(a, b, c, b, d, c);
    }
  }

  // round bar between two points
  bar(p0, p1, r0, r1 = r0, seg = 8) {
    const A = new THREE.Vector3(...p0), B = new THREE.Vector3(...p1);
    const d = B.clone().sub(A).normalize();
    const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
    const w = d.clone().cross(u);
    const o = this.pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const n = [u.x * c + w.x * s, u.y * c + w.y * s, u.z * c + w.z * s];
      this.vert([A.x + n[0] * r0, A.y + n[1] * r0, A.z + n[2] * r0], n);
      this.vert([B.x + n[0] * r1, B.y + n[1] * r1, B.z + n[2] * r1], n);
    }
    for (let i = 0; i < seg; i++) { const k = o + i * 2; this.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }

  merge(other) {
    const o = this.pos.length / 3;
    for (const k of ['pos', 'nrm', 'col', 'mat']) for (let i = 0; i < other[k].length; i++) this[k].push(other[k][i]);
    for (let i = 0; i < other.idx.length; i++) this.idx.push(other.idx[i] + o);
  }

  get empty() { return this.idx.length === 0; }

  build() {
    const g = new THREE.BufferGeometry();
    const n = this.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    const nn = new Int8Array(n * 4), cc = new Uint8Array(n * 4), mm = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        nn[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, this.nrm[i * 3 + k])) * 127);
        cc[i * 4 + k] = Math.round(Math.sqrt(Math.max(0, Math.min(1, this.col[i * 3 + k]))) * 255); // square-root encoded
      }
      mm[i * 4] = Math.round(Math.min(1, this.mat[i * 4] / 16) * 255);
      mm[i * 4 + 1] = Math.round(Math.min(1, this.mat[i * 4 + 1]) * 255);
      mm[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, this.mat[i * 4 + 2])) * 255);
      mm[i * 4 + 3] = this.mat[i * 4 + 3];
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true));
    g.setAttribute('aColor', new THREE.BufferAttribute(cc, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(mm, 4, false));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export const SCENERY_VERT = /* glsl */ `
attribute vec4 aColor, aMat;
varying vec3 vW, vN, vC;
varying vec4 vM;
varying vec3 vL;
#ifdef INSTANCED
attribute vec4 aSeed;
varying vec4 vSeed;
#endif
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal.xyz;
  vL = position;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  #ifdef INSTANCED
    vSeed = aSeed;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vC = aColor.rgb * aColor.rgb;
  vM = aMat / vec4(255.0, 255.0, 255.0, 1.0);
  #ifdef USE_INSTANCING_COLOR
    vC *= instanceColor;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const SCENERY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vC;
varying vec4 vM;
varying vec3 vL;
uniform float uCheer;
${NOISE}
${ATMOS}
float gridLine(vec2 p, vec2 cell, float w) {
  vec2 q = abs(fract(p / cell + 0.5) - 0.5) * cell;
  vec2 f = fwidth(p) * 0.75 + w;
  vec2 l = 1.0 - smoothstep(vec2(w * 0.5), f, q);
  float fade = clamp(1.0 - max(fwidth(p.x) / cell.x, fwidth(p.y) / cell.y) * 1.6, 0.0, 1.0);
  return max(l.x, l.y) * fade;
}
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  int kind = int(vM.w + 0.5);
  vec3 alb = vC;
  float gloss = vM.y, ao = vM.z;
  vec3 emit = vC * vM.x * 16.0;
  vec2 uv = abs(N.y) > 0.7 ? vW.xz : (abs(N.x) > abs(N.z) ? vW.zy : vW.xy);
  float near = smoothstep(260.0, 30.0, dist);
  if (kind == 1) { // cast concrete: panel joints, water stains
    float st = vnoise(uv * vec2(0.9, 0.12)) * 0.5 + vnoise(uv * 0.35) * 0.5;
    alb *= 0.78 + 0.36 * st;
    alb *= 1.0 - 0.4 * gridLine(uv, vec2(3.0, 1.5), 0.02) * near;
  } else if (kind == 2) { // painted or bare metal
    alb *= 0.9 + 0.2 * vnoise(uv * 1.7);
  } else if (kind == 3) { // stadium shell: vertical fins with light running between them
    float f = abs(fract(uv.x / 1.6) - 0.5) * 2.0;
    float w = fwidth(uv.x / 1.6) * 2.0;
    float fin = smoothstep(0.55 - w, 0.55 + w, f);
    alb *= mix(0.35, 1.15, fin);
    float glow = (1.0 - fin) * smoothstep(0.0, 0.4, fract(uv.y / 9.0)) ;
    emit += vec3(1.0, 0.62, 0.3) * glow * (0.12 + 0.9 * uNight) * uLamps;
  } else if (kind == 5) { // rows of tip-up seats
    float c = fract(uv.x / 0.55);
    float s = smoothstep(0.03, 0.09, c) * smoothstep(0.97, 0.91, c);
    float fade = clamp(1.0 - fwidth(uv.x / 0.55) * 1.5, 0.0, 1.0);
    alb *= mix(0.8, 0.45 + 0.65 * s, fade);
  } else if (kind == 6) { // rock
    float n = fbm(uv * 0.09) * 0.6 + fbm(uv * vec2(0.5, 0.22)) * 0.4;
    alb *= 0.45 + 1.1 * n;
  } else if (kind == 7) {
    alb *= 0.6 + 0.8 * vnoise(uv * 1.3 + vW.y);
  } else if (kind == 8) {
    alb *= 0.65 + 0.7 * fbm(vW.xz * 0.06);
  } else if (kind == 9) {
    alb *= 0.8 + 0.4 * vnoise(vW.xz * 1.3);
  }
  float nl = max(dot(N, uLightDir), 0.0);
  vec3 light = uSun * nl * mix(0.55, 1.0, ao) + ambient(N) * ao;
  // floodlit surfaces near the pitch at night
  light += vec3(0.55, 0.6, 0.72) * uNight * uLamps * exp(-max(length(vW.xz) - 70.0, 0.0) * 0.03) * (0.35 + 0.65 * max(-dot(normalize(vec3(vW.x, 0.0, vW.z)), N), 0.0)) * ao;
  vec3 col = alb * light;
  if (gloss > 0.02) {
    vec3 R = reflect(V, N);
    float F = 0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
    vec3 H = normalize(uLightDir - V);
    float p = exp2(gloss * 9.0 + 2.0);
    col += uSun * pow(max(dot(N, H), 0.0), p) * (p + 8.0) * 0.012 * gloss * ao;
    col = mix(col, skyBase(normalize(vec3(R.x, abs(R.y) + 0.02, R.z))) * ao, F * gloss);
  }
  if (uWet > 0.01 && N.y > 0.5) {
    col *= 0.7;
    vec3 R = reflect(V, vec3(0.0, 1.0, 0.0));
    col = mix(col, skyBase(normalize(vec3(R.x, abs(R.y), R.z))), 0.5 * uWet * pow(1.0 - max(-V.y, 0.0), 4.0));
  }
  if (uSnow > 0.01) col = mix(col, vec3(0.8, 0.86, 0.96) * light, smoothstep(0.45, 0.8, N.y) * uSnow * 0.85);
  col += emit * mix(1.0, uLamps, 0.7);
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

export const SCENERY_UNIFORMS = { ...LIGHT_UNIFORMS, uCheer: { value: 0 } };

export function sceneryMaterial(extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader: SCENERY_VERT, fragmentShader: SCENERY_FRAG, uniforms: SCENERY_UNIFORMS, ...extra });
}
