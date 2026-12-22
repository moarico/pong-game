// Snow Day puck, Spike Rush and mutators.
import * as THREE from 'three';
import * as C from '../src/config.js';
import { World } from '../src/physics/world.js';
import { Car } from '../src/physics/car.js';
import { createMode } from '../src/physics/modes.js';
import { predictBall } from '../src/physics/ball.js';
import { arenaDist } from '../src/arena.js';

let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'ok' : 'FAIL'} | ${msg}`); if (!c) fails++; };
const run = (w, sec, fn) => { for (let i = 0; i < sec * 120; i++) { if (fn) fn(i / 120); w.step(C.DT); } };
const make = (mode, mut) => {
  C.setRules(mut, mode);
  const w = new World();
  const a = w.addCar(new Car(0)), b = w.addCar(new Car(1));
  a.place(0, -2500, 0); b.place(3000, 3000, 0);
  w.ball.reset(); w.ball.frozen = false;
  w.mode = createMode(w, mode, []);
  return { w, a, b };
};

{ // puck rests flat, slides far, stays inside
  const { w } = make('snowday');
  run(w, 1);
  ok(Math.abs(w.ball.pos.y - C.BALL.puckH) < 2, `puck rests flat (y ${w.ball.pos.y.toFixed(1)})`);
  w.ball.vel.set(300, 0, 1500);
  run(w, 2);
  ok(w.ball.pos.z > 2300 && w.ball.pos.y < 60, `puck glides on the ice (${w.ball.pos.z.toFixed(0)} uu in 2 s)`);
  let worst = 1e9, up = 0;
  for (let k = 0; k < 40; k++) {
    w.ball.reset(); w.ball.frozen = false; w.ball.pos.set((Math.random() - 0.5) * 5000, 900, (Math.random() - 0.5) * 6000);
    w.ball.vel.set((Math.random() - 0.5) * 7000, (Math.random() - 0.5) * 3000, (Math.random() - 0.5) * 7000);
    w.ball.angVel.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
    run(w, 14, () => { worst = Math.min(worst, arenaDist(w.ball.pos.x, w.ball.pos.y, w.ball.pos.z)); });
    if (!Number.isFinite(w.ball.pos.x + w.ball.vel.x + w.ball.quat.x)) { worst = -1e9; break; }
    if (Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(w.ball.quat).y) > 0.98) up++;
  }
  ok(worst > 5, `thrown puck never leaves the rink (closest ${worst.toFixed(0)})`);
  ok(up >= 30, `puck settles flat (${up}/40)`);
}
{ // car hits puck
  const { w, a } = make('snowday');
  a.place(0, -1500, 0);
  run(w, 2.2, () => { a.input.throttle = 1; a.input.boost = true; });
  ok(w.ball.vel.z > 1500 && w.ball.lastTouch === a, `car drives the puck forward (${w.ball.vel.z.toFixed(0)} uu/s)`);
  const out = []; const t = performance.now(); for (let i = 0; i < 20; i++) predictBall(w.ball, 3.5, 1 / 60, out);
  ok((performance.now() - t) / 20 < 4, `puck prediction cost ${((performance.now() - t) / 20).toFixed(2)} ms`);
}
{ // spike rush
  const { w, a, b } = make('spikerush');
  run(w, 2);
  ok(w.mode.armed, 'spikes come out after a moment');
  a.place(0, -700, 0);
  run(w, 1.2, () => { a.input.throttle = 1; });
  ok(w.ball.attachedTo === a, 'ball sticks to the first car that touches it');
  a.input.throttle = 0; b.place(a.pos.x, a.pos.z + 500, Math.PI);
  let dropped = false; // looked at right then: the attacker may pick the loose ball up afterwards
  run(w, 1, () => { b.input.throttle = 1; if (a.demolished && !w.ball.attachedTo) dropped = true; });
  ok(a.demolished && dropped, 'an opponent touching the carrier demolishes it');
  const s = make('spikerush'); run(s.w, 2); s.a.place(0, -700, 0); run(s.w, 1.2, () => { s.a.input.throttle = 1; });
  s.a.input.useItem = true; run(s.w, 0.05);
  ok(!s.w.ball.attachedTo, 'item button drops the ball');
}
{ // mutators
  let m = make('soccar', { gravity: 0.5, ballSize: 1.9, bounce: 0.97 });
  ok(C.GRAVITY === 325 && m.w.ball.pos.y > 170, 'low gravity and gigantic ball apply');
  m.w.ball.pos.set(0, 1200, 0); let peak = 0, down = false;
  run(m.w, 5, () => { if (m.w.ball.vel.y > 100) down = true; if (down) peak = Math.max(peak, m.w.ball.pos.y); });
  ok(peak > 900, `super bouncy ball returns to ${peak.toFixed(0)}`);
  m = make('soccar', { boost: 'unlimited' });
  run(m.w, 3, () => { m.a.input.boost = true; });
  ok(m.a.boost > 95, 'unlimited boost never runs out');
  m = make('soccar', { boost: 'none' }); run(m.w, 0.1);
  ok(m.a.boost === 0, 'no boost');
  m = make('soccar', { demolish: 'off' });
  m.a.place(0, -2000, 0, 100); m.b.place(0, 0, Math.PI); m.w.ball.pos.set(3000, 93, 0);
  run(m.w, 2, () => { m.a.input.boost = true; });
  ok(!m.b.demolished && m.b.stats.demos === 0 && m.a.stats.demos === 0, 'demolitions can be turned off');
  C.setRules({}, 'soccar');
  ok(C.GRAVITY === 650 && C.BALL_R === 93 && C.RULES.ballMax === 6000, 'rules go back to normal');
}
process.exit(fails ? 1 : 0);
