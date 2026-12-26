// The settlement around the Mars stadium: glass domes with gardens inside, a rocket steaming on
// its pad, a radio dish, lit masts, and a ringed planet with a small moon hanging in the sky.
import * as THREE from 'three';
import { ATMOS, NOISE, LIGHT_UNIFORMS } from '../glsl.js';
import { Builder, KIND, sceneryMaterial } from '../geo.js';

const V = 'varying vec3 vW, vN, vL; void main() { vL = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const DOME = /* glsl */ `
precision highp float; varying vec3 vW, vN, vL; ${NOISE} ${ATMOS}
float tri(vec2 p) { vec3 q = abs(fract(vec3(p.x, dot(p, vec2(0.5, 0.866)), dot(p, vec2(-0.5, 0.866)))) - 0.5); vec3 w = fwidth(vec3(p.x, dot(p, vec2(0.5, 0.866)), dot(p, vec2(-0.5, 0.866)))); vec3 l = smoothstep(vec3(0.05) + w, vec3(0.05), 0.5 - q); return max(l.x, max(l.y, l.z)); }
void main() {
  vec3 N = normalize(vN), toP = vW - cameraPosition, V = normalize(toP); if (dot(N, V) > 0.0) N = -N;
  float el = asin(clamp(vL.y, 0.0, 1.0)), rib = tri(vec2(atan(vL.z, vL.x) * 3.82, el * 6.2));
  float F = 0.05 + 0.95 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
  vec3 R = reflect(V, N);
  float leaf = fbm(vL.xz * 7.0 + V.xz * 2.0);
  vec3 inside = mix(vec3(0.05, 0.11, 0.03), vec3(0.16, 0.26, 0.07), leaf) * (ambient(vec3(0.0, 1.0, 0.0)) + uSun * 0.35) + vec3(1.0, 0.72, 0.4) * (0.12 + 0.5 * exp(-vL.y * 5.0)) * (0.45 + uNight);
  vec3 c = mix(inside, skyBase(normalize(vec3(R.x, abs(R.y) + 0.02, R.z))), clamp(F + 0.1, 0.0, 1.0));
  c += uSun * pow(max(dot(R, uLightDir), 0.0), 180.0) * 5.0;
  c = mix(c, vec3(0.55, 0.56, 0.6) * (uSun * max(dot(N, uLightDir), 0.0) + ambient(N)), rib);
  gl_FragColor = vec4(applyHaze(c, toP), 1.0);
}`;
const PLANET = /* glsl */ `
precision highp float; varying vec3 vW, vN, vL; uniform float uKind; ${NOISE} ${ATMOS}
void main() {
  vec3 N = normalize(vN), V = normalize(vW - cameraPosition), L = normalize(vec3(0.75, 0.35, 0.3)); vec3 c; float a = 1.0;
  if (uKind < 0.5) { // banded gas giant
    float y = vL.y * 7.0 + (fbm(vec2(atan(vL.z, vL.x) * 3.0, vL.y * 9.0)) - 0.5) * 1.1, b = fbm(vec2(y, 2.0)), d = vnoise(vec2(y * 2.7, 7.0));
    c = mix(vec3(0.75, 0.42, 0.24), vec3(0.95, 0.8, 0.6), b) * (0.75 + 0.4 * d);
  } else if (uKind < 1.5) c = vec3(0.6, 0.55, 0.52) * (0.55 + 0.7 * fbm(vL.xy * 5.0 + 9.0)); // small cratered moon
  else { // rings
    float r = length(vL.xz); float t = (r - 1.35) / 0.95; if (t < 0.0 || t > 1.0) discard;
    a = (0.35 + 0.65 * vnoise(vec2(t * 34.0, 1.0))) * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.9, t) * (1.0 - 0.85 * smoothstep(0.03, 0.0, abs(t - 0.62)));
    c = vec3(0.95, 0.78, 0.6); a *= 0.75;
  }
  float lit = uKind > 1.5 ? 0.75 : smoothstep(-0.15, 0.7, dot(N, L));
  float rim = uKind > 1.5 ? 1.0 : smoothstep(0.0, 0.18, dot(-V, N));
  gl_FragColor = vec4(c * lit * 0.95, a * rim * mix(0.12, 1.0, lit) * 0.8); // the dark side fades into the sky
}`;
const STEAM = /* glsl */ `
precision highp float; varying vec3 vW, vN, vL; ${NOISE} ${ATMOS}
void main() { vec2 p = vL.xy; float h = p.y + 0.5; float n = fbm(vec2(p.x * 3.0, p.y * 3.0 - uTime * 0.16)) + 0.5 * vnoise(vec2(p.x * 9.0, p.y * 8.0 - uTime * 0.4)); float w = 0.12 + 0.36 * h;
  float a = smoothstep(w, w * 0.2, abs(p.x + (h * h) * 0.12)) * smoothstep(0.5, 0.95, n) * smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.35, h); gl_FragColor = vec4(applyHaze(vec3(0.8, 0.76, 0.72) * (ambient(vec3(0.0, 1.0, 0.0)) + uSun * 0.5), vW - cameraPosition), a * 0.75); }`;

const DOMES = [[118, 350, 62], [205, 400, 88], [-265, 420, 70], [-120, -395, 74], [-225, -370, 54], [255, -430, 82]];

export class Colony {
  constructor(ground) {
    this.group = new THREE.Group();
    this.res = [];
    const own = (m, geo, mat, order = 4) => { m.renderOrder = order; this.group.add(m); this.res.push(geo, mat); return m; };
    const mesh = (geo, mat, order) => own(new THREE.Mesh(geo, mat), geo, mat, order);
    const shader = (frag, extra = {}, uniforms = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: frag, uniforms: { ...LIGHT_UNIFORMS, ...uniforms }, ...extra });
    const half = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), glass = shader(DOME, { side: THREE.DoubleSide });
    const b = new Builder();
    const spin = (X, Y, Z, profile, seg = 28) => { for (let i = 0; i < profile.length - 1; i++) { const [r0, h0] = profile[i], [r1, h1] = profile[i + 1]; b.surface((u, v) => { const a = u * Math.PI * 2, r = r0 + (r1 - r0) * v; return [X + Math.cos(a) * r, Y + h0 + (h1 - h0) * v, Z + Math.sin(a) * r]; }, seg, 1, { closeU: true }); } };
    for (const [x, z, r] of DOMES) {
      const y = ground(x, z);
      const m = mesh(half, glass); m.position.set(x, y + 9, z); m.scale.set(r, r * 0.82, r);
      b.look([0.42, 0.4, 0.39], { kind: KIND.CONCRETE }); spin(x, y - 30, z, [[r + 3, 0], [r + 3, 38], [r, 39.5]], 48);
      b.look([1, 0.55, 0.2], { emit: 2.6 }); spin(x, y + 4, z, [[r + 3.3, 0], [r + 3.3, 1.2]], 48);
    }
    // the rocket and its tower
    const rx = -112, rz = 372, ry = ground(rx, rz);
    b.look([0.4, 0.38, 0.37], { kind: KIND.CONCRETE }); b.box(rx, ry - 20, rz, 70, 26, 60);
    b.look([0.74, 0.75, 0.78], { gloss: 0.55, kind: KIND.METAL });
    spin(rx, ry + 12, rz, [[8.5, 0], [8.5, 92], [8.1, 100], [6.9, 109], [5, 117], [2.6, 124], [0.1, 129]]);
    b.look([0.04, 0.04, 0.045], { gloss: 0.4 }); spin(rx, ry + 12, rz, [[8.65, 50], [8.65, 54]]); spin(rx, ry + 6, rz, [[5.6, 0], [7.4, 6]]);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.5, c = Math.cos(a), s = Math.sin(a); b.look([0.75, 0.16, 0.05], { gloss: 0.4 }); b.quad([rx + c * 8.4, ry + 12, rz + s * 8.4], [rx + c * 17, ry + 8, rz + s * 17], [rx + c * 15, ry + 22, rz + s * 15], [rx + c * 8.4, ry + 36, rz + s * 8.4]); }
    b.look([0.62, 0.17, 0.08], { gloss: 0.3, kind: KIND.METAL });
    const tx = rx - 24;
    for (const i of [-5, 5]) for (const k of [-5, 5]) b.bar([tx + i, ry + 5, rz + k], [tx + i, ry + 138, rz + k], 0.75, 0.6, 6);
    for (let y = 10; y < 138; y += 10) for (const k of [-5, 5]) { b.bar([tx - 5, ry + y, rz + k], [tx + 5, ry + y + 10, rz + k], 0.32, 0.32, 4); b.bar([tx - 5, ry + y, rz + k], [tx + 5, ry + y, rz + k], 0.32, 0.32, 4); b.bar([tx + k, ry + y, rz - 5], [tx + k, ry + y + 10, rz + 5], 0.32, 0.32, 4); }
    for (const y of [60, 102]) b.box(rx - 14, ry + y, rz, 14, 3, 4);
    // radio dish
    const dx = 118, dz = -365, dy = ground(dx, dz);
    b.look([0.33, 0.33, 0.35], { gloss: 0.25, kind: KIND.METAL }); spin(dx, dy - 10, dz, [[9, 0], [4, 62], [4, 70]]);
    const D = new THREE.Vector3(-0.45, 0.62, 0.64).normalize(), A = new THREE.Vector3().crossVectors(D, new THREE.Vector3(0, 1, 0)).normalize(), B = new THREE.Vector3().crossVectors(A, D), P = (r, t, h) => [dx + (A.x * Math.cos(t) + B.x * Math.sin(t)) * r + D.x * h, dy + 66 + (A.y * Math.cos(t) + B.y * Math.sin(t)) * r + D.y * h, dz + (A.z * Math.cos(t) + B.z * Math.sin(t)) * r + D.z * h];
    b.surface((u, v) => P(v * 32, u * Math.PI * 2, 3 + v * v * 11), 40, 8, { closeU: true });
    b.bar(P(0, 0, 3), P(0, 0, 24), 0.7, 0.4, 6); for (let k = 0; k < 3; k++) b.bar(P(30, k * 2.09, 12.7), P(0, 0, 24), 0.35, 0.35, 5);
    // masts with warning lights
    for (const [x, z, h] of [[60, 480, 105], [-190, 330, 90], [180, -330, 92], [-60, -470, 110]]) { const y = ground(x, z); b.look([0.6, 0.6, 0.62], { kind: KIND.METAL }); b.bar([x, y - 4, z], [x, y + h, z], 1, 0.35, 6); for (const k of [0.35, 0.7, 1]) { b.look([1, 0.12, 0.04], { emit: 6 }); b.box(x, y + h * k, z, 1.7, 1.7, 1.7); } }
    mesh(b.build(), sceneryMaterial({ side: THREE.DoubleSide }));

    // drawn over the sky dome, hidden by anything nearer
    const sky = (kind) => shader(PLANET, { transparent: true, depthWrite: false, side: kind === 2 ? THREE.DoubleSide : THREE.FrontSide }, { uKind: { value: kind } });
    const ball = new THREE.SphereGeometry(1, 64, 40), flat = new THREE.RingGeometry(1.3, 2.35, 96, 1).rotateX(-Math.PI / 2);
    const planet = mesh(ball, sky(0), 52), rings = mesh(flat, sky(2), 53), moon = mesh(ball, sky(1), 52);
    planet.position.set(1050, 1900, -5200); planet.scale.setScalar(620); planet.rotation.set(0.3, 0, 0.42);
    rings.position.copy(planet.position); rings.scale.setScalar(620); rings.rotation.copy(planet.rotation);
    moon.position.set(900, 1750, 5200); moon.scale.setScalar(230);
    const plume = new THREE.PlaneGeometry(1, 1), sm = shader(STEAM, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    for (const [x, w, h] of [[rx + 15, 34, 70], [rx + 3, 26, 46]]) { const m = mesh(plume, sm, 54); m.position.set(x, ry + 6 + h / 2, rz - 12); m.scale.set(w, h, 1); m.rotation.y = Math.atan2(-x, -rz); }
  }

  dispose() { for (const r of this.res) r.dispose(); }
}
