// Extra surface effects, switched by FX (0 on Low, 1 on Medium, 2 on High): procedural noise that roughens surfaces and
// bends their normals, soft sun shadows that widen with distance, light through skin and leaves, and caustics under water.
export const EFFECTS = /* glsl */`
#ifndef FX
#define FX 0
#endif
float SH = 1.;          // sun shadow at this pixel, kept so clear coats need not look it up again
vec3 SSS = vec3(0.);    // how far light bleeds past the edge of the shade, per colour; set before lit()

float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }

#if FX > 0
float hash3(vec3 p) { p = fract(mod(p, 512.) * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
// smooth 3D noise; x is the value, yzw its slope
vec4 noised(vec3 x) {
  vec3 i = floor(x), f = x - i, u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
  float a = hash3(i), b = hash3(i + vec3(1., 0., 0.)), c = hash3(i + vec3(0., 1., 0.)), d = hash3(i + vec3(1., 1., 0.));
  float e = hash3(i + vec3(0., 0., 1.)), g = hash3(i + vec3(1., 0., 1.)), h = hash3(i + vec3(0., 1., 1.)), k = hash3(i + vec3(1.));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = -a + b + c - d + e - g - h + k;
  return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
#endif

// fine relief and uneven polish close to the eye, on things that stand still
void detail(inout vec3 N, inout float rough, vec3 w, float size, float amount) {
#if FX > 0
  float near = 1. - smoothstep(5., 20., length(w - cameraPosition)); if (near <= 0.) return;
  vec4 n = noised(w * size); n += noised(w * size * 2.7 + 7.) * vec4(.5, vec3(.8));
#if FX > 1
  n += noised(w * size * .31 + 3.) * vec4(.5, vec3(.4)); n.x -= .25;
#endif
  N = normalize(N - (n.yzw - N * dot(n.yzw, N)) * amount * near); rough = clamp(rough + (n.x - .75) * .38 * near, .06, 1.);
#endif
}

// sunlight focused by ripples into a moving net on whatever lies under the surface
float caustic(vec2 p) {
  // two drifting sets of bent bands; light gathers where both are thin
  float t = uTime * .9, c = 1.; vec2 q = p * 1.9;
  for (int n = 0; n < 2; n++) {
    vec2 r = q + vec2(sin(q.y * .9 + t), cos(q.x * 1.1 - t * .8)) * .9; r += vec2(sin(r.y * 1.7 - t * 1.2), cos(r.x * 1.5 + t)) * .45;
    c = min(c, abs(sin(r.x) * .6 + sin(r.y + sin(r.x * .8)) * .5)); q = mat2(.80, .60, -.60, .80) * q * 1.27 + 4.;
  }
  return pow(1. - min(c * 1.7, 1.), 3.);
}

uniform sampler2DShadow uSN; uniform sampler2DShadow uSS; uniform sampler2D uSD;
float farShadow(vec3 w, vec3 n) {
  vec4 b = uMS * vec4(w + n * .5, 1.); vec3 q = b.xyz * .5 + .5; if (any(greaterThan(abs(b.xy), vec2(1.)))) return 1.; float t = uShP.y, z = q.z - .0009;
  return (texture(uSS, vec3(q.xy + vec2(-.6, -.2) * t, z)) + texture(uSS, vec3(q.xy + vec2(.6, .2) * t, z)) + texture(uSS, vec3(q.xy + vec2(-.2, .6) * t, z)) + texture(uSS, vec3(q.xy + vec2(.2, -.6) * t, z))) * .25;
}
// five taps: for grass, leaves and water
float sunShadowFast(vec3 w, vec3 n) {
  vec4 a = uMN * vec4(w + n * .045, 1.); vec3 p = a.xyz * .5 + .5; vec2 e = abs(a.xy); float edge = max(e.x, e.y); if (abs(a.z) > .99) edge = 2.; // too high up for the sharp map
  float far = edge > .88 ? farShadow(w, n) : 1.; if (edge >= 1.) return far;
  float t = uShP.x, r = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283, z = p.z - .0007; vec2 k = vec2(cos(r), sin(r)) * t * 1.35;
  float nr = (texture(uSN, vec3(p.xy, z)) + texture(uSN, vec3(p.xy + k, z)) + texture(uSN, vec3(p.xy - k, z)) + texture(uSN, vec3(p.xy + vec2(-k.y, k.x), z)) + texture(uSN, vec3(p.xy + vec2(k.y, -k.x), z))) * .2;
  return mix(nr, far, smoothstep(.88, 1., edge));
}
#if FX > 0 && !defined(FASTSH)
// crisp where things touch, softer the further the shadow falls: first looks for what blocks the sun, then blurs by its distance
float sunShadow(vec3 w, vec3 n) {
  vec3 gn = cross(dFdx(w), dFdy(w));
  vec4 a = uMN * vec4(w + n * .045, 1.); vec3 p = a.xyz * .5 + .5; vec2 e = abs(a.xy); float edge = max(e.x, e.y); if (abs(a.z) > .99) edge = 2.;
  float far = edge > .88 ? farShadow(w, n) : 1.; if (edge >= 1.) return far;
  float t = uShP.x, r = grain(gl_FragCoord.xy) * 6.283, z = p.z - .0006;
  // the slope of the surface seen from the sun, so wide blurs do not shade the surface with itself
  float gl = dot(gn, uSun); vec2 sl = abs(gl) < 1e-9 ? vec2(0.) : vec2(dot(gn, vec3(uMN[0].x, uMN[1].x, uMN[2].x)), dot(gn, vec3(uMN[0].y, uMN[1].y, uMN[2].y))) / gl; sl = clamp(sl * uShP.z, -4., 4.) * uShP.w;
  const int NB = 4 + 2 * FX, NS = 4 + 4 * FX; float zb = 0., nb = 0.;
  for (int i = 0; i < NB; i++) { float f = sqrt((float(i) + .5) / float(NB)), g = float(i) * 2.39996 + r; vec2 o = vec2(cos(g), sin(g)) * f * t * 10.; float q = 1. - textureLod(uSD, p.xy + o, 0.).r; if (q < z + dot(o, sl) - .0004) { zb += q; nb += 1.; } }
  float wide = nb < .5 ? 1.3 : clamp((z - zb / nb) * 140., 1.3, 10.), s = 0.;
  for (int i = 0; i < NS; i++) { float f = sqrt((float(i) + .5) / float(NS)), g = float(i) * 2.39996 + r; vec2 o = vec2(cos(g), sin(g)) * f * t * wide; s += texture(uSN, vec3(p.xy + o, z + dot(o, sl) - wide * .00004)); }
  return mix(s / float(NS), far, smoothstep(.88, 1., edge));
}
#else
float sunShadow(vec3 w, vec3 n) { return sunShadowFast(w, n); }
#endif
`;
