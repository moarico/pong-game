// Particles, trails, shock waves, bolts and goal explosions. Particles are simulated entirely
// on the graphics card: the CPU only writes a particle once, when it is born.
import { FLOOR } from '../maps.js';
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../config.js';
import { FIELD_UNIFORMS, MAX_OBJ } from './pitch.js';
import { boostColors } from './car/model.js';
import { carGeometry } from './car/geometry.js';
import { carMaterial } from './car/shader.js';
import { rand, mul, dir3 } from './fx/util.js';
import { SHAPE, Particles } from './fx/particles.js';
import { Ribbons, Waves, Bolts } from './fx/shapes.js';
import { explosions } from './fx/explosions.js';
export { SHAPE, Particles } from './fx/particles.js';

const _v = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Effects {
  constructor(scene, quality) {
    this.scene = scene;
    this.mult = quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1;
    this.glow = new Particles(quality === 'low' ? 2000 : 6000, true);
    this.smoke = new Particles(quality === 'low' ? 700 : 2200, false);
    this.ribbons = new Ribbons(MAX_OBJ * 2 + 1, 26);
    this.waves = new Waves(scene, 14);
    this.bolts = new Bolts(scene, 10);
    scene.add(this.glow.mesh, this.smoke.mesh, this.ribbons.mesh);
    this.tasks = [];
    this.lights = [];
    this.fixed = null; // lights that stay on: [{ p, col, radius }]
    this.time = 0;
    this.slots = new Map();
    // wheels that fly off demolished cars
    this.partMat = carMaterial();
    this.parts = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(carGeometry('wheel/apex'), this.partMat);
      m.visible = false; m.scale.setScalar(S); scene.add(m);
      return { m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 };
    });
    this.nextPart = 0;
  }

  after(delay, fn) { this.tasks.push({ t: delay, fn }); }

  // a light that brightens the grass and cars around it and dies away
  light(p, col, radius, dur) { this.lights.push({ p: p.clone(), col, radius, t: 0, dur }); if (this.lights.length > 3) this.lights.shift(); }

  slot(car) { let s = this.slots.get(car); if (s === undefined) { s = this.slots.size % MAX_OBJ; this.slots.set(car, s); } return s; }

  // everything a moving car leaves behind (pos in uu)
  carTrail(car, pos, quat, dt, look) {
    const slot = this.slot(car);
    _f.set(0, 0, 1).applyQuaternion(quat); _u.set(0, 1, 0).applyQuaternion(quat); _l.set(1, 0, 0).applyQuaternion(quat);
    const b = (car.fxBoost && car.fxKey === (look && look.boost)) ? car.fxBoost : (car.fxKey = look && look.boost, car.fxBoost = boostColors(look && look.boost, car.team));
    const tc = TEAM_COLORS[car.team];
    // supersonic ribbons from the rear wheels
    const on = !car.demolished && !!car.supersonic;
    for (const sx of [0, 1]) {
      _e.copy(pos).addScaledVector(_l, (sx ? -1 : 1) * 36).addScaledVector(_f, -62).addScaledVector(_u, 0).multiplyScalar(S);
      this.ribbons.add(slot * 2 + sx, _e, on, [0.5 + tc.flame[0] * 0.8, 0.5 + tc.flame[1] * 0.8, 0.5 + tc.flame[2] * 0.8], 0.055, 0.42, b.style === 3);
    }
    if (car.demolished || !car.boosting) return;
    _e.copy(pos).addScaledVector(_f, -84).addScaledVector(_u, 8).multiplyScalar(S);
    const cv = _v.copy(car.vel).multiplyScalar(S);
    this.boostLight = this.boostLight || [];
    this.boostLight.push({ x: _e.x - _f.x * 0.4, y: _e.y - _f.y * 0.4 + 0.15, z: _e.z - _f.z * 0.4, c: b.mid });
    const n = Math.max(1, Math.round(dt * 95 * this.mult + Math.random()));
    const core = b.core, mid = b.mid, end = b.end;
    for (let i = 0; i < n; i++) {
      const o = (i % 2 ? 0.085 : -0.085), back = rand(4, 9), j = Math.random() * dt * 20 * S;
      let m = mid, en = end;
      if (b.style === 3) { const h = (this.time * 0.9 + Math.random() * 0.15) % 1; m = [0, 4, 2].map((z) => Math.min(1, Math.max(0, Math.abs(((h * 6 + z) % 6) - 3) - 1))); en = m; }
      this.glow.emit(_e.x + _l.x * o - _f.x * j, _e.y + _l.y * o - _f.y * j, _e.z + _l.z * o - _f.z * j,
        cv.x * 0.35 - _f.x * back + rand(-0.5, 0.5), cv.y * 0.35 - _f.y * back + rand(-0.4, 0.6), cv.z * 0.35 - _f.z * back + rand(-0.5, 0.5),
        rand(0.18, 0.36), rand(0.12, 0.2), rand(0.35, 0.8), mul(m, 0.7, 0.55), mul(en, 0.5, 0), 2.2, -0.5);
    }
    // sparks, stars or vapour depending on the boost
    const extra = b.style === 2 ? 95 : b.style === 1 ? 60 : 34;
    if (Math.random() < dt * extra * this.mult) {
      const star = b.style === 2;
      for (let i = 0; i < 2; i++) this.glow.emit(_e.x, _e.y, _e.z, cv.x * 0.4 - _f.x * rand(3, 8) + rand(-2.2, 2.2), cv.y * 0.4 + rand(-0.6, 2.6), cv.z * 0.4 - _f.z * rand(3, 8) + rand(-2.2, 2.2),
        rand(0.3, star ? 0.9 : 0.5), star ? rand(0.18, 0.4) : rand(0.035, 0.06), 0.02, mul(core, 3), mul(mid, 1.2, 0), 1.4, star ? 2 : 6, rand(-3, 3), star ? SHAPE.STAR : SHAPE.STREAK);
    }
    if (Math.random() < dt * (b.style === 4 ? 70 : 26) * this.mult) {
      const c = b.style === 4 ? [0.8, 0.93, 1.0, 0.34] : [0.4 + end[0] * 0.3, 0.4 + end[1] * 0.3, 0.42 + end[2] * 0.3, 0.13];
      this.smoke.emit(_e.x - _f.x * 0.6, _e.y - _f.y * 0.6, _e.z - _f.z * 0.6, cv.x * 0.25 - _f.x * 2 + rand(-0.4, 0.4), cv.y * 0.25 + rand(0, 0.6), cv.z * 0.25 - _f.z * 2 + rand(-0.4, 0.4),
        rand(0.6, 1.1), 0.35, rand(1.4, 2.4), c, [0.5, 0.5, 0.52, 0], 1.2, -0.3, rand(-1, 1), SHAPE.SMOKE);
    }
  }

  // grass and soil thrown up by sliding tyres (k = strength 0..1); ice throws frost
  dirt(car, pos, quat, k, dt, floor = FLOOR.GRASS) {
    if (k <= 0 || floor === FLOOR.WOOD || floor === FLOOR.NEON) return; // hard floors have nothing to throw up
    const ice = floor === FLOOR.ICE, sand = floor === FLOOR.SAND;
    _f.set(0, 0, 1).applyQuaternion(quat); _l.set(1, 0, 0).applyQuaternion(quat);
    const n = Math.round(dt * (ice ? 50 : 80) * k * this.mult + Math.random() * 0.9);
    for (let i = 0; i < n; i++) {
      const w = i % 2 ? 1 : -1, back = rand(1.5, 5.5);
      _e.copy(pos).addScaledVector(_l, w * 36).addScaledVector(_f, -36).multiplyScalar(S);
      const c = ice ? [0.9, 0.96, 1.0, 0.9] : sand ? [0.4, 0.17, 0.07, 1] : Math.random() < 0.6 ? [0.07, 0.19, 0.025, 1] : [0.1, 0.07, 0.035, 1];
      this.smoke.emit(_e.x + rand(-0.05, 0.05), 0.08, _e.z + rand(-0.05, 0.05), car.vel.x * S * 0.22 - _f.x * back + _l.x * w * rand(0, 2), rand(1.6, 4.6), car.vel.z * S * 0.22 - _f.z * back + _l.z * w * rand(0, 2),
        rand(0.4, 0.85), rand(0.04, 0.09), rand(0.03, 0.06), c, [c[0], c[1], c[2], 0.6], 0.3, 13, rand(-14, 14), ice ? SHAPE.SOFT : SHAPE.SHARD);
    }
    if (Math.random() < dt * 12 * k * this.mult) {
      _e.copy(pos).addScaledVector(_f, -40).multiplyScalar(S);
      const c = ice ? [0.85, 0.93, 1, 0.4] : sand ? [0.62, 0.32, 0.16, 0.42] : [0.42, 0.38, 0.27, 0.22];
      this.smoke.emit(_e.x, 0.15, _e.z, car.vel.x * S * 0.15 - _f.x * 1.5, rand(0.3, 0.9), car.vel.z * S * 0.15 - _f.z * 1.5, rand(0.6, 1.1), 0.3, rand(1, 1.8), c, [c[0], c[1], c[2], 0], 1, -0.2, rand(-1, 1), SHAPE.SMOKE);
    }
  }

  // flame jets from the edge of the stands after a goal; points in uu
  pyro(points, team, dt) {
    const tc = TEAM_COLORS[team];
    for (const pt of points) {
      const n = Math.round(dt * 100 * this.mult + Math.random());
      for (let i = 0; i < n; i++) {
        const hot = Math.random() < 0.5;
        this.glow.emit(pt.x * S + rand(-0.2, 0.2), pt.y * S, pt.z * S + rand(-0.2, 0.2), rand(-0.7, 0.7), rand(15, 24), rand(-0.7, 0.7), rand(0.3, 0.62), rand(0.5, 0.8), rand(1.4, 2.4),
          hot ? [1.6, 0.75, 0.2, 0.55] : mul(tc.flame, 1.1, 0.5), [0.8, 0.14, 0.02, 0], 1.6, 2);
      }
    }
  }

  ballTrail(ball, pos, visible = true) {
    const sp = ball.vel.length(), t = ball.lastTouch ? ball.lastTouch.team : -1;
    _e.copy(pos).multiplyScalar(S);
    const c = t < 0 ? [0.8, 0.85, 1] : TEAM_COLORS[t].flame, k = Math.min(1, Math.max(0, (sp - 1700) / 2400));
    this.ribbons.add(this.ribbons.count - 1, _e, visible && k > 0, mul(c, 0.28 * k + 0.05), 0.62 * (this.ballSize || 1), 0.16 + 0.24 * k);
    if (visible && Math.random() < k * this.mult) {
      dir3(_v).multiplyScalar(0.8);
      this.glow.emit(_e.x + _v.x, _e.y + _v.y, _e.z + _v.z, ball.vel.x * S * 0.15, ball.vel.y * S * 0.15, ball.vel.z * S * 0.15, rand(0.2, 0.45), rand(0.05, 0.1), 0.02, mul(c, 2.2), mul(c, 0.8, 0), 1, 0, 0, SHAPE.STREAK);
    }
  }

  hit(point, strength) {
    const p = _e.copy(point).multiplyScalar(S), k = Math.min(1, strength / 2600);
    const n = Math.round((6 + 34 * k) * this.mult);
    for (let i = 0; i < n; i++) {
      dir3(_v, -0.3).multiplyScalar(rand(3, 6 + 13 * k));
      this.glow.emit(p.x, p.y, p.z, _v.x, _v.y, _v.z, rand(0.18, 0.42), rand(0.04, 0.08), 0.02, [3.2, 2.7, 1.9, 1], [1.8, 0.7, 0.2, 0], 2.2, 7, 0, SHAPE.STREAK);
    }
    if (k > 0.3) this.waves.play(3, p, 0.8 + 1.3 * k, 0.16, [1, 0.93, 0.8], 1.6 * k, { from: 0.5 });
    if (k > 0.55) this.waves.play(0, p, 0.9 + 1.4 * k, 0.24, [0.8, 0.9, 1], 0.9 * k, { from: 0.35 });
    if (k > 0.4 && p.y < 2.4) for (let i = 0; i < 8 * this.mult; i++) { const a = rand(0, 6.28); this.smoke.emit(p.x, 0.15, p.z, Math.cos(a) * 4, rand(0.2, 0.8), Math.sin(a) * 4, rand(0.4, 0.8), 0.4, rand(1, 1.7), [0.5, 0.5, 0.4, 0.2], [0.5, 0.5, 0.42, 0], 3, 0, rand(-1, 1), SHAPE.SMOKE); }
  }

  boostPickup(pad) {
    const n = Math.round((pad.big ? 44 : 12) * this.mult), R = pad.big ? 1.2 : 0.5;
    for (let i = 0; i < n; i++) { const a = rand(0, 6.28); this.glow.emit(pad.x * S + Math.cos(a) * R, rand(0.1, 0.5), pad.z * S + Math.sin(a) * R, -Math.cos(a) * 1.2, rand(1.5, pad.big ? 6 : 3.5), -Math.sin(a) * 1.2, rand(0.3, 0.7), rand(0.06, 0.12), 0.02, [3, 1.7, 0.4, 1], [2, 0.5, 0.04, 0], 1, 0, 0, i % 4 ? SHAPE.SOFT : SHAPE.STAR); }
    if (pad.big) this.waves.play(1, _v.set(pad.x * S, 0.12, pad.z * S).clone(), 3, 0.45, [1, 0.6, 0.12], 1.6);
  }

  flash(p, color, size, dur, gain = 3) { this.waves.play(3, p, size * 1.7, dur, color, gain * 0.7, { from: 0.4 }); this.waves.play(0, p, size, dur * 1.2, color, gain * 0.4, { from: 0.3 }); }
  ring(p, color, size, dur) { this.waves.play(1, p, size, dur, color, 1.6); }

  update(dt, camera) {
    this.time += dt;
    for (let i = this.tasks.length - 1; i >= 0; i--) { const k = this.tasks[i]; k.t -= dt; if (k.t <= 0) { this.tasks.splice(i, 1); k.fn(); } }
    this.glow.update(dt); this.smoke.update(dt);
    this.ribbons.update(dt, this.time);
    this.waves.update(dt, camera); this.bolts.update(dt);
    for (const w of this.parts) {
      if (!w.m.visible) continue;
      w.t += dt;
      if (w.t > 3) { w.m.visible = false; continue; }
      w.v.y -= 15 * dt; w.m.position.addScaledVector(w.v, dt);
      if (w.m.position.y < 0.14) { w.m.position.y = 0.14; w.v.y = Math.abs(w.v.y) * 0.45; w.v.x *= 0.8; w.v.z *= 0.8; w.w.multiplyScalar(0.7); }
      _q.setFromAxisAngle(_v.copy(w.w).normalize(), w.w.length() * dt); w.m.quaternion.premultiply(_q);
      w.m.scale.setScalar(S * Math.min(1, (3 - w.t) * 2));
    }
    // hand the brightest moving lights to the ground and car shaders
    const G = FIELD_UNIFORMS.uGlow.value, C = FIELD_UNIFORMS.uGlowCol.value;
    let n = 0;
    if (this.fixed) for (const l of this.fixed) { G[n].set(l.p.x, l.p.y, l.p.z, l.radius); C[n].set(l.col[0], l.col[1], l.col[2]); n++; }
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i]; l.t += dt;
      if (l.t > l.dur) { this.lights.splice(i, 1); continue; }
      const k = Math.pow(1 - l.t / l.dur, 2);
      if (n < MAX_OBJ) { G[n].set(l.p.x, l.p.y, l.p.z, l.radius); C[n].set(l.col[0] * k, l.col[1] * k, l.col[2] * k); n++; }
    }
    if (this.boostLight) { for (const b of this.boostLight) if (n < MAX_OBJ) { const f = 1.1 + Math.random() * 0.5; G[n].set(b.x, b.y, b.z, 3.4); C[n].set(b.c[0] * f, b.c[1] * f, b.c[2] * f); n++; } this.boostLight.length = 0; }
    for (; n < MAX_OBJ; n++) G[n].w = 0;
  }

  clear() {
    this.glow.clear(); this.smoke.clear(); this.ribbons.clear(); this.waves.clear(); this.bolts.clear();
    this.tasks.length = 0; this.lights.length = 0;
    for (const w of this.parts) w.m.visible = false;
  }

  dispose() {
    this.glow.dispose(); this.smoke.dispose(); this.ribbons.dispose(); this.waves.dispose(); this.bolts.dispose(); this.partMat.dispose();
    for (const G of FIELD_UNIFORMS.uGlow.value) G.w = 0;
  }
}

// the rest of Effects lives next door, one file per job
Object.assign(Effects.prototype, explosions);
