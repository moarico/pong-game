import * as THREE from 'three';
import { DT, BALL, BALL_R, RULES, KICKOFF_SPOTS, ARENA, setRules, CAMERAS } from './config.js';
import { World } from './physics/world.js';
import { Car } from './physics/car.js';
import { predictBall } from './physics/ball.js';
import { Bot } from './ai.js';
import { createMode, ITEM_KEYS } from './physics/modes.js';
import { CarModel } from './gfx/car/model.js';
import { randomLook } from './gfx/car/looks.js';
import { BallModel } from './gfx/ball.js';
import { Effects } from './gfx/fx.js';
import { CameraRig } from './gfx/cameraRig.js';
import { ModeFx } from './gfx/modeFx.js';
import { TireMarks } from './gfx/tireMarks.js';
import { BOT_NAMES, REPLAY_SECONDS, SNAP_HZ, QUICK_CHAT, kph, shuffle } from './match/shared.js';
import { events } from './match/events.js';
import { replay } from './match/replay.js';
import { ending } from './match/ending.js';
import { render } from './match/render.js';
export { QUICK_CHAT } from './match/shared.js';

export class Match {
  // cfg: { mode, gameMode, mutators, teamSize, duration (s, 0 = unlimited), difficulty, humans:[{device, team, name, look}], split }
  constructor(app, cfg) {
    this.app = app;
    this.cfg = cfg;
    this.gameMode = cfg.gameMode || 'soccar';
    setRules(cfg.mutators, this.gameMode);
    const q = app.settings.quality;
    const ice = this.gameMode === 'snowday';
    app.arena.setIce(ice);
    this.world = new World();
    this.group = new THREE.Group();
    app.gfx.scene.add(this.group);
    this.effects = new Effects(this.group, q);
    this.effects.ballSize = BALL_R / BALL.radius;
    this.tireMarks = new TireMarks(this.group, q === 'low' ? 900 : 2400, q === 'low' || ice ? 0.02 : 0.055, ice);
    this.ballModel = new BallModel(ice);
    this.ball = this.ballModel.mesh;
    this.group.add(this.ball, this.ballModel.marker);

    // players
    this.players = [];
    const names = shuffle(BOT_NAMES.slice());
    const carNumbers = shuffle([7, 9, 11, 17, 21, 24, 33, 42, 55, 73, 88, 99]);
    for (const team of [0, 1]) {
      const humans = cfg.humans.filter((h) => h.team === team);
      for (let i = 0; i < cfg.teamSize; i++) {
        const h = humans[i];
        const car = this.world.addCar(new Car(team, h ? h.name : names.pop()));
        car.handling = app.settings.handling === 'realistic' ? 'realistic' : 'easy';
        car.assist = !!h && car.handling === 'easy'; // gentle shot help for people
        const model = new CarModel(team, carNumbers.pop(), q, h ? h.look : randomLook());
        this.group.add(model.root);
        const p = { car, model, human: !!h, device: h ? h.device : null, bot: h ? null : new Bot(car, cfg.difficulty), name: car.name };
        this.players.push(p);
      }
    }
    this.humans = this.players.filter((p) => p.human);

    // game mode rules (Soccar has none)
    const pool = !cfg.items || cfg.items === 'all' ? ITEM_KEYS : [cfg.items];
    this.world.mode = createMode(this.world, this.gameMode, pool);
    this.modeFx = this.world.mode ? new ModeFx(this.group, this.effects, this.world.mode) : null;
    app.input.rbIsItem = this.gameMode === 'rumble' || this.gameMode === 'spikerush';

    // views
    this.views = [];
    const n = this.humans.length;
    {
      this.humans.forEach((p, i) => {
        const cam = new THREE.PerspectiveCamera(70, 1, 0.08, 7000);
        let rect = [0, 0, 1, 1];
        if (n === 2) rect = cfg.split === 'vertical' ? [i * 0.5, 0, 0.5, 1] : [0, i * 0.5, 1, 0.5];
        const rig = new CameraRig(cam);
        rig.ballCam = app.settings.ballCam;
        const view0 = CAMERAS[app.settings.camera] || CAMERAS.normal;
        const k0 = n === 2 && cfg.split !== 'vertical' ? 0.95 : 1; // short, wide views need a touch more room
        rig.distance = view0.dist * k0; rig.height = view0.height * k0;
        const view = { camera: cam, rect, hfov: app.settings.fov, rig, player: p, label: p.name, team: p.car.team };
        p.view = view;
        p.viewIndex = i;
        this.views.push(view);
      });
    }
    this.replayCam = new THREE.PerspectiveCamera(55, 1, 0.1, 7000);
    this.replayRig = new CameraRig(this.replayCam);
    this.replayView = { camera: this.replayCam, rect: [0, 0, 1, 1], hfov: 80 };
    app.gfx.setViews(this.views);

    app.hud.setup(this.views, { chatHint: true });
    app.hud.show(true);
    this.engines = this.humans.map((p, i) => app.audio.createEngine(n === 2 && cfg.split === 'vertical' ? (i === 0 ? -0.5 : 0.5) : 0));

    this.scores = [0, 0];
    this.clock = cfg.duration || 0;
    this.unlimited = !cfg.duration;
    this.overtime = false;
    this.state = 'countdown';
    this.stateT = 0;
    this.acc = 0;
    this.pred = [];
    this.predFrame = 0;
    this.threat = -1;
    this.frame = 0;
    this.time = 0;
    // replay ring buffer
    this.snapSize = 9 + 13 * this.players.length;
    this.snapCount = REPLAY_SECONDS * SNAP_HZ;
    this.snaps = new Float32Array(this.snapSize * this.snapCount);
    this.snapHead = 0;
    this.snapFilled = 0;
    this.stepIndex = 0;
    this.fakeCars = this.players.map((p) => ({ team: p.car.team, vel: new THREE.Vector3(), boosting: false, supersonic: false, demolished: false, steerVisual: 0, wheelSpin: 0, wheelDist: [17, 17, 17, 17], onGround: true, groundNormal: new THREE.Vector3(0, 1, 0) }));
    this.botTalk('start', 0.5);
    this.kickoff();
  }

  dispose() {
    if (this.cine) { this.cine.dispose(); this.cine = null; }
    this.app.gfx.scene.remove(this.group);
    for (const p of this.players) p.model.dispose();
    if (this.modeFx) this.modeFx.dispose();
    this.ballModel.dispose(); this.effects.dispose(); this.tireMarks.dispose();
    this.app.arena.clearGround();
    this.app.audio.stopEngines();
    this.app.input.rbIsItem = false;
    setRules();
  }

  moving() { return [this.group]; }

  // ---------------------------------------------------------------- flow
  kickoff() {
    const w = this.world;
    w.ball.reset();
    w.resetPads();
    this.ball.visible = true;
    const idx = shuffle([0, 1, 2, 3, 4]);
    for (const team of [0, 1]) {
      const mates = this.players.filter((p) => p.car.team === team);
      const sign = team === 0 ? 1 : -1;
      mates.forEach((p, i) => {
        const s = KICKOFF_SPOTS[idx[i % 5]];
        p.car.place(s[0] * sign, s[1] * sign, team === 0 ? s[2] : s[2] + Math.PI);
        p.car.frozen = true;
        p.car.input.jump = false;
        p.car.prevJump = false;
      });
    }
    for (const v of this.views) if (v.rig) v.rig.snap();
    if (this.world.mode) this.world.mode.reset();
    this.app.arena.freshen(this.moving());
    this.firstTouch = false;
    this.state = 'countdown';
    this.stateT = 3;
    this.lastBeep = 4;
    this.threat = -1;
    this.acc = 0;
    this.app.hud.hideBanner();
  }

  startPlay() {
    this.state = 'playing';
    for (const p of this.players) p.car.frozen = false;
    this.world.ball.frozen = false;
    this.app.hud.showBanner('GO!', '', 'go', 0.8);
    this.app.audio.beep(true);
  }

  scored(goalOf) {
    const team = 1 - goalOf; // the team that scored
    const w = this.world;
    const ball = w.ball;
    this.scores[team]++;
    const last = ball.lastTouch, prev = ball.prevTouch;
    const scorer = last && last.team === team ? last : prev && prev.team === team ? prev : null;
    const assist = scorer && prev && prev !== scorer && prev.team === team && last === scorer ? prev : null;
    const point = ball.pos.clone(), speed = ball.vel.length();
    if (scorer) {
      scorer.stats.goals++;
      const from = scorer.touchFrom, long = from && Math.abs(from.z - point.z) > 5400;
      this.award(scorer, 100, long ? 'LONG GOAL' : scorer.pos.y > 320 && !scorer.onGround ? 'AERIAL GOAL' : this.overtime ? 'OVERTIME GOAL' : 'GOAL');
      if (scorer.stats.goals === 3) this.award(scorer, 0, 'HAT TRICK');
    }
    if (assist) { assist.stats.assists++; this.award(assist, 50, 'ASSIST'); }
    const sp = this.players.find((p) => p.car === scorer) || null;
    this.goalScorer = sp ? this.players.indexOf(sp) : -1;
    this.goalTime = this.time;
    this.goalTeam = team;
    this.goalOf = goalOf;
    this.goalKind = sp ? sp.model.look.explosion : 'supernova';
    this.effects.explosion(point, team, true, this.goalKind);
    this.app.arena.goalFlash(goalOf);
    this.app.arena.celebrate(team);
    this.app.arena.cheer(1);
    // shockwave pushes cars away
    for (const p of this.players) {
      const c = p.car;
      if (c.demolished) continue;
      const d = c.pos.distanceTo(point);
      if (d < 2600) {
        const push = c.pos.clone().sub(point).setY(0).normalize().multiplyScalar((1 - d / 2600) * 1800);
        c.vel.add(push);
        c.vel.y += (1 - d / 2600) * 700;
        c.noGround = 0.15;
        c.onGround = false;
      }
    }
    ball.frozen = true;
    ball.vel.set(0, 0, 0);
    this.ball.visible = false;
    for (const v of this.views) if (v.rig) v.rig.addShake(1);
    this.app.audio.goal();
    for (const p of this.humans) this.app.input.rumble(p.device, 1, 1, 700);
    const who = scorer ? scorer.name : team === 0 ? 'Blue' : 'Orange';
    this.goalInfo = { who, team, assist: assist ? assist.name : '', speed: kph(speed), own: !scorer };
    this.app.hud.showGoal(this.goalInfo);
    this.app.hud.addFeed(this.feedCar(scorer, who, team), scorer ? '⚽' : 'own goal', '');
    if (sp && !sp.human) this.botTalk('goal', 0.4, sp); else this.botTalk('mateGoal', 0.6, null, team);
    this.botTalk('conceded', 0.35, null, 1 - team);
    this.state = 'goal';
    this.stateT = 2.8;
    this.endAfterGoal = this.overtime || (!this.unlimited && this.clock <= 0);
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    this.frame++;
    const app = this.app;
    const input = app.input;
    if (this.talk) this.talk = this.talk.filter((m) => { m.t -= dt; if (m.t <= 0) this.say(m.p, m.text); return m.t > 0; });

    // human controls
    let skip = false;
    for (const p of this.humans) {
      const c = input.controls(p.device);
      p.controls = c;
      if (c.pause && this.state === 'victory') skip = true;
      else if (c.pause && this.state !== 'over' && app.frames !== app.resumeFrame) { app.pauseMatch(p); return; }
      if (c.skip) skip = true;
      app.hud.chatMenu(p.viewIndex, c.chatOpen ? QUICK_CHAT : null);
      if (c.chat >= 0 && this.time - (p.chatAt || -9) > 0.6) { p.chatAt = this.time; this.say(p, QUICK_CHAT[c.chat]); }
      if (c.ballCam && p.view) {
        p.view.rig.ballCam = !p.view.rig.ballCam;
      }
      const ci = p.car.input;
      ci.throttle = c.throttle; ci.pitch = c.pitch; ci.yaw = c.yaw; ci.roll = c.roll;
      ci.jump = c.jump; ci.boost = c.boost; ci.powerslide = c.powerslide;
      ci.steer = this.shapeSteer(p, c, dt);
      ci.useItem = !!c.itemDown;
    }
    if (this.state === 'victory') {
      if (!this.cine.update(dt, skip)) this.endVictory();
      return;
    }

    // ball prediction for the bots (and shot detection)
    if (this.frame % 3 === 0 || this.pred.length === 0) {
      predictBall(this.world.ball, 3.5, 1 / 60, this.pred);
      this.threat = this.goalIn(this.pred);
    }
    const kickoff = this.world.ball.lastTouch === null && this.state === 'playing';
    for (const p of this.players) {
      if (!p.bot) continue;
      p.bot.update(dt, {
        world: this.world, pred: this.pred, time: this.world.time, kickoff, rumble: this.gameMode === 'rumble' ? this.world.mode : null,
        teammates: this.players.filter((q) => q.car.team === p.car.team).map((q) => q.car),
        opponents: this.players.filter((q) => q.car.team !== p.car.team).map((q) => q.car),
      });
    }

    // state machine
    switch (this.state) {
      case 'countdown': {
        this.stateT -= dt;
        const n = Math.ceil(this.stateT);
        if (n < this.lastBeep && n > 0) {
          this.lastBeep = n;
          app.hud.showBanner(String(n), this.overtime ? 'OVERTIME' : '', 'count', 1);
          app.audio.beep(false);
        }
        if (this.stateT <= 0) this.startPlay();
        break;
      }
      case 'playing':
        if (!this.unlimited) {
          if (this.overtime) this.clock += dt;
          else if (this.clock > 0 && this.world.ball.lastTouch) { // the clock waits for the first touch
            this.clock = Math.max(0, this.clock - dt);
            const n = Math.ceil(this.clock);
            if (n <= 10 && n > 0 && n !== this.lastTick) { this.lastTick = n; app.hud.showBanner(String(n), '', 'final', 0.9); app.audio.beep(false); }
          }
        }
        break;
      case 'goal':
        this.stateT -= dt;
        if (this.stateT <= 0) this.startReplay();
        break;
      case 'replay':
        this.replayT -= dt;
        if (skip || this.replayT <= this.replayEnd) this.afterReplay();
        break;
      case 'over':
        this.stateT -= dt;
        if (this.stateT <= 0 && !this.resultsShown) {
          this.resultsShown = true;
          app.showResults(this.results());
        }
        break;
      default:
        break;
    }

    if (this.state === 'replay') {
      this.renderReplay(dt);
      return;
    }

    // physics
    {
      this.acc += dt * RULES.speed;
      let steps = 0;
      while (this.acc >= DT && steps < 12) {
        this.world.step(DT);
        this.acc -= DT;
        steps++;
        if (this.stepIndex++ % (120 / SNAP_HZ) === 0) this.recordSnap();
        if (this.state === 'playing') {
          const g = this.world.ball.goalState();
          if (g >= 0) { this.scored(g); break; }
        }
      }
      if (steps >= 12) this.acc = 0;
    }

    // time up: the game ends once the ball touches the ground
    if (this.state === 'playing' && !this.unlimited && !this.overtime && this.clock <= 0) {
      const b = this.world.ball;
      if (b.pos.y < BALL_R + 25 || b.frozen || b.attachedTo) {
        if (this.scores[0] === this.scores[1]) {
          this.overtime = true;
          this.clock = 0;
          app.hud.showBanner('OVERTIME', 'Next goal wins', 'ot', 2.5);
          app.audio.horn();
          this.kickoff();
          this.stateT = 4;
        } else {
          this.finish();
        }
      }
    }

    this.processEvents();
    this.renderFrame(dt);
  }

  // Smoother ground steering for people: keys/d-pad ease into full lock instead of
  // snapping to it, and small stick movements give finer corrections.
  shapeSteer(p, c, dt) {
    const raw = c.steer;
    if (this.app.settings.handling === 'realistic') { p.steerS = raw; return raw; }
    if (c.digitalSteer) {
      const cur = p.steerS || 0;
      const easing = Math.sign(raw) !== Math.sign(cur) || Math.abs(raw) < Math.abs(cur);
      const rate = easing ? 14 : 6;
      p.steerS = cur + Math.max(-rate * dt, Math.min(rate * dt, raw - cur));
    } else {
      p.steerS = Math.sign(raw) * Math.pow(Math.abs(raw), 1.5);
    }
    return p.steerS;
  }

  clockText() {
    if (this.unlimited) return '∞';
    const sec = Math.max(0, this.overtime ? Math.floor(this.clock) : Math.ceil(this.clock));
    return `${this.overtime ? '+' : ''}${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  goalIn(pred) {
    for (const s of pred) {
      if (Math.abs(s.pos.x) < ARENA.goalHalfW && s.pos.y < ARENA.goalH) {
        if (s.pos.z > ARENA.halfZ + BALL_R) return 1;
        if (s.pos.z < -ARENA.halfZ - BALL_R) return 0;
      }
    }
    return -1;
  }
}

// the rest of Match lives next door, one file per job
Object.assign(Match.prototype, events, replay, ending, render);
