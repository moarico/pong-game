// Pooled particles: sparks, smoke, stars and shards.
import * as THREE from 'three';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from '../glsl.js';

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
