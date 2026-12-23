import * as THREE from 'three';
import { CAR, GRAVITY, RULES, BOOST_START } from '../config.js';
import { arenaNormal, arenaRay } from '../arena.js';
import { HO, INV_I } from './carBody.js';
import { updateSlide, tireForces } from './tires.js';
import { air } from './carAir.js';

const UP = new THREE.Vector3(0, 1, 0), _fwd = new THREE.Vector3(), _up = new THREE.Vector3(), _left = new THREE.Vector3(), _right = new THREE.Vector3(), _n = new THREE.Vector3(), _nSum = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qInv = new THREE.Quaternion();

export function emptyInput() {
  return { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, powerslide: false, useItem: false };
}

const _tire = { f: 0, r: 0, w: 0 };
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
    this.assist = false; // aim help: hits bend toward the goal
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
    this.dodgePitch = 0;
    this.dodgeRoll = 0;
    this.flipLock = 0; // no pitch control during a flip and just after
    this.boosting = false;
    this.supersonic = false;
    this.demolished = false;
    this.respawnTimer = 0;
    this.frozen = false;
    this.turtleTime = 0;
    this.selfRight = 0;
    this.yawRate = 0;
    this.slide = 0; // how far into a power slide the tyres are, 0..1
    this.slip = 0; // sideways speed on the ground
    this.boostT = 0;
    this.superT = 0;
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
    this.slide = 0;
    this.slip = 0;
    this.boostT = 0;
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
      this.flipLock = 0;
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
    if (sp >= CAR.supersonic) { this.supersonic = true; this.superT = 1; }
    else if (sp < CAR.supersonic - 100 || (this.superT -= dt) <= 0) this.supersonic = false;

    // visuals
    this.steerVisual += (inp.steer - this.steerVisual) * Math.min(1, dt * 12);
    this.forward(_fwd);
    this.wheelSpin += (this.vel.dot(_fwd) / 14) * dt;
  }

  // burns boost while the button is held; a tap always gives a short burst
  useBoost(dt) {
    const on = this.boost > 0 && (this.input.boost || (this.boosting && this.boostT < 0.1));
    this.boostT = on ? this.boostT + dt : 0;
    if (on) this.boost = Math.max(0, this.boost - CAR.boostUsePerSec * dt);
    return (this.boosting = on);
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
      this.yawRate = this.angVel.dot(n); // a spin in the air carries into the landing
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

    // the four tyres drive, brake, hold and turn the car
    const boosting = this.useBoost(dt);
    updateSlide(this, dt);
    const vf = this.vel.dot(_fwd), vr = this.vel.dot(_right);
    tireForces(this, vf, vr, this.yawRate, boosting ? 1 : inp.throttle, Math.max(0, n.y), dt, _tire);
    this.vel.addScaledVector(_fwd, _tire.f + (boosting ? CAR.boostAccelGround * RULES.boostPower * dt : 0)).addScaledVector(_right, _tire.r);
    this.yawRate = Math.max(-CAR.maxAngVel, Math.min(CAR.maxAngVel, this.yawRate + _tire.w));
    this.slip = vr;
    _q.setFromAxisAngle(n, this.yawRate * dt);
    this.quat.premultiply(_q).normalize();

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
