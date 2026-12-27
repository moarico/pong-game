// Turns what happens in the physics world into sound, effects, points and messages.
import * as THREE from 'three';
import { S, TEAM_COLORS, ARENA } from '../config.js';
import { predictBall } from '../physics/ball.js';
import { BOT_CHAT, pick } from './shared.js';

export const events = {
  // ---------------------------------------------------------------- points and chat
  award(car, pts, label) {
    car.stats.score += pts;
    this.app.booth.moment(car, label);
    const p = this.humans.find((h) => h.car === car);
    if (p) { this.app.hud.points(p.viewIndex, label, pts); this.app.audio.point(); }
  },

  feedCar(car, name, team) { return `<b class="t${team ?? car.team}">${name || car.name}</b>`; },

  say(p, text) { this.app.hud.chat(p.name, text, p.car.team); this.app.audio.click(); },

  // a bot types something, now and then
  botTalk(kind, chance, who = null, team = -1) {
    if (Math.random() > chance) return;
    const list = who ? [who] : this.players.filter((p) => !p.human && (team < 0 || p.car.team === team));
    if (!list.length) return;
    (this.talk || (this.talk = [])).push({ t: 0.7 + Math.random() * 1.6, p: pick(list), text: pick(BOT_CHAT[kind]) });
  },

  processEvents() {
    const app = this.app;
    const ev = this.world.events;
    const humanCars = this.humans.map((p) => p.car);
    const near = (pt) => {
      if (!pt || humanCars.length === 0) return 0.6;
      let d = Infinity;
      for (const c of humanCars) d = Math.min(d, c.pos.distanceTo(pt));
      return Math.max(0.15, 1 - d / 7000);
    };
    for (const e of ev) {
      const hp = e.car ? this.humans.find((p) => p.car === e.car) : null;
      switch (e.type) {
        case 'ballHit':
          if (e.strength > 350) this.effects.hit(e.point, e.strength);
          this.ballModel.hit(e.strength / 1800);
          {
            if (e.strength > 250) app.audio.hit(e.strength * near(e.point));
            if (hp) {
              app.input.rumble(hp.device, Math.min(1, e.strength / 2500), 0.4, 120);
              if (e.strength > 1500) hp.view.rig.addShake(Math.min(0.45, e.strength / 7000));
            }
            this.onTouch(e.car);
          }
          break;
        case 'bounce':
          if (e.strength > 400) app.audio.bounce(e.strength * near(e.point));
          break;
        case 'jump':
          if (hp) { app.audio.jump(); hp.track.jumps++; }
          break;
        case 'dodge':
          if (hp) { app.audio.dodge(); hp.track.flips++; }
          break;
        case 'land':
          if (hp) { app.audio.land(e.strength); app.input.rumble(hp.device, 0.15, 0.2, 60); }
          break;
        case 'bump':
          {
            app.audio.bump();
            const bp = this.humans.find((p) => p.car === e.by);
            if (hp) app.input.rumble(hp.device, 0.7, 0.5, 200);
            if (bp) app.input.rumble(bp.device, 0.4, 0.3, 120);
          }
          break;
        case 'demo':
          this.effects.demolition(e.point, e.car.team);
          this.award(e.by, 25, 'DEMOLITION');
          {
            app.audio.demo();
            for (const h of this.humans) {
              const d = h.car.pos.distanceTo(e.point);
              if (d < 3000 && h.view) h.view.rig.addShake(h.car === e.car || h.car === e.by ? 0.9 : 0.6 * (1 - d / 3000));
            }
            app.hud.addFeed(this.feedCar(e.by), '💥', this.feedCar(e.car));
            if (hp) { app.input.rumble(hp.device, 1, 1, 450); app.hud.viewCenter(hp.viewIndex, 'DEMOLISHED', 2.8); }
            const ap = this.humans.find((p) => p.car === e.by);
            if (ap) { app.input.rumble(ap.device, 0.6, 0.6, 200); }
          }
          break;
        case 'itemGet':
          if (hp) { app.audio.itemGet(); app.input.rumble(hp.device, 0.15, 0.3, 90); }
          break;
        case 'itemUse':
          app.audio.itemUse(e.item, near(e.car.pos));
          if (e.item === 'freezer') this.effects.flash(this.ball.position.clone(), 0x9fe0ff, 2.6, 0.35, 2.5);
          if (e.item === 'curveball') this.effects.ring(this.ball.position.clone(), TEAM_COLORS[e.car.team].light, 5, 0.5);
          break;
        case 'itemFail':
          if (hp) app.hud.viewStatus(hp.viewIndex, e.item === 'boot' ? 'NO OPPONENT IN RANGE' : 'BALL OUT OF RANGE', 1.2);
          break;
        case 'hooked':
          app.audio.hook(near(e.point));
          break;
        case 'boot':
          this.effects.flash(e.point.clone().multiplyScalar(S), 0xffd080, 2.2, 0.3, 2.5);
          this.effects.hit(e.point, 2600);
          {
            app.audio.bump();
            app.hud.addFeed(this.feedCar(e.by), '👢', this.feedCar(e.car));
            if (hp) { app.input.rumble(hp.device, 0.9, 0.7, 300); app.hud.viewCenter(hp.viewIndex, 'BOOTED!', 1.4); }
          }
          break;
        case 'spikesOut':
          this.effects.ring(this.ball.position.clone(), 0xffffff, 3, 0.4);
          app.audio.itemUse('spikes', near(e.point));
          break;
        case 'spiked':
          this.effects.hit(e.point, 1500);
          app.audio.hook(near(e.point));
          if (hp) { app.hud.viewCenter(hp.viewIndex, 'YOU HAVE THE BALL', 1.4); app.input.rumble(hp.device, 0.5, 0.5, 180); }
          break;
        case 'heatseekFlip':
          this.effects.hit(e.point, 2200);
          break;
        case 'boostPickup':
          this.effects.boostPickup(e.pad);
          if (hp) { app.audio.boostPickup(e.big); if (e.big) app.input.rumble(hp.device, 0.1, 0.3, 80); }
          break;
        default:
          break;
      }
    }
    ev.length = 0;
  },

  onTouch(car) {
    if (this.state !== 'playing') return;
    (car.touchFrom || (car.touchFrom = new THREE.Vector3())).copy(this.world.ball.pos);
    if (!this.firstTouch) { this.firstTouch = true; this.award(car, 10, 'FIRST TOUCH'); }
    if (this.world.time - (car.lastShotCheck || -10) < 0.4) return;
    car.lastShotCheck = this.world.time;
    const human = this.humans.find((p) => p.car === car);
    if (human) human.track.touches++;
    const prev = this.threat;
    let done = false;
    const buf = this._shotBuf || (this._shotBuf = []);
    predictBall(this.world.ball, 3, 1 / 40, buf);
    const now = this.goalIn(buf);
    this.threat = now;
    if (prev === car.team && now !== car.team) {
      car.stats.saves++;
      const epic = Math.abs(this.world.ball.pos.z) > ARENA.halfZ - 700 && car.pos.y > 150;
      this.award(car, epic ? 75 : 50, epic ? 'EPIC SAVE' : 'SAVE');
      this.botTalk('save', 0.4);
      done = true;
    }
    if (now === 1 - car.team && prev !== now) {
      car.stats.shots++;
      this.award(car, 20, 'SHOT ON GOAL');
      this.app.audio.cheer(0.35);
      this.app.arena.cheer(0.45);
      done = true;
    }
    if (done) return;
    // smaller moments: clears and centring passes
    const b = this.world.ball, as = car.team === 0 ? 1 : -1;
    if (b.pos.z * as < -3000 && b.vel.z * as > 1400) this.award(car, 20, 'CLEAR BALL');
    else if (b.pos.z * as > 2600 && Math.abs(b.pos.x) > 1700 && b.vel.x * Math.sign(b.pos.x) < -900) this.award(car, 10, 'CENTER BALL');
  },
};
