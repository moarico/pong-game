// The Garage: try on cars, paint, wheels and effects.
import { BODIES, WHEELS, FINISHES, PAINTS, ACCENTS, BOOSTS, EXPLOSIONS, TOPPERS, DECALS, randomLook, cleanLook } from '../gfx/car/looks.js';
import { el, hex, list, ramp } from './shared.js';

const GARAGE = [
  { key: 'body', label: 'Body', items: list(BODIES) },
  { key: 'paint', label: 'Paint', items: PAINTS.map((p, value) => ({ value, label: p[0], blurb: 'Blue side / orange side', chip: `linear-gradient(110deg,${hex(p[1])} 50%,${hex(p[2])} 50%)` })) },
  { key: 'accent', label: 'Accent', items: ACCENTS.map((p, value) => ({ value, label: p[0], blurb: 'Colour of the decal, roof and trim', chip: hex(p[1]) })) },
  { key: 'finish', label: 'Finish', items: FINISHES.map((f, value) => ({ value, label: f.label, blurb: '' })) },
  { key: 'decal', label: 'Decal', items: list(DECALS) },
  { key: 'wheel', label: 'Wheels', items: list(WHEELS) },
  { key: 'boost', label: 'Boost', items: list(BOOSTS).map((b) => ({ ...b, chip: ramp(BOOSTS[b.value]) })) },
  { key: 'explosion', label: 'Goal FX', items: list(EXPLOSIONS) },
  { key: 'topper', label: 'Topper', items: list(TOPPERS) },
];

export const garage = {
  // Dress up the car: LB/RB change the category, the stick or d-pad picks, everything is worn at once
  screen_garage() {
    const s = this.app.settings, room = this.app.match;
    let player = 0, side = 0, tab = this.garageTab || 0;
    const p = this.panel();
    p.classList.add('garage');
    const head = el('div', 'g-head', p);
    el('div', 'panel-title', head, 'GARAGE');
    const who = [0, 1].map((i) => { const b = el('div', 'g-chip', head, `Player ${i + 1}`); b.addEventListener('click', () => { player = i; side = i; dress(); render(); }); return b; });
    const sideBtn = el('div', 'g-chip side', head); sideBtn.addEventListener('click', () => { side = 1 - side; dress(); render(); });
    const tabs = el('div', 'g-tabs', p);
    const tabEls = GARAGE.map((t, i) => { const b = el('div', 'g-tab', tabs, t.label); b.addEventListener('click', () => { tab = i; render(); }); return b; });
    const grid = el('div', 'g-grid', p), info = el('div', 'g-info', p);
    const foot = el('div', 'g-foot', p);
    const chip = (label, fn) => { const b = el('div', 'g-chip', foot, label); b.addEventListener('click', () => { this.app.audio.select(); fn(); }); return b; };
    const dress = () => { if (room.attract) room.show(player, side); this.app.saveSettings(); };
    const show = () => { if (!room.attract) return; if (GARAGE[tab].key === 'explosion') room.tryExplosion(); else room.tryBoost(); };
    const shuffle = () => { s.looks[player] = cleanLook(randomLook()); dress(); render(); };
    const leave = () => { this.garageTab = tab; this.app.saveSettings(); this.show('main'); };
    chip('<b>A</b> Preview FX', show); chip('<b>X</b> Shuffle', shuffle); chip('<b>☰</b> Player', () => { player = 1 - player; side = player; dress(); render(); }); chip('<b>B</b> Done', leave);
    const wear = (v) => {
      const t = GARAGE[tab]; s.looks[player][t.key] = v; dress(); render();
      if (t.key === 'boost') room.tryBoost(); else if (t.key === 'explosion') room.tryExplosion();
    };
    let cells = [];
    const render = () => {
      const t = GARAGE[tab], look = s.looks[player];
      who.forEach((b, i) => b.classList.toggle('on', i === player));
      sideBtn.textContent = side ? 'Orange side' : 'Blue side';
      sideBtn.className = 'g-chip side t' + side;
      tabEls.forEach((b, i) => b.classList.toggle('on', i === tab));
      tabEls[tab].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      grid.innerHTML = '';
      cells = t.items.map((it) => {
        const c = el('div', 'g-cell' + (look[t.key] === it.value ? ' on' : ''), grid, `${it.chip ? `<i style="background:${it.chip}"></i>` : ''}<span>${it.label}</span>`);
        c.addEventListener('click', () => { this.app.audio.click(); wear(it.value); });
        return c;
      });
      const cur = t.items.find((it) => it.value === look[t.key]);
      info.textContent = cur ? cur.blurb || cur.label : '';
      const on = cells.find((c) => c.classList.contains('on'));
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    this.custom = (nav) => {
      const t = GARAGE[tab], n = t.items.length;
      if (nav.tabL || nav.tabR) { tab = (tab + (nav.tabR ? 1 : -1) + GARAGE.length) % GARAGE.length; this.app.audio.click(); render(); return true; }
      if (nav.back) { this.app.audio.click(); leave(); return true; }
      if (nav.alt) { this.app.audio.select(); shuffle(); return true; }
      if (nav.start) { player = 1 - player; side = player; dress(); render(); return true; }
      if (nav.confirm) { show(); return true; }
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      let i = t.items.findIndex((it) => it.value === s.looks[player][t.key]);
      const j = i + (nav.right ? 1 : 0) - (nav.left ? 1 : 0) + (nav.down ? cols : 0) - (nav.up ? cols : 0);
      if (j !== i) { i = j < 0 ? (nav.left ? n - 1 : i) : j >= n ? (nav.right ? 0 : i) : j; this.app.audio.click(); if (t.items[i].value !== s.looks[player][t.key]) wear(t.items[i].value); }
      return true;
    };
    dress(); render();
  },
};
