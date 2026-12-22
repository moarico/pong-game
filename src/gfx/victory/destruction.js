// The hole in the sky, and the cars, towers and debris it pulls in.
import * as THREE from 'three';
import { S, TEAM_COLORS } from '../../config.js';
import { BlackHole } from '../blackHole.js';
import { clamp01, BH_POS, BH_R0, litMaterial } from './shared.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export const destruction = {
  // ------------------------------------------------------------------ black hole, cars, debris
  buildBlackHole() {
    this.bhPos = this.P(...BH_POS);
    this.bh = new BlackHole({ segments: this.quality === 'low' ? 0.6 : 1 });
    this.bh.group.position.copy(this.bhPos).multiplyScalar(S);
    this.bh.group.scale.setScalar(BH_R0 * S);
    // tilt the disk toward the wide shot's camera so it is seen at a Gargantua-like angle
    const toCam = _v.set(-560, 0, this.s * -260).sub(_w.copy(this.bhPos).multiplyScalar(S).setY(0)).normalize();
    this.bh.group.quaternion.setFromUnitVectors(UP, _w.copy(UP).addScaledVector(toCam, 0.3).normalize());
    this.bh.u.uI.value = 0.6;
    this.bh.u.uGlow.value = 0.6;
    this.group.add(this.bh.group);
    this.bhR = BH_R0;
    this.tEnd = this.timeAt(this.totalLen);
    this.fallDur = 1.25;
    this.tBoom = this.tEnd + this.fallDur;
    this.tSuck = this.tBoom + 0.55;
    this.tSpace = this.tSuck + 5.6;
    // the city's towers, one entry each, for when the hole pulls them in
    this.bMats = [];
    for (const mesh of this.cine.towers) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, _m); this.bMats.push({ mesh, i, m: _m.clone() }); }
  },

  stageCars() {
    const m = this.match;
    const s = this.s;
    this.carState = { team: this.team, vel: new THREE.Vector3(), boosting: false, supersonic: false, demolished: false, steerVisual: 0, wheelSpin: 0, wheelDist: [17, 17, 17, 17], onGround: true };
    // everybody else lines the run-up to the goal
    const others = m.players.filter((p) => p !== this.champ);
    others.forEach((p, i) => {
      const side = p.car.team === this.team ? 1 : -1;
      const row = Math.floor(i / 2);
      const x = side * (700 + (i % 2) * 260);
      const z = s * (2300 + row * 1300 + (i % 2) * 400);
      p.model.root.position.set(x * S, 17 * S, z * S);
      p.model.root.quaternion.setFromAxisAngle(UP, Math.atan2(-x, 0));
      p.model.root.scale.setScalar(S);
      p.model.jet.visible = false;
      p.model.root.visible = true;
    });
    m.ballModel.marker.visible = false;
    this.app.arena.clearGround();
    m.players.forEach((p, i) => { if (p !== this.champ) this.app.arena.ground(i, _v.copy(p.model.root.position).divideScalar(S), 1, 0, 0.44, 0.98, 17); });
    this.champSlot = m.players.indexOf(this.champ);
    // ball sits off to the side
    this.ballWasVisible = m.ball.visible;
    m.ball.visible = true;
    m.ball.position.set(-1900 * S, 93 * S, s * 3200 * S);
    this.champ.model.root.visible = true;
    this.champ.model.root.scale.setScalar(S);
    this.frame = { p: new THREE.Vector3(), T: new THREE.Vector3(), U: new THREE.Vector3(), R: new THREE.Vector3() };
    this.camFrame = { p: new THREE.Vector3(), T: new THREE.Vector3(), U: new THREE.Vector3(), R: new THREE.Vector3() };
    this.carPos = new THREE.Vector3();
    this.carQuat = new THREE.Quaternion();
    this.placeChamp(0, 0);
  },

  buildDebris() {
    const low = this.quality === 'low';
    const n = low ? 180 : 420;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = litMaterial({});
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    mesh.frustumCulled = false;
    const col = new THREE.Color();
    const s = this.s;
    this.debris = [];
    for (let i = 0; i < n; i++) {
      const kind = Math.random();
      const d = { p0: new THREE.Vector3(), size: new THREE.Vector3(), axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 2 + Math.random() * 6 };
      if (kind < 0.45) {
        // turf ripped out of the field
        d.p0.set((Math.random() * 2 - 1) * 38, 0.3, (Math.random() * 2 - 1) * 48);
        d.size.set(1.5 + Math.random() * 4, 0.4 + Math.random() * 0.6, 1.5 + Math.random() * 4);
        col.setRGB(0.07 + Math.random() * 0.05, 0.16 + Math.random() * 0.08, 0.04);
      } else if (kind < 0.8) {
        // chunks of the stands, seats and all
        const a = Math.random() * Math.PI * 2;
        const r = 1 + Math.random() * 0.45;
        d.p0.set(Math.cos(a) * 52 * r, 8 + Math.random() * 30, Math.sin(a) * 63 * r);
        d.size.set(1 + Math.random() * 5, 0.8 + Math.random() * 3, 1 + Math.random() * 5);
        const seat = Math.random();
        if (seat < 0.3) col.setHex(TEAM_COLORS[d.p0.z * s > 0 ? this.target : this.team].main).multiplyScalar(0.5);
        else col.setRGB(0.2, 0.21, 0.23);
      } else {
        // lights, ad boards, anything
        d.p0.set((Math.random() * 2 - 1) * 70, Math.random() * 50, (Math.random() * 2 - 1) * 90);
        d.size.set(0.3 + Math.random() * 2, 0.3 + Math.random() * 2, 0.3 + Math.random() * 2);
        col.setRGB(0.5 + Math.random() * 0.5, 0.5, 0.5);
      }
      d.t0 = Math.random() * 3.6;
      d.dur = 2.2 + Math.random() * 1.8;
      d.swirl = 1.5 + Math.random() * 2.5;
      d.lift = 8 + Math.random() * 25;
      this.debris.push(d);
      mesh.setColorAt(i, col);
      mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    }
    mesh.instanceColor.needsUpdate = true;
    mesh.visible = false;
    this.debrisMesh = mesh;
    this.group.add(mesh);
  },

  // pulled into the hole: start point p0 (m), progress u 0..1; returns scale factor
  suckPos(p0, u, swirl, lift, out) {
    const B = _w.copy(this.bhPos).multiplyScalar(S);
    const rel = _v.copy(p0).sub(B);
    const r0 = rel.length();
    const f = Math.pow(u, 1.7);
    const hR = this.bhR * S;
    const r = r0 * (1 - f) + hR * 0.6 * f;
    const ang = swirl * Math.pow(u, 2.4);
    const c = Math.cos(ang), sn = Math.sin(ang);
    const x = rel.x * c + rel.z * sn, z = -rel.x * sn + rel.z * c;
    out.set(x, rel.y, z).multiplyScalar(r / r0).add(B);
    out.y += lift * Math.sin(Math.PI * Math.min(1, u * 1.5)) * (1 - u);
    return clamp01((r - hR * 0.75) / (hR * 1.2));
  },

  updateSuck(ts) {
    const match = this.match;
    const app = this.app;
    if (this.once('suck')) {
      app.audio.cine('drone');
      this.debrisMesh.visible = true;
      // capture start positions of everything loose
      this.loose = [];
      for (const p of match.players) {
        if (p === this.champ) continue;
        this.loose.push({ s: S, obj: p.model.root, p0: p.model.root.position.clone(), q0: p.model.root.quaternion.clone(), t0: 0.2 + Math.random() * 1.2, dur: 2.4 + Math.random(), axis: new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(), spin: 3 + Math.random() * 4, swirl: 2 + Math.random() * 2, lift: 15 });
      }
      this.loose.push({ s: match.ballModel.size, obj: match.ball, p0: match.ball.position.clone(), q0: match.ball.quaternion.clone(), t0: 0.1, dur: 2.6, axis: new THREE.Vector3(1, 0, 0), spin: 6, swirl: 2.5, lift: 20 });
      const B = _v.copy(this.bhPos).multiplyScalar(S);
      this.bStart = this.bMats.map(({ mesh, i, m }) => {
        const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
        m.decompose(pos, quat, scl);
        const d = pos.distanceTo(B);
        return {
          mesh, i, pos, quat, scl, t0: 0.6 + (d / 900) * 2.6 + Math.random() * 0.5, dur: 2.4 + Math.random() * 1.2,
          axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spin: 0.6 + Math.random() * 1.6, swirl: 1 + Math.random() * 2,
        };
      });
    }
    this.app.arena.clearGround();
    if (this.app.arena.pitch.shell) this.app.arena.pitch.shell.visible = false;
    // debris chunks
    const mesh = this.debrisMesh;
    const tmp = this._tmp || (this._tmp = new THREE.Vector3());
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      const u = clamp01((ts - d.t0) / d.dur);
      if (u <= 0 || u >= 1) { mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      const k = this.suckPos(d.p0, u, d.swirl, d.lift, tmp);
      _q.setFromAxisAngle(d.axis, d.spin * (ts - d.t0));
      _s.copy(d.size).multiplyScalar(k * Math.min(1, u * 8));
      mesh.setMatrixAt(i, _m.compose(tmp, _q, _s));
    }
    mesh.instanceMatrix.needsUpdate = true;
    // cars and the ball
    for (const l of this.loose) {
      const u = clamp01((ts - l.t0) / l.dur);
      if (u <= 0) continue;
      const k = this.suckPos(l.p0, u, l.swirl, l.lift, tmp);
      l.obj.position.copy(tmp);
      _q.setFromAxisAngle(l.axis, l.spin * (ts - l.t0) * u);
      l.obj.quaternion.copy(l.q0).premultiply(_q);
      l.obj.scale.setScalar(Math.max(0.001, k) * l.s);
      l.obj.visible = u < 1;
    }
    // the city
    for (const b of this.bStart) {
      const u = clamp01((ts - b.t0) / b.dur);
      if (u <= 0) continue;
      const k = this.suckPos(b.pos, u, b.swirl, 0, tmp);
      _q.setFromAxisAngle(b.axis, b.spin * (ts - b.t0)).multiply(b.quat);
      _s.copy(b.scl).multiplyScalar(k);
      b.mesh.setMatrixAt(b.i, _m.compose(tmp, _q, _s));
    }
    for (const m of this.cine.towers) m.instanceMatrix.needsUpdate = true;
    // finally the stadium itself rips off the ground
    const ua = clamp01((ts - 2.4) / 2.9);
    if (ua > 0) {
      const arena = this.cine.arena;
      const k = this.suckPos(_s.set(0, 0, 0), ua, 1.2, 30, tmp);
      arena.position.copy(tmp);
      arena.quaternion.setFromAxisAngle(_v.set(1, 0, 0.4).normalize(), -this.s * 1.4 * ua * ua);
      arena.scale.setScalar(Math.max(0.001, k));
      arena.visible = k > 0.002;
      if (this.once('arenaGo')) app.audio.cine('tear');
    }
  },
};
