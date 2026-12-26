// Shader code every material shares: lighting, shadows, fog and the vertex stage.
import { EFFECTS } from './effects.js';
export const COMMON = /* glsl */`
precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
uniform float uTime; uniform vec3 uSun, uSunC, uSkyC, uGndC, uHazeC, uZenC; uniform vec4 uFog, uShP, uStorm; uniform mat4 uMN, uMS;
uniform vec4 uPL[4]; uniform vec3 uPC[4]; uniform sampler2D uSky;
`;

export const LIGHT = /* glsl */`
${EFFECTS}
// the photographed sky, sun in the middle column; higher lods are blurrier
vec3 skyTex(vec3 d, float lod) { vec2 s = normalize(uSun.xz); float c = dot(d.xz, s), k = d.z * s.x - d.x * s.y; vec2 u = vec2(atan(k, c) / 6.2832 + .5, asin(clamp(d.y, 0., 1.)) / 1.5708); float e = exp2(lod) / 1024.; u.y = clamp(u.y, e * .5, 1. - e * .5); vec3 t = textureLod(uSky, vec2(u.x, 1. - u.y), lod).rgb; t *= t; t = t / max(1. - t, vec3(.03)); float g = c / max(length(d.xz), .001) * .5 + .5; g *= g; return t * mix(vec3(.50, .40, .72), vec3(1.22, .80, .50), g * (1. - .45 * clamp(d.y, 0., 1.))); }
vec3 skyAt(vec3 d) { return skyTex(d, 0.); }
vec3 envAt(vec3 d, float ro) { vec3 c = skyTex(vec3(d.x, abs(d.y), d.z), 1.5 + ro * 5.5); return mix(uGndC * .55, c, smoothstep(-.12, .10 + ro * .3, d.y)); }
vec3 haze(vec3 c, vec3 w) {
  vec3 v = w - cameraPosition; float d = length(v); vec3 dir = v / max(d, .001); float hf = exp(-max(w.y, 0.) * uFog.y) * .8 + .2;
  float f = uFog.w * (1. - exp(-max(d - uFog.z, 0.) * uFog.x * hf)); float s = pow(max(dot(dir, uSun), 0.), 5.);
  vec3 hz = skyTex(normalize(vec3(dir.x, max(dir.y, 0.) + .035, dir.z)), 5.5); hz = mix(hz * .9, uHazeC * .92, .55); c = mix(c, hz + uSunC * .05 * s, f);
  if (uStorm.w > 0.) { float sd = length(w.xz - uStorm.xy) - uStorm.z; float in_ = smoothstep(0., 24., sd) * uStorm.w; float cam = smoothstep(-6., 6., length(cameraPosition.xz - uStorm.xy) - uStorm.z) * uStorm.w; c = mix(c, vec3(.34, .10, .62) * (.45 + .55 * dot(c, vec3(.33))), in_ * .62); c = mix(c, vec3(.30, .12, .58), cam * (1. - exp(-d * .012)) * .85); }
  return c;
}
vec3 lit(vec3 alb, vec3 N, vec3 w, float rough, float metal, float ao, float thru, float rim) {
  vec3 V = normalize(cameraPosition - w);
#if FX > 0
  if (w.y < 0.) alb *= mix(vec3(1.), vec3(.70, .90, .97), smoothstep(.0, -.35, w.y)) * exp(w.y * vec3(.34, .08, .05)); // water drinks red first
#endif
  float nl = dot(N, uSun); float sh = sunShadow(w + uSun * SSS.r * .3, N); SH = sh; float nv = max(dot(N, V), .001);
  vec3 F0 = mix(vec3(.04), alb, metal); vec3 df = alb * (1. - metal); vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.); float a = max(rough * rough, .012), a2 = a * a; float dd = nh * nh * (a2 - 1.) + 1.; float D = a2 / (3.1416 * dd * dd); float k = a * .5 + .05; float nlp = max(nl, 0.);
  vec3 F = F0 + (1. - F0) * pow(max(1. - vh, 0.), 5.); float vis = 1. / ((nlp * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
  vec3 sun = uSunC * sh;
#if FX > 0
  if (w.y < .04) sun *= 1. + (caustic(w.xz - uSun.xz * w.y / uSun.y) * 1.9 - .42) * smoothstep(.04, -.12, w.y) * exp(w.y * .28); // light through the water above
#endif
  vec3 c = df * sun * (nlp + thru * max(-nl, 0.) * .55 + max((nl + SSS) / ((1. + SSS) * (1. + SSS)) - nlp, vec3(0.)) + (thru * .9 + SSS * .8) * pow(max(dot(-V, normalize(uSun + N * .3)), 0.), 5.)) + sun * nlp * min(D * vis, 24.) * F * (1. - .4 * rough);
  float up = N.y * .5 + .5; vec3 amb = mix(uGndC, uSkyC, up * up * .6 + up * .4) + uSunC * .045 * (1. - up); amb *= 1. + .28 * dot(N.xz, normalize(uSun.xz)) * vec3(1., .8, .5);
  c += df * amb * ao; vec3 R = reflect(-V, N); vec3 env = mix(envAt(R, rough), amb, smoothstep(.55, 1., rough)); vec3 Fe = F0 + (max(vec3(1. - rough), F0) - F0) * pow(max(1. - nv, 0.), 5.);
  c += env * Fe * ao * mix(.7, 1., metal); c += rim * .62 * pow(max(1. - nv, 0.), 4.) * (uSkyC * .55 + uSunC * .18 * (.4 + .6 * sh)) * (.35 + .65 * up) * ao;
#if FX > 0
  c += rim * pow(max(1. - nv, 0.), 3.) * sun * max(dot(-V, uSun), 0.) * .42 * smoothstep(-.35, .25, nl); // sunlit outline when the sun is behind
#endif
  for (int i = 0; i < 4; i++) { vec3 q = uPL[i].xyz - w; float r = length(q); if (r < uPL[i].w) { float t = 1. - r / uPL[i].w; c += df * uPC[i] * t * t * (.35 + .65 * max(dot(N, q / max(r, .01)), 0.)); } }
  return c;
}
vec3 bump(vec3 N, vec3 w, vec2 uv, vec2 g) { vec3 dx = dFdx(w), dy = dFdy(w); vec2 u1 = dFdx(uv), u2 = dFdy(uv); vec3 a = cross(dy, N), b = cross(N, dx); vec3 T = a * u1.x + b * u2.x, B = a * u1.y + b * u2.y; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); return normalize(N + (T * g.x + B * g.y) * m); }
`;

export const VERT = /* glsl */`
#ifdef ARRAYUV
attribute vec3 auv;
#endif
#if defined(SKIN)
attribute vec4 aj, aw; attribute vec4 iS; uniform highp sampler2D uBones;
mat4 bone(float j) { int x = int(j + .5) * 3, y = int(iS.x + .5); vec4 a = texelFetch(uBones, ivec2(x, y), 0), b = texelFetch(uBones, ivec2(x + 1, y), 0), c = texelFetch(uBones, ivec2(x + 2, y), 0); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
#endif
#ifdef ACOL
attribute vec4 acol;
#endif
#ifdef TINT
attribute vec4 iA, iB;
varying vec4 vA, vB;
#endif
varying vec3 vW, vN; varying vec4 vC; varying vec3 vU;
#ifdef DEPTH
uniform mat4 uDepthVP;
#endif
void main() {
  vec3 p = position, n = normal.xyz; vC = vec4(1.); vU = vec3(0.);
#ifdef HASUV
  vU.xy = uv;
#endif
#ifdef ARRAYUV
  vU = auv;
#endif
#ifdef ACOL
  vC = acol;
#endif
#ifdef TINT
  vA = iA; vB = iB;
#endif
#if defined(SKIN)
  mat4 m = bone(aj.x) * aw.x; if (aw.y > 0.) m += bone(aj.y) * aw.y; if (aw.z > 0.) m += bone(aj.z) * aw.z; if (aw.w > 0.) m += bone(aj.w) * aw.w; vU.z = iS.y; vC = vec4(iS.z, iS.w, 0., 0.);
#elif defined(USE_INSTANCING)
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vec4 w = m * vec4(p, 1.);
#ifdef WIND
  float ph = vC.b * 6.28 + w.x * .13 + w.z * .11; float sw = sin(uTime * 1.3 + ph) * .6 + sin(uTime * 2.9 + ph * 2.3) * .4; w.xz += vec2(.8, .5) * sw * vC.g * WIND; w.y += sin(uTime * 3.7 + ph * 5.) * vC.g * WIND * .35;
#endif
  vec3 s2 = vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz)); vN = mat3(m) * (n / max(s2, vec3(1e-8))); vW = w.xyz;
#ifdef DEPTH
  gl_Position = projectionMatrix * viewMatrix * w;
#else
  gl_Position = projectionMatrix * viewMatrix * w;
#endif
}`;

export const FEND = /* glsl */`
#ifdef DIRECT
vec3 tone(vec3 x) { x = min(max(x, vec3(0.)), vec3(40.)) * .60; x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); float l = dot(x, vec3(.3, .59, .11)); x = clamp(mix(vec3(l), x, 1.04), 0., 1.); return mix(x * 12.92, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x)); }
#else
vec3 tone(vec3 x) { return min(max(x, vec3(0.)), vec3(40.)); }
#endif
`;

export const DFRAG = /* glsl */`
#ifdef CUTOUT
uniform sampler2DArray uTR; void main() { float ly = floor(vC.a * 32.); if (texture(uTR, vec3(vU.xy, ly)).a < .36) discard; gl_FragColor = vec4(1. - gl_FragCoord.z); }
#elif defined(GROW)
varying vec4 vA, vB; void main() { if (vB.x < 1. && vW.y > vB.y + vB.z * vB.x) discard; gl_FragColor = vec4(1. - gl_FragCoord.z); }
#else
void main() { gl_FragColor = vec4(1. - gl_FragCoord.z); }
#endif`;
