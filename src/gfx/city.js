// Everything outside the stadium: a coastal city with lit towers, parks and roads, a bay
// with a suspension bridge toward the sunset, mountains on the horizon and a blimp.
import * as THREE from 'three';
import { LIGHT_UNIFORMS } from './glsl.js';
import { LAYER } from './renderer.js';
import { SEA, reseed, polarGround } from './city/terrain.js';
import { VERT, GROUND_FRAG, SEA_FRAG } from './city/shaders.js';
import { Funfair } from './city/funfair.js';
import { Lookout } from './city/skyline.js';
import { SkyLife } from './city/skyLife.js';
import { landmarks } from './city/landmarks.js';
export { heightAt } from './city/terrain.js';

export class City {
  constructor(quality) {
    this.group = new THREE.Group();
    this.res = [];
    this.time = 0;
    reseed();
    const add = (geo, mat, order = 0, reflect = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = order;
      if (reflect) m.layers.enable(LAYER.REFLECT);
      this.group.add(m);
      this.res.push(geo, mat);
      return m;
    };
    this.ground = add(polarGround(quality), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GROUND_FRAG, uniforms: LIGHT_UNIFORMS }), 5);
    const sea = new THREE.CircleGeometry(9000, 64).rotateX(-Math.PI / 2);
    this.sea = add(sea, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: SEA_FRAG, uniforms: LIGHT_UNIFORMS }), 6);
    this.sea.position.y = SEA;
    this.buildTowers(quality);
    this.buildTrees(quality);
    this.buildBridge();
    this.buildBlimp();
    this.fair = new Funfair(quality); this.lookout = new Lookout(); this.life = new SkyLife();
    this.group.add(this.fair.group, this.lookout.mesh, this.life.group);
    this.res.push(this.fair, this.lookout, this.life);
  }

  update(dt) {
    if (!this.group.visible) return;
    this.time += dt;
    this.fair.update(dt); this.life.update(dt);
    const a = 1.15 + this.time * 0.012;
    this.blimp.position.set(Math.cos(a) * 190, 92 + Math.sin(this.time * 0.2) * 3, Math.sin(a) * 190);
    this.blimp.rotation.y = -a - Math.PI / 2;
  }

  dispose() {
    for (const r of this.res) r.dispose();
    this.blimpTex.dispose();
  }
}

// the rest of City lives next door, one file per job
Object.assign(City.prototype, landmarks);
