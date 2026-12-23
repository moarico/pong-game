// The playing surface: grass with mowing stripes, line markings drawn as distance fields,
// contact shadows, boost light spill, rain puddles, and an ice rink for Snow Day.
// Near the camera extra "shell" layers give the turf real blades with depth.
import * as THREE from 'three';
import { ARENA, S } from '../config.js';
import { wallOutline } from '../arena.js';
import { FLOOR } from '../maps.js';
import { U } from './env.js';
import { LIGHT_UNIFORMS } from './glsl.js';
import { SHADOW_UNIFORMS, REFLECT_UNIFORMS, LAYER } from './renderer.js';
import { HZ, GW, GD, RR, FIELD_UNIFORMS } from './pitch/field.js';
import { FLOOR_FRAG, VERT, SHELL_VERT, SHELL_FRAG } from './pitch/shaders.js';
export { MAX_OBJ, FIELD_UNIFORMS, FIELD_GLSL } from './pitch/field.js';

// blade map: R = how tall the blade reaches at this texel (cones), G = tone, B = clump
function bladeTexture(N) {
  const px = new Uint8Array(N * N * 4);
  let s = 12345;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < N * N; i++) { px[i * 4] = 30; px[i * 4 + 1] = 90; px[i * 4 + 3] = 255; }
  const blades = Math.round(N * N * 0.021);
  for (let b = 0; b < blades; b++) {
    const cx = r() * N, cy = r() * N, rad = (2.0 + r() * 2.2) * (N / 512), top = 0.5 + r() * 0.5, tone = r();
    const R = Math.ceil(rad);
    const ang = r() * Math.PI, sx = Math.cos(ang), sy = Math.sin(ang); // blades are flat, not round
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const u = (x * sx + y * sy) / rad, v = (-x * sy + y * sx) / (rad * 0.5);
      const d = Math.sqrt(u * u + v * v);
      if (d >= 1) continue;
      const h = top * (1 - d * d * 0.85);
      const i = ((((cy + y) | 0) + N) % N) * N + ((((cx + x) | 0) + N) % N);
      if (h * 255 > px[i * 4]) { px[i * 4] = h * 255; px[i * 4 + 1] = tone * 255; }
    }
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// flat part of the floor: the octagon inside the ramps plus both goal boxes
function floorGeometry() {
  const pts = wallOutline(200, 6);
  const pos = [], idx = [];
  const ring = pts.map((p) => [(p.x + p.nx * ARENA.rampR) * S, (p.z + p.nz * ARENA.rampR) * S]);
  pos.push(0, 0, 0);
  for (const [x, z] of ring) pos.push(x, 0, z);
  for (let i = 0; i < ring.length; i++) idx.push(0, 1 + ((i + 1) % ring.length), 1 + i);
  for (const s of [-1, 1]) {
    const o = pos.length / 3;
    pos.push(-GW, 0, s * (HZ - RR), GW, 0, s * (HZ - RR), GW, 0, s * (HZ + GD), -GW, 0, s * (HZ + GD));
    if (s > 0) idx.push(o, o + 2, o + 1, o, o + 3, o + 2); else idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // make sure every triangle faces up
  const a = g.index.array, P = g.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) {
    const [A, B, C] = [a[i] * 3, a[i + 1] * 3, a[i + 2] * 3];
    const ny = (P[B + 2] - P[A + 2]) * (P[C] - P[A]) - (P[B] - P[A]) * (P[C + 2] - P[A + 2]);
    if (ny < 0) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  }
  g.computeBoundingSphere();
  return g;
}

export class Pitch {
  constructor(quality) {
    this.group = new THREE.Group();
    this.blade = bladeTexture(quality === 'low' ? 256 : 512);
    const shells = quality === 'high' ? 14 : quality === 'medium' ? 9 : 0;
    this.shells = shells;
    const common = { ...LIGHT_UNIFORMS, ...SHADOW_UNIFORMS, ...FIELD_UNIFORMS, tBlade: { value: this.blade }, uDetail: { value: shells ? 1 : 0 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FLOOR_FRAG, uniforms: { ...common, ...REFLECT_UNIFORMS } });
    this.floor = new THREE.Mesh(floorGeometry(), this.mat);
    this.group.add(this.floor);
    if (shells) {
      // stacked discs, top layer first so the lower ones are mostly hidden by depth
      const seg = 40, pos = [], lay = [], idx = [];
      for (let k = shells - 1; k >= 0; k--) {
        const o = pos.length / 3;
        pos.push(0, 0, 0); lay.push((k + 1) / shells);
        for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a), 0, Math.sin(a)); lay.push((k + 1) / shells); }
        for (let i = 0; i < seg; i++) idx.push(o, o + 1 + ((i + 1) % seg), o + 1 + i);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aLayer', new THREE.Float32BufferAttribute(lay, 1));
      g.setIndex(idx);
      this.shellMat = new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, uniforms: { ...common, uShellR: { value: quality === 'high' ? 9 : 7 }, uShellH: { value: 0.052 } } });
      this.shell = new THREE.Mesh(g, this.shellMat);
      this.shell.frustumCulled = false;
      this.shell.renderOrder = -1; // before the floor so it hides behind the blades
      this.group.add(this.shell);
    }
    void LAYER;
  }

  setFloor(f) {
    FIELD_UNIFORMS.uIce.value = f === FLOOR.ICE ? 1 : 0;
    FIELD_UNIFORMS.uFloor.value = f === FLOOR.ICE ? 0 : f;
    if (this.shell) this.shell.visible = f === FLOOR.GRASS;
  }

  dispose() {
    this.floor.geometry.dispose();
    this.mat.dispose();
    this.blade.dispose();
    if (this.shell) { this.shell.geometry.dispose(); this.shellMat.dispose(); }
  }
}

export { U };
