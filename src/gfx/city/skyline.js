// Landmark buildings that give the skyline its shape: shapes for the hero skyscrapers, where
// they stand, and the observation tower with its lit lookout deck.
import * as THREE from 'three';
import { Builder, KIND, sceneryMaterial } from '../geo.js';
import { heightAt } from './terrain.js';

// unit tower whose outline at height v is given by ring(v) -> { r, turn, sides, soft }
function loft(rows, sides, ring) {
  const pos = [], idx = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
    const quad = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => { const v = b / rows, o = ring(v), t = ((a + 0.5) / sides) * Math.PI * 2 + o.turn; return [Math.cos(t) * o.r, v, Math.sin(t) * o.r]; });
    const n = pos.length / 3;
    for (const p of quad) pos.push(...p);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const top = ring(1);
  if (top.r > 0.03) { const n = pos.length / 3; pos.push(0, 1, 0); for (let i = 0; i <= sides; i++) { const t = ((i + 0.5) / sides) * Math.PI * 2 + top.turn; pos.push(Math.cos(t) * top.r, 1, Math.sin(t) * top.r); } for (let i = 0; i < sides; i++) idx.push(n, n + i + 2, n + i + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function heroGeometries() {
  return {
    twist: loft(40, 4, (v) => ({ r: 0.68 - 0.2 * v, turn: v * 1.5 })),
    bullet: loft(26, 24, (v) => ({ r: 0.5 * Math.sqrt(Math.max(0, 1 - Math.pow(v, 3.2))) * (0.86 + 0.5 * v * (1 - v)), turn: 0 })),
    shard: loft(1, 4, (v) => ({ r: 0.68 * (1 - v) + 0.02, turn: 0 })),
    crown: loft(24, 8, (v) => ({ r: v < 0.62 ? 0.52 : v < 0.8 ? 0.42 : v < 0.9 ? 0.3 : 0.3 * (1 - (v - 0.9) / 0.1) + 0.015, turn: 0 })),
  };
}

// kind, x, z, width, height, crown light (under 0.33 blue, under 0.6 orange), tint
export const HEROES = [
  ['twist', -128, -430, 46, 212, 0.1, 0.9], ['shard', -205, -505, 58, 262, 0.45, 0.8], ['crown', -262, -405, 44, 196, 0.5, 0.5], ['bullet', -92, -560, 48, 178, 0.9, 0.85],
  ['crown', 98, -585, 48, 236, 0.2, 0.3], ['bullet', 232, -430, 50, 186, 0.9, 0.95], ['twist', 292, -520, 48, 240, 0.4, 0.75], ['shard', -330, -560, 52, 220, 0.2, 0.9],
  ['crown', 118, 420, 42, 204, 0.4, 0.4], ['twist', 182, 440, 46, 232, 0.15, 0.85], ['bullet', 246, 395, 48, 172, 0.9, 0.9], ['shard', 300, 450, 54, 246, 0.5, 0.8],
];
const LOOKOUT = [162, -400];
export const KEEP_CLEAR = [...HEROES.map((h) => [h[1], h[2], 42]), [...LOOKOUT, 40]];

export class Lookout {
  constructor() {
    const b = new Builder(), [X, Z] = LOOKOUT, y0 = heightAt(X, Z) - 1;
    const spin = (profile, seg = 36) => { for (let i = 0; i < profile.length - 1; i++) { const [r0, h0] = profile[i], [r1, h1] = profile[i + 1]; b.surface((u, v) => { const a = u * Math.PI * 2; return [X + Math.cos(a) * (r0 + (r1 - r0) * v), y0 + h0 + (h1 - h0) * v, Z + Math.sin(a) * (r0 + (r1 - r0) * v)]; }, seg, 1, { closeU: true, flip: false }); } };
    b.look([0.4, 0.4, 0.42], { gloss: 0.2, kind: KIND.CONCRETE });
    spin([[17, 0], [9, 22], [5.6, 60], [4.6, 110], [5.4, 146]]);
    b.look([0.42, 0.44, 0.48], { gloss: 0.6, kind: KIND.METAL });
    spin([[5.4, 146], [17, 154], [21, 157]]); spin([[21, 163.5], [18, 169]]); spin([[15, 176], [6, 182], [2.2, 186], [1.3, 205], [0.5, 238]]);
    b.look([1, 0.5, 0.16], { emit: 1.1, gloss: 0.7 });
    spin([[21, 157], [22, 160], [21, 163.5]]); spin([[17.5, 169], [15.5, 176]]);
    b.look([0.03, 0.22, 1], { emit: 2.6 }); spin([[21.6, 155.8], [21.6, 157]]); spin([[5.9, 118], [5.9, 119.4]]); spin([[6.3, 88], [6.3, 89.4]]);
    b.look([1, 0.22, 0.02], { emit: 2.6 }); spin([[17.9, 168.4], [17.9, 169.6]]); spin([[7.2, 58], [7.2, 59.4]]);
    b.look([1, 0.05, 0.03], { emit: 12 }); b.box(X, y0 + 238, Z, 1.8, 1.8, 1.8);
    this.mesh = new THREE.Mesh(b.build(), sceneryMaterial({ side: THREE.DoubleSide }));
    this.mesh.renderOrder = 4;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
