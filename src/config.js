// Physics runs in Unreal units (uu), the units Rocket League uses (1 uu ≈ 1 cm).
// The renderer works in meters, so every position is multiplied by S before drawing.
export const S = 0.01;

export const PHYSICS_HZ = 120;
export const DT = 1 / PHYSICS_HZ;
// Live values: mutators change them for a match, and every module that imports them follows.
export let GRAVITY = 650;
export let BALL_R = 93; // collision radius of the ball in play

// Match rules that mutators and game modes can change.
export const RULES = { puck: false, ballMax: 6000, bounce: 0.6, boost: 'default', boostPower: 1, demolish: 'default', respawn: 3, speed: 1, hoops: false };

export const MUTATORS = {
  boost: { label: 'Boost amount', options: [['default', 'Default'], ['unlimited', 'Unlimited'], ['fast', 'Recharge fast'], ['slow', 'Recharge slow'], ['none', 'No boost']] },
  boostPower: { label: 'Boost strength', options: [[1, '1x'], [1.5, '1.5x'], [2, '2x'], [10, '10x']] },
  gravity: { label: 'Gravity', options: [[1, 'Default'], [0.5, 'Low'], [1.7, 'High'], [2.6, 'Super high']] },
  ballSpeed: { label: 'Ball max speed', options: [[6000, 'Default'], [3200, 'Slow'], [9000, 'Fast'], [13000, 'Super fast']] },
  ballSize: { label: 'Ball size', options: [[1, 'Default'], [0.6, 'Small'], [1.4, 'Large'], [1.9, 'Gigantic']] },
  bounce: { label: 'Ball bounciness', options: [[0.6, 'Default'], [0.25, 'Low'], [0.82, 'High'], [0.97, 'Super high']] },
  speed: { label: 'Game speed', options: [[1, 'Default'], [0.7, 'Slo-mo'], [1.3, 'Time warp']] },
  demolish: { label: 'Demolish', options: [['default', 'Default'], ['contact', 'On any contact'], ['off', 'Disabled']] },
  respawn: { label: 'Respawn time', options: [[3, '3 seconds'], [2, '2 seconds'], [1, '1 second']] },
};
export const DEFAULT_MUTATORS = Object.fromEntries(Object.entries(MUTATORS).map(([k, m]) => [k, m.options[0][0]]));

// Settings saved by an older version may hold values that no longer exist.
export function cleanMutators(m) {
  const out = { ...DEFAULT_MUTATORS };
  for (const k of Object.keys(MUTATORS)) if (m && MUTATORS[k].options.some(([v]) => v === m[k])) out[k] = m[k];
  return out;
}

export function setRules(mutators = {}, gameMode = 'soccar', map = 'stadium') {
  const m = cleanMutators(mutators);
  GRAVITY = 650 * m.gravity;
  RULES.puck = gameMode === 'snowday';
  BALL_R = RULES.puck ? BALL.puckR : BALL.radius * m.ballSize;
  // hoops need a ball you can lift; the other modes keep their goals on the court
  RULES.hoops = gameMode === 'hoops' || (map === 'hoops' && (gameMode === 'soccar' || gameMode === 'rumble'));
  RULES.ballMax = m.ballSpeed;
  RULES.bounce = m.bounce;
  RULES.boost = m.boost;
  RULES.boostPower = m.boostPower;
  RULES.demolish = m.demolish;
  RULES.respawn = m.respawn;
  RULES.speed = m.speed;
}

// Standard soccar arena. Y is up, goals sit on the ±Z ends, blue defends -Z.
export const ARENA = {
  halfX: 4096,
  halfZ: 5120,
  height: 2044,
  chamfer: 1150, // size of the 45° corner walls
  cornerR: 400, // rounding where the corner walls meet the side walls
  rampR: 280, // curved transition between the floor/ceiling and the walls
  goalHalfW: 893,
  goalH: 642,
  goalDepth: 880,
};

export const BALL = {
  radius: 93,
  mass: 30,
  maxSpeed: 6000,
  maxSpin: 6,
  drag: 0.0305,
  restitution: 0.6,
  friction: 0.285,
  // Snow Day puck: radius and half thickness
  puckR: 112,
  puckH: 38,
};

export const CAR = {
  mass: 180,
  restHeight: 17,
  // much bigger than Rocket League's Octane, to match the size the cars are drawn
  hitboxHalf: { x: 46, y: 26, z: 94 },
  hitboxOffset: { x: 0, y: 29, z: 17 },
  drawScale: 1.5,
  wheels: [
    { x: 33, z: 68, r: 12.5, front: true },
    { x: -33, z: 68, r: 12.5, front: true },
    { x: 33, z: -48, r: 15, front: false },
    { x: -33, z: -48, r: 15, front: false },
  ],
  maxSpeed: 2300,
  maxDriveSpeed: 1410,
  supersonic: 2200,
  boostAccelGround: 991.67,
  boostAccelAir: 1058.33,
  boostUsePerSec: 33.3,
  airThrottleAccel: 66.67,
  jumpImpulse: 291.67,
  jumpHoldAccel: 1458.33,
  jumpHoldTime: 0.2,
  doubleJumpWindow: 1.25,
  dodgeImpulse: 500,
  dodgeTime: 0.65,
  stickyAccel: 325,
  maxAngVel: 5.5,
  // air control (rad/s^2) and damping, after Rocket League
  airRoll: 38.35,
  airPitch: 12.46,
  airYaw: 9.11,
  dampRoll: 4.79,
  dampPitch: 2.88,
  dampYaw: 1.92,
  // how hard a flip spins the car up (rad/s^2)
  flipPitch: 224,
  flipRoll: 260,
};

export const BOOST_START = 33;

// Chase camera: how far behind and above the car (uu)
export const CAMERAS = { close: { label: 'Close', dist: 272, height: 106 }, normal: { label: 'Normal', dist: 312, height: 122 }, far: { label: 'Far (Rocket League)', dist: 400, height: 146 } };

// Rocket League soccar boost pad layout ([x, z]).
export const BIG_PADS = [
  [-3584, 0], [3584, 0],
  [-3072, -4096], [3072, -4096],
  [-3072, 4096], [3072, 4096],
];
export const SMALL_PADS = [
  [0, -4240], [-1792, -4184], [1792, -4184], [-940, -3308], [940, -3308],
  [0, -2816], [-3584, -2484], [3584, -2484], [-1788, -2300], [1788, -2300],
  [-2048, -1036], [0, -1024], [2048, -1036], [-1024, 0], [1024, 0],
  [-2048, 1036], [0, 1024], [2048, 1036], [-1788, 2300], [1788, 2300],
  [-3584, 2484], [3584, 2484], [0, 2816], [-940, 3310], [940, 3308],
  [-1792, 4184], [1792, 4184], [0, 4240],
];

// Kickoff spawns for the blue team ([x, z, yaw]); orange uses the mirrored spot.
// yaw 0 faces +Z (toward the orange goal).
export const KICKOFF_SPOTS = [
  [-2048, -2560, Math.PI / 4],
  [2048, -2560, -Math.PI / 4],
  [-256, -3840, 0],
  [256, -3840, 0],
  [0, -4608, 0],
];
export const RESPAWN_SPOTS = [
  [-2304, -4608, 0],
  [-2688, -4608, 0],
  [2304, -4608, 0],
  [2688, -4608, 0],
];

export const TEAM_COLORS = {
  0: { main: 0x0f6bff, light: 0x5fb4ff, dark: 0x0a3a9a, css: '#2f7bff', flame: [0.55, 0.85, 1.0], flameEnd: [0.1, 0.3, 1.0] },
  1: { main: 0xff6a12, light: 0xffb060, dark: 0x8a2a00, css: '#ff7a1a', flame: [1.0, 0.85, 0.45], flameEnd: [1.0, 0.28, 0.04] },
};

// the realistic Octane's twin boost exhausts, either side of the centre line (uu)
export const EXHAUST_X = [-8.5, 8.5];
