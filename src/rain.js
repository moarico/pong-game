import * as THREE from 'three';
import { alphaBlend } from './vfx.js';

// Rain: streaks that wrap in a box around the camera, blown by the wind. It falls on
// the Bastion always, and on the hilltop when a battle calls for a storm.
const rainVert = /* glsl */ `
attribute vec3 aSeed;
attribute float aEnd;
uniform float uTime;
uniform vec3 uCam;
uniform vec2 uWind;
varying float vFade;
void main() {
  vec3 box = vec3(36.0, 22.0, 36.0);
  float speed = 13.0 + aSeed.y * 4.0;
  vec3 vel = vec3(uWind.x, -speed, uWind.y);
  vec3 p = aSeed * box + vel * uTime;
  p = mod(p - uCam + box * 0.5, box) - box * 0.5 + uCam;
  p -= vel * aEnd * 0.045;
  vFade = 1.0 - smoothstep(10.0, 18.0, length(p.xz - uCam.xz));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const rainFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uFlashLight;
varying float vFade;
void main() {
  vec3 col = uColor * (1.0 + uFlashLight * 3.0);
  gl_FragColor = vec4(col, 0.22 * vFade);
}
`;

export class Rain {
  constructor(shared, color = [0.55, 0.6, 0.75], count = 4200) {
    const seeds = new Float32Array(count * 6);
    const ends = new Float32Array(count * 2);
    let s = 5;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < count; i++) {
      const p = [r(), r(), r()];
      seeds.set([...p, ...p], i * 6);
      ends[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(3, 1) }, uColor: { value: new THREE.Color(...color) }, uFlashLight: shared.uFlashLight },
      vertexShader: rainVert,
      fragmentShader: rainFrag,
      ...alphaBlend,
    });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 29;
  }

  update(cam, wind) {
    const k = 2 + wind.strength * 3;
    this.mat.uniforms.uCam.value.copy(cam);
    this.mat.uniforms.uWind.value.set(wind.dir.x * k, wind.dir.y * k);
  }
}
