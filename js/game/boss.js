// Three guarded bosses. Each holds one place, fights whoever comes near, slams the ground, and drops a one-of-a-kind weapon.
import { WEAPONS, HEALS, BOSSES } from '../config.js';
import { Actor } from './actor.js';
import { Brain } from './bots.js';
import { OUTFITS } from '../config.js';

const SKILLED = { react: 0.35, err: 2.3, track: 7, pause: 0.5, build: 0 };
class Warden extends Brain {
  constructor(a, M, home) { super(a, M, home); this.home = home; this.k = { ...this.k, ...SKILLED, err: SKILLED.err + (2 - M.diff) * 1.1 }; this.skill = 1.1; this.slam = 6; }

  decide() {
    const a = this.a, M = this.M, H = this.home, d = Math.hypot(a.pos.x - H.x, a.pos.z - H.z);
    if (this.foe && (d > 48 || Math.hypot(this.foe.pos.x - H.x, this.foe.pos.z - H.z) > 85)) { this.foe = null; this.set({ ...H, kind: 'roam' }); this.calm = M.time + 3; }
    if (!this.foe && (this.calm || 0) > M.time) return;
    this.look();
    if (this.foe) return;
    if (M.time - a.lastHit > 14 && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + 6);
    if (a.gun && a.gun.ammo < WEAPONS[a.gun.w].mag && a.reloadT < 0) a.startReload();
    if (this.goal && !this.arrived() && this.gt < 14) return;
    const q = Math.random() * 6.28, r = 4 + Math.random() * 13; this.set({ x: H.x + Math.cos(q) * r, z: H.z + Math.sin(q) * r, y: H.y, kind: 'roam' });
  }

  best() { const a = this.a; if (a.cur !== 0) a.select(0, true); return true; }

  update(dt) {
    super.update(dt);
    const a = this.a, M = this.M, f = this.foe;
    a.I.sprint = false; if (!f) { a.I.mx *= 0.45; a.I.mz *= 0.45; }
    a.building = false;
    this.slam -= dt;
    if (this.hop) { // coming down from the leap
      this.hop += dt; a.I.fire = a.I.press = false;
      if (this.hop > 0.25 && a.ground) { this.hop = 0; M.slam(a); }
    } else if (f && this.slam < 0 && a.ground && Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z) < 13) { this.slam = 7 + Math.random() * 4; this.hop = 0.01; a.vel.y = 8.4; a.ground = false; const dx = f.pos.x - a.pos.x, dz = f.pos.z - a.pos.z; a.vel.x = dx * 0.9; a.vel.z = dz * 0.9; a.I.mx = dx / 14; a.I.mz = dz / 14; a.sound('whoosh', 1, 0.6); }
  }
}

export function makeBosses(M) {
  const list = [];
  for (const B of BOSSES) {
    const p = M.isl.pads.find((q) => q.id === B.at);
    if (!p) continue;
    // the most open spot near the middle of the place
    let best = null, bs = -1;
    for (let i = 0; i < 90; i++) {
      const an = i * 2.4, r = 2 + i * 0.32, x = p.x + (B.off?.[0] || 0) + Math.cos(an) * r, z = p.z + (B.off?.[1] || 0) + Math.sin(an) * r, y = M.land.heightAt(x, z);
      if (y < 0.6 || M.world.overlapsBox(x - 1, y + 0.4, z - 1, x + 1, y + 2.6, z + 1) || M.world.ceilingAt(x, z, y + 1, 0.4) < y + 9) continue;
      let open = 0; for (let k = 0; k < 8; k++) { const c = Math.cos(k * 0.785), s = Math.sin(k * 0.785), h = M.world.raycast(x, y + 1.2, z, c, 0, s, 14, null); open += h ? h.t : 14; }
      if (open - r * 0.8 > bs) { bs = open - r * 0.8; best = { x, y, z }; }
    }
    if (!best) continue;
    const a = new Actor(M, B.name, OUTFITS.findIndex((o) => o.id === B.outfit), true);
    a.boss = B; a.k = B.scale; a.mode = 'ground'; a.ground = true; Object.assign(a.pos, best); a.pos.y += 0.05;
    a.maxHp = a.hp = B.hp; a.maxShield = a.shield = B.shield; a.slots[0] = { kind: 'gun', w: B.w, tier: 5, ammo: WEAPONS[B.w].mag, myth: B.gun }; a.cur = 0; a.ammo[WEAPONS[B.w].ammo] = 9999;
    a.brain = new Warden(a, M, best);
    list.push(a);
  }
  return list;
}
void HEALS;
