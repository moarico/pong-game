// The night show, played after every match with a local player. The stadium goes dark and the
// crowd lights it with phones; the winners drift a ring of fire around the trophy and spiral
// into the sky, where they burst into thousands of drones that draw the winning car and the
// score over the city. They fall together into one last firework, and out of it drops the car.
// Nothing is written on screen but the score.
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../config.js';
import { T, TOP, BAR, clamp01, smooth, easeOut } from './show/shared.js';
import { FireRing } from './show/fireRing.js';
import { Trophy } from './show/trophy.js';
import { Drones, droneCount } from './show/drones.js';
import { cluster, galaxy, carShape, scoreShape } from './show/shapes.js';
import { lights } from './show/lights.js';
import { stunt } from './show/stunt.js';
import { camera } from './show/camera.js';
import { fireworks } from './show/fireworks.js';
import { dive } from './show/dive.js';
import { overlay } from './show/overlay.js';

export class NightShow {
  // me: the best local player; win: the team that won
  constructor(match, me, win) {
    const app = match.app, q = app.settings.quality;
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
    const star = match.players.filter((p) => p.car.team === win).sort((a, b) => b.car.stats.score - a.car.stats.score || b.human - a.human)[0];
    this.star = this.won ? me : star;
    this.buildOverlay();
    this.buildLights(this.tc);
    this.ring = new FireRing(this.group, this.tc);
    this.trophy = new Trophy(this.group, this.tc);
    this.buildStunt(this.star);
    const n = droneCount(q);
    this.sky = new THREE.Group();
    this.sky.position.set(0, TOP, 0); this.sky.rotation.y = Math.PI; // facing the camera
    this.group.add(this.sky);
    this.drones = new Drones(this.sky, n, [cluster(n, 4), galaxy(n, win), carShape(n, this.star.model.look, win), scoreShape(n, match.scores), cluster(n, 5)], q === 'low' ? 2.1 : q === 'medium' ? 1.5 : 1.25);
    this.showScore(match.scores);
    app.audio.cine(this.won ? 'win' : 'lose');
    this.updateStunt(0, 0);
  }

  at(time, name, fn) { if (this.t >= time && !this.events.has(name)) { this.events.add(name); fn(); } }

  update(dt, skip) {
    if (this.done) return false;
    dt = this.dt = Math.min(dt, 0.05);
    this.t += dt;
    const t = this.t, app = this.app, au = app.audio;
    if ((skip && t > 1) || t > T.end) { this.finish(t <= T.end); return false; }
    this.updateFlashes(dt);
    this.cues(t);
    this.trophy.root.visible = t > T.rise;
    this.trophy.root.position.y = -6 + 6 * easeOut((t - T.rise) / 2.2);
    this.trophy.root.rotation.y = t * 0.7;
    if (t < T.fall) this.updateStunt(t, dt); else this.updateDive(t, dt);
    this.updateDrones(t);
    const ride = (t > T.ride && t < T.pop) || (t > T.fall && t < T.land + 1.5);
    au.updateEngine(this.engine, ride ? 1900 + Math.max(0, t - T.up) * 300 : 0, ride ? 1 : 0, ride, t < T.up, ride, ride && t < T.up ? 650 * smooth(4.4, 4.9, t) : t > T.land && ride ? 700 : 0);
    this.updateCamera(t);
    if (t > T.land && t < T.land + 1.8) this.match.effects.pyro(app.arena.pyroPoints, this.win, dt);
    this.match.effects.update(dt, this.camera);
    app.arena.update(dt);
    this.updateLights(t);
    app.arena.openRoof(t > 10.25 ? 2 : smooth(7.4, 9.3, t));
    this.drones.lens(this.camera, app.gfx.sceneRT.height);
    app.gfx.render();
    return true;
  }

  // things that happen once
  cues(t) {
    const au = this.app.audio;
    [0.35, 0.65, T.out].forEach((x, i) => this.at(x, 'lamp' + i, () => au.cine('lamp')));
    this.at(T.out - 0.05, 'black', () => this.flash('#000', 1, 0.04, 0.16, 0.5));
    this.at(T.out + 0.03, 'dark', () => this.goDark());
    this.at(T.phones, 'phones', () => au.cine('phones'));
    this.at(2.5, 'caption', () => this.hideCaption());
    for (let i = 0; i < 5; i++) this.at(T.ride + i * BAR, 'bar' + i, () => au.cine(i > 2 ? 'bar2' : 'bar'));
    this.at(T.rise, 'rise', () => { au.cine('rise'); this.shake = 0.12; });
    this.at(T.up, 'up', () => { au.cine('launch'); this.app.arena.cheer(0.9); this.shake = 0.35; });
    this.at(T.pop, 'pop', () => { this.popCars(); au.cine('pop'); });
    this.at(T.galaxy, 'galaxy', () => au.cine('pad'));
    for (const n of ['car', 'score']) this.at(T[n], 'swarm' + n, () => { au.cine('swarm'); this.app.arena.cheer(0.6); });
    this.at(T.gather, 'gather', () => au.cine('gather'));
    this.at(T.boom, 'boom', () => {
      au.cine('boom');
      this.flash('#fff4dc', 0.55, 0.03, 0.03, 0.6);
      this.finale();
      this.app.arena.celebrate(this.win); this.app.arena.cheer(1);
    });
    this.at(T.fall, 'fall', () => { au.cine('dive'); this.escort(); });
    this.at(T.land, 'land', () => { au.cine('land'); this.flash('#fff4dc', 0.3, 0.02, 0.02, 0.35); this.slam(); this.app.arena.cheer(1); });
    this.at(T.land + 1.1, 'final', () => this.showScore(this.match.scores, 'side'));
    this.at(T.end - 0.5, 'fade', () => { this.hideCaption(); this.flash('#000', 1, 0.45, 1, 0.1); });
  }

  updateDrones(t) {
    const d = this.drones, fly = 1.5, swing = 0.95 + (t - T.car) * 0.3;
    d.mesh.visible = t > T.pop;
    if (!d.mesh.visible) return;
    // the first sparks start where the cars burst and settle at picture height
    this.sky.position.y = TOP + (this.lead.y - TOP) * (1 - smooth(T.pop, T.pop + 1.2, t));
    if (t < T.car) d.show(0, clamp01((t - T.galaxy) / 1.1), 0, t * 0.7);
    else if (t < T.score) d.show(1, clamp01((t - T.car) / fly), t * 0.7, swing);
    else if (t < T.gather) d.show(2, clamp01((t - T.score) / fly), swing, 0.05 * Math.sin(t));
    else d.show(3, Math.pow(clamp01((t - T.gather) / 1.15), 1.7), 0, t * 6);
    d.u.uBurst.value = Math.max(0, t - T.boom);
    d.u.uFade.value = smooth(T.pop, T.pop + 0.3, t) * (1 - 0.75 * smooth(T.gather + 0.7, T.boom, t) * (t < T.boom ? 1 : 0)) * (1 - 0.75 * smooth(T.boom + 0.7, T.fall, t));
  }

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
    this.trophy.dispose();
    for (const p of m.players) { p.model.root.scale.setScalar(S); p.model.root.visible = true; }
    m.ball.visible = this.ballWas;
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

// the rest of NightShow lives next door, one file per job
Object.assign(NightShow.prototype, lights, stunt, camera, fireworks, dive, overlay);
