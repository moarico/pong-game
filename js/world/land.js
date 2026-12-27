// Everything natural: ground, roads, sea, sky, grass, trees and rocks.
import * as THREE from 'three';
import { paintGround, ROADS } from './island.js';
import { A } from '../core/assets.js';
import { clamp, makeRng } from '../core/util.js';
import { material, depthMaterial, custom } from '../core/materials.js';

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
      varying vec3 vW; uniform sampler2D uHt; uniform sampler2D uNoise, uRF; uniform mat4 uRM; uniform float uSize, uRK;
      void main() { vec2 g = vW.xz / uSize + .5; float in_ = step(abs(g.x - .5), .499) * step(abs(g.y - .5), .499); vec2 ed = abs(g - .5); float dep = mix(14., -texture2D(uHt, g).r, in_ * smoothstep(.499, .42, max(ed.x, ed.y))); float d = length(vW - cameraPosition), k = 1. / (1. + d * .006);
        vec2 u = vW.xz; float t = uTime; vec2 n = (texture2D(uNoise, u * .021 + t * vec2(.011, .006)).rg + texture2D(uNoise, u * .053 - t * vec2(.014, .018)).ba + texture2D(uNoise, u * .13 + t * vec2(.03, -.02)).rg * .7 - 1.3) * .42 * k; vec3 N = normalize(vec3(n.x, 1., n.y));
        float fr0 = texture2D(uNoise, u * .19 + n * .5 + t * .02).r * texture2D(uNoise, u * .27 - t * .03).g; vec3 c = mix(vec3(.12, .46, .42), vec3(.015, .22, .29), smoothstep(.1, 3.2, dep)); c = mix(c, vec3(.006, .06, .13), smoothstep(3., 12., dep)); 
#if FX == 0
        c += vec3(.10, .22, .18) * smoothstep(.26, .42, fr0) * smoothstep(3.5, .4, dep) * k;
#endif
        vec3 V = normalize(cameraPosition - vW); float sh = sunShadowFast(vW, vec3(0., 1., 0.)); float fr = .03 + .97 * pow(max(1. - max(dot(N, V), 0.), 0.), 5.);
        c *= (vec3(.42, .56, .56) + uSunC * vec3(.15, .22, .30) * sh); vec3 R = reflect(-V, N); R.y = abs(R.y); 
        c += vec3(.02, .16, .13) * uSunC * sh * pow(max(dot(-V, normalize(uSun + N * .5)), 0.), 3.) * .10 * smoothstep(.2, 2., dep); // sun glowing through the swell
        vec3 mir = envAt(R, .12); if (uRK > 0.) { vec4 q = uRM * vec4(vW, 1.); vec2 r = q.xy / q.w + n * vec2(.10, .22) / (1. + d * .012); vec2 e = smoothstep(vec2(0.), vec2(.04), r) * smoothstep(vec2(1.), vec2(.96), r); mir = mix(mir, min(texture2D(uRF, clamp(r, .002, .998)).rgb, vec3(12.)), uRK * e.x * e.y); } c = mix(c, mir, fr); vec3 H = normalize(V + uSun); c += uSunC * sh * pow(max(dot(N, H), 0.), 260.) * 2.2;
        float w = texture2D(uNoise, u * .06 + t * .01).g; float foam = smoothstep(.55, .0, dep + (w - .5) * .7 + sin(t * .9 + w * 9.) * .12) + smoothstep(.10, .0, abs(dep - 1.1 - sin(t * .5 + w * 4.) * .45)) * smoothstep(.5, .62, w) * .5; c = mix(c, (uSkyC * .6 + uSunC * .25 * sh), clamp(foam * (.45 + .9 * texture2D(uNoise, u * .55 + t * .02).r), 0., 1.) * .8);
        
#if FX > 0
        float a = mix(smoothstep(-.02, .1, dep) * .46, .97, smoothstep(.1, 3.2, dep)); a = max(a, max(fr * smoothstep(-.02, .1, dep), foam * .7));
#else
        float a = mix(smoothstep(-.02, .1, dep) * .72, .97, smoothstep(.2, 4.5, dep));
#endif
        gl_FragColor = vec4(tone(haze(c, vW)), a); }`, this.U, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.sea = this.add(new THREE.Mesh(g, m), this.gfx.over);
    this.sea.frustumCulled = false;
    this.sea.renderOrder = -5;
    // the sea floor goes on past the edge of the map: without it, mist and sun rays take the open water there for sky
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2).translate(0, -15, 0), custom('void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', 'void main() { gl_FragColor = vec4(.01, .05, .09, 1.); }'))).frustumCulled = false;
    // asks the graphics card whether any water really shows, so hidden water costs no reflection
    let q = null, busy = false; this.seaSeen = true;
    this.sea.onBeforeRender = (r) => {
      const gl = r.getContext(); q ||= gl.createQuery();
      if (busy && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { this.seaSeen = !!gl.getQueryParameter(q, gl.QUERY_RESULT); busy = false; }
      this.asking = !busy; if (this.asking) gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, q);
    };
    this.sea.onAfterRender = (r) => { if (this.asking) { const gl = r.getContext(); gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); busy = true; this.asking = false; } };
  }

  makeSky() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
    const m = custom('varying vec3 vD; void main() { vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vec3 v = p.xyz / p.w; vD = transpose(mat3(viewMatrix)) * (v.z > 0. ? -v : v); gl_Position = vec4(position.xy, 1., 1.); }', `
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
      const q = this.add(new THREE.Mesh(g, mat(R))); q.frustumCulled = false; q.layers.set(1); q.blades = at; q.R = R; return q;
    };
    // each blade keeps at least a pixel of width far away, so the field stays soft instead of glittering
    const mat = (R) => custom(`attribute vec4 g, b; uniform sampler2D uHt, uGround, uSplat, uNoise; uniform float uSize; uniform vec3 uEye; varying vec3 vW, vC2; varying float vT;
      void main() { const float R = ${R}.; vec2 q = mod(g.xy - uEye.xz + R, 2. * R) - R + uEye.xz; vec2 u = q / uSize + .5; float den = texture2D(uSplat, u).a; float isle = step(98., uEye.y); if (isle > 0.) den = .9 * (1. - smoothstep(19., 21., length(q - vec2(6., 14.)))) * smoothstep(8.6, 9., length(q - vec2(6., 14.))) * (length(q - vec2(6., 14.)) > 17.6 ? 1. : smoothstep(1.4, 1.9, min(abs(q.x - 6.), abs(q.y - 14.)))); /* up on Skyhold (SKY in aura.js) */ float d = length(q - uEye.xz); float n1 = texture2D(uNoise, q * .017).r, n2 = texture2D(uNoise, q * .06).g; float s = step(g.w * .72 + .04, den) * (1. - smoothstep(R * .55, R, d)) * (.62 + g.w * .5) * mix(.72, 1.75, smoothstep(.36, .62, n1 * .6 + n2 * .4)); vec2 hu = (u * 512. + .5) / 513.;
        float y = mix(texture2D(uHt, hu).r, 100., isle); float c = cos(g.z), n = sin(g.z); vec3 p = position; p.xz *= .7 + s * .5; p.xz += b.xy * (1. + d * .13); p.xz = mat2(c, n, -n, c) * p.xz; p.y *= s; vT = b.z; float gust = texture2D(uNoise, q * .012 + uTime * vec2(.035, .02)).b - .4; float w = gust * 1.4 + sin(uTime * 2.6 + q.x * .8 + b.w * 6.) * .10; p.xz += vec2(.16, .10) * w * vT * vT * s;
        vec3 gr = mix(texture2D(uGround, u).rgb, vec3(.13, .21, .04), isle); float dry = smoothstep(.72, 1.1, b.w + (n2 - .45) * .8); p.y *= smoothstep(.5, 2.2, length(vec3(q.x, y + .3, q.y) - uEye)); vC2 = mix(gr * vec3(.94, 1.04, .78), gr * vec3(1.75, 1.36, .95), dry) * (.85 + .55 * g.w); vW = vec3(q.x, y - .02, q.y) + p; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); if (s < .02) gl_Position = vec4(2., 2., 2., 1.); }`, `
      varying vec3 vW, vC2; varying float vT; void main() { float sh = sunShadowFast(vW, vec3(0., 1., 0.)); vec3 V = normalize(vW - cameraPosition); float back = pow(max(dot(V, uSun), 0.), 3.); vec3 a = vC2 * mix(.34, 1.05, vT); vec3 c = a * (uSunC * sh * (.42 + .22 * vT + back * 1.15 * vT) + mix(uGndC, uSkyC, .75) * mix(.35, 1., vT)); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`, { ...this.U, uEye: { value: this.gfx.cam.position } }, { side: THREE.DoubleSide });
    this.grass = [layer(15000, 13, 9, 1, 0.92), layer(38000, 38, 5, 1.9, 1.05)];
  }

  // standing on Skyhold, the floating island (SKY in aura.js)
  onIsle(p) { return p.y > 98 && p.y < 125 && Math.hypot(p.x - 6, p.z - 14) < 34; }

  update(cam) {
    const p = cam.position;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(p.x - c.cx, p.z - c.cz) - 55) + Math.max(0, p.y - 60) * 0.5, l = d < 110 ? 0 : d < 300 ? 1 : 2;
      if (c.l !== l) { c.l = l; c.mesh.geometry = c.lod[l]; }
    }
    const on = this.grassOn !== false && (p.y - this.heightAt(p.x, p.z) < 60 || this.onIsle(p));
    for (const g of this.grass) g.visible = on;
    if (on) this.cullGrass(cam);
    this.gfx.wet = this.seaSeen && this.seesWater(cam);
  }

  // is there water in front of the camera? decides whether a reflection is worth drawing
  seesWater(cam) {
    const p = cam.position, e = cam.matrixWorld.elements, a = Math.atan2(-e[10], -e[8]), half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect);
    if (p.y > 110) return false;
    for (let i = -3; i <= 3; i++) { const t = a + (i / 3) * half, c = Math.cos(t), s = Math.sin(t); for (let d = 3; d < 260; d *= 1.35) if (this.heightAt(p.x + c * d, p.z + s * d) < -0.15) return true; }
    return false;
  }

  // sends only the tufts that stand on grass, in range and in front of the camera
  cullGrass(cam) {
    const px = cam.position.x, pz = cam.position.z, e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]), wide = l < 0.8, fx = -e[8] / (l || 1), fz = -e[10] / (l || 1), k = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 1.25 + 0.05, spl = this.paint.spl, S = Math.round(Math.sqrt(spl.length / 4)), q = S / (this.isl.H * 2), HH = this.isl.H;
    const isle = this.onIsle(cam.position);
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
      if (u < 0 || v < 0 || u >= S || v >= S || (!isle && spl[(v * S + u) * 4 + 3] < 8)) continue;
      out[n] = B[i]; out[n + 1] = B[i + 1]; out[n + 2] = B[i + 2]; out[n + 3] = B[i + 3];
      n += 4;
    }
    L.geometry.instanceCount = n / 4; Q.clearUpdateRanges(); Q.addUpdateRange(0, n); Q.needsUpdate = true;
    }
  }

  dispose() { for (const m of this.roots) { m.parent?.remove(m); m.geometry.dispose(); } }
}
