// The whole look of the game: one lighting model shared by every material, two shadow maps (a sharp one that follows
// the camera and a coarse one of the whole island), sky, haze, bloom and colour grading.
import * as THREE from 'three';
import { V3, gfxState, pool, G } from './materials.js';

const FSV = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const quad = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  return g;
};

function pass(frag, uniforms, extra = {}) {
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: FSV, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + frag, depthTest: false, depthWrite: false, ...extra });
  const s = new THREE.Scene(), q = new THREE.Mesh(quad(), m);
  q.frustumCulled = false;
  s.add(q);
  return { s, m, u: m.uniforms };
}

const TONE = `vec3 tone(vec3 x) { x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); float l = dot(x, vec3(.3, .59, .11)); x = clamp(mix(vec3(l), x, 1.04), 0., 1.); return mix(x * 12.92, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x)); }`;

export class Gfx {
  constructor(canvas, quality = 2) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', depth: true });
    r.autoClear = false;
    r.info.autoReset = false;
    r.setPixelRatio(1);
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.shadow = new THREE.Scene(); // depth twins that move or stream near the camera
    this.shadow.matrixWorldAutoUpdate = false;
    this.over = new THREE.Scene(); // transparent things, drawn after the opaque scene
    this.over.matrixWorldAutoUpdate = false;
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.08, 2400);
    this.scale = 1; // share of the pixel budget in use; follows the frame time
    this.quality = quality;
    this.nearRange = 46;
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
    this.black = new THREE.Vector4(0, 0, 0, 0);
    this.makeShadow();
    this.post = pass(`uniform sampler2D tS, tB; uniform float uBloom, uVig, uHurt, uStormy, uFlash, uScope; uniform sampler2D tO; uniform vec2 uAsp; uniform vec3 uRay; ${TONE}
      void main() { vec3 c = min(max(texture2D(tS, vUv).rgb, vec3(0.)), vec3(40.)); vec2 o = texture2D(tO, vUv).rg; c *= mix(vec3(.16, .13, .12), vec3(1.), o.r); c += min(max(texture2D(tB, vUv).rgb, vec3(0.)), vec3(12.)) * uBloom + uRay * o.g; vec2 d = vUv - .5; float r = dot(d, d);
        if (uScope > 0.) { float q = length(d * uAsp); c *= 1. - smoothstep(.435, .445, q) * uScope; c *= mix(1., 1. - smoothstep(.30, .44, q) * .5, uScope); }
        c *= .62 * (1. - r * uVig); c = tone(c); c = mix(c, c * c * (3. - 2. * c), .34); float l = dot(c, vec3(.3, .59, .11)); c = max(mix(vec3(l), c, 1.10), vec3(0.)); c += mix(vec3(-.012, .002, .020), vec3(.018, .004, -.020), smoothstep(.1, .75, l)) * (1. - l * .5); c = mix(c, vec3(.75, .04, .03), uHurt * smoothstep(.10, .48, r)); c = mix(c, vec3(.36, .12, .62), uStormy * (.10 + .55 * smoothstep(.08, .5, r))); c += uFlash; gl_FragColor = vec4(c, 1.); }`,
    { tS: { value: null }, tB: { value: null }, tO: { value: null }, uRay: { value: new V3() }, uBloom: { value: 0.34 }, uVig: { value: 0.62 }, uHurt: { value: 0 }, uStormy: { value: 0 }, uFlash: { value: 0 }, uScope: { value: 0 }, uAsp: { value: new THREE.Vector2(1, 1) } });
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 T(vec2 u) { return min(max(texture2D(t, u).rgb, vec3(0.)), vec3(12.)); } void main() { vec3 c = T(vUv) * 4. + T(vUv + px * vec2(-1., -1.)) + T(vUv + px * vec2(1., -1.)) + T(vUv + px * vec2(-1., 1.)) + T(vUv + px); c *= .125; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(3.2, 9., l); } gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = pass(`uniform sampler2D t; uniform vec2 px; void main() { vec3 c = texture2D(t, vUv + px * vec2(-1., 0.)).rgb + texture2D(t, vUv + px * vec2(1., 0.)).rgb + texture2D(t, vUv + px * vec2(0., -1.)).rgb + texture2D(t, vUv + px * vec2(0., 1.)).rgb; c += (texture2D(t, vUv + px * vec2(-.7, -.7)).rgb + texture2D(t, vUv + px * vec2(.7, -.7)).rgb + texture2D(t, vUv + px * vec2(-.7, .7)).rgb + texture2D(t, vUv + px * .7).rgb) * 2.; gl_FragColor = vec4(c / 12. * .8, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    // contact shadows (red) and sun shafts (green), worked out from the depth picture at half size
    const DEP = `uniform sampler2D tD; uniform vec4 uP; uniform vec2 px; uniform vec2 uR; ivec2 px2(vec2 u) { return clamp(ivec2(floor(u * uR)), ivec2(0), ivec2(uR) - 1); } float vz(vec2 u) { float d = texelFetch(tD, px2(u), 0).r; return uP.z / max(uP.w - d, 1e-7); } vec3 vp(vec2 u) { ivec2 q = px2(u); float z = uP.z / max(uP.w - texelFetch(tD, q, 0).r, 1e-7); u = (vec2(q) + .5) / uR; return vec3((u * 2. - 1.) * uP.xy * z, z); }`;
    this.ssao = pass(`${DEP} uniform vec3 uS;
      void main() { vec2 C = (floor(gl_FragCoord.xy) * 2. + .5) / uR; float raw = texelFetch(tD, px2(C), 0).r; float r1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); float ao = 1.;
        if (raw < 1.) { vec3 p = vp(C); if (p.z < 140.) { vec3 a = vp(C + vec2(px.x, 0.)) - p, b = p - vp(C - vec2(px.x, 0.)), c = vp(C + vec2(0., px.y)) - p, d = p - vp(C - vec2(0., px.y)); vec3 dx = abs(a.z) < abs(b.z) ? a : b, dy = abs(c.z) < abs(d.z) ? c : d; vec3 n = cross(dy, dx); n /= max(length(n), 1e-9); float R = .35 + p.z * .022, s = 0.; float rs = clamp(R / (p.z * uP.y * 2.), .004, .16);
          for (int i = 0; i < 9; i++) { float f = (float(i) + r1) / 9., t = f * 15.08 + r1 * 6.283; vec2 o = vec2(cos(t), sin(t)) * rs * (f * .9 + .1); o.x *= uP.y / uP.x; vec3 q = vp(C + o) - p; float l = dot(q, q); s += max(dot(q, n) - .012 * p.z * .3 - .01, 0.) / (sqrt(max(l, 0.)) + .02) * smoothstep(R * R * 2.2, 0., l); }
          ao = mix(clamp(1. - s * .27, 0., 1.), 1., smoothstep(70., 140., p.z)); ao *= ao; } }
        float ry = 0.; if (uS.z > 0.) { vec2 st = (uS.xy - vUv) * .72 / 20.; vec2 u = vUv + st * r1; for (int i = 0; i < 20; i++) { ry += step(.99999, texture2D(tD, u).r) * (1. - float(i) / 26.); u += st; } vec2 q = (vUv - uS.xy) * vec2(uP.x / uP.y, 1.); ry *= uS.z / 13. * exp(-dot(q, q) * 1.5); }
        gl_FragColor = vec4(ao, ry, 0., 1.); }`, { tD: { value: null }, uP: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2() }, uS: { value: new V3() } });
    this.soft = pass(`${DEP} uniform sampler2D t; void main() { vec2 h = px * .25; float z = vz(vUv - h), w = 0.; vec2 s = vec2(0.); for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) { vec2 u = vUv + vec2(float(i), float(j)) * px; float q = exp(-abs(vz(u - h) - z) * 14. / (z * .3 + 1.)) + .002; s += texture2D(t, u).rg * q; w += q; } gl_FragColor = vec4(s / w, 0., 1.); }`, { tD: { value: null }, uP: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2() }, t: { value: null } });
    this.copy = pass(`uniform sampler2D tS; void main() { gl_FragColor = texture2D(tS, vUv); }`, { tS: { value: null } });
    this.frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
    this.sf = new THREE.Frustum();
    this.setQuality(quality);
  }

  setQuality(q) {
    this.quality = q; // 0 low, 1 medium, 2 high
    this.budget = [0.95e6, 1.7e6, 2.6e6][q];
    this.samples = q > 0 ? 4 : 0;
    const direct = q === 0;
    if (gfxState.direct !== direct) {
      gfxState.direct = direct;
      for (const m of pool) {
        if (direct) m.defines.DIRECT = 1;
        else delete m.defines.DIRECT;
        m.needsUpdate = true;
      }
    }
    this.rt?.dispose();
    this.rt = null;
    this.w = 0;
  }

  makeShadow() {
    const mk = (n) => {
      const rt = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
      rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
      rt.depthTexture.format = THREE.DepthFormat;
      rt.depthTexture.compareFunction = THREE.LessEqualCompare;
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
      return rt;
    };
    this.snear = mk(2048);
    this.sfar = mk(4096);
    G.uSN.value = this.snear.depthTexture;
    G.uSS.value = this.sfar.depthTexture;
    G.uShP.value.set(1 / 2048, 1 / 4096, 1, 1);
  }

  resize() {
    const cw = Math.max(2, this.canvas.clientWidth), ch = Math.max(2, this.canvas.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const full = cw * ch * dpr * dpr, want = Math.min(full, this.budget) * this.scale * this.scale, k = Math.sqrt(want / full) * dpr;
    const w = Math.max(320, Math.round((cw * k) / 8) * 8), h = Math.max(180, Math.round((w * ch) / cw / 8) * 8);
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.rt?.dispose();
    this.bl?.forEach((b) => b.dispose());
    this.ao?.forEach((b) => b.dispose());
    if (!gfxState.direct) {
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: this.samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      const dt = this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      dt.minFilter = dt.magFilter = THREE.NearestFilter;
      this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
      this.bl = [];
      for (let i = 0, a = w >> 2, b = h >> 2; i < 4; i++, a >>= 1, b >>= 1) this.bl.push(new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
    }
    this.post.u.uAsp.value.set(w / h, 1);
  }

  // Points the sharp shadow map at the area in front of the camera, snapped to its own texels so edges do not crawl.
  aimShadow(focus) {
    const o = this.ortho, R = this.nearRange, d = G.uSun.value;
    o.left = o.bottom = -R;
    o.right = o.top = R;
    o.near = 1;
    o.far = 340;
    o.position.copy(focus).addScaledVector(d, 170);
    o.up.set(0, 1, 0);
    o.lookAt(focus);
    o.updateMatrixWorld();
    o.updateProjectionMatrix();
    const m = this._m.multiplyMatrices(o.projectionMatrix, o.matrixWorldInverse), t = 2 / 2048;
    const v = new V3(0, 0, 0).applyMatrix4(m), sx = Math.round(v.x / t) * t - v.x, sy = Math.round(v.y / t) * t - v.y;
    o.projectionMatrix.elements[12] += sx;
    o.projectionMatrix.elements[13] += sy;
    o.projectionMatrixInverse.copy(o.projectionMatrix).invert();
    G.uMN.value.multiplyMatrices(o.projectionMatrix, o.matrixWorldInverse);
    this.sf.setFromProjectionMatrix(G.uMN.value);
  }

  // One-off shadow of the whole island for everything beyond the sharp map.
  bakeFar(scene, half) {
    const o = new THREE.OrthographicCamera(-half, half, half, -half, 1, half * 4), d = G.uSun.value;
    o.position.copy(d).multiplyScalar(half * 2);
    o.lookAt(0, 0, 0);
    o.updateMatrixWorld();
    o.updateProjectionMatrix();
    G.uMS.value.multiplyMatrices(o.projectionMatrix, o.matrixWorldInverse);
    this.r.setRenderTarget(this.sfar);
    this.r.clear();
    this.r.render(scene, o);
    this.r.setRenderTarget(null);
  }

  updateFrustum() {
    this.cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this._m.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
  }

  // builds every shader up front, so nothing stalls the first time it appears
  warm() {
    const r = this.r;
    r.setRenderTarget(this.snear); r.compile(this.shadow, this.ortho);
    r.setRenderTarget(gfxState.direct ? null : this.rt); r.compile(this.scene, this.cam); r.compile(this.over, this.cam);
    r.setRenderTarget(null);
  }

  render({ shadow = true } = {}) {
    const r = this.r;
    r.info.reset();
    if (shadow) {
      r.setRenderTarget(this.snear);
      r.clear();
      r.render(this.shadow, this.ortho);
    }
    r.setRenderTarget(gfxState.direct ? null : this.rt);
    r.clear();
    r.render(this.scene, this.cam);
    r.render(this.over, this.cam);
    if (gfxState.direct) return;
    let src = this.rt;
    this.bl.forEach((b, i) => {
      this.down.u.t.value = src.texture;
      this.down.u.px.value.set(1 / src.width, 1 / src.height);
      this.down.u.first.value = i === 0 ? 1 : 0;
      r.setRenderTarget(b);
      r.render(this.down.s, this.ortho);
      src = b;
    });
    for (let i = this.bl.length - 1; i > 0; i--) {
      this.up.u.t.value = this.bl[i].texture;
      this.up.u.px.value.set(1.2 / this.bl[i].width, 1.2 / this.bl[i].height);
      r.setRenderTarget(this.bl[i - 1]);
      r.render(this.up.s, this.ortho);
    }
    this.occlude();
    this.post.u.tS.value = this.rt.texture;
    this.post.u.tB.value = this.bl[0].texture;
    r.setRenderTarget(null);
    r.render(this.post.s, this.ortho);
  }

  occlude() {
    const r = this.r, c = this.cam, n = c.near, f = c.far, ty = Math.tan((c.fov * Math.PI) / 360), A = this.ssao.u, B = this.soft.u, s = (this._sun ||= new V3()), d = G.uSun.value;
    // depth value -> distance, for the standard projection
    A.uP.value.set(ty * c.aspect, ty, (n * f) / (f - n), f / (f - n)); B.uP.value.copy(A.uP.value);
    A.tD.value = B.tD.value = this.rt.depthTexture;
    A.uR.value.set(this.w, this.h); B.uR.value.copy(A.uR.value); A.px.value.set(1 / this.w, 1 / this.h); B.px.value.set(2 / this.w, 2 / this.h);
    s.copy(c.position).addScaledVector(d, 1000).project(c);
    const e = c.matrixWorld.elements, face = -(e[8] * d.x + e[9] * d.y + e[10] * d.z);
    A.uS.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, Math.max(0, Math.min(1, (face - 0.35) * 2.2)));
    r.setRenderTarget(this.ao[0]); r.render(this.ssao.s, this.ortho);
    B.t.value = this.ao[0].texture;
    r.setRenderTarget(this.ao[1]); r.render(this.soft.s, this.ortho);
    this.post.u.tO.value = this.ao[1].texture;
    this.post.u.uRay.value.copy(G.uSunC.value).multiplyScalar(0.07);
  }

  // Keeps the frame rate up by trading resolution, never detail. Called once a frame with the real frame time.
  adapt(dt) {
    this.avg = this.avg === undefined ? dt : this.avg + (dt - this.avg) * 0.06;
    this.hold = (this.hold || 0) - dt;
    if (this.hold > 0 || dt > 0.25) return;
    if (this.avg > 1 / 50 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * (this.avg > 1 / 35 ? 0.84 : 0.92));
      this.hold = 0.9;
      this.lastDrop = performance.now();
    } else if (this.avg < 1 / 57 && this.scale < 1 && performance.now() - (this.lastDrop || 0) > 6000) {
      this.scale = Math.min(1, this.scale * 1.05);
      this.hold = 2.2;
    }
  }
}
