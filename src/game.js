import * as THREE from 'three';
import { S, DT, BALL, BALL_R, RULES, KICKOFF_SPOTS, TEAM_COLORS, ARENA, setRules, CAMERAS } from './config.js';
import { World } from './physics/world.js';
import { Car } from './physics/car.js';
import { predictBall, restY } from './physics/ball.js';
import { Bot } from './ai.js';
import { createMode, ITEMS, ITEM_KEYS } from './physics/modes.js';
import { CarModel } from './gfx/car/model.js';
import { randomLook } from './gfx/car/looks.js';
import { BallModel } from './gfx/ball.js';
import { Effects, SHAPE } from './gfx/fx.js';
import { CameraRig } from './gfx/cameraRig.js';
import { ModeFx } from './gfx/modeFx.js';
import { TireMarks } from './gfx/tireMarks.js';
import { VictoryCinematic } from './gfx/victory.js';

const BOT_NAMES = ['Atlas', 'Blitz', 'Comet', 'Dash', 'Echo', 'Flare', 'Ghost', 'Havoc', 'Jinx', 'Nova', 'Rex', 'Zippy', 'Vortex', 'Turbo'];
const REPLAY_SECONDS = 6;
const SNAP_HZ = 60;

export const QUICK_CHAT = ['Nice shot!', 'I got it!', 'What a save!', 'Sorry!']; // d-pad up, left, right, down
const BOT_CHAT = {
  goal: ['Calculated.', 'Siiiick!', 'Boom!', 'Thanks!', 'What a play!'], mateGoal: ['Nice shot!', 'Great pass!', 'What a play!', 'Wow!'],
  conceded: ['Noooo!', 'Close one...', 'My fault.', 'Okay.', 'Whoops...'], save: ['What a save!', 'Wow!', 'No way!'], end: ['Good game!', 'gg', 'That was fun!', 'Rematch!'], start: ['Good luck!', 'Have fun!', 'Glhf'],
};
const BALL_COL = [[0.1, 0.42, 1.7], [1.7, 0.46, 0.05]], NEUTRAL = [0.55, 0.75, 1.0];
const kph = (uu) => Math.round(uu * 0.036);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _bp = new THREE.Vector3();
const _bq = new THREE.Quaternion();
const _f = new THREE.Vector3();
const SPIKE_ITEM = { spikeball: { name: 'Drop ball', icon: '📌' } };

// which button uses a power-up for this device
function itemKey(device) {
  if (!device || device.type === 'any') return 'RB / F';
  if (device.type === 'pad') return 'RB';
  return device.layout === 'p2' ? 'H' : 'F';
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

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
        const k0 = n === 2 && cfg.split !== 'vertical' ? 1.14 : 1; // short, wide views need a touch more room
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
  }

  afterReplay() {
    if (this.state === 'replay') {
      this.app.gfx.setViews(this.views);
      this.app.hud.showReplay(null);
      this.app.hud.setup(this.views);
      this.app.hud.hideBanner();
    }
    if (this.endAfterGoal) { this.finish(); return; }
    this.kickoff();
  }

  finish() {
    this.state = 'over';
    this.stateT = 4.2;
    for (const p of this.players) { p.car.frozen = true; p.car.boosting = false; }
    this.world.ball.frozen = true;
    const win = this.scores[0] > this.scores[1] ? 0 : 1;
    this.winner = win;
    this.app.audio.horn();
    this.app.arena.cheer(0.9);
    this.app.arena.celebrate(win);
    this.botTalk('end', 0.9);
    // win or lose, a local player goes into the black hole before the results
    const rank = (p) => (p.car.team === win ? 1e6 : 0) + p.car.stats.score;
    const champ = [...this.humans].sort((a, b) => rank(b) - rank(a))[0];
    if (champ && this.app.settings.victoryFx !== false) {
      this.app.hud.hideBanner();
      this.effects.clear();
      this.state = 'victory';
      this.cine = new VictoryCinematic(this, champ, win);
    } else this.podium();
  }

  endVictory() {
    if (this.cine) { this.cine.dispose(); this.cine = null; }
    this.podium();
    this.state = 'over';
    this.stateT = 3;
  }

  // the winners line up at midfield while the camera drifts past them
  podium() {
    const app = this.app, win = this.winner;
    this.effects.clear();
    this.tireMarks.clear();
    const winners = this.players.filter((p) => p.car.team === win).sort((a, b) => b.car.stats.score - a.car.stats.score);
    const slots = [0, -1, 1, -2];
    for (const p of this.players) {
      p.car.frozen = true; p.car.boosting = false; p.car.supersonic = false; p.car.demolished = false; p.model.root.scale.setScalar(S);
      const i = winners.indexOf(p);
      if (i < 0) p.car.place((this.players.indexOf(p) - 2) * 300, -4700, 0); else p.car.place(slots[i] * 230, -Math.abs(slots[i]) * 90, Math.PI);
      p.car.input.steer = 0;
    }
    this.world.ball.frozen = true;
    this.world.ball.attachedTo = null;
    this.world.ball.pos.set(900, restY(), 1500);
    this.world.ball.prevPos.copy(this.world.ball.pos);
    this.ball.visible = true;
    this.podiumT = 0;
    this.onPodium = true;
    app.gfx.setViews([this.replayView]);
    app.hud.setup([]);
    app.hud.show(true);
    app.hud.showWinner(win, this.scores);
  }

  podiumCamera(dt) {
    this.podiumT += dt;
    const t = this.podiumT, cam = this.replayCam, u = 1 - Math.exp(-t * 0.6);
    const a = -0.75 + 1.05 * u;
    cam.up.set(0, 1, 0);
    cam.position.set(Math.sin(a) * 7.4, 1.05 + 0.5 * u, -Math.cos(a) * 7.4);
    cam.lookAt(0, 0.95, 0);
    if (Math.random() < dt * 60) {
      const c = Math.random() < 0.6 ? TEAM_COLORS[this.winner].flame : [1, 1, 1];
      this.effects.smoke.emit((Math.random() - 0.5) * 14, 7 + Math.random() * 2, (Math.random() - 0.5) * 10, 0.4, -1.2, 0.2, 5, 0.07, 0.07, [c[0], c[1], c[2], 1], [c[0], c[1], c[2], 1], 0.5, 0.4, 8 * (Math.random() - 0.5), SHAPE.SHARD);
    }
  }

  results() {
    const rows = this.players.map((p) => ({ name: p.name, team: p.car.team, human: p.human, ...p.car.stats }));
    rows.sort((a, b) => b.score - a.score);
    const mvp = rows.filter((r) => r.team === this.winner).sort((a, b) => b.score - a.score)[0];
    return { scores: this.scores.slice(), winner: this.winner, rows, mvp: mvp ? mvp.name : '' };
  }

  // ---------------------------------------------------------------- points and chat
  award(car, pts, label) {
    car.stats.score += pts;
    const p = this.humans.find((h) => h.car === car);
    if (p) { this.app.hud.points(p.viewIndex, label, pts); this.app.audio.point(); }
  }

  feedCar(car, name, team) { return `<b class="t${team ?? car.team}">${name || car.name}</b>`; }

  say(p, text) { this.app.hud.chat(p.name, text, p.car.team); this.app.audio.click(); }

  // a bot types something, now and then
  botTalk(kind, chance, who = null, team = -1) {
    if (Math.random() > chance) return;
    const list = who ? [who] : this.players.filter((p) => !p.human && (team < 0 || p.car.team === team));
    if (!list.length) return;
    (this.talk || (this.talk = [])).push({ t: 0.7 + Math.random() * 1.6, p: pick(list), text: pick(BOT_CHAT[kind]) });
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
          if (hp) app.audio.jump();
          break;
        case 'dodge':
          if (hp) app.audio.dodge();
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
  }

  onTouch(car) {
    if (this.state !== 'playing') return;
    (car.touchFrom || (car.touchFrom = new THREE.Vector3())).copy(this.world.ball.pos);
    if (!this.firstTouch) { this.firstTouch = true; this.award(car, 10, 'FIRST TOUCH'); }
    if (this.world.time - (car.lastShotCheck || -10) < 0.4) return;
    car.lastShotCheck = this.world.time;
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
  }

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
  }

  // index of the snapshot `age` seconds before the newest one (fractional)
  snapAt(age) {
    const f = Math.min(this.snapFilled - 1, Math.max(0, age * SNAP_HZ));
    const i0 = Math.floor(f);
    const t = f - i0;
    const a = (this.snapHead - 1 - i0 + this.snapCount * 2) % this.snapCount;
    const b = (a - 1 + this.snapCount) % this.snapCount;
    return { a: a * this.snapSize, b: b * this.snapSize, t }; // interpolate a -> b by t (older)
  }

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
      this.app.arena.ground(i, _p, ...this.facing(_q), 0.38, 0.72, 17, !fc.demolished);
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
  }

  facing(q) { _f.set(0, 0, 1).applyQuaternion(q); const l = Math.hypot(_f.x, _f.z) || 1; return [_f.x / l, _f.z / l]; }

  // pos in uu; the seams glow in the colour of the team that touched it last
  updateBall(dt, pos, speed, last) {
    const w = this.world, m = w.mode;
    let t = last ? last.team : -1;
    if (m && m.name === 'heatseeker' && this.state !== 'replay') t = m.team;
    this.ballModel.update(dt, pos, speed, t < 0 ? NEUTRAL : BALL_COL[t], w.ball.iceTimer > 0);
    this.app.arena.ground(8, pos, 1, 0, 0.35 * this.ballModel.size, 0.35 * this.ballModel.size, restY(), this.ball.visible);
  }

  renderFrame(dt) {
    const app = this.app;
    const alpha = this.acc / DT;
    const wb = this.world.ball;
    _bp.lerpVectors(wb.prevPos, wb.pos, alpha);
    _bq.slerpQuaternions(wb.prevQuat, wb.quat, alpha);
    this.ball.position.copy(_bp).multiplyScalar(S);
    this.ball.quaternion.copy(_bq);
    if (this.ball.visible) this.effects.ballTrail(wb, _bp);
    this.updateBall(dt, _bp, wb.vel.length(), wb.lastTouch);
    const carPos = [];
    this.players.forEach((p, i) => {
      const c = p.car;
      _p.lerpVectors(c.prevPos, c.pos, alpha);
      _q.slerpQuaternions(c.prevQuat, c.quat, alpha);
      p.ipos = (p.ipos || new THREE.Vector3()).copy(_p);
      p.iquat = (p.iquat || new THREE.Quaternion()).copy(_q);
      p.model.update(c, _p, _q, dt);
      app.arena.ground(i, _p, ...this.facing(_q), 0.38, 0.72, 17, !c.demolished);
      const skid = this.state === 'replay' ? 0 : TireMarks.skid(c);
      this.tireMarks.update(c, _p, _q, skid);
      this.effects.dirt(c, _p, _q, skid, dt, app.arena.ice);
      this.effects.carTrail(c, _p, _q, dt, p.model.look);
      carPos.push({ car: c, pos: p.ipos, name: p.name });
    });
    // cameras
    if (this.onPodium) this.podiumCamera(dt);
    else {
      const mapCars = this.players.map((p) => {
        _p.set(0, 0, 1).applyQuaternion(p.iquat);
        return { car: p.car, x: p.ipos.x, y: p.ipos.y, z: p.ipos.z, fx: _p.x, fz: _p.z, team: p.car.team, demolished: p.car.demolished, own: false };
      });
      for (const p of this.humans) {
        const v = p.view;
        for (const m of mapCars) m.own = m.car === p.car;
        const c = p.controls || {};
        v.rig.update(dt, p.car, p.ipos, p.iquat, this.ball.visible ? _bp : null, c.lookX || 0, c.lookY || 0);
        app.hud.setBoost(p.viewIndex, p.car.boost);
        if (this.gameMode === 'spikerush') app.hud.setItem(p.viewIndex, wb.attachedTo === p.car ? { item: 'spikeball', active: false, frac: 1 } : null, SPIKE_ITEM, itemKey(p.device));
        if (this.gameMode === 'rumble') app.hud.setItem(p.viewIndex, this.world.mode.status(p.car), ITEMS, itemKey(p.device));
        app.hud.updatePlates(p.viewIndex, v.camera, carPos, p.car);
        app.hud.setCamMode(p.viewIndex, v.rig.ballCam);
        app.hud.updateBallArrow(p.viewIndex, v.camera, this.ball.visible ? this.ball.position : null);
        if (app.settings.minimap) app.hud.updateMinimap(p.viewIndex, mapCars, this.ball.visible ? _bp : null, this.world.pads, mapCars.find((m) => m.car === p.car), dt);
      }
      this.humans.forEach((p, i) => {
        const c = p.car;
        app.audio.updateEngine(this.engines[i], c.vel.length(), c.input.throttle, c.boosting, c.onGround, !c.demolished && !c.frozen);
      });
      app.hud.setScore(this.scores[0], this.scores[1]);
      app.hud.setClock(this.clock, this.overtime, this.unlimited);
      app.hud.update(dt);
    }
    if (this.modeFx) this.modeFx.update(dt, this.players, this.ballModel, _bp);
    this.tireMarks.flush();
    // stadium screens + fire jets during the goal celebration
    const celebrating = this.state === 'goal';
    if (celebrating && this.stateT > 1.2) this.effects.pyro(app.arena.pyroPoints[this.goalOf], this.goalTeam, dt);
    app.arena.setScreens(this.scores[0], this.scores[1], this.clockText(), celebrating ? (this.goalTeam === 0 ? 'blue' : 'orange') : null, celebrating ? this.goalInfo.who.toUpperCase() : '');
    this.effects.update(dt, (this.onPodium ? this.replayView : this.views[0]).camera);
    app.arena.update(dt);
    app.gfx.render();
  }

  // used while paused: keep drawing the frozen frame
  renderPaused() {
    this.app.gfx.render();
  }
}
