// One match from the bus to the last one standing: rules, shooting, building, storm and drawing.
import { Intro, START } from './intro.js';
import * as THREE from 'three';
import { MAP, PLAYER, CAMERA, STORM, STORM_START, BUILD, PICK, WEAPONS, NAMES, MATS, TILE as T, LVL as L, BOT_DAMAGE, TIER_DAMAGE, GLIDERS, PICKS, OUTFITS, SKINS, HEALS } from '../config.js';
import { G, matPool, material, depthMaterial, custom, Pool } from '../core/gfx.js';
import { A } from '../core/assets.js';
import { CollisionWorld } from '../core/physics.js';
import { People, Body } from '../core/anim.js';
import { Player } from './player.js';
import { makeIsland, PLACES } from '../world/island.js';
import { Landmarks } from '../world/landmarks.js';
import { Aura } from '../world/aura.js';
import { Land, Nature } from '../world/land.js';
import { Pieces, FLOOR, WX, WZ, RAMP, ROOF, DIRS, Geo, wallGeo, floorGeo, rampGeo, keyOf, HOLES } from '../world/kit.js';
import { Towns } from '../world/towns.js';
import { Actor, gunModel } from './actor.js';
import { Brain } from './bots.js';
import { Nav } from './nav.js';
import { Loot, Models } from './loot.js';
import { Cars } from './cars.js';
import { makeBosses } from './boss.js';
import { Stunts } from '../world/stunts.js';
import { Fx } from './fx.js';
import { makeRng, shuffle, clamp, lerp, wrapAngle, smoothstep } from '../core/util.js';

const lin = (h) => new THREE.Color(h).toArray();
const DUST = { wood: [0.62, 0.42, 0.24], stone: [0.62, 0.60, 0.56], metal: [0.5, 0.55, 0.6] };
const LOBBY = { at: { x: 50, z: 10 }, yaw: 1.3 };
const V = () => new THREE.Vector3();

class Storm {
  constructor(M) { this.M = M; const r = M.rng; this.cur = { x: 0, z: 0, r: STORM_START }; this.phase = 0; this.state = 'wait'; this.t = STORM[0].wait + 40; this.next = { ...this.pick(this.cur, STORM[0].r), r: STORM[0].r }; void r; }
  pick(c, r) { const g = this.M.rng, lim = this.phase === 0 ? 105 : c.r - r; for (let i = 0; i < 40; i++) { const a = g() * 6.283, d = Math.sqrt(g()) * lim, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (Math.hypot(x, z) < 262 - r * 0.3 && this.M.land.heightAt(x, z) > 1) return { x, z }; } return { x: c.x, z: c.z }; }
  update(dt) {
    this.t -= dt;
    const S = STORM[this.phase], M = this.M;
    if (this.state === 'wait') { if (this.t <= 10 && !this.warned) { this.warned = true; M.app.audio.play('tick', null, 0.5); } if (this.t <= 0 && S) { this.state = 'move'; this.t = S.shrink; this.from = { ...this.cur }; M.hud.banner('The storm is closing in', 'storm'); M.app.audio.play('stormwarn', null, 0.8); } } else if (this.state === 'move') {
      const k = clamp(1 - this.t / S.shrink, 0, 1);
      this.cur.x = lerp(this.from.x, this.next.x, k); this.cur.z = lerp(this.from.z, this.next.z, k); this.cur.r = lerp(this.from.r, this.next.r, k);
      if (this.t <= 0) { this.phase++; this.warned = false; const N = STORM[this.phase]; if (N) { this.state = 'wait'; this.t = N.wait; this.next = { ...this.pick(this.cur, N.r), r: N.r }; if (this.phase < 5) M.supplyDrop(); M.hud.banner('New safe zone marked on your map', 'info'); } else { this.state = 'done'; this.t = 0; } }
    }
    this.acc = (this.acc || 0) + dt;
    if (this.acc >= 1) { this.acc -= 1; const d = STORM[Math.max(0, Math.min(this.phase - (this.state === 'wait' ? 1 : 0), STORM.length - 1))].dps; for (const a of M.actors) if (a.alive && !a.boss && a.mode !== 'bus' && this.outside(a.pos.x, a.pos.z)) M.hurt(a, d, { storm: true }); }
  }
  outside(x, z) { return Math.hypot(x - this.cur.x, z - this.cur.z) > this.cur.r; }
  outsideNext(x, z) { return this.phase > 0 || this.state === 'move' ? Math.hypot(x - this.next.x, z - this.next.z) > this.next.r : false; }
  needMove(x, z) { const d = Math.hypot(x - this.next.x, z - this.next.z) - this.next.r * 0.92; return d > 0 && (this.state !== 'wait' ? true : this.t < d / 5.2 + 12); }
  safeSpot() { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * this.next.r * 0.6, x = this.next.x + Math.cos(a) * d, z = this.next.z + Math.sin(a) * d; return { x, z, y: this.M.land.heightAt(x, z) }; }
}

export class Match {
  constructor(app) {
    this.mark = matPool.length;
    this.app = app; this.gfx = app.gfx; this.hud = app.hud; this.cam = app.gfx.cam; this.time = 0; this.actors = []; this.seed = (Math.random() * 1e9) | 0; this.rng = makeRng(this.seed); this.diff = app.settings.difficulty; this.shots = []; this.marks = [];
    this.camS = { yaw: 0, pitch: 0, back: CAMERA.back, right: CAMERA.right, fov: 50, shake: 0, y: null, kx: 0, ky: 0, scope: 0 };
    this.app.audio.behind = (p, d) => { const e = this.app.audio.ear; return d > 4 && d < 200 && this.me?.mode !== 'bus' && !this.world.los(e.x, e.y, e.z, p.x, p.y + 1.2, p.z, this.seeThrough); };
    this.seeThrough = (c) => c.owner && (c.owner.type === 'car' || (c.owner.type === 'piece' && c.owner.v === 'rail'));
    this.ignoreCar = null; this.pathBudget = 3; this.placeN = 0; this.phase = 'bus'; this.stats = { shots: 0, hits: 0, heads: 0, built: 0, harvested: 0 };
  }

  // builds the island in slices so the loading bar can move
  *load() {
    const g = this.gfx;
    const isl = (this.isl = makeIsland());
    yield 0.1;
    const tw = (this.towns = new Towns(g, isl, this.rng));
    const land = (this.land = new Land(g, isl, tw.marks));
    land.grassOn = g.quality > 0;
    yield 0.3;
    const W = (this.world = new CollisionWorld(land)), P = (this.pieces = new Pieces(W, land));
    for (const k of tw.make(land, W, P)) if (Math.random() < 0.3) yield 0.3 + k * 0.4;
    this.stunts = new Stunts(g, land, W);
    for (const q of this.stunts.list) for (const k of [-34, -26, -18, -10, -3, 4, 11, 18, 26, 34, 42]) { const x = q.x + q.fx * k, z = q.z + q.fz * k; tw.avoid.push({ x0: x - 4, x1: x + 4, z0: z - 4, z1: z + 4 }); }
    this.marksL = new Landmarks(g, land, W, tw); this.aura = new Aura(g, land, W, tw);
    this.nature = new Nature(g, land, W, tw.avoid, tw.trees); this.aura.plant(this.nature);
    yield 0.76;
    P.onDestroy = (p, by, quiet) => this.pieceGone(p, by, quiet);
    this.nav = new Nav(land, P);
    this.fx = new Fx(g); this.md = new Models(g); this.people = new People(g);
    this.loot = new Loot(this); this.loot.seed(tw);
    this.cars = new Cars(this); this.cars.seed(tw.carSpots);
    this.storm = new Storm(this);
    this.buildPools();
    this.makeStormWall();
    this.lobbyActor();
    // the far shadow map covers the island once; warm the shaders too
    g.shadow.traverse((o) => { if (o.isMesh) o._fc = o.frustumCulled; });
    this.nature.update(0, this.cam);
    this.bakeShadow();
    yield 0.9;
    this.camera(0.016);
    this.draw(0.016);
    for (const n of ['ar', 'chest', 'chest_lid', 'glider', 'pickaxe', 'supply', 'balloon', 'bus', 'busballoon']) this.md.pool(n);
    g.warm();
    yield 1;
  }

  // the character on show behind the menus
  lobbyActor() {
    const s = this.app.settings;
    this.phase = 'lobby';
    this.me = new Actor(this, s.name || 'You', 0, false);
    this.dress();
    this.me.mode = 'ground'; this.me.ground = true;
    Object.assign(this.me.pos, LOBBY.at, { y: this.world.groundAt(LOBBY.at.x, LOBBY.at.z, 200, 0.2) });
    this.me.yaw = LOBBY.yaw + Math.PI + 0.12;
    this.actors = [this.me];
    this.bus = { x0: 0, z0: 0, dx: 1, dz: 0, d: 1e4, len: 1, y: 190, yaw: 0 };
  }

  dress() { const s = this.app.settings, i = Math.max(0, OUTFITS.findIndex((o) => o.id === s.outfit)), a = this.me; a.outfit = i; a.glider = s.glider; a.pickSkin = s.pick; a.body = new Body(A.chars[i]); }

  // everyone boards the bus
  begin() {
    const s = this.app.settings, names = shuffle(NAMES.slice(), this.rng), n = clamp(s.players, 5, 50);
    this.me = new Actor(this, s.name || 'You', Math.max(0, OUTFITS.findIndex((o) => o.id === s.outfit)), false);
    this.me.glider = s.glider; this.me.pickSkin = s.pick;
    this.actors = [this.me];
    for (let i = 1; i < n; i++) this.actors.push(new Actor(this, names[(i - 1) % names.length], this.rng.int(0, SKINS.length - 1), true));
    this.total = n;
    const a = this.rng() * 6.283, off = this.rng.range(-60, 60), dx = Math.cos(a), dz = Math.sin(a), len = MAP.run;
    this.bus = { x0: -dx * len - dz * off, z0: -dz * len + dx * off, dx, dz, d: 0, len: len * 2, y: MAP.bus, yaw: Math.atan2(-dx, -dz) };
    for (const b of this.actors) if (b.bot) this.planDrop(b);
    this.bosses = makeBosses(this); this.actors.push(...this.bosses);
    this.camS.yaw = this.bus.yaw;
    this.player = new Player(this);
    this.phase = 'bus'; this.time = 0;
    this.hud.start(this);
    this.bus.d = START; this.intro = new Intro(this);
  }

  bakeShadow() {
    const P = this.nature.pools, s = new THREE.Sphere();
    for (const k in P) if (P[k][2]) { P[k][2].begin(); for (const o of this.nature.list) if (o.k === k && !o.dead) P[k][2].add(o.m); P[k][2].end(); }
    void s;
    this.gfx.bakeFar(this.gfx.shadow, 360);
  }

  planDrop(b) {
    const r = this.rng, all = [...this.isl.pads], p = r() < 0.8 ? r.pick(PLACES.map((q) => all.find((z) => z.id === q.id))) : r.pick(all), hx = p.hx * 0.8, hz = p.hz * 0.8, d = { x: p.x + r.range(-hx, hx), z: p.z + r.range(-hz, hz) }, B = this.bus;
    const bl = this.towns.buildings.filter((q) => q.box && Math.abs(q.center.x - p.x) < p.hx + 10 && Math.abs(q.center.z - p.z) < p.hz + 10);
    if (bl.length) { const q = r.pick(bl).box, s = r.int(0, 3); d.x = s === 0 ? q.x0 - 3 : s === 1 ? q.x1 + 3 : r.range(q.x0, q.x1); d.z = s === 2 ? q.z0 - 3 : s === 3 ? q.z1 + 3 : r.range(q.z0, q.z1); }
    b.jumpAt = clamp((d.x - B.x0) * B.dx + (d.z - B.z0) * B.dz + r.range(-70, 10), MAP.doors + 4, MAP.run + MAP.last - 12);
    b.brain = new Brain(b, this, d);
  }

  // ---------- rules ----------
  get alive() { let n = 0; for (const a of this.actors) if (a.alive && !a.boss) n++; return n; }
  hunters() { let n = 0; for (const a of this.actors) if (a.alive && a.bot && a.brain.foe === this.me) n++; return n; }
  shake(k) { this.camS.shake = Math.min(1.2, this.camS.shake + k); }
  addXp(n) { this.xp = (this.xp || 0) + n; }

  jump(a) {
    if (a.mode !== 'bus') return;
    const B = this.bus;
    a.mode = 'dive'; a.pos.x = B.x0 + B.dx * B.d; a.pos.z = B.z0 + B.dz * B.d; a.pos.y = B.y - 3; a.vel.x = B.dx * 16; a.vel.z = B.dz * 16; a.vel.y = -4;
    if (a === this.me) { this.app.audio.play('whoosh', null, 0.8); this.intro?.stop(); this.phase = 'drop'; this.app.audio.play_music('drop', 0.55); }
  }

  onLand() { this.phase = 'play'; this.app.audio.play_music(null); if (!this.me.gun) this.me.select(-1, true); }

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
  }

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
  }

  finish(win, by) {
    if (this.over) return;
    this.over = { win, place: win ? 1 : this.me.place, by, t: 0 };
    if (win) { this.app.audio.play_music('victory', 1, true); this.me.emote = 60; this.addXp(500); } else { this.app.audio.play_music(null); this.watch = by || this.actors.find((a) => a.alive && a.bot && !a.boss); }
    this.app.onFinish(this.over);
  }

  supplyDrop() { const n = this.storm.next, a = this.rng() * 6.283, d = Math.sqrt(this.rng()) * n.r * 0.7, x = n.x + Math.cos(a) * d, z = n.z + Math.sin(a) * d; if (this.land.heightAt(x, z) < 0.5) return; this.loot.supply(x, z); this.hud.banner('Supply drop on the way', 'info'); this.app.audio.play('horn', null, 0.35); }

  footstep(a) {
    const p = a.pos, g = this.land.heightAt(p.x, p.z);
    let m = 'grass';
    if (p.y - g > 0.04) { const q = this.pieces.get(FLOOR, Math.floor(p.x / T), Math.floor(p.z / T), Math.round(p.y / L)); m = q ? (q.mat === 'wood' ? 'wood' : q.mat === 'metal' ? 'metal' : 'stone') : 'wood'; } else if (g < 0.05) m = 'water'; else { const L2 = this.land.paint, S = Math.round(Math.sqrt(L2.spl.length / 4)), q = S / MAP.size, i = (((p.z + MAP.half) * q) | 0) * S * 4 + (((p.x + MAP.half) * q) | 0) * 4; if (L2.spl[i + 3] < 30 && L2.spl[i + 1] < 120) m = 'stone'; }
    const me = a === this.me, q = a.crouched ? 0.35 : a.sprinting ? 1 : 0.72, A1 = this.app.audio;
    A1.play(`st_${m}`, me ? null : p, (me ? 0.24 : 1.15) * q * (0.85 + Math.random() * 0.3), 0.97 + Math.random() * 0.06);
    // a little dust kicked up behind a running foot
    if (a.sprinting && (m === 'grass' || m === 'water') && Math.hypot(p.x - this.cam.position.x, p.z - this.cam.position.z) < 40) for (let i = 0; i < 3; i++) this.fx.add({ x: p.x + (Math.random() - 0.5) * 0.2, y: p.y + 0.05, z: p.z + (Math.random() - 0.5) * 0.2, vx: -a.vel.x * 0.10 + (Math.random() - 0.5) * 0.7, vy: 0.5 + Math.random() * 0.6, vz: -a.vel.z * 0.10 + (Math.random() - 0.5) * 0.7, g: 0.6, drag: 3, life: 0.45, size: 0.05, grow: 0.7, sh: 2, c: m === 'water' ? [0.75, 0.85, 0.95] : [0.36, 0.32, 0.25], a: m === 'water' ? 0.4 : 0.2 });
  }

  // a boss landing from its leap
  slam(b) {
    const p = b.pos;
    this.fx.boom({ x: p.x, y: p.y + 0.2, z: p.z }, 2.4); this.app.audio.play('explode', p, 0.8, 0.7);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283, c = Math.cos(a), s = Math.sin(a); this.fx.add({ x: p.x + c, y: p.y + 0.25, z: p.z + s, vx: c * 11, vy: 0.6, vz: s * 11, g: 0, drag: 2.2, life: 0.9, size: 0.5, grow: 1.6, sh: 2, c: [0.62, 0.54, 0.42], a: 0.55 }); }
    for (const a of this.actors) { if (a === b || !a.alive || a.mode !== 'ground') continue; const dx = a.pos.x - p.x, dz = a.pos.z - p.z, d = Math.hypot(dx, dz); if (d > 6.5 || Math.abs(a.pos.y - p.y) > 2.2) continue; this.hurt(a, 38 * (1 - d / 9), { by: b, how: 'slam' }); a.vel.x += (dx / (d || 1)) * 9; a.vel.z += (dz / (d || 1)) * 9; a.vel.y = 6; a.ground = false; }
    if (Math.hypot(this.me.pos.x - p.x, this.me.pos.z - p.z) < 25) this.shake(0.7);
  }

  // ---------- shooting ----------
  aimRay(a) {
    if (a === this.me && !this.over) { const c = this.cam, d = V(); c.getWorldDirection(d); const t0 = Math.max(0, (a.pos.x - c.position.x) * d.x + (a.eyeY() - c.position.y) * d.y + (a.pos.z - c.position.z) * d.z) + 0.25; return { o: c.position.clone().addScaledVector(d, t0), d, t0 }; }
    const c = Math.cos(a.pitch); return { o: new THREE.Vector3(a.pos.x, a.eyeY(), a.pos.z), d: new THREE.Vector3(-Math.sin(a.yaw) * c, Math.sin(a.pitch), -Math.cos(a.yaw) * c) };
  }

  muzzle(a) { // only valid when the body was drawn lately; otherwise a good guess
    const g = a.gun, f = [-Math.sin(a.yaw), -Math.cos(a.yaw)];
    if (g && a.drawn && this.frame - a.drawn < 3) { const I = A.gunInfo[g.tier >= 3 && A.guns[`${WEAPONS[g.w].model}_h`] ? `${WEAPONS[g.w].model}_h` : WEAPONS[g.w].model]; return new THREE.Vector3(0, I.muzzle[1], I.muzzle[0]).applyMatrix4(a.body.held); }
    return new THREE.Vector3(a.pos.x + f[0] * 0.8 - f[1] * 0.2, a.eyeY() - 0.2, a.pos.z + f[1] * 0.8 + f[0] * 0.2);
  }

  spread(a, d) {
    const s = Math.hypot(a.vel.x, a.vel.z);
    let r = a.aiming ? d.aim : d.hip;
    r += (d.move * Math.min(1, s / 6)) * (a.aiming ? 0.35 : 0.8) + (a.ground ? 0 : 1.4) + a.bloom;
    if (a.crouched) r *= 0.75;
    if (a.aiming && s < 0.4 && a.bloom < 0.02 && !d.pellets && d.model !== 'smg') r = 0;
    return r;
  }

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
  }

  fire(a, g, d) {
    const { o, d: dir } = this.aimRay(a), me = a === this.me, mz = this.muzzle(a);
    g.ammo--; a.fireT = 1 / d.rate; a.lastShot = this.time; a.healT = -1; a.pumpT = d.shell ? 0 : 1;
    // the opening shots of an ambush go wide: a warning before the damage
    let wide = 1; if (a.bot && !a.boss && a.brain?.foe === this.me) { if (this.time - (this.threat ?? -99) > 5) this.warned = this.time + 0.45; this.threat = this.time; if (this.time < (this.warned || 0)) wide = 3.5; }
    const sp = this.spread(a, d) * wide * (a.bot ? 1.3 : 1) * Math.PI / 180, dmg = d.dmg * (1 + g.tier * TIER_DAMAGE);
    a.bloom = Math.min(d.bloomMax, a.bloom + d.bloom);
    a.body.recoil = Math.min(1.4, a.body.recoil + (d.pellets || d.scope || d.splash ? 1.2 : 0.42));
    this.app.audio.play(`g_${d.snd}`, me ? null : a.pos, me ? 0.72 : 1);
    this.fx.flash(mz, dir, d.pellets || d.splash ? 1.5 : d.scope ? 1.3 : 1, g.tier);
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
  }

  whiz(o, v, t) { const m = this.me, px = m.pos.x - o.x, py = m.eyeY() - o.y, pz = m.pos.z - o.z, u = px * v.x + py * v.y + pz * v.z; if (u < 6 || u > t) return; const d = Math.hypot(px - v.x * u, py - v.y * u, pz - v.z * u); if (d < 2.2 && this.time - (this.wz || 0) > 0.09) { this.wz = this.time; this.app.audio.play('whiz', { x: o.x + v.x * u, y: o.y + v.y * u, z: o.z + v.z * u }, 0.8); } }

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
  }
  panes(o, v, t) { this.pane(o, v, Math.min(t, 120), true); }
  through(x, z, p) { // someone going through a window takes the glass with them
    const l = Math.floor((p.y + 1.2) / L), i0 = Math.floor(x / T), i1 = Math.floor(p.x / T), k0 = Math.floor(z / T), k1 = Math.floor(p.z / T);
    if (i0 !== i1) this.smash(this.pieces.get(WX, Math.max(i0, i1), k1, l)); if (k0 !== k1) this.smash(this.pieces.get(WZ, i1, Math.max(k0, k1), l));
  }
  smash(p) { if (!p?.pane || p.gone) return; p.bld.smash(p); for (const h of HOLES[p.v]) { const u = (h[0] + h[1]) / 2, c = p.t === WX ? { x: p.i * T, y: p.l * L + (h[2] + h[3]) / 2, z: p.k * T + u } : { x: p.i * T + u, y: p.l * L + (h[2] + h[3]) / 2, z: p.k * T }; this.fx.glass(c, h[1] - h[0], h[3] - h[2], p.t === WX); this.app.audio.play('glass', c, 0.8); } }

  matOf(w) { const o = w?.collider?.owner; return w?.terrain || !o ? 'dirt' : o.type === 'car' ? 'metal' : o.mat || 'wood'; }

  struck(w, a, dmg, fx, vol = 1) {
    const m = this.matOf(w), o = w.collider?.owner;
    if (fx) { this.fx.impact(w, m); this.app.audio.play(m === 'dirt' ? 'id' : m === 'wood' ? 'iw' : m === 'metal' ? 'im' : 'is', w, 0.5 * vol); }
    if (o) this.breakThing(o, dmg, a, w);
  }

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
  }

  propGone(o) {
    if (o.gone) return;
    this.towns.hideProp(o);
    const m = o.mat, near = Math.hypot(o.x - this.cam.position.x, o.z - this.cam.position.z) < 80;
    if (!near) return;
    this.app.audio.play(m === 'wood' ? 'kwood' : m === 'metal' ? 'kmetal' : 'kstone', o, 0.6);
    this.fx.smash({ x: o.x, y: o.y + 0.5, z: o.z }, m === 'wood' ? [0.36, 0.2, 0.1] : m === 'metal' ? [0.3, 0.33, 0.37] : [0.5, 0.48, 0.45], 8, 0.35, 0.9);
  }

  pieceGone(p, by, quiet) {
    const x = p.i * T + (p.t === WX ? 0 : 2.5), z = p.k * T + (p.t === WZ ? 0 : 2.5), y = p.l * L + (p.t === FLOOR ? 0 : L / 2), d = Math.hypot(x - this.cam.position.x, z - this.cam.position.z);
    if (p.signs) this.towns.signs.hide(p.signs);
    if (p.own) { const i = this.own.indexOf(p); if (i >= 0) this.own.splice(i, 1); }
    if (p.t === FLOOR && !p.own) for (const o of this.towns.floorGone(p.key)) this.propGone(o);
    if (d > 150) return;
    if (!quiet || d < 30) this.app.audio.play(p.mat === 'wood' ? 'kwood' : p.mat === 'metal' ? 'kmetal' : 'kstone', { x, y, z }, quiet ? 0.35 : 0.9);
    if (p.v === 'win' || p.v === 'wide' || p.v === 'twin' || p.v === 'shop') this.app.audio.play('glass', { x, y, z }, 0.5);
    this.fx.smash({ x, y, z, sx: p.t === WX ? 0.1 : 1, sz: p.t === WZ ? 0.1 : 1 }, DUST[p.mat], quiet ? 5 : 14, 0.75, 4);
  }

  explode(p, r, dmg, build, by, how) {
    this.fx.boom(p, r);
    this.app.audio.play('explode', p, 1);
    const md = Math.hypot(p.x - this.me.pos.x, p.y - this.me.pos.y, p.z - this.me.pos.z);
    if (md < r * 6) { this.shake(clamp(1.1 - md / (r * 6), 0, 1)); this.app.input.rumble(1, 1, 300); }
    for (const a of this.actors) { if (!a.alive || a.mode === 'bus') continue; const c = a.chest(), d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z); if (d > r + 0.6) continue; const cover = d > 1.2 && !this.world.los(p.x, p.y, p.z, c.x, c.y, c.z, this.seeThrough); this.hurt(a, dmg * (1 - (d / (r + 0.6)) * 0.65) * (cover ? 0.35 : 1) * (a === by ? 0.5 : 1), { by, how }); a.vel.x += ((c.x - p.x) / (d || 1)) * 5; a.vel.z += ((c.z - p.z) / (d || 1)) * 5; a.vel.y += 3; }
    const s = new Set();
    this.world.query(p.x - r, p.z - r, p.x + r, p.z + r, (c) => { if (!c.owner || c.miny > p.y + r || c.maxy < p.y - r) return; const dx = clamp(p.x, c.minx, c.maxx) - p.x, dy = clamp(p.y, c.miny, c.maxy) - p.y, dz = clamp(p.z, c.minz, c.maxz) - p.z; if (Math.hypot(dx, dy, dz) < r * 0.8) s.add(c.owner); });
    for (const o of s) this.breakThing(o, build, by);
  }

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
  }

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
  }

  // ---------- building ----------
  buildPools() {
    const U = { uTA: { value: A.tex.a }, uTN: { value: A.tex.n } }, mat = material('build', { TINT: 1, GROW: 1 }, U), dep = depthMaterial('build', { GROW: 1 }), gm = material('build', { TINT: 1, GHOST: 1 }, U, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.own = []; this.bp = {}; this.gp = {};
    const S = { wood: { out: [4, [0.95, 0.62, 0.34]], in: [4, [0.95, 0.62, 0.34]], trim: [0.62, 0.38, 0.20], fl: [4, [0.95, 0.62, 0.34]] }, stone: { out: [2, [0.80, 0.74, 0.68]], in: [2, [0.80, 0.74, 0.68]], trim: [0.55, 0.53, 0.50], fl: [6, [0.80, 0.77, 0.72]] }, metal: { out: [9, [0.70, 0.78, 0.86]], in: [9, [0.70, 0.78, 0.86]], trim: [0.38, 0.43, 0.50], fl: [9, [0.70, 0.78, 0.86]] } };
    for (const m of MATS) {
      const st = S[m], mk = (n, fn) => { const g = new Geo(); fn(g); for (let i = 3; i < g.c.length; i += 4) g.c[i] = Math.max(g.c[i], 0.85); const e = g.build(); this.bp[m + n] = new Pool(this.gfx, e, mat, dep, 8, { tint: true }); if (m === 'wood') { this.gp[n] = new THREE.Mesh(e.clone(), gm); const c = e.attributes.position.count, w = new Float32Array(c * 4); this.gp[n].geometry.setAttribute('iA', new THREE.BufferAttribute(w, 4)); this.gp[n].geometry.setAttribute('iB', new THREE.BufferAttribute(new Float32Array(c * 4), 4)); this.gp[n].visible = false; this.gp[n].matrixAutoUpdate = false; this.gp[n].frustumCulled = false; this.gfx.over.add(this.gp[n]); } };
      const beams = (g) => { g.b = 1; for (const [a, b] of [[0, 0.22], [4.78, 5]]) g.box(a, 0, -0.17, b, L, 0.17, 4, st.trim, 1, 'b'); g.box(0, 0, -0.16, 5, 0.2, 0.16, 4, st.trim); g.box(0, L - 0.2, -0.16, 5, L, 0.16, 4, st.trim); };
      for (const v of ['wall', 'win', 'door']) mk(v, (g) => { wallGeo(g, WZ, 0, 0, 0, v, { ...st, door: st.trim }, 1, { plain: 1 }); beams(g); });
      mk('floor', (g) => { floorGeo(g, 0, 0, 0, st.fl, st.fl, { out: 1, edgeLook: [4, st.trim] }); g.b = 1; for (const x of [0.4, 2.5, 4.6]) g.box(x - 0.1, -0.26, 0.05, x + 0.1, -0.1, 4.95, 4, st.trim, 0.8); });
      mk('ramp', (g) => { rampGeo(g, 0, 0, 0, 0, st.fl, { out: 1 }); });
      mk('roof', (g) => { const y = 0.08, c = [2.5, y + 2.0, 2.5], k = [[0, y, 0], [5, y, 0], [5, y, 5], [0, y, 5]], nr = [[0, 0.78, -0.62], [0.62, 0.78, 0], [0, 0.78, 0.62], [-0.62, 0.78, 0]]; g.b = 1; for (let i = 0; i < 4; i++) { const a = k[i], b = k[(i + 1) % 4], d = (v) => [v[0], v[1] - 0.16, v[2]]; g.quad(b, a, c, c, nr[i], st.fl[0], st.fl[1], 1); g.quad(d(a), d(b), d(c), d(c), nr[i].map((v) => -v), st.fl[0], st.fl[1], 0.6); } });
    }
  }

  // where a piece would go for someone looking along yaw/pitch
  spotFor(a, sel, yaw, pitch) {
    const p = a.pos, f = [-Math.sin(yaw), -Math.cos(yaw)], dir = Math.abs(f[0]) > Math.abs(f[1]) ? (f[0] > 0 ? 1 : 3) : f[1] > 0 ? 2 : 0, D = DIRS[dir], i = Math.floor(p.x / T), k = Math.floor(p.z / T), base = Math.floor((p.y + 0.75) / L), out = [], P = this.pieces, fr = (p.y + 0.75) / L - base;
    const ls = fr > 0.6 ? [base + 1, base] : [base, base + 1];
    if (sel === 'wall') { const at = (a1, b1, l) => { out.push(dir === 0 ? [WZ, a1, b1, l] : dir === 2 ? [WZ, a1, b1 + 1, l] : dir === 1 ? [WX, a1 + 1, b1, l] : [WX, a1, b1, l]); }, near = (p.x - (i * T + 2.5)) * D[0] + (p.z - (k * T + 2.5)) * D[1]; const c = near > 2.05 ? 1 : 0; if (pitch > 0.42) at(i + D[0] * c, k + D[1] * c, base + 1); for (const l of ls) at(i + D[0] * c, k + D[1] * c, l); at(i + D[0] * (c + 1), k + D[1] * (c + 1), base); at(i + D[0] * c, k + D[1] * c, base + 1); }
    if (sel === 'floor') { if (pitch > 0.35) out.push([FLOOR, i, k, base + 1]); if (pitch < -0.75) out.push([FLOOR, i, k, base]); out.push([FLOOR, i + D[0], k + D[1], base], [FLOOR, i, k, base], [FLOOR, i + D[0], k + D[1], base + 1], [FLOOR, i, k, base + 1]); }
    if (sel === 'ramp') { const on = P.get(RAMP, i, k, base) || P.get(RAMP, i, k, base - 1); if (on && on.dir === dir) out.push([RAMP, i + D[0], k + D[1], on.l + 1]); const n = (p.x - (i * T + 2.5)) * D[0] + (p.z - (k * T + 2.5)) * D[1]; if (n < -0.9 && !on) for (const l of ls) out.push([RAMP, i, k, l]); for (const l of ls) out.push([RAMP, i + D[0], k + D[1], l]); }
    if (sel === 'roof') { if (pitch < -0.6) out.push([ROOF, i, k, base]); out.push([ROOF, i + D[0], k + D[1], pitch > 0.2 ? base + 1 : base], [ROOF, i, k, base + 1], [ROOF, i + D[0], k + D[1], base + 1]); }
    for (const [t, x, z, l] of out) if (this.canPlace(t, x, z, l, dir)) return { t, i: x, k: z, l, dir };
    return null;
  }

  canPlace(t, i, k, l, dir) {
    const P = this.pieces;
    if (P.map.has(keyOf(t, i, k, l)) || Math.abs(i) > 68 || Math.abs(k) > 68 || l > 24) return false;
    if ((t === RAMP && P.get(ROOF, i, k, l)) || (t === ROOF && P.get(RAMP, i, k, l))) return false;
    const p = { t, i, k, l, dir };
    if (t !== FLOOR || true) { const h = this.land.heightAt(i * T + (t === WX ? 0 : 2.5), k * T + (t === WZ ? 0 : 2.5)); if (h > (l + (t === FLOOR ? 0.1 : 0.8)) * L) return false; }
    if (P.isGrounded(p)) return true;
    return P.lines(p).some((e) => { const s = P.edges.get(e); return s && s.size; });
  }

  place(a, s) {
    let m = a.mat;
    if (a.mats[m] < BUILD.cost) m = MATS.find((q) => a.mats[q] >= BUILD.cost);
    if (!m) { if (a === this.me) { this.app.audio.play('deny', null, 0.4); this.hud.note('Not enough materials'); } return false; }
    a.mat = m; a.mats[m] -= BUILD.cost;
    const y = s.l * L + 0.08, cx = s.i * T + 2.5, cz = s.k * T + 2.5, o = { t: s.t, i: s.i, k: s.k, l: s.l, dir: s.dir, v: s.t === WX || s.t === WZ ? 'wall' : null, mat: m, own: a, max: BUILD.hp[m], hp: BUILD.hp[m] * BUILD.start, grow: 0 };
    if (s.t === ROOF) { o.h = (x, z) => y + 2.0 * (1 - Math.max(Math.abs(x - cx), Math.abs(z - cz)) / 2.5); o.y0 = y - 0.2; o.y1 = y + 2.1; }
    this.pieces.add(o);
    this.own.push(o);
    // whatever stands in the way gives in
    const C = o.cols[0];
    this.world.query(C.minx, C.minz, C.maxx, C.maxz, (c) => { const q = c.owner; if (q?.type === 'prop' && c.maxy > C.miny + 0.3 && c.miny < C.maxy) setTimeout(() => this.propGone(q)); });
    // nobody gets buried by a new floor or ramp
    for (const b of this.actors) if (b.alive && b.mode === 'ground' && b.pos.x > C.minx - 0.2 && b.pos.x < C.maxx + 0.2 && b.pos.z > C.minz - 0.2 && b.pos.z < C.maxz + 0.2 && s.t !== WX && s.t !== WZ) { const h = s.t === FLOOR ? y : o.cols[0].h(clamp(b.pos.x, C.minx, C.maxx), clamp(b.pos.z, C.minz, C.maxz)); if (b.pos.y < h && b.pos.y > h - 1.4) b.pos.y = h + 0.02; }
    this.app.audio.play(m === 'wood' ? 'bwood' : m === 'metal' ? 'bmetal' : 'bstone', a === this.me ? null : { x: cx, y, z: cz }, 0.6);
    if (a === this.me) this.stats.built++;
    return true;
  }

  placeAt(a, sel, yaw, pitch) { const s = this.spotFor(a, sel, yaw, pitch); return s ? this.place(a, s) : false; }

  // cycles a wall you built: solid, door, window
  edit(a) {
    const { o, d } = this.aimRay(a), w = this.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 7, null), p = w?.collider?.owner;
    if (p?.type !== 'piece' || !p.own || (p.t !== WX && p.t !== WZ)) { this.hud.note('Look at a wall you built to edit it'); return; }
    p.v = p.v === 'wall' ? 'door' : p.v === 'door' ? 'win' : 'wall';
    this.pieces.recollide(p); this.app.audio.play('click', null, 0.6);
  }

  drawBuilds() {
    const fr = this.gfx.frustum, sf = this.gfx.sf, s = (this._s ||= new THREE.Sphere()), m = (this._bm ||= new THREE.Matrix4()), r = (this._br ||= new THREE.Matrix4());
    for (const k in this.bp) this.bp[k].begin();
    s.radius = 3.6;
    const put = (p) => { if (p.t === WX) m.makeRotationY(-Math.PI / 2).setPosition(p.i * T, p.l * L, p.k * T); else if (p.t === WZ) m.makeTranslation(p.i * T, p.l * L, p.k * T); else if (p.t === RAMP) { m.makeTranslation(p.i * T + 2.5, p.l * L, p.k * T + 2.5).multiply(r.makeRotationY(-p.dir * Math.PI / 2)).multiply(r.makeTranslation(-2.5, 0, -2.5)); } else m.makeTranslation(p.i * T, p.l * L, p.k * T); return p.t === RAMP ? 'ramp' : p.t === FLOOR ? 'floor' : p.t === ROOF ? 'roof' : p.v; };
    for (const p of this.own) {
      s.center.set(p.i * T + 2.5, p.l * L + 1.9, p.k * T + 2.5);
      if (!fr.intersectsSphere(s) && !sf.intersectsSphere(s)) continue;
      const n = put(p);
      this.bp[p.mat + n].add(m, [1, 1, 1, 1], [p.grow < 1 ? smoothstep(0, 0.45, p.grow) * 0.999 : 1, p.l * L - 0.3, L + 0.6, clamp(1 - p.hp / p.max - (p.grow < 1 ? 0.6 : 0), 0, 1)]);
    }
    for (const k in this.bp) this.bp[k].end();
    for (const k in this.gp) this.gp[k].visible = false;
    const a = this.me;
    this.ghost = null;
    if (a.building && a.alive && a.mode === 'ground') {
      const g = (this.ghost = this.spotFor(a, a.sel, this.camS.yaw, this.camS.pitch));
      if (g) { const n = put({ ...g, v: 'wall' }), q = this.gp[n], c = a.mats.wood + a.mats.stone + a.mats.metal >= BUILD.cost ? [0.35, 1.1, 2.2, 1] : [2.4, 0.3, 0.2, 1]; q.visible = true; q.matrixWorld.copy(m); const at = q.geometry.attributes.iA; if (at.array[0] !== Math.fround(c[0])) { for (let i = 0; i < at.count; i++) at.array.set(c, i * 4); at.needsUpdate = true; } }
    }
  }

  // ---------- the storm wall ----------
  makeStormWall() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true);
    const m = custom(`varying vec3 vW; varying vec2 vQ; void main() { vQ = uv; vW = vec3(position.x * uStorm.z + uStorm.x, (position.y + .5) * 330. - 20., position.z * uStorm.z + uStorm.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, `
      varying vec3 vW; varying vec2 vQ; uniform sampler2D uNoise; void main() { float arc = vQ.x * 6.283 * uStorm.z; vec2 u = vec2(arc * .006, vW.y * .008); float n = texture2D(uNoise, u + uTime * vec2(.006, -.018)).r * .6 + texture2D(uNoise, u * 2.7 + uTime * vec2(-.012, -.03)).g * .4; float b = pow(1. - abs(fract(n * 3. + uTime * .05) * 2. - 1.), 6.); float d = length(vW - cameraPosition); float a = (.42 + .4 * smoothstep(.35, .75, n) * smoothstep(420., 60., d)) * smoothstep(230., 20., vW.y) * smoothstep(1.5, 9., d) * mix(1., .55, smoothstep(80., 420., d)); vec3 c = mix(vec3(.24, .05, .55), vec3(.62, .28, 1.25), n) + vec3(.8, .5, 1.8) * b * .35; gl_FragColor = vec4(tone(c), a * .85); }`, { uNoise: { value: A.tex.noise } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.wall = new THREE.Mesh(g, m); this.wall.frustumCulled = false; this.wall.matrixAutoUpdate = false; this.gfx.over.add(this.wall); this.wall.renderOrder = 3;
  }

  // ---------- each frame ----------
  update(dt) {
    this.time += dt;
    if (this.phase === 'lobby') { this.pieces.update(dt); return; }
    this.player.update(dt);
    const B = this.bus, me = this.me;
    if (B.d < B.len + 300) {
      B.d += dt * MAP.busSpeed;
      this.intro?.update(dt);
      if (this.phase === 'bus' && B.d > MAP.doors && !this.doors) { this.doors = true; this.app.audio.play('horn', null, 0.5); this.hud.banner('Doors are open', 'info'); }
      for (const a of this.actors) if (a.mode === 'bus') { a.pos.x = B.x0 + B.dx * B.d; a.pos.z = B.z0 + B.dz * B.d; a.pos.y = B.y; if (a.bot && B.d >= a.jumpAt) this.jump(a); else if (B.d > MAP.run + MAP.last) this.jump(a); }
    }
    this.pathBudget = 2;
    const cp = this.cam.position;
    for (const a of this.actors) {
      if (!a.alive) { a.deadT = (a.deadT || 0) + dt; a.flash = Math.max(0, a.flash - dt * 5); continue; }
      if (!a.bot) { a.update(dt); continue; }
      // bots far away think and move in bigger, cheaper steps
      const far = Math.hypot(a.pos.x - cp.x, a.pos.z - cp.z) > 130;
      a.acc = (a.acc || 0) + dt;
      if (far && a.acc < 0.05) continue;
      const q = Math.min(a.acc, 0.1);
      a.acc = 0;
      a.brain.update(q); a.update(q);
    }
    for (const p of this.own) if (p.grow < 1) { const q = dt / BUILD.time[p.mat]; p.grow = Math.min(1, p.grow + q); p.hp = Math.min(p.max, p.hp + p.max * (1 - BUILD.start) * q); }
    this.fly(dt); this.pieces.update(dt); this.cars.update(dt); this.loot.update(dt);
    if (!this.over) this.storm.update(dt);
    if (this.spot && (this.spot.t -= dt) < 0) this.spot = null;
    if (me.alive && this.alive > 1 && this.storm.phase >= 4 && this.app.audio.track !== 'final' && !this.over) this.app.audio.play_music('final', 0.45);
    for (const m of this.marks) m.t -= dt;
    this.marks = this.marks.filter((m) => m.t > 0);
  }

  // third-person camera with a wall check, recoil and shake
  camera(dt) { this.view(dt); this.intro?.camera(this.cam); }

  view(dt) {
    if (this.phase === 'lobby') {
      const cam = this.cam, a = this.me, w = LOBBY.yaw, side = this.app.lobbyShift ?? 0.55, d = 4.1, t = performance.now() / 1000;
      this.cs = this.cs === undefined ? side : this.cs + (side - this.cs) * Math.min(1, dt * 6);
      cam.position.set(a.pos.x + Math.sin(w) * d + Math.cos(w) * this.cs, a.pos.y + 1.25 + Math.sin(t * 0.5) * 0.02, a.pos.z + Math.cos(w) * d - Math.sin(w) * this.cs);
      cam.rotation.set(0.0, w + Math.sin(t * 0.3) * 0.008, 0, 'YXZ');
      if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
      this.camS.fov = 40; this.camS.dist = 4;
      return;
    }
    const c = this.camS, a = this.over && this.watch && this.watch.alive && this.over.t > 2.5 ? this.watch : this.me, cam = this.cam, d = a.def, k = 1 - Math.exp(-dt * 15), aim = a === this.me && a.aiming;
    if (this.over) this.over.t += dt;
    c.shake = Math.max(0, c.shake - dt * 2.4);
    if (a !== this.me) { c.yaw = wrapAngle(c.yaw + wrapAngle(a.yaw - c.yaw) * Math.min(1, dt * 4)); c.pitch += (-0.12 - c.pitch) * Math.min(1, dt * 2); }
    if (this.over?.win) { c.yaw += dt * 0.35; c.pitch += (-0.05 - c.pitch) * dt; }
    let back = CAMERA.back, right = CAMERA.right, up = CAMERA.up, fov = 52;
    if (a.mode === 'bus') { back = 24; right = 0; up = 1; fov = 58; } else if (a.mode === 'dive') { back = 5.2; right = 0; up = 1; fov = 64 + Math.min(14, Math.max(0, -a.vel.y - 40) * 0.6); } else if (a.mode === 'glide') { back = 9.4; right = 0; up = 2.6; fov = 60; } else if (a.mode === 'car') { back = (a.car.kind === 'speedboat' ? 9 : 7.2) + (a.car.boosting ? 1.1 : 0); right = 0; up = 1.4; fov = 54 + Math.abs(a.car.sp) * 0.34 + (a.car.boosting ? 7 : 0); if (a.car.boosting) c.shake = Math.max(c.shake, 0.32); } else if (aim) { back = CAMERA.aimBack / (1 + (d.zoom - 1) * 0.35); right = CAMERA.aimRight; up = 0.2; fov = 52 / d.zoom; } else if (a.sprinting) fov = 55;
    if (this.over?.win) { back = 4.6; right = 0; }
    const scope = aim && d.scope && a.equipT <= 0 ? 1 : 0;
    c.scope += (scope - c.scope) * (1 - Math.exp(-dt * 16));
    if (c.scope > 0.6 && scope) fov = 52 / d.zoom;
    c.back += (back - c.back) * k; c.right += (right - c.right) * k; c.up = (c.up ?? up) + (up - (c.up ?? up)) * k; c.fov += (fov - c.fov) * (1 - Math.exp(-dt * 16));
    // recoil: fast up, slow settle
    const q = 1 - Math.exp(-dt * 26), ry = c.ky * q, rx = c.kx * q; c.ky -= ry; c.kx -= rx; c.pitch = clamp(c.pitch + ry * 0.75, -1.45, 1.4); c.yaw = wrapAngle(c.yaw + rx * 0.75);
    const p = a.pos, ey = (a.mode === 'bus' ? p.y + 2 : a.mode === 'car' ? p.y + 1.3 : a.eyeY());
    c.y = c.y === null || Math.abs(ey - c.y) > 3 || a.mode !== 'ground' ? ey : c.y + (ey - c.y) * (1 - Math.exp(-dt * 17));
    const s = c.shake * c.shake * 0.035, sx = Math.sin(this.time * 61) * s, sy = Math.sin(this.time * 47 + 1) * s;
    cam.rotation.set(c.pitch + sy, c.yaw + sx, sx * 0.5, 'YXZ');
    const f = V(), r = V(1, 0, 0); r.set(1, 0, 0).applyEuler(cam.rotation); f.set(0, 0, 1).applyEuler(cam.rotation);
    c.dip = Math.max(0, (c.dip || 0) - dt * 3.2);
    const o = V().set(p.x, c.y + c.up - Math.sin(Math.min(1, c.dip) * Math.PI) * 0.22, p.z), W = this.world, ig = (x) => (a.car && x.owner === a.car) || (x.owner?.type === 'tree' && x.owner.mat === 'wood') || x.owner?.v === 'rail';
    const clear = (from, dir, len, pad) => { if (len < 0.01) return 0; const h = W.raycast(from.x, from.y, from.z, dir.x, dir.y, dir.z, len + pad, ig); return h ? Math.max(0, h.t - pad) : len; };
    if (a.mode !== 'bus') {
      // look over whichever shoulder has room; right against a trunk or an unbroken window the camera stays on this side of it
      const O = V().copy(o), tree = (x) => !(x.owner?.type === 'tree' && x.owner.mat === 'wood');
      const reach = (q) => { const g = V().copy(O).addScaledVector(r, q); let b = Math.min(clear(g, f, c.back, 0.25), clear(V().copy(g).addScaledVector(r, 0.15), f, c.back, 0.2)); const h = W.raycast(g.x, g.y, g.z, f.x, f.y, f.z, b + 0.3, tree); if (h && b - h.t < 1.3) b = Math.max(0, h.t - 0.3); if (a.mode === 'ground') { const w = this.pane(g, f, b); if (w) b = Math.max(0, w - 0.25); } return b; };
      let want = clear(o, r, c.right, 0.22), top = reach(want);
      if (top < Math.min(c.back, 1.7) && a.mode === 'ground' && !aim) for (const q of [0.3, 0, -0.45]) { const s = q < 0 ? -clear(o, V().copy(r).negate(), -q, 0.22) : Math.min(q, want), b = reach(s); if (b > top + 0.35) { top = b; want = s; } }
      c.side = c.side === undefined || a.mode !== 'ground' ? want : c.side + (want - c.side) * (1 - Math.exp(-dt * 12)); const rr = Math.min(c.side, clear(O, r, Math.max(0, c.side), 0.22) || c.side);
      o.addScaledVector(r, rr);
      let b = reach(rr);
      c.b = c.b === undefined || b < c.b ? b : c.b + (b - c.b) * (1 - Math.exp(-dt * 7)); b = Math.min(b, c.b);
      if (scope && c.scope > 0.6) b = 0;
      o.addScaledVector(f, b);
      if (a.mode === 'ground' && c.scope < 0.6) { // squeezed against a wall: rise over the shoulder and keep clear of curtains and frames
        if (b < 1 && !aim) o.y += clear(o, V(0, 1, 0).set(0, 1, 0), (1 - b) * 0.3, 0.2);
        for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = W.raycast(o.x, o.y, o.z, x, 0, z, 0.34, ig); if (h && h.t < 0.34) { o.x -= x * (0.34 - h.t); o.z -= z * (0.34 - h.t); } }
      }
      c.dist = b;
    } else { o.addScaledVector(f, c.back); c.dist = 9; }
    cam.position.copy(o);
    const lo = this.land.heightAt(o.x, o.z) + 0.25;
    if (cam.position.y < lo) cam.position.y = lo;
    if (cam.position.y < 0.3 && lo < 0.3) cam.position.y = 0.3;
    if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    const A2 = this.app.audio.ear; A2.x = cam.position.x; A2.y = cam.position.y; A2.z = cam.position.z; A2.yaw = c.yaw;
  }

  draw(dt) {
    const g = this.gfx, cam = this.cam, md = this.md, fx = this.fx, me = this.me, S = this.storm, f = V();
    this.frame = (this.frame || 0) + 1;
    G.uTime.value = this.time;
    G.uStorm.value.set(S.cur.x, S.cur.z, S.cur.r, S.phase > 0 || S.state === 'move' ? 1 : 0);
    g.resize(); g.updateFrustum();
    cam.getWorldDirection(f);
    f.y = 0; f.normalize();
    const up = Math.max(0, cam.position.y - this.land.heightAt(cam.position.x, cam.position.z));
    g.nearRange = 46;
    g.aimShadow(V().copy(cam.position).addScaledVector(f, 32).setY(Math.min(cam.position.y - 1, cam.position.y - Math.min(up, 60))));
    this.land.update(cam); this.towns.update(cam); for (const q of this.towns.glows) fx.quad(q.x, q.y, q.z, 0.30, 0, 2.0, 1.35, 0.7, 0.5, 0); for (const q of this.towns.lit) { const s = (q.x * 0.37 + q.z * 0.71) % 1; fx.quad(q.x, q.y - 0.02, q.z, q.w, 8, 1, 1, 1, 0.3 + s * 0.2, q.h * 0.62); fx.quad(q.x + 0.04, q.y - 0.02, q.z + 0.03, q.w * 0.6, 8, 1, 1, 1, 0.8 + s * 0.1, q.h * 0.42); fx.quad(q.x, q.y + q.h * 0.4, q.z, q.w * 1.5, 0, 1.5, 0.55, 0.1, 0.35, 0); if (Math.random() < dt * 3) fx.add({ x: q.x + (Math.random() - 0.5) * q.w, y: q.y + q.h * 0.6, z: q.z + (Math.random() - 0.5) * 0.1, vx: (Math.random() - 0.5) * 0.3, vy: 0.9 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.3, g: -0.5, drag: 0.6, life: 0.7 + Math.random() * 0.6, size: 0.012, sh: 0, c: [5, 1.8, 0.3], a: 1 }); }
    if (this.phase === 'lobby') { const w = LOBBY.yaw - 0.7; G.uPL.value[2].set(me.pos.x + Math.sin(w) * 2.6, me.pos.y + 2.3, me.pos.z + Math.cos(w) * 2.6, 6.5); G.uPC.value[2].set(3.4, 2.9, 2.4); } this.nature.update(dt, cam); this.marksL.update(dt, cam, fx); this.aura.update(dt, cam, fx, this.me ? this.indoor(this.me) : 1);
    this.wall.visible = S.phase > 0 || S.state === 'move';
    this.drawBuilds();
    md.begin();
    this.loot.draw(md); this.cars.draw(md); this.drawBus(md); this.drawActors(dt, md);
    const m = (this._m ||= new THREE.Matrix4());
    for (const s of this.shots) if (s.d.splash) { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), s.v.clone().normalize()); m.compose(s.p, q, new THREE.Vector3(1.2, 1.2, 1.2)); md.add('rocketshot', m); }
    if (this.spot) { const p = this.spot, k = 0.75 + Math.sin(this.time * 9) * 0.25; fx.quad(p.x + p.nx * 0.12, p.y, p.z + p.nz * 0.12, 0.2, 3, 1.4 * k, 3 * k, 5, 0.9, 0); fx.quad(p.x + p.nx * 0.12, p.y, p.z + p.nz * 0.12, 0.13, 0, 1.4, 3, 5, 0.8 * k, 0); }
    md.end();
    fx.update(dt, (x, z) => this.world.groundAt(x, z, 400 < 0 ? 0 : cam.position.y + 30, 0.05));
    const U = g.post.u, out = S.outside(me.pos.x, me.pos.z) && me.mode !== 'bus';
    U.uScope.value = this.camS.scope > 0.6 ? 1 : 0;
    U.uHurt.value += ((me.alive ? clamp((35 - me.hp) / 60, 0, 0.5) + Math.max(0, 0.45 - (this.time - me.lastHit)) * 0.9 : 0) - U.uHurt.value) * Math.min(1, dt * 9);
    U.uStormy.value += ((out && !this.over ? 0.8 : 0) - U.uStormy.value) * Math.min(1, dt * 4);
    g.render();
    this.ambience();
  }

  ambience() {
    const a = this.app.audio, me = this.me, c = this.cam.position, S = this.storm, B = this.bus, bd = Math.hypot(B.x0 + B.dx * B.d - c.x, B.y - c.y, B.z0 + B.dz * B.d - c.z), sd = Math.hypot(c.x - S.cur.x, c.z - S.cur.z) - S.cur.r, h = this.land.heightAt(c.x, c.z);
    a.loop('bus', 'l_bus', bd < 200 && B.d < B.len + 200 ? 0.5 * (1 - bd / 200) : 0);
    a.loop('wind', 'l_wind', me.mode === 'dive' ? 0.6 : me.mode === 'glide' ? 0.35 : clamp((c.y - 28) / 60, 0, 0.12));
    a.loop('birds', 'l_birds', me.mode === 'ground' && sd < -20 ? 0.13 : 0); a.loop('sea', 'l_sea', clamp((1.2 - h) / 5, 0, 1) * 0.13); a.loop('storm', 'l_storm', (sd > 0 ? 0.24 : 0.16 * clamp((sd + 14) / 14, 0, 1) ** 2));
    let cd = 99; for (const o of this.loot.boxes) if (!o.opened && o.kind === 'chest') { const d = Math.hypot(o.x - me.pos.x, (o.y - me.pos.y) * 1.6, o.z - me.pos.z); if (d < cd) cd = d; }
    a.loop('chest', 'l_chest', cd < 13 ? 0.4 * (1 - cd / 13) ** 1.3 : 0);
    let e = null, ed = 90; for (const q of this.cars.list) if (q.driver && !q.dead) { const d = Math.hypot(q.pos.x - c.x, q.pos.z - c.z); if (d < ed) { ed = d; e = q; } }
    // the engine climbs through its gears: a low growl at idle fading into a howl near the top of each
    let rv = 0; if (e) { const u = (Math.abs(e.sp) / 27) * (e.boat ? 1.2 : 3.6), k = e.boat ? 0 : Math.min(3, u | 0); rv = clamp(e.boat ? u : (u - k) * 0.62 + (k ? 0.36 : 0) + (e.boosting ? 0.2 : 0), 0, 1.15); }
    this.rev = (this.rev || 0) + (rv - (this.rev || 0)) * 0.12; rv = this.rev;
    const ev = e ? 0.42 * (1 - ed / 90) ** 1.5 : 0;
    a.loop('car', 'l_engine', ev * clamp(1.15 - rv, 0.25, 1), 0.85 + rv * 1.15); a.loop('car2', 'l_rev', ev * clamp(rv * 1.3 - 0.15, 0, 1), 0.62 + rv * 0.72); a.loop('boost', 'l_storm', e && e.boosting ? 0.4 * (1 - ed / 90) : 0, 1.9); a.loop('tire', 'l_tire', e && e.drift > 0.5 && Math.abs(e.sp) > 8 ? 0.3 * (1 - ed / 90) : 0);
    if (sd > -10 && Math.random() < 0.003) a.play('thunder', { x: c.x + 100, y: 100, z: c.z }, 0.8);
  }

  drawBus(md) {
    const B = this.bus;
    if (B.d > B.len + 260 || B.d < -5) return;
    const m = new THREE.Matrix4().makeRotationY(B.yaw).setPosition(B.x0 + B.dx * B.d, B.y + Math.sin(this.time * 0.9) * 0.4, B.z0 + B.dz * B.d), d = Math.hypot(m.elements[12] - this.cam.position.x, m.elements[13] - this.cam.position.y, m.elements[14] - this.cam.position.z) * 0.35;
    md.add('bus', m, null, null, d); md.add('busballoon', m, null, null, d);
    // burners at the back leave two blue trails
    const fx = this.fx, c = Math.cos(B.yaw), s = Math.sin(B.yaw), P = (x, y, z) => [m.elements[12] + x * c + z * s, m.elements[13] + y, m.elements[14] - x * s + z * c];
    for (const x of [-1.72, 1.72]) { const f = 0.85 + Math.random() * 0.3, a = P(x, 1.05, 5.0), b = P(x, 1.05, 5.8), e = P(x, 1.05, 6.9); fx.quad(...a, 0.55 * f, 0, 5, 8, 14, 0.9, 0); fx.quad(...b, 0.42 * f, 0, 1.6, 3.6, 10, 0.8, 0); fx.quad(...e, 0.3 * f, 0, 0.7, 1.4, 6, 0.6, 0); if (d < 60) fx.add({ x: e[0], y: e[1], z: e[2], vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 1.1, size: 0.16, grow: 0.5, sh: 2, c: [0.55, 0.75, 1.3], a: 0.22 }); }
  }

  drawActors(dt, md) {
    const P = this.people, cam = this.cam.position, fr = this.gfx.frustum, sf = this.gfx.sf, s = (this._as ||= new THREE.Sphere()), M4 = (this._am ||= new THREE.Matrix4()), R = (this._ar ||= new THREE.Matrix4()), dist = this.camS.dist ?? 3;
    P.begin();
    s.radius = 1.7;
    for (const a of this.actors) {
      if ((a.mode === 'bus') || (!a.alive && a.deadT > 1.5)) continue;
      if (!a.alive && !a.gonefx && a.deadT > 0.75) { a.gonefx = true; this.fx.burst(a.chest(), 34, { v: 1.8, life: 1.1, size: 0.06, sh: 0, c: [0.4, 2.2, 5], g: -3.5, drag: 1 }); this.app.audio.play('poof', a.pos, 0.7); }
      if (!a.alive && a.deadT > 1.05) continue;
      s.center.set(a.pos.x, a.pos.y + 1, a.pos.z);
      const d = Math.hypot(a.pos.x - cam.x, a.pos.y - cam.y, a.pos.z - cam.z), vis = fr.intersectsSphere(s), shd = d < 60 && sf.intersectsSphere(s);
      if (d > 480 || (!vis && !shd)) { a.body.phase += dt; continue; }
      a.lod = (a.lod || 0) + dt;
      if (d > 90 && a.lod < 0.045 && a.drawn) { /* keep the last pose */ } else { a.look(a.lod); a.lod = 0; }
      const dive = a.body.w.dive;
      s.radius = 1.7;
      if (a.mode === 'car') { M4.copy(a.car.m).multiply(R.makeTranslation(a.car.seat[0], a.car.seat[1], a.car.seat[2])).multiply(R.makeRotationY(Math.PI)); a._sit = 1; } else { M4.makeRotationY(a.yaw + Math.PI); const gl = a.body.w.glide; if (dive > 0.02 || gl > 0.02) { const hang = gl * 5.2 + 0.95; M4.multiply(R.makeTranslation(0, hang, 0)).multiply(R.makeRotationZ((a.bank || 0) * (dive * 0.55 + gl * 0.30))).multiply(R.makeRotationX(dive * (1.36 + (a.dart || 0) * 0.95) + gl * ((a.surge || 0) * 0.16 + Math.sin(this.time * 1.3 + a.pos.x) * 0.03 - Math.max(0, 0.7 - (a.chuteT || 0)) * 0.9))).multiply(R.makeTranslation(0, -hang, 0)); } M4.setPosition(a.pos.x + M4.elements[12], a.pos.y + M4.elements[13], a.pos.z + M4.elements[14]); if (a.k !== 1) M4.multiply(R.makeScale(a.k, a.k, a.k)); }
      const mine = a === this.me && !this.over, hide = mine && (dist < 0.55 || this.camS.scope > 0.6);
      P.draw(a.body, a.outfit, M4, d * (this.camS.fov / 52), { flash: a.flash * 0.6, amb: this.indoor(a), visible: vis && !hide, shadow: shd });
      a.drawn = this.frame;
      if (hide || !a.alive || s.center.distanceTo(cam) > 230) { if (a.gun) a.body.hand(M4, a.body.held); continue; }
      if (a.mode === 'glide') { const G2 = GLIDERS[a.glider] || GLIDERS[0]; const q = a.body.rig.shoulder[1] + 0.40, t = Math.min(1, (a.chuteT || 0) / 0.75), e = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2, fl = 1 + Math.sin(this.time * 9 + a.pos.z) * 0.006; R.copy(M4).multiply(new THREE.Matrix4().makeTranslation(0, q, 0)).multiply(new THREE.Matrix4().makeScale((0.10 + 0.90 * e) * fl, 0.55 + 0.45 * Math.min(1, t * 1.6), 0.25 + 0.75 * e)); md.add('glider', R, [...lin(G2.a), 1], [...lin(G2.b), 1], d * 0.6); continue; }
      const h = a.mode === 'ground' && !a.swim && !a.emote ? a.body.hand(M4, a.body.held) : null;
      if (!h) continue;
      if (a.gun) { md.gun(a.gun, h, d); if (a.gun.tier > 1 && d < 45) this.fx.wisp(h, A.gunInfo[gunModel(a.gun)], a.gun.tier, dt, mine ? (a.aiming ? 0.25 : 1) : 0.8); } else if (a.building) { /* hands free while building */ } else if (a.cur < 0) { const k = PICKS[a.pickSkin] || PICKS[0]; md.add('pickaxe', h, [...lin(k.a), k.m], [...lin(k.b), k.m], d); } else if (a.item) { R.copy(h).multiply(new THREE.Matrix4().makeTranslation(0, -0.1, 0)); md.add(HEALS[a.item.id] ? a.item.id : 'bandage', R, null, null, d); }
    }
    P.end();
  }

  indoor(a) { if ((a.inT = (a.inT || 0) - 1) < 0) { a.inT = 12; const i = Math.floor(a.pos.x / T), k = Math.floor(a.pos.z / T), l = Math.floor((a.pos.y + 0.5) / L); a.inA = this.pieces.get(FLOOR, i, k, l + 1) || this.pieces.get(ROOF, i, k, l + 1) ? 0.7 : 1; } a.inV = (a.inV ?? 1) + ((a.inA ?? 1) - (a.inV ?? 1)) * 0.1; return a.inV; }

  dispose() {
    this.intro?.stop();
    this.stunts?.dispose(); this.marksL?.dispose(); this.aura?.dispose();
    const g = this.gfx;
    for (const sc of [g.scene, g.shadow, g.over]) { const l = [...sc.children]; for (const o of l) { sc.remove(o); o.geometry?.dispose?.(); } }
    // let go of this island's materials and textures, but keep the shared ones
    const keep = new Set(Object.values(A.tex));
    for (const m of matPool.splice(this.mark)) { for (const k in m.uniforms) { const t = m.uniforms[k].value; if (t?.isTexture && !G[k] && !keep.has(t)) t.dispose(); } m.dispose(); }
    this.people.tex?.dispose();
    this.app.audio.quiet();
  }
}
