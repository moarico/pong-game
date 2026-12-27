import { readBattle, battlePrompt, masterPrompt } from './battle.js';

// ---------------------------------------------------------------------------
// The link to Claude. When the game is opened inside Claude, the page may ask
// it things on the player's own account (the player is asked first), have lines
// read aloud, and take dictation. Anywhere else, or if the player says no, all
// of this is simply absent and the game plays on without it. Claude is only ever
// asked when the player presses a button for it.
// ---------------------------------------------------------------------------

// What to tell the player, by error code. `gone`: do not offer it again this visit.
const TROUBLE = {
  not_granted: { say: 'Claude was not allowed here, so your own words will have to wait. The ready-made battles still work.', gone: true },
  sampling_disabled: { say: 'Claude is not available on this account. The ready-made battles still work.', gone: true },
  not_declared: { say: 'Claude is not available on this page.', gone: true },
  capability_disabled: { say: 'Claude is not available in this view.', gone: true },
  capability_removed: { say: 'Claude is not available in this view.', gone: true },
  rate_limited: { say: 'Claude has been asked a lot just now. Try again in a little while.' },
  session_expired: { say: 'You have been signed out of Claude. Sign in again, then retry.' },
  refused: { say: 'Claude would not take that one on. Try other words.' },
  invalid_json: { say: 'The answer came back garbled. Try again.' },
  empty_completion: { say: 'Nothing came back. Try again, perhaps with fewer words.' },
  prompt_too_large: { say: 'That is too long. Try fewer words.' },
};
const LOST = { say: 'The line to Claude dropped. Try again.' };

const VOICES = ['rounded', 'glassy', 'airy', 'buttery'];

export class Oracle {
  constructor() {
    this.sample = null;
    this.tts = null;
    this.dictation = null;
    this.images = false;
    this.asked = false; // whether the page has heard back about what it may use
    this.voiceOn = true;
    this.platformButton = false; // some devices draw their own sound button
    this.voiceOf = new Map();
    this.listeners = [];
    this.ctl = null;
    this.connect();
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  changed() {
    for (const fn of this.listeners) fn();
  }

  connect() {
    const c = window.claude;
    if (!c?.use) {
      this.asked = true;
      return;
    }
    const get = (name, then) => Promise.resolve(c.use(name)).catch(() => null).then((ns) => {
      if (ns) then(ns);
      this.changed();
    });
    get('sample', async (s) => {
      this.sample = s;
      const lim = await Promise.resolve(s.limits?.()).catch(() => null);
      this.images = !!lim?.images;
    }).then(() => {
      this.asked = true;
      this.changed();
    });
    get('tts', (t) => {
      this.tts = t;
      t.onState?.(({ state, reason }) => {
        this.speaking = state !== 'idle';
        if (reason === 'not_granted' || reason === 'unavailable') this.tts = null;
        // Stopped by hand: stay quiet until asked again.
        if (reason === 'viewer_stopped') this.voiceOn = false;
        this.changed();
      });
    });
    get('dictation', (d) => { this.dictation = d; });
  }

  get canAsk() {
    return !!this.sample;
  }

  get busy() {
    return !!this.ctl;
  }

  stop() {
    this.ctl?.abort();
    this.ctl = null;
  }

  // Turns a rejection into something to say. Null when the player stopped it themselves.
  trouble(e) {
    if (e?.code === 'cancelled') return null;
    const t = TROUBLE[e?.code] || LOST;
    if (t.gone) this.sample = null;
    this.changed();
    return t.say;
  }

  async ask(run) {
    this.stop();
    const ctl = new AbortController();
    this.ctl = ctl;
    try {
      return { ok: await run(ctl.signal) };
    } catch (e) {
      return { trouble: this.trouble(e) };
    } finally {
      if (this.ctl === ctl) this.ctl = null;
    }
  }

  // The player's words -> a battle. onPeek gets the title and opening line as they are written.
  battle(words, record, onPeek) {
    return this.ask(async (signal) => {
      const d = await this.sample.json(battlePrompt(words.slice(0, 1200), record), {
        cache: false,
        signal,
        effort: 'low',
        onText: ({ text }) => onPeek?.({ title: peek(text, 'title'), omen: peek(text, 'omen') }),
      });
      const b = readBattle(d);
      if (!b) throw { code: 'invalid_json', message: 'not a battle' };
      return b;
    });
  }

  // The master's reading of a fight: words as they are written, then the whole of it.
  master({ picture, ...facts }, onText) {
    return this.ask(async (signal) => {
      const o = { cache: false, signal, effort: 'low', onText: ({ text }) => onText?.(text) };
      if (picture && this.images) o.images = [picture];
      const { text } = await this.sample(masterPrompt({ ...facts, hasPicture: !!o.images }), o);
      return text;
    });
  }

  // --- the voice ------------------------------------------------------------------

  // Reads lines aloud, after whatever is being said. who: the speaker, always in one voice.
  say(lines, muted = false) {
    if (!this.tts || !this.voiceOn || muted) return;
    const list = (Array.isArray(lines) ? lines : [lines]).filter((l) => l.text).map((l) => ({ text: l.text.slice(0, 1900), voice: this.voice(l.who || ''), rate: l.rate ?? 0.95, gapBeforeMs: l.gap ?? 250 }));
    if (!list.length) return;
    Promise.resolve(this.tts.add(list)).catch((e) => {
      if (e?.code === 'not_granted' || e?.code === 'unavailable') {
        this.tts = null;
        this.changed();
      }
    });
  }

  hush() {
    if (this.tts && this.speaking) Promise.resolve(this.tts.stop()).catch(() => {});
  }

  voice(who) {
    if (!this.voiceOf.has(who)) this.voiceOf.set(who, who === 'master' ? 'rounded' : VOICES[this.voiceOf.size % VOICES.length]);
    return this.voiceOf.get(who);
  }

  // Where the device insists on its own sound button, give it room; true if it does.
  async soundButton(slot) {
    if (!this.tts?.soundButton) return false;
    this.platformButton = await Promise.resolve(this.tts.soundButton(slot, { tone: 'dark' })).catch(() => false);
    return this.platformButton;
  }
}

// A string field out of JSON that is still being written.
function peek(s, key) {
  const m = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`).exec(s);
  if (!m) return '';
  try {
    return JSON.parse(`"${m[1].replace(/\\$/, '').replace(/\\u[0-9a-f]{0,3}$/i, '')}"`);
  } catch {
    return m[1];
  }
}
