// Timing, sizes and helpers for the dunk. Units: metres at the giant's size.
import * as THREE from 'three';
import { DUNK_LIGHT, DUNK_LIT } from '../legend.js';

export const clamp01 = (x) => Math.min(1, Math.max(0, x));

export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const lerp = (a, b, t) => a + (b - a) * t;

export const rnd = (a, b) => a + Math.random() * (b - a);

export const JUMP = 2.35, CATCH = 2.85, SLAM = 4.45, LAND = 4.72, BLOW = 6.9;

export const RIM = new THREE.Vector3(0, 3.05, 0), RIM_R = 0.3, CAR = 0.36;

export const CRATER = [0.05, -0.25];

export const VERT = 'varying vec3 vW, vN, vP; varying vec2 vUv; void main() { vUv = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';

export const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };

export function litMat(col, { gloss = 0.4, emit = [0, 0, 0] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...DUNK_LIGHT, uCol: { value: new THREE.Color(...col) }, uEmit: { value: new THREE.Color(...emit) }, uGloss: { value: gloss } },
    vertexShader: `varying vec3 vW, vN; void main() { vec4 p = vec4(position, 1.0); vec3 n = normal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; varying vec3 vW, vN; uniform vec3 uCol, uEmit; uniform float uGloss; ${DUNK_LIT}
      void main() { gl_FragColor = vec4(dunkLight(uCol, normalize(vN), normalize(cameraPosition - vW), uGloss, 1.0) + uEmit, 1.0); }`,
  });
}
