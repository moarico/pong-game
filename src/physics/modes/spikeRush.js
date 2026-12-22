// Spike Rush: the ball sticks to the first car that touches it.
import * as THREE from 'three';
import { BALL_R as R } from '../../config.js';
import { NoRules } from './shared.js';

const _a = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();

// ---------------------------------------------------------------------------
// Spike Rush: shortly after kickoff the ball grows spikes and sticks to the first car that
// touches it. Carry it into the goal, flip to throw it, or tap the item button to drop it.
// Any opponent who hits the carrier, or the ball they carry, blows them up.
export class SpikeRush extends NoRules {
  constructor(world) {
    super();
    this.world = world;
    this.name = 'spikerush';
    this.prev = new Map();
    this.reset();
  }

  reset() {
    this.arm = 1.6; // seconds until the spikes come out
    this.offset = new THREE.Vector3();
    this.hold = 0;
    this.world.ball.attachedTo = null;
  }

  get armed() { return this.arm <= 0; }
  noPads(car) { return this.world.ball.attachedTo === car; }

  release(launch) {
    const ball = this.world.ball, car = ball.attachedTo;
    if (!car) return;
    ball.attachedTo = null;
    this.arm = 0.9;
    ball.vel.copy(car.vel);
    if (launch) { ball.vel.addScaledVector(car.forward(_f), 1000); ball.vel.y += 260; }
    this.world.events.push({ type: 'spikeDrop', car });
  }

  preStep(dt) {
    const ball = this.world.ball, was = this.arm;
    if (!ball.frozen && !ball.attachedTo) this.arm -= dt;
    if (was > 0 && this.arm <= 0) this.world.events.push({ type: 'spikesOut', point: ball.pos.clone() });
    for (const car of this.world.cars) {
      const use = !!car.input.useItem;
      if (use && !this.prev.get(car) && ball.attachedTo === car) this.release(false);
      this.prev.set(car, use);
    }
    if (ball.attachedTo) {
      this.hold += dt;
      // a carrier that is stuck somewhere loses the ball again
      this.slow = ball.attachedTo.vel.lengthSq() < 150 * 150 ? (this.slow || 0) + dt : 0;
      if (this.slow > 3.5) { this.slow = 0; this.release(false); }
    }
  }

  preBall() {
    const ball = this.world.ball, car = ball.attachedTo;
    if (!car) return;
    if (car.demolished) { this.release(false); return; }
    ball.prevPos.copy(ball.pos);
    ball.prevQuat.copy(ball.quat);
    ball.pos.copy(car.pos).add(_a.copy(this.offset).applyQuaternion(car.quat));
    ball.pos.y = Math.max(R, ball.pos.y);
    ball.vel.copy(car.vel);
  }

  onTouch(car) {
    const ball = this.world.ball;
    if (ball.attachedTo) {
      if (ball.attachedTo.team !== car.team) this.onCars(ball.attachedTo, car); // hitting the ball counts too
      return;
    }
    if (!this.armed) return;
    this.offset.copy(ball.pos).sub(car.pos).applyQuaternion(_q.copy(car.quat).invert());
    // carried up out of the way, so the car can still steer and see
    this.offset.y = Math.max(this.offset.y, 60);
    this.offset.setLength(Math.max(this.offset.length(), R + 46));
    ball.attachedTo = car;
    this.hold = 0;
    this.world.events.push({ type: 'spiked', car, point: ball.pos.clone() });
  }

  onCars(a, b) {
    const c = this.world.ball.attachedTo;
    if (!c || a.team === b.team || (a !== c && b !== c) || a.demolished || b.demolished || this.hold < 0.25) return;
    const by = a === c ? b : a, point = c.pos.clone();
    c.demolish();
    by.stats.demos++;
    this.world.events.push({ type: 'demo', car: c, by, point });
    this.release(false);
  }

  postStep() {
    const c = this.world.ball.attachedTo;
    if (c) for (const e of this.world.events) if (e.type === 'dodge' && e.car === c) { this.release(true); break; }
  }
}
