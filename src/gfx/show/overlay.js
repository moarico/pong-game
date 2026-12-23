// Screen flashes, the score and letterbox.

export const overlay = {
  // ------------------------------------------------------------------ overlay (DOM)
  buildOverlay() {
    const el = document.createElement('div');
    el.className = 'cine';
    el.innerHTML = '<div class="cine-fill"></div><div class="cine-bar top"></div><div class="cine-bar bottom"></div>'
      + '<div class="cine-text"><b class="blue"></b><i></i><b class="orange"></b></div><div class="cine-skip">Press A / Space to skip</div>';
    document.body.appendChild(el);
    this.overlay = el;
    this.fill = el.querySelector('.cine-fill');
    this.textEl = el.querySelector('.cine-text');
    this.flashes = [];
    requestAnimationFrame(() => el.classList.add('on'));
  },

  // full-screen colour flash: ramps up over `rise`, holds, then fades over `fall` (seconds)
  flash(color, peak, rise, hold, fall) {
    this.flashes.push({ color, peak, rise: Math.max(0.001, rise), hold, fall: Math.max(0.001, fall), t: 0 });
  },

  updateFlashes(dt) {
    let best = 0, color = '#fff';
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t += dt;
      let a;
      if (f.t < f.rise) a = f.t / f.rise;
      else if (f.t < f.rise + f.hold) a = 1;
      else a = 1 - (f.t - f.rise - f.hold) / f.fall;
      if (a <= 0 && f.t > f.rise) { this.flashes.splice(i, 1); continue; }
      a *= f.peak;
      if (a > best) { best = a; color = f.color; }
    }
    this.fill.style.opacity = best.toFixed(3);
    this.fill.style.background = color;
  },

  showScore(scores, cls = '') {
    this.textEl.querySelectorAll('b').forEach((b, i) => { b.textContent = scores[i]; });
    this.textEl.className = 'cine-text show ' + cls;
  },

  hideCaption() { this.textEl.className = 'cine-text'; },
};
