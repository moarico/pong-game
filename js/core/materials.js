// Makes materials from the shaders, and holds the values they all share.
import * as THREE from 'three';
import { COMMON, VERT, LIGHT, FEND, DFRAG } from './shaders/common.js';
import { FRAG } from './shaders/surfaces.js';

export const V3 = THREE.Vector3;

export const G = {
  uTime: { value: 0 },
  uSun: { value: new V3(0.74, 0.47, 0.48).normalize() },
  uSunC: { value: new V3(6.6, 3.75, 1.65) },
  uSkyC: { value: new V3(0.72, 0.79, 0.95) },
  uGndC: { value: new V3(0.42, 0.33, 0.27) },
  uHazeC: { value: new V3(0.95, 0.60, 0.58) },
  uZenC: { value: new V3(0.05, 0.07, 0.46) },
  uFog: { value: new THREE.Vector4(0.00060, 0.012, 40, 0.80) }, uSky: { value: null }, uNoise: { value: null },
  uMN: { value: new THREE.Matrix4() }, uMS: { value: new THREE.Matrix4() },
  uSN: { value: null }, uSS: { value: null },
  uShP: { value: new THREE.Vector4(1 / 2048, 1 / 4096, 1, 1) },
  uStorm: { value: new THREE.Vector4(0, 0, 9999, 0) },
  uPL: { value: [new THREE.Vector4(0, -99, 0, 0.01), new THREE.Vector4(0, -99, 0, 0.01), new THREE.Vector4(0, -99, 0, 0.01), new THREE.Vector4(0, -99, 0, 0.01)] },
  uPC: { value: [new V3(), new V3(), new V3(), new V3()] },
  uSD: { value: null }, uRF: { value: null }, uRM: { value: new THREE.Matrix4() }, uRK: { value: 0 }, // sun depth, water reflection, its projection and strength
  uCut: { value: new THREE.Vector4(0, 0, 0, 0) },
};

export const matPool = [], pool = matPool;
export const gfxState = { direct: false, fx: 1 };

// kind: a key of FRAG. defs: vertex/fragment switches. Returns the material and (lazily) its shadow twin.
export function material(kind, defs = {}, uniforms = {}, extra = {}) {
  const defines = { ...defs };
  if (kind === 'prop') { defines.ACOL = 1; defines.HASUV = 1; if (!defs.MERGED) defines.TINT = 1; defines.PRIM = defs.PRIM ?? '.35'; }
  if (kind === 'char') { defines.SKIN = 1; defines.HASUV = 1; }
  if (kind === 'nature') { defines.ACOL = 1; defines.HASUV = 1; defines.FASTSH = 1; }
  if (kind === 'build' || kind === 'pane') { defines.ACOL = 1; defines.ARRAYUV = 1; }
  if (kind === 'car' || kind === 'gear') { defines.ACOL = 1; defines.HASUV = 1; if (!defs.MERGED) defines.TINT = 1; }
  if (kind === 'road') { defines.ACOL = 1; defines.ARRAYUV = 1; }
  const m = new THREE.ShaderMaterial({
    defines, uniforms: { ...G, ...uniforms }, vertexShader: COMMON + VERT,
    fragmentShader: COMMON + 'varying vec3 vW, vN; varying vec4 vC; varying vec3 vU;\n' + LIGHT + FEND + FRAG[kind], ...extra,
  });
  m.kind = kind;
  if (gfxState.direct) m.defines.DIRECT = 1;
  m.defines.FX = gfxState.fx;
  pool.push(m);
  return m;
}

export function depthMaterial(kind, defs = {}, uniforms = {}, extra = {}) {
  const defines = { ...defs, DEPTH: 1 };
  if (kind === 'char') { defines.SKIN = 1; }
  if (kind === 'nature') { defines.ACOL = 1; defines.HASUV = 1; defines.CUTOUT = 1; }
  if (defs.GROW) defines.TINT = 1;
  return new THREE.ShaderMaterial({ defines, uniforms: { ...G, ...uniforms }, vertexShader: COMMON + VERT, fragmentShader: 'precision highp float; precision highp sampler2DArray; varying vec3 vW, vN; varying vec4 vC; varying vec3 vU;\n' + DFRAG, ...extra });
}

export function custom(vertexShader, fragmentShader, uniforms = {}, extra = {}) {
  const m = new THREE.ShaderMaterial({ uniforms: { ...G, ...uniforms }, vertexShader: COMMON + vertexShader, fragmentShader: COMMON + LIGHT + FEND + fragmentShader, ...extra });
  if (gfxState.direct) m.defines.DIRECT = 1;
  m.defines.FX = gfxState.fx;
  pool.push(m);
  return m;
}
