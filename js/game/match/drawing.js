// Draws everyone, the bus and the storm wall, and sets the mood of the light.
import { SKY } from '../../world/aura.js';
import * as THREE from 'three';
import { GLIDERS, PICKS, HEALS, TILE as T, LVL as L } from '../../config.js';
import { custom, G } from '../../core/materials.js';
import { A } from '../../core/assets.js';
import { LOBBY, lin } from '../match.js';
import { clamp } from '../../core/util.js';
import { gunModel } from '../actor.js';
import { FLOOR, ROOF } from '../../world/kit.js';

export const V = () => new THREE.Vector3();

export const Drawing = {
  // ---------- the storm wall ----------
  makeStormWall() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true);
    const m = custom(`varying vec3 vW; varying vec2 vQ; void main() { vQ = uv; vW = vec3(position.x * uStorm.z + uStorm.x, (position.y + .5) * 330. - 20., position.z * uStorm.z + uStorm.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, `
      varying vec3 vW; varying vec2 vQ; uniform sampler2D uNoise; void main() { float arc = vQ.x * 6.283 * uStorm.z; vec2 u = vec2(arc * .006, vW.y * .008); float n = texture2D(uNoise, u + uTime * vec2(.006, -.018)).r * .6 + texture2D(uNoise, u * 2.7 + uTime * vec2(-.012, -.03)).g * .4; float b = pow(1. - abs(fract(n * 3. + uTime * .05) * 2. - 1.), 6.); float d = length(vW - cameraPosition); float a = (.42 + .4 * smoothstep(.35, .75, n) * smoothstep(420., 60., d)) * smoothstep(230., 20., vW.y) * smoothstep(1.5, 9., d) * mix(1., .55, smoothstep(80., 420., d)); vec3 c = mix(vec3(.24, .05, .55), vec3(.62, .28, 1.25), n) + vec3(.8, .5, 1.8) * b * .35; gl_FragColor = vec4(tone(c), a * .85); }`, { uNoise: { value: A.tex.noise } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.wall = new THREE.Mesh(g, m); this.wall.frustumCulled = false; this.wall.matrixAutoUpdate = false; this.gfx.over.add(this.wall); this.wall.renderOrder = 3;
  },

  draw(dt) {
    const g = this.gfx, cam = this.cam, md = this.md, fx = this.fx, me = this.me, S = this.storm, f = V();
    this.frame = (this.frame || 0) + 1;
    G.uTime.value = this.time;
    G.uStorm.value.set(S.cur.x, S.cur.z, S.cur.r, S.phase > 0 || S.state === 'move' ? 1 : 0);
    g.resize(); g.updateFrustum();
    cam.getWorldDirection(f);
    f.y = 0; f.normalize();
    const up = Math.max(0, cam.position.y - (this.land.onIsle(cam.position) ? SKY.y : this.land.heightAt(cam.position.x, cam.position.z)));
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
  },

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
  },

  drawBus(md) {
    const B = this.bus;
    if (B.d > B.len + 260 || B.d < -5) return;
    const m = new THREE.Matrix4().makeRotationY(B.yaw).setPosition(B.x0 + B.dx * B.d, B.y + Math.sin(this.time * 0.9) * 0.4, B.z0 + B.dz * B.d), d = Math.hypot(m.elements[12] - this.cam.position.x, m.elements[13] - this.cam.position.y, m.elements[14] - this.cam.position.z) * 0.35;
    md.add('bus', m, null, null, d); md.add('busballoon', m, null, null, d);
    // burners at the back leave two blue trails
    const fx = this.fx, c = Math.cos(B.yaw), s = Math.sin(B.yaw), P = (x, y, z) => [m.elements[12] + x * c + z * s, m.elements[13] + y, m.elements[14] - x * s + z * c];
    for (const x of [-1.72, 1.72]) { const f = 0.85 + Math.random() * 0.3, a = P(x, 1.05, 5.0), b = P(x, 1.05, 5.8), e = P(x, 1.05, 6.9); fx.quad(...a, 0.55 * f, 0, 5, 8, 14, 0.9, 0); fx.quad(...b, 0.42 * f, 0, 1.6, 3.6, 10, 0.8, 0); fx.quad(...e, 0.3 * f, 0, 0.7, 1.4, 6, 0.6, 0); if (d < 60) fx.add({ x: e[0], y: e[1], z: e[2], vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 1.1, size: 0.16, grow: 0.5, sh: 2, c: [0.55, 0.75, 1.3], a: 0.22 }); }
  },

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
  },

  indoor(a) { if ((a.inT = (a.inT || 0) - 1) < 0) { a.inT = 12; const i = Math.floor(a.pos.x / T), k = Math.floor(a.pos.z / T), l = Math.floor((a.pos.y + 0.5) / L); a.inA = this.pieces.get(FLOOR, i, k, l + 1) || this.pieces.get(ROOF, i, k, l + 1) ? 0.7 : 1; } a.inV = (a.inV ?? 1) + ((a.inA ?? 1) - (a.inV ?? 1)) * 0.1; return a.inV; },
};
