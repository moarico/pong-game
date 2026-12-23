// A car off the ground: jumps, flips, air control, and its body hitting things.
import * as THREE from 'three';
import { CAR, GRAVITY, RULES } from '../config.js';
import { arenaDist, arenaNormal } from '../arena.js';
import { BODY_POINTS } from './carBody.js';
import { updateSlide } from './tires.js';

const UP = new THREE.Vector3(0, 1, 0), _fwd = new THREE.Vector3(), _up = new THREE.Vector3(), _left = new THREE.Vector3(), _right = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _r = new THREE.Vector3(), _t = new THREE.Vector3(), _t2 = new THREE.Vector3(), _J = new THREE.Vector3(), _vp = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

export const air = {
  airStep(dt, jumpPressed) {
    const inp = this.input;
    if (this.onGround) {
      // just left the ground without jumping: keep one jump/dodge available
      this.onGround = false;
      if (!this.hasJumped) { this.canDodge = true; this.sinceJump = 0; this.hasJumped = true; this.leftWithoutJump = true; }
    }
    this.onGround = false;
    updateSlide(this, dt); // hold power slide before landing and the car lands sliding
    this.slip = 0;

    this.forward(_fwd);
    this.up(_up);
    this.left(_left);
    _right.copy(_left).negate();

    this.vel.y -= GRAVITY * dt;

    // holding jump makes the first jump higher; even a tap lasts a moment
    if (this.jumpHold > 0) {
      const held = CAR.jumpHoldTime - this.jumpHold;
      if (inp.jump || held < 0.025) {
        this.vel.addScaledVector(_up, CAR.jumpHoldAccel * (held < 0.025 ? 0.62 : 1) * dt);
        this.jumpHold -= dt;
        this.sinceJump = 0; // the time to use the second jump starts when the first one ends
      } else {
        this.jumpHold = 0;
      }
    }

    // second jump: double jump or dodge
    const jumpWindow = this.leftWithoutJump ? 1e9 : CAR.doubleJumpWindow;
    if (jumpPressed && this.canDodge && this.sinceJump < jumpWindow) {
      this.canDodge = false;
      this.jumpHold = 0;
      let fx = -inp.pitch, sx = inp.yaw + inp.roll;
      if (Math.abs(inp.pitch) + Math.abs(inp.yaw) + Math.abs(inp.roll) >= 0.5) {
        // always a full flip in the direction of the stick
        const l = Math.hypot(fx, sx) || 1;
        fx /= l; sx /= l;
        this.dodgePitch = -fx * CAR.flipPitch;
        this.dodgeRoll = sx * CAR.flipRoll;
        if (Math.abs(fx) < 0.1) fx = 0;
        if (Math.abs(sx) < 0.1) sx = 0;
        // horizontal frame from the car heading
        _t.set(_fwd.x, 0, _fwd.z);
        if (_t.lengthSq() < 1e-4) _t.set(-_up.x, 0, -_up.z);
        _t.normalize();
        _t2.set(-_t.z, 0, _t.x); // right of heading
        // flipping sideways or against the way you travel pushes harder the faster you go
        const vf = this.vel.dot(_fwd), k = Math.min(1, Math.abs(vf) / CAR.maxSpeed);
        const back = Math.abs(vf) < 100 ? fx < 0 : (fx >= 0) !== (vf >= 0);
        const fImp = CAR.dodgeImpulse * (back ? (1 + 1.5 * k) * (16 / 15) : 1);
        const sImp = CAR.dodgeImpulse * (1 + 0.9 * k);
        this.vel.addScaledVector(_t, fx * fImp).addScaledVector(_t2, sx * sImp);
        this.dodgeTime = CAR.dodgeTime;
        this.flipLock = CAR.dodgeTime + 0.3;
        if (this.events) this.events.push({ type: 'dodge', car: this });
      } else {
        this.vel.addScaledVector(_up, CAR.jumpImpulse);
        if (this.events) this.events.push({ type: 'jump', car: this });
      }
    }

    // rotation
    if (this.selfRight > 0) {
      // flipping back onto the wheels after landing on the roof/side
      this.selfRight -= dt;
      _t.set(_fwd.x, 0, _fwd.z);
      if (_t.lengthSq() < 1e-3) _t.set(-_up.x, 0, -_up.z);
      if (_t.lengthSq() < 1e-6) _t.set(0, 0, 1);
      _t.normalize();
      _q2.setFromAxisAngle(UP, Math.atan2(_t.x, _t.z));
      this.quat.slerp(_q2, 1 - Math.exp(-dt * 9));
      this.angVel.set(0, 0, 0);
    } else {
      let wP = this.angVel.dot(_right), wY = this.angVel.dot(_up), wR = this.angVel.dot(_fwd);
      let control = true;
      if (this.dodgeTime > 0) {
        // the flip spins the car up; pulling the stick against it cancels the pitch
        const cancel = this.dodgePitch * inp.pitch > 0 ? Math.min(1, Math.abs(inp.pitch)) : 0;
        wP += this.dodgePitch * (1 - cancel) * dt;
        wR += this.dodgeRoll * dt;
        control = cancel > 0;
        // height is kept at first, then the flip levels out
        const age = CAR.dodgeTime - this.dodgeTime;
        if (age >= 0.15 && (this.vel.y < 0 || age < 0.21)) this.vel.y *= Math.pow(0.65, dt * 120);
        this.dodgeTime -= dt;
      }
      if (control) {
        const pitchIn = this.flipLock > 0 ? 0 : inp.pitch;
        let yawIn = inp.yaw, rollIn = inp.roll;
        if (inp.powerslide) { rollIn = Math.max(-1, Math.min(1, rollIn + inp.yaw)); yawIn = 0; }
        wP += (CAR.airPitch * pitchIn - CAR.dampPitch * wP * (1 - Math.abs(pitchIn))) * dt;
        wY += (-CAR.airYaw * yawIn - CAR.dampYaw * wY * (1 - Math.abs(yawIn))) * dt;
        wR += (CAR.airRoll * rollIn - CAR.dampRoll * wR) * dt;
      }
      this.angVel.copy(_right).multiplyScalar(wP).addScaledVector(_up, wY).addScaledVector(_fwd, wR);
    }
    if (this.flipLock > 0) this.flipLock -= dt;
    const w = this.angVel.length();
    if (w > CAR.maxAngVel) this.angVel.multiplyScalar(CAR.maxAngVel / w);

    // boost / air throttle
    if (this.useBoost(dt)) this.vel.addScaledVector(_fwd, CAR.boostAccelAir * RULES.boostPower * dt);
    if (inp.throttle !== 0) this.vel.addScaledVector(_fwd, CAR.airThrottleAccel * inp.throttle * dt);

    // integrate
    this.pos.addScaledVector(this.vel, dt);
    const wl = this.angVel.length();
    if (wl > 1e-6) {
      _t.copy(this.angVel).divideScalar(wl);
      _q.setFromAxisAngle(_t, wl * dt);
      this.quat.premultiply(_q).normalize();
    }

    // stuck on the roof/side: jump (or wait) to flip back over
    this.up(_up);
    arenaNormal(this.pos.x, this.pos.y, this.pos.z, _n);
    this.turtled = this.bodyHit > 0 && this.vel.lengthSq() < 300 * 300 && _up.dot(_n) < 0.5;
    if (this.turtled) {
      this.turtleTime += dt;
      if ((jumpPressed && this.turtleTime > 0.15) || this.turtleTime > 2.5) {
        this.vel.y += 340;
        this.selfRight = 0.6;
        this.turtleTime = 0;
        this.canDodge = false;
      }
    } else {
      this.turtleTime = 0;
    }
  },

  // Resolve hitbox penetration with the arena.
  bodyCollide(dt, grounded) {
    this.bodyHit = Math.max(0, this.bodyHit - dt);
    for (let iter = 0; iter < 3; iter++) {
      let deepest = 0;
      let idx = -1;
      for (let i = 0; i < BODY_POINTS.length; i++) {
        _p.copy(BODY_POINTS[i]).applyQuaternion(this.quat).add(this.pos);
        const d = arenaDist(_p.x, _p.y, _p.z);
        if (d < deepest) {
          if (grounded) {
            arenaNormal(_p.x, _p.y, _p.z, _n);
            this.up(_up);
            if (Math.abs(_n.dot(_up)) > 0.6) continue;
          }
          deepest = d;
          idx = i;
        }
      }
      if (idx < 0) return;
      _p.copy(BODY_POINTS[idx]).applyQuaternion(this.quat).add(this.pos);
      arenaNormal(_p.x, _p.y, _p.z, _n);
      this.pos.addScaledVector(_n, -deepest + 0.1);
      this.bodyHit = 0.2;
      _r.copy(_p).sub(this.pos);
      if (grounded) {
        const vn = this.vel.dot(_n);
        if (vn < 0) this.vel.addScaledVector(_n, -vn * 1.2);
        continue;
      }
      // rigid body impulse with friction
      _vp.crossVectors(this.angVel, _r).add(this.vel);
      const vn = _vp.dot(_n);
      if (vn >= 0) continue;
      _t.crossVectors(_r, _n);
      this.applyInvInertia(_t);
      _t2.crossVectors(_t, _r);
      const kN = 1 / CAR.mass + _n.dot(_t2);
      const e = vn < -350 ? 0.3 : 0.0;
      const jn = (-(1 + e) * vn) / kN;
      _J.copy(_n).multiplyScalar(jn);
      // friction
      _t.copy(_vp).addScaledVector(_n, -vn);
      const tl = _t.length();
      if (tl > 1e-3) {
        _t.divideScalar(tl);
        const jt = Math.min(0.6 * jn, (tl * CAR.mass) / 2);
        _J.addScaledVector(_t, -jt);
      }
      this.vel.addScaledVector(_J, 1 / CAR.mass);
      _t.crossVectors(_r, _J);
      this.angVel.add(this.applyInvInertia(_t));
    }
  },
};
