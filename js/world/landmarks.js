// The big things you can see from across the island: the theme park, ship and cranes, lighthouse, wind turbines, airship,
// tower tops, the rift crystal, the waterfall and the launch pads.
import * as THREE from 'three';
import { makeRng, smoothstep } from '../core/util.js';
import { A } from '../core/assets.js';
import { material, depthMaterial } from '../core/materials.js';
import { Pool } from '../core/pool.js';
import { M4, mul, mv, rz, NEON, ry, rx } from './landmarks/palette.js';
import { RIFT } from './island.js';
import { Park } from './landmarks/park.js';
import { Coast } from './landmarks/coast.js';
import { Sights } from './landmarks/sights.js';

export class Landmarks {
  constructor(gfx, land, world, towns) {
    this.gfx = gfx; this.land = land; this.world = world; this.towns = towns; this.roots = []; this.pools = []; this.pads = []; this.t = 0; this.rng = makeRng(41);
    const U = { uNoise: { value: A.tex.noise } };
    this.mat = material('prop', { MERGED: 1, VIVID: 1, PRIM: '.2' }, U, { side: THREE.DoubleSide }); this.dep = depthMaterial('prop', { MERGED: 1 }, {}, { side: THREE.DoubleSide });
    this.mov = material('prop', { VIVID: 1, PRIM: '.2' }, U, { side: THREE.DoubleSide }); this.movD = depthMaterial('prop', {}, {}, { side: THREE.DoubleSide });
    this.park(); this.harbour(); this.lighthouse(); this.turbines(); this.airship(); this.tops(); this.rift(); this.falls(); this.fountain(); this.castle(); this.launchers();
    this.update(0);
  }

  // ---------- helpers ----------
  h(x, z) { return this.land.heightAt(x, z); }
  solid(s) { const g = s.geo(), a = new THREE.Mesh(g, this.mat), b = new THREE.Mesh(g, this.dep); for (const [m, sc] of [[a, this.gfx.scene], [b, this.gfx.shadow]]) { m.matrixAutoUpdate = false; sc.add(m); this.roots.push(m); } return a; }
  pool(s, n = 1, cast = true) { const g = s.geo(), p = new Pool(this.gfx, g, this.mov, cast ? this.movD : null, n, { tint: true }); p.R = g.boundingSphere; this.pools.push(p); return p; }
  shine(g, mat) { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; this.gfx.over.add(m); this.roots.push(m); return m; }
  block(x0, y0, z0, x1, y1, z1, mat = 'metal') { this.world.box(x0, y0, z0, x1, y1, z1, { type: 'fixed', mat }); }
  keep(x0, z0, x1, z1) { this.towns.avoid.push({ x0, z0, x1, z1 }); }
  chest(x, y, z, rot = 0) { this.towns.chests.push({ x, y, z, rot }); }

  launch(a) { for (const p of this.pads) { const dx = a.pos.x - p.x, dz = a.pos.z - p.z; if (dx * dx + dz * dz < 2.2 && Math.abs(a.pos.y - p.y) < 1) return p; } return null; }

  update(dt, cam, fx) {
    const t = (this.t += dt), I = M4(), seen = (x, y, z, r) => !cam || (this._s ||= new THREE.Sphere(new THREE.Vector3(), 1)) && (this._s.center.set(x, y, z), this._s.radius = r, this.gfx.frustum.intersectsSphere(this._s) || this.gfx.sf.intersectsSphere(this._s));
    for (const p of this.pools) p.begin();
    const W = this.wheel, wa = t * 0.13; if (seen(W.x, W.y, W.z, 22)) { this.pw.add(mul(mv(W.x, W.y, W.z), rz(wa))); for (let k = 0; k < 16; k++) { const a = wa + (k / 16) * 6.28318, c = NEON[k % 5]; this.pc.add(mul(mv(W.x + Math.cos(a) * W.R, W.y + Math.sin(a) * W.R, W.z), rz(Math.sin(t * 1.1 + k) * 0.05)), [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 1]); } }
    const K = this.track, f = K.F[Math.floor((this.run / K.len) * K.N) % K.N]; let v = Math.sqrt(Math.max(9, 2 * 9.8 * (K.top - f.p.y) * 0.62)); if (f.p.x < -20 && f.p.x > -100 && f.p.z < 221) v = f.p.x > -56 ? 5 : 6.5; this.tv = (this.tv ?? v) + (v - (this.tv ?? v)) * Math.min(1, dt * 1.6); this.run = (this.run + this.tv * dt) % K.len;
    if (seen(-55, 15, 234, 62)) for (let k = 0; k < 7; k++) { const u = (((this.run - k * 2.25) / K.len) * K.N + K.N * 2) % K.N, i = Math.floor(u), q = K.F[i], n = K.F[(i + 1) % K.N], p = q.p.clone().lerp(n.p, u - i); I.makeBasis(q.r.clone().negate(), q.u, q.d).setPosition(p); this.ptr.add(I, k ? [0.05, 0.30, 0.85, 1] : [0.95, 0.42, 0.02, 1]); }
    if (seen(-50, 12, 232, 34)) { const c = this.car0, D = this.drop0; for (let k = 0; k < 12; k++) { const a = -t * 0.45 + k * 0.5236, R = k % 2 ? 4.7 : 3.1, q = [0.95, 0.9, 0.84, 1], w = [[0.95, 0.9, 0.84, 1], [0.12, 0.1, 0.1, 1], [0.55, 0.27, 0.12, 1], [0.95, 0.65, 0.1, 1]][k % 4]; void q; this.ph2.add(mul(mv(c.x + Math.cos(a) * R, c.y + 1.45 + Math.sin(t * 1.9 + k * 1.7) * 0.28, c.z + Math.sin(a) * R), ry(-a + Math.PI)), w); }
      const u = (t * 0.075) % 1, h = u < 0.55 ? smoothstep(0, 0.55, u) : u < 0.68 ? 1 : u < 0.78 ? 1 - ((u - 0.68) / 0.1) ** 2 * 0.93 : 0.07 * (1 - smoothstep(0.78, 0.95, u)); this.pdr.add(mv(D.x, D.y + 0.6 + h * (D.H - 4), D.z)); }
    for (const w of this.wind) if (seen(w.x, w.y, w.z, 14)) this.pb.add(mul(mv(w.x, w.y, w.z), rz(w.a + t * w.v)));
    const aa = t * 0.035 + 2; this.pair.add(mul(mv(10 + Math.cos(aa) * 118, 84 + Math.sin(t * 0.3) * 1.5, Math.sin(aa) * 118), ry(-aa), rx(Math.sin(t * 0.4) * 0.02)));
    const gy = this.gemY + Math.sin(t * 0.7) * 0.8; this.pg.add(mul(mv(RIFT.x, gy, RIFT.z), ry(t * 0.18), rz(0.12))); for (let k = 0; k < 14; k++) { const a = k * 0.4488 * 2 + t * (0.10 + (k % 3) * 0.03), R = 8 + (k % 5) * 2.6; this.pr.add(mul(mv(RIFT.x + Math.cos(a) * R, gy - 5 + ((k * 7) % 11) + Math.sin(t * 0.9 + k) * 0.6, RIFT.z + Math.sin(a) * R), ry(t * 0.3 + k), rx(k), M4().makeScale(0.5 + (k % 4) * 0.28, 0.5 + (k % 4) * 0.28, 0.5 + (k % 4) * 0.28))); }
    for (const p of this.pools) p.end();
    this.beam.matrix.copy(mul(mv(this.light.x, this.light.y, this.light.z), ry(t * 0.55), rz(-0.06))); this.beam.matrixWorld.copy(this.beam.matrix);
    if (!fx || !cam) return; const c = cam.position;
    fx.quad(RIFT.x, gy, RIFT.z, 26 + Math.sin(t * 2) * 1.5, 0, 0.5, 0.2, 1.5, 0.30);
    for (const p of this.pads) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d > 130) continue; for (let k = 0; k < 5; k++) { const q = (t * 0.7 + k / 5) % 1, a = k * 2.4 + t * 2.5; fx.quad(p.x + Math.cos(a) * 1.0 * (1 - q * 0.4), p.y + 0.3 + q * 5, p.z + Math.sin(a) * 1.0 * (1 - q * 0.4), 0.22 * (1 - q * 0.5), 0, 0.4, 2.2, 4, (1 - q) * 0.8); } fx.quad(p.x, p.y + 0.6, p.z, 2.6, 0, 0.1, 0.7, 1.2, 0.35); }
    if (this.fo && Math.hypot(this.fo.x - c.x, this.fo.z - c.z) < 90) for (let q = 0; q < 2; q++) if (Math.random() < dt * 45) { const a = Math.random() * 6.28, f = this.fo, o = q ? 1.7 : 0.8; fx.add({ x: f.x + Math.cos(a) * o, y: f.y + (q ? 2.2 : 3.5), z: f.z + Math.sin(a) * o, vx: Math.cos(a) * 1.2, vy: q ? 1.2 : 2.2, vz: Math.sin(a) * 1.2, g: 9, drag: 0, life: 0.85, size: 0.11, grow: 0.12, sh: 2, c: [1.0, 1.12, 1.2], a: 0.5 }); }
    if (this.splash && Math.hypot(this.splash[0] - c.x, this.splash[2] - c.z) < 190 && Math.random() < dt * 26) { const a = Math.random() * 6.28, r = Math.random() * 3.4; fx.add({ x: this.splash[0] + Math.cos(a) * r, y: 0.5 + Math.random(), z: this.splash[2] + Math.sin(a) * r, vx: Math.cos(a) * 1.6, vy: 1.4 + Math.random() * 1.6, vz: Math.sin(a) * 1.6, g: 0.4, drag: 0.8, life: 1.7, size: 1.1, grow: 1.6, sh: 2, c: [0.95, 1.0, 1.05], a: 0.22 }); }
  }

  dispose() { for (const m of this.roots) { m.parent?.remove(m); m.geometry.dispose(); } for (const p of this.pools) { p.mesh?.parent?.remove(p.mesh); p.twin?.parent?.remove(p.twin); p.geo.dispose(); } }
}
Object.assign(Landmarks.prototype, Park, Coast, Sights);
