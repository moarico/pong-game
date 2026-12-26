// Ending: the last hit. The ball climbs out of sight and comes back as a burning giant. The
// winner goes up alone to meet it; the blast lights the whole city, and the car rides down
// through the golden rain.
import * as THREE from 'three';
import { S, BALL } from '../../config.js';
import { rand, mul } from '../fx/util.js';
import { SHAPE } from '../fx/particles.js';
import { smooth, easeOut, clamp01 } from './shared.js';
import { Ending } from './base.js';
import { Mantle } from './mantle.js';

const R0 = BALL.radius * S, BIG = 11, HIT = 9.2, HY = 74, LAND = 13.1;
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion(), _p = new THREE.Vector3();

export class LastHit extends Ending {
  get length() { return 16.6; }

  build() {
    this.ball = this.match.ball;
    this.ball.visible = true;
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.holdLight();
    this.fall = new THREE.Vector3(this.side * 0.45, 1, 0.75).normalize(); // it comes in at an angle
    this.mantle = new Mantle(this.group);
  }

  play(t, dt) {
    const fx = this.match.effects, au = this.app.audio, k = this.side, L = this.winners[0], tc = this.tc, ball = this.ball;
    const hot = [1, 0.5, 0.12];
    this.at(0.9, 'hum', () => au.cine('hum'));
    this.at(2.2, 'clean', () => this.hideCaption());
    this.at(2.5, 'away', () => { au.cine('whoosh'); fx.waves.play(1, new THREE.Vector3(0, 0.15, 0), 14, 0.6, tc.flame, 1.4); this.shake = 0.3; });
    this.at(3.4, 'night', () => { this.flash('#000', 1, 0, 0.02, 0.35); this.goDark(); }); // it leaves at sunset and comes back at night
    this.at(3.9, 'rumble', () => au.cine('meteor'));
    // the ball: trembles, shoots up, returns as big as a house
    if (t < HIT) {
      let r = R0;
      if (t < 2.5) ball.position.set(rand(-1, 1) * 0.02 * t, R0 + 1.6 * smooth(0.9, 2.4, t) + rand(-1, 1) * 0.02 * t, 0);
      else if (t < 3.9) ball.position.set(0, R0 + 1.6 + 90 * Math.pow((t - 2.5) / 1.4, 2) * 1.5, 0);
      else {
        r = BIG; const u = clamp01((t - 3.9) / (HIT - 3.9));
        ball.position.copy(this.fall).multiplyScalar(300 * (1 - (0.35 * u + 0.65 * u * u))).add(_p.set(0, HY + BIG, 0));
      }
      ball.scale.setScalar((this.ballScale * r) / R0);
      ball.rotation.set(t * 1.1, t * 0.7, 0);
      const c = ball.position;
      this.mantle.set(c, r, this.fall, t > 3.9 ? 2.6 : 0);
      if (t > 3.9) { const u = ball.material.uniforms; u.uGlowC.value.fromArray([3.2, 0.9, 0.12]); u.uPulse.value = 1; }
      if (t > 2.5 && t < 3.9) for (let i = 0; i < 5 * fx.mult; i++) fx.glow.emit(rand(-0.4, 0.4), c.y - i * 0.8, rand(-0.4, 0.4), 0, -3, 0, rand(0.3, 0.8), rand(0.5, 0.9), 0.1, mul(tc.flame, 2), mul(tc.flameEnd, 1, 0));
      if (t > 3.9) for (let n = Math.round(dt * 330 * fx.mult); n > 0; n--) {
        // fire peels off the front and streams back the way it came
        _p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(BIG * rand(0.92, 1.05)).add(c);
        const v = rand(35, 80);
        fx.glow.emit(_p.x, _p.y, _p.z, this.fall.x * v + rand(-5, 5), this.fall.y * v, this.fall.z * v + rand(-5, 5), rand(0.5, 1.2), rand(3.5, 6), 1, mul(hot, 0.85, 0.5), [0.7, 0.08, 0.01, 0], 0.7, 0);
      }
      const glow = t > 3.9 ? 3.2 * smooth(3.9, HIT, t) : 0;
      this.fire.p.set(0, 26, 0); this.fire.radius = 90; this.fire.col = mul(hot, glow);
      if (t > 5) this.shake = Math.max(this.shake, 0.32 * smooth(5, HIT, t));
    } else { ball.visible = false; this.mantle.set(ball.position, 1, this.fall, 0); }
    this.dim(t < HIT ? 1 - 0.75 * smooth(3.6, 5, t) : 0.25 + 0.75 * smooth(LAND - 0.2, LAND + 0.6, t));
    this.at(HIT, 'hit', () => this.impact());

    // everyone else gets well clear
    [...this.winners.slice(1), ...this.losers].forEach((o, i, all) => {
      const a = (i / all.length) * 6.283 + 0.4, r = 11 + 13 * easeOut((t - 3.4) / 1.8), back = t > 3.4 && t < 5.2;
      o.pos.set(Math.cos(a) * r, 0.17, Math.sin(a) * r); o.quat.setFromAxisAngle(Y, Math.atan2(-Math.cos(a), -Math.sin(a)));
      this.pose(o, dt, { trail: false, slide: back ? 0.5 : 0 });
    });
    // the one car that stays: drives under it, points at the sky and goes
    const LAUNCH = 7.0;
    if (t < LAUNCH) {
      const u = easeOut((t - 5.1) / 1.4);
      L.pos.set(k * 5 * (1 - u), 0.17, -26 + 26 * u); L.quat.setFromAxisAngle(Y, Math.atan2(-k * 5, 26) * (1 - u));
      const nose = smooth(6.45, LAUNCH, t); L.pos.y += 0.75 * nose; L.quat.multiply(_q.setFromAxisAngle(X, -1.52 * nose));
      if (t > 4.9) this.pose(L, dt, { boost: t > 5.1, steer: 0, slide: t > 5.1 && t < 6.4 ? 0.3 : 0 }); else this.pose(L, dt, { trail: false });
    } else if (t < HIT) {
      const u = (t - LAUNCH) / (HIT - LAUNCH);
      L.pos.set(0, 0.92 + (HY - 2) * u * u, 0); L.quat.setFromAxisAngle(X, -1.52).multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), u * u * 9));
      this.pose(L, dt, { boost: true, ground: false });
    } else {
      // comes out of the light, settles level and rides down
      const u = clamp01((t - HIT) / (LAND - HIT)), y = HY * (1 - u) * (1 - u * 0.35) + 0.17;
      L.pos.set(-k * 3 * u, y, -7 * u);
      L.quat.setFromAxisAngle(Y, k * 0.5 + Math.PI + 5.6 * (1 - easeOut(u * 1.05))).multiply(_q.setFromAxisAngle(X, -1.1 * (1 - smooth(0, 0.85, u))));
      if (u >= 1) L.pos.y -= 0.05 * Math.exp(-(t - LAND) * 7) * Math.cos((t - LAND) * 22);
      this.pose(L, dt, { boost: u > 0.45 && u < 0.97, ground: u >= 1 });
      this.at(LAND, 'land', () => { au.cine('thud'); this.shake = 0.35; fx.waves.play(1, new THREE.Vector3(-k * 3, 0.15, -7), 12, 0.7, tc.flame, 1.2); });
      this.at(LAND + 0.7, 'score', () => this.showScore(this.match.scores, 'side'));
    }
    this.at(LAUNCH, 'launch', () => { au.cine('launch'); this.shake = 0.6; this.app.arena.cheer(1); this.shell(new THREE.Vector3(0, 0.4, 0), 150, 15, 0.8, 0.2, mul(tc.flame, 3.5), mul(tc.flameEnd, 1, 0), true); });
    this.revs(t > 5.1 && t < HIT, 1900 + Math.max(0, t - LAUNCH) * 250);
    // golden rain
    if (t > HIT + 0.6 && t < 15.8) for (let n = Math.round(dt * 480 * fx.mult + Math.random()); n > 0; n--) {
      const a = rand(0, 6.283), r = 38 * Math.sqrt(Math.random()), c = Math.random() < 0.35 ? tc.flame : [1, 0.68, 0.24];
      fx.glow.emit(Math.cos(a) * r, rand(16, 34), Math.sin(a) * r, rand(-0.6, 0.6), rand(-5, -2), rand(-0.6, 0.6), rand(2.4, 4), rand(0.14, 0.3), 0.05, mul(c, 3.2), mul(c, 1.2, 0), 0.15, 1.2, 0, Math.random() < 0.2 ? SHAPE.STAR : SHAPE.SOFT);
    }
    // where we watch from
    const c = ball.position;
    if (t < 3.4) { const u = smooth(0, 2.4, t); this.aim(k * (8 - 1.5 * u), 0.8, -8.5 + 1.5 * u, 0, t < 2.5 ? 1.4 + u : Math.min(c.y, 45), 0); }
    else if (t < 5) { const u = (t - 3.4) / 1.6; this.aim(-k * 30, 13 - 3 * u, -46, k * 45, 104 + 6 * u, 70); }
    else if (t < 6.5) this.aim(L.pos.x - k * 3.6, 0.7, L.pos.z + 5.2, L.pos.x, 1.1 + 0.9 * smooth(5.4, 6.4, t), L.pos.z);
    else if (t < 7.75) this.aim(k * 5, 0.6, -6.5, 0, 1.4 + L.pos.y + 1.2 * smooth(7, 7.6, t), 0);
    else if (t < HIT) { const u = (t - 7.75) / (HIT - 7.75); this.aim(k * (6 - 2 * u), L.pos.y - 7, -8 + u, 0, L.pos.y + 7.5, 2); }
    else if (t < HIT + 1.9) { const u = easeOut((t - HIT) / 1.9); this.aim(k * (50 + 6 * u), 66 + 6 * u, -190 - 22 * u, 0, 66, 0); }
    else if (t < LAND - 1.0) { const u = t - HIT - 1.9; this.aim(L.pos.x + k * (4.5 - u), L.pos.y + 1.6, L.pos.z - 6.5, L.pos.x, L.pos.y - 0.6, L.pos.z); }
    else { const u = smooth(LAND - 1, this.length, t); this.aim(-k * 3.6 + k * 1.2 * u, 0.7 + 0.3 * u, -13.4 + 0.7 * u, L.pos.x - 1.6 * smooth(LAND, LAND + 0.8, t), Math.max(1.7, L.pos.y * 0.9), -6); }
  }

  afterArena(t) { this.app.arena.openRoof(t > HIT && t < HIT + 1.9 ? 2 : smooth(2.2, 3.6, t)); }

  impact() {
    const fx = this.match.effects, at = new THREE.Vector3(0, HY + 6, 0), fl = this.tc.flame, fe = this.tc.flameEnd, gold = [1, 0.62, 0.18];
    this.app.audio.cine('blast');
    this.flash('#fff', 1, 0.02, 0.02, 0.25);
    this.shell(at, 1300, 150, 2.8, 1.5, mul(gold, 2.6), mul([1, 0.2, 0.03], 1.2, 0));
    this.shell(at, 420, 210, 2.4, 1.6, mul(fl, 3), mul(fe, 1.4, 0), true);
    // the fireball itself, and the dark smoke it leaves
    for (let n = 0; n < 120 * fx.mult; n++) { _p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const v = rand(10, 75); fx.glow.emit(at.x, at.y, at.z, _p.x * v, _p.y * v, _p.z * v, rand(1.2, 2.6), rand(10, 18), rand(24, 38), mul(n % 4 ? [1, 0.4, 0.08] : fl, 0.2, 0.5), [0.16, 0.02, 0.004, 0], 1.7, -4); }
    for (let n = 0; n < 60 * fx.mult; n++) { _p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const v = rand(20, 60); fx.smoke.emit(at.x, at.y, at.z, _p.x * v, _p.y * v, _p.z * v, rand(2, 3.6), 9, rand(22, 34), [0.16, 0.1, 0.09, 0.5], [0.1, 0.08, 0.09, 0], 1.6, -2, rand(-0.6, 0.6), SHAPE.SMOKE); }
    fx.waves.play(1, at, 190, 1.8, fl, 1.5); fx.waves.play(3, at, 90, 1.1, gold, 0.45, { from: 0.3 });
    this.fire.p.set(0, 40, 0); this.fire.radius = 120; this.fire.col = mul(gold, 1.6);
    this.shake = 0.9;
    this.app.arena.celebrate(this.win); this.app.arena.cheer(1);
  }
}
