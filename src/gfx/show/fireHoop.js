// A standing hoop of fire: a dark steel ring with flames licking outward and up.
import * as THREE from 'three';
import { U } from '../env.js';
import { NOISE } from '../glsl.js';

const R = 3.6;
const VERT = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `precision highp float; varying vec2 vP; uniform float uTime, uSeed, uPower; ${NOISE}
void main() {
  float r = length(vP), up = 0.5 + 0.5 * vP.y / r, d = r - ${R.toFixed(1)};
  vec2 q = vP * 1.5 - vP / r * uTime * 2.2 - vec2(0.0, uTime * 3.4) + uSeed;
  float n = vnoise(q) * 0.6 + vnoise(q * 2.3 + 9.0) * 0.4, tall = mix(0.7, 2.1, up * up);
  float f = d > 0.0 ? smoothstep(1.0, 0.0, d / tall + (n - 0.5) * 1.3) : smoothstep(-0.45, -0.05, d + (n - 0.5) * 0.4);
  gl_FragColor = vec4(mix(vec3(1.0, 0.12, 0.01), vec3(1.0, 0.5, 0.12), f * f) * f * (0.4 + 1.1 * n) * uPower, 0.0);
}`;

export class FireHoop {
  constructor(parent, y, z) {
    this.g = new THREE.Group(); this.g.position.set(0, y, z); this.power = { value: 0 };
    this.g.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.11, 10, 72), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.42, 0.06), fog: false })));
    for (const s of [0, 1, 2]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(R - 0.5, R + 2.4, 72, 1), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: U.uTime, uSeed: { value: s * 13.7 + z }, uPower: this.power }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
      m.position.z = (s - 1) * 0.3; m.renderOrder = 6; this.g.add(m);
    }
    parent.add(this.g);
  }
}
