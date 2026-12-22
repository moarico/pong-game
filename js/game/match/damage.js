// Hurting players, and breaking glass, props, buildings and builds.
import { BOT_DAMAGE, WEAPONS, TILE as T, LVL as L } from '../../config.js';
import { WX, WZ, HOLES, FLOOR } from '../../world/kit.js';
import { clamp } from '../../core/util.js';

const DUST = { wood: [0.62, 0.42, 0.24], stone: [0.62, 0.60, 0.56], metal: [0.5, 0.55, 0.6] };

export const Damage = {
  hurt(a, dmg, o = {}) {
    if (!a.alive || this.over) return 0;
    if (o.by && o.by.bot && a === this.me) dmg *= BOT_DAMAGE[this.diff]; else if (o.by?.bot && a.bot) dmg *= a.boss ? 0.12 : 0.42;
    dmg = Math.max(1, Math.round(dmg));
    let sh = 0;
    if (!o.storm && !o.fall) { sh = Math.min(a.shield, dmg); a.shield -= sh; }
    const broke = sh > 0 && a.shield <= 0;
    a.hp -= dmg - sh;
    a.lastHit = this.time; a.flash = 1; a.body.flinch = 1;
    if (o.by && o.by !== a) { a.hitBy = o.by; o.by.dealt += dmg; if (a.bot && !a.brain.foe && Math.random() < 0.85) { a.brain.foe = o.by; a.brain.seen = this.time; a.brain.react = a.brain.k.react; a.brain.vis = false; a.brain.lost = 0; a.brain.at = { ...o.by.pos }; } }
    if (a === this.me) {
      this.hud.hurt(dmg, o.by && o.by.pos, sh > 0);
      this.app.audio.play(o.storm ? 'stormhit' : sh ? 'hitshield' : 'flesh', null, o.storm ? 0.3 : 0.7);
      this.app.input.rumble(0.5, 0.7, 120);
      if (!o.storm) this.shake(Math.min(0.5, dmg / 90));
      if (this.me.healT >= 0 && !o.storm) this.me.healT = this.me.healT * 1;
    }
    if (o.by === this.me && a !== this.me) {
      this.hud.damage(a, dmg, o.head, sh > 0);
      this.app.audio.play(o.head ? 'hithead' : sh ? 'hitshield' : 'hit', null, 0.6);
      if (broke) this.app.audio.play('shieldbreak', null, 0.8);
      this.stats.hits++; if (o.head) this.stats.heads++;
    }
    if (broke) this.fx.burst(a.chest(), 16, { v: 4, life: 0.5, size: 0.06, sh: 5, c: [0.4, 1.6, 4], spin: 9 });
    if (a.hp <= 0) this.kill(a, o);
    return dmg;
  },

  kill(a, o) {
    a.alive = false; a.hp = 0; a.deadT = 0; a.place = this.alive + 1;
    if (a.car) this.cars.exit(a);
    a.mode = 'ground';
    const by = o.by && o.by !== a ? o.by : null;
    if (by) { by.kills++; a.killer = by; if (by.bot) { by.brain.foe = null; by.shield = Math.min(100, by.shield + 25); } }
    if (a.boss) { a.place = 0; a.slots[0].ammo = WEAPONS[a.boss.w].mag; a.slots[1] = { kind: 'heal', id: 'big', n: 2 }; a.slots[2] = { kind: 'heal', id: 'medkit', n: 1 }; a.ammo = { [WEAPONS[a.boss.w].ammo]: 40 }; this.hud.banner(`${a.name} is defeated`, 'gold'); this.app.audio.play('rare', null, 0.9); this.fx.boom(a.chest(), 3); if (by === this.me) this.addXp(300); }
    this.loot.dropAll(a);
    this.fx.soul(a.pos, by?.gun ? by.gun.tier : 2);
    this.app.audio.play('death', a.pos, 0.9);
    this.hud.feed(by, a, o);
    if (by === this.me) { this.app.audio.play('elim', null, 0.9); this.hud.elim(a); this.addXp(100); this.app.input.rumble(0.8, 0.8, 200); }
    if (a === this.me) { this.app.audio.play('knock', null, 0.8); this.finish(false, by); } else if (!a.boss && this.alive === 1 && this.me.alive) this.finish(true);
  },

  // windows: the first unbroken one a line crosses
  pane(o, v, t, all) {
    let best = t, hit = null; const P = this.pieces;
    for (const [ty, a, b] of [[WX, 'x', 'z'], [WZ, 'z', 'x']]) {
      if (Math.abs(v[a]) < 1e-4) continue;
      const s = v[a] > 0 ? 1 : -1; let n = s > 0 ? Math.floor(o[a] / T) + 1 : Math.ceil(o[a] / T) - 1;
      for (let c = 0; c < 50; c++, n += s) {
        const q = (n * T - o[a]) / v[a]; if (q > (all ? t : best)) break;
        const y = o.y + v.y * q, w = o[b] + v[b] * q, l = Math.floor(y / L), m = Math.floor(w / T), p = ty === WX ? P.get(ty, n, m, l) : P.get(ty, m, n, l);
        if (!p?.pane || p.gone) continue; const u = w - m * T, h = y - l * L; if (!(HOLES[p.v] || []).some((e) => u > e[0] && u < e[1] && h > e[2] && h < e[3])) continue;
        if (all) this.smash(p); else { best = q; hit = p; }
      }
    }
    return hit && best;
  },

  panes(o, v, t) { this.pane(o, v, Math.min(t, 120), true); },

  through(x, z, p) { // someone going through a window takes the glass with them
    const l = Math.floor((p.y + 1.2) / L), i0 = Math.floor(x / T), i1 = Math.floor(p.x / T), k0 = Math.floor(z / T), k1 = Math.floor(p.z / T);
    if (i0 !== i1) this.smash(this.pieces.get(WX, Math.max(i0, i1), k1, l)); if (k0 !== k1) this.smash(this.pieces.get(WZ, i1, Math.max(k0, k1), l));
  },

  smash(p) { if (!p?.pane || p.gone) return; p.bld.smash(p); for (const h of HOLES[p.v]) { const u = (h[0] + h[1]) / 2, c = p.t === WX ? { x: p.i * T, y: p.l * L + (h[2] + h[3]) / 2, z: p.k * T + u } : { x: p.i * T + u, y: p.l * L + (h[2] + h[3]) / 2, z: p.k * T }; this.fx.glass(c, h[1] - h[0], h[3] - h[2], p.t === WX); this.app.audio.play('glass', c, 0.8); } },

  matOf(w) { const o = w?.collider?.owner; return w?.terrain || !o ? 'dirt' : o.type === 'car' ? 'metal' : o.mat || 'wood'; },

  struck(w, a, dmg, fx, vol = 1) {
    const m = this.matOf(w), o = w.collider?.owner;
    if (fx) { this.fx.impact(w, m); this.app.audio.play(m === 'dirt' ? 'id' : m === 'wood' ? 'iw' : m === 'metal' ? 'im' : 'is', w, 0.5 * vol); }
    if (o) this.breakThing(o, dmg, a, w);
  },

  // damage to anything that is not a person
  breakThing(o, dmg, a, at) {
    if (o.type === 'car') { this.cars.hurt(o, dmg * 0.8, a); return; }
    if (o.type === 'box') { if (o.kind === 'supply' || o.opened) return; o.hp -= dmg; if (o.hp <= 0) this.loot.openBox(o, a); return; }
    if (o.type === 'fixed' || o.hp === undefined || o.gone || o.dead) return;
    if (a === this.me) this.hud.target(o);
    if (o.type === 'piece') { this.pieces.hurt(o, dmg, a); return; }
    o.hp -= dmg;
    if (o.hp > 0) return;
    if (o.type === 'tree') { this.nature.fell(o); this.app.audio.play(o.mat === 'wood' ? 'kwood' : 'kstone', o, 1); this.fx.smash({ x: o.x, y: o.y + 1, z: o.z }, o.mat === 'wood' ? [0.3, 0.17, 0.08] : [0.4, 0.38, 0.36], 10, 0.4, 1.5); if (o.mat === 'wood') this.fx.burst({ x: o.x, y: o.y + 5, z: o.z }, 18, { v: 3, life: 1.8, size: 0.14, sh: 5, c: [o.a[0] * o.a[0], o.a[1] * o.a[1], o.a[2] * o.a[2]], g: 2.5, drag: 2, spin: 5 }); } else this.propGone(o);
    void at;
  },

  propGone(o) {
    if (o.gone) return;
    this.towns.hideProp(o);
    const m = o.mat, near = Math.hypot(o.x - this.cam.position.x, o.z - this.cam.position.z) < 80;
    if (!near) return;
    this.app.audio.play(m === 'wood' ? 'kwood' : m === 'metal' ? 'kmetal' : 'kstone', o, 0.6);
    this.fx.smash({ x: o.x, y: o.y + 0.5, z: o.z }, m === 'wood' ? [0.36, 0.2, 0.1] : m === 'metal' ? [0.3, 0.33, 0.37] : [0.5, 0.48, 0.45], 8, 0.35, 0.9);
  },

  pieceGone(p, by, quiet) {
    const x = p.i * T + (p.t === WX ? 0 : 2.5), z = p.k * T + (p.t === WZ ? 0 : 2.5), y = p.l * L + (p.t === FLOOR ? 0 : L / 2), d = Math.hypot(x - this.cam.position.x, z - this.cam.position.z);
    if (p.signs) this.towns.signs.hide(p.signs);
    if (p.own) { const i = this.own.indexOf(p); if (i >= 0) this.own.splice(i, 1); }
    if (p.t === FLOOR && !p.own) for (const o of this.towns.floorGone(p.key)) this.propGone(o);
    if (d > 150) return;
    if (!quiet || d < 30) this.app.audio.play(p.mat === 'wood' ? 'kwood' : p.mat === 'metal' ? 'kmetal' : 'kstone', { x, y, z }, quiet ? 0.35 : 0.9);
    if (p.v === 'win' || p.v === 'wide' || p.v === 'twin' || p.v === 'shop') this.app.audio.play('glass', { x, y, z }, 0.5);
    this.fx.smash({ x, y, z, sx: p.t === WX ? 0.1 : 1, sz: p.t === WZ ? 0.1 : 1 }, DUST[p.mat], quiet ? 5 : 14, 0.75, 4);
  },

  explode(p, r, dmg, build, by, how) {
    this.fx.boom(p, r);
    this.app.audio.play('explode', p, 1);
    const md = Math.hypot(p.x - this.me.pos.x, p.y - this.me.pos.y, p.z - this.me.pos.z);
    if (md < r * 6) { this.shake(clamp(1.1 - md / (r * 6), 0, 1)); this.app.input.rumble(1, 1, 300); }
    for (const a of this.actors) { if (!a.alive || a.mode === 'bus') continue; const c = a.chest(), d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z); if (d > r + 0.6) continue; const cover = d > 1.2 && !this.world.los(p.x, p.y, p.z, c.x, c.y, c.z, this.seeThrough); this.hurt(a, dmg * (1 - (d / (r + 0.6)) * 0.65) * (cover ? 0.35 : 1) * (a === by ? 0.5 : 1), { by, how }); a.vel.x += ((c.x - p.x) / (d || 1)) * 5; a.vel.z += ((c.z - p.z) / (d || 1)) * 5; a.vel.y += 3; }
    const s = new Set();
    this.world.query(p.x - r, p.z - r, p.x + r, p.z + r, (c) => { if (!c.owner || c.miny > p.y + r || c.maxy < p.y - r) return; const dx = clamp(p.x, c.minx, c.maxx) - p.x, dy = clamp(p.y, c.miny, c.maxy) - p.y, dz = clamp(p.z, c.minz, c.maxz) - p.z; if (Math.hypot(dx, dy, dz) < r * 0.8) s.add(c.owner); });
    for (const o of s) this.breakThing(o, build, by);
  },
};
