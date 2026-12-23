// real key presses with the game inside a sandboxed frame, like the link
const { chromium } = require('./pw.cjs'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'); let bad = 0; fs.mkdirSync(path.join(__dirname, '..', 'scratch', 'shots'), { recursive: true });
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/host') { r.setHeader('content-type', 'text/html'); return r.end('<button id=o>outside</button><iframe sandbox="allow-scripts allow-same-origin" style="width:900px;height:500px" src="/index.html?quality=low"></iframe>'); } try { const f = path.join(root, u); r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html'); r.end(fs.readFileSync(f)); } catch (e) { r.statusCode = 404; r.end(); } }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 940, height: 560 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`http://localhost:${srv.address().port}/host`); let f; for (let i = 0; i < 60; i++) { f = p.frames()[1]; if (f && await f.evaluate(() => !!window.__app).catch(() => 0)) break; await p.waitForTimeout(500); }
  const wait = async (fn, n = 60) => { for (let i = 0; i < n; i++) { if (await f.evaluate(fn)) return true; await p.waitForTimeout(250); } return false; };
  const fr = async (n) => { const a = await f.evaluate(() => window.__app.frames || 0); for (let i = 0; i < 120; i++) { if (await f.evaluate(() => window.__app.frames || 0) >= a + n) return; await p.waitForTimeout(50); } };
  await p.click('#o'); // focus outside, as when the page has just opened
  await p.keyboard.press('ArrowDown', { delay: 300 }); await fr(2);
  console.log('no click: menu focus', await f.evaluate(() => window.__app.menu.focus), 'hasFocus', await f.evaluate(() => document.hasFocus()), 'hint', await f.evaluate(() => !document.querySelector('.keys-hint').classList.contains('hidden')));
  await p.screenshot({ path: path.join(__dirname, '..', 'scratch', 'shots', 'keys.png') }); await p.mouse.move(700, 300); await p.mouse.move(705, 305); await fr(3); await p.keyboard.press('ArrowDown', { delay: 300 }); await fr(2); console.log('mouse over: menu focus', await f.evaluate(() => window.__app.menu.focus), 'hint', await f.evaluate(() => !document.querySelector('.keys-hint').classList.contains('hidden')));
  for (const [name, humans] of [['solo', [{ device: { type: 'any' }, team: 0, name: 'You' }]], ['2p keyboard+pad', [{ device: { type: 'pad', index: 0 }, team: 0, name: 'A' }, { device: { type: 'kb', layout: 'p1' }, team: 1, name: 'B' }]], ['2p both keys', [{ device: { type: 'kb', layout: 'p1' }, team: 0, name: 'A' }, { device: { type: 'kb', layout: 'p2' }, team: 1, name: 'B' }]]]) {
    await f.evaluate((h) => window.__app.startMatch({ mode: h.length > 1 ? 'versus' : 'solo', gameMode: 'soccar', mutators: {}, items: 'all', teamSize: 1, duration: 300, difficulty: 'rookie', split: 'horizontal', humans: h }), humans);
    await wait(() => { const m = window.__app.match; if (m.state === 'countdown') m.stateT = Math.min(m.stateT, 0.2); return m.state === 'playing'; });
    await p.mouse.click(400, 300); await fr(3);
    for (const [k, s] of [['KeyW', 'KeyD'], ['ArrowUp', 'ArrowRight'], ['ArrowUp', 'ArrowLeft']]) {
      await p.keyboard.down(k); await p.keyboard.down(s); await fr(3);
      console.log(name.padEnd(16), k, s, JSON.stringify(await f.evaluate(() => window.__app.match.humans.map((h) => [h.car.input.throttle, h.car.input.steer, Math.round(h.car.vel.length())]))));
      const n = await f.evaluate(() => window.__app.match.humans.filter((h) => h.car.input.throttle === 1 && h.car.input.steer !== 0).length); if (n !== 1) { bad = 1; console.log('FAIL: one car should be driving, not', n); }
      await p.keyboard.up(k); await p.keyboard.up(s); await fr(2);
    }
  }
  await b.close(); srv.close(); process.exitCode = bad;
})();
