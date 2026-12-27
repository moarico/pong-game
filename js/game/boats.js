// How jet skis and speedboats ride the water, and where they are moored.
import { wrapAngle, clamp } from '../core/util.js';

// where boats wait: x, z, the way out to sea, which one
export const MOORINGS = [[250, 40, -1.57, 'speedboat'], [252, 128, -1.57, 'jetski'], [246, 14, -1.57, 'jetski'], [-70, 252, Math.PI, 'jetski'], [-30, 254, Math.PI, 'speedboat'], [5, 252, Math.PI, 'jetski'], [-85, -72, 1.57, 'speedboat'], [-100, -50, 0.4, 'jetski'], [-238, -84, 1.57, 'jetski'], [-240, 40, 1.57, 'speedboat'], [60, -270, 0, 'jetski'], [265, -120, -1.57, 'jetski'], [170, 215, -2.6, 'speedboat']];

export const BOATS = { jetski: { z0: -1.65, z1: 1.65, hx: 0.62, H: 0.75, max: 26, accel: 17, turn: 2.3, hp: 500, name: 'jet ski', ex: [[0, 0.1, 1.7]] }, speedboat: { z0: -3.5, z1: 3.5, hx: 1.0, H: 0.8, max: 29, accel: 13, turn: 1.5, hp: 900, name: 'speedboat', ex: [[-0.45, 0.35, 3.3], [0.45, 0.35, 3.3]] } };

export const Boats = {
  // floats a boat at the nearest deep enough water, looking outwards from the spot given
  moor(x, z, yaw, kind) { for (let q = 0; q < 60; q++) { if (this.M.land.heightAt(x, z) < -1.1) return this.add(x, z, yaw, kind); x -= Math.sin(yaw) * 1.5; z -= Math.cos(yaw) * 1.5; } return null; },

  // water height with the same slow swell for every boat
  swell(x, z) { const t = this.M.time; return Math.sin(x * 0.16 + t * 1.3) * 0.07 + Math.sin(z * 0.21 - t * 1.7) * 0.05; },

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
  },
};
