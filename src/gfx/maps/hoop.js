// What a basketball hoop looks like: glowing rim, swaying net, glass board and its arm. Also
// closes the goal mouths behind it.
import * as THREE from 'three';
import { S } from '../../config.js';
import { HOOP } from '../../physics/hoops.js';
import { LIGHT_UNIFORMS, ATMOS } from '../glsl.js';
import { U } from '../env.js';
import { Builder, KIND, sceneryMaterial } from '../geo.js';
import { FIELD_UNIFORMS } from '../pitch.js';
import { LAYER } from '../renderer.js';
import { HZ, RR, BOARD0, BOARD1, outline, inGoal, wallGeometry } from '../stadium/shape.js';
import { WALL_VERT, RAMP_FRAG, BOARD_FRAG } from '../stadium/shaders.js';

const NET_VERT = `varying vec2 vUv; uniform float uTime, uKick; void main() { vUv = uv; vec3 p = position; float d = 1.0 - uv.y;
  p.xz *= 1.0 + uKick * d * 0.28 * sin(d * 5.0 - uTime * 16.0); p.y += uKick * d * 0.7 * sin(uTime * 13.0); p.x += sin(uTime * 1.3) * d * 0.05; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const NET_FRAG = `precision highp float; varying vec2 vUv; uniform vec3 uAmbUp, uTeam; uniform float uKick; void main() { vec2 q = vec2(vUv.x * 22.0, vUv.y * 5.0);
  float a = abs(fract(q.x + q.y) - 0.5), b = abs(fract(q.x - q.y) - 0.5), w = fwidth(q.x) + fwidth(q.y); float l = 1.0 - smoothstep(0.05, 0.05 + w, min(a, b)); l = max(l * clamp(0.16 / w, 0.3, 1.0), smoothstep(0.97, 1.0, vUv.y));
  if (l < 0.02) discard; gl_FragColor = vec4(vec3(0.85) * (uAmbUp + 0.35) + uTeam * (0.25 + uKick * 4.0), l * 0.9); }`;
const GLASS_FRAG = `precision highp float; varying vec2 vUv; varying vec3 vW; uniform vec3 uTeam; uniform float uKick; ${ATMOS} void main() {
  vec2 p = (vUv - 0.5) * vec2(11.2, 6.2); vec2 e = vec2(5.6, 3.1) - abs(p); float edge = 1.0 - smoothstep(0.2, 0.28, min(e.x, e.y));
  vec2 q = abs(p - vec2(0.0, -0.95)) - vec2(1.5, 1.05); float sq = 1.0 - smoothstep(0.11, 0.17, abs(max(q.x, q.y)));
  float glow = exp(-min(e.x, e.y) * 3.0) * 0.25; gl_FragColor = vec4(uTeam * (edge * 3.0 + glow + uKick * 1.2) + vec3(1.5) * sq + 0.02, max(max(edge, sq), 0.3 + glow)); }`;

export class Hoops {
  constructor(stadium) {
    this.group = new THREE.Group();
    this.res = [];
    const add = (g, m, parent = this.group, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.layers.enable(LAYER.REFLECT); parent.add(o); this.res.push(g, m); return o; };
    // wall, ramp and boards across the two goal mouths
    const ring = outline(5.12, 8), mouth = (p, q) => !inGoal(p, q), ramp = [];
    for (let k = 0; k <= 9; k++) { const a = (Math.PI / 2) * (k / 9); ramp.push([-RR + RR * Math.sin(a), RR - RR * Math.cos(a)]); }
    add(wallGeometry(ring, ramp, mouth), new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: RAMP_FRAG, uniforms: stadium.lightU }));
    add(wallGeometry(ring, [[0, BOARD0], [0, BOARD1]], mouth), new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: BOARD_FRAG, uniforms: stadium.boardU }));
    this.ends = [-1, 1].map((s) => {
      const g = new THREE.Group(), col = s < 0 ? FIELD_UNIFORMS.uBlue.value : FIELD_UNIFORMS.uOrange.value, kick = { value: 0 };
      const y = HOOP.y * S, r = HOOP.r * S, b = new Builder();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, HOOP.tube * S, 12, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.6).addScalar(0.12), fog: false }));
      rim.position.set(0, y, s * HOOP.z * S); rim.layers.enable(LAYER.REFLECT); rim.layers.enable(LAYER.SHADOW);
      g.add(rim); this.res.push(rim.geometry, rim.material);
      const net = add(new THREE.CylinderGeometry(r, r * 0.72, HOOP.net * S * 1.15, 66, 6, true), new THREE.ShaderMaterial({ vertexShader: NET_VERT, fragmentShader: NET_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uAmbUp: U.uAmbUp, uTeam: { value: col }, uKick: kick } }), g, 3);
      net.position.set(0, y - HOOP.net * S * 0.575, s * HOOP.z * S);
      const board = add(new THREE.PlaneGeometry(HOOP.boardW * 2 * S, (HOOP.board1 - HOOP.board0) * S), new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: GLASS_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS, uTeam: { value: col }, uKick: kick } }), g, 2);
      board.position.set(0, ((HOOP.board0 + HOOP.board1) / 2) * S, s * HOOP.boardZ * S);
      // bracket from the board to the rim, and struts back to the wall
      b.look([0.55, 0.57, 0.62], { gloss: 0.7, kind: KIND.METAL });
      const z0 = s * HOOP.boardZ * S, z1 = s * (HOOP.z + HOOP.r) * S;
      b.box(0, y - 0.12, (z0 + z1) / 2, 1.3, 0.2, Math.abs(z0 - z1) + 0.3);
      for (const sx of [-1, 1]) for (const yy of [HOOP.board0 * S + 0.5, HOOP.board1 * S - 0.5]) b.bar([sx * 3.6, yy, z0], [sx * 3.6, yy, s * HZ], 0.13);
      const arm = add(b.build(), sceneryMaterial(), g); arm.layers.enable(LAYER.SHADOW);
      this.group.add(g);
      return { kick };
    });
  }

  swish(team) { this.ends[team].kick.value = 1; }
  update(dt) { for (const e of this.ends) e.kick.value = Math.max(0, e.kick.value - dt * 0.7); }
  dispose() { this.group.removeFromParent(); for (const r of this.res) r.dispose(); }
}
