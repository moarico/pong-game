// The striped sun that hangs behind the city on the neon map.
import * as THREE from 'three';
import { SUN_AZ, U } from '../env.js';

export class NeonSun {
  constructor() {
    this.group = new THREE.Group();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `precision highp float; varying vec2 vQ; uniform float uTime; void main() { float r = length(vQ), w = fwidth(r); if (r > 1.0) discard;
        float y = vQ.y, k = clamp((0.35 - y) / 1.35, 0.0, 1.0), s = fract(y * 9.0 - uTime * 0.05); if (y < 0.35 && s < 0.12 + 0.5 * k) discard;
        vec3 c = mix(vec3(1.0, 0.05, 0.36), vec3(1.0, 0.62, 0.1), smoothstep(-0.5, 0.9, y)); gl_FragColor = vec4(c * 1.7 * smoothstep(1.0, 1.0 - w * 2.0, r), 1.0); }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1900, 1900), this.mat);
    m.position.set(Math.cos(SUN_AZ) * 5200, 760, Math.sin(SUN_AZ) * 5200);
    m.lookAt(0, 300, 0);
    this.group.add(m);
  }

  dispose() { this.group.removeFromParent(); this.group.children[0].geometry.dispose(); this.mat.dispose(); }
}
