// The look of everything that moves on the pitch: layered car paint, glass, metal, rubber and
// lights, all reflecting a cube map captured inside the stadium.
import * as THREE from 'three';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from '../glsl.js';
import { SHADOW_UNIFORMS } from '../renderer.js';
import { M } from './materials.js';
import { FIELD_UNIFORMS, FIELD_GLSL } from '../pitch.js';

export { M };

export const ENV_UNIFORMS = {
  uEnv: { value: null },
  uEnvLod: { value: 8 },
  uEnvBox: { value: 1 }, // 1: reflections slide past as you drive through the arena
  uEnvGain: { value: 1 },
};

export const REFLECTION_GLSL = /* glsl */ `
uniform samplerCube uEnv;
uniform float uEnvLod, uEnvBox, uEnvGain;
vec3 envAt(vec3 w, vec3 R, float rough) {
  vec3 d = R;
  if (uEnvBox > 0.5) {
    vec3 iv = 1.0 / (R + sign(R) * 1e-4 + 1e-5);
    vec3 a = (vec3(50.0, 60.0, 72.0) - w) * iv, b = (vec3(-50.0, -0.05, -72.0) - w) * iv;
    vec3 m = max(a, b);
    float t = max(min(m.x, min(m.y, m.z)), 0.0);
    d = w + R * t - vec3(0.0, 3.0 * smoothstep(0.02, -0.12, R.y), 0.0); // what faces the sky never mirrors grass
  }
  return textureLod(uEnv, vec3(-d.x, d.y, d.z), rough * uEnvLod).rgb * uEnvGain;
}
float D_ggx(float nh, float r) { float a = r * r; float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
// direct sun highlight
float specSun(vec3 N, vec3 V, vec3 L, float r) {
  vec3 H = normalize(L - V);
  float nh = max(dot(N, H), 0.0), nl = max(dot(N, L), 0.0), lh = max(dot(L, H), 0.05);
  return min(D_ggx(nh, max(r, 0.045)) * nl * 0.25 / (lh * lh * (r + 0.5)), 60.0);
}
`;

const VERT = /* glsl */ `
attribute vec4 aMat;
attribute vec2 aUv;
varying vec3 vW, vN, vP, vON;
varying vec4 vM;
varying vec2 vUv;
void main() {
  vP = position; vON = normal; vM = vec4(aMat.x, aMat.yzw / 255.0); vUv = aUv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vP, vON;
varying vec4 vM;
varying vec2 vUv;
uniform sampler2D tSheet;
uniform vec3 uPaint, uAccent, uTeam;
uniform float uFinish, uBrake, uHeat, uPower, uFlashHit, uSeed, uDecalOn, uWheel, uGlassPass;
uniform sampler2D tDecal;
${NOISE}
${ATMOS}
${FIELD_GLSL}
${REFLECTION_GLSL}
// lines and artwork are drawn flat in car space: left side, right side and top
float gX;
vec4 decal(vec3 p, vec3 n) {
  gX = length(fwidth(p)) * 0.6 / 136.0;
  vec3 a = abs(n);
  float u = (p.z + 56.0) / 136.0;
  vec2 q;
  float w = 1.0;
  float up = clamp((p.y + 17.0) / 68.0, 0.01, 0.99), ac = clamp(p.x / 96.0 + 0.5, 0.01, 0.99);
  if (a.x > max(a.y, a.z * 0.7)) q = vec2(p.x > 0.0 ? u : 1.0 - u, (p.x > 0.0 ? 0.75 : 0.5) + up * 0.25);
  else if (a.y > a.z * 0.7) q = vec2(u, 0.150390625 + ac * 0.349609375);
  else q = vec2(ac * 0.5 + (p.z > 0.0 ? 0.0 : 0.5), up * 0.150390625);
  // the choice of view jumps between pixels, so derive the mip level from the surface instead
  return textureGrad(tDecal, q, vec2(gX, gX * 0.5) , vec2(gX * 0.5, gX));
}
void main() {
  int k = int(vM.x + 0.5);
  float ao = vM.y;
  vec3 N = normalize(vN);
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  // some panels were modelled with their shading turned inside out: trust the surface itself
  vec3 Ng = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(Ng, V) > 0.0) Ng = -Ng;
  if (dot(N, Ng) < -0.05) N = -N;
  bool inner = !gl_FrontFacing && (k == 0 || k == 20 || k == 21); // inside of the bodywork, seen through a window or an open arch
  if (dot(N, V) > 0.0) N = normalize(N - V * dot(N, V) * 1.02);
  float nv = max(dot(N, -V), 0.001);
  vec3 alb = vec3(0.02), em = vec3(0.0);
  float metal = 0.0, rough = 0.5, coat = 0.0, coatR = 0.03, diffuseOcc = 1.0;
  vec3 N2 = N;
  if (inner) { alb = vec3(0.018, 0.018, 0.02); rough = 0.9; ao *= 0.5; }
  else if (k == ${M.PAINT} || k == ${M.ACCENT}) {
    vec4 d = uDecalOn > 0.5 ? decal(vP, vON) : vec4(0.0);
    vec3 base = k == ${M.PAINT} ? uPaint : uAccent;
    if (k == ${M.PAINT}) base = mix(base, uAccent, d.g);
    base = mix(base, vec3(0.86), d.b);
    base = mix(vec3(dot(base, vec3(0.3, 0.59, 0.11))), base, 0.8); // real pigment is never pure
    alb = base; coat = 1.0; coatR = 0.0; rough = 0.42; metal = 0.35;
    float fl = 0.0;
    if (dist < 2.4) { vec3 c = floor(vP * 26.0); fl = hash12(c.xy + c.z * 17.0); }
    if (uFinish < 0.5) { metal = 0.0; rough = 0.6; }                       // solid colour under lacquer
    else if (uFinish < 1.5) { metal = 0.62; rough = 0.46; float face = nv * nv; alb *= mix(0.62, 1.3, face); N2 = normalize(N + (vec3(fl, fract(fl * 7.3), fract(fl * 13.7)) - 0.5) * 0.05 * step(0.001, fl) * smoothstep(2.4, 1.0, dist)); } // metallic: light when you face it, deep at the edges
    else if (uFinish < 2.5) { metal = 0.1; rough = 0.62; coat = 0.16; coatR = 0.42; }  // matte
    else if (uFinish < 3.5) { // pearl: hue slides with the viewing angle
      float f = pow(1.0 - nv, 1.4);
      vec3 shift = mix(alb.gbr, vec3(0.75, 0.3, 0.9), 0.35);
      alb = mix(alb * 1.1, shift, f * 0.8 * (1.0 - d.b)); metal = 0.62; rough = 0.34;
    } else if (uFinish < 4.5) { metal = 1.0; rough = 0.07; coat = 0.4; alb = mix(vec3(0.72), alb * 1.3 + 0.04, 0.72); } // tinted chrome
    else if (uFinish < 5.5) { // carbon weave with paint showing in the artwork
      vec2 q = (abs(vON.y) > 0.6 ? vP.xz : abs(vON.x) > 0.6 ? vP.zy : vP.xy) * 0.9;
      vec2 c = floor(q); float tw = mod(c.x + c.y, 2.0);
      float s = tw > 0.5 ? sin(fract(q.x) * 3.1416) : sin(fract(q.y) * 3.1416);
      s = mix(s, 0.6, smoothstep(4.0, 12.0, dist));
      alb = mix(vec3(0.012, 0.013, 0.015) + s * mix(vec3(0.03), uPaint * 0.16, 0.6), base, max(d.g, d.b)); metal = 0.3; rough = 0.35;
    } else { // liquid: slow bands of lighter colour drift over the body
      float w = fbm(vP.zy * 0.045 + vec2(uTime * 0.16 + uSeed, vP.x * 0.03));
      float b = smoothstep(0.42, 0.5, w) - smoothstep(0.52, 0.6, w);
      alb = mix(alb * 0.7, mix(uAccent, vec3(1.0), 0.15), b * 0.85); em += uAccent * b * 0.35; metal = 0.6; rough = 0.3;
    }
    // shut lines between the panels
    float gap = d.r;
    alb *= 1.0 - gap * 0.86; coat *= 1.0 - gap * 0.9; ao *= 1.0 - gap * 0.6; metal *= 1.0 - gap;
    // road dirt low on the body
    float mud = smoothstep(4.0, -10.0, vP.y) * (0.25 + 0.75 * vnoise(vP.zy * 0.35 + uSeed)) * 0.16;
    alb = mix(alb, vec3(0.06, 0.055, 0.03), mud); coat *= 1.0 - mud;
  } else if (k == ${M.GLASS}) { alb = vec3(0.004, 0.006, 0.007); rough = 0.05; coat = 1.0; coatR = 0.0; }
  else if (k == ${M.LENS}) { alb = vec3(0.0); rough = 0.05; coat = 1.0; coatR = 0.0; }
  else if (k == ${M.GLOSS}) { alb = vec3(0.012, 0.013, 0.015); rough = 0.3; coat = 0.9; coatR = 0.05; }
  else if (k == ${M.PLASTIC}) { alb = vec3(0.022, 0.023, 0.026); rough = 0.62; coat = 0.12; coatR = 0.4; }
  else if (k == ${M.METAL}) { alb = vec3(0.42, 0.44, 0.48); metal = 1.0; rough = 0.34; }
  else if (k == ${M.CHROME}) { alb = vec3(0.8, 0.82, 0.86); metal = 1.0; rough = 0.08; }
  else if (k == ${M.GOLD}) { alb = vec3(0.9, 0.56, 0.14); metal = 1.0; rough = 0.2; }
  else if (k == ${M.RIM}) { alb = mix(vec3(0.62, 0.64, 0.68), uAccent, uWheel); metal = 1.0 - 0.45 * uWheel; rough = 0.24; coat = 0.7; }
  else if (k == ${M.RIMDARK}) { alb = vec3(0.05, 0.053, 0.06); metal = 0.7; rough = 0.35; coat = 0.6; coatR = 0.1; }
  else if (k == ${M.DISC}) {
    float r = length(vP.yz);
    alb = vec3(0.3, 0.3, 0.32) * (0.8 + 0.2 * sin(r * 26.0)); metal = 1.0; rough = 0.4;
    em += vec3(1.0, 0.16, 0.02) * uBrake * uHeat * 0.9;
  } else if (k == ${M.CALIPER}) { alb = uTeam; rough = 0.35; coat = 0.9; }
  else if (k == ${M.CARBON}) {
    vec2 q = (abs(vON.y) > 0.6 ? vP.xz : abs(vON.x) > 0.6 ? vP.zy : vP.xy) * 1.1;
    vec2 c = floor(q); float s = mod(c.x + c.y, 2.0) > 0.5 ? sin(fract(q.x) * 3.1416) : sin(fract(q.y) * 3.1416);
    s = mix(s, 0.6, smoothstep(3.0, 10.0, dist));
    alb = vec3(0.01, 0.0105, 0.012) + s * 0.022; metal = 0.25; rough = 0.35; coat = 1.0; coatR = 0.04;
  } else if (k == ${M.GRILLE}) {
    vec2 q = (abs(vON.z) > 0.5 ? vP.xy : abs(vON.y) > 0.5 ? vP.xz : vP.zy) * vec2(1.15, 1.0) * 0.85;
    q.x += 0.5 * mod(floor(q.y), 2.0);
    float h = length((fract(q) - 0.5) * vec2(0.9, 1.0));
    float bar = mix(smoothstep(0.34, 0.42, h), 0.35, smoothstep(5.0, 14.0, dist));
    alb = mix(vec3(0.002), vec3(0.05, 0.052, 0.058), bar); rough = 0.4; metal = 0.5 * bar; ao *= 0.35 + 0.65 * bar; coat = 0.3 * bar; coatR = 0.2;
  } else if (k == ${M.HEAD}) {
    float rib = 0.8 + 0.2 * sin(vP.x * 2.6 + vP.y * 0.8);
    alb = vec3(0.5); metal = 0.6; rough = 0.2; coat = 1.0; coatR = 0.0;
    em += vec3(1.0, 0.94, 0.85) * (1.1 + 5.0 * uNight) * rib;
  } else if (k == ${M.TAIL}) {
    float ridge = 0.7 + 0.3 * sin(vP.x * 3.2);
    alb = vec3(0.12, 0.004, 0.004); coat = 1.0; coatR = 0.0; rough = 0.3;
    em += vec3(1.0, 0.035, 0.02) * (0.7 + 0.8 * uNight + uBrake * 5.0) * ridge;
  } else if (k == ${M.TIRE}) {
    float r = length(vP.yz), a = atan(vP.y, vP.z);
    float side = smoothstep(0.55, 0.75, abs(vON.x));
    // chunky directional tread on top, ribs and lettering-like marks on the wall
    float t = a * 11.0 + abs(vP.x) * 0.75;
    float block = smoothstep(0.1, 0.2, abs(fract(t) - 0.5)) * smoothstep(0.35, 0.65, abs(vP.x)) * smoothstep(0.2, 0.45, abs(abs(vP.x) - 3.1));
    float wall = 0.75 + 0.25 * step(0.4, fract(a * 9.55)) * smoothstep(0.35, 0.1, abs(r / max(uSeed * 0.0 + 12.5, 1.0) - 0.84) * 10.0);
    alb = vec3(0.02, 0.0205, 0.022) * mix(0.45 + 0.75 * block, wall, side);
    rough = 0.78; coat = 0.1 * side; coatR = 0.45; ao *= mix(0.55 + 0.45 * block, 1.0, side);
    alb = mix(alb, vec3(0.05, 0.06, 0.02), 0.18 * (1.0 - side));
  } else if (k == ${M.NOZZLE}) {
    alb = vec3(0.05); metal = 0.9; rough = 0.4;
    em += uTeam * (0.5 + uHeat * 5.0) + vec3(1.0, 0.5, 0.2) * uHeat * 1.5;
  } else if (k == ${M.GLOW}) { alb = uAccent * 0.2; em += uTeam * 2.6; coat = 1.0; coatR = 0.0; }

  else if (k == ${M.TEX}) {
    vec4 t = texture2D(tSheet, vUv);
    if (t.a < 0.4) discard;
    alb = t.rgb + 0.004; rough = clamp(vM.z, 0.08, 0.95); metal = vM.w * 0.9;
    coat = smoothstep(0.45, 0.15, vM.z) * (1.0 - metal * 0.6); coatR = vM.z * 0.4;
  } else if (!inner && k == ${M.HEADTEX}) {
    alb = vec3(0.5); metal = 0.6; rough = 0.2; coat = 1.0; coatR = 0.0;
    em += vec3(1.0, 0.95, 0.87) * (0.9 + 5.0 * uNight) * (0.45 + 0.55 * nv * nv) * (0.8 + 0.2 * sin(vP.x * 9.0));
  } else if (!inner && k == ${M.TAILTEX}) {
    alb = texture2D(tSheet, vUv).rgb; coat = 1.0; coatR = 0.0; rough = 0.3;
    float red = smoothstep(0.02, 0.2, alb.r - max(alb.g, alb.b));
    em += alb * mix(0.4 + 2.0 * uNight, 0.12 + 0.8 * uNight + uBrake * 4.0, red);
    alb *= 0.6;
  }

  float sh = sunShadow(vW + N * 0.12, 0.0008);
  vec3 L = uLightDir;
  float nl = max(dot(N, L), 0.0);
  vec3 F0 = mix(vec3(0.04), alb, metal);
  vec3 dif = alb * (1.0 - metal);
  vec3 amb = ambient(N) * ao;
  float gnd = clamp(0.5 - N.y * 0.5, 0.0, 1.0);
  vec3 spill = boardGlow(vW.xz) * (0.35 + 0.65 * gnd) * smoothstep(9.0, 0.0, vW.y) + movingLights(vW, N) * 0.8;
  vec3 col = dif * (uSun * nl * sh + amb * 1.45 + spill);
  // stadium floodlights from every side, so a car is never just a silhouette
  col += alb * (0.35 + 0.65 * clamp(dot(N, normalize(-V + vec3(0.0, 0.7, 0.0))), 0.0, 1.0)) * ao * 0.07;
  // base layer reflection (blurry, tinted by the paint)
  vec3 R = reflect(V, N2);
  float occ = clamp(ao * 1.15 + 0.12 * max(R.y, 0.0), 0.0, 1.0);
  vec3 Fb = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  float under = smoothstep(-0.25, 0.1, R.y); // the car's own shadow darkens what it mirrors below
  vec3 e = envAt(vW, normalize(R), rough * 0.82);
  col += e * Fb * occ * mix(0.45, 1.0, under) * (1.0 - rough * 0.35);
  col += uSun * sh * F0 * specSun(N2, V, L, rough);
  // clear coat on top: sharp and colourless
  if (coat > 0.0) {
    float Fc = (0.06 + 0.94 * pow(1.0 - nv, 4.4)) * coat;
    vec3 Rc = reflect(V, N);
    vec3 ec = envAt(vW, Rc, coatR + 0.05);
    ec *= 1.0 + 0.7 * smoothstep(0.0, 0.5, Rc.y); // the open sky is far brighter than the stands
    col = col * (1.0 - Fc) + ec * Fc * occ * mix(0.5, 1.0, under);
    col += uSun * sh * coat * 0.05 * specSun(N, V, L, coatR + 0.05);
  }
  if (uGlassPass > 0.5) {
    // see-through: what it mirrors is added, what is behind it is tinted
    float Fg = 0.045 + 0.955 * pow(1.0 - nv, 5.0);
    bool lens = k == 22;
    vec3 g = envAt(vW, reflect(V, N), 0.03) * Fg * 1.15 + uSun * sh * 0.05 * specSun(N, V, L, 0.05) + amb * (lens ? 0.004 : 0.012);
    gl_FragColor = vec4(g, clamp((lens ? 0.06 : 0.42) + Fg, 0.0, 1.0));
    return;
  }
  if (uWet > 0.01) col += envAt(vW, reflect(V, N), 0.1) * 0.05 * uWet * max(N.y, 0.0);
  em += uTeam * uPower * (0.35 + 0.65 * pow(1.0 - nv, 2.0));
  em += vec3(1.0) * uFlashHit * pow(1.0 - nv, 1.5);
  col += em;
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

let blankTex = null;
export function blankDecal() {
  if (!blankTex) { blankTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blankTex.needsUpdate = true; }
  return blankTex;
}

export function carMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      ...LIGHT_UNIFORMS, ...SHADOW_UNIFORMS, ...FIELD_UNIFORMS, ...ENV_UNIFORMS,
      uPaint: { value: new THREE.Color(0.05, 0.2, 0.8) }, uAccent: { value: new THREE.Color(0.8, 0.8, 0.8) }, uTeam: { value: new THREE.Color(0.1, 0.3, 1) },
      uFinish: { value: 1 }, uBrake: { value: 0 }, uHeat: { value: 0 }, uPower: { value: 0 }, uFlashHit: { value: 0 }, uSeed: { value: 0 }, uWheel: { value: 0 },
      uDecalOn: { value: 0 }, uGlassPass: { value: 0 }, tDecal: { value: blankDecal() }, tSheet: { value: blankDecal() },
    },
  });
}

// windows and lamp covers: same light as the body, blended over the cabin behind them
export function glassMaterial(body) {
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  m.uniforms = { ...body.uniforms, uGlassPass: { value: 1 } };
  return m;
}
