// Shaders for the turf: the floor and the layers of grass blades above it.
import { NOISE, ATMOS } from '../glsl.js';
import { MAX_OBJ, FIELD_GLSL } from './field.js';
import { FLOORS } from './floors.js';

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
  vec3 tip = mix(vec3(0.052, 0.14, 0.028), vec3(0.118, 0.198, 0.05), tone * 0.7 + macro * 0.3);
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

export const FLOOR_FRAG = /* glsl */ `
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
${FLOORS}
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
  } else if (uFloor > 2.5) col = sandFloor(p, V, cosT, shadow, ao, spill, dist);
  else if (uFloor > 1.5) col = neonFloor(p, V, cosT, ao, spill, dist);
  else if (uFloor > 0.5) col = woodFloor(p, V, cosT, shadow, ao, spill);
  else {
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

export const VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const SHELL_VERT = /* glsl */ `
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

export const SHELL_FRAG = /* glsl */ `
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
