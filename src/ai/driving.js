// How a bot steers: driving to a point, flying to the ball and landing on its wheels.
import * as THREE from 'three';
import { BALL_R as R, GRAVITY } from '../config.js';
import { HZ, GW, jumpTime, doubleJumpTime, curvature } from './timing.js';

const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3(), _r = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _t = new THREE.Vector3();

export const driving = {
  drive(dt, ctx) {
    const car = this.car;
    const inp = car.input;
    const n = car.groundNormal;
    car.forward(_f);
    _r.crossVectors(_f, n).normalize();
    const speed = car.vel.length();
    const fwdSpeed = car.vel.dot(_f);
    const ball = ctx.world.ball;

    // carrying the ball on spikes: drive at their goal and flip to shoot it off
    if (ball.attachedTo === car) {
      _t.set(0, 0, this.attackSign * (HZ - 300));
      _d.copy(_t).sub(car.pos);
      _d.addScaledVector(n, -_d.dot(n));
      const a2 = Math.atan2(_d.dot(_r), _d.dot(_f));
      inp.throttle = 1;
      inp.steer = THREE.MathUtils.clamp(a2 * 3, -1, 1);
      inp.boost = Math.abs(a2) < 0.4 && car.boost > 0;
      if (_d.length() < 2600 && Math.abs(a2) < 0.3 && ctx.time - this.lastJumpAt > 1.2) {
        this.lastJumpAt = ctx.time;
        this.startSeq([{ t: 0, jump: true }, { t: 0.06, jump: false }, { t: 0.09, jump: true, pitch: -1 }, { t: 0.19, jump: false, end: true }]);
      }
      return;
    }

    // when close to the ball, steer straight through it toward the aim point
    let tgt = this.target;
    const ballDist = car.pos.distanceTo(ball.pos);
    if ((this.mode === 'attack' || this.mode === 'save' || this.mode === 'kickoff') && ballDist < 650 && ball.pos.y < 260) {
      this.shotDir(ball.pos, this.mode === 'save', _a);
      _t.copy(ball.pos).addScaledVector(_a, -(R * 0.6));
      // only if we are roughly behind the ball
      _d.copy(ball.pos).sub(car.pos).setY(0).normalize();
      if (_d.dot(_a) > 0.2) tgt = _t;
    }

    // inside a goal: leave through the mouth first
    if (Math.abs(car.pos.z) > HZ - 60 && (Math.abs(tgt.x) > GW - 100 || Math.abs(tgt.z) < HZ - 200)) {
      const gz = Math.sign(car.pos.z);
      if (Math.abs(car.pos.z) > HZ + 60 || Math.abs(car.pos.x) > GW - 80) {
        tgt = _t.set(THREE.MathUtils.clamp(tgt.x, -GW + 250, GW - 250), 0, gz * (HZ - 500));
      }
    }

    _d.copy(tgt).sub(car.pos);
    _d.addScaledVector(n, -_d.dot(n));
    const dist = _d.length();
    const ang = Math.atan2(_d.dot(_r), _d.dot(_f));

    let steer = THREE.MathUtils.clamp(ang * 3.2, -1, 1);
    let throttle = 1;
    let powerslide = Math.abs(ang) > 1.6 && speed > 500;
    let want = this.desiredSpeed;
    if (this.mode === 'support' || this.mode === 'boost') want = Math.min(want, dist > 1200 ? 2300 : Math.max(300, dist * 1.2));
    // target inside our turning circle: slow down instead of orbiting it
    const turnR = 1 / curvature(Math.max(fwdSpeed, 0));
    if (Math.abs(ang) > 0.3 && dist < 2 * turnR * Math.sin(Math.min(Math.abs(ang), Math.PI / 2)) * 1.05) {
      want = Math.min(want, Math.max(250, fwdSpeed * 0.5));
      if (Math.abs(ang) > 1.0) powerslide = speed > 350;
    }
    if (fwdSpeed > want + 250) throttle = fwdSpeed > want + 600 ? -1 : 0;

    // stuck against something
    if (this.reverseT > 0) {
      this.reverseT -= dt;
      inp.throttle = -1;
      inp.steer = -steer;
      return;
    }
    if (speed < 120 && throttle > 0) {
      this.stuckT += dt;
      if (this.stuckT > 1.2) { this.reverseT = 0.8; this.stuckT = 0; }
    } else this.stuckT = 0;

    let boost = false;
    if (car.boost > 0 && Math.abs(ang) < 0.3 && fwdSpeed < Math.min(this.cfg.maxSpeed, want) - 80 && dist > 400) {
      const keep = this.mode === 'kickoff' || this.mode === 'save' || this.mode === 'retreat' ? 0 : this.cfg.boost < 1 ? 20 : 8;
      boost = car.boost > keep && Math.random() < this.cfg.boost + 0.1;
    }
    if (fwdSpeed > this.cfg.maxSpeed - 50) boost = false;

    inp.throttle = throttle;
    inp.steer = steer;
    inp.powerslide = powerslide;
    inp.boost = boost;

    // kickoff flip
    if (this.mode === 'kickoff' && this.cfg.kickoffFlip && ballDist < 520 + speed * 0.12 && speed > 1100 && Math.abs(ang) < 0.25) {
      this.startSeq([{ t: 0, jump: true, boost: true }, { t: 0.07, jump: false, boost: true }, { t: 0.1, jump: true, pitch: -1, yaw: THREE.MathUtils.clamp(ang * 2, -0.4, 0.4) }, { t: 0.2, jump: false, pitch: -1, end: true }]);
      return;
    }

    // jumps for the ball
    const now = ctx.time;
    if (now - this.lastJumpAt < 1.2) return;
    const bh = ball.pos.y;
    _d.copy(ball.pos).sub(car.pos);
    const horiz = Math.hypot(_d.x, _d.z);
    const relV = car.vel.clone().sub(ball.vel);
    const closing = Math.max(1, relV.dot(_d.clone().setY(0).normalize()));
    const tContact = Math.max(0, horiz - 110) / closing;
    const facing = _d.clone().setY(0).normalize().dot(_f.clone().setY(0).normalize());

    if (this.cfg.dodge && bh < 220 && horiz < 360 && facing > 0.85 && speed > 600 && tContact < 0.2 && (this.mode === 'attack' || this.mode === 'save')) {
      // flip into the ball for a powerful shot
      const side = THREE.MathUtils.clamp(_d.dot(_r) / 120, -0.6, 0.6);
      this.lastJumpAt = now;
      this.startSeq([{ t: 0, jump: true }, { t: 0.06, jump: false }, { t: 0.09, jump: true, pitch: -1, yaw: side }, { t: 0.19, jump: false, pitch: -0.4, end: true }]);
      return;
    }
    if (bh > 190 && bh < this.cfg.jumpReach + 100 && facing > 0.8 && horiz < 1400) {
      const dh = bh - 110;
      const single = dh < 230;
      const tj = single ? jumpTime(dh) : doubleJumpTime(dh);
      const ballFall = ball.vel.y < 0 ? (bh - 110 - R) / Math.max(1, -ball.vel.y) : Infinity;
      const tReach = Math.min(tContact, ballFall + 0.3);
      if (Number.isFinite(tj) && Math.abs(tReach - tj) < 0.06 && (single || this.cfg.jumpReach > 350)) {
        this.lastJumpAt = now;
        if (single) {
          this.startSeq([{ t: 0, jump: true }, { t: Math.min(0.2, tj), jump: true }, { t: tj + 0.02, jump: false, end: true }]);
        } else if (this.cfg.aerial && dh > 520) {
          this.aerialing = true;
          this.startSeq([{ t: 0, jump: true, aerial: true }, { t: 0.2, jump: false, aerial: true }, { t: 0.24, jump: true, aerial: true, boost: true }, { t: 0.3, jump: false, aerial: true, boost: true, end: true }]);
        } else {
          this.startSeq([{ t: 0, jump: true }, { t: 0.2, jump: false }, { t: 0.24, jump: true }, { t: 0.3, jump: false, end: true }]);
        }
      }
    } else if (this.cfg.aerial && bh > 520 && bh < 1500 && facing > 0.9 && horiz < 1500 && car.boost > 30 && speed > 400) {
      // fast aerial when the ball arrives roughly when we could
      const ballEta = this.interceptT;
      const need = (bh - 120) / 600 + 0.3;
      if (Math.abs(ballEta - need) < 0.25 && this.ballTarget.y > 450) {
        this.lastJumpAt = now;
        this.aerialing = true;
        this.startSeq([{ t: 0, jump: true, aerial: true, boost: true }, { t: 0.2, jump: false, aerial: true, boost: true }, { t: 0.24, jump: true, aerial: true, boost: true }, { t: 0.3, jump: false, aerial: true, boost: true, end: true }]);
      }
    }
  },

  // point the nose at a target direction (PD on pitch / yaw, keep wheels down via roll)
  orient(dir, upHint) {
    const car = this.car;
    const inp = car.input;
    car.forward(_f); car.up(_u); car.left(_l);
    _r.copy(_l).negate();
    const w = car.angVel;
    const pitchErr = Math.atan2(dir.dot(_u), dir.dot(_f));
    const yawErr = Math.atan2(dir.dot(_r), dir.dot(_f));
    const wP = w.dot(_r), wY = -w.dot(_u), wR = w.dot(_f);
    inp.pitch = THREE.MathUtils.clamp(pitchErr * 3.5 - wP * 0.55, -1, 1);
    inp.yaw = THREE.MathUtils.clamp(yawErr * 3.5 - wY * 0.55, -1, 1);
    const rollErr = Math.atan2(_l.dot(upHint), _u.dot(upHint)); // >0: left side high -> roll right
    inp.roll = THREE.MathUtils.clamp(rollErr * 2.5 - wR * 0.4, -1, 1);
    inp.steer = inp.yaw;
    inp.powerslide = false;
  },

  aerialControl(dt, ctx) {
    const car = this.car;
    const inp = car.input;
    const ball = ctx.world.ball;
    // target the ball's predicted position at a time we can reach
    const pred = ctx.pred;
    let s = pred[pred.length - 1];
    for (let i = 1; i < pred.length; i++) {
      const p = pred[i];
      const d = p.pos.distanceTo(car.pos) - R - 40;
      const v = car.vel.length();
      if (d / Math.max(900, v + 500 * p.t) <= p.t) { s = p; break; }
    }
    const t = Math.max(0.1, s.t);
    // required average acceleration (beyond gravity)
    _a.copy(s.pos).sub(car.pos).addScaledVector(car.vel, -t).multiplyScalar(2 / (t * t));
    _a.y += GRAVITY;
    const need = _a.length();
    if (need > 1500 || car.boost <= 0 || car.pos.distanceTo(ball.pos) < R + 60) {
      if (need > 1500 && !this.seq) this.aerialing = false;
    }
    _d.copy(_a).normalize();
    this.orient(_d, _t.set(0, 1, 0));
    car.forward(_f);
    inp.boost = car.boost > 0 && _f.dot(_d) > 0.75 && need > 250;
    inp.throttle = 1;
  },

  recover() {
    const car = this.car;
    const inp = car.input;
    _d.set(car.vel.x, 0, car.vel.z);
    if (_d.lengthSq() < 100) { car.forward(_d); _d.y = 0; }
    _d.normalize();
    // land wheels-down, nose along travel
    this.orient(_d, _t.set(0, 1, 0));
    inp.throttle = 1;
    inp.boost = false;
  },
};
