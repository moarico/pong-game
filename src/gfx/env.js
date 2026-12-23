// One place that decides how the world is lit. Every custom material shares the uniform
// objects in `U`, so changing the time of day or the weather updates the whole scene.
import * as THREE from 'three';

const lin = (hex) => new THREE.Color(hex); // hex colours are sRGB; THREE.Color stores them linear
const rgb = (r, g, b) => new THREE.Color().setRGB(r, g, b);

export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, // where the sky shows the sun or moon
  uLightDir: { value: new THREE.Vector3(0, 1, 0) }, // direction the key light comes from
  uSun: { value: new THREE.Color() }, // key light radiance
  uAmbUp: { value: new THREE.Color() },
  uAmbDown: { value: new THREE.Color() },
  uAmbSun: { value: new THREE.Color() }, // extra fill from the bright side of the sky
  uHazeSun: { value: new THREE.Color() },
  uHazeAway: { value: new THREE.Color() },
  uSkyMid: { value: new THREE.Color() },
  uSkyTop: { value: new THREE.Color() },
  uSunGlow: { value: new THREE.Color() },
  uFog: { value: 0.0002 }, // extinction per metre
  uNight: { value: 0 },
  uLamps: { value: 1 }, // how bright windows, boards and floodlights burn
  uWet: { value: 0 },
  uRain: { value: 0 },
  uSnow: { value: 0 },
  uFlash: { value: 0 },
};

// sunset azimuth: over the orange end, a little to the right as blue sees it
export const SUN_AZ = Math.atan2(0.86, -0.5);

const PRESETS = {
  sunset: {
    sunEl: 13, lightEl: 21, sun: rgb(4.6, 2.2, 0.82), disc: rgb(52, 27, 10),
    ambUp: rgb(0.24, 0.29, 0.56), ambDown: rgb(0.12, 0.09, 0.09), ambSun: rgb(0.62, 0.27, 0.11),
    hazeSun: rgb(1.15, 0.42, 0.115), hazeAway: rgb(0.17, 0.145, 0.29), mid: rgb(0.155, 0.135, 0.29), top: rgb(0.022, 0.048, 0.165),
    glow: rgb(1.45, 0.52, 0.13), cloudSun: rgb(2.5, 0.86, 0.23), cloudAway: rgb(0.56, 0.21, 0.24), cloudAmb: rgb(0.075, 0.075, 0.16),
    night: 0.25, lamps: 1, exposure: 1.0,
  },
  day: {
    sunEl: 42, lightEl: 46, sun: rgb(5.2, 4.7, 4.0), disc: rgb(70, 62, 50),
    ambUp: rgb(0.62, 0.86, 1.35), ambDown: rgb(0.3, 0.32, 0.3), ambSun: rgb(0.35, 0.34, 0.32),
    hazeSun: rgb(1.15, 1.3, 1.5), hazeAway: rgb(0.72, 0.98, 1.35), mid: rgb(0.36, 0.68, 1.25), top: rgb(0.06, 0.2, 0.66),
    glow: rgb(0.7, 0.62, 0.45), cloudSun: rgb(2.9, 2.8, 2.65), cloudAway: rgb(2.3, 2.35, 2.45), cloudAmb: rgb(0.7, 0.82, 1.05),
    night: 0, lamps: 0.55, exposure: 0.82,
  },
  night: {
    sunEl: 38, lightEl: 58, sun: rgb(1.5, 1.7, 2.3), disc: rgb(6, 6.6, 7.6),
    ambUp: rgb(0.24, 0.29, 0.48), ambDown: rgb(0.13, 0.13, 0.16), ambSun: rgb(0.06, 0.08, 0.14),
    hazeSun: rgb(0.14, 0.15, 0.3), hazeAway: rgb(0.11, 0.12, 0.26), mid: rgb(0.035, 0.05, 0.13), top: rgb(0.008, 0.013, 0.045),
    glow: rgb(0.12, 0.14, 0.22), cloudSun: rgb(0.2, 0.23, 0.36), cloudAway: rgb(0.13, 0.14, 0.24), cloudAmb: rgb(0.035, 0.045, 0.085),
    night: 1, lamps: 1.25, exposure: 1.12,
  },
  // under the roof of the basketball arena: white light straight down, no sky to speak of
  indoor: {
    sunEl: 82, lightEl: 80, sun: rgb(1.55, 1.46, 1.3), disc: rgb(0, 0, 0),
    ambUp: rgb(0.5, 0.49, 0.5), ambDown: rgb(0.24, 0.17, 0.12), ambSun: rgb(0.05, 0.05, 0.05),
    hazeSun: rgb(0.06, 0.06, 0.075), hazeAway: rgb(0.06, 0.06, 0.075), mid: rgb(0.09, 0.09, 0.105), top: rgb(0.2, 0.19, 0.18),
    glow: rgb(0, 0, 0), cloudSun: rgb(0, 0, 0), cloudAway: rgb(0, 0, 0), cloudAmb: rgb(0, 0, 0),
    night: 0.7, lamps: 1.15, exposure: 1.0,
  },
  neon: {
    sunEl: 9, lightEl: 50, sun: rgb(0.75, 0.42, 1.35), disc: rgb(0, 0, 0),
    ambUp: rgb(0.24, 0.16, 0.52), ambDown: rgb(0.13, 0.05, 0.17), ambSun: rgb(0.42, 0.05, 0.24),
    hazeSun: rgb(0.62, 0.06, 0.3), hazeAway: rgb(0.13, 0.035, 0.25), mid: rgb(0.07, 0.02, 0.17), top: rgb(0.01, 0.006, 0.04),
    glow: rgb(0.28, 0.02, 0.12), cloudSun: rgb(0.6, 0.06, 0.32), cloudAway: rgb(0.1, 0.05, 0.25), cloudAmb: rgb(0.03, 0.015, 0.07),
    night: 1, lamps: 1.35, exposure: 1.1,
  },
  // dust makes the Martian sky butterscotch, and blue-white close to the sun
  mars: {
    sunEl: 24, lightEl: 33, sun: rgb(4.1, 3.1, 2.25), disc: rgb(40, 42, 46),
    ambUp: rgb(0.62, 0.42, 0.28), ambDown: rgb(0.26, 0.12, 0.07), ambSun: rgb(0.26, 0.2, 0.16),
    hazeSun: rgb(0.95, 0.66, 0.43), hazeAway: rgb(0.62, 0.37, 0.215), mid: rgb(0.44, 0.255, 0.15), top: rgb(0.19, 0.105, 0.07),
    glow: rgb(0.42, 0.52, 0.66), cloudSun: rgb(1.1, 0.8, 0.56), cloudAway: rgb(0.66, 0.42, 0.27), cloudAmb: rgb(0.2, 0.12, 0.08),
    night: 0.1, lamps: 0.9, exposure: 0.95,
  },
};

export const WEATHER = {
  clear: { cover: 0.46, grey: 0, rain: 0, snow: 0, wet: 0, fog: 1, storm: false },
  cloudy: { cover: 0.74, grey: 0.35, rain: 0, snow: 0, wet: 0, fog: 1.6, storm: false },
  rain: { cover: 0.84, grey: 0.62, rain: 0.8, snow: 0, wet: 1, fog: 4, storm: false },
  storm: { cover: 0.95, grey: 0.78, rain: 1, snow: 0, wet: 1, fog: 5.5, storm: true },
  fog: { cover: 0.6, grey: 0.3, rain: 0, snow: 0, wet: 0.35, fog: 34, storm: false },
  snow: { cover: 0.78, grey: 0.4, rain: 0, snow: 1, wet: 0, fog: 5, storm: false },
};

const COLOR_KEYS = ['sun', 'disc', 'ambUp', 'ambDown', 'ambSun', 'hazeSun', 'hazeAway', 'mid', 'top', 'glow', 'cloudSun', 'cloudAway', 'cloudAmb'];
const NUM_KEYS = ['sunEl', 'lightEl', 'night', 'lamps', 'exposure'];

function mixPresets(a, b, t) {
  const o = {};
  for (const k of COLOR_KEYS) o[k] = a[k].clone().lerp(b[k], t);
  for (const k of NUM_KEYS) o[k] = a[k] + (b[k] - a[k]) * t;
  return o;
}

function dirFrom(az, elDeg, out) {
  const el = (elDeg * Math.PI) / 180;
  return out.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
}

// Holds the current look. `state` is what the sky, renderer and scenery read.
export class Env {
  constructor(time = 'sunset', weather = 'clear') {
    this.clock = 0; // position in the day-night cycle, 0..1
    this.flash = 0;
    this.nextStrike = 6;
    this.onThunder = null;
    this.set(time, weather);
  }

  set(time, weather) {
    this.time = time;
    this.weatherName = WEATHER[weather] ? weather : 'clear';
    this.weather = WEATHER[this.weatherName];
    this.clock = 0.05;
    this.apply();
  }

  // sunset -> night -> dawn-ish sunset -> day -> sunset, about five minutes in total
  cyclePreset() {
    const c = this.clock % 1;
    const seg = [[0, 'sunset', 'sunset'], [0.16, 'sunset', 'night'], [0.28, 'night', 'night'], [0.5, 'night', 'sunset'], [0.62, 'sunset', 'day'], [0.72, 'day', 'day'], [0.9, 'day', 'sunset'], [1, 'sunset', 'sunset']];
    for (let i = 0; i < seg.length - 1; i++) {
      if (c < seg[i + 1][0]) {
        const t = (c - seg[i][0]) / (seg[i + 1][0] - seg[i][0]);
        const s = t * t * (3 - 2 * t);
        return seg[i][1] === seg[i][2] ? PRESETS[seg[i][1]] : mixPresets(PRESETS[seg[i][1]], PRESETS[seg[i][2]], s);
      }
    }
    return PRESETS.sunset;
  }

  apply() {
    const w = this.weather;
    const p = this.time === 'cycle' ? this.cyclePreset() : PRESETS[this.time] || PRESETS.sunset;
    const g = w.grey;
    const lum = (c) => c.r * 0.25 + c.g * 0.6 + c.b * 0.15;
    // clouds and rain drain colour from the sky and hide the sun
    const dull = (c, amount, scale = 1) => {
      const l = lum(c);
      return new THREE.Color(c.r + (l * 0.95 - c.r) * amount, c.g + (l - c.g) * amount, c.b + (l * 1.12 - c.b) * amount).multiplyScalar(scale);
    };
    const s = this.state = { ...p, weather: w };
    s.sun = dull(p.sun, g * 0.6, 1 - g * 0.72);
    s.disc = p.disc.clone().multiplyScalar(Math.max(0, 1 - g * 1.5));
    s.ambUp = dull(p.ambUp, g * 0.7, 1 - g * 0.15);
    s.ambSun = dull(p.ambSun, g * 0.8, 1 - g * 0.6);
    s.ambDown = dull(p.ambDown, g * 0.5);
    s.hazeSun = dull(p.hazeSun, g * 0.85, 1 - g * 0.62);
    s.hazeAway = dull(p.hazeAway, g * 0.7, 1 - g * 0.2);
    s.mid = dull(p.mid, g * 0.9, 1 - g * 0.35);
    s.top = dull(p.top, g * 0.8);
    s.glow = p.glow.clone().multiplyScalar(1 - g * 0.9);
    s.cloudSun = dull(p.cloudSun, g * 0.85, 1 - g * 0.72);
    s.cloudAway = dull(p.cloudAway, g * 0.85, 1 - g * 0.6);
    s.cloudAmb = dull(p.cloudAmb, g * 0.6, 1 - g * 0.1);
    s.cover = w.cover;

    dirFrom(SUN_AZ, s.sunEl, U.uSunDir.value);
    dirFrom(SUN_AZ, s.lightEl, U.uLightDir.value);
    U.uSun.value.copy(s.sun);
    U.uAmbUp.value.copy(s.ambUp);
    U.uAmbDown.value.copy(s.ambDown);
    U.uAmbSun.value.copy(s.ambSun);
    U.uHazeSun.value.copy(s.hazeSun);
    U.uHazeAway.value.copy(s.hazeAway);
    U.uSkyMid.value.copy(s.mid);
    U.uSkyTop.value.copy(s.top);
    U.uSunGlow.value.copy(s.glow);
    U.uFog.value = 0.00016 * w.fog;
    U.uNight.value = s.night;
    U.uLamps.value = s.lamps * (1 + g * 0.15);
    U.uWet.value = w.wet;
    U.uRain.value = w.rain;
    U.uSnow.value = w.snow;
  }

  strike() {
    this.flash = 1;
    this.nextStrike = 5 + Math.random() * 11;
    const far = Math.random();
    if (this.onThunder) this.onThunder(1 - far * 0.7, 0.6 + far * 2.2);
  }

  update(dt) {
    U.uTime.value += dt;
    if (this.time === 'cycle') {
      this.clock += dt / 300;
      this.apply();
    }
    if (this.weather.storm) {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) this.strike();
    }
    this.flash = Math.max(0, this.flash - dt * 2.4);
    const f = this.flash;
    U.uFlash.value = f > 0 ? f * (0.55 + 0.45 * Math.sin(U.uTime.value * 61) * Math.sin(U.uTime.value * 37)) : 0;
  }
}

export { lin, rgb };
