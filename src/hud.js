import * as THREE from 'three';
import { S, ARENA, TEAM_COLORS } from './config.js';

const _v = new THREE.Vector3();
const ARC = 2 * Math.PI * 80 * 0.75; // the gauge covers three quarters of a circle

function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let gauges = 0;
function boostGauge() {
  const id = 'bg' + gauges++;
  const ring = (r, w, cls, extra = '') => `<circle cx="100" cy="100" r="${r}" class="${cls}" stroke-width="${w}" fill="none" transform="rotate(135 100 100)" stroke-dasharray="${(2 * Math.PI * r * 0.75).toFixed(2)} 999" ${extra}/>`;
  let ticks = '';
  for (let i = 0; i <= 10; i++) { const a = ((135 + i * 27) * Math.PI) / 180, r0 = i % 5 ? 66 : 63; ticks += `<line x1="${(100 + Math.cos(a) * r0).toFixed(1)}" y1="${(100 + Math.sin(a) * r0).toFixed(1)}" x2="${(100 + Math.cos(a) * 69).toFixed(1)}" y2="${(100 + Math.sin(a) * 69).toFixed(1)}"/>`; }
  return `<svg viewBox="0 0 200 200"><defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff5a00"/><stop offset="0.55" stop-color="#ff9a1a"/><stop offset="1" stop-color="#ffe07a"/></linearGradient></defs>
    <circle cx="100" cy="100" r="92" class="g-disc"/>${ring(80, 16, 'g-track')}${ring(80, 16, 'g-fill', `stroke="url(#${id})"`)}
    <g class="g-ticks">${ticks}</g><text x="100" y="117" text-anchor="middle" class="g-num">33</text><text x="100" y="164" text-anchor="middle" class="g-label">BOOST</text></svg>`;
}

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = '';
    const sb = el('div', 'scoreboard', root);
    this.sbBlue = el('div', 'sb-team sb-blue', sb, '<span>0</span>');
    const clock = el('div', 'sb-clock', sb);
    this.sbTime = el('div', 'sb-time', clock, '5:00');
    this.sbOT = el('div', 'sb-ot', clock, '');
    this.sbOrange = el('div', 'sb-team sb-orange', sb, '<span>0</span>');
    this.sb = sb;
    this.viewsEl = el('div', 'hud-views', root);
    this.banner = el('div', 'banner', root);
    this.bannerMain = el('div', 'banner-main', this.banner);
    this.bannerSub = el('div', 'banner-sub', this.banner);
    this.goal = el('div', 'goal-card', root);
    this.replay = el('div', 'replay-tag hidden', root);
    this.feed = el('div', 'feed', root);
    this.chatEl = el('div', 'chat', root);
    this.fps = el('div', 'fps', root);
    this.views = [];
    this.bannerTimer = 0;
    this.lastScores = [-1, -1];
    this.lastTime = '';
  }

  show(v) { this.root.classList.toggle('hidden', !v); }

  setup(views) {
    this.viewsEl.innerHTML = '';
    this.root.classList.toggle('is-split', views.length > 1);
    this.root.classList.toggle('split-v', views.length > 1 && views[1].rect[0] > 0);
    if (views.length) { this.lastScores = [-1, -1]; this.goal.className = 'goal-card'; }
    this.views = views.map((v) => {
      const box = el('div', 'hud-view', this.viewsEl);
      box.style.left = v.rect[0] * 100 + '%';
      box.style.top = v.rect[1] * 100 + '%';
      box.style.width = v.rect[2] * 100 + '%';
      box.style.height = v.rect[3] * 100 + '%';
      if (views.length > 1) box.classList.add('split');
      const gauge = el('div', 'boost-gauge', box, boostGauge());
      if (views.length > 1) el('div', `player-tag t${v.team}`, box, esc(v.label));
      const item = el('div', 'item-slot hidden', box, '<div class="item-icon"></div><div class="item-text"><div class="item-name"></div><div class="item-key"></div></div><div class="item-bar"><div></div></div>');
      const status = el('div', 'view-status', box);
      const center = el('div', 'view-center', box);
      const pts = el('div', 'points', box);
      const plates = el('div', 'plates', box);
      const arrow = el('div', 'ball-arrow', box, '<svg viewBox="0 0 40 40"><path d="M20 3 L35 33 L20 26 L5 33 Z"/></svg>');
      const mapBox = el('div', 'minimap hidden', box);
      const map = el('canvas', '', mapBox);
      const cam = el('div', 'cam-mode', box);
      const chat = el('div', 'chat-menu', box);
      const dev = v.player && v.player.device;
      const key = !dev || dev.type === 'any' ? 'Y / R' : dev.type === 'pad' ? 'Y' : dev.layout === 'p2' ? 'I' : 'R';
      cam.innerHTML = `<b>${key}</b> <span>Ball cam</span>`;
      return {
        box, gauge, status, center, plates, pts, arrow, chat, chatOn: null, plateMap: new Map(), mapBox, map, mapCtx: map.getContext('2d'), cam, mapT: 0, ballCam: null,
        item, itemIcon: item.querySelector('.item-icon'), itemName: item.querySelector('.item-name'),
        itemKey: item.querySelector('.item-key'), itemBar: item.querySelector('.item-bar div'), itemSig: '',
        fill: gauge.querySelector('.g-fill'), num: gauge.querySelector('.g-num'),
        lastBoost: -1, statusTimer: 0, centerTimer: 0, team: v.team,
      };
    });
  }

  setScore(s0, s1) {
    if (s0 !== this.lastScores[0]) { this.sbBlue.firstChild.textContent = s0; this.pulse(this.sbBlue); }
    if (s1 !== this.lastScores[1]) { this.sbOrange.firstChild.textContent = s1; this.pulse(this.sbOrange); }
    this.lastScores = [s0, s1];
  }

  pulse(e) {
    if (this.lastScores[0] < 0) return;
    e.classList.remove('pulse');
    void e.offsetWidth;
    e.classList.add('pulse');
  }

  setClock(seconds, overtime, infinite) {
    let txt;
    if (infinite) txt = '∞';
    else {
      const s = Math.max(0, overtime ? Math.floor(seconds) : Math.ceil(seconds));
      txt = `${overtime ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      this.sb.classList.toggle('late', !overtime && s <= 30);
    }
    if (txt !== this.lastTime) { this.sbTime.textContent = txt; this.lastTime = txt; }
    const ot = overtime ? 'OVERTIME' : '';
    if (ot !== this.lastOT) { this.sbOT.textContent = ot; this.lastOT = ot; }
  }

  setBoost(i, boost) {
    const v = this.views[i];
    if (!v) return;
    const b = Math.round(boost);
    if (b === v.lastBoost) return;
    v.lastBoost = b;
    v.num.textContent = b;
    v.fill.setAttribute('stroke-dasharray', `${((ARC * b) / 100).toFixed(1)} 999`);
    v.gauge.classList.toggle('empty', b === 0);
    v.gauge.classList.toggle('full', b === 100);
  }

  // Rumble power-up slot: st = {item, active, frac, next}; info = ITEMS table
  setItem(i, st, info, keyHint) {
    const v = this.views[i];
    if (!v) return;
    v.item.classList.toggle('hidden', !st);
    if (!st) return;
    const sig = `${st.item}|${st.active}|${keyHint}|${st.item ? '' : Math.ceil(st.next || 0)}`;
    if (sig !== v.itemSig) {
      v.itemSig = sig;
      const it = st.item ? info[st.item] : null;
      v.item.classList.toggle('ready', !!st.item && !st.active);
      v.item.classList.toggle('active', !!st.active);
      v.item.classList.toggle('empty', !st.item);
      v.itemIcon.textContent = it ? it.icon : Math.ceil(st.next || 0);
      v.itemName.textContent = it ? it.name : 'Next power-up';
      v.itemKey.innerHTML = !st.item ? 'charging' : st.active ? 'active' : `press <b>${keyHint}</b>`;
    }
    v.itemBar.style.transform = `scaleX(${st.active ? st.frac : st.item ? 1 : 0})`;
  }

  viewStatus(i, text, time = 1.6) {
    const v = this.views[i];
    if (!v) return;
    v.status.textContent = text;
    v.status.classList.add('visible');
    v.statusTimer = time;
  }

  viewCenter(i, text, time = 2) {
    const v = this.views[i];
    if (!v) return;
    v.center.textContent = text;
    v.center.classList.add('visible');
    v.centerTimer = time;
  }

  // "+50 SAVE"
  points(i, label, pts) {
    const v = this.views[i];
    if (!v) return;
    const e = el('div', 'pt', v.pts, `${pts ? `<b>+${pts}</b>` : ''}<span>${label}</span>`);
    setTimeout(() => e.classList.add('out'), 2000);
    setTimeout(() => e.remove(), 2500);
    while (v.pts.children.length > 3) v.pts.firstChild.remove();
  }

  // quick chat choices while the player holds the menu open
  chatMenu(i, list) {
    const v = this.views[i];
    if (!v || v.chatOn === list) return;
    v.chatOn = list;
    v.chat.classList.toggle('visible', !!list);
    if (list) v.chat.innerHTML = ['▲', '◀', '▶', '▼'].map((k, n) => `<div><b>${k}</b>${esc(list[n])}</div>`).join('');
  }

  chat(name, text, team) {
    const e = el('div', 'chat-line', this.chatEl, `<b class="t${team}">${esc(name)}:</b> ${esc(text)}`);
    setTimeout(() => e.classList.add('out'), 4500);
    setTimeout(() => e.remove(), 5200);
    while (this.chatEl.children.length > 4) this.chatEl.firstChild.remove();
  }

  showBanner(main, sub = '', cls = '', time = 2) {
    this.bannerMain.textContent = main;
    this.bannerSub.textContent = sub;
    this.banner.className = 'banner ' + cls;
    void this.banner.offsetWidth; // replay the entrance for every number
    this.banner.className = 'banner visible ' + cls;
    this.bannerTimer = time;
  }

  hideBanner() {
    this.banner.className = 'banner';
    this.bannerTimer = 0;
  }

  // goal card: who, how fast, who set it up
  showGoal(g) {
    this.goal.innerHTML = `<div class="gc-main">GOAL!</div><div class="gc-row"><span class="gc-who">${esc(g.own ? 'Own goal' : g.who)}</span><span class="gc-speed"><b>${g.speed}</b> KPH</span></div>${g.assist ? `<div class="gc-assist">Assist <b>${esc(g.assist)}</b></div>` : ''}`;
    this.goal.className = `goal-card t${g.team}`;
    void this.goal.offsetWidth;
    this.goal.classList.add('visible');
  }

  showReplay(g) {
    this.goal.className = 'goal-card';
    this.replay.classList.toggle('hidden', !g);
    this.sb.classList.toggle('dim', !!g);
    if (g) {
      this.replay.className = `replay-tag t${g.team}`;
      this.replay.innerHTML = `<div class="rp-title"><i></i>REPLAY</div><div class="rp-who">${esc(g.own ? 'Own goal' : g.who)}<b>${g.speed} KPH</b></div><div class="rp-skip"><span><b>A</b> or Space to skip</span></div>`;
    }
  }

  showWinner(team, scores) {
    this.showBanner(team === 0 ? 'BLUE WINS' : 'ORANGE WINS', `${scores[0]} - ${scores[1]}`, `winner ${team === 0 ? 'blue' : 'orange'}`, 99);
  }

  // who did what to whom
  addFeed(a, icon, b) {
    const item = el('div', 'feed-item', this.feed, `${a}<i>${icon}</i>${b}`);
    setTimeout(() => item.classList.add('fade'), 3800);
    setTimeout(() => item.remove(), 4400);
    while (this.feed.children.length > 5) this.feed.firstChild.remove();
  }

  // cars: [{car, pos(uu), name}] ; camera of the view
  updatePlates(i, camera, cars, ownCar) {
    const v = this.views[i];
    if (!v) return;
    const w = v.box.clientWidth, h = v.box.clientHeight;
    const seen = new Set();
    for (const c of cars) {
      if (c.car === ownCar || c.car.demolished) continue;
      _v.set(c.pos.x * S, (c.pos.y + 95) * S, c.pos.z * S).project(camera);
      if (_v.z > 1 || _v.z < -1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue;
      let p = v.plateMap.get(c.car.id);
      if (!p) {
        p = el('div', 'plate t' + c.car.team, v.plates, `<span>${esc(c.name)}</span>`);
        v.plateMap.set(c.car.id, p);
      }
      const sx = ((_v.x + 1) / 2) * w, sy = ((1 - _v.y) / 2) * h;
      const dist = camera.position.distanceTo(_v.set(c.pos.x * S, c.pos.y * S, c.pos.z * S));
      p.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%) scale(${Math.max(0.6, Math.min(1, 14 / dist)).toFixed(3)})`;
      p.style.display = '';
      seen.add(c.car.id);
    }
    for (const [id, p] of v.plateMap) if (!seen.has(id)) p.style.display = 'none';
  }

  // points to the ball whenever it is out of view (ball: position in metres or null)
  updateBallArrow(i, camera, ball) {
    const v = this.views[i];
    if (!v) return;
    let on = false;
    if (ball) {
      _v.copy(ball).applyMatrix4(camera.matrixWorldInverse);
      const behind = _v.z > 0;
      const a = Math.atan2(_v.x, _v.y);
      _v.applyMatrix4(camera.projectionMatrix);
      on = behind || Math.abs(_v.x) > 1.02 || Math.abs(_v.y) > 1.02;
      if (on) v.arrow.style.transform = `translate(${(v.box.clientWidth * (0.5 + Math.sin(a) * 0.4)).toFixed(1)}px, ${(v.box.clientHeight * (0.48 - Math.cos(a) * 0.36)).toFixed(1)}px) translate(-50%, -50%) rotate(${a.toFixed(3)}rad)`;
    }
    if (on !== v.arrowOn) { v.arrowOn = on; v.arrow.classList.toggle('visible', on); }
  }

  setCamMode(i, ballCam) {
    const v = this.views[i];
    if (!v || v.ballCam === ballCam) return;
    v.ballCam = ballCam;
    v.cam.classList.toggle('on', ballCam);
  }

  // top-down map of the pitch: pads, cars (arrows) and the ball; the player's attacking end is up
  updateMinimap(i, cars, ball, pads, own, dt) {
    const v = this.views[i];
    if (!v) return;
    v.mapT -= dt;
    if (v.mapT > 0) return;
    v.mapT = 1 / 20;
    if (!v.mapOn) { v.mapOn = true; v.mapBox.classList.remove('hidden'); }
    const cv = v.map, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = v.mapCtx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const { halfX: HX, halfZ: HZ, chamfer: C, goalHalfW: GW, goalDepth: GD } = ARENA;
    const sc = Math.min((W - 12) / (2 * HX), (H - 12) / (2 * (HZ + GD)));
    const flip = own && own.team === 1 ? 1 : -1; // looking down the pitch, +x is on the left
    const X = (x) => W / 2 + x * sc * flip, Y = (z) => H / 2 + z * sc * flip;
    g.beginPath();
    for (const [x, z] of [[HX, HZ - C], [HX - C, HZ], [-HX + C, HZ], [-HX, HZ - C], [-HX, -HZ + C], [-HX + C, -HZ], [HX - C, -HZ], [HX, -HZ + C]]) g.lineTo(X(x), Y(z));
    g.closePath();
    g.fillStyle = 'rgba(8, 18, 40, 0.55)'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(230, 240, 255, 0.7)'; g.stroke();
    g.lineWidth = 1; g.strokeStyle = 'rgba(230, 240, 255, 0.3)';
    g.beginPath(); g.moveTo(X(-HX), Y(0)); g.lineTo(X(HX), Y(0)); g.stroke();
    g.beginPath(); g.arc(X(0), Y(0), 1000 * sc, 0, Math.PI * 2); g.stroke();
    for (const t of [0, 1]) {
      const z = t === 0 ? -HZ : HZ, z2 = t === 0 ? -HZ - GD : HZ + GD;
      g.fillStyle = TEAM_COLORS[t].css;
      g.fillRect(Math.min(X(-GW), X(GW)), Math.min(Y(z), Y(z2)), Math.abs(X(GW) - X(-GW)), Math.abs(GD * sc));
    }
    for (const p of pads) {
      g.fillStyle = p.active ? 'rgba(255, 190, 60, 0.95)' : 'rgba(255, 190, 60, 0.25)';
      g.beginPath(); g.arc(X(p.x), Y(p.z), p.big ? 2.6 : 1.3, 0, Math.PI * 2); g.fill();
    }
    for (const c of cars) {
      if (c.demolished) continue;
      g.save();
      g.translate(X(c.x), Y(c.z));
      g.rotate(Math.atan2(c.fx * flip, -c.fz * flip));
      g.beginPath(); g.moveTo(0, -6); g.lineTo(4.2, 4.5); g.lineTo(0, 2.4); g.lineTo(-4.2, 4.5); g.closePath();
      g.fillStyle = TEAM_COLORS[c.team].css; g.fill();
      if (c.own) { g.lineWidth = 1.6; g.strokeStyle = '#ffffff'; g.stroke(); }
      g.restore();
    }
    if (ball) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(ball.x), Y(ball.z), 3.2, 0, Math.PI * 2); g.fill(); }
  }

  update(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner.classList.remove('visible');
    }
    for (const v of this.views) {
      if (v.statusTimer > 0) { v.statusTimer -= dt; if (v.statusTimer <= 0) v.status.classList.remove('visible'); }
      if (v.centerTimer > 0) { v.centerTimer -= dt; if (v.centerTimer <= 0) v.center.classList.remove('visible'); }
    }
  }

  setFps(text) { this.fps.textContent = text; }
}
