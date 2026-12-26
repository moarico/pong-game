// Sounds and music of the night show. Everything goes through its own channel, so skipping
// the show silences whatever is still ringing.

const CHORDS = [[110, 220, 261.6, 329.6], [87.3, 174.6, 220, 261.6], [130.8, 196, 261.6, 329.6], [98, 196, 246.9, 293.7]];

export const nightShow = {
  cine(name) {
    if (!this.ready) return;
    if (name === 'stop') { this.stopShow(); return; }
    if (!this.show) { this.show = this.ctx.createGain(); this.show.connect(this.master); }
    this.out = this.show;
    try { cues[name].call(this); } finally { this.out = null; }
  },

  stopShow() {
    const s = this.show;
    if (!s) return;
    this.show = null;
    s.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    setTimeout(() => s.disconnect(), 900);
  },

  // thousands of voices: swells to `gain` and dies away over `dur`
  crowd(dur, gain, f0, f1) {
    const ctx = this.ctx, t = ctx.currentTime, out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(gain, t + dur * 0.18);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(this.out || this.master);
    for (const [k, q] of [[1, 1.1], [1.9, 2.2], [0.55, 1.4]]) {
      const n = this.loopNoise(), bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f0 * k, t); bp.frequency.linearRampToValueAtTime(f1 * k, t + dur);
      n.connect(bp).connect(out);
      n.stop(t + dur + 0.05);
    }
  },

  kick(delay, gain = 0.8) { this.tone({ freq: 130, endFreq: 38, dur: 0.24, gain, delay }); this.burst({ dur: 0.03, gain: 0.25 * gain, freq: 2500, delay }); },
  clap(delay, gain = 0.4) { for (const d of [0, 0.012, 0.026]) this.burst({ dur: d ? 0.16 : 0.03, gain, freq: 1500, type: 'bandpass', q: 0.9, delay: delay + d }); },
};

// one bar of drums and bass, 1.16 seconds; `full` adds the lead line
function bar(full) {
  const n = this.barNo = (this.barNo || 0) + 1, b = 0.29, root = CHORDS[n % 4][0];
  for (let i = 0; i < 4; i++) { this.kick(i * b, 0.75); this.burst({ dur: 0.05, gain: 0.12, freq: 7000, type: 'highpass', delay: i * b + b / 2 }); }
  this.clap(b); this.clap(b * 3);
  for (let i = 0; i < 8; i++) this.tone({ freq: root * (i % 3 === 2 ? 2 : 1), dur: 0.13, gain: 0.16, type: 'sawtooth', delay: (i * b) / 2 + 0.01 });
  if (full) [1, 2, 3, 2, 3, 1, 2, 3].forEach((k, i) => this.tone({ freq: CHORDS[n % 4][k] * 2, dur: 0.12, gain: 0.05, type: 'square', delay: (i * b) / 2 }));
}

const cues = {
  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.7, gain: 0.08, type: 'triangle', delay: i * 0.09, attack: 0.02 }));
    this.crowd(2.2, 0.4, 700, 900);
  },
  lose() {
    [392, 330, 262].forEach((f, i) => this.tone({ freq: f, dur: 0.6, gain: 0.08, type: 'triangle', delay: i * 0.16, attack: 0.02 }));
    this.crowd(2, 0.25, 600, 420);
  },
  lamp() { // a breaker thrown somewhere up in the roof
    this.tone({ freq: 95, endFreq: 34, dur: 0.5, gain: 0.8 });
    this.burst({ dur: 0.35, gain: 0.5, freq: 1700, endFreq: 120 });
    this.tone({ freq: 118, endFreq: 60, dur: 0.6, gain: 0.05, type: 'sawtooth' });
  },
  phones() {
    this.crowd(2, 0.2, 450, 800);
    for (let i = 0; i < 26; i++) this.tone({ freq: 1500 + Math.random() * 2600, dur: 0.12, gain: 0.018, delay: Math.random() * 1.5 });
    this.tone({ freq: 110, dur: 1.9, gain: 0.1, type: 'sawtooth', attack: 1.6 });
  },
  bar() { bar.call(this, false); },
  bar2() { bar.call(this, true); },
  rise() { // stone and hydraulics
    this.tone({ freq: 46, endFreq: 70, dur: 2.2, gain: 0.4, type: 'sawtooth', attack: 0.3 });
    this.burst({ dur: 2.2, gain: 0.3, freq: 260, endFreq: 420, q: 1.5 });
    [440, 554, 659, 880].forEach((f, i) => this.tone({ freq: f, dur: 1.4, gain: 0.05, type: 'triangle', delay: 1.3 + i * 0.12, attack: 0.03 }));
  },
  launch() {
    this.burst({ dur: 2.6, gain: 0.8, freq: 350, endFreq: 5200, type: 'bandpass', q: 0.7 });
    this.tone({ freq: 55, endFreq: 440, dur: 2.65, gain: 0.2, type: 'sawtooth', attack: 0.4 });
    this.tone({ freq: 82.5, endFreq: 660, dur: 2.65, gain: 0.12, type: 'sawtooth', attack: 0.6 });
    for (let i = 0; i < 18; i++) this.kick(2.65 * (1 - Math.pow(1 - i / 18, 1.7)), 0.25 + i * 0.02); // a quickening roll
    this.crowd(2.8, 0.5, 600, 1500);
  },
  pop() {
    this.burst({ dur: 1.4, gain: 0.8, freq: 5000, endFreq: 90 });
    this.tone({ freq: 90, endFreq: 28, dur: 0.9, gain: 0.8 });
    for (let i = 0; i < 30; i++) this.burst({ dur: 0.04, gain: 0.12, freq: 5000, type: 'highpass', delay: 0.2 + Math.random() * 1.2 });
  },
  pad() { // slow chords and falling bells under the drones
    for (let c = 0; c < 4; c++) for (const f of CHORDS[(c + 1) % 4]) for (const d of [1, 1.005]) this.tone({ freq: f * d, dur: 2.5, gain: 0.035, type: 'sawtooth', delay: c * 2.05, attack: 0.7 });
    for (let i = 0; i < 32; i++) this.tone({ freq: CHORDS[(Math.floor(i / 8) + 1) % 4][1 + (i * 5) % 3] * (i % 4 ? 4 : 2), dur: 0.8, gain: 0.028, delay: i * 0.256 });
  },
  swarm() { // thousands of tiny motors moving at once
    for (const f of [310, 317, 326, 471]) this.tone({ freq: f, endFreq: f * 1.5, dur: 1.5, gain: 0.03, type: 'sawtooth', attack: 0.4 });
    this.burst({ dur: 1.5, gain: 0.22, freq: 900, endFreq: 3800, type: 'bandpass', q: 1.6 });
    this.crowd(2.4, 0.4, 550, 1000);
  },
  gather() { // everything rushes in, then nothing
    this.tone({ freq: 160, endFreq: 1900, dur: 1.1, gain: 0.14, type: 'sawtooth', attack: 0.95 });
    this.burst({ dur: 1.15, gain: 0.05, freq: 500, endFreq: 7000, type: 'bandpass', q: 1.2 });
    this.tone({ freq: 240, endFreq: 2850, dur: 1.1, gain: 0.08, type: 'triangle', attack: 1.0 });
  },
  boom() {
    this.burst({ dur: 3.6, gain: 1.0, freq: 4500, endFreq: 35 });
    this.tone({ freq: 62, endFreq: 18, dur: 3, gain: 1.0 });
    this.burst({ dur: 1.2, gain: 0.5, freq: 7000, endFreq: 2000, type: 'highpass', delay: 0.04 });
    this.crowd(4.6, 0.75, 750, 950);
    for (const [d, c, len] of [[0.5, 1, 0.5], [1.1, 3, 0.5], [1.7, 2, 2.6]]) for (const f of CHORDS[c]) this.tone({ freq: f * 2, dur: len, gain: 0.07, type: 'sawtooth', delay: d, attack: 0.02 });
  },
  ignite() { this.burst({ dur: 0.7, gain: 0.55, freq: 300, endFreq: 2400, type: 'bandpass' }); this.tone({ freq: 70, endFreq: 40, dur: 0.4, gain: 0.4 }); },
  whoosh() { this.burst({ dur: 0.55, gain: 0.5, freq: 700, endFreq: 3600, type: 'bandpass', q: 1.2 }); },
  thud() { this.tone({ freq: 110, endFreq: 32, dur: 0.5, gain: 0.75 }); this.burst({ dur: 0.3, gain: 0.5, freq: 1400, endFreq: 90 }); },
  zap() { this.burst({ dur: 0.18, gain: 0.3, freq: 4200, type: 'highpass' }); this.burst({ dur: 0.9, gain: 0.35, freq: 500, endFreq: 60, delay: 0.05 }); },
  hum() { for (const f of [55, 82.5, 110.6]) this.tone({ freq: f, endFreq: f * 2, dur: 1.65, gain: 0.14, type: 'sawtooth', attack: 1.2 }); },
  meteor() { // a roar that never stops getting closer
    this.burst({ dur: 5.3, gain: 0.35, freq: 90, endFreq: 1500 }); this.burst({ dur: 2.6, gain: 0.5, freq: 160, endFreq: 2600, delay: 2.7 });
    this.tone({ freq: 34, endFreq: 72, dur: 5.3, gain: 0.5, type: 'sawtooth', attack: 3 });
    for (let i = 0; i < 9; i++) this.kick(i * 0.58, 0.3 + i * 0.05);
  },
  wind() { // eight and a half seconds of storm
    for (const [f, q, g] of [[260, 1.6, 0.4], [620, 3, 0.22], [1300, 4, 0.12]]) { this.burst({ dur: 4.4, gain: g * 0.6, freq: f * 0.6, endFreq: f * 1.3, type: 'bandpass', q }); this.burst({ dur: 5.2, gain: g, freq: f, endFreq: f * 1.9, type: 'bandpass', q, delay: 3.4 }); }
    this.tone({ freq: 41, endFreq: 58, dur: 8.5, gain: 0.3, type: 'sawtooth', attack: 3 });
  },
  blast() {
    this.burst({ dur: 2.8, gain: 1.0, freq: 4200, endFreq: 40 }); this.tone({ freq: 66, endFreq: 20, dur: 2.2, gain: 0.95 });
    this.crowd(4, 0.75, 750, 950);
    for (const [d, c, len] of [[0.4, 0, 0.5], [0.95, 3, 0.5], [1.5, 2, 2.4]]) for (const f of CHORDS[c]) this.tone({ freq: f * 2, dur: len, gain: 0.06, type: 'sawtooth', delay: d, attack: 0.02 });
  },
  // wind past the falling car, rising until it hits
  dive() {
    this.burst({ dur: 3.1, gain: 0.45, freq: 300, endFreq: 3800, type: 'bandpass' });
    this.tone({ freq: 60, endFreq: 240, dur: 3.05, gain: 0.16, type: 'sawtooth', attack: 1.2 });
  },
  land() {
    this.burst({ dur: 0.9, gain: 0.95, freq: 1800, endFreq: 50 });
    this.tone({ freq: 95, endFreq: 26, dur: 1.3, gain: 1.0 });
    this.burst({ dur: 0.25, gain: 0.4, freq: 3200, type: 'highpass' });
    this.crowd(3.2, 0.8, 800, 1000);
    for (const f of CHORDS[2]) this.tone({ freq: f * 2, dur: 2.8, gain: 0.07, type: 'sawtooth', delay: 0.05, attack: 0.02 });
  },
  crackle() {
    this.tone({ freq: 100, endFreq: 40, dur: 0.4, gain: 0.35 });
    this.burst({ dur: 0.6, gain: 0.35, freq: 2600, endFreq: 150 });
    for (let i = 0; i < 9; i++) this.burst({ dur: 0.03, gain: 0.1, freq: 5500, type: 'highpass', delay: 0.15 + Math.random() * 0.7 });
  },
};
