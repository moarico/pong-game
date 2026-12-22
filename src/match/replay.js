// Records the last few seconds and plays goals back.
import * as THREE from 'three';
import { S, ARENA } from '../config.js';
import { SNAP_HZ } from './shared.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _bp = new THREE.Vector3(), _bq = new THREE.Quaternion();

export const replay = {
  startReplay() {
    if (this.snapFilled < SNAP_HZ * 2 || !this.app.settings.replays) { this.afterReplay(); return; }
    this.state = 'replay';
    const avail = this.snapFilled / SNAP_HZ;
    const goalAge = this.time - this.goalTime;
    this.replayEnd = Math.max(0, goalAge - 0.35);
    this.replayStart = Math.min(avail - 0.05, goalAge + 4.2);
    this.replayT = this.replayStart; // seconds before "now"
    this.replayExploded = false;
    this.app.gfx.setViews([this.replayView]);
    this.replayRig.snap();
    this.app.hud.setup([]);
    this.app.hud.hideBanner();
    this.app.hud.showReplay(this.goalInfo);
    this.ball.visible = true;
    this.effects.clear();
  },

  afterReplay() {
    if (this.state === 'replay') {
      this.app.gfx.setViews(this.views);
      this.app.hud.showReplay(null);
      this.app.hud.setup(this.views);
      this.app.hud.hideBanner();
    }
    if (this.endAfterGoal) { this.finish(); return; }
    this.kickoff();
  },

  // ---------------------------------------------------------------- replay buffer
  recordSnap() {
    const o = this.snapHead * this.snapSize;
    const s = this.snaps;
    const b = this.world.ball;
    s[o] = this.time;
    s[o + 1] = b.pos.x; s[o + 2] = b.pos.y; s[o + 3] = b.pos.z;
    s[o + 4] = b.quat.x; s[o + 5] = b.quat.y; s[o + 6] = b.quat.z; s[o + 7] = b.quat.w;
    s[o + 8] = this.ball.visible ? 1 : 0;
    let k = o + 9;
    for (const p of this.players) {
      const c = p.car;
      s[k] = c.pos.x; s[k + 1] = c.pos.y; s[k + 2] = c.pos.z;
      s[k + 3] = c.quat.x; s[k + 4] = c.quat.y; s[k + 5] = c.quat.z; s[k + 6] = c.quat.w;
      s[k + 7] = c.vel.x; s[k + 8] = c.vel.y; s[k + 9] = c.vel.z;
      s[k + 10] = (c.boosting ? 1 : 0) | (c.supersonic ? 2 : 0) | (c.demolished ? 4 : 0) | (c.onGround ? 8 : 0);
      s[k + 11] = c.steerVisual; s[k + 12] = c.wheelSpin;
      k += 13;
    }
    this.snapHead = (this.snapHead + 1) % this.snapCount;
    this.snapFilled = Math.min(this.snapCount, this.snapFilled + 1);
  },

  // index of the snapshot `age` seconds before the newest one (fractional)
  snapAt(age) {
    const f = Math.min(this.snapFilled - 1, Math.max(0, age * SNAP_HZ));
    const i0 = Math.floor(f);
    const t = f - i0;
    const a = (this.snapHead - 1 - i0 + this.snapCount * 2) % this.snapCount;
    const b = (a - 1 + this.snapCount) % this.snapCount;
    return { a: a * this.snapSize, b: b * this.snapSize, t }; // interpolate a -> b by t (older)
  },

  renderReplay(dt) {
    const { a, b, t } = this.snapAt(this.replayT);
    const s = this.snaps;
    const lerp = (i) => s[a + i] + (s[b + i] - s[a + i]) * t;
    _bp.set(lerp(1), lerp(2), lerp(3));
    _bq.set(s[a + 4], s[a + 5], s[a + 6], s[a + 7]);
    this.ball.position.copy(_bp).multiplyScalar(S);
    this.ball.quaternion.copy(_bq);
    this.ball.visible = s[a + 8] > 0.5;
    let k = 9;
    this.players.forEach((p, i) => {
      const fc = this.fakeCars[i];
      _p.set(lerp(k), lerp(k + 1), lerp(k + 2));
      _q.set(s[a + k + 3], s[a + k + 4], s[a + k + 5], s[a + k + 6]);
      _bq.set(s[b + k + 3], s[b + k + 4], s[b + k + 5], s[b + k + 6]);
      _q.slerp(_bq, t);
      fc.vel.set(s[a + k + 7], s[a + k + 8], s[a + k + 9]);
      const fl = s[a + k + 10];
      fc.boosting = !!(fl & 1); fc.supersonic = !!(fl & 2); fc.demolished = !!(fl & 4);
      fc.steerVisual = s[a + k + 11]; fc.wheelSpin = s[a + k + 12];
      p.model.update(fc, _p, _q, dt);
      fc.onGround = !!(fl & 8);
      this.app.arena.ground(i, _p, ...this.facing(_q), 0.44, 0.98, 17, !fc.demolished);
      this.effects.carTrail(fc, _p, _q, dt, p.model.look);
      if (i === this.goalScorer) { (this.scPos || (this.scPos = new THREE.Vector3())).copy(_p); (this.scQuat || (this.scQuat = new THREE.Quaternion())).copy(_q); }
      k += 13;
    });
    _p.copy(_bp);
    this.updateBall(dt, _p, 0, this.fakeCars[this.goalScorer]);
    if (!this.replayExploded && this.ball.visible === false) {
      this.replayExploded = true;
      this.effects.explosion(_bp, this.goalTeam, true, this.goalKind);
      this.app.arena.goalFlash(this.goalOf);
      this.app.audio.goal();
    }
    // ride along with the scorer until the ball is in
    const sc = this.fakeCars[this.goalScorer];
    if (sc && !sc.demolished && !this.replayExploded) this.replayRig.update(dt, sc, this.scPos, this.scQuat, _bp);
    else this.replayRig.updateReplay(dt, _bp, this.goalOf === 1 ? ARENA.halfZ : -ARENA.halfZ, this.replayT);
    this.effects.update(dt, this.replayCam);
    this.app.arena.update(dt);
    this.app.hud.update(dt);
    this.app.gfx.render();
  },
};
