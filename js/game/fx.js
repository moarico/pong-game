// Sparks, smoke, tracers, flashes and flying splinters. Everything is one batch of camera-facing quads.
import * as THREE from 'three';
import { custom, material, depthMaterial, G } from '../core/materials.js';
import { Pool } from '../core/pool.js';
import { A } from '../core/assets.js';

const MAX = 1400;
// what each rarity's energy looks like: shots, hits, eliminations
export const ENERGY = [[5, 3.6, 1.6], [1.6, 5, 0.9], [0.5, 2.6, 6.5], [3.6, 0.9, 6.5], [7, 3.1, 0.45], [7.5, 0.6, 0.7]];
export class Fx {
  constructor(gfx) {
    this.gfx = gfx;
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.a0 = mk('p0'); this.a1 = mk('p1'); this.a2 = mk('col');
    // shape: 0 soft dot, 1 streak from p0 to p1, 2 smoke, 3 ring, 4 flash star, 5 leaf or chip, 6 pillar of light, 7 mark lying on the ground, 8 flame
    const m = custom(`attribute vec4 p0, p1, col; varying vec2 vQ; varying vec4 vC2; varying float vS; varying vec3 vW;
      void main() { vS = p1.w; vC2 = col; vQ = position.xy; vec3 c = p0.xyz; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        if (vS == 1.) { vec3 d = p1.xyz - p0.xyz; vec3 m = (p0.xyz + p1.xyz) * .5; vec3 s = normalize(cross(d, m - cameraPosition) + 1e-5); float w = max(p0.w, length(m - cameraPosition) * .0019); vW = m + d * .5 * position.y + s * w * position.x; }
        else if (vS == 6. || vS == 8.) { vec3 s = normalize(vec3(r.x, 0., r.z)); vW = c + s * p0.w * position.x + vec3(0., (position.y + 1.) * p1.y, 0.); }
        else if (vS == 7.) { float a = p1.x, k = cos(a), n = sin(a); vec2 q = mat2(k, n, -n, k) * position.xy * p0.w; vW = c + vec3(q.x, 0., q.y); }
        else { float a = p1.x, k = cos(a), n = sin(a); vec2 q = mat2(k, n, -n, k) * position.xy * p0.w; vW = c + r * q.x + u * q.y; }
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, `
      varying vec2 vQ; varying vec4 vC2; varying float vS; varying vec3 vW; uniform sampler2D uNoise;
      void main() { int sh = int(vS + .5); float r = length(vQ), a = 0., add = 0.; vec3 c = vC2.rgb;
        if (sh == 0) { a = pow(max(0., 1. - r), 1.6); add = 1.; } else if (sh == 1) { a = max(0., 1. - abs(vQ.x)) * smoothstep(-1., .8, vQ.y); a *= a * 1.4; add = 1.; }
        else if (sh == 2) { float n = texture2D(uNoise, vQ * .22 + vC2.rg * 3. + vC2.a * .07).r; a = smoothstep(1., .25, r + (n - .5) * .9) * .85; c *= .55 + .45 * (vQ.y * .5 + .5) + (n - .5) * .5; c *= (uSkyC * .5 + uSunC * .28); }
        else if (sh == 3) { a = smoothstep(.12, 0., abs(r - .86)); add = 1.; } else if (sh == 4) { float t = atan(vQ.y, vQ.x); a = pow(max(0., 1. - r * (1.15 + .55 * sin(t * 5.) * sin(t * 3. + 1.))), 1.5) * 1.6; add = 1.; }
        else if (sh == 9) { // a sliver of glass; vC2.r picks its outline and which way it catches the light
          float q = vC2.r * 37.; vec2 e = vec2(.30 + .45 * fract(q), .35 * (fract(q * 1.7) - .5)); float s1 = vQ.y + .8, s2 = (vQ.x - e.y) * .9 + vQ.y * e.x - .42, s3 = -(vQ.x - e.y) * (.6 + fract(q * 2.3) * .6) + vQ.y * .5 - .38; float d = max(-s1, max(s2, s3)); a = smoothstep(.02, -.02, d); float rim = smoothstep(-.12, -.01, d), fl = pow(max(0., sin(uTime * 17. + q * 9.)), 14.);
          c = uSkyC * (.35 + rim * 1.1) + uSunC * fl * 1.3; a *= clamp(.10 + rim * .5 + fl, 0., 1.) * vC2.a; gl_FragColor = vec4(tone(haze(c, vW)) * a, a); if (a < .01) discard; return; }
        else if (sh == 5) { a = step(abs(vQ.x) * .9 + vQ.y * vQ.y * .9, .8); c *= uSkyC * .5 + uSunC * .12; } else if (sh == 7) { float t = atan(vQ.y, vQ.x); a = smoothstep(.07, .0, abs(r - .84)) * (.55 + .45 * smoothstep(-.2, .6, sin(t * 3.))) + smoothstep(.05, 0., abs(r - .66)) * .35 * step(.0, sin(t * 12.)) + pow(max(0., 1. - r), 1.4) * .5; add = 1.; }
        else if (sh == 8) { float y = vQ.y * .5 + .5, t = uTime * 1.25 + vC2.a * 7.; vec2 q = vec2(vQ.x * .34 + vC2.a, y * .42 - t); float n = texture2D(uNoise, q * .55).r * .62 + texture2D(uNoise, q * 1.3 + .37).g * .38; float x = abs(vQ.x + (n - .5) * 1.1 * y) ; float w = mix(.72, .05, pow(y, .8)) * smoothstep(-.02, .12, y); float k = smoothstep(0., .42, w * 1.25 - x + (n - .52) * .75 * (1. - y * .3)); a = k * smoothstep(1., .55, y); c = mix(vec3(2.6, .42, .03), vec3(5.2, 2.6, .55), smoothstep(.35, 1., k * (1.25 - y))); gl_FragColor = vec4(tone(c) * a, a * .35); if (a < .01) discard; return; }
        else { a = pow(max(0., 1. - abs(vQ.x)), 1.8) * pow(max(0., .5 - vQ.y * .5), 1.3); add = 1.; }
        a *= vC2.a; if (a < .004) discard; if (add < .5) c = haze(c, vW); gl_FragColor = vec4(tone(c) * a, a * (1. - add * .92)); }`, { uNoise: { value: A.tex.noise } }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 5;
    gfx.over.add(this.mesh);
    this.list = [];
    this.once = [];
    this.chips = [];
    const b = new THREE.BoxGeometry(1, 1, 1), n = b.attributes.position.count;
    b.setAttribute('acol', new THREE.Float32BufferAttribute(new Array(n).fill([0.245, 0.245, 0.245, 0.4]).flat(), 4));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n).fill([1.5 / 8, 0.9]).flat(), 2));
    this.chip = new Pool(gfx, b, material('prop', { PRIM: '0.' }), depthMaterial('prop'), 64, { tint: true });
    this.pl = [{ t: 0 }, { t: 0 }];
  }

  add(o) { if (this.list.length < 1100) { o.t = 0; o.rot ??= Math.random() * 6.3; this.list.push(o); } }

  // one-frame quads (beams, chest glow)
  quad(x, y, z, w, sh, r, g, b, a, h = 0, rot = 0) { this.once.push(x, y, z, w, rot, h, 0, sh, r, g, b, a); }

  burst(p, n, o) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), v = o.v * (0.4 + Math.random() * 0.8); this.add({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s * v + (o.nx || 0) * v, vy: u * v + (o.ny || 0) * v + (o.up || 0), vz: Math.sin(a) * s * v + (o.nz || 0) * v, g: o.g ?? 9, drag: o.drag ?? 1.5, life: o.life * (0.6 + Math.random() * 0.7), size: o.size * (0.6 + Math.random() * 0.8), grow: o.grow || 0, sh: o.sh, c: o.c, a: o.a ?? 1, spin: o.spin || 0 }); } }

  impact(h, mat, big = 1) {
    const p = { x: h.x + h.nx * 0.05, y: h.y + h.ny * 0.05, z: h.z + h.nz * 0.05 }, n = { nx: h.nx, ny: h.ny, nz: h.nz };
    if (mat === 'metal') { this.burst(p, 6 * big, { ...n, v: 5, life: 0.25, size: 0.03, sh: 0, c: [6, 3.4, 1.2] }); this.add({ ...p, vx: 0, vy: 0, vz: 0, g: 0, life: 0.07, size: 0.22, sh: 4, c: [5, 3, 1.4], a: 1 }); }
    const c = mat === 'wood' ? [0.62, 0.42, 0.25] : mat === 'metal' ? [0.55, 0.57, 0.6] : mat === 'dirt' ? [0.45, 0.36, 0.22] : [0.68, 0.66, 0.62];
    this.burst(p, 3, { ...n, v: 0.9, life: 0.55, size: 0.16 * big, grow: 0.7, g: -0.3, drag: 3, sh: 2, c, a: 0.6 });
    this.burst(p, 4 * big, { ...n, v: 3, life: 0.5, size: 0.035, sh: 5, c, spin: 8 });
  }

  tracer(a, b, tier = 0, big = 1) { const c = ENERGY[tier]; const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (d < 2.5) return; this.add({ tr: 1, x: a.x, y: a.y, z: a.z, dx: (b.x - a.x) / d, dy: (b.y - a.y) / d, dz: (b.z - a.z) / d, d, life: Math.min(0.24, d / 330 + 0.05), size: (0.017 + tier * 0.004) * big, c, a: 0.95 + tier * 0.05, sh: 1 }); if (tier > 1) this.add({ tr: 1, x: a.x, y: a.y, z: a.z, dx: (b.x - a.x) / d, dy: (b.y - a.y) / d, dz: (b.z - a.z) / d, d, life: Math.min(0.26, d / 380 + 0.05), size: (0.03 + tier * 0.012) * big, c, a: 0.22, sh: 1 }); }

  // a round finding someone
  hit(p, tier, head) { const c = ENERGY[tier]; this.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, g: 0, life: 0.09, size: head ? 0.34 : 0.22, sh: 4, c, a: 0.9 }); if (tier > 1) { this.burst(p, 2 + tier, { v: 3.4, life: 0.35, size: 0.028, sh: 0, c }); if (head || tier > 3) this.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, g: 0, life: 0.22, size: 0.08, grow: 3.2, sh: 3, c, a: 0.55 }); } }

  // someone is out: they leave in a column of light
  soul(p, tier) { const c = ENERGY[Math.max(1, tier)], q = { x: p.x, y: p.y, z: p.z }; this.add({ ...q, vx: 0, vy: 0, vz: 0, g: 0, life: 1.1, size: 0.42, h: 5.5, sh: 6, c, a: 0.75, rot: 0 }); this.add({ ...q, y: p.y + 0.06, vx: 0, vy: 0, vz: 0, g: 0, life: 0.7, size: 0.3, grow: 3.4, sh: 7, c, a: 0.8 }); for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = Math.random() * 0.55; this.add({ x: p.x + Math.cos(a) * r, y: p.y + Math.random() * 1.7, z: p.z + Math.sin(a) * r, vx: Math.cos(a) * 0.5, vy: 1.4 + Math.random() * 2.6, vz: Math.sin(a) * 0.5, g: -0.6, drag: 0.6, life: 0.8 + Math.random() * 0.9, size: 0.03 + Math.random() * 0.03, sh: 0, c, a: 1 }); } this.light({ x: p.x, y: p.y + 1, z: p.z }, c, 7, 0.4); }

  // energy coming off a rare weapon in someone's hands; m: where the weapon is
  wisp(m, I, tier, dt, k) {
    const c = ENERGY[tier], v = (this._w ||= new THREE.Vector3()), z0 = I.muzzle[0], at = (t, up) => v.set(0, I.muzzle[1] * 0.6 + up, z0 * t).applyMatrix4(m);
    at(0.45, 0); this.quad(v.x, v.y, v.z, 0.20 + tier * 0.05, 0, c[0] * 0.3, c[1] * 0.3, c[2] * 0.3, [0, 0, 0.16, 0.26, 0.34, 0.34][tier] * k);
    if (Math.random() < dt * (tier - 1) * 9 * k) { at(Math.random(), (Math.random() - 0.3) * 0.07); this.add({ x: v.x, y: v.y, z: v.z, vx: (Math.random() - 0.5) * 0.2, vy: 0.25 + Math.random() * 0.35, vz: (Math.random() - 0.5) * 0.2, g: -0.3, drag: 0.5, life: 0.5 + Math.random() * 0.5, size: 0.009 + Math.random() * 0.009, sh: 0, c, a: 1 }); }
  }

  flash(p, d, big = 1, tier = 0, aim = 0) {
    const E = ENERGY[tier], c = tier ? E.map((q) => q * 0.62) : [3.6, 2.2, 0.8]; big *= 0.62 * (aim ? 0.55 : 1);
    if (tier > 1) this.burst(p, tier, { v: 2.2, nx: d.x * 1.6, ny: d.y * 1.6, nz: d.z * 1.6, life: 0.22, size: 0.016, sh: 0, c: E });
    this.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, g: 0, life: 0.065, size: 0.30 * big, sh: 4, c: [c[0] * 1.5, c[1] * 1.5, c[2] * 1.5], a: 1 });
    for (let i = 1; i < 4; i++) this.add({ x: p.x + d.x * 0.15 * i, y: p.y + d.y * 0.15 * i, z: p.z + d.z * 0.15 * i, vx: d.x * 2, vy: d.y * 2, vz: d.z * 2, g: 0, life: 0.05, size: (0.15 - i * 0.03) * big, sh: 0, c: [c[0] * 1.3, c[1] * 1.2, c[2]], a: 0.9 });
    this.add({ x: p.x + d.x * 0.18, y: p.y + d.y * 0.18, z: p.z + d.z * 0.18, vx: d.x, vy: d.y, vz: d.z, g: 0, life: 0.035, size: 0.085 * big, sh: 0, c: [c[0] * 0.5 + 1.6, c[1] * 0.5 + 1.4, c[2] * 0.5 + 1], a: 0.8 });
    this.add({ x: p.x + d.x * 0.1, y: p.y, z: p.z + d.z * 0.1, vx: d.x * 1.4, vy: 0.5, vz: d.z * 1.4, g: -0.5, drag: 2, life: 0.4, size: 0.05 * big, grow: 0.4, sh: 2, c: [0.7, 0.7, 0.7], a: 0.14 });
    this.light(p, c, (6 + tier) * big, 0.05);
  }

  light(p, c, r, t) { const s = this.pl[0].t < this.pl[1].t ? 0 : 1; this.pl[s] = { t, T: t, c, r, p: { x: p.x, y: p.y, z: p.z } }; }

  // glass falling out of a window: thin shards that tumble and flash, and a puff of glitter
  glass(p, w, h, along) {
    const at = () => { const u = (Math.random() - 0.5) * w, v = (Math.random() - 0.5) * h; return { x: p.x + (along ? 0 : u), y: p.y + v, z: p.z + (along ? u : 0) }; }, R = (k) => (Math.random() - 0.5) * k;
    for (let i = 0; i < 44; i++) this.add({ ...at(), vx: R(along ? 3.4 : 1.6), vy: Math.random() * 1.2 - 0.3, vz: R(along ? 1.6 : 3.4), g: 12, drag: 0.3, life: 0.6 + Math.random() * 0.55, size: 0.012 + Math.random() ** 2 * 0.075, sh: 9, c: [Math.random(), 1, 1], a: 1, spin: 14 });
    for (let i = 0; i < 16; i++) this.add({ ...at(), vx: R(4), vy: R(2.4), vz: R(4), g: 7, drag: 1.6, life: 0.3 + Math.random() * 0.4, size: 0.008 + Math.random() * 0.012, sh: 0, c: [3, 3.4, 4], a: 0.8 });
  }

  boom(p, r = 4) {
    this.light(p, [20, 9, 3], r * 4, 0.3);
    this.add({ ...p, vx: 0, vy: 0, vz: 0, g: 0, life: 0.07, size: r * 0.5, sh: 0, c: [4, 2.6, 1.2], a: 0.8 });
    this.burst(p, 12, { v: r * 1.3, life: 0.32, size: r * 0.16, grow: 1.6, g: -2, drag: 5, sh: 2, c: [2.6, 0.85, 0.16], a: 0.75 });
    this.burst(p, 9, { v: r * 0.8, life: 0.45, size: r * 0.12, grow: 1.4, g: -2.5, drag: 4, sh: 2, c: [1.5, 0.34, 0.06], a: 0.8 });
    this.burst(p, 16, { v: r * 1.0, life: 1.7, size: r * 0.22, grow: 1.3, g: -1.3, drag: 3, sh: 2, c: [0.16, 0.145, 0.14], a: 0.75 });
    this.burst(p, 26, { v: r * 3.4, life: 0.7, size: 0.045, sh: 0, c: [7, 3.2, 0.8], g: 12, up: 3 });
  }

  // building pieces, furniture and trees fly apart in lumps of their own material
  smash(p, c, n, size = 0.4, spread = 2) {
    for (let i = 0; i < n && this.chips.length < 160; i++) { const s = size * (0.35 + Math.random() * 0.8); this.chips.push({ x: p.x + (Math.random() - 0.5) * spread * (p.sx ?? 1), y: p.y + (Math.random() - 0.5) * spread, z: p.z + (Math.random() - 0.5) * spread * (p.sz ?? 1), vx: (Math.random() - 0.5) * 5, vy: Math.random() * 4.5, vz: (Math.random() - 0.5) * 5, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, s: [s, s * 0.22, s * (0.4 + Math.random() * 0.5)], c, t: 0, life: 0.9 + Math.random() * 0.7 }); }
    this.burst(p, Math.min(9, n), { v: spread, life: 0.9, size: 0.5, grow: 0.9, g: -0.2, drag: 2.5, sh: 2, c: [c[0] * 0.8 + 0.1, c[1] * 0.8 + 0.1, c[2] * 0.8 + 0.1], a: 0.5 });
  }

  update(dt, ground) {
    const P = this.a0.array, Q = this.a1.array, C = this.a2.array, L = this.list;
    let n = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i];
      o.t += dt;
      if (o.t >= o.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const k = o.t / o.life, j = n * 4;
      if (n >= MAX - 4) break;
      if (o.tr) { const h = Math.min(1, k * 1.25) * o.d, t = Math.max(Math.min(5, o.d * 0.4), h - Math.min(9, o.d * 0.4)); if (h <= t) continue; P.set([o.x + o.dx * t, o.y + o.dy * t, o.z + o.dz * t, o.size], j); Q.set([o.x + o.dx * h, o.y + o.dy * h, o.z + o.dz * h, 1], j); C.set([o.c[0], o.c[1], o.c[2], o.a], j); n++; continue; }
      const dr = Math.exp(-(o.drag || 0) * dt);
      o.vx *= dr; o.vy = o.vy * dr - (o.g || 0) * dt; o.vz *= dr;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rot += (o.spin || 0) * dt;
      P.set([o.x, o.y, o.z, o.size + (o.grow || 0) * o.t], j); Q.set([o.rot, o.h || 0, 0, o.sh], j);
      C.set([o.c[0], o.c[1], o.c[2], o.a * (o.sh === 4 ? 1 : 1 - k * k)], j);
      n++;
    }
    for (let i = 0; i < this.once.length && n < MAX; i += 12) { P.set(this.once.slice(i, i + 4), n * 4); Q.set(this.once.slice(i + 4, i + 8), n * 4); C.set(this.once.slice(i + 8, i + 12), n * 4); n++; }
    this.once.length = 0;
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.a0, this.a1, this.a2]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    const m = (this._m ||= new THREE.Matrix4()), e = (this._e ||= new THREE.Euler()), q = (this._q ||= new THREE.Quaternion()), v = (this._v ||= new THREE.Vector3()), s = (this._s ||= new THREE.Vector3());
    this.chip.begin();
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const o = this.chips[i];
      o.t += dt;
      if (o.t > o.life) { this.chips.splice(i, 1); continue; }
      o.vy -= 16 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.r += o.w * dt;
      const g = ground(o.x, o.z) + 0.05;
      if (o.y < g) { o.y = g; o.vy = Math.abs(o.vy) * 0.3; o.vx *= 0.6; o.vz *= 0.6; o.w *= 0.5; }
      const f = Math.min(1, (o.life - o.t) * 4);
      this.chip.add(m.compose(v.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.r, o.r * 0.7, o.r * 1.3)), s.set(o.s[0] * f, o.s[1] * f, o.s[2] * f)), [o.c[0], o.c[1], o.c[2], 1]);
    }
    this.chip.end();
    this.pl.forEach((l, i) => { if (l.t > 0) { l.t -= dt; const k = Math.max(0, l.t / l.T); G.uPL.value[i].set(l.p.x, l.p.y, l.p.z, l.r); G.uPC.value[i].set(l.c[0] * k, l.c[1] * k, l.c[2] * k); } else G.uPL.value[i].set(0, -99, 0, 0.01); });
  }

  clear() { this.list.length = this.chips.length = 0; }
}
