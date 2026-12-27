// One match from the bus to the last one standing: rules, shooting, building, storm and drawing.
import { claim } from '../world/ruins.js';
import * as THREE from 'three';
import { CAMERA, OUTFITS, NAMES, SKINS, MAP, TILE as T, LVL as L, BUILD } from '../config.js';
import { matPool, G } from '../core/materials.js';
import { makeRng, shuffle, clamp } from '../core/util.js';
import { makeIsland, PLACES } from '../world/island.js';
import { Towns } from '../world/towns.js';
import { Land } from '../world/land.js';
import { Nature } from '../world/nature.js';
import { CollisionWorld } from '../core/physics.js';
import { Pieces, FLOOR } from '../world/kit.js';
import { Stunts } from '../world/stunts.js';
import { Landmarks } from '../world/landmarks.js';
import { Aura } from '../world/aura.js';
import { Nav } from './nav.js';
import { Fx } from './fx.js';
import { Models, Loot } from './loot.js';
import { People } from '../core/people.js';
import { Body } from '../core/anim.js';
import { Cars } from './cars.js';
import { Storm } from './storm.js';
import { Actor } from './actor.js';
import { A } from '../core/assets.js';
import { makeBosses } from './boss.js';
import { Player } from './player.js';
import { START, Intro } from './intro.js';
import { Brain } from './bots.js';
import { Shooting } from './match/shooting.js';
import { Damage } from './match/damage.js';
import { Building } from './match/building.js';
import { CameraWork } from './match/camera.js';
import { Drawing } from './match/drawing.js';

export const lin = (h) => new THREE.Color(h).toArray();
export const LOBBY = { at: { x: 50, z: 10 }, yaw: 1.3 };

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
    claim(tw);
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
  addXp(n) { this.xp = (this.xp || 0) + n; }

  jump(a) {
    if (a.mode !== 'bus') return;
    const B = this.bus;
    a.mode = 'dive'; a.pos.x = B.x0 + B.dx * B.d; a.pos.z = B.z0 + B.dz * B.d; a.pos.y = B.y - 3; a.vel.x = B.dx * 16; a.vel.z = B.dz * 16; a.vel.y = -4;
    if (a === this.me) { this.app.audio.play('whoosh', null, 0.8); this.intro?.stop(); this.phase = 'drop'; this.app.audio.play_music('drop', 0.55); }
  }

  onLand() { this.phase = 'play'; this.app.audio.play_music(null); if (!this.me.gun) this.me.select(-1, true); }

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
Object.assign(Match.prototype, Shooting, Damage, Building, CameraWork, Drawing);
