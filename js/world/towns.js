// Puts the island together: which buildings stand where, how rooms are furnished, streets, parked cars, loot spots.
import * as THREE from 'three';
import { Signs } from './signs.js';
import { LAYOUT, SPOT } from './layout.js';
import { parse, Houses } from './towns/houses.js';
import { PLANS } from './plans.js';
import { A } from '../core/assets.js';
import { material, depthMaterial, G } from '../core/materials.js';
import { Furniture } from './towns/furniture.js';
import { Streets } from './towns/streets.js';
import { Zones } from './towns/zones.js';

export class Towns {
  constructor(gfx, isl, rng) {
    this.gfx = gfx;
    this.isl = isl;
    this.rng = rng;
    this.buildings = [];
    this.zones = [];
    this.chests = []; // { x, y, z, rot }
    this.ammo = [];
    this.floorLoot = [];
    this.carSpots = [];
    this.marks = [];
    this.paves = [];
    this.avoid = [];
    this.trees = [];
    this.jobs = [];
    this.sites = []; this.lamps = []; this.glows = []; this.fires = []; this.lit = [];
    this.signs = new Signs(gfx);
    const lay = this.layouts = [];
    for (const p of isl.pads) {
      const l = LAYOUT[p.id] && p.name ? LAYOUT[p.id](p) : null;
      if (l) { lay.push([p, l]); for (const b of l.b) this.jobs.push([...b, p]); } else { const s = SPOT[p.id]; if (!s) continue; const P = parse(PLANS[s[0]].f[0]); this.jobs.push([s[0], Math.round((p.x - P.W * 2.5) / 5) * 5, Math.round((p.z - P.D * 2.5) / 5) * 5, 0, p.look || s[1], p]); }
    }
    // lawns are cut out of the paving
    for (const [, l] of lay) if (l.greens) { let R = l.walk; for (const g of l.greens) R = R.flatMap(([a, b, c, d]) => { const x0 = Math.max(a, g[0]), z0 = Math.max(b, g[1]), x1 = Math.min(c, g[2]), z1 = Math.min(d, g[3]); if (x0 >= x1 || z0 >= z1) return [[a, b, c, d]]; return [[a, b, c, z0], [a, z1, c, d], [a, z0, x0, z1], [x1, z0, c, z1]].filter((q) => q[2] - q[0] > 0.01 && q[3] - q[1] > 0.01); }); l.walk0 = l.walk; l.walk = R; }
    this.ground();
  }

  // everything that needs the finished land: pieces, furniture, street furniture
  *make(land, world, pieces) {
    this.land = land;
    this.world = world;
    this.pieces = pieces;
    const U = { uTA: { value: A.tex.a }, uTN: { value: A.tex.n } };
    this.mats = { build: material('build', {}, U), pane: material('pane', {}, { uNoise: { value: A.tex.noise } }, { transparent: true, premultipliedAlpha: true, depthWrite: false }), buildDepth: depthMaterial('build', {}, {}, { side: THREE.DoubleSide }), gear: material('gear', { MERGED: 1 }, { uCT: { value: A.tex.gt }, uCM: { value: A.tex.gm }, uNoise: { value: A.tex.noise } }, { side: THREE.DoubleSide }), prop: material('prop', { MERGED: 1, PRIM: '.12' }, {}, { side: THREE.DoubleSide }), propDepth: depthMaterial('prop', {}, {}, { side: THREE.DoubleSide }) };
    land.pave(this.paves);
    let n = 0;
    for (const j of this.jobs) { this.building(...j); yield ++n / (this.jobs.length + this.layouts.length); }
    for (const [p, l] of this.layouts) { this.street(p, l); yield ++n / (this.jobs.length + this.layouts.length); }
    this.flushZones();
    this.signs.finish();
  }

  update(cam, warm) {
    for (const b of this.buildings) b.update(cam);
    let made = 0;
    // the two nearest room lamps are real lights
    const c = cam.position, L2 = [];
    this.glows.length = 0;
    for (const l of this.lamps) { const dx = l.x - c.x, dy = l.y - c.y, dz = l.z - c.z, d = dx * dx + dz * dz + dy * dy * 3; if (d > 900 || l.p.gone || l.up.gone) continue; this.glows.push(l); if (d < 320) L2.push([d, l]); }
    this.lit.length = 0;
    for (const l of this.fires) { const dx = l.x - c.x, dy = l.y - c.y, dz = l.z - c.z, d = dx * dx + dz * dz + dy * dy * 3; if (d > 3600 || l.p.gone) continue; this.lit.push(l); if (d < 320) L2.push([d * 0.6, l]); }
    L2.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 2; i++) { const q = L2[i]; if (q) { const k = Math.min(1, (320 - q[0]) / 120); G.uPL.value[i + 2].set(q[1].x, q[1].y - 0.15, q[1].z, 6.2); const t = G.uTime.value, f = q[1].fire ? 1.05 + 0.18 * Math.sin(t * 11 + q[1].x) + 0.12 * Math.sin(t * 23.7) : 0; if (f) { G.uPL.value[i + 2].y += 0.5; G.uPC.value[i + 2].set(3.6 * k * f, 1.5 * k * f, 0.36 * k * f); } else G.uPC.value[i + 2].set(3.0 * k, 2.05 * k, 1.1 * k); } else G.uPL.value[i + 2].set(0, -99, 0, 0.01); }
    const p = cam.position, near = (z) => Math.hypot(p.x - z.x, p.y - z.y, p.z - z.z) - z.r;
    for (const z of this.zones) {
      const d = near(z), full = d < (z.indoor ? 42 : 55), low = !full && d < (z.indoor ? 0 : 240);
      if (full && !z.full && (made < 1 || warm)) { z.full = this.melt(z, false); made++; }
      if (!full && z.full && d > (z.indoor ? 60 : 75)) this.drop(z, 'full');
      if (low && !z.lod && !z.full && (made < 1 || warm)) { z.lod = this.melt(z, true); made++; }
      if (z.lod) { for (const m of z.lod) if (m.g) m.mesh.visible = !z.full; if (d > 260) this.drop(z, 'lod'); }
    }
  }

  dispose() { this.signs.dispose(); for (const b of this.buildings) b.dispose(); for (const z of this.zones) { this.drop(z, 'full'); this.drop(z, 'lod'); } }
}
Object.assign(Towns.prototype, Houses, Furniture, Streets, Zones);
