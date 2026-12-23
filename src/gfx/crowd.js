// Spectators: thousands of small camera-facing cut-outs with a drawn person on each, lit like
// the rest of the stadium. They sway, jump and wave when something happens.
import * as THREE from 'three';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';

const VERT = /* glsl */ `
attribute vec4 aPos;  // x, y, z, facing yaw
attribute vec4 aRnd;
uniform float uTime, uCheer, uParty, uPartyTeam, uPhones;
varying vec2 vQ; varying vec4 vR; varying vec3 vW; varying float vUp, vTeam, vPhone;
void main() {
  vR = aRnd;
  float side = smoothstep(-14.0, 14.0, aPos.z); // 0 blue end, 1 orange end
  vTeam = step(aRnd.y, side);
  float mine = 1.0 - abs(vTeam - uPartyTeam);
  float ex = clamp(uCheer * (0.35 + aRnd.x) + uParty * mine * 0.9, 0.0, 1.0);
  float ph = aRnd.z * 6.283;
  float wave = sin(uTime * (5.5 + aRnd.w * 3.0) + ph);
  vUp = smoothstep(0.38, 0.8, ex + 0.12 * wave) ;
  vPhone = step(aRnd.y, 0.62) * smoothstep(aRnd.w * 0.8, aRnd.w * 0.8 + 0.2, uPhones);
  vUp = max(vUp, vPhone);
  float hop = max(0.0, wave) * 0.22 * smoothstep(0.3, 0.9, ex);
  vec3 c = vec3(aPos.x, aPos.y, aPos.z);
  vec3 toCam = cameraPosition - c; toCam.y = 0.0;
  vec3 f = normalize(toCam + 1e-4);
  vec3 face = vec3(sin(aPos.w), 0.0, cos(aPos.w));
  f = normalize(mix(face, f, 0.75));
  vec3 r = vec3(f.z, 0.0, -f.x);
  float s = 0.9 + aRnd.w * 0.2;
  vec2 q = vec2(position.x, position.y);
  vQ = vec2(q.x * 0.52, q.y * 1.42);
  float lean = sin(uTime * 0.9 + ph) * 0.03 + wave * 0.05 * ex;
  vec3 w = c + r * (vQ.x + lean * vQ.y) * s + vec3(0.0, vQ.y * s + hop, 0.0) + f * 0.1;
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(w, 1.0));
}`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vQ; varying vec4 vR; varying vec3 vW; varying float vUp, vTeam, vPhone;
uniform float uParty, uCheer;
uniform sampler2D tPal;
${NOISE}
${ATMOS}
float seg(vec2 p, vec2 a, vec2 b, float r) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r; }
void main() {
  vec2 p = vQ;
  float head = length((p - vec2(0.0, 0.93)) * vec2(1.0, 0.86)) - 0.1;
  vec2 b = abs(p - vec2(0.0, 0.42)) - vec2(0.115 + 0.05 * smoothstep(0.2, 0.7, p.y), 0.27);
  float body = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.08;
  float sx = abs(p.x);
  vec2 handDn = vec2(0.24, 0.34), handUp = vec2(0.27 + 0.06 * sin(uTime * 7.0 + vR.x * 9.0), 1.24);
  vec2 hand = mix(handDn, handUp, vUp);
  float arm = seg(vec2(sx, p.y), vec2(0.165, 0.68), hand, 0.042);
  float d = min(head, min(body, arm));
  float w = max(fwidth(p.x), fwidth(p.y));
  // a phone torch held up in one hand; never smaller than a pixel or so
  float lamp = vPhone > 0.01 ? length(p - vec2(handUp.x * 0.8 + 0.05 * sin(uTime * 1.6 + vR.z * 6.0), 1.22)) / max(0.075, w * 1.1) : 9.0;
  d = min(d, (lamp - 1.0) * 0.075);
  float a = clamp(0.5 - d / max(w, 1e-4), 0.0, 1.0);
  if (a < 0.08) discard;
  vec3 shirt = vTeam > 0.5 ? mix(vec3(0.72, 0.1, 0.008), vec3(0.95, 0.24, 0.02), vR.w) : mix(vec3(0.02, 0.11, 0.55), vec3(0.08, 0.32, 0.85), vR.w);
  vec3 plain = vR.w < 0.25 ? vec3(0.62) : vR.w < 0.45 ? vec3(0.03, 0.032, 0.04) : vR.w < 0.6 ? vec3(0.28, 0.02, 0.025) : vR.w < 0.75 ? vec3(0.16, 0.17, 0.2) : vR.w < 0.88 ? vec3(0.05, 0.09, 0.2) : vec3(0.4, 0.3, 0.12);
  if (vR.x > 0.52) shirt = plain;
  vec3 skin = mix(vec3(0.62, 0.36, 0.24), vec3(0.09, 0.045, 0.03), vR.z * vR.z);
  vec3 hair = mix(vec3(0.02, 0.014, 0.01), vec3(0.25, 0.13, 0.04), step(0.72, vR.y) );
  vec3 alb = shirt * (0.82 + 0.25 * smoothstep(0.1, 0.0, abs(p.x)));
  if (head < 0.0) alb = p.y > 0.975 || (p.y > 0.9 && sx > 0.075) ? hair : skin;
  else if (arm < body && (vUp < 0.5 ? p.y < 0.42 : p.y > 1.05)) alb = skin;
  // rounded shading across the cut-out
  vec3 f = normalize(cameraPosition - vW); f.y = 0.0;
  vec3 r = vec3(f.z, 0.0, -f.x);
  float nx = clamp(p.x / 0.2, -1.0, 1.0);
  vec3 N = normalize(f * sqrt(1.0 - nx * nx * 0.8) + r * nx * 0.9 + vec3(0.0, head < 0.0 ? 0.45 : 0.18, 0.0));
  float ao = smoothstep(-0.05, 0.75, p.y);
  vec3 light = uSun * max(dot(N, uLightDir), 0.0) * 0.9 + ambient(N) * (0.3 + 0.7 * ao);
  light += vec3(0.6, 0.62, 0.7) * uNight * uLamps * (0.25 + 0.5 * ao);
  vec3 col = alb * light;
  col = mix(col, mix(vec3(5.0, 4.6, 3.9), vec3(3.4, 4.4, 6.0), step(0.6, vR.z)) * vPhone, smoothstep(1.1, 0.7, lamp));
  // camera flashes
  float slot = floor(uTime * 3.0 + vR.z * 17.0);
  float fl = step(0.9992 - 0.004 * uParty - 0.0006 * uCheer, hash12(vec2(slot, vR.x * 913.0 + vR.y * 77.0))) * exp(-fract(uTime * 3.0 + vR.z * 17.0) * 14.0);
  col += vec3(9.0, 10.0, 12.0) * fl * smoothstep(0.12, 0.0, length(p - vec2(0.05, 0.85)));
  gl_FragColor = vec4(applyHaze(col, vW - cameraPosition), a);
}`;

export class Crowd {
  constructor(quality) {
    this.quality = quality;
    this.gap = quality === 'low' ? 1.05 : quality === 'medium' ? 0.68 : 0.62;
    this.pos = []; this.rnd = [];
    let s = 99;
    this.r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  person(x, y, z, yaw) {
    const r = this.r;
    this.pos.push(x, y, z, yaw);
    this.rnd.push(r(), r(), r(), r());
  }

  // one row of the lower bowl; stairs every 13 m
  addRing(ring, off, y, row, skip) {
    const n = ring.length;
    let acc = this.r() * this.gap, total = 0;
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      const ax = p.x + p.ox * off, az = p.z + p.oz * off, bx = q.x + q.ox * off, bz = q.z + q.oz * off;
      const len = Math.hypot(bx - ax, bz - az);
      const mid = Math.hypot(q.x - p.x, q.z - p.z);
      if (!(skip && skip(p, q))) {
        for (; acc < len; acc += this.gap) {
          const t = acc / len;
          const along = total + mid * t;
          if (mid > 1 && along % 13 < 1.3) continue;
          if (this.r() < 0.07) continue;
          this.person(ax + (bx - ax) * t + (this.r() - 0.5) * 0.12, y, az + (bz - az) * t + (this.r() - 0.5) * 0.12, Math.atan2(-(p.ox + (q.ox - p.ox) * t), -(p.oz + (q.oz - p.oz) * t)));
        }
        acc -= len;
      } else acc = 0.4;
      total += mid;
    }
    void row;
  }

  addRow(x, y, half, dir, row) {
    for (let z = -half + this.r() * 0.3; z < half; z += this.gap) {
      if ((z + 200) % 13 < 1.3 || this.r() < 0.07) continue;
      this.person(x, y, z + (this.r() - 0.5) * 0.12, dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    void row;
  }

  build() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(this.pos), 4));
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Uint8Array(this.rnd.map((v) => v * 255)), 4, true));
    g.instanceCount = this.pos.length / 4;
    this.count = g.instanceCount;
    this.u = { ...LIGHT_UNIFORMS, uCheer: { value: 0 }, uParty: { value: 0 }, uPhones: { value: 0 }, uPartyTeam: { value: 0 }, tPal: { value: null } };
    const msaa = this.quality !== 'low';
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide, alphaToCoverage: msaa });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.userData.noReflect = true;
    this.pos = this.rnd = null;
  }

  update(cheer, party, team) {
    this.u.uCheer.value = cheer;
    this.u.uParty.value = Math.min(1, party * 2);
    this.u.uPartyTeam.value = team;
  }

  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
