// Ending: the big jump. Ramps rise out of the pitch, hoops of fire light up over the losing
// team's parked cars, and the winners fly through them one after another, each with a trick of
// its own. The set goes up in a chain of explosions behind them as they slide to a stop.
import * as THREE from 'three';
import { LIGHT_UNIFORMS, ATMOS, NOISE } from '../glsl.js';
import { rand, mul } from '../fx/util.js';
import { SHAPE } from '../fx/particles.js';
import { clamp01, smooth, easeOut } from './shared.js';
import { Ending } from './base.js';
import { FireHoop } from './fireHoop.js';

const LIP = 15, FOOT = 27, TALL = 4.2, V = 27, GO = 3.5, RUN = 2.35, START = -46, ACC = V / RUN, GAP = 0.55;
const FLY = (LIP * 2) / V, VY = (V * TALL * 1.7) / (FOOT - LIP), G = (2 * VY) / FLY;
const HOOPS = [-8, 0, 8], HOT = [1, 0.42, 0.08];
const hump = (z) => TALL * Math.pow(clamp01((FOOT - Math.abs(z)) / (FOOT - LIP)), 1.7);
const arc = (z) => { const t = (z + LIP) / V; return TALL + VY * t - (G * t * t) / 2; };
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const TRICKS = [[X, -1], [Z, 2], [Y, 1], [X, 1], [Z, -1]];

const VERT = 'varying vec3 vP, vW, vN; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const FRAG = /* glsl */ `
precision highp float; varying vec3 vP, vW, vN; uniform vec3 uTeam; ${NOISE} ${ATMOS}
void main() {
  vec3 N = normalize(vN); vec3 alb = vec3(0.05, 0.055, 0.065) * (0.85 + 0.3 * vnoise(vP.xz * 3.0)); vec3 em = vec3(0.0);
  if (N.y > 0.3) { // chevrons run toward the jump
    float c = fract(vP.z * 0.42 + abs(vP.x) * 0.42 - uTime * 1.6), w = fwidth(vP.z * 0.42 + abs(vP.x) * 0.42);
    em = uTeam * (smoothstep(0.0, w, c) - smoothstep(0.32, 0.32 + w, c)) * step(abs(vP.x), 2.6) * 1.1 + uTeam * smoothstep(3.05, 3.15, abs(vP.x)) * 2.6;
  } else { // steel lattice
    vec2 q = vec2(abs(N.x) > 0.5 ? vP.z : vP.x, vP.y) / 1.4, c = abs(fract(q) - 0.5);
    float bar = min(min(0.5 - c.x, 0.5 - c.y), abs(c.x - c.y) * 0.7);
    alb = mix(vec3(0.006), vec3(0.075, 0.08, 0.09), 1.0 - smoothstep(0.05, 0.07, bar));
  }
  gl_FragColor = vec4(applyHaze(alb * (uSun * max(dot(N, uLightDir), 0.0) + ambient(N)) + em * mix(0.6, 1.0, uLamps), vW - cameraPosition), 1.0);
}`;

// one ramp, solid down to the ground; s = -1 is the take-off, 1 the landing
function ramp(s) {
  const pos = [], idx = [], N = 28, W = 3.3;
  const quad = (a, b, c, d) => { const o = pos.length / 3; for (const p of [a, b, c, d]) pos.push(...p); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let i = 0; i < N; i++) {
    const z0 = s * (LIP + ((FOOT - LIP) * i) / N), z1 = s * (LIP + ((FOOT - LIP) * (i + 1)) / N), y0 = hump(z0), y1 = hump(z1);
    quad([-W, y0, z0], [W, y0, z0], [W, y1, z1], [-W, y1, z1]);
    for (const x of [-W, W]) quad([x, 0, z0], [x, y0, z0], [x, y1, z1], [x, 0, z1]);
  }
  quad([-W, 0, s * LIP], [W, 0, s * LIP], [W, TALL, s * LIP], [-W, TALL, s * LIP]);
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals();
  // the top must face up whichever way the triangles were wound
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < -0.3) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

export class BigJump extends Ending {
  get length() { return 16; }

  build() {
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS, uTeam: { value: new THREE.Color().fromArray(this.tc.flameEnd) } } });
    this.ramps = [-1, 1].map((s) => { const m = new THREE.Mesh(ramp(s), mat); this.group.add(m); return m; });
    this.hoops = HOOPS.map((z) => new FireHoop(this.group, arc(z) + 0.4, z));
    this.tau = 0; // time in the cars' world: it slows down while the leader is in the air
    this.tricks = TRICKS.slice().sort(() => Math.random() - 0.5);
    this.side = Math.random() < 0.5 ? 1 : -1; // filmed from either side
  }

  placeCar(i, out) {
    const g = this.tau - GO - i * GAP, stop = 24, end = [37, 34, 32][i] || 31;
    let z = START - i * 0.6;
    if (g > 0) z += g < RUN ? (ACC * g * g) / 2 : (ACC * RUN * RUN) / 2 + V * (g - RUN);
    let slide = 0;
    if (z > stop) { const T = (2 * (end - stop)) / V, s = clamp01((z - stop) / V / T); z = stop + (end - stop) * (1 - (1 - s) * (1 - s)); slide = s; }
    const side = i ? (i % 2 ? 1 : -1) * (i > 2 ? 2 : 1) : 0;
    out.set(side * 4.2 * (1 - smooth(START, -30, z)) + side * 5 * smooth(25, 33, z), 0.17 + (Math.abs(z) < LIP ? arc(z) : hump(z)), z);
    return slide;
  }

  play(t, dt) {
    const fx = this.match.effects, au = this.app.audio, k = this.side, L = this.winners[0], tc = this.tc;
    const air = this.tau - GO - RUN; // seconds since the leader left the ramp
    this.tau += dt * (1 - 0.7 * smooth(0, 0.2, air) * (1 - smooth(1.25, 1.5, air)));
    // the set
    const up = easeOut((t - 0.5) / 1.3), gone = this.events.has('blast2');
    this.ramps.forEach((m) => { m.position.y = -4.6 * (1 - up); m.visible = !gone; });
    this.hoops.forEach((h, i) => {
      const t0 = 1.7 + i * 0.22, y = h.g.position.y;
      h.g.visible = t > t0 && !this.events.has('blast' + i); h.power.value = 1.3 * easeOut((t - t0) / 0.5);
      this.at(t0, 'lit' + i, () => { fx.waves.play(3, h.g.position, 9, 0.35, HOT, 1, { from: 0.2 }); au.cine('ignite'); });
      if (h.g.visible) for (let n = Math.round(dt * 60 * fx.mult + Math.random()); n > 0; n--) { // sparks
        const a = rand(0, 6.283), c = Math.cos(a) * 3.8, s = Math.sin(a) * 3.8;
        fx.glow.emit(c, y + s, h.g.position.z, c * 0.2, rand(1, 4), rand(-0.6, 0.6), rand(0.5, 1.1), rand(0.05, 0.11), 0.02, [3, 1.3, 0.3, 1], [1.4, 0.2, 0.02, 0], 0.4, -1.5);
      }
    });
    this.at(0.5, 'rise', () => { au.cine('rise'); this.shake = 0.1; });
    this.at(2.1, 'clean', () => this.hideCaption());
    this.at(2.3, 'drum', () => au.cine('bar2'));
    // the losing team is the obstacle
    this.losers.forEach((o, i) => {
      const n = this.losers.length;
      o.pos.set(0, 0.17, (i - (n - 1) / 2) * 5.5 + (n === 1 ? 2.7 : 0)); o.quat.setFromAxisAngle(Y, Math.PI / 2 * (i % 2 ? 1 : -1));
      this.pose(o, dt, { trail: false });
    });
    // the winners
    for (let i = 0; i < this.winners.length; i++) {
      const o = this.winners[i], slide = this.placeCar(i, o.pos), z = o.pos.z, flying = Math.abs(z) < LIP;
      this.placeCar(i, _v);
      const slope = flying ? Math.atan2(VY - G * ((z + LIP) / V), V) : Math.atan2(hump(z + 0.05) - hump(z - 0.05), 0.1);
      o.quat.setFromAxisAngle(X, -slope);
      if (flying) { const [ax, turns] = this.tricks[i % 5]; o.quat.multiply(_q.setFromAxisAngle(ax, turns * Math.PI * 2 * smooth(-LIP + 1, LIP - 3, z))); }
      if (slide > 0) o.quat.multiply(_q.setFromAxisAngle(Y, (i % 2 ? -1 : 1) * k * 2.2 * easeOut(slide * 1.1)));
      const go = this.tau > GO + i * GAP, wait = t > 2.2 && !go;
      this.pose(o, dt, { boost: go && slide <= 0, ground: !flying, steer: slide > 0 && slide < 1 ? -0.8 * k : 0, slide: wait ? 0.8 : slide > 0 && slide < 1 ? 1 - slide : 0 });
      if (wait) o.c.wheelSpin += dt * 90; // burnout on the line
      if (wait && Math.random() < dt * 60 * fx.mult) fx.smoke.emit(o.pos.x + rand(-0.6, 0.6), 0.2, z - 0.8, rand(-0.6, 0.6), rand(0.4, 1), rand(-4, -1.5), rand(0.8, 1.6), 0.4, rand(1.6, 2.6), [0.7, 0.7, 0.72, 0.3], [0.7, 0.7, 0.72, 0], 1.4, -0.4, rand(-1, 1), SHAPE.SMOKE);
      if (flying) for (const h of HOOPS) if (o.was !== undefined && o.was < h && z >= h) { fx.waves.play(1, new THREE.Vector3(0, o.pos.y, h), 6, 0.5, HOT, 1, { up: Z }); au.cine('whoosh'); }
      if (o.was < LIP && z >= LIP) { this.shell(o.pos, 40, 9, 0.5, 0.1, mul(tc.flame, 3), mul(tc.flameEnd, 1, 0)); this.shake = Math.max(this.shake, i ? 0.25 : 0.45); au.cine('thud'); }
      o.was = z;
    }
    const x = L.pos.x, y = L.pos.y, z = L.pos.z;
    if (z > -LIP) this.at(t, 'takeoff', () => { this.app.arena.cheer(1); });
    // everything behind them goes up, nearest last
    if (z > 36) this.at(t, 'stop', () => { this.stopT = t; });
    if (this.stopT) for (let i = 0; i < 3; i++) this.at(this.stopT + 0.35 + i * 0.32, 'blast' + i, () => {
      const p = new THREE.Vector3(0, 4.5, HOOPS[i]);
      this.shell(p, 420, 24, 1.7, 0.4, mul(i === 1 ? tc.flame : HOT, 4.5), mul(i === 1 ? tc.flameEnd : [1, 0.2, 0.02], 1.2, 0));
      fx.waves.play(0, p, 13, 0.6, tc.flame, 0.7, { from: 0.1 }); fx.light(p, mul(tc.flame, 5), 40, 1.2);
      for (let n = 0; n < 70 * fx.mult; n++) fx.glow.emit(rand(-2, 2), rand(1, 6), HOOPS[i], rand(-13, 13), rand(-2, 15), rand(-13, 13), rand(0.5, 1.2), rand(3, 5), rand(6, 9), [0.5, 0.2, 0.04, 0.6], [0.3, 0.03, 0, 0], 1.8, -4);
      for (let n = 0; n < 34 * fx.mult; n++) fx.smoke.emit(rand(-3, 3), rand(1, 5), HOOPS[i] + rand(-3, 3), rand(-5, 5), rand(2, 9), rand(-5, 5), rand(1.5, 3), 1.2, rand(3, 5), [0.16, 0.13, 0.12, 0.55], [0.1, 0.1, 0.1, 0], 1.6, -1, rand(-1, 1), SHAPE.SMOKE);
      this.shake = 0.5 + i * 0.15; au.cine(i === 2 ? 'blast' : 'crackle');
      if (i === 2) { this.app.arena.celebrate(this.win); this.app.arena.cheer(1); }
    });
    if (this.stopT) {
      this.at(this.stopT + 1.6, 'score', () => this.showScore(this.match.scores, 'side'));
      if (t < this.stopT + 2.6 && t > this.stopT + 0.9) fx.pyro(this.app.arena.pyroPoints, this.win, dt);
    }
    this.revs(t > 2.2 && z < 36, t < GO ? 900 : 2100, z > 24 ? 600 : 0);
    // where we watch from
    if (t < 2.3) { const u = smooth(0, 2.3, t); this.aim(k * (17 - 4 * u), 3.4 - 1.2 * u, -30 + 9 * u, 0, 3.5, 2); }
    else if (t < GO + 0.55) this.aim(k * 1.7, 0.55, START + 4.6, x, 0.55, z);
    else if (z < -14) this.aim(x + k * 4.4, 1.1 + y * 0.7, z - 5.6, x, 1.2 + y * 0.9, z + 5);
    else if (z < 4) this.aim(k * 6, y - 1.1, z + 4.4, x, y, z);
    else if (z < 15) this.aim(-k * 6.6, 3.2, 16.5, x, y, z);
    else if (z < 31) this.aim(k * 7.5, 0.7, 31, x, y * 0.9 + 0.2, z);
    else { const w = this.stopT ? t - this.stopT : 0; this.aim(k * (2.4 - 0.3 * w), 0.8 + 0.13 * w, 43.4, 2 * smooth(0, 1.4, w), 1.9 + 0.12 * w, 31); }
  }
}
