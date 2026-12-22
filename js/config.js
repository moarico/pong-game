// Every tuning number for the game lives here. Distances are metres, times seconds, speeds m/s.
export const GAME_TITLE = 'STORMDROP';
export const TILE = 5; // building grid: every wall is 5 m wide and 3.8 m tall
export const LVL = 3.8;
export const MAP = { size: 704, step: 1.375, half: 352, sea: 0, bus: 150, busSpeed: 34, run: 560, doors: 262, last: 290, view: 640 };

export const PLAYER = {
  height: 1.8, crouch: 1.25, radius: 0.36, eye: 1.62, crouchEye: 1.05, step: 0.62,
  run: 5.6, sprint: 7.7, crouchSpeed: 3.0, aimMul: 0.62, swim: 3.8, jump: 1.45, gravity: 21,
  fallDown: 46, fallSide: 21, diveDown: 62, glideDown: 6.2, glideSide: 14.5, autoGlide: 62,
  hp: 100, shield: 100, hurtSpeed: 20.5, hurtPer: 4.2,
};
export const CAMERA = { right: 0.72, up: 0.34, back: 3.3, fov: 80, aimFov: 58, aimBack: 1.9, aimRight: 0.62 };

export const STORM = [
  { wait: 80, shrink: 60, dps: 1, r: 175 }, { wait: 65, shrink: 50, dps: 1, r: 112 }, { wait: 50, shrink: 45, dps: 2, r: 70 },
  { wait: 45, shrink: 40, dps: 5, r: 42 }, { wait: 35, shrink: 35, dps: 8, r: 22 }, { wait: 25, shrink: 30, dps: 10, r: 10 }, { wait: 15, shrink: 25, dps: 10, r: 0 },
];
export const STORM_START = 390;

export const MATS = ['wood', 'stone', 'metal'];
export const BUILD = { cost: 10, cap: 999, hp: { wood: 150, stone: 300, metal: 450 }, time: { wood: 1.6, stone: 3.2, metal: 4.8 }, start: 0.35, reach: 8 };
export const PICK = { rate: 1.55, player: 20, build: 50, reach: 2.7, crit: 2 };

export const HEALS = {
  bandage: { name: 'Bandages', hp: 15, time: 3, cap: 75, stack: 15, give: 5, rarity: 0 },
  medkit: { name: 'Med Kit', hp: 100, time: 8, cap: 100, stack: 3, give: 1, rarity: 1 },
  mini: { name: 'Mini Shield', shield: 25, time: 2, cap: 50, stack: 6, give: 3, rarity: 1 },
  big: { name: 'Shield Jug', shield: 50, time: 4, cap: 100, stack: 3, give: 1, rarity: 2 },
};
export const AMMO = {
  light: { name: 'Light Bullets', cap: 400, give: 36 }, medium: { name: 'Medium Bullets', cap: 400, give: 30 }, heavy: { name: 'Heavy Bullets', cap: 60, give: 8 },
  shells: { name: 'Shells', cap: 90, give: 10 }, rockets: { name: 'Rockets', cap: 12, give: 2 },
};
export const RARITY = [
  { name: 'Common', color: '#9aa3ad' }, { name: 'Uncommon', color: '#54c43c' }, { name: 'Rare', color: '#2f9bff' }, { name: 'Epic', color: '#b659ff' }, { name: 'Legendary', color: '#ff9d2e' }, { name: 'Mythic', color: '#ff4a55' },
];
// Weapon bodies by rarity: [main, second, metallic?]. Epic and legendary also use a different, bulkier model.
export const FINISH = [ // c: colour of the finish, k: cover (up to 1 is a camouflage pattern, above 1 is a full plating)
  { c: '#9aa3ad', k: 0 }, { c: '#4fae3a', k: 0.5 }, { c: '#2a86f0', k: 0.62 }, { c: '#9a45ff', k: 0.6 }, { c: '#ffb21f', k: 0.85 }, { c: '#ff2f3f', k: 0.9 },
];
export const TIER_DAMAGE = 0.055; // each rarity step hits this much harder
export const BOT_DAMAGE = [0.45, 0.62, 0.85];

// falloff: [full damage to, lowest at, lowest multiplier]; kick: [up, sideways] degrees
export const WEAPONS = {
  ar: { name: 'KR-4 Rifle', model: 'ar', dmg: 30, head: 1.5, rate: 5.5, mag: 30, reload: 2.1, ammo: 'medium', range: 420, falloff: [75, 230, 0.72], hip: 1.35, aim: 0.22, bloom: 0.2, bloomMax: 1.5, move: 0.7, build: 30, tiers: [0, 4], kick: [0.4, 0.13], aimTime: 0.16, auto: true, snd: 'ar', zoom: 1.5 },
  shotgun: { name: 'Mastiff Pump', model: 'shotgun', dmg: 86, head: 1.55, pellets: 10, rate: 0.95, mag: 5, reload: 0.58, shell: true, ammo: 'shells', range: 70, falloff: [9, 34, 0.2], hip: 3.6, aim: 2.8, bloom: 0, bloomMax: 0, move: 0.3, build: 60, tiers: [0, 4], kick: [2.2, 0.4], aimTime: 0.16, snd: 'shotgun', zoom: 1.2 },
  smg: { name: 'Vespa SMG', model: 'smg', dmg: 17, head: 1.5, rate: 11, mag: 32, reload: 1.8, ammo: 'light', range: 200, falloff: [26, 90, 0.6], hip: 1.8, aim: 0.75, bloom: 0.1, bloomMax: 1.4, move: 0.5, build: 18, tiers: [0, 4], kick: [0.27, 0.17], aimTime: 0.12, auto: true, snd: 'smg', zoom: 1.3 },
  pistol: { name: 'X9 Pistol', model: 'pistol', dmg: 26, head: 1.7, rate: 6.2, mag: 16, reload: 1.3, ammo: 'light', range: 240, falloff: [38, 130, 0.65], hip: 1.1, aim: 0.35, bloom: 0.26, bloomMax: 1.6, move: 0.5, build: 25, tiers: [0, 4], kick: [0.6, 0.16], aimTime: 0.1, snd: 'pistol', zoom: 1.35 },
  sniper: { name: 'Kodiak Sniper', model: 'sniper', dmg: 105, head: 2.4, rate: 0.7, mag: 1, reload: 2.4, ammo: 'heavy', range: 900, speed: 480, drop: 7, hip: 3.5, aim: 0, bloom: 0, bloomMax: 0, move: 1.2, build: 105, tiers: [2, 4], kick: [2.8, 0.4], aimTime: 0.22, scope: true, snd: 'sniper', zoom: 4 },
  rocket: { name: 'Boomer Launcher', model: 'rocket', dmg: 110, head: 1, rate: 0.75, mag: 1, reload: 2.6, ammo: 'rockets', range: 500, speed: 62, drop: 0, splash: 4.8, hip: 0.8, aim: 0.2, bloom: 0, bloomMax: 0, move: 0.4, build: 350, tiers: [3, 4], kick: [3, 0.4], aimTime: 0.2, snd: 'rocket', zoom: 1.35 },
  lmg: { name: 'Brute LMG', model: 'lmg', dmg: 26, head: 1.5, rate: 8, mag: 80, reload: 3.8, ammo: 'medium', range: 380, falloff: [65, 200, 0.7], hip: 1.9, aim: 0.45, bloom: 0.12, bloomMax: 1.6, move: 0.9, build: 30, tiers: [1, 4], kick: [0.38, 0.22], aimTime: 0.22, auto: true, snd: 'lmg', zoom: 1.45 },
};
export const SPAWN = { ar: 28, shotgun: 25, smg: 20, pistol: 12, lmg: 5, sniper: 7, rocket: 3 };
export const ODDS = { floor: [44, 32, 17, 6, 1], chest: [16, 32, 32, 15, 5], supply: [0, 0, 0, 55, 45] };

export const CAR = { max: 28, boost: 43, reverse: 10, accel: 14, boostAccel: 30, boostTime: 3.4, brake: 28, turn: 2.0, hp: 800, gravity: 15 };

export const OUTFITS = [
  { id: 'engineer', name: 'Fuse', rarity: 1 }, { id: 'specops', name: 'Shade', rarity: 1 }, { id: 'astro', name: 'Orbit', rarity: 2 }, { id: 'robot', name: 'Glitch', rarity: 2 },
  { id: 'fknight', name: 'Rosethorn', rarity: 3 }, { id: 'cyborg', name: 'Arclight', rarity: 3 }, { id: 'sknight', name: 'Iron Vow', rarity: 4 }, { id: 'cyhunter', name: 'Stormwing', rarity: 4 },
  { id: 'bossrobot', name: 'Goldhide', rarity: 5, boss: true },
];
export const SKINS = OUTFITS.filter((o) => !o.boss); // what people can wear; always first in the list
// at: which place they guard. gun: the name of the mythic weapon they drop.
export const BOSSES = [
  { id: 'king', name: 'The Iron King', at: 'castle', outfit: 'sknight', scale: 1.28, hp: 350, shield: 350, w: 'shotgun', gun: "King's Verdict", off: [0, 12] },
  { id: 'gold', name: 'Goldhide', at: 'yard', outfit: 'bossrobot', scale: 1.36, hp: 450, shield: 300, w: 'lmg', gun: 'Scrapstorm' },
  { id: 'arc', name: 'Admiral Arc', at: 'harbor', outfit: 'cyborg', scale: 1.24, hp: 300, shield: 400, w: 'ar', gun: 'Tidebreaker' },
];
export const GLIDERS = [{ id: 0, name: 'Standard', a: '#2f7ff0', b: '#ffffff', rarity: 0 }, { id: 1, name: 'Sunset', a: '#ff7a2e', b: '#ffd04a', rarity: 1 }, { id: 2, name: 'Mint', a: '#1fc79a', b: '#0d3b52', rarity: 2 }, { id: 3, name: 'Royal', a: '#7a3df0', b: '#ffca3a', rarity: 4 }];
export const PICKS = [{ id: 0, name: 'Default', a: '#8b939c', b: '#4a515a', m: 1, rarity: 0 }, { id: 1, name: 'Coral', a: '#ff5a5f', b: '#ffe0d0', m: 1, rarity: 1 }, { id: 2, name: 'Deep Sea', a: '#18a0d8', b: '#0d2f52', m: 1, rarity: 2 }, { id: 3, name: 'Gilded', a: '#ffb22a', b: '#7a3df0', m: 2, rarity: 4 }];

export const NAMES = ['PixelViper', 'NovaKnight', 'GritGoose', 'LagSpike', 'ByteBandit', 'Quillfire', 'MossyMango', 'TurboTaco', 'SirLoot', 'ZapZebra', 'EchoFox', 'CrispyPanda', 'Wombatron', 'RiftRunner', 'SnackAttack', 'ChillPenguin', 'VoltVixen', 'Dunebug', 'MistyMoose', 'CobaltCrow', 'SprocketSam', 'HopScotch', 'Glimmerling', 'RustyRidge', 'TofuTitan', 'JollyJackal', 'KiloKoala', 'BlazeBadger', 'NimbusNed', 'OrbitOtter', 'PepperPike', 'WaffleWarden', 'IronIbis', 'LunarLynx', 'BananaBrigade', 'QuietQuokka', 'SaltyScone', 'TinyTyrant', 'VelvetVole', 'ToastGhost', 'GigaGecko', 'PlumPirate', 'AtomicAlpaca', 'DizzyDingo', 'FrostyFig', 'MangoMayhem', 'NoodleNinja', 'RocketRaccoon7', 'CactusJacket', 'BubbleBison', 'SwampSwan', 'TangoTurtle'];
export const TIPS = [
  'Shield soaks up damage before health does. Drink up before you pick a fight.', 'Gold chests hum and glow. Follow the sound when you walk into a house.', 'Everything breaks. If you cannot find the door, make one.',
  'Each piece costs 10 materials. Wood goes up fastest, metal lasts longest.', 'The storm ignores shields. Watch the timer and move early.', 'Aim to tighten your shots. Crouching helps too.',
  'Snipers have bullet drop. Aim a touch high at long range.', 'Hit the glowing spot while harvesting for double materials.', 'Pieces that lose their support fall. Shoot the bottom of a tower to drop it.',
  'Supply drops bring epic and legendary gear. Look for the balloon.', 'Purple and gold weapons are different models, not just new paint.', 'Press jump again under your parachute to cut it and drop faster.', 'Step on a glowing launch pad to be thrown back into the sky.', 'Jump off a tower and press jump again to open your parachute.',
];
