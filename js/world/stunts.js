// Jump ramps on the roads, big kickers by the river, floating ramps at sea and the river bridges.
import * as THREE from 'three';
import { material, depthMaterial } from '../core/materials.js';
import { A } from '../core/assets.js';
import { ROADS, BRIDGES } from './island.js';

const lin = (h) => new THREE.Color(h).toArray();
const YEL = lin('#e0a21c'), BLK = lin('#1d2024'), WOOD = lin('#8a6a48'), DARK = lin('#5b4431'), STEEL = lin('#7d848c'), RED = lin('#b5332a'), WHITE = lin('#d9d6cc');

class Shape { // coloured quads in the look the props use
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  quad(a, b, c, d, col, rough = 0.7, metal = false, ao = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const q of [a, b, c, a, c, d]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(0.02, ao); this.c.push(...col, metal ? 0.5 + rough * 0.49 : rough * 0.49); }
  }
  box(x0, y0, z0, x1, y1, z1, col, T, rough, metal) { // T places a local point in the world
    const P = (x, y, z) => T(x, y, z), a = P(x0, y0, z0), b = P(x1, y0, z0), c = P(x1, y0, z1), d = P(x0, y0, z1), e = P(x0, y1, z0), f = P(x1, y1, z0), g = P(x1, y1, z1), h = P(x0, y1, z1);
    this.quad(e, h, g, f, col, rough, metal); this.quad(a, b, c, d, col, rough, metal, 0.5); this.quad(d, c, g, h, col, rough, metal, 0.85); this.quad(b, a, e, f, col, rough, metal, 0.85); this.quad(c, b, f, g, col, rough, metal, 0.85); this.quad(a, d, h, e, col, rough, metal, 0.85);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('acol', new THREE.Float32BufferAttribute(this.c, 4)); return g; }
}

export class Stunts {
  constructor(gfx, land, world) {
    this.gfx = gfx; this.land = land; this.world = world; this.list = [];
    const s = (this.s = new Shape());
    for (const r of ROADS) if (r.kind === 'asphalt') {
      const P = r.path, n = P.length, at = (k, back) => { const i = Math.max(1, Math.min(n - 2, Math.round(k * (n - 1)))), a = P[i - 1], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, d = back ? -1 : 1, fx = ((b[0] - a[0]) / l) * d, fz = ((b[2] - a[2]) / l) * d; this.ramp(P[i][0] - fz * 2.3, P[i][2] + fx * 2.3, fx, fz, 3.7, 7.5, 2.1); };
      let len = 0;
      for (let i = 1; i < n; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]);
      if (len > 45) at(0.3, false);
      if (len > 70) at(0.7, true);
    }
    // over the river, over the edge of the hills, and out at sea
    for (const [x, z, yaw, w, l, h, sea] of [[-212, -52, 0, 7, 12, 3.8], [-212, -110, Math.PI, 7, 12, 3.8], [55, 100, 2.4, 6, 10, 3], [-60, 60, 0.6, 6, 10, 3], [120, 105, -0.5, 6, 10, 3], [70, -75, 2.2, 6, 10, 3], [-150, 105, -2.2, 6, 10, 3], [314, 30, 0, 6, 9, 2.4, 1], [-20, 292, 1.57, 6, 9, 2.4, 1], [-205, -81, 1.45, 5, 8, 1.9, 1], [-290, -20, 0.2, 6, 9, 2.4, 1]]) this.ramp(x, z, -Math.sin(yaw), -Math.cos(yaw), w, l, h, sea);
    for (const b of BRIDGES) this.bridge(b);
    const mat = material('prop', { MERGED: 1 }, { uNoise: { value: A.tex.noise } }, { side: THREE.DoubleSide }), g = s.geo();
    this.mesh = new THREE.Mesh(g, mat); this.twin = new THREE.Mesh(g, depthMaterial('prop', { MERGED: 1 }, {}, { side: THREE.DoubleSide }));
    for (const [m, sc] of [[this.mesh, gfx.scene], [this.twin, gfx.shadow]]) { m.matrixAutoUpdate = false; m.frustumCulled = false; sc.add(m); }
  }

  // fx, fz: the way it throws you. The run-up is a curve that ends steep.
  ramp(x, z, fx, fz, w, l, h, sea = 0) {
    const L = this.land, s = this.s, sx = -fz, sz = fx, x0 = x - (fx * l) / 2, z0 = z - (fz * l) / 2, base = sea ? -0.35 : Math.max(L.heightAt(x0, z0), L.heightAt(x0 + sx * w * 0.4, z0 + sz * w * 0.4), L.heightAt(x0 - sx * w * 0.4, z0 - sz * w * 0.4)) - 0.03;
    if (!sea && L.heightAt(x, z) < 0.8) return;
    const up = (t) => h * t ** 1.55, T = (v, y, u) => [x0 + sx * v + fx * u, base + y, z0 + sz * v + fz * u], N = 10, hw = w / 2;
    const low = (v, u) => (sea ? -0.5 : Math.min(-0.2, L.heightAt(x0 + sx * v + fx * u, z0 + sz * v + fz * u) - base - 0.3));
    for (let i = 0; i < N; i++) { // boards, with an arrow painted up the middle
      const a = i / N, b = (i + 1) / N, u0 = a * l + 0.015, u1 = b * l - 0.015, y0 = up(a), y1 = up(b);
      const strips = i % 3 === 1 ? [[-hw, -hw * 0.5, BLK], [-hw * 0.5, 0, YEL], [0, hw * 0.5, YEL], [hw * 0.5, hw, BLK]] : [[-hw, -hw * 0.82, YEL], [-hw * 0.82, hw * 0.82, i % 2 ? WOOD : WOOD.map((c) => c * 0.86)], [hw * 0.82, hw, YEL]];
      for (const [v0, v1, c] of strips) { s.quad(T(v0, y0, u0), T(v0, y1, u1), T(v1, y1, u1), T(v1, y0, u0), c, 0.75); s.quad(T(v1, y0 - 0.12, u0), T(v1, y1 - 0.12, u1), T(v0, y1 - 0.12, u1), T(v0, y0 - 0.12, u0), DARK, 0.9, false, 0.45); }
      for (const v of [-hw, hw]) { const g = v < 0 ? 1 : -1, c = i % 2 ? BLK : YEL; s.quad(T(v, y0 + 0.05, u0), T(v, Math.max(low(v, u0), y0 - 0.42), u0), T(v, Math.max(low(v, u1), y1 - 0.42), u1), T(v, y1 + 0.05, u1), g > 0 ? c : c, 0.6); }
      if (i > 2 && i % 2) for (const v of [-hw + 0.2, hw - 0.2]) { const y = up(a) - 0.1, b0 = low(v, a * l); s.box(v - 0.07, b0, a * l - 0.07, v + 0.07, y, a * l + 0.07, STEEL, T, 0.45, true); }
    }
    s.quad(T(-hw, h, l), T(-hw, h - 0.5, l), T(hw, h - 0.5, l), T(hw, h, l), RED, 0.6);
    for (const v of [-hw + 0.2, hw - 0.2]) s.box(v - 0.09, low(v, l - 0.2), l - 0.35, v + 0.09, h - 0.1, l - 0.17, STEEL, T, 0.45, true);
    s.box(-hw + 0.2, h * 0.38, l - 0.3, hw - 0.2, h * 0.38 + 0.12, l - 0.2, STEEL, T, 0.45, true);
    if (sea) for (const v of [-hw + 0.3, hw - 0.3]) s.box(v - 0.45, -0.2, 0.6, v + 0.45, 0.4, l + 0.5, WHITE, T, 0.5);
    const c = [T(-hw, 0, 0), T(hw, 0, 0), T(-hw, 0, l), T(hw, 0, l)], X = c.map((q) => q[0]), Z = c.map((q) => q[2]);
    const fn = (px, pz) => { const dx = px - x0, dz = pz - z0, u = dx * fx + dz * fz, v = dx * sx + dz * sz; return u < 0 || u > l || v < -hw || v > hw ? -99 : base + up(u / l); };
    const o = { type: 'fixed', mat: 'wood', ramp: 1 };
    this.world.surface(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), base - 1, base + h, fn, 0.5, o);
    this.list.push({ x, z, fx, fz, sea, h });
  }

  bridge(b) {
    const s = this.s, w = 4, y = b.lv * 3.8 + 0.06, n = 12, L = b.z1 - b.z0, arch = (t) => Math.sin(t * Math.PI) * 1.1, T = (px, py, pz) => [b.x + px, y + py, b.z0 + pz];
    for (let i = 0; i < n * 4; i++) { const a = i / (n * 4), c = (i + 1) / (n * 4), k = 0.82 + ((i * 7) % 5) * 0.07, col = WOOD.map((q) => q * k), h0 = arch(a), h1 = arch(c), z0 = a * L + 0.02, z1 = c * L - 0.02; s.quad(T(-w, h0, z0), T(-w, h1, z1), T(w, h1, z1), T(w, h0, z0), col, 0.85); s.quad(T(w, h0 - 0.2, z0), T(w, h1 - 0.2, z1), T(-w, h1 - 0.2, z1), T(-w, h0 - 0.2, z0), DARK, 0.9, false, 0.4); for (const v of [-w, w]) s.quad(T(v, h0, z0), T(v, h0 - 0.4, z0), T(v, h1 - 0.4, z1), T(v, h1, z1), DARK, 0.8); }
    for (let i = 0; i <= n; i++) for (const v of [-w + 0.12, w - 0.12]) { const t = i / n, h = arch(t), z = t * L; s.box(v - 0.1, h, z - 0.1, v + 0.1, h + 1.15, z + 0.1, DARK, T, 0.8); if (i < n) { const h2 = arch((i + 1) / n), z2 = ((i + 1) / n) * L; for (const e of [0.55, 1.05]) { s.quad(T(v - 0.05, h + e, z), T(v - 0.05, h2 + e, z2), T(v - 0.05, h2 + e + 0.12, z2), T(v - 0.05, h + e + 0.12, z), WOOD, 0.8); s.quad(T(v + 0.05, h + e, z), T(v + 0.05, h + e + 0.12, z), T(v + 0.05, h2 + e + 0.12, z2), T(v + 0.05, h2 + e, z2), WOOD, 0.8); s.quad(T(v - 0.05, h + e + 0.12, z), T(v - 0.05, h2 + e + 0.12, z2), T(v + 0.05, h2 + e + 0.12, z2), T(v + 0.05, h + e + 0.12, z), WOOD, 0.8); } } if (i % 3 === 0 && i && i < n) s.box(v - 0.22, -9, z - 0.22, v + 0.22, h - 0.2, z + 0.22, DARK, T, 0.85); }
    this.world.surface(b.x - w, b.z0, b.x + w, b.z1, y - 1, y + 1.2, (x, z) => y + arch((z - b.z0) / L), 0.4, { type: 'fixed', mat: 'wood' });
    for (const v of [-w, w]) this.world.box(b.x + v - 0.1, y, b.z0 + 1, b.x + v + 0.1, y + 2.2, b.z1 - 1, { type: 'fixed', mat: 'wood', v: 'rail' });
  }

  dispose() { this.mesh.parent?.remove(this.mesh); this.twin.parent?.remove(this.twin); this.mesh.geometry.dispose(); }
}
