import * as THREE from 'three';
import { mat, profile, smoothstep, lerp, clamp, tubeRings, capRings } from './meshbuilder.js';
import { PAT } from './charmat.js';
import { Clay, noise3 } from './sculpt.js';
import { DIM, W, SAYA_EULER, torsoWeights, hakamaWeights } from './rig.js';
import { sculptHead } from './head.js';

// ---------------------------------------------------------------------------
// The samurai. A travelling ronin sculpted in clay over the shared skeleton: a
// robe that gathers at the sash and pulls at the armpits, crossed leather straps
// pressed into it, a scarf wound three times round the neck, a capelet over the
// cloak, splinted armguards, hands that close round the grip, pleated hakama,
// wrapped shins and straw sandals, a wide woven kasa. Bind pose: standing at the
// origin, facing +Z, +X on his left.
//
// His foes (foes.js) are made with the same tools. What they do differently is set on
// S: build how broad the body, plain no straps to press
// the robe flat, hem where the hakama ends.
// ---------------------------------------------------------------------------

const PI = Math.PI;
const TAU = PI * 2;
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const fract = (x) => x - Math.floor(x);
export const hash = (n) => fract(Math.sin(n * 127.1 + 11.7) * 43758.5453);
// How coarsely to mesh what is being made: 1 for the samurai; his foes, of whom there may
// be six in view, set it higher (foes.js). few(n) is n thinned to match.
export const detail = { q: 1 };
export const few = (n, least = 3) => (detail.q > 1 ? Math.max(least, Math.round(n / detail.q)) : n);
// The section of a fold in heavy cloth: a rounded crest between broad troughs.
export const ridge = (a) => Math.pow(0.5 + 0.5 * Math.cos(a), 1.7);
// The same, no two folds alike.
export const folds = (a) => ridge(a) * (0.45 + 0.75 * hash(Math.round(a / TAU)));

export const lin = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
// The tint that turns material m into another colour.
export const toward = (m, rgb) => rgb.map((c, i) => c / Math.max(m.color[i], 1e-4));
export const mix3 = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

export function palette(o) {
  return {
    robe: mat(o.kimono, { rough: 0.86, trans: 0.06, bump: 0.35, pat: PAT.brocade }),
    hakama: mat(o.hakama, { rough: 0.9, trans: 0.05, bump: 0.4, rim: 0.45, pat: PAT.stripe }),
    obi: mat(o.obi, { rough: 0.75, bump: 0.7 }),
    cord: mat(o.cord, { rough: 0.7, bump: 0 }),
    knot: mat(o.accent, { rough: 0.65, bump: 0 }),
    scarf: mat(o.scarf, { rough: 0.95, bump: 0.3, trans: 0.05, pat: PAT.weave }),
    cloak: mat(o.cloak, { rough: 0.93, bump: 0.6, trans: 0.12, pat: PAT.brocade, rim: 1.1 }),
    strap: mat(o.strap, { rough: 0.45, rim: 0.8, pat: PAT.strap }),
    quilt: mat(o.glove, { rough: 0.85, bump: 0.3 }),
    glove: mat(o.glove, { rough: 0.62, rim: 0.8 }),
    plate: mat(o.plate, { rough: 0.42, metal: 0.4, rim: 0.6, pat: PAT.armor }),
    skin: mat(o.skin, { rough: 0.55, rim: 0.7, trans: 0.06, pat: PAT.face }),
    ear: mat(o.skin, { rough: 0.6, rim: 0.7, trans: 0.4 }),
    hair: mat(o.hair, { rough: 0.5, rim: 0.7, pat: PAT.hair }),
    eye: mat('#cfc4b4', { rough: 0.08, rim: 0.1, pat: PAT.eye }),
    gaiter: mat(o.gaiter, { rough: 0.9, bump: 0.3, pat: PAT.weave }),
    tabi: mat(o.tabi, { rough: 0.88, bump: 0.3 }),
    hat: mat(o.hat, { rough: 0.78, trans: 0.1, rim: 0.55, pat: PAT.straw }),
    straw: mat(o.straw, { rough: 0.88, trans: 0.1, rim: 0.7 }),
    lacquer: mat('#120d0d', { rough: 0.2, rim: 0.6 }),
    grip: mat('#1c1817', { rough: 0.7, pat: PAT.wrap }),
    brass: mat('#9a7436', { rough: 0.34, metal: 1, rim: 0.4 }),
    iron: mat('#35312e', { rough: 0.42, metal: 1, rim: 0.4 }),
    steel: mat('#c9cdd3', { rough: 0.12, metal: 1, rim: 0.3, pat: PAT.hamon }),
  };
}

export function sculptSamurai(ctx) {
  const S = { ...ctx, M: palette(ctx.o) };
  torso(S);
  obi(S);
  straps(S);
  scarf(S);
  capelet(S);
  hakama(S);
  for (const side of [1, -1]) {
    leg(S, side);
    sleeve(S, side);
    armguard(S, side);
    hand(S, side);
  }
  sculptHead(S);
  kasa(S);
  katana(S);
  scabbards(S);
}

// ---------------------------------------------------------------------------
// Tools: finding the surface of the clay, and laying things over it.
// ---------------------------------------------------------------------------

const _n = V3(0, 0, 0);
export function gradient(clay, x, y, z, out = V3(0, 0, 0)) {
  const e = 1e-3;
  const L = clay.prims;
  out.set(
    clay.at(L, x + e, y, z) - clay.at(L, x - e, y, z),
    clay.at(L, x, y + e, z) - clay.at(L, x, y - e, z),
    clay.at(L, x, y, z + e) - clay.at(L, x, y, z - e),
  );
  return out.lengthSq() > 1e-16 ? out.normalize() : out.set(0, 1, 0);
}

// Walks in from far out along `dir` to `c` until the clay is `off` away.
export function touch(clay, c, dir, off = 0, far = 0.5) {
  let r = far;
  for (let k = 0; k < 48; k++) {
    const d = clay.at(clay.prims, c.x + dir.x * r, c.y + dir.y * r, c.z + dir.z * r) - off;
    if (d < 3e-4) break;
    r -= d * 0.85;
    if (r <= 0) return 0;
  }
  return r;
}

// The body's surface at bearing th (0 = his left, pi/2 = front) and height y.
export function bodyPoint(clay, th, y, off = 0) {
  const dir = V3(Math.cos(th), 0, Math.sin(th));
  const c = V3(0, y, 0);
  const p = dir.clone().multiplyScalar(touch(clay, c, dir, 0)).setY(y);
  const n = gradient(clay, p.x, p.y, p.z);
  return { p: p.addScaledVector(n, off), n };
}

// A band with thickness along a path P(t) -> { p, n }: straps, ties, bindings.
// uv.x runs 0..1 across it, uv.y in metres along it.
const ACROSS = [[-1, 0], [-0.97, 0.72], [-0.8, 1], [0, 1.1], [0.8, 1], [0.97, 0.72], [1, 0]];
export function band(B, P, segs, w, h, m, weights, { taper = null, tint = null } = {}) {
  segs = few(segs, 8);
  const pts = Array.from({ length: segs + 1 }, (_, k) => P(k / segs));
  const T = V3(0, 0, 0);
  const side = V3(0, 0, 0);
  const rings = pts.map(({ p, n }, k) => {
    T.subVectors(pts[Math.min(k + 1, segs)].p, pts[Math.max(k - 1, 0)].p).normalize();
    side.crossVectors(T, n).normalize();
    const f = taper ? taper(k / segs) : 1;
    return ACROSS.map(([s, e]) => p.clone().addScaledVector(side, s * w * 0.5 * f).addScaledVector(n, h * e));
  });
  B.grid(rings, m, weights, { closed: false, outward: (p, j) => pts[j].n, uvFn: (u, v, arc, along) => [u, along], tint });
}

// A plate with bevelled edges over the patch P(u, v) -> { p, n }.
export function plate(B, P, nu, nv, h, m, weights, { bevel = 0.08, crown = 0, tint = null, uvScale = [0.05, 0.15] } = {}) {
  const ramp = (n) => {
    const a = [[0, 0], [bevel * 0.35, 0.8], [bevel, 1]];
    for (let k = 1; k < n; k++) a.push([lerp(bevel, 1 - bevel, k / n), 1]);
    a.push([1 - bevel, 1], [1 - bevel * 0.35, 0.8], [1, 0]);
    return a;
  };
  const us = ramp(few(nu, 2));
  const vs = ramp(few(nv, 2));
  const nn = [];
  const rings = vs.map(([v, hv]) => us.map(([u, hu]) => {
    const { p, n } = P(u, v);
    nn.push(n);
    return p.clone().addScaledVector(n, h * Math.min(hu, hv) + crown * (1 - (2 * u - 1) ** 2) * hu * hv);
  }));
  B.grid(rings, m, weights, { closed: false, outward: (p, j, i) => nn[j * us.length + i], uvFn: (u, v) => [u * uvScale[0], v * uvScale[1]], tint });
}

export const cord = (B, pts, r, m, w, { segs = 6, twist = 0, cap = true } = {}) => {
  const curve = new THREE.CatmullRomCurve3(pts);
  const n = Math.max(detail.q > 1 ? 4 : 6, few(pts.length * 5));
  const P = curve.getPoints(n);
  let rings = tubeRings(P, typeof r === 'function' ? r : () => r, few(segs, 4));
  if (cap) rings = capRings(capRings(rings, true, 0.001), false, 0.001);
  // A laid cord: strands winding round it, dark between them.
  const c = V3(0, 0, 0);
  B.grid(rings, m, w, { tint: twist ? (p) => 0.72 + 0.4 * Math.abs(Math.sin((p.x + p.y * 1.3 + p.z * 0.8) * twist)) : null, outward: (p, j) => {
    c.set(0, 0, 0);
    for (const q of rings[j]) c.add(q);
    return p.clone().sub(c.divideScalar(rings[j].length));
  } });
};

export const bead = (B, p, r, m, w, sy = 1) => {
  const g = new THREE.SphereGeometry(r, few(10), few(8));
  g.scale(1, sy, 1);
  B.add(g, m, w, { matrix: new THREE.Matrix4().makeTranslation(p.x, p.y, p.z) });
};

// ---------------------------------------------------------------------------
// The robe: left panel over right, gathered into the sash, pulled at the armpits.
// ---------------------------------------------------------------------------

// Two straps from shoulder to opposite hip, in front and again behind: bearing and
// height at each end. Later ones lie over earlier ones.
const STRAPS = [
  { a: [0.98, 1.44], b: [2.52, 1.02], lift: 0 },
  { a: [PI - 0.98, 1.44], b: [PI - 2.52, 1.02], lift: 0.0045 },
  { a: [-0.98, 1.44], b: [-2.52, 1.02], lift: 0 },
  { a: [0.98 - PI, 1.44], b: [2.52 - PI, 1.02], lift: 0.0045 },
];
// How far a point of the robe is from the nearest strap's centre line (metres).
function strapGap(th, y) {
  let best = 1;
  for (const { a, b } of STRAPS) {
    const t = (th - a[0]) / (b[0] - a[0]);
    if (t < -0.1 || t > 1.05) continue;
    best = Math.min(best, Math.abs(y - lerp(a[1], b[1], t)) * 0.5);
  }
  return best;
}

// Where the cloth is held: position, the way the folds run, their fan, how many,
// how deep, how far. front: 1 chest, 0 back.
const PULLS = [
  { x: -0.1, y: 1.07, dir: 1.05, fan: 0.95, n: 15, amp: 0.011, far: 0.34, front: 1 },
  { x: 0.16, y: 1.335, dir: 3.75, fan: 0.8, n: 14, amp: 0.010, far: 0.24, front: 1 },
  { x: -0.16, y: 1.335, dir: -0.62, fan: 0.8, n: 14, amp: 0.010, far: 0.22, front: 1 },
  { x: 0.085, y: 1.48, dir: -1.45, fan: 0.6, n: 15, amp: 0.007, far: 0.3, front: 1 },
  { x: 0.0, y: 1.05, dir: PI / 2, fan: 1.3, n: 12, amp: 0.010, far: 0.32, front: 0 },
  { x: 0.16, y: 1.34, dir: 3.8, fan: 0.8, n: 14, amp: 0.009, far: 0.24, front: 0 },
  { x: -0.16, y: 1.34, dir: -0.66, fan: 0.8, n: 14, amp: 0.009, far: 0.24, front: 0 },
];

// The crossed front: how far a point lies past the edge of the left and right panels.
const edgeL = (x, y) => (x - 0.07) * 0.931 - (y - 1.5) * 0.364;
const edgeR = (x, y) => edgeL(-x, y);
function panels(x, y, z) {
  const front = smoothstep(-0.03, 0.04, z);
  const l = edgeL(x, y);
  const r = edgeR(x, y);
  const inL = smoothstep(-0.002, 0.002, l);
  const inR = (1 - inL) * smoothstep(-0.002, 0.002, r);
  return {
    front,
    inL,
    inR,
    hem: (inL * (1 - smoothstep(0.034, 0.039, l)) + inR * (1 - smoothstep(0.034, 0.039, r))) * front,
    under: (1 - inL) * (1 - inR) * smoothstep(-0.017, -0.014, Math.max(l, r)) * front,
    bare: (1 - inL) * (1 - inR) * front,
  };
}

export function torso(S) {
  const { B, M } = S;
  const c = new Clay();
  const m = M.robe;
  const { build: b = 1 } = S;
  c.ell(0, 1.0, 0, 0.15 * b, 0.12, 0.117 * b, { m, k: 0.08 });
  c.ell(0, 1.12, 0.004, 0.155 * b, 0.11, 0.122 * b, { m, k: 0.08 });
  c.ell(0, 1.27, 0.004, 0.172 * b, 0.17, 0.124 * b, { m, k: 0.09 });
  for (const s of [1, -1]) {
    c.ell(s * 0.082, 1.33, 0.066, 0.088, 0.066, 0.052, { m, k: 0.06 });
    c.ell(s * 0.088, 1.315, -0.055, 0.092, 0.12, 0.062, { m, k: 0.07 });
    c.cap([0, 1.455, -0.024], [s * 0.15, 1.4, -0.017], 0.052, 0.06, { m, k: 0.07 });
  }
  // The robe blouses over the sash.
  c.ell(0, 1.112, 0.012, 0.166 * b, 0.045, 0.13 * b, { m, k: 0.05 });
  S.body = c;
  c.maxRelief = 0.026;
  c.relief = (x, y, z) => {
    const th = Math.atan2(z, x);
    const pan = panels(x, y, z);
    const n1 = noise3(x * 8 + 3, y * 8, z * 8 + 7) - 0.5;
    const n2 = noise3(x * 21, y * 15, z * 21) - 0.5;
    // Gathers where the sash cinches it in.
    let h = 0.008 * smoothstep(1.2, 1.1, y) * folds(th * 15 + n1 * 11 + (y - 1.1) * 14 * Math.sin(th * 2.0));
    for (const q of PULLS) {
      const w0 = q.front ? pan.front : 1 - pan.front;
      if (w0 <= 0) continue;
      const dx = x - q.x;
      const dy = y - q.y;
      const r = Math.hypot(dx, dy);
      if (r > q.far) continue;
      const a = wrapA(Math.atan2(dy, dx) - q.dir);
      const w = w0 * smoothstep(q.fan, q.fan * 0.45, Math.abs(a)) * smoothstep(0.015, 0.05, r) * smoothstep(q.far, q.far * 0.35, r);
      if (w > 0) h += q.amp * w * folds(a * q.n + n1 * 4 + r * 6);
    }
    h += n2 * 0.004;
    // Collars lie flatter than the loose cloth beside them.
    h *= 1 - 0.75 * pan.hem;
    h *= 1 - 0.8 * pan.bare;
    h += pan.front * (pan.inL * 0.0105 + pan.inR * 0.0045) + pan.hem * 0.0032 - pan.bare * 0.003;
    // Straps press the robe flat, and it swells up along either side of them.
    const g = S.plain ? 1 : strapGap(th, y);
    h = h * smoothstep(0.012, 0.034, g) - 0.0025 * (1 - smoothstep(0.012, 0.022, g)) + 0.0035 * Math.exp(-(((g - 0.029) / 0.008) ** 2));
    // Drawn in tight under the sash.
    return lerp(-0.005, h, smoothstep(1.066, 1.1, y));
  };
  const trim = toward(m, lin(S.o.trim));
  const under = toward(m, lin(S.o.collar));
  const shirt = toward(m, lin('#2a2523'));
  c.skin(B, [-0.27, 0.955, -0.21], [0.27, 1.52, 0.21], 0.0104 * detail.q, {
    weights: torsoWeights,
    ao: 0.05,
    uv: (x, y, z) => [Math.atan2(-x, z) * 0.15, y],
    paint: (x, y, z, n, { edge }) => {
      const p = panels(x, y, z);
      let t = [1, 1, 1];
      t = mix3(t, trim, p.hem);
      t = mix3(t, shirt, p.bare);
      t = mix3(t, under, p.under);
      // Shade under the edge of the panel that lies on top; wear along the crests.
      const lip = p.front * (1 - p.inL) * smoothstep(-0.016, 0, edgeL(x, y));
      const w = (1 - 0.45 * lip * (1 - p.under)) * (0.86 + 0.3 * edge) * (0.9 + 0.2 * noise3(x * 13, y * 13, z * 13));
      return t.map((v) => v * w);
    },
  });
}

// ---------------------------------------------------------------------------
// The sash: a long cloth wound round the waist, its laps showing, tied over with
// a cord whose knot and tassels hang in front.
// ---------------------------------------------------------------------------

export function obi(S) {
  const { B, M, body } = S;
  const y0 = 0.955;
  const y1 = 1.086;
  const cols = few(80);
  const rows = few(17);
  const lap = (th, y) => (y - y0) / (y1 - y0) * 3 + 0.3 * Math.sin(th + 0.6) + 0.12 * Math.sin(th * 3 + 1);
  const rings = [];
  const shade = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const y = lerp(y0, y1, t);
    const ring = [];
    const round = 1 - Math.pow(Math.abs(2 * t - 1), 7);
    for (let i = 0; i < cols; i++) {
      const th = (i / cols) * TAU;
      const f = fract(lap(th, y));
      const wr = noise3(Math.cos(th) * 3, y * 90, Math.sin(th) * 3) - 0.5;
      const off = -0.004 + round * (0.013 + 0.006 * (1 - f) * smoothstep(0, 0.12, f)) + wr * 0.004 * round;
      ring.push(bodyPoint(body, th, y, off).p);
      shade.push((0.55 + 0.5 * smoothstep(0, 0.2, f)) * (0.85 + 0.35 * (wr + 0.5)));
    }
    rings.push(ring);
  }
  B.grid(rings, M.obi, 'hips', { outward: (p) => V3(p.x, 0, p.z), uvFn: (u, v, arc, along) => [arc, along] });
  const start = B.count - (rows + 1) * (cols + 1);
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(start + j * (cols + 1) + i) * 3 + k] *= shade[j * cols + (i % cols)];

  // The cord over it.
  for (const dy of [0.0055, -0.0055]) {
    const pts = [];
    const n = few(48);
    for (let k = 0; k < n; k++) pts.push(bodyPoint(body, (k / n) * TAU, 1.024 + dy + 0.004 * Math.sin((k / n) * TAU), 0.0195).p);
    pts.push(pts[0].clone());
    B.grid(tubeRings(pts, 0.0048, few(7, 5)), M.knot, 'hips', { tint: (p) => 0.7 + 0.45 * Math.abs(Math.sin((p.x * 1.2 + p.z + p.y * 2) * 330)) });
  }
  const K = bodyPoint(body, 1.36, 1.024, 0.027).p;
  bead(B, K, 0.0125, M.knot, 'hips', 0.8);
  for (const [dx, len, sway] of [[-0.012, 0.13, -0.016], [0.011, 0.105, 0.02]]) {
    const a = K.clone().add(V3(dx * 0.4, -0.004, 0.002));
    const e = K.clone().add(V3(dx + sway, -len, 0.018));
    const w = (p) => hakamaWeights({ x: p.x, y: Math.min(p.y, 1.0) - 0.05, z: p.z });
    cord(B, [a, a.clone().lerp(e, 0.4).add(V3(0, 0.006, 0.01)), e], 0.0042, M.knot, w, { twist: 330 });
    // Tassel.
    bead(B, e, 0.0075, M.knot, w, 1.1);
    B.grid(tubeRings([e, e.clone().add(V3(0, -0.02, 0)), e.clone().add(V3(0, -0.046, -0.001))], (t) => 0.0065 + 0.0035 * t, 9), M.knot, w, { tint: (p) => 0.6 + 0.6 * hash(Math.round((p.x + p.z * 2) * 900)) });
  }

  // A pouch and a little gourd-shaped flask at the right hip.
  const Q = bodyPoint(body, PI - 0.35, 0.965, 0.03);
  const pouch = new Clay();
  pouch.ell(Q.p.x, Q.p.y - 0.005, Q.p.z, 0.026, 0.042, 0.05, { m: M.strap, k: 0.02 });
  pouch.box(Q.p.x - 0.004, Q.p.y + 0.02, Q.p.z, 0.028, 0.022, 0.05, 0.014, { m: M.strap, k: 0.008 });
  pouch.skin(B, [Q.p.x - 0.05, Q.p.y - 0.06, Q.p.z - 0.07], [Q.p.x + 0.05, Q.p.y + 0.06, Q.p.z + 0.07], 0.0065, { weights: 'hips', ao: 0.02, uv: (x, y, z) => [0.5, (y + z) * 0.6] });
  bead(B, V3(Q.p.x - 0.031, Q.p.y + 0.004, Q.p.z + 0.004), 0.007, M.brass, 'hips');
}

// ---------------------------------------------------------------------------
// Straps: harness leather with stitched edges, a buckle, a crest where they cross.
// ---------------------------------------------------------------------------

export function straps(S) {
  const { B, M, body } = S;
  const at = (s, t) => bodyPoint(body, lerp(s.a[0], s.b[0], t), lerp(s.a[1], s.b[1], t), 0.0065 + s.lift);
  for (const s of STRAPS) band(B, (t) => at(s, t), 40, 0.037, 0.0052, M.strap, torsoWeights);
  // A crest of dark bronze where they cross.
  const c = bodyPoint(body, PI / 2, 1.23, 0.0155);
  const m4 = new THREE.Matrix4().lookAt(c.n, V3(0, 0, 0), V3(0, 1, 0)).setPosition(c.p);
  const w = torsoWeights(c.p);
  const disc = lobes([[0, 0.0045], [0.011, 0.0042], [0.0125, 0.003], [0.015, 0.003], [0.0165, 0.0055], [0.0195, 0.005], [0.021, 0], [0.021, -0.006]], 40, 0);
  B.add(disc, M.brass, w, { matrix: m4 });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + PI / 2;
    const g = new THREE.SphereGeometry(0.0042, 8, 6);
    g.scale(1, 1, 0.5);
    B.add(g, M.iron, w, { matrix: m4.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.0055, Math.sin(a) * 0.0055, 0.0045)) });
  }
  // Buckle on the left shoulder's strap, its loose end tucked through a keeper.
  const s = STRAPS[1];
  const b = at(s, 0.24);
  const b2 = at(s, 0.27);
  const T = b2.p.clone().sub(b.p).normalize();
  const side = V3(0, 0, 0).crossVectors(T, b.n).normalize();
  const fr = (u, v) => b.p.clone().addScaledVector(side, u * 0.0225).addScaledVector(T, v * 0.016).addScaledVector(b.n, 0.0065);
  const frame = [[-1, -1], [0, -1.05], [1, -1], [1.02, 0], [1, 1], [0, 1.05], [-1, 1], [-1.02, 0], [-1, -1]].map(([u, v]) => fr(u, v));
  cord(B, frame, 0.0027, M.brass, torsoWeights(b.p), { segs: 6, cap: false });
  cord(B, [fr(-0.98, 0), fr(0.1, 0).addScaledVector(b.n, 0.003), fr(0.95, 0.1)], 0.0016, M.brass, torsoWeights(b.p));
  for (const t of [0.36, 0.4]) {
    const k0 = at(s, t);
    const k1 = at(s, t + 0.02);
    const t2 = k1.p.clone().sub(k0.p).normalize();
    const sd = V3(0, 0, 0).crossVectors(t2, k0.n).normalize();
    band(B, (u) => ({ p: k0.p.clone().addScaledVector(sd, (u * 2 - 1) * 0.0205).addScaledVector(k0.n, 0.0035 * (1 - (2 * u - 1) ** 8) + 0.001), n: k0.n }), 8, 0.007, 0.0028, M.strap, torsoWeights);
  }
}

// A disc or ring turned round Z from (radius, z) pairs, its outline lobed.
export function lobes(pts, segs, amp, n = 4) {
  segs = few(segs);
  const g = new THREE.BufferGeometry();
  const pos = [];
  const idx = [];
  pts.forEach(([r, z]) => {
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      const k = 1 + amp * Math.cos(a * n) * smoothstep(0.012, 0.03, r);
      pos.push(Math.cos(a) * r * k, Math.sin(a) * r * k, z);
    }
  });
  for (let j = 0; j < pts.length - 1; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i;
      idx.push(a, a + segs + 1, a + 1, a + 1, a + segs + 1, a + segs + 2);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// The scarf: a length of rough wool wound three times round the neck, low in
// front, its folds running with the winding; one frayed end down the chest.
// ---------------------------------------------------------------------------

const NECK_Z = -0.012;
export const neckWeights = (p) => {
  const a = smoothstep(1.46, 1.56, p.y);
  return W(['chest', 1 - a], ['neck', a * 0.8], ['head', a * 0.2]);
};

export function scarf(S) {
  const { B, M, body } = S;
  const c = new Clay();
  const wraps = [
    // y     rx     rz     thick  tall  tilt   phase
    [1.465, 0.115, 0.11, 0.026, 1.45, 0.032, 0.0],
    [1.501, 0.1, 0.095, 0.025, 1.35, 0.02, 1.9],
    [1.536, 0.083, 0.08, 0.0205, 1.25, 0.032, 3.6],
  ];
  for (const [y, rx, rz, tube, tall, tilt, ph] of wraps) {
    const d = (px, py, pz) => {
      const z = pz - NECK_Z;
      const r = Math.hypot(px, z) || 1e-6;
      const cs = px / r;
      const sn = z / r;
      const th = Math.atan2(sn, cs);
      const R = 1 / Math.hypot(cs / rx, sn / rz) * (1 + 0.035 * Math.sin(th * 2 + ph) + 0.03 * Math.sin(th * 5 + ph * 2));
      const yc = y - tilt * sn + 0.006 * Math.sin(th * 3 + ph * 1.7);
      const fat = tube * (1 + 0.22 * Math.sin(th * 2 + ph * 3) * Math.sin(th * 3.0 + ph));
      // The upper edge of each lap rolls inward.
      const dy = (py - yc) / tall;
      return Math.hypot(r - R + dy * 0.25, dy) - fat;
    };
    c.fn(d, 0, y, NECK_Z, rx + 0.055, { m: M.scarf, k: 0.008 });
  }
  // What lies behind the gaps between laps.
  c.cap([0, 1.44, NECK_Z - 0.006], [0, 1.535, NECK_Z], 0.082, 0.068, { m: M.scarf, k: 0.01 });
  c.maxRelief = 0.012;
  c.relief = (x, y, z) => {
    const r = Math.hypot(x, z - NECK_Z) || 1e-6;
    const cs = (x / r) * 2.1;
    const sn = ((z - NECK_Z) / r) * 2.1;
    const a = noise3(cs + 5, sn, y * 62 + r * 30 + sn * 0.7);
    const b = noise3(cs * 2 + 1, sn * 2, y * 130 + r * 60);
    return 0.0095 * (Math.abs(a - 0.5) * 2 - 0.4) + 0.003 * (b - 0.5);
  };
  c.skin(B, [-0.17, 1.375, -0.165], [0.17, 1.605, 0.15], 0.0084 * detail.q, {
    weights: neckWeights,
    ao: 0.03,
    aoK: 0.8,
    uv: (x, y, z) => [Math.atan2(-x, z) * 0.1, y],
    paint: (x, y, z, n, { edge }) => (0.8 + 0.4 * edge) * (0.88 + 0.24 * noise3(x * 30, y * 30, z * 30)),
  });
  if (S.noEnd) return;
  // The loose end, folded once along its length.
  const half = 0.043;
  const rows = 18;
  const rings = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const y = lerp(1.475, 1.225, t);
    const ring = [];
    const cx = lerp(0.055, 0.092, t) + 0.006 * Math.sin(t * 5);
    for (let i = 0; i <= 14; i++) {
      const u = (i / 14) * 2 - 1;
      const x = cx + u * half * lerp(0.85, 1.05, t);
      const th = Math.atan2(0.13, x);
      const wave = 0.0055 * Math.sin(u * 5.2 + 0.8 + t * 1.5) + 0.0025 * Math.sin(u * 11 + t * 3);
      ring.push(bodyPoint(body, th, y, 0.024 + wave - 0.012 * smoothstep(0.75, 1, Math.abs(u)) + 0.012 * (1 - t)).p);
    }
    rings.push(ring);
  }
  B.grid(rings, M.scarf, torsoWeights, { closed: false, outward: (p) => V3(p.x * 0.4, 0, p.z), tint: (p) => 0.78 + 0.35 * noise3(p.x * 60, p.y * 7, p.z * 60) });
  const last = rings[rows];
  const prev = rings[rows - 1];
  for (let k = 0; k < 26; k++) {
    const f = (k / 25) * 13.99;
    const i = Math.floor(f);
    const a = last[i].clone().lerp(last[i + 1], f - i);
    const dir = last[i].clone().sub(prev[i]).normalize();
    const len = 0.016 + 0.02 * hash(k + 3);
    const e = a.clone().addScaledVector(dir, len).add(V3((hash(k) - 0.5) * 0.012, 0, 0.002 + 0.004 * hash(k + 9)));
    B.grid(tubeRings([a.clone().addScaledVector(dir, -0.004), a.clone().lerp(e, 0.5), e], (t) => 0.0016 * (1 - 0.75 * t), 4), M.scarf, torsoWeights, { tint: () => 0.8 + 0.4 * hash(k + 5) });
  }
}

// ---------------------------------------------------------------------------
// The capelet: the cloak's upper layer, draped over shoulders and back from under
// the scarf. The cloak itself (cloth.js) hangs from beneath it.
// ---------------------------------------------------------------------------

function capelet(S) {
  const { B, M, body } = S;
  const form = new Clay();
  form.prims.push(...body.prims);
  form.cap([0, 1.42, -0.02], [0, 1.56, -0.012], 0.072, 0.066, { m: M.robe, k: 0.05 });
  for (const s of [1, -1]) form.cap([s * 0.16, 1.405, -0.017], [s * 0.2, 1.24, -0.017], 0.074, 0.088, { m: M.robe, k: 0.06 });
  const C = V3(0, 1.35, -0.02);
  const span = 2.15;
  const cols = 92;
  const rows = 18;
  const rings = Array.from({ length: rows + 1 }, () => []);
  const shade = [];
  for (let i = 0; i <= cols; i++) {
    const a = lerp(-span, span, i / cols); // 0 = straight behind him
    const out = V3(Math.sin(a), 0, -Math.cos(a));
    // Down over the form, then straight down from the widest point.
    const line = [];
    let wide = 0;
    for (let k = 0; k <= 34; k++) {
      const el = lerp(1.03, -0.75, k / 34);
      const dir = V3(out.x * Math.cos(el), Math.sin(el), out.z * Math.cos(el));
      const r = touch(form, C, dir, 0.018 + 0.012 * smoothstep(1.2, 1.9, Math.abs(a)), 0.45) * Math.cos(el);
      wide = Math.max(wide, r);
      line.push(V3(C.x + out.x * wide, C.y + wide * Math.tan(el), C.z + out.z * wide));
    }
    const len = [0];
    for (let k = 1; k < line.length; k++) len.push(len[k - 1] + line[k].distanceTo(line[k - 1]));
    const back = Math.abs(a);
    let L = lerp(0.27, 0.245, smoothstep(0.4, 1.5, back)) * (1 - 0.3 * smoothstep(1.7, span, back));
    // The hem: worn ragged.
    L += (noise3(a * 4 + 9, 0, 0) - 0.5) * 0.04 + (noise3(a * 13, 4, 0) - 0.5) * 0.022;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const s = Math.min(t * L, len[len.length - 1] - 1e-4);
      let k = 1;
      while (len[k] < s) k++;
      const p = line[k - 1].clone().lerp(line[k], (s - len[k - 1]) / (len[k] - len[k - 1]));
      const n1 = noise3(a * 2.3 + 20, t * 1.5, 2) - 0.5;
      const f = folds(a * 9.5 + n1 * 5) * smoothstep(0.1, 0.9, t);
      const f2 = noise3(a * 9, t * 5, 7) - 0.5;
      p.addScaledVector(out, 0.021 * f + 0.006 * f2 + (0.012 + 0.022 * smoothstep(1.3, 0.6, back)) * t * t);
      // Toward the front the edge turns under.
      p.addScaledVector(out, -0.012 * smoothstep(span - 0.07, span, back));
      rings[j].push(p);
      shade[j * (cols + 1) + i] = (0.5 + 0.55 * smoothstep(0, 0.35, f + 0.12) * smoothstep(-0.05, 0.22, t) + 0.2 * f) * (0.9 + 0.2 * f2) * lerp(0.62, 1, smoothstep(0, 0.2, t));
    }
  }
  // Turn the hem under so it has an edge.
  rings.push(rings[rows].map((p) => V3(p.x * 0.975, p.y + 0.004, (p.z + 0.02) * 0.975 - 0.02)));
  const weights = (p) => {
    const ax = Math.abs(p.x);
    const outer = smoothstep(0.11, 0.26, ax);
    const nk = smoothstep(1.47, 1.52, p.y) * 0.4;
    const s = p.x > 0 ? 'L' : 'R';
    return W(['chest', (1 - outer * 0.75) * (1 - nk)], [`clav${s}`, outer * 0.42], [`arm${s}`, outer * 0.5 * smoothstep(1.47, 1.36, p.y)], ['neck', nk]);
  };
  const base = B.count;
  B.grid(rings, M.cloak, weights, { closed: false, outward: (p) => V3(p.x, 0.02, p.z + 0.02), uvFn: (u, v) => [(u * 2 - 1) * span * 0.17, v * 0.27] });
  for (let j = 0; j < rings.length; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(base + j * (cols + 1) + i) * 3 + k] *= j > rows ? 0.4 : shade[j * (cols + 1) + i];
}

// ---------------------------------------------------------------------------
// Sleeves: heavy cloth from the shoulder, crumpling above the elbow, tucked into
// the armguard.
// ---------------------------------------------------------------------------

export function sleeve(S, side) {
  const { B, M, at } = S;
  const sd = side > 0 ? 'L' : 'R';
  const sh = at(`arm${sd}`);
  const c = new Clay();
  const m = M.robe;
  const z = sh.z;
  const X = side * 0.19;
  c.limb([[side * 0.148, 1.413, z], [X, 1.35, z], [side * 0.196, 1.235, z + 0.002], [side * 0.193, 1.135, z]], [0.056, 0.07, 0.07, 0.074], { m, k: 0.05 });
  c.ell(X, 1.1, z, 0.074, 0.032, 0.07, { m, k: 0.03 });
  c.maxRelief = 0.02;
  const th0 = side > 0 ? 0 : PI;
  c.relief = (x, y, zz) => {
    const th = wrapA(Math.atan2(zz - z, x - X) - th0) * side; // 0 outward, + to the front
    const d = 1.445 - y;
    const n1 = noise3(x * 11 + side * 5, y * 9, zz * 11) - 0.5;
    // Long folds falling from the point of the shoulder...
    let h = 0.008 * smoothstep(0.03, 0.09, d) * smoothstep(0.26, 0.14, d) * folds(th * 5 + n1 * 5 + d * 9);
    // ...crumpling into rings that zigzag round the arm above the elbow.
    h += 0.0115 * smoothstep(0.13, 0.22, d) * smoothstep(0.395, 0.34, d) * folds(d * 128 + Math.sin(th * 1.0 + 0.5) * 2.6 + n1 * 5.5);
    h += (noise3(x * 30, y * 24, zz * 30) - 0.5) * 0.004;
    return h;
  };
  const weights = (p) => {
    const d = 1.445 - p.y;
    const cl = 0.55 * (1 - smoothstep(0.01, 0.1, d));
    const f = 0.85 * smoothstep(DIM.UPPER_ARM - 0.075, DIM.UPPER_ARM + 0.045, d - 0.045);
    return W([`clav${sd}`, cl], [`arm${sd}`, 1 - cl - f], [`fore${sd}`, f]);
  };
  const lo = side > 0 ? 0.085 : -0.29;
  c.skin(B, [lo, 1.045, z - 0.1], [lo + 0.205, 1.49, z + 0.1], 0.0092 * detail.q, {
    weights,
    ao: 0.045,
    uv: (x, y, zz) => [Math.atan2(zz - z, side * (x - X)) * 0.075, y],
    paint: (x, y, zz, n, { edge }) => (0.86 + 0.32 * edge) * (0.9 + 0.2 * noise3(x * 14, y * 14, zz * 14)) * lerp(0.5, 1, smoothstep(1.07, 1.09, y)),
  });
}

// ---------------------------------------------------------------------------
// Armguards: quilted cloth, five dark steel splints riveted along the outside,
// leather at wrist and elbow, laced on the inside; a steel plate over the hand.
// ---------------------------------------------------------------------------

export function armguard(S, side) {
  const { B, M, at, T } = S;
  const sd = side > 0 ? 'L' : 'R';
  const el = at(`fore${sd}`);
  const fore = `fore${sd}`;
  const R = profile([[-0.03, 0.05], [0.02, 0.0535], [0.07, 0.053], [0.13, 0.0465], [0.19, 0.0385], [0.24, 0.0335]]);
  const th0 = side > 0 ? 0 : PI;
  // a: bearing round the arm, 0 outward, + to the front.
  const P = (a, d, off = 0) => {
    const th = th0 + a * side;
    const r = R(d)[0] + off;
    const n = V3(Math.cos(th), 0.12, Math.sin(th) * 1.05).normalize();
    return { p: V3(el.x + Math.cos(th) * r, el.y - d, el.z + Math.sin(th) * r * 0.93), n };
  };
  const weights = (p) => {
    const f = smoothstep(el.y + 0.03, el.y - 0.05, p.y);
    return W([`arm${sd}`, 1 - f], [fore, f]);
  };
  // Quilted sleeve.
  const rings = [];
  const cols = few(36);
  const rows = few(26);
  for (let j = 0; j <= rows; j++) {
    const d = lerp(-0.03, 0.243, j / rows);
    const ring = [];
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * TAU;
      const q = Math.abs(Math.sin(a * 6)) * Math.abs(Math.sin(d * 95));
      ring.push(P(a, d, 0.0035 * Math.sqrt(q)).p);
    }
    rings.push(ring);
  }
  B.grid(rings, M.quilt, weights, {
    outward: (p) => V3(p.x - el.x, 0, p.z - el.z),
    tint: (p) => {
      const a = Math.atan2(p.z - el.z, p.x - el.x);
      return 0.55 + 0.75 * Math.sqrt(Math.abs(Math.sin(a * 6)) * Math.abs(Math.sin((el.y - p.y) * 95)));
    },
  });
  // Splints.
  for (let k = -2; k <= 2; k++) {
    const a0 = k * 0.56 + 0.05;
    const top = 0.036 + 0.007 * Math.abs(k);
    const bot = 0.196 - 0.01 * Math.abs(k);
    plate(B, (u, v) => P(a0 + (u - 0.5) * 0.45, lerp(top, bot, v), 0.0035), 3, 8, 0.0042, M.plate, fore, { bevel: 0.1, crown: 0.0022, uvScale: [0.03, 0.16] });
    for (const d of [top + 0.011, bot - 0.011]) bead(B, P(a0, d, 0.0098).p, 0.0028, M.brass, fore);
  }
  // Leather at either end.
  for (const [d0, w, off] of [[0.018, 0.021, 0.004], [0.214, 0.02, 0.0045]]) {
    const n = 32;
    band(B, (t) => P(t * TAU, d0, off), n, w, 0.0042, M.strap, fore);
  }
  // Lacing down the inside.
  const lace = [];
  for (let k = 0; k <= 9; k++) lace.push(P(PI + (k % 2 ? 0.34 : -0.34), lerp(0.036, 0.196, k / 9), 0.006).p);
  cord(B, lace, 0.0019, M.cord, fore, { segs: 5 });

  // The hand plate: from the wrist over the back of the hand to the knuckles.
  const H = T(`hand${sd}`);
  const o = V3(0, 0, 0).setFromMatrixPosition(H);
  const back = (u, v) => {
    const q = u * 2 - 1;
    const z = q * lerp(0.026, 0.0385, smoothstep(0, 0.7, v)) + 0.003;
    const y = lerp(-0.004, -0.076 + 0.007 * q * q, v);
    return { p: V3(o.x + side * (0.0335 + 0.004 * smoothstep(0, 0.4, v) - 0.0075 * q * q), o.y + y, o.z + z), n: V3(side, 0.05, q * 0.42).normalize() };
  };
  plate(B, back, 6, 6, 0.0036, M.plate, `hand${sd}`, { bevel: 0.07, crown: 0.0015, uvScale: [0.08, 0.08] });
  for (const [u, v] of [[0.14, 0.12], [0.86, 0.12], [0.12, 0.86], [0.88, 0.86]]) bead(B, back(u, v).p.addScaledVector(back(u, v).n, 0.0035), 0.0026, M.brass, `hand${sd}`);
}

// ---------------------------------------------------------------------------
// Hands: a fingerless glove, four fingers closed round the grip and the thumb
// laid across them. Hand-local: wrist at the origin, grip axis along Z through
// (0, -GRIP, 0); the back of the hand faces outward.
// ---------------------------------------------------------------------------

export function hand(S, side) {
  const { B, M, T } = S;
  const sd = side > 0 ? 'L' : 'R';
  const c = new Clay();
  const o = side;
  const G = DIM.GRIP;
  const glove = M.glove;
  const skin = { ...M.skin, rough: 0.6 };
  c.cap([0, 0.03, 0], [o * 0.006, -0.018, 0.001], 0.0275, 0.0255, { m: glove, k: 0.02 });
  c.box(o * 0.0205, -0.049, 0.001, 0.0125, 0.034, 0.041, 0.011, { m: glove, k: 0.016 });
  const R = 0.0262;
  const on = (deg, z, r = R) => [o * Math.cos((deg * PI) / 180) * r, -G - Math.sin((deg * PI) / 180) * r, z];
  const fat = [0.0098, 0.0102, 0.0097, 0.0087];
  for (let f = 0; f < 4; f++) {
    const z = 0.0315 - f * 0.0208;
    const r = fat[f];
    const lean = (f - 1.5) * 0.0012;
    const p = [on(8, z), on(63, z + lean), on(120, z + lean), on(176, z), on(216, z, R * 0.94)];
    c.cap(p[0], p[1], r * 1.1, r, { m: glove, k: 0.006 });
    c.ell(...p[0], r * 1.12, r * 1.12, r * 1.05, { m: glove, k: 0.008 });
    c.cap(p[1], p[2], r * 1.04, r * 0.98, { m: skin, k: 0.003 });
    c.cap(p[2], p[3], r * 1.0, r * 0.94, { m: skin, k: 0.003 });
    c.cap(p[3], p[4], r * 0.95, r * 0.84, { m: skin, k: 0.003 });
  }
  c.cap([o * 0.01, -0.022, 0.024], [-o * 0.013, -0.041, 0.041], 0.0155, 0.0135, { m: glove, k: 0.014 });
  c.cap([-o * 0.013, -0.041, 0.041], [-o * 0.0265, -0.062, 0.043], 0.012, 0.0108, { m: skin, k: 0.004 });
  c.cap([-o * 0.0265, -0.062, 0.043], [-o * 0.0245, -0.085, 0.036], 0.0108, 0.0088, { m: skin, k: 0.004 });
  const fore = T(`fore${sd}`).elements[13];
  c.skin(B, [-0.05, -0.118, -0.05], [0.05, 0.03, 0.066], 0.0047 * Math.sqrt(detail.q), {
    matrix: T(`hand${sd}`),
    weights: (p) => {
      const k = smoothstep(fore - DIM.FOREARM + 0.03, fore - DIM.FOREARM - 0.01, p.y);
      return W([`hand${sd}`, k], [`fore${sd}`, 1 - k]);
    },
    ao: 0.014,
    // Skin shares the face's shader; keep its coordinates well away from the features.
    uv: (x, y, z) => [9 + x, 9 + y],
    paint: (x, y, z, n, { edge, m }) => (m.pat === PAT.face ? [0.92 + 0.1 * edge, 0.86 + 0.1 * edge, 0.84 + 0.1 * edge] : 0.85 + 0.4 * edge),
  });
}

// ---------------------------------------------------------------------------
// Hakama: knife pleats pressed into heavy cloth, laid from the middle outward,
// opening as they fall; the legs begin to part toward the hem.
// ---------------------------------------------------------------------------

export function hakama(S) {
  const { B, M, o } = S;
  const P = profile([
    // y     a      bF     bB     n
    [1.005, 0.160, 0.127, 0.122, 2.3],
    [0.95, 0.178, 0.139, 0.133, 2.3],
    [0.85, 0.214, 0.162, 0.152, 2.2],
    [0.70, 0.256, 0.19, 0.185, 2.1],
    [0.50, 0.294, 0.218, 0.225, 2.05],
    [0.32, 0.32, 0.238, 0.252, 2.05],
    [0.17, 0.332, 0.248, 0.265, 2.05],
  ]);
  const hem = S.hem ?? 0.175;
  const rows = few(26);
  // The mesh follows the pleats, so every pressed edge runs down one column: each
  // column knows its bearing, its place within its pleat (0 = the pressed edge) and
  // which pleat that is, counted from the middle, front and back.
  const columns = [];
  const across = [0, 0.05, 0.12, 0.27, 0.45, 0.65, 0.84, 0.985];
  for (const [mid, n, dir] of [[PI / 2, 4, -1], [PI / 2, 4, 1], [-PI / 2, 3, -1], [-PI / 2, 3, 1]]) {
    const run = [];
    for (let id = 0; id < n; id++) for (const f of across) if (id || f || dir > 0) run.push({ th: mid + dir * ((id + f) / n) * (PI / 2), f, id, front: mid > 0 });
    columns.push(...(dir < 0 ? run.reverse() : run));
  }
  const cols = columns.length;
  const point = ({ th, f, id, front }, y, inset = 0) => {
    const [a, bF, bB, n] = P(y);
    const t = clamp((1.0 - y) / (1.0 - hem), 0, 1);
    // Rising slowly from the fold, then dropping sharply behind the next edge.
    const saw = (1 - f) * smoothstep(0, 0.1, f);
    const depth = lerp(0.012, front ? 0.05 : 0.04, Math.pow(t, 0.8)) * (0.8 + 0.4 * hash(id + (front ? 0 : 7)));
    let r = 1;
    // Between the legs the cloth falls in.
    const mid = Math.exp(-((Math.cos(th) / 0.3) ** 2));
    r -= 0.06 * mid * smoothstep(0.35, 1, t);
    const drape = noise3(Math.cos(th) * 1.7 + 4, y * 4.2, Math.sin(th) * 1.7) - 0.5;
    r += (drape + 0.12) * 0.09 * smoothstep(0.1, 0.7, t);
    const c = Math.cos(th);
    const s = Math.sin(th);
    const e = 2 / n;
    const b = s >= 0 ? bF : bB;
    const x = a * Math.sign(c) * Math.pow(Math.abs(c), e);
    const z = b * Math.sign(s) * Math.pow(Math.abs(s), e);
    const L = Math.hypot(x, z) || 1;
    const k = r + (depth * (saw - 0.28) - inset) / L;
    return [V3(x * k, y, z * k), saw, drape];
  };
  const rings = [];
  const shade = [];
  for (let j = 0; j <= rows; j++) {
    const ring = [];
    for (let i = 0; i < cols; i++) {
      const { th } = columns[i];
      const drop = (noise3(Math.cos(th) * 3, 7, Math.sin(th) * 3) - 0.5) * 0.02 + (S.ragged ? (noise3(Math.cos(th) * 14, 3, Math.sin(th) * 14) - 0.5) * S.ragged : 0);
      const y = lerp(1.005, hem + drop, j / rows);
      const [p, saw, drape] = point(columns[i], y);
      ring.push(p);
      const t = j / rows;
      // Pleat valleys fall into shadow.
      shade.push(lerp(0.85, lerp(0.3, 1.0, Math.pow(saw, 0.6)), smoothstep(0, 0.15, t)) * (0.85 + 0.5 * (drape + 0.3)) * (1 - 0.25 * smoothstep(0.85, 1, t)));
    }
    rings.push(ring);
  }
  const inner = (up, inset) => rings[rows].map((p) => {
    const L = Math.hypot(p.x, p.z);
    return V3(p.x * (1 - inset / L), p.y + up, p.z * (1 - inset / L));
  });
  rings.push(inner(0.003, 0.008), inner(0.09, 0.014));
  const base = B.count;
  B.grid(rings, M.hakama, hakamaWeights, { outward: (p, j) => (j <= rows ? V3(p.x, 0, p.z) : V3(-p.x, 0, -p.z)), uvFn: (u, v) => {
    const i = Math.round(u * cols);
    const th = columns[i % cols].th;
    return [(th < 0 || i === cols ? th + TAU : th) * 0.27, v * 0.86];
  } });
  for (let j = 0; j < rings.length; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(base + j * (cols + 1) + i) * 3 + k] *= j > rows ? 0.35 : shade[j * cols + (i % cols)];
  S.dims.hakamaHem = hem;

  // Its ties: a flat band across the front over the sash, knotted in a small cross.
  const { body } = S;
  band(B, (t) => bodyPoint(body, t * TAU, 0.985 + 0.006 * Math.sin(t * TAU), 0.0175), 72, 0.026, 0.005, { ...M.hakama, pat: PAT.weave }, 'hips');
  const K = bodyPoint(body, PI / 2 + 0.1, 0.984, 0.026);
  const tie = { ...M.hakama, pat: PAT.weave };
  const c = new Clay();
  c.box(K.p.x, K.p.y, K.p.z, 0.036, 0.0125, 0.008, 0.007, { m: tie, k: 0.006, rot: [0, 0, 0.05] });
  c.box(K.p.x, K.p.y, K.p.z + 0.004, 0.0125, 0.034, 0.008, 0.007, { m: tie, k: 0.006, rot: [0.05, 0, 0.04] });
  c.skin(B, [K.p.x - 0.05, K.p.y - 0.045, K.p.z - 0.02], [K.p.x + 0.05, K.p.y + 0.045, K.p.z + 0.025], 0.0045, { weights: 'hips', ao: 0.02 });
  // The stiff board at the small of the back.
  plate(B, (u, v) => bodyPoint(body, -PI / 2 + lerp(-0.62, 0.62, u) * lerp(1, 0.72, v), lerp(1.0, 1.13, v), 0.02), 6, 4, 0.006, { ...M.hakama, pat: 0 }, W(['hips', 0.7], ['spine', 0.3]));
}

// ---------------------------------------------------------------------------
// Shins wound in cloth, split-toed socks, sandals of plaited straw.
// ---------------------------------------------------------------------------

export function leg(S, side) {
  const { B, M, at, T } = S;
  const sd = side > 0 ? 'L' : 'R';
  const shin = at(`shin${sd}`);
  const bone = `shin${sd}`;
  const rp = profile([[0.0, 0.028, -0.004], [0.06, 0.038, -0.006], [0.12, 0.054, -0.008], [0.18, 0.057, -0.011], [0.27, 0.048, -0.006], [0.36, 0.041, 0.0], [0.42, 0.043, 0.0]]);
  const turns = 9;
  const P = (a, d, off = 0) => {
    const [r, dz] = rp(d);
    const f = fract((d / 0.4) * turns + (a / TAU) * side);
    const rr = r + 0.0045 * (1 - f) * smoothstep(0, 0.14, f) + off;
    return [V3(shin.x + Math.cos(a) * rr, shin.y - d, shin.z + dz + Math.sin(a) * rr * 1.06), f];
  };
  const rings = [];
  const shade = [];
  const rows = few(32);
  const cols = few(22);
  for (let j = 0; j <= rows; j++) {
    const ring = [];
    for (let i = 0; i < cols; i++) {
      const [p, f] = P((i / cols) * TAU, lerp(0.045, 0.425, j / rows));
      ring.push(p);
      shade.push(lerp(0.45, 1.08, smoothstep(0, 0.25, f)));
    }
    rings.push(ring);
  }
  const base = B.count;
  B.grid(rings, M.gaiter, bone, { outward: (p) => V3(p.x - shin.x, 0, p.z - shin.z) });
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) for (let k = 0; k < 3; k++) B.col[(base + j * (cols + 1) + i) * 3 + k] *= shade[j * cols + (i % cols)];
  for (const d of [0.352]) {
    const pts = Array.from({ length: 25 }, (_, k) => P((k / 24) * TAU, d, 0.0065)[0]);
    B.grid(tubeRings(pts, 0.0032, 6), M.cord, bone, { tint: (p) => 0.7 + 0.5 * Math.abs(Math.sin((p.x + p.z * 1.3) * 420)) });
  }

  // Foot-local: ankle at the origin, toes +Z; the big toe on the inner side.
  const F = T(`foot${sd}`);
  const fb = `foot${sd}`;
  const m = M.tabi;
  const i = -side;
  const c = new Clay();
  c.cap([0, 0.04, -0.004], [0, -0.025, -0.006], 0.04, 0.0375, { m, k: 0.03 });
  c.ell(0, -0.043, -0.03, 0.033, 0.03, 0.036, { m, k: 0.025 });
  c.cap([0, -0.022, 0.012], [i * 0.004, -0.045, 0.082], 0.036, 0.0245, { m, k: 0.03 });
  c.ell(-i * 0.004, -0.053, 0.088, 0.045, 0.0195, 0.04, { m, k: 0.025 });
  c.cap([i * 0.02, -0.054, 0.1], [i * 0.0215, -0.057, 0.148], 0.0165, 0.0135, { m, k: 0.008 });
  for (let k = 0; k < 4; k++) c.cap([-i * (0.0 + k * 0.0115), -0.055, 0.1], [-i * (-0.001 + k * 0.0125), -0.0585, 0.142 - k * 0.0085], 0.0135 - k * 0.0006, 0.0112 - k * 0.0007, { m, k: 0.012 });
  c.fn((x, y, z) => Math.max(Math.abs(x - i * 0.0085) - 0.0016, 0.108 - z), i * 0.0085, -0.055, 0.135, 0.05, { sub: true, k: 0.004 });
  c.skin(B, [-0.065, -0.085, -0.075], [0.065, 0.04, 0.17], 0.0066 * detail.q, {
    matrix: F, weights: fb, ao: 0.022,
    uv: (x, y, z) => [x, y + z],
    paint: (x, y, z, n, { edge }) => (0.85 + 0.3 * edge) * (0.75 + 0.35 * smoothstep(-0.075, -0.03, y)),
  });
  // Sole: a plaited mat, bound round the edge with straw rope.
  const half = profile([[-0.078, 0.006], [-0.066, 0.026], [-0.04, 0.036], [0.0, 0.036], [0.05, 0.043], [0.095, 0.047], [0.13, 0.04], [0.152, 0.024], [0.16, 0.006]]);
  const f0 = at(fb);
  const sole = [];
  const along = few(34);
  const round = few(20, 12);
  for (let j = 0; j <= along; j++) {
    const z = lerp(-0.078, 0.16, j / along);
    const w = half(z)[0];
    const ring = [];
    for (let k = 0; k < round; k++) {
      const a = (k / round) * TAU;
      const cx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.4);
      const cy = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.55);
      ring.push(V3(f0.x + cx * w - i * 0.003 * smoothstep(0, 0.1, z), f0.y - 0.0675 + cy * 0.0075, f0.z + z));
    }
    sole.push(ring);
  }
  const plait = (p) => 0.62 + 0.55 * Math.abs(Math.sin((p.z - f0.z) * 380 + Math.abs(p.x - f0.x) * 260));
  B.grid(sole, M.straw, fb, { outward: (p, j) => V3(p.x - f0.x, (p.y - f0.y + 0.0675) * 4, j < 2 ? -0.05 : j > along - 2 ? 0.05 : 0), tint: plait });
  const rim = [];
  const turn = few(60);
  for (let k = 0; k <= turn; k++) {
    const a = (k / turn) * TAU;
    const z = 0.041 - 0.119 * Math.cos(a);
    const s = Math.sin(a);
    rim.push(V3(f0.x + Math.sign(s) * half(z)[0] * Math.min(1, Math.abs(s) * 6) - i * 0.003 * smoothstep(0, 0.1, z), f0.y - 0.0635, f0.z + z));
  }
  B.grid(tubeRings(rim, 0.0062, few(7, 5)), M.straw, fb, { tint: (p) => 0.6 + 0.6 * Math.abs(Math.sin((p.z + p.x * 1.6) * 330)) });
  // Cords: from between the toes over the instep, through the side loops, round the ankle.
  const at2 = (x, y, z) => V3(f0.x + x, f0.y + y, f0.z + z);
  for (const s of [1, -1]) {
    cord(B, [at2(i * 0.0085, -0.05, 0.128), at2(i * 0.007 + s * 0.012, -0.0285, 0.098), at2(s * 0.031, -0.026, 0.05), at2(s * 0.0385, -0.05, 0.02)], 0.0042, M.straw, fb, { twist: 330 });
    cord(B, [at2(s * 0.0385, -0.055, 0.022), at2(s * 0.0365, -0.03, -0.012), at2(s * 0.018, -0.012, -0.043), at2(0, -0.006, -0.0465)], 0.0038, M.straw, fb, { twist: 330 });
    cord(B, [at2(s * 0.037, -0.05, 0.02), at2(s * 0.03, -0.004, 0.024), at2(0, 0.012, 0.0345)], 0.0036, M.straw, fb, { twist: 330 });
  }
}

// ---------------------------------------------------------------------------
// The kasa: a wide, shallow cone of woven cane, a little out of true, bound at
// the rim, ribbed beneath.
// ---------------------------------------------------------------------------

function kasa(S) {
  const { B, M, bind, T } = S;
  const R = 0.342;
  const H = bind.hat;
  const drop = -0.012;
  const top = profile([[0, 0.114], [0.012, 0.112], [0.03, 0.103], [0.07, 0.083], [0.12, 0.0615], [0.18, 0.04], [0.24, 0.0215], [0.3, 0.003], [R, -0.0125]]);
  // Out of true: the rim dips and lifts, and has been knocked about.
  const warp = (a, r) => {
    const k = (r / R) ** 2;
    return k * (0.006 * Math.sin(a * 2 + 0.7) + 0.0035 * Math.sin(a * 3 + 2.1) + 0.005 * (noise3(Math.cos(a) * 3 + 8, Math.sin(a) * 3, 1) - 0.5));
  };
  const cols = 88;
  const skin = (y, under) => {
    const rings = [];
    const rs = [0.002, 0.012, 0.024, 0.04, 0.065, 0.09, 0.12, 0.15, 0.18, 0.21, 0.24, 0.27, 0.295, 0.315, 0.33, R];
    for (const r of rs) {
      const ring = [];
      for (let i = 0; i < cols; i++) {
        const a = (i / cols) * TAU;
        const rr = r * (1 + 0.008 * Math.sin(a * 2 + 1.2) * (r / R));
        ring.push(V3(H.x + Math.cos(a) * rr, H.y + drop + top(r)[0] + y + warp(a, r), H.z + Math.sin(a) * rr));
      }
      rings.push(ring);
    }
    B.grid(rings, M.hat, 'hat', {
      outward: () => V3(0, under ? -1 : 1, 0),
      uvFn: (u, v) => [u, rs[Math.round(v * (rs.length - 1))]],
      tint: (p) => {
        const r = Math.hypot(p.x - H.x, p.z - H.z) / R;
        const a = Math.atan2(p.z - H.z, p.x - H.x);
        // Weathered: grey-brown stains toward the rim and in streaks down the slope.
        const st = noise3(Math.cos(a) * 4, r * 2.5, Math.sin(a) * 4);
        const dirt = smoothstep(0.45, 0.85, st * 0.75 + r * 0.32);
        const k = (under ? 0.42 : 1) * (1.04 - 0.42 * dirt);
        return [k, k * (1 - 0.04 * dirt), k * (1 - 0.02 * dirt)];
      },
    });
  };
  skin(0, false);
  skin(-0.0055, true);
  // Rim binding: cane wrapped with split cord.
  const rim = [];
  for (let k = 0; k <= 120; k++) {
    const a = (k / 120) * TAU;
    const rr = R * (1 + 0.008 * Math.sin(a * 2 + 1.2));
    rim.push(V3(H.x + Math.cos(a) * rr, H.y + drop + top(R)[0] - 0.003 + warp(a, R), H.z + Math.sin(a) * rr));
  }
  B.grid(tubeRings(rim, 0.0056, 7), M.straw, 'hat', { tint: (p) => {
    const a = Math.atan2(p.z - H.z, p.x - H.x);
    return fract(a * 23) < 0.13 ? 0.35 : 0.85 + 0.35 * fract(a * 91);
  } });
  // Beneath: ribs and hoops, and the ring that sits on the head.
  const under = (a, r) => V3(H.x + Math.cos(a) * r, H.y + drop + top(r)[0] - 0.0085 + warp(a, r), H.z + Math.sin(a) * r);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU + 0.13;
    B.grid(tubeRings([0.075, 0.13, 0.19, 0.25, 0.3, R - 0.006].map((r) => under(a, r)), 0.003, 5), M.straw, 'hat', { tint: () => 0.55 });
  }
  for (const r of [0.15, 0.22, 0.285]) {
    B.grid(tubeRings(Array.from({ length: 61 }, (_, k) => under((k / 60) * TAU, r).add(V3(0, -0.003, 0))), 0.0024, 5), M.straw, 'hat', { tint: () => 0.5 });
  }
  const ring = new THREE.CylinderGeometry(0.0895, 0.0925, 0.03, 30, 1, true);
  B.add(ring, M.straw, 'hat', { matrix: T('hat', 0, drop + 0.05, -0.004), tint: () => 0.45 });
  // The peak: a plaited button and a twist of cord.
  bead(B, V3(H.x, H.y + drop + 0.117, H.z), 0.0135, M.straw, 'hat', 0.75);
  B.grid(tubeRings(Array.from({ length: 21 }, (_, k) => V3(H.x + Math.cos((k / 20) * TAU) * 0.0165, H.y + drop + 0.1115, H.z + Math.sin((k / 20) * TAU) * 0.0165)), 0.0034, 6), M.cord, 'hat');
  // A few reeds sprung loose along the rim.
  for (let k = 0; k < 34; k++) {
    const a = hash(k) * TAU;
    const out = V3(Math.cos(a), 0, Math.sin(a));
    const run = V3(-out.z, 0, out.x).multiplyScalar(hash(k + 40) > 0.5 ? 1 : -1);
    const p0 = under(a, R - 0.012).add(V3(0, 0.004, 0));
    const len = 0.018 + 0.028 * hash(k + 80);
    const p1 = p0.clone().addScaledVector(out, 0.012 + 0.4 * len * hash(k + 7)).addScaledVector(run, len).add(V3(0, -0.004 - 0.01 * hash(k + 13), 0));
    B.grid(tubeRings([p0, p0.clone().lerp(p1, 0.5).addScaledVector(out, 0.003), p1], (t) => 0.0011 * (1 - t * 0.75), 3), M.straw, 'hat', { tint: () => 0.7 + 0.5 * hash(k + 3) });
  }
  S.dims.hatRadius = R;
}

// ---------------------------------------------------------------------------
// The sword on its own bone (origin at the right hand's grip, blade toward +Z,
// edge down), and the scabbard and short sword thrust through the sash.
// ---------------------------------------------------------------------------

// A faceted section, so the ridge line and the flat catch the sun separately,
// sweeping up into the point.
export function bladeGeometry(len, width, sori) {
  const segs = few(40);
  const sec = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y0 = sori * t * t;
    const kt = Math.max(0, (t - 0.92) / 0.08);
    const tip = Math.sqrt(Math.max(0, 1 - kt * kt));
    const w = width * (1 - 0.26 * t) * (kt > 0 ? tip : 1);
    const th = width * 0.24 * (1 - 0.4 * t) * (kt > 0 ? tip : 1);
    const z = t * len;
    sec.push([[0, y0, z, 0, t], [th / 2, y0 - w * 0.3, z, 0.28, t], [0, y0 - w, z, 1, t], [-th / 2, y0 - w * 0.3, z, 0.28, t]]);
  }
  const pos = [];
  const uv = [];
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < 4; k++) {
      const [a, b, c, d] = [sec[i][k], sec[i][(k + 1) % 4], sec[i + 1][k], sec[i + 1][(k + 1) % 4]];
      for (const v of [a, b, c, b, d, c]) {
        pos.push(v[0], v[1], v[2]);
        uv.push(v[3], v[4] * len);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// A bar of oval section along Z: half-widths rx, ry as functions of t.
export function bar(z0, z1, n, rx, ry, cy = () => 0, segs = 18) {
  segs = few(segs);
  n = few(n);
  const rings = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    rings.push(Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU;
      return V3(Math.cos(a) * rx(t), cy(t) + Math.sin(a) * ry(t), lerp(z0, z1, t));
    }));
  }
  return rings;
}

// Hilt fittings shared by both swords, along Z from the guard at `z0` back to z0 - len.
export function hilt(S, mx, bone, z0, len, dir, k = 1) {
  const { B, M } = S;
  const put = (rings, m, o = {}) => B.grid(rings.map((r) => r.map((p) => p.applyMatrix4(mx))), m, bone, o);
  const waist = (t) => 1 - 0.12 * Math.sin(PI * clamp(t, 0, 1));
  put(bar(z0, z0 + dir * len, 26, (t) => 0.0132 * k * waist(t), (t) => 0.0172 * k * waist(t)), M.grip, { uvFn: (u, v) => [u, v * len] });
  // Collar, end cap, and an ornament caught under the wrapping on either side.
  put(capRings(bar(z0 - dir * 0.002, z0 + dir * 0.012, 3, () => 0.0146 * k, () => 0.0188 * k), false, 0), M.brass);
  put(capRings(bar(z0 + dir * (len - 0.012), z0 + dir * (len + 0.006), 4, (t) => 0.0145 * k * (1 - 0.18 * t * t), (t) => 0.0188 * k * (1 - 0.18 * t * t)), true, 0.003), M.brass);
  for (const s of [1, -1]) {
    const g = new THREE.SphereGeometry(1, 10, 8);
    g.scale(0.0025, 0.0045 * k, 0.017 * k);
    B.add(g, M.brass, bone, { matrix: mx.clone().multiply(new THREE.Matrix4().makeTranslation(s * 0.0125 * k, 0, z0 + dir * len * (s > 0 ? 0.36 : 0.6))) });
  }
}

export const GUARD = [[0.011, 0.0022], [0.024, 0.0022], [0.031, 0.0024], [0.0335, 0.0038], [0.0375, 0.0036], [0.0392, 0.0015], [0.0392, -0.0015], [0.0375, -0.0036], [0.0335, -0.0038], [0.031, -0.0024], [0.024, -0.0022], [0.011, -0.0022]];

export function katana(S, { len = 0.72, handle = 0.25, width = 0.031, sori = 0.022 } = {}) {
  const { B, M } = S;
  const I = new THREE.Matrix4();
  const blade = bladeGeometry(len, width, sori);
  blade.translate(0, 0.012, 0.09);
  B.add(blade, M.steel, 'sword');
  B.grid(bar(0.062, 0.088, 3, () => 0.0052, () => 0.0166, () => -0.0035), M.brass, 'sword');
  B.add(lobes(GUARD, 40, 0.055), M.iron, 'sword', { matrix: new THREE.Matrix4().makeTranslation(0, -0.002, 0.058), tint: (p) => 0.8 + 0.5 * noise3(p.x * 160, p.y * 160, 1) });
  hilt(S, I, 'sword', 0.053, handle, -1);
  S.dims.bladeLen = len;
  S.dims.handle = handle;
}

export function scabbards(S, { len = 0.74, short = true } = {}) {
  const { B, M, bind } = S;
  const saya = bind.saya;
  const frame = (pos, e) => new THREE.Matrix4().makeRotationFromEuler(e).setPosition(pos);
  const sheath = (mx, len, bend, k) => {
    const put = (rings, m, o = {}) => B.grid(rings.map((r) => r.map((p) => p.applyMatrix4(mx))), m, 'saya', o);
    const cy = (t) => bend * t * t;
    put(capRings(bar(0.0, -len, 26, (t) => 0.0118 * k * (1 - 0.1 * t), (t) => 0.0185 * k * (1 - 0.16 * t), cy), false, 0), M.lacquer, { tint: (p) => 0.8 + 0.6 * noise3(p.x * 40, p.y * 40, p.z * 40) });
    put(bar(0.003, -0.016, 2, () => 0.0132 * k, () => 0.02 * k), M.brass);
    put(capRings(bar(-len + 0.045, -len - 0.004, 5, (t) => 0.0116 * k * (1 - 0.2 * t * t), (t) => 0.0168 * k * (1 - 0.2 * t * t), (t) => cy(1 - 0.045 / len * (1 - t))), true, 0.004), M.brass);
    // The knob the cord passes through.
    B.add(new THREE.SphereGeometry(0.0062 * k, 10, 8), M.lacquer, 'saya', { matrix: mx.clone().multiply(new THREE.Matrix4().makeTranslation(0.0125 * k, 0.002, -0.095)) });
  };
  const m1 = frame(saya.clone(), SAYA_EULER);
  sheath(m1, len, -0.035, 1);
  // Cord wound round it, one end looped and hanging.
  const P = (x, y, z) => V3(x, y, z).applyMatrix4(m1);
  for (let k = 0; k < 6; k++) {
    const z = -0.092 - k * 0.0078;
    B.grid(tubeRings(Array.from({ length: 17 }, (_, i) => P(Math.cos((i / 16) * TAU) * 0.0142, Math.sin((i / 16) * TAU) * 0.0208 - 0.001, z - 0.0078 * (i / 16))), 0.0037, 6), M.knot, 'saya', { tint: (p) => 0.7 + 0.45 * Math.abs(Math.sin((p.x + p.y * 1.4 + p.z) * 330)) });
  }
  cord(B, [P(0.014, 0, -0.098), P(0.034, -0.03, -0.12), P(0.036, -0.09, -0.15), P(0.024, -0.12, -0.185), P(0.013, -0.075, -0.2), P(0.013, -0.02, -0.17), P(0.012, 0.0, -0.14)], 0.0036, M.knot, 'saya', { twist: 330 });
  if (!short) return;
  // The short sword, sheathed.
  const e2 = new THREE.Euler(-0.38, -0.46, 0.3, 'YXZ');
  const m2 = frame(saya.clone().add(V3(-0.035, 0.012, 0.03)), e2);
  sheath(m2, 0.5, -0.022, 0.92);
  B.add(lobes(GUARD.map(([r, z]) => [r * 0.82, z]), 36, 0.05), M.iron, 'saya', { matrix: m2.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0075)) });
  hilt(S, m2, 'saya', 0.012, 0.165, 1, 0.92);
}
