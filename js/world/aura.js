// What gives the island its presence: Skyhold hanging over the city with its turning rings, giant weapon holograms,
// lit screens on the towers, and whatever drifts through the air in each region.
import * as THREE from 'three';
import { material, custom, Pool } from '../core/gfx.js';
import { A } from '../core/assets.js';
import { PLACES, regionAt } from './island.js';
import { makeRng } from '../core/util.js';
import { Solid, lin } from './shape.js';

export const SKY = { x: 6, y: 100, z: 14, r: 24 };
const GLOW = { glow: 1 }, CYAN = [0.15, 1.15, 1.9], GOLD = [2.0, 1.15, 0.22], PINK = [1.7, 0.2, 1.1];
const M4 = () => new THREE.Matrix4(), mv = (x, y, z) => M4().makeTranslation(x, y, z), rx = (a) => M4().makeRotationX(a), ry = (a) => M4().makeRotationY(a), rz = (a) => M4().makeRotationZ(a);
const mul = (...a) => a.reduce((m, x) => m.multiply(x), M4());
const ADD = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
const VS = 'varying vec2 vU; varying vec3 vN, vW, vP; void main() { vU = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const FS = 'varying vec2 vU; varying vec3 vN, vW, vP; uniform sampler2D uNoise; uniform vec3 uC; ';

// c: colour, v: drift (m/s), s: size, add: 1 shines, 0 is lit by the sun, a: strength
const AIR = {
  cold: { c: [1, 1.05, 1.15], v: [0.7, -1.7, 0.3], s: 0.034, add: 0, a: 0.9 },
  autumn: { c: [1.0, 0.36, 0.06], v: [0.8, -0.8, 0.4], s: 0.075, add: 0, a: 0.95 },
  cherry: { c: [1.0, 0.48, 0.68], v: [0.9, -0.6, 0.5], s: 0.06, add: 0, a: 0.95 },
  desert: { c: [2.6, 1.0, 0.25], v: [1.5, 0.25, 0.5], s: 0.017, add: 1, a: 0.7 },
  rift: { c: [1.5, 0.4, 3.6], v: [0.15, 0.9, 0.1], s: 0.036, add: 1, a: 1 },
  calm: { c: [2.4, 1.7, 0.7], v: [0.3, 0.08, 0.2], s: 0.014, add: 1, a: 0.55 },
};
const COUNT = 640;

export class Aura {
  constructor(gfx, land, world, towns) {
    this.gfx = gfx; this.land = land; this.world = world; this.towns = towns; this.roots = []; this.pools = []; this.t = 0; this.rng = makeRng(77); this.U = { uNoise: { value: A.tex.noise } };
    this.mat = material('prop', { MERGED: 1, VIVID: 1, PRIM: '.2' }, this.U, { side: THREE.DoubleSide }); this.mov = material('prop', { VIVID: 1, PRIM: '.2' }, this.U, { side: THREE.DoubleSide });
    this.skyhold(); this.holograms(); this.screens(); this.air();
  }

  put(g, mat, scene = this.gfx.over) { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); this.roots.push(m); return m; }
  pool(s, n = 1) { const p = new Pool(this.gfx, s.geo(), this.mov, null, n, { tint: true }); this.pools.push(p); return p; }
  light(c, frag, o) { return custom(VS, FS + frag, { ...this.U, uC: { value: new THREE.Vector3(...c) } }, { ...ADD, ...o }); }

  // ---------- Skyhold: an island torn out of the ground, with loot on top ----------
  skyhold() {
    const { x, y, z, r } = SKY, s = new Solid(), e = new Solid(), rng = this.rng, R2 = lin('#4a403c'), ST = lin('#7d766d');
    const wob = (a, h) => 1 + 0.10 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7 + h * 0.5) + 0.05 * Math.sin(a * 13 - h * 0.9);
    e.T = ([a, b, c]) => { const q = Math.atan2(c, a), k = wob(q, b < -0.1 ? b : 0); return [x + a * k, y + b, z + c * k]; };
    e.spun([0, 0, 0], [[0, 0], [0, r * 0.5], [0, r * 0.94], [-0.35, r]], 44, [1, 1, 1]); e.spun([0, 0, 0], [[-0.35, r], [-1.6, r * 1.0], [-3.2, r * 0.86], [-5, r * 0.80], [-7, r * 0.60], [-9.5, r * 0.5], [-13, r * 0.36], [-18, r * 0.24], [-24, r * 0.10], [-31, 0.05]], 44, [1, 1, 1]);
    this.put(e.geo(), custom(VS, 'varying vec2 vU; varying vec3 vN, vW, vP; uniform sampler2D uNoise; precision highp sampler2DArray; uniform sampler2DArray uTA, uTN; void main() { vec3 N0 = normalize(vN) * (gl_FrontFacing ? 1. : -1.); if (vP.y > ' + (y - 0.2).toFixed(1) + ') N0 = vec3(0., 1., 0.); float m = texture2D(uNoise, vW.xz * .03).r, m2 = texture2D(uNoise, vW.xz * .11).g, top = smoothstep(' + (y - 2.2).toFixed(1) + ', ' + (y - 0.5).toFixed(1) + ', vP.y + (m2 - .5) * 3.); vec3 b = pow(abs(N0), vec3(4.)); b /= b.x + b.y + b.z; vec2 g = vW.xz * .42; vec3 rk = texture(uTA, vec3(vW.zy * .12, 19.)).rgb * b.x + texture(uTA, vec3(vW.xy * .12, 19.)).rgb * b.z + texture(uTA, vec3(vW.xz * .12, 19.)).rgb * b.y; vec3 gr = mix(texture(uTA, vec3(g, 17.)).rgb, texture(uTA, vec3(g.yx * .63, 20.)).rgb, smoothstep(.45, .6, m)); vec3 a = mix(rk * vec3(.62, .52, .50) * (.6 + m2 * .6), gr * vec3(.36, .56, .17) * (.7 + m * .7), top); vec3 n = mix(texture(uTN, vec3(mix(vW.xy, vW.zy, step(b.z, b.x)) * .12, 19.)).xyz, texture(uTN, vec3(g, 17.)).xyz, top); vec3 N = bump(N0, vW, g, (n.xy - .5) * 2.); gl_FragColor = vec4(tone(haze(lit(a, N, vW, .92, 0., 1., 0., 0.), vW)), 1.); }', { ...this.U, uTA: { value: A.tex.a }, uTN: { value: A.tex.n } }, { side: THREE.DoubleSide }), this.gfx.scene);
    for (let k = 0; k < 16; k++) { const a = rng() * 6.283, d = r * (0.25 + rng() * 0.5), h = -4 - rng() * 7; s.gem([x + Math.cos(a) * d, y + h, z + Math.sin(a) * d], [Math.cos(a) * 0.6, -1, Math.sin(a) * 0.6], 3 + rng() * 5, 0.35 + rng() * 0.5, k % 3 ? CYAN : PINK, GLOW); }
    for (let k = 0; k < 8; k++) { // a broken ring of columns
      const a = k * 0.7854 + 0.39, px = x + Math.cos(a) * 14, pz = z + Math.sin(a) * 14, h = [9.5, 3.6, 9.5, 9.5, 2.2, 9.5, 5.2, 9.5][k];
      s.box(px - 0.75, y, pz - 0.75, px + 0.75, y + 0.5, pz + 0.75, ST, { ro: 0.8 }); s.spun([px, y + 0.5, pz], [[0, 0.5], [h - 0.5, 0.42], [h - 0.5, 0]], 14, ST, { ro: 0.8 }); if (h > 6) s.box(px - 0.7, y + h, pz - 0.7, px + 0.7, y + h + 0.45, pz + 0.7, ST, { ro: 0.8 });
      s.ring([px, y + 1.2, pz], 0.52, 0.05, CYAN, GLOW, 'y', 16); this.block(px - 0.6, y - 1, pz - 0.6, px + 0.6, y + h, pz + 0.6);
    }
    s.spun([x, y, z], [[0, 3.4], [0.35, 3.3], [0.35, 2.7], [0.6, 2.6], [0.6, 0]], 32, ST, { ro: 0.7 }); s.ring([x, y + 0.42, z], 3.0, 0.07, GOLD, GLOW, 'y', 40); this.block(x - 2.4, y - 1, z - 2.4, x + 2.4, y + 0.6, z + 2.4);
    for (let k = 0; k < 5; k++) { const h = r * (0.96 - k * 0.012), w = r * Math.cos((k - 2) * 0.55) * 0.86, u = Math.sin((k - 2) * 0.55) * h * 0.9; void w; const hw = Math.sqrt(Math.max(4, r * r * 0.86 - u * u)); this.block(x - hw, y - 3, z + u - 6.2, x + hw, y, z + u + 6.2); }
    this.put(s.geo(), this.mat, this.gfx.scene);
    for (const [a, d] of [[0.2, 8.5], [2.3, 8.5], [4.4, 8.5]]) this.towns.chests.push({ x: x + Math.cos(a) * d, y, z: z + Math.sin(a) * d, rot: -a });
    // three rings turning around it, the core above it, loose rocks
    const ring = (R, c, w, gaps) => { const q = new Solid(), n = 72; for (let i = 0; i < n; i++) { if (i % (n / gaps) < 2) continue; const a = (i / n) * 6.28318, b = ((i + 0.94) / n) * 6.28318, P = (t, e, h) => [Math.cos(t) * e, h, Math.sin(t) * e], D = lin('#2a3140'); for (const [e0, e1, h, col, o] of [[R, R + w, 0.7, D, { me: 1, ro: 0.35 }], [R + w * 0.34, R + w * 0.66, 0.84, c, GLOW]]) { q.quad(P(a, e0, h), P(a, e1, h), P(b, e1, h), P(b, e0, h), col, o); q.quad(P(a, e0, -h), P(b, e0, -h), P(b, e1, -h), P(a, e1, -h), col, o); if (o !== GLOW) { q.quad(P(a, e1, -h), P(b, e1, -h), P(b, e1, h), P(a, e1, h), col, o); q.quad(P(a, e0, -h), P(a, e0, h), P(b, e0, h), P(b, e0, -h), i % 3 ? col : c, i % 3 ? o : GLOW); } } } return this.pool(q); };
    this.r1 = ring(36, CYAN, 3.2, 6); this.r2 = ring(43, GOLD, 2.4, 4); this.r3 = ring(50, PINK, 1.8, 8);
    const g = new Solid(); g.gem([0, -5.2, 0], [0, 1, 0], 10.4, 2.1, [0.5, 1.5, 2.3], { ...GLOW, both: 1 }); g.ring([0, 0, 0], 4.2, 0.16, GOLD, GLOW, 'y', 40); this.core = this.pool(g);
    const b = new Solid(); b.ball([0, 0, 0], [1.5, 1.0, 1.3], R2, { ro: 0.95 }, 9); b.gem([0, -0.4, 0], [0.1, -1, 0.2], 1.7, 0.25, CYAN, GLOW); this.rocks = this.pool(b, 12);
    const beam = new THREE.CylinderGeometry(1.8, 2.8, 230, 24, 1, true).translate(0, 115, 0); const m = this.put(beam, this.light([0.35, 1.25, 2.2], 'void main() { vec3 V = normalize(cameraPosition - vW); float e = pow(abs(dot(normalize(vec3(vN.x, 0., vN.z)), normalize(vec3(V.x, .0001, V.z)))), 2.), n = texture2D(uNoise, vec2(vU.x * 2. + uTime * .05, vU.y * 2.4 - uTime * .22)).r; gl_FragColor = vec4(uC * e * pow(1. - vU.y, 1.4) * (.3 + n) * .75 * smoothstep(2., 14., length(cameraPosition.xz - vW.xz)), 0.); }')); m.matrixWorld.copy(m.matrix.copy(mv(x, y + 9, z)));
    // water spilling over two edges and turning to mist
    for (const a of [2.75, 5.6]) { const w = 4.2, L = 52, P = [], U = [], N = [], ix = [], C = Math.cos(a), S = Math.sin(a), R0 = r * wob(a, 0) - 0.6; for (let i = 0; i <= 24; i++) { const t = i / 24, h = t * t * L, o = R0 + Math.min(1, t * 5) * 1.2 + t * 3.2; for (const k of [-1, 0, 1]) { const q = k * w * (0.5 + t * 0.7), bow = k ? 0 : 0.5; P.push(x + C * (o + bow) - S * q, y + 0.12 - h, z + S * (o + bow) + C * q); U.push(k * 0.5 + 0.5, t); N.push(C, 0, S); } if (i) for (const k of [0, 1]) { const j = i * 3 + k; ix.push(j - 3, j, j - 2, j - 2, j, j + 1); } }
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); f.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); f.setIndex(ix);
      this.put(f, custom(VS, FS + 'void main() { float a = texture2D(uNoise, vec2(vU.x * .7, vU.y * .5 - uTime * .30)).r, b = texture2D(uNoise, vec2(vU.x * 1.9, vU.y * 1.3 - uTime * .55)).g; float e = smoothstep(0., .3, vU.x) * smoothstep(1., .7, vU.x), k = e * smoothstep(.25, .7, a * .6 + b * .4 + .12) * pow(1. - vU.y, 1.3) * .8; gl_FragColor = vec4(tone(haze((uSkyC * .6 + uSunC * .28) * uC, vW)) * k, k); }', { ...this.U, uC: { value: new THREE.Vector3(0.85, 0.97, 1.05) } }, { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor })); }
  }

  // blossom trees, flowers and tall grass on Skyhold
  plant(nature) {
    const { x, y, z, r } = SKY, g = this.rng; for (let k = 0; k < 9; k++) { const a = k * 0.698 + g() * 0.3, d = r * (0.70 + g() * 0.14), o = nature.put(['oakC', 'oakB'][k % 2], x + Math.cos(a) * d, z + Math.sin(a) * d, 0.75 + g() * 0.35, g, y - 0.05), v = 0.9 + g() * 0.3; o.a = k % 3 ? [3.4 * v, 1.2 * v, 4.4 * v, 1] : [2.0 * v, 1.0 * v, 0.4 * v, 1]; }
    for (let k = 0; k < 190; k++) { const a = g() * 6.283, d = 4.2 + Math.sqrt(g()) * (r - 6), o = nature.put(['grassTall', 'grassTall', 'grassTall', 'flowerA', 'flowerB', 'fern'][k % 6], x + Math.cos(a) * d, z + Math.sin(a) * d, 0.8 + g() * 0.6, g, y - 0.03); if (k % 6 < 3) o.a = [1, 1, 1, 1]; }
  }

  block(x0, y0, z0, x1, y1, z1) { this.world.box(x0, y0, z0, x1, y1, z1, { type: 'fixed', mat: 'stone' }); }

  // ---------- weapon holograms over the towns ----------
  holograms() {
    this.holo = []; const F = this.towns.fountain, H = (x, z) => this.land.heightAt(x, z), at = [[F ? F.x : 10, F ? F.y + 25 : H(10, 10) + 24, F ? F.z : 10, 'ar_h', [2.3, 1.25, 0.22], 19], ...[['gas', 'rocket', [2.2, 0.5, 0.18], 25], ['harbor', 'sniper', [0.25, 1.1, 2.3], 32], ['suburb', 'shotgun_h', [1.5, 0.35, 2.3], 25], ['yard', 'lmg', [2.2, 0.9, 0.2], 27], ['cove', 'smg_h', [2.2, 0.3, 1.3], 30]].map(([id, w, c, h]) => { const p = PLACES.find((q) => q.id === id); return [p.x, H(p.x, p.z) + h, p.z, w, c, 17]; })];
    const frag = 'void main() { vec3 V = normalize(cameraPosition - vW); float f = 1. - abs(dot(normalize(vN), V)); float l = .55 + .45 * smoothstep(.35, .65, abs(fract(vW.y * 2.2 - uTime * .7) - .5) * 2.); float sw = exp(-pow((fract(uTime * .22) * 2.4 - 1.2 - vP.z) * 5., 2.)); float g = step(.04, fract(sin(floor(uTime * 14.) * 12.9 + floor(vW.y * 3.)) * 437.5)); float k = smoothstep(420., 200., length(cameraPosition - vW)); gl_FragColor = vec4(tone(uC * (.16 + pow(f, 1.6) * 1.1 + sw * .5) * l * mix(.7, 1., g)) * k, .62 * k); }';
    const cone = 'void main() { vec3 V = normalize(cameraPosition - vW); float e = pow(abs(dot(normalize(vN), V)), 1.5); gl_FragColor = vec4(uC * e * pow(1. - vU.y, 1.6) * .16, 0.); }';
    for (const [x, y, z, w, c, k] of at) {
      const n = A.guns[w] ? w : w.replace('_h', ''), g = (A.guns[`${n}_1`] || A.guns[n]).clone(), box = (g.computeBoundingBox(), g.boundingBox), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      g.translate(-mid.x, -mid.y, -mid.z); this.holo.push({ m: this.put(g, this.light(c, frag, { depthWrite: true, side: THREE.FrontSide, blendDst: THREE.OneMinusSrcAlphaFactor })), x, y, z, k: k / size.z, c });
      const q = this.put(new THREE.CylinderGeometry(6, 0.6, 17, 24, 1, true), this.light(c, cone)); q.matrixWorld.copy(q.matrix.copy(mv(x, y - 11, z)));
    }
  }

  // ---------- big lit screens on the towers, playing the island's own adverts ----------
  screens() {
    const P = [], N = [], U = [], ix = [], fr = new Solid(), D = lin('#14181f'), cells = this.towns.signs?.poster || []; let i = 0;
    for (const t of this.towns.towers || []) for (const [ax, m] of [['z', -1], ['z', 1], ['x', -1], ['x', 1]]) {
      const w0 = ax === 'z' ? t.x1 - t.x0 : t.z1 - t.z0; if (!cells.length || (i++ + (ax === 'x')) % 2) continue;
      const u = cells[(i * 5) % cells.length].u, w = Math.min(19, w0 * 0.94), h = w * 0.563, cy = t.y0 + Math.min(17, (t.y1 - t.y0) * 0.62), cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2, o = 0.85;
      const C = ax === 'z' ? [cx, cy, m < 0 ? t.z0 - o : t.z1 + o] : [m < 0 ? t.x0 - o : t.x1 + o, cy, cz], n = ax === 'z' ? [0, 0, m] : [m, 0, 0], r = ax === 'z' ? [m, 0] : [0, -m], b = P.length / 3; // r: the reader's right
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([s, v]) => { P.push(C[0] + (r[0] * s * w) / 2, cy + (v * h) / 2, C[2] + (r[1] * s * w) / 2); N.push(...n); U.push((u[0] + 2 + ((s + 1) / 2) * (u[2] - 4)) / 2048, (u[1] + 2 + ((1 - v) / 2) * (u[3] - 4)) / 2048); }); ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
      const W = w / 2 + 0.25, V = h / 2 + 0.25, q = 0.45; if (ax === 'z') fr.box(C[0] - W, cy - V, C[2] - (m > 0 ? q : -0.06), C[0] + W, cy + V, C[2] + (m > 0 ? -0.06 : q), D, { ro: 0.4 }); else fr.box(C[0] - (m > 0 ? q : -0.06), cy - V, C[2] - W, C[0] + (m > 0 ? -0.06 : q), cy + V, C[2] + W, D, { ro: 0.4 });
    }
    if (!P.length) return; this.put(fr.geo(), this.mat, this.gfx.scene);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(ix);
    this.put(g, custom(VS, FS + 'uniform sampler2D uT; void main() { vec3 a = texture2D(uT, vU).rgb; float d = length(cameraPosition - vW); float px = mix(.82 + .18 * step(.25, fract(vW.y * 9.)), .96, smoothstep(15., 45., d)); float sw = exp(-pow((fract(uTime * .13 + vW.x * .01) * 26. - 8. - (vW.y - 12.)) * .35, 2.)); vec3 c = a * a * 3.4 * px * (1. + sw * .5) + .03; gl_FragColor = vec4(tone(haze(c, vW)), 1.); }', { ...this.U, uC: { value: new THREE.Vector3(1, 1, 1) }, uT: { value: this.towns.signs.tex } }, { side: THREE.DoubleSide }), this.gfx.scene);
  }

  // ---------- petals, leaves, snow, embers: one box of quads that follows the camera, moved entirely on the graphics card ----------
  air() {
    const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(COUNT * 4), r = this.rng; for (let i = 0; i < s.length; i++) s[i] = r();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('sd', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = COUNT;
    this.au = { uC: { value: new THREE.Vector3() }, uD: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector4() } };
    this.put(g, custom(`attribute vec4 sd; uniform vec3 uD; uniform vec4 uK; varying vec2 vQ; varying vec3 vW; varying float vA;
      void main() { vec3 B = vec3(26., 12., 26.), q = sd.xyz * B + uD * (.7 + sd.w * .6) + vec3(sin(uTime * (.6 + sd.w) + sd.x * 40.), sin(uTime * .9 + sd.y * 30.) * .4, cos(uTime * (.5 + sd.z) + sd.w * 50.)) * .55; vec3 rel = mod(q - cameraPosition, B) - B * .5; vW = cameraPosition + rel; vQ = position.xy;
        float t = uTime * (1.5 + sd.w * 3.) + sd.x * 60.; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float sq = uK.y > .5 ? 1. : .35 + .65 * abs(sin(t)); vec2 p = mat2(cos(t * .4), sin(t * .4), -sin(t * .4), cos(t * .4)) * (position.xy * vec2(sq, 1.));
        float d = length(rel); vA = uK.z * smoothstep(13., 9., d) * smoothstep(1., 2.6, d) * (uK.y > .5 ? .45 + .55 * sin(uTime * 2.2 + sd.y * 80.) : 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW + (r * p.x + u * p.y) * uK.x * (.6 + sd.w * .8), 1.); }`,
    `varying vec2 vQ; varying vec3 vW; varying float vA; uniform vec3 uC; uniform vec4 uK; void main() { float r = length(vQ), a; vec3 c = uC; if (uK.y > .5) { a = pow(max(0., 1. - r), 1.5); } else { a = smoothstep(1., .8, r + vQ.x * vQ.y * .5); c *= uSkyC * .45 + uSunC * .26; } a *= vA; if (a < .01) discard; gl_FragColor = vec4(tone(c) * a, a * (1. - uK.y)); }`, this.au, { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.kind = 'calm'; this.fade = 0; this.drift = new THREE.Vector3();
  }

  update(dt, cam, fx, inside = 1) {
    const t = (this.t += dt), { x, y, z } = SKY, c = cam.position, f = this.gfx.frustum, sp = (this._s ||= new THREE.Sphere(new THREE.Vector3(), 1)), seen = (a, b, d, r) => (sp.center.set(a, b, d), (sp.radius = r), f.intersectsSphere(sp));
    for (const p of this.pools) p.begin();
    if (seen(x, y, z, 62)) {
      this.r1.add(mul(mv(x, y - 3, z), rx(0.20 + Math.sin(t * 0.2) * 0.05), ry(t * 0.16))); this.r2.add(mul(mv(x, y - 3, z), rz(0.34), rx(-0.18), ry(-t * 0.11))); this.r3.add(mul(mv(x, y - 3, z), rz(-0.30 + Math.sin(t * 0.13) * 0.06), rx(0.32), ry(t * 0.075)));
      this.core.add(mul(mv(x, y + 9 + Math.sin(t * 0.9) * 0.4, z), ry(t * 0.5)));
      for (let k = 0; k < 12; k++) { const a = k * 0.5236 + t * 0.04 * (1 + (k % 3) * 0.4), R = 28 + (k % 4) * 4, s = 0.7 + (k % 5) * 0.35; this.rocks.add(mul(mv(x + Math.cos(a) * R, y - 9 + ((k * 5) % 13) + Math.sin(t * 0.6 + k) * 0.9, z + Math.sin(a) * R), ry(t * 0.2 + k), rx(k), M4().makeScale(s, s, s))); }
      fx.quad(x, y + 9, z, 17 + Math.sin(t * 2), 0, 0.25, 0.8, 1.4, 0.42); fx.quad(x, y - 12, z, 24, 0, 0.12, 0.45, 0.8, 0.22);
    }
    for (const p of this.pools) p.end();
    for (const h of this.holo) { const m = h.m; if (!(m.visible = Math.hypot(h.x - c.x, h.z - c.z) < 420 && seen(h.x, h.y, h.z, 12))) continue; m.matrixWorld.copy(m.matrix.copy(mul(mv(h.x, h.y + Math.sin(t * 0.8 + h.x) * 0.5, h.z), ry(t * 0.35 + h.z), rx(-0.12), M4().makeScale(h.k, h.k, h.k)))); }
    // which region is this?
    if ((this.look = (this.look || 0) - dt) < 0) { this.look = 0.4; const r = regionAt(c.x, c.z); let b = 'calm', v = 0.45; for (const [k, q] of [['cold', r.cold], ['rift', r.rift], ['cherry', r.cherry], ['autumn', r.autumn], ['desert', r.desert]]) if (q > v) { v = q; b = k; } this.want = c.y > 60 ? 'calm' : b; }
    if (this.want !== this.kind) { if ((this.fade -= dt * 1.4) <= 0) { this.fade = 0; this.kind = this.want; } } else this.fade = Math.min(1, this.fade + dt * 0.8);
    const a = AIR[this.kind], v = this.drift; v.x += a.v[0] * dt; v.y += a.v[1] * dt; v.z += a.v[2] * dt; this.au.uD.value.copy(v); this.au.uC.value.set(...a.c); this.in = (this.in ?? 1) + ((inside < 0.9 && !a.add ? 0 : 1) - (this.in ?? 1)) * Math.min(1, dt * 3); this.au.uK.value.set(a.s, a.add, a.a * this.fade * this.in, 0);
  }

  dispose() { for (const m of this.roots) { m.parent?.remove(m); m.geometry.dispose(); } for (const p of this.pools) { p.mesh?.parent?.remove(p.mesh); p.geo.dispose(); } }
}
