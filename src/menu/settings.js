// Settings, controls and credits screens.
import { CAMERAS } from '../config.js';
import { BODIES } from '../gfx/car/looks.js';
import { TILTS } from '../gfx/cameraRig.js';
import { ENDINGS } from '../gfx/endings.js';
import { el, list } from './shared.js';

const CONTROLS_HTML = `
<div class="controls-grid">
  <div class="ctrl-col">
    <h3>Xbox controller</h3>
    <table>
      <tr><td><span class="btn rt">RT</span></td><td>Accelerate</td></tr>
      <tr><td><span class="btn lt">LT</span></td><td>Brake / Reverse</td></tr>
      <tr><td><span class="btn stick">L-Stick</span></td><td>Steer · Pitch &amp; yaw in the air</td></tr>
      <tr><td><span class="btn a">A</span></td><td>Jump · press again to double jump / flip (with stick)</td></tr>
      <tr><td><span class="btn b">B</span></td><td>Boost</td></tr>
      <tr><td><span class="btn x">X</span></td><td>Powerslide · Air roll (hold)</td></tr>
      <tr><td><span class="btn y">Y</span></td><td>Ball cam on/off</td></tr>
      <tr><td><span class="btn lb">LB</span> <span class="btn lb">RB</span></td><td>Air roll left / right</td></tr>
      <tr><td><span class="btn lb">RB</span></td><td>Use power-up (Rumble mode)</td></tr>
      <tr><td><span class="btn lb">View</span></td><td>Quick chat, then pick with the d-pad</td></tr>
      <tr><td><span class="btn stick">R-Stick</span></td><td>Look around</td></tr>
      <tr><td><span class="btn">☰</span></td><td>Pause</td></tr>
    </table>
  </div>
  <div class="ctrl-col">
    <h3>Keyboard and mouse</h3>
    <table>
      <tr><th></th><th>Player 1</th><th>Player 2</th></tr>
      <tr><td>Drive / steer</td><td>W A S D</td><td>Arrow keys</td></tr>
      <tr><td>Jump / flip</td><td>Space or Right mouse</td><td>K</td></tr>
      <tr><td>Boost</td><td>Left Shift or Left mouse</td><td>L</td></tr>
      <tr><td>Powerslide / air roll</td><td>C or Ctrl</td><td>J</td></tr>
      <tr><td>Air roll L / R</td><td>Q / E</td><td>U / O</td></tr>
      <tr><td>Ball cam</td><td>R or Middle mouse</td><td>I</td></tr>
      <tr><td>Use power-up (Rumble)</td><td>F</td><td>H</td></tr>
      <tr><td>Quick chat</td><td>1 2 3 4</td><td>7 8 9 0</td></tr>
      <tr><td>Pause</td><td>Esc</td><td>P</td></tr>
    </table>
    <p class="hint">With one keyboard player, both key sets work (WASD or the arrows). Flip = jump, then jump again while holding a direction.</p>
  </div>
</div>`;

export const settings = {
  // world look: shared by match setup and settings
  worldOptions(p) {
    const s = this.app.settings;
    this.option(p, 'Time of day', [
      { label: 'Sunset', value: 'sunset' }, { label: 'Day', value: 'day' }, { label: 'Night', value: 'night' }, { label: 'Day–night cycle', value: 'cycle' },
    ], () => s.timeOfDay, (v) => { s.timeOfDay = v; });
    this.option(p, 'Weather', [
      { label: 'Clear', value: 'clear' }, { label: 'Cloudy', value: 'cloudy' }, { label: 'Rain', value: 'rain' }, { label: 'Thunderstorm', value: 'storm' }, { label: 'Fog', value: 'fog' }, { label: 'Snow', value: 'snow' },
    ], () => s.weather, (v) => { s.weather = v; });
  },

  screen_settings() {
    const s = this.app.settings;
    const p = this.panel('SETTINGS');
    this.option(p, 'Graphics', [{ label: 'High', value: 'high' }, { label: 'Medium', value: 'medium' }, { label: 'Low (fast)', value: 'low' }], () => s.quality, (v) => { s.quality = v; });
    this.worldOptions(p);
    const sens = [0.6, 0.8, 1, 1.2, 1.4, 1.7, 2].map((v) => ({ label: v === 1 ? '1.0 (Rocket League)' : v.toFixed(1), value: v }));
    this.option(p, 'Steering sensitivity', sens, () => s.steerSens, (v) => { s.steerSens = v; });
    this.option(p, 'Air sensitivity', sens, () => s.airSens, (v) => { s.airSens = v; });
    this.option(p, 'Stick deadzone', [0.05, 0.1, 0.16, 0.2, 0.3].map((v) => ({ label: v.toFixed(2), value: v })), () => s.deadzone, (v) => { s.deadzone = v; });
    this.option(p, 'Aim help', [{ label: 'Off (Rocket League)', value: false }, { label: 'On: shots bend to goal', value: true }], () => s.aimHelp, (v) => { s.aimHelp = v; });
    this.option(p, 'Default camera', [{ label: 'Ball cam', value: true }, { label: 'Car cam', value: false }], () => s.ballCam, (v) => { s.ballCam = v; });
    this.option(p, 'Camera distance', Object.entries(CAMERAS).map(([value, c]) => ({ label: c.label, value })), () => s.camera, (v) => { s.camera = v; });
    this.option(p, 'Tilt up with the ball', list(TILTS), () => s.tilt, (v) => { s.tilt = v; });
    this.option(p, 'Camera shake', [{ label: 'Off', value: false }, { label: 'On', value: true }], () => s.shake, (v) => { s.shake = v; });
    this.option(p, 'Field of view', [65, 74, 82, 90, 100].map((v) => ({ label: v + '°', value: v })), () => s.fov, (v) => { s.fov = v; });
    this.option(p, 'Goal replays', [{ label: 'On', value: true }, { label: 'Off', value: false }], () => s.replays, (v) => { s.replays = v; });
    this.option(p, 'Ending', [{ label: 'Random', value: 'random' }, ...list(ENDINGS), { label: 'Off', value: 'off' }], () => s.ending, (v) => { s.ending = v; });
    this.option(p, 'Controller rumble', [{ label: 'On', value: true }, { label: 'Off', value: false }], () => s.rumble, (v) => { s.rumble = v; });
    this.option(p, 'Volume', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => ({ label: v === 0 ? 'Off' : String(v), value: v / 10 })), () => Math.round(s.volume * 10) / 10, (v) => { s.volume = v; this.app.audio.setVolume(v); });
    this.option(p, 'Minimap', [{ label: 'Off', value: false }, { label: 'On', value: true }], () => s.minimap, (v) => { s.minimap = v; });
    this.option(p, 'Show FPS', [{ label: 'Off', value: false }, { label: 'On', value: true }], () => s.showFps, (v) => { s.showFps = v; });
    const done = () => { this.app.applySettings(); this.show('main'); };
    this.button(p, 'BACK', done, 'primary');
    this.onBack = done;
  },

  screen_controls() {
    const p = this.panel('CONTROLS');
    p.classList.add('wide');
    el('div', 'controls', p, CONTROLS_HTML);
    this.button(p, 'BACK', () => this.show('main'), 'primary');
    this.onBack = () => this.show('main');
  },

  screen_credits() {
    const p = this.panel('CREDITS', 'Car models by these artists on Sketchfab, licensed CC BY 4.0 and adapted for the game.');
    el('table', 'stats credits', p, Object.values(BODIES).map((b) => `<tr><td class="nm">${b.label}</td><td>${b.by}</td></tr>`).join(''));
    el('div', 'panel-sub', p, 'Car names and shapes belong to their makers, who are not connected to this game. Links are in CREDITS.md at github.com/moarico/pong-game.');
    this.button(p, 'BACK', () => this.show('main'), 'primary');
    this.onBack = () => this.show('main');
  },

  // iPhone: how to get rid of the browser bars
  screen_homeScreen() {
    const framed = window.top !== window;
    const p = this.panel('FULL SCREEN ON iPHONE', 'iPhones do not let a web page fill the screen, but an app on the Home Screen does.');
    el('ol', 'steps', p, `${framed ? '<li>Open <b>moarico.github.io/pong-game</b> in Safari</li>' : ''}<li>Tap <b>Share</b> in Safari</li><li>Pick <b>Add to Home Screen</b>, with <b>Open as Web App</b> on</li><li>Open <b>Rocket Arena</b> from the Home Screen and turn the phone sideways</li>`);
    this.button(p, 'BACK', () => this.show('main'), 'primary');
    this.onBack = () => this.show('main');
  },

  screen_pauseControls() {
    const p = this.panel('CONTROLS');
    p.classList.add('wide');
    el('div', 'controls', p, CONTROLS_HTML);
    this.button(p, 'BACK', () => this.show('pause'), 'primary');
    this.onBack = () => this.show('pause');
  },
};
