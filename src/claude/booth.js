// The commentary box. Claude needs a while to think, so nothing is asked when a goal goes in:
// after every kickoff one request prepares lines for whatever may happen next, with gaps for the
// scorer and speed. The same answer picks the tactics of a CPU side that plays against people.
import { MAPS } from '../maps.js';
import { TACTICS } from '../ai/tactics.js';
import { BODIES } from '../gfx/car/looks.js';
import { line } from './ideas.js';

export const CASTERS = { play: { name: 'MILO', voice: 'rounded' }, color: { name: 'JUNO', voice: 'airy' } };
const SHORT = { skyline: 'Skyline', porsche: '911', revuelto: 'Revuelto', corvette: 'Corvette', mustang: 'Mustang', m3: 'M3', r8: 'R8', challenger: 'Challenger', rx7: 'RX-7' };
const TEAM = ['Blue', 'Orange'];
const WATCH = { SAVE: 'save', 'EPIC SAVE': 'save', DEMOLITION: 'demo' };

// people have no name in the game, so the box calls them by their car
export const spoken = (p, humans) => (!p.human ? p.name : humans > 1 ? p.name : `the ${SHORT[p.model.look.body] || BODIES[p.model.look.body].label}`);

export function fill(text, gaps) {
  const t = String(text ?? '').replace(/\{(\w+)\}/g, (_, k) => gaps[k] ?? '');
  const s = line(t, 170);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function boothPrompt(f) {
  return `You are the commentary box and the CPU team's coach in a car football video game (like Rocket League).
MILO calls the action: quick, warm, precise. JUNO adds insight: dry, clever, notices patterns. They talk to each other like real sports commentators. Short spoken sentences, one per person, up to 16 words each. No slogans, no clichés, no emoji, no real people or brands beyond the car names given. Never mean about the players.
The match now: ${JSON.stringify(f)}
Write lines ready for whatever happens NEXT, and make them about THIS match: the score so far, who has been doing what, streaks, the rules in play. Do not guess details: use these gaps where they fit: {scorer}, {speed} (already says km/h), {score} (the new score, such as 2-1), {driver} (who made the save or the hit).
${f.coach ? `You also coach ${f.coach}. Choose its tactic for each case, reacting to how the opponents really play: ${Object.entries(TACTICS).map(([k, t]) => `${k} (${t.about})`).join(', ')}.` : ''}
Reply with only one JSON object: {${f.first ? '"intro": {"play","color"}, ' : ''}"blueGoal": {"play","color"}, "orangeGoal": {"play","color"}, "save": {"play"}, "demo": {"play"}, "blueWins": {"play","color"}, "orangeWins": {"play","color"}${f.coach ? `, "tacticIfBlueScores": key, "tacticIfOrangeScores": key${f.first ? ', "tacticNow": key' : ''}` : ''}${f.cpu.length ? ', "chatIfBlueScores": {"name": one of the CPU drivers, "text": up to 6 words typed in chat}, "chatIfOrangeScores": same' : ''}}`;
}

export class Booth {
  constructor(app) {
    this.app = app;
    this.el = document.createElement('div');
    this.el.className = 'booth hidden';
    document.body.appendChild(this.el);
    this.match = null;
  }

  get on() { return this.app.claude.usable && this.app.settings.booth !== 'off'; }

  open(match) {
    this.close();
    if (!this.on) return;
    this.match = match;
    this.log = [];
    this.first = true;
    this.lastAt = -99;
    this.coached = match.players.some((p) => p.human) ? [0, 1].find((t) => match.players.filter((p) => p.car.team === t).every((p) => !p.human)) : undefined;
    this.prepare();
  }

  close() {
    if (this.ctl) this.ctl.abort();
    this.ctl = null; this.match = null; this.pack = null;
    clearTimeout(this.timer);
    this.el.classList.add('hidden');
    this.app.claude.hush();
  }

  facts() {
    const m = this.match, h = m.humans.length;
    const row = (p) => ({ name: spoken(p, h), team: TEAM[p.car.team], cpu: !p.human, ...p.car.stats });
    return {
      first: this.first, idea: m.cfg.title || undefined, mode: m.gameMode, map: MAPS[m.map].label, clock: m.clockText(), overtime: m.overtime,
      score: { blue: m.scores[0], orange: m.scores[1] }, drivers: m.players.map(row), cpu: m.players.filter((p) => !p.human).map((p) => p.name),
      soFar: this.log.slice(-10), coach: this.coached === undefined ? undefined : TEAM[this.coached], tactic: this.coached === undefined ? undefined : this.tacticNow(),
      play: m.humans.map((p) => ({ driver: spoken(p, h), ...p.track.report() })),
    };
  }

  tacticNow() { const b = this.match.players.find((p) => p.bot && p.car.team === this.coached); return (b && b.bot.tactic) || 'balanced'; }

  // one request for the next stretch of play
  prepare() {
    if (!this.on || !this.match || performance.now() < this.app.claude.wait) return;
    if (this.ctl) this.ctl.abort();
    const ctl = this.ctl = new AbortController(), m = this.match, first = this.first;
    this.pack = null;
    this.app.claude.ask(boothPrompt(this.facts()), ctl.signal).then((a) => {
      if (this.ctl !== ctl || this.match !== m || !a || typeof a !== 'object') return;
      this.ctl = null;
      this.pack = a;
      this.first = false;
      if (first) this.setTactic(a.tacticNow); // later ones follow the goals
      if (first && (m.state === 'countdown' || m.state === 'playing') && m.scores[0] + m.scores[1] === 0) this.call(a.intro);
    }, () => { if (this.ctl === ctl) this.ctl = null; });
  }

  setTactic(key) {
    if (this.coached === undefined || !Object.hasOwn(TACTICS, String(key)) || key === this.tacticNow()) return;
    for (const p of this.match.players) if (p.bot && p.car.team === this.coached) p.bot.tactic = key;
    this.app.hud.addFeed(`<b class="t${this.coached}">${TEAM[this.coached]}</b>`, 'new tactic', `<b>${TACTICS[key].label}</b>`);
  }

  // says a pair of lines once, on screen and aloud
  call(pair, gaps = {}) {
    if (!pair || typeof pair !== 'object') return;
    const lines = ['play', 'color'].map((k) => ({ who: CASTERS[k], text: typeof pair[k] === 'string' ? fill(pair[k], gaps) : '' })).filter((l) => l.text);
    if (!lines.length) return;
    this.lastAt = performance.now();
    this.el.textContent = '';
    for (const l of lines) {
      const d = document.createElement('div'), b = document.createElement('b');
      b.textContent = l.who.name;
      d.append(b, l.text);
      this.el.appendChild(d);
    }
    this.el.classList.remove('hidden');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.el.classList.add('hidden'), 3200 + 55 * lines.reduce((n, l) => n + l.text.length, 0));
    if (this.app.settings.booth === 'voice') this.app.claude.speak(lines.map((l) => ({ text: l.text, voice: l.who.voice })));
  }

  // something worth points happened
  moment(car, label) {
    const m = this.match;
    if (!m || !label || label === 'FIRST TOUCH') return;
    const p = m.players.find((q) => q.car === car), who = spoken(p, m.humans.length);
    this.log.push(`${m.clockText()} ${who}: ${label.toLowerCase()}`);
    const key = WATCH[label];
    if (key && this.pack && this.pack[key] && performance.now() - this.lastAt > 12000 && !this.app.claude.speaking) { this.call({ play: this.pack[key].play }, { driver: who, scorer: who }); this.pack[key] = null; }
  }

  goal(team, scorer, speed) {
    const m = this.match, a = this.pack;
    if (!m) return;
    const p = m.players.find((q) => q.car === scorer), who = p ? spoken(p, m.humans.length) : TEAM[team];
    this.log.push(`${m.clockText()} GOAL ${TEAM[team]} by ${who}${p ? '' : ' (own goal)'} at ${speed} km/h, ${m.scores[0]}-${m.scores[1]}`);
    const side = TEAM[team];
    if (a) {
      this.call(a[side.toLowerCase() + 'Goal'], { scorer: who, driver: who, speed: `${speed} km/h`, score: `${m.scores[0]}-${m.scores[1]}` });
      this.setTactic(a[`tacticIf${side}Scores`]);
      const c = a[`chatIf${side}Scores`], bot = c && m.players.find((q) => !q.human && q.name === c.name);
      if (bot && typeof c.text === 'string') (m.talk || (m.talk = [])).push({ t: 1.6, p: bot, text: line(c.text, 40) });
    }
    this.last = a; // the closing lines stay good if this was the last goal
    if (!m.endAfterGoal) this.prepare();
  }

  // once the ending has played, so nothing is written over it
  final(win) {
    const a = this.pack || this.last, m = this.match;
    if (!m) return;
    if (this.ctl) { this.ctl.abort(); this.ctl = null; }
    if (a) this.call(a[TEAM[win].toLowerCase() + 'Wins'], { score: `${m.scores[0]}-${m.scores[1]}`, scorer: TEAM[win], driver: TEAM[win] });
  }
}
