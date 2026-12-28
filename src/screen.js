// The page's own idea of screen size. A phone reports a tiny screen (about 844 x 390), so mirrored to
// a TV everything is oversized and cut off. On phones and small tablets held sideways the page is laid
// out as big as on a computer and shrunk to fit; the picture itself uses the phone's real pixels.
const LINES = 720; // layout height the menus and the HUD are drawn for
const TV_LINES = 1080; // what a TV shows of a mirrored phone; more would only cost speed

export const isPhone = () => {
  const n = navigator;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(n.userAgent || '') && !/Xbox/i.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1);
};

// opened from the Home Screen: no browser bars
export const isApp = () => navigator.standalone === true || ['fullscreen', 'standalone'].some((m) => window.matchMedia(`(display-mode: ${m})`).matches);

export class Screen {
  constructor() {
    this.phone = isPhone();
    this.scale = 1;
    // iPhones let only videos fill the screen, never a page; the Home Screen is the way round that
    this.needsApp = this.phone && !document.fullscreenEnabled && !isApp();
    this.lock = null;
    this.awake = false;
    this.fit = this.fit.bind(this);
    // runs before the renderer's own resize handler, which then measures the new layout
    window.addEventListener('resize', this.fit);
    if (this.phone) this.turnHint();
    this.fit();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.awake) this.request(); });
  }

  fit() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const s = this.scale = this.phone && w > h && h < LINES ? h / LINES : 1, W = w / s, H = h / s;
    const root = document.documentElement, body = document.body.style;
    body.width = s < 1 ? W + 'px' : ''; body.height = s < 1 ? H + 'px' : '';
    body.transform = s < 1 ? `scale(${s})` : ''; body.transformOrigin = '0 0';
    for (const [k, v] of [['--vw', W], ['--vh', H], ['--vmin', Math.min(W, H)]]) root.style.setProperty(k, v / 100 + 'px');
    root.style.setProperty('--fit', s);
    root.classList.toggle('short', H <= 640);
    root.classList.toggle('narrow', W <= 760);
    if (this.hint) this.hint.classList.toggle('hidden', w > h || this.hintDone);
  }

  // canvas pixels per page pixel, for a graphics level that wants `want` on a computer
  pixelRatio(want, low) {
    const dpr = window.devicePixelRatio || 1;
    return Math.min(dpr, this.phone ? (low ? LINES : TV_LINES) / Math.max(1, Math.min(window.innerWidth, window.innerHeight)) : want);
  }

  turnHint() {
    this.hint = document.createElement('div');
    this.hint.className = 'turn-hint hidden';
    this.hint.innerHTML = '<div><b>Turn your phone sideways</b><p>The game fills the screen that way. Tap to play like this instead.</p></div>';
    this.hint.addEventListener('click', () => { this.hintDone = true; this.fit(); });
    document.body.appendChild(this.hint);
  }

  // A controller does not count as using the phone, so its screen would go dark in the middle of a match
  keepAwake(on) {
    if (on === this.awake) return;
    this.awake = on;
    if (on) this.request();
    else if (this.lock) { this.lock.release().catch(() => {}); this.lock = null; }
  }

  request() {
    if (!navigator.wakeLock || this.asking) return;
    this.asking = true;
    navigator.wakeLock.request('screen')
      .then((l) => { if (this.awake) this.lock = l; else l.release().catch(() => {}); })
      .catch(() => {}) // not allowed on this page, or battery saver
      .finally(() => { this.asking = false; });
  }
}
