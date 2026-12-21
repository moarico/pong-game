// Sky: clouds are painted into a high-resolution panorama, a few tiles per frame, and the
// dome cross-fades from one finished panorama to the next. That gives detailed, moving,
// properly lit clouds for a small fixed cost per frame.
import * as THREE from 'three';
import { U } from './env.js';
import { NOISE, ATMOS, LIGHT_UNIFORMS } from './glsl.js';

const SIZES = { high: [4096, 1024], medium: [3072, 768], low: [1536, 384] };
const TILES = [12, 4];

// elevation runs from slightly below the horizon to the zenith, denser near the horizon
const PANO = /* glsl */ `
#define PI 3.14159265
const float EL0 = -0.03;
vec2 dirToPano(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0));
  return vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, sqrt(clamp((el - EL0) / (PI * 0.5 - EL0), 0.0, 1.0)));
}
vec3 panoToDir(vec2 uv) {
  float az = (uv.x - 0.5) * 2.0 * PI;
  float el = EL0 + uv.y * uv.y * (PI * 0.5 - EL0);
  return vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
}
`;

const CLOUD_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uCloudSun, uCloudAway, uCloudAmb;
uniform float uCover, uEvolve;
uniform vec2 uWind;
${NOISE}
${ATMOS}
${PANO}
float octaves(vec2 p, float lod, float gain) {
  float a = 1.0, s = 0.0, n = 0.0;
  for (int i = 0; i < 7; i++) {
    float w = clamp(lod - float(i), 0.0, 1.0);
    if (w <= 0.0) break;
    s += a * w * vnoise(p); n += a * w;
    p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.07 + 5.3;
    a *= gain;
  }
  return s / max(n, 1e-3);
}
// broken layer of clumps, streaked along the wind
float cloudDensity(vec2 p, float lod) {
  vec2 q = p * vec2(0.62, 0.9);
  vec2 warp = vec2(vnoise(q * 0.9 + 3.1), vnoise(q * 0.9 + 17.7)) - 0.5;
  float big = octaves(q * 0.42 + warp * 0.55 + uEvolve * 0.05, min(lod, 3.0), 0.5);
  float puff = octaves(q * 2.1 + warp * 1.3 - uEvolve * 0.08, lod - 1.0, 0.55);
  puff = 1.0 - abs(puff * 2.0 - 1.0);
  float d = big * 0.74 + puff * 0.36;
  float th = mix(0.86, 0.36, uCover);
  return clamp((d - th) / 0.34, 0.0, 1.0);
}
void main() {
  vec3 d = panoToDir(vUv);
  float h = max(d.y, 0.0);
  float t = 1.0 / (h + 0.075);
  vec2 p = d.xz * t * 1.35 + uWind;
  float lod = clamp(7.5 - log2(t * 0.55 + 1.0), 2.0, 7.0);
  vec2 sunXZ = normalize(uSunDir.xz);
  float dens = cloudDensity(p, lod);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  if (dens > 0.001) {
    // light arrives almost level: walk toward the sun through the layer
    float od = 0.0, st = 0.05;
    for (int i = 0; i < 6; i++) {
      od += cloudDensity(p + sunXZ * st, lod - 1.0 - float(i) * 0.5) * (0.08 + st * 0.55);
      st *= 1.75;
    }
    float T = exp(-od * 3.0);
    float sd = dot(d, uSunDir);
    float toward = clamp(sd * 0.5 + 0.5, 0.0, 1.0);
    vec3 sunCol = mix(uCloudAway, uCloudSun, toward * toward * toward);
    float silver = pow(max(sd, 0.0), 8.0) * (1.0 - dens) * 1.5;
    float powder = 1.0 - exp(-dens * 5.0);
    vec3 lit = sunCol * (T * (0.35 + 0.65 * powder) + silver * T);
    vec3 amb = uCloudAmb * (1.25 - dens * 0.7) + uAmbSun * 0.1 * (1.0 - dens) * toward;
    col = lit + amb;
    alpha = 1.0 - exp(-dens * 5.2);
  }
  // thin high streaks behind the main layer
  vec2 c = p * vec2(0.16, 0.7) + vec2(uEvolve * 0.03, 0.0);
  float ci = smoothstep(0.5, 0.95, octaves(mat2(0.86, 0.5, -0.5, 0.86) * c * 1.6, min(lod, 6.0), 0.58)) * 0.42;
  float sw = pow(clamp(dot(d, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 ciCol = mix(uCloudAway, uCloudSun, sw) * 0.62;
  col = mix(ciCol, col, alpha + (1.0 - alpha) * step(ci, 0.001));
  float a2 = alpha + (1.0 - alpha) * ci;
  // distance swallows clouds near the horizon
  float far = smoothstep(0.0, 0.13, h);
  col = mix(hazeColor(d), col, far * 0.9 + 0.1);
  a2 *= smoothstep(-0.01, 0.05, d.y);
  gl_FragColor = vec4(max(col, 0.0), a2);
}`;

const DOME_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform sampler2D tA, tB;
uniform float uBlend, uStars;
uniform vec3 uDisc;
${NOISE}
${ATMOS}
${PANO}
void main() {
  vec3 d = normalize(vDir);
  vec3 up = vec3(d.x, abs(d.y), d.z);
  vec3 col = skyBase(up);
  float sd = max(dot(d, uSunDir), 0.0);
  if (uStars > 0.01 && d.y > 0.0) {
    vec2 g = vec2(atan(d.z, d.x) * 90.0, d.y * 190.0);
    vec2 id = floor(g), f = fract(g) - 0.5;
    vec2 r = hash22(id);
    float tw = 0.6 + 0.4 * sin(uTime * (1.0 + r.x * 3.0) + r.y * 40.0);
    float s = step(0.93, r.x) * smoothstep(0.22, 0.0, length(f - (r - 0.5) * 0.5)) * (0.3 + r.y);
    col += vec3(0.9, 0.95, 1.1) * s * tw * uStars * smoothstep(0.02, 0.3, d.y);
  }
  vec2 uv = dirToPano(up);
  vec4 c = mix(texture2D(tA, uv), texture2D(tB, uv), uBlend);
  col = mix(col, c.rgb, c.a);
  float hide = 1.0 - c.a * 0.86;
  col += uDisc * smoothstep(0.99972, 0.99988, sd) * hide;
  col += uSunGlow * (pow(sd, 420.0) * 3.2 + pow(sd, 60.0) * 0.42) * (0.35 + 0.65 * hide);
  col += vec3(0.75, 0.85, 1.2) * uFlash * (0.35 + c.a) * 1.4;
  if (d.y < 0.0) col = mix(col, hazeColor(up) * 0.75, smoothstep(0.0, -0.06, d.y));
  gl_FragColor = vec4(col, 1.0);
}`;

const FULL_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Sky {
  constructor(renderer, quality, env) {
    this.renderer = renderer;
    this.env = env;
    const [w, h] = SIZES[quality] || SIZES.high;
    this.size = [w, h];
    const mk = () => {
      const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      rt.texture.wrapS = THREE.RepeatWrapping;
      return rt;
    };
    this.rts = [mk(), mk(), mk()]; // shown A, shown B, being painted
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VERT, fragmentShader: CLOUD_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        ...LIGHT_UNIFORMS, uCloudSun: { value: new THREE.Color() }, uCloudAway: { value: new THREE.Color() }, uCloudAmb: { value: new THREE.Color() },
        uCover: { value: 0.5 }, uEvolve: { value: Math.random() * 40 }, uWind: { value: new THREE.Vector2(Math.random() * 60, Math.random() * 60) },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.cloudMat);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.Camera();

    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fragmentShader: DOME_FRAG,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      uniforms: { ...LIGHT_UNIFORMS, tA: { value: null }, tB: { value: null }, uBlend: { value: 0 }, uStars: { value: 0 }, uDisc: { value: new THREE.Color() } },
    });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), this.domeMat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.tile = 0;
    this.blend = 1;
    this.repaint();
  }

  syncUniforms() {
    const s = this.env.state, u = this.cloudMat.uniforms;
    u.uCloudSun.value.copy(s.cloudSun);
    u.uCloudAway.value.copy(s.cloudAway);
    u.uCloudAmb.value.copy(s.cloudAmb);
    u.uCover.value = s.cover;
    this.domeMat.uniforms.uDisc.value.copy(s.disc);
    this.domeMat.uniforms.uStars.value = Math.max(0, s.night - 0.3) * 2.2 * (1 - s.weather.grey);
  }

  paint(rt, x, y, w, h) {
    const r = this.renderer;
    const prev = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false;
    rt.viewport.set(0, 0, rt.width, rt.height);
    rt.scissor.set(x, y, w, h);
    rt.scissorTest = true;
    r.setRenderTarget(rt);
    r.render(this.quadScene, this.quadCam);
    r.setRenderTarget(prev);
    r.autoClear = auto;
  }

  // paint everything now (start-up, new weather)
  repaint() {
    this.syncUniforms();
    this.paint(this.rts[0], 0, 0, this.size[0], this.size[1]);
    const u = this.domeMat.uniforms;
    u.tA.value = u.tB.value = this.rts[0].texture;
    u.uBlend.value = 0;
    this.shown = [this.rts[0], this.rts[0]];
    this.work = this.rts[1];
    this.tile = 0;
    this.blend = 1;
  }

  update(dt) {
    const u = this.cloudMat.uniforms;
    const windy = 1 + this.env.weather.rain * 1.5;
    u.uWind.value.x += dt * 0.011 * windy;
    u.uWind.value.y += dt * 0.004 * windy;
    u.uEvolve.value += dt * 0.35;
    this.syncUniforms();
    // freeze wind while a panorama is being painted so its tiles line up
    if (this.tile === 0) this.frozen = [u.uWind.value.x, u.uWind.value.y, u.uEvolve.value];
    const live = [u.uWind.value.x, u.uWind.value.y, u.uEvolve.value];
    const n = TILES[0] * TILES[1];
    const tw = Math.ceil(this.size[0] / TILES[0]), th = Math.ceil(this.size[1] / TILES[1]);
    if (this.tile < n) {
      u.uWind.value.set(this.frozen[0], this.frozen[1]);
      u.uEvolve.value = this.frozen[2];
      this.paint(this.work, (this.tile % TILES[0]) * tw, Math.floor(this.tile / TILES[0]) * th, tw, th);
      u.uWind.value.set(live[0], live[1]);
      u.uEvolve.value = live[2];
      this.tile++;
    }
    const d = this.domeMat.uniforms;
    this.blend = Math.min(1, this.blend + dt / 1.1);
    if (this.blend >= 1 && this.tile >= n) {
      // the finished panorama becomes the next target of the cross-fade
      const old = this.shown[0];
      this.shown = [this.shown[1], this.work];
      this.work = this.rts.find((r) => r !== this.shown[0] && r !== this.shown[1]) || old;
      d.tA.value = this.shown[0].texture;
      d.tB.value = this.shown[1].texture;
      this.blend = 0;
      this.tile = 0;
    }
    d.uBlend.value = this.blend;
  }

  dispose() {
    for (const r of this.rts) r.dispose();
    this.cloudMat.dispose();
    this.domeMat.dispose();
    this.dome.geometry.dispose();
    this.quad.geometry.dispose();
  }
}

export { U };
