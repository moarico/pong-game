// Browser test: the AI menu, commentary and coach, with a stand-in for Claude.
// PART=menu|match runs one half.
const { chromium } = require('./pw.cjs');
const path = require('path');
const OUT = process.env.OUT || path.join(__dirname, '..', 'scratch', 'shots');
require('fs').mkdirSync(OUT, { recursive: true });
const PART = process.env.PART || 'all';
let bad = 0;
const ok = (c, m, x = '') => { console.log(c ? '  ok  ' : '  FAIL', m, x); if (!c) bad++; };

// stands in for window.claude: answers by what the prompt asks for
function mock() {
  const M = window.__mock = { asked: [], spoken: [], fail: null, delay: 60 };
  const match = { name: 'Moon Riot', pitch: 'Low gravity and a big ball, so everything hangs in the air.', gameMode: 'soccar', map: 'mars', timeOfDay: 'night', weather: 'storm', teamSize: 2, duration: 180, difficulty: 'pro', items: 'all', mutators: { gravity: 0.5, ballSize: 1.4 }, rivals: [{ name: 'Vex', car: 'challenger', style: 'hunt', about: 'never brakes for anyone' }, { name: '<b>Kilo', car: 'rx7', style: 'defend', about: 'lives on the goal line' }], mates: ['Pip'] };
  const pair = (a, b) => ({ play: a, color: b });
  const answer = (p) => {
    if (p.includes('test their microphones')) return pair('Milo here, loud and clear.', 'Juno. Sadly also here.');
    if (p.includes('commentary box')) return { intro: pair('Here we go on Mars.', 'Bring a helmet.'), blueGoal: pair('{scorer} scores at {speed}!', 'That makes it {score}.'), orangeGoal: pair('{scorer} strikes back.', 'Told you.'), save: { play: '{driver} keeps it out!' }, demo: { play: '{driver} flattens somebody.' }, blueWins: pair('Blue take it {score}.', 'Deserved.'), orangeWins: pair('Orange win.', 'Well well.'), tacticIfBlueScores: 'attack', tacticIfOrangeScores: 'defend', tacticNow: 'counter', chatIfBlueScores: { name: 'Vex', text: 'lucky <b>bounce' } };
    if (p.startsWith('You coach')) return { verdict: 'You ran out of boost when it counted.', good: 'You got to the ball first a lot.', tips: ['Pick up small pads on the way back.', 'Wait for the bounce before you jump.', 'Stay behind the ball.'], drill: { ...match, name: 'Boost diet', teamSize: 1, duration: 60 } };
    if (p.startsWith('You style')) return { name: 'Night Shift', why: 'Dark paint and an electric flame.', body: 'revuelto', paint: 'Midnight / Maroon', accent: 'Cyan', finish: 'pearl', decal: 'none', wheel: 'apex', boost: 'ion', explosion: 'lightning', topper: 'none' };
    return match;
  };
  const sample = () => Promise.resolve({ text: 'x' });
  sample.json = (p, o = {}) => new Promise((res, rej) => {
    M.asked.push(p);
    if (o.signal) o.signal.addEventListener('abort', () => rej({ code: 'cancelled' }));
    setTimeout(() => (M.fail ? rej({ code: M.fail }) : res(answer(p))), M.delay);
  });
  const tts = { speak: (l) => { M.spoken.push(l); M.state({ state: 'speaking' }); return new Promise((r) => setTimeout(() => { M.state({ state: 'idle' }); r(); }, 300)); }, stop() {}, pause() {}, resume() {}, onState(f) { M.state = f; } };
  const ear = { start: () => { setTimeout(() => { M.partial({ text: 'a match on' }); M.final({ text: 'a match on the moon' }); M.earState({ state: 'idle' }); }, 100); return Promise.resolve(); }, stop: () => Promise.resolve(), onPartial(f) { M.partial = f; }, onFinal(f) { M.final = f; }, onState(f) { M.earState = f; } };
  const all = { sample, tts, dictation: ear };
  window.claude = Object.freeze({ use: (n) => new Promise((r) => setTimeout(() => r(all[n] || null), 30)) });
}

async function open(browser, claude) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') ok(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => ok(false, 'page error', (e.stack || e.message).slice(0, 400)));
  if (claude) await page.addInitScript(mock);
  await page.goto('file://' + path.join(__dirname, '..', '..', 'index.html') + '?quality=low');
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f).catch(() => false)) return true; await page.waitForTimeout(60); } return false; };
  const wf = async (n) => { const f0 = await ev(() => window.__app.frames); await until(`window.__app.frames >= ${f0 + n}`); };
  await until(() => window.__app && window.__app.frames > 3);
  const press = async (k) => { await page.keyboard.down(k); await wf(2); await page.keyboard.up(k); await wf(1); };
  const pick = async (label) => { const at = await ev((l) => { const m = window.__app.menu; const i = m.items.findIndex((x) => x.el.textContent.includes(l)); m.focus = i; m.refreshFocus(); return i; }, label); if (at < 0) ok(false, 'menu has', label); await press('Enter'); };
  return { page, ev, until, wf, press, pick, screen: (s) => until(`window.__app.menu.screen === ${JSON.stringify(s)}`), shot: (n) => page.screenshot({ path: path.join(OUT, n + '.png') }) };
}

async function menus(browser) {
  const plain = await open(browser, false);
  ok(!(await plain.ev(() => window.__app.menu.root.textContent.includes('PLAY WITH AI'))), 'without Claude the AI entry is hidden');
  await plain.page.close();
  const { page, ev, until, wf, press, pick, screen, shot } = await open(browser, true);
  ok(await until(() => window.__app.menu.root.textContent.includes('PLAY WITH AI')), 'with Claude it shows up');
  await pick('PLAY WITH AI');
  await wf(2); await shot('ai_menu');
  await pick('Commentators');
  ok(await until(() => window.__app.menu.root.textContent.includes('Sadly also here')), 'turning commentators on introduces them');
  ok(await ev(() => window.__mock.spoken.length === 1 && window.__app.settings.booth === 'voice'), 'and they speak');
  await pick('BUILD ME A MATCH'); await screen('aiMatch');
  await wf(2); await shot('ai_ideas');
  await page.click('#ai-idea');
  await page.keyboard.type('wasd f space ship');
  await wf(2);
  ok(await ev(() => document.querySelector('#ai-idea').value === 'wasd f space ship' && !document.fullscreenElement && window.__app.menu.screen === 'aiMatch'), 'typing goes to the box, not to the menu');
  await page.keyboard.press('Enter');
  ok(await screen('aiCard'), 'a typed idea gives a match');
  ok(await ev(() => window.__mock.asked.at(-1).includes('wasd f space ship')), 'Claude got the idea');
  ok(await ev(() => !document.querySelector('.ai-rivals b b') && document.querySelector('.ai-rivals').textContent.includes('bKilo')), 'names are shown as plain text');
  await wf(4); await shot('ai_card');
  await ev(() => { window.__mock.delay = 90000; });
  await pick('ANOTHER TAKE'); await screen('aiThink'); await wf(2); await shot('ai_think');
  await press('Escape');
  ok(await screen('aiMatch'), 'B stops the wait');
  await ev(() => { window.__mock.delay = 50; window.__mock.fail = 'rate_limited'; });
  await pick('MOON FOOTBALL');
  ok(await until(() => window.__app.menu.root.textContent.includes('Try again later')), 'a limit is explained');
  await ev(() => { window.__mock.fail = null; });
  await pick('TRY AGAIN'); ok(await screen('aiCard'), 'and can be tried again');
  await press('Escape'); await screen('ai');
  await pick('BUILD ME A MATCH'); await pick('SAY IT');
  ok(await screen('aiCard') && await ev(() => window.__mock.asked.at(-1).includes('a match on the moon')), 'a spoken idea works');
  // two players
  await pick('Players'); await pick('PLAY IT');
  ok(await screen('join'), 'two players go to the join screen');
  await press('Space'); await press('Enter'); await press('Enter');
  ok(await until(() => window.__app.match && window.__app.match.humans.length === 2 && window.__app.match.cfg.title === 'Moon Riot'), 'and get the same match');
  await ev(() => window.__app.quitToMenu());
  // the car
  await pick('PLAY WITH AI'); await pick('DESIGN MY CAR'); await screen('aiCar');
  const was = await ev(() => JSON.stringify(window.__app.settings.looks));
  await pick('ICE COLD'); ok(await screen('aiCarCard'), 'a car is designed');
  await wf(5); await shot('ai_car');
  await pick('THROW IT AWAY');
  ok(await ev(() => JSON.stringify(window.__app.settings.looks)) === was, 'throwing it away restores the old car');
  await pick('DESIGN MY CAR'); await pick('ICE COLD'); await screen('aiCarCard'); await pick('KEEP IT');
  ok(await ev(() => { const l = JSON.parse(localStorage['rocketArena.settings.v1']).looks; return l[0].body === 'revuelto' && l[0].boost === 'ion' && l[1].body === 'porsche'; }), 'keeping it saves it');
  await ev(() => { window.__mock.fail = 'not_granted'; });
  await pick('PLAY WITH AI'); await pick('BUILD ME A MATCH'); await pick('MOON FOOTBALL');
  ok(await until(() => window.__app.menu.root.textContent.includes('not allowed')), 'a no is respected');
  await press('Escape'); await wf(2);
  await press('Escape'); await wf(2);
  ok(await ev(() => window.__app.menu.root.textContent.includes('not allowed') && !window.__app.menu.root.textContent.includes('DESIGN')), 'and the AI choices go away');
  await page.close();
}

async function match(browser) {
  const { page, ev, until, wf, pick, screen, shot } = await open(browser, true);
  await until(() => window.__app.claude.tts);
  await ev(() => { const a = window.__app; Object.assign(a.settings, { booth: 'voice', ending: 'off', replays: true, timeOfDay: 'day' }); a.audio.resume(); a.menu.show('aiMatch'); });
  await pick('MOON FOOTBALL'); await screen('aiCard'); await pick('PLAY IT');
  ok(await until(() => window.__app.match.state === 'playing'), 'the match starts');
  ok(await ev(() => { const m = window.__app.match; return m.map === 'mars' && m.players.length === 4 && m.players.some((p) => p.name === 'Vex' && p.model.look.body === 'challenger' && p.car.team === 1) && m.players.some((p) => p.name === 'Pip' && p.car.team === 0); }), 'with its map, rivals and team mate');
  ok(await until(() => window.__mock.spoken.length === 1 && document.querySelector('.booth').textContent.includes('Bring a helmet')), 'the commentators open the match');
  ok(await ev(() => window.__app.match.players.filter((p) => p.bot && p.car.team === 1).every((p) => p.bot.tactic === 'counter') && window.__app.match.players.find((p) => p.name === 'Pip').bot.tactic === 'balanced'), 'the rival coach picks a tactic for its own side only');
  const n = await ev(() => window.__mock.asked.length);
  const goal = (team) => ev((t) => { const m = window.__app.match, b = m.world.ball; m.players.filter((p) => p.bot).forEach((p) => p.car.place(3000, 0, 0)); const h = t ? m.players.find((p) => p.name === 'Vex') : m.humans[0]; b.pos.set(0, 200, t ? -4900 : 4900); b.vel.set(0, 0, t ? -2500 : 2500); b.lastTouch = h.car; b.prevTouch = null; }, team);
  await goal(0);
  ok(await until(() => window.__app.match.state === 'goal'), 'blue scores');
  ok(await until(() => /The Skyline scores at \d+ km\/h!.*1-0/.test(document.querySelector('.booth').textContent), 5000), 'the goal is called at once', await ev(() => document.querySelector('.booth').textContent));
  await wf(2); await shot('ai_goal');
  ok(await ev(() => window.__app.match.players.find((p) => p.name === 'Vex').bot.tactic) !== 'counter', 'the rivals change tactics');
  ok(await until(() => window.__app.hud.chatEl.textContent.includes('lucky b bounce')), 'a rival types something');
  ok(await ev(() => window.__mock.asked.length) === n + 1, 'one goal costs one request');
  const p = await ev(() => window.__mock.asked.at(-1));
  ok(p.includes('GOAL Blue by the Skyline') && !p.includes('"You"'), 'which tells what happened');
  await until(() => window.__app.match.state === 'playing', 60000);
  await ev(() => { const a = window.__app; a.pauseMatch(); a.resume(); a.match.clock = 0.05; a.match.world.ball.lastTouch = a.match.humans[0].car; a.match.world.ball.pos.set(0, 100, 0); });
  ok(await until(() => window.__app.match.onPodium), 'time is up');
  ok(await until(() => document.querySelector('.booth').textContent.includes('Blue take it 1-0')), 'the box closes the match');
  ok(await screen('results'), 'results');
  await wf(2); await shot('ai_results');
  await pick('ASK THE COACH'); ok(await screen('coach'), 'the coach answers');
  ok(await ev(() => /"ballTouches":\d+/.test(window.__mock.asked.at(-1)) && /"minutesPlayed":0/.test(window.__mock.asked.at(-1))), 'from measured driving');
  await wf(2); await shot('ai_coach');
  await pick('READ IT TO ME'); ok(await ev(() => window.__mock.spoken.at(-1).length === 5), 'and reads aloud');
  await pick('PLAY A DRILL'); await screen('aiCard'); await pick('PLAY IT');
  ok(await until(() => window.__app.match.cfg.title === 'Boost diet' && window.__app.match.players.length === 2), 'the drill can be played');
  await ev(() => window.__app.quitToMenu());
  ok(await ev(() => window.__app.sky === null && window.__app.settings.timeOfDay === 'day' && window.__app.builtLook === 'day|clear' && document.querySelector('.booth').classList.contains('hidden') && !window.__app.audio.ducked), 'leaving puts light, sound and captions back');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  if (PART !== 'match') await menus(browser);
  if (PART !== 'menu') await match(browser);
  await browser.close();
  console.log(bad ? `${bad} FAILED` : 'all good');
  process.exit(bad ? 1 : 0);
})();
