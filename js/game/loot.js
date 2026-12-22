// Things on the ground: guns, ammo, medicine, materials, chests, ammo boxes and supply drops.
import * as THREE from 'three';
import { A } from '../core/assets.js';
import { Pool } from '../core/pool.js';
import { material, depthMaterial } from '../core/materials.js';
import { WEAPONS, HEALS, AMMO, RARITY, FINISH, SPAWN, ODDS } from '../config.js';
import { gunModel } from './actor.js';

const lin = (h) => new THREE.Color(h).toArray();
export const RC = RARITY.map((r) => lin(r.color));
export const FIN = FINISH.map((f) => [...lin(f.c), f.k]);
export const itemName = (it) => (it.kind === 'gun' ? it.myth || WEAPONS[it.w].name : it.kind === 'heal' ? HEALS[it.id].name : it.kind === 'ammo' ? AMMO[it.id].name : `${it.id[0].toUpperCase()}${it.id.slice(1)}`);
export const itemTier = (it) => (it.kind === 'gun' ? it.tier : it.kind === 'heal' ? HEALS[it.id].rarity : 0);

// coarse copy of a mesh for things seen from afar
export function simplify(g, cell) {
  const p = g.attributes.position.array, ix = g.index.array, map = new Map(), rep = new Uint32Array(p.length / 3), out = [];
  for (let i = 0; i < rep.length; i++) { const k = `${Math.round(p[i * 3] / cell)},${Math.round(p[i * 3 + 1] / cell)},${Math.round(p[i * 3 + 2] / cell)}`; const r = map.get(k); if (r === undefined) { map.set(k, i); rep[i] = i; } else rep[i] = r; }
  for (let i = 0; i < ix.length; i += 3) { const a = rep[ix[i]], b = rep[ix[i + 1]], c = rep[ix[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const o = new THREE.BufferGeometry();
  for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
  o.setIndex(out);
  o.boundingSphere = g.boundingSphere;
  return o;
}

// shared drawing of loose models (guns, props) with per-copy colours
export class Models {
  constructor(gfx) { this.gfx = gfx; this.mat = material('prop', {}, {}, { side: THREE.DoubleSide }); this.dep = depthMaterial('prop', {}, {}, { side: THREE.DoubleSide }); this.gear = material('gear', {}, { uCT: { value: A.tex.gt }, uCM: { value: A.tex.gm }, uNoise: { value: A.tex.noise } }, { side: THREE.DoubleSide }); this.p = new Map(); this.low = new Map(); }

  pool(n, low) {
    const k = low ? `${n}~~${low}` : n;
    let q = this.p.get(k);
    if (!q) {
      let g = A.guns[n] || A.geo[n];
      const mat = g.gear ? this.gear : this.mat;
      if (low && g.gear) g = A.guns[`${n}_${low}`] || A.geo[`${n}_${low}`] || A.geo[`${n}~`] || g;
      else if (low) g = A.guns[n] ? (this.low.get(n) || this.low.set(n, simplify(g, 0.016)).get(n)) : A.geo[`${n}~`] || g;
      this.p.set(k, (q = new Pool(this.gfx, g, mat, this.dep, 8, { tint: true })));
      q.begin();
    }
    return q;
  }

  begin() { for (const q of this.p.values()) q.begin(); }
  add(n, m, a, b, d = 0) { const s = n === 'bus' ? 9 : /^(jet|speed)/.test(n) ? 3 : 1; this.pool(n, d < (A.guns[n] ? 7 : 14) * s ? 0 : d < 26 * s || !(A.guns[n] || A.geo[n]).gear ? 1 : 2).add(m, a, b); }
  gun(it, m, d = 0) { const n = gunModel(it), f = FIN[it.tier]; this.add(n, m, null, f, d); const p = `${n}_pump`; if (A.guns[p]) this.add(p, m, null, f, d); }
  end() { for (const q of this.p.values()) q.end(); }
}

const TILT = new THREE.Matrix4().makeRotationX(0.16);
const PROP = { bandage: 'bandage', medkit: 'medkit', mini: 'mini', big: 'big', light: 'ammo_light', medium: 'ammo_medium', heavy: 'ammo_heavy', shells: 'ammo_shells', rockets: 'ammo_rockets', wood: 'mat_wood', stone: 'mat_stone', metal: 'mat_metal' };
export class Loot {
  constructor(M) { this.M = M; this.items = []; this.boxes = []; this.t = 0; this.drops = []; this.fly = []; }

  roll(where) {
    const r = this.M.rng, w = r.weighted(Object.values(SPAWN)), k = Object.keys(SPAWN)[w], d = WEAPONS[k];
    let t = r.weighted(ODDS[where]);
    t = Math.max(d.tiers[0], Math.min(d.tiers[1], t));
    return { kind: 'gun', w: k, tier: t, ammo: d.mag };
  }

  heal(good) { const r = this.M.rng, id = ['bandage', 'mini', 'medkit', 'big'][r.weighted(good ? [15, 35, 20, 30] : [38, 34, 14, 14])]; return { kind: 'heal', id, n: HEALS[id].give }; }
  ammoFor(it) { const id = WEAPONS[it.w].ammo; return { kind: 'ammo', id, n: AMMO[id].give }; }

  spawn(it, x, y, z, pop) { const o = { it, x, y, z, vx: 0, vy: 0, vz: 0, rest: !pop, rot: Math.random() * 6 }; if (pop) { const a = Math.random() * 6.28, s = 1.6 + Math.random() * 1.6; o.vx = Math.cos(a) * s; o.vz = Math.sin(a) * s; o.vy = 4.5; } this.items.push(o); return o; }

  seed(towns) {
    const r = this.M.rng, W = this.M.world, L = this.M.land;
    for (const s of towns.floorLoot) { if (r() < 0.2) continue; const y = Math.max(s.y, L.heightAt(s.x, s.z)), t = r(); if (t < 0.62) { const g = this.roll('floor'); this.spawn(g, s.x, y, s.z); this.spawn(this.ammoFor(g), s.x + 0.7, y, s.z + 0.2); } else if (t < 0.88) this.spawn(this.heal(false), s.x, y, s.z); else this.spawn({ kind: 'mat', id: r.pick(['wood', 'stone', 'metal']), n: 30 }, s.x, y, s.z); }
    for (const c of towns.chests) if (r() < 0.8) this.box('chest', c);
    for (const c of towns.ammo) if (r() < 0.75) this.box('ammo', c);
    void W;
  }

  box(kind, c) { const o = { type: 'box', kind, x: c.x, y: c.y, z: c.z, rot: c.rot, open: 0, opened: false, hp: 120 }, w = 0.55; o.col = this.M.world.box(c.x - w, c.y - 0.2, c.z - w, c.x + w, c.y + 0.6, c.z + w, o); this.boxes.push(o); return o; }

  openBox(o, by) {
    if (o.opened) return;
    o.opened = true;
    const M = this.M, f = { x: o.x - Math.sin(o.rot) * 0.5, z: o.z - Math.cos(o.rot) * 0.5 }, out = (it) => { const q = this.spawn(it, f.x, o.y + 0.6, f.z, true); if (o.kind !== 'supply') { const a = Math.atan2(-Math.sin(o.rot), -Math.cos(o.rot)) + (Math.random() - 0.5) * 1.9, s = 1.2 + Math.random() * 1.5; q.vx = Math.sin(a) * s; q.vz = Math.cos(a) * s; } };
    M.app.audio.play(o.kind === 'ammo' ? 'ammobox' : 'chest', o, 1);
    if (by) { by.chests++; if (by === M.me) M.addXp(20); }
    if (o.kind === 'ammo') { for (const id of M.rng() < 0.18 ? ['rockets', 'medium'] : [M.rng.pick(['light', 'medium', 'shells']), M.rng.pick(['medium', 'heavy', 'light'])]) out({ kind: 'ammo', id, n: AMMO[id].give }); } else {
      const g = this.roll(o.kind === 'supply' ? 'supply' : 'chest');
      out(g); out(this.ammoFor(g)); out(this.heal(true)); out({ kind: 'mat', id: M.rng.pick(['wood', 'stone', 'metal']), n: 30 });
      if (o.kind === 'supply') { const h = this.roll('supply'); out(h); out(this.ammoFor(h)); }
      M.fx.burst({ x: o.x, y: o.y + 0.5, z: o.z }, 26, { v: 2.6, life: 0.9, size: 0.05, sh: 0, c: [6, 4, 1], g: 2, up: 2 });
      if (g.tier >= 3) M.app.audio.play('rare', o, 0.8);
    }
  }

  dropAll(a) {
    const p = a.pos, y = p.y + 0.9;
    for (const s of a.slots) if (s) this.spawn(s, p.x, y, p.z, true);
    for (const id in a.ammo) if (a.ammo[id] > 0) this.spawn({ kind: 'ammo', id, n: Math.min(a.ammo[id], AMMO[id].give * 3) }, p.x, y, p.z, true);
    for (const id in a.mats) if (a.mats[id] > 0) this.spawn({ kind: 'mat', id, n: a.mats[id] }, p.x, y, p.z, true);
    a.slots = [null, null, null, null, null];
  }

  supply(x, z) { const g = this.M.world.groundAt(x, z, 400, 0.4), o = { type: 'box', kind: 'supply', x, y: g + 130, z, rot: Math.random() * 6, open: 0, opened: false, fall: true, g, hp: 260 }; this.boxes.push(o); this.drops.push(o); return o; }

  take(o, a) {
    const i = this.items.indexOf(o);
    if (i < 0) return;
    this.items.splice(i, 1);
    const old = a.give(o.it), t = itemTier(o.it);
    if (a === this.M.me) this.fly.push({ it: { ...o.it }, x: o.x, y: o.y + 0.4, z: o.z, t: 0, a, rot: o.rot });
    if (t > 0 || o.it.kind === 'gun') { const c = RC[t]; this.M.fx.burst({ x: o.x, y: o.y + 0.45, z: o.z }, 6 + t * 5, { v: 1.8 + t * 0.3, life: 0.6, size: 0.035, sh: 0, c: c.map((v) => v * 5 + 0.2), g: -1.5, drag: 2.5 }); }
    if (old) this.spawn(old, a.pos.x, a.pos.y + 0.9, a.pos.z, true);
    if (a === this.M.me) { this.M.app.audio.play(o.it.kind === 'gun' ? 'pickgun' : 'pickup', null, 0.5); if (o.it.kind === 'gun' && o.it.tier >= 3) this.M.app.audio.play('rare', null, 0.4); this.M.hud.got(o.it); } else a.sound('pickup', 0.4);
  }

  update(dt) {
    this.t += dt;
    const M = this.M, W = M.world;
    for (let i = this.fly.length - 1; i >= 0; i--) if ((this.fly[i].t += dt * 4.2) >= 1) this.fly.splice(i, 1);
    for (const o of this.items) {
      if (o.rest) { if (((this.t * 2) | 0) !== o.chk && (o.chk = (this.t * 2) | 0) % 2 === 0) { const g = W.groundAt(o.x, o.z, o.y + 0.3, 0.05); if (o.y - g > 0.25) { o.rest = false; o.vx = o.vz = o.vy = 0; } } continue; }
      o.vy -= 15 * dt;
      const nx = o.x + o.vx * dt, nz = o.z + o.vz * dt;
      if (!W.overlapsBox(nx - 0.12, o.y + 0.1, nz - 0.12, nx + 0.12, o.y + 0.35, nz + 0.12)) { o.x = nx; o.z = nz; } else o.vx = o.vz = 0;
      o.y += o.vy * dt;
      const g = Math.max(W.groundAt(o.x, o.z, o.y + 0.5, 0.05), -0.2);
      if (o.y <= g) { o.y = g; o.rest = true; }
    }
    for (const o of this.boxes) {
      if (o.fall) { o.y -= dt * 4.6; o.rot += dt * 0.15; if (o.y <= o.g) { o.y = o.g; o.fall = false; o.col = W.box(o.x - 0.8, o.y, o.z - 0.8, o.x + 0.8, o.y + 1.6, o.z + 0.8, o); M.app.audio.play('land', o, 1); } }
      if (o.opened && o.open < 1) o.open = Math.min(1, o.open + dt * 3.2);
    }
    // small things are picked up by walking over them
    for (const a of M.actors) if (a.alive && a.mode === 'ground') for (let i = this.items.length - 1; i >= 0; i--) { const o = this.items[i], k = o.it.kind; if (!o.rest || (k !== 'ammo' && k !== 'mat' && k !== 'heal')) continue; if (Math.abs(o.x - a.pos.x) < 1.1 && Math.abs(o.z - a.pos.z) < 1.1 && Math.abs(o.y - a.pos.y) < 1.3) { if (k === 'heal' && !a.slots.some((s) => s && s.kind === 'heal' && s.id === o.it.id && s.n + o.it.n <= HEALS[o.it.id].stack)) continue; this.take(o, a); } }
  }

  draw(md) {
    const M = this.M, p = M.cam.position, fr = M.gfx.frustum, s = (this._s ||= new THREE.Sphere()), m = (this._m ||= new THREE.Matrix4()), r = (this._r ||= new THREE.Matrix4()), fx = M.fx;
    s.radius = 1;
    for (const o of this.items) {
      const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
      if (d > 95) continue;
      s.center.set(o.x, o.y + 0.4, o.z);
      if (!fr.intersectsSphere(s)) continue;
      const t = itemTier(o.it), c = RC[t], y = o.y + 0.5 + Math.sin(this.t * 2.2 + o.rot) * 0.06, a = o.rot + this.t * 0.9;
      m.makeRotationY(a);
      if (o.it.kind === 'gun') { r.makeScale(1.3, 1.3, 1.3); m.multiply(r).multiply(TILT).setPosition(o.x, y, o.z); md.gun(o.it, m, d); } else { const n = PROP[o.it.id], k = o.it.kind === 'mat' ? 1.1 : o.it.kind === 'ammo' ? 1 : 1.35; r.makeScale(k, k, k); m.multiply(r).setPosition(o.x, y - 0.24, o.z); md.add(n, m, null, null, d); }
      if (o.rest && (o.it.kind === 'gun' || o.it.kind === 'heal')) { // a mark on the floor in the rarity's colour, a faint shaft from rare up, slow sparks from epic up
        const gun = o.it.kind === 'gun', p1 = 0.85 + Math.sin(this.t * 2.6 + o.rot) * 0.15, k = (gun ? 0.75 : 0.5) + t * 0.22;
        fx.quad(o.x, o.y + 0.045, o.z, gun ? 0.62 : 0.4, 7, c[0] * k * 1.7, c[1] * k * 1.7, c[2] * k * 1.7, 0.75 * p1, 0, this.t * 0.7 + o.rot);
        if (t >= 2 && gun) fx.quad(o.x, o.y + 0.03, o.z, 0.10 + t * 0.03, 6, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, 0.12 + (t - 2) * 0.09, 0.8 + (t - 2) * 0.9);
        if (t >= 3 && d < 40 && Math.random() < 0.10 * (t - 1)) { const q = Math.random() * 6.28, rr = 0.25 + Math.random() * 0.35; fx.add({ x: o.x + Math.cos(q) * rr, y: o.y + 0.1, z: o.z + Math.sin(q) * rr, vx: 0, vy: 0.5 + Math.random() * 0.4, vz: 0, g: 0, drag: 0, life: 1.3, size: 0.022, sh: 0, c: [c[0] * 6 + 0.4, c[1] * 6 + 0.4, c[2] * 6 + 0.4], a: 0.9 }); }
      }
    }
    for (const o of this.fly) { // what was just picked up flies into the bag
      const k = o.t * o.t * (3 - 2 * o.t), q = o.a.chest(), s2 = 1.3 * (1 - k * 0.75);
      m.makeRotationY(o.rot + this.t * 0.9 + k * 5).multiply(r.makeScale(s2, s2, s2)).setPosition(o.x + (q.x - o.x) * k, o.y + (q.y - o.y) * k + Math.sin(k * 3.14) * 0.35, o.z + (q.z - o.z) * k);
      if (o.it.kind === 'gun') md.gun(o.it, m, 3); else md.add(PROP[o.it.id], m, null, null, 3);
    }
    for (const o of this.boxes) {
      const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
      if (d > (o.kind === 'supply' ? 900 : 90)) continue;
      s.center.set(o.x, o.y + 0.4, o.z); s.radius = o.kind === 'supply' ? 6 : 1;
      if (!fr.intersectsSphere(s)) { s.radius = 1; continue; }
      s.radius = 1;
      m.makeRotationY(o.rot).setPosition(o.x, o.y, o.z);
      if (o.kind === 'chest') {
        md.add('chest', m, null, null, d);
        r.makeRotationX(o.open * -1.9).setPosition(...A.geo.chest_lid.info.at);
        md.add('chest_lid', m.clone().multiply(r), null, null, d);
        if (!o.opened) { const g = 0.75 + Math.sin(this.t * 3) * 0.2; fx.quad(o.x, o.y + 0.4, o.z, 1.1, 0, 1.5 * g, 0.85 * g, 0.18 * g, 0.34, 0); fx.quad(o.x, o.y + 0.03, o.z, 0.82, 7, 2.6 * g, 1.5 * g, 0.35 * g, 0.6, 0, this.t * 0.4); if (d < 25 && Math.random() < 0.12) fx.add({ x: o.x + (Math.random() - 0.5) * 1.1, y: o.y + 0.4, z: o.z + (Math.random() - 0.5) * 0.5, vx: 0, vy: 0.45, vz: 0, g: 0, drag: 0, life: 1.1, size: 0.02, sh: 0, c: [6, 4, 1], a: 0.9 }); } else if (o.open < 1) fx.quad(o.x, o.y + 0.5, o.z, 1.6, 0, 6, 4, 1.2, 0.8 * (1 - o.open), 0);
      } else if (o.kind === 'ammo') { if (!o.opened) md.add('ammobox', m, null, null, d); } else { if (!o.opened) md.add('supply', m, null, null, d); if (!o.opened && o.y > o.g + 0.3) { m.setPosition(o.x, o.y + 3.4, o.z); md.add('balloon', m, null, null, d); } if (!o.opened) fx.quad(o.x, o.y, o.z, 0.5, 6, 0.4, 1.2, 3, 0.5, 40); }
    }
  }

  // the thing a player would pick up or open right now
  near(a) {
    let best = null, bd = 2.5;
    const f = [-Math.sin(a.yaw), -Math.cos(a.yaw)], score = (o, y) => { const dx = o.x - a.pos.x, dz = o.z - a.pos.z, d = Math.hypot(dx, dz); if (d > 2.5 || Math.abs(y - a.pos.y) > 1.7) return 9; return d - (dx * f[0] + dz * f[1]) / Math.max(d, 0.2) * 0.7 + 0.5; };
    for (const o of this.items) if (o.rest && o.it.kind !== 'ammo' && o.it.kind !== 'mat') { const q = score(o, o.y); if (q < bd && this.open(a, o, o.y)) { bd = q; best = { item: o }; } }
    for (const o of this.boxes) if (!o.opened && !o.fall) { const q = score(o, o.y) - 0.5; if (q < bd && this.open(a, o, o.y)) { bd = q; best = { box: o }; } }
    return best;
  }

  // nothing solid between the hand and the thing
  open(a, o, y) { const e = { x: a.pos.x, y: a.pos.y + 1.3, z: a.pos.z }, d = { x: o.x - e.x, y: y + 0.45 - e.y, z: o.z - e.z }, l = Math.hypot(d.x, d.y, d.z) || 1; return !this.M.world.raycast(e.x, e.y, e.z, d.x / l, d.y / l, d.z / l, l - 0.2, (c) => !c.owner || c.owner.t === undefined || c.owner.t === 0); }
}
