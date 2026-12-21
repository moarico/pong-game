// The ball: 32 machined panels with glowing seams that take on the colour of whoever hit it
// last. Also the hockey puck for Snow Day, and the marker on the ground below the ball.
import * as THREE from 'three';
import { S, BALL, BALL_R } from '../config.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';
import { SHADOW_UNIFORMS, LAYER } from './renderer.js';
import { FIELD_UNIFORMS, FIELD_GLSL } from './pitch.js';
import { ENV_UNIFORMS, REFLECTION_GLSL } from './car/shader.js';

// panel centres: 12 pentagons (icosahedron corners) and 20 hexagons (its faces)
function centres() {
  const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position, pent = [], hex = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < ico.count; i++) { v.fromBufferAttribute(ico, i); if (!pent.some((p) => p.distanceTo(v) < 0.1)) pent.push(v.clone()); }
  for (let i = 0; i < ico.count; i += 3) { const f = new THREE.Vector3(); for (let k = 0; k < 3; k++) f.add(v.fromBufferAttribute(ico, i + k)); hex.push(f.normalize()); }
  return pent.concat(hex);
}

const VERT = `varying vec3 vW, vN, vP; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const HEAD = `precision highp float;
varying vec3 vW, vN, vP;
uniform vec3 uGlowC, uC[32]; uniform float uPulse, uSpeed, uIced, uSpikeOn; uniform mat3 uRot;
${NOISE}
${ATMOS}
${FIELD_GLSL}
${REFLECTION_GLSL}
vec3 shade(vec3 N, vec3 alb, float metal, float rough, float coat, float ao, vec3 em) {
  vec3 toP = vW - cameraPosition, V = normalize(toP);
  float nv = max(dot(N, -V), 0.001), sh = sunShadow(vW + normalize(vN) * 0.16, 0.0008);
  vec3 F0 = mix(vec3(0.04), alb, metal), R = reflect(V, N);
  float gnd = clamp(0.5 - N.y * 0.5, 0.0, 1.0);
  float occ = ao * (1.0 - 0.75 * gnd * gnd * smoothstep(1.4, 0.0, vW.y - 0.93));
  vec3 col = alb * (1.0 - metal) * (uSun * max(dot(N, uLightDir), 0.0) * sh + ambient(N) * occ + boardGlow(vW.xz) * gnd * smoothstep(9.0, 0.0, vW.y) + movingLights(vW, N) * 0.7);
  float under = mix(0.4, 1.0, smoothstep(-0.3, 0.1, R.y));
  col += envAt(vW, R, rough * 0.85) * (F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0)) * occ * under;
  col += uSun * sh * F0 * specSun(N, V, uLightDir, rough);
  float Fc = coat * (0.04 + 0.96 * pow(1.0 - nv, 5.0));
  col = col * (1.0 - Fc) + envAt(vW, R, 0.12) * Fc * occ * under + uSun * sh * coat * 0.05 * specSun(N, V, uLightDir, 0.08);
  if (uIced > 0.01) {
    float cr = smoothstep(0.03, 0.0, abs(vnoise(vP.xy * 5.0 + vP.z * 3.0) - 0.5)) + smoothstep(0.02, 0.0, abs(vnoise(vP.zy * 9.0 + 7.0) - 0.5)) * 0.6;
    col = mix(col, vec3(0.35, 0.65, 0.95) * (ambient(N) + uSun * 0.3) + envAt(vW, R, 0.15) * 0.5 + cr * 0.5 + pow(1.0 - nv, 2.0) * vec3(0.3, 0.6, 0.9), uIced * 0.8);
  }
  return applyHaze(col + em, toP);
}
`;
const BALL_FRAG = HEAD + /* glsl */ `
void main() {
  vec3 d = normalize(vP);
  float b1 = -1.0, b2 = -1.0; int i1 = 0; vec3 c1 = vec3(0.0), c2 = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    float s = dot(d, uC[i]) + (i < 12 ? -0.018 : 0.0);
    if (s > b1) { b2 = b1; c2 = c1; b1 = s; c1 = uC[i]; i1 = i; } else if (s > b2) { b2 = s; c2 = uC[i]; }
  }
  float edge = (b1 - b2) / max(length(c1 - c2), 1e-3); // distance to the seam on the unit sphere
  float px = max(fwidth(edge), 1e-4);
  bool pent = i1 < 12;
  float r = acos(clamp(dot(d, c1), -1.0, 1.0));
  // rounded panel shoulders falling into the seam
  float sh = 1.0 - smoothstep(0.012, 0.055, edge);
  vec3 toC = normalize(c2 - c1);
  vec3 nO = normalize(d + toC * sh * 0.85);
  float ringR = pent ? 0.17 : 0.235;
  float ring = smoothstep(0.012 + px, 0.006, abs(r - ringR));
  float inner = step(r, ringR);
  vec3 rad = normalize(d - c1 * dot(d, c1) + 1e-5);
  nO = normalize(nO + rad * (smoothstep(0.02, 0.0, abs(r - ringR - 0.012)) - smoothstep(0.02, 0.0, abs(r - ringR + 0.012))) * 0.35 * smoothstep(0.02, 0.004, px));
  vec3 N = normalize(uRot * nO);
  float grime = vnoise(d.xy * 9.0 + d.z * 5.0) * 0.6 + vnoise(d.zy * 23.0) * 0.4;
  vec3 alb = pent ? vec3(0.035, 0.038, 0.045) : mix(vec3(0.66, 0.67, 0.7), vec3(0.5, 0.52, 0.56), inner);
  alb *= 0.88 + 0.2 * grime;
  // fine vents cut into the hexagons
  float vent = 0.0;
  if (!pent) { vec3 t = normalize(cross(c1, abs(c1.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))); float a = atan(dot(d, cross(c1, t)), dot(d, t)); float w = abs(fract(a * 0.47746) - 0.5); vent = smoothstep(0.34, 0.32, w) * smoothstep(0.006, 0.0, abs(r - 0.165) - 0.007); }
  alb = mix(alb, vec3(0.02), vent * 0.9);
  float seam = 1.0 - smoothstep(0.008, 0.013 + px, edge);
  alb = mix(alb, vec3(0.012), seam);
  alb *= 1.0 - ring * 0.6;
  float metal = pent ? 0.75 : 0.35, rough = (pent ? 0.32 : 0.38) + 0.12 * grime;
  float far = smoothstep(0.004, 0.02, px);
  float line = (1.0 - smoothstep(0.0, 0.006 + px * 1.2, edge)) * mix(1.0, 0.5, far);
  vec3 em = uGlowC * (line * (1.0 + uSpeed * 1.8 + uPulse * 7.0) + (pent ? ring * 1.0 + inner * uPulse * 1.2 : 0.0) * (0.6 + uSpeed + uPulse * 3.0));
  float ao = 1.0 - 0.65 * sh;
  gl_FragColor = vec4(shade(N, alb, metal * (1.0 - seam), rough, 0.55 * (1.0 - seam), ao, em), 1.0);
}`;
const PUCK_FRAG = HEAD + /* glsl */ `
void main() {
  vec3 N = normalize(vN);
  float r = length(vP.xz), top = smoothstep(0.6, 0.9, abs(normalize(vN * 1.0).y));
  bool side = abs(vP.y) < ${(BALL.puckH * S).toFixed(3)} - 0.05 && r > ${(BALL.puckR * S).toFixed(3)} - 0.06;
  float a = atan(vP.z, vP.x);
  vec3 alb = vec3(0.03, 0.032, 0.038); float rough = 0.5, metal = 0.1; vec3 em = vec3(0.0);
  if (side) { // knurled rubber edge with a light strip
    float k = abs(fract(a * 9.549 + sign(vP.y) * vP.y * 6.0) - 0.5);
    alb *= 0.6 + 1.3 * smoothstep(0.1, 0.25, k); rough = 0.75;
    em = uGlowC * smoothstep(0.035, 0.02, abs(vP.y)) * (1.3 + uSpeed * 1.5 + uPulse * 7.0);
  } else {
    float w = fwidth(r);
    float ring = smoothstep(0.03 + w, 0.03, abs(r - 0.84)) + smoothstep(0.012 + w, 0.012, abs(r - 0.42));
    float hexa = max(abs(vP.x) * 0.866 + abs(vP.z) * 0.5, abs(vP.z));
    float logo = step(hexa, 0.3) - step(hexa, 0.22);
    alb = mix(alb, vec3(0.72, 0.75, 0.8), clamp(ring + logo, 0.0, 1.0)); rough = 0.36;
    em = uGlowC * (smoothstep(0.02 + w, 0.0, abs(r - 0.94)) * (1.4 + uSpeed + uPulse * 7.0) + step(hexa, 0.22) * (0.25 + uPulse * 3.0));
  }
  gl_FragColor = vec4(shade(N, alb, metal, rough, 0.7, 1.0, em), 1.0);
}`;

const SPIKE_FRAG = HEAD + `
void main() {
  float k = clamp((length(vP) - 0.9) / 0.42, 0.0, 1.0);
  gl_FragColor = vec4(shade(normalize(vN), vec3(0.62, 0.64, 0.68), 1.0, 0.24, 0.3, 0.5 + 0.5 * k, uGlowC * (1.0 - k) * (1.0 - k) * 0.8), 1.0);
}`;

const MARK_FRAG = 'precision highp float; varying vec2 vQ; uniform vec3 uCol; uniform float uA; void main() { float r = length(vQ); if (r > 1.0) discard; float w = fwidth(r); float a = smoothstep(0.86 - w, 0.88, r) * smoothstep(1.0, 0.97, r) + 0.7 * smoothstep(0.09 + w, 0.08, r) + 0.1; gl_FragColor = vec4(uCol, a * uA); }';

export class BallModel {
  constructor(puck = false) {
    this.puck = puck;
    let geo;
    if (puck) {
      const R = BALL.puckR * S, H = BALL.puckH * S, b = 0.09;
      const prof = [[0, -H], [R - b, -H], [R - b * 0.3, -H + b * 0.3], [R, -H + b], [R, H - b], [R - b * 0.3, H - b * 0.3], [R - b, H], [0, H]].map(([x, y]) => new THREE.Vector2(x, y));
      geo = new THREE.LatheGeometry(prof, 72);
    } else geo = new THREE.SphereGeometry(BALL.radius * S, 72, 48);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: puck ? PUCK_FRAG : BALL_FRAG, side: puck ? THREE.DoubleSide : THREE.FrontSide,
      uniforms: {
        ...LIGHT_UNIFORMS, ...SHADOW_UNIFORMS, ...FIELD_UNIFORMS, ...ENV_UNIFORMS, uGlowC: { value: new THREE.Color(0.55, 0.75, 1.0) }, uC: { value: centres() }, uPulse: { value: 0 }, uSpeed: { value: 0 }, uIced: { value: 0 }, uSpikeOn: { value: 0 }, uRot: { value: new THREE.Matrix3() },
      },
    });
    const m = this.mesh = new THREE.Mesh(geo, this.mat);
    m.layers.enable(LAYER.SHADOW); m.layers.enable(LAYER.REFLECT);
    m.onBeforeRender = () => { this.mat.uniforms.uRot.value.setFromMatrix4(m.matrixWorld); const e = this.mat.uniforms.uRot.value.elements, l = Math.hypot(e[0], e[1], e[2]) || 1; for (let i = 0; i < 9; i++) e[i] /= l; };
    m.userData.model = this;
    // ring on the pitch showing where the ball will come down
    this.marker = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vQ; void main() { vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: MARK_FRAG, transparent: true, depthWrite: false, uniforms: { uCol: { value: new THREE.Color(1, 1, 1) }, uA: { value: 0 } },
    }));
    this.marker.renderOrder = 3;
    this.pulse = 0;
    this.size = puck ? 1.1 : BALL_R / BALL.radius;
    if (!puck) m.scale.setScalar(this.size);
    this.glow = new THREE.Color(0.55, 0.75, 1.0);
  }

  // Spike Rush: a stud grows out of every panel
  setSpikes(k, dt) {
    if (!this.spikes) {
      if (!k) return;
      const cone = new THREE.ConeGeometry(0.105, 0.46, 9, 1).translate(0, 0.23, 0).toNonIndexed(), n = cone.attributes.position.count;
      const pos = [], nor = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      for (const c of this.mat.uniforms.uC.value) {
        q.setFromUnitVectors(up, c);
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(cone.attributes.position, i).applyQuaternion(q).addScaledVector(c, 0.86); pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(cone.attributes.normal, i).applyQuaternion(q); nor.push(v.x, v.y, v.z);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      cone.dispose();
      this.spikes = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: SPIKE_FRAG, uniforms: this.mat.uniforms }));
      this.spikes.layers.enable(LAYER.SHADOW); this.spikes.layers.enable(LAYER.REFLECT);
      this.mesh.add(this.spikes);
      this.spikeK = 0;
    }
    this.spikeK += (k - this.spikeK) * Math.min(1, dt * 11);
    this.spikes.visible = this.spikeK > 0.03;
    this.spikes.scale.setScalar(0.66 + 0.34 * this.spikeK);
  }

  hit(k) { this.pulse = Math.max(this.pulse, Math.min(1, k)); }

  // col: seam colour as [r, g, b]; pos in uu
  update(dt, pos, speed, col, iced = false) {
    const u = this.mat.uniforms;
    this.pulse = Math.max(0, this.pulse - dt * 2.4);
    u.uPulse.value = this.pulse * this.pulse;
    u.uSpeed.value = Math.min(1.4, speed / 3200);
    u.uIced.value += ((iced ? 1 : 0) - u.uIced.value) * Math.min(1, dt * 8);
    this.glow.setRGB(col[0], col[1], col[2]);
    u.uGlowC.value.lerp(this.glow, Math.min(1, dt * 7));
    const h = (pos.y - (this.puck ? BALL.puckH : BALL_R)) * S, a = Math.min(1, Math.max(0, (h - 0.7) / 2));
    this.marker.visible = this.mesh.visible && a > 0.01;
    this.marker.position.set(pos.x * S, 0.09, pos.z * S);
    this.marker.scale.setScalar((0.95 + Math.min(1.1, h * 0.05)) * this.size);
    this.marker.material.uniforms.uA.value = a * 0.75;
    this.marker.material.uniforms.uCol.value.copy(u.uGlowC.value).lerp(_w, 0.55).multiplyScalar(1.5);
  }

  dispose() { if (this.spikes) { this.spikes.geometry.dispose(); this.spikes.material.dispose(); } this.mesh.geometry.dispose(); this.mat.dispose(); this.marker.geometry.dispose(); this.marker.material.dispose(); }
}
const _w = new THREE.Color(1, 1, 1);
