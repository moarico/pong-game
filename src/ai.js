import * as THREE from 'three';
import { ARENA, BALL_R as R, RULES } from './config.js';
import { wallDist2D } from './arena.js';
import { goalAt, HOOP } from './physics/hoops.js';
import { DIFFICULTY, HZ, GW, travelTime } from './ai/timing.js';
import { driving } from './ai/driving.js';
import { tactics } from './ai/tactics.js';

const _f = new THREE.Vector3(), _l = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _t = new THREE.Vector3(), _aim = new THREE.Vector3();

export class Bot {
  constructor(car, difficulty = 'pro') {
    this.car = car;
    this.tactic = 'balanced';
    this.heldFrom = 0;
    this.cfg = DIFFICULTY[difficulty] || DIFFICULTY.pro;
    car.lob = this.cfg.lob;
    this.replanT = Math.random() * 0.1;
    this.target = new THREE.Vector3();
    this.ballTarget = new THREE.Vector3();
    this.desiredSpeed = 2300;
    this.interceptT = 1;
    this.mode = 'chase';
    this.seq = null; // scripted inputs: [{t, jump, pitch, yaw, boost}]
    this.seqT = 0;
    this.stuckT = 0;
    this.reverseT = 0;
    this.aimOffset = (Math.random() - 0.5) * this.cfg.aimError;
    this.aerialing = false;
    this.lastJumpAt = -10;
    this.careT = 0;
    this.cares = true;
    this.retreatStart = -10;
  }

  get attackSign() { return this.car.team === 0 ? 1 : -1; }

  startSeq(steps) { this.seq = steps; this.seqT = 0; }

  // ctx: { world, pred, kickoff, teammates:[car], opponents:[car], time }
  // Rumble: decide whether to fire the power-up we are holding this frame
  wantItem(ctx) {
    const r = ctx.rumble;
    if (!r) return false;
    const s = r.st(this.car);
    if (!s.item || s.active || s.held < this.cfg.itemDelay) return false;
    const car = this.car;
    const ball = ctx.world.ball;
    const as = this.attackSign;
    const d = car.pos.distanceTo(ball.pos);
    car.forward(_f);
    _d.copy(ball.pos).sub(car.pos).normalize();
    const facing = _d.dot(_f);
    const ballToOurGoal = ball.vel.z * as < -500;
    let want = false;
    switch (s.item) {
      case 'grapple': want = d > 900 && d < 3800 && facing > 0.6 && ball.pos.y < 1500; break;
      case 'plunger': want = d > 900 && d < 3800 && (ballToOurGoal || ball.pos.z * as < -2500); break;
      case 'tornado': want = d < 700; break;
      case 'curveball': want = d < 4500 && ball.vel.z * as > 300 && ball.pos.z * as > -500; break;
      case 'spikes':
      case 'power': want = true; break;
      case 'boot': want = !!r.nearestOpponent(car, 2200); break;
      case 'freezer': want = ballToOurGoal && ball.pos.z * as < -1500 && d < 6000; break;
      default: break;
    }
    if (!want && s.held > 12) want = r.inRange(car, s.item);
    return want;
  }

  update(dt, ctx) {
    const car = this.car;
    const inp = car.input;
    if (car.demolished) return;
    // tap the power-up button (Rumble uses the press, not the hold)
    const fire = this.wantItem(ctx);
    inp.useItem = fire && !this.itemTap;
    this.itemTap = inp.useItem;
    this.replanT -= dt;
    if (this.replanT <= 0) {
      this.replanT = this.cfg.replan * (0.7 + Math.random() * 0.6);
      this.plan(ctx);
      this.applyTactic(ctx);
    }

    inp.throttle = 0; inp.steer = 0; inp.pitch = 0; inp.yaw = 0; inp.roll = 0;
    inp.boost = false; inp.powerslide = false;

    // scripted sequences (jumps, flips) take priority
    if (this.seq) {
      this.seqT += dt;
      let step = null;
      for (const s of this.seq) if (this.seqT >= s.t) step = s;
      if (!step || this.seqT > this.seq[this.seq.length - 1].t + 0.05 || (step.end && this.seqT >= step.t)) {
        this.seq = null;
      } else {
        inp.jump = !!step.jump;
        inp.pitch = step.pitch || 0;
        inp.yaw = step.yaw || 0;
        inp.steer = step.yaw || 0;
        inp.throttle = step.throttle ?? 1;
        inp.boost = !!step.boost && car.boost > 0;
        if (step.aerial) this.aerialControl(dt, ctx);
        return;
      }
    }
    inp.jump = false;

    if (!car.onGround) {
      if (car.turtled) {
        // tap jump to flip back over
        this.turtleTap = (this.turtleTap || 0) + 1;
        inp.jump = this.turtleTap % 8 < 4;
        return;
      }
      if (this.aerialing) this.aerialControl(dt, ctx);
      else this.recover();
      return;
    }
    this.aerialing = false;
    this.drive(dt, ctx);
  }

  plan(ctx) {
    const car = this.car;
    const ball = ctx.world.ball;
    const as = this.attackSign;
    const pred = ctx.pred;
    car.forward(_f);
    const speed = car.vel.length();
    const boostOk = car.boost > 8 && this.cfg.boost > 0.3;
    const vmax = boostOk ? Math.min(this.cfg.maxSpeed, 2200) : 1400;
    const accel = boostOk ? 1900 : 1000;

    // --- kickoff
    if (ctx.kickoff) {
      const taker = this.isClosest(ctx, ball.pos);
      if (taker) {
        this.mode = 'kickoff';
        this.target.copy(ball.pos).add(_t.set(0, 0, -as * 40));
        this.ballTarget.copy(ball.pos);
        this.desiredSpeed = 2300;
        return;
      }
      this.mode = 'support';
      this.setSupportTarget(ctx, true);
      return;
    }

    // --- find intercept
    const reach = this.cfg.jumpReach;
    let hit = null;
    let ownGoalDanger = null;
    for (let i = 2; i < pred.length; i += 2) {
      const s = pred[i];
      if (!ownGoalDanger && (RULES.hoops ? goalAt(s.pos) === car.team : s.pos.z * as < -(HZ + R * 0.5) && Math.abs(s.pos.x) < GW + 100)) ownGoalDanger = s;
      if (hit) continue;
      if (s.pos.y > reach + R) continue;
      this.shotDir(s.pos, ownGoalDanger || ctx.threatOwn, _a);
      _t.copy(s.pos).addScaledVector(_a, -(R + 70));
      _d.copy(_t).sub(car.pos).setY(0);
      const dist = _d.length();
      _d.normalize();
      const ang = Math.acos(THREE.MathUtils.clamp(_d.dot(_f.clone().setY(0).normalize()), -1, 1));
      const v0 = car.vel.dot(_d);
      let eta = travelTime(Math.max(0, dist - 60), v0, vmax, accel) + ang * 0.32;
      if (s.pos.y > 150) eta += 0.1;
      if (eta <= s.t + 0.02) { hit = s; break; }
    }
    if (!hit) hit = pred[pred.length - 1];
    this.interceptT = hit.t;
    this.ballTarget.copy(hit.pos);

    // --- role in the team
    let attacker = true;
    for (const mate of ctx.teammates) {
      if (mate === car || mate.demolished) continue;
      const theirs = mate.pos.distanceTo(hit.pos) / Math.max(800, mate.vel.length() * 0.8 + 600);
      const mine = car.pos.distanceTo(hit.pos) / Math.max(800, speed * 0.8 + 600);
      const mateBehind = (hit.pos.z - mate.pos.z) * as > 0;
      if (theirs + (mateBehind ? 0 : 0.6) < mine - 0.15) { attacker = false; break; }
    }

    // wrong side of the ball (between ball and opponent goal)?
    const ahead = (car.pos.z - hit.pos.z) * as;
    const ballOnOurHalf = hit.pos.z * as < 0;
    const danger = !!ownGoalDanger;

    if (danger && (ahead > -200 || attacker)) {
      // shadow back / save
      if (ahead > 300) {
        this.mode = 'retreat';
        this.setRetreatTarget(hit.pos);
        this.desiredSpeed = 2300;
        return;
      }
      this.mode = 'save';
      this.setHitTarget(hit, ownGoalDanger);
      return;
    }

    if (!attacker) {
      if (car.boost < 30 && Math.random() < this.cfg.boost && this.setBoostTarget(ctx)) { this.mode = 'boost'; return; }
      this.mode = 'support';
      this.setSupportTarget(ctx, false);
      return;
    }

    // wrong side: go around/back (with hysteresis so we don't flip-flop)
    this.careT -= this.cfg.replan;
    if (this.careT <= 0) { this.careT = 2; this.cares = Math.random() < this.cfg.wrongSideCare; }
    const stillRetreating = this.mode === 'retreat' && ahead > -150 && ctx.time - this.retreatStart < 3;
    if ((ahead > 250 && this.cares) || stillRetreating) {
      if (this.mode !== 'retreat') this.retreatStart = ctx.time;
      this.mode = 'retreat';
      if (ballOnOurHalf || ahead > 1500) this.setRetreatTarget(hit.pos);
      else this.target.set(hit.pos.x * 0.5 + (car.pos.x > hit.pos.x ? 900 : -900), 0, hit.pos.z - as * 1300);
      this.clampTarget();
      this.desiredSpeed = 2300;
      return;
    }

    if (car.boost < 15 && !ballOnOurHalf && hit.t > 2.2 && this.setBoostTarget(ctx)) { this.mode = 'boost'; return; }

    this.mode = 'attack';
    this.setHitTarget(hit, null);
  }

  aimPoint(ballPos, danger) {
    const as = this.attackSign;
    if (danger) {
      // clear it toward the side wall, away from our goal
      return _aim.set(ballPos.x >= 0 ? 4000 : -4000, 0, ballPos.z + as * 3000);
    }
    if (RULES.hoops) return _aim.set(THREE.MathUtils.clamp(this.aimOffset, -200, 200), 0, as * HOOP.z);
    return _aim.set(THREE.MathUtils.clamp(ballPos.x * 0.25 + this.aimOffset, -GW + 150, GW - 150), 0, as * (HZ + 300));
  }

  // Shot direction from the ball, bent toward our approach direction when the
  // ideal line would need a long detour (or would put us behind a wall).
  shotDir(ballPos, danger, out) {
    const aim = this.aimPoint(ballPos, danger);
    out.copy(aim).sub(ballPos).setY(0).normalize();
    _l.copy(ballPos).sub(this.car.pos).setY(0);
    if (_l.lengthSq() < 1) return out;
    _l.normalize();
    const ang = Math.acos(THREE.MathUtils.clamp(out.dot(_l), -1, 1));
    const f = THREE.MathUtils.clamp((ang - 0.6) / 1.6, 0, 0.75);
    if (f > 0) out.lerp(_l, f).normalize();
    return out;
  }

  setHitTarget(hit, danger) {
    const car = this.car;
    this.shotDir(hit.pos, danger, _a);
    const dist = _t.copy(hit.pos).sub(car.pos).setY(0).length();
    // approach from behind the ball along the shot line, staying off the walls
    let back = THREE.MathUtils.clamp(dist * 0.45, R + 40, 1200);
    while (back > R + 40) {
      _t.copy(hit.pos).addScaledVector(_a, -back);
      if (wallDist2D(_t.x, _t.z) < -320 && Math.abs(_t.z) < HZ - 250) break;
      back -= 80;
    }
    back = Math.max(back, R + 40);
    this.target.copy(hit.pos).addScaledVector(_a, -back);
    this.target.y = 0;
    this.clampTarget();
    const travel = car.pos.distanceTo(this.target) + back;
    const timeLeft = Math.max(0.05, hit.t);
    const bouncing = hit.pos.y > 180;
    this.desiredSpeed = bouncing ? THREE.MathUtils.clamp(travel / timeLeft, 300, 2300) : 2300;
    // close to the ball but pointing the wrong way: slow down to turn tighter
    car.forward(_f);
    _f.setY(0).normalize();
    const misalign = Math.acos(THREE.MathUtils.clamp(_f.dot(_a), -1, 1));
    if (dist < 1100 && misalign > 0.6 && !danger) this.desiredSpeed = Math.min(this.desiredSpeed, 700 + (1100 - Math.min(1100, misalign * 500)));
  }

  setRetreatTarget(ballPos) {
    const as = this.attackSign;
    // back post on the far side from the ball
    const x = ballPos.x > 0 ? -GW * 0.8 : GW * 0.8;
    this.target.set(x, 0, -as * (HZ - 350));
  }

  setSupportTarget(ctx, kickoff) {
    const car = this.car;
    const ball = ctx.world.ball;
    const as = this.attackSign;
    const idx = ctx.teammates.indexOf(car);
    const side = idx % 2 === 0 ? -1 : 1;
    if (kickoff) {
      if (car.boost < 60 && Math.abs(car.pos.x) > 1000) {
        this.target.set(Math.sign(car.pos.x) * 3072, 0, -as * 4096);
      } else {
        this.target.set(0, 0, -as * (HZ - 500));
      }
    } else {
      const z = ball.pos.z - as * (2200 + idx * 900);
      this.target.set(ball.pos.x * 0.35 + side * 1100, 0, Math.max(-HZ + 400, Math.min(HZ - 400, z * as)) * as);
    }
    this.clampTarget();
    const d = car.pos.distanceTo(this.target);
    this.desiredSpeed = d > 1500 ? 2300 : d > 400 ? 1400 : 300;
  }

  setBoostTarget(ctx) {
    const car = this.car;
    const as = this.attackSign;
    let best = null, bestD = Infinity;
    for (const p of ctx.world.pads) {
      if (!p.big || !p.active) continue;
      if (p.z * as > 1500) continue; // stay out of the opponent's corners
      const d = Math.hypot(p.x - car.pos.x, p.z - car.pos.z);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (!best || bestD > 4500) return false;
    this.target.set(best.x, 0, best.z);
    this.desiredSpeed = 2300;
    return true;
  }

  clampTarget() {
    this.target.x = THREE.MathUtils.clamp(this.target.x, -ARENA.halfX + 250, ARENA.halfX - 250);
    this.target.z = THREE.MathUtils.clamp(this.target.z, -HZ + 150, HZ - 150);
  }

  isClosest(ctx, p) {
    const my = this.car.pos.distanceTo(p);
    for (const m of ctx.teammates) {
      if (m === this.car) continue;
      const d = m.pos.distanceTo(p);
      if (d < my - 5 || (Math.abs(d - my) <= 5 && m.pos.x * this.attackSign < this.car.pos.x * this.attackSign)) return false;
    }
    return true;
  }
}

// the rest of Bot lives next door, one file per job
Object.assign(Bot.prototype, driving, tactics);
