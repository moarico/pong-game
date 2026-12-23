// The winners' ride: in from the dark, a drift around the trophy, then a spiral into the sky.
import * as THREE from 'three';
import { S } from '../../config.js';
import { T, RING, clamp01, smooth } from './shared.js';

const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const RUN = 42, V_IN = 26, V_RING = 19, GAP = 8;

// metres driven by car i; negative while still on the straight that leads into the ring
function driven(t, i) {
  const x = -RUN - i * GAP + V_IN * Math.max(0, t - T.ride);
  return x < 0 ? x : (x * V_RING) / V_IN;
}

export const stunt = {
  buildStunt(star) {
    const m = this.match, blank = () => ({ vel: new THREE.Vector3(), boosting: false, supersonic: false, demolished: false, steerVisual: 0, wheelSpin: 0, wheelDist: [17, 17, 17, 17], onGround: true });
    this.riders = m.players.filter((p) => p.car.team === this.win).sort((a, b) => (b === star) - (a === star))
      .map((p) => ({ p, c: { ...blank(), team: p.car.team }, slot: m.players.indexOf(p), pos: new THREE.Vector3(), quat: new THREE.Quaternion() }));
    this.app.arena.clearGround();
    // the losers have to watch
    const out = m.players.filter((p) => p.car.team !== this.win);
    out.forEach((p, i) => {
      const a = 2.5 + (i - (out.length - 1) / 2) * 0.3, r = p.model.root, x = Math.cos(a) * 17, z = Math.sin(a) * 17;
      p.model.update({ ...blank(), team: p.car.team }, _p.set(x / S, 17, z / S), _q.setFromAxisAngle(UP, Math.atan2(-x, -z)), 0);
      r.scale.setScalar(S); r.visible = true; p.model.jet.visible = false;
      this.app.arena.ground(m.players.indexOf(p), _p, -Math.cos(a), -Math.sin(a), 0.44, 0.98, 17);
    });
    m.ballModel.marker.visible = false;
    this.ballWas = m.ball.visible;
    m.ball.visible = false;
    this.lead = new THREE.Vector3();
  },

  // where car i is at time t (metres)
  place(t, i, out) {
    const tt = Math.max(0, t - T.up - i * 0.13), d = driven(t, i);
    if (d < 0) return out.set(RING, 0.17, d);
    const r = RING - 3.5 * smooth(0, 1.6, tt), a = d / RING + 0.55 * tt * tt;
    return out.set(Math.cos(a) * r, 0.17 + 3 * tt * tt + 7.8 * tt * tt * tt, Math.sin(a) * r);
  },

  updateStunt(t, dt) {
    const fx = this.match.effects, h = 0.01;
    for (let i = 0; i < this.riders.length; i++) {
      const o = this.riders[i], c = o.c, model = o.p.model;
      this.place(t, i, o.pos);
      const on = t >= T.ride && t < T.pop && o.pos.z > -48;
      if (!on) { model.root.visible = false; this.app.arena.ground(o.slot, o.pos, 0, 1, 0.44, 0.98, 17, false); continue; }
      this.place(t + h, i, _f).sub(o.pos).divideScalar(h);
      const tt = Math.max(0, t - T.up - i * 0.13), slide = smooth(-3, 7, driven(t, i)) * (1 - smooth(0, 0.5, tt));
      c.vel.copy(_f).divideScalar(S);
      _f.normalize();
      // roof to the sky on the ground, roof to the middle in the air
      const k = smooth(0.1, 0.9, tt);
      _u.set(-o.pos.x, 0, -o.pos.z).normalize().multiplyScalar(k).addScaledVector(UP, 1 - k);
      _u.addScaledVector(_f, -_u.dot(_f)).normalize();
      _l.crossVectors(_u, _f);
      o.quat.setFromRotationMatrix(_m.makeBasis(_l, _u, _f)).multiply(_q.setFromAxisAngle(UP, -0.62 * slide));
      c.steerVisual = -0.95 * slide;
      c.wheelSpin += (c.vel.length() / 17) * dt;
      c.boosting = true;
      c.onGround = tt <= 0; c.supersonic = true;
      _p.copy(o.pos).divideScalar(S);
      model.root.scale.setScalar(S);
      model.update(c, _p, o.quat, dt);
      model.root.visible = true;
      fx.carTrail(c, _p, o.quat, dt, model.look);
      if (tt <= 0) fx.dirt(c, _p, o.quat, slide, dt);
      _f.set(0, 0, 1).applyQuaternion(o.quat);
      this.app.arena.ground(o.slot, _p, _f.x, _f.z, 0.44, 0.98, 17, o.pos.y < 4);
    }
    this.lead.copy(this.riders[0].pos);
    const d = driven(t, 0), burn = clamp01(d / 6) * (1 - smooth(T.pop, T.pop + 1.6, t));
    this.ring.set(d > 0 ? Math.min(6.6, d / RING) : 0, burn);
    const fl = this.tc.flameEnd, f = burn * (2.1 + 0.35 * Math.sin(t * 21) * Math.sin(t * 13));
    this.fire.col = [fl[0] * f, fl[1] * f, fl[2] * f];
    this.trophy.mat.uniforms.uFire.value = 0.25 + burn;
  },
};
