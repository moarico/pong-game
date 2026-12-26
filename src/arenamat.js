import * as THREE from 'three';
import { common, sharedUniforms, atmosphere, shadow, lights, specAA, solidGLSL, mirrorGLSL, lightingGLSL } from './glsl.js';
import { surfaceGLSL } from './surface.js';
import { glassGLSL } from './sunmap.js';
import { MeshBuilder } from './meshbuilder.js';
import { lightVolumeGLSL } from './lightvolume.js';
import { shard, noise3 } from './sculpt.js';

// ---------------------------------------------------------------------------
// One material for the stonework, iron, brass, timber and glass of the boss
// arenas. Like the characters' material, every vertex carries its own surface
// (albedo, roughness, metalness, glow, bump, pattern), so a whole hall draws in
// a handful of calls. Stone and rock are laid out in world space, so blocks run
// on unbroken from one piece of geometry to the next.
// ---------------------------------------------------------------------------

export const APAT = {
  plain: 0,
  ashlar: 1, // dressed stone blocks in courses (param: course height in metres)
  flags: 2, // flagstone floor (param: flag size)
  brass: 3, // beaten brass, verdigris in its seams (mesh uv in metres; param 0: no plates or rivets)
  iron: 4, // dark riveted iron, rust running down it (param 0: no plates)
  wood: 5, // planks along uv.x (param: plank width)
  rock: 6, // cave rock with strata (param: scale)
  crystal: 7, // glowing crystal (param: glow)
  glass: 8, // stained glass: coloured panes in lead (param: glow; lets the light shafts through)
  lava: 9, // molten metal or lava, crusting over (param: glow)
  grate: 10, // iron grating over a glowing pit (param: cell size)
  banner: 12, // cloth that stirs in the wind, torn at the foot (uv.y = metres below the pole)
  gold: 13, // gilding, worn to the ground beneath at the edges
  wax: 14, // candle wax: light soaks into it (param: glow from the flame)
  leaf: 16, // weed, leaves: light comes through them
  emissive: 15, // plain light (param: intensity)
};

// A surface for the arena builder: `emit` rides in the translucency slot and the
// pattern parameter in the rim slot of the shared vertex layout.
export function amat(hex, o = {}) {
  const c = new THREE.Color(hex);
  return {
    color: [c.r, c.g, c.b],
    rough: o.rough ?? 0.85,
    metal: o.metal ?? 0,
    trans: o.emit ?? 0,
    bump: o.bump ?? 1,
    pat: o.pat ?? 0,
    rim: o.param ?? 1,
  };
}

const vert = /* glsl */ `
${common}
${sharedUniforms}
attribute vec3 aColor;
attribute vec4 aMat;
attribute vec2 aPat;
uniform mat4 uShadowMatrix;
varying vec3 vWorld;
centroid varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vMat;
varying vec2 vPat;
varying vec3 vShadow;
void main() {
  vec3 p = position;
  int pat = int(aPat.x + 0.5);
  if (pat == 12) {
    // Banners stir: the further below the pole, the more they swing.
    float hang = uv.y;
    float w = sin(uTime * 2.1 + uv.x * 2.5 + position.x * 0.4) * 0.6 + sin(uTime * 3.4 + uv.y * 3.1 + position.z * 0.3) * 0.4;
    p += normal * w * hang * hang * 0.09 * (0.7 + uWindStrength);
  }
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  vColor = aColor;
  vMat = aMat;
  vPat = aPat;
  vShadow = (uShadowMatrix * w).xyz;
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
${mirrorGLSL}
${lightingGLSL}
${glassGLSL}
uniform float uInMirror;
uniform float uFloorY;
uniform float uWaterY;
uniform vec3 uCaustic;
uniform float uWet;
uniform float uPolish; // how much a level floor mirrors the hall when dry
uniform vec3 uGrateGlow;
uniform float uGlowPulse;
uniform float uMoss; // how far green has crept over the stone
varying vec3 vWorld;
centroid varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vMat;
varying vec2 vPat;
varying vec3 vShadow;

// Broad cloudy noise for a texture read. p: about five blotches to the unit.
float cloudy(vec2 p) { return sat((texture(uSurf, vec3(p, 7.0)).a - 0.5) * 1.7 + 0.5); }

float fbm3(vec2 p) {
  return vnoise(p) * 0.5 + vnoise(p * 2.03 + 1.7) * 0.3 + vnoise(p * 4.1 - 2.3) * 0.2;
}

// World-space layout for stone: floors take x/z, walls run along their face.
// T and B are the ways u and v run.
vec2 worldFrame(vec3 p, vec3 N, out vec3 T, out vec3 B) {
  if (abs(N.y) > 0.7) {
    T = vec3(1.0, 0.0, 0.0);
    B = vec3(0.0, 0.0, 1.0);
    return p.xz;
  }
  vec2 t = normalize(vec2(-N.z, N.x) + vec2(1e-5, 0.0));
  T = vec3(t.x, 0.0, t.y);
  B = vec3(0.0, 1.0, 0.0);
  return vec2(dot(p.xz, t), p.y);
}

// Rain rings in the puddles: slope of the rings, both ways.
vec2 ripples(vec2 p, float t) {
  vec2 cell = floor(p * 1.6);
  vec2 sum = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = cell + vec2(float(i), float(j));
      float h = hash12(c);
      float tt = fract(t * 1.1 + h);
      vec2 d = p - (c + vec2(hash12(c + 3.1), hash12(c + 5.7))) / 1.6;
      float l = length(d);
      float r = tt * 0.32;
      sum += d / max(l, 1e-3) * sin(clamp((l - r) * 70.0, -3.14159, 3.14159)) * (1.0 - tt) * (1.0 - smoothstep(0.0, 0.05, abs(l - r)));
    }
  }
  return sum;
}

// Plates with a seam round each and rivets along it. n: how the surface leans.
// Returns x: seam, y: rivet.
vec2 plates(vec2 g, float per, inout vec2 n) {
  vec2 f = fract(g);
  vec2 e2 = min(f, 1.0 - f);
  float e = min(e2.x, e2.y);
  float fw = length(fwidth(g));
  float near = 1.0 - smoothstep(0.08, 0.3, fw);
  float seam = (1.0 - smoothstep(0.0, 0.02, e)) * near;
  vec2 way = e2.x < e2.y ? vec2(f.x < 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < 0.5 ? -1.0 : 1.0);
  n += way * (1.0 - smoothstep(0.0, 0.03, e)) * 0.7 * near;
  vec2 rv = fract(g * per) - 0.5;
  float r = length(rv);
  float rivet = (1.0 - smoothstep(0.2, 0.26, r)) * step(e, 0.5 / per + 0.004) * (1.0 - smoothstep(0.05, 0.2, fw));
  n += rv * 5.0 * rivet * smoothstep(0.04, 0.2, r);
  return vec2(seam, rivet);
}

void main() {
  vec3 Ng = normalize(vNormal);
  if (!gl_FrontFacing) Ng = -Ng;
  vec3 N = Ng;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec3 L = uSunDir;
  vec3 alb = vColor;
  float rough = vMat.x;
  float metal = vMat.y;
  float glow = vMat.z;
  float bumpK = min(vMat.w, 1.5);
  int pat = int(vPat.x + 0.5);
  float param = vPat.y;
  vec3 emit = vec3(0.0);
  float alphaOut = 1.0;
  float wetMask = uWet;
  float cav = 1.0; // light that reaches into the pits
  vec3 scat = vec3(0.06); // how far light wanders under the surface
  float thin = 0.0; // light that comes right through
  bool level = Ng.y > 0.85;

  if (pat == 1 || pat == 2) {
    // Blocks laid in courses, or flagstones: every stone its own cut, its arrises worn
    // round, its mortar sunk.
    vec3 T;
    vec3 B;
    vec2 uv = worldFrame(vWorld, Ng, T, B);
    vec2 size = pat == 1 ? vec2(2.0, 1.0) * param : vec2(param);
    vec2 g = uv / size;
    g.x += fract(floor(g.y) * (pat == 1 ? 0.618 : 0.37));
    vec2 id = floor(g);
    vec2 f = g - id;
    vec2 e = min(f, 1.0 - f) * size;
    float d1 = hash12(id);
    float d2 = hash12(id + 7.31);
    vec2 dx = dFdx(uv);
    vec2 dy = dFdy(uv);
    float near = 1.0 - smoothstep(0.05, 0.3, length(fwidth(uv)) / param);
    vec2 at = uv + vec2(d1, d2) * 9.0;
    vec4 s1 = surfG(at * 0.8, dx * 0.8, dy * 0.8, SURF_STONE);
    vec4 s2 = surfG(at.yx * 2.9, dx.yx * 2.9, dy.yx * 2.9, SURF_STONE);
    float edge = min(e.x, e.y) - (1.0 - s1.w) * 0.02;
    float mortar = (1.0 - smoothstep(0.006, 0.02, edge)) * near;
    float worn = (1.0 - smoothstep(0.012, 0.06, edge)) * (1.0 - mortar) * near;
    vec2 way = e.x < e.y ? vec2(f.x < 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < 0.5 ? -1.0 : 1.0);
    vec2 n = s1.xy * 1.25 + s2.yx * 0.7 + way * worn * 0.5 + (vec2(d2, d1) - 0.5) * 0.06;
    N = normalize(Ng + (T * n.x + B * n.y) * bumpK);
    cav = mix(1.0, s1.w * mix(0.7, 1.0, s2.w), 0.85) * (1.0 - mortar * 0.55);
    float broad = cloudy(uv * 0.09 + d1 * 0.02);
    alb *= mix(0.7, 1.18, d1) * (0.74 + 0.5 * broad) * (0.7 + 0.36 * s1.w);
    alb *= mix(vec3(1.05, 1.0, 0.93), vec3(0.94, 1.0, 1.06), d2);
    if (abs(Ng.y) < 0.7) {
      // Stains weeping down the walls.
      float stain = smoothstep(0.52, 0.8, cloudy(vec2(uv.x * 0.55, uv.y * 0.05)));
      alb *= 1.0 - 0.38 * stain;
      rough -= 0.12 * stain;
    } else if (pat == 2) {
      // Trodden smooth along the middle of each flag.
      rough -= 0.16 * smoothstep(0.1, 0.4, min(f.x, 1.0 - f.x) * min(f.y, 1.0 - f.y) * 4.0) * (1.0 - s1.w * 0.3);
      float crack = (1.0 - smoothstep(0.0, 0.012 + length(fwidth(uv)), abs(vnoise(uv * 1.7 + d2 * 9.0) - 0.5))) * step(0.6, d2) * near;
      alb *= 1.0 - 0.6 * crack;
      cav *= 1.0 - 0.6 * crack;
    }
    alb = mix(alb, alb * vec3(0.4, 0.38, 0.35), mortar);
    rough = clamp(mix(rough + s1.z * 0.7, 0.97, mortar), 0.08, 1.0);
    if (uMoss > 0.0) {
      // Moss: on ledges and tops, down the damp streaks, along the joints.
      float m = cloudy(uv * 0.12 + 0.3) * 0.62 + cloudy(uv * 0.61) * 0.3 + s2.w * 0.08;
      float want = (pat == 2 ? -0.04 : 0.12 * sat(Ng.y)) + 0.11 * (1.0 - smoothstep(0.0, 0.06, edge));
      float k = smoothstep(0.55, 0.66, m + want) * uMoss;
      float tuft = texture(uSurf, vec3(uv * 2.6, SURF_EARTH)).a;
      alb = mix(alb, mix(vec3(0.022, 0.036, 0.01), vec3(0.095, 0.125, 0.03), tuft), k * 0.9);
      vec4 em = surfG(uv * 2.6, dx * 2.6, dy * 2.6, SURF_EARTH);
      N = normalize(mix(N, Ng + (T * em.x + B * em.y) * 1.1, k));
      rough = mix(rough, 1.0, k);
      cav = mix(cav, 0.45 + 0.55 * tuft, k);
      scat = mix(scat, vec3(0.2, 0.32, 0.08), k);
    }
  } else if (pat == 3 || pat == 4) {
    // Brass (3) and iron (4): beaten plate, scratched and pitted; verdigris in the
    // brass, rust running down the iron.
    vec3 T;
    vec3 B;
    uvFrame(Ng, vWorld, vUv, T, B);
    vec4 s1 = surf(vUv * 0.9 + 0.13, SURF_METAL);
    vec4 s2 = surf(vUv.yx * 2.7, SURF_METAL);
    vec2 n = s1.xy * 1.3 + s2.yx * 0.8;
    vec2 pl = vec2(0.0);
    if (param > 0.0) pl = plates(vUv * (pat == 3 ? 1.4 : 1.2), pat == 3 ? 7.0 : 6.0, n);
    float corr = smoothstep(0.0, 0.3, s1.z); // where the map says it has corroded
    float blot = cloudy(vUv * 0.21);
    if (pat == 3) {
      float pat2 = sat(corr * smoothstep(0.42, 0.72, blot) + pl.x * 0.8) * (1.0 - pl.y);
      float brush = vnoise(vec2(vUv.x * 240.0, vUv.y * 5.0));
      alb *= (0.8 + 0.26 * brush) * mix(1.0, 0.78, blot);
      alb = mix(alb, mix(vec3(0.055, 0.045, 0.03), vec3(0.09, 0.2, 0.155), smoothstep(0.5, 0.8, blot)), pat2 * 0.8);
      metal = mix(metal, 0.1, pat2 * 0.85);
      rough = clamp(mix(rough + s1.z * 0.55 + (blot - 0.5) * 0.25, 0.82, pat2), 0.12, 1.0);
      rough = mix(rough, 0.24, pl.y);
    } else {
      vec2 ruv = level ? vUv * 0.33 : vec2(vUv.x * 1.2, vUv.y * 0.17);
      float rust = smoothstep(0.55, 0.85, cloudy(ruv) * 0.8 + corr * 0.32) * mix(1.0, 0.6, float(level));
      alb *= 0.74 + 0.36 * s2.w;
      alb = mix(alb, mix(vec3(0.07, 0.028, 0.014), vec3(0.24, 0.095, 0.035), s2.w), rust * 0.8);
      alb *= 1.0 - pl.x * 0.6;
      rough = clamp(mix(rough + s1.z * 0.5, 0.95, rust), 0.14, 1.0);
      metal = mix(metal, 0.05, rust);
    }
    N = normalize(Ng + (T * n.x + B * n.y) * bumpK);
    cav = s1.w * mix(0.8, 1.0, s2.w) * (1.0 - pl.x * 0.5);
  } else if (pat == 5) {
    // Planks along u: grain, rings, splits, a gap between each.
    vec3 T;
    vec3 B;
    uvFrame(Ng, vWorld, vUv, T, B);
    float w = max(param, 0.05);
    float row = floor(vUv.y / w);
    float fy = vUv.y / w - row;
    float gap = 1.0 - smoothstep(0.0, 0.05, min(fy, 1.0 - fy));
    float id = hash12(vec2(row, 3.0));
    vec2 at = vec2(vUv.x * 0.5 + id * 7.0, vUv.y * 1.35 + id * 3.0);
    vec4 s = surfG(at, dFdx(vUv) * vec2(0.5, 1.35), dFdy(vUv) * vec2(0.5, 1.35), SURF_WOOD);
    vec2 n = s.xy * 1.3 + vec2(0.0, (fy < 0.5 ? -1.0 : 1.0) * (1.0 - smoothstep(0.02, 0.14, min(fy, 1.0 - fy))) * 0.5);
    N = normalize(Ng + (T * n.x + B * n.y) * bumpK);
    alb *= (0.66 + 0.5 * id) * (0.45 + 0.65 * s.w) * mix(vec3(1.0), vec3(1.12, 1.0, 0.86), hash12(vec2(row, 9.0)));
    alb *= 1.0 - gap * 0.75;
    cav = s.w * (1.0 - gap * 0.6);
    rough = clamp(rough + s.z * 0.6, 0.2, 1.0);
  } else if (pat == 6) {
    // Living rock: broken faces within broken faces, ledges, cracks, seepage.
    float sc = 1.0 / max(param, 0.1);
    vec3 q = vWorld * sc;
    vec3 dN1;
    vec3 dN2;
    vec2 a = surfTri(q * 0.2, Ng, SURF_ROCK, dN1);
    vec2 b = surfTri(q * 0.83 + 0.4, Ng, SURF_ROCK, dN2);
    N = normalize(Ng + (dN1 * 1.5 + dN2 * 0.95) * bumpK);
    float steep = 1.0 - smoothstep(0.55, 0.85, abs(Ng.y));
    vec3 bT;
    vec3 bB;
    vec2 uv = worldFrame(vWorld, Ng, bT, bB);
    float broad = cloudy(uv * 0.045);
    cav = a.y * mix(0.45, 1.0, b.y);
    alb *= (0.34 + 0.9 * a.y) * (0.5 + 0.6 * b.y) * (0.75 + 0.5 * broad);
    // Bands of another stone, tilted with the bed.
    float band = cloudy(vec2(uv.x * 0.02 + 0.3, (vWorld.y + vWorld.x * 0.12) * 0.14));
    alb *= mix(vec3(0.8, 0.86, 1.0), vec3(1.15, 1.0, 0.86), band);
    rough = clamp(rough + a.x * 0.5 + 0.05, 0.1, 1.0);
    float seep = cloudy(vec2(uv.x * 0.16, uv.y * mix(0.16, 0.025, steep)) + 0.7);
    wetMask = max(wetMask, smoothstep(0.52, 0.74, seep) * 0.85);
  } else if (pat == 7) {
    float pulse = 1.0 - 0.15 * uGlowPulse + 0.15 * uGlowPulse * sin(uTime * 1.7 + vWorld.x * 0.5 + vWorld.z * 0.3);
    emit = crystalLight(vWorld * 0.55, vUv, alb, N, V, pulse) * param;
    // The lamp or window behind it shines through.
    emit += alb * alb * hallLight(vWorld - V * 0.6, -V) * 0.5;
    alb *= 0.12;
    rough = 0.1;
  } else if (pat == 8) {
    // Stained glass: jittered panes, each its own colour, leaded dark.
    vec2 g = vUv * 2.4;
    float fw = length(fwidth(g));
    vec4 gp = glassPanes(g, fw);
    // Too fine to make out: the window's average glow.
    vec3 pane = mix(gp.rgb, vec3(0.42, 0.62, 0.9), smoothstep(0.2, 0.7, fw));
    pane = mix(pane * pane * 1.25, alb, 0.3);
    // Hand-blown: uneven, brighter toward whatever light stands behind it.
    float blown = 0.6 + 0.5 * cloudy(vUv * 0.7) + 0.25 * vnoise(g * 5.0);
    emit = pane * param * blown * (1.0 - gp.a * 0.94);
    alb = vec3(0.02);
    rough = 0.24;
    alphaOut = 1.0 - smoothstep(0.6, 3.0, dot(emit, vec3(0.33)));
  } else if (pat == 9) {
    vec3 T;
    vec3 B;
    vec2 uv = worldFrame(vWorld, Ng, T, B) * 0.8;
    float flow = fbm3(uv * 1.3 + vec2(uTime * 0.12, uTime * 0.05));
    float flow2 = fbm3(uv * 3.1 - vec2(uTime * 0.21, -uTime * 0.07));
    vec4 s = surf(uv * 0.6 + flow * 0.08, SURF_ROCK);
    float crust = smoothstep(0.5, 0.64, flow * 0.62 + flow2 * 0.24 + s.w * 0.2);
    vec3 hot = mix(vec3(1.0, 0.28, 0.03), vec3(1.0, 0.8, 0.35), smoothstep(0.2, 0.0, flow2 - 0.3));
    emit = hot * param * (1.0 - crust) * (0.8 + 0.2 * sin(uTime * 3.0 + flow * 12.0));
    alb = mix(vec3(0.04, 0.025, 0.02), vec3(0.1, 0.05, 0.03), s.w);
    rough = mix(0.5, 0.9, crust);
    N = normalize(Ng + (T * s.x + B * s.y) * crust);
  } else if (pat == 10) {
    vec2 g = vWorld.xz / max(param, 0.05);
    vec2 f = fract(g);
    float bar = max(step(0.78, f.x), step(0.78, f.y));
    float fw = length(fwidth(g));
    bar = mix(bar, 0.4, smoothstep(0.2, 0.6, fw));
    float heat = 0.7 + 0.3 * sin(uTime * 2.3 + vWorld.x * 0.8) * sin(uTime * 1.7 + vWorld.z * 0.6);
    emit = uGrateGlow * (1.0 - bar) * heat * (0.8 + 0.4 * fbm3(vWorld.xz * 0.7 + uTime * 0.3));
    vec4 s = surf(vWorld.xz * 1.3, SURF_METAL);
    alb *= mix(0.05, 1.0, bar);
    metal = bar * metal;
    rough = clamp(rough + s.z * 0.5, 0.15, 1.0);
    // Each bar rounded over.
    vec2 r = (f - 0.89) / 0.11;
    vec2 n = s.xy + vec2(f.x > 0.78 && f.y < 0.78 ? r.x : 0.0, f.y > 0.78 && f.x < 0.78 ? r.y : 0.0) * 0.8 * (1.0 - smoothstep(0.1, 0.4, fw));
    N = normalize(Ng + vec3(n.x, 0.0, n.y));
  } else if (pat == 12) {
    // Cloth: a coarse weave, faded, torn at the foot, lit through from behind.
    vec3 T;
    vec3 B;
    uvFrame(Ng, vWorld, vUv, T, B);
    float tear = param - 0.15 - 0.35 * vnoise(vec2(vUv.x * 5.0, 1.0)) - 0.2 * vnoise(vec2(vUv.x * 17.0, 2.0));
    #ifdef TORN
    if (vUv.y > tear || vnoise(vUv * vec2(7.0, 5.0)) > 0.84) discard;
    #endif
    vec4 s = surf(vUv * 1.7, SURF_CLOTH);
    N = normalize(Ng + (T * s.x + B * s.y) * 1.2);
    alb *= (0.55 + 0.55 * s.w) * (0.8 + 0.35 * cloudy(vUv * 0.3)) * mix(1.0, 0.55, smoothstep(tear - 0.3, tear, vUv.y));
    cav = s.w;
    thin = 0.7;
    scat = vec3(0.3);
  } else if (pat == 13) {
    vec3 T;
    vec3 B;
    uvFrame(Ng, vWorld, vUv, T, B);
    vec4 s = surf(vUv * 1.6, SURF_METAL);
    float wear = smoothstep(0.02, 0.22, s.z + (cloudy(vUv * 0.5) - 0.5) * 0.4);
    alb = mix(alb, vec3(0.08, 0.07, 0.06), wear);
    metal = mix(metal, 0.0, wear);
    rough = clamp(mix(rough + s.z * 0.3, 0.9, wear), 0.1, 1.0);
    N = normalize(Ng + (T * s.x + B * s.y) * 1.1);
    cav = s.w;
  } else if (pat == 14) {
    // Wax: light soaks into it, most of all below the flame.
    float melt = vnoise(vec2(vUv.x * 14.0, vUv.y * 5.0));
    alb *= 0.9 + 0.15 * melt;
    scat = vec3(0.95, 0.6, 0.35);
    emit = vec3(1.0, 0.42, 0.12) * param * (0.55 + 0.45 * melt) * 0.5;
  } else if (pat == 15) {
    emit = alb * param;
    alphaOut = 1.0 - smoothstep(1.0, 4.0, dot(emit, vec3(0.33)));
  } else if (pat == 16) {
    // Weed and leaf: slick, thin, green where the light comes through.
    alb *= 0.7 + 0.6 * vnoise(vUv * vec2(3.0, 20.0));
    thin = 1.0;
    scat = vec3(0.3, 0.5, 0.15);
    rough = 0.35;
  } else if (metal > 0.5) {
    vec3 dN;
    vec2 a = surfTri(vWorld * 1.1, Ng, SURF_METAL, dN);
    N = normalize(Ng + dN * bumpK);
    rough = clamp(rough + a.x * 0.5, 0.05, 1.0);
    cav = a.y;
  } else if (bumpK > 0.0) {
    // Plain dressed stone (mouldings, capitals, saints).
    vec3 dN;
    vec3 dN2;
    vec2 a = surfTri(vWorld * 0.7, Ng, SURF_STONE, dN);
    vec2 b = surfTri(vWorld * 2.6 + 0.3, Ng, SURF_STONE, dN2);
    N = normalize(Ng + (dN * 1.2 + dN2 * 0.7) * bumpK);
    cav = a.y * mix(0.7, 1.0, b.y);
    alb *= (0.62 + 0.46 * a.y) * (0.8 + 0.4 * cloudy(vWorld.xz * 0.1 + vWorld.y * 0.13));
    rough = clamp(rough + a.x * 0.6, 0.1, 1.0);
  }

  // Water: damp stone above the tideline.
  bool byWater = uCaustic.r + uCaustic.g + uCaustic.b > 0.0;
  if (byWater) {
    float damp = 1.0 - smoothstep(uWaterY + 0.1, uWaterY + 1.2 + vnoise(vWorld.xz * 0.8 + vWorld.y) * 0.8, vWorld.y);
    alb = mix(alb, alb * vec3(0.5, 0.66, 0.6), damp * 0.8);
    rough = mix(rough, 0.28, damp * 0.7);
  }

  // Rain: darker, glossier; the hollows of the floor fill and mirror the sky.
  float puddle = 0.0;
  if (wetMask > 0.0) {
    alb *= mix(1.0, 0.5, wetMask);
    rough = mix(rough, 0.2 + 0.25 * (1.0 - cav), wetMask * 0.85);
    if (level && uWet > 0.0) {
      puddle = smoothstep(0.5, 0.58, cloudy(vWorld.xz * 0.043) * 0.86 + (1.0 - cav) * 0.26);
      if (puddle > 0.0) {
        vec2 r = ripples(vWorld.xz, uTime) * (1.0 - smoothstep(8.0, 20.0, dist)) * 0.16 + rippleSlope(vWorld.xz, 0.5, uTime * 2.0) * 0.03;
        N = normalize(mix(N, vec3(r.x, 1.0, r.y), puddle));
        rough = mix(rough, 0.03, puddle);
        alb = mix(alb, alb * 0.35, puddle);
        cav = mix(cav, 1.0, puddle);
      }
    }
  }

  cav = min(cav * 1.35, 1.0);
  float NdL = dot(N, L);
  float NdV = max(dot(N, V), 1e-3);
  // The sun: past the pillars, through the windows, past whoever stands here.
  vec3 reach = dot(Ng, L) > -0.25 || thin > 0.0 ? hallSun(vWorld, Ng) : vec3(0.0);
  if (reach.r + reach.g + reach.b > 0.004) reach *= charShadow(vShadow);
  vec3 sun = uSunColor * reach;
  vec3 amb = mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5);
  // Corners and the foot of walls see less of the hall.
  float ao = mix(0.5, 1.0, smoothstep(0.0, 2.2, vWorld.y - uFloorY + (Ng.y > 0.7 ? 1.5 : 0.0))) * cav;

  vec3 Hv = normalize(L + V);
  float NdH = max(dot(N, Hv), 0.0);
  float a2 = specAlpha2(rough, N, 0.04);
  float dd = NdH * NdH * (a2 - 1.0) + 1.0;
  float D = a2 / (PI * dd * dd);
  float F0 = mix(0.04, 1.0, metal);
  float F = F0 + (1.0 - F0) * pow(1.0 - max(dot(Hv, V), 0.0), 5.0);
  float nl = max(NdL, 0.0);
  float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float G = (NdV / (NdV * (1.0 - k) + k)) * (nl / (nl * (1.0 - k) + k));
  float spec = min(D * F * G / (4.0 * NdV + 1e-3), 14.0);
  vec3 specCol = mix(vec3(1.0), alb, metal);
  float so = specOcclusion(NdV, cav, rough);

  vec3 R = reflect(-V, N);
  vec3 env = mix(uEnvGround, uEnvSky, smoothstep(-0.35, 0.45, R.y));
  if (metal > 0.3 || pat == 7) {
    float shapes = noise3(R * vec3(3.2, 6.0, 3.2) + 2.0) * 0.65 + noise3(R * vec3(8.0, 13.0, 8.0)) * 0.35;
    env *= 0.25 + 2.2 * smoothstep(0.38, 0.72, shapes);
  }
  // Lightning shows in everything that shines.
  env += uFlashLight * vec3(0.55, 0.65, 1.0) * 0.7 * smoothstep(-0.1, 0.5, R.y);
  vec3 dnx = dFdx(N);
  vec3 dny = dFdy(N);
  float edgeAA = 1.0 - smoothstep(0.03, 0.35, dot(dnx, dnx) + dot(dny, dny));
  float Fr = F0 + (1.0 - F0) * pow(1.0 - NdV, 5.0) * edgeAA;

  vec3 at = vWorld + Ng * 0.3;
  vec3 col = alb * (1.0 - metal) * (scatterDiffuse(NdL, scat) * sun + amb * ao);
  col += specCol * spec * sun * so;
  col += pointLights(vWorld, N, V, alb * (1.0 - metal * 0.7), rough, 0.15) * mix(1.0, 0.8, metal) * mix(1.0, cav, 0.6);
  // The hall's own steady light (baked): on matte stone as diffuse light, on polished
  // metal and wet floors as a blurred reflection of it.
  vec3 lvC;
  vec3 lvB;
  hallFetch(at, lvC, lvB);
  vec3 hall = hallFrom(lvC, lvB, N);
  col += alb * (1.0 - metal) * hall * mix(0.6, 1.0, ao);
  if (thin > 0.0) col += alb * thin * (hallLight(at - Ng * 0.6, -N) * 0.6 + uSunColor * reach * throughLight(N, V, L, 2.0) * 1.6);

  // Level and wet, or polished: the hall itself, upside down in it.
  float mirrorK = 0.0;
  if (level && uMirrorP.y > 0.5 && abs(vWorld.y - uMirrorP.x) < 0.3) {
    float shine = max(puddle, max(wetMask * 0.75, uPolish * smoothstep(0.95, 0.25, rough)));
    mirrorK = shine;
    if (shine > 0.01) {
      vec3 m = mirrorAt(vWorld, N.xz, dist, clamp(rough * 1.15 - 0.03, 0.0, 1.0));
      float fm = mix(schlick(F0, NdV, rough), 0.03 + 0.97 * pow(1.0 - NdV, 4.0), puddle);
      col = mix(col, m * mix(vec3(1.0), alb, metal), fm * shine * mix(so, 1.0, puddle));
    }
  }
  float rest = 1.0 - mirrorK;
  col += specCol * env * Fr * (1.0 - rough) * (1.0 - rough) * mix(0.35, 1.0, metal) * so * rest;
  col += specCol * hallFrom(lvC, lvB, R) * Fr * (1.0 - rough) * mix(0.3, 1.0, metal) * so * rest;
  // Without a mirror picture: the fires and windows around, as long bright smears.
  if (uMirrorP.y < 0.5 && uInMirror < 0.5) col += puddle * (env * 0.08 + hallLight(vWorld + R * 2.5, -R) * Fr * 1.4);

  if (byWater) {
    // Light bunched by the waves: thrown down onto what lies under the water, and up
    // from wherever the sun strikes it onto the stone above.
    float up = vWorld.y - uWaterY;
    vec2 slide = L.xz / max(L.y, 0.2) * up;
    if (up < 0.03) {
      col += alb * uCaustic * causticLight(vWorld.xz - slide, uTime) * (uSunColor * reach * 2.2 + hall * 1.1) * sat(N.y * 0.7 + 0.3) * exp(up * 0.5);
    } else if (up < 9.0) {
      vec3 from = vec3(vWorld.x + slide.x, uWaterY + 0.1, vWorld.z + slide.y);
      float face = sat(dot(N, vec3(L.x, -L.y, L.z)) * 0.8 + 0.25);
      if (face > 0.0) {
        vec3 lit = hallSun(from, vec3(0.0, 1.0, 0.0)) * uSunColor + hallLight(from, vec3(0.0, 1.0, 0.0)) * 0.35;
        col += alb * uCaustic * causticLight(from.xz * 0.8 + vWorld.y * 0.12, uTime) * lit * face * 1.5 * (1.0 - smoothstep(1.0, 9.0, up));
      }
    }
  }
  // Lightning floods the upward faces with cold light.
  col += (alb * cav + specCol * (1.0 - rough) * 0.3) * uFlashLight * vec3(0.55, 0.65, 1.0) * (0.25 + 0.75 * sat(N.y * 0.6 + 0.4));
  col += emit + alb * glow;
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(col, alphaOut);
}
`;

// Cloth with holes in it needs a shader that can leave pixels out, and phone graphics
// chips draw everything hidden behind such a surface as well. So only the cloth gets it:
// the stone is drawn with one that never does.
function tornArena(material) {
  material.torn ||= new THREE.ShaderMaterial({ uniforms: material.uniforms, vertexShader: vert, fragmentShader: frag, side: material.side, defines: { TORN: 1 } });
  return material.torn;
}

export function makeArenaMaterial(shared, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uFloorY: { value: o.floorY ?? 0 },
      uWaterY: { value: o.waterY ?? -100 },
      uCaustic: { value: new THREE.Vector3(...(o.caustic || [0, 0, 0])) },
      uWet: { value: o.wet ?? 0 },
      uPolish: { value: o.polish ?? 0 },
      uGrateGlow: { value: new THREE.Vector3(...(o.grateGlow || [2.5, 0.7, 0.15])) },
      uGlowPulse: { value: o.glowPulse ?? 1 },
      uMoss: { value: o.moss ?? 0 },
    },
    vertexShader: vert,
    fragmentShader: frag,
    side: o.side ?? THREE.FrontSide,
  });
}

// ---------------------------------------------------------------------------
// Building blocks for arenas. Everything lands in one MeshBuilder (no bones);
// uv is in metres wherever a pattern reads it.
// ---------------------------------------------------------------------------

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

export function place(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, _s);
}

export class ArenaBuilder extends MeshBuilder {
  constructor() {
    super(null);
  }

  // A three.js geometry with uv rescaled to metres (su x sv).
  geo(geometry, m, matrix, su = 1, sv = 1) {
    this.add(geometry, m, null, { matrix, uvFn: (p, u, v) => [u * su, v * sv] });
    geometry.dispose();
  }

  box(w, h, d, m, matrix) {
    const g = new THREE.BoxGeometry(w, h, d);
    // Per-face uv in metres: each face's own extent.
    const uv = g.attributes.uv;
    const n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(n.getX(i));
      const ny = Math.abs(n.getY(i));
      const su = nx > 0.5 ? d : w;
      const sv = ny > 0.5 ? d : h;
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    this.add(g, m, null, { matrix });
    g.dispose();
  }

  cylinder(rTop, rBot, h, m, matrix, radial = 16, open = false) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, radial, 1, open);
    this.geo(g, m, matrix, Math.PI * (rTop + rBot), h);
  }

  // Lathe a profile [[r, y], ...] around Y.
  lathe(profile, m, matrix, segs = 24) {
    const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, segs);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
    const circ = Math.PI * 2 * Math.max(...profile.map((p) => p[0]));
    this.geo(g, m, matrix, circ, len);
  }

  // A chiselled crystal shard standing on the matrix's origin, along its +Y.
  crystal(r, h, m, matrix, sides = 6, tip = 0.35) {
    const o = new THREE.Vector3().setFromMatrixPosition(matrix);
    const d = new THREE.Vector3(0, 1, 0).transformDirection(matrix);
    const seed = Math.abs(Math.sin(o.x * 12.9 + o.y * 7.7 + o.z * 78.2 + d.x * 31.7) * 43758.5);
    let k = seed - Math.floor(seed);
    const rnd = () => (k = (k * 9301.17 + 0.2113) % 1);
    shard(this, o, d, h, r, m, { sides, tip, twist: rnd() * 6, flat: 0.65 + rnd() * 0.3, rnd });
  }

  // A boulder: a lumpy ball split by a few flat breaks, worn at the edges.
  rock(r, m, matrix, seed = 0, detail = 2) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const P = g.attributes.position;
    const v = new THREE.Vector3();
    const cuts = Array.from({ length: 7 }, (_, k) => {
      const a = Math.sin(seed * 12.9 + k * 4.1) * 43758.5;
      const b = Math.sin(seed * 7.3 + k * 9.7) * 24634.6;
      const u = (a - Math.floor(a)) * 2 - 1;
      const th = (b - Math.floor(b)) * 6.283;
      const w = Math.sqrt(1 - u * u);
      return [new THREE.Vector3(Math.cos(th) * w, u, Math.sin(th) * w), 0.62 + ((k * 0.37 + seed) % 1) * 0.25];
    });
    const sums = new Map();
    const key = [];
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      key.push(`${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`);
      v.multiplyScalar(1 + (noise3(v.x * 1.4 + seed * 5, v.y * 1.4, v.z * 1.4) - 0.5) * 0.7);
      for (const [n, d] of cuts) {
        const e = v.dot(n) - d;
        if (e > 0) v.addScaledVector(n, -e * 0.93);
      }
      v.multiplyScalar(1 + (noise3(v.x * 5 + seed, v.y * 5, v.z * 5) - 0.5) * 0.12);
      P.setXYZ(i, v.x * r, v.y * r, v.z * r);
    }
    g.computeVertexNormals();
    // Blend the facets' normals half way: broken faces, softened by wear.
    const N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const s = sums.get(key[i]) || new THREE.Vector3();
      s.add(v.fromBufferAttribute(N, i));
      sums.set(key[i], s);
    }
    const w = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.copy(sums.get(key[i])).normalize();
      w.fromBufferAttribute(N, i).lerp(v, 0.72).normalize();
      N.setXYZ(i, w.x, w.y, w.z);
    }
    this.add(g, m, null, { matrix });
    g.dispose();
  }

  // Extrude a 2D shape (THREE.Shape) by depth along +Z, then place it.
  extrude(shape, depth, m, matrix, bevel = 0) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
      curveSegments: 10,
    });
    this.add(g, m, null, { matrix, uvFn: (p, u, v) => [u, v] });
    g.dispose();
  }

  torus(R, r, m, matrix, radial = 10, tubular = 32, arc = Math.PI * 2) {
    const g = new THREE.TorusGeometry(R, r, radial, tubular, arc);
    this.geo(g, m, matrix, R * arc, r * Math.PI * 2);
  }

  mesh(material) {
    const g = this.build();
    const pat = g.attributes.aPat;
    const idx = g.index.array;
    const cloth = [];
    const rest = [];
    for (let i = 0; i < idx.length; i += 3) (Math.round(pat.getX(idx[i])) === APAT.banner ? cloth : rest).push(idx[i], idx[i + 1], idx[i + 2]);
    if (cloth.length) {
      idx.set(rest);
      idx.set(cloth, rest.length);
      g.addGroup(0, rest.length, 0);
      g.addGroup(rest.length, cloth.length, 1);
    }
    const mesh = new THREE.Mesh(g, cloth.length ? [material, tornArena(material)] : material);
    mesh.frustumCulled = false;
    return mesh;
  }
}

// A toothed gear outline (in XY), with a bore and optional spoke cut-outs.
export function gearShape(r, teeth, { tooth = 0.12, bore = 0.18, spokes = 0, rim = 0.22 } = {}) {
  const shape = new THREE.Shape();
  const ro = r;
  const ri = r * (1 - tooth);
  const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = i % 4;
    const rr = k === 1 || k === 2 ? ro : ri;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * bore, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  // Spoked gears: windows between the hub and the rim.
  if (spokes > 0) {
    const inner = r * bore * 1.8;
    const outer = ri * (1 - rim);
    for (let s = 0; s < spokes; s++) {
      const a0 = (s / spokes) * Math.PI * 2 + 0.18;
      const a1 = ((s + 1) / spokes) * Math.PI * 2 - 0.18;
      const w = new THREE.Path();
      w.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
      for (let i = 0; i <= 8; i++) {
        const a = a0 + ((a1 - a0) * i) / 8;
        w.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      }
      w.lineTo(Math.cos(a1) * inner, Math.sin(a1) * inner);
      w.closePath();
      shape.holes.push(w);
    }
  }
  return shape;
}

// A pointed (gothic) arch outline: springing at y0, span w, rise to the apex.
export function pointedArch(w, y0, rise, n = 10) {
  const r = (w * w * 0.25 + rise * rise) / w; // circle radius through springers and apex
  const pts = [];
  const cx = -w / 2 + r;
  const a0 = Math.PI;
  const a1 = Math.atan2(rise, -cx);
  for (let i = 0; i <= n; i++) {
    // Left arc from the springer to the apex.
    const a = a0 + (a1 - a0) * (i / n);
    pts.push([cx + Math.cos(a) * r, y0 + Math.sin(a) * r]);
  }
  for (let i = n - 1; i >= 0; i--) pts.push([-pts[i][0], pts[i][1]]);
  return pts;
}
