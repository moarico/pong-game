// Inside the black hole: the car tumbles onto a floating court, a giant #23 runs in, takes
// off from the free-throw line, plucks the car out of the air and dunks it through a flaming
// hoop. The backboard shatters, the car craters into the floor and everything goes off.
// Units: metres at the giant's size (he is 2 m tall, the car is a toy in his hand).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { S } from '../config.js';
import { NOISE_GLSL, bendDefines } from './blackHole.js';
import { Legend, DUNK_LIGHT } from './legend.js';
import { clamp01, smooth, lerp, rnd, JUMP, CATCH, SLAM, LAND, BLOW, RIM, RIM_R, CAR, CRATER, VERT, ADD, litMat } from './dunk/shared.js';
import { SKY } from './dunk/sky.js';
import { makeCourt, makeGlass, makeNet, fireMat } from './dunk/set.js';
import { KEYS, mixPose, runPose } from './dunk/moves.js';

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
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, defines: bendDefines(low), vertexShader: VERT, fragmentShader: SKY, side: THREE.BackSide, depthWrite: false }));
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
