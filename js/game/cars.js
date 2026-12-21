// Cars: six models, each with its own seat and wheelbase; the driver sits inside the cabin, wheels that roll and steer, suspension that follows the ground.
import * as THREE from 'three';
import { CAR } from '../config.js';
import { A } from '../core/assets.js';
import { Pool, material, depthMaterial } from '../core/gfx.js';
import { clamp, wrapAngle } from '../core/util.js';

// driver's hip point in each car (left seat; cars face -z), and how often each turns up
const SEAT = { muscle: [-0.37, -0.02, 0.42], police: [-0.37, 0.08, 0.02], taxi: [-0.37, 0.14, 0.02], pickup: [-0.38, 0.30, 0.02], wagon: [-0.37, 0.05, 0.02], van: [-0.45, 0.42, -0.95] };
const KINDS = ['wagon', 'pickup', 'muscle', 'taxi', 'van', 'wagon', 'police', 'pickup', 'muscle', 'van'];
const PAINTS = [[0.30, 0.018, 0.015], [0.018, 0.05, 0.16], [0.55, 0.54, 0.50], [0.022, 0.024, 0.028], [0.03, 0.10, 0.07], [0.24, 0.25, 0.26], [0.42, 0.20, 0.03], [0.10, 0.16, 0.20], [0.36, 0.30, 0.20]];
export class Cars {
  constructor(M) {
    this.M = M; this.list = []; this.pools = {};
    const g = M.gfx, U = { uCT: { value: A.tex.ct }, uCM: { value: A.tex.cmr } }, D = { side: THREE.DoubleSide }, mat = material('car', {}, U, D), dep = depthMaterial('car', {}, {}, D), gl = material('glass', {}, {}, { ...D, transparent: true, premultipliedAlpha: true, depthWrite: false }), P = (k, m, d, o) => new Pool(g, A.geo[`car_${k}`], m, d, 8, o);
    for (const k in A.cars) this.pools[k] = [P(`${k}_0`, mat, null, { tint: true }), P(`${k}_1`, mat, null, { tint: true }), P(`${k}_2`, mat, null, { tint: true }), P(`${k}_1`, null, dep, {}), P(`${k}_glass`, gl, null, { scene: g.over }), P(`${k}_wheel_0`, mat, null, { tint: true }), P(`${k}_wheel_1`, mat, dep, { tint: true })];
  }

  seed(spots) { for (const s of spots) this.add(s.x, s.z, s.yaw, s.kind); }

  add(x, z, yaw, kind) {
    const M = this.M, n = this.list.length, k = kind || KINDS[(n * 7 + 3) % KINDS.length], D = A.cars[k];
    const c = { type: 'car', pos: { x, y: M.land.heightAt(x, z), z }, vel: { x: 0, y: 0, z: 0 }, yaw, sp: 0, steer: 0, roll: 0, hp: CAR.hp, driver: null, radius: 1.15, height: 1.6, step: 0.75, n: { x: 0, y: 1, z: 0 }, paint: PAINTS[(n * 5 + 2) % PAINTS.length], kind: k, d: D, seat: SEAT[k], m: new THREE.Matrix4(), side: 0 };
    c.col = M.world.box(x - 1.1, c.pos.y, z - 1.1, x + 1.1, c.pos.y + 1.9, z + 1.1, c);
    this.place(c);
    this.list.push(c);
    return c;
  }

  place(c) {
    const s = Math.abs(Math.sin(c.yaw)), k = Math.abs(Math.cos(c.yaw)), w = c.d.hx - 0.06, l = (c.d.z1 - c.d.z0) / 2 - 0.1, hx = w * k + l * s, hz = w * s + l * k, o = c.col, p = c.pos;
    o.minx = p.x - hx; o.maxx = p.x + hx; o.minz = p.z - hz; o.maxz = p.z + hz; o.miny = p.y; o.maxy = p.y + c.d.H - 0.06;
    this.M.world.update(o);
  }

  near(a) { let b = null, bd = 3.4; for (const c of this.list) { if (c.dead || c.driver) continue; const d = Math.hypot(c.pos.x - a.pos.x, c.pos.z - a.pos.z); if (d < bd && Math.abs(c.pos.y - a.pos.y) < 2.4) { bd = d; b = c; } } return b; }

  enter(a, c) { c.driver = a; a.car = c; a.mode = 'car'; a.reloadT = a.healT = -1; a.building = false; a.vel = { x: 0, y: 0, z: 0 }; this.M.app.audio.play('bolt', c.pos, 0.7, 0.6); }

  exit(a) {
    const c = a.car, W = this.M.world;
    if (!c) return;
    c.driver = null; a.car = null; a.mode = 'ground';
    a.pos.x = c.pos.x; a.pos.y = c.pos.y + 1.95; a.pos.z = c.pos.z;
    for (const s of [1.85, -1.85, 2.6, -2.6]) {
      const x = c.pos.x - Math.cos(c.yaw) * s, z = c.pos.z + Math.sin(c.yaw) * s, y = W.groundAt(x, z, c.pos.y + 1.4, 0.3);
      if (!W.overlapsBox(x - 0.3, y + 0.65, z - 0.3, x + 0.3, y + 1.7, z + 0.3)) { a.pos.x = x; a.pos.y = y; a.pos.z = z; break; }
    }
    a.vel = { x: -Math.sin(c.yaw) * c.sp * 0.6, y: 1, z: -Math.cos(c.yaw) * c.sp * 0.6 };
    if (Math.abs(c.sp) > 14) this.M.hurt(a, Math.round((Math.abs(c.sp) - 12) * 1.6), { fall: true });
  }

  ride(a) { // the driver sits still relative to the cab
    const c = a.car, m = c.m;
    const v = (this._v ||= new THREE.Vector3()).set(c.seat[0], c.seat[1], c.seat[2]).applyMatrix4(m);
    a.pos.x = v.x; a.pos.y = v.y; a.pos.z = v.z; a.vel.x = a.vel.y = a.vel.z = 0;
  }

  update(dt) {
    const M = this.M;
    for (const c of this.list) {
      if (c.dead) continue;
      const a = c.driver, I = a?.I, wet = M.land.heightAt(c.pos.x, c.pos.z) < -0.9;
      let th = 0, st = 0;
      if (a) { th = I.gas ?? 0; st = I.turn ?? 0; if (!a.alive) { c.driver = null; a.car = null; } }
      if (!a && Math.abs(c.sp) < 0.05 && c.still > 1) { c.still += dt; continue; }
      const top = wet ? 5 : CAR.max;
      if (th > 0) c.sp += (c.sp < 0 ? CAR.brake : CAR.accel * (1 - c.sp / top)) * th * dt; else if (th < 0) c.sp += (c.sp > 0 ? CAR.brake : CAR.accel * (1 + c.sp / CAR.reverse)) * th * dt;
      c.sp *= Math.exp(-dt * (th ? 0.05 : a ? 0.45 : 1.6));
      if (I?.brake) { c.sp -= Math.sign(c.sp) * Math.min(Math.abs(c.sp), 16 * dt); c.drift = 1; } else c.drift = Math.max(0, (c.drift || 0) - dt * 2);
      c.steer += (st - c.steer) * Math.min(1, dt * 6);
      c.yaw = wrapAngle(c.yaw - c.steer * dt * clamp(c.sp / 7, -1, 1) * CAR.turn * (1 - Math.abs(c.sp) / 60) * (1 + c.drift * 0.5));
      const f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], g = c.drift ? 2.2 : 7, tx = f[0] * c.sp, tz = f[1] * c.sp, k = 1 - Math.exp(-dt * g);
      c.vel.x += (tx - c.vel.x) * k; c.vel.z += (tz - c.vel.z) * k; c.vel.y -= 20 * dt;
      const before = Math.hypot(c.vel.x, c.vel.z), o = { x: c.pos.x, z: c.pos.z };
      // the truck shoulders through anything flimsy
      if (before > 6) M.world.query(c.pos.x + f[0] * 2.2 - 1.2, c.pos.z + f[1] * 2.2 - 1.2, c.pos.x + f[0] * 2.2 + 1.2, c.pos.z + f[1] * 2.2 + 1.2, (q) => { const w = q.owner; if (!w || w === c || q.maxy < c.pos.y + 0.75 || q.miny > c.pos.y + 1.5) return; if (w.type === 'piece' || w.type === 'prop' || w.type === 'tree') { const hp = w.hp; if (hp < before * 16) { M.breakThing(w, 999, a); c.sp *= 0.8; c.hp -= 14; } } });
      c.pos.y += 0; const hits = M.world.moveBody(c, c.vel.x * dt, c.vel.y * dt, c.vel.z * dt, c.ground && c.vel.y <= 0, c.col);
      if (hits.onGround) { if (c.vel.y < -9) M.app.audio.play('land', c.pos, 0.8, 0.6); c.vel.y = -1; }
      c.ground = hits.onGround;
      const real = Math.hypot(c.pos.x - o.x, c.pos.z - o.z) / Math.max(dt, 1e-4);
      if (hits.hitWall && before > 7 && real < before * 0.6) { M.app.audio.play('crash', c.pos, Math.min(1, before / 20)); this.hurt(c, before * 2.4, null); c.sp *= 0.25; if (a === M.me) M.shake(0.5); } else if (hits.hitWall) c.sp *= 1 - dt * 3;
      if (before > 7) for (const q of M.actors) { if (!q.alive || q === a || q.mode !== 'ground') continue; const dx = q.pos.x - c.pos.x, dz = q.pos.z - c.pos.z, u = dx * f[0] + dz * f[1], s = dx * f[1] - dz * f[0]; if (Math.abs(u) < 2.7 && Math.abs(s) < 1.35 && Math.abs(q.pos.y - c.pos.y) < 1.8 && M.time - (q.ran || -9) > 1) { q.ran = M.time; M.hurt(q, Math.round(before * 2.6), { by: a, how: 'truck' }); q.vel.x = c.vel.x * 0.9; q.vel.z = c.vel.z * 0.9; q.vel.y = 6; q.ground = false; M.app.audio.play('crash', c.pos, 0.5); } }
      c.roll += (c.sp * dt) / c.d.WR;
      this.place(c);
      const { FA, RA, TW } = c.d, h = (fz, sx) => M.world.groundAt(c.pos.x + f[0] * -fz + f[1] * -sx, c.pos.z + f[1] * -fz + f[0] * sx, c.pos.y + 0.8, 0.1, c.col), hf = (h(FA, -TW) + h(FA, TW)) / 2, hr = (h(RA, -TW) + h(RA, TW)) / 2, hl = (h(FA, -TW) + h(RA, -TW)) / 2, hR = (h(FA, TW) + h(RA, TW)) / 2;
      const k2 = 1 - Math.exp(-dt * 10);
      c.pt = (c.pt || 0) + ((c.ground ? clamp(Math.atan2(hf - hr, RA - FA), -0.7, 0.7) : clamp(c.vel.y * 0.02, -0.4, 0.4)) + clamp(th * 0.02, -0.03, 0.03) - (c.pt || 0)) * k2; c.rl = (c.rl || 0) + ((c.ground ? clamp(Math.atan2(hR - hl, TW * 2), -0.5, 0.5) : 0) + c.steer * clamp(c.sp / 25, -1, 1) * 0.07 - (c.rl || 0)) * k2;
      if (Math.abs(c.sp) > 9 && c.ground && Math.random() < dt * 24) M.fx.add({ x: c.pos.x - f[0] * 1.9, y: c.pos.y + 0.15, z: c.pos.z - f[1] * 1.9, vx: 0, vy: 0.7, vz: 0, g: 0, drag: 1, life: 0.8, size: 0.3, grow: 1, sh: 2, c: [0.62, 0.52, 0.38], a: 0.35 });
      if (c.hp < 260 && Math.random() < dt * 14) M.fx.add({ x: c.pos.x + f[0] * 1.8, y: c.pos.y + 1.1, z: c.pos.z + f[1] * 1.8, vx: 0, vy: 1.6, vz: 0, g: -0.5, drag: 1, life: 1.2, size: 0.25, grow: 0.8, sh: 2, c: c.hp < 110 ? [0.08, 0.08, 0.08] : [0.6, 0.6, 0.6], a: 0.6 });
      c.still = Math.abs(c.sp) < 0.05 && c.ground ? (c.still || 0) + dt : 0;
      this.matrix(c);
      if (a) this.ride(a);
    }
  }

  matrix(c) { const e = (this._e ||= new THREE.Euler()), q = (this._q ||= new THREE.Quaternion()); c.m.compose((this._p ||= new THREE.Vector3()).set(c.pos.x, c.pos.y, c.pos.z), q.setFromEuler(e.set(c.pt || 0, c.yaw, c.rl || 0, 'YXZ')), (this._o ||= new THREE.Vector3(1, 1, 1))); }

  hurt(c, d, by) {
    if (c.dead) return;
    c.hp -= d;
    if (c.hp > 0) return;
    c.dead = true;
    this.M.world.remove(c.col);
    const a = c.driver;
    if (a) { this.exit(a); }
    this.M.explode({ x: c.pos.x, y: c.pos.y + 0.8, z: c.pos.z }, 5, 60, 150, by, 'truck');
  }

  draw(md) {
    const M = this.M, s = (this._sp ||= new THREE.Sphere()), w = (this._w ||= new THREE.Matrix4()), r = (this._r ||= new THREE.Matrix4());
    void md;
    for (const k in this.pools) for (const q of this.pools[k]) q.begin();
    for (const c of this.list) {
      if (c.dead) continue;
      if (!c.still || !c.drawn) { this.matrix(c); c.drawn = true; }
      const d = Math.hypot(c.pos.x - M.cam.position.x, c.pos.z - M.cam.position.z);
      s.center.set(c.pos.x, c.pos.y + 1, c.pos.z); s.radius = 3;
      if (d > 420 || !M.gfx.frustum.intersectsSphere(s)) continue;
      const p = [...c.paint, clamp(1 - c.hp / (CAR.hp * 0.6), 0, 1)], on = [c.driver ? 1 : 0, 0, 0, 0], P = this.pools[c.kind], { FA, RA, TW, WY } = c.d;
      P[d < 24 ? 0 : d < 90 ? 1 : 2].add(c.m, p, on);
      if (d < 110) P[3].add(c.m);
      P[4].add(c.m);
      if (d > 180) continue;
      for (const [x, z] of [[-TW, FA], [TW, FA], [-TW, RA], [TW, RA]]) {
        w.makeTranslation(x, WY, z);
        w.multiply(r.makeRotationY((z < 0 ? -c.steer * 0.5 : 0) + (x > 0 ? 0 : Math.PI)));
        w.multiply(r.makeRotationX(x > 0 ? -c.roll : c.roll));
        P[d < 16 ? 5 : 6].add(w.premultiply(c.m), p, null);
      }
    }
    for (const k in this.pools) for (const q of this.pools[k]) q.end();
  }

  dispose() { for (const k in this.pools) for (const q of this.pools[k]) { q.mesh?.parent?.remove(q.mesh); q.twin?.parent?.remove(q.twin); q.geo.dispose(); } }
}
