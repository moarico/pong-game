// The stadium: curved ramps, LED boards, glass, goals, two-tier stands with canopy roofs,
// big screens, light masts, flags and boost pads. Units are metres; y = 0 is the pitch.
import * as THREE from 'three';
import { LIGHT_UNIFORMS } from './glsl.js';
import { SCENERY_UNIFORMS } from './geo.js';
import { FIELD_UNIFORMS, MAX_OBJ } from './pitch.js';
import { SHADOW_UNIFORMS, LAYER } from './renderer.js';
import { smooth } from './stadium/shape.js';
import { pitchside } from './stadium/pitchside.js';
import { stands } from './stadium/stands.js';
export { GAP, teamMix, outline, sweep } from './stadium/shape.js';
export { HEX_GLSL } from './stadium/shaders.js';

export class Stadium {
  constructor(quality) {
    this.quality = quality;
    this.group = new THREE.Group();
    this.cheerLevel = 0;
    this.goalMix = 0;
    this.goalTeam = 0;
    this.mats = [];
    this.geos = [];
    this.uTouch = { value: Array.from({ length: MAX_OBJ }, () => new THREE.Vector4()) };
    this.lightU = { ...LIGHT_UNIFORMS, ...SHADOW_UNIFORMS, ...FIELD_UNIFORMS };
    this.buildWalls();
    this.buildGoals();
    this.buildStands();
    this.buildPads();
    this.buildFlags();
    this.group.traverse((o) => { if (o.isMesh && !o.userData.noReflect) o.layers.enable(LAYER.REFLECT); });
  }

  add(geo, mat, { order = 0, reflect = true, parent = this.group } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    m.userData.noReflect = !reflect;
    parent.add(m);
    this.geos.push(geo);
    if (!this.mats.includes(mat)) this.mats.push(mat);
    return m;
  }

  bindPads(list) { this.pads = list; }

  // ---------------------------------------------------------------- per frame
  goalFlash(team) {
    this.goals[team].flash.value = 1;
    const f = FIELD_UNIFORMS.uGoalFlash.value;
    if (team === 0) f.x = 1; else f.y = 1;
  }

  celebrate(team) { this.goalMix = 1; this.goalTeam = team; }
  cheer(a = 1) { this.cheerLevel = Math.max(this.cheerLevel, a); }
  setScreens(s0, s1, clock, flash, info) { this.screen.draw(s0, s1, clock, flash, info); }

  update(dt) {
    const f = FIELD_UNIFORMS.uGoalFlash.value;
    f.x = Math.max(0, f.x - dt * 0.55); f.y = Math.max(0, f.y - dt * 0.55);
    for (const g of this.goals) g.flash.value = Math.max(0, g.flash.value - dt * 0.55);
    this.goalMix = Math.max(0, this.goalMix - dt * 0.22);
    this.boardU.uGoalMix.value = smooth(0, 0.25, this.goalMix);
    this.boardU.uGoalCol.value.copy(this.goalTeam === 0 ? FIELD_UNIFORMS.uBlue.value : FIELD_UNIFORMS.uOrange.value).multiplyScalar(2);
    this.boardU.uScroll.value += dt * 0.006;
    this.glassU.uGoalGlow.value = this.goalMix;
    this.cheerLevel = Math.max(0.12, this.cheerLevel - dt * 0.2);
    SCENERY_UNIFORMS.uCheer.value = this.cheerLevel;
    this.crowd.update(this.cheerLevel, this.goalMix, this.goalTeam);
    for (const { a, idx } of this.padAttrs) {
      let ch = false;
      idx.forEach((p, i) => { const v = this.pads && this.pads[p] && !this.pads[p].active ? 0 : 1; if (a.array[i] !== v) { a.array[i] = v; ch = true; } });
      if (ch) a.needsUpdate = true;
    }
  }

  dispose() {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.ads.dispose(); this.screen.dispose(); this.flagTex.dispose(); this.crowd.dispose();
  }
}

// the rest of Stadium lives next door, one file per job
Object.assign(Stadium.prototype, pitchside, stands);
