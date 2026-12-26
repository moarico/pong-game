// Browser test: the Map option, every map in a real match, Random on rematch, and the whole
// ending from whistle to results. MAP=<name> runs one map only, so parts can run side by side.
const { chromium } = require('./pw.cjs');
const path = require('path');
const OUT = process.env.OUT || path.join(__dirname, '..', 'scratch', 'shots');
require('fs').mkdirSync(OUT, { recursive: true });
const only = process.env.MAP;

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [], bad = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', '..', 'index.html') + '?quality=low');
  const ev = (f, a) => page.evaluate(f, a);
  const check = (name, ok, info = '') => { console.log(ok ? '  ok  ' : 'FAIL  ', name, info); if (!ok) bad.push(name); };
  const wait = async (f, ms = 40000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a)) return true; await page.waitForTimeout(100); } return false; };
  const frames = async (n) => { const f = await ev(() => window.__app.frames); await wait((x) => window.__app.frames >= x, 40000, f + n); };
  const press = async (k) => { await page.keyboard.down(k); await frames(2); await page.keyboard.up(k); await frames(2); };
  await wait(() => window.__app && window.__app.frames > 4);

  if (!only || only === 'menu') {
    await press('Enter');
    const rows = await ev(() => window.__app.menu.items.map((i) => i.el.textContent));
    const at = rows.findIndex((r) => r.startsWith('Map'));
    check('the setup screen has a Map row', at >= 0);
    const inView = await ev(() => window.__app.menu.items.slice(0, 3).every((i) => { const r = i.el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
    check('kick off, game mode and map are on screen when it opens', inView, rows.slice(0, 3).join(' | '));
    const pick = (l) => ev((x) => { const m = window.__app.menu.items.find((i) => i.el.textContent.startsWith('Game mode')); for (let k = 0; k < 9 && m.val.textContent !== x; k++) m.change(1); return m.val.textContent; }, l);
    check('Basketball is a game mode', (await pick('Basketball')) === 'Basketball' && await ev(() => !window.__app.menu.items.some((i) => i.el.textContent.startsWith('Map'))));
    await press('Enter');
    await wait(() => window.__app.match.players);
    const hoop = await ev(() => ({ map: window.__app.match.map, hoops: window.__app.arena.hoops }));
    check('it kicks off on the court with hoops', hoop.map === 'hoops' && hoop.hoops, JSON.stringify(hoop));
    await ev(() => { window.__app.quitToMenu(); window.__app.menu.show('setup', 'solo'); });
    await frames(3);
    await page.screenshot({ path: path.join(OUT, 'setup_hoops.png') });
    await pick('Rumble');
    check('Rumble shows power-ups and the map again', (await ev(() => window.__app.menu.items.slice(1, 4).map((i) => i.el.firstChild.textContent).join())) === 'Game mode,Power-ups,Map');
    await pick('Soccar');
    const seen = [];
    for (let i = 0; i < 6; i++) {
      seen.push(await ev((k) => window.__app.menu.items[k].val.textContent, at));
      await ev((k) => window.__app.menu.items[k].change(1), at);
      await frames(1);
    }
    check('it cycles through five maps and Random', new Set(seen).size === 6 && seen.includes('Random') && seen.includes('Basketball Court'), seen.join(', '));
    await ev(() => { window.__app.settings.map = 'random'; window.__app.saveSettings(); });
    check('the choice is saved', await ev(() => Object.keys(localStorage).some((k) => (localStorage.getItem(k) || '').includes('"map":"random"'))));
    await press('Enter');
    await wait(() => window.__app.match.players);
    const a = await ev(() => window.__app.match.map);
    await ev(() => window.__app.restartMatch());
    const b = await ev(() => window.__app.match.map);
    check('Random picks a new map on a rematch', a !== b, `${a} then ${b}`);
  }

  for (const map of ['stadium', 'hoops', 'neon', 'mars', 'frost']) {
    if (only && only !== map) continue;
    const start = (cfg) => ev((c) => window.__app.startMatch(Object.assign({ mode: 'solo', gameMode: 'soccar', mutators: {}, items: 'all', teamSize: 2, duration: 300, difficulty: 'pro', split: 'horizontal', humans: [{ device: { type: 'any' }, team: 0, name: 'You', look: window.__app.settings.looks[0] }] }, c)), cfg);
    await start({ map });
    check(`${map}: kicks off`, await wait(() => window.__app.match.state === 'playing'));
    const light = () => ev(() => { const e = window.__app.arena.env; return JSON.stringify([e.time || e.timeOfDay, e.look && e.look.name]) + window.__app.gfx.scene.children.length; });
    const before = await light();
    // a goal the way this map scores them
    await ev((h) => { const w = window.__app.match.world, b = w.ball; b.lastTouch = window.__app.match.humans[0].car; if (h) { b.pos.set(20, 900, 4620); b.vel.set(0, -300, 0); } else { b.pos.set(0, 200, 4800); b.vel.set(0, 0, 2500); } }, map === 'hoops');
    check(`${map}: a goal counts`, await wait(() => window.__app.match.scores[0] === 1));
    await ev(() => { window.__app.settings.ending = 'night'; });
    // the end, played right through (without drawing every frame) for one map, skipped on the others
    const cues = await ev(() => { const a = window.__app, g = a.match; window.__cues = []; const o = a.audio.cine.bind(a.audio); a.audio.cine = (n) => { window.__cues.push(n); o(n); }; a.audio.resume(); g.finish(); return g.state; });
    check(`${map}: the night show starts`, cues === 'victory');
    await frames(3);
    if (map === 'stadium' || map === 'hoops') {
      for (let k = 0; k < 40 && !(await ev(() => {
        const a = window.__app, c = a.match.cine; if (!c) return true;
        const r = a.gfx.render; a.gfx.render = () => {};
        for (let i = 0; i < 60 && !c.done; i++) c.update(1 / 30);
        a.gfx.render = r; return c.done;
      })); k++) await frames(1);
      const got = await ev(() => window.__cues);
      check(`${map}: every sound cue fired`, ['win', 'phones', 'rise', 'launch', 'pop', 'gather', 'boom', 'dive', 'land'].every((c) => got.includes(c)), [...new Set(got)].join(' '));
    } else { await wait(() => window.__app.match.cine.t > 1.2); await press('Space'); } // the first second ignores buttons
    check(`${map}: results come up`, await wait(() => window.__app.match.state === 'over' && window.__app.menu.screen === 'results', 60000));
    const s = await ev(() => { const g = window.__app.match; return { cine: !!g.cine, cup: !!g.cup, home: g.players.every((p) => p.model.root.parent === g.group), over: document.querySelectorAll('.cine').length, roof: window.__app.arena.extra.hall ? window.__app.arena.extra.hall.halves[0].m.position.x : 0 }; });
    check(`${map}: the show cleans up after itself`, !s.cine && s.cup && s.home && !s.over && Math.abs(s.roof) < 0.01, JSON.stringify(s));
    check(`${map}: the light comes back`, (await light()) === before, `${before} ${await light()}`);
    await page.screenshot({ path: path.join(OUT, `end_${map}.png`) });
  }
  check('no page errors', !errors.length, errors.join('\n'));
  if (bad.length) process.exitCode = 1;
  await browser.close();
})();
