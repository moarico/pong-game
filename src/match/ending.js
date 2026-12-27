// After the final whistle: finale, podium and results.
import { S, TEAM_COLORS } from '../config.js';
import { restY } from '../physics/ball.js';
import { SHAPE } from '../gfx/fx.js';
import { ENDINGS, nextEnding } from '../gfx/endings.js';
import { Trophy } from '../gfx/show/trophy.js';

export const ending = {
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
    // win or lose, the winners get their moment before the results
    const rank = (p) => (p.car.team === win ? 1e6 : 0) + p.car.stats.score;
    const champ = [...this.humans].sort((a, b) => rank(b) - rank(a))[0];
    if (champ && this.app.settings.ending !== 'off') {
      this.app.hud.hideBanner();
      this.effects.clear();
      this.state = 'victory';
      this.endingName = nextEnding(this.app.settings);
      this.app.saveSettings();
      this.app.arena.city.life.quiet = true;
      this.cine = new ENDINGS[this.endingName].make(this, champ, win);
    } else this.podium();
  },

  endVictory() {
    this.app.arena.city.life.quiet = false;
    if (this.cine) { this.cine.dispose(); this.cine = null; }
    this.podium();
    this.state = 'over';
    this.stateT = 3;
  },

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
    // the cup stands behind them
    if (!this.cup) {
      this.cup = new Trophy(this.group, TEAM_COLORS[win]);
      this.cup.root.position.set(0, 0, 3.4);
    }
    this.podiumT = 0;
    this.onPodium = true;
    app.gfx.setViews([this.replayView]);
    app.hud.setup([]);
    app.hud.show(true);
    app.hud.showWinner(win, this.scores);
    app.booth.final(win);
  },

  podiumCamera(dt) {
    this.podiumT += dt;
    const t = this.podiumT, cam = this.replayCam, u = 1 - Math.exp(-t * 0.6);
    const a = -0.75 + 1.05 * u;
    this.cup.root.rotation.y = t * 0.35;
    cam.up.set(0, 1, 0);
    cam.position.set(Math.sin(a) * 7.4, 1.05 + 0.5 * u, -Math.cos(a) * 7.4);
    cam.lookAt(0, 0.95, 0);
    if (Math.random() < dt * 60) {
      const c = Math.random() < 0.6 ? TEAM_COLORS[this.winner].flame : [1, 1, 1];
      this.effects.smoke.emit((Math.random() - 0.5) * 14, 7 + Math.random() * 2, (Math.random() - 0.5) * 10, 0.4, -1.2, 0.2, 5, 0.07, 0.07, [c[0], c[1], c[2], 1], [c[0], c[1], c[2], 1], 0.5, 0.4, 8 * (Math.random() - 0.5), SHAPE.SHARD);
    }
  },

  results() {
    const rows = this.players.map((p) => ({ name: p.name, team: p.car.team, human: p.human, ...p.car.stats }));
    rows.sort((a, b) => b.score - a.score);
    const mvp = rows.filter((r) => r.team === this.winner).sort((a, b) => b.score - a.score)[0];
    return { scores: this.scores.slice(), winner: this.winner, rows, mvp: mvp ? mvp.name : '', gameMode: this.gameMode, map: this.map, teamSize: this.cfg.teamSize, difficulty: this.cfg.difficulty,
      humans: this.humans.map((p) => ({ team: p.car.team, stats: { ...p.car.stats }, driving: p.track.report() })) };
  },
};
