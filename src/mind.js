// ---------------------------------------------------------------------------
// The foes' mind. One small neural network, shared by every enemy, learns while
// you play how you answer a strike: stand your ground, dodge, parry or back off.
// Foes use the guess to pick their next blow, to hold a swing back when they
// expect you to react on instinct, and to keep their guard up against a flurry.
// Bosses also remember which of their attacks have worked on you.
//
// It stays fair: a blow is only ever held BEFORE its glint, so the glint always
// means the same thing, and the foes ease off after you fall. It all runs on the
// device; what it has learnt is kept there and nowhere else.
//
// The same notes make the fight log that the master reads afterwards.
// ---------------------------------------------------------------------------

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const KEY = 'samurai-mind';

export const STANDS = 0;
export const DODGES = 1;
export const PARRIES = 2;
export const BACKS_OFF = 3;
const LINK = 0.9; // seconds: a dodge or parry longer ago than this had nothing to do with the blow
const OUT = 4;
const IN = 13;
const HID = 10;

// How well each blow tends to do against each answer, before anything is learnt.
const PRIOR = {
  e_kesa: [0.6, 0.3, 0.1, 0.2],
  e_gyaku: [0.6, 0.4, 0.15, 0.2],
  e_yoko: [0.6, 0.45, 0.15, 0.3],
  e_tsuki: [0.5, 0.3, 0.3, 0.7],
  b_cleave: [0.6, 0.3, 0.9, 0.3],
  b_sweep: [0.6, 0.5, 0.2, 0.4],
};

// Plain words for the log.
const BLOWS = {
  e_kesa: 'a diagonal cut', e_gyaku: 'a quick second cut', e_yoko: 'a level cut', e_tsuki: 'a long thrust',
  b_cleave: 'an overhead cleave that cannot be parried', b_sweep: 'a wide sweep',
};
const CUTS = { nukido: 'running cut', tsuki: 'thrust', kabutowari: 'charged heavy', kaiten: 'spin', plungeLand: 'plunge', riposte: 'riposte' };

// The network: 13 numbers in, 10 in the middle, 4 chances out.
export class Net {
  constructor(seed = 11) {
    let s = seed;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return (s / 2147483647) * 2 - 1;
    };
    this.a = Float32Array.from({ length: HID * (IN + 1) }, () => r() * 0.45);
    this.b = Float32Array.from({ length: OUT * (HID + 1) }, () => r() * 0.1);
    this.h = new Float32Array(HID);
    this.p = new Float32Array(OUT);
  }

  predict(x) {
    const { a, b, h, p } = this;
    for (let j = 0; j < HID; j++) {
      const o = j * (IN + 1);
      let v = a[o + IN];
      for (let i = 0; i < IN; i++) v += a[o + i] * x[i];
      h[j] = Math.tanh(v);
    }
    let top = -Infinity;
    for (let k = 0; k < OUT; k++) {
      const o = k * (HID + 1);
      let v = b[o + HID];
      for (let j = 0; j < HID; j++) v += b[o + j] * h[j];
      p[k] = v;
      top = Math.max(top, v);
    }
    let sum = 0;
    for (let k = 0; k < OUT; k++) sum += p[k] = Math.exp(p[k] - top);
    for (let k = 0; k < OUT; k++) p[k] /= sum;
    return p;
  }

  // One step downhill on the surprise at what he really did.
  learn(x, y, rate) {
    const { a, b, h } = this;
    const p = this.predict(x);
    const g = new Float32Array(HID);
    for (let k = 0; k < OUT; k++) {
      const e = p[k] - (k === y ? 1 : 0);
      const o = k * (HID + 1);
      for (let j = 0; j < HID; j++) {
        g[j] += e * b[o + j];
        b[o + j] -= rate * (e * h[j] + 0.002 * b[o + j]);
      }
      b[o + HID] -= rate * e;
    }
    for (let j = 0; j < HID; j++) {
      const e = g[j] * (1 - h[j] * h[j]);
      const o = j * (IN + 1);
      for (let i = 0; i < IN; i++) a[o + i] -= rate * (e * x[i] + 0.002 * a[o + i]);
      a[o + IN] -= rate * e;
    }
  }
}

export class Mind {
  constructor({ store = null, random = Math.random } = {}) {
    this.random = random;
    this.store = store;
    this.forget();
    this.load();
    this.time = 0;
    this.open = new Map(); // foe -> the blow under way
    this.begin({});
  }

  forget() {
    this.net = new Net();
    this.seen = 0; // blows learnt from, ever
    this.form = 0.5; // how he has been doing: 0 struggling .. 1 untouchable
    this.habit = [0.25, 0.25, 0.25, 0.25]; // how he has answered lately
    this.early = 0; // how often he reacts too soon
    this.flurry = 0.5; // how much of his attacking is light cuts
    this.worth = {}; // what has worked on him, by blow
    this.recent = []; // the last blows, gone over again while learning
    this.last = -1;
    this.streak = 0;
    this.told = '';
  }

  load() {
    try {
      const d = JSON.parse(this.store?.getItem(KEY) || 'null');
      if (!d || d.v !== 1 || d.a.length !== this.net.a.length || d.b.length !== this.net.b.length) return;
      if (![...d.a, ...d.b, d.form, d.early, d.flurry, d.seen, ...d.habit].every(Number.isFinite) || d.habit.length !== OUT) return;
      this.net.a.set(d.a);
      this.net.b.set(d.b);
      this.seen = d.seen;
      this.form = clamp(d.form, 0, 1);
      this.habit = d.habit;
      this.early = d.early;
      this.flurry = d.flurry;
      for (const [k, v] of Object.entries(d.worth || {})) if (Number.isFinite(v)) this.worth[k] = clamp(v, -1, 1);
    } catch {
      // Nothing remembered, or nothing readable: start afresh.
    }
  }

  save() {
    const r = (v) => +v.toFixed(3);
    try {
      this.store?.setItem(KEY, JSON.stringify({
        v: 1, a: [...this.net.a].map(r), b: [...this.net.b].map(r), seen: this.seen, form: r(this.form), habit: this.habit.map(r),
        early: r(this.early), flurry: r(this.flurry), worth: Object.fromEntries(Object.entries(this.worth).map(([k, v]) => [k, r(v)])),
      }));
    } catch {
      // Not remembered; fine.
    }
  }

  // How far they use what they know: little at first, more the better he does.
  get edge() {
    return clamp(this.seen / 30, 0, 1) * (0.35 + 0.65 * this.form);
  }

  // The time between a foe's attacks, as a multiple of the usual: longer when he struggles.
  get pace() {
    return 1 + (0.5 - this.form) * 0.45;
  }

  // What the network sees at the start of a blow. ctx: { hp, dist, boss, unblockable, swinging, riposte, moving, hurt }
  look(ctx) {
    const x = new Float32Array(IN);
    if (this.last >= 0) x[this.last] = 1;
    x[4] = Math.min(this.streak / 4, 1);
    x[5] = ctx.hp ?? 1;
    x[6] = Math.min((ctx.dist ?? 2) / 5, 1);
    x[7] = ctx.boss ? 1 : 0;
    x[8] = ctx.unblockable ? 1 : 0;
    x[9] = ctx.swinging ? 1 : 0;
    x[10] = ctx.riposte ? 1 : 0;
    x[11] = ctx.moving ? 1 : 0;
    x[12] = ctx.hurt ? 1 : 0;
    return x;
  }

  // --- choosing -----------------------------------------------------------------

  // The next blow from a list, by how each should fare against what he is likely to do.
  // Knowing nothing, it is a fair draw.
  choose(list, ctx, bonus = {}) {
    const p = this.net.predict(this.look(ctx));
    const sharp = this.edge * 5;
    const w = list.map((name) => {
      const prior = PRIOR[name] || PRIOR.e_kesa;
      let v = 0;
      for (let k = 0; k < OUT; k++) v += p[k] * prior[k];
      return Math.exp((v + (this.worth[name] || 0) * 0.35) * sharp) * (bonus[name] ?? 1);
    });
    let r = this.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) {
      r -= w[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  // Seconds to hold the blade at the top of the swing, before the glint: a trap for
  // someone who dodges or parries at the first twitch.
  hold(ctx, sly = 0) {
    if (this.seen < 8 && !sly) return 0;
    const p = this.net.predict(this.look(ctx));
    const reacts = p[DODGES] + p[PARRIES];
    const chance = this.edge * clamp((reacts - 0.35) * 1.1, 0, 0.6) * (0.6 + 0.4 * this.early) + sly;
    return this.random() < chance ? 0.2 + this.random() * 0.3 : 0;
  }

  // How often they raise their guard against his cuts, given how often they would anyway.
  guard(base) {
    return Math.min(0.62, base + 0.25 * this.edge * clamp((this.flurry - 0.5) * 2, 0, 1));
  }

  // A boss's leaning toward the attacks that have worked on him.
  favour(boss, name) {
    return Math.exp(this.edge * 1.1 * (this.worth[`${boss}/${name}`] || 0));
  }

  // --- watching -----------------------------------------------------------------

  tick(dt) {
    this.time += dt;
    if (this.fight.on) this.fight.time += dt;
  }

  // A foe begins a blow.
  start(foe, name, ctx, label) {
    if (this.open.has(foe)) this.finish(foe);
    this.open.set(foe, { name, label: label || BLOWS[name] || name, x: this.look(ctx), pressed: -1, at: 0, res: null, dist: ctx.dist ?? 2, dmg: 0 });
  }

  // The player starts a move.
  move(name) {
    const y = name === 'dodge' ? DODGES : name === 'parry' ? PARRIES : -1;
    if (y >= 0) {
      for (const c of this.open.values()) {
        if (c.res) continue;
        c.pressed = y;
        c.at = this.time;
      }
      return;
    }
    if (name === 'jodan') return;
    const big = CUTS[name];
    this.flurry += ((big ? 0 : 1) - this.flurry) * 0.06;
    const k = big || 'light cut';
    this.fight.cuts[k] = (this.fight.cuts[k] || 0) + 1;
  }

  // One of his own cuts met something.
  landed(res) {
    if (res === 'blocked') this.fight.stopped++;
    else if (res !== 'ignored') this.fight.landed++;
  }

  // A blow reached him. res as PlayerCombat.receiveHit returns it; doing: what he was at.
  reached(foe, res, info, doing) {
    const c = this.open.get(foe);
    const F = this.fight;
    const hit = res === 'hit' || res === 'dead';
    const meant = c && c.pressed >= 0 && this.time - c.at <= LINK;
    if (hit) {
      const what = c ? c.label : 'something thrown or left burning';
      F.hits.push({ what, dmg: Math.round(info.dmg), doing, soon: meant ? this.time - c.at : -1, tried: meant ? c.pressed : -1, dead: res === 'dead', unblockable: !!info.unblockable });
      if (F.hits.length > 40) F.hits.shift();
      F.taken += info.dmg;
    }
    if (!c) return;
    // The first thing that happens is what he answered; a hit outweighs a dodge.
    if (!c.res || (hit && c.res !== 'hit')) {
      if (!c.res && !hit) F[res] = (F[res] || 0) + 1;
      c.res = hit ? 'hit' : res;
      c.when = this.time;
      if (hit && !meant) c.pressed = -1;
    }
    if (hit) c.dmg += info.dmg;
  }

  // The blow is over: learn from it.
  finish(foe, dist = null) {
    const c = this.open.get(foe);
    if (!c) return;
    this.open.delete(foe);
    this.fight.faced++;
    let y = STANDS;
    if (c.res === 'parried' || c.res === 'blocked') y = PARRIES;
    else if (c.res === 'dodged') y = DODGES;
    else if (c.pressed >= 0) y = c.pressed;
    else if (!c.res && dist !== null && dist > c.dist + 1) y = BACKS_OFF;
    // Hit although he reacted: too soon (or, rarely, a hair too late).
    if (c.pressed >= 0 && c.res) this.early += ((c.res === 'hit' && c.when - c.at > 0.25 ? 1 : 0) - this.early) * 0.12;
    const gain = c.res === 'hit' ? 1 : c.res === 'parried' ? -1 : c.res ? -0.35 : -0.15;
    this.worth[c.name] = (this.worth[c.name] || 0) + (gain - (this.worth[c.name] || 0)) * 0.22;
    this.teach(c.x, y);
  }

  teach(x, y) {
    this.net.learn(x, y, 0.16);
    // Go over a few old ones too, so one odd moment does not wash the rest away.
    for (let i = 0; i < 5 && this.recent.length; i++) {
      const [ox, oy] = this.recent[Math.floor(this.random() * this.recent.length)];
      this.net.learn(ox, oy, 0.08);
    }
    this.recent.push([x, y]);
    if (this.recent.length > 90) this.recent.shift();
    for (let k = 0; k < OUT; k++) this.habit[k] += ((k === y ? 1 : 0) - this.habit[k]) * 0.1;
    this.streak = y === this.last ? this.streak + 1 : 0;
    this.last = y;
    this.seen++;
  }

  // --- the fight as a whole -----------------------------------------------------

  begin({ place = '', foe = '', on = false, life = 100 } = {}) {
    this.open.clear();
    this.fight = { on, place, foe, life, time: 0, faced: 0, landed: 0, stopped: 0, taken: 0, parried: 0, blocked: 0, dodged: 0, cuts: {}, hits: [], waves: 0, result: '' };
  }

  // won: true, false; hp: the share of his life left. A cleared wave counts for less.
  end(won, hp, share = 1) {
    this.form = clamp(this.form + ((won ? 0.6 + 0.4 * hp : 0) - this.form) * 0.3 * share, 0, 1);
    if (share === 1) this.fight.on = false;
    this.save();
  }

  // One line on what they have worked out, when it is news; '' otherwise.
  insight() {
    if (this.seen < 12) return '';
    let k = 0;
    for (let i = 1; i < OUT; i++) if (this.habit[i] > this.habit[k]) k = i;
    if (this.habit[k] < 0.48) return '';
    const s = [
      'They have seen you stand and trade: expect raised guards',
      'They have seen you dodge: a swing may hang before the glint',
      'They have seen you parry: wait for the glint',
      'They have seen you back away: expect the long thrust',
    ][k];
    if (s === this.told) return '';
    this.told = s;
    return s;
  }

  // How he fights in general, for a battle made to suit him. '' until there is enough to go on.
  habits() {
    if (this.seen < 12) return '';
    const pc = (v) => `${Math.round(v * 100)}%`;
    const h = this.habit;
    return `Lately they answer attacks by dodging ${pc(h[DODGES])}, parrying ${pc(h[PARRIES])}, standing and trading ${pc(h[STANDS])}, backing off ${pc(h[BACKS_OFF])}. ${this.early > 0.35 ? 'They often react too early. ' : ''}${this.form > 0.65 ? 'They have been winning comfortably.' : this.form < 0.35 ? 'They have been losing a lot lately.' : 'They win some and lose some.'}`;
  }

  // The fight in plain facts, for the master.
  report() {
    const F = this.fight;
    const L = [];
    const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
    L.push(`Place: ${F.place || 'the hilltop'}. Against: ${F.foe || 'bandits'}.`);
    if (F.result) L.push(`How it ended: ${F.result}.`);
    L.push(`It lasted ${Math.round(F.time)} seconds.`);
    L.push(`${n(F.faced, 'attack')} came at the player: ${F.parried} parried cleanly, ${F.blocked} blocked late, ${F.dodged} dodged through, ${n(F.hits.length, 'hit')} taken (${Math.round(F.taken)} damage in all; their full life is ${Math.round(F.life)}).`);
    if (F.hits.length) {
      const by = {};
      for (const h of F.hits) (by[h.what] ||= []).push(h);
      L.push(`Hit by: ${Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([w, h]) => `${w} x${h.length}${h[0].unblockable && !/parried/.test(w) ? ' (cannot be parried, only dodged)' : ''}`).join('; ')}.`);
      const soon = (k) => F.hits.filter((h) => h.tried === k && h.soon > 0.25);
      const avg = (l) => (l.reduce((a, h) => a + h.soon, 0) / l.length).toFixed(1);
      const pe = soon(PARRIES);
      const de = soon(DODGES);
      if (pe.length) L.push(`${n(pe.length, 'hit')} came after a parry pressed too early, by about ${avg(pe)} s.`);
      if (de.length) L.push(`${n(de.length, 'hit')} came after a dodge pressed too early, by about ${avg(de)} s.`);
      const sw = F.hits.filter((h) => h.doing === 'swinging').length;
      if (sw) L.push(`${n(sw, 'hit')} landed while the player was in the middle of an attack of their own.`);
      const st = F.hits.filter((h) => h.tried < 0 && h.doing !== 'swinging').length;
      if (st) L.push(`${n(st, 'hit')} landed with no attempt to dodge or parry.`);
      const d = F.hits.find((h) => h.dead);
      if (d) L.push(`The last blow was ${d.what}, while the player was ${d.doing}.`);
    }
    const cuts = Object.entries(F.cuts).map(([k, v]) => n(v, k));
    L.push(cuts.length ? `The player's own attacks: ${cuts.join(', ')}; ${F.landed} met their mark, ${F.stopped} stopped on a guard.` : 'The player never attacked.');
    return L.join('\n');
  }
}
