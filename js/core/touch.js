// Playing with thumbs: a stick wherever the left thumb lands, looking around with the right one, and buttons that press the same actions as the keys.
// Also the way to a full screen, which iPhones keep for videos.

const I = { fire: '<circle cx="16" cy="16" r="6"/><path d="M15 2h2v7h-2zM15 23h2v7h-2zM2 15h7v2H2zM23 15h7v2h-7z"/>', aim: '<path fill="none" stroke="#fff" stroke-width="3" d="M16 5a11 11 0 1 0 .01 0z"/><circle cx="16" cy="16" r="3"/>', jump: '<path d="M16 4 27 16h-7v5h-8v-5H5zM8 24h16v4H8z"/>', crouch: '<path d="M16 28 5 16h7v-5h8v5h7zM8 4h16v4H8z"/>', reload: '<path fill="none" stroke="#fff" stroke-width="3.4" d="M25 10A11 11 0 1 0 27 17"/><path d="M28 3v10H18z"/>', build: '<path d="M4 6h11v6H4zM17 6h11v6H17zM4 14h6v6H4zM12 14h9v6h-9zM23 14h5v6h-5zM4 22h11v6H4zM17 22h11v6H17z"/>', edit: '<path d="m5 27 2-8L21 5l6 6-14 14z"/>', mat: '<path d="M16 3 29 10 16 17 3 10zM3 15l13 7 13-7v4l-13 7-13-7z"/>', boost: '<path d="M18 2 6 18h8l-2 12 14-18h-9z"/>', pause: '<path d="M8 5h6v22H8zM18 5h6v22h-6z"/>', bag: '<path d="M11 9V6a5 5 0 0 1 10 0v3h5v19H6V9zm3 0h4V6a2 2 0 0 0-4 0z"/>' };
// name, what it presses, and whether that thumb can also look around
const B = { fire: ['', 1], aim: [''], jump: ['jump', 1], crouch: ['crouch'], reload: ['reload'], build: ['build'], edit: ['edit'], mat: [''], boost: ['sprint'], drift: ['jump'], hop: ['crouch'], pause: [''], bag: [''] };
const SAY = { fire: 'Fire', aim: 'Aim', jump: 'Jump', crouch: 'Crouch', reload: 'Reload', build: 'Build', edit: 'Edit wall', mat: 'Material', boost: 'Boost', drift: 'Drift', hop: 'Hop', pause: 'Pause', bag: 'Bag' };
const R = 52; // how far the stick travels

export const thumbs = () => matchMedia('(hover: none) and (pointer: coarse)').matches;

export class Touch {
  constructor(app) {
    this.app = app; this.inp = app.input; this.on = new Map(); this.stick = null;
    const el = (this.el = document.createElement('div')); el.id = 'touch'; el.hidden = true;
    el.innerHTML = `<div id="stk"><i></i></div>${Object.keys(B).map((k) => `<div class="tb" data-b="${k}" role="button" aria-label="${SAY[k]}"><svg viewBox="0 0 32 32">${I[k] || I[B[k][0]]}</svg>${k === 'drift' || k === 'hop' || k === 'boost' ? `<b>${SAY[k]}</b>` : ''}</div>`).join('')}`;
    app.hudEl.before(el); this.stk = el.firstChild; this.knob = this.stk.firstChild;
    if (thumbs()) this.inp.device = 'touch';
    const o = { passive: false };
    addEventListener('touchstart', () => { this.inp.device = 'touch'; }, { passive: true, capture: true });
    el.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.start(t); }, o);
    el.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.move(t); }, o);
    for (const n of ['touchend', 'touchcancel']) el.addEventListener(n, (e) => { e.preventDefault(); for (const t of e.changedTouches) this.end(t.identifier); }, o);
    app.hudEl.addEventListener('touchstart', (e) => { e.preventDefault(); this.tap(e.target); }, o); // items, pieces, prompts and the map are buttons too
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault(), o); // no zooming by accident
  }

  press(a) { this.inp.keys.add(a); this.inp.down.add(a); }
  release(a) { this.inp.keys.delete(a); this.inp.up.add(a); }

  start(t) {
    const b = t.target.closest?.('.tb'), n = this.inp;
    if (!b) {
      if (t.clientX < innerWidth * 0.45 && !this.stick) { this.stick = { id: t.identifier, x: t.clientX, y: t.clientY }; this.stk.classList.add('on'); this.stk.style.left = `${t.clientX}px`; this.stk.style.top = `${t.clientY}px`; this.stk.style.bottom = 'auto'; this.steer(0, 0); } else this.on.set(t.identifier, { x: t.clientX, y: t.clientY, look: 1 });
      return;
    }
    const k = b.dataset.b, [a, look] = B[k], app = this.app;
    b.classList.add('on'); this.on.set(t.identifier, { x: t.clientX, y: t.clientY, look, k, a, b });
    if (k === 'fire') { n.mouse[0] = true; n.mdown.add(0); } else if (k === 'aim') { n.mouse[2] = !n.mouse[2]; n.mdown.add(2); } else if (k === 'mat') n.mdown.add(2); else if (k === 'pause') app.pause(); else if (k === 'bag') { if (app.match.me.alive) app.open('bag'); } else this.press(a);
  }

  move(t) {
    const s = this.stick;
    if (s && s.id === t.identifier) {
      let x = t.clientX - s.x, y = t.clientY - s.y; const l = Math.hypot(x, y);
      if (l > R * 1.5) { s.x += x * (1 - (R * 1.5) / l); s.y += y * (1 - (R * 1.5) / l); this.stk.style.left = `${s.x}px`; this.stk.style.top = `${s.y}px`; x = t.clientX - s.x; y = t.clientY - s.y; } // the stick follows a thumb that wanders off
      this.steer(x / R, y / R); return;
    }
    const q = this.on.get(t.identifier); if (!q) return;
    if (q.look) { const k = 3.1; this.inp.mx += (t.clientX - q.x) * k; this.inp.my += (t.clientY - q.y) * k; }
    q.x = t.clientX; q.y = t.clientY;
  }

  steer(x, y) {
    const l = Math.hypot(x, y), m = Math.min(1, l), n = this.inp, k = l > 0.16 ? m / l : 0;
    n.lx = x * k; n.ly = y * k; this.knob.style.transform = `translate(${x / Math.max(1, l) * R}px,${y / Math.max(1, l) * R}px)`;
    const run = l > 1.12 && y < -0.5 * l && this.app.match?.me.mode === 'ground'; // pushed all the way forward: run
    if (run !== !!this.run) { this.run = run; if (run) this.press('sprint'); else this.release('sprint'); this.stk.classList.toggle('run', run); }
  }

  end(id) {
    if (this.stick?.id === id) { this.stick = null; this.steer(0, 0); this.stk.classList.remove('on'); this.stk.style.cssText = ''; return; }
    const q = this.on.get(id); if (!q) return;
    this.on.delete(id); if (!q.k) return;
    q.b.classList.remove('on'); if (q.k === 'fire') this.inp.mouse[0] = false; else if (q.a) this.release(q.a);
  }

  tap(t) {
    const s = t.closest('#slots .slot'), p = t.closest('#pieces span'), M = this.app.match;
    if (s) { const i = [...s.parentNode.children].indexOf(s) - 1; this.inp.down.add(i < 0 ? 'pick' : `s${i}`); } else if (p) this.inp.down.add(p.dataset.p); else if (t.closest('#mini')) this.app.open('map'); else if (t.closest('#use')) this.inp.down.add(['bus', 'dive', 'glide'].includes(M.me.mode) ? 'jump' : 'use');
  }

  drop() { for (const id of [...this.on.keys()]) this.end(id); if (this.stick) this.end(this.stick.id); this.inp.mouse[2] = false; }

  // shows the right buttons for what the player is doing
  update() {
    const app = this.app, th = this.inp.device === 'touch', M = app.match, on = th && app.state === 'play' && !app.menus.top && !M.over;
    if (th !== this.th) { this.th = th; document.body.classList.toggle('touch', th); }
    if (on !== this.vis) { this.vis = on; this.el.hidden = !on; if (!on) this.drop(); }
    if (!on) return;
    const a = M.me, m = a.mode !== 'ground' ? (a.mode === 'car' ? 'car' : 'air') : a.building ? 'build' : 'ground', z = !!this.inp.mouse[2];
    if (m !== this.mode) { this.mode = m; this.el.dataset.m = m; if (m !== 'ground') this.inp.mouse[2] = false; }
    if (z !== this.z) { this.z = z; this.el.classList.toggle('aim', z); }
  }
}

// ---------- full screen ----------
const doc = document, ask = (e) => (e.requestFullscreen || e.webkitRequestFullscreen);
export const canFull = () => !!ask(doc.documentElement) && (doc.fullscreenEnabled || doc.webkitFullscreenEnabled) !== false;
export const isFull = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
// resolves false when this browser will not do it
export async function goFull(want = !isFull()) {
  if (!want) { try { await (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc); } catch { /* already out */ } return true; }
  if (!canFull()) return false;
  try { await ask(doc.documentElement).call(doc.documentElement, { navigationUI: 'hide' }); } catch { return false; }
  await new Promise((r) => setTimeout(r, 120)); if (!isFull()) return false;
  try { await screen.orientation?.lock?.('landscape'); } catch { /* the phone decides */ }
  return true;
}
