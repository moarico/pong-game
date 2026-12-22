// Particles, trails, shock waves, bolts and goal explosions. Particles are simulated entirely
// on the graphics card: the CPU only writes a particle once, when it is born.
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../config.js';
import { U } from './env.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';
import { FIELD_UNIFORMS, MAX_OBJ } from './pitch.js';
import { boostColors } from './car/model.js';
import { carGeometry } from './car/geometry.js';
import { carMaterial } from './car/shader.js';

const _v = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion();
const rand = (a, b) => a + Math.random() * (b - a);
export const SHAPE = { SOFT: 0, STREAK: 1, SMOKE: 2, STAR: 3, SHARD: 4, FLAKE: 5 };

const P_VERT = /* glsl */ `
attribute vec4 aP, aV, aS, aC0, aC1, aM;
uniform float uT;
varying vec2 vQ; varying vec4 vC; varying float vShape, vRnd, vK; varying vec3 vW;
void main() {
  float t = uT - aP.w, k = t / aV.w;
  vShape = aM.z; vRnd = aM.w; vK = k; vQ = position.xy; vC = vec4(0.0); vW = vec3(0.0);
  if (t < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float d = aS.z, e = exp(-d * t);
  vec3 vel = aV.xyz * e - vec3(0.0, aS.w * t, 0.0);
  vec3 p = aP.xyz + (d > 0.001 ? aV.xyz * (1.0 - e) / d : aV.xyz * t) - vec3(0.0, 0.5 * aS.w * t * t, 0.0);
  if (aS.w > 0.0) p.y = max(p.y, 0.05);
  float s = mix(aS.x, aS.y, aM.z == 2.0 ? sqrt(k) : k);
  vC = mix(aC0, aC1, k);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vec2 q = position.xy;
  if (aM.z == 1.0) {
    vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz;
    vec2 ax = vv.xy - mv.xy * (vv.z / min(mv.z, -0.1));
    float l = length(ax);
    ax = l > 1e-3 ? ax / l : vec2(1.0, 0.0);
    q = ax * q.x * (1.0 + min(l * 0.035 / max(s, 0.01), 14.0)) + vec2(-ax.y, ax.x) * q.y;
  } else {
    float a = aM.x + aM.y * t, c = cos(a), sn = sin(a);
    q = vec2(q.x * c - q.y * sn, q.x * sn + q.y * c);
    if (aM.z == 4.0) q.x *= cos(a * 1.7 + aM.w * 6.0); // tumbling flakes of debris
  }
  mv.xy += q * s * 0.5;
  vC.a *= smoothstep(0.25, 1.4, -mv.z);
  vW = p;
  gl_Position = projectionMatrix * mv;
}`;
const P_FRAG = /* glsl */ `
precision highp float;
varying vec2 vQ; varying vec4 vC; varying float vShape, vRnd, vK; varying vec3 vW;
uniform float uLit;
${NOISE}
${ATMOS}
void main() {
  float r = length(vQ), a;
  vec3 c = vC.rgb;
  if (vShape < 1.5) { if (r > 1.0) discard; a = 1.0 - r * r; a *= a; if (vShape > 0.5) c *= 1.0 + 1.5 * a; }
  else if (vShape < 2.5) {
    if (r > 1.0) discard;
    vec2 q = vQ * 1.7 + vRnd * 37.0;
    float n = vnoise(q + vK * 0.8) * 0.6 + vnoise(q * 2.7 - vK) * 0.4;
    a = smoothstep(1.0, 0.25, r + (n - 0.5) * 1.1) * (0.55 + 0.6 * n);
    if (uLit > 0.5) { vec3 N = normalize(vec3(vQ + (n - 0.5), 0.9)); c *= ambient(vec3(0.0, 0.6, 0.0)) * 1.3 + uSun * (0.28 + 0.3 * n); }
  } else if (vShape < 3.5) {
    vec2 q = abs(vQ);
    a = pow(max(0.0, 1.0 - (q.x + q.y + 7.0 * min(q.x, q.y))), 1.4) * 1.6 + pow(max(0.0, 1.0 - r), 6.0);
  } else if (vShape < 4.5) {
    vec2 q = vQ; if (abs(q.x) + q.y * 0.8 > 0.75 || q.y < -0.55 + q.x * vRnd * 0.6) discard; a = 1.0;
    if (uLit > 0.5) c *= ambient(vec3(0.0, 0.5, 0.0)) + uSun * 0.5;
  } else {
    float an = atan(vQ.y, vQ.x); float arms = abs(cos(an * 3.0));
    a = smoothstep(1.0, 0.2, r) * (0.35 + smoothstep(0.86, 1.0, arms)) ;
  }
  a *= vC.a;
  if (a < 0.003) discard;
  gl_FragColor = uLit > 0.5 ? vec4(applyHaze(c, vW - cameraPosition), a) : vec4(c * a, 0.0);
}`;

const STRIDE = 24;
export class Particles {
  constructor(max, additive) {
    this.max = max;
    this.t = 0;
    this.head = 0;
    this.lo = this.hi = -1;
    this.wrapped = false;
    this.data = new Float32Array(max * STRIDE);
    for (let i = 0; i < max; i++) this.data[i * STRIDE + 3] = -1e6;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
    ['aP', 'aV', 'aS', 'aC0', 'aC1', 'aM'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    this.geo = g;
    this.used = 0;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false,
      ...(additive ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : { blending: THREE.NormalBlending }),
      uniforms: { ...LIGHT_UNIFORMS, uT: { value: 0 }, uLit: { value: additive ? 0 : 1 } },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 9 : 7;
    this.mesh.visible = false;
  }

  emit(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, drag = 0, grav = 0, spin = 0, shape = 0, delay = 0) {
    const i = this.head, o = i * STRIDE, d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = this.t + delay;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = drag; d[o + 11] = grav;
    d[o + 12] = c0[0]; d[o + 13] = c0[1]; d[o + 14] = c0[2]; d[o + 15] = c0[3];
    d[o + 16] = c1[0]; d[o + 17] = c1[1]; d[o + 18] = c1[2]; d[o + 19] = c1[3];
    d[o + 20] = Math.random() * 6.28; d[o + 21] = spin; d[o + 22] = shape; d[o + 23] = Math.random();
    if (this.lo < 0) this.lo = i;
    this.count = (this.count || 0) + 1;
    this.head = (i + 1) % this.max;
    this.used = Math.min(this.max, Math.max(this.used, i + 1));
    this.until = Math.max(this.until || 0, this.t + delay + life);
  }

  update(dt) {
    this.t += dt;
    this.mat.uniforms.uT.value = this.t;
    if (this.lo >= 0) {
      const n = Math.min(this.count, this.max), a = this.lo, b = a + n;
      // ranges pile up until the next draw uploads them; too many means upload everything
      if (this.buf.updateRanges.length > 40) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.max * STRIDE); }
      this.buf.addUpdateRange(a * STRIDE, (Math.min(b, this.max) - a) * STRIDE);
      if (b > this.max) this.buf.addUpdateRange(0, (b - this.max) * STRIDE);
      this.buf.needsUpdate = true;
      this.lo = -1; this.count = 0;
    }
    this.geo.instanceCount = this.used;
    this.mesh.visible = this.t < (this.until || 0);
    if (!this.mesh.visible && this.t > 900) this.clear(); // keep the clock small so times stay precise
  }

  clear() {
    this.t = 0; this.head = 0; this.used = 0; this.until = 0; this.lo = -1; this.count = 0;
    this.geo.instanceCount = 0; this.mesh.visible = false;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- ribbons: supersonic and ball trails
const R_VERT = /* glsl */ `
attribute vec3 aDir; attribute vec4 aCol; attribute vec2 aSide;
varying vec4 vC; varying float vS;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vec3 d = (viewMatrix * vec4(aDir, 0.0)).xyz;
  vec3 o = cross(d, mv.xyz);
  mv.xyz += normalize(o + 1e-5) * aSide.x * aSide.y;
  vC = aCol; vS = aSide.x;
  vC.a *= smoothstep(0.3, 2.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const R_FRAG = 'precision highp float; varying vec4 vC; varying float vS; void main() { float a = (1.0 - vS * vS) * vC.a; gl_FragColor = vec4(vC.rgb * a, 0.0); }';
class Ribbons {
  constructor(count, points) {
    this.count = count; this.n = points;
    const V = count * points * 2;
    this.pos = new Float32Array(V * 3); this.dir = new Float32Array(V * 3); this.col = new Float32Array(V * 4); this.side = new Float32Array(V * 2);
    const idx = [];
    for (let r = 0; r < count; r++) for (let i = 0; i < points - 1; i++) { const a = (r * points + i) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const g = this.geo = new THREE.BufferGeometry();
    this.attrs = [['position', this.pos, 3], ['aDir', this.dir, 3], ['aCol', this.col, 4], ['aSide', this.side, 2]].map(([n, a, s]) => { const at = new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); return at; });
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ vertexShader: R_VERT, fragmentShader: R_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false;
    this.trails = Array.from({ length: count }, () => ({ pts: [], on: false, col: [1, 1, 1], w: 0.05, life: 0.35 }));
    this.dirty = false;
  }

  // feed slot i with its newest point; on = still emitting
  add(i, p, on, col, w, life, hue) {
    const t = this.trails[i];
    t.on = on;
    if (!on) return;
    t.col = col; t.w = w; t.life = life; t.hue = hue;
    const last = t.pts[0];
    if (last && last.p.distanceToSquared(p) > 64) t.pts.length = 0; // teleported
    t.pts.unshift({ p: p.clone(), a: 0 });
    if (t.pts.length > this.n) t.pts.length = this.n;
  }

  update(dt, time) {
    let any = false;
    this.trails.forEach((t, r) => {
      for (const q of t.pts) q.a += dt;
      while (t.pts.length && t.pts[t.pts.length - 1].a > t.life) t.pts.pop();
      const m = t.pts.length;
      if (m > 1) any = true;
      else if (!this.dirty) return;
      for (let i = 0; i < this.n; i++) {
        const q = t.pts[Math.min(i, m - 1)], o = (r * this.n + i) * 2;
        const a0 = t.pts[Math.max(0, Math.min(i, m - 1) - 1)], a1 = t.pts[Math.min(m - 1, i + 1)];
        const k = q && i < m ? 1 - q.a / t.life : 0;
        for (let s = 0; s < 2; s++) {
          const v = o + s;
          if (q) { this.pos.set([q.p.x, q.p.y, q.p.z], v * 3); this.dir.set([a0.p.x - a1.p.x, a0.p.y - a1.p.y, a0.p.z - a1.p.z], v * 3); }
          let c = t.col;
          if (t.hue) { const h = (i / this.n * 1.5 - time * 0.6) % 1; c = [0, 4, 2].map((z) => 1.6 * Math.min(1, Math.max(0, Math.abs((((h + 1) * 6 + z) % 6) - 3) - 1))); }
          this.col.set([c[0], c[1], c[2], k * k * (q ? 1 : 0)], v * 4);
          this.side.set([s ? 1 : -1, t.w * (0.35 + 0.65 * k)], v * 2);
        }
      }
    });
    if (any || this.dirty) for (const a of this.attrs) a.needsUpdate = true;
    this.dirty = any;
    this.mesh.visible = any;
  }

  clear() { for (const t of this.trails) t.pts.length = 0; this.mesh.visible = false; this.dirty = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- shock spheres, ground rings, light columns
const W_VERT = 'varying vec3 vN, vV, vP; varying vec2 vUv; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = position; vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }';
const W_FRAG = /* glsl */ `
precision highp float; varying vec3 vN, vV, vP; varying vec2 vUv; uniform vec3 uCol; uniform float uK, uMode, uTime;
${NOISE}
void main() {
  float a;
  if (uMode < 0.5) { float f = 1.0 - abs(dot(vN, vV)); a = pow(f, 3.0) * 1.1 + 0.06; a *= 0.6 + 0.8 * vnoise(vP.xy * 7.0 + uTime * 3.0); a *= (1.0 - uK); }
  else if (uMode < 1.5) { float r = length(vP.xy); float w = 0.05 + 0.16 * (1.0 - uK); a = smoothstep(1.0 - w * 2.0, 1.0 - w * 0.5, r) * smoothstep(1.0, 1.0 - w * 0.3, r); a += 0.16 * smoothstep(0.1, 1.0, r) * step(r, 1.0); a *= (1.0 - uK) * (1.0 - uK); }
  else if (uMode < 2.5) { a = pow(1.0 - vUv.y, 1.6) * (0.5 + 0.7 * vnoise(vec2(vUv.x * 26.0, vUv.y * 3.0 - uTime * 4.0))) * (1.0 - uK); float f = abs(dot(normalize(vN.xz), normalize(vV.xz))); a *= smoothstep(0.0, 0.6, f); }
  else { float r = length(vP.xy); a = pow(max(1.0 - r, 0.0), 2.0) * (1.0 - uK); }
  gl_FragColor = vec4(uCol * a, 0.0);
}`;
class Waves {
  constructor(parent, n) {
    this.geos = [new THREE.IcosahedronGeometry(1, 5), new THREE.PlaneGeometry(2, 2).rotateX(0), new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0)];
    this.pool = Array.from({ length: n }, () => {
      const m = new THREE.Mesh(this.geos[0], new THREE.ShaderMaterial({
        vertexShader: W_VERT, fragmentShader: W_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        uniforms: { uCol: { value: new THREE.Color() }, uK: { value: 0 }, uMode: { value: 0 }, uTime: U.uTime },
      }));
      m.visible = false; m.renderOrder = 8; m.frustumCulled = false;
      parent.add(m);
      return { m, t: 1, dur: 1 };
    });
    this.next = 0;
  }

  // kind: 0 sphere, 1 ring facing `up`, 2 column, 3 glow card facing the camera
  play(kind, p, size, dur, color, gain, { up = null, height = 1, from = 0.02 } = {}) {
    const w = this.pool[this.next = (this.next + 1) % this.pool.length];
    Object.assign(w, { t: 0, dur, size, kind, height, from });
    w.m.visible = true;
    w.m.geometry = this.geos[kind === 3 ? 1 : kind];
    w.m.position.copy(p);
    w.m.quaternion.identity();
    if (kind === 1) w.m.quaternion.setFromUnitVectors(_v.set(0, 0, 1), up || _u.set(0, 1, 0));
    const u = w.m.material.uniforms;
    if (Array.isArray(color)) u.uCol.value.setRGB(color[0], color[1], color[2]); else u.uCol.value.set(color);
    u.uCol.value.multiplyScalar(gain);
    u.uMode.value = kind;
    w.m.scale.setScalar(0.001);
  }

  update(dt, cam) {
    for (const w of this.pool) {
      if (!w.m.visible) continue;
      w.t += dt;
      const k = w.t / w.dur;
      if (k >= 1) { w.m.visible = false; continue; }
      const e = 1 - Math.pow(1 - k, 3), s = Math.max(0.001, w.size * (w.from + (1 - w.from) * e));
      w.m.material.uniforms.uK.value = k;
      if (w.kind === 2) w.m.scale.set(w.size * (0.5 + 0.5 * e), w.height, w.size * (0.5 + 0.5 * e)); else w.m.scale.setScalar(s);
      if (w.kind === 3 && cam) w.m.quaternion.copy(cam.quaternion);
    }
  }

  clear() { for (const w of this.pool) w.m.visible = false; }
  dispose() { for (const g of this.geos) g.dispose(); for (const w of this.pool) w.m.material.dispose(); }
}

// ---------------------------------------------------------------- lightning
const B_VERT = /* glsl */ `
attribute float aT, aSide2; uniform vec3 uA, uB; uniform float uSeed, uWidth, uJag; varying float vS;
float h(float n) { return fract(sin(n * 91.7 + uSeed) * 43758.5) * 2.0 - 1.0; }
vec3 at(float t) { float n = t * 22.0, i = floor(n), f = n - i; float e = sin(t * 3.14159);
  vec3 a = vec3(h(i), h(i + 31.0), h(i + 77.0)), b = vec3(h(i + 1.0), h(i + 32.0), h(i + 78.0));
  float m = t * 5.0, j = floor(m), g = m - j; vec3 c = vec3(h(j + 200.0), 0.0, h(j + 300.0)), d = vec3(h(j + 201.0), 0.0, h(j + 301.0));
  return mix(uA, uB, t) + (mix(a, b, f) * 0.35 + mix(c, d, g)) * uJag * min(e * 2.0, 1.0); }
void main() { vec3 p = at(aT), q = at(min(aT + 0.01, 1.0)) - at(max(aT - 0.01, 0.0));
  vec4 mv = viewMatrix * vec4(p, 1.0); vec3 o = normalize(cross((viewMatrix * vec4(q, 0.0)).xyz, mv.xyz) + 1e-5);
  mv.xyz += o * aSide2 * uWidth; vS = aSide2; gl_Position = projectionMatrix * mv; }`;
const B_FRAG = 'precision highp float; varying float vS; uniform vec3 uCol; void main() { float a = pow(1.0 - abs(vS), 2.0); gl_FragColor = vec4(uCol * a + vec3(6.0) * smoothstep(0.72, 1.0, 1.0 - abs(vS)) * step(0.01, uCol.r + uCol.g + uCol.b), 0.0); }';
class Bolts {
  constructor(parent, n) {
    const N = 90, t = [], s = [], idx = [];
    for (let i = 0; i <= N; i++) { t.push(i / N, i / N); s.push(-1, 1); if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(t.length * 3), 3));
    this.geo.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1)); this.geo.setAttribute('aSide2', new THREE.Float32BufferAttribute(s, 1)); this.geo.setIndex(idx);
    this.pool = Array.from({ length: n }, () => {
      const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: B_VERT, fragmentShader: B_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        uniforms: { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uSeed: { value: 0 }, uWidth: { value: 0.3 }, uJag: { value: 2 }, uCol: { value: new THREE.Color() } } }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 9; parent.add(m);
      return { m, t: 0, dur: 1, col: new THREE.Color() };
    });
    this.next = 0;
  }

  play(a, b, col, width, jag, dur) {
    const w = this.pool[this.next = (this.next + 1) % this.pool.length], u = w.m.material.uniforms;
    u.uA.value.copy(a); u.uB.value.copy(b); u.uWidth.value = width; u.uJag.value = jag; w.col.setRGB(col[0], col[1], col[2]); w.t = 0; w.dur = dur; w.m.visible = true; w.seedT = 0; u.uSeed.value = Math.random() * 50;
  }

  update(dt) {
    for (const w of this.pool) {
      if (!w.m.visible) continue;
      w.t += dt; w.seedT += dt;
      if (w.t > w.dur) { w.m.visible = false; continue; }
      if (w.seedT > 0.05) { w.seedT = 0; w.m.material.uniforms.uSeed.value = Math.random() * 50; }
      w.m.material.uniforms.uCol.value.copy(w.col).multiplyScalar(Math.pow(1 - w.t / w.dur, 1.5) * (0.6 + Math.random() * 0.6));
    }
  }

  clear() { for (const w of this.pool) w.m.visible = false; }
  dispose() { this.geo.dispose(); for (const w of this.pool) w.m.material.dispose(); }
}

const mul = (c, k, a = 1) => [c[0] * k, c[1] * k, c[2] * k, a];
const dir3 = (out, up = -1) => { do out.set(rand(-1, 1), rand(up, 1), rand(-1, 1)); while (out.lengthSq() > 1 || out.lengthSq() < 0.01); return out.normalize(); };

export class Effects {
  constructor(scene, quality) {
    this.scene = scene;
    this.mult = quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1;
    this.glow = new Particles(quality === 'low' ? 2000 : 6000, true);
    this.smoke = new Particles(quality === 'low' ? 700 : 2200, false);
    this.ribbons = new Ribbons(MAX_OBJ * 2 + 1, 26);
    this.waves = new Waves(scene, 14);
    this.bolts = new Bolts(scene, 10);
    scene.add(this.glow.mesh, this.smoke.mesh, this.ribbons.mesh);
    this.tasks = [];
    this.lights = [];
    this.time = 0;
    this.slots = new Map();
    // wheels that fly off demolished cars
    this.partMat = carMaterial();
    this.parts = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(carGeometry('wheel/apex'), this.partMat);
      m.visible = false; m.scale.setScalar(S); scene.add(m);
      return { m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 };
    });
    this.nextPart = 0;
  }

  after(delay, fn) { this.tasks.push({ t: delay, fn }); }

  // a light that brightens the grass and cars around it and dies away
  light(p, col, radius, dur) { this.lights.push({ p: p.clone(), col, radius, t: 0, dur }); if (this.lights.length > 3) this.lights.shift(); }

  slot(car) { let s = this.slots.get(car); if (s === undefined) { s = this.slots.size % MAX_OBJ; this.slots.set(car, s); } return s; }

  // everything a moving car leaves behind (pos in uu)
  carTrail(car, pos, quat, dt, look) {
    const slot = this.slot(car);
    _f.set(0, 0, 1).applyQuaternion(quat); _u.set(0, 1, 0).applyQuaternion(quat); _l.set(1, 0, 0).applyQuaternion(quat);
    const b = (car.fxBoost && car.fxKey === (look && look.boost)) ? car.fxBoost : (car.fxKey = look && look.boost, car.fxBoost = boostColors(look && look.boost, car.team));
    const tc = TEAM_COLORS[car.team];
    // supersonic ribbons from the rear wheels
    const on = !car.demolished && !!car.supersonic;
    for (const sx of [0, 1]) {
      _e.copy(pos).addScaledVector(_l, (sx ? -1 : 1) * 36).addScaledVector(_f, -62).addScaledVector(_u, 0).multiplyScalar(S);
      this.ribbons.add(slot * 2 + sx, _e, on, [0.5 + tc.flame[0] * 0.8, 0.5 + tc.flame[1] * 0.8, 0.5 + tc.flame[2] * 0.8], 0.055, 0.42, b.style === 3);
    }
    if (car.demolished || !car.boosting) return;
    _e.copy(pos).addScaledVector(_f, -84).addScaledVector(_u, 8).multiplyScalar(S);
    const cv = _v.copy(car.vel).multiplyScalar(S);
    this.boostLight = this.boostLight || [];
    this.boostLight.push({ x: _e.x - _f.x * 0.4, y: _e.y - _f.y * 0.4 + 0.15, z: _e.z - _f.z * 0.4, c: b.mid });
    const n = Math.max(1, Math.round(dt * 95 * this.mult + Math.random()));
    const core = b.core, mid = b.mid, end = b.end;
    for (let i = 0; i < n; i++) {
      const o = (i % 2 ? 0.085 : -0.085), back = rand(4, 9), j = Math.random() * dt * 20 * S;
      let m = mid, en = end;
      if (b.style === 3) { const h = (this.time * 0.9 + Math.random() * 0.15) % 1; m = [0, 4, 2].map((z) => Math.min(1, Math.max(0, Math.abs(((h * 6 + z) % 6) - 3) - 1))); en = m; }
      this.glow.emit(_e.x + _l.x * o - _f.x * j, _e.y + _l.y * o - _f.y * j, _e.z + _l.z * o - _f.z * j,
        cv.x * 0.35 - _f.x * back + rand(-0.5, 0.5), cv.y * 0.35 - _f.y * back + rand(-0.4, 0.6), cv.z * 0.35 - _f.z * back + rand(-0.5, 0.5),
        rand(0.18, 0.36), rand(0.12, 0.2), rand(0.35, 0.8), mul(m, 0.7, 0.55), mul(en, 0.5, 0), 2.2, -0.5);
    }
    // sparks, stars or vapour depending on the boost
    const extra = b.style === 2 ? 95 : b.style === 1 ? 60 : 34;
    if (Math.random() < dt * extra * this.mult) {
      const star = b.style === 2;
      for (let i = 0; i < 2; i++) this.glow.emit(_e.x, _e.y, _e.z, cv.x * 0.4 - _f.x * rand(3, 8) + rand(-2.2, 2.2), cv.y * 0.4 + rand(-0.6, 2.6), cv.z * 0.4 - _f.z * rand(3, 8) + rand(-2.2, 2.2),
        rand(0.3, star ? 0.9 : 0.5), star ? rand(0.18, 0.4) : rand(0.035, 0.06), 0.02, mul(core, 3), mul(mid, 1.2, 0), 1.4, star ? 2 : 6, rand(-3, 3), star ? SHAPE.STAR : SHAPE.STREAK);
    }
    if (Math.random() < dt * (b.style === 4 ? 70 : 26) * this.mult) {
      const c = b.style === 4 ? [0.8, 0.93, 1.0, 0.34] : [0.4 + end[0] * 0.3, 0.4 + end[1] * 0.3, 0.42 + end[2] * 0.3, 0.13];
      this.smoke.emit(_e.x - _f.x * 0.6, _e.y - _f.y * 0.6, _e.z - _f.z * 0.6, cv.x * 0.25 - _f.x * 2 + rand(-0.4, 0.4), cv.y * 0.25 + rand(0, 0.6), cv.z * 0.25 - _f.z * 2 + rand(-0.4, 0.4),
        rand(0.6, 1.1), 0.35, rand(1.4, 2.4), c, [0.5, 0.5, 0.52, 0], 1.2, -0.3, rand(-1, 1), SHAPE.SMOKE);
    }
  }

  // grass and soil thrown up by sliding tyres (k = strength 0..1); ice throws frost
  dirt(car, pos, quat, k, dt, ice = false) {
    if (k <= 0) return;
    _f.set(0, 0, 1).applyQuaternion(quat); _l.set(1, 0, 0).applyQuaternion(quat);
    const n = Math.round(dt * (ice ? 50 : 80) * k * this.mult + Math.random() * 0.9);
    for (let i = 0; i < n; i++) {
      const w = i % 2 ? 1 : -1, back = rand(1.5, 5.5);
      _e.copy(pos).addScaledVector(_l, w * 36).addScaledVector(_f, -36).multiplyScalar(S);
      const c = ice ? [0.9, 0.96, 1.0, 0.9] : Math.random() < 0.6 ? [0.07, 0.19, 0.025, 1] : [0.1, 0.07, 0.035, 1];
      this.smoke.emit(_e.x + rand(-0.05, 0.05), 0.08, _e.z + rand(-0.05, 0.05), car.vel.x * S * 0.22 - _f.x * back + _l.x * w * rand(0, 2), rand(1.6, 4.6), car.vel.z * S * 0.22 - _f.z * back + _l.z * w * rand(0, 2),
        rand(0.4, 0.85), rand(0.04, 0.09), rand(0.03, 0.06), c, [c[0], c[1], c[2], 0.6], 0.3, 13, rand(-14, 14), ice ? SHAPE.SOFT : SHAPE.SHARD);
    }
    if (Math.random() < dt * 12 * k * this.mult) {
      _e.copy(pos).addScaledVector(_f, -40).multiplyScalar(S);
      const c = ice ? [0.85, 0.93, 1, 0.4] : [0.42, 0.38, 0.27, 0.22];
      this.smoke.emit(_e.x, 0.15, _e.z, car.vel.x * S * 0.15 - _f.x * 1.5, rand(0.3, 0.9), car.vel.z * S * 0.15 - _f.z * 1.5, rand(0.6, 1.1), 0.3, rand(1, 1.8), c, [c[0], c[1], c[2], 0], 1, -0.2, rand(-1, 1), SHAPE.SMOKE);
    }
  }

  // flame jets from the edge of the stands after a goal; points in uu
  pyro(points, team, dt) {
    const tc = TEAM_COLORS[team];
    for (const pt of points) {
      const n = Math.round(dt * 100 * this.mult + Math.random());
      for (let i = 0; i < n; i++) {
        const hot = Math.random() < 0.5;
        this.glow.emit(pt.x * S + rand(-0.2, 0.2), pt.y * S, pt.z * S + rand(-0.2, 0.2), rand(-0.7, 0.7), rand(15, 24), rand(-0.7, 0.7), rand(0.3, 0.62), rand(0.5, 0.8), rand(1.4, 2.4),
          hot ? [1.6, 0.75, 0.2, 0.55] : mul(tc.flame, 1.1, 0.5), [0.8, 0.14, 0.02, 0], 1.6, 2);
      }
    }
  }

  ballTrail(ball, pos, visible = true) {
    const sp = ball.vel.length(), t = ball.lastTouch ? ball.lastTouch.team : -1;
    _e.copy(pos).multiplyScalar(S);
    const c = t < 0 ? [0.8, 0.85, 1] : TEAM_COLORS[t].flame, k = Math.min(1, Math.max(0, (sp - 1700) / 2400));
    this.ribbons.add(this.ribbons.count - 1, _e, visible && k > 0, mul(c, 0.28 * k + 0.05), 0.62 * (this.ballSize || 1), 0.16 + 0.24 * k);
    if (visible && Math.random() < k * this.mult) {
      dir3(_v).multiplyScalar(0.8);
      this.glow.emit(_e.x + _v.x, _e.y + _v.y, _e.z + _v.z, ball.vel.x * S * 0.15, ball.vel.y * S * 0.15, ball.vel.z * S * 0.15, rand(0.2, 0.45), rand(0.05, 0.1), 0.02, mul(c, 2.2), mul(c, 0.8, 0), 1, 0, 0, SHAPE.STREAK);
    }
  }

  hit(point, strength) {
    const p = _e.copy(point).multiplyScalar(S), k = Math.min(1, strength / 2600);
    const n = Math.round((6 + 34 * k) * this.mult);
    for (let i = 0; i < n; i++) {
      dir3(_v, -0.3).multiplyScalar(rand(3, 6 + 13 * k));
      this.glow.emit(p.x, p.y, p.z, _v.x, _v.y, _v.z, rand(0.18, 0.42), rand(0.04, 0.08), 0.02, [3.2, 2.7, 1.9, 1], [1.8, 0.7, 0.2, 0], 2.2, 7, 0, SHAPE.STREAK);
    }
    if (k > 0.3) this.waves.play(3, p, 0.8 + 1.3 * k, 0.16, [1, 0.93, 0.8], 1.6 * k, { from: 0.5 });
    if (k > 0.55) this.waves.play(0, p, 0.9 + 1.4 * k, 0.24, [0.8, 0.9, 1], 0.9 * k, { from: 0.35 });
    if (k > 0.4 && p.y < 2.4) for (let i = 0; i < 8 * this.mult; i++) { const a = rand(0, 6.28); this.smoke.emit(p.x, 0.15, p.z, Math.cos(a) * 4, rand(0.2, 0.8), Math.sin(a) * 4, rand(0.4, 0.8), 0.4, rand(1, 1.7), [0.5, 0.5, 0.4, 0.2], [0.5, 0.5, 0.42, 0], 3, 0, rand(-1, 1), SHAPE.SMOKE); }
  }

  boostPickup(pad) {
    const n = Math.round((pad.big ? 44 : 12) * this.mult), R = pad.big ? 1.2 : 0.5;
    for (let i = 0; i < n; i++) { const a = rand(0, 6.28); this.glow.emit(pad.x * S + Math.cos(a) * R, rand(0.1, 0.5), pad.z * S + Math.sin(a) * R, -Math.cos(a) * 1.2, rand(1.5, pad.big ? 6 : 3.5), -Math.sin(a) * 1.2, rand(0.3, 0.7), rand(0.06, 0.12), 0.02, [3, 1.7, 0.4, 1], [2, 0.5, 0.04, 0], 1, 0, 0, i % 4 ? SHAPE.SOFT : SHAPE.STAR); }
    if (pad.big) this.waves.play(1, _v.set(pad.x * S, 0.12, pad.z * S).clone(), 3, 0.45, [1, 0.6, 0.12], 1.6);
  }

  flash(p, color, size, dur, gain = 3) { this.waves.play(3, p, size * 1.7, dur, color, gain * 0.7, { from: 0.4 }); this.waves.play(0, p, size, dur * 1.2, color, gain * 0.4, { from: 0.3 }); }
  ring(p, color, size, dur) { this.waves.play(1, p, size, dur, color, 1.6); }

  // ---------------------------------------------------------------- goal explosions
  explosion(point, team, big, kind = 'supernova') {
    const tc = TEAM_COLORS[team], fl = tc.flame, fe = tc.flameEnd;
    const p = point.clone().multiplyScalar(S);
    const g = this.glow, M = this.mult, inward = p.z > 0 ? -1 : 1;
    const burst = (n, s0, s1, life, size, c0, c1, drag, grav, shape = SHAPE.STREAK, at = p, up = -0.4, bias = 0) => {
      for (let i = 0; i < n * M; i++) { dir3(_v, up).multiplyScalar(rand(s0, s1)); g.emit(at.x, at.y, at.z, _v.x, _v.y, _v.z + bias * rand(0.2, 1), rand(life * 0.5, life), size * rand(0.6, 1.4), 0.03, c0, c1, drag, grav, rand(-3, 3), shape); }
    };
    const dust = (n, c, s) => { for (let i = 0; i < n * M; i++) { dir3(_v, 0).multiplyScalar(rand(2, 13)); this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y * 0.7, _v.z + inward * 5, rand(1.2, 2.6), rand(0.8, 1.6), rand(3, s), c, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 0], 1.7, -0.5, rand(-1, 1), SHAPE.SMOKE); } };
    this.light(p, mul(fl, 4.5), big ? 34 : 14, 1.3);
    if (!big) { burst(120, 4, 14, 0.8, 0.14, mul(fl, 3), mul(fe, 1.5, 0), 2, 4); this.flash(p, tc.main, 3, 0.3, 4); return; }
    switch (kind) {
      case 'fireworks': {
        this.flash(p, tc.light, 7, 0.4, 4);
        burst(140, 8, 26, 1.0, 0.12, mul(fl, 3), mul(fe, 1.5, 0), 1.6, 5);
        const cols = [fl, [1, 0.85, 0.3], [1, 0.3, 0.6], [0.4, 1, 0.5], [0.5, 0.7, 1]];
        for (let k = 0; k < 9; k++) {
          const x = rand(-22, 22), z = p.z + inward * rand(0, 26), y = rand(17, 30), t0 = k * 0.16 + rand(0, 0.08), rise = 0.55;
          this.after(t0, () => {
            for (let i = 0; i < 22 * M; i++) g.emit(x * 0.4, 1, z, x * 0.6 / rise, (y - 1) / rise, 0, 0.26, 0.16, 0.03, [2, 1.4, 0.7, 0.9], [1, 0.3, 0, 0], 0, 0, 0, SHAPE.SOFT, (i / 22) * rise * 0.92);
          });
          this.after(t0 + rise, () => {
            const at = new THREE.Vector3(x, y, z), c = cols[k % cols.length], ring = k % 3 === 2;
            for (let i = 0; i < 130 * M; i++) { dir3(_v); if (ring) { _v.y *= 0.12; _v.normalize(); } _v.multiplyScalar(ring ? 17 : rand(12, 17)); g.emit(at.x, at.y, at.z, _v.x, _v.y, _v.z, rand(0.9, 1.5), 0.13, 0.03, mul(c, 4), mul(c, 0.7, 0), 1.7, 3, 0, SHAPE.STREAK); }
            this.waves.play(3, at, 5, 0.25, c, 2.4, { from: 0.5 });
            this.light(at, mul(c, 5), 30, 0.6);
          });
        }
        break;
      }
      case 'vortex': {
        // everything rushes inward, a dark core forms, then it bursts
        const col = [0.55, 0.2, 1.0];
        for (let i = 0; i < 420 * M; i++) { dir3(_v, 0); const R = rand(6, 16), life = 0.75, d = i / 420 * 0.35; g.emit(p.x + _v.x * R, p.y + _v.y * R, p.z + _v.z * R, (-_v.x * R - _v.z * 6) / life, (-_v.y * R) / life, (-_v.z * R + _v.x * 6) / life, life, 0.16, 0.05, mul(i % 3 ? col : fl, 2.4), mul(fl, 3, 0.4), 0, 0, 0, SHAPE.STREAK, d); }
        for (let i = 0; i < 26; i++) this.smoke.emit(p.x, p.y, p.z, 0, 0, 0, 1.05, 0.6, 4.6, [0, 0, 0, 0.9], [0, 0, 0, 1], 0, 0, rand(-6, 6), SHAPE.SOFT, i * 0.004);
        this.waves.play(0, p, 5, 1.0, col, 1.2, { from: 0.9 });
        this.after(1.05, () => { this.flash(p, 0xd8b8ff, 12, 0.5, 5); burst(560, 10, 44, 1.5, 0.2, mul(fl, 4), mul(col, 1.6, 0), 1.9, 2); this.ring(p, tc.light, 34, 0.9); this.waves.play(1, p, 26, 0.8, col, 2.4, { up: new THREE.Vector3(0, 0, 1) }); this.light(p, [6, 3, 12], 40, 1.2); });
        break;
      }
      case 'glacier': {
        const ice = [0.55, 0.85, 1.0];
        this.flash(p, 0xcfeeff, 9, 0.45, 4);
        burst(200, 8, 30, 1.2, 0.12, [2.4, 3.2, 4, 1], mul(ice, 1.2, 0), 1.6, 5);
        burst(120, 2, 9, 2.6, 0.3, [1.2, 1.7, 2.1, 0.9], mul(ice, 0.4, 0), 0.7, 0.8, SHAPE.FLAKE, p, -0.2, inward * 8);
        for (let i = 0; i < 90 * M; i++) { dir3(_v, 0).multiplyScalar(rand(6, 24)); this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y + 4, _v.z + inward * 8, rand(1.4, 2.6), rand(0.2, 0.75), rand(0.15, 0.5), [1.2, 1.7, 2.1, 0.95], [0.8, 1.2, 1.6, 0.4], 0.5, 15, rand(-9, 9), SHAPE.SHARD); }
        dust(60, [0.8, 0.93, 1.05, 0.5], 7);
        this.waves.play(2, p.clone().setY(0), 6, 1.1, ice, 1.4, { height: 24 });
        this.ring(p.clone().setY(0.15), 0x9fe0ff, 30, 1.0);
        break;
      }
      case 'lightning': {
        const el = [0.45, 0.65, 1.0];
        for (let k = 0; k < 8; k++) this.after(k * 0.13, () => {
          const q = k === 0 ? p.clone() : new THREE.Vector3(rand(-20, 20), 0.1, p.z + inward * rand(2, 34)); q.y = k === 0 ? p.y : 0.1;
          this.bolts.play(new THREE.Vector3(q.x + rand(-12, 12), 60, q.z + rand(-12, 12)), q, mul(el, 9), k ? 0.55 : 1.1, 3.4, k ? 0.32 : 0.55);
          this.light(q, mul(el, 14), 36, 0.3);
          burst(k ? 46 : 260, 6, k ? 18 : 34, 0.8, 0.09, [3.5, 4, 5, 1], mul(el, 1.5, 0), 2, 9, SHAPE.STREAK, q, 0);
          this.waves.play(1, q.clone().setY(0.12), k ? 6 : 22, 0.5, el, 2.4);
          this.waves.play(3, q, k ? 4 : 13, 0.2, el, 3, { from: 0.5 });
        });
        dust(40, [0.35, 0.36, 0.42, 0.4], 7);
        break;
      }
      default: {
        this.flash(p, tc.light, 10, 0.5, 5);
        this.waves.play(0, p, 17, 0.75, tc.main, 2.6, { from: 0.1 });
        this.waves.play(1, p.clone().setY(0.15), 34, 1.0, tc.light, 2.2);
        this.waves.play(1, p, 22, 0.75, tc.main, 2.4, { up: new THREE.Vector3(0, 0, 1) });
        burst(330, 10, 46, 1.5, 0.17, mul(fl, 4), mul(fe, 1.6, 0), 1.9, 3);
        burst(150, 1, 15, 1.7, 0.9, mul(fl, 0.9, 0.55), mul(fe, 0.4, 0), 2.6, -1, SHAPE.SOFT);
        burst(70, 5, 20, 2.2, 0.34, mul(fl, 2.6), mul(fl, 0.9, 0), 1.2, 3, SHAPE.STAR);
        dust(60, [0.3, 0.3, 0.34, 0.5], 8);
      }
    }
  }

  // a car blows up: fireball, black smoke, flying wheels and panels
  demolition(point, team) {
    const tc = TEAM_COLORS[team], p = point.clone().multiplyScalar(S);
    p.y += 0.3;
    const g = this.glow, M = this.mult;
    for (let i = 0; i < 110 * M; i++) { dir3(_v, -0.1).multiplyScalar(rand(1, 9)); const hot = Math.random() < 0.4; g.emit(p.x, p.y, p.z, _v.x, _v.y, _v.z, rand(0.3, 0.75), rand(0.5, 1.0), rand(1.2, 2.3), hot ? [1.1, 0.62, 0.22, 0.34] : [0.95, 0.3, 0.04, 0.36], [0.5, 0.06, 0.01, 0], 2.8, -2, rand(-1, 1), SHAPE.SMOKE); }
    for (let i = 0; i < 110 * M; i++) { dir3(_v, 0).multiplyScalar(rand(7, 22)); const c = i % 3 ? [3.4, 1.9, 0.7, 1] : mul(tc.flame, 3); g.emit(p.x, p.y, p.z, _v.x, _v.y, _v.z, rand(0.4, 1.0), rand(0.05, 0.1), 0.02, c, [1.5, 0.3, 0.02, 0], 1.2, 9, 0, SHAPE.STREAK); }
    const c = new THREE.Color(tc.main);
    for (let i = 0; i < 46 * M; i++) { dir3(_v, 0.1).multiplyScalar(rand(4, 14)); const q = i % 3 ? [0.02, 0.021, 0.025, 1] : [c.r, c.g, c.b, 1]; this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y + 3, _v.z, rand(0.9, 1.7), rand(0.14, 0.42), rand(0.12, 0.3), q, [q[0], q[1], q[2], 0.8], 0.4, 14, rand(-14, 14), SHAPE.SHARD); }
    for (let i = 0; i < 46 * M; i++) { dir3(_v, 0.2).multiplyScalar(rand(1, 5)); this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y + 1, _v.z, rand(1.4, 2.8), rand(0.8, 1.3), rand(3, 5), [0.07, 0.062, 0.06, 0.8], [0.12, 0.12, 0.13, 0], 1.4, -1.2, rand(-1, 1), SHAPE.SMOKE); }
    this.flash(p, 0xffa050, 3.4, 0.28, 4);
    this.waves.play(1, p.clone().setY(0.12), 9, 0.5, 0xffb060, 2);
    this.light(p, [8, 3.4, 0.9], 16, 0.7);
    for (let k = 0; k < 4; k++) {
      const w = this.parts[this.nextPart = (this.nextPart + 1) % this.parts.length];
      w.m.visible = true; w.t = 0; w.m.position.copy(p).add(_v.set(k % 2 ? 0.35 : -0.35, 0.1, k > 1 ? 0.45 : -0.4));
      w.v.set((k % 2 ? 1 : -1) * rand(3, 8), rand(5, 10), rand(-6, 6)); w.w.set(rand(-14, 14), rand(-6, 6), rand(-6, 6));
    }
  }

  update(dt, camera) {
    this.time += dt;
    for (let i = this.tasks.length - 1; i >= 0; i--) { const k = this.tasks[i]; k.t -= dt; if (k.t <= 0) { this.tasks.splice(i, 1); k.fn(); } }
    this.glow.update(dt); this.smoke.update(dt);
    this.ribbons.update(dt, this.time);
    this.waves.update(dt, camera); this.bolts.update(dt);
    for (const w of this.parts) {
      if (!w.m.visible) continue;
      w.t += dt;
      if (w.t > 3) { w.m.visible = false; continue; }
      w.v.y -= 15 * dt; w.m.position.addScaledVector(w.v, dt);
      if (w.m.position.y < 0.14) { w.m.position.y = 0.14; w.v.y = Math.abs(w.v.y) * 0.45; w.v.x *= 0.8; w.v.z *= 0.8; w.w.multiplyScalar(0.7); }
      _q.setFromAxisAngle(_v.copy(w.w).normalize(), w.w.length() * dt); w.m.quaternion.premultiply(_q);
      w.m.scale.setScalar(S * Math.min(1, (3 - w.t) * 2));
    }
    // hand the brightest moving lights to the ground and car shaders
    const G = FIELD_UNIFORMS.uGlow.value, C = FIELD_UNIFORMS.uGlowCol.value;
    let n = 0;
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i]; l.t += dt;
      if (l.t > l.dur) { this.lights.splice(i, 1); continue; }
      const k = Math.pow(1 - l.t / l.dur, 2);
      if (n < MAX_OBJ) { G[n].set(l.p.x, l.p.y, l.p.z, l.radius); C[n].set(l.col[0] * k, l.col[1] * k, l.col[2] * k); n++; }
    }
    if (this.boostLight) { for (const b of this.boostLight) if (n < MAX_OBJ) { const f = 1.1 + Math.random() * 0.5; G[n].set(b.x, b.y, b.z, 3.4); C[n].set(b.c[0] * f, b.c[1] * f, b.c[2] * f); n++; } this.boostLight.length = 0; }
    for (; n < MAX_OBJ; n++) G[n].w = 0;
  }

  clear() {
    this.glow.clear(); this.smoke.clear(); this.ribbons.clear(); this.waves.clear(); this.bolts.clear();
    this.tasks.length = 0; this.lights.length = 0;
    for (const w of this.parts) w.m.visible = false;
  }

  dispose() {
    this.glow.dispose(); this.smoke.dispose(); this.ribbons.dispose(); this.waves.dispose(); this.bolts.dispose(); this.partMat.dispose();
    for (const G of FIELD_UNIFORMS.uGlow.value) G.w = 0;
  }
}
