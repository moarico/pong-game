// Starts everything and runs the frame loop.
import { Gfx } from './core/gfx.js';
import { loadAll } from './core/assets.js';
import { Audio } from './core/audio.js';
import { Input } from './core/input.js';
import { Touch, goFull, thumbs } from './core/touch.js';
import { Match } from './game/match.js';
import { Hud } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { MAP } from './config.js';

const KEY = 'stormdrop-3', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const DEF = { sens: 1, padSens: 1, aimSens: 0.8, assist: 0.7, deadzone: 0.12, invert: false, rumble: true, autoSprint: false, toggleCrouch: false, toggleAim: false, binds: {}, quality: 1, sfx: 0.8, music: 0.4, fps: false, name: 'Player', players: 30, difficulty: 1, outfit: 'striker', glider: 0, pick: 0 };

class App {
  constructor() {
    const s = read();
    this.settings = { ...DEF, ...s.settings }; this.stats = { games: 0, wins: 0, kills: 0, best: 0, xp: 0, ...s.stats };
    this.state = 'load';
    this.canvas = document.getElementById('game');
    this.audio = new Audio(this.settings);
    this.input = new Input(this.canvas, this.settings);
    this.hudEl = document.getElementById('hud');
    this.touch = new Touch(this);
    this.menus = new Menus(this, document.getElementById('menu'));
    this.fpsEl = document.getElementById('fps');
    for (const e of ['pointerdown', 'keydown', 'touchend', 'click']) addEventListener(e, () => this.audio.wake());
    document.getElementById('turn').addEventListener('click', () => this.full(true));
    this.input.onUnlock = () => { if (this.state === 'play' && !this.menus.top && !this.match.over) this.pause(); };
    this.input.onKey = (e, a) => this.key(e, a);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play' && !this.menus.top) this.pause(); });
    document.getElementById('menu').addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-do=slot]'); e.preventDefault(); if (b) this.menus.dropSlot(Number(b.dataset.v)); });
    document.getElementById('menu').addEventListener('mousedown', (e) => { const c = e.target.closest('#bm'); if (!c) return; const r = c.getBoundingClientRect(), p = { x: ((e.clientX - r.x) / r.width - 0.5) * MAP.view, z: ((e.clientY - r.y) / r.height - 0.5) * MAP.view }, o = this.hud.pin; this.hud.pin = o && Math.hypot(o.x - p.x, o.z - p.z) < 20 ? null : p; this.audio.play('marker', null, 0.5); this.menus.drawBig(); });
  }

  async start() {
    this.menus.show('loading');
    this.gfx = new Gfx(this.canvas, this.settings.quality);
    await loadAll((k) => this.menus.progress(k * 0.7, 'Loading'));
    this.hud = new Hud(this, this.hudEl);
    this.apply();
    await this.build(0.7);
    this.state = 'lobby';
    this.menus.show('lobby');
    this.audio.play_music('lobby', 0.8);
    let last = performance.now();
    const loop = (t) => { requestAnimationFrame(loop); const dt = Math.min(0.25, Math.max(0.001, (t - last) / 1000)); last = t; try { this.frame(dt); } catch (e) { this.crash(e); } };
    requestAnimationFrame(loop);
  }

  // one bad frame should not end a match; many in a row should say so
  crash(e) { console.error(e); this.bad = (this.bad || 0) + 1; if (this.bad > 40 && this.state !== 'dead') { this.state = 'dead'; this.menus.fail(e.stack || e.message); } }

  async build(from = 0) {
    if (this.match) this.match.dispose();
    const m = new Match(this), pause = () => new Promise((r) => setTimeout(r, 0));
    await pause();
    let t = performance.now();
    for (const k of m.load()) { if (performance.now() - t > 24) { this.menus.progress(from + (1 - from) * k, 'Building the island'); await pause(); t = performance.now(); } }
    this.match = m;
  }

  frame(dt) {
    const M = this.match, inp = this.input;
    if (!M || this.state === 'load') return;
    inp.poll(); this.touch.update();
    if (inp.padDown.size) this.audio.wake();
    if (this.state === 'dead') return;
    const playing = this.state === 'play', stop = playing && this.menus.top === 'pause' || (playing && ['settings', 'controls'].includes(this.menus.top));
    if (this.menus.top) this.menus.pad(inp, dt); else if (playing) this.padMenus(inp);
    inp.block = !!this.menus.top;
    if (inp.block && playing) { inp.mx = inp.my = inp.lx = inp.ly = inp.rx = inp.ry = 0; inp.down.clear(); inp.padDown.clear(); inp.mdown.clear(); inp.mouse = [false, false, false]; inp.wheel = 0; }
    if (!stop && this.match === M) {
      const n = dt > 0.024 ? Math.min(4, Math.ceil(dt / 0.02)) : 1, h = Math.min(dt, 0.1) / n;
      for (let i = 0; i < n; i++) { M.update(h); inp.end(); }
      M.camera(Math.min(dt, 0.1));
      M.draw(Math.min(dt, 0.1));
      if (playing) this.hud.update(dt);
      if (this.menus.top === 'map' && (this.mt = (this.mt || 0) + 1) % 6 === 0) this.menus.drawBig();
    }
    inp.end();
    this.gfx.adapt(dt);
    // still slow at the lowest resolution: step the graphics down and remember it
    if (playing && !document.hidden && this.gfx.scale <= 0.5 && this.gfx.avg > 1 / 38) { this.slow = (this.slow || 0) + dt; if (this.slow > 4 && this.settings.quality > 0) { this.slow = 0; this.settings.quality--; this.gfx.scale = 0.8; this.apply(); this.save(); this.hud.note('Graphics lowered to keep the game smooth'); } } else this.slow = 0;
    if (this.settings.fps) { this.fc = (this.fc || 0) + 1; this.ft = (this.ft || 0) + dt; if (this.ft > 0.5) { this.fpsEl.textContent = `${Math.round(this.fc / this.ft)} fps`; this.fc = this.ft = 0; } }
    if (M.over && playing && !this.shown && M.over.t > (M.over.win ? 4.5 : 3)) { this.shown = true; this.input.unlock(); this.input.active = false; this.menus.show('end'); }
    this.bad = 0;
  }

  padMenus(inp) {
    if (inp.padDown.has('menu')) this.pause(); else if (inp.padDown.has('view')) this.open('map'); else if (inp.padDown.has('up') && this.match.me.mode === 'ground' && this.match.me.alive) this.open('bag');
    else return;
    inp.padDown.clear();
  }

  key(e, a) {
    if (this.state !== 'play' || this.match.over) return;
    const t = this.menus.top;
    if (e.repeat) return;
    if (a === 'pause' || (e.code === 'KeyO' && !a)) { if (t) { if (this.menus.stack.length > 1) this.menus.back(); else this.resume(); } else this.pause(); } else if (a === 'map') { if (t === 'map') this.resume(); else if (!t) this.open('map'); } else if (a === 'bag') { if (t === 'bag') this.resume(); else if (!t && this.match.me.alive) this.open('bag'); }
  }

  open(n) { this.menus.hold = undefined; this.menus.show(n); this.input.unlock(); this.audio.play('open', null, 0.4); this.input.active = false; }
  // fills the screen, or explains how to get closest where the browser keeps that for itself
  async full(help) { if (!help && await goFull()) return; if (this.menus.top !== 'screen') this.menus.show('screen', !!this.menus.top); this.input.active = false; }
  pause() { this.audio.quiet(); this.open('pause'); }
  resume() { this.menus.show(null); this.input.active = true; this.canvas.focus?.(); if (this.input.device === 'key') this.input.lock(); this.audio.play('back', null, 0.3); }

  play() {
    if (thumbs()) goFull(true);
    this.shown = false; this.gained = 0;
    this.state = 'play';
    this.match.begin();
    this.hudEl.hidden = false;
    this.resume();
    this.audio.play_music(null);
    this.stats.games++; this.save();
  }

  onFinish(o) { const M = this.match, s = this.stats; this.gained = Math.round((M.xp || 0) + (M.total - o.place) * 8 + M.me.dealt * 0.2); s.xp += this.gained; s.kills += M.me.kills; if (o.win) s.wins++; if (!s.best || o.place < s.best) s.best = o.place; this.save(); }

  async toLobby(again) {
    this.state = 'load'; this.input.active = false; this.input.unlock(); this.hudEl.hidden = true;
    this.audio.quiet();
    this.menus.show('loading');
    await new Promise((r) => setTimeout(r, 60));
    try { await this.build(); } catch (e) { console.error(e); this.menus.fail(e.message); return; }
    this.state = 'lobby';
    if (again) this.play(); else { this.menus.show('lobby'); this.audio.play_music('lobby', 0.8); }
  }

  apply() { const s = this.settings; this.audio.volume(); if (this.gfx && this.gfx.quality !== s.quality) { this.gfx.setQuality(s.quality); if (this.match) this.match.land.grassOn = s.quality > 0; } this.fpsEl.hidden = !s.fps; }
  resetSettings() { const { name, outfit, glider, pick, players, difficulty } = this.settings; Object.assign(this.settings, DEF, { binds: {}, name, outfit, glider, pick, players, difficulty }); this.input.rebind(); } // keeps your name, look and match choices
  save() { try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, stats: this.stats })); } catch { /* private window */ } }
}

const app = (window.game = new App());
app.start().catch((e) => { console.error(e); app.menus.fail(e.message || String(e)); });
