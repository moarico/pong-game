// The last act: out of the heart of the firework falls the winner's car. It dives back into the
// stadium, slams down and spins to a stop in front of the trophy.
import * as THREE from 'three';
import { S } from '../../config.js';
import { rand, mul } from '../fx/util.js';
import { T, TOP, clamp01, smooth, easeOut } from './shared.js';

const A = new THREE.Vector3(14, 0.17, 8), B = new THREE.Vector3(2, 0.17, -12.6); // touchdown, and where it stops
const H = B.clone().sub(A), SLIDE = 1.7, SPEED = (2 * H.length()) / SLIDE;
H.normalize();
const UP = new THREE.Vector3(0, 1, 0), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

function place(t, out) {
  const s = t - T.land;
  if (s >= 0) { const k = 1 - clamp01(s / SLIDE); return out.lerpVectors(A, B, 1 - k * k); }
  const u = clamp01((t - T.fall) / (T.land - T.fall));
  return out.copy(A).addScaledVector(H, s * SPEED).setY(0.17 + TOP * (1 - Math.pow(u, 1.6)));
}

export const dive = {
  updateDive(t, dt) {
    const o = this.riders[0], c = o.c, model = o.p.model, fx = this.match.effects, h = 0.01, s = t - T.land;
    place(t, o.pos);
    place(t + h, _f).sub(o.pos).divideScalar(h);
    c.vel.copy(_f).divideScalar(S);
    const speed = _f.length();
    // nose along the fall with two slow rolls, then level just before the wheels touch
    const level = smooth(-0.45, -0.06, s);
    if (speed > 1) _f.divideScalar(speed).lerp(H, level).normalize(); else _f.copy(H);
    if (s >= 0) _f.copy(H);
    _u.copy(UP).addScaledVector(_f, -_f.y).normalize();
    _l.crossVectors(_u, _f);
    o.quat.setFromRotationMatrix(_m.makeBasis(_l, _u, _f));
    const air = clamp01((t - T.fall) / (T.land - T.fall - 0.4));
    if (s < 0) o.quat.multiply(_q.setFromAxisAngle(_f.set(0, 0, 1), Math.PI * 4 * smooth(0, 1, air)));
    else o.quat.multiply(_q.setFromAxisAngle(UP, (Math.PI * 2 + 0.75) * easeOut(s / SLIDE)));
    const sliding = s >= 0 ? 1 - clamp01(s / SLIDE) : 0;
    c.onGround = s >= 0; c.boosting = s < 0; c.supersonic = s < 0.3;
    c.steerVisual = -0.9 * sliding;
    c.wheelSpin += (speed / 0.17) * dt * (s < 0 ? 0.4 : sliding * 0.5);
    _p.copy(o.pos).divideScalar(S);
    // the suspension takes the hit
    if (s >= 0) _p.y -= 5 * Math.exp(-s * 7) * Math.cos(s * 22);
    model.root.scale.setScalar(S);
    model.update(c, _p, o.quat, dt);
    model.root.visible = true;
    if (s < SLIDE) fx.carTrail(c, _p, o.quat, dt, model.look);
    if (sliding > 0.05) fx.dirt(c, _p, o.quat, sliding, dt, this.app.arena.floor);
    _f.set(0, 0, 1).applyQuaternion(o.quat);
    this.app.arena.ground(o.slot, _p, _f.x, _f.z, 0.44, 0.98, 17, o.pos.y < 4);
    this.lead.copy(o.pos);
    this.ring.set(6.6, s >= 0 ? 0.45 + 0.75 * Math.exp(-s * 1.6) : 0);
    const f = s >= 0 ? 1.6 + 2.6 * Math.exp(-s * 2) : 0, fl = this.tc.flameEnd;
    // on the way down the light rides along above the car
    if (s < 0) { this.fire.p.set(o.pos.x - 1, o.pos.y + 3, o.pos.z + 2.5); this.fire.col = [9, 9.5, 11]; }
    else { this.fire.p.set(0, 3, -9); this.fire.col = [fl[0] * f + 2.2, fl[1] * f + 2.2, fl[2] * f + 2.2]; }
    this.trophy.mat.uniforms.uFire.value = 0.25 + Math.min(1, f);
  },

  // shells going off either side of the car on its way down
  escort() {
    const fe = this.tc.flameEnd, cols = [fe, [1, 0.62, 0.18], [1, 1, 1]];
    for (let i = 0; i < 9; i++) {
      this.match.effects.after(0.25 + i * 0.27, () => {
        const p = place(this.t + 0.55, new THREE.Vector3()), c = cols[i % 3];
        p.x += (i % 2 ? 1 : -1) * rand(24, 40); p.z -= rand(8, 30); p.y = Math.max(38, p.y - 8);
        this.shell(p, 150, 50, 1.4, 0.75, mul(c, 4.5), mul(c, 0.9, 0), i % 4 === 3);
        this.app.audio.cine('crackle');
      });
    }
  },

  slam() {
    const fx = this.match.effects, at = A.clone().setY(0.3), tc = this.tc;
    fx.waves.play(3, at, 16, 0.6, tc.flame, 1, { from: 0.1 });
    this.shell(at, 200, 26, 0.9, 0.22, mul(tc.flame, 4), mul(tc.flameEnd, 1.2, 0), true);
    this.shake = 0.75;
    // a wall of fireworks along the stand behind the trophy, opening from the middle
    for (let i = 0; i < 16; i++) {
      const n = i % 8, k = Math.ceil(n / 2) * (n % 2 ? 1 : -1), c = i % 3 ? tc.flameEnd : [1, 0.62, 0.18];
      fx.after(0.15 + i * 0.17, () => {
        this.shell(new THREE.Vector3(k * 17, rand(42, 54), 92), 170, 40, 1.7, 0.7, mul(c, 4.5), mul(c, 0.9, 0));
        if (i % 2 === 0) this.app.audio.cine('crackle');
      });
    }
  },
};
