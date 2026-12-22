// Inside the black hole: the car tumbles onto a floating court, a giant #23 runs in, takes
// off from the free-throw line, plucks the car out of the air and dunks it through a flaming
// hoop. The backboard shatters, the car craters into the floor and everything goes off.
// Units: metres at the giant's size (he is 2 m tall, the car is a toy in his hand).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { S } from '../config.js';
import { NOISE_GLSL } from './blackHole.js';
import { Legend, DUNK_LIGHT, DUNK_LIT } from './legend.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);

const JUMP = 2.35, CATCH = 2.85, SLAM = 4.45, LAND = 4.72, BLOW = 6.9;
const RIM = new THREE.Vector3(0, 3.05, 0), RIM_R = 0.3, CAR = 0.36;
const CRATER = [0.05, -0.25];

const VERT = 'varying vec3 vW, vN, vP; varying vec2 vUv; void main() { vUv = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };

function litMat(col, { gloss = 0.4, emit = [0, 0, 0] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...DUNK_LIGHT, uCol: { value: new THREE.Color(...col) }, uEmit: { value: new THREE.Color(...emit) }, uGloss: { value: gloss } },
    vertexShader: `varying vec3 vW, vN; void main() { vec4 p = vec4(position, 1.0); vec3 n = normal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; varying vec3 vW, vN; uniform vec3 uCol, uEmit; uniform float uGloss; ${DUNK_LIT}
      void main() { gl_FragColor = vec4(dunkLight(uCol, normalize(vN), normalize(cameraPosition - vW), uGloss, 1.0) + uEmit, 1.0); }`,
  });
}

const SKY = /* glsl */ `
  precision highp float; varying vec3 vP; uniform float uTime, uGlow; uniform vec3 uGate; ${NOISE_GLSL}
  void main() {
    vec3 d = normalize(vP); float az = atan(d.x, d.z), el = asin(clamp(d.y, -1.0, 1.0));
    vec3 c = vec3(0.004, 0.003, 0.012);
    // the light of everything that ever fell in, smeared into a ring all around
    float a = az + uTime * 0.16 + el * 1.4; vec2 q = vec2(cos(a), sin(a));
    float n = fbm(vec3(q * 2.6, el * 7.0 - uTime * 0.05)), f = fbm3(vec3(q * 7.0, el * 38.0));
    float h = el - 0.1 - (n - 0.5) * 0.22;
    float band = exp(-h * h * 46.0), wide = exp(-abs(h) * 4.2);
    vec3 hot = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.7, 0.36), band);
    c += hot * (band * (0.1 + 1.5 * f * n) * 0.42 + wide * n * n * 0.16) * (1.0 + uGlow * 1.5);
    // the heart of the hole: a perfectly black disc inside a blazing ring of trapped light
    vec3 gx = normalize(cross(vec3(0.0, 1.0, 0.0), uGate)), gy = cross(uGate, gx);
    float ga = acos(clamp(dot(d, uGate), -1.0, 1.0)), gt = atan(dot(d, gy), dot(d, gx)), R0 = 0.4;
    float gw = gt - uTime * 0.5 / (0.25 + ga) + 2.2 * log(ga + 0.05); vec2 gq = vec2(cos(gw), sin(gw));
    float gn = fbm(vec3(gq * 2.4, ga * 5.0)), gs = fbm3(vec3(gq * 5.0, ga * 26.0)), out1 = max(ga - R0, 0.0);
    float lit = smoothstep(R0, R0 + 0.012, ga);
    float side = 0.55 + 0.6 * smoothstep(-1.0, 1.0, cos(gt - 0.5)); // brighter where it spins toward us
    c *= smoothstep(R0, R0 + 0.25, ga);
    vec3 trap = lit * side * (1.0 + uGlow) * (vec3(1.0, 0.86, 0.66) * exp(-out1 * 55.0) * 3.2 + mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.2, 0.04), smoothstep(0.0, 0.5, out1)) * exp(-out1 * 5.2) * (0.12 + 2.6 * gn * gs) * 1.25);
    // cold blue arms winding up to the way in overhead
    float arms = pow(0.5 + 0.5 * sin(az * 3.0 + log(1.62 - min(el, 1.55)) * 9.0 + uTime * 0.7 + n * 3.0), 3.0);
    c += vec3(0.1, 0.16, 0.5) * arms * n * smoothstep(0.15, 0.9, el) * 0.9;
    float up = 1.5708 - el; c += vec3(1.0, 0.85, 0.7) * exp(-pow((up - 0.3) / 0.02, 2.0)) * 1.6 + vec3(0.5, 0.6, 1.0) * exp(-up * up * 40.0) * 0.5;
    // stars dragged into rings around it
    float r = up * 46.0, id = floor(r), s = hash13(vec3(id, 3.0, 7.0)), arc = fract(az / 6.2832 + s * 7.0 + uTime * 0.012 * (0.5 + s));
    c += mix(vec3(1.0, 0.8, 0.6), vec3(0.6, 0.75, 1.0), s) * step(0.45, s) * smoothstep(0.5, 0.0, abs(fract(r) - 0.5) * 3.0) * smoothstep(0.0, 0.2, arc) * step(arc, 0.2) * smoothstep(0.3, 0.6, el) * 1.3;
    // below: nothing, with violet light sinking into it
    c += vec3(0.22, 0.05, 0.4) * smoothstep(0.1, -0.7, el) * pow(fbm3(vec3(q * 5.0, el * 3.0 + uTime * 0.6)), 3.0) * 1.2;
    c *= smoothstep(R0 - 0.03, R0 + 0.01, ga); c += trap;
    gl_FragColor = vec4(c, 1.0);
  }`;

const FLOOR = /* glsl */ `
  precision highp float; varying vec3 vW, vN; uniform float uTime, uCrack, uHeat; uniform vec2 uAt; uniform vec3 uGate; uniform vec4 uShade[2]; ${NOISE_GLSL} ${DUNK_LIT}
  float ln(float d, float w) { float a = fwidth(d) + 1e-4; return 1.0 - smoothstep(w, w + a, abs(d)); }
  void main() {
    vec2 p = vW.xz; vec3 V = normalize(cameraPosition - vW), N = normalize(vN), c, e = vec3(0.0); float t = 0.0, grain = 0.0;
    if (N.y > 0.5) {
      float row = floor(p.x / 0.11), off = hash13(vec3(row, 1.0, 1.0)) * 2.0, bd = floor((p.y + off) / 1.3); t = hash13(vec3(row, bd, 4.0));
      grain = fbm3(vec3(p.x * 40.0, p.y * 2.4, t * 9.0));
      c = mix(vec3(0.3, 0.13, 0.045), vec3(0.47, 0.235, 0.09), t * 0.6 + grain * 0.5);
      c *= 1.0 - 0.45 * smoothstep(0.46, 0.5, abs(fract(p.x / 0.11) - 0.5));
      float key = step(abs(p.x), 1.8) * step(-4.6, p.y) * step(p.y, 1.55);
      c = mix(c, vec3(0.42, 0.01, 0.015) * (0.8 + 0.4 * grain), key * 0.9);
      float L = max(ln(abs(p.x) - 1.8, 0.03) * step(-4.63, p.y) * step(p.y, 1.55), ln(p.y + 4.6, 0.03) * step(abs(p.x), 1.83));
      L = max(L, ln(length(p - vec2(0.0, -4.6)) - 1.8, 0.03)); L = max(L, ln(length(p) - 6.75, 0.03)); L = max(L, ln(p.y - 1.55, 0.03));
      c = mix(c, vec3(0.8), L);
      // soft shadows under him and the car
      for (int i = 0; i < 2; i++) { vec4 s = uShade[i]; c *= 1.0 - s.w * exp(-dot(p - s.xy, p - s.xy) / (s.z * s.z)); }
    } else c = vec3(0.07, 0.035, 0.02) * (0.5 + fbm(vW * 3.0));
    vec3 col = dunkLight(c, N, V, 0.0, 1.0) * (N.y > 0.5 ? 0.5 : 1.0);
    if (N.y > 0.5) {
      float fr = pow(1.0 - max(V.y, 0.0), 4.0) * 0.75; // varnish: the ring mirrored in the boards
      vec3 rd = reflect(-V, normalize(vec3((grain - 0.5) * 0.05, 1.0, (t - 0.5) * 0.02))); float ga = acos(clamp(dot(rd, uGate), -1.0, 1.0));
      col += (vec3(1.0, 0.5, 0.18) * exp(-abs(ga - 0.47) * 7.0) * 1.1 + vec3(1.0, 0.3, 0.08) * 0.06) * (0.1 + 0.9 * fr);
      vec2 d = p - uAt; float r = length(d), a = atan(d.y, d.x);
      col += vec3(1.0, 0.35, 0.08) * exp(-dot(p, p) * 0.55) * 0.35;
      if (uCrack > 0.0) {
        float w = 0.0; for (int i = 0; i < 3; i++) { float k = 5.0 + float(i) * 4.0, j = a * k / 6.2832 + (vnoise(vec3(d * (2.2 + float(i)), float(i) * 9.0)) - 0.5) * 1.6; w = max(w, 1.0 - smoothstep(0.0, 0.05 + 0.05 / (r + 0.2), abs(fract(j) - 0.5) * 0.9)); }
        float ring = ln(r - 0.55 - 0.3 * vnoise(vec3(d * 3.0, 2.0)), 0.02) + ln(r - 1.5 - 0.5 * vnoise(vec3(d * 2.0, 5.0)), 0.02);
        float reach = smoothstep(uCrack * 6.0, uCrack * 6.0 - 1.2, r);
        float cr = max(w, ring) * reach; col *= 1.0 - cr * 0.8;
        e = mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.85, 0.6), uHeat) * (cr * (2.5 + 9.0 * uHeat) + exp(-r * r * 5.0) * (0.7 + uHeat * 6.0)) * reach;
      }
    }
    gl_FragColor = vec4(col + e, 1.0);
  }`;

function makeCourt(uniforms) {
  // a slab torn out of an arena: ragged edge, broken underside
  const seg = 96, P = [], I = [], R = [];
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; R.push(i === seg ? R[0] : 8.2 + Math.sin(a * 5) * 0.5 + rnd(-0.45, 0.45)); }
  const at = (i, r, y) => { const a = (i / seg) * Math.PI * 2; P.push(Math.sin(a) * r, y, Math.cos(a) * r - 1.8); return P.length / 3 - 1; };
  const g = [[0, 0], [1, 0], [1, -0.18], [0.92, -0.6], [0.7, -1.3], [0.3, -2.6], [0, -3.4]];
  for (let k = 0; k < g.length - 1; k++) for (let i = 0; i < seg; i++) {
    const j = (n, m) => at(n, R[n % seg] * g[m][0], g[m][1] * (m > 2 ? 0.7 + 0.6 * Math.abs(Math.sin((n % seg) * 12.9)) : 1));
    const a = j(i, k), b = j(i + 1, k), c = j(i + 1, k + 1), d = j(i, k + 1);
    I.push(a, d, c, a, c, b);
  }
  let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I);
  geo = geo.toNonIndexed(); geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FLOOR }));
}

// one pane made of a few hundred triangles that fly apart when it breaks
function makeGlass(uniforms) {
  const W = 1.8, H = 1.06, nx = 16, ny = 10, P = [], C = [], D = [];
  const g = []; for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) g.push([(x / nx - 0.5) * W + (x % nx ? rnd(-0.045, 0.045) : 0), (y / ny - 0.5) * H + (y % ny ? rnd(-0.04, 0.04) : 0)]);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const a = g[y * (nx + 1) + x], b = g[y * (nx + 1) + x + 1], c = g[(y + 1) * (nx + 1) + x + 1], d = g[(y + 1) * (nx + 1) + x];
    for (const t of Math.random() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
      const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3, r = [rnd(-1, 1), rnd(-1, 1), rnd(0, 1)];
      for (const v of t) { P.push(v[0], v[1], 0); C.push(cx, cy, 0); D.push(...r); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('aD', new THREE.Float32BufferAttribute(D, 3));
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aC, aD; uniform float uT; varying vec3 vW; varying vec2 vL; varying float vS;
      void main() { vL = position.xy; vS = aD.z; vec3 p = position - aC; float t = max(uT, 0.0), k = t * (3.0 + aD.z * 9.0);
        vec3 ax = normalize(aD + vec3(0.01, 0.2, 0.0)); p = p * cos(k) + cross(ax, p) * sin(k) + ax * dot(ax, p) * (1.0 - cos(k));
        vec2 out2 = aC.xy - vec2(0.0, -0.3); vec3 v = vec3(out2 * (1.6 + aD.z * 1.8) + aD.xy * 0.8, -(1.2 + 3.4 * aD.z) * (0.4 + exp(-dot(out2, out2) * 2.0)));
        v.z *= aD.x > 0.55 ? -0.7 : 1.0; p += aC + v * t + vec3(0.0, -2.2 * t * t, 0.0);
        vec4 w = modelMatrix * vec4(p, 1.0); w.y = max(w.y, 0.02 + aD.z * 0.02); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; uniform float uT; varying vec3 vW; varying vec2 vL; varying float vS;
      float bx(vec2 p, vec2 h, float w) { vec2 q = abs(p) - h; float d = max(q.x, q.y); return smoothstep(w, w * 0.6, abs(d)); }
      void main() { vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), V = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(N, V)), 3.0);
        float mark = max(bx(vL, vec2(0.86, 0.49), 0.035), bx(vL - vec2(0.0, -0.17), vec2(0.3, 0.225), 0.025));
        float gl = pow(abs(dot(reflect(-V, N), normalize(vec3(0.35, 0.5, 0.8)))), 24.0) * step(0.001, uT);
        vec3 c = mix(vec3(0.5, 0.65, 0.8) * 0.5, vec3(1.15), mark) + vec3(5.0, 2.8, 1.3) * gl + vec3(1.0, 0.6, 0.35) * f;
        gl_FragColor = vec4(c, clamp(0.1 + mark * 0.85 + f * 0.5 + gl + (uT > 0.0 ? 0.18 : 0.0), 0.0, 1.0)); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 3;
  return m;
}

function makeNet(uniforms) {
  const pts = [], n = 12;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const c = []; for (let k = 0; k <= 8; k++) { const u = k / 8, a = (i / n) * 6.2832 + s * u * 1.6, r = RIM_R * (1 - 0.45 * Math.pow(u, 0.7)); c.push(new THREE.Vector3(Math.cos(a) * r, -u * 0.46, Math.sin(a) * r)); }
    pts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 14, 0.0062, 4));
  }
  const g = new THREE.Group(), mat = new THREE.ShaderMaterial({
    uniforms: { ...DUNK_LIGHT, ...uniforms },
    vertexShader: `uniform float uKick; varying vec3 vW, vN; void main() { vec3 p = position; float u = -p.y / 0.46;
      p.xz *= 1.0 + u * uKick * 1.3; p.y += u * u * uKick * 0.62; p.x += sin(u * 5.0 + uKick * 9.0) * u * uKick * 0.08;
      vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; varying vec3 vW, vN; ${DUNK_LIT} void main() { gl_FragColor = vec4(dunkLight(vec3(0.75), normalize(vN), normalize(cameraPosition - vW), 0.1, 1.0), 1.0); }`,
  });
  for (const p of pts) { const m = new THREE.Mesh(p, mat); m.frustumCulled = false; g.add(m); }
  return g;
}

const fireMat = (uniforms) => new THREE.ShaderMaterial({
  ...ADD, uniforms,
  vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; vec3 p = position; p.xz *= 1.0 + uv.y * uv.y * 0.25; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
  fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vP; uniform float uTime, uFire; ${NOISE_GLSL}
    void main() { float a = vUv.x * 6.2832, n = fbm(vec3(cos(a) * 2.2, sin(a) * 2.2, 0.0) * 1.5 + vec3(0.0, 0.0, 0.0) + vec3(vUv.y * 0.6, -vUv.y * 2.2 + uTime * 0.0, vUv.y * 2.0 - uTime * 2.6));
      float f = smoothstep(0.0, 0.4, n * 1.5 - vUv.y * (1.3 - 0.35 * uFire) - 0.05) * smoothstep(0.0, 0.06, vUv.y);
      vec3 c = mix(vec3(1.0, 0.13, 0.01), vec3(1.0, 0.72, 0.25), smoothstep(0.25, 0.9, f)); gl_FragColor = vec4(c * f * (0.9 + uFire * 2.4), 1.0); }`,
});

// ---------------------------------------------------------------- the moves
const legs = (p, q) => [[0.04, -Math.cos(p), Math.sin(p)], [0.02, -Math.cos(q), Math.sin(q)]];
const legsR = (p, q) => legs(p, q).map(([x, y, z]) => [-x, y, z]);
const KEYS = [
  [JUMP - 0.12, { pel: [0.28, 0, 0], tor: [0.12, 0, 0], hed: [-0.35, 0, 0], LL: legs(0.35, -0.45), RL: legsR(0.1, -1.5), LA: [[0.35, -0.7, -0.6], [0.2, -0.5, 0.5]], RA: [[-0.35, -0.7, -0.6], [-0.2, -0.6, 0.4]], twL: 0, twR: 0, ft: [-0.1, 0.3], hand: [0.2, 0.2] }],
  [JUMP + 0.12, { pel: [0.04, 0, 0], tor: [-0.03, 0, 0], hed: [-0.35, 0, 0], LL: legs(-0.3, -0.45), RL: legsR(1.35, -0.25), LA: [[0.6, 0.2, 0.75], [0.3, 0.8, 0.5]], RA: [[-0.4, 0.45, 0.75], [-0.2, 0.9, 0.35]], twL: 0, twR: 0.8, ft: [0.75, 0.2], hand: [0.1, -0.2] }],
  [CATCH, { pel: [0.05, -0.15, 0], tor: [-0.05, -0.1, 0.03], hed: [-0.4, 0.1, 0], LL: legs(0.5, -0.4), RL: legsR(0.5, -1.0), LA: [[0.85, 0.15, 0.45], [0.75, 0.35, 0.5]], RA: [[-0.42, 0.88, 0.25], [-0.22, 0.96, 0.18]], twL: 0, twR: 1.3, ft: [0.6, 0.5], hand: [0, -0.3] }],
  [3.4, { pel: [0.12, -0.45, 0.1], tor: [0.02, -0.12, 0.06], hed: [-0.25, 0.35, 0], LL: [[0.5, -0.5, 0.72], [0.35, -0.75, 0.55]], RL: [[-0.45, -0.62, -0.64], [-0.35, -0.42, -0.85]], LA: [[0.92, 0.05, 0.35], [0.85, 0.15, 0.5]], RA: [[-0.34, 0.93, 0.12], [-0.2, 0.97, 0.08]], twL: 0, twR: 1.5, ft: [0.35, 0.65], hand: [-0.15, -0.25] }],
  [3.95, { pel: [0.0, -0.4, 0.08], tor: [-0.1, -0.12, 0.05], hed: [-0.1, 0.3, 0], LL: [[0.52, -0.45, 0.75], [0.35, -0.8, 0.45]], RL: [[-0.45, -0.6, -0.66], [-0.3, -0.35, -0.9]], LA: [[0.9, 0.1, 0.4], [0.8, 0.2, 0.55]], RA: [[-0.42, 0.87, -0.22], [-0.2, 0.75, -0.62]], twL: 0, twR: 1.5, ft: [0.35, 0.65], hand: [-0.1, 0.1] }],
  [SLAM, { pel: [0.3, 0.05, 0], tor: [0.16, 0.05, 0], hed: [0.1, 0, 0], LL: legs(0.75, -0.55), RL: legsR(0.35, -1.1), LA: [[0.8, 0.1, 0.5], [0.7, -0.3, 0.6]], RA: [[-0.12, 0.72, 0.68], [0.02, 0.1, 1]], twL: 0, twR: 1.55, ft: [0.4, 0.5], hand: [0, 0.75] }],
  [SLAM + 0.3, { pel: [-0.35, 0, 0], tor: [0, 0, 0], hed: [0.3, 0, 0], LL: legs(1.35, 0.1), RL: legsR(1.1, -0.35), LA: [[0.75, 0.05, 0.65], [0.5, 0.3, 0.8]], RA: [[-0.1, 0.97, 0.22], [0, 0.98, 0.2]], twL: 0, twR: 1.55, ft: [0.5, 0.6], hand: [0.2, 1.1] }],
  [SLAM + 0.85, { pel: [0.3, 0.1, 0], tor: [0.06, 0, 0], hed: [0.35, -0.1, 0], LL: legs(-0.1, -0.7), RL: legsR(-0.25, -1.0), LA: [[0.75, -0.35, 0.3], [0.5, -0.4, 0.75]], RA: [[-0.12, 0.96, 0.24], [0, 0.99, 0.12]], twL: 0, twR: 1.55, ft: [0.5, 0.6], hand: [0.2, 1.1] }],
  [SLAM + 1.5, { pel: [0.02, 0.15, 0], tor: [0.08, 0.05, 0], hed: [0.45, 0.1, 0], LL: legs(0.25, -0.35), RL: legsR(0.45, -0.5), LA: [[0.9, 0.35, 0.2], [0.35, 0.9, 0.2]], RA: [[-0.12, 0.96, 0.2], [0, 1, 0.08]], twL: 0, twR: 1.55, ft: [0.5, 0.6], hand: [0.9, 1.1] }],
  [SLAM + 2.4, { pel: [0.1, 0.1, 0], tor: [0.08, 0.05, 0], hed: [0.45, 0.1, 0], LL: legs(0.1, -0.4), RL: legsR(0.25, -0.6), LA: [[0.9, 0.4, 0.15], [0.3, 0.93, 0.15]], RA: [[-0.12, 0.96, 0.2], [0, 1, 0.08]], twL: 0, twR: 1.55, ft: [0.5, 0.6], hand: [0.9, 1.1] }],
];
function mixPose(a, b, u) {
  const m = (x, y) => (Array.isArray(x) ? x.map((v, i) => m(v, y[i])) : lerp(x, y, u)), o = {};
  for (const k in a) o[k] = m(a[k], b[k]);
  return o;
}
function runPose(ph) {
  const s = Math.sin(ph), c = Math.cos(ph), leg = (v, w) => { const th = 0.25 + v * 0.85; return [th, th - (0.35 + 1.15 * Math.max(0, w))]; };
  const L = leg(s, c), R = leg(-s, -c), arm = (x, v) => [[x * 0.3, -0.85, v * 0.75], [x * 0.1, 0.15 + v * 0.35, 0.95]];
  return { pel: [0.3, s * 0.12, 0], tor: [0.06, -s * 0.12, 0], hed: [-0.3, 0, 0], LL: legs(...L), RL: legsR(...R), LA: arm(1, -s), RA: arm(-1, s), twL: 0, twR: 0, ft: [-0.05 + 0.4 * Math.max(0, -s), -0.05 + 0.4 * Math.max(0, s)], hand: [0.5, 0.5] };
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export class DunkScene {
  // car: the player's CarModel; fx: { flash, text, sound }
  constructor(car, quality, fx) {
    this.fx = fx; this.t = 0; this.car = car; this.events = new Set(); this.shake = 0;
    const low = quality === 'low';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 400);
    this.look = new THREE.Vector3();
    this.u = { uTime: { value: 0 }, uGlow: { value: 0 }, uCrack: { value: 0 }, uHeat: { value: 0 }, uAt: { value: new THREE.Vector2(...CRATER) }, uShade: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uT: { value: 0 }, uKick: { value: 0 }, uGate: { value: new THREE.Vector3(0, 0, 1) }, uFire: { value: 0 }, ...DUNK_LIGHT };
    DUNK_LIGHT.uHit.value = 0;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: SKY, side: THREE.BackSide, depthWrite: false }));
    this.sky.renderOrder = -10;
    this.court = makeCourt(this.u);
    this.hoop = new THREE.Group(); this.hoop.position.copy(RIM);
    const steel = litMat([0.05, 0.05, 0.06], { gloss: 0.7 }), box = (w, h, d, x, y, z, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel); m.position.set(x, y, z); m.rotation.x = rx; return m; };
    const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM_R, 0.018, 12, 64), litMat([0.9, 0.16, 0.02], { gloss: 0.7, emit: [2.6, 0.55, 0.06] })); rim.rotation.x = Math.PI / 2;
    this.rim = new THREE.Group(); this.rim.position.z = RIM_R + 0.1; rim.position.z = -RIM_R - 0.1;
    this.net = makeNet({ uKick: this.u.uKick }); this.net.position.z = -RIM_R - 0.1;
    this.fire = new THREE.Mesh(new THREE.CylinderGeometry(RIM_R + 0.02, RIM_R + 0.02, 0.62, 64, 12, true), fireMat({ uTime: this.u.uTime, uFire: this.u.uFire })); this.fire.position.set(0, 0.3, -RIM_R - 0.1);
    this.rim.add(rim, this.net, this.fire);
    this.glass = makeGlass(this.u); this.glass.position.set(0, 0.38, RIM_R + 0.12);
    const zb = RIM_R + 0.14;
    this.hoop.add(this.rim, this.glass, box(0.22, 0.1, 0.12, 0, 0, RIM_R + 0.07),
      box(1.88, 0.045, 0.05, 0, 0.93, zb), box(1.88, 0.045, 0.05, 0, -0.17, zb), box(0.045, 1.1, 0.05, 0.92, 0.38, zb), box(0.045, 1.1, 0.05, -0.92, 0.38, zb),
      box(0.12, 0.12, 1.5, 0.25, 0.3, zb + 0.72, 0.2), box(0.12, 0.12, 1.5, -0.25, 0.3, zb + 0.72, 0.2), box(0.36, 3.4, 0.3, 0, -1.4, zb + 1.5));
    this.legend = new Legend();
    this.scene.add(this.sky, this.court, this.hoop, this.legend.root);

    // rocks adrift around the court
    let rg = new THREE.IcosahedronGeometry(1, low ? 5 : 8); rg.deleteAttribute('uv'); rg.deleteAttribute('normal'); rg = mergeVertices(rg, 1e-3);
    const rp = rg.attributes.position, bump = (x, y, z) => Math.sin(x * 2.3 + 1) * Math.sin(y * 2.9 + 2) * Math.sin(z * 2.1 + 0.5);
    for (let i = 0; i < rp.count; i++) { _v.fromBufferAttribute(rp, i); const { x, y, z } = _v, k = 0.95 + 0.4 * bump(x, y, z) + 0.16 * Math.abs(bump(x * 2.7 + 1, y * 2.7, z * 2.7)) + 0.05 * bump(x * 7, y * 7, z * 7); rp.setXYZ(i, x * k * 1.15, y * k * 0.8, z * k); }
    rg.computeVertexNormals();
    this.rocks = new THREE.InstancedMesh(rg, litMat([0.06, 0.05, 0.06], { gloss: 0.15 }), low ? 30 : 60); this.rocks.frustumCulled = false;
    this.rockData = Array.from({ length: this.rocks.count }, () => ({ a: rnd(0, 6.28), r: rnd(13, 40), y: rnd(-9, 10), s: Math.pow(Math.random(), 4) * 1.5 + 0.08, v: rnd(0.03, 0.12), ax: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize() }));
    this.scene.add(this.rocks);

    // embers, sparks and dust share one pool of glowing points
    const N = this.N = low ? 500 : 1300, g = new THREE.BufferGeometry();
    this.pp = new Float32Array(N * 3); this.pc = new Float32Array(N * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aC', new THREE.BufferAttribute(this.pc, 4).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uH: { value: 900 } },
      vertexShader: 'attribute vec4 aC; varying vec3 vC; uniform float uH; void main() { vC = aC.rgb; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(aC.a * uH / max(-p.z, 0.1), 0.0, 60.0); }',
      fragmentShader: 'precision highp float; varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * pow(max(0.0, 1.0 - r), 2.0), 1.0); }' }));
    this.points.frustumCulled = false; this.points.renderOrder = 6;
    this.ps = Array.from({ length: N }, (_, i) => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), c: [1, 0.4, 0.1], s: 0.02, g: 0, amb: i < N * 0.25 }));
    this.scene.add(this.points);

    // shockwaves and the ball of light at the end
    const wave = () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 96), new THREE.ShaderMaterial({ ...ADD, uniforms: { uA: { value: 0 } }, vertexShader: VERT, fragmentShader: 'precision highp float; varying vec3 vP; uniform float uA; void main() { float r = length(vP.xy); gl_FragColor = vec4(vec3(1.0, 0.55, 0.22) * smoothstep(0.75, 0.97, r) * smoothstep(1.0, 0.985, r) * uA, 1.0); }' })); m.visible = false; m.renderOrder = 7; this.scene.add(m); return m; };
    this.wave1 = wave(); this.wave2 = wave(); this.wave2.rotation.x = -Math.PI / 2;
    this.blast = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ ...ADD, side: THREE.FrontSide, uniforms: { uA: { value: 0 }, uTime: this.u.uTime }, vertexShader: VERT,
      fragmentShader: `precision highp float; varying vec3 vW, vN, vP; uniform float uA, uTime; ${NOISE_GLSL} void main() { float f = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0), n = fbm(vP * 3.0 - uTime); gl_FragColor = vec4(mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.9, 0.75), f * n * 1.6) * (pow(f, 1.4) * (0.6 + n)) * uA, 1.0); }` }));
    this.blast.visible = false; this.blast.renderOrder = 8; this.scene.add(this.blast);

    // borrow the player's car
    this.carParent = car.root.parent;
    this.scene.add(car.root);
    car.root.visible = true; car.jet.visible = false;
    this.carP = new THREE.Vector3(); this.carQ = new THREE.Quaternion(); this.heldQ = new THREE.Quaternion(); this.palm = new THREE.Vector3(); this.hand = new THREE.Vector3();
    this.update(0);
  }

  get done() { return this.t >= BLOW + 0.45; }
  once(n) { if (this.events.has(n)) return false; this.events.add(n); return true; }

  spark(p, n, speed, { up = 0, size = 0.03, life = 1, g = 3, c = [3, 1.1, 0.25] } = {}) {
    for (const q of this.ps) {
      if (n <= 0) break;
      if (q.amb || q.life > 0) continue;
      n--;
      q.life = q.max = life * rnd(0.4, 1.2); q.g = g; q.s = size * rnd(0.5, 1.6); q.c = c; q.p.copy(p);
      q.v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1.1)); q.v.y = Math.abs(q.v.y) * (up ? 1 : 0.5) + up * Math.random();
    }
  }

  figure(t) {
    const L = this.legend, r = L.root;
    let pose, y, z;
    const T0 = 0.5, run = clamp01((t - T0) / (JUMP - 0.12 - T0));
    if (t < JUMP - 0.12) {
      const ph = run * Math.PI * 5 + 1.2; // five long strides
      pose = runPose(ph);
      if (run > 0.86) pose = mixPose(pose, KEYS[0][1], smooth(0.86, 1, run));
      y = -0.07 + Math.abs(Math.cos(ph)) * 0.1; z = lerp(-10.6, -4.75, run);
      const step = Math.floor((ph + 0.6) / Math.PI); if (step !== this.step && run > 0.02) { this.step = step; this.fx.sound('step'); this.shake = Math.max(this.shake, 0.25); }
    } else {
      let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
      const u = clamp01((t - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]));
      pose = mixPose(KEYS[i][1], KEYS[i + 1][1], KEYS[i + 1][0] === SLAM ? u * u * u : u * u * (3 - 2 * u));
      const f = clamp01((t - JUMP) / (SLAM - JUMP)), lift = smooth(JUMP - 0.1, JUMP + 0.05, t);
      y = lerp(-0.13, 0, lift) + 1.45 * Math.sin(Math.min(1, f * 1.05) * 1.95); z = lerp(-4.75, -0.95, f);
    }
    r.position.set(0.05, y, z); r.rotation.set(0, 0, 0);
    L.pose(pose);
    // the dunking hand meets the rim exactly
    const k = smooth(SLAM - 0.28, SLAM, t);
    if (k > 0) {
      L.palm(_v);
      const h = smooth(SLAM, SLAM + 0.16, t);
      _w.set(0, RIM.y + lerp(0.2, 0.0, h) - this.sag, lerp(-0.05, -RIM_R, h));
      r.position.addScaledVector(_w.sub(_v), k);
      r.updateMatrixWorld(true);
    }
    L.palm(this.palm, this.hand);
    L.mat.uniforms.uEye.value = 0.4 + 0.6 * smooth(CATCH - 0.4, CATCH, t) + this.u.uHeat.value * 3;
    this.u.uShade.value[0].set(r.position.x, r.position.z + (t > SLAM ? 0 : 0.1), 0.45 + Math.max(0, r.position.y) * 0.35, 0.75 / (1 + Math.max(0, r.position.y) * 0.9));
  }

  placeCar(t) {
    const P = this.carP, q = this.carQ;
    const u = clamp01(t / CATCH);
    if (t < SLAM) {
      // tumbling down out of the dark, right into his path
      P.set(lerp(1.9, -0.3, smooth(0, 1, u)), 2.75 + 5.6 * Math.pow(1 - u, 1.7), lerp(-6.2, -3.6, u));
      q.setFromEuler(_e.set(t * 1.5 + 0.4, 0.6 + t * 1.15, t * 0.7));
      const k = smooth(CATCH - 0.32, CATCH, t);
      if (k > 0) {
        // held by the roof, nose along the fingers
        _w.copy(this.palm).addScaledVector(this.hand, 0.13);
        P.lerp(_w, k);
        _m.lookAt(this.hand, _s.set(0, 0, 0), _v.set(t < 3.9 ? -1 : 1, 0.1, -0.35)); _q.setFromRotationMatrix(_m); // roof to the camera
        q.slerp(_q, k);
        this.heldQ.copy(q);
      }
    } else {
      const f = clamp01((t - SLAM) / (LAND - SLAM)), k = f * f;
      _m.lookAt(_w.set(0, -1, 0), _s.set(0, 0, 0), _v.set(1, 0, -0.35)); _q.setFromRotationMatrix(_m);
      _m.lookAt(_w.set(0.35, -0.7, 0.6), _s.set(0, 0, 0), _v.set(-0.5, 0.6, -0.6)); _q2.setFromRotationMatrix(_m); // nose in the floor, tail up
      const sink = smooth(LAND, LAND + 0.2, t);
      P.set(lerp(0, CRATER[0], k), lerp(RIM.y + 0.1, 0.3, k) - sink * 0.13, lerp(0, CRATER[1], k));
      q.copy(this.heldQ).slerp(_q, smooth(0, 0.35, f)).slerp(_q2, sink);
      const rumble = smooth(LAND + 0.7, BLOW, t) * 0.03;
      P.x += rnd(-1, 1) * rumble; P.y += Math.abs(rnd(0, 1)) * rumble; P.z += rnd(-1, 1) * rumble;
    }
    const r = this.car.root;
    r.position.copy(P); r.quaternion.copy(q); r.scale.setScalar(S * CAR);
    r.position.addScaledVector(_v.set(0, -14 * S * CAR, 0).applyQuaternion(q), 1);
    this.u.uShade.value[1].set(P.x, P.z, 0.25 + P.y * 0.2, 0.7 / (1 + P.y));
  }

  shot(t) {
    const c = this.camera, R = this.legend.root.position, L = this.look;
    let fov = 62, G;
    if (t < 1.25) { // the car falls in, someone is coming
      const u = t / 1.25;
      c.position.set(3.9 - u * 0.5, 0.5, -2.2 - u * 0.5); L.copy(this.carP).lerp(_v.set(0, 0.9, -7.8), 0.62); G = [-0.62, 0.42, -0.75]; fov = 70;
    } else if (t < JUMP) { // low beside the run-up
      const u = (t - 1.25) / (JUMP - 1.25);
      c.position.set(-2.2 + u * 0.3, 0.3, R.z + 2.2 - u * 0.6); L.set(0, 1.12 + u * 0.15, R.z + 0.2); G = [0.62, 0.34, -0.72]; fov = 64;
    } else if (t < 3.9) { // hang time: drift around under him
      const u = (t - JUMP) / (3.9 - JUMP), a = lerp(-2.35, -1.15, u * u * (3 - 2 * u)), d = lerp(3.2, 3.0, u);
      c.position.set(Math.sin(a) * d, 0.5 + u * 0.45, R.z + 0.3 - Math.cos(a) * d); L.set(R.x - 0.05, R.y + 1.5, R.z + 0.2); G = [0.9, 0.42, 0.12]; fov = 66;
    } else if (t < SLAM + 0.5) { // level with the rim for the slam
      const u = (t - 3.9) / (SLAM + 0.5 - 3.9);
      c.position.set(2.75 - u * 0.3, 2.35, -1.05 - u * 0.1); L.set(0, 2.85 - smooth(SLAM, SLAM + 0.4, t) * 0.8, -0.45); G = [-0.95, 0.12, 0.28]; fov = 66;
    } else { // wide and low: him on the rim, the car in the crater
      const u = clamp01((t - SLAM - 0.5) / 2);
      c.position.set(-2.4 - u * 0.15, 0.55 + u * 0.12, -3.9 - u * 0.4); L.set(0.0, 1.9, 0); G = [0.5, 0.36, 0.8]; fov = 68 - u * 3;
    }
    this.u.uGate.value.set(...G).normalize();
    const s = this.shake * 0.09;
    c.position.x += rnd(-s, s); c.position.y += rnd(-s, s); c.position.z += rnd(-s, s);
    c.lookAt(L);
    this.fov = fov;
  }

  update(dt) {
    this.t += dt;
    const t = this.t, fx = this.fx, u = this.u;
    u.uTime.value = t + 20;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const after = Math.max(0, t - SLAM);
    this.sag = after > 0 ? 0.16 * Math.exp(-after * 3) * Math.cos(after * 17) + 0.05 * Math.min(1, after * 8) : 0;
    this.rim.rotation.x = -this.sag * 1.6;
    this.figure(t);
    this.placeCar(t);
    if (this.once('in')) fx.sound('inside');
    if (t > JUMP && this.once('jump')) { fx.sound('jump'); this.spark(_v.set(0, 0.05, -4.7), 60, 2.2, { size: 0.05, c: [0.9, 0.55, 0.3], life: 0.8 }); this.shake = 0.6; }
    if (t > CATCH && this.once('catch')) { fx.sound('catch'); this.spark(this.carP, 70, 2.4); this.shake = 0.4; }
    if (t > SLAM - 0.5 && this.once('wind')) fx.sound('whoosh');
    if (t > SLAM && this.once('slam')) {
      fx.sound('slam'); fx.flash('#ffd9a0', 0.75, 0.02, 0.03, 0.35); this.shake = 1.6;
      this.spark(RIM, 260, 6, { up: 1.5, life: 1.3 }); this.wave1.visible = true; this.wave1.position.copy(RIM);
    }
    if (t > LAND && this.once('land')) {
      fx.sound('crater'); this.shake = 1.8; fx.text();
      this.spark(_v.set(CRATER[0], 0.1, CRATER[1]), 320, 4.5, { up: 4, size: 0.045, life: 1.6 }); this.wave2.visible = true; this.wave2.position.set(CRATER[0], 0.03, CRATER[1]);
    }
    if (t > LAND + 0.75 && this.once('charge')) fx.sound('charge');
    if (t > BLOW && this.once('blow')) { fx.sound('bigboom'); fx.flash('#ffffff', 1, 0.3, 0.35, 0.8); this.shake = 2; this.blast.visible = true; }
    // glass, net, fire, floor
    u.uT.value = after * (after < 0.5 ? 0.75 : 1) - (after >= 0.5 ? 0.125 : 0);
    u.uKick.value = after > 0 ? Math.exp(-after * 2.2) * Math.sin(Math.min(after * 9, 1.57)) + 0.12 * Math.exp(-after) * Math.sin(after * 14) : 0;
    u.uFire.value = smooth(CATCH, 4, t) * 0.4 + Math.exp(-after * 1.5) * (after > 0 ? 1 : 0);
    u.uCrack.value = clamp01((t - LAND) / 0.7);
    u.uHeat.value = Math.pow(clamp01((t - LAND - 0.6) / (BLOW - LAND - 0.6)), 2);
    u.uGlow.value = u.uHeat.value * 1.4 + Math.exp(-after * 4) * (after > 0 ? 1 : 0);
    DUNK_LIGHT.uHit.value = Math.exp(-after * 6) * (after > 0 ? 0.8 : 0) + u.uHeat.value * 0.6;
    if (this.wave1.visible) { this.wave1.scale.setScalar(0.3 + after * 9); this.wave1.material.uniforms.uA.value = 3 * Math.max(0, 1 - after * 1.6); }
    if (this.wave2.visible) { const w = t - LAND; this.wave2.scale.setScalar(0.3 + w * 8); this.wave2.material.uniforms.uA.value = 2.5 * Math.max(0, 1 - w * 1.4); }
    if (this.blast.visible) { const w = t - BLOW; this.blast.position.set(CRATER[0], 0.3, CRATER[1]); this.blast.scale.setScalar(0.2 + w * 14); this.blast.material.uniforms.uA.value = 3; }
    // particles
    if (u.uHeat.value > 0.05) this.spark(_v.set(CRATER[0], 0.1, CRATER[1]), Math.random() < u.uHeat.value * 2 ? 3 : 1, 2.5, { up: 4, g: -1, life: 1.1 });
    for (let i = 0; i < this.N; i++) {
      const p = this.ps[i];
      if (p.amb && p.life <= 0) { p.life = p.max = rnd(2, 6); p.p.set(rnd(-9, 9), rnd(-2, 6), rnd(-10, 6)); p.v.set(rnd(-0.3, 0.3), rnd(0.2, 0.9), rnd(-0.3, 0.3)); p.s = rnd(0.008, 0.024); p.c = [2.2, 0.8, 0.2]; }
      p.life -= dt;
      const a = Math.max(0, p.life / p.max), f = p.amb ? Math.sin(a * 3.14) : Math.min(1, a * 1.6);
      p.v.y -= p.g * dt; p.p.addScaledVector(p.v, dt);
      if (!p.amb && p.p.y < 0.02 && p.v.y < 0) { p.p.y = 0.02; p.v.multiplyScalar(0.45); p.v.y *= -1; }
      this.pp[i * 3] = p.p.x; this.pp[i * 3 + 1] = p.p.y; this.pp[i * 3 + 2] = p.p.z;
      this.pc[i * 4] = p.c[0] * f; this.pc[i * 4 + 1] = p.c[1] * f * (0.5 + 0.5 * a); this.pc[i * 4 + 2] = p.c[2] * f; this.pc[i * 4 + 3] = a > 0 ? p.s : 0;
    }
    this.points.geometry.attributes.position.needsUpdate = this.points.geometry.attributes.aC.needsUpdate = true;
    this.rockData.forEach((r, i) => { const a = r.a + t * r.v; _v.set(Math.sin(a) * r.r, r.y, Math.cos(a) * r.r - 1.8); this.rocks.setMatrixAt(i, _m.compose(_v, _q.setFromAxisAngle(r.ax, t * r.v * 5 + r.a), _s.setScalar(r.s))); });
    this.rocks.instanceMatrix.needsUpdate = true;
    this.shot(t);
    this.sky.position.copy(this.camera.position);
  }

  dispose() {
    if (this.carParent) this.carParent.add(this.car.root);
    this.car.root.scale.setScalar(S);
    this.legend.dispose(); this.scene.remove(this.legend.root);
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
}
