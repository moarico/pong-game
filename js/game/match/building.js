// Placing, editing and drawing the walls, floors, ramps and roofs players build.
import * as THREE from 'three';
import { MATS, LVL as L, TILE as T, BUILD } from '../../config.js';
import { A } from '../../core/assets.js';
import { material, depthMaterial } from '../../core/materials.js';
import { Pool } from '../../core/pool.js';
import { Geo, wallGeo, WZ, floorGeo, rampGeo, DIRS, WX, FLOOR, RAMP, ROOF, keyOf } from '../../world/kit.js';
import { clamp, smoothstep } from '../../core/util.js';

export const Building = {
  // ---------- building ----------
  buildPools() {
    const U = { uTA: { value: A.tex.a }, uTN: { value: A.tex.n } }, mat = material('build', { TINT: 1, GROW: 1 }, U), dep = depthMaterial('build', { GROW: 1 }), gm = material('build', { TINT: 1, GHOST: 1 }, U, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.own = []; this.bp = {}; this.gp = {};
    const S = { wood: { out: [4, [0.95, 0.62, 0.34]], in: [4, [0.95, 0.62, 0.34]], trim: [0.62, 0.38, 0.20], fl: [4, [0.95, 0.62, 0.34]] }, stone: { out: [2, [0.80, 0.74, 0.68]], in: [2, [0.80, 0.74, 0.68]], trim: [0.55, 0.53, 0.50], fl: [6, [0.80, 0.77, 0.72]] }, metal: { out: [9, [0.70, 0.78, 0.86]], in: [9, [0.70, 0.78, 0.86]], trim: [0.38, 0.43, 0.50], fl: [9, [0.70, 0.78, 0.86]] } };
    for (const m of MATS) {
      const st = S[m], mk = (n, fn) => { const g = new Geo(); fn(g); for (let i = 3; i < g.c.length; i += 4) g.c[i] = Math.max(g.c[i], 0.85); const e = g.build(); this.bp[m + n] = new Pool(this.gfx, e, mat, dep, 8, { tint: true }); if (m === 'wood') { this.gp[n] = new THREE.Mesh(e.clone(), gm); const c = e.attributes.position.count, w = new Float32Array(c * 4); this.gp[n].geometry.setAttribute('iA', new THREE.BufferAttribute(w, 4)); this.gp[n].geometry.setAttribute('iB', new THREE.BufferAttribute(new Float32Array(c * 4), 4)); this.gp[n].visible = false; this.gp[n].matrixAutoUpdate = false; this.gp[n].frustumCulled = false; this.gfx.over.add(this.gp[n]); } };
      const beams = (g) => { g.b = 1; for (const [a, b] of [[0, 0.22], [4.78, 5]]) g.box(a, 0, -0.17, b, L, 0.17, 4, st.trim, 1, 'b'); g.box(0, 0, -0.16, 5, 0.2, 0.16, 4, st.trim); g.box(0, L - 0.2, -0.16, 5, L, 0.16, 4, st.trim); };
      for (const v of ['wall', 'win', 'door']) mk(v, (g) => { wallGeo(g, WZ, 0, 0, 0, v, { ...st, door: st.trim }, 1, { plain: 1 }); beams(g); });
      mk('floor', (g) => { floorGeo(g, 0, 0, 0, st.fl, st.fl, { out: 1, edgeLook: [4, st.trim] }); g.b = 1; for (const x of [0.4, 2.5, 4.6]) g.box(x - 0.1, -0.26, 0.05, x + 0.1, -0.1, 4.95, 4, st.trim, 0.8); });
      mk('ramp', (g) => { rampGeo(g, 0, 0, 0, 0, st.fl, { out: 1 }); });
      mk('roof', (g) => { const y = 0.08, c = [2.5, y + 2.0, 2.5], k = [[0, y, 0], [5, y, 0], [5, y, 5], [0, y, 5]], nr = [[0, 0.78, -0.62], [0.62, 0.78, 0], [0, 0.78, 0.62], [-0.62, 0.78, 0]]; g.b = 1; for (let i = 0; i < 4; i++) { const a = k[i], b = k[(i + 1) % 4], d = (v) => [v[0], v[1] - 0.16, v[2]]; g.quad(b, a, c, c, nr[i], st.fl[0], st.fl[1], 1); g.quad(d(a), d(b), d(c), d(c), nr[i].map((v) => -v), st.fl[0], st.fl[1], 0.6); } });
    }
  },

  // where a piece would go for someone looking along yaw/pitch
  spotFor(a, sel, yaw, pitch) {
    const p = a.pos, f = [-Math.sin(yaw), -Math.cos(yaw)], dir = Math.abs(f[0]) > Math.abs(f[1]) ? (f[0] > 0 ? 1 : 3) : f[1] > 0 ? 2 : 0, D = DIRS[dir], i = Math.floor(p.x / T), k = Math.floor(p.z / T), base = Math.floor((p.y + 0.75) / L), out = [], P = this.pieces, fr = (p.y + 0.75) / L - base;
    const ls = fr > 0.6 ? [base + 1, base] : [base, base + 1];
    if (sel === 'wall') { const at = (a1, b1, l) => { out.push(dir === 0 ? [WZ, a1, b1, l] : dir === 2 ? [WZ, a1, b1 + 1, l] : dir === 1 ? [WX, a1 + 1, b1, l] : [WX, a1, b1, l]); }, near = (p.x - (i * T + 2.5)) * D[0] + (p.z - (k * T + 2.5)) * D[1]; const c = near > 2.05 ? 1 : 0; if (pitch > 0.42) at(i + D[0] * c, k + D[1] * c, base + 1); for (const l of ls) at(i + D[0] * c, k + D[1] * c, l); at(i + D[0] * (c + 1), k + D[1] * (c + 1), base); at(i + D[0] * c, k + D[1] * c, base + 1); }
    if (sel === 'floor') { if (pitch > 0.35) out.push([FLOOR, i, k, base + 1]); if (pitch < -0.75) out.push([FLOOR, i, k, base]); out.push([FLOOR, i + D[0], k + D[1], base], [FLOOR, i, k, base], [FLOOR, i + D[0], k + D[1], base + 1], [FLOOR, i, k, base + 1]); }
    if (sel === 'ramp') { const on = P.get(RAMP, i, k, base) || P.get(RAMP, i, k, base - 1); if (on && on.dir === dir) out.push([RAMP, i + D[0], k + D[1], on.l + 1]); const n = (p.x - (i * T + 2.5)) * D[0] + (p.z - (k * T + 2.5)) * D[1]; if (n < -0.9 && !on) for (const l of ls) out.push([RAMP, i, k, l]); for (const l of ls) out.push([RAMP, i + D[0], k + D[1], l]); }
    if (sel === 'roof') { if (pitch < -0.6) out.push([ROOF, i, k, base]); out.push([ROOF, i + D[0], k + D[1], pitch > 0.2 ? base + 1 : base], [ROOF, i, k, base + 1], [ROOF, i + D[0], k + D[1], base + 1]); }
    for (const [t, x, z, l] of out) if (this.canPlace(t, x, z, l, dir)) return { t, i: x, k: z, l, dir };
    return null;
  },

  canPlace(t, i, k, l, dir) {
    const P = this.pieces;
    if (P.map.has(keyOf(t, i, k, l)) || Math.abs(i) > 68 || Math.abs(k) > 68 || l > 24) return false;
    if ((t === RAMP && P.get(ROOF, i, k, l)) || (t === ROOF && P.get(RAMP, i, k, l))) return false;
    const p = { t, i, k, l, dir };
    if (t !== FLOOR || true) { const h = this.land.heightAt(i * T + (t === WX ? 0 : 2.5), k * T + (t === WZ ? 0 : 2.5)); if (h > (l + (t === FLOOR ? 0.1 : 0.8)) * L) return false; }
    if (P.isGrounded(p)) return true;
    return P.lines(p).some((e) => { const s = P.edges.get(e); return s && s.size; });
  },

  place(a, s) {
    let m = a.mat;
    if (a.mats[m] < BUILD.cost) m = MATS.find((q) => a.mats[q] >= BUILD.cost);
    if (!m) { if (a === this.me) { this.app.audio.play('deny', null, 0.4); this.hud.note('Not enough materials'); } return false; }
    a.mat = m; a.mats[m] -= BUILD.cost;
    const y = s.l * L + 0.08, cx = s.i * T + 2.5, cz = s.k * T + 2.5, o = { t: s.t, i: s.i, k: s.k, l: s.l, dir: s.dir, v: s.t === WX || s.t === WZ ? 'wall' : null, mat: m, own: a, max: BUILD.hp[m], hp: BUILD.hp[m] * BUILD.start, grow: 0 };
    if (s.t === ROOF) { o.h = (x, z) => y + 2.0 * (1 - Math.max(Math.abs(x - cx), Math.abs(z - cz)) / 2.5); o.y0 = y - 0.2; o.y1 = y + 2.1; }
    this.pieces.add(o);
    this.own.push(o);
    // whatever stands in the way gives in
    const C = o.cols[0];
    this.world.query(C.minx, C.minz, C.maxx, C.maxz, (c) => { const q = c.owner; if (q?.type === 'prop' && c.maxy > C.miny + 0.3 && c.miny < C.maxy) setTimeout(() => this.propGone(q)); });
    // nobody gets buried by a new floor or ramp
    for (const b of this.actors) if (b.alive && b.mode === 'ground' && b.pos.x > C.minx - 0.2 && b.pos.x < C.maxx + 0.2 && b.pos.z > C.minz - 0.2 && b.pos.z < C.maxz + 0.2 && s.t !== WX && s.t !== WZ) { const h = s.t === FLOOR ? y : o.cols[0].h(clamp(b.pos.x, C.minx, C.maxx), clamp(b.pos.z, C.minz, C.maxz)); if (b.pos.y < h && b.pos.y > h - 1.4) b.pos.y = h + 0.02; }
    this.app.audio.play(m === 'wood' ? 'bwood' : m === 'metal' ? 'bmetal' : 'bstone', a === this.me ? null : { x: cx, y, z: cz }, 0.6);
    if (a === this.me) this.stats.built++;
    return true;
  },

  placeAt(a, sel, yaw, pitch) { const s = this.spotFor(a, sel, yaw, pitch); return s ? this.place(a, s) : false; },

  // cycles a wall you built: solid, door, window
  edit(a) {
    const { o, d } = this.aimRay(a), w = this.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 7, null), p = w?.collider?.owner;
    if (p?.type !== 'piece' || !p.own || (p.t !== WX && p.t !== WZ)) { this.hud.note('Look at a wall you built to edit it'); return; }
    p.v = p.v === 'wall' ? 'door' : p.v === 'door' ? 'win' : 'wall';
    this.pieces.recollide(p); this.app.audio.play('click', null, 0.6);
  },

  drawBuilds() {
    const fr = this.gfx.frustum, sf = this.gfx.sf, s = (this._s ||= new THREE.Sphere()), m = (this._bm ||= new THREE.Matrix4()), r = (this._br ||= new THREE.Matrix4());
    for (const k in this.bp) this.bp[k].begin();
    s.radius = 3.6;
    const put = (p) => { if (p.t === WX) m.makeRotationY(-Math.PI / 2).setPosition(p.i * T, p.l * L, p.k * T); else if (p.t === WZ) m.makeTranslation(p.i * T, p.l * L, p.k * T); else if (p.t === RAMP) { m.makeTranslation(p.i * T + 2.5, p.l * L, p.k * T + 2.5).multiply(r.makeRotationY(-p.dir * Math.PI / 2)).multiply(r.makeTranslation(-2.5, 0, -2.5)); } else m.makeTranslation(p.i * T, p.l * L, p.k * T); return p.t === RAMP ? 'ramp' : p.t === FLOOR ? 'floor' : p.t === ROOF ? 'roof' : p.v; };
    for (const p of this.own) {
      s.center.set(p.i * T + 2.5, p.l * L + 1.9, p.k * T + 2.5);
      if (!fr.intersectsSphere(s) && !sf.intersectsSphere(s)) continue;
      const n = put(p);
      this.bp[p.mat + n].add(m, [1, 1, 1, 1], [p.grow < 1 ? smoothstep(0, 0.45, p.grow) * 0.999 : 1, p.l * L - 0.3, L + 0.6, clamp(1 - p.hp / p.max - (p.grow < 1 ? 0.6 : 0), 0, 1)]);
    }
    for (const k in this.bp) this.bp[k].end();
    for (const k in this.gp) this.gp[k].visible = false;
    const a = this.me;
    this.ghost = null;
    if (a.building && a.alive && a.mode === 'ground') {
      const g = (this.ghost = this.spotFor(a, a.sel, this.camS.yaw, this.camS.pitch));
      if (g) { const n = put({ ...g, v: 'wall' }), q = this.gp[n], c = a.mats.wood + a.mats.stone + a.mats.metal >= BUILD.cost ? [0.35, 1.1, 2.2, 1] : [2.4, 0.3, 0.2, 1]; q.visible = true; q.matrixWorld.copy(m); const at = q.geometry.attributes.iA; if (at.array[0] !== Math.fround(c[0])) { for (let i = 0; i < at.count; i++) at.array.set(c, i * 4); at.needsUpdate = true; } }
    }
  },
};
