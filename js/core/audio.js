// Recorded sounds, placed in the world, plus streamed music.
import { A } from './assets.js';
import { clamp } from './util.js';

const VAR = { g_ar: 3, g_smg: 3, g_pistol: 2, g_shotgun: 2, g_sniper: 2, g_lmg: 3, g_rocket: 1, st_grass: 4, st_stone: 4, st_wood: 4, st_metal: 4, st_water: 3, chop: 3, mine: 3, clang: 3, bwood: 2, bstone: 1, bmetal: 1, kwood: 2, kstone: 1, kmetal: 1, glass: 2, iw: 2, is: 2, im: 2, id: 1, whiz: 2 };
const RANGE = { g_ar: 260, g_smg: 210, g_pistol: 190, g_shotgun: 240, g_sniper: 420, g_lmg: 260, g_rocket: 260, explode: 380, crash: 90, thunder: 600, bwood: 45, kwood: 70, kstone: 70, kmetal: 70, l_engine: 80, l_bus: 170, l_chest: 15, horn: 200 };

export class Audio {
  constructor(settings) { this.set = settings; this.ctx = null; this.buf = new Map(); this.loops = new Map(); this.ear = { x: 0, y: 0, z: 0, yaw: 0 }; this.live = 0; this.music = null; }

  // browsers only allow sound after a click or key press
  wake() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      const c = (this.ctx = new C());
      this.master = c.createGain();
      const k = c.createDynamicsCompressor();
      k.threshold.value = -14; k.ratio.value = 5; k.attack.value = 0.002; k.release.value = 0.16;
      this.master.connect(k).connect(c.destination);
      this.volume();
      for (const n of Object.keys(A.sfx.s)) this.load(n);
      if (this.want) this.play_music(this.want);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  volume() { if (this.master) this.master.gain.value = this.set.sfx * 0.9; if (this.music) this.music.volume = clamp(this.set.music * (this.musicGain || 1), 0, 1); }

  load(n) {
    if (this.buf.has(n)) return this.buf.get(n);
    const e = A.sfx.s[n];
    if (!e || !this.ctx) return null;
    this.buf.set(n, null);
    const cut = A.sfx.buf.slice(e[0], e[0] + e[1]);
    this.ctx.decodeAudioData(cut, (b) => this.buf.set(n, b), () => {});
    return null;
  }

  pick(n) { return VAR[n] ? n + ((Math.random() * VAR[n]) | 0) : n; }

  // at: { x, y, z } or null for a flat, on-screen sound
  play(name, at = null, vol = 1, rate = 1) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.live > 42) return;
    const b = this.load(this.pick(name));
    if (!b) return;
    let g = vol, pan = 0, cut = 20000, delay = 0;
    if (at) {
      const dx = at.x - this.ear.x, dy = at.y - this.ear.y, dz = at.z - this.ear.z, d = Math.hypot(dx, dy, dz), R = RANGE[name] || 38;
      if (d > R) return;
      const q = 1 - d / R;
      g *= q * q * (0.35 + 0.65 / (1 + d * 0.06));
      pan = d > 1 ? clamp((dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d, -1, 1) * Math.min(1, d / 6) * 0.8 : 0;
      cut = 20000 / (1 + d * 0.045);
      delay = Math.min(0.5, d / 700);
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
    this.live++;
    s.onended = () => { this.live--; };
    s.start(c.currentTime + delay);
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
