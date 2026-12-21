// Shared GLSL: noise, atmosphere and the simple sun + sky lighting used by the scenery.
import { U } from './env.js';

export const NOISE = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + 7.1; a *= 0.5; }
  return s;
}
`;

// uniforms every lit material needs
export const LIGHT_UNIFORMS = {
  uTime: U.uTime, uSunDir: U.uSunDir, uLightDir: U.uLightDir, uSun: U.uSun, uAmbUp: U.uAmbUp, uAmbDown: U.uAmbDown, uAmbSun: U.uAmbSun,
  uHazeSun: U.uHazeSun, uHazeAway: U.uHazeAway, uSkyMid: U.uSkyMid, uSkyTop: U.uSkyTop, uSunGlow: U.uSunGlow,
  uFog: U.uFog, uNight: U.uNight, uLamps: U.uLamps, uWet: U.uWet, uSnow: U.uSnow, uFlash: U.uFlash,
};

export const ATMOS = /* glsl */ `
uniform vec3 uSunDir, uLightDir, uSun, uAmbUp, uAmbDown, uAmbSun, uHazeSun, uHazeAway, uSkyMid, uSkyTop, uSunGlow;
uniform float uTime, uFog, uNight, uLamps, uWet, uSnow, uFlash;

// colour of the air near the horizon in direction d
vec3 hazeColor(vec3 d) {
  vec2 a = normalize(d.xz + 1e-5), s = normalize(uSunDir.xz);
  float t = dot(a, s) * 0.5 + 0.5;
  float sd = max(dot(d, uSunDir), 0.0);
  return mix(uHazeAway, uHazeSun, t * t * t) + uSunGlow * (pow(sd, 10.0) * 0.35 + pow(sd, 90.0) * 0.5);
}
// cloudless sky gradient
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(hazeColor(d), uSkyMid + uSunGlow * 0.12 * pow(max(dot(d, uSunDir), 0.0), 3.0), smoothstep(0.0, 0.34, h));
  return mix(c, uSkyTop, smoothstep(0.12, 0.85, h));
}
vec3 applyHaze(vec3 col, vec3 toPoint) {
  float dist = length(toPoint);
  vec3 d = toPoint / max(dist, 1e-3);
  float f = 1.0 - exp(-dist * uFog * mix(1.6, 0.7, clamp(d.y * 4.0, 0.0, 1.0)));
  return mix(col, hazeColor(vec3(d.x, max(d.y, 0.0), d.z)), f) + vec3(0.6, 0.7, 1.0) * uFlash * 0.12 * f;
}
// sky + bounce light on a surface facing n
vec3 ambient(vec3 n) {
  float up = n.y * 0.5 + 0.5;
  float side = max(dot(n, normalize(vec3(uSunDir.x, 0.12, uSunDir.z))), 0.0);
  return mix(uAmbDown, uAmbUp, up) + uAmbSun * side * side * 0.6 + vec3(0.7, 0.8, 1.1) * uFlash * up * 1.6;
}
`;
