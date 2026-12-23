// Draws one frame of a match: cars, ball, cameras, sound and HUD.
import * as THREE from 'three';
import { S, DT } from '../config.js';
import { restY } from '../physics/ball.js';
import { ITEMS } from '../physics/modes.js';
import { TireMarks } from '../gfx/tireMarks.js';
import { BALL_COL, NEUTRAL, SPIKE_ITEM, itemKey } from './shared.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _bp = new THREE.Vector3(), _bq = new THREE.Quaternion(), _f = new THREE.Vector3();

export const render = {
  facing(q) { _f.set(0, 0, 1).applyQuaternion(q); const l = Math.hypot(_f.x, _f.z) || 1; return [_f.x / l, _f.z / l]; },

  // pos in uu; the seams glow in the colour of the team that touched it last
  updateBall(dt, pos, speed, last) {
    const w = this.world, m = w.mode;
    let t = last ? last.team : -1;
    if (m && m.name === 'heatseeker' && this.state !== 'replay') t = m.team;
    this.ballModel.update(dt, pos, speed, t < 0 ? NEUTRAL : BALL_COL[t], w.ball.iceTimer > 0);
    this.app.arena.ground(8, pos, 1, 0, 0.35 * this.ballModel.size, 0.35 * this.ballModel.size, restY(), this.ball.visible);
  },

  renderFrame(dt) {
    const app = this.app;
    const alpha = this.acc / DT;
    const wb = this.world.ball;
    _bp.lerpVectors(wb.prevPos, wb.pos, alpha);
    _bq.slerpQuaternions(wb.prevQuat, wb.quat, alpha);
    this.ball.position.copy(_bp).multiplyScalar(S);
    this.ball.quaternion.copy(_bq);
    if (this.ball.visible) this.effects.ballTrail(wb, _bp);
    this.updateBall(dt, _bp, wb.vel.length(), wb.lastTouch);
    const carPos = [];
    this.players.forEach((p, i) => {
      const c = p.car;
      _p.lerpVectors(c.prevPos, c.pos, alpha);
      _q.slerpQuaternions(c.prevQuat, c.quat, alpha);
      p.ipos = (p.ipos || new THREE.Vector3()).copy(_p);
      p.iquat = (p.iquat || new THREE.Quaternion()).copy(_q);
      p.model.update(c, _p, _q, dt);
      app.arena.ground(i, _p, ...this.facing(_q), 0.44, 0.98, 17, !c.demolished);
      const skid = this.state === 'replay' ? 0 : TireMarks.skid(c);
      this.tireMarks.update(c, _p, _q, skid);
      this.effects.dirt(c, _p, _q, skid, dt, app.arena.floor);
      this.effects.carTrail(c, _p, _q, dt, p.model.look);
      carPos.push({ car: c, pos: p.ipos, name: p.name });
    });
    // cameras
    if (this.onPodium) this.podiumCamera(dt);
    else {
      const mapCars = this.players.map((p) => {
        _p.set(0, 0, 1).applyQuaternion(p.iquat);
        return { car: p.car, x: p.ipos.x, y: p.ipos.y, z: p.ipos.z, fx: _p.x, fz: _p.z, team: p.car.team, demolished: p.car.demolished, own: false };
      });
      for (const p of this.humans) {
        const v = p.view;
        for (const m of mapCars) m.own = m.car === p.car;
        const c = p.controls || {};
        v.rig.update(dt, p.car, p.ipos, p.iquat, this.ball.visible ? _bp : null, c.lookX || 0, c.lookY || 0);
        app.hud.setBoost(p.viewIndex, p.car.boost);
        if (this.gameMode === 'spikerush') app.hud.setItem(p.viewIndex, wb.attachedTo === p.car ? { item: 'spikeball', active: false, frac: 1 } : null, SPIKE_ITEM, itemKey(p.device));
        if (this.gameMode === 'rumble') app.hud.setItem(p.viewIndex, this.world.mode.status(p.car), ITEMS, itemKey(p.device));
        app.hud.updatePlates(p.viewIndex, v.camera, carPos, p.car);
        app.hud.setCamMode(p.viewIndex, v.rig.ballCam);
        app.hud.updateBallArrow(p.viewIndex, v.camera, this.ball.visible ? this.ball.position : null);
        if (app.settings.minimap) app.hud.updateMinimap(p.viewIndex, mapCars, this.ball.visible ? _bp : null, this.world.pads, mapCars.find((m) => m.car === p.car), dt);
      }
      this.humans.forEach((p, i) => {
        const c = p.car;
        app.audio.updateEngine(this.engines[i], c.vel.length(), c.input.throttle, c.boosting, c.onGround, !c.demolished && !c.frozen, Math.abs(c.slip));
      });
      app.hud.setScore(this.scores[0], this.scores[1]);
      app.hud.setClock(this.clock, this.overtime, this.unlimited);
      app.hud.update(dt);
    }
    if (this.modeFx) this.modeFx.update(dt, this.players, this.ballModel, _bp);
    this.tireMarks.flush();
    // stadium screens + fire jets during the goal celebration
    const celebrating = this.state === 'goal';
    if (celebrating && this.stateT > 1.2) this.effects.pyro(app.arena.pyroPoints[this.goalOf], this.goalTeam, dt);
    app.arena.setScreens(this.scores[0], this.scores[1], this.clockText(), celebrating ? (this.goalTeam === 0 ? 'blue' : 'orange') : null, celebrating ? this.goalInfo.who.toUpperCase() : '');
    this.effects.update(dt, (this.onPodium ? this.replayView : this.views[0]).camera);
    app.arena.update(dt);
    app.gfx.render();
  },

  // used while paused: keep drawing the frozen frame
  renderPaused() {
    this.app.gfx.render();
  },
};
