import { READY, MOODS, describe, readBattle } from './battle.js';
import { isTouchDevice } from './input.js';

// ---------------------------------------------------------------------------
// "Your own battle": say what you want to fight and Claude builds it, or take one
// of the ready-made ones. And the master's panel, where Claude reads the fight you
// have just had. Everything Claude writes goes on the page as plain text.
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const LAST = 'samurai-last-battle';

const HINTS = [
  'Two brothers who do not trust each other, in the fog',
  'An old teacher who has gone blind, by moonlight',
  'The dragon, but it is in a very bad mood',
  'Ten bandits in a storm, and make me strong',
  'A tax collector and his bodyguard',
];

export class BattleScreen {
  constructor(oracle, { onBegin, record, muted }) {
    this.o = oracle;
    this.onBegin = onBegin;
    this.record = record;
    this.muted = muted;
    this.el = $('menu-battle');
    this.words = $('b-words');
    this.go = $('b-go');
    this.mic = $('b-mic');
    this.voice = $('b-voice');
    this.status = $('b-status');
    this.ideas = $('b-ideas');
    this.card = $('b-card');
    this.begin = $('b-begin');
    this.drop = $('b-drop');
    this.back = $('b-back');
    this.battle = null;
    this.shown = false;
    this.words.placeholder = `For example: ${HINTS[Math.floor(Math.random() * HINTS.length)]}`;

    this.list = $('b-list');
    this.readyBtns = READY.map((b) => this.idea(b));
    this.list.append(...this.readyBtns);
    try {
      this.keep(readBattle(JSON.parse(localStorage.getItem(LAST) || 'null')));
    } catch {
      // Nothing kept.
    }

    this.go.addEventListener('click', () => (this.o.busy ? this.cancel() : this.build()));
    this.begin.addEventListener('click', () => this.battle && this.onBegin(this.battle));
    this.drop.addEventListener('click', () => this.show(null));
    this.voice.addEventListener('click', () => toggleVoice(this.o));
    this.mic.addEventListener('click', () => this.listen());
    this.words.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        this.build();
      }
    });
    this.words.addEventListener('input', () => this.sync());
    this.o.onChange(() => this.sync());
    this.restore();
    this.sync();
  }

  idea(b, again = false) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'idea';
    const t = document.createElement('b');
    t.textContent = again ? `Again: ${b.title}` : b.title;
    const s = document.createElement('span');
    s.textContent = `${describe(b)} · ${MOODS[b.mood].name.toLowerCase()}`;
    el.append(t, s);
    el.addEventListener('click', () => this.show(b));
    return el;
  }

  // The last battle Claude built stays at the top of the list, to fight again.
  keep(b) {
    if (!b) return;
    if (this.lastBtn) {
      this.lastBtn.remove();
      this.readyBtns.shift();
    }
    this.lastBtn = this.idea(b, true);
    this.readyBtns.unshift(this.lastBtn);
    this.list.prepend(this.lastBtn);
    this.onNew?.(this.lastBtn);
  }

  // What was typed survives a reload of the page (a new version of it, say).
  restore() {
    const h = window.claude?.hot;
    try {
      h?.snapshot?.(() => ({ words: this.words.value }));
      const put = (d) => {
        if (typeof d?.words === 'string' && !this.words.value) this.words.value = d.words.slice(0, 600);
        this.sync();
      };
      if (h?.ready) h.ready(put);
      else put(h?.data);
    } catch {
      // A nicety only.
    }
  }

  // The controls on show, in the order the arrows and the d-pad walk them.
  items() {
    const all = this.battle ? [this.begin, this.drop, this.voice, this.back] : [this.words, this.go, this.mic, ...this.readyBtns, this.voice, this.back];
    return all.filter((e) => !e.hidden && !e.disabled && !e.closest('[hidden]'));
  }

  first() {
    const it = this.items();
    if (this.battle) return it.indexOf(this.begin);
    // On a phone, focusing the box would throw the keyboard up.
    return Math.max(0, it.indexOf(this.o.canAsk && !isTouchDevice() ? this.words : this.readyBtns[0]));
  }

  open() {
    this.shown = true;
    this.say('');
    this.show(null, false);
    this.o.soundButton($('b-slot')).then(() => this.sync());
  }

  close() {
    this.shown = false;
    this.cancel();
    this.words.blur();
    if (this.o.platformButton) this.o.soundButton(null);
  }

  sync() {
    const can = this.o.canAsk;
    $('b-ask').hidden = !can;
    // Say why there is no box.
    const none = $('b-none');
    this.absent ||= none.textContent;
    none.hidden = can;
    none.textContent = this.said || (this.o.asked ? this.absent : 'Looking for Claude…');
    this.go.textContent = this.o.busy ? 'Stop' : 'Build it';
    this.go.disabled = !this.o.busy && this.words.value.trim().length < 2;
    this.mic.hidden = !can || !this.o.dictation;
    this.mic.textContent = this.listening ? 'Stop listening' : 'Speak';
    voiceLabel(this.voice, this.o);
    $('b-slot').hidden = !this.o.platformButton;
    this.onItems?.();
  }

  say(text) {
    this.status.textContent = text;
  }

  cancel() {
    this.o.stop();
    if (this.listening) this.o.dictation?.stop().catch(() => {});
    this.sync();
  }

  async build() {
    const words = this.words.value.trim();
    if (words.length < 2 || this.o.busy || !this.o.canAsk) return;
    this.words.blur();
    this.say('Claude is thinking it over');
    const p = this.o.battle(words, this.record(), ({ title, omen }) => {
      if (title) this.say(omen ? `${title}. ${omen}` : title);
    });
    this.sync();
    const r = await p;
    this.sync();
    if (!this.shown) return;
    if (r.ok) {
      this.say('');
      try {
        this.keep(r.ok);
        localStorage.setItem(LAST, JSON.stringify(r.ok));
      } catch {
        // Not kept; fine.
      }
      this.show(r.ok);
    } else {
      this.said = this.o.canAsk ? '' : r.trouble;
      this.say(r.trouble || '');
      this.sync();
    }
  }

  show(b, focus = true) {
    this.battle = b;
    this.card.hidden = !b;
    this.ideas.hidden = !!b;
    if (b) {
      $('b-title').textContent = b.title;
      $('b-omen').textContent = b.omen;
      $('b-who').textContent = `${describe(b)} · ${MOODS[b.mood].name.toLowerCase()}`;
      const named = b.boss ? [] : b.waves.flatMap((w) => w.foes).filter((f) => f.name).map((f) => f.name);
      $('b-names').textContent = [...new Set(named)].join(' · ');
    }
    this.sync();
    if (focus) this.onFocus?.(this.first());
  }

  // Dictation, where the browser has it. (On a phone, the keyboard has its own microphone.)
  listen() {
    const d = this.o.dictation;
    if (!d) return;
    if (this.listening) {
      d.stop().catch(() => {});
      return;
    }
    if (!this.heard) {
      this.heard = true;
      let base = '';
      d.onState(({ state }) => {
        if (state === 'starting') base = this.words.value;
        this.listening = state === 'starting' || state === 'listening';
        this.sync();
      });
      d.onPartial(({ text }) => {
        this.words.value = `${base}${base && text ? ' ' : ''}${text}`.slice(0, 600);
        this.sync();
      });
      d.onFinal(({ text }) => {
        base = `${base}${base ? text : text.trimStart()}`.slice(0, 600);
        this.words.value = base;
        this.sync();
      });
    }
    d.start().catch((e) => {
      if (e?.code === 'not_granted' || e?.code === 'unavailable') this.o.dictation = null;
      this.listening = false;
      this.sync();
    });
  }
}

function voiceLabel(btn, o) {
  btn.hidden = !o.tts || o.platformButton;
  btn.textContent = o.speaking ? 'Stop voice' : o.voiceOn ? 'Voice: on' : 'Voice: off';
}

function toggleVoice(o) {
  if (o.speaking) o.hush();
  else o.voiceOn = !o.voiceOn;
  o.changed();
}

export class Master {
  constructor(oracle, { muted }) {
    this.o = oracle;
    this.muted = muted;
    this.el = $('master');
    this.advice = $('ms-advice');
    this.haiku = $('ms-haiku');
    this.voice = $('ms-voice');
    this.done = $('ms-close');
    this.ask = $('ask-master');
    this.isOpen = false;
    this.done.addEventListener('click', () => this.close());
    this.voice.addEventListener('click', () => {
      const was = this.o.speaking;
      toggleVoice(this.o);
      if (!was && this.o.voiceOn) this.speak();
    });
    this.o.onChange(() => voiceLabel(this.voice, this.o));
    // A tap in here is not a tap to rise.
    for (const el of [this.el, this.ask]) for (const ev of ['pointerdown', 'keydown']) el.addEventListener(ev, (e) => e.stopPropagation());
    this.el.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') this.close();
    });
  }

  // The button that offers it, once he has fallen or won.
  offer(on) {
    this.ask.hidden = !(on && this.o.canAsk && !this.isOpen);
  }

  async open(facts, closeText) {
    if (this.isOpen || !this.o.canAsk) return;
    this.isOpen = true;
    this.offer(false);
    this.text = '';
    this.advice.textContent = 'He looks at the grass for a while';
    this.haiku.textContent = '';
    this.done.textContent = closeText;
    this.el.hidden = false;
    this.done.focus({ preventScroll: true });
    const run = (this.run = {});
    const f = await facts();
    if (this.run !== run) return;
    const r = await this.o.master(f, (t) => this.run === run && this.write(t));
    if (this.run !== run) return;
    if (r.ok) {
      this.write(r.ok);
      this.speak();
    } else if (r.trouble) {
      this.haiku.textContent = '';
      this.advice.textContent = r.trouble.replace(/ The ready-made.*$/, '');
    }
  }

  write(t) {
    this.text = t.trim();
    const [a, ...h] = this.text.split(/\n\s*\n/);
    this.advice.textContent = a.trim();
    this.haiku.textContent = h.join('\n').trim();
  }

  speak() {
    if (!this.text) return;
    const [a, ...h] = this.text.split(/\n\s*\n/);
    this.o.say([{ who: 'master', text: a }, { who: 'master', text: h.join(' ').replace(/\n+/g, ', '), rate: 0.85, gap: 900 }], this.muted());
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.run = null;
    this.el.hidden = true;
    this.o.stop();
    this.o.hush();
    this.onClose?.();
  }
}
