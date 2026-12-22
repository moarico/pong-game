// Builds houses, shops and towers from their floor plans.
import { TILE as T, LVL as L } from '../../config.js';
import { PLANS, STYLES } from '../plans.js';
import { Building, WZ, WX, FLOOR, floorGeo, RAMP, rampGeo, wallGeo, ROOF } from '../kit.js';
import { PAPER, dress } from '../details.js';
import { shuffle } from '../../core/util.js';

const WALL = { '#': 'wall', w: 'win', W: 'wide', 2: 'twin', s: 'small', d: 'door', D: 'arch', g: 'garage', S: 'shop', n: 'wall', ':': 'door', A: 'arch', h: 'half', r: 'rail' };

export function parse(txt) {
  const rows = txt.split('\n').filter((r) => r.length), D = (rows.length - 1) / 2, W = (Math.max(...rows.map((r) => r.length)) - 1) / 2;
  return { W, D, at: (x, y) => rows[y]?.[x] ?? ' ' };
}

const lohi = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];

export const Houses = {
  size(b) { const P = parse(PLANS[b[0]].f[0]); return b[3] % 2 ? [P.D, P.W] : [P.W, P.D]; },

  building(name, X, Z, turn, look, pad) {
    const P = PLANS[name], st = STYLES[look], floors = P.f.map(parse), { W, D } = floors[0], I0 = X / T, K0 = Z / T, base = pad.lv, bld = new Building(this.gfx, this.mats, pad.name || name), parts = [], rng = this.rng;
    // plan coordinates to world cells
    const cell = (c, r) => (turn === 0 ? [I0 + c, K0 + r] : turn === 1 ? [I0 + D - 1 - r, K0 + c] : turn === 2 ? [I0 + W - 1 - c, K0 + D - 1 - r] : [I0 + r, K0 + W - 1 - c]);
    const edgeZ = (c, r) => { const [i, k] = cell(c, r); return turn === 0 ? [WZ, i, k] : turn === 1 ? [WX, i + 1, k] : turn === 2 ? [WZ, i, k + 1] : [WX, i, k]; }; // north side of plan cell (c, r)
    const edgeX = (c, r) => { const [i, k] = cell(c, r); return turn === 0 ? [WX, i, k] : turn === 1 ? [WZ, i, k] : turn === 2 ? [WX, i + 1, k] : [WZ, i, k + 1]; }; // west side
    const mk = (o) => this.pieces.add({ mat: st.mat, hp: st.mat === 'wood' ? 200 : st.mat === 'stone' ? 300 : 400, bld, ...o });
    const rooms = [], home = P.roof === 'gable' && (st.mat === 'wood' || look === 'brick') && !/barn|tower/.test(name) || name === 'modern', city = /office|flats|bank|arcade|shop|diner|gas|parking|sky|high/.test(name), plainIn = !/log|barn|metal|rust|castle|tower|park|hut/i.test(look), hue = this.buildings.length, chAt = new Map(), paper = {}, named = new Set();
    let escape = null;
    floors.forEach((F, f) => { for (let r = 0; r < F.D; r++) for (let c = 0; c < F.W; c++) { const [i, k] = cell(c, r); chAt.set(`${i},${k},${f}`, F.at(c * 2 + 1, r * 2 + 1)); } });
    const inLook = (i, k, f) => { const ch = chAt.get(`${i},${k},${f}`), L0 = (plainIn || ch === 't') && PAPER[ch]; return L0 ? (paper[ch] ||= L0[(hue * 7 + ch.charCodeAt(0)) % L0.length]) : null; };
    const inside = (f, c, r) => { const F = floors[f]; if (!F || c < 0 || r < 0 || c >= F.W || r >= F.D) return false; return !'. '.includes(F.at(c * 2 + 1, r * 2 + 1)); };
    floors.forEach((F, f) => {
      const l = base + f;
      for (let r = 0; r < F.D; r++) for (let c = 0; c < F.W; c++) {
        const ch = F.at(c * 2 + 1, r * 2 + 1);
        if (!inside(f, c, r)) continue;
        const [i, k] = cell(c, r), stair = '^>v<'.indexOf(ch), below = f ? floors[f - 1].at(c * 2 + 1, r * 2 + 1) : '';
        if (ch !== '_' && !(f && '^>v<'.includes(below) && below)) {
          const p = mk({ t: FLOOR, i, k, l });
          parts.push([p, (g) => floorGeo(g, i, k, l, ch === 't' ? [10, [0.9, 0.95, 1]] : ch === 'b' && !st.floor[0].x ? [12, [0.80, 0.74, 0.66]] : st.floor, st.under, { ground: f === 0, edgeLook: [4, st.trim] })]);
        }
        if (stair >= 0) { const dir = (stair + turn) % 4, p = mk({ t: RAMP, i, k, l, dir, steps: name !== 'parking' }); parts.push([p, (g) => rampGeo(g, i, k, l, dir, name === 'parking' ? [15, [0.6, 0.6, 0.6]] : st.floor, { steps: name !== 'parking' && name !== 'barn' })]); }
        rooms.push({ ch, i, k, l, f, stair: stair >= 0 });
      }
      const wall = (e, ch, a, b, o) => {
        const v = WALL[ch];
        if (!v) return;
        const [t, i, k] = e, ext = a !== b;
        // outward side in world space: find which neighbour cell is indoors
        let so = 0;
        if (ext) { const ins = o; so = t === WX ? (ins[0] >= i ? -1 : 1) : ins[1] >= k ? -1 : 1; }
        const p = mk({ t, i, k, l, v, thin: !ext }), looks = [inLook(t === WX ? i - 1 : i, t === WX ? k : k - 1, f), inLook(i, k, f)], rr = rng();
        if (city && ext && !escape && /flats|office/.test(name) && f === 0 && so && v !== 'door' && v !== 'arch' && v !== 'shop' && rr < 0.35) escape = `${t},${i},${k}`;
        if (ext && f === 0 && v !== 'half' && v !== 'rail') this.hang(name, p, t, i, k, l, so, v, named);
        parts.push([p, (g) => (wallGeo(g, t, i, k, l, v, st, v === 'half' || v === 'rail' ? so || 1 : so, { ground: f === 0, post0: ext && v !== 'rail' && v !== 'half', post1: ext && v !== 'rail' && v !== 'half', looks }), (dress(g, t, i, k, l, v, st, so, { ground: f === 0, home, city, lived: home || city, r: rr, hue, escape: escape === `${t},${i},${k}` })))]);
      };
      for (let r = 0; r <= F.D; r++) for (let c = 0; c < F.W; c++) { const ch = F.at(c * 2 + 1, r * 2); if (ch === ' ') continue; const a = inside(f, c, r - 1), b = inside(f, c, r); wall(edgeZ(c, r), ch, a, b, b ? cell(c, r) : cell(c, r - 1)); }
      for (let r = 0; r < F.D; r++) for (let c = 0; c <= F.W; c++) { const ch = F.at(c * 2, r * 2 + 1); if (ch === ' ') continue; const a = inside(f, c - 1, r), b = inside(f, c, r); wall(edgeX(c, r), ch, a, b, b ? cell(c, r) : cell(c - 1, r)); }
    });
    // roofs
    floors.forEach((F, f) => {
      const l = base + f + 1;
      for (let r = 0; r < F.D; r++) for (let c = 0; c < F.W; c++) {
        if (!inside(f, c, r) || inside(f + 1, c, r) || P.roof === 'none') continue;
        const [i, k] = cell(c, r), flat = P.roof === 'flat' || f < floors.length - 1, ch = F.at(c * 2 + 1, r * 2 + 1), hole = flat && '^>v<'.includes(ch);
        if (this.pieces.get(FLOOR, i, k, l)) continue;
        if (!hole && !(P.tall && !flat)) { const p = mk({ t: FLOOR, i, k, l }); parts.push([p, (g) => floorGeo(g, i, k, l, st.roof[0] === 5 ? [4, st.under[1]] : st.roof, st.under, { out: 1, edgeLook: [4, st.trim] })]); }
        if (flat) for (const [e, nc, nr] of [[edgeZ(c, r), c, r - 1], [edgeZ(c, r + 1), c, r + 1], [edgeX(c, r), c - 1, r], [edgeX(c + 1, r), c + 1, r]]) {
          if (inside(f, nc, nr)) continue;
          const [t, ii, kk] = e, so = t === WX ? (i >= ii ? -1 : 1) : k >= kk ? -1 : 1;
          if (this.pieces.get(t, ii, kk, l)) continue;
          const p = mk({ t, i: ii, k: kk, l, v: 'half' });
          parts.push([p, (g) => { wallGeo(g, t, ii, kk, l, 'half', st, so, {}); dress(g, t, ii, kk, l, 'half', st, so, { roof: 1, city, r: 0 }); }]);
        }
      }
    });
    const topF = floors[floors.length - 1], topL = base + floors.length;
    if (P.roof === 'gable') this.gable(topF, cell, (P.along === 'x') === (turn % 2 === 0), topL, st, mk, parts, home && !/hut/.test(look));
    bld.finish(parts, X + 7, base * L, Z + 7);
    bld.box = { x0: X, z0: Z, x1: X + (turn % 2 ? D : W) * T, z1: Z + (turn % 2 ? W : D) * T, y: base * L };
    this.buildings.push(bld);
    if (P.sky) (this.towers ||= []).push({ ...bld.box, y0: base * L, y1: topL * L });
    // furniture and loot spots
    const zone = this.zone(bld.center.x, bld.center.y, bld.center.z, bld.radius, true);
    const spots = [];
    const tiers = P.sky && Array.from({ length: Math.ceil(floors.length / 2) }, (_, q) => this.zone(bld.center.x, (base + q * 2 + 1) * L, bld.center.z, 14, true));
    for (const R of rooms) if (!R.stair && R.ch !== '_') this.furnish(R, tiers ? tiers[R.f >> 1] : zone, spots);
    if (P.roof === 'flat' || P.roof === 'none') {
      const tops = rooms.filter((R) => R.f === floors.length - 1 && !R.stair && R.ch !== '_');
      for (const R of tops) if (P.roof === 'flat' && rng() < 0.3) this.prop(zone, rng.pick(['acunit', 'acunit', 'solar', 'crate', 'boxes']), R.i * T + 2.5, topL * L + 0.08, R.k * T + 2.5, rng.int(0, 3) * Math.PI / 2, { out: 1 });
      if (P.sky && tops.length) for (let q = 0; q < 3; q++) { const R = tops[Math.floor((q + 0.5) * tops.length / 3)]; (q === 1 ? this.chests : this.floorLoot).push({ x: R.i * T + 3.4, y: topL * L + 0.1, z: R.k * T + 3.4, rot: 0, w: 1.5 }); }
      if (P.ups && tops.length) { const R = rng.pick(tops); spots.push({ x: R.i * T + 1.4, y: topL * L + 0.08, z: R.k * T + 1.4, rot: Math.PI, w: 1.5 }); }
    }
    shuffle(spots, rng);
    const size = rooms.length, nc = Math.min(spots.length, Math.max(1, Math.round(size / 9 + rng() * 0.8)));
    for (let q = 0; q < nc; q++) this.chests.push(spots[q]);
    for (let q = nc; q < Math.min(spots.length, nc + 1 + (size > 14 ? 1 : 0)); q++) this.ammo.push(spots[q]);
    for (const R of rooms) if (!R.stair && R.ch !== '_' && rng() < 0.27) this.floorLoot.push({ x: R.i * T + 2.5 + rng.range(-1, 1), y: R.l * L + 0.1, z: R.k * T + 2.5 + rng.range(-1, 1) });
    if (name === 'house' || name === 'garage') this.floorLoot.push({ x: X + 7, y: base * L, z: Z + (turn === 2 ? -3 : D * T + 3) });
  },

  // a pitched roof over the plan's outline; every grid cell of it is its own breakable piece
  gable(F, cell, alongX, l, st, mk, parts, chimney) {
    let i0 = 1e9, i1 = -1e9, k0 = 1e9, k1 = -1e9;
    for (let r = 0; r < F.D; r++) for (let c = 0; c < F.W; c++) if (F.at(c * 2 + 1, r * 2 + 1) !== '.') { const [i, k] = cell(c, r); i0 = Math.min(i0, i); i1 = Math.max(i1, i); k0 = Math.min(k0, k); k1 = Math.max(k1, k); }
    const span = (alongX ? k1 - k0 + 1 : i1 - i0 + 1) * T, mid = alongX ? (k0 * T + span / 2) : (i0 * T + span / 2), y = l * L + 0.06, sl = 0.62, ov = 0.55, len0 = (alongX ? i0 : k0) * T, len1 = ((alongX ? i1 : k1) + 1) * T;
    const hAt = (s) => y + (span / 2 - Math.abs(s - mid)) * sl, V = (a, s, h) => (alongX ? [a, h, s] : [s, h, a]);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const s0 = (alongX ? k : i) * T, s1 = s0 + T, a0 = (alongX ? i : k) * T, a1 = a0 + T, first = a0 === len0, last = a1 === len1;
      const p = mk({ t: ROOF, i, k, l, h: alongX ? (x, z) => hAt(z) : (x) => hAt(x), y0: y - 0.3, y1: hAt(Math.min(Math.max(mid, s0), s1)) + 0.1 });
      parts.push([p, (g) => {
        const cuts = [s0 === mid - span / 2 ? s0 - ov : s0, ...(mid > s0 + 0.01 && mid < s1 - 0.01 ? [mid] : []), s1 === mid + span / 2 ? s1 + ov : s1], e0 = a0 - (first ? 0.45 : 0), e1 = a1 + (last ? 0.45 : 0), nl = Math.hypot(1, sl);
        g.b = 1;
        for (let q = 0; q < cuts.length - 1; q++) {
          const c0 = cuts[q], c1 = cuts[q + 1], up = (c0 + c1) / 2 < mid ? 1 : -1, n = alongX ? [0, 1 / nl, (-up * sl) / nl] : [(-up * sl) / nl, 1 / nl, 0], m = [-n[0], -n[1], -n[2]], h0 = hAt(c0) + 0.16, h1 = hAt(c1) + 0.16;
          const A4 = [V(e0, c0, h0), V(e1, c0, h0), V(e1, c1, h1), V(e0, c1, h1)], ord = alongX ? [3, 2, 1, 0].map((z) => A4[z]) : A4;
          const fl = (f) => [f[1], f[0], f[3], f[2]], cor = (f) => { const a = f[0], b = f[1], c = f[2], nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); return ny * n[1] + nx * n[0] > 0; };
          const top = cor(ord) ? ord : fl(ord);
          g.quad(...top, n, st.roof[0], st.roof[1], 1);
          const dn = fl(top).map((v) => [v[0], v[1] - 0.2, v[2]]);
          g.quad(...dn, m, 4, st.trim, 0.55);
          // fascia boards
          if (Math.abs(c0 - (mid - span / 2 - ov)) < 0.01) g.box(...lohi(V(e0, c0 - 0.04, h0 - 0.3), V(e1, c0 + 0.04, h0 + 0.03)), 4, st.trim);
          if (Math.abs(c1 - (mid + span / 2 + ov)) < 0.01) g.box(...lohi(V(e0, c1 - 0.04, h1 - 0.3), V(e1, c1 + 0.04, h1 + 0.03)), 4, st.trim);
          for (const [on, a, sg] of [[first, e0, -1], [last, e1, 1]]) if (on) {
            const nn = alongX ? [sg, 0, 0] : [0, 0, sg], q4 = [V(a + sg * 0.02, c0, h0 - 0.32), V(a + sg * 0.02, c1, h1 - 0.32), V(a + sg * 0.02, c1, h1 + 0.03), V(a + sg * 0.02, c0, h0 + 0.03)], flip = alongX === (sg > 0);
            g.quad(...(flip ? [q4[1], q4[0], q4[3], q4[2]] : q4), nn, 4, st.trim, 1);
            // the triangle of wall under the roof's end
            const w0 = Math.max(c0, mid - span / 2), w1 = Math.min(c1, mid + span / 2), wa = (sg < 0 ? a0 : a1) + sg * 0.1, f4 = [V(wa, w0, y - 0.1), V(wa, w1, y - 0.1), V(wa, w1, hAt(w1)), V(wa, w0, hAt(w0))];
            g.quad(...(flip ? [f4[1], f4[0], f4[3], f4[2]] : f4), nn, st.out[0], st.out[1], 0.9);
          }
        }
        if (chimney && first && s1 >= mid && s0 < mid) { const c = V(a0 + 1.7, Math.min(mid - 0.9, s1 - 1.2), 0), h = hAt(mid); g.box(c[0] - 0.45, h - 1.6, c[2] - 0.4, c[0] + 0.45, h + 1.15, c[2] + 0.4, 2, [0.72, 0.50, 0.42], 1, 'b'); g.box(c[0] - 0.55, h + 1.15, c[2] - 0.5, c[0] + 0.55, h + 1.3, c[2] + 0.5, 7, [0.7, 0.68, 0.64]); g.box(c[0] - 0.2, h + 1.3, c[2] - 0.2, c[0] + 0.2, h + 1.62, c[2] + 0.2, 2, [0.6, 0.36, 0.26]); }
        if (mid > s0 - 0.01 && mid < s1 + 0.01 && (s0 < mid - 0.01 || alongX || true) && s1 > mid - 0.01) { const h = hAt(mid) + 0.14; g.box(...lohi(V(e0, mid - 0.16, h - 0.08), V(e1, mid + 0.16, h + 0.1)), 4, st.trim); }
      }]);
    }
  },

  // names over doors, blade signs on corners
  hang(plan, p, t, i, k, l, so, v, named) {
    const S = this.signs, y0 = l * L, at = (u, y, s) => (t === WX ? [i * T + s, y0 + y, k * T + u] : [i * T + u, y0 + y, k * T + s]), r = t === WX ? [0, -so] : [so, 0], side = `${t}${so}`;
    if (/shop|diner|arcade|bank|gas|office|flats|parking|boathouse|warehouse|lodge|factory/.test(plan) && /arch|garage|shop|door/.test(v) && !named.has(side) && named.size < 2) { named.add(side); S.add(S.name(plan), at(2.5, 3.36, so * 0.28), r, 3.9, 0.62, p); }
    else if (/arcade|flats|diner/.test(plan) && !named.has('blade') && v !== 'shop' && so) { named.add('blade'); const b = S.blade(plan), c = at(0.6, 3.9, so * 0.75), o = t === WX ? [so, 0] : [0, so]; S.add(b, c, o, 0.85, 3.3, p); S.add(b, at(0.66, 3.9, so * 0.75), [-o[0], -o[1]], 0.85, 3.3, p); }
  },
};
