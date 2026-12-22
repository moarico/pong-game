// Camera moves for the stadium half of the finale.
import * as THREE from 'three';
import { S } from '../../config.js';
import { clamp01, smooth, easeOutCubic } from './shared.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export const camera = {
  updateCamera(t, dt) {
    const cam = this.camera;
    const s = this.s;
    const pos = this.camPos, look = this.camLook;
    let up = UP;
    let snap = false;
    if (t < 3.7) {
      // establishing shot: the goal opens and the road shoots into the sky
      const u = t / 3.7;
      pos.set(430 - 120 * u, 200 - 30 * u, s * (300 + 380 * u)).multiplyScalar(S);
      const goal = _v.set(0, 380, s * 6000);
      const front = this.frameAt(this.groundLen + this.reveal.value, this.camFrame).p;
      const k1 = smooth(1.2, 2.6, t);
      look.copy(goal).lerp(front, k1 * 0.85).lerp(this.bhPos, smooth(2.7, 3.6, t) * 0.8).multiplyScalar(S);
      snap = !this.camInit;
    } else if (t < this.tEnd - 0.3) {
      // chase cam along the road
      if (this.once('chaseCut')) snap = true;
      const sd = this.driveDist(t);
      const f = this.frameAt(sd - 560, this.camFrame);
      _v.copy(f.p).addScaledVector(f.U, 200);
      pos.copy(_v).multiplyScalar(S);
      look.copy(this.carPos).addScaledVector(this.frame.T, 900).addScaledVector(this.frame.U, 60).multiplyScalar(S);
      up = this.camUpTarget || (this.camUpTarget = new THREE.Vector3());
      up.copy(f.U);
    } else if (t < this.tSuck) {
      // side-on: off the end of the road and down into the hole
      if (this.once('sideCut')) {
        snap = true;
        const E = this.roadEnd.p;
        const side = _w.crossVectors(this.roadEnd.T, UP).normalize();
        this.sidePos = E.clone().lerp(this.bhPos, 0.45).addScaledVector(side, 6800).add(_v.set(0, 1300, 0)).addScaledVector(this.roadEnd.T, -1800);
        this.sideLook = E.clone().lerp(this.bhPos, 0.55);
      }
      const u = clamp01((t - this.tEnd + 0.3) / (this.tBoom - this.tEnd + 0.3));
      pos.copy(this.sidePos).lerp(this.sideLook, u * 0.25);
      // recoil from the blast
      pos.addScaledVector(_v.subVectors(this.sidePos, this.sideLook), 1.2 * easeOutCubic(clamp01((t - this.tBoom) / 0.55)));
      pos.multiplyScalar(S);
      look.copy(this.sideLook).multiplyScalar(S);
    } else {
      // wide: the hole pulls the stadium apart; slowly pull back toward space
      if (this.once('wideCut')) snap = true;
      const u = clamp01((t - this.tSuck) / (this.tSpace - this.tSuck));
      const L = _w.set(0, 90, s * 170);
      const C0 = _v.set(-560, 420, s * -260);
      pos.copy(C0).sub(L).multiplyScalar(1 + 1.2 * u * u).add(L);
      pos.y += 300 * u * u;
      look.copy(L).lerp(_w.set(0, 140, s * 300), u);
    }
    if (snap || !this.camInit) {
      this.camInit = true;
      this.camUp.copy(up);
    } else {
      this.camUp.lerp(up, 1 - Math.exp(-dt * 6)).normalize();
    }
    this.shake = Math.max(0, this.shake - dt * 0.9);
    const suckShake = t > this.tSuck ? 0.25 + 0.35 * clamp01((t - this.tSuck) / 4) : 0;
    const sh = Math.max(this.shake, suckShake);
    cam.position.copy(pos);
    if (sh > 0) {
      const k = 0.006 * sh * pos.distanceTo(look);
      cam.position.x += (Math.random() - 0.5) * k;
      cam.position.y += (Math.random() - 0.5) * k;
      cam.position.z += (Math.random() - 0.5) * k;
    }
    cam.up.copy(this.camUp);
    cam.lookAt(look);
  },
};
