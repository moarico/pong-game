// What Claude sends back is never trusted: these check that odd answers still give a playable
// match, and that tactics really change how bots play.
import { cleanMatch, cleanCar, driverName, matchPrompt, carPrompt, matchFacts, MATCH_IDEAS } from '../src/claude/ideas.js';
import { cleanReport, coachPrompt } from '../src/claude/coach.js';
import { boothPrompt, fill } from '../src/claude/booth.js';
import { MUTATORS, setRules, DT, KICKOFF_SPOTS } from '../src/config.js';
import { World } from '../src/physics/world.js';
import { Car } from '../src/physics/car.js';
import { Bot } from '../src/ai.js';
import { predictBall } from '../src/physics/ball.js';

let bad = 0;
const ok = (c, m, x = '') => { console.log(c ? '  ok  ' : '  FAIL', m, x); if (!c) bad++; };

console.log('answers');
ok([null, 7, 'hi', undefined].every((x) => cleanMatch(x) === null && cleanCar(x) === null && cleanReport(x) === null), 'answers that are not objects are turned down');
const junk = cleanMatch({ name: '<img src=x onerror=1>'.repeat(9), gameMode: '__proto__', map: 'constructor', teamSize: 99, duration: -5, difficulty: {}, items: [1], mutators: { gravity: '0.5', boost: 'x', evil: 1, ballSize: 'NaN' }, rivals: [{ name: '<b>Rex</b>', car: "toString", style: 'constructor' }, 'Rex', null, 4, 5], mates: 'x' });
ok(junk.gameMode === 'soccar' && junk.map === 'stadium' && junk.teamSize === 3 && junk.duration === 60 && junk.difficulty === 'rookie' && junk.items === 'all', 'junk falls back to normal rules', JSON.stringify(junk));
ok(junk.mutators.gravity === 0.5 && junk.mutators.boost === 'default' && junk.mutators.ballSize === 1 && !('evil' in junk.mutators), 'numbers sent as text still count, unknown rules do not');
ok(!/[<>]/.test(JSON.stringify(junk)) && junk.name.length <= 33 && junk.rivals.length === 3 && junk.rivals.every((r) => r.style === 'balanced' && r.car === null), 'no markup gets through, long text is cut');
ok(driverName('  Zoë-9 <x>&"') === 'Zoë-9 x' && driverName(null) === '', 'driver names keep letters only');
ok(cleanMatch({ gameMode: 'hoops', map: 'mars' }).map === 'hoops', 'basketball is always indoors');
ok(cleanMatch({ rivals: [{ name: 'Kai' }, { name: 'kai' }], teamSize: 2 }).rivals[1].name === '', 'two drivers never share a name');
const car = cleanCar({ body: 'mustang', paint: 'navy / burnt orange', accent: 'Gold', finish: 'pearl', decal: 'nope', boost: 'ion', topper: 'crown' });
ok(car.look.body === 'mustang' && car.look.paint === 2 && car.look.accent === 12 && car.look.finish === 3 && car.look.decal === 'none' && car.look.boost === 'ion', 'car parts are found by their names');
ok(cleanReport({ verdict: 'x', tips: [] }) === null && cleanReport({ tips: ['a', 3, 'b', 'c', 'd'], drill: null }).tips.length === 3, 'a report needs tips');
ok(fill('{scorer} hits it at {speed}! <i>{nope}</i>', { scorer: 'the Skyline', speed: '90 km/h' }) === 'The Skyline hits it at 90 km/h! i /i', 'commentary gaps are filled');
ok(matchFacts(junk).includes('Gravity: Low'), 'changed rules are listed');
const prompts = [...MATCH_IDEAS.map((i) => matchPrompt(i, 'pro')), carPrompt('x'), coachPrompt({}), boothPrompt({ cpu: ['A'], coach: 'Orange', first: true })];
ok(prompts.every((p) => p.length < 6000 && !/undefined|\[object/.test(p)), 'prompts are complete and short', Math.max(...prompts.map((p) => p.length)));
ok(Object.keys(MUTATORS).every((k) => prompts[0].includes(`"${k}"`)), 'every mutator is offered');

// orange plays one tactic against a balanced blue side; seeded, so every run is the same
function play(tactic, size, seconds, seed) {
  let s = seed; const real = Math.random;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  setRules();
  const w = new World(), cars = [], bots = [], pred = [];
  for (const team of [0, 1]) for (let i = 0; i < size; i++) { const c = w.addCar(new Car(team, 'x')); cars.push(c); const b = new Bot(c, 'pro'); if (team) b.tactic = tactic; bots.push(b); }
  const kick = () => { w.ball.reset(); w.ball.frozen = false; for (const team of [0, 1]) cars.filter((c) => c.team === team).forEach((c, i) => { const k = KICKOFF_SPOTS[i], g = team ? -1 : 1; c.place(k[0] * g, k[1] * g, k[2] + (team ? Math.PI : 0)); }); };
  kick();
  const r = { depth: 0, touches: 0, bumps: 0, goals: [0, 0], still: 0 };
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    if (i % 2 === 0) {
      if (i % 6 === 0) predictBall(w.ball, 3.5, 1 / 60, pred);
      for (const b of bots) b.update(DT * 2, { world: w, pred, time: w.time, kickoff: w.ball.lastTouch === null, rumble: null, teammates: cars.filter((c) => c.team === b.car.team), opponents: cars.filter((c) => c.team !== b.car.team) });
    }
    w.step(DT);
    for (const e of w.events) { if (e.type === 'ballHit' && e.car.team === 1) r.touches++; if ((e.type === 'bump' || e.type === 'demo') && e.by && e.by.team === 1) r.bumps++; }
    w.events.length = 0;
    for (const c of cars) if (c.team === 1) r.depth += c.pos.z / n / size;
    if (w.ball.vel.lengthSq() < 1 && w.ball.lastTouch) r.still += DT;
    const g = w.ball.goalState(); if (g >= 0) { r.goals[1 - g]++; kick(); }
  }
  Math.random = real;
  return r;
}
console.log('tactics (orange, whose own goal is at +5120)');
const run = (t) => [3, 11, 29].map((seed) => play(t, 2, 60, seed)).reduce((a, b) => ({ depth: a.depth + b.depth / 3, touches: a.touches + b.touches, bumps: a.bumps + b.bumps, still: a.still + b.still, goals: [a.goals[0] + b.goals[0], a.goals[1] + b.goals[1]] }), { depth: 0, touches: 0, bumps: 0, still: 0, goals: [0, 0] });
const T = Object.fromEntries(['balanced', 'attack', 'defend', 'counter', 'hunt'].map((t) => [t, run(t)]));
for (const [k, v] of Object.entries(T)) console.log('   ', k.padEnd(9), JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x) : x)));
ok(T.attack.depth < T.balanced.depth - 150, 'attack plays higher up the pitch');
ok(T.defend.depth > T.balanced.depth + 300, 'defend sits deeper');
ok(T.hunt.bumps > T.balanced.bumps * 1.5, 'hunt hits more cars');
ok(Object.values(T).every((r) => r.touches > 15 && r.still < 25), 'every tactic still plays the ball');
const both = play('defend', 1, 60, 5);
ok(both.touches > 4, 'one car on defend does not just wait', both.touches);
console.log(bad ? `${bad} FAILED` : 'all good');
process.exit(bad ? 1 : 0);
