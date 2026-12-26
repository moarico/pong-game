// The amusement pier across the water: a giant turning Ferris wheel and a roller coaster.
import * as THREE from 'three';
import { ATMOS, NOISE, LIGHT_UNIFORMS } from '../glsl.js';
import { Builder, KIND, sceneryMaterial } from '../geo.js';
import { SEA, clamp } from './terrain.js';

const WHEEL = { x: -98, z: 385, y: 79, R: 56, cars: 28 };
const TRACK = { x: -222, z: 372 };

// strips of coloured bulbs that chase round the wheel
const BULB_VERT = 'varying vec3 vW, vP; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const BULB_FRAG = /* glsl */ `
precision highp float; varying vec3 vW, vP; ${NOISE} ${ATMOS}
void main() {
  float a = atan(vP.y, vP.x) / 6.28318, r = length(vP.xy) / ${WHEEL.R.toFixed(1)};
  float mode = mod(floor(uTime / 9.0), 3.0);
  float h = mode < 0.5 ? a * 2.0 + uTime * 0.12 : mode < 1.5 ? r * 0.8 - uTime * 0.3 : floor(a * 14.0) / 14.0 * 3.0 + r * 0.3 + uTime * 0.1;
  vec3 c = clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.03, 1.0);
  float run = 0.45 + 0.55 * smoothstep(0.0, 0.5, sin((r * 5.0 - uTime * 0.7) * 6.28318) * 0.5 + 0.5);
  vec3 col = mix(vec3(0.75) * (uAmbUp + uSun * 0.35), c * run * 3.6, clamp(0.2 + uNight * 1.2, 0.0, 1.0));
  gl_FragColor = vec4(applyHaze(col, vW - cameraPosition), 1.0);
}`;

function track(t) {
  // a closed circuit: one tall lift hill, then smaller and smaller humps
  const a = t * Math.PI * 2, wide = 74 + 14 * Math.sin(a * 2);
  const hill = (c, w, h) => { let d = Math.abs(t - c); d = Math.min(d, 1 - d); const k = clamp(1 - d / w, 0, 1); return h * k * k * (3 - 2 * k); };
  const y = 12 + hill(0.2, 0.13, 78) + hill(0.4, 0.085, 58) + hill(0.56, 0.07, 44) + hill(0.72, 0.075, 52) + hill(0.88, 0.06, 32);
  return [Math.cos(a) * wide, y, Math.sin(a) * 30];
}

export class Funfair {
  constructor(quality) {
    this.group = new THREE.Group();
    this.res = [];
    this.t = 0;
    const mat = sceneryMaterial();
    this.res.push(mat);
    const add = (geo, m, parent = this.group) => { const o = new THREE.Mesh(geo, m); o.renderOrder = 4; parent.add(o); this.res.push(geo); return o; };

    // pier, wheel legs and coaster structure stand still
    const b = new Builder(), W = WHEEL;
    b.look([0.3, 0.27, 0.24], { kind: KIND.CONCRETE });
    b.box(-165, SEA - 6, 380, 300, 13, 96);
    b.look([0.72, 0.74, 0.8], { gloss: 0.5, kind: KIND.METAL });
    const face = Math.atan2(W.x, W.z), nx = Math.sin(face), nz = Math.cos(face), sx = nz, sz = -nx; // n: toward the stadium, s: along the wheel
    for (const side of [-1, 1]) for (const leg of [-1, 1]) b.bar([W.x + nx * side * 15 + sx * leg * 27, 6, W.z + nz * side * 15 + sz * leg * 27], [W.x + nx * side * 5, W.y, W.z + nz * side * 5], 1.9, 1.3, 8);
    b.bar([W.x - nx * 7, W.y, W.z - nz * 7], [W.x + nx * 7, W.y, W.z + nz * 7], 3.2, 3.2, 14);
    const N = quality === 'low' ? 150 : 260, at = (t) => { const p = track(t); return [TRACK.x + p[0], p[1], TRACK.z + p[2]]; };
    for (let i = 0; i < N; i++) {
      const p = at(i / N), q = at((i + 1) / N);
      b.look([0.75, 0.05, 0.035], { gloss: 0.5, kind: KIND.METAL });
      b.bar(p, q, 0.85, 0.85, 5);
      if (i % 5 === 0 && p[1] > 14) {
        b.look([0.82, 0.83, 0.86], { gloss: 0.3, kind: KIND.METAL });
        const s = 2.5 + p[1] * 0.1;
        for (const k of [-1, 1]) b.bar([p[0], 6, p[2] + k * s], [p[0], p[1] - 0.6, p[2]], 0.42, 0.36, 5);
        for (let y = 20; y < p[1] - 5; y += 15) { const w = s * (1 - (y - 6) / (p[1] - 6)); b.bar([p[0], y, p[2] - w], [p[0], y, p[2] + w], 0.25, 0.25, 4); }
      }
      if (i % 2 === 0) { b.look(i % 4 ? [1, 0.6, 0.2] : [0.25, 0.6, 1], { emit: 3.4 }); b.box(p[0], p[1] + 0.8, p[2], 1.3, 1.3, 1.3); }
    }
    add(b.build(), mat);

    // the wheel: two rims braced together, thin spokes, bulbs on everything
    this.wheel = new THREE.Group();
    this.wheel.position.set(W.x, W.y, W.z); this.wheel.rotation.y = face;
    this.turning = new THREE.Group(); this.wheel.add(this.turning); this.group.add(this.wheel);
    const f = new Builder(), l = new Builder(), K = W.cars * 2;
    const P = (k, r, z) => [Math.cos((k / K) * Math.PI * 2) * r, Math.sin((k / K) * Math.PI * 2) * r, z];
    f.look([0.8, 0.82, 0.86], { gloss: 0.5, kind: KIND.METAL });
    for (let k = 0; k < K; k++) {
      for (const z of [-3.4, 3.4]) {
        f.bar(P(k, W.R, z), P(k + 1, W.R, z), 0.55, 0.55, 5);
        f.bar(P(k, W.R - 5, z), P(k + 1, W.R - 5, z), 0.4, 0.4, 5);
        f.bar(P(k, W.R, z), P(k + 1, W.R - 5, z), 0.22, 0.22, 4);
        l.bar(P(k, W.R + 0.4, z * 1.2), P(k + 1, W.R + 0.4, z * 1.2), 0.42, 0.42, 4);
        if (k % 2 === 0) l.bar(P(k, 5, z), P(k, W.R - 5, z), 0.24, 0.3, 4);
      }
      if (k % 2 === 0) f.bar(P(k, W.R, -4.6), P(k, W.R, 4.6), 0.35, 0.35, 5);
    }
    for (let k = 0; k < K; k++) l.bar(P(k, 27, 3.6), P(k + 1, 27, 3.6), 0.3, 0.3, 4);
    add(f.build(), mat, this.turning);
    this.bulbs = new THREE.ShaderMaterial({ vertexShader: BULB_VERT, fragmentShader: BULB_FRAG, uniforms: LIGHT_UNIFORMS });
    this.res.push(this.bulbs);
    add(l.build(), this.bulbs, this.turning);

    // cabins hang level as the wheel turns
    const c = new Builder();
    c.look([0.85, 0.86, 0.9], { gloss: 0.6 }); c.box(0, -4.6, 0, 3.6, 0.9, 3.6); c.box(0, -1.3, 0, 3.6, 0.5, 3.6); c.bar([0, -1, 0], [0, 0.2, 0], 0.2, 0.2, 5);
    c.look([1, 0.78, 0.45], { emit: 1.1, gloss: 0.8 }); c.box(0, -3.7, 0, 3.3, 2.4, 3.3);
    this.cabins = new THREE.InstancedMesh(c.build(), mat, W.cars);
    const col = new THREE.Color(), pal = [0xff5a3a, 0x3a8cff, 0xffc53a, 0x4ad69a];
    for (let i = 0; i < W.cars; i++) this.cabins.setColorAt(i, col.set(pal[i % 4]));
    this.cabins.frustumCulled = false; this.cabins.renderOrder = 4;
    this.wheel.add(this.cabins); this.res.push(this.cabins.geometry);

    const tr = new Builder();
    tr.look([0.02, 0.12, 0.7], { gloss: 0.7 }); tr.box(0, 0.7, 0, 2.4, 1.6, 4.4);
    tr.look([1, 0.85, 0.5], { emit: 2.4 }); tr.box(0, 2.3, 0, 1.8, 0.4, 3.4);
    this.train = new THREE.InstancedMesh(tr.build(), mat, 7);
    this.train.frustumCulled = false; this.train.renderOrder = 4;
    this.group.add(this.train); this.res.push(this.train.geometry);
    this.s = 0.1; this.v = 0.02;
    this.M = new THREE.Matrix4(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.q = new THREE.Matrix4();
    this.update(0.016);
  }

  update(dt) {
    this.t += dt;
    const turn = this.t * 0.045, W = WHEEL;
    this.turning.rotation.z = turn;
    for (let i = 0; i < W.cars; i++) { const a = turn + (i / W.cars) * Math.PI * 2; this.cabins.setMatrixAt(i, this.M.makeTranslation(Math.cos(a) * W.R, Math.sin(a) * W.R, 0)); }
    this.cabins.instanceMatrix.needsUpdate = true;
    // chain lift up, gravity down
    const h = track(this.s)[1], climbing = this.s > 0.07 && this.s < 0.2;
    const want = climbing ? 0.022 : 0.03 + 0.09 * Math.sqrt(clamp((92 - h) / 80, 0, 1));
    this.v += (want - this.v) * Math.min(1, dt * 1.6);
    this.s = (this.s + this.v * dt) % 1;
    for (let i = 0; i < 7; i++) {
      const u = (this.s - i * 0.0125 + 1) % 1, p = track(u), q = track((u + 0.004) % 1);
      this.a.set(TRACK.x + p[0], p[1], TRACK.z + p[2]); this.b.set(TRACK.x + q[0], q[1], TRACK.z + q[2]);
      this.M.lookAt(this.b, this.a, this.up).setPosition(this.a);
      this.train.setMatrixAt(i, this.M);
    }
    this.train.instanceMatrix.needsUpdate = true;
  }

  dispose() { for (const r of this.res) r.dispose(); this.cabins.dispose(); this.train.dispose(); }
}
