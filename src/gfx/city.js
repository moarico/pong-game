// Everything outside the stadium: a coastal city with lit towers, parks and roads, a bay
// with a suspension bridge toward the sunset, mountains on the horizon and a blimp.
import * as THREE from 'three';
import { SUN_AZ } from './env.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';
import { Builder, KIND, sceneryMaterial } from './geo.js';
import { LAYER } from './renderer.js';
import { canvasTexture, crest, FONT } from './textures.js';

const GROUND = -0.6, SEA = -5;
let seed = 7;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- small value noise for the terrain
function h2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}
function fbm(x, y, o = 5) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.1; a *= 0.5; } return s; }
function ridge(x, y) { let a = 0.5, s = 0, w = 1; for (let i = 0; i < 6; i++) { let n = 1 - Math.abs(noise(x, y) * 2 - 1); n *= n * w; w = clamp(n * 1.7, 0, 1); s += a * n; x = x * 2.1 + 3.7; y = y * 2.1 + 9.2; a *= 0.5; } return s; }

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// how far out the shore is in this direction (the bay opens toward the sunset)
function shore(az) {
  const d = Math.abs(angDiff(az, SUN_AZ));
  return 250 + 40 * (noise(Math.cos(az) * 3 + 9, Math.sin(az) * 3 + 9) - 0.5) + 3200 * smooth(0.72, 1.25, d) + 260 * smooth(0.35, 0.72, d);
}

export function heightAt(x, z) {
  const r = Math.hypot(x, z), az = Math.atan2(z, x);
  let h = GROUND;
  const d = Math.abs(angDiff(az, SUN_AZ));
  // mountains behind the city, foothills first
  const far = smooth(1500, 3600, r) * smooth(0.95, 1.7, d);
  h += far * (60 + Math.pow(ridge(x / 1900 + 3, z / 1900), 1.35) * 1250);
  h += smooth(700, 1500, r) * smooth(0.9, 1.4, d) * fbm(x / 420, z / 420, 4) * 46;
  const c = shore(az);
  const out = smooth(c - 14, c + 40, r);
  h = h * (1 - out) + (SEA - 8) * out;
  // headlands and islands across the bay
  const isl = smooth(1300, 2100, r) * (1 - smooth(4200, 5200, r)) * smooth(0.16, 0.4, d) * out;
  h += isl * Math.max(0, fbm(x / 640 + 7.7, z / 640 + 2.2, 5) - 0.46) * 1150;
  return h;
}

const VERT = `varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`;

const GROUND_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN;
${NOISE}
${ATMOS}
float band(float d, float w) { float f = fwidth(d); return (1.0 - smoothstep(w - f, w + f, abs(d))) * clamp(w * 2.0 / max(f, 1e-4), 0.0, 1.0); }
void main() {
  vec3 N = normalize(vN);
  vec2 p = vW.xz;
  float r = length(p);
  vec3 toP = vW - cameraPosition;
  float slope = 1.0 - N.y;
  float n = fbm(p * 0.02), n2 = vnoise(p * 0.35);
  vec3 grass = mix(vec3(0.035, 0.085, 0.018), vec3(0.09, 0.13, 0.035), n) * (0.75 + 0.5 * n2);
  vec3 alb = grass;
  vec3 em = vec3(0.0);
  float hgt = vW.y;
  // plaza round the stadium
  float rr = length(p * vec2(1.0, 0.92));
  float plaza = 1.0 - smoothstep(136.0, 138.0, rr);
  vec3 pave = vec3(0.17, 0.165, 0.16) * (0.85 + 0.3 * vnoise(floor(p / 1.2) + 0.5));
  pave *= 1.0 - 0.35 * max(band(fract(rr / 12.0) - 0.5, 0.012), band(fract(atan(p.y, p.x) * 11.459) - 0.5, 0.01));
  alb = mix(alb, pave, plaza);
  float lampR = abs(fract(atan(p.y, p.x) * 7.64) - 0.5) / 7.64 * rr;
  em += vec3(1.0, 0.6, 0.28) * exp(-length(vec2(lampR, rr - 131.0)) * 0.24) * 0.55 * smoothstep(118.0, 126.0, rr) * smoothstep(150.0, 138.0, rr) * (0.35 + uNight);
  // ring road and city streets
  float city = smoothstep(170.0, 190.0, r) * (1.0 - smoothstep(1250.0, 1700.0, r)) * smoothstep(-1.2, -0.9, hgt) * (1.0 - smoothstep(8.0, 30.0, hgt));
  vec2 g = mat2(0.94, -0.342, 0.342, 0.94) * p;
  vec2 cell = vec2(96.0, 72.0);
  vec2 q = abs(fract(g / cell + 0.5) - 0.5) * cell;
  float road = max(1.0 - smoothstep(6.0, 7.0, q.x), 1.0 - smoothstep(5.0, 6.0, q.y));
  vec2 id = floor(g / cell + 0.5);
  float park = step(0.8, hash12(id + 3.0));
  vec3 block = mix(vec3(0.12, 0.115, 0.11) * (0.7 + 0.6 * hash12(id)), grass, park);
  vec3 tar = vec3(0.028, 0.029, 0.033);
  alb = mix(alb, mix(block, tar, road), city * 0.96);
  // street light pools and moving traffic
  vec2 lp = abs(fract(g / 24.0 + 0.5) - 0.5) * 24.0;
  em += vec3(1.0, 0.56, 0.22) * exp(-dot(lp, lp) * 0.03) * road * city * (0.12 + 0.5 * uNight);
  float lane = g.y * 0.045 + uTime * 0.35 * sign(fract(g.x / cell.x + 0.5) - 0.5);
  float cars = step(0.62, hash12(vec2(floor(lane), floor(g.x / cell.x + 0.5)))) * smoothstep(0.3, 0.0, abs(fract(lane) - 0.5)) * (1.0 - smoothstep(1.0, 2.0, abs(q.x - 2.6)));
  em += mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.07, 0.03), step(0.0, fract(g.x / cell.x + 0.5) - 0.5)) * cars * city * (0.5 + 1.6 * uNight);
  // beach, rock and snow
  alb = mix(alb, vec3(0.42, 0.33, 0.2), (1.0 - smoothstep(-1.6, -0.95, hgt)) * smoothstep(-9.0, -5.0, hgt));
  float rock = smoothstep(0.2, 0.42, slope + (n - 0.5) * 0.2) * smoothstep(20.0, 80.0, hgt);
  alb = mix(alb, vec3(0.13, 0.11, 0.1) * (0.6 + 0.8 * fbm(vec2(hgt * 0.05, dot(p, vec2(0.02))))), rock);
  alb = mix(alb, vec3(0.8, 0.84, 0.9), smoothstep(430.0, 620.0, hgt + n * 160.0) * (1.0 - smoothstep(0.35, 0.6, slope)));
  vec3 light = uSun * max(dot(N, uLightDir), 0.0) + ambient(N);
  vec3 col = alb * light;
  if (uSnow > 0.01) col = mix(col, vec3(0.8, 0.86, 0.96) * light, uSnow * 0.8 * smoothstep(0.6, 0.9, N.y) * (1.0 - road * city * 0.7));
  if (uWet > 0.01) { vec3 R = reflect(normalize(toP), N); col = mix(col * 0.7, skyBase(vec3(R.x, abs(R.y), R.z)), 0.4 * uWet * (road * city + plaza) * pow(1.0 - max(-normalize(toP).y, 0.0), 3.0)); }
  col += em * uLamps;
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

const SEA_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN;
${NOISE}
${ATMOS}
void main() {
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  vec2 p = vW.xz;
  float t = uTime;
  vec2 g = vec2(0.0);
  float amp = 1.0, fr = 0.03;
  for (int i = 0; i < 5; i++) {
    float a = float(i) * 2.4 + 0.5;
    vec2 d = vec2(cos(a), sin(a));
    float fade = clamp(1.0 - dist * fr * 0.0035, 0.0, 1.0);
    g += d * cos(dot(p, d) * fr + t * sqrt(9.8 * fr) + vnoise(p * fr * 0.7) * 5.0) * 0.055 * amp * fade;
    fr *= 2.1; amp *= 0.9;
  }
  g += (vec2(vnoise(p * 0.9 + t), vnoise(p * 0.9 - t + 40.0)) - 0.5) * 0.16 * clamp(1.0 - dist / 700.0, 0.0, 1.0);
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 R = reflect(V, N); R.y = abs(R.y);
  float F = 0.03 + 0.97 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  F = mix(F, min(F, 0.75), 0.6);
  vec3 deep = vec3(0.006, 0.028, 0.045) * (uSun * 0.2 + uAmbUp * 1.4);
  vec3 col = mix(deep, skyBase(normalize(R + vec3(0.0, 0.03, 0.0))), F);
  float rough = mix(420.0, 60.0, clamp(dist / 2500.0, 0.0, 1.0));
  vec3 H = normalize(uSunDir - V);
  col += uSunGlow * 5.0 * pow(max(dot(N, H), 0.0), rough) * (1.0 + 1.6 * step(0.72, vnoise(p * 0.5 + t * 0.8)));
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

const TOWER_VERT = /* glsl */ `
attribute vec4 aSeed; // style, tint, lit share, crown
varying vec3 vW, vN, vL; varying vec4 vS; varying vec3 vSize;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vL = position * vSize;
  vN = normalize(mat3(instanceMatrix) * (normal / (vSize * vSize)));
  vW = w.xyz; vS = aSeed;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const TOWER_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vL; varying vec4 vS; varying vec3 vSize;
${NOISE}
${ATMOS}
void main() {
  vec3 N = normalize(vN);
  vec3 toP = vW - cameraPosition;
  vec3 V = normalize(toP);
  vec3 wall = mix(mix(vec3(0.3, 0.3, 0.32), vec3(0.42, 0.34, 0.27), step(0.45, vS.y)), vec3(0.09, 0.11, 0.14), step(0.7, vS.y));
  vec3 light = uSun * max(dot(N, uLightDir), 0.0) + ambient(N);
  vec3 col;
  if (N.y > 0.5) {
    col = wall * 0.5 * light;
  } else {
    vec2 uv = vec2(abs(N.x) > abs(N.z) ? vL.z : vL.x, vL.y);
    uv.x += vS.x * 40.0;
    float bay = mix(2.4, 4.6, fract(vS.x * 7.3)), fl = 3.7;
    vec2 g = uv / vec2(bay, fl);
    vec2 id = floor(g), f = fract(g);
    vec2 fw = fwidth(g);
    float style = fract(vS.x * 3.1);
    vec2 m = style < 0.34 ? vec2(0.02, 0.16) : style < 0.67 ? vec2(0.24, 0.24) : vec2(0.1, 0.02);
    vec2 a = smoothstep(m - fw, m + fw, f) * smoothstep(m - fw, m + fw, 1.0 - f);
    float cover = (1.0 - 2.0 * m.x) * (1.0 - 2.0 * m.y);
    float blur = clamp(max(fw.x, fw.y) * 1.3 - 0.25, 0.0, 1.0);
    float win = mix(a.x * a.y, cover, blur);
    vec3 R = reflect(V, N);
    float F = 0.12 + 0.88 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
    vec3 glass = skyBase(normalize(vec3(R.x, abs(R.y) + 0.03, R.z))) * F * (0.8 + 0.4 * hash12(id)) + vec3(0.01, 0.014, 0.02);
    glass += uSun * pow(max(dot(R, uLightDir), 0.0), 60.0) * 1.4;
    float on = step(1.0 - vS.z * (0.25 + 0.75 * uNight), hash12(id + floor(vS.x * 91.0)));
    vec3 tone = mix(vec3(1.0, 0.62, 0.3), vec3(0.75, 0.86, 1.0), step(0.72, hash12(vec2(id.y, vS.x * 50.0))));
    float avg = vS.z * (0.25 + 0.75 * uNight);
    vec3 lit = tone * mix(on * (0.5 + 0.8 * hash12(id.yx)), avg * 0.85, blur) * (0.7 + 1.1 * uNight);
    col = mix(wall * light, glass + lit * uLamps, win);
    col *= 0.7 + 0.3 * smoothstep(0.0, 40.0, vL.y);
    // light line round the crown of some towers
    float top = vSize.y - vL.y;
    vec3 cc = vS.w < 0.33 ? vec3(0.1, 0.45, 1.0) : vS.w < 0.6 ? vec3(1.0, 0.35, 0.06) : vec3(0.0);
    col += cc * smoothstep(2.6, 1.6, abs(top - 3.2)) * 2.6 * (0.3 + uNight) * uLamps;
  }
  if (uSnow > 0.01 && N.y > 0.5) col = vec3(0.8, 0.86, 0.96) * light;
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

const TREE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vC; varying vec4 vM; varying vec3 vL;
${NOISE}
${ATMOS}
void main() {
  vec3 N = normalize(vN);
  vec3 toP = vW - cameraPosition;
  float leaf = step(0.5, vM.w);
  float n = vnoise(vW.xz * 2.3 + vW.y * 1.9) * 0.6 + vnoise(vW.xy * 5.1) * 0.4;
  N = normalize(N + (n - 0.5) * 0.9 * leaf);
  vec3 alb = vC * mix(1.0, 0.55 + 0.9 * n, leaf);
  float back = pow(max(dot(normalize(toP), uLightDir), 0.0), 2.0);
  vec3 light = uSun * (max(dot(N, uLightDir), 0.0) + 0.45 * back * leaf) + ambient(N);
  vec3 col = alb * light * mix(1.0, vM.z, 1.0);
  if (uSnow > 0.01) col = mix(col, vec3(0.75, 0.82, 0.92) * light, uSnow * smoothstep(0.1, 0.6, N.y) * 0.85);
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

function polarGround(q) {
  const seg = q === 'high' ? 240 : q === 'medium' ? 180 : 120;
  const radii = [0];
  for (let r = 60; r < 7000; r *= q === 'high' ? 1.055 : q === 'medium' ? 1.075 : 1.12) radii.push(r);
  radii.push(7000);
  const pos = [], idx = [];
  for (const r of radii) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, heightAt(x, z), z);
  }
  for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) < SEA - 2) continue;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function towerGeometries() {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  // three setbacks
  const stack = (parts) => {
    const pos = [], nrm = [], idx = [];
    for (const [w, y0, y1, d] of parts) {
      const g = new THREE.BoxGeometry(w, y1 - y0, d || w).translate(0, (y0 + y1) / 2, 0);
      const o = pos.length / 3;
      pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array);
      for (const i of g.index.array) idx.push(i + o);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    return g;
  };
  const step = stack([[1, 0, 0.55], [0.78, 0.55, 0.8], [0.52, 0.8, 0.95], [0.06, 0.95, 1.12]]);
  const slab = stack([[1, 0, 1, 0.45], [0.3, 0, 1.06, 0.5]]);
  const round = new THREE.CylinderGeometry(0.44, 0.5, 1, 20, 1).translate(0, 0.5, 0);
  for (const g of [box, round]) g.deleteAttribute('uv');
  return [box, step, slab, round];
}

export class City {
  constructor(quality) {
    this.group = new THREE.Group();
    this.res = [];
    this.time = 0;
    seed = 7;
    const add = (geo, mat, order = 0, reflect = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = order;
      if (reflect) m.layers.enable(LAYER.REFLECT);
      this.group.add(m);
      this.res.push(geo, mat);
      return m;
    };
    this.ground = add(polarGround(quality), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GROUND_FRAG, uniforms: LIGHT_UNIFORMS }), 5);
    const sea = new THREE.CircleGeometry(9000, 64).rotateX(-Math.PI / 2);
    this.sea = add(sea, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: SEA_FRAG, uniforms: LIGHT_UNIFORMS }), 6);
    this.sea.position.y = SEA;
    this.buildTowers(quality);
    this.buildTrees(quality);
    this.buildBridge();
    this.buildBlimp();
  }

  buildTowers(quality) {
    const kinds = towerGeometries().map((geo) => ({ geo, m: [], s: [] }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const c0 = Math.cos(0.349), s0 = Math.sin(0.349);
    const cell = [96, 72];
    // downtown clusters, given by angle from the sunset direction and distance
    const hubs = [[0.95, 560, 1.0, 230], [-0.92, 640, 0.9, 260], [2.2, 620, 0.8, 330], [-2.3, 700, 0.7, 300], [3.1, 900, 0.6, 380]]
      .map(([a, r, h, w]) => ({ x: Math.cos(SUN_AZ + a) * r, z: Math.sin(SUN_AZ + a) * r, h, w }));
    const R = quality === 'low' ? 900 : 1400;
    for (let i = -16; i <= 16; i++) for (let j = -21; j <= 21; j++) {
      if (h2(i + 503, j + 503) > 2) continue;
      const lots = quality === 'low' ? 1 : 2;
      for (let k = 0; k < lots; k++) {
        const gx = (i + 0.5) * cell[0] + (k ? 21 : -21) * (lots > 1 ? 1 : 0) + (rnd() - 0.5) * 6, gz = (j + 0.5) * cell[1] + (rnd() - 0.5) * 12;
        const x = gx * c0 + gz * s0, z = -gx * s0 + gz * c0;
        const r = Math.hypot(x, z);
        if (r < 205 || r > R) continue;
        const az = Math.atan2(z, x);
        if (r > shore(az) - 45) continue;
        // keep the victory road's corridor behind both goals clear
        if (Math.abs(x) < 75 && Math.abs(z) < 520) continue;
        const hill = heightAt(x, z);
        if (hill > 14) continue;
        let hub = 0;
        for (const h of hubs) hub = Math.max(hub, h.h * Math.exp(-((x - h.x) ** 2 + (z - h.z) ** 2) / (h.w * h.w)));
        const near = smooth(205, 330, r);
        const u = rnd();
        if (u < 0.12) continue;
        const hgt = (14 + rnd() * 26 + hub * (50 + rnd() * rnd() * 190)) * (0.45 + 0.55 * near);
        const w = 20 + rnd() * 14, d = 20 + rnd() * 20;
        const kind = hgt > 70 ? [0, 1, 1, 2, 3][Math.floor(rnd() * 5)] : rnd() < 0.86 ? 0 : 3;
        Q.setFromAxisAngle(UP, 0.349);
        M.compose(P.set(x, hill - 0.5, z), Q, Sc.set(kind === 3 ? Math.min(w, d) : w, hgt, kind === 3 ? Math.min(w, d) : d));
        kinds[kind].m.push(M.clone());
        kinds[kind].s.push(rnd(), rnd(), 0.25 + rnd() * 0.5, hgt > 80 ? rnd() : 1);
      }
    }
    const mat = new THREE.ShaderMaterial({ vertexShader: TOWER_VERT, fragmentShader: TOWER_FRAG, uniforms: LIGHT_UNIFORMS });
    this.towers = [];
    for (const k of kinds) {
      if (!k.m.length) continue;
      const mesh = new THREE.InstancedMesh(k.geo, mat, k.m.length);
      k.m.forEach((m, i) => mesh.setMatrixAt(i, m));
      k.geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(k.s), 4));
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.towers.push(mesh);
      this.res.push(k.geo);
    }
    this.res.push(mat);
  }

  buildTrees(quality) {
    const b = new Builder();
    b.look([0.09, 0.055, 0.03], { gloss: 0, kind: 0 });
    b.bar([0, 0, 0], [0, 2.6, 0], 0.22, 0.13, 6);
    const blob = (x, y, z, r, sq) => {
      const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
      const o = b.pos.length / 3;
      b.look([0.045, 0.1, 0.022], { kind: 1 });
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
        const k = 0.84 + 0.32 * noise(vx * 1.6 / r + x * 3 + 20, vy * 1.6 / r + vz * 1.3 / r + 20);
        const nx = vx / r, ny = vy / r, nz = vz / r;
        b.vert([x + vx * k, y + vy * k * sq, z + vz * k], [nx, ny * 0.9 + 0.12, nz], b.color, 0.45 + 0.55 * clamp((y + vy - 2.0) / 4.5, 0, 1));
      }
      for (let i = 0; i < p.count; i++) b.idx.push(o + i);
    };
    blob(0, 4.6, 0, 2.0, 0.92); blob(1.1, 3.7, 0.5, 1.35, 0.85); blob(-1.0, 3.9, -0.6, 1.4, 0.85); blob(0.1, 3.5, -1.2, 1.2, 0.8);
    const geo = b.build();
    const max = quality === 'high' ? 640 : quality === 'medium' ? 380 : 160;
    const mat = new THREE.ShaderMaterial({ vertexShader: sceneryMaterial().vertexShader, fragmentShader: TREE_FRAG, uniforms: LIGHT_UNIFORMS });
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    const col = new THREE.Color();
    let n = 0, guard = 0;
    while (n < max && guard++ < 20000) {
      let x, z;
      if (n < max * 0.4) { // avenues round the plaza
        const k = n % 64, ring = Math.floor(n / 64);
        const a = (k / 64) * Math.PI * 2 + ring * 0.05, r = 142 + ring * 11 + (rnd() - 0.5) * 2;
        x = Math.cos(a) * r; z = Math.sin(a) * r / 0.92;
      } else { const a = rnd() * Math.PI * 2, r = 165 + rnd() * rnd() * 700; x = Math.cos(a) * r; z = Math.sin(a) * r; }
      const az = Math.atan2(z, x);
      if (Math.hypot(x, z) > shore(az) - 12 || (Math.abs(x) < 16 && Math.abs(z) < 420)) { if (n < max * 0.4) { M.makeScale(0, 0, 0); mesh.setMatrixAt(n, M); mesh.setColorAt(n++, col.setRGB(1, 1, 1)); } continue; }
      const s = 1.1 + rnd() * 1.1;
      M.compose(P.set(x, heightAt(x, z) - 0.1, z), Q.setFromAxisAngle(UP, rnd() * 6.28), Sc.set(s, s * (0.9 + rnd() * 0.35), s));
      mesh.setMatrixAt(n, M);
      const t = rnd();
      mesh.setColorAt(n, col.setRGB(0.75 + t * 0.8, 0.85 + rnd() * 0.4, 0.7 + rnd() * 0.5));
      n++;
    }
    mesh.count = n;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    this.group.add(mesh);
    this.trees = mesh;
    this.res.push(geo, mat);
  }

  // suspension bridge across the bay, silhouetted against the sunset
  buildBridge() {
    const b = new Builder();
    const dir = SUN_AZ - 0.34, D = 980;
    const cx = Math.cos(dir) * D, cz = Math.sin(dir) * D;
    const along = dir + Math.PI / 2 + 0.35, ax = Math.cos(along), az = Math.sin(along);
    const P = (t, y, side = 0) => [cx + ax * t - az * side, y, cz + az * t + ax * side];
    const deckY = 46, topY = 205, T = 330;
    b.look([0.5, 0.085, 0.035], { gloss: 0.35, kind: KIND.METAL });
    for (const t of [-T, T]) for (const sd of [-11, 11]) {
      const p = P(t, SEA - 4, sd);
      b.box(p[0], p[1], p[2], 9, topY - SEA + 4, 7, -along);
    }
    for (const t of [-T, T]) for (const y of [deckY - 6, 110, 158, topY - 8]) { const p = P(t, y); b.box(p[0], p[1], p[2], 6, 6, 24, -along); }
    const cable = (t) => { const k = Math.abs(t) <= T ? 1 - (t / T) ** 2 : null; return k !== null ? topY - k * (topY - deckY - 10) : topY - ((Math.abs(t) - T) / 330) * (topY - deckY); };
    for (const sd of [-11, 11]) {
      for (let t = -660; t < 660; t += 22) {
        b.bar(P(t, cable(t), sd), P(t + 22, cable(t + 22), sd), 0.9, 0.9, 5);
        if (Math.abs(t) < 655) b.bar(P(t, deckY, sd), P(t, cable(t), sd), 0.28, 0.28, 3);
      }
    }
    const p = P(0, deckY - 4);
    b.box(p[0], p[1], p[2], 1500, 5, 24, -along);
    b.look([1, 0.7, 0.4], { emit: 3 });
    for (let t = -690; t < 690; t += 30) for (const sd of [-12, 12]) { const q = P(t, deckY + 7, sd); b.box(q[0], q[1], q[2], 1.6, 1.6, 1.6); }
    b.look([1, 0.08, 0.04], { emit: 9 });
    for (const t of [-T, T]) { const q = P(t, topY + 1); b.box(q[0], q[1], q[2], 3, 3, 3); }
    const m = new THREE.Mesh(b.build(), sceneryMaterial());
    m.renderOrder = 4;
    this.group.add(m);
    this.bridge = m;
    this.res.push(m.geometry, m.material);
  }

  buildBlimp() {
    const g = this.blimp = new THREE.Group();
    const b = new Builder();
    b.look([0.82, 0.84, 0.88], { gloss: 0.45 });
    const L = 19, R = 5.4;
    b.surface((u, v) => {
      const a = u * Math.PI * 2, t = (v * 2 - 1) * 0.9999;
      const r = R * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.35), 0.55);
      return [t * L, Math.cos(a) * r, Math.sin(a) * r];
    }, 32, 26, { closeU: true, flip: false, colorOf: (u, v) => (v > 0.1 && v < 0.16 ? [0.85, 0.2, 0.02] : v > 0.18 && v < 0.21 ? [0.02, 0.16, 0.75] : [0.8, 0.82, 0.86]) });
    b.look([0.1, 0.12, 0.16], { gloss: 0.6 });
    b.box(1.5, -R - 1.9, 0, 6.5, 2.0, 2.1);
    b.look([1, 0.8, 0.5], { emit: 2 });
    b.box(1.5, -R - 1.2, 0, 5.8, 0.6, 2.16);
    b.look([0.02, 0.16, 0.75], { gloss: 0.4 });
    for (const [y, z, sy, sz] of [[2.2, 0, 4.6, 0.35], [-6.8, 0, 4.6, 0.35]]) b.box(-L + 3, y, z, 5, sy, sz);
    for (const z of [-4.5, 4.5]) b.box(-L + 3, -0.2, z, 5, 0.35, 4.6);
    const body = new THREE.Mesh(b.build(), sceneryMaterial({ side: THREE.DoubleSide }));
    g.add(body);
    this.res.push(body.geometry, body.material);
    // LED panel on both flanks
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#020818'; x.fillRect(0, 0, 1024, 256);
    crest(x, 130, 128, 96);
    x.fillStyle = '#fff'; x.font = `800 112px ${FONT}`; x.textBaseline = 'middle'; x.fillText('ROCKET ARENA', 250, 136, 740);
    this.blimpTex = canvasTexture(c);
    const pm = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vW; uniform sampler2D tMap; ${ATMOS} void main() { gl_FragColor = vec4(applyHaze(texture2D(tMap, vUv).rgb * 1.8 * uLamps, vW - cameraPosition), 1.0); }`,
      uniforms: { ...LIGHT_UNIFORMS, tMap: { value: this.blimpTex } },
    });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), pm);
      p.position.set(1, 0.2, s * (R + 0.05));
      if (s < 0) p.rotation.y = Math.PI;
      g.add(p);
      this.res.push(p.geometry);
    }
    this.res.push(pm);
    this.group.add(g);
  }

  update(dt) {
    this.time += dt;
    const a = 1.15 + this.time * 0.012;
    this.blimp.position.set(Math.cos(a) * 190, 92 + Math.sin(this.time * 0.2) * 3, Math.sin(a) * 190);
    this.blimp.rotation.y = -a - Math.PI / 2;
  }

  dispose() {
    for (const r of this.res) r.dispose();
    this.blimpTex.dispose();
  }
}
