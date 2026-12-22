// Everything around the match: sky, pitch, stadium, city, weather, and the light they share.
import * as THREE from 'three';
import { Env, U } from './env.js';
import { Sky } from './sky.js';
import { Pitch, FIELD_UNIFORMS, MAX_OBJ } from './pitch.js';
import { Stadium } from './stadium.js';
import { City } from './city.js';
import { Precipitation } from './weather.js';
import { ENV_UNIFORMS } from './car/shader.js';

export class Arena {
  constructor(gfx, { quality, timeOfDay, weather }) {
    this.gfx = gfx;
    this.env = new Env(timeOfDay, weather);
    gfx.setExposure(this.env.state.exposure);
    this.sky = new Sky(gfx.renderer, quality, this.env);
    this.sky.dome.renderOrder = 50; // drawn last, only where nothing else is
    this.pitch = new Pitch(quality);
    this.stadium = new Stadium(quality);
    this.city = new City(quality);
    this.rain = new Precipitation(gfx.scene, quality);
    this.root = new THREE.Group(); // what the black hole tears off the ground
    this.root.add(this.pitch.group, this.stadium.group);
    gfx.scene.add(this.sky.dome, this.root, this.city.group);
    // fire jets along the wall top behind each goal (uu)
    this.pyroPoints = [-1, 1].map((s) => [-3000, -2300, -1650, 1650, 2300, 3000].map((x) => ({ x, y: 660, z: s * 5230 })));
    this.ice = false;
    this.stadium.update(0.016);
    this.city.update(0.016);
    this.capture([]);
  }

  setLook(timeOfDay, weather, hide) {
    this.env.set(timeOfDay, weather);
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

  setIce(on) {
    if (on === this.ice) return;
    this.ice = on;
    this.pitch.setIce(on);
    this.capture([]);
  }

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
    this.rain.update();
    this.gfx.wantReflection = this.ice || U.uWet.value > 0.3;
  }

  dispose() {
    this.clearGround();
    FIELD_UNIFORMS.uIce.value = 0;
    this.gfx.scene.remove(this.sky.dome, this.root, this.city.group);
    this.sky.dispose(); this.pitch.dispose(); this.stadium.dispose(); this.city.dispose(); this.rain.dispose();
  }
}

export { MAX_OBJ };
