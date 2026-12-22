// Ribbons behind fast cars, shock waves and lightning bolts.
import * as THREE from 'three';
import { U } from '../env.js';
import { NOISE } from '../glsl.js';

const _v = new THREE.Vector3(), _u = new THREE.Vector3();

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

export class Ribbons {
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

export class Waves {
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

export class Bolts {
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
