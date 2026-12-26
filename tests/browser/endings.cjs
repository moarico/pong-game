// Browser test: Random never repeats an ending, the setting picks one or turns them off, and
// each ending plays right through, or is skipped, and leaves everything as it found it.
// PART=menu|night|jump|meteor|twister runs one part only, so parts can run side by side.
const { chromium } = require('./pw.cjs');
const path = require('path');
const only = process.env.PART;

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const errors = [], bad = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', '..', 'index.html') + '?quality=low');
  const ev = (f, a) => page.evaluate(f, a);
  const check = (name, ok, info = '') => { console.log(ok ? '  ok  ' : 'FAIL  ', name, info); if (!ok) bad.push(name); };
  const wait = async (f, ms = 40000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a)) return true; await page.waitForTimeout(80); } return false; };
  const start = (c) => ev((o) => window.__app.startMatch(Object.assign({ mode: 'solo', gameMode: 'soccar', mutators: {}, items: 'all', duration: 300, difficulty: 'pro', split: 'horizontal', humans: [{ device: { type: 'any' }, team: 0, name: 'You', look: window.__app.settings.looks[0] }] }, o)), c);
  await wait(() => window.__app && window.__app.frames > 4);

  if (!only || only === 'menu') {
    await start({ map: 'stadium', teamSize: 1 });
    await wait(() => window.__app.match.players);
    const seen = await ev(() => {
      const a = window.__app, g = a.match, out = []; a.settings.ending = 'random';
      for (let i = 0; i < 24; i++) { g.scores = [2, 1]; g.finish(); out.push(g.endingName); g.cine.dispose(); g.cine = null; g.state = 'over'; }
      return out;
    });
    check('the same ending never comes twice in a row', seen.every((n, i) => !i || n !== seen[i - 1]), seen.slice(0, 9).join(' '));
    check('all four come up before any repeats', [0, 4, 8, 12, 16, 20].every((i) => new Set(seen.slice(i, i + 4)).size === 4));
    check('what is next is saved for the next visit', await ev((l) => Object.values(localStorage).some((v) => v.includes(`"lastEnding":"${l}"`)), seen[23]));
    check('a chosen ending is the one that plays', await ev(() => { const g = window.__app.match; window.__app.settings.ending = 'twister'; g.finish(); const n = g.endingName; g.cine.dispose(); g.cine = null; g.state = 'over'; return n; }) === 'twister');
    check('Off goes straight to the results', await ev(() => { const g = window.__app.match; window.__app.settings.ending = 'off'; g.finish(); return g.state !== 'victory' && !g.cine; }));
    await ev(() => { window.__app.quitToMenu(); window.__app.menu.show('settings'); });
    const opts = await ev(() => { const r = window.__app.menu.items.find((i) => i.el.textContent.startsWith('Ending')), o = []; for (let i = 0; i < 6; i++) { r.change(1); o.push(r.val.textContent); } return o; });
    check('Settings lists them', new Set(opts).size === 6 && ['Random', 'Night show', 'Big jump', 'Last hit', 'Twister', 'Off'].every((o) => opts.includes(o)), opts.join(', '));
  }

  for (const name of ['night', 'jump', 'meteor', 'twister']) {
    if (only && only !== name) continue;
    for (const [map, size, scores, skip] of [['stadium', 3, [3, 1]], ['hoops', 1, [0, 2]], ['frost', 2, [1, 4], true]]) {
      const tag = `${name} (${map}, ${size}v${size}, ${scores[0] > scores[1] ? 'win' : 'loss'}${skip ? ', skipped' : ''})`;
      await start({ map, teamSize: size });
      await wait(() => window.__app.match.state === 'playing');
      const light = () => ev(() => { const e = window.__app.arena.env, a = window.__app.arena; return JSON.stringify([e.time, e.weatherName, a.stadium.crowd.u.uPhones.value]) + window.__app.gfx.scene.children.length; });
      const before = await light();
      await ev(([n, s]) => { const a = window.__app, g = a.match; a.settings.ending = n; g.scores = s; window.__cues = []; if (!a.__cine) { a.__cine = a.audio.cine; a.audio.cine = function (c) { window.__cues.push(c); return a.__cine.call(this, c); }; } a.audio.resume(); g.finish(); }, [name, scores]);
      let odd = '', len = 0;
      if (skip) { await wait(() => !window.__app.match.cine || window.__app.match.cine.t > 1.2); await page.keyboard.down('Space'); await wait(() => !window.__app.match.cine); await page.keyboard.up('Space'); }
      else for (let k = 0; k < 60; k++) {
        const r = await ev(() => { // play on without drawing every frame
          const a = window.__app, c = a.match.cine; if (!c) return null;
          const draw = a.gfx.render, cam = c.camera.position; a.gfx.render = () => {}; let odd = '';
          for (let i = 0; i < 60 && !c.done; i++) {
            c.update(1 / 30); if (c.done) break;
            const all = [cam, c.look, ...a.match.players.map((p) => p.model.root.position)];
            if (!all.every((p) => Number.isFinite(p.x + p.y + p.z))) odd = 'not a number at ' + c.t;
            if (cam.y < 0.25 || a.match.players.some((p) => p.model.root.position.y < -0.3)) odd = 'under the ground at ' + c.t;
          }
          a.gfx.render = draw; return { odd, len: c.length };
        });
        if (!r) break; odd = odd || r.odd; len = r.len;
      }
      if (!skip) { check(`${tag}: nothing goes missing or underground`, !odd, odd); const cues = await ev(() => window.__cues); check(`${tag}: has its sounds`, new Set(cues).size >= 6 && cues[0] === (scores[0] > scores[1] ? 'win' : 'lose'), [...new Set(cues)].join(' ') + ` ${len}s`); }
      check(`${tag}: results come up`, await wait(() => window.__app.match.state === 'over' && window.__app.menu.screen === 'results', 60000));
      await page.waitForTimeout(1500);
      const s = await ev(() => { const g = window.__app.match; return { cine: !!g.cine, cup: !!g.cup, shown: g.players.every((p) => p.model.root.visible && p.model.root.parent === g.group), over: document.querySelectorAll('.cine').length, ball: Math.abs(g.ball.scale.x - (g.ballModel.size || 1)) < 0.01 }; });
      const after = await light();
      check(`${tag}: everything is put back`, !s.cine && s.cup && s.shown && !s.over && s.ball && after === before, JSON.stringify(s) + (after === before ? '' : before + after));
    }
  }
  check('no page errors', !errors.length, errors.slice(0, 4).join('\n'));
  if (bad.length) process.exitCode = 1;
  await browser.close();
})();
