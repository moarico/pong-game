import * as THREE from 'three';
import { common, sharedUniforms, atmosphere, shadow } from './glsl.js';
import { lightVolumeGLSL } from './lightvolume.js';
import { landGLSL } from './landmaps.js';

// ---------------------------------------------------------------------------
// Air you can see. For every few pixels a ray walks from the eye to whatever it
// hits, and at each step asks: how thick is the mist here (layers that hug the
// ground or the water, torn by drifting noise), does the sun reach this spot
// (through the windows, past the pillars, past the samurai himself), and what do
// the lamps and crystals nearby add? So shafts of light, their shadows and the
// glow round a fire all come out of one thing. It is worked out small and spread
// up to full size along the edges of what is in front.
// ---------------------------------------------------------------------------

const vert = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const marchFrag = /* glsl */ `
#define cameraPosition uEye
uniform vec3 uEye;
${common}
${sharedUniforms}
${atmosphere}
${shadow}
${lightVolumeGLSL}
${landGLSL}
uniform sampler2D tDepth;
uniform highp sampler3D uMistNoise;
uniform mat4 uShadowMatrix;
uniform mat4 uCamWorld;
uniform vec2 uTan;
uniform vec2 uClip;
uniform vec4 uMistA; // thickness everywhere, thickness of the low layer, height of its foot, how fast it thins
uniform vec4 uMistB; // noise: metres per tile, how torn, drift speed; reach in metres
uniform vec4 uMistC; // share of sun, of lamps, of sky; how strongly it scatters forward
uniform float uOnLand;
varying vec2 vUv;

float viewZ(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
}

float sunReach(vec3 p, out vec3 tint) {
  tint = vec3(1.0);
  float v = 1.0;
  if (uSunMapP.w > 0.5) {
    vec4 q = uSunMat * vec4(p, 1.0);
    if (q.x < 0.003 || q.x > 0.997 || q.y < 0.003 || q.y > 0.997) return 0.0;
    v = sunCheb(textureLod(uSunMap, q.xy, 1.0), q.z);
    tint = textureLod(uSunTint, q.xy, 1.0).rgb;
  }
  if (uShadowParams.w > 0.5) {
    vec3 s = (uShadowMatrix * vec4(p, 1.0)).xyz;
    if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) {
      float behind = (s.z - uShadowParams.z) * uShadowParams.y;
      v *= mix(step(s.z, textureLod(uShadowMap, s.xy, 0.0).r), 1.0, smoothstep(6.0, 26.0, behind));
    }
  }
  return v;
}

void main() {
  float z = viewZ(textureLod(tDepth, vUv, 0.0).r);
  vec3 ray = mat3(uCamWorld) * vec3((vUv * 2.0 - 1.0) * uTan, -1.0);
  float len = length(ray);
  vec3 dir = ray / len;
  float reach = min(z * len, uMistB.w);
  float jitter = igNoise(gl_FragCoord.xy);
  float mu = dot(dir, uSunDir);
  // Forward-scattering haze (Henyey-Greenstein), and a little every way.
  float g = uMistC.w;
  float phase = mix(0.28, (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.25, 0.75);
  vec3 sky = mix(uAmbGround, uAmbSky, 0.7) * uMistC.z;
  vec3 drift = vec3(uWindDir.x, -0.12, uWindDir.y) * uTime * uMistB.z;
  vec3 sum = vec3(0.0);
  float through = 1.0;
  float prev = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float f = (float(i) + 1.0) / float(STEPS);
    float t1 = reach * pow(f, 1.6);
    float dt = t1 - prev;
    vec3 p = uEye + dir * (prev + dt * jitter);
    prev = t1;
    float foot = uMistA.z;
    if (uOnLand > 0.5) foot += landSample(p.xz).x;
    float h = max(p.y - foot, 0.0);
    float low = uMistA.y * exp(-h * uMistA.w);
    float n = texture(uMistNoise, (p - drift) / uMistB.x).r;
    float n2 = texture(uMistNoise, (p * vec3(1.0, 1.6, 1.0) - drift * 1.7) / uMistB.x * 2.7).r;
    float torn = max(0.0, 1.0 + (n * 0.68 + n2 * 0.32 - 0.5) * 2.0 * uMistB.y);
    float dens = (uMistA.x + low * torn) * mix(1.0, torn, 0.6);
    if (dens < 1e-5) continue;
    vec3 tint;
    float vis = sunReach(p, tint);
    vec3 light = uSunColor * tint * (vis * phase * uMistC.x) + sky;
    if (uArena > 0.5) {
      light += max(texture(uLvA, (p - uLvMin) * uLvInv).rgb, 0.0) * uMistC.y * uLvOn;
      for (int k = 0; k < 4; k++) {
        vec4 L = uPtPos[k];
        if (L.w <= 0.0) continue;
        vec3 d = L.xyz - p;
        float d2 = dot(d, d);
        float q = max(1.0 - d2 / (L.w * L.w), 0.0);
        light += uPtCol[k].rgb * q * q / (1.0 + d2 * 0.6) * 0.35 * uMistC.y;
      }
      light += uFlashLight * vec3(0.55, 0.65, 1.0) * 0.5;
    }
    float a = exp(-dens * dt);
    sum += light * (1.0 - a) * through;
    through *= a;
    if (through < 0.02) break;
  }
  gl_FragColor = vec4(min(sum, 40.0), through);
}
`;

// Smooths out the steps without bleeding across the edges of things in front.
const blurFrag = /* glsl */ `
uniform sampler2D tSrc;
uniform sampler2D tDepth;
uniform vec2 uStep;
uniform vec2 uClip;
varying vec2 vUv;
float viewZ(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
}
void main() {
  float z = viewZ(textureLod(tDepth, vUv, 0.0).r);
  vec4 sum = texture(tSrc, vUv) * 0.3;
  float w = 0.3;
  for (int i = 1; i <= 3; i++) {
    float g = i == 1 ? 0.2 : i == 2 ? 0.12 : 0.05;
    for (int s = -1; s <= 1; s += 2) {
      vec2 q = vUv + uStep * float(i * s);
      float k = g * max(0.0, 1.0 - abs(viewZ(textureLod(tDepth, q, 0.0).r) - z) / (0.15 + z * 0.12));
      sum += texture(tSrc, q) * k;
      w += k;
    }
  }
  gl_FragColor = sum / w;
}
`;

// For whatever reads the finished scene: the scene seen through the mist.
export const mistGLSL = /* glsl */ `
uniform sampler2D tMist;
uniform vec2 uMistTexel; // zero when there is none
vec3 throughMist(vec3 c, vec2 uv) {
  if (uMistTexel.x <= 0.0) return c;
  vec4 m = texture(tMist, uv);
  return c * m.a + m.rgb;
}
`;

export class Mist {
  constructor(shared) {
    const mat = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false });
    this.shared = shared;
    this.march = mat(marchFrag, {
      ...shared,
      tDepth: { value: null },
      uEye: { value: new THREE.Vector3() },
      uCamWorld: { value: new THREE.Matrix4() },
      uTan: { value: new THREE.Vector2() },
      uClip: { value: new THREE.Vector2() },
      uMistA: { value: new THREE.Vector4() },
      uMistB: { value: new THREE.Vector4(10, 1, 0.3, 40) },
      uMistC: { value: new THREE.Vector4(1, 1, 1, 0.5) },
      uOnLand: { value: 0 },
    }, { STEPS: 12 });
    this.blur = mat(blurFrag, { tSrc: { value: null }, tDepth: { value: null }, uStep: { value: new THREE.Vector2() }, uClip: { value: new THREE.Vector2() } });
    this.air = null;
    this.on = true;
  }

  setSteps(n) {
    if (this.march.defines.STEPS === n) return;
    this.march.defines.STEPS = n;
    this.march.needsUpdate = true;
  }

  // The air of a place: { all, low, foot, fall, tile, torn, drift, far, sun, lamps, sky, fwd, land }
  use(a) {
    this.air = a || null;
    if (!a) return;
    const u = this.march.uniforms;
    u.uMistA.value.set(a.all ?? 0, a.low ?? 0, a.foot ?? 0, a.fall ?? 1);
    u.uMistB.value.set(a.tile ?? 9, a.torn ?? 1, a.drift ?? 0.3, a.far ?? 40);
    u.uMistC.value.set(a.sun ?? 1, a.lamps ?? 1, a.sky ?? 1, a.fwd ?? 0.5);
    u.uOnLand.value = a.land ? 1 : 0;
  }

  get active() {
    return this.on && !!this.air;
  }

  // Draws into A (using B on the way) from the scene's depth.
  render(post, camera, depth, A, B) {
    const u = this.march.uniforms;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    u.tDepth.value = depth;
    u.uEye.value.copy(camera.position);
    u.uCamWorld.value.copy(camera.matrixWorld);
    u.uTan.value.set(tan * camera.aspect, tan);
    u.uClip.value.set(camera.near, camera.far);
    post.pass(this.march, A);
    const b = this.blur.uniforms;
    b.tDepth.value = depth;
    b.uClip.value.copy(u.uClip.value);
    b.tSrc.value = A.texture;
    b.uStep.value.set(1 / A.width, 0);
    post.pass(this.blur, B);
    b.tSrc.value = B.texture;
    b.uStep.value.set(0, 1 / A.height);
    post.pass(this.blur, A);
  }
}
