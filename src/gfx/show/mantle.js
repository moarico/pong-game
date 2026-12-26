// The coat of fire round a falling ball: a teardrop of moving flame with its tail pointing back
// up the way it came.
import * as THREE from 'three';
import { U } from '../env.js';
import { NOISE } from '../glsl.js';

const VERT = `varying vec3 vP, vN, vV; void main() {
  vec3 p = position; float b = max(p.y, 0.0); vP = p; p.xz *= 1.0 + 0.25 * b * (1.0 - b); p.y += b * b * 5.5;
  vec4 w = modelMatrix * vec4(p, 1.0); vN = normalize(mat3(modelMatrix) * vec3(position.x, position.y * 0.3, position.z)); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `precision highp float; varying vec3 vP, vN, vV; uniform float uTime, uPower; ${NOISE}
void main() {
  float a = atan(vP.z, vP.x), y = vP.y; vec2 c = vec2(cos(a), sin(a)) * 2.2;
  float n = vnoise(vec2(c.x + y * 1.5, c.y + y * 3.0 - uTime * 5.0)) * 0.6 + vnoise(c * 2.7 + vec2(y * 3.0, y * 6.0 - uTime * 9.0)) * 0.4;
  float back = clamp(y, 0.0, 1.0), f = smoothstep(0.25 + 0.4 * back, 0.75 + 0.2 * back, n) * pow(1.0 - back, 0.8);
  f *= mix(0.45 + 0.9 * pow(1.0 - abs(dot(vN, vV)), 1.5), 1.0, back);
  gl_FragColor = vec4(mix(vec3(1.0, 0.13, 0.015), vec3(1.0, 0.62, 0.2), f) * f * uPower, 0.0);
}`;

export class Mantle {
  constructor(parent) {
    this.u = { uTime: U.uTime, uPower: { value: 0 } };
    this.m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 64), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false;
    parent.add(this.m);
  }

  set(p, r, dir, power) {
    this.m.visible = power > 0.01; this.u.uPower.value = power;
    this.m.position.copy(p); this.m.scale.setScalar(r * 1.12); this.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }
}
