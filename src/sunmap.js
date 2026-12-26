import * as THREE from 'three';

// ---------------------------------------------------------------------------
// A hall's own shadows. The stonework does not move, so its shadow map is drawn
// once when the hall is entered and costs nothing to redraw after. Instead of one
// depth per texel it stores the average depth and the average squared depth, which
// (unlike depth) may be blurred and mipmapped: a shader then reads a shadow of any
// softness with one fetch, and shadows widen with distance as a real sun's do.
//
// A second picture from the same point of view holds what colour the light is by
// the time it is inside: stained glass throws its panes across the floor, a hole
// in a cave roof throws its ragged outline.
// ---------------------------------------------------------------------------

const vert = /* glsl */ `
attribute vec2 aPat;
attribute vec3 aColor;
varying vec2 vPat;
varying vec2 vUv;
varying vec3 vColor;
varying float vY;
void main() {
  vPat = aPat;
  vY = (modelMatrix * vec4(position, 1.0)).y;
  vUv = uv;
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

// Depth and its square, each split over two channels so half floats hold them.
const depthFrag = /* glsl */ `
uniform float uTop; // nothing above this casts: the roof the light comes in by
varying vec2 vPat;
varying vec2 vUv;
varying float vY;
void main() {
  if (vY > uTop) discard;
  int pat = int(vPat.x + 0.5);
  if (pat == 8 || pat == 15) discard; // glass and flames let it through
  if (pat == 12 && vUv.y > vPat.y - 0.35) discard;
  float z = gl_FragCoord.z;
  float dx = dFdx(z);
  float dy = dFdy(z);
  vec2 m = vec2(z, z * z + min(0.25 * (dx * dx + dy * dy), 1e-4)) * 256.0;
  vec2 i = floor(m);
  gl_FragColor = vec4(i / 256.0, m - i);
}
`;

const full = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const blurFrag = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  gl_FragColor = texture(tSrc, vUv) * 0.375
    + (texture(tSrc, vUv + uStep) + texture(tSrc, vUv - uStep)) * 0.25
    + (texture(tSrc, vUv + uStep * 2.0) + texture(tSrc, vUv - uStep * 2.0)) * 0.0625;
}
`;

// Stained glass as the sun sees it: the same panes as in arenamat.js.
export const glassGLSL = /* glsl */ `
// Jittered panes, each its own colour, leaded dark. rgb: the pane, a: the lead.
vec4 glassPanes(vec2 g, float fw) {
  vec2 id = floor(g);
  float best = 9.0;
  float second = 9.0;
  vec2 bestId = id;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = id + vec2(float(i), float(j));
      vec2 o = vec2(hash12(c), hash12(c + 11.7)) * 0.8 + 0.1;
      float d = length(g - c - o);
      if (d < best) {
        second = best;
        best = d;
        bestId = c;
      } else if (d < second) {
        second = d;
      }
    }
  }
  float lead = (1.0 - smoothstep(0.03, 0.07, second - best)) * (1.0 - smoothstep(0.15, 0.5, fw));
  float k = hash12(bestId + 3.3);
  vec3 pane = k < 0.42 ? vec3(0.2, 0.45, 1.0) : k < 0.66 ? vec3(0.25, 0.9, 0.85) : k < 0.8 ? vec3(1.0, 0.78, 0.3) : k < 0.9 ? vec3(0.95, 0.25, 0.15) : vec3(0.6, 0.35, 1.0);
  return vec4(pane, lead);
}
`;

const tintFrag = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
${glassGLSL}
varying vec2 vPat;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  if (int(vPat.x + 0.5) != 8) discard;
  vec4 p = glassPanes(vUv * 2.4, 0.0);
  vec3 c = mix(p.rgb, vColor * 1.6, 0.2);
  gl_FragColor = vec4(c / max(max(c.r, c.g), max(c.b, 0.2)) * (1.0 - p.a * 0.9), 1.0);
}
`;

// An opening in the roof, drawn straight into the tint: 0 outside, 1 within.
const goboFrag = /* glsl */ `
uniform vec4 uHole; // centre (map coordinates), radius, softness
uniform vec4 uShape; // raggedness, bars, share of light everywhere else, spin
varying vec2 vUv;
float h1(float n) { return fract(sin(n * 91.7) * 43758.5); }
float n1(float x) { float i = floor(x); float f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(h1(mod(i, 24.0)), h1(mod(i + 1.0, 24.0)), f); }
void main() {
  vec2 d = vUv - uHole.xy;
  float a = atan(d.y, d.x) / 6.2831853 + 0.5;
  float r = uHole.z * (1.0 + uShape.x * ((n1(a * 24.0) - 0.5) * 0.9 + (n1(mod(a * 24.0 * 2.0, 24.0)) - 0.5) * 0.45));
  float l = length(d);
  float k = 1.0 - smoothstep(r - uHole.w, r + uHole.w, l);
  if (uShape.y > 0.0) {
    // An iron-barred skylight: a ring and spokes.
    float sp = abs(fract(a * uShape.y + uShape.w) - 0.5) / uShape.y * 6.2831853 * l;
    float bar = 1.0 - smoothstep(uHole.z * 0.012, uHole.z * 0.03, sp);
    bar = max(bar, 1.0 - smoothstep(uHole.z * 0.015, uHole.z * 0.035, abs(l - uHole.z * 0.52)));
    k *= 1.0 - bar * 0.92;
  }
  gl_FragColor = vec4(vec3(mix(uShape.z, 1.0, k)), 1.0);
}
`;

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class SunMap {
  constructor(renderer, shared) {
    this.renderer = renderer;
    this.shared = shared;
    this.cam = new THREE.OrthographicCamera();
    this.cam.layers.set(2);
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: depthFrag, side: THREE.DoubleSide, uniforms: { uTop: { value: 1e3 } } });
    this.tintMat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: tintFrag, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: full, fragmentShader: blurFrag, uniforms: { tSrc: { value: null }, uStep: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.goboMat = new THREE.ShaderMaterial({ vertexShader: full, fragmentShader: goboFrag, uniforms: { uHole: { value: new THREE.Vector4() }, uShape: { value: new THREE.Vector4() } }, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.flat = new THREE.Camera();
    this.size = 0;
    this.stage = null;
  }

  targets(size) {
    if (this.size === size) return;
    this.free();
    this.size = size;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false };
    this.a = new THREE.WebGLRenderTarget(size, size, { ...o, depthBuffer: true });
    this.b = new THREE.WebGLRenderTarget(size, size, { ...o, depthBuffer: false });
    this.out = new THREE.WebGLRenderTarget(size, size, { ...o, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    this.tint = new THREE.WebGLRenderTarget(size >> 1, size >> 1, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  }

  free() {
    for (const k of ['a', 'b', 'out', 'tint']) if (this[k]) this[k].dispose();
    this.a = this.b = this.out = this.tint = null;
    this.size = 0;
  }

  off() {
    this.shared.uSunMapP.value.w = 0;
    this.shared.uSunMap.value = null;
    this.shared.uSunTint.value = null;
    this.stage = null;
    this.free();
  }

  // o: { min, max } the box that matters, top: how high things cast shadows, hole: { at: [x, y, z],
  // r, soft, ragged, bars, rest } an opening the light comes in by.
  draw(scene, st, o, size) {
    const r = this.renderer;
    this.targets(size);
    this.stage = st;
    const casters = [];
    st.group.traverse((m) => {
      if (m.isMesh && (m.material === st.arenaMat || m.material[0] === st.arenaMat) && !m.userData.moves) {
        m.layers.enable(2);
        casters.push(m);
      }
    });
    st.group.updateMatrixWorld(true);
    // Fit the light's view to the box.
    const dir = this.shared.uSunDir.value;
    const cam = this.cam;
    const c = new THREE.Vector3((o.min[0] + o.max[0]) / 2, (o.min[1] + o.max[1]) / 2, (o.min[2] + o.max[2]) / 2);
    cam.position.copy(c).addScaledVector(dir, 100);
    cam.up.set(0, Math.abs(dir.y) > 0.9 ? 0 : 1, Math.abs(dir.y) > 0.9 ? 1 : 0);
    cam.lookAt(c);
    cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    const lo = new THREE.Vector3(1e9, 1e9, 1e9);
    const hi = new THREE.Vector3(-1e9, -1e9, -1e9);
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? o.max[0] : o.min[0], i & 2 ? o.max[1] : o.min[1], i & 4 ? o.max[2] : o.min[2]).applyMatrix4(inv);
      lo.min(v);
      hi.max(v);
    }
    const half = Math.max(hi.x - lo.x, hi.y - lo.y) / 2;
    const mx = (hi.x + lo.x) / 2;
    const my = (hi.y + lo.y) / 2;
    cam.left = mx - half;
    cam.right = mx + half;
    cam.bottom = my - half;
    cam.top = my + half;
    cam.near = -hi.z - 0.5;
    cam.far = -lo.z + 0.5;
    cam.updateProjectionMatrix();
    const mat = this.shared.uSunMat.value.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(inv);

    const prevT = r.getRenderTarget();
    const prevO = scene.overrideMaterial;
    const color = new THREE.Color();
    r.getClearColor(color);
    const alpha = r.getClearAlpha();
    // Nothing in the way: as deep as can be (255/256 and a full remainder).
    r.setRenderTarget(this.a);
    this.clear(r, 255 / 256, 255 / 256, 1);
    this.depthMat.uniforms.uTop.value = o.top ?? 1e3;
    scene.overrideMaterial = this.depthMat;
    r.render(scene, cam);
    r.setRenderTarget(this.tint);
    r.setClearColor(0xffffff, 1);
    r.clear(true, false, false);
    if (o.hole) {
      const h = o.hole;
      v.fromArray(h.at).applyMatrix4(mat);
      const w = half * 2;
      this.goboMat.uniforms.uHole.value.set(v.x, v.y, h.r / w, (h.soft ?? 0.3) / w);
      this.goboMat.uniforms.uShape.value.set(h.ragged ?? 0, h.bars ?? 0, h.rest ?? 0, 0.1);
      this.quad.material = this.goboMat;
      scene.overrideMaterial = null;
      r.render(this.quad, this.flat);
    }
    scene.overrideMaterial = this.tintMat;
    r.render(scene, cam);
    scene.overrideMaterial = prevO;
    // Soften the finest level a touch; the mipmaps do the rest.
    const px = 1 / size;
    this.quad.material = this.blurMat;
    this.blurMat.uniforms.tSrc.value = this.a.texture;
    this.blurMat.uniforms.uStep.value.set(px, 0);
    r.setRenderTarget(this.b);
    r.render(this.quad, this.flat);
    this.blurMat.uniforms.tSrc.value = this.b.texture;
    this.blurMat.uniforms.uStep.value.set(0, px);
    r.setRenderTarget(this.out);
    r.render(this.quad, this.flat);
    r.setRenderTarget(prevT);
    r.setClearColor(color, alpha);
    // The working copies are no longer needed.
    this.a.dispose();
    this.b.dispose();
    for (const m of casters) m.layers.disable(2);

    const s = this.shared;
    s.uSunMap.value = this.out.texture;
    s.uSunTint.value = this.tint.texture;
    s.uSunMapP.value.set(half * 2, cam.far - cam.near, size, 1);
  }

  // Clear a float target to exact values (the renderer's clear colour is not exact).
  clear(r, x, y, zw) {
    const gl = r.getContext();
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    gl.clearBufferfv(gl.COLOR, 0, [x, y, zw, zw]);
  }
}
