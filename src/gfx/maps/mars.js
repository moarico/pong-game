// Mars around the stadium: rippled dunes, flat-topped mesas, a distant crater rim and rocks.
import * as THREE from 'three';
import { LIGHT_UNIFORMS, ATMOS, NOISE } from '../glsl.js';
import { Colony } from './colony.js';
import { noise, smooth } from '../city/terrain.js';

function fbm(x, y, o) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.1; a *= 0.5; } return s; }

function height(x, z) {
  const r = Math.hypot(x, z), out = smooth(125, 260, r);
  let h = -0.7 + out * (fbm(x / 130 + 9, z / 130, 4) - 0.35) * 22;
  // mesas: noise pushed into steep steps with terraces
  const m = fbm(x / 620 + 3.3, z / 620 + 8.1, 5) + 0.05 * smooth(300, 1500, r);
  const near = smooth(330, 620, r);
  h += near * (smooth(0.52, 0.565, m) * 62 + smooth(0.575, 0.6, m) * 48 + smooth(0.63, 0.66, m) * 75);
  // the far rim of the crater all this stands in
  h += smooth(2300, 3700, r) * (190 + 330 * fbm(x / 800, z / 800 + 4, 5));
  return h;
}

const VERT = 'varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const FRAG = /* glsl */ `
precision highp float; varying vec3 vW, vN; ${NOISE} ${ATMOS}
void main() {
  vec3 toP = vW - cameraPosition, N = normalize(vN);
  float dist = length(toP), steep = smoothstep(0.12, 0.42, 1.0 - N.y);
  float macro = fbm(vW.xz * 0.011), rip = sin(vW.z * 0.9 + vW.x * 0.3 + macro * 40.0) * smoothstep(320.0, 60.0, dist);
  vec3 sand = mix(vec3(0.24, 0.078, 0.03), vec3(0.45, 0.185, 0.076), macro) * (1.0 + 0.1 * rip);
  // layers in the cliffs
  float y = vW.y + vnoise(vW.xz * 0.03) * 7.0, lay = vnoise(vec2(y * 0.34, 3.0)) * 0.6 + vnoise(vec2(y * 1.1, 9.0)) * 0.4;
  vec3 rock = mix(vec3(0.1, 0.035, 0.02), vec3(0.4, 0.17, 0.085), lay) * (0.75 + 0.5 * vnoise(vec2(dot(vW.xz, vec2(0.21, 0.17)), y * 0.05)));
  vec3 alb = mix(sand, rock, steep);
  vec3 c = alb * (uSun * max(dot(N, uLightDir), 0.0) + ambient(N));
  gl_FragColor = vec4(applyHaze(c, toP), 1.0);
}`;

export class Mars {
  constructor(quality) {
    this.group = new THREE.Group();
    const seg = quality === 'low' ? 150 : 260, step = quality === 'low' ? 1.075 : 1.045, radii = [0];
    for (let r = 60; r < 6000; r *= step) radii.push(r);
    const pos = [], idx = [];
    for (const r of radii) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, height(x, z), z); }
    for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: LIGHT_UNIFORMS, side: THREE.DoubleSide });
    this.group.add(new THREE.Mesh(g, this.mat));
    // boulders, merged into one mesh
    const rp = [], n = quality === 'low' ? 140 : 420, v = new THREE.Vector3(), e = new THREE.Euler();
    let s = 5; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const ball = new THREE.IcosahedronGeometry(1, 1).attributes.position;
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.28, r = 118 + rnd() * rnd() * 520, x = Math.cos(a) * r, z = Math.sin(a) * r, q = 0.5 + rnd() * rnd() * 5.5, h = height(x, z);
      e.set(rnd() * 6, rnd() * 6, rnd() * 6);
      for (let i = 0; i < ball.count; i++) {
        v.fromBufferAttribute(ball, i);
        const f = 0.72 + 0.5 * noise(v.x * 2 + k * 3.1 + 50, v.y * 2 + v.z * 1.7 + 50);
        v.multiplyScalar(q * f).applyEuler(e); rp.push(v.x + x, v.y * 0.7 + h + q * 0.15, v.z + z);
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.computeVertexNormals();
    this.group.add(new THREE.Mesh(rg, this.mat));
    this.colony = new Colony(height);
    this.land = this.group.children.slice();
    this.group.add(this.colony.group);
  }

  dispose() { this.group.removeFromParent(); for (const m of this.land) m.geometry.dispose(); this.colony.dispose(); this.mat.dispose(); }
}
