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
  { name: 'Common', color: '#9aa3ad' }, { name: 'Uncommon', color: '#54c43c' }, { name: 'Rare', color: '#2f9bff' }, { name: 'Epic', color: '#b659ff' }, { name: 'Legendary', color: '#ff9d2e' },
];
// Weapon bodies by rarity: [main, second, metallic?]. Epic and legendary also use a different, bulkier model.
export const FINISH = [ // c: colour of the finish, k: cover (up to 1 is a camouflage pattern, above 1 is a full plating)
  { c: '#9aa3ad', k: 0 }, { c: '#4fae3a', k: 0.5 }, { c: '#2a86f0', k: 0.62 }, { c: '#9a45ff', k: 0.6 }, { c: '#ffb21f', k: 0.85 },
];
export const TIER_DAMAGE = 0.055; // each rarity step hits this much harder
export const BOT_DAMAGE = [0.45, 0.62, 0.85];

// falloff: [full damage to, lowest at, lowest multiplier]; kick: [up, sideways] degrees
export const WEAPONS = {
  ar: { name: 'KR-4 Rifle', model: 'ar', dmg: 30, head: 1.5, rate: 5.5, mag: 30, reload: 2.2, ammo: 'medium', range: 280, falloff: [55, 170, 0.7], hip: 2.1, aim: 0.42, bloom: 0.38, bloomMax: 2.6, move: 1.0, build: 30, tiers: [0, 4], kick: [0.55, 0.22], aimTime: 0.16, auto: true, snd: 'ar', zoom: 1.25 },
  shotgun: { name: 'Mastiff Pump', model: 'shotgun', dmg: 84, head: 1.55, pellets: 10, rate: 0.95, mag: 5, reload: 0.62, shell: true, ammo: 'shells', range: 48, falloff: [6, 26, 0.18], hip: 4.4, aim: 3.5, bloom: 0, bloomMax: 0, move: 0.4, build: 60, tiers: [0, 4], kick: [2.6, 0.6], aimTime: 0.16, snd: 'shotgun', zoom: 1.12 },
  smg: { name: 'Vespa SMG', model: 'smg', dmg: 17, head: 1.5, rate: 11, mag: 32, reload: 1.9, ammo: 'light', range: 130, falloff: [18, 65, 0.6], hip: 2.6, aim: 1.3, bloom: 0.17, bloomMax: 2.2, move: 0.7, build: 18, tiers: [0, 4], kick: [0.36, 0.26], aimTime: 0.12, auto: true, snd: 'smg', zoom: 1.15 },
  pistol: { name: 'X9 Pistol', model: 'pistol', dmg: 25, head: 1.7, rate: 6.2, mag: 16, reload: 1.4, ammo: 'light', range: 150, falloff: [28, 95, 0.65], hip: 1.7, aim: 0.7, bloom: 0.45, bloomMax: 2.4, move: 0.7, build: 25, tiers: [0, 4], kick: [0.85, 0.24], aimTime: 0.1, snd: 'pistol', zoom: 1.15 },
  sniper: { name: 'Kodiak Sniper', model: 'sniper', dmg: 105, head: 2.4, rate: 0.7, mag: 1, reload: 2.6, ammo: 'heavy', range: 900, speed: 320, drop: 9, hip: 5, aim: 0, bloom: 0, bloomMax: 0, move: 1.4, build: 105, tiers: [2, 4], kick: [3.2, 0.6], aimTime: 0.24, scope: true, snd: 'sniper', zoom: 4 },
  rocket: { name: 'Boomer Launcher', model: 'rocket', dmg: 110, head: 1, rate: 0.75, mag: 1, reload: 2.8, ammo: 'rockets', range: 400, speed: 46, drop: 0, splash: 4.6, hip: 1, aim: 0.3, bloom: 0, bloomMax: 0, move: 0.6, build: 350, tiers: [3, 4], kick: [3.6, 0.5], aimTime: 0.2, snd: 'rocket', zoom: 1.2 },
  lmg: { name: 'Brute LMG', model: 'lmg', dmg: 26, head: 1.5, rate: 8, mag: 80, reload: 4, ammo: 'medium', range: 260, falloff: [45, 150, 0.7], hip: 2.8, aim: 0.8, bloom: 0.22, bloomMax: 2.6, move: 1.2, build: 30, tiers: [1, 4], kick: [0.5, 0.34], aimTime: 0.24, auto: true, snd: 'lmg', zoom: 1.2 },
};
export const SPAWN = { ar: 28, shotgun: 25, smg: 20, pistol: 12, lmg: 5, sniper: 7, rocket: 3 };
export const ODDS = { floor: [44, 32, 17, 6, 1], chest: [16, 32, 32, 15, 5], supply: [0, 0, 0, 55, 45] };

export const CAR = { max: 28, boost: 43, reverse: 10, accel: 14, boostAccel: 30, boostTime: 3.4, brake: 28, turn: 2.0, hp: 800, gravity: 15 };

export const OUTFITS = [
  { id: 'rookie', name: 'Rookie', rarity: 0 }, { id: 'track', name: 'Trackstar', rarity: 0 }, { id: 'scout', name: 'Trail Scout', rarity: 1 }, { id: 'ops', name: 'Night Ops', rarity: 2 }, { id: 'nova', name: 'Nova', rarity: 2 },
  { id: 'ranger', name: 'Greenwood', rarity: 2 }, { id: 'striker', name: 'Striker', rarity: 3 }, { id: 'huntress', name: 'Huntress', rarity: 3 }, { id: 'bolt', name: 'Bolt', rarity: 4 }, { id: 'hex', name: 'Hex', rarity: 4 },
];
export const GLIDERS = [{ id: 0, name: 'Standard', a: '#2f7ff0', b: '#ffffff', rarity: 0 }, { id: 1, name: 'Sunset', a: '#ff7a2e', b: '#ffd04a', rarity: 1 }, { id: 2, name: 'Mint', a: '#1fc79a', b: '#0d3b52', rarity: 2 }, { id: 3, name: 'Royal', a: '#7a3df0', b: '#ffca3a', rarity: 4 }];
export const PICKS = [{ id: 0, name: 'Default', a: '#8b939c', b: '#4a515a', m: 1, rarity: 0 }, { id: 1, name: 'Coral', a: '#ff5a5f', b: '#ffe0d0', m: 1, rarity: 1 }, { id: 2, name: 'Deep Sea', a: '#18a0d8', b: '#0d2f52', m: 1, rarity: 2 }, { id: 3, name: 'Gilded', a: '#ffb22a', b: '#7a3df0', m: 2, rarity: 4 }];

export const NAMES = ['PixelViper', 'NovaKnight', 'GritGoose', 'LagSpike', 'ByteBandit', 'Quillfire', 'MossyMango', 'TurboTaco', 'SirLoot', 'ZapZebra', 'EchoFox', 'CrispyPanda', 'Wombatron', 'RiftRunner', 'SnackAttack', 'ChillPenguin', 'VoltVixen', 'Dunebug', 'MistyMoose', 'CobaltCrow', 'SprocketSam', 'HopScotch', 'Glimmerling', 'RustyRidge', 'TofuTitan', 'JollyJackal', 'KiloKoala', 'BlazeBadger', 'NimbusNed', 'OrbitOtter', 'PepperPike', 'WaffleWarden', 'IronIbis', 'LunarLynx', 'BananaBrigade', 'QuietQuokka', 'SaltyScone', 'TinyTyrant', 'VelvetVole', 'ToastGhost', 'GigaGecko', 'PlumPirate', 'AtomicAlpaca', 'DizzyDingo', 'FrostyFig', 'MangoMayhem', 'NoodleNinja', 'RocketRaccoon7', 'CactusJacket', 'BubbleBison', 'SwampSwan', 'TangoTurtle'];
export const TIPS = [
  'Shield soaks up damage before health does. Drink up before you pick a fight.', 'Gold chests hum and glow. Follow the sound when you walk into a house.', 'Everything breaks. If you cannot find the door, make one.',
  'Each piece costs 10 materials. Wood goes up fastest, metal lasts longest.', 'The storm ignores shields. Watch the timer and move early.', 'Aim to tighten your shots. Crouching helps too.',
  'Snipers have bullet drop. Aim a touch high at long range.', 'Hit the glowing spot while harvesting for double materials.', 'Pieces that lose their support fall. Shoot the bottom of a tower to drop it.',
  'Supply drops bring epic and legendary gear. Look for the balloon.', 'Purple and gold weapons are different models, not just new paint.', 'Press jump again while gliding to fold the glider and drop faster.',
];
