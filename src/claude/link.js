// The line to Claude. When the game runs as a Claude artifact the page may ask Claude things,
// speak in a Claude voice and take dictation. Anywhere else `present` stays false and the
// game simply has no AI menu.
const GONE = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

export const SAY = {
  not_granted: 'Claude is not allowed on this page. Reload and allow it to use this.',
  sampling_disabled: 'Claude is not available for this account.',
  rate_limited: 'Too many requests, or your Claude limit is used up. Try again later.',
  session_expired: 'Please sign in to Claude again.',
  refused: 'Claude would rather not do that one. Try another idea.',
  invalid_json: 'That answer came out garbled. Try again.',
};
export const explain = (e) => SAY[e && e.code] || 'Claude did not answer. Try again.';

export class ClaudeLink {
  constructor(audio) {
    this.audio = audio;
    this.present = typeof window !== 'undefined' && !!(window.claude && window.claude.use);
    this.off = false; // the player said no, or Claude cannot run here
    this.wait = 0; // no unasked requests before this time
    this.speaking = false;
    this.ready = this.present ? this.connect() : Promise.resolve(false);
  }

  async connect() {
    const use = (name) => Promise.resolve(window.claude.use(name)).catch(() => null);
    const voice = use('tts').then((t) => {
      this.tts = t;
      if (t && t.onState) t.onState(({ state }) => this.setSpeaking(state === 'speaking'));
    });
    const ear = use('dictation').then((d) => {
      this.ear = d;
      if (!d) return;
      d.onPartial(({ text }) => this.heard && this.heard(this.said + text));
      d.onFinal(({ text }) => { this.said += text + ' '; if (this.heard) this.heard(this.said); });
      d.onState(({ state }) => { if (state === 'idle' && this.earDone) { const f = this.earDone; this.earDone = null; f(this.said.trim()); } });
    });
    this.extras = Promise.all([voice, ear]).catch(() => {});
    this.sample = await use('sample');
    this.present = !!this.sample;
    return this.present;
  }

  get usable() { return this.present && !this.off; }

  // resolves with the parsed answer or rejects with {code}
  async ask(prompt, signal) {
    await this.ready;
    if (!this.usable) throw { code: 'not_granted' };
    try {
      return await this.sample.json(prompt, { cache: false, signal });
    } catch (e) {
      if (e && GONE.has(e.code)) this.off = true;
      if (e && e.code === 'rate_limited') this.wait = performance.now() + 120000;
      throw e || { code: 'upstream_error' };
    }
  }

  setSpeaking(on) {
    this.speaking = on;
    this.audio.duck(on);
  }

  // lines: [{ text, voice }]
  speak(lines) {
    if (!this.tts || !lines.length) return;
    const over = () => this.setSpeaking(false);
    try {
      Promise.resolve(this.tts.speak(lines.map((l) => ({ ...l, language: 'en' })))).then(over, (e) => {
        over();
        if (e && e.code === 'not_granted') this.tts = null;
      });
    } catch (e) { over(); }
  }

  hush() { if (this.tts && this.speaking) { try { this.tts.stop(); } catch (e) { /* nothing to stop */ } } this.setSpeaking(false); }

  hold(on) { if (this.tts && this.speaking) { try { if (on) this.tts.pause(); else this.tts.resume(); } catch (e) { /* not speaking */ } } }

  // must run straight from the key, click or button press
  listen(heard, done, failed) {
    this.said = '';
    this.heard = heard;
    this.earDone = done;
    const fail = (e) => { this.earDone = null; failed(e && e.code === 'not_granted' ? 'The microphone is not allowed on this page.' : 'The microphone did not start. Click SAY IT with the mouse, or pick an idea.'); };
    try { Promise.resolve(this.ear.start()).catch(fail); } catch (e) { fail(e); }
  }

  stopListening() { if (this.ear) { try { Promise.resolve(this.ear.stop()).catch(() => {}); } catch (e) { /* already stopped */ } } }
}
