// The indoor arena around the basketball court: walls, trusses and a roof that slides open.
import * as THREE from 'three';
import { LIGHT_UNIFORMS, ATMOS, NOISE } from '../glsl.js';

const A = 100, B = 116, EAVE = 45, TOP = 59;
const VERT = 'varying vec3 vP, vW; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const ROOF = /* glsl */ `
precision highp float; varying vec3 vP, vW; ${NOISE} ${ATMOS}
float bar(float x, float every, float w) { float d = abs(fract(x / every + 0.5) - 0.5) * every, f = fwidth(x); return (1.0 - smoothstep(w, w + f * 1.3, d)) * clamp(w * 3.0 / max(f, 1e-3), 0.0, 1.0); }
void main() {
  float main_ = bar(vP.z, 14.5, 0.55), cross_ = bar(vP.x, 7.0, 0.16), diag = bar(vP.x + vP.z * 0.97, 7.0, 0.1) * step(abs(fract(vP.z / 14.5 + 0.5) - 0.5) * 14.5, 2.4);
  vec3 c = vec3(0.012, 0.014, 0.02) + vec3(0.075, 0.08, 0.095) * max(main_, max(cross_ * 0.6, diag * 0.8));
  // rows of light boxes between the trusses
  vec2 q = vec2(abs(fract(vP.x / 14.0) - 0.5) * 14.0, abs(fract(vP.z / 14.5) - 0.5) * 14.5);
  float inside = step(length(vP.xz / vec2(82.0, 98.0)), 1.0);
  float box = smoothstep(0.25, 0.0, max(q.x - 3.1, q.y - 0.85)) * inside, halo = exp(-max(max(q.x - 3.1, q.y - 0.85), 0.0) * 0.55) * inside;
  c += vec3(1.0, 0.95, 0.86) * (box * 5.5 + halo * 0.07) * uLamps;
  gl_FragColor = vec4(c, 1.0);
}`;
const WALL = /* glsl */ `
precision highp float; varying vec3 vP, vW; ${NOISE} ${ATMOS}
void main() {
  float a = atan(vP.z / ${B}.0, vP.x / ${A}.0) * 17.0, f = abs(fract(a) - 0.5) * 2.0;
  vec3 c = vec3(0.02, 0.022, 0.03) * (0.5 + smoothstep(0.1, 0.16, f));
  float y = vP.y, band = exp(-abs(y - 35.0) * 1.6) + 0.5 * exp(-abs(y - 42.0) * 3.0);
  vec3 team = mix(vec3(0.02, 0.2, 1.0), vec3(1.0, 0.2, 0.01), smoothstep(-30.0, 30.0, vP.z));
  c += team * (band * 1.5 + 0.05 * exp(-abs(y - 35.0) * 0.12)) * uLamps;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Hall {
  constructor() {
    this.group = new THREE.Group();
    const mk = (frag) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: LIGHT_UNIFORMS, side: THREE.DoubleSide });
    this.roofMat = mk(ROOF); this.wallMat = mk(WALL);
    const wall = new THREE.CylinderGeometry(1, 1, EAVE + 2, 96, 1, true).translate(0, (EAVE + 2) / 2 - 1.5, 0).scale(A, 1, B);
    this.group.add(new THREE.Mesh(wall, this.wallMat));
    this.halves = [-1, 1].map((s) => {
      const pos = [], idx = [], R = 10, N = 40;
      for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
        const r = j / R, t = -Math.PI / 2 + (i / N) * Math.PI, x = s * Math.cos(t) * r * A, z = Math.sin(t) * r * B;
        pos.push(x, EAVE + (TOP - EAVE) * (1 - r * r), z);
        if (j < R && i < N) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, this.roofMat);
      m.frustumCulled = false;
      this.group.add(m);
      return { m, s };
    });
  }

  // 0 = closed, 1 = the two halves have slid clear of the pitch
  open(u) { for (const h of this.halves) h.m.position.x = h.s * u * (A - 8); }

  dispose() { this.group.removeFromParent(); for (const m of this.group.children) m.geometry.dispose(); this.roofMat.dispose(); this.wallMat.dispose(); }
}
