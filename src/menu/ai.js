// The AI menu: Claude builds a match or a car from an idea, and coaches after a game.
import { el } from './shared.js';
import { explain } from '../claude/link.js';
import { MATCH_IDEAS, CAR_IDEAS, matchPrompt, carPrompt, cleanMatch, cleanCar, matchFacts } from '../claude/ideas.js';
import { coachPrompt, cleanReport } from '../claude/coach.js';
import { CASTERS } from '../claude/booth.js';
import { BODIES } from '../gfx/car/looks.js';
import { TACTICS } from '../ai/tactics.js';
import { GAME_MODES } from './shared.js';

const text = (tag, cls, parent, s) => { const e = el(tag, cls, parent); e.textContent = s; return e; };
const HELLO = 'Two commentators of a car football video game test their microphones. MILO is quick and warm, JUNO dry and clever. One short line each, up to 12 words, plain spoken English, no slogans. Reply with only JSON: {"play": MILO\'s line, "color": JUNO\'s line}';

export const ai = {
  screen_ai() {
    const s = this.app.settings, link = this.app.claude;
    const p = this.panel('PLAY WITH AI', 'Claude builds it, you play it. Runs on your own Claude plan, so each request uses a little of it.');
    if (!link.usable) {
      text('div', 'ai-note warn', p, explain({ code: 'not_granted' }));
    } else {
      this.button(p, 'BUILD ME A MATCH', () => this.show('aiMatch'), 'primary');
      this.button(p, 'DESIGN MY CAR', () => this.show('aiCar'));
      let note = null;
      this.option(p, 'Commentators', [{ label: 'Off', value: 'off' }, { label: 'Voices', value: 'voice' }, { label: 'Captions only', value: 'text' }], () => s.booth, (v) => {
        s.booth = v; this.app.saveSettings();
        if (v !== 'voice') link.hush();
        if (v !== 'off') hello();
      });
      note = text('div', 'mode-blurb', p, 'Milo and Juno call your match. The CPU team also gets a coach that changes tactics to beat you.');
      // asking now means the permission question comes here, not in the middle of a match
      const hello = () => {
        if (link.greeted) return;
        link.greeted = true;
        note.textContent = 'Calling the commentary box…';
        link.ask(HELLO).then((a) => {
          if (s.booth === 'off' || this.screen !== 'ai') return;
          const l = ['play', 'color'].map((k) => ({ who: CASTERS[k], text: String((a && a[k]) || '').slice(0, 120) })).filter((x) => x.text);
          note.textContent = l.map((x) => `${x.who.name}: ${x.text}`).join('  ') || 'They are ready.';
          if (s.booth === 'voice') link.speak(l.map((x) => ({ text: x.text, voice: x.who.voice })));
        }, (e) => { link.greeted = false; if (this.screen === 'ai') note.textContent = explain(e); });
      };
    }
    this.button(p, 'BACK', () => this.show('main'));
    this.onBack = () => { link.hush(); this.show('main'); };
  },

  // pick, say or type an idea
  ideas(title, sub, ideas, go) {
    const link = this.app.claude, p = this.panel(title, sub);
    const note = el('div', 'ai-note hidden', p);
    const tell = (s) => { note.textContent = s; note.classList.toggle('hidden', !s); };
    if (link.ear) {
      let live = false;
      const say = this.button(p, 'SAY IT', () => {
        if (live) { link.stopListening(); return; }
        live = true;
        say.el.firstChild.textContent = 'STOP LISTENING';
        tell('Listening… say what you want.');
        const end = () => { live = false; say.el.firstChild.textContent = 'SAY IT'; };
        link.listen((s) => { if (note.isConnected) tell(`“${s.trim()}”`); }, (s) => { end(); if (!note.isConnected) return; if (s) go(s); else tell('I did not catch that. Try again or pick an idea.'); }, (why) => { end(); tell(why); });
      }, 'say');
    }
    const row = el('div', 'item ai-type', p), box = el('input', '', row);
    box.id = 'ai-idea'; box.maxLength = 200; box.placeholder = 'Type your own idea'; box.setAttribute('aria-label', 'Your own idea'); box.autocomplete = 'off';
    const item = { el: row, type: 'button', action: () => { if (box.value.trim()) go(box.value.trim()); else box.focus(); } };
    this.items.push(item);
    box.addEventListener('focus', () => { this.focus = this.items.indexOf(item); this.refreshFocus(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && box.value.trim()) { e.preventDefault(); go(box.value.trim()); } else if (e.key === 'Escape') box.blur(); });
    for (const i of ideas) this.button(p, i.toUpperCase(), () => go(i));
    const back = () => { link.stopListening(); this.show('ai'); };
    this.button(p, 'BACK', back);
    this.onBack = back;
    this.focus = this.items.findIndex((i) => i.type === 'button' && i.el !== row && !i.el.classList.contains('say'));
  },

  // the wait: shows time passing and can be stopped
  think(title, sub, prompt, done, back) {
    this.show('aiThink', { title, sub, prompt, done, back });
  },

  screen_aiThink({ title, sub, prompt, done, back }) {
    const p = this.panel(title), ctl = new AbortController(), t0 = performance.now();
    text('div', 'panel-sub', p, sub);
    el('div', 'ai-bar', p, '<div></div>');
    const note = text('div', 'mode-blurb', p, 'Claude is thinking…');
    const tick = setInterval(() => { if (!note.isConnected) { clearInterval(tick); return; } const s = Math.round((performance.now() - t0) / 1000); if (s > 3) note.textContent = `Claude is thinking… ${s} s. This can take up to a minute.`; }, 500);
    const stop = () => { clearInterval(tick); ctl.abort(); back(); };
    this.button(p, 'STOP', stop);
    this.onBack = stop;
    this.app.claude.ask(prompt, ctl.signal).then((a) => {
      if (!note.isConnected) return;
      clearInterval(tick);
      if (done(a) === false) fail({ code: 'invalid_json' });
    }, (e) => { if (note.isConnected && !(e && e.code === 'cancelled')) fail(e); });
    const fail = (e) => {
      clearInterval(tick);
      this.root.querySelector('.ai-bar')?.remove();
      note.textContent = explain(e);
      if (!this.app.claude.usable) return;
      this.items.length = 0;
      p.querySelector('.button').remove();
      this.button(p, 'TRY AGAIN', () => this.think(title, sub, prompt, done, back), 'primary');
      this.button(p, 'BACK', back);
      this.focus = 0; this.refreshFocus();
    };
  },

  screen_aiMatch() {
    this.ideas('BUILD ME A MATCH', 'Pick an idea or bring your own. Claude sets the rules, the place and the rivals.', MATCH_IDEAS, (idea) => this.buildMatch(idea));
  },

  buildMatch(idea, last) {
    this.think('BUILD ME A MATCH', `“${idea}”`, matchPrompt(idea, this.app.settings.difficulty, last), (a) => {
      const m = cleanMatch(a);
      if (!m) return false;
      this.show('aiCard', { idea, m });
      return true;
    }, () => this.show('aiMatch'));
  },

  screen_aiCard({ idea, m, back }) {
    const s = this.app.settings, room = this.app.match;
    if (room && room.attract) room.setMap(m.map);
    const p = this.panel();
    text('div', 'panel-title', p, m.name.toUpperCase());
    text('div', 'panel-sub', p, m.pitch);
    const facts = el('div', 'ai-facts', p);
    for (const f of [GAME_MODES.find((g) => g.value === m.gameMode).label, ...matchFacts(m)]) text('span', '', facts, f);
    if (m.rivals.length) {
      const t = el('div', 'ai-rivals', p);
      for (const r of m.rivals) {
        const d = el('div', '', t);
        text('b', 't1', d, r.name || 'Rival');
        text('span', '', d, r.about || TACTICS[r.style].about);
        text('em', '', d, r.car ? BODIES[r.car].label : '');
      }
    }
    let who = 'solo';
    const modes = [{ label: '1 player', value: 'solo' }, { label: '2 players: versus', value: 'versus' }];
    if (m.teamSize > 1) modes.push({ label: '2 players: co-op', value: 'coop' });
    this.button(p, 'PLAY IT', () => {
      if (who === 'solo') this.app.startMatch(this.matchCfg('solo', [{ device: { type: 'any' }, team: 0, name: 'You', look: { ...s.looks[0] } }], m));
      else { this.idea = m; this.ideaBack = { idea, m, back }; this.show('join', who); }
    }, 'primary');
    this.option(p, 'Players', modes, () => who, (v) => { who = v; });
    if (idea) {
      this.button(p, 'ANOTHER TAKE', () => this.buildMatch(idea, m.name));
      this.button(p, 'DIFFERENT IDEA', () => this.show('aiMatch'));
    }
    const leave = back || (() => this.show('ai'));
    this.button(p, 'BACK', leave);
    this.onBack = leave;
  },

  screen_aiCar() {
    this.ideas('DESIGN MY CAR', 'Tell Claude the mood. It picks the body, paint, wheels and boost.', CAR_IDEAS, (idea) => this.buildCar(idea));
  },

  buildCar(idea, last) {
    this.think('DESIGN MY CAR', `“${idea}”`, carPrompt(idea, last), (a) => {
      const c = cleanCar(a);
      if (!c) return false;
      this.show('aiCarCard', { idea, c });
      return true;
    }, () => this.show('aiCar'));
  },

  screen_aiCarCard({ idea, c }) {
    const s = this.app.settings, room = this.app.match;
    let who = 0;
    const old = s.looks.map((l) => ({ ...l }));
    const wear = () => { s.looks = old.map((l) => ({ ...l })); s.looks[who] = { ...c.look }; room.show(who, who); room.tryBoost(); };
    wear();
    const undo = () => { s.looks = old; room.show(0, 0); };
    const p = this.panel();
    text('div', 'panel-title', p, c.name.toUpperCase());
    text('div', 'panel-sub', p, c.why);
    text('div', 'mode-blurb', p, BODIES[c.look.body].label);
    this.button(p, 'KEEP IT', () => { this.app.saveSettings(); this.show('main'); }, 'primary');
    this.option(p, 'For', [{ label: 'Player 1', value: 0 }, { label: 'Player 2', value: 1 }], () => who, (v) => { who = v; wear(); });
    this.button(p, 'ANOTHER TAKE', () => { undo(); this.buildCar(idea, c.name); });
    this.button(p, 'CHANGE DETAILS', () => { this.app.saveSettings(); this.show('garage'); });
    this.button(p, 'THROW IT AWAY', () => { undo(); this.show('ai'); });
    this.onBack = () => { undo(); this.show('ai'); };
  },

  // after a match: r is what the results screen showed
  askCoach(r, i) {
    const h = r.humans[i], back = () => this.show('results', r);
    this.think('THE COACH', 'Looking at how you played.', coachPrompt({ mode: r.gameMode, map: r.map, teamSize: r.teamSize, cpuLevel: r.difficulty, score: { them: r.scores[1 - h.team], player: r.scores[h.team] }, stats: h.stats, driving: h.driving }), (a) => {
      const c = cleanReport(a);
      if (!c) return false;
      h.report = c;
      this.show('coach', { r, i });
      return true;
    }, back);
  },

  screen_coach({ r, i }) {
    const c = r.humans[i].report, link = this.app.claude, here = { r, i };
    const p = this.panel(r.humans.length > 1 ? `COACH: PLAYER ${i + 1}` : 'THE COACH');
    p.classList.add('coach');
    text('div', 'coach-verdict', p, c.verdict);
    if (c.good) text('div', 'coach-good', p, c.good);
    const ol = el('ol', '', p);
    for (const t of c.tips) text('li', '', ol, t);
    const leave = () => { link.hush(); this.show('results', r); };
    if (c.drill) this.button(p, 'PLAY A DRILL FOR THIS', () => { link.hush(); this.show('aiCard', { m: c.drill, back: () => this.show('coach', here) }); }, 'primary');
    if (link.tts) this.button(p, 'READ IT TO ME', () => link.speak([c.verdict, c.good, ...c.tips].filter(Boolean).map((t) => ({ text: t, voice: 'buttery' }))));
    this.button(p, 'BACK', leave);
    this.onBack = leave;
  },
};
