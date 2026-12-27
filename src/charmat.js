import * as THREE from 'three';
import { common, sharedUniforms, atmosphere, shadow, lights, specAA, solidGLSL, lightingGLSL } from './glsl.js';
import { surfaceGLSL } from './surface.js';
import { lightVolumeGLSL } from './lightvolume.js';

// ---------------------------------------------------------------------------
// One material for a whole character. Every vertex carries its own albedo and
// surface type (cloth, skin, straw, lacquer, steel...), so a figure draws in a
// single skinned call. Shading: soft cloth with woven bump detail, GGX for
// lacquer and steel, a molten rim of sunlight around the silhouette, the kasa's
// shadow on the face, and a hit flash.
// ---------------------------------------------------------------------------

// Surface patterns (aPat.x).
export const PAT = {
  none: 0,
  straw: 1, // uv = (angle / 2pi, radius): radial reeds and binding rings
  stripe: 2, // uv.x in metres around: hakama pinstripes
  wrap: 3, // uv = (angle / 2pi, metres along): diamond tsuka-ito over rayskin
  plates: 4, // uv.y in metres along: lacquered kote plates
  gaiter: 5, // diagonal kyahan wraps
  lames: 6, // armour lames with red lacing
  hamon: 7, // uv.x across the blade (0 spine .. 1 edge): frosted temper line
  face: 8, // uv = face coordinates in metres (x across, y up from the eye line): eyes, brows, lips
  brocade: 9, // uv in metres of cloth: a dark damask of medallions and vines
  cloak: 10, // damask, with a torn hem and the odd hole (uv.y = metres above the hem)
  // Monsters and machines (uv in metres unless noted).
  glow: 11, // pure light: albedo x rim value x uGlow (eyes, lures, furnaces)
  scales: 12, // overlapping scales with an oily sheen
  brass: 13, // brushed brass plates, rivets, verdigris in the seams
  crystal: 14, // faceted crystal with a cold fire inside (rim value = glow)
  bone: 15, // ivory, pitted and cracked (teeth, horns, skulls)
  flesh: 16, // wet skin, mottled; suckers along the underside (uv.x = around, 0..1)
  armor: 17, // dark hammered steel, scratched, bright on the worn edges
  hide: 18, // short black hair, split by glowing cracks (rim value = glow)
  hair: 20, // uv.x = across a lock (whole numbers apart), uv.y = root 0 .. tip 1
  eye: 21, // uv = position on the eyeball in radii
  strap: 22, // harness leather: uv.x = across 0..1, uv.y in metres along
  weave: 23, // rough plain-woven cloth, uv in metres
  leather: 19, // craggy living skin, wrinkled and pored in the model's own space (bump = how fine)
};

const vert = /* glsl */ `
#include <skinning_pars_vertex>
attribute vec3 aColor;
attribute vec4 aMat;
attribute vec2 aPat;
varying vec3 vWorld;
centroid varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vMat;
varying vec2 vPatRim;
varying vec3 vBind;
void main() {
  vBind = position;
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #ifdef USE_INSTANCING
  transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
  objectNormal = mat3(instanceMatrix) * objectNormal;
  #endif
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * objectNormal);
  vUv = uv;
  vColor = aColor;
  #ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
  #endif
  vMat = aMat;
  vPatRim = aPat;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const frag = /* glsl */ `
${common}
${specAA}
${solidGLSL}
${lightVolumeGLSL}
${sharedUniforms}
${atmosphere}
${shadow}
${lights}
${surfaceGLSL}
${lightingGLSL}
uniform mat4 uShadowMatrix;
uniform float uInMirror;
uniform vec3 uHero;
uniform vec3 uFill;
uniform float uCrest;
const bool uCrestFront = false; // (the cloth is wound the other way: its back is the outside)
uniform vec4 uWade; // caustic light: colour, and the height of the water it dances over
uniform float uGroundY;
uniform vec4 uHat;
uniform vec4 uFlash;
uniform vec4 uGlow;
varying vec3 vWorld;
centroid varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vMat;
varying vec2 vPatRim;
varying vec3 vBind;

// What polished steel sees: bright hazy sky above, the sunlit golden field below
// (or, in an arena, the hall around it).
vec3 envColor(vec3 r) {
  if (uArena > 0.5) {
    // A hall has a horizon, dark walls and bright openings: broken, stretched shapes
    // sliding over the metal, not one smooth gradient.
    vec3 e = mix(uEnvGround, uEnvSky, smoothstep(-0.3, 0.35, r.y));
    float shapes = noise3(r * vec3(3.2, 6.0, 3.2) + 2.0) * 0.65 + noise3(r * vec3(8.0, 13.0, 8.0)) * 0.35;
    return e * (0.25 + 2.2 * smoothstep(0.38, 0.72, shapes));
  }
  vec3 sky = mix(hazeColor(r), vec3(0.6, 0.78, 1.15), smoothstep(0.1, 0.8, r.y));
  vec3 field = mix(vec3(1.05, 0.72, 0.36), uFogSunColor * 0.5, pow(sat(dot(r, uSunDir)), 3.0));
  return mix(field, sky, smoothstep(-0.12, 0.04, r.y));
}

// Bump mapping from a procedural height (surface-gradient form, no tangents needed).
vec3 bumpNormal(vec3 N, float h) {
  vec3 dpdx = dFdx(vWorld);
  vec3 dpdy = dFdy(vWorld);
  float dhdx = dFdx(h);
  float dhdy = dFdy(h);
  vec3 r1 = cross(dpdy, N);
  vec3 r2 = cross(N, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = sign(det) * (dhdx * r1 + dhdy * r2);
  return normalize(abs(det) * N - grad);
}

// Soft folds and a coarse weave, laid out in metres of cloth.
float fabricHeight(vec2 p) {
  float folds = vnoise(vec2(p.x * 16.0, p.y * 3.5)) * 0.7 + vnoise(vec2(p.x * 41.0, p.y * 9.0)) * 0.3;
  // The weave fades out before it is finer than a pixel, or it would crawl.
  float weave = vnoise(p * vec2(230.0, 210.0)) * (1.0 - smoothstep(0.25, 0.7, length(fwidth(p)) * 230.0));
  return folds * 0.006 + weave * 0.0007;
}

// Damask: medallions in a half-drop repeat, linked by a diamond trellis of vines,
// woven in a slightly paler, sheenier thread. Fades to its average when too fine to see.
float damask(vec2 uv) {
  vec2 g = uv * 25.0;
  vec2 cell = floor(g);
  vec2 f = fract(g + vec2(0.5 * mod(cell.y, 2.0), 0.0)) - 0.5;
  float r = length(f);
  float ang = atan(f.y, f.x);
  float petals = 0.5 + 0.5 * cos(ang * 5.0 + r * 9.0);
  float medallion = (1.0 - smoothstep(0.3, 0.34, r)) * smoothstep(0.05, 0.12, r) * smoothstep(0.35, 0.65, petals + 0.25 * sin(r * 40.0));
  float vine = 1.0 - smoothstep(0.0, 0.035, abs(abs(f.x) + abs(f.y) - 0.46));
  float m = max(medallion, vine * 0.7);
  float fw = length(fwidth(g));
  return mix(m, 0.22, smoothstep(0.25, 0.7, fw));
}

// How far p lies up inside the cone of the hat: 1 beneath it, 0 on or above it.
float inHat(vec3 p, vec3 n, bool isHat) {
  float up = (p.y - uHat.y) / uHat.w;
  float r = length(p.xz - uHat.xz) / uHat.w;
  if (isHat) return n.y < 0.0 ? 1.0 : 0.0;
  return (1.0 - smoothstep(0.0, 0.02, up - 0.25 + 0.27 * r)) * step(r, 0.95);
}

// The brim shades whatever sits beneath it from the sun.
float hatShadow(vec3 p, vec3 n, bool isHat) {
  if (uHat.w <= 0.0) return 1.0;
  float dy = uHat.y - p.y;
  if (dy <= 0.0 || isHat) return 1.0 - inHat(p, n, isHat);
  vec3 q = p + uSunDir * (dy / max(uSunDir.y, 0.05));
  return smoothstep(uHat.w * 0.8, uHat.w * 1.02, length(q.xz - uHat.xz));
}

// ...and hides most of the sky from the face and neck beneath it.
float hatOcclusion(vec3 p, vec3 n, bool isHat) {
  if (uHat.w <= 0.0) return 1.0;
  float dy = uHat.y - p.y;
  if (dy <= 0.0 || isHat) return 1.0 - 0.7 * inHat(p, n, isHat);
  float inside = 1.0 - smoothstep(uHat.w * 0.55, uHat.w * 1.1, length(p.xz - uHat.xz));
  return 1.0 - 0.58 * inside * (1.0 - smoothstep(0.2, 0.55, dy));
}

// A surface map laid onto coordinates fixed to the body (three planes, each turned to
// follow the limb): returns how the normal leans, roughness and height.
vec4 bodyMap(vec3 q, vec3 N, float layer, out vec3 lean) {
  vec3 nb = abs(normalize(cross(dFdx(q), dFdy(q)) + 1e-9));
  vec3 w = max(nb - 0.3, 0.0);
  w /= max(w.x + w.y + w.z, 1e-4);
  vec3 dx = dFdx(q);
  vec3 dy = dFdy(q);
  vec4 sum = vec4(0.0);
  lean = vec3(0.0);
  vec3 T;
  vec3 B;
  if (w.x > 0.02) { vec4 s = surfG(q.zy, dx.zy, dy.zy, layer); uvFrame(N, vWorld, q.zy, T, B); lean += (T * s.x + B * s.y) * w.x; sum += s * w.x; }
  if (w.y > 0.02) { vec4 s = surfG(q.xz, dx.xz, dy.xz, layer); uvFrame(N, vWorld, q.xz, T, B); lean += (T * s.x + B * s.y) * w.y; sum += s * w.y; }
  if (w.z > 0.02) { vec4 s = surfG(q.xy, dx.xy, dy.xy, layer); uvFrame(N, vWorld, q.xy, T, B); lean += (T * s.x + B * s.y) * w.z; sum += s * w.z; }
  return sum;
}

void main() {
  vec3 Ng = normalize(vNormal);
  if (!gl_FrontFacing) Ng = -Ng;
  vec3 N = Ng;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = uSunDir;
  vec3 alb = vColor;
  float rough = vMat.x;
  float metal = vMat.y;
  float trans = vMat.z;
  float bump = vMat.w;
  int pat = int(vPatRim.x + 0.5);
  float rimAmt = vPatRim.y;
  vec3 emit = vec3(0.0);
  float sheen = 0.0;
  float cav = 1.0; // light that reaches down into folds and pits
  vec3 scat = vec3(0.16); // how far light wanders under the surface: red, green, blue
  // The surface map this material wears: layer, tiles per metre, strength, on the body
  // (bosses' hides) or on its own coordinates.
  float mapLayer = -1.0;
  float mapScale = 1.0;
  float mapK = 0.0;
  bool mapBody = false;

  if (pat == 1) {
    // Split cane in a twill: each strip floats over two and dives under two, stepping
    // one along from row to row; twice as many ways round toward the rim.
    float rr = vUv.y;
    float su = vUv.x * (rr < 0.085 ? 48.0 : rr < 0.17 ? 96.0 : 192.0);
    float band = rr * 96.0;
    vec2 ci = floor(vec2(su, band));
    vec2 cf = vec2(su, band) - ci;
    float m = mod(ci.x + ci.y, 4.0);
    bool over = m < 2.0;
    float prof = over ? cf.y : cf.x;
    float along = over ? (m + cf.x) * 0.5 : (m - 2.0 + cf.y) * 0.5;
    float strip = smoothstep(0.0, 0.2, prof) * (1.0 - smoothstep(0.8, 1.0, prof));
    float dive = smoothstep(0.0, 0.16, along) * (1.0 - smoothstep(0.84, 1.0, along));
    float fibre = vnoise(over ? vec2(su * 1.3, band * 11.0) : vec2(su * 11.0, band * 1.3));
    float own = hash12(over ? vec2(ci.y, floor((ci.x + ci.y) * 0.25)) : vec2(ci.x + 57.0, floor((ci.x + ci.y) * 0.25)));
    float shade = mix(0.25, 1.0, strip) * mix(0.5, 1.0, dive) * (0.8 + 0.4 * own) * (0.82 + 0.36 * fibre);
    float fw = max(fwidth(band), 0.35 * length(fwidth(vWorld)) * 96.0);
    float far = smoothstep(0.3, 0.85, fw);
    alb *= mix(shade * 1.25, 0.8, far);
    N = bumpNormal(N, strip * dive * 0.0012 * (1.0 - far));
  } else if (pat == 9) {
    mapLayer = SURF_CLOTH; mapScale = 4.6; mapK = 0.8;
    float m = damask(vUv);
    alb = mix(alb, alb * 1.4 + vec3(0.008, 0.008, 0.009), m * 0.32);
    rough = mix(rough, 0.6, m * 0.5);
  } else if (pat == 10) {
    // A traveller's cloak: damask worn thin, the hem torn into tatters, a few holes.
    mapLayer = SURF_CLOTH; mapScale = 3.6; mapK = 0.9;
    float hem = vUv.y;
    float n = vnoise(vec2(vUv.x * 16.0, 0.0)) * 0.6 + vnoise(vec2(vUv.x * 43.0, 3.0)) * 0.4;
    float tear = 0.015 + 0.12 * n * n + 0.2 * smoothstep(0.9, 1.0, vnoise(vec2(vUv.x * 7.0, 7.0)));
    #ifdef TORN
    if (hem < tear || (hem < 0.45 && vnoise(vUv * vec2(15.0, 11.0) + 5.0) > 0.87)) discard;
    #endif
    float m = damask(vUv);
    alb = mix(alb, alb * 1.4 + vec3(0.006), m * 0.3);
    alb *= mix(0.72, 1.0, smoothstep(0.0, 0.06, hem - tear));
    if (uCrest > 0.5) {
      if (gl_FrontFacing == uCrestFront) {
        // His crest, brushed on by hand and faded by the road: a maple leaf in a ring.
        vec2 c = (vUv - vec2(0.75, 0.56)) / 0.2;
        float r = length(c);
        float a = atan(c.x, c.y);
        float dry = vnoise(vUv * vec2(150.0, 60.0)) * 0.6 + vnoise(vUv * 26.0) * 0.4;
        float e = max(fwidth(r), 0.004) * 1.2;
        float w = 0.085 * (0.72 + 0.5 * sin(a * 0.5 + 2.2)) + 0.012;
        float ring = 1.0 - smoothstep(w - e, w + e, abs(r - 0.88));
        float lobes = pow(abs(cos(a * 2.5)), 0.9) * (0.62 + 0.38 * cos(a * 0.5)) * (1.0 + 0.09 * cos(a * 27.5));
        float leaf = 1.0 - smoothstep(-e, e, r - (0.12 + 0.52 * lobes) * step(abs(a), 2.75));
        leaf = max(leaf, (1.0 - smoothstep(0.03 - e, 0.03 + e, abs(c.x + 0.05 * c.y))) * step(c.y, 0.0) * step(-0.62, c.y));
        float ink = max(ring, leaf) * smoothstep(0.24, 0.5, dry + 0.12);
        alb = vec3(0.21, 0.0125, 0.015) * (0.8 + 0.3 * m) * mix(0.6, 1.0, smoothstep(0.0, 0.35, hem));
        alb = mix(alb, vec3(0.5, 0.43, 0.34), ink * 0.85);
      }
    }
  } else if (pat == 2) {
    mapLayer = SURF_CLOTH; mapScale = 4.6; mapK = 0.8;
    alb *= 0.88 + 0.12 * step(0.66, fract(vUv.x * 28.0));
  } else if (pat == 3) {
    float z = vUv.y * 34.0;
    float d = abs(fract(z + vUv.x * 2.0) - 0.5) + abs(fract(z - vUv.x * 2.0) - 0.5);
    alb = mix(alb, vec3(0.13, 0.105, 0.085), (1.0 - smoothstep(0.24, 0.32, d)) * 0.9);
  } else if (pat == 4) {
    // Horizontal lacquered splints over dark mail.
    mapLayer = SURF_METAL; mapScale = 3.5; mapK = 0.55;
    float f = fract(vUv.y * 13.0);
    float gap = smoothstep(0.8, 0.88, f);
    float mail = step(0.5, fract(vUv.x * 90.0 + step(0.5, fract(vUv.y * 90.0)) * 0.5));
    alb = mix(alb, vec3(0.05, 0.05, 0.055) * (0.7 + 0.3 * mail), gap);
    rough = mix(rough, 0.55, gap);
    N = bumpNormal(N, (1.0 - gap) * f * 0.0012);
  } else if (pat == 5) {
    float f = fract(vUv.y * 26.0 + vUv.x * 5.0);
    float edge = smoothstep(0.0, 0.15, f) * (1.0 - smoothstep(0.85, 1.0, f));
    alb *= 0.8 + 0.2 * edge;
    N = bumpNormal(N, edge * 0.0015);
  } else if (pat == 6) {
    // Lacquered lames laced with dark silk.
    mapLayer = SURF_METAL; mapScale = 3.5; mapK = 0.5;
    float f = fract(vUv.y * 22.0);
    // Close-set laces, each a pair of flat braids.
    vec2 lx = vec2(fract(vUv.x * 26.0), fwidth(vUv.x * 26.0) + 0.02);
    float lace = smoothstep(0.58, 0.58 + lx.y, lx.x) * (1.0 - smoothstep(0.96 - lx.y, 0.96, lx.x)) * smoothstep(0.1, 0.16, f) * (1.0 - smoothstep(0.78, 0.84, f));
    lace *= 0.82 + 0.18 * smoothstep(0.03, 0.06, abs(lx.x - 0.77));
    float groove = smoothstep(0.86, 0.96, f);
    float braid = 0.6 + 0.4 * abs(sin(vUv.y * 900.0 + lx.x * 9.0));
    alb = mix(alb, (vec3(0.03, 0.02, 0.018) + alb * alb * 1.4) * braid, lace);
    rough = mix(rough, 0.9, lace);
    alb *= 1.0 - 0.55 * groove;
    N = bumpNormal(N, f * 0.002 + lace * 0.0006);
  } else if (pat == 8) {
    // Skin (hands too, their coordinates far from these features). Lashes along the
    // upper lid, brows hair by hair, a shadow of stubble, pores.
    vec2 p = vUv;
    float ax = abs(p.x);
    float fw = length(fwidth(p));
    vec2 e = vec2(ax - 0.0315, p.y);
    float t = e.x / 0.0148;
    float w = max(1.0 - t * t, 0.0);
    float lidU = 0.0034 * pow(w, 0.7) + 0.001 * t;
    float lidL = -0.0029 * pow(w, 0.85) + 0.0008 * t;
    float in1 = step(abs(t), 1.08);
    float lash = smoothstep(0.0017 + fw, 0.0003, abs(e.y - lidU - 0.0006)) * in1;
    alb = mix(alb, vec3(0.022, 0.017, 0.015), lash * 0.9);
    alb *= 1.0 - 0.35 * smoothstep(0.0012 + fw, 0.0, abs(e.y - lidL + 0.0004)) * in1;
    alb *= 1.0 - 0.3 * smoothstep(0.0009 + fw, 0.0, abs(e.y - lidU - 0.0038 * (1.0 - 0.4 * t * t))) * in1;
    float bx = (ax - 0.0125) / 0.0425;
    float bxc = clamp(bx, 0.0, 1.0);
    // Set low and drawn down toward the nose.
    float bc = 0.0148 + 0.0085 * bxc - 0.0062 * bxc * bxc;
    float bh = 0.0048 * (1.0 - 0.6 * bxc * bxc);
    float hairs = vnoise(vec2((p.x * sign(p.x) - p.y * 1.4) * 1500.0, p.y * 260.0));
    float brow = (1.0 - smoothstep(bh * 0.35, bh * (0.8 + 0.5 * hairs), abs(p.y - bc))) * smoothstep(-0.03, 0.1, bx) * (1.0 - smoothstep(0.85, 1.02, bx));
    alb = mix(alb, vec3(0.02, 0.016, 0.014), brow * (0.7 + 0.3 * hairs));
    alb *= 1.0 - 0.6 * smoothstep(0.0011 + fw, 0.0, abs(p.y + 0.0726 + 0.0009 * smoothstep(0.004, 0.018, ax))) * smoothstep(0.0215, 0.016, ax);
    float beard = smoothstep(-0.055, -0.09, p.y) * smoothstep(-0.16, -0.12, p.y)
                + smoothstep(0.0055, 0.002, abs(p.y + 0.0585)) * smoothstep(0.024, 0.014, ax);
    float dots = vnoise(p * 2100.0);
    alb *= 1.0 - sat(beard) * mix(0.16, 0.42 * smoothstep(0.45, 0.8, dots), 1.0 - smoothstep(0.0001, 0.0005, fw)) * step(ax, 1.0);
    // Pores and the fine net of creases between them; oilier down the middle of the face.
    mapLayer = SURF_HIDE; mapScale = 21.0; mapK = 0.3;
    rough = clamp(rough - 0.1 * smoothstep(0.03, 0.0, ax) * step(ax, 0.2), 0.2, 1.0);
    // Blood near the surface: cheeks, nose and ears redder, the brow paler.
    alb *= mix(vec3(1.0), vec3(1.12, 0.9, 0.86), smoothstep(0.03, 0.0, length(vec2(ax - 0.038, p.y + 0.03))) * step(ax, 0.2) * 0.7);
    scat = vec3(0.62, 0.24, 0.13);
  } else if (pat == 11) {
    emit = alb * rimAmt * uGlow.rgb * uGlow.a;
    rimAmt = 0.0;
  } else if (pat == 12) {
    // Scales in overlapping rows, each rimmed dark, every one its own shade.
    mapLayer = SURF_HIDE; mapScale = 1.6; mapK = 0.35; mapBody = true;
    vec2 g = vUv * vec2(7.0, 9.0);
    float row = floor(g.y);
    g.x += 0.5 * mod(row, 2.0);
    vec2 f = fract(g) - vec2(0.5, 0.05);
    float d = length(vec2(f.x, f.y * 1.15));
    float fw = length(fwidth(g));
    float edge = smoothstep(0.4, 0.52, d) * (1.0 - smoothstep(0.4, 0.9, fw));
    alb *= mix(0.8 + 0.4 * hash12(floor(g)), 0.42, edge);
    rough = mix(rough, min(rough + 0.25, 1.0), edge);
    N = bumpNormal(N, (0.6 - d) * 0.006 * (1.0 - smoothstep(0.3, 0.8, fw)));
    sheen = 1.0;
  } else if (pat == 13) {
    // Brushed brass plates on a riveted grid, dulled and greened in the seams.
    mapLayer = SURF_METAL; mapScale = 1.1; mapK = 1.2;
    vec2 g = vUv * 1.6;
    vec2 f = fract(g);
    float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float fw = length(fwidth(g));
    float seam = (1.0 - smoothstep(0.0, 0.025, e)) * (1.0 - smoothstep(0.08, 0.3, fw));
    vec2 rv = fract(g * 7.0) - 0.5;
    float rivet = (1.0 - smoothstep(0.16, 0.26, length(rv))) * step(e, 0.075) * (1.0 - smoothstep(0.05, 0.2, fw));
    float brush = vnoise(vec2(vUv.x * 260.0, vUv.y * 5.0));
    float patina = smoothstep(0.58, 0.82, vnoise(vUv * 2.7) * 0.6 + vnoise(vUv * 10.0) * 0.4);
    alb *= 0.82 + 0.3 * brush;
    alb = mix(alb, vec3(0.12, 0.27, 0.21), patina * 0.6 + seam * 0.35);
    metal = mix(metal, 0.15, patina * 0.8 + seam * 0.5);
    rough = mix(rough, 0.72, patina);
    rough = mix(rough, 0.22, rivet);
    N = bumpNormal(N, rivet * 0.004 * (0.3 - length(rv)) - seam * 0.0015);
  } else if (pat == 14) {
    // Crystal (see solidGLSL). rim value = how much light lives in it.
    float pulse = 0.88 + 0.12 * sin(uTime * 2.1 + vWorld.x * 0.7 + vWorld.z * 0.5);
    vec3 tone = alb * mix(vec3(1.0), uGlow.rgb / max(max(uGlow.r, uGlow.g), uGlow.b), 0.35);
    emit = crystalLight(vBind, vUv, tone, N, V, pulse) * uGlow.a * rimAmt;
    alb *= 0.12;
    rough = 0.12;
    rimAmt = 0.25;
  } else if (pat == 19) {
    // Living hide: deep folds, a net of finer wrinkles, pores; wet in the hollows.
    float fq = bump > 0.0 ? bump : 1.0;
    vec3 q = vBind * fq;
    float fw = length(fwidth(q));
    float n1 = noise3(q * vec3(2.3, 4.1, 2.3) + 1.7);
    float n2 = noise3(q * vec3(8.0, 11.0, 8.0));
    float folds = 1.0 - smoothstep(0.0, 0.32, abs(n1 - 0.5));
    float net = (1.0 - smoothstep(0.0, 0.22, abs(n2 - 0.5))) * (1.0 - smoothstep(0.08, 0.25, fw));
    float pore = noise3(q * 37.0) * (1.0 - smoothstep(0.02, 0.06, fw));
    float mott = noise3(q * 1.3 + 9.0);
    alb *= (0.72 + 0.6 * mott) * (1.0 - 0.42 * folds) * (1.0 - 0.4 * net) * (0.88 + 0.24 * pore);
    float hgt = -folds * 0.03 - net * 0.010 + pore * 0.0035;
    N = bumpNormal(N, hgt / fq);
    mapLayer = SURF_HIDE; mapScale = 0.62 * fq; mapK = 0.95; mapBody = true;
    scat = vec3(0.42, 0.18, 0.13);
    rough = clamp(rough + 0.18 * mott - 0.16 * folds + 0.1 * pore, 0.12, 1.0);
    sheen = 0.5;
    bump = 0.0;
  } else if (pat == 15) {
    mapLayer = SURF_STONE; mapScale = 0.9; mapK = 0.6; mapBody = true;
    scat = vec3(0.34, 0.27, 0.2);
    float pits = vnoise(vUv * 55.0);
    float crack = smoothstep(0.025, 0.0, abs(vnoise(vUv * 7.0) - 0.5)) * 0.7;
    alb *= (0.86 + 0.18 * pits) * (1.0 - crack * 0.6);
    rough = mix(rough, 0.9, crack);
  } else if (pat == 16) {
    // Wet skin: mottled, veined, pale suckers down the underside.
    float mott = vnoise(vUv * vec2(9.0, 4.0)) * 0.6 + vnoise(vUv * vec2(25.0, 11.0)) * 0.4;
    alb *= 0.7 + 0.55 * mott;
    float vein = smoothstep(0.03, 0.0, abs(vnoise(vUv * vec2(6.0, 2.5) + 3.0) - 0.5));
    alb = mix(alb, alb * vec3(0.6, 0.35, 0.5), vein * 0.5);
    float under = 1.0 - smoothstep(0.12, 0.2, abs(fract(vUv.x) - 0.5));
    vec2 sc = vec2(fract(vUv.x) * 9.0, vUv.y * 5.5);
    sc.y += 0.5 * mod(floor(sc.x), 2.0);
    vec2 sf = fract(sc) - 0.5;
    float sd = length(sf);
    float ring = (1.0 - smoothstep(0.26, 0.34, sd)) * under;
    float hole = (1.0 - smoothstep(0.1, 0.16, sd)) * under;
    alb = mix(alb, vec3(0.55, 0.42, 0.4), ring * 0.7);
    alb *= 1.0 - hole * 0.7;
    N = bumpNormal(N, (ring - hole) * 0.01);
    rough = 0.3;
    sheen = 0.6;
    mapLayer = SURF_HIDE; mapScale = 0.8; mapK = 0.6; mapBody = true;
    scat = vec3(0.6, 0.2, 0.17);
  } else if (pat == 17) {
    mapLayer = SURF_METAL; mapScale = 1.7; mapK = 1.3;
    // Dark hammered steel, scratched, bright where the edges have worn.
    float ham = vnoise(vUv * 38.0) * 0.6 + vnoise(vUv * 90.0) * 0.4;
    float scratch = smoothstep(0.012, 0.0, abs(vnoise(vec2(vUv.x * 140.0, vUv.y * 9.0)) - 0.5)) * 0.8;
    alb *= 0.75 + 0.35 * ham + scratch * 0.9;
    rough = mix(rough, 0.25, scratch);
    N = bumpNormal(N, ham * 0.0025);
  } else if (pat == 18) {
    // Black hide over embers: short hair, and cracks glowing from within.
    mapLayer = SURF_HIDE; mapScale = 1.3; mapK = 0.8; mapBody = true;
    float hair = vnoise(vec2(vUv.x * 380.0, vUv.y * 26.0));
    alb *= 0.8 + 0.3 * hair;
    float c = abs(vnoise(vUv * 3.2 + 1.7) - 0.5);
    float crack = smoothstep(0.03, 0.0, c) * smoothstep(0.35, 0.6, vnoise(vUv * 1.3));
    emit = vec3(1.0, 0.36, 0.08) * uGlow.a * rimAmt * crack * (0.8 + 0.2 * sin(uTime * 5.0 + vUv.y * 9.0));
    sheen = 0.3;
  } else if (pat == 7) {
    // Frosty tempered edge below a wavy hamon; mirror-polished body above it.
    mapLayer = SURF_METAL; mapScale = 5.0; mapK = 0.1;
    float h = 0.6 + 0.07 * sin(vUv.y * 38.0) + 0.035 * sin(vUv.y * 91.0 + 1.3);
    float edgeM = smoothstep(h - 0.04, h + 0.04, vUv.x);
    rough = mix(rough, 0.3, edgeM);
    alb = mix(alb, vec3(0.93, 0.94, 0.96), edgeM);
  }
  // Hair catches the light in a band across the strands: find which way they run.
  float strandSpec = 0.0;
  if (pat == 20) {
    float s1 = vnoise(vec2(vUv.x * 9.0, vUv.y * 2.2));
    float s2 = vnoise(vec2(vUv.x * 31.0, vUv.y * 4.0 + 7.0));
    float fw = fwidth(vUv.x);
    float str = mix(s1 * 0.6 + s2 * 0.4, 0.5, smoothstep(0.03, 0.14, fw));
    alb *= 0.45 + 1.1 * str;
    // They hang, so along the surface and downward (smoother than anything per facet).
    vec3 T = normalize(vec3(0.0, -1.0, 0.0) + N * N.y + vec3(1e-4));
    vec3 H = normalize(L + V);
    float th = dot(T, H) + (str - 0.5) * 0.35;
    strandSpec = pow(max(1.0 - th * th, 0.0), 40.0) * (0.3 + str) * smoothstep(-0.2, 0.4, dot(N, L));
    float tv = dot(T, V) + (str - 0.5) * 0.3 - 0.35;
    sheen = 0.5 * pow(max(1.0 - tv * tv, 0.0), 12.0) * str;
  } else if (pat == 21) {
    // The eye: dark iris with a darker rim, pupil, veins toward the corners; the lids
    // shade it and a point of sky lies on it.
    vec2 q = vUv - vec2(-0.03, 0.0);
    float rI = length(q);
    float iris = 1.0 - smoothstep(0.45, 0.5, rI);
    float fib = vnoise(vec2(atan(q.y, q.x) * 9.0, rI * 5.0));
    vec3 ic = mix(vec3(0.03, 0.015, 0.008), vec3(0.085, 0.042, 0.02), fib * smoothstep(0.42, 0.25, rI));
    ic *= 1.0 - smoothstep(0.36, 0.49, rI) * 0.75;
    ic = mix(ic, vec3(0.006), 1.0 - smoothstep(0.17, 0.21, rI));
    vec3 white = alb * 0.62 * mix(vec3(1.0), vec3(0.85, 0.52, 0.45), smoothstep(0.55, 1.05, abs(vUv.x)));
    alb = mix(white, ic, iris);
    alb *= mix(0.35, 1.0, smoothstep(0.36, 0.02, vUv.y)) * mix(0.6, 1.0, smoothstep(1.1, 0.7, abs(vUv.x)));
    emit = (uAmbSky * 0.9 + uSunColor * 0.05) * (1.0 - smoothstep(0.045, 0.085, length(vUv - vec2(0.13, 0.15))));
  } else if (pat == 22) {
    // Harness leather: grain, stitching down either edge, scuffed pale where it bends.
    scat = vec3(0.24, 0.14, 0.08);
    float ed = min(vUv.x, 1.0 - vUv.x);
    float fw = fwidth(vUv.y);
    float grain = vnoise(vUv * vec2(26.0, 700.0)) * 0.6 + vnoise(vUv * vec2(9.0, 240.0)) * 0.4;
    float scuff = smoothstep(0.55, 0.85, vnoise(vUv * vec2(3.0, 38.0)) * 0.7 + grain * 0.3);
    float st = smoothstep(0.035, 0.02, abs(ed - 0.13)) * smoothstep(0.42, 0.3, abs(fract(vUv.y * 145.0) - 0.5)) * (1.0 - smoothstep(0.002, 0.005, fw));
    float groove = smoothstep(0.05, 0.02, abs(ed - 0.13));
    alb *= (0.72 + 0.5 * grain) * (1.0 - 0.45 * groove) * mix(1.0, 1.5, scuff * 0.6);
    alb = mix(alb, vec3(0.32, 0.24, 0.15), st);
    rough = clamp(rough + 0.25 * scuff + 0.12 * grain, 0.0, 1.0);
    N = bumpNormal(N, grain * 0.0004 - groove * 0.0006 + st * 0.0009);
  } else if (pat == 23) {
    // Plain weave: threads over and under, thick and thin, fading out with distance.
    vec2 g = vUv * 560.0;
    float fw = length(fwidth(g));
    float vis = 1.0 - smoothstep(0.35, 1.1, fw);
    float ov = mod(floor(g.x) + floor(g.y), 2.0);
    vec2 f = fract(g) - 0.5;
    float th = mix(1.0 - 2.0 * abs(f.x), 1.0 - 2.0 * abs(f.y), ov);
    float slub = vnoise(vec2(vUv.x * 60.0, vUv.y * 900.0)) * 0.5 + vnoise(vec2(vUv.x * 900.0, vUv.y * 60.0)) * 0.5;
    alb *= mix(1.0, 0.62 + 0.62 * th, vis * 0.8) * (0.78 + 0.44 * slub);
    N = bumpNormal(N, th * 0.0009 * vis);
    mapLayer = SURF_CLOTH; mapScale = 2.3; mapK = 0.5;
  } else if (pat == 0) {
    if (metal > 0.5) { mapLayer = SURF_METAL; mapScale = 3.0; mapK = 0.7; }
    else if (bump > 0.0) { mapLayer = SURF_CLOTH; mapScale = 4.2; mapK = 0.8; }
    else { mapLayer = SURF_HIDE; mapScale = 6.0; mapK = 0.25; }
  }
  if (bump > 0.0) N = bumpNormal(N, fabricHeight(vUv) * bump);
  // What it is made of, close up: the lean of the normal, where it is rough, and the
  // dark down in the weave, the pores, the pits.
  if (mapLayer >= 0.0 && uInMirror < 0.5) {
    vec4 s;
    vec3 lean;
    if (mapBody) s = bodyMap(vBind * mapScale, Ng, mapLayer, lean);
    else {
      vec3 T;
      vec3 B;
      s = surf(vUv * mapScale, mapLayer);
      uvFrame(Ng, vWorld, vUv, T, B);
      lean = T * s.x + B * s.y;
    }
    N = normalize(N + lean * mapK);
    rough = clamp(rough + s.z * min(mapK, 1.0) * 0.55, 0.06, 1.0);
    // (Kept so that on the whole neither darkens the figure, only gives it grain.)
    cav = mix(1.0, min(s.w * 1.5, 1.15), min(mapK, 1.0) * 0.75);
    alb *= mix(1.0, 0.68 + 0.66 * s.w, min(mapK, 1.0));
  }

  float NdL = dot(N, L);
  float NdV = max(dot(N, V), 1e-3);
  // Skin: the red in the light has wandered furthest, so for it the pores are smoothed
  // away and the edge of shadow runs on; blue stays where it fell.
  float NdLg = dot(Ng, L);
  vec3 diff = pat == 8
    ? vec3(scatterDiffuse(mix(NdL, NdLg, 0.85), scat).r, scatterDiffuse(mix(NdL, NdLg, 0.5), scat).g, scatterDiffuse(mix(NdL, NdLg, 0.25), scat).b)
    : scatterDiffuse(NdL, scat);

  // GGX specular.
  vec3 Hv = normalize(L + V);
  float NdH = max(dot(N, Hv), 0.0);
  float a2 = specAlpha2(rough, N, 0.05);
  float dd = NdH * NdH * (a2 - 1.0) + 1.0;
  float D = a2 / (PI * dd * dd);
  float F0 = mix(0.04, 1.0, metal);
  float F = F0 + (1.0 - F0) * pow(1.0 - max(dot(Hv, V), 0.0), 5.0);
  float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float nl = max(NdL, 0.0);
  float G = (NdV / (NdV * (1.0 - k) + k)) * (nl / (nl * (1.0 - k) + k));
  float spec = min(D * F * G / (4.0 * NdV + 1e-3), 14.0);
  vec3 specCol = mix(vec3(1.0), alb, metal);

  // Facets that turn edge-on within a pixel (the sides of straps, the rims of plates)
  // would catch the rim and the grazing reflection in single pixels and crawl with
  // bright dots: keep those for smooth silhouettes.
  vec3 dnx = dFdx(N);
  vec3 dny = dFdy(N);
  float edgeAA = 1.0 - smoothstep(0.03, 0.35, dot(dnx, dnx) + dot(dny, dny));

  // Against the sun a molten edge of light wraps the silhouette (softer in the halls,
  // whose lights seldom stand right behind a foe).
  // Widened to what the pixel covers, or a fold one pixel wide breaks into sparks.
  float NdVw = min(NdV + 0.6 * fwidth(NdV), 1.0);
  float fres = pow(1.0 - NdVw, 3.2);
  float back = pow(sat(dot(-V, L)), 1.6);
  float rim = fres * (0.18 + 2.5 * back) * sat(NdL + 0.7) * rimAmt * edgeAA * mix(1.0, 0.5, uArena);

  // Tall grass swallows the light around the legs; the brim shades the face.
  float grassOcc = mix(smoothstep(0.1, 1.1, vWorld.y - uGroundY), 1.0, uArena);
  float roomSun = grassOcc * hatShadow(vWorld, normalize(vNormal), pat == 1);
  // The hall's shadows, then his own: an arm across the chest, a hat brim, a foe between
  // him and the light. (Measured a little off the surface, more so when the map is coarse.)
  vec3 hallVis = roomSun * hallSun(vWorld, Ng);
  float self = 1.0;
  if (hallVis.r + hallVis.g + hallVis.b > 0.004 && uInMirror < 0.5) {
    float off = 0.012 + uShadowParams.x * 0.0018;
    self = charShadow((uShadowMatrix * vec4(vWorld + (Ng + L * 0.6) * off, 1.0)).xyz);
  }
  // The hat's shade falls across the face softly enough to leave the eyes alive.
  if (pat == 8 || pat == 20 || pat == 21) self = mix(self, 1.0, 0.7);
  vec3 sunVis = hallVis * self;
  vec3 sun = uSunColor * sunVis;
  vec3 amb = mix(uAmbGround, uAmbSky, 0.5 + 0.5 * N.y) * mix(0.5, 1.0, grassOcc) * hatOcclusion(vWorld, normalize(vNormal), pat == 1) * cav;

  vec3 R = reflect(-V, N);
  float so = specOcclusion(NdV, cav, rough);
  float fr5 = pow(1.0 - NdV, 5.0) * edgeAA;
  vec3 env = envColor(R) * mix(F0, 1.0, fr5) * (1.0 - rough) * (1.0 - rough) * so;

  vec3 col = alb * (1.0 - metal) * (diff * sun + amb);
  col += specCol * spec * sun * so;
  col += specCol * env * mix(0.25, 1.0, metal);
  vec3 edge = uSunColor * rim * hallVis * mix(0.75, 1.0, self) * mix(vec3(1.0), alb * 1.5 + 0.25, 0.35);
  col += edge / (1.0 + 0.45 * max(edge.r, max(edge.g, edge.b)));
  // Thin cloth, straw and ears glow where the sun shines through them.
  if (trans > 0.0) {
    float thru = pow(sat(dot(-V, L)), 2.5) * (0.35 + 0.65 * sat(-NdL + 0.3));
    // Whatever stands well in front of the cloth stops the light; the cloth itself does not.
    float past = thru * trans > 0.01 && uInMirror < 0.5 ? charShadow((uShadowMatrix * vec4(vWorld + L * 0.14, 1.0)).xyz) : 1.0;
    col += alb * uSunColor * thru * trans * hallVis * past;
  }
  // Flesh lit from behind glows at its edges and in its fins.
  if (scat.r > 0.3) col += alb * vec3(1.25, 0.55, 0.42) * uSunColor * hallVis * throughLight(Ng, V, L, 3.0) * scat.r * 0.7;
  // Torches, furnaces and lures close by; lightning; an oily sheen on scales and skin.
  if (uArena > 0.5) {
    col += pointLights(vWorld, N, V, alb * (1.0 - metal * 0.7), rough, 0.15 + scat.r * 0.5) * mix(1.0, 0.75, metal) * mix(1.0, cav, 0.6);
    // The hall's steady light, baked (see lightvolume.js).
    vec3 lvC;
    vec3 lvB;
    hallFetch(vWorld + Ng * 0.3, lvC, lvB);
    vec3 hall = hallFrom(lvC, lvB, N);
    col += alb * (1.0 - metal) * hall * mix(1.0, cav, 0.7);
    col += specCol * hallFrom(lvC, lvB, R) * mix(F0, 1.0, fr5) * (1.0 - rough) * mix(0.3, 1.0, metal) * so;
    // Fresnel: seen edge-on, everything turns to a mirror of the light around it, so
    // crystals, coals and windows draw his outline in their own colours.
    col += hallFrom(lvC, lvB, Ng) * pow(1.0 - NdV, 3.0) * edgeAA * (0.3 + 0.5 * rimAmt) * (0.55 + alb);
    // Light bunched up by the water, thrown onto whoever stands in or over it.
    if (uWade.r + uWade.g + uWade.b > 0.0) {
      float up = vWorld.y - uWade.w;
      if (up < 5.0) {
        vec2 from = vWorld.xz + L.xz / max(L.y, 0.2) * up;
        float face = sat(dot(N, vec3(L.x, -L.y, L.z)) * 0.7 + 0.4);
        vec3 lit = hallSun(vec3(from.x, uWade.w + 0.1, from.y), vec3(0.0, 1.0, 0.0)) * uSunColor + hall * 0.4;
        col += (alb + 0.03) * uWade.rgb * causticLight(from * 0.9 + vWorld.y * 0.15, uTime) * lit * face * (1.0 - smoothstep(0.6, 5.0, up)) * 1.3;
      }
    }
  }
  // A soft light from over the camera's shoulder, as on any film set: however dark the
  // corner or low the sun behind him, you can tell cloth from leather and see his face.
  // Outdoors it is for whoever stands near; far off, figures stay cut out of the sunset.
  vec3 fill = uArena > 0.5 ? uHero : uFill * mix(1.0, 0.25, smoothstep(5.0, 17.0, length(cameraPosition - vWorld)));
  // It comes from high on one side, so folds and faces have a lit flank and a dark one.
  vec3 across = normalize(vec3(V.z, 0.0, -V.x) + 1e-4);
  float face = sat(dot(N, normalize(V + vec3(0.0, 0.8, 0.0) - across * (uArena > 0.5 ? 0.2 : 0.95))) * 0.68 + 0.32);
  col += (alb * (1.0 - metal * 0.6) * scat.r * 0.3 + alb) * fill * face * face * mix(1.0, cav, 0.6);
  col += specCol * fill * pow(sat(dot(N, normalize(V * 2.0 + vec3(0.0, 0.8, 0.0)))), 12.0) * (1.0 - rough) * (1.0 - rough) * mix(0.25, 1.4, metal);
  col += alb * uFlashLight * vec3(0.55, 0.65, 1.0) * (0.35 + 0.65 * sat(N.y * 0.5 + 0.5));
  col += sheen * (vec3(0.03, 0.05, 0.06) * uAmbSky * 6.0) * pow(1.0 - NdV, 2.0) * edgeAA;
  col += (uSunColor * 0.035 * sunVis + uAmbSky * 0.02) * strandSpec;
  col += emit;
  // Whatever glows at the far end of the hall draws a line of light round the silhouette.
  if (uArena > 0.5) {
    float bk = pow(sat(dot(-V, uSunDisc)), 1.5);
    float fr = pow(1.0 - NdV, 2.6) * edgeAA * grassOcc;
    col += uBackLight * bk * fr * sat(dot(N, uSunDisc) + 0.55) * (0.35 + 0.65 * vMat.y + alb);
  }
  // Struck: a brief flash that blooms around the silhouette.
  col += uFlash.rgb * uFlash.a * uFlash.a * (0.12 + 1.4 * fres);
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, 1.0);
}
`;

// The same material for torn cloth, whose holes need a shader that can leave pixels out.
// (Phones draw everything hidden behind such a surface too, so only the cloth gets it.)
export function tornMaterial(material) {
  material.torn ||= new THREE.ShaderMaterial({ uniforms: material.uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide, defines: { TORN: 1 } });
  return material.torn;
}
// Which of the two a mesh needs.
export function materialFor(geometry, material) {
  const pat = geometry.attributes.aPat;
  for (let i = 0; i < pat.count; i++) if (Math.round(pat.getX(i)) === PAT.cloak) return tornMaterial(material);
  return material;
}

// Per-character uniforms live on the material, the lighting ones are shared.
export function makeCharacterMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uGroundY: { value: 0 },
      uHat: { value: new THREE.Vector4(0, -1000, 0, 0) },
      uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
      uCrest: { value: 0 },
      uFill: { value: new THREE.Vector3(1.5, 1.55, 1.75) }, // the same light out on the hill
      uGlow: { value: new THREE.Vector4(1, 1, 1, 1) },
    },
    vertexShader: vert,
    fragmentShader: frag,
    side: THREE.DoubleSide,
  });
}
