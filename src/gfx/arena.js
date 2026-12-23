// Everything around the match: sky, pitch, stadium, city, weather, and the light they share.
import * as THREE from 'three';
import { Env, U } from './env.js';
import { Sky } from './sky.js';
import { Pitch, FIELD_UNIFORMS, MAX_OBJ } from './pitch.js';
import { Stadium } from './stadium.js';
import { City } from './city.js';
import { Precipitation } from './weather.js';
import { MAPS, FLOOR } from '../maps.js';
import { Hoops } from './maps/hoop.js';
import { Hall } from './maps/hall.js';
import { Mars } from './maps/mars.js';
import { NeonSun } from './maps/neonSun.js';
import { ENV_UNIFORMS } from './car/shader.js';

export class Arena {
  constructor(gfx, { quality, timeOfDay, weather }) {
    this.gfx = gfx;
    this.quality = quality;
    this.pref = { time: timeOfDay, weather };
    this.map = 'stadium';
    this.floor = FLOOR.GRASS;
    this.hoops = false;
    this.extra = {}; // scenery of the other maps, built the first time it is needed
    this.env = new Env(timeOfDay, weather);
    gfx.setExposure(this.env.state.exposure);
    this.sky = new Sky(gfx.renderer, quality, this.env);
    this.sky.dome.renderOrder = 50; // drawn last, only where nothing else is
    this.pitch = new Pitch(quality);
    this.stadium = new Stadium(quality);
    this.city = new City(quality);
    this.rain = new Precipitation(gfx.scene, quality);
    this.root = new THREE.Group();
    this.root.add(this.pitch.group, this.stadium.group);
    gfx.scene.add(this.sky.dome, this.root, this.city.group);
    // fire jets along the wall top behind each goal (uu)
    this.pyroPoints = [-1, 1].map((s) => [-3000, -2300, -1650, 1650, 2300, 3000].map((x) => ({ x, y: 660, z: s * 5230 })));
    this.stadium.update(0.016);
    this.city.update(0.016);
    this.capture([]);
  }

  // the player's own choice of light and weather; some maps bring their own instead
  setLook(timeOfDay, weather, hide) {
    this.pref = { time: timeOfDay, weather };
    this.relight(hide);
  }

  relight(hide) {
    const l = MAPS[this.map].look || {};
    this.env.set(l.time || this.pref.time, l.weather || this.pref.weather);
    this.gfx.setExposure(this.env.state.exposure);
    this.sky.repaint();
    this.capture(hide);
  }

  // refresh what shiny things mirror; `hide` are moving objects to leave out
  capture(hide = []) {
    const rain = this.rain.mesh.visible;
    this.rain.mesh.visible = false;
    this.gfx.captureEnv(ENV_UNIFORMS, hide);
    this.rain.mesh.visible = rain;
    this.captured = this.env.clock;
  }

  // during the day-night cycle, re-photograph the arena now and then (called between kickoffs)
  freshen(hide) { if (this.env.time === 'cycle' && Math.abs(this.env.clock - this.captured) > 0.06) this.capture(hide); }

  // builds a map's own scenery once and keeps it
  part(name, make) {
    if (!this.extra[name]) { this.extra[name] = make(); this.root.add(this.extra[name].group); }
    return this.extra[name];
  }

  // ice: Snow Day freezes any map. hoops: baskets instead of goals.
  setMap(map, { ice = false, hoops = false } = {}) {
    const floor = ice ? FLOOR.ICE : MAPS[map].floor;
    if (map === this.map && floor === this.floor && hoops === this.hoops) return;
    this.map = map; this.floor = floor; this.hoops = hoops;
    this.pitch.setFloor(floor);
    for (const k of Object.keys(this.extra)) this.extra[k].group.visible = false;
    if (map === 'hoops') { const h = this.part('hall', () => new Hall()); h.group.visible = true; h.open(0); }
    if (map === 'mars') this.part('mars', () => new Mars(this.quality)).group.visible = true;
    if (map === 'neon') this.part('sun', () => new NeonSun()).group.visible = true;
    if (hoops) this.part('hoops', () => new Hoops(this.stadium)).group.visible = true;
    this.city.group.visible = map !== 'mars';
    for (const g of this.stadium.goals) g.hinge.parent.visible = !hoops;
    this.relight([]);
  }

  // the hall slides its roof open for the night show, and gets out of the way outside it
  openRoof(u) { const h = this.extra.hall; if (h && this.map === 'hoops') { h.open(Math.min(1, u)); h.group.visible = u < 1.5; } }
  swish(team) { if (this.hoops) this.extra.hoops.swish(team); }

  bindPads(list) { this.stadium.bindPads(list); }
  goalFlash(team) { this.stadium.goalFlash(team); }
  celebrate(team) { this.stadium.celebrate(team); }
  cheer(a) { this.stadium.cheer(a); }
  setScreens(...a) { this.stadium.setScreens(...a); }

  // contact shadows and reflections: tell the ground where the cars and ball are (uu)
  ground(slot, pos, fx, fz, hw, hl, base, on = true) {
    const o = FIELD_UNIFORMS.uObj.value[slot];
    if (!on) { o.w = 0; return; }
    const ahead = hl > hw ? 0.18 : 0; // a car reaches further forward than back
    o.set(pos.x * 0.01 + fx * ahead, pos.z * 0.01 + fz * ahead, Math.max(0, (pos.y - base) * 0.01), 1);
    FIELD_UNIFORMS.uObjDir.value[slot].set(fx, fz, hl, hw);
  }
  clearGround() { for (const o of FIELD_UNIFORMS.uObj.value) o.w = 0; }

  update(dt) {
    this.env.update(dt);
    if (this.env.time === 'cycle') this.gfx.setExposure(this.env.state.exposure);
    this.sky.update(dt);
    this.stadium.update(dt);
    this.city.update(dt);
    if (this.hoops) this.extra.hoops.update(dt);
    this.rain.update();
    this.gfx.wantReflection = this.floor === FLOOR.ICE || this.floor === FLOOR.WOOD || this.floor === FLOOR.NEON || U.uWet.value > 0.3;
  }

  dispose() {
    this.clearGround();
    this.pitch.setFloor(FLOOR.GRASS);
    for (const k of Object.keys(this.extra)) this.extra[k].dispose();
    this.gfx.scene.remove(this.sky.dome, this.root, this.city.group);
    this.sky.dispose(); this.pitch.dispose(); this.stadium.dispose(); this.city.dispose(); this.rain.dispose();
  }
}

export { MAX_OBJ };
