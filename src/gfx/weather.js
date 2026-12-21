// Rain and snow: one instanced box of drops that wraps around whichever camera is looking.
import * as THREE from 'three';
import { U } from './env.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';

const VERT = /* glsl */ `
attribute vec4 aD; uniform float uTime, uKind, uAmt; varying vec2 vQ; varying float vA; varying vec3 vW;
void main() {
  vQ = position.xy;
  vec3 box = uKind < 0.5 ? vec3(26.0, 18.0, 26.0) : vec3(30.0, 18.0, 30.0);
  vec3 v = uKind < 0.5 ? vec3(2.4, -21.0 - aD.w * 5.0, 1.0) : vec3(0.7, -1.5 - aD.w * 0.9, 0.35);
  vec3 p = aD.xyz * box + v * uTime;
  if (uKind > 0.5) p.xz += vec2(sin(uTime * (0.7 + aD.w) + aD.x * 40.0), cos(uTime * (0.6 + aD.y) + aD.z * 40.0)) * 0.5;
  vec3 c = cameraPosition;
  p = mod(p - c + box * 0.5, box) - box * 0.5 + c;
  vA = step(aD.w * 0.999, uAmt) * step(0.0, p.y);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  if (uKind < 0.5) { vec3 d = (viewMatrix * vec4(normalize(v), 0.0)).xyz; vec3 s = normalize(cross(d, mv.xyz) + 1e-5); mv.xyz += d * position.y * 0.34 + s * position.x * 0.007; }
  else mv.xy += position.xy * (0.018 + 0.022 * aD.y);
  vA *= smoothstep(0.4, 2.2, -mv.z) * smoothstep(15.0, 8.0, length(p - c)); vW = p;
  // nothing falls under the stand roofs
  gl_Position = vA < 0.01 ? vec4(2.0) : projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
precision highp float; varying vec2 vQ; varying float vA; varying vec3 vW; uniform float uKind;
${NOISE}
${ATMOS}
void main() {
  vec3 l = ambient(vec3(0.0, 1.0, 0.0)) + uSun * 0.25 + vec3(1.0, 0.95, 0.85) * uLamps * uNight * 0.35;
  float a = uKind < 0.5 ? (1.0 - vQ.y * vQ.y) * (1.0 - vQ.x * vQ.x) * 0.26 : smoothstep(1.0, 0.2, length(vQ)) * 0.9;
  gl_FragColor = vec4(l * (uKind < 0.5 ? 0.9 : 1.1), a * vA);
}`;

export class Precipitation {
  constructor(scene, quality) {
    const n = quality === 'high' ? 3200 : quality === 'medium' ? 2000 : 900;
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const d = new Float32Array(n * 4); for (let i = 0; i < d.length; i++) d[i] = Math.random();
    g.setAttribute('aD', new THREE.InstancedBufferAttribute(d, 4));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS, uKind: { value: 0 }, uAmt: { value: 0 } } });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update() {
    const r = U.uRain.value, s = U.uSnow.value, snow = s > r;
    this.mat.uniforms.uKind.value = snow ? 1 : 0;
    this.mat.uniforms.uAmt.value = Math.max(r, s);
    this.mesh.visible = Math.max(r, s) > 0.02;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
