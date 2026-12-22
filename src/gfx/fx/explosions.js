// Goal explosions and demolitions.
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../../config.js';
import { rand, mul, dir3 } from './util.js';
import { SHAPE } from './particles.js';

const _v = new THREE.Vector3();

export const explosions = {
  // ---------------------------------------------------------------- goal explosions
  explosion(point, team, big, kind = 'supernova') {
    const tc = TEAM_COLORS[team], fl = tc.flame, fe = tc.flameEnd;
    const p = point.clone().multiplyScalar(S);
    const g = this.glow, M = this.mult, inward = p.z > 0 ? -1 : 1;
    const burst = (n, s0, s1, life, size, c0, c1, drag, grav, shape = SHAPE.STREAK, at = p, up = -0.4, bias = 0) => {
      for (let i = 0; i < n * M; i++) { dir3(_v, up).multiplyScalar(rand(s0, s1)); g.emit(at.x, at.y, at.z, _v.x, _v.y, _v.z + bias * rand(0.2, 1), rand(life * 0.5, life), size * rand(0.6, 1.4), 0.03, c0, c1, drag, grav, rand(-3, 3), shape); }
    };
    const dust = (n, c, s) => { for (let i = 0; i < n * M; i++) { dir3(_v, 0).multiplyScalar(rand(2, 13)); this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y * 0.7, _v.z + inward * 5, rand(1.2, 2.6), rand(0.8, 1.6), rand(3, s), c, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 0], 1.7, -0.5, rand(-1, 1), SHAPE.SMOKE); } };
    this.light(p, mul(fl, 4.5), big ? 34 : 14, 1.3);
    if (!big) { burst(120, 4, 14, 0.8, 0.14, mul(fl, 3), mul(fe, 1.5, 0), 2, 4); this.flash(p, tc.main, 3, 0.3, 4); return; }
    switch (kind) {
      case 'fireworks': {
        this.flash(p, tc.light, 7, 0.4, 4);
        burst(140, 8, 26, 1.0, 0.12, mul(fl, 3), mul(fe, 1.5, 0), 1.6, 5);
        const cols = [fl, [1, 0.85, 0.3], [1, 0.3, 0.6], [0.4, 1, 0.5], [0.5, 0.7, 1]];
        for (let k = 0; k < 9; k++) {
          const x = rand(-22, 22), z = p.z + inward * rand(0, 26), y = rand(17, 30), t0 = k * 0.16 + rand(0, 0.08), rise = 0.55;
          this.after(t0, () => {
            for (let i = 0; i < 22 * M; i++) g.emit(x * 0.4, 1, z, x * 0.6 / rise, (y - 1) / rise, 0, 0.26, 0.16, 0.03, [2, 1.4, 0.7, 0.9], [1, 0.3, 0, 0], 0, 0, 0, SHAPE.SOFT, (i / 22) * rise * 0.92);
          });
          this.after(t0 + rise, () => {
            const at = new THREE.Vector3(x, y, z), c = cols[k % cols.length], ring = k % 3 === 2;
            for (let i = 0; i < 130 * M; i++) { dir3(_v); if (ring) { _v.y *= 0.12; _v.normalize(); } _v.multiplyScalar(ring ? 17 : rand(12, 17)); g.emit(at.x, at.y, at.z, _v.x, _v.y, _v.z, rand(0.9, 1.5), 0.13, 0.03, mul(c, 4), mul(c, 0.7, 0), 1.7, 3, 0, SHAPE.STREAK); }
            this.waves.play(3, at, 5, 0.25, c, 2.4, { from: 0.5 });
            this.light(at, mul(c, 5), 30, 0.6);
          });
        }
        break;
      }
      case 'vortex': {
        // everything rushes inward, a dark core forms, then it bursts
        const col = [0.55, 0.2, 1.0];
        for (let i = 0; i < 420 * M; i++) { dir3(_v, 0); const R = rand(6, 16), life = 0.75, d = i / 420 * 0.35; g.emit(p.x + _v.x * R, p.y + _v.y * R, p.z + _v.z * R, (-_v.x * R - _v.z * 6) / life, (-_v.y * R) / life, (-_v.z * R + _v.x * 6) / life, life, 0.16, 0.05, mul(i % 3 ? col : fl, 2.4), mul(fl, 3, 0.4), 0, 0, 0, SHAPE.STREAK, d); }
        for (let i = 0; i < 26; i++) this.smoke.emit(p.x, p.y, p.z, 0, 0, 0, 1.05, 0.6, 4.6, [0, 0, 0, 0.9], [0, 0, 0, 1], 0, 0, rand(-6, 6), SHAPE.SOFT, i * 0.004);
        this.waves.play(0, p, 5, 1.0, col, 1.2, { from: 0.9 });
        this.after(1.05, () => { this.flash(p, 0xd8b8ff, 12, 0.5, 5); burst(560, 10, 44, 1.5, 0.2, mul(fl, 4), mul(col, 1.6, 0), 1.9, 2); this.ring(p, tc.light, 34, 0.9); this.waves.play(1, p, 26, 0.8, col, 2.4, { up: new THREE.Vector3(0, 0, 1) }); this.light(p, [6, 3, 12], 40, 1.2); });
        break;
      }
      case 'glacier': {
        const ice = [0.55, 0.85, 1.0];
        this.flash(p, 0xcfeeff, 9, 0.45, 4);
        burst(200, 8, 30, 1.2, 0.12, [2.4, 3.2, 4, 1], mul(ice, 1.2, 0), 1.6, 5);
        burst(120, 2, 9, 2.6, 0.3, [1.2, 1.7, 2.1, 0.9], mul(ice, 0.4, 0), 0.7, 0.8, SHAPE.FLAKE, p, -0.2, inward * 8);
        for (let i = 0; i < 90 * M; i++) { dir3(_v, 0).multiplyScalar(rand(6, 24)); this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y + 4, _v.z + inward * 8, rand(1.4, 2.6), rand(0.2, 0.75), rand(0.15, 0.5), [1.2, 1.7, 2.1, 0.95], [0.8, 1.2, 1.6, 0.4], 0.5, 15, rand(-9, 9), SHAPE.SHARD); }
        dust(60, [0.8, 0.93, 1.05, 0.5], 7);
        this.waves.play(2, p.clone().setY(0), 6, 1.1, ice, 1.4, { height: 24 });
        this.ring(p.clone().setY(0.15), 0x9fe0ff, 30, 1.0);
        break;
      }
      case 'lightning': {
        const el = [0.45, 0.65, 1.0];
        for (let k = 0; k < 8; k++) this.after(k * 0.13, () => {
          const q = k === 0 ? p.clone() : new THREE.Vector3(rand(-20, 20), 0.1, p.z + inward * rand(2, 34)); q.y = k === 0 ? p.y : 0.1;
          this.bolts.play(new THREE.Vector3(q.x + rand(-12, 12), 60, q.z + rand(-12, 12)), q, mul(el, 9), k ? 0.55 : 1.1, 3.4, k ? 0.32 : 0.55);
          this.light(q, mul(el, 14), 36, 0.3);
          burst(k ? 46 : 260, 6, k ? 18 : 34, 0.8, 0.09, [3.5, 4, 5, 1], mul(el, 1.5, 0), 2, 9, SHAPE.STREAK, q, 0);
          this.waves.play(1, q.clone().setY(0.12), k ? 6 : 22, 0.5, el, 2.4);
          this.waves.play(3, q, k ? 4 : 13, 0.2, el, 3, { from: 0.5 });
        });
        dust(40, [0.35, 0.36, 0.42, 0.4], 7);
        break;
      }
      default: {
        this.flash(p, tc.light, 10, 0.5, 5);
        this.waves.play(0, p, 17, 0.75, tc.main, 2.6, { from: 0.1 });
        this.waves.play(1, p.clone().setY(0.15), 34, 1.0, tc.light, 2.2);
        this.waves.play(1, p, 22, 0.75, tc.main, 2.4, { up: new THREE.Vector3(0, 0, 1) });
        burst(330, 10, 46, 1.5, 0.17, mul(fl, 4), mul(fe, 1.6, 0), 1.9, 3);
        burst(150, 1, 15, 1.7, 0.9, mul(fl, 0.9, 0.55), mul(fe, 0.4, 0), 2.6, -1, SHAPE.SOFT);
        burst(70, 5, 20, 2.2, 0.34, mul(fl, 2.6), mul(fl, 0.9, 0), 1.2, 3, SHAPE.STAR);
        dust(60, [0.3, 0.3, 0.34, 0.5], 8);
      }
    }
  },

  // a car blows up: fireball, black smoke, flying wheels and panels
  demolition(point, team) {
    const tc = TEAM_COLORS[team], p = point.clone().multiplyScalar(S);
    p.y += 0.3;
    const g = this.glow, M = this.mult;
    for (let i = 0; i < 110 * M; i++) { dir3(_v, -0.1).multiplyScalar(rand(1, 9)); const hot = Math.random() < 0.4; g.emit(p.x, p.y, p.z, _v.x, _v.y, _v.z, rand(0.3, 0.75), rand(0.5, 1.0), rand(1.2, 2.3), hot ? [1.1, 0.62, 0.22, 0.34] : [0.95, 0.3, 0.04, 0.36], [0.5, 0.06, 0.01, 0], 2.8, -2, rand(-1, 1), SHAPE.SMOKE); }
    for (let i = 0; i < 110 * M; i++) { dir3(_v, 0).multiplyScalar(rand(7, 22)); const c = i % 3 ? [3.4, 1.9, 0.7, 1] : mul(tc.flame, 3); g.emit(p.x, p.y, p.z, _v.x, _v.y, _v.z, rand(0.4, 1.0), rand(0.05, 0.1), 0.02, c, [1.5, 0.3, 0.02, 0], 1.2, 9, 0, SHAPE.STREAK); }
    const c = new THREE.Color(tc.main);
    for (let i = 0; i < 46 * M; i++) { dir3(_v, 0.1).multiplyScalar(rand(4, 14)); const q = i % 3 ? [0.02, 0.021, 0.025, 1] : [c.r, c.g, c.b, 1]; this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y + 3, _v.z, rand(0.9, 1.7), rand(0.14, 0.42), rand(0.12, 0.3), q, [q[0], q[1], q[2], 0.8], 0.4, 14, rand(-14, 14), SHAPE.SHARD); }
    for (let i = 0; i < 46 * M; i++) { dir3(_v, 0.2).multiplyScalar(rand(1, 5)); this.smoke.emit(p.x, p.y, p.z, _v.x, _v.y + 1, _v.z, rand(1.4, 2.8), rand(0.8, 1.3), rand(3, 5), [0.07, 0.062, 0.06, 0.8], [0.12, 0.12, 0.13, 0], 1.4, -1.2, rand(-1, 1), SHAPE.SMOKE); }
    this.flash(p, 0xffa050, 3.4, 0.28, 4);
    this.waves.play(1, p.clone().setY(0.12), 9, 0.5, 0xffb060, 2);
    this.light(p, [8, 3.4, 0.9], 16, 0.7);
    for (let k = 0; k < 4; k++) {
      const w = this.parts[this.nextPart = (this.nextPart + 1) % this.parts.length];
      w.m.visible = true; w.t = 0; w.m.position.copy(p).add(_v.set(k % 2 ? 0.35 : -0.35, 0.1, k > 1 ? 0.45 : -0.4));
      w.v.set((k % 2 ? 1 : -1) * rand(3, 8), rand(5, 10), rand(-6, 6)); w.w.set(rand(-14, 14), rand(-6, 6), rand(-6, 6));
    }
  },
};
