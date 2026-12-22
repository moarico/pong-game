// The giant player who waits inside the black hole: one smooth skinned mesh, posed by
// pointing each limb where it should go. Units are metres, he faces +z; "R" is his right (-x).
import * as THREE from 'three';
import { LEGEND } from './legendMesh.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const JOINTS = [ // name, parent, bind position
  ['pel', -1, 0, 1.02, 0], ['spi', 0, 0, 1.16, 0], ['che', 1, 0, 1.36, 0], ['hed', 2, 0, 1.64, -0.01],
  ['uaL', 2, 0.2, 1.515, -0.015], ['faL', 4, 0.49, 1.52, -0.02], ['haL', 5, 0.77, 1.52, -0.01],
  ['uaR', 2, -0.2, 1.515, -0.015], ['faR', 7, -0.49, 1.52, -0.02], ['haR', 8, -0.77, 1.52, -0.01],
  ['thL', 0, 0.095, 0.98, 0], ['shL', 10, 0.105, 0.54, 0.01], ['ftL', 11, 0.11, 0.09, -0.02],
  ['thR', 0, -0.095, 0.98, 0], ['shR', 13, -0.105, 0.54, 0.01], ['ftR', 14, -0.11, 0.09, -0.02],
];
const ID = Object.fromEntries(JOINTS.map((j, i) => [j[0], i]));

// which joints move a point of the body, worked out from where it sits in the bind pose
function weigh(x, y, kind, out) {
  const W = out.fill(0), left = x >= 0, a = Math.abs(x);
  const ch = smooth(1.2, 1.36, y), pe = 1 - smooth(1.04, 1.18, y);
  if (kind === 6 || (kind === 0 && a > 0.12 && y > 1.36) || (kind === 0 && a > 0.3)) {
    const u = left ? ID.uaL : ID.uaR, s = smooth(0.13, 0.25, a), e = smooth(0.43, 0.55, a), h = smooth(0.74, 0.8, a);
    W[ID.che] = 1 - s; W[u] = s * (1 - e); W[u + 1] = s * e * (1 - h); W[u + 2] = h;
  } else if ((kind === 0 || kind === 7) && y > 1.5) {
    const h = smooth(1.58, 1.72, y); W[ID.hed] = h; W[ID.che] = 1 - h;
  } else if (kind === 0 || kind === 1) {
    if (y > 1) { W[ID.pel] = pe; W[ID.che] = ch * (1 - pe); W[ID.spi] = (1 - ch) * (1 - pe);
      if (kind === 1 && y > 1.36) { const s = 0.45 * smooth(0.15, 0.25, a) * smooth(1.36, 1.46, y); W[ID.che] -= s; W[left ? ID.uaL : ID.uaR] = s; } }
  }
  if (kind >= 2 && kind <= 5 || (kind === 0 && y < 1)) {
    const l = left ? ID.thL : ID.thR, t = smooth(1.08, 0.9, y) * (kind === 2 ? smooth(-0.03, 0.05, a) : 1);
    const k = kind === 2 ? 0 : smooth(0.6, 0.47, y), f = kind === 3 || kind === 4 ? smooth(0.17, 0.09, y) : 0;
    W[ID.pel] = 1 - t; W[l] = t * (1 - k); W[l + 1] = t * k * (1 - f); W[l + 2] = t * k * f;
  }
  return W;
}

function numberTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.font = '900 205px "Arial Black", Oxanium, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#0f0'; g.strokeText('23', 128, 138, 230);
  g.fillStyle = '#f00'; g.fillText('23', 128, 138, 230);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  return t;
}

// key light behind him, cool fill in front: he reads as a glowing-edged silhouette
export const DUNK_LIGHT = {
  uKeyDir: { value: new THREE.Vector3(0.35, 0.5, 0.8).normalize() }, uKeyCol: { value: new THREE.Color(2.7, 1.45, 0.68) },
  uFillDir: { value: new THREE.Vector3(-0.5, 0.65, -0.6).normalize() }, uFillCol: { value: new THREE.Color(0.95, 1.0, 1.3) },
  uAmb: { value: new THREE.Color(0.14, 0.11, 0.2) }, uHit: { value: 0 },
};
export const DUNK_LIT = /* glsl */ `
  uniform vec3 uKeyDir, uKeyCol, uFillDir, uFillCol, uAmb; uniform float uHit;
  vec3 dunkLight(vec3 c, vec3 N, vec3 V, float gloss, float ao) {
    vec3 k = uKeyCol * (1.0 + uHit * 3.0);
    vec3 o = c * (uAmb * (0.6 + 0.4 * N.y) * ao + k * max(dot(N, uKeyDir), 0.0) * (0.4 + 0.6 * ao) + uFillCol * max(dot(N, uFillDir) * 0.75 + 0.25, 0.0) * ao);
    vec3 h1 = normalize(uKeyDir + V), h2 = normalize(uFillDir + V);
    float p = mix(12.0, 90.0, gloss);
    o += (k * pow(max(dot(N, h1), 0.0), p) + uFillCol * pow(max(dot(N, h2), 0.0), p)) * gloss * ao;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    return o + rim * (k * 0.22 * smoothstep(-0.5, 0.6, dot(N, uKeyDir)) + uFillCol * 0.12) * ao;
  }`;

function legendMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...DUNK_LIGHT, tNum: { value: numberTexture() }, uEye: { value: 1 } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec2 aMat; varying vec3 vN, vW, vB, vBN; varying float vK, vAo;
      void main() {
        vB = position; vBN = normal; vK = aMat.x; vAo = aMat.y;
        vec3 objectNormal = normal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        vec3 transformed = position;
        #include <skinning_vertex>
        vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * objectNormal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform sampler2D tNum; uniform float uEye;
      varying vec3 vN, vW, vB, vBN; varying float vK, vAo;
      ${DUNK_LIT}
      float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW), c = vec3(0.17, 0.07, 0.036), e = vec3(0.0);
        const vec3 RED = vec3(0.62, 0.012, 0.02), WHITE = vec3(0.82), BLACK = vec3(0.012);
        float gloss = 0.32, x = abs(vB.x); int k = int(vK + 0.5);
        if (k == 1) {
          c = RED; gloss = 0.1;
          vec2 uv = vec2((vBN.z > 0.0 ? 1.0 : -1.0) * vB.x / 0.27 + 0.5, (vB.y - 1.17) / 0.25);
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 && abs(vBN.z) > 0.25) { vec4 n = texture2D(tNum, uv); c = mix(c, BLACK, n.g); c = mix(c, WHITE, n.r); }
          c = mix(c, WHITE, line(length(vec2((x - 0.255) * 1.05, (vB.y - 1.51) * 0.72)) - 0.1, 0.006));
        } else if (k == 2) {
          c = RED; gloss = 0.14;
          c = mix(c, BLACK, smoothstep(0.045, 0.04, abs(vB.z)) * step(0.13, x)); c = mix(c, WHITE, line(abs(vB.z) - 0.047, 0.005) * step(0.13, x));
          c = mix(c, WHITE, line(vB.y - 0.625, 0.008)); c = mix(c, BLACK, smoothstep(1.045, 1.05, vB.y));
        } else if (k == 3) { c = mix(RED, WHITE, smoothstep(0.0, 0.004, abs(vB.y - 0.075 - vB.z * 0.12) - 0.022)); c = mix(c, BLACK, smoothstep(0.125, 0.13, vB.z)); gloss = 0.5; }
        else if (k == 4) c = WHITE;
        else if (k == 5) c = WHITE * 0.9;
        else if (k == 6) { c = BLACK * 2.0; gloss = 0.05; }
        else if (k == 7) e = vec3(5.0, 2.6, 0.9) * uEye;
        gl_FragColor = vec4(dunkLight(c, N, V, gloss, vAo) + e, 1.0);
      }`,
  });
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const Q = JOINTS.map(() => new THREE.Quaternion());
const BIND = { ua: [1, 0, 0], th: [0, -1, 0] };

export class Legend {
  constructor() {
    const bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;
    const v = new Int16Array(bytes(LEGEND.v)), raw = new Uint8Array(v.buffer), n = v.length / 6;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), mat = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const W = new Float32Array(JOINTS.length);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = v[i * 6 + k] / 15000;
      let x = v[i * 6 + 3] / 32767, y = v[i * 6 + 4] / 32767; const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox < 0 ? -1 : 1); y = (1 - Math.abs(ox)) * (y < 0 ? -1 : 1); }
      const l = Math.hypot(x, y, z); nrm.set([x / l, y / l, z / l], i * 3);
      mat[i * 2] = raw[i * 12 + 10]; mat[i * 2 + 1] = raw[i * 12 + 11] / 255;
      weigh(pos[i * 3], pos[i * 3 + 1], raw[i * 12 + 10], W);
      const top = [...W.keys()].sort((p, q) => W[q] - W[p]).slice(0, 4), sum = top.reduce((s, j) => s + W[j], 0) || 1;
      top.forEach((j, k) => { si[i * 4 + k] = j; sw[i * 4 + k] = W[j] / sum; });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(LEGEND.i)), 1));
    this.bones = JOINTS.map(([name, p, x, y, z]) => {
      const b = new THREE.Bone(); b.name = name;
      if (p < 0) b.position.set(x, y, z); else b.position.set(x - JOINTS[p][2], y - JOINTS[p][3], z - JOINTS[p][4]);
      return b;
    });
    JOINTS.forEach(([, p], i) => { if (p >= 0) this.bones[p].add(this.bones[i]); });
    this.mat = legendMaterial();
    this.mesh = new THREE.SkinnedMesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.add(this.bones[0]);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.root = new THREE.Group();
    this.root.add(this.mesh);
  }

  aim(id, parentQ, bind, dir, twist = 0) {
    // the shortest turn from the bind direction to the wanted one, seen from the parent
    _a.set(...dir).normalize().applyQuaternion(_q.copy(parentQ).invert());
    _b.set(...bind);
    Q[id].copy(parentQ).multiply(_q.setFromUnitVectors(_b, _a));
    if (twist) Q[id].multiply(_q.setFromAxisAngle(_b, twist));
  }

  // pose: { pel, tor, hed: [x, y, z] turns; LA, RA: [upper, fore] directions; LL, RL: [thigh, shin]; twL, twR; ft: [L, R]; hand: [L, R] }
  pose(p) {
    const turn = (id, parent, r) => { Q[id].setFromEuler(_e.set(r[0], r[1], r[2])); if (parent) Q[id].premultiply(parent); };
    turn(ID.pel, null, p.pel);
    turn(ID.spi, Q[ID.pel], p.tor); turn(ID.che, Q[ID.spi], p.tor); turn(ID.hed, Q[ID.che], p.hed);
    for (const [s, A, L, i] of [[1, p.LA, p.LL, 0], [-1, p.RA, p.RL, 1]]) {
      const u = i ? ID.uaR : ID.uaL, t = i ? ID.thR : ID.thL, bu = [s * BIND.ua[0], 0, 0];
      this.aim(u, Q[ID.che], bu, A[0], (i ? p.twR : p.twL) * 0.6);
      this.aim(u + 1, Q[u], bu, A[1], (i ? p.twR : p.twL) * 0.4);
      turn(u + 2, Q[u + 1], [0, 0, -s * p.hand[i]]);
      this.aim(t, Q[ID.pel], BIND.th, L[0]);
      this.aim(t + 1, Q[t], BIND.th, L[1]);
      turn(t + 2, Q[t + 1], [p.ft[i], 0, 0]);
    }
    JOINTS.forEach(([, par], i) => { const b = this.bones[i]; if (par < 0) b.quaternion.copy(Q[i]); else b.quaternion.copy(Q[par]).invert().multiply(Q[i]); });
    this.root.updateMatrixWorld(true);
  }

  // a point in the right palm (world), and optionally which way the hand points
  palm(out, dir = null) {
    const h = this.bones[ID.haR];
    out.set(-0.1, -0.05, 0).applyMatrix4(h.matrixWorld);
    if (dir) dir.set(-1, 0, 0).transformDirection(h.matrixWorld);
    return out;
  }

  dispose() { this.mesh.geometry.dispose(); this.mat.uniforms.tNum.value.dispose(); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
