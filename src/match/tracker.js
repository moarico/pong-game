// Watches how each human drives, so the coach has something true to talk about.
import { S } from '../config.js';

export class Tracker {
  constructor() { Object.assign(this, { t: 0, air: 0, fast: 0, boostSum: 0, empty: 0, ownHalf: 0, nearBall: 0, behind: 0, speed: 0, touches: 0, jumps: 0, flips: 0, boosting: 0, conceded: [], drift: 0 }); }

  sample(car, ball, dt) {
    const as = car.team === 0 ? 1 : -1;
    this.t += dt;
    this.speed += car.vel.length() * dt;
    this.boostSum += car.boost * dt;
    if (!car.onGround) this.air += dt;
    if (car.supersonic) this.fast += dt;
    if (car.boost < 5) this.empty += dt;
    if (car.boosting) this.boosting += dt;
    if (car.input.powerslide && car.onGround) this.drift += dt;
    if (car.pos.z * as < 0) this.ownHalf += dt;
    if (car.pos.distanceTo(ball.pos) < 1200) this.nearBall += dt;
    if ((ball.pos.z - car.pos.z) * as > 0) this.behind += dt;
  }

  // where the player was when they were scored on
  concede(car) { const as = car.team === 0 ? 1 : -1; this.conceded.push(car.demolished ? 'blown up' : car.pos.z * as > 1500 ? 'far up the pitch' : car.pos.z * as > -2500 ? 'around midfield' : 'back near goal'); }

  report() {
    const t = Math.max(1, this.t), pc = (x) => Math.round((100 * x) / t);
    return {
      minutesPlayed: +(t / 60).toFixed(1), ballTouches: this.touches, averageSpeedKph: Math.round((this.speed / t) * S * 3.6), supersonicPercent: pc(this.fast), airbornePercent: pc(this.air),
      averageBoost: Math.round(this.boostSum / t), emptyBoostPercent: pc(this.empty), usingBoostPercent: pc(this.boosting), ownHalfPercent: pc(this.ownHalf), closeToBallPercent: pc(this.nearBall), goalSideOfBallPercent: pc(this.behind),
      jumps: this.jumps, flips: this.flips, powerslidePercent: pc(this.drift), whereWhenConceding: this.conceded.slice(-8),
    };
  }
}
