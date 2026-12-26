// Shared GLSL chunks. Terrain and wind noise have exact JavaScript twins in noise.js,
// terrain.js and wind.js so the player, the cloth and the grass all agree on one world.
import { TERRAIN, GUST } from './config.js';

const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

export const common = /* glsl */ `
#ifndef PI
#define PI 3.141592653589793
#endif
#define TAU 6.283185307179586

float sat(float x) { return clamp(x, 0.0, 1.0); }

vec2 sat(vec2 x) { return clamp(x, 0.0, 1.0); }
vec3 sat(vec3 x) { return clamp(x, 0.0, 1.0); }

// Float hash (Dave Hoskins, "Hash without Sine"). Visual detail only.
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Interleaved gradient noise: evenly spread from pixel to pixel, so a few turned
// samples average out over neighbours instead of looking like grain. Fragment only.
float igNoise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Integer-lattice value noise, bit-exact with noise.js.
uint pcgHash(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}
float latticeHash(ivec2 p) {
  uint h = pcgHash((uint(p.x) * 1597334677u) ^ (uint(p.y) * 3812015801u));
  return float(h) * (1.0 / 4294967296.0);
}
float inoise(vec2 p) {
  vec2 fl = floor(p);
  ivec2 i = ivec2(fl) + ivec2(65536);
  vec2 f = p - fl;
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = latticeHash(i);
  float b = latticeHash(i + ivec2(1, 0));
  float c = latticeHash(i + ivec2(0, 1));
  float d = latticeHash(i + ivec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// Same lattice, quintic fade: smooth enough in slope for rolling hills.
float inoise5(vec2 p) {
  vec2 fl = floor(p);
  ivec2 i = ivec2(fl) + ivec2(65536);
  vec2 f = p - fl;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = latticeHash(i);
  float b = latticeHash(i + ivec2(1, 0));
  float c = latticeHash(i + ivec2(0, 1));
  float d = latticeHash(i + ivec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

// 3D value noise, and what crystal looks like: deep colour, planes and wisps inside
// it that shift as you move past, facet edges catching the light. Fragment only.
export const solidGLSL = /* glsl */ `
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// p: a point fixed to the crystal; uv.x counts its sides, uv.y runs 0..1 along it.
// Returns the light it gives off, for albedo alb (its colour).
vec3 crystalLight(vec3 p, vec2 uv, vec3 alb, vec3 N, vec3 V, float pulse) {
  float NdV = abs(dot(N, V));
  vec3 rf = refract(-V, N, 0.62);
  // Flaws and fracture planes: flat bright sheets lying at two depths, broken off
  // where the crystal is sound; between them it clouds.
  vec3 q1 = p + rf * 0.22;
  vec3 q2 = p + rf * 0.6;
  float gate = noise3(q1 * 2.1);
  float d1 = dot(q1, vec3(1.9, 1.1, -1.4)) + noise3(q1 * 1.3) * 0.35;
  float d2 = dot(q2, vec3(-1.3, 0.8, 2.3)) + noise3(q2 * 1.7 + 4.0) * 0.3;
  float sheet = smoothstep(0.05, 0.0, abs(fract(d1) - 0.5)) * smoothstep(0.42, 0.62, gate) * 0.8
              + smoothstep(0.04, 0.0, abs(fract(d2) - 0.5)) * smoothstep(0.55, 0.38, gate) * 0.6;
  float cloud = smoothstep(0.3, 0.85, noise3(q2 * vec3(3.0, 1.6, 3.0))) * 0.6;
  float f = fract(uv.x);
  float e = min(f, 1.0 - f);
  float fw = max(fwidth(uv.x), 1e-4);
  float edge = (1.0 - smoothstep(fw * 0.4, fw * 1.2 + 0.018, e)) * (1.0 - smoothstep(0.12, 0.4, fw));
  // Each facet holds its own share of the glow.
  float facet = 0.55 + 0.9 * hash12(vec2(floor(uv.x), floor(uv.y * 1.34)) + 3.7);
  float root = 1.0 - smoothstep(0.0, 0.8, uv.y);
  vec3 deep = alb * alb * vec3(0.9, 0.85, 1.0);
  vec3 pale = mix(alb, vec3(0.75, 0.9, 1.0), 0.28);
  vec3 col = deep * facet * (0.3 + 0.9 * root + cloud);
  col += alb * sheet * 0.55;
  col += pale * edge * (0.15 + 0.5 * uv.y);
  col += pale * pow(1.0 - NdV, 4.0) * 0.4;
  return col * pulse * 0.42;
}
`;

// Fragment shaders only (derivatives).
export const specAA = /* glsl */ `
// GGX alpha squared for a roughness, widened by how fast the normal N turns across
// the pixel (specular anti-aliasing): no single pixels flashing white on bumps,
// rivets and silhouettes.
float specAlpha2(float rough, vec3 N, float floorRough) {
  float r = max(rough, floorRough);
  vec3 dx = dFdx(N);
  vec3 dy = dFdy(N);
  float variance = 0.25 * (dot(dx, dx) + dot(dy, dy));
  return min(r * r * r * r + min(2.0 * variance, 0.18), 1.0);
}
`;

export const sharedUniforms = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunDisc;
uniform vec3 uSunColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform vec3 uFogColor;
uniform vec3 uFogSunColor;
uniform float uFogDensity;
uniform float uFogFalloff;
uniform vec2 uMist;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform vec2 uWindScroll;
uniform float uArena; // 0 on the hilltop, 1 inside a boss arena
uniform vec4 uPtPos[4]; // point lights: position, radius (0 = off)
uniform vec4 uPtCol[4]; // colour x intensity
uniform vec3 uEnvSky; // what polished surfaces see above and below, in an arena
uniform vec3 uEnvGround;
uniform float uFlashLight; // lightning: a brief cold flood of light
uniform vec3 uBackLight; // what stands behind the scene (a window, a furnace): rims everything before it
`;

// Local lights in the arenas: torches, furnaces, crystals, a lure in the dark.
export const lights = /* glsl */ `
vec3 pointLights(vec3 p, vec3 N, vec3 V, vec3 alb, float rough, float wrap) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 L = uPtPos[i];
    if (L.w <= 0.0) continue;
    vec3 d = L.xyz - p;
    float d2 = dot(d, d);
    float r2 = L.w * L.w;
    if (d2 >= r2) continue;
    float k = 1.0 - d2 / r2;
    float att = k * k / (1.0 + d2 * 0.35);
    vec3 l = d * inversesqrt(max(d2, 1e-4));
    float ndl = max((dot(N, l) + wrap) / (1.0 + wrap), 0.0);
    vec3 h = normalize(l + V);
    float spec = pow(max(dot(N, h), 0.0), mix(90.0, 6.0, rough)) * (1.0 - rough) * 0.6;
    sum += uPtCol[i].rgb * att * (alb * ndl + spec * ndl);
  }
  return sum;
}
`;

const v2 = (a) => `vec2(${f(a[0])}, ${f(a[1])})`;
const ridgeA = TERRAIN.ridges.map(([x1, z1, x2, z2]) => `vec4(${f(x1)}, ${f(z1)}, ${f(x2 - x1)}, ${f(z2 - z1)})`);
const ridgeB = TERRAIN.ridges.map(([, , , , r1, r2, h1, h2]) => `vec4(${f(r1)}, ${f(r2)}, ${f(h1)}, ${f(h2)})`);
const ridgeInv = TERRAIN.ridges.map(([x1, z1, x2, z2]) => f(1 / ((x2 - x1) ** 2 + (z2 - z1) ** 2)));
const islands = TERRAIN.islands.map((v) => `vec4(${v.map(f).join(', ')})`);

// Keep in sync with terrainHeight() in terrain.js.
export const terrain = /* glsl */ `
#define NRIDGE ${TERRAIN.ridges.length}
#define NISLAND ${TERRAIN.islands.length}
const vec4 RIDGE_A[NRIDGE] = vec4[NRIDGE](${ridgeA.join(', ')});
const vec4 RIDGE_B[NRIDGE] = vec4[NRIDGE](${ridgeB.join(', ')});
const float RIDGE_INV[NRIDGE] = float[NRIDGE](${ridgeInv.join(', ')});
const vec4 ISLANDS[NISLAND] = vec4[NISLAND](${islands.join(', ')});

float terrainRolling(vec2 p) {
  vec2 q = (p + ${v2(TERRAIN.offset)}) * (1.0 / 240.0);
  float h = (inoise5(q) - 0.5) * 26.0;
  q = mat2(0.8, 0.6, -0.6, 0.8) * q * 2.3 + vec2(3.1, 1.7);
  h += (inoise5(q) - 0.5) * 9.0;
  q = mat2(0.8, 0.6, -0.6, 0.8) * q * 2.4 + vec2(-1.3, 5.2);
  h += (inoise5(q) - 0.5) * 2.6;
  q = mat2(0.8, 0.6, -0.6, 0.8) * q * 2.5 + vec2(7.7, -2.4);
  h += (inoise5(q) - 0.5) * 0.8;
  return h;
}

float terrainSmax(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}

float terrainMound(float t) {
  float u = max(1.0 - t * t, 0.0);
  return u * u;
}

// The coast beyond the hilltop: the seabed, headlands and islands.
float terrainCoast(vec2 p, float h, float n) {
  h = terrainSmax(h, ${f(TERRAIN.seabed)} + n * 0.5, 30.0);
  float crag = 1.0 - abs(inoise5(p * (1.0 / 640.0) + vec2(19.0, 7.0)) * 2.0 - 1.0);
  crag = 0.6 + 0.6 * crag + (inoise5(p * (1.0 / 230.0) + vec2(-5.0, 11.0)) - 0.5) * 0.35;
  for (int i = 0; i < NRIDGE; i++) {
    vec4 A = RIDGE_A[i];
    vec4 B = RIDGE_B[i];
    vec2 q = p - A.xy;
    float t = clamp(dot(q, A.zw) * RIDGE_INV[i], 0.0, 1.0);
    float dist = length(q - A.zw * t);
    float r = mix(B.x, B.y, t);
    if (dist < r) {
      float peak = mix(B.z, B.w, t) * crag;
      h = terrainSmax(h, -120.0 + (peak + 120.0) * terrainMound(dist / r), 40.0);
    }
  }
  for (int i = 0; i < NISLAND; i++) {
    vec4 I = ISLANDS[i];
    float dist = length(p - I.xy);
    if (dist < I.z) h = terrainSmax(h, -120.0 + (I.w * crag + 120.0) * terrainMound(dist / I.z), 40.0);
  }
  // Spurs and gullies on the high ground.
  float rid = 1.0 - abs(inoise5(p * (1.0 / 170.0) + vec2(3.0, -9.0)) * 2.0 - 1.0);
  h += (rid - 0.55) * 46.0 * smoothstep(90.0, 320.0, h);
  return h;
}

float terrainHeight(vec2 p) {
  float n = terrainRolling(p);
  vec2 d = p - ${v2(TERRAIN.sunH.map((v) => v * TERRAIN.crest))};
  float a = dot(d, ${v2(TERRAIN.sunH)});
  // The hill: a broad dome just ahead of the spawn, rolling over and falling to the sea
  // on three sides, and running back into the plateau inland.
  float b = dot(d, ${v2(TERRAIN.right)});
  float rp = max(length(vec2(a, b * ${f(TERRAIN.across)})) - ${f(TERRAIN.flat)}, 0.0);
  // The coast curves out on either side, so the bay's arms stay land.
  float fall = ${f(TERRAIN.slope)} * (sqrt(rp * rp + ${f(TERRAIN.round * TERRAIN.round)}) - ${f(TERRAIN.round)}) * smoothstep(-450.0, -50.0, a - b * b * 0.0004);
  // Inland the ground climbs gently toward the mountains.
  float ip = max(-a - 300.0, 0.0);
  float climb = 0.05 * (sqrt(ip * ip + 40000.0) - 200.0);
  float r2 = dot(p, p);
  // Smooth on the hilltop, livelier further out.
  float detail = 0.3 + 0.7 * smoothstep(150.0, 600.0, sqrt(r2));
  float knoll = ${f(TERRAIN.knoll)} * exp(-r2 * ${f(1 / (2 * TERRAIN.knollRadius * TERRAIN.knollRadius))});
  float h = ${f(TERRAIN.top)} - fall + climb + knoll + n * detail;
  if (r2 > ${f(TERRAIN.near * TERRAIN.near)}) h = terrainCoast(p, h, n);
  return h;
}

vec3 terrainNormal(vec2 p) {
  float e = 0.6;
  float hx = terrainHeight(p + vec2(e, 0.0)) - terrainHeight(p - vec2(e, 0.0));
  float hz = terrainHeight(p + vec2(0.0, e)) - terrainHeight(p - vec2(0.0, e));
  return normalize(vec3(-hx, 2.0 * e, -hz));
}

// Soft shadows the hills cast across each other (1 = sunlit).
float terrainSunVis(vec3 p) {
  vec2 d = normalize(uSunDir.xz);
  float tanSun = uSunDir.y / length(uSunDir.xz);
  float m = -1.0;
  m = max(m, (terrainHeight(p.xz + d * 7.0) - p.y) / 7.0);
  m = max(m, (terrainHeight(p.xz + d * 22.0) - p.y) / 22.0);
  m = max(m, (terrainHeight(p.xz + d * 60.0) - p.y) / 60.0);
  return 1.0 - smoothstep(tanSun - 0.04, tanSun + 0.01, m);
}
`;

// Keep in sync with Wind.gustAt() in wind.js: both read the same gust texture.
export const wind = /* glsl */ `
uniform sampler2D uGustTex;
float windGust(vec2 p) {
  vec2 q = p - uWindScroll;
  vec2 d = uWindDir;
  vec2 r = vec2(dot(q, d), dot(q, vec2(-d.y, d.x)));
  const float k = ${(1 / GUST.cells).toFixed(6)};
  float n = textureLod(uGustTex, r * vec2(0.060, 0.024) * k, 0.0).r * 0.62
          + textureLod(uGustTex, (r * vec2(0.15, 0.07) + vec2(17.0, 3.0)) * k, 0.0).r * 0.38;
  return smoothstep(0.26, 0.8, n);
}
`;

export const atmosphere = /* glsl */ `
// Colour of the air in direction v: dim, cool grey away from the sun, deepening to
// orange and then molten gold toward it.
vec3 hazeColor(vec3 v) {
  float s = dot(v, uSunDisc);
  vec3 c = mix(uFogColor, uFogSunColor, pow(s * 0.5 + 0.5, 15.0));
  c += uFogSunColor * (0.3 * pow(sat(s), 30.0) + 0.9 * pow(sat(s), 160.0));
  return c;
}

// Optical depth of an exponential layer (density a at y = 0, falloff k) along the
// segment from the camera to wp.
float fogLayer(vec3 d, float dist, float a, float k) {
  float ky = k * d.y;
  float t = abs(ky) > 1e-4 ? (1.0 - exp(-ky)) / ky : 1.0;
  return a * exp(-k * cameraPosition.y) * dist * max(t, 0.0);
}

// Height fog: a broad haze that thins with altitude, and a low mist over the sea.
float fogAmount(vec3 wp) {
  vec3 d = wp - cameraPosition;
  float dist = length(d);
  float od = fogLayer(d, dist, uFogDensity, uFogFalloff) + fogLayer(d, dist, uMist.x, uMist.y);
  return 1.0 - exp(-od);
}

vec3 applyFog(vec3 col, vec3 wp) {
  vec3 v = normalize(wp - cameraPosition);
  return mix(col, hazeColor(v), fogAmount(wp));
}
`;

// Sunlight and what stands in its way. Fragment shaders only.
//   uShadowMap  everyone who moves (the samurai, his foes), redrawn every frame
//   uSunMap     the hall itself, drawn once on entering (see sunmap.js)
//   uSunTint    what colour the light is after passing its windows
export const shadow = /* glsl */ `
uniform sampler2D uShadowMap;
uniform vec4 uShadowParams; // x: map width (m), y: depth range (m), z: caster depth (0..1), w: enabled
uniform highp sampler2D uSunMap;
uniform sampler2D uSunTint;
uniform mat4 uSunMat;
uniform vec4 uSunMapP; // x: map width (m), y: depth range (m), z: texels across, w: enabled
uniform vec2 uShadowTaps; // how many looks at the map: to find what casts, and to soften
uniform vec2 uSunSoft; // how fast penumbras widen per metre: for the living, for the hall

// Contact-hardening shadow: sharp where a foot meets the ground, softer the further
// the light has run past whoever casts it, like a real sun shadow.
float charShadow(vec3 sc) {
  if (uShadowParams.w < 0.5) return 1.0;
  if (sc.x < 0.002 || sc.x > 0.998 || sc.y < 0.002 || sc.y > 0.998 || sc.z >= 1.0) return 1.0;
  float bias = 0.03 / uShadowParams.y;
  float most = max(sc.z - uShadowParams.z, 0.0) * uShadowParams.y + 1.5;
  float rot = igNoise(gl_FragCoord.xy) * TAU;
  float search = min(most * uSunSoft.x + 0.03, 0.8) / uShadowParams.x;
  float sum = 0.0;
  float n = 0.0;
  for (int i = 0; i < 6; i++) {
    if (float(i) >= uShadowTaps.x) break;
    float fi = float(i) + 0.5;
    float a = fi * 2.39996 + rot;
    float d = textureLod(uShadowMap, sc.xy + vec2(cos(a), sin(a)) * sqrt(fi / uShadowTaps.x) * search, 0.0).r;
    if (d < sc.z - bias) { sum += d; n += 1.0; }
  }
  if (n < 0.5) return 1.0;
  float behind = (sc.z - sum / n) * uShadowParams.y;
  float radius = min(behind * uSunSoft.x + 0.01, 0.8) / uShadowParams.x;
  float lit = 0.0;
  for (int i = 0; i < 10; i++) {
    if (float(i) >= uShadowTaps.y) break;
    float fi = float(i) + 0.5;
    float a = fi * 2.39996 + rot;
    float d = textureLod(uShadowMap, sc.xy + vec2(cos(a), sin(a)) * sqrt(fi / uShadowTaps.y) * radius, 0.0).r;
    lit += step(sc.z - bias, d);
  }
  return mix(lit / uShadowTaps.y, 1.0, smoothstep(26.0, 40.0, behind));
}

// The hall's shadows, from the average depth (and its spread) of everything the light
// meets: one read gives a shadow already as soft as wished, with no grain in it.
float sunCheb(vec4 t, float z) {
  vec2 m = t.xy + t.zw * (1.0 / 256.0);
  float v = max(m.y - m.x * m.x, 0.0) + 2e-6;
  float d = z - m.x;
  float p = v / (v + d * d);
  return d <= 0.0 ? 1.0 : sat((p - 0.22) / 0.78);
}
vec3 hallSun(vec3 p, vec3 N) {
  if (uSunMapP.w < 0.5) return vec3(1.0);
  vec4 q = uSunMat * vec4(p + N * 0.09, 1.0);
  vec2 uv = q.xy;
  if (uv.x < 0.003 || uv.x > 0.997 || uv.y < 0.003 || uv.y > 0.997) return vec3(0.0);
  float z = q.z - 0.02 / uSunMapP.y;
  float texel = uSunMapP.x / uSunMapP.z;
  // How far off, on the whole, is what blocks it?
  vec4 w = textureLod(uSunMap, uv, 4.5);
  float m = w.x + w.z * (1.0 / 256.0);
  float pw = sunCheb(w, z);
  // All in the open or all in the dark, as most of a hall is: no need to look closer.
  if (pw < 0.002) return vec3(0.0);
  if (pw > 0.999) return textureLod(uSunTint, uv, 0.0).rgb;
  float zo = pw > 0.97 ? z : clamp((m - pw * z) / max(1.0 - pw, 0.03), 0.0, z);
  float wide = clamp((z - zo) * uSunMapP.y * uSunSoft.y, texel, texel * 40.0);
  float lod = max(log2(wide / texel) - 0.5, 0.0);
  float o = 0.5 * exp2(lod) / uSunMapP.z;
  float vis = (sunCheb(textureLod(uSunMap, uv + vec2(o, o * 0.4), lod), z)
             + sunCheb(textureLod(uSunMap, uv + vec2(-o * 0.4, o), lod), z)
             + sunCheb(textureLod(uSunMap, uv + vec2(-o, -o * 0.4), lod), z)
             + sunCheb(textureLod(uSunMap, uv + vec2(o * 0.4, -o), lod), z)) * 0.25;
  return vis * textureLod(uSunTint, uv, max(lod - 1.0, 0.0)).rgb;
}
`;

// A still picture of the world upside down (see mirror.js), read where a surface
// reflects. Fragment shaders only.
export const mirrorGLSL = /* glsl */ `
uniform sampler2D uMirror;
uniform mat4 uMirrorMat;
uniform vec4 uMirrorP; // x: height of the mirror, y: enabled, z: levels of blur
// lean: how the surface tilts from level (N.xz); far: metres to the camera;
// blur: 0 a still pool .. 1 damp rough stone.
vec3 mirrorAt(vec3 p, vec2 lean, float far, float blur) {
  vec2 q = p.xz + lean * (0.6 + far * 0.55);
  vec4 c = uMirrorMat * vec4(q.x, uMirrorP.x, q.y, 1.0);
  vec2 uv = clamp(c.xy / max(c.w, 1e-3), 0.003, 0.997);
  return textureLod(uMirror, uv, blur * uMirrorP.z).rgb;
}
`;

// How light behaves at a surface, shared by the halls and everyone in them.
// Fragment shaders only (needs common).
export const lightingGLSL = /* glsl */ `
// Light that enters skin, wax or flesh wanders before it leaves: red furthest, blue
// hardly at all, so the edge of shadow glows. s: how far each colour carries.
vec3 scatterDiffuse(float ndl, vec3 s) {
  vec3 w = sat(s);
  vec3 x = sat((vec3(ndl) + w) / ((1.0 + w) * (1.0 + w)));
  return x * mix(vec3(1.0), x * (3.0 - 2.0 * x) * 1.15, w * 0.35);
}
// ...and some comes right through where it is thin. L: toward the light.
float throughLight(vec3 N, vec3 V, vec3 L, float spread) {
  vec3 h = normalize(L + N * 0.35);
  float v = sat(dot(V, -h));
  return pow(v, spread) * (0.4 + 0.6 * sat(0.45 - dot(N, L)));
}
// Fresnel, softened on rough things.
float schlick(float f0, float c, float rough) {
  float x = 1.0 - c;
  float x2 = x * x;
  return f0 + (max(1.0 - rough, f0) - f0) * x2 * x2 * x;
}
// Reflections cannot reach down into what the diffuse light barely reaches.
float specOcclusion(float ndv, float ao, float rough) {
  return sat(pow(ndv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao);
}
`;
