import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Match } from './game.js';
import { GameRenderer } from './gfx/renderer.js';
import { Arena } from './gfx/arena.js';
import { Showroom } from './gfx/showroom.js';
import { ClaudeLink } from './claude/link.js';
import { Booth } from './claude/booth.js';
import { cleanLook } from './gfx/car/looks.js';
import { cleanMutators } from './config.js';
import { Screen, isPhone } from './screen.js';

const SETTINGS_KEY = 'rocketArena.settings.v1';

function defaultQuality() {
  return isPhone() || /Xbox/i.test(navigator.userAgent || '') ? 'medium' : 'high';
}

function loadSettings() {
  const d = {
    quality: defaultQuality(), volume: 0.7, rumble: true, ballCam: true, fov: 74, camera: 'normal', tilt: 'gentle', shake: false, replays: true, showFps: false,
    timeOfDay: 'sunset', weather: 'clear', minimap: false, split: 'horizontal', duration: 300, difficulty: 'rookie',
    teamSize_solo: 1, teamSize_versus: 1, teamSize_coop: 2, steerSens: 1, airSens: 1, deadzone: 0.16, aimHelp: false, gameMode: 'soccar', map: 'stadium', items: 'all', ending: 'random', booth: 'off', mutators: {}, looks: [],
  };
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (s.victoryFx === false) s.ending = 'off'; // the switch this replaced
    delete s.victoryFx;
    // older saves open once on the new look: a clear sunset
    if (s.worldVersion !== 4) {
      delete s.world;
      s.timeOfDay = 'sunset'; s.weather = 'clear';
      s.worldVersion = 4;
    }
    // once: the closer camera and easier opponents replace the old defaults
    if (!s.playVersion) {
      if (s.fov === 100) delete s.fov;
      if (s.difficulty === 'pro') delete s.difficulty;
      s.playVersion = 1;
    }
    // once: cars go back to factory paint
    if (s.playVersion < 2) { for (const l of s.looks || []) if (l) { l.paint = 0; l.finish = 1; l.decal = 'none'; } s.playVersion = 2; }
    // once: a longer lens, so cars keep their true shape
    if (s.playVersion < 3) { delete s.fov; s.playVersion = 3; }
    // once: phones leave the plain look they used to start with
    if (s.playVersion < 4) { if (isPhone() && s.quality === 'low') delete s.quality; s.playVersion = 4; }
    // the old sharp handling is gone
    delete s.handling;
    return tidy({ ...d, ...s });
  } catch (e) {
    return tidy(d);
  }
}

function tidy(s) {
  const L = Array.isArray(s.looks) ? s.looks : [];
  s.looks = [cleanLook(L[0]), cleanLook(L[1] || { body: 'porsche' })];
  s.mutators = cleanMutators(s.mutators);
  return s;
}

class App {
  constructor() {
    this.settings = loadSettings();
    const params = new URLSearchParams(location.search);
    if (params.get('quality')) this.settings.quality = params.get('quality');
    this.screen = new Screen();
    this.input = new Input();
    this.input.deadzone = this.settings.deadzone;
    this.audio = new AudioEngine();
    this.audio.volume = this.settings.volume;
    this.claude = new ClaudeLink(this.audio);
    this.booth = new Booth(this);
    // the AI entry shows up once Claude says it is there
    this.claude.ready.then((ok) => { if (ok && this.menu && this.menu.screen === 'main') { const f = this.menu.items[this.menu.focus]?.key; this.menu.show('main'); this.menu.focusKey(f); } });
    this.input.onActivity = () => this.audio.resume();
    const rumble = this.input.rumble.bind(this.input);
    this.input.rumble = (...a) => { if (this.settings.rumble) rumble(...a); };
    this.input.onPadConnect = (gp, connected) => this.toast(connected ? 'Controller connected' : 'Controller disconnected');
    this.hud = new Hud(document.getElementById('hud'));
    this.hud.show(false);
    this.menu = new Menu(this, document.getElementById('menu'));
    this.container = document.getElementById('game');
    this.keysHint = document.createElement('div');
    this.keysHint.className = 'keys-hint hidden';
    this.keysHint.textContent = 'Click the game to use the keyboard';
    document.body.appendChild(this.keysHint);
    this.paused = false;
    this.match = null;
    this.buildGraphics();
    this.startAttract();
    this.last = performance.now();
    this.fpsT = 0; this.fpsN = 0;
    document.getElementById('loading')?.remove();
    requestAnimationFrame((t) => this.loop(t));
    window.__app = this; // handy for debugging / automated tests
  }

  buildGraphics() {
    if (this.arena) { this.arena.dispose(); this.arena = null; }
    if (this.gfx) this.gfx.dispose();
    const st = this.settings;
    this.gfx = new GameRenderer(this.container, st.quality, this.screen);
    this.builtQuality = st.quality;
    const gfx = this.gfx;
    gfx.renderer.domElement.addEventListener('webglcontextlost', () => { if (this.gfx === gfx) this.outOfMemory(); });
    this.arena = new Arena(this.gfx, st);
    this.afterLook();
  }

  // the graphics chip gave up, which phones do when memory runs out: come back one level lighter
  outOfMemory() {
    setTimeout(() => {
      this.settings.quality = this.settings.quality === 'high' ? 'medium' : 'low';
      this.saveSettings();
      this.disposeMatch();
      this.buildGraphics();
      this.startAttract();
      this.toast('Graphics lowered so the game keeps running');
    }, 300);
  }

  // new time of day or weather: relight the arena
  relight(hide) {
    const sky = this.sky || this.settings;
    this.arena.setLook(sky.timeOfDay, sky.weather, hide);
    this.afterLook();
  }

  afterLook() {
    this.builtLook = this.lookKey();
    const env = this.arena.env;
    env.onThunder = (k, delay) => this.audio.thunder(k, delay);
    this.audio.setRain(Math.min(1, env.weather.rain));
  }

  saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { /* storage unavailable */ }
  }

  applySettings() {
    this.saveSettings();
    this.input.deadzone = this.settings.deadzone;
    this.audio.setVolume(this.settings.volume);
    if (this.settings.quality !== this.builtQuality) {
      this.disposeMatch();
      this.buildGraphics();
      this.startAttract(false);
    } else if (this.lookKey() !== this.builtLook) this.relight(this.match ? this.match.moving() : []);
  }

  lookKey() { const st = this.sky || this.settings; return `${st.timeOfDay}|${st.weather}`; }

  disposeMatch() {
    if (this.match) this.match.dispose();
    this.match = null;
  }

  startAttract(showMenu = true) {
    this.disposeMatch();
    if (this.sky) { this.sky = null; if (this.lookKey() !== this.builtLook) this.relight([]); }
    this.paused = false;
    this.hud.show(false);
    this.match = new Showroom(this);
    this.arena.bindPads(null);
    if (showMenu) this.menu.show('main');
  }

  startMatch(cfg) {
    this.audio.resume();
    this.lastCfg = cfg;
    this.disposeMatch();
    this.sky = cfg.sky || null; // an AI match may bring its own light and weather
    if (this.lookKey() !== this.builtLook) this.relight([]);
    this.menu.hide();
    this.paused = false;
    this.match = new Match(this, cfg);
    this.arena.bindPads(this.match.world.pads);
  }

  restartMatch() {
    if (this.lastCfg) this.startMatch(this.lastCfg);
  }

  pauseMatch() {
    if (this.paused) return;
    this.paused = true;
    this.claude.hold(true);
    this.menu.show('pause');
  }

  resume() {
    this.paused = false;
    this.claude.hold(false);
    this.menu.hide();
    this.resumeFrame = this.frames;
    if (this.match) {
      this.match.acc = 0;
      // a held jump button must not trigger a jump the moment we resume
      for (const p of this.match.humans) p.car.prevJump = true;
    }
  }

  quitToMenu() {
    this.startAttract(true);
  }

  showResults(results) {
    this.hud.hideBanner();
    this.menu.show('results', results);
  }

  toggleFullscreen() { toggleFullscreen(); }

  toast(text) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2800);
  }

  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    this.input.update();
    this.screen.keepAwake(!!this.match && !this.match.attract && !this.paused);
    const nav = this.input.menu();
    if (this.menu.visible) this.menu.update(nav);
    // say so while keys cannot reach the game (controller players do not need to know)
    this.keysHint.classList.toggle('hidden', document.hasFocus() || this.input.connectedPads().length > 0);
    if (this.match) {
      if (this.paused) {
        for (const e of this.match.engines) this.audio.updateEngine(e, 0, 0, false, false, false);
        this.match.renderPaused();
      } else {
        this.match.update(dt);
      }
    }
    // fps (+ a one-time hint when the chosen graphics level is too heavy)
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT > 0.5) {
      const fps = this.fpsN / this.fpsT;
      this.hud.setFps(this.settings.showFps ? `${Math.round(fps)} FPS` : '');
      const playing = this.match && !this.match.attract && !this.paused;
      this.slowT = playing && fps < 32 && this.settings.quality !== 'low' ? (this.slowT || 0) + this.fpsT : 0;
      if (this.slowT > 6 && !this.slowHinted) {
        this.slowHinted = true;
        this.toast('Running slowly? Lower Graphics in Settings for a smoother game');
      }
      this.fpsT = 0; this.fpsN = 0;
    }
    if (!this.paused) this.gfx.adapt((t - this.lastT || 0) / 1000);
    this.lastT = t;
    this.input.endFrame();
    this.frames = (this.frames || 0) + 1;
  }
}

// Edge on Xbox maps the controller's B button to "browser back"; keep the game on screen.
function trapBackButton() {
  try {
    history.pushState({ game: 1 }, '');
    window.addEventListener('popstate', () => history.pushState({ game: 1 }, ''));
  } catch (e) { /* history API unavailable (file:// in some browsers) */ }
}

export function toggleFullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  } catch (e) { /* not supported */ }
}

async function boot() {
  trapBackButton();
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && !(e.target && e.target.tagName === 'INPUT') && window.__app && window.__app.menu.visible) toggleFullscreen(); });
  try {
    // the boards and screens are painted with these faces, so have them ready first
    if (document.fonts && document.fonts.load) await Promise.race([Promise.all(['800 40px Oxanium', '600 40px Oxanium', '700 20px Rajdhani', '500 20px Rajdhani'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]);
    new App();
  } catch (e) {
    console.error(e);
    const l = document.getElementById('loading');
    if (l) l.innerHTML = `<div class="err">Could not start the game: ${e.message}<br>Your browser needs WebGL 2 support.</div>`;
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
