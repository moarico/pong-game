// The stadium: curved ramps, LED boards, glass, goals, two-tier stands with canopy roofs,
// big screens, light masts, flags and boost pads. Units are metres; y = 0 is the pitch.
import * as THREE from 'three';
import { ARENA, S, BIG_PADS, SMALL_PADS } from '../config.js';
import { wallOutline } from '../arena.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';
import { Builder, KIND, sceneryMaterial, SCENERY_UNIFORMS } from './geo.js';
import { FIELD_GLSL, FIELD_UNIFORMS, MAX_OBJ } from './pitch.js';
import { SHADOW_UNIFORMS, LAYER } from './renderer.js';
import { boardTexture, ScreenTexture, flagTexture } from './textures.js';
import { Crowd } from './crowd.js';

const HX = ARENA.halfX * S, HZ = ARENA.halfZ * S, H = ARENA.height * S, RR = ARENA.rampR * S;
const GW = ARENA.goalHalfW * S, GH = ARENA.goalH * S, GD = ARENA.goalDepth * S;
export const GAP = 11.6; // half width of the opening in the end stands
const BOARD0 = RR, BOARD1 = 4.7;

const BLUE = [0.012, 0.09, 0.42], ORANGE = [0.55, 0.12, 0.012];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const teamMix = (z) => mix3(BLUE, ORANGE, smooth(-16, 16, z));

// wall outline in metres with outward normals; split at the goal mouths and the stand gaps
export function outline(step = 4, arcs = 10) {
  const src = wallOutline(step / S, arcs).map((p) => ({ x: p.x * S, z: p.z * S, ox: -p.nx, oz: -p.nz, end: p.wall === 'orange' ? 1 : p.wall === 'blue' ? -1 : 0 }));
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const a = src[i], b = src[(i + 1) % src.length];
    out.push(a);
    if (Math.abs(a.oz) > 0.99 && Math.abs(b.oz) > 0.99) {
      const cuts = [GAP, -GAP].map((gx) => (gx - a.x) / (b.x - a.x)).filter((t) => t > 1e-4 && t < 1 - 1e-4).sort((p, q) => p - q);
      for (const t of cuts) out.push({ x: a.x + (b.x - a.x) * t, z: a.z, ox: a.ox, oz: a.oz, end: a.end });
    }
  }
  let s = 0;
  out.forEach((p, i) => { if (i) s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z); p.s = s; });
  return out;
}

// sweep a cross-section [offset outward, y] around the outline. Walking outward or upward
// makes faces that look at the pitch or the sky.
export function sweep(b, ring, prof, { skip = null, colorOf = null, ao = null } = {}) {
  const n = ring.length;
  for (let j = 0; j < prof.length - 1; j++) {
    const [o0, y0] = prof[j], [o1, y1] = prof[j + 1];
    const l = Math.hypot(o1 - o0, y1 - y0) || 1;
    const no = -(y1 - y0) / l, ny = (o1 - o0) / l;
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      if (skip && skip(p, q)) continue;
      const v = (r, o, y, a) => b.vert([r.x + r.ox * o, y, r.z + r.oz * o], [r.ox * no, ny, r.oz * no], colorOf ? colorOf(r.x + r.ox * o, y, r.z + r.oz * o) : b.color, a);
      const a0 = ao ? ao[j] : 1, a1 = ao ? ao[j + 1] : 1;
      const k = v(p, o0, y0, a0); v(q, o0, y0, a0); v(q, o1, y1, a1); v(p, o1, y1, a1);
      b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
}

const inGoal = (p, q) => p.end !== 0 && q.end !== 0 && Math.abs((p.x + q.x) / 2) < GW;
const inGap = (p, q) => p.end !== 0 && q.end !== 0 && Math.abs((p.x + q.x) / 2) < GAP;

// plain geometry with uv: u = metres along the wall, v = 0..1 over the profile
function wallGeometry(ring, prof, skip) {
  const pos = [], uv = [], nrm = [], idx = [];
  const n = ring.length, m = prof.length;
  const len = [0];
  for (let j = 1; j < m; j++) len.push(len[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    if (skip && skip(p, q)) continue;
    const s0 = p.s, s1 = i === n - 1 ? p.s + Math.hypot(q.x - p.x, q.z - p.z) : q.s;
    const o = pos.length / 3;
    for (let j = 0; j < m; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(m - 1, j + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, no = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      for (const [r, s] of [[p, s0], [q, s1]]) {
        pos.push(r.x + r.ox * prof[j][0], prof[j][1], r.z + r.oz * prof[j][0]);
        nrm.push(r.ox * no, ny, r.oz * no);
        uv.push(s, len[j] / len[m - 1]);
      }
    }
    for (let j = 0; j < m - 1; j++) { const k = o + j * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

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

const WALL_VERT = /* glsl */ `
varying vec3 vW, vN; varying vec2 vUv;
void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

// ---------------------------------------------------------------- ramp
const RAMP_FRAG = /* glsl */ `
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
const BOARD_FRAG = /* glsl */ `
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
const GLASS_FRAG = /* glsl */ `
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
const NET_FRAG = /* glsl */ `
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

const FLAG_VERT = /* glsl */ `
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
const FLAG_FRAG = /* glsl */ `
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
const PAD_VERT = /* glsl */ `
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
const PAD_BASE_FRAG = /* glsl */ `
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
const PAD_ORB_FRAG = /* glsl */ `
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

export class Stadium {
  constructor(quality) {
    this.quality = quality;
    this.group = new THREE.Group();
    this.cheerLevel = 0;
    this.goalMix = 0;
    this.goalTeam = 0;
    this.mats = [];
    this.geos = [];
    this.uTouch = { value: Array.from({ length: MAX_OBJ }, () => new THREE.Vector4()) };
    this.lightU = { ...LIGHT_UNIFORMS, ...SHADOW_UNIFORMS, ...FIELD_UNIFORMS };
    this.buildWalls();
    this.buildGoals();
    this.buildStands();
    this.buildPads();
    this.buildFlags();
    this.group.traverse((o) => { if (o.isMesh && !o.userData.noReflect) o.layers.enable(LAYER.REFLECT); });
  }

  add(geo, mat, { order = 0, reflect = true, parent = this.group } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    m.userData.noReflect = !reflect;
    parent.add(m);
    this.geos.push(geo);
    if (!this.mats.includes(mat)) this.mats.push(mat);
    return m;
  }

  // ---------------------------------------------------------------- arena shell
  buildWalls() {
    const ring = outline(5.12, 8);
    const ramp = [];
    for (let k = 0; k <= 9; k++) { const a = (Math.PI / 2) * (k / 9); ramp.push([-RR + RR * Math.sin(a), RR - RR * Math.cos(a)]); }
    const rampMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: RAMP_FRAG, uniforms: this.lightU });
    this.add(wallGeometry(ring, ramp, inGoal), rampMat);

    this.ads = boardTexture();
    this.boardU = { ...LIGHT_UNIFORMS, tAds: { value: this.ads }, uGoalMix: { value: 0 }, uGoalCol: { value: new THREE.Color() }, uScroll: { value: 0 }, uMetres: { value: 116 }, uGain: { value: 1.25 }, uFlip: { value: 1 } };
    const boardMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: BOARD_FRAG, uniforms: this.boardU });
    this.add(wallGeometry(ring, [[0, BOARD0], [0, BOARD1]], inGoal), boardMat);

    // glass: up the wall and over into the ceiling
    const glass = [[0, BOARD1], [0, H - RR]];
    for (let k = 1; k <= 7; k++) { const a = (Math.PI / 2) * (k / 7); glass.push([-RR + RR * Math.cos(a), H - RR + RR * Math.sin(a)]); }
    this.glassU = { ...LIGHT_UNIFORMS, uTouch: this.uTouch, uGoalGlow: { value: 0 }, uBlue: FIELD_UNIFORMS.uBlue, uOrange: FIELD_UNIFORMS.uOrange };
    const glassMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: GLASS_FRAG, uniforms: this.glassU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.add(wallGeometry(ring, glass, null), glassMat, { order: 3, reflect: false });
    // the strip of wall above each goal opening, from the crossbar to the glass
    const b = new Builder();
    b.look([0.05, 0.055, 0.07], { gloss: 0.5, kind: KIND.METAL });
    // back of the boards, seen from the stands and from outside
    sweep(b, ring, [[0.12, BOARD1 + 0.05], [0.12, 0]], { skip: inGoal });
    sweep(b, ring, [[-0.02, BOARD1], [-0.02, BOARD1 + 0.07], [0.14, BOARD1 + 0.07]], { skip: inGoal });
    // filled cross-section of the ramp where it meets the goal mouth
    for (const s of [-1, 1]) for (const sx of [-1, 1]) {
      const n = [-sx, 0, 0];
      const o = b.vert([sx * GW, 0, s * HZ], n);
      ramp.forEach(([off, y]) => b.vert([sx * GW, y, s * (HZ + off)], n));
      b.vert([sx * GW, BOARD1 + 0.07, s * HZ], n);
      for (let k = 0; k < ramp.length; k++) { if (s * sx > 0) b.idx.push(o, o + 1 + k, o + 2 + k); else b.idx.push(o, o + 2 + k, o + 1 + k); }
    }
    this.shell = b;
  }

  // ---------------------------------------------------------------- goals
  buildGoals() {
    this.goals = [];
    for (const team of [0, 1]) {
      const s = team === 0 ? -1 : 1;
      const col = team === 0 ? FIELD_UNIFORMS.uBlue.value : FIELD_UNIFORMS.uOrange.value;
      const g = new THREE.Group();
      const uF = { value: 0 };
      const netMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: NET_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS, uTeam: { value: col }, uFlashG: uF, uTouch: this.uTouch } });
      const plane = (w, h) => { const p = new THREE.PlaneGeometry(w, h); const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return p; };
      const side = plane(GD, GH);
      for (const sx of [-1, 1]) { const m = this.add(side, netMat, { order: 2, parent: g }); m.rotation.y = Math.PI / 2; m.position.set(sx * GW, GH / 2, s * (HZ + GD / 2)); }
      const top = this.add(plane(2 * GW, GD), netMat, { order: 2, parent: g });
      top.rotation.x = Math.PI / 2;
      top.position.set(0, GH, s * (HZ + GD / 2));
      // the back is hinged at the ground so the cinematic can drop it like a drawbridge
      const hinge = new THREE.Group();
      hinge.position.set(0, 0, s * (HZ + GD));
      const back = this.add(plane(2 * GW, GH), netMat, { order: 2, parent: hinge });
      back.position.y = GH / 2;
      g.add(hinge);

      const b = new Builder();
      const steel = [0.62, 0.65, 0.7];
      const c = [col.r, col.g, col.b];
      // chunky mouth frame with rounded corners and a glowing tube inside it
      const R = 1.1, path = [];
      path.push([GW + 0.28, 0]);
      for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI / 2; path.push([GW + 0.28 - R + R * Math.cos(a), GH + 0.28 - R + R * Math.sin(a)]); }
      for (let k = 0; k <= 8; k++) { const a = Math.PI / 2 + (k / 8) * Math.PI / 2; path.push([-GW - 0.28 + R + R * Math.cos(a), GH + 0.28 - R + R * Math.sin(a)]); }
      path.push([-GW - 0.28, 0]);
      const tube = (off, z, r, seg) => {
        const m = path.length;
        for (let i = 0; i < m - 1; i++) {
          const f = (p) => { const l = Math.hypot(p[0], p[1] - GH / 2) || 1; return [p[0] + (p[0] / l) * off, p[1] + ((p[1] - GH / 2) / l) * off * (p[1] < 0.2 ? 0 : 1) - (p[1] < 0.2 ? 0.05 : 0), z]; };
          b.bar(f(path[i]), f(path[i + 1]), r, r, seg);
        }
      };
      b.look(steel, { gloss: 0.75, kind: KIND.METAL });
      tube(0.12, s * (HZ - 0.05), 0.3, 10);
      b.look(c, { emit: 6 });
      tube(-0.2, s * (HZ - 0.24), 0.075, 8);
      b.look(steel, { gloss: 0.7, kind: KIND.METAL });
      for (const sx of [-1, 1]) {
        b.bar([sx * (GW + 0.1), 0, s * (HZ + GD + 0.1)], [sx * (GW + 0.1), GH + 0.1, s * (HZ + GD + 0.1)], 0.16);
        b.bar([sx * (GW + 0.1), GH + 0.1, s * HZ], [sx * (GW + 0.1), GH + 0.1, s * (HZ + GD + 0.1)], 0.16);
      }
      b.bar([-GW - 0.1, GH + 0.1, s * (HZ + GD + 0.1)], [GW + 0.1, GH + 0.1, s * (HZ + GD + 0.1)], 0.16);
      b.look(c, { emit: 5 });
      for (const sx of [-1, 1]) b.bar([sx * (GW - 0.06), 0.05, s * (HZ + 0.2)], [sx * (GW - 0.06), 0.05, s * (HZ + GD)], 0.04, 0.04, 5);
      const frame = this.add(b.build(), sceneryMaterial(), { parent: g });
      frame.layers.enable(LAYER.SHADOW);
      this.group.add(g);
      this.goals.push({ team, s, hinge, flash: uF });
    }
  }

  // ---------------------------------------------------------------- stands, roofs, screens
  buildStands() {
    const b = this.shell;
    const ring = outline(3.2, 12);
    const crowd = this.crowd = new Crowd(this.quality);
    const conc = [0.2, 0.205, 0.215], dark = [0.035, 0.038, 0.045];
    const seat = (x, y, z) => mix3(teamMix(z), [0.05, 0.055, 0.07], 0.25);

    // ---- lower bowl all the way round
    const LO = 1.3, LY = 3.55, N = 17, D = 0.86, R = 0.44;
    b.look(dark, { gloss: 0.3, kind: KIND.METAL });
    sweep(b, ring, [[0.14, 3.4], [LO, 3.4]], { skip: inGap });
    for (let k = 0; k < N; k++) {
      const o = LO + k * D, y = LY + k * R;
      b.look([0.1, 0.1, 0.1], { gloss: 0.18, kind: KIND.SEATS });
      sweep(b, ring, [[o, y - R + 0.02], [o, y + 0.34]], { skip: inGap, colorOf: seat, ao: [0.35, 0.9] });
      b.look(conc, { kind: KIND.CONCRETE });
      sweep(b, ring, [[o, y + 0.02], [o + D, y + 0.02]], { skip: inGap, ao: [0.75, 0.4] });
      crowd.addRing(ring, o + 0.42, y + 0.02, k, inGap);
    }
    const TO = LO + N * D, TY = LY + N * R; // top of the lower bowl (about 15.9 m back, 11 m up)
    b.look([0.13, 0.135, 0.15], { kind: KIND.CONCRETE });
    sweep(b, ring, [[TO, TY - R], [TO, TY + 0.1], [TO + 3.4, TY + 0.1]], { skip: inGap, ao: [0.5, 1, 0.7] });
    // concourse wall with a warm light line, then the rim and the outer shell
    b.look([0.07, 0.075, 0.085], { gloss: 0.4, kind: KIND.METAL });
    sweep(b, ring, [[TO + 3.4, TY + 0.1], [TO + 3.4, TY + 2.7], [TO + 4.2, TY + 3.0], [TO + 5.0, TY + 2.7]], { skip: inGap, ao: [0.5, 1, 1, 1] });
    b.look([1.0, 0.72, 0.42], { emit: 2.4 });
    sweep(b, ring, [[TO + 3.36, TY + 2.35], [TO + 3.36, TY + 2.5]], { skip: inGap });
    const rimCol = (x, y, z) => { const t = teamMix(z); return [t[0] * 1.5 + 0.02, t[1] * 1.5 + 0.02, t[2] * 1.5 + 0.02]; };
    b.look([1, 1, 1], { emit: 3.2 });
    sweep(b, ring, [[TO + 3.9, TY + 2.96], [TO + 4.2, TY + 3.08], [TO + 4.5, TY + 2.96]], { skip: inGap, colorOf: rimCol });
    b.look([0.3, 0.31, 0.33], { gloss: 0.45, kind: KIND.FACADE });
    sweep(b, ring, [[TO + 5.0, TY + 2.7], [TO + 7.2, 6.5], [TO + 6.4, 0], [TO + 6.4, -0.6]], { skip: inGap });

    // ---- the opening behind each goal: side walls, a floor, a header screen and a sliding gate
    this.gates = [];
    for (const s of [-1, 1]) {
      const z0 = HZ, z1 = HZ + TO + 6.4;
      for (const sx of [-1, 1]) {
        b.look([0.06, 0.065, 0.075], { gloss: 0.45, kind: KIND.METAL });
        // stepped cheek of the bowl
        for (let k = 0; k < N; k++) {
          const o0 = z0 + LO + k * D, y = LY + k * R + 0.36, X = sx * GAP;
          const q = [[X, 0, s * o0], [X, 0, s * (o0 + D)], [X, y, s * (o0 + D)], [X, y, s * o0]];
          if (s * sx > 0) b.quad(q[0], q[1], q[2], q[3]); else b.quad(q[3], q[2], q[1], q[0]);
        }
        const X = sx * GAP, zb = z0 + TO;
        const q = [[X, 0, s * zb], [X, 0, s * z1], [X, TY + 2.7, s * z1], [X, TY + 2.7, s * zb]];
        if (s * sx > 0) b.quad(q[0], q[1], q[2], q[3]); else b.quad(q[3], q[2], q[1], q[0]);
        // glowing edge
        const c = teamMix(s * 50).map((v) => v * 1.6 + 0.02);
        b.look(c, { emit: 6 });
        for (let k = 0; k < N; k += 1) { const o0 = z0 + LO + k * D, y = LY + k * R + 0.4; b.box(sx * (GAP + 0.05), y, s * (o0 + D / 2), 0.1, 0.07, D + 0.02); }
      }
      b.look([0.05, 0.055, 0.06], { kind: KIND.ASPHALT });
      b.box(0, -0.6, s * ((z0 + GD + z1) / 2 + 4), GAP * 2, 0.59, z1 - z0 - GD + 8);
      // header over the goal: LED wall
      const hz = s * (HZ + GD + 1.6);
      b.look([0.05, 0.055, 0.065], { gloss: 0.5, kind: KIND.METAL });
      b.box(0, GH + 0.5, hz + s * 0.5, GAP * 2, 5.4, 0.9);
      const hd = new THREE.PlaneGeometry(GAP * 2 - 1, 4.4);
      const hu = hd.attributes.uv; for (let i = 0; i < hu.count; i++) hu.setXY(i, hu.getX(i) * (GAP * 2 - 1), hu.getY(i));
      const hm = this.add(hd, new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: BOARD_FRAG, uniforms: { ...this.boardU, uMetres: { value: 88 }, uGain: { value: 1.05 }, uScroll: { value: s > 0 ? 0.75 : 0.0 } } }));
      hm.position.set(0, GH + 3.2, hz - s * 0.02);
      if (s > 0) hm.rotation.y = Math.PI;
      // gate the victory road drives out through: it sinks into the ground
      const gb = new Builder();
      gb.look([0.07, 0.075, 0.09], { gloss: 0.6, kind: KIND.METAL });
      gb.box(0, 0, 0, GAP * 2, GH + 0.6, 0.5);
      const gc = teamMix(s * 50).map((v) => v * 1.5 + 0.02);
      gb.look(gc, { emit: 4 });
      for (let k = 0; k < 5; k++) for (const sx of [-1, 1]) {
        // big chevrons
        const y = 0.7 + k * 1.15, w = 5.5;
        for (const f of [-1, 1]) {
          const z = f * 0.27;
          const q = [[0, y + 0.95, z], [sx * w, y, z], [sx * w, y + 0.28, z], [0, y + 1.23, z]];
          if (sx * f < 0) gb.quad(q[0], q[1], q[2], q[3]); else gb.quad(q[3], q[2], q[1], q[0]);
        }
      }
      const gate = this.add(gb.build(), sceneryMaterial());
      gate.position.set(0, 0, s * (HZ + GD + 3.4));
      this.gates.push(gate);
    }

    // ---- long-side grandstands: upper deck, ribbon board and canopy
    const M = 14, UD = 0.95, UR = 0.66, UO = HX + TO - 0.6, UY = TY + 3.6;
    const half = (k) => 45 - Math.pow(k / M, 1.6) * 13;
    for (const sx of [-1, 1]) {
      const dir = sx > 0 ? -1 : 1; // faces the pitch
      const q4 = (a, bb, c, d) => (sx > 0 ? b.quad(a, bb, c, d) : b.quad(d, c, bb, a));
      // underside and fascia
      const h0 = half(0);
      b.look([0.05, 0.055, 0.065], { gloss: 0.35, kind: KIND.METAL });
      q4([sx * UO, UY - 1.6, h0], [sx * (UO + 16), UY - 1.0, h0], [sx * (UO + 16), UY - 1.0, -h0], [sx * UO, UY - 1.6, -h0]);
      b.look([1.0, 0.75, 0.48], { emit: 3.0 });
      for (let i = -9; i <= 9; i++) b.box(sx * (UO + 2.0), UY - 1.72, i * 4.6, 0.5, 0.1, 2.4);
      for (let k = 0; k < M; k++) {
        const x0 = sx * (UO + 0.4 + k * UD), x1 = sx * (UO + 0.4 + (k + 1) * UD), y = UY + k * UR, w = half(k), wn = half(k + 1);
        b.look([0.1, 0.1, 0.1], { gloss: 0.18, kind: KIND.SEATS });
        // riser with seats: colour runs blue to orange along the stand
        const segs = 12;
        for (let i = 0; i < segs; i++) {
          const za = w - (2 * w * i) / segs, zb = w - (2 * w * (i + 1)) / segs;
          b.color = seat(0, 0, (za + zb) / 2);
          q4([x0, y - UR + 0.02, za], [x0, y - UR + 0.02, zb], [x0, y + 0.34, zb], [x0, y + 0.34, za]);
        }
        b.look(conc, { kind: KIND.CONCRETE });
        q4([x0, y + 0.02, w], [x0, y + 0.02, -w], [x1, y + 0.02, -w], [x1, y + 0.02, w]);
        // side cheeks follow the curve of the deck
        b.look([0.09, 0.095, 0.11], { gloss: 0.4, kind: KIND.METAL });
        for (const sz of [-1, 1]) {
          const A = [x0, UY - 1.4, sz * w], B = [x1, UY - 1.4, sz * wn], C = [x1, y + 0.36 + UR, sz * wn], E = [x0, y + 0.36, sz * w];
          if (sx * sz > 0) b.quad(B, A, E, C); else b.quad(A, B, C, E);
        }
        crowd.addRow(sx * (UO + 0.4 + k * UD + 0.46), y + 0.02, w - 0.6, dir, k + 20);
      }
      const BX = UO + 0.4 + M * UD, BY = UY + M * UR, hb = half(M);
      b.look([0.08, 0.085, 0.1], { gloss: 0.4, kind: KIND.METAL });
      q4([sx * BX, BY - UR, hb], [sx * BX, BY - UR, -hb], [sx * BX, BY + 3.2, -hb], [sx * BX, BY + 3.2, hb]);
      // outer face of the grandstand
      b.look([0.3, 0.31, 0.33], { gloss: 0.45, kind: KIND.FACADE });
      b.surface((u, v) => {
        const z = (u * 2 - 1) * (h0 + 1), k = v;
        const bulge = Math.sin(k * Math.PI) * 2.2;
        return [sx * (BX + 1.2 + bulge + (1 - Math.abs(u * 2 - 1) ** 4) * 1.5), TY + 1 + k * (BY + 3.4 - TY - 1), z];
      }, 24, 6, { flip: sx > 0 });
      // ribbon board
      const rb = new THREE.PlaneGeometry(h0 * 2, 1.15);
      const ru = rb.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i) * h0 * 2, ru.getY(i));
      const rm = this.add(rb, new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: BOARD_FRAG, uniforms: { ...this.boardU, uMetres: { value: 62 }, uGain: { value: 1.35 } } }));
      rm.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      rm.position.set(sx * (UO - 0.02), UY - 0.95, 0);
      b.look([0.06, 0.065, 0.075], { gloss: 0.5, kind: KIND.METAL });
      q4([sx * UO, UY - 1.6, h0], [sx * UO, UY - 1.6, -h0], [sx * UO, UY + 0.4, -h0], [sx * UO, UY + 0.4, h0]);
      q4([sx * UO, UY + 0.4, h0], [sx * UO, UY + 0.4, -h0], [sx * (UO + 0.4), UY + 0.4, -h0], [sx * (UO + 0.4), UY + 0.4, h0]);

      this.canopy(b, sx, BX, BY);
    }

    this.buildMasts(b);
    this.buildScreens(b);
    crowd.build();
    this.group.add(crowd.mesh);
    this.shellMesh = this.add(b.build(), sceneryMaterial());
    this.standTop = [TO, TY];
    this.shell = null;
  }

  canopy(b, sx, BX, BY) {
    const L = 53, back = BX + 3.5, crest = BY + 9.2;
    // planform: a long shallow arc that reaches out over the edge of the pitch
    const front = (u) => HX + 3.6 + Math.pow(Math.abs(u), 2.4) * 13;
    const f = (u, v, lift) => {
      const q = u * 2 - 1;
      const xf = front(q), xb = back + 1.5 - Math.pow(Math.abs(q), 3) * 4;
      const x = xb + (xf - xb) * v;
      const y = BY + 3.4 + Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.55) * (crest - BY - 3.4) - Math.pow(Math.abs(q), 2.2) * 4.6 - v * v * 1.6 + lift;
      return [sx * x, y, q * L];
    };
    b.look([0.78, 0.79, 0.82], { gloss: 0.35, kind: KIND.PLAIN });
    b.surface((u, v) => f(u, v, 0.55), 40, 9, { flip: sx < 0 });
    b.look([0.16, 0.17, 0.2], { gloss: 0.3, kind: KIND.METAL });
    b.surface((u, v) => f(u, v, 0), 40, 9, { flip: sx > 0 });
    // lip with a team-coloured light line
    const lip = 40;
    for (let i = 0; i < lip; i++) {
      const a0 = f(i / lip, 1, 0), a1 = f((i + 1) / lip, 1, 0), c0 = f(i / lip, 1, 0.55), c1 = f((i + 1) / lip, 1, 0.55);
      b.look([0.5, 0.52, 0.56], { gloss: 0.6, kind: KIND.METAL });
      if (sx > 0) b.quad(a1, a0, c0, c1); else b.quad(a0, a1, c1, c0);
      const t = teamMix((a0[2] + a1[2]) / 2).map((v) => v * 1.5 + 0.02);
      b.look(t, { emit: 6 });
      b.bar([a0[0] - sx * 0.05, a0[1] - 0.05, a0[2]], [a1[0] - sx * 0.05, a1[1] - 0.05, a1[2]], 0.07, 0.07, 5);
    }
    // ribs and purlins under the roof
    b.look([0.5, 0.52, 0.56], { gloss: 0.5, kind: KIND.METAL });
    const ribs = 13;
    for (let i = 0; i <= ribs; i++) {
      const u = i / ribs;
      for (let k = 0; k < 7; k++) {
        const p = f(u, k / 7, -0.35), q = f(u, (k + 1) / 7, -0.35), pl = f(u, k / 7, -1.7 + k * 0.17), ql = f(u, (k + 1) / 7, -1.7 + (k + 1) * 0.17);
        b.bar(p, q, 0.12, 0.12, 5);
        b.bar(pl, ql, 0.1, 0.1, 5);
        b.bar(k % 2 ? p : pl, k % 2 ? ql : q, 0.06, 0.06, 4);
      }
      // column at the back
      const t = f(u, 0.02, 0);
      b.bar([t[0] + sx * 1.2, 0, t[2]], [t[0], t[1], t[2]], 0.38, 0.28, 8);
    }
    for (const v of [0.35, 0.7]) for (let i = 0; i < ribs; i++) b.bar(f(i / ribs, v, -0.5), f((i + 1) / ribs, v, -0.5), 0.08, 0.08, 4);
    // floodlight rows hung along the front edge
    this.lampSpots = this.lampSpots || [];
    for (const [v, n] of [[0.955, 30], [0.8, 24]]) {
      for (let i = 0; i < n; i++) {
        const u = 0.05 + (0.9 * (i + 0.5)) / n;
        const p = f(u, v, -0.75), p2 = f(u + 0.01, v, -0.75);
        const yaw = Math.atan2(p2[0] - p[0], p2[2] - p[2]);
        b.look([0.05, 0.05, 0.06], { gloss: 0.4 });
        b.box(p[0], p[1] - 0.12, p[2], 0.75, 0.22, 1.7, yaw);
        b.look([1.0, 0.93, 0.8], { emit: 15 });
        b.box(p[0] - sx * 0.04, p[1] - 0.2, p[2], 0.6, 0.08, 1.5, yaw);
      }
    }
  }

  // tall curved masts at the corners
  buildMasts(b) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const bx = sx * 63, bz = sz * 70, top = [sx * 55, 41, sz * 62];
      b.look([0.7, 0.72, 0.76], { gloss: 0.6, kind: KIND.METAL });
      let prev = null;
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, y = t * 41;
        const p = [bx + (top[0] - bx) * t * t, y, bz + (top[2] - bz) * t * t];
        if (prev) b.bar(prev, p, 0.75 - t * 0.4, 0.75 - (t + 1 / 12) * 0.4, 10);
        prev = p;
      }
      const yaw = Math.atan2(-top[0], -top[2]);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const P = (lx, ly, lz) => [top[0] + lx * c + lz * s, top[1] + ly, top[2] - lx * s + lz * c];
      // a disc of lamps tilted down at the pitch
      b.look([0.12, 0.125, 0.14], { gloss: 0.5, kind: KIND.METAL });
      b.box(top[0], top[1] - 2.6, top[2], 9.4, 5.6, 0.5, yaw);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
        const p = P(-3.9 + i * 1.3, -1.85 + j * 1.25, 0.32);
        b.look([1.0, 0.94, 0.82], { emit: 15 });
        b.box(p[0], p[1] - 0.45, p[2], 1.0, 0.9, 0.12, yaw);
      }
    }
  }

  buildScreens(b) {
    this.screen = new ScreenTexture();
    this.screen.draw(0, 0, '5:00', null);
    const mat = new THREE.ShaderMaterial({
      vertexShader: WALL_VERT,
      fragmentShader: `precision highp float; varying vec3 vW, vN; varying vec2 vUv; uniform sampler2D tMap; ${ATMOS}
        void main() { vec3 c = texture2D(tMap, vUv).rgb; vec2 d = vUv * vec2(330.0, 165.0); float f = max(fwidth(d.x), fwidth(d.y));
          c *= mix(smoothstep(0.55, 0.2, length(fract(d) - 0.5)) * 1.8, 1.0, smoothstep(0.2, 0.6, f));
          gl_FragColor = vec4(applyHaze(c * 1.5 * uLamps, vW - cameraPosition), 1.0); }`,
      uniforms: { ...LIGHT_UNIFORMS, tMap: { value: this.screen.tex } },
    });
    const W = 27, HH = 13.5;
    this.screens = [];
    for (const [x, s] of [[27, 1], [-27, -1]]) {
      const z = s * 82, y = 31;
      const yaw = Math.atan2(-x, -z) * 1.0;
      const m = this.add(new THREE.PlaneGeometry(W, HH), mat);
      m.position.set(x + Math.sin(yaw) * 0.6, y, z + Math.cos(yaw) * 0.6);
      m.rotation.order = 'YXZ';
      m.rotation.y = yaw;
      m.rotation.x = 0.06;
      this.screens.push(m);
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      const P = (lx, ly, lz) => [x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c];
      b.look([0.06, 0.065, 0.08], { gloss: 0.5, kind: KIND.METAL });
      const q = P(0, 0, -0.75);
      b.box(q[0], q[1] - HH / 2 - 0.5, q[2], W + 1.4, HH + 1, 1.2, yaw);
      b.look([0.6, 0.62, 0.66], { gloss: 0.55, kind: KIND.METAL });
      for (const lx of [-8, 8]) { b.bar([P(lx, 0, -1.6)[0], 0, P(lx, 0, -1.6)[2]], P(lx, HH / 2, -1.6), 0.55, 0.4, 10); b.bar([P(lx, 0, -6)[0], 0, P(lx, 0, -6)[2]], P(lx, HH / 2 - 2, -1.6), 0.3, 0.25, 8); }
    }
  }

  buildFlags() {
    const spots = [];
    const [TO, TY] = this.standTop;
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) spots.push([sx * (GAP + 1.2 + i * 3.1), s * (HZ + TO + 4.2), s > 0 ? Math.PI : 0, s > 0 ? 1 : 0]);
    const g = new THREE.InstancedBufferGeometry();
    const p = new THREE.PlaneGeometry(1.5, 4.6, 8, 6);
    p.translate(0.78, TY + 6.3, 0);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    g.setAttribute('aFlag', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4));
    g.instanceCount = spots.length;
    this.flagTex = flagTexture();
    const m = this.add(g, new THREE.ShaderMaterial({ vertexShader: FLAG_VERT, fragmentShader: FLAG_FRAG, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS, tFlag: { value: this.flagTex } } }), { reflect: false });
    m.frustumCulled = false;
    const b = new Builder();
    b.look([0.75, 0.77, 0.8], { gloss: 0.6, kind: KIND.METAL });
    for (const [x, z] of spots) b.bar([x, TY + 2.8, z], [x, TY + 8.8, z], 0.05, 0.03, 5);
    this.add(b.build(), sceneryMaterial(), { reflect: false });
  }

  // ---------------------------------------------------------------- boost pads
  buildPads() {
    const list = BIG_PADS.map(([x, z]) => [x * S, z * S, 1.75, 1]).concat(SMALL_PADS.map(([x, z]) => [x * S, z * S, 0.78, 0]));
    this.padList = list.map(() => ({ active: true }));
    const on = this.padOn = new Float32Array(list.length).fill(1);
    const U0 = { ...LIGHT_UNIFORMS, uSpin: { value: 0 }, uBob: { value: 0 } };
    const inst = (geo, items, idx) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = geo.index;
      for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geo.attributes[k]);
      g.setAttribute('aPad', new THREE.InstancedBufferAttribute(new Float32Array(items.flat()), 4));
      const a = new THREE.InstancedBufferAttribute(new Float32Array(items.length).fill(1), 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aOn', a);
      g.instanceCount = items.length;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
      (this.padAttrs = this.padAttrs || []).push({ a, idx });
      return g;
    };
    void on;
    const all = list.map((_, i) => i), big = all.slice(0, BIG_PADS.length), small = all.slice(BIG_PADS.length);
    // base: low bevelled disc
    const prof = [[0, 0.055], [0.7, 0.055], [0.74, 0.075], [0.92, 0.07], [1.0, 0.0]].map(([x, y]) => new THREE.Vector2(x, y));
    const base = new THREE.LatheGeometry(prof.reverse(), 40);
    const bm = this.add(inst(base, list, all), new THREE.ShaderMaterial({ vertexShader: PAD_VERT, fragmentShader: PAD_BASE_FRAG, uniforms: U0, side: THREE.DoubleSide }));
    bm.frustumCulled = false;
    const add = (geo, items, idx, mode, spin, bob) => {
      const m = this.add(inst(geo, items, idx), new THREE.ShaderMaterial({ vertexShader: PAD_VERT, fragmentShader: PAD_ORB_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: mode === 1 ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...LIGHT_UNIFORMS, uSpin: { value: spin }, uBob: { value: bob }, uMode: { value: mode } } }), { order: 4 });
      m.frustumCulled = false;
    };
    const orb = new THREE.IcosahedronGeometry(0.36, 4); orb.translate(0, 0.82, 0); orb.computeVertexNormals();
    orb.setIndex([...Array(orb.attributes.position.count).keys()]);
    add(orb, big.map((i) => list[i]), big, 0, 0.8, 0.06);
    const col = new THREE.CylinderGeometry(0.62, 0.5, 2.3, 32, 1, true); col.translate(0, 1.2, 0);
    add(col, big.map((i) => list[i]), big, 1, 0, 0);
    const dome = new THREE.SphereGeometry(0.5, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.55, 1); dome.translate(0, 0.06, 0);
    add(dome, small.map((i) => list[i]), small, 2, 0, 0);
  }

  bindPads(list) { this.pads = list; }

  // ---------------------------------------------------------------- per frame
  goalFlash(team) {
    this.goals[team].flash.value = 1;
    const f = FIELD_UNIFORMS.uGoalFlash.value;
    if (team === 0) f.x = 1; else f.y = 1;
  }

  celebrate(team) { this.goalMix = 1; this.goalTeam = team; }
  cheer(a = 1) { this.cheerLevel = Math.max(this.cheerLevel, a); }
  setScreens(s0, s1, clock, flash, info) { this.screen.draw(s0, s1, clock, flash, info); }

  update(dt) {
    const f = FIELD_UNIFORMS.uGoalFlash.value;
    f.x = Math.max(0, f.x - dt * 0.55); f.y = Math.max(0, f.y - dt * 0.55);
    for (const g of this.goals) g.flash.value = Math.max(0, g.flash.value - dt * 0.55);
    this.goalMix = Math.max(0, this.goalMix - dt * 0.22);
    this.boardU.uGoalMix.value = smooth(0, 0.25, this.goalMix);
    this.boardU.uGoalCol.value.copy(this.goalTeam === 0 ? FIELD_UNIFORMS.uBlue.value : FIELD_UNIFORMS.uOrange.value).multiplyScalar(2);
    this.boardU.uScroll.value += dt * 0.006;
    this.glassU.uGoalGlow.value = this.goalMix;
    this.cheerLevel = Math.max(0.12, this.cheerLevel - dt * 0.2);
    SCENERY_UNIFORMS.uCheer.value = this.cheerLevel;
    this.crowd.update(this.cheerLevel, this.goalMix, this.goalTeam);
    for (const { a, idx } of this.padAttrs) {
      let ch = false;
      idx.forEach((p, i) => { const v = this.pads && this.pads[p] && !this.pads[p].active ? 0 : 1; if (a.array[i] !== v) { a.array[i] = v; ch = true; } });
      if (ch) a.needsUpdate = true;
    }
  }

  dispose() {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.ads.dispose(); this.screen.dispose(); this.flagTex.dispose(); this.crowd.dispose();
  }
}
