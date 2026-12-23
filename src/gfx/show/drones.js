// Thousands of drones. The graphics card flies them from one picture to the next; the CPU
// only says which two pictures and how far along.
import * as THREE from 'three';
import { U } from '../env.js';

const VERT = /* glsl */ `
attribute vec4 aSeed; attribute vec3 aA, aB, aNA, aNB, aCA, aCB;
uniform float uTime, uMix, uTurnA, uTurnB, uPx, uSize, uBurst, uFade;
varying vec3 vC;
vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
float lit(vec3 n, vec3 v) { return dot(n, n) < 0.1 ? 1.0 : 0.035 + 0.965 * smoothstep(-0.02, 0.4, dot(n, v)) * (0.5 + 0.5 * smoothstep(-0.5, 0.9, n.y)); }
void main() {
  // everyone leaves at a slightly different moment and flies a curve
  float k = clamp((uMix * 1.6 - aSeed.x * 0.6), 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
  vec3 a = turn(aA, uTurnA), b = turn(aB, uTurnB);
  float air = sin(k * 3.14159);
  vec3 p = mix(a, b, k) + (aSeed.yzw - 0.5) * vec3(46.0, 34.0, 46.0) * air;
  p += sin(uTime * vec3(1.1, 1.4, 0.9) + aSeed.yzw * 6.28) * 0.28;
  vec3 dir = normalize(aSeed.yzw - 0.5 + 1e-3);
  float far = 1.0 - exp(-uBurst * 1.5);
  p += dir * far * (55.0 + 105.0 * aSeed.x) - vec3(0.0, uBurst * uBurst * 4.5, 0.0);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vec3 v = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - p);
  vec3 c = mix(aCA * lit(turn(aNA, uTurnA), v), aCB * lit(turn(aNB, uTurnB), v), k);
  c = mix(c, vec3(1.6, 1.25, 0.7), air * 0.6); // warm white in flight
  float tw = 0.86 + 0.14 * sin(uTime * (3.0 + aSeed.y * 5.0) + aSeed.z * 40.0);
  if (uBurst > 0.0) { tw = step(0.35, fract(aSeed.w * 7.0 + uTime * (2.0 + aSeed.y * 5.0))) * 1.7; c = mix(vec3(1.0, 0.7, 0.28), c, 0.35) * exp(-uBurst * 0.55); }
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  float s = uSize * uPx / max(-mv.z, 1.0), px = max(s, 1.8);
  gl_PointSize = px;
  vC = c * tw * uFade * min(1.0, s * s / (px * px) + 0.25);
}`;
const FRAG = `precision highp float; varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - r, 0.0), 1.5); gl_FragColor = vec4(vC * a * 3.4, 0.0); }`;

export const droneCount = (q) => (q === 'low' ? 3000 : q === 'medium' ? 7000 : 12000);

export class Drones {
  // shapes: pictures in the order they are shown
  constructor(parent, n, shapes, size) {
    const g = this.geo = new THREE.BufferGeometry(), seed = new Float32Array(n * 4).map(() => Math.random());
    this.sets = shapes.map((s) => ({ p: new THREE.BufferAttribute(s.p, 3), n: new THREE.BufferAttribute(s.n, 3), c: new THREE.BufferAttribute(s.c, 3) }));
    g.setAttribute('position', this.sets[0].p);
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.u = { uTime: U.uTime, uMix: { value: 0 }, uTurnA: { value: 0 }, uTurnB: { value: 0 }, uPx: { value: 500 }, uSize: { value: size }, uBurst: { value: 0 }, uFade: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.mesh = new THREE.Points(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60;
    this.pair = -1;
    this.show(0, 0, 0, 0);
    parent.add(this.mesh);
  }

  // between picture i and i + 1, each turned on the spot
  show(i, mix, turnA, turnB) {
    if (i !== this.pair) {
      this.pair = i;
      const a = this.sets[i], b = this.sets[Math.min(i + 1, this.sets.length - 1)], g = this.geo;
      g.setAttribute('aA', a.p); g.setAttribute('aNA', a.n); g.setAttribute('aCA', a.c);
      g.setAttribute('aB', b.p); g.setAttribute('aNB', b.n); g.setAttribute('aCB', b.c);
    }
    this.u.uMix.value = mix; this.u.uTurnA.value = turnA; this.u.uTurnB.value = turnB;
  }

  // how many pixels one metre covers at one metre away
  lens(camera, height) { this.u.uPx.value = height / (2 * Math.tan((camera.fov * Math.PI) / 360)); }
}
