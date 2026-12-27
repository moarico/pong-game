// Team tactics: small changes to where a bot goes once its normal plan is made. They change
// the way a side plays, never how fast or accurate it is.
import * as THREE from 'three';
import { HZ } from './timing.js';

export const TACTICS = {
  balanced: { label: 'Balanced', about: 'plays it straight' },
  attack: { label: 'All-out attack', about: 'everyone pushes up' },
  defend: { label: 'Park the bus', about: 'sits near its own goal' },
  counter: { label: 'Counter-attack', about: 'waits, then breaks fast' },
  hunt: { label: 'Rough them up', about: 'drives at opponents' },
};

const _p = new THREE.Vector3();

export const tactics = {
  // called right after plan(); saving, retreating and the kickoff are never overruled
  applyTactic(ctx) {
    const t = this.tactic;
    if (!t || t === 'balanced' || (this.mode !== 'attack' && this.mode !== 'support')) return;
    const as = this.attackSign, car = this.car, ball = ctx.world.ball;
    if (ball.attachedTo === car) return;
    const theirEnd = this.ballTarget.z * as; // above 0: the ball is in their half
    if (t === 'attack') {
      if (this.mode === 'support') { this.target.z += as * 1300; this.clampTarget(); this.desiredSpeed = 2300; }
      return;
    }
    if (t === 'hunt') {
      if (theirEnd < -2200 || car.boost < 20 || this.interceptT < 0.8) return;
      let prey = null, best = 3000;
      for (const o of ctx.opponents) {
        if (o.demolished || !o.onGround) continue;
        const d = o.pos.distanceTo(car.pos);
        if (d < best) { best = d; prey = o; }
      }
      if (!prey) return;
      this.mode = 'hunt';
      this.target.copy(prey.pos).addScaledVector(prey.vel, Math.min(0.6, best / 2600)).setY(0);
      this.clampTarget();
      this.desiredSpeed = 2300;
      return;
    }
    // defend and counter hold a line between the ball and their goal, but not for ever
    const line = t === 'defend' ? 0.55 : 0.3;
    const waits = this.mode === 'support' || (theirEnd > (t === 'defend' ? -600 : 300) && this.interceptT > 0.9);
    if (!waits) { this.heldFrom = 0; return; }
    if (this.mode === 'attack') {
      if (!this.heldFrom) this.heldFrom = ctx.time;
      const held = ctx.time - this.heldFrom;
      if (held > 7) this.heldFrom = 0;
      else if (held > 3.5) return; // nobody is coming: go and get it
    }
    _p.set(ball.pos.x * 0.4, 0, -as * HZ);
    this.target.set(ball.pos.x, 0, ball.pos.z).lerp(_p, line);
    this.clampTarget();
    this.mode = 'support';
    this.desiredSpeed = car.pos.distanceTo(this.target) > 1200 ? 2300 : 900;
  },
};
