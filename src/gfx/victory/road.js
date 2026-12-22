// The road that builds itself up into the sky, and where a car on it is at any moment.
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../../config.js';
import { HZ, GD, GH, ROAD, ROAD_W, START_Z, V_MAX, ACCEL, T_DRIVE, litMaterial } from './shared.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

function roadTextures(team) {
  const tc = TEAM_COLORS[team];
  const mk = () => { const c = document.createElement('canvas'); c.width = 256; c.height = 512; return c; };
  const base = mk(), glow = mk();
  const g = base.getContext('2d'), e = glow.getContext('2d');
  g.fillStyle = '#25282e';
  g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2500; i++) {
    const v = 30 + Math.random() * 40;
    g.fillStyle = `rgb(${v},${v},${v + 4})`;
    g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }
  e.fillStyle = '#000';
  e.fillRect(0, 0, 256, 512);
  for (const ctx of [g, e]) {
    ctx.fillStyle = ctx === g ? '#d8dde6' : '#9aa6b8';
    ctx.fillRect(12, 0, 7, 512);
    ctx.fillRect(237, 0, 7, 512);
    ctx.fillStyle = ctx === g ? tc.css : '#fff';
    for (const y0 of [60, 316]) {
      ctx.beginPath();
      ctx.moveTo(128, y0); ctx.lineTo(196, y0 + 70); ctx.lineTo(196, y0 + 120); ctx.lineTo(128, y0 + 50);
      ctx.lineTo(60, y0 + 120); ctx.lineTo(60, y0 + 70);
      ctx.closePath();
      ctx.fill();
    }
  }
  const out = [base, glow].map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  });
  return out;
}

export const road = {
  // ------------------------------------------------------------------ road
  buildRoad() {
    const pts = ROAD.map(([x, y, z]) => this.P(x, y, z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    curve.arcLengthDivisions = 3000;
    const L = curve.getLength();
    const n = Math.ceil(L / 40);
    const samples = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = curve.getPointAt(u);
      const T = curve.getTangentAt(u).normalize();
      samples.push({ s: u * L, p, T, U: new THREE.Vector3(), R: new THREE.Vector3(), bank: 0 });
    }
    // banking from the horizontal curvature
    for (let i = 0; i <= n; i++) {
      const a = samples[Math.max(0, i - 3)], b = samples[Math.min(n, i + 3)];
      const R = _v.crossVectors(samples[i].T, UP).normalize();
      const k = _w.subVectors(b.T, a.T).dot(R) / Math.max(1, b.s - a.s);
      samples[i].k = k;
    }
    for (let i = 0; i <= n; i++) {
      let acc = 0, cnt = 0;
      for (let j = Math.max(0, i - 25); j <= Math.min(n, i + 25); j++) { acc += samples[j].k; cnt++; }
      const bank = THREE.MathUtils.clamp((acc / cnt) * 9000, -0.5, 0.5);
      const sm = samples[i];
      sm.R.crossVectors(sm.T, UP).normalize();
      sm.U.crossVectors(sm.R, sm.T).normalize();
      const c = Math.cos(bank), sn = Math.sin(bank);
      const U = sm.U.clone(), R = sm.R.clone();
      sm.U.copy(U).multiplyScalar(c).addScaledVector(R, sn);
      sm.R.copy(R).multiplyScalar(c).addScaledVector(U, -sn);
    }
    this.samples = samples;
    this.roadLen = L;
    this.groundLen = HZ + GD + GH - START_Z;
    this.totalLen = this.groundLen + L;
    this.roadEnd = samples[n];

    // geometry: deck, frame with rails, LED strips
    const tc = TEAM_COLORS[this.team];
    this.reveal = { value: 0 };
    const glowCol = { value: new THREE.Color(tc.light).multiplyScalar(1.5) };
    const [map, emap] = roadTextures(this.team);
    const W = ROAD_W;
    const emit = (k) => new THREE.Color(tc.main).multiplyScalar(k);
    const deckMat = litMaterial({ map, glow: emap, emit: emit(1.6), reveal: this.reveal, revealCol: glowCol, gloss: 0.5 });
    const frameMat = litMaterial({ color: 0x23272e, reveal: this.reveal, revealCol: glowCol, gloss: 1 });
    const ledMat = litMaterial({ color: 0, emit: new THREE.Color(tc.light).multiplyScalar(2.6), reveal: this.reveal, revealCol: glowCol });
    this.roadTex = [map, emap];
    this.roadMats = [deckMat, frameMat, ledMat];
    this.road = new THREE.Group();
    this.road.add(
      new THREE.Mesh(this.sweep([[-W, 0], [W, 0]], 1200), deckMat),
      new THREE.Mesh(this.sweep([[-W + 22, 1], [-W + 22, 40], [-W - 4, 40], [-W - 4, -55], [W + 4, -55], [W + 4, 40], [W - 22, 40], [W - 22, 1]], 900), frameMat),
      new THREE.Mesh(this.sweep([[-W - 2, 41.5], [-W + 20, 41.5]], 900), ledMat),
      new THREE.Mesh(this.sweep([[W - 20, 41.5], [W + 2, 41.5]], 900), ledMat),
      new THREE.Mesh(this.sweep([[-W - 5, 8], [-W - 5, 24]], 900), ledMat),
      new THREE.Mesh(this.sweep([[W + 5, 24], [W + 5, 8]], 900), ledMat),
    );
    for (const m of this.road.children) { m.frustumCulled = false; }
    this.group.add(this.road);
  },

  // extrude a cross-section (lateral, up) in uu along the road
  sweep(profile, vLen) {
    const N = this.samples.length, M = profile.length;
    const pos = new Float32Array(N * M * 3), uv = new Float32Array(N * M * 2), aS = new Float32Array(N * M);
    for (let i = 0; i < N; i++) {
      const sm = this.samples[i];
      for (let j = 0; j < M; j++) {
        const [a, b] = profile[j];
        const k = i * M + j;
        // R points right; the profile's lateral axis is right-positive
        pos[k * 3] = (sm.p.x + sm.R.x * a + sm.U.x * b) * S;
        pos[k * 3 + 1] = (sm.p.y + sm.R.y * a + sm.U.y * b) * S;
        pos[k * 3 + 2] = (sm.p.z + sm.R.z * a + sm.U.z * b) * S;
        uv[k * 2] = M === 2 ? j : j / (M - 1);
        uv[k * 2 + 1] = sm.s / vLen;
        aS[k] = sm.s;
      }
    }
    const idx = [];
    for (let i = 0; i < N - 1; i++) {
      for (let j = 0; j < M - 1; j++) {
        const a = i * M + j, b = (i + 1) * M + j, c = (i + 1) * M + j + 1, d = i * M + j + 1;
        idx.push(a, b, d, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  },

  // position/orientation along the whole drive (ground run + road), s in uu
  frameAt(s, out) {
    if (s < this.groundLen) {
      out.p.set(0, 0, this.s * (START_Z + s));
      out.T.set(0, 0, this.s);
      out.U.set(0, 1, 0);
      out.R.crossVectors(out.T, UP).normalize();
      return out;
    }
    const sr = s - this.groundLen;
    const smp = this.samples;
    const f = sr / (this.roadLen / (smp.length - 1));
    if (f >= smp.length - 1) {
      const e = smp[smp.length - 1];
      out.p.copy(e.p).addScaledVector(e.T, sr - this.roadLen);
      out.T.copy(e.T); out.U.copy(e.U); out.R.copy(e.R);
      return out;
    }
    const i = Math.floor(f), k = f - i;
    const a = smp[i], b = smp[i + 1];
    out.p.lerpVectors(a.p, b.p, k);
    out.T.lerpVectors(a.T, b.T, k).normalize();
    out.U.lerpVectors(a.U, b.U, k).normalize();
    out.R.lerpVectors(a.R, b.R, k).normalize();
    return out;
  },

  // distance travelled at cinematic time t
  driveDist(t) {
    const tt = Math.max(0, t - T_DRIVE);
    const ta = V_MAX / ACCEL;
    if (tt < ta) return 0.5 * ACCEL * tt * tt;
    return 0.5 * ACCEL * ta * ta + V_MAX * (tt - ta);
  },

  driveSpeed(t) {
    const tt = Math.max(0, t - T_DRIVE);
    return Math.min(V_MAX, ACCEL * tt);
  },

  timeAt(dist) {
    const ta = V_MAX / ACCEL;
    const da = 0.5 * ACCEL * ta * ta;
    if (dist < da) return T_DRIVE + Math.sqrt((2 * dist) / ACCEL);
    return T_DRIVE + ta + (dist - da) / V_MAX;
  },
};
