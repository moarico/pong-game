// Shaders for the ramp walls, advert boards, glass, nets, flags and boost pads.
import { NOISE, ATMOS } from '../glsl.js';
import { FIELD_GLSL, MAX_OBJ } from '../pitch.js';

export const HEX_GLSL = /* glsl */ `
// distance to the nearest hexagon edge (cells about one unit across)
float hexEdge(vec2 p, out vec2 id) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  bool a = dot(h.xy, h.xy) < dot(h.zw, h.zw);
  vec2 q = abs(a ? h.xy : h.zw);
  id = a ? c.xy : c.zw + 0.5;
  return 0.5 - max(dot(q, s * 0.5), q.x);
}`;

export const WALL_VERT = /* glsl */ `
varying vec3 vW, vN; varying vec2 vUv;
void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

// ---------------------------------------------------------------- ramp
export const RAMP_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN; varying vec2 vUv;
${NOISE}
${ATMOS}
${FIELD_GLSL}
${HEX_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  vec3 team = teamAt(vW.z);
  vec2 q = vec2(vUv.x, vUv.y * 4.4);
  vec2 id;
  float e = hexEdge(q * 1.45, id);
  float w = fwidth(q.y) * 1.45 + fwidth(q.x) * 0.7;
  float line = 1.0 - smoothstep(0.02, 0.02 + w * 1.4, e);
  line *= clamp(1.0 - w * 1.8, 0.0, 1.0);
  float cell = hash12(id);
  vec3 alb = vec3(0.028, 0.032, 0.042) * (0.75 + 0.5 * cell);
  float gloss = 0.45 + 0.35 * cell;
  // light runs along the panels toward the goals
  float flow = smoothstep(0.75, 1.0, fract(abs(vW.z) * 0.045 - uTime * 0.16 + cell * 0.05)) ;
  vec3 em = team * line * (0.05 + 0.5 * flow) * smoothstep(0.02, 0.2, vUv.y);
  // two LED tubes: at the foot of the ramp and under the boards
  float dv = fwidth(vUv.y);
  float foot = 1.0 - smoothstep(0.016, 0.016 + dv * 1.5, abs(vUv.y - 0.028));
  float top = 1.0 - smoothstep(0.012, 0.012 + dv * 1.5, abs(vUv.y - 0.978));
  em += (team * 3.4 + 0.05) * foot * clamp(0.05 / max(dv, 0.02), 0.35, 1.0) + (team * 2.4 + 0.04) * top;
  vec3 halo = team * (exp(-abs(vUv.y - 0.028) * 15.0) * 0.32 + exp(-abs(vUv.y - 0.978) * 13.0) * 0.26);
  float seam = smoothstep(0.985, 1.0, abs(fract(vUv.x / 5.12) * 2.0 - 1.0));
  alb *= 1.0 - seam * 0.7;
  float sh = sunShadow(vW + N * 0.05, 0.0008);
  vec3 light = uSun * max(dot(N, uLightDir), 0.0) * sh + ambient(N) + movingLights(vW, N) * 3.0;
  vec3 col = alb * light + halo * (0.12 + alb * 6.0);
  vec3 R = reflect(V, N);
  float F = 0.05 + 0.95 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  col = mix(col, skyBase(normalize(vec3(R.x, abs(R.y) + 0.05, R.z))) * 0.75, F * gloss * (1.0 - line));
  vec3 Hh = normalize(uLightDir - V);
  col += uSun * pow(max(dot(N, Hh), 0.0), 90.0) * 0.5 * gloss * sh;
  for (int i = 0; i < ${MAX_OBJ}; i++) if (uGlow[i].w > 0.0) {
    vec3 L = normalize(uGlow[i].xyz - vW);
    float r = length(uGlow[i].xyz - vW);
    col += uGlowCol[i] * pow(max(dot(N, normalize(L - V)), 0.0), 50.0) * 1.5 / (1.0 + r * r * 0.12);
  }
  col += em * mix(1.0, uLamps, 0.5);
  if (uSnow > 0.01) col = mix(col, vec3(0.75, 0.82, 0.95) * light * 0.8, uSnow * smoothstep(0.35, 0.0, vUv.y) * fbm(vW.xz * 1.1) * 0.8);
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

// ---------------------------------------------------------------- LED boards
export const BOARD_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN; varying vec2 vUv;
uniform sampler2D tAds;
uniform float uGoalMix, uScroll, uMetres, uGain, uFlip;
uniform vec3 uGoalCol;
${NOISE}
${ATMOS}
void main() {
  float u = vUv.x / uMetres * uFlip;
  float v = vUv.y;
  vec3 ad = texture2D(tAds, vec2(u + uScroll, 0.5 + v * 0.5)).rgb;
  float gt = texture2D(tAds, vec2(u + uTime * 0.09, v * 0.5)).r;
  float pulse = 0.55 + 0.45 * sin(uTime * 9.0 - vUv.x * 0.25);
  vec3 goal = mix(uGoalCol * 0.55 * pulse, vec3(1.0), gt);
  vec3 c = mix(ad, goal, uGoalMix);
  // LED dots close up
  vec2 d = vec2(vUv.x, vW.y) * 26.0;
  float f = max(fwidth(d.x), fwidth(d.y));
  float dot0 = smoothstep(0.52, 0.25, length(fract(d) - 0.5));
  c *= mix(dot0 * 1.9, 1.0, smoothstep(0.18, 0.55, f));
  c *= smoothstep(0.0, 0.03, v) * smoothstep(1.0, 0.97, v);
  vec3 toP = vW - cameraPosition;
  vec3 N = normalize(vN);
  vec3 V = normalize(toP);
  vec3 R = reflect(V, N);
  float F = 0.04 + 0.5 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  vec3 col = c * uGain * uLamps + skyBase(normalize(vec3(R.x, abs(R.y), R.z))) * F * 0.5;
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

// ---------------------------------------------------------------- glass
export const GLASS_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN; varying vec2 vUv;
uniform vec4 uTouch[${MAX_OBJ}];
uniform float uGoalGlow;
${ATMOS}
${HEX_GLSL}
uniform vec3 uBlue, uOrange;
void main() {
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  vec3 team = mix(uBlue, uOrange, smoothstep(-16.0, 16.0, vW.z));
  float touch = 0.0;
  for (int i = 0; i < ${MAX_OBJ}; i++) {
    if (uTouch[i].w <= 0.0) continue;
    float r = length(vW - uTouch[i].xyz);
    touch += uTouch[i].w * smoothstep(5.2, 0.4, r);
  }
  vec2 q = vec2(vUv.x, abs(vN.y) > 0.8 ? vW.z + vW.x * 0.3 : vW.y);
  vec2 id;
  float e = hexEdge(q * 0.62, id);
  float w = fwidth(q.x) * 0.62 + fwidth(q.y) * 0.62;
  float line = (1.0 - smoothstep(0.012, 0.012 + w, e)) * clamp(1.0 - w * 1.4, 0.0, 1.0);
  float fres = pow(1.0 - abs(dot(V, normalize(vN))), 4.0);
  // thin frames every ten metres
  float fr = abs(fract(vUv.x / 10.24 + 0.5) - 0.5) * 10.24;
  float fw = fwidth(vUv.x);
  float frame = (1.0 - smoothstep(0.03, 0.03 + fw, fr)) * clamp(0.06 / max(fw, 1e-3), 0.0, 1.0);
  vec3 c = team * line * (0.035 + touch * 3.4) + team * touch * 0.12;
  c += (team * 0.35 + 0.12) * frame * 0.28 * step(abs(vN.y), 0.8);
  c += (uHazeAway * 0.35 + team * 0.05) * fres * 0.16;
  c += team * uGoalGlow * line * 0.25;
  c *= smoothstep(1.2, 4.0, dist);
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------------------------------------------------------------- goal net
export const NET_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN; varying vec2 vUv;
uniform vec3 uTeam; uniform float uFlashG;
uniform vec4 uTouch[${MAX_OBJ}];
${ATMOS}
${HEX_GLSL}
void main() {
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec2 id;
  float e = hexEdge(vUv * 2.1, id);
  float w = (fwidth(vUv.x) + fwidth(vUv.y)) * 2.1;
  float line = 1.0 - smoothstep(0.045, 0.045 + w, e);
  float vis = clamp(1.3 - w * 0.9, 0.35, 1.0);
  line = mix(0.22, line, clamp(1.4 - w, 0.0, 1.0));
  float touch = 0.0;
  for (int i = 0; i < ${MAX_OBJ}; i++) if (uTouch[i].w > 0.0) touch += uTouch[i].w * smoothstep(4.0, 0.3, length(vW - uTouch[i].xyz));
  float pulse = 0.85 + 0.15 * sin(uTime * 2.0 + vW.y * 1.5);
  vec3 c = uTeam * (line * (1.5 + touch * 4.0 + uFlashG * 9.0) * pulse + 0.05 + uFlashG * 0.8) + line * 0.03;
  float a = clamp(line * 0.9 * vis + 0.2 + uFlashG * 0.3, 0.0, 1.0);
  gl_FragColor = vec4(applyHaze(c, toP), a);
}`;

export const FLAG_VERT = /* glsl */ `
attribute vec4 aFlag; // x, z, yaw, team
uniform float uTime, uWind;
varying vec3 vW; varying vec2 vUv; varying float vShade;
void main() {
  float t = uTime * 2.4 + aFlag.x * 0.7 + aFlag.y * 0.3;
  float k = uv.x;
  float wv = sin(t - k * 4.0 + uv.y * 2.0) * 0.32 * k + sin(t * 1.9 - k * 7.0) * 0.12 * k;
  vec3 p = vec3(position.x + 0.0, position.y - k * 0.25, wv);
  float c = cos(aFlag.z), s = sin(aFlag.z);
  vec3 w = vec3(aFlag.x + p.x * c + p.z * s, p.y, aFlag.y - p.x * s + p.z * c);
  vShade = 0.75 + cos(t - k * 4.0 + uv.y * 2.0) * 0.3 * k;
  vUv = vec2((uv.x + aFlag.w) * 0.5, uv.y);
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(w, 1.0));
}`;

export const FLAG_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW; varying vec2 vUv; varying float vShade;
uniform sampler2D tFlag;
${ATMOS}
void main() {
  vec3 a = texture2D(tFlag, vUv).rgb;
  vec3 light = uSun * 0.42 + ambient(vec3(0.0, 0.3, 0.0)) * 1.1 + 0.25 * uNight;
  gl_FragColor = vec4(applyHaze(a * light * vShade, vW - cameraPosition), 1.0);
}`;

// ---------------------------------------------------------------- boost pads
export const PAD_VERT = /* glsl */ `
attribute vec4 aPad; // x, z, scale, slot
attribute float aOn;
varying vec3 vW, vN, vL; varying float vOn, vBig; varying vec2 vUv;
uniform float uTime, uSpin, uBob;
void main() {
  float a = uTime * uSpin + aPad.x;
  float c = cos(a), s = sin(a);
  vec3 p = position, n = normal;
  p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  p *= aPad.z;
  p.y += sin(uTime * 2.1 + aPad.x * 3.0 + aPad.y) * uBob * aPad.z;
  vec3 w = p + vec3(aPad.x, 0.0, aPad.y);
  vW = w; vN = n; vL = position; vOn = aOn; vBig = step(1.2, aPad.z); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(w, 1.0));
}`;

export const PAD_BASE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vL; varying float vOn, vBig;
${NOISE}
${ATMOS}
void main() {
  vec3 N = normalize(vN);
  vec3 toP = vW - cameraPosition; vec3 V = normalize(toP);
  float r = length(vL.xz);
  float ang = atan(vL.z, vL.x);
  float seg = smoothstep(0.92, 0.96, abs(fract(ang / 6.28318 * 6.0) * 2.0 - 1.0));
  vec3 alb = mix(vec3(0.06, 0.065, 0.075), vec3(0.17, 0.175, 0.19), step(0.72, r)) * (1.0 - 0.6 * seg);
  vec3 light = uSun * max(dot(N, uLightDir), 0.0) + ambient(N);
  vec3 R = reflect(V, N);
  vec3 col = alb * light + skyBase(normalize(vec3(R.x, abs(R.y) + 0.05, R.z))) * (0.08 + 0.5 * pow(1.0 - max(dot(-V, N), 0.0), 5.0)) * 0.7;
  float fw = fwidth(r);
  float ring = smoothstep(0.06 + fw, 0.05, abs(r - 0.62));
  float core = smoothstep(0.42, 0.36, r);
  float chev = smoothstep(0.08, 0.02, abs(abs(vL.x) * 0.9 + vL.z * 0.55 - 0.06)) * core;
  float pulse = 0.8 + 0.2 * sin(uTime * 3.0 + vW.x);
  vec3 amber = vec3(1.0, 0.42, 0.04);
  col += amber * (ring * 5.0 + core * 1.1 + chev * 5.0) * mix(0.05, 1.0, vOn) * pulse * step(0.5, N.y);
  gl_FragColor = vec4(col, 1.0);
}`;

export const PAD_ORB_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vL; varying float vOn, vBig; varying vec2 vUv;
uniform float uMode;
${NOISE}
uniform float uTime;
void main() {
  if (vOn < 0.5) discard;
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
  vec3 amber = vec3(1.0, 0.4, 0.03);
  vec3 c;
  if (uMode < 0.5) { // energy ball
    float n = vnoise(vL.xy * 6.0 + uTime * 1.7) * vnoise(vL.yz * 7.0 - uTime * 1.3);
    c = amber * (0.9 + 3.2 * f + n * 4.5) + vec3(1.0, 0.85, 0.5) * pow(n, 3.0) * 8.0;
  } else if (uMode < 1.5) { // light column
    float h = vUv.y;
    float streak = vnoise(vec2(vUv.x * 26.0, h * 3.0 - uTime * 1.6));
    c = amber * (1.0 - h) * (1.0 - h) * (0.1 + 0.5 * streak) * (0.35 + f);
  } else { // low glow dome over the small pads
    c = amber * (0.18 + 0.75 * f) * smoothstep(1.0, 0.0, vL.y * 1.4);
  }
  gl_FragColor = vec4(c, 1.0);
}`;
