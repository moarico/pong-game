// Sparks in the sky: the cars bursting, and the firework that ends the show.
import * as THREE from 'three';
import { rand, mul, dir3 } from '../fx/util.js';
import { SHAPE } from '../fx/particles.js';
import { TOP } from './shared.js';

const _v = new THREE.Vector3(), GOLD = [1, 0.62, 0.18];

export const fireworks = {
  shell(at, n, speed, life, size, c0, c1, ring = false) {
    const fx = this.match.effects;
    for (let i = 0; i < n * fx.mult; i++) {
      dir3(_v); if (ring) { _v.y *= 0.1; _v.normalize(); }
      _v.multiplyScalar(speed * rand(ring ? 0.95 : 0.72, 1));
      fx.glow.emit(at.x, at.y, at.z, _v.x, _v.y, _v.z, life * rand(0.65, 1), size * rand(0.7, 1.2), size * 0.2, c0, c1, 1.5, 5, 0, SHAPE.STREAK);
    }
    fx.waves.play(3, at, speed * 0.4, 0.4, c0, 0.9, { from: 0.4 });
  },

  // each car goes off like a flare
  popCars() {
    const fl = this.tc.flameEnd;
    for (const o of this.riders) this.shell(o.pos, 170, 70, 1.5, 0.9, mul(this.tc.flame, 4), mul(fl, 1.5, 0));
    this.shake = 0.5;
  },

  // one shell bigger than the stadium, then a volley around it
  finale() {
    const fx = this.match.effects, at = new THREE.Vector3(0, TOP, 0), fl = this.tc.flame, fe = this.tc.flameEnd;
    this.shell(at, 1500, 185, 3.8, 1.5, mul(GOLD, 5), mul(fe, 1.4, 0));
    this.shell(at, 260, 230, 2.8, 1.5, mul(fl, 5), mul(fe, 1.5, 0), true);
    const cols = [fe, GOLD, [1, 1, 1], fe, [1, 0.35, 0.5], GOLD, fe, [0.5, 0.9, 1]];
    cols.forEach((c, i) => fx.after(0.55 + i * 0.32, () => {
      this.shell(new THREE.Vector3((i % 2 ? 1 : -1) * rand(50, 130), rand(60, 165), rand(-20, 60)), 170, 75, 1.8, 1.1, mul(c, 4.5), mul(c, 0.9, 0), i % 3 === 2);
      this.app.audio.cine('crackle');
    }));
    this.shake = 1.3;
  },
};
