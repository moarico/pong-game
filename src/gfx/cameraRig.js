import * as THREE from 'three';
import { S, CAMERAS } from '../config.js';
import { arenaDist, arenaNormal } from '../arena.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _t = new THREE.Vector3();
const _n = new THREE.Vector3();
const _c = new THREE.Vector3();
const _L = new THREE.Vector3();
const _u = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _target = new THREE.Vector3();
const _id = new THREE.Quaternion();

function slerpDir(out, a, b, t) {
  // rotate unit vector a toward unit vector b by fraction t
  const dot = THREE.MathUtils.clamp(a.dot(b), -1, 1);
  if (dot > 0.99999) return out.copy(b);
  _q.setFromUnitVectors(a, b);
  _id.identity().slerp(_q, t);
  return out.copy(a).applyQuaternion(_id);
}

const { smoothstep, clamp } = THREE.MathUtils;

// Eases an angle toward its target: starts and stops softly and never turns faster than `max` rad/s.
// `s` holds { v }, the current turning speed. Returns how far to turn this frame.
export function ease(s, error, time, max, dt) {
  const w = 2 / time, e = Math.exp(-w * dt), k = (s.v - w * error) * dt;
  let step = error - (error - k) * e;
  s.v = (s.v - w * k) * e;
  if (Math.abs(step) > max * dt) { step = Math.sign(step) * max * dt; s.v = step / dt; }
  return step;
}

// how far the view follows a high ball: share of its angle, and the most the camera swings down
export const TILTS = { off: { label: 'Off (level)', share: 0, most: 0 }, gentle: { label: 'Gentle', share: 0.55, most: 0.42 }, full: { label: 'Full', share: 0.8, most: 0.7 } };

// Rocket League style chase camera with ball cam. Made to be easy on the eyes: the zoom never
// changes, turns are eased and speed-limited, and bounces, flips and ramps do not move the view.
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.dir = new THREE.Vector3(0, 0, 1);
    this.camUp = new THREE.Vector3(0, 1, 0);
    this.look = new THREE.Vector3(0, 0, 1);
    this.pos = new THREE.Vector3();
    this.ballCam = true;
    this.tilt = TILTS.gentle;
    this.shakes = false; // screen shake on hits is a setting, off by default
    this.shake = 0;
    this.first = true;
    this.distance = CAMERAS.normal.dist;
    this.height = CAMERAS.normal.height;
    this.lookYaw = 0;
    this.lift = 0; // how far the camera has swung down behind the car to look up at a high ball (radians)
    this.pitch = 0; // where it looks, up from level (radians)
    this.turn = { v: 0 }; this.nod = { v: 0 }; this.sink = { v: 0 }; this.roll = { v: 0 };
    this.wallTime = 0;
    this.time = 0;
  }

  snap() { this.first = true; }

  addShake(a) { if (this.shakes) this.shake = Math.min(1, this.shake + a); }

  update(dt, car, carPos, carQuat, ballPos, lookX = 0, lookY = 0) {
    const first = this.first;
    if (first) for (const s of [this.turn, this.nod, this.sink, this.roll]) s.v = 0;
    this.time += dt;
    // The horizon stays level on the ground, on ramps and in the air. Only a car that settles on a wall moves it:
    // ball cam leans a little, car cam turns with the car because the wall is its road.
    const wall = car.onGround && car.groundNormal.y > -0.2 && car.groundNormal.y < 0.6;
    this.wallTime = wall ? this.wallTime + dt : 0;
    const ball = this.ballCam && ballPos, onWall = this.wallTime > (ball ? 0.35 : 0.12);
    const upTarget = !onWall ? WORLD_UP : ball ? _u.copy(WORLD_UP).addScaledVector(car.groundNormal, 0.35).normalize() : car.groundNormal;
    const up = this.camUp;
    if (first) up.copy(upTarget);
    else {
      const a = up.angleTo(upTarget);
      if (a > 1e-4) slerpDir(up, up, upTarget, clamp(ease(this.roll, a, 0.4, 2.4, dt) / a, 0, 1)); else this.roll.v = 0;
    }

    // which way to face, in the plane of "up"
    let hold = 1;
    if (ball) {
      _d.copy(ballPos).sub(carPos);
      if (onWall) { // look along the wall and only a little out from it, so the camera has room behind the car
        const n = car.groundNormal, out = _d.dot(n);
        _d.addScaledVector(n, -out).addScaledVector(up, -_d.dot(up));
        if (_d.length() < Math.abs(out) * 0.25) { // ball straight out from the wall: keep to the side already faced, or pick one
          const len = Math.max(1, Math.abs(out));
          _d.copy(this.dir).addScaledVector(n, -this.dir.dot(n)).addScaledVector(up, -this.dir.dot(up));
          if (_d.length() < 0.2) _d.crossVectors(up, n);
          _d.normalize().multiplyScalar(len);
        }
        _d.addScaledVector(n, clamp(out, -0.25 * _d.length(), 0.25 * _d.length()));
      }
      _d.addScaledVector(up, -_d.dot(up));
      hold = smoothstep(_d.length(), 130, 620); // a ball passing overhead must not spin the view round
    } else if (car.onGround) _d.set(0, 0, 1).applyQuaternion(carQuat);
    else { // in the air follow where the car is going, not how it tumbles
      _d.copy(car.vel); _d.addScaledVector(up, -_d.dot(up));
      hold = smoothstep(_d.length(), 200, 700);
    }
    _d.addScaledVector(up, -_d.dot(up));
    if (_d.lengthSq() < 1) {
      if (first) { _d.set(0, 0, 1).applyQuaternion(carQuat); _d.addScaledVector(up, -_d.dot(up)); }
      if (_d.lengthSq() < 0.01) { _d.copy(this.dir); hold = 0; }
    }
    _d.normalize();
    _t.copy(this.dir).addScaledVector(up, -this.dir.dot(up));
    if (_t.lengthSq() < 1e-3) _t.copy(_d);
    this.dir.copy(_t).normalize();
    if (first) this.dir.copy(_d);
    else {
      const err = Math.atan2(_n.crossVectors(this.dir, _d).dot(up), this.dir.dot(_d));
      this.dir.applyAxisAngle(up, ease(this.turn, err * hold, ball ? 0.26 : 0.24, 3.4 * hold + 0.02, dt)).normalize();
    }

    // right stick looks around
    this.lookYaw += (lookX * Math.PI * 0.95 - this.lookYaw) * Math.min(1, dt * 8);
    const viewDir = _c.copy(this.dir);
    if (Math.abs(this.lookYaw) > 0.001) viewDir.applyAxisAngle(up, -this.lookYaw);

    // a high ball: the camera sinks a little and looks up. Low bounces are ignored.
    const tracking = ball && Math.abs(this.lookYaw) < 0.3;
    let lift = 0;
    if (tracking) {
      _t.copy(ballPos).sub(carPos);
      const el = Math.asin(clamp(_t.dot(up) / Math.max(1, _t.length()), -1, 1));
      lift = Math.min(this.tilt.most, Math.max(0, el - 0.1) * this.tilt.share);
    }
    if (first) this.lift = lift; else this.lift += ease(this.sink, lift - this.lift, 0.45, 0.7, dt);

    const dist = this.distance + Math.min(30, car.vel.length() * 0.012);
    const cl = Math.cos(this.lift), sl = Math.sin(this.lift);
    const desired = _t.copy(carPos).addScaledVector(viewDir, -(dist * cl + this.height * sl * 0.5)).addScaledVector(up, this.height * cl - dist * sl + lookY * -60);
    if (first) this.pos.copy(desired);
    else this.pos.lerp(desired, 1 - Math.exp(-dt * 14));

    // keep the camera inside the arena
    for (let i = 0; i < 2; i++) {
      const d = arenaDist(this.pos.x, this.pos.y, this.pos.z);
      if (d < 40) {
        arenaNormal(this.pos.x, this.pos.y, this.pos.z, _n);
        this.pos.addScaledVector(_n, 40 - d);
      }
    }

    // where to look: straight ahead along viewDir, only the height of the view changes
    const angle = (p, lead = 0) => { _n.copy(p).sub(this.pos); const y = _n.dot(up) + lead; return Math.atan2(y, Math.max(60, _n.addScaledVector(up, lead - y).length())); };
    let pitch = Math.atan2(70 - this.height, 260 + dist);
    if (tracking && this.tilt.share) {
      const high = Math.min(1, this.lift / 0.2), toCar = angle(carPos, 10), toBall = angle(ballPos);
      const half = Math.tan(THREE.MathUtils.degToRad((this.camera.userData.fov || this.camera.fov) * 0.5));
      pitch = Math.min(toBall - (toBall - toCar) * 0.3 * high, toCar + Math.atan(half * (0.4 + 0.4 * high))); // the ball above the middle, the whole car below it
      pitch = Math.max(pitch, -0.36);
    }
    if (first) this.pitch = pitch; else this.pitch += ease(this.nod, pitch - this.pitch, 0.3, 1.1, dt);
    this.look.copy(viewDir).multiplyScalar(Math.cos(this.pitch)).addScaledVector(up, Math.sin(this.pitch)).normalize();
    this.first = false;

    this.shake = Math.max(0, this.shake - dt * 2.5);
    const s = this.shake * this.shake * 5, t = this.time;
    this.camera.up.copy(up);
    this.camera.position.set(
      (this.pos.x + Math.sin(t * 41) * s) * S,
      (this.pos.y + Math.sin(t * 53 + 1) * s) * S,
      (this.pos.z + Math.sin(t * 47 + 2) * s) * S,
    );
    _target.copy(this.pos).addScaledVector(this.look, 1000).multiplyScalar(S);
    this.camera.lookAt(_target);
  }

  // broadcast-style camera for replays
  updateReplay(dt, ballPos, goalZ, t) {
    const side = Math.sign(ballPos.x || 1);
    _t.set(side * 2600 + Math.sin(t * 0.3) * 400, 900, goalZ * 0.55);
    if (this.first) this.pos.copy(_t);
    this.pos.lerp(_t, 1 - Math.exp(-dt * 1.5));
    _L.copy(ballPos).sub(this.pos).normalize();
    if (this.first) this.look.copy(_L);
    else slerpDir(this.look, this.look, _L, 1 - Math.exp(-dt * 6));
    this.first = false;
    this.camera.up.set(0, 1, 0);
    this.camera.position.copy(this.pos).multiplyScalar(S);
    _target.copy(this.pos).addScaledVector(this.look, 1000).multiplyScalar(S);
    this.camera.lookAt(_target);
  }
}
