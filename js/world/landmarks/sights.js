// Wind turbines, airship, roof tops, rift, waterfall, castle, fountain and launch pads.
import * as THREE from 'three';
import { Solid, lin } from '../shape.js';
import { WHITE, RED, GLOW, YEL, BLUE, DARK, NEON, STEEL, MET, mv } from './palette.js';
import { RIFT, FALLS, PLACES } from '../island.js';
import { custom } from '../../core/materials.js';
import { A } from '../../core/assets.js';

export const Sights = {
  // ---------- wind turbines on the hilltops ----------
  turbines() {
    const s = new Solid(), I = this.land.isl, near = [[-250, 150], [-206, 194], [96, -72], [180, -22], [-215, -120], [250, 10], [70, 128 + 34], [-20, 165]]; this.wind = [];
    for (const [cx, cz] of near) { let best = null; for (let a = -12; a <= 12; a += 3) for (let b = -12; b <= 12; b += 3) { const x = cx + a, z = cz + b, y = this.h(x, z); if (y < 5 || this.towns.avoid.some((q) => x > q.x0 - 2 && x < q.x1 + 2 && z > q.z0 - 2 && z < q.z1 + 2) || I.pads.some((p) => Math.abs(x - p.x) < p.hx + 5 && Math.abs(z - p.z) < p.hz + 5) || I.roadD[Math.round((z + I.H) / I.S) * I.V + Math.round((x + I.H) / I.S)] < 5) continue; if (!best || y > best[1]) best = [x, y, z]; } if (!best || this.wind.length > 5) continue; const [x, y, z] = best, H = 25; s.spun([x, y - 1, z], [[0, 1.05], [1.2, 1.0], [H + 1, 0.55]], 14, WHITE, { ro: 0.4 }); s.box(x - 0.75, y + H - 0.1, z - 1.8, x + 0.75, y + H + 1.4, z + 2.6, WHITE); s.box(x - 0.77, y + H + 0.9, z - 1.8, x + 0.77, y + H + 1.15, z + 2.62, RED); s.ball([x, y + H + 1.7, z + 2], 0.18, [1.9, 0.1, 0.05], GLOW, 5); this.block(x - 0.8, y - 1, z - 0.8, x + 0.8, y + H, z + 0.8); this.keep(x - 3, z - 3, x + 3, z + 3); this.wind.push({ x, y: y + H + 0.65, z: z - 2.2, a: this.rng() * 6, v: 0.8 + this.rng() * 0.5 }); }
    this.solid(s); const b = new Solid(); b.ball([0, 0, 0.1], [0.7, 0.7, 0.9], WHITE, { ro: 0.4 }, 12); for (let k = 0; k < 3; k++) { const a = k * 2.0944, C = Math.cos(a), S = Math.sin(a), q = (l, w, d) => [C * l - S * w, S * l + C * w, d]; const st = [[0.5, 0.22, 0.2], [2.4, 0.75, 0.12], [7, 0.5, 0.05], [12.4, 0.2, 0.0], [12.9, 0.02, 0]]; for (let i = 0; i < 4; i++) { const [l0, w0, d0] = st[i], [l1, w1, d1] = st[i + 1], col = i === 3 ? RED : WHITE; b.quad(q(l0, -w0 * 0.3, d0), q(l1, -w1 * 0.3, d1), q(l1, w1 * 0.7, -d1), q(l0, w0 * 0.7, -d0), col, { ro: 0.4 }); b.quad(q(l0, w0 * 0.7, -d0 - 0.03), q(l1, w1 * 0.7, -d1 - 0.03), q(l1, -w1 * 0.3, d1 - 0.1), q(l0, -w0 * 0.3, d0 - 0.16), col, { ro: 0.4 }); } } this.pb = this.pool(b, 8);
  },

  // ---------- an airship circling the towers ----------
  airship() {
    const s = new Solid(), seg = 24, rows = []; for (let k = 0; k <= 26; k++) { const t = k / 26, r = 4.6 * Math.sin(Math.PI * t ** 0.86) ** 0.62; rows.push([-15 + 30 * t, Math.max(r, 0.02)]); }
    s.T = ([x, y, z]) => [x, z, -y]; s.spun([0, 0, 0], rows, seg, (i, k) => (i > 22 || i < 3 ? YEL : Math.floor(k / 3) % 2 ? BLUE : WHITE), { ro: 0.35 }); s.T = null;
    for (const [a, c] of [[0, RED], [1.5708, RED], [3.1416, RED], [4.7124, RED]]) { const C = Math.cos(a), S = Math.sin(a), q = (r, z) => [C * r, S * r, z]; s.quad(q(1.4, 14), q(6, 15.6), q(6, 11.4), q(3.2, 8), c, { ro: 0.4 }); }
    s.box(-1.1, -6.3, -4, 1.1, -4.4, 3.4, DARK); s.box(-1.14, -5.7, -3.8, 1.14, -5.0, 3.0, [1.0, 0.75, 0.4], GLOW); for (const m of [-1, 1]) { s.box(m * 4.42 - 0.06, -1.3, -6, m * 4.42 + 0.06, 1.3, 6, DARK); for (let k = 0; k < 10; k++) s.box(m * 4.5 - 0.05, -0.9, -5.6 + k * 1.15, m * 4.5 + 0.05, 0.9, -4.7 + k * 1.15, NEON[k % 5], GLOW); s.bar([m * 1.1, -5.4, 1], [m * 2.4, -5.4, 1], 0.12, STEEL); s.ball([m * 2.6, -5.4, 1], [0.5, 0.5, 1.1], STEEL, MET, 10); }
    this.pair = this.pool(s);
  },

  // ---------- masts on the skyscrapers ----------
  tops() {
    const s = new Solid(); let n = 0; const T = [...(this.towns.towers || [])].sort((a, b) => b.y1 - a.y1);
    for (const t of T) { const y = t.y1; 
      const mh = n ? 9 : 15, mx = t.x1 - 3, mz = t.z0 + 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { s.bar([mx + a, y, mz + b], [mx + a * 0.2, y + mh, mz + b * 0.2], 0.09, n ? WHITE : RED); for (let h = 0; h < 6; h++) { const k = 1 - h * 0.133, k2 = 1 - (h + 1) * 0.133; s.bar([mx + a * k, y + (mh * h) / 6, mz + b * k], [mx - b * k2, y + (mh * (h + 1)) / 6, mz + a * k2], 0.05, h % 2 ? WHITE : RED); } } s.bar([mx, y + mh, mz], [mx, y + mh + 4, mz], 0.06, WHITE); s.ball([mx, y + mh + 4, mz], 0.3, [2, 0.1, 0.05], GLOW, 6); this.block(mx - 0.6, y, mz - 0.6, mx + 0.6, y + mh, mz + 0.6);
      n++; }
    if (n) this.solid(s);
  },

  // ---------- the rift crater: a hanging crystal, drifting rocks, a pillar of light ----------
  rift() {
    const s = new Solid(), g = new Solid(), rng = this.rng, y = this.h(RIFT.x, RIFT.z), V = [0.42, 0.16, 1.25], P = [0.95, 0.2, 1.1]; this.gemY = y + 24;
    g.gem([0, -8, 0], [0, 1, 0], 17, 3.3, V, { ...GLOW, both: 1 }); for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.gem([Math.cos(a) * 1.5, -3, Math.sin(a) * 1.5], [Math.cos(a) * 0.9, 1, Math.sin(a) * 0.9], 7, 1.0, P, { ...GLOW, both: 1 }); } this.pg = this.pool(g, 1, false);
    for (let k = 0; k < 26; k++) { const a = rng() * 6.283, d = 7 + rng() * 21, x = RIFT.x + Math.cos(a) * d, z = RIFT.z + Math.sin(a) * d, q = this.h(x, z), n = 1 + (rng() * 3 | 0); for (let j = 0; j < n; j++) { const l = 1.2 + rng() * (d < 14 ? 2.2 : 4.4), t = rng() * 6.283; s.gem([x + rng() - 0.5, q - 0.5, z + rng() - 0.5], [Math.cos(t) * 0.55, 1, Math.sin(t) * 0.55], l, l * 0.15, j % 2 ? P : V, GLOW); } if (n > 1) this.block(x - 0.5, q - 1, z - 0.5, x + 0.5, q + 1.6, z + 0.5, 'stone'); }
    this.solid(s); const r = new Solid(); r.ball([0, 0, 0], [1.6, 1.1, 1.4], lin('#54495f'), { rough: 0.5, ro: 0.9 }, 9); r.gem([0, 0.6, 0], [0.2, 1, 0.1], 1.6, 0.26, P, GLOW); this.pr = this.pool(r, 14);
    const cy = new THREE.CylinderGeometry(3.2, 5.5, 240, 24, 1, true).translate(0, 120, 0); this.pillar = this.shine(cy, custom('varying vec2 vU; varying vec3 vN, vW; void main() { vU = uv; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', 'varying vec2 vU; varying vec3 vN, vW; uniform sampler2D uNoise; void main() { vec3 V = normalize(cameraPosition - vW); float e = pow(abs(dot(normalize(vec3(vN.x, 0., vN.z)), normalize(vec3(V.x, .0001, V.z)))), 2.); float n = texture2D(uNoise, vec2(vU.x * 2. + uTime * .03, vU.y * 1.6 - uTime * .12)).r; float f = e * (1. - vU.y) * (.25 + n * .8) * .55 * smoothstep(1., 16., length(cameraPosition.xz - vW.xz)); gl_FragColor = vec4(vec3(.75, .3, 2.1) * f, 0.); }', { uNoise: { value: A.tex.noise } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    this.pillar.matrix.copy(mv(RIFT.x, y, RIFT.z)); this.pillar.matrixWorld.copy(this.pillar.matrix); this.chest(RIFT.x + 9, this.h(RIFT.x + 9, RIFT.z + 3), RIFT.z + 3, 1); this.chest(RIFT.x - 8, this.h(RIFT.x - 8, RIFT.z - 5), RIFT.z - 5, 4);
  },

  // ---------- a waterfall off the bluff into the lake ----------
  falls() {
    const L = this.land.isl.lake, dx = L.x + 16 - FALLS.x, dz = L.z - 4 - FALLS.z, l = Math.hypot(dx, dz), fx = dx / l, fz = dz / l, P = []; let last = 0;
    let e = 8; while (e < 50 && this.h(FALLS.x + fx * (e + 2), FALLS.z + fz * (e + 2)) > this.h(FALLS.x + fx * 8, FALLS.z + fz * 8) - 4) e += 0.5;
    const yTop = this.h(FALLS.x + fx * e, FALLS.z + fz * e); let y = yTop + 0.25, far = 0;
    for (let q = e - 9; q < l + 6; q += 0.6) { const x = FALLS.x + fx * q, z = FALLS.z + fz * q, g = Math.max(-0.02, this.h(x, z), this.h(x - fz * 2, z + fx * 2) - 0.3, this.h(x + fz * 2, z - fx * 2) - 0.3) + 0.22; if (q > e) { const d = q - e, arc = yTop + 0.3 - 0.42 * d * d; y = Math.max(g, arc); } else y = g; if (last && last - y > 0.8) { const n = Math.ceil((last - y) / 0.8); for (let k = 1; k < n; k++) P.push([x, last + ((y - last) * k) / n, z]); } P.push([x, y, z]); last = y; if (!far && y < 0.6) { far = q; this.splash = [x, 0.2, z]; } if (y < 0.25 && q > far + 5) break; }
    const pos = [], uv = [], ix = [], sp = P.map((p, i) => { const a = P[Math.max(0, i - 3)], b = P[Math.min(P.length - 1, i + 3)]; return Math.min(1, Math.abs(a[1] - b[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + 0.01)); }), st = []; let run = 0; P.forEach((p, i) => { if (i) run += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]); for (let k = 0; k <= 8; k++) { const w = (k / 8 - 0.5) * (6.5 + run * 0.05), b = Math.cos((k / 8 - 0.5) * 3) * 0.35; const o = b + sp[i] * 1.3; pos.push(p[0] - fz * w + fx * o, p[1] + b * 0.3 + 0.12, p[2] + fx * w + fz * o); uv.push(k / 8, run); st.push(sp[i]); if (i && k < 8) { const a = i * 9 + k; ix.push(a - 9, a, a - 8, a - 8, a, a + 1); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('st', new THREE.Float32BufferAttribute(st, 1)); g.setIndex(ix); this.fallLen = run; this.path = P;
    this.shine(g, custom('attribute float st; varying float vS; varying vec2 vU; varying vec3 vW; void main() { vS = st; vU = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', 'varying float vS; varying vec2 vU; varying vec3 vW; uniform sampler2D uNoise; void main() { float x = vU.x * 1.3, y = vU.y; float a = texture2D(uNoise, vec2(x * .9, y * .035 - uTime * .42)).r, b = texture2D(uNoise, vec2(x * 2.3 + .3, y * .08 - uTime * .75)).g, c = texture2D(uNoise, vec2(x * .5, y * .012 - uTime * .16)).b; float f = smoothstep(.30, .68, a * .55 + b * .45 + (c - .5) * .3); float e = smoothstep(0., .12, vU.x + (b - .5) * .10) * smoothstep(1., .88, vU.x + (a - .5) * .10); float st = vS; vec3 w = mix(vec3(.10, .42, .50), vec3(1.), clamp(f * (.30 + st) + st * .30, 0., 1.)); vec3 l = uSkyC * .55 + uSunC * .26 * sunShadow(vW + vec3(0., .3, 0.), vec3(0., 1., 0.)); gl_FragColor = vec4(tone(haze(w * l, vW)), e * mix(.72, .95, f)); }', { uNoise: { value: A.tex.noise } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    for (let i = 0; i < P.length; i += 4) this.keep(P[i][0] - 7, P[i][2] - 7, P[i][0] + 7, P[i][2] + 7);
    for (let q = 0; q < 26; q += 6) this.keep(this.splash[0] + fx * q - 6 - q * 0.3, this.splash[2] + fz * q - 6 - q * 0.3, this.splash[0] + fx * q + 6 + q * 0.3, this.splash[2] + fz * q + 6 + q * 0.3);
    this.fallTop = [FALLS.x + fx * e, yTop, FALLS.z + fz * e];
  },

  // ---------- Frostcrown Keep: a great tower, pointed roofs, banners ----------
  castle() {
    const p = PLACES.find((q) => q.id === 'castle'), y = p.lv * 3.8, X = p.x - 50, Z = p.z - 45, s = new Solid(), ST = lin('#8f8a82'), S2 = lin('#a39d92'), RF = lin('#27446e'), O = { ro: 0.9 };
    const cone = (x, z, h, R, H) => { s.spun([x, h, z], [[-0.3, R * 0.93], [0, R], [H * 0.12, R * 0.80], [H * 0.55, R * 0.36], [H, 0.05]], 20, (i, k) => RF.map((v) => v * (k % 2 ? 1 : 0.86)), { ro: 0.7 }); s.bar([x, h + H - 0.2, z], [x, h + H + 3.4, z], 0.07, YEL, MET); s.quad([x, h + H + 3.3, z], [x + 2.6, h + H + 2.9, z + 0.4], [x + 2.6, h + H + 2.0, z + 0.4], [x, h + H + 1.6, z], RED); s.ball([x, h + H + 3.5, z], 0.16, YEL, MET, 6); };
    for (const [a, b] of [[5, 5], [85, 5], [5, 75], [85, 75]]) { const x = X + a + 5, z = Z + b + 5; for (const [q, w] of [[-4.6, -4.6], [4.6, -4.6], [4.6, 4.6], [-4.6, 4.6]]) s.box(x + q - 0.35, y + 11.4, z + w - 0.35, x + q + 0.35, y + 15.6, z + w + 0.35, ST, O); cone(x, z, y + 15.6, 7.6, 11); }
    const kx = X + 50, kz = Z + 17.5, b = y + 7.6; // the great tower on the keep
    const rows = []; for (let k = 0; k <= 18; k++) rows.push([k * 1.5, k > 16 ? 5.1 : 4.2]); s.spun([kx, b, kz], rows, 20, (i, k) => ((i * 7 + k * 3) % 5 < 2 ? S2 : ST), O); this.block(kx - 3.2, b, kz - 3.2, kx + 3.2, b + 27, kz + 3.2, 'stone'); for (let k = 0; k < 10; k++) { const a = k * 0.6283; s.T = ([q, w, e]) => [kx + Math.cos(a) * q - Math.sin(a) * e, b + w, kz + Math.sin(a) * q + Math.cos(a) * e]; s.box(4.7, 27, -0.6, 5.2, 28.3, 0.6, S2, O); if (k % 2) for (const h of [7, 14, 21]) { s.box(4.1, h, -0.45, 4.3, h + 2.2, 0.45, [1.2, 0.72, 0.28], GLOW); s.box(4.05, h - 0.2, -0.65, 4.4, h, 0.65, S2, O); } } s.T = null; cone(kx, kz, b + 27, 4.6, 14);
    for (const d of [-12, -6, 6, 12]) { const x = X + 50 + d, z = Z + 85.3; s.quad([x - 0.9, y + 3.5, z], [x + 0.9, y + 3.5, z], [x + 0.9, y + 0.8, z], [x - 0.9, y + 0.8, z], d % 12 ? RED : RF); s.tri([x - 0.9, y + 0.8, z], [x + 0.9, y + 0.8, z], [x, y + 0.2, z], d % 12 ? RED : RF); }
    this.solid(s);
  },

  fountain() {
    const f = this.towns.fountain; if (!f) return; const s = new Solid(), P = [f.x, f.y, f.z], ST = lin('#d9d2c4'), WA = lin('#2fb6c9'), O = { ro: 0.8 };
    s.spun(P, [[0.02, 6.1], [0.04, 0]], 40, lin('#b9b0a2'), O); s.spun(P, [[0, 4.4], [0.55, 4.3], [0.62, 4.45], [0.72, 4.45], [0.72, 3.9], [0.3, 3.9]], 40, ST, O); s.spun(P, [[0.5, 3.92], [0.5, 0]], 40, WA, { ro: 0.05 });
    s.spun(P, [[0.3, 1.1], [0.9, 0.6], [1.9, 0.42], [2.0, 1.9], [2.2, 2.1], [2.25, 1.9], [2.12, 1.8]], 28, ST, O); s.spun(P, [[2.14, 1.82], [2.14, 0]], 28, WA, { ro: 0.05 }); s.spun(P, [[2.1, 0.3], [3.2, 0.24], [3.3, 0.9], [3.45, 0.95], [3.45, 0]], 20, ST, O);
    s.T = null; s.gem([f.x, f.y + 3.4, f.z], [0, 1, 0], 2.2, 0.42, [0.3, 1.1, 1.8], { ...GLOW, both: 1 }); this.solid(s); this.fo = f;
    this.block(f.x - 4, f.y - 0.5, f.z - 2.2, f.x + 4, f.y + 0.7, f.z + 2.2, 'stone'); this.block(f.x - 2.2, f.y - 0.5, f.z - 4, f.x + 2.2, f.y + 0.7, f.z + 4, 'stone'); this.block(f.x - 3.2, f.y - 0.5, f.z - 3.2, f.x + 3.2, f.y + 0.7, f.z + 3.2, 'stone'); this.block(f.x - 0.8, f.y, f.z - 0.8, f.x + 0.8, f.y + 3.4, f.z + 0.8, 'stone');
    this.towns.pads = [[f.x - 5.5, f.z - 12.5], ...(this.towns.towers || []).filter((t) => t.y1 - t.y0 > 30).map((t) => [t.x0 + 2.4, t.z0 + 2.4, t.y1 + 0.02])];
  },

  // ---------- launch pads: step on one and it throws you into the sky ----------
  launchers() {
    const s = new Solid(), C = this.towns.pads || [], at = [[RIFT.x, RIFT.z], [-3, 208.5], [205, 100], [-135, -148], [10, -196], [-160, 62], [150, -120], [118, 200], ...C];
    for (const [x, z, y0] of at) { const y = y0 ?? Math.max(this.h(x, z), this.world.groundAt(x, z, this.h(x, z) + 0.6, 0.1)); s.spun([x, y - 0.15, z], [[0, 1.75], [0.3, 1.7], [0.36, 1.5], [0.36, 1.25]], 28, DARK, { ro: 0.4 }); s.spun([x, y - 0.15, z], [[0.30, 1.26], [0.30, 0]], 28, [0.05, 0.25, 0.5], GLOW); s.ring([x, y + 0.2, z], 1.38, 0.07, NEON[1], GLOW, 'y', 32); for (let k = 0; k < 3; k++) { const a = k * 2.0944, p = (r, b) => [x + Math.cos(a + b) * r, y + 0.19, z + Math.sin(a + b) * r]; s.tri(p(1.15, 0), p(0.45, 0.6), p(0.45, -0.6), [0.3, 1.7, 2.1], GLOW); } this.pads.push({ x, y, z }); this.keep(x - 3, z - 3, x + 3, z + 3); }
    this.solid(s);
  },
};
