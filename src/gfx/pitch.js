// The playing surface: grass with mowing stripes, line markings drawn as distance fields,
// contact shadows, boost light spill, rain puddles, and an ice rink for Snow Day.
// Near the camera extra "shell" layers give the turf real blades with depth.
import * as THREE from 'three';
import { ARENA, S } from '../config.js';
import { wallOutline } from '../arena.js';
import { U } from './env.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';
import { SHADOW_UNIFORMS, REFLECT_UNIFORMS, LAYER } from './renderer.js';

const HX = ARENA.halfX * S, HZ = ARENA.halfZ * S, GW = ARENA.goalHalfW * S, GD = ARENA.goalDepth * S, RR = ARENA.rampR * S, CH = ARENA.chamfer * S;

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
};

// blade map: R = how tall the blade reaches at this texel (cones), G = tone, B = clump
function bladeTexture(N) {
  const px = new Uint8Array(N * N * 4);
  let s = 12345;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < N * N; i++) { px[i * 4] = 30; px[i * 4 + 1] = 90; px[i * 4 + 3] = 255; }
  const blades = Math.round(N * N * 0.021);
  for (let b = 0; b < blades; b++) {
    const cx = r() * N, cy = r() * N, rad = (2.0 + r() * 2.2) * (N / 512), top = 0.5 + r() * 0.5, tone = r();
    const R = Math.ceil(rad);
    const ang = r() * Math.PI, sx = Math.cos(ang), sy = Math.sin(ang); // blades are flat, not round
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const u = (x * sx + y * sy) / rad, v = (-x * sy + y * sx) / (rad * 0.5);
      const d = Math.sqrt(u * u + v * v);
      if (d >= 1) continue;
      const h = top * (1 - d * d * 0.85);
      const i = ((((cy + y) | 0) + N) % N) * N + ((((cx + x) | 0) + N) % N);
      if (h * 255 > px[i * 4]) { px[i * 4] = h * 255; px[i * 4 + 1] = tone * 255; }
    }
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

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
uniform float uIce;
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
    if (dot(d, d) > 9.0) continue;
    vec4 k = uObjDir[i];
    vec2 q = vec2(abs(dot(d, k.xy)), abs(dot(d, vec2(-k.y, k.x))));
    float dist = length(max(q - k.zw, 0.0)) - min(0.25, min(k.z, k.w));
    float soft = 0.28 + o.z * 0.9;
    a *= 1.0 - 0.82 * o.w * exp(-o.z * 1.6) * (1.0 - smoothstep(-0.25, soft, dist));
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

const GRASS = /* glsl */ `
uniform sampler2D tBlade;
uniform float uDetail;
#define TILE 0.85
// which way the mower leaned the blades: alternate bands along the pitch, plus a cross pattern
vec2 mowLean(vec2 p, out float band) {
  float b = sin(p.y * 3.14159 / 5.4);
  band = smoothstep(-0.12, 0.12, b) * 2.0 - 1.0;
  return vec2(band, 0.25 * band);
}
// colour of turf at blade height h (0 root .. 1 tip); V points from the eye to the surface
vec3 grassColor(vec2 p, float h, float tone, vec3 V, float shadow, float ao, out float shine) {
  float band;
  vec2 lean = mowLean(p, band);
  float macro = vnoise(p * 0.16) * 0.6 + vnoise(p * 0.9 + 9.0) * 0.4;
  float wear = smoothstep(0.62, 0.9, vnoise(p * 0.55 + 31.0)) * smoothstep(9.0, 1.0, length(vec2(p.x * 0.45, abs(p.y) - HZ + 4.0)));
  vec3 root = vec3(0.012, 0.03, 0.006);
  vec3 tip = mix(vec3(0.045, 0.175, 0.022), vec3(0.115, 0.24, 0.035), tone * 0.7 + macro * 0.3);
  vec3 alb = mix(root, tip, h * h * 0.55 + h * 0.45);
  alb = mix(alb, vec3(0.11, 0.085, 0.045) * (0.4 + 0.6 * h), wear * 0.55);
  // blades leaning away look lighter than blades leaning toward you
  float vl = dot(normalize(V.xz + 1e-4), lean);
  alb *= 1.0 + 0.2 * vl * clamp(1.0 - abs(V.y), 0.0, 1.0) + 0.05 * band;
  alb *= 0.86 + 0.28 * macro;
  float ln = lineMask(p, 0.062);
  alb = mix(alb, vec3(0.78, 0.8, 0.78) * (0.32 + 0.68 * h), ln * 0.94);
  vec3 N = normalize(vec3(lean.x * 0.28 + (tone - 0.5) * 0.5, 1.0, lean.y * 0.28 + fract(tone * 7.7) * 0.4 - 0.2));
  float nl = max(dot(N, uLightDir), 0.0);
  // sunlight passing through the blades when you look toward the sun
  float through = pow(max(dot(V, uLightDir), 0.0), 2.5) * (0.15 + 0.85 * h);
  vec3 light = uSun * vec3(0.86, 1.0, 1.0) * shadow * (nl * 0.95 + 0.12 * h) + ambient(vec3(0.0, 1.0, 0.0)) * vec3(0.95, 1.1, 0.85) * 1.25;
  vec3 c = alb * light * ao;
  c += alb * vec3(0.95, 1.5, 0.5) * uSun * through * shadow * ao * 1.1 * (1.0 - ln);
  shine = h;
  return c;
}
`;

const FLOOR_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW;
uniform sampler2D tReflect;
uniform mat4 uReflectMat;
uniform float uReflectOn;
${NOISE}
${ATMOS}
${FIELD_GLSL}
${GRASS}
vec3 mirrorSample(vec2 off, float blur) {
  vec4 q = uReflectMat * vec4(vW, 1.0);
  vec2 uv = q.xy / q.w + off;
  float j = hash12(gl_FragCoord.xy) - 0.5;
  vec3 s = vec3(0.0); float ws = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = (float(i) - 2.5 + j) / 3.0;
    float w = 1.0 - abs(k) * 0.6;
    s += min(texture2D(tReflect, clamp(uv + vec2(k * blur * 0.12, k * blur), 0.002, 0.998)).rgb, vec3(14.0)) * w;
    ws += w;
  }
  return s / ws;
}
float ripples(vec2 p, out vec2 g) {
  g = vec2(0.0);
  float a = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (1.6 + float(k) * 0.9) + float(k) * 13.7;
    vec2 id = floor(q), f = fract(q) - 0.5;
    vec2 r = hash22(id);
    float t = fract(uTime * (1.1 + r.x * 0.7) + r.y);
    vec2 d = f - (r - 0.5) * 0.45;
    float l = length(d);
    float w = sin((l - t * 0.5) * 42.0) * smoothstep(0.07, 0.0, abs(l - t * 0.5)) * (1.0 - t);
    g += d / max(l, 1e-3) * w;
    a += abs(w);
  }
  return a;
}
void main() {
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  vec2 p = vW.xz;
  float shadow = sunShadow(vW, 0.0006);
  float ao = contactAO(p);
  vec3 col;
  float cosT = clamp(-V.y, 0.0, 1.0);
  float inGoal = smoothstep(HZ - 0.1, HZ + 0.6, abs(p.y));
  vec3 spill = boardGlow(p) + movingLights(vW, vec3(0.0, 1.0, 0.0));
  if (uIce > 0.5) {
    // ice rink: pale blue sheet, skate scratches, frost and painted hockey lines under the surface
    float scr = 0.0;
    for (int k = 0; k < 3; k++) {
      float a = float(k) * 1.1 + 0.4;
      vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
      float n = vnoise(vec2(q.x * 0.35 + float(k) * 9.0, q.y * 9.0));
      scr += smoothstep(0.74, 0.8, n) * (1.0 - smoothstep(0.8, 0.88, n));
    }
    scr *= smoothstep(45.0, 6.0, dist);
    float frost = fbm(p * 0.7);
    vec3 alb = mix(vec3(0.42, 0.58, 0.72), vec3(0.72, 0.82, 0.9), frost) + scr * 0.12;
    float ln = lineMask(p, 0.09);
    vec3 lc = abs(p.y) < 0.4 || length(p) < 10.0 ? vec3(0.62, 0.03, 0.05) : teamAt(p.y) * 0.5 + 0.02;
    alb = mix(alb, lc, ln * 0.88);
    float band = smoothstep(0.5, 0.42, abs(abs(p.y) - 17.0));
    alb = mix(alb, teamAt(p.y) * 0.55 + 0.02, band * 0.8);
    vec3 light = uSun * shadow * max(uLightDir.y, 0.0) * 0.8 + ambient(vec3(0.0, 1.0, 0.0));
    col = alb * light * ao * 0.62 + alb * spill;
    float F = 0.06 + 0.94 * pow(1.0 - cosT, 4.0);
    vec2 n = (vec2(vnoise(p * 1.7), vnoise(p * 1.7 + 40.0)) - 0.5) * 0.006 + scr * 0.006;
    vec3 R = reflect(V, vec3(0.0, 1.0, 0.0));
    vec3 rf = uReflectOn > 0.5 ? mirrorSample(n, 0.012 + 0.03 * frost) : skyBase(normalize(R + vec3(0.0, 0.05, 0.0))) * 0.6;
    col = mix(col, rf, F * 0.62 * (0.7 + 0.3 * ao));
    vec3 H = normalize(uLightDir - V);
    col += uSun * pow(max(H.y, 0.0), 420.0) * 3.0 * shadow * (1.0 - scr);
  } else {
    vec2 uv = p / TILE;
    vec4 b = texture2D(tBlade, uv);
    vec4 b2 = texture2D(tBlade, uv * 0.31 + 0.37);
    float far = smoothstep(4.0, 18.0, dist);
    float h = mix(clamp(b.r * 1.15, 0.0, 1.0), 0.62 + (b2.r - 0.45) * 0.25, far);
    float tone = mix(b.g, 0.45 + (b2.g - 0.45) * 0.5, far);
    // the shells draw the blades close to the camera; darken the ground between them
    float under = uDetail > 0.5 ? smoothstep(8.0, 3.0, dist) : 0.0;
    h *= 1.0 - 0.45 * under;
    float shine;
    col = grassColor(p, h, tone, V, shadow, ao, shine);
    col += spill * vec3(0.16, 0.2, 0.12) * (0.4 + h) ;
    // grazing sheen: blade tips catch the sky
    float gr = pow(1.0 - cosT, 5.0);
    col += (skyBase(normalize(vec3(V.x, 0.18, V.z))) * 0.05 + uSun * 0.02 * shadow * pow(max(dot(normalize(V.xz), normalize(uLightDir.xz)), 0.0), 3.0)) * gr * h;
    if (uWet > 0.01) {
      float puddle = smoothstep(0.52, 0.66, fbm(p * 0.21 + 3.0)) * uWet;
      col *= mix(1.0, 0.6, uWet * 0.8);
      vec2 g = vec2(0.0);
      if (dist < 34.0) ripples(p, g);
      g *= smoothstep(34.0, 12.0, dist);
      vec2 n = (b.gr - 0.45) * mix(0.03, 0.002, puddle) + g * 0.012 * puddle;
      vec3 R = reflect(V, vec3(0.0, 1.0, 0.0));
      vec3 rf = uReflectOn > 0.5 ? mirrorSample(n, mix(0.09, 0.012, puddle)) : skyBase(normalize(R + vec3(n.x, 0.06, n.y))) * 0.8;
      float F = mix(0.02, 0.08, puddle) + mix(0.3, 0.86, puddle) * pow(1.0 - cosT, 4.0);
      col = mix(col, rf, clamp(F * uWet, 0.0, 1.0));
    }
    if (uSnow > 0.01) {
      float sn = smoothstep(0.32, 0.72, fbm(p * 0.8) + 0.15) * uSnow * (1.0 - lineMask(p, 0.1) * 0.5);
      vec3 sc = vec3(0.78, 0.84, 0.95) * (uSun * shadow * uLightDir.y + ambient(vec3(0.0, 1.0, 0.0))) * ao;
      col = mix(col, sc, sn * 0.62);
    }
  }
  col = mix(col, col * 0.55 + teamAt(p.y) * 0.02, inGoal * 0.6);
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

const VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const SHELL_VERT = /* glsl */ `
attribute float aLayer;
varying vec3 vW;
varying float vH, vFade;
uniform float uShellR, uShellH;
void main() {
  vec3 c = vec3(cameraPosition.x, 0.0, cameraPosition.z);
  vec3 f = normalize(vec3(-viewMatrix[0][2], 0.0, -viewMatrix[2][2]) + 1e-5);
  c += f * uShellR * 0.62; // centre the patch in front of the camera
  vec3 w = c + vec3(position.x, 0.0, position.z) * uShellR;
  vH = aLayer;
  vFade = 1.0;
  w.y = aLayer * uShellH;
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const SHELL_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW;
varying float vH, vFade;
uniform float uShellR, uShellH;
${NOISE}
${ATMOS}
${FIELD_GLSL}
${GRASS}
void main() {
  vec2 p = vW.xz;
  if (wallDist(p) < RR + 0.02 && !(abs(p.x) < GW - 0.05 && abs(p.y) < HZ + GD - 0.1)) discard;
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  float band;
  vec2 lean = mowLean(p, band);
  float wind = vnoise(p * 0.5 + uTime * vec2(0.9, 0.5)) - 0.4;
  vec2 bend = lean * 0.016 + vec2(0.7, 0.4) * wind * 0.012;
  // cars press the blades down as they roll over them
  float press = 0.0;
  for (int i = 0; i < ${MAX_OBJ}; i++) {
    vec4 o = uObj[i];
    if (o.w <= 0.0 || o.z > 0.25) continue;
    vec4 k = uObjDir[i];
    vec2 d = p - o.xy;
    vec2 q = vec2(abs(dot(d, k.xy)), abs(dot(d, vec2(-k.y, k.x))));
    press = max(press, 1.0 - smoothstep(-0.1, 0.12, length(max(q - k.zw * 0.92, 0.0)) - 0.02));
  }
  vec4 b = texture2D(tBlade, (p - bend * vH * vH * 1.6) / TILE);
  float edge = smoothstep(uShellR * 1.62, uShellR * 0.75, dist);
  float squash = edge * (1.0 - press * 0.75);
  if (b.r * 1.12 * squash < vH) discard;
  float hr = clamp(vH / max(squash, 0.05), 0.0, 1.0); // height along the blade, however short it is here
  vec3 V = toP / dist;
  float shine;
  float shadow = sunShadow(vW, 0.0004);
  float ao = contactAO(p);
  // toward the rim the shells take on the look of the plain ground so no seam shows
  float in_ = smoothstep(0.0, 0.85, edge);
  vec3 col = grassColor(p, mix(0.62, 0.52 + 0.5 * hr, in_), mix(0.45, b.g, 0.3 + 0.7 * in_), V, shadow, ao * mix(1.0, mix(0.62, 1.22, hr), in_), shine);
  col += (boardGlow(p) + movingLights(vW, vec3(0.0, 1.0, 0.0))) * vec3(0.16, 0.2, 0.12) * (0.4 + hr);
  if (uWet > 0.01) {
    col *= mix(1.0, 0.62, uWet * 0.8);
    vec3 H = normalize(uLightDir - V);
    col += (uSun + 0.4 * uAmbUp) * pow(max(H.y, 0.0), 30.0) * 0.12 * uWet * vH;
  }
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

// flat part of the floor: the octagon inside the ramps plus both goal boxes
function floorGeometry() {
  const pts = wallOutline(200, 6);
  const pos = [], idx = [];
  const ring = pts.map((p) => [(p.x + p.nx * ARENA.rampR) * S, (p.z + p.nz * ARENA.rampR) * S]);
  pos.push(0, 0, 0);
  for (const [x, z] of ring) pos.push(x, 0, z);
  for (let i = 0; i < ring.length; i++) idx.push(0, 1 + ((i + 1) % ring.length), 1 + i);
  for (const s of [-1, 1]) {
    const o = pos.length / 3;
    pos.push(-GW, 0, s * (HZ - RR), GW, 0, s * (HZ - RR), GW, 0, s * (HZ + GD), -GW, 0, s * (HZ + GD));
    if (s > 0) idx.push(o, o + 2, o + 1, o, o + 3, o + 2); else idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // make sure every triangle faces up
  const a = g.index.array, P = g.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) {
    const [A, B, C] = [a[i] * 3, a[i + 1] * 3, a[i + 2] * 3];
    const ny = (P[B + 2] - P[A + 2]) * (P[C] - P[A]) - (P[B] - P[A]) * (P[C + 2] - P[A + 2]);
    if (ny < 0) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  }
  g.computeBoundingSphere();
  return g;
}

export class Pitch {
  constructor(quality) {
    this.group = new THREE.Group();
    this.blade = bladeTexture(quality === 'low' ? 256 : 512);
    const shells = quality === 'high' ? 14 : quality === 'medium' ? 9 : 0;
    this.shells = shells;
    const common = { ...LIGHT_UNIFORMS, ...SHADOW_UNIFORMS, ...FIELD_UNIFORMS, tBlade: { value: this.blade }, uDetail: { value: shells ? 1 : 0 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FLOOR_FRAG, uniforms: { ...common, ...REFLECT_UNIFORMS } });
    this.floor = new THREE.Mesh(floorGeometry(), this.mat);
    this.group.add(this.floor);
    if (shells) {
      // stacked discs, top layer first so the lower ones are mostly hidden by depth
      const seg = 40, pos = [], lay = [], idx = [];
      for (let k = shells - 1; k >= 0; k--) {
        const o = pos.length / 3;
        pos.push(0, 0, 0); lay.push((k + 1) / shells);
        for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a), 0, Math.sin(a)); lay.push((k + 1) / shells); }
        for (let i = 0; i < seg; i++) idx.push(o, o + 1 + ((i + 1) % seg), o + 1 + i);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aLayer', new THREE.Float32BufferAttribute(lay, 1));
      g.setIndex(idx);
      this.shellMat = new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, uniforms: { ...common, uShellR: { value: quality === 'high' ? 9 : 7 }, uShellH: { value: 0.052 } } });
      this.shell = new THREE.Mesh(g, this.shellMat);
      this.shell.frustumCulled = false;
      this.shell.renderOrder = -1; // before the floor so it hides behind the blades
      this.group.add(this.shell);
    }
    void LAYER;
  }

  setIce(on) {
    FIELD_UNIFORMS.uIce.value = on ? 1 : 0;
    if (this.shell) this.shell.visible = !on;
  }

  dispose() {
    this.floor.geometry.dispose();
    this.mat.dispose();
    this.blade.dispose();
    if (this.shell) { this.shell.geometry.dispose(); this.shellMat.dispose(); }
  }
}

export { U };
