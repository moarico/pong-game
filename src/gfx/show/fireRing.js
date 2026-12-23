// The ring of fire the winners draw around the trophy: burning walls that follow the lead car.
import * as THREE from 'three';
import { U } from '../env.js';
import { NOISE } from '../glsl.js';
import { FIRE } from './shared.js';

const VERT = 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = /* glsl */ `
precision highp float;
varying vec3 vP;
uniform float uTime, uLead, uPower, uSeed; uniform vec3 uHot, uCool;
${NOISE}
void main() {
  float a = atan(vP.z, vP.x); if (a < 0.0) a += 6.28318;
  float on = smoothstep(uLead, uLead - 0.25, a) * mix(smoothstep(0.0, 0.3, a), 1.0, smoothstep(5.6, 6.5, uLead));
  if (on <= 0.0) discard;
  float m = abs(a - 3.14159) * ${FIRE.toFixed(1)}; // mirrored, so the ends of the noise meet
  float y = vP.y;
  float tongue = vnoise(vec2(m * 0.8 + uSeed, uTime * 1.7)) * 1.5 + vnoise(vec2(m * 2.1, uTime * 3.1 + uSeed)) * 0.9 + 0.35;
  float n = vnoise(vec2(m * 1.7 + uSeed, y * 1.5 - uTime * 4.2)) * 0.65 + vnoise(vec2(m * 4.2, y * 3.3 - uTime * 7.0)) * 0.35;
  float h = y / max(tongue * on, 0.05);
  float f = smoothstep(1.0, 0.1, h + (n - 0.5) * 1.1) * smoothstep(0.12, 0.6, n + 0.35 - h * 0.3);
  float fresh = exp(-max(uLead - a, 0.0) * 3.0); // hottest right behind the car
  vec3 c = mix(uCool, uHot, clamp(f * 0.95 - h * 1.15 + fresh * 0.4, 0.0, 1.0));
  gl_FragColor = vec4(c * f * uPower * (0.75 + fresh), 0.0);
}`;

export class FireRing {
  constructor(parent, tc) {
    const add = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
    this.lead = { value: 0 }; this.power = { value: 1 };
    const e = tc.flameEnd, h = tc.flame;
    this.meshes = [0, 1].map((i) => {
      const g = new THREE.CylinderGeometry(FIRE - i * 0.35, FIRE - i * 0.35, 3, 160, 1, true).translate(0, 1.5, 0);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, ...add, uniforms: {
        uTime: U.uTime, uLead: this.lead, uPower: this.power, uSeed: { value: i * 17.3 },
        uHot: { value: new THREE.Color().setRGB(h[0] * 1.5, h[1] * 1.3, h[2] * 1.2) }, uCool: { value: new THREE.Color().setRGB(e[0] * 0.9, e[1] * 0.75, e[2] * 0.9) },
      } }));
      m.renderOrder = 6; m.frustumCulled = false;
      parent.add(m);
      return m;
    });
  }

  set(lead, power) {
    this.lead.value = lead; this.power.value = power;
    for (const m of this.meshes) m.visible = lead > 0.01 && power > 0.01;
  }
}
