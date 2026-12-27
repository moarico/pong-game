import * as THREE from 'three';
import { SUN_DIR, SUN_DISC, LIGHT, QUALITY, QUALITY_ORDER, SCALES, TRAIL_N } from './config.js';
import { Wind } from './wind.js';
import { Sky } from './sky.js';
import { Ground, Hills, terrainHeight } from './terrain.js';
import { Grass } from './grass.js';
import { Sea } from './sea.js';
import { Motes, Puffs } from './particles.js';
import { Character } from './character.js';
import { Player } from './player.js';
import { Input, isTouchDevice, firstPad } from './input.js';
import { CameraRig } from './camera.js';
import { Post } from './post.js';
import { CharacterShadow } from './shadow.js';
import { Trail } from './trail.js';
import { PlayerCombat } from './combat.js';
import { Director } from './enemies.js';
import { SwordTrail, Sparks, Blood, Glints } from './fx.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { Menu } from './menu.js';
import { groundHeight, clampCamera } from './ground.js';
import { StageManager } from './stage.js';
import { STAGES } from './stages/index.js';
import { bakeLand, makeGustTexture } from './landmaps.js';
import { Governor, GpuClock } from './governor.js';
import { makeSurfaces, makeMistNoise } from './surface.js';
import { SunMap } from './sunmap.js';
import { Mirror } from './mirror.js';
import { Mist } from './mist.js';
import { Mind } from './mind.js';
import { Oracle } from './oracle.js';
import { BattleScreen, Master } from './battlescreen.js';
import { MOODS, PLACES } from './battle.js';
import { Rain } from './rain.js';
import { Grove, LeafBurst } from './grove.js';

const canvas = document.getElementById('game');
const veil = document.getElementById('veil');
const hint = document.getElementById('hint');
const fpsEl = document.getElementById('fps');
const errorEl = document.getElementById('error');

function fail(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
  veil.classList.add('gone');
}

// Options come from the query string or, where that is unavailable, the #hash
// (e.g. #low, #medium, #high, #fps).
const opts = new URLSearchParams(location.search);
for (const part of location.hash.replace(/^#/, '').split(/[&,]/)) if (part) opts.set(part, '1');

function initialQuality() {
  for (const q of QUALITY_ORDER) if (opts.has(q) || opts.get('q') === q) return q;
  const small = Math.min(screen.width, screen.height) < 820;
  // Phones start light (the watchdog can still step down); tablets in between.
  if (isTouchDevice()) return small ? 'low' : 'medium';
  return small ? 'medium' : 'high';
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
} catch (err) {
  fail('This demo needs WebGL 2. Try a recent version of Chrome, Edge, Firefox or Safari.');
  throw err;
}
renderer.autoClear = false;
const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');

const shared = {
  uTime: { value: 0 },
  uSunDir: { value: SUN_DIR.clone() },
  uSunDisc: { value: SUN_DISC.clone() },
  uSunColor: { value: LIGHT.sun.clone() },
  uAmbSky: { value: LIGHT.ambSky.clone() },
  uAmbGround: { value: LIGHT.ambGround.clone() },
  uFogColor: { value: LIGHT.fog.clone() },
  uFogSunColor: { value: LIGHT.fogSun.clone() },
  uFogDensity: { value: LIGHT.fogDensity },
  uFogFalloff: { value: LIGHT.fogFalloff },
  uMist: { value: new THREE.Vector2(LIGHT.mist, LIGHT.mistFalloff) },
  uWindDir: { value: new THREE.Vector2(1, 0) },
  uWindStrength: { value: 0.5 },
  uWindScroll: { value: new THREE.Vector2() },
  uCamXZ: { value: new THREE.Vector2() },
  uCamFwdXZ: { value: new THREE.Vector2(0, -1) },
  uCullCos: { value: 0.3 },
  uTrail: { value: Array.from({ length: TRAIL_N }, () => new THREE.Vector4(0, 0, 0, 1)) },
  uImpact: { value: new THREE.Vector4(0, 0, 99, 0) },
  uShadowMap: { value: null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowParams: { value: new THREE.Vector4(2.8, 40, 0.2, 0) },
  // The hall's own shadows and the colour of its windows (see sunmap.js).
  uSunMap: { value: null },
  uSunTint: { value: null },
  uSunMat: { value: new THREE.Matrix4() },
  uSunMapP: { value: new THREE.Vector4(1, 1, 1, 0) },
  uShadowTaps: { value: new THREE.Vector2(6, 10) },
  uSunSoft: { value: new THREE.Vector2(0.03, 0.03) },
  // The world upside down, for whatever is wet (see mirror.js).
  uMirror: { value: null },
  uMirrorMat: { value: new THREE.Matrix4() },
  uMirrorP: { value: new THREE.Vector4() },
  uInMirror: { value: 0 }, // while it is being drawn: its size as a share of the frame
  uHero: { value: new THREE.Vector3() }, // indoors: soft light from the camera's side on whoever is alive
  uWade: { value: new THREE.Vector4() }, // caustic light on whoever stands by water: colour, its level
  // What every surface is made of (see surface.js), and the noise in the mist.
  uSurf: { value: null },
  uMistNoise: { value: makeMistNoise() },
  uArena: { value: 0 },
  uPtPos: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uPtCol: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uEnvSky: { value: new THREE.Vector3(0.3, 0.3, 0.35) },
  uEnvGround: { value: new THREE.Vector3(0.1, 0.08, 0.07) },
  uFlashLight: { value: 0 },
  uBackLight: { value: new THREE.Vector3() },
  // Baked land (see landmaps.js) and the gust texture the grass and cloth share.
  uLandNear: { value: null },
  uLandFar: { value: null },
  uLandGrass: { value: null },
  uLandOk: { value: 0 },
  uGustTex: { value: makeGustTexture() },
  // Centre (x, z) and reach of everything pressing the grass down.
  uTrailBound: { value: new THREE.Vector3(0, 0, 0) },
  // A hall's baked light (see lightvolume.js).
  uLvA: { value: null },
  uLvB: { value: null },
  uLvMin: { value: new THREE.Vector3() },
  uLvInv: { value: new THREE.Vector3(1, 1, 1) },
  uLvOn: { value: 0 },
};
// Everything the shaders need to know about the land, worked out once.
if (hdr) bakeLand(renderer, shared);

let qName = initialQuality();
let quality = QUALITY[qName];
makeSurfaces(renderer, shared, hdr, quality.sharp);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60000);
camera.layers.enable(1);

const wind = new Wind(shared);
wind.boost = 0.55; // the game opens on the title, in a stiff breeze
const sky = new Sky(shared);
const ground = new Ground(shared);
const hills = new Hills(shared);
const sea = new Sea(shared);
if (shared.uLandOk.value) sea.useMap(shared.uLandFar.value);
else if (hdr) sea.bake(renderer);
const grass = new Grass(shared);
const motes = new Motes(shared);
const puffs = new Puffs(shared);
const grove = new Grove(shared);
const samurai = new Character(shared, wind, 'samurai', { cape: true });
scene.add(sky.mesh, ground.mesh, sea.mesh, hills.group, grass.group, grove.group, motes.points, puffs.points);
samurai.addTo(scene);

// Combat effects.
const leafBurst = new LeafBurst(shared);
scene.add(leafBurst.mesh);
const trailP = new SwordTrail(0xfff0d8, { n: 64, life: 0.26, tail: 0xff2a0a });
trailP.setColor(0xffe2bc, 3.0);
const sparks = new Sparks();
const blood = new Blood(shared);
const glints = new Glints();
scene.add(trailP.mesh, sparks.mesh, blood.points, glints.points);

// On the title screen he stands on the brow of the hill looking out over the bay,
// just left of the sun.
const SUN_YAW = Math.atan2(SUN_DIR.x, SUN_DIR.z);
const deg = THREE.MathUtils.degToRad;
const TITLE_YAW = SUN_YAW + deg(3);
const player = new Player(0, 0, TITLE_YAW);
const input = new Input(canvas);
const rig = new CameraRig(camera, 0.0, -0.06);
const trail = new Trail(shared);
const shadow = new CharacterShadow(shared, quality.shadowSize);
const post = new Post(renderer);
post.ao = LIGHT.ao;
const sunMap = new SunMap(renderer, shared);
const mirror = new Mirror(renderer, shared);
const mist = new Mist(shared);
post.mist = mist;
mist.use(LIGHT.air);
const hud = new Hud();
const sound = new Sound();
const rain = new Rain(shared, [5, 5.4, 6]); // (the open hilltop is far brighter than the Bastion)
rain.lines.visible = false;
scene.add(rain.lines);
// What the foes learn about him is kept on this device only.
let store = null;
try {
  store = window.localStorage;
} catch {
  // No storage here: they start afresh each visit.
}
const mind = new Mind({ store });
const oracle = new Oracle();

// Game time: runs slower for slow-motion moments and all but stops for the
// split second a blow lands (hit-stop).
const world = {
  time: 0,
  scale: 1,
  stop: 0,
  slow: 0,
  slowFor: 1,
  slowScale: 1,
  hitstop(d) {
    this.stop = Math.max(this.stop, d);
  },
  slowmo(d, s) {
    this.slow = Math.max(this.slow, d);
    this.slowFor = Math.max(this.slow, 0.01);
    this.slowScale = Math.min(this.slow > 0 ? this.slowScale : 1, s);
  },
  advance(dt) {
    let k = 1;
    if (this.slow > 0) {
      this.slow -= dt;
      // Ease back to full speed over the last third.
      const x = Math.min(1, Math.max(0, this.slow / (this.slowFor * 0.35)));
      k = this.slowScale + (1 - this.slowScale) * (1 - x);
      if (this.slow <= 0) this.slowScale = 1;
    }
    if (this.stop > 0) {
      this.stop -= dt;
      k = Math.min(k, 0.03);
    }
    this.scale = k;
    const g = dt * k;
    this.time += g;
    return g;
  },
};

const fx = {
  trailP,
  sparks,
  blood,
  glints,
  puffs,
  groundImpact(x, z, s) {
    puffs.burst(x, groundHeight(x, z), z, Math.min(1, s));
    if (!stages.current) trail.ring(x, z, Math.min(1, 0.5 + s * 0.5));
    else stages.current.onImpact?.(x, z, s);
  },
};

const game = {
  sunMap, mirror, mist, mind,
  foes: () => encounter().enemies,
  shared, wind, player, char: samurai, input, fx, world, rig, audio: sound, hud,
  combat: null,
  playerTargets: [],
  onWave(n, list, script) {
    sound.play('wave');
    mind.fight.waves = n;
    if (script) {
      if (battle.waves.length > 1) hud.show(`Wave ${n} of ${battle.waves.length}`, '');
      if (script.line) speak(script.by, script.line, 1.6);
      return;
    }
    const news = mind.insight();
    const heavy = list.includes('brute');
    const names = ['', 'Bandits in the grass', 'More of them', 'A heavy among them', 'They keep coming', 'Hold the field'];
    hud.show(`Wave ${n}`, news || (heavy ? 'An armoured heavy comes: dodge the red glint' : names[Math.min(n, names.length - 1)] || 'Hold the field'), news ? 5 : 3.2);
  },
  onBattleWon() {
    world.slowmo(1.6, 0.25);
    won(battle.title, 'The field is yours', battle.last);
  },
  onWaveCleared(n) {
    mind.end(true, combat.hp / combat.maxHp, 0.5);
    if (!battle && n % 2 === 0) setMood(EVENING[(n / 2) % EVENING.length], 9);
    hud.show('The field is quiet', n === 1 ? 'For now' : `Wave ${n} cleared`, 3.4);
  },
  onEnemyKilled(foe, info) {
    game.kills = (game.kills || 0) + 1;
    leafBurst.spray(foe.body.pos, info.dir);
    // The last of them: slow down, and look at it properly.
    if (state === 'play' && !stages.current && !director.enemies.some((e) => e.alive && e.active)) {
      killCam.foe = foe;
      killCam.t = 0;
      world.slowmo(1.5, 0.18);
      document.body.classList.add('killcam');
    }
  },
  onPlayerDeath() {
    const st = stages.current;
    const left = st ? `with ${Math.round((100 * st.boss.hp) / st.boss.maxHp)}% of the great foe's life still to go` : battle ? `on wave ${director.wave} of ${battle.waves.length}` : `on wave ${director.wave} of an endless fight`;
    mind.fight.result = `the player fell, ${left}`;
    mind.end(false, 0);
    hud.setFallen(true, '');
    hud.hushed();
    oracle.hush();
    setTimeout(() => {
      if (!game.combat.dead) return;
      hud.setFallen(true, firstPad() ? 'Press A to rise again' : isTouchDevice() ? 'Tap to rise again' : 'Press any key to rise again');
      master.offer(state === 'play');
    }, 2200);
  },
};
game.combat = new PlayerCombat(game);
game.playerTargets = [game.combat];
const combat = game.combat;
const director = new Director(game, scene);
// The boss arenas. The hilltop's own sky, ground, sea, grass and dust step aside inside them.
const stages = new StageManager(game, scene, post, [sky.mesh, ground.mesh, sea.mesh, hills.group, grass.group, grove.group, leafBurst.mesh, motes.points]);
for (const [id, S] of STAGES) stages.register(id, S);
game.stages = stages;
stages.onVictory = (st) => onVictory(st);
const encounter = () => (stages.current ? stages.current.encounter : director);
const casterPool = [];
const HILLTOP_WATER = 0;
// In the bay only the sky, the land and the far hills are far enough off to show.
const unmirroredList = [];
function hilltopUnmirrored() {
  unmirroredList.length = 0;
  for (const o of scene.children) if (o !== sky.mesh && o !== ground.mesh && o !== hills.group) unmirroredList.push(o);
  return unmirroredList;
}
const trailOthers = [];
const trailSlots = Array.from({ length: 8 }, () => ({ x: 0, z: 0, s: 0, r: 1 }));

// Rise again after falling.
function revive() {
  if (!combat.dead || combat.deadT < 2.2 || state !== 'play' || master.isOpen) return;
  combat.revive();
  hud.setFallen(false);
  hud.hushed();
  master.offer(false);
  if (!stages.current && !battle) setMood('dusk', 4); // the waves begin again, and so does the evening
  beginFight();
  if (stages.current) {
    stages.restartFight();
    hud.show('Rise', 'Face it again', 2.4);
    return;
  }
  director.reset();
  hud.show('Rise', 'The grass remembers', 2.4);
}
addEventListener('keydown', revive);
addEventListener('pointerdown', revive);

// ---------------------------------------------------------------------------
// Game flow: title screen -> play <-> paused.
// ---------------------------------------------------------------------------

let state = 'title';
let debugCam = null; // { pos, target, fov }: a fixed camera for checks from the console
let introT = 0;
let introSkip = false;
let introStarted = 0;
let victoryT = -1;
let victoryPrompt = false;
const introLook = new THREE.Vector3();
// The boss's last moments get their own camera, beside the samurai, looking up at it.
const deathCam = { w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), quat: new THREE.Quaternion(), m: new THREE.Matrix4() };
const fadeEl = document.getElementById('fade');
const doneKey = 'samurai-vanquished';
function loadDone() {
  try {
    return JSON.parse(localStorage.getItem(doneKey) || '{}');
  } catch {
    return {};
  }
}
// --- Battles made to order, and the air they are fought in -----------------------

let battle = null; // the one being fought, or null
// The mood in force, as plain numbers, so that one evening can turn slowly into another.
const flat = (m) => ({ g0: m.gain[0], g1: m.gain[1], g2: m.gain[2], keep: m.keep, wind: m.wind, haze: Math.log(m.haze), rain: m.rain ? 1 : 0, ...LIGHT.air, ...m.air });
let mood = MOODS.dusk;
const sky0 = flat(mood);
const sky1 = flat(mood);
const skyNow = flat(mood);
const turning = { t: 1, over: 1 };
const lightning = { t: 4, flash: 0, thunder: -1 };
// over: seconds to get there (0: at once).
function setMood(id, over = 0) {
  mood = MOODS[id] || MOODS.dusk;
  Object.assign(sky0, skyNow);
  Object.assign(sky1, flat(mood));
  turning.t = over ? 0 : 1;
  turning.over = over || 1;
  lightning.t = 3 + over * 0.6;
  lightning.flash = 0;
  applyMood(over ? 0 : 1);
}
function applyMood(k) {
  const e = k * k * (3 - 2 * k);
  for (const n in sky1) if (typeof sky1[n] === 'number') skyNow[n] = sky0[n] + (sky1[n] - sky0[n]) * e;
  rain.lines.visible = skyNow.rain > 0.01 && !stages.current;
  rain.mat.uniforms.uColor.value.setRGB(5, 5.4, 6).multiplyScalar(skyNow.rain);
  if (stages.current) return;
  wind.scale = skyNow.wind;
  mist.use(skyNow);
  // Far hills sink into it too (and it shows even where the drifting mist is switched off).
  shared.uFogDensity.value = LIGHT.fogDensity * Math.exp(skyNow.haze);
}
// Hold the hill long enough and the evening goes on without you: every other wave
// brings a new sky.
const EVENING = ['dusk', 'blood', 'moon', 'mist', 'storm', 'dawn'];
function updateMood(dt) {
  // Inside a hall the walls have light of their own: the mood only tints it.
  const k = stages.current ? 0.45 : 1;
  if (turning.t < 1) {
    turning.t = Math.min(1, turning.t + dt / turning.over);
    applyMood(turning.t);
  }
  if (rain.lines.visible) {
    rain.update(camera.position, wind);
    if (mood.rain) lightning.t -= dt;
    lightning.flash = Math.max(0, lightning.flash - dt * 3.2);
    if (lightning.t <= 0) {
      lightning.t = 5 + Math.random() * 9;
      lightning.flash = 1;
      lightning.thunder = 0.5 + Math.random() * 1.6;
    }
    if (lightning.thunder > 0) {
      lightning.thunder -= dt;
      if (lightning.thunder <= 0) sound.play('thunder');
    }
  }
  const f = (1 + lightning.flash * lightning.flash * 1.5) * (state === 'title' ? titleAt.dip : 1);
  post.m.composite.uniforms.uMood.value.set((1 + (skyNow.g0 - 1) * k) * f, (1 + (skyNow.g1 - 1) * k) * f, (1 + (skyNow.g2 - 1) * k) * f, 1 + (skyNow.keep - 1) * k);
}

// Someone says something: along the bottom of the screen, and aloud if the voice is on.
// delay: seconds to hold it back (a fight may be over, or left, by then).
function speak(who, text, delay = 0) {
  if (!text) return;
  const b = battle;
  setTimeout(() => {
    if (b !== battle || state === 'title') return;
    hud.say(who, text);
    oracle.say({ who, text }, sound.muted);
  }, delay * 1000);
}

// A fresh page in the fight log.
function beginFight() {
  const st = stages.current;
  mind.begin({ on: true, life: combat.maxHp, place: (st || PLACES.hilltop).title, foe: st ? st.boss.name : battle ? battle.title : 'bandits, in endless waves' });
}

function won(title, sub, last) {
  mind.fight.result = `the player won, with ${Math.round((100 * combat.hp) / combat.maxHp)}% of their life left`;
  mind.end(true, combat.hp / combat.maxHp);
  victoryT = 0;
  victoryPrompt = false;
  sound.play('victory');
  hud.card(title, sub, 6.5, !!battle);
  speak('', last, 2);
}

// The canvas as it looks right now, small, for the master's eyes. Taken straight after the
// frame is drawn, the only moment it can be read.
let wantPicture = null;
const picture = () => new Promise((r) => {
  wantPicture = r;
  // If no frame is drawn for a while, go without.
  setTimeout(() => {
    if (wantPicture !== r) return;
    wantPicture = null;
    r(null);
  }, 1500);
});
function takePicture() {
  const done = wantPicture;
  wantPicture = null;
  try {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = Math.round((768 * canvas.height) / canvas.width);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    c.toBlob(done, 'image/jpeg', 0.82);
  } catch {
    done(null);
  }
}

const master = new Master(oracle, { muted: () => sound.muted });
function askMaster() {
  if (state !== 'play') return;
  master.open(async () => ({
    report: mind.report(),
    battle,
    controls: firstPad() ? 'an Xbox controller: X cut, Y heavy (hold to charge), B dodge, LB parry, RB spin, A jump, RT run'
      : isTouchDevice() ? 'on-screen buttons: CUT, HEAVY (hold to charge), DODGE, PARRY, SPIN, JUMP'
        : 'keyboard and mouse: left click cut, right click heavy (hold to charge), Q dodge, F parry, E spin, Space jump',
    picture: oracle.images ? await picture() : null,
  }), combat.dead ? 'Rise again' : 'Done');
}
master.ask.addEventListener('click', askMaster);
master.onClose = () => {
  if (combat.dead) revive();
  else if (victoryPrompt) returnToSelect();
};

let camBlend = 1; // 0..1 glide from the title shot into the play camera
let wasLocked = false;
const cine = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 48.8 };

// The title: three shots in turn, like the opening of a film. First from just behind and
// above him, looking out over the crest to the gate and the sea; then his face, with the
// sun on it; then from low in the grass behind his shoulder. The camera always drifts a
// little, and the picture dips to black for a moment at each cut.
const titleEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const TITLE_SHOTS = [15, 9, 10]; // seconds
const titleAt = { t: 0, shot: 0, dip: 1 };
const titleLook = new THREE.Vector3();
const titleM = new THREE.Matrix4();
// A camera placed from where he stands and faces: x to his left, y up, z ahead of him.
function shotFrom(p, l, fov) {
  const S = player.renderPos;
  const c = Math.cos(TITLE_YAW);
  const s = Math.sin(TITLE_YAW);
  cine.pos.set(S.x + c * p[0] + s * p[2], S.y + p[1], S.z - s * p[0] + c * p[2]);
  cine.pos.y = Math.max(cine.pos.y, terrainHeight(cine.pos.x, cine.pos.z) + 0.35);
  titleLook.set(S.x + c * l[0] + s * l[2], S.y + l[1], S.z - s * l[0] + c * l[2]);
  titleM.lookAt(cine.pos, titleLook, camera.up);
  cine.quat.setFromRotationMatrix(titleM);
  cine.fov = fov;
}
function titleShot(t, dt) {
  const portrait = camera.aspect < 0.9;
  let u = (titleAt.t += dt) % TITLE_SHOTS.reduce((a, b) => a + b);
  let n = 0;
  while (u > TITLE_SHOTS[n]) u -= TITLE_SHOTS[n++];
  titleAt.shot = n;
  const first = titleAt.t < 1;
  titleAt.dip = THREE.MathUtils.smoothstep(Math.min(first ? 9 : u, TITLE_SHOTS[n] - u), 0, 0.45);
  const k = u / TITLE_SHOTS[n];
  if (n === 1) {
    if (portrait) shotFrom([0.5 - k * 0.1, 1.5, 2.3 - k * 0.3], [0, 1.02, 0], 44);
    else shotFrom([0.62 - k * 0.12, 1.5, 1.72 - k * 0.26], [-0.56, 1.42, 0], 40);
    return;
  }
  if (n === 2) {
    if (portrait) shotFrom([-0.7, 0.9, -2.7 + k * 0.2], [0.1, 1.05, 2], 62);
    else shotFrom([0.75 - k * 0.3, 0.95 + k * 0.12, -2.5], [1.55, 1.7, 3], 54);
    return;
  }
  const S = player.renderPos;
  // Bearing of the view from the sun, bearing of him from the view, his distance.
  const view = portrait ? deg(-8) : deg(-13.6);
  const off = portrait ? deg(3.5) : deg(9.7);
  const dist = (portrait ? 5.0 : 4.7) - k * 0.35;
  const drift = Math.sin(t * 0.07) * 0.12;
  const camYaw = SUN_YAW - view + Math.sin(t * 0.05) * deg(0.6);
  const toHim = camYaw - off;
  cine.pos.set(S.x - Math.sin(toHim) * dist + Math.cos(camYaw) * drift, 0, S.z - Math.cos(toHim) * dist - Math.sin(camYaw) * drift);
  const ground = terrainHeight(cine.pos.x, cine.pos.z);
  cine.pos.y = Math.max(S.y, ground) + (portrait ? 2.4 : 2.1) + Math.sin(t * 0.09) * 0.04;
  // On a tall screen he stands higher, clear of the menu at the bottom.
  titleEuler.set(portrait ? deg(-14) : deg(-5.6), camYaw + Math.PI, 0);
  cine.quat.setFromEuler(titleEuler);
  cine.fov = portrait ? 66 : 48.8;
}

// The last blow of a fight, seen from the side with the light behind it.
const killCam = { t: 9, foe: null, w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), quat: new THREE.Quaternion(), m: new THREE.Matrix4() };
function updateKillCam(dt) {
  if (!killCam.foe) return;
  killCam.t += dt;
  const t = killCam.t;
  const K = killCam;
  K.w = THREE.MathUtils.smoothstep(t, 0, 0.16) * (1 - THREE.MathUtils.smoothstep(t, 1.65, 2.4));
  if (t > 1.7) document.body.classList.remove('killcam');
  if (t > 2.4 || state !== 'play' || stages.current) {
    K.foe = null;
    document.body.classList.remove('killcam');
    return;
  }
  const P = player.renderPos;
  const F = K.foe.body.renderPos;
  let dx = F.x - P.x;
  let dz = F.z - P.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d;
  dz /= d;
  // From the side, and round toward the side that has the sun beyond them; but never so
  // far round that one hides the other.
  const side = dz * SUN_DIR.x - dx * SUN_DIR.z > 0 ? -1 : 1;
  const along = dx * SUN_DIR.x + dz * SUN_DIR.z > 0 ? -1 : 1; // back from the sun
  const turn = deg(38) * Math.abs(dx * SUN_DIR.x + dz * SUN_DIR.z) + t * 0.1;
  const ox = side * dz * Math.cos(turn) + along * dx * Math.sin(turn);
  const oz = -side * dx * Math.cos(turn) + along * dz * Math.sin(turn);
  const r = 2.7 + Math.min(d, 4) * 0.35 + t * 0.12;
  K.look.set((P.x + F.x) / 2, Math.max(P.y, F.y) + 1.05, (P.z + F.z) / 2);
  K.pos.set(K.look.x + ox * r, 0, K.look.z + oz * r);
  K.pos.y = Math.max(terrainHeight(K.pos.x, K.pos.z), K.look.y - 1.05) + 1.42;
  clampCamera(K.look, K.pos); // (not from inside a tree)
  K.m.lookAt(K.pos, K.look, camera.up);
  K.quat.setFromRotationMatrix(K.m);
  camera.position.lerp(K.pos, K.w);
  clampCamera(camera.position, camera.position);
  camera.quaternion.slerp(K.quat, K.w);
  camera.fov += (42 - camera.fov) * K.w;
  camera.updateProjectionMatrix();
}

function setCamera(pos, quat, fov) {
  camera.position.copy(pos);
  camera.quaternion.copy(quat);
  if (Math.abs(camera.fov - fov) > 1e-3) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

function lockPointer() {
  if (isTouchDevice() || input.lockFailed || !canvas.requestPointerLock) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => { input.lockFailed = true; });
  } catch {
    input.lockFailed = true;
  }
}

function startPlay() {
  if (state !== 'title') return;
  state = 'play';
  menu.close();
  input.enabled = true;
  input.syncPad();
  // (From the shot of his face there is no gliding round to his back: cut.)
  camBlend = titleAt.shot === 1 ? 1 : 0;
  // The play camera starts over his shoulder, looking toward the sun.
  rig.yaw = Math.atan2(-SUN_DIR.x, -SUN_DIR.z);
  rig.pitch = 0.12;
  lockPointer();
  canvas.focus({ preventScroll: true });
  beginFight();
  setTimeout(showHint, 900);
}

function pause() {
  if (state !== 'play') return;
  state = 'paused';
  input.enabled = false;
  menu.open('pause');
  oracle.hush();
  if (document.pointerLockElement === canvas && document.exitPointerLock) document.exitPointerLock();
}

function resume() {
  if (state !== 'paused') return;
  state = 'play';
  menu.close();
  input.enabled = true;
  input.syncPad();
  lockPointer();
  canvas.focus({ preventScroll: true });
}

// Fade to black, do something (which may take a while), fade back in.
function fade(then) {
  fadeEl.classList.add('on');
  setTimeout(async () => {
    await then();
    setTimeout(() => fadeEl.classList.remove('on', 'busy'), 160);
  }, 520);
}

// Give the browser a chance to put what we just changed on the screen.
const painted = () => new Promise((r) => {
  const t = setTimeout(r, 120);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clearTimeout(t);
    r();
  }));
});
// While a hall is being built nothing is drawn: drawing it half ready would stall.
let building = false;

// A made-to-order battle: in a hall with its great foe, or waves on the hilltop.
function startBattle(b) {
  if (state !== 'title') return;
  battle = b;
  combat.maxHp = 100 * b.you.life;
  combat.blade = b.you.blade;
  if (b.boss) {
    startStage(b.place);
    return;
  }
  menu.close();
  state = 'loading';
  fade(async () => {
    director.reset(true);
    combat.revive();
    combat.fall = null;
    hud.setFallen(false);
    building = true;
    fadeEl.querySelector('span').textContent = b.title;
    fadeEl.classList.add('busy');
    await painted();
    const more = director.setBattle(b);
    setMood(b.mood);
    try {
      const later = [...more.flatMap((e) => [e.char.root, e.trail.mesh]), rain.lines].filter((o) => !o.visible);
      for (const o of later) o.visible = true;
      renderer.setRenderTarget(post.targets.scene);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      for (const o of later) o.visible = false;
      await Promise.race([ready, new Promise((r) => setTimeout(r, 5000))]);
    } catch (err) {
      console.warn('warm battle', err);
    }
    building = false;
    last = performance.now();
    drs.sceneChanged();
    gpuClock.clear();
    post.init = true;
    state = 'title';
    startPlay();
    camBlend = 1;
    director.timer = 5;
    victoryT = -1;
    victoryPrompt = false;
    hud.card(b.title, '', 4.2, true);
    speak('', b.omen, 0.8);
  });
}

// Into a boss arena: the hall, the samurai at its door, the boss in its lair, and an intro.
function startStage(id) {
  if (state !== 'title') return;
  if (id === 'hilltop') {
    startPlay();
    return;
  }
  menu.close();
  state = 'loading';
  // The boss bar and the hall's title own the top of the screen here.
  hint.classList.add('gone');
  fade(async () => {
    director.reset(true);
    combat.revive();
    combat.fall = null;
    hud.setFallen(false);
    // Halls are built the first time they are entered, behind the curtain.
    building = true;
    fadeEl.querySelector('span').textContent = `Entering ${stages.stages[id].title}`;
    fadeEl.classList.add('busy');
    await painted();
    let st;
    try {
      st = stages.enter(id, battle?.boss);
      setMood(battle?.mood);
      await warmStage(st);
    } catch (err) {
      console.error('hall', id, err);
      building = false;
      if (stages.current) stages.exit();
      endBattle();
      state = 'title';
      menu.open('title');
      return;
    }
    building = false;
    last = performance.now();
    drs.sceneChanged();
    gpuClock.clear();
    state = 'intro';
    introT = 0;
    introSkip = false;
    introStarted = performance.now();
    victoryT = -1;
    victoryPrompt = false;
    input.enabled = false;
    document.body.classList.add('cinematic');
    hud.setBoss(st.boss);
    hud.hideCard();
    sound.setAmbient(id);
    rig.ready = false;
    rig.yaw = st.spawn.yaw + Math.PI;
    rig.pitch = 0.06;
  });
}

function endIntro() {
  const st = stages.current;
  state = 'play';
  document.body.classList.remove('cinematic');
  input.enabled = true;
  input.syncPad();
  st.boss.endIntro?.();
  camBlend = 0;
  const b = st.boss.focus;
  const P = player.pos;
  rig.yaw = Math.atan2(-(b.x - P.x), -(b.z - P.z));
  rig.pitch = 0.1;
  hud.card(st.boss.name, st.boss.epithet, 3.2);
  beginFight();
  foeSaid = 0;
  if (battle) speak('', battle.omen, 0.6);
  lockPointer();
  canvas.focus({ preventScroll: true });
}

// What the great foe of a made-to-order battle says: as it opens, at half its life, and near the end.
let foeSaid = 0;
function foeLines(boss) {
  const L = battle?.boss?.lines;
  if (!L || foeSaid >= L.length || combat.dead || !boss.alive) return;
  const due = foeSaid === 0 ? mind.fight.time > 7 : foeSaid === 1 ? boss.phase === 2 && boss.state !== 'phase' : boss.hp < boss.maxHp * 0.2;
  if (due) speak(boss.name, L[foeSaid++]);
}

// Back to the ordinary world: his own strength, the dusk, the endless waves.
function endBattle() {
  battle = null;
  combat.maxHp = 100;
  combat.blade = 1;
  director.setBattle(null);
  setMood('dusk');
  hud.hushed();
  oracle.hush();
  master.offer(false);
}

function onVictory(st) {
  won('Vanquished', `${st.boss.name} has fallen`, battle?.last);
  if (battle) return; // only the true fight counts
  const done = loadDone();
  done[st.id] = 1;
  try {
    localStorage.setItem(doneKey, JSON.stringify(done));
  } catch {
    // Not remembered; fine.
  }
  menu.setDone(st.id, true);
}

function returnToSelect() {
  const from = battle ? 'battle' : 'stages';
  master.offer(false);
  fade(() => {
    quitToTitle();
    menu.showScreen(from);
  });
}

function quitToTitle() {
  if (stages.current) {
    stages.exit();
    sound.setAmbient(null);
    hud.setBoss(null);
    hud.hideCard();
    hud.show('', '', 0.01);
    rig.focus = null;
    rig.headPoint = null;
    rig.tilt = 0;
    rig.extraFov = 0;
    rig.extraDist = 0;
    rig.pitchBias = 0;
    rig.ready = false;
    player.pos.set(0, groundHeight(0, 0), 0);
    player.prevPos.copy(player.pos);
    player.renderPos.copy(player.pos);
    document.body.classList.remove('cinematic');
  }
  titleAt.t = 0;
  victoryT = -1;
  victoryPrompt = false;
  endBattle();
  mind.save();
  drs.sceneChanged();
  gpuClock.clear();
  director.reset(true);
  combat.revive();
  combat.fall = null;
  hud.setFallen(false);
  player.yaw = player.prevYaw = player.renderYaw = TITLE_YAW;
  player.vel.set(0, 0, 0);
  state = 'title';
  input.enabled = false;
  menu.open('title');
}

const battleScreen = new BattleScreen(oracle, { onBegin: startBattle, record: () => mind.habits(), muted: () => sound.muted });
const menu = new Menu({
  battle: battleScreen,
  onPlay: startPlay,
  onStage: startStage,
  onResume: resume,
  onQuit: quitToTitle,
  onSound: () => {
    sound.start();
    sound.toggle();
    return !sound.muted;
  },
});
menu.setSound(!sound.muted);
for (const id of Object.keys(loadDone())) menu.setDone(id, true);
// Any key or tap skips an intro once it has begun, or leaves after a victory.
let leaving = false;
// The controller has no key events: watch for its buttons where any key would do.
function padMoments() {
  const hit = input.padTap();
  if (!hit) return;
  if (master.isOpen) {
    if (hit !== 'y') master.close();
  } else if (hit === 'y' && !master.ask.hidden) askMaster();
  else if (state === 'play' && combat.dead) revive();
  else if (state === 'intro' || victoryPrompt) skipOrLeave();
}
function skipOrLeave() {
  if (state === 'intro' && performance.now() - introStarted > 700) introSkip = true;
  else if (state === 'play' && victoryPrompt && !master.isOpen && !leaving) {
    leaving = true;
    returnToSelect();
    setTimeout(() => { leaving = false; }, 900);
  }
}
addEventListener('keydown', skipOrLeave);
addEventListener('pointerdown', skipOrLeave);
input.onPadChange = (on) => menu.setPad(on);
document.getElementById('pause').addEventListener('click', (e) => {
  e.preventDefault();
  pause();
});
// Losing the mouse lock (Esc) mid-fight pauses, like most games.
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (!locked && wasLocked && state === 'play') pause();
  wasLocked = locked;
});

// How many samples a multisampled half-float target may have here (0: none).
function halfFloatSamples() {
  if (!hdr) return 0;
  try {
    const gl = renderer.getContext();
    const s = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
    return Math.min(renderer.capabilities.maxSamples || 0, s && s.length ? Math.max(...s) : 0);
  } catch {
    return 0;
  }
}
let msaaMax = halfFloatSamples();

// Dynamic resolution (see governor.js): the internal resolution steps between SCALES.
const levelFor = (sc) => {
  let i = 0;
  while (i + 1 < SCALES.length && SCALES[i + 1] <= sc + 1e-6) i++;
  return i;
};
const drs = new Governor();
const gpuClock = new GpuClock(renderer.getContext());
const maxLevel = () => levelFor(Math.min(window.devicePixelRatio || 1, quality.maxScale));
const minLevel = () => Math.min(levelFor(quality.minScale), maxLevel());
function resetScale() {
  drs.reset(levelFor(quality.scale), minLevel(), maxLevel());
  gpuClock.clear();
}

let mirrorScale = 0;
let appliedKey = '';
const bufSize = new THREE.Vector2();
function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  drs.setRange(minLevel(), maxLevel());
  const scale = Math.min(SCALES[drs.level], dpr);
  const out = Math.max(scale, Math.min(dpr, quality.out));
  renderer.setPixelRatio(out);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.getDrawingBufferSize(bufSize);
  const w = Math.max(1, Math.round(window.innerWidth * scale));
  const h = Math.max(1, Math.round(window.innerHeight * scale));
  let msaa = Math.min(quality.msaa, msaaMax);
  // Reallocating render targets is costly; skip it when nothing actually changed.
  post.mistDiv = quality.mistDiv;
  mist.setSteps(Math.max(quality.mist, 4));
  sunMap.want = quality.sunMap;
  shared.uShadowTaps.value.fromArray(quality.taps);
  // Short of time even at the lowest resolution (the governor's last resort): the mist
  // goes first, then the reflections shrink.
  mist.on = quality.mist > 0 && drs.grass > 0.7;
  mirrorScale = quality.mirror * (drs.grass > 0.6 ? 1 : 0.6);
  const key = `${w}x${h}/${bufSize.x}x${bufSize.y}/${msaa}/${quality.bloomLevels}`;
  if (key !== appliedKey) {
    post.setSize(w, h, msaa, quality.bloomLevels, bufSize.x, bufSize.y);
    if (msaa && !post.sceneComplete()) {
      // No multisampled half floats after all: go without.
      msaaMax = 0;
      msaa = 0;
      post.setSize(w, h, 0, quality.bloomLevels, bufSize.x, bufSize.y);
    }
    post.init = true;
  }
  appliedKey = `${w}x${h}/${bufSize.x}x${bufSize.y}/${msaa}/${quality.bloomLevels}`;
  const q = drs.grass < 1 ? { ...quality, grass: quality.grass * drs.grass, plumes: quality.plumes * drs.grass } : quality;
  grass.setQuality(q, msaa);
  motes.setQuality(quality);
  grove.setQuality(quality);
  shadow.setSize(quality.shadowSize);
  rig.aspect = window.innerWidth / window.innerHeight;
  camera.aspect = rig.aspect;
  camera.updateProjectionMatrix();
}
if (!hdr) {
  // Without float render targets the HDR chain would clip; keep it simple and cheap.
  qName = 'lowest';
  quality = QUALITY.lowest;
}
resetScale();
applyQuality();
// Phones fire bursts of resize events as the address bar slides; settle first.
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(applyQuality, 120);
});

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

const FIXED = 1 / 120;
let acc = 0;
let last = performance.now();
const fwd = new THREE.Vector3();
const center = new THREE.Vector3();
const casters = [];

// Called every live frame with the real time since the last one.
function watchPerformance(dt) {
  if (opts.has('lock') || document.hidden) return;
  if (drs.update(dt, gpuClock.estimate())) {
    gpuClock.clear();
    applyQuality();
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0) || window.samurai.paused || building) return;
  tick(Math.min(dt, 0.1), true);
}

function tick(realDt, live, draw = true) {
  input.enabled = state === 'play' && !master.isOpen;
  input.update();
  padMoments();
  if (state === 'play' && input.pausePressed) {
    input.pausePressed = false;
    pause();
  }
  menu.update(realDt);
  const dt = state === 'paused' || state === 'loading' ? 0 : world.advance(realDt);
  shared.uTime.value += dt;
  const enc = encounter();
  const enemies = enc.enemies;
  const arena = stages.current;

  // Decide: the player's buttons, the foes' minds.
  combat.think(dt, enemies);
  for (const e of enemies) e.think(dt, combat);
  if (state === 'play') {
    mind.tick(dt);
    if (arena) foeLines(arena.boss);
  }
  if (state === 'play' && !arena) director.update(dt);

  // Physics at a fixed 120 Hz, interpolated for rendering.
  acc += dt;
  let steps = 0;
  while (acc >= FIXED && steps < 16) {
    player.fixedUpdate(FIXED, input, rig.yaw);
    for (const e of enemies) e.fixed(FIXED);
    // Bodies don't pass through each other (the fallen don't block).
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (!a.active || !a.alive) continue;
      if (a.collide) a.collide(player);
      else if (!combat.dead) player.pushApart(a.body, 0.35);
      if (a.isBoss) continue;
      for (let j = i + 1; j < enemies.length; j++) if (enemies[j].active && enemies[j].alive && !enemies[j].isBoss) a.body.pushApart(enemies[j].body);
    }
    acc -= FIXED;
    steps++;
  }
  if (steps === 16) acc = 0;
  player.interpolate(acc / FIXED);
  for (const e of enemies) if (e.active) e.body.interpolate(acc / FIXED);

  // Moves play out: blades sweep, blows land.
  combat.advance(dt, enemies);
  for (const e of enemies) e.advance(dt, combat, world.time);

  wind.update(dt);
  const ev = player.consumeEvents();
  const pos = player.renderPos;
  const groundY = groundHeight(pos.x, pos.z);
  const running = Math.hypot(player.vel.x, player.vel.z) > 3;
  samurai.update(dt, {
    pos,
    yaw: player.renderYaw,
    vel: player.vel,
    grounded: player.grounded,
    jumped: ev.jumped,
    landed: ev.landed,
    landSpeed: ev.landSpeed,
    guard: combat.inCombat && !running && !combat.dead,
    action: combat.animAction(),
    lookAt: combat.hasLook && !combat.dead ? combat.lookAt : null,
  });
  for (const e of enemies) e.animate(dt, world.time);
  if (ev.landed) puffs.burst(pos.x, groundY, pos.z, Math.min(1, ev.landSpeed / 9));

  // Grass parts around foes, and lies flat where the fallen lie.
  trailOthers.length = 0;
  for (const e of enemies) {
    if (!e.active || e.isBoss || trailOthers.length >= trailSlots.length) continue;
    const b = e.body.renderPos;
    const o = trailSlots[trailOthers.length];
    o.x = b.x;
    o.z = b.z;
    o.s = e.alive ? 0.9 : 1.1 * Math.max(0, 1 - e.sink * 2);
    o.r = e.alive ? 0.85 * e.char.scale : 1.25;
    trailOthers.push(o);
  }
  if (!arena) trail.update(dt, pos, player.grounded, pos.y - groundY, ev.landed, ev.landSpeed, trailOthers);
  // A stiff breeze off the sea while the title is up: the cloak streams, the plumes bow.
  wind.boost += ((state === 'play' || arena ? 0 : 0.55) - wind.boost) * Math.min(1, realDt * 0.8);
  if (arena) {
    const boss = arena.boss;
    rig.focus = boss.alive || boss.state === 'dying' ? boss.focus : null;
    rig.focusW = 1;
    rig.headPoint = boss.lookPoint;
    // Tall foes close by: the camera stands back and looks up to keep them in frame.
    const bd = Math.hypot(boss.focus.x - player.pos.x, boss.focus.z - player.pos.z);
    const near = THREE.MathUtils.smoothstep(10, 3, bd);
    rig.extraDist = (arena.camDist ?? 1.2) + (arena.camClose ?? 0) * near;
    rig.extraFov = (arena.fovClose ?? 0) * near;
    rig.pitchBias = (arena.pitchBias ?? -0.08) - (arena.tiltClose ?? 0) * near;
  }
  if (state === 'intro') {
    introT += realDt;
    const fov = arena.introCamera(introT, cine.pos, introLook);
    arena.introEvents?.(introT, hud);
    if (fov && !introSkip) {
      camera.position.copy(cine.pos);
      camera.lookAt(introLook);
      cine.quat.copy(camera.quaternion);
      cine.fov = fov;
      if (Math.abs(camera.fov - fov) > 1e-3) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      rig.update(realDt, player, input, 0);
      setCamera(cine.pos, cine.quat, cine.fov);
    } else {
      rig.update(realDt, player, input, 1);
      endIntro();
      if (introSkip) {
        arena.boss.skipIntro?.();
        hud.hideCard();
        camBlend = 1;
      }
    }
  } else if (state === 'title') {
    rig.update(realDt, player, input, 0);
    titleShot(world.time, realDt);
    setCamera(cine.pos, cine.quat, cine.fov);
  } else if (state === 'play') {
    rig.update(realDt, player, input, combat.inCombat);
    if (victoryT >= 0) {
      victoryT += realDt;
      if (victoryT > 3 && hud.boss) hud.setBoss(null);
      if (victoryT > 6.5 && !victoryPrompt) {
        victoryPrompt = true;
        hud.show('Victory', firstPad() ? 'Press A to choose your next battle' : isTouchDevice() ? 'Tap to choose your next battle' : 'Press any key to choose your next battle', 9999);
        master.offer(true);
      }
    }
    if (camBlend < 1) {
      // Glide from the title shot into the play camera.
      camBlend = Math.min(1, camBlend + realDt / 1.6);
      const e = camBlend * camBlend * (3 - 2 * camBlend);
      camera.position.lerpVectors(cine.pos, camera.position, e);
      camera.quaternion.slerpQuaternions(cine.quat, camera.quaternion, e);
      camera.fov = cine.fov + (rig.fov - cine.fov) * e;
      camera.updateProjectionMatrix();
    }
  }

  updateKillCam(realDt);

  // Death camera: blend toward a framing of the dying boss, then back.
  if (arena && state === 'play') {
    const boss = arena.boss;
    const want = boss.state === 'dying' && boss.deathT < (arena.deathCam ?? 5.5) ? 1 : 0;
    deathCam.w += (want - deathCam.w) * Math.min(1, realDt * (want ? 2.5 : 1.2));
    if (deathCam.w > 0.001) {
      const P = player.pos;
      const B = boss.focus;
      const dx = B.x - P.x;
      const dz = B.z - P.z;
      const d = Math.hypot(dx, dz) || 1;
      const t = boss.deathT || 0;
      const side = 2.5 + t * 0.25;
      deathCam.pos.set(P.x - (dx / d) * 4 - (dz / d) * side, P.y + 2.2 + t * 0.15, P.z - (dz / d) * 4 + (dx / d) * side);
      deathCam.look.copy(B);
      deathCam.m.lookAt(deathCam.pos, deathCam.look, camera.up);
      deathCam.quat.setFromRotationMatrix(deathCam.m);
      const e = deathCam.w * deathCam.w * (3 - 2 * deathCam.w);
      camera.position.lerp(deathCam.pos, e);
      camera.quaternion.slerp(deathCam.quat, e);
    }
  } else deathCam.w = 0;

  if (debugCam) {
    camera.position.copy(debugCam.pos);
    camera.lookAt(debugCam.target);
    if (camera.fov !== debugCam.fov) {
      camera.fov = debugCam.fov;
      camera.updateProjectionMatrix();
    }
  }

  trailP.update(world.time);
  sparks.update(dt);
  blood.update(dt, camera, post.h);
  glints.update(dt, camera, post.h);

  camera.updateMatrixWorld();
  camera.getWorldDirection(fwd);
  shared.uCamXZ.value.set(camera.position.x, camera.position.z);
  const fl = Math.hypot(fwd.x, fwd.z) || 1;
  shared.uCamFwdXZ.value.set(fwd.x / fl, fwd.z / fl);
  const halfH = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
  shared.uCullCos.value = Math.cos(Math.min(Math.PI, halfH + 0.45));

  if (!arena) {
    sky.update(dt, camera, wind);
    ground.update(camera);
    hills.update(camera);
    sea.update(camera);
    motes.update(dt, wind, camera, post.h);
    leafBurst.update(dt);
    grove.update(dt, wind, [player.renderPos, ...trailOthers]);
  } else {
    stages.update(dt, camera, post.h);
  }
  puffs.update(dt, wind, camera, post.h);

  center.copy(pos).y += 0.95;
  casters.length = 0;
  for (const e of enemies) {
    if (!e.active || e.sink >= 0.5) continue;
    // Bosses say how big they are; men are men.
    const c = casterPool[casters.length] || (casterPool[casters.length] = { pos: null, r: 0, h: 0 });
    c.pos = e.isBoss ? e.focus : e.body.renderPos;
    c.r = e.isBoss ? e.shadowR ?? 4.5 : 1.2;
    casters.push(c);
  }
  if (draw) {
    shadow.render(renderer, scene, center, shared.uSunDir.value, casters, !!arena);
    // The world upside down, for the water and whatever is wet.
    const water = arena ? arena.mirrorY : HILLTOP_WATER;
    if (mirrorScale > 0 && water !== undefined) {
      mirror.setSize(post.w * mirrorScale, post.h * mirrorScale);
      mirror.scale = mirrorScale;
      mirror.render(scene, camera, water, arena ? arena.unmirrored(puffs.points, blood.points) : hilltopUnmirrored());
    } else mirror.off();
  }
  // Keep the samurai's chest in focus; in a fight, soften the blur so foes stay readable.
  center.y += 0.35;
  post.focus = camera.position.distanceTo(center);
  post.dof = quality.dof * (1 - 0.55 * rig.combat) * (state === 'play' || titleAt.shot ? 1 : 0.4) * (arena ? 0 : 1);
  updateMood(dt);
  if (draw) post.render(scene, camera, dt, stages.lightDir);
  if (draw && wantPicture) takePicture();
  if (live && draw) gpuClock.mark();

  combat.endFrame();
  for (const e of enemies) e.endFrame();
  hud.update(realDt, combat, enc.all, camera, innerWidth, innerHeight);
  sound.setListener(camera.position.x, camera.position.z, rig.yaw);
  sound.setWind(wind.strength);

  if (live) watchPerformance(realDt);
  if (!fpsEl.hidden && drs.fps) fpsEl.textContent = `${drs.fps.toFixed(0)} fps · gpu ${drs.gpu == null ? '?' : drs.gpu.toFixed(0) + 'ms'} · ${qName} · ${SCALES[drs.level]}×${post.msaa ? ' · msaa' : ''}${drs.grass < 1 ? ' · grass ' + drs.grass.toFixed(2) : ''}`;
}

// Controls hint: fades in with the scene, fades out once walking and jumping are tried.
function showHint() {
  hint.classList.remove('gone');
  const shownAt = performance.now();
  const check = () => {
    const elapsed = performance.now() - shownAt;
    const tried = input.usedMove && input.usedAttack;
    if ((tried && elapsed > 6000) || elapsed > 22000) hint.classList.add('gone');
    else setTimeout(check, 500);
  };
  setTimeout(check, 500);
}

// Compile every shader a hall can show, hidden things included (a boss's wave, its
// spikes, effects that have not happened yet), so none compiles mid-fight.
async function warmStage(st) {
  if (st.warm) return;
  st.warm = true;
  const hidden = [];
  const reveal = (o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  };
  st.group.traverse(reveal);
  stages.fxGroup.traverse(reveal);
  for (const o of [leafBurst.mesh, trailP.mesh, sparks.mesh, blood.points, glints.points, puffs.points]) reveal(o);
  const prev = renderer.getRenderTarget();
  let ready = null;
  try {
    // Into the scene target, as in play (see start()).
    renderer.setRenderTarget(post.targets.scene);
    ready = renderer.compileAsync(scene, camera);
  } catch (err) {
    console.warn('warm', st.id, err);
  }
  renderer.setRenderTarget(prev);
  for (const o of hidden) o.visible = false;
  // Never wait for ever on a driver that does not say when it is done.
  await Promise.race([ready, new Promise((r) => setTimeout(r, 8000))]).catch(() => {});
}

async function start() {
  if (opts.has('fps')) fpsEl.hidden = false;
  try {
    // Compile every program up front so the first frames do not hitch.
    rig.update(0.016, player, input);
    // Everything that appears later (effects, foes) is compiled now, not mid-fight,
    // and for the target it will really draw into: the colour space is part of a
    // shader's identity, so compiling for the screen would compile the wrong one.
    const later = [leafBurst.mesh, trailP.mesh, ...director.all.map((e) => e.char.root), ...director.all.map((e) => e.trail.mesh)];
    for (const m of later) m.visible = true;
    renderer.setRenderTarget(post.targets.scene);
    await renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    for (const m of later) m.visible = false;
  } catch {
    // Older browsers without parallel compile simply compile on first draw.
  }
  last = performance.now();
  if (opts.has('play')) {
    state = 'title';
    startPlay();
  } else {
    menu.open('title');
  }
  requestAnimationFrame(frame);
  requestAnimationFrame(() => veil.classList.add('gone'));
  canvas.focus({ preventScroll: true });
}

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fail('The graphics context was lost. Reload the page to continue.');
});

// Handle for automated checks and tinkering from the console.
window.samurai = {
  player, rig, input, camera, renderer, wind, post, shared, scene, grass, character: samurai,
  combat, director, world, hud, sound,
  get quality() { return qName; },
  paused: false,
  play() {
    startPlay();
    camBlend = 1;
  },
  get state() {
    return state;
  },
  set debugCam(v) {
    debugCam = v;
  },
  groundAt: (x, z) => groundHeight(x, z),
  stages,
  startStage(id) {
    state = 'title';
    startStage(id);
  },
  skipIntro() {
    introSkip = true;
  },
  get introT() {
    return introT;
  },
  get introInfo() {
    return { introT, introSkip, since: performance.now() - introStarted, state };
  },
  // Advance the game by n fixed steps (for deterministic captures and tests);
  // draw = false runs the game without rendering.
  step(n = 1, dt = 1 / 30, draw = true) {
    for (let i = 0; i < n; i++) tick(dt, false, draw);
  },
  setQuality(name) {
    if (!QUALITY[name]) return;
    qName = name;
    quality = QUALITY[name];
    resetScale();
    applyQuality();
  },
  drs,
  gpuClock,
  mind,
  oracle,
  master,
  setMood,
  grove,
  titleAt,
  rain,
  killT: () => (killCam.foe ? killCam.t : 9),
  startBattle(b) {
    state = 'title';
    startBattle(b);
  },
  get battle() {
    return battle;
  },
};

start();
