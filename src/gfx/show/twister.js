// Ending: the twister. A storm winds itself up at midfield and takes the losing team with it.
// The winner drives straight in, rides the wall of the funnel to the very top, and the whole
// thing bursts; what went up comes down.
import * as THREE from 'three';
import { U } from '../env.js';
import { NOISE } from '../glsl.js';
import { rand, mul } from '../fx/util.js';
import { SHAPE } from '../fx/particles.js';
import { smooth, easeOut, clamp01 } from './shared.js';
import { Ending } from './base.js';

const TALL = 48, IN = 5.6, TOPT = 9.3, LAND = 11.6;
const radius = (h) => 1.6 + 0.9 * h * 0.12 + 11 * Math.pow(h / TALL, 1.7); // of the funnel at height h (metres)
const bend = (h, t) => [Math.sin(t * 0.9 + h * 0.07) * h * 0.07, Math.cos(t * 0.7 + h * 0.06) * h * 0.06];
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3(), _m = new THREE.Matrix4();

const VERT = `uniform float uClock, uGrow, uWide; varying vec2 vQ; varying float vRim; void main() {
  float h = uv.y * ${TALL.toFixed(1)}; float r = (1.6 + 0.108 * h + 11.0 * pow(uv.y, 1.7)) * uWide; vec3 p = vec3(position.x * r, h * uGrow, position.z * r);
  p.x += sin(uClock * 0.9 + h * 0.07) * h * 0.07; p.z += cos(uClock * 0.7 + h * 0.06) * h * 0.06;
  vQ = uv; vec4 w = modelMatrix * vec4(p, 1.0); vec3 n = normalize(vec3(position.x, 0.0, position.z)); vRim = abs(dot(n, normalize(cameraPosition - w.xyz))); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `precision highp float; varying vec2 vQ; varying float vRim; uniform float uClock, uPower, uSpin; uniform vec3 uTeam, uDust, uAmbUp, uSun; ${NOISE}
void main() { float a = vQ.x * 6.28318, s = uClock * uSpin; vec2 c = vec2(cos(a + s + vQ.y * 5.0), sin(a + s + vQ.y * 5.0));
  float n = fbm(vec2(c.x * 2.6 + vQ.y * 7.0, c.y * 2.6 - uClock * 1.5)) * 0.6 + vnoise(vec2(c.x * 6.0, c.y * 6.0) + vQ.y * 26.0) * 0.4;
  float k = smoothstep(0.34, 0.78, n), edge = smoothstep(0.0, 0.5, vRim) * smoothstep(1.0, 0.82, vQ.y) * smoothstep(0.0, 0.03, vQ.y);
  vec3 col = uDust * (uAmbUp * 1.3 + uSun * 0.16) * (0.5 + 0.9 * n) + uTeam * pow(k, 4.0) * 0.4;
  gl_FragColor = vec4(col, (0.42 + 0.58 * k) * edge * uPower); }`;
const DUST = [[0.4, 0.42, 0.36], [0.55, 0.45, 0.33], [0.3, 0.28, 0.42], [0.72, 0.36, 0.19], [0.75, 0.83, 0.92]]; // by floor

export class Twister extends Ending {
  get length() { return 15.2; }

  build() {
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.dust = DUST[this.app.arena.floor] || DUST[0];
    this.shells = [[1, 4.2], [0.72, 6.5], [1.22, 3]].map(([w, spin], i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 56, 60, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uClock: { value: 0 }, uGrow: { value: 0 }, uWide: { value: w }, uPower: { value: 0 }, uSpin: { value: spin }, uTeam: { value: new THREE.Color().fromArray(this.tc.flameEnd) }, uDust: { value: new THREE.Color().fromArray(this.dust) }, uAmbUp: U.uAmbUp, uSun: U.uSun } }));
      m.frustumCulled = false; m.renderOrder = 6 + (i === 1 ? 0 : 1); m.userData.w = w; this.group.add(m);
      return m;
    });
    this.holdLight();
    this.losers.forEach((o, i) => { o.a0 = Math.PI / 2 + i * 2.1; o.axis = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); });
    const ball = this.match.ball; ball.visible = true;
    this.load = this.losers.concat({ ball: true, a0: 0, axis: X }); // the ball goes up as well
  }

  // a point on the funnel's wall
  wall(a, h, k, out) { const b = bend(h, this.t), r = radius(h) * k; return out.set(Math.cos(a) * r + b[0], h, Math.sin(a) * r + b[1]); }

  play(t, dt) {
    const fx = this.match.effects, au = this.app.audio, k = this.side, L = this.winners[0], tc = this.tc;
    const grow = easeOut((t - 0.9) / 2.6), burst = t > TOPT, pow = smooth(0.9, 2.6, t) * (1 - smooth(TOPT, TOPT + 0.35, t));
    this.at(0.7, 'wind', () => au.cine('wind'));
    this.at(2.3, 'clean', () => this.hideCaption());
    for (const m of this.shells) {
      const u = m.material.uniforms; u.uClock.value = t; u.uGrow.value = grow; u.uPower.value = pow;
      u.uWide.value = m.userData.w * (0.35 + 0.65 * grow) * (1 + 2.5 * smooth(TOPT, TOPT + 0.35, t)); m.visible = pow > 0.01;
    }
    this.dim(1 - 0.5 * smooth(0.8, 3, t) * (1 - smooth(TOPT, TOPT + 0.5, t)));
    // dust, leaves and lightning
    if (!burst && t > 0.7) {
      for (let n = Math.round(dt * 240 * fx.mult * grow + Math.random()); n > 0; n--) {
        const a = rand(0, 6.283), h = Math.random() < 0.6 ? rand(0, 1.5) : rand(0, TALL * grow), r = radius(h) * rand(1, h < 2 ? 4 : 1.5), v = 14 + h * 0.3, b = bend(h, t), d = this.dust;
        fx.smoke.emit(Math.cos(a) * r + b[0], h + 0.2, Math.sin(a) * r + b[1], -Math.sin(a) * v - Math.cos(a) * 5, rand(1, 7), Math.cos(a) * v - Math.sin(a) * 5, rand(0.7, 1.5), rand(0.8, 1.5), rand(2.4, 5), [d[0], d[1], d[2], 0.5], [d[0], d[1], d[2], 0], 0.9, -1, rand(-2, 2), SHAPE.SMOKE);
      }
      if (t > 2.4 && Math.random() < dt * 3.2) {
        const h = rand(14, 40), a = rand(0, 6.283);
        fx.bolts.play(this.wall(a, h + 8, 1, new THREE.Vector3()), this.wall(a + 1.2, h - 12, 1.1, new THREE.Vector3()), mul(tc.flame, 3), 0.35, 3, 0.22);
        au.cine('zap');
      }
    }
    this.fire.p.set(0, 4, 0); this.fire.radius = 30; this.fire.col = mul(tc.flameEnd, burst ? 2.4 * Math.exp(-(t - TOPT)) : 1.1 * pow);

    // the losers: dragged in, carried round and up, then dropped
    const ball = this.match.ball;
    this.load.forEach((o, i) => {
      const t0 = 2.7 + i * 0.35, s = t - t0, p = o.ball ? ball.position : o.pos;
      if (s < 0) { const r = 9 - 1.2 * smooth(-1.6, 0, s) + (t > 1.6 ? Math.sin(t * 38 + i) * 0.03 : 0); p.set(Math.cos(o.a0) * r, o.ball ? 0.93 : 0.17, Math.sin(o.a0) * r); if (!o.ball) o.quat.setFromAxisAngle(Y, -o.a0); }
      else if (!burst) {
        const h = Math.min(26 + i * 4 + Math.sin(t * 1.7 + i) * 3, 0.2 + 2.1 * s * s + 3 * s), a = o.a0 + 1.1 * s + 0.42 * s * s;
        this.wall(a, h, 0.95 + (9 / radius(0) - 1) * (1 - easeOut(s / 1.3)) * 0.6, p); p.y = Math.max(p.y, 0.2);
        if (!o.ball) o.quat.setFromAxisAngle(o.axis, 4.5 * s).multiply(_q.setFromAxisAngle(Y, -o.a0));
        o.from = (o.from || new THREE.Vector3()).copy(p); o.fromQ = !o.ball && (o.fromQ || new THREE.Quaternion()).copy(o.quat);
      } else {
        // down in a ring round the middle, with two bounces
        const s2 = t - TOPT, T = 1.75 + i * 0.12, g = (2 * (o.from.y + 7 * T)) / (T * T), a = o.a0, rr = 12 + (i % 2) * 4, f = o.ball ? 0.93 : 0.17;
        let y = o.from.y + 7 * s2 - (g * s2 * s2) / 2; const u = clamp01(s2 / T);
        if (s2 > T) { const b = s2 - T, B = 0.75, C = 0.4; y = b < B ? 2.3 * (1 - Math.pow(b / B * 2 - 1, 2)) : b < B + C ? 0.6 * (1 - Math.pow((b - B) / C * 2 - 1, 2)) : 0; }
        p.set(o.from.x + (Math.cos(a) * rr - o.from.x) * u, f + Math.max(0, y), o.from.z + (Math.sin(a) * rr - o.from.z) * u);
        if (!o.ball) { _q.setFromAxisAngle(Y, -a + 0.6 * i); o.quat.setFromAxisAngle(o.axis, 5 * (1 - easeOut(s2 / (T + 0.9)))).multiply(_q); if (i % 2 === 0 && s2 > 0) o.quat.multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * smooth(0, T, s2))); if (i % 2 === 0) p.y += 0.42 * u; }
        this.at(TOPT + T, 'drop' + i, () => { au.cine('thud'); this.shake = Math.max(this.shake, 0.3); fx.waves.play(1, new THREE.Vector3(p.x, 0.15, p.z), 5, 0.5, [0.8, 0.8, 0.8], 0.7); });
      }
      if (o.ball) ball.rotation.set(t * 3, t * 2, 0); else this.pose(o, dt, { trail: false, ground: s < 0, spin: 0.3 });
    });
    this.at(2.7, 'lift', () => { this.app.arena.cheer(0.7); au.cine('whoosh'); });

    // the winners' other cars circle the storm; the leader goes in
    this.winners.slice(1).forEach((o, i) => {
      const a = i * 2.4 - 0.27 + (t - 4.8) * 0.95, run = smooth(LAND - 0.6, LAND + 1, t), r = 21;
      o.pos.set(Math.cos(a) * r, 0.17, Math.sin(a) * r); o.quat.setFromAxisAngle(Y, -a - 0.35); this.pose(o, dt, { boost: run < 0.5, steer: 0.5, slide: 0.4 });
    });
    if (t < IN) {
      const s = t - 3.7, u = clamp01(s / (IN - 3.7)); // from the goal line straight at it
      L.pos.set(k * (radius(0) + 0.3) * u, 0.17, -44 + 44 * u * (0.55 + 0.45 * u)); L.quat.setFromAxisAngle(Y, 0.05 * k);
      this.pose(L, dt, { boost: s > 0, slide: s > 0 ? 0.25 : 0 });
    } else if (t < TOPT) {
      const at = (q, out) => { const u = (q - IN) / (TOPT - IN), h = 0.2 + (TALL - 1) * (0.25 * u + 0.75 * u * u); this.wall((k > 0 ? 0 : Math.PI) + k * 3 * Math.PI * u * (1.15 - 0.15 * u), h, 1.02, out); };
      at(t, L.pos); at(t + 0.02, _f); _f.sub(L.pos).normalize();
      const b = bend(L.pos.y, t); _u.set(b[0] - L.pos.x, 0, b[1] - L.pos.z).normalize(); _u.lerp(Y, 1 - smooth(IN, IN + 0.5, t)); _u.addScaledVector(_f, -_u.dot(_f)).normalize(); _l.crossVectors(_u, _f);
      L.quat.setFromRotationMatrix(_m.makeBasis(_l, _u, _f));
      this.pose(L, dt, { boost: true, ground: false, steer: -0.4 * k });
      this.leave = (this.leave || new THREE.Vector3()).copy(L.pos); this.leaveQ = (this.leaveQ || new THREE.Quaternion()).copy(L.quat);
    } else {
      // thrown out over the top, a lazy flip, and down onto the centre spot
      const s = t - TOPT, T = LAND - TOPT, u = clamp01(s / T), g = (2 * (this.leave.y + 12 * T)) / (T * T), slide = clamp01((t - LAND) / 1.3);
      L.pos.set(this.leave.x * (1 - u), Math.max(0.17, this.leave.y + 12 * s - (g * s * s) / 2), this.leave.z + (-1 - this.leave.z) * u - 7 * easeOut(slide));
      _q.setFromAxisAngle(Y, Math.PI - k * 0.9 * easeOut(slide)).multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI * 2 * smooth(0.1, 0.9, u)));
      L.quat.copy(this.leaveQ).slerp(_q, smooth(0, 0.35, u));
      this.pose(L, dt, { boost: s < 0.7, ground: u >= 1, slide: u >= 1 ? 1 - slide : 0, steer: u >= 1 && slide < 1 ? 0.7 : 0 });
      this.at(LAND, 'land', () => { au.cine('land'); this.shake = 0.6; this.shell(L.pos, 160, 18, 0.8, 0.18, mul(tc.flame, 3.5), mul(tc.flameEnd, 1, 0), true); });
      this.at(LAND + 1.3, 'score', () => this.showScore(this.match.scores, 'side'));
      if (t > LAND && t < LAND + 1.6) fx.pyro(this.app.arena.pyroPoints, this.win, dt);
    }
    this.at(TOPT, 'burst', () => {
      const p = this.leave.clone(); au.cine('blast'); this.flash('#fff', 0.5, 0.02, 0.03, 0.4);
      for (const h of [6, 16, 27, 38, 46]) { const c = this.wall(0, h, 0, new THREE.Vector3()); this.shell(c, 260, 18 + h * 0.5, 2.2, 0.35, mul(h % 4 ? [1, 0.6, 0.18] : tc.flame, 2.4), mul(tc.flameEnd, 1.2, 0)); }
      fx.waves.play(1, p, 46, 0.9, tc.flame, 1.4);
      this.app.arena.celebrate(this.win); this.app.arena.cheer(1); this.shake = 0.8;
    });
    // paper settles over everything
    if (t > TOPT + 0.3 && t < TOPT + 4.4) for (let n = Math.round(dt * 150 * fx.mult + Math.random()); n > 0; n--) { const c = Math.random() < 0.6 ? tc.flameEnd : [0.9, 0.9, 0.9]; fx.smoke.emit(rand(-24, 24), rand(10, 24), rand(-24, 24), rand(-2, 2), -1.5, rand(-2, 2), 4.5, 0.12, 0.12, [c[0], c[1], c[2], 1], [c[0], c[1], c[2], 1], 0.6, 0.8, rand(-8, 8), SHAPE.SHARD); }
    this.revs(t > 3.7 && t < TOPT + 0.6, 2000 + Math.max(0, t - IN) * 200, 0);

    // where we watch from
    const x = L.pos.x, y = L.pos.y, z = L.pos.z;
    if (t < 3.9) { const u = smooth(0, 3.9, t); this.aim(-k * (19 - 3 * u), 1.3 + 0.8 * u, -21 + 2 * u, 0, 2 + 11 * u, 0); }
    else if (t < 5.1) this.aim(x + k * 2.6, 1.3, z - 6, x, 3.5, z + 8);
    else if (t < 6.3) this.aim(k * 9, 1.1, -9.5, x * 0.7, 1.2 + y * 0.9, z * 0.7);
    else if (t < TOPT) { const a = Math.atan2(z, x) - k * 0.35, r = Math.hypot(x, z) + 9.5 + 4 * smooth(7.8, TOPT, t); this.aim(Math.cos(a) * r, y + 2.2, Math.sin(a) * r, x * 0.8, y + 0.4, z * 0.8); }
    else if (t < TOPT + 1.15) { const u = t - TOPT; this.aim(-k * 14, 44 + 14 * u, -34, x * 0.7, y - 3, z * 0.7); }
    else if (t < LAND - 0.3) this.aim(x + k * 5, y + 2.6, z - 7.5, x, y - 0.4, z);
    else { const u = smooth(LAND - 0.3, this.length, t); this.aim(k * (2.2 - 1.6 * u), 0.75 + 0.35 * u, -15.6 + 1.6 * u, x - 1.7 * u, Math.max(1.5, y * 0.95), z * 0.4); }
  }

  afterArena(t) { this.app.arena.openRoof(smooth(1, 3.4, t)); }
}
