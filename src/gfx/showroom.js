// What plays behind the menus: your car parked at midfield with the camera drifting around it.
// The Garage uses it to try things on, fire the boost and set off goal explosions.
import * as THREE from 'three';
import { setRules } from '../config.js';
import { MAPS, FLOOR } from '../maps.js';
import { CarModel } from './car/model.js';
import { Effects } from './fx.js';

const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const YAW = 3.5;

export class Showroom {
  constructor(app) {
    this.app = app;
    this.attract = true;
    this.engines = []; this.humans = []; this.players = [];
    this.state = 'menu';
    setRules();
    this.setMap(app.settings.gameMode === 'hoops' ? 'hoops' : app.settings.map);
    app.arena.clearGround();
    this.group = new THREE.Group();
    app.gfx.scene.add(this.group);
    this.effects = new Effects(this.group, app.settings.quality);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.08, 7000);
    this.view = { camera: this.camera, rect: [0, 0, 1, 1], hfov: 46, minVfov: 26 };
    this.views = [this.view];
    app.gfx.setViews(this.views);
    this.time = 0; this.spin = 0; this.turn = 0; this.boostT = 0; this.look = 0;
    this.team = 0; this.player = 0;
    this.car = { team: 0, vel: new THREE.Vector3(), boosting: false, supersonic: false, demolished: false, steerVisual: -0.55, wheelSpin: 0.4, wheelDist: [17, 17, 17, 17], onGround: true };
    this.pos = new THREE.Vector3(0, 17, 0);
    this.close = 0;
    this.show(0, 0);
  }

  // the menus play out on the chosen map (random keeps whatever is there)
  setMap(map) { if (MAPS[map]) this.app.arena.setMap(map, { hoops: map === 'hoops' }); else if (this.app.arena.floor === FLOOR.ICE) this.app.arena.setMap('stadium'); }

  // put a player's saved car on display
  show(player, team = this.team) {
    this.player = player;
    const look = this.app.settings.looks[player];
    if (!this.model || this.team !== team) {
      if (this.model) { this.group.remove(this.model.root); this.model.dispose(); }
      this.team = team;
      this.car.team = team; this.car.fxBoost = null;
      this.model = new CarModel(team, player ? 11 : 7, this.app.settings.quality, look);
      this.group.add(this.model.root);
    } else this.model.setLook(look);
    this.car.fxBoost = null;
  }

  tryBoost() { this.boostT = 1.6; }

  tryExplosion() {
    const s = this.app.settings.looks[this.player];
    _p.set(this.side * 900, 330, -1500).applyAxisAngle(UP, this.camYaw || 0);
    this.effects.explosion(_p.set(_p.x, 420, _p.z), this.team, true, s.explosion);
    this.app.audio.demo();
    this.app.arena.cheer(0.7);
  }

  moving() { return [this.group]; }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const app = this.app, garage = app.menu.screen === 'garage', c = this.car;
    this.close += ((garage ? 1 : 0) - this.close) * Math.min(1, dt * 3.5);
    // the right stick turns the car in the Garage
    let rx = 0;
    for (const st of app.input.connectedPads()) if (Math.abs(st.rx) > Math.abs(rx)) rx = st.rx;
    if (garage && rx) { this.turn += rx * dt * 2.6; this.idle = 0; } else { this.idle = (this.idle || 0) + dt; if (garage && this.idle > 1.5) this.turn += dt * 0.28; else if (!garage) this.turn += (Math.round(this.turn / 6.2832) * 6.2832 - this.turn) * Math.min(1, dt * 2); }
    this.boostT -= dt;
    c.boosting = this.boostT > 0;
    c.supersonic = false;
    _q.setFromAxisAngle(UP, YAW + this.turn);
    c.vel.set(0, 0, 0);
    this.model.update(c, this.pos, _q, dt);
    this.effects.carTrail(c, this.pos, _q, dt, this.model.look);
    _v.set(0, 0, 1).applyQuaternion(_q);
    app.arena.ground(0, this.pos, _v.x, _v.z, 0.44, 0.98, 17);

    // camera: three-quarter view with the car on the right, clear of the menu
    const aspect = app.gfx.width / app.gfx.height, wide = Math.min(1, Math.max(0, (aspect - 0.9) / 0.7));
    const sway = Math.sin(this.time * 0.12) * (garage ? 0.05 : 0.3);
    const a = this.camYaw = Math.PI + 1.0 + sway, d = 5.3 - 0.7 * this.close + (1 - wide) * 1.6;
    this.camera.position.set(Math.sin(a) * d, 0.8 + 0.22 * this.close + 0.1 * Math.sin(this.time * 0.17), Math.cos(a) * d);
    // aim to the left of the car so it sits in the right half
    const off = this.side = wide;
    _v.set(-Math.cos(a), 0, Math.sin(a)).multiplyScalar(1.12 * off);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(_v.x, 0.46 - 0.35 * (1 - wide), _v.z);
    app.arena.setScreens(0, 0, 'ARENA', null);
    this.effects.update(dt, this.camera);
    app.arena.update(dt);
    app.gfx.render();
  }

  renderPaused() { this.app.gfx.render(); }

  dispose() {
    this.app.gfx.scene.remove(this.group);
    this.model.dispose(); this.effects.dispose();
    this.app.arena.clearGround();
  }
}
