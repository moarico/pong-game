// Everything natural: ground, roads, sea, sky, grass, trees and rocks.
import * as THREE from 'three';
import { A } from '../core/assets.js';
import { material, depthMaterial, custom, Pool } from '../core/gfx.js';
import { ROADS, PLACES, paintGround } from './island.js';
import { clamp, lerp, makeRng, smoothstep, fbm } from '../core/util.js';

const GS = 1024;
export class Land {
  constructor(gfx, isl, marks) {
    this.gfx = gfx;
    this.isl = isl;
    this.roots = [];
    const { V, h } = isl, half = new Uint16Array(V * V);
    for (let i = 0; i < h.length; i++) half[i] = THREE.DataUtils.toHalfFloat(h[i]);
    const ht = this.ht = new THREE.DataTexture(half, V, V, THREE.RedFormat, THREE.HalfFloatType);
    ht.magFilter = ht.minFilter = THREE.LinearFilter;
    ht.needsUpdate = true;
    const g = this.paint = paintGround(isl, GS, marks);
    const mk = (d, srgb) => { const t = new THREE.DataTexture(d, GS, GS, THREE.RGBAFormat); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
    this.ground = mk(g.col, true);
    this.splat = mk(g.spl, false);
    this.U = { uGround: { value: this.ground }, uSplat: { value: this.splat }, uSize: { value: isl.H * 2 }, uHt: { value: ht }, uNoise: { value: A.tex.noise }, uTA: { value: A.tex.a }, uTN: { value: A.tex.n } };
    this.makeGround();
    this.makeRoads();
    this.makeSea();
    this.makeSky();
    this.makeGrass();
  }

  // Height on the same triangles the ground is drawn with.
  heightAt(x, z) {
    const { h, V, N, S, H } = this.isl, u = clamp((x + H) / S, 0, N - 1e-3), v = clamp((z + H) / S, 0, N - 1e-3), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * V + i;
    const a = h[k], b = h[k + 1], c = h[k + V], d = h[k + V + 1];
    return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
  }

  normalAt(x, z) {
    const e = 1, a = this.heightAt(x - e, z) - this.heightAt(x + e, z), b = this.heightAt(x, z - e) - this.heightAt(x, z + e), l = Math.hypot(a, 2 * e, b);
    return { x: a / l, y: (2 * e) / l, z: b / l };
  }

  add(m, scene = this.gfx.scene) { m.matrixAutoUpdate = false; scene.add(m); this.roots.push(m); return m; }

  makeGround() {
    const { h, V, S, H } = this.isl, Q = 64, C = 8, W = Q + 1, idx = [1, 2, 4].map((st) => {
      const o = [];
      for (let j = 0; j < Q; j += st) for (let i = 0; i < Q; i += st) { const a = j * W + i, b = a + st, c = a + st * W, d = c + st; o.push(a, c, b, b, c, d); }
      const base = W * W, skirt = (vtx, e, flip) => { for (let i = 0; i < Q; i += st) { const a = vtx(i), b = vtx(i + st), p = base + e * W + i, q = p + st; if (flip) o.push(a, b, p, b, q, p); else o.push(a, p, b, b, p, q); } };
      skirt((i) => i, 0, true); skirt((i) => Q * W + i, 1, false); skirt((i) => i * W, 2, false); skirt((i) => i * W + Q, 3, true);
      return new THREE.BufferAttribute(new Uint16Array(o), 1);
    });
    const mat = material('terrain', {}, this.U), dep = depthMaterial('terrain', {}, {}, { side: THREE.DoubleSide });
    this.chunks = [];
    for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
      const n = W * W + 4 * W, p = new Float32Array(n * 3), nr = new Int8Array(n * 4);
      let top = -99, low = 99;
      const put = (o, i, j, dy) => {
        const I = ci * Q + i, J = cj * Q + j, k = J * V + I, y = h[k]; top = Math.max(top, y); low = Math.min(low, y);
        p[o * 3] = I * S - H; p[o * 3 + 1] = y - dy; p[o * 3 + 2] = J * S - H;
        const a = h[J * V + Math.max(0, I - 1)] - h[J * V + Math.min(V - 1, I + 1)], b = h[Math.max(0, J - 1) * V + I] - h[Math.min(V - 1, J + 1) * V + I], l = Math.hypot(a, 2 * S, b);
        nr[o * 4] = (a / l) * 127; nr[o * 4 + 1] = ((2 * S) / l) * 127; nr[o * 4 + 2] = (b / l) * 127;
      };
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) put(j * W + i, i, j, 0);
      for (let i = 0; i < W; i++) { put(W * W + i, i, 0, 5); put(W * W + W + i, i, Q, 5); put(W * W + 2 * W + i, 0, i, 5); put(W * W + 3 * W + i, Q, i, 5); }
      if (top < -13) continue;
      const pa = new THREE.BufferAttribute(p, 3), na = new THREE.BufferAttribute(nr, 4, true), cx = ci * 128 - H + 64, cz = cj * 128 - H + 64;
      const lod = idx.map((ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (top + low) / 2, cz), 92 + (top - low) / 2); return g; });
      const mesh = this.add(new THREE.Mesh(lod[1], mat)), sh = this.add(new THREE.Mesh(lod[0], dep), this.gfx.shadow);
      sh.frustumCulled = true;
      this.chunks.push({ mesh, sh, lod, cx, cz });
    }
    this.terrainDepth = dep;
  }

  makeRoads() {
    const pos = [], nor = [], auv = [], col = [], ix = [];
    for (const rd of ROADS) {
      if (rd.kind !== 'asphalt') continue;
      const P = rd.path, w = rd.w / 2 - 0.4;
      let run = 0, base = pos.length / 3;
      for (let i = 0; i < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l;
        if (i) run += Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]);
        for (let k = -3; k <= 3; k++) { const s = (k / 3) * w, x = P[i][0] + nx * s, z = P[i][2] + nz * s, n = this.normalAt(x, z); pos.push(x, this.heightAt(x, z) + 0.05, z); nor.push(n.x, n.y, n.z); auv.push(s, run, w); col.push(1, 1, 1, 1); }
        if (i) for (let k = 0; k < 6; k++) { const q = base + (i - 1) * 7 + k; ix.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); }
      }
    }
    this.strip(pos, nor, auv, col, ix);
  }

  strip(pos, nor, auv, col, ix) {
    if (!ix.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('auv', new THREE.Float32BufferAttribute(auv, 3));
    g.setAttribute('acol', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(ix);
    this.roadMat ||= material('road', {}, this.U, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, side: THREE.DoubleSide });
    const m = this.add(new THREE.Mesh(g, this.roadMat));
    m.frustumCulled = false;
  }

  // flat paved rectangles inside towns: { x0, z0, x1, z1, y, kind: 'road'|'walk', dir }
  pave(list) {
    const pos = [], nor = [], auv = [], col = [], ix = [];
    for (const r of list) {
      const b = pos.length / 3, along = r.dir === 'x', cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, hw = (along ? r.z1 - r.z0 : r.x1 - r.x0) / 2, y = r.y + (r.kind === 'road' ? 0.05 : 0.09), t = r.kind === 'road' ? [1, 1, 1, 1] : [...(r.c || [0.56, 0.54, 0.51]), 0];
      for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z0], [r.x0, r.z1], [r.x1, r.z1]]) { pos.push(x, y, z); nor.push(0, 1, 0); auv.push(along ? z - cz : x - cx, along ? x : z, r.kind === 'road' && !r.plain ? hw : 0); col.push(...t); }
      ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    this.strip(pos, nor, auv, col, ix);
  }

  makeSea() {
    const g = new THREE.PlaneGeometry(5200, 5200, 1, 1).rotateX(-Math.PI / 2);
    const m = custom('varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', `
      varying vec3 vW; uniform sampler2D uHt, uNoise; uniform float uSize;
      void main() { vec2 g = vW.xz / uSize + .5; float in_ = step(abs(g.x - .5), .499) * step(abs(g.y - .5), .499); float dep = mix(14., -texture2D(uHt, g).r, in_); float d = length(vW - cameraPosition), k = 1. / (1. + d * .006);
        vec2 u = vW.xz; float t = uTime; vec2 n = (texture2D(uNoise, u * .021 + t * vec2(.011, .006)).rg + texture2D(uNoise, u * .053 - t * vec2(.014, .018)).ba + texture2D(uNoise, u * .13 + t * vec2(.03, -.02)).rg * .7 - 1.3) * .42 * k; vec3 N = normalize(vec3(n.x, 1., n.y));
        vec3 c = mix(vec3(.10, .74, .72), vec3(.015, .30, .58), smoothstep(.2, 5., dep)); c = mix(c, vec3(.01, .16, .44), smoothstep(5., 14., dep)); vec3 V = normalize(cameraPosition - vW); float sh = sunShadow(vW, vec3(0., 1., 0.)); float fr = .03 + .97 * pow(1. - max(dot(N, V), 0.), 5.);
        c *= (uSkyC * .45 + uSunC * .20 * sh); vec3 R = reflect(-V, N); R.y = abs(R.y); c = mix(c, skyAt(R), fr * .75); vec3 H = normalize(V + uSun); c += uSunC * sh * pow(max(dot(N, H), 0.), 260.) * 2.2;
        float w = texture2D(uNoise, u * .06 + t * .01).g; float foam = smoothstep(.55, .0, dep + (w - .5) * .7 + sin(t * .9 + w * 9.) * .12) + smoothstep(.10, .0, abs(dep - 1.1 - sin(t * .5 + w * 4.) * .45)) * smoothstep(.5, .62, w) * .5; c = mix(c, vec3(1.2) * (.45 + .55 * sh), clamp(foam, 0., 1.) * .8);
        float a = mix(smoothstep(-.02, .1, dep) * .72, .97, smoothstep(.2, 4.5, dep)); gl_FragColor = vec4(tone(haze(c, vW)), a); }`, this.U, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.sea = this.add(new THREE.Mesh(g, m), this.gfx.over);
    this.sea.frustumCulled = false;
    this.sea.renderOrder = -5;
  }

  makeSky() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
    const m = custom('varying vec3 vD; void main() { vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vD = transpose(mat3(viewMatrix)) * (p.xyz / p.w); gl_Position = vec4(position.xy, 1., 1.); }', `
      varying vec3 vD; uniform sampler2D uNoise;
      float cl(vec2 p) { return texture2D(uNoise, p).r * .60 + texture2D(uNoise, p * 2.7 + .3).g * .28 + texture2D(uNoise, p * 7.1).b * .12; }
      void main() { vec3 d = normalize(vD); vec3 c = skyAt(d); float s = max(dot(d, uSun), 0.); c += uSunC * (smoothstep(.99935, .9996, s) * 9. + pow(s, 420.) * 1.4);
        if (d.y > .015) { vec2 p = d.xz / (d.y + .16) * .085 + uTime * .0006; float q = cl(p), q2 = cl(p + uSun.xz * .012); float m = smoothstep(.53, .66, q) * smoothstep(.015, .16, d.y); float sh = clamp(.62 + (q - q2) * 7., 0., 1.); vec3 w = mix(vec3(.52, .66, .90), vec3(1.45, 1.38, 1.28), sh) + uSunC * pow(s, 10.) * .22; c = mix(c, w, m * .92); }
        float cam = smoothstep(-6., 6., length(cameraPosition.xz - uStorm.xy) - uStorm.z) * uStorm.w; c = mix(c, vec3(.30, .12, .58) * (.6 + .6 * max(d.y, 0.)), cam * .85); gl_FragColor = vec4(tone(c), 1.); }`, this.U, { depthWrite: false, depthFunc: THREE.LessEqualDepth });
    const q = this.add(new THREE.Mesh(g, m));
    q.frustumCulled = false;
    q.renderOrder = 50;
  }

  makeGrass() {
    const n = 15000, R = 38, rng = makeRng(3), pos = [], uvs = [], ix = [];
    for (let b = 0; b < 7; b++) { const a = (b / 7) * 6.28 + rng() * 0.7, r = 0.05 + rng() * 0.24, x = Math.cos(a) * r, z = Math.sin(a) * r, t = a + 1.57 + rng() - 0.5, w = 0.028 + rng() * 0.012, l = 0.12 + rng() * 0.16, H = 0.30 + rng() * 0.24, dx = Math.cos(t) * w, dz = Math.sin(t) * w, k = pos.length / 3, ox = Math.cos(a) * l, oz = Math.sin(a) * l;
      pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x - dx * 0.75 + ox * 0.3, H * 0.55, z - dz * 0.75 + oz * 0.3, x + dx * 0.75 + ox * 0.3, H * 0.55, z + dz * 0.75 + oz * 0.3, x + ox, H, z + oz); uvs.push(0, 0, 1, 0, 0, 0.55, 1, 0.55, 0.5, 1); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
    const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) at.set([rng() * 2 * R, rng() * 2 * R, rng() * 6.283, rng()], i * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(ix); g.setAttribute('g', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = n;
    const m = custom(`attribute vec4 g; uniform sampler2D uHt, uGround, uSplat; uniform float uSize; uniform vec3 uEye; varying vec3 vW, vC2; varying float vT;
      void main() { const float R = 38.; vec2 q = mod(g.xy - uEye.xz + R, 2. * R) - R + uEye.xz; vec2 u = q / uSize + .5; float den = texture2D(uSplat, u).a; float d = length(q - uEye.xz); float s = step(g.w * .9 + .05, den) * (1. - smoothstep(R * .62, R, d)) * (.62 + g.w * .75); vec2 hu = (u * 512. + .5) / 513.;
        float y = texture2D(uHt, hu).r; float c = cos(g.z), n = sin(g.z); vec3 p = position; p.xz = mat2(c, n, -n, c) * p.xz * (.8 + s * .5); p.y *= s; float w = sin(uTime * 1.7 + q.x * .35 + q.y * .22) * .5 + sin(uTime * 3.1 + q.x * .9) * .2; p.xz += vec2(.13, .08) * w * uv.y * uv.y * s; vT = uv.y; vC2 = texture2D(uGround, u).rgb; vW = vec3(q.x, y - .02, q.y) + p; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); if (s < .02) gl_Position = vec4(2., 2., 2., 1.); }`, `
      varying vec3 vW, vC2; varying float vT; void main() { float sh = sunShadow(vW, vec3(0., 1., 0.)); vec3 V = normalize(vW - cameraPosition); float back = pow(max(dot(V, uSun), 0.), 3.); vec3 a = vC2 * mix(.58, .98, vT) + vec3(.012, .03, 0.) * vT; vec3 c = a * (uSunC * sh * (.62 + back * .5 * vT) + mix(uGndC, uSkyC, .72) * mix(.6, 1., vT)); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`, { ...this.U, uEye: { value: this.gfx.cam.position } }, { side: THREE.DoubleSide });
    this.grass = this.add(new THREE.Mesh(g, m));
    this.grass.frustumCulled = false;
    this.blades = at.slice(); this.bladeBuf = g.attributes.g; this.bladeBuf.setUsage(THREE.DynamicDrawUsage);
  }

  update(cam) {
    const p = cam.position;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(p.x - c.cx, p.z - c.cz) - 80) + Math.max(0, p.y - 60) * 0.5, l = d < 110 ? 0 : d < 300 ? 1 : 2;
      if (c.l !== l) { c.l = l; c.mesh.geometry = c.lod[l]; }
    }
    this.grass.visible = this.grassOn !== false && p.y - this.heightAt(p.x, p.z) < 60;
    if (this.grass.visible) this.cullGrass(cam);
  }

  // sends only the tufts that stand on grass, in range and in front of the camera
  cullGrass(cam) {
    const B = this.blades, out = this.bladeBuf.array, R = 38, D = 76, px = cam.position.x, pz = cam.position.z, e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]), wide = l < 0.8, fx = -e[8] / (l || 1), fz = -e[10] / (l || 1), k = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 1.25 + 0.05, spl = this.paint.spl, S = Math.round(Math.sqrt(spl.length / 4)), q = S / 1024;
    let n = 0;
    for (let i = 0; i < B.length; i += 4) {
      let x = (B[i] - px + R) % D, z = (B[i + 1] - pz + R) % D;
      if (x < 0) x += D;
      if (z < 0) z += D;
      x -= R; z -= R;
      if (x * x + z * z > R * R) continue;
      if (!wide) { const f = x * fx + z * fz, s = Math.abs(x * fz - z * fx); if (s > (f + 2.5) * k + 1) continue; }
      const u = ((x + px + 512) * q) | 0, v = ((z + pz + 512) * q) | 0;
      if (u < 0 || v < 0 || u >= S || v >= S || spl[(v * S + u) * 4 + 3] < 8) continue;
      out[n] = B[i]; out[n + 1] = B[i + 1]; out[n + 2] = B[i + 2]; out[n + 3] = B[i + 3];
      n += 4;
    }
    this.grass.geometry.instanceCount = n / 4;
    this.bladeBuf.clearUpdateRanges(); this.bladeBuf.addUpdateRange(0, n); this.bladeBuf.needsUpdate = true;
  }

  dispose() { for (const m of this.roots) { m.parent?.remove(m); m.geometry.dispose(); } }
}

// ---------- trees, bushes and rocks ----------
export const KIND = {
  oakA: { r: 0.42, hp: 150, m: 'wood', H: 5 }, oakB: { r: 0.4, hp: 150, m: 'wood', H: 5 }, oakC: { r: 0.42, hp: 170, m: 'wood', H: 6 }, pineA: { r: 0.36, hp: 150, m: 'wood', H: 7 }, pineB: { r: 0.4, hp: 170, m: 'wood', H: 9 }, twist: { r: 0.55, hp: 220, m: 'wood', H: 9 }, dead: { r: 0.32, hp: 100, m: 'wood', H: 6 }, palm: { r: 0.26, hp: 120, m: 'wood', H: 7 },
  bush: { r: 0 }, rock1: { r: 1.25, hp: 220, m: 'stone', H: 1.7 }, rock2: { r: 1.15, hp: 220, m: 'stone', H: 1.6 }, rock3: { r: 1.4, hp: 240, m: 'stone', H: 1.7 }, fern: { small: 1 }, plant: { small: 1 }, flowerA: { small: 1 }, flowerB: { small: 1 }, mushroom: { small: 1 }, clover: { small: 1 }, grassTall: { small: 1 },
};
const LEAF = { oakA: [[0.50, 0.78, 0.20], [0.42, 0.70, 0.20], [0.62, 0.80, 0.22]], oakB: [[0.44, 0.74, 0.22], [0.58, 0.80, 0.20]], oakC: [[0.40, 0.68, 0.20], [0.52, 0.76, 0.22]], pineA: [[0.22, 0.50, 0.26], [0.26, 0.56, 0.24]], pineB: [[0.20, 0.46, 0.26], [0.25, 0.52, 0.28]], twist: [[0.62, 0.80, 0.24], [0.50, 0.74, 0.22]], bush: [[0.42, 0.68, 0.20], [0.54, 0.74, 0.22]] };

export class Nature {
  constructor(gfx, land, world, avoid, trees) {
    this.gfx = gfx;
    this.land = land;
    this.world = world;
    this.list = [];
    this.small = [];
    const U = { uTR: { value: A.tex.nature } };
    const mat = material('nature', { TINT: 1, WIND: '.16' }, U, { side: THREE.DoubleSide }), dep = depthMaterial('nature', { WIND: '.16' }, U, { side: THREE.DoubleSide });
    this.mat = mat;
    this.dep = dep;
    this.pools = {};
    for (const k in KIND) this.pools[k] = KIND[k].small ? [new Pool(gfx, A.geo[`${k}_0`], mat, null, 64, { tint: true })] : [new Pool(gfx, A.geo[`${k}_0`], mat, null, 32, { tint: true }), new Pool(gfx, A.geo[`${k}_1`], mat, null, 64, { tint: true }), new Pool(gfx, A.geo[`${k}_1`], null, dep, 64, {})];
    this.scatter(avoid, trees);
    this.falling = [];
  }

  put(k, x, z, s, rng, y) {
    const K = KIND[k], rot = rng() * 6.283, o = { k, x, y: y ?? this.land.heightAt(x, z) - 0.05, z, s, rot, m: null, rad: K.small ? 1 : k.startsWith('rock') || k === 'bush' ? 2.2 * s : 7.5 * s, cy: K.small ? 0.4 : k.startsWith('rock') || k === 'bush' ? 0.8 : 5.5 * s };
    o.m = new THREE.Matrix4().makeRotationY(rot).scale(new THREE.Vector3(s, s, s)).setPosition(x, o.y, z).elements.slice();
    const lf = LEAF[k] ? rng.pick(LEAF[k]) : [1, 1, 1], v = 0.88 + rng() * 0.24;
    o.a = [lf[0] * v, lf[1] * v, lf[2] * v, 1];
    const snow = this.land.isl.h.length && o.y > 32 && Math.hypot(x - 318, z + 322) < 190;
    if (snow) o.a = [0.72 * v, 0.86 * v, 0.88 * v, 1];
    o.b = k.startsWith('rock') ? (snow ? [1.25, 1.3, 1.4, 1] : [0.98 * v, 0.95 * v, 0.92 * v, 1]) : [v, v, v, 1];
    if (K.small) { this.small.push(o); return o; }
    if (K.r) {
      const r = K.r * s * (k.startsWith('rock') ? 0.86 : 1);
      o.hp = o.max = K.hp;
      o.mat = K.m;
      o.type = 'tree';
      o.col = this.world.box(x - r, o.y - 1, z - r, x + r, o.y + K.H * s, z + r, o);
    }
    this.list.push(o);
    return o;
  }

  scatter(avoid, trees) {
    const L = this.land, I = L.isl, rng = makeRng(17), n = I.n2, cells = new Map(), key = (x, z) => ((x / 6) | 0) * 1000 + ((z / 6) | 0);
    const free = (x, z, r) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of cells.get(key(x + 600 + a * 6, z + 600 + b * 6)) || []) if (Math.hypot(o[0] - x, o[1] - z) < r + o[2]) return false; return true; };
    const mark = (x, z, r) => { const k = key(x + 600, z + 600); cells.has(k) || cells.set(k, []); cells.get(k).push([x, z, r]); };
    const ok = (x, z, m) => { const i = Math.round((x + I.H) / I.S), j = Math.round((z + I.H) / I.S), k = j * I.V + i; if (I.roadD[k] < m) return false; for (const a of avoid) if (x > a.x0 - m && x < a.x1 + m && z > a.z0 - m && z < a.z1 + m) return false; return true; };
    for (const t of trees) { this.put(t[0], t[1], t[2], t[3] || 1, rng); mark(t[1], t[2], 1.5); }
    for (let i = 0, c = 0; i < 9000 && c < 1050; i++) {
      const x = rng.range(-470, 470), z = rng.range(-470, 470), y = L.heightAt(x, z);
      if (y < 1.0 || L.normalAt(x, z).y < 0.82) continue;
      const pad = PLACES.some((p) => Math.abs(x - p.x) < p.hx && Math.abs(z - p.z) < p.hz), f = fbm(n, x * 0.011, z * 0.011, 2), camp = Math.hypot(x + 165, z + 230) < 120 ? 0.75 : 0, den = pad ? 0 : clamp(0.16 + f * 1.1 + camp, 0.05, 1);
      let k;
      if (y < 2.9) k = rng() < 0.5 ? 'palm' : null;
      else if (rng() > den) k = null;
      else if (y > 27 || camp) k = rng.pick(['pineA', 'pineB', 'pineA']);
      else k = f > 0.35 && n(x * 0.004, z * 0.004 + 40) > 0.25 ? rng.pick(['pineA', 'pineB']) : rng.pick(['oakA', 'oakB', 'oakC', 'oakA', 'oakC', rng() < 0.06 ? 'twist' : 'oakB']);
      if (!k || !ok(x, z, 3.2) || !free(x, z, k === 'palm' ? 4 : 2.4)) continue;
      this.put(k, x, z, rng.range(0.85, 1.3), rng); mark(x, z, 2); c++;
    }
    for (let i = 0, c = 0; i < 6000 && c < 620; i++) {
      const x = rng.range(-460, 460), z = rng.range(-460, 460), y = L.heightAt(x, z), rock = rng() < 0.34;
      if (y < (rock ? -0.6 : 2.6) || !ok(x, z, 1.8) || !free(x, z, 1.2)) continue;
      if (!rock && L.normalAt(x, z).y < 0.8) continue;
      this.put(rock ? rng.pick(['rock1', 'rock2', 'rock3']) : 'bush', x, z, rock ? rng.range(0.6, 1.9) : rng.range(0.8, 1.35), rng); mark(x, z, 1.4); c++;
    }
    for (let i = 0, c = 0; i < 9000 && c < 4200; i++) {
      const x = rng.range(-440, 440), z = rng.range(-440, 440), y = L.heightAt(x, z);
      if (y < 2.9 || y > 30 || !ok(x, z, 0.8)) continue;
      const f = n(x * 0.03, z * 0.03 + 9), k = f > 0.35 ? rng.pick(['flowerA', 'flowerB', 'flowerA']) : rng.pick(['fern', 'plant', 'clover', 'grassTall', 'grassTall', 'mushroom']);
      for (let q = 0; q < 3; q++) this.put(k, x + rng.range(-1.6, 1.6), z + rng.range(-1.6, 1.6), rng.range(0.8, 1.4), rng), c++;
    }
    // small plants are looked up by square so only nearby ones cost anything
    this.grid = new Map();
    for (const o of this.small) { const k = Math.floor(o.x / 32) * 100 + Math.floor(o.z / 32); this.grid.has(k) || this.grid.set(k, []); this.grid.get(k).push(o); }
  }

  fell(o) { // a harvested tree topples, a rock crumbles
    this.world.remove(o.col);
    o.dead = true;
    if (o.mat === 'wood') this.falling.push({ o, t: 0, ax: Math.random() * 6.28 });
  }

  update(dt, cam) {
    const p = cam.position, fr = this.gfx.frustum, sf = this.gfx.sf, s = (this._s ||= new THREE.Sphere()), P = this.pools, far = 700;
    for (const k in P) for (const q of P[k]) q.begin();
    for (const o of this.list) {
      if (o.dead) continue;
      const dx = o.x - p.x, dz = o.z - p.z, d = dx * dx + dz * dz;
      if (d > far * far || (d > 40000 && o.rad < 3)) continue;
      s.center.set(o.x, o.y + o.cy, o.z); s.radius = o.rad;
      const q = P[o.k];
      if (fr.intersectsSphere(s)) q[d < 1500 ? 0 : 1].add(o.m, o.a, o.b);
      if (d < 9000 && sf.intersectsSphere(s)) q[2].add(o.m);
    }
    const gx = Math.floor(p.x / 32), gz = Math.floor(p.z / 32);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of this.grid.get((gx + a) * 100 + gz + b) || []) {
      s.center.set(o.x, o.y + 0.4, o.z); s.radius = 1;
      if ((o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 2000 && fr.intersectsSphere(s)) P[o.k][0].add(o.m, o.a, o.b);
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i], o = f.o, M = (this._m ||= new THREE.Matrix4()), R = (this._r ||= new THREE.Matrix4());
      f.t += dt;
      if (f.t > 2.1) { this.falling.splice(i, 1); continue; }
      const a = Math.min(1.5, f.t * f.t * 1.3), sc = f.t > 1.5 ? Math.max(0.01, 1 - (f.t - 1.5) / 0.6) : 1;
      M.makeTranslation(o.x, o.y, o.z).multiply(R.makeRotationAxis(new THREE.Vector3(Math.cos(f.ax), 0, Math.sin(f.ax)), a)).multiply(R.makeRotationY(o.rot)).multiply(R.makeScale(o.s * sc, o.s * sc, o.s * sc));
      P[o.k][0].add(M, o.a, o.b); P[o.k][2].add(M);
    }
    for (const k in P) for (const q of P[k]) q.end();
  }

  dispose() { for (const k in this.pools) for (const q of this.pools[k]) { q.mesh?.parent?.remove(q.mesh); q.twin?.parent?.remove(q.twin); q.geo.dispose(); } }
}
