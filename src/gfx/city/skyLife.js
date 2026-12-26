// Life in the sky over the city: hot air balloons, searchlights that sweep at night, and
// fireworks far away. All of it stays high and off to the sides, clear of the goals.
import * as THREE from 'three';
import { ATMOS, NOISE, LIGHT_UNIFORMS } from '../glsl.js';
import { Builder } from '../geo.js';
import { U } from '../env.js';

const VARY = 'varying vec3 vW, vN, vC; varying vec3 vL;';
const BALLOON_VERT = `attribute vec4 aColor, aMat; ${VARY} void main() { vL = position; vC = aColor.rgb * aColor.rgb; vN = normalize(mat3(modelMatrix) * normal.xyz); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const BALLOON_FRAG = /* glsl */ `
precision highp float; ${VARY} uniform float uBurn; ${NOISE} ${ATMOS}
void main() {
  vec3 N = normalize(vN), toP = vW - cameraPosition, V = normalize(toP);
  float cloth = step(0.0, vL.y);
  float seam = abs(fract(atan(vL.z, vL.x) * 3.8197) - 0.5) * 2.0; // 24 gores, puffed between the seams
  float shade = mix(1.0, 0.72 + 0.28 * smoothstep(0.0, 0.5, 1.0 - seam), cloth);
  vec3 light = uSun * (max(dot(N, uLightDir), 0.0) * 0.8 + 0.35 * pow(max(dot(V, uLightDir), 0.0), 2.0) * cloth) + ambient(N);
  vec3 c = vC * light * shade;
  c += vC * vec3(1.0, 0.72, 0.42) * cloth * exp(-max(vL.y, 0.0) * 0.045) * (0.25 + uBurn) * uNight * 2.6; // lit from inside by the burner
  c += vec3(1.0, 0.5, 0.12) * uBurn * 6.0 * (1.0 - smoothstep(0.4, 1.4, length(vL - vec3(0.0, -2.4, 0.0))));
  gl_FragColor = vec4(applyHaze(c, toP), 1.0);
}`;
// x, height, z, size, two colours, pattern
const BALLOONS = [
  [-205, 128, 330, 1.25, [0.85, 0.06, 0.03], [0.95, 0.75, 0.1], 0], [-40, 168, 430, 1.1, [0.03, 0.2, 0.8], [0.9, 0.9, 0.92], 1], [92, 190, 470, 1.2, [0.95, 0.42, 0.02], [0.35, 0.03, 0.4], 2], [215, 175, 330, 1.0, [0.02, 0.5, 0.35], [0.95, 0.85, 0.3], 0],
  [48, 150, -360, 1.25, [0.9, 0.12, 0.25], [0.95, 0.92, 0.85], 2], [-58, 205, -470, 1.1, [0.02, 0.35, 0.75], [0.95, 0.6, 0.05], 0], [205, 205, -350, 1.15, [0.45, 0.05, 0.6], [0.95, 0.5, 0.1], 1], [-190, 150, -300, 1.0, [0.95, 0.7, 0.05], [0.75, 0.05, 0.05], 1],
];

const BEAM_VERT = 'varying float vY; varying vec3 vN, vV; void main() { vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * vec3(normal.x, 0.0, normal.z)); vV = normalize(w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }';
const BEAM_FRAG = `precision highp float; varying float vY; varying vec3 vN, vV; uniform vec3 uCol; uniform float uNight; void main() { float e = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uCol * pow(e, 2.6) * pow(1.0 - vY, 1.6) * smoothstep(0.0, 0.03, vY) * uNight * 0.55, 1.0); }`;
const BEAMS = [[-150, -520, [0.45, 0.65, 1]], [-60, -640, [1, 0.6, 0.3]], [230, -560, [0.45, 0.65, 1]], [190, 520, [0.45, 0.65, 1]], [260, 440, [1, 0.6, 0.3]], [-175, 420, [0.8, 0.5, 1]]];

const SPARKS = 110, SHELLS = 4;
const FIRE_VERT = /* glsl */ `
attribute vec4 aDir; uniform vec4 uAt[${SHELLS}]; uniform vec3 uTint[${SHELLS}]; uniform float uPx; varying vec3 vC;
void main() {
  int i = int(aDir.w + 0.5); float t = uAt[i].w; vec3 p = uAt[i].xyz;
  float k = fract(dot(aDir.xyz, vec3(17.3, 31.7, 9.1)));
  if (t < 0.0) { p.y += t * 85.0 - k * 7.0; vC = vec3(1.0, 0.6, 0.25) * step(k, 0.12) * step(-1.3, t) * 1.5; }
  else { p += aDir.xyz * 44.0 * (1.0 - exp(-t * 1.9)); p.y -= 7.0 * t * t; vC = mix(vec3(1.0, 0.95, 0.85), uTint[i], smoothstep(0.0, 0.15, t)) * smoothstep(2.6, 1.1, t) * 2.6 * (0.6 + 0.4 * sin(t * 40.0 * k + k * 90.0)); }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_PointSize = t > 2.6 || t < -1.3 ? 0.0 : uPx * (0.7 + 0.6 * k);
}`;
const FIRE_FRAG = 'precision highp float; varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * max(0.0, 1.0 - d * d), 1.0); }';
const TINTS = [[1, 0.35, 0.08], [0.15, 0.45, 1], [1, 0.75, 0.25], [0.3, 1, 0.5], [1, 0.2, 0.5], [0.65, 0.35, 1]];

export class SkyLife {
  constructor() {
    this.group = new THREE.Group();
    this.res = [];
    this.t = 0;
    this.balloons = BALLOONS.map(([x, y, z, s, c0, c1, kind], n) => {
      const b = new Builder();
      const R = 13, // a round crown that runs into a straight cone down to the mouth
        cone = 0.42, end = 2.15, point = (v) => { const r1 = R * Math.sin(end), y1 = 17.5 + R * 1.08 * Math.cos(end); if (v < cone) { const k = v / cone; return [1.7 + (r1 - 1.7) * k, 0.4 + (y1 - 0.4) * k]; } const th = end * (1 - (v - cone) / (1 - cone)) + 0.0005; return [R * Math.sin(th), 17.5 + R * 1.08 * Math.cos(th)]; };
      b.look(c0);
      b.surface((u, v) => { const a = u * Math.PI * 2, [r, y] = point(v); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, 48, 34, { closeU: true, colorOf: (u, v) => {
        const g = Math.floor(u * 12), h = Math.floor(v * 10);
        return (kind === 0 ? g % 2 : kind === 1 ? (v > 0.55 && v < 0.72) || v > 0.93 : (g + h) % 2) ? c1 : c0;
      } });
      b.look([0.2, 0.11, 0.05]); b.box(0, -7, 0, 3, 2.3, 3);
      b.look([0.1, 0.1, 0.1]); for (const [i, k] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.bar([i * 1.3, -4.7, k * 1.3], [i * 1.5, 0.5, k * 1.5], 0.09, 0.09, 4);
      const mat = new THREE.ShaderMaterial({ vertexShader: BALLOON_VERT, fragmentShader: BALLOON_FRAG, uniforms: { ...LIGHT_UNIFORMS, uBurn: { value: 0 } }, side: THREE.DoubleSide });
      const m = new THREE.Mesh(b.build(), mat);
      m.scale.setScalar(s); m.renderOrder = 4; m.userData = { x, y, z, n };
      this.group.add(m); this.res.push(m.geometry, mat);
      return m;
    });

    this.party = new THREE.Group(); // what only comes out at dusk
    this.group.add(this.party);
    const cone = new THREE.CylinderGeometry(24, 1.6, 1, 28, 1, true).translate(0, 0.5, 0);
    this.res.push(cone);
    this.beams = BEAMS.map(([x, z, c]) => {
      const mat = new THREE.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, uniforms: { uCol: { value: new THREE.Vector3(...c) }, uNight: U.uNight }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(cone, mat);
      m.position.set(x, 20, z); m.scale.set(1, 520, 1); m.renderOrder = 60;
      this.party.add(m); this.res.push(mat);
      return m;
    });

    const dir = [], pos = [], v = new THREE.Vector3();
    for (let i = 0; i < SHELLS; i++) for (let k = 0; k < SPARKS; k++) { const y = 1 - (2 * (k + 0.5)) / SPARKS, a = k * 2.39996, r = Math.sqrt(1 - y * y); v.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(0.85 + 0.15 * Math.sin(k * 7.7)); dir.push(v.x, v.y, v.z, i); pos.push(0, 0, 0); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 4));
    this.fire = { uAt: { value: Array.from({ length: SHELLS }, (_, i) => new THREE.Vector4(0, 0, 0, -3 - i * 1.7)) }, uTint: { value: Array.from({ length: SHELLS }, () => new THREE.Vector3(1, 1, 1)) }, uPx: { value: 3 } };
    const fm = new THREE.ShaderMaterial({ vertexShader: FIRE_VERT, fragmentShader: FIRE_FRAG, uniforms: this.fire, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const pts = new THREE.Points(g, fm);
    pts.frustumCulled = false; pts.renderOrder = 61;
    pts.onBeforeRender = (r) => { this.fire.uPx.value = Math.max(3, ((r.getRenderTarget() || r.domElement).height / 1080) * 9); fm.uniformsNeedUpdate = true; };
    this.party.add(pts); this.res.push(g, fm);
    this.show = 0;
    this.update(0.016);
  }

  update(dt) {
    const t = (this.t += dt);
    const fair = U.uWet.value < 0.3; // nobody flies a balloon in the rain
    for (const m of this.balloons) {
      const { x, y, z, n } = m.userData, w = t * 0.02 + n * 1.7;
      m.visible = fair;
      m.position.set(x + Math.sin(w) * 16, y + Math.sin(t * 0.11 + n * 2) * 4, z + Math.cos(w * 0.8) * 12);
      m.rotation.y = n + t * 0.02;
      m.material.uniforms.uBurn.value = Math.max(0, Math.sin(t * 0.55 + n * 2.4) - 0.72) * 3.4;
    }
    this.party.visible = U.uNight.value > 0.05 && !this.quiet; // quiet: the endings bring their own lights
    this.beams.forEach((m, i) => { m.rotation.set(Math.sin(t * 0.17 + i * 1.9) * 0.3, 0, Math.cos(t * 0.13 + i * 2.7) * 0.36); });
    if (!this.party.visible) return;
    this.fire.uAt.value.forEach((a, i) => {
      a.w += dt;
      if (a.w < 2.6) return;
      // next shell: over the bay or the hills, never straight behind a goal
      const end = Math.random() < 0.5 ? 1 : -1, side = Math.random() < 0.5 ? 1 : -1;
      a.set(side * (110 + Math.random() * 200), 125 + Math.random() * 70, end * (430 + Math.random() * 120), -1.3 - Math.random() * 7);
      this.fire.uTint.value[i].fromArray(TINTS[Math.floor(Math.random() * TINTS.length)]);
    });
  }

  dispose() { for (const r of this.res) r.dispose(); }
}
