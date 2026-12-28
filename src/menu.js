import { MUTATORS, DEFAULT_MUTATORS } from './config.js';
import { padLabel } from './input.js';
import { ITEMS, ITEM_KEYS } from './physics/modes.js';
import { MAPS } from './maps.js';
import { BODIES, BOOSTS } from './gfx/car/looks.js';
import { ai } from './menu/ai.js';
import { el, esc, list, MODES, GAME_MODES } from './menu/shared.js';
import { garage } from './menu/garage.js';
import { join } from './menu/join.js';
import { settings } from './menu/settings.js';

export class Menu {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.visible = false;
    this.items = [];
    this.focus = 0;
    this.screen = null;
    this.joinSlots = [null, null];
    root.addEventListener('mousemove', () => { this.mouse = true; });
  }

  hide() {
    this.visible = false;
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
    this.screen = null;
  }

  show(name, data) {
    this.visible = true;
    this.root.classList.remove('hidden');
    this.root.innerHTML = '';
    this.root.className = 'menu screen-' + name;
    this.screen = name;
    this.data = data;
    this.items = [];
    this.focus = 0;
    this.onBack = null;
    this.custom = null;
    this.onStart = null;
    this.onFocus = null;
    this.onOptionChange = null;
    const fn = this['screen_' + name];
    fn.call(this, data);
    this.refreshFocus();
  }

  panel(title, sub) {
    const p = el('div', 'panel', this.root);
    if (title) el('div', 'panel-title', p, title);
    if (sub) el('div', 'panel-sub', p, sub);
    return p;
  }

  button(parent, label, action, cls = '') {
    const b = el('div', 'item button ' + cls, parent, `<span>${label}</span>`);
    const item = { el: b, type: 'button', action, key: label };
    b.addEventListener('click', () => { this.focus = this.items.indexOf(item); this.activate(); });
    b.addEventListener('mouseenter', () => { this.focus = this.items.indexOf(item); this.refreshFocus(); });
    this.items.push(item);
    return item;
  }

  option(parent, label, values, get, set) {
    const row = el('div', 'item option', parent);
    el('span', 'opt-label', row, label);
    const ctl = el('span', 'opt-ctl', row);
    const left = el('span', 'arrow', ctl, '◀');
    const val = el('span', 'opt-value', ctl);
    const right = el('span', 'arrow', ctl, '▶');
    const item = { el: row, type: 'option', values, get, set, val };
    const render = () => {
      const cur = get();
      const v = values.find((x) => x.value === cur) || values[0];
      val.textContent = v.label;
    };
    item.render = render;
    item.change = (d) => {
      const cur = get();
      let i = values.findIndex((x) => x.value === cur);
      i = (i + d + values.length) % values.length;
      set(values[i].value);
      render();
      this.app.audio.click();
      if (this.onOptionChange) this.onOptionChange();
    };
    left.addEventListener('click', (e) => { e.stopPropagation(); item.change(-1); });
    right.addEventListener('click', (e) => { e.stopPropagation(); item.change(1); });
    row.addEventListener('click', () => item.change(1));
    row.addEventListener('mouseenter', () => { this.focus = this.items.indexOf(item); this.refreshFocus(); });
    render();
    this.items.push(item);
    return item;
  }

  refreshFocus() {
    this.items.forEach((it, i) => it.el.classList.toggle('focused', i === this.focus));
    const it = this.items[this.focus];
    if (it) it.el.scrollIntoView({ block: 'nearest' });
    if (this.onFocus) this.onFocus(it);
  }

  focusKey(key) { const i = this.items.findIndex((it) => key && it.key === key); if (i >= 0) { this.focus = i; this.refreshFocus(); } }

  activate() {
    const it = this.items[this.focus];
    if (!it) return;
    if (it.type === 'button') { this.app.audio.select(); it.action(); }
    else if (it.type === 'option') it.change(1);
  }

  update(nav) {
    if (!this.visible) return;
    if (this.custom && this.custom(nav)) return;
    const visibleItems = this.items.length;
    if (nav.up && visibleItems) { this.focus = (this.focus - 1 + visibleItems) % visibleItems; this.refreshFocus(); this.app.audio.click(); }
    if (nav.down && visibleItems) { this.focus = (this.focus + 1) % visibleItems; this.refreshFocus(); this.app.audio.click(); }
    const it = this.items[this.focus];
    if (it && it.type === 'option') {
      if (nav.left) it.change(-1);
      if (nav.right) it.change(1);
    }
    if (nav.confirm) this.activate();
    if (nav.back && this.onBack) { this.app.audio.click(); this.onBack(); }
    if (nav.start && this.onStart) this.onStart();
  }

  // ------------------------------------------------------------ screens
  screen_main() {
    if (this.app.match && this.app.match.attract) this.app.match.show(0, 0);
    const logo = el('div', 'logo', this.root);
    logo.innerHTML = '<div class="logo-top">ROCKET</div><div class="logo-bottom">ARENA</div>';
    const p = this.panel();
    p.classList.add('main-panel');
    this.button(p, 'PLAY VS CPU', () => this.show('setup', 'solo'), 'primary');
    if (this.app.claude.present) this.button(p, 'PLAY WITH AI', () => this.show('ai'));
    this.button(p, '2 PLAYERS: VERSUS', () => this.show('setup', 'versus'));
    this.button(p, '2 PLAYERS: CO-OP', () => this.show('setup', 'coop'));
    this.button(p, 'CHANGE CAR &amp; BOOST', () => this.show('garage'));
    this.button(p, 'SETTINGS', () => this.show('settings'));
    this.button(p, 'CONTROLS', () => this.show('controls'));
    this.button(p, 'CREDITS', () => this.show('credits'));
    if (document.fullscreenEnabled) this.button(p, 'FULLSCREEN', () => this.app.toggleFullscreen());
    else if (this.app.screen.needsApp) this.button(p, 'FULL SCREEN', () => this.show('homeScreen'));
    const foot = el('div', 'footer', this.root);
    this.padStatus(foot);
  }

  padStatus(foot) {
    const update = () => {
      const pads = this.app.input.connectedPads();
      if (this.app.input.gamepadBlocked) {
        foot.innerHTML = '<span class="footer-hint warn">Controllers are blocked on this page. Keyboard &amp; mouse work. For controllers, open the game from its own web address.</span>';
        return;
      }
      foot.innerHTML = pads.length
        ? pads.map((p, i) => `<span class="pad-chip">${padLabel(p.id)} ${i + 1}</span>`).join('') + '<span class="footer-hint">A select · B back</span>'
        : this.app.screen.phone ? '<span class="footer-hint">Pair your controller in Bluetooth settings, then tap the screen once and press any button</span>'
        : '<span class="footer-hint">Connect an Xbox controller and press any button · or use mouse / keyboard (Enter to select)</span>';
    };
    update();
    this.footerTimer = setInterval(() => { if (!foot.isConnected) clearInterval(this.footerTimer); else update(); }, 1000);
  }

  // a match from the chosen settings, or from one Claude made
  matchCfg(mode, humans, idea = null) {
    const s = this.app.settings;
    const base = { mode, map: s.map, gameMode: s.gameMode, mutators: { ...s.mutators }, items: s.items, teamSize: s['teamSize_' + mode], duration: s.duration, difficulty: s.difficulty, split: s.split, humans };
    if (!idea) return base;
    const { name, map, gameMode, mutators, items, teamSize, duration, difficulty, sky, rivals, mates } = idea;
    return { ...base, title: name, map, gameMode, mutators, items, teamSize, duration, difficulty, sky, rivals, mates };
  }

  screen_setup(mode) {
    const s = this.app.settings;
    const m = MODES[mode];
    const p = this.panel(m.title, mode === 'solo' ? 'You (blue) vs CPU (orange)' : mode === 'versus' ? 'Player 1 (blue) vs Player 2 (orange) · split screen' : 'Player 1 & Player 2 (blue) vs CPU (orange) · split screen');
    const teamSizes = mode === 'coop' ? [{ label: '2 vs 2', value: 2 }, { label: '3 vs 3', value: 3 }] : [{ label: '1 vs 1', value: 1 }, { label: '2 vs 2', value: 2 }, { label: '3 vs 3', value: 3 }];
    const key = 'teamSize_' + mode;
    if (!teamSizes.some((t) => t.value === s[key])) s[key] = teamSizes[0].value;
    // the choices that matter most come first, so they are on screen when this opens
    this.button(p, mode === 'solo' ? 'KICK OFF' : 'CONTINUE', () => go(), 'primary');
    const room = (v) => { if (this.app.match.attract) this.app.match.setMap(v); };
    const modeRow = this.option(p, 'Game mode', GAME_MODES, () => s.gameMode, (v) => {
      const was = s.gameMode;
      s.gameMode = v; sync();
      if (v === 'hoops') room('hoops'); else if (was === 'hoops') room(s.map === 'random' ? 'stadium' : s.map);
    });
    const blurb = el('div', 'mode-blurb', p);
    const power = this.option(p, 'Power-ups', [{ label: 'All, random', value: 'all' }].concat(ITEM_KEYS.map((k) => ({ label: `${ITEMS[k].name} only`, value: k }))), () => s.items, (v) => { s.items = v; });
    const mapRow = this.option(p, 'Map', [{ label: 'Random', value: 'random' }].concat(list(MAPS)), () => s.map, (v) => { s.map = v; sync(); room(v); });
    const place = el('div', 'mode-blurb', p);
    // rows that do not apply to the chosen mode are hidden and skipped
    const sync = () => {
      blurb.textContent = (GAME_MODES.find((g) => g.value === s.gameMode) || GAME_MODES[0]).blurb;
      place.textContent = MAPS[s.map] ? MAPS[s.map].blurb : 'A different map every match.';
      const extra = [[power, s.gameMode === 'rumble'], [mapRow, s.gameMode !== 'hoops']];
      this.items = this.items.filter((i) => i !== power && i !== mapRow);
      this.items.splice(this.items.indexOf(modeRow) + 1, 0, ...extra.filter((e) => e[1]).map((e) => e[0]));
      for (const [row, on] of extra) row.el.classList.toggle('hidden', !on);
      place.classList.toggle('hidden', s.gameMode === 'hoops');
    };
    sync();
    this.option(p, 'Team size', teamSizes, () => s[key], (v) => { s[key] = v; });
    this.option(p, 'Match length', [{ label: '3 minutes', value: 180 }, { label: '5 minutes', value: 300 }, { label: '7 minutes', value: 420 }, { label: '1 minute', value: 60 }, { label: 'Unlimited', value: 0 }], () => s.duration, (v) => { s.duration = v; });
    this.option(p, 'CPU skill', [{ label: 'Rookie', value: 'rookie' }, { label: 'Pro', value: 'pro' }, { label: 'All-Star', value: 'allstar' }], () => s.difficulty, (v) => { s.difficulty = v; });
    this.worldOptions(p);
    if (mode !== 'solo') this.option(p, 'Split screen', [{ label: 'Top / Bottom', value: 'horizontal' }, { label: 'Side by side', value: 'vertical' }], () => s.split, (v) => { s.split = v; });
    // your car and boost, shown live behind the menu
    for (let i = 0; i < (mode === 'solo' ? 1 : 2); i++) {
      const who = mode === 'solo' ? '' : `P${i + 1} `, room = this.app.match, side = mode === 'versus' ? i : 0;
      const show = () => { if (room.attract) room.show(i, side); };
      this.carOption(p, who + 'Car', 'body', i, show);
      this.carOption(p, who + 'Boost trail', 'boost', i, () => { show(); if (room.attract) room.tryBoost(); });
    }
    for (const k of ['boost', 'boostPower']) this.option(p, MUTATORS[k].label, MUTATORS[k].options.map(([value, label]) => ({ value, label })), () => s.mutators[k], (v) => { s.mutators[k] = v; });
    const changed = Object.keys(MUTATORS).filter((k) => s.mutators[k] !== DEFAULT_MUTATORS[k]).length;
    this.button(p, `MUTATORS<em>${changed ? changed + ' on' : 'Default'}</em>`, () => this.show('mutators', mode));
    const go = () => {
      this.app.saveSettings();
      if (mode === 'solo') this.app.startMatch(this.matchCfg(mode, [{ device: { type: 'any' }, team: 0, name: 'You', look: { ...s.looks[0] } }]));
      else this.show('join', mode);
    };
    this.button(p, 'BACK', () => this.show('main'));
    this.onBack = () => this.show('main');
    this.focus = 0;
  }

  // picks one part of player i's look
  carOption(parent, label, key, i, after) {
    const looks = this.app.settings.looks;
    this.option(parent, label, list(key === 'body' ? BODIES : BOOSTS), () => looks[i][key], (v) => { looks[i][key] = v; this.app.saveSettings(); after(); });
  }

  screen_mutators(mode) {
    const m = this.app.settings.mutators;
    const p = this.panel('MUTATORS', 'Bend the rules. These apply to every mode; Snow Day keeps its own puck size.');
    for (const [k, d] of Object.entries(MUTATORS)) this.option(p, d.label, d.options.map(([value, label]) => ({ value, label })), () => m[k], (v) => { m[k] = v; });
    const back = () => { this.app.saveSettings(); this.show('setup', mode); };
    this.button(p, 'RESET ALL', () => { Object.assign(m, DEFAULT_MUTATORS); for (const it of this.items) if (it.render) it.render(); });
    this.button(p, 'DONE', back, 'primary');
    this.onBack = back;
  }

  screen_pause() {
    const p = this.panel('PAUSED');
    this.button(p, 'RESUME', () => this.app.resume(), 'primary');
    // swap cars without leaving the match
    const m = this.app.match;
    m.humans.forEach((h, i) => {
      const who = m.humans.length > 1 ? `P${i + 1} ` : '';
      const wear = () => { h.model.setLook(this.app.settings.looks[i]); this.app.lastCfg.humans[i].look = { ...this.app.settings.looks[i] }; };
      this.carOption(p, who + 'Car', 'body', i, wear);
      this.carOption(p, who + 'Boost trail', 'boost', i, wear);
    });
    this.button(p, 'RESTART MATCH', () => this.app.restartMatch());
    this.button(p, 'CONTROLS', () => this.show('pauseControls'));
    this.button(p, 'QUIT TO MENU', () => this.app.quitToMenu());
    this.onBack = () => this.app.resume();
    this.onStart = () => this.app.resume();
  }

  screen_results(r) {
    const p = this.panel(r.winner === 0 ? 'BLUE TEAM WINS' : 'ORANGE TEAM WINS');
    p.classList.add('wide', 'results', r.winner === 0 ? 'win-blue' : 'win-orange');
    el('div', 'final-score', p, `<span class="b">${r.scores[0]}</span><span class="dash">–</span><span class="o">${r.scores[1]}</span>`);
    const rows = r.rows.map((x) => `<tr class="team${x.team}"><td class="nm">${x.name === r.mvp ? '<span class="mvp">MVP</span> ' : ''}${esc(x.name)}${x.human ? '' : ' <span class="cpu">CPU</span>'}</td><td>${x.score}</td><td>${x.goals}</td><td>${x.assists}</td><td>${x.saves}</td><td>${x.shots}</td><td>${x.demos}</td></tr>`).join('');
    el('table', 'stats', p, `<tr><th>Player</th><th>Score</th><th>Goals</th><th>Assists</th><th>Saves</th><th>Shots</th><th>Demos</th></tr>${rows}`);
    this.button(p, 'REMATCH', () => this.app.restartMatch(), 'primary');
    if (this.app.claude.usable) r.humans.forEach((h, i) => this.button(p, r.humans.length > 1 ? `ASK THE COACH: PLAYER ${i + 1}` : 'ASK THE COACH', () => (h.report ? this.show('coach', { r, i }) : this.askCoach(r, i))));
    this.button(p, 'MAIN MENU', () => this.app.quitToMenu());
    this.onBack = () => this.app.quitToMenu();
  }
}

// the rest of Menu lives next door, one file per job
Object.assign(Menu.prototype, garage, join, settings, ai);
