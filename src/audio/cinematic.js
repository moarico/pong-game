// Sounds of the finale: road, black hole, dunk and the end of the universe.

export const cinematic = {
  // ----- victory cinematic
  cine(name) {
    if (!this.ready) return;
    const ctx = this.ctx;
    switch (name) {
      case 'rise': // fanfare
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.9, gain: 0.09, type: 'triangle', delay: i * 0.11, attack: 0.02 }));
        this.tone({ freq: 131, dur: 1.6, gain: 0.18, type: 'sawtooth', attack: 0.05 });
        break;
      case 'lose': // a sorry trombone
        [311, 294, 277, 262].forEach((f, i) => {
          const last = i === 3;
          for (const d of [1, 1.006]) this.tone({ freq: f * d, endFreq: last ? f * 0.86 : f * 0.985, dur: last ? 1.3 : 0.42, gain: 0.085, type: 'sawtooth', delay: i * 0.4, attack: 0.05 });
        });
        this.burst({ dur: 1.6, gain: 0.12, freq: 500, endFreq: 260, type: 'bandpass', q: 0.8 });
        break;
      case 'inside': // the hum of the hole, and a heartbeat
        this.stopCine(0.3);
        this.startDrone(27, 0.3);
        this.tone({ freq: 330, endFreq: 55, dur: 1.6, gain: 0.25, type: 'sine' });
        for (let i = 0; i < 4; i++) for (const d of [0, 0.17]) this.tone({ freq: 62, endFreq: 38, dur: 0.16, gain: 0.55, delay: 0.25 + i * 0.62 + d });
        break;
      case 'step': // a giant's sneaker: thud and squeak
        this.tone({ freq: 95, endFreq: 38, dur: 0.22, gain: 0.8 });
        this.burst({ dur: 0.12, gain: 0.4, freq: 900, endFreq: 150 });
        this.tone({ freq: 2100 + Math.random() * 500, endFreq: 2900, dur: 0.07, gain: 0.045, type: 'triangle', delay: 0.05 });
        break;
      case 'jump':
        this.tone({ freq: 110, endFreq: 30, dur: 0.5, gain: 0.9 });
        this.burst({ dur: 1.9, gain: 0.4, freq: 250, endFreq: 2600, type: 'bandpass', q: 1.1 });
        this.crowd(2.2, 0.28, 500, 1300); // the crowd rises with him
        for (const f of [220, 277, 330]) this.tone({ freq: f, endFreq: f * 2, dur: 1.9, gain: 0.045, type: 'sawtooth', attack: 1.3 });
        break;
      case 'catch':
        this.burst({ dur: 0.09, gain: 0.9, freq: 3200, endFreq: 500, type: 'bandpass', q: 0.8 });
        this.tone({ freq: 190, endFreq: 80, dur: 0.14, gain: 0.7 });
        for (let i = 0; i < 4; i++) this.tone({ freq: 640 + i * 310, dur: 0.2, gain: 0.05, type: 'square', delay: 0.01 * i });
        break;
      case 'slam': {
        this.tone({ freq: 85, endFreq: 24, dur: 1.4, gain: 1.0 });
        this.burst({ dur: 0.9, gain: 1.0, freq: 5200, endFreq: 90 });
        // the rim rings, the board bursts, the roof comes off
        [311, 497, 743, 1069, 1531].forEach((f, i) => this.tone({ freq: f, endFreq: f * 0.985, dur: 1.5 - i * 0.2, gain: 0.13 - i * 0.018, type: 'triangle' }));
        this.burst({ dur: 0.7, gain: 0.55, freq: 5200, type: 'highpass', delay: 0.02 });
        for (let i = 0; i < 26; i++) this.tone({ freq: 2200 + Math.random() * 5200, dur: 0.06 + Math.random() * 0.22, gain: 0.05, delay: 0.03 + Math.pow(Math.random(), 1.7) * 1.1 });
        this.crowd(3.4, 0.6, 1100, 700);
        for (const t of [0.5, 0.72, 0.94]) for (const f of [466, 470, 587, 698]) this.tone({ freq: f, dur: t > 0.9 ? 0.85 : 0.16, gain: 0.075, type: 'sawtooth', delay: t, attack: 0.01 });
        break;
      }
      case 'crater':
        this.tone({ freq: 70, endFreq: 20, dur: 1.6, gain: 1.0 });
        this.burst({ dur: 1.5, gain: 0.9, freq: 1800, endFreq: 50 });
        for (let i = 0; i < 9; i++) this.burst({ dur: 0.1, gain: 0.3, freq: 1500 + Math.random() * 2500, endFreq: 300, delay: 0.08 + Math.random() * 0.8 });
        for (const f of [207, 331, 529]) this.tone({ freq: f, endFreq: f * 0.8, dur: 0.5, gain: 0.1, type: 'square' });
        break;
      case 'charge': // the car goes critical
        this.tone({ freq: 70, endFreq: 1500, dur: 1.5, gain: 0.16, type: 'sawtooth', attack: 0.9 });
        this.tone({ freq: 74, endFreq: 1590, dur: 1.5, gain: 0.12, type: 'sawtooth', attack: 0.9 });
        this.burst({ dur: 1.5, gain: 0.3, freq: 300, endFreq: 6000, type: 'bandpass', q: 1.4 });
        for (let i = 0; i < 11; i++) this.tone({ freq: 1250, dur: 0.05, gain: 0.1, type: 'square', delay: 1.5 * (1 - Math.pow(1 - i / 11, 1.8)) });
        break;
      case 'flap':
        this.burst({ dur: 1.0, gain: 0.25, freq: 3000, endFreq: 500, type: 'bandpass', q: 1.5 });
        this.tone({ freq: 160, endFreq: 70, dur: 0.6, gain: 0.25, type: 'square' });
        break;
      case 'clunk':
        this.tone({ freq: 70, endFreq: 30, dur: 0.5, gain: 0.7 });
        this.burst({ dur: 0.4, gain: 0.6, freq: 1500, endFreq: 100 });
        break;
      case 'build':
        this.tone({ freq: 90, endFreq: 900, dur: 2.6, gain: 0.12, type: 'sawtooth', attack: 0.3 });
        for (let i = 0; i < 12; i++) this.tone({ freq: 700 + i * 90, dur: 0.12, gain: 0.05, type: 'square', delay: i * 0.2 });
        break;
      case 'launch':
        this.burst({ dur: 1.4, gain: 0.7, freq: 500, endFreq: 3000, type: 'bandpass', q: 0.7 });
        this.tone({ freq: 60, endFreq: 120, dur: 1.2, gain: 0.4, type: 'sawtooth' });
        break;
      case 'whoosh':
        this.burst({ dur: 1.3, gain: 0.5, freq: 300, endFreq: 4000, type: 'bandpass', q: 1.2 });
        break;
      case 'boom':
        this.burst({ dur: 2.6, gain: 1.0, freq: 3500, endFreq: 40 });
        this.tone({ freq: 60, endFreq: 18, dur: 2.4, gain: 1.0 });
        this.burst({ dur: 0.8, gain: 0.5, freq: 7000, endFreq: 1500, type: 'highpass', delay: 0.03 });
        break;
      case 'tear':
        this.burst({ dur: 3.0, gain: 0.8, freq: 200, endFreq: 1200, type: 'lowpass' });
        for (let i = 0; i < 8; i++) this.burst({ dur: 0.3, gain: 0.35, freq: 2500, endFreq: 300, delay: Math.random() * 2.5 });
        break;
      case 'drone':
        this.startDrone(32, 0.55);
        break;
      case 'space': {
        this.stopCine(1.5);
        this.startDrone(24, 0.45);
        // a cold, wide pad
        const t = ctx.currentTime;
        const out = ctx.createGain();
        out.gain.setValueAtTime(0.0001, t);
        out.gain.exponentialRampToValueAtTime(0.06, t + 3);
        out.connect(this.master);
        const srcs = [110, 164.8, 220.5, 329.6].map((f, i) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = f * (1 + (i % 2 ? 0.003 : -0.002));
          o.connect(out);
          o.start(t);
          return o;
        });
        this.cineNodes.push({ out, srcs });
        break;
      }
      case 'gulp':
        this.tone({ freq: 180, endFreq: 20, dur: 1.6, gain: 0.8 });
        this.burst({ dur: 1.5, gain: 0.6, freq: 1200, endFreq: 60 });
        break;
      case 'bigboom':
        this.stopCine(0.2);
        this.burst({ dur: 5.0, gain: 1.0, freq: 5000, endFreq: 30 });
        this.tone({ freq: 50, endFreq: 15, dur: 4.5, gain: 1.0 });
        this.tone({ freq: 100, endFreq: 25, dur: 3.0, gain: 0.6, type: 'sawtooth' });
        this.burst({ dur: 1.5, gain: 0.6, freq: 8000, endFreq: 2000, type: 'highpass', delay: 0.05 });
        this.burst({ dur: 4.0, gain: 0.5, freq: 600, endFreq: 80, delay: 0.6 });
        break;
      case 'stop':
        this.stopCine(0.6);
        break;
      default:
        break;
    }
  },

  // thousands of voices: swells to `gain` and dies away over `dur`
  crowd(dur, gain, f0, f1) {
    const ctx = this.ctx, t = ctx.currentTime, out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(gain, t + dur * 0.18);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(this.master);
    for (const [k, q] of [[1, 1.1], [1.9, 2.2], [0.55, 1.4]]) {
      const n = this.loopNoise(), bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f0 * k, t); bp.frequency.linearRampToValueAtTime(f1 * k, t + dur);
      n.connect(bp).connect(out);
      n.stop(t + dur + 0.05);
    }
  },

  // a deep rumbling drone that keeps rising until stopped
  startDrone(base, gain) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(gain, t + 1.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, t);
    lp.frequency.linearRampToValueAtTime(700, t + 9);
    lp.Q.value = 3;
    lp.connect(out).connect(this.master);
    const srcs = [1, 1.012, 0.5].map((m) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * m, t);
      o.frequency.linearRampToValueAtTime(base * m * 1.8, t + 10);
      o.connect(lp);
      o.start(t);
      return o;
    });
    const n = this.loopNoise();
    const ng = ctx.createGain();
    ng.gain.value = 0.6;
    n.connect(ng).connect(lp);
    srcs.push(n);
    this.cineNodes = this.cineNodes || [];
    this.cineNodes.push({ out, srcs });
  },

  stopCine(fade = 0.5) {
    if (!this.ctx || !this.cineNodes) return;
    const t = this.ctx.currentTime;
    for (const c of this.cineNodes) {
      try {
        c.out.gain.cancelScheduledValues(t);
        c.out.gain.setValueAtTime(Math.max(0.0001, c.out.gain.value), t);
        c.out.gain.exponentialRampToValueAtTime(0.0001, t + fade);
        for (const s of c.srcs) s.stop(t + fade + 0.05);
      } catch (err) { /* already stopped */ }
    }
    this.cineNodes = [];
  },
};
