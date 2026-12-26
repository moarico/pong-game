import * as THREE from 'three';
import { smoothstep, lerp, clamp, tubeRings, capRings } from './meshbuilder.js';
import { Clay, noise3 } from './sculpt.js';
import { W } from './rig.js';

// ---------------------------------------------------------------------------
// The samurai's head: a lean face with a heavy brow, high cheekbones and a square
// jaw, sculpted in clay with lids cut round real eyeballs, and shaggy black hair
// laid on lock by lock. Finer things (brows, lashes, stubble) are drawn by the
// character shader from uv = face coordinates in metres.
// ---------------------------------------------------------------------------

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const fractional = (x) => x - Math.floor(x);
// The eye line on the head's axis, relative to the head bone.
export const FACE_C = V3(0, 0.105, 0.015);
// Eyes, face coordinates; the shader's lashes follow the same almond.
const EYE = { x: 0.0315, y: 0.0, z: 0.0735, r: 0.0122 };

// stern 0..1: heavy, lowered lids and a brow pulled down to the nose.
function faceClay(M, stern = 0) {
  const c = new Clay({ mirror: true });
  const m = M.skin;
  c.ell(0, 0.034, -0.012, 0.0745, 0.086, 0.1, { m, k: 0.03 }); // cranium
  c.ell(0, 0.044, 0.044, 0.056, 0.042, 0.046, { m, k: 0.03 }); // forehead
  c.ell(0, -0.036, 0.03, 0.057, 0.062, 0.053, { m, k: 0.03 }); // the block of the face
  c.cap([0.05, -0.06, 0.002], [0.02, -0.103, 0.058], 0.0175, 0.0145, { m, k: 0.03 }); // jaw
  c.ell(0.0515, -0.05, 0.0, 0.0145, 0.024, 0.02, { m, k: 0.024 });
  c.ell(0.034, -0.048, 0.052, 0.024, 0.034, 0.027, { m, k: 0.03 }); // the flesh of the cheek
  c.ell(0, -0.1065, 0.0735, 0.0205, 0.0135, 0.0135, { m, k: 0.016 }); // chin
  c.ell(0.0105, -0.108, 0.0765, 0.0085, 0.009, 0.009, { m, k: 0.01 });
  c.ell(0, -0.072, 0.0655, 0.0245, 0.021, 0.0205, { m, k: 0.022 }); // mouth
  c.ell(0.0425, -0.0175, 0.052, 0.02, 0.0135, 0.0205, { m, k: 0.032, rot: [0, 0.75, -0.25] }); // cheekbone
  c.cap([0.0115, 0.0165, 0.088], [0.048, 0.0205, 0.0665], 0.0082, 0.0072, { m, k: 0.012 }); // brow
  c.ell(0.031, 0.0, 0.0925, 0.0185, 0.0108, 0.0115, { sub: true, k: 0.012 }); // socket
  c.ell(EYE.x, EYE.y, EYE.z, 0.0138, 0.0135, 0.0136, { m, k: 0.0035 }); // lids over the eye
  if (stern) c.cap([0.0125, 0.0092, 0.0925], [0.048, 0.0142, 0.0725], 0.0052, 0.0046, { m, k: 0.007 }); // hooded
  c.cap([0, 0.012, 0.0855], [0, -0.034, 0.0955], 0.0075, 0.0105, { m, k: 0.014 }); // nose: its root, bridge, tip and wings
  c.cap([0, 0.01, 0.0893], [0, -0.0365, 0.106], 0.0046, 0.0056, { m, k: 0.012 });
  c.ell(0, -0.0415, 0.105, 0.0068, 0.0066, 0.0078, { m, k: 0.01 });
  c.ell(0.0088, -0.0452, 0.0945, 0.0055, 0.0053, 0.009, { m, k: 0.008 });
  c.ell(0.0062, -0.0525, 0.1, 0.0026, 0.002, 0.0042, { sub: true, k: 0.002 }); // nostril
  c.ell(0.0595, -0.058, 0.0755, 0.0145, 0.021, 0.0095, { sub: true, k: 0.034 }); // hollow cheek
  c.ell(0.083, 0.03, 0.046, 0.013, 0.026, 0.026, { sub: true, k: 0.02 }); // temple
  c.cap([0, -0.0665, 0.0885], [0.0175, -0.072, 0.0795], 0.0043, 0.0018, { m, k: 0.0045 }); // lips
  c.cap([0, -0.0778, 0.0868], [0.0145, -0.0745, 0.0808], 0.0055, 0.0022, { m, k: 0.0045 });
  c.cap([0, -0.0722, 0.0945], [0.017, -0.0734, 0.084], 0.0014, 0.0006, { sub: true, k: 0.0045 });
  c.ell(0, -0.0905, 0.091, 0.0145, 0.0034, 0.0048, { sub: true, k: 0.0065 }); // under the lip
  c.cap([0, -0.0555, 0.0965], [0, -0.0625, 0.0945], 0.0015, 0.0018, { sub: true, k: 0.0035 }); // philtrum
  // The opening between the lids: an almond, its outer corner a little higher.
  c.fn((x, y, z) => {
    const t = (x - EYE.x) / 0.0148;
    const w = Math.max(1 - t * t, 0);
    const up = 0.0034 * (1 - 0.5 * stern) * Math.pow(w, 0.7) + (0.001 + 0.0006 * stern) * t;
    const lo = -0.0029 * (1 - 0.2 * stern) * Math.pow(w, 0.85) + 0.0008 * t;
    const e = y - EYE.y;
    return Math.max(Math.max(e - up, lo - e) * 0.85, (Math.abs(t) - 1) * 0.0148, EYE.z + 0.002 - z);
  }, EYE.x, EYE.y, 0.088, 0.02, { sub: true, k: 0.0012 });
  // Neck, with the cords of muscle that run up behind the ears.
  c.cap([0, -0.07, -0.03], [0, -0.235, -0.032], 0.047, 0.053, { m, k: 0.022 });
  c.cap([0.052, -0.04, -0.03], [0.018, -0.215, 0.018], 0.011, 0.0105, { m, k: 0.016 });
  c.ell(0, -0.158, 0.0165, 0.009, 0.011, 0.0085, { m, k: 0.012 });
  c.maxRelief = 0.004;
  // Drawn-down brows: two short creases between them.
  c.fine = (x, y, z) => (z < 0.05 ? 0 : -0.0011 * Math.exp(-(((x - 0.0058) / 0.0016) ** 2) - (((y - 0.0255) / 0.0085) ** 2))
    - 0.0007 * Math.exp(-(((y - 0.046 - x * 0.04) / 0.0013) ** 2)) * smoothstep(0.045, 0.02, x)
    - 0.0005 * Math.exp(-(((x - 0.0235 - (y + 0.06) * -0.35) / 0.0022) ** 2)) * smoothstep(-0.074, -0.066, y) * smoothstep(-0.044, -0.054, y)
    + 0.00022 * noise3(x * 420, y * 420, z * 420));
  return c;
}

// S.head (all optional): hair 0..1 how thick, ears, cords (of a hat), top: how high the
// skin is modelled, before a helmet covers it; stern 0..1 how he glares.
export function sculptHead(S) {
  const { B, M, bind, T } = S;
  const { hair: thick = 1, ears = true, cords = true, top = 0.064, low = -0.17, stern = 0 } = S.head || {};
  const q = S.coarse || 1;
  const head = bind.head;
  const O = head.clone().add(FACE_C);
  const place = new THREE.Matrix4().makeTranslation(O.x, O.y, O.z);
  const face = faceClay(M, stern);
  S.face = face;
  const weights = (p) => {
    const a = smoothstep(1.46, 1.51, p.y);
    const b = smoothstep(1.545, 1.595, p.y + Math.max(0, p.z) * 0.6);
    return W(['chest', 1 - a], ['neck', a * (1 - b)], ['head', b]);
  };
  // Only what shows between hat, hair and scarf.
  face.skin(B, [-0.0805, low, -0.034], [0.0805, top, 0.1215], 0.0033 * Math.sqrt(q), {
    matrix: place,
    weights,
    ao: 0.022,
    aoK: 0.85,
    uv: (x, y) => [x, y],
    paint: (x, y, z, n, { ao }) => {
      const ax = Math.abs(x);
      const g = (cx, cy, sx, sy) => Math.exp(-(((ax - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));
      const front = smoothstep(0.03, 0.07, z);
      // Warmer over nose, cheeks and ears; darker round the eyes; lips rosy; shadowed jaw.
      const warm = (0.7 * g(0.044, -0.02, 0.02, 0.016) + 0.8 * g(0, -0.042, 0.016, 0.014)) * front;
      const eye = g(EYE.x, 0.001, 0.021, 0.0125) * front;
      const lip = Math.exp(-((ax / 0.0185) ** 4)) * smoothstep(-0.0855, -0.0825, y) * smoothstep(-0.0605, -0.0645, y) * smoothstep(0.076, 0.082, z);
      const jaw = smoothstep(-0.05, -0.085, y) * (1 - lip) + 0.7 * g(0, -0.0585, 0.022, 0.005) * front;
      // Grime and lack of sleep in the sockets of a man who lives rough.
      const mott = (0.93 + 0.14 * noise3(x * 70 + 4, y * 70, z * 70)) * (1 - 0.5 * stern * g(EYE.x, 0.002, 0.026, 0.016) * front);
      // Folds in skin glow red rather than turning grey.
      const deep = 1 - ao;
      return [
        mott * (1 - 0.18 * eye - 0.16 * lip - 0.2 * jaw) * (1 + 0.2 * deep),
        mott * (1 - 0.17 * warm - 0.3 * eye - 0.42 * lip - 0.2 * jaw),
        mott * (1 - 0.2 * warm - 0.27 * eye - 0.4 * lip - 0.13 * jaw),
      ];
    },
  });

  // Eyes: looking straight ahead, a touch inward; uv = position on the ball in radii.
  for (const s of [1, -1]) {
    const g = new THREE.SphereGeometry(EYE.r, q > 1 ? 12 : 20, q > 1 ? 8 : 14);
    B.add(g, M.eye, 'head', { matrix: new THREE.Matrix4().makeTranslation(O.x + s * EYE.x, O.y + EYE.y, O.z + EYE.z), uvFn: (p) => (p.z > 0 ? [(p.x / EYE.r) * s, p.y / EYE.r] : [2, 2]) });
  }
  // Ears: a cupped shell with a rolled rim, mostly under the hair.
  if (ears) for (const s of [1, -1]) {
    const c = new Clay();
    const m = M.ear;
    c.ell(s * 0.0765, -0.002, -0.014, 0.006, 0.0285, 0.0165, { m, k: 0.006, rot: [-0.18, s * 0.42, 0] });
    c.ell(s * 0.0755, -0.0265, -0.007, 0.0045, 0.009, 0.008, { m, k: 0.006 });
    c.ell(s * 0.0835, 0.002, -0.0125, 0.0055, 0.019, 0.0095, { sub: true, k: 0.004, rot: [-0.18, s * 0.42, 0] });
    c.skin(B, [s * 0.078 - 0.02, -0.042, -0.042], [s * 0.078 + 0.02, 0.036, 0.014], 0.0032 * q, { matrix: place, weights: 'head', ao: 0.012 });
  }
  if (thick > 0) hair(S, face, O, thick);
  if (cords) chinCords(S, face, O);
}

// ---------------------------------------------------------------------------
// Hair. Each lock is grown from its root: it sets off across the scalp in its own
// direction, bends to gravity, and is pushed clear of the skull as it goes, so the
// locks lie on the head where they touch it and hang free where they don't. A lock
// is three flat strands that part toward their pointed ends.
// ---------------------------------------------------------------------------

function hair(S, face, O, thick) {
  const { B, M } = S;
  const L = face.prims;
  const m = M.hair;
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const rr = (a, b) => a + rnd() * (b - a);
  const field = (p) => face.at(L, p.x, p.y, p.z);
  const g = V3(0, 0, 0);
  const grad = (p) => {
    const e = 0.002;
    g.set(face.at(L, p.x + e, p.y, p.z) - face.at(L, p.x - e, p.y, p.z), face.at(L, p.x, p.y + e, p.z) - face.at(L, p.x, p.y - e, p.z), face.at(L, p.x, p.y, p.z + e) - face.at(L, p.x, p.y, p.z - e));
    return g.normalize();
  };
  // A close cap beneath, so no scalp shows between locks.
  const cap = [];
  for (let j = 0; j <= 12; j++) {
    const ring = [];
    const around = thick < 1 ? 26 : 48;
    for (let i = 0; i < around; i++) {
      const th = (i / around) * Math.PI * 2;
      const front = Math.max(0, Math.sin(th));
      const back = Math.max(0, -Math.sin(th));
      const low = lerp(-0.012, 0.047, front * front) - 0.075 * Math.pow(back, 1.3);
      const y = lerp(0.118, low, j / 12);
      const dir = V3(Math.cos(th), 0, Math.sin(th));
      let r = 0.16;
      for (let k = 0; k < 30; k++) {
        const d = face.at(L, dir.x * r, y, dir.z * r - 0.01) - 0.0045;
        if (d < 3e-4) break;
        r -= d * 0.9;
        if (r < 0.004) { r = 0.004; break; }
      }
      ring.push(V3(dir.x * r, y, dir.z * r - 0.01).add(O));
    }
    cap.push(ring);
  }
  B.grid(cap, m, 'head', { outward: (p) => V3(p.x - O.x, 0.3 * (p.y - O.y), p.z - O.z), uvFn: (u, v) => [u * 14, v * 0.4], tint: () => 0.55 });

  const weights = (p) => {
    // What hangs behind swings with the tail bone, a little.
    const k = smoothstep(O.y - 0.03, O.y - 0.15, p.y) * smoothstep(O.z - 0.02, O.z - 0.07, p.z) * 0.55;
    return W(['head', 1 - k], ['tail', k]);
  };
  // th: bearing of the root (0 his left, pi/2 front); y0 its height; sweep: which way
  // it sets off (radians from straight down, + toward higher th); len; w: width; lift:
  // how far it rides above the scalp; stiff: how slowly it bends to gravity.
  let nth = 0;
  const lock = (th, y0, sweep, len, w, lift, { stiff = 0.8, curl = 0, strands = thick < 1 ? 2 : 3 } = {}) => {
    // Thinner hair: some locks are left out and the rest are broader.
    if (thick < 1 && fractional(nth++ * 0.618) > thick) return;
    if (thick < 1) w *= 1.25;
    const n = thick < 1 ? 7 : 10;
    const root = V3(Math.cos(th) * 0.13, y0, Math.sin(th) * 0.13 - 0.01);
    for (let k = 0; k < 20; k++) {
      const d = field(root) - lift * 0.5;
      if (Math.abs(d) < 3e-4) break;
      root.addScaledVector(grad(root), -d);
    }
    const shadeK = rr(0.7, 1.25);
    const uvK = Math.floor(rnd() * 40);
    for (let s = 0; s < strands; s++) {
      const p = root.clone();
      const nrm = grad(p).clone();
      const side = V3(-Math.sin(th), 0, Math.cos(th));
      const down = V3(0, -1, 0).addScaledVector(nrm, nrm.y).normalize();
      const off = strands > 1 ? (s / (strands - 1)) * 2 - 1 : 0;
      const dir = down.multiplyScalar(Math.cos(sweep)).addScaledVector(side, Math.sin(sweep)).normalize();
      p.addScaledVector(side, off * w * 0.32);
      const l = len * rr(0.82, 1.08) * (s === 1 ? 1 : 0.9);
      const ds = l / n;
      const pts = [];
      const ups = [];
      const myLift = lift + 0.0016 * s;
      const bend = curl + off * 0.55 * rr(0.5, 1.2);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const d = field(p);
        const want = lerp(myLift * 0.6, myLift, Math.min(1, t * 3));
        nrm.lerp(grad(p), d < 0.03 ? 0.7 : 0.15).normalize();
        if (d < want) p.addScaledVector(g, want - d);
        pts.push(p.clone());
        ups.push(nrm.clone());
        // Gravity, and the lock's own bend near the tip.
        dir.y -= (1 - stiff) * 0.9 + 0.12 * t;
        dir.addScaledVector(side, bend * 0.3 * t * t);
        dir.addScaledVector(nrm, 0.16 * t * t * (0.4 + Math.abs(curl)));
        dir.normalize();
        p.addScaledVector(dir, ds);
      }
      // A shallow trough in section, widest a third of the way down, drawn to a point.
      const rings = pts.map((q, k) => {
        const t = k / n;
        const wd = w * (strands > 1 ? 0.62 : 1) * (0.5 + 0.5 * smoothstep(0, 0.28, t)) * Math.pow(1 - Math.pow(t, 1.9), 0.9) + 0.0006;
        const T = pts[Math.min(k + 1, n)].clone().sub(pts[Math.max(k - 1, 0)]).normalize();
        const X = V3(0, 0, 0).crossVectors(T, ups[k]).normalize();
        const U = V3(0, 0, 0).crossVectors(X, T).normalize();
        return [-1, -0.5, 0, 0.5, 1].map((u) => q.clone().addScaledVector(X, u * wd * 0.5).addScaledVector(U, wd * 0.2 * (1 - u * u)).add(O));
      });
      const f = shadeK * rr(0.85, 1.15);
      B.grid(rings, m, weights, { closed: false, outward: (p2, j) => ups[j], uvFn: (u, v) => [uvK + s * 3 + u, v], tint: (p2) => f * lerp(0.6, 1, smoothstep(0, 0.02, field(p2.clone().sub(O)))) });
    }
  };
  const deg = Math.PI / 180;
  // Behind: shaggy to the collar, longest at the nape, in two layers.
  for (let k = 0; k < 15; k++) {
    const u = (k / 14) * 2 - 1;
    lock((-90 + u * 82) * deg + rr(-0.05, 0.05), rr(0.02, 0.05), rr(-0.25, 0.25), rr(0.155, 0.2) - 0.035 * Math.abs(u), rr(0.022, 0.03), 0.006, { curl: rr(-0.6, 0.6) });
  }
  for (let k = 0; k < 14; k++) {
    const u = (k / 13) * 2 - 1;
    lock((-90 + u * 88) * deg + rr(-0.06, 0.06), rr(0.085, 0.1), rr(-0.3, 0.3), rr(0.15, 0.215) - 0.03 * Math.abs(u), rr(0.022, 0.032), 0.0105, { curl: rr(-0.8, 0.8) });
  }
  // The sides: over the ears and past the jaw, framing the face.
  for (const s of [1, -1]) {
    const A = (d) => (s > 0 ? d : 180 - d) * deg;
    for (let k = 0; k < 7; k++) lock(A(-16 + k * 8.5 + rr(-2, 2)), rr(0.08, 0.098), s * rr(-0.35, 0.05), rr(0.145, 0.19), rr(0.019, 0.026), 0.0065 + 0.0006 * k, { curl: s * rr(-0.7, 0.5) });
    for (let k = 0; k < 4; k++) lock(A(36 + k * 7 + rr(-2, 2)), rr(0.082, 0.092), s * rr(-0.75, -0.35), rr(0.13, 0.18), rr(0.013, 0.019), 0.0095, { stiff: 0.84, curl: s * rr(-0.9, -0.1) });
  }
  // The fringe: parted off centre, swept to either side, a strand or two across the brow.
  const fringe = [[106, 0.55, 0.1], [98, 0.4, 0.075], [91, 0.15, 0.09], [84, -0.25, 0.072], [77, -0.45, 0.095], [70, -0.6, 0.085], [114, 0.75, 0.095], [122, 0.8, 0.105], [62, -0.75, 0.105]];
  for (const [d, sw, len] of fringe) lock(d * deg + rr(-0.03, 0.03), rr(0.082, 0.09), sw + rr(-0.1, 0.1), 0.012 + len * rr(0.85, 1.1), rr(0.011, 0.017), 0.007 + rnd() * 0.003, { stiff: 0.86, curl: Math.sign(sw) * rr(0.1, 0.7) });
}

// The kasa's cords: from the ring inside the hat, down before the ears and along the
// jaw to a knot under the chin, two ends hanging.
function chinCords(S, face, O) {
  const { B, M } = S;
  const L = face.prims;
  const knot = V3(0, -0.1275, 0.068);
  const weights = (p) => {
    const k = smoothstep(O.y + 0.05, O.y, p.y);
    return W(['hat', 1 - k], ['head', k]);
  };
  const lay = (p, off) => {
    for (let k = 0; k < 12; k++) {
      const d = face.at(L, p.x, p.y, p.z) - off;
      const e = 0.002;
      const g = V3(face.at(L, p.x + e, p.y, p.z) - face.at(L, p.x - e, p.y, p.z), face.at(L, p.x, p.y + e, p.z) - face.at(L, p.x, p.y - e, p.z), face.at(L, p.x, p.y, p.z + e) - face.at(L, p.x, p.y, p.z - e)).normalize();
      p.addScaledVector(g, -d);
      if (Math.abs(d) < 2e-4) break;
    }
    return p;
  };
  const run = (pts, r, w) => {
    const c = new THREE.CatmullRomCurve3(pts).getPoints(pts.length * 5);
    B.grid(capRings(tubeRings(c, () => r, 7), true, 0.001), M.knot, w, { tint: (p) => 0.7 + 0.45 * Math.abs(Math.sin((p.x + p.y * 1.3 + p.z) * 420)) });
  };
  for (const s of [1, -1]) {
    const pts = [V3(s * 0.088, 0.085, 0.0)];
    for (const [x, y, z] of [[0.08, 0.035, 0.014], [0.076, 0.0, 0.022], [0.07, -0.04, 0.026], [0.056, -0.082, 0.032], [0.034, -0.112, 0.05], [0.014, -0.126, 0.064]]) pts.push(lay(V3(s * x, y, z), 0.0034));
    pts.push(knot.clone().setX(s * 0.002));
    run(pts.map((p) => p.add(O)), 0.0027, weights);
    const e = knot.clone().add(V3(s * 0.017, -0.03, 0.026));
    run([knot.clone(), knot.clone().add(V3(s * 0.011, -0.01, 0.017)), e].map((p) => p.clone().add(O)), 0.0024, 'head');
    const tuft = [e, e.clone().add(V3(s * 0.003, -0.019, 0.006))].map((p) => p.clone().add(O));
    B.grid(tubeRings([tuft[0], tuft[0].clone().lerp(tuft[1], 0.5), tuft[1]], (t) => 0.0028 + 0.0022 * t, 7), M.knot, 'head', { tint: () => 0.85 });
  }
  const g = new THREE.SphereGeometry(0.0068, 12, 10);
  B.add(g, M.knot, 'head', { matrix: new THREE.Matrix4().makeTranslation(O.x + knot.x, O.y + knot.y, O.z + knot.z) });
}
