// Keyboard, mouse and controller, turned into the same set of actions.
export const BINDS = {
  fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['ControlLeft', 'KeyC'], use: ['KeyE'], reload: ['KeyR'], pick: ['KeyF', 'Backquote'],
  s0: ['Digit1'], s1: ['Digit2'], s2: ['Digit3'], s3: ['Digit4'], s4: ['Digit5'], wall: ['KeyQ'], floor: ['KeyX'], ramp: ['KeyV'], roof: ['KeyZ'], build: ['KeyB'], edit: ['KeyG'], map: ['KeyM'], bag: ['Tab', 'KeyI'], drop: ['KeyT'], ping: ['KeyP'], emote: ['KeyH'], pause: ['Escape'],
};
// standard gamepad buttons
const PAD = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'view', 9: 'menu', 10: 'L3', 11: 'R3', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

export class Input {
  constructor(canvas, settings) {
    this.canvas = canvas; this.set = settings;
    this.keys = new Set(); this.down = new Set(); this.up = new Set(); this.pad = {}; this.padDown = new Set(); this.padUp = new Set();
    this.mx = 0; this.my = 0; this.wheel = 0; this.mouse = [false, false, false]; this.mdown = new Set();
    this.device = 'key'; this.locked = false; this.free = false; this.lx = this.ly = this.rx = this.ry = 0; this.active = false;
    const map = (this.map = {});
    for (const k in BINDS) for (const c of BINDS[k]) map[c] = k;
    addEventListener('keydown', (e) => {
      if (e.target?.tagName === 'INPUT') return;
      const a = map[e.code];
      if (this.active && a) e.preventDefault();
      if (!e.repeat && a) { this.keys.add(a); this.down.add(a); this.device = 'key'; }
      this.onKey?.(e, a);
    });
    addEventListener('keyup', (e) => { const a = map[e.code]; if (a) { this.keys.delete(a); this.up.add(a); } });
    addEventListener('blur', () => { this.keys.clear(); this.mouse = [false, false, false]; });
    canvas.addEventListener('mousedown', (e) => { if (!this.active) return; if (!this.locked && !this.free) { this.lock(); if (!this.free) return; } this.mouse[e.button] = true; this.mdown.add(e.button); this.device = 'key'; e.preventDefault(); });
    addEventListener('mouseup', (e) => { this.mouse[e.button] = false; });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('mousemove', (e) => { if (!this.active || !(this.locked || this.free)) return; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 400) return; this.mx += e.movementX; this.my += e.movementY; if (e.movementX || e.movementY) this.device = 'key'; });
    addEventListener('wheel', (e) => { if (this.active) { this.wheel += Math.sign(e.deltaY); e.preventDefault(); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked) this.onUnlock?.(); });
    document.addEventListener('pointerlockerror', () => { this.free = true; });
  }

  // some embedded views refuse to capture the mouse; then plain mouse movement still steers
  lock() { try { const p = this.canvas.requestPointerLock?.({ unadjustedMovement: true }); if (p?.catch) p.catch(() => { try { const q = this.canvas.requestPointerLock?.(); q?.catch?.(() => { this.free = true; }); } catch { this.free = true; } }); if (!this.canvas.requestPointerLock) this.free = true; } catch { this.free = true; } }
  unlock() { if (this.locked) document.exitPointerLock?.(); }

  poll() {
    let g = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && (p.mapping === 'standard' || !g)) { g = p; if (p.mapping === 'standard') break; } } catch { g = null; }
    if (!g && !this.fake) { if (this.gp) { this.pad = {}; this.lx = this.ly = this.rx = this.ry = 0; } this.gp = null; return; }
    g ||= this.fake;
    this.gp = g;
    for (const i in PAD) {
      const b = g.buttons[i], on = b ? b.pressed || b.value > 0.25 : false, k = PAD[i];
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

  rumble(a, b, ms) { if (this.device !== 'pad' || this.set.rumble === false) return; try { this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: b })?.catch?.(() => {}); } catch { /* not supported */ } }

  end() { this.down.clear(); this.up.clear(); this.padDown.clear(); this.padUp.clear(); this.mdown.clear(); this.mx = this.my = 0; this.wheel = 0; }
}
export const GLYPH = { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT' };
