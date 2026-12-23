// The painted, lit playing surface: values and shader code shared by floor, grass and ramps.
import * as THREE from 'three';
import { ARENA, S } from '../../config.js';

export const HX = ARENA.halfX * S, HZ = ARENA.halfZ * S, GW = ARENA.goalHalfW * S, GD = ARENA.goalDepth * S, RR = ARENA.rampR * S, CH = ARENA.chamfer * S;

export const MAX_OBJ = 9;

const blank = () => Array.from({ length: MAX_OBJ }, () => new THREE.Vector4(0, 0, 0, 0));

// shared by the pitch, the shells and the walls
export const FIELD_UNIFORMS = {
  uObj: { value: blank() }, // x, z, height above the ground, footprint radius (contact shadow)
  uObjDir: { value: blank() }, // facing x, z, half length, half width
  uGlow: { value: blank() }, // x, y, z, radius of moving lights
  uGlowCol: { value: Array.from({ length: MAX_OBJ }, () => new THREE.Vector3()) },
  uBlue: { value: new THREE.Color(0.02, 0.2, 1.0) },
  uOrange: { value: new THREE.Color(1.0, 0.2, 0.01) },
  uGoalFlash: { value: new THREE.Vector2(0, 0) },
  uIce: { value: 0 },
  uFloor: { value: 0 }, // see FLOOR in maps.js
};

export const FIELD_GLSL = /* glsl */ `
#define HX ${HX.toFixed(3)}
#define HZ ${HZ.toFixed(3)}
#define GW ${GW.toFixed(3)}
#define GD ${GD.toFixed(3)}
#define RR ${RR.toFixed(3)}
#define OCT ${(HX + HZ - CH).toFixed(3)}
uniform vec4 uObj[${MAX_OBJ}], uObjDir[${MAX_OBJ}], uGlow[${MAX_OBJ}];
uniform vec3 uGlowCol[${MAX_OBJ}];
uniform vec3 uBlue, uOrange;
uniform vec2 uGoalFlash;
uniform float uIce, uFloor;
uniform highp sampler2DShadow tShadow;
uniform mat4 uShadowMat;
uniform float uShadowOn;

// distance inside the octagonal wall line (positive = inside)
float wallDist(vec2 p) {
  p = abs(p);
  return min(min(HX - p.x, HZ - p.y), (OCT - p.x - p.y) * 0.70710678);
}
vec3 teamAt(float z) { return mix(uBlue, uOrange, smoothstep(-16.0, 16.0, z)); }

float sunShadow(vec3 w, float bias) {
  if (uShadowOn < 0.5) return 1.0;
  vec4 c = uShadowMat * vec4(w, 1.0);
  c.z -= bias;
  if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) return 1.0;
  vec2 px = vec2(1.0) / vec2(textureSize(tShadow, 0));
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0) * 0.9;
    s += texture(tShadow, vec3(c.xy + o * px, c.z));
  }
  return s * 0.25;
}
// soft dark patch right under cars and the ball
float contactAO(vec2 p) {
  float a = 1.0;
  for (int i = 0; i < ${MAX_OBJ}; i++) {
    vec4 o = uObj[i];
    if (o.w <= 0.0) continue;
    vec2 d = p - o.xy;
    if (dot(d, d) > 12.0) continue;
    vec4 k = uObjDir[i];
    vec2 q = vec2(abs(dot(d, k.xy)), abs(dot(d, vec2(-k.y, k.x))));
    float dist = length(max(q - k.zw, 0.0)) - min(0.25, min(k.z, k.w));
    float soft = 0.28 + o.z * 0.9;
    a *= 1.0 - 0.93 * o.w * exp(-o.z * 1.6) * (1.0 - smoothstep(-0.25, soft, dist));
  }
  return a;
}
// light thrown by boosting cars, the ball and explosions
vec3 movingLights(vec3 p, vec3 n) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_OBJ}; i++) {
    vec4 g = uGlow[i];
    if (g.w <= 0.0) continue;
    vec3 d = g.xyz - p;
    float r2 = dot(d, d);
    float f = max(0.0, 1.0 - r2 / (g.w * g.w));
    c += uGlowCol[i] * f * f / (1.0 + r2 * 0.6) * (0.25 + 0.75 * max(dot(n, d) / sqrt(r2 + 1e-3), 0.0));
  }
  return c;
}
// spill from the LED strips along the walls and from the goals
vec3 boardGlow(vec2 p) {
  float d = max(wallDist(p), 0.0);
  vec3 c = teamAt(p.y) * exp(-d * 0.42) * 0.5;
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1.0 : 1.0;
    vec2 q = vec2(max(abs(p.x) - GW, 0.0), p.y * s - HZ);
    float r = length(vec2(q.x, min(q.y, 0.0)));
    float fl = i == 0 ? uGoalFlash.x : uGoalFlash.y;
    c += (i == 0 ? uBlue : uOrange) * (exp(-r * 0.3) * 0.9 + fl * exp(-r * 0.05) * 5.0);
  }
  return c * (0.35 + 0.65 * uNight) * uLamps;
}

// ---- markings: distance to the nearest painted line, in metres
float boxLine(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return abs(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r); }
float lineDist(vec2 p) {
  vec2 a = abs(p);
  float d = abs(wallDist(p) - RR - 1.15);
  if (a.y > HZ - RR - 1.0 && a.x < GW) d = min(d, abs(a.y - HZ + 0.2)); // goal line
  d = min(d, a.y); // halfway
  d = min(d, abs(length(p) - 9.6));
  d = min(d, max(length(p) - 0.32, 0.0));
  vec2 g = vec2(p.x, a.y - (HZ - RR - 1.15));
  if (g.y < 0.5) {
    d = min(d, boxLine(g, vec2(16.5, 11.5), 1.5));
    d = min(d, boxLine(g, vec2(11.2, 4.6), 0.8));
    float arc = abs(length(g + vec2(0.0, 8.0)) - 7.0);
    if (g.y < -11.5) d = min(d, arc);
  }
  return d;
}
float lineMask(vec2 p, float halfW) {
  float d = lineDist(p);
  float w = max(fwidth(d), 1e-4);
  return (1.0 - smoothstep(halfW - w * 0.5, halfW + w * 0.75, d)) * clamp(halfW * 2.4 / w, 0.0, 1.0);
}
`;
