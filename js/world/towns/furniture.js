// Furnishes rooms and places single props.
import { TILE as T, LVL as L } from '../../config.js';
import { WZ, WX, DIRS, PASS, keyOf, FLOOR } from '../kit.js';
import { A } from '../../core/assets.js';
import { shuffle } from '../../core/util.js';
import { ROOMS } from '../plans.js';
import { HP, METAL, STONE, HARD } from '../layout.js';

export const TINTS = [[0.16, 0.42, 0.72], [0.70, 0.18, 0.16], [0.20, 0.56, 0.46], [0.84, 0.55, 0.14], [0.46, 0.26, 0.62], [0.30, 0.33, 0.40], [0.85, 0.80, 0.70], [0.88, 0.40, 0.44]];

export const Furniture = {
  // Places a room's furniture: along walls, in corners and in the middle, never across doors or stairs.
  furnish(R, zone, spots) {
    const { i, k, l, ch } = R, rng = this.rng, P = this.pieces, x0 = i * T, z0 = k * T, y = l * L + 0.08, busy = [], high = [];
    const side = [[WZ, i, k, 0], [WX, i + 1, k, 1], [WZ, i, k + 1, 2], [WX, i, k, 3]].map(([t, a, b, d]) => { const w = P.get(t, a, b, l), n = DIRS[d], v = w ? w.v : null; return { d, n, v, solid: v === 'wall', low: v && !PASS.has(v) && v !== 'shop', open: !v || PASS.has(v) }; });
    for (const s of side) if (s.open) { const cx = x0 + 2.5 + s.n[0] * 1.9, cz = z0 + 2.5 + s.n[1] * 1.9, w = s.v === 'door' ? 0.75 : 1.2; busy.push([cx - (s.n[0] ? 0.7 : w), cz - (s.n[1] ? 0.7 : w), cx + (s.n[0] ? 0.7 : w), cz + (s.n[1] ? 0.7 : w), 0]); }
    const hit = (b) => b[0] < x0 + 0.08 || b[1] < z0 + 0.08 || b[2] > x0 + T - 0.08 || b[3] > z0 + T - 0.08 || busy.some((q) => b[0] < q[2] - 0.02 && b[2] > q[0] + 0.02 && b[1] < q[3] - 0.02 && b[3] > q[1] + 0.02);
    const foot = (n, x, z, rot) => { const g = A.geo[n].boundingBox, c = Math.round(Math.cos(rot)), s = Math.round(Math.sin(rot)), a = [x + g.min.x * c + g.min.z * s, z - g.min.x * s + g.min.z * c], b = [x + g.max.x * c + g.max.z * s, z - g.max.x * s + g.max.z * c]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
    const against = (n, s, off) => { const g = A.geo[n].boundingBox, rot = Math.atan2(s.n[0], s.n[1]), d = 2.5 - 0.13 - g.max.z, x = x0 + 2.5 + s.n[0] * d + (s.n[1] ? off : 0), z = z0 + 2.5 + s.n[1] * d + (s.n[0] ? off : 0); return [x, z, rot]; };
    const tryPut = (n, where) => {
      const g = A.geo[n].boundingBox, w = g.max.x - g.min.x, c = [], tall = g.max.y > 1.2;
      if (where === 'c') c.push([x0 + 2.5, z0 + 2.5, rng.int(0, 3) * Math.PI / 2], [x0 + 2.5, z0 + 2.5, Math.PI / 2], [x0 + 2.5, z0 + 2.5, 0]);
      else if (where === 'o') for (let q = 0; q < 5; q++) c.push([x0 + rng.range(1, 4), z0 + rng.range(1, 4), rng.int(0, 3) * Math.PI / 2]);
      else if (where === 'n') { if (R.table) for (const d of shuffle([0, 1, 2, 3], rng)) c.push([R.table[0] + DIRS[d][0] * 0.95, R.table[1] + DIRS[d][1] * 0.95, Math.atan2(DIRS[d][0], DIRS[d][1])]); } else {
        const sd = shuffle(side.filter((s) => (where === 't' ? s.solid : where === 'x' ? s.low : s.low)), rng), lim = 2.5 - w / 2 - 0.13;
        for (const s of sd) for (const o of shuffle(where === 'x' ? [-lim, lim] : [-lim, 0, lim, -lim * 0.5, lim * 0.5], rng)) if (lim >= 0) { if (where === 's' && s.v !== 'wall' && g.max.y > 1.05) continue; if (where === 'x' && s.v !== 'wall' && Math.abs(o) < 1.6 && g.max.y > 1) continue; c.push(against(n, s, o)); }
      }
      for (const q of c) {
        const f = foot(n, ...q), rug = n === 'rug';
        if (rug ? f[0] < x0 + 0.1 || f[1] < z0 + 0.1 || f[2] > x0 + 4.9 || f[3] > z0 + 4.9 : hit(f)) continue;
        if (!rug) { busy.push([f[0], f[1], f[2], f[3], 1]); if (tall) high.push(f); }
        if (n === 'table') R.table = q;
        return q;
      }
      return null;
    };
    const hearth = ch === 'l' && rng() < 0.5, list = hearth ? [ROOMS.l[0], ['fireplace', 't'], ...ROOMS.l.slice(2)] : ROOMS[ch] || ROOMS.e, first = list.slice(0, 2), rest = shuffle(list.slice(2), rng).slice(0, 4 + rng.int(0, 3));
    const chest = rng() < 0.7 ? tryPut('chest', 's') : null; // a free spot by a wall, kept clear in case a chest lands here
    if (chest) spots.push({ x: chest[0], y, z: chest[1], rot: chest[2] });
    for (const [n, w] of [...first, ...rest]) { const q = tryPut(n, w); if (q) this.prop(zone, n, q[0], y, q[1], q[2], { a: rng.pick(TINTS), b: rng.pick(TINTS), cell: keyOf(FLOOR, i, k, l) }); }
    // pictures on bare walls
    if ('lbhokrc'.includes(ch)) for (const s of side) if (s.solid && rng() < 0.75) {
      const n = ch === 'b' && rng() < 0.4 ? 'mirror' : rng.pick(['picA', 'picB', 'picA', 'mirror']), g = A.geo[n].boundingBox;
      for (const o of shuffle([0, -1.2, 1.2], rng)) { const d = 2.5 - 0.11 - g.max.z, x = x0 + 2.5 + s.n[0] * d + (s.n[1] ? o : 0), z = z0 + 2.5 + s.n[1] * d + (s.n[0] ? o : 0); if (high.some((b) => x > b[0] - 0.5 && x < b[2] + 0.5 && z > b[1] - 0.5 && z < b[3] + 0.5)) continue; this.prop(zone, n, x, y + 1.35, z, Math.atan2(s.n[0], s.n[1]), { cell: keyOf(FLOOR, i, k, l) }); break; }
    }
    // a lamp that really lights the room
    if ('lkbhotsrcagw'.includes(ch) && rng() < 0.8) { const up = P.get(FLOOR, i, k, l + 1); if (up) { const n = 'lr'.includes(ch) && rng() < 0.5 ? 'fan' : 'pendant', b = A.geo[n].boundingBox, top = (l + 1) * L - 0.12, p = this.prop(zone, n, x0 + 2.5, top - b.max.y, z0 + 2.5, 0, {}); this.lamps.push({ x: x0 + 2.5, y: top - b.max.y + b.min.y + (n === 'fan' ? 0.03 : 0.1), z: z0 + 2.5, p, up }); } }
  },

  prop(zone, name, x, y, z, rot = 0, o = {}) {
    const p = { type: 'prop', name, x, y, z, rot, zone, amb: zone?.indoor && !o.out ? 0.66 : 1, a: o.a, b: o.b, hp: HP[name] || 90, cell: o.cell, mat: METAL.has(name) ? 'metal' : STONE.has(name) ? 'stone' : 'wood', s: o.s || 1 };
    p.max = p.hp;
    zone.items.push(p);
    if (A.flame[name]) { const f = A.flame[name], c = Math.cos(rot), s = Math.sin(rot); this.fires.push({ x: x + f.x * c + f.z * s, y: y + f.y, z: z - f.x * s + f.z * c, w: f.w, h: f.h, p, fire: 1 }); }
    if (name === 'bigsign') { // both faces of a billboard carry a poster
      const e = this.face ||= (() => { const a = A.geo.bigsign.attributes.position.array, q = [9, -9, 9, -9, 9, -9]; for (let i = 0; i < a.length; i += 3) if (a[i + 1] > 4.4) { q[4] = Math.min(q[4], a[i + 2]); q[5] = Math.max(q[5], a[i + 2]); } return q; })(), c = Math.cos(rot), s = Math.sin(rot), P = this.signs.poster[(this.bill = (this.bill ?? -1) + 1) % 6];
      for (const [d, m] of [[e[5] + 0.03, 1], [e[4] - 0.03, -1]]) this.signs.add(P, [x + s * d, y + 4.86, z + c * d], [c * m, -s * m], 6.1, 3.0, p);
    }
    if (HARD.has(name)) {
      const g = A.geo[name].boundingBox, c = Math.cos(rot), s = Math.sin(rot), xs = [], zs = [];
      const thin = name === 'lightpole' || name === 'traffic' ? 0.14 : name === 'umbrella' ? 0.1 : 0;
      for (const a of thin ? [-thin, thin] : [g.min.x, g.max.x]) for (const b of thin ? [-thin, thin] : [g.min.z, g.max.z]) { xs.push(x + (a * c + b * s) * p.s); zs.push(z + (-a * s + b * c) * p.s); }
      const k = Math.abs(Math.sin(rot * 2)) > 0.1 ? 0.8 : 1, X = [Math.min(...xs), Math.max(...xs)], Z = [Math.min(...zs), Math.max(...zs)], mx = (X[0] + X[1]) / 2, mz = (Z[0] + Z[1]) / 2, hx = ((X[1] - X[0]) / 2) * k, hz = ((Z[1] - Z[0]) / 2) * k;
      p.col = this.world.box(mx - hx, y - 0.3, mz - hz, mx + hx, y + g.max.y * p.s, mz + hz, p);
    }
    return p;
  },
};
