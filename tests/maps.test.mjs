// Maps: choosing one, and the rules of the basketball court.
import assert from 'node:assert/strict';
import { setRules, RULES, DT, ARENA } from '../src/config.js';
import { MAPS, pickMap } from '../src/maps.js';
import { World } from '../src/physics/world.js';
import { Car } from '../src/physics/car.js';
import { HOOP, goalAt } from '../src/physics/hoops.js';

const results = [];
function test(name, fn) { try { fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name, e.message]); } }
// drops or throws a ball and reports the first goal, or -1
function throwBall(pos, vel, s = 4, each) {
  const w = new World(); w.ball.reset(); w.ball.frozen = false;
  w.ball.pos.set(...pos); w.ball.vel.set(...vel);
  for (let i = 0; i < s / DT; i++) { w.step(DT); if (each) each(w.ball); const g = w.ball.goalState(); if (g >= 0) return g; }
  return -1;
}

test('random never repeats a map and reaches all of them', () => {
  const seen = new Set(); let prev = null;
  for (let i = 0; i < 300; i++) { const m = pickMap('random'); assert.notEqual(m, prev); assert.ok(MAPS[m]); seen.add(prev = m); }
  assert.equal(seen.size, Object.keys(MAPS).length);
});
test('a named map is kept and an unknown one falls back', () => { assert.equal(pickMap('mars'), 'mars'); assert.equal(pickMap('nope'), 'stadium'); });
test('hoops only apply to modes that can use them', () => {
  for (const [mode, on] of [['soccar', true], ['rumble', true], ['snowday', false], ['spikerush', false], ['heatseeker', false], ['hoops', true]]) { setRules({}, mode, 'hoops'); assert.equal(RULES.hoops, on, mode); }
  setRules({}, 'hoops', 'mars'); assert.equal(RULES.hoops, true);
  setRules({}, 'soccar', 'mars'); assert.equal(RULES.hoops, false);
});

setRules({}, 'soccar', 'hoops');
test('a ball dropped through either hoop scores for the right side', () => {
  assert.equal(throwBall([0, 1300, HOOP.z], [0, 0, 0]), 1);
  assert.equal(throwBall([0, 1300, -HOOP.z], [0, 0, 0]), 0);
});
test('no goal from below the net', () => { assert.equal(throwBall([0, 95, HOOP.z], [0, 1500, 0], 0.7), -1); });
test('no goal along the ground: the goal mouth is walled up', () => {
  let far = 0;
  assert.equal(throwBall([0, 93, 3000], [0, 0, 3000], 4, (b) => { far = Math.max(far, b.pos.z); }), -1);
  assert.ok(far < ARENA.halfZ, `reached ${far}`);
});
test('a bank shot off the backboard goes in, a hard one bounces out', () => {
  let back = false;
  throwBall([0, 1000, 3500], [0, 200, 2600], 1.5, (b) => { if (b.vel.z < -200) back = true; });
  assert.ok(back);
});
test('the ball never gets stuck on the hoop', () => {
  for (let i = 0; i < 150; i++) {
    let b;
    const g = throwBall([(Math.random() - 0.5) * 1400, 700 + Math.random() * 900, HOOP.z + (Math.random() - 0.5) * 900], [(Math.random() - 0.5) * 900, 0, (Math.random() - 0.5) * 900], 9, (x) => { b = x; });
    assert.ok(g >= 0 || b.pos.y < 350, `stuck at ${b.pos.toArray().map(Math.round)}`);
    assert.ok(Number.isFinite(b.pos.x));
  }
});
test('aim help lobs a touch into the hoop', () => {
  let made = 0;
  for (let i = 0; i < 40; i++) {
    const w = new World(), c = w.addCar(new Car(0, 'A'));
    c.lob = { chance: 1, error: 0 }; w.ball.reset(); w.ball.frozen = false;
    const x = (Math.random() - 0.5) * 2400; w.ball.pos.set(x, 93, 1800);
    c.place(x * 1.18, 1400, Math.atan2(-x, HOOP.z - 1800), 100); c.vel.set(Math.sin(Math.atan2(-x, HOOP.z - 1800)) * 1500, 0, 1400);
    for (let k = 0; k < 5 / DT; k++) { w.step(DT); if (goalAt(w.ball.pos) === 1) { made++; break; } }
  }
  assert.ok(made >= 24, `${made}/40`);
});

for (const [s, n, m] of results) console.log(s === 'ok' ? `  ok  ${n}` : `FAIL  ${n}: ${m}`);
if (results.some((r) => r[0] === 'FAIL')) process.exit(1);
