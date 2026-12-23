// Two-player join screen: who is on which controller and team.
import { TEAM_COLORS } from '../config.js';
import { padLabel } from '../input.js';
import { el } from './shared.js';

export const join = {
  screen_join(mode) {
    const s = this.app.settings;
    const input = this.app.input;
    const p = this.panel('PRESS TO JOIN', 'Controller players press <b>A</b>. The keyboard &amp; mouse player clicks a slot or presses <b>Space</b>.');
    const blocked = el('div', 'join-blocked', p);
    const slotsEl = el('div', 'join-slots', p);
    this.joinSlots = [null, null];
    const sameDev = (a, b) => a && b && a.type === b.type && (a.type === 'pad' ? a.index === b.index : a.layout === b.layout);
    const devName = (d) => (d.type === 'pad'
      ? '' + padLabel(input.pads[d.index]?.id)
      : d.layout === 'p1' ? 'Keyboard &amp; Mouse' : 'Keyboard (arrow keys)');
    const ready = () => !!(this.joinSlots[0] && this.joinSlots[1]);
    let render = () => {};
    const join = (dev, pref) => {
      if (this.joinSlots.some((d) => sameDev(d, dev))) return false;
      const free = pref >= 0 && !this.joinSlots[pref] ? pref : this.joinSlots.findIndex((d) => !d);
      if (free < 0) return false;
      this.joinSlots[free] = dev;
      this.app.audio.select();
      if (dev.type === 'pad') input.rumble(dev, 0.5, 0.5, 150);
      render();
      return true;
    };
    const slotEls = [0, 1].map((i) => {
      const team = mode === 'versus' ? i : 0;
      const box = el('div', 'join-slot team' + team, slotsEl);
      el('div', 'join-title', box, `PLAYER ${i + 1}`);
      const body = el('div', 'join-body', box);
      // clicking an empty slot joins the keyboard & mouse player there
      box.addEventListener('click', () => {
        if (this.joinSlots[i]) return;
        if (!join({ type: 'kb', layout: 'p1' }, i)) join({ type: 'kb', layout: 'p2' }, i);
      });
      return { box, body, team };
    });
    const status = el('div', 'join-status', p);
    const start = () => {
      if (!ready()) return;
      const humans = this.joinSlots.map((d, i) => ({ device: d, team: mode === 'versus' ? i : 0, name: `Player ${i + 1}`, look: { ...s.looks[i] } }));
      const ts = s['teamSize_' + mode];
      this.app.startMatch({ mode, map: s.map, gameMode: s.gameMode, mutators: { ...s.mutators }, items: s.items, teamSize: ts, duration: s.duration, difficulty: s.difficulty, split: s.split, humans });
    };
    const startBtn = this.button(p, 'START MATCH', start, 'primary');
    this.button(p, 'BACK', () => this.show('setup', mode));
    render = () => {
      slotEls.forEach((se, i) => {
        const d = this.joinSlots[i];
        se.box.classList.toggle('joined', !!d);
        se.box.classList.toggle('clickable', !d);
        if (d) {
          const leave = d.type === 'pad' ? 'Press B to leave' : 'Press Backspace to leave';
          se.body.innerHTML = `<div class="join-device">${devName(d)}</div><div class="join-team" style="color:${TEAM_COLORS[se.team].css}">${se.team === 0 ? 'BLUE' : 'ORANGE'} TEAM</div><div class="join-leave">${leave}</div>`;
        } else {
          se.body.innerHTML = '<div class="join-wait">Press <b>A</b> on a controller<br><span><b>Click here</b> or press <b>Space</b> for keyboard &amp; mouse</span></div>';
        }
      });
      status.innerHTML = ready() ? '<b>Ready!</b> Press <b>A</b>, <b>Start</b>, <b>Enter</b> or click <b>Start match</b>' : 'Waiting for players…';
      status.classList.toggle('ready', ready());
      startBtn.el.classList.toggle('hidden', !ready());
      blocked.innerHTML = input.gamepadBlocked
        ? 'This page is not allowed to read game controllers, so only keyboard &amp; mouse work here. To play with a controller, open the game from its own web address (GitHub Pages) or from the downloaded <b>index.html</b>.'
        : '';
      blocked.classList.toggle('hidden', !input.gamepadBlocked);
    };
    render();
    this.custom = (nav) => {
      // controllers
      for (const st of input.connectedPads()) {
        const dev = { type: 'pad', index: st.index };
        const slot = this.joinSlots.findIndex((d) => sameDev(d, dev));
        if (st.pressed('a') || st.pressed('menu')) {
          if (slot < 0) join(dev, -1);
          else if (ready()) { start(); return true; }
        }
        if (st.pressed('b')) {
          if (slot >= 0) { this.joinSlots[slot] = null; this.app.audio.click(); render(); } else { this.show('setup', mode); return true; }
        }
      }
      // keyboard: Space joins keyboard & mouse, Enter joins a second keyboard player on the arrow keys
      const kb = (code) => input.keysPressed.has(code);
      if (ready() && (kb('Space') || kb('Enter') || kb('NumpadEnter'))) { start(); return true; }
      if (kb('Space')) join({ type: 'kb', layout: 'p1' }, -1);
      if (kb('Enter') || kb('NumpadEnter')) join({ type: 'kb', layout: 'p2' }, -1);
      if (kb('Backspace')) {
        for (let i = 1; i >= 0; i--) if (this.joinSlots[i] && this.joinSlots[i].type === 'kb') { this.joinSlots[i] = null; render(); break; }
      }
      if (kb('Escape')) { this.show('setup', mode); return true; }
      if (input.gamepadBlocked && !this.blockedShown) { this.blockedShown = true; render(); }
      return true; // swallow normal navigation; buttons still work with the mouse
    };
  },
};
