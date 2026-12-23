// Lights out, phones up, spotlights on; and everything back as it was afterwards.
import * as THREE from 'three';
import { U } from '../env.js';
import { T, clamp01, smooth } from './shared.js';

const BEAM_VERT = `varying float vL; varying vec3 vN, vV;
void main() { vL = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const BEAM_FRAG = `precision highp float; varying float vL; varying vec3 vN, vV; uniform vec3 uCol; uniform float uGain, uFar;
void main() { float e = abs(dot(normalize(vN), vV)); gl_FragColor = vec4(uCol * uGain * pow(e, 1.8) * pow(1.0 - vL * uFar, 1.6), 0.0); }`;
const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();

export const lights = {
  buildLights(tc) {
    const env = this.app.arena.env;
    this.was = { time: env.time, weather: env.weatherName, clock: env.clock, lamps: U.uLamps.value };
    this.dark = false;
    const cone = new THREE.CylinderGeometry(0.075, 0.004, 1, 28, 1, true).translate(0, 0.5, 0);
    this.beams = [];
    for (let i = 0; i < 12; i++) {
      const sx = i % 2 ? 1 : -1, z = (Math.floor(i / 2) - 2.5) * 15;
      const m = new THREE.Mesh(cone, new THREE.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uCol: { value: new THREE.Color(i % 3 ? tc.light : 0xffffff) }, uGain: { value: 0 }, uFar: { value: 0.75 } } }));
      m.position.set(sx * 50, 22, z); m.renderOrder = 5; m.frustumCulled = false;
      this.group.add(m);
      this.beams.push({ m, sx, z, i });
    }
    this.fire = { p: new THREE.Vector3(0, 2.2, 0), col: [0, 0, 0], radius: 26 };
    this.match.effects.fixed = [this.fire];
  },

  // swap the sky for a clear night while the screen is black
  goDark() {
    const a = this.app.arena;
    this.dark = true;
    a.env.set('night', 'clear');
    this.app.gfx.setExposure(a.env.state.exposure);
    this.night = { sun: U.uSun.value.clone(), up: U.uAmbUp.value.clone(), down: U.uAmbDown.value.clone(), lamps: U.uLamps.value };
    this.dim(0.02);
    a.sky.repaint();
    a.capture(this.match.moving());
  },

  // k: how much of the stadium's own light is on
  dim(k) {
    const n = this.night, a = 0.3 + 0.7 * k;
    U.uSun.value.copy(n.sun).multiplyScalar(a * 0.8); U.uAmbUp.value.copy(n.up).multiplyScalar(a); U.uAmbDown.value.copy(n.down).multiplyScalar(a);
    U.uLamps.value = n.lamps * k;
  },

  updateLights(t) {
    const crowd = this.app.arena.stadium.crowd.u;
    if (!this.dark) {
      // three banks of lamps die one after another
      U.uLamps.value = this.was.lamps * (t < 0.35 ? 1 : t < 0.65 ? 0.6 : 0.25);
      return;
    }
    const back = 0.6 * smooth(T.land, T.land + 0.2, t); // the lamps slam back on as the car lands
    this.dim(Math.max(0.04 + 0.5 * smooth(T.up + 0.6, T.pop, t) - 0.3 * smooth(T.fall - 0.3, T.fall, t), back)); // the city stays lit behind the drones
    crowd.uPhones.value = clamp01((t - T.phones) / 1.5) * (1 - back);
    // spotlights: on the ring while they ride, then searching the sky
    const ride = smooth(5.3, 5.9, t) * (1 - smooth(T.up, T.up + 0.5, t)), sky = smooth(T.pop, T.pop + 1.5, t) * (1 - smooth(T.gather, T.gather + 0.8, t)) + 2 * smooth(T.boom, T.boom + 0.3, t) * (1 - smooth(T.fall - 0.2, T.fall, t)) + back * 1.5;
    const kick = 0.75 + 0.25 * Math.pow(1 - (((t - T.ride) / 0.29) % 1 + 1) % 1, 2);
    for (const b of this.beams) {
      const g = b.m.material.uniforms.uGain;
      if (t < T.up + 0.6) {
        const a = t * 1.3 + b.i * 0.52, r = 8 * Math.cos(t * 0.7 + b.i);
        _v.set(Math.cos(a) * r, 0, Math.sin(a) * r).sub(b.m.position);
        g.value = ride * 0.3 * kick;
      } else {
        _v.set(-b.sx * (0.25 + 0.3 * Math.sin(t * 0.8 + b.i)), 1, 0.35 * Math.sin(t * 0.6 + b.i * 1.7)).multiplyScalar(260);
        g.value = sky * 0.12; b.m.material.uniforms.uFar.value = 1;
      }
      const L = _v.length(); b.m.scale.set(L, L, L); b.m.quaternion.setFromUnitVectors(UP, _v.divideScalar(L)); b.m.visible = g.value > 0.003;
    }
  },

  lightsBack() {
    const a = this.app.arena, w = this.was;
    a.stadium.crowd.u.uPhones.value = 0;
    this.match.effects.fixed = null;
    if (!this.dark) { a.env.apply(); return; }
    a.env.set(w.time, w.weather);
    a.env.clock = w.clock; a.env.apply();
    this.app.gfx.setExposure(a.env.state.exposure);
    a.sky.repaint();
    a.capture(this.match.moving());
  },
};
