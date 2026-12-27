// Firing guns, where bullets go, and the pickaxe.
import * as THREE from 'three';
import { WEAPONS, TIER_DAMAGE, PICK, BUILD } from '../../config.js';
import { V } from './drawing.js';
import { A } from '../../core/assets.js';
import { lerp, clamp } from '../../core/util.js';

export const Shooting = {
  // ---------- shooting ----------
  aimRay(a) {
    if (a === this.me && !this.over) { const c = this.cam, d = V(); c.getWorldDirection(d); const t0 = Math.max(0, (a.pos.x - c.position.x) * d.x + (a.eyeY() - c.position.y) * d.y + (a.pos.z - c.position.z) * d.z) + 0.25; return { o: c.position.clone().addScaledVector(d, t0), d, t0 }; }
    const c = Math.cos(a.pitch); return { o: new THREE.Vector3(a.pos.x, a.eyeY(), a.pos.z), d: new THREE.Vector3(-Math.sin(a.yaw) * c, Math.sin(a.pitch), -Math.cos(a.yaw) * c) };
  },

  muzzle(a) { // only valid when the body was drawn lately; otherwise a good guess
    const g = a.gun, f = [-Math.sin(a.yaw), -Math.cos(a.yaw)];
    if (g && a.drawn && this.frame - a.drawn < 3) { const I = A.gunInfo[g.tier >= 3 && A.guns[`${WEAPONS[g.w].model}_h`] ? `${WEAPONS[g.w].model}_h` : WEAPONS[g.w].model]; return new THREE.Vector3(0, I.muzzle[1], I.muzzle[0]).applyMatrix4(a.body.held); }
    return new THREE.Vector3(a.pos.x + f[0] * 0.8 - f[1] * 0.2, a.eyeY() - 0.2, a.pos.z + f[1] * 0.8 + f[0] * 0.2);
  },

  spread(a, d) {
    const s = Math.hypot(a.vel.x, a.vel.z);
    let r = a.aiming ? d.aim : d.hip;
    r += (d.move * Math.min(1, s / 6)) * (a.aiming ? 0.35 : 0.8) + (a.ground ? 0 : 1.4) + a.bloom;
    if (a.crouched) r *= 0.75;
    if (a.aiming && s < 0.4 && a.bloom < 0.02 && !d.pellets && d.model !== 'smg') r = 0;
    return r;
  },

  // nearest actor along a ray
  rayActors(o, d, max, skip) {
    let best = null;
    for (const a of this.actors) {
      if (!a.alive || a === skip || a.mode === 'bus') continue;
      const K = a.k, big = skip === this.me ? 1.1 : 1, rh = 0.0324 * K * K * big * big, px = a.pos.x - o.x, pz = a.pos.z - o.z, py = a.pos.y - o.y, tc = px * d.x + (py + 0.9 * K) * d.y + pz * d.z;
      if (tc < -1 || tc > max + 1) continue;
      const low = a.crouched || a.slideT > 0 ? 0.52 : 0, hy = (1.63 - low) * K;
      // head
      const hx = px + (-Math.sin(a.yaw)) * 0.06, hz = pz - Math.cos(a.yaw) * 0.06, th = hx * d.x + (py + hy) * d.y + hz * d.z, ex = hx - d.x * th, ey = py + hy - d.y * th, ez = hz - d.z * th, e2 = ex * ex + ey * ey + ez * ez;
      let t = null, head = false;
      if (e2 < rh && th > 0) { t = th - Math.sqrt(rh - e2); head = true; } else {
        const A2 = d.x * d.x + d.z * d.z, B = px * d.x + pz * d.z, C = px * px + pz * pz - 0.115 * K * K * big * big;
        if (A2 > 1e-6) { const q = B * B - A2 * C; if (q > 0) { const u = Math.max(0, (B - Math.sqrt(q)) / A2), y = d.y * u - py; if (y > 0 && y < (1.52 - low) * K) t = u; } }
      }
      if (t !== null && t > 0 && t < max && (!best || t < best.t)) best = { a, t, head };
    }
    return best;
  },

  fire(a, g, d) {
    const { o, d: dir } = this.aimRay(a), me = a === this.me, mz = this.muzzle(a);
    g.ammo--; a.fireT = 1 / d.rate; a.lastShot = this.time; a.healT = -1; a.pumpT = d.shell ? 0 : 1;
    // the opening shots of an ambush go wide: a warning before the damage
    let wide = 1; if (a.bot && !a.boss && a.brain?.foe === this.me) { if (this.time - (this.threat ?? -99) > 5) this.warned = this.time + 0.45; this.threat = this.time; if (this.time < (this.warned || 0)) wide = 3.5; }
    const sp = this.spread(a, d) * wide * (a.bot ? 1.3 : 1) * Math.PI / 180, dmg = d.dmg * (1 + g.tier * TIER_DAMAGE);
    a.bloom = Math.min(d.bloomMax, a.bloom + d.bloom);
    a.body.recoil = Math.min(1.4, a.body.recoil + (d.pellets || d.scope || d.splash ? 1.2 : 0.42));
    this.app.audio.play(`g_${d.snd}`, me ? null : a.pos, me ? 0.72 : 1);
    this.fx.flash(mz, dir, d.pellets || d.splash ? 1.5 : d.scope ? 1.3 : 1, g.tier, me && a.aiming);
    if (d.shell || d.scope) setTimeout(() => a.alive && this.app.audio.play(d.shell ? 'pump' : 'bolt', me ? null : a.pos, 0.45), 330);
    if (me) {
      const k = a.aiming ? 0.8 : 1;
      this.stats.shots++;
      this.camS.ky += d.kick[0] * k * Math.PI / 180; this.camS.kx += (Math.random() - 0.5) * 2 * d.kick[1] * k * Math.PI / 180;
      this.shake(d.pellets || d.scope || d.splash ? 0.16 : 0.03);
      this.app.input.rumble(d.pellets || d.scope ? 0.9 : 0.25, d.pellets || d.scope ? 0.7 : 0.45, d.pellets || d.scope ? 140 : 45);
    }
    if (d.speed) { // travels: sniper rounds and rockets
      const aim = o.clone().addScaledVector(dir, 200), h = this.world.raycast(o.x, o.y, o.z, dir.x, dir.y, dir.z, 200, (c) => c.owner === a.car), ha = this.rayActors(o, dir, h ? h.t : 200, a);
      if (h || ha) aim.copy(o).addScaledVector(dir, ha ? ha.t : h.t);
      const from = d.splash ? mz.clone().addScaledVector(dir, 0.2) : o.clone(), v = (d.splash ? aim.sub(from).normalize() : dir.clone());
      v.x += (Math.random() - 0.5) * sp * 2; v.y += (Math.random() - 0.5) * sp * 2; v.z += (Math.random() - 0.5) * sp * 2; v.normalize();
      this.shots.push({ a, d, g, dmg, p: from, v: v.multiplyScalar(d.speed), t: 0, from: mz.clone(), w: g.w });
      return;
    }
    const hits = new Map();
    for (let q = 0; q < (d.pellets || 1); q++) {
      const v = dir.clone();
      if (sp > 0) { const an = Math.random() * 6.283, r = Math.tan(sp) * (d.pellets ? Math.sqrt((q + Math.random() * 0.6) / d.pellets) : Math.sqrt(Math.random())), up = Math.abs(v.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = V().crossVectors(v, up).normalize(), y = V().crossVectors(x, v); v.addScaledVector(x, Math.cos(an) * r).addScaledVector(y, Math.sin(an) * r).normalize(); }
      const w = this.world.raycast(o.x, o.y, o.z, v.x, v.y, v.z, d.range, (c) => (a.car && c.owner === a.car) || c.owner?.v === 'rail'), max = w ? w.t : d.range, h = this.rayActors(o, v, max, a), t = h ? h.t : max, e = o.clone().addScaledVector(v, t);
      if (!d.pellets || q % 3 === 0) this.fx.tracer(mz, e, g.tier, a.bot && a.brain?.foe === this.me ? 2 : 1); // whoever shoots at you can be seen doing it
      this.panes(o, v, t);
      const f = d.falloff, k = t <= f[0] ? 1 : t >= f[1] ? f[2] : lerp(1, f[2], (t - f[0]) / (f[1] - f[0]));
      if (h) { const r = hits.get(h.a) || { d: 0, head: false, e }; r.d += (dmg / (d.pellets || 1)) * k * (h.head ? d.head : 1); r.head ||= h.head; hits.set(h.a, r); if (h.a !== this.me) this.fx.hit(e, g.tier, h.head), this.fx.burst(e, d.pellets ? 2 : 5, { v: 2.4, life: 0.35, size: 0.05, sh: h.a.shield > 0 ? 0 : 5, c: h.a.shield > 0 ? [0.5, 2, 5] : [0.9, 0.85, 0.8] }); } else if (w) this.struck(w, a, (d.build / (d.pellets || 1)) * k, q % 3 === 0 || !d.pellets, d.pellets ? 0.35 : 1);
      if (!me && this.me.alive && !h) this.whiz(o, v, t);
    }
    for (const [b, r] of hits) this.hurt(b, r.d, { by: a, head: r.head, how: g.w, d: Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) });
  },

  whiz(o, v, t) { const m = this.me, px = m.pos.x - o.x, py = m.eyeY() - o.y, pz = m.pos.z - o.z, u = px * v.x + py * v.y + pz * v.z; if (u < 6 || u > t) return; const d = Math.hypot(px - v.x * u, py - v.y * u, pz - v.z * u); if (d < 2.2 && this.time - (this.wz || 0) > 0.09) { this.wz = this.time; this.app.audio.play('whiz', { x: o.x + v.x * u, y: o.y + v.y * u, z: o.z + v.z * u }, 0.8); } },

  fly(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], n = 1;
      s.t += dt;
      if (s.d.drop) s.v.y -= s.d.drop * dt;
      const l = s.v.length() * dt, u = s.v.clone().normalize(), w = this.world.raycast(s.p.x, s.p.y, s.p.z, u.x, u.y, u.z, l, (c) => (s.a.car && c.owner === s.a.car) || c.owner?.v === 'rail'), h = this.rayActors(s.p, u, w ? w.t : l, s.a), e = s.p.clone().addScaledVector(u, h ? h.t : w ? w.t : l);
      if (s.d.splash) { this.fx.add({ x: s.p.x, y: s.p.y, z: s.p.z, vx: 0, vy: 0.3, vz: 0, g: 0, drag: 1, life: 0.9, size: 0.13, grow: 0.5, sh: 2, c: [0.75, 0.74, 0.72], a: 0.5 }); this.fx.add({ x: s.p.x, y: s.p.y, z: s.p.z, vx: 0, vy: 0, vz: 0, g: 0, life: 0.07, size: 0.32, sh: 0, c: [7, 3, 0.8], a: 0.9 }); } else this.fx.tracer(s.t <= dt * 1.5 ? s.from : s.p, e, s.g.tier, 2.2);
      s.p.copy(e);
      if (h || w || s.t > 6) {
        this.shots.splice(i, 1);
        if (s.d.splash) this.explode({ x: e.x - u.x * 0.15, y: e.y - u.y * 0.15, z: e.z - u.z * 0.15 }, s.d.splash, s.dmg, s.d.build, s.a, s.w); else if (h) { this.fx.hit(e, s.g.tier, true); this.hurt(h.a, s.dmg * (h.head ? s.d.head : 1), { by: s.a, head: h.head, how: s.w, d: s.from.distanceTo(e) }); this.fx.burst(e, 10, { v: 3, life: 0.4, size: 0.05, sh: 5, c: [0.9, 0.85, 0.8] }); } else if (w) this.struck(w, s.a, s.d.build, true);
      }
      void n;
    }
  },

  melee(a) {
    const { o, d } = this.aimRay(a), me = a === this.me, r = PICK.reach, h = this.rayActors(o, d, r, a);
    if (h) { this.hurt(h.a, PICK.player, { by: a, how: 'pickaxe' }); this.app.audio.play('punch', h.a.pos, 0.8); return; }
    let w = this.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, r, null);
    if (!w) { const y = a.pos.y + 0.8, f = [-Math.sin(a.yaw), -Math.cos(a.yaw)]; w = this.world.raycast(a.pos.x, y, a.pos.z, f[0], 0, f[1], 1.7, null, true); }
    if (!w) return;
    const m = this.matOf(w), t = w.collider?.owner;
    this.fx.impact(w, m, 1.6);
    this.app.audio.play(m === 'wood' ? 'chop' : m === 'metal' ? 'clang' : m === 'dirt' ? 'id' : 'mine', w, 0.7);
    if (me) { this.app.input.rumble(0.35, 0.4, 70); this.shake(0.05); }
    if (!t || t.type === 'box' && t.opened || t.type === 'fixed') return;
    let dmg = PICK.build, crit = false;
    if (me && t.hp !== undefined && !t.own) { // glowing spot: aim at it for double damage and materials
      const s = this.spot;
      if (s && s.o === t && Math.hypot(w.x - s.x, w.y - s.y, w.z - s.z) < 0.42) { crit = true; dmg *= PICK.crit; s.n++; this.app.audio.play('crit', null, 0.6, 1 + Math.min(6, s.n) * 0.07); this.fx.burst(s, 10, { v: 2.5, life: 0.4, size: 0.04, sh: 0, c: [2, 4, 6] }); }
      const n = crit ? s.n : 0, q = 0.75, sx = Math.abs(w.nx) > 0.5 ? 0 : 1, sz = Math.abs(w.nz) > 0.5 ? 0 : 1, sp = { o: t, n, x: w.x + (Math.random() - 0.5) * q * 2 * sx, y: clamp(w.y + (Math.random() - 0.5) * q, a.pos.y + 0.5, a.pos.y + 2), z: w.z + (Math.random() - 0.5) * q * 2 * sz, nx: w.nx, nz: w.nz, t: 3 };
      const c = w.collider; if (c) { sp.x = clamp(sp.x, c.minx + 0.05, c.maxx - 0.05); sp.z = clamp(sp.z, c.minz + 0.05, c.maxz - 0.05); if (!sx) sp.x = w.x; if (!sz) sp.z = w.z; sp.y = clamp(sp.y, c.miny + 0.1, c.maxy - 0.05); }
      this.spot = sp;
    }
    if (t.mat && !t.own && t.type !== 'car' && t.type !== 'box') { const g = Math.round((t.type === 'tree' ? 11 : t.type === 'piece' ? 8 : 6) * (crit ? 1.8 : 1) * (a.bot ? 1.5 : 1)); a.mats[t.mat] = Math.min(BUILD.cap, a.mats[t.mat] + g); if (me) { this.hud.gain(t.mat, g); this.stats.harvested += g; } } else if (t.type === 'car' && !a.bot) { a.mats.metal = Math.min(BUILD.cap, a.mats.metal + 8); this.hud.gain('metal', 8); }
    this.breakThing(t, dmg, a, w);
  },

  // a boss landing from its leap
  slam(b) {
    const p = b.pos;
    this.fx.boom({ x: p.x, y: p.y + 0.2, z: p.z }, 2.4); this.app.audio.play('explode', p, 0.8, 0.7);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283, c = Math.cos(a), s = Math.sin(a); this.fx.add({ x: p.x + c, y: p.y + 0.25, z: p.z + s, vx: c * 11, vy: 0.6, vz: s * 11, g: 0, drag: 2.2, life: 0.9, size: 0.5, grow: 1.6, sh: 2, c: [0.62, 0.54, 0.42], a: 0.55 }); }
    for (const a of this.actors) { if (a === b || !a.alive || a.mode !== 'ground') continue; const dx = a.pos.x - p.x, dz = a.pos.z - p.z, d = Math.hypot(dx, dz); if (d > 6.5 || Math.abs(a.pos.y - p.y) > 2.2) continue; this.hurt(a, 38 * (1 - d / 9), { by: b, how: 'slam' }); a.vel.x += (dx / (d || 1)) * 9; a.vel.z += (dz / (d || 1)) * 9; a.vel.y = 6; a.ground = false; }
    if (Math.hypot(this.me.pos.x - p.x, this.me.pos.z - p.z) < 25) this.shake(0.7);
  },
};
