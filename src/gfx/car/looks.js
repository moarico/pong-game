// What a car can wear. Everything here is free to pick in the Garage.
import { DECALS, DECAL_KEYS } from './decals.js';

export const BODIES = {
  skyline: { label: 'Nissan Skyline GT-R R34', by: 'Lexyc16', blurb: '1999, the tuner legend' },
  porsche: { label: 'Porsche 911 Turbo', by: 'Lexyc16', blurb: '1975, whale tail and all' },
  revuelto: { label: 'Lamborghini Revuelto', by: 'ALIEEEN', blurb: '2023, V12 hybrid' },
  corvette: { label: 'Corvette C8 Stingray', by: 'Hari Prasath R', blurb: '2019, mid-engined' },
  mustang: { label: 'Ford Mustang GT500', by: 'Jiaxing', blurb: '2020, supercharged V8' },
  m3: { label: 'BMW M3 E30', by: 'Martin Trafas', blurb: '1986, touring car hero' },
  r8: { label: 'Audi R8', by: 'wallon', blurb: 'V10 with a wide kit' },
  challenger: { label: 'Dodge Challenger SRT', by: 'SDC PERFORMANCE', blurb: 'American muscle' },
  rx7: { label: 'Mazda RX-7 FD', by: 'Lexyc16', blurb: '1992, rotary lightweight' },
};
export const BODY_KEYS = Object.keys(BODIES);
export const WHEELS = {
  stock: { label: 'Original', blurb: 'The wheels this car really has' },
  apex: { label: 'Apex', blurb: 'Five split spokes' },
  turbine: { label: 'Turbine', blurb: 'Curved blades' },
  mesh: { label: 'Lattice', blurb: 'Fine cross-spoke' },
  star: { label: 'Nova', blurb: 'Six-point star' },
  trail: { label: 'Trail', blurb: 'Beadlock off-roader' },
  disc: { label: 'Aero', blurb: 'Solid disc covers' },
};
export const WHEEL_KEYS = Object.keys(WHEELS);

export const FINISHES = [
  { key: 'gloss', label: 'Gloss' }, { key: 'metallic', label: 'Metallic' }, { key: 'matte', label: 'Matte' }, { key: 'pearl', label: 'Pearl' },
  { key: 'chrome', label: 'Chrome' }, { key: 'carbon', label: 'Carbon' }, { key: 'liquid', label: 'Liquid' },
];

// main colour: eight shades per team, so sides are always easy to tell apart
export const PAINTS = [
  ['Classic', 0x0f5af0, 0xf25a08], ['Bright', 0x1187ff, 0xff8a12], ['Deep', 0x08248f, 0xb93206], ['Electric', 0x0fb0f5, 0xffb01c],
  ['Violet / Red', 0x4a2ae8, 0xe32a12], ['Teal / Gold', 0x049aa8, 0xe8a008], ['Midnight / Rust', 0x0a1a52, 0x7c2408], ['Ice / Peach', 0x79c4ff, 0xffa877],
];
export const ACCENTS = [
  ['White', 0xf2f4f8], ['Black', 0x08090c], ['Silver', 0x8f98a6], ['Red', 0xd3121c], ['Pink', 0xff3fa4], ['Purple', 0x7a22e0], ['Blue', 0x1257f0], ['Cyan', 0x10cfe8],
  ['Teal', 0x06a88a], ['Green', 0x14b83a], ['Lime', 0x9be80f], ['Yellow', 0xffd60a], ['Gold', 0xd99a1c], ['Orange', 0xff6a0a], ['Brown', 0x5c2f12], ['Navy', 0x0a1740],
];
export const BOOSTS = {
  flame: { label: 'Afterburner', blurb: 'Hot jet flame', core: [1.0, 0.85, 0.55], mid: [1.0, 0.36, 0.05], end: [0.7, 0.07, 0.01], style: 0 },
  team: { label: 'Team Jet', blurb: 'Flame in your team colour', core: null, style: 0 },
  ion: { label: 'Ion', blurb: 'Electric blue shock diamonds', core: [0.8, 0.95, 1.0], mid: [0.15, 0.55, 1.0], end: [0.12, 0.1, 1.0], style: 1 },
  toxic: { label: 'Toxic', blurb: 'Green chemical burn', core: [0.95, 1.0, 0.6], mid: [0.35, 1.0, 0.05], end: [0.02, 0.5, 0.08], style: 0 },
  nova: { label: 'Stardust', blurb: 'Pink sparks and stars', core: [1.0, 0.85, 1.0], mid: [1.0, 0.25, 0.8], end: [0.4, 0.05, 0.9], style: 2 },
  spectrum: { label: 'Spectrum', blurb: 'Rainbow ribbon', core: [1, 1, 1], mid: [1, 1, 1], end: [1, 1, 1], style: 3 },
  gold: { label: 'Gold Rush', blurb: 'Showers of gold', core: [1.0, 0.95, 0.7], mid: [1.0, 0.7, 0.12], end: [0.8, 0.3, 0.02], style: 2 },
  frost: { label: 'Frostbite', blurb: 'Icy vapour', core: [1.0, 1.0, 1.0], mid: [0.55, 0.88, 1.0], end: [0.2, 0.5, 0.8], style: 4 },
};
export const BOOST_KEYS = Object.keys(BOOSTS);
export const EXPLOSIONS = {
  supernova: { label: 'Supernova', blurb: 'Shock wave and embers' },
  fireworks: { label: 'Fireworks', blurb: 'Rockets over the goal' },
  vortex: { label: 'Singularity', blurb: 'Collapses, then bursts' },
  glacier: { label: 'Glacier', blurb: 'Shards of ice' },
  lightning: { label: 'Thunderstrike', blurb: 'Bolts from the sky' },
};
export const EXPLOSION_KEYS = Object.keys(EXPLOSIONS);
export const TOPPERS = {
  none: { label: 'None' }, crown: { label: 'Crown' }, tophat: { label: 'Top Hat' }, halo: { label: 'Halo' }, cone: { label: 'Traffic Cone' }, fin: { label: 'Shark Fin' }, party: { label: 'Party Hat' },
};
export const TOPPER_KEYS = Object.keys(TOPPERS);
export { DECALS, DECAL_KEYS };

export const DEFAULT_LOOK = { body: 'skyline', decal: 'none', finish: 1, paint: 0, accent: 0, wheel: 'stock', wheelTint: 0, boost: 'team', explosion: 'supernova', topper: 'none' };

export function cleanLook(l) {
  const d = { ...DEFAULT_LOOK, ...(l || {}) };
  if (!BODIES[d.body]) d.body = 'skyline';
  if (!DECALS[d.decal]) d.decal = 'none';
  if (!WHEELS[d.wheel]) d.wheel = 'stock';
  if (!BOOSTS[d.boost]) d.boost = 'team';
  if (!EXPLOSIONS[d.explosion]) d.explosion = 'supernova';
  if (!TOPPERS[d.topper]) d.topper = 'none';
  d.finish = FINISHES[d.finish] ? d.finish : 1;
  d.paint = PAINTS[d.paint] ? d.paint : 0;
  d.accent = ACCENTS[d.accent] ? d.accent : 0;
  d.wheelTint = d.wheelTint ? 1 : 0;
  return d;
}

const pick = (a, r) => a[Math.floor(r() * a.length)];
export function randomLook(r = Math.random) {
  return {
    body: pick(BODY_KEYS, r), decal: r() < 0.6 ? 'none' : pick(DECAL_KEYS, r), finish: pick([0, 0, 1, 1, 1, 2, 3], r), paint: pick([0, 0, 1, 2, 3, 4, 5], r), accent: Math.floor(r() * ACCENTS.length),
    wheel: r() < 0.8 ? 'stock' : pick(WHEEL_KEYS, r), wheelTint: r() < 0.3 ? 1 : 0, boost: pick(['team', 'team', 'flame', ...BOOST_KEYS], r), explosion: pick(EXPLOSION_KEYS, r), topper: r() < 0.08 ? pick(TOPPER_KEYS, r) : 'none',
  };
}
