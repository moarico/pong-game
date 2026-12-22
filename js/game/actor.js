// One combatant, human or bot: movement, falling and gliding, what they carry, reloading, healing.
import { PLAYER as P, WEAPONS, HEALS, AMMO, BUILD, PICK, MATS } from '../config.js';
import { Body } from '../core/anim.js';
import { A } from '../core/assets.js';
import { clamp } from '../core/util.js';

export const gunModel = (it) => { const m = WEAPONS[it.w].model, h = `${m}_h`; return it.tier >= 3 && A.guns[h] ? h : m; };
const DOWNV = Math.sqrt(2 * P.gravity * P.jump);

export class Actor {
  constructor(M, name, outfit, bot) {
    this.M = M; this.name = name; this.outfit = outfit; this.bot = bot; this.type = 'actor';
    this.pos = { x: 0, y: 200, z: 0 }; this.vel = { x: 0, y: 0, z: 0 }; this.yaw = 0; this.pitch = 0;
    this.radius = P.radius; this.height = P.height; this.step = P.step;
    this.k = 1; this.maxHp = this.maxShield = 100; this.mode = 'bus'; this.hp = 100; this.shield = 0; this.alive = true; this.kills = 0; this.dealt = 0; this.chests = 0;
    this.slots = [null, null, null, null, null]; this.cur = -1; this.last = 0;
    this.ammo = { light: 0, medium: 0, heavy: 0, shells: 0, rockets: 0 };
    this.mats = { wood: 0, stone: 0, metal: 0 }; this.mat = 'wood';
    this.building = false; this.sel = 'wall';
    this.I = { mx: 0, mz: 0, jump: false, crouch: false, sprint: false, fire: false, press: false, aim: false };
    this.fireT = 0; this.equipT = 0; this.bloom = 0; this.reloadT = -1; this.healT = -1; this.swing = -1; this.air = 0; this.slideT = 0; this.climb = null; this.flash = 0; this.lastHit = -99; this.lastShot = -99; this.kick = 0; this.stepT = 0; this.act = null; this.ground = false; this.pumpT = 1; this.killer = null;
    this.body = new Body(A.chars[outfit]);
    this.glider = bot ? (Math.random() * 4) | 0 : 0; this.pickSkin = bot ? (Math.random() * 4) | 0 : 0;
  }

  get item() { return this.cur >= 0 ? this.slots[this.cur] : null; }
  get gun() { const i = this.item; return i && i.kind === 'gun' && !this.building ? i : null; }
  get def() { const g = this.gun; return g ? WEAPONS[g.w] : null; }
  get crouched() { return this.I.crouch && this.mode === 'ground' && !this.sprinting; }
  get sprinting() { return this.I.sprint && !this.aiming && this.healT < 0 && Math.hypot(this.I.mx, this.I.mz) > 0.5 && this.mode === 'ground'; }
  get aiming() { return this.I.aim && this.gun && this.mode === 'ground' && this.reloadT < 0 && this.equipT <= 0.12; }
  eyeY() { return this.pos.y + (this.mode === 'car' ? 1.45 : (this.crouched || this.slideT > 0 ? P.crouchEye : P.eye) * this.k); }
  chest() { return { x: this.pos.x, y: this.pos.y + (this.crouched ? 0.8 : 1.15) * this.k, z: this.pos.z }; }

  select(i, quiet) {
    if (i === this.cur && !this.building) return;
    if (i >= 0 && !this.slots[i]) return;
    if (this.cur >= 0) this.last = this.cur;
    this.cur = i; this.building = false; this.reloadT = -1; this.healT = -1; this.equipT = 0.34; this.bloom = 0; this.act = null;
    if (!quiet && this === this.M.me) this.M.app.audio.play('equip', null, 0.4);
  }

  // puts something in the bag; returns what had to be dropped, or false if there was no room
  give(it) {
    if (it.kind === 'ammo') { this.ammo[it.id] = Math.min(AMMO[it.id].cap, this.ammo[it.id] + it.n); return null; }
    if (it.kind === 'mat') { this.mats[it.id] = Math.min(BUILD.cap, this.mats[it.id] + it.n); return null; }
    if (it.kind === 'heal') for (const s of this.slots) if (s && s.kind === 'heal' && s.id === it.id && s.n < HEALS[it.id].stack) { const n = Math.min(it.n, HEALS[it.id].stack - s.n); s.n += n; it.n -= n; if (!it.n) return null; }
    let i = this.slots.findIndex((s) => !s);
    if (i >= 0) { this.slots[i] = it; if (this.cur < 0 && !this.building && it.kind === 'gun' && this.swing < 0) this.select(i, true); return null; }
    i = this.cur < 0 ? this.last : this.cur;
    const old = this.slots[i];
    this.slots[i] = it; this.reloadT = this.healT = -1; this.equipT = 0.3;
    return old;
  }

  startReload() {
    const g = this.gun;
    if (!g || this.reloadT >= 0 || this.equipT > 0.1) return;
    const d = WEAPONS[g.w];
    if (g.ammo >= d.mag || !this.ammo[d.ammo]) return;
    this.reloadT = 0;
    this.sound(d.shell ? 'shell' : 'magout', 0.6);
  }

  sound(n, v = 1, r = 1) { this.M.app.audio.play(n, this === this.M.me ? null : this.pos, v, r); }

  startHeal() {
    const s = this.item;
    if (!s || s.kind !== 'heal' || this.healT >= 0 || this.equipT > 0) return false;
    const h = HEALS[s.id];
    if (h.hp ? this.hp >= h.cap : this.shield >= h.cap) { if (this === this.M.me) this.M.hud.note(h.hp ? 'Health is already full' : 'Shield is already full'); return false; }
    this.healT = 0;
    this.sound(h.hp ? 'bandage' : 'drink', 0.7);
    return true;
  }

  update(dt) {
    if (!this.alive) return;
    const I = this.I;
    this.fireT -= dt; this.equipT -= dt; this.flash = Math.max(0, this.flash - dt * 5); this.pumpT += dt * 2.4;
    this.bloom = Math.max(0, this.bloom - dt * (this.def ? this.def.bloomMax * 2.4 : 5));
    if (this.mode === 'bus') return;
    if (this.mode === 'car') { this.M.cars.ride(this, dt); return; }
    if (this.mode === 'dive' || this.mode === 'glide') { this.sky(dt); return; }
    this.walk(dt);
    this.hands(dt);
    void I;
  }

  hands(dt) {
    const I = this.I, M = this.M;
    let g = this.gun;
    if (this.reloadT >= 0) {
      const d = this.def;
      if (!d) this.reloadT = -1;
      else {
        const was = this.reloadT;
        this.reloadT += dt / (d.reload * (d.shell ? 1 : 1 - g.tier * 0.04));
        if (!d.shell && was < 0.62 && this.reloadT >= 0.62) this.sound('magin', 0.6);
        if (!d.shell && was < 0.9 && this.reloadT >= 0.9 && !d.one) this.sound('bolt', 0.45);
        if (this.reloadT >= 1) {
          const n = d.shell ? 1 : Math.min(d.mag - g.ammo, this.ammo[d.ammo]);
          g.ammo += n; this.ammo[d.ammo] -= n;
          this.reloadT = -1;
          if (d.shell && g.ammo < d.mag && this.ammo[d.ammo] > 0 && !I.fire) this.startReload(); else if (d.shell) { this.sound('pump', 0.6); this.pumpT = 0; }
        }
        if (d.shell && I.press && g.ammo > 0) this.reloadT = -1;
      }
    }
    if (this.healT >= 0) {
      const s = this.item;
      if (!s || s.kind !== 'heal' || I.press2) { this.healT = -1; } else {
        const h = HEALS[s.id];
        this.healT += dt / h.time;
        if (this.healT >= 1) {
          this.healT = -1;
          if (h.hp) this.hp = Math.min(Math.max(this.hp, h.cap), this.hp + h.hp); else this.shield = Math.min(Math.max(this.shield, h.cap), this.shield + h.shield);
          this.sound(h.hp ? 'healed' : 'shielded', 0.7);
          M.fx.burst(this.chest(), 14, { v: 1.4, life: 0.8, size: 0.05, sh: 0, c: h.hp ? [0.6, 4, 0.8] : [0.6, 2, 5], g: -2 });
          if (--s.n <= 0) { this.slots[this.cur] = null; this.select(this.slots.findIndex((q) => q && q.kind === 'gun')); }
        }
      }
    }
    if (this.building) return;
    if (this.item?.kind === 'heal') { if (I.press) this.startHeal(); return; }
    if (this.cur < 0) { // pickaxe
      if (this.swing >= 0) { const w = this.swing; this.swing += dt * PICK.rate; if (w < 0.36 && this.swing >= 0.36) M.melee(this); if (this.swing >= 1) this.swing = -1; } else if (I.fire) { this.swing = 0; this.sound('swing', 0.5); }
      return;
    }
    this.swing = -1;
    const d = this.def;
    g = this.gun;
    if (!d || this.reloadT >= 0) return;
    if (g.ammo <= 0) { if (this.fireT <= 0) { if (this.bot && !this.ammo[d.ammo]) { this.fireT = 0.3; this.brain.swapT = 0; } else if (I.press && !this.ammo[d.ammo]) { this.sound('empty', 0.6); if (this === M.me) M.hud.note('Out of ammo'); } if (this.fireT < -0.18) this.startReload(); } return; }
    if ((d.auto ? I.fire : I.press || (this.bot && I.fire) || (I.fire && this.fireT < -0.02 && d.rate < 2)) && this.fireT <= 0 && this.equipT <= 0) M.fire(this, g, d);
  }

  walk(dt) {
    const I = this.I, W = this.M.world, v = this.vel, p = this.pos, under = this.M.land.heightAt(p.x, p.z);
    if (this.climb) {
      const c = this.climb;
      c.t += dt / 0.34;
      const k = Math.min(1, c.t), up = Math.min(1, k * 1.5), f = Math.max(0, k * 1.5 - 0.5);
      p.y = c.y0 + (c.y1 - c.y0) * up; p.x = c.x0 + (c.x1 - c.x0) * f; p.z = c.z0 + (c.z1 - c.z0) * f; this.M.through(c.x0, c.z0, p);
      if (k >= 1) { this.climb = null; v.y = 0; this.ground = true; }
      return;
    }
    const swim = under < -1.15 && p.y < -0.9;
    this.swim = swim;
    let sp = I.crouch && !I.sprint ? P.crouchSpeed : this.sprinting ? P.sprint : P.run;
    if (this.aiming) sp *= P.aimMul;
    if (this.healT >= 0) sp *= 0.55;
    if (swim) sp = P.swim;
    // slide: crouch while sprinting
    if (this.slideT > 0) { this.slideT -= dt; const k = Math.max(0, 1 - dt * (this.slope(1) > 0.1 ? 0.1 : 1.1)); v.x *= k; v.z *= k; if (!I.slideHeld || Math.hypot(v.x, v.z) < 3.4) this.slideT = 0; } else {
      if (I.slide && this.ground && !swim && Math.hypot(v.x, v.z) > 6) { this.slideT = 1.3; const l = Math.hypot(v.x, v.z); v.x *= 10.2 / l; v.z *= 10.2 / l; this.sound('whoosh', 0.35, 0.8); } else {
        const ac = swim ? 30 : this.ground ? (Math.hypot(v.x, v.z) < 2.5 ? 56 : this.bot ? 27 : 38) : this.bot ? 14 : 18, tx = I.mx * sp, tz = I.mz * sp, dx = tx - v.x, dz = tz - v.z, l = Math.hypot(dx, dz), m = ac * dt;
        if (this.ground || Math.hypot(I.mx, I.mz) > 0.1) { if (l <= m) { v.x = tx; v.z = tz; } else { v.x += (dx / l) * m; v.z += (dz / l) * m; } }
      }
    }
    if (swim) { const t = -1.32; v.y += ((t - p.y) * 9 - v.y * 5) * dt; if (I.jump && p.y > -1.6) { v.y = 6.4; } } else v.y -= P.gravity * dt;
    // launch pads throw you high, then the parachute opens; from any great height a second jump opens it too
    if (!this.bot && !swim) {
      const L = this.ground && v.y <= 0.1 && this.M.marksL.launch(this);
      if (L) { v.y = 41; v.x *= 1.3; v.z *= 1.3; this.ground = false; this.flung = true; this.slideT = 0; this.sound('whoosh', 1, 0.8); this.sound('boost', 0.6); this.M.fx.burst({ x: L.x, y: L.y + 0.4, z: L.z }, 26, { v: 9, life: 0.7, size: 0.12, sh: 0, c: [0.5, 2.6, 4.5], g: 0, drag: 2 }); }
      if (!this.ground && !L && (this.flung ? v.y < 5 : (I.jump && this.air > 0.3 && v.y < 2) || (p.y > 70 && v.y < -9 && p.y - W.groundAt(p.x, p.z, p.y + 0.5, 0.3) > 30)) && p.y - W.groundAt(p.x, p.z, p.y + 0.5, 0.3) > 10) { this.mode = 'glide'; this.folded = false; this.flung = false; this.sound('glider', 0.7); return; }
    }
    if (I.jump && (this.ground || (!this.bot && this.air < 0.11 && v.y <= 0)) && !swim) { v.y = DOWNV; this.ground = false; this.slideT = 0; this.sound('jump', 0.25); if (this.healT >= 0 && !this.bot) this.healT = -1; }
    this.height = I.crouch || this.slideT > 0 ? P.crouch : P.height;
    if (this.height > P.crouch && p.y - under > 0.3 && W.ceilingAt(p.x, p.z, p.y + 1, 0.3) - p.y < P.height) this.height = P.crouch; // ducking under a window frame
    const vy = v.y, X = p.x, Z = p.z, r = W.moveBody(this, v.x * dt, v.y * dt, v.z * dt, this.ground && v.y <= 0, this.M.ignoreCar);
    if (r.hitWall && dt > 0) { const w = Math.hypot(v.x, v.z), nx = (p.x - X) / dt, nz = (p.z - Z) / dt, l = Math.hypot(nx, nz), k = l > w ? w / l : 1; v.x = nx * k; v.z = nz * k; } // pushing against a wall is standing still; being squeezed out of one never adds speed
    this.M.through(X, Z, p);
    if (r.hitCeiling && v.y > 0) v.y = 0;
    // pull up onto ledges
    if (r.hitWall && Math.hypot(I.mx, I.mz) > 0.4 && (!this.ground || I.jump || I.sprint) && !swim) {
      const l = Math.hypot(I.mx, I.mz), dx = I.mx / l, dz = I.mz / l;
      // the way over must be open: no pulling yourself onto a table behind a wall
      const solid = (h) => { for (const q of [-0.22, 0, 0.22]) if (W.raycast(p.x - dz * q, h, p.z + dx * q, dx, 0, dz, 0.95, this.M.ignoreCar)) return true; return false; };
      for (const reach of [0.8, 0.5]) { // the far side first, then the sill itself
        const x = p.x + dx * reach, z = p.z + dz * reach, g = W.groundAt(x, z, p.y + (this.ground ? 1.5 : 1.75), 0.12);
        if (g - p.y <= P.step || solid(g + 0.35) || solid(g + 1) || W.ceilingAt(x, z, g + 0.1, 0.2) - g <= 1.35 || W.ceilingAt(p.x, p.z, p.y + 1.7, 0.2) <= g + 1.7) continue;
        this.climb = { t: 0, x0: p.x, y0: p.y, z0: p.z, x1: x, y1: g, z1: z }; this.act = { n: 'ClimbUp_1m', t: 0, T: 0.34, s: 1.9 }; v.y = 0; return;
      }
    }
    if (r.onGround) {
      if (!this.ground && vy < -6) {
        this.sound('land', Math.min(1, -vy / 22) * 0.6);
        if (-vy > P.hurtSpeed && !swim && under > -1) this.M.hurt(this, Math.round((-vy - P.hurtSpeed) * P.hurtPer), { fall: true });
        const hard = -vy > P.hurtSpeed - 3 && !swim; this.act = hard ? { n: 'Roll', t: 0, T: 0.62, s: 1.5, full: 1 } : { n: 'Jump_Land', t: 0, T: 0.22, s: 1.4 };
        if (this === this.M.me) { this.M.camS.dip = Math.min(1, -vy / 24); if (hard) this.M.shake(0.35); }
      }
      this.ground = true; this.air = 0; this.flung = false; v.y = Math.max(v.y, -2);
    } else { this.ground = false; this.air += dt; }
    const s = Math.hypot(v.x, v.z);
    if (this.ground && s > 1.5 && this.slideT <= 0) {
      // the animation says when a foot comes down; bodies too far away to be posed count metres instead
      this.stepT += dt * s;
      if (this.body.steps !== this.seenStep || this.stepT > 2.6) { this.seenStep = this.body.steps; this.stepT = 0; if (!this.crouched || this === this.M.me) this.M.footstep(this); }
    }
    if (swim) { this.stepT += dt * s; if (this.stepT > 3) { this.stepT = 0; this.sound('st_water', 0.5); } }
    if (p.y < -30) p.y = 5;
  }

  slope() { const n = this.M.land.normalAt(this.pos.x, this.pos.z), l = Math.hypot(this.vel.x, this.vel.z) || 1; return (n.x * this.vel.x + n.z * this.vel.z) / l; }

  sky(dt) {
    const I = this.I, v = this.vel, p = this.pos, W = this.M.world, g = W.groundAt(p.x, p.z, p.y + 0.5, 0.3), h = p.y - Math.max(g, 0);
    if (I.jump) {
      if (this.mode === 'glide') { this.mode = 'dive'; this.folded = true; this.sound('whoosh', 0.5); } else if (h > 9) { this.mode = 'glide'; this.folded = false; this.sound('glider', 0.7); }
    }
    if (this.mode === 'dive' && (h < (this.folded ? 24 : P.autoGlide))) { this.mode = 'glide'; this.folded = false; this.sound('glider', 0.7); }
    const gl = this.mode === 'glide', sp = gl ? P.glideSide : P.fallSide, down = gl ? P.glideDown : I.mz || I.mx ? P.fallDown * 0.86 : P.fallDown + clamp(-this.pitch - 0.6, 0, 1) * (P.diveDown - P.fallDown) * 1.4, k = 1 - Math.exp(-dt * (gl ? 2.2 : 1.6));
    v.x += (I.mx * sp - v.x) * k; v.z += (I.mz * sp - v.z) * k; v.y += (-down - v.y) * (1 - Math.exp(-dt * (gl ? 4 : 0.9)));
    const r = W.moveBody(this, v.x * dt, v.y * dt, v.z * dt, false);
    if (r.onGround || (p.y < -0.9 && this.M.land.heightAt(p.x, p.z) < -1)) { this.mode = 'ground'; this.ground = r.onGround; v.y = 0; this.sound('land', 0.4); this.landT = this.M.time; if (this === this.M.me) this.M.onLand(); }
  }

  // hands the animator what it needs
  look(dt) {
    const g = this.gun, info = g ? A.gunInfo[gunModel(g)] : null, s = (this._s ||= {}), a = this.act;
    if (a) { a.t += dt; if (a.t > a.T) this.act = null; }
    const d = g ? WEAPONS[g.w] : null;
    s.mode = !this.alive ? 'dead' : this.mode === 'ground' ? (this.swim ? 'swim' : this.ground || this.climb || this.air < 0.12 ? 'ground' : 'air') : this.mode;
    if (this.emote > 0 && this.alive && this.mode === 'ground') { s.mode = 'dance'; this.emote -= dt; }
    s.vx = this.vel.x; s.vz = this.vel.z; s.yaw = this.yaw; s.pitch = this.pitch; s.crouch = this.crouched; s.aim = this.aiming; s.carry = !this.bot; s.ready = this.M.time - this.lastShot < (this.bot ? 1.6 : 0.7) || !!this.foe; s.sprint = this.sprinting; s.slide = this.slideT > 0;
    s.gun = info ? { fore: info.fore, mag: info.mag, stock: info.stock, one: d.model === 'pistol', shoulder: d.model === 'rocket' } : null;
    s.item = !g && !this.building && this.mode === 'ground' && !this.swim && (this.cur < 0 || this.item) ? 1 : 0;
    s.reload = this.reloadT >= 0 ? this.reloadT : -1; s.pump = d?.shell && this.pumpT < 1 ? this.pumpT : 0;
    // banking in the air: into the turn while falling, a pendulum under the canopy
    { const lat = this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw), fw = -this.vel.x * Math.sin(this.yaw) - this.vel.z * Math.cos(this.yaw), k = Math.min(1, dt * 4), air = this.mode === 'glide' || this.mode === 'dive'; this.bank = (this.bank || 0) + ((air ? clamp(lat / 14, -1, 1) : 0) - (this.bank || 0)) * k; this.surge = (this.surge || 0) + ((air ? clamp(fw / 14, -1, 1) : 0) - (this.surge || 0)) * k; this.dart = (this.dart || 0) + ((this.mode === 'dive' ? clamp((-this.pitch - 0.45) * 2.2, 0, 1) : 0) - (this.dart || 0)) * k; this.chuteT = this.mode === 'glide' ? (this.chuteT || 0) + dt : 0; s.bank = this.bank; s.dart = this.dart; }
    // which way the ground tilts under the feet, seen from the body
    { let gx = 0, gz = 0; const L = this.M.land, p = this.pos; if (s.mode === 'ground' && Math.abs(p.y - L.heightAt(p.x, p.z)) < 0.2) { const n = L.normalAt(p.x, p.z), a = -n.x / n.y, b = -n.z / n.y, c = Math.cos(this.yaw), q = Math.sin(this.yaw); gz = -a * q - b * c; gx = -a * c + b * q; } const k = Math.min(1, dt * 10); s.gx = (s.gx || 0) + (gx - (s.gx || 0)) * k; s.gz = (s.gz || 0) + (gz - (s.gz || 0)) * k; }
    s.seat = this.car?.pose; s.steer = this.car?.steer || 0;
    s.act = null; s.upper = s.full = false;
    if (!this.alive) s.actT = this.deadT;
    else if (a) { s.full = !!a.full; s.act = a.n; s.actT = a.t * (a.s || 1); s.upper = a.upper; } else if (this.swing >= 0) { s.act = 'Sword_Attack'; s.actT = 0.12 + this.swing * 0.95; s.upper = true; } else if (this.healT >= 0) { s.act = 'Consume'; s.actT = 0.35 + Math.sin(this.healT * 9) * 0.2; s.upper = true; }
    this.body.pose(s, dt);
  }
}
export { MATS };
