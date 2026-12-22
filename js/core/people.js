// Draws all characters, sharing one texture of bone positions.
import * as THREE from 'three';
import { ROWS, NB } from './bones.js';
import { A } from './assets.js';
import { material, depthMaterial } from './materials.js';
import { Pool } from './pool.js';

export class People {
  constructor(gfx) {
    this.gfx = gfx;
    this.data = new Float32Array(ROWS * NB * 12);
    const t = (this.tex = new THREE.DataTexture(this.data, NB * 3, ROWS, THREE.RGBAFormat, THREE.FloatType));
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    const U = { uBones: { value: t }, uCC: { value: A.tex.cc }, uCN: { value: A.tex.cn } };
    this.mat = material('char', {}, U, { side: THREE.DoubleSide });
    this.dep = depthMaterial('char', {}, U, { side: THREE.DoubleSide });
    this.pools = A.chars.map((c) => c.lod.map((g) => new Pool(gfx, g, this.mat, null, 4, { skin: true })));
    this.shadowPools = A.chars.map((c) => new Pool(gfx, c.lod[1], null, this.dep, 4, { skin: true }));
    this.row = 0;
  }

  begin() { this.row = 0; for (const p of this.pools) for (const q of p) q.begin(); for (const q of this.shadowPools) q.begin(); }

  // draws one body; dist picks the detail level, visible false keeps only its shadow
  draw(body, outfit, M, dist, { flash = 0, amb = 1, visible = true, shadow = true } = {}) {
    if (this.row >= ROWS) return;
    const r = this.row++, i = [r, outfit, flash, amb];
    body.write(this.data, r, M);
    if (visible) this.pools[outfit][dist < 14 ? 0 : dist < 55 ? 1 : 2].add(i);
    if (shadow && dist < 70) this.shadowPools[outfit].add(i);
  }

  end() {
    this.tex.needsUpdate = this.row > 0;
    for (const p of this.pools) for (const q of p) { q.end(false); }
    for (const q of this.shadowPools) q.end();
  }
}
