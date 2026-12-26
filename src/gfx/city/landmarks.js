// The things standing in the city: towers, trees, the bridge and the blimp.
import * as THREE from 'three';
import { SUN_AZ } from '../env.js';
import { ATMOS, LIGHT_UNIFORMS } from '../glsl.js';
import { Builder, KIND, sceneryMaterial } from '../geo.js';
import { canvasTexture, crest, FONT } from '../textures.js';
import { SEA, rnd, clamp, smooth, h2, noise, shore, heightAt } from './terrain.js';
import { heroGeometries, HEROES, KEEP_CLEAR } from './skyline.js';
import { TOWER_VERT, TOWER_FRAG, TREE_FRAG } from './shaders.js';

function towerGeometries() {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  // three setbacks
  const stack = (parts) => {
    const pos = [], nrm = [], idx = [];
    for (const [w, y0, y1, d] of parts) {
      const g = new THREE.BoxGeometry(w, y1 - y0, d || w).translate(0, (y0 + y1) / 2, 0);
      const o = pos.length / 3;
      pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array);
      for (const i of g.index.array) idx.push(i + o);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    return g;
  };
  const step = stack([[1, 0, 0.55], [0.78, 0.55, 0.8], [0.52, 0.8, 0.95], [0.06, 0.95, 1.12]]);
  const slab = stack([[1, 0, 1, 0.45], [0.3, 0, 1.06, 0.5]]);
  const round = new THREE.CylinderGeometry(0.44, 0.5, 1, 20, 1).translate(0, 0.5, 0);
  for (const g of [box, round]) g.deleteAttribute('uv');
  return [box, step, slab, round];
}

export const landmarks = {
  buildTowers(quality) {
    const kinds = towerGeometries().map((geo) => ({ geo, m: [], s: [] }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const c0 = Math.cos(0.349), s0 = Math.sin(0.349);
    const cell = [96, 72];
    // downtown clusters, given by angle from the sunset direction and distance
    const hubs = [[0.95, 560, 1.0, 230], [-0.92, 640, 0.9, 260], [2.2, 620, 0.8, 330], [-2.3, 700, 0.7, 300], [3.1, 900, 0.6, 380]]
      .map(([a, r, h, w]) => ({ x: Math.cos(SUN_AZ + a) * r, z: Math.sin(SUN_AZ + a) * r, h, w }));
    const R = quality === 'low' ? 900 : 1400;
    for (let i = -16; i <= 16; i++) for (let j = -21; j <= 21; j++) {
      if (h2(i + 503, j + 503) > 2) continue;
      const lots = quality === 'low' ? 1 : 2;
      for (let k = 0; k < lots; k++) {
        const gx = (i + 0.5) * cell[0] + (k ? 21 : -21) * (lots > 1 ? 1 : 0) + (rnd() - 0.5) * 6, gz = (j + 0.5) * cell[1] + (rnd() - 0.5) * 12;
        const x = gx * c0 + gz * s0, z = -gx * s0 + gz * c0;
        const r = Math.hypot(x, z);
        if (r < 205 || r > R) continue;
        const az = Math.atan2(z, x);
        if (r > shore(az) - 45) continue;
        // keep a clear corridor behind both goals: the night show is filmed from there
        if (Math.abs(x) < 75 && Math.abs(z) < 520) continue;
        if (KEEP_CLEAR.some(([a, b, d]) => Math.hypot(x - a, z - b) < d)) continue;
        const hill = heightAt(x, z);
        if (hill > 14) continue;
        let hub = 0;
        for (const h of hubs) hub = Math.max(hub, h.h * Math.exp(-((x - h.x) ** 2 + (z - h.z) ** 2) / (h.w * h.w)));
        const near = smooth(205, 330, r);
        const u = rnd();
        if (u < 0.12) continue;
        const hgt = (14 + rnd() * 26 + hub * (50 + rnd() * rnd() * 190)) * (0.45 + 0.55 * near);
        const w = 20 + rnd() * 14, d = 20 + rnd() * 20;
        const kind = hgt > 70 ? [0, 1, 1, 2, 3][Math.floor(rnd() * 5)] : rnd() < 0.86 ? 0 : 3;
        Q.setFromAxisAngle(UP, 0.349);
        M.compose(P.set(x, hill - 0.5, z), Q, Sc.set(kind === 3 ? Math.min(w, d) : w, hgt, kind === 3 ? Math.min(w, d) : d));
        kinds[kind].m.push(M.clone());
        kinds[kind].s.push(rnd(), rnd(), 0.25 + rnd() * 0.5, hgt > 80 ? rnd() : 1);
      }
    }
    for (const [name, geo] of Object.entries(heroGeometries())) {
      const k = { geo, m: [], s: [] };
      for (const [kind, x, z, w, h, crown, tint] of HEROES) if (kind === name) {
        Q.setFromAxisAngle(UP, x * 0.013);
        k.m.push(M.compose(P.set(x, Math.max(-6, heightAt(x, z) - 1), z), Q, Sc.set(w, h, w)).clone());
        k.s.push(rnd(), tint, 0.42, crown);
      }
      kinds.push(k);
    }
    const mat = new THREE.ShaderMaterial({ vertexShader: TOWER_VERT, fragmentShader: TOWER_FRAG, uniforms: LIGHT_UNIFORMS });
    this.towers = [];
    for (const k of kinds) {
      if (!k.m.length) continue;
      const mesh = new THREE.InstancedMesh(k.geo, mat, k.m.length);
      k.m.forEach((m, i) => mesh.setMatrixAt(i, m));
      k.geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(k.s), 4));
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.towers.push(mesh);
      this.res.push(k.geo);
    }
    this.res.push(mat);
  },

  buildTrees(quality) {
    const b = new Builder();
    b.look([0.09, 0.055, 0.03], { gloss: 0, kind: 0 });
    b.bar([0, 0, 0], [0, 2.6, 0], 0.22, 0.13, 6);
    const blob = (x, y, z, r, sq) => {
      const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
      const o = b.pos.length / 3;
      b.look([0.045, 0.1, 0.022], { kind: 1 });
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
        const k = 0.84 + 0.32 * noise(vx * 1.6 / r + x * 3 + 20, vy * 1.6 / r + vz * 1.3 / r + 20);
        const nx = vx / r, ny = vy / r, nz = vz / r;
        b.vert([x + vx * k, y + vy * k * sq, z + vz * k], [nx, ny * 0.9 + 0.12, nz], b.color, 0.45 + 0.55 * clamp((y + vy - 2.0) / 4.5, 0, 1));
      }
      for (let i = 0; i < p.count; i++) b.idx.push(o + i);
    };
    blob(0, 4.6, 0, 2.0, 0.92); blob(1.1, 3.7, 0.5, 1.35, 0.85); blob(-1.0, 3.9, -0.6, 1.4, 0.85); blob(0.1, 3.5, -1.2, 1.2, 0.8);
    const geo = b.build();
    const max = quality === 'high' ? 640 : quality === 'medium' ? 380 : 160;
    const mat = new THREE.ShaderMaterial({ vertexShader: sceneryMaterial().vertexShader, fragmentShader: TREE_FRAG, uniforms: LIGHT_UNIFORMS });
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    const col = new THREE.Color();
    let n = 0, guard = 0;
    while (n < max && guard++ < 20000) {
      let x, z;
      if (n < max * 0.4) { // avenues round the plaza
        const k = n % 64, ring = Math.floor(n / 64);
        const a = (k / 64) * Math.PI * 2 + ring * 0.05, r = 142 + ring * 11 + (rnd() - 0.5) * 2;
        x = Math.cos(a) * r; z = Math.sin(a) * r / 0.92;
      } else { const a = rnd() * Math.PI * 2, r = 165 + rnd() * rnd() * 700; x = Math.cos(a) * r; z = Math.sin(a) * r; }
      const az = Math.atan2(z, x);
      if (Math.hypot(x, z) > shore(az) - 12 || (Math.abs(x) < 16 && Math.abs(z) < 420)) { if (n < max * 0.4) { M.makeScale(0, 0, 0); mesh.setMatrixAt(n, M); mesh.setColorAt(n++, col.setRGB(1, 1, 1)); } continue; }
      const s = 1.1 + rnd() * 1.1;
      M.compose(P.set(x, heightAt(x, z) - 0.1, z), Q.setFromAxisAngle(UP, rnd() * 6.28), Sc.set(s, s * (0.9 + rnd() * 0.35), s));
      mesh.setMatrixAt(n, M);
      const t = rnd();
      mesh.setColorAt(n, col.setRGB(0.75 + t * 0.8, 0.85 + rnd() * 0.4, 0.7 + rnd() * 0.5));
      n++;
    }
    mesh.count = n;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    this.group.add(mesh);
    this.trees = mesh;
    this.res.push(geo, mat);
  },

  // suspension bridge across the bay, silhouetted against the sunset
  buildBridge() {
    const b = new Builder();
    const dir = SUN_AZ - 0.34, D = 980;
    const cx = Math.cos(dir) * D, cz = Math.sin(dir) * D;
    const along = dir + Math.PI / 2 + 0.35, ax = Math.cos(along), az = Math.sin(along);
    const P = (t, y, side = 0) => [cx + ax * t - az * side, y, cz + az * t + ax * side];
    const deckY = 46, topY = 205, T = 330;
    b.look([0.5, 0.085, 0.035], { gloss: 0.35, kind: KIND.METAL });
    for (const t of [-T, T]) for (const sd of [-11, 11]) {
      const p = P(t, SEA - 4, sd);
      b.box(p[0], p[1], p[2], 9, topY - SEA + 4, 7, -along);
    }
    for (const t of [-T, T]) for (const y of [deckY - 6, 110, 158, topY - 8]) { const p = P(t, y); b.box(p[0], p[1], p[2], 6, 6, 24, -along); }
    const cable = (t) => { const k = Math.abs(t) <= T ? 1 - (t / T) ** 2 : null; return k !== null ? topY - k * (topY - deckY - 10) : topY - ((Math.abs(t) - T) / 330) * (topY - deckY); };
    for (const sd of [-11, 11]) {
      for (let t = -660; t < 660; t += 22) {
        b.bar(P(t, cable(t), sd), P(t + 22, cable(t + 22), sd), 0.9, 0.9, 5);
        if (Math.abs(t) < 655) b.bar(P(t, deckY, sd), P(t, cable(t), sd), 0.28, 0.28, 3);
      }
    }
    const p = P(0, deckY - 4);
    b.box(p[0], p[1], p[2], 1500, 5, 24, -along);
    b.look([1, 0.7, 0.4], { emit: 3 });
    for (let t = -690; t < 690; t += 30) for (const sd of [-12, 12]) { const q = P(t, deckY + 7, sd); b.box(q[0], q[1], q[2], 1.6, 1.6, 1.6); }
    b.look([1, 0.08, 0.04], { emit: 9 });
    for (const t of [-T, T]) { const q = P(t, topY + 1); b.box(q[0], q[1], q[2], 3, 3, 3); }
    const m = new THREE.Mesh(b.build(), sceneryMaterial());
    m.renderOrder = 4;
    this.group.add(m);
    this.bridge = m;
    this.res.push(m.geometry, m.material);
  },

  buildBlimp() {
    const g = this.blimp = new THREE.Group();
    const b = new Builder();
    b.look([0.82, 0.84, 0.88], { gloss: 0.45 });
    const L = 19, R = 5.4;
    b.surface((u, v) => {
      const a = u * Math.PI * 2, t = (v * 2 - 1) * 0.9999;
      const r = R * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.35), 0.55);
      return [t * L, Math.cos(a) * r, Math.sin(a) * r];
    }, 32, 26, { closeU: true, flip: false, colorOf: (u, v) => (v > 0.1 && v < 0.16 ? [0.85, 0.2, 0.02] : v > 0.18 && v < 0.21 ? [0.02, 0.16, 0.75] : [0.8, 0.82, 0.86]) });
    b.look([0.1, 0.12, 0.16], { gloss: 0.6 });
    b.box(1.5, -R - 1.9, 0, 6.5, 2.0, 2.1);
    b.look([1, 0.8, 0.5], { emit: 2 });
    b.box(1.5, -R - 1.2, 0, 5.8, 0.6, 2.16);
    b.look([0.02, 0.16, 0.75], { gloss: 0.4 });
    for (const [y, z, sy, sz] of [[2.2, 0, 4.6, 0.35], [-6.8, 0, 4.6, 0.35]]) b.box(-L + 3, y, z, 5, sy, sz);
    for (const z of [-4.5, 4.5]) b.box(-L + 3, -0.2, z, 5, 0.35, 4.6);
    const body = new THREE.Mesh(b.build(), sceneryMaterial({ side: THREE.DoubleSide }));
    g.add(body);
    this.res.push(body.geometry, body.material);
    // LED panel on both flanks
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#020818'; x.fillRect(0, 0, 1024, 256);
    crest(x, 130, 128, 96);
    x.fillStyle = '#fff'; x.font = `800 112px ${FONT}`; x.textBaseline = 'middle'; x.fillText('ROCKET ARENA', 250, 136, 740);
    this.blimpTex = canvasTexture(c);
    const pm = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vW; uniform sampler2D tMap; ${ATMOS} void main() { gl_FragColor = vec4(applyHaze(texture2D(tMap, vUv).rgb * 1.8 * uLamps, vW - cameraPosition), 1.0); }`,
      uniforms: { ...LIGHT_UNIFORMS, tMap: { value: this.blimpTex } },
    });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), pm);
      p.position.set(1, 0.2, s * (R + 0.05));
      if (s < 0) p.rotation.y = Math.PI;
      g.add(p);
      this.res.push(p.geometry);
    }
    this.res.push(pm);
    this.group.add(g);
  },
};
