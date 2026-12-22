// The stands and what rises above them: roof, floodlight masts, screens and flags.
import * as THREE from 'three';
import { ATMOS, LIGHT_UNIFORMS } from '../glsl.js';
import { Builder, KIND, sceneryMaterial } from '../geo.js';
import { ScreenTexture, flagTexture } from '../textures.js';
import { Crowd } from '../crowd.js';
import { HX, HZ, GH, GD, GAP, mix3, teamMix, outline, sweep, inGap } from './shape.js';
import { WALL_VERT, BOARD_FRAG, FLAG_VERT, FLAG_FRAG } from './shaders.js';

export const stands = {
  // ---------------------------------------------------------------- stands, roofs, screens
  buildStands() {
    const b = this.shell;
    const ring = outline(3.2, 12);
    const crowd = this.crowd = new Crowd(this.quality);
    const conc = [0.2, 0.205, 0.215], dark = [0.035, 0.038, 0.045];
    const seat = (x, y, z) => mix3(teamMix(z), [0.05, 0.055, 0.07], 0.25);

    // ---- lower bowl all the way round
    const LO = 1.3, LY = 3.55, N = 17, D = 0.86, R = 0.44;
    b.look(dark, { gloss: 0.3, kind: KIND.METAL });
    sweep(b, ring, [[0.14, 3.4], [LO, 3.4]], { skip: inGap });
    for (let k = 0; k < N; k++) {
      const o = LO + k * D, y = LY + k * R;
      b.look([0.1, 0.1, 0.1], { gloss: 0.18, kind: KIND.SEATS });
      sweep(b, ring, [[o, y - R + 0.02], [o, y + 0.34]], { skip: inGap, colorOf: seat, ao: [0.35, 0.9] });
      b.look(conc, { kind: KIND.CONCRETE });
      sweep(b, ring, [[o, y + 0.02], [o + D, y + 0.02]], { skip: inGap, ao: [0.75, 0.4] });
      crowd.addRing(ring, o + 0.42, y + 0.02, k, inGap);
    }
    const TO = LO + N * D, TY = LY + N * R; // top of the lower bowl (about 15.9 m back, 11 m up)
    b.look([0.13, 0.135, 0.15], { kind: KIND.CONCRETE });
    sweep(b, ring, [[TO, TY - R], [TO, TY + 0.1], [TO + 3.4, TY + 0.1]], { skip: inGap, ao: [0.5, 1, 0.7] });
    // concourse wall with a warm light line, then the rim and the outer shell
    b.look([0.07, 0.075, 0.085], { gloss: 0.4, kind: KIND.METAL });
    sweep(b, ring, [[TO + 3.4, TY + 0.1], [TO + 3.4, TY + 2.7], [TO + 4.2, TY + 3.0], [TO + 5.0, TY + 2.7]], { skip: inGap, ao: [0.5, 1, 1, 1] });
    b.look([1.0, 0.72, 0.42], { emit: 2.4 });
    sweep(b, ring, [[TO + 3.36, TY + 2.35], [TO + 3.36, TY + 2.5]], { skip: inGap });
    const rimCol = (x, y, z) => { const t = teamMix(z); return [t[0] * 1.5 + 0.02, t[1] * 1.5 + 0.02, t[2] * 1.5 + 0.02]; };
    b.look([1, 1, 1], { emit: 3.2 });
    sweep(b, ring, [[TO + 3.9, TY + 2.96], [TO + 4.2, TY + 3.08], [TO + 4.5, TY + 2.96]], { skip: inGap, colorOf: rimCol });
    b.look([0.3, 0.31, 0.33], { gloss: 0.45, kind: KIND.FACADE });
    sweep(b, ring, [[TO + 5.0, TY + 2.7], [TO + 7.2, 6.5], [TO + 6.4, 0], [TO + 6.4, -0.6]], { skip: inGap });

    // ---- the opening behind each goal: side walls, a floor, a header screen and a sliding gate
    this.gates = [];
    for (const s of [-1, 1]) {
      const z0 = HZ, z1 = HZ + TO + 6.4;
      for (const sx of [-1, 1]) {
        b.look([0.06, 0.065, 0.075], { gloss: 0.45, kind: KIND.METAL });
        // stepped cheek of the bowl
        for (let k = 0; k < N; k++) {
          const o0 = z0 + LO + k * D, y = LY + k * R + 0.36, X = sx * GAP;
          const q = [[X, 0, s * o0], [X, 0, s * (o0 + D)], [X, y, s * (o0 + D)], [X, y, s * o0]];
          if (s * sx > 0) b.quad(q[0], q[1], q[2], q[3]); else b.quad(q[3], q[2], q[1], q[0]);
        }
        const X = sx * GAP, zb = z0 + TO;
        const q = [[X, 0, s * zb], [X, 0, s * z1], [X, TY + 2.7, s * z1], [X, TY + 2.7, s * zb]];
        if (s * sx > 0) b.quad(q[0], q[1], q[2], q[3]); else b.quad(q[3], q[2], q[1], q[0]);
        // glowing edge
        const c = teamMix(s * 50).map((v) => v * 1.6 + 0.02);
        b.look(c, { emit: 6 });
        for (let k = 0; k < N; k += 1) { const o0 = z0 + LO + k * D, y = LY + k * R + 0.4; b.box(sx * (GAP + 0.05), y, s * (o0 + D / 2), 0.1, 0.07, D + 0.02); }
      }
      b.look([0.05, 0.055, 0.06], { kind: KIND.ASPHALT });
      b.box(0, -0.6, s * ((z0 + GD + z1) / 2 + 4), GAP * 2, 0.59, z1 - z0 - GD + 8);
      // header over the goal: LED wall
      const hz = s * (HZ + GD + 1.6);
      b.look([0.05, 0.055, 0.065], { gloss: 0.5, kind: KIND.METAL });
      b.box(0, GH + 0.5, hz + s * 0.5, GAP * 2, 5.4, 0.9);
      const hd = new THREE.PlaneGeometry(GAP * 2 - 1, 4.4);
      const hu = hd.attributes.uv; for (let i = 0; i < hu.count; i++) hu.setXY(i, hu.getX(i) * (GAP * 2 - 1), hu.getY(i));
      const hm = this.add(hd, new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: BOARD_FRAG, uniforms: { ...this.boardU, uMetres: { value: 88 }, uGain: { value: 1.05 }, uScroll: { value: s > 0 ? 0.75 : 0.0 } } }));
      hm.position.set(0, GH + 3.2, hz - s * 0.02);
      if (s > 0) hm.rotation.y = Math.PI;
      // gate the victory road drives out through: it sinks into the ground
      const gb = new Builder();
      gb.look([0.07, 0.075, 0.09], { gloss: 0.6, kind: KIND.METAL });
      gb.box(0, 0, 0, GAP * 2, GH + 0.6, 0.5);
      const gc = teamMix(s * 50).map((v) => v * 1.5 + 0.02);
      gb.look(gc, { emit: 4 });
      for (let k = 0; k < 5; k++) for (const sx of [-1, 1]) {
        // big chevrons
        const y = 0.7 + k * 1.15, w = 5.5;
        for (const f of [-1, 1]) {
          const z = f * 0.27;
          const q = [[0, y + 0.95, z], [sx * w, y, z], [sx * w, y + 0.28, z], [0, y + 1.23, z]];
          if (sx * f < 0) gb.quad(q[0], q[1], q[2], q[3]); else gb.quad(q[3], q[2], q[1], q[0]);
        }
      }
      const gate = this.add(gb.build(), sceneryMaterial());
      gate.position.set(0, 0, s * (HZ + GD + 3.4));
      this.gates.push(gate);
    }

    // ---- long-side grandstands: upper deck, ribbon board and canopy
    const M = 14, UD = 0.95, UR = 0.66, UO = HX + TO - 0.6, UY = TY + 3.6;
    const half = (k) => 45 - Math.pow(k / M, 1.6) * 13;
    for (const sx of [-1, 1]) {
      const dir = sx > 0 ? -1 : 1; // faces the pitch
      const q4 = (a, bb, c, d) => (sx > 0 ? b.quad(a, bb, c, d) : b.quad(d, c, bb, a));
      // underside and fascia
      const h0 = half(0);
      b.look([0.05, 0.055, 0.065], { gloss: 0.35, kind: KIND.METAL });
      q4([sx * UO, UY - 1.6, h0], [sx * (UO + 16), UY - 1.0, h0], [sx * (UO + 16), UY - 1.0, -h0], [sx * UO, UY - 1.6, -h0]);
      b.look([1.0, 0.75, 0.48], { emit: 3.0 });
      for (let i = -9; i <= 9; i++) b.box(sx * (UO + 2.0), UY - 1.72, i * 4.6, 0.5, 0.1, 2.4);
      for (let k = 0; k < M; k++) {
        const x0 = sx * (UO + 0.4 + k * UD), x1 = sx * (UO + 0.4 + (k + 1) * UD), y = UY + k * UR, w = half(k), wn = half(k + 1);
        b.look([0.1, 0.1, 0.1], { gloss: 0.18, kind: KIND.SEATS });
        // riser with seats: colour runs blue to orange along the stand
        const segs = 12;
        for (let i = 0; i < segs; i++) {
          const za = w - (2 * w * i) / segs, zb = w - (2 * w * (i + 1)) / segs;
          b.color = seat(0, 0, (za + zb) / 2);
          q4([x0, y - UR + 0.02, za], [x0, y - UR + 0.02, zb], [x0, y + 0.34, zb], [x0, y + 0.34, za]);
        }
        b.look(conc, { kind: KIND.CONCRETE });
        q4([x0, y + 0.02, w], [x0, y + 0.02, -w], [x1, y + 0.02, -w], [x1, y + 0.02, w]);
        // side cheeks follow the curve of the deck
        b.look([0.09, 0.095, 0.11], { gloss: 0.4, kind: KIND.METAL });
        for (const sz of [-1, 1]) {
          const A = [x0, UY - 1.4, sz * w], B = [x1, UY - 1.4, sz * wn], C = [x1, y + 0.36 + UR, sz * wn], E = [x0, y + 0.36, sz * w];
          if (sx * sz > 0) b.quad(B, A, E, C); else b.quad(A, B, C, E);
        }
        crowd.addRow(sx * (UO + 0.4 + k * UD + 0.46), y + 0.02, w - 0.6, dir, k + 20);
      }
      const BX = UO + 0.4 + M * UD, BY = UY + M * UR, hb = half(M);
      b.look([0.08, 0.085, 0.1], { gloss: 0.4, kind: KIND.METAL });
      q4([sx * BX, BY - UR, hb], [sx * BX, BY - UR, -hb], [sx * BX, BY + 3.2, -hb], [sx * BX, BY + 3.2, hb]);
      // outer face of the grandstand
      b.look([0.3, 0.31, 0.33], { gloss: 0.45, kind: KIND.FACADE });
      b.surface((u, v) => {
        const z = (u * 2 - 1) * (h0 + 1), k = v;
        const bulge = Math.sin(k * Math.PI) * 2.2;
        return [sx * (BX + 1.2 + bulge + (1 - Math.abs(u * 2 - 1) ** 4) * 1.5), TY + 1 + k * (BY + 3.4 - TY - 1), z];
      }, 24, 6, { flip: sx > 0 });
      // ribbon board
      const rb = new THREE.PlaneGeometry(h0 * 2, 1.15);
      const ru = rb.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i) * h0 * 2, ru.getY(i));
      const rm = this.add(rb, new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: BOARD_FRAG, uniforms: { ...this.boardU, uMetres: { value: 62 }, uGain: { value: 1.35 } } }));
      rm.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      rm.position.set(sx * (UO - 0.02), UY - 0.95, 0);
      b.look([0.06, 0.065, 0.075], { gloss: 0.5, kind: KIND.METAL });
      q4([sx * UO, UY - 1.6, h0], [sx * UO, UY - 1.6, -h0], [sx * UO, UY + 0.4, -h0], [sx * UO, UY + 0.4, h0]);
      q4([sx * UO, UY + 0.4, h0], [sx * UO, UY + 0.4, -h0], [sx * (UO + 0.4), UY + 0.4, -h0], [sx * (UO + 0.4), UY + 0.4, h0]);

      this.canopy(b, sx, BX, BY);
    }

    this.buildMasts(b);
    this.buildScreens(b);
    crowd.build();
    this.group.add(crowd.mesh);
    this.shellMesh = this.add(b.build(), sceneryMaterial());
    this.standTop = [TO, TY];
    this.shell = null;
  },

  canopy(b, sx, BX, BY) {
    const L = 53, back = BX + 3.5, crest = BY + 9.2;
    // planform: a long shallow arc that reaches out over the edge of the pitch
    const front = (u) => HX + 3.6 + Math.pow(Math.abs(u), 2.4) * 13;
    const f = (u, v, lift) => {
      const q = u * 2 - 1;
      const xf = front(q), xb = back + 1.5 - Math.pow(Math.abs(q), 3) * 4;
      const x = xb + (xf - xb) * v;
      const y = BY + 3.4 + Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.55) * (crest - BY - 3.4) - Math.pow(Math.abs(q), 2.2) * 4.6 - v * v * 1.6 + lift;
      return [sx * x, y, q * L];
    };
    b.look([0.78, 0.79, 0.82], { gloss: 0.35, kind: KIND.PLAIN });
    b.surface((u, v) => f(u, v, 0.55), 40, 9, { flip: sx < 0 });
    b.look([0.16, 0.17, 0.2], { gloss: 0.3, kind: KIND.METAL });
    b.surface((u, v) => f(u, v, 0), 40, 9, { flip: sx > 0 });
    // lip with a team-coloured light line
    const lip = 40;
    for (let i = 0; i < lip; i++) {
      const a0 = f(i / lip, 1, 0), a1 = f((i + 1) / lip, 1, 0), c0 = f(i / lip, 1, 0.55), c1 = f((i + 1) / lip, 1, 0.55);
      b.look([0.5, 0.52, 0.56], { gloss: 0.6, kind: KIND.METAL });
      if (sx > 0) b.quad(a1, a0, c0, c1); else b.quad(a0, a1, c1, c0);
      const t = teamMix((a0[2] + a1[2]) / 2).map((v) => v * 1.5 + 0.02);
      b.look(t, { emit: 6 });
      b.bar([a0[0] - sx * 0.05, a0[1] - 0.05, a0[2]], [a1[0] - sx * 0.05, a1[1] - 0.05, a1[2]], 0.07, 0.07, 5);
    }
    // ribs and purlins under the roof
    b.look([0.5, 0.52, 0.56], { gloss: 0.5, kind: KIND.METAL });
    const ribs = 13;
    for (let i = 0; i <= ribs; i++) {
      const u = i / ribs;
      for (let k = 0; k < 7; k++) {
        const p = f(u, k / 7, -0.35), q = f(u, (k + 1) / 7, -0.35), pl = f(u, k / 7, -1.7 + k * 0.17), ql = f(u, (k + 1) / 7, -1.7 + (k + 1) * 0.17);
        b.bar(p, q, 0.12, 0.12, 5);
        b.bar(pl, ql, 0.1, 0.1, 5);
        b.bar(k % 2 ? p : pl, k % 2 ? ql : q, 0.06, 0.06, 4);
      }
      // column at the back
      const t = f(u, 0.02, 0);
      b.bar([t[0] + sx * 1.2, 0, t[2]], [t[0], t[1], t[2]], 0.38, 0.28, 8);
    }
    for (const v of [0.35, 0.7]) for (let i = 0; i < ribs; i++) b.bar(f(i / ribs, v, -0.5), f((i + 1) / ribs, v, -0.5), 0.08, 0.08, 4);
    // floodlight rows hung along the front edge
    this.lampSpots = this.lampSpots || [];
    for (const [v, n] of [[0.955, 30], [0.8, 24]]) {
      for (let i = 0; i < n; i++) {
        const u = 0.05 + (0.9 * (i + 0.5)) / n;
        const p = f(u, v, -0.75), p2 = f(u + 0.01, v, -0.75);
        const yaw = Math.atan2(p2[0] - p[0], p2[2] - p[2]);
        b.look([0.05, 0.05, 0.06], { gloss: 0.4 });
        b.box(p[0], p[1] - 0.12, p[2], 0.75, 0.22, 1.7, yaw);
        b.look([1.0, 0.93, 0.8], { emit: 15 });
        b.box(p[0] - sx * 0.04, p[1] - 0.2, p[2], 0.6, 0.08, 1.5, yaw);
      }
    }
  },

  // tall curved masts at the corners
  buildMasts(b) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const bx = sx * 63, bz = sz * 70, top = [sx * 55, 41, sz * 62];
      b.look([0.7, 0.72, 0.76], { gloss: 0.6, kind: KIND.METAL });
      let prev = null;
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, y = t * 41;
        const p = [bx + (top[0] - bx) * t * t, y, bz + (top[2] - bz) * t * t];
        if (prev) b.bar(prev, p, 0.75 - t * 0.4, 0.75 - (t + 1 / 12) * 0.4, 10);
        prev = p;
      }
      const yaw = Math.atan2(-top[0], -top[2]);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const P = (lx, ly, lz) => [top[0] + lx * c + lz * s, top[1] + ly, top[2] - lx * s + lz * c];
      // a disc of lamps tilted down at the pitch
      b.look([0.12, 0.125, 0.14], { gloss: 0.5, kind: KIND.METAL });
      b.box(top[0], top[1] - 2.6, top[2], 9.4, 5.6, 0.5, yaw);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
        const p = P(-3.9 + i * 1.3, -1.85 + j * 1.25, 0.32);
        b.look([1.0, 0.94, 0.82], { emit: 15 });
        b.box(p[0], p[1] - 0.45, p[2], 1.0, 0.9, 0.12, yaw);
      }
    }
  },

  buildScreens(b) {
    this.screen = new ScreenTexture();
    this.screen.draw(0, 0, '5:00', null);
    const mat = new THREE.ShaderMaterial({
      vertexShader: WALL_VERT,
      fragmentShader: `precision highp float; varying vec3 vW, vN; varying vec2 vUv; uniform sampler2D tMap; ${ATMOS}
        void main() { vec3 c = texture2D(tMap, vUv).rgb; vec2 d = vUv * vec2(330.0, 165.0); float f = max(fwidth(d.x), fwidth(d.y));
          c *= mix(smoothstep(0.55, 0.2, length(fract(d) - 0.5)) * 1.8, 1.0, smoothstep(0.2, 0.6, f));
          gl_FragColor = vec4(applyHaze(c * 1.5 * uLamps, vW - cameraPosition), 1.0); }`,
      uniforms: { ...LIGHT_UNIFORMS, tMap: { value: this.screen.tex } },
    });
    const W = 27, HH = 13.5;
    this.screens = [];
    for (const [x, s] of [[27, 1], [-27, -1]]) {
      const z = s * 82, y = 31;
      const yaw = Math.atan2(-x, -z) * 1.0;
      const m = this.add(new THREE.PlaneGeometry(W, HH), mat);
      m.position.set(x + Math.sin(yaw) * 0.6, y, z + Math.cos(yaw) * 0.6);
      m.rotation.order = 'YXZ';
      m.rotation.y = yaw;
      m.rotation.x = 0.06;
      this.screens.push(m);
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      const P = (lx, ly, lz) => [x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c];
      b.look([0.06, 0.065, 0.08], { gloss: 0.5, kind: KIND.METAL });
      const q = P(0, 0, -0.75);
      b.box(q[0], q[1] - HH / 2 - 0.5, q[2], W + 1.4, HH + 1, 1.2, yaw);
      b.look([0.6, 0.62, 0.66], { gloss: 0.55, kind: KIND.METAL });
      for (const lx of [-8, 8]) { b.bar([P(lx, 0, -1.6)[0], 0, P(lx, 0, -1.6)[2]], P(lx, HH / 2, -1.6), 0.55, 0.4, 10); b.bar([P(lx, 0, -6)[0], 0, P(lx, 0, -6)[2]], P(lx, HH / 2 - 2, -1.6), 0.3, 0.25, 8); }
    }
  },

  buildFlags() {
    const spots = [];
    const [TO, TY] = this.standTop;
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) spots.push([sx * (GAP + 1.2 + i * 3.1), s * (HZ + TO + 4.2), s > 0 ? Math.PI : 0, s > 0 ? 1 : 0]);
    const g = new THREE.InstancedBufferGeometry();
    const p = new THREE.PlaneGeometry(1.5, 4.6, 8, 6);
    p.translate(0.78, TY + 6.3, 0);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    g.setAttribute('aFlag', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4));
    g.instanceCount = spots.length;
    this.flagTex = flagTexture();
    const m = this.add(g, new THREE.ShaderMaterial({ vertexShader: FLAG_VERT, fragmentShader: FLAG_FRAG, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS, tFlag: { value: this.flagTex } } }), { reflect: false });
    m.frustumCulled = false;
    const b = new Builder();
    b.look([0.75, 0.77, 0.8], { gloss: 0.6, kind: KIND.METAL });
    for (const [x, z] of spots) b.bar([x, TY + 2.8, z], [x, TY + 8.8, z], 0.05, 0.03, 5);
    this.add(b.build(), sceneryMaterial(), { reflect: false });
  },
};
