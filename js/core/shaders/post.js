// Screen-wide passes that read the depth picture: contact shade, sun shafts and mist, then a blur that respects edges.
const DEP = /* glsl */`uniform sampler2D tD; uniform vec4 uP; uniform vec2 px; uniform vec2 uR; ivec2 px2(vec2 u) { return clamp(ivec2(floor(u * uR)), ivec2(0), ivec2(uR) - 1); } float vz(vec2 u) { float d = texelFetch(tD, px2(u), 0).r; return uP.z / max(uP.w - d, 1e-7); } vec3 vp(vec2 u) { ivec2 q = px2(u); float z = uP.z / max(uP.w - texelFetch(tD, q, 0).r, 1e-7); u = (vec2(q) + .5) / uR; return vec3((u * 2. - 1.) * uP.xy * z, z); }`;

// red: light left in corners and under things. green: sun shafts. blue: sunlight caught by mist. alpha: how much mist hides
export const SHADE = /* glsl */`
precision highp sampler2DShadow; ${DEP}
uniform vec3 uS, uSun; uniform mat4 uCW, uMN, uMS; uniform sampler2DShadow uSN, uSS; uniform sampler2D uNoise; uniform float uTime, uMist;
float sunAt(vec3 w) { vec4 a = uMN * vec4(w, 1.); if (max(abs(a.x), max(abs(a.y), abs(a.z))) < .98) return texture(uSN, vec3(a.xy * .5 + .5, a.z * .5 + .4995)); vec4 b = uMS * vec4(w, 1.); return max(abs(b.x), abs(b.y)) < 1. ? texture(uSS, vec3(b.xy * .5 + .5, b.z * .5 + .499)) : 1.; }
float mistAt(vec3 w) { float n = texture2D(uNoise, w.xz * .0085 + vec2(uTime * .0035, w.y * .012)).r * .65 + texture2D(uNoise, w.xz * .031 - vec2(uTime * .006, w.y * .03)).g * .35; float y = max(w.y, 0.); return uMist * (smoothstep(.36, .64, n) * exp(-y * .055) + .5 * smoothstep(.34, .60, n) * exp(-y * .40)); }
void main() {
  vec2 C = (floor(gl_FragCoord.xy) * 2. + .5) / uR; float raw = texelFetch(tD, px2(C), 0).r, r1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), ao = 1.; vec3 p = vp(C);
  if (raw < 1. && p.z < 140.) {
    vec3 a = vp(C + vec2(px.x, 0.)) - p, b = p - vp(C - vec2(px.x, 0.)), c = vp(C + vec2(0., px.y)) - p, d = p - vp(C - vec2(0., px.y)); vec3 dx = abs(a.z) < abs(b.z) ? a : b, dy = abs(c.z) < abs(d.z) ? c : d; vec3 n = cross(dy, dx); n /= max(length(n), 1e-9);
    const int N = 6 + 4 * FX; float s = 0.;
    // every other tap stays close, for creases; the rest reach further, for rooms and eaves
    for (int i = 0; i < N; i++) { float R = (.42 + p.z * .024) * (i % 2 == 0 ? 1.25 : .42), rs = clamp(R / (p.z * uP.y * 2.), .003, .18); float f = (float(i) + r1) / float(N), t = float(i) * 2.39996 + r1 * 6.283; vec2 o = vec2(cos(t), sin(t)) * rs * (f * .85 + .15); o.x *= uP.y / uP.x; vec3 q = vp(C + o) - p; float l = dot(q, q); s += max(dot(q, n) - .0036 * p.z - .01, 0.) / (sqrt(max(l, 0.)) + .02) * smoothstep(R * R * 2.2, 0., l); }
    ao = mix(clamp(1. - s * 2.6 / float(N), 0., 1.), 1., smoothstep(70., 140., p.z)); ao *= ao;
  }
  float ry = 0.; if (uS.z > 0.) { vec2 st = (uS.xy - vUv) * .72 / 20.; vec2 u = vUv + st * r1; for (int i = 0; i < 20; i++) { ry += step(.99999, texture2D(tD, u).r) * (1. - float(i) / 26.); u += st; } vec2 q = (vUv - uS.xy) * vec2(uP.x / uP.y, 1.); ry *= uS.z / 13. * exp(-dot(q, q) * 1.5); }
  // walk from the eye to the surface, adding up mist and the sunlight that reaches it
  float glow = 0., T = 1.;
  if (uMist > 0.) {
    vec3 o = uCW[3].xyz, e = (uCW * vec4(p.xy, -p.z, 1.)).xyz - o; float L = length(e); e /= max(L, 1e-4); if (e.y < -1e-4 && o.y > 0.) L = min(L, -o.y / e.y); const int M = 6 + 5 * FX; float D = min(L, 130.), far = 0.;
    for (int i = 0; i < M; i++) { float f = (float(i) + r1) / float(M), t = f * f * D, st = (2. * f / float(M)) * D; vec3 w = o + e * t; float m = mistAt(w) * st; glow += T * m * sunAt(w); T *= exp(-m); }
    float cs = dot(e, uSun), g = .62; glow *= .30 + .55 * (1. - g * g) / pow(1. + g * g - 2. * g * cs, 1.5);
  }
  gl_FragColor = vec4(ao, ry, sqrt(clamp(glow * .5, 0., 1.)), sqrt(clamp(1. - T, 0., 1.)));
}`;

export const SOFTEN = /* glsl */`${DEP} uniform sampler2D t; void main() { vec2 h = px * .25; float z = vz(vUv - h), w = 0.; vec4 s = vec4(0.); for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) { vec2 u = vUv + vec2(float(i), float(j)) * px; float q = exp(-abs(vz(u - h) - z) * 14. / (z * .3 + 1.)) + .002; s += texture2D(t, u) * q; w += q; } gl_FragColor = s / w; }`;
