// Recorded sounds, placed in the world, plus streamed music.
import { A } from './assets.js';
import { clamp } from './util.js';

const VAR = {}; // how many takes there are of each sound, counted from the pack
const RANGE = { g_ar: 260, g_smg: 210, g_pistol: 190, g_shotgun: 240, g_sniper: 420, g_lmg: 260, g_rocket: 260, explode: 380, crash: 90, thunder: 600, bwood: 45, kwood: 70, kstone: 70, kmetal: 70, l_engine: 80, l_bus: 170, l_chest: 15, horn: 200 };

// how much of a sound rings out into the space around it
const WET = { g_: 0.5, explode: 0.6, st_: 0.16, land: 0.2, crash: 0.35, horn: 0.4, k: 0.25, bwood: 0.2, bstone: 0.2, bmetal: 0.25, chop: 0.25, mine: 0.25, clang: 0.3, glass: 0.25, glider: 0.2, thunder: 0.3 };

export class Audio {
  constructor(settings) { this.set = settings; this.ctx = null; this.buf = new Map(); this.loops = new Map(); this.ear = { x: 0, y: 0, z: 0, yaw: 0 }; this.live = 0; this.music = null; this.last = {}; this.inside = 0; }

  // browsers only allow sound after a click or key press
  wake() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      const c = (this.ctx = new C());
      this.master = c.createGain();
      // only the very loudest moments are held back, so one shot does not squash everything else
      const k = c.createDynamicsCompressor();
      k.threshold.value = -7; k.knee.value = 5; k.ratio.value = 12; k.attack.value = 0.001; k.release.value = 0.09;
      this.master.connect(k).connect(c.destination);
      this.volume();
      // two spaces to sound in: open air with a long echo off the hills, and a small hard room
      this.air = this.space(1.9, 0.34, [[0.11, 0.5], [0.19, 0.38], [0.31, 0.3], [0.46, 0.2]], 1900, 0.9);
      this.room = this.space(0.42, 0.09, [[0.007, 0.7], [0.013, 0.6], [0.021, 0.5], [0.034, 0.35]], 5200, 0.7);
      for (const n of Object.keys(A.sfx.s)) { const m = /^(.*\D)(\d+)$/.exec(n); if (m) VAR[m[1]] = Math.max(VAR[m[1]] || 0, +m[2] + 1); }
      for (const n of Object.keys(A.sfx.s)) this.load(n);
      if (this.want) this.play_music(this.want);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  // a reverb made from noise that dies away, with a few clear reflections first
  space(T, decay, taps, dull, gain) {
    const c = this.ctx, R = c.sampleRate, n = (T * R) | 0, b = c.createBuffer(2, n, R), v = c.createConvolver(), g = c.createGain(), f = c.createBiquadFilter(), h = c.createBiquadFilter();
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / R / decay) * Math.min(1, i / (R * taps[0][0])) * 0.5;
      for (const [t, a] of taps) { const k = ((t * (1 + ch * 0.07)) * R) | 0; for (let i = 0; i < R * 0.006; i++) d[k + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / R / 0.0015) * 3; }
    }
    v.buffer = b; f.type = 'lowpass'; f.frequency.value = dull; h.type = 'highpass'; h.frequency.value = 170; g.gain.value = gain;
    f.connect(h).connect(v).connect(g).connect(this.master);
    return f;
  }

  volume() { if (this.master) this.master.gain.value = this.set.sfx * 0.9; if (this.music) this.music.volume = clamp(this.set.music * (this.musicGain || 1), 0, 1); }

  load(n) {
    if (this.buf.has(n)) return this.buf.get(n);
    const e = A.sfx.s[n];
    if (!e || !this.ctx) return null;
    this.buf.set(n, null);
    const cut = A.sfx.buf.slice(e[0], e[0] + e[1]);
    this.ctx.decodeAudioData(cut, (b) => { // decoders leave a sliver of silence in front; skip it so sounds land on time
      const d = b.getChannelData(0); let k = 0; while (k < d.length && Math.abs(d[k]) < 0.012) k++; b.skip = Math.max(0, k / b.sampleRate - 0.001); this.buf.set(n, b);
    }, () => {});
    return null;
  }

  pick(n) { // never the same take twice in a row
    const k = VAR[n];
    if (!k) return n;
    let i = (Math.random() * k) | 0;
    if (k > 1 && i === this.last[n]) i = (i + 1) % k;
    this.last[n] = i;
    return n + i;
  }

  // at: { x, y, z } or null for a flat, on-screen sound
  play(name, at = null, vol = 1, rate = 1) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.live > 42) return;
    const b = this.load(this.pick(name));
    if (!b) return;
    const wet = WET[Object.keys(WET).find((k) => name.startsWith(k))] || 0;
    let g = vol, pan = 0, cut = 20000, delay = 0, far = 0;
    if (at) {
      const dx = at.x - this.ear.x, dy = at.y - this.ear.y, dz = at.z - this.ear.z, d = Math.hypot(dx, dy, dz), R = RANGE[name] || 38;
      if (d > R) return;
      const q = 1 - d / R;
      g *= q * q * (0.35 + 0.65 / (1 + d * 0.06));
      pan = d > 1 ? clamp((dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d, -1, 1) * Math.min(1, d / 6) * 0.8 : 0;
      cut = Math.max(900, 20000 / (1 + d * 0.035));
      delay = Math.min(0.5, d / 500);
      far = Math.min(1, d / 90);
      if (name.startsWith('g_')) g *= 1 + far * 2.2; // gunfire has to carry: it is how you know where the fight is
    }
    if (g < 0.008) return;
    const s = c.createBufferSource(), v = c.createGain();
    s.buffer = b;
    s.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    v.gain.value = g;
    let o = s;
    if (cut < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o = o.connect(f); }
    o = o.connect(v);
    if (c.createStereoPanner && pan) { const p = c.createStereoPanner(); p.pan.value = pan; o = o.connect(p); }
    o.connect(this.master);
    if (wet && this.air) { const w = c.createGain(); w.gain.value = this.inside ? wet * 0.8 : wet * (0.4 + far * 1.5); o.connect(w).connect(this.inside ? this.room : this.air); }
    this.live++;
    s.onended = () => { this.live--; };
    s.start(c.currentTime + delay, b.skip || 0);
  }

  // continuous sounds: call each frame with the volume wanted now; silent ones stop
  loop(id, name, vol, rate = 1) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    let l = this.loops.get(id);
    if (!l) {
      if (vol < 0.01) return;
      const b = this.load(name);
      if (!b) return;
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = b; s.loop = true; s.loopStart = 0.2; s.loopEnd = Math.max(0.4, b.duration - 0.2); g.gain.value = 0;
      s.connect(g).connect(this.master);
      s.start(0, 0.2);
      this.loops.set(id, (l = { s, g }));
    }
    l.g.gain.setTargetAtTime(vol, c.currentTime, 0.12);
    l.s.playbackRate.setTargetAtTime(rate, c.currentTime, 0.1);
    if (vol < 0.01) { l.off = (l.off || 0) + 1; if (l.off > 90) { l.s.stop(); this.loops.delete(id); } } else l.off = 0;
  }

  quiet() { for (const l of this.loops.values()) try { l.s.stop(); } catch { /* already stopped */ } this.loops.clear(); }

  play_music(name, gain = 1, once = false) {
    this.want = name;
    this.musicGain = gain;
    if (!this.ctx) return;
    if (this.track === name) { this.volume(); return; }
    if (this.music) { this.music.pause(); this.music = null; }
    this.track = name;
    if (!name) return;
    const m = (this.music = new window.Audio(`assets/music/${name}.mp3`));
    m.loop = !once;
    this.volume();
    m.play().catch(() => { this.track = null; });
  }
}
