// Post-processing shaders: bloom, light shafts, anti-aliasing and the final grade.

export const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export const DOWN = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst, uThreshold;
vec3 s(vec2 o) { return min(texture2D(tSrc, vUv + o * uTexel).rgb, vec3(40.0)); }
float w(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * uFirst); }
void main() {
  vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0)), f = s(vec2(2, 0));
  vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2)), j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
  vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * w(g0), w1 = 0.125 * w(g1), w2 = 0.125 * w(g2), w3 = 0.125 * w(g3), w4 = 0.125 * w(g4);
  vec3 o = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
  if (uFirst > 0.5) {
    float br = max(o.r, max(o.g, o.b));
    float soft = clamp(br - uThreshold * 0.5, 0.0, uThreshold);
    soft = soft * soft / (2.0 * uThreshold + 1e-4);
    o *= max(soft, br - uThreshold) / max(br, 1e-4);
  }
  gl_FragColor = vec4(o, 1.0);
}`;

// light shafts: smear the bright sky around the sun outward from its screen position
export const SHAFT = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec4 uRect[2]; uniform vec3 uSunUv[2]; uniform float uAspect;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 sum = vec3(0.0);
  for (int v = 0; v < 2; v++) {
    vec4 r = uRect[v];
    if (r.z <= 0.0 || vUv.x < r.x || vUv.y < r.y || vUv.x > r.x + r.z || vUv.y > r.y + r.w || uSunUv[v].z <= 0.0) continue;
    vec2 to = (uSunUv[v].xy - vUv);
    float len = length(to * vec2(uAspect, 1.0));
    vec2 stp = to * min(1.0, 0.75 / max(len, 1e-3)) / 22.0;
    vec2 p = vUv + stp * hash(gl_FragCoord.xy);
    float w = 1.0;
    for (int i = 0; i < 22; i++) {
      vec2 q = clamp(p, r.xy, r.xy + r.zw);
      float near = smoothstep(0.42, 0.0, length((uSunUv[v].xy - q) * vec2(uAspect, 1.0)));
      sum += min(texture2D(tSrc, q).rgb, vec3(6.0)) * near * w;
      p += stp; w *= 0.955;
    }
    sum *= uSunUv[v].z * smoothstep(1.15, 0.1, len);
  }
  gl_FragColor = vec4(sum / 22.0, 1.0);
}`;

export const FINAL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene, tBloom, tShaft;
uniform vec2 uTexel;
uniform vec4 uRect[2];
uniform float uExposure, uBloom, uShaftAmt, uTime, uSharpen, uFade, uFxaa;
vec3 aces(vec3 v) {
  v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  v = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b);
  return clamp(v, 0.0, 1.0);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 src(vec2 uv) { return texture2D(tScene, uv).rgb; }
vec3 tl(vec3 c) { return c / (1.0 + luma(c)); }
vec3 fxaa(vec2 uv) {
  vec3 m = src(uv);
  float lm = luma(tl(m)), lNW = luma(tl(src(uv + uTexel * vec2(-1, -1)))), lNE = luma(tl(src(uv + uTexel * vec2(1, -1))));
  float lSW = luma(tl(src(uv + uTexel * vec2(-1, 1)))), lSE = luma(tl(src(uv + uTexel * vec2(1, 1))));
  float mn = min(lm, min(min(lNW, lNE), min(lSW, lSE))), mx = max(lm, max(max(lNW, lNE), max(lSW, lSE)));
  if (mx - mn < max(0.03, mx * 0.125)) return m;
  vec2 d = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float k = 1.0 / (min(abs(d.x), abs(d.y)) + max((lNW + lNE + lSW + lSE) * 0.03, 0.008));
  d = clamp(d * k, -6.0, 6.0) * uTexel;
  return 0.5 * (src(uv + d * -0.1667) + src(uv + d * 0.1667));
}
void main() {
  vec3 c = uFxaa > 0.5 ? fxaa(vUv) : src(vUv);
  if (uSharpen > 0.0) {
    vec3 n = src(vUv + vec2(uTexel.x, 0.0)) + src(vUv - vec2(uTexel.x, 0.0)) + src(vUv + vec2(0.0, uTexel.y)) + src(vUv - vec2(0.0, uTexel.y));
    vec3 sh = c + (c - n * 0.25) * uSharpen;
    c = clamp(sh, c * 0.6, c * 1.5);
  }
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c += texture2D(tShaft, vUv).rgb * uShaftAmt;
  vec2 local = vUv;
  for (int v = 0; v < 2; v++) {
    vec4 r = uRect[v];
    if (r.z > 0.0 && vUv.x >= r.x && vUv.y >= r.y && vUv.x <= r.x + r.z && vUv.y <= r.y + r.w) local = (vUv - r.xy) / r.zw;
  }
  vec2 q = local - 0.5;
  c *= mix(1.0, 0.72, smoothstep(0.18, 0.62, dot(q, q) * 1.35));
  c = aces(c * uExposure * 1.55);
  // grade: gentle S-curve, richer colour, warm lights against cool shadows
  float l = luma(c);
  c = mix(vec3(l), c, 0.97);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  c += vec3(0.012, 0.003, -0.012) * smoothstep(0.35, 0.95, l) + vec3(-0.006, 0.0, 0.01) * (1.0 - smoothstep(0.0, 0.35, l)) * smoothstep(0.0, 0.06, l); // black stays black
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(0.06711056, 0.00583715))));
  c += (n - 0.5) / 255.0 * 1.5;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;
