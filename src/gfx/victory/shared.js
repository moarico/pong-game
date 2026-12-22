// Numbers, easing and materials shared by the parts of the finale.
import * as THREE from 'three';
import { ARENA } from '../../config.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from '../glsl.js';

export const { halfZ: HZ, goalDepth: GD, goalH: GH, goalHalfW: GW } = ARENA;

export const clamp01 = (x) => Math.min(1, Math.max(0, x));

export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);

export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function easeOutBounce(x) {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}

// sky road control points in uu for the goal at +z (z is mirrored for the other end)
export const ROAD = [
  [0, 0, HZ + GD + GH], [0, 0, 7150], [0, 200, 7800], [0, 700, 8600], [0, 1400, 9500], [0, 2200, 10500], [0, 3100, 11600],
  [300, 4100, 12800], [1300, 5200, 14200], [2600, 6400, 15800], [3500, 7700, 17700], [3500, 9100, 19800], [2400, 10500, 21900],
  [600, 11900, 24000], [-1200, 13300, 26200], [-2200, 14700, 28500], [-1800, 16100, 30900], [-600, 17400, 33300], [0, 18600, 35800],
];

export const BH_POS = [0, 16600, 44000];

export const BH_R0 = 2600; // horizon radius before the car falls in (uu)

export const BH_R1 = 10500; // after

export const ROAD_W = 300;

export const START_Z = 1300;

export const V_MAX = 11000;

export const ACCEL = 5000;

export const T_DRIVE = 3.3;

// Sunlit surface for the road and the debris. Road pieces only exist up to the reveal
// distance, and glow where they are being built.
export function litMaterial({ map = null, glow = null, color = 0xffffff, emit = 0, reveal = null, revealCol = null, gloss = 0 }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: { ...(map ? { MAP: '' } : {}), ...(reveal ? { REVEAL: '' } : {}) },
    uniforms: { ...LIGHT_UNIFORMS, tMap: { value: map }, tGlow: { value: glow }, uCol: { value: new THREE.Color(color) }, uEmit: { value: new THREE.Color(emit) }, uReveal: reveal || { value: 0 }, uRevealCol: revealCol || { value: new THREE.Color() }, uGloss: { value: gloss } },
    vertexShader: `attribute float aS; varying vec3 vW, vN, vC; varying vec2 vUv; varying float vS;
      void main() {
        vUv = uv; vS = aS; vC = vec3(1.0); vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `precision highp float; varying vec3 vW, vN, vC; varying vec2 vUv; varying float vS;
      uniform sampler2D tMap, tGlow; uniform vec3 uCol, uEmit, uRevealCol; uniform float uReveal, uGloss;
      ${NOISE}
      ${ATMOS}
      void main() {
        vec3 N = normalize(vN), V = normalize(vW - cameraPosition), c = uCol * vC, e = uEmit;
        if (!gl_FrontFacing) N = -N;
        #ifdef MAP
          c *= pow(texture2D(tMap, vUv).rgb, vec3(2.2)); e *= texture2D(tGlow, vUv).rgb;
        #endif
        #ifdef REVEAL
          if (vS > uReveal) discard;
          e += uRevealCol * (1.0 - smoothstep(0.0, 1400.0, uReveal - vS)) * 3.0;
        #endif
        vec3 o = c * (ambient(N) + uSun * max(dot(N, uLightDir), 0.0));
        o += uGloss * (ambient(reflect(V, N)) * (0.06 + 0.9 * pow(1.0 - abs(dot(N, V)), 5.0)) + uSun * pow(max(dot(reflect(V, N), uLightDir), 0.0), 60.0) * 0.6);
        gl_FragColor = vec4(applyHaze(o + e, vW - cameraPosition), 1.0);
      }`,
  });
}
