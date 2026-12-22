import * as THREE from 'three';
import { CAR, GRAVITY, RULES, BOOST_START } from '../config.js';
import { arenaNormal, arenaRay } from '../arena.js';
import { HO, INV_I, throttleAccel, curvature } from './carBody.js';
import { air } from './carAir.js';

const UP = new THREE.Vector3(0, 1, 0), _fwd = new THREE.Vector3(), _up = new THREE.Vector3(), _left = new THREE.Vector3(), _right = new THREE.Vector3(), _n = new THREE.Vector3(), _nSum = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qInv = new THREE.Quaternion();

export function emptyInput() {
  return { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, powerslide: false, useItem: false };
}

let carIds = 0;

export class Car {
  constructor(team, name = 'Player') {
    this.id = carIds++;
    this.team = team;
    this.name = name;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.prevPos = new THREE.Vector3();
    this.prevQuat = new THREE.Quaternion();
    this.input = emptyInput();
    this.hitPower = 1; // Rumble power hitter raises this
    this.handling = 'easy'; // 'easy' (arcade grip, default) or 'realistic' (Rocket League values)
    this.assist = false; // easy handling for people: hits bend a little toward the goal
    this.prevJump = false;
    this.boost = BOOST_START;
    this.onGround = false;
    this.groundNormal = new THREE.Vector3(0, 1, 0);
    this.wheelContacts = 0;
    this.wheelDist = [0, 0, 0, 0];
    this.hasJumped = false;
    this.canDodge = false;
    this.jumpHold = 0;
    this.noGround = 0;
    this.sinceJump = 10;
    this.dodgeTime = 0;
    this.dodgeAxis = new THREE.Vector3();
    this.dodgePitchSign = 0;
    this.boosting = false;
    this.supersonic = false;
    this.demolished = false;
    this.respawnTimer = 0;
    this.frozen = false;
    this.turtleTime = 0;
    this.selfRight = 0;
    this.yawRate = 0;
    this.steerVisual = 0;
    this.wheelSpin = 0;
    this.lastBallHit = -10;
    this.bodyHit = 0;
    this.events = null; // world event sink
    this.stats = { goals: 0, assists: 0, shots: 0, saves: 0, demos: 0, score: 0 };
  }

  forward(out) { return out.set(0, 0, 1).applyQuaternion(this.quat); }
  up(out) { return out.set(0, 1, 0).applyQuaternion(this.quat); }
  left(out) { return out.set(1, 0, 0).applyQuaternion(this.quat); }

  hitboxCenter(out) {
    return out.set(HO.x, HO.y, HO.z).applyQuaternion(this.quat).add(this.pos);
  }

  place(x, z, yaw, boost = BOOST_START) {
    this.pos.set(x, CAR.restHeight, z);
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
    this.quat.setFromAxisAngle(UP, yaw);
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.boost = boost;
    this.onGround = true;
    this.groundNormal.set(0, 1, 0);
    this.hasJumped = false;
    this.canDodge = false;
    this.jumpHold = 0;
    this.noGround = 0;
    this.dodgeTime = 0;
    this.demolished = false;
    this.supersonic = false;
    this.boosting = false;
    this.turtleTime = 0;
    this.yawRate = 0;
  }

  demolish() {
    this.demolished = true;
    this.respawnTimer = RULES.respawn;
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
    this.boosting = false;
  }

  speed() { return this.vel.length(); }

  // world-space inverse inertia applied to v (in place)
  applyInvInertia(v) {
    _qInv.copy(this.quat).invert();
    v.applyQuaternion(_qInv);
    v.x *= INV_I.x; v.y *= INV_I.y; v.z *= INV_I.z;
    return v.applyQuaternion(this.quat);
  }

  step(dt) {
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    if (this.demolished || this.frozen) {
      this.boosting = false;
      this.prevJump = this.input.jump;
      return;
    }
    const inp = this.input;
    const jumpPressed = inp.jump && !this.prevJump;
    this.prevJump = inp.jump;
    this.sinceJump += dt;
    if (this.noGround > 0) this.noGround -= dt;

    this.forward(_fwd);
    this.up(_up);
    this.left(_left);

    // --- wheel ray casts (suspension contacts)
    let contacts = 0;
    let distSum = 0;
    _nSum.set(0, 0, 0);
    if (this.noGround <= 0) {
      const maxLen = CAR.restHeight + 14;
      for (let i = 0; i < 4; i++) {
        const w = CAR.wheels[i];
        _p.copy(this.pos).addScaledVector(_left, w.x).addScaledVector(_fwd, w.z);
        const t = arenaRay(_p.x, _p.y, _p.z, -_up.x, -_up.y, -_up.z, maxLen);
        this.wheelDist[i] = t;
        if (t >= 0) {
          contacts++;
          distSum += t;
          _p.addScaledVector(_up, -t + 2);
          arenaNormal(_p.x, _p.y, _p.z, _n);
          _nSum.add(_n);
        }
      }
    } else {
      this.wheelDist.fill(-1);
    }
    this.wheelContacts = contacts;

    let grounded = false;
    if (contacts >= 2) {
      _n.copy(_nSum).normalize();
      if (_n.dot(_up) > 0.55) {
        grounded = true;
        // gravity pulls harder away from the surface than the wheels can stick (ceiling)
        if (-GRAVITY * _n.y > CAR.stickyAccel) {
          grounded = false;
          if (contacts >= 3) { this.hasJumped = false; this.canDodge = true; this.sinceJump = 0; }
        }
      }
    }

    let airJumpPressed = jumpPressed;
    if (grounded && jumpPressed) {
      airJumpPressed = false;
      // jump off whatever surface we are on
      this.vel.addScaledVector(_up, CAR.jumpImpulse);
      this.jumpHold = CAR.jumpHoldTime;
      this.hasJumped = true;
      this.leftWithoutJump = false;
      this.canDodge = true;
      this.sinceJump = 0;
      this.noGround = 0.12;
      grounded = false;
      this.onGround = false;
      if (this.events) this.events.push({ type: 'jump', car: this });
    }

    if (grounded) {
      this.groundStep(dt, _n, distSum / contacts);
    } else {
      this.airStep(dt, airJumpPressed);
    }

    this.bodyCollide(dt, grounded);

    // speed cap + supersonic state
    const sp = this.vel.length();
    if (sp > CAR.maxSpeed) this.vel.multiplyScalar(CAR.maxSpeed / sp);
    if (sp >= CAR.supersonic) this.supersonic = true;
    else if (sp < CAR.supersonic - 100) this.supersonic = false;

    // visuals
    this.steerVisual += (inp.steer - this.steerVisual) * Math.min(1, dt * 12);
    this.forward(_fwd);
    this.wheelSpin += (this.vel.dot(_fwd) / 14) * dt;
  }

  groundStep(dt, n, avgDist) {
    const inp = this.input;
    const wasAir = !this.onGround;
    this.onGround = true;
    this.groundNormal.copy(n);
    this.hasJumped = false;
    this.leftWithoutJump = false;
    this.canDodge = false;
    this.jumpHold = 0;
    this.dodgeTime = 0;
    this.turtleTime = 0;
    this.selfRight = 0;

    if (wasAir) {
      const impact = -this.vel.dot(n);
      if (this.events && impact > 250) this.events.push({ type: 'land', car: this, strength: impact });
    }

    // align car up with the surface
    this.up(_up);
    _q.setFromUnitVectors(_up, n);
    _q2.identity().slerp(_q, 1 - Math.exp(-dt * 28));
    this.quat.premultiply(_q2).normalize();

    // gravity, with the part pressing into the surface cancelled
    this.vel.y -= GRAVITY * dt;
    const vn = this.vel.dot(n);
    if (vn < 40) this.vel.addScaledVector(n, -vn);

    // forward direction in the surface plane
    this.forward(_fwd);
    _fwd.addScaledVector(n, -_fwd.dot(n)).normalize();
    _right.crossVectors(_fwd, n).normalize();

    const vf = this.vel.dot(_fwd);
    let throttle = inp.throttle;
    const boosting = inp.boost && this.boost > 0;
    if (boosting) throttle = 1;
    let accel = 0;
    if (throttle !== 0) {
      if (vf * throttle >= 0 || Math.abs(vf) < 25) {
        accel = throttleAccel(Math.abs(vf)) * throttle;
      } else {
        accel = CAR.brakeAccel * Math.sign(throttle);
        if (Math.abs(vf) < CAR.brakeAccel * dt) accel = -vf / dt;
      }
    } else if (Math.abs(vf) > 0) {
      const dec = Math.min(CAR.coastDecel, Math.abs(vf) / dt);
      accel = -Math.sign(vf) * dec;
    }
    this.vel.addScaledVector(_fwd, accel * dt);
    if (boosting) {
      this.vel.addScaledVector(_fwd, CAR.boostAccelGround * RULES.boostPower * dt);
      this.boost = Math.max(0, this.boost - CAR.boostUsePerSec * dt);
    }
    this.boosting = boosting;

    // steering: yaw about the surface normal
    const easy = this.handling !== 'realistic';
    const vf2 = this.vel.dot(_fwd);
    let curv = curvature(vf2);
    // easy handling: tighter turning at speed so high-speed corrections don't feel sluggish
    if (easy) curv *= 1 + 0.85 * Math.min(1, Math.max(0, (Math.abs(vf2) - 300) / 1300));
    let targetYaw = -inp.steer * curv * vf2;
    if (inp.powerslide) targetYaw *= 1.35;
    this.yawRate += (targetYaw - this.yawRate) * (1 - Math.exp(-dt * (easy ? 26 : 18)));
    if (Math.abs(this.yawRate) > 1e-5) {
      _q.setFromAxisAngle(n, this.yawRate * dt);
      this.quat.premultiply(_q).normalize();
      // easy handling: the tyres carry the velocity round with the car, so it goes where it points
      if (easy && !inp.powerslide) this.vel.applyQuaternion(_q2.identity().slerp(_q, 0.85));
    }

    // lateral tire friction (weaker on walls, much weaker while power sliding)
    const grip = Math.min(1, Math.max(0.3, (GRAVITY * Math.max(0, n.y) + CAR.stickyAccel) / (GRAVITY + CAR.stickyAccel)));
    const k = (inp.powerslide ? 2.2 : easy ? 30 : 14) * grip;
    this.forward(_fwd);
    _fwd.addScaledVector(n, -_fwd.dot(n)).normalize();
    _right.crossVectors(_fwd, n).normalize();
    const vl = this.vel.dot(_right);
    this.vel.addScaledVector(_right, -vl * (1 - Math.exp(-dt * k)));

    // integrate + keep the car at ride height
    this.pos.addScaledVector(this.vel, dt);
    const corr = CAR.restHeight - avgDist;
    this.pos.addScaledVector(n, corr * (1 - Math.exp(-dt * 30)));
    // only the driven yaw remains as angular velocity
    this.angVel.copy(n).multiplyScalar(this.yawRate);
  }
}

// the rest of Car lives next door, one file per job
Object.assign(Car.prototype, air);
