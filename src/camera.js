import * as THREE from 'three';
import { groundHeight, clampCamera } from './ground.js';

const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

// Critically damped spring (implicit, stable at any frame time).
function spring(state, target, omega, dt) {
  const f = 1 + 2 * dt * omega;
  const oo = omega * omega;
  const hoo = dt * oo;
  const hhoo = dt * hoo;
  const det = 1 / (f + hhoo);
  const x = (f * state.x + dt * state.v + hhoo * target) * det;
  const v = (state.v + hoo * (target - state.x)) * det;
  state.x = x;
  state.v = v;
}

// Third-person camera that trails the samurai: firm sideways, soft vertically so
// jumps float instead of jolting the view.
export class CameraRig {
  constructor(camera, yaw, pitch) {
    this.camera = camera;
    this.yaw = yaw; // look direction = (-sin yaw, 0, -cos yaw)
    this.pitch = pitch; // positive looks down on the samurai
    this.dist = 3.5;
    this.baseDist = 3.5;
    this.shoulder = 0.42; // over-the-shoulder offset: he stands left of centre
    this.fov = 44;
    this.aspect = 1;
    this.tx = { x: 0, v: 0 };
    this.ty = { x: 0, v: 0 };
    this.tz = { x: 0, v: 0 };
    this.ready = false;
    this.look = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.trauma = 0;
    this.shakeT = 0;
    this.combat = 0;
    // Boss fights: a point to keep in view, a wider stance, a tilt toward tall foes.
    this.focus = null;
    this.focusW = 0;
    this.focusAmt = 0;
    this.lookIdle = 0;
    this.extraDist = 0;
    this.extraFov = 0;
    this.pitchBias = 0;
    // How far out the camera may stand (1 = all the way): walls and pillars pull it
    // in, quickly; it eases back out slowly once they are clear.
    this.reach = 1;
    // The foe's head: the view tips up as far as it takes to keep it in frame,
    // but never so far that the samurai's feet leave the bottom.
    this.headPoint = null;
    this.tilt = 0;
    this.want = new THREE.Vector3();
  }

  // Screen shake from blows and impacts (amount ~0.2 light .. 1 huge).
  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount * 0.6);
  }

  update(dt, player, input, fight = 0) {
    const [lx, ly] = input.consumeLook();
    this.yaw -= lx;
    this.pitch = Math.min(1.1, Math.max(-0.42, this.pitch + ly));
    // Keep the boss in view: turn toward it gently whenever the player leaves the camera alone.
    this.focusAmt = damp(this.focusAmt, this.focus ? this.focusW : 0, 1.5, dt);
    if (this.focus && this.focusAmt > 0.01) {
      const p = player.renderPos;
      const dx = this.focus.x - p.x;
      const dz = this.focus.z - p.z;
      this.lookIdle = Math.abs(lx) + Math.abs(ly) > 1e-4 ? 0 : this.lookIdle + dt;
      if (Math.hypot(dx, dz) > 1.5) {
        const want = Math.atan2(-dx, -dz);
        const k = 1 - Math.exp(-dt * 2.2 * this.focusAmt * smoothstep(0.5, 1.4, this.lookIdle));
        let d = want - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += d * k;
      }
    }

    const p = player.renderPos;
    // Track the ground under his feet and only part of a jump, so leaps rise
    // through the frame instead of dragging the whole view up and down.
    const ground = groundHeight(p.x, p.z);
    const air = Math.max(0, p.y - ground);
    const goalY = ground + 1.45 + air * 0.72 + (this.extraY || 0);
    if (!this.ready) {
      this.tx.x = p.x;
      this.ty.x = goalY;
      this.tz.x = p.z;
      this.ready = true;
    }
    spring(this.tx, p.x, 11, dt);
    spring(this.tz, p.z, 11, dt);
    spring(this.ty, goalY, 9, dt);

    const speed = Math.hypot(player.vel.x, player.vel.z);
    const run = smoothstep(2.4, 5.2, speed);
    // In a fight, pull back and up a little so the foes stay in view.
    this.combat = damp(this.combat, fight, 1.6, dt);
    this.dist = damp(this.dist, this.baseDist + run * 0.6 + this.combat * 0.9 + this.extraDist, 2.2, dt);
    // Portrait screens get a taller view so the sides are not cropped away.
    const baseFov = this.aspect >= 1 ? 44 : Math.min(74, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(22)) / this.aspect)) * 0.8);
    this.fov = damp(this.fov, baseFov + run * 4 + this.combat * 2 + this.extraFov, 2.5, dt);

    const pitch = this.pitch + this.combat * 0.07;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    this.look.set(-Math.sin(this.yaw) * cp, -sp, -Math.cos(this.yaw) * cp);
    this.target.set(this.tx.x, this.ty.x, this.tz.x);
    const cam = this.camera;
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const offset = this.shoulder * Math.min(1, this.aspect) * (1 - this.combat * 0.3);
    this.aim.copy(this.target).addScaledVector(this.right, offset);
    cam.position.copy(this.aim).addScaledVector(this.look, -this.dist);
    this.want.copy(cam.position);
    clampCamera(this.aim, cam.position, true);
    const full = this.want.distanceTo(this.aim);
    const reach = full > 1e-4 ? cam.position.distanceTo(this.aim) / full : 1;
    this.reach = damp(this.reach, reach, reach < this.reach ? 16 : 2.5, dt);
    cam.position.lerpVectors(this.aim, this.want, this.reach);
    // Whatever the easing, never inside a wall or a pillar.
    clampCamera(this.aim, cam.position, false);
    const minY = groundHeight(cam.position.x, cam.position.z) + 0.45;
    if (cam.position.y < minY) cam.position.y = minY;
    cam.lookAt(this.aim);
    // Tall foes: tilt the view up without dropping the camera to the floor.
    if (this.pitchBias && this.focusAmt > 0.01) cam.rotateX(-this.pitchBias * this.focusAmt);
    {
      let want = 0;
      if (this.focus && this.headPoint && this.focusAmt > 0.01) {
        const half = THREE.MathUtils.degToRad(this.fov) / 2;
        const c = cam.position;
        cam.getWorldDirection(this.want);
        const now = Math.asin(Math.max(-1, Math.min(1, this.want.y)));
        const hx = this.headPoint.x - c.x;
        const hz = this.headPoint.z - c.z;
        const inFront = hx * this.want.x + hz * this.want.z > 0;
        const head = Math.atan2(this.headPoint.y + 0.6 - c.y, Math.max(1.5, Math.hypot(hx, hz)));
        const feet = Math.atan2(p.y - 0.1 - c.y, Math.max(0.5, Math.hypot(p.x - c.x, p.z - c.z)));
        if (inFront) want = Math.max(0, Math.min(head - half * 0.66 - now, feet + half * 0.94 - now)) * this.focusAmt;
      }
      this.tilt = damp(this.tilt, want, 3.2, dt);
      if (this.tilt > 1e-3) cam.rotateX(this.tilt);
    }
    // Shake: smooth noise, scaled by trauma squared, decaying in real time.
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    if (this.trauma > 0.001) {
      this.shakeT += dt;
      const k = this.trauma * this.trauma;
      const n = (f, o) => Math.sin(this.shakeT * f + o) * 0.6 + Math.sin(this.shakeT * f * 2.3 + o * 1.7) * 0.4;
      cam.position.addScaledVector(this.right, n(37, 1) * 0.07 * k);
      cam.position.y += n(41, 4) * 0.06 * k;
      cam.rotateZ(n(29, 7) * 0.035 * k);
      cam.rotateX(n(33, 2) * 0.02 * k);
    }
    if (Math.abs(cam.fov - this.fov) > 1e-3) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}
