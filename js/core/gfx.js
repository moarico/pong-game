// The whole look of the game: one lighting model shared by every material, two shadow maps (a sharp one that follows
// the camera and a coarse one of the whole island), sky, haze, bloom and colour grading.
import * as THREE from 'three';

const V3 = THREE.Vector3;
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
  uCut: { value: new THREE.Vector4(0, 0, 0, 0) },
};

const COMMON = /* glsl */`
precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
uniform float uTime; uniform vec3 uSun, uSunC, uSkyC, uGndC, uHazeC, uZenC; uniform vec4 uFog, uShP, uStorm; uniform mat4 uMN, uMS;
uniform vec4 uPL[4]; uniform vec3 uPC[4]; uniform sampler2D uSky;
`;
const LIGHT = /* glsl */`
uniform sampler2DShadow uSN; uniform sampler2DShadow uSS;
// the photographed sky, sun in the middle column; higher lods are blurrier
vec3 skyTex(vec3 d, float lod) { vec2 s = normalize(uSun.xz); float c = dot(d.xz, s), k = d.z * s.x - d.x * s.y; vec2 u = vec2(atan(k, c) / 6.2832 + .5, asin(clamp(d.y, 0., 1.)) / 1.5708); float e = exp2(lod) / 1024.; u.y = clamp(u.y, e * .5, 1. - e * .5); vec3 t = textureLod(uSky, vec2(u.x, 1. - u.y), lod).rgb; t *= t; t = t / max(1. - t, vec3(.03)); float g = c / max(length(d.xz), .001) * .5 + .5; g *= g; return t * mix(vec3(.50, .40, .72), vec3(1.22, .80, .50), g * (1. - .45 * clamp(d.y, 0., 1.))); }
vec3 skyAt(vec3 d) { return skyTex(d, 0.); }
vec3 envAt(vec3 d, float ro) { vec3 c = skyTex(vec3(d.x, abs(d.y), d.z), 1.5 + ro * 5.5); return mix(uGndC * .55, c, smoothstep(-.12, .10 + ro * .3, d.y)); }
float sunShadow(vec3 w, vec3 n) {
  float s = 1.;
  vec4 a = uMN * vec4(w + n * .045, 1.); vec3 p = a.xyz * .5 + .5; vec2 e = abs(a.xy); float edge = max(e.x, e.y); if (abs(a.z) > .99) edge = 2.; // too high up for the sharp map
  float far = 1.; if (edge > .88) { vec4 b = uMS * vec4(w + n * .5, 1.); vec3 q = b.xyz * .5 + .5; if (all(lessThan(abs(b.xy), vec2(1.)))) { float t = uShP.y; far = (texture(uSS, vec3(q.xy + vec2(-.6, -.2) * t, q.z - .0009)) + texture(uSS, vec3(q.xy + vec2(.6, .2) * t, q.z - .0009)) + texture(uSS, vec3(q.xy + vec2(-.2, .6) * t, q.z - .0009)) + texture(uSS, vec3(q.xy + vec2(.2, -.6) * t, q.z - .0009))) * .25; } }
  if (edge < 1.) {
    float t = uShP.x; float r = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283; vec2 k = vec2(cos(r), sin(r)) * t * 1.35; float z = p.z - .0007;
    float nr = (texture(uSN, vec3(p.xy, z)) + texture(uSN, vec3(p.xy + k, z)) + texture(uSN, vec3(p.xy - k, z)) + texture(uSN, vec3(p.xy + vec2(-k.y, k.x), z)) + texture(uSN, vec3(p.xy + vec2(k.y, -k.x), z))) * .2;
    s = mix(nr, far, smoothstep(.88, 1., edge));
  } else s = far;
  return s;
}
vec3 haze(vec3 c, vec3 w) {
  vec3 v = w - cameraPosition; float d = length(v); vec3 dir = v / max(d, .001); float hf = exp(-max(w.y, 0.) * uFog.y) * .8 + .2;
  float f = uFog.w * (1. - exp(-max(d - uFog.z, 0.) * uFog.x * hf)); float s = pow(max(dot(dir, uSun), 0.), 5.);
  vec3 hz = skyTex(normalize(vec3(dir.x, max(dir.y, 0.) + .035, dir.z)), 5.5); hz = mix(hz * .9, uHazeC * .92, .55); c = mix(c, hz + uSunC * .05 * s, f);
  if (uStorm.w > 0.) { float sd = length(w.xz - uStorm.xy) - uStorm.z; float in_ = smoothstep(0., 24., sd) * uStorm.w; float cam = smoothstep(-6., 6., length(cameraPosition.xz - uStorm.xy) - uStorm.z) * uStorm.w; c = mix(c, vec3(.34, .10, .62) * (.45 + .55 * dot(c, vec3(.33))), in_ * .62); c = mix(c, vec3(.30, .12, .58), cam * (1. - exp(-d * .012)) * .85); }
  return c;
}
vec3 lit(vec3 alb, vec3 N, vec3 w, float rough, float metal, float ao, float thru, float rim) {
  vec3 V = normalize(cameraPosition - w); float nl = dot(N, uSun); float sh = sunShadow(w, N); float nv = max(dot(N, V), .001);
  vec3 F0 = mix(vec3(.04), alb, metal); vec3 df = alb * (1. - metal); vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.); float a = max(rough * rough, .012), a2 = a * a; float dd = nh * nh * (a2 - 1.) + 1.; float D = a2 / (3.1416 * dd * dd); float k = a * .5 + .05; float nlp = max(nl, 0.);
  vec3 F = F0 + (1. - F0) * pow(max(1. - vh, 0.), 5.); float vis = 1. / ((nlp * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
  vec3 sun = uSunC * sh; vec3 c = df * sun * (nlp + thru * max(-nl, 0.) * .55) + sun * nlp * min(D * vis, 24.) * F * (1. - .4 * rough);
  float up = N.y * .5 + .5; vec3 amb = mix(uGndC, uSkyC, up * up * .6 + up * .4) + uSunC * .045 * (1. - up); amb *= 1. + .28 * dot(N.xz, normalize(uSun.xz)) * vec3(1., .8, .5);
  c += df * amb * ao; vec3 R = reflect(-V, N); vec3 env = mix(envAt(R, rough), amb, smoothstep(.55, 1., rough)); vec3 Fe = F0 + (max(vec3(1. - rough), F0) - F0) * pow(max(1. - nv, 0.), 5.);
  c += env * Fe * ao * mix(.7, 1., metal); c += rim * .38 * pow(max(1. - nv, 0.), 4.) * (uSkyC * .55 + uSunC * .18 * (.4 + .6 * sh)) * (.35 + .65 * up) * ao;
  for (int i = 0; i < 4; i++) { vec3 q = uPL[i].xyz - w; float r = length(q); if (r < uPL[i].w) { float t = 1. - r / uPL[i].w; c += df * uPC[i] * t * t * (.35 + .65 * max(dot(N, q / max(r, .01)), 0.)); } }
  return c;
}
vec3 bump(vec3 N, vec3 w, vec2 uv, vec2 g) { vec3 dx = dFdx(w), dy = dFdy(w); vec2 u1 = dFdx(uv), u2 = dFdy(uv); vec3 a = cross(dy, N), b = cross(N, dx); vec3 T = a * u1.x + b * u2.x, B = a * u1.y + b * u2.y; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); return normalize(N + (T * g.x + B * g.y) * m); }
`;
const VERT = /* glsl */`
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
const FEND = /* glsl */`
#ifdef DIRECT
vec3 tone(vec3 x) { x = min(max(x, vec3(0.)), vec3(40.)) * .60; x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); float l = dot(x, vec3(.3, .59, .11)); x = clamp(mix(vec3(l), x, 1.04), 0., 1.); return mix(x * 12.92, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x)); }
#else
vec3 tone(vec3 x) { return min(max(x, vec3(0.)), vec3(40.)); }
#endif
`;
const FRAG = {
  // guns, props, vehicles: painted vertex colours; ids 1 and 2 are recoloured per instance
  prop: /* glsl */`
uniform sampler2D uNoise;
#ifdef TINT
varying vec4 vA, vB;
#else
const vec4 vA = vec4(0.), vB = vec4(0.);
#endif
void main() { float fa = floor(vA.a + .002), amb = vA.a - fa; amb = amb < .01 ? 1. : amb; vec3 a = vC.rgb; float id = floor(vU.x * 8.), code = vC.a; float met = step(.495, code); float ro = met > .5 ? (code - .5) / .49 : code / .49; vec3 em = vec3(0.);
  float shade = clamp(dot(a, vec3(.3, .59, .11)) / (id > 1.5 ? .078 : .245), 0., 2.6);
  if (id > .5 && id < 1.5 && fa > .5) { a = vA.rgb * shade; if (fa > 1.5) { met = 1.; ro = .24; } } else if (id > 1.5 && id < 2.5 && vB.a > 0.) { a = vB.rgb * shade; if (vB.a > 1.5) { met = 1.; ro = .24; } } else if (id > 3.5 && id < 4.5) { em = a * 2.6; }
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
#if defined(MERGED) && !defined(VIVID)
  // standing furniture and street things: sun-bleached, with grime and scuffs
  { vec3 q = vW * .55; float g1 = texture2D(uNoise, q.xz + q.y * .7).r, g2 = texture2D(uNoise, (q.xy + q.z) * 3.1).g; float l = dot(a, vec3(.3, .59, .11)); a = mix(vec3(l), a, .74); a *= mix(vec3(.50, .44, .37), vec3(1.), smoothstep(.24, .50, g1 * .6 + g2 * .4)); ro = clamp(ro + .22 * (g2 - .3), .1, 1.); }
#endif
  vec3 c = lit(a, N, vW, clamp(ro, .06, 1.), met, clamp(vU.y * 1.15, .2, 1.) * amb, 0., PRIM) + em; gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // buildings: painted material layers in a texture array, tint and occlusion in the vertex colour
  build: /* glsl */`
uniform sampler2DArray uTA, uTN; uniform sampler2D uNoise;
#ifdef TINT
varying vec4 vA, vB;
#endif
void main() { vec4 t = texture(uTA, vU); vec3 nr = texture(uTN, vU).xyz; vec3 N = normalize(vN); N = bump(N, vW, vU.xy, (nr.xy - .5) * 2.2); vec3 tint = vC.rgb * vC.rgb * 1.45; tint = mix(vec3(dot(tint, vec3(.3, .59, .11))), tint, .88); float ao = vC.a; vec2 du = vec2(vW.x + vW.z, vW.y) * .045; float dirt = texture2D(uNoise, du).r * .6 + texture2D(uNoise, du * vec2(4., 1.1)).g * .4; tint *= mix(vec3(1.), mix(vec3(.62, .56, .49), vec3(1.06), smoothstep(.26, .56, dirt)), mix(.3, 1., smoothstep(.86, .95, ao)));
#ifdef TINT
  tint *= vA.rgb; ao *= vA.a;
#endif
  float gl = step(nr.z, .06); vec3 c = lit(t.rgb * tint, N, vW, nr.z, gl * .55, ao, 0., 0.);
#ifdef GHOST
  float fr = pow(max(1. - abs(dot(N, normalize(cameraPosition - vW))), 0.), 2.); vec3 g = vA.rgb; vec2 q = abs(fract(vU.xy * 2.) - .5); float ln = smoothstep(.46, .5, max(q.x, q.y)); gl_FragColor = vec4(tone(g * (1.1 + ln * 2. + fr)), .34 + .3 * ln + .2 * fr); return;
#endif
#ifdef GROW
  float gw = vB.x; if (gw < 1.) { float h = vB.y + vB.z * gw; if (vW.y > h) discard; c += vec3(.25, .75, 1.6) * smoothstep(.35, 0., h - vW.y); }
  float crack = vB.w; if (crack > 0.) { c *= mix(1., smoothstep(.0, .5, t.g + .55 - crack * .75), .8); }
#endif
  gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // trees, bushes, flowers, rocks
  nature: /* glsl */`
uniform sampler2DArray uTR;
#ifdef TINT
varying vec4 vA, vB;
#endif
void main() { float ly = floor(vC.a * 32.); vec4 t = texture(uTR, vec3(vU.xy, ly)); bool cut = ly > 6.5 && ly != 15.; bool leaf = cut && ly < 14.5; float al = 1.;
  // thin leaves would fade out in the small mips, so their mask is lifted there, then turned into soft multisampled edges
  if (cut) { vec2 q = vU.xy * 1024.; float lod = max(0., .5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); float m = t.a * (1. + lod * .28); al = clamp((m - .5) / max(fwidth(m), .0001) + .5, 0., 1.); if (leaf) al *= smoothstep(1.1, 3.4, length(vW - cameraPosition)); /* branches in your face let you look through */ if (al < .05) discard; }
  else { float cd = length(vW - cameraPosition); if (cd < 2.6 && smoothstep(1., 2.6, cd) < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) discard; }
  vec3 a = t.rgb;
#ifdef TINT
  a *= leaf ? mix(vec3(.62, .50, .42), vA.rgb, smoothstep(-.015, .03, t.g - t.r)) : vB.rgb; // twigs stay wood whatever the leaves are
#endif
  vec3 N = normalize(vN); float ao = vC.r; float thru = leaf ? .85 : cut ? .6 : 0.;
  vec3 c = lit(a * (.45 + .55 * ao), N, vW, cut ? .78 : .9, 0., ao, thru, 0.); if (leaf) c += a * (uSkyC * .28 + uSunC * .045) * (.35 + .65 * ao); gl_FragColor = vec4(tone(haze(c, vW)), al); }`,
  // cars: photographed parts, tinted paint under a clear coat, road dust low down, lamps that light up
  car: /* glsl */`
uniform sampler2DArray uCT, uCM;
varying vec4 vA, vB;
void main() { float ly = floor(vC.a * 32.); vec3 a = texture(uCT, vec3(vU.xy, ly)).rgb, nr = texture(uCM, vec3(vU.xy, ly)).xyz; vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.); N = bump(N, vW, vU.xy, (nr.xy - .5) * vec2(1.6, -1.6)); float met = step(.5, nr.z), ro = met > .5 ? (nr.z - .55) / .45 : nr.z / .45; float h = vC.r, coat = 0., ao = mix(.35, 1., smoothstep(.02, .24, h)) * (N.y < -.2 ? .6 : 1.); vec3 em = vec3(0.);
  if (vC.g > .5) { a = vA.rgb; ro = .42; met = 0.; coat = 1.; } else if (ly == 6. || ly == 8.) { ro = .45; coat = ly == 6. ? 1. : .6; a = min(a, vec3(.78)); } else if (ly == 4. || ly == 12. || ly == 17.) ao *= .55; else if (ly == 2. || ly == 11. || ly == 13. || ly == 18.) { em = a * a * (.25 + vB.r * 7.); ro = .12; }
  float dust = smoothstep(.40, .08, h) * .5 + .05; a = mix(a, vec3(.20, .16, .115), dust * (coat > 0. ? 1. : .5)); ro = mix(ro, .9, dust); a = mix(a, vec3(.02), vA.a * .85); coat *= (1. - dust * .8) * (1. - vA.a);
  vec3 c = lit(a, N, vW, clamp(ro, .08, 1.), met, ao, 0., 0.) + em;
  if (coat > 0.) { vec3 V = normalize(cameraPosition - vW), M = normalize(vN) * (gl_FrontFacing ? 1. : -1.); float fr = coat * (.04 + .96 * pow(max(1. - max(dot(M, V), 0.), 0.), 5.)); vec3 H = normalize(V + uSun); c = mix(c, envAt(reflect(-V, M), .03) * ao, fr) + uSunC * sunShadow(vW, M) * coat * pow(max(dot(M, H), 0.), 700.) * 5. * step(0., dot(M, uSun)); }
  gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // guns, boats, crates, the bus: one photographed sheet each. acol.a = layer * 2 + .5; 30 is paint (iA), 31 is a plain colour with roughness and metal in uv
  // iB.a: how much of the rarity finish covers it, iB.rgb its colour
  gear: /* glsl */`
uniform sampler2DArray uCT, uCM; uniform sampler2D uNoise;
#ifdef MERGED
const vec4 vB = vec4(0.);
#define vA vec4(1., 1., 1., vC.r * .99)
#else
varying vec4 vA, vB;
#endif
void main() { float ly = floor(vC.a * 32.); bool flatC = ly > 29.5; vec3 a, nr; vec3 V = normalize(cameraPosition - vW), M = normalize(vN) * (gl_FrontFacing ? 1. : -1.), N = M; float met, ro, coat = 0.;
  vec3 tc = texture(uCT, vec3(vU.xy, min(ly, 29.))).rgb; nr = texture(uCM, vec3(vU.xy, min(ly, 29.))).xyz;
  if (flatC) { a = ly > 30.5 ? vC.rgb : vA.rgb; ro = vU.x; met = step(.4, vU.y); if (ly < 30.5) { coat = 1.; ro = .35; met = 0.; } }
  else { a = tc; N = bump(M, vW, vU.xy, (nr.xy - .5) * vec2(2., -2.)); met = step(.5, nr.z); ro = met > .5 ? (nr.z - .55) / .45 : nr.z / .45; }
  vec3 em = vec3(0.); float k = vB.a;
  if (k > 0. && !flatC) { float l = dot(a, vec3(.3, .59, .11)); vec2 q = vU.xy * 9.; float n = texture2D(uNoise, q * .11).r; float mask = k > 1. ? 1. : smoothstep(.56, .575, n); a = mix(a, vec3(l) * vec3(.80, .84, .92), .82); a = mix(a, vB.rgb * (.10 + sqrt(l) * 1.0), mask * min(k, 1.)); met = mix(met, 1., mask * .8 * min(k, 1.)); ro = mix(ro, .28, mask * .7); }
  if (k > .4 && !flatC) { // energy running through cracks in the finish, brighter the rarer it is
    vec2 q = vU.xy * 5.; float w = texture2D(uNoise, q * .23 + uTime * .010).r, n1 = texture2D(uNoise, q * .30 + w * .10).g; float st = smoothstep(.45, .9, k); float line = 1. - smoothstep(.0, .012 + .016 * st, abs(n1 - .5)); float halo = 1. - smoothstep(.0, .075, abs(n1 - .5)); float run = .30 + .70 * smoothstep(.35, .75, sin(uTime * 2.6 - (vU.x + vU.y) * 26. + w * 7.) * .5 + .5); vec3 E = vB.rgb / max(max(vB.r, vB.g), max(vB.b, .01)); E = E * E * 1.1 + .03; em = E * (line * 7. + halo * .55) * run * (.30 + st * 1.0); }
  float fl = floor(vA.a), amb = vA.a - fl; amb = amb < .01 ? 1. : amb;
  vec3 c = lit(a, N, vW, clamp(ro, .1, 1.), met, amb, 0., .55) + em;
  if (coat > 0.) { float fr = .04 + .96 * pow(max(1. - max(dot(M, V), 0.), 0.), 5.); vec3 H = normalize(V + uSun); c = mix(c, envAt(reflect(-V, M), .03), fr) + uSunC * sunShadow(vW, M) * pow(max(dot(M, H), 0.), 700.) * 5. * step(0., dot(M, uSun)); }
  if (k > 0.) c += vB.rgb * k * 1.5 * pow(max(1. - max(dot(M, V), 0.), 0.), 2.6);
  gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  glass: /* glsl */`
void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float fr = .05 + .95 * pow(max(1. - max(dot(N, V), 0.), 0.), 5.); vec3 H = normalize(V + uSun); vec3 c = envAt(reflect(-V, N), .02) * fr + uSunC * sunShadow(vW, N) * pow(max(dot(N, H), 0.), 900.) * 6.; float a = clamp(.42 + fr, 0., 1.); gl_FragColor = vec4(tone(haze(c / a, vW)) * a, a); }`,
  // people
  char: /* glsl */`
uniform sampler2DArray uCC, uCN;
void main() { vec3 a = texture(uCC, vU).rgb; vec3 nr = texture(uCN, vU).xyz; vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.); N = bump(N, vW, vU.xy * vec2(1., 1.), (nr.xy - .502) * vec2(1.5, -1.5)); float met = step(.51, nr.z), glow = step(nr.z, .03); float ro = met > .5 ? (nr.z - .60) / .40 : (nr.z - .08) / .34; 
  vec3 c = lit(min(a, vec3(.80)), N, vW, clamp(ro, .12, 1.), met, vC.y, 0., .85); c += a * glow * 5.; c = mix(c, vec3(2.4, 2.4, 2.6), vC.x * .55); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // ground
  terrain: /* glsl */`
uniform sampler2DArray uTA, uTN; uniform sampler2D uGround, uSplat, uNoise; uniform float uSize;
// two copies at different angles and sizes, mixed by noise, so the repeat never shows
void tap(vec2 p, float l, float m, out vec3 a, out vec3 n) { vec2 q = vec2(p.x * .82 + p.y * .57, p.y * .82 - p.x * .57) * .61; a = mix(texture(uTA, vec3(p, l)).rgb, texture(uTA, vec3(q, l)).rgb, m); n = mix(texture(uTN, vec3(p, l)).xyz, texture(uTN, vec3(q, l)).xyz, m); }
void main() { vec2 g = vW.xz / uSize + .5; vec4 gc = texture2D(uGround, g); vec4 sp = texture2D(uSplat, g); vec3 N0 = normalize(vN); float d = length(vW - cameraPosition); vec2 u = vW.xz * .42; float k = 1. / (1. + d * .02);
  float m1 = texture2D(uNoise, vW.xz * .013).r, m2 = texture2D(uNoise, vW.xz * .047 + .3).g, m3 = texture2D(uNoise, vW.xz * .21).b; float mm = smoothstep(.42, .58, m2 * .6 + m3 * .4);
  float cliff = smoothstep(.84, .70, N0.y + (m3 - .5) * .10) * (1. - .86 * smoothstep(.45, .75, gc.b) * smoothstep(.22, .50, N0.y + (m3 - .5) * .35 + (m2 - .5) * .3)); vec4 w = vec4(sp.r, sp.g, sp.b, 0.) * (1. - cliff); float left = max(0., 1. - w.x - w.y - w.z);
  float lf = smoothstep(.50, .62, m1 * .55 + m2 * .30 + m3 * .15) * .8; w.w = w.x * lf; w.x -= w.w;
  vec3 a = vec3(0.), n = vec3(0.), ta, tn; if (w.x > .01) { tap(u, 17., mm, ta, tn); a += ta * w.x / .5; n += tn * w.x; } if (w.w > .01) { tap(u * .9, 20., mm, ta, tn); a += ta * w.w / .5 * vec3(.92, .84, .78); n += tn * w.w; }
  if (w.y > .01) { tap(u * .8, 16., mm, ta, tn); a += ta * w.y / .5; n += tn * w.y; } if (w.z > .01) { tap(u * .7, 18., mm, ta, tn); a += ta * w.z / .6; n += tn * w.z; }
  if (left > .01) { vec3 b = abs(N0); b = pow(b, vec3(5.)); b /= b.x + b.y + b.z; vec2 ux = vW.zy * .11, uz = vW.xy * .11, uy = vW.xz * .11; vec3 rk = texture(uTA, vec3(ux, 19.)).rgb * b.x + texture(uTA, vec3(uz, 19.)).rgb * b.z + texture(uTA, vec3(uy, 19.)).rgb * b.y; vec3 rn = texture(uTN, vec3(ux, 19.)).xyz * b.x + texture(uTN, vec3(uz, 19.)).xyz * b.z + texture(uTN, vec3(uy, 19.)).xyz * b.y; a += rk * left / .5; n += rn * left; gc.rgb = mix(gc.rgb, mix(vec3(.25, .23, .215), gc.rgb * vec3(1.05, .95, .9) + .02, smoothstep(.09, .26, gc.r - gc.b)) * (.7 + .6 * m2), cliff); }
  vec3 al = gc.rgb * mix(vec3(1.), a, .55 + .45 * k) * (.72 + .56 * m1) * (.86 + .28 * m2); al = mix(al, al * vec3(1.14, 1.04, .74), smoothstep(.5, .72, m2) * sp.r * .5);
  vec3 N = bump(N0, vW, u, (n.xy - .5) * 2.2 * k); vec3 c = lit(al, N, vW, mix(1., n.z, .5), 0., gc.a, 0., 0.); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // roads and other strips laid on the ground: uv.x across, layer picks the look
  road: /* glsl */`
uniform sampler2DArray uTA, uTN; uniform sampler2D uNoise;
void main() { vec3 N0 = normalize(vN); bool as = vC.a > .5; float L = as ? 15. : 21.; vec2 u = vW.xz * (as ? .36 : .40); vec3 t = texture(uTA, vec3(u, L)).rgb * (as ? .30 : .92); vec3 nr = texture(uTN, vec3(u, L)).xyz; vec3 a = t * vC.rgb; float x = vU.x, y = vU.y;
  float m1 = texture2D(uNoise, vW.xz * .031).r, m2 = texture2D(uNoise, vW.xz * .17).g, m3 = texture2D(uNoise, vW.xz * .9).b; a *= (.62 + .76 * m1) * (.82 + .36 * m2); float ro = nr.z; float wear = smoothstep(.36, .56, m2 * .55 + m3 * .45);
  if (as) { float cr = abs(m1 - .5 + (m2 - .5) * .35 + (m3 - .5) * .06); a *= mix(.45, 1., smoothstep(.0, .008, cr)); float oil = smoothstep(.62, .72, m2 * .7 + m1 * .3); a *= 1. - .45 * oil; ro = mix(ro, .42, oil); }
  if (vU.z > .5) { a *= 1. + .16 * smoothstep(.5, .0, abs(abs(x) - vU.z * .5) - .35); float c = smoothstep(.10, .07, abs(x)) * step(.45, fract(y / 6.)); float e = smoothstep(.10, .07, abs(abs(x) - vU.z + .45)); a = mix(a, vec3(.50, .33, .07) * (t / .10), c * wear * .9); a = mix(a, vec3(.46) * (t / .10), e * wear * .8); ro = mix(ro, .6, max(c, e) * wear); }
  vec3 N = bump(N0, vW, u, (nr.xy - .5) * 2.); vec3 c = lit(a, N, vW, ro, 0., 1., 0., 0.); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
};
const DFRAG = /* glsl */`
#ifdef CUTOUT
uniform sampler2DArray uTR; void main() { float ly = floor(vC.a * 32.); if (texture(uTR, vec3(vU.xy, ly)).a < .36) discard; gl_FragColor = vec4(1.); }
#elif defined(GROW)
varying vec4 vA, vB; void main() { if (vB.x < 1. && vW.y > vB.y + vB.z * vB.x) discard; gl_FragColor = vec4(1.); }
#else
void main() { gl_FragColor = vec4(1.); }
#endif`;

export const matPool = [], pool = matPool;
export const gfxState = { direct: false };
// kind: a key of FRAG. defs: vertex/fragment switches. Returns the material and (lazily) its shadow twin.
export function material(kind, defs = {}, uniforms = {}, extra = {}) {
  const defines = { ...defs };
  if (kind === 'prop') { defines.ACOL = 1; defines.HASUV = 1; if (!defs.MERGED) defines.TINT = 1; defines.PRIM = defs.PRIM ?? '.35'; }
  if (kind === 'char') { defines.SKIN = 1; defines.HASUV = 1; }
  if (kind === 'nature') { defines.ACOL = 1; defines.HASUV = 1; }
  if (kind === 'build') { defines.ACOL = 1; defines.ARRAYUV = 1; }
  if (kind === 'car' || kind === 'gear') { defines.ACOL = 1; defines.HASUV = 1; if (!defs.MERGED) defines.TINT = 1; }
  if (kind === 'road') { defines.ACOL = 1; defines.ARRAYUV = 1; }
  const m = new THREE.ShaderMaterial({
    defines, uniforms: { ...G, ...uniforms }, vertexShader: COMMON + VERT,
    fragmentShader: COMMON + 'varying vec3 vW, vN; varying vec4 vC; varying vec3 vU;\n' + LIGHT + FEND + FRAG[kind], ...extra,
  });
  m.kind = kind;
  if (gfxState.direct) m.defines.DIRECT = 1;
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
  pool.push(m);
  return m;
}

const FSV = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  return g;
};
function pass(frag, uniforms, extra = {}) {
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: FSV, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + frag, depthTest: false, depthWrite: false, ...extra });
  const s = new THREE.Scene(), q = new THREE.Mesh(quad(), m);
  q.frustumCulled = false;
  s.add(q);
  return { s, m, u: m.uniforms };
}
const TONE = `vec3 tone(vec3 x) { x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); float l = dot(x, vec3(.3, .59, .11)); x = clamp(mix(vec3(l), x, 1.04), 0., 1.); return mix(x * 12.92, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x)); }`;

export class Gfx {
  constructor(canvas, quality = 2) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', depth: true });
    r.autoClear = false;
    r.info.autoReset = false;
    r.setPixelRatio(1);
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.shadow = new THREE.Scene(); // depth twins that move or stream near the camera
    this.shadow.matrixWorldAutoUpdate = false;
    this.over = new THREE.Scene(); // transparent things, drawn after the opaque scene
    this.over.matrixWorldAutoUpdate = false;
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.08, 2400);
    this.scale = 1; // share of the pixel budget in use; follows the frame time
    this.quality = quality;
    this.nearRange = 46;
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
    this.black = new THREE.Vector4(0, 0, 0, 0);
    this.makeShadow();
    this.post = pass(`uniform sampler2D tS, tB; uniform float uBloom, uVig, uHurt, uStormy, uFlash, uScope; uniform sampler2D tO; uniform vec2 uAsp; uniform vec3 uRay; ${TONE}
      void main() { vec3 c = min(max(texture2D(tS, vUv).rgb, vec3(0.)), vec3(40.)); vec2 o = texture2D(tO, vUv).rg; c *= mix(vec3(.16, .13, .12), vec3(1.), o.r); c += min(max(texture2D(tB, vUv).rgb, vec3(0.)), vec3(12.)) * uBloom + uRay * o.g; vec2 d = vUv - .5; float r = dot(d, d);
        if (uScope > 0.) { float q = length(d * uAsp); c *= 1. - smoothstep(.435, .445, q) * uScope; c *= mix(1., 1. - smoothstep(.30, .44, q) * .5, uScope); }
        c *= .62 * (1. - r * uVig); c = tone(c); c = mix(c, c * c * (3. - 2. * c), .34); float l = dot(c, vec3(.3, .59, .11)); c = max(mix(vec3(l), c, 1.10), vec3(0.)); c += mix(vec3(-.012, .002, .020), vec3(.018, .004, -.020), smoothstep(.1, .75, l)) * (1. - l * .5); c = mix(c, vec3(.75, .04, .03), uHurt * smoothstep(.10, .48, r)); c = mix(c, vec3(.36, .12, .62), uStormy * (.10 + .55 * smoothstep(.08, .5, r))); c += uFlash; gl_FragColor = vec4(c, 1.); }`,
    { tS: { value: null }, tB: { value: null }, tO: { value: null }, uRay: { value: new V3() }, uBloom: { value: 0.34 }, uVig: { value: 0.62 }, uHurt: { value: 0 }, uStormy: { value: 0 }, uFlash: { value: 0 }, uScope: { value: 0 }, uAsp: { value: new THREE.Vector2(1, 1) } });
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 T(vec2 u) { return min(max(texture2D(t, u).rgb, vec3(0.)), vec3(12.)); } void main() { vec3 c = T(vUv) * 4. + T(vUv + px * vec2(-1., -1.)) + T(vUv + px * vec2(1., -1.)) + T(vUv + px * vec2(-1., 1.)) + T(vUv + px); c *= .125; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(3.2, 9., l); } gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = pass(`uniform sampler2D t; uniform vec2 px; void main() { vec3 c = texture2D(t, vUv + px * vec2(-1., 0.)).rgb + texture2D(t, vUv + px * vec2(1., 0.)).rgb + texture2D(t, vUv + px * vec2(0., -1.)).rgb + texture2D(t, vUv + px * vec2(0., 1.)).rgb; c += (texture2D(t, vUv + px * vec2(-.7, -.7)).rgb + texture2D(t, vUv + px * vec2(.7, -.7)).rgb + texture2D(t, vUv + px * vec2(-.7, .7)).rgb + texture2D(t, vUv + px * .7).rgb) * 2.; gl_FragColor = vec4(c / 12. * .8, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    // contact shadows (red) and sun shafts (green), worked out from the depth picture at half size
    const DEP = `uniform sampler2D tD; uniform vec4 uP; uniform vec2 px; uniform vec2 uR; ivec2 px2(vec2 u) { return clamp(ivec2(floor(u * uR)), ivec2(0), ivec2(uR) - 1); } float vz(vec2 u) { float d = texelFetch(tD, px2(u), 0).r; return uP.z / max(uP.w - d, 1e-7); } vec3 vp(vec2 u) { ivec2 q = px2(u); float z = uP.z / max(uP.w - texelFetch(tD, q, 0).r, 1e-7); u = (vec2(q) + .5) / uR; return vec3((u * 2. - 1.) * uP.xy * z, z); }`;
    this.ssao = pass(`${DEP} uniform vec3 uS;
      void main() { vec2 C = (floor(gl_FragCoord.xy) * 2. + .5) / uR; float raw = texelFetch(tD, px2(C), 0).r; float r1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); float ao = 1.;
        if (raw < 1.) { vec3 p = vp(C); if (p.z < 140.) { vec3 a = vp(C + vec2(px.x, 0.)) - p, b = p - vp(C - vec2(px.x, 0.)), c = vp(C + vec2(0., px.y)) - p, d = p - vp(C - vec2(0., px.y)); vec3 dx = abs(a.z) < abs(b.z) ? a : b, dy = abs(c.z) < abs(d.z) ? c : d; vec3 n = cross(dy, dx); n /= max(length(n), 1e-9); float R = .35 + p.z * .022, s = 0.; float rs = clamp(R / (p.z * uP.y * 2.), .004, .16);
          for (int i = 0; i < 9; i++) { float f = (float(i) + r1) / 9., t = f * 15.08 + r1 * 6.283; vec2 o = vec2(cos(t), sin(t)) * rs * (f * .9 + .1); o.x *= uP.y / uP.x; vec3 q = vp(C + o) - p; float l = dot(q, q); s += max(dot(q, n) - .012 * p.z * .3 - .01, 0.) / (sqrt(max(l, 0.)) + .02) * smoothstep(R * R * 2.2, 0., l); }
          ao = mix(clamp(1. - s * .27, 0., 1.), 1., smoothstep(70., 140., p.z)); ao *= ao; } }
        float ry = 0.; if (uS.z > 0.) { vec2 st = (uS.xy - vUv) * .72 / 20.; vec2 u = vUv + st * r1; for (int i = 0; i < 20; i++) { ry += step(.99999, texture2D(tD, u).r) * (1. - float(i) / 26.); u += st; } vec2 q = (vUv - uS.xy) * vec2(uP.x / uP.y, 1.); ry *= uS.z / 13. * exp(-dot(q, q) * 1.5); }
        gl_FragColor = vec4(ao, ry, 0., 1.); }`, { tD: { value: null }, uP: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2() }, uS: { value: new V3() } });
    this.soft = pass(`${DEP} uniform sampler2D t; void main() { vec2 h = px * .25; float z = vz(vUv - h), w = 0.; vec2 s = vec2(0.); for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) { vec2 u = vUv + vec2(float(i), float(j)) * px; float q = exp(-abs(vz(u - h) - z) * 14. / (z * .3 + 1.)) + .002; s += texture2D(t, u).rg * q; w += q; } gl_FragColor = vec4(s / w, 0., 1.); }`, { tD: { value: null }, uP: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2() }, t: { value: null } });
    this.copy = pass(`uniform sampler2D tS; void main() { gl_FragColor = texture2D(tS, vUv); }`, { tS: { value: null } });
    this.frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
    this.sf = new THREE.Frustum();
    this.setQuality(quality);
  }

  setQuality(q) {
    this.quality = q; // 0 low, 1 medium, 2 high
    this.budget = [0.95e6, 1.7e6, 2.6e6][q];
    this.samples = q > 0 ? 4 : 0;
    const direct = q === 0;
    if (gfxState.direct !== direct) {
      gfxState.direct = direct;
      for (const m of pool) {
        if (direct) m.defines.DIRECT = 1;
        else delete m.defines.DIRECT;
        m.needsUpdate = true;
      }
    }
    this.rt?.dispose();
    this.rt = null;
    this.w = 0;
  }

  makeShadow() {
    const mk = (n) => {
      const rt = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
      rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
      rt.depthTexture.format = THREE.DepthFormat;
      rt.depthTexture.compareFunction = THREE.LessEqualCompare;
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
      return rt;
    };
    this.snear = mk(2048);
    this.sfar = mk(4096);
    G.uSN.value = this.snear.depthTexture;
    G.uSS.value = this.sfar.depthTexture;
    G.uShP.value.set(1 / 2048, 1 / 4096, 1, 1);
  }

  resize() {
    const cw = Math.max(2, this.canvas.clientWidth), ch = Math.max(2, this.canvas.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const full = cw * ch * dpr * dpr, want = Math.min(full, this.budget) * this.scale * this.scale, k = Math.sqrt(want / full) * dpr;
    const w = Math.max(320, Math.round((cw * k) / 8) * 8), h = Math.max(180, Math.round((w * ch) / cw / 8) * 8);
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.rt?.dispose();
    this.bl?.forEach((b) => b.dispose());
    this.ao?.forEach((b) => b.dispose());
    if (!gfxState.direct) {
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: this.samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      const dt = this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      dt.minFilter = dt.magFilter = THREE.NearestFilter;
      this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
      this.bl = [];
      for (let i = 0, a = w >> 2, b = h >> 2; i < 4; i++, a >>= 1, b >>= 1) this.bl.push(new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
    }
    this.post.u.uAsp.value.set(w / h, 1);
  }

  // Points the sharp shadow map at the area in front of the camera, snapped to its own texels so edges do not crawl.
  aimShadow(focus) {
    const o = this.ortho, R = this.nearRange, d = G.uSun.value;
    o.left = o.bottom = -R;
    o.right = o.top = R;
    o.near = 1;
    o.far = 340;
    o.position.copy(focus).addScaledVector(d, 170);
    o.up.set(0, 1, 0);
    o.lookAt(focus);
    o.updateMatrixWorld();
    o.updateProjectionMatrix();
    const m = this._m.multiplyMatrices(o.projectionMatrix, o.matrixWorldInverse), t = 2 / 2048;
    const v = new V3(0, 0, 0).applyMatrix4(m), sx = Math.round(v.x / t) * t - v.x, sy = Math.round(v.y / t) * t - v.y;
    o.projectionMatrix.elements[12] += sx;
    o.projectionMatrix.elements[13] += sy;
    o.projectionMatrixInverse.copy(o.projectionMatrix).invert();
    G.uMN.value.multiplyMatrices(o.projectionMatrix, o.matrixWorldInverse);
    this.sf.setFromProjectionMatrix(G.uMN.value);
  }

  // One-off shadow of the whole island for everything beyond the sharp map.
  bakeFar(scene, half) {
    const o = new THREE.OrthographicCamera(-half, half, half, -half, 1, half * 4), d = G.uSun.value;
    o.position.copy(d).multiplyScalar(half * 2);
    o.lookAt(0, 0, 0);
    o.updateMatrixWorld();
    o.updateProjectionMatrix();
    G.uMS.value.multiplyMatrices(o.projectionMatrix, o.matrixWorldInverse);
    this.r.setRenderTarget(this.sfar);
    this.r.clear();
    this.r.render(scene, o);
    this.r.setRenderTarget(null);
  }

  updateFrustum() {
    this.cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this._m.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
  }

  // builds every shader up front, so nothing stalls the first time it appears
  warm() {
    const r = this.r;
    r.setRenderTarget(this.snear); r.compile(this.shadow, this.ortho);
    r.setRenderTarget(gfxState.direct ? null : this.rt); r.compile(this.scene, this.cam); r.compile(this.over, this.cam);
    r.setRenderTarget(null);
  }

  render({ shadow = true } = {}) {
    const r = this.r;
    r.info.reset();
    if (shadow) {
      r.setRenderTarget(this.snear);
      r.clear();
      r.render(this.shadow, this.ortho);
    }
    r.setRenderTarget(gfxState.direct ? null : this.rt);
    r.clear();
    r.render(this.scene, this.cam);
    r.render(this.over, this.cam);
    if (gfxState.direct) return;
    let src = this.rt;
    this.bl.forEach((b, i) => {
      this.down.u.t.value = src.texture;
      this.down.u.px.value.set(1 / src.width, 1 / src.height);
      this.down.u.first.value = i === 0 ? 1 : 0;
      r.setRenderTarget(b);
      r.render(this.down.s, this.ortho);
      src = b;
    });
    for (let i = this.bl.length - 1; i > 0; i--) {
      this.up.u.t.value = this.bl[i].texture;
      this.up.u.px.value.set(1.2 / this.bl[i].width, 1.2 / this.bl[i].height);
      r.setRenderTarget(this.bl[i - 1]);
      r.render(this.up.s, this.ortho);
    }
    this.occlude();
    this.post.u.tS.value = this.rt.texture;
    this.post.u.tB.value = this.bl[0].texture;
    r.setRenderTarget(null);
    r.render(this.post.s, this.ortho);
  }

  occlude() {
    const r = this.r, c = this.cam, n = c.near, f = c.far, ty = Math.tan((c.fov * Math.PI) / 360), A = this.ssao.u, B = this.soft.u, s = (this._sun ||= new V3()), d = G.uSun.value;
    // depth value -> distance, for the standard projection
    A.uP.value.set(ty * c.aspect, ty, (n * f) / (f - n), f / (f - n)); B.uP.value.copy(A.uP.value);
    A.tD.value = B.tD.value = this.rt.depthTexture;
    A.uR.value.set(this.w, this.h); B.uR.value.copy(A.uR.value); A.px.value.set(1 / this.w, 1 / this.h); B.px.value.set(2 / this.w, 2 / this.h);
    s.copy(c.position).addScaledVector(d, 1000).project(c);
    const e = c.matrixWorld.elements, face = -(e[8] * d.x + e[9] * d.y + e[10] * d.z);
    A.uS.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, Math.max(0, Math.min(1, (face - 0.35) * 2.2)));
    r.setRenderTarget(this.ao[0]); r.render(this.ssao.s, this.ortho);
    B.t.value = this.ao[0].texture;
    r.setRenderTarget(this.ao[1]); r.render(this.soft.s, this.ortho);
    this.post.u.tO.value = this.ao[1].texture;
    this.post.u.uRay.value.copy(G.uSunC.value).multiplyScalar(0.07);
  }

  // Keeps the frame rate up by trading resolution, never detail. Called once a frame with the real frame time.
  adapt(dt) {
    this.avg = this.avg === undefined ? dt : this.avg + (dt - this.avg) * 0.06;
    this.hold = (this.hold || 0) - dt;
    if (this.hold > 0 || dt > 0.25) return;
    if (this.avg > 1 / 50 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * (this.avg > 1 / 35 ? 0.84 : 0.92));
      this.hold = 0.9;
      this.lastDrop = performance.now();
    } else if (this.avg < 1 / 57 && this.scale < 1 && performance.now() - (this.lastDrop || 0) > 6000) {
      this.scale = Math.min(1, this.scale * 1.05);
      this.hold = 2.2;
    }
  }
}

// A growable set of copies of one mesh, refilled each frame or on demand, with an optional shadow twin.
export class Pool {
  constructor(gfx, geo, mat, depth, max = 64, { tint = false, skin = false, scene = null } = {}) {
    this.scene = scene || gfx.scene;
    this.gfx = gfx;
    this.geo = new THREE.InstancedBufferGeometry();
    for (const k in geo.attributes) this.geo.setAttribute(k, geo.attributes[k]);
    this.geo.setIndex(geo.index);
    this.tint = tint;
    this.skin = skin;
    this.mesh = null;
    this.mat = mat;
    this.depth = depth;
    this.n = 0;
    this.sn = 0;
    this.alloc(max);
  }

  alloc(max) {
    const old = this.mat4;
    this.max = max;
    this.mat4 = new Float32Array(this.skin ? 0 : max * 16);
    if (old) this.mat4.set(old);
    if (!this.skin) {
      this.im = new THREE.InstancedBufferAttribute(this.mat4, 16);
      this.im.setUsage(THREE.DynamicDrawUsage);
    }
    const mk = (name) => {
      const a = new Float32Array(max * 4);
      if (this[name]) a.set(this[name].array);
      this[name] = new THREE.InstancedBufferAttribute(a, 4);
      this[name].setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, this[name]);
    };
    if (this.tint) { mk('iA'); mk('iB'); }
    if (this.skin) mk('iS');
    const make = (mat, scene) => {
      if (!mat) return null;
      let m;
      if (this.skin) m = new THREE.Mesh(this.geo, mat);
      else {
        m = new THREE.InstancedMesh(this.geo, mat, 0);
        m.instanceMatrix = this.im;
      }
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      scene.add(m);
      return m;
    };
    if (this.mesh) this.scene.remove(this.mesh);
    if (this.twin) this.gfx.shadow.remove(this.twin);
    this.geo.dispose();
    this.mesh = make(this.mat, this.scene);
    if (this.depth) this.twin = make(this.depth, this.gfx.shadow);
  }

  begin() { this.n = 0; }

  add(m, a, b) {
    if (this.n >= this.max) this.alloc(this.max * 2);
    const i = this.n++;
    if (this.skin) {
      this.iS.array.set(m, i * 4);
      return i;
    }
    this.mat4.set(m.elements || m, i * 16);
    if (this.tint) {
      this.iA.array.set(a || WHITE, i * 4);
      this.iB.array.set(b || WHITE, i * 4);
    }
    return i;
  }

  end(shadow = true) {
    const up = (at, k) => { at.clearUpdateRanges(); at.addUpdateRange(0, this.n * k); at.needsUpdate = true; };
    if (this.n) {
      if (!this.skin) up(this.im, 16);
      if (this.tint) { up(this.iA, 4); up(this.iB, 4); }
      if (this.skin) up(this.iS, 4);
    }
    this.show(shadow);
  }

  show(shadow = true) {
    if (this.skin) this.geo.instanceCount = this.n;
    if (this.mesh) {
      this.mesh.visible = this.n > 0;
      if (!this.skin) this.mesh.count = this.n;
    }
    if (this.twin) {
      this.twin.visible = shadow && this.n > 0;
      if (!this.skin) this.twin.count = this.n;
    }
  }
}
const WHITE = [0, 0, 0, 0];
