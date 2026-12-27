// What every ending shares: the camera, who stars in it, timed events, posing cars, skipping,
// and putting the match back the way it was. An ending adds build(), play(t, dt) and `length`.
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../../config.js';
import { U } from '../env.js';
import { overlay } from './overlay.js';
import { fireworks } from './fireworks.js';
import { lights } from './lights.js';

const _p = new THREE.Vector3(), _f = new THREE.Vector3();
const stub = (team) => ({ team, vel: new THREE.Vector3(), boosting: false, supersonic: false, demolished: false, steerVisual: 0, wheelSpin: 0, wheelDist: [17, 17, 17, 17], onGround: true });

export class Ending {
  // me: the best local player; win: the team that won
  constructor(match, me, win) {
    const app = match.app;
    this.match = match; this.app = app; this.win = win;
    this.won = me.car.team === win;
    this.tc = TEAM_COLORS[win];
    this.t = 0; this.dt = 0; this.shake = 0; this.done = false;
    this.events = new Set();
    this.group = new THREE.Group();
    match.group.add(this.group);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 7000);
    this.look = new THREE.Vector3();
    this.view = { camera: this.camera, rect: [0, 0, 1, 1], hfov: 80 };
    app.gfx.setViews([this.view]);
    app.hud.show(false);
    for (const e of match.engines) app.audio.updateEngine(e, 0, 0, false, false, false);
    this.engine = app.audio.createEngine(0);

    // the winning team's best player leads; if that is you, it is your car up there
    const winners = match.players.filter((p) => p.car.team === win).sort((a, b) => b.car.stats.score - a.car.stats.score || b.human - a.human);
    this.star = this.won ? me : winners[0];
    const cast = (list) => list.map((p) => ({ p, c: stub(p.car.team), slot: match.players.indexOf(p), pos: new THREE.Vector3(), quat: new THREE.Quaternion(), last: null }));
    this.winners = cast(winners.sort((a, b) => (b === this.star) - (a === this.star)));
    this.losers = cast(match.players.filter((p) => p.car.team !== win));
    match.ballModel.marker.visible = false;
    this.ballWas = match.ball.visible; this.ballScale = match.ball.scale.x;
    match.ball.visible = false;
    app.arena.clearGround();
    this.buildOverlay();
    const env = app.arena.env;
    this.was = { time: env.time, weather: env.weatherName, clock: env.clock, lamps: U.uLamps.value };
    this.dark = false;
    this.fire = { p: new THREE.Vector3(0, 2.2, 0), col: [0, 0, 0], radius: 26 };
    match.effects.fixed = [this.fire];
    this.showScore(match.scores);
    app.audio.cine(this.won ? 'win' : 'lose');
    this.build();
  }

  at(time, name, fn) { if (this.t >= time && !this.events.has(name)) { this.events.add(name); fn(); } }

  // the last half second fades to black
  fadeOut() { this.at(this.length - 0.5, 'fade', () => { this.hideCaption(); this.flash('#000', 1, 0.45, 1, 0.1); }); }

  update(dt, skip) {
    if (this.done) return false;
    dt = this.dt = Math.min(dt, 0.05);
    this.t += dt;
    if ((skip && this.t > 1) || this.t > this.length) { this.finish(this.t <= this.length); return false; }
    this.updateFlashes(dt);
    this.play(this.t, dt);
    this.fadeOut();
    this.match.effects.update(dt, this.camera);
    this.app.arena.update(dt);
    if (this.afterArena) this.afterArena(this.t);
    this.app.gfx.render();
    return true;
  }

  // ---- tools for telling a story
  // puts a car somewhere (metres); its speed for wheels and trails comes from how far it moved
  pose(o, dt, { boost = false, ground = true, steer = 0, slide = 0, trail = true, spin = 1 } = {}) {
    const c = o.c, m = o.p.model, fx = this.match.effects;
    if (o.last && dt > 0) c.vel.copy(o.pos).sub(o.last).divideScalar(dt * S); else c.vel.set(0, 0, 0);
    if (!o.last) o.last = new THREE.Vector3();
    o.last.copy(o.pos);
    const v = c.vel.length();
    c.boosting = boost; c.onGround = ground; c.supersonic = boost && v > 2000; c.steerVisual = steer;
    c.wheelSpin += (v / 17) * dt * spin;
    _p.copy(o.pos).divideScalar(S);
    m.root.scale.setScalar(S);
    m.update(c, _p, o.quat, dt);
    m.root.visible = true;
    if (trail) fx.carTrail(c, _p, o.quat, dt, m.look); else m.jet.visible = false;
    if (ground && slide > 0.05) fx.dirt(c, _p, o.quat, slide, dt, this.app.arena.floor);
    _f.set(0, 0, 1).applyQuaternion(o.quat);
    this.app.arena.ground(o.slot, _p, _f.x, _f.z, 0.44, 0.98, 17, o.pos.y < 4);
  }

  hide(o) { o.p.model.root.visible = false; this.app.arena.ground(o.slot, o.pos, 0, 1, 0.44, 0.98, 17, false); }

  revs(on, speed, slip = 0) { this.app.audio.updateEngine(this.engine, on ? speed : 0, on ? 1 : 0, on, true, on, on ? slip : 0); }

  aim(px, py, pz, lx, ly, lz) {
    const cam = this.camera;
    cam.position.set(px, py, pz); this.look.set(lx, ly, lz);
    this.jolt(cam.position);
    cam.up.set(0, 1, 0); cam.lookAt(this.look);
  }

  // big moments sway the camera, if the player has Camera shake on
  jolt(p) {
    this.shake = Math.max(0, this.shake - this.dt * 0.8);
    const k = this.app.settings.shake ? this.shake * this.shake * 0.5 : 0;
    if (k > 0) { p.x += k * Math.sin(this.t * 41); p.y = Math.max(0.3, p.y + k * Math.sin(this.t * 53 + 1)); }
  }

  // turns the stadium's own light down without changing the time of day
  holdLight() { this.night = { sun: U.uSun.value.clone(), up: U.uAmbUp.value.clone(), down: U.uAmbDown.value.clone(), lamps: U.uLamps.value }; }

  // ------------------------------------------------------------------ end
  finish(skipped) {
    this.done = true;
    this.app.audio.cine('stop');
    this.restore();
    // open from black onto the podium
    const el = this.overlay, f = this.fill;
    el.classList.add('out');
    this.textEl.className = 'cine-text';
    f.style.background = '#000'; f.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = `opacity ${skipped ? 0.4 : 0.9}s ease`; f.style.opacity = '0'; }));
    setTimeout(() => el.remove(), 1400);
  }

  restore() {
    const m = this.match;
    this.app.arena.openRoof(0);
    this.lightsBack();
    if (this.trophy) this.trophy.dispose();
    for (const p of m.players) { p.model.root.scale.setScalar(S); p.model.root.visible = true; }
    m.ball.visible = this.ballWas; m.ball.scale.setScalar(this.ballScale);
    m.effects.clear();
    this.app.arena.clearGround();
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.app.audio.stopEngine(this.engine);
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.app.audio.cine('stop');
    this.restore();
    this.overlay.remove();
  }
}
Object.assign(Ending.prototype, lights, fireworks, overlay);
