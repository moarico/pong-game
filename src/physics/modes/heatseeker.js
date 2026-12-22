// Heatseeker: the ball curves toward the goal of the team that did not touch it last.
import * as THREE from 'three';
import { BALL_R as R, GRAVITY } from '../../config.js';
import { HZ, GW, GH, attackZ, NoRules } from './shared.js';

const _a = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Heatseeker: after every touch the ball homes in on the toucher's target goal
// and speeds up a little. Hitting the backboard sends it back the other way.
export class Heatseeker extends NoRules {
  constructor(world) {
    super();
    this.world = world;
    this.name = 'heatseeker';
    this.reset();
    world.ball.force = (st, dt) => this.force(st, dt);
  }

  reset() {
    this.team = -1;
    this.speed = 0;
    this.lastBoost = -10;
    this.lastFlip = -10;
  }

  onTouch(car) {
    const t = this.world.time;
    if (car.team !== this.team || t - this.lastBoost > 0.5) {
      this.speed = Math.min(4200, Math.max(1500, this.speed + 160));
      this.lastBoost = t;
    }
    this.team = car.team;
  }

  force(st, dt) {
    if (this.team < 0) return;
    _a.set(0, 330, attackZ(this.team)).sub(st.pos);
    const dist = _a.length();
    if (dist < 1) return;
    _a.multiplyScalar(this.speed / dist);
    st.vel.y += GRAVITY * dt * 0.92; // it flies rather than falls
    st.vel.lerp(_a, 1 - Math.exp(-dt * 1.5));
  }

  postStep() {
    if (this.team < 0) return;
    const b = this.world.ball;
    const wallZ = (this.team === 0 ? 1 : -1) * HZ;
    const nearWall = Math.abs(b.pos.z - wallZ) < R + 40;
    const inMouth = Math.abs(b.pos.x) < GW && b.pos.y < GH;
    if (nearWall && !inMouth && this.world.time - this.lastFlip > 0.6) {
      // backboard: send it back toward the shooter's own goal
      this.team = 1 - this.team;
      this.lastFlip = this.world.time;
      this.world.events.push({ type: 'heatseekFlip', point: b.pos.clone() });
    }
  }
}
