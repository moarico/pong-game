// Bot brains: land, loot, move with the storm, fight with human-like reactions, build cover and heal.
import { PLAYER, WEAPONS, HEALS, TILE as T, LVL as L } from '../config.js';
import { clamp, wrapAngle, angleTo } from '../core/util.js';
import { SKY } from '../world/aura.js';

const SKILL = [ // easy, normal, hard: reaction time, aim error (degrees), tracking speed, how often they build
  { react: 0.85, err: 4.6, track: 5, build: 0.25, pause: 0.75 }, { react: 0.55, err: 3.0, track: 7.5, build: 0.5, pause: 0.5 }, { react: 0.34, err: 1.9, track: 11, build: 0.75, pause: 0.3 },
];

export class Brain {
  constructor(a, M, dest) {
    this.a = a; this.M = M; this.dest = dest; this.k = SKILL[M.diff]; this.skill = 0.65 + Math.random() * 0.7;
    this.think = Math.random() * 0.3; this.path = null; this.pi = 0; this.goal = null; this.seen = 0; this.err = { x: 0, y: 0, t: 0 }; this.stuck = 0; this.strafe = 1; this.strafeT = 0; this.foe = null; this.lost = 0; this.wait = 0; this.jumpAt = Math.random(); this.bad = new Set(); this.last = { x: 0, z: 0 };
  }

  // ---------- each frame ----------
  update(dt) {
    const a = this.a, I = a.I, M = this.M;
    I.jump = I.press = I.slide = false; I.fire = false; I.aim = false; I.sprint = true; I.crouch = false; I.mx = I.mz = 0; I.slideHeld = true;
    if (a.mode === 'bus') return;
    if (a.mode === 'dive' || a.mode === 'glide') { this.steer(this.dest.x, this.dest.z, 1); a.yaw = angleTo(a.pos.x, a.pos.z, this.dest.x, this.dest.z); if (Math.hypot(this.dest.x - a.pos.x, this.dest.z - a.pos.z) < 3) { I.mx = I.mz = 0; } return; }
    this.think -= dt;
    if (this.think <= 0) { this.think = 0.16 + Math.random() * 0.12; this.decide(); }
    if (this.foe && this.foe.alive) { a.foe = this.foe; this.fight(dt); } else { a.foe = null; this.travel(dt); }
    void M;
  }

  decide() {
    const a = this.a, M = this.M;
    this.look();
    if (this.foe) { // without a gun, run for one rather than brawl
      if (a.slots.some((s) => s && s.kind === 'gun')) return;
      const f = this.foe, d = Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z);
      if (d < 3.5 && !f.gun) return;
      this.foe = null;
    }
    const out = M.storm.outside(a.pos.x, a.pos.z), need = M.storm.needMove(a.pos.x, a.pos.z);
    // patch up when it is quiet
    if (!out && M.time - a.lastHit > 3 && (a.hp < 80 || a.shield < 50) && a.healT < 0) { const i = a.slots.findIndex((s) => s && s.kind === 'heal' && (HEALS[s.id].hp ? a.hp < HEALS[s.id].cap - 8 : a.shield < HEALS[s.id].cap)); if (i >= 0) { a.select(i); this.heal = true; a.startHeal(); return; } }
    if (a.healT >= 0 || (this.heal && a.item?.kind === 'heal')) { if (a.healT < 0) { if (a.equipT <= 0 && !a.startHeal()) this.heal = false; } return; }
    this.heal = false;
    const g = a.gun;
    if (!g) this.best(20); else if (g.ammo < WEAPONS[g.w].mag * 0.5 && a.reloadT < 0) a.startReload();
    if (need) { if (!this.goal || this.goal.kind !== 'zone') this.set({ kind: 'zone', ...M.storm.safeSpot() }); return; }
    if (this.goal && !this.arrived()) return;
    this.next();
  }

  arrived() {
    const g = this.goal, a = this.a, M = this.M, d = Math.hypot(g.x - a.pos.x, g.z - a.pos.z);
    if (g.box) { if (g.box.opened) return true; if (d < 1.9 && Math.abs(g.y - a.pos.y) < 1.8) { this.wait += 0.2; if (this.wait > 0.5) { M.loot.openBox(g.box, a); this.wait = 0; this.think = 0.7; return true; } } return false; }
    if (g.item) { if (!M.loot.items.includes(g.item)) return true; if (d < 1.7 && Math.abs(g.y - a.pos.y) < 1.8) { this.grab(g.item); return true; } return false; }
    return d < 4;
  }

  grab(o) {
    const a = this.a, it = o.it, M = this.M;
    if (it.kind === 'gun') { // swap out the weakest when full
      if (!a.slots.includes(null)) { let w = 0, s = 99; a.slots.forEach((q, i) => { const v = this.worth(q); if (v < s) { s = v; w = i; } }); if (this.worth(it) <= s) return; a.cur = w; }
    } else if (it.kind === 'heal' && !a.slots.includes(null) && !a.slots.some((s) => s?.kind === 'heal' && s.id === it.id)) return;
    M.loot.take(o, a);
  }

  worth(s) { return !s ? -1 : s.kind === 'heal' ? 3.2 : ({ ar: 5.01, shotgun: 4.6, smg: 4, lmg: 4, sniper: 3.4, rocket: 3.4, pistol: 2 }[s.w] + s.tier) - (this.a.slots.filter((q) => q && q !== s && q.w === s.w).length ? 2.5 : 0); }

  next() {
    { const a = this.a, p = a.pos; if (a.mode === 'ground' && p.y > SKY.y - 3 && Math.hypot(p.x - SKY.x, p.z - SKY.z) < 32) { const q = Math.random() * 6.28; this.dest = { x: SKY.x + Math.cos(q) * 85, z: SKY.z + Math.sin(q) * 85 }; p.y += 12; a.vel.y = 6; a.ground = false; a.mode = 'glide'; a.folded = false; a.yaw = angleTo(p.x, p.z, this.dest.x, this.dest.z); return; } } // came down on Skyhold: glide off again
    const a = this.a, M = this.M, guns = a.slots.filter((s) => s && s.kind === 'gun').length, full = guns >= 2 && !a.slots.includes(null);
    this.wait = 0;
    let b = null, bd = guns ? (full ? 26 : 55) : 90;
    const see = (o, y, extra, x) => { if (this.bad.has(o)) return; const d = Math.hypot(o.x - a.pos.x, o.z - a.pos.z) + Math.abs(y - a.pos.y) * 2.2 + extra; if (d < bd && !M.storm.outsideNext(o.x, o.z)) { bd = d; b = { ...x, x: o.x, y, z: o.z }; } };
    for (const o of M.loot.items) { if (!o.rest) continue; const k = o.it.kind; if (k === 'gun') { if (full || (guns && this.worth(o.it) < 4)) continue; see(o, o.y, 0, { item: o }); } else if (k === 'heal' && a.slots.includes(null)) see(o, o.y, 6, { item: o }); }
    for (const o of M.loot.boxes) if (!o.opened && !o.fall) see(o, o.y, o.kind === 'chest' ? -4 : 8, { box: o });
    if (b) { this.set(b); return; }
    const p = M.storm.next, r = Math.max(8, Math.min(p.r * 0.75, 140)), an = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r;
    let x = p.x + Math.cos(an) * q, z = p.z + Math.sin(an) * q;
    const d = Math.hypot(x - a.pos.x, z - a.pos.z);
    if (d > 110) { x = a.pos.x + ((x - a.pos.x) * 110) / d; z = a.pos.z + ((z - a.pos.z) * 110) / d; }
    this.set({ x, z, y: M.land.heightAt(x, z), kind: 'roam' });
  }

  set(g) { g.y ??= this.M.land.heightAt(g.x, g.z); this.goal = g; this.path = null; this.gt = 0; }

  // ---------- seeing ----------
  look() {
    const a = this.a, M = this.M, e = { x: a.pos.x, y: a.eyeY(), z: a.pos.z };
    if (this.foe) {
      const f = this.foe, d = Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z);
      if (!f.alive || d > 190) { this.foe = null; return; }
      const c = f.chest(), v = M.world.los(e.x, e.y, e.z, c.x, c.y + 0.35, c.z, M.seeThrough) || M.world.los(e.x, e.y, e.z, c.x, c.y - 0.4, c.z, M.seeThrough);
      if (v) { this.lost = 0; this.vis = true; this.at = { x: f.pos.x, y: f.pos.y, z: f.pos.z }; } else { this.vis = false; this.lost += 0.22; if (this.lost > 4.5) { this.foe = null; this.set({ ...this.at, kind: 'hunt' }); this.at = null; } }
      return;
    }
    let b = null, bs = 1e9;
    const armed = a.slots.some((s) => s && s.kind === 'gun');
    for (const o of M.actors) {
      if (o === a || !o.alive || o.mode === 'bus' || o.mode === 'dive') continue;
      const dx = o.pos.x - a.pos.x, dz = o.pos.z - a.pos.z, d = Math.hypot(dx, dz);
      if (d > (armed ? 130 : 3)) continue;
      const rel = Math.abs(wrapAngle(angleTo(a.pos.x, a.pos.z, o.pos.x, o.pos.z) - a.yaw)), loud = M.time - o.lastShot < 1.2 ? 80 : o.sprinting ? 12 : 5, mad = a.hitBy === o && M.time - a.lastHit < 4;
      if (!mad && d > loud && (rel > 1.05 || d > (o.crouched ? 45 : 95) * this.skill * (o.bot ? 0.6 : 1))) continue;
      if (!mad && (o.mode === 'glide' ? a.boss || o.landT === undefined : a.boss && M.time - (o.landT ?? -99) < 3)) continue; // nobody is shot out of the sky on the way in, and bosses let you find your feet
      if (o.boss && !mad && (d > 14 || !armed)) continue; if (a.boss && d > 62) continue;
      const s = d - (mad ? 60 : 0) + (o === M.me && M.hunters() >= (M.diff + 2) ? 200 : 0);
      if (s < bs) { bs = s; b = o; }
    }
    if (!b || bs > 150) return;
    const c = b.chest();
    if (!M.world.los(e.x, e.y, e.z, c.x, c.y + 0.35, c.z, M.seeThrough)) return;
    this.foe = b; this.seen = M.time; this.lost = 0; this.vis = true; this.at = { ...b.pos }; this.react = (this.k.react * (0.7 + Math.random() * 0.7)) / this.skill; this.burst = 0;
  }

  best(d) {
    const a = this.a;
    let b = -1, s = 0;
    a.slots.forEach((q, i) => { if (!q || q.kind !== 'gun') return; const w = WEAPONS[q.w]; if (!q.ammo && !a.ammo[w.ammo]) return; const v = (q.w === 'shotgun' ? (d < 9 ? 9 : d < 16 ? 4 : 0.5) : q.w === 'smg' ? (d < 22 ? 7.5 : 3.5) : q.w === 'ar' ? 7 : q.w === 'lmg' ? 6.4 : q.w === 'sniper' ? (d > 55 ? 8 : 1.5) : q.w === 'rocket' ? (d > 14 && d < 70 ? 5.5 : 0) : 4.5) + q.tier * 0.5 - (q.ammo ? 0 : 3) + (i === a.cur ? 1 : 0); if (v > s) { s = v; b = i; } });
    if (b !== a.cur || a.building) a.select(b);
    return b >= 0;
  }

  // ---------- fighting ----------
  fight(dt) {
    const a = this.a, I = a.I, M = this.M, f = this.foe, k = this.k, c = f.chest(), dx = c.x - a.pos.x, dz = c.z - a.pos.z, d = Math.hypot(dx, dz), t = M.time - this.seen;
    a.building = false;
    if ((this.swapT = (this.swapT || 0) - dt) < 0) { this.swapT = 0.8; this.armed = this.best(d); }
    const g = a.gun, w = g && WEAPONS[g.w];
    // aim: chase the target with a wandering error that shrinks the longer it stays in view
    this.err.t -= dt;
    if (this.err.t <= 0) { this.err.t = 0.25 + Math.random() * 0.3; const e = ((k.err / this.skill) * (0.55 + 1.1 / (1 + t * 0.7)) * (1 + Math.hypot(f.vel.x, f.vel.z) * 0.05) * Math.PI) / 180; this.err.x = (Math.random() + Math.random() - 1) * e * 1.5; this.err.y = (Math.random() + Math.random() - 1) * e; }
    const lead = w?.speed ? d / w.speed : 0, tx = c.x + f.vel.x * lead, tz = c.z + f.vel.z * lead, ty = c.y + (this.skill > 1.1 ? 0.3 : 0.1) + (w?.drop ? 0.5 * w.drop * lead * lead : 0) - (w?.splash ? 0.9 : 0), wy = angleTo(a.pos.x, a.pos.z, tx, tz) + this.err.x, wp = Math.atan2(ty - a.eyeY(), d) + this.err.y, q = Math.min(1, dt * k.track);
    a.yaw = wrapAngle(a.yaw + wrapAngle(wy - a.yaw) * q); a.pitch += (wp - a.pitch) * q;
    const on = Math.abs(wrapAngle(wy - a.yaw)) < 0.06;
    this.strafeT -= dt;
    if (this.strafeT < 0) { this.strafeT = 0.5 + Math.random() * 1.1; this.strafe = Math.random() < 0.5 ? -1 : 1; if (Math.random() < 0.3 && d < 22 && a.ground) I.jump = true; }
    const want = !this.armed ? 0 : g?.w === 'shotgun' ? 5 : g?.w === 'smg' ? 11 : g?.w === 'sniper' ? 60 : 24, fx = dx / (d || 1), fz = dz / (d || 1), fwd = this.vis ? (d > want + 5 ? 1 : d < want - 4 ? -0.7 : 0) : 1, s = this.vis ? this.strafe * 0.85 : 0;
    I.sprint = false;
    if (!this.vis || (d > 60 && !w?.scope)) { this.follow(this.at || f.pos, dt); I.sprint = !this.vis; } else { I.mx = fx * fwd - fz * s; I.mz = fz * fwd + fx * s; const l = Math.hypot(I.mx, I.mz); if (l > 1) { I.mx /= l; I.mz /= l; } }
    if (!this.armed) { if (d < 2.2 && this.vis) I.fire = true; else if (this.vis) { I.mx = fx; I.mz = fz; I.sprint = true; } if (a.cur >= 0) a.select(-1); return; }
    if (a.reloadT >= 0 || !g) return;
    if (this.vis && t > this.react && on) {
      I.aim = d > 14;
      this.burst -= dt;
      if (this.burst <= 0) { I.fire = I.press = true; if (this.burst < -(0.35 + Math.random() * 0.8) && w.auto) this.burst = k.pause * (0.5 + Math.random()); }
    }
    // cover when hurt
    if (M.time - a.lastHit < 0.4 && this.vis && (this.coverT || 0) < M.time && d > 7) { this.coverT = M.time + 3.5; if (Math.random() < k.build && a.mats.wood + a.mats.stone + a.mats.metal >= 20) { M.placeAt(a, 'wall', a.yaw, 0); if (Math.random() < 0.6) M.placeAt(a, 'ramp', a.yaw, 0); } }
  }

  // ---------- travelling ----------
  steer(x, z, k = 1) { const a = this.a, dx = x - a.pos.x, dz = z - a.pos.z, l = Math.hypot(dx, dz) || 1; a.I.mx = (dx / l) * k; a.I.mz = (dz / l) * k; return l; }

  travel(dt) {
    const a = this.a, I = a.I;
    if (a.healT >= 0 || this.heal) { I.sprint = false; if (this.M.time - a.lastHit < 1) this.heal = false; return; }
    const g = this.goal;
    if (!g) return;
    this.gt += dt;
    if (this.gt > 26) { if (g.box) this.bad.add(g.box); if (g.item) this.bad.add(g.item); this.goal = null; return; }
    if (this.wait > 0 && g.box) { a.yaw = wrapAngle(a.yaw + wrapAngle(angleTo(a.pos.x, a.pos.z, g.x, g.z) - a.yaw) * Math.min(1, dt * 8)); return; }
    this.follow(g, dt);
    if (I.mx || I.mz) a.yaw = wrapAngle(a.yaw + wrapAngle(Math.atan2(-I.mx, -I.mz) - a.yaw) * Math.min(1, dt * 7));
    a.pitch *= 1 - Math.min(1, dt * 4);
    if (a.cur < 0 && !this.digging && a.slots[0]) this.best(20);
    // gather a little on the way
    if (this.digging) { this.digging -= dt; I.fire = true; if (a.cur >= 0 || a.building) a.select(-1); if (this.digging <= 0) this.digging = 0; }
  }

  follow(g, dt) {
    const a = this.a, I = a.I, M = this.M, d = Math.hypot(g.x - a.pos.x, g.z - a.pos.z);
    if ((!this.path || this.pi >= this.path.length) && (this.pathT || 0) < M.time && (d > 1.6 || Math.abs(g.y - a.pos.y) > 1.8)) {
      if (M.pathBudget-- > 0) { this.pathT = M.time + 0.9; const p = M.nav.path(a.pos, g); this.path = p.pts; this.pi = 0; this.reach = p.done; }
    }
    const P = this.path;
    let t = g;
    if (P && this.pi < P.length) {
      t = P[this.pi];
      while (this.pi < P.length && Math.hypot(P[this.pi].x - a.pos.x, P[this.pi].z - a.pos.z) < (P[this.pi].door ? 0.75 : 1.3) && Math.abs(P[this.pi].y - a.pos.y) < 2.4) this.pi++;
      t = this.pi < P.length ? P[this.pi] : this.reach ? g : t;
    }
    const l = this.steer(t.x, t.z);
    if (l < 0.4 && t === g) I.mx = I.mz = 0;
    // stuck: hop, sidestep, then dig through whatever is in the way
    this.st = (this.st || 0) + dt;
    if (this.st > 0.35) { const m = Math.hypot(a.pos.x - this.last.x, a.pos.z - this.last.z); this.last = { x: a.pos.x, z: a.pos.z }; this.st = 0; if (m < 0.45 && (I.mx || I.mz) && !a.climb) this.stuck++; else this.stuck = Math.max(0, this.stuck - 1); }
    if (this.stuck >= 1 && a.ground) { if (this.stuck < 4) I.jump = Math.random() < 0.2; if (this.stuck >= 2 && this.stuck < 6) { const s = this.stuck % 2 ? 1 : -1, x = I.mx; I.mx = x * 0.3 - I.mz * s; I.mz = I.mz * 0.3 + x * s; } if (this.stuck >= 5) { this.digging = 1.6; this.path = null; } if (this.stuck > 12) { this.stuck = 0; if (g.box) this.bad.add(g.box); if (g.item) this.bad.add(g.item); this.goal = null; } }
    if (M.storm.outside(a.pos.x, a.pos.z)) I.sprint = true;
  }
}
void PLAYER; void clamp; void T; void L;
