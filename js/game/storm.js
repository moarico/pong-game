// The closing storm: phases, circles, and who is outside.
import { STORM_START, STORM } from '../config.js';
import { clamp, lerp } from '../core/util.js';

export class Storm {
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
