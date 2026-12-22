// The finale, played after every match with a local player, win or lose: the back of the
// opponent's goal flaps down, a road builds itself up into the sky, the player drives up it
// and falls off the end into a black hole. In there a giant dunks the car (dunk.js) and it
// explodes. The hole swells
// and swallows the stadium and the city, the camera pulls out to space, the Earth is eaten
// by a black hole far bigger than the planet, and then the whole universe explodes.
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../config.js';
import { SpaceScene } from './space.js';
import { DunkScene } from './dunk.js';
import { clamp01, smooth, easeOutCubic, easeInOut, easeOutBounce, BH_R0, BH_R1, V_MAX, T_DRIVE } from './victory/shared.js';
import { road } from './victory/road.js';
import { destruction } from './victory/destruction.js';
import { camera } from './victory/camera.js';
import { overlay } from './victory/overlay.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

// the parts of the arena the cinematic moves
function arenaRig(arena) {
  const { goals, gates } = arena.stadium, drop = 8.5;
  return {
    arena: arena.root,
    towers: arena.city.towers,
    setGoalFlap(team, a) { goals[team].hinge.rotation.x = goals[team].s * a; },
    openGate(team, u) { gates[team].position.y = -drop * u; gates[team].visible = u < 0.995; },
    reset() {
      for (const g of goals) g.hinge.rotation.x = 0;
      for (const g of gates) { g.position.y = 0; g.visible = true; }
      arena.root.position.set(0, 0, 0); arena.root.quaternion.identity(); arena.root.scale.setScalar(1); arena.root.visible = true;
      if (arena.pitch.shell) arena.pitch.shell.visible = !arena.ice;
    },
  };
}

export class VictoryCinematic {
  // champ: the local player who drives; win: the team that won the match
  constructor(match, champ, win) {
    const team = champ.car.team;
    this.match = match;
    this.app = match.app;
    this.champ = champ;
    this.team = team;
    this.win = win;
    this.won = win === team;
    this.target = 1 - team; // the goal we drive through
    this.s = this.target === 0 ? -1 : 1;
    this.t = 0;
    this.stage = 1;
    this.done = false;
    this.events = new Set();
    const app = this.app;
    this.cine = arenaRig(app.arena);
    this.quality = app.settings.quality;
    this.group = new THREE.Group();
    match.group.add(this.group);

    // camera + single full-screen view
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 7000);
    this.view = { camera: this.camera, rect: [0, 0, 1, 1], hfov: 82 };
    app.gfx.setViews([this.view]);
    app.hud.show(false);
    // softer bloom so the black hole's shadow stays black
    const bloom = app.gfx.bloom;
    if (bloom) {
      this.bloomWas = { strength: bloom.strength, radius: bloom.radius };
      bloom.strength = 0.6;
      bloom.radius = 0.7;
    }
    for (const e of match.engines) app.audio.updateEngine(e, 0, 0, false, false, false);
    this.engine = app.audio.createEngine(0);

    this.buildOverlay();
    this.buildRoad();
    this.buildBlackHole();
    this.stageCars();
    this.buildDebris();
    this.shake = 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camUp = new THREE.Vector3(0, 1, 0);
    this.camInit = false;
    this.caption(`${win === 0 ? 'BLUE' : 'ORANGE'} WINS!`, this.won ? `${match.scores[0]} - ${match.scores[1]}` : `${match.scores[0]} - ${match.scores[1]}, and you're still going in`, win === 0 ? 'blue' : 'orange');
    app.audio.cine(this.won ? 'rise' : 'lose');
  }

  P(x, y, z) { return new THREE.Vector3(x, y, this.s * z); }

  once(name) {
    if (this.events.has(name)) return false;
    this.events.add(name);
    return true;
  }

  // ------------------------------------------------------------------ per frame
  placeChamp(t, dt) {
    const f = this.frameAt(this.driveDist(t), this.frame);
    this.carPos.copy(f.p).addScaledVector(f.U, 17);
    _m.makeBasis(_v.copy(f.R).negate(), f.U, f.T);
    this.carQuat.setFromRotationMatrix(_m);
    const sp = this.driveSpeed(t);
    const c = this.carState;
    c.vel.copy(f.T).multiplyScalar(sp);
    c.boosting = t > T_DRIVE - 0.1;
    c.supersonic = sp > 2200;
    c.wheelSpin += (sp / 17) * dt;
    const model = this.champ.model;
    model.update(c, this.carPos, this.carQuat, dt);
    this.app.arena.ground(this.champSlot, this.carPos, 0, this.s, 0.44, 0.98, 17, this.carPos.y < 300);
    this.match.effects.carTrail(c, this.carPos, this.carQuat, dt, model.look);
  }

  update(dt, skip) {
    if (this.done) return false;
    dt = Math.min(dt, 0.05);
    const t = this.t;
    this.t += dt;
    if (skip && t > 1.0) { this.finish(true); return false; }
    this.updateFlashes(dt);
    if (this.dunk) { this.t = t; this.updateDunk(dt); }
    else if (this.stage === 1) this.updateStadium(t, dt);
    else this.updateSpace(t, dt);
    if (this.done) return false;
    this.app.gfx.render();
    return true;
  }

  updateStadium(t, dt) {
    const app = this.app;
    const cine = this.cine;
    const match = this.match;
    const s = this.s;
    const tc = TEAM_COLORS[this.team];

    if (t > 2.6 && this.once('caption-off')) this.hideCaption();
    // goal back flaps down, the stands open up
    const flapU = clamp01((t - 0.6) / 1.1);
    cine.setGoalFlap(this.target, (Math.PI / 2) * easeOutBounce(flapU));
    if (t > 0.6 && this.once('flap')) { app.audio.cine('flap'); app.arena.goalFlash(this.target); }
    if (t > 1.2 && this.once('flapLand')) app.audio.cine('clunk');
    this.cine.openGate(this.target, easeInOut(clamp01((t - 0.5) / 1.1)));
    // the road builds itself into the sky
    const buildU = easeInOut(clamp01((t - 1.1) / 2.5));
    if (t > 1.1 && this.once('build')) app.audio.cine('build');
    if (t < this.tBoom) this.reveal.value = this.roadLen * buildU;
    else this.reveal.value = this.roadLen * (1 - easeInOut(clamp01((t - this.tBoom) / 3.2))); // swallowed from the end
    if (t > T_DRIVE - 0.2 && this.once('go')) app.audio.cine('launch');

    // the winner drives
    if (t < this.tEnd) {
      this.placeChamp(t, dt);
      const sp = this.driveSpeed(t);
      app.audio.updateEngine(this.engine, Math.min(2300, sp), t > T_DRIVE ? 1 : 0, t > T_DRIVE - 0.1, true, true);
    } else if (t < this.tBoom) {
      // off the end of the road and into the hole
      if (this.once('fall')) {
        this.fallFrom = this.roadEnd.p.clone().addScaledVector(this.roadEnd.U, 17);
        this.fallDir = this.roadEnd.T.clone();
        this.fallQuat = this.carQuat.clone();
        app.audio.cine('whoosh');
      }
      const u = clamp01((t - this.tEnd) / this.fallDur);
      const k = Math.pow(u, 1.35);
      const P0 = this.fallFrom, P1 = _w.copy(P0).addScaledVector(this.fallDir, 4200), P2 = this.bhPos;
      const a = (1 - k) * (1 - k), b = 2 * (1 - k) * k, c = k * k;
      this.carPos.set(P0.x * a + P1.x * b + P2.x * c, P0.y * a + P1.y * b + P2.y * c, P0.z * a + P1.z * b + P2.z * c);
      // nose dives toward the hole, then it is stretched like spaghetti
      const vel = _v.set(2 * (1 - k) * (P1.x - P0.x) + 2 * k * (P2.x - P1.x), 2 * (1 - k) * (P1.y - P0.y) + 2 * k * (P2.y - P1.y), 2 * (1 - k) * (P1.z - P0.z) + 2 * k * (P2.z - P1.z)).normalize();
      _q.setFromUnitVectors(_s.set(0, 0, 1), vel);
      _q2.setFromAxisAngle(_s.set(0, 0, 1), u * u * 9);
      _q.multiply(_q2);
      this.carQuat.copy(this.fallQuat).slerp(_q, smooth(0, 0.5, u));
      const c2 = this.carState;
      c2.vel.copy(vel).multiplyScalar(V_MAX);
      c2.boosting = u < 0.4;
      const model = this.champ.model;
      model.update(c2, this.carPos, this.carQuat, dt);
      const d = this.carPos.distanceTo(this.bhPos);
      const stretch = clamp01(1 - (d - this.bhR) / (this.bhR * 3));
      model.root.scale.set(1 - stretch * 0.7, 1 - stretch * 0.7, 1 + stretch * 5).multiplyScalar(S);
      if (c2.boosting) match.effects.carTrail(c2, this.carPos, this.carQuat, dt, model.look);
      app.audio.updateEngine(this.engine, 2300, 0, false, false, u < 0.6);
    } else if (this.once('dunk')) {
      this.enterDunk();
      return;
    } else if (this.once('boom')) {
      // the car explodes inside the hole, and the hole swells
      this.champ.model.root.visible = false;
      app.audio.updateEngine(this.engine, 0, 0, false, false, false);
      app.audio.cine('boom');
      this.flash('#fff3e0', 0.35, 0.04, 0.05, 0.6);
      this.shake = 1.4;
      const B = _v.copy(this.bhPos).multiplyScalar(S);
      const fx = match.effects;
      this.nova = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      this.nova.position.copy(B);
      this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 8, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(tc.light).multiplyScalar(5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      this.ring.position.copy(B);
      this.ring.quaternion.copy(this.bh.group.quaternion).multiply(_q.setFromAxisAngle(_s.set(1, 0, 0), Math.PI / 2));
      this.group.add(this.nova, this.ring);
      const fl = tc.flame;
      const n = Math.round(320 * fx.mult);
      for (let i = 0; i < n; i++) {
        _w.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(40 + Math.random() * 160);
        fx.glow.emit(B.x, B.y, B.z, _w.x, _w.y, _w.z, 0.8 + Math.random() * 1.4, 2 + Math.random() * 4, 0.6 + Math.random() * 1.5,
          [fl[0] * 1.6, fl[1] * 1.6, fl[2] * 1.6, 1], [1.4, 0.4, 0.08, 0], 0.6, 0);
      }
    }
    if (this.nova) {
      const u = (t - this.tBoom) / 0.9;
      this.nova.visible = u < 1;
      if (u < 1) {
        this.nova.scale.setScalar(this.bhR * S * (1 + 1.6 * easeOutCubic(u)));
        this.nova.material.opacity = (1 - u) * (1 - u);
      }
      const v = (t - this.tBoom) / 1.8;
      this.ring.visible = v < 1;
      if (v < 1) {
        this.ring.scale.setScalar(this.bhR * S * (2 + 22 * easeOutCubic(v)));
        this.ring.material.opacity = 1 - v;
      }
    }
    // the black hole grows after it eats the car
    const grow = easeOutCubic(clamp01((t - this.tBoom) / 2.6));
    this.bhR = BH_R0 + (BH_R1 - BH_R0) * grow;
    this.bh.group.scale.setScalar(this.bhR * S);
    this.bh.u.uI.value = 0.6 + grow * 0.4;
    this.bh.u.uGlow.value = 0.6 + grow * 0.6;

    // everything gets sucked in
    if (t > this.tSuck) this.updateSuck(t - this.tSuck);

    this.updateCamera(t, dt);
    this.bh.update(dt, this.camera);
    match.effects.update(dt, this.camera);
    app.arena.update(dt);

    // hand over to space
    if (t > this.tSpace - 0.45 && this.once('toSpace')) {
      this.flash('#d6ebff', 1, 0.45, 0.12, 1.1);
      app.audio.cine('whoosh');
    }
    if (t > this.tSpace && this.once('space')) this.enterSpace();
  }

  // ------------------------------------------------------------------ inside the hole
  enterDunk() {
    const app = this.app;
    app.audio.updateEngine(this.engine, 0, 0, false, false, false);
    this.flash('#000000', 1, 0.001, 0.05, 0.4);
    this.champ.model.root.visible = true;
    this.dunk = new DunkScene(this.champ.model, this.quality, {
      flash: (c, p, r, h, f) => this.flash(c, p, r, h, f),
      text: () => this.caption('DUNKED ON!', 'by the greatest of all time', 'dunk'),
      sound: (n) => app.audio.cine(n),
    });
    this.view.camera = this.dunk.camera;
    this.view.hfov = 90;
    app.gfx.overrideScene = this.dunk.scene;
    app.gfx.setViews([this.view]);
  }

  updateDunk(dt) {
    const d = this.dunk;
    d.update(dt);
    if (d.t > 6.7 && this.once('dunk-off')) this.hideCaption();
    const want = d.fov * 1.45;
    if (Math.abs(want - this.view.hfov) > 0.5) { this.view.hfov = want; this.app.gfx.updateCameras(); }
    if (d.done) this.leaveDunk();
  }

  leaveDunk() {
    this.dunk.dispose();
    this.dunk = null;
    this.view.camera = this.camera;
    this.view.hfov = 82;
    this.app.gfx.overrideScene = null;
    this.app.gfx.setViews([this.view]);
  }

  // ------------------------------------------------------------------ space
  enterSpace() {
    const app = this.app;
    this.stage = 2;
    this.hideStadiumBits();
    app.audio.stopEngine(this.engine);
    const fx = {
      flash: (c, p, r, h, f) => this.flash(c, p, r, h, f),
      text: () => this.caption(`${this.win === 0 ? 'BLUE' : 'ORANGE'} WINS!`, this.won ? '...and blew up the universe' : 'You took the whole universe with you', 'final ' + (this.win === 0 ? 'blue' : 'orange')),
      sound: (n) => app.audio.cine(n),
      shake: (a) => { this.space.shakeAmt = Math.max(this.space.shakeAmt, a); },
    };
    this.space = new SpaceScene(app.gfx.renderer, this.quality, fx);
    this.view.camera = this.space.camera;
    this.view.hfov = 80;
    app.gfx.overrideScene = this.space.scene;
    app.gfx.setViews([this.view]);
    app.audio.cine('space');
  }

  updateSpace(t, dt) {
    const sp = this.space;
    sp.update(dt);
    const want = 80 * (sp.fov / 55);
    if (Math.abs(want - this.view.hfov) > 0.5) { this.view.hfov = want; this.app.gfx.updateCameras(); }
    if (sp.done) this.finish(false);
  }

  hideStadiumBits() {
    // nothing from the stadium shows in space
    this.debrisMesh.visible = false;
  }

  // ------------------------------------------------------------------ end
  finish(skipped) {
    if (this.done) return;
    this.done = true;
    this.app.audio.cine('stop');
    this.restore();
    // fade from white back to the stadium under the results screen
    this.overlay.classList.add('out');
    this.fill.style.transition = `opacity ${skipped ? 0.35 : 1.2}s ease`;
    this.fill.style.background = '#fff';
    this.fill.style.opacity = skipped ? '0.6' : '1';
    requestAnimationFrame(() => { this.fill.style.opacity = '0'; });
    const el = this.overlay;
    setTimeout(() => el.remove(), skipped ? 600 : 1800);
    this.textEl.className = 'cine-text';
  }

  restore() {
    const app = this.app;
    const match = this.match;
    if (this.bloomWas && app.gfx.bloom) Object.assign(app.gfx.bloom, this.bloomWas);
    if (this.dunk) { this.dunk.dispose(); this.dunk = null; }
    app.gfx.overrideScene = null;
    if (this.space) { this.space.dispose(); this.space = null; }
    this.cine.reset();
    for (const { mesh, i, m } of this.bMats) mesh.setMatrixAt(i, m);
    for (const m of this.cine.towers) m.instanceMatrix.needsUpdate = true;
    for (const p of match.players) { p.model.root.scale.setScalar(S); p.model.root.visible = true; }
    match.ball.scale.setScalar(match.ballModel.size);
    match.ball.quaternion.identity();
    match.ball.visible = this.ballWasVisible;
    match.effects.clear();
    this.group.parent.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mm of mats) { if (mm.map) mm.map.dispose(); if (mm.emissiveMap) mm.emissiveMap.dispose(); mm.dispose(); }
      }
    });
    for (const x of this.roadTex) x.dispose();
    this.bh.dispose();
    app.audio.stopEngine(this.engine);
  }

  dispose() {
    if (!this.done) {
      this.done = true;
      this.app.audio.cine('stop');
      this.restore();
    }
    this.overlay.remove();
  }
}

// the rest of VictoryCinematic lives next door, one file per job
Object.assign(VictoryCinematic.prototype, road, destruction, camera, overlay);
