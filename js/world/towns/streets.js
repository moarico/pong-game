// Street furniture, parked cars, yards and castle walls.
import { TILE as T, LVL as L } from '../../config.js';
import { TINTS } from './furniture.js';
import { shuffle } from '../../core/util.js';
import { STYLES } from '../plans.js';
import { Building, FLOOR, floorGeo, WZ, wallGeo, WX } from '../kit.js';


export const Streets = {
  // paint and clear the ground before the land mesh is made
  ground() {
    for (const b of this.jobs) {
      const [w, d] = this.size(b), r = { x0: b[1], z0: b[2], x1: b[1] + w * T, z1: b[2] + d * T };
      this.marks.push({ ...r, c: null, ao: 0.45, soft: 1.8, grass: 0 });
      this.avoid.push({ x0: r.x0 - 1, z0: r.z0 - 1, x1: r.x1 + 1, z1: r.z1 + 1 });
    }
    for (const [p, l] of this.layouts) {
      for (const r of l.walk || []) { this.marks.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], c: [168, 162, 154], soft: l.greens || l.fair ? 0.4 : 3, grass: 0 }); this.paves.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], y: p.y - 0.045, kind: 'walk' }); this.avoid.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] }); }
      if (l.pumps) { const [px, pz] = l.pumps, r = [px - 5, pz - 4, px + 25, pz + 17]; this.marks.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], c: [120, 116, 110], soft: 2, grass: 0 }); this.paves.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], y: p.y - 0.045, kind: 'walk', c: [0.42, 0.41, 0.39] }); this.avoid.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] }); }
      for (const r of l.roads || []) { this.marks.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], c: [168, 140, 100], soft: 1.5, grass: 0 }); this.paves.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], y: p.y, kind: 'road', dir: r[4] }); this.avoid.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] }); }
      for (const r of l.dirt || []) { this.marks.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], c: [178, 138, 88], soft: 1.6, rough: 0.8, grass: 0, dirt: 1, a: 0.9 }); this.avoid.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] }); }
      for (const r of l.fields || []) { this.marks.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], c: [222, 178, 74], soft: 1, rows: 'z', den: 1 }); this.avoid.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] }); }
      for (const r of l.cargo || []) { this.marks.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], c: [150, 148, 144], soft: 2, rough: 1, grass: 0, a: 0.85 }); this.avoid.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] }); }
      if (l.pumps) this.avoid.push({ x0: l.pumps[0] - 2, z0: l.pumps[1] - 1, x1: l.pumps[0] + 22, z1: l.pumps[1] + 14 });
      if (l.wall) this.marks.push({ x0: l.wall[0], z0: l.wall[1], x1: l.wall[2], z1: l.wall[3], c: [156, 160, 96], soft: 2, a: 0.5 });
    }
  },

  // open-air things
  street(p, l) {
    const rng = this.rng, y = p.y, zs = new Map(), z40 = (x, z) => { const k = `${Math.floor(x / 45)},${Math.floor(z / 45)}`; if (!zs.has(k)) zs.set(k, this.zone((Math.floor(x / 45) + 0.5) * 45, y + 2, (Math.floor(z / 45) + 0.5) * 45, 34, false)); return zs.get(k); };
    const free = (x, z, m) => !this.sites.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + m) && !this.jobs.some((b) => { const [w, d] = this.size(b); return x > b[1] - m && x < b[1] + w * T + m && z > b[2] - m && z < b[2] + d * T + m; });
    const put = (n, x, z, rot = 0, o = {}) => (o.force || free(x, z, 0.7)) && this.prop(z40(x, z), n, x, this.land.heightAt(x, z), z, rot, { a: rng.pick(TINTS), b: rng.pick(TINTS), ...o });
    const Q = Math.PI / 2;
    for (const r of l.roads || []) {
      const ax = r[4] === 'x', len = ax ? r[2] - r[0] : r[3] - r[1], at = (f, s) => (ax ? [r[0] + f, s < 0 ? r[1] - 0.9 : r[3] + 0.9] : [s < 0 ? r[0] - 0.9 : r[2] + 0.9, r[1] + f]);
      const cross = (x, z) => l.roads.some((q) => q !== r && x > q[0] - 1 && x < q[2] + 1 && z > q[1] - 1 && z < q[3] + 1);
      for (let f = 8; f < len; f += 22) { const s = (f / 22) & 1 ? 1 : -1, [x, z] = at(f, s); if (!cross(x, z)) put('lightpole', x, z, ax ? (s < 0 ? Math.PI : 0) : s < 0 ? -Q : Q); }
      for (let f = 5; f < len; f += 9) { const s = rng() < 0.5 ? 1 : -1, [x, z] = at(f, s); if (cross(x, z)) continue; if (rng() < 0.5) put(rng.pick(l.walk ? ['trash', 'hydrant', 'bench', 'planter', 'dumpster', 'planter', 'utilbox', 'trashbag'] : ['mailbox', 'trash', 'hydrant', 'bench']), x + (ax ? 0 : s * 0.5), z + (ax ? s * 0.5 : 0), ax ? (s < 0 ? 0 : Math.PI) : s < 0 ? -Q : Q); }
      for (let f = 14; f < len - 6; f += 17) { // parked cars; every one can be driven
        const s = rng() < 0.5 ? 1 : -1, w = (ax ? r[3] - r[1] : r[2] - r[0]) / 2 - 1.6, x = ax ? r[0] + f : (r[0] + r[2]) / 2 + s * w, z = ax ? (r[1] + r[3]) / 2 + s * w : r[1] + f, rot = (ax ? Q : 0) + (s > 0 ? Math.PI : 0);
        if (cross(x, z) || rng() < 0.3) continue;
        this.carSpots.push({ x, z, yaw: rot });
      }
      if (l.walk && ax) for (const q of l.roads) if (q !== r) put('traffic', q[0] - 1, r[3] + 1, 0);
    }
    if (l.yards) for (const b of l.b) {
      const [w, d] = this.size(b), x0 = b[1] - 2, x1 = b[1] + w * T + 2, back = b[3] === 2 ? b[2] + d * T : b[2], s = b[3] === 2 ? 1 : -1, front = b[3] === 2 ? b[2] : b[2] + d * T;
      for (let x = x0 + 1.25; x < x1; x += 2.5) put('fence', x, back + s * 11, 0);
      for (let q = 1.25; q < 11; q += 2.5) { put('fence', x0 - 0.4, back + s * q, Q); put('fence', x1 + 0.2, back + s * q, Q); }
      const cx = (x0 + x1) / 2;
      for (const n of shuffle(['picnic', 'grill', 'covered', 'swing', 'slide', 'lounger', 'umbrella', 'trash', 'goal', 'haysquare', 'tent'], rng).slice(0, 4)) put(n, cx + rng.range(-6, 6), back + s * rng.range(3, 9), rng.int(0, 3) * Q);
      put('mailbox', cx + 3, front - s * 8, s > 0 ? 0 : Math.PI);
      this.trees.push([rng.pick(['oakA', 'oakB', 'oakC']), x0 + 1, back + s * 8, 0.9], [rng.pick(['oakA', 'oakB']), x1 - 2, front - s * 6, 0.8], ['bush', x0 + 1.5, front - s * 1.2, 0.9], ['bush', x1 - 3, front - s * 1.2, 0.9]);
      for (let x = b[1] + 1; x < b[1] + w * T; x += 1.7) if (rng() < 0.5) this.trees.push([rng.pick(['flowerA', 'flowerB', 'plant']), x, front - s * 0.8, 1.2]);
    }
    if (l.walk && !l.fair) for (const b of l.b) { const [w, d] = this.size(b); if (rng() < 0.6) { const x = b[1] + w * T / 2 + rng.range(-3, 3), z = b[2] - 1.6; put(rng.pick(['dumpster', 'crate', 'boxes', 'pallet']), x, z, Math.PI); put('trashbag', x + 1.8, z - 0.2, rng() * 6); } void d; }
    if (l.walk && !l.fair) { // squares between the towers: planters, seating, stalls
      const [x0, z0, x1, z1] = (l.walk0 || l.walk)[0], lawn = (x, z) => (l.greens || []).some((g) => x > g[0] - 1 && x < g[2] + 1 && z > g[1] - 1 && z < g[3] + 1), road = (x, z) => l.roads.some((q) => x > q[0] - 1.5 && x < q[2] + 1.5 && z > q[1] - 1.5 && z < q[3] + 1.5);
      for (let x = x0 + 4; x < x1; x += 6.5) for (let z = z0 + 4; z < z1; z += 6.5) {
        if (road(x, z) || lawn(x, z) || !free(x, z, 2)) continue;
        const t = rng();
        if (t < 0.32) this.trees.push([rng.pick(['oakA', 'oakB', 'bush', 'palm']), x, z, 0.8]);
        else if (t < 0.45) { put('picnic', x, z, rng.int(0, 1) * Q); put('umbrella', x + 2, z + 1.4); } else if (t < 0.56) put('bench', x, z, rng.int(0, 3) * Q); else if (t < 0.64) { put('jersey', x, z, rng.int(0, 1) * Q); put('cone', x + 1.6, z + 0.6); } else if (t < 0.7) put('vending', x, z, rng.int(0, 3) * Q); else if (t < 0.76) put('generator', x, z, rng.int(0, 3) * Q); else if (t < 0.82) put('crate', x, z); else if (t < 0.87) put('bigsign', x, z, rng.int(0, 3) * Q);
      }
    }
    for (const g of l.greens || []) { // city parks: hedges round the edge, trees, benches
      const [x0, z0, x1, z1] = g, w = x1 - x0, d = z1 - z0, big = d > 20;
      if (big) { const [px, pz] = l.plaza; this.fountain = { x: px, z: pz, y }; for (const [a, b] of [[-9.5, -11], [9.5, -11], [-9.5, 11], [9.5, 11], [-10, 0], [10, 0]]) this.trees.push(['oakB', px + a, pz + b, 0.9]); for (let q = 0; q < 6; q++) { const a = q * 1.047 + 0.52; put('bench', px + Math.cos(a) * 7.2, pz + Math.sin(a) * 7.2, -a - Q); } this.floorLoot.push({ x: px + 5, y, z: pz }, { x: px - 5, y, z: pz - 3 }); continue; }
      for (let x = x0 + 3; x < x1 - 2; x += 6.2) { this.trees.push([rng.pick(['oakA', 'oakB', 'oakC']), x + rng.range(-1, 1), z0 + d / 2 + rng.range(-1, 1) * (d / 2 - 3), 0.62 + rng() * 0.25]); if (rng() < 0.7) this.trees.push(['bush', x + 3, z0 + d / 2 + rng.range(-1, 1) * (d / 2 - 1.5), 0.8]); if (rng() < 0.4) put(rng.pick(['bench', 'picnic', 'planter']), x + 3, z0 + d / 2, 0); }
      if (rng() < 0.6) this.floorLoot.push({ x: x0 + w / 2, y, z: z0 + d / 2 }); }
    for (const c of l.cargo || []) for (let x = c[0] + 3; x < c[2] - 3; x += 7.5) for (let z = c[1] + 4; z < c[3] - 3; z += 8.5) {
      const t = rng();
      if (t < 0.55) { const r = rng() < 0.2 ? Q : 0, q = put('container', x, z, r); if (q && rng() < 0.4) { const u = this.prop(z40(x, z), 'container', x, q.y + 2.6, z, r, { a: rng.pick(TINTS), b: rng.pick(TINTS) }); if (rng() < 0.4) this.chests.push({ x, y: u.y + 2.62, z, rot: 0 }); } } else if (t < 0.85) { put(l.junk ? rng.pick(['tires', 'barrel', 'tires', 'generator', 'crate']) : 'crate', x, z, rng() * 6); put(rng.pick(['barrel', 'pallet', 'tires', 'cone', 'generator']), x + 2.4, z + 1.8, rng() * 6); } else if (rng() < 0.5) this.floorLoot.push({ x, y, z });
    }
    if (l.pumps) { // the filling station's canopy
      const [px, pz] = l.pumps, i0 = px / T, st = STYLES.shop, b = new Building(this.gfx, this.mats, 'Pit Stop'), k0 = Math.ceil(pz / T), parts = [];
      for (let i = i0; i < i0 + 4; i++) for (let k = k0; k < k0 + 2; k++) { const q = this.pieces.add({ t: FLOOR, i, k, l: p.lv + 1, mat: 'metal', hp: 400 }); q.ground = true; parts.push([q, (g) => { floorGeo(g, i, k, p.lv + 1, [7, [0.9, 0.9, 0.9]], [9, [1.1, 1.1, 1.1]], { out: 1, edgeLook: [9, [1.1, 0.2, 0.16]] }); g.b = 1; const Y = (p.lv + 1) * L; if (k === k0) g.box(i * T, Y - 0.35, k * T - 0.12, i * T + T, Y + 0.45, k * T, 9, st.trim); else g.box(i * T, Y - 0.35, k * T + T, i * T + T, Y + 0.45, k * T + T + 0.12, 9, st.trim); }]); }
      for (const i of [1, 3]) for (const k of [0, 2]) { const x = (i0 + i) * T, z = (k0 + k) * T + (k ? -0.6 : 0.6); this.world.box(x - 0.2, y, z - 0.2, x + 0.2, y + L, z + 0.2, { type: 'fixed', mat: 'metal' }); parts.push([{ rng: [] }, (g) => { g.b = 1; g.box(x - 0.2, y, z - 0.2, x + 0.2, y + L - 0.1, z + 0.2, 9, [1.1, 1.1, 1.1], 1, 'tb'); }]); }
      b.finish(parts, px + 10, y, pz + 5);
      this.buildings.push(b);
      for (const x of [px + 5, px + 10, px + 15]) for (const z of [k0 * T + 3, k0 * T + 7]) put('gaspump', x, z, 0, { force: 1 });
      put('bigsign', px + 27, pz + 13, 0.6); put('cone', px + 2, pz + 12); put('trash', px + 1, pz + 1);
      this.carSpots.push({ x: px + 8, z: k0 * T + 5, yaw: Q });
    }
    if (l.fields) { for (const f of l.fields) for (let x = f[0] + 4; x < f[2]; x += 9) for (let z = f[1] + 5; z < f[3]; z += 12) if (rng() < 0.5) put('haybale', x, z, rng() * 6); const f = l.fields[0]; for (let x = f[0]; x < f[2]; x += 2.6) { put('ranch', x + 1.3, f[1] - 1, 0); put('ranch', x + 1.3, f[3] + 1, 0); } this.carSpots.push({ x: p.x - 10, z: p.z - 20, yaw: 0 }); for (const n of ['trough', 'haysquare', 'logpile', 'barrel', 'generator']) put(n, p.x - 34 + rng.range(-8, 8), p.z - 8 + rng.range(-6, 6), rng() * 6); }
    if (l.camp) { const [x, z] = l.camp; put('campfire', x, z); for (let q = 0; q < 6; q++) { const a = q * 1.047 + 0.3; put(q % 2 ? 'stump' : 'bench', x + Math.cos(a) * 3, z + Math.sin(a) * 3, -a - Q); put('tent', x + Math.cos(a) * 12, z + Math.sin(a) * 11, -a - Q); } for (const n of ['logpile', 'logpile', 'picnic', 'picnic', 'crate', 'barrel']) put(n, x + rng.range(-20, 25), z + rng.range(-22, 14), rng.int(0, 3) * Q); this.floorLoot.push({ x: x + 4, y, z: z + 4 }, { x: x - 7, y, z }); }
    if (l.beach) { const [x0, z0, x1, z1] = l.beach; for (let q = 0; q < 8; q++) { const x = rng.range(x0, x1), z = rng.range(z0, z1); put('umbrella', x, z); put('lounger', x + 1.3, z + 0.4, Math.PI); put('lounger', x - 1.3, z + 0.4, Math.PI); } put('grill', x0 + 6, z0 + 4); this.floorLoot.push({ x: x0 - 30, y, z: z0 - 6 }, { x: x0 + 10, y, z: z0 + 14 }); }
    if (l.wall) this.rampart(p, l.wall);
    if (p.id === 'lodge' || p.id === 'harbor' || p.id === 'castle') for (let q = 0; q < 12; q++) put(rng.pick(['crate', 'barrel', 'logpile', 'pallet', 'boxes', 'bench']), p.x + rng.range(-p.hx, p.hx), p.z + rng.range(-p.hz, p.hz), rng.int(0, 3) * Q);
    if (p.id === 'lodge' || p.id === 'harbor' || p.id === 'yard') this.carSpots.push({ x: p.x - 20, z: p.z + 2, yaw: 1 });
    for (let q = 0; q < 6; q++) { const x = p.x + rng.range(-p.hx, p.hx), z = p.z + rng.range(-p.hz, p.hz); if (free(x, z, 1.5)) this.floorLoot.push({ x, y: this.land.heightAt(x, z), z }); }
  },

  // castle curtain wall with a gate to the south
  rampart(p, w) {
    const st = STYLES.castle, b = new Building(this.gfx, this.mats, p.name), parts = [], [X0, Z0, X1, Z1] = w.map((v) => v / T), l = p.lv;
    const add = (t, i, k, so) => { if (this.pieces.get(t, i, k, l)) return; const gate = t === WZ && k === Z1 && Math.abs(i * T + 2.5 - p.x) < 4, v = gate ? 'arch' : 'wall', q = this.pieces.add({ t, i, k, l, v, mat: 'stone', hp: 300 }); parts.push([q, (g) => wallGeo(g, t, i, k, l, v, st, so, { ground: 1, post0: 1, post1: 1 })]); const h = this.pieces.add({ t, i, k, l: l + 1, v: 'half', mat: 'stone', hp: 300 }); parts.push([h, (g) => { wallGeo(g, t, i, k, l + 1, 'half', st, so, {}); g.b = 1; const y = (l + 1) * L + 1; for (const u of [0.5, 2.5, 4.5]) { const x = t === WX ? i * T : i * T + u, z = t === WX ? k * T + u : k * T; g.box(x - (t === WX ? 0.16 : 0.5), y, z - (t === WX ? 0.5 : 0.16), x + (t === WX ? 0.16 : 0.5), y + 0.7, z + (t === WX ? 0.5 : 0.16), 6, st.out[1]); } }]); };
    for (let i = X0; i < X1; i++) { add(WZ, i, Z0, -1); add(WZ, i, Z1, 1); }
    for (let k = Z0; k < Z1; k++) { add(WX, X0, k, -1); add(WX, X1, k, 1); }
    b.finish(parts, p.x, p.y, p.z);
    this.buildings.push(b);
  },
};
