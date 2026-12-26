import * as THREE from 'three';
import { mat, smoothstep, lerp, clamp, tubeRings, capRings } from './meshbuilder.js';
import { PAT } from './charmat.js';
import { Clay, noise3 } from './sculpt.js';
import { DIM, W, torsoWeights, hakamaWeights } from './rig.js';
import { sculptHead, FACE_C } from './head.js';
import {
  detail, few, V3, hash, fract, folds, palette, touch, bodyPoint, gradient, band, plate, cord, bead, bar, lobes, toward, lin,
  torso, obi, straps, scarf, hakama, leg, sleeve, armguard, hand, katana, scabbards,
} from './samurai.js';

// ---------------------------------------------------------------------------
// The samurai's foes, sculpted with his tools over the same skeleton:
//  bandit  a road thief: straw rain cape, face cloth and headband, bare arms wound
//          in rags, a ragged knee-length hakama, a rusted sword;
//  ronin   a masterless soldier: iron hat, snarling half-mask, a laced breastplate
//          over a rust-red robe, one shoulder guard;
//  brute   a mercenary captain: horned helmet, demon mask, full laced armour, a
//          sword as long as he is tall.
// Meshes are coarser than his (detail.q): there may be six of them in the grass at once.
// ---------------------------------------------------------------------------

const PI = Math.PI;
const TAU = PI * 2;
const LAME = 1 / 22; // height of one row of armour: the shader draws its groove and laces to fit

function makePalette(o) {
  const M = palette(o);
  M.robe = mat(o.kimono, { rough: 0.9, trans: 0.06, bump: 0.3, pat: o.cloth === 'damask' ? PAT.brocade : PAT.weave });
  M.lame = mat(o.armorColor || '#3a0c0a', { rough: 0.34, metal: 0.15, rim: 0.8, pat: PAT.lames });
  M.lacquer2 = mat(o.lacquer || '#171111', { rough: 0.3, metal: 0.25, rim: 0.8, pat: PAT.armor });
  M.wrap = mat(o.wrap || '#4a3a2c', { rough: 0.95, bump: 0.35, trans: 0.05, pat: PAT.weave });
  M.mask = mat(o.mask || '#1b1c22', { rough: 0.95, bump: 0.4, trans: 0.05, pat: PAT.weave });
  M.menpo = mat(o.menpo || '#241c1a', { rough: 0.36, metal: 0.1, rim: 0.9, pat: PAT.armor });
  M.gold = mat('#c09040', { rough: 0.26, metal: 1, rim: 0.5 });
  M.tooth = mat('#cdbb94', { rough: 0.4, rim: 0.4, pat: PAT.bone });
  M.band = mat(o.band || '#b8b2a6', { rough: 0.9, bump: 0.3, trans: 0.2, pat: PAT.weave });
  M.rag = mat(o.rag || '#6e6250', { rough: 0.95, bump: 0.3, trans: 0.05, pat: PAT.weave });
  M.mino = mat(o.mino || '#8a7140', { rough: 0.95, trans: 0.3, rim: 1.1 });
  M.whisker = mat('#b9b0a2', { rough: 0.6, rim: 1.0, trans: 0.3 });
  if (o.steel) M.steel = mat(o.steel, { rough: 0.24, metal: 1, rim: 0.3, pat: PAT.hamon });
  return M;
}

export function sculptFoe(ctx, name) {
  const o = ctx.o;
  detail.q = 1.8;
  try {
    build({ ...ctx, M: makePalette(o), coarse: 1.8 }, name);
  } finally {
    detail.q = 1;
  }
}

function build(S, name) {
  if (name === 'bandit') {
    S.plain = true;
    S.hem = 0.3;
    S.ragged = 0.07;
    S.head = { hair: 0.62, cords: false, low: -0.05, stern: 1 };
    torso(S);
    obi(S);
    hakama(S);
    scarf(S);
    for (const side of [1, -1]) {
      leg(S, side);
      bareArm(S, side);
      shortSleeve(S, side);
      wraps(S, side);
      hand({ ...S, M: { ...S.M, glove: S.M.rag } }, side);
    }
    sculptHead(S);
    faceCloth(S);
    headCloth(S);
    headband(S);
    mino(S);
    katana(S);
    scabbards(S, { short: false });
  } else if (name === 'ronin') {
    S.hem = 0.2;
    S.plain = true;
    S.head = { hair: 0.6, cords: true, low: -0.05, stern: 1 };
    S.noEnd = true;
    torso(S);
    obi(S);
    hakama(S);
    scarf(S);
    for (const side of [1, -1]) {
      leg(S, side);
      sleeve(S, side);
      armguard(S, side);
      hand(S, side);
    }
    cuirass(S, { rows: 7, y0: 1.055, half: 1.75 });
    tassets(S, [[PI / 2, 0.42], [PI / 2 - 0.86, 0.36], [PI / 2 + 0.86, 0.36]], 4);
    sode(S, 1, { rows: 5, wide: 0.078 });
    sculptHead(S);
    menpo(S, { fangs: false, whiskers: true });
    jingasa(S);
    katana(S);
    scabbards(S);
  } else {
    S.build = 1.1;
    S.hem = 0.4;
    S.plain = true;
    S.head = { hair: 0, ears: false, cords: false, top: 0.05, low: -0.05, stern: 1 };
    S.noEnd = true;
    torso(S);
    obi(S);
    hakama(S);
    scarf(S);
    for (const side of [1, -1]) {
      leg(S, side);
      greave(S, side);
      sleeve(S, side);
      armguard(S, side);
      hand(S, side);
      sode(S, side, { rows: 6, wide: 0.105, out: 0.105 });
    }
    cuirass(S, { rows: 8, y0: 1.03, half: PI });
    tassets(S, Array.from({ length: 7 }, (_, k) => [PI / 2 + (k / 7) * TAU, 0.4]), 6);
    sculptHead(S);
    menpo(S, { fangs: true, whiskers: true });
    kabuto(S);
    katana(S, { len: 0.98, handle: 0.34, width: 0.036, sori: 0.034 });
    scabbards(S, { len: 0.98, short: false });
  }
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

// A closed strip of lens-shaped section along P(t) -> { p, n }: horns, ribbons, straw.
function strip(B, P, segs, w, h, m, weights, { taper = () => 1, tint = null, uvFn = null } = {}) {
  const pts = Array.from({ length: segs + 1 }, (_, k) => P(k / segs));
  const T = V3(0, 0, 0);
  const side = V3(0, 0, 0);
  const up = V3(0, 0, 0);
  const mid = pts.map((q) => q.p);
  const rings = pts.map(({ p, n }, k) => {
    T.subVectors(mid[Math.min(k + 1, segs)], mid[Math.max(k - 1, 0)]).normalize();
    side.crossVectors(T, n).normalize();
    up.crossVectors(side, T).normalize();
    const f = Math.max(taper(k / segs), 0.02);
    return [[-1, 0], [-0.55, 0.8], [0, 1], [0.55, 0.8], [1, 0], [0.55, -0.8], [0, -1], [-0.55, -0.8]]
      .map(([s, e]) => p.clone().addScaledVector(side, s * w * 0.5 * f).addScaledVector(up, e * h * 0.5 * Math.sqrt(f)));
  });
  B.grid(rings, m, weights, { outward: (p, j) => p.clone().sub(mid[j]), tint, uvFn });
}

// Thin flat things seen from both sides: a leaf of straw, the tail of a headband.
function leaf(B, P, segs, w, m, weights, taper, tint) {
  const pts = Array.from({ length: segs + 1 }, (_, k) => P(k / segs));
  const T = V3(0, 0, 0);
  const side = V3(0, 0, 0);
  const rings = pts.map(({ p, n }, k) => {
    T.subVectors(pts[Math.min(k + 1, segs)].p, pts[Math.max(k - 1, 0)].p).normalize();
    side.crossVectors(T, n).normalize();
    const f = Math.max(taper(k / segs), 0.03) * w * 0.5;
    return [p.clone().addScaledVector(side, -f), p.clone().addScaledVector(n, f * 0.35), p.clone().addScaledVector(side, f)];
  });
  B.grid(rings, m, weights, { closed: false, outward: (p, j) => pts[j].n, tint });
}

// Rows of small plates laced one over the next. P(u, v, off) -> { p, n }: u across 0..1,
// v = metres down from the top, off = metres out from what lies beneath.
function lames(S, P, { rows, cols, width, h = 0.009, weights, m = S.M.lame, edge = true }) {
  const { B } = S;
  const rings = [];
  const nn = [];
  const vs = [];
  // Each row stands proud at its foot, over the head of the next.
  for (let r = 0; r < rows; r++) for (const f of [0.02, 0.94, 0.985]) vs.push([(r + f) * LAME, r, f]);
  const us = [];
  if (edge) us.push([0, 0], [0.012, 0.8]);
  for (let i = 0; i <= cols; i++) us.push([lerp(edge ? 0.03 : 0, edge ? 0.97 : 1, i / cols), 1]);
  if (edge) us.push([0.988, 0.8], [1, 0]);
  for (const [v, , f] of vs) {
    const out = f > 0.97 ? 0.25 : lerp(0.45, 1, f / 0.94);
    rings.push(us.map(([u, k]) => {
      const { p, n } = P(u, v, h * out * k);
      nn.push(n);
      return p;
    }));
  }
  B.grid(rings, m, weights, {
    closed: false,
    outward: (p, j, i) => nn[j * us.length + i],
    // The groove the shader draws runs at the top of each row.
    uvFn: (u, v) => {
      const j = Math.round(v * (rings.length - 1));
      const i = Math.round(u * (us.length - 1));
      return [us[i][0] * width, -vs[j][0]];
    },
    tint: null,
  });
  // A bound edge along the foot.
  const foot = us.filter(([, k]) => k > 0).map(([u]) => P(u, rows * LAME - 0.001, h * 0.7).p);
  B.grid(tubeRings(foot, 0.0036, 5), S.M.lacquer2, weights);
}

// ---------------------------------------------------------------------------
// The bandit
// ---------------------------------------------------------------------------

// A bare arm: the cap of the shoulder, biceps and triceps, the forearm's two bellies.
function bareArm(S, side) {
  const { B, M, at } = S;
  const sd = side > 0 ? 'L' : 'R';
  const z = at(`arm${sd}`).z;
  const X = side * 0.192;
  const s = side;
  const c = new Clay();
  const m = { ...M.skin, rough: 0.5 };
  c.ell(s * 0.182, 1.375, z, 0.056, 0.066, 0.06, { m, k: 0.03 });
  c.cap([X, 1.34, z], [X, 1.14, z], 0.046, 0.036, { m, k: 0.03 });
  c.ell(X - s * 0.004, 1.255, z + 0.02, 0.031, 0.062, 0.03, { m, k: 0.018 });
  c.ell(X + s * 0.008, 1.27, z - 0.023, 0.03, 0.07, 0.026, { m, k: 0.018 });
  c.ell(X, 1.122, z - 0.012, 0.031, 0.03, 0.033, { m, k: 0.02 });
  c.cap([X, 1.12, z], [X, 0.9, z], 0.038, 0.025, { m, k: 0.025 });
  c.ell(X + s * 0.012, 1.065, z + 0.006, 0.031, 0.06, 0.033, { m, k: 0.02 });
  c.skin(B, [X - 0.085, 0.93, z - 0.08], [X + 0.085, 1.46, z + 0.08], 0.0125, {
    weights: (p) => {
      const d = 1.445 - p.y;
      const cl = 0.5 * (1 - smoothstep(0.01, 0.1, d));
      const f = smoothstep(DIM.UPPER_ARM - 0.01, DIM.UPPER_ARM + 0.085, d);
      return W([`clav${sd}`, cl * (1 - f)], [`arm${sd}`, (1 - cl) * (1 - f)], [`fore${sd}`, f]);
    },
    ao: 0.03,
    uv: (x, y, zz) => [9 + (x + zz) * 0.7, 9 + y],
    paint: (x, y, zz, n, { edge }) => {
      // Weathered: dirt in the creases, sun on the shoulder.
      const g = noise3(x * 24, y * 18, zz * 24);
      const k = 0.78 + 0.25 * edge + 0.18 * (g - 0.5);
      return [k * 1.02, k * (0.93 + 0.07 * g), k * (0.9 + 0.1 * g)];
    },
  });
}

// A sleeve torn off above the elbow, tied back with cord.
function shortSleeve(S, side) {
  const { B, M, at } = S;
  const sd = side > 0 ? 'L' : 'R';
  const z = at(`arm${sd}`).z;
  const X = side * 0.19;
  const rows = 11;
  const cols = 34;
  const rings = [];
  const shade = [];
  const at2 = (i, t, inset) => {
    const a = (i / cols) * TAU;
    const x0 = lerp(side * 0.13, X, smoothstep(0, 0.45, t));
    const y = lerp(1.452, 1.245, t) + (noise3(Math.cos(a) * 5 + side, 2, Math.sin(a) * 5) - 0.5) * 0.045 * smoothstep(0.7, 1, t) - Math.cos(a) * side * 0.03 * (1 - t);
    const f = folds(a * 6 + noise3(Math.cos(a) * 2, t * 4, side) * 5);
    const g = folds(t * 26 + Math.sin(a + 0.6) * 2);
    // Gathered under the cord two thirds of the way down.
    const tie = Math.exp(-(((t - 0.62) / 0.05) ** 2));
    const r = (lerp(0.05, 0.075, smoothstep(0, 0.4, t)) + 0.012 * smoothstep(0.62, 1, t) + 0.01 * f * smoothstep(0.1, 0.5, t) + 0.006 * g * smoothstep(0.1, 0.4, t)) * (1 - 0.13 * tie) - inset;
    return [V3(x0 + Math.cos(a) * r, y, z + Math.sin(a) * r * 1.02), 0.55 + 0.6 * f - 0.3 * tie];
  };
  for (let j = 0; j <= rows; j++) {
    rings.push(Array.from({ length: cols }, (_, i) => {
      const [p, s] = at2(i, j / rows, 0);
      shade.push(s);
      return p;
    }));
  }
  rings.push(Array.from({ length: cols }, (_, i) => at2(i, 1, 0.006)[0]), Array.from({ length: cols }, (_, i) => at2(i, 0.82, 0.014)[0]));
  const weights = (p) => {
    const cl = 0.6 * (1 - smoothstep(1.43, 1.34, p.y));
    return W([`clav${sd}`, cl], [`arm${sd}`, 1 - cl]);
  };
  const base = B.count;
  B.grid(rings, M.robe, weights, { outward: (p, j) => (j <= rows ? V3(p.x - X, 0.02, p.z - z) : V3(X - p.x, 0, z - p.z)) });
  for (let j = 0; j < rings.length; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(base + j * (cols + 1) + i) * 3 + k] *= j > rows ? 0.35 : shade[j * cols + (i % cols)];
  const ring = Array.from({ length: 21 }, (_, k) => at2((k / 20) * cols, 0.62, -0.004)[0]);
  B.grid(tubeRings(ring, 0.0045, 6), M.cord, weights, { tint: (p) => 0.7 + 0.45 * Math.abs(Math.sin((p.x + p.y + p.z) * 330)) });
}

// Rags wound from the wrist to below the elbow, an end working loose.
function wraps(S, side) {
  const { B, M, at } = S;
  const sd = side > 0 ? 'L' : 'R';
  const el = at(`fore${sd}`);
  const rings = [];
  const shade = [];
  const cols = 22;
  const P = (a, d, off = 0) => {
    const f = fract(d / 0.028 + (a / TAU) * side);
    const r = lerp(0.049, 0.032, smoothstep(0.05, 0.23, d)) + 0.0042 * (1 - f) * smoothstep(0, 0.15, f) + 0.002 * noise3(Math.cos(a) * 3, d * 60, Math.sin(a) * 3) + off;
    return [V3(el.x + Math.cos(a) * r, el.y - d, el.z + 0.002 + Math.sin(a) * r), f];
  };
  for (let j = 0; j <= 26; j++) {
    rings.push(Array.from({ length: cols }, (_, i) => {
      const [p, f] = P((i / cols) * TAU, lerp(0.062, 0.246, j / 26));
      shade.push(lerp(0.42, 1.05, smoothstep(0, 0.3, f)) * (0.85 + 0.3 * hash(j * 0.21 + side)));
      return p;
    }));
  }
  const base = B.count;
  B.grid(rings, M.rag, `fore${sd}`, { outward: (p) => V3(p.x - el.x, 0, p.z - el.z) });
  for (let j = 0; j <= 26; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(base + j * (cols + 1) + i) * 3 + k] *= shade[j * cols + (i % cols)];
  const a0 = side > 0 ? -0.8 : PI + 0.8;
  const s0 = P(a0, 0.085, 0.004)[0];
  leaf(B, (t) => ({ p: s0.clone().add(V3(side * 0.02 * t, -0.085 * t, -0.03 * t * t)), n: V3(side, 0.1, -0.4).normalize() }), 5, 0.021, M.rag, `fore${sd}`, (t) => 1 - 0.35 * t, () => 0.85);
}

// Points on the face, smoothed over nose and hollows as cloth would be. th: bearing
// (pi/2 = front); y in face coordinates.
function overFace(S, th, y, off) {
  const f = S.face;
  const dir = V3(Math.cos(th), 0, Math.sin(th));
  const r0 = touch(f, V3(0, y, 0), dir, off, 0.2);
  const low = smoothstep(-0.05, -0.135, y);
  const hull = 1 / Math.hypot(Math.cos(th) / 0.0785, Math.max(Math.sin(th), 0) / lerp(0.112, 0.094, low), Math.min(Math.sin(th), 0) / 0.1);
  return Math.max(r0, hull * lerp(1, 0.88, low)) + 0;
}

const headAt = (S) => S.bind.head.clone().add(FACE_C);

// A cloth tied over nose and mouth.
function faceCloth(S) {
  const { B, M } = S;
  const O = headAt(S);
  const rows = 13;
  const cols = 44;
  const rings = [];
  const shade = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    rings.push(Array.from({ length: cols + 1 }, (_, i) => {
      const u = (i / cols) * 2 - 1;
      const th = PI / 2 - u * 2.05;
      const front = Math.exp(-((u / 0.16) ** 2));
      const y = lerp(-0.008 - 0.012 * (1 - front) + 0.012 * u * u, -0.145 + 0.03 * u * u, t);
      // Drawn back to the knot: creases fanning from behind the ears, slack at the chin.
      const f = folds((t * 5.2 + 0.4 * Math.abs(u)) * (1.4 + 1.4 * Math.abs(u)) + noise3(u * 4, t * 3, 5) * 4);
      const lift = 0.0035 * f * smoothstep(0.02, 0.2, t) * smoothstep(0.0, 0.5, Math.abs(u) + 0.15);
      shade.push(0.55 + 0.6 * f + 0.1 * (1 - t));
      const r = overFace(S, th, y, 0.0035) + lift + 0.002;
      return V3(Math.cos(th) * r, y, Math.sin(th) * r).add(O);
    }));
  }
  // The top edge folded in.
  rings.unshift(rings[0].map((p) => p.clone().sub(O).multiply(V3(0.965, 1, 0.965)).add(V3(0, 0.0015, 0)).add(O)));
  const base = B.count;
  B.grid(rings, M.mask, (p) => {
    const k = smoothstep(O.y - 0.13, O.y - 0.09, p.y);
    return W(['head', 0.5 + 0.5 * k], ['neck', 0.5 - 0.5 * k]);
  }, { closed: false, outward: (p) => V3(p.x - O.x, 0, p.z - O.z) });
  for (let j = 0; j < rings.length; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(base + j * (cols + 1) + i) * 3 + k] *= j === 0 ? 0.5 : shade[(j - 1) * (cols + 1) + i];
}

// A cloth over the crown, tied down by the headband: puckered where it is gathered,
// slack above.
function headCloth(S) {
  const { B, M } = S;
  const O = headAt(S);
  const C = V3(0, 0.035, -0.012);
  const rows = 12;
  const cols = 44;
  const rings = [];
  const shade = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    rings.push(Array.from({ length: cols }, (_, i) => {
      const th = (i / cols) * TAU;
      const el = lerp(-0.12, PI / 2 - 0.03, t);
      const dir = V3(Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el));
      const r = touch(S.face, C, dir, 0.0125, 0.2);
      const f = folds(th * 5.5 + noise3(dir.x * 3, dir.y * 3, dir.z * 3) * 6);
      const g = folds((dir.x * 1.5 + dir.y) * 16 + noise3(dir.x * 4, dir.y * 4, dir.z * 4 + 9) * 5);
      const loose = 0.006 * smoothstep(0.05, 0.4, t);
      shade.push(0.55 + 0.35 * f + 0.25 * g);
      return C.clone().addScaledVector(dir, r + loose + 0.0045 * f * smoothstep(0.75, 0.1, t) + 0.0045 * g * smoothstep(0.15, 0.5, t)).add(O);
    }));
  }
  const base = B.count;
  B.grid(rings, M.wrap, 'head', { outward: (p) => p.clone().sub(O).sub(C) });
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(base + j * (cols + 1) + i) * 3 + k] *= shade[j * cols + (i % cols)];
}

// A long strip of cloth round the brow, an iron plate riveted on its front, knotted
// behind with its two tails flying.
function headband(S) {
  const { B, M, bind } = S;
  const O = headAt(S);
  const P = (th, dy = 0, off = 0.0125) => {
    off += 0.004;
    const dir = V3(Math.cos(th), 0, Math.sin(th));
    const y = 0.038 + 0.01 * Math.sin(th) + dy;
    const r = touch(S.face, V3(0, y, 0), dir, off, 0.2);
    return { p: V3(dir.x * r, y, dir.z * r).add(O), n: V3(dir.x, 0.18, dir.z).normalize() };
  };
  for (const [dy, off] of [[0.007, 0.0115], [-0.006, 0.013]]) band(B, (t) => P(PI / 2 + t * TAU, dy + 0.003 * Math.sin(t * 9), off), 44, 0.021, 0.0038, M.band, 'head', { tint: (p) => 0.75 + 0.4 * noise3(p.x * 50, p.y * 160, p.z * 50) });
  plate(B, (u, v) => P(PI / 2 + lerp(0.62, -0.62, u), lerp(0.0165, -0.0165, v), 0.0175), 8, 3, 0.003, M.iron, 'head', { bevel: 0.1, uvScale: [0.09, 0.03] });
  for (const [u, dy] of [[0.55, 0.011], [0.55, -0.011], [-0.55, 0.011], [-0.55, -0.011]]) bead(B, P(PI / 2 + u, dy, 0.021).p, 0.0026, M.brass, 'head');
  // The mark of the band he left, scratched through.
  const a = P(PI / 2 + 0.3, 0.006, 0.0215).p;
  const b = P(PI / 2 - 0.3, -0.004, 0.0215).p;
  cord(B, [a, a.clone().lerp(b, 0.5).add(V3(0, 0, 0.004)), b], 0.0011, M.brass, 'head', { segs: 4 });
  const K = P(-PI / 2, 0, 0.02).p;
  bead(B, K, 0.0125, M.band, 'head', 0.8);
  for (const s of [1, -1]) {
    const w = (p) => {
      const k = smoothstep(K.y, K.y - 0.09, p.y);
      return W(['head', 1 - k], ['tail', k]);
    };
    leaf(B, (t) => ({ p: K.clone().add(V3(s * (0.008 + 0.035 * t) + 0.006 * Math.sin(t * 7), 0.004 - 0.2 * t, -0.014 - 0.05 * t + 0.012 * Math.sin(t * 6 + s))), n: V3(s * 0.4, 0.1, -1).normalize() }), 9, 0.027, M.band, w, (t) => (t > 0.94 ? 0.6 : 1), (p) => 0.75 + 0.35 * noise3(p.x * 60, p.y * 40, p.z * 60));
  }
}

// The rain cape: bundles of rice straw knotted in three tiers, each lying over the next.
function mino(S) {
  const { B, M, body } = S;
  const form = new Clay();
  form.prims.push(...body.prims);
  form.cap([0, 1.42, -0.02], [0, 1.56, -0.012], 0.08, 0.072, { m: M.robe, k: 0.05 });
  for (const s of [1, -1]) form.cap([s * 0.15, 1.41, -0.017], [s * 0.205, 1.26, -0.017], 0.078, 0.096, { m: M.robe, k: 0.06 });
  const C = V3(0, 1.35, -0.02);
  const span = 2.35;
  const N = 48;
  // Lines running from the collar down over the shoulders, by bearing (0 = behind him).
  const lines = Array.from({ length: N + 1 }, (_, i) => {
    const a = lerp(-span, span, i / N);
    const out = V3(Math.sin(a), 0, -Math.cos(a));
    const line = [];
    let wide = 0;
    for (let k = 0; k <= 30; k++) {
      const el = lerp(1.02, -1.0, k / 30);
      const dir = V3(out.x * Math.cos(el), Math.sin(el), out.z * Math.cos(el));
      const r = touch(form, C, dir, 0.02, 0.45) * Math.cos(el);
      wide = Math.max(wide, r);
      line.push(V3(C.x + out.x * wide, C.y + wide * Math.tan(el), C.z + out.z * wide));
    }
    const len = [0];
    for (let k = 1; k < line.length; k++) len.push(len[k - 1] + line[k].distanceTo(line[k - 1]));
    return { line, len, out };
  });
  const on = (a, s, off) => {
    const f = clamp((a + span) / (2 * span), 0, 0.9999) * N;
    const i = Math.floor(f);
    const take = ({ line, len }) => {
      const q = Math.min(Math.max(s, 0), len[len.length - 1] - 1e-4);
      let k = 1;
      while (len[k] < q) k++;
      return line[k - 1].clone().lerp(line[k], (q - len[k - 1]) / (len[k] - len[k - 1]));
    };
    const p = take(lines[i]).lerp(take(lines[i + 1]), f - i);
    const out = V3(Math.sin(a), 0, -Math.cos(a));
    return p.addScaledVector(out, off).add(V3(0, off * 0.4 * smoothstep(0.12, 0, s), 0));
  };
  const weights = (p) => {
    const ax = Math.abs(p.x);
    const outer = smoothstep(0.1, 0.26, ax);
    const s = p.x > 0 ? 'L' : 'R';
    return W(['chest', 1 - outer * 0.78], [`clav${s}`, outer * 0.4], [`arm${s}`, outer * 0.38 * smoothstep(1.5, 1.36, p.y)]);
  };
  // Beneath: a matted sheet, so nothing shows between the straws.
  const rows = [];
  for (let j = 0; j <= 9; j++) rows.push(Array.from({ length: 57 }, (_, i) => {
    const a = lerp(-span, span, i / 56);
    return on(a, (j / 9) * (0.36 + 0.03 * Math.cos(a)), 0.004 + 0.006 * (j / 9) + 0.004 * hash(i * 3 + j));
  }));
  B.grid(rows, M.mino, weights, { closed: false, outward: (p) => V3(p.x, 0.03, p.z + 0.02), tint: (p) => 0.3 + 0.35 * noise3(p.x * 70, p.y * 9, p.z * 70) });
  // The straw itself.
  let id = 0;
  for (const [s0, len, count, lift] of [[0.21, 0.25, 92, 0.012], [0.1, 0.22, 84, 0.019], [0.012, 0.19, 74, 0.026]]) {
    for (let k = 0; k < count; k++) {
      id++;
      const a = lerp(-span + 0.03, span - 0.03, (k + 0.8 * hash(id)) / count);
      const l = len * (0.72 + 0.5 * hash(id + 0.31)) * (1 - 0.18 * smoothstep(1.5, span, Math.abs(a)));
      const drift = (hash(id + 0.57) - 0.5) * 0.24;
      const curl = 0.012 + 0.05 * hash(id + 0.77) ** 2;
      const n = V3(Math.sin(a), 0.25, -Math.cos(a)).normalize();
      const shade = 0.55 + 0.75 * hash(id + 0.13);
      leaf(B, (t) => ({ p: on(a + drift * t, s0 + l * t, lift + curl * t * t + 0.004 * hash(id + 0.9)), n }), 4, 0.015 + 0.01 * hash(id + 0.41), M.mino, weights, (t) => (1 - t ** 3) * (0.7 + 0.3 * t), (p) => shade);
    }
  }
  // The rope it hangs from, tied at the throat.
  const rope = Array.from({ length: 25 }, (_, k) => on(lerp(-span, span, k / 24), 0.018, 0.03));
  B.grid(tubeRings(rope, 0.0085, 7), M.straw, weights, { tint: (p) => 0.65 + 0.5 * Math.abs(Math.sin((p.x * 1.2 + p.y + p.z) * 190)) });
  const e0 = rope[0];
  const e1 = rope[24];
  const mid = e0.clone().add(e1).multiplyScalar(0.5).add(V3(0, -0.02, 0.022));
  cord(B, [e0, mid.clone().add(V3(-0.02, 0.01, 0)), mid], 0.0065, M.straw, 'chest', { twist: 190 });
  cord(B, [e1, mid.clone().add(V3(0.02, 0.01, 0)), mid], 0.0065, M.straw, 'chest', { twist: 190 });
  bead(B, mid, 0.012, M.straw, 'chest');
  for (const s of [1, -1]) cord(B, [mid, mid.clone().add(V3(s * 0.018, -0.04, 0.012)), mid.clone().add(V3(s * 0.022, -0.1, 0.008))], 0.0048, M.straw, 'chest', { twist: 190 });
}

// ---------------------------------------------------------------------------
// Armour
// ---------------------------------------------------------------------------

// Laced rows round the chest, half: how far round it reaches (radians either side of the
// front), a smooth plate across the top, straps over the shoulders.
function cuirass(S, { rows, y0, half }) {
  const { B, M, body } = S;
  const top = y0 + rows * LAME;
  const whole = half > 3;
  // Stands off the robe more at the waist than at the chest: it is made of plates.
  const P = (th, y, off) => bodyPoint(body, th, y, 0.017 + 0.007 * Math.sin(clamp((y - y0) / (top - y0), 0, 1) * PI) + off);
  lames(S, (u, v, off) => P(PI / 2 + (u * 2 - 1) * half, top - v, off), { rows, cols: whole ? 40 : 26, width: half * 2 * 0.15, weights: torsoWeights, edge: !whole });
  // The breastplate, and the same behind.
  for (const c of whole ? [PI / 2, -PI / 2] : [PI / 2]) {
    const up = c > 0 ? 0.055 : 0.07;
    const Q = (u, v) => {
      const q = u * 2 - 1;
      const w = P(c + q * lerp(0.98, 0.72, v), top - 0.006 + up * v * (1 - 0.22 * (1 - q * q)), 0.006);
      return w;
    };
    plate(B, (u, v) => Q(1 - u, v), 10, 3, 0.006, M.lacquer2, torsoWeights, { bevel: 0.05, crown: 0.002, uvScale: [0.3, 0.08] });
    const rim = Array.from({ length: 19 }, (_, k) => Q(k / 18, 1).p.addScaledVector(Q(k / 18, 1).n, 0.004));
    B.grid(tubeRings(rim, 0.0042, 6), M.gold, torsoWeights);
    for (const u of [0.1, 0.5, 0.9]) bead(B, Q(u, 0.45).p.addScaledVector(Q(u, 0.45).n, 0.008), 0.005, M.gold, torsoWeights(Q(u, 0.45).p));
  }
  // Shoulder straps.
  for (const s of [1, -1]) {
    const c = V3(s * 0.112, 1.34, -0.005);
    const over = (t) => {
      const a = lerp(0.15, PI - 0.2, t);
      const dir = V3(0, Math.sin(a), Math.cos(a));
      const r = touch(body, c, dir, 0.014, 0.3);
      const p = c.clone().addScaledVector(dir, r);
      return { p, n: gradient(body, p.x, p.y, p.z) };
    };
    band(B, over, 18, 0.05, 0.009, M.strap, torsoWeights);
    // With no plate behind, they run on down and cross to the sides of the breastplate.
    if (!whole) band(B, (t) => bodyPoint(body, -PI / 2 + s * lerp(0.62, -1.28, t), lerp(1.425, 1.12, t), 0.012 + (s > 0 ? 0.006 * Math.sin(t * PI) : 0)), 26, 0.042, 0.006, M.strap, torsoWeights);
    // The toggle that holds it.
    const k = over(0.1);
    cord(B, [k.p.clone().add(V3(-0.02, 0, 0)).addScaledVector(k.n, 0.012), k.p.clone().add(V3(0.02, 0, 0)).addScaledVector(k.n, 0.012)], 0.005, M.gold, torsoWeights(k.p), { segs: 8 });
  }
  // A cord round the waist of it.
  const pts = Array.from({ length: 37 }, (_, k) => P(PI / 2 + ((k / 36) * 2 - 1) * Math.min(half, PI), y0 + 0.02, 0.013).p);
  B.grid(tubeRings(pts, 0.0055, 6), M.knot, torsoWeights, { tint: (p) => 0.7 + 0.45 * Math.abs(Math.sin((p.x * 1.2 + p.z + p.y * 2) * 300)) });
}

// Skirt panels hung by cords from the foot of the cuirass, swinging with the thighs.
// list: [bearing, half width in radians]
function tassets(S, list, rows) {
  const { B, body } = S;
  const b = S.build || 1;
  const y0 = 0.985;
  const at = (th, y, off) => {
    const t = clamp((1.0 - y) / 0.5, 0, 1);
    const a = lerp(0.172, 0.27, t) * b;
    const z = (Math.sin(th) > 0 ? lerp(0.138, 0.2, t) : lerp(0.132, 0.205, t)) * b;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const p = V3(a * Math.sign(c) * Math.abs(c) ** 0.92, y, z * Math.sign(s) * Math.abs(s) ** 0.92);
    const n = V3(c / a, 0.9, s / z).normalize();
    n.y = 0.22;
    n.normalize();
    return { p: p.addScaledVector(n, 0.016 + off), n };
  };
  for (const [th, half] of list) {
    // Flatter across than the body is round.
    const P = (u, v, off) => {
      const q = u * 2 - 1;
      const m = at(th + q * half, y0 - v, off);
      m.p.lerp(at(th - half, y0 - v, off).p.lerp(at(th + half, y0 - v, off).p, u), 0.3);
      return m;
    };
    lames(S, P, { rows, cols: 4, width: half * 0.4, h: 0.01, weights: hakamaWeights });
    for (const u of [0.2, 0.5, 0.8]) {
      const e = P(u, 0.004, 0.006).p;
      const s = bodyPoint(body, th + (u * 2 - 1) * half, 1.045, 0.022).p;
      cord(B, [s, s.clone().lerp(e, 0.5).add(V3(0, 0, 0)), e], 0.0042, S.M.knot, 'hips', { segs: 5, twist: 300 });
    }
  }
}

// A shoulder guard: a broad curtain of rows under a gilded cap board.
function sode(S, side, { rows, wide, out = 0.086 }) {
  const { B, M, at } = S;
  const sd = side > 0 ? 'L' : 'R';
  const sh = at(`arm${sd}`);
  const y0 = 1.462;
  const P = (u, v, off) => {
    const q = (u * 2 - 1) * side;
    const x = sh.x + side * (out - 0.42 * wide * q * q * 1.4 + 0.12 * v - 0.055 * smoothstep(0.03, -0.02, v));
    const p = V3(x, y0 - v, sh.z + q * wide * (1 + 0.5 * v));
    const n = V3(side, 0.16, q * 0.85).normalize();
    return { p: p.addScaledVector(n, off), n };
  };
  const w = W([`clav${sd}`, 0.45], [`arm${sd}`, 0.55]);
  lames(S, P, { rows, cols: 6, width: wide * 2.1, h: 0.01, weights: w });
  plate(B, (u, v) => P(u, lerp(-0.02, 0.012, v), 0.007), 8, 3, 0.006, M.lacquer2, w, { bevel: 0.08, uvScale: [0.2, 0.04] });
  B.grid(tubeRings(Array.from({ length: 13 }, (_, k) => P(k / 12, -0.02, 0.008).p), 0.0042, 6), M.gold, w);
  for (const u of [0.18, 0.82]) {
    bead(B, P(u, -0.004, 0.0145).p, 0.0048, M.gold, w);
    const a = P(u, -0.018, 0.004).p;
    cord(B, [a, V3(sh.x - side * 0.02, 1.468, a.z * 0.8 + sh.z * 0.2), V3(sh.x - side * 0.075, 1.462, sh.z + (a.z - sh.z) * 0.4)], 0.0048, M.knot, W([`clav${sd}`, 0.8], [`arm${sd}`, 0.2]), { segs: 6, twist: 300 });
  }
}

// Shin guards: five splints over the wrappings and a cop over the knee.
function greave(S, side) {
  const { B, M, at } = S;
  const sd = side > 0 ? 'L' : 'R';
  const o = at(`shin${sd}`);
  const bone = `shin${sd}`;
  const P = (a, d, off) => {
    const th = PI / 2 + a;
    const r = lerp(0.064, 0.05, smoothstep(0.1, 0.36, d)) + 0.006 * smoothstep(0.02, 0.12, d) * smoothstep(0.3, 0.16, d) + off;
    return { p: V3(o.x + Math.cos(th) * r, o.y - d, o.z - 0.004 + Math.sin(th) * r * 1.08), n: V3(Math.cos(th), 0.05, Math.sin(th)).normalize() };
  };
  for (let k = -2; k <= 2; k++) plate(B, (u, v) => P(-k * 0.5 + (0.5 - u) * 0.42, lerp(0.07, 0.35 - 0.012 * Math.abs(k), v), 0.002), 3, 7, 0.0055, M.lacquer2, bone, { bevel: 0.1, crown: 0.003, uvScale: [0.04, 0.28] });
  for (const d of [0.105, 0.315]) band(B, (t) => P(t * TAU, d, 0.007), 26, 0.02, 0.0045, M.strap, bone);
  const knee = (u, v) => {
    const a = (0.5 - u) * 2.1;
    const q = P(a, lerp(-0.03, 0.062, v), 0.012 + 0.016 * Math.cos(a * 0.9) * Math.sin(clamp(v, 0, 1) * PI));
    return q;
  };
  plate(B, knee, 8, 6, 0.006, M.lacquer2, bone, { bevel: 0.08, crown: 0.004, uvScale: [0.12, 0.1] });
  B.grid(tubeRings(Array.from({ length: 13 }, (_, k) => knee(k / 12, 1).p), 0.004, 6), M.gold, bone);
}

// ---------------------------------------------------------------------------
// Masks and helmets
// ---------------------------------------------------------------------------

// A half mask of iron: hooked nose, creased cheeks, a snarl full of teeth, whiskers of
// horsehair; rows of plates guard the throat below it.
function menpo(S, { fangs, whiskers }) {
  const { B, M, face } = S;
  const O = headAt(S);
  const place = new THREE.Matrix4().makeTranslation(O.x, O.y, O.z);
  const c = new Clay({ mirror: true });
  const m = M.menpo;
  // Follows the face from under the eyes to the chin and back along the jaw.
  const upper = (x) => -0.0135 - 0.012 * smoothstep(0.012, 0.03, x) + 0.014 * smoothstep(0.045, 0.072, x);
  c.fn((x, y, z) => {
    const d = Math.abs(face.at(face.prims, x, y, z) - 0.0062) - 0.0026;
    return Math.max(d, y - upper(Math.abs(x)), -0.128 - y, 0.004 - z);
  }, 0, -0.07, 0.05, 0.12, { m, k: 0.002 });
  c.cap([0, -0.008, 0.0985], [0, -0.036, 0.1185], 0.0066, 0.0088, { m, k: 0.008 }); // nose
  c.ell(0, -0.0415, 0.118, 0.0092, 0.008, 0.0095, { m, k: 0.006 });
  c.ell(0.0125, -0.0445, 0.106, 0.0075, 0.007, 0.0105, { m, k: 0.006 });
  c.ell(0.0085, -0.052, 0.113, 0.0036, 0.003, 0.0055, { sub: true, k: 0.002 });
  c.cap([0.017, -0.039, 0.1], [0.045, -0.076, 0.073], 0.0062, 0.0055, { m, k: 0.007 }); // the creases of the snarl
  c.cap([0.026, -0.03, 0.094], [0.056, -0.058, 0.066], 0.0055, 0.0055, { m, k: 0.007 });
  c.ell(0.041, -0.031, 0.077, 0.0165, 0.0115, 0.0145, { m, k: 0.012 }); // cheekbone
  c.ell(0, -0.108, 0.087, 0.02, 0.0145, 0.0145, { m, k: 0.012 }); // chin
  c.cap([0, -0.0615, 0.106], [0.027, -0.0665, 0.0905], 0.0052, 0.0045, { m, k: 0.005 }); // lips drawn back
  c.cap([0, -0.0925, 0.1], [0.0245, -0.0875, 0.0875], 0.0052, 0.0045, { m, k: 0.005 });
  c.ell(0, -0.077, 0.108, 0.0275, 0.0108, 0.03, { sub: true, k: 0.003 });
  c.maxRelief = 0.002;
  c.relief = (x, y, z) => 0.0007 * (noise3(x * 190, y * 190, z * 190) - 0.5);
  c.skin(B, [-0.088, -0.136, -0.002], [0.088, 0.01, 0.136], 0.0052, {
    matrix: place,
    weights: 'head',
    ao: 0.014,
    paint: (x, y, z, n, { edge }) => {
      // The lips and the creases are picked out; lacquer worn through on the ridges.
      const lip = Math.exp(-(((Math.abs(y + 0.077) - 0.0145) / 0.0045) ** 2)) * smoothstep(0.03, 0.022, Math.abs(x)) * smoothstep(0.08, 0.092, z);
      const w = 0.55 + 0.75 * edge;
      return fangs ? [w * (1 + lip * 0.5), w * (1 + lip * 1.6), w * (1 + lip * 0.6)] : [w * (1 + 1.6 * lip), w * (1 + 0.5 * lip), w * (1 + 0.4 * lip)];
    },
  });
  // Dark behind the teeth.
  const back = new THREE.SphereGeometry(1, 12, 8);
  back.scale(0.025, 0.011, 0.008);
  B.add(back, mat('#0a0505', { rough: 0.9 }), 'head', { matrix: new THREE.Matrix4().makeTranslation(O.x, O.y - 0.077, O.z + 0.084) });
  for (const up of [1, -1]) {
    for (let k = 0; k < 6; k++) {
      const x = (k - 2.5) * 0.0078;
      const fang = fangs && (k === 0 || k === 5) ? 1 : 0;
      const g = new THREE.SphereGeometry(1, 5, 4);
      g.scale(0.0036, 0.0058 + 0.006 * fang, 0.0032);
      B.add(g, fangs ? M.gold : M.tooth, 'head', { matrix: new THREE.Matrix4().makeTranslation(O.x + x, O.y - 0.077 + up * (0.0072 - 0.004 * fang), O.z + 0.0975 - x * x * 10 - (up < 0 ? 0.003 : 0)) });
    }
  }
  if (whiskers) {
    // Horsehair on the lip and chin.
    for (const s of [1, -1]) {
      for (let k = 0; k < 8; k++) {
        const h = hash(k + (s > 0 ? 0 : 20));
        const a = V3(s * (0.004 + 0.0028 * k), -0.0585 - 0.0006 * k, 0.1115 - 0.0016 * k).add(O);
        const e = a.clone().add(V3(s * (0.026 + 0.02 * h), -0.03 - 0.03 * h, -0.012 - 0.012 * h));
        B.grid(tubeRings([a, a.clone().lerp(e, 0.45).add(V3(s * 0.008, 0.009, 0.004)), e], (t) => 0.0017 * (1 - 0.8 * t), 4), M.whisker, 'head', { tint: () => 0.7 + 0.5 * h });
      }
    }
    for (let k = 0; k < 9; k++) {
      const h = hash(k + 50);
      const a = V3((k - 4) * 0.0036, -0.116, 0.092 - Math.abs(k - 4) * 0.001).add(O);
      const e = a.clone().add(V3((h - 0.5) * 0.02, -0.045 - 0.03 * h, 0.012));
      B.grid(tubeRings([a, a.clone().lerp(e, 0.5).add(V3(0, -0.004, 0.006)), e], (t) => 0.002 * (1 - 0.8 * t), 4), M.whisker, 'head', { tint: () => 0.7 + 0.5 * h });
    }
  }
  // The throat guard.
  const P = (u, v, off) => {
    const th = PI / 2 + (0.5 - u) * 3.5;
    const r = 0.078 + 0.42 * v + off;
    return { p: V3(Math.cos(th) * r, -0.108 - v, Math.sin(th) * r * 1.06 + 0.012).add(O), n: V3(Math.cos(th), 0.5, Math.sin(th)).normalize() };
  };
  lames(S, P, { rows: 2, cols: 12, width: 0.34, h: 0.007, weights: (p) => {
    const k = smoothstep(O.y - 0.2, O.y - 0.11, p.y);
    return W(['head', 0.35 + 0.65 * k], ['neck', 0.65 * (1 - k)]);
  } });
}

// A foot soldier's hat of folded iron: eight pressed ridges, a rolled rim, a gilt crest.
function jingasa(S) {
  const { B, M, T } = S;
  const H = T('hat', 0, 0.018, -0.002);
  const R = 0.236;
  const rows = 8;
  const cols = 48;
  const at = (a, t, under = 0) => {
    const r = R * t;
    const rib = Math.cos(a * 8) ** 2;
    const y = 0.112 * (1 - Math.pow(t, 0.82)) - 0.004 * t * t + 0.005 * rib ** 6 * smoothstep(0, 0.3, t) * smoothstep(1.0, 0.75, t) - under;
    return V3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(H);
  };
  const ring = (t, u) => Array.from({ length: cols }, (_, i) => at((i / cols) * TAU, t, u));
  const outer = [];
  for (let j = 0; j <= rows; j++) outer.push(ring(Math.max(j / rows, 0.012), 0));
  const wear = (p) => 0.75 + 0.6 * noise3(p.x * 26, p.y * 40, p.z * 26) ** 2;
  B.grid(outer, M.lacquer2, 'hat', { outward: () => V3(0, 1, 0), tint: wear, uvFn: (u, v) => [u * 0.9, v * 0.24] });
  B.grid([0.02, 0.3, 0.6, 0.85, 1].map((t) => ring(t, 0.006)), M.lacquer2, 'hat', { outward: () => V3(0, -1, 0), tint: () => 0.45, uvFn: (u, v) => [u * 0.9, v * 0.24] });
  const rim = ring(1, 0.002);
  rim.push(rim[0].clone());
  B.grid(tubeRings(rim, 0.0052, 6), M.iron, 'hat');
  for (let k = 0; k < 8; k++) for (const t of [0.4, 0.85]) bead(B, at(((k + 0.5) / 8) * TAU, t, -0.0008), 0.0036, M.brass, 'hat', 0.7);
  bead(B, at(0, 0.0, 0), 0.0125, M.brass, 'hat', 0.8);
  // The crest: a crescent over a disc, leaning back with the slope.
  const c = at(PI / 2, 0.55, 0);
  const lean = new THREE.Matrix4().makeRotationX(-0.42).setPosition(c.x, c.y + 0.012, c.z + 0.004);
  B.add(lobes([[0, 0.003], [0.014, 0.003], [0.017, 0.0015], [0.017, -0.003], [0, -0.003]], 24, 0), M.gold, 'hat', { matrix: lean });
  strip(B, (t) => {
    const a = lerp(-2.45, -0.69, t);
    return { p: V3(Math.cos(a) * 0.046, Math.sin(a) * 0.046 + 0.024, 0).applyMatrix4(lean), n: V3(0, 0.4, 1).normalize() };
  }, 14, 0.015, 0.005, M.gold, 'hat', { taper: (t) => Math.sin(clamp(t, 0.02, 0.98) * PI) ** 0.6 });
  // The padded ring it sits on.
  const pad = Array.from({ length: 25 }, (_, k) => V3(Math.cos((k / 24) * TAU) * 0.092, -0.012, Math.sin((k / 24) * TAU) * 0.102).applyMatrix4(H));
  B.grid(tubeRings(pad, 0.016, 7), M.cord, 'hat');
  S.dims.hatRadius = R;
}

// A ridged helmet, its neck guard flaring in five rows and turned back at the temples,
// with gilded horns as wide as his shoulders.
function kabuto(S) {
  const { B, M } = S;
  const O = headAt(S);
  const place = new THREE.Matrix4().makeTranslation(O.x, O.y, O.z);
  const m = M.lacquer2;
  const c = new Clay();
  c.ell(0, 0.04, -0.01, 0.0985, 0.104, 0.119, { m, k: 0.01 });
  c.box(0, -0.07, 0, 0.2, 0.092, 0.2, 0.004, { sub: true, k: 0.004 });
  c.maxRelief = 0.005;
  c.relief = (x, y, z) => {
    const th = Math.atan2(z + 0.01, x);
    const up = smoothstep(0.128, 0.1, y);
    // Plates riveted together, their edges standing up as ribs.
    return 0.0038 * Math.pow(Math.abs(Math.cos(th * 10)), 14) * up;
  };
  c.skin(B, [-0.112, 0.015, -0.142], [0.112, 0.156, 0.122], 0.0082, {
    matrix: place, weights: 'head', ao: 0.012,
    uv: (x, y, z) => [Math.atan2(x, z) * 0.1, y],
    paint: (x, y, z, n, { edge }) => 0.7 + 0.6 * edge,
  });
  const put = (geo, mm, mx) => B.add(geo, mm, 'head', { matrix: place.clone().multiply(mx) });
  put(lobes([[0, 0.007], [0.012, 0.007], [0.016, 0.004], [0.026, 0.003], [0.03, -0.004]], 32, 0.08, 8), M.gold, new THREE.Matrix4().makeRotationX(-PI / 2).setPosition(0, 0.145, -0.01));
  // The peak over his eyes.
  const E = (th, y, k) => V3(Math.cos(th) * 0.0995 * k, y, Math.sin(th) * 0.12 * k - 0.01).add(O);
  plate(B, (u, v) => {
    const q = u * 2 - 1;
    const th = PI / 2 - q * 1.12;
    const d = 0.05 * v * (1 - 0.45 * q * q);
    return { p: E(th, 0.034 - 0.3 * d, 1.0).add(V3(Math.cos(th) * d * 0.5, 0, Math.sin(th) * d)), n: V3(0, 1, 0.35).normalize() };
  }, 12, 4, 0.0045, m, 'head', { bevel: 0.05, uvScale: [0.25, 0.05] });
  const brim = Array.from({ length: 21 }, (_, k) => {
    const q = (k / 20) * 2 - 1;
    const th = PI / 2 - q * 1.12;
    const d = 0.05 * (1 - 0.45 * q * q);
    return E(th, 0.036 - 0.3 * d, 1.0).add(V3(Math.cos(th) * d * 0.5, 0, Math.sin(th) * d));
  });
  B.grid(tubeRings(brim, 0.0038, 6), M.gold, 'head');
  // Neck guard.
  const N = (u, v, off) => {
    const a = (0.5 - u) * 4.3; // 0 behind him
    const flare = 0.5 * v + 1.6 * v * v;
    const r = 1 + (flare + off) / 0.11;
    const p = V3(Math.sin(a) * 0.105 * r, 0.03 - v * 0.92, -Math.cos(a) * 0.125 * r - 0.01).add(O);
    return { p, n: V3(Math.sin(a), 0.6, -Math.cos(a)).normalize() };
  };
  const hang = (p) => {
    const k = smoothstep(O.y - 0.17, O.y - 0.02, p.y);
    return W(['head', 0.6 + 0.4 * k], ['neck', 0.4 * (1 - k)]);
  };
  lames(S, N, { rows: 4, cols: 26, width: 0.7, h: 0.009, weights: hang });
  // Its front corners turned back like wings, crested in gold.
  for (const s of [1, -1]) {
    const W2 = (u, v) => {
      const e = N(s > 0 ? 0 : 1, lerp(0.0, 0.085, v), 0.006).p;
      return { p: e.add(V3(s * (0.055 * u + 0.012 * Math.sin(u * PI)), 0.012 * u, 0.02 * Math.sin(u * PI * 0.8) - 0.03 * u)), n: V3(-s * 0.35, 0.1, 1).normalize() };
    };
    plate(B, (u, v) => W2(s > 0 ? u : 1 - u, v), 5, 5, 0.004, M.lacquer2, 'head', { bevel: 0.08, uvScale: [0.06, 0.08] });
    B.grid(tubeRings([[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1]].map(([u, v]) => W2(u, v).p), 0.0036, 6), M.gold, 'head');
    const mid = W2(0.55, 0.45);
    B.add(lobes([[0, 0.004], [0.01, 0.0035], [0.013, 0], [0.013, -0.003]], 18, 0.14, 5), M.gold, 'head', { matrix: new THREE.Matrix4().lookAt(mid.n, V3(0, 0, 0), V3(0, 1, 0)).setPosition(mid.p.addScaledVector(mid.n, 0.006)) });
  }
  // The horns.
  const root = V3(0, 0.072, 0.108).add(O);
  B.add(lobes([[0, 0.006], [0.013, 0.006], [0.018, 0.003], [0.026, 0.004], [0.028, 0], [0.028, -0.005]], 32, 0.1, 8), M.gold, 'head', { matrix: new THREE.Matrix4().makeRotationX(-0.25).setPosition(root.clone().add(V3(0, 0.004, 0.008))) });
  for (const s of [1, -1]) {
    const curve = new THREE.CatmullRomCurve3([[0.006, -0.002, 0], [0.05, 0.012, 0.008], [0.105, 0.052, 0.006], [0.142, 0.118, -0.006], [0.148, 0.185, -0.024], [0.128, 0.238, -0.044]].map(([x, y, z]) => V3(s * x, y, z).add(root)));
    strip(B, (t) => ({ p: curve.getPoint(t), n: V3(-s * 0.12, -0.05, 1).normalize() }), 22, 0.034, 0.0085, M.gold, 'head', { taper: (t) => (0.75 + 0.5 * Math.sin(t * PI)) * Math.pow(1 - t ** 3, 0.7) });
  }
  // Cords under the chin, thick and red.
  for (const s of [1, -1]) {
    const pts = [[0.094, 0.02, 0.018], [0.086, -0.04, 0.036], [0.066, -0.09, 0.062], [0.024, -0.13, 0.093], [0, -0.136, 0.1]].map(([x, y, z]) => V3(s * x, y, z).add(O));
    cord(B, pts, 0.0052, M.knot, 'head', { twist: 300 });
    cord(B, [pts[4], pts[4].clone().add(V3(s * 0.016, -0.02, 0.012)), pts[4].clone().add(V3(s * 0.02, -0.065, 0.004))], 0.0046, M.knot, 'head', { twist: 300 });
  }
  bead(B, V3(0, -0.137, 0.102).add(O), 0.0105, M.knot, 'head');
}
