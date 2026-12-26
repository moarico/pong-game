import * as THREE from 'three';
import { common, sharedUniforms, atmosphere, lights, shadow, mirrorGLSL, lightingGLSL } from './glsl.js';
import { lightVolumeGLSL } from './lightvolume.js';
import { surfaceGLSL } from './surface.js';

// ---------------------------------------------------------------------------
// Still water indoors: the flooded nave and the pool in the caves. It mirrors the
// hall (see mirror.js), bent by slow ripples and by rings from anything that breaks
// it; you look down through it to the floor, where its caustics dance; and where the
// sun comes in, the light hangs in the water in the colours of the glass.
// ---------------------------------------------------------------------------

const vert = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const frag = (depthFn) => /* glsl */ `
${common}
${sharedUniforms}
${atmosphere}
${shadow}
${lights}
${lightVolumeGLSL}
${surfaceGLSL}
${mirrorGLSL}
${lightingGLSL}
uniform vec4 uRipples[16]; // x, z, start time, strength
uniform float uCalm;
uniform mat4 uShadowMatrix;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uGlowIn; // light of its own, from below
uniform float uClear; // how fast it hides what lies in it, per metre
uniform float uRough; // height of the ripples
varying vec3 vWorld;

${depthFn}

void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 p = vWorld.xz;
  float depth = waterDepth(vWorld);
  // Breaths of air: some of the surface lies like glass, some is ruffled.
  float ruffle = smoothstep(0.35, 0.7, texture(uSurf, vec3(p * 0.021 + uTime * 0.004, 7.0)).a);
  vec2 g = rippleSlope(p, 0.17, uTime) * mix(0.03, 0.1, ruffle) + rippleSlope(p + 3.1, 0.55, uTime * 1.6) * mix(0.012, 0.05, ruffle) * (1.0 - smoothstep(8.0, 30.0, dist));
  g *= uRough;
  // Rings from footsteps, splashes, tentacles, drips.
  for (int i = 0; i < 16; i++) {
    vec4 r = uRipples[i];
    if (r.w <= 0.0) continue;
    float age = uTime - r.z;
    if (age < 0.0 || age > 4.0) continue;
    vec2 d = p - r.xy;
    float len = length(d);
    float x = len - age * 2.4;
    float env = exp(-x * x * 5.0) * exp(-age * 1.1) * r.w;
    g += (d / max(len, 1e-3)) * cos(x * 11.0) * env * 0.35;
  }
  g *= uCalm;
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  float NdV = max(dot(N, V), 1e-3);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);

  vec3 refl;
  if (uMirrorP.y > 0.5) {
    refl = mirrorAt(vWorld, -g, dist, 0.03 + 0.12 * ruffle);
  } else {
    // No picture to show (weak devices): the light along the reflected ray.
    refl = mix(uEnvGround, uEnvSky, smoothstep(-0.2, 0.5, R.y)) * 0.7 + hallLight(vWorld + R * 4.0, -R) * 0.8
         + uFogSunColor * pow(max(dot(R, uSunDisc), 0.0), 5.0);
  }

  // The sun where it reaches the water: a glint off each ripple, and a glow within it.
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 reach = hallSun(vWorld, up);
  if (reach.r + reach.g + reach.b > 0.004) reach *= charShadow((uShadowMatrix * vec4(vWorld + up * 0.03, 1.0)).xyz);
  vec3 sun = uSunColor * reach;
  vec3 hall = hallLight(vWorld + up * 0.3, up);
  vec3 lit = sun * 0.55 + hall + uAmbSky * 0.8 + pointLights(vWorld, up, V, vec3(0.6), 1.0, 0.5) * 0.5;
  float murk = 1.0 - exp(-max(depth, 0.0) * uClear / max(V.y, 0.25));
  vec3 body = mix(uShallow, uDeep, smoothstep(0.2, 2.5, depth)) * lit;
  // Silt hanging in it, stirred in slow curls.
  float silt = texture(uSurf, vec3(p * 0.06 + vec2(uTime * 0.006, -uTime * 0.004), 7.0)).a;
  body *= 0.55 + 0.9 * silt;
  body += uGlowIn * (0.55 + 0.45 * silt + 0.8 * causticLight(p * 0.7, uTime * 0.8).g);
  vec3 H = normalize(uSunDir + V);
  float nh = max(dot(N, H), 0.0);
  float glint = pow(nh, 420.0) * 7.0 + pow(nh, 60.0) * 0.16;

  float seen = max(murk, F);
  vec3 col = mix(body, refl, F / max(seen, 1e-3)) + sun * glint * (0.25 + F);
  // A film of silt and leaf in the corners no draught reaches.
  float scum = smoothstep(0.55, 0.72, texture(uSurf, vec3(p * 0.045 + 0.4, 7.0)).a * 0.7 + texture(uSurf, vec3(p * 0.31, 6.0)).a * 0.25) * (1.0 - ruffle) * 0.4 * uRough;
  col = mix(col, vec3(0.05, 0.065, 0.035) * lit, scum * (1.0 - F));
  // Lightning, if there is any.
  col += uFlashLight * vec3(0.55, 0.65, 1.0) * F * 0.4;
  col = applyFog(col, vWorld);
  float edge = smoothstep(0.0, 0.05, depth);
  gl_FragColor = vec4(col, max(seen, scum) * edge);
}
`;

// o: { shallow, deep, glow, clear, rough, depth: GLSL for float waterDepth(vec3 p) }
export function makeWaterMaterial(shared, o) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uRipples: { value: o.ripples || Array.from({ length: 16 }, () => new THREE.Vector4()) },
      uCalm: { value: 1 },
      uShallow: { value: new THREE.Vector3(...o.shallow) },
      uDeep: { value: new THREE.Vector3(...o.deep) },
      uGlowIn: { value: new THREE.Vector3(...(o.glow || [0, 0, 0])) },
      uClear: { value: o.clear ?? 1.3 },
      uRough: { value: o.rough ?? 1 },
    },
    vertexShader: vert,
    fragmentShader: frag(o.depth),
    transparent: true,
    depthWrite: true,
    // Colour blends over the floor; the alpha channel (the light-shaft mask) keeps
    // what lies beneath.
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}
