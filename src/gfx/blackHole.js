// A black hole: its shadow, a disk of glowing gas orbiting near light speed, everything seen
// along properly bent light, a soft glow and (when it goes unstable) polar jets. Local units: 1 = horizon radius.
import * as THREE from 'three';

export const NOISE_GLSL = /* glsl */ `
  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x),
                   mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x),
                   mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }
  float fbm3(vec3 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.07 + 11.3; a *= 0.5; }
    return s / 0.875;
  }
`;

const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const DISK_IN = 1.3;
const DISK_OUT = 9.5;

// Light really bends here: every pixel's ray is followed step by step around the hole along the
// path a photon takes (Schwarzschild geodesic), so the far side of the disk shows up arched over
// and under the shadow, with the thin photon ring inside it. The shadow has radius ~1.
export const BEND_GLSL = /* glsl */ `
  const float RS = 0.385; // horizon: light is lost inside the 2.6x larger shadow
  const float DIN = ${DISK_IN.toFixed(2)}, DOUT = ${DISK_OUT.toFixed(2)};
  float gas(vec2 p, float r, float time) {
    // turbulence carried round by the orbit; streaks lie along it
    float w = time * 1.9 / pow(r, 1.5), c = cos(w), s = sin(w);
    vec2 q = mat2(c, s, -s, c) * p; float lr = log(r);
    vec2 d = q / r;
    float big = fbm3(vec3(d * 2.1, lr * 3.2));
    float fine = fbm3(vec3(d * 4.0 + big, lr * 24.0 + big * 3.0));
    float hair = vnoise(vec3(d * 7.0, lr * 95.0 + big * 9.0));
    return smoothstep(0.18, 0.82, big * 0.55 + fine * 0.45) * (0.45 + 0.75 * fine + 0.22 * hair);
  }
  // light (rgb) and opacity of the disk where a ray crosses it; dir: the way the ray is going
  vec4 diskAt(vec3 p, vec3 dir, float time, float hot) {
    float r = length(p.xz), t = (r - DIN) / (DOUT - DIN);
    if (t <= 0.0 || t >= 1.0) return vec4(0.0);
    // two copies of the flow fade into each other, so it never winds itself up
    float a = fract(time / 14.0), b = fract(time / 14.0 + 0.5), k = abs(2.0 * a - 1.0);
    float n = mix(gas(p.xz, r, a * 14.0 + 3.0), gas(p.xz, r, b * 14.0 + 11.0), k);
    float edge = smoothstep(0.0, 0.035, t) * pow(1.0 - t, 1.5);
    float dens = edge * (0.1 + 1.5 * n);
    // hot gas near the hole, cooling outward; orbiting at a good part of light speed
    float beta = sqrt(RS / (2.0 * (r - RS)));
    vec3 vel = vec3(-p.z, 0.0, p.x) / r;
    float g = sqrt(max(1.0 - 1.5 * RS / r, 0.05)) / (1.0 + beta * dot(vel, dir));
    float T = clamp((1.12 * pow(DIN / r, 0.62)) * mix(1.0, g, 0.75) + hot * 0.8, 0.0, 1.6);
    vec3 col = mix(vec3(0.42, 0.055, 0.008), vec3(1.0, 0.36, 0.085), smoothstep(0.22, 0.55, T));
    col = mix(col, vec3(1.0, 0.72, 0.42), smoothstep(0.5, 0.85, T));
    col = mix(col, vec3(1.0, 0.93, 0.86), smoothstep(0.82, 1.2, T));
    float I = pow(DIN / r, 1.15) * pow(g, 2.3) * 3.4 + 0.05;
    return vec4(col * dens * I * (1.0 + hot * 1.6), clamp(dens * 2.2, 0.0, 1.0));
  }
  // ro, rd: ray in the hole's own space. Returns light + opacity; rd leaves as the bent direction
  vec4 bend(vec3 ro, inout vec3 rd, float time, float hot, float spread) {
    float R = 10.0 * spread;
    float b = dot(ro, rd), c = dot(ro, ro) - R * R, h = b * b - c;
    if (h < 0.0 || (c > 0.0 && b > 0.0)) return vec4(0.0);
    vec3 p = ro + rd * max(-b - sqrt(h), 0.0), v = rd, L = cross(p, v);
    float h2 = dot(L, L), A = 0.0, seen = 1.0; vec3 C = vec3(0.0);
    for (int i = 0; i < BH_STEPS; i++) {
      float r = length(p);
      if (r < RS * 1.03) { A = 1.0; break; }
      if (r > R && dot(p, v) > 0.0) break;
      float dt = BH_STEP * r;
      vec3 q = p + v * dt * 0.5; float rq = length(q);
      v = normalize(v - 1.5 * RS * h2 * p / pow(r, 5.0) * dt * 0.5);
      q = p + v * dt * 0.5; rq = length(q);
      v = normalize(v - 1.5 * RS * h2 * q / pow(rq, 5.0) * dt * 0.5);
      vec3 o = p; p += v * dt;
      if (o.y * p.y < 0.0) {
        vec3 x = mix(o, p, o.y / (o.y - p.y));
        vec4 e = diskAt(x / spread, v, time, hot);
        if (e.a > 0.0) { e.rgb *= seen; seen *= 0.62; } // the innermost images are thinner than a pixel
        C += (1.0 - A) * e.rgb; A += (1.0 - A) * e.a;
        if (A > 0.985) break;
      }
      if (i == BH_STEPS - 1 && r < 1.0) A = 1.0; // still circling: as good as lost
    }
    rd = v;
    return vec4(C, A);
  }
`;
export const bendDefines = (low) => ({ BH_STEPS: low ? 56 : 90, BH_STEP: low ? '0.15' : '0.1' });

function holeMaterial(u, low) {
  return new THREE.ShaderMaterial({
    uniforms: u, defines: bendDefines(low),
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec3 vL;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vL = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime, uI, uHot, uBurst; uniform vec3 uCam; uniform mat4 uInv;
      varying vec3 vL;
      ${NOISE_GLSL}
      ${BEND_GLSL}
      void main() {
        vec3 rd = normalize((uInv * vec4(vL, 1.0)).xyz - uCam);
        vec4 c = bend(uCam, rd, uTime, uHot, 1.0 + uBurst * 3.0);
        c.rgb *= uI; c *= 1.0 - smoothstep(0.2, 1.0, uBurst);
        gl_FragColor = c;
        ${OUT}
      }`,
  });
}

function glowMaterial(u) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uI, uHot, uGlow;
      varying vec2 vP;
      void main() {
        float r = length(vP);
        float g = exp(-r * 0.6) * 0.07 + exp(-r * 0.2) * 0.014;
        g *= smoothstep(0.95, 1.4, r) * (1.0 - smoothstep(10.0, 15.0, r));
        vec3 col = mix(vec3(1.0, 0.5, 0.18), vec3(1.0, 0.9, 0.8), uHot);
        gl_FragColor = vec4(col * g * uI * uGlow * (1.0 + uHot * 2.0), 1.0);
        ${OUT}
      }`,
  });
}

function jetMaterial(u) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main() {
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uJet;
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      ${NOISE_GLSL}
      void main() {
        float along = 1.0 - vUv.y; // 0 at the hole, 1 at the tip
        float n = fbm3(vec3(vUv.x * 12.0, along * 6.0 - uTime * 9.0, 1.0));
        float facing = abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        float a = pow(facing, 1.5) * (1.0 - along) * (0.4 + n) * smoothstep(0.0, 0.05, along);
        vec3 col = mix(vec3(0.75, 0.85, 1.0), vec3(0.4, 0.55, 1.0), along);
        gl_FragColor = vec4(col * a * 3.0 * uJet, 1.0);
        ${OUT}
      }`,
  });
}

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class BlackHole {
  constructor({ jets = false, segments = 1 } = {}) {
    this.group = new THREE.Group();
    this.u = {
      uTime: { value: 0 }, uI: { value: 1 }, uHot: { value: 0 }, uCam: { value: new THREE.Vector3() }, uInv: { value: new THREE.Matrix4() }, uBurst: { value: 0 }, uGlow: { value: 1 }, uJet: { value: 0 },
    };
    this.horizon = new THREE.Mesh(new THREE.SphereGeometry(0.88, 64, 32), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
    this.horizon.renderOrder = 1;
    // billboards (re-oriented toward the camera every frame)
    this.billboard = new THREE.Group();
    this.hole = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), holeMaterial(this.u, segments < 1));
    this.hole.renderOrder = 5;
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), glowMaterial(this.u));
    this.glow.renderOrder = 4;
    this.billboard.add(this.glow, this.hole);
    this.group.add(this.horizon, this.billboard);
    if (jets) {
      const jg = new THREE.CylinderGeometry(3.2, 0.12, 70, 32, 1, true);
      jg.translate(0, 35.6, 0);
      const jm = jetMaterial(this.u);
      const j1 = new THREE.Mesh(jg, jm);
      const j2 = new THREE.Mesh(jg, jm);
      j2.rotation.x = Math.PI;
      this.jets = new THREE.Group();
      this.jets.add(j1, j2);
      this.jets.visible = false;
      for (const j of [j1, j2]) j.renderOrder = 7;
      this.group.add(this.jets);
    }
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  // keep the lensed ring facing the camera, tilted to match the disk
  update(dt, camera) {
    this.u.uTime.value += dt;
    this.group.updateMatrixWorld();
    _m.copy(this.group.matrixWorld).invert();
    _v.copy(camera.position).applyMatrix4(_m); // camera in local space
    _z.copy(_v).normalize();
    _y.copy(UP).addScaledVector(_z, -UP.dot(_z));
    if (_y.lengthSq() < 1e-6) _y.set(0, 0, 1).addScaledVector(_z, -_z.z);
    _y.normalize();
    _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z);
    this.billboard.quaternion.setFromRotationMatrix(_m);
    this.u.uCam.value.copy(_v); this.u.uInv.value.copy(this.group.matrixWorld).invert();
    // just big enough to cover the disk from where the camera is
    const d = _v.length(), R = 10.1 * (1 + this.u.uBurst.value * 3);
    this.hole.position.z = Math.min(0.95, d * 0.4); // in front of the solid middle
    this.hole.scale.setScalar(d > R * 1.15 ? (d * R) / Math.sqrt(d * d - R * R) : Math.max(d, 0.5) * 6);
    if (this.jets) this.jets.visible = this.u.uJet.value > 0.001;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}
