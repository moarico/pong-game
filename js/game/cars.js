// Cars and boats: six cars and two boats, each with its own seat; boost, drifting, real air time off ramps and crests, and hulls that ride the water.
import * as THREE from 'three';
import { CAR } from '../config.js';
import { A } from '../core/assets.js';
import { Pool, material, depthMaterial } from '../core/gfx.js';
import { clamp, wrapAngle } from '../core/util.js';

// hip joint of the driver in each vehicle (they face -z), the ankles relative to it (up, forward), and how far the back leans
const SEAT = {
  muscle: { at: [-0.37, 0.40, 0.74], foot: [0.01, 0.74], rec: 0.36, wheel: 0.52 }, police: { at: [-0.37, 0.48, 0.34], foot: [-0.01, 0.72], rec: 0.30, wheel: 0.52 }, taxi: { at: [-0.37, 0.67, 0.34], foot: [-0.21, 0.60], rec: 0.16, wheel: 0.50 }, pickup: { at: [-0.38, 0.82, 0.32], foot: [-0.14, 0.62], rec: 0.18, wheel: 0.50 }, wagon: { at: [-0.37, 0.48, 0.34], foot: [-0.01, 0.72], rec: 0.30, wheel: 0.52 }, van: { at: [-0.45, 1.02, -0.62], foot: [-0.26, 0.52], rec: 0.10, wheel: 0.48 },
  jetski: { at: [0, 0.62, 0.16], foot: [-0.36, 0.12], rec: -0.34, wheel: 0.60, bars: 0.32, wide: 0.30 }, speedboat: { at: [0.37, 0.36, 0.70], foot: [-0.24, 0.56], rec: 0.12, wheel: 0.40 },
};
// where boats wait: x, z, the way out to sea, which one
const MOORINGS = [[250, 40, -1.57, 'speedboat'], [252, 90, -1.57, 'jetski'], [256, 62, -1.57, 'jetski'], [-70, 252, Math.PI, 'jetski'], [-30, 254, Math.PI, 'speedboat'], [5, 252, Math.PI, 'jetski'], [-85, -72, 1.57, 'speedboat'], [-100, -50, 0.4, 'jetski'], [-238, -84, 1.57, 'jetski'], [-240, 40, 1.57, 'speedboat'], [60, -270, 0, 'jetski'], [265, -120, -1.57, 'jetski'], [170, 215, -2.6, 'speedboat']];
const BOATS = { jetski: { z0: -1.65, z1: 1.65, hx: 0.62, H: 0.75, max: 26, accel: 17, turn: 2.3, hp: 500, name: 'jet ski', ex: [[0, 0.1, 1.7]] }, speedboat: { z0: -3.5, z1: 3.5, hx: 1.0, H: 0.8, max: 29, accel: 13, turn: 1.5, hp: 900, name: 'speedboat', ex: [[-0.45, 0.35, 3.3], [0.45, 0.35, 3.3]] } };
const KINDS = ['wagon', 'pickup', 'muscle', 'taxi', 'van', 'wagon', 'police', 'pickup', 'muscle', 'van'];
const PAINTS = [[0.30, 0.018, 0.015], [0.018, 0.05, 0.16], [0.55, 0.54, 0.50], [0.022, 0.024, 0.028], [0.03, 0.10, 0.07], [0.24, 0.25, 0.26], [0.42, 0.20, 0.03], [0.10, 0.16, 0.20], [0.36, 0.30, 0.20]];
export class Cars {
  constructor(M) {
    this.M = M; this.list = []; this.pools = {};
    const g = M.gfx, U = { uCT: { value: A.tex.ct }, uCM: { value: A.tex.cmr } }, D = { side: THREE.DoubleSide }, mat = material('car', {}, U, D), dep = depthMaterial('car', {}, {}, D), gl = material('glass', {}, {}, { ...D, transparent: true, premultipliedAlpha: true, depthWrite: false }), P = (k, m, d, o) => new Pool(g, A.geo[`car_${k}`], m, d, 8, o);
    for (const k in A.cars) this.pools[k] = [P(`${k}_0`, mat, null, { tint: true }), P(`${k}_1`, mat, null, { tint: true }), P(`${k}_2`, mat, null, { tint: true }), P(`${k}_1`, null, dep, {}), P(`${k}_glass`, gl, null, { scene: g.over }), P(`${k}_wheel_0`, mat, null, { tint: true }), P(`${k}_wheel_1`, mat, dep, { tint: true })];
  }

  seed(spots) { for (const s of spots) this.add(s.x, s.z, s.yaw, s.kind); for (const [x, z, yaw, k] of MOORINGS) this.moor(x, z, yaw, k); }

  // floats a boat at the nearest deep enough water, looking outwards from the spot given
  moor(x, z, yaw, kind) { for (let q = 0; q < 60; q++) { if (this.M.land.heightAt(x, z) < -1.1) return this.add(x, z, yaw, kind); x -= Math.sin(yaw) * 1.5; z -= Math.cos(yaw) * 1.5; } return null; }

  add(x, z, yaw, kind) {
    const M = this.M, n = this.list.length, k = kind || KINDS[(n * 7 + 3) % KINDS.length], D = A.cars[k] || BOATS[k], boat = !!BOATS[k];
    const c = { type: 'car', boat, name: boat ? D.name : 'car', nitro: 1, nt: 0, airT: 0, climb: 0, pos: { x, y: boat ? 0 : M.land.heightAt(x, z), z }, vel: { x: 0, y: 0, z: 0 }, yaw, sp: 0, steer: 0, roll: 0, hp: boat ? D.hp : CAR.hp, top: boat ? D.hp : CAR.hp, driver: null, radius: boat ? D.hx : 1.15, height: boat ? 1.2 : 1.6, step: boat ? 0.5 : 0.75, n: { x: 0, y: 1, z: 0 }, paint: PAINTS[(n * 5 + 2) % PAINTS.length], kind: k, d: D, seat: SEAT[k].at, pose: SEAT[k], m: new THREE.Matrix4(), side: 0 };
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

  near(a) { let b = null, bd = 9; for (const c of this.list) { if (c.dead || c.driver) continue; const f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], dx = a.pos.x - c.pos.x, dz = a.pos.z - c.pos.z, u = clamp(dx * f[0] + dz * f[1], c.d.z0 * 0.8, c.d.z1 * 0.8), d = Math.hypot(dx - f[0] * u, dz - f[1] * u); if (d < 2.6 && d < bd && Math.abs(c.pos.y - a.pos.y) < 2.6) { bd = d; b = c; } } return b; }

  enter(a, c) { c.driver = a; a.car = c; a.mode = 'car'; a.reloadT = a.healT = -1; a.building = false; a.emote = 0; a.act = null; a.vel = { x: 0, y: 0, z: 0 }; this.M.app.audio.play('bolt', c.pos, 0.7, 0.6); }

  exit(a) {
    const c = a.car, W = this.M.world;
    if (!c) return;
    c.driver = null; a.car = null; a.mode = 'ground';
    a.pos.x = c.pos.x; a.pos.y = c.pos.y + 1.95; a.pos.z = c.pos.z;
    if (c.boat) a.pos.y = c.pos.y + 0.9;
    else for (const s of [1.85, -1.85, 2.6, -2.6]) {
      const x = c.pos.x - Math.cos(c.yaw) * s, z = c.pos.z + Math.sin(c.yaw) * s, y = W.groundAt(x, z, c.pos.y + 1.4, 0.3);
      if (!W.overlapsBox(x - 0.3, y + 0.65, z - 0.3, x + 0.3, y + 1.7, z + 0.3)) { a.pos.x = x; a.pos.y = y; a.pos.z = z; break; }
    }
    a.vel = { x: -Math.sin(c.yaw) * c.sp * 0.6, y: 1, z: -Math.cos(c.yaw) * c.sp * 0.6 };
    if (Math.abs(c.sp) > 14) this.M.hurt(a, Math.round((Math.abs(c.sp) - 12) * 1.6), { fall: true });
  }

  ride(a) { // the driver sits still relative to the cab
    const c = a.car, m = c.m;
    const v = (this._v ||= new THREE.Vector3()).set(c.seat[0], c.seat[1], c.seat[2]).applyMatrix4(m);
    a.pos.x = v.x; a.pos.y = v.y - 0.45; a.pos.z = v.z; a.vel.x = a.vel.y = a.vel.z = 0;
  }

  update(dt) {
    const M = this.M;
    for (const c of this.list) {
      if (c.dead) continue;
      if (c.boat) { this.sail(c, dt); continue; }
      const a = c.driver, I = a?.I, wet = M.land.heightAt(c.pos.x, c.pos.z) < -0.9;
      let th = 0, st = 0;
      if (a) { th = I.gas ?? 0; st = I.turn ?? 0; if (!a.alive) { c.driver = null; a.car = null; } }
      if (!a && Math.abs(c.sp) < 0.05 && c.still > 1) { c.still += dt; continue; }
      const boost = this.nitro(c, a, dt, wet ? 0 : 1), top = wet ? 5 : boost ? CAR.boost : CAR.max;
      if (boost) th = 1;
      if (th > 0) c.sp += (c.sp < 0 ? CAR.brake : c.sp > top ? 0 : (boost ? CAR.boostAccel : CAR.accel) * (1 - (c.sp / top) ** 2)) * th * dt * (c.ground ? 1 : 0.25); else if (th < 0) c.sp += (c.sp > 0 ? CAR.brake : CAR.accel * (1 + c.sp / CAR.reverse)) * th * dt;
      if (c.sp > top) c.sp -= (c.sp - top) * Math.min(1, dt * 1.6);
      c.sp *= Math.exp(-dt * (th ? 0.02 : a ? 0.4 : 1.6) * (c.ground ? 1 : 0.2));
      if (I?.brake && c.ground) { c.sp -= Math.sign(c.sp) * Math.min(Math.abs(c.sp), 16 * dt); c.drift = 1; } else c.drift = Math.max(0, (c.drift || 0) - dt * 2);
      c.steer += (st - c.steer) * Math.min(1, dt * 6);
      c.yaw = wrapAngle(c.yaw - c.steer * dt * clamp(c.sp / 7, -1, 1) * CAR.turn * (c.ground ? 1 : 0.35) * (1 - Math.abs(c.sp) / 60) * (1 + c.drift * 0.5));
      const f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], g = c.drift ? 2.2 : 7, tx = f[0] * c.sp, tz = f[1] * c.sp, k = 1 - Math.exp(-dt * g);
      if (c.ground) { c.vel.x += (tx - c.vel.x) * k; c.vel.z += (tz - c.vel.z) * k; c.vel.y = Math.min(c.climb, 16); if (I?.hop && c.hopT <= 0) { c.vel.y = Math.max(0, c.climb * 0.6) + 6.4; c.ground = false; c.hopT = 0.9; M.app.audio.play('jump', c.pos, 0.8, 0.6); } }
      c.hopT = Math.max(0, (c.hopT || 0) - dt); c.vel.y -= CAR.gravity * dt;
      const before = Math.hypot(c.vel.x, c.vel.z), o = { x: c.pos.x, z: c.pos.z };
      // the truck shoulders through anything flimsy
      if (before > 6) M.world.query(c.pos.x + f[0] * 2.2 - 1.2, c.pos.z + f[1] * 2.2 - 1.2, c.pos.x + f[0] * 2.2 + 1.2, c.pos.z + f[1] * 2.2 + 1.2, (q) => { const w = q.owner; if (!w || w === c || q.maxy < c.pos.y + 0.75 || q.miny > c.pos.y + 1.5) return; if (w.type === 'piece' || w.type === 'prop' || w.type === 'tree') { const hp = w.hp; if (hp < before * 16) { M.breakThing(w, 999, a); c.sp *= 0.8; c.hp -= 14; } } });
      // stay on the road unless it falls away faster than the car does
      const was = c.ground, gy = M.world.groundAt(c.pos.x + c.vel.x * dt, c.pos.z + c.vel.z * dt, c.pos.y + c.step, 0.8, c.col), fly = !was || c.pos.y + c.vel.y * dt > gy + 0.10 + Math.max(0, 0.25 - before * 0.02), y0 = c.pos.y, hits = M.world.moveBody(c, c.vel.x * dt, fly ? c.vel.y * dt : -0.4, c.vel.z * dt, !fly, c.col);
      if (hits.onGround && !was) this.landed(c, a);
      if (hits.onGround) { const v = (c.pos.y - y0) / Math.max(dt, 1e-3); c.climb = was ? c.climb + (clamp(v, -14, 18) - c.climb) * Math.min(1, dt * 14) : 0; c.vel.y = c.climb; c.airT = 0; } else { c.airT += dt; c.climb = 0; if (was && before > 9) c.leap = { x: c.pos.x, z: c.pos.z }; }
      c.ground = hits.onGround;
      const real = Math.hypot(c.pos.x - o.x, c.pos.z - o.z) / Math.max(dt, 1e-4);
      if (hits.hitWall && before > 7 && real < before * 0.6) { M.app.audio.play('crash', c.pos, Math.min(1, before / 20)); this.hurt(c, before * 2.4, null); c.sp *= 0.25; if (a === M.me) M.shake(0.5); } else if (hits.hitWall) c.sp *= 1 - dt * 3;
      if (before > 7) for (const q of M.actors) { if (!q.alive || q === a || q.mode !== 'ground') continue; const dx = q.pos.x - c.pos.x, dz = q.pos.z - c.pos.z, u = dx * f[0] + dz * f[1], s = dx * f[1] - dz * f[0]; if (Math.abs(u) < 2.7 && Math.abs(s) < 1.35 && Math.abs(q.pos.y - c.pos.y) < 1.8 && M.time - (q.ran || -9) > 1) { q.ran = M.time; M.hurt(q, Math.round(before * 2.6), { by: a, how: 'truck' }); q.vel.x = c.vel.x * 0.9; q.vel.z = c.vel.z * 0.9; q.vel.y = 6; q.ground = false; M.app.audio.play('crash', c.pos, 0.5); } }
      c.roll += (c.sp * dt) / c.d.WR;
      this.place(c);
      const { FA, RA, TW } = c.d, h = (fz, sx) => M.world.groundAt(c.pos.x + f[0] * -fz + f[1] * -sx, c.pos.z + f[1] * -fz + f[0] * sx, c.pos.y + 0.8, 0.1, c.col), hf = (h(FA, -TW) + h(FA, TW)) / 2, hr = (h(RA, -TW) + h(RA, TW)) / 2, hl = (h(FA, -TW) + h(RA, -TW)) / 2, hR = (h(FA, TW) + h(RA, TW)) / 2;
      const k2 = 1 - Math.exp(-dt * 10);
      c.pt = (c.pt || 0) + ((c.ground ? clamp(Math.atan2(hf - hr, RA - FA), -0.7, 0.7) : clamp((c.pt || 0) - (I?.gas ?? 0) * dt * 7 + c.vel.y * 0.0016, -0.55, 0.55)) + (c.ground ? clamp(th * 0.02, -0.03, 0.03) + (boost ? 0.03 : 0) : 0) - (c.pt || 0)) * k2; c.rl = (c.rl || 0) + ((c.ground ? clamp(Math.atan2(hR - hl, TW * 2), -0.5, 0.5) : 0) + c.steer * clamp(c.sp / 25, -1, 1) * 0.07 - (c.rl || 0)) * k2;
      if (Math.abs(c.sp) > 9 && c.ground && Math.random() < dt * 24) M.fx.add({ x: c.pos.x - f[0] * 1.9, y: c.pos.y + 0.15, z: c.pos.z - f[1] * 1.9, vx: 0, vy: 0.7, vz: 0, g: 0, drag: 1, life: 0.8, size: 0.3, grow: 1, sh: 2, c: [0.62, 0.52, 0.38], a: 0.35 });
      if (c.hp < c.top * 0.32 && Math.random() < dt * 14) M.fx.add({ x: c.pos.x + f[0] * 1.8, y: c.pos.y + 1.1, z: c.pos.z + f[1] * 1.8, vx: 0, vy: 1.6, vz: 0, g: -0.5, drag: 1, life: 1.2, size: 0.25, grow: 0.8, sh: 2, c: c.hp < c.top * 0.14 ? [0.08, 0.08, 0.08] : [0.6, 0.6, 0.6], a: 0.6 });
      c.still = Math.abs(c.sp) < 0.05 && c.ground ? (c.still || 0) + dt : 0;
      this.matrix(c);
      if (a && a.car === c) this.ride(a);
    }
  }

  // the boost meter: drains while held, fills again after a moment off it. Returns true while it pushes.
  nitro(c, a, dt, ok) {
    const M = this.M, on = !!(ok && a?.I.boost && c.nitro > 0 && !(c.empty && c.nitro < 0.2));
    if (on) { c.nitro = Math.max(0, c.nitro - dt / CAR.boostTime); c.nt = 0.7; c.empty = c.nitro <= 0; } else { c.nt -= dt; if (c.nt <= 0) c.nitro = Math.min(1, c.nitro + dt / 6); if (c.nitro > 0.2 || !a?.I.boost) c.empty = false; }
    if (on && !c.boosting) { M.app.audio.play('g_rocket', c.pos, 0.45, 1.5); M.app.audio.play('whoosh', c.pos, 0.9, 0.8); if (a === M.me) M.shake(0.35); }
    c.boosting = on;
    if (on) { // flames out of the back
      const v = (this._ev ||= new THREE.Vector3()), f = [-Math.sin(c.yaw), -Math.cos(c.yaw)];
      for (const e of c.d.ex || [[-0.5, 0.36, c.d.z1 - 0.05], [0.5, 0.36, c.d.z1 - 0.05]]) for (let i = 0; i < 2; i++) { v.set(e[0], e[1], e[2]).applyMatrix4(c.m); M.fx.add({ x: v.x + (Math.random() - 0.5) * 0.08, y: v.y + (Math.random() - 0.5) * 0.08, z: v.z + (Math.random() - 0.5) * 0.08, vx: c.vel.x * 0.72 - f[0] * 5, vy: c.vel.y * 0.8, vz: c.vel.z * 0.72 - f[1] * 5, g: 0, drag: 3, life: 0.10 + Math.random() * 0.12, size: 0.26, grow: -0.7, sh: 0, c: i ? [1.2, 3.2, 9] : [9, 4.2, 1.2], a: 0.9 }); }
      if (Math.random() < 0.3) M.fx.light(v, [2.4, 2.2, 5], 6, 0.09);
    }
    return on;
  }

  // back on the ground: a thump, dust, and a reward for a long flight
  landed(c, a) {
    const M = this.M, v = -c.vel.y, T = c.airT;
    if (v > 5) { M.app.audio.play(c.boat ? 'splash' : 'land', c.pos, Math.min(1, v / 14), 0.7); for (let i = 0; i < Math.min(14, v); i++) { const q = Math.random() * 6.28; M.fx.add({ x: c.pos.x + Math.cos(q) * 1.3, y: c.pos.y + 0.2, z: c.pos.z + Math.sin(q) * 1.3, vx: Math.cos(q) * 3, vy: c.boat ? 3 : 0.8, vz: Math.sin(q) * 3, g: c.boat ? 9 : 0, drag: 2, life: 0.9, size: 0.4, grow: 1.4, sh: 2, c: c.boat ? [0.95, 1, 1] : [0.62, 0.52, 0.38], a: 0.5 }); } if (a === M.me) { M.shake(Math.min(0.7, v / 22)); M.app.input.rumble(0.7, 0.4, 160); } }
    if (v > 17 && !c.boat) this.hurt(c, (v - 17) * 14, null);
    if (a === M.me && T > 0.75 && c.leap) { const d = Math.round(Math.hypot(c.pos.x - c.leap.x, c.pos.z - c.leap.z)); if (d > 12) { M.hud.banner(`${T > 1.7 ? 'Huge air' : 'Nice jump'}  ${d} m`, 'info'); M.addXp(Math.min(60, d)); c.nitro = Math.min(1, c.nitro + T * 0.3); M.app.audio.play('confirm', null, 0.4); } }
    c.leap = null;
  }

  // water height with the same slow swell for every boat
  swell(x, z) { const t = this.M.time; return Math.sin(x * 0.16 + t * 1.3) * 0.07 + Math.sin(z * 0.21 - t * 1.7) * 0.05; }

  sail(c, dt) {
    const M = this.M, a = c.driver, I = a?.I, D = c.d;
    if (a && !a.alive) { c.driver = null; a.car = null; }
    if (!a && c.still > 1 && Math.hypot(c.pos.x - M.cam.position.x, c.pos.z - M.cam.position.z) > 150) return;
    const deep = M.land.heightAt(c.pos.x, c.pos.z) < -0.45, boost = this.nitro(c, a, dt, 1), top = deep ? (boost ? D.max * 1.5 : D.max) : boost ? 13 : 4;
    let th = a ? I.gas ?? 0 : 0; const st = a ? I.turn ?? 0 : 0;
    if (boost) th = 1;
    if (th > 0) c.sp += (c.sp > top ? 0 : (boost ? 26 : D.accel) * (1 - (c.sp / top) ** 2)) * th * dt * (c.ground ? 1 : 0.1); else if (th < 0) c.sp += (c.sp > 0 ? 15 : 7 * (1 + c.sp / 7)) * th * dt;
    if (c.sp > top) c.sp -= (c.sp - top) * Math.min(1, dt * (deep ? 1.4 : 2.6));
    c.sp *= Math.exp(-dt * (th ? 0.04 : 0.5) * (deep ? 1 : 3));
    const slide = I?.brake ? 1 : 0;
    c.steer += (st - c.steer) * Math.min(1, dt * 5);
    c.yaw = wrapAngle(c.yaw - c.steer * dt * clamp(c.sp / 9, -1, 1) * D.turn * (1 + slide * 0.7) * (c.ground ? 1 : 0.5));
    const f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], k = 1 - Math.exp(-dt * (c.ground ? (slide ? 1.1 : 2.6) : 0.1));
    c.vel.x += (f[0] * c.sp - c.vel.x) * k; c.vel.z += (f[1] * c.sp - c.vel.z) * k;
    const sw = this.swell(c.pos.x, c.pos.z), plane = clamp(c.sp / D.max, 0, 1.3) * 0.16, before = Math.hypot(c.vel.x, c.vel.z), was = c.ground, ox = c.pos.x, oz = c.pos.z, y0 = c.pos.y;
    if (was && I?.hop && c.hopT <= 0 && deep) { c.vel.y = 6.6; c.hopT = 1; c.ground = false; } c.hopT = Math.max(0, (c.hopT || 0) - dt);
    c.vel.y -= 15 * dt;
    const hits = M.world.moveBody(c, c.vel.x * dt, c.ground ? 0 : c.vel.y * dt, c.vel.z * dt, false, c.col), solid = M.world.groundAt(c.pos.x, c.pos.z, c.pos.y + 0.7, 0.4, c.col) + 0.28, lie = Math.max(sw + plane, solid);
    if (was) { // riding: follow the water or the ramp, and leave it when it drops away
      const v = (lie - c.pos.y) / Math.max(dt, 1e-3);
      if (c.climb - 15 * dt > v + 2.2 && before > 9) { c.ground = false; c.vel.y = Math.min(c.climb, 14); c.airT = 0; c.leap = { x: c.pos.x, z: c.pos.z }; } else { c.climb += (clamp(v, -8, 16) - c.climb) * Math.min(1, dt * 12); c.pos.y += (lie - c.pos.y) * Math.min(1, dt * (solid > sw + plane ? 30 : 9)); c.vel.y = 0; }
    } else { c.airT += dt; if (c.pos.y <= lie) { this.landed(c, a); c.pos.y = lie; c.ground = true; c.climb = 0; c.vel.y = 0; c.airT = 0; } }
    void y0;
    const real = Math.hypot(c.pos.x - ox, c.pos.z - oz) / Math.max(dt, 1e-4);
    if (hits.hitWall && before > 7 && real < before * 0.6) { M.app.audio.play('crash', c.pos, Math.min(1, before / 20)); this.hurt(c, before * 1.6, null); c.sp *= 0.25; if (a === M.me) M.shake(0.5); } else if (hits.hitWall) c.sp *= 1 - dt * 3;
    if (before > 8) for (const q of M.actors) { if (!q.alive || q === a || q.mode !== 'ground') continue; const dx = q.pos.x - c.pos.x, dz = q.pos.z - c.pos.z, u = dx * f[0] + dz * f[1], s = dx * f[1] - dz * f[0]; if (Math.abs(u) < D.z1 && Math.abs(s) < D.hx + 0.3 && Math.abs(q.pos.y - c.pos.y) < 2 && M.time - (q.ran || -9) > 1) { q.ran = M.time; M.hurt(q, Math.round(before * 2), { by: a, how: 'boat' }); q.vel.x = c.vel.x; q.vel.z = c.vel.z; } }
    const k2 = 1 - Math.exp(-dt * 6), e = 1.6, tilt = c.ground ? (Math.max(this.swell(c.pos.x + f[0] * e, c.pos.z + f[1] * e), M.world.groundAt(c.pos.x + f[0] * e, c.pos.z + f[1] * e, c.pos.y + 1, 0.2, c.col) + 0.2) - Math.max(this.swell(c.pos.x - f[0] * e, c.pos.z - f[1] * e), M.world.groundAt(c.pos.x - f[0] * e, c.pos.z - f[1] * e, c.pos.y + 1, 0.2, c.col) + 0.2)) / (e * 2) : clamp(c.vel.y * 0.035, -0.35, 0.45);
    c.pt = (c.pt || 0) + (clamp(tilt, -0.5, 0.6) + (c.ground ? clamp(c.sp / D.max, 0, 1.4) * 0.07 + (boost ? 0.05 : 0) : 0) - (c.pt || 0)) * k2;
    c.rl = (c.rl || 0) + (-c.steer * clamp(c.sp / 16, -1, 1) * (c.kind === 'jetski' ? 0.42 : 0.24) + Math.sin(M.time * 1.1 + c.pos.x) * 0.02 - (c.rl || 0)) * k2;
    // spray from the sides and a churned wake
    if (deep && c.ground && c.sp > 5) { const n = c.sp / D.max; for (const s of [-1, 1]) if (Math.random() < dt * 55 * n) { const bx = c.pos.x + f[0] * -D.z0 * 0.35 + f[1] * s * -D.hx, bz = c.pos.z + f[1] * -D.z0 * 0.35 + f[0] * s * D.hx; M.fx.add({ x: bx, y: sw + 0.1, z: bz, vx: c.vel.x * 0.4 + f[1] * s * -4 * n, vy: 2.6 * n + Math.random() * 1.5, vz: c.vel.z * 0.4 + f[0] * s * 4 * n, g: 9, drag: 1.2, life: 0.6, size: 0.16, grow: 1, sh: 2, c: [1.1, 1.15, 1.2], a: 0.55 }); } for (let i = 0; i < 2; i++) if (Math.random() < dt * 50) M.fx.add({ x: c.pos.x - f[0] * D.z1 + (Math.random() - 0.5) * D.hx, y: sw + 0.06, z: c.pos.z - f[1] * D.z1 + (Math.random() - 0.5) * D.hx, vx: -f[0] * 2, vy: 0.9 * n, vz: -f[1] * 2, g: 3, drag: 1.5, life: 1.7, size: 0.35, grow: 0.9, sh: 2, c: [1.05, 1.1, 1.15], a: 0.4 }); }
    c.still = Math.abs(c.sp) < 0.05 && !a ? (c.still || 0) + dt : 0;
    this.place(c); this.matrix(c);
    if (a && a.car === c) this.ride(a);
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
    for (const k in this.pools) for (const q of this.pools[k]) q.begin();
    for (const c of this.list) {
      if (c.dead) continue;
      if (!c.still || !c.drawn || c.boat) { this.matrix(c); c.drawn = true; }
      const d = Math.hypot(c.pos.x - M.cam.position.x, c.pos.z - M.cam.position.z);
      s.center.set(c.pos.x, c.pos.y + 1, c.pos.z); s.radius = 3;
      if (d > 420 || !M.gfx.frustum.intersectsSphere(s)) continue;
      const p = [...c.paint, clamp(1 - c.hp / (c.top * 0.6), 0, 1)], on = [c.driver ? 1 : 0, 0, 0, 0];
      if (c.boat) { md.add(c.kind, c.m, p, null, d); continue; }
      const P = this.pools[c.kind], { FA, RA, TW, WY } = c.d;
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
