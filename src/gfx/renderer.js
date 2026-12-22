// Frame pipeline: shadows -> (wet floor reflection) -> HDR scene with MSAA -> bloom + sun
// shafts -> one final pass that tone maps and grades. Split screen renders each view into
// its own rectangle of the same target. The resolution adapts when frames get slow.
import * as THREE from 'three';
import { U } from './env.js';

export const LAYER = { MAIN: 0, SHADOW: 3, REFLECT: 4 };

export const QUALITY = {
  high: { msaa: 4, pixelRatio: 1.5, shadow: [2048, 1024], reflect: 0.5, shafts: true, bloomLevels: 6, minScale: 0.6 },
  medium: { msaa: 4, pixelRatio: 1, shadow: [2048, 1024], reflect: 0.4, shafts: true, bloomLevels: 6, minScale: 0.55 },
  low: { msaa: 0, pixelRatio: 1, shadow: [1024, 512], reflect: 0, shafts: false, bloomLevels: 4, minScale: 0.5 },
};

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const DOWN = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst, uThreshold;
vec3 s(vec2 o) { return min(texture2D(tSrc, vUv + o * uTexel).rgb, vec3(40.0)); }
float w(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * uFirst); }
void main() {
  vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0)), f = s(vec2(2, 0));
  vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2)), j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
  vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * w(g0), w1 = 0.125 * w(g1), w2 = 0.125 * w(g2), w3 = 0.125 * w(g3), w4 = 0.125 * w(g4);
  vec3 o = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
  if (uFirst > 0.5) {
    float br = max(o.r, max(o.g, o.b));
    float soft = clamp(br - uThreshold * 0.5, 0.0, uThreshold);
    soft = soft * soft / (2.0 * uThreshold + 1e-4);
    o *= max(soft, br - uThreshold) / max(br, 1e-4);
  }
  gl_FragColor = vec4(o, 1.0);
}`;

const UP = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uWeight;
void main() {
  vec4 d = uTexel.xyxy * vec4(1.0, 1.0, -1.0, 0.0);
  vec3 s = texture2D(tSrc, vUv - d.xy).rgb + texture2D(tSrc, vUv - d.wy).rgb * 2.0 + texture2D(tSrc, vUv - d.zy).rgb
    + texture2D(tSrc, vUv + d.zw).rgb * 2.0 + texture2D(tSrc, vUv).rgb * 4.0 + texture2D(tSrc, vUv + d.xw).rgb * 2.0
    + texture2D(tSrc, vUv + d.zy).rgb + texture2D(tSrc, vUv + d.wy).rgb * 2.0 + texture2D(tSrc, vUv + d.xy).rgb;
  gl_FragColor = vec4(s / 16.0 * uWeight, 1.0);
}`;

// light shafts: smear the bright sky around the sun outward from its screen position
const SHAFT = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec4 uRect[2]; uniform vec3 uSunUv[2]; uniform float uAspect;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 sum = vec3(0.0);
  for (int v = 0; v < 2; v++) {
    vec4 r = uRect[v];
    if (r.z <= 0.0 || vUv.x < r.x || vUv.y < r.y || vUv.x > r.x + r.z || vUv.y > r.y + r.w || uSunUv[v].z <= 0.0) continue;
    vec2 to = (uSunUv[v].xy - vUv);
    float len = length(to * vec2(uAspect, 1.0));
    vec2 stp = to * min(1.0, 0.75 / max(len, 1e-3)) / 22.0;
    vec2 p = vUv + stp * hash(gl_FragCoord.xy);
    float w = 1.0;
    for (int i = 0; i < 22; i++) {
      vec2 q = clamp(p, r.xy, r.xy + r.zw);
      float near = smoothstep(0.42, 0.0, length((uSunUv[v].xy - q) * vec2(uAspect, 1.0)));
      sum += min(texture2D(tSrc, q).rgb, vec3(6.0)) * near * w;
      p += stp; w *= 0.955;
    }
    sum *= uSunUv[v].z * smoothstep(1.15, 0.1, len);
  }
  gl_FragColor = vec4(sum / 22.0, 1.0);
}`;

const FINAL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene, tBloom, tShaft;
uniform vec2 uTexel;
uniform vec4 uRect[2];
uniform float uExposure, uBloom, uShaftAmt, uTime, uSharpen, uFade, uFxaa;
vec3 aces(vec3 v) {
  v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  v = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b);
  return clamp(v, 0.0, 1.0);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 src(vec2 uv) { return texture2D(tScene, uv).rgb; }
vec3 tl(vec3 c) { return c / (1.0 + luma(c)); }
vec3 fxaa(vec2 uv) {
  vec3 m = src(uv);
  float lm = luma(tl(m)), lNW = luma(tl(src(uv + uTexel * vec2(-1, -1)))), lNE = luma(tl(src(uv + uTexel * vec2(1, -1))));
  float lSW = luma(tl(src(uv + uTexel * vec2(-1, 1)))), lSE = luma(tl(src(uv + uTexel * vec2(1, 1))));
  float mn = min(lm, min(min(lNW, lNE), min(lSW, lSE))), mx = max(lm, max(max(lNW, lNE), max(lSW, lSE)));
  if (mx - mn < max(0.03, mx * 0.125)) return m;
  vec2 d = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float k = 1.0 / (min(abs(d.x), abs(d.y)) + max((lNW + lNE + lSW + lSE) * 0.03, 0.008));
  d = clamp(d * k, -6.0, 6.0) * uTexel;
  return 0.5 * (src(uv + d * -0.1667) + src(uv + d * 0.1667));
}
void main() {
  vec3 c = uFxaa > 0.5 ? fxaa(vUv) : src(vUv);
  if (uSharpen > 0.0) {
    vec3 n = src(vUv + vec2(uTexel.x, 0.0)) + src(vUv - vec2(uTexel.x, 0.0)) + src(vUv + vec2(0.0, uTexel.y)) + src(vUv - vec2(0.0, uTexel.y));
    vec3 sh = c + (c - n * 0.25) * uSharpen;
    c = clamp(sh, c * 0.6, c * 1.5);
  }
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c += texture2D(tShaft, vUv).rgb * uShaftAmt;
  vec2 local = vUv;
  for (int v = 0; v < 2; v++) {
    vec4 r = uRect[v];
    if (r.z > 0.0 && vUv.x >= r.x && vUv.y >= r.y && vUv.x <= r.x + r.z && vUv.y <= r.y + r.w) local = (vUv - r.xy) / r.zw;
  }
  vec2 q = local - 0.5;
  c *= mix(1.0, 0.72, smoothstep(0.18, 0.62, dot(q, q) * 1.35));
  c = aces(c * uExposure * 1.55);
  // grade: gentle S-curve, richer colour, warm lights against cool shadows
  float l = luma(c);
  c = mix(vec3(l), c, 0.97);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  c += vec3(0.012, 0.003, -0.012) * smoothstep(0.35, 0.95, l) + vec3(-0.006, 0.0, 0.01) * (1.0 - smoothstep(0.0, 0.35, l)) * smoothstep(0.0, 0.06, l); // black stays black
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(0.06711056, 0.00583715))));
  c += (n - 0.5) / 255.0 * 1.5;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _v = new THREE.Vector4();
const _q4 = new THREE.Vector4();
const _plane = new THREE.Plane();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export const SHADOW_UNIFORMS = {
  tShadow: { value: null },
  uShadowMat: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 },
};
export const REFLECT_UNIFORMS = {
  tReflect: { value: null },
  uReflectMat: { value: new THREE.Matrix4() },
  uReflectOn: { value: 0 },
};

export class GameRenderer {
  constructor(container, quality) {
    this.quality = quality;
    this.q = { ...(QUALITY[quality] || QUALITY.high) };
    this.container = container;
    const r = new THREE.WebGLRenderer({ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // the final pass writes display values itself
    r.autoClear = false;
    r.info.autoReset = false;
    container.appendChild(r.domElement);
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.overrideScene = null;
    this.views = [];
    this.exposure = 1;
    this.bloom = { strength: 1, radius: 1 }; // the cinematic softens this
    this.shaft = 1;
    this.fade = 1;
    this.scale = 1;
    this.perf = { t: 0, n: 0, slow: 0, sinceDrop: 0, retry: 14 };
    this.wantReflection = false;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.q.pixelRatio);

    this.quadCam = new THREE.Camera();
    this.quadScene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.downMat = pass(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThreshold: { value: 1.25 } });
    this.upMat = pass(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    const rects = [new THREE.Vector4(), new THREE.Vector4()];
    this.sunUv = [new THREE.Vector3(), new THREE.Vector3()];
    this.shaftMat = pass(SHAFT, { tSrc: { value: null }, uRect: { value: rects }, uSunUv: { value: this.sunUv }, uAspect: { value: 1 } });
    this.finalMat = pass(FINAL, {
      tScene: { value: null }, tBloom: { value: null }, tShaft: { value: null }, uTexel: { value: new THREE.Vector2() }, uRect: { value: rects },
      uExposure: { value: 1 }, uBloom: { value: 1 }, uShaftAmt: { value: 0 }, uTime: U.uTime, uSharpen: { value: 0 }, uFade: { value: 1 }, uFxaa: { value: this.q.msaa ? 0 : 1 },
    });
    this.rects = rects;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this.black.needsUpdate = true;

    this.initShadow();
    this.resize();
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
  }

  // ---------------------------------------------------------------- targets
  initShadow() {
    const [w, h] = this.q.shadow;
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    this.shadowRT = new THREE.WebGLRenderTarget(w, h, { depthTexture: depth, type: THREE.UnsignedByteType });
    this.shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
    this.shadowCam.layers.set(LAYER.SHADOW);
    this.shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    SHADOW_UNIFORMS.tShadow.value = depth;
    SHADOW_UNIFORMS.uShadowOn.value = 1;
  }

  resize() {
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h);
    this.allocate();
    this.updateCameras();
  }

  allocate() {
    const W = Math.max(2, Math.round(this.width * this.pixelRatio * this.scale)), H = Math.max(2, Math.round(this.height * this.pixelRatio * this.scale));
    if (this.sceneRT && this.sceneRT.width === W && this.sceneRT.height === H) return;
    this.freeTargets();
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.sceneRT = new THREE.WebGLRenderTarget(W, H, { ...opt, samples: this.q.msaa, depthBuffer: true });
    this.mips = [];
    let mw = W, mh = H;
    for (let i = 0; i < this.q.bloomLevels; i++) {
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { ...opt, depthBuffer: false }));
    }
    if (this.q.shafts) this.shaftRT = new THREE.WebGLRenderTarget(Math.max(2, W >> 2), Math.max(2, H >> 2), { ...opt, depthBuffer: false });
    if (this.q.reflect) this.reflectRT = new THREE.WebGLRenderTarget(Math.max(2, Math.round(W * this.q.reflect)), Math.max(2, Math.round(H * this.q.reflect)), { ...opt, depthBuffer: true });
  }

  freeTargets() {
    if (this.sceneRT) this.sceneRT.dispose();
    if (this.mips) for (const m of this.mips) m.dispose();
    if (this.shaftRT) this.shaftRT.dispose();
    if (this.reflectRT) this.reflectRT.dispose();
    this.shaftRT = this.reflectRT = null;
  }

  // views: [{camera, rect:[x, y, w, h], hfov}] with rect normalized, origin top-left
  setViews(views) {
    this.views = views;
    this.updateCameras();
  }

  updateCameras() {
    for (const v of this.views) {
      const aspect = (v.rect[2] * this.width) / Math.max(1, v.rect[3] * this.height);
      const hfov = THREE.MathUtils.degToRad(v.hfov || 100);
      let vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / aspect));
      vfov = THREE.MathUtils.clamp(vfov, v.minVfov || 36, v.maxVfov || 78);
      v.camera.fov = vfov;
      v.camera.aspect = aspect;
      v.camera.updateProjectionMatrix();
    }
  }

  setExposure(e) { this.exposure = e; }

  // ---------------------------------------------------------------- passes
  blit(mat, target, clear = false) {
    const r = this.renderer;
    this.quad.material = mat;
    r.setRenderTarget(target);
    if (clear) r.clear(true, false, false);
    r.render(this.quadScene, this.quadCam);
  }

  renderShadow() {
    const cam = this.shadowCam, r = this.renderer;
    const L = U.uLightDir.value;
    cam.up.set(0, 1, 0);
    cam.position.copy(L).multiplyScalar(180);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    // fit the pitch and the air above it
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const x of [-42, 42]) for (const z of [-60, 60]) for (const y of [0, 12]) {
      _p.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
      x0 = Math.min(x0, _p.x); x1 = Math.max(x1, _p.x); y0 = Math.min(y0, _p.y); y1 = Math.max(y1, _p.y);
    }
    cam.left = x0; cam.right = x1; cam.bottom = y0; cam.top = y1;
    cam.updateProjectionMatrix();
    SHADOW_UNIFORMS.uShadowMat.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    r.setRenderTarget(this.shadowRT);
    r.clear(true, true, false);
    this.scene.overrideMaterial = this.shadowMat;
    r.render(this.scene, cam);
    this.scene.overrideMaterial = null;
  }

  // mirror the camera in the floor (y = 0) and clip whatever is below it
  renderReflection(view) {
    const cam = view.camera;
    const m = view.mirror || (view.mirror = new THREE.PerspectiveCamera());
    m.fov = cam.fov; m.aspect = cam.aspect; m.near = cam.near; m.far = cam.far;
    cam.updateMatrixWorld();
    _p.setFromMatrixPosition(cam.matrixWorld);
    _n.set(0, 0, -1).applyQuaternion(cam.quaternion);
    m.position.set(_p.x, -_p.y, _p.z);
    m.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    m.up.y *= -1;
    m.lookAt(_p.x + _n.x, -(_p.y + _n.y), _p.z + _n.z);
    m.updateMatrixWorld();
    m.projectionMatrix.copy(cam.projectionMatrix);
    const mat = REFLECT_UNIFORMS.uReflectMat.value;
    mat.copy(BIAS).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // oblique near plane at the floor
    _plane.set(_n.set(0, 1, 0), -0.02).applyMatrix4(m.matrixWorldInverse);
    _v.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const e = m.projectionMatrix.elements;
    _q4.set((Math.sign(_v.x) + e[8]) / e[0], (Math.sign(_v.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _v.multiplyScalar(2 / _v.dot(_q4));
    e[2] = _v.x; e[6] = _v.y; e[10] = _v.z + 1; e[14] = _v.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    m.layers.set(LAYER.REFLECT);
    const r = this.renderer;
    r.setRenderTarget(this.reflectRT);
    r.clear(true, true, false);
    r.render(this.scene, m);
    REFLECT_UNIFORMS.tReflect.value = this.reflectRT.texture;
  }

  // Photograph the arena into a cube map: what cars, ball and glass mirror. `hide` lists
  // objects to leave out (anything that moves).
  captureEnv(uniforms, hide = []) {
    if (!this.envRT) {
      const size = this.quality === 'low' ? 128 : this.quality === 'high' ? 512 : 256;
      this.envRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      this.envCam = new THREE.CubeCamera(0.5, 7000, this.envRT);
      this.envCam.position.set(0, 3, 0);
      uniforms.uEnvLod.value = Math.log2(size) - 1;
    }
    const was = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    uniforms.uEnv.value = null;
    this.scene.updateMatrixWorld();
    this.renderShadow();
    this.envCam.update(this.renderer, this.scene);
    this.renderer.setRenderTarget(null);
    hide.forEach((o, i) => { o.visible = was[i]; });
    uniforms.uEnv.value = this.envRT.texture;
  }

  render() {
    const r = this.renderer;
    r.info.reset();
    r.setClearColor(0x000000, 1);
    const main = this.overrideScene || this.scene;
    const inWorld = !this.overrideScene;
    if (inWorld) {
      this.scene.updateMatrixWorld();
      this.renderShadow();
    }
    const doReflect = inWorld && this.wantReflection && this.reflectRT;
    REFLECT_UNIFORMS.uReflectOn.value = doReflect ? 1 : 0;

    const T = this.sceneRT;
    r.setRenderTarget(T);
    T.viewport.set(0, 0, T.width, T.height);
    T.scissorTest = false;
    r.setRenderTarget(T);
    r.clear(true, true, false);
    let shaftOn = 0;
    for (let i = 0; i < 2; i++) { this.rects[i].set(0, 0, 0, 0); this.sunUv[i].set(0, 0, 0); }
    this.views.forEach((v, i) => {
      const x = Math.round(v.rect[0] * T.width), w = Math.round(v.rect[2] * T.width);
      const h = Math.round(v.rect[3] * T.height), y = Math.round((1 - v.rect[1] - v.rect[3]) * T.height);
      if (doReflect) this.renderReflection(v);
      T.viewport.set(x, y, w, h);
      T.scissor.set(x, y, w, h);
      T.scissorTest = true;
      r.setRenderTarget(T);
      r.render(main, v.camera);
      if (i < 2) {
        this.rects[i].set(x / T.width, y / T.height, w / T.width, h / T.height);
        if (inWorld && this.q.shafts) {
          // where the sun is on screen (behind the camera = no shafts)
          _p.copy(U.uSunDir.value).multiplyScalar(1000).add(v.camera.position);
          _n.set(0, 0, -1).applyQuaternion(v.camera.quaternion);
          const facing = _n.dot(U.uSunDir.value);
          if (facing > 0.05) {
            _p.project(v.camera);
            const k = THREE.MathUtils.clamp(1 - (Math.max(Math.abs(_p.x), Math.abs(_p.y)) - 0.9) / 0.9, 0, 1) * Math.min(1, facing * 3);
            this.sunUv[i].set((x + (_p.x * 0.5 + 0.5) * w) / T.width, (y + (_p.y * 0.5 + 0.5) * h) / T.height, k);
            if (k > 0) shaftOn = 1;
          }
        }
      }
    });
    T.viewport.set(0, 0, T.width, T.height);
    T.scissorTest = false;

    // bloom: blur down, then add back up
    const d = this.downMat.uniforms, up = this.upMat.uniforms;
    let src = T;
    this.mips.forEach((m, i) => {
      d.tSrc.value = src.texture;
      d.uTexel.value.set(1 / src.width, 1 / src.height);
      d.uFirst.value = i === 0 ? 1 : 0;
      this.blit(this.downMat, m);
      src = m;
    });
    if (shaftOn && this.shaftRT) {
      this.shaftMat.uniforms.tSrc.value = this.mips[1].texture;
      this.shaftMat.uniforms.uAspect.value = T.width / T.height;
      this.blit(this.shaftMat, this.shaftRT);
    }
    for (let i = this.mips.length - 1; i > 0; i--) {
      up.tSrc.value = this.mips[i].texture;
      up.uTexel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      up.uWeight.value = 0.92 * this.bloom.radius;
      this.blit(this.upMat, this.mips[i - 1]);
    }

    const f = this.finalMat.uniforms;
    f.tScene.value = T.texture;
    f.tBloom.value = this.mips[0].texture;
    f.tShaft.value = shaftOn && this.shaftRT ? this.shaftRT.texture : this.black;
    f.uTexel.value.set(1 / T.width, 1 / T.height);
    f.uExposure.value = this.exposure;
    f.uBloom.value = 0.085 * this.bloom.strength;
    f.uShaftAmt.value = shaftOn ? 0.3 * this.shaft : 0;
    f.uSharpen.value = this.scale < 0.99 ? 0.35 : 0.12;
    f.uFade.value = this.fade;
    this.quad.material = this.finalMat;
    r.setRenderTarget(null);
    r.setViewport(0, 0, this.width, this.height);
    r.render(this.quadScene, this.quadCam);
  }

  // Called once per displayed frame with the real frame time. Drops the internal
  // resolution when the device cannot keep up and carefully tries to raise it again.
  adapt(dt) {
    const p = this.perf;
    if (dt <= 0 || dt > 0.14) { p.t = p.n = 0; return; } // hitch or background tab
    p.t += dt; p.n++;
    p.sinceDrop += dt;
    if (p.n < 40) return;
    const ms = (p.t / p.n) * 1000;
    p.t = p.n = 0;
    if (ms > 19.5 && this.scale > this.q.minScale + 0.01) {
      p.slow++;
      if (p.slow >= 2) {
        if (p.probing) p.retry = Math.min(120, p.retry * 2.5); // the higher setting did not hold
        p.probing = false;
        this.setScale(this.scale * (ms > 28 ? 0.76 : 0.87));
        p.slow = 0;
        p.sinceDrop = 0;
      }
    } else if (ms > 21 && this.q.msaa) {
      // already at the lowest resolution: give up the costly extras instead
      if (++p.slow >= 2) {
        this.q.msaa = 0; this.q.shafts = false; this.q.reflect = 0; this.q.minScale = Math.min(this.q.minScale, 0.5);
        this.finalMat.uniforms.uFxaa.value = 1;
        p.slow = 0; p.sinceDrop = 0;
        this.freeTargets(); this.sceneRT = null;
        this.allocate();
      }
    } else {
      p.slow = 0;
      if (this.scale < 1 && p.sinceDrop > p.retry && ms < 17.4) {
        p.probing = true;
        p.sinceDrop = 0;
        this.setScale(this.scale * 1.12);
      }
    }
  }

  setScale(s) {
    s = Math.min(1, Math.max(this.q.minScale, s));
    if (Math.abs(s - this.scale) < 0.02) return;
    this.scale = s > 0.97 ? 1 : s;
    this.allocate();
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    this.freeTargets();
    if (this.envRT) this.envRT.dispose();
    this.shadowRT.dispose();
    this.shadowRT.depthTexture.dispose();
    for (const m of [this.downMat, this.upMat, this.shaftMat, this.finalMat, this.shadowMat]) m.dispose();
    this.quad.geometry.dispose();
    this.black.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
