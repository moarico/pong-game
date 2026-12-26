import * as THREE from 'three';

// ---------------------------------------------------------------------------
// What every surface in the game is made of, close up. Eight tiling maps are
// drawn once at startup from layered procedural noise (nothing is downloaded):
// dressed stone, broken rock, hammered metal, timber, woven cloth, hide, earth
// and water. Each holds, per texel,
//
//   rg  the surface normal (tangent space)
//   b   roughness, 0.5 = as the material says (for water: caustics)
//   a   height, which doubles as the occlusion down in its pits and cracks
//
// They live in one array texture with mipmaps, so a shader reads any of them
// with one fetch, they are smooth at every distance, and a phone gets detail
// for less than the noise it replaces would cost.
// ---------------------------------------------------------------------------

export const SURF = { stone: 0, rock: 1, metal: 2, wood: 3, cloth: 4, hide: 5, earth: 6, water: 7 };
const LAYERS = 8;

const vert = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Noise that repeats every `per` cells, so the maps tile without a seam.
const tileNoise = /* glsl */ `
#define TAU 6.283185307179586
vec2 wrap(vec2 i, vec2 per) { return i - per * floor(i / per); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float tn(vec2 p, vec2 per, float s) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = h12(wrap(i, per) + s);
  float b = h12(wrap(i + vec2(1.0, 0.0), per) + s);
  float c = h12(wrap(i + vec2(0.0, 1.0), per) + s);
  float d = h12(wrap(i + vec2(1.0, 1.0), per) + s);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 uv, vec2 per, int oct, float s) {
  float a = 0.5;
  float sum = 0.0;
  float w = 0.0;
  for (int i = 0; i < 7; i++) {
    if (i >= oct) break;
    sum += a * tn(uv * per, per, s + float(i) * 17.0);
    w += a;
    a *= 0.5;
    per *= 2.0;
  }
  return sum / w;
}
// Ridged: thin valleys where the noise crosses its middle.
float ridge(vec2 uv, vec2 per, int oct, float s) {
  float a = 0.5;
  float sum = 0.0;
  float w = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    sum += a * abs(tn(uv * per, per, s + float(i) * 23.0) * 2.0 - 1.0);
    w += a;
    a *= 0.5;
    per *= 2.0;
  }
  return sum / w;
}
// Cells: x nearest, y second nearest, zw the nearest cell's own dice.
vec4 cells(vec2 uv, vec2 per, float s, float jitter) {
  vec2 p = uv * per;
  vec2 i = floor(p);
  vec2 f = p - i;
  float a = 9.0;
  float b = 9.0;
  vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 c = wrap(i + g, per) + s;
    vec2 o = g + 0.5 + (h22(c) - 0.5) * jitter - f;
    float d = length(o);
    if (d < a) { b = a; a = d; id = c; } else if (d < b) b = d;
  }
  return vec4(a, b, h22(id + 5.3));
}
// Flat broken faces: every cell its own tilted plane.
float facets(vec2 uv, vec2 per, float s, float tilt) {
  vec2 p = uv * per;
  vec2 i = floor(p);
  vec2 f = p - i;
  float best = -9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 c = wrap(i + g, per) + s;
    vec2 r = h22(c);
    vec2 d = f - (g + 0.15 + r * 0.7);
    vec2 t = (h22(c + 9.1) - 0.5) * tilt;
    best = max(best, 0.6 - dot(d, d) * 0.55 + dot(d, t) + h12(c + 3.7) * 0.25);
  }
  return best;
}
`;

// Waves for the water layer (and the caustics cast through it): whole numbers of
// wavelengths across the tile, so it repeats.
const waveGLSL = /* glsl */ `
#define NW 22
vec3 waves(vec2 uv) { // height, d/du, d/dv
  vec3 r = vec3(0.0);
  for (int i = 0; i < NW; i++) {
    float fi = float(i);
    // Headings spread by the golden angle: no wind to be seen in it.
    float an = fi * 2.39996 + 0.7;
    float n = 2.2 + fi * 0.6;
    vec2 k = floor(vec2(cos(an), sin(an)) * n + 0.5);
    if (dot(k, k) < 1.0) k = vec2(1.0, 2.0);
    float a = 0.055 / pow(length(k), 1.35);
    float ph = TAU * (dot(k, uv) + h12(vec2(fi, 4.4)));
    // Rounded troughs, sharper crests.
    float s = sin(ph);
    float c = cos(ph);
    r.x += a * (s + 0.25 * s * s);
    r.yz += a * TAU * k * c * (1.0 + 0.5 * s);
  }
  return r;
}
`;

// Pass 1: height, roughness, occlusion for a layer.
const shapeFrag = /* glsl */ `
${tileNoise}
${waveGLSL}
uniform int uLayer;
varying vec2 vUv;
void main() {
  vec2 uv = vUv;
  float h = 0.5;
  float rough = 0.5;
  float cav = 1.0;
  if (uLayer == 0) {
    // Dressed stone: a hand-cut face, strokes of the chisel, pits, hair cracks.
    vec2 w = vec2(fbm(uv, vec2(6.0), 3, 1.0), fbm(uv, vec2(6.0), 3, 2.0)) - 0.5;
    float body = fbm(uv + w * 0.05, vec2(3.0), 6, 11.0);
    vec4 cut = cells(uv + w * 0.08, vec2(7.0), 40.0, 0.9);
    vec2 dir = normalize(cut.zw - 0.5 + 1e-3);
    float stroke = tn(uv * 64.0 * mat2(1.0, 0.0, 0.0, 1.0) + dir * 3.0, vec2(64.0), 5.0);
    float chisel = tn(vec2(uv.x * 14.0 + uv.y * 14.0, uv.y * 84.0 - uv.x * 28.0), vec2(14.0, 28.0), 8.0);
    vec4 p1 = cells(uv, vec2(26.0), 3.0, 1.0);
    float pit = (1.0 - smoothstep(0.05, 0.3, p1.x)) * step(0.62, p1.z);
    vec4 p2 = cells(uv, vec2(58.0), 9.0, 1.0);
    pit = max(pit, (1.0 - smoothstep(0.05, 0.34, p2.x)) * step(0.6, p2.w) * 0.6);
    float crack = 1.0 - smoothstep(0.0, 0.05, ridge(uv + w * 0.14, vec2(2.0), 3, 31.0));
    float grit = fbm(uv, vec2(64.0), 3, 55.0);
    h = 0.35 + body * 0.42 + (chisel - 0.5) * 0.09 * cut.z + (stroke - 0.5) * 0.05 + (grit - 0.5) * 0.12 - pit * 0.2 - crack * 0.22;
    rough = 0.5 + (body - 0.5) * 0.5 + pit * 0.2 - (1.0 - grit) * 0.08;
    cav = 1.0 - pit * 0.6 - crack * 0.7 - (1.0 - smoothstep(0.3, 0.6, body)) * 0.25;
  } else if (uLayer == 1) {
    // Living rock: broken faces on broken faces, split by cracks.
    vec2 w = vec2(fbm(uv, vec2(5.0), 4, 1.0), fbm(uv, vec2(5.0), 4, 2.0)) - 0.5;
    vec2 q = uv + w * 0.09;
    float a = facets(q, vec2(4.0), 2.0, 1.5);
    float b = facets(q + 0.37, vec2(9.0, 11.0), 21.0, 1.6);
    float c = facets(q, vec2(24.0, 27.0), 61.0, 1.7);
    float n = fbm(uv, vec2(8.0), 6, 12.0);
    float crack = 1.0 - smoothstep(0.0, 0.07, ridge(uv + w * 0.2, vec2(3.0), 3, 77.0));
    float grit = fbm(uv, vec2(60.0), 3, 5.0);
    h = 0.08 + a * 0.5 + b * 0.24 + c * 0.1 + (n - 0.5) * 0.2 + (grit - 0.5) * 0.07 - crack * 0.2;
    rough = 0.52 + (n - 0.5) * 0.5 + crack * 0.2;
    cav = (0.25 + 0.75 * smoothstep(0.38, 0.78, h)) * (1.0 - crack * 0.55);
  } else if (uLayer == 2) {
    // Metal: dents from the hammer, scratches every way, pits where it has rusted.
    vec4 d1 = cells(uv, vec2(9.0), 4.0, 0.9);
    vec4 d2 = cells(uv + 0.31, vec2(15.0), 14.0, 0.9);
    float dent = min(d1.x * d1.x * 1.3, 0.8) * 0.6 + min(d2.x * d2.x * 1.3, 0.8) * 0.4;
    float s = 0.0;
    // Along whole-number directions, so the scratches too wrap round.
    float s1 = tn(vec2(uv.x * 3.0 + uv.y * 6.0, uv.y * 210.0 - uv.x * 70.0), vec2(3.0, 70.0), 3.0);
    float s2 = tn(vec2(uv.x * 4.0, uv.y * 260.0 + uv.x * 4.0), vec2(4.0, 260.0), 6.0);
    float s3 = tn(vec2(uv.y * 5.0, uv.x * 190.0 + uv.y * 95.0), vec2(5.0, 95.0), 9.0);
    s = smoothstep(0.8, 0.95, s1) + smoothstep(0.84, 0.97, s2) * 0.8 + smoothstep(0.82, 0.96, s3) * 0.8;
    float blot = fbm(uv, vec2(4.0), 6, 21.0);
    float corr = smoothstep(0.5, 0.68, blot);
    vec4 p = cells(uv, vec2(48.0), 33.0, 1.0);
    float pit = (1.0 - smoothstep(0.08, 0.42, p.x)) * step(0.45, p.z) * corr;
    h = 0.35 + dent * 0.4 - s * 0.05 - pit * 0.16 + (fbm(uv, vec2(50.0), 3, 2.0) - 0.5) * (0.03 + 0.1 * corr);
    rough = 0.42 + corr * 0.32 + (blot - 0.5) * 0.35 - s * 0.12 + pit * 0.1;
    cav = 1.0 - pit * 0.6 - corr * 0.12;
  } else if (uLayer == 3) {
    // Timber: grain along u, rings swelling round knots, splits.
    float warp = fbm(uv, vec2(2.0, 5.0), 4, 3.0);
    float knots = 0.0;
    vec4 kc = cells(uv, vec2(2.0, 4.0), 71.0, 0.8);
    float kn = step(0.72, kc.z) * exp(-kc.x * kc.x * 22.0);
    float g = uv.y * 22.0 + (warp - 0.5) * 3.2 + kn * 2.4;
    float rings = 0.5 + 0.5 * sin(g * TAU * 1.0);
    float fib = tn(vec2(uv.x * 7.0, uv.y * 220.0), vec2(7.0, 220.0), 5.0);
    float fib2 = tn(vec2(uv.x * 22.0, uv.y * 420.0), vec2(22.0, 420.0), 8.0);
    float split = (1.0 - smoothstep(0.0, 0.03, abs(tn(vec2(uv.x * 3.0, uv.y * 17.0), vec2(3.0, 17.0), 15.0) - 0.5))) * smoothstep(0.52, 0.75, tn(vec2(uv.x * 4.0, uv.y * 6.0), vec2(4.0, 6.0), 19.0));
    h = 0.5 + rings * 0.12 + (fib - 0.5) * 0.22 + (fib2 - 0.5) * 0.1 - split * 0.4 - kn * 0.08;
    rough = 0.5 + (fib - 0.5) * 0.3 - rings * 0.1 + split * 0.2;
    cav = 1.0 - split * 0.75 - (1.0 - fib) * 0.2 - kn * 0.35;
  } else if (uLayer == 4) {
    // Woven cloth: threads over and under, thick and thin, over soft puckers.
    vec2 g = uv * 64.0;
    vec2 i = floor(g);
    vec2 f = g - i - 0.5;
    float over = mod(i.x + i.y, 2.0);
    float slubA = tn(vec2(uv.x * 9.0, uv.y * 64.0), vec2(9.0, 64.0), 2.0);
    float slubB = tn(vec2(uv.x * 64.0, uv.y * 9.0), vec2(64.0, 9.0), 4.0);
    float warpT = cos(f.x * 3.14159) * (0.6 + 0.4 * cos(f.y * 3.14159)) * (0.75 + 0.5 * slubB);
    float weftT = cos(f.y * 3.14159) * (0.6 + 0.4 * cos(f.x * 3.14159)) * (0.75 + 0.5 * slubA);
    float th = over > 0.5 ? max(warpT, weftT * 0.55) : max(weftT, warpT * 0.55);
    float pucker = fbm(uv, vec2(5.0), 4, 9.0);
    float fuzz = fbm(uv, vec2(90.0), 2, 4.0);
    h = 0.25 + th * 0.3 + (pucker - 0.5) * 0.5 + (fuzz - 0.5) * 0.12;
    rough = 0.5 + (fuzz - 0.5) * 0.3 + (1.0 - th) * 0.12;
    cav = 0.55 + 0.45 * smoothstep(0.1, 0.8, th);
  } else if (uLayer == 5) {
    // Hide and skin: a net of creases round soft plates, finer creases, pores.
    vec2 w = vec2(fbm(uv, vec2(7.0), 3, 1.0), fbm(uv, vec2(7.0), 3, 2.0)) - 0.5;
    vec4 a = cells(uv + w * 0.06, vec2(11.0), 2.0, 0.95);
    vec4 b = cells(uv + w * 0.04, vec2(27.0), 12.0, 0.95);
    float ca = smoothstep(0.0, 0.32, a.y - a.x);
    float cb = smoothstep(0.0, 0.36, b.y - b.x);
    vec4 p = cells(uv, vec2(62.0), 41.0, 1.0);
    float pore = 1.0 - smoothstep(0.06, 0.3, p.x);
    float n = fbm(uv, vec2(5.0), 5, 31.0);
    h = 0.2 + ca * 0.3 + cb * 0.17 + (n - 0.5) * 0.25 - pore * 0.1;
    rough = 0.5 + (n - 0.5) * 0.45 - (1.0 - ca) * 0.15 + pore * 0.1;
    cav = (0.5 + 0.5 * ca) * (0.72 + 0.28 * cb) * (1.0 - pore * 0.3);
  } else if (uLayer == 6) {
    // Earth: pebbles pressed into soil, crumbs, straws of old grass.
    float n = fbm(uv, vec2(4.0), 6, 3.0);
    vec4 a = cells(uv, vec2(12.0), 7.0, 0.9);
    vec4 b = cells(uv + 0.23, vec2(31.0), 17.0, 0.95);
    float pa = (1.0 - smoothstep(0.1, 0.42, a.x)) * step(0.66, a.z);
    float pb = (1.0 - smoothstep(0.1, 0.44, b.x)) * step(0.45, b.z);
    float straw = 0.0;
    float s1 = tn(vec2(uv.x * 7.0 + uv.y * 7.0, uv.y * 96.0 - uv.x * 48.0), vec2(7.0, 48.0), 6.0);
    float s2 = tn(vec2(uv.x * 6.0 - uv.y * 6.0, uv.y * 60.0 + uv.x * 120.0), vec2(6.0, 60.0), 9.0);
    straw = max(smoothstep(0.74, 0.86, s1), smoothstep(0.78, 0.9, s2));
    h = 0.25 + n * 0.35 + sqrt(pa) * 0.28 + sqrt(pb) * 0.14 + straw * 0.12;
    rough = 0.6 - pa * 0.2 + (n - 0.5) * 0.2;
    cav = 0.45 + 0.55 * smoothstep(0.3, 0.7, h);
  } else {
    vec3 w = waves(uv);
    h = w.x;
    cav = fbm(uv, vec2(5.0), 6, 3.0);
    gl_FragColor = vec4(w.y, w.z, cav, 1.0);
    return;
  }
  gl_FragColor = vec4(h, clamp(rough, 0.0, 1.0), clamp(cav, 0.0, 1.0), 1.0);
}
`;

// Pass 2: the slope of that height, packed with the rest.
const packFrag = /* glsl */ `
uniform sampler2D tShape;
uniform sampler2D tCaustic;
uniform float uTexel;
uniform float uDepth; // how deep the relief is, as a share of the tile
uniform int uLayer;
varying vec2 vUv;
void main() {
  vec4 c = texture(tShape, vUv);
  if (uLayer == 7) {
    vec3 n = normalize(vec3(-c.xy * uDepth, 1.0));
    float k = texture(tCaustic, vUv).r;
    gl_FragColor = vec4(n.xy * 0.5 + 0.5, clamp(k * 0.25, 0.0, 1.0), c.z);
    return;
  }
  float l = texture(tShape, vUv - vec2(uTexel, 0.0)).r;
  float r = texture(tShape, vUv + vec2(uTexel, 0.0)).r;
  float d = texture(tShape, vUv - vec2(0.0, uTexel)).r;
  float u = texture(tShape, vUv + vec2(0.0, uTexel)).r;
  vec2 g = vec2(r - l, u - d) / (2.0 * uTexel) * uDepth;
  vec3 n = normalize(vec3(-g, 1.0));
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, c.g, c.b);
}
`;

// Caustics, the honest way: a fine sheet of light refracted through those same
// waves onto a floor. Where the sheet bunches up, the light does too.
const causticVert = /* glsl */ `
${tileNoise}
${waveGLSL}
varying vec2 vOld;
varying vec2 vNew;
void main() {
  vec2 p = position.xy;
  vec3 w = waves(p);
  vOld = p;
  vNew = p - w.yz * 0.034;
  gl_Position = vec4(vNew * 2.0 - 1.0, 0.0, 1.0);
}
`;
const causticFrag = /* glsl */ `
varying vec2 vOld;
varying vec2 vNew;
void main() {
  float a = abs(determinant(mat2(dFdx(vOld), dFdy(vOld))));
  float b = abs(determinant(mat2(dFdx(vNew), dFdy(vNew))));
  gl_FragColor = vec4(min(a / max(b, 1e-9), 6.0), 0.0, 0.0, 1.0);
}
`;

// Relief of each layer, as a share of its tile.
const DEPTH = [0.055, 0.16, 0.02, 0.022, 0.018, 0.045, 0.07, 1.0];

// Draw the maps. `res` is the size of each (a phone is happy with 512).
// sharp: how much detail to keep where a surface runs away from the eye.
export function makeSurfaces(renderer, shared, hdr, sharp = 4, res = 512) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const cam = new THREE.Camera();
  const prev = renderer.getRenderTarget();
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const temp = (r, wrap) => new THREE.WebGLRenderTarget(r, r, {
    type, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: wrap,
  });
  const shape = temp(res, THREE.RepeatWrapping);
  const caustic = temp(res, THREE.RepeatWrapping);
  const out = new THREE.WebGLArrayRenderTarget(res, res, LAYERS, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    anisotropy: Math.min(sharp, renderer.capabilities.getMaxAnisotropy()),
  });
  const mat = (vertexShader, fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
  const m1 = mat(vert, shapeFrag, { uLayer: { value: 0 } });
  const m2 = mat(vert, packFrag, { tShape: { value: shape.texture }, tCaustic: { value: caustic.texture }, uTexel: { value: 1 / res }, uDepth: { value: 0 }, uLayer: { value: 0 } });
  try {
    // The sheet of light, a little larger than the tile so its edges fold in too.
    const n = 320;
    const g = new THREE.PlaneGeometry(1.5, 1.5, n, n);
    g.translate(0.5, 0.5, 0);
    const mc = mat(causticVert, causticFrag, {}, {
      side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    });
    const sheet = new THREE.Mesh(g, mc);
    sheet.frustumCulled = false;
    renderer.setRenderTarget(caustic);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
    renderer.render(sheet, cam);
    mc.dispose();
    g.dispose();
    for (let i = 0; i < LAYERS; i++) {
      m1.uniforms.uLayer.value = i;
      quad.material = m1;
      renderer.setRenderTarget(shape);
      renderer.render(quad, cam);
      m2.uniforms.uLayer.value = i;
      m2.uniforms.uDepth.value = DEPTH[i];
      quad.material = m2;
      // Mipmaps once, after the last layer.
      out.texture.generateMipmaps = i === LAYERS - 1;
      renderer.setRenderTarget(out, i);
      renderer.render(quad, cam);
    }
    shared.uSurf.value = out.texture;
  } finally {
    renderer.setRenderTarget(prev);
    m1.dispose();
    m2.dispose();
    shape.dispose();
    caustic.dispose();
    quad.geometry.dispose();
  }
  return out;
}

// Soft drifting noise in three dimensions, for mist: tiles in every direction.
export function makeMistNoise(size = 40) {
  const N = size;
  const rand = (() => {
    let s = 91;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  })();
  const oct = [5, 10, 20].map((c) => ({ c, v: Float32Array.from({ length: c * c * c }, rand) }));
  const amp = [0.56, 0.29, 0.15];
  const data = new Uint8Array(N * N * N);
  const s = (t) => t * t * (3 - 2 * t);
  let q = 0;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let sum = 0;
        for (let o = 0; o < 3; o++) {
          const { c, v } = oct[o];
          const px = (x / N) * c;
          const py = (y / N) * c;
          const pz = (z / N) * c;
          const i = Math.floor(px);
          const j = Math.floor(py);
          const k = Math.floor(pz);
          const fx = s(px - i);
          const fy = s(py - j);
          const fz = s(pz - k);
          const i1 = (i + 1) % c;
          const j1 = ((j + 1) % c) * c;
          const k1 = ((k + 1) % c) * c * c;
          const j0 = j * c;
          const k0 = k * c * c;
          const a = v[k0 + j0 + i] + (v[k0 + j0 + i1] - v[k0 + j0 + i]) * fx;
          const b = v[k0 + j1 + i] + (v[k0 + j1 + i1] - v[k0 + j1 + i]) * fx;
          const d = v[k1 + j0 + i] + (v[k1 + j0 + i1] - v[k1 + j0 + i]) * fx;
          const e = v[k1 + j1 + i] + (v[k1 + j1 + i1] - v[k1 + j1 + i]) * fx;
          const ab = a + (b - a) * fy;
          const de = d + (e - d) * fy;
          sum += (ab + (de - ab) * fz) * amp[o];
        }
        data[q++] = Math.max(0, Math.min(255, Math.round((sum - 0.5) * 1.5 * 255 + 127)));
      }
    }
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RedFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

// Fragment shaders only.
export const surfaceGLSL = /* glsl */ `
uniform highp sampler2DArray uSurf;
${Object.entries(SURF).map(([k, v]) => `#define SURF_${k.toUpperCase()} ${v}.0`).join('\n')}

// xy: how far the normal leans, z: roughness about 0, w: height, dark in the pits.
vec4 surf(vec2 uv, float layer) {
  vec4 t = texture(uSurf, vec3(uv, layer));
  return vec4(t.xy * 2.0 - 1.0, t.z - 0.5, t.w);
}
// The same where the coordinates jump (a block's own patch of stone).
vec4 surfG(vec2 uv, vec2 dx, vec2 dy, float layer) {
  vec4 t = textureGrad(uSurf, vec3(uv, layer), dx, dy);
  return vec4(t.xy * 2.0 - 1.0, t.z - 0.5, t.w);
}
// Which ways u and v run across the surface, from how they change on screen.
void uvFrame(vec3 N, vec3 P, vec2 uv, out vec3 T, out vec3 B) {
  vec3 p1 = dFdx(P);
  vec3 p2 = dFdy(P);
  vec2 u1 = dFdx(uv);
  vec2 u2 = dFdy(uv);
  vec3 a = cross(p2, N);
  vec3 b = cross(N, p1);
  T = a * u1.x + b * u2.x;
  B = a * u1.y + b * u2.y;
  float m = max(dot(T, T), dot(B, B));
  float k = m > 0.0 ? inversesqrt(m) : 0.0;
  T *= k;
  B *= k;
}
// Laid on from three sides, for shapes with no coordinates of their own.
// Returns roughness (about 0) and height; dN is what to add to the normal.
vec2 surfTri(vec3 p, vec3 N, float layer, out vec3 dN) {
  vec3 w = abs(N);
  w = max(w - 0.25, 0.0);
  w *= w;
  w /= max(w.x + w.y + w.z, 1e-4);
  vec3 dx = dFdx(p);
  vec3 dy = dFdy(p);
  vec2 r = vec2(0.0);
  dN = vec3(0.0);
  if (w.x > 0.02) { vec4 s = surfG(p.zy, dx.zy, dy.zy, layer); dN += vec3(0.0, s.y, s.x) * w.x; r += s.zw * w.x; }
  if (w.y > 0.02) { vec4 s = surfG(p.xz, dx.xz, dy.xz, layer); dN += vec3(s.x, 0.0, s.y) * w.y; r += s.zw * w.y; }
  if (w.z > 0.02) { vec4 s = surfG(p.xy, dx.xy, dy.xy, layer); dN += vec3(s.x, s.y, 0.0) * w.z; r += s.zw * w.z; }
  return r;
}
// Light bunched up by moving water: two sheets drifting through each other.
vec3 causticLight(vec2 p, float t) {
  vec2 a = p * 0.31 + vec2(t * 0.021, t * 0.016);
  vec2 b = mat2(0.8, 0.6, -0.6, 0.8) * p * 0.37 - vec2(t * 0.019, -t * 0.013);
  float s = 0.004;
  vec3 c;
  float other = texture(uSurf, vec3(b, 7.0)).b;
  c.g = min(texture(uSurf, vec3(a, 7.0)).b, other);
  c.r = min(texture(uSurf, vec3(a + s, 7.0)).b, other);
  c.b = min(texture(uSurf, vec3(a - s, 7.0)).b, other);
  c = max(c * 4.0 - 0.35, 0.0);
  return c * c * 0.9;
}
// Slope of small waves drifting two ways at once. scale: tiles per metre.
vec2 rippleSlope(vec2 p, float scale, float t) {
  vec2 a = texture(uSurf, vec3(p * scale + vec2(t * 0.031, t * 0.022), 7.0)).xy * 2.0 - 1.0;
  vec2 b = texture(uSurf, vec3(mat2(0.6, 0.8, -0.8, 0.6) * p * scale * 1.7 - vec2(t * 0.027, -t * 0.036), 7.0)).xy * 2.0 - 1.0;
  return a + mat2(0.6, -0.8, 0.8, 0.6) * b * 0.7;
}
`;

// Shadows of the clouds, drifting over the land. Needs uSurf, uTime, uWindDir and the
// camera: close by the light holds steady, so a fight is never dimmed half way through.
export const cloudShadeGLSL = /* glsl */ `
float cloudShade(vec2 p) {
  vec2 q = p - uWindDir * uTime * 7.0;
  float n = textureLod(uSurf, vec3(q * 0.00061, 7.0), 0.0).a * 0.68 + textureLod(uSurf, vec3(q.yx * 0.0023 + 0.3, 7.0), 1.0).a * 0.32;
  float lit = mix(0.22, 1.0, smoothstep(0.44, 0.56, n));
  return mix(1.0, lit, smoothstep(25.0, 110.0, distance(p, cameraPosition.xz)));
}
`;
