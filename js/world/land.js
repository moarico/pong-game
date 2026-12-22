// Everything natural: ground, roads, sea, sky, grass, trees and rocks.
import * as THREE from 'three';
import { A } from '../core/assets.js';
import { material, depthMaterial, custom, Pool } from '../core/gfx.js';
import { ROADS, PLACES, RIFT, paintGround, regionAt, coldAt } from './island.js';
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
    this.U = { uGround: { value: this.ground }, uSplat: { value: this.splat }, uSize: { value: isl.H * 2 }, uHt: { value: ht }, uTA: { value: A.tex.a }, uTN: { value: A.tex.n } };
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
      const pa = new THREE.BufferAttribute(p, 3), na = new THREE.BufferAttribute(nr, 4, true), CW = Q * S, cx = (ci + 0.5) * CW - H, cz = (cj + 0.5) * CW - H;
      const lod = idx.map((ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (top + low) / 2, cz), CW * 0.72 + (top - low) / 2); return g; });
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
      varying vec3 vW; uniform sampler2D uHt; uniform sampler2D uNoise; uniform float uSize;
      void main() { vec2 g = vW.xz / uSize + .5; float in_ = step(abs(g.x - .5), .499) * step(abs(g.y - .5), .499); float dep = mix(14., -texture2D(uHt, g).r, in_); float d = length(vW - cameraPosition), k = 1. / (1. + d * .006);
        vec2 u = vW.xz; float t = uTime; vec2 n = (texture2D(uNoise, u * .021 + t * vec2(.011, .006)).rg + texture2D(uNoise, u * .053 - t * vec2(.014, .018)).ba + texture2D(uNoise, u * .13 + t * vec2(.03, -.02)).rg * .7 - 1.3) * .42 * k; vec3 N = normalize(vec3(n.x, 1., n.y));
        float fr0 = texture2D(uNoise, u * .19 + n * .5 + t * .02).r * texture2D(uNoise, u * .27 - t * .03).g; vec3 c = mix(vec3(.12, .46, .42), vec3(.015, .22, .29), smoothstep(.1, 3.2, dep)); c = mix(c, vec3(.006, .06, .13), smoothstep(3., 12., dep)); c += vec3(.10, .22, .18) * smoothstep(.26, .42, fr0) * smoothstep(3.5, .4, dep) * k; vec3 V = normalize(cameraPosition - vW); float sh = sunShadow(vW, vec3(0., 1., 0.)); float fr = .03 + .97 * pow(max(1. - max(dot(N, V), 0.), 0.), 5.);
        c *= (vec3(.42, .56, .56) + uSunC * vec3(.15, .22, .30) * sh); vec3 R = reflect(-V, N); R.y = abs(R.y); c = mix(c, envAt(R, .12), fr); vec3 H = normalize(V + uSun); c += uSunC * sh * pow(max(dot(N, H), 0.), 260.) * 2.2;
        float w = texture2D(uNoise, u * .06 + t * .01).g; float foam = smoothstep(.55, .0, dep + (w - .5) * .7 + sin(t * .9 + w * 9.) * .12) + smoothstep(.10, .0, abs(dep - 1.1 - sin(t * .5 + w * 4.) * .45)) * smoothstep(.5, .62, w) * .5; c = mix(c, (uSkyC * .6 + uSunC * .25 * sh), clamp(foam * (.45 + .9 * texture2D(uNoise, u * .55 + t * .02).r), 0., 1.) * .8);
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
      void main() { vec3 d = normalize(vD); vec3 c = skyAt(d); { float l = dot(c, vec3(.3, .59, .11)); vec3 blue = mix(uHazeC * .92, uZenC, smoothstep(0., .75, d.y)); c = mix(c * vec3(.90, .99, 1.10), blue, .42 * (1. - smoothstep(.75, 1.9, l)) + .38 * smoothstep(.16, .0, d.y)); } float s = max(dot(d, uSun), 0.); c += uSunC * (smoothstep(.99955, .9998, s) * 14. + pow(s, 900.) * 1.6 + pow(s, 40.) * .16 + pow(s, 8.) * .05);
        if (d.y > .05) { vec2 q = d.xz / (d.y + .42); float n = texture2D(uNoise, q * .035 + uTime * .0012).r, m = texture2D(uNoise, q * vec2(.9, .06) + uTime * .005).g, y = q.y * 1.3 - q.x * .5 + (n - .5) * 7.; float b = exp(-pow(fract(y * .42) * 2.6, 1.1)) * smoothstep(.0, .16, fract(y * .42)); c += mix(vec3(.05, .62, .55), vec3(.60, .10, .85), smoothstep(.40, .60, n)) * b * (.25 + m * 1.2) * smoothstep(.05, .30, d.y) * smoothstep(1., .4, d.y) * (1. - smoothstep(-.2, .7, dot(normalize(d.xz), normalize(uSun.xz)))) * .75; }
        c = mix(c, mix(skyTex(normalize(vec3(d.x, .035, d.z)), 5.5) * .9, uHazeC * .92, .55), smoothstep(.06, -.01, d.y));
        float cam = smoothstep(-6., 6., length(cameraPosition.xz - uStorm.xy) - uStorm.z) * uStorm.w; c = mix(c, vec3(.30, .12, .58) * (.6 + .6 * max(d.y, 0.)), cam * .85); gl_FragColor = vec4(tone(c), 1.); }`, this.U, { depthWrite: false, depthFunc: THREE.LessEqualDepth });
    const q = this.add(new THREE.Mesh(g, m));
    q.frustumCulled = false;
    q.renderOrder = 50;
  }

  makeGrass() {
    // two layers: a wide one with a few broad blades per tuft, and a thick carpet of fine blades around the camera
    const rng = makeRng(3), layer = (n, R, N, W, HH) => {
      const pos = [], uvs = [], ix = [];
      for (let b = 0; b < N; b++) { const a = (b / N) * 6.28 + rng() * 0.7, r = 0.02 + rng() * 0.27, x = Math.cos(a) * r, z = Math.sin(a) * r, t = a + 1.57 + rng() - 0.5, w = (0.0045 + rng() * 0.0045) * W, l = 0.05 + rng() * 0.20, H = (0.17 + rng() * 0.25) * HH, dx = Math.cos(t) * w, dz = Math.sin(t) * w, k = pos.length / 3, ox = Math.cos(a) * l, oz = Math.sin(a) * l, h = rng(), P = (sx, y, f, e) => { pos.push(x + ox * f, y, z + oz * f); uvs.push(dx * sx, dz * sx, e, h); };
        P(-1, 0, 0, 0); P(1, 0, 0, 0); P(-0.8, H * 0.6, 0.35, 0.6); P(0.8, H * 0.6, 0.35, 0.6); P(0, H, 1, 1); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('b', new THREE.Float32BufferAttribute(uvs, 4)); g.setIndex(ix); g.setAttribute('g', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); 
      const at = new Float32Array(n * 4); for (let i = 0; i < n; i++) at.set([rng() * 2 * R, rng() * 2 * R, rng() * 6.283, rng()], i * 4);
      const q = this.add(new THREE.Mesh(g, mat(R))); q.frustumCulled = false; q.blades = at; q.R = R; return q;
    };
    // each blade keeps at least a pixel of width far away, so the field stays soft instead of glittering
    const mat = (R) => custom(`attribute vec4 g, b; uniform sampler2D uHt, uGround, uSplat, uNoise; uniform float uSize; uniform vec3 uEye; varying vec3 vW, vC2; varying float vT;
      void main() { const float R = ${R}.; vec2 q = mod(g.xy - uEye.xz + R, 2. * R) - R + uEye.xz; vec2 u = q / uSize + .5; float den = texture2D(uSplat, u).a; float d = length(q - uEye.xz); float n1 = texture2D(uNoise, q * .017).r, n2 = texture2D(uNoise, q * .06).g; float s = step(g.w * .72 + .04, den) * (1. - smoothstep(R * .55, R, d)) * (.62 + g.w * .5) * mix(.72, 1.75, smoothstep(.36, .62, n1 * .6 + n2 * .4)); vec2 hu = (u * 512. + .5) / 513.;
        float y = texture2D(uHt, hu).r; float c = cos(g.z), n = sin(g.z); vec3 p = position; p.xz *= .7 + s * .5; p.xz += b.xy * (1. + d * .13); p.xz = mat2(c, n, -n, c) * p.xz; p.y *= s; vT = b.z; float gust = texture2D(uNoise, q * .012 + uTime * vec2(.035, .02)).b - .4; float w = gust * 1.4 + sin(uTime * 2.6 + q.x * .8 + b.w * 6.) * .10; p.xz += vec2(.16, .10) * w * vT * vT * s;
        vec3 gr = texture2D(uGround, u).rgb; float dry = smoothstep(.72, 1.1, b.w + (n2 - .45) * .8); vC2 = mix(gr * vec3(.94, 1.04, .78), gr * vec3(1.75, 1.36, .95), dry) * (.85 + .55 * g.w); vW = vec3(q.x, y - .02, q.y) + p; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); if (s < .02) gl_Position = vec4(2., 2., 2., 1.); }`, `
      varying vec3 vW, vC2; varying float vT; void main() { float sh = sunShadow(vW, vec3(0., 1., 0.)); vec3 V = normalize(vW - cameraPosition); float back = pow(max(dot(V, uSun), 0.), 3.); vec3 a = vC2 * mix(.34, 1.05, vT); vec3 c = a * (uSunC * sh * (.42 + .22 * vT + back * 1.15 * vT) + mix(uGndC, uSkyC, .75) * mix(.35, 1., vT)); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`, { ...this.U, uEye: { value: this.gfx.cam.position } }, { side: THREE.DoubleSide });
    this.grass = [layer(15000, 13, 9, 1, 0.92), layer(38000, 38, 5, 1.9, 1.05)];
  }

  update(cam) {
    const p = cam.position;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(p.x - c.cx, p.z - c.cz) - 55) + Math.max(0, p.y - 60) * 0.5, l = d < 110 ? 0 : d < 300 ? 1 : 2;
      if (c.l !== l) { c.l = l; c.mesh.geometry = c.lod[l]; }
    }
    const on = this.grassOn !== false && p.y - this.heightAt(p.x, p.z) < 60;
    for (const g of this.grass) g.visible = on;
    if (on) this.cullGrass(cam);
  }

  // sends only the tufts that stand on grass, in range and in front of the camera
  cullGrass(cam) {
    const px = cam.position.x, pz = cam.position.z, e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]), wide = l < 0.8, fx = -e[8] / (l || 1), fz = -e[10] / (l || 1), k = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 1.25 + 0.05, spl = this.paint.spl, S = Math.round(Math.sqrt(spl.length / 4)), q = S / (this.isl.H * 2), HH = this.isl.H;
    for (const L of this.grass) {
    const B = L.blades, Q = L.geometry.attributes.g, out = Q.array, R = L.R, D = R * 2; let n = 0;
    for (let i = 0; i < B.length; i += 4) {
      let x = (B[i] - px + R) % D, z = (B[i + 1] - pz + R) % D;
      if (x < 0) x += D;
      if (z < 0) z += D;
      x -= R; z -= R;
      if (x * x + z * z > R * R) continue;
      if (!wide) { const f = x * fx + z * fz, s = Math.abs(x * fz - z * fx); if (s > (f + 2.5) * k + 1) continue; }
      const u = ((x + px + HH) * q) | 0, v = ((z + pz + HH) * q) | 0;
      if (u < 0 || v < 0 || u >= S || v >= S || spl[(v * S + u) * 4 + 3] < 8) continue;
      out[n] = B[i]; out[n + 1] = B[i + 1]; out[n + 2] = B[i + 2]; out[n + 3] = B[i + 3];
      n += 4;
    }
    L.geometry.instanceCount = n / 4; Q.clearUpdateRanges(); Q.addUpdateRange(0, n); Q.needsUpdate = true;
    }
  }

  dispose() { for (const m of this.roots) { m.parent?.remove(m); m.geometry.dispose(); } }
}

// ---------- trees, bushes and rocks ----------
export const KIND = {
  oakA: { r: 0.34, hp: 150, m: 'wood', H: 6 }, oakB: { r: 0.62, hp: 190, m: 'wood', H: 4 }, oakC: { r: 0.6, hp: 190, m: 'wood', H: 4 }, pineA: { r: 0.32, hp: 150, m: 'wood', H: 12 }, pineB: { r: 0.34, hp: 150, m: 'wood', H: 9 }, dead: { r: 0.3, hp: 100, m: 'wood', H: 9 }, palm: { r: 0.24, hp: 120, m: 'wood', H: 7 },
  bush: { r: 0 }, rock1: { r: 1.15, hp: 220, m: 'stone', H: 1.3 }, rock2: { r: 0.95, hp: 220, m: 'stone', H: 1.1 }, rock3: { r: 0.85, hp: 220, m: 'stone', H: 1.3 }, fern: { small: 1 }, plant: { small: 1 }, flowerA: { small: 1 }, flowerB: { small: 1 }, nettle: { small: 1 }, grassTall: { small: 1 },
};
const SUM = [[1.05, 1.02, 0.85], [0.92, 1, 0.9], [1.18, 1.08, 0.78], [1, 1, 1]], FIR = [[0.9, 0.96, 0.92], [1, 1, 0.9], [1.05, 1.02, 0.82]], AUT = [[1.9, 1.15, 0.45], [2.1, 0.92, 0.38], [1.75, 1.3, 0.5]];
const PINK = [[3.3, 1.12, 4.3], [3.7, 1.35, 4.9], [2.9, 0.92, 3.6]], ODD = [[1.5, 0.62, 5.2], [0.8, 1.0, 5.6], [2.2, 0.55, 4.6]];
const LEAF = { oakA: SUM, oakB: SUM, oakC: SUM, pineA: FIR, pineB: FIR, dead: FIR, bush: SUM };

export class Nature {
  constructor(gfx, land, world, avoid, trees) {
    this.gfx = gfx;
    this.land = land;
    this.world = world;
    this.list = [];
    this.small = [];
    const U = { uTR: { value: A.tex.nature } };
    const mat = material('nature', { TINT: 1, WIND: '.10' }, U, { side: THREE.DoubleSide, alphaToCoverage: true }), dep = depthMaterial('nature', { WIND: '.10' }, U, { side: THREE.DoubleSide });
    this.mat = mat;
    this.dep = dep;
    this.pools = {};
    for (const k in KIND) this.pools[k] = KIND[k].small ? [new Pool(gfx, A.geo[`${k}_0`], mat, null, 64, { tint: true })] : [new Pool(gfx, A.geo[`${k}_0`], mat, null, 32, { tint: true }), new Pool(gfx, A.geo[`${k}_1`], mat, null, 64, { tint: true }), new Pool(gfx, A.geo[`${k}_1`], null, dep, 64, {}), new Pool(gfx, A.geo[`${k}_2`] || A.geo[`${k}_1`], mat, null, 128, { tint: true })];
    this.scatter(avoid, trees);
    this.falling = [];
  }

  put(k, x, z, s, rng, y) {
    const K = KIND[k], rot = rng() * 6.283, o = { k, x, y: y ?? this.land.heightAt(x, z) - 0.05, z, s, rot, m: null, rad: K.small ? 1 : k.startsWith('rock') || k === 'bush' ? 2.2 * s : 7.5 * s, cy: K.small ? 0.4 : k.startsWith('rock') || k === 'bush' ? 0.8 : 5.5 * s };
    o.m = new THREE.Matrix4().makeRotationY(rot).scale(new THREE.Vector3(s, s, s)).setPosition(x, o.y, z).elements.slice();
    const Q = regionAt(x, z), broad = k.startsWith('oak') || k === 'bush', lf = LEAF[k] ? rng.pick(broad && rng() < Q.rift ? ODD : broad && rng() < Q.cherry * 0.8 ? PINK : broad && rng() < 0.05 + Q.autumn * 0.85 ? AUT : LEAF[k]) : k === 'grassTall' && Q.rift > 0.3 ? [1.4, 0.8, 4.4] : [1, 1, 1], v = 0.86 + rng() * 0.28;
    o.a = [lf[0] * v, lf[1] * v, lf[2] * v, 1];
    const snow = o.y > 21 && coldAt(x, z) > 0.5, red = Q.desert > 0.5;
    if (snow) o.a = [1.9 * v, 2.1 * v, 2.5 * v, 1];
    o.b = k.startsWith('rock') ? (snow ? [1.7, 1.8, 2, 1] : red ? [1.55 * v, 0.88 * v, 0.62 * v, 1] : [0.80 * v, 0.80 * v, 0.80 * v, 1]) : [v, v, v, 1];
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
    for (let i = 0, c = 0; i < 16000 && c < 940; i++) {
      const x = rng.range(-325, 325), z = rng.range(-325, 325), y = L.heightAt(x, z);
      if (y < 1.0 || L.normalAt(x, z).y < 0.82) continue;
      const pad = PLACES.some((p) => Math.abs(x - p.x) < p.hx && Math.abs(z - p.z) < p.hz), f = fbm(n, x * 0.011, z * 0.011, 2), Q = regionAt(x, z), camp = Q.pine > 0.4 ? 0.75 : 0, den = pad ? 0 : clamp(0.30 + f * 1.3 + camp + Q.cherry * 0.35 + Q.autumn * 0.25 - Q.desert * 0.8, Q.desert > 0.5 ? 0.05 : 0.10, 1);
      if (Q.rift > 0.5 && Math.hypot(x - RIFT.x, z - RIFT.z) < RIFT.r + 3) continue;
      let k;
      if (y < 2.9) k = rng() < 0.5 ? 'palm' : null;
      else if (rng() > den) k = null;
      else if (Q.desert > 0.5) k = rng() < 0.6 ? 'dead' : 'bush';
      else if (y > 27 || camp || Q.cold > 0.4) k = rng.pick(['pineA', 'pineB', 'pineA', 'pineB', 'dead']);
      else if (Q.cherry > 0.4) k = rng.pick(['oakB', 'oakC', 'oakC']);
      else k = f > 0.35 && n(x * 0.004, z * 0.004 + 40) > 0.25 ? rng.pick(['pineA', 'pineB']) : rng.pick(['oakA', 'oakB', 'oakC', 'oakC', 'oakC', 'oakA', 'pineB']);
      if (!k || !ok(x, z, 3.2) || !free(x, z, k === 'palm' ? 4 : 2.4)) continue;
      this.put(k, x, z, rng.range(0.85, 1.3), rng); mark(x, z, 2); c++;
    }
    for (let i = 0, c = 0; i < 6000 && c < 420; i++) {
      const x = rng.range(-325, 325), z = rng.range(-325, 325), y = L.heightAt(x, z), rock = rng() < 0.34;
      if (y < (rock ? -0.6 : 2.6) || !ok(x, z, 1.8) || !free(x, z, 1.2)) continue;
      if (!rock && L.normalAt(x, z).y < 0.8) continue;
      this.put(rock ? rng.pick(['rock1', 'rock2', 'rock3']) : 'bush', x, z, rock ? rng.range(0.5, 1.9) : rng.range(0.7, 1.25), rng); mark(x, z, 1.4); c++;
    }
    for (let i = 0, c = 0; i < 9000 && c < 4600; i++) {
      const x = rng.range(-315, 315), z = rng.range(-315, 315), y = L.heightAt(x, z);
      if (y < 2.9 || y > 30 || !ok(x, z, 0.8)) continue;
      const f = n(x * 0.03, z * 0.03 + 9), k = f > 0.35 ? rng.pick(['flowerA', 'flowerB', 'flowerA']) : rng.pick(['fern', 'plant', 'nettle', 'grassTall', 'grassTall', 'grassTall']);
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
      if (fr.intersectsSphere(s)) q[d < 900 ? 0 : d < 7500 ? 1 : 3].add(o.m, o.a, o.b);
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
