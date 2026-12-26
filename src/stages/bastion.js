import * as THREE from 'three';
import { extrude } from '../meshbuilder.js';
import { Stage } from '../stage.js';
import { ArenaBuilder, amat, APAT, makeArenaMaterial, place, pointedArch } from '../arenamat.js';
import { common } from '../glsl.js';
import { clampCircle, pushOutCircle, cameraInCircle } from '../ground.js';
import { PK, alphaBlend } from '../vfx.js';
import { mulberry32 } from '../noise.js';
import { noise3 } from '../sculpt.js';
import { Rider } from './rider.js';

// ---------------------------------------------------------------------------
// The Ruined Bastion. The courtyard of a castle the storm has been breaking
// for a hundred years: curtain walls down to rubble in places, towers
// shattered, the keep burnt out and still smouldering. Rain hammers the
// flagstones, lightning walks the hills, braziers gutter, torn banners crack
// in the gale. The rider who holds it waits in the rain.
// ---------------------------------------------------------------------------

export const FLOOR_R = 18;
const WALL_R = 23;
const smooth3 = (x) => {
  const t = Math.min(1, Math.max(0, (x - 0.28) / 0.44));
  return t * t * (3 - 2 * t);
};
const MOON = new THREE.Vector3(0.38, 0.52, -0.76).normalize();

// The storm sky: low cloud boiling past, lit from within by lightning, the moon
// breaking through now and then.
const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * viewMatrix * (modelMatrix * vec4(position, 1.0));
  gl_Position = p.xyww;
}
`;

const skyFrag = /* glsl */ `
${common}
uniform float uTime;
uniform vec3 uMoon;
uniform vec4 uFlash; // direction xyz, strength
varying vec3 vDir;
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = m * p + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 v = normalize(vDir);
  float h = max(v.y, 0.0);
  vec2 p = v.xz / (h + 0.12) * 1.6 + vec2(uTime * 0.05, uTime * 0.02);
  vec2 w = vec2(fbm(p * 0.7 + uTime * 0.03), fbm(p * 0.7 + 7.3 - uTime * 0.02));
  float c = fbm(p + w * 1.4);
  float thick = smoothstep(0.35, 0.75, c);
  vec3 base = mix(vec3(0.27, 0.31, 0.36), vec3(0.14, 0.16, 0.2), smoothstep(0.0, 0.7, h));
  // Cloud undersides: slate and bruise where thick, torn bright where thin.
  float billow = fbm(p * 2.3 + w * 2.0);
  vec3 col = mix(base * (1.15 + 0.9 * (1.0 - c)), vec3(0.052, 0.062, 0.08) * (0.7 + 0.8 * billow), thick);
  // The sun, drowned: a pale bruise of light where the cloud is thinnest.
  float md = dot(v, uMoon);
  float clear = 1.0 - thick * 0.8;
  float moon = 0.0;
  col += vec3(0.62, 0.68, 0.74) * (pow(max(md, 0.0), 40.0) * 0.45 + pow(max(md, 0.0), 7.0) * 0.12) * clear;
  // Lightning lights the cloud from inside.
  float fl = uFlash.w * (0.35 + 0.65 * pow(max(dot(v, uFlash.xyz), 0.0), 3.0));
  col += vec3(0.6, 0.68, 0.95) * fl * (0.35 + thick * 0.9);
  // Toward the horizon, rain haze.
  col = mix(col, vec3(0.2, 0.23, 0.265) + vec3(0.3, 0.34, 0.5) * fl * 0.3, exp(-h * 9.0) * 0.85);
  gl_FragColor = vec4(col, 1.0 - moon * clear);
}
`;

// Rain: streaks that wrap in a box around the camera, blown by the wind.
const rainVert = /* glsl */ `
attribute vec3 aSeed;
attribute float aEnd;
uniform float uTime;
uniform vec3 uCam;
uniform vec2 uWind;
varying float vFade;
void main() {
  vec3 box = vec3(36.0, 22.0, 36.0);
  float speed = 13.0 + aSeed.y * 4.0;
  vec3 vel = vec3(uWind.x, -speed, uWind.y);
  vec3 p = aSeed * box + vel * uTime;
  p = mod(p - uCam + box * 0.5, box) - box * 0.5 + uCam;
  p -= vel * aEnd * 0.045;
  vFade = 1.0 - smoothstep(10.0, 18.0, length(p.xz - uCam.xz));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const rainFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uFlashLight;
varying float vFade;
void main() {
  vec3 col = uColor * (1.0 + uFlashLight * 3.0);
  gl_FragColor = vec4(col, 0.22 * vFade);
}
`;

export class BastionStage extends Stage {
  constructor(game, manager) {
    super(game, manager);
    this.id = 'bastion';
    this.title = 'The Ruined Bastion';
    this.spawn = { x: 0, z: 13.5, yaw: Math.PI };
    this.camDist = 1.6;
    this.pitchBias = -0.06;
    this.camClose = 1.2;
    this.tiltClose = 0.06;
    this.lighting = {
      // Storm light through the clouds, from the side, so the walls and towers lay long
      // soft shadows over the yard.
      sunDir: [-0.62, 0.62, 0.1],
      lightDir: MOON.toArray(),
      sun: [2.7, 2.85, 3.05],
      soft: [0.05, 0.05],
      hero: [0.44, 0.46, 0.5],
      back: [0.5, 0.56, 0.66],
      ambSky: [0.23, 0.26, 0.315],
      ambGround: [0.13, 0.125, 0.115],
      fog: [0.185, 0.21, 0.245],
      fogSun: [0.3, 0.33, 0.37],
      fogDensity: 0.0085,
      fogFalloff: 0.02,
      mist: [0.014, 0.8],
      air: { all: 0.006, low: 0.034, foot: 0, fall: 0.8, tile: 11, torn: 1.7, drift: 0.9, far: 55, sun: 0.9, lamps: 0.7, sky: 0.8, fwd: 0.4 },
      envSky: [0.42, 0.47, 0.54],
      envGround: [0.1, 0.095, 0.085],
      rays: 0.1,
      flare: 0.0,
      bloom: 0.07,
      key: 0.24,
      range: [0.1, 7],
      wind: 1.5,
    };
    const self = this;
    this.solids = [];
    this.floor = {
      height: () => 0,
      clamp(pos, vel) {
        clampCircle(pos, vel, 0, 0, FLOOR_R);
        for (const [x, z, r] of self.solids) pushOutCircle(pos, vel, x, z, r + 0.35);
      },
      camera(aim, pos, soft) {
        cameraInCircle(aim, pos, 0, 0, WALL_R - 2, [], soft);
      },
    };
    this.intro = {
      dur: 9.8,
      keys: [
        { t: 0, pos: [0, 12, 24], look: [0, 4, -6], fov: 58 },
        { t: 3.0, pos: [-10, 5, 8], look: [0, 2.5, -10], fov: 52 },
        { t: 5.6, pos: [-2.5, 2.2, -4.5], look: [0, 2.6, -11], fov: 46 },
        { t: 7.6, pos: [2.8, 1.6, -5], look: [0, 3.2, -11], fov: 50 },
        { t: 9.8, pos: [1.2, 3.2, 18], look: [0, 3, 6], fov: 48 },
      ],
    };
    this.sunBox = { min: [-WALL_R - 3, -0.5, -WALL_R - 10], max: [WALL_R + 3, 18, WALL_R + 3] };
    this.mirrorY = 0;
    this.preview = { pos: [2.6, 1.7, 0.2], look: [-0.6, 2.9, -6.5], fov: 52 };
    this.rand = mulberry32(99);
    this.flash = new THREE.Vector4(0, 1, 0, 0);
    this.strikeT = 4;
    this.pendingThunder = [];
    this.braziers = [];
  }

  // The steady light of the courtyard, baked: the braziers, the torches on the walls
  // and the burnt keep's windows. (Moonlight and lightning are live.)
  bakedLights() {
    const lights = [];
    const add = (x, y, z, color, k, range) => lights.push({ pos: [x, y, z], color: color.map((c) => c * k), range });
    const fire = [2.8, 1.2, 0.35];
    for (const b of this.braziers) add(b.x, b.y + 0.5, b.z, fire, 1.5, 10);
    for (const t of this.torches) add(t.x, t.y, t.z, fire, 0.9, 7.5);
    const kz = -WALL_R - 9 + 6.9;
    for (const [x, y] of [[-4.5, 8], [0, 8], [4.5, 8], [-4.5, 14], [4.5, 14], [0, 16]]) {
      if ((x + y) % 3 === 0) continue;
      add(x, y, kz, fire, 0.6, 6);
    }
    return { min: [-WALL_R - 4, -1, -WALL_R - 11], max: [WALL_R + 4, 20, WALL_R + 4], cell: 0.9, lights, occluders: [] };
  }

  makeBoss() {
    return new Rider(this.g, this);
  }

  makeMaterial() {
    return makeArenaMaterial(this.shared, { floorY: 0, wet: 0.75, moss: 1 });
  }

  onImpact(x, z, s) {
    this.splash(x, z, 0.4 + s * 0.5);
  }

  splash(x, z, s = 1) {
    const fx = this.fx;
    fx.add.burst(x, 0.05, z, Math.round(8 + s * 14), { vel: [0, 3 * s, 0], scatter: 2 * s, scatterY: 0.5, life: 0.6, size: [0.05, 0.02], color: [0.5, 0.55, 0.7, 0.9], color1: [0.2, 0.22, 0.3, 0], gravity: 9.8, drag: 0.5, kind: PK.soft }, 0.3 * s);
    fx.smoke.burst(x, 0.3, z, Math.round(3 + s * 5), { vel: [0, 0.8 * s, 0], scatter: 1.4 * s, scatterY: 0.3, life: 1.3, size: [0.5 * s, 1.8 * s], color: [0.35, 0.36, 0.42, 0.45], color1: [0.25, 0.26, 0.3, 0], drag: 2, kind: PK.smoke }, 0.5 * s);
  }

  fire(x, y, z, s = 1, life = 0.7) {
    this.fx.add.emit(x + (Math.random() - 0.5) * 0.3 * s, y, z + (Math.random() - 0.5) * 0.3 * s, { vel: [(Math.random() - 0.5) * 0.4, 1.4 + Math.random(), (Math.random() - 0.5) * 0.4], life, size: [0.5 * s, 0.15 * s], color: [4, 1.6, 0.35, 1], color1: [1.4, 0.25, 0.04, 0], drag: 1, kind: PK.flame });
  }

  // A bolt from the clouds to `to` (or a distant one), its flash and its thunder.
  lightning(to = null, strength = 1) {
    const cam = this.g.rig.camera.position;
    const rnd = this.rand;
    let b;
    if (to) b = to.clone();
    else {
      const a = rnd() * Math.PI * 2;
      const r = 45 + rnd() * 60;
      b = new THREE.Vector3(cam.x + Math.sin(a) * r, -2, cam.z + Math.cos(a) * r);
    }
    const a = b.clone().add(new THREE.Vector3((rnd() - 0.5) * 20, 70 + rnd() * 20, (rnd() - 0.5) * 20));
    this.bolts.strike(a, b, cam, { width: to ? 0.35 : 0.9, life: 0.5 });
    const dir = a.clone().sub(cam).normalize();
    this.flash.set(dir.x, dir.y, dir.z, Math.min(2.5, this.flash.w + 1.6 * strength));
    this.shared.uFlashLight.value = Math.max(this.shared.uFlashLight.value, (to ? 1.4 : 0.7) * strength);
    const dist = b.distanceTo(cam);
    this.pendingThunder.push({ t: to ? 0.05 : Math.min(3, dist / 90), pos: b });
  }

  build() {
    const B = new ArenaBuilder();
    const rnd = mulberry32(21);
    const stone = amat('#8d8a82', { pat: APAT.ashlar, param: 0.55, rough: 0.9 });
    const stoneDark = amat('#6f6c66', { pat: APAT.ashlar, param: 0.6, rough: 0.9 });
    const flags = amat('#77736b', { pat: APAT.flags, param: 1.4, rough: 0.7 });
    const slate = amat('#454950', { pat: APAT.flags, param: 0.4, rough: 0.6 });
    const wood = amat('#5a4430', { pat: APAT.wood, param: 0.22, rough: 0.8 });
    const iron = amat('#2a2826', { pat: APAT.iron, rough: 0.5, metal: 0.8 });
    const ember = amat('#ff7420', { pat: APAT.emissive, param: 1.7 });
    const bark = amat('#2a221c', { pat: APAT.rock, param: 0.3, rough: 0.9 });
    const cloth = (hex) => amat(hex, { pat: APAT.banner, param: 4.4, rough: 0.95, bump: 0 });

    // --- The courtyard floor ----------------------------------------------------------
    const floorG = new THREE.CircleGeometry(WALL_R + 3, 72);
    B.add(floorG, flags, null, { matrix: place(0, 0, 0, -Math.PI / 2, 0, 0), uvFn: (p) => [p.x, p.y] });
    floorG.dispose();

    // --- The curtain wall: sections between towers, some broken ------------------------
    const towers = [];
    const NT = 6;
    for (let k = 0; k < NT; k++) {
      const a = (k / NT) * Math.PI * 2 + Math.PI / NT;
      towers.push([Math.sin(a) * WALL_R, Math.cos(a) * WALL_R, a]);
    }
    const wallSeg = (x0, z0, x1, z1, h, broken) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ang = Math.atan2(x1 - x0, z1 - z0);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const n = Math.max(1, Math.round(len / 1.5));
      // Build the wall as columns so a breach can bite a ragged hole in it.
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        // Time has bitten the top of the wall down unevenly, in steps of whole courses.
        const bite = smooth3(noise3(px * 0.16 + 3, 1.5, pz * 0.16));
        let hh = h - Math.round((bite * h * 0.68 + noise3(px * 0.9, 7, pz * 0.9) * 1.4) / 0.55) * 0.55;
        hh = Math.max(2.4, hh);
        if (broken) {
          const m = Math.abs(t - broken.at) / broken.w;
          if (m < 1) hh = Math.min(hh, h) * (broken.depth + (1 - broken.depth) * (m * m)) + (rnd() - 0.5) * 0.8;
        }
        if (hh <= 0.3) continue;
        B.box(len / n + 0.02, hh, 2.4, stone, place(px, hh / 2, pz, 0, ang + Math.PI / 2, 0));
        // Crenellations on intact stretches.
        if (hh > h - 0.2 && i % 2 === 0) B.box(len / n * 0.7, 0.9, 0.6, stone, place(px - Math.cos(ang) * 0, hh + 0.45, pz, 0, ang + Math.PI / 2, 0).multiply(place(0, 0, -0.9)));
        if (hh > h - 0.2 && i % 2 === 0) B.box(len / n * 0.7, 0.9, 0.6, stone, place(px, hh + 0.45, pz, 0, ang + Math.PI / 2, 0).multiply(place(0, 0, 0.9)));
      }
      // A walkway ledge along the inside.
      if (false) B.box(len, 0.25, 0.6, stoneDark, place(cx - Math.sin(ang + Math.PI / 2) * 0, h - 0.4, cz, 0, ang + Math.PI / 2, 0).multiply(place(0, 0, 1.45)));
      if (broken) {
        // Rubble spilled from the breach.
        const bx = x0 + (x1 - x0) * broken.at;
        const bz = z0 + (z1 - z0) * broken.at;
        for (let k = 0; k < 26; k++) {
          const s = 0.3 + rnd() * 0.9;
          const inward = -(2 + rnd() * 4);
          const nx = bx / WALL_R;
          const nz = bz / WALL_R;
          const lx = bx + nx * inward * 0.6 + (rnd() - 0.5) * 4;
          const lz = bz + nz * inward * 0.6 + (rnd() - 0.5) * 4;
          B.box(s * 1.4, s, s, stone, place(lx, s * 0.4, lz, rnd(), rnd() * 6, rnd()));
        }
      }
    };
    for (let k = 0; k < NT; k++) {
      const [x0, z0] = towers[k];
      const [x1, z1] = towers[(k + 1) % NT];
      // Leave room for the towers themselves.
      const d = Math.hypot(x1 - x0, z1 - z0);
      const ux = (x1 - x0) / d;
      const uz = (z1 - z0) / d;
      const broken = k === 1 ? { at: 0.5, w: 0.3, depth: 0.05 } : k === 4 ? { at: 0.35, w: 0.22, depth: 0.35 } : null;
      // The gate (south) is its own piece.
      if (k === 5) {
        wallSeg(x0 + ux * 3, z0 + uz * 3, x0 + ux * (d / 2 - 3), z0 + uz * (d / 2 - 3), 9, null);
        wallSeg(x0 + ux * (d / 2 + 3), z0 + uz * (d / 2 + 3), x1 - ux * 3, z1 - uz * 3, 9, null);
        this.gate = [x0 + ux * (d / 2), z0 + uz * (d / 2), Math.atan2(ux, uz)];
      } else wallSeg(x0 + ux * 3, z0 + uz * 3, x1 - ux * 3, z1 - uz * 3, 9, broken);
    }
    // Towers: round, battered, one burnt to a stump; conical slate roofs on the rest.
    towers.forEach(([x, z], k) => {
      const h = k === 3 ? 8 : 15 + (k % 2) * 3;
      B.cylinder(3.2, 3.5, h, stone, place(x, h / 2, z), 24);
      if (k !== 3) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          if (i % 2) B.box(1.0, 1.0, 0.6, stone, place(x + Math.sin(a) * 3.1, h + 0.5, z + Math.cos(a) * 3.1, 0, a, 0));
        }
        if (k % 2 === 0) B.lathe([[3.6, 0], [0.001, 5.5]], slate, place(x, h + 0.05, z), 20);
        // Arrow slits: dark gashes.
        for (let i = 0; i < 4; i++) {
          const a = Math.atan2(-x, -z) + (i - 1.5) * 0.4;
          B.box(0.18, 1.3, 0.2, amat('#0a0a0c', { rough: 1 }), place(x + Math.sin(a) * 3.2, 5 + (i % 2) * 4, z + Math.cos(a) * 3.2, 0, a, 0));
        }
      } else {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const hh = rnd() * 2.5;
          B.box(1.2, hh + 0.3, 0.8, stone, place(x + Math.sin(a) * 3.0, h + hh / 2, z + Math.cos(a) * 3.0, 0, a, 0));
        }
      }
      this.solids.push([x, z, 3.6]);
    });
    // Torches in iron sconces along the inner face of the walls: pools of firelight
    // in the rain (the storm puts a few out; these hold).
    this.torches = [];
    for (let k = 0; k < NT; k++) {
      const [x0, z0] = towers[k];
      const [x1, z1] = towers[(k + 1) % NT];
      const spots = k === 5 ? [0.3, 0.7] : k === 1 ? [0.25] : [0.5];
      for (const f of spots) {
        const mx = x0 + (x1 - x0) * f;
        const mz = z0 + (z1 - z0) * f;
        const d = Math.hypot(mx, mz);
        const x = mx - (mx / d) * 1.45;
        const z = mz - (mz / d) * 1.45;
        const a = Math.atan2(-mx, -mz);
        B.box(0.12, 0.5, 0.35, iron, place(x - Math.sin(a) * 0.12, 3.0, z - Math.cos(a) * 0.12, 0, a, 0));
        B.cylinder(0.05, 0.035, 0.7, wood, place(x + Math.sin(a) * 0.08, 3.35, z + Math.cos(a) * 0.08, 0.35, a, 0), 6);
        B.cylinder(0.09, 0.07, 0.16, ember, place(x + Math.sin(a) * 0.2, 3.7, z + Math.cos(a) * 0.2), 8);
        this.torches.push(new THREE.Vector3(x + Math.sin(a) * 0.2, 3.85, z + Math.cos(a) * 0.2));
      }
    }
    // The gatehouse: an arch with the portcullis half raised, a room above.
    if (this.gate) {
      const [gx, gz, ga] = this.gate;
      const shape = new THREE.Shape();
      shape.moveTo(-4, 0);
      shape.lineTo(4, 0);
      shape.lineTo(4, 11);
      shape.lineTo(-4, 11);
      shape.closePath();
      const hole = new THREE.Path();
      const arch = pointedArch(3.4, 4.2, 1.8, 10);
      hole.moveTo(-1.7, 0.01);
      for (const [ax, ay] of arch) hole.lineTo(ax, ay);
      hole.lineTo(1.7, 0.01);
      hole.closePath();
      shape.holes.push(hole);
      const g = extrude(shape, { depth: 3.2, bevelEnabled: false, curveSegments: 8 });
      g.translate(0, 0, -1.6);
      B.add(g, stone, null, { matrix: place(gx, 0, gz, 0, ga + Math.PI / 2, 0) });
      g.dispose();
      for (let i = 0; i < 7; i++) B.box(0.1, 3.4, 0.1, iron, place(gx + (i - 3) * 0.48 * Math.sin(ga), 4.4, gz + (i - 3) * 0.48 * Math.cos(ga), 0, ga + Math.PI / 2, 0));
      for (let i = 0; i < 4; i++) B.box(3.4, 0.1, 0.1, iron, place(gx, 3.2 + i * 0.8, gz, 0, ga + Math.PI / 2, 0));
    }
    // The keep: tall, burnt out, windows still glowing.
    {
      const kz = -WALL_R - 9;
      B.box(16, 22, 12, stoneDark, place(0, 11, kz));
      for (let i = 0; i < 9; i++) {
        const x = -7 + i * 1.75 + (rnd() - 0.5) * 0.4;
        const hh = rnd() * 3.5;
        B.box(1.5, hh + 0.5, 1.5, stoneDark, place(x, 22 + hh / 2, kz + 5.5));
      }
      for (const [x, y] of [[-4.5, 8], [0, 8], [4.5, 8], [-4.5, 14], [4.5, 14], [0, 16]]) {
        const w = new THREE.Shape();
        const pts = pointedArch(1.4, y + 1.2, 0.8, 6);
        w.moveTo(-0.7, y - 1.2);
        for (const [ax, ay] of pts) w.lineTo(ax, ay);
        w.lineTo(0.7, y - 1.2);
        w.closePath();
        const wg = new THREE.ShapeGeometry(w, 6);
        B.add(wg, (x + y) % 3 === 0 ? amat('#0c0a0a', { rough: 1 }) : ember, null, { matrix: place(x, 0, kz + 6.02) });
        wg.dispose();
      }
    }
    // Hills beyond, dark against the storm.
    {
      const rows = [];
      for (let j = 0; j <= 7; j++) {
        const row = [];
        for (let i = 0; i <= 120; i++) {
          const a = (i / 120) * Math.PI * 2;
          const r = 62 + j * 9;
          const cx = Math.sin(a);
          const cz = Math.cos(a);
          const ridge = 1 - Math.abs(noise3(cx * 3.1 + 5, 0.5, cz * 3.1 + 5) * 2 - 1);
          const h = Math.pow(j / 7, 0.8) * (6 + 24 * ridge * ridge + 9 * noise3(cx * 9 + 9, j * 0.7, cz * 9 + 9)) - 2;
          row.push(new THREE.Vector3(cx * r, h, cz * r));
        }
        rows.push(row);
      }
      B.grid(rows, amat('#3c4138', { pat: APAT.rock, param: 6, rough: 1, bump: 3 }), null, { closed: false, outward: (p) => new THREE.Vector3(-p.x, 40, -p.z) });
    }
    // Graves outside the breach.
    for (let k = 0; k < 14; k++) {
      const a = 2.1 + (rnd() - 0.5) * 0.9;
      const r = WALL_R + 5 + rnd() * 12;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (k % 3 === 0) {
        B.box(0.16, 1.4, 0.16, stoneDark, place(x, 0.7, z, (rnd() - 0.5) * 0.3, rnd(), (rnd() - 0.5) * 0.3));
        B.box(0.8, 0.16, 0.16, stoneDark, place(x, 1.05, z, 0, rnd(), 0));
      } else B.box(0.7, 0.9 + rnd() * 0.4, 0.2, stoneDark, place(x, 0.45, z, (rnd() - 0.5) * 0.4, rnd() * 3, (rnd() - 0.5) * 0.2));
    }

    // --- What is left of the abbey: gothic arches, stone by stone, some fallen half way ---
    // keep: 0..1, how much of the arch still stands (from the left springer round).
    const arch = (x, z, rot, w, spring, { keep = 1, deep = 1.1, s = 1 } = {}) => {
      const M = place(x, 0, z, 0, rot, 0);
      const put = (px, py, pz, bw, bh, bd, roll = 0, m = stone) => B.box(bw, bh, bd, m, M.clone().multiply(place(px, py, pz, (rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.03, roll + (rnd() - 0.5) * 0.02)));
      const pier = (px, h) => {
        put(px, 0.3, 0, 1.55 * s, 0.6, deep + 0.7, 0, stoneDark);
        for (let y = 0.6; y < h; y += 0.62) {
          const last = y + 0.62 >= h;
          put(px, y + 0.31, 0, (1.05 + (last ? -rnd() * 0.4 : 0)) * s, 0.61, deep - (last ? rnd() * 0.3 : 0));
        }
        // Engaged shafts either side, to the capital.
        for (const o of [-1, 1]) B.cylinder(0.15 * s, 0.15 * s, h - 0.6, stoneDark, M.clone().multiply(place(px, 0.6 + (h - 0.6) / 2, o * (deep / 2 + 0.06))), 8);
      };
      pier(-w / 2 - 0.5 * s, spring);
      pier(w / 2 + 0.5 * s, keep > 0.75 ? spring : spring * (0.35 + rnd() * 0.4));
      put(-w / 2 - 0.5 * s, spring + 0.14, 0, 1.5 * s, 0.3, deep + 0.45, 0, stoneDark);
      if (keep > 0.75) put(w / 2 + 0.5 * s, spring + 0.14, 0, 1.5 * s, 0.3, deep + 0.45, 0, stoneDark);
      const rise = w * 0.85;
      const pts = pointedArch(w + 0.75 * s, spring + 0.28, rise, 8);
      const n = pts.length - 1;
      for (let i = 0; i < n; i++) {
        if (i / n > keep) break;
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        const L = Math.hypot(bx - ax, by - ay);
        put((ax + bx) / 2, (ay + by) / 2, 0, L * 1.03, 0.62 * s, deep * 0.92, Math.atan2(by - ay, bx - ax));
        // Rubble masonry riding on the arch, ragged at the top.
        if (rnd() < 0.8) put((ax + bx) / 2 * 1.06, (ay + by) / 2 + 0.75 * s, 0, L * 1.1, 0.8 * s + rnd() * 0.5, deep * 0.8, Math.atan2(by - ay, bx - ax) * 0.5);
      }
      // What fell lies at its feet.
      for (let i = 0; i < (keep < 1 ? 9 : 4); i++) {
        const r = 0.3 + rnd() * 0.45;
        B.rock(r, rnd() < 0.5 ? stone : stoneDark, M.clone().multiply(place((rnd() - 0.2) * w * 0.9, r * 0.35, (rnd() - 0.5) * 4, rnd() * 3, rnd() * 3, rnd() * 3, 1.3, 0.8, 1)), rnd() * 9, 1);
      }
    };
    const ring = (a, r, w, spring, o) => arch(Math.sin(a) * r, Math.cos(a) * r, a, w, spring, o);
    ring(1.18, 20.0, 3.6, 5.2, { keep: 1 });
    ring(1.47, 20.0, 3.6, 5.2, { keep: 0.62 });
    ring(-1.12, 20.0, 3.8, 5.6, { keep: 1 });
    ring(-1.42, 20.0, 3.8, 5.6, { keep: 1 });
    ring(-1.72, 20.0, 3.8, 5.6, { keep: 0.45 });
    ring(2.62, 20.2, 3.4, 4.8, { keep: 1 });
    ring(-2.5, 20.2, 3.4, 4.8, { keep: 0.7 });
    // Beyond the walls, the nave that was: taller, paler with distance.
    for (const [a, r, w, sp, k] of [[1.0, 34, 5, 10, 1], [1.2, 36, 5, 10, 0.6], [1.42, 38, 5, 11, 1], [-0.9, 33, 5, 9, 0.5], [-1.15, 35, 5, 11, 1], [-1.4, 38, 5, 11, 1], [2.3, 36, 5.5, 11, 1], [2.52, 38, 5.5, 11, 0.4], [-2.2, 37, 5.5, 10, 1], [-1.95, 36, 5.5, 10, 0.7], [0.5, 40, 6, 9, 0.5], [-0.45, 42, 6, 10, 1]]) ring(a, r, w, sp, { keep: k, deep: 1.7, s: 1.5 });

    // --- The wreck of the last stand: a cart, a gun, barrels, spears still standing ------
    const wheel = (R, M, m = wood) => {
      const at = (q) => M.clone().multiply(q);
      B.torus(R, 0.07, m, M, 6, 22);
      B.torus(R + 0.05, 0.03, iron, M, 5, 22);
      B.cylinder(0.13, 0.13, 0.34, m, at(place(0, 0, 0, Math.PI / 2, 0, 0)), 10);
      for (let k = 0; k < 8; k++) B.box(0.07, R, 0.06, m, at(place(-Math.sin((k * Math.PI) / 4) * R * 0.5, Math.cos((k * Math.PI) / 4) * R * 0.5, 0, 0, 0, (k * Math.PI) / 4)));
    };
    {
      const M = place(-13.2, 0, 5.4, 0, 0.7, 0);
      const at = (q) => M.clone().multiply(q);
      for (let k = 0; k < 6; k++) B.box(0.26, 0.07, 3.1 - rnd() * 0.8, wood, at(place(-0.75 + k * 0.29, 0.75 + k * 0.04, 0, 0.16, 0, 0.12)));
      for (const s of [-1, 1]) {
        B.box(0.09, 0.62, 2.7, wood, at(place(s * 0.92, 1.05 + s * 0.1, 0.05, 0.16, 0, 0.12)));
        B.box(0.12, 0.12, 2.4, wood, at(place(s * 0.5, 0.5, 2.2, -0.25, s * 0.06, 0)));
      }
      wheel(0.72, at(place(1.12, 0.74, -0.2, 0, Math.PI / 2, 0)));
      wheel(0.72, at(place(-1.9, 0.12, 0.9, Math.PI / 2 - 0.14, 0, 0)));
      for (let k = 0; k < 9; k++) B.box(0.16 + rnd() * 0.1, 0.06, 0.8 + rnd() * 1.3, wood, at(place((rnd() - 0.5) * 4, 0.1 + rnd() * 0.3, (rnd() - 0.5) * 4, (rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5)));
      this.solids.push([-13.2, 5.4, 1.5]);
    }
    {
      const M = place(12.6, 0, -7.6, 0, -2.2, 0);
      const at = (q) => M.clone().multiply(q);
      B.lathe([[0.001, -0.25], [0.12, -0.2], [0.14, -0.05], [0.3, 0], [0.32, 0.25], [0.27, 0.5], [0.28, 1.0], [0.23, 1.05], [0.2, 1.9], [0.27, 2.0], [0.27, 2.12], [0.15, 2.12], [0.14, 1.6], [0.001, 1.6]], iron, at(place(0, 0.95, -0.7, 1.36, 0, 0)), 18);
      for (const s of [-1, 1]) {
        B.box(0.14, 0.4, 1.9, wood, at(place(s * 0.36, 0.72, -0.45, -0.16, 0, 0)));
        wheel(0.62, at(place(s * 0.62, 0.64, 0.1, 0, Math.PI / 2, 0)));
      }
      for (let k = 0; k < 10; k++) B.add(new THREE.SphereGeometry(0.13, 10, 8), iron, null, { matrix: at(place(1.5 + (k % 4) * 0.27 + (k > 5 ? 0.13 : 0), k > 5 ? 0.34 : 0.13, -0.6 + Math.floor((k % 6) / 3) * 0.27)) });
      this.solids.push([12.6, -7.6, 1.3]);
    }
    for (const [x, z, lie] of [[-10.6, -12.2, 0], [-11.5, -11.4, 0], [-10.2, -11.1, 1], [14.2, 6.0, 0], [13.4, 7.1, 1]]) {
      B.lathe([[0.001, 0], [0.36, 0], [0.45, 0.35], [0.47, 0.55], [0.45, 0.75], [0.36, 1.1], [0.001, 1.08]], wood, lie ? place(x, 0.45, z, Math.PI / 2, rnd() * 3, 0) : place(x, 0, z), 16);
      for (const y of [0.2, 0.9]) B.torus(0.42, 0.022, iron, lie ? place(x, 0.45, z, 0, 0, 0) : place(x, y, z, Math.PI / 2, 0, 0), 5, 20);
      this.solids.push([x, z, 0.5]);
    }
    for (let k = 0; k < 16; k++) {
      const a = rnd() * Math.PI * 2;
      const r = 10.5 + rnd() * 8;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (z > 11 && Math.abs(x) < 6) continue;
      const M = place(x, 0, z, (rnd() - 0.5) * 0.7, rnd() * 6, (rnd() - 0.5) * 0.7);
      if (k % 4 === 3) {
        B.cylinder(0.02, 0.02, 0.001, iron, M, 3);
        B.box(0.09, 1.0, 0.018, iron, M.clone().multiply(place(0, 0.42, 0)));
        B.box(0.34, 0.05, 0.05, iron, M.clone().multiply(place(0, 0.95, 0)));
        B.cylinder(0.022, 0.022, 0.26, wood, M.clone().multiply(place(0, 1.1, 0)), 6);
      } else {
        const L = 1.5 + rnd() * 1.0;
        B.cylinder(0.022, 0.026, L, wood, M.clone().multiply(place(0, L / 2 - 0.15, 0)), 6);
        if (k % 3 === 0) B.lathe([[0.001, 0], [0.045, 0.08], [0.03, 0.22], [0.001, 0.34]], iron, M.clone().multiply(place(0, L - 0.16, 0, 0, 0, 0, 1, 1, 0.35)), 6);
      }
    }

    // --- Braziers, statues, a well, a dead tree, banners, rubble ------------------------
    const brazier = (x, z) => {
      B.lathe([[0.001, 0], [0.45, 0], [0.38, 0.15], [0.1, 0.35], [0.08, 1.1], [0.2, 1.2], [0.6, 1.55], [0.62, 1.6], [0.001, 1.6]], iron, place(x, 0, z), 12);
      const coals = new THREE.CircleGeometry(0.55, 14);
      B.add(coals, ember, null, { matrix: place(x, 1.58, z, -Math.PI / 2, 0, 0) });
      coals.dispose();
      this.braziers.push(new THREE.Vector3(x, 1.7, z));
      this.solids.push([x, z, 0.55]);
    };
    brazier(-7.5, 7.5);
    brazier(7.5, 7.5);
    brazier(-9, -8);
    brazier(9, -8);
    const statue = (x, z, rot, headless) => {
      B.box(1.6, 1.4, 1.6, stoneDark, place(x, 0.7, z, 0, rot, 0));
      B.lathe([[0.001, 0], [0.55, 0], [0.5, 1.0], [0.42, 1.6], [0.5, 2.2], [0.3, 2.45], [0.001, 2.5]], stone, place(x, 1.4, z, 0, rot, 0), 12);
      if (!headless) B.lathe([[0.001, 0], [0.2, 0.05], [0.24, 0.3], [0.001, 0.45]], stone, place(x, 3.9, z, 0, rot, 0), 10);
      // A greatsword held point-down before it.
      B.box(0.08, 2.4, 0.3, stone, place(x + Math.sin(rot) * 0.7, 1.5 + 1.2, z + Math.cos(rot) * 0.7, 0, rot, 0));
      B.box(0.7, 0.1, 0.12, stone, place(x + Math.sin(rot) * 0.7, 3.2, z + Math.cos(rot) * 0.7, 0, rot, 0));
      this.solids.push([x, z, 1.1]);
    };
    statue(-12.5, -2, Math.PI / 2, true);
    statue(12.5, 2, -Math.PI / 2, false);
    // The well.
    {
      const x = 11;
      const z = 11;
      B.lathe([[1.2, 0], [1.2, 0.9], [1.0, 0.9], [1.0, 0.1], [0.001, 0.1]], stone, place(x, 0, z), 18);
      for (const s of [-1, 1]) B.box(0.2, 2.6, 0.2, wood, place(x + s * 1.0, 1.3, z));
      B.box(2.4, 0.2, 0.2, wood, place(x, 2.5, z));
      B.cylinder(0.12, 0.12, 1.8, wood, place(x, 2.1, z, 0, 0, Math.PI / 2), 8);
      this.solids.push([x, z, 1.4]);
    }
    // A dead tree, crooked and bare.
    {
      const x = -12;
      const z = 10;
      const branch = (p0, dir, len, r, depth) => {
        const pts = [p0.clone()];
        const d = dir.clone();
        for (let i = 1; i <= 5; i++) {
          d.add(new THREE.Vector3((rnd() - 0.5) * 0.35, (rnd() - 0.4) * 0.2, (rnd() - 0.5) * 0.35)).normalize();
          pts.push(pts[i - 1].clone().addScaledVector(d, len / 5));
        }
        const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, r, 6, false);
        B.add(g, bark, null, {});
        g.dispose();
        if (depth > 0) {
          for (let k = 0; k < 2 + (depth > 1 ? 1 : 0); k++) {
            const at = pts[2 + Math.floor(rnd() * 3)];
            const nd = d.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.5, rnd() * 0.6, (rnd() - 0.5) * 1.5)).normalize();
            branch(at, nd, len * 0.6, r * 0.55, depth - 1);
          }
        }
      };
      branch(new THREE.Vector3(x, -0.2, z), new THREE.Vector3(0.1, 1, 0.05).normalize(), 5.5, 0.32, 3);
      this.solids.push([x, z, 0.6]);
    }
    // Banner poles with torn banners.
    this.banners = [];
    for (const [x, z, hex] of [[-5, -14, '#5a1510'], [5, -14, '#5a1510'], [-15, 5, '#1c2a44'], [15, -5, '#1c2a44']]) {
      B.cylinder(0.08, 0.1, 7, wood, place(x, 3.5, z), 8);
      B.cylinder(0.05, 0.05, 1.8, wood, place(x + 0.9, 6.8, z, 0, 0, Math.PI / 2), 6);
      const g = new THREE.PlaneGeometry(1.7, 3.8, 8, 12);
      B.add(g, cloth(hex), null, { matrix: place(x + 0.9, 6.8 - 1.9, z, 0, Math.PI / 2 * (x > 0 ? -1 : 1) * 0 , 0), uvFn: (p, u, v) => [u * 1.7, (1 - v) * 3.8] });
      g.dispose();
      this.solids.push([x, z, 0.3]);
    }
    // Fallen masonry across the courtyard.
    for (let k = 0; k < 46; k++) {
      const a = rnd() * Math.PI * 2;
      const s = 0.2 + rnd() * rnd() * 0.75;
      // Pebbles may lie where he fights; anything he would trip over lies beyond the edge.
      const r = s > 0.34 ? FLOOR_R + 0.9 + rnd() * 2.6 : 6 + rnd() * 13;
      B.rock(s, rnd() < 0.5 ? stone : stoneDark, place(Math.sin(a) * r, s * 0.35, Math.cos(a) * r, rnd() * 0.6, rnd() * 6, rnd() * 0.6, 1.5, 0.85, 1.05), k * 0.77, 1);
    }

    this.arenaMat = this.makeMaterial();
    this.group.add(B.mesh(this.arenaMat));

    // --- The storm sky and the rain -----------------------------------------------------
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.shared.uTime, uMoon: { value: MOON.clone() }, uFlash: { value: this.flash } },
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 20;
    this.group.add(this.sky);
    const N = 4200;
    const seeds = new Float32Array(N * 2 * 3);
    const ends = new Float32Array(N * 2);
    const r = mulberry32(5);
    for (let i = 0; i < N; i++) {
      const sx = r();
      const sy = r();
      const sz = r();
      seeds.set([sx, sy, sz, sx, sy, sz], i * 6);
      ends[i * 2] = 0;
      ends[i * 2 + 1] = 1;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    rg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    rg.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    this.rainMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.shared.uTime, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(3, 1) }, uColor: { value: new THREE.Color(0.55, 0.6, 0.75) }, uFlashLight: this.shared.uFlashLight },
      vertexShader: rainVert,
      fragmentShader: rainFrag,
      ...alphaBlend,
    });
    this.rain = new THREE.LineSegments(rg, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 29;
    this.group.add(this.rain);
  }

  enter(restart = false) {
    if (!restart) this.boss.startIntro();
    this.flash.w = 0;
    this.pendingThunder.length = 0;
    this.strikeT = 2.5;
  }

  introEvents(t, hud) {
    if (t > 0.6 && !this.saidTitle) {
      this.saidTitle = true;
      hud.card('The Ruined Bastion', 'Someone still holds these walls', 3.6);
    }
    if (t < 0.1) this.saidTitle = false;
    if (t > 2.9 && !this.introBolt) {
      this.introBolt = true;
      this.lightning(null, 1.4);
    }
    if (t < 0.1) this.introBolt = false;
  }

  update(dt, time) {
    const fx = this.fx;
    const rnd = this.rand;
    const cam = this.g.rig.camera.position;
    this.sky.position.copy(cam);
    this.rainMat.uniforms.uCam.value.copy(cam);
    const w = this.g.wind;
    this.rainMat.uniforms.uWind.value.set(w.dir.x * (2 + w.strength * 3), w.dir.y * (2 + w.strength * 3));
    this.lightDir.copy(MOON);
    this.shared.uSunDisc.value.copy(MOON);
    this.flash.w = Math.max(0, this.flash.w - dt * 3.5);
    // Distant lightning now and then; closer, more often, as the fight goes on.
    this.strikeT -= dt;
    if (this.strikeT <= 0) {
      this.strikeT = (this.boss && this.boss.phase === 2 ? 2.5 : 4.5) + rnd() * 6;
      this.lightning(null, 0.8 + rnd() * 0.6);
    }
    for (let i = this.pendingThunder.length - 1; i >= 0; i--) {
      const th = this.pendingThunder[i];
      th.t -= dt;
      if (th.t <= 0) {
        this.g.audio?.play('thunder');
        this.pendingThunder.splice(i, 1);
      }
    }
    // Braziers: guttering flames, sparks torn off in the wind; two light the yard.
    const L = this.lights;
    this.braziers.forEach((b, k) => {
      if (rnd() < dt * 26) this.fire(b.x, b.y, b.z, 0.9);
      if (rnd() < dt * 6) fx.add.emit(b.x, b.y + 0.6, b.z, { vel: [w.dir.x * 2 + (rnd() - 0.5), 1.5, w.dir.y * 2 + (rnd() - 0.5)], life: 1.6, size: [0.04, 0.02], color: [4, 1.5, 0.3, 1], color1: [1, 0.2, 0.02, 0], drag: 0.3, kind: PK.ember });
    });
    // Torches: smaller flames leaning with the wind.
    for (const t of this.torches) {
      if (rnd() < dt * 12) this.fire(t.x, t.y - 0.05, t.z, 0.45);
    }
    const P = this.g.player.pos;
    let best = [0, 1];
    const d = this.braziers.map((b) => b.distanceToSquared(P));
    best = d.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 2);
    best.forEach((i, s) => {
      const b = this.braziers[i];
      const f = 0.8 + 0.2 * Math.sin(time * 11 + i) * Math.sin(time * 6.3 + i * 2);
      L.set(1 + s, b.x, b.y + 0.4, b.z, 11, 3.6 * f, 1.5 * f, 0.4 * f);
    });
    // Rain spattering on the stones about us.
    const n = Math.round(dt * 160);
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 12;
      fx.add.emit(cam.x + Math.sin(a) * r, 0.03, cam.z + Math.cos(a) * r, { vel: [(rnd() - 0.5) * 0.8, 1.2 + rnd(), (rnd() - 0.5) * 0.8], life: 0.22, size: [0.035, 0.02], color: [0.5, 0.55, 0.7, 0.8], color1: [0.3, 0.33, 0.4, 0], gravity: 9.8, drag: 0.2, kind: PK.soft });
    }
  }

  onPhase2() {
    this.lightning(null, 2);
  }
}
