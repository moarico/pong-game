// A phone mirrored to a TV: computer-size layout, sharp picture, nothing cut off
const { chromium } = require('./pw.cjs'); const path = require('path');
const URL = 'file://' + path.join(__dirname, '..', '..', 'index.html'); let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad = 1; };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA });
  const p = await c.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => ok(false, 'page error ' + e.message));
  // an old save from when phones started on Low, and a wake lock that only counts
  await p.addInitScript(() => {
    if (!localStorage.getItem('rocketArena.settings.v1')) localStorage.setItem('rocketArena.settings.v1', JSON.stringify({ quality: 'low', worldVersion: 4, playVersion: 3 }));
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }); // as on an iPhone
    window.locks = 0;
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.locks++; return { release: async () => { window.locks--; } }; } } });
  });
  await p.goto(URL); const ev = (f, a) => p.evaluate(f, a);
  const until = async (f) => { for (let i = 0; i < 200; i++) { if (await ev(f)) return true; await p.waitForTimeout(150); } return false; };
  const frames = async (n) => { const a = await ev(() => window.__app.frames || 0); await ev((x) => { window.F = x; }, a + n); return until(() => window.__app.frames >= window.F); };
  await until(() => window.__app && window.__app.frames > 0);
  const canvas = await ev(() => { const k = document.querySelector('canvas'), r = k.getBoundingClientRect(); return [k.width, k.height, Math.round(r.width), Math.round(r.height)]; });
  ok(canvas[1] === 1080 && canvas[0] > 2300, `picture has 1080 lines (${canvas[0]} x ${canvas[1]})`);
  ok(canvas[2] === 844 && canvas[3] === 390, 'picture fills the phone');
  ok(await ev(() => window.__app.settings.quality) === 'medium', 'old Low phone save moves to Medium once');
  await ev(() => { const a = window.__app; a.screen.pixelRatio = () => 0.6; a.gfx.resize(); }); // fast enough to test here
  const inside = (sel) => ev((q) => [...document.querySelectorAll(q)].every((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }), sel);
  ok(await inside('.logo, .main-panel .item, .footer'), 'main menu fits');
  ok(await ev(() => { const l = [...document.querySelectorAll('.main-panel .item')].pop().getBoundingClientRect(), f = document.querySelector('.footer').getBoundingClientRect(); return l.bottom <= f.top; }), 'the hint is clear of the menu');
  for (const s of ['setup', 'settings', 'garage', 'controls', 'join', 'homeScreen']) { await ev((k) => window.__app.menu.show(k, k === 'setup' ? 'solo' : 'versus'), s); await frames(1); ok(await inside('.panel'), s + ' panel fits'); }
  await ev(() => { const a = window.__app; a.menu.show('main'); }); await frames(1);
  await p.locator('.main-panel .item', { hasText: 'SETTINGS' }).tap(); await frames(1);
  ok(await ev(() => window.__app.menu.screen) === 'settings', 'tapping lands on the right item');
  ok(await ev(() => { window.__app.menu.show('main'); return [...document.querySelectorAll('.main-panel .item')].some((e) => e.textContent.includes('FULL SCREEN')); }), 'iPhone menu explains full screen');
  await ev(() => { const r = document.documentElement.style; r.setProperty('--notch-l', '110px'); r.setProperty('--notch-r', '110px'); }); await frames(1);
  ok(await inside('.main-panel .item, .footer'), 'menu fits beside the notch');
  ok(await ev(() => document.querySelector('.main-panel .item').getBoundingClientRect().left > 59), 'menu is clear of the notch');
  ok(await ev(() => window.locks) === 0, 'menus let the phone sleep');
  await ev(() => { const a = window.__app; a.startMatch({ mode: 'solo', gameMode: 'soccar', map: 'stadium', teamSize: 1, duration: 300, difficulty: 'rookie', humans: [{ device: { type: 'any' }, team: 0, name: 'You', look: a.settings.looks[0] }] }); });
  await frames(3);
  ok(await ev(() => window.locks) === 1, 'a match keeps the phone awake');
  ok(await inside('.scoreboard, .boost-gauge'), 'score and boost fit');
  ok(await ev(() => innerWidth - document.querySelector('.boost-gauge').getBoundingClientRect().right > 59), 'boost dial is clear of the notch');
  // a phone stuck at 30 pictures a second keeps its sharp picture; a truly slow one gets a lighter one
  const run = (ms) => ev((t) => { const g = window.__app.gfx; g.scale = 1; g.allocate(); Object.assign(g.perf, { t: 0, n: 0, slow: 0, budget: 1, capped: 0, sinceDrop: 0 }); for (let i = 0; i < 700; i++) g.adapt(t / 1000); return g.scale; }, ms);
  ok(await run(33.3) === 1, '30 a second cap: stays sharp');
  ok(await run(27) < 0.8, 'really slow: lighter picture');
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(100);
  ok(await ev(() => !document.querySelector('.turn-hint').classList.contains('hidden') && document.body.style.transform === ''), 'upright: asks to turn the phone');
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(100);
  ok(await ev(() => document.querySelector('.turn-hint').classList.contains('hidden') && window.__app.screen.scale < 1), 'sideways again: back to the game');
  await ev(() => window.__app.gfx.renderer.forceContextLoss());
  ok(await until(() => window.__app.settings.quality === 'low' && window.__app.match.attract), 'out of graphics memory: comes back on Low');
  // started from the Home Screen there is nothing left to explain
  await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await p.reload(); await until(() => window.__app && window.__app.frames > 0);
  ok(await ev(() => !window.__app.screen.needsApp && !document.body.textContent.includes('FULL SCREEN')), 'as an app: no full screen hint');
  await b.close(); process.exitCode = bad;
})();
