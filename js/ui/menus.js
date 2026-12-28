// Title, lobby, locker, settings, pause, results, bag and big map. Works with mouse, keys and controller.
import { OUTFITS, SKINS, GLIDERS, PICKS, RARITY, TIPS, AMMO, MATS, WEAPONS, MAP } from '../config.js';
import { itemIcon, propIcon } from './icons.js';
import { itemName, itemTier } from '../game/loot.js';
import { esc } from './hud.js';
import { REMAP, keyLabel } from '../core/input.js';
import * as THREE from 'three';

const lin = (h) => new THREE.Color(h).toArray();
const KEYS = [['Move', '@fwd @left @back @right', 'Left stick'], ['Look', 'Mouse', 'Right stick'], ['Jump, open or cut parachute', '@jump', 'A'], ['Sprint', '@sprint', 'L3'], ['Crouch, slide while sprinting', '@crouch', 'R3'], ['Fire, place piece', 'Left click', 'RT'], ['Aim', 'Right click', 'LT'], ['Use, open, drive', '@use', 'X'], ['Boost in a car or boat', '@sprint', 'B or RB'], ['Handbrake and drift', '@jump', 'A'], ['Hop the car', '@crouch', 'LB'], ['Reload', '@reload', 'X'], ['Pickaxe', '@pick', 'Y'], ['Switch items', '@s0 @s1 @s2 @s3 @s4, wheel', 'LB and RB'], ['Bag', '@bag', 'D-pad up'], ['Map', '@map', 'View'], ['Build on or off', '@build', 'B'], ['Wall, floor, ramp, roof', '@wall @floor @ramp @roof', 'RT RB LT LB'], ['Change material', 'Right click', 'X while building'], ['Edit a wall you built', '@edit', 'D-pad right'], ['Drop item', '@drop', 'X in the bag'], ['Dance', '@emote', 'D-pad down'], ['Pause', 'Esc', 'Menu']];

const THUMBS = [['Move', 'Left thumb, anywhere on the left'], ['Run', 'Push the stick all the way forward'], ['Look', 'Right thumb, anywhere on the right'], ['Fire', 'Red button. Slide it to aim while firing'], ['Aim', 'Tap once to aim, again to stop'], ['Open, pick up, drive, parachute', 'Tap the message in the middle'], ['Change weapon', 'Tap it at the bottom'], ['Build', 'Bricks button, choose a piece, then the red button'], ['Drive', 'Stick to steer, Boost to go faster'], ['Map', 'Tap the small map'], ['Controller', 'Connect one by Bluetooth and it takes over']];

export class Menus {
  constructor(app, root) {
    this.app = app; this.root = root; this.stack = []; this.tab = 'outfit';
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; app.audio.wake(); app.audio.play('click', null, 0.5); this.act(b.dataset.do, b.dataset.v, b); });
    root.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-do]'); if (b && b !== this.hov) { this.hov = b; app.audio.play('hover', null, 0.25); } });
    root.addEventListener('input', (e) => this.change(e.target));
  }

  get top() { return this.stack[this.stack.length - 1]; }
  // shows one screen; push keeps the one below for Back
  show(n, push) { this.asked = null; this.said = ''; this.app.input.grab = null; if (!push) this.stack = []; if (n) this.stack.push(n); this.draw(); }
  back() { if (this.top === 'pause') { this.app.resume(); return; } if (this.stack.length > 1) { this.stack.pop(); this.app.save(); this.draw(); } }

  draw() {
    const n = this.top, r = this.root;
    r.className = n ? `on ${n}` : '';
    this.app.lobbyShift = n === 'locker' ? 1.25 : 0.0;
    if (!n) { r.innerHTML = ''; return; }
    const f = document.activeElement?.id;
    r.innerHTML = this[n]();
    if (n === 'map') this.drawBig();
    if (this.app.input.device === 'pad') (document.getElementById(f) || r.querySelector('[data-first]') || r.querySelector('button'))?.focus();
  }

  bar(on) { const s = this.app.stats, l = Math.floor(s.xp / 500) + 1; return `<nav><h1>Stormdrop</h1>${[['lobby', 'Play'], ['locker', 'Locker'], ['controls', 'Controls'], ['settings', 'Settings']].map(([k, t]) => `<button id="n-${k}" class="tab${on === k ? ' on' : ''}" data-do="nav" data-v="${k}">${t}</button>`).join('')}<div class="lvl"><span>Level <b>${l}</b></span><div><i style="width:${((s.xp % 500) / 5).toFixed(0)}%"></i></div></div><button id="n-full" class="nfull" data-do="full">Full screen</button><claude-share></claude-share></nav>`; }

  lobby() {
    const s = this.app.settings, t = this.app.stats, o = OUTFITS.find((q) => q.id === s.outfit) || OUTFITS[0];
    return `${this.bar('lobby')}<div class="who"><b>${esc(s.name || 'Player')}</b><span style="color:${RARITY[o.rarity].color}">${o.name}</span></div>
      <aside class="left"><h2>Your record</h2><dl><div><dt>Wins</dt><dd>${t.wins}</dd></div><div><dt>Matches</dt><dd>${t.games}</dd></div><div><dt>Eliminations</dt><dd>${t.kills}</dd></div><div><dt>Best finish</dt><dd>${t.best ? `#${t.best}` : 'None yet'}</dd></div></dl></aside>
      <div class="go"><div class="opt"><label>Players</label><div class="seg">${[20, 30, 50].map((n) => `<button id="p${n}" class="${s.players === n ? 'on' : ''}" data-do="players" data-v="${n}">${n}</button>`).join('')}</div></div><div class="opt"><label>Bots</label><div class="seg">${['Easy', 'Normal', 'Hard'].map((n, i) => `<button id="d${i}" class="${s.difficulty === i ? 'on' : ''}" data-do="diff" data-v="${i}">${n}</button>`).join('')}</div></div>
      <button id="play" class="play" data-first data-do="play">Play</button></div>`;
  }

  locker() {
    const s = this.app.settings, T = this.tab, L = T === 'outfit' ? SKINS.map((o) => [o.id, o.name, o.rarity, `assets/ui/${o.id}.webp`]) : T === 'pick' ? PICKS.map((o) => [o.id, o.name, o.rarity, propIcon('pickaxe', [...lin(o.a), 1], [...lin(o.b), 1])]) : GLIDERS.map((o) => [o.id, o.name, o.rarity, propIcon('glider', [...lin(o.a), 1], [...lin(o.b), 1])]);
    return `${this.bar('locker')}<section class="lock"><div class="seg">${[['outfit', 'Outfits'], ['pick', 'Pickaxes'], ['glider', 'Parachutes']].map(([k, t]) => `<button id="t-${k}" class="${T === k ? 'on' : ''}" data-do="tab" data-v="${k}">${t}</button>`).join('')}</div>
      <div class="grid">${L.map(([id, n, r, im]) => `<button id="i-${id}" class="card${String(s[T]) === String(id) ? ' on' : ''}" style="--c:${RARITY[r].color}" data-do="wear" data-v="${id}"><img alt="" src="${im}"><span>${n}</span></button>`).join('')}</div></section>`;
  }

  // for iPhones, where only videos may cover the whole screen
  screen() {
    if (this.app.input.device !== 'touch') return `<section class="panel wide"><h2>Fill the screen</h2><p>The browser would not allow it from inside the page. Press F11, or Control, Command and F on a Mac.</p><button data-do="${this.stack.length > 1 ? 'back' : 'close'}" data-first>Got it</button></section>`;
    return `<section class="panel wide"><h2>Fill the screen</h2><p>iPhones only let videos cover the whole screen. For a game, this gets you closest:</p><ol class="steps">
      <li>Turn the phone sideways.<small>If the picture stays upright, swipe down from the top right corner and turn off the rotation lock.</small></li>
      <li>Still upright? Open this page in Safari.<small>Some apps never turn.</small></li>
      <li>In Safari, tap Share, then Add to Home Screen, and start the game from the new icon.<small>That usually hides Safari's bars. You may have to sign in again.</small></li></ol>
      <p>The TV copies the phone, so do this on the phone. Thin black bars can stay, because a TV is a different shape.</p><button data-do="${this.stack.length > 1 ? 'back' : 'close'}" data-first>Got it</button></section>`;
  }

  controls() { if (this.app.input.device === 'touch') return `${this.inGame() ? '' : this.bar('controls')}<section class="panel wide"><h2>Touch controls</h2><div class="keys">${THUMBS.map(([a, b]) => `<div><span>${a}</span><b style="grid-column: 2 / 4">${b}</b></div>`).join('')}</div>${this.inGame() ? '<button data-do="back" data-first>Back</button>' : ''}</section>`; return `${this.inGame() ? '' : this.bar('controls')}<section class="panel wide"><h2>Controls</h2><div class="keys">${KEYS.map(([a, b, c]) => `<div><span>${a}</span><b>${b.replace(/@(\w+)/g, (m, k) => esc(keyLabel(this.app.input.keyOf(k))))}</b><em>${c}</em></div>`).join('')}</div><h3>Change a key</h3><p class="kn">${this.asked ? `Press the new key for "${REMAP.find((r) => r[0] === this.asked)[1]}". Esc cancels.` : this.said || 'Click an action, then press the key you want. If that key is taken, the two swap.'}</p><div class="remap">${REMAP.map(([k, t]) => `<button id="rk-${k}" class="${this.asked === k ? 'on' : ''}" data-do="remap" data-v="${k}"><span>${t}</span><kbd>${this.asked === k ? '...' : esc(keyLabel(this.app.input.keyOf(k)))}</kbd></button>`).join('')}</div><button data-do="keysback">Put all keys back</button>${this.inGame() ? '<button data-do="back" data-first>Back</button>' : ''}</section>`; }

  settings() {
    const s = this.app.settings, sl = (k, t, a, b, st) => `<label class="row"><span>${t}</span><input type="range" id="s-${k}" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}"><output>${this.fmt(k, s[k])}</output></label>`, ck = (k, t) => `<label class="row"><span>${t}</span><input type="checkbox" id="s-${k}" data-k="${k}" ${s[k] ? 'checked' : ''}><i class="sw"></i></label>`;
    return `${this.inGame() ? '' : this.bar('settings')}<section class="panel wide"><h2>Settings</h2><button id="reset" data-do="defaults">${this.wasReset ? 'Settings are back to original' : 'Reset all settings'}</button><div class="cols"><div><h3>Aiming</h3>${sl('sens', 'Mouse and touch speed', 0.2, 3, 0.05)}${sl('padSens', 'Stick speed', 0.3, 2.2, 0.05)}${sl('aimSens', 'Speed while aiming', 0.3, 1.5, 0.05)}${sl('assist', 'Aim assist, touch and controller', 0, 1, 0.1)}${sl('deadzone', 'Stick dead zone', 0.05, 0.3, 0.01)}${ck('invert', 'Invert up and down')}${ck('rumble', 'Controller vibration')}${ck('autoSprint', 'Always sprint')}${ck('toggleCrouch', 'Press once to crouch')}${ck('toggleAim', 'Click once to aim')}</div>
      <div><h3>Picture and sound</h3><div class="row"><span>Graphics</span><div class="seg">${['Low', 'Medium', 'High'].map((n, i) => `<button id="q${i}" class="${s.quality === i ? 'on' : ''}" data-do="quality" data-v="${i}">${n}</button>`).join('')}</div></div>${sl('sfx', 'Sound effects', 0, 1, 0.05)}${sl('music', 'Music', 0, 1, 0.05)}${ck('fps', 'Show frame rate')}<label class="row"><span>Your name</span><input type="text" id="s-name" data-k="name" maxlength="16" value="${esc(s.name)}" autocomplete="off"></label><p class="cred">Cars by <a href="https://sketchfab.com/DanielZhabotinsky" target="_blank" rel="noopener">DanielZhabotinsky</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, edited). Characters, guns, boats and bus by <a href="https://sketchfab.com/3d-models/fe39548e9eba43858280ef917cc816e3" target="_blank" rel="noopener">dadndan0091</a>, <a href="https://sketchfab.com/3d-models/367a37bf5c0b48e688195d915c5496a2" target="_blank" rel="noopener">bumstrum</a>, <a href="https://sketchfab.com/3d-models/8fe5c8d3365e4d87bb7bc253d53a64e1" target="_blank" rel="noopener">LasquetiSpice</a>, <a href="https://sketchfab.com/3d-models/7f49cfa1aeb043aba44bb96b72cd9160" target="_blank" rel="noopener">Doinkoloink</a>, <a href="https://sketchfab.com/3d-models/28f5b2cf36ef4d42a582bb8847b69642" target="_blank" rel="noopener">Desmond.Ballantyne</a>, <a href="https://sketchfab.com/3d-models/94ea8c717c374e3fa8aaa7549235b323" target="_blank" rel="noopener">fletcherkinnear</a>, <a href="https://sketchfab.com/3d-models/db16f8683f2d4b0f807a9ffba496463f" target="_blank" rel="noopener">norberto3d</a>, <a href="https://sketchfab.com/3d-models/f71780758a79469d9988793e3a4a0f74" target="_blank" rel="noopener">ONEPUT</a>, <a href="https://sketchfab.com/3d-models/c417b8a56e4447fe9d627000dd305f32" target="_blank" rel="noopener">minghau</a>, <a href="https://sketchfab.com/3d-models/8c6ed34adaf740318f6ab1b08ac4e7d4" target="_blank" rel="noopener">Mamba_Negra</a>, <a href="https://sketchfab.com/3d-models/bec49e6f99e347cbb60e6390b2c4202c" target="_blank" rel="noopener">JonathanSteylaerts</a>, <a href="https://sketchfab.com/3d-models/a564c7b0d4194577baf49e6c5066635d" target="_blank" rel="noopener">soidev</a>, <a href="https://sketchfab.com/3d-models/c503d96157614fb78b5953d49e643b78" target="_blank" rel="noopener">so_O</a>, <a href="https://sketchfab.com/3d-models/47e55aeceb8d441493f77330a33d28b8" target="_blank" rel="noopener">RobinVandenberghe</a>, <a href="https://sketchfab.com/3d-models/320a8c76e88140e5ad8681e421b2f3d8" target="_blank" rel="noopener">OptiCube</a>, <a href="https://sketchfab.com/3d-models/cabde59f5cf24effaf80536e35d04e95" target="_blank" rel="noopener">ELIZION</a>, <a href="https://sketchfab.com/3d-models/2d1bef3aa9ae47c5aee26cc3f032ab31" target="_blank" rel="noopener">svacomatija</a>, <a href="https://sketchfab.com/3d-models/99c0af8a1803490a86edc48cd3bfc700" target="_blank" rel="noopener">javadbayat</a>, <a href="https://sketchfab.com/3d-models/bf0105376a2d4c37926f3ce95316460d" target="_blank" rel="noopener">Buce</a>, <a href="https://sketchfab.com/3d-models/d10195be58b74ba98a047a97c31c446e" target="_blank" rel="noopener">MeRockNRollin</a>, <a href="https://sketchfab.com/3d-models/d011473f3ea64da28bdc194013480610" target="_blank" rel="noopener">cm21</a>, <a href="https://sketchfab.com/3d-models/14fe03d792914d51b6c6250b393c44fd" target="_blank" rel="noopener">own.guest</a>, <a href="https://sketchfab.com/3d-models/3a1d6ffce80a4f7789aee5fabe627b83" target="_blank" rel="noopener">ra3id</a>, <a href="https://sketchfab.com/3d-models/124c8eab5a5046699d29aa1d84c75137" target="_blank" rel="noopener">TheoClarke</a> (CC BY 4.0, edited). Trees, sky, furniture and materials by Poly Haven.</p></div></div>
      ${this.inGame() ? '<button data-do="back" data-first>Back</button>' : ''}</section>`;
  }

  inGame() { return this.app.state === 'play'; }
  pause() { return `<section class="panel"><h2>Paused</h2><button data-do="resume" data-first>Resume</button><button data-do="open" data-v="settings">Settings</button><button data-do="open" data-v="controls">Controls</button><button data-do="full">Full screen</button><button class="warn" data-do="quit">Leave match</button></section>`; }

  loading() { return `<div class="load"><h1>Stormdrop</h1><p>${TIPS[(Math.random() * TIPS.length) | 0]}</p><div class="pb"><i id="pb"></i></div><small id="pt">Loading</small></div>`; }
  progress(k, t) { const b = document.getElementById('pb'); if (b) { b.style.width = `${Math.round(k * 100)}%`; document.getElementById('pt').textContent = `${t} ${Math.round(k * 100)}%`; } }
  fail(m) { this.root.className = 'on loading'; this.root.innerHTML = `<div class="load"><h1>Stormdrop</h1><p>The game could not start.</p><pre>${esc(m)}</pre><button data-do="reload">Try again</button></div>`; }

  end() {
    const M = this.app.match, o = M.over, m = M.me, s = M.stats, acc = s.shots ? Math.min(100, Math.round((s.hits / s.shots) * 100)) : 0;
    return `<div class="result ${o.win ? 'win' : ''}"><p>${o.win ? 'Last one standing' : o.by ? `Eliminated by ${esc(o.by.name)}` : 'You are out'}</p><h1>${o.win ? 'Victory!' : `#${o.place}`}</h1><dl>${[['Eliminations', m.kills], ['Damage', m.dealt], ['Accuracy', `${acc}%`], ['Headshots', s.heads], ['Chests', m.chests], ['Pieces built', s.built]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="xp">+${this.app.gained} XP</div><button class="play" data-first data-do="again">Play again</button><button data-do="lobby">Back to lobby</button></div>`;
  }

  // ---------- bag ----------
  bag() {
    const M = this.app.match, a = M.me, pad = this.app.input.device === 'pad';
    return `<section class="bag"><h2>Bag</h2><p>${this.hold === undefined ? (pad ? 'Press A on an item to pick it up, then A on another slot to swap. X drops it.' : this.app.input.device === 'touch' ? 'Tap an item, then tap another slot to swap.' : 'Click an item, then click another slot to swap. Right click to drop.') : 'Now choose the slot to swap with.'}${this.hold !== undefined && this.app.input.device === 'touch' ? ' <button class="nfull" data-do="toss">Drop it instead</button>' : ''}</p>
      <div class="bs">${a.slots.map((s, i) => `<button id="b${i}" class="slot${this.hold === i ? ' held' : ''}${s ? '' : ' none'}" ${i === Math.max(0, a.cur) ? 'data-first' : ''} data-do="slot" data-v="${i}" style="${s ? `--c:${RARITY[itemTier(s)].color}` : ''}">${s ? `<img alt="" src="${itemIcon(s)}"><span>${itemName(s)}</span><small>${s.kind === 'gun' ? `${RARITY[s.tier].name} · ${Math.round(WEAPONS[s.w].dmg * (1 + s.tier * 0.055))} damage · ${s.ammo}/${WEAPONS[s.w].mag}` : `×${s.n}`}</small>` : '<span>Empty</span>'}</button>`).join('')}</div>
      <div class="am">${Object.keys(AMMO).map((k) => `<div class="${a.ammo[k] ? '' : 'zero'}"><img alt="" src="${propIcon(k)}"><b>${a.ammo[k]}</b><span>${AMMO[k].name}</span></div>`).join('')}${MATS.map((k) => `<div class="${a.mats[k] ? '' : 'zero'}"><img alt="" src="${propIcon(k)}"><b>${a.mats[k]}</b><span>${k[0].toUpperCase()}${k.slice(1)}</span></div>`).join('')}</div><button data-do="close">Close</button></section>`;
  }

  swap(i) {
    const a = this.app.match.me;
    if (this.hold === undefined) { if (a.slots[i]) this.hold = i; } else { const h = this.hold; this.hold = undefined; if (h !== i) { [a.slots[h], a.slots[i]] = [a.slots[i], a.slots[h]]; a.reloadT = a.healT = -1; if (a.cur === h) a.cur = i; else if (a.cur === i) a.cur = a.slots[i] && a.slots[h] ? h : a.slots[h] ? h : -1; } }
    this.draw();
  }

  dropSlot(i) { const M = this.app.match, a = M.me, s = a.slots[i]; if (!s) return; M.loot.spawn(s, a.pos.x, a.pos.y + 0.9, a.pos.z, true); a.slots[i] = null; if (a.cur === i) { a.cur = -1; a.reloadT = a.healT = -1; } this.hold = undefined; this.app.audio.play('drop', null, 0.6); this.draw(); }

  // ---------- big map ----------
  map() { return '<div class="bigmap"><canvas id="bm" width="1100" height="1100"></canvas><div><p>Click or tap the map to place a marker</p>' + (this.app.input.device === 'touch' ? '<p class="panel"><button data-do="close" data-first>Close</button></p>' : '') + '</div></div>'; }
  drawBig() { const c = document.getElementById('bm'); if (c) this.app.hud.drawMap(c.getContext('2d'), 1100, 1100, 0, 0, 1100 / MAP.view, true); }

  // ---------- input ----------
  fmt(k, v) { return k === 'deadzone' || k === 'sfx' || k === 'music' || k === 'assist' ? `${Math.round(v * 100)}%` : Number(v).toFixed(2); }
  change(t) { const k = t.dataset?.k; if (!k) return; const s = this.app.settings; s[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? Number(t.value) : t.value.replace(/[<>]/g, '').slice(0, 16); if (t.type === 'range') t.nextElementSibling.textContent = this.fmt(k, s[k]); this.app.apply(); }

  act(d, v) {
    const p = this.app, s = p.settings;
    if (d === 'nav') this.show(v);
    else if (d === 'players') { s.players = Number(v); this.draw(); } else if (d === 'diff') { s.difficulty = Number(v); this.draw(); } else if (d === 'quality') { s.quality = Number(v); this.draw(); } else if (d === 'tab') { this.tab = v; this.draw(); } else if (d === 'wear') { s[this.tab] = this.tab === 'outfit' ? v : Number(v); p.match.dress(); this.draw(); } else if (d === 'play') p.play(); else if (d === 'again') p.toLobby(true); else if (d === 'lobby') p.toLobby(); else if (d === 'quit') p.toLobby(); else if (d === 'resume') p.resume(); else if (d === 'open') this.show(v, true); else if (d === 'back') this.back(); else if (d === 'full') p.full(); else if (d === 'toss') this.dropSlot(this.hold); else if (d === 'slot') this.swap(Number(v)); else if (d === 'close') p.resume(); else if (d === 'remap') this.remap(v); else if (d === 'keysback') { s.binds = {}; p.input.rebind(); this.said = 'All keys are back to normal.'; this.draw(); } else if (d === 'defaults') { p.resetSettings(); this.wasReset = true; this.draw(); this.wasReset = false; } else if (d === 'reload') location.reload();
    p.apply(); p.save();
  }

  remap(k) {
    const I = this.app.input;
    this.asked = k; this.said = ''; this.draw();
    I.grab = (c) => { if (this.asked !== k) return; this.asked = null; if (c !== 'Escape') this.said = I.assign(k, c) ? '' : 'That key belongs to the browser. Pick another one.'; this.app.save(); if (this.top === 'controls') this.draw(); };
  }

  // moves focus with the stick or d-pad
  pad(inp, dt) {
    if (!this.top) return;
    const b = [...this.root.querySelectorAll('button,input')].filter((e) => !e.disabled && e.offsetParent), cur = b.includes(document.activeElement) ? document.activeElement : null, D = inp.padDown;
    let dx = (D.has('right') ? 1 : 0) - (D.has('left') ? 1 : 0), dy = (D.has('down') ? 1 : 0) - (D.has('up') ? 1 : 0);
    this.rep = (this.rep || 0) - dt;
    if (Math.hypot(inp.lx, inp.ly) > 0.6) { if (this.rep <= 0) { this.rep = 0.2; if (Math.abs(inp.lx) > Math.abs(inp.ly)) dx = Math.sign(inp.lx); else dy = Math.sign(inp.ly); } } else this.rep = 0;
    if (dx && cur?.type === 'range') { cur.value = Number(cur.value) + dx * Number(cur.step); this.change(cur); dx = 0; }
    if (dx || dy) {
      if (!cur) (this.root.querySelector('[data-first]') || b[0])?.focus(); else {
        const r = cur.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        let best = null, bs = 1e9;
        for (const e of b) { if (e === cur) continue; const q = e.getBoundingClientRect(), ex = Math.max(q.x, Math.min(cx, q.right)), ey = Math.max(q.y, Math.min(cy, q.bottom)), u = (ex - cx) * dx + (ey - cy) * dy, w = Math.abs((ex - cx) * dy) + Math.abs((ey - cy) * dx); if (u < 4) continue; const k = u + w * 2.5; if (k < bs) { bs = k; best = e; } }
        if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); this.app.audio.play('hover', null, 0.3); }
      }
    }
    if (D.has('A')) (cur || this.root.querySelector('[data-first]'))?.click();
    if (this.top === 'bag') { if (D.has('X') && cur?.dataset.do === 'slot') this.dropSlot(Number(cur.dataset.v)); if (D.has('B') || D.has('up') === 'never') this.app.resume(); } else if (this.top === 'map') { if (D.has('B') || D.has('view')) this.app.resume(); } else if (D.has('B') || (this.top === 'pause' && D.has('menu'))) { if (this.top === 'end') return; if (['locker', 'settings', 'controls'].includes(this.top) && this.stack.length === 1) this.show('lobby'); else this.back(); }
  }
}
