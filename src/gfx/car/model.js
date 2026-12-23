// A car on screen: body, wheels that steer, spin and follow the suspension, brake lights,
// boost jets, topper and the Rumble power-up extras.
import * as THREE from 'three';
import { CAR, S, TEAM_COLORS, EXHAUST_X } from '../../config.js';
import { U } from '../env.js';
import { LAYER } from '../renderer.js';
import { carGeometry, realCar, realGeometry, realSheet } from './geometry.js';
import { decalTexture } from './decals.js';
import { carMaterial, glassMaterial, blankDecal, M } from './shader.js';
import { paintHex, ACCENTS, BOOSTS, cleanLook } from './looks.js';

const _a = new THREE.Vector3(), _qi = new THREE.Quaternion(), _c = new THREE.Color(), _c3 = new THREE.Vector3();

// ---------------------------------------------------------------- boost jets
const JET_VERT = /* glsl */ `
attribute vec4 aPuff; // x, distance 0..1, random, nozzle
uniform float uTime, uPower, uLen, uStyle;
uniform vec2 uJet;
varying vec2 vQ; varying float vT, vR;
void main() {
  float t = aPuff.y;
  float fl = 0.86 + 0.14 * sin(uTime * 47.0 + aPuff.z * 40.0) + 0.08 * sin(uTime * 91.0 + t * 9.0);
  float len = uLen * uPower * fl;
  vec3 p = vec3(aPuff.x, uJet.x, uJet.y - t * len);
  p.xy += vec2(sin(uTime * 31.0 + aPuff.z * 50.0), cos(uTime * 37.0 + aPuff.z * 31.0)) * t * t * 2.2;
  float r = uStyle > 0.5 && uStyle < 1.5
    ? mix(4.4, 1.6, t) * (0.78 + 0.4 * abs(cos(t * 15.0 - uTime * 6.0)))
    : 5.2 * (1.0 + 0.5 * t) * pow(1.0 - t, 0.55) + 0.6;
  vec4 v = modelViewMatrix * vec4(p, 1.0);
  float s = length(modelMatrix[0].xyz);
  v.xy += position.xy * r * s * (0.6 + 0.4 * uPower);
  v.z += 0.02;
  vQ = position.xy; vT = t; vR = aPuff.z;
  gl_Position = projectionMatrix * v;
}`;
const JET_FRAG = /* glsl */ `
precision highp float;
varying vec2 vQ; varying float vT, vR;
uniform vec3 uCore, uMid, uEnd; uniform float uTime, uPower, uStyle, uGain;
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  float d = length(vQ);
  float a = pow(max(1.0 - d, 0.0), 1.6);
  if (a <= 0.002) discard;
  vec3 mid = uMid, end = uEnd, core = uCore;
  if (uStyle > 2.5 && uStyle < 3.5) { mid = hue(fract(vT * 0.8 - uTime * 0.9)) * 1.1 + 0.05; end = mid; }
  vec3 c = mix(mid, end, smoothstep(0.15, 0.9, vT));
  c = mix(c, core * 1.5, smoothstep(0.55, 0.05, d) * smoothstep(0.5, 0.0, vT));
  float k = a * (1.0 - vT) * (1.0 - 0.5 * vT) * uPower * uGain;
  gl_FragColor = vec4(c * k * 1.15, 0.0);
}`;

let jetGeo = null;
function jetGeometry() {
  if (jetGeo) return jetGeo;
  const g = jetGeo = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const d = [], N = 15;
  for (let n = 0; n < EXHAUST_X.length; n++) for (let i = 0; i < N; i++) d.push(EXHAUST_X[n], i / N, Math.random(), n);
  g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(d), 4));
  g.instanceCount = N * EXHAUST_X.length;
  g.userData.shared = true;
  return g;
}

export function boostColors(key, team) {
  const b = BOOSTS[key] || BOOSTS.team, tc = TEAM_COLORS[team];
  if (b.core) return b;
  return { ...b, core: team ? [1.0, 0.85, 0.55] : [0.75, 0.92, 1.0], mid: team ? [1.0, 0.4, 0.05] : [0.1, 0.45, 1.0], end: team ? [0.8, 0.1, 0.01] : [0.05, 0.12, 0.95], label: b.label, tc };
}

export class CarModel {
  constructor(team, number = 0, quality = 'high', look = null) {
    this.team = team;
    this.number = number;
    this.quality = quality;
    this.root = new THREE.Group();
    this.root.scale.setScalar(S);
    this.chassis = new THREE.Group();
    // drawn a little larger than life, still standing on its tyres
    this.body = new THREE.Group();
    this.body.scale.setScalar(CAR.drawScale);
    this.body.position.y = CAR.restHeight * (CAR.drawScale - 1) - 2.2; // tyres settle into the grass
    this.root.add(this.body);
    this.body.add(this.chassis);
    this.mat = carMaterial();
    this.wheelMat = carMaterial();
    this.bodyMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.bodyMesh.geometry.userData.shared = true;
    this.layers(this.bodyMesh);
    this.chassis.add(this.bodyMesh);
    this.glassMat = glassMaterial(this.mat);
    this.glass = new THREE.Mesh(this.bodyMesh.geometry, this.glassMat);
    this.glass.renderOrder = 2;
    this.chassis.add(this.glass);
    this.wheels = CAR.wheels.map((w) => {
      const sx = Math.sign(w.x);
      const pivot = new THREE.Group(), spin = new THREE.Group();
      pivot.position.set(sx * (Math.abs(w.x) + 7), -CAR.restHeight + w.r, w.z);
      const mesh = new THREE.Mesh(this.bodyMesh.geometry, this.wheelMat);
      mesh.scale.setScalar(w.r / 15);
      if (sx < 0) mesh.rotation.y = Math.PI;
      this.layers(mesh);
      spin.add(mesh); pivot.add(spin); this.body.add(pivot);
      return { pivot, spin, mesh, sx, front: w.front, r: w.r, baseY: pivot.position.y };
    });
    this.jetMat = new THREE.ShaderMaterial({
      vertexShader: JET_VERT, fragmentShader: JET_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uTime: U.uTime, uPower: { value: 0 }, uLen: { value: 46 }, uStyle: { value: 0 }, uGain: { value: 1 }, uJet: { value: new THREE.Vector2(3, -52) }, uCore: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uEnd: { value: new THREE.Color() } },
    });
    this.jet = new THREE.Mesh(jetGeometry(), this.jetMat);
    this.jet.frustumCulled = false;
    this.jet.renderOrder = 8;
    this.jet.visible = false;
    this.chassis.add(this.jet);
    this.topper = null;
    this.tilt = new THREE.Vector2();
    this.sway = new THREE.Vector3(); // spring speeds: pitch, roll, height
    this.heave = 0; this.fall = 0; this.wasDown = true;
    this.heat = 0; this.power = 0; this.brake = 0;
    this.hitFlash = 0;
    this.setLook(look);
  }

  layers(m) { m.layers.enable(LAYER.SHADOW); m.layers.enable(LAYER.REFLECT); }

  setLook(look) {
    const l = this.look = cleanLook(look);
    const real = realCar(l.body), lod = this.quality === 'low' ? 1 : 0;
    this.bodyMesh.geometry = realGeometry(l.body, 'body', lod);
    this.glass.geometry = realGeometry(l.body, 'glass', lod);
    for (const w of this.wheels) {
      const [x, y, z, r] = real.w[w.front ? 0 : 1], stock = l.wheel === 'stock';
      w.r = r; w.baseY = y;
      w.pivot.position.set(w.sx * (stock ? x : x + 1.5), y, z);
      w.mesh.geometry = stock ? realGeometry(l.body, w.front ? 'f' : 'r', lod) : carGeometry('wheel/' + l.wheel);
      w.mesh.scale.setScalar(stock ? 1 : r / 15);
    }
    const paint = _c.setHex(paintHex(l, this.team)).clone(), accent = new THREE.Color(ACCENTS[l.accent][1]);
    const tc = TEAM_COLORS[this.team];
    for (const m of [this.mat, this.wheelMat]) {
      const u = m.uniforms;
      u.tSheet.value = realSheet(l.body);
      u.uPaint.value.copy(paint); u.uAccent.value.copy(accent);
      u.uTeam.value.setHex(tc.main);
      u.uFinish.value = l.finish;
      u.uSeed.value = this.number * 1.7 + this.team * 5;
      u.uWheel.value = l.wheelTint;
    }
    this.mat.uniforms.uDecalOn.value = 1;
    this.mat.uniforms.tDecal.value = decalTexture(l.body, l.decal, this.number, this.quality) || blankDecal();
    const b = this.boost = boostColors(l.boost, this.team);
    const j = this.jetMat.uniforms;
    j.uCore.value.setRGB(...b.core); j.uMid.value.setRGB(...b.mid); j.uEnd.value.setRGB(...b.end);
    j.uStyle.value = b.style; j.uLen.value = b.style === 1 ? 58 : 48; j.uGain.value = b.style === 4 ? 0.7 : 1;
    j.uJet.value.set(-6, real.back + 3);
    if (this.topper) { this.chassis.remove(this.topper); this.topper = null; }
    const tg = l.topper === 'none' ? null : carGeometry('topper/' + l.topper);
    if (tg) {
      this.topper = new THREE.Mesh(tg, this.mat);
      this.topper.position.set(0, real.roof[0] - 0.8, Math.max(-12, Math.min(2, real.roof[1] - 6)));
      this.layers(this.topper);
      this.chassis.add(this.topper);
    }
    if (this.spikes) { this.chassis.remove(this.spikes); this.spikes = null; }
  }

  // Rumble spikes: studs over the whole body, placed on the surface of whichever car this is
  setSpikes(on) {
    if (on && !this.spikes) {
      const geo = new THREE.ConeGeometry(2.8, 13, 7, 1).translate(0, 4.5, 0);
      const n = geo.attributes.position.count, mm = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { mm[i * 4] = M.CHROME; mm[i * 4 + 1] = 255; }
      geo.setAttribute('aMat', new THREE.BufferAttribute(mm, 4, false));
      const P = this.bodyMesh.geometry.attributes.position, N = this.bodyMesh.geometry.attributes.normal;
      const spots = [];
      for (let i = 0; i < P.count && spots.length < 26; i += 37) {
        const p = new THREE.Vector3().fromBufferAttribute(P, i), nn = new THREE.Vector3().fromBufferAttribute(N, i);
        if (p.y < 2 || nn.y < -0.2) continue;
        if (spots.every((s) => s.p.distanceTo(p) > 15)) spots.push({ p, n: nn });
      }
      this.spikes = new THREE.Group();
      this.spikeGeo = geo;
      for (const s of spots) {
        const m = new THREE.Mesh(geo, this.wheelMat);
        m.position.copy(s.p);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.n.normalize());
        this.layers(m);
        this.spikes.add(m);
      }
      this.chassis.add(this.spikes);
    }
    if (this.spikes) this.spikes.visible = on;
  }

  // Rumble power hitter: the bodywork pulses
  setPower(on, time) { this.mat.uniforms.uPower.value = on ? 0.9 + Math.sin(time * 14) * 0.5 : 0; }

  // pos/quat: interpolated transform in uu
  update(car, pos, quat, dt) {
    this.root.visible = !car.demolished;
    if (car.demolished) return;
    this.root.position.set(pos.x * S, pos.y * S, pos.z * S);
    this.root.quaternion.copy(quat);
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      w.spin.rotation.x = car.wheelSpin * (12.5 / (w.r * CAR.drawScale));
      if (w.front) w.pivot.rotation.y = -car.steerVisual * 0.42;
      const d = car.wheelDist[i];
      const target = d >= 0 ? w.baseY + (CAR.restHeight - d) * 0.6 : w.baseY - 4;
      w.pivot.position.y += (Math.max(w.baseY - 5, Math.min(w.baseY + 5, target)) - w.pivot.position.y) * Math.min(1, dt * 20);
    }
    // the body leans and dives on its springs
    if (dt > 0) {
      if (!this.prevVel) this.prevVel = car.vel.clone();
      _a.subVectors(car.vel, this.prevVel).divideScalar(Math.max(dt, 1 / 240));
      this.prevVel.copy(car.vel);
      _a.applyQuaternion(_qi.copy(quat).invert());
      const grounded = car.onGround !== false;
      const cl = THREE.MathUtils.clamp;
      const pt = grounded ? cl(-_a.z * 0.000026, -0.07, 0.07) : 0;
      const rt = grounded ? cl(_a.x * 0.000032, -0.1, 0.1) : 0;
      // springs with weight: they overshoot a little, and a landing squashes them
      if (grounded && !this.wasDown) this.sway.z -= cl(this.fall * 0.11, 0, 85);
      this.wasDown = grounded;
      _c3.set(0, 1, 0).applyQuaternion(quat);
      this.fall = Math.max(0, -car.vel.dot(_c3));
      for (let left = Math.min(dt, 0.1); left > 1e-5;) {
        const h = Math.min(left, 1 / 120); left -= h;
        this.sway.x += ((pt - this.tilt.x) * 210 - this.sway.x * 15) * h; this.tilt.x += this.sway.x * h;
        this.sway.y += ((rt - this.tilt.y) * 210 - this.sway.y * 15) * h; this.tilt.y += this.sway.y * h;
        this.sway.z += (-this.heave * 260 - this.sway.z * 16) * h; this.heave = cl(this.heave + this.sway.z * h, -3.6, 3);
      }
      this.chassis.position.y = this.heave;
      this.chassis.rotation.set(this.tilt.x, 0, this.tilt.y);
      const slowing = grounded && _a.z < -900 && !car.boosting ? 1 : 0;
      this.brake += (slowing - this.brake) * Math.min(1, dt * 14);
    }
    const on = car.boosting ? 1 : 0;
    this.heat += (on - this.heat) * Math.min(1, dt * (on ? 9 : 2.2));
    this.power += (on * (car.supersonic ? 1.28 : 1) - this.power) * Math.min(1, dt * (on ? 22 : 14));
    this.jet.visible = this.power > 0.03;
    this.jetMat.uniforms.uPower.value = this.power;
    this.mat.uniforms.uHeat.value = this.heat;
    this.mat.uniforms.uBrake.value = this.brake;
    this.wheelMat.uniforms.uBrake.value = this.brake; this.wheelMat.uniforms.uHeat.value = 1;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    this.mat.uniforms.uFlashHit.value = this.hitFlash;
  }

  dispose() {
    this.mat.dispose(); this.glassMat.dispose(); this.wheelMat.dispose(); this.jetMat.dispose();
    if (this.spikeGeo) this.spikeGeo.dispose();
  }
}
