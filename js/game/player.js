// Turns keys, mouse and controller into what the player's character does, including aim assist.
import { CAMERA, WEAPONS, MATS } from '../config.js';
import { clamp, wrapAngle, angleTo } from '../core/util.js';

const NONE = {}, NOKEYS = new Set();
const PIECES = ['wall', 'floor', 'ramp', 'roof'];
export class Player {
  constructor(M) { this.M = M; this.look = { x: 0, y: 0 }; this.sprint = false; this.crouch = false; this.assist = null; this.idleLook = 0; this.near = null; this.nt = 0; this.turbo = 0; }

  hit(...n) { const i = this.M.app.input; return n.some((k) => i.down.has(k) || i.padDown.has(k)); }

  update(dt) {
    const M = this.M, a = M.me, I = a.I, inp = M.app.input, S = M.app.settings, c = M.camS, pad = inp.block ? NONE : inp.pad, K = inp.block ? NOKEYS : inp.keys, usingPad = inp.device === 'pad';
    I.press = I.press2 = I.jump = I.slide = false;
    // ---------- looking ----------
    const zoom = c.fov / 52;
    let yaw = 0, pitch = 0;
    const ms = 0.0021 * S.sens * (a.aiming ? S.aimSens * Math.max(0.3, zoom) : 1);
    yaw -= inp.mx * ms; pitch -= inp.my * ms * (S.invert ? -1 : 1);
    if (inp.edge && inp.free && !inp.locked && !usingPad) yaw -= inp.edge * 2.6 * dt; // mouse not captured: resting at the side of the window keeps turning
    const slow = usingPad ? this.aimAssist(dt, a) : 1;
    const rate = 3.7 * S.padSens * (a.aiming ? 0.62 * S.aimSens * Math.max(0.35, zoom) : a.building ? 1.25 : 1) * slow, edge = Math.hypot(inp.rx, inp.ry) > 0.97 && !a.aiming ? (this.boost = Math.min(1, (this.boost || 0) + dt * 2.5)) : (this.boost = 0);
    yaw -= inp.rx * rate * (1 + edge * 0.45) * dt; pitch -= inp.ry * rate * 0.72 * dt * (S.invert ? -1 : 1);
    if (!M.over) { c.yaw = wrapAngle(c.yaw + yaw); c.pitch = clamp(c.pitch + pitch, -1.45, 1.4); }
    this.idleLook = yaw || pitch ? 0 : this.idleLook + dt;
    if (!a.alive || M.over) { I.mx = I.mz = 0; I.fire = I.aim = I.sprint = false; return; }
    // ---------- moving ----------
    let x = (K.has('right') ? 1 : 0) - (K.has('left') ? 1 : 0) + inp.lx, z = (K.has('fwd') ? 1 : 0) - (K.has('back') ? 1 : 0) - inp.ly;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
    I.mx = x * k - z * s; I.mz = -x * s - z * k;
    a.yaw = c.yaw; a.pitch = c.pitch;
    if (this.hit('jump', 'A')) { if (a.mode === 'bus') { if (M.doors) M.jump(a); } else { I.jump = true; this.jb = 0.14; } }
    // a jump pressed just before landing still counts
    if (this.jb > 0) { this.jb -= dt; if (a.mode === 'ground' && a.ground) { I.jump = true; this.jb = 0; } }
    if (a.emote > 0 && (l > 0.2 || I.jump)) a.emote = 0;

    if (a.mode === 'car') { this.drive(dt, a, x, z); return; }
    if (this.hit('L3')) this.sprint = !this.sprint;
    if (l < 0.3 || z < 0.1) this.sprint = false;
    I.sprint = (K.has('sprint') !== !!S.autoSprint && l > 0 && z > 0) || this.sprint || (usingPad && S.autoSprint && z > 0.85);
    if (I.fire || I.aim) I.sprint = false;
    if (this.hit('R3', 'crouch')) { if (a.sprinting || Math.hypot(a.vel.x, a.vel.z) > 6) { I.slide = true; this.crouch = true; this.slid = true; } else this.crouch = !this.crouch; }
    if (this.crouch && !usingPad && !S.toggleCrouch && !K.has('crouch')) this.crouch = false;
    if (this.slid && a.slideT <= 0 && !I.slide) { this.slid = false; if (I.sprint) this.crouch = false; }
    if (I.jump) this.crouch = false;
    I.crouch = this.crouch; I.slideHeld = this.crouch;
    if (a.mode !== 'ground') { I.fire = I.aim = false; return; }

    // ---------- what is in reach ----------
    if ((this.nt -= dt) < 0) { this.nt = 0.08; const n = M.loot.near(a), car = M.cars.near(a); this.near = n || (car ? { car } : null); }
    const X = inp.padDown.has('X');
    if (this.near && (inp.down.has('use') || X)) this.use();
    else if (this.hit('reload', 'X') && !(a.building && X)) a.startReload();

    // ---------- choosing what to hold ----------
    for (let i = 0; i < 5; i++) if (inp.down.has(`s${i}`)) { if (a.slots[i]) a.select(i); }
    if (inp.wheel) this.cycle(a, Math.sign(inp.wheel));
    if (this.hit('pick', 'Y')) { if (a.cur < 0 && !a.building) { const q = a.slots[a.last] ? a.last : a.slots.findIndex(Boolean); if (q >= 0) a.select(q); } else a.select(-1); }
    if (this.hit('drop') && a.item) { M.loot.spawn(a.item, a.pos.x, a.pos.y + 0.9, a.pos.z, true); a.slots[a.cur] = null; a.cur = -1; a.reloadT = a.healT = -1; }
    for (const p of PIECES) if (inp.down.has(p)) { if (!a.building) this.startBuild(a); a.sel = p; this.want = true; M.app.audio.play('hover', null, 0.4); }
    if (this.hit('build', 'B')) { if (a.building) { a.building = false; a.equipT = 0.2; } else this.startBuild(a); }

    if (a.building) {
      I.fire = I.aim = false;
      if (inp.mdown.has(2) || X) { a.mat = MATS[(MATS.indexOf(a.mat) + 1) % 3]; M.app.audio.play('click', null, 0.4); }
      if (this.hit('edit', 'right')) M.edit(a);
      let go = inp.mdown.has(0), hold = inp.mouse[0];
      for (const [b, p] of [['RT', 'wall'], ['RB', 'floor'], ['LT', 'ramp'], ['LB', 'roof']]) { if (inp.padDown.has(b)) { a.sel = p; go = true; } if (pad[b] && a.sel === p) hold = true; }
      this.turbo -= dt;
      if (go || (hold && this.turbo <= 0)) { if (M.placeAt(a, a.sel, c.yaw, c.pitch)) { this.turbo = 0.14; inp.rumble(0.2, 0.3, 40); } else if (go) this.turbo = 0.05; }
      return;
    }
    if (inp.padDown.has('RB')) this.cycle(a, 1);
    if (inp.padDown.has('LB')) this.cycle(a, -1);
    if (this.hit('edit')) M.edit(a);
    if (this.hit('emote', 'down')) a.emote = a.emote > 0 ? 0 : 5;
    if (S.toggleAim) { if (inp.mdown.has(2)) this.aimOn = !this.aimOn; if (!a.gun || a.reloadT >= 0 || K.has('sprint')) this.aimOn = false; } else this.aimOn = false;
    I.fire = inp.mouse[0] || !!pad.RT; I.aim = (S.toggleAim ? this.aimOn : inp.mouse[2]) || !!pad.LT;
    I.press = inp.mdown.has(0) || inp.padDown.has('RT');
    // the same for a trigger pulled a moment before the gun is ready again
    if (I.press) { this.fb = 0.18; this.fs = a.lastShot; }
    if (this.fb > 0) { this.fb -= dt; if (a.lastShot !== this.fs) this.fb = 0; else if (a.def && !a.def.auto && a.gun.ammo > 0) I.press = true; }
    I.press2 = inp.mdown.has(2) || inp.padDown.has('LT');
    if (inp.padDown.has('LT') && a.gun) this.snap = 0.16;
    if (I.fire) { a.emote = 0; I.sprint = false; this.sprint = false; if (a.sprinting) a.equipT = Math.max(a.equipT, 0.05); }
  }

  startBuild(a) { a.building = true; if (a.cur >= 0) a.last = a.cur; a.reloadT = a.healT = -1; this.M.app.audio.play('equip', null, 0.3); }

  // left and right step through the bag and the pickaxe
  cycle(a, d) { let i = a.building ? a.last : a.cur; for (let n = 0; n < 7; n++) { i += d; if (i > 4) i = -1; if (i < -1) i = 4; if (i === -1 || a.slots[i]) break; } a.select(i); }

  use() {
    const n = this.near, M = this.M, a = M.me;
    if (n.item) M.loot.take(n.item, a); else if (n.box) { M.loot.openBox(n.box, a); a.act = { n: 'Interact', t: 0, T: 0.45, s: 1.6, upper: true }; } else if (n.car) M.cars.enter(a, n.car);
    this.near = null;
  }

  drive(dt, a, x, z) {
    const M = this.M, inp = M.app.input, I = a.I, c = M.camS, car = a.car, pad = inp.block ? NONE : inp.pad;
    I.gas = inp.device === 'pad' ? (pad.RT ? 1 : 0) - (pad.LT ? 1 : 0) || (Math.abs(z) > 0.6 ? z : 0) : z;
    I.turn = x; I.brake = (!inp.block && inp.keys.has('jump')) || !!pad.A; I.boost = (!inp.block && inp.keys.has('sprint')) || !!pad.B || !!pad.RB; I.hop = this.hit('crouch', 'LB'); I.fire = I.aim = false;
    if (this.hit('use', 'X')) { M.cars.exit(a); return; }
    if (this.hit('emote', 'R3')) M.app.audio.play('horn', car.pos, 0.6, 1.5);
    a.yaw = car.yaw;
    if (this.idleLook > 0.7 && Math.abs(car.sp) > 3) { const w = car.sp < -2 ? car.yaw + Math.PI : car.yaw; c.yaw = wrapAngle(c.yaw + wrapAngle(w - c.yaw) * Math.min(1, dt * 2.6)); c.pitch += (-0.12 - c.pitch) * Math.min(1, dt * 1.6); }
  }

  // slows the stick near a target, follows its movement a little, and settles on it when aiming starts
  aimAssist(dt, a) {
    const M = this.M, S = M.app.settings, inp = M.app.input, c = M.camS;
    this.snap = Math.max(0, (this.snap || 0) - dt);
    if (S.assist <= 0 || !a.gun || a.mode !== 'ground') { this.target = null; return 1; }
    const o = M.cam.position, max = a.gun.w === 'sniper' ? 140 : 70;
    let best = null, bs = 1;
    for (const t of M.actors) {
      if (t === a || !t.alive || t.mode === 'bus') continue;
      const h = t.chest(), d = Math.hypot(h.x - o.x, h.z - o.z);
      if (d > max || d < 1.5) continue;
      const y = wrapAngle(angleTo(o.x, o.z, h.x, h.z) - c.yaw), p = Math.atan2(h.y - o.y, d) - c.pitch, w = 0.055 + 0.75 / d, ht = 0.05 + 1.0 / d, q = Math.max(Math.abs(y) / (w * 1.7), Math.abs(p) / (ht * 1.7));
      if (q < bs) { bs = q; best = { t, d, y, p, w, ht }; }
    }
    if (best) { this.losT = (this.losT || 0) - dt; if (this.losFor !== best.t || this.losT < 0) { this.losFor = best.t; this.losT = 0.12; const h = best.t.chest(); this.losOk = M.world.los(o.x, o.y, o.z, h.x, h.y + 0.2, h.z, M.seeThrough); } if (!this.losOk) best = null; }
    const was = this.target;
    this.target = best;
    if (!best) return 1;
    const inside = clamp(1.6 - bs * 1.7, 0, 1), k = S.assist * inside;
    // follow
    if (was && was.t === best.t && (Math.abs(inp.lx) + Math.abs(inp.ly) + Math.abs(inp.rx) + Math.abs(inp.ry) > 0.05 || a.I.fire)) { const dy = clamp(wrapAngle(best.y + c.yaw - this.ay), -0.1, 0.1), dp = clamp(best.p + c.pitch - this.ap, -0.1, 0.1), f = (a.aiming ? 0.58 : 0.42) * k; c.yaw = wrapAngle(c.yaw + dy * f); c.pitch += dp * f * 0.7; }
    this.ay = wrapAngle(best.y + c.yaw); this.ap = best.p + c.pitch;
    // settle
    if (this.snap > 0) { const f = Math.min(1, dt * 15) * S.assist; c.yaw = wrapAngle(c.yaw + best.y * f); c.pitch += best.p * f * 0.8; } else if (a.I.fire && a.aiming) { const f = Math.min(1, dt * 1.8) * k; c.yaw = wrapAngle(c.yaw + best.y * f); }
    return 1 - 0.5 * k;
  }
}
void CAMERA; void WEAPONS;
