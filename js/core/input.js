// Keyboard, mouse and controller, turned into the same set of actions.
export const BINDS = {
  fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC'], use: ['KeyE'], reload: ['KeyR'], pick: ['KeyF', 'Backquote'],
  s0: ['Digit1'], s1: ['Digit2'], s2: ['Digit3'], s3: ['Digit4'], s4: ['Digit5'], wall: ['KeyQ'], floor: ['KeyX'], ramp: ['KeyV'], roof: ['KeyZ'], build: ['KeyB'], edit: ['KeyG'], map: ['KeyM'], bag: ['Tab', 'KeyI'], drop: ['KeyT'], ping: ['KeyP'], emote: ['KeyH'], pause: ['Escape'],
};
// what the player can put on another key, in the order the settings page lists them
export const REMAP = [['fwd', 'Forward'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['jump', 'Jump, parachute, drift'], ['sprint', 'Sprint, car boost'], ['crouch', 'Crouch, slide, car hop'], ['use', 'Use, open, drive'], ['reload', 'Reload'], ['pick', 'Pickaxe'], ['s0', 'Item 1'], ['s1', 'Item 2'], ['s2', 'Item 3'], ['s3', 'Item 4'], ['s4', 'Item 5'], ['build', 'Build on or off'], ['wall', 'Wall'], ['floor', 'Floor'], ['ramp', 'Ramp'], ['roof', 'Roof'], ['edit', 'Edit a wall'], ['bag', 'Bag'], ['map', 'Map'], ['drop', 'Drop item'], ['ping', 'Marker'], ['emote', 'Dance']];
const NAMES = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps', Enter: 'Enter', Tab: 'Tab', Backspace: 'Back' };
export const keyLabel = (c) => NAMES[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
// standard gamepad buttons
const PAD = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'view', 9: 'menu', 10: 'L3', 11: 'R3', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

export class Input {
  constructor(canvas, settings) {
    this.canvas = canvas; this.set = settings;
    this.keys = new Set(); this.down = new Set(); this.up = new Set(); this.pad = {}; this.padDown = new Set(); this.padUp = new Set();
    this.mx = 0; this.my = 0; this.wheel = 0; this.mouse = [false, false, false]; this.mdown = new Set();
    this.device = 'key'; this.locked = false; this.free = false; this.lx = this.ly = this.rx = this.ry = 0; this.active = false;
    this.fails = 0; this.raw = true; this.edge = 0; this.spin = 0; this.spinT = 0; this.rebind();
    addEventListener('keydown', (e) => {
      if (e.target?.tagName === 'INPUT') return;
      if (this.grab) { e.preventDefault(); e.stopPropagation(); const g = this.grab; this.grab = null; g(e.code); return; }
      const a = this.map[e.code];
      if (e.metaKey || e.ctrlKey) return; // browser shortcuts are not game keys
      if (this.active && a) e.preventDefault();
      if (!e.repeat && a) { this.keys.add(a); this.down.add(a); this.device = 'key'; }
      this.onKey?.(e, a);
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'Meta') { this.keys.clear(); return; } // a Mac never reports keys let go while Command is down
      const a = this.map[e.code]; if (a) { this.keys.delete(a); this.up.add(a); }
    });
    addEventListener('blur', () => { this.keys.clear(); this.mouse = [false, false, false]; });
    canvas.addEventListener('mousedown', (e) => { if (!this.active) return; if (!this.locked) { this.lock(); if (!this.free) return; } this.mouse[e.button] = true; this.mdown.add(e.button); this.device = 'key'; e.preventDefault(); });
    addEventListener('mouseup', (e) => { this.mouse[e.button] = false; });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('mousemove', (e) => { if (!this.active || !(this.locked || this.free)) return; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 400) return; this.mx += e.movementX; this.my += e.movementY; if (!this.locked) { const x = e.clientX / innerWidth; this.edge = x < 0.03 ? -1 : x > 0.97 ? 1 : 0; } if (e.movementX || e.movementY) this.device = 'key'; });
    addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.scroll(e.deltaY * (e.deltaMode === 1 ? 33 : 1), e.timeStamp); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (this.locked) { this.free = false; this.fails = 0; this.edge = 0; } if (was && !this.locked) this.onUnlock?.(); });
  }

  // the player's own keys first, then the usual ones for whatever is left
  rebind() {
    const own = this.set.binds || {}, map = (this.map = {});
    for (const k in own) if (BINDS[k]) map[own[k]] = k;
    for (const k in BINDS) if (!own[k]) for (const c of BINDS[k]) map[c] ||= k;
    this.keys?.clear();
  }

  keyOf(k) { return this.set.binds?.[k] || BINDS[k].find((c) => this.map[c] === k) || ''; }

  // puts an action on a key; whatever was there takes the old key instead, so nothing is ever left without one
  assign(k, code) {
    if (/^(Control|Meta|OS|Escape|F\d)/.test(code)) return false;
    const old = this.keyOf(k), was = this.map[code];
    if (was === k) return true;
    if (was === 'pause') return false;
    const own = (this.set.binds = { ...(this.set.binds || {}) });
    own[k] = code;
    if (was && (own[was] === code || BINDS[was].filter((c) => this.map[c] === was).length < 2)) own[was] = old;
    this.rebind();
    return true;
  }

  // one notch of a wheel is one step; a trackpad swipe sends dozens of events and still counts as one or two
  scroll(d, t) {
    if (!d) return;
    const quiet = t - (this.spinAt ?? -1e4) > 150;
    this.spinAt = t;
    if (quiet || Math.sign(d) !== Math.sign(this.spin)) this.spin = 0;
    this.spin += d;
    if (quiet || (Math.abs(this.spin) >= (Math.abs(d) >= 90 ? 90 : 320) && t - this.spinT > (Math.abs(d) >= 90 ? 45 : 260))) { this.wheel += Math.sign(d); this.spinT = t; this.spin = Math.sign(d) * 0.01; }
  }

  // Captures the mouse. Browsers turn this down for a second or so after Esc, and some systems lack raw input, so a refusal
  // is never final: plain mouse movement steers meanwhile, and the capture is tried again by itself and on every click.
  lock() {
    if (this.locked || this.asking) return;
    const no = () => { this.asking = false; this.free = true; if (++this.fails < 5) { clearTimeout(this.again); this.again = setTimeout(() => { if (this.active && !this.locked && this.device === 'key') this.lock(); }, 700); } };
    if (!this.canvas.requestPointerLock) { this.free = true; return; }
    this.asking = true;
    try {
      const p = this.canvas.requestPointerLock(this.raw ? { unadjustedMovement: true } : undefined);
      if (p?.then) p.then(() => { this.asking = false; if (!this.active) this.unlock(); }, (e) => { if (this.raw && e?.name === 'NotSupportedError') { this.raw = false; this.asking = false; this.lock(); } else no(); });
      else setTimeout(() => { this.asking = false; if (!this.locked) no(); }, 250);
    } catch { no(); }
  }
  unlock() { if (this.locked) document.exitPointerLock?.(); }

  poll() {
    let g = null;
    // with several plugged in, the one last touched is the one in use
    try { for (const p of navigator.getGamepads?.() || []) { if (!p || !p.connected) continue; const busy = p.buttons.some((b) => b.pressed) || (p.mapping === 'standard' && p.axes.some((v) => Math.abs(v) > 0.5)); if (!g || busy || (p.index === this.gi && !g.busy)) g = { p, busy }; } } catch { g = null; }
    if (g) { this.gi = g.p.index; g = g.p.mapping === 'standard' ? g.p : this.plain(g.p); }
    if (!g && !this.fake) { if (this.gp) { this.pad = {}; this.lx = this.ly = this.rx = this.ry = 0; } this.gp = null; return; }
    g ||= this.fake;
    this.gp = g;
    for (const i in PAD) {
      const b = g.buttons[i], k = PAD[i], on = b ? b.pressed || b.value > (this.pad[k] ? 0.12 : 0.22) : false;
      if (on && !this.pad[k]) { this.padDown.add(k); this.device = 'pad'; }
      if (!on && this.pad[k]) this.padUp.add(k);
      this.pad[k] = on;
    }
    // round dead zone, then a curve that is gentle near the centre
    const dz = this.set.deadzone ?? 0.12, stick = (x, y, pw) => { const m = Math.hypot(x, y); if (m < dz) return [0, 0]; const q = Math.min(1, (m - dz) / (0.96 - dz)), k = q ** pw / m; return [x * k, y * k]; };
    [this.lx, this.ly] = stick(g.axes[0] || 0, g.axes[1] || 0, 1);
    [this.rx, this.ry] = stick(g.axes[2] || 0, g.axes[3] || 0, 1.9);
    if (this.lx || this.ly || this.rx || this.ry) this.device = 'pad';
  }

  // pads the browser does not recognise put the triggers on axes 2 and 5; without this the view spins on its own
  plain(p) {
    if (p.axes.length < 6) return p;
    const t = (v) => { const k = v === 0 ? 0 : (v + 1) / 2; return { pressed: k > 0.5, value: k }; }, b = [...p.buttons];
    b[6] = t(p.axes[2]); b[7] = t(p.axes[5]);
    return { axes: [p.axes[0], p.axes[1], p.axes[3], p.axes[4]], buttons: b, vibrationActuator: p.vibrationActuator };
  }

  rumble(a, b, ms) { if (this.device !== 'pad' || this.set.rumble === false) return; try { this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: b })?.catch?.(() => {}); } catch { /* not supported */ } }

  end() { this.down.clear(); this.up.clear(); this.padDown.clear(); this.padUp.clear(); this.mdown.clear(); this.mx = this.my = 0; this.wheel = 0; }
}
export const GLYPH = { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT' };
