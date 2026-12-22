// The floating court and the hoop: floor, glass, net and fire.
import * as THREE from 'three';
import { NOISE_GLSL } from '../blackHole.js';
import { DUNK_LIGHT, DUNK_LIT } from '../legend.js';
import { rnd, RIM_R, VERT, ADD } from './shared.js';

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

export function makeCourt(uniforms) {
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
export function makeGlass(uniforms) {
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

export function makeNet(uniforms) {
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

export const fireMat = (uniforms) => new THREE.ShaderMaterial({
  ...ADD, uniforms,
  vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; vec3 p = position; p.xz *= 1.0 + uv.y * uv.y * 0.25; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
  fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vP; uniform float uTime, uFire; ${NOISE_GLSL}
    void main() { float a = vUv.x * 6.2832, n = fbm(vec3(cos(a) * 2.2, sin(a) * 2.2, 0.0) * 1.5 + vec3(0.0, 0.0, 0.0) + vec3(vUv.y * 0.6, -vUv.y * 2.2 + uTime * 0.0, vUv.y * 2.0 - uTime * 2.6));
      float f = smoothstep(0.0, 0.4, n * 1.5 - vUv.y * (1.3 - 0.35 * uFire) - 0.05) * smoothstep(0.0, 0.06, vUv.y);
      vec3 c = mix(vec3(1.0, 0.13, 0.01), vec3(1.0, 0.72, 0.25), smoothstep(0.25, 0.9, f)); gl_FragColor = vec4(c * f * (0.9 + uFire * 2.4), 1.0); }`,
});
