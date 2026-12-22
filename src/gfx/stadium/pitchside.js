// Everything at pitch level: walls, goals and boost pads.
import * as THREE from 'three';
import { S, BIG_PADS, SMALL_PADS } from '../../config.js';
import { LIGHT_UNIFORMS } from '../glsl.js';
import { Builder, KIND, sceneryMaterial } from '../geo.js';
import { FIELD_UNIFORMS } from '../pitch.js';
import { LAYER } from '../renderer.js';
import { boardTexture } from '../textures.js';
import { HZ, H, RR, GW, GH, GD, BOARD0, BOARD1, outline, sweep, inGoal, wallGeometry } from './shape.js';
import { WALL_VERT, RAMP_FRAG, BOARD_FRAG, GLASS_FRAG, NET_FRAG, PAD_VERT, PAD_BASE_FRAG, PAD_ORB_FRAG } from './shaders.js';

export const pitchside = {
  // ---------------------------------------------------------------- arena shell
  buildWalls() {
    const ring = outline(5.12, 8);
    const ramp = [];
    for (let k = 0; k <= 9; k++) { const a = (Math.PI / 2) * (k / 9); ramp.push([-RR + RR * Math.sin(a), RR - RR * Math.cos(a)]); }
    const rampMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: RAMP_FRAG, uniforms: this.lightU });
    this.add(wallGeometry(ring, ramp, inGoal), rampMat);

    this.ads = boardTexture();
    this.boardU = { ...LIGHT_UNIFORMS, tAds: { value: this.ads }, uGoalMix: { value: 0 }, uGoalCol: { value: new THREE.Color() }, uScroll: { value: 0 }, uMetres: { value: 116 }, uGain: { value: 1.25 }, uFlip: { value: 1 } };
    const boardMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: BOARD_FRAG, uniforms: this.boardU });
    this.add(wallGeometry(ring, [[0, BOARD0], [0, BOARD1]], inGoal), boardMat);

    // glass: up the wall and over into the ceiling
    const glass = [[0, BOARD1], [0, H - RR]];
    for (let k = 1; k <= 7; k++) { const a = (Math.PI / 2) * (k / 7); glass.push([-RR + RR * Math.cos(a), H - RR + RR * Math.sin(a)]); }
    this.glassU = { ...LIGHT_UNIFORMS, uTouch: this.uTouch, uGoalGlow: { value: 0 }, uBlue: FIELD_UNIFORMS.uBlue, uOrange: FIELD_UNIFORMS.uOrange };
    const glassMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: GLASS_FRAG, uniforms: this.glassU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.add(wallGeometry(ring, glass, null), glassMat, { order: 3, reflect: false });
    // the strip of wall above each goal opening, from the crossbar to the glass
    const b = new Builder();
    b.look([0.05, 0.055, 0.07], { gloss: 0.5, kind: KIND.METAL });
    // back of the boards, seen from the stands and from outside
    sweep(b, ring, [[0.12, BOARD1 + 0.05], [0.12, 0]], { skip: inGoal });
    sweep(b, ring, [[-0.02, BOARD1], [-0.02, BOARD1 + 0.07], [0.14, BOARD1 + 0.07]], { skip: inGoal });
    // filled cross-section of the ramp where it meets the goal mouth
    for (const s of [-1, 1]) for (const sx of [-1, 1]) {
      const n = [-sx, 0, 0];
      const o = b.vert([sx * GW, 0, s * HZ], n);
      ramp.forEach(([off, y]) => b.vert([sx * GW, y, s * (HZ + off)], n));
      b.vert([sx * GW, BOARD1 + 0.07, s * HZ], n);
      for (let k = 0; k < ramp.length; k++) { if (s * sx > 0) b.idx.push(o, o + 1 + k, o + 2 + k); else b.idx.push(o, o + 2 + k, o + 1 + k); }
    }
    this.shell = b;
  },

  // ---------------------------------------------------------------- goals
  buildGoals() {
    this.goals = [];
    for (const team of [0, 1]) {
      const s = team === 0 ? -1 : 1;
      const col = team === 0 ? FIELD_UNIFORMS.uBlue.value : FIELD_UNIFORMS.uOrange.value;
      const g = new THREE.Group();
      const uF = { value: 0 };
      const netMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: NET_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS, uTeam: { value: col }, uFlashG: uF, uTouch: this.uTouch } });
      const plane = (w, h) => { const p = new THREE.PlaneGeometry(w, h); const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return p; };
      const side = plane(GD, GH);
      for (const sx of [-1, 1]) { const m = this.add(side, netMat, { order: 2, parent: g }); m.rotation.y = Math.PI / 2; m.position.set(sx * GW, GH / 2, s * (HZ + GD / 2)); }
      const top = this.add(plane(2 * GW, GD), netMat, { order: 2, parent: g });
      top.rotation.x = Math.PI / 2;
      top.position.set(0, GH, s * (HZ + GD / 2));
      // the back is hinged at the ground so the cinematic can drop it like a drawbridge
      const hinge = new THREE.Group();
      hinge.position.set(0, 0, s * (HZ + GD));
      const back = this.add(plane(2 * GW, GH), netMat, { order: 2, parent: hinge });
      back.position.y = GH / 2;
      g.add(hinge);

      const b = new Builder();
      const steel = [0.62, 0.65, 0.7];
      const c = [col.r, col.g, col.b];
      // chunky mouth frame with rounded corners and a glowing tube inside it
      const R = 1.1, path = [];
      path.push([GW + 0.28, 0]);
      for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI / 2; path.push([GW + 0.28 - R + R * Math.cos(a), GH + 0.28 - R + R * Math.sin(a)]); }
      for (let k = 0; k <= 8; k++) { const a = Math.PI / 2 + (k / 8) * Math.PI / 2; path.push([-GW - 0.28 + R + R * Math.cos(a), GH + 0.28 - R + R * Math.sin(a)]); }
      path.push([-GW - 0.28, 0]);
      const tube = (off, z, r, seg) => {
        const m = path.length;
        for (let i = 0; i < m - 1; i++) {
          const f = (p) => { const l = Math.hypot(p[0], p[1] - GH / 2) || 1; return [p[0] + (p[0] / l) * off, p[1] + ((p[1] - GH / 2) / l) * off * (p[1] < 0.2 ? 0 : 1) - (p[1] < 0.2 ? 0.05 : 0), z]; };
          b.bar(f(path[i]), f(path[i + 1]), r, r, seg);
        }
      };
      b.look(steel, { gloss: 0.75, kind: KIND.METAL });
      tube(0.12, s * (HZ - 0.05), 0.3, 10);
      b.look(c, { emit: 6 });
      tube(-0.2, s * (HZ - 0.24), 0.075, 8);
      b.look(steel, { gloss: 0.7, kind: KIND.METAL });
      for (const sx of [-1, 1]) {
        b.bar([sx * (GW + 0.1), 0, s * (HZ + GD + 0.1)], [sx * (GW + 0.1), GH + 0.1, s * (HZ + GD + 0.1)], 0.16);
        b.bar([sx * (GW + 0.1), GH + 0.1, s * HZ], [sx * (GW + 0.1), GH + 0.1, s * (HZ + GD + 0.1)], 0.16);
      }
      b.bar([-GW - 0.1, GH + 0.1, s * (HZ + GD + 0.1)], [GW + 0.1, GH + 0.1, s * (HZ + GD + 0.1)], 0.16);
      b.look(c, { emit: 5 });
      for (const sx of [-1, 1]) b.bar([sx * (GW - 0.06), 0.05, s * (HZ + 0.2)], [sx * (GW - 0.06), 0.05, s * (HZ + GD)], 0.04, 0.04, 5);
      const frame = this.add(b.build(), sceneryMaterial(), { parent: g });
      frame.layers.enable(LAYER.SHADOW);
      this.group.add(g);
      this.goals.push({ team, s, hinge, flash: uF });
    }
  },

  // ---------------------------------------------------------------- boost pads
  buildPads() {
    const list = BIG_PADS.map(([x, z]) => [x * S, z * S, 1.75, 1]).concat(SMALL_PADS.map(([x, z]) => [x * S, z * S, 0.78, 0]));
    this.padList = list.map(() => ({ active: true }));
    const on = this.padOn = new Float32Array(list.length).fill(1);
    const U0 = { ...LIGHT_UNIFORMS, uSpin: { value: 0 }, uBob: { value: 0 } };
    const inst = (geo, items, idx) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = geo.index;
      for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geo.attributes[k]);
      g.setAttribute('aPad', new THREE.InstancedBufferAttribute(new Float32Array(items.flat()), 4));
      const a = new THREE.InstancedBufferAttribute(new Float32Array(items.length).fill(1), 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aOn', a);
      g.instanceCount = items.length;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
      (this.padAttrs = this.padAttrs || []).push({ a, idx });
      return g;
    };
    void on;
    const all = list.map((_, i) => i), big = all.slice(0, BIG_PADS.length), small = all.slice(BIG_PADS.length);
    // base: low bevelled disc
    const prof = [[0, 0.055], [0.7, 0.055], [0.74, 0.075], [0.92, 0.07], [1.0, 0.0]].map(([x, y]) => new THREE.Vector2(x, y));
    const base = new THREE.LatheGeometry(prof.reverse(), 40);
    const bm = this.add(inst(base, list, all), new THREE.ShaderMaterial({ vertexShader: PAD_VERT, fragmentShader: PAD_BASE_FRAG, uniforms: U0, side: THREE.DoubleSide }));
    bm.frustumCulled = false;
    const add = (geo, items, idx, mode, spin, bob) => {
      const m = this.add(inst(geo, items, idx), new THREE.ShaderMaterial({ vertexShader: PAD_VERT, fragmentShader: PAD_ORB_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: mode === 1 ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...LIGHT_UNIFORMS, uSpin: { value: spin }, uBob: { value: bob }, uMode: { value: mode } } }), { order: 4 });
      m.frustumCulled = false;
    };
    const orb = new THREE.IcosahedronGeometry(0.36, 4); orb.translate(0, 0.82, 0); orb.computeVertexNormals();
    orb.setIndex([...Array(orb.attributes.position.count).keys()]);
    add(orb, big.map((i) => list[i]), big, 0, 0.8, 0.06);
    const col = new THREE.CylinderGeometry(0.62, 0.5, 2.3, 32, 1, true); col.translate(0, 1.2, 0);
    add(col, big.map((i) => list[i]), big, 1, 0, 0);
    const dome = new THREE.SphereGeometry(0.5, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.55, 1); dome.translate(0, 0.06, 0);
    add(dome, small.map((i) => list[i]), small, 2, 0, 0);
  },
};
