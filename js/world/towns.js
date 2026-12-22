// Puts the island together: which buildings stand where, how rooms are furnished, streets, parked cars, loot spots.
import * as THREE from 'three';
import { A } from '../core/assets.js';
import { material, depthMaterial } from '../core/gfx.js';
import { TILE as T, LVL as L } from '../config.js';
import { FLOOR, WX, WZ, RAMP, ROOF, DIRS, HOLES, PASS, Building, wallGeo, floorGeo, rampGeo, keyOf } from './kit.js';
import { PLANS, STYLES, ROOMS } from './plans.js';
import { dress, PAPER } from './details.js';
import { Signs } from './signs.js';
import { G } from '../core/gfx.js';
import { shuffle } from '../core/util.js';

const WALL = { '#': 'wall', w: 'win', W: 'wide', 2: 'twin', s: 'small', d: 'door', D: 'arch', g: 'garage', S: 'shop', n: 'wall', ':': 'door', A: 'arch', h: 'half', r: 'rail' };
const HARD = new Set('sofa2 lounge coffee daybed drawer nightstand clock cabinet planter toolchest covered utilbox trashbag chest sofa armchair bed table fridge stove counter sink toilet basin bathtub tv bookshelf desk crate barrel boxes shelf vending lightpole traffic hydrant mailbox trash dumpster bench picnic gaspump acunit fence ranch chainfence jersey haybale haysquare trough tent grill lounger tires generator container boat dockpost solar bigsign workbench locker arcade counterlong bunk fireplace piano logpile stump minecart sedan hatch van antenna goal slide'.split(' '));
const METAL = new Set('utilbox toolchest covered fridge stove barrel vending lightpole traffic hydrant trash dumpster gaspump acunit chainfence grill generator container workbench locker arcade sedan hatch van antenna solar minecart tv'.split(' ')), STONE = new Set('toilet basin bathtub jersey fireplace'.split(' '));
const HP = { sedan: 380, hatch: 380, van: 420, container: 900, bigsign: 300, fireplace: 300, boat: 260, dumpster: 260, haybale: 120 };
const TINTS = [[0.16, 0.42, 0.72], [0.70, 0.18, 0.16], [0.20, 0.56, 0.46], [0.84, 0.55, 0.14], [0.46, 0.26, 0.62], [0.30, 0.33, 0.40], [0.85, 0.80, 0.70], [0.88, 0.40, 0.44]];
const PAINT = [[0.75, 0.10, 0.08], [0.07, 0.24, 0.62], [0.88, 0.60, 0.06], [0.82, 0.84, 0.86], [0.10, 0.45, 0.40], [0.16, 0.17, 0.20], [0.85, 0.32, 0.06]];

// where buildings stand: plan, west edge, north edge, turns (quarter), look
const LAYOUT = {
  city: (p) => { const X = p.x - 75, Z = p.z - 65; return { b: [
    ['sky2', X + 5, Z + 5, 0, 'skyB'], ['flats', X + 5, Z + 35, 1, 'city'], ['bank', X + 5, Z + 75, 0, 'cityB'], ['arcade', X + 5, Z + 105, 1, 'cityP'],
    ['shop', X + 45, Z + 5, 0, 'shop'], ['flats', X + 45, Z + 35, 0, 'cityO'], ['sky', X + 45, Z + 75, 0, 'skyA'], ['diner', X + 45, Z + 105, 0, 'diner'],
    ['high', X + 85, Z + 5, 0, 'skyC'], ['parking', X + 80, Z + 75, 0, 'park'], ['flats', X + 85, Z + 105, 2, 'cityO'],
    ['bank', X + 120, Z + 5, 1, 'cityO'], ['high', X + 120, Z + 40, 0, 'cityG'], ['sky2', X + 120, Z + 75, 0, 'skyA'], ['shop', X + 120, Z + 105, 0, 'shopT']],
    roads: [[X, Z + 60, X + 150, Z + 70, 'x'], [X + 31, Z, X + 40, Z + 130, 'z'], [X + 70, Z, X + 79, Z + 130, 'z'], [X + 107, Z, X + 116, Z + 130, 'z']], walk: [[X, Z, X + 150, Z + 130]], plaza: [X + 93, Z + 43], greens: [[X + 80.5, Z + 27, X + 105.5, Z + 58.5], [X + 1, Z + 22, X + 29.5, Z + 33], [X + 1, Z + 52, X + 29.5, Z + 58.5], [X + 41.5, Z + 48, X + 68.5, Z + 58.5], [X + 41.5, Z + 92, X + 68.5, Z + 103.5], [X + 80.5, Z + 92, X + 105.5, Z + 103], [X + 117.5, Z + 27, X + 149, Z + 38.5], [X + 117.5, Z + 53, X + 149, Z + 58.5], [X + 117.5, Z + 92, X + 149, Z + 103.5], [X + 1, Z + 92, X + 29.5, Z + 103.5]] }; },
  suburb: (p) => { const X = p.x - 75, Z = p.z - 60; return { b: [
    ['house', X + 5, Z + 15, 0, 'blue'], ['garage', X + 35, Z + 20, 0, 'yellow'], ['bungalow', X + 70, Z + 15, 0, 'pink'], ['modern', X + 95, Z + 20, 0, 'modern'], ['twostory', X + 130, Z + 15, 0, 'green'],
    ['twostory', X + 5, Z + 85, 2, 'brick'], ['bungalow', X + 32, Z + 85, 2, 'white'], ['house', X + 60, Z + 85, 2, 'tealB'], ['garage', X + 92, Z + 85, 2, 'blue'], ['house', X + 130, Z + 85, 2, 'yellow']],
    roads: [[X, Z + 53, X + 150, Z + 62, 'x']], yards: 1 }; },
  farm: (p) => { const X = p.x - 80, Z = p.z - 65; return { b: [['barn', X + 20, Z + 15, 0, 'barn'], ['house', X + 65, Z + 20, 0, 'white'], ['bungalow', X + 105, Z + 25, 0, 'green'], ['barn', X + 110, Z + 80, 1, 'barn'], ['cabin', X + 60, Z + 90, 0, 'log'], ['tower', X + 135, Z + 20, 0, 'tower']], roads: [], dirt: [[X + 55, Z, X + 61, Z + 130], [X, Z + 66, X + 160, Z + 72]],
    fields: [[X + 5, Z + 80, X + 48, Z + 122], [X + 78, Z + 100, X + 105, Z + 126]] }; },
  harbor: (p) => { const X = p.x - 65, Z = p.z - 65; return { b: [['warehouse', X + 10, Z + 10, 0, 'metal'], ['warehouse', X + 10, Z + 85, 0, 'rust'], ['boathouse', X + 95, Z + 15, 0, 'tealB'], ['shop', X + 45, Z + 85, 2, 'shopT'], ['twostory', X + 95, Z + 85, 0, 'brick'], ['office', X + 95, Z + 45, 1, 'cityG']], roads: [[X, Z + 55, X + 90, Z + 64, 'x'], [X + 36, Z, X + 44, Z + 55, 'z'], [X + 36, Z + 64, X + 44, Z + 130, 'z']], cargo: [[X + 48, Z + 8, X + 85, Z + 50]] }; },
  camp: (p) => { const X = p.x - 60, Z = p.z - 50; return { b: [['lodge', X + 45, Z + 5, 0, 'log'], ['cabin', X + 5, Z + 15, 1, 'logRed'], ['cabin', X + 5, Z + 45, 1, 'log'], ['cabin', X + 5, Z + 75, 1, 'logRed'], ['cabin', X + 90, Z + 40, 3, 'log'], ['cabin', X + 90, Z + 70, 3, 'logRed'], ['tower', X + 105, Z + 5, 0, 'tower']], roads: [], dirt: [[X + 55, Z + 22, X + 61, Z + 100], [X + 16, Z + 50, X + 90, Z + 55]], camp: [X + 50, Z + 70] }; },
  castle: (p) => { const X = p.x - 50, Z = p.z - 45; return { b: [['keep', X + 40, Z + 10, 0, 'castle'], ['tower', X + 5, Z + 5, 0, 'castle'], ['tower', X + 85, Z + 5, 0, 'castle'], ['tower', X + 5, Z + 75, 0, 'castle'], ['tower', X + 85, Z + 75, 0, 'castle'], ['cabin', X + 15, Z + 45, 1, 'castle'], ['hut', X + 70, Z + 50, 0, 'castle']], roads: [], dirt: [[X + 47, Z + 26, X + 53, Z + 90]], wall: [X + 5, Z + 5, X + 95, Z + 85] }; },
  cove: (p) => { const X = p.x - 75, Z = p.z - 35; return { b: [['hut', X + 5, Z + 10, 0, 'hut'], ['hut', X + 25, Z + 10, 0, 'hut2'], ['bungalow', X + 50, Z + 5, 0, 'tealB'], ['diner', X + 75, Z + 10, 0, 'diner'], ['hut', X + 110, Z + 10, 0, 'hut'], ['bungalow', X + 130, Z + 5, 0, 'pink']], roads: [], sand: 1, walk: [[X + 3, Z + 27, X + 150, Z + 36.5], [X + 46, Z + 36.5, X + 76, Z + 58], [X + 85, Z + 36.5, X + 112, Z + 64]], fair: 1, beach: [X + 118, Z + 40, X + 150, Z + 68] }; },
  lodge: (p) => { const X = p.x - 45, Z = p.z - 40; return { b: [['lodge', X + 30, Z + 20, 0, 'logRed'], ['cabin', X + 5, Z + 10, 1, 'log'], ['cabin', X + 70, Z + 50, 3, 'log'], ['warehouse', X + 10, Z + 55, 0, 'metal']], roads: [], dirt: [] }; },
  gas: (p) => { const X = p.x - 40, Z = p.z - 35; return { b: [['gas', X + 10, Z + 5, 0, 'shop'], ['diner', X + 50, Z + 10, 0, 'diner'], ['garage', X + 50, Z + 45, 2, 'white']], roads: [[X, Z + 32, X + 80, Z + 41, 'x'], [X + 36, Z + 41, X + 45, Z + 70, 'z']], pumps: [X + 10, Z + 18] }; },
  yard: (p) => { const X = p.x - 60, Z = p.z - 55; return { b: [['factory', X + 10, Z + 10, 0, 'rust'], ['warehouse', X + 60, Z + 10, 0, 'metal'], ['office', X + 90, Z + 40, 1, 'city'], ['cabin', X + 10, Z + 80, 0, 'metal'], ['tower', X + 45, Z + 45, 0, 'metal']], roads: [[X, Z + 50, X + 120, Z + 58, 'x']], cargo: [[X + 30, Z + 65, X + 110, Z + 105]], junk: 1 }; },
};
const SPOT = { cabin: ['cabin', 'log'], house: ['house', 'white'], tower: ['tower', 'tower'], shop: ['shop', 'shopT'], boathouse: ['boathouse', 'tealB'], ruin: ['ruin', 'castle'], radio: ['bungalow', 'metal'], barn: ['barn', 'barn'] };

function parse(txt) {
  const rows = txt.split('\n').filter((r) => r.length), D = (rows.length - 1) / 2, W = (Math.max(...rows.map((r) => r.length)) - 1) / 2;
  return { W, D, at: (x, y) => rows[y]?.[x] ?? ' ' };
}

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
    this.lamps = []; this.glows = []; this.fires = []; this.lit = [];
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

  size(b) { const P = parse(PLANS[b[0]].f[0]); return b[3] % 2 ? [P.D, P.W] : [P.W, P.D]; }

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
  }

  // everything that needs the finished land: pieces, furniture, street furniture
  *make(land, world, pieces) {
    this.land = land;
    this.world = world;
    this.pieces = pieces;
    const U = { uTA: { value: A.tex.a }, uTN: { value: A.tex.n } };
    this.mats = { build: material('build', {}, U), buildDepth: depthMaterial('build', {}, {}, { side: THREE.DoubleSide }), gear: material('gear', { MERGED: 1 }, { uCT: { value: A.tex.gt }, uCM: { value: A.tex.gm }, uNoise: { value: A.tex.noise } }, { side: THREE.DoubleSide }), prop: material('prop', { MERGED: 1, PRIM: '.12' }, {}, { side: THREE.DoubleSide }), propDepth: depthMaterial('prop', {}, {}, { side: THREE.DoubleSide }) };
    land.pave(this.paves);
    let n = 0;
    for (const j of this.jobs) { this.building(...j); yield ++n / (this.jobs.length + this.layouts.length); }
    for (const [p, l] of this.layouts) { this.street(p, l); yield ++n / (this.jobs.length + this.layouts.length); }
    this.flushZones();
    this.signs.finish();
  }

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
  }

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
  }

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
  }

  // names over doors, blade signs on corners
  hang(plan, p, t, i, k, l, so, v, named) {
    const S = this.signs, y0 = l * L, at = (u, y, s) => (t === WX ? [i * T + s, y0 + y, k * T + u] : [i * T + u, y0 + y, k * T + s]), r = t === WX ? [0, -so] : [so, 0], side = `${t}${so}`;
    if (/shop|diner|arcade|bank|gas|office|flats|parking|boathouse|warehouse|lodge|factory/.test(plan) && /arch|garage|shop|door/.test(v) && !named.has(side) && named.size < 2) { named.add(side); S.add(S.name(plan), at(2.5, 3.36, so * 0.28), r, 3.9, 0.62, p); }
    else if (/arcade|flats|diner/.test(plan) && !named.has('blade') && v !== 'shop' && so) { named.add('blade'); const b = S.blade(plan), c = at(0.6, 3.9, so * 0.75), o = t === WX ? [so, 0] : [0, so]; S.add(b, c, o, 0.85, 3.3, p); S.add(b, at(0.66, 3.9, so * 0.75), [-o[0], -o[1]], 0.85, 3.3, p); }
  }

  zone(x, y, z, r, indoor) { const q = { x, y, z, r, indoor, items: [], mesh: null, lod: null }; this.zones.push(q); return q; }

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
  }

  // open-air things
  street(p, l) {
    const rng = this.rng, y = p.y, zs = new Map(), z40 = (x, z) => { const k = `${Math.floor(x / 45)},${Math.floor(z / 45)}`; if (!zs.has(k)) zs.set(k, this.zone((Math.floor(x / 45) + 0.5) * 45, y + 2, (Math.floor(z / 45) + 0.5) * 45, 34, false)); return zs.get(k); };
    const free = (x, z, m) => !this.jobs.some((b) => { const [w, d] = this.size(b); return x > b[1] - m && x < b[1] + w * T + m && z > b[2] - m && z < b[2] + d * T + m; });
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
  }

  // castle curtain wall with a gate to the south
  rampart(p, w) {
    const st = STYLES.castle, b = new Building(this.gfx, this.mats, p.name), parts = [], [X0, Z0, X1, Z1] = w.map((v) => v / T), l = p.lv;
    const add = (t, i, k, so) => { if (this.pieces.get(t, i, k, l)) return; const gate = t === WZ && k === Z1 && Math.abs(i * T + 2.5 - p.x) < 4, v = gate ? 'arch' : 'wall', q = this.pieces.add({ t, i, k, l, v, mat: 'stone', hp: 300 }); parts.push([q, (g) => wallGeo(g, t, i, k, l, v, st, so, { ground: 1, post0: 1, post1: 1 })]); const h = this.pieces.add({ t, i, k, l: l + 1, v: 'half', mat: 'stone', hp: 300 }); parts.push([h, (g) => { wallGeo(g, t, i, k, l + 1, 'half', st, so, {}); g.b = 1; const y = (l + 1) * L + 1; for (const u of [0.5, 2.5, 4.5]) { const x = t === WX ? i * T : i * T + u, z = t === WX ? k * T + u : k * T; g.box(x - (t === WX ? 0.16 : 0.5), y, z - (t === WX ? 0.5 : 0.16), x + (t === WX ? 0.16 : 0.5), y + 0.7, z + (t === WX ? 0.5 : 0.16), 6, st.out[1]); } }]); };
    for (let i = X0; i < X1; i++) { add(WZ, i, Z0, -1); add(WZ, i, Z1, 1); }
    for (let k = Z0; k < Z1; k++) { add(WX, X0, k, -1); add(WX, X1, k, 1); }
    b.finish(parts, p.x, p.y, p.z);
    this.buildings.push(b);
  }

  flushZones() { this.zones = this.zones.filter((z) => z.items.length); for (const z of this.zones) { let r = 4; for (const o of z.items) r = Math.max(r, Math.hypot(o.x - z.x, o.y - z.y, o.z - z.z) + 3); z.r = r; } }

  // ---------- drawing furniture: each area is melted into one mesh when you come near ----------
  melt(z, low) { const l = [false, true].map((g) => this.meld(z, low, g)).filter(Boolean); return l.length ? l : [EMPTY]; }

  meld(z, low, gear) {
    const G = [];
    let nv = 0, ni = 0;
    for (const o of z.items) { if (o.gone || !!A.geo[o.name].gear !== gear) continue; if (low && /^(rug|pic|mirror|pendant|fan|nightstand|coffee)/.test(o.name)) continue; const heavy = o.name === 'logpile' || o.name === 'haybale', g = A.geo[(low || heavy) && A.geo[`${o.name}~`] ? `${o.name}~` : o.name]; G.push([o, g]); nv += g.attributes.position.count; ni += g.index.count; }
    if (!nv) return null;
    const p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), u = new Uint16Array(nv * 2), c = new Uint8Array(nv * 4), ix = new Uint32Array(ni);
    let v = 0, q = 0;
    for (const [o, g] of G) {
      const P = g.attributes.position.array, N = g.attributes.normal.array, Uv = g.attributes.uv.array, C = g.attributes.acol.array, I = g.index.array, m = g.attributes.position.count, co = Math.cos(o.rot), si = Math.sin(o.rot), s = o.s;
      for (let i = 0; i < m; i++) {
        const a = P[i * 3] * s, b = P[i * 3 + 2] * s, w = v + i, id = Math.floor((Uv[i * 2] / 65535) * 8);
        p[w * 3] = o.x + a * co + b * si - z.x; p[w * 3 + 1] = o.y + P[i * 3 + 1] * s - z.y; p[w * 3 + 2] = o.z - a * si + b * co - z.z;
        const na = N[i * 4], nb = N[i * 4 + 2]; n[w * 4] = na * co + nb * si; n[w * 4 + 1] = N[i * 4 + 1]; n[w * 4 + 2] = -na * si + nb * co;
        u[w * 2] = Uv[i * 2]; u[w * 2 + 1] = Uv[i * 2 + 1] * o.amb;
        let r = C[i * 4], gg = C[i * 4 + 1], bb = C[i * 4 + 2];
        if (gear) { const k = C[i * 4 + 3] > 246 ? o.amb : 0; u[w * 2 + 1] = Uv[i * 2 + 1]; if (k) { r *= k; gg *= k; bb *= k; } else r = o.amb * 255; c[w * 4] = r; c[w * 4 + 1] = gg; c[w * 4 + 2] = bb; c[w * 4 + 3] = C[i * 4 + 3]; continue; }
        const t = id === 1 ? o.a : id === 2 ? o.b : null;
        if (t) { const sh = Math.min(1.5, (r * 0.3 + gg * 0.59 + bb * 0.11) / 255 / (id > 1 ? 0.078 : 0.245)) * 255; r = Math.min(255, t[0] * sh); gg = Math.min(255, t[1] * sh); bb = Math.min(255, t[2] * sh); }
        c[w * 4] = r; c[w * 4 + 1] = gg; c[w * 4 + 2] = bb; c[w * 4 + 3] = C[i * 4 + 3];
      }
      if (!low) o.at = [q, I.length, gear];
      for (let i = 0; i < I.length; i++) ix[q + i] = I[i] + v;
      v += m; q += I.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2, true)); g.setAttribute('acol', new THREE.BufferAttribute(c, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), z.r);
    const mk = (m, sc) => { const e = new THREE.Mesh(g, m); e.position.set(z.x, z.y, z.z); e.updateMatrix(); e.matrixWorld.copy(e.matrix); e.matrixAutoUpdate = false; sc.add(e); return e; };
    return { g, gear, mesh: mk(gear ? this.mats.gear : this.mats.prop, this.gfx.scene), twin: low ? null : mk(this.mats.propDepth, this.gfx.shadow) };
  }

  drop(z, k) { for (const m of z[k] || []) { if (!m.g) continue; this.gfx.scene.remove(m.mesh); if (m.twin) this.gfx.shadow.remove(m.twin); m.g.dispose(); } z[k] = null; }

  hideProp(o) {
    if (o.gone) return;
    o.gone = true;
    if (o.col) this.world.remove(o.col);
    if (o.signs) this.signs.hide(o.signs);
    const m = o.at && o.zone.full?.find((q) => q.g && q.gear === o.at[2]);
    if (m && o.at) { m.g.index.array.fill(0, o.at[0], o.at[0] + o.at[1]); m.g.index.addUpdateRange(o.at[0], o.at[1]); m.g.index.needsUpdate = true; }
    if (o.zone.lod) this.drop(o.zone, 'lod');
  }

  // furniture standing on a floor that broke
  floorGone(key) { const out = []; this.byCell ||= (() => { const m = new Map(); for (const z of this.zones) for (const o of z.items) if (o.cell) { m.has(o.cell) || m.set(o.cell, []); m.get(o.cell).push(o); } return m; })(); for (const o of this.byCell.get(key) || []) if (!o.gone) out.push(o); return out; }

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
const EMPTY = {};
const lohi = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
void HOLES;
